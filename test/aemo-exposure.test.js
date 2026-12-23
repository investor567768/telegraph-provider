import test from 'node:test';
import assert from 'node:assert/strict';
import { DAILY } from './aemo-exposure-fixtures.js';
import { FIXTURES } from './aemo-fixtures.js';
import { answer, tradingDay } from '../api/aemo-exposure.js';
import { cache } from '../api/aemo-price.js';

const LISTING = Object.keys(DAILY).map(n => `<A HREF="/Reports/Current/Public_Prices/${n}">${n}</A>`).join('\n');
test.beforeEach(() => {
  cache.clear();
  globalThis.fetch = async (url) => {
    const ok = body => ({ ok: true, status: 200, text: async () => body.toString(), arrayBuffer: async () => body });
    if (url.endsWith('/Reports/Current/Public_Prices/')) return ok(LISTING);
    if (url.endsWith('/Reports/Current/DispatchIS_Reports/')) return ok('');
    if (url.includes('eurofxref-hist.zip')) return ok(Buffer.from(FIXTURES['eurofxref-hist.zip'], 'base64'));
    const n = Object.keys(DAILY).find(k => url.endsWith(k));
    return n ? ok(Buffer.from(DAILY[n], 'base64')) : { ok: false, status: 404, text: async () => '' };
  };
});

test('market day runs from the 04:05 interval to the 04:00 interval (NEM time)', () => {
  assert.equal(tradingDay(new Date('2026-12-09T18:05:00Z')), '20261210'); // 04:05 NEM on 10 Dec
  assert.equal(tradingDay(new Date('2026-12-09T18:00:00Z')), '20261209'); // 04:00 NEM on 10 Dec
});
test('a 3-hour price spike is measured against the same times of day and turned into sector exposure', async () => {
  // 16:00-19:00 NEM on 10 Dec = 06:00-09:00 UTC
  const a = await answer({ node_or_zone: 'Victoria', interval_start: '2026-12-10T06:00:00Z', window_hours: '3', baseline_days: '7' });
  assert.equal(a.window.intervals_found, 36);
  assert.equal(a.price_aud_per_mwh.window_average, 400);
  assert.equal(a.price_aud_per_mwh.normal_same_times_of_day, 100);
  assert.equal(a.price_aud_per_mwh.change_vs_normal, 300);
  assert.equal(a.exposure.state, 'VIC');
  // Victoria 2024-25 total electricity 188.062 PJ -> MWh per hour x 3 h x A$300
  assert.equal(a.exposure.total_spot_cost_change_aud, Math.round(188.062 * 1e9 / 3600 / 8760 * 3 * 300));
  const sum = a.exposure.sectors.reduce((s, x) => s + (x.spot_cost_change_aud || 0), 0);
  assert.ok(Math.abs(sum - a.exposure.total_spot_cost_change_aud) / a.exposure.total_spot_cost_change_aud < 0.0005, 'sectors add up to the state total (source rounding only)');
  assert.equal(a.exposure.sectors[0].sector, 'Households'); // largest user in VIC
  assert.ok(a.exposure.largest_subsectors.length > 0 && a.exposure.largest_subsectors.every(s => !s.sector.startsWith('Electricity supply')), 'power sector own use is left out of the largest users');
  assert.equal(a.supply_lost, null); assert.equal(a.outage_hours, null); assert.equal(a.start_utc, a.window.start); // prices are not outages: unknown, never false
  assert.equal(a.fx_rate_date, '2026-03-03'); // latest ECB day on or before the window in the test rates
  assert.equal(a.lmp_usd_per_mwh, Math.round(400 * (1.05 / 1.6) * 100) / 100);
  assert.equal(a.confidence, 1);
  assert.match(a.reason, /not what any business actually paid/);
  assert.ok(a.unknowns.length >= 3);
});
test('a normal window shows no change, and a window with no prices is refused', async () => {
  const a = await answer({ node_or_zone: 'VIC1', interval_start: '2026-12-09T06:00:00Z', window_hours: '2', baseline_days: '7' });
  assert.equal(a.price_aud_per_mwh.change_vs_normal, 0);
  assert.equal(a.exposure.total_spot_cost_change_aud, 0);
  await assert.rejects(answer({ node_or_zone: 'VIC1', interval_start: '2025-06-01T06:00:00Z', baseline_days: '7' }), /no published prices/);
  await assert.rejects(answer({ node_or_zone: 'Perth', interval_start: '2026-12-09T06:00:00Z' }), /Western Australia/);
  await assert.rejects(answer({ node_or_zone: 'VIC1', interval_start: '2026-12-09T06:00:00Z', window_hours: '500' }), /window_hours/);
});

