import { readFileSync } from 'node:fs';
import { resolveRegion, AnswerError, get, REGION_NAMES } from './aemo-price.js';
import { dayPrices, dailyListing, nemStamp, tradingDay } from './aemo-exposure.js';

// Australian grid supply events: was power actually lost on the NEM grid in this region and window?
//
// Question it answers: "In this NEM region, during this window, did AEMO report that electricity supply
// to customers was lost (load shedding or disconnection of bulk electrical load), when, for how long,
// what caused it, and which AEMO notice says so?"
//
// Evidence: AEMO's own market notices on NEMweb (Reports/Current/Market_Notice, about two months kept).
//   Every grid emergency gets a POWER SYSTEM EVENTS notice that says in AEMO's standard words whether
//   AEMO instructed load shedding and whether it was advised of any disconnection of bulk electrical
//   load. Follow-up notices ("Update - ...", "Refer AEMO Electricity Market Notice N") report
//   restoration. This endpoint quotes those sentences and never guesses beyond them.
//
// Scope, stated in every answer: this covers grid-level events AEMO reports. Local blackouts caused by
// faults on the distribution network (a pole, a feeder, a storm in one suburb) are published by the
// distributors, not AEMO, and are not covered. So supply_lost=false means "AEMO reported no grid-level
// loss of supply", not "nobody anywhere lost power".
//
// Times: notices are written in NEM time (UTC+10, no daylight saving). Output is UTC.

const BASE = 'https://nemweb.com.au/Reports/Current/Market_Notice/';
const ORIGIN = 'https://nemweb.com.au';
const NEM_MS = 10 * 3600 * 1000;
const STATE = { NSW1: 'NSW', QLD1: 'QLD', VIC1: 'VIC', SA1: 'SA', TAS1: 'TAS' };
const iso = d => d.toISOString().replace('.000Z', 'Z');
const r2 = x => Math.round(x * 100) / 100;

function parseStart(raw) {
  if (!raw) throw new AnswerError(400, 'interval_start is required: the start of the window in UTC, for example 2026-12-18T06:00:00Z.');
  const s = String(raw).trim(); const t = new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(s) ? s : s + 'Z');
  if (isNaN(t)) throw new AnswerError(400, `interval_start "${raw}" is not a date and time. Use ISO 8601 in UTC.`);
  return t;
}

// The moment a replay is asked for. Null when as_of is not given: answer with everything published so far.
function parseAsOf(raw, start) {
  if (raw == null || !String(raw).trim()) return null;
  const s = String(raw).trim();
  // A bare date means "published by the end of that day" (UTC), as other Cascade tools read it.
  const day = /^\d{4}-\d{2}-\d{2}$/.test(s);
  let t = new Date(day ? `${s}T23:59:59Z` : /[zZ]|[+-]\d{2}:?\d{2}$/.test(s) ? s : s + 'Z');
  if (isNaN(t)) throw new AnswerError(400, `as_of "${raw}" is not a date or time. Use ISO 8601 in UTC, for example 2026-12-12T10:00:00Z or 2026-12-12.`);
  if (day && t > new Date() && new Date(`${s}T00:00:00Z`) <= new Date()) t = new Date(); // today, so far
  if (t > new Date()) throw new AnswerError(400, 'as_of is in the future.');
  if (t <= start) throw new AnswerError(400, 'as_of must be after interval_start: nothing in the window had happened yet.');
  return t;
}

// dd/mm/yyyy + hhmm (NEM time) -> UTC Date
function nemToUtc(dmy, hh, mm, ss = 0) {
  const [d, m, y] = dmy.split('/').map(Number);
  return new Date(Date.UTC(y, m - 1, d, hh, mm, ss) - NEM_MS);
}
const nemDateKey = d => { const n = new Date(d.getTime() + NEM_MS); return `${n.getUTCFullYear()}${String(n.getUTCMonth() + 1).padStart(2, '0')}${String(n.getUTCDate()).padStart(2, '0')}`; };

function field(text, name) {
  const m = text.match(new RegExp(`^\\s*${name}\\s*:\\s*(.*)$`, 'mi'));
  return m ? m[1].trim() : null;
}

