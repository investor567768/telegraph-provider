# Email Security

Says whether someone can fake email from a domain: what its SPF and DMARC records tell a mail server to do with forged mail.

**[Try it](https://telegraph-provider.vercel.app/#miner/email-security)**, no key or sign-in. Telegraph miner **#7379**, new in Part 2. Everything here is on Telegraph's testnet.

| | |
|---|---|
| Intent | `EMAIL_SECURITY_GENERAL` |
| Telegraph's entry test, answers that passed | 3 of 3 ([its public record](https://devnode.telegraphprotocol.com/api/miners/7379)) |
| Price | $0.01 for each answer, in test USDC |
| Reads | Google DNS, Cloudflare DNS ([terms](../../docs/sources.md)) |
| Cost to serve | No paid data source and no language model |
| Version and licence | 1.0.0, [MIT](../../LICENSE) |
| Uptime | [Asked every 30 minutes, failures included](https://github.com/investor567768/telegraph-provider/tree/uptime#readme) |
| Missions | Consumer Platform, Business & Commerce, Consumer Automation (our own view) |

## Ask it

- google.com: [free preview](https://telegraph-provider.vercel.app/api/email-security?record_type=DMARC&domain=google.com)

Through Telegraph, call `telegraph_ask_miner` on its MCP server with miner `7379`.

## A paid request, with its receipt

"Can someone fake Microsoft's email?"

Its records tell mail servers to reject forged mail. It took 2.0 seconds on 31 December 2026 ([receipt](https://devnode.telegraphprotocol.com/engine/v1/signal/0x043bc787e149887fd8a105e9c0780b6aa37bb65b900ac0f12cd1dcdc2fb5ac44), [all requests](../../docs/mcp-evidence.md)).

## What it will not do

It cannot say whether one particular email is genuine, and says so.

## Code

- Registration file: [miner-email-security.yaml](../../miner-email-security.yaml)
- Code: [lib/web-facts.js](../../lib/web-facts.js)
- Tests: [web-facts](../../test/web-facts.test.js), [zero-rounds](../../test/zero-rounds.test.js). Run them all with `npm test`.

[All miners](../../README.md) · [Judges' guide](../../JUDGES.md)