const wrap = (test, fn) => { const real = globalThis.fetch; globalThis.fetch = async (url, o) => test(url) ? fn(url) : real(url, o); };
const bad = async () => ({ ok: false, status: 503, text: async () => '' });
test('no interval_start, or "latest", means the newest 3 hours AEMO has published', async () => {
  // newest dispatch file: interval ending 19:00 NEM on 10 Dec = 09:00 UTC
  wrap(u => u.endsWith('/DispatchIS_Reports/'), async () => ({ ok: true, status: 200, text: async () => 'PUBLIC_DISPATCHIS_202612101855_0000000000000001.zip PUBLIC_DISPATCHIS_202612101900_0000000000000002.zip' }));
  for (const interval_start of [undefined, '', 'latest']) {
    const a = await answer({ node_or_zone: 'VIC1', interval_start, baseline_days: '7' });
    assert.equal(a.window.mode, 'latest'); assert.equal(a.window.start, '2026-12-10T06:00:00Z'); assert.equal(a.window.end, '2026-12-10T09:00:00Z');
    assert.equal(a.price_aud_per_mwh.window_average, 400);
  }
});
test('one AEMO file that fails twice is skipped and reported; losing the window itself is an error', async () => {
  let n = 0; wrap(u => u.includes('PUBLIC_PRICES_202612050000'), u => { n++; return bad(); });
  const a = await answer({ node_or_zone: 'VIC1', interval_start: '2026-12-10T06:00:00Z', window_hours: '3', baseline_days: '7' });
  assert.equal(n, 2); assert.equal(a.window.downloads_failed, 1); assert.equal(a.price_aud_per_mwh.window_average, 400);
  assert.ok(a.price_aud_per_mwh.baseline_intervals < 7 * 36);
  cache.clear(); wrap(u => u.includes('PUBLIC_PRICES_202612100000'), bad);
  await assert.rejects(answer({ node_or_zone: 'VIC1', interval_start: '2026-12-10T06:00:00Z', window_hours: '3', baseline_days: '7' }), e => e.status === 502);
});
test('the graph form links the region to industries, never to a named company', async () => {
  const { map, exposure } = await answer({ node_or_zone: 'VIC1', interval_start: '2026-12-10T06:00:00Z', window_hours: '3', baseline_days: '7' });
  const ids = new Set(map.nodes.map(x => x.id));
  assert.equal(map.nodes[0].id, 'grid:VIC1'); assert.equal(map.nodes[0].metadata.total_spot_cost_change_aud, exposure.total_spot_cost_change_aud);
  assert.equal(map.nodes[0].metadata.supply_lost, null);
  assert.equal(ids.size, map.nodes.length); assert.ok(map.links.length > 5);
  assert.ok(map.links.every(l => ids.has(l.from) && ids.has(l.to) && l.to.startsWith('industry:VIC:')));
});

test('for the running day it reads only the five-minute files the window needs', async () => {
  // daily file for 10 Dec not published yet: the window comes from dispatch files, one per interval
  const zip = Buffer.from(FIXTURES[Object.keys(FIXTURES).find(k => /^PUBLIC_DISPATCHIS_\d{12}_/.test(k))], 'base64');
  const names = []; for (let m = 245; m <= 1140; m += 5) names.push(`PUBLIC_DISPATCHIS_20261210${String(Math.floor(m / 60)).padStart(2, '0')}${String(m % 60).padStart(2, '0')}_0000000000000001.zip`);
  let read = 0, open = 0, most = 0;
  wrap(u => u.endsWith('/Public_Prices/'), async () => ({ ok: true, status: 200, text: async () => LISTING.split('\n').filter(l => !l.includes('_202612100000_')).join('\n') }));
  wrap(u => u.endsWith('/DispatchIS_Reports/'), async () => ({ ok: true, status: 200, text: async () => names.join(' ') }));
  wrap(u => /DISPATCHIS_\d{12}_/.test(u), async () => { read++; most = Math.max(most, ++open); await new Promise(r => setTimeout(r, 1)); open--; return { ok: true, status: 200, arrayBuffer: async () => zip }; });
  const a = await answer({ node_or_zone: 'VIC1', baseline_days: '7' });
  assert.equal(a.window.mode, 'latest'); assert.equal(a.window.coverage_pct, 100);
  assert.equal(read, 36); assert.ok(most <= 8); // not all 180 files since 04:05
});

test('an old window downloads its month file once, not once per day', async () => {
  let n = 0; wrap(u => u.includes('/Archive/'), async () => { n++; await new Promise(r => setTimeout(r, 5)); return { ok: false, status: 404, text: async () => '' }; });
  await assert.rejects(answer({ node_or_zone: 'VIC1', interval_start: '2026-08-20T06:00:00Z', baseline_days: '7' }), /no published prices/);
  assert.equal(n, 1);
});
