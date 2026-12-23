import AES from '../lib/aes-electricity-2024-25.js';
import {
  resolveRegion, zipEntries, audToUsd, AnswerError, cache, get, parseCsvLine, nemKey, toNem, REGION_NAMES, priceRows,
} from './aemo-price.js';

// Australian grid disruption exposure: GRID_POWER_PRICE_GENERAL (window average) plus who is exposed.
//
// Question it answers: "In this NEM region, during this window, how far did the electricity price move
// from normal, which industries in that state are most exposed, and what would the price move cost
// each of them at spot prices?"
//
// Evidence:
//   Prices: AEMO's own published 5-minute regional prices (NEMWeb). Settled days come from the daily
//     PUBLIC_PRICES files (Current: about 60 days; Archive: monthly files before that). Intervals that
//     are not yet in a daily file (the current market day) come from the 5-minute DispatchIS files.
//   Normal price: the same 5-minute times of day over the baseline days before the window, so a
//     normal evening peak is not mistaken for a disruption.
//   Who uses the electricity: Australian Energy Statistics 2026, Table F (DCCEEW), electricity
//     consumption by state and industry, 2024-25 (lib/aes-electricity-2024-25.js).
//
// What it does NOT claim: what any business actually paid (most buy on fixed contracts or hedges),
// whether supply was interrupted (a price move is not a blackout), or anything about a named company.
// Those are listed under "unknowns" in every answer.

const NEMWEB = 'https://nemweb.com.au';
const DAILY_DIR = `${NEMWEB}/Reports/Current/Public_Prices/`;
const MONTHLY_DIR = `${NEMWEB}/Reports/Archive/Public_Prices/`;
const DISPATCH_DIR = `${NEMWEB}/Reports/Current/DispatchIS_Reports/`;
const STATE_OF = { NSW1: 'NSW', QLD1: 'QLD', VIC1: 'VIC', SA1: 'SA', TAS1: 'TAS' };
const MWH_PER_PJ = 1e9 / 3600; // 1 PJ = 277,777.78 MWh
const HOURS_PER_YEAR = 8760;
const STEP = 300000; // 5 minutes
const iso = d => d.toISOString().replace('.000Z', 'Z');
const r2 = x => Math.round(x * 100) / 100;

// AEMO's market day runs from the interval ending 04:05 to the interval ending 04:00 the next day (NEM time).
const tradingDay = endUtc => nemKey(new Date(endUtc.getTime() - (4 * 60 + 1) * 60000), false);
const nemStamp = endUtc => { const n = toNem(endUtc), p = v => String(v).padStart(2, '0');
  return `${n.getUTCFullYear()}/${p(n.getUTCMonth() + 1)}/${p(n.getUTCDate())} ${p(n.getUTCHours())}:${p(n.getUTCMinutes())}:00`; };
const minuteOfDay = endUtc => { const n = toNem(endUtc); return n.getUTCHours() * 60 + n.getUTCMinutes(); };

// Read the DREGION table of a daily prices file: Map "YYYY/MM/DD HH:MM:SS" -> { rrp, demand } for one region.
function dregion(text, region) {
  const heads = {}; const out = new Map();
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('I,DREGION,')) { const c = parseCsvLine(line); heads[c[3]] = c; }
    else if (line.startsWith('D,DREGION,')) {
      const c = parseCsvLine(line); const h = heads[c[3]]; if (!h) continue;
      const o = {}; h.forEach((k, i) => { o[k] = c[i]; });
      if (o.REGIONID !== region || o.INTERVENTION !== '0') continue;
      out.set(o.SETTLEMENTDATE, { rrp: +o.RRP, demand: o.TOTALDEMAND === '' ? null : +o.TOTALDEMAND });
    }
  }
  if (!Object.keys(heads).length) throw new AnswerError(502, 'AEMO daily price file layout changed; the DREGION table was not found.');
  return out;
}

async function dailyListing() {
  const html = await get(DAILY_DIR, 30 * 60000);
  const map = {};
  for (const m of (html || '').matchAll(/PUBLIC_PRICES_(\d{8})0000_\d+\.zip/g)) map[m[1]] = m[0];
  return map;
}

