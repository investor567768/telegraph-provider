# Token Supply

Says how many of a token exist, and how many sit in burn addresses. It reads the token's own contract.

**[Try it](https://telegraph-provider.vercel.app/#miner/token-supply)**, no key or sign-in. Telegraph miner **#7378**, new in Part 2. Everything here is on Telegraph's testnet.

| | |
|---|---|
| Intent | `TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL` |
| Telegraph's entry test, answers that passed | 5 of 5 ([its public record](https://devnode.telegraphprotocol.com/api/miners/7378)) |
| Price | $0.01 for each answer, in test USDC |
| Reads | The token's own contract ([terms](../../docs/sources.md)) |
| Cost to serve | No paid data source and no language model |
| Version and licence | 1.0.0, [MIT](../../LICENSE) |
| Uptime | [Asked every 30 minutes, failures included](https://github.com/investor567768/telegraph-provider/tree/uptime#readme) |
| Missions | Exchange (listed in the organisers' catalogue)<br>Stablecoin, Web3 Native and DeFi (our own view) |

## Ask it

- USDC on Celo: [free preview](https://telegraph-provider.vercel.app/api/token-supply?token=USDC+on+Celo)

Through Telegraph, call `telegraph_ask_miner` on its MCP server with miner `7378`.

## How good is it?

Matched another builder's miner exactly on USDC on Base, 27 December: 4,205,782,797.873339.

## A paid request, with its receipt

"How many BRETT exist, and how many are burned?"

9,999,997,544, of which 90,526,892 sit in burn addresses. It took 2.5 seconds on 31 December 2026 ([receipt](https://devnode.telegraphprotocol.com/engine/v1/signal/0x4e35733a4f647485f82b4d5eace849817cb924a518127f309ac9f100d5af7dda), [all requests](../../docs/mcp-evidence.md)).

## What it will not do

A contract that does not carry the token's name gets no figure, with the reason. Failed its first test on 28 December (1 of 5), was rebuilt, and passed the same day.

## Code

- Registration file: [miner-token-supply.yaml](../../miner-token-supply.yaml)
- Code: [lib/chain-facts.js](../../lib/chain-facts.js)
- Tests: [chain-facts](../../test/chain-facts.test.js), [ask-facts](../../test/ask-facts.test.js). Run them all with `npm test`.

[All miners](../../README.md) · [Judges' guide](../../JUDGES.md)
