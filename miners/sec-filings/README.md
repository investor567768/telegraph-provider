# SEC Filings

Says what a US-listed company has filed and what it said, one line for each filing, read from the regulator's own database (SEC EDGAR).

**[Try it](https://telegraph-provider.vercel.app/#miner/sec-brief)**, no key or sign-in. Telegraph miner **#7119**, new in Part 2. Everything here is on Telegraph's testnet.

| | |
|---|---|
| Intent | `REGULATORY_FILING_MONITOR_GENERAL` |
| Telegraph's entry test, answers that passed | 3 of 3 ([its public record](https://devnode.telegraphprotocol.com/api/miners/7119)) |
| Price | $0.01 for each answer, in test USDC |
| Reads | SEC EDGAR ([terms](../../docs/sources.md)) |
| Cost to serve | No paid data source and no language model |
| Version and licence | 1.0.0, [MIT](../../LICENSE) |
| Uptime | [Asked every 30 minutes, failures included](https://github.com/investor567768/telegraph-provider/tree/uptime#readme) |
| Missions | Legal, Asset Management, Business & Commerce (listed in the organisers' catalogue) |

## Ask it

- Tesla, latest quarter: [free preview](https://telegraph-provider.vercel.app/api/sec-brief?period=latest+10-Q&entity=Tesla)

Through Telegraph, call `telegraph_ask_miner` on its MCP server with miner `7119`.

## How good is it?

The Part 1 version (#6353) failed: none of its 4 graded answers passed. This one is a rebuild, live since 25 December.

## A paid request, with its receipt

"What did Microsoft last file with the SEC?"

A 10-Q on 28 October 2026, with revenue of $92.28 billion. It took 2.9 seconds on 31 December 2026 ([receipt](https://devnode.telegraphprotocol.com/engine/v1/signal/0xcc3d72dbedb2668be7007027fcc87b0d1fbbf48c002554bd52e837c369cc2e5f), [all requests](../../docs/mcp-evidence.md)).

## Use by others

8 paid requests from 2 wallets that are not ours: 5 on 30 December, and 3 on 24 and 29 December. [Every wallet](../../docs/usage.md).

## What it will not do

A company that is not on the SEC's list gets a reason, not a guess. A period with no filing is answered as zero.

## Code

- Registration file: [miner-sec-filings.yaml](../../miner-sec-filings.yaml)
- Code: [api/sec-filings.js](../../api/sec-filings.js)
- Tests: [sec-filings](../../test/sec-filings.test.js), [zero-rounds](../../test/zero-rounds.test.js). Run them all with `npm test`.

[All miners](../../README.md) · [Judges' guide](../../JUDGES.md)
