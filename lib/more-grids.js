import { inflateRawSync } from 'node:zlib';

// More grids for the electricity price miner (#6895), kept apart from api/grid-price.js so the live US miner
// (#6129) does not change. Every price is read from the operator's own public data, never estimated.
//   CAISO real-time 5-minute LMP   OASIS PRC_INTVL_LMP, market RTM (zipped CSV, times in GMT)
//   Great Britain                  Elexon Insights, Market Index Data (APXMIDP), half-hourly, GBP/MWh
//   MISO day-ahead hourly LMP      docs.misoenergy.org daily ex-post file (hours ending, EST all year)
//   ERCOT (Texas)                  ercot.com daily price pages: real-time 15-minute and day-ahead hourly.
//                                  The site may refuse automated requests. Then the answer is an error that says so.

export class GridError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const UA = { 'user-agent': 'telegraph-provider/1.0 (+https://github.com/investor567768)' };
const iso = d => d.toISOString().replace('.000Z', 'Z');
const norm = s => String(s || '').toUpperCase().replace(/[_\-]/g, ' ').replace(/\s+/g, ' ').trim();
const MIN = 60000;
export const cache = new Map();
export const retry = { waitMs: 2500, sleep: ms => new Promise(r => setTimeout(r, ms)) };

async function get(url, ttlMs, who) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttlMs) return hit.body;
  let r;
  for (let i = 0; ; i++) {
    try { r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(12000) }); }
    catch { throw new GridError(502, `${who} could not be reached. Try again shortly.`); }
    if (r.status !== 429 || i >= 1) break;
    await retry.sleep(retry.waitMs);
  }
  if (r.status === 404) return null;
  if (r.status === 403) throw new GridError(502, `${who} is refusing automated requests right now, so the price cannot be read.`);
  if (!r.ok) throw new GridError(502, `${who} answered HTTP ${r.status}.`);
  const body = Buffer.from(await r.arrayBuffer());
  cache.set(url, { at: Date.now(), body });
  if (cache.size > 60) cache.delete(cache.keys().next().value);
  return body;
}

// --- which place -----------------------------------------------------------------------------------
const ERCOT_POINTS = ['HB_BUSAVG', 'HB_HOUSTON', 'HB_HUBAVG', 'HB_NORTH', 'HB_PAN', 'HB_SOUTH', 'HB_WEST',
  'LZ_AEN', 'LZ_CPS', 'LZ_HOUSTON', 'LZ_LCRA', 'LZ_NORTH', 'LZ_RAYBN', 'LZ_SOUTH', 'LZ_WEST'];

