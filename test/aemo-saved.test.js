import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import handler, { answer, answerMany } from '../api/aemo-events.js';

const FILE = new URL('../lib/aemo-saved.json', import.meta.url);
const day = { interval_start: '2026-11-11T14:00:00Z', window_hours: '24' };
const offline = () => { globalThis.fetch = async () => { throw new Error('offline'); }; };

test('the 12 Nov 2026 example answers from the saved copy, without AEMO, and says so', { skip: !existsSync(FILE) }, async () => {
  offline();
  const many = await answerMany({ node_or_zone: 'SA1,NSW1,VIC1,QLD1,TAS1', ...day });
  assert.deepEqual(many.regions_with_loss, ['SA1']);
  const a = await answer({ node_or_zone: 'South Australia', interval_start: '2026-11-11T14:00:00Z', window_hours: '36' });
  assert.equal(a.load_lost_mw, 28); assert.equal(a.saved_copy, true); assert.match(a.saved_note, /Saved copy .* 20\d\d-\d\d-\d\d/);
  assert.deepEqual(a.events.find(e => e.supply_lost).notices.map(n => n.notice_id), [146290, 146292]);
  let body; const res = { setHeader() {}, end: b => { body = JSON.parse(b); } };
  await handler({ url: '/api/aemo-events?node_or_zone=SA1&interval_start=2026-11-11T14:00:00Z' }, res);
  assert.equal(res.statusCode, 200); assert.equal(body.supply_lost, true);
});
test('every saved answer is complete', { skip: !existsSync(FILE) }, () => {
  for (const a of JSON.parse(readFileSync(FILE, 'utf8'))) { assert.equal(a.notices_unread, 0); assert.equal(typeof a.supply_lost, 'boolean'); assert.ok(!a.saved_copy); }
});
test('any other window still reads AEMO', async () => {
  offline();
  await assert.rejects(answer({ node_or_zone: 'SA1', interval_start: '2026-11-11T15:00:00Z', window_hours: '24' }));
  await assert.rejects(answer({ node_or_zone: 'SA1', interval_start: '2026-11-11T14:00:00Z', window_hours: '12' }));
});
