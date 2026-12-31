// Is a token's trading volume real, or the same few wallets trading with themselves?
// Reads the last trades of the token's busiest pool, wallet by wallet, then asks the chain whether those wallets send the token to each other.
// No key, no language model. It measures a pattern; it never says who is behind a wallet.
import { CHAINS, TOKENS, OTHER, Upstream, askAll, findChain, http, none, notRead, readCoin, rpc } from './chain-facts.js';

// our chain key -> [DexScreener's name, GeckoTerminal's name]
const NAMES = { ethereum: ['ethereum', 'eth'], base: ['base', 'base'], arbitrum: ['arbitrum', 'arbitrum'], optimism: ['optimism', 'optimism'], polygon: ['polygon', 'polygon_pos'], bsc: ['bsc', 'bsc'], avalanche: ['avalanche', 'avax'], celo: ['celo', 'celo'], gnosis: ['gnosischain', 'xdai'], linea: ['linea', 'linea'], solana: ['solana', 'solana'] };
export const WASH_COVERED = 'Ethereum, Base, Arbitrum One, OP Mainnet, Polygon, BNB Smart Chain, Avalanche, Celo, Gnosis, Linea and Solana';
const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
// Account-abstraction entry points: one wallet signs for many people here, so its buys and sells are not one trader's.
const RELAYS = new Set(['0x5ff137d4b0fdcd49dca30c7cf57e578a026d2789', '0x0000000071727de22e5e9d8baf0edac6f37da032', '0x4337084d9e255ff0702461cf8895ce9e3b5ff108']);
const NOT_TICKERS = new Set(['DEX', 'USD', 'NFT', 'AMM', 'BSC', 'OP', 'LP', 'DEFI', 'EVM', 'IS', 'ERC20', 'ERC', 'BNB', 'V2', 'V3', 'V4']);
const MIN_TRADES = 20, DEEP = 1e6; // below this many trades nothing is judged; a pool this deep always attracts arbitrage bots
const usd = n => '$' + (n >= 100 ? Math.round(n).toLocaleString('en-US') : n.toFixed(2)), pct = x => `${Math.round(x * 100)}%`, two = x => Math.round(x * 1000) / 1000;
const low = a => /^0x/i.test(a) ? a.toLowerCase() : a; // Solana addresses keep their capitals

// Pure: rows are { who, side: 'buy' | 'sell', usd }, links are [from, to] pairs of traders who sent the token to each other.
export function judge(rows, links = [], { deep = false } = {}) {
  const w = new Map(); let total = 0;
  for (const r of rows) { const t = w.get(r.who) || { who: r.who, buys: 0, sells: 0, bought: 0, sold: 0 }; r.side === 'buy' ? (t.buys++, t.bought += r.usd) : (t.sells++, t.sold += r.usd); total += r.usd; w.set(r.who, t); }
  const all = [...w.values()].sort((a, b) => b.bought + b.sold - a.bought - a.sold), round = t => 2 * Math.min(t.bought, t.sold);
  // Buying and selling once or twice is ordinary flipping. Three or more of each inside one day's sample is a loop.
  const loops = all.filter(t => t.buys >= 3 && t.sells >= 3 && round(t) >= total * 0.01), own = loops.reduce((s, t) => s + round(t), 0);
  const group = new Map(all.map(t => [t.who, t.who])), top = a => { while (group.get(a) !== a) a = group.get(a); return a; };
  for (const [a, b] of links) if (group.has(a) && group.has(b)) group.set(top(a), top(b));
  const sets = {}; for (const t of all) (sets[top(t.who)] ||= []).push(t);
  let between = 0; const linked = [];
  for (const g of Object.values(sets)) if (g.length > 1) { const more = round({ bought: g.reduce((s, t) => s + t.bought, 0), sold: g.reduce((s, t) => s + t.sold, 0) }) - g.filter(t => loops.includes(t)).reduce((s, t) => s + round(t), 0); between += Math.max(0, more); linked.push(...g.map(t => t.who)); }
  const share = n => total ? n / total : 0, self = share(own), circle = share(between), top5 = share(all.slice(0, 5).reduce((s, t) => s + t.bought + t.sold, 0));
  let score = 0.7 * self + 0.9 * circle + (top5 >= 0.5 && self + circle >= 0.2 ? 0.15 : 0);
  if (deep && circle < 0.05) score *= 0.4;
  score = Math.min(1, score);
  return { total, traders: all.length, all, loops: loops.sort((a, b) => round(b) - round(a)), linked, self, circle, top5, score, verdict: score >= 0.6 ? 'likely_wash_traded' : score >= 0.25 ? 'some_signs' : 'no_clear_signs' };
}

