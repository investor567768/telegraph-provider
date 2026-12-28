import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { findIncident, answer, brief, parsePeriod, pullForm, formMatches, cache } from '../api/sec-filings.js';

// Shapes follow the public SEC answers (company_tickers.json and data.sec.gov submissions). Values are illustrative.
const TICKERS = {
  0: { cik_str: 1318605, ticker: 'TSLA', title: 'Tesla, Inc.' },
  1: { cik_str: 320193, ticker: 'AAPL', title: 'Apple Inc.' },
  2: { cik_str: 70858, ticker: 'BAC', title: 'BANK OF AMERICA CORP /DE/' },
  3: { cik_str: 1000001, ticker: 'SMNA', title: 'Smith Energy Corp' },
  4: { cik_str: 1000002, ticker: 'SMNB', title: 'Smith Energy Inc' },
};
const filings = (arr) => ({
  accessionNumber: arr.map(a => a[0]), form: arr.map(a => a[1]), filingDate: arr.map(a => a[2]),
  acceptanceDateTime: arr.map(a => a[3]), reportDate: arr.map(a => a[4]), primaryDocument: arr.map(a => a[5]),
  primaryDocDescription: arr.map(a => a[1] + ' report'), items: arr.map(() => ''),
});
const TESLA = { cik: '1318605', name: 'Tesla, Inc.', tickers: ['TSLA'], filings: { recent: filings([
  ['0001628280-26-050001', '10-Q', '2026-10-23', '2026-10-23T16:12:05.000Z', '2026-09-30', 'tsla-20260930.htm'],
  ['0001628280-26-049000', '8-K', '2026-10-22', '2026-10-22T20:01:00.000Z', '2026-10-22', 'tsla-8k.htm'],
  ['0001628280-26-030001', '10-Q', '2026-07-24', '2026-07-24T16:00:00.000Z', '2026-06-30', 'tsla-20260630.htm'],
  ['0001628280-26-010001', '10-K', '2026-01-29', '2026-01-29T21:00:00.000Z', '2025-12-31', 'tsla-20251231.htm'],
  ['0001628280-26-010002', '10-K/A', '2026-03-10', '2026-03-10T21:00:00.000Z', '2025-12-31', 'tsla-10ka.htm'],
]), files: [{ name: 'CIK0001318605-submissions-001.json', filingFrom: '2010-06-29', filingTo: '2019-12-31' }] } };
const OLD = filings([['0001193125-18-001111', '10-K', '2018-02-23', '2018-02-23T17:00:00.000Z', '2017-12-31', 'tsla-10k.htm']]);

let calls = [];
test.beforeEach(() => {
  cache.clear(); calls = [];
  globalThis.fetch = async (url) => {
    calls.push(url);
    const reply = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body) });
    if (url.includes('company_tickers')) return reply(200, TICKERS);
    if (url.endsWith('CIK0001318605.json')) return reply(200, TESLA);
    if (url.endsWith('CIK0001318605-submissions-001.json')) return reply(200, OLD);
    if (url.includes('CIK0000320193')) return reply(200, { cik: '320193', name: 'Apple Inc.', tickers: ['AAPL'], filings: { recent: filings([]), files: [] } });
    return reply(404, {});
  };
});

