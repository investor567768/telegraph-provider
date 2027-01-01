import test from 'node:test';
import assert from 'node:assert/strict';
import { MINERS } from '../app/miners.js';
import { LIVE, check, summary } from '../tools/uptime.mjs';

const price = MINERS.find(m => m.id === '7360'), tx = MINERS.find(m => m.id === '7370');
const reply = (body, status = 200) => async () => ({ ok: status < 400, status, json: async () => body, headers: { get: () => 'MISS' } });

test('all eighteen live miners are checked, each once', () => { assert.equal(LIVE.length, 18); assert.equal(new Set(LIVE.map(m => m.id)).size, 18); });
test('a miner without a headline still counts as answered only when it says something', async () => {
  const exit = MINERS.find(m => m.path === 'exit-check');
  assert.equal((await check(exit, '', reply('Selling 50 ETH returns about 81,650 USDC.'))).result, 'answered');
  assert.equal((await check(exit, '', reply('Unknown: no pool was found.'))).result, 'unknown');
  assert.equal((await check(exit, '', reply({}))).result, 'unknown');
});
test('a real answer, an honest unknown and a failure are told apart', async () => {
  assert.equal((await check(price, '', reply({ answer: 'Bitcoin is $50,000.', price_usd: 50000 }))).result, 'answered');
  assert.equal((await check(tx, '', reply('The transaction succeeded (status: confirmed) on Celo.'))).result, 'answered');
  assert.equal((await check(price, '', reply({ answer: 'Unknown: no source answered.', price_usd: null }))).result, 'unknown');
  assert.equal((await check(price, '', reply({ error: 'x' }, 502))).result, 'failed');
  assert.equal((await check(price, '', async () => { throw new Error('down'); })).result, 'failed');
});
test('the page never rounds a failure away', () => {
  const rows = Array.from({ length: 2000 }, (_, i) => `2026-12-31T18:00:00Z,7360,${i ? 'answered' : 'failed'},200,900,MISS`);
  const page = summary(['time_utc,miner,result,http_status,milliseconds,cache', ...rows].join('\n'));
  assert.match(page, /\*\*99\.9% answered:\*\* 1999 of 2000/); assert.match(page, /\| #7360 \| failed \| 200 \|/);
});