async function findPool(text, chain) {
  const addr = text.match(/\b0x[0-9a-f]{64}\b/i)?.[0] || text.match(/\b0x[0-9a-f]{40}\b/i)?.[0] || text.match(/\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/)?.[0], fit = p => !chain || p.chainId === NAMES[chain.key][0];
  const get = async u => { const j = await http('https://api.dexscreener.com/latest/dex/' + u, { ms: 3000 }); return (j?.pairs || []).filter(p => p?.pairAddress && p.baseToken?.address && Object.values(NAMES).some(n => n[0] === p.chainId)); };
  const v24 = p => p.volume?.h24 || 0;
  // The busiest pool, but when others trade at least half as much, the one with the most money in it. Two pools with nearly the
  // same volume change places from hour to hour, and the answer should not change with them.
  const busiest = l => { const top = Math.max(0, ...l.map(v24)); return l.filter(p => v24(p) >= top / 2).sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0) || v24(b) - v24(a))[0]; };
  let want = addr, sym = null;
  if (!addr) {
    if (/\b0x[0-9a-f]+/i.test(text)) return { why: 'that address is cut short. A token address has 0x and 40 characters.' };
    sym = text.match(/\$([A-Za-z0-9]{2,12})\b/)?.[1]?.toUpperCase() || text.match(/\b[A-Z][A-Z0-9]{1,11}\b/g)?.find(x => !NOT_TICKERS.has(x)) || readCoin(text)?.symbol; if (!sym) return { why: 'name a token or a pool by its contract address, with its network.' };
    const wrapped = { ETH: 'WETH', BTC: 'WBTC' }[sym] || sym, key = chain ? chain.key : ['ethereum', 'base', 'solana', 'bsc'].find(k => TOKENS[k]?.[wrapped]);
    want = TOKENS[key]?.[wrapped]; if (want) chain ||= CHAINS.find(c => c.key === key);
  }
  let list = want ? (await get('tokens/' + want)).filter(fit) : [], token = want;
  if (want && !list.length) { list = (await get('search?q=' + want)).filter(p => fit(p) && low(p.pairAddress) === low(want)); token = list[0]?.baseToken.address; }
  if (!want) { list = (await get('search?q=' + encodeURIComponent(sym))).filter(p => fit(p) && p.baseToken.symbol?.toUpperCase() === sym); token = list.sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0]?.baseToken.address; }
  const mine = list.filter(p => [p.baseToken.address, p.quoteToken?.address].some(a => a && low(a) === low(token))), pool = busiest(want && low(want) !== low(token) ? list : mine);
  if (!pool) return { why: `no trading pool was found for ${addr || sym}${chain ? ' on ' + chain.name : ''}.` };
  const on = CHAINS.find(c => NAMES[c.key]?.[0] === pool.chainId), same = mine.filter(p => p.chainId === pool.chainId), side = low(pool.baseToken.address) === low(token) ? pool.baseToken : pool.quoteToken;
  return { chain: on, token: side.address, symbol: side.symbol, pool, guessed: !addr, volume: same.reduce((s, p) => s + (p.volume?.h24 || 0), 0), other: side === pool.baseToken ? pool.quoteToken?.symbol : pool.baseToken.symbol };
}