const onTheWay = new Map(); // month files being downloaded right now
// All settled prices for one trading day and region, from the daily file or that month's archive.
async function dayPrices(day, region, listing) {
  const name = listing[day];
  if (name) {
    const buf = await get(DAILY_DIR + name, 24 * 3600000, true);
    if (buf) return { rows: dregion(zipEntries(buf)[0].read().toString('utf8'), region), url: DAILY_DIR + name };
  }
  const monthUrl = `${MONTHLY_DIR}PUBLIC_PRICES_${day.slice(0, 6)}01.zip`;
  // days of one month are asked for side by side: download that (8 MB) month file once and share it
  if (!onTheWay.has(monthUrl)) onTheWay.set(monthUrl, get(monthUrl, 24 * 3600000, true).finally(() => onTheWay.delete(monthUrl)));
  const outer = await onTheWay.get(monthUrl);
  if (!outer) return null;
  const inner = zipEntries(outer).find(e => e.name.includes(`PUBLIC_PRICES_${day}`));
  if (!inner) return null;
  const csv = zipEntries(inner.read())[0].read().toString('utf8');
  return { rows: dregion(csv, region), url: `${monthUrl} (${inner.name} inside)` };
}

// Intervals of the current market day that have no daily file yet: one 5-minute dispatch file each.
// One slow or missing AEMO file must not sink the whole answer: try twice, then carry on without it.
// What is missing shows up in coverage_pct, baseline_intervals and downloads_failed.
async function twice(fn, urls, failed) {
  let why = '';
  for (let k = 0; k < 2; k++) {
    try { return await fn(); }
    catch (e) {
      if (!(e instanceof AnswerError) || e.status !== 502) throw e;
      why = e.message; urls.forEach(u => cache.delete(u));
      if (!k) await new Promise(go => setTimeout(go, RETRY_MS));
    }
  }
  failed.push({ url: urls[0], why }); return null;
}
const RETRY_MS = 500;
const AT_ONCE = 8; // AEMO is asked for at most this many files at a time

async function eachOf(items, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, items.length) }, async () => { while (i < items.length) await fn(items[i++]); }));
}

// End of the newest 5-minute interval AEMO has published (dispatch files are named by interval end, NEM time).
async function latestEnd() {
  const html = await get(DISPATCH_DIR, 60000);
  const keys = [...(html || '').matchAll(/PUBLIC_DISPATCHIS_(\d{12})_\d+\.zip/g)].map(m => m[1]).sort();
  const k = keys[keys.length - 1];
  if (!k) throw new AnswerError(502, 'AEMO published no current dispatch files. Try again shortly, or give interval_start.');
  return new Date(Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8), +k.slice(8, 10), +k.slice(10, 12)) - 10 * 3600000);
}

async function dispatchPrices(ends, region, failed) {
  if (!ends.length) return new Map();
  const html = await get(DISPATCH_DIR, 60000);
  const byKey = {};
  for (const m of (html || '').matchAll(/PUBLIC_DISPATCHIS_(\d{12})_\d+\.zip/g)) byKey[m[1]] = m[0];
  const out = new Map();
  await eachOf(ends, async end => {
      const name = byKey[nemKey(end, true)]; if (!name) return;
      const all = await twice(async () => {
        const buf = await get(DISPATCH_DIR + name, 3600000, true);
        return buf ? priceRows(zipEntries(buf)[0].read().toString('utf8')) : null;
      }, [DISPATCH_DIR + name], failed);
      if (!all) return;
      const rows = all.filter(r => r.REGIONID === region);
      const row = rows.find(r => r.INTERVENTION === '0') || rows[0];
      if (row && isFinite(+row.RRP)) out.set(nemStamp(end), { rrp: +row.RRP, demand: null, status: row.PRICE_STATUS });
  });
  return out;
}

