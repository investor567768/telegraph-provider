# Network Fee

Says what a transaction costs now on a network, in gwei and in US dollars.

**[Try it](https://telegraph-provider.vercel.app/#miner/gas-price)**, no key or sign-in. Telegraph miner **#7368**, new in Part 2. Everything here is on Telegraph's testnet.

| | |
|---|---|
| Intent | `GAS_PRICE_GENERAL` |
| Telegraph's entry test, answers that passed | Passed (the public record shows no count) ([its public record](https://devnode.telegraphprotocol.com/api/miners/7368)) |
| Price | $0.01 for each answer, in test USDC |
| Reads | Separate public servers, Chainlink ([terms](../../docs/sources.md)) |
| Cost to serve | No paid data source and no language model |
| Version and licence | 1.0.0, [MIT](../../LICENSE) |
| Uptime | [Asked every 30 minutes, failures included](https://github.com/investor567768/telegraph-provider/tree/uptime#readme) |
| Missions | Exchange, Stablecoin, Web3 Native and DeFi (our own view) |

## Ask it

- Ethereum: [free preview](https://telegraph-provider.vercel.app/api/gas-price?chain=ethereum)

Through Telegraph, call `telegraph_ask_miner` on its MCP server with miner `7368`.

## A paid request, with its receipt

"What does a transaction on Base cost now?"

0.006 gwei, so a simple transfer costs about $0.0002. It took 2.5 seconds on 31 December 2026 ([receipt](https://devnode.telegraphprotocol.com/engine/v1/signal/0x48e9c20b1fbb6d9db0b09e03884f549df7f030f3cc4eaa848097aa715795674a), [all requests](../../docs/mcp-evidence.md)).

## What it will not do

For a network it does not read, it gives no fee and lists the networks it does read.

## Code

- Registration file: [miner-gas-price.yaml](../../miner-gas-price.yaml)
- Code: [lib/chain-facts.js](../../lib/chain-facts.js)
- Tests: [chain-facts](../../test/chain-facts.test.js). Run them all with `npm test`.

[All miners](../../README.md) · [Judges' guide](../../JUDGES.md)
