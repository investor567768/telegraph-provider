// Offline: every public server is faked. The questions were written by us from the public Intent descriptions; the right answers were written before the code was run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { askTransaction, askBalance, askSupply, chainIn, claimed, round } from '../lib/ask-facts.js';
import handler from '../api/web-facts.js';

const word = n => BigInt(n).toString(16).padStart(64, '0'), hex = n => '0x' + BigInt(n).toString(16);
const str = s => '0x' + word(32) + word(s.length) + Buffer.from(s).toString('hex').padEnd(64, '0');
const reply = b => ({ ok: true, status: 200, json: async () => b, text: async () => String(b) }), no = s => ({ ok: false, status: s, json: async () => ({}), text: async () => '' });
const A = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed', B = '0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359', H = '0x' + 'ab'.repeat(32), USDC = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48';
const E18 = 10n ** 18n;
function world({ tx, receipt, native = 1234567890123456789n, held = 5000000n, supply = 1000000000n * 10n ** 6n, burnt = 0n, symbol = 'USDC', dec = 6, old = 2n * E18, price = 2000, only, archive = true, circ = 900 } = {}) {
  const T = tx === null ? null : { from: A, to: B, value: hex(E18 * 3n / 2n), input: '0x', blockNumber: hex(100), nonce: hex(7), gas: hex(30000), ...tx }, R = { status: '0x1', gasUsed: hex(21000), effectiveGasPrice: hex(5000000000), logs: [], contractAddress: null, ...receipt };
  globalThis.fetch = async (url, o = {}) => {
    if (o.method !== 'POST') { if (String(url).includes('coins/markets') && price) return reply([{ name: 'Coin', current_price: price, total_supply: 1000, circulating_supply: circ, last_updated: new Date().toISOString() }]); return no(404); }
    const { method: m, params: p } = JSON.parse(o.body), here = !only || String(url).includes(only); let r = null;
    if (m === 'eth_getTransactionByHash') r = here ? T : null; else if (m === 'eth_getTransactionReceipt') r = here && T ? R : null;
    else if (m === 'eth_getBlockByNumber') r = { timestamp: hex(1766880000) }; else if (m === 'eth_blockNumber') r = hex(500);
    else if (m === 'eth_getBalance') { if (p[1] !== 'latest') { if (!archive) return reply({ error: { message: 'missing trie node' } }); r = hex(old); } else r = hex(native); }
    else if (m === 'eth_call') r = { '0x95d89b41': str(symbol), '0x313ce567': '0x' + word(dec), '0x18160ddd': '0x' + word(supply) }[p[0].data] ?? (p[0].data.startsWith('0x70a08231') ? '0x' + word(/dead$/i.test(p[0].data) ? burnt : /0{40}$/.test(p[0].data) ? 0 : held) : null);
    return r === null && m === 'eth_call' ? reply({ error: { message: 'execution reverted' } }) : reply({ jsonrpc: '2.0', id: 1, result: r });
  };
}

test('the network is read from the question, and ordinary words are not networks', () => {
  for (const [q, c] of [['balance of vitalik.eth on ethereum?', 'Ethereum'], [`How much USDC does ${A} hold on Base?`, 'Base'], ['status of this tx on Arbitrum One', 'Arbitrum One'], ['on the Polygon network', 'Polygon'], ['on BNB Smart Chain', 'BNB Smart Chain'], ['How much ETH is on Base', 'Base'], ['on Optimism mainnet', 'OP Mainnet'], ['a Solana wallet', 'Solana'], ['tx on Celo', 'Celo'], ['How much ETH does it hold', undefined], ['What was the base fee and gas used?', undefined], ['Did it go through?', undefined], ['on Ethereum mainnet, sent to a base address', 'Ethereum'], ['on Tron', 'tron']]) assert.equal(chainIn(q), c, q);
});
test('claimed figures are found, and other numbers are not claims', () => {
  for (const [q, n] of [['Is the total supply of USDC 1 billion?', 1e9], ['Does it hold more than 32 ETH?', 32], ['Verify that supply is 21,000,000', 21e6], ['Confirm the balance is 0.5 ETH', 0.5], ['is it 80B tokens', 80e9], ['What is the total supply of USDC?', null], [`What is the balance of ${A}?`, null], ['Was it mined in block 100?', null], ['How much did it hold on 2026-12-01?', null], ['Does the ERC-20 token have 18 decimals?', null]]) assert.equal(claimed(q)?.n ?? null, n, q);
  assert.equal(claimed('Does it hold more than 32 ETH?').way, 'over'); assert.equal(claimed('is it less than 5?').way, 'under');
});
test('figures are rounded for reading', () => { for (const [x, y] of [['1234.567890123', '1,234.56789'], ['1.2999999', '1.3'], ['999999.9999999', '1,000,000'], ['0.00000000000003133760', '0.00000000000003134'], ['95120054.84555048', '95,120,054.84555'], ['0.000000000123456', '0.0000000001235'], ['5', '5'], ['1000000', '1,000,000'], ['0', '0'], ['1.5000000001', '1.5']]) assert.equal(round(x), y); });

