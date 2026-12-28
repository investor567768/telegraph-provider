import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TX_RULES, ABOUT, NEEDS_ID } from '../lib/tx-rules.js';
import { askTransaction } from '../lib/ask-facts.js';

const say = async q => (await askTransaction(q)).answer;
test('a general question about transactions gets an answer, not a demand for a hash', async () => {
  for (const [q, want] of [
    ['How can I tell whether an Ethereum transaction succeeded or failed?', /receipt.*1 \(0x1\)/],
    ['Can a transaction be confirmed but still have failed?', /^Yes\. Confirmed means/],
    ['Can a confirmed transaction be reversed?', /^No\. A confirmed/],
    ['What does it mean if eth_getTransactionReceipt returns null?', /null receipt/],
    ['Why is the transaction pending for hours?', /nonce/],
    ['How is the fee calculated after EIP-1559?', /base fee plus the priority fee/],
    ['I sent USDC but the value shows 0 ETH. Did it arrive?', /value of 0 is normal/],
    ['Does a hash on Base exist on Ethereum as well?', /own record/],
    ['Is it safe to share my transaction hash?', /public and safe/],
    ['What is a gas price of 25 gwei in ETH?', /^25 gwei is 0\.000000025 ETH/],
    ['What does a value of 1000000000000000000 wei mean?', /is 1 ETH/],
  ]) assert.match(await say(q), want, q);
});
test('a question about one transaction with no usable id says what is missing, and claims nothing', async () => {
  assert.equal(await say('Look up the swap from yesterday.'), NEEDS_ID);
  const r = await askTransaction('Show the details of 0x5df9b87991262f6ba471f09758cde1c0fc1de734');
  assert.match(r.answer, /wallet or contract address, not a transaction hash/); assert.equal(r.status, null); assert.ok(r.confidence < 0.5);
  assert.equal(await say('What can a block explorer say about transactions in general?'), ABOUT);
});
test('no rule promises anything about a real transaction, and each has words to say', () => {
  for (const [re, text] of TX_RULES) { assert.ok(re instanceof RegExp && text.length > 80 && text.length < 620, text.slice(0, 40)); assert.doesNotMatch(text, /undefined|—/); }
});