async function listed(p, ms = 4000) {
  const j = await http(`https://api.geckoterminal.com/api/v2/networks/${NAMES[p.chain.key][1]}/pools/${p.pool.pairAddress}/trades`, { ms });
  return (j?.data || []).map(t => t.attributes).filter(t => t?.tx_from_address && Number(t.volume_in_usd) > 0).map(t => ({ who: low(t.tx_from_address), side: low(t.to_token_address || '') === low(p.token) ? 'buy' : 'sell', usd: Number(t.volume_in_usd), tx: t.tx_hash, block: Number(t.block_number), at: t.block_timestamp }));
}
const hex = n => '0x' + n.toString(16), pad = a => '0x' + a.slice(2).toLowerCase().padStart(64, '0');
// Second way to the same trades: the token's own transfers in and out of the pool, and who signed each transaction.
async function fromChain(p) {
  const pool = p.pool.pairAddress, base = low(p.pool.baseToken.address) === low(p.token), price = base ? Number(p.pool.priceUsd) : Number(p.pool.priceUsd) / Number(p.pool.priceNative);
  if (!p.chain.evm || !/^0x[0-9a-f]{40}$/i.test(pool) || !(price > 0 && Number.isFinite(price))) throw new Upstream('this pool cannot be read from the chain');
  // Free servers differ in how far back they look, so a refused stretch is tried again shorter. Signers are asked one by one, spread over all servers.
  const urls = p.chain.urls, short = u => new URL(u).hostname, bad = [];
  const logs = async u => {
    const [n, d] = await Promise.all([rpc(u, 'eth_blockNumber', []), rpc(u, 'eth_call', [{ to: p.token, data: '0x313ce567' }, 'latest'])]), last = parseInt(n, 16), dec = parseInt(d, 16); if (!(last > 0 && dec >= 0 && dec <= 36)) throw new Upstream('not a number');
    const ask = (back, topics) => rpc(u, 'eth_getLogs', [{ address: p.token, fromBlock: hex(Math.max(0, last - back)), toBlock: hex(last), topics }]);
    let why; for (const back of [9000, 4500, 900]) try { const [out, into] = await Promise.all([ask(back, [TRANSFER, pad(pool)]), ask(back, [TRANSFER, null, pad(pool)])]); return { dec, list: [...out.map(l => ({ l, side: 'buy' })), ...into.map(l => ({ l, side: 'sell' }))].sort((a, b) => parseInt(b.l.blockNumber, 16) - parseInt(a.l.blockNumber, 16)) }; } catch (e) { why = e; }
    throw why;
  };
  const { dec, list } = await Promise.any(urls.map(u => logs(u).then(r => { if (!r.list.length) throw new Upstream('no transfers found'); return r; }).catch(e => { bad.push(`${short(u)}: ${e.message}`); throw e; }))).catch(() => { throw new Upstream(bad.join('; ')); });
  const ids = [...new Set(list.map(x => x.l.transactionHash))].slice(0, 90), signer = async (h, i) => { for (let k = 0; k < urls.length; k++) try { const t = await rpc(urls[(i + k) % urls.length], 'eth_getTransactionByHash', [h]); if (t?.from) return [h, t.from.toLowerCase()]; } catch { /* next server */ } return null; };
  const by = new Map((await Promise.all(ids.map(signer))).filter(Boolean)); if (by.size < ids.length * 0.8) throw new Upstream(`only ${by.size} of ${ids.length} signers could be read`);
  const rows = list.filter(x => by.has(x.l.transactionHash)).map(({ l, side }) => ({ who: by.get(l.transactionHash), side, usd: Number(BigInt(l.data)) / 10 ** dec * price, tx: l.transactionHash, block: parseInt(l.blockNumber, 16) })).filter(t => t.usd > 0);
  rows.chain = true; return rows;
}
async function trades(p) {
  if (p.chainOnly) return fromChain(p);
  try { return await listed(p); } catch (e) { return Promise.any([new Promise(r => setTimeout(r, 1500)).then(() => listed(p)), fromChain(p)]).catch(all => { throw new Upstream(`GeckoTerminal: ${e.message}; ${all.errors?.map(x => x.message).join('; ')}`); }); }
}