// One AEMO market notice file -> structured notice
function parseNotice(text, url) {
  const t = String(text).replace(/\r/g, '');
  const id = Number(field(t, 'Notice ID'));
  const created = field(t, 'Creation Date');
  const cm = created && created.match(/(\d{2}\/\d{2}\/\d{4})\s+(\d{2}):(\d{2}):(\d{2})/);
  const reasonAt = t.search(/^\s*Reason\s*:/mi);
  let body = reasonAt >= 0 ? t.slice(reasonAt).replace(/^\s*Reason\s*:\s*/i, '') : '';
  body = body.replace(/-{10,}[\s\S]*$/, '').replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim();
  return {
    notice_id: Number.isFinite(id) ? id : null,
    type: field(t, 'Notice Type ID'),
    title: field(t, 'External Reference'),
    issue_date: field(t, 'Issue Date'),
    created_utc: cm ? nemToUtc(cm[1], +cm[2], +cm[3], +cm[4]) : null,
    body, url,
  };
}

// Does this notice concern the region?
function inRegion(n, region) {
  const st = STATE[region];
  const text = `${n.title || ''}\n${n.body}`;
  return new RegExp(`\\b${st}\\s+region\\b|\\b${region}\\b`, 'i').test(text);
}

// What AEMO says about supply in one notice: true (lost), false (explicitly not lost), null (not stated)
function supplyStatement(body) {
  const b = body.replace(/\s+/g, ' ');
  const noShed = /did not instruct (any )?load shedding/i.test(b);
  const noDisc = /not been advised of any (disconnection|loss) of (bulk electrical )?load/i.test(b);
  const shed = !noShed && /\b(instructed|directed|initiated) (the )?(load shedding|shedding of)\b/i.test(b);
  const lostMw = b.match(/(\d+(?:\.\d+)?)\s*MW of (?:[a-z]+ ){0,3}load (?:was |has been )?(?:lost|shed|disconnected|interrupted)/i)
    || b.match(/(?:disconnection|loss|shedding|interruption) of (?:approximately |about |around )?(\d+(?:\.\d+)?)\s*MW/i);
  const disc = !noDisc && (/(?<!not )been advised (of )?(the |a |any )?(disconnection|loss)\b/i.test(b) || !!lostMw);
  // whole sentences; a decimal point ("28.5 MW") does not end one
  const lines = body.split(/\n+/).flatMap(l => l.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/)).map(x => x.trim()).filter(Boolean);
  const sentence = (...res) => { for (const re of res) { const hit = lines.find(l => re.test(l)); if (hit) return hit; } return null; };
  const LOAD = /disconnect|lost|loss|shed|interrupt/i;
  const lossLine = () => lines.find(l => /\d\s*MW/i.test(l) && LOAD.test(l) && /load|supply|customer/i.test(l) && !/did not instruct|not been advised/i.test(l));
  if (shed || disc) return { supply_lost: true, load_mw: lostMw ? Number(lostMw[1]) : null,
    quote: lossLine() || (shed ? sentence(/(instructed|directed|initiated) (the )?(load shedding|shedding of)/i) : null) || sentence(/(?<!not )been advised (of )?(the |a |any )?(disconnection|loss)\b/i) };
  if (noShed && noDisc) return { supply_lost: false, load_mw: 0, quote: [sentence(/did not instruct/i), sentence(/not been advised/i)].filter((x, i, a) => x && a.indexOf(x) === i).join(' ') };
  if (noShed) return { supply_lost: null, load_mw: null, quote: sentence(/did not instruct/i) };
  return { supply_lost: null, load_mw: null, quote: null };
}

// "At 0843 hrs ..." -> UTC, using the notice's issue date (or creation date)
function eventTime(n) {
  const m = n.body.match(/\bAt (\d{2})(\d{2}) ?hrs\b/i);
  const dmy = (n.title && n.title.match(/(\d{2}\/\d{2}\/\d{4})/) || [])[1] || n.issue_date;
  if (!m || !dmy) return null;
  let t = nemToUtc(dmy, +m[1], +m[2]);
  if (n.created_utc && t > n.created_utc) t = new Date(t.getTime() - 86400000); // event before midnight, notice after
  return t;
}
const timeAfter = (n, re) => { // "At 1304 hrs the ... line was returned to service" / "load was restored"
  const b = n.body.replace(/\s+/g, ' ');
  const m = b.match(new RegExp(`At (\\d{2})(\\d{2}) ?hrs.{0,200}?(?:${re})`, 'i'));
  if (!m) return null;
  const dmy = n.issue_date || (n.title && (n.title.match(/(\d{2}\/\d{2}\/\d{4})/) || [])[1]);
  return dmy ? nemToUtc(dmy, +m[1], +m[2]) : null;
};
const causeOf = b => { const s = b.replace(/\s+/g, ' ');
  const due = s.match(/\bdue to ([^.]+)\./i); if (due) return due[0].trim();
  if (/The cause of this[^.]*has been identified/i.test(s)) return 'AEMO says the cause has been identified but does not name it.';
  const m = s.match(/The cause of this[^.]*\./i);
  return m ? m[0].trim() : null; };

