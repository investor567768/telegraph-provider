// Answers the question that was asked, in its own words, for the transaction, wallet balance and token supply miners.
// The facts come from chain-facts.js. This file reads the question for what it wants (gas used, dollars, a claimed figure
// to check, a past block, several tokens) and writes a short answer with that first. Nothing is taken from the question
// as a fact: a figure in it is only ever compared with what the chain says.
import { CHAINS, MORE, findMore, TOKENS, OTHER, findChain, transaction, balance, supply, priceOf, askAll, rpc, exact, dotted, readAddress, Upstream } from './chain-facts.js';
import { fromFacts, withoutId, ruling, checks } from './ask-tx.js';
import { askedFor, described } from './tx-detail.js';
import { NEEDS_ID, ABOUT, wantsOne } from './tx-rules.js';

const HASH = /\b0x[0-9a-fA-F]{64}\b|\b[0-9a-fA-F]{64}\b/, SIG = /\b[1-9A-HJ-NP-Za-km-z]{80,90}\b/, ADDR = /0x[0-9a-fA-F]{40}(?![0-9a-fA-F])/g, ENS = /\b(?:[a-z0-9-]+\.)+eth\b/i;
const WALLET = /\b(?:bc1[ac-hj-np-z02-9]{11,71}|[1-9A-HJ-NP-Za-km-z]{32,44}|[13][1-9A-HJ-NP-Za-km-z]{25,34})\b/;
const bare = s => String(s || '').replace(/0x[0-9a-fA-F]+/g, ' ').replace(ENS, ' ').replace(/\b[1-9A-HJ-NP-Za-km-z]{25,90}\b/g, ' ');

