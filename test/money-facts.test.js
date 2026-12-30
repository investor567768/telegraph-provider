// Offline. Payment numbers are published examples; the made-up pools and counts are written out in each test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { route, holders, atBlock, payment, aba, luhn, iban, network } from '../lib/money-facts.js';
import { readTokens } from '../lib/depth-facts.js';
import handler from '../api/web-facts.js';
import { kinds } from '../lib/tx-kinds.js';

const low = s => String(s).toLowerCase(), word = v => BigInt(v).toString(16).padStart(64, '0'), ok = b => ({ ok: true, status: 200, json: async () => b }), miss = { ok: false, status: 404, json: async () => null };
const WETH = low('0x4200000000000000000000000000000000000006'), USDC = low('0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'), DAI = low('0x50c5725949A6F0c72E6C4a641F24049A917DB0Cb'), UNI = low('0x3d4e44Eb1374240CE5F1B871ab261CD16335B76a'), CAKE = low('0xB048Bbc1Ee6b733FFfCFb9e9CeF7375518e25997');
const DEC = { [WETH]: 18, [USDC]: 6, [DAI]: 18 }, WORTH = { [WETH]: 3000, [USDC]: 1, [DAI]: 1 };
// depth in dollars of each made-up pool: a swap of s dollars returns s * (1 - fee) * depth / (depth + s)
const chain = pools => { globalThis.fetch = async (url, o = {}) => { if (o.method !== 'POST') return miss; const { method, params } = JSON.parse(o.body); if (method === 'eth_blockNumber') return ok({ result: '0x64' }); const b = params[0].data.slice(10), w = i => Number(BigInt('0x' + b.slice(64 * i, 64 * i + 64))), n = w(1), out = [];
  for (let i = 0; i < n; i++) { const s = 2 + w(2 + i) / 32, len = w(s + 3), to = '0x' + b.slice(64 * s + 24, 64 * s + 64), d = b.slice(64 * (s + 4), 64 * (s + 4) + 2 * len), f = d.slice(0, 8), a = k => '0x' + d.slice(8 + 64 * k + 24, 72 + 64 * k), v = k => Number(BigInt('0x' + d.slice(8 + 64 * k, 72 + 64 * k))); let r = null;
    if (f === '313ce567') r = word(DEC[to]); else if (f === 'c45a0155') r = word(1); else if (f === 'c6a5026a') { const p = pools.find(x => x.at === to && x.fee === v(3) && x.pair.includes(a(0)) && x.pair.includes(a(1))); if (p) { const usd = v(2) / 10 ** DEC[a(0)] * WORTH[a(0)], got = usd * (1 - p.fee / 1e6) * p.depth / (p.depth + usd) / WORTH[a(1)]; r = word(BigInt(Math.floor(got * 1e6)) * 10n ** BigInt(DEC[a(1)] - 6)) + word(0).repeat(3); } } out.push(r); }
  const parts = out.map(r => word(r ? 1 : 0) + word(64) + word(r ? r.length / 2 : 0) + (r || '')); let off = 32 * n; return ok({ result: '0x' + word(32) + word(n) + parts.map(p => { const h = word(off); off += p.length / 2; return h; }).join('') + parts.join('') }); }; };
