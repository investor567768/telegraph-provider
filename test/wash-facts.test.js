// Offline. The trades are invented, and each expected verdict was decided from the story first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { judge, wash } from '../lib/wash-facts.js';
import handler from '../api/web-facts.js';

const w = n => '0x' + n.toString(16).padStart(40, '0'), T = '0x' + 'aa'.repeat(20), P = '0x' + 'bb'.repeat(20), Q = '0x' + 'cc'.repeat(20);
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const crowd = n => many(n, i => ({ who: w(100 + i), side: i % 3 ? 'buy' : 'sell', usd: 50 }));
const loop = (who, n, usd = 500) => many(n, i => ({ who, side: i % 2 ? 'sell' : 'buy', usd }));

test('a crowd of ordinary traders is not wash trading', () => { const r = judge(crowd(120)); assert.equal(r.verdict, 'no_clear_signs'); assert.equal(r.self, 0); });
test('one wallet buying and selling all day is', () => { const r = judge([...loop(w(1), 60), ...crowd(40)]); assert.equal(r.verdict, 'likely_wash_traded'); assert.ok(r.self > 0.9); });
test('people who flip once are not counted', () => { const r = judge(many(50, i => [{ who: w(i + 1), side: 'buy', usd: 100 }, { who: w(i + 1), side: 'sell', usd: 100 }]).flat()); assert.equal(r.verdict, 'no_clear_signs'); });
test('two wallets passing the token in a circle are caught only through the transfer', () => {
  const rows = [...many(30, () => ({ who: w(1), side: 'buy', usd: 300 })), ...many(30, () => ({ who: w(2), side: 'sell', usd: 300 })), ...crowd(20)];
  assert.equal(judge(rows).verdict, 'no_clear_signs'); const r = judge(rows, [[w(1), w(2)]]); assert.equal(r.verdict, 'likely_wash_traded'); assert.deepEqual(r.linked.sort(), [w(1), w(2)]);
});
test('volume is never counted twice, and shares stay between 0 and 1', () => {
  for (let k = 0; k < 400; k++) { const rows = many(60, i => ({ who: w(1 + (i * 7 + k) % (3 + k % 20)), side: (i * 13 + k) % 5 < 2 ? 'sell' : 'buy', usd: 1 + (i * k) % 97 })), links = many(k % 6, i => [w(1 + i), w(2 + i)]), r = judge(rows, links); assert.ok(r.self + r.circle <= 1 + 1e-9 && r.circle >= 0 && r.score >= 0 && r.score <= 1, String(k)); }
});
test('bots looping in a very large pool are not called wash trading', () => { const rows = [...loop(w(1), 60), ...crowd(40)]; assert.equal(judge(rows, [], { deep: true }).verdict !== 'likely_wash_traded', true); });

const pair = (o = {}) => ({ chainId: 'base', pairAddress: P, baseToken: { address: T, symbol: 'FAKE' }, quoteToken: { address: Q, symbol: 'WETH' }, volume: { h24: 9000 }, liquidity: { usd: 20000 }, ...o });
const row = (r, i) => ({ attributes: { tx_from_address: r.who, volume_in_usd: String(r.usd), from_token_address: r.side === 'buy' ? Q : T, to_token_address: r.side === 'buy' ? T : Q, tx_hash: '0x' + i.toString(16).padStart(64, '0'), block_number: 5000 + i, block_timestamp: new Date(1.8e12 + i * 60000).toISOString() } });
function world({ pairs = [pair()], search = [], rows = [], logs = [], to = Q, trades = 200 }) {
  const seen = [], ok = b => ({ ok: true, status: 200, json: async () => b });
  globalThis.fetch = async (url, o = {}) => { url = String(url); seen.push(url + (o.body || ''));
    if (o.method === 'POST') { const { method } = JSON.parse(o.body), v = method === 'eth_getLogs' ? logs : { to }; return v instanceof Error ? ok({ error: { message: 'limit' } }) : ok({ result: v }); }
    if (url.includes('dex/tokens/')) return ok({ pairs }); if (url.includes('dex/search')) return ok({ pairs: search });
    if (url.includes('/trades')) return trades === 200 ? ok({ data: rows.map(row) }) : { ok: false, status: trades, json: async () => ({}) };
    return { ok: false, status: 404, json: async () => ({}) }; };
  return seen;
}
const pad = a => '0x' + a.slice(2).padStart(64, '0'), sentLog = (a, b) => ({ topics: ['0x', pad(a), pad(b)], transactionHash: '0x9' });