export function moreLocation(raw) {
  const q = norm(raw);
  if (!q) return null;
  // Great Britain. "New South Wales" and "New England" are other grids.
  const g = q.replace(/NEW SOUTH WALES|NEW ENGLAND|NEW LONDON|NORTHERN IRELAND/g, ' ');
  if (/\b(GB|UK|U\.K\.|GREAT BRITAIN|BRITAIN|BRITISH|UNITED KINGDOM|ENGLAND|SCOTLAND|WALES|LONDON|ELEXON|APXMIDP)\b/.test(g)) return { operator: 'ELEXON', name: 'GB' };
  // Texas. MISO has its own Texas hub, so "MISO" keeps the question there.
  if (!/\bMISO\b/.test(q) && !/^TEXAS\.HUB$/.test(q)) {
    const exact = ERCOT_POINTS.find(p => new RegExp(`(^|\\s)${norm(p)}(\\s|$)`).test(q));
    if (exact) return { operator: 'ERCOT', name: exact };
    if (/\b(ERCOT|TEXAS|HOUSTON|DALLAS|FORT WORTH|SAN ANTONIO)\b/.test(q)) {
      const zone = /\b(LOAD )?ZONE\b/.test(q) ? 'LZ_' : 'HB_';
      const w = [['HOUSTON', 'HOUSTON'], ['NORTH', 'NORTH'], ['SOUTH', 'SOUTH'], ['WEST', 'WEST']].find(([k]) => new RegExp(`\\b${k}\\b`).test(q));
      if (w) return { operator: 'ERCOT', name: zone + w[1] };
      if (/\bPANHANDLE\b/.test(q)) return { operator: 'ERCOT', name: 'HB_PAN' };
      if (/\bSAN ANTONIO\b/.test(q)) return { operator: 'ERCOT', name: 'LZ_CPS' };
      if (/\b(DALLAS|FORT WORTH)\b/.test(q)) return { operator: 'ERCOT', name: 'LZ_NORTH' };
      return { operator: 'ERCOT', name: 'HB_HUBAVG', note: 'No Texas hub or zone was named, so ERCOT\'s hub average (HB_HUBAVG) was used.' };
    }
  }
  // California utilities' own price areas, by short name
  const util = [[/\bPG ?& ?E\b|\bPGAE\b|\bPACIFIC GAS\b/, 'DLAP_PGAE-APND'], [/\bSCE\b|\bSOUTHERN CALIFORNIA EDISON\b/, 'DLAP_SCE-APND'], [/\bSDG ?& ?E\b|\bSDGE\b|\bSAN DIEGO\b/, 'DLAP_SDGE-APND']].find(([re]) => re.test(q));
  if (util && !/APND/.test(q)) return { operator: 'CAISO', name: util[1] };
  if (/^ZONE [A-K]$/.test(q)) return { operator: 'NYISO', name: `NYISO ${q}` };
  // Only the operator was named: use one well-known location and say so
  const bare = q.replace(/\b(WHAT|WHATS|IS|THE|CURRENT|LATEST|NOW|TODAY|RIGHT|AT|IN|ON|OF|FOR|A|HUB|REGION|SPOT|WHOLESALE|PRICE|PRICES|LMP|LBMP|REAL TIME|DAY AHEAD|DAM|RTM|HOURLY|ELECTRICITY|POWER|GRID|MARKET|ISO|USD|PER|MWH)\b|[?.,/$]/g, ' ').replace(/\s+/g, ' ').trim();
  if (['NYISO', 'NEW YORK NYISO', 'NYISO NEW YORK'].includes(bare)) return { operator: 'NYISO', name: 'N.Y.C.', note: 'No NYISO zone was named, so New York City (N.Y.C., zone J) was used.' };
  if (['MISO', 'MIDWEST', 'US MIDWEST', 'MIDCONTINENT'].includes(bare)) return { operator: 'MISO', name: 'INDIANA.HUB', note: 'No MISO hub was named, so the Indiana hub (INDIANA.HUB) was used.' };
  if (['AEMO', 'NEM', 'AUSTRALIA', 'AUSTRALIAN', 'AEMO NEM', 'NEM AEMO', 'AEMO AUSTRALIA', 'AUSTRALIA NEM', 'AUSTRALIAN NEM', 'NEM AUSTRALIA', 'AUSTRALIAN NATIONAL'].includes(bare))
    return { operator: 'AEMO', name: 'NSW1', note: 'No Australian region was named, so New South Wales (NSW1), the largest by demand, was used.' };
  return null;
}

// "day_ahead", "real_time" or null when the question does not say
export function marketOf(params, raw) {
  const s = norm([params.market, params.query, raw].filter(Boolean).join(' '));
  if (/DAY AHEAD|\bDAM\b|\bDA\b|DAYAHEAD/.test(s)) return 'day_ahead';
  if (/REAL TIME|REALTIME|\bRTM\b|\bRT\b|5 MIN|FIVE MIN|\bSPOT\b/.test(s)) return 'real_time';
  return null;
}

// --- time --------------------------------------------------------------------------------------------
const wall = (d, tz) => {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(d);
  const g = t => +p.find(x => x.type === t).value;
  return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'));
};
const offset = (d, tz) => wall(d, tz) - Math.floor(d.getTime() / MIN) * MIN; // ms to add to UTC for local time
export function localToUtc(localMs, tz) {
  const first = new Date(localMs - offset(new Date(localMs), tz));
  return new Date(localMs - offset(first, tz));
}
const ZONES = { PT: 'America/Los_Angeles', PST: 'America/Los_Angeles', PDT: 'America/Los_Angeles', PPT: 'America/Los_Angeles', PACIFIC: 'America/Los_Angeles',
  CT: 'America/Chicago', CST: 'America/Chicago', CDT: 'America/Chicago', CPT: 'America/Chicago', CENTRAL: 'America/Chicago',
  ET: 'America/New_York', EST: 'America/New_York', EDT: 'America/New_York', EPT: 'America/New_York', EASTERN: 'America/New_York',
  CET: 'Europe/Paris', CEST: 'Europe/Paris', AEST: 'Australia/Brisbane', AEDT: 'Australia/Sydney', BST: 'Europe/London', GMT: 'UTC', UTC: 'UTC' };
