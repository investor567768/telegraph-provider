// Offline. Questions that bring their own figures. The right answer is worked out in the comment beside each.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fromWords, meaning } from '../lib/depth-words.js';
import { depth } from '../lib/depth-facts.js';
const ok = b => ({ ok: true, status: 200, json: async () => b }), miss = { ok: false, status: 503, json: async () => null };
test('a pool known by its total: impact, and the largest trade under a limit', () => {
  const a = fromWords('Pool has $5,000,000 in liquidity. What is the price impact of a $100,000 trade?'); assert.equal(a.slippage_pct, 3.8462); // 0.1 / (2.5 + 0.1)
  assert.match(fromWords('What slippage would a $50k sell take in a pool with $2M of liquidity? Is it under 3%?').answer, /^No\. .*4\.76%/); // 50 / 1050
  assert.match(fromWords('TVL is $40M in a constant product pool; how big a trade can I do with less than 1% slippage?').answer, /^About \$202,020 /); // 20M * 1 / 99
});
test('bids and asks as prices', () => { assert.equal(fromWords('Bid 1,999.50 and ask 2,000.50: what is the spread in basis points?').spread_pct, 0.05); assert.match(fromWords('Best bid 100.10 x 50, best ask 100.20 x 30. What is the mid price and spread?').answer, /spread is 0\.1, .*middle price of 100\.15/); assert.match(fromWords('Bid is 101 and ask is 100, what is the spread?').answer, /crossed/); });
test('depth within a range, and an order', () => { assert.match(fromWords('A market has $1.2M of bids within 1% and I want to sell $300k. Will slippage stay under 1%?').answer, /^Yes\. An order of \$300,000 would use 25%/); assert.match(fromWords('There is $200k of depth within 2%. What happens if I sell $500k?').answer, /\$300,000 of it would have to trade beyond/); });
test('venues compared by their depth', () => { assert.match(fromWords('Compare depth: Venue A shows $500k within 2%, Venue B shows $1.4M within 2%. Which is better for a $400k sell?').answer, /^Venue B is the better place for \$400,000: .*Venue A \$500,000 against Venue B \$1,400,000.*80% of the depth on Venue A and 28\.57%/); assert.match(fromWords('Uniswap has $3M of depth and Curve has $9M. Which is better for a stablecoin swap?').answer, /^Curve is the better place/); });
test('questions about a real pool are left alone, and a term is explained only when asked', () => { for (const q of ['What is the bid-ask depth and expected slippage on a 50 ETH sell into the WETH/USDC pool on base right now?', 'Does the WETH/USDC pool on Base have at least $20M in liquidity?', 'Slippage for selling $300,000 of ETH into WETH-USDC on Base, and depth within 1%?', 'Slippage on a $10,000 sell of PEPE in the PEPE/WETH pool on Ethereum']) assert.equal(fromWords(q), null, q); assert.match(meaning('What does liquidity depth mean?'), /^Depth is how much/); assert.equal(meaning('How deep is it?'), null); });
test('an order book on Binance, and one we cannot read', async () => {
  const book = { bids: [['100', '10'], ['99.5', '20'], ['90', '100']], asks: [['100.2', '5'], ['101', '30'], ['120', '9']] }; let url = ''; globalThis.fetch = async u => (String(u).includes('binance.vision') ? ((url = String(u)), ok(book)) : miss);
  const r = await depth('What is the slippage on a 25 SOL sell in SOL/USDT on Binance, and the depth within 1%?'); assert.match(url, /symbol=SOLUSDT/); assert.equal(r.slippage_pct, 0.3); // (1000 + 15 * 99.5) / 25 = 99.7
  assert.equal(r.sell_depth_usd, 2990); assert.match(r.answer, /^Selling 25 SOL brings in about \$2,493/); const k = await depth('Bid-ask spread of ETH/USD on Kraken?'); assert.match(url, /symbol=ETHUSDT/); assert.match(k.answer, /Kraken was asked about, and its book is not read here/);
});
