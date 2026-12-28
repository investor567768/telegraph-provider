// The questions were written by us from the public Intent description, with the right answer beside each, before the code saw them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { askWash, flows, ring, weigh } from '../lib/ask-wash.js';

const CASES = [
  ['yes', 'Wallet Alpha and Wallet Beta were created together and funded by one address. Alpha sells a token to Beta, and Beta sells it to Alpha again, 30 times a day. Is this wash trading?'],
  ['yes', 'Is this wash trading? Buyer 0x9f1 purchases NFT 88 from 0x7c2 for 12 ETH; ten minutes later 0x7c2 purchases NFT 88 from 0x9f1 for 12.2 ETH.'],
  ['yes', 'A trader uses two wallets he owns to trade a low cap token with each other and pump the reported volume.'],
  ['yes', 'Pool stats: volume 40x liquidity, 6 wallets do 90% of trades, average holding time 20 seconds. Verdict?'],
  ['yes', 'Tokens move from the deployer to 10 fresh wallets, which trade only with each other, and the ETH returns to the deployer.'],
  ['no', 'A trader sold ABC and rebought it a week later after the price dropped 30%. Wash trading?'],
  ['no', 'NFT collection had 3,000 sales between 2,400 distinct wallets with no repeat pairs. Is there wash trading?'],
  ['no', 'An arbitrage bot buys on SushiSwap and sells on Uniswap in the same transaction. Is this wash trading?'],
  ['yes', 'Seller lists a domain NFT, buyer pays 20 ETH, and on chain we see the buyer got that 20 ETH from the seller an hour earlier. Wash trading?'],
  ['yes', 'Three addresses rotate the same Bored Ape among themselves: P to Q, Q to R, R to P. Price goes up each hop. Is it wash trading?'],
  ['yes', 'A project team uses bots to buy and sell its own token from several wallets it controls so it ranks higher on DexScreener. Wash trading?'],
  ['yes', '95% of trades on this pair are between 0xAA11 and 0xBB22, equal amounts, alternating direction. Is the volume organic?'],
  ['yes', 'A crypto exchange was found to be trading against itself to show higher volume. What is this called and is it manipulation?'],
  ['yes', 'Same-block buys and sells of equal size by one contract account for 70% of pool volume, with zero net exposure.'],
  ['no', 'A fund rebalanced its portfolio by selling BTC and buying ETH from unrelated counterparties on a public exchange. Wash trading?'],
  ['no', 'A stablecoin pool did $300M volume on $150M liquidity from 9,000 traders. Is this wash trading?'],
  ['no', 'User swaps USDC for ETH once a week and never sells. Wash trading?'],
  ['no', 'A gamer sold a sword NFT to a stranger, who later resold it to another stranger. No shared funding. Is this wash trading?'],
  ['yes', 'A collector sells an NFT to himself through a second account to set a new floor price. Is it wash trading?'],
  ['yes', 'Wallet X buys 500 tokens from Wallet Y, then Wallet Y buys the same 500 tokens from Wallet X, repeated 60 times.'],
  ['yes', 'Bubble map shows six addresses that all received ETH from one wallet, and they make up 78% of the pair\'s volume. Real or fake volume?'],
  ['yes', '24h volume is $12M, liquidity is $80k and there are 14 unique traders. Is this volume real?'],
  ['yes', 'The funds left the trader, passed through two intermediary wallets, and came back to the trader within the hour. Wash trading?'],
  ['yes', 'Two accounts registered to the same IP address and owner fill each other\'s limit orders all day.'],
  ['no', 'A whale sold 5,000 ETH into a DEX pool and the tokens were bought by hundreds of different buyers. Wash trading?'],
  ['no', 'An employee moves tokens from their hot wallet to cold storage. Is that wash trading?'],
  ['no', 'The top 10 wallets are 15% of volume, funding sources are diverse, and there are no repeated counterparties. Verdict?'],
  ['no', 'A trader day-trades SOL with 20 buys and 20 sells against the open order book and takes real gains and losses. Is it wash trading?'],
  ['yes', 'User buys NFT #22 from their second wallet at 50 ETH, then transfers the 50 ETH back to the second wallet. Does this look like wash trading?'],
  ['yes', 'Address 0x12..ab bought TOKEN 40 times and sold it 40 times in one hour, ending with the same balance it started with. Is that wash trading?'],
  ['yes', 'The seller of a CryptoPunk sent the buyer the ETH used for the purchase minutes before the sale. Is this a wash trade?'],
  ['yes', 'Trades alternate between two wallets every 12 seconds, always for exactly 1.5 ETH, and neither wallet pays more than gas. Wash trading or legitimate?'],
  ['yes', 'A cluster of 8 wallets created on the same day by one deployer accounts for 92% of a memecoin\'s volume.'],
  ['yes', 'Given transactions: Tx1: A sells 1000 XYZ to B at $1. Tx2: B sells 1000 XYZ to C at $1. Tx3: C sells 1000 XYZ to A at $1. Is there circular trading?'],
  ['yes', 'Exchange reports $1B in daily volume but has only 300 active users and an order book depth of $10k. Is its volume fake?'],
  ['yes', 'Wallets 1, 2 and 3 were funded by wallet 0 and pass the same tokens around in a circle.'],
  ['yes', 'A pool has 1,200 trades today, 1,150 of them made by the same three bots buying and selling from each other. Wash trading?'],
  ['yes', 'A broker executes matching buy and sell orders for the same client at the same price with no change in beneficial ownership. Is this wash trading?'],
  ['no', 'A user bought 2 ETH on Uniswap and sold 2 ETH on Coinbase ten minutes later to capture a price gap. Is it wash trading?'],
  ['no', 'An investor sold shares at a loss and bought a different company\'s stock. Is this a wash trade?'],
  ['no', 'A token had 900 swaps by 850 wallets, the largest wallet made 3% of the volume. Suspicious?'],
  ['no', 'Wallet A sold tokens to wallet B once. B later sold them to an unrelated wallet C at a higher price. Is this wash trading?'],
  ['no', 'Liquidity providers rebalanced after a major token unlock and volume tripled across thousands of holders. Wash trading?'],
  ['yes', 'Wallet A sells an NFT to Wallet B for 10 ETH. Wallet B sells it to Wallet C for 10.1 ETH. Wallet C sells it back to Wallet A for 10 ETH. Is this wash trading?'],
  ['yes', 'A -> B -> C -> A, 50,000 USDC each hop within 3 minutes. Is this wash trading?'],
  ['yes', 'Token XYZ shows $5M daily volume with $50k liquidity. 85% of the volume comes from 3 wallets funded by the same address. Is the volume artificial?'],
  ['yes', 'Two wallets, 0xabc123 and 0xdef456, traded the same token back and forth 200 times in 24 hours with no net change in position. Detect wash trading.'],
  ['yes', 'Is it wash trading if the buyer and seller are the same person?'],
  ['yes', '0xaaa1 sold 100 TOK to 0xbbb2, 0xbbb2 sold 100 TOK to 0xaaa1 five minutes later. Does this indicate wash trading?'],
  ['yes', 'Analyze: five wallets, all funded from a single exchange withdrawal, trade with each other every 30 seconds in identical sizes. Net position zero.'],
  ['yes', 'A trader runs two accounts and buys and sells the same futures contract between them to earn trading rewards. The accounts are controlled by the same person. Wash trade?'],
  ['yes', 'An address repeatedly buys and sells a token to itself through a DEX pool to climb trending lists.'],
  ['no', 'A DEX pool had $2M volume from 4,500 unique wallets, no common funding source, and the top 10 wallets made 8% of the volume. Is this wash trading?'],
  ['no', 'A market maker quotes both sides on Uniswap and Binance, hedging its inventory. Is this wash trading?'],
  ['no', 'Trader A bought 10 ETH from the pool on Monday and sold it on Friday at a 5% profit. The wallets are unrelated. Is this wash trading?'],
  ['no', 'Volume rose 400% after a Binance listing announcement, with 12,000 independent traders and no circular transfers between wallets. Is this wash trading?'],
  ['no', 'Wallet A sells 5 ETH to Wallet B. The wallets are funded from different exchanges and B still holds the tokens. Wash trading?'],
  ['live', 'Is the volume of PEPE on Ethereum wash traded?'],
  ['live', 'Check 0x6982508145454Ce325dDbE47a25d4ec3d2311933 on ethereum for circular trading between linked wallets'],
  ['live', 'What percentage of BRETT volume on Base is wash trading?'],
  ['live', 'Detect wash trading for token 0x532f27101965dd16442E59d40670FaF5eBB142E4 on Base'],
  ['live', 'Are there circular transfer loops between affiliated wallets in the WETH/USDC pool on Base?'],
  ['yes', 'Identify wash trading: wallets W1, W2 and W3 share a common funder; W1 sends 100 ETH to W2, W2 sends 100 ETH to W3, W3 sends 99.9 ETH to W1'],
  ['yes', 'An NFT was sold 12 times between two addresses in one day at rising prices, and both addresses were funded by the same wallet.'],
  ['no', 'Hundreds of retail buyers purchased the token after launch. No wallet traded with itself and there were no linked wallets. Is it wash trading?'],
  ['unclear', 'One wallet made 30% of the volume. Is this wash trading?'],
];
const said = w => (!w ? 'live' : { wash_trading: 'yes', likely_wash_trading: 'yes', unclear: 'unclear', not_wash_trading: 'no' }[w.verdict]);
for (const [want, q] of CASES) test(`${want}: ${q.slice(0, 80)}`, () => assert.equal(said(weigh(q)), want));

