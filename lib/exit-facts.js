// The "last one out" test: put money into a token now, let other holders sell first, then sell. What comes back?
// Worked out from the money really sitting in the pool, read from the chain, never from a quoted price or market cap.
import { CHAINS, TOKENS, Upstream, askAll, findChain, http, none, notRead, priceOf, readAddress, rpc } from './chain-facts.js';

const WSOL = 'So11111111111111111111111111111111111111112', STABLE = new Set([TOKENS.solana.USDC, TOKENS.solana.USDT]);
const EVM = { ethereum: ['ethereum', 1], base: ['base', 8453], arbitrum: ['arbitrum', 42161], optimism: ['optimism', 10], polygon: ['polygon', 137], bsc: ['bsc', 56], avalanche: ['avalanche', 43114], celo: ['celo', 42220], gnosis: ['gnosischain', 100], linea: ['linea', 59144] };
const usd = n => n > 0 && n < 0.01 ? 'less than $0.01' : '$' + (n >= 100 ? Math.round(n).toLocaleString('en-US') : n.toFixed(2)), cents = n => Math.round(n * 100) / 100;

// Pure. x = quote coins and y = tokens the pool prices with, first = tokens sold by others before you. Every pool here keeps x * y constant.
export function lastOut({ x, y, quoteUsd, fee, spend, first = 0, tax = 0 }) {
  const dx = spend / quoteUsd * (1 - fee), mine = y * dx / (x + dx), x1 = x + dx, y1 = y - mine, y2 = y1 + first * (1 - fee), x2 = x1 * y1 / y2, sold = mine * (1 - tax) * (1 - fee);
  return x2 * sold / (y2 + sold) * quoteUsd;
}

const say = n => (n > 0 && n < 0.01 ? '' : 'about ') + usd(n);
const u64 = (b, at) => Number(b.readBigUInt64LE(at));
// Pump.fun's own account for a token that has not left its launch curve: what it prices with, and what it can really pay out.
export function readCurve(base64) {
  const b = Buffer.from(base64, 'base64'); if (b.length < 49) throw new Upstream('not a launch curve');
  const c = { y: u64(b, 8) / 1e6, x: u64(b, 16) / 1e9, tokens: u64(b, 24) / 1e6, real: u64(b, 32) / 1e9, done: b[48] === 1 }; if (!(c.x > 0 && c.y > 0) || c.real > c.x) throw new Upstream('not a launch curve'); return c;
}
// The test assumes this pool is where holders would sell. A big token also sells on exchanges and in many pools, so there it would mislead.
const BIG = 250000, an = w => (/^[aeiou]/i.test(w) && !/^uni/i.test(w) ? 'an ' : 'a ') + w;
const PRODUCT = /^(pump_?fun_?amm|pump_?swap|raydium|raydium_?cp(mm)?)$/i; // pools that keep x * y constant; the others are not worked out

async function solana(mint) {
  const chain = CHAINS.find(c => c.key === 'solana'), r = await http(`https://api.rugcheck.xyz/v1/tokens/${mint}/report`, { ms: 7000 }).catch(e => { throw new Upstream(`The token's pools could not be read just now (${e.message}).`); });
  if (!r?.token) return { why: `${mint} was not found as a token on Solana.` };
  const symbol = r.tokenMeta?.symbol || r.token_extensions?.tokenMetadata?.symbol || r.fileMeta?.symbol || 'this token', supply = r.token.supply / 10 ** r.token.decimals;
  const pools = (r.markets || []).filter(m => m.mintA === mint || m.mintB === mint).map(m => { const mine = m.mintA === mint ? 'A' : 'B', other = mine === 'A' ? 'B' : 'A'; return { type: m.marketType, id: m.pubkey, quote: m['mint' + other], tokens: m['liquidity' + mine], money: m['liquidity' + other], size: Number(m.lp?.quoteUSD) || 0 }; }).filter(p => p.quote === WSOL || STABLE.has(p.quote)).sort((a, b) => b.size - a.size);
  if (!pools.length) return { why: `no pool against SOL or dollars was found for ${symbol}, so there is no money to sell into that we can see.` };
  const p = pools[0], quoteUsd = p.quote === WSOL ? (await priceOf('SOL')).price : 1, coin = p.quote === WSOL ? 'SOL' : p.quote === TOKENS.solana.USDC ? 'USDC' : 'USDT'; if (!(quoteUsd > 0)) throw new Upstream('The price of SOL could not be read just now.');
  const got = p.type === 'pump_fun'
    ? await askAll(chain, u => rpc(u, 'getAccountInfo', [p.id, { encoding: 'base64' }]).then(a => readCurve(a?.value?.data?.[0] || '')))
    : await askAll(chain, u => Promise.all([p.money, p.tokens].map(a => rpc(u, 'getTokenAccountBalance', [a]).then(b => Number(b.value.uiAmountString))))
      .then(([x, y]) => { if (!(x >= 0 && y >= 0)) throw new Upstream('not a number'); return { x, y, tokens: y, real: x }; }));
  const v = got[0].v; if (v.done) return { why: `${symbol} has left its launch curve and its new pool was not found yet. Try again in a few minutes.` };
  const inPool = new Set([p.id, ...pools.map(q => q.id)]), held = (r.topHolders || []).filter(h => !inPool.has(h.owner) && h.owner !== '11111111111111111111111111111111').map(h => Number(h.uiAmountString ?? h.uiAmount)).filter(n => n > 0);
  // On the launch curve 206.9 million tokens are set aside and have not been sold to anyone.
  const out = Math.max(0, supply - v.tokens - (p.type === 'pump_fun' ? 206.9e6 : 0));
  return { chain, symbol, token: mint, servers: got.length, stage: p.type === 'pump_fun' ? 'still on the Pump.fun launch curve' : `in ${an(p.type.replace(/_/g, ' '))} pool`, ...v, share: p.size / (pools.reduce((a, q) => a + q.size, 0) || 1), coin, quoteUsd, pool: p.id, exact: p.type === 'pump_fun' || PRODUCT.test(p.type), fee: p.type === 'pump_fun' ? 0.0125 : 0.01, out, top10: Math.min(out, held.slice(0, 10).reduce((a, b) => a + b, 0)), creator: r.creator || null, creatorHas: typeof r.creatorBalance === 'number' && r.creator ? r.creatorBalance / 10 ** r.token.decimals : null, tax: 0, trapped: r.token.freezeAuthority ? 'Its maker can still freeze any wallet, which would stop you selling.' : null, seen: 'RugCheck (pool list, holders, creator) and public Solana servers (money in the pool)' };
}