// Words such as "latest" mean no time. A named zone ("2026-12-23 14:00 PT") becomes UTC. Anything else passes through.
export function cleanTime(raw) {
  if (raw == null) return undefined;
  let s = String(raw).trim();
  if (!s || /^(latest|now|current|currently|today|most recent|real[- ]?time|right now|null|none|undefined|n\/a)$/i.test(s)) return undefined;
  s = s.split(/\s*\/\s*(?=\d{4}-)/)[0].trim(); // an ISO range: use its start
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2})?)?\s*([A-Za-z]{2,8})(?: time)?$/i);
  if (m && ZONES[m[6].toUpperCase()]) return iso(localToUtc(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)), ZONES[m[6].toUpperCase()]));
  return s;
}

// --- CAISO real-time ----------------------------------------------------------------------------------
function unzip(buf) {
  let e = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new GridError(502, 'CAISO returned something that is not a zip file.');
  const cd = buf.readUInt32LE(e + 16), method = buf.readUInt16LE(cd + 10), size = buf.readUInt32LE(cd + 20), local = buf.readUInt32LE(cd + 42);
  const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
  const data = buf.subarray(start, start + size);
  return (method === 0 ? data : inflateRawSync(data)).toString('utf8');
}
const oasisTime = d => d.toISOString().slice(0, 16).replace(/-/g, '') + '-0000';
async function caisoRealTime(node, when) {
  const now = Date.now(), five = 5 * MIN;
  const from = new Date(when ? Math.floor(when.getTime() / five) * five : Math.floor(now / five) * five - 45 * MIN);
  const to = new Date(when ? from.getTime() + five : Math.floor(now / five) * five + five);
  const url = `http://oasis.caiso.com/oasisapi/SingleZip?queryname=PRC_INTVL_LMP&market_run_id=RTM&startdatetime=${oasisTime(from)}&enddatetime=${oasisTime(to)}&version=3&node=${encodeURIComponent(node)}&resultformat=6`;
  const buf = await get(url, 2 * MIN, 'CAISO OASIS');
  const text = buf ? unzip(buf) : '';
  const lines = text.trim().split(/\r?\n/);
  const head = (lines[0] || '').split(',').map(h => h.trim());
  const col = n => head.indexOf(n);
  const iS = col('INTERVALSTARTTIME_GMT'), iT = col('LMP_TYPE'), iV = col('VALUE') >= 0 ? col('VALUE') : col('MW'), iN = col('NODE');
  if (iS < 0 || iT < 0 || iV < 0) {
    const why = (text.match(/ERR_DESC>([^<]*)</) || [])[1];
    throw new GridError(404, `CAISO published no real-time price for ${node}${when ? ` at ${iso(when)}` : ''}${why ? `: ${why.trim()}` : ''}.`);
  }
  const rows = lines.slice(1).map(l => l.split(',')).filter(r => r[iN] === node).map(r => ({ t: new Date(r[iS]).getTime(), type: r[iT], v: +r[iV] }));
  const starts = rows.filter(r => r.type === 'LMP' && r.t <= now && (!when || r.t === from.getTime())).map(r => r.t);
  if (!starts.length) throw new GridError(404, `CAISO has not published a real-time price for ${node}${when ? ` for the interval containing ${iso(when)}` : ' in the last 45 minutes'}.`);
  const t = Math.max(...starts), pick = type => { const r = rows.find(x => x.t === t && x.type === type); return r ? r.v : null; };
  return { operator: 'CAISO', name: node, market: 'CAISO real-time 5-minute LMP (RTM)', usd: pick('LMP'), start: new Date(t), minutes: 5, url,
    parts: { losses: pick('MCL'), congestion: pick('MCC'), energy: pick('MCE'), ghg: pick('MGHG') } };
}