test('trades are followed as a graph, whoever is named first', () => {
  assert.deepEqual(flows('A sells 5 ETH to B, B buys 2 ETH from C').map(e => [e.from, e.to, e.amount]), [['A', 'B', 5], ['C', 'B', 2]]);
  assert.deepEqual(ring(flows('A -> B -> C -> A')), ['A', 'B', 'C', 'A']);
  assert.equal(ring(flows('A sells to B, B sells to C')), null);
});
test('the answer leads with the verdict, names the signs and says where they came from', async () => {
  const r = await askWash('Wallet A sells an NFT to Wallet B. Wallet B sells it back to Wallet A. Is this wash trading?');
  assert.match(r.answer, /^Yes, on these facts this is wash trading: it goes A to B to A/); assert.match(r.answer, /facts in the question, not from chain data\.$/);
  assert.deepEqual([r.wash_trading_detected, r.basis, r.circular_path], [true, 'the question', ['A', 'B', 'A']]);
  const n = await askWash('A market maker hedges its inventory across two exchanges. Is this wash trading?'); assert.equal(n.wash_trading_detected, false);
});
test('long or odd text does not slow it down', () => { for (const x of ['Wallet A sells to B ', '0x', 'A -> ', '5% of volume ', 'to the same wallet and ']) { const t = Date.now(); weigh(x.repeat(1000)); assert.ok(Date.now() - t < 500); } });
