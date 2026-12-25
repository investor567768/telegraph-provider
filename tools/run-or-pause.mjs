// Run or pause? Buys a Bitcoin hashprice and a grid power price through Telegraph's own MCP server, then decides.
//
//   node tools/run-or-pause.mjs --replay docs/mission-12/request-log-2026-12-25.json    no key, no cost: repeats the recorded decision
//   node tools/run-or-pause.mjs --zone "NYISO WEST" --j-per-th 17.5                     live: needs an Anjoman API key, about $0.02 in test USDC
//
// Key: TELEGRAPH_API_KEY, or the file ~/.anjoman/key. It goes to the MCP server only and is never printed or saved.
// Spending limits: $0.05 for one ask and $0.50 for a day. Needs Node 20 or later, and nothing else installed.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { decide } from '../lib/run-or-pause.js';

const PKG = '@telegraphprotocol/telegraph-protocol-mcp@2.4.4';
const arg = (name, other) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : other; };
const stop = msg => { console.log('STOPPED: ' + msg); process.exit(1); };
const receipt = r => r?.receipt?.receipt_hash || r?.payments?.[0]?.receipt_hash;
const show = (d, receipts) => {
  console.log(`DECISION: ${d.decision}\n${d.reason}`);
  if (d.per_ph_per_day) console.log(`For each PH/s in a day: ${d.per_ph_per_day.mwh} MWh, revenue $${d.per_ph_per_day.revenue_usd}, power $${d.per_ph_per_day.power_usd}, margin $${d.per_ph_per_day.margin_usd}\n${d.counts}`);
  for (const [what, hash] of receipts) console.log(`RECEIPT ${what}: ${hash || 'none'}`);
};

const replay = arg('replay');
if (replay) {
  const log = JSON.parse(readFileSync(replay, 'utf8')), by = id => log.requests.find(r => r.id === id)?.reply;
  const h = by('hashprice'), p = by('power');
  show(decide({ hashprice: h.answer, power: p.answer, jPerTh: +arg('j-per-th', log.j_per_th), now: log.decided_at }), [['hashprice', receipt(h)], ['power', receipt(p)]]);
  process.exit(0);
}

const keyFile = join(homedir(), '.anjoman', 'key');
const key = (process.env.TELEGRAPH_API_KEY || (existsSync(keyFile) ? readFileSync(keyFile, 'utf8') : '')).trim();
if (!key.startsWith('anjoman_')) stop('no Anjoman API key found. Use --replay to see the recorded run without one.');
const zone = arg('zone', 'NYISO WEST'), jPerTh = +arg('j-per-th', 17.5);
const clean = s => String(s).replaceAll(key, '(key hidden)').replace(/anjoman_[A-Za-z0-9_-]+/g, '(key hidden)');

const server = spawn(`npx -y ${PKG}`, { shell: true, stdio: ['pipe', 'pipe', 'pipe'],
  env: { ...process.env, TELEGRAPH_API_KEY: key, TELEGRAPH_MAX_ASK_USD: '0.05', TELEGRAPH_MAX_BUDGET_USDC: '50000', TELEGRAPH_DAILY_LIMIT_USD: '0.50' } });
const waiting = new Map(); let buffer = '', log = '', next = 1;
server.stderr.on('data', d => { log += d; });
server.stdout.setEncoding('utf8');
server.stdout.on('data', d => {
  buffer += d;
  for (let i; (i = buffer.indexOf('\n')) >= 0; buffer = buffer.slice(i + 1)) {
    let m; try { m = JSON.parse(buffer.slice(0, i)); } catch { continue; }
    waiting.get(m.id)?.(m); waiting.delete(m.id);
  }
});
server.on('exit', () => { for (const done of waiting.values()) done({ error: { message: 'the MCP server stopped: ' + log.trim().slice(-300) } }); waiting.clear(); });
server.stdin.on('error', () => {});
const send = m => server.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
const call = (method, params, ms) => new Promise(done => {
  const id = next++, t = setTimeout(() => { waiting.delete(id); done({ error: { message: `no reply after ${ms / 1000} s` } }); }, ms);
  waiting.set(id, m => { clearTimeout(t); done(m); }); send({ id, method, params });
});
const hello = await call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'run-or-pause', version: '1.0.0' } }, 90000);
if (hello.error) { server.kill(); stop(clean(hello.error.message)); }
send({ method: 'notifications/initialized' });

const buy = async (id, question, args) => {
  const asked_at = new Date().toISOString(), t = Date.now(), m = await call('tools/call', { name: 'telegraph_ask_miner', arguments: args }, 115000);
  const text = clean(m.error ? m.error.message : (m.result.content || []).map(c => c.text || '').join('\n'));
  let reply; try { reply = JSON.parse(text); for (const p of reply.payments || []) delete p.raw_result; } catch { reply = { failed: text.slice(0, 600) }; }
  if (m.error || m.result?.isError) reply = { failed: text.slice(0, 600) };
  return { id, question, tool: 'telegraph_ask_miner', arguments: args, asked_at, seconds: +((Date.now() - t) / 1000).toFixed(1), reply };
};
// Miners are named by registration id. With a name, the server first has to download the network's whole miner list, and
// when that fails the name is reported as "miner not found" (seen on 25 Dec 2026, when the list took 12 seconds).
const requests = await Promise.all([
  buy('hashprice', 'What does one PH/s of Bitcoin hashing earn per day now?', { miner: '6354', endpoint: '/hashprice', method: 'GET', payload: {} }),
  buy('power', `What does grid power cost in ${zone} now?`, { miner: '6129', endpoint: '/grid-price', method: 'GET', payload: { node_or_zone: zone } }),
]);
server.kill();
const [h, p] = requests.map(r => r.reply), decided_at = new Date().toISOString();
const d = decide({ hashprice: h.answer, power: p.answer, jPerTh, now: decided_at });
show(d, [['hashprice', receipt(h)], ['power', receipt(p)]]);
for (const r of requests) if (r.reply.failed) console.log(`NOT ANSWERED ${r.id}: ${r.reply.failed}`);
const out = arg('out', `run-or-pause-${decided_at.slice(0, 16).replace(/[-:]/g, '')}.json`);
writeFileSync(out, JSON.stringify({ about: 'Run or pause: requests and replies through the Telegraph MCP server', mcp_server: PKG, j_per_th: jPerTh, decided_at, decision: d, requests }, null, 2) + '\n');
console.log(`SAVED: ${out}`);
process.exit(0);
