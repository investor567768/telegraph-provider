import test from 'node:test';
import assert from 'node:assert/strict';
import { answer, assess, score, levelOf, readAlerts, readGusts, readFires, fireToPoint, fireToLine, pathDist, cache } from '../api/storm-grid.js';
import handler from '../api/storm-grid.js';
import { findPlace, km } from '../lib/places.js';

const T0 = Date.parse('2026-12-23T16:20:00Z'), H = 3600000;
const at = h => new Date(Date.parse('2026-12-23T16:00:00Z') + h * H).toISOString().replace('.000Z', 'Z');
// Same shape as the live answer checked for Adelaide and Miami on 23 Dec 2026: hourly first, then six-hourly, no gust field.
function met({ wind = 5, rain = 0, symbol = 'cloudy', gust } = {}) {
  const ts = [];
  for (let h = 0; h < 60; h++) ts.push({ time: at(h), data: { instant: { details: { wind_speed: wind, ...(gust ? { wind_speed_of_gust: gust } : {}) } }, next_1_hours: { summary: { symbol_code: symbol }, details: { precipitation_amount: rain } }, next_6_hours: { summary: { symbol_code: symbol }, details: { precipitation_amount: rain * 6 } } } });
  for (let h = 60; h <= 228; h += 6) ts.push({ time: at(h), data: { instant: { details: { wind_speed: wind } }, ...(h < 228 ? { next_6_hours: { summary: { symbol_code: symbol }, details: { precipitation_amount: rain * 6 } } } : {}) } });
  return { properties: { meta: { updated_at: at(-2) }, timeseries: ts } };
}
const armatree = { type: 'Feature', geometry: { type: 'Point', coordinates: [148.52391, -31.39469] }, properties: { title: 'Armatree', category: 'Not Applicable', guid: 'https://incidents.rfs.nsw.gov.au/api/v1/incidents/1', link: 'https://www.rfs.nsw.gov.au/fire-information/fires-near-me', pubDate: '23/12/2026 5:00:00 AM',
  description: 'ALERT LEVEL: Not Applicable <br />LOCATION: Armatree <br />COUNCIL AREA: Gilgandra <br />STATUS: Under control <br />TYPE: Grass Fire <br />FIRE: Yes <br />SIZE: 0 ha <br />RESPONSIBLE AGENCY: Rural Fire Service <br />UPDATED: 23 Dec 2026 16:00' } };
const crash = { ...armatree, properties: { ...armatree.properties, title: 'Highway', guid: 'x/2', description: 'ALERT LEVEL: Not Applicable <br />STATUS: Under control <br />TYPE: MVA/Transport <br />SIZE: 0 ha' } };

function web(routes, seen = []) {
  cache.clear();
  globalThis.fetch = async (url, o) => {
    seen.push({ url: String(url), headers: o && o.headers });
    for (const [k, v] of Object.entries(routes)) if (String(url).includes(k)) { if (typeof v === 'number') return new Response('x', { status: v }); return new Response(JSON.stringify(typeof v === 'function' ? v(String(url)) : v)); }
    throw new Error('offline ' + url);
  };
  return seen;
}
const RFS = 'majorIncidents.json', MET = 'api.met.no';

test('gives every field the Intent asks for, in range', async () => {
  web({ [MET]: met({ wind: 9.5, rain: 0.2 }), 'alerts/active': { features: [] }, '/points/': { properties: { forecastGridData: 'https://api.weather.gov/gridpoints/MFL/1,1' } }, gridpoints: { properties: { windGust: { uom: 'wmoUnit:km_h-1', values: [{ validTime: '2026-12-23T16:00:00+00:00/PT6H', value: 48 }] } } } });
  const a = await answer({ location: 'Miami, FL' }, T0);
  for (const k of ['location', 'risk_score', 'risk_level', 'peak_gust_kmh', 'precipitation_mm', 'window']) assert.ok(a[k] != null, k);
  assert.equal(a.peak_gust_kmh, 48); assert.match(a.detail.peak_gust_basis, /National Weather Service/);
  assert.equal(a.risk_level, 'LOW'); assert.ok(a.risk_score >= 0 && a.risk_score <= 1);
  assert.equal(a.precipitation_mm, 4.8); assert.match(a.window, /\(24 h\)$/);
  assert.equal(a.power_network, null); assert.equal(a.nearby_fires.count, null);
});