// Did these traders send the token to each other? One question per stretch of blocks covers every pair, newest stretch first.
// Returns { sent, whole }: whole is false when only the newer part of the trades was covered. null = could not be checked.
async function sentToEachOther(p, who, rows) {
  if (!p.chain.evm || who.length < 2) return null;
  const last = Math.max(...rows.map(r => r.block)), first = Math.min(...rows.map(r => r.block)), set = who.map(pad); if (!Number.isFinite(last) || !Number.isFinite(first)) return null;
  const ask = async (a, b) => { const got = await askAll(p.chain, async u => { const l = await rpc(u, 'eth_getLogs', [{ address: p.token, fromBlock: hex(a), toBlock: hex(b), topics: [TRANSFER, set, set] }]); if (!Array.isArray(l)) throw new Upstream('not a list'); return l; }, { grace: 600 }); return got.reduce((x, y) => y.v.length > x.v.length ? y : x).v; };
  const parts = []; for (let b = last; b >= first && parts.length < 5; b -= 9000) parts.push([Math.max(0, first, b - 8999), b]);
  // Some servers refuse a long stretch, so a refused one is asked again in halves.
  const got = await Promise.all(parts.map(([a, b]) => ask(a, b).catch(() => { const m = Math.floor((a + b) / 2); return b - a < 2 ? null : Promise.all([ask(m + 1, b), ask(a, m)]).then(x => x.flat()).catch(() => null); })));
  const n = got.findIndex(x => !x), good = n < 0 ? got : got.slice(0, n); if (!good.length) return null;
  const from = parts[good.length - 1][0];
  return { whole: from <= first, from, sent: good.flat().map(l => ({ from: '0x' + l.topics[1].slice(26).toLowerCase(), to: '0x' + l.topics[2].slice(26).toLowerCase(), tx: l.transactionHash })).filter(l => l.from !== l.to) };
}
const relayed = async (chain, tx) => { try { const [g] = await askAll(chain, u => rpc(u, 'eth_getTransactionByHash', [tx]).then(t => { if (!t) throw new Upstream('not found'); return t; }), { need: 1 }); return RELAYS.has(String(g.v.to).toLowerCase()); } catch { return false; } };