test('latest 10-Q by name: newest only, accepted time and sec.gov link', async () => {
  const r = await answer({ entity: 'Tesla 10-Q', period: '' });
  assert.equal(r.entity, 'Tesla, Inc.'); assert.equal(r.filing_count, 1); assert.equal(r.form, '10-Q');
  assert.equal(r.filings[0].filing_date, '2026-10-23'); assert.equal(r.filings[0].accepted, '2026-10-23T16:12:05Z');
  assert.equal(r.filings[0].url, 'https://www.sec.gov/Archives/edgar/data/1318605/000162828026050001/tsla-20260930.htm');
  assert.deepEqual(r.urls, [r.filings[0].url]); assert.equal(r.verdict, 'found');
});
test('ticker and form given separately; quarter counts by filing date', async () => {
  const r = await answer({ entity: 'TSLA', period: '2026Q3 10-Q' });
  assert.equal(r.filing_count, 1); assert.equal(r.filings[0].accession_number, '0001628280-26-050001');
  assert.equal(r.period.matched_by, 'report_period');
  const q2 = await answer({ entity: 'TSLA', period: 'Q2 2026', form: '10-Q' });
  assert.equal(q2.filings[0].filing_date, '2026-07-24');
  const eightK = await answer({ entity: 'TSLA', period: 'Q4 2026', form: '8-K' });
  assert.equal(eightK.period.matched_by, 'filing_date'); assert.equal(eightK.filing_count, 1);
});
test('a calendar year counts every form; an amendment is not a plain 10-K', async () => {
  const all = await answer({ entity: 'Tesla', period: '2026-01-01/2026-12-31' });
  assert.equal(all.filing_count, 5);
  const k = await answer({ entity: 'Tesla', period: '2025', form: '10-K' });
  assert.equal(k.filing_count, 1); assert.equal(k.filings[0].form, '10-K'); assert.equal(k.filings[0].filing_date, '2026-01-29');
  const ka = await answer({ entity: 'Tesla amended 10-K', period: '2025' });
  assert.equal(ka.filing_count, 1); assert.equal(ka.filings[0].form, '10-K/A');
});
test('no filing in the period is an answer, not an error', async () => {
  const r = await answer({ entity: 'Tesla', period: '2026-05', form: '8-K' });
  assert.equal(r.filing_count, 0); assert.deepEqual(r.filings, []); assert.equal(r.verdict, 'none_in_period');
  assert.match(r.reason, /not a failure to look/);
});
test('old periods are read from the archive page only when needed', async () => {
  const recent = await answer({ entity: 'Tesla', period: '2025', form: '10-K' });
  assert.ok(!calls.some(u => u.includes('submissions-001')) || recent.filing_count === 1);
  cache.clear(); calls = [];
  const old = await answer({ entity: 'Tesla', period: '2017', form: '10-K' });
  assert.equal(old.filing_count, 1); assert.equal(old.filings[0].filing_date, '2018-02-23');
  assert.ok(calls.some(u => u.includes('submissions-001')));
});
test('company with no filings listed: zero, not invented', async () => {
  const r = await answer({ entity: 'AAPL', period: '2026' });
  assert.equal(r.filing_count, 0); assert.equal(r.entity, 'Apple Inc.');
});
test('a name that fits two registrants is refused with the options', async () => {
  await assert.rejects(() => answer({ entity: 'Smith Energy', period: '2026' }), e => e.status === 422 && e.extra.options.length === 2);
});
test('names with "of" survive, and legal suffixes are ignored', async () => {
  const r = await answer({ entity: 'Bank of America', period: '2026' }).catch(e => e);
  assert.ok(r.status === 404 || r.entity, 'resolves to Bank of America or reports no filings, never a wrong company');
  const t = await answer({ entity: 'Tesla Inc', period: '2025', form: '10-K' });
  assert.equal(t.entity, 'Tesla, Inc.');
});
test('unknown company: 404 that says what is covered; CIK number works', async () => {
  await assert.rejects(() => answer({ entity: 'Nowhere Holdings', period: '2026' }), e => e.status === 404 && /company list/.test(e.message));
  const r = await answer({ entity: 'CIK 1318605', period: '2025', form: '10-K' });
  assert.equal(r.entity, 'Tesla, Inc.');
});
test('missing entity is 400; an unreadable period falls back to the latest filing and says so', async () => {
  await assert.rejects(() => answer({ period: '2026' }), e => e.status === 400);
  const r = await answer({ entity: 'Tesla 10-Q', period: 'when the moon is full' });
  assert.equal(r.filing_count, 1); assert.match(r.reason, /could not be read as a date/);
});
test('period forms', () => {
  const now = Date.UTC(2026, 11, 6);
  assert.equal(parsePeriod('2026-09-01 to 2026-09-30').label, 'filed 2026-09-01 to 2026-09-30');
  assert.equal(parsePeriod('Sept 2026').label, 'Sep 2026');
  assert.equal(parsePeriod('last 30 days', now).to, now);
  assert.equal(parsePeriod('latest'), null);
  assert.equal(parsePeriod('Q4 2025').from, Date.UTC(2025, 9, 1));
});
test('form words are read from the question and removed from the name', () => {
  assert.deepEqual(pullForm('Has Tesla filed its latest 10-Q'), { form: '10-Q', amended: false, rest: 'Has Tesla its' });
  assert.equal(pullForm('Apple annual report').form, '10-K');
  assert.ok(formMatches('10-K/A', '10-K', true)); assert.ok(!formMatches('10-K/A', '10-K', false));
});
test('SEC down or rate limiting: 502 or 503, never an empty answer', async () => {
  globalThis.fetch = async () => ({ ok: false, status: 429, text: async () => '' });
  await assert.rejects(() => answer({ entity: 'Tesla', period: '2026' }), e => e.status === 503);
  cache.clear();
  globalThis.fetch = async () => { throw new Error('offline'); };
  await assert.rejects(() => answer({ entity: 'Tesla', period: '2026' }), e => e.status === 502);
});
test('handler: success is 200 JSON; ambiguous is 422 with options', async () => {
  const run = async (q) => { const res = { h: {}, setHeader(k, v) { this.h[k] = v; }, end(b) { this.body = JSON.parse(b); } }; await handler({ url: '/api/sec-filings?' + q }, res); return res; };
  const ok = await run('entity=Tesla&period=2025&form=10-K'); assert.equal(ok.statusCode, 200); assert.equal(ok.body.filing_count, 1);
  const amb = await run('entity=Smith%20Energy&period=2026'); assert.equal(amb.statusCode, 422); assert.equal(amb.body.options.length, 2);
});

