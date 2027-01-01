# Sensor Check

Says whether a sensor reading can be trusted: is the sensor live, believable, in range, calibrated and signed. It can also look up public stations: NOAA buoys, USGS river gauges and airport weather stations.

**[Try it](https://telegraph-provider.vercel.app/#miner/sensor-check)**, no key or sign-in. Telegraph miner **#7938**, new in Part 2. Everything here is on Telegraph's testnet.

| | |
|---|---|
| Intent | `SENSOR_TELEMETRY_VERIFY_GENERAL` |
| Telegraph's entry test, answers that passed | 3 of 4 ([its public record](https://devnode.telegraphprotocol.com/api/miners/7938)) |
| Price | $0.01 for each answer, in test USDC |
| Reads | The figures you give it, NOAA, USGS and airport stations ([terms](../../docs/sources.md)) |
| Cost to serve | No paid data source and no language model |
| Version and licence | 1.0.0, [MIT](../../LICENSE) |
| Uptime | [Asked every 30 minutes, failures included](https://github.com/investor567768/telegraph-provider/tree/uptime#readme) |
| Missions | Resources and Agriculture, Autonomous Systems, Mining and Power (listed in the organisers' catalogue) |

## Ask it

- A cold room stuck at 4°C: [free preview](https://telegraph-provider.vercel.app/api/sensor-check?question=This+cold+room+sensor+has+read+exactly+4.0%C2%B0C+for+9+hours.+Can+I+trust+it%3F)

Through Telegraph, call `telegraph_ask_miner` on its MCP server with miner `7938`.

## What it will not do

A sudden jump on a danger detector is never talked down: it says to treat it as a real alarm until someone checks. It cannot read a private device. In both of our live checks the USGS river gauge service did not answer, and it said "Unknown" instead of guessing.

## Code

- Registration file: [miner-sensor-check.yaml](../../miner-sensor-check.yaml)
- Code: [lib/sensor.js](../../lib/sensor.js), [lib/sensor-words.js](../../lib/sensor-words.js)
- Tests: [sensor](../../test/sensor.test.js). Run them all with `npm test`.

[All miners](../../README.md) · [Judges' guide](../../JUDGES.md)
