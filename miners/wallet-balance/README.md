# Wallet Balance

Says how much of a coin or token a wallet holds, on 12 blockchains, read from separate public servers.

**[Try it](https://telegraph-provider.vercel.app/#miner/wallet-balance)**, no key or sign-in. Telegraph miner **#7371**, new in Part 2. Everything here is on Telegraph's testnet.

| | |
|---|---|
| Intent | `WALLET_BALANCE_CHECK_GENERAL` |
| Telegraph's entry test, answers that passed | 3 of 5 ([its public record](https://devnode.telegraphprotocol.com/api/miners/7371)) |
| Price | $0.01 for each answer, in test USDC |
| Reads | Separate public servers ([terms](../../docs/sources.md)) |
| Cost to serve | No paid data source and no language model |
| Version and licence | 1.0.0, [MIT](../../LICENSE) |
| Uptime | [Asked every 30 minutes, failures included](https://github.com/investor567768/telegraph-provider/tree/uptime#readme) |
| Missions | Asset Management, Web3 Native and DeFi, Exchange (our own view) |

## Ask it

- The burn address on Celo: [free preview](https://telegraph-provider.vercel.app/api/wallet-balance?address=0x000000000000000000000000000000000000dEaD&chain=celo)

Through Telegraph, call `telegraph_ask_miner` on its MCP server with miner `7371`.

## A paid request, with its receipt

"How much ETH is in the Base burn address?"

4.63755 ETH. It took 2.3 seconds on 31 December 2026 ([receipt](https://devnode.telegraphprotocol.com/engine/v1/signal/0x8920da973e7399d1a734dbb1d8a4836f59043346af5c4fbbe4ed602a6ebb994d), [all requests](../../docs/mcp-evidence.md)).

## What it will not do

An address with a typing mistake is refused, with the reason. Failed its first test on 28 December (2 of 5), was rebuilt, and passed the same day.

## Code

- Registration file: [miner-wallet-balance.yaml](../../miner-wallet-balance.yaml)
- Code: [lib/chain-facts.js](../../lib/chain-facts.js)
- Tests: [chain-facts](../../test/chain-facts.test.js), [ask-facts](../../test/ask-facts.test.js). Run them all with `npm test`.

[All miners](../../README.md) · [Judges' guide](../../JUDGES.md)
