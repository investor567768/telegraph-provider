import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MINERS, PAID, find } from '../app/miners.js';

const ask = q => { const m = find(q)[0]; return m && [m.path, m.take(q)]; };

test('a typed question goes to the right miner with the right detail', () => {
  assert.deepEqual(ask('Is a storm coming to Lagos?'), ['storm-alert', { location: 'Lagos' }]);
  assert.deepEqual(ask('will it rain in Abuja tomorrow'), ['storm-alert', { location: 'Abuja' }]);
  assert.deepEqual(ask('Can someone fake email from paypal.com?'), ['email-security', { domain: 'paypal.com', record_type: 'DMARC' }]);
  assert.deepEqual(ask('mail servers of gmail.com'), ['dns-record', { name: 'gmail.com', record_type: 'MX' }]);
  assert.deepEqual(ask('Did Tesla file anything recently?'), ['sec-brief', { entity: 'Tesla', period: 'latest 10-Q' }]);
  assert.deepEqual(ask('Nvidia latest 10-K'), ['sec-brief', { entity: 'Nvidia', period: 'latest 10-K' }]);
  assert.deepEqual(ask('How long from Lagos to Accra by truck?'), ['route-eta', { origin: 'Lagos', destination: 'Accra' }]);
  assert.deepEqual(ask('What is the temperature in Abuja?'), ['temperature', { location: 'Abuja' }]);
  assert.equal(ask('This cold room sensor has read exactly 4.0°C for 9 hours. Can I trust it?')[0], 'sensor-check');
  assert.deepEqual(ask('What does power cost in Sydney?'), ['power-price', { node_or_zone: 'NSW1' }]);
});
test('a question none of them covers is not forced onto one, and a missing detail is not made up', () => {
  assert.equal(ask('who won the football match'), undefined);
  assert.deepEqual(ask('Is my certificate ok'), ['site-certificate', null]);
  assert.deepEqual(ask('What is the weather like'), ['storm-alert', null]);
});
test('every address in the app exists, and each registered miner has its own number', () => {
  const routes = new Set(JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url))).rewrites.map(r => r.source));
  for (const m of MINERS) assert.ok(routes.has('/api/' + m.path) || readFileSync(new URL(`../api/${m.path}.js`, import.meta.url)), m.path);
  assert.equal(new Set(MINERS.map(m => m.id).filter(Boolean)).size, 18);
});
test('the eighteen paid answers shown in the app are the ones in the evidence page', () => {
  const page = readFileSync(new URL('../docs/mcp-evidence.md', import.meta.url), 'utf8');
  assert.equal(PAID.length, 18); for (const p of PAID) assert.ok(page.includes(p.url), p.id);
});
test('every registered miner links to its own registration file and to code that exists', () => {
  const src = readFileSync(new URL('../app/app.js', import.meta.url), 'utf8'), FILES = Function('return ' + src.match(/const FILES = (\{.*?\});/)[1])();
  assert.deepEqual(Object.keys(FILES).sort(), [...new Set(MINERS.map(m => m.id).filter(Boolean))].sort());
  assert.equal(new Set(Object.values(FILES).map(f => f[0])).size, 18);
  for (const f of Object.values(FILES).flat()) assert.ok(readFileSync(new URL('../' + f, import.meta.url), 'utf8').length > 200, f);
});