// Prices for the 5-minute interval ENDs in [firstEnd, lastEnd] that `needed` picks (the window, and its times of day before it).
async function pricesFor(region, firstEnd, lastEnd, needed) {
  const listing = await dailyListing();
  const ends = []; for (let t = firstEnd.getTime(); t <= lastEnd.getTime(); t += STEP) { const e = new Date(t); if (needed(e)) ends.push(e); }
  const days = [...new Set(ends.map(tradingDay))];
  const got = new Map(); const sources = []; const missingDays = []; const failed = [];
  const newestDay = Object.keys(listing).sort().pop() || '';
  await eachOf(days, async day => {
    // the running market day has no daily file yet, so do not go looking for it in the monthly archive
    const d = newestDay && day > newestDay ? null
      : await twice(() => dayPrices(day, region, listing), listing[day] ? [DAILY_DIR + listing[day]] : [`${MONTHLY_DIR}PUBLIC_PRICES_${day.slice(0, 6)}01.zip`], failed);
    if (d) { for (const [k, v] of d.rows) got.set(k, v); sources.push(d.url); } else missingDays.push(day);
  });
  const todo = ends.filter(e => !got.has(nemStamp(e)) && missingDays.includes(tradingDay(e)));
  const live = await dispatchPrices(todo, region, failed);
  for (const [k, v] of live) got.set(k, v);
  if (live.size) sources.push(`${DISPATCH_DIR} (${live.size} five-minute files)`);
  return { ends, got, sources, failed };
}

function parseStart(raw) {
  const s = String(raw).trim(); const t = new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(s) ? s : s + 'Z');
  if (isNaN(t)) throw new AnswerError(400, `interval_start "${raw}" is not a date and time. Use ISO 8601 in UTC.`);
  return new Date(Math.floor(t.getTime() / STEP) * STEP);
}

