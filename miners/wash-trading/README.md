# Wash Trading Check

Says whether a token's volume looks real, or whether a few wallets trade with themselves. It can look up a token, or judge trades given in the question.

**[Try it](https://telegraph-provider.vercel.app/#miner/wash-trading)**, no key or sign-in. Telegraph miner **#7380**, new in Part 2. Everything here is on Telegraph's testnet.

| | |
|---|---|
| Intent | `WASH_TRADING_DETECTION_GENERAL` |
| Telegraph's entry test, answers that passed | 4 of 5 ([its public record](https://devnode.telegraphprotocol.com/api/miners/7380)) |
| Price | $0.01 for each answer, in test USDC |
| Reads | GeckoTerminal, The blockchain ([terms](../../docs/sources.md)) |
| Cost to serve | No paid data source and no language model |
| Version and licence | 1.0.0, [MIT](../../LICENSE) |
| Uptime | [Asked every 30 minutes, failures included](https://github.com/investor567768/telegraph-provider/tree/uptime#readme) |
| Missions | Exchange, Asset Management, Web3 Native and DeFi (listed in the organisers' catalogue) |

## Ask it

- BRETT on Base: [free preview](https://telegraph-provider.vercel.app/api/wash-trading?token=BRETT&chain=base)

Through Telegraph, call `telegraph_ask_miner` on its MCP server with miner `7380`.

## A paid request, with its receipt

"Should I trade BRETT on Base? Is its volume real?"

Some signs, not enough to call it: one wallet made 38% of the volume in the pool it read. It took 6.7 seconds on 31 December 2026 ([receipt](https://devnode.telegraphprotocol.com/engine/v1/signal/0xfcbf6f224c05cb4446993ec4e1dfc5feb4f5538835068ac5a3b3d1276b21a7d8), [all requests](../../docs/mcp-evidence.md)).

## What it will not do

It never calls a token safe and never accuses a person. It reads one pool and up to its last 300 trades, and says so. None of its graded answers passed on 28 December; it was rebuilt and passed the same day.

## Code

- Registration file: [miner-wash-trading.yaml](../../miner-wash-trading.yaml)
- Code: [lib/wash-facts.js](../../lib/wash-facts.js)
- Tests: [wash-facts](../../test/wash-facts.test.js), [ask-wash](../../test/ask-wash.test.js). Run them all with `npm test`.

[All miners](../../README.md) · [Judges' guide](../../JUDGES.md)
