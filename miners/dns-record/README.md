# DNS Record

Says whether a domain has a given record, and what it is. Two separate name servers, Google and Cloudflare, are asked and compared.

**[Try it](https://telegraph-provider.vercel.app/#miner/dns-record)**, no key or sign-in. Telegraph miner **#7351**, new in Part 2. Everything here is on Telegraph's testnet.

| | |
|---|---|
| Intent | `DNS_RECORD_LOOKUP_GENERAL` |
| Telegraph's entry test, answers that passed | Passed (the public record shows no count) ([its public record](https://devnode.telegraphprotocol.com/api/miners/7351)) |
| Price | $0.01 for each answer, in test USDC |
| Reads | Google DNS, Cloudflare DNS ([terms](../../docs/sources.md)) |
| Cost to serve | No paid data source and no language model |
| Version and licence | 1.0.0, [MIT](../../LICENSE) |
| Uptime | [Asked every 30 minutes, failures included](https://github.com/investor567768/telegraph-provider/tree/uptime#readme) |
| Missions | Business & Commerce, Consumer Platform (our own view) |

## Ask it

- Mail servers of gmail.com: [free preview](https://telegraph-provider.vercel.app/api/dns-record?record_type=MX&name=gmail.com)

Through Telegraph, call `telegraph_ask_miner` on its MCP server with miner `7351`.

## A paid request, with its receipt

"Where does Microsoft's mail go?"

To Microsoft's own Outlook service. It took 1.9 seconds on 31 December 2026 ([receipt](https://devnode.telegraphprotocol.com/engine/v1/signal/0xc96aa680832283d0a8f46172b07b5153526a592dc214b6f78f26ca866e1add2e), [all requests](../../docs/mcp-evidence.md)).

## What it will not do

Broken name servers are never reported as a missing record. It gives three separate answers: no such domain, no such record, broken servers.

## Code

- Registration file: [miner-dns-record.yaml](../../miner-dns-record.yaml)
- Code: [lib/web-facts.js](../../lib/web-facts.js)
- Tests: [web-facts](../../test/web-facts.test.js), [zero-rounds](../../test/zero-rounds.test.js). Run them all with `npm test`.

[All miners](../../README.md) · [Judges' guide](../../JUDGES.md)
