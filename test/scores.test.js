import test from 'node:test';
import assert from 'node:assert/strict';
import { pairs, place } from '../tools/scores.mjs';

test('every registered miner and Intent is read from the registration files', () => { const p = pairs(); assert.ok(p.some(x => x.slug === 'chrysolite-exit-check' && x.intent === 'PAYMENT_METHOD_VERIFY_GENERAL')); assert.equal(p.length, 18); });
test('place counts recent rounds only, needs three of them, and equal averages share it', () => {
  const s = (miner_slug, epoch_id, score) => ({ miner_slug, epoch_id, score });
  const all = [1, 2, 3].flatMap(e => [s('a', e, 1), s('b', e, 1), s('us', e, 0.5)]).concat(s('late', 3, 1), s('us', 0, 1));
  assert.equal(place(all, 'a', 3).place, 1); assert.equal(place(all, 'a', 3).shared, 1);
  const us = place(all, 'us', 3); assert.equal(us.place, 3); assert.equal(us.of, 3); assert.equal(us.mean, 0.5); assert.equal(place(all, 'late', 3).place, null);
});
