import { inflateRawSync } from 'node:zlib';
import { answer as usAnswer, resolveLocation as usLocation } from './grid-price.js';
import { moreLocation, moreAnswer, marketOf, cleanTime } from '../lib/more-grids.js';
import { euZone, europe } from '../lib/europe.js';

// Australian electricity price miner for Telegraph: GRID_POWER_PRICE_GENERAL
// Answers the National Electricity Market (NEM) 5-minute spot price for one region, read from
// AEMO's own public dispatch files on NEMWeb. Never estimated.
//
// Sources (no API key):
//   Recent intervals (about the last 2 days), one zip per 5-minute interval:
//     https://nemweb.com.au/Reports/Current/DispatchIS_Reports/PUBLIC_DISPATCHIS_YYYYMMDDHHMM_<id>.zip
//   Older intervals (about the last 12 months), one zip per day holding that day's interval zips:
//     https://nemweb.com.au/Reports/Archive/DispatchIS_Reports/PUBLIC_DISPATCHIS_YYYYMMDD.zip
//   The price is the DISPATCH,PRICE row's RRP (regional reference price, AUD/MWh) for the pricing run
//   (INTERVENTION = 0). PRICE_STATUS tells whether AEMO has made the price FIRM.
//   AUD -> USD uses the European Central Bank's euro reference rates (cross rate USD/EUR over AUD/EUR)
//   for the interval's date or the last published day before it.
//
// Time: NEM time is Australian Eastern Standard Time, UTC+10 all year (no daylight saving).
// AEMO stamps each interval at its END (SETTLEMENTDATE), so the interval starts 5 minutes earlier.
//
// Attribution: data from the Australian Energy Market Operator (AEMO), used under AEMO's Copyright
// Permissions (https://www.aemo.com.au/privacy-and-legal-notices/copyright-permissions).

const NEMWEB = 'https://nemweb.com.au';
const CURRENT_DIR = `${NEMWEB}/Reports/Current/DispatchIS_Reports/`;
const ARCHIVE_DIR = `${NEMWEB}/Reports/Archive/DispatchIS_Reports/`;
// ECB euro foreign exchange reference rates, full history in one zipped CSV (Date,USD,...,AUD,...), updated each working day
const ECB_HIST = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.zip';
const UA = { 'user-agent': 'telegraph-provider/1.0 (+https://github.com/investor567768)' };
const ATTRIBUTION = 'Source: Australian Energy Market Operator (AEMO), NEMWeb public dispatch data.';

// NEM regions: official id -> words a buyer might use
const REGIONS = {
  NSW1: ['NSW', 'NEW SOUTH WALES', 'SYDNEY', 'NSW1'],
  QLD1: ['QLD', 'QUEENSLAND', 'BRISBANE', 'QLD1'],
  VIC1: ['VIC', 'VICTORIA', 'MELBOURNE', 'VIC1'],
  SA1: ['SA', 'SOUTH AUSTRALIA', 'ADELAIDE', 'SA1'],
  TAS1: ['TAS', 'TASMANIA', 'HOBART', 'TAS1'],
};
const REGION_NAMES = { NSW1: 'New South Wales', QLD1: 'Queensland', VIC1: 'Victoria', SA1: 'South Australia', TAS1: 'Tasmania' };
const NEM_OFFSET_MIN = 600; // UTC+10

class AnswerError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const norm = s => String(s || '').toUpperCase().replace(/[_\-]/g, ' ').replace(/\s+/g, ' ').trim();
const iso = d => d.toISOString().replace('.000Z', 'Z');

