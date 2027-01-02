import test from 'node:test';
import assert from 'node:assert/strict';
import { answer, brief, assess, score, levelOf, readAlerts, readGusts, readFires, readHazards, sayHazards, past, readReports, fireToPoint, fireToLine, pathDist, cache } from '../api/storm-grid.js';
import handler from '../api/storm-grid.js';
import { readGrib, corner } from '../api/gfs-gust.js';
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
    for (const [k, v] of Object.entries(routes)) if (String(url).includes(k)) { const w = typeof v === 'function' ? v(String(url)) : v; if (Buffer.isBuffer(w)) return new Response(w); if (typeof w === 'number') return new Response('x', { status: w }); return new Response(JSON.stringify(w)); }
    throw new Error('offline ' + url);
  };
  return seen;
}
// GRIB2 files made with ECMWF's ecCodes library, which also gives the expected values. The live file read on 23 Dec 2026 was the same size as the first.
const GRIB = {"sydney": {"b64": "R1JJQv//AAIAAAAAAAAAuwAAABUBAAcAAAQAAQfqDBcMAAAAAgAAAEgDAAAAAAkAAAAABv///////////////////wAAAAMAAAADAAAAAP////+CBsyACQATwDCB/ytgCQe04AAD0JAAA9CQQAAAACIEAAAAAAIWAP+AAAAAAQAAAAwB//////////////8AAAAVBQAAAAkAAELYAAAAAAABBwAAAAAGBv8AAAANBx6GeLMVgBJ8Nzc3Nw==", "values": [12.3, 14.1, 18.7, 11.9, 13.2, 19.4, 10.8, 12.6, 17.0]}, "north_first": {"b64": "R1JJQv//AAIAAAAAAAAAtgAAABUBAAcAAAQAAQfqDBcMAAAAAgAAAEgDAAAAAAQAAAAABv///////////////////wAAAAIAAAACAAAAAP////+CAvvwCQATwDCCBsyACQPkUAAD0JAAA9CQAAAAACIEAAAAAAIWAP+AAAAAAQAAAAwB//////////////8AAAAVBQAAAAQAAEEwAAAAAAABBgAAAAAGBv8AAAAIBwC1oTc3Nzc=", "values": [1.1, 2.2, 3.3, 4.4]}, "miami": {"b64": "R1JJQv//AAIAAAAAAAAAuAAAABUBAAcAAAQAAQfqDBcMAAAAAgAAAEgDAAAAAAQAAAAABv///////////////////wAAAAIAAAACAAAAAP////8BiOnwEKylcDABjLqAELB2AAAD0JAAA9CQQAAAACIEAAAAAAIWAP+AAAAAAQAAAAwB//////////////8AAAAVBQAAAAQAAEQ5AAAAAAACCQAAAAAGBv8AAAAKByM+gBVANzc3Nw==", "values": [8.1, 9.9, 7.4, 10.8]}, "calm": {"b64": "R1JJQv//AAIAAAAAAAAAswAAABUBAAcAAAQAAQfqDBcMAAAAAgAAAEgDAAAAAAQAAAAABv///////////////////wAAAAIAAAACAAAAAP////8AmJaAATEtADAAnGcQATT9kAAD0JAAA9CQQAAAACIEAAAAAAIWAP+AAAAAAQAAAAwB//////////////8AAAAVBQAAAAQAAECgAAAAAAABAAAAAAAGBv8AAAAFBzc3Nzc=", "values": [5.0, 5.0, 5.0, 5.0]}, "complex": {"b64": "R1JJQv//AAIAAAAAAAAA1QAAABUBAAcAAAQAAQfqDBcMAAAAAgAAAEgDAAAAAAkAAAAABv///////////////////wAAAAMAAAADAAAAAP////+CBsyACQATwDCB/ytgCQe04AAD0JAAA9CQQAAAACIEAAAAAAIWAP+AAAAAAQAAAAwB//////////////8AAAAvBQAAAAkAAkEszM2AAwAAAAABAGJY0ZoAAAAAAAAAAQcAAAAACQEAAAAJAAAAAAYG/wAAAA0HGGn4knFADmQ3Nzc3", "values": [12.3, 14.05, 18.675, 11.925, 13.175, 19.425, 10.8, 12.55, 17.05]}};
// A gust file for whatever square and hour is asked: 2 by 2 points, value v everywhere (or a function of the hour), 8 bits, one decimal.
const gusts = v => url => { const q = new URL(url).searchParams, f = +q.get('file').slice(-3), ms = typeof v === 'function' ? v(f) : v, b = Buffer.from(GRIB.miami.b64, 'base64');
  let p = 16; while (b[p + 4] !== 3) p += b.readUInt32BE(p); const lat = +q.get('bottomlat'), lon = (+q.get('leftlon') + 360) % 360; b.writeUInt32BE(lat < 0 ? (0x80000000 + Math.round(-lat * 1e6)) : Math.round(lat * 1e6), p + 46); b.writeUInt32BE(Math.round(lon * 1e6), p + 50);
  while (b[p + 4] !== 4) p += b.readUInt32BE(p); b.writeUInt32BE(f, p + 18); while (b[p + 4] !== 5) p += b.readUInt32BE(p); const dec = b.readUInt16BE(p + 17); b.writeFloatBE(ms * 10 ** dec, p + 11); while (b[p + 4] !== 7) p += b.readUInt32BE(p); b.fill(0, p + 5, p + b.readUInt32BE(p)); return b; };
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