test('full answer for a looping wallet, with proof links', async () => {
  world({ rows: [...loop(w(1), 60), ...crowd(40)] }); const a = await wash(`Is volume on token ${T} on base wash traded?`);
  assert.equal(a.wash_trading_detected, true); assert.match(a.answer, /^Likely yes\. The volume of FAKE on Base looks wash traded: in its last 100 trades/); assert.match(a.answer, /None of the top traders sent/); assert.equal(a.loop_wallets[0].buys, 30); assert.match(a.loop_wallets[0].example_buy, /^0x/); assert.ok(!/NaN|undefined/.test(JSON.stringify(a)));
});
test('buys and sells are read from the token asked about, even when it is the second in the pair', async () => {
  const flip = pair({ baseToken: { address: Q, symbol: 'WETH' }, quoteToken: { address: T, symbol: 'FAKE' } });
  world({ pairs: [flip], rows: [...many(10, () => ({ who: w(1), side: 'buy', usd: 5 })), ...crowd(30)] }); const a = await wash(T, 'base'); assert.equal(a.token_symbol, 'FAKE'); assert.equal(a.wash_trading_detected, false);
});
test('linked wallets are read from the chain', async () => {
  world({ rows: [...many(30, () => ({ who: w(1), side: 'buy', usd: 300 })), ...many(30, () => ({ who: w(2), side: 'sell', usd: 300 })), ...crowd(20)], logs: [sentLog(w(1), w(2))] });
  const a = await wash(T, 'base'); assert.equal(a.wash_trading_detected, true); assert.match(a.answer, /2 of the top traders sent the token directly to each other/);
});
test('a relay that signs for many people is left out', async () => { world({ rows: [...loop(w(1), 60), ...crowd(40)], to: '0x0000000071727De22E5E9d8BAf0edAc6f37da032' }); const a = await wash(T, 'base'); assert.equal(a.relays_left_out, 1); assert.equal(a.wash_trading_detected, false); });
test('when transfers cannot be read the answer says so', async () => { world({ rows: crowd(60), logs: new Error('x') }); const a = await wash(T, 'base'); assert.equal(a.linked_transfers, null); assert.match(a.answer, /could not be checked/); });
test('unknown is said plainly, never guessed', async () => {
  world({ rows: crowd(5) }); let a = await wash(T, 'base'); assert.equal(a.wash_trading_detected, null); assert.match(a.answer, /only 5 trades/);
  world({ pairs: [] }); a = await wash(T, 'base'); assert.match(a.answer, /no trading pool was found/);
  world({ trades: 429 }); a = await wash(T, 'base'); assert.match(a.answer, /could not be read just now/); assert.match(a.problem, /GeckoTerminal: HTTP 429/); assert.equal(a.confidence, 0);
  for (const q of ['', '0x1234 on base', T + ' on Tron', 'hello there friend']) { a = await wash(q); assert.equal(a.wash_trading_detected, null, q); assert.match(a.answer, /^Unknown:/); }
  a = await wash(T, 'bitcoin'); assert.match(a.answer, /not a network we read/);
});
test('a pool address works, and a ticker says which contract was checked', async () => {
  world({ pairs: [], search: [pair()], rows: crowd(60) }); let a = await wash(P, 'base'); assert.equal(a.token_contract, T);
  world({ search: [pair(), pair({ baseToken: { address: Q, symbol: 'OTHER' } })], rows: crowd(60) }); a = await wash('$FAKE on base'); assert.equal(a.token_contract, T); assert.match(a.answer, /Contract checked: 0xaa/);
});
test('a token on another chain is not used', async () => { world({ pairs: [pair({ chainId: 'bsc' })] }); const a = await wash(T, 'base'); assert.match(a.answer, /no trading pool/); });
test('the web address answers, and an empty question is refused', async () => {
  const go = async url => { const r = { setHeader() {}, end(b) { this.body = JSON.parse(b); } }; await handler({ url }, r); return r; };
  world({ rows: crowd(60) }); let r = await go(`/api/wash-trading?view=wash&token=${T}&chain=base`); assert.equal(r.statusCode, 200); assert.equal(r.body.wash_trading_detected, false);
  r = await go('/api/wash-trading?view=wash'); assert.equal(r.statusCode, 400);
});
test('a ticker inside a sentence is found, with its network', async () => {
  for (const [q, sym, net] of [['Is the trading volume of BRETT on Base real or wash traded?', 'BRETT', 'base'], ['wash trading BONK solana', 'BONK', 'solana'], ['Is FAKE wash traded on Ethereum?', 'FAKE', 'ethereum']]) {
    const seen = world({ search: [pair({ chainId: net, baseToken: { address: T, symbol: sym } })], rows: crowd(60) }), a = await wash(q); assert.equal(a.token_symbol, sym, q); assert.equal(a.wash_trading_detected, false, q); assert.ok(seen.some(u => u.includes('q=' + sym)), q);
  }
});

