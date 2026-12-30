// What a sale of a given size really brings back from a pool: the pool's money, the slippage at that size, and how much it can
// take within 2% of its price. Read from the pool's own contract; Uniswap's quoter contract works the sale out as the pool would.
import { CHAINS, TOKENS, Upstream, askAll, exact, findChain, http, none, notRead, priceOf, rpc, readAddress } from './chain-facts.js';
import { exit } from './exit-facts.js';
import { usd, pct } from './figures.js';
import { fromWords, meaning } from './depth-words.js';

export const DEX = { ethereum: 'ethereum', base: 'base', arbitrum: 'arbitrum', optimism: 'optimism', polygon: 'polygon', bsc: 'bsc', avalanche: 'avalanche', celo: 'celo', gnosis: 'gnosischain', linea: 'linea', solana: 'solana' };
// Uniswap v3's quoter on each network. Before it is used, its factory is compared with the pool's, so a wrong one gives no figure.
const U = '0x61fFE014bA17989E743c5F6cB21bF9697530B21e';
const QUOTER = { ethereum: U, arbitrum: U, optimism: U, polygon: U, base: '0x3d4e44Eb1374240CE5F1B871ab261CD16335B76a', bsc: '0x78D78E420Da98ad378D7799bE8f4AF69033EB077', avalanche: '0xbe0F5544EC67e9B3b2D979aaA43f18Fd87E6257F', celo: '0x82825d0554fA07f7FC52Ab63c961F330fdEFa8E8' };
const PANCAKE = '0xB048Bbc1Ee6b733FFfCFb9e9CeF7375518e25997', quoters = key => [QUOTER[key], ['ethereum', 'arbitrum', 'base', 'bsc', 'linea'].includes(key) && PANCAKE].filter(Boolean);
const MULTI = '0xcA11bde05977b3631167028862bE2a173976CA11', ZERO = '0x' + '0'.repeat(40), DOLLAR = /^(USDC|USDT|DAI|USDC\.?E|USDT\.?E|USDBC|CUSD|USDT0|USD₮0?|USDE|PYUSD|FDUSD|USDS|XDAI|WXDAI)$/i;
const WRAP = { ETH: 'WETH', ETHER: 'WETH', ETHEREUM: 'WETH', BTC: 'WBTC', BITCOIN: 'WBTC', BNB: 'WBNB', AVAX: 'WAVAX', MATIC: 'WPOL', POL: 'WPOL', SOL: 'SOL', WSOL: 'SOL', XDAI: 'WXDAI' };
const low = s => String(s || '').toLowerCase(), word = v => BigInt(v).toString(16).padStart(64, '0'), adr = a => low(a).slice(2).padStart(64, '0');
const cut = (h, i) => h.slice(64 * i, 64 * i + 64), num = (h, i = 0) => BigInt('0x' + (cut(h, i) || '0')), at = (h, i) => '0x' + cut(h, i).slice(24);

// ---------- figures for reading ----------
const show = (n, d = 6) => { if (!(Math.abs(n) > 0)) return '0'; const a = Math.abs(n); return a >= 1000 ? Math.round(n).toLocaleString('en-US') : String(Number(n.toPrecision(a >= 1 ? Math.min(d, 6) : 4))).replace(/^(-?\d+)\.(\d+)e-(\d+)$/, () => n.toFixed(12).replace(/0+$/, '')); };
export { usd, pct };
const cents = n => (n == null ? null : Math.round(n * 100) / 100), n0 = s => Number(String(s).replace(/,/g, ''));