test('when NOAA cannot be read the gust is estimated and labelled so', async () => {
  web({ [MET]: met({ wind: 10 }) });
  const a = await answer({ location: 'Adelaide' }, T0);
  assert.equal(a.peak_gust_kmh, 54.7); assert.match(a.detail.peak_gust_basis, /^estimated/); assert.match(a.reason, /\(estimated\)/); assert.match(a.unknowns[0], /estimate/);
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
  assert.equal(findPlace('-31.39, 148.52').points[0].a1, '02'); assert.equal(findPlace('Fakeville, FL').wider, true); assert.match(findPlace('Fakeville, FL').note, /not in the place list/); assert.equal(findPlace('95,200'), null); assert.equal(findPlace(''), null);
});

test('a state is answered by its riskiest large town, and says so', async () => {
  web({ [MET]: u => met({ wind: /lat=25\.77/.test(u) ? 25 : 4 }), 'api.weather.gov': 503 });
  const a = await answer({ location: 'Florida' }, T0); assert.match(a.location, /^Miami/); assert.match(a.reason, /checked at 4/); assert.equal(a.matched.checked.length, 4);
});

test('odd input still gets an answer; only a place nobody can find is refused', async () => {
  web({ [MET]: met(), nomads: gusts(8), 'api.weather.gov': 503 });
  const w = async v => (await answer({ location: 'Adelaide', window_hours: v }, T0)).window.match(/\((\d+) h\)/)[1];
  assert.deepEqual([await w('3 days'), await w('72h'), await w('next 48 hours'), await w('0'), await w('abc'), await w('336'), await w('12.4'), await w('1 week')], ['72', '72', '48', '24', '24', '240', '12', '168']);
  assert.match((await answer({ location: 'Adelaide', window_hours: '336' }, T0)).matched.note, /cut to 240/);
  const q = await answer({ question: 'Is a hurricane likely to hit Miami, Florida in the next 72 hours?' }, T0); assert.match(q.location, /^Miami/); assert.match(q.window, /\(72 h\)/);
  assert.match((await answer({ lat: '-34.93', lon: '138.6' }, T0)).location, /-34.93/);
  const f = await answer({ location: 'Fakeville, FL' }, T0); assert.match(f.reason, /^"Fakeville" is not in the place list/); assert.ok(f.confidence < 0.7);
  await assert.rejects(answer({}, T0), e => e.status === 400); await assert.rejects(answer({ location: 'Zzqqxx' }, T0), e => e.status === 404);
  web({ [MET]: 503 }); await assert.rejects(answer({ location: 'Adelaide' }, T0), e => e.status === 502);
});

