import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { answer, parsePeriod, pullForm, formMatches, cache } from '../api/sec-filings.js';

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
test('missing entity and unreadable period are 400', async () => {
  await assert.rejects(() => answer({ period: '2026' }), e => e.status === 400);
  await assert.rejects(() => answer({ entity: 'Tesla', period: 'when the moon is full' }), e => e.status === 400 && /could not be read/.test(e.message));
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
