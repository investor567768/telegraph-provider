import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decide } from '../lib/run-or-pause.js';

const now = '2026-12-25T07:48:06Z';
const hashprice = { hashprice_usd_per_ph_day: 23.29, block_time: '2026-12-25T07:35:08Z' };
const power = (usd, start = '2026-12-25T07:45:00Z', end = '2026-12-25T07:50:00Z') => ({ lmp_usd_per_mwh: usd, interval_start: start, interval_end: end });
const at = (usd, more = {}) => decide({ hashprice, power: power(usd), jPerTh: 17.5, now, ...more });

test('the recorded run gives the decision posted on Mission 12', () => {
  const log = JSON.parse(readFileSync(new URL('../docs/mission-12/request-log-2026-12-25.json', import.meta.url))), by = id => log.requests.find(r => r.id === id).reply;
  const d = decide({ hashprice: by('hashprice').answer, power: by('power').answer, jPerTh: log.j_per_th, now: log.decided_at });
  assert.equal(d.decision, 'RUN'); assert.equal(d.break_even_usd_per_mwh, 55.45);
  assert.deepEqual(d.per_ph_per_day, { mwh: 0.42, revenue_usd: 23.29, power_usd: 0.49, margin_usd: 22.8 });
  assert.match(by('routed').answer.answer, /could not obtain/); assert.equal(by('routed').cost_usd, 0);
  assert.ok(!/anjoman_/.test(JSON.stringify(log)));
});
test('simulated prices: a high one pauses, a negative one runs, the break-even itself pauses', () => {
  assert.equal(at(100).decision, 'PAUSE'); assert.equal(at(100).per_ph_per_day.margin_usd, -18.71);
  assert.equal(at(-20).decision, 'RUN'); assert.equal(at(-20).per_ph_per_day.margin_usd, 31.69);
  assert.equal(at(0).decision, 'RUN'); assert.equal(at(23.29 / 0.42).decision, 'PAUSE');
});
test('a missing, stale or future input is a HOLD, never a guess', () => {
  assert.match(decide({ hashprice, power: undefined, jPerTh: 17.5, now }).reason, /would be a guess/);
  assert.match(decide({ hashprice: undefined, power: power(5), jPerTh: 17.5, now }).reason, /No hashprice/);
  assert.match(decide({ hashprice, power: power(null), jPerTh: 17.5, now }).reason, /No power price/);
  assert.match(decide({ hashprice, power: power(5, '2026-12-25T06:00:00Z', '2026-12-25T06:05:00Z'), jPerTh: 17.5, now }).reason, /too old/);
  assert.match(decide({ hashprice, power: { lmp_usd_per_mwh: 5 }, jPerTh: 17.5, now }).reason, /too old/);
  assert.match(decide({ hashprice, power: power(5, '2026-12-25T09:00:00Z', '2026-12-25T10:00:00Z'), jPerTh: 17.5, now }).reason, /not started/);
  assert.match(decide({ hashprice: { ...hashprice, block_time: '2026-12-25T01:00:00Z' }, power: power(5), jPerTh: 17.5, now }).reason, /too old/);
  for (const j of [0, -1, 500, NaN, undefined]) assert.equal(at(5, { jPerTh: j }).decision, 'HOLD');
});
