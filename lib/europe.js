// European day-ahead prices for the electricity price miner (#6895).
// Source: SMARD.de, the electricity market platform of the German regulator (Bundesnetzagentur). It carries the coupled
// day-ahead auction for Germany-Luxembourg and 14 other zones, verified by the regulator, with no key, under CC BY 4.0.
// The remaining European zones are recognised but refused: we found no open source for them, and no guess is given.
import { GridError, cache } from './more-grids.js';
const API = 'https://www.smard.de/app/chart_data';
const UA = { 'user-agent': 'telegraph-provider/1.0 (+https://github.com/investor567768)', accept: 'application/json' };
const iso = d => new Date(d).toISOString().replace('.000Z', 'Z');
const round = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n;
const HOUR = 3600;

export const ZONES = {
  AT: 'Austria', BE: 'Belgium', BG: 'Bulgaria', CH: 'Switzerland', CZ: 'Czechia', 'DE-LU': 'Germany and Luxembourg', DK1: 'Denmark West', DK2: 'Denmark East',
  EE: 'Estonia', ES: 'Spain', FI: 'Finland', FR: 'France', GR: 'Greece', HR: 'Croatia', HU: 'Hungary',
  'IT-Calabria': 'Italy Calabria', 'IT-Centre-North': 'Italy Centre-North', 'IT-Centre-South': 'Italy Centre-South', 'IT-North': 'Italy North',
  'IT-Sardinia': 'Italy Sardinia', 'IT-Sicily': 'Italy Sicily', 'IT-South': 'Italy South', LT: 'Lithuania', LV: 'Latvia', ME: 'Montenegro', NL: 'Netherlands',
  NO1: 'Norway NO1, Oslo', NO2: 'Norway NO2, Kristiansand', NO3: 'Norway NO3, Trondheim', NO4: 'Norway NO4, Tromsø', NO5: 'Norway NO5, Bergen',
  PL: 'Poland', PT: 'Portugal', RO: 'Romania', RS: 'Serbia', SE1: 'Sweden SE1, Luleå', SE2: 'Sweden SE2, Sundsvall', SE3: 'Sweden SE3, Stockholm', SE4: 'Sweden SE4, Malmö',
  SI: 'Slovenia', SK: 'Slovakia',
};
// SMARD series number of each open zone. One weekly file per series, starting Monday 00:00 Central European time.
export const SERIES = { 'DE-LU': 4169, AT: 4170, BE: 4996, NO2: 4997, DK1: 252, DK2: 253, FR: 254, 'IT-North': 255, NL: 256, PL: 257, SE4: 258, CH: 259, SI: 260, CZ: 261, HU: 262 };
const several = (zone, country) => ({ zone, note: `${country} has several bidding zones and none was named, so ${zone} (${ZONES[zone]}) was used.` });
// Order matters: a numbered or regional zone is looked for before the country it belongs to.
const WORDS = [
  [/\bCALABRIA\b/, 'IT-Calabria'], [/\bSARDINIA\b/, 'IT-Sardinia'], [/\bSICILY\b/, 'IT-Sicily'],
  [/\b(CENTRE|CENTER|CENTRAL) NORTH(ERN)?\b(?=.*\bIT)|\bIT(ALY)? (CENTRE|CENTER|CENTRAL) NORTH/, 'IT-Centre-North'], [/\bIT(ALY)? (CENTRE|CENTER|CENTRAL) SOUTH/, 'IT-Centre-South'],
  [/\bIT(ALY)? NORTH|\bNORTH(ERN)? ITALY|\bMILAN\b/, 'IT-North'], [/\bIT(ALY)? SOUTH|\bSOUTH(ERN)? ITALY/, 'IT-South'], [/\bITALY\b|\bITALIAN\b|\bPUN\b/, several('IT-North', 'Italy')],
  [/\bWEST(ERN)? DENMARK|\bDENMARK WEST|\bJUTLAND\b/, 'DK1'], [/\bEAST(ERN)? DENMARK|\bDENMARK EAST|\bCOPENHAGEN\b/, 'DK2'], [/\bDENMARK\b|\bDANISH\b/, several('DK1', 'Denmark')],
  [/\bOSLO\b/, 'NO1'], [/\bKRISTIANSAND\b/, 'NO2'], [/\bTRONDHEIM\b/, 'NO3'], [/\bTROMSO\b/, 'NO4'], [/\bBERGEN\b/, 'NO5'], [/\bNORWAY\b|\bNORWEGIAN\b/, several('NO2', 'Norway')],
  [/\bLULEA\b/, 'SE1'], [/\bSUNDSVALL\b/, 'SE2'], [/\bSTOCKHOLM\b/, 'SE3'], [/\bMALMO\b/, 'SE4'], [/\bSWEDEN\b|\bSWEDISH\b/, several('SE4', 'Sweden')],
  [/\bGERMANY\b|\bGERMAN\b|\bLUXEMBOURG\b|\bDEUTSCHLAND\b|\bBERLIN\b/, 'DE-LU'], [/\bFRANCE\b|\bFRENCH\b|\bPARIS\b/, 'FR'], [/\bSPAIN\b|\bSPANISH\b|\bIBERIAN?\b|\bMIBEL\b|\bOMIE\b|\bMADRID\b/, 'ES'],
  [/\bPORTUGAL\b|\bPORTUGUESE\b|\bLISBON\b/, 'PT'], [/\bNETHERLANDS\b|\bDUTCH\b|\bHOLLAND\b|\bAMSTERDAM\b/, 'NL'], [/\bBELGIUM\b|\bBELGIAN\b|\bBRUSSELS\b/, 'BE'],
  [/\bAUSTRIAN?\b|\bVIENNA\b/, 'AT'], [/\bSWITZERLAND\b|\bSWISS\b/, 'CH'], [/\bPOLAND\b|\bPOLISH\b|\bWARSAW\b/, 'PL'], [/\bCZECH(IA)?\b|\bPRAGUE\b/, 'CZ'],
  [/\bFINLAND\b|\bFINNISH\b|\bHELSINKI\b/, 'FI'], [/\bESTONIAN?\b/, 'EE'], [/\bLATVIAN?\b/, 'LV'], [/\bLITHUANIAN?\b/, 'LT'], [/\bHUNGAR(Y|IAN)\b|\bHUPX\b/, 'HU'],
  [/\bROMANIAN?\b/, 'RO'], [/\bBULGARIAN?\b/, 'BG'], [/\bGREECE\b|\bGREEK\b/, 'GR'], [/\bCROATIAN?\b/, 'HR'], [/\bSLOVENIAN?\b/, 'SI'], [/\bSLOVAK(IA|IAN)?\b/, 'SK'],
  [/\bSERBIAN?\b/, 'RS'], [/\bMONTENEGRO\b/, 'ME'],
];
const EIC = [['10Y1001A1001A82H', 'DE-LU'], ['10YFR-RTE', 'FR'], ['10YNL', 'NL'], ['10YBE', 'BE'], ['10YES-REE', 'ES'], ['10YPT-REN', 'PT'], ['10YAT-APG', 'AT'], ['10YCH-SWISSGRID', 'CH'],
  ['10YCZ-CEPS', 'CZ'], ['10YPL-AREA', 'PL'], ['10YFI-1', 'FI'], ['10YDK-1', 'DK1'], ['10YDK-2', 'DK2'], ['10YNO-1', 'NO1'], ['10YNO-2', 'NO2'], ['10YNO-3', 'NO3'], ['10YNO-4', 'NO4'],
  ['10Y1001A1001A48H', 'NO5'], ['10Y1001A1001A44P', 'SE1'], ['10Y1001A1001A45N', 'SE2'], ['10Y1001A1001A46L', 'SE3'], ['10Y1001A1001A47J', 'SE4'], ['10YHU-MAVIR', 'HU'], ['10Y1001A1001A73I', 'IT-North']];

