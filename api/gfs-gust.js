// Wind gusts from NOAA's Global Forecast System (GFS, 0.25 degree, worldwide, public domain) for one grid square.
// NOAA serves one small GRIB2 file per forecast hour; this reads the four grid points around a place from each.
// A finished run never changes, so complete answers stay at Vercel's edge for six hours. Used by api/storm-grid.js.
const UA = 'telegraph-provider/1.0 (+https://github.com/investor567768/telegraph-provider; memphisc404@gmail.com)';
const FILTER = 'https://nomads.ncep.noaa.gov/cgi-bin/filter_gfs_0p25_1hr.pl';
const CELL = 0.25;

// Reads a GRIB2 message holding surface wind gust on a regular grid, in the plain packing NOAA's filter returns.
export function readGrib(buf) {
  if (buf.length < 40 || buf.toString('latin1', 0, 4) !== 'GRIB' || buf[7] !== 2) throw new Error('not a GRIB2 file');
  const signed16 = v => (v & 0x8000 ? -(v & 0x7fff) : v), signed32 = v => (v & 0x80000000 ? -(v & 0x7fffffff) : v);
  let p = 16, g = null, d = null, field = null, hour = null, bitmap = 255;
  while (p + 5 <= buf.length && buf.toString('latin1', p, p + 4) !== '7777') {
    const len = buf.readUInt32BE(p), n = buf[p + 4]; if (len < 5 || p + len > buf.length) throw new Error('cut short');
    const s = buf.subarray(p, p + len);
    if (n === 3) {
      if (s.readUInt16BE(12) !== 0) throw new Error('unexpected grid');
      g = { ni: s.readUInt32BE(30), nj: s.readUInt32BE(34), lat1: signed32(s.readUInt32BE(46)) / 1e6, lon1: s.readUInt32BE(50) / 1e6, di: s.readUInt32BE(63) / 1e6, dj: s.readUInt32BE(67) / 1e6, scan: s[71] };
      if (g.scan & 0xbf) throw new Error('unexpected point order');
    } else if (n === 4) { field = `${s[9]}.${s[10]}`; hour = s.readUInt32BE(18); if (s[17] !== 1) throw new Error('unexpected time unit'); }
    else if (n === 5) { if (s.readUInt16BE(9) !== 0) throw new Error('unexpected packing'); d = { count: s.readUInt32BE(5), ref: s.readFloatBE(11), e: signed16(s.readUInt16BE(15)), dec: signed16(s.readUInt16BE(17)), bits: s[19] }; }
    else if (n === 6) bitmap = s[5];
    else if (n === 7) {
      if (!g || !d || bitmap !== 255 || d.count !== g.ni * g.nj) throw new Error('missing values');
      if (field !== '2.22') throw new Error('not wind gust');
      // All points equal: decoders disagree on whether the decimal scale applies, so do not guess between 5 and 50.
      if (!d.bits && d.dec && d.ref) throw new Error('ambiguous constant field');
      const vals = []; let at = 40;
      for (let i = 0; i < d.count; i++) { let x = 0; for (let b = 0; b < d.bits; b++, at++) x = x * 2 + ((s[at >> 3] >> (7 - (at & 7))) & 1); vals.push((d.ref + x * 2 ** d.e) / 10 ** d.dec); }
      return { hour, points: vals.map((v, i) => ({ lat: g.lat1 + (g.scan & 0x40 ? 1 : -1) * Math.floor(i / g.ni) * g.dj, lon: g.lon1 + (i % g.ni) * g.di, ms: v })) };
    }
    p += len;
  }
  throw new Error('no data section');
}

export const corner = (lat, lon) => ({ lat0: Math.min(89.75, Math.floor(lat / CELL) * CELL), lon0: Math.floor(lon / CELL) * CELL });

async function one(run, f, { lat0, lon0 }, signal) {
  const day = run.slice(0, 8), hh = run.slice(8), q = new URLSearchParams({ dir: `/gfs.${day}/${hh}/atmos`, file: `gfs.t${hh}z.pgrb2.0p25.f${String(f).padStart(3, '0')}`, var_GUST: 'on', lev_surface: 'on', subregion: '',
    leftlon: lon0, rightlon: lon0 + CELL, toplat: lat0 + CELL, bottomlat: lat0 });
  const r = await fetch(`${FILTER}?${q}`, { headers: { 'user-agent': UA }, signal });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const m = readGrib(Buffer.from(await r.arrayBuffer()));
  if (m.hour !== f) throw new Error('wrong forecast hour');
  const get = (la, lo) => { const x = m.points.find(q2 => Math.abs(q2.lat - la) < 0.01 && Math.abs(((q2.lon - lo) % 360 + 540) % 360 - 180) < 0.01); if (!x || !(x.ms >= 0 && x.ms < 140)) throw new Error('grid point missing'); return x.ms; };
  return { hour: f, ms: [get(lat0, lon0), get(lat0, lon0 + CELL), get(lat0 + CELL, lon0), get(lat0 + CELL, lon0 + CELL)] };
}

// Values at the four corners (south-west, south-east, north-west, north-east) for each forecast hour.
export async function readCell(run, hours, cell, ms = 9000) {
  const signal = AbortSignal.timeout(ms), out = [], errors = []; const queue = hours.slice();
  await Promise.all(Array.from({ length: Math.min(6, queue.length) }, async () => { while (queue.length) { const f = queue.shift(); try { out.push(await one(run, f, cell, signal)); } catch (e) { errors.push(e.name === 'TimeoutError' ? 'no answer in time' : e.message); } } }));
  return { run, ...cell, steps: out.sort((a, b) => a.hour - b.hour), failed: errors.length, why: errors[0] || null };
}

export default async function handler(req, res) {
  const q = new URL(req.url, 'http://localhost').searchParams, run = q.get('run') || '', hours = (q.get('f') || '').split(',').map(Number), lat = Number(q.get('lat') || NaN), lon = Number(q.get('lon') || NaN);
  res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', 'no-store');
  const t = /^\d{8}(00|06|12|18)$/.test(run) ? Date.UTC(+run.slice(0, 4), run.slice(4, 6) - 1, +run.slice(6, 8), +run.slice(8)) : NaN;
  if (!(Date.now() - t < 3 * 86400000 && t <= Date.now()) || !hours.length || hours.length > 12 || !hours.every(f => Number.isInteger(f) && f >= 0 && f <= 384) || !(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) { res.statusCode = 400; return res.end(JSON.stringify({ error: 'run, f, lat and lon are required.' })); }
  const a = await readCell(run, hours, corner(lat, lon));
  if (a.steps.length && !a.failed) res.setHeader('cache-control', 'public, s-maxage=21600');
  res.statusCode = a.steps.length ? 200 : 502; res.end(JSON.stringify(a.steps.length ? { ...a, credit: 'NOAA/NCEP GFS, public domain' } : { error: `NOAA did not answer (${a.why}).` }));
}
