# Crypto Price

Gives the price of a coin in US dollars: the middle of several sources (Chainlink, DexScreener, CoinGecko), so one bad source cannot set the answer.

**[Try it](https://telegraph-provider.vercel.app/#miner/crypto-price)**, no key or sign-in. Telegraph miner **#7360**, new in Part 2. Everything here is on Telegraph's testnet.

| | |
|---|---|
| Intent | `CRYPTO_PRICE_USD` |
| Telegraph's entry test, answers that passed | 2 of 2 ([its public record](https://devnode.telegraphprotocol.com/api/miners/7360)) |
| Price | $0.01 for each answer, in test USDC |
| Reads | Chainlink, DexScreener, CoinGecko ([terms](../../docs/sources.md)) |
| Cost to serve | No paid data source and no language model |
| Version and licence | 1.0.0, [MIT](../../LICENSE) |
| Uptime | [Asked every 30 minutes, failures included](https://github.com/investor567768/telegraph-provider/tree/uptime#readme) |
| Missions | Exchange, Stablecoin, Web3 Native and DeFi (our own view) |

## Ask it

- Bitcoin: [free preview](https://telegraph-provider.vercel.app/api/crypto-price?symbol=BTC)

Through Telegraph, call `telegraph_ask_miner` on its MCP server with miner `7360`.

## How good is it?

On 31 December Telegraph picked another builder's miner for the same question. Its ETH price was within 5 cents of ours.

## A paid request, with its receipt

"What is ETH worth now?"

$1,637.20. It took 3.1 seconds on 31 December 2026 ([receipt](https://devnode.telegraphprotocol.com/engine/v1/signal/0xbd9df3bd5f311a1394e22cc84fdf4c0ef77bd451579d4413311a17cb006eb234), [all requests](../../docs/mcp-evidence.md)).

## What it will not do

[This one](https://telegraph-provider.vercel.app/api/crypto-price?symbol=NOTACOIN123) gives no price and says why. Two coins that may share a ticker also get no price.

## Code

- Registration file: [miner-crypto-price.yaml](../../miner-crypto-price.yaml)
- Code: [lib/chain-facts.js](../../lib/chain-facts.js)
- Tests: [chain-facts](../../test/chain-facts.test.js). Run them all with `npm test`.

[All miners](../../README.md) · [Judges' guide](../../JUDGES.md)