// --- Great Britain --------------------------------------------------------------------------------------
async function britain(when, toUsd) {
  const half = 30 * MIN, now = Date.now();
  const from = new Date(when ? Math.floor(when.getTime() / half) * half : Math.floor(now / half) * half - 6 * half);
  const to = new Date(when ? from.getTime() + half : now);
  const z = d => d.toISOString().slice(0, 16) + 'Z';
  const url = `https://data.elexon.co.uk/bmrs/api/v1/balancing/pricing/market-index?from=${z(from)}&to=${z(to)}&dataProviders=APXMIDP&format=json`;
  const buf = await get(url, 2 * MIN, 'Elexon');
  let rows;
  try { rows = JSON.parse(buf.toString('utf8')).data || []; } catch { throw new GridError(502, 'Elexon data could not be read.'); }
  rows = rows.filter(r => r.dataProvider === 'APXMIDP' && r.volume > 0 && isFinite(r.price)).map(r => ({ ...r, t: new Date(r.startTime).getTime() }))
    .filter(r => r.t <= now && (!when || r.t === from.getTime())).sort((a, b) => b.t - a.t);
  if (!rows.length) throw new GridError(404, `Elexon has published no Market Index price for Great Britain${when ? ` for the half hour containing ${iso(when)}` : ' in the last 3 hours'}.`);
  const r = rows[0], start = new Date(r.t), fx = await toUsd('GBP', start);
  return { operator: 'Elexon', name: 'GB', market: 'Great Britain half-hourly Market Index Price (APXMIDP, short-term trades)', start, minutes: 30, url,
    usd: Math.round(r.price * fx.rate * 10000) / 10000, parts: {}, fx,
    extra: { price_gbp_per_mwh: r.price, usd_per_gbp: Math.round(fx.rate * 1e6) / 1e6, fx_rate_date: fx.rate_date, fx_method: fx.method, fx_source_url: fx.source_url,
      settlement_period: r.settlementPeriod, attribution: 'Contains BMRS data © Elexon Limited copyright and database right.' },
    say: `Elexon published ${r.price} GBP/MWh for Great Britain, settlement period ${r.settlementPeriod} on ${r.settlementDate}` };
}