test('when the trade list is down, the same trades are read from the chain', async () => {
  const rows = [...loop(w(1), 60), ...crowd(30)], log = (r, i) => ({ topics: [], data: '0x' + (10n ** 18n * BigInt(r.usd)).toString(16), blockNumber: '0x' + (9000 + i).toString(16), transactionHash: '0x' + (i + 1).toString(16), side: r.side });
  globalThis.fetch = async (url, o = {}) => { url = String(url); const ok = b => ({ ok: true, status: 200, json: async () => b });
    if (o.method === 'POST') { const b = JSON.parse(o.body); 
      const f = b.params[0]; if (b.method === 'eth_blockNumber') return ok({ result: '0x2400' }); if (b.method === 'eth_call') return ok({ result: '0x12' }); if (b.method === 'eth_getTransactionByHash') return ok({ result: { to: Q, from: rows[Number(b.params[0]) - 1].who } });
      if (parseInt(f.toBlock, 16) - parseInt(f.fromBlock, 16) > 5000) return ok({ error: { message: 'range too large' } });
      const t = f.topics; return ok({ result: Array.isArray(t[1]) ? [] : rows.map(log).filter(l => l.side === (t[1] ? 'buy' : 'sell')) }); }
    if (url.includes('/trades')) return { ok: false, status: 429, json: async () => ({}) }; return ok({ pairs: [pair({ priceUsd: '1', priceNative: '0.0005' })] }); };
  const a = await wash(T, 'base'); assert.equal(a.trades_read_from, 'the chain itself'); assert.equal(a.trades_checked, 90); assert.equal(a.wash_trading_detected, true); assert.equal(a.sample_volume_usd, 60 * 500 + 30 * 50); assert.ok(!/NaN|undefined/.test(JSON.stringify(a)));
});
test('a long stretch is covered in parts, and a gap is admitted', async () => {
  const far = crowd(60).map((r, i) => ({ ...r, i })); const make = refuse => { world({ rows: far }); const f = globalThis.fetch; let n = 0; globalThis.fetch = async (u, o = {}) => { if (String(u).includes('/trades')) return { ok: true, status: 200, json: async () => ({ data: far.map((r, i) => { const x = row(r, i); x.attributes.block_number = 100000 + i * 500; return x; }) }) }; if (o.method === 'POST' && o.body.includes('eth_getLogs')) { const q = JSON.parse(o.body).params[0]; n++; if (refuse(parseInt(q.fromBlock, 16), parseInt(q.toBlock, 16))) return { ok: true, status: 200, json: async () => ({ error: { message: 'range too large' } }) }; } return f(u, o); }; return () => n; };
  make(() => false); let a = await wash(T, 'base'); assert.equal(a.linked_check, 'all of the trades');
  make((x, y) => y - x > 5000); a = await wash(T, 'base'); assert.equal(a.linked_check, 'all of the trades');
  make(x => x < 115000); a = await wash(T, 'base'); assert.equal(a.linked_check, 'the newer part of the trades'); assert.match(a.answer, /older part was not checked/);
});
test('pennies going round are not named as a loop', () => { const r = judge([...loop(w(1), 12, 0.2), ...crowd(100)]); assert.equal(r.loops.length, 0); });

test('two pools with nearly the same volume: the one with the most money is read every time, and its share is told', async () => {
  const thin = '0x' + 'ee'.repeat(20), deep = (v, u) => [pair({ volume: { h24: v }, liquidity: { usd: 432654 } }), pair({ pairAddress: thin, volume: { h24: u }, liquidity: { usd: 10257 } })];
  for (const [v, u] of [[25231, 24000], [24000, 25500]]) { world({ pairs: deep(v, u), rows: crowd(120) }); const a = await wash(T, 'base'); assert.equal(a.pool, P); assert.match(a.answer, /That pool carries (4|5)\d(\.\d)?% of the token's 24-hour volume/); }
  world({ pairs: deep(1000, 25500), rows: crowd(120) }); assert.equal((await wash(T, 'base')).pool, thin);
});