async function ethereumStyle(token, chain) {
  const j = await http('https://api.dexscreener.com/latest/dex/tokens/' + token, { ms: 4000 }), low = a => String(a).toLowerCase(), all = (j?.pairs || []).filter(p => p?.pairAddress && p.baseToken && p.quoteToken && (chain ? p.chainId === EVM[chain.key][0] : Object.values(EVM).some(e => e[0] === p.chainId)));
  const value = p => { const mine = low(p.baseToken.address) === low(token); return { p, side: mine ? p.quoteToken : p.baseToken, me: mine ? p.baseToken : p.quoteToken, price: mine ? Number(p.priceUsd) / Number(p.priceNative) : Number(p.priceUsd), money: (mine ? Number(p.liquidity?.quote) : Number(p.liquidity?.base)) || 0 }; };
  const real = all.map(value).filter(v => v.price > 0 && /^0x[0-9a-f]{40}$/i.test(v.p.pairAddress)).sort((a, b) => b.money * b.price - a.money * a.price); if (!real.length) return { why: `no trading pool that can be read was found for ${token}${chain ? ' on ' + chain.name : ''}.` };
  const b = real[0], on = CHAINS.find(c => EVM[c.key]?.[0] === b.p.chainId), call = (u, to, data) => rpc(u, 'eth_call', [{ to, data }, 'latest']).then(h => { if (!/^0x[0-9a-f]+$/i.test(h)) throw new Upstream('not a number'); return BigInt(h); }), of = a => '0x70a08231' + a.slice(2).toLowerCase().padStart(64, '0');
  const [got, safe] = await Promise.all([askAll(on, async u => { const [d, e, s, y, x, dead] = await Promise.all([call(u, token, '0x313ce567'), call(u, b.side.address, '0x313ce567'), call(u, token, '0x18160ddd'), call(u, token, of(b.p.pairAddress)), call(u, b.side.address, of(b.p.pairAddress)), call(u, token, of('0x000000000000000000000000000000000000dEaD'))]); const n = v => Number(v) / 10 ** Number(d); return { y: n(y), tokens: n(y), x: Number(x) / 10 ** Number(e), real: Number(x) / 10 ** Number(e), supply: n(s), dead: n(dead) }; }),
    http(`https://api.gopluslabs.io/api/v1/token_security/${EVM[on.key][1]}?contract_addresses=${token}`, { ms: 4000 }).then(g => Object.values(g?.result || {})[0] || null).catch(() => null)]);
  const v = got[0].v, tax = Math.min(1, Math.max(0, Number(safe?.sell_tax) || 0)), out = Math.max(0, v.supply - v.tokens - v.dead), pair = low(b.p.pairAddress), held = (safe?.holders || []).filter(h => low(h.address) !== pair && !/^0x0{36}(dead|0000)$/i.test(h.address)).map(h => Number(h.balance)).filter(n => n > 0);
  return { chain: on, symbol: b.me.symbol, token, servers: got.length, stage: `in ${an(b.p.dexId)} pool`, share: b.money * b.price / (real.reduce((a, q) => a + q.money * q.price, 0) || 1), exchanges: safe?.is_in_cex?.listed === '1', x: v.x, y: v.y, tokens: v.tokens, real: v.real, coin: b.side.symbol, quoteUsd: b.price, pool: b.p.pairAddress, exact: (b.p.labels || []).includes('v2'), fee: 0.003, out, top10: held.length ? Math.min(out, held.slice(0, 10).reduce((a, c) => a + c, 0)) : null, creator: safe?.creator_address || null, creatorHas: safe?.creator_address && Number.isFinite(Number(safe.creator_balance)) && safe.creator_balance !== '' ? Number(safe.creator_balance) : null, tax,
    trapped: safe?.is_honeypot === '1' ? 'GoPlus marks it as a trap: it can be bought but not sold.' : safe?.cannot_sell_all === '1' ? 'GoPlus says a holder cannot sell all of it at once.' : null, seen: `DexScreener (pool list), ${on.name} servers (money in the pool)${safe ? ' and GoPlus (sell checks, holders, creator)' : ''}` };
}