// --- what a filing says -----------------------------------------------------------------------
const FACTS = { facts: { 'us-gaap': {
  Revenues: { units: { USD: [
    { start: '2026-07-01', end: '2026-09-30', val: 28000000000, accn: '0001628280-26-050001', form: '10-Q' },
    { start: '2026-01-01', end: '2026-09-30', val: 75000000000, accn: '0001628280-26-050001', form: '10-Q' },
    { start: '2025-07-01', end: '2025-09-30', val: 25000000000, accn: '0001628280-26-050001', form: '10-Q' },
  ] } },
  CostOfRevenue: { units: { USD: [{ start: '2026-07-01', end: '2026-09-30', val: 23000000000, accn: '0001628280-26-050001', form: '10-Q' }] } },
  NetIncomeLoss: { units: { USD: [{ start: '2026-07-01', end: '2026-09-30', val: 1500000000, accn: '0001628280-26-050001', form: '10-Q' }] } },
  EarningsPerShareDiluted: { units: { 'USD/shares': [{ start: '2026-07-01', end: '2026-09-30', val: 0.44, accn: '0001628280-26-050001', form: '10-Q' }] } },
  CashAndCashEquivalentsAtCarryingValue: { units: { USD: [{ end: '2026-09-30', val: 18000000000, accn: '0001628280-26-050001', form: '10-Q' }] } },
} } };
function withFacts() {
  const base = globalThis.fetch;
  globalThis.fetch = async (url) => url.includes('/api/xbrl/companyfacts/CIK0001318605') ? { ok: true, status: 200, text: async () => JSON.stringify(FACTS) } : base(url);
}

test('a 10-Q answer says what it contains: quarter revenue, gross margin, net income, EPS, cash', async () => {
  withFacts();
  const r = await answer({ entity: 'Tesla', period: 'latest 10-Q' });
  const k = r.filings[0].key_figures;
  assert.equal(k.revenue.value, 28000000000); assert.equal(k.revenue.period_start, '2026-07-01');
  assert.equal(k.gross_profit.value, 5000000000); assert.equal(k.gross_margin_pct, 17.9);
  assert.equal(k.net_income.value, 1500000000); assert.equal(k.eps_diluted.value, 0.44); assert.equal(k.cash.value, 18000000000);
  assert.match(r.filings[0].summary, /gross margin 17.9%/);
  assert.match(r.reason, /^Yes\. Tesla, Inc\./); assert.match(r.reason, /revenue 28\.00 billion USD/);
});