function resolveRegion(raw) {
  const q = norm(raw);
  if (!q) throw new AnswerError(400, 'node_or_zone is required, for example "NSW1", "Victoria" or "AEMO Queensland".');
  // Western Australia (WEM) and the Northern Territory are not part of the NEM
  if (/\b(WA|WESTERN AUSTRALIA|PERTH|WEM|SWIS)\b/.test(q))
    throw new AnswerError(404, `"${raw}" is in Western Australia, which runs its own market (WEM), not the NEM. This miner answers NEM regions only: NSW1, QLD1, VIC1, SA1, TAS1.`);
  if (/\b(NT|NORTHERN TERRITORY|DARWIN)\b/.test(q))
    throw new AnswerError(404, `"${raw}" is in the Northern Territory, which is not part of the NEM. This miner answers NSW1, QLD1, VIC1, SA1 and TAS1.`);
  const stripped = q.replace(/\b(AEMO|NEM|AUSTRALIA|AUSTRALIAN|REGION|SPOT|PRICE|RRP|LMP|REAL TIME|ELECTRICITY|GRID)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const has = (text, w) => text === w || new RegExp(`(^|\\s)${w}(\\s|$)`).test(text);
  // full state names first, on the whole question ("South Australia" must not lose "Australia")
  for (const [id, words] of Object.entries(REGIONS)) if (words.some(w => w.includes(' ') && has(q, w))) return id;
  for (const [id, words] of Object.entries(REGIONS)) if (words.some(w => has(stripped, w))) return id;
  throw new AnswerError(404, `Could not match "${raw}" to a NEM region. Use NSW1 (New South Wales), QLD1 (Queensland), VIC1 (Victoria), SA1 (South Australia) or TAS1 (Tasmania).`);
}

// --- time -----------------------------------------------------------------------------------------
const toNem = d => new Date(d.getTime() + NEM_OFFSET_MIN * 60000); // read with getUTC* to get NEM wall time
const pad = n => String(n).padStart(2, '0');
const nemKey = (d, withTime) => { const n = toNem(d); const day = `${n.getUTCFullYear()}${pad(n.getUTCMonth() + 1)}${pad(n.getUTCDate())}`; return withTime ? day + pad(n.getUTCHours()) + pad(n.getUTCMinutes()) : day; };
function parseNemStamp(s) { // "2026/12/22 21:30:00" in NEM time
  const m = String(s).match(/(\d{4})\/(\d{2})\/(\d{2}) (\d{2}):(\d{2})/);
  if (!m) throw new AnswerError(502, 'AEMO time stamp not recognised: ' + s);
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - NEM_OFFSET_MIN * 60000);
}
function parseRequestedTime(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  const t = new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(s) ? s : s + 'Z');
  if (isNaN(t)) throw new AnswerError(400, `interval_start "${raw}" is not a date and time. Use ISO 8601, for example 2026-12-22T11:25:00Z.`);
  return t;
}
// The 5-minute interval containing t, as its END time (that is how AEMO names files and rows)
const intervalEnd = t => new Date(Math.floor(t.getTime() / 300000) * 300000 + 300000);

// --- fetching with a short cache ----------------------------------------------------------------
const cache = new Map();
async function get(url, ttlMs, binary) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttlMs) return hit.body;
  let r;
  try { r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15000) }); }
  catch (e) { throw new AnswerError(502, 'AEMO could not be reached. Try again shortly.'); }
  if (r.status === 404) return null;
  if (!r.ok) throw new AnswerError(502, `AEMO answered HTTP ${r.status}.`);
  const body = binary ? Buffer.from(await r.arrayBuffer()) : await r.text();
  cache.set(url, { at: Date.now(), body });
  return body;
}

// --- zip --------------------------------------------------------------------------------------------
function zipEntries(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new AnswerError(502, 'AEMO returned something that is not a zip file.');
  const count = buf.readUInt16LE(eocd + 10);
  let cd = buf.readUInt32LE(eocd + 16);
  const out = [];
  for (let k = 0; k < count; k++) {
    if (buf.readUInt32LE(cd) !== 0x02014b50) throw new AnswerError(502, 'The zip file is damaged.');
    const method = buf.readUInt16LE(cd + 10), size = buf.readUInt32LE(cd + 20);
    const nameLen = buf.readUInt16LE(cd + 28), extra = buf.readUInt16LE(cd + 30), comment = buf.readUInt16LE(cd + 32);
    const local = buf.readUInt32LE(cd + 42);
    const name = buf.slice(cd + 46, cd + 46 + nameLen).toString('utf8');
    out.push({ name, read: () => {
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const data = buf.slice(start, start + size);
      return method === 0 ? data : inflateRawSync(data);
    } });
    cd += 46 + nameLen + extra + comment;
  }
  return out;
}

