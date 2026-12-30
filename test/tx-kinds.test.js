import { test } from 'node:test';
import assert from 'node:assert/strict';
import { note, kinds, carried } from '../lib/tx-kinds.js';
import handler from '../api/web-facts.js';
const hash = '0x' + 'ab'.repeat(32), who = '0x' + 'cd'.repeat(20);
test('the list of recent kinds never holds the question, a hash or an address', async () => {
  await note(`Did Jane send 5 USDC to ${who} in ${hash}, and what was the nonce?`, { status: 'confirmed', chain: 'Base' });
  const out = await kinds(), text = JSON.stringify(out);
  assert.doesNotMatch(text, /Jane|abab|cdcd|\b5\b.*USDC/); assert.equal(out.recent[0].has_id, true); assert.equal(out.recent[0].has_address, true);
  for (const a of ['nonce', 'token']) assert.ok(out.recent[0].asks.includes(a), a); assert.equal(out.recent[0].chain, 'Base');
});
test('on the live site the kinds outlive the server, two at once are both kept, and only kinds can be stored', async () => {
  const cache = new Map(), real = globalThis.fetch, call = (url, headers = {}) => new Promise(done => { const res = { h: {}, setHeader(k, v) { this.h[k] = v; }, end(b) { done({ status: this.statusCode, body: JSON.parse(b), cache: this.h['cache-control'] }); } }; handler({ url, headers }, res); });
  globalThis.fetch = async (u, o) => { let hit = cache.get(u); if (!hit) { const r = await call(u.replace('https://telegraph-provider.vercel.app', ''), o.headers); if (/s-maxage/.test(r.cache)) cache.set(u, r); hit = r; } return { ok: hit.status === 200, status: hit.status, json: async () => hit.body }; };
  process.env.VERCEL = '1';
  try {
    const now = new Date(); await Promise.all(Array.from({ length: 5 }, () => note(`Why is ${hash} pending?`, { status: 'pending', chain: 'Ethereum', verdict: 'pending' }, now)));
    assert.ok(cache.size === 5, 'kept outside the memory'); assert.doesNotMatch(JSON.stringify([...cache.values()]), /abab/);
    const again = await import('../lib/tx-kinds.js?fresh'); const out = await again.kinds(); assert.equal(out.recent.filter(k => k.at === now.toISOString()).length, 5, 'five in the same moment are all kept'); assert.equal(out.recent[0].status, 'pending');
  } finally { delete process.env.VERCEL; globalThis.fetch = real; }
  const b64 = o => ({ 'x-question-kind': Buffer.from(JSON.stringify(o)).toString('base64') });
  assert.equal(carried(b64({ at: 'x', text: 'anything' })), null); assert.equal(carried({}), null); assert.equal((await call('/api/web-facts?view=tx&slot=1')).status, 404);
});
