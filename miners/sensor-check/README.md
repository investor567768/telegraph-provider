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

## Paid requests, with receipts

Through Telegraph's MCP server on 1 January 2027, at $0.01 each ([all requests](../../docs/mcp-evidence.md)).

| Question | Answer | Seconds | Receipt |
|---|---|---|---|
| Can I trust this cold room sensor, stuck at 4.0°C for 9 hours? | No, it looks frozen | 3.2 | [0xb4bb…c4fa](https://devnode.telegraphprotocol.com/engine/v1/signal/0xb4bbee4669327bb0d06bf6cad04aa53c1952eaa42542672b1ba38858ffd0c4fa) |
| Is NOAA buoy 44013 still reporting? | Yes, its last message was 23 minutes old | 2.2 | [0x9619…77ce](https://devnode.telegraphprotocol.com/engine/v1/signal/0x9619c11bbe8f42ec50ef51240ac1c93530f2aadabaac78d69640677d19a677ce) |

## What it will not do

A sudden jump on a danger detector is never talked down: it says to treat it as a real alarm until someone checks. It cannot read a private device. In both of our live checks the USGS river gauge service did not answer, and it said "Unknown" instead of guessing.

## Code

- Registration file: [miner-sensor-check.yaml](../../miner-sensor-check.yaml)
- Code: [lib/sensor.js](../../lib/sensor.js), [lib/sensor-words.js](../../lib/sensor-words.js)
- Tests: [sensor](../../test/sensor.test.js). Run them all with `npm test`.

[All miners](../../README.md) · [Judges' guide](../../JUDGES.md)