export async function exit(raw, rawChain, rawUsd) {
  const text = String(raw ?? '').trim(), fields = { you_get_back_last_usd: null }, spend = rawUsd === undefined ? 100 : Number(rawUsd), named = findChain(rawChain) || findChain(text.replace(/\b0x[0-9a-f]+\b/gi, ' ').match(/\bon\s+([a-z0-9 .-]+)/i)?.[1]);
  if (!(spend >= 1 && spend <= 1e6)) return none(fields, 'the amount must be between 1 and 1,000,000 dollars.');
  const mint = text.match(/\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/)?.[0], typed = readAddress(text), hexed = typed?.ok;
  if (typed?.bad) return none(fields, `${typed.bad} has a typing mistake: its capital letters do not match the address.`);
  if ((rawChain && !named) || named?.key === 'bitcoin') return none(fields, notRead(rawChain || text));
  if (!hexed && !mint) return none(fields, 'paste the token\'s contract address. Names are not used here, because copies share names.');
  if (hexed && named?.key === 'solana') return none(fields, 'that is not a Solana address.'); if (!hexed && named && named.key !== 'solana') return none(fields, `that is a Solana address, not one on ${named.name}.`);
  const t = hexed ? await ethereumStyle(hexed, named) : await solana(mint); if (t.why) return none(fields, t.why);
  const money = t.real * t.quoteUsd, base = { token_symbol: t.symbol, token_contract: t.token, chain: t.chain.name, pool: t.pool, stage: t.stage, real_money_in_pool_usd: cents(money), real_money: `${Number(t.real.toPrecision(5))} ${t.coin}`, spend_usd: spend };
  const dev = t.creatorHas === null ? null : t.creatorHas === 0 ? 'The wallet that made it holds none of it now.' : `The wallet that made it still holds ${t.creatorHas / (t.out + t.tokens) < 0.001 ? 'less than 0.1' : (100 * t.creatorHas / (t.out + t.tokens)).toFixed(1)}% of it.`;
  const more = { creator: t.creator, creator_holds: t.creatorHas, warning: t.trapped, sell_tax: t.tax, servers_checked: t.servers, limits: 'A worst case, not a forecast. New buyers would raise the result. Fees are approximate. Only the pool with the most real money is counted. This is not financial advice.', as_of: new Date().toISOString(), source: t.seen };
  const tail = `${dev ? ' ' + dev : ''}${t.trapped ? ' ' + t.trapped : ''}`, lead = `${t.symbol} on ${t.chain.name} has ${usd(money)} of real money in its pool (${base.real_money}).`;
  const wide = money >= BIG || t.share < 0.6 || t.exchanges;
  if (wide || !t.exact || !(t.x > 0 && t.y > 0)) { const reason = `${lead} That is the most all sellers together could take out of this pool today. ${wide ? 'The token also sells in other places, so the last one out test, which looks at one pool, would mislead here and is left out.' : 'The last one out test is not worked out for this kind of pool.'}${tail}`; return { ...fields, answer: reason, ...base, ...more, confidence: 0.7, verdict: wide ? 'sells_in_many_places' : 'money_only', reason }; }
  const gone = t.out < 0.03 * (t.out + t.tokens), left = gone ? ' Nearly all of the token is already back in the pool: almost everyone has sold, so do not count on new buyers.' : '';
  const run = first => Math.max(0, lastOut({ x: t.x, y: t.y, quoteUsd: t.quoteUsd, fee: t.fee, spend, first, tax: t.tax })), now = run(0), ten = t.top10 == null ? null : run(t.top10), last = run(t.out);
  const reason = `Put ${usd(spend)} into ${t.symbol} now and, if everyone else sells before you, you get back ${say(last)}. ${ten == null ? '' : `If only the 10 biggest holders sell first, ${say(ten)}. `}If you sell at once, ${say(now)}. ${lead}${left}${tail}`;
  return { you_get_back_last_usd: cents(last), answer: reason, you_get_back_after_top10_usd: ten == null ? null : cents(ten), you_get_back_now_usd: cents(now), ...base, tokens_held_by_others: Math.round(t.out), ...more, confidence: t.servers > 1 ? 0.85 : 0.75, verdict: gone ? 'almost_everyone_has_left' : last < spend / 2 ? 'most_could_be_lost' : 'some_could_be_lost', reason };
}
