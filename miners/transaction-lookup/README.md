# Transaction Lookup

Finds which network a transaction is on, says what happened to it, and checks claims about it: who sent it, how much, the block and the fee.

**[Try it](https://telegraph-provider.vercel.app/#miner/transaction)**, no key or sign-in. Telegraph miner **#7370**, new in Part 2. Everything here is on Telegraph's testnet.

| | |
|---|---|
| Intent | `ONCHAIN_TX_LOOKUP_GENERAL` |
| Telegraph's entry test, answers that passed | 3 of 5 ([its public record](https://devnode.telegraphprotocol.com/api/miners/7370)) |
| Price | $0.01 for each answer, in test USDC |
| Reads | Separate public servers ([terms](../../docs/sources.md)) |
| Cost to serve | No paid data source and no language model |
| Version and licence | 1.0.0, [MIT](../../LICENSE) |
| Uptime | [Asked every 30 minutes, failures included](https://github.com/investor567768/telegraph-provider/tree/uptime#readme) |
| Missions | Exchange, Stablecoin, Web3 Native and DeFi (our own view) |

## Ask it

- Did it go through?: [free preview](https://telegraph-provider.vercel.app/api/transaction?question=Did+transaction+0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060+succeed%2C+and+what+was+the+fee%3F)

Through Telegraph, call `telegraph_ask_miner` on its MCP server with miner `7370`.

## How good is it?

Matched four answers published by another builder: sender, receiver, block and amount.

## A paid request, with its receipt

"Did this payment go through?"

Yes, in block 46147 on 7 August 2015. It took 3.5 seconds on 31 December 2026 ([receipt](https://devnode.telegraphprotocol.com/engine/v1/signal/0x613e48f6a721366adffb5cc24f19c011ea8f5617c815791a8715328bad7b872a), [all requests](../../docs/mcp-evidence.md)).

## What it will not do

A cut-off transaction number is refused, with what is wrong. On 30 December we found that it said "Yes" to a claim with a wrong fee. It now checks the fee, gas used and gas price too.

## Code

- Registration file: [miner-transaction.yaml](../../miner-transaction.yaml)
- Code: [lib/tx-detail.js](../../lib/tx-detail.js), [lib/tx-kinds.js](../../lib/tx-kinds.js), [lib/tx-rules.js](../../lib/tx-rules.js)
- Tests: [ask-tx](../../test/ask-tx.test.js), [tx-detail](../../test/tx-detail.test.js), [tx-kinds](../../test/tx-kinds.test.js), [tx-rules](../../test/tx-rules.test.js). Run them all with `npm test`.

[All miners](../../README.md) · [Judges' guide](../../JUDGES.md)
