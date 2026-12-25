import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { answer, brief, toUsd, cache as priceCache } from '../api/aemo-price.js';
import { cache } from '../lib/more-grids.js';
import { euZone, cet, ZONES } from '../lib/europe.js';

// Made-up prices in the layout energy-charts.info documents: unix_seconds, price, unit, license_info.
const seen = [];
function site({ step = 900, status = 200 } = {}) {
  cache.clear(); seen.length = 0;
  priceCache.set('ecb#EUR', { at: Date.now(), body: [{ day: '2026-01-01', usd: 1.2, other: 1 }] });
  globalThis.fetch = async u => {
    const url = new URL(u); seen.push(url);
    assert.equal(url.host, 'api.energy-charts.info');
    if (status !== 200) return new Response('{}', { status });
    const from = +url.searchParams.get('start') - 7200, t = [], p = [];
    for (let s = from; s < from + 28 * 3600; s += step) { t.push(s); p.push(s === from ? null : 50 + ((s - from) / 900) % 100); }
    return Response.json({ license_info: 'CC BY 4.0 from Bundesnetzagentur | SMARD.de', unix_seconds: t, price: p, unit: 'EUR / MWh', deprecated: false });
  };
}
test('zones: codes, countries, cities, EIC codes, and a stated default where a country has several', () => {
  const z = { 'DE-LU': 'DE-LU', DE_LU: 'DE-LU', 'Germany/Luxembourg': 'DE-LU', 'EPEX SPOT Germany': 'DE-LU', DE: 'DE-LU', FR: 'FR', 'France (FR)': 'FR', 'BZN|FR': 'FR', 'FR bidding zone': 'FR', SE3: 'SE3', 'SE 4': 'SE4', 'Stockholm (SE3)': 'SE3',
    'Luleå': 'SE1', 'Malmö': 'SE4', NO2: 'NO2', 'Tromsø': 'NO4', DK1: 'DK1', 'Western Denmark': 'DK1', 'IT-North': 'IT-North', 'Northern Italy': 'IT-North', IT_SOUTH: 'IT-South', 'IT-Centre-South': 'IT-Centre-South', Sicily: 'IT-Sicily', 'the Netherlands': 'NL',
    Austria: 'AT', Spain: 'ES', '10YFR-RTE------C': 'FR', 'Nord Pool FI': 'FI', 'Swiss day-ahead': 'CH', 'Slovakia': 'SK', 'Slovenia': 'SI' };
  for (const [k, v] of Object.entries(z)) assert.equal(euZone(k)?.zone, v, k);
  for (const [k, v] of [['Sweden', 'SE3'], ['Norway', 'NO1'], ['Italy', 'IT-North'], ['Denmark', 'DK1']]) { assert.equal(euZone(k).zone, v); assert.match(euZone(k).note, /several bidding zones/); }
  for (const k of ['', 'NP15', 'PJM', 'NSW1', 'Victoria', 'Australia', 'N.Y.C.', 'INDIANA.HUB', 'HB_NORTH', 'Tasmania', 'SA1', 'Ireland', 'Ontario']) assert.equal(euZone(k), null, k);
  assert.equal(Object.keys(ZONES).length, 41);
});
test('an exact interval: euros first, dollars, the whole hour and the delivery day, short enough to be read whole', async () => {
  site();
  const q = { node_or_zone: 'France', interval_start: '2026-12-03T14:15:00Z', market: 'day_ahead' }, a = await answer(q), b = brief(a, q);
  assert.equal(seen.length, 1); assert.equal(seen[0].searchParams.get('bzn'), 'FR');
  assert.equal(a.node_or_zone, 'FR'); assert.equal(a.interval_start, '2026-12-03T14:15:00Z'); assert.equal(a.interval_end, '2026-12-03T14:30:00Z');
  assert.equal(a.lmp_usd_per_mwh, Math.round(a.price_eur_per_mwh * 1.2 * 100) / 100);
  assert.equal(a.hour_average_eur_per_mwh, a.price_eur_per_mwh + 0.5); // quarters rise by 1, and 14:15 is the second of four
  assert.match(a.attribution, /CC BY 4\.0/);
  assert.equal(Object.keys(b)[0], 'answer');
  assert.match(b.answer, /^The day-ahead electricity price in France \(FR\) was [\d.]+ EUR\/MWh \([\d.]+ USD\/MWh\) for the 15 minutes starting 2026-12-03T14:15:00Z, which is 15:15 Central European time on 2026-12-03\. The average for that whole hour was/);
  assert.match(b.answer, /Over the delivery day 2026-12-03 the average was .* lowest .* highest /); assert.match(b.original_price, /EUR\/MWh$/);
  assert.match(b.local_time_reading, /^If 14:00 was meant as Central European time/);
  assert.ok(JSON.stringify(b).length < 1700, String(JSON.stringify(b).length));
});
test('a date alone gives the delivery day, Central European midnight to midnight, in winter and summer', async () => {
  site({ step: 3600 });
  const w = await answer({ node_or_zone: 'DE-LU', interval_start: '2026-12-03' });
  assert.equal(w.interval_start, '2026-12-02T23:00:00Z'); assert.equal(w.interval_end, '2026-12-03T23:00:00Z'); assert.match(w.market, /average of the delivery day/);
  assert.match(w.reason, /averaged [\d.]+ EUR\/MWh .* on 2026-12-03, with a low of .* and a high of/);
  assert.equal((await answer({ node_or_zone: 'DE-LU', interval_start: '2026-07-03' })).interval_start, '2026-07-02T22:00:00Z');
  assert.equal((await answer({ node_or_zone: 'SE3', interval_start: '2026-12-03 14:00 CET' })).interval_start, '2026-12-03T13:00:00Z');
});
test('no time means the current interval; a default zone lowers confidence and says so', async () => {
  site();
  const a = await answer({ node_or_zone: 'Sweden' }), now = Date.now();
  assert.ok(Date.parse(a.interval_start) <= now && now < Date.parse(a.interval_end)); assert.equal(a.confidence, 0.8); assert.match(a.reason, /SE3 .* was used/);
});
test('nothing published is a 404, a failing source a 502, never a guess', async () => {
  site({ status: 404 }); await assert.rejects(answer({ node_or_zone: 'FR', interval_start: '2031-01-01T00:00:00Z' }), e => e.status === 404 && /published around 13:00/.test(e.message));
  site({ status: 503 }); await assert.rejects(answer({ node_or_zone: 'FR', interval_start: '2026-12-03T00:00:00Z' }), e => e.status === 502);
  site(); await assert.rejects(answer({ node_or_zone: 'FR', interval_start: 'last Tuesday' }), e => e.status === 400);
  await assert.rejects(answer({ node_or_zone: 'PJM Western Hub' }), e => e.status === 404 && /European day-ahead zones/.test(e.message));
});
test('the clock change days have 23 and 25 hours', async () => {
  site({ step: 3600 });
  const s = await answer({ node_or_zone: 'FR', interval_start: '2026-03-29' }), f = await answer({ node_or_zone: 'FR', interval_start: '2026-10-25' });
  assert.equal((Date.parse(s.interval_end) - Date.parse(s.interval_start)) / 3600000, 23); assert.equal((Date.parse(f.interval_end) - Date.parse(f.interval_start)) / 3600000, 25);
  assert.deepEqual(cet(Date.parse('2026-12-03T13:00:00Z') / 1000), { day: '2026-12-03', time: '14:00' });
});
test('the short address answers briefly, the old address in full', async () => {
  site(); const ask = async path => { let b; const res = { setHeader() {}, end: x => { b = JSON.parse(x); } }; await handler({ url: path }, res); return { b, s: res.statusCode }; };
  for (const p of ['/api/power-price?', '/api/aemo-price?view=brief&']) { const r = await ask(p + 'node_or_zone=NL&interval_start=2026-12-03T10:00:00Z'); assert.equal(r.s, 200); assert.ok(r.b.answer && r.b.full_answer); }
  const full = await ask('/api/aemo-price?node_or_zone=NL&interval_start=2026-12-03T10:00:00Z'); assert.ok(!full.b.answer && full.b.reason && full.b.day_low_eur_per_mwh !== undefined);
  const bad = await ask('/api/power-price?node_or_zone=Atlantis'); assert.equal(bad.s, 404); assert.match(bad.b.error, /Could not match/);
});