// ---------- the question ----------
const MULT = { k: 1e3, thousand: 1e3, m: 1e6, mm: 1e6, mil: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9 };
const NUM = String.raw`(\d[\d,]*(?:\.\d+)?)\s*((?:k|thousand|mm|mil|million|m|bn|billion|b)(?![A-Za-z]))?`;
const NOT = new Set('AND THE FOR INTO WITH FROM POOL POOLS PAIR SELL BUY SWAP TRADE ORDER BOOK BID ASK DEPTH SPREAD LIQUIDITY SLIPPAGE USD DOLLAR DOLLARS MARKET MAKER WITHIN BPS BASIS POINTS PERCENT RIGHT NOW BASE CHAIN BLOCK UNISWAP FEE TIER WORTH TOTAL LEAST'.split(' '));
export function readAsk(question, pool = '', chain = '') {
  const q = String(question || '').normalize('NFKC'), all = `${pool || ''} ${q}`, plain = all.replace(/0x[0-9a-fA-F]{40,64}/g, ' ');
  const pair = [String(pool || ''), q].map(t => t.replace(/0x[0-9a-fA-F]{40,64}/g, ' ').match(/(?<![\w.%])\$?([A-Za-z][A-Za-z0-9₮.]{1,11})\s?[/\-–]\s?\$?([A-Za-z][A-Za-z0-9₮.]{1,11})(?![\w])/g)).flat().filter(Boolean).map(x => x.split(/[/\-–]/).map(y => y.replace(/[\s$]/g, '').replace(/\.$/, '').toUpperCase())).find(([a, b]) => !NOT.has(a) && !NOT.has(b) && !/^(BID|MID|TOP|ORDER|ON|OFF|REAL|TWO|ONE|V\d)$/.test(a)) || null;
  const fee = plain.replace(/\b(?:within|under|below|over|above|than|±|at|to)\s*\d*\.?\d+\s*(?:%|percent)/gi, ' ').match(/\b(0?\.\d+|1(?:\.0+)?)\s*(?:%|percent)(?=[^.?!]{0,14}\b(?:pool|fee|tier|weth|usdc|uniswap)\b)/i)?.[1] || plain.match(/(?:\bfee(?: tier)?(?: of)?|\bpool)\s*\(?\s*(0?\.\d+|1)\s*%/i)?.[1] || [String(pool || '').match(/(0?\.\d+|1)\s*%/)?.[1]].find(Boolean), bps = plain.match(/\b(1|5|30|100)\s*(?:bps?|basis points?)\s*(?:pool|fee|tier)/i)?.[1];
  const dex = low(plain).match(/\b(uniswap|aerodrome|velodrome|pancake ?swap|sushi ?swap|sushi|curve|balancer|camelot|quickswap|raydium|orca|meteora|trader ?joe|lfj|ubeswap|pumpswap)\b/)?.[1]?.replace(/ /g, '').replace(/^sushi$/, 'sushiswap') || null, version = low(plain).match(/\bv\s?([234])\b/)?.[1] || null;
  const side = /\b(?:buy|buying|purchase|acquire)\b/i.test(plain) && !/\b(?:sell|selling|dump\w*|exit|swap(?:ping)?)\b/i.test(plain) ? 'buy' : 'sell';
  const text = plain.replace(/\b(\d[\d.]*)\s*(?:%|bps|percent|basis points?)/gi, ' ').replace(/\b(?:block|epoch|slot|height)\s*#?\s*[\d,]+/gi, ' '), d = text.match(new RegExp(String.raw`\$\s?${NUM}(?![\w])`, 'i')) || text.match(new RegExp(String.raw`(?<![\w.])${NUM}\s*(?:US )?(?:dollars?|USD)\b`, 'i')), names = pair ? [...pair, ...pair.map(x => Object.keys(WRAP).filter(k => WRAP[k] === x)), ...pair.map(x => WRAP[x]), ...pair.map(x => (x === 'CBBTC' ? 'BTC' : null))].flat().filter(Boolean) : [];
  const token = [...text.matchAll(new RegExp(String.raw`(?<![\w.$])${NUM}\s*\$?([A-Za-z][A-Za-z0-9.]{1,11})\b`, 'gi'))].map(m => ({ n: n0(m[1]) * (MULT[low(m[2])] || 1), unit: m[3].toUpperCase().replace(/\.$/, '') })).find(m => (names.length ? names.includes(m.unit) || m.unit === 'TOKENS' : m.unit === 'TOKENS' || m.unit === 'TOKEN' || (!NOT.has(m.unit) && WRAP[m.unit]))) || null;
  const range = plain.match(/(?:within|±|\+\/-|inside|at|to)\s*(\d+(?:\.\d+)?)\s*(%|percent|bps|basis points?)(?!\s*(?:fee|pool|tier))/i), band = range ? Number(range[1]) / (/%|percent/i.test(range[2]) ? 1 : 100) : 2;
  const over = plain.match(new RegExp(String.raw`(?:at least|more than|over|above|exceed\w*|minimum of|hold|have|has|support|absorb)\s+(?:a |the )?(?:about |around )?\$\s?${NUM}`, 'i'));
  return { q, pair, address: all.match(/0x[0-9a-fA-F]{64}\b/)?.[0] || all.match(/0x[0-9a-fA-F]{40}\b/)?.[0] || all.match(/\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/)?.[0] || null, chain: findChain(chain) || (/\b(?:on|network|chain|mainnet)\b/i.test(q) ? findChain(q.replace(/\bbase (?:fee|price|token|asset|currency)\b/gi, ' ')) : null), named: String(chain || '').trim(), fee: bps ? Number(bps) / 100 : fee ? Number(fee) : null, dex, version, side,
    dollars: d && !(over && n0(over[1]) === n0(d[1])) ? n0(d[1]) * (MULT[low(d[2])] || 1) : null, amount: token, band: band > 0 && band <= 20 ? band : 2, claim: over && /^\s*(?:is|are|does|do|has|have|can|verify|confirm|check|will|would)\b/i.test(q) ? n0(over[1]) * (MULT[low(over[2])] || 1) : null };
}

// "swap 250,000 USDC into WETH", "sell 40 ETH for USDC", "buy 10 WETH with USDC", "$100k of USDC to WBTC"
export function readTokens(q, a = readAsk(q)) {
  const up = s => { const x = s.toUpperCase().replace(/^\$/, '').replace(/^USDC\.E$/, 'USDCE'); return WRAP[x] && x !== 'SOL' ? WRAP[x] : x; }, T = String.raw`\$?([A-Za-z][A-Za-z0-9.]{1,9})`, t = String(q || '').replace(/0x[0-9a-fA-F]{40,64}/g, ' ');
  const val = (n, k) => n0(n) * (MULT[low(k)] || 1), m = t.match(new RegExp(String.raw`(?<![\w.])(\$)?\s?${NUM}\s*(?:worth )?(?:of |in )?${T}\s+(?:swap(?:ped)?\s+|trade\s+|order\s+)?(?:into|to|for|->|→|against|and receive|with)\s+${T}`, 'i'));
  if (m && !NOT.has(m[4].toUpperCase()) && !NOT.has(m[5].toUpperCase())) { const buy = /\bbuy\w*\b/i.test(t.slice(0, m.index + 1)) && /\bwith\s+\S+$/i.test(m[0]); const x = { from: up(m[4]), to: up(m[5]), amount: val(m[2], m[3]) }; if (m[1] && !DOLLAR.test(x.from)) return { ...x, amount: null }; return buy ? { from: x.to, to: x.from, amount: null } : x; }
  if (a.pair && a.amount) { const [x, y] = a.pair.map(up), u = up(a.amount.unit); return u === x ? { from: x, to: y, amount: a.amount.n } : { from: y, to: x, amount: a.amount.n }; }
  if (a.pair && a.dollars) { const [x, y] = a.pair.map(up); return DOLLAR.test(y) && a.side === 'buy' ? { from: y, to: x, amount: a.dollars } : DOLLAR.test(x) ? { from: x, to: y, amount: a.dollars } : { from: null }; }
  return { from: null };
}

// ---------- figures given in the question ----------
// An order book written out, or a pool's two reserves: worked out as given, and nothing is looked up.
export function fromQuestion(q) {
  const t = String(q || ''), sideOf = re => { const m = t.match(re); return m ? [...m[1].matchAll(/([\d,]+(?:\.\d+)?)\s*([A-Za-z]{2,6})?\s*(?:@|at)\s*\$?\s*([\d,]+(?:\.\d+)?)/g)].map(x => ({ size: n0(x[1]), price: n0(x[3]) })) : []; };
  const bids = sideOf(/\bbids?\b\s*:?\s*([^;\n]*?@[^;\n]*?|[^;\n]*?\bat\b[^;\n]*?)(?=\basks?\b|\boffers?\b|[;\n]|[.?!](?:\s|$)|$)/i).sort((a, b) => b.price - a.price), asks = sideOf(/\b(?:asks?|offers?)\b\s*:?\s*([^;\n]*?@[^;\n]*?|[^;\n]*?\bat\b[^;\n]*?)(?=\bbids?\b|[;\n]|[.?!](?:\s|$)|$)/i).sort((a, b) => a.price - b.price);
  if (bids.length && asks.length || bids.length > 1 || asks.length > 1) {
    const buy = /\b(?:buy|buying|purchase)\b/i.test(t), size = t.match(/\b(?:sell|selling|buy|buying|purchase|dump|trade|order)\w*\s+(?:of\s+|for\s+)?([\d,]+(?:\.\d+)?)(?!\s*@)/i)?.[1] || t.match(/([\d,]+(?:\.\d+)?)\s*[A-Za-z]{2,6}\s+(?:market )?(?:sell|buy|order)\b/i)?.[1], book = buy ? asks : bids, out = { bid_depth: bids.reduce((a, x) => a + x.size, 0) || null, ask_depth: asks.reduce((a, x) => a + x.size, 0) || null }, parts = [];
    if (bids.length && asks.length) { const mid = (bids[0].price + asks[0].price) / 2; out.spread = Number((asks[0].price - bids[0].price).toPrecision(8)); out.spread_pct = 100 * out.spread / mid; parts.push(`The best bid is ${show(bids[0].price, 8)} and the best ask is ${show(asks[0].price, 8)}, a spread of ${show(out.spread)} (${pct(out.spread_pct)} of the middle price).`); }
    if (size && book.length) {
      let left = n0(size), paid = 0; for (const l of book) { const k = Math.min(left, l.size); paid += k * l.price; left -= k; if (left <= 0) break; } const done = n0(size) - left, avg = paid / done, slip = 100 * Math.abs(avg / book[0].price - 1);
      Object.assign(out, { filled: done, average_price: Number(avg.toPrecision(10)), slippage_pct: Number(slip.toFixed(4)), received: Number(paid.toPrecision(10)) });
      parts.unshift(`${buy ? 'Buying' : 'Selling'} ${show(done)} ${buy ? 'costs' : 'brings in'} ${show(paid)}, an average price of ${show(avg, 8)}. That is ${pct(slip)} slippage from the best ${buy ? 'ask' : 'bid'} of ${show(book[0].price, 8)}.${left > 0 ? ` The book is too thin for the whole order: ${show(left)} is left unfilled.` : ''}`);
    }
    parts.push(`The levels given add up to ${[bids.length && `${show(out.bid_depth)} on the bid side`, asks.length && `${show(out.ask_depth)} on the ask side`].filter(Boolean).join(' and ')}.`);
    return { ...out, answer: `${parts.join(' ')} This is worked out from the levels in the question.`, basis: 'the question' };
  }
  const res = /\b(?:reserves?|pool (?:has|holds|contains|with|of)|holds|holding|contains|liquidity of)\b/i.test(t) && !/0x[0-9a-fA-F]{40}/.test(t) ? t.match(new RegExp(String.raw`${NUM}\s*([A-Za-z]{2,6})\s*(?:and|\/|,|\+|&|vs\.?|against)\s*\$?${NUM}\s*([A-Za-z]{2,6})\b`, 'i')) : null;
  if (!res) return null;
  const [A, a, B, b] = [n0(res[1]) * (MULT[low(res[2])] || 1), res[3].toUpperCase(), n0(res[4]) * (MULT[low(res[5])] || 1), res[6].toUpperCase()], rest = t.replace(res[0], ' '), m = [...rest.matchAll(new RegExp(String.raw`${NUM}\s*([A-Za-z]{2,6})\b`, 'gi'))].find(x => [a, b].includes(x[3].toUpperCase())) || (() => { const d = rest.match(new RegExp(String.raw`\$\s?${NUM}`, 'i')), dollarIs = DOLLAR.test(b) ? b : DOLLAR.test(a) ? a : null; if (!d || !dollarIs) return null; const coin = dollarIs === b ? a : b, worth = dollarIs === b ? B / A : A / B, n = n0(d[1]) * (MULT[low(d[2])] || 1); return new RegExp(`\\b(?:buy\\w*|for|into)\\s+(?:of\\s+)?${coin}\\b`, 'i').test(rest) && !/\bsell/i.test(rest) ? [null, String(n), '', dollarIs] : [null, String(n / worth), '', coin]; })(); if (!m || a === b) return null;
  const into = m[3].toUpperCase() === a, buys = /\bbuy\w*\b/i.test(rest) && !/\bsell\w*|swap\w*\b/i.test(rest), given = n0(m[1]) * (MULT[low(m[2])] || 1), feeM = rest.match(/(0?\.\d+|1)\s*%\s*(?:swap |trading |pool |lp )?fee|fee\s*(?:is|of|:)?\s*(0?\.\d+|1)\s*%/i), fee = feeM ? Number(feeM[1] || feeM[2]) / 100 : /\bno fee|ignor\w* (?:the )?fees?|fee-?free|zero fee/i.test(rest) || !/fee/i.test(rest) ? 0 : 0.003;
  const [x, y, X, Y] = into ? [A, B, a, b] : [B, A, b, a], spot = y / x; let dx, dy; if (buys) { if (given >= x) return null; dy = given; dx = y * dy / ((x - dy) * (1 - fee)); } else { dx = given; const e = dx * (1 - fee); dy = y * e / (x + e); }
  const slip = buys ? 100 * (dx / (dy * spot) - 1) : 100 * (1 - dy / (dx * spot)), dollars = DOLLAR.test(Y) ? y * 2 : DOLLAR.test(X) ? x * 2 : null, moved = buys ? 100 * ((y + dx) / (x - dy) / spot - 1) : 100 * (1 - (y - dy) / (x + dx) / spot);
  return { liquidity_usd: dollars, slippage_pct: Number(slip.toFixed(4)), received: Number((buys ? dy : dy).toPrecision(10)), paid: Number(dx.toPrecision(10)), basis: 'the question',
    answer: `${buys ? `Buying ${show(dy)} ${X} costs ${show(dx)} ${Y}, ${show(dx / dy, 8)} each` : `Selling ${show(dx)} ${X} brings back ${show(dy)} ${Y}, ${show(dy / dx, 8)} each`}, against a pool price of ${show(spot, 8)}. That is ${pct(slip)} slippage${fee ? `, with the ${pct(fee * 100)} fee included` : ', before any pool fee'}, and it moves the pool's price by ${pct(Math.abs(moved))}.${dollars ? ` The pool holds ${usd(dollars)} in all, and only the ${usd(dollars / 2)} on the ${DOLLAR.test(Y) ? Y : X} side can pay sellers.` : ''} This is worked out from the reserves in the question, for a pool that keeps x times y constant.` };
}

// ---------- reading the chain ----------
// Many reads in one request, all at the same block.
export async function many(url, calls) {
  const parts = calls.map(([to, data]) => { const d = data.slice(2), n = d.length / 2; return adr(to) + word(1) + word(96) + word(n) + d.padEnd(Math.ceil(n / 32) * 64, '0'); });
  let off = 32 * calls.length; const heads = parts.map(p => { const o = word(off); off += p.length / 2; return o; });
  const h = await rpc(url, 'eth_call', [{ to: MULTI, data: '0x82ad56cb' + word(32) + word(calls.length) + heads.join('') + parts.join('') }, 'latest']); if (!/^0x[0-9a-f]+$/i.test(h) || h.length < 130) throw new Upstream('no result');
  const b = h.slice(2), base = Number(num(b, 0)) / 32 + 1; return calls.map((_, i) => { const s = base + Number(num(b, base + i)) / 32, ok = num(b, s) === 1n, p = s + Number(num(b, s + 1)) / 32, n = Number(num(b, p)); return ok && n ? b.slice(64 * (p + 1), 64 * (p + 1) + 2 * n) : null; });
}
const symbolOf = h => { if (!h) return null; const raw = h.length === 64 ? h : h.slice(128, 128 + 2 * Number(num(h, 1))); return Buffer.from(raw, 'hex').toString('utf8').replace(/\0/g, '').trim() || null; };
const nice = s => (s === 'USD₮0' || s === 'USD₮' ? 'USDT' : s);
// Everything about one pool in one request. Returns null when the address is not a pool we can read.
async function readPool(url, id) {
  const r = await many(url, [[id, '0x0dfe1681'], [id, '0xd21220a7'], [id, '0xddca3f43'], [id, '0x3850c7bd'], [id, '0x1a686502'], [id, '0xc45a0155'], [id, '0x0902f1ac'], [id, '0x22be3de1']]); if (!r[0] || !r[1]) return null;
  const [t0, t1] = [at(r[0], 0), at(r[1], 0)], s = await many(url, [[t0, '0x313ce567'], [t1, '0x313ce567'], [t0, '0x95d89b41'], [t1, '0x95d89b41'], [t0, '0x70a08231' + adr(id)], [t1, '0x70a08231' + adr(id)]]); if (!s[0] || !s[1] || !s[4] || !s[5]) return null;
  const d0 = Number(num(s[0])), d1 = Number(num(s[1])), kind = r[3] && r[4] ? 'range' : r[6] ? 'plain' : 'other', p = { id, t0, t1, d0, d1, s0: nice(symbolOf(s[2])), s1: nice(symbolOf(s[3])), b0: num(s[4]), b1: num(s[5]), kind, factory: r[5] ? at(r[5], 0) : null, stable: r[7] ? num(r[7]) === 1n : false, getter: !!r[7] };
  if (kind === 'range') { p.sqrt = num(r[3], 0); p.fee = r[2] ? Number(num(r[2])) / 1e6 : null; p.L = Number(num(r[4])); p.price = (Number(p.sqrt) / 2 ** 96) ** 2 * 10 ** (d0 - d1); }
  else if (kind === 'plain') { p.r0 = num(r[6], 0); p.r1 = num(r[6], 1); p.fee = p.getter ? null : 0.003; p.price = Number(p.r1) / 10 ** d1 / (Number(p.r0) / 10 ** d0); }
  return p.price > 0 && Number.isFinite(p.price) ? p : null;
}
const big = (n, d) => { const [i, f = ''] = n.toFixed(Math.min(d, 12)).split('.'); return BigInt(i + f.padEnd(d, '0').slice(0, d)); };
const quote = (p, zero, amount, limit = 0n) => '0xc6a5026a' + adr(zero ? p.t0 : p.t1) + adr(zero ? p.t1 : p.t0) + word(amount) + word(Math.round(p.fee * 1e6)) + word(limit);
const root = n => { let x = 2n ** BigInt(Math.ceil(n.toString(2).length / 2)); for (;;) { const y = (x + n / x) >> 1n; if (y >= x) return x; x = y; } };

// ---------- which pool ----------
const wrapped = (s, key) => { const w = WRAP[s] || s; return w === 'WBTC' && key === 'base' ? 'CBBTC' : w; };
async function listed(chainKey, path) { const j = await http('https://api.dexscreener.com/' + path, { ms: 4000 }).catch(() => null); const l = Array.isArray(j) ? j : j?.pairs || (j?.pair ? [j.pair] : []); return l.filter(p => p?.pairAddress && p.baseToken && p.quoteToken && Object.values(DEX).includes(p.chainId) && (!chainKey || p.chainId === DEX[chainKey])); }
const label = p => { const d = String(p.dexId || ''), v = (p.labels || []).find(l => /^v\d$/.test(l)); return `${d === 'pancakeswap' ? 'PancakeSwap' : d === 'sushiswap' ? 'SushiSwap' : d === 'quickswap' ? 'QuickSwap' : d.charAt(0).toUpperCase() + d.slice(1)}${v ? ' ' + v : ''}`; };
// Uniswap's own list of pools for two tokens whose contracts we know, so nothing has to be searched for by name.
async function uniswapPools(chain, a, b, fee) {
  const q = QUOTER[chain.key]; if (!q) return [];
  const fees = fee ? [Math.round(fee * 1e4)] : [100, 500, 3000, 10000], g = await askAll(chain, async u => { const [f] = await many(u, [[q, '0xc45a0155']]); if (!f) throw new Upstream('no factory'); const r = await many(u, fees.map(x => [at(f, 0), '0x1698ee82' + adr(a) + adr(b) + word(x)])), ids = r.map(h => (h ? at(h, 0) : ZERO)).filter(x => x !== ZERO); if (!ids.length) return []; const held = await many(u, ids.flatMap(id => [[a, '0x70a08231' + adr(id)], [b, '0x70a08231' + adr(id)]])); return ids.map((id, i) => ({ id, a: held[2 * i] ? num(held[2 * i]) : 0n, b: held[2 * i + 1] ? num(held[2 * i + 1]) : 0n })); }, { need: 1 });
  return g[0].v.sort((x, y) => (y.b > x.b ? 1 : -1));
}
async function choose(a) {
  if (a.address) {
    const key = a.chain?.key, whole = /^0x/.test(a.address), found = [...(await (key ? listed(key, `latest/dex/pairs/${DEX[key]}/${a.address}`) : listed(null, `latest/dex/search?q=${a.address}`)))];
    const self = found.find(p => low(p.pairAddress) === low(a.address)); if (self) return { chain: CHAINS.find(c => DEX[c.key] === self.chainId), id: self.pairAddress, seen: self, others: [] };
    if (whole && a.address.length === 42 && key) { const g = await askAll(a.chain, u => readPool(u, a.address), { need: 1 }).catch(() => null); if (g?.[0].v) return { chain: a.chain, id: a.address, seen: null, others: [] }; }
    const pairs = (await listed(key, `latest/dex/tokens/${a.address}`)).filter(p => p.liquidity?.usd > 0 && (low(p.baseToken.address) === low(a.address) || low(p.quoteToken.address) === low(a.address))).sort((x, y) => y.liquidity.usd - x.liquidity.usd);
    return pairs.length ? { chain: CHAINS.find(c => DEX[c.key] === pairs[0].chainId), id: pairs[0].pairAddress, seen: pairs[0], others: pairs.slice(1), token: a.address } : { why: `no pool was found at ${a.address}${a.chain ? ' on ' + a.chain.name : ''}, and no pool trades a token with that address.` };
  }
  if (!a.pair) return { why: 'name a pool, for example the WETH/USDC pool on Base, or give a pool or token address.' };
  // With no network named, Ethereum is read first, where most of these pools are deepest. The answer names the network.
  const tried = a.chain ? [a.chain] : [CHAINS.find(c => c.key === (a.pair.some(x => /^W?SOL$/.test(x)) ? 'solana' : a.pair.some(x => /^W?BNB$/.test(x)) ? 'bsc' : a.pair.some(x => /^W?AVAX$/.test(x)) ? 'avalanche' : /aerodrome/.test(a.dex) ? 'base' : /velodrome/.test(a.dex) ? 'optimism' : 'ethereum'))], c = tried[0];
  const names = a.pair.map(s => wrapped(s, c.key)), known = names.map(s => TOKENS[c.key]?.[s]), want = [low(names[0]), low(names[1])], same = (sym, w) => { const s = low(nice(sym)).replace(/[.]/g, ''); return s === w || (w === 'wpol' && s === 'wmatic') || (w === 'cbbtc' && s === 'cbbtc'); };
  const direct = known[0] && known[1] && (!a.dex || a.dex === 'uniswap') && a.version !== '2' && a.version !== '4' ? await uniswapPools(c, known[0], known[1], a.fee).catch(() => []) : [];
  if (direct[0] && (direct[0].a > 0n || direct[0].b > 0n)) return { chain: c, id: direct[0].id, seen: null, others: [], uni: true };
  const seek = known[0] && !/^(WETH|USDC|USDT|DAI)$/.test(names[0]) ? `latest/dex/tokens/${known[0]}` : known[1] && !/^(WETH|USDC|USDT|DAI)$/.test(names[1]) ? `latest/dex/tokens/${known[1]}` : `latest/dex/search?q=${encodeURIComponent(names.join(' '))}`;
  const fit = p => ((same(p.baseToken.symbol, want[0]) && same(p.quoteToken.symbol, want[1])) || (same(p.baseToken.symbol, want[1]) && same(p.quoteToken.symbol, want[0]))) && [p.baseToken, p.quoteToken].every(t => { const k = names.find(n => same(t.symbol, low(n))), w = k && TOKENS[c.key]?.[k]; return !w || low(w) === low(t.address); }) && (!a.dex || low(p.dexId).includes(a.dex.replace('pancakeswap', 'pancake').replace('sushiswap', 'sushi'))) && (!a.version || !(p.labels || []).length || p.labels.includes('v' + a.version));
  const list = (await listed(c.key, seek)).filter(p => p.liquidity?.usd > 0 && fit(p)).sort((x, y) => y.liquidity.usd - x.liquidity.usd);
  return list.length ? { chain: c, id: list[0].pairAddress, seen: list[0], others: list.slice(1), unsure: !known[0] || !known[1] } : { why: `no ${a.dex ? a.dex + ' ' : ''}${a.pair.join('/')} pool${a.fee ? ` with a ${a.fee}% fee` : ''} was found on ${c.name}.` };
}

// ---------- an exchange's order book ----------
// Binance publishes its market data, without a key, at an address made for that. No other company's book is read.
const CENTRAL = /\b(binance(?!\s*(?:smart|chain))|coinbase|kraken|okx|bybit|kucoin|bitfinex|bitstamp|gate\.io)\b/i, FACE = { WETH: 'ETH', WBTC: 'BTC', WBNB: 'BNB', WAVAX: 'AVAX', WPOL: 'POL' };
const coinIn = a => { const w = [a.amount?.unit, ...a.q.split(/[^A-Za-z0-9]+/)].filter(Boolean).map(x => x.toUpperCase()); const c = w.find(x => /^(ETH|WETH|ETHER|ETHEREUM|BTC|WBTC|BITCOIN|SOL|SOLANA|LINK|UNI|AAVE|PEPE|SHIB|ARB|OP|AERO|BNB|AVAX)$/.test(x)); return c && !(/^(ETHEREUM|OP|SOLANA)$/.test(c) && w.filter(x => x === c).length < 2 && !a.amount) ? { ETHER: 'ETH', ETHEREUM: 'ETH', WETH: 'ETH', WBTC: 'BTC', BITCOIN: 'BTC', SOLANA: 'SOL' }[c] || c : null; };
async function book(a, house) {
  const p = (a.pair || [coinIn(a), 'USDT']).map(x => FACE[x] || x); if (!p[0]) return null; const dollars = /^(USD|USDC|USDT|FDUSD)$/, y = p[1] === 'USD' ? 'USDT' : p[1], sym = p[0] + y;
  const j = await http(`https://data-api.binance.vision/api/v3/depth?symbol=${encodeURIComponent(sym)}&limit=5000`, { ms: 5000 }), side = l => (l || []).map(([x, n]) => ({ price: Number(x), size: Number(n) })).filter(l => l.price > 0 && l.size > 0), bids = side(j?.bids), asks = side(j?.asks); if (!bids.length || !asks.length) return null;
  const mid = (bids[0].price + asks[0].price) / 2, near = (l, ok) => l.filter(ok).reduce((s, x) => s + x.price * x.size, 0), b = a.band / 100, down = near(bids, x => x.price >= mid * (1 - b)), up = near(asks, x => x.price <= mid * (1 + b)), ends = bids.at(-1).price > mid * (1 - b) || asks.at(-1).price < mid * (1 + b), money = n => (dollars.test(y) ? usd(n) : `${show(n)} ${y}`), sp = 100 * (asks[0].price - bids[0].price) / mid;
  const size = a.amount ? a.amount.n : a.dollars && dollars.test(y) ? a.dollars / mid : null; let deal = '', slip = null; if (size) { const l = a.side === 'buy' ? asks : bids; let left = size, paid = 0; for (const x of l) { const k = Math.min(left, x.size); paid += k * x.price; left -= k; if (left <= 0) break; } const avg = paid / (size - left); slip = 100 * Math.abs(avg / l[0].price - 1); deal = `${a.side === 'buy' ? 'Buying' : 'Selling'} ${show(size)} ${p[0]} ${a.side === 'buy' ? 'costs' : 'brings in'} about ${money(paid)}, with ${pct(slip)} slippage before fees${left > 0 ? `, and ${show(left)} would not fill in the part of the book we read` : ''}. `; }
  const answer = `${deal}On Binance, ${p[0]}/${y} has ${ends ? 'at least ' : ''}${money(down)} of bids and ${money(up)} of asks within ${pct(a.band)} of the price of ${show(mid, 8)}. The best bid is ${show(bids[0].price, 9)} and the best ask ${show(asks[0].price, 9)}, a spread of ${sp < 0.001 ? 'under 0.001%' : pct(sp)}.${/binance/i.test(house) ? '' : ` ${house} was asked about, and its book is not read here, so this is Binance's.`}`;
  return { ...EMPTY, answer, liquidity_usd: dollars.test(y) ? cents(down + up) : null, slippage_pct: slip == null ? null : Number(slip.toFixed(4)), pool: sym, chain: null, sell_depth_usd: dollars.test(y) ? cents(down) : null, buy_depth_usd: dollars.test(y) ? cents(up) : null, spread_pct: Number(sp.toFixed(5)), basis: 'an order book', confidence: 0.9, verdict: 'measured', as_of: new Date().toISOString(), source: 'Binance public market data' };
}

// ---------- the answer ----------
const EMPTY = { liquidity_usd: null, slippage_pct: null, pool: null, chain: null };
export async function depth(question, rawPool, rawChain) {
  const a = readAsk(question, rawPool, rawChain), given = fromQuestion(a.q); if (given) return { answer: given.answer, ...EMPTY, ...given, confidence: 0.9, verdict: 'worked_out', as_of: new Date().toISOString() };
  const words = fromWords(a.q); if (words) return { ...EMPTY, ...words, confidence: 0.8, verdict: 'worked_out', as_of: new Date().toISOString() };
  const house = a.q.match(CENTRAL)?.[1]; if (house) { const b = await book(a, house).catch(() => null); if (b) return b; a.chain = null; a.dex = null; }
  if (a.named && !a.chain && !house && !findChain(a.q)) return none(EMPTY, notRead(a.named), { why: 'network' });
  // "a $2M sell of ETH" with no pool named: the coin's main dollar market is taken, and the answer names it.
  let taken = ''; if (!a.pair && !a.address) { const c = coinIn(a); if (c && (a.dollars || a.amount || /\b(?:depth|liquidity|slippage|spread|deep)\b/i.test(a.q))) { a.pair = [c, 'USDC']; taken = ` No pool was named, so the largest ${c}/USDC pool was read.`; } }
  if (!a.pair && !a.address) { const m = meaning(a.q); if (m) return { ...EMPTY, answer: m, basis: 'general', confidence: 0.6, verdict: 'explained', as_of: new Date().toISOString() }; }
  if (a.address && /^0x.{40}$/.test(a.address)) { const r = readAddress(a.address); if (r?.bad) return none(EMPTY, `${a.address} has a typing mistake: its capital letters do not match the address.`); }
  const got = await choose(a); if (got.why) return none(EMPTY, `${got.why}${house ? ` The order book of ${house} could not be read either.` : ''}`, { chain: a.chain?.name ?? null, why: a.pair || a.address ? 'no pool' : 'no pool named' });
  const { chain, seen } = got, evm = chain.evm !== false && /^0x[0-9a-fA-F]{40}$/.test(got.id);
  // Someone asking to be the last to sell, or about a token by its address, gets the exit test as well.
  const last = got.token && /\b(?:last|everyone|every(?:body)?|holders?|exit|get (?:back|out)|cash out|rug|dump)\b/i.test(a.q) ? await exit(got.token, chain.name, a.dollars && a.dollars <= 1e6 ? a.dollars : 100).catch(() => null) : null;
  let p = null, servers = 0, block = null, q = {};
  if (evm) {
    const reads = await askAll(chain, async u => {
      const p = await readPool(u, got.id); if (!p) throw new Upstream('not a pool we can read'); p.block = Number(BigInt(await rpc(u, 'eth_blockNumber', []))); return p;
    }).catch(e => { if (!seen) throw e; return []; });
    if (reads.length) { servers = reads.length; p = reads[0].v; p.url = chain.urls.find(u => new URL(u).hostname === reads[0].server); block = p.block; }
  }
  const s0 = p ? p.s0 : seen.baseToken.symbol, s1 = p ? p.s1 : seen.quoteToken.symbol, h0 = p ? Number(p.b0) / 10 ** p.d0 : Number(seen.liquidity.base) || 0, h1 = p ? Number(p.b1) / 10 ** p.d1 : Number(seen.liquidity.quote) || 0, price = p ? p.price : Number(seen.priceNative);
  // Dollars: a dollar coin counts as one dollar; otherwise the coin's own price is read, or the pool list's.
  let u0 = DOLLAR.test(s0) ? 1 : null, u1 = DOLLAR.test(s1) ? 1 : null; if (u1 == null && u0 != null) u1 = u0 / price; if (u0 == null && u1 != null) u0 = u1 * price;
  if (u0 == null) { const bare = s => (/^W(ETH|BTC|BNB|AVAX|POL|MATIC|SOL)$/i.test(s) ? s.slice(1) : /^cbBTC$/i.test(s) ? 'BTC' : null), key = bare(s1) || bare(s0), r = seen?.priceUsd ? null : key && (await priceOf(key.toUpperCase()).catch(() => null))?.price;
    if (r) { if (bare(s1)) { u1 = r; u0 = r * price; } else { u0 = r; u1 = r / price; } } else if (seen?.priceUsd) { const b = low(seen.baseToken.address) === low(p ? p.t0 : seen.baseToken.address); if (b) { u0 = Number(seen.priceUsd); u1 = u0 / price; } else { u1 = Number(seen.priceUsd); u0 = u1 * price; } } }
  const total = u0 != null ? h0 * u0 + h1 * u1 : Number(seen?.liquidity?.usd) || null;
  // Which side is sold: the coin named with the amount, otherwise the one that is not a dollar coin.
  const isIt = (sym, unit) => { const w = low(WRAP[unit] || unit), s = low(sym); return s === low(unit) || s === w || (w === 'wbtc' && s === 'cbbtc') || (w === 'wpol' && s === 'wmatic'); };
  let zero = got.token && p ? low(p.t0) === low(got.token) : got.token ? low(seen.baseToken.address) === low(got.token) : a.amount && isIt(s1, a.amount.unit) ? false : a.amount && isIt(s0, a.amount.unit) ? true : !DOLLAR.test(s0) && (DOLLAR.test(s1) || !a.pair || isIt(s0, a.pair[0]));
  if (a.side === 'buy' && a.amount && DOLLAR.test(zero ? s0 : s1)) a.side = 'sell'; // "buy ETH with 50,000 USDC" sells the dollars
  const X = zero ? s0 : s1, Y = zero ? s1 : s0, ux = zero ? u0 : u1, uy = zero ? u1 : u0, spot = zero ? price : 1 / price, stated = a.amount || a.dollars, size = a.amount ? a.amount.n : ux ? (a.dollars || 10000) / ux : null;
  const buy = a.side === 'buy', dX = p ? (zero ? p.d0 : p.d1) : 18, dY = p ? (zero ? p.d1 : p.d0) : 18;
  let rough = false, out = null, fee = p?.fee ?? null, down = null, up = null;
  if (p && size > 0) {
    if (p.kind === 'range') {
      const f = a.band / 100, S = 10n ** 18n, sq = k => p.sqrt * root(BigInt(Math.round(k * 1e12)) * 10n ** 24n) / S, lo = sq(1 - f), hi = sq(1 + f), lots = 2n ** 127n - 1n;
      const all = quoters(chain.key), own = all.length ? await many(p.url, all.map(x => [x, '0xc45a0155'])).catch(() => []) : [], Q = all[own.findIndex(h => h && low(at(h, 0)) === low(p.factory))];
      const r = !Q ? [] : await many(p.url, [[Q, buy ? '0xbd21704a' + quote(p, !zero, big(size, dX)).slice(10) : quote(p, zero, big(size, dX))], [Q, quote(p, true, lots, lo)], [Q, quote(p, false, lots, hi)]]).catch(() => []);
      if (r[0]) out = Number(num(r[0])) / 10 ** dY; down = r[1] && u1 != null ? Number(num(r[1])) / 10 ** p.d1 * u1 : null; up = r[2] && u0 != null ? Number(num(r[2])) / 10 ** p.d0 * u0 : null; if (!zero) [down, up] = [up, down];
      // No quoter for this exchange: worked out from the money active at the current price, which holds while the price moves little.
      if (out == null && p.L > 0) { const s = Number(p.sqrt) / 2 ** 96, raw = size * 10 ** dX, g = raw * (1 - (fee || 0)); if (!buy) { const t = zero ? p.L * s / (p.L + g * s) : s + g / p.L; out = (zero ? p.L * (s - t) : p.L * (1 / s - 1 / t)) / 10 ** dY; if (Math.abs((t / s) ** 2 - 1) > 0.02) out = null; else rough = true; } }
    } else if (p.kind === 'plain') {
      const x = Number(zero ? p.r0 : p.r1) / 10 ** dX, y = Number(zero ? p.r1 : p.r0) / 10 ** dY;
      if (p.getter && !buy) { const [h] = await many(p.url, [[got.id, '0xf140a35a' + word(big(size, dX)) + adr(zero ? p.t0 : p.t1)]]).catch(() => []); if (h) out = Number(num(h)) / 10 ** dY; }
      else if (!p.getter) { if (/pancake/i.test(seen?.dexId)) fee = 0.0025; if (buy) out = size < x ? y * size / ((x - size) * (1 - fee)) : null; else { const e = size * (1 - fee); out = y * e / (x + e); } const s = Math.sqrt(1 - a.band / 100), t = Math.sqrt(1 + a.band / 100); down = uy == null ? null : y * (1 - s) * uy; up = ux == null ? null : x * (1 - 1 / t) * ux; }
    }
  }
  const wantDepth = /\b(?:depth|deep|bids?|asks?|within|absorb|order ?book)\b/i.test(a.q) || !(stated || a.claim != null);
  const flat = !p && !evm && seen && /cpmm|v4|amm/i.test((seen.labels || []).join(' ') + seen.dexId) && /raydium|pumpswap/i.test(seen.dexId) && !/CLMM/i.test((seen.labels || []).join(' '));
  if (out == null && flat && size > 0) { const x = zero ? h0 : h1, y = zero ? h1 : h0; fee = 0.0025; if (!buy) { const e = size * (1 - fee); out = y * e / (x + e); } }
  const whole = out == null ? null : buy ? 100 * (out / (size * spot) - 1) : 100 * (1 - out / (size * spot)), slip = whole == null ? null : fee ? Math.max(0, buy ? 100 * ((1 + whole / 100) * (1 - fee) - 1) : 100 * (1 - (1 - whole / 100) / (1 - fee))) : Math.max(0, whole), back = out != null && uy != null ? out * uy : null;
  const name = `${seen ? label(seen) : got.uni || (p?.kind === 'range' && p.fee) ? 'Uniswap v3' : 'the'} ${zero || !DOLLAR.test(s0) ? `${s0}/${s1}` : `${s1}/${s0}`}${fee ? ` ${pct(fee * 100)}` : ''} pool on ${chain.name}`.replace(/^the /, '');
  const deal = out == null ? (stated ? `How much a sale of that size would bring back could not be worked out for this kind of pool.` : '') : buy ? `Buying ${show(size)} ${X} costs about ${show(out)} ${Y}${back != null && !DOLLAR.test(Y) ? ` (${usd(back)})` : ''}.` : `Selling ${show(size)} ${X}${ux && !DOLLAR.test(X) ? ` (${usd(size * ux)})` : ''} brings back about ${show(out)} ${Y}${back != null && !DOLLAR.test(Y) ? ` (${usd(back)})` : ''}.`;
  const cost = slip == null ? '' : ` Expected slippage is ${rough ? 'about ' : ''}${pct(slip)}${fee ? `, plus the ${pct(fee * 100)} pool fee` : ', pool fee included'}${ux ? `: ${usd(Math.max(0, whole / 100 * size * ux))} in all` : ''}.`;
  const band = wantDepth && down != null && up != null ? ` Depth within ${pct(a.band)} of the price: ${usd(down)} on the sell side (bids) and ${usd(up)} on the buy side (asks).` : '';
  const est = rough ? ' This is an estimate from the money active at the current price.' : '';
  const holds = total != null ? `The ${name} holds ${usd(total)} of liquidity: ${show(h0)} ${s0} and ${show(h1)} ${s1}.` : `The ${name} holds ${show(h0)} ${s0} and ${show(h1)} ${s1}.`;
  const enough = a.claim == null ? '' : /\b(?:absorb|support|handle|sell|within|depth)\b/i.test(a.q) && down != null && /\b(?:within|depth)\b/i.test(a.q) ? (down >= a.claim ? `Yes, ${usd(down)} can be sold` : `No, only ${usd(down)} can be sold`) + ` within ${pct(a.band)} of the price. ` : total == null ? '' : total >= a.claim ? `Yes, it holds more than ${usd(a.claim)}. ` : `No, it holds less than ${usd(a.claim)}. `;
  const most = a.q.match(/\b(?:under|below|less than|within|stays? (?:at|in)|at most|no more than|exceeds?|over|above|more than)\s*(\d*\.?\d+)\s*(%|percent|bps|basis points?)\s*(?:of\s+)?(?:slippage|price impact|impact)/i), cap = most ? Number(most[1]) / (/%|percent/i.test(most[2]) ? 1 : 100) : null, asks = /^\s*(?:is|are|does|do|can|could|verify|confirm|check|will|would)\b/i.test(a.q);
  const held = cap == null || slip == null || !asks || !stated ? '' : (/exceed|over|above|more/i.test(most[0]) && !/no more/i.test(most[0]) ? slip > cap : slip <= cap) ? 'Yes. ' : 'No. ';
  const spread = /\bspread\b/i.test(a.q) && fee ? ` A pool has no order book; its effective bid-ask spread is about ${pct(200 * fee)}, twice the fee.` : '';
  const real = got.token || /\breal\b|\bget back\b/i.test(a.q) ? (uy != null ? ` Sellers of ${X} can only be paid from the ${Y} side, ${usd((zero ? h1 : h0) * uy)}.` : '') : '', exitSay = last?.you_get_back_last_usd != null ? ` If every other holder sold first, ${usd(last.spend_usd)} put in now would bring back ${usd(last.you_get_back_last_usd)}.` : '', trap = last?.warning ? ` ${last.warning}` : '';
  const lead = stated && deal ? `${enough}${held}${deal}${cost}${est}${spread}${band} ${holds}` : `${enough}${holds}${band}${spread}`, tail = `${p ? ` Price ${show(spot, 8)} ${Y} per ${X}, block ${block}.` : ` Price ${show(spot, 8)} ${Y} per ${X}, from DexScreener's list.`}`;
  const answer = `${lead}${real}${exitSay}${trap}${taken}${house ? ` The order book of ${house} could not be read, so this is a pool on a blockchain instead.` : ''}${tail}`.replace(/\s+/g, ' ').trim();
  return { answer, liquidity_usd: cents(total), pool: got.id, chain: chain.name, slippage_pct: slip == null ? null : Number(slip.toFixed(4)), price_impact_and_fee_pct: whole == null ? null : Number(whole.toFixed(4)), side: a.side, size: size == null ? null : Number(size.toPrecision(8)), size_token: X, you_get: out == null ? null : Number(out.toPrecision(10)), you_get_token: Y, you_get_usd: cents(back), depth_band_pct: a.band, sell_depth_usd: cents(down), buy_depth_usd: cents(up), pool_fee_pct: fee == null ? null : Number((fee * 100).toFixed(4)), reserves: { [s0]: Number(h0.toPrecision(10)), [s1]: Number(h1.toPrecision(10)) }, price: Number(spot.toPrecision(10)), block_number: block, ...(last && { you_get_back_last_usd: last.you_get_back_last_usd }), servers, as_of: new Date().toISOString(), confidence: p ? (servers > 1 ? 0.95 : 0.85) : 0.7, verdict: a.claim != null && total != null ? (/^Yes/.test(enough) ? 'enough' : 'not_enough') : 'measured', source: `${p ? `${chain.name}, read from the pool's own contract` : 'DexScreener'}${p && seen ? '; pool found through DexScreener' : ''}`, limits: 'One pool only. A token\'s own sell tax or a block on selling is not checked here. Prices move with every block. Not financial advice.' };
}
export { exact };