// The network a question names: after "on" or "in" first, then any network name that is not also a coin or an ordinary word.
export function chainIn(question) {
  const s = dotted(bare(question)).toLowerCase();
  if (OTHER.test(s) && !/\bethereum\b/.test(s.replace(/ethereum classic/g, ''))) { const m = s.match(OTHER); if (new RegExp(`\\b(?:on|in|from)\\s+(?:the\\s+)?(?:\\w+\\s+)?${m[0]}`).test(s)) return m[0]; }
  for (const m of s.matchAll(/\b(?:on|in|from|to|via|across)\s+(?:the\s+)?([a-z0-9][a-z0-9 -]{1,24})/g)) { const c = findChain(m[1].replace(/\b(eth|sol|btc|bnb|avax|celo|xdai)\b.*/, (w, a) => (new RegExp(`^${a}( mainnet| chain| network|$)`).test(w) ? w : ''))); if (c) return c.name; }
  const named = s.match(/\b(ethereum|arbitrum|optimism|polygon|avalanche|gnosis|linea|solana|bitcoin|bsc|bnb (?:smart )?chain|binance smart chain|base (?:mainnet|network|chain)|celo (?:mainnet|network|chain))\b/);
  return named ? findChain(named[1])?.name : undefined;
}
// Round for reading; the exact figure stays in its own field. A small amount keeps four significant digits.
export function round(x) {
  const [i, f = ''] = String(x).split('.'), group = v => v.replace(/\B(?=(\d{3})+$)/g, ','); if (!/^\d+$/.test(i) || !/^\d*$/.test(f)) return String(x);
  const lead = i === '0' ? f.match(/^0*/)[0].length : 0, keep = lead >= 3 ? lead + 4 : 6; if (f.length <= keep) { const cut = f.replace(/0+$/, ''); return group(i) + (cut ? '.' + cut : ''); }
  const n = (BigInt(i + f.slice(0, keep)) + (f[keep] >= '5' ? 1n : 0n)).toString().padStart(keep + 1, '0'), cut = n.slice(-keep).replace(/0+$/, ''); return group(n.slice(0, -keep)) + (cut ? '.' + cut : '');
}
const SCALE = { thousand: 1e3, k: 1e3, million: 1e6, m: 1e6, mn: 1e6, billion: 1e9, b: 1e9, bn: 1e9, trillion: 1e12, t: 1e12, quadrillion: 1e15 };
// A figure the question claims, for example "is the supply 1 billion?". Null unless it reads as a claim about an amount.
export function claimed(question) {
  const s = bare(question).replace(/\b(?:block|slot|height|epoch|chain ?id|top|last|past|first)\s*(?:number|#)?\s*[\d,]+/gi, ' ').replace(/\b\d{4}-\d{2}-\d{2}\S*|\b(?:19|20)\d{2}\b|\b\d+\s*(?:%|percent|decimals?|hours?|days?|h\b)|\berc-?\d+/gi, ' ');
  if (!/\b(is|are|does|do|did|has|have|was|verify|confirm|true|correct|check|claims?|claimed|says?|states?|really|exactly|at least|more than|less than|over|under)\b/i.test(s)) return null;
  const m = s.match(/(?<![\w.])(\d[\d,]*(?:\.\d+)?)\s*(thousand|million|billion|trillion|quadrillion|mn|bn|[kmbt])?\b/i); if (!m) return null;
  const n = Number(m[1].replace(/,/g, '')) * (SCALE[(m[2] || '').toLowerCase()] || 1); if (!Number.isFinite(n)) return null;
  const before = s.slice(0, m.index).toLowerCase(), way = /\b(more than|over|above|at least|exceeds?|greater than)\s*(?:\$\s*)?$/.test(before) ? 'over' : /\b(less than|under|below|at most|fewer than)\s*(?:\$\s*)?$/.test(before) ? 'under' : 'equal';
  // "exactly" and a long figure are held to more than a round one: the last digit given sets how close is close enough.
  const digits = m[1].replace(/[,.]/g, '').replace(/^0+|0+$/g, '').length || 1;
  return { n, way, text: m[0].trim(), close: /\bexactly\b/i.test(before) ? 1e-6 : digits >= 6 ? 1e-4 : digits >= 3 ? 0.005 : 0.02 };
}
function verdictOn(c, real) {
  if (!c) return null; if (c.way === 'over') return real >= c.n; if (c.way === 'under') return real <= c.n;
  return c.n === 0 ? real === 0 : Math.abs(real / c.n - 1) <= c.close;
}
const fields = (o, keys) => Object.fromEntries(keys.filter(k => o[k] !== undefined && o[k] !== null).map(k => [k, o[k]]));
const unsure = o => (o.servers_agree === false ? ' The servers we read gave different answers just now, so check it again.' : '');

// ---------- transaction ----------
// A question about an address and not one transaction: what the chain itself says of it, and what it cannot say.
async function aboutAddress(wallet, c) {
  if (!c?.evm) return null;
  const got = await askAll(c, async u => { const [n, code, held, block] = await Promise.all([rpc(u, 'eth_getTransactionCount', [wallet, 'latest']), rpc(u, 'eth_getCode', [wallet, 'latest']), rpc(u, 'eth_getBalance', [wallet, 'latest']), rpc(u, 'eth_blockNumber', [])]); return { n: Number(BigInt(n)), contract: code.length > 2, held: exact(BigInt(held), 18), block: Number(BigInt(block)) }; }, { need: 1 }), v = got[0].v;
  return { answer: `${wallet} is ${v.contract ? 'a contract' : 'a wallet'} address, not a transaction hash. On ${c.name} it has ${v.n ? `sent ${round(v.n)} transaction${v.n === 1 ? '' : 's'}` : 'sent no transactions'}${v.contract ? ' of its own' : ''} and holds ${round(v.held)} ${c.coin}, as of block ${v.block}. To see one transaction's status, amount and fee, send its hash, which is 0x and 64 characters.`,
    status: null, tx_hash: null, from: null, to: null, block_number: null, value_eth: null, chain: c.name, basis: 'the address', confidence: 0.7, verdict: 'address', as_of: new Date().toISOString() };
}
export async function askTransaction(question, hash, chain) {
  const q = String(question || ''), id = [hash, q].map(x => String(x || '')).map(x => x.match(HASH)?.[0] || x.match(SIG)?.[0]).find(Boolean);
  const own = (note, extra = {}) => { const text = described(q); return text && { answer: `${text} ${note}`, status: null, block_number: null, value_eth: null, basis: 'the question', confidence: 0.7, verdict: 'worked_out', as_of: new Date().toISOString(), ...extra }; };
  if (!id) { const told = own('This is worked out from the facts in the question, not read from the chain.') || withoutId(q) || withoutId(hash); if (told) return { ...told, tx_hash: null, from: null, to: null, chain: null };
    const wallet = `${hash || ''} ${q}`.match(/\b0x[0-9a-fA-F]{40}\b/)?.[0];
    const about = wallet && await aboutAddress(wallet, findMore(chain) || findChain(chain) || findMore(bare(q)) || findChain(chainIn(q)) || CHAINS.find(x => x.key === 'ethereum')).catch(() => null); if (about) return about;
    return { answer: wallet ? `No transaction can be looked up yet: ${wallet} is a wallet or contract address, not a transaction hash. One address can have many transactions. Send the hash, which is 0x and 64 characters, or open the address in a block explorer and pick the transaction by its time and amount.` : wantsOne(q) || !/\b(?:transactions?|tx|txn|txid|transfers?|receipts?|gas|blocks?|hash)\b/i.test(q) ? NEEDS_ID : ABOUT,
      status: null, tx_hash: null, from: null, to: null, block_number: null, value_eth: null, chain: null, basis: 'no transaction id in the question', confidence: 0.3, verdict: 'needs_hash', as_of: new Date().toISOString() }; }
  const o = await transaction(id || hash || q, findMore(chain)?.name || findMore(bare(q))?.name || chain || chainIn(q));
  if (!['confirmed', 'failed', 'pending'].includes(o.status)) {
    const told = own(`This is what the question itself says. The hash ${o.status === 'not_found' ? `was not found on ${o.chain || 'the networks we read'}` : 'could not be checked'}, so it is not confirmed on chain.`, { status: o.status, verdict: o.verdict }) || fromFacts(q, `This is worked out from the facts in the question. The hash itself ${o.status === 'not_found' ? `was not found on ${o.chain || 'the networks we read'}` : 'could not be checked'}, so it is not confirmed on chain.`);
    if (told) return { ...told, tx_hash: o.tx_hash, from: null, to: null, chain: o.chain ?? null };
  }
  if (!['confirmed', 'failed', 'pending'].includes(o.status)) return { answer: o.answer, status: o.status, tx_hash: o.tx_hash, from: null, to: null, block_number: null, value_eth: null, chain: o.chain ?? null, confidence: o.confidence, verdict: o.verdict, as_of: o.as_of };
  const c = [...CHAINS, ...MORE].find(x => x.name === o.chain);
  let time = null;
  if (o.block_number != null && c) time = await when(c, o.block_number, o.tx_hash).catch(() => null);
  const did = o.no_success_flag ? 'was confirmed' : o.status === 'confirmed' ? 'succeeded (status: confirmed)' : o.status === 'failed' ? 'failed (status: failed, reverted)' : 'is still pending and is in no block yet';
  const at = o.block_number != null ? ` in ${c?.key === 'solana' ? 'slot' : 'block'} ${o.block_number}${time ? ` at ${time.replace('T', ' ').replace('Z', ' UTC')}` : ''}` : '';
  const gas = o.gas_used != null ? ` It used ${round(o.gas_used)} gas${o.gas_limit && (/\blimit\b/i.test(q) || o.status === 'failed') ? ` of a ${round(o.gas_limit)} limit` : ''}${o.gas_price_gwei ? ` at ${round(o.gas_price_gwei)} gwei` : ''}${o.fee_paid ? `, a total fee of ${o.fee_paid} ${o.coin}${o.fee_for_posting ? `, with ${round(o.fee_for_posting)} ${o.coin} of it for posting to Ethereum` : ''}` : ''}.` : o.fee_paid ? ` The fee was ${o.fee_paid} ${o.coin}.` : '';
  const amount = o.value_exact == null ? '' : `${round(o.value_exact)} ${o.coin}`;
  const moved = o.token_transfer ? ` ${o.from} ${o.status === 'failed' ? 'tried to send' : 'sent'} ${round(o.token_transfer.amount)} ${o.token_transfer.symbol} to ${o.token_transfer.to} through the token contract ${o.to}.`
    : o.to && o.value_exact === '0' && c?.evm ? ` It ${o.status === 'failed' ? 'tried to call' : 'called'} ${o.to} from ${o.from}, sending no ${o.coin}.`
    : o.to ? ` It ${o.status === 'failed' ? 'tried to send' : 'sent'} ${amount || 'a request'} from ${o.from || 'an unnamed script'} to ${o.to}.` : o.contract_created ? ` ${o.from} created the contract ${o.contract_created}.` : ` It was sent by ${o.from}.`;
  const more = [o.no_success_flag ? ' Blocks this old do not record whether a transaction succeeded.' : '', /\bnonce\b/i.test(q) && o.nonce != null ? ` Its nonce is ${o.nonce}.` : '', /\b(logs?|events?)\b/i.test(q) && o.event_count != null ? ` It emitted ${o.event_count} event${o.event_count === 1 ? '' : 's'}.` : ''].join('');
  let depth = null; if (c?.evm && o.block_number != null && /\b(?:confirmations?|final\w*|settled|irreversible|revers\w*)\b/i.test(q)) depth = await askAll(c, async u => Number(BigInt(await rpc(u, 'eth_blockNumber', []))), { need: 1 }).then(g => g[0].v - o.block_number + 1).catch(() => null);
  // Whether the address is a contract, and the fee in dollars, are only read when asked for.
  if (c?.evm && o.to && /\b(?:contract|wallet|eoa|externally owned)\b/i.test(q)) o.extra.to_is_contract = await askAll(c, async u => (await rpc(u, 'eth_getCode', [o.to, 'latest'])).length > 2, { need: 1 }).then(g => g[0].v).catch(() => null);
  let dollars = ''; if (o.fee_paid && c?.price && /\b(?:usd|dollars?)\b|\$/i.test(q)) dollars = await priceOf(c.price).then(p => (p > 0 || p?.price > 0 ? ` At today's price of $${round(p.price ?? p)} for 1 ${o.coin}, that fee is about $${round(Number((Number(o.fee_paid) * (p.price ?? p)).toFixed(2)))}.` : '')).catch(() => '');
  const detail = askedFor(q, o), lead = detail ? `${detail} ` : '';
  const deep = depth > 0 ? ` It has ${round(depth)} confirmation${depth === 1 ? '' : 's'}${c.key === 'ethereum' && depth > 96 ? ', which is past the point where Ethereum treats a block as final' : ''}.` : '', claims = checks(q, o).length;
  // Only what was asked for: the outcome and block always, then the people, the amount or the fee. A question that names none of
  // them, or that makes a claim to check, gets everything.
  const ask = { who: /\b(?:sender|recipient|receiver|from|to whom|who|address\w*|parties|sent by)\b/i.test(q), sum: /\b(?:amount|value|how much(?! (?:gas|was the|did it cost|was paid))|transfer\w*|sent|send|moved?|receiv\w*|swap\w*|what (?:did|does)|happened|summar\w*|details?|decode|describe)\b/i.test(q), fee: /\b(?:fees?|gas|cost|paid|price)\b/i.test(q) };
  const all = claims > 0 || !(ask.who || ask.sum || ask.fee || /\b(?:status|succe\w+|fail\w*|block|time\w*|when|date|confirm\w*)\b/i.test(q));
  const people = o.to ? ` Sender: ${o.from}. Recipient: ${o.token_transfer?.to || o.to}.` : moved;
  const parts = all ? `${moved}${gas}` : `${ask.sum ? moved : ask.who ? people : ''}${ask.fee ? gas : ''}`;
  return { answer: `${ruling(q, o)}${lead}The transaction ${did} on ${o.chain}${at}.${deep}${parts}${dollars}${more}${unsure(o)}`, ...(claims && { claims }), ...(depth > 0 && { confirmations: depth }), ...fields({ ...o, time }, ['status', 'tx_hash', 'from', 'to', 'block_number', 'time', 'value_eth', 'gas_used', 'gas_price_gwei', 'fee_paid', 'coin', 'token_transfer', 'chain', 'confidence', 'verdict', 'as_of']) };
}
async function when(chain, block, id) {
  if (chain.key === 'bitcoin') return null;
  const got = await askAll(chain, async u => { const t = chain.key === 'solana' ? await rpc(u, 'getBlockTime', [block]) : Number(BigInt((await rpc(u, 'eth_getBlockByNumber', ['0x' + block.toString(16), false]))?.timestamp)); if (!(t > 1.2e9)) throw new Upstream('no time'); return t; }, { need: 1 });
  return new Date(got[0].v * 1000).toISOString().replace('.000Z', 'Z');
}

// ---------- wallet balance ----------
const WORTH = /\b(usd|dollars?|worth|fiat|value in|valued?)\b|\$/i;
function tokensIn(question, chain) {
  const list = TOKENS[chain?.key] || {}, words = dotted(bare(question)).toUpperCase().split(/[^A-Z0-9]+/), names = { TETHER: 'USDT', CHAINLINK: 'LINK', UNISWAP: 'UNI' };
  const found = words.map(w => names[w] || w).filter(w => list[w]), coin = chain && words.includes(chain.coin.toUpperCase()) && !list[chain.coin.toUpperCase()] ? [chain.coin] : [];
  return [...new Set([...coin, ...found])].slice(0, 3);
}
export async function askBalance(question, address, chain, token) {
  const q = String(question || ''), text = String(address || ''), all = q.match(ADDR) || [];
  const who = text.trim() || all[0] || q.match(ENS)?.[0] || q.match(WALLET)?.[0] || q, where = chain || chainIn(q), c = findChain(where) || (/^(bc1|[13][1-9A-HJ-NP-Za-km-z]{25,33}$)/.test(who) ? CHAINS.find(x => x.key === 'bitcoin') : CHAINS.find(x => x.key === 'ethereum'));
  const contract = all.find(a => a.toLowerCase() !== who.toLowerCase()), asked = String(token || '').trim();
  const named = tokensIn(q, c), want = named.length > 1 ? named : [asked || contract || named[0] || ''];
  const past = q.match(/\b(?:at|as of|in)\s+block\s*(?:number|height|#)?\s*#?([\d,]{4,})/i)?.[1]?.replace(/,/g, '');
  if (past && c.evm && want.length === 1 && (!want[0] || want[0].toUpperCase() === c.coin.toUpperCase())) return oldBalance(who, c, Number(past));
  const got = await Promise.all(want.map(t => balance(who, where, t))), o = got[0], bad = got.find(g => g.balance == null);
  if (bad) return { answer: bad.answer, address: bad.address ?? null, chain: bad.chain ?? null, balance: null, token_symbol: null, confidence: 0, verdict: 'unknown', as_of: bad.as_of };
  const name = o.ens_name ? `${o.ens_name} (${o.address})` : o.address, claim = got.length === 1 ? claimed(q) : null, dollars = claim && /\$\s*[\d,.]+|\b(usd|dollars?)\b/i.test(q);
  let usd = null; if (got.length === 1 && WORTH.test(q)) { const sym = TOKENS[c.key]?.[o.token_symbol?.toUpperCase()] ? o.token_symbol.toUpperCase() : o.token_symbol === c.coin ? c.price : null, p = sym ? await priceOf(sym).catch(() => null) : null; if (p?.price) usd = o.balance * p.price; }
  const real = dollars ? usd : o.balance, right = real == null ? null : verdictOn(claim, real);
  const held = got.map(g => `${round(g.balance_exact)} ${g.token_symbol}`), list = held.length > 1 ? `${held.slice(0, -1).join(', ')} and ${held.at(-1)}` : held[0];
  const lead = right === null ? '' : right ? 'Yes. ' : 'No. ';
  return { answer: `${lead}${name} holds ${list} on ${o.chain}${o.block_number ? ` as of block ${o.block_number}` : ''}${usd != null ? `, worth about $${round(usd.toFixed(2))}` : ''}.${unsure(o)}`, address: o.address, chain: o.chain, balance: o.balance, token_symbol: o.token_symbol, ...(got.length > 1 && { balances: got.map(g => ({ token_symbol: g.token_symbol, balance: g.balance })) }), ...(usd != null && { value_usd: Number(usd.toFixed(2)) }), ...fields(o, ['ens_name', 'token_contract', 'block_number']), as_of: o.as_of, confidence: o.confidence, verdict: 'read' };
}
async function oldBalance(who, chain, block) {
  const now = await balance(who, chain.name, ''), a = now.address; if (now.balance == null) return { answer: now.answer, address: null, chain: chain.name, balance: null, token_symbol: null, confidence: 0, verdict: 'unknown', as_of: now.as_of };
  const got = await askAll(chain, u => rpc(u, 'eth_getBalance', [a, '0x' + block.toString(16)]), { need: 1, grace: 3000 }).catch(() => null);
  if (!got) return { answer: `The balance of ${a} at block ${block} could not be read: the public servers we use keep only recent history. It now holds ${round(now.balance_exact)} ${now.token_symbol} on ${chain.name}.`, address: a, chain: chain.name, balance: null, balance_now: now.balance, token_symbol: now.token_symbol, block_number: block, as_of: now.as_of, confidence: 0.3, verdict: 'unknown' };
  const v = exact(BigInt(got[0].v), 18); return { answer: `${now.ens_name ? `${now.ens_name} (${a})` : a} held ${round(v)} ${chain.coin} on ${chain.name} at block ${block}.`, address: a, chain: chain.name, balance: Number(v), token_symbol: chain.coin, block_number: block, as_of: now.as_of, confidence: 0.85, verdict: 'read' };
}

// ---------- token supply ----------
export async function askSupply(question, token, chain) {
  const q = String(question || ''), at = q.match(ADDR)?.[0], said = String(token || '').trim(), where = chain || chainIn(said) || chainIn(q);
  // A contract address in the question is surer than a name, and a name alone needs the network the question gives.
  const what = said ? (at && !readAddress(said) && !/0x/.test(said) ? at : said) : at || q, o = await supply(what, where), wants = re => re.test(q);
  if (o.total_supply == null) return { answer: o.answer, total_supply: null, confidence: 0, verdict: 'unknown', as_of: o.as_of };
  const sym = o.token_symbol || 'this token', burnt = o.burnt_balance, claim = claimed(q), asksCirc = wants(/circulat/i), asksBurn = wants(/burn/i);
  let circ = o.circulating_supply ?? null; if (asksCirc && circ == null && !at && !readAddress(said)) circ = (await priceOf(String(sym).replace(/ .*/, '').toUpperCase()).catch(() => null))?.circulating ?? null;
  const real = asksCirc && !wants(/\btotal\b/i) ? circ : asksBurn && !wants(/\b(total|supply)\b/i) ? burnt : o.total_supply, right = real == null ? null : verdictOn(claim, real);
  const total = `The total supply of ${sym}${o.chain ? ` on ${o.chain}` : ''} is ${round(o.total_supply_exact ?? String(o.total_supply))} tokens${o.block_number ? ` as of block ${o.block_number}` : ''}.`;
  const more = [asksBurn && burnt != null ? ` ${burnt > 0 ? `${round(String(burnt))} of these sit in burn addresses` : 'None sit in the usual burn addresses'}. Tokens destroyed by the contract itself are already left out of the total.` : '', asksCirc ? (circ != null ? ` The circulating supply is ${round(String(circ))}, counted across all networks by CoinGecko.` : ' No source we read gives its circulating supply.') : '', wants(/\bmax(imum)?\b|\bcap(ped)?\b/i) && o.max_supply ? ` The maximum is ${round(String(o.max_supply))}.` : '', wants(/\bdecimals?\b/i) && o.decimals != null ? ` It has ${o.decimals} decimals.` : ''].join('');
  return { answer: `${right === null ? '' : right ? 'Yes. ' : 'No. '}${total}${more}${unsure(o)}`, total_supply: o.total_supply, ...(circ != null && { circulating_supply: circ }), ...(burnt != null && { burnt_balance: burnt }), token_symbol: sym, ...fields(o, ['token_contract', 'decimals', 'chain', 'block_number']), as_of: o.as_of, confidence: o.confidence, verdict: 'read' };
}