test('a slow gust source cannot hold up the answer', async () => {
  cache.clear(); globalThis.fetch = (u, o) => /nomads/.test(u) ? new Promise((_, no) => o.signal.addEventListener('abort', () => no(o.signal.reason))) : Promise.resolve(new Response(JSON.stringify(met())));
  const s = Date.now(), a = await answer({ location: 'Adelaide' }, T0); assert.ok(Date.now() - s < 6500, `${Date.now() - s}`); assert.match(a.detail.peak_gust_basis, /^estimated/);
});

test('places people really ask about in storm questions', () => {
  for (const q of ['FL', 'MIA', "O'Hare International Airport, Chicago", '25.76N, 80.19W', '25.7617° N, 80.1918° W', 'lat 25.76, lon -80.19', 'Dallas-Fort Worth', 'Dallas/Fort Worth, TX', 'US Midwest', 'Great Lakes', 'Mindanao', 'Strait of Hormuz', 'Harris County, TX', 'Hong Kong SAR', 'Pacific Northwest', 'Maui']) assert.ok(findPlace(q), q);
  const l = q => findPlace(q).label; assert.match(l('Washington, DC metro'), /District of Columbia/); assert.match(l('San Juan'), /Puerto Rico/); assert.match(l('Scotland'), /Scotland/); assert.match(l('Cornwall'), /England/); assert.doesNotMatch(l('Midwest'), /Oklahoma/);
});

test('MET Norway gets a real User-Agent and is asked once for repeat questions', async () => {
  const seen = web({ [MET]: met() }); await answer({ location: 'Adelaide' }, T0); await answer({ location: 'Adelaide', window_hours: '48' }, T0);
  const calls = seen.filter(s => s.url.includes(MET)); assert.equal(calls.length, 1); assert.match(calls[0].headers['user-agent'], /telegraph-provider/);
});

test('handler: an answer missing a source is not cached; errors are JSON', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 }); // the saved forecast starts on 23 December 2026
  const run = async u => { const h = {}; let body; const res = { setHeader: (k, v) => { h[k] = v; }, end: b => { body = b; }, statusCode: 0 }; await handler({ url: u }, res); return { h, s: res.statusCode, j: JSON.parse(body) }; };
  web({ [MET]: met(), [RFS]: 503 }); assert.equal((await run('/api/storm-grid?location=Dubbo%20NSW')).h['cache-control'], 'no-store');
  web({ [MET]: met(), nomads: gusts(8), [RFS]: { features: [] } }); assert.match((await run('/api/storm-grid?location=Dubbo%20NSW')).h['cache-control'], /s-maxage/);
  const e = await run('/api/storm-grid'); assert.equal(e.s, 400); assert.ok(e.j.error);
});

test('GRIB2 reader matches the official library, and refuses what it does not know', () => {
  for (const k of ['sydney', 'north_first', 'miami']) readGrib(Buffer.from(GRIB[k].b64, 'base64')).points.forEach((p, i) => assert.ok(Math.abs(p.ms - GRIB[k].values[i]) < 0.001, `${k} ${i}`));
  const s = readGrib(Buffer.from(GRIB.sydney.b64, 'base64')); assert.equal(s.hour, 12); assert.deepEqual([s.points[5].lat, s.points[5].lon], [-33.75, 151.5]);
  assert.equal(readGrib(Buffer.from(GRIB.north_first.b64, 'base64')).points[2].lat, -34);
  assert.throws(() => readGrib(Buffer.from(GRIB.complex.b64, 'base64')), /packing/); assert.throws(() => readGrib(Buffer.from(GRIB.calm.b64, 'base64')), /ambiguous/); assert.throws(() => readGrib(Buffer.from('<html>busy</html>'.repeat(9))), /not a GRIB2/);
  assert.throws(() => readGrib(Buffer.from(GRIB.sydney.b64, 'base64').subarray(0, 170)));
  assert.deepEqual(corner(-33.87, 151.21), { lat0: -34, lon0: 151 });
});