// --- MISO day-ahead ----------------------------------------------------------------------------------------
async function misoDayAhead(node, when) {
  const EST = 300 * MIN, t = when || new Date();
  const local = new Date(t.getTime() - EST), key = local.toISOString().slice(0, 10).replace(/-/g, ''), he = local.getUTCHours() + 1;
  const url = `https://docs.misoenergy.org/marketreports/${key}_da_expost_lmp.csv`;
  const buf = await get(url, 60 * MIN, 'MISO');
  if (!buf) throw new GridError(404, `MISO has published no day-ahead file for ${key}.`);
  const rows = buf.toString('utf8').split(/\r?\n/).map(l => l.replace(/"/g, '').split(',').map(c => c.trim()));
  const head = rows.find(r => r[0] === 'Node' && r.some(c => /^HE ?1$/.test(c)));
  if (!head) throw new GridError(502, 'MISO file layout changed; the answer cannot be read.');
  const iV = head.indexOf('Value'), iH = head.findIndex(c => c.replace(' ', '') === `HE${he}`);
  const pick = v => { const r = rows.find(x => x[0].toUpperCase() === node && x[iV] === v); return r && r[iH] !== '' && isFinite(+r[iH]) ? +r[iH] : null; };
  const lmp = pick('LMP');
  if (lmp === null) throw new GridError(404, `MISO's day-ahead file has no price for ${node}, hour ending ${he} EST on ${key}.`);
  return { operator: 'MISO', name: node, market: 'MISO day-ahead hourly ex-post LMP', usd: lmp, start: new Date(Math.floor(t.getTime() / 3600000) * 3600000), minutes: 60, url,
    parts: { losses: pick('MLC'), congestion: pick('MCC') } };
}

// --- ERCOT ----------------------------------------------------------------------------------------------------
const TX = 'America/Chicago';
export function ercotTable(html) {
  const rows = [...String(html).matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map(m => [...m[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(c => c[1].replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim()));
  const i = rows.findIndex(r => r.includes('HB_NORTH'));
  return i < 0 ? null : { head: rows[i], rows: rows.slice(i + 1).filter(r => /^\d{2}\/\d{2}\/\d{4}$/.test(r[0])) };
}
async function ercot(point, when, dayAhead) {
  const step = (dayAhead ? 60 : 15) * MIN, now = Date.now(), t = when ? when.getTime() : now;
  const day0 = Math.floor(wall(new Date(t), TX) / 86400000) * 86400000;
  for (const day of when || dayAhead ? [day0] : [day0, day0 - 86400000]) {
    const key = new Date(day).toISOString().slice(0, 10).replace(/-/g, '');
    if (localToUtc(day + 86400000, TX) - localToUtc(day, TX) !== 86400000) throw new GridError(404, `The clocks changed in Texas on ${key}; prices for that day are not covered.`);
    const url = `https://www.ercot.com/content/cdr/html/${key}_${dayAhead ? 'dam' : 'real_time'}_spp.html`;
    const buf = await get(url, 5 * MIN, 'ERCOT');
    if (!buf) { if (when || dayAhead) throw new GridError(404, `ERCOT has no public price page for ${key}.`); continue; }
    const table = ercotTable(buf.toString('utf8')), iP = table ? table.head.indexOf(point) : -1;
    if (iP < 0) throw new GridError(502, 'ERCOT page layout changed; the answer cannot be read.');
    const list = table.rows.map(r => {
      const d = r[1].replace(/\D/g, ''), mins = d.length <= 2 ? +d * 60 : +d.slice(0, -2) * 60 + +d.slice(-2);
      return { start: localToUtc(day + mins * MIN, TX).getTime() - step, v: r[iP] === '' ? NaN : +r[iP] };
    }).filter(x => isFinite(x.v));
    const hit = when || dayAhead ? list.find(x => t >= x.start && t < x.start + step) : list[list.length - 1];
    if (hit) return { operator: 'ERCOT', name: point, market: dayAhead ? 'ERCOT day-ahead hourly settlement point price' : 'ERCOT real-time 15-minute settlement point price', usd: hit.v, start: new Date(hit.start), minutes: step / MIN, url, parts: {} };
    if (when || dayAhead) throw new GridError(404, `ERCOT has not published a price for ${point} for ${iso(new Date(t))}.`);
  }
  throw new GridError(404, `ERCOT has published no recent price for ${point}.`);
}

// --- one answer, in the Intent's fields ---------------------------------------------------------------------------
export async function moreAnswer(loc, when, market, toUsd) {
  if (when && when.getTime() > Date.now() + (market === 'day_ahead' ? 2 * 86400000 : 0)) throw new GridError(404, `${iso(when)} is in the future, so no price exists yet.`);
  if (loc.operator === 'ELEXON' && market === 'day_ahead') throw new GridError(404, 'Great Britain\'s day-ahead auction prices belong to the power exchanges and are not covered. This miner answers the half-hourly Market Index Price that Elexon publishes.');
  const p = loc.operator === 'ELEXON' ? await britain(when, toUsd)
    : loc.operator === 'ERCOT' ? await ercot(loc.name, when, market === 'day_ahead')
    : loc.operator === 'CAISO' ? await caisoRealTime(loc.name, when)
    : await misoDayAhead(loc.name, when);
  if (p.usd === null || !isFinite(p.usd)) throw new GridError(502, 'The operator returned a price that is not a number.');
  return {
    lmp_usd_per_mwh: p.usd, node_or_zone: p.name, market: p.market,
    interval_start: iso(p.start), interval_end: iso(new Date(p.start.getTime() + p.minutes * MIN)), currency: 'USD', operator: p.operator,
    ...(p.parts.losses != null ? { marginal_cost_losses_usd_per_mwh: p.parts.losses } : {}),
    ...(p.parts.congestion != null ? { marginal_cost_congestion_usd_per_mwh: p.parts.congestion } : {}),
    ...(p.parts.energy != null ? { marginal_cost_energy_usd_per_mwh: p.parts.energy } : {}),
    ...(p.parts.ghg != null ? { marginal_cost_ghg_usd_per_mwh: p.parts.ghg } : {}),
    ...(p.extra || {}), source_url: p.url, verdict: 'found', confidence: 1,
    reason: p.say ? `${p.say}, which is ${p.usd} USD/MWh at the ECB rate for ${p.fx.rate_date}.` : `${p.operator} published ${p.usd} USD/MWh for ${p.name} for the interval starting ${iso(p.start)}.`,
    checked_at: iso(new Date()),
  };
}
