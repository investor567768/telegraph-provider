import test from 'node:test';
import assert from 'node:assert/strict';
import { temperature } from '../lib/temperature.js';

const NOW = Date.parse('2027-01-01T01:30:00Z'), ok = b => ({ ok: true, status: 200, json: async () => b });
const met = (a, b) => ({ properties: { timeseries: [['01', a], ['02', b]].map(([h, t]) => ({ time: `2027-01-01T${h}:00:00Z`, data: { instant: { details: { air_temperature: t } } } })) } });
const metar = (temp, mins = 20, extra = {}) => ({ icaoId: 'DNMM', name: 'Lagos/Murtala Muhammed Intl, LA, NG', lat: 6.58, lon: 3.32, temp, obsTime: NOW / 1000 - mins * 60, ...extra });
const from = (air, m) => ({ now: NOW, get: async url => { const x = /aviationweather/.test(url) ? air : m; if (x === 'down') throw new Error('down'); return x === 'empty' ? { ok: true, status: 204 } : ok(x); } });

test('two sources that agree: the middle, read between the hourly steps', async () => {
  const r = await temperature('Lagos', from([metar(27)], met(26, 27))); // 26.5 at half past
  assert.equal(r.temperature_c, 26.8); assert.equal(r.verdict, 'agreed'); assert.equal(r.sources_used, 2); assert.ok(r.confidence >= 0.95); assert.match(r.answer, /^It is 26\.8°C \(80\.2°F\) in Lagos, Nigeria now\./); assert.match(r.answer, /20 minutes ago/);
});
test('two that differ: the near thermometer is used, and the answer says so', async () => {
  const r = await temperature('What is the temperature in Lagos right now?', from([metar(33)], met(26, 26)));
  assert.equal(r.temperature_c, 33); assert.equal(r.verdict, 'sources_differ'); assert.match(r.answer, /differ by 7 degrees/); assert.ok(r.confidence < 0.7);
});
test('an old report, a far airport and a broken value are not used', async () => {
  for (const a of [metar(12, 200), metar(12, 10, { lat: 7.4 }), metar(null), metar(99)]) { const r = await temperature('Lagos', from([a], met(26, 26))); assert.equal(r.temperature_c, 26); assert.equal(r.sources_used, 1); assert.match(r.answer, /not a measurement/); }
});
test('one source down still answers; both down is an error, never a guess', async () => {
  assert.equal((await temperature('Lagos', from('down', met(26, 28)))).temperature_c, 27); assert.equal((await temperature('Lagos', from([metar(29)], 'down'))).temperature_c, 29); assert.equal((await temperature('Lagos', from('empty', met(26, 26)))).temperature_c, 26);
  await assert.rejects(temperature('Lagos', from('down', 'down')));
});
test('places: an unknown one is unknown, a country says which city, a shared name says the other', async () => {
  const o = from([], met(5, 5)); assert.equal((await temperature('Zzyqxville', o)).temperature_c, null); assert.equal((await temperature('Zzyqxville', o)).verdict, 'unknown');
  assert.match((await temperature('Nigeria', o)).answer, /its largest city/); assert.match((await temperature('Paris', o)).answer, /If you meant Paris, Texas/); assert.doesNotMatch((await temperature('Paris, Texas', o)).answer, /If you meant/);
  await assert.rejects(temperature('')); assert.doesNotMatch((await temperature('Oslo', from([], met(-0.01, -0.01)))).answer, /-0°/);
});
