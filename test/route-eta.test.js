import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { answer, parseCoords, rivals, cache, config } from '../api/route-eta.js';

// Shapes follow the public Nominatim, OSRM and Valhalla answers. Numbers are illustrative.
const place = (name, lat, lon, cc, country, importance, id) =>
  ({ display_name: name, lat: String(lat), lon: String(lon), importance, osm_type: 'relation', osm_id: id, address: { country_code: cc, country } });
const PLACES = {
  'q=Lagos': [place('Lagos, Nigeria', 6.4550, 3.3941, 'ng', 'Nigeria', 0.74, 1), place('Lagos, Faro, Portugal', 37.1028, -8.6730, 'pt', 'Portugal', 0.62, 2)],
  'q=Ibadan': [place('Ibadan, Oyo State, Nigeria', 7.3776, 3.9470, 'ng', 'Nigeria', 0.66, 3)],
  'q=Accra': [place('Accra, Greater Accra Region, Ghana', 5.5600, -0.2057, 'gh', 'Ghana', 0.70, 4)],
  'q=Nowhereville': [],
};
const OSRM_OK = { code: 'Ok', routes: [{ duration: 7012.4, distance: 128400.2 }] };
const trip = (time, shape = 'encoded_shape') => ({ trip: {
  summary: { time, length: 128.4, has_ferry: false }, legs: [{ shape }],
} });
let countries = [['NG', 'Nigeria']];
let valhallaDown = false;
let autoShape = 'encoded_shape';
let traceCalls = [];
let traceAnswers = null;
const enc = (pts, f = 1e6) => { let pl = 0, po = 0, o = ''; const e = v => { v = v < 0 ? ~(v << 1) : v << 1; let t = ''; while (v >= 32) { t += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } return t + String.fromCharCode(v + 63); }; for (const q of pts) { const la = Math.round(q.lat * f), lo = Math.round(q.lon * f); o += e(la - pl) + e(lo - po); pl = la; po = lo; } return o; };
const line = (a, b, n) => Array.from({ length: n }, (_, i) => ({ lat: a.lat + (b.lat - a.lat) * i / (n - 1), lon: a.lon + (b.lon - a.lon) * i / (n - 1) }));
const hav = (a, b) => { const r = x => x * Math.PI / 180, h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(h)); };
let osrm = OSRM_OK;

test.beforeEach(() => {
  cache.clear(); config.geocodeGapMs = 0; countries = [['NG', 'Nigeria']]; valhallaDown = false; osrm = OSRM_OK; autoShape = 'encoded_shape'; traceCalls = []; traceAnswers = null;
  globalThis.fetch = async (url, init = {}) => {
    const reply = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body) });
    if (url.includes('nominatim')) {
      const k = Object.keys(PLACES).find(k => url.includes(k));
      return reply(200, k ? PLACES[k] : []);
    }
    if (url.includes('router.project-osrm.org')) return reply(osrm.code === 'Ok' ? 200 : 400, osrm);
    if (url.includes('valhalla')) {
      if (valhallaDown) return reply(503, { error: 'down' });
      const body = JSON.parse(init.body);
      // Shape seen live: admins repeat, each edge points at one through end_node.admin_index
      if (url.endsWith('/trace_attributes')) {
        traceCalls.push(body);
        if (traceAnswers) {
          const pts = body.shape || [];
          let m = 0; for (let i = 1; i < pts.length; i++) m += hav(pts[i - 1], pts[i]);
          if (!body.shape || m > 1000000) return reply(400, { error_code: 154, error: 'Path distance exceeds the max distance limit: 1000000 meters', status_code: 400, status: 'Bad Request' });
          const cs = traceAnswers[traceCalls.length - 1];
          return reply(200, { admins: cs.map(([c, n]) => ({ country_code: c, country_text: n })), edges: cs.map((_, i) => ({ end_node: { admin_index: i } })) });
        }
      }
      if (url.endsWith('/trace_attributes')) return reply(200, {
        units: 'kilometers',
        admins: countries.flatMap(([c, n]) => [{ country_code: c, country_text: n }, { country_code: c, country_text: n }]),
        edges: countries.flatMap((_, i) => [{ end_node: { admin_index: 2 * i } }, { end_node: { admin_index: 2 * i + 1 } }]),
      });
      return reply(200, body.costing === 'truck' ? trip(9100.6) : trip(7200, autoShape));
    }
    return reply(404, {});
  };
});

test('coordinates are read latitude first, with or without a name', () => {
  assert.deepEqual(parseCoords('6.5244, 3.3792'), { lat: 6.5244, lon: 3.3792, name: '6.5244,3.3792', country_code: null, from_coordinates: true });
  assert.equal(parseCoords('Lagos (6.5244, 3.3792)').name, 'Lagos');
  assert.equal(parseCoords('Lagos'), null);
  assert.equal(parseCoords('95.0, 3.0'), null);
});

test('a rival in another country counts only when it is nearly as important', () => {
  const list = [{ country_code: 'NG', importance: 0.74 }, { country_code: 'PT', importance: 0.62 }, { country_code: 'US', importance: 0.2 }];
  assert.deepEqual(rivals(list).map(c => c.country_code), ['NG', 'PT']);
});

