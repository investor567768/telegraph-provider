// One MET Norway forecast, kept at Vercel's edge for three hours as MET asks of users outside the Nordic area.
// Used by api/storm-grid.js. Forecast: MET Norway, CC BY 4.0.
const UA = 'telegraph-provider/1.0 (+https://github.com/investor567768/telegraph-provider; memphisc404@gmail.com)';

export default async function handler(req, res) {
  const q = new URL(req.url, 'http://localhost').searchParams, lat = Number(q.get('lat') || NaN), lon = Number(q.get('lon') || NaN);
  res.setHeader('content-type', 'application/json; charset=utf-8');
  const fail = (s, m) => { res.statusCode = s; res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify({ error: m })); };
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return fail(400, 'lat and lon are required.');
  try {
    const r = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return fail(502, `MET Norway answered HTTP ${r.status}.`);
    const body = await r.text(); JSON.parse(body);
    res.setHeader('cache-control', 'public, s-maxage=10800'); res.setHeader('x-credit', 'MET Norway, CC BY 4.0');
    res.statusCode = 200; res.end(body);
  } catch { fail(502, 'MET Norway could not be reached.'); }
}