test('NOAA gusts are used outside the US, and the peak hour is found', async () => {
  const seen = web({ [MET]: met({ wind: 10 }), nomads: gusts(f => f === 15 ? 21 : 9) }); const a = await answer({ location: 'Adelaide' }, T0);
  assert.equal(a.peak_gust_kmh, 75.6); assert.match(a.detail.peak_gust_basis, /NOAA GFS run of 2026-12-23T06:00:00Z, strongest of 8/); assert.match(a.attribution, /NOAA GFS/); assert.doesNotMatch(a.reason, /estimated/);
  assert.equal(seen.filter(x => /nomads/.test(x.url)).length, 8);
});

test('west of Greenwich and across the date line', async () => {
  for (const location of ['Kingston, Jamaica', 'London', '-16.8,179.95', '51.5,-0.1']) { web({ [MET]: met({ wind: 5 }), nomads: gusts(15) }); const a = await answer({ location }, T0); assert.equal(a.peak_gust_kmh, 54, location); }
});

test('a gust is never lower than the average wind, and the answer says when it was raised', async () => {
  web({ [MET]: met({ wind: 20 }), nomads: gusts(15) }); const a = await answer({ location: 'Sydney NSW' }, T0); assert.equal(a.peak_gust_kmh, 72); assert.match(a.detail.peak_gust_basis, /raised from 54 km\/h/);
});

test('newest NOAA run missing: the run before is used; too few hours: estimate', async () => {
  web({ [MET]: met(), nomads: u => /t06z/.test(u) ? 404 : gusts(12)(u) }); assert.match((await answer({ location: 'Adelaide' }, T0)).detail.peak_gust_basis, /run of 2026-12-23T00:00:00Z/);
  web({ [MET]: met(), nomads: u => /f0?1[0-9]$|f0?1[0-9]&/.test(u) ? gusts(12)(u) : 500 }); assert.match((await answer({ location: 'Adelaide' }, T0)).detail.peak_gust_basis, /^estimated/);
});

test('long windows read at most 12 hours of gusts, states 5 per town', async () => {
  let seen = web({ [MET]: met(), nomads: gusts(8) }); await answer({ location: 'Adelaide', window_hours: '240' }, T0); assert.equal(seen.filter(x => /nomads/.test(x.url)).length, 12);
  seen = web({ [MET]: met(), nomads: gusts(8) }); await answer({ location: 'Queensland' }, T0); assert.equal(seen.filter(x => /nomads/.test(x.url)).length, 20);
  seen = web({ [MET]: met(), nomads: gusts(8) }); await answer({ location: 'Adelaide', window_hours: '1' }, T0); assert.equal(seen.filter(x => /nomads/.test(x.url)).length, 1);
});

test('storm regions are answered by several towns, never by a village of the same name', () => {
  const names = q => { const r = findPlace(q); return r && r.points.map(p => p.name).join(); };
  assert.equal(names('US Gulf Coast'), 'Houston,New Orleans,Mobile,Tampa'); assert.match(names('Luzon, Philippines'), /^Manila,Tuguegarao/); assert.match(names('the Caribbean'), /San Juan,Kingston/); assert.match(names('South Florida'), /^Miami/);
  assert.equal(names('Southern California'), 'Los Angeles,San Diego,San Bernardino'); assert.equal(findPlace('North Carolina coast').label, 'North Carolina, United States'); assert.equal(findPlace('southern Texas').label, 'Texas, United States'); assert.equal(findPlace('Northern Territory').label, 'Northern Territory, Australia'); assert.match(findPlace('Hai Phong').label, /Vietnam/);
});

test('on Vercel, a broken shared forecast falls back to MET Norway directly', async () => {
  process.env.VERCEL = '1';
  try { web({ 'met-forecast': 500, [MET]: met(), 'gfs-gust': 500 }); const a = await answer({ location: 'Adelaide' }, T0); assert.equal(a.risk_level, 'LOW');
    web({ 'met-forecast': 500, [MET]: 500, 'gfs-gust': 500 }); await assert.rejects(answer({ location: 'Adelaide' }, T0), e => e.status === 502); }
  finally { delete process.env.VERCEL; }
});