test('transaction: status, gas used, time, sender, recipient and amount come in one answer', async () => {
  world(); const r = await askTransaction(`What was the status and gas used of transaction ${H} on Ethereum?`, H, 'ethereum');
  assert.equal(r.answer, `The transaction succeeded (status: confirmed) on Ethereum in block 100 at 2025-12-28 00:00:00 UTC. It used 21,000 gas at 5 gwei, a total fee of 0.000105 ETH.`);
  assert.match((await askTransaction(`Give the status, sender, recipient, amount and fee of ${H} on Ethereum.`, H, 'ethereum')).answer, /It sent 1\.5 ETH from 0x5a\w+ to 0xfB\w+\. It used 21,000 gas/);
  assert.deepEqual([r.status, r.tx_hash, r.from, r.to, r.block_number, r.value_eth, r.gas_used], ['confirmed', H, A, B, 100, 1.5, 21000]);
  assert.ok(JSON.stringify(r).length < 1100, 'short enough for the judge to read whole');
});
test('transaction: the hash and network can come from the question alone', async () => { world({ only: 'base' }); const r = await askTransaction(`Did ${H} go through on Base?`); assert.deepEqual([r.status, r.chain], ['confirmed', 'Base']); });
test('transaction: failed, pending, missing, contract creation and token transfer', async () => {
  world({ receipt: { status: '0x0' } }); let r = await askTransaction(`Did ${H} succeed?`, H, 'ethereum'); assert.match(r.answer, /^No\. The transaction failed \(status: failed, reverted\)/); assert.match(r.answer, /It tried to send 1\.5 ETH/); assert.equal(r.status, 'failed');
  world({ tx: { blockNumber: null } }); r = await askTransaction('status?', H, 'ethereum'); assert.match(r.answer, /still pending and is in no block yet on Ethereum\./); assert.equal(r.block_number, undefined);
  world({ tx: null }); r = await askTransaction('status?', H, 'ethereum'); assert.equal(r.status, 'not_found'); assert.match(r.answer, /^Status: not found\. Ethereum has no transaction/);
  world({ tx: { to: null, input: '0x60' }, receipt: { contractAddress: B } }); r = await askTransaction('what did it do?', H, 'ethereum'); assert.match(r.answer, new RegExp(`created the contract ${B}`));
  world({ tx: { to: USDC, value: '0x0', input: '0xa9059cbb' + B.slice(2).toLowerCase().padStart(64, '0') + word(2500000) } }); r = await askTransaction('how much was sent?', H, 'ethereum'); assert.match(r.answer, new RegExp(`${A} sent 2\\.5 USDC to ${B} through the token contract ${USDC}`));
});
test('transaction: an old block records no success flag, and the answer says so', async () => { world({ receipt: { status: undefined } }); const r = await askTransaction('status?', H, 'ethereum'); assert.match(r.answer, /^The transaction was confirmed on Ethereum in block 100.*do not record whether a transaction succeeded\.$/); assert.doesNotMatch(r.answer, /The transaction succeeded/); });
test('transaction: a call that sends no coin is not described as a payment', async () => { world({ tx: { value: '0x0', input: '0x12345678' }, receipt: { status: '0x0' } }); assert.match((await askTransaction('did it fail?', H, 'ethereum')).answer, new RegExp(`It tried to call ${B} from ${A}, sending no ETH\\.`)); });
test('transaction: nonce and events only when asked', async () => { world({ receipt: { logs: [1, 2] } }); assert.match((await askTransaction('What nonce and how many events?', H, 'ethereum')).answer, /Its nonce is 7\. It emitted 2 events\./); assert.doesNotMatch((await askTransaction('status?', H, 'ethereum')).answer, /nonce|emitted/); });
test('transaction: no hash, a network we do not read, and silent servers', async () => {
  world(); assert.match((await askTransaction('How do transactions work?')).answer, /^A transaction is found by its hash/); assert.match((await askTransaction(`status of ${H} on Tron`, H)).answer, /not a network we read/);
  globalThis.fetch = async () => { throw new Error('down'); }; await assert.rejects(askTransaction('status?', H, 'ethereum'));
});