// Group an event's first notice with its updates (they cite its ID, or repeat its title after "Update -")
function groupEvents(notices) {
  const base = t => String(t || '').replace(/^\s*(update|correction|cancellation)\s*[-–]\s*/i, '').trim().toLowerCase();
  const firsts = notices.filter(n => !/^\s*(update|correction)\b/i.test(n.title || '')).sort((a, b) => a.notice_id - b.notice_id);
  const events = firsts.map(n => ({ first: n, updates: [] }));
  for (const n of notices) {
    if (firsts.includes(n)) continue;
    const refs = (n.body.match(/Market Notice[s]?\s+([\d,\s]+)/i) || [, ''])[1].split(/[,\s]+/).map(Number).filter(Boolean);
    const ev = events.find(e => refs.includes(e.first.notice_id)) || events.find(e => base(e.first.title) === base(n.title));
    if (ev) ev.updates.push(n); else events.push({ first: n, updates: [] });
  }
  return events;
}

async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}

// Regional demand in the 5-minute interval of the event, to say how much of the region the lost load was.
// Best effort: settled daily files only (not the current market day); null when not available.
async function regionShare(region, at, loadMw) {
  if (!at || !(loadMw > 0)) return null;
  try {
    const end = new Date(Math.ceil(at.getTime() / 300000) * 300000);
    const day = await dayPrices(tradingDay(end), region, await dailyListing());
    const row = day && day.rows.get(nemStamp(end));
    if (!row || !(row.demand > 0)) return null;
    return { region_demand_mw: Math.round(row.demand), load_lost_pct_of_region: r2(100 * loadMw / (row.demand + loadMw)),
      basis: `Lost load against regional demand in the 5-minute interval ending ${iso(end)} (AEMO PUBLIC_PRICES, TOTALDEMAND, plus the lost load).`,
      source_url: day.url };
  } catch (e) { return null; }
}

// AEMO deletes its notices after about two months. Answers worth keeping are saved word for word in
// lib/aemo-saved.json by tools/save-aemo-answers.mjs, and are used only for exactly the same region and window.
let savedList;
function savedAnswer(region, start, hours) {
  if (!savedList) { try { savedList = JSON.parse(readFileSync(new URL('../lib/aemo-saved.json', import.meta.url), 'utf8')); } catch (e) { savedList = []; } }
  const hit = savedList.find(a => a.region === region && a.window.start === iso(start) && a.window.hours === hours);
  return hit ? { ...hit, saved_copy: true, saved_note: `Saved copy of the answer read from AEMO's own notices on ${hit.checked_at.slice(0, 10)}. AEMO removes notices after about two months, so the notice links can stop opening; the wording quoted here is AEMO's.` } : null;
}

const PAUSE_MS = 1000, BUDGET_MS = 30000;