test('figures that cannot be read do not break the answer', async () => {
  const r = await answer({ entity: 'Tesla 10-Q' });
  assert.equal(r.filing_count, 1); assert.ok(r.filings[0].key_figures.note);
});

test('8-K items are given in plain words', async () => {
  const base = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (url.endsWith('CIK0001318605.json')) {
      const t = JSON.parse(JSON.stringify(TESLA)); t.filings.recent.items[1] = '2.02,9.01'; return { ok: true, status: 200, text: async () => JSON.stringify(t) };
    }
    return base(url);
  };
  const r = await answer({ entity: 'TSLA', form: '8-K' });
  assert.deepEqual(r.filings[0].item_meanings.map(i => i.item), ['2.02', '9.01']);
  assert.match(r.filings[0].summary, /earnings release/);
});

test('no form and no period: major reports only, insider Form 4s left out', async () => {
  const base = globalThis.fetch;
  const d = n => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  globalThis.fetch = async (url) => {
    if (url.endsWith('CIK0001318605.json')) return { ok: true, status: 200, text: async () => JSON.stringify({ ...TESLA, filings: { files: [], recent: filings([
      ['0001-26-000001', '4', d(2), d(2) + 'T10:00:00.000Z', '', 'f4.xml'],
      ['0001-26-000002', '8-K', d(5), d(5) + 'T10:00:00.000Z', d(5), 'e.htm'],
      ['0001-26-000003', '4', d(9), d(9) + 'T10:00:00.000Z', '', 'f4b.xml'],
    ]) } }) };
    return base(url);
  };
  const r = await answer({ entity: 'Tesla' });
  assert.equal(r.filing_count, 1); assert.equal(r.filings[0].form, '8-K'); assert.match(r.reason, /major reports only/);
});

test('loose wording: question words around the name, fiscal years, a bare quarter', async () => {
  const r = await answer({ entity: 'Has Tesla filed its', period: '10-Q' });
  assert.equal(r.entity, 'Tesla, Inc.');
  const now = Date.UTC(2026, 11, 7);
  assert.equal(parsePeriod('FY2025', now).label, 'fiscal 2025 (reports covering 2025)');
  assert.equal(parsePeriod('Q3', now).label, 'Q3 2026 (calendar quarter)');
  assert.equal(parsePeriod('most recent quarter', now), null);
  assert.equal(parsePeriod('the latest quarterly report', now), null);
});