// --- reading a dispatch file ---------------------------------------------------------------------
function parseCsvLine(line) {
  const cells = []; let cur = '', q = false;
  for (const ch of line) { if (ch === '"') q = !q; else if (ch === ',' && !q) { cells.push(cur); cur = ''; } else cur += ch; }
  cells.push(cur); return cells;
}
function priceRows(text) {
  let head = null; const rows = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('I,DISPATCH,PRICE,')) head = parseCsvLine(line);
    else if (head && line.startsWith('D,DISPATCH,PRICE,')) {
      const c = parseCsvLine(line); const o = {};
      head.forEach((h, i) => { o[h.trim()] = c[i]; }); rows.push(o);
    }
  }
  if (!head) throw new AnswerError(502, 'AEMO dispatch file layout changed; the price table was not found.');
  return rows;
}

// Find the dispatch file for one interval: the current folder first, then that day's archive zip.
async function dispatchFile(endUtc, latest) {
  const listing = await get(CURRENT_DIR, 60000);
  const names = listing ? [...new Set([...listing.matchAll(/PUBLIC_DISPATCHIS_(\d{12})_\d+\.zip/g)].map(m => m[0]))].sort() : [];
  if (latest) {
    if (!names.length) throw new AnswerError(502, 'AEMO published no current dispatch files.');
    const name = names[names.length - 1];
    return { text: await openSingle(CURRENT_DIR + name), url: CURRENT_DIR + name };
  }
  const key = nemKey(endUtc, true);
  const cur = names.find(n => n.includes(`_${key}_`));
  if (cur) return { text: await openSingle(CURRENT_DIR + cur), url: CURRENT_DIR + cur };
  // Archive: try the NEM calendar day of the interval end, then the day before (AEMO's market day starts at 04:00)
  for (const back of [0, 1]) {
    const day = nemKey(new Date(endUtc.getTime() - back * 86400000), false);
    const url = `${ARCHIVE_DIR}PUBLIC_DISPATCHIS_${day}.zip`;
    const outer = await get(url, 24 * 3600000, true);
    if (!outer) continue;
    const inner = zipEntries(outer).find(e => e.name.includes(`_${key}_`));
    if (inner) {
      const csv = zipEntries(inner.read())[0];
      return { text: csv.read().toString('utf8'), url: `${url} (${inner.name} inside)` };
    }
  }
  return null;
}
async function openSingle(url) {
  const buf = await get(url, 10 * 60000, true);
  if (!buf) throw new AnswerError(502, 'AEMO removed that dispatch file while it was being read. Try again.');
  return zipEntries(buf)[0].read().toString('utf8');
}

// --- AUD -> USD (European Central Bank reference rates) -------------------------------------------
async function toUsd(cur, dateUtc) {
  const end = dateUtc.toISOString().slice(0, 10);
  let rates = cache.get('ecb#' + cur);
  if (!rates || Date.now() - rates.at > 6 * 3600000) {
    const zip = await get(ECB_HIST, 6 * 3600000, true);
    if (!zip) throw new AnswerError(502, 'The European Central Bank rate file could not be found.');
    const lines = zipEntries(zip)[0].read().toString('utf8').trim().split(/\r?\n/);
    const head = parseCsvLine(lines[0]).map(h => h.trim());
    const iU = head.indexOf('USD'), iC = cur === 'EUR' ? 0 : head.indexOf(cur);
    if (iU < 0 || iC < 0) throw new AnswerError(502, 'European Central Bank rate file layout changed.');
    const rows = lines.slice(1).map(l => parseCsvLine(l)).map(c => ({ day: c[0].trim(), usd: +c[iU], other: cur === 'EUR' ? 1 : +c[iC] }))
      .filter(r => r.usd > 0 && r.other > 0).sort((x, y) => (x.day < y.day ? -1 : 1));
    rates = { at: Date.now(), body: rows }; cache.set('ecb#' + cur, rates);
  }
  const r = rates.body.filter(x => x.day <= end).pop();
  if (!r) throw new AnswerError(502, `No European Central Bank ${cur} and USD rates were found for that date.`);
  return { rate: r.usd / r.other, rate_date: r.day, source_url: ECB_HIST,
    method: `ECB reference rates on ${r.day}: USD per EUR ${r.usd} divided by ${cur} per EUR ${r.other}` };
}
async function audToUsd(dateUtc) {
  const { rate, ...rest } = await toUsd('AUD', dateUtc);
  return { usd_per_aud: rate, ...rest };
}

