import { test } from 'node:test';
import assert from 'node:assert/strict';
import { note, kinds } from '../lib/tx-kinds.js';
test('the list of recent kinds never holds the question, a hash or an address', () => {
  const hash = '0x' + 'ab'.repeat(32), who = '0x' + 'cd'.repeat(20);
  note(`Did Jane send 5 USDC to ${who} in ${hash}, and what was the nonce?`, { status: 'confirmed', chain: 'Base' });
  const out = kinds(), text = JSON.stringify(out);
  assert.doesNotMatch(text, /Jane|abab|cdcd|\b5\b.*USDC/); assert.equal(out.recent[0].has_id, true); assert.equal(out.recent[0].has_address, true);
  for (const a of ['nonce', 'token']) assert.ok(out.recent[0].asks.includes(a), a); assert.equal(out.recent[0].chain, 'Base');
  for (let i = 0; i < 100; i++) note('Why is it pending?', null);
  assert.equal(kinds().recent.length, 60);
});