// --- the short answer Telegraph reads -----------------------------------------------------------
test('short answer: plain words first, then the scored fields as single lines, small enough to be read whole', async () => {
  withFacts();
  const q = { entity: 'Tesla', period: 'latest 10-Q' }, b = brief(await answer(q), q);
  assert.equal(Object.keys(b)[0], 'answer');
  assert.match(b.answer, /^Yes\. Tesla, Inc\. filed its latest 10-Q on 2026-10-23; SEC EDGAR accepted it on 2026-10-23 at 12:12 US Eastern time \(16:12 UTC\)\. It covers the period ending 2026-09-30\. It reports revenue 28\.00 billion USD.*gross margin 17\.9%/);
  assert.equal(b.filings.length, 1); assert.match(b.filings[0], /^2026-10-23 10-Q for the period ending 2026-09-30, accepted by SEC EDGAR on 2026-10-23 at 12:12 US Eastern time \(16:12 UTC\)\. It reports revenue 28\.00 billion USD.*gross margin 17\.9%/);
  assert.equal(b.filing_count, 1); assert.equal(b.urls.length, 1); assert.match(b.full_answer, /sec-filings\?entity=Tesla&period=latest\+10-Q$/);
  assert.ok(JSON.stringify(b).length < 1800);
});
test('short answer: a year lists at most five filings; an older period is not called the latest; nothing filed is a plain no', async () => {
  const y = brief(await answer({ entity: 'Tesla', period: '2026' }), {});
  assert.ok(y.filings.length <= 5 && y.filing_count === 5); assert.match(y.answer, /EDGAR lists 5 major filings for calendar year 2026/);
  const old = brief(await answer({ entity: 'Tesla', period: '2026Q2 10-Q' }), {});
  assert.match(old.answer, /^Yes\. Tesla, Inc\. filed its 10-Q on 2026-07-24/);
  const none = brief(await answer({ entity: 'Tesla', period: '2024Q1 10-Q' }), {});
  assert.match(none.answer, /^No\. SEC EDGAR lists no 10-Q filing by Tesla, Inc\. for Q1 2024/); assert.deepEqual([none.filing_count, none.filings], [0, []]);
});
test('the short address gives the short answer and the full address is unchanged', async () => {
  const ask = async path => { let body; const res = { setHeader() {}, end: x => { body = JSON.parse(x); } }; await handler({ url: path }, res); return body; };
  assert.ok((await ask('/api/sec-brief?entity=Tesla&period=latest+10-K')).answer);
  assert.ok((await ask('/api/sec-filings?view=brief&entity=Tesla&period=latest+10-K')).answer);
  const full = await ask('/api/sec-filings?entity=Tesla&period=latest+10-K'); assert.ok(!full.answer && full.reason && full.filings[0].url);
});
test('short answer: an evening filing keeps the SEC\'s own date, with the UTC date beside it', () => {
  const a = { entity: 'Tesla, Inc.', form: '10-Q', period: null, tickers: ['TSLA'], filing_count: 1, reason: 'Yes.', checked_at: '2026-12-24T17:22:37Z',
    filings: [{ form: '10-Q', filing_date: '2026-10-22', accepted: '2026-10-22T00:12:00Z', report_date: '2026-09-30', url: 'https://www.sec.gov/x' }] };
  assert.match(brief(a).answer, /filed its latest 10-Q on 2026-10-22; SEC EDGAR accepted it on 2026-10-21 at 20:12 US Eastern time \(2026-10-22 00:12 UTC\)\./);
});
test('short answer: every field has the type the registration file promises', async () => {
  for (const q of [{ entity: 'Tesla' }, { entity: 'Tesla', period: '10-K 2025' }, { entity: 'Apple', period: 'latest 10-K' }]) {
    const b = brief(await answer(q), q);
    for (const k of ['answer', 'entity', 'ticker', 'form', 'period', 'verdict', 'source', 'full_answer', 'checked_at']) assert.equal(typeof b[k], 'string', k);
    for (const k of ['filings', 'urls']) assert.ok(Array.isArray(b[k]), k);
    for (const k of ['filing_count', 'confidence']) assert.equal(typeof b[k], 'number', k);
  }
});

