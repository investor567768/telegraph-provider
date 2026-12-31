// SEC Filing Monitor: a miner for Telegraph's REGULATORY_FILING_MONITOR_GENERAL Intent.
//
// Answers "has this company filed a 10-K, 10-Q, 8-K or similar, when was it accepted, and where
// is it?" straight from SEC EDGAR, the regulator's own filing index. Nothing is estimated: a
// filing is only listed if EDGAR lists it, and every filing carries its sec.gov link.
//
// Scored fields: entity, filing_count, filings, urls.
// Sources (public, no key):
//   Company list  https://www.sec.gov/files/company_tickers.json   (name or ticker to CIK)
//   Filings       https://data.sec.gov/submissions/CIK##########.json (and its archive pages)
// SEC asks every client to identify itself; set SEC_USER_AGENT to "Name contact@email".

const TICKERS_URL = 'https://www.sec.gov/files/company_tickers.json';
const SUBMISSIONS = 'https://data.sec.gov/submissions/';
const UA = process.env.SEC_USER_AGENT || 'telegraph-provider/1.0 (+https://github.com/investor567768/telegraph-provider)';
const MAX_LISTED = 25;
const DEFAULT_DAYS = 90;
const DAY = 86400000;

class AnswerError extends Error {
  constructor(status, msg, extra) { super(msg); this.status = status; this.extra = extra; }
}
const iso = d => new Date(d).toISOString().replace(/\.\d{3}Z$/, 'Z');
const ymd = d => new Date(d).toISOString().slice(0, 10);

const cache = new Map();
async function getJson(url, ttlMs, what) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttlMs) return hit.body;
  let r;
  try { r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' } }); }
  catch { throw new AnswerError(502, `${what} could not be reached. Try again shortly.`); }
  if (r.status === 404) throw new AnswerError(404, `${what} has no record at that address.`);
  if (r.status === 403 || r.status === 429) throw new AnswerError(503, `${what} refused the request (HTTP ${r.status}); SEC rate limits clients. Try again shortly.`);
  if (!r.ok) throw new AnswerError(502, `${what} answered HTTP ${r.status}.`);
  let body;
  try { body = JSON.parse(await r.text()); } catch { throw new AnswerError(502, `${what} returned something that is not JSON.`); }
  cache.set(url, { at: Date.now(), body });
  return body;
}

// --- forms -----------------------------------------------------------------------------------

// Form names as people write them, mapped to EDGAR's form codes. A base form also covers its
// amendments (10-K/A) only when the question says "amended".
const FORM_WORDS = [
  [/\b10[-\s]?k405\b/i, '10-K405'], [/\b10[-\s]?ksb\b/i, '10-KSB'],
  [/\b10[-\s]?k\b/i, '10-K'], [/\b10[-\s]?q\b/i, '10-Q'], [/\b8[-\s]?k\b/i, '8-K'],
  [/\b20[-\s]?f\b/i, '20-F'], [/\b40[-\s]?f\b/i, '40-F'], [/\b6[-\s]?k\b/i, '6-K'],
  [/\bs[-\s]?1\b/i, 'S-1'], [/\bs[-\s]?3\b/i, 'S-3'], [/\bs[-\s]?8\b/i, 'S-8'],
  [/\bdef\s?14a\b|\bproxy statement\b/i, 'DEF 14A'], [/\bform\s?4\b/i, '4'], [/\b13[dg]\b/i, 'SC 13'],
  [/\bannual report\b/i, '10-K'], [/\bquarterly report\b/i, '10-Q'], [/\bcurrent report\b/i, '8-K'],
];
function pullForm(text) {
  let s = String(text || ''), form = null, amended = false;
  if (/\b(amended|amendment|\/a)\b/i.test(s)) { amended = true; s = s.replace(/\b(amended|amendment)\b/ig, ' '); }
  for (const [re, code] of FORM_WORDS) {
    if (re.test(s)) { form = form || code; s = s.replace(re, ' '); }
  }
  s = s.replace(/\/a\b/ig, ' ').replace(/\b(latest|most recent|recent|filings?|filed|form|sec|edgar)\b/ig, ' ').replace(/\s+/g, ' ').trim();
  return { form, amended, rest: s };
}
const formMatches = (code, want, amended) => {
  if (!want) return true;
  const base = String(code).replace(/\/A$/, '');
  if (want === 'SC 13') return /^SC 13[DG]/.test(base);
  return amended ? String(code) === `${want}/A` : (String(code) === want);
};