export async function wash(raw, rawChain, how) {
  const text = String(raw ?? '').trim(), fields = { wash_trading_detected: null, wash_trading_score: null }; if (!text) return none(fields, 'name a token by its contract address and network.');
  const bare = text.replace(/\b0x[0-9a-f]+\b/gi, ' '), chain = findChain(rawChain) || findChain(bare.match(/\b(?:on|in)\s+(?:the\s+)?([a-z0-9 .-]+)/i)?.[1]) || (bare === text ? findChain(bare.replace(/\b(eth|sol)\b/gi, ' ')) : null);
  if ((rawChain && !chain) || (!chain && OTHER.test(bare.toLowerCase())) || (chain && !NAMES[chain.key])) return none(fields, notRead(rawChain || text).replace(/We read .*/, `We read ${WASH_COVERED}.`));
  const p = await findPool(text, chain); if (p.why) return none(fields, p.why);
  p.chainOnly = how === 'chain';
  const about = { token_symbol: p.symbol ?? null, token_contract: p.token, chain: p.chain.name, pool: p.pool.pairAddress, volume_24h_usd: Math.round(p.volume), pool_volume_24h_usd: Math.round(p.pool.volume?.h24 || 0), liquidity_usd: Math.round(p.pool.liquidity?.usd || 0) };
  let rows; try { rows = await trades(p); } catch (e) { return none({ ...fields, ...about, problem: String(e.message).slice(0, 400) }, `the list of trades for ${p.symbol} could not be read just now, so its volume was not judged. Try again shortly.`); }
  const name = `${p.symbol} on ${p.chain.name}`; if (rows.length < MIN_TRADES) return none({ ...fields, ...about, trades_checked: rows.length }, `only ${rows.length} trades of ${name} were found ${rows.chain ? 'in the newest blocks' : 'in the last 24 hours'} in its busiest pool, too few to judge.`);
  const first = judge(rows), who = first.all.slice(0, 25).map(t => t.who), suspects = first.loops.slice(0, 5);
  const [seen, relays] = await Promise.all([sentToEachOther(p, who, rows), p.chain.evm ? Promise.all(suspects.map(t => relayed(p.chain, rows.find(r => r.who === t.who).tx))) : []]);
  const sent = seen?.sent ?? null, skip = new Set(suspects.filter((_, i) => relays[i]).map(t => t.who)), kept = rows.filter(r => !skip.has(r.who)), deep = about.liquidity_usd >= DEEP;
  if (kept.length < MIN_TRADES) return none({ ...fields, ...about, trades_checked: kept.length }, `most trades of ${name} are sent by relay services that sign for many people, so single traders cannot be told apart.`);
  const r = judge(kept, (sent || []).map(l => [l.from, l.to]), { deep }), times = kept.map(t => Date.parse(t.at)).filter(Number.isFinite), hours = times.length ? (Math.max(...times) - Math.min(...times)) / 36e5 : null;
  const span = hours == null ? '' : hours < 1.5 ? `, covering ${Math.max(1, Math.round(hours * 60))} minutes` : `, covering ${Math.round(hours)} hours`, looped = r.self + r.circle, n = r.loops.length;
  const part = about.volume_24h_usd ? about.pool_volume_24h_usd / about.volume_24h_usd : 1;
  const head = { likely_wash_traded: `Likely yes. The volume of ${name} looks wash traded`, some_signs: `Partly. The volume of ${name} shows some signs of wash trading, not enough to call it`, no_clear_signs: `No clear sign that the volume of ${name} is wash traded` }[r.verdict];
  const why = `${n ? `${n} wallet${n > 1 ? 's' : ''} bought and sold repeatedly, making ${pct(r.self)} of the volume` : 'No wallet bought and sold repeatedly in any real amount'}`;
  const link = sent === null ? (p.chain.evm ? ' Transfers between the traders could not be checked.' : ' Transfers between traders are not checked on Solana.') : r.linked.length ? ` ${r.linked.length} of the top traders sent the token directly to each other${r.circle >= 0.01 ? `, which adds ${pct(r.circle)}` : ''}.` : seen.whole ? ' None of the top traders sent the token to each other.' : ' In the newer part of those trades, none of the top traders sent the token to each other; the older part was not checked.';
  const answer = `${head}: in its last ${kept.length} trades (${usd(r.total)}${span}), ${why[0].toLowerCase() + why.slice(1)}, and the top 5 of ${r.traders} wallets made ${pct(r.top5)}.${link}${deep && r.self >= 0.25 && r.circle < 0.05 ? ' In a pool this large, that is normally arbitrage bots.' : ''}${part < 0.8 ? ` That pool carries ${pct(part)} of the token's 24-hour volume.` : ''}${p.guessed ? ` Contract checked: ${p.token}.` : ''}`;
  const scan = r.loops.slice(0, 5).map(t => ({ wallet: t.who, buys: t.buys, sells: t.sells, bought_usd: Math.round(t.bought), sold_usd: Math.round(t.sold), example_buy: kept.find(x => x.who === t.who && x.side === 'buy').tx, example_sell: kept.find(x => x.who === t.who && x.side === 'sell').tx }));
  return { wash_trading_detected: r.verdict === 'likely_wash_traded' ? true : r.verdict === 'no_clear_signs' ? false : null, answer, wash_trading_score: two(r.score), ...about,
    trades_checked: kept.length, sample_volume_usd: Math.round(r.total), sample_hours: hours == null ? null : two(hours), unique_traders: r.traders, repeat_loop_share: two(r.self), linked_wallet_share: two(r.circle), round_trip_share: two(looped), top5_share: two(r.top5),
    loop_wallets: scan, linked_transfers: sent === null ? null : sent.slice(0, 5), linked_check: sent === null ? 'not checked' : seen.whole ? 'all of the trades' : 'the newer part of the trades', trades_read_from: rows.chain ? 'the chain itself' : 'GeckoTerminal', relays_left_out: skip.size,
    limits: `One pool and at most its last 300 trades.${rows.chain ? ' Read from the chain, so liquidity added or taken out is counted as a trade.' : ''} A trader is the wallet that signed the transaction. Bots and market makers can look like wash trading, and owners who link wallets only through other addresses are not seen.`,
    as_of: new Date().toISOString(), confidence: two(Math.min(0.9, (kept.length >= 100 ? 0.8 : 0.65) + (sent === null ? -0.1 : 0) + (r.verdict === 'some_signs' ? -0.15 : 0))), verdict: r.verdict, reason: answer, source: `DexScreener (pools), ${rows.chain ? 'the chain itself (trades)' : 'GeckoTerminal (trades, Powered by GeckoTerminal)'}${sent === null ? '' : ', and public servers of the chain itself (transfers between traders)'}` };
}
