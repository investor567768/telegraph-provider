# Temperature Now

Says how hot it is in a city right now: an airport thermometer checked against a second source, MET Norway.

**[Try it](https://telegraph-provider.vercel.app/#miner/temperature)**, no key or sign-in. Telegraph miner **#7937**, new in Part 2. Everything here is on Telegraph's testnet.

| | |
|---|---|
| Intent | `WEATHER_CHECK_TEMPERATURE` |
| Telegraph's entry test, answers that passed | 2 of 2 ([its public record](https://devnode.telegraphprotocol.com/api/miners/7937)) |
| Price | $0.01 for each answer, in test USDC |
| Reads | Airport weather reports, MET Norway ([terms](../../docs/sources.md)) |
| Cost to serve | No paid data source and no language model |
| Version and licence | 1.0.0, [MIT](../../LICENSE) |
| Uptime | [Asked every 30 minutes, failures included](https://github.com/investor567768/telegraph-provider/tree/uptime#readme) |
| Missions | Resources and Agriculture, Commodities, Consumer Automation, Personal Agent (our own view) |

## Ask it

- Lagos: [free preview](https://telegraph-provider.vercel.app/api/temperature?location=Lagos)

Through Telegraph, call `telegraph_ask_miner` on its MCP server with miner `7937`.

## How good is it?

Compared with Open-Meteo, which is not one of its sources, twice on 1 January. Nine cities: 0.6 degrees apart on average. Twelve cities: 1.4 on average and 4.4 at most, in New York, where the miner said that its own two sources disagreed.

## Paid requests, with receipts

Through Telegraph's MCP server on 1 January 2027, at $0.01 each ([all requests](../../docs/mcp-evidence.md)).

| Question | Answer | Seconds | Receipt |
|---|---|---|---|
| How hot is it in Lagos now? | 28.3°C, from one source: no airport nearby had reported, and it said so | 7.6 | [0x7eb9…e5ca](https://devnode.telegraphprotocol.com/engine/v1/signal/0x7eb97897dc1294f2d4b2ef0a35d4b47caddd523b078bfe267b22e5dca272e5ca) |

## What it will not do

It gives no forecast and no past temperature. When its two sources disagree, it says so and by how much.

## Code

- Registration file: [miner-temperature.yaml](../../miner-temperature.yaml)
- Code: [lib/temperature.js](../../lib/temperature.js)
- Tests: [temperature](../../test/temperature.test.js). Run them all with `npm test`.

[All miners](../../README.md) · [Judges' guide](../../JUDGES.md)