async function answer(params, began = Date.now()) {
  const region = resolveRegion(params.node_or_zone || params.region);
  const start = parseStart(params.interval_start || params.window_start);
  const hours = params.window_hours == null ? 24 : Number(params.window_hours);
  if (!(hours >= 0.25 && hours <= 168)) throw new AnswerError(400, 'window_hours must be between 0.25 and 168.');
  const end = new Date(start.getTime() + hours * 3600000);
  if (start > new Date()) throw new AnswerError(400, 'interval_start is in the future.');
  // Replay: as_of answers with only what AEMO had published by that moment.
  const asOf = parseAsOf(params.as_of, start);
  const cutoff = new Date(Math.min(end.getTime(), (asOf || new Date()).getTime()));
  const complete = cutoff.getTime() === end.getTime();
  const kept = asOf ? null : savedAnswer(region, start, hours);
  if (kept) return kept;

  const listing = await get(BASE, 2 * 60000);
  if (!listing) throw new AnswerError(502, 'AEMO market notice list is not available.');
  const files = [...listing.matchAll(/href="([^"]*NEMITWEB1_MKTNOTICE_(\d{8})\.R(\d+))"/gi)].map(m => ({ href: m[1], day: m[2], seq: Number(m[3]) }));
  if (!files.length) throw new AnswerError(502, 'AEMO market notice list could not be read.');
  const earliest = files.reduce((a, f) => f.day < a ? f.day : a, '99999999');
  // the window's NEM days, plus the next day for follow-up notices
  const days = new Set();
  for (let t = start.getTime(); t <= end.getTime() + 86400000; t += 3600000) days.add(nemDateKey(new Date(t)));
  const windowDays = new Set(); for (let t = start.getTime(); t < end.getTime(); t += 3600000) windowDays.add(nemDateKey(new Date(t))); windowDays.add(nemDateKey(new Date(end.getTime() - 1)));
  days.add(nemDateKey(new Date(start.getTime() - 86400000)));
  if ([...days].sort()[0] < earliest && nemDateKey(start) < earliest) throw new AnswerError(404, `AEMO keeps market notices here from ${earliest.slice(0, 4)}-${earliest.slice(4, 6)}-${earliest.slice(6)} (NEM time) onwards; this window starts before that.`);
  const wanted = files.filter(f => days.has(f.day) && (!asOf || f.day <= nemDateKey(asOf)));

  // Quick first pass, then slower and gentler passes for whatever AEMO dropped, inside a time budget.
  const read = new Map(); let why = null, left = wanted;
  for (const [atOnce, pause] of [[8, 0], [4, PAUSE_MS], [2, 3 * PAUSE_MS]]) {
    if (!left.length || Date.now() - began > BUDGET_MS) break;
    if (pause) await new Promise(go => setTimeout(go, pause));
    await pool(left, atOnce, async f => {
      if (Date.now() - began > BUDGET_MS) return;
      const url = f.href.startsWith('http') ? f.href : ORIGIN + f.href;
      try { const text = await get(url, 6 * 3600000); if (text) read.set(f, parseNotice(text, url)); else why = 'AEMO answered 404 for a notice it lists.'; }
      catch (e) { why = e.message; }
    });
    left = left.filter(f => !read.has(f));
  }
  const failed = left.length;
  const all_read = wanted.map(f => read.get(f)).filter(Boolean);
  // A notice with no readable publication time cannot be placed before or after as_of, so it is left out and counted.
  const undated = asOf ? all_read.filter(n => !n.created_utc).length : 0;
  const notices = asOf ? all_read.filter(n => n.created_utc && n.created_utc <= asOf) : all_read;

  const relevant = notices.filter(n => inRegion(n, region) && (/POWER SYSTEM EVENTS/i.test(n.type || '') || /load shedding|bulk electrical load|MW of (customer )?load/i.test(n.body)));
  const titleDay = n => { const m = (n.title || '').match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? m[3] + m[2] + m[1] : null; };
  const events = groupEvents(relevant).filter(({ first }) => {
    // a follow-up whose first notice was not found: keep it only if its event day is inside the window
    if (!/^\s*(update|correction)\b/i.test(first.title || '')) return true;
    const d = titleDay(first); return d ? windowDays.has(d) && !!eventTime(first) : false;
  }).map(({ first, updates }) => {
    const all = [first, ...updates];
    const at = eventTime(first) || first.created_utc;
    const stated = all.map(n => supplyStatement(n.body));
    const lost = stated.find(s => s.supply_lost === true);
    const supply_lost = lost ? true : stated.some(s => s.supply_lost === false) ? false : null;
    const loadMw = lost ? (stated.map(s => s.load_mw).filter(x => x != null).sort((a, b) => b - a)[0] ?? null) : (supply_lost === false ? 0 : null);
    const equipmentBack = updates.map(n => timeAfter(n, 'returned to service|restored to service')).filter(Boolean).sort((a, b) => a - b)[0] || null;
    const supplyBack = updates.map(n => timeAfter(n, '(?:load|supply|customers?)[^.]*restored|restor\\w+ (?:of )?(?:all )?(?:load|supply)')).filter(Boolean).sort((a, b) => a - b)[0] || null;
    const outage = supply_lost === true && at && supplyBack && supplyBack > at ? r2((supplyBack - at) / 3600000) : null;
    return {
      notice_id: first.notice_id, title: first.title, type: first.type, event_time_utc: at ? iso(at) : null,
      supply_lost, load_mw: loadMw, outage_hours: outage,
      supply_restored_utc: supplyBack ? iso(supplyBack) : null, equipment_restored_utc: equipmentBack ? iso(equipmentBack) : null,
      cause: all.map(n => causeOf(n.body)).filter(Boolean).pop() || null,
      aemo_says: (lost || stated.find(s => s.quote) || {}).quote || null,
      notices: all.map(n => ({ notice_id: n.notice_id, title: n.title, url: n.url, published_utc: n.created_utc ? iso(n.created_utc) : null })),
    };
  }).filter(e => e.event_time_utc && new Date(e.event_time_utc) >= start && new Date(e.event_time_utc) < end)
    .sort((a, b) => a.event_time_utc.localeCompare(b.event_time_utc));

  for (const e of events) if (e.supply_lost === true && !asOf) e.region_share = await regionShare(region, new Date(e.event_time_utc), e.load_mw);
  const lostEvents = events.filter(e => e.supply_lost === true);
  // a notice that could not be read might be the one that matters, so never answer false with a gap
  const supply_lost = lostEvents.length ? true : failed || undated || !notices.length || events.some(e => e.supply_lost === null) ? null : false;
  const knownOutages = lostEvents.map(e => e.outage_hours).filter(x => x != null);
  const outage_hours = knownOutages.length ? Math.max(...knownOutages) : null;
  const first = lostEvents[0];
  const coverage = wanted.length ? (wanted.length - failed) / wanted.length : 0;
  const name = REGION_NAMES[region];

  let reason;
  const upTo = complete ? iso(end) : iso(cutoff);
  if (supply_lost === true) reason = `AEMO reported loss of supply in ${name} (${region}) at ${first.event_time_utc}${first.load_mw ? `, about ${first.load_mw} MW of load` : ''}: "${first.aemo_says}"`
    + (outage_hours != null ? ` Supply was reported restored after ${outage_hours} h.` : ` AEMO notices ${asOf ? 'published by then' : 'in the window'} do not state when supply was restored, so outage_hours is null.`);
  else if (supply_lost === false) reason = events.length
    ? `AEMO reported ${events.length} grid event${events.length > 1 ? 's' : ''} in ${name} (${region}) in the window and stated each time that it did not instruct load shedding and was not advised of any disconnection of bulk electrical load.`
    : `AEMO published no grid emergency notice for ${name} (${region}) between ${iso(start)} and ${upTo} (${notices.length} notices checked). No grid-level loss of supply was reported.`;
  else if (!wanted.length) reason = 'AEMO lists no notices at all for these days, which is not normal, so supply_lost is null rather than false. Try again shortly.';
  else if (failed) reason = `${failed} of ${wanted.length} AEMO notices for these days could not be read just now, so supply_lost is null. Try again shortly.`;
  else if (undated) reason = `${undated} AEMO notice${undated > 1 ? 's have' : ' has'} no readable publication time, so what was known at ${iso(asOf)} is not certain and supply_lost is null.`;
  else if (!notices.length) reason = `AEMO had published no notices for these days by ${iso(asOf || cutoff)}, so supply_lost is null.`;
  else reason = `AEMO reported a grid event in ${name} (${region}) in the window but its notices do not say whether supply to customers was lost, so supply_lost is null.`;
  if (!complete) reason += asOf ? ` This is what was known at ${iso(asOf)}, before the window ended at ${iso(end)}.` : ` The window has not ended yet (it runs to ${iso(end)}), so this is the position so far.`;
  else if (asOf) reason += ` This uses only notices AEMO had published by ${iso(asOf)}.`;

  return {
    node_or_zone: region, region, state: STATE[region],
    start_utc: iso(start), window: { start: iso(start), end: iso(end), hours, complete, covered_to: upTo },
    as_of: asOf ? iso(asOf) : null,
    supply_lost, outage_hours, lasts_hours: outage_hours,
    load_lost_mw: lostEvents.length ? (lostEvents.map(e => e.load_mw).filter(x => x != null).reduce((a, b) => a + b, 0) || null) : (supply_lost === false ? 0 : null),
    cause: first ? first.cause : null,
    load_lost_pct_of_region: first && first.region_share ? first.region_share.load_lost_pct_of_region : null,
    site_affected: null,
    site_note: 'These are region-wide figures. AEMO notices do not say which sites lost power, so a load shedding event in a region does not mean a given site or data centre went dark: treat it as "if this site was affected".',
    source_url: first ? first.notices[0].url : BASE,
    events,
    scope: 'Grid-level events reported by AEMO (load shedding, disconnection of bulk electrical load). Local blackouts from faults on the distribution network are published by the distributors, not AEMO, and are not covered: supply_lost=false means AEMO reported no grid-level loss of supply, not that no customer anywhere lost power.',
    unknowns: [
      'Local distribution outages (one suburb, one feeder) are not in AEMO notices.',
      'How many customers lost power: AEMO reports megawatts, not customer numbers.',
      ...(asOf ? ['The share of the region affected: AEMO publishes the demand figures it needs after the event, so it is left out of a replay.'] : []),
      ...(!complete ? ['What happens in the rest of the window.'] : []),
      ...(supply_lost === true && outage_hours == null ? ['When supply came back: not stated in the AEMO notices for this window.'] : []),
    ],
    notices_checked: notices.length, notices_unread: failed, unread_reason: failed ? why || 'Ran out of time.' : null, notice_days: [...days].sort(),
    sources: { market_notices: BASE, notices: events.flatMap(e => e.notices.map(n => n.url)) },
    attribution: 'Source: Australian Energy Market Operator (AEMO), market notices, NEMweb.',
    verdict: 'found', confidence: r2(coverage), reason, checked_at: iso(new Date()),
  };
}

