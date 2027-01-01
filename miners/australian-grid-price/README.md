# Australian Grid Price

Says what wholesale power cost in Australia in any five minutes, from the market operator's own files. It also covers US grids, Great Britain and 15 European zones.

**[Try it](https://telegraph-provider.vercel.app/#miner/power-price)**, no key or sign-in. Telegraph miner **#6895**, new in Part 2. Everything here is on Telegraph's testnet.

| | |
|---|---|
| Intent | `GRID_POWER_PRICE_GENERAL` |
| Telegraph's entry test, answers that passed | Not graded: the test timed out and it went live ([its public record](https://devnode.telegraphprotocol.com/api/miners/6895)) |
| Price | $0.01 for each answer, in test USDC |
| Reads | AEMO, European Central Bank ([terms](../../docs/sources.md)) |
| Cost to serve | No paid data source and no language model |
| Version and licence | 1.0.0, [MIT](../../LICENSE) |
| Uptime | [Asked every 30 minutes, failures included](https://github.com/investor567768/telegraph-provider/tree/uptime#readme) |
| Missions | Resources and Agriculture, Autonomous Systems, Mining and Power (listed in the organisers' catalogue) |

## Ask it

- Victoria: [free preview](https://telegraph-provider.vercel.app/api/power-price?node_or_zone=VIC1)

Through Telegraph, call `telegraph_ask_miner` on its MCP server with miner `6895`.

## How good is it?

It was the top earner in Energy & Infrastructure on Anjoman from 24 to 30 December ([picture](../../docs/earnings.md#top-of-its-category-for-a-week-twice)). That is Anjoman's estimate, and it includes test traffic.

First of 33 on this Intent over Telegraph's last 12 scoring rounds, read on 31 December. The average is 0.35: this Intent is hard for everyone. Rita tested Victoria in her app on 23 December: "36 of 36 prices found".

## A paid request, with its receipt

"What does power cost in Sydney now?"

84.67 AUD per MWh. It took 6.0 seconds on 31 December 2026 ([receipt](https://devnode.telegraphprotocol.com/engine/v1/signal/0xcec4834b574b5e4edc815e141576b7d8af3060d0f060e3e4d3e09790c6c4847f), [all requests](../../docs/mcp-evidence.md)).

## Use by others

51 paid requests from 4 wallets that are not ours. One wallet made 28 of them on four days in a row, 28 to 31 December. Anthony's Cascade Desk made one on 27 December: [Receipt](https://devnode.telegraphprotocol.com/engine/v1/signal/0x9d776c11966914e447999f018b1c07aa8eba922474ea38540d3e82a39aa30c23). [Every wallet](../../docs/usage.md).

## What it will not do

It never estimates a price for a grid it does not read. It gives the wholesale price, not a household bill.

## Code

- Registration file: [miner-aemo.yaml](../../miner-aemo.yaml)
- Code: [api/aemo-price.js](../../api/aemo-price.js)
- Tests: [aemo-price](../../test/aemo-price.test.js), [aemo-saved](../../test/aemo-saved.test.js), [more-grids](../../test/more-grids.test.js), [europe](../../test/europe.test.js). Run them all with `npm test`.

[All miners](../../README.md) · [Judges' guide](../../JUDGES.md)
