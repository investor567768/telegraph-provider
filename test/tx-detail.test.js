import test from 'node:test';
import assert from 'node:assert/strict';
import { askedFor, described, transfersIn } from '../lib/tx-detail.js';
import { ruling } from '../lib/ask-tx.js';
import { generalAnswer } from '../lib/tx-rules.js';

test('a question that describes a transaction is answered from its own facts', () => {
  for (const [q, want] of [
    ['A receipt shows status 0x1 and one Transfer log of USDC with value 2500000. How much USDC moved?', /^2\.5 USDC moved/],
    ['A Bitcoin tx has inputs of 0.8 BTC and outputs of 0.5 and 0.2998 BTC. What is the fee?', /^The fee is 0\.0002 BTC/],
    ['maxFeePerGas is 25 gwei, base fee 24 gwei, priority fee 3 gwei. What effective gas price is paid?', /^The price paid is 25 gwei/],
    ['max fee is 10 gwei, base fee 24 gwei, priority fee 3 gwei. What gas price is paid?', /^It cannot be included now/],
    ['The value of a transaction is 0x6f05b59d3b20000. How much ETH is that?', /^That is 0\.5 ETH/],
    ['On Solana, err: null in slot 9. Did it succeed?', /^Yes, it succeeded/], ['A Solana tx returned InstructionError. Did it work?', /failed/],
    ['Input data begins 0x23b872dd. What is it?', /transferFrom/],
    ['Transfer event from the zero address to 0x5aAe...eAed. What happened?', /^It is a mint/],
    ['It moved 250 USDT from 0x5aAe...eAed to 0xfB69...d359 and was confirmed. Who received it?', /^0xfB69\.\.\.d359 received 250 USDT/],
    ['3 ETH from 0x5aAe...eAed to 0xfB69...d359, status reverted. Did it arrive?', /failed, so nothing arrived/],
  ]) assert.match(described(q) || '', want, q);
  for (const q of ['What is a nonce?', 'Why is my transaction pending?', 'Is USDC safe?', 'How much gas does a transfer use?', 'What is the value field?']) assert.equal(described(q), null, q);
});
test('transfers are read from the logs, and an NFT is not counted as an amount', () => {
  const T = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef', a = '0x' + '0'.repeat(24) + '11'.repeat(20);
  assert.equal(transfersIn([{ address: '0x1', topics: [T, a, a], data: '0x0a' }])[0].raw, 10n);
  assert.deepEqual(transfersIn([{ address: '0x1', topics: [T, a, a, a], data: '0x' }]), []); assert.deepEqual(transfersIn(null), []);
});
test('only the detail that was asked for is added', () => {
  const o = { status: 'confirmed', coin: 'ETH', value_exact: '1.5', fee_paid: '0.1', block_number: 9, extra: { type: 2, index: 4, selector: null, value_wei: '15' }, transfers: [] };
  assert.equal(askedFor('What is the status?', o), ''); assert.match(askedFor('Is it legacy?', o), /type 2/); assert.match(askedFor('Total including fees?', o), /1\.6 ETH in all/);
});
test('a reverted payment is never said to have moved', () => {
  const o = { status: 'failed', coin: 'ETH', value_exact: '0.1' };
  for (const q of ['Did the sender lose the 0.1 ETH?', 'Did it send 0.1 ETH?', 'Has the recipient received 0.1 ETH?']) assert.match(ruling(q, o), /^No: .*reverted/, q);
  assert.match(ruling('Did it send 0.1 ETH?', { ...o, status: 'confirmed' }), /^Yes, the amount was 0\.1/); assert.equal(ruling('Did it fail?', o), 'Yes. ');
});
test('three more general questions', () => {
  assert.match(generalAnswer('Two transactions have nonce 12 and one was mined. What about the other?'), /^Only one/); assert.match(generalAnswer('Why did my swap return fewer tokens than quoted?'), /slippage/);
  assert.match(generalAnswer('The hash returns null on Ethereum but was sent on Base. What now?'), /wrong network/);
});