test('a hurricane warning for Miami is SEVERE even when the wind forecast is modest', async () => {
  web({ [MET]: met({ wind: 12 }), 'alerts/active': { features: [{ properties: { event: 'Hurricane Warning', status: 'Actual', severity: 'Extreme', onset: at(3), ends: at(40), senderName: 'NWS Miami FL' } }] }, '/points/': 500 });
  const a = await answer({ location: 'Miami' }, T0);
  assert.equal(a.risk_level, 'SEVERE'); assert.ok(a.risk_score >= 0.9); assert.match(a.reason, /Hurricane Warning/);
});

test('US alerts that cannot be read are unknown, not "none"', async () => {
  web({ [MET]: met(), 'api.weather.gov': 503 });
  const a = await answer({ location: 'Miami' }, T0);
  assert.equal(a.official_alerts.checked, false); assert.match(a.reason, /could not be read/); assert.doesNotMatch(a.reason, /No official/);
});

test('alerts outside the window, tests, and non-storm alerts are left out', () => {
  const f = p => ({ properties: { status: 'Actual', onset: at(1), ends: at(5), ...p } });
  const l = readAlerts({ features: [f({ event: 'Air Quality Notice' }), f({ event: 'Flood Watch', onset: at(100), ends: at(120) }), f({ event: 'High Wind Warning', status: 'Test' }), f({ event: 'Wind Advisory' }), f({ event: 'Tornado Watch' }), f({ event: 'High Wind Warning', onset: at(-9), ends: at(-2) })] }, T0, T0 + 24 * H);
  assert.deepEqual(l.map(x => x.event), ['Tornado Watch', 'Wind Advisory']);
});

test('gusts in m/s are converted, and values outside the window ignored', () => {
  const g = { properties: { windGust: { uom: 'wmoUnit:m_s-1', values: [{ validTime: '2026-12-23T16:00:00+00:00/PT2H', value: 10 }, { validTime: '2026-12-26T16:00:00+00:00/P1DT2H', value: 40 }, { validTime: '2026-12-23T18:00:00+00:00/PT1H', value: null }] } } };
  assert.equal(readGusts(g, T0, T0 + 24 * H), 36); assert.equal(readGusts({}, T0, T0 + H), null);
});

test('outside the Nordic area the gust is estimated and labelled so', async () => {
  web({ [MET]: met({ wind: 10 }) });
  const a = await answer({ location: 'Adelaide' }, T0);
  assert.equal(a.peak_gust_kmh, 59.8); assert.match(a.detail.peak_gust_basis, /^estimated/); assert.match(a.reason, /\(estimated\)/); assert.match(a.unknowns[0], /estimate/);
  assert.equal(a.nearby_fires.checked, false); assert.match(a.nearby_fires.why, /unknown, not zero/);
});

test('rain adds up across hourly and six-hour steps, whatever minute the question comes in', () => {
  const near = (x, y) => assert.ok(Math.abs(x - y) < 0.01, `${x} vs ${y}`);
  const fc = met({ rain: 1 });
  near(assess(fc, T0, T0 + 24 * H).rain_mm, 24); near(assess(fc, T0, T0 + 100 * H).rain_mm, 100); near(assess(fc, T0, T0 + H).rain_mm, 1);
  near(assess(fc, T0, T0 + 100 * H).wettest_24h_mm, 24);
  const long = assess(fc, T0, T0 + 240 * H); assert.ok(long.until < T0 + 240 * H);
});

test('a window longer than the forecast says how much was covered', async () => {
  web({ [MET]: met() }); const a = await answer({ location: 'Adelaide', window_hours: '240' }, T0);
  assert.ok(a.detail.hours_covered < 230); assert.ok(a.unknowns.some(u => /covers/.test(u)));
});

test('score rises with wind and rain and hits the levels at the official wind lines', () => {
  const s = (gust, rain24 = 0, thunder = false) => score({ gust, rain24, thunder }).risk;
  assert.equal(levelOf(s(30)), 'LOW'); assert.equal(levelOf(s(63)), 'MODERATE'); assert.equal(levelOf(s(90)), 'HIGH'); assert.equal(levelOf(s(125)), 'SEVERE'); assert.equal(levelOf(s(20, 220)), 'SEVERE');
  let p = -1; for (let g = 0; g < 320; g += 5) { const x = s(g, 10, true); assert.ok(x >= p && x <= 1); p = x; }
  assert.equal(s(0), 0); assert.equal(s(500, 5000, true), 1);
});