async function answer(params) {
  const region = resolveRegion(params.node_or_zone || params.region);
  const state = STATE_OF[region];
  const asked = String(params.interval_start || params.window_start || '').trim();
  const latest = !asked || /^latest$/i.test(asked);
  const hours = params.window_hours == null || params.window_hours === '' ? (latest ? 3 : 1) : +params.window_hours;
  if (!(hours >= 0.25 && hours <= 168)) throw new AnswerError(400, 'window_hours must be between 0.25 and 168 (7 days).');
  const baseDays = params.baseline_days == null || params.baseline_days === '' ? 14 : Math.round(+params.baseline_days);
  if (!(baseDays >= 7 && baseDays <= 56)) throw new AnswerError(400, 'baseline_days must be between 7 and 56.');
  const start = latest ? new Date(Math.round(((await latestEnd()).getTime() - hours * 3600000) / STEP) * STEP) : parseStart(asked);
  const end = new Date(start.getTime() + hours * 3600000);
  if (end.getTime() > Date.now() + STEP) throw new AnswerError(404, 'The window ends in the future; AEMO has not set those prices yet.');

  // Window intervals end at start+5min ... end; baseline covers the baseline days before the window.
  const firstEnd = new Date(start.getTime() + STEP);
  const baseFirstEnd = new Date(start.getTime() - baseDays * 86400000 + STEP);
  const mods = new Set(); for (let t = firstEnd.getTime(); t <= end.getTime(); t += STEP) mods.add(minuteOfDay(new Date(t)));
  const { ends, got, sources, failed } = await pricesFor(region, baseFirstEnd, end, e => mods.has(minuteOfDay(e)));
  const win = ends.filter(e => e >= firstEnd);
  const winVals = win.map(e => got.get(nemStamp(e))).filter(Boolean);
  const slow = `AEMO did not deliver enough of its price files just now. Try again shortly. (${failed.length} files failed; last one: ${(failed[failed.length - 1] || {}).why})`;
  if (!winVals.length && failed.length) throw new AnswerError(502, slow);
  if (!winVals.length) throw new AnswerError(404, `AEMO has no published prices for ${region} in that window. NEMWeb keeps 5-minute prices for roughly the last 13 months.`);
  const coverage = winVals.length / win.length;
  const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
  const winMean = mean(winVals.map(v => v.rrp));
  const winMax = Math.max(...winVals.map(v => v.rrp));
  const demands = winVals.map(v => v.demand).filter(v => v != null);

  // Normal price: the same times of day on the baseline days.
  const baseVals = ends.filter(e => e < firstEnd && mods.has(minuteOfDay(e))).map(e => got.get(nemStamp(e))).filter(Boolean).map(v => v.rrp);
  if (baseVals.length < 20 && failed.length) throw new AnswerError(502, slow);
  if (baseVals.length < 20) throw new AnswerError(404, 'Not enough published prices before the window to say what normal looks like.');
  const baseMean = mean(baseVals);
  const premium = winMean - baseMean;
  const coveredHours = winVals.length * 5 / 60;

  // Who uses the electricity in that state, and what the price move means for them at spot prices.
  const st = AES.states[state];
  const rows = st.divisions.map(d => {
    if (d.electricity_pj == null) return { sector: d.name, anzsic: d.code, electricity_pj_2024_25: null, share_of_state_pct: null,
      window_use_mwh: null, spot_cost_change_aud: null, note: `Not published for ${state} (source shows "${d.source_value}").` };
    const mwhPerHour = d.electricity_pj * MWH_PER_PJ / HOURS_PER_YEAR;
    const use = mwhPerHour * coveredHours;
    return { sector: d.name, anzsic: d.code, electricity_pj_2024_25: d.electricity_pj,
      share_of_state_pct: r2(100 * d.electricity_pj / st.total_electricity_pj),
      window_use_mwh: Math.round(use), spot_cost_change_aud: Math.round(use * premium) };
  }).sort((a, b) => (b.electricity_pj_2024_25 ?? -1) - (a.electricity_pj_2024_25 ?? -1));
  const detail = st.subdivisions.filter(s => s.electricity_pj != null && s.electricity_pj >= 0.5 && !/^26\b/.test(s.source_row || ''))
    .sort((a, b) => b.electricity_pj - a.electricity_pj).slice(0, 8)
    .map(s => ({ sector: s.name, electricity_pj_2024_25: s.electricity_pj, share_of_state_pct: r2(100 * s.electricity_pj / st.total_electricity_pj),
      spot_cost_change_aud: Math.round(s.electricity_pj * MWH_PER_PJ / HOURS_PER_YEAR * coveredHours * premium) }));
  const totalCost = Math.round(st.total_electricity_pj * MWH_PER_PJ / HOURS_PER_YEAR * coveredHours * premium);

  const fx = await audToUsd(start);
  const usd = x => Math.round(x * fx.usd_per_aud * 100) / 100;
  const top = rows.filter(r => r.anzsic !== 'D' && r.spot_cost_change_aud != null).slice(0, 3);
  const dir = premium >= 0 ? 'above' : 'below';
  const fmt = n => Math.abs(n).toLocaleString('en-AU');
  const reason = `In ${REGION_NAMES[region]} (${region}) the AEMO price averaged ${winMean < 0 ? '-' : ''}A$${Math.abs(r2(winMean))}/MWh over the ${r2(coveredHours)} h from ${iso(start)}, `
    + `A$${fmt(r2(premium))}/MWh ${dir} the normal A$${r2(baseMean)}/MWh at the same times of day over the previous ${baseDays} days (peak A$${r2(winMax)}). `
    + `At spot prices that ${premium >= 0 ? 'adds' : 'saves'} about A$${fmt(totalCost)} across all electricity used in ${state}; the largest users are `
    + top.map(t => `${t.sector.split(' (')[0].toLowerCase()} (${t.share_of_state_pct}%, A$${fmt(t.spot_cost_change_aud)})`).join(', ')
    + '. This is the value of the price move at spot prices, not what any business actually paid.';

  // Graph form for Cascade desks (shape agreed with Anthony, Countersign): the region, and the industries its price reaches.
  // The industry figures are a calculation, not a measurement, so they carry his scenario_projection class.
  const src = 'Chrysolite494 / AEMO Grid Exposure (/api/aemo-exposure)';
  const gridId = `grid:${region}`, secId = x => `industry:${state}:${x.anzsic}`;
  const costed = rows.filter(x => x.spot_cost_change_aud != null);
  const map = {
    nodes: [
      { id: gridId, type: 'grid', name: `AEMO NEM ${region} (${state})`, evidence_class: 'live_telemetry', source: src,
        metadata: { region, state, window_start_utc: iso(start), window_hours: hours, window_average_aud_mwh: r2(winMean), window_peak_aud_mwh: r2(winMax),
          normal_aud_mwh: r2(baseMean), change_vs_normal_pct: baseMean ? r2(100 * premium / Math.abs(baseMean)) : null,
          total_spot_cost_change_aud: totalCost, supply_lost: null, outage_hours: null } },
      ...costed.map(x => ({ id: secId(x), type: 'industry', name: `${x.sector.split(' (')[0]} (${state})`, evidence_class: 'scenario_projection', source: src,
        metadata: { state, anzsic: x.anzsic, share_of_state_pct: x.share_of_state_pct, spot_cost_change_aud: x.spot_cost_change_aud } })),
    ],
    links: costed.map(x => ({ from: gridId, to: secId(x), relation: `uses ${x.share_of_state_pct}% of ${state} electricity; price ${premium >= 0 ? 'rise adds' : 'fall saves'} about A$${fmt(x.spot_cost_change_aud)} at spot prices, not a bill and not a blackout`,
      order: 1, evidence_class: 'scenario_projection', source: src })),
    note: 'No links to named companies: the data is by industry and state, so it cannot show that a given company was affected.',
  };

  return {
    lmp_usd_per_mwh: usd(winMean),
    node_or_zone: region,
    region: region,
    start_utc: iso(start),
    supply_lost: null,
    outage_hours: null,
    outage_note: 'This answer measures prices only, so it cannot say whether power was cut: supply_lost and outage_hours stay null (unknown, not "the power stayed on"). A price spike is not a blackout; do not use window.hours as an outage length. For whether AEMO reported lost supply, ask /api/aemo-events with the same region and window.',
    market: `AEMO NEM real-time 5-minute regional price, average over the window`,
    interval_start: iso(start),
    currency: 'USD',
    window: { mode: latest ? 'latest' : 'requested', start: iso(start), end: iso(end), hours, intervals_expected: win.length, intervals_found: winVals.length, coverage_pct: r2(100 * coverage), downloads_failed: failed.length },
    price_aud_per_mwh: { window_average: r2(winMean), window_peak: r2(winMax), normal_same_times_of_day: r2(baseMean), change_vs_normal: r2(premium),
      change_vs_normal_pct: baseMean ? r2(100 * premium / Math.abs(baseMean)) : null, intervals_above_300: winVals.filter(v => v.rrp > 300).length,
      baseline_days: baseDays, baseline_intervals: baseVals.length },
    demand_mw_window_average: demands.length ? r2(mean(demands)) : null,
    exposure: {
      state, year: AES.year, method: 'Each sector\'s 2024-25 electricity use, spread evenly over the year, times the hours covered, times the change in price versus normal. Sectors add up to the state total.',
      total_spot_cost_change_aud: totalCost, total_spot_cost_change_usd: usd(totalCost),
      sectors: rows, largest_subsectors: detail,
      largest_subsectors_note: 'Largest electricity-using industries outside the power sector itself (generators and networks using their own electricity are left out of this list).',
    },
    map,
    unknowns: [
      'What any business actually paid: most buy electricity on fixed contracts or hedges, so the spot figures show the size of the price shock, not their bills.',
      'Whether supply was interrupted: a price move is not an outage. AEMO market notices or network outage reports are needed for that.',
      'When each sector actually uses electricity: the figures assume use is spread evenly over the year, so night-time or seasonal users are approximate.',
      'Named companies: the data is by sector and state, not by business.',
    ],
    usd_per_aud: Math.round(fx.usd_per_aud * 1e6) / 1e6, fx_rate_date: fx.rate_date, fx_source_url: fx.source_url,
    sources: { prices: [...new Set(sources)].sort(), industry_use: AES.source_url, industry_use_table: AES.source },
    attribution: 'Prices: Australian Energy Market Operator (AEMO), NEMWeb. Industry electricity use: Australian Energy Statistics 2026, Table F, DCCEEW.',
    verdict: 'found',
    confidence: r2(Math.min(1, coverage)),
    reason,
    checked_at: iso(new Date()),
  };
}

export const config = { maxDuration: 60 }; // reading up to 8 weeks of AEMO daily files can take a few seconds

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const params = Object.fromEntries(url.searchParams.entries());
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('access-control-allow-origin', '*');
  try {
    const a = await answer(params);
    // Let Vercel's edge keep complete answers for 5 minutes, so apps with short timeouts get them at once.
    const whole = !a.window.downloads_failed && a.window.coverage_pct === 100;
    res.setHeader('cache-control', whole ? 'public, s-maxage=300, stale-while-revalidate=600' : 'public, s-maxage=20');
    res.statusCode = 200;
    res.end(JSON.stringify(a));
  } catch (e) {
    res.statusCode = e instanceof AnswerError ? e.status : 500;
    res.setHeader('cache-control', 'no-store');
    res.end(JSON.stringify({ verdict: 'not_found', confidence: 0, error: e.message, reason: e.message, checked_at: iso(new Date()) }));
  }
}

export { answer, tradingDay, dregion, dayPrices, dailyListing, nemStamp };