// The Intent is about power grids anywhere, so a question that names a US grid is answered from that operator's own
// file, with the same code as our US miner (#6129), and the answer says so. Everything else is AEMO.
// Returns true for a US question. Throws AEMO's or the US side's own refusal when neither covers it.
const NAMES_US = /\b(CAISO|CAL ISO|CALIFORNIA|NYISO|NEW YORK|MISO|ERCOT|TEXAS|PJM|ISO ?NE|NEW ENGLAND|SPP)\b/;
function isUsQuestion(raw) {
  if (NAMES_US.test(norm(raw))) return true;
  try { resolveRegion(raw); return false; }
  catch (e) {
    if (!/^Could not match/.test(e.message)) throw e;
    try { usLocation(raw); return true; }
    catch (u) { throw /^Could not match/.test(u.message) ? new AnswerError(404, `${e.message} Other grids answered here: CAISO (California), NYISO (New York), MISO (US Midwest), ERCOT (Texas), Great Britain and the European day-ahead zones.`) : new AnswerError(u.status || 404, u.message); }
  }
}
async function fromUsGrid(params) {
  try {
    const a = await usAnswer({ ...params, node_or_zone: params.node_or_zone || params.query });
    return { ...a, answered_with: `${a.operator || 'US grid operator'} public price file, using the same code as our US grid miner (Telegraph #6129).` };
  } catch (e) { throw e.status ? new AnswerError(e.status, e.message) : e; }
}

// Works out which grid the question is about, then answers from that operator's own data.
async function answer(input) {
  const place = [input.node_or_zone, input.region, input.zone, input.node, input.location, input.query].find(v => v && String(v).trim());
  const params = { ...input, node_or_zone: place, interval_start: cleanTime(input.interval_start) };
  const loc = moreLocation(place), market = marketOf(input, place);
  const eu = loc || NAMES_US.test(norm(place)) ? null : euZone(place);
  try {
    if (eu) return await europe(eu, params.interval_start, toUsd);
    let a;
    if (loc && ['ELEXON', 'ERCOT'].includes(loc.operator)) a = await moreAnswer(loc, parseRequestedTime(params.interval_start), market, toUsd);
    else {
      if (loc) params.node_or_zone = loc.name;
      if (market) params.market = market;
      if (loc && loc.operator === 'AEMO' ? false : isUsQuestion(params.node_or_zone)) {
        const us = usLocation(params.node_or_zone);
        a = us.operator === 'CAISO' && market === 'real_time' || us.operator === 'MISO' && market === 'day_ahead'
          ? await moreAnswer(us, parseRequestedTime(params.interval_start), market, toUsd) : await fromUsGrid(params);
        if (us.defaulted && !/No CAISO location/.test(a.reason)) a.reason += ' No CAISO location was named, so the NP15 trading hub (TH_NP15_GEN-APND) was used.';
      } else a = await aemoAnswer(params);
    }
    return loc && loc.note ? { ...a, confidence: Math.min(a.confidence, 0.8), reason: `${a.reason} ${loc.note}` } : a;
  } catch (e) { 
    // the US code and the new grids have their own error classes; give every one of them this handler's status
    if (e.status) throw new AnswerError(e.status, e.message.replace('This miner answers CAISO, NYISO and MISO.', 'This miner answers Australia (NEM), CAISO, NYISO, MISO, ERCOT, Great Britain and the European day-ahead zones.'));
    throw e;
  }
}