test('NSW: finds the real Armatree fire near the line and Gulargambone substation', async () => {
  web({ [MET]: met(), [RFS]: { features: [armatree, crash] } });
  const a = await answer({ location: 'Gulargambone' }, T0), f = a.nearby_fires;
  assert.equal(a.matched.kind, 'locality'); assert.equal(f.count, 1); assert.equal(f.list[0].name, 'Armatree');
  const by = k => f.list[0].nearest_power_assets.find(x => x.kind === k);
  assert.equal(by('substation').name, 'Gulargambone'); assert.ok(Math.abs(by('substation').distance_km - 8.6) < 0.2, by('substation').distance_km);
  assert.ok(Math.abs(by('power line').distance_km - 0.8) < 0.2); assert.match(f.list[0].measured_from, /single map marker/);
  assert.equal(f.list[0].status, 'Under control'); assert.equal(f.list[0].size, '0 ha');
  assert.equal(a.supply_lost, null); assert.match(a.reason, /Near does not mean damaged/);
  const ids = new Set(a.map.nodes.map(n => n.id)); for (const l of a.map.links) assert.ok(ids.has(l.from) && ids.has(l.to));
  assert.match(a.follow_up.did_the_power_go_out, /interval_start=2026-12-22T16:20:00Z/);
});

test('fires do not change the storm score', async () => {
  web({ [MET]: met({ wind: 8 }), [RFS]: { features: [armatree] } }); const x = await answer({ location: 'Gulargambone' }, T0);
  web({ [MET]: met({ wind: 8 }), [RFS]: { features: [] } }); const y = await answer({ location: 'Gulargambone' }, T0);
  assert.equal(x.risk_score, y.risk_score); assert.match(y.reason, /No fire is listed/);
});

test('fire feed down or changed: unknown, never "no fires"', async () => {
  for (const v of [503, { hello: 1 }]) { web({ [MET]: met(), [RFS]: v }); const a = await answer({ location: 'Dubbo NSW' }, T0);
    assert.equal(a.nearby_fires.checked, false); assert.equal(a.nearby_fires.count, null); assert.match(a.reason, /unknown, not absent/); assert.ok(a.power_network.substations > 0); }
});

test('mapped fire edges: inside is 0 km, a line crossing the edge is 0 km', () => {
  const sq = { type: 'Polygon', coordinates: [[[150, -33], [150.1, -33], [150.1, -33.1], [150, -33.1], [150, -33]]] };
  const [f] = readFires({ features: [{ geometry: { type: 'GeometryCollection', geometries: [{ type: 'Point', coordinates: [150.05, -33.05] }, sq] }, properties: { title: 'Big', description: 'ALERT LEVEL: Watch and Act <br />TYPE: Bush Fire' } }] });
  assert.equal(f.alert_level, 'Watch and Act'); assert.equal(fireToPoint(f, { lat: -33.05, lon: 150.02 }), 0);
  assert.ok(Math.abs(fireToPoint(f, { lat: -33.05, lon: 150.2 }) - 9.33) < 0.1);
  assert.equal(fireToLine(f, [[149.9, -33.05], [150.2, -33.05]]), 0);
  assert.ok(Math.abs(fireToLine(f, [[150.2, -32], [150.2, -34]]) - 9.33) < 0.1);
});

test('a very large mapped fire is measured quickly', async () => {
  const ring = Array.from({ length: 8001 }, (_, i) => { const t = 2 * Math.PI * i / 8000; return [150.0 + 0.3 * Math.cos(t), -33.3 + 0.3 * Math.sin(t)]; });
  web({ [MET]: met(), [RFS]: { features: Array.from({ length: 5 }, (_, i) => ({ ...armatree, geometry: { type: 'Polygon', coordinates: [ring] }, properties: { ...armatree.properties, guid: 'b/' + i } })) } });
  const s = Date.now(), a = await answer({ location: 'Lithgow NSW' }, T0); assert.ok(Date.now() - s < 5000, `${Date.now() - s} ms`);
  assert.equal(a.nearby_fires.list[0].distance_km, 0); assert.match(a.nearby_fires.list[0].measured_from, /mapped edge/);
});

