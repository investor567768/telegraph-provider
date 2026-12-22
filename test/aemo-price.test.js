import test from 'node:test';
import assert from 'node:assert/strict';
import { FIXTURES } from './aemo-fixtures.js';
import { answer, resolveRegion, parseNemStamp, intervalEnd, cache } from '../api/aemo-price.js';

// Price rows copied from AEMO's live file PUBLIC_DISPATCHIS_202612222130_0000000555497307 (22 Dec 2026)
// and ECB rows from eurofxref-hist.csv (21 and 18 Dec 2026),
// cut to the columns the miner reads. The archive day and ECB rates are small made-up fixtures.
const fx = n => Buffer.from(FIXTURES[n], 'base64');
const LISTING = `<A HREF="/Reports/Current/DispatchIS_Reports/PUBLIC_DISPATCHIS_202612222125_0000000555497299.zip">x</A>
<A HREF="/Reports/Current/DispatchIS_Reports/PUBLIC_DISPATCHIS_202612222130_0000000555497307.zip">x</A>`;
const FILES = {
  'DispatchIS_Reports/PUBLIC_DISPATCHIS_202612222130_0000000555497307.zip': fx('PUBLIC_DISPATCHIS_202612222130_0000000555497307.zip'),
  'DispatchIS_Reports/PUBLIC_DISPATCHIS_202612222125_0000000555497299.zip': fx('PUBLIC_DISPATCHIS_202612222125_0000000555497299.zip'),
  'Archive/DispatchIS_Reports/PUBLIC_DISPATCHIS_20260304.zip': fx('PUBLIC_DISPATCHIS_20260304.zip'),
};
const ECB = fx('eurofxref-hist.zip');

test.beforeEach(() => {
  cache.clear();
  globalThis.fetch = async (url) => {
    const ok = body => ({ ok: true, status: 200, text: async () => body.toString(), arrayBuffer: async () => body });
    if (url.endsWith('/Reports/Current/DispatchIS_Reports/')) return ok(LISTING);
    if (url.includes('eurofxref-hist.zip')) return ok(ECB);
    const k = Object.keys(FILES).find(k => url.endsWith(k));
    return k ? ok(FILES[k]) : { ok: false, status: 404, text: async () => '' };
  };
});

test('region names map to NEM region ids', () => {
  assert.equal(resolveRegion('NSW1'), 'NSW1');
  assert.equal(resolveRegion('New South Wales'), 'NSW1');
  assert.equal(resolveRegion('AEMO Victoria'), 'VIC1');
  assert.equal(resolveRegion('melbourne'), 'VIC1');
  assert.equal(resolveRegion('SA'), 'SA1');
  assert.equal(resolveRegion('Tasmania spot price'), 'TAS1');
  assert.equal(resolveRegion('QLD'), 'QLD1');
});
test('places outside the NEM are refused, never guessed', () => {
  assert.throws(() => resolveRegion('Perth'), /Western Australia/);
  assert.throws(() => resolveRegion('WA'), /WEM/);
  assert.throws(() => resolveRegion('Darwin'), /Northern Territory/);
  assert.throws(() => resolveRegion('ERCOT Houston'), /Could not match/);
});
test('NEM time is UTC+10 and stamps mark the interval end', () => {
  assert.equal(parseNemStamp('2026/12/22 21:30:00').toISOString(), '2026-12-22T11:30:00.000Z');
  assert.equal(intervalEnd(new Date('2026-12-22T11:25:00Z')).toISOString(), '2026-12-22T11:30:00.000Z');
  assert.equal(intervalEnd(new Date('2026-12-22T11:29:59Z')).toISOString(), '2026-12-22T11:30:00.000Z');
});
test('latest interval matches AEMO and converts to USD at the ECB rate', async () => {
  const a = await answer({ node_or_zone: 'NSW1' });
  assert.equal(a.price_aud_per_mwh, 119.18486);
  assert.equal(a.interval_start, '2026-12-22T11:25:00Z');
  assert.equal(a.interval_end, '2026-12-22T11:30:00Z');
  assert.equal(a.fx_rate_date, '2026-12-21');
  assert.equal(a.lmp_usd_per_mwh, Math.round(119.18486 * (1.0707 / 1.6517) * 10000) / 10000);
  assert.equal(a.currency, 'USD');
  assert.equal(a.price_status, 'FIRM');
  assert.equal(a.confidence, 1);
  assert.match(a.source_url, /PUBLIC_DISPATCHIS_202612222130_/);
  assert.match(a.attribution, /AEMO/);
});
test('a requested interval selects that file; a price not yet firm says so', async () => {
  const a = await answer({ node_or_zone: 'NSW1', interval_start: '2026-12-22T11:20:00Z' });
  assert.equal(a.price_aud_per_mwh, 120.5);
  assert.equal(a.price_status, 'NOT FIRM');
  assert.equal(a.confidence, 0.9);
  assert.match(a.reason, /may still change/);
});
test('older intervals come from the daily archive; the pricing run wins over an intervention run', async () => {
  const a = await answer({ node_or_zone: 'South Australia', interval_start: '2026-03-04T05:00:00Z' });
  assert.equal(a.price_aud_per_mwh, -12.5); // negative prices are real in the NEM
  assert.equal(a.intervention, false);
  assert.equal(a.interval_end, '2026-03-04T05:05:00Z');
  assert.match(a.source_url, /PUBLIC_DISPATCHIS_20260304\.zip \(PUBLIC_DISPATCHIS_202603041505_/);
});
test('no file, future time, and day-ahead are clear errors', async () => {
  await assert.rejects(answer({ node_or_zone: 'VIC1', interval_start: '2025-01-01T00:00:00Z' }), /no dispatch file/);
  await assert.rejects(answer({ node_or_zone: 'VIC1', interval_start: '2099-01-01T00:00:00Z' }), /future/);
  await assert.rejects(answer({ node_or_zone: 'VIC1', market: 'day_ahead' }), /no day-ahead/);
});
