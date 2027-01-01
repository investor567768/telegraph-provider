# Storm and Fire

Says whether a storm, cyclone, flood or fire is near a place: wind, rain, cyclones and floods anywhere, and live bushfires in New South Wales.

**[Try it](https://telegraph-provider.vercel.app/#miner/storm-alert)**, no key or sign-in. Telegraph miner **#7066**, new in Part 2. Everything here is on Telegraph's testnet.

| | |
|---|---|
| Intent | `STORM_ALERT_GENERAL` |
| Telegraph's entry test, answers that passed | 3 of 5 ([its public record](https://devnode.telegraphprotocol.com/api/miners/7066)) |
| Price | $0.01 for each answer, in test USDC |
| Reads | MET Norway, NOAA, GDACS ([terms](../../docs/sources.md)) |
| Cost to serve | No paid data source and no language model |
| Version and licence | 1.0.0, [MIT](../../LICENSE) |
| Uptime | [Asked every 30 minutes, failures included](https://github.com/investor567768/telegraph-provider/tree/uptime#readme) |
| Missions | Resources and Agriculture, Mining and Power, Consumer Automation (our own view) |

## Ask it

- Lagos: [free preview](https://telegraph-provider.vercel.app/api/storm-alert?location=Lagos%2C+Nigeria)

Through Telegraph, call `telegraph_ask_miner` on its MCP server with miner `7066`.

## How good is it?

It was the top earner in Climate & Weather on Anjoman from 26 December to 1 January ([picture](../../docs/earnings.md#top-of-its-category-for-a-week-twice)). That is Anjoman's estimate, and it includes test traffic.

Another builder (Rita) compared one fire with the Rural Fire Service's own feed on 23 December: "917 ha, under control, it matches."

## A paid request, with its receipt

"Is there storm, fire, cyclone or flood risk in Sydney?"

LOW, 0.234 out of 1. One bushfire within 50 km, no cyclone or major flood listed near. It took 5.6 seconds on 31 December 2026 ([receipt](https://devnode.telegraphprotocol.com/engine/v1/signal/0xa7b18bbbc0bdc61a662aefc4837899ae9f1ce696e29a894a450f8e7cb5c3877d), [all requests](../../docs/mcp-evidence.md)).

## Use by others

30 paid requests from 3 wallets that are not ours. One wallet made 28 of them on four days in a row, 28 to 31 December. One came from Anthony's Cascade Desk on 27 December: [Receipt](https://devnode.telegraphprotocol.com/engine/v1/signal/0x07dcc960801a96002fe9265688a33331d3b932e8805317e3aec34e8ec0d6237e). One came from NFT KING on 25 December, whose miner we also called. [Every wallet](../../docs/usage.md).

## What it will not do

It never says that something is damaged. Outside New South Wales it says fires were "not checked", which is different from "none".

## Code

- Registration file: [miner-storm-grid.yaml](../../miner-storm-grid.yaml)
- Code: [api/storm-grid.js](../../api/storm-grid.js)
- Tests: [storm-grid](../../test/storm-grid.test.js). Run them all with `npm test`.

[All miners](../../README.md) · [Judges' guide](../../JUDGES.md)
