// The air temperature in a city now, from two sources that work differently: the nearest airport's own measurement (METAR, from
// the US National Weather Service's aviation server, public domain) and MET Norway's figure for the city itself (CC BY 4.0).
import { findPlace, km, placeLabel } from './places.js';
import { none, Upstream } from './chain-facts.js';
import { BadInput } from './web-facts.js';

const UA = 'telegraph-provider/1.0 (+https://github.com/investor567768/telegraph-provider; memphisc404@gmail.com)', SITE = 'https://telegraph-provider.vercel.app';
const r1 = x => Math.round(x * 10) / 10, f = c => r1(c * 9 / 5 + 32), sane = t => typeof t === 'number' && t > -95 && t < 62;
const EMPTY = { temperature_c: null, temperature_f: null };

async function json(get, url, ms) {
  const r = await get(url, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(ms) });
  if (r.status === 204) return []; if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json();
}

/** The nearest airport within 40 km that reported in the last 90 minutes. The newest report of each airport is used. */
export async function airport(pt, get = fetch, now = Date.now()) {
  const dLat = 0.37, dLon = Math.min(5, 0.37 / Math.max(0.05, Math.cos(pt.lat * Math.PI / 180))), n = x => x.toFixed(2);
  const list = await json(get, `https://aviationweather.gov/api/data/metar?bbox=${n(pt.lat - dLat)},${n(pt.lon - dLon)},${n(pt.lat + dLat)},${n(pt.lon + dLon)}&format=json&hours=2`, 4500);
  const seen = (Array.isArray(list) ? list : []).map(m => ({ id: m.icaoId, name: String(m.name || m.icaoId).split(',')[0], t: typeof m.temp === 'number' ? m.temp : NaN, at: typeof m.obsTime === 'number' ? m.obsTime * 1000 : Date.parse(m.obsTime ?? m.reportTime), d: km(pt, m) }))
    .filter(m => sane(m.t) && m.d <= 40 && now - m.at < 90 * 60000 && m.at - now < 10 * 60000).sort((a, b) => a.d - b.d || b.at - a.at);
  return seen[0] || null;
}

/** MET Norway's figure for this place, read between its hourly steps. */
export async function local(pt, get = fetch, now = Date.now()) {
  const q = `lat=${pt.lat.toFixed(2)}&lon=${pt.lon.toFixed(2)}`, met = `https://api.met.no/weatherapi/locationforecast/2.0/complete?${q}`;
  let j; try { j = await json(get, process.env.VERCEL ? `${SITE}/api/met-forecast?${q}` : met, 5000); } catch (e) { if (!process.env.VERCEL) throw e; j = await json(get, met, 4000); }
  const rows = (j?.properties?.timeseries || []).map(x => ({ at: Date.parse(x.time), t: x.data?.instant?.details?.air_temperature })).filter(x => sane(x.t) && x.at);
  const b = rows.findIndex(x => x.at > now), after = rows[b], before = b > 0 ? rows[b - 1] : null;
  if (after && before && after.at - before.at <= 3600000) return before.t + (after.t - before.t) * (now - before.at) / (after.at - before.at);
  const near = [before ?? rows[rows.length - 1], after].filter(x => x && Math.abs(x.at - now) <= 3600000).sort((x, y) => Math.abs(x.at - now) - Math.abs(y.at - now))[0]; return near ? near.t : null;
}

export async function temperature(raw, { get = fetch, now = Date.now() } = {}) {
  const text = String(raw ?? '').trim(); if (!text) throw new BadInput('Name a city, for example Lagos or Paris, Texas.');
  if (text.length > 300) throw new BadInput('The place is too long. Name a city, for example Lagos.');
  const hit = findPlace(text); if (!hit) return none({ ...EMPTY, location: text.slice(0, 80) }, `no city matches "${text.slice(0, 80)}". Name the city and its country, for example Lagos, Nigeria.`);
  const pt = hit.points[0], name = pt.label || (pt.name ? placeLabel(pt) : hit.label), wide = hit.kind === 'region' ? ` ${hit.label} is a wide area, so this is for ${pt.name}, its largest city.` : '';
  const [a, m] = await Promise.all([airport(pt, get, now).catch(() => null), local(pt, get, now).catch(() => null)]);
  if (!a && m == null) throw new Upstream('Neither weather source answered just now. Try again shortly.');
  const age = a ? Math.max(0, Math.round((now - a.at) / 60000)) : null, gap = a && m != null ? Math.abs(a.t - m) : null;
  // Two that agree are averaged. When they do not, the thermometer is believed if it is close by and recent; otherwise the figure for the city itself.
  const c = r1(gap == null ? (a ? a.t : m) : gap <= 3 ? (a.t + m) / 2 : a.d <= 25 && age <= 60 ? a.t : m), sign = x => (Object.is(x, -0) ? 0 : x);
  const measured = a ? `${a.name} airport (${a.id}), ${Math.round(a.d)} km away, measured ${sign(a.t)}°C ${age < 2 ? 'just now' : `${age} minutes ago`}` : null, model = m != null ? `MET Norway gives ${sign(r1(m))}°C for the city itself` : null;
  const why = gap == null ? `${measured || model}. ${a ? 'MET Norway did not answer, so this is one source.' : 'No airport nearby has reported recently, so this is a computed figure and not a measurement.'}`
    : gap <= 3 ? `${measured}. ${model}. The two agree within ${r1(gap)} degrees, and the answer is their middle.` : `${measured}. ${model}. They differ by ${r1(gap)} degrees, so treat this as less certain; the answer uses ${c === r1(a.t) ? 'the airport\'s thermometer' : 'the figure for the city'}.`;
  const also = !wide && hit.others?.length && !/,/.test(text) ? ` If you meant ${hit.others[0]}, ask with its full name.` : '';
  const reason = `It is ${sign(c)}°C (${sign(f(c))}°F) in ${name} now. ${why}${wide}${also}`;
  return { temperature_c: sign(c), answer: reason, temperature_f: sign(f(c)), location: name, latitude: pt.lat, longitude: pt.lon,
    measured_c: a ? a.t : null, station: a ? `${a.name} (${a.id})` : null, station_distance_km: a ? r1(a.d) : null, measured_at: a ? new Date(a.at).toISOString() : null, model_c: m == null ? null : r1(m), sources_used: (a ? 1 : 0) + (m != null ? 1 : 0),
    as_of: new Date(now).toISOString(), confidence: gap == null ? 0.75 : gap <= 1.5 ? 0.95 : gap <= 3 ? 0.88 : 0.6, verdict: gap == null ? 'one_source' : gap <= 3 ? 'agreed' : 'sources_differ', reason, source: 'Airport weather reports (aviationweather.gov) and MET Norway (CC BY 4.0)' };
}