test('Lagos to Ibadan: same-country pairing settles which Lagos, and the scored duration is whole seconds', async () => {
  const a = await answer({ origin: 'Lagos', destination: 'Ibadan' });
  assert.equal(a.duration, 7012);
  assert.equal(a.distance_m, 128400);
  assert.equal(a.origin.country, 'Nigeria');
  assert.deepEqual(a.border_crossings, []);
  assert.deepEqual(a.countries_on_route, ['Nigeria']);
  assert.equal(a.truck_duration, 9101);
  assert.equal(a.has_ferry, false);
  assert.match(a.reason, /Portugal; the one in Nigeria was used because Ibadan is there too/);
  assert.equal(a.confidence, 0.9);
});

test('Lagos to Accra: distance settles which Lagos, and every border is listed in order', async () => {
  countries = [['NG', 'Nigeria'], ['BJ', 'Bénin'], ['TG', 'Togo'], ['GH', 'Ghana']];
  const a = await answer({ origin: 'Lagos', destination: 'Accra' });
  assert.equal(a.origin.country, 'Nigeria');
  assert.deepEqual(a.border_crossings, [
    { from: 'Nigeria', to: 'Benin' }, { from: 'Benin', to: 'Togo' }, { from: 'Togo', to: 'Ghana' },
  ]);
  assert.match(a.reason, /crosses 3 borders: Nigeria to Benin, Benin to Togo, Togo to Ghana/);
  assert.match(a.reason, /far closer to the other end/);
});

test('an ambiguous name the route cannot settle is refused with the options, never guessed', async () => {
  // A point about equally far from Lagos, Nigeria and Lagos, Portugal
  await assert.rejects(answer({ origin: 'Lagos', destination: '21.8, -2.8' }), e => {
    assert.equal(e.status, 422);
    assert.match(e.message, /matches places in 2 countries \(Nigeria, Portugal\)/);
    assert.equal(e.extra.options.length, 2);
    return true;
  });
});

test('coordinates skip the place search entirely', async () => {
  const a = await answer({ origin: '6.4550,3.3941', destination: '7.3776,3.9470' });
  assert.equal(a.duration, 7012);
  assert.equal(a.origin.lat, 6.455);
});

test('no driving route (separated by sea) is a 404 with a reason', async () => {
  osrm = { code: 'NoRoute', message: 'Impossible route between points' };
  await assert.rejects(answer({ origin: 'Lagos', destination: 'Ibadan' }), e => e.status === 404 && /no driving route/.test(e.message));
});

test('an unknown place is a 404 naming it', async () => {
  await assert.rejects(answer({ origin: 'Nowhereville', destination: 'Ibadan' }), e => e.status === 404 && /Nowhereville/.test(e.message));
});

test('missing origin or destination is a 400', async () => {
  await assert.rejects(answer({ origin: 'Lagos' }), e => e.status === 400);
});

test('if Valhalla is down, the scored car time still stands and the extras say why they are missing', async () => {
  valhallaDown = true;
  const a = await answer({ origin: 'Lagos', destination: 'Ibadan' });
  assert.equal(a.duration, 7012);
  assert.equal(a.truck_duration, null);
  assert.equal(a.border_crossings, null);
  assert.match(a.reason, /truck time could not be computed/);
  assert.match(a.reason, /border list is not available/);
});

test('handler returns 422 JSON with the options for an ambiguous place', async () => {
  let status, body;
  const res = { setHeader() {}, set statusCode(s) { status = s; }, end(b) { body = JSON.parse(b); } };
  await handler({ url: '/api/route-eta?origin=Lagos&destination=21.8,-2.8' }, res);
  assert.equal(status, 422);
  assert.equal(body.verdict, 'ambiguous');
  assert.equal(body.ambiguous, 'origin');
  assert.equal(body.options[1].country, 'Portugal');
});

test('a route over 900 km is split, because Valhalla refuses to trace a path over 1,000 km; countries join in order', async () => {
  const paris = { lat: 48.8588897, lon: 2.320041 }, barcelona = { lat: 41.3825802, lon: 2.177073 };
  autoShape = enc(line(paris, { lat: 40.4, lon: 1.0 }, 3000)); // about 950 km: over our 900 km safety margin below Valhalla's 1,000 km limit
  traceAnswers = [[['FR', 'France']], [['FR', 'France']], [['FR', 'France'], ['ES', 'Spain']], [['ES', 'Spain']]];
  PLACES['q=Paris'] = [place('Paris, France', paris.lat, paris.lon, 'fr', 'France', 0.9, 11)];
  PLACES['q=Barcelona'] = [place('Barcelona, Catalonia, Spain', barcelona.lat, barcelona.lon, 'es', 'Spain', 0.8, 12)];
  const a = await answer({ origin: 'Paris', destination: 'Barcelona' });
  assert.ok(traceCalls.length >= 3 && traceCalls.every(c => Array.isArray(c.shape)), 'cut into pieces, each sent as points');
  assert.deepEqual(a.countries_on_route, ['France', 'Spain']);
  assert.deepEqual(a.border_crossings, [{ from: 'France', to: 'Spain' }]);
  assert.match(a.reason, /crosses 1 border/);
});

test('a short route is still traced in a single call', async () => {
  const a = await answer({ origin: 'Lagos', destination: 'Ibadan' });
  assert.equal(traceCalls.length, 1);
  assert.equal(typeof traceCalls[0].encoded_polyline, 'string');
  assert.ok(a.countries_on_route);
});

test('a route far beyond the limit says so instead of failing silently', async () => {
  autoShape = enc(line({ lat: 60, lon: 0 }, { lat: 20, lon: 5 }, 3000));
  traceAnswers = [[['FR', 'France']]];
  const a = await answer({ origin: 'Lagos', destination: 'Ibadan' });
  assert.equal(a.border_crossings, null);
  assert.match(a.reason, /longer than the border check handles/);
});
