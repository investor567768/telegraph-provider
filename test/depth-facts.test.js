// Offline. A made-up blockchain with one Uniswap v3 style pool (all its money active) and one plain pool. The right answers are
// worked out in each test from the pool's own formula, not taken from the code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { depth, readAsk, fromQuestion } from '../lib/depth-facts.js';
import handler from '../api/web-facts.js';

const WETH = '0x4200000000000000000000000000000000000006', USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', TOK = '0x' + '77'.repeat(20), RANGE = '0x' + 'a1'.repeat(20), PLAIN = '0x' + 'b2'.repeat(20), FACTORY = '0x' + 'fa'.repeat(20), QUOTER = '0x3d4e44Eb1374240CE5F1B871ab261CD16335B76a';
const low = s => String(s).toLowerCase(), word = v => BigInt(v).toString(16).padStart(64, '0'), adr = a => low(a).slice(2).padStart(64, '0'), str = s => word(32) + word(s.length) + Buffer.from(s).toString('hex').padEnd(64, '0');
const near = (a, b, t = 0.002) => assert.ok(Math.abs(a - b) <= t * Math.max(1e-9, Math.abs(b)), `${a} is not close to ${b}`);
const PRICE = 3000, S = Math.sqrt(PRICE * 10 ** (6 - 18)), L = 5e18; // token0 WETH (18 decimals), token1 USDC (6)
const E = 10n ** 18n;
export function world({ factory = FACTORY, noQuoter = false, dex = [], rug = null } = {}) {
  const bal = { [low(RANGE)]: { [low(WETH)]: 2000n * E, [low(USDC)]: 9000000n * 10n ** 6n }, [low(PLAIN)]: { [low(TOK)]: 1000000n * E, [low(WETH)]: 100n * E } };
  const read = (to, d) => { to = low(to); const f = d.slice(2, 10), a = i => '0x' + d.slice(10 + 64 * i + 24, 74 + 64 * i), n = i => BigInt('0x' + d.slice(10 + 64 * i, 74 + 64 * i));
    if ([WETH, USDC, TOK].map(low).includes(to)) { if (f === '313ce567') return word(to === low(USDC) ? 6 : 18); if (f === '95d89b41') return str(to === low(USDC) ? 'USDC' : to === low(WETH) ? 'WETH' : 'TOK'); if (f === '70a08231') return word(bal[a(0)]?.[to] ?? 0n); return null; }
    if (to === low(RANGE)) return { '0dfe1681': adr(WETH), d21220a7: adr(USDC), ddca3f43: word(500), '3850c7bd': word(BigInt(Math.round(S * 2 ** 96))) + word(0).repeat(6), '1a686502': word(BigInt(L)), c45a0155: adr(FACTORY) }[f] ?? null;
    if (to === low(PLAIN)) return { '0dfe1681': adr(TOK), d21220a7: adr(WETH), '0902f1ac': word(1000000n * E) + word(100n * E) + word(1), c45a0155: adr('0x' + '11'.repeat(20)) }[f] ?? null;
    if (to === low(FACTORY) && f === '1698ee82') return adr(n(2) === 500n ? RANGE : '0x' + '0'.repeat(40));
    if (to === low(QUOTER) && !noQuoter) { if (f === 'c45a0155') return adr(factory); const zero = a(0) === low(WETH), amt = Number(n(2)), lim = Number(n(4)) / 2 ** 96, g = 1 - 0.0005;
      if (f === 'c6a5026a') { let t = zero ? L * S / (L + amt * g * S) : S + amt * g / L; if (lim) t = zero ? Math.max(t, lim) : Math.min(t, lim); return word(BigInt(Math.round(zero ? L * (S - t) : L * (1 / S - 1 / t)))) + word(0).repeat(3); }
      if (f === 'bd21704a') { const t = zero ? S - amt / L : 1 / (1 / S - amt / L); return word(BigInt(Math.round((zero ? L * (1 / t - 1 / S) : L * (t - S)) / g))) + word(0).repeat(3); } }
    return null; };
  const multi = d => { const b = d.slice(10), w = i => Number(BigInt('0x' + b.slice(64 * i, 64 * i + 64))), n = w(1), out = []; for (let i = 0; i < n; i++) { const s = 2 + w(2 + i) / 32, len = w(s + 3); out.push(read('0x' + b.slice(64 * s + 24, 64 * s + 64), '0x' + b.slice(64 * (s + 4), 64 * (s + 4) + 2 * len))); }
    const parts = out.map(r => word(r ? 1 : 0) + word(64) + word(r ? r.length / 2 : 0) + (r || '')); let off = 32 * n; return '0x' + word(32) + word(n) + parts.map(p => { const o = word(off); off += p.length / 2; return o; }).join('') + parts.join(''); };
  const ok = b => ({ ok: true, status: 200, json: async () => b });
  globalThis.fetch = async (url, o = {}) => { url = String(url);
    if (o.method === 'POST') { const { method, params } = JSON.parse(o.body); if (method === 'eth_blockNumber') return ok({ result: '0x64' }); if (method === 'eth_call') { const { to, data } = params[0]; const r = low(to) === low('0xcA11bde05977b3631167028862bE2a173976CA11') ? multi(data) : null; return ok(r ? { result: r } : { error: { message: 'execution reverted' } }); } return ok({ error: { message: 'no' } }); }
    if (url.includes('dexscreener')) return ok({ pairs: dex }); if (url.includes('coins/markets')) return ok([{ name: 'Ethereum', current_price: 3000, last_updated: new Date().toISOString() }]); if (url.includes('rugcheck') && rug) return ok(rug); return { ok: false, status: 503, json: async () => ({}) }; };
}
test('a sale into a Uniswap v3 pool: what comes back, the slippage, and the depth within 2%', async () => {
  world(); const r = await depth('What is the bid-ask depth and expected slippage on a 50 ETH sell into the WETH/USDC pool on base right now?');
  const t = L * S / (L + 50e18 * 0.9995 * S), back = L * (S - t) / 1e6; near(r.you_get, back); near(r.slippage_pct, 100 * (1 - back / (150000 * 0.9995)), 0.01); near(r.liquidity_usd, 2000 * 3000 + 9e6);
  near(r.sell_depth_usd, L * S * (1 - Math.sqrt(0.98)) / 1e6); near(r.buy_depth_usd, L * (1 / S) * (1 - 1 / Math.sqrt(1.02)) / 1e18 * 3000);
  assert.equal(r.pool, low(RANGE)); assert.equal(r.pool_fee_pct, 0.05); assert.equal(r.block_number, 100); assert.match(r.answer, /^Selling 50 WETH \(\$150,000\) brings back about [\d,]+ USDC\. Expected slippage is/); assert.doesNotMatch(r.answer, /NaN|undefined|null/);
});
test('a purchase is worked out the other way round', async () => { world(); const r = await depth('What slippage would buying 50 WETH cost in the WETH/USDC 0.05% pool on Base?'); const t = 1 / (1 / S - 50e18 / L); near(r.you_get, L * (t - S) / 0.9995 / 1e6); assert.equal(r.side, 'buy'); assert.match(r.answer, /^Buying 50 WETH costs about/); });
test('dollars, a band and a claim are read from the question', async () => {
  world(); const r = await depth('Slippage for selling $300,000 of ETH into WETH-USDC on Base, and depth within 1%?'); near(r.size, 100); assert.equal(r.depth_band_pct, 1);
  world(); assert.match((await depth('Does the WETH/USDC pool on Base have at least $20M in liquidity?')).answer, /^No, it holds less than \$20,000,000\. The Uniswap v3 WETH\/USDC 0\.05% pool on Base holds \$15,000,000/);
  world(); const y = await depth('Is there more than $10 million of liquidity in WETH/USDC on Base?'); assert.match(y.answer, /^Yes/); assert.equal(y.verdict, 'enough');
});
test('a quoter that belongs to another exchange is never used', async () => { world({ factory: '0x' + '99'.repeat(20), dex: [{ ...pair, dexId: 'aerodrome', labels: ['v3'], pairAddress: RANGE, baseToken: { address: WETH, symbol: 'WETH' }, quoteToken: { address: USDC, symbol: 'USDC' }, priceNative: '3000', priceUsd: '3000', liquidity: { usd: 15e6, base: 2000, quote: 9e6 } }] }); const r = await depth('Slippage on a 5 ETH sell into WETH/USDC on Base?'); assert.match(r.answer, /This is an estimate/); assert.equal(r.sell_depth_usd, null); near(r.you_get, L * (S - L * S / (L + 5e18 * 0.9995 * S)) / 1e6); });
const pair = { chainId: 'base', dexId: 'uniswap', labels: ['v2'], pairAddress: PLAIN, baseToken: { address: TOK, symbol: 'TOK' }, quoteToken: { address: WETH, symbol: 'WETH' }, priceNative: '0.0001', priceUsd: '0.3', liquidity: { usd: 600000, base: 1e6, quote: 100 } };
test('a plain pool, found by the token address, names the side that can pay sellers', async () => {
  world({ dex: [pair] }); const r = await depth(`If I sell 100,000 tokens of ${TOK} on Base, what do I really get back?`); const e = 100000 * 0.997; near(r.you_get, 100 * e / (1e6 + e)); near(r.liquidity_usd, 600000); assert.match(r.answer, /can only be paid from the WETH side, \$300,000/);
});
test('nothing found, a network we do not read and a question with no pool are refused', async () => {
  world(); assert.match((await depth('Liquidity of ZZZ/QQQ pool on Base?')).answer, /^Unknown: no ZZZ\/QQQ pool/); assert.match((await depth('Liquidity of WETH/USDC?', '', 'Tron')).answer, /not a network we read/); assert.match((await depth('How deep is it?')).answer, /^Unknown: name a pool/); assert.equal((await depth('How deep is it?')).liquidity_usd, null);
});
test('reserves and order books in the question are worked out as given', () => {
  const a = fromQuestion('A pool has 1,000 ETH and 3,000,000 USDC with a 0.3% fee. What slippage would selling 50 ETH incur?'); near(a.received, 3e6 * 49.85 / 1049.85); assert.match(a.answer, /5\.03% slippage/);
  const b = fromQuestion('Order book bids: 100 @ 10.00, 200 @ 9.95, 300 @ 9.90; asks: 150 @ 10.05, 200 @ 10.10. What is the slippage on a sell of 250?'); near(b.average_price, 9.97); near(b.slippage_pct, 0.3); near(b.spread, 0.05);
  const c = fromQuestion('bids: 5 @ 100, 5 @ 99. I sell 20.'); assert.match(c.answer, /too thin.*10 is left unfilled/); assert.equal(fromQuestion('What is the liquidity in WETH/USDC on Base?'), null);
});
test('pairs, fees and sizes are read as written', () => {
  const p = readAsk('slippage buying 1.5M PEPE in PEPE/WETH 0.3% pool on ethereum'); assert.deepEqual([p.pair, p.fee, p.amount.n, p.side, p.chain.key], [['PEPE', 'WETH'], 0.3, 1.5e6, 'buy', 'ethereum']);
  const s = readAsk('What is the bid/ask spread for cbBTC/USDC 5 bps pool on Base, selling 2 BTC?'); assert.deepEqual([s.pair, s.fee, s.amount], [['CBBTC', 'USDC'], 0.05, { n: 2, unit: 'BTC' }]);
});
test('the site answers at its own address', async () => { world(); const r = await new Promise(done => handler({ url: '/api/web-facts?view=depth&question=' + encodeURIComponent('Slippage on a 50 ETH sell into WETH/USDC on Base?') }, { setHeader() {}, end: b => done(JSON.parse(b)) })); assert.match(typeof r === 'string' ? r : r.answer, /^Selling 50 WETH/); });
test('a Solana pool from the pool list, and a small pool described in tokens', async () => {
  world({ dex: [{ chainId: 'solana', dexId: 'raydium', labels: ['CPMM'], pairAddress: 'Pool1111111111111111111111111111111111111111', baseToken: { address: 'Mint111111111111111111111111111111111111111', symbol: 'WIF' }, quoteToken: { address: 'So11111111111111111111111111111111111111112', symbol: 'SOL' }, priceNative: '0.01', priceUsd: '2', liquidity: { usd: 4e6, base: 1e6, quote: 1e4 } }] });
  const r = await depth('Slippage on selling 10,000 WIF into WIF/SOL on Solana?'); const e = 10000 * 0.9975; near(r.you_get, 1e4 * e / (1e6 + e)); assert.equal(r.servers, 0); assert.match(r.answer, /DexScreener's list/); assert.doesNotMatch(r.answer, /NaN|undefined|null/);
  const s = fromQuestion('A pool has 40 ETH and 9,000,000 tokens. What do I get back if I sell 1,000,000 tokens?'); near(s.received, 4); assert.match(s.answer, /brings back 4 ETH/);
});
