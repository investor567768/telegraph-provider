// Offline. The questions were written by us, with the right answer beside each.
import test from 'node:test';
import assert from 'node:assert/strict';
import { facts, withoutId, checks, ruling, kindOf } from '../lib/ask-tx.js';
import { findMore, findChain, MORE } from '../lib/chain-facts.js';

const say = q => withoutId(q)?.answer;
test('a receipt given in the question is worked out: status, fee, total and confirmations', () => {
  const r = withoutId('An Ethereum receipt has "status": "0x1", "gasUsed": 21000 and gas price of 30 gwei for a transfer of 2 ETH. Was it successful and what was the total cost?');
  assert.match(r.answer, /^The transaction succeeded/); assert.match(r.answer, /fee was 0\.00063 ETH/); assert.match(r.answer, /paid 2\.00063 ETH in all/); assert.match(r.answer, /not read from the chain/);
  assert.deepEqual([r.status, r.gas_used, r.fee_paid, r.basis], ['confirmed', 21000, '0.00063', 'the question']);
  assert.match(say('Receipt status 0x0, gasUsed 48000, effectiveGasPrice 20 gwei. Did it go through?'), /^The transaction failed.*0\.00096 ETH.*still charged/);
  assert.match(say('It ran out of gas with a gas limit of 60000 at 10 gwei. What happened to my 1.5 ETH?'), /ran out of gas.*0\.0006 ETH.*1\.5 ETH stayed with the sender/);
  assert.match(say('eth_getTransactionByHash returns blockNumber null. Is it confirmed?'), /^The transaction is still pending/);
  assert.match(say('It was mined in block 19000000 and the latest block is 19000011. How many confirmations?'), /12 confirmations/);
  assert.match(say('base fee 18 gwei, priority fee 2 gwei, gas used 21000: what fee did the sender pay?'), /0\.00042 ETH/);
});
test('the answer never says yes to "did it fail?" when it succeeded', () => assert.match(say('A tx has status 1 but the tokens never arrived. Did it fail?'), /^The transaction succeeded/));
test('general questions and broken hashes get a real answer, and a question with nothing to go on does not', () => {
  assert.match(say('Does a failed transaction still cost gas?'), /^Yes/); assert.match(say('What does status 0x1 mean in a receipt?'), /receipt.*1 \(0x1\) means it succeeded/);
  assert.match(say('Status of 0x1234567890abcdef1234?'), /20 characters after 0x, and a hash has 64/); assert.match(say('How do I cancel a pending transaction?'), /same nonce/);
  for (const q of ['What is the status of my transaction?', 'Did my transaction succeed?', '']) { assert.equal(facts(q), null); assert.equal(withoutId(q), null); }
});
const A = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed', B = '0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359', T = { status: 'confirmed', from: A, to: B, block_number: 19000000, value_exact: '2', coin: 'ETH' };
test('each claim is checked against the chain', () => {
  assert.equal(ruling(`Did this send 2 ETH to ${B}?`, T), `Yes, the amount was 2 ETH, and the recipient was ${B}. `);
  assert.equal(ruling('Did this send 3 ETH?', T), 'No: the amount was 2 ETH. ');
  assert.equal(ruling('Is it true that it was mined in block 19000001?', T), 'No: it is in block 19000000. ');
  assert.equal(ruling('Did it fail?', T), 'No. '); assert.equal(ruling('Did it succeed?', T), 'Yes. '); assert.equal(ruling('Did it succeed?', { ...T, status: 'pending' }), 'No. ');
  assert.equal(ruling(`Was the sender ${B}?`, T), `No: the sender was ${A}. `);
  for (const q of ['What was the amount?', 'Why did it fail?', 'Did it succeed or fail?', 'Who sent it?']) assert.deepEqual(checks(q, T), [], q);
});
test('more networks are read only for transactions, and a test network is only itself', () => {
  assert.equal(findMore('on Base Sepolia').key, 'base-sepolia'); assert.equal(findMore('Sepolia').key, 'sepolia'); assert.equal(findMore('zkSync Era').key, 'zksync'); assert.equal(findMore('Base'), null);
  assert.equal(findChain('base sepolia'), null, 'the other miners still refuse it'); for (const c of MORE) assert.ok(c.urls.length >= 2 && c.urls.every(u => u.startsWith('https://')));
});
test('the server log holds the kind of question and none of its words', () => {
  const line = JSON.stringify(kindOf(`Did 0x${'ab'.repeat(32)} send 2 ETH to ${B}?`, { status: 'confirmed', chain: 'Base', claims: 2 }));
  assert.doesNotMatch(line, /abab|fB69|send/); assert.match(line, /"has_id":true/);
});
test('a claimed fee, gas or gas price is checked, and is never read as the amount sent', () => {
  const X = { ...T, fee_paid: '0.0000696855', gas_used: 46109, gas_price_gwei: '1.5' };
  assert.equal(ruling('Verify this claim: it sent 2 ETH in block 19000000 and paid a fee of 0.000697 ETH. Is it correct?', X), 'No: the fee was 0.0000696855 ETH. ');
  assert.equal(ruling('Verify that it paid a fee of 0.0000697 ETH and sent 2 ETH.', X), 'Yes, the amount was 2 ETH, and the fee was 0.0000696855 ETH. ');
  assert.equal(ruling('Is it true that the sender paid 0.001 ETH in gas fees?', X), 'No: the fee was 0.0000696855 ETH. ');
  assert.equal(ruling('Is it true that it used 46,109 gas at a gas price of 3 gwei?', X), 'No: the gas price was 1.5 gwei. ');
  assert.equal(ruling('Is it true that the gas used was 21000?', X), 'No: it used 46,109 gas. ');
  assert.equal(ruling('Is it true that this sent 2 ETH on Sepolia?', { ...X, coin: 'test ETH' }), 'Yes, the amount was 2 test ETH. ');
});