test('the pool that returns the most wins, and the others are named', async () => {
  chain([{ at: UNI, fee: 500, pair: [WETH, USDC], depth: 2e7 }, { at: UNI, fee: 3000, pair: [WETH, USDC], depth: 1e8 }, { at: CAKE, fee: 100, pair: [WETH, USDC], depth: 5e7 }]);
  const r = await route('What is the best route to swap 250,000 USDC into WETH on base right now, minimising slippage?'), want = 250000 * 0.9999 * 5e7 / (5e7 + 250000) / 3000;
  assert.ok(Math.abs(r.amount_out / want - 1) < 1e-4); assert.match(r.answer, /is the PancakeSwap v3 0\.01% pool, directly: about 82\.9\d+ WETH\. That costs about 0\.5\d?% in all: 0\.01% in pool fees and 0\.(49|5)% in slippage\. Next best: Uniswap v3 0\.3%/); assert.doesNotMatch(r.answer, /NaN|undefined|null/);
});
test('two pools in a row are taken when they return more', async () => { chain([{ at: UNI, fee: 10000, pair: [WETH, DAI], depth: 1e5 }, { at: UNI, fee: 500, pair: [WETH, USDC], depth: 1e8 }, { at: UNI, fee: 100, pair: [USDC, DAI], depth: 1e8 }]); const r = await route('Best route to sell 40 ETH for DAI on Base'); assert.match(r.best_route, /Uniswap v3 0\.05% into USDC, then Uniswap v3 0\.01%/); });
test('no size, no known token and no pool are refused', async () => { chain([]); for (const [q, m] of [['Best route for WETH/USDC on Base?', /two tokens and the size/], ['Best route to swap 5 ZZZ into USDC on Base', /do not know the contract of ZZZ/], ['Best route to swap 5 WETH into USDC on Base', /no pool that swaps/]]) assert.match((await route(q)).answer, m); });
test('swaps are read as people write them', () => { for (const [q, w] of [['Best venue to sell 40 ETH for USDC', ['WETH', 'USDC', 40]], ['a $500k USDC to WBTC trade', ['USDC', 'WBTC', 5e5]], ['1.5M USDT -> ETH', ['USDT', 'WETH', 1.5e6]], ['trade 100 WETH/USDC', ['WETH', 'USDC', 100]]]) { const r = readTokens(q); assert.deepEqual([r.from, r.to, r.amount], w, q); } });
test('holders: two counts, a claim, and nothing found', async () => {
  const say = (a, b) => { globalThis.fetch = async url => (String(url).includes('blockscout') && a ? ok({ holders_count: String(a), symbol: 'USDC' }) : String(url).includes('gopluslabs') && b ? ok({ result: { x: { holder_count: String(b), token_symbol: 'USDC' } } }) : miss); };
  say(5000000, 4100000); const r = await holders('How many distinct holder addresses does USDC on Base have?'); assert.equal(r.holders_count, 5000000); assert.match(r.answer, /5,000,000 holder addresses on Base, by Blockscout's count\. GoPlus counts 4,100,000/);
  say(null, 1200); assert.match((await holders('Does 0x' + '12'.repeat(20) + ' on BNB Chain have more than 1,000 holders?')).answer, /^Yes\. .*1,200 holder addresses on BNB Smart Chain, by GoPlus/); say(); assert.match((await holders('holders of USDC on Base')).answer, /^Unknown/);
});
test('an address at an earlier block: balance, count, claim, and a block that has not happened', async () => {
  const W = '0x' + '34'.repeat(20), node = (v, fail) => { globalThis.fetch = async (u, o) => { const { method } = JSON.parse(o.body); return ok(method === 'eth_blockNumber' ? { result: '0x1000000' } : fail ? { error: { message: 'missing trie node' } } : { result: '0x' + BigInt(v).toString(16) }); }; };
  node(1234500000000000000n); const r = await atBlock(`What was the ETH balance of ${W} at block 15,000,000 on ethereum?`); assert.equal(r.balance_gwei, 1234500000); assert.equal(r.block, 15000000); assert.match(r.answer, /held 1\.2345 ETH at block 15,000,000 on Ethereum\. \d independent servers agree/);
  node(42); const n = await atBlock(`How many transactions had ${W} sent by block 15000000 on Polygon?`); assert.equal(n.tx_count, 42); assert.equal(n.chain, 'Polygon'); node(1234500000000000000n); assert.match((await atBlock(`Verify that ${W} held 2 ETH at block 15000000`)).answer, /^No\./);
  node(0, true); assert.match((await atBlock(`Balance of ${W} at block 99000000 on ethereum?`)).answer, /has not happened yet/);
});
test('payment numbers follow their own rules', async () => {
  globalThis.fetch = async () => miss; assert.ok(aba('021000021') && !aba('123456789') && luhn('4111111111111111') && !luhn('4111111111111112') && iban('GB82WEST12345698765432').ok && !iban('GB82WEST12345698765433').ok); assert.deepEqual(['411111', '510510', '371449', '506105', '620000', '999999'].map(network), ['Visa', 'Mastercard', 'American Express', 'Verve', 'UnionPay', null]);
  const r = await payment('Is BIN 411111 a valid Visa, and is routing number 021000021 an active ACH route?'); assert.equal(r.valid, true); assert.match(r.answer, /^Yes\. BIN 411111 is in Visa's range.*JPMorgan Chase.*cannot be confirmed\.$/);
  assert.match((await payment('Validate BIN 510510 as Visa')).answer, /^No\. BIN 510510 is Mastercard, not Visa/); assert.match((await payment('Is SWIFT code CHASUS33 valid?')).answer, /bank CHAS, country United States/); assert.match((await payment('Is IBAN DE89 3704 0044 0532 0130 00 valid?')).answer, /^Yes\. .*it is from Germany/); assert.match((await payment('Card token pm_1Nxyz, last four 4242: is it active?')).answer, /only they can confirm/); const c = await payment('Is card 4111 1111 1111 1112 valid?'); assert.equal(c.valid, false); assert.doesNotMatch(JSON.stringify(c), /4111111111111112/);
});
test('each topic answers at its own address in plain text and leaves only its kind', async () => {
  globalThis.fetch = async () => miss; const call = u => new Promise(done => handler({ url: u }, { setHeader() {}, end: b => done(JSON.parse(b)) }));
  assert.match(await call('/api/web-facts?view=payment&question=' + encodeURIComponent('Is routing number 021000021 valid?')), /^Yes/); const k = (await kinds()).recent[0]; assert.equal(k.topic, 'payment'); assert.doesNotMatch(JSON.stringify(k), /021000021/);
});
test('the card list is read from our own copy, and nothing is sent anywhere', async () => { let asked = 0; globalThis.fetch = async () => { asked++; return miss; }; const r = await payment('Is BIN 411111 a valid Visa, and which bank issued it?'); assert.match(r.answer, /names JPMORGAN CHASE BANK, N\.A\. \(United States\) as its issuer, for a credit card/); assert.equal(r.issuing_country, 'United States'); assert.equal(asked, 0); });
test('the cost is measured against the price in the best pool itself', async () => {
  chain([{ at: UNI, fee: 3000, pair: [WETH, USDC], depth: 1e8 }, { at: CAKE, fee: 100, pair: [WETH, USDC], depth: 1e5 }]); const r = await route('Best route to swap 250,000 USDC into WETH on Base'); assert.equal(r.pool_fees_pct, 0.3); assert.ok(Math.abs(r.slippage_pct - 0.249) < 0.02, String(r.slippage_pct));
});