// --- period ----------------------------------------------------------------------------------

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const utc = (y, m, d) => Date.UTC(y, m, d);
function parsePeriod(raw, now = Date.now()) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || /^(the )?(latest|current|now|most recent|recent|newest|last|this|latest available)( (one|filing|report|quarter|quarterly report|annual report|period|fiscal quarter))?$/.test(s)) return null;
  const nowD = new Date(now), cy = nowD.getUTCFullYear();
  if (/^(today)$/.test(s)) return { from: utc(cy, nowD.getUTCMonth(), nowD.getUTCDate()), to: now, kind: 'range', label: `filed today (${ymd(now)})` };
  if (/^(yesterday)$/.test(s)) { const d = now - DAY; return { from: utc(new Date(d).getUTCFullYear(), new Date(d).getUTCMonth(), new Date(d).getUTCDate()), to: now, kind: 'range', label: `filed since ${ymd(d)}` }; }
  if (/^(this|past|last) week$/.test(s)) return { from: now - 7 * DAY, to: now, kind: 'range', label: `the last 7 days (to ${ymd(now)})` };
  if (/^(this|past|last) month$/.test(s)) return { from: now - 30 * DAY, to: now, kind: 'range', label: `the last 30 days (to ${ymd(now)})` };
  if (/^(this year|year to date|ytd)$/.test(s)) return { from: utc(cy, 0, 1), to: now, kind: 'range', label: `filed in ${cy} so far` };
  if (/^last year$/.test(s)) return { from: utc(cy - 1, 0, 1), to: utc(cy - 1, 11, 31), kind: 'span', label: `calendar year ${cy - 1}` };
  let fy;
  if ((fy = s.match(/\b(?:fy|fiscal(?: year)?)\s*'?(20\d{2}|\d{2})\b/))) {
    const y = fy[1].length === 2 ? 2000 + +fy[1] : +fy[1];
    return { from: utc(y, 0, 1), to: utc(y, 11, 31), kind: 'span', label: `fiscal ${y} (reports covering ${y})` };
  }
  let qo;
  if ((qo = s.match(/^(?:the )?q([1-4])$|^(first|second|third|fourth) quarter$/))) {
    const q = qo[1] ? +qo[1] : ['first', 'second', 'third', 'fourth'].indexOf(qo[2]) + 1;
    let y = cy; if (utc(y, (q - 1) * 3, 1) > now) y -= 1;
    return { from: utc(y, (q - 1) * 3, 1), to: utc(y, q * 3, 0), kind: 'span', label: `Q${q} ${y} (calendar quarter)` };
  }
  const dates = [...s.matchAll(/(\d{4})-(\d{2})-(\d{2})/g)].map(m => utc(+m[1], +m[2] - 1, +m[3]));
  if (dates.length >= 2) {
    const [a, b] = [Math.min(dates[0], dates[1]), Math.max(dates[0], dates[1])];
    return { from: a, to: b, kind: 'range', label: `filed ${ymd(a)} to ${ymd(b)}` };
  }
  if (dates.length === 1) return { from: dates[0], to: dates[0], kind: 'range', label: `filed on ${ymd(dates[0])}` };
  let m;
  if ((m = s.match(/\b(?:last|past|previous)\s+(\d{1,3})\s+(day|week|month|year)s?\b/))) {
    const n = +m[1], unit = { day: 1, week: 7, month: 30, year: 365 }[m[2]];
    return { from: now - n * unit * DAY, to: now, kind: 'range', label: `the last ${n} ${m[2]}${n > 1 ? 's' : ''} (to ${ymd(now)})` };
  }
  if ((m = s.match(/\b(20\d{2}|19\d{2})\s*-?\s*q([1-4])\b/) || s.match(/\bq([1-4])\s*-?\s*(20\d{2}|19\d{2})\b/))) {
    const [y, q] = m[1].length === 4 ? [+m[1], +m[2]] : [+m[2], +m[1]];
    const from = utc(y, (q - 1) * 3, 1), to = utc(y, q * 3, 0);
    return { from, to, kind: 'span', label: `Q${q} ${y} (calendar quarter)` };
  }
  if ((m = s.match(/\b(20\d{2}|19\d{2})-(0[1-9]|1[0-2])\b/))) {
    const y = +m[1], mo = +m[2] - 1;
    return { from: utc(y, mo, 1), to: utc(y, mo + 1, 0), kind: 'span', label: `${m[1]}-${m[2]}` };
  }
  if ((m = s.match(new RegExp(`\\b(${MONTHS.join('|')})[a-z]*\\.?\\s+(20\\d{2}|19\\d{2})\\b`)))) {
    const mo = MONTHS.indexOf(m[1]), y = +m[2];
    return { from: utc(y, mo, 1), to: utc(y, mo + 1, 0), kind: 'span', label: `${m[1][0].toUpperCase()}${m[1].slice(1)} ${y}` };
  }
  if ((m = s.match(/\b(20\d{2}|19\d{2})\b/))) {
    const y = +m[1];
    return { from: utc(y, 0, 1), to: utc(y, 11, 31), kind: 'span', label: `calendar year ${y}` };
  }
  throw new AnswerError(400, `The period "${raw}" could not be read. Use a year (2026), a quarter (2026Q3), a month (2026-09), a date range (2026-01-01/2026-06-30) or "last 90 days".`);
}

// --- what a filing says ------------------------------------------------------------------------

const ITEMS = {
  '1.01': 'entered a material definitive agreement', '1.02': 'terminated a material definitive agreement',
  '1.03': 'bankruptcy or receivership', '1.04': 'mine safety: shutdowns and patterns of violations', '1.05': 'a material cybersecurity incident',
  '2.01': 'completed an acquisition or disposition of assets', '2.02': 'results of operations and financial condition (earnings release)',
  '2.03': 'created a direct financial obligation', '2.04': 'triggering events that accelerate a financial obligation',
  '2.05': 'costs of exit or disposal activities', '2.06': 'material impairments',
  '3.01': 'notice of delisting or failure to meet a listing rule', '3.02': 'unregistered sales of equity securities',
  '3.03': 'material modification to the rights of security holders',
  '4.01': 'change in the certifying accountant', '4.02': 'non-reliance on previously issued financial statements',
  '5.01': 'change in control', '5.02': 'departure or appointment of directors or officers, or their compensation',
  '5.03': 'amendments to articles or bylaws, or change in fiscal year', '5.04': 'temporary suspension of trading under employee benefit plans',
  '5.05': 'amendments to or waivers of the code of ethics', '5.06': 'change in shell company status',
  '5.07': 'results of a shareholder vote', '5.08': 'shareholder director nominations',
  '7.01': 'Regulation FD disclosure', '8.01': 'other events', '9.01': 'financial statements and exhibits',
};
const itemMeanings = items => String(items || '').split(/[,\s]+/).filter(Boolean).map(i => ({ item: i, meaning: ITEMS[i] || 'item not in the standard 8-K list' }));

// Companies often report a hack under Item 8.01 or 7.01 instead of 1.05, where the item's name says nothing about it. So the
// filing itself is read, and it counts only when it tells of an incident: a date and a verb of discovery before the incident, or a
// press release about one. The risk warnings that most filings carry ("we may suffer cybersecurity incidents") do not count.
const HACK = String.raw`(?:cyber[- ]?security (?:incident|event|attack|breach)|cyber[- ]?(?:attack|incident)|ransomware|data (?:security )?(?:breach|incident)|security incident|threat actors?|unauthori[sz]ed (?:third[- ]part(?:y|ies)|part(?:y|ies)|access|actors?|activity|users?|intrusion))`;
const DATE = String.raw`(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, 20\d\d`;
const TOLD = new RegExp(String.raw`\b(?:On(?: or about| or around)?|Beginning on|As of|In late|In early)?\s*(${DATE}),?(?:(?!${DATE})[^]){0,260}?\b(?:learned|identified|detected|discovered|became aware|was (?:made aware|notified|informed|alerted)|determined|announced|disclosed|experienced|confirmed|was the (?:target|victim)|sustained|reported)\b(?:(?!\b(?:could|may|might)\b)[^]){0,260}?\b${HACK}`, 'i');
const RELEASE = new RegExp(String.raw`\b(?:press release|statement|notice)\b[^.]{0,200}\b(?:regarding|about|announcing|concerning|relating to|related to|disclosing)\b[^.]{0,120}\b${HACK}`, 'i');
function plain(html) {
  return String(html).replace(/<(script|style|ix:header)[^]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;|&#xa0;/gi, ' ').replace(/&(?:ldquo|rdquo|quot|#822[01]|#x201[cd]);/gi, '"').replace(/&(?:lsquo|rsquo|apos|#821[67]|#39|#x201[89]);/gi, "'").replace(/&amp;/gi, '&').replace(/&#?\w+;/g, ' ').replace(/\s+/g, ' ').trim();
}
// { date, quote } when the filing tells of an incident, otherwise null.
function findIncident(html) {
  const all = plain(html), start = all.search(/\bItem\s*[78]\.01\b/i), body = (start >= 0 ? all.slice(start) : all).split(/\b(?:cautionary (?:note|statement)|(?:certain )?forward[- ]looking statements\b(?! (?:contained|made) (?:in|by)))/i)[0];
  const m = TOLD.exec(body) || RELEASE.exec(body); if (!m) return null;
  const tail = body.slice(m.index + m[0].length).match(/^[^]{0,160}?(?:\.(?=\s|$)|$)/)?.[0] || '';
  return { date: m[1] && !Number.isNaN(Date.parse(m[1] + ' UTC')) ? ymd(Date.parse(m[1] + ' UTC')) : null, quote: (m[0].trim() + tail).slice(0, 420) };
}
const PERIODIC = ['10-K', '10-Q', '20-F', '40-F', '10-K/A', '10-Q/A', '20-F/A', '40-F/A'];
const MAJOR = new Set(['10-K', '10-Q', '8-K', '20-F', '40-F', '6-K', '10-K/A', '10-Q/A', '8-K/A', '20-F/A', 'S-1', 'S-3', 'S-4', 'F-1', 'DEF 14A', '11-K', 'NT 10-K', 'NT 10-Q', '15-12G', '25-NSE']);

const CONCEPTS = {
  revenue: [['us-gaap', 'Revenues'], ['us-gaap', 'RevenueFromContractWithCustomerExcludingAssessedTax'], ['us-gaap', 'RevenueFromContractWithCustomerIncludingAssessedTax'], ['us-gaap', 'SalesRevenueNet'], ['ifrs-full', 'Revenue']],
  cost_of_revenue: [['us-gaap', 'CostOfRevenue'], ['us-gaap', 'CostOfGoodsAndServicesSold'], ['ifrs-full', 'CostOfSales']],
  gross_profit: [['us-gaap', 'GrossProfit'], ['ifrs-full', 'GrossProfit']],
  operating_income: [['us-gaap', 'OperatingIncomeLoss'], ['ifrs-full', 'ProfitLossFromOperatingActivities']],
  net_income: [['us-gaap', 'NetIncomeLoss'], ['us-gaap', 'ProfitLoss'], ['ifrs-full', 'ProfitLoss']],
  eps_diluted: [['us-gaap', 'EarningsPerShareDiluted'], ['ifrs-full', 'DilutedEarningsLossPerShare']],
  cash: [['us-gaap', 'CashAndCashEquivalentsAtCarryingValue'], ['ifrs-full', 'CashAndCashEquivalents']],
};
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / DAY;

// Picks the figure this filing reports for its own period: same accession number, same period end,
// and for flows the duration that matches the report (about 3 months for a 10-Q, 12 for a 10-K).
function pickFact(facts, list, accn, end, form) {
  for (const [ns, name] of list) {
    const units = facts?.[ns]?.[name]?.units;
    if (!units) continue;
    const rows = Object.entries(units).flatMap(([u, arr]) => arr.map(r => ({ ...r, unit: u }))).filter(r => r.accn === accn && r.end === end);
    if (!rows.length) continue;
    const instant = rows.filter(r => !r.start);
    if (instant.length) return { value: instant[0].val, unit: instant[0].unit, concept: `${ns}:${name}`, period_end: end };
    const want = /^10-Q/.test(form) ? 91 : 365;
    rows.sort((a, b) => Math.abs(days(a.start, a.end) - want) - Math.abs(days(b.start, b.end) - want));
    const r = rows[0];
    return { value: r.val, unit: r.unit, concept: `${ns}:${name}`, period_start: r.start, period_end: end };
  }
  return null;
}

async function keyFigures(cik, f) {
  if (!PERIODIC.includes(f.form) || !f.report_date) return null;
  let facts;
  try { facts = (await getJson(`https://data.sec.gov/api/xbrl/companyfacts/CIK${pad(cik)}.json`, 6 * 3600000, 'SEC XBRL company facts'))?.facts; }
  catch { return { note: 'The structured figures (XBRL) could not be read just now; the filing link has them.' }; }
  if (!facts) return { note: 'SEC XBRL data has no structured figures for this company; the filing link has the full text.' };
  const out = {};
  for (const k of Object.keys(CONCEPTS)) { const v = pickFact(facts, CONCEPTS[k], f.accession_number, f.report_date, f.form); if (v) out[k] = v; }
  if (!out.gross_profit && out.revenue && out.cost_of_revenue && out.cost_of_revenue.unit === out.revenue.unit) {
    out.gross_profit = { value: out.revenue.value - out.cost_of_revenue.value, unit: out.revenue.unit, concept: 'revenue minus cost of revenue', period_end: f.report_date };
  }
  if (out.revenue && out.gross_profit && out.revenue.value) out.gross_margin_pct = Math.round(out.gross_profit.value / out.revenue.value * 1000) / 10;
  if (out.revenue && out.operating_income && out.revenue.value) out.operating_margin_pct = Math.round(out.operating_income.value / out.revenue.value * 1000) / 10;
  return Object.keys(out).length ? out : { note: 'This filing has no matching structured figures in SEC XBRL data; the filing link has the full text.' };
}

const money = v => { const a = Math.abs(v); const s = a >= 1e9 ? (a / 1e9).toFixed(2) + ' billion' : a >= 1e6 ? (a / 1e6).toFixed(1) + ' million' : a.toLocaleString('en-US'); return (v < 0 ? '-' : '') + s; };
function figuresText(k) {
  if (!k || k.note) return k?.note || '';
  const cur = (k.revenue || k.net_income || {}).unit || 'USD';
  const parts = [];
  if (k.revenue) parts.push(`revenue ${money(k.revenue.value)} ${cur}`);
  if (k.gross_profit) parts.push(`gross profit ${money(k.gross_profit.value)} ${cur}`);
  if (k.gross_margin_pct != null) parts.push(`gross margin ${k.gross_margin_pct}%`);
  if (k.operating_income) parts.push(`operating income ${money(k.operating_income.value)} ${cur}`);
  if (k.operating_margin_pct != null) parts.push(`operating margin ${k.operating_margin_pct}%`);
  if (k.net_income) parts.push(`net income ${money(k.net_income.value)} ${cur}`);
  if (k.eps_diluted) parts.push(`diluted EPS ${k.eps_diluted.value}`);
  if (k.cash) parts.push(`cash and equivalents ${money(k.cash.value)} ${cur}`);
  const span = (k.revenue || k.net_income || {}).period_start;
  return parts.length ? `It reports ${parts.join(', ')}${span ? ` for ${span} to ${(k.revenue || k.net_income).period_end}` : ''} (from the filing's own XBRL data).` : '';
}
function filingSummary(f) {
  const when = `filed ${f.filing_date}${f.accepted ? `, accepted by EDGAR ${f.accepted}` : ''}${f.report_date ? `, covering the period ending ${f.report_date}` : ''}`;
  if (f.item_meanings && f.item_meanings.length) return `${f.form} ${when}. It reports: ${f.item_meanings.map(i => `Item ${i.item}, ${i.meaning}`).join('; ')}.`;
  const fig = figuresText(f.key_figures);
  return `${f.form} ${when}.${fig ? ' ' + fig : ''}`;
}

// --- who ------------------------------------------------------------------------------------

const SUFFIX = /\b(incorporated|inc|corporation|corp|company|co|ltd|limited|plc|llc|lp|holdings?|group|the|n\.?v\.?|s\.?a\.?|ag|class [a-c])\b/g;
const core = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').replace(SUFFIX, ' ').replace(/\s+/g, ' ').trim();
const pad = c => String(c).padStart(10, '0');

async function resolveEntity(text) {
  const t = String(text || '').trim();
  if (!t) throw new AnswerError(400, 'entity is required: a company name, a stock ticker or an SEC CIK number.');
  if (t.length > 256) throw new AnswerError(400, 'entity must be at most 256 characters.');
  const cikM = t.match(/\bCIK[\s:#]*(\d{1,10})\b/i) || t.match(/^(\d{4,10})$/);
  if (cikM) return { cik: +cikM[1], via: 'CIK number' };
  const list = Object.values(await getJson(TICKERS_URL, 86400000, 'The SEC company list'));
  if (!Array.isArray(list) || !list.length) throw new AnswerError(502, 'The SEC company list returned an unexpected answer.');
  const up = t.toUpperCase().replace(/[^A-Z0-9.\-]/g, '');
  // "CB (Chubb Ltd)" and "Chubb Ltd (CB)": a ticker and a name together. Used only when both point to the same company.
  const both = /^([^()]{1,80}?)\s*\(([^()]{1,80})\)$/.exec(t);
  if (both) for (const [tick, name] of [[both[1], both[2]], [both[2], both[1]]]) {
    const c = list.find(x => String(x.ticker).toUpperCase() === tick.trim().toUpperCase().replace(/^(NYSE|NASDAQ)\s*:\s*/, ''));
    if (c && core(name) && (core(c.title).startsWith(core(name)) || core(name).startsWith(core(c.title)))) return { cik: c.cik_str, name: c.title, via: `ticker ${c.ticker}` };
  }
  const byTicker = list.filter(c => String(c.ticker).toUpperCase() === up);
  if (byTicker.length === 1 && /^[A-Za-z.\-]{1,6}$/.test(t)) return { cik: byTicker[0].cik_str, name: byTicker[0].title, via: `ticker ${byTicker[0].ticker}` };
  let key = core(t);
  if (!key) throw new AnswerError(404, `No company matches "${t}".`);
  if (!list.some(c => core(c.title) === key)) {
    const trimmed = key.replace(/\b(has|have|did|does|do|is|was|what|when|which|whether|its|their|filed|file|filing|filings|check|on|sec|edgar|with|in|for|latest|recent|report|reports|disclose|disclosed|about)\b/g, ' ').replace(/\s+/g, ' ').trim();
    if (trimmed && trimmed !== key) {
      const tk = trimmed.toUpperCase();
      const tick = list.filter(c => String(c.ticker).toUpperCase() === tk);
      if (tick.length === 1) return { cik: tick[0].cik_str, name: tick[0].title, via: `ticker ${tick[0].ticker}` };
      key = trimmed;
    }
  }
  let hits = list.filter(c => core(c.title) === key); const exact = hits.length > 0;
  if (!hits.length) hits = list.filter(c => core(c.title).startsWith(key + ' ') || key.startsWith(core(c.title) + ' ') && core(c.title).length > 3);
  const byCik = new Map();
  for (const h of hits) if (!byCik.has(h.cik_str)) byCik.set(h.cik_str, h);
  const uniq = [...byCik.values()];
  if (uniq.length === 1) return { cik: uniq[0].cik_str, name: uniq[0].title, via: 'company name' };
  // One name shared by a parent and a company or two spun out of it ("Honeywell"): the SEC lists companies largest first, so the
  // first is taken and the answer names the others. Two companies with the very same name are still asked about.
  if (!exact && uniq.length > 1 && uniq.length < 4 && key.length > 4) return { cik: uniq[0].cik_str, name: uniq[0].title, via: 'company name', assumed: `This is about ${uniq[0].title} (${uniq[0].ticker}), the first of ${uniq.length} SEC companies whose names begin that way; the other${uniq.length > 2 ? 's are' : ' is'} ${uniq.slice(1).map(c => `${c.title} (${c.ticker})`).join(' and ')}.` };
  if (uniq.length > 1) throw new AnswerError(422, `"${t}" matches more than one SEC registrant. Name the exact company or give its ticker.`, { options: uniq.slice(0, 8).map(c => ({ name: c.title, ticker: c.ticker, cik: c.cik_str })) });
  if (byTicker.length) return { cik: byTicker[0].cik_str, name: byTicker[0].title, via: `ticker ${byTicker[0].ticker}` };
  throw new AnswerError(404, `No SEC-listed company matches "${t}". This miner covers companies on the SEC's company list; ask with the exact name, ticker or CIK.`);
}

// --- filings ----------------------------------------------------------------------------------

function rows(block) {
  const f = block || {};
  const n = (f.accessionNumber || []).length;
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push({
      accession: f.accessionNumber[i], form: f.form?.[i], filed: f.filingDate?.[i], accepted: f.acceptanceDateTime?.[i] || null,
      report_date: f.reportDate?.[i] || null, doc: f.primaryDocument?.[i] || null, desc: f.primaryDocDescription?.[i] || null, items: f.items?.[i] || null,
    });
  }
  return out;
}

async function incidentIn(url) { // only the finding is kept, not the page
  const hit = cache.get(url); if (hit) return hit.body;
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html' }, signal: AbortSignal.timeout(3000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const body = findIncident((await r.text()).slice(0, 3e6)); cache.set(url, { at: Date.now(), body }); return body;
}

async function allFilings(cik, from) {
  const main = await getJson(`${SUBMISSIONS}CIK${pad(cik)}.json`, 5 * 60000, 'SEC EDGAR');
  if (!main || !main.filings) throw new AnswerError(502, 'SEC EDGAR returned an unexpected answer.');
  let list = rows(main.filings.recent);
  // Older filings live in archive pages; read only those that overlap the asked period.
  const extra = (main.filings.files || []).filter(f => from == null || !f.filingTo || Date.parse(f.filingTo) >= from);
  for (const f of extra.slice(0, 4)) {
    try { list = list.concat(rows(await getJson(`${SUBMISSIONS}${f.name}`, 5 * 60000, 'SEC EDGAR archive page'))); } catch { /* the recent list still answers */ }
  }
  return { name: main.name, cik: String(main.cik).replace(/^0+/, ''), tickers: main.tickers || [], list, truncated: extra.length > 4 };
}

const docUrl = (cik, r) => `https://www.sec.gov/Archives/edgar/data/${cik}/${r.accession.replace(/-/g, '')}/${r.doc || ''}`.replace(/\/$/, '');

async function answer(params) {
  const entRaw = String(params.entity || params.company || '').trim();
  const perRaw = String(params.period || '').trim();
  if (!entRaw) throw new AnswerError(400, 'entity is required: a company name, ticker or CIK, optionally with the form type ("Tesla 10-Q").');
  if (perRaw.length > 128) throw new AnswerError(400, 'period must be at most 128 characters.');
  const fromEnt = pullForm(entRaw), fromPer = pullForm(perRaw);
  const form = String(params.form || '').trim().toUpperCase() || fromEnt.form || fromPer.form;
  const amended = fromEnt.amended || fromPer.amended;
  let per = null, periodNote = '';
  try { per = parsePeriod(fromPer.rest || ''); }
  catch { periodNote = ` The period "${perRaw}" could not be read as a date, so the latest filing is given.`; }
  const who = await resolveEntity(fromEnt.rest || entRaw);
  const data = await allFilings(who.cik, per ? per.from : null);

  const sorted = data.list.filter(r => r.accession && r.form && r.filed).sort((a, b) => (b.accepted || b.filed).localeCompare(a.accepted || a.filed));
  let matched = sorted.filter(r => formMatches(r.form, form, amended));
  let windowText;
  // "The Q3 10-Q" means the report that covers Q3, which is filed weeks later. So for periodic
  // reports a quarter, month or year is matched against the period the report covers; for every
  // other form, and for explicit dates, it is matched against the filing date.
  const byReport = !!per && per.kind === 'span' && ['10-K', '10-Q', '20-F', '40-F'].includes(form);
  if (per) {
    matched = matched.filter(r => { const t = Date.parse((byReport && r.report_date ? r.report_date : r.filed) + 'T00:00:00Z'); return t >= per.from && t <= per.to; });
    windowText = byReport ? `${per.label}, matched by the period each report covers` : per.kind === 'span' ? `${per.label}, matched by filing date` : per.label;
    // No form named: a statutory-filing question means the major reports (10-K, 10-Q, 8-K and the
    // like). Debt-pricing supplements, insider Form 4s and other routine notices would drown them
    // (a bank files thousands of 424B2s a month), so they are left out when any major report exists.
    if (!form) {
      const major = matched.filter(r => MAJOR.has(r.form));
      if (major.length) { matched = major; windowText += ' (major reports only; insider and routine notices left out)'; }
    }
  } else if (form) {
    matched = matched.slice(0, 1); windowText = 'the latest one on record';
  } else {
    // No form and no period: the major reports of the last 90 days (insider Form 4s and similar
    // routine notices left out), or the latest major report if there is none in that window.
    const to = Date.now(), from = to - DEFAULT_DAYS * DAY;
    const major = matched.filter(r => MAJOR.has(r.form));
    const recent = major.filter(r => Date.parse(r.filed + 'T00:00:00Z') >= from);
    matched = recent.length ? recent : major.slice(0, 1);
    windowText = recent.length ? `the last ${DEFAULT_DAYS} days (major reports only; insider and routine notices left out)` : 'the latest major report on record';
  }
  const filings = matched.slice(0, MAX_LISTED).map(r => ({
    form: r.form, filing_date: r.filed, accepted: r.accepted ? iso(r.accepted) : null, report_date: r.report_date || null,
    accession_number: r.accession, description: r.desc || null, items: r.items || null, url: docUrl(data.cik, r),
    index_url: `https://www.sec.gov/Archives/edgar/data/${data.cik}/${r.accession.replace(/-/g, '')}/`,
  }));
  // What the filings say: 8-K items in plain words; for the newest two periodic reports, the key
  // figures from the filing's own XBRL data (revenue, gross profit and margin, net income, EPS, cash).
  let readFigures = 0;
  const vague = filings.filter(f => /^8-K/.test(f.form) && /\b[78]\.01\b/.test(f.items || '') && !/\b1\.05\b/.test(f.items)).slice(0, 4);
  await Promise.all(vague.map(async f => { try { f.incident = await incidentIn(f.url); f.incident_checked = true; } catch { f.incident_checked = false; } }));
  for (const f of filings) {
    if (/^8-K/.test(f.form) && f.items) f.item_meanings = itemMeanings(f.items).map(i => (f.incident && /^[78]\.01$/.test(i.item) && !(i.item === '7.01' && /\b8\.01\b/.test(f.items)) ? { ...i, meaning: `${i.meaning}: a cybersecurity incident${f.incident.date ? ` (${f.incident.date})` : ''}; reported here and not under Item 1.05` } : i));
    if (PERIODIC.includes(f.form) && readFigures < 2) { f.key_figures = await keyFigures(data.cik, f); readFigures++; }
    f.summary = filingSummary(f);
  }
  const label = `${form ? form + (amended ? '/A' : '') + ' filings' : 'filings'}`;
  const count = matched.length;
  const newest = filings[0];
  return {
    entity: data.name,
    cik: data.cik,
    tickers: data.tickers,
    filing_count: count,
    filings,
    urls: filings.map(f => f.url),
    form: form || null,
    period: per ? { from: ymd(per.from), to: ymd(per.to), label: per.label, matched_by: byReport ? 'report_period' : 'filing_date' } : null,
    truncated: count > MAX_LISTED,
    source_url: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${data.cik}&type=${encodeURIComponent(form || '')}&dateb=&owner=include&count=40`,
    summary: count ? filings.slice(0, 5).map(f => f.summary).join(' ') : null,
    sources: ['SEC EDGAR submissions (data.sec.gov)', 'SEC XBRL company facts (data.sec.gov/api/xbrl)', 'SEC company list (sec.gov/files/company_tickers.json)'],
    verdict: count ? 'found' : 'none_in_period',
    confidence: who.assumed ? 0.8 : 1,
    ...(who.assumed && { assumed: who.assumed }),
    reason: count
      ? `Yes. ${data.name} has ${count} ${label} on SEC EDGAR for ${windowText}. The newest: ${newest.summary} Link: ${newest.url}.${count > MAX_LISTED ? ` Only the newest ${MAX_LISTED} are listed.` : ''}${data.truncated ? ' Some older archive pages were not read.' : ''}${periodNote}`
      : `No. SEC EDGAR lists no ${label} for ${data.name} in ${windowText}. That is the register's answer, not a failure to look.${periodNote}`,
    checked_at: iso(new Date()),
  };
}

// The short answer Telegraph reads (/api/sec-brief): plain words first, then the scored fields as single lines.
// The full answer, with every figure and its XBRL source, stays at /api/sec-filings.
const SITE = 'https://telegraph-provider.vercel.app';
// EDGAR dates its own acceptance stamps in US Eastern time, so an evening filing can already be the next day in UTC.
function clock(t) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(t)).map(x => [x.type, x.value]));
  const day = `${p.year}-${p.month}-${p.day}`, utc = t.slice(0, 10);
  return `${day} at ${p.hour}:${p.minute} US Eastern time (${utc === day ? '' : utc + ' '}${t.slice(11, 16)} UTC)`;
}
function brief(a, params = {}) {
  const [f, ...older] = a.filings, name = a.entity, form = a.form, dated = !!a.period;
  const what = x => /^8-K/.test(x.form) && x.item_meanings?.length ? x.item_meanings.filter(i => i.item !== '9.01' || x.item_meanings.length === 1).map(i => `Item ${i.item}, ${i.meaning}`).join('; ') : '';
  let text;
  if (!f) text = `No. SEC EDGAR lists no ${form ? form + ' ' : ''}filing by ${name}${dated ? ` for ${a.period.label}` : ''}.`;
  else {
    const latest = !dated || a.period.to >= a.checked_at.slice(0, 10) ? 'latest ' : '';
    text = `Yes. ${name} filed its ${latest}${f.form} on ${f.filing_date}${f.accepted ? `; SEC EDGAR accepted it on ${clock(f.accepted)}` : ''}.${f.report_date && PERIODIC.includes(f.form) ? ` It covers the period ending ${f.report_date}.` : ''}`;
    if (what(f)) text += ` It reports: ${what(f)}.`;
    const fig = figuresText(f.key_figures);
    if (fig) text += ` ${fig}`;
    if (a.filing_count > 1) text += ` EDGAR lists ${a.filing_count} ${form ? form + ' filings' : 'major filings'} for ${dated ? a.period.label : 'the last 90 days'}.`;
  }
  const note = / The period "[^"]*" could not be read as a date[^.]*\./.exec(a.reason);
  if (note) text += note[0];
  if (a.assumed) text += ` ${a.assumed}`;
  const line = x => `${x.filing_date} ${x.form}${what(x) ? `: ${what(x)}` : x.report_date && PERIODIC.includes(x.form) ? ` for the period ending ${x.report_date}` : ''}`;
  const top = f ? [f, ...older.slice(0, 4)] : [];
  // The newest line repeats the key facts, in case a reader is given only the scored fields and not the sentence above.
  const lead = f ? `${line(f)}${f.accepted ? `, accepted by SEC EDGAR on ${clock(f.accepted)}` : ''}${/^It reports /.test(figuresText(f.key_figures)) ? `. ${figuresText(f.key_figures)}` : ''}` : null;
  return {
    answer: text, entity: name, filing_count: a.filing_count, filings: top.map((x, i) => (i ? line(x) : lead)), urls: top.map(x => x.url),
    ticker: a.tickers[0] || 'none listed', form: form || 'all major forms', period: a.period ? a.period.label : 'latest',
    verdict: a.verdict, confidence: a.confidence, source: 'SEC EDGAR', checked_at: a.checked_at,
    full_answer: `${SITE}/api/sec-filings?${new URLSearchParams(Object.entries(params).filter(([k]) => ['entity', 'company', 'period', 'form'].includes(k)))}`,
  };
}

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const params = Object.fromEntries(url.searchParams.entries());
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('access-control-allow-origin', '*');
  try {
    const out = await answer(params);
    console.log('[sec-q] ' + JSON.stringify(params) + ' -> 200 count=' + out.filing_count + ' entity=' + out.entity + ' reason=' + String(out.reason || '').slice(0, 200));
    res.statusCode = 200;
    res.end(JSON.stringify(/sec-brief/.test(url.pathname) || params.view === 'brief' ? brief(out, params) : out));
  } catch (e) {
    const status = e instanceof AnswerError ? e.status : 500;
    console.log('[sec-q] ' + JSON.stringify(params) + ' -> ' + status + ' ' + e.message);
    res.statusCode = status;
    res.end(JSON.stringify({ verdict: status === 422 ? 'ambiguous' : 'not_found', confidence: 0, error: e.message, reason: e.message, ...(e.extra || {}), checked_at: iso(new Date()) }));
  }
}

export { findIncident, answer, brief, parsePeriod, pullForm, resolveEntity, formMatches, core, AnswerError, cache, pickFact, itemMeanings };