const alertsAre = (...events) => ({ features: events.map(event => ({ properties: { event, status: 'Actual', onset: at(0), ends: at(40), senderName: 'NWS' } })) });
test('short answer: the direct reply comes first and fits what an evaluator reads', async () => {
  web({ [MET]: met({ wind: 9.5, rain: 0.2 }), 'alerts/active': { features: [] }, '/points/': 500 });
  const a = brief(await answer({ location: 'Miami, FL', window_hours: '48' }, T0));
  assert.equal(Object.keys(a)[0], 'answer');
  assert.match(a.answer, /^Storm risk for Miami, Florida.* over the next 2 days is (LOW|MODERATE)/);
  assert.match(a.answer, /No hurricane, tornado, severe thunderstorm, high wind, flood or winter storm warning, watch or advisory/);
  for (const k of ['location', 'risk_score', 'risk_level', 'peak_gust_kmh', 'precipitation_mm', 'window']) assert.ok(a[k] != null, k);
  assert.ok(a.answer.length < 700, `${a.answer.length}`); assert.ok(JSON.stringify(a).length < 1700, `${JSON.stringify(a).length}`);
});
test('short answer: names the alert in force and never denies it', async () => {
  web({ [MET]: met(), 'alerts/active': alertsAre('Hurricane Warning', 'Flood Watch'), '/points/': 500 });
  const a = brief(await answer({ location: 'Miami' }, T0));
  assert.match(a.answer, /In force.*Hurricane Warning, Flood Watch\./); assert.match(a.answer, /No tornado, severe thunderstorm/); assert.doesNotMatch(a.answer, /No [^.]*(hurricane|flood)/);
  assert.deepEqual(a.official_alerts, ['Hurricane Warning', 'Flood Watch']); assert.equal(a.risk_level, 'SEVERE');
});
test('short answer: alerts not read, or not covered, are never "none"', async () => {
  web({ [MET]: met(), 'api.weather.gov': 503 });
  let a = brief(await answer({ location: 'Miami' }, T0)); assert.match(a.answer, /cannot be ruled out/); assert.equal(a.official_alerts, null); assert.doesNotMatch(a.answer, /\bNo hurricane/);
  web({ [MET]: met(), nomads: gusts(8) }); a = brief(await answer({ location: 'Manila, Philippines' }, T0)); assert.match(a.answer, /United States only/); assert.equal(a.official_alerts, null);
});
test('short answer: a state is answered as the state, with alerts from every town checked', async () => {
  web({ [MET]: met(), 'alerts/active': u => /point=25\.7/.test(u) ? alertsAre('Tornado Watch') : { features: [] }, '/points/': 500 });
  const a = brief(await answer({ location: 'Florida' }, T0));
  assert.match(a.location, /^Florida/); assert.match(a.answer, /Tornado Watch/); assert.match(a.answer, /highest risk is around/);
  web({ [MET]: met(), 'alerts/active': u => /point=25\.7/.test(u) ? 503 : { features: [] }, '/points/': 500 });
  assert.match(brief(await answer({ location: 'Florida' }, T0)).answer, /cannot be ruled out/);
});
test('/api/storm-alert and ?view=brief give the short answer; /api/storm-grid stays full', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 }); // the saved forecast starts on 23 December 2026
  const get = async url => { web({ [MET]: met(), nomads: gusts(8) }); let body; await handler({ url }, { setHeader() {}, end: b => { body = JSON.parse(b); } }); return body; };
  assert.ok((await get('/api/storm-alert?location=Adelaide')).answer); assert.ok((await get('/api/storm-grid?view=brief&location=Adelaide')).answer);
  const full = await get('/api/storm-grid?location=Adelaide'); assert.equal(full.answer, undefined); assert.ok(full.how_scored);
  assert.ok((await get('/api/storm-alert')).error);
});

// Same field names as the GDACS search answer read on 30 Dec 2026.
const gd = (type, id, lon, lat, o = {}) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties: { eventtype: type, eventid: id, eventname: type === 'TC' ? 'MURASU-26' : '', alertlevel: 'Red', iscurrent: 'true', country: 'India', fromdate: '2026-11-01T00:00:00', todate: '2026-11-03T06:00:00', severitydata: { severitytext: type === 'TC' ? 'Hurricane/Typhoon > 74 mph (maximum wind speed of 157 km/h)' : 'Magnitude 0 ' }, url: { report: `https://www.gdacs.org/report.aspx?eventid=${id}` }, ...o } });
const chennai = { lat: 13.08, lon: 80.27 };