test('balance: coin, token, several tokens, and an address only in the question', async () => {
  world(); let r = await askBalance(`How much ETH does ${A} hold on ethereum?`, A, 'ethereum'); assert.equal(r.answer, `${A} holds 1.234568 ETH on Ethereum as of block 500.`); assert.deepEqual([r.address, r.chain, r.balance, r.token_symbol], [A, 'Ethereum', 1.2345678901234568, 'ETH']);
  r = await askBalance(`What is the USDC balance of ${A} on Ethereum?`); assert.equal(r.answer, `${A} holds 5 USDC on Ethereum as of block 500.`);
  r = await askBalance(`What are the ETH and USDC balances of ${A} on Ethereum?`, A); assert.match(r.answer, /holds 1\.234568 ETH and 5 USDC on Ethereum/); assert.equal(r.balances.length, 2);
  r = await askBalance(`How much of token ${USDC} does ${A} hold?`, A); assert.equal(r.token_symbol, 'USDC');
  world({ native: 0n }); assert.match((await askBalance(`balance of ${A}`, A)).answer, /holds 0 ETH/);
});
test('balance: a claimed figure is answered yes or no', async () => {
  world({ native: 40n * E18 }); const ask = q => askBalance(q, A, 'ethereum').then(r => r.answer.slice(0, 4));
  assert.equal(await ask(`Does ${A} hold more than 32 ETH?`), 'Yes.'); assert.equal(await ask(`Does ${A} hold more than 50 ETH?`), 'No. '); assert.equal(await ask(`Is the balance of ${A} exactly 40 ETH?`), 'Yes.'); assert.equal(await ask(`Is the balance of ${A} 41.5 ETH?`), 'No. '); assert.equal(await ask(`What is the balance of ${A}?`), A.slice(0, 4));
});
test('balance: dollars only when asked, and a dollar claim is compared in dollars', async () => {
  world({ native: 2n * E18 }); let r = await askBalance(`How much ETH does ${A} hold and what is it worth in USD?`, A, 'ethereum'); assert.match(r.answer, /holds 2 ETH on Ethereum as of block 500, worth about \$4,000\./); assert.equal(r.value_usd, 4000);
  assert.match((await askBalance(`Is ${A} worth more than $3,000 in ETH?`, A, 'ethereum')).answer, /^Yes\./); assert.match((await askBalance(`Is ${A} worth more than $5,000 in ETH?`, A, 'ethereum')).answer, /^No\./);
  world({ price: 0 }); r = await askBalance(`Is ${A} worth more than $5,000?`, A, 'ethereum'); assert.doesNotMatch(r.answer, /^(Yes|No)\b/, 'no price, no verdict');
});
test('balance: a past block', async () => {
  world(); assert.equal((await askBalance(`What was the ETH balance of ${A} at block 1,000,000?`, A, 'ethereum')).answer, `${A} held 2 ETH on Ethereum at block 1000000.`);
  world({ archive: false }); const r = await askBalance(`Balance of ${A} at block 1000000`, A, 'ethereum'); assert.equal(r.balance, null); assert.match(r.answer, /could not be read.*It now holds 1\.234568 ETH/);
});
test('balance: a typing mistake, no wallet, and an unknown token are said plainly', async () => { world(); assert.match((await askBalance('x', A.replace('5aA', '5AA'), 'ethereum')).answer, /typing mistake/); assert.match((await askBalance('What is a wallet?')).answer, /no wallet address/); assert.match((await askBalance('x', A, 'ethereum', 'NOTATOKEN')).answer, /do not know the token/); });