// Several regions in one question: "NSW1,VIC1,SA1". AEMO's notices cover the whole grid, so they are read once and
// every region is answered from the same set, inside one time budget.
async function answerMany(params) {
  const asked = [...new Set(String(params.node_or_zone || params.region).split(',').map(x => x.trim()).filter(Boolean).map(resolveRegion))];
  const began = Date.now(), regions = [];
  for (const region of asked) regions.push(await answer({ ...params, node_or_zone: region }, began));
  const lost = regions.filter(a => a.supply_lost === true);
  return {
    regions, window: regions[0].window, as_of: regions[0].as_of,
    supply_lost: lost.length ? true : regions.some(a => a.supply_lost === null) ? null : false,
    regions_with_loss: lost.map(a => a.region),
    notices_checked: regions[0].notices_checked, notices_unread: Math.max(...regions.map(a => a.notices_unread)),
    site_note: regions[0].site_note, scope: regions[0].scope, attribution: regions[0].attribution,
    verdict: 'found', confidence: Math.min(...regions.map(a => a.confidence)), reason: regions.map(a => a.reason).join(' '), checked_at: iso(new Date()),
  };
}

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const params = Object.fromEntries(url.searchParams.entries());
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('access-control-allow-origin', '*');
  try {
    const many = String(params.node_or_zone || params.region || '').includes(',');
    const a = many ? await answerMany(params) : await answer(params);
    // only complete answers are kept at the edge, so a bad moment is never repeated to the next caller
    // A window that ended over a week ago does not change (follow-ups come within days), so keep it a day.
    const settled = Date.now() - new Date(a.window.end) > 7 * 86400000;
    res.setHeader('cache-control', a.notices_unread || !a.notices_checked ? 'no-store' : settled ? 'public, s-maxage=86400' : 'public, s-maxage=300, stale-while-revalidate=600');
    res.statusCode = 200; res.end(JSON.stringify(a));
  } catch (e) {
    res.setHeader('cache-control', 'no-store');
    res.statusCode = e instanceof AnswerError ? e.status : 500;
    res.end(JSON.stringify({ verdict: 'not_found', confidence: 0, error: e.message, reason: e.message, checked_at: iso(new Date()) }));
  }
}

export { answer, answerMany, parseNotice, supplyStatement, groupEvents, eventTime, inRegion };
