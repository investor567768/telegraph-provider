import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { answer, parseHeight, parseWhen, subsidySats, compute, cache } from '../api/hashprice.js';

// Shapes follow the public mempool.space, Blockstream Esplora, Chainlink and CoinGecko answers. Values are illustrative.
const D = 1.5e14;
const mblock = (h, fees, d = D) => ({ id: `hash${h}`, height: h, timestamp: 1796500000 - (927000 - h) * 600, difficulty: d, extras: { totalFees: fees } });
const MEMPOOL_TIP = [mblock(927000, 2000000), mblock(926999, 3000000), mblock(926998, 1000000)];
const eblock = (h, d = D) => ({ id: `hash${h}`, height: h, timestamp: 1796500000 - (927000 - h) * 600, difficulty: d, previousblockhash: `hash${h - 1}` });

let calls, mode;
test.beforeEach(() => {
  cache.clear(); calls = []; mode = {};
  globalThis.fetch = async (url, o) => {
    calls.push(url);
    const reply = (status, body) => ({ ok: status < 400, status, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) });
    if (url.startsWith('https://mempool.space')) {
      if (mode.mempoolDown) return reply(503, {});
      if (url.endsWith('/v1/blocks')) return reply(200, MEMPOOL_TIP);
      if (url.endsWith('/v1/blocks/840000')) return reply(200, [mblock(840000, 3700000000)]);
      if (url.includes('/v1/blocks/')) return reply(200, [mblock(927000, 2000000)]);
      if (url.endsWith('/v1/prices')) return mode.noPrice ? reply(200, {}) : reply(200, { time: 1796500000, USD: 100000 });
      if (url.includes('historical-price')) return reply(200, { prices: [{ time: 1713571200, USD: 64000 }] });
    }
    if (url.startsWith('https://blockstream.info')) {
      if (mode.esploraDown) return reply(503, {});
      if (url.endsWith('/blocks/tip/height')) return reply(200, '927000');
      const bh = url.match(/block-height\/(\d+)$/);
      if (bh) return +bh[1] > 927000 ? reply(404, 'Block not found') : reply(200, `hash${bh[1]}`);
      const tx = url.match(/block\/hash(\d+)\/txs\/0$/);
      if (tx) return reply(200, [{ vout: [{ value: subsidySats(+tx[1]) + 2000000 }, { value: 0 }] }]);
      const b = url.match(/block\/hash(\d+)$/);
      if (b) return reply(200, eblock(+b[1], mode.diffGap ? D * 1.01 : D));
    }
    if (o?.method === 'POST' && !mode.noPrice) { const d = JSON.parse(o.body).params[0].data, w = n => BigInt(n).toString(16).padStart(64, '0'), at = Math.floor(Date.now() / 1000) - 60, out = d === '0x7284e416' ? '0x' + w(32) + w(9) + Buffer.from('BTC / USD').toString('hex').padEnd(64, '0') : d === '0x313ce567' ? '0x8' : '0x' + [1, 9900000000000, at, at, 1].map(w).join(''); return { ok: true, status: 200, json: async () => ({ result: out }) }; }
    if (url.includes('api.coingecko.com')) return mode.noPrice ? reply(500, {}) : reply(200, { market_data: { current_price: { usd: 98000 } } });
    return reply(404, {});
  };
});

test('subsidy halves every 210,000 blocks', () => {
  assert.equal(subsidySats(0), 5000000000);
  assert.equal(subsidySats(839999), 625000000);
  assert.equal(subsidySats(840000), 312500000);
  assert.equal(subsidySats(1050000), 156250000);
  assert.equal(subsidySats(64 * 210000), 0);
});

test('arithmetic matches the published formula', () => {
  const r = compute({ height: 927000, difficulty: D, avgFeesSats: 2000000, btcUsd: 100000 });
  const expect = 1e15 * 86400 / (D * 2 ** 32) * (312500000 + 2000000);
  assert.equal(r.hashprice_sats_per_ph_day, Math.round(expect));
  assert.equal(r.hashprice_usd_per_ph_day, Math.round(expect / 1e8 * 100000 * 100) / 100);
  assert.equal(r.hashrate_eh_s, Math.round(D * 2 ** 32 / 600 / 1e18 * 100) / 100);
  assert.ok(r.hashprice_sats_per_ph_day > 40000 && r.hashprice_sats_per_ph_day < 45000);
});

test('block height input: latest words, formatted numbers, refusals', () => {
  assert.equal(parseHeight(''), null); assert.equal(parseHeight('latest'), null); assert.equal(parseHeight('current Bitcoin block'), null);
  assert.equal(parseHeight('870,000'), 870000); assert.equal(parseHeight('block #870000'), 870000);
  assert.equal(typeof parseHeight('yesterday afternoon').at, 'number');
  assert.equal(parseHeight('What is Bitcoin hashprice per PH/s per day at current difficulty and fee levels?'), null);
  assert.throws(() => parseHeight('block 12x9'), e => e.status === 400);
  assert.throws(() => parseHeight('Litecoin latest'), e => e.status === 422);
});

