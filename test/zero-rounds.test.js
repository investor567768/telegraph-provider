// Questions our miners refused in Telegraph's scoring rounds, in shape (the names here are our own).
import test from 'node:test';
import assert from 'node:assert/strict';
import { record, certificate } from '../lib/web-facts.js';
import { email } from '../lib/email-facts.js';
import { answer, brief, cache } from '../api/sec-filings.js';

const gone = async () => ({ ok: true, json: async () => ({ Status: 3, AD: true }) });
test('a name that can never exist gets "it does not exist", not a refusal', async () => {
  const d = await record('no-such-name.invalid', 'A', { get: gone }); assert.equal(d.has_record, false); assert.equal(d.domain_exists, false); assert.match(d.answer, /^No\. .*does not exist/);
  const e = await email('someone@no-such-name.invalid', 'MX', null, { get: gone }); assert.equal(e.lookup_ok, false); assert.match(e.answer, /does not exist \(NXDOMAIN\)/);
  await assert.rejects(record('printer.local', 'A', { get: gone })); await assert.rejects(certificate('no-such-name.invalid'));
});
const LIST = { 0: { cik_str: 11, ticker: 'BIG', title: 'Alderway International Inc' }, 1: { cik_str: 12, ticker: 'ALW', title: 'Alderway Aerospace Inc.' }, 2: { cik_str: 13, ticker: 'QB', title: 'Quillby Ltd' }, 3: { cik_str: 14, ticker: 'ZED', title: 'Zedmont Corp' } };
const sec = async url => { const cik = /CIK0*(\d+)\.json/.exec(url)?.[1], c = Object.values(LIST).find(x => String(x.cik_str) === cik); const body = /tickers/.test(url) ? LIST : { cik, name: c?.title, tickers: [c?.ticker], filings: { recent: { accessionNumber: ['0000000000-26-000001'], form: ['8-K'], filingDate: ['2026-12-20'], acceptanceDateTime: ['2026-12-20T16:00:00.000Z'], reportDate: ['2026-12-20'], primaryDocument: ['a.htm'], primaryDocDescription: ['8-K'], items: ['5.02'] }, files: [] } }; return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) }; };
test('SEC: a shared first name takes the largest company and says which others there are', async () => {
  cache.clear(); globalThis.fetch = sec; const a = await answer({ entity: 'Alderway' });
  assert.equal(a.entity, 'Alderway International Inc'); assert.match(brief(a).answer, /This is about Alderway International Inc \(BIG\).*Alderway Aerospace Inc\. \(ALW\)/); assert.ok(a.confidence < 1);
  const b = await answer({ entity: 'Alderway Aerospace' }); assert.equal(b.entity, 'Alderway Aerospace Inc.'); assert.equal(b.assumed, undefined);
});
test('SEC: a ticker written beside the name is read, but only when they agree', async () => {
  cache.clear(); globalThis.fetch = sec;
  for (const t of ['QB (Quillby Ltd)', 'Quillby Ltd (QB)', 'Quillby (NYSE: QB)']) assert.equal((await answer({ entity: t })).entity, 'Quillby Ltd', t);
  await assert.rejects(answer({ entity: 'QB (Zedmont Corp)' }).then(a => { if (a.entity === 'Quillby Ltd') throw new Error('wrong company'); }));
});