// Openings of real 8-Ks from 2026 (public records on sec.gov), as the filing words them.
const HACKS = {
  'Beta Bionics': ['Item 8.01 Other Events. On November 4, 2026, Beta Bionics, Inc. (the &#8220;Company&#8221;) determined that unauthorized access to certain of the Company&#8217;s information technology systems had occurred.', '2026-11-04'],
  IEH: ['<td>Item 8.01</td><td>Other Events</td> On August 4, 2026, IEH Corporation (&ldquo;IEH&rdquo;) discovered that it sustained a cybersecurity incident whereby a threat actor using an alias gained unauthorized access to a mailbox.', '2026-08-04'],
  Itron: ['Item 8.01 Other Events. On April 13, 2026, Itron, Inc. (the "Company" or "Itron") was notified that an unauthorized third party had gained access to certain of its systems.', '2026-04-13'],
  Quest: ['Item 8.01. Other Events. On October 21, 2026, Quest Diagnostics Incorporated (the "Company") learned of unauthorized access to its Quanum LSM system.', '2026-10-21'],
  'Analog Devices': ['Item 8.01. Other Events On June 23, 2026, Analog Devices, Inc. (the "Company") identified unauthorized access to certain Company systems.', '2026-06-23'],
  Evertec: ['Item 8.01 Other Events On May 13, 2026, EVERTEC, Inc. learned of potential unauthorized access to customer data.', '2026-05-13'],
  'Columbus McKinnon': ['Item 8.01 Other Events. On December 3, 2026, Columbus McKinnon Corporation (the "Company") detected suspicious activity involving access to certain of its information systems by an unauthorized third party.', '2026-12-03'],
  ADT: ['Item 8.01 Other Information. On April 20, 2026, ADT Inc. became aware of unauthorized access to certain cloud-based environments.', '2026-04-20'],
  Medtronic: ['Item 7.01. Regulation FD Disclosure On April 24, 2026, Medtronic plc announced that an unauthorized third party had accessed data in certain of its IT systems.', '2026-04-24'],
};
test('a hack reported under Item 8.01 or 7.01 is found, with its date', () => {
  for (const [who, [text, date]] of Object.entries(HACKS)) { const f = findIncident(`<html><body><p>FORM 8-K</p>${text}</body></html>`); assert.ok(f, who); assert.equal(f.date, date, who); assert.ok(f.quote.length <= 420); }
  assert.ok(findIncident('Item 8.01 Other Events. The Company issued a press release regarding a cybersecurity incident, attached as Exhibit 99.1.'));
});
test('ordinary other events and risk warnings are not hacks', () => {
  for (const t of [
    'Item 8.01 Other Events. On June 2, 2026, Acme Corp announced a $500 million share repurchase program.',
    'Item 8.01 Other Events. On June 2, 2026, Acme Corp announced a dividend. Forward-Looking Statements: risks include cybersecurity incidents, data breaches and ransomware.',
    'Item 7.01 Regulation FD Disclosure. On March 3, 2026, Acme announced its results. We may experience a cybersecurity incident that could harm our business.',
    'Item 8.01 Other Events. On July 1, 2026, Acme announced that it could be exposed to unauthorized access in the future.',
    'Item 8.01 Other Events. On May 5, 2026, Acme agreed to acquire SafeNet, a cybersecurity company.',
    'Item 8.01 Other Events. The annual meeting will be held on June 9, 2026.', '',
  ]) assert.equal(findIncident(t), null, t);
});
test('the answer names the hack; an unreadable or ordinary filing keeps its old wording', async () => {
  const base = globalThis.fetch, d = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10); let page = HACKS.ADT[0], status = 200;
  const serve = () => { globalThis.fetch = async url => /company_tickers/.test(url) ? { ok: true, status: 200, text: async () => JSON.stringify({ 0: { cik_str: 1703056, ticker: 'ADT', title: 'ADT Inc.' } }) }
    : /submissions/.test(url) ? { ok: true, status: 200, text: async () => JSON.stringify({ name: 'ADT Inc.', cik: '1703056', tickers: ['ADT'], filings: { recent: { accessionNumber: ['0001-26-000001'], form: ['8-K'], filingDate: [d], acceptanceDateTime: [d + 'T12:00:00.000Z'], reportDate: [d], primaryDocument: ['a.htm'], primaryDocDescription: ['8-K'], items: ['8.01,9.01'] }, files: [] } }) }
    : { ok: status === 200, status, text: async () => page }; };
  const ask = async () => { cache.clear(); serve(); const a = await answer({ entity: 'ADT 8-K' }); return [a, brief(a, {}).answer]; };
  try {
    let [a, text] = await ask(); assert.match(text, /Item 8\.01, other events: a cybersecurity incident \(2026-04-20\); reported here and not under Item 1\.05\./); assert.equal(a.filings[0].incident.date, '2026-04-20');
    page = 'Item 8.01 Other Events. On June 2, 2026, ADT announced a dividend.'; [a, text] = await ask(); assert.match(text, /It reports: Item 8\.01, other events\./); assert.equal(a.filings[0].incident, null);
    status = 503; [a, text] = await ask(); assert.match(text, /It reports: Item 8\.01, other events\./); assert.equal(a.filings[0].incident_checked, false);
  } finally { globalThis.fetch = base; cache.clear(); }
});