test('latest: mempool.space blocks, average fees, price, cross-check agrees', async () => {
  const r = await answer({});
  assert.equal(r.block_height, 927000);
  assert.equal(r.avg_fees_sats, 2000000);
  assert.deepEqual(r.fee_window, { blocks: 3, from_height: 926998, to_height: 927000 });
  assert.equal(r.btc_usd, 100000); assert.equal(r.price_source, 'mempool.space prices');
  assert.equal(r.cross_check.agreed, true); assert.equal(r.confidence, 1);
  assert.equal(r.verdict, 'computed');
  assert.match(r.reason, /1 PH\/s earns about/);
  assert.equal(r.source_url, 'https://mempool.space/block/hash927000');
});

test('given height uses that block and the price on that day', async () => {
  const r = await answer({ block_height: '840000' });
  assert.equal(r.block_height, 840000); assert.equal(r.subsidy_sats, 312500000);
  assert.equal(r.btc_usd, 64000);
  assert.ok(calls.some(u => u.includes('historical-price')));
});

test('mempool.space down: Esplora fallback reads fees from coinbase transactions', async () => {
  mode.mempoolDown = true;
  const r = await answer({ block_height: 'latest' });
  assert.equal(r.block_height, 927000);
  assert.equal(r.avg_fees_sats, 2000000);
  assert.equal(r.fee_window.blocks, 6);
  assert.equal(r.btc_usd, 99000); assert.match(r.price_source, /Chainlink/);
  assert.equal(r.confidence, 0.85); assert.match(r.cross_check.note, /Primary source failed/);
});

test('sources disagree on difficulty: answer kept, confidence lowered', async () => {
  mode.diffGap = true;
  const r = await answer({});
  assert.equal(r.cross_check.agreed, false); assert.equal(r.confidence, 0.6);
});

test('no price anywhere: sats answer stands, USD left empty and said so', async () => {
  mode.noPrice = true;
  const r = await answer({});
  assert.ok(r.hashprice_sats_per_ph_day > 0);
  assert.equal(r.hashprice_usd_per_ph_day, null);
  assert.match(r.reason, /no BTC price/);
});

test('future block refused with 404; both sources down is 502', async () => {
  mode.mempoolDown = true;
  await assert.rejects(answer({ block_height: '9999999' }), e => e.status === 404);
  mode.esploraDown = true;
  await assert.rejects(answer({}), e => e.status === 502);
});

test('handler returns JSON with CORS and a readable error', async () => {
  const out = { headers: {} };
  const res = { setHeader: (k, v) => { out.headers[k] = v; }, end: b => { out.body = JSON.parse(b); }, set statusCode(s) { out.status = s; } };
  await handler({ url: '/api/hashprice?block_height=dogecoin' }, res);
  assert.equal(out.status, 422); assert.equal(out.body.verdict, 'not_covered');
  assert.equal(out.headers['access-control-allow-origin'], '*');
  await handler({ url: '/api/hashprice' }, res);
  assert.equal(out.status, 200); assert.equal(out.body.block_height, 927000);
});

test('dates and relative times resolve to the block mined at or before them', () => {
  const now = Date.UTC(2026, 11, 7, 12);
  assert.equal(parseWhen('2026-11-01', now), Math.floor(Date.UTC(2026, 10, 1, 23, 59, 59) / 1000));
  assert.equal(parseWhen('3 days ago', now), Math.floor((now - 3 * 86400000) / 1000));
  assert.equal(parseWhen('last week', now), Math.floor((now - 7 * 86400000) / 1000));
  assert.ok(parseWhen('1 Nov 2026', now) > 0);
  assert.equal(parseWhen('a date with no year', now), null);
});

test('a date question is answered at the block mined then', async () => {
  const base = globalThis.fetch;
  globalThis.fetch = async (url) => url.includes('/v1/mining/blocks/timestamp/') ? { ok: true, status: 200, text: async () => JSON.stringify({ height: 840000, hash: 'hash840000', timestamp: 1713571767 }) } : base(url);
  const r = await answer({ block_height: '2024-04-20' });
  assert.equal(r.block_height, 840000); assert.ok(r.asked_time.startsWith('2024-04-20'));
  assert.match(r.reason, /last one mined at or before/);
});

test('latest: fees over a full day of blocks and measured hashrate are used when available', async () => {
  const base = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (url.endsWith('/v1/mining/reward-stats/144')) return { ok: true, status: 200, text: async () => JSON.stringify({ startBlock: 926857, endBlock: 927000, totalReward: '45288000000', totalFee: '288000000', totalTx: '500000' }) };
    if (url.endsWith('/v1/mining/hashrate/3d')) return { ok: true, status: 200, text: async () => JSON.stringify({ currentHashrate: 1.05e21, currentDifficulty: 1.5e14 }) };
    return base(url);
  };
  const r = await answer({});
  assert.equal(r.fee_window.blocks, 144); assert.equal(r.avg_fees_sats, 2000000);
  assert.equal(r.hashrate_eh_s, 1050); assert.match(r.hashrate_basis, /measured/);
  assert.ok(r.hashrate_implied_eh_s > 0 && r.hashrate_implied_eh_s !== 1050);
  assert.ok(r.hashprice_sats_per_ph_day_at_measured_hashrate > 0);
});
