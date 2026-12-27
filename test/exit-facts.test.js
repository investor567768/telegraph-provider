// Offline. The launch curve figures are the real ones of a token on 27 December 2026; the rest is worked out by hand in the comments.
import test from 'node:test';
import assert from 'node:assert/strict';
import { exit, lastOut, readCurve } from '../lib/exit-facts.js';

const near = (a, b, t = 0.01) => assert.ok(Math.abs(a - b) <= t * Math.max(1, Math.abs(b)), `${a} is not close to ${b}`);
test('no fee and nobody ahead: you get your money back', () => near(lastOut({ x: 100, y: 1e6, quoteUsd: 1, fee: 0, spend: 50 }), 50, 1e-9));
test('others selling first is worked out exactly', () => {
  // Pool 100 / 1000. Buy with 100 -> 500 tokens, pool 200 / 500. Others sell 500 -> pool 100 / 1000. You sell 500 -> 100 * 500 / 1500 = 33.33
  near(lastOut({ x: 100, y: 1000, quoteUsd: 1, fee: 0, spend: 100, first: 500 }), 33.3333, 1e-5);
});
test('selling together equals selling in turn, and more sellers never help you', () => { let was = Infinity; for (const first of [0, 1, 10, 1e3, 1e5, 1e7]) { const n = lastOut({ x: 40, y: 2e6, quoteUsd: 60, fee: 0.01, spend: 100, first }); assert.ok(n < was && n > 0); was = n; } });
test('a sell tax lowers it', () => assert.ok(lastOut({ x: 100, y: 1e6, quoteUsd: 1, fee: 0, spend: 1, tax: 0.5 }) < 0.51));