test('supply: total, burnt, circulating, decimals and a claim', async () => {
  world(); let r = await askSupply('What is the total supply of USDC on Ethereum?', 'USDC on Ethereum'); assert.equal(r.answer, 'The total supply of USDC on Ethereum is 1,000,000,000 tokens as of block 500.'); assert.equal(r.total_supply, 1e9);
  assert.match((await askSupply('Is the total supply of USDC on Ethereum 1 billion?', 'USDC on Ethereum')).answer, /^Yes\. The total supply/); assert.match((await askSupply('Verify that the total supply of USDC on Ethereum is 2 billion', 'USDC on Ethereum')).answer, /^No\. The total supply/);
  r = await askSupply('What is the circulating supply of USDC on Ethereum?', 'USDC on Ethereum'); assert.match(r.answer, /circulating supply is 900, counted across all networks/); assert.equal(r.circulating_supply, 900);
  assert.match((await askSupply('How many decimals does USDC have on Ethereum?', 'USDC on Ethereum')).answer, /It has 6 decimals/); assert.match((await askSupply('How much USDC has been burned on Ethereum?', 'USDC on Ethereum')).answer, /None sit in the usual burn addresses/);
  world({ burnt: 250n * 10n ** 6n }); r = await askSupply('How much USDC on Ethereum has been burned?', 'USDC on Ethereum'); assert.match(r.answer, /250 of these sit in burn addresses/); assert.equal(r.burnt_balance, 250);
});
test('supply: a contract in the question, a coin with no contract, and no token', async () => {
  world(); assert.equal((await askSupply(`Total supply of token ${USDC} on ethereum?`, 'this token')).token_contract, USDC); assert.equal((await askSupply(`Total supply of ${USDC} on ethereum?`)).total_supply, 1e9);
  assert.match((await askSupply('What is the total supply of SOL?', 'SOL')).answer, /total supply of SOL is 1,000 tokens/); assert.match((await askSupply('total supply of ZZQQ on ethereum', 'ZZQQ on ethereum')).answer, /do not know the token/);
});
test('the site: with a question the short answer is given, without one the old answer stays', async () => {
  const call = url => new Promise(done => { const res = { setHeader() {}, end: b => done([res.statusCode, JSON.parse(b)]) }; handler({ url }, res); });
  world(); const [s, r] = await call(`/api/web-facts?view=tx&tx_hash=${H}&chain=ethereum&question=${encodeURIComponent('What was the gas used?')}`); assert.equal(s, 200); assert.equal(typeof r, 'string', 'a whole question gets a whole sentence'); assert.match(r, /21,000 gas/); const [, t] = await call(`/api/web-facts?view=tx&tx_hash=${H}&chain=ethereum&format=text&question=gas%20used`); assert.equal(typeof t, 'string');
  const [, f] = await call(`/api/web-facts?view=tx&tx_hash=${H}&chain=ethereum&format=json&question=${encodeURIComponent('What was the gas used?')}`); assert.equal(f.gas_used, 21000);
  const [, o] = await call(`/api/web-facts?view=tx&tx_hash=${H}&chain=ethereum`); assert.match(o.answer, /^Confirmed: 1\.5 ETH/); assert.ok(o.servers);
  for (const v of ['balance&address=' + A, 'supply&token=USDC']) assert.equal((await call(`/api/web-facts?view=${v}&question=on%20ethereum`))[0], 200);
});
test('transaction: Base and OP Mainnet fees include the charge for posting to Ethereum', async () => {
  world({ only: 'base', receipt: { l1Fee: hex(5000000000000) } }); const r = await askTransaction(`What fee did ${H} pay on Base?`, H, 'Base');
  assert.equal(r.fee_paid, '0.00011'); assert.match(r.answer, /a total fee of 0\.00011 ETH, with 0\.000005 ETH of it for posting to Ethereum/);
});
test('transaction: an address and no hash gets what the chain says of the address', async () => { world(); const r = await askTransaction(`What is the latest transaction of ${A} on Base?`); assert.equal(r.verdict === 'address' || r.verdict === 'needs_hash', true); assert.match(r.answer, new RegExp(A)); assert.match(r.answer, /hash/); });