test('cyclones and floods: only current ones near enough, worst first, and old ones left out', () => {
  const l = readHazards({ features: [gd('FL', 2, 80.2, 13.4, { alertlevel: 'Green' }), gd('TC', 1, 80.2, 15.8), gd('TC', 3, 81, 14, { iscurrent: 'false' }), gd('TC', 4, 120, 20), gd('EQ', 5, 80.2, 13)] }, [chennai]);
  assert.deepEqual(l.map(h => h.kind), ['tropical cyclone', 'flood']); assert.equal(l[0].name, 'MURASU'); assert.equal(l[0].wind, 157);
  assert.match(sayHazards(l), /tropical cyclone MURASU, with winds up to 157 km\/h, about 30\d km away \(red alert\) and a flood centred about \d+ km away \(green alert\)/);
  assert.match(sayHazards([]), /no current tropical cyclone/); assert.equal(sayHazards(null), null);
});

test('a GDACS cyclone is told outside the US, does not move the score, and silence changes nothing', async () => {
  const base = { [MET]: met({ wind: 8 }) }, quiet = (web(base), await answer({ location: 'Chennai, India' }, T0));
  web({ ...base, 'gdacs.org': { features: [gd('TC', 1, 80.2, 15.8)] } }); const a = await answer({ location: 'Chennai, India' }, T0);
  assert.equal(a.risk_score, quiet.risk_score); assert.equal(a.cyclones_and_floods.list.length, 1); assert.match(brief(a).answer, /MURASU/); assert.match(brief(a).answer, /follow official instructions/); assert.doesNotMatch(brief(a).answer, /unlikely/); assert.match(a.attribution, /GDACS/);
  assert.equal(quiet.cyclones_and_floods.checked, false); assert.doesNotMatch(brief(quiet).answer, /GDACS/); assert.doesNotMatch(quiet.reason, /GDACS/);
});

const CSV = `station,valid,sknt,gust,wxcodes
YSSY,2026-11-02 03:00,20.00,M,M
YSSY,2026-11-02 04:12,31.00,52.00,-TSRA
YSSY,2026-11-03 00:00,60.00,80.00,M
YSBK,2026-11-02 04:00,M,M,M
`;
test('past weather: measured gust, right day only, and nothing invented when there is no report', async () => {
  const near = [{ id: 'YSBK', name: 'Bankstown', distance_km: 5 }, { id: 'YSSY', name: 'Sydney', distance_km: 8 }], f = Date.parse('2026-11-02');
  const l = readReports(CSV, near, f, f + 24 * H); assert.equal(l.length, 1); assert.equal(l[0].gust_kmh, 96); assert.equal(l[0].thunder, true); assert.equal(l[0].at, '2026-11-02T04:12:00.000Z');
  const st = { features: [{ id: 'YSSY', geometry: { coordinates: [151.17, -33.95] }, properties: { sname: 'Sydney Airport', archive_begin: '1945-01-01', archive_end: null } }] };
  web({ 'network.py?network=AU__ASOS': st, 'asos.py': () => Buffer.from(CSV), 'gdacs.org': { features: [] } });
  const a = await past({ location: 'Sydney NSW', date: '2026-11-02' }, T0); assert.equal(a.peak_gust_kmh, 96); assert.match(a.answer, /96 km\/h.*damaging.*Thunderstorms.*no tropical cyclone/);
  web({}); const none = await past({ location: 'Sydney NSW', date: '2026-11-02' }, T0); assert.equal(none.peak_gust_kmh, null); assert.match(none.answer, /unknown.*could not be read/);
  await assert.rejects(past({ location: 'Sydney NSW', date: '2027-06-01' }, T0), /date is required/); await assert.rejects(past({ location: 'Sydney NSW' }, T0), /date is required/);
});