const M = '7T8KfqBrBrW7ZvgkhgzqvfogmBahRZ8bdsRqYS8Lpump', SOL = 'So11111111111111111111111111111111111111112';
const curve = (done = 0) => { const b = Buffer.alloc(81); b.writeBigUInt64LE(1048510043120693n, 8); b.writeBigUInt64LE(30700708595n, 16); b.writeBigUInt64LE(768610043120693n, 24); b.writeBigUInt64LE(700708595n, 32); b[48] = done; return b.toString('base64'); };
test('the launch curve is read as Pump.fun stores it', () => { const c = readCurve(curve()); assert.equal(c.real, 0.700708595); near(c.x * c.y, 32190000000, 1e-6); assert.throws(() => readCurve('AAAA')); });
const report = o => ({ creator: 'DQuN', creatorBalance: 0, token: { supply: 981938110496858, decimals: 6, freezeAuthority: null }, tokenMeta: { symbol: 'trueq' }, topHolders: [{ owner: 'POOL', uiAmountString: '975510043' }, { owner: 'a', uiAmountString: '1976436' }], markets: [{ pubkey: 'POOL', marketType: 'pump_fun', mintA: M, mintB: SOL, liquidityA: 'VA', liquidityB: 'POOL', lp: { quoteUSD: 42.5 } }], ...o });
function world({ rep = report(), info = curve(), bal = {}, dex = [], plus = {}, calls = {} }) {
  const ok = b => ({ ok: true, status: 200, json: async () => b });
  globalThis.fetch = async (url, o = {}) => { url = String(url);
    if (o.method === 'POST') { const { method, params } = JSON.parse(o.body); if (method === 'getAccountInfo') return ok({ result: { value: { data: [info, 'base64'] } } }); if (method === 'getTokenAccountBalance') return ok({ result: { value: { uiAmountString: bal[params[0]] } } }); const k = params[0].to.toLowerCase() + params[0].data.toLowerCase(), hit = Object.keys(calls).find(c => k.startsWith(c)); return ok({ result: hit ? '0x' + calls[hit].toString(16) : '0x0' }); }
    if (url.includes('rugcheck')) return rep ? ok(rep) : { ok: false, status: 503, json: async () => ({}) }; if (url.includes('coins/markets')) return ok([{ name: 'Solana', current_price: 60, last_updated: new Date().toISOString() }]); if (url.includes('dexscreener')) return ok({ pairs: dex }); if (url.includes('goplus')) return ok({ result: plus }); return { ok: false, status: 404, json: async () => ({}) }; };
}
test('a token everyone has left says so', async () => {
  world({}); const a = await exit(M); assert.equal(a.verdict, 'almost_everyone_has_left'); near(a.real_money_in_pool_usd, 42.04); assert.match(a.answer, /almost everyone has sold/); assert.match(a.answer, /holds none of it now/); near(a.tokens_held_by_others, 6428067, 0.001); assert.ok(!/NaN|undefined|\bsafe\b/.test(JSON.stringify(a)));
});
test('a pool with many holders ahead of you', async () => {
  const rep = report({ markets: [{ pubkey: 'POOL', marketType: 'pump_fun_amm', mintA: M, mintB: SOL, liquidityA: 'VA', liquidityB: 'VB', lp: { quoteUSD: 3000 } }], topHolders: [{ owner: 'POOL', uiAmountString: '100000000' }, { owner: 'a', uiAmountString: '300000000' }], creatorBalance: 98193811049685 });
  world({ rep, bal: { VA: '100000000', VB: '50' } }); const a = await exit(M, 'solana', '100'); assert.equal(a.verdict, 'most_could_be_lost'); assert.ok(a.you_get_back_last_usd < a.you_get_back_after_top10_usd && a.you_get_back_after_top10_usd < a.you_get_back_now_usd && a.you_get_back_now_usd < 100); assert.match(a.answer, /still holds 10\.0% of it/);
});
test('a pool type we cannot work out gives the money only', async () => { world({ rep: report({ markets: [{ pubkey: 'P', marketType: 'orca_whirlpool', mintA: M, mintB: SOL, liquidityA: 'VA', liquidityB: 'VB', lp: { quoteUSD: 9 } }] }), bal: { VA: '5', VB: '2' } }); const a = await exit(M); assert.equal(a.verdict, 'money_only'); assert.equal(a.you_get_back_last_usd, null); near(a.real_money_in_pool_usd, 120); });
const T = '0x' + 'aa'.repeat(20), P = '0x' + 'bb'.repeat(20), W = '0x' + 'cc'.repeat(20), of = a => '0x70a08231' + a.slice(2).padStart(64, '0');
const evmWorld = (labels, plus) => world({ dex: [{ chainId: 'base', dexId: 'uniswap', labels, pairAddress: P, baseToken: { address: T, symbol: 'FAKE' }, quoteToken: { address: W, symbol: 'WETH' }, priceUsd: '0.03', priceNative: '0.00001', liquidity: { base: 1e6, quote: 10 } }], plus: { [T]: plus }, calls: { [T + '0x313ce567']: 18n, [W + '0x313ce567']: 18n, [T + '0x18160ddd']: 10n ** 25n, [T + of(P)]: 10n ** 24n, [W + of(P)]: 10n ** 19n } });
test('an Ethereum-style pool, and a trap is called out', async () => {
  evmWorld(['v2'], { is_honeypot: '1', sell_tax: '0.1', creator_address: W, creator_balance: '0', holders: [{ address: T.replace('aa', 'dd'), balance: '2000000' }] }); let a = await exit(T, 'base'); near(a.real_money_in_pool_usd, 30000); assert.equal(a.tokens_held_by_others, 9e6); assert.ok(a.you_get_back_last_usd < 5); assert.match(a.warning, /cannot|not sold/i);
  evmWorld(['v3'], {}); a = await exit(T); assert.equal(a.verdict, 'money_only'); assert.equal(a.creator_holds, null);
});
test('what cannot be known is said', async () => {
  world({}); for (const q of ['', 'PEPE', '0x1234']) assert.match((await exit(q)).answer, /^Unknown/); assert.match((await exit(M, 'base')).answer, /Solana address/); assert.match((await exit(M, 'solana', '0')).answer, /amount/);
  world({ info: curve(1) }); assert.match((await exit(M)).answer, /left its launch curve/); world({ rep: report({ markets: [] }) }); assert.match((await exit(M)).answer, /no pool/);
  world({ rep: null }); await assert.rejects(exit(M), /could not be read/);
});
test('a big token gets no last one out figure, because it sells in many places', async () => {
  const amm = (id, size) => ({ pubkey: id, marketType: 'raydium', mintA: M, mintB: SOL, liquidityA: 'VA', liquidityB: 'VB', lp: { quoteUSD: size } });
  world({ rep: report({ markets: [amm('P', 2e6)] }), bal: { VA: '1000000', VB: '33000' } }); let a = await exit(M); assert.equal(a.verdict, 'sells_in_many_places'); assert.equal(a.you_get_back_last_usd, null); assert.match(a.answer, /would mislead/);
  world({ rep: report({ markets: [amm('P', 3000), amm('Q', 2900)] }), bal: { VA: '1000000', VB: '50' } }); a = await exit(M); assert.equal(a.verdict, 'sells_in_many_places');
  world({ rep: report({ markets: [amm('P', 3000), amm('Q', 100)], creatorBalance: 5000000 }), bal: { VA: '100000000', VB: '50' } }); a = await exit(M); assert.ok(a.you_get_back_last_usd > 0); assert.match(a.answer, /less than 0\.1%/);
});