test('point to line distance matches great-circle distance', () => {
  const p = { lat: -33, lon: 150 }; const d = pathDist(p, [[150.2, -33.2], [150.2, -32.8]]);
  assert.ok(Math.abs(d - km(p, { lat: -33, lon: 150.2 })) < 0.1);
});

test('closed stations and smelters are gone; a live one can be asked by name', async () => {
  web({ [MET]: met(), [RFS]: { features: [] } });
  const a = await answer({ location: 'Bayswater power station' }, T0); assert.equal(a.matched.kind, 'power asset');
  const names = a.power_network.nearest.power_stations.map(s => s.name); assert.ok(names.includes('Bayswater')); assert.ok(!names.some(n => /Liddell/.test(n)));
  await assert.rejects(answer({ location: 'Liddell power station' }, T0), /Could not find/);
});

test('places: states, namesakes, coordinates, and refusals', () => {
  const l = q => { const r = findPlace(q); return r && r.label; };
  assert.equal(l('Miami, Florida, USA'), 'Miami, Florida, United States'); assert.equal(l('Miami Florida'), l('Miami')); assert.equal(l('Portland, ME'), 'Portland, Maine, United States');
  assert.match(l('Washington, D.C.'), /District of Columbia/); assert.match(l('Washington DC'), /District of Columbia/); assert.match(l('São Paulo'), /Brazil/); assert.equal(l('Sao Paulo'), l('São Paulo'));
  assert.equal(l('Newcastle'), 'Newcastle, New South Wales, Australia'); assert.match(l('Newcastle, UK'), /upon Tyne/); assert.equal(findPlace('Florida').kind, 'region'); assert.equal(findPlace('Jamaica').label, 'Jamaica');
  assert.equal(findPlace('-31.39, 148.52').points[0].a1, '02'); assert.equal(findPlace('Fakeville, FL'), null); assert.equal(findPlace('95,200'), null); assert.equal(findPlace(''), null);
});

test('a state is answered by its riskiest large town, and says so', async () => {
  web({ [MET]: u => met({ wind: /lat=25\.77/.test(u) ? 25 : 4 }), 'api.weather.gov': 503 });
  const a = await answer({ location: 'Florida' }, T0); assert.match(a.location, /^Miami/); assert.match(a.reason, /checked at 4/); assert.equal(a.matched.checked.length, 4);
});

test('bad input is refused with a reason', async () => {
  web({ [MET]: met() });
  await assert.rejects(answer({}, T0), e => e.status === 400); await assert.rejects(answer({ location: 'Miami', window_hours: '0' }, T0), e => e.status === 400);
  await assert.rejects(answer({ location: 'Miami', window_hours: 'abc' }, T0), e => e.status === 400); await assert.rejects(answer({ location: 'Zzqqxx' }, T0), e => e.status === 404);
  web({ [MET]: 503 }); await assert.rejects(answer({ location: 'Adelaide' }, T0), e => e.status === 502);
});

test('MET Norway gets a real User-Agent and is asked once for repeat questions', async () => {
  const seen = web({ [MET]: met() }); await answer({ location: 'Adelaide' }, T0); await answer({ location: 'Adelaide', window_hours: '48' }, T0);
  const calls = seen.filter(s => s.url.includes(MET)); assert.equal(calls.length, 1); assert.match(calls[0].headers['user-agent'], /telegraph-provider/);
});

test('handler: an answer missing a source is not cached; errors are JSON', async () => {
  const run = async u => { const h = {}; let body; const res = { setHeader: (k, v) => { h[k] = v; }, end: b => { body = b; }, statusCode: 0 }; await handler({ url: u }, res); return { h, s: res.statusCode, j: JSON.parse(body) }; };
  web({ [MET]: met(), [RFS]: 503 }); assert.equal((await run('/api/storm-grid?location=Dubbo%20NSW')).h['cache-control'], 'no-store');
  web({ [MET]: met(), [RFS]: { features: [] } }); assert.match((await run('/api/storm-grid?location=Dubbo%20NSW')).h['cache-control'], /s-maxage/);
  const e = await run('/api/storm-grid'); assert.equal(e.s, 400); assert.ok(e.j.error);
});