async function aemoAnswer(params) {
  const region = resolveRegion(params.node_or_zone);
  if (params.market && /DAY/i.test(params.market))
    throw new AnswerError(404, 'The NEM has no day-ahead market. Every price here is the 5-minute real-time dispatch price.');
  const when = parseRequestedTime(params.interval_start);
  if (when && when.getTime() > Date.now() + 300000) throw new AnswerError(404, 'That interval is in the future; AEMO has not set its price yet.');
  const file = await dispatchFile(when ? intervalEnd(when) : null, !when);
  if (!file) throw new AnswerError(404, `AEMO has no dispatch file for the interval containing ${iso(when)}. NEMWeb keeps 5-minute files for about the last 12 months.`);
  const rows = priceRows(file.text).filter(r => r.REGIONID === region);
  const row = rows.find(r => r.INTERVENTION === '0') || rows[0];
  if (!row) throw new AnswerError(404, `AEMO's file has no price for ${region}.`);
  const aud = +row.RRP;
  if (!isFinite(aud)) throw new AnswerError(502, 'AEMO returned a price that is not a number.');
  const end = parseNemStamp(row.SETTLEMENTDATE), start = new Date(end.getTime() - 300000);
  const fx = await audToUsd(end);
  const usd = Math.round(aud * fx.usd_per_aud * 10000) / 10000;
  const status = String(row.PRICE_STATUS || '').trim();
  const firm = status === 'FIRM';
  return {
    lmp_usd_per_mwh: usd,
    node_or_zone: region,
    market: 'AEMO NEM real-time 5-minute dispatch price (regional reference price)',
    interval_start: iso(start),
    interval_end: iso(end),
    currency: 'USD',
    price_aud_per_mwh: aud,
    usd_per_aud: Math.round(fx.usd_per_aud * 1e6) / 1e6,
    fx_rate_date: fx.rate_date,
    fx_method: fx.method,
    fx_source_url: fx.source_url,
    operator: 'AEMO',
    region_name: REGION_NAMES[region],
    price_status: status || null,
    intervention: row.INTERVENTION === '1',
    operator_time_stamp: `${row.SETTLEMENTDATE} NEM time (UTC+10, interval ending)`,
    source_url: file.url,
    attribution: ATTRIBUTION,
    verdict: 'found',
    confidence: firm ? 1 : 0.9,
    reason: `AEMO published ${aud} AUD/MWh for ${region} (${REGION_NAMES[region]}) for the 5-minute interval ending ${row.SETTLEMENTDATE} NEM time, `
      + `which is ${usd} USD/MWh at the ECB rate for ${fx.rate_date}.`
      + (firm ? '' : ` AEMO marks this price "${status || 'not firm'}", so it may still change.`),
    checked_at: iso(new Date()),
  };
}

// The short answer Telegraph reads (/api/power-price): one plain sentence first, then the scored fields.
// The full answer, with price components, exchange rates and licences, stays at /api/aemo-price.
function brief(a, params = {}) {
  const local = a.price_eur_per_mwh ?? a.price_aud_per_mwh ?? a.price_gbp_per_mwh;
  return {
    answer: a.reason, lmp_usd_per_mwh: a.lmp_usd_per_mwh, node_or_zone: a.node_or_zone, market: a.market, interval_start: a.interval_start, currency: 'USD',
    ...(local !== undefined ? { original_price: `${local} ${a.price_eur_per_mwh !== undefined ? 'EUR' : a.price_aud_per_mwh !== undefined ? 'AUD' : 'GBP'}/MWh` } : {}),
    ...(a.local_time_reading ? { local_time_reading: a.local_time_reading } : {}),
    interval_end: a.interval_end, operator: a.operator, verdict: a.verdict, confidence: a.confidence, source_url: a.source_url, checked_at: a.checked_at,
    full_answer: `https://telegraph-provider.vercel.app/api/aemo-price?${new URLSearchParams(Object.entries(params).filter(([k]) => ['node_or_zone', 'interval_start', 'market', 'region', 'query'].includes(k)))}`,
  };
}

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const params = Object.fromEntries(url.searchParams.entries());
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('access-control-allow-origin', '*');
  try {
    res.statusCode = 200;
    const out = await answer(params);
    res.end(JSON.stringify(/power-price/.test(url.pathname) || params.view === 'brief' ? brief(out, params) : out));
  } catch (e) {
    const status = e instanceof AnswerError ? e.status : 500;
    res.statusCode = status;
    res.end(JSON.stringify({ verdict: 'not_found', confidence: 0, error: e.message, reason: e.message, checked_at: iso(new Date()) }));
  }
}

export { answer, brief, toUsd, isUsQuestion, resolveRegion, parseNemStamp, intervalEnd, priceRows, zipEntries, audToUsd, AnswerError, cache, get, parseCsvLine, nemKey, toNem, REGION_NAMES };
