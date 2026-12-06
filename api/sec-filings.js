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
  if (!s || /^(latest|current|now|most recent|recent)$/.test(s)) return null;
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
  const byTicker = list.filter(c => String(c.ticker).toUpperCase() === up);
  if (byTicker.length === 1 && /^[A-Za-z.\-]{1,6}$/.test(t)) return { cik: byTicker[0].cik_str, name: byTicker[0].title, via: `ticker ${byTicker[0].ticker}` };
  const key = core(t);
  if (!key) throw new AnswerError(404, `No company matches "${t}".`);
  let hits = list.filter(c => core(c.title) === key);
  if (!hits.length) hits = list.filter(c => core(c.title).startsWith(key + ' ') || key.startsWith(core(c.title) + ' ') && core(c.title).length > 3);
  const byCik = new Map();
  for (const h of hits) if (!byCik.has(h.cik_str)) byCik.set(h.cik_str, h);
  const uniq = [...byCik.values()];
  if (uniq.length === 1) return { cik: uniq[0].cik_str, name: uniq[0].title, via: 'company name' };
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
  const per = parsePeriod(fromPer.rest || '');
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
  } else if (form) {
    matched = matched.slice(0, 1); windowText = 'the latest one on record';
  } else {
    const to = Date.now(), from = to - DEFAULT_DAYS * DAY;
    matched = matched.filter(r => Date.parse(r.filed + 'T00:00:00Z') >= from);
    windowText = `the last ${DEFAULT_DAYS} days (no period was given)`;
  }
  const filings = matched.slice(0, MAX_LISTED).map(r => ({
    form: r.form, filing_date: r.filed, accepted: r.accepted ? iso(r.accepted) : null, report_date: r.report_date || null,
    accession_number: r.accession, description: r.desc || null, items: r.items || null, url: docUrl(data.cik, r),
  }));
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
    sources: ['SEC EDGAR submissions (data.sec.gov)', 'SEC company list (sec.gov/files/company_tickers.json)'],
    verdict: count ? 'found' : 'none_in_period',
    confidence: 1,
    reason: count
      ? `${data.name} has ${count} ${label} on EDGAR for ${windowText}. The newest is a ${newest.form} filed ${newest.filing_date}${newest.accepted ? ` and accepted ${newest.accepted}` : ''}${newest.report_date ? `, for the period ending ${newest.report_date}` : ''}.${count > MAX_LISTED ? ` Only the newest ${MAX_LISTED} are listed.` : ''}${data.truncated ? ' Some older archive pages were not read.' : ''}`
      : `EDGAR lists no ${label} for ${data.name} in ${windowText}. That is the register's answer, not a failure to look.`,
    checked_at: iso(new Date()),
  };
}

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const params = Object.fromEntries(url.searchParams.entries());
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('access-control-allow-origin', '*');
  try {
    res.statusCode = 200;
    res.end(JSON.stringify(await answer(params)));
  } catch (e) {
    const status = e instanceof AnswerError ? e.status : 500;
    res.statusCode = status;
    res.end(JSON.stringify({ verdict: status === 422 ? 'ambiguous' : 'not_found', confidence: 0, error: e.message, reason: e.message, ...(e.extra || {}), checked_at: iso(new Date()) }));
  }
}

export { answer, parsePeriod, pullForm, resolveEntity, formMatches, core, AnswerError, cache };