// Returns { zone, note? } for a European bidding zone, or null. Bare two-letter codes count only on their own, because
// they are also words or parts of node names elsewhere.
export function euZone(raw) {
  const plain = String(raw || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ø/gi, 'o').toUpperCase().trim();
  if (!plain) return null;
  const eic = EIC.find(([c]) => plain.includes(c));
  if (eic) return { zone: eic[1] };
  const q = plain.replace(/[_\-/|(),.:]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (/\bDE (AT )?LU\b/.test(q)) return { zone: 'DE-LU' };
  const numbered = q.match(/\b(NO|SE|DK) ?([1-5])\b/);
  if (numbered && ZONES[numbered[1] + numbered[2]]) return { zone: numbered[1] + numbered[2] };
  const code = q.replace(/\b(BZN|BIDDING|ZONE|EPEX|SPOT|NORD ?POOL|DAY AHEAD|DAYAHEAD|PRICE|ENTSO E|ENTSOE|SDAC|MARKET|AREA|EUROPE|EU)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (code === 'DE' || code === 'LU') return { zone: 'DE-LU' };
  if (code === 'IT') return several('IT-North', 'Italy');
  if (code === 'NO') return several('NO2', 'Norway');
  if (code === 'SE') return several('SE4', 'Sweden');
  if (code === 'DK') return several('DK1', 'Denmark');
  const direct = Object.keys(ZONES).find(z => z.toUpperCase().replace(/-/g, ' ') === code);
  if (direct) return { zone: direct };
  const hit = WORDS.find(([re]) => re.test(q));
  return hit ? (typeof hit[1] === 'string' ? { zone: hit[1] } : hit[1]) : null;
}

// The auction's delivery day runs midnight to midnight Central European time in every coupled zone.
const CET = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
export function cet(sec) {
  const p = Object.fromEntries(CET.formatToParts(new Date(sec * 1000)).map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
function cetToSec(day, time = '00:00') {
  const guess = Date.parse(`${day}T${time}:00Z`) / 1000;
  return [guess - 2 * HOUR, guess - HOUR].find(s => { const c = cet(s); return c.day === day && c.time === time; }) ?? guess - HOUR;
}

async function fetchDay(zone, day) {
  const back = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7, monday = new Date(Date.parse(`${day}T12:00:00Z`) - back * 24 * HOUR * 1000).toISOString().slice(0, 10);
  const id = SERIES[zone], url = `${API}/${id}/DE/${id}_DE_quarterhour_${cetToSec(monday)}000.json`;
  const pick = series => ({ url, rows: series.filter(x => cet(x.s).day === day) });
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < 10 * 60000) return pick(hit.body);
  let r, j;
  for (let i = 0; i < 2 && !j; i++) {
    try { r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(9000) }); if (r.ok) j = await r.json(); } catch { r = null; }
    if (r && r.status === 404) return { rows: [], url };
  }
  if (!j) throw new GridError(502, r ? `SMARD.de answered HTTP ${r.status}.` : 'SMARD.de could not be reached or sent a reply that could not be read. Try again shortly.');
  if (!Array.isArray(j.series) || !j.series.every(x => Array.isArray(x) && x.length === 2 && x[0] > 1e12)) throw new GridError(502, 'SMARD.de sent a reply in an unexpected layout.');
  const body = j.series.filter(x => typeof x[1] === 'number' && isFinite(x[1])).map(([ms, eur]) => ({ s: ms / 1000, eur })).sort((x, y) => x.s - y.s);
  if (body.length) cache.set(url, { at: Date.now(), body });
  return pick(body);
}
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;

export async function europe({ zone, note }, rawTime, toUsd) {
  if (!SERIES[zone]) throw new GridError(404, `${ZONES[zone]} (${zone}) is not covered: no open source for its day-ahead price was found. European zones answered here: ${Object.keys(SERIES).join(', ')}.`);
  const dayOnly = /^\d{4}-\d{2}-\d{2}$/.test(rawTime || '');
  let at;
  if (dayOnly) at = cetToSec(rawTime);
  else if (rawTime) {
    const t = Date.parse(/[zZ]|[+-]\d{2}:?\d{2}$/.test(rawTime) ? rawTime : rawTime + 'Z');
    if (isNaN(t)) throw new GridError(400, `interval_start "${rawTime}" is not a date and time. Use ISO 8601, for example 2026-12-03T14:00:00Z.`);
    at = Math.floor(t / 1000);
  } else at = Math.floor(Date.now() / 1000);
  const day = cet(at).day, { rows, url } = await fetchDay(zone, day);
  if (!rows.length) throw new GridError(404, `No day-ahead price is published for ${ZONES[zone]} (${zone}) on ${day}${at * 1000 > Date.now() + 12 * HOUR * 1000 ? '; the auction for the next day is published around 13:00 Central European time' : ''}.`);
  const gaps = rows.slice(1).map((x, i) => x.s - rows[i].s), step = Math.min(HOUR, ...gaps);
  const row = dayOnly ? null : rows.find(x => at >= x.s && at < x.s + step);
  if (!dayOnly && !row) throw new GridError(404, `No day-ahead price is published for ${ZONES[zone]} (${zone}) at ${iso(at * 1000)}.`);
  const avg = round(mean(rows.map(x => x.eur))), low = rows.reduce((a, b) => (b.eur < a.eur ? b : a)), high = rows.reduce((a, b) => (b.eur > a.eur ? b : a));
  const fx = await toUsd('EUR', new Date(cetToSec(day) * 1000)), usd = v => round(v * fx.rate, 2);
  const hourOf = s => rows.filter(x => Math.floor(x.s / HOUR) === Math.floor(s / HOUR)), hour = row ? round(mean(hourOf(row.s).map(x => x.eur))) : null;
  const eur = dayOnly ? avg : row.eur, start = dayOnly ? rows[0].s : row.s, end = dayOnly ? rows.at(-1).s + step : row.s + step;
  const place = `${ZONES[zone]} (${zone})`, c = cet(start), whole = !dayOnly && step < HOUR && hourOf(start).length > 1;
  const range = `Over the delivery day ${day} the average was ${avg} EUR/MWh, the lowest ${low.eur} at ${cet(low.s).time} and the highest ${high.eur} at ${cet(high.s).time} Central European time`;
  const first = dayOnly
    ? `The day-ahead electricity price in ${place} averaged ${avg} EUR/MWh (${usd(avg)} USD/MWh) on ${day}, with a low of ${low.eur} at ${cet(low.s).time} and a high of ${high.eur} at ${cet(high.s).time} Central European time.`
    : `The day-ahead electricity price in ${place} was ${eur} EUR/MWh (${usd(eur)} USD/MWh) for the ${step / 60} minutes starting ${iso(start * 1000)}, which is ${c.time} Central European time on ${c.day}.`
      + (whole ? ` The average for that whole hour was ${hour} EUR/MWh (${usd(hour)} USD/MWh).` : '') + ` ${range}.`;
  // A question about "14:00" in Europe usually means local time. The other reading is kept beside the answer.
  let local = null;
  if (row && rawTime) {
    const same = hourOf(cetToSec(day, iso(at * 1000).slice(11, 14) + '00'));
    if (same.length) local = `If ${iso(at * 1000).slice(11, 13)}:00 was meant as Central European time, that hour averaged ${round(mean(same.map(x => x.eur)))} EUR/MWh.`;
  }
  return {
    lmp_usd_per_mwh: usd(eur), node_or_zone: zone, market: dayOnly ? 'day-ahead auction, average of the delivery day' : `day-ahead auction, ${step / 60}-minute interval`,
    interval_start: iso(start * 1000), interval_end: iso(end * 1000), currency: 'USD', price_eur_per_mwh: eur, ...(hour !== null ? { hour_average_eur_per_mwh: hour } : {}),
    day_average_eur_per_mwh: avg, day_low_eur_per_mwh: low.eur, day_high_eur_per_mwh: high.eur, ...(local ? { local_time_reading: local } : {}),
    operator: 'Coupled European day-ahead auction, by way of SMARD.de (Bundesnetzagentur)', zone_name: ZONES[zone],
    usd_per_eur: Math.round(fx.rate * 1e6) / 1e6, fx_rate_date: fx.rate_date, fx_source_url: fx.source_url, source_url: url, attribution: 'Bundesnetzagentur | SMARD.de, CC BY 4.0 (creativecommons.org/licenses/by/4.0). USD conversion and averages are ours.',
    verdict: 'found', confidence: note ? 0.8 : 1, reason: `${first}${note ? ` ${note}` : ''} USD uses the ECB rate for ${fx.rate_date}.`, checked_at: iso(Date.now()),
  };
}
