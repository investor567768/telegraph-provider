# Website Certificate Check

Says whether a website's certificate is valid and trusted right now, and why not when it is not. It reads the certificate from the site's own handshake, on up to three of its servers, and checks it against Mozilla's list of trusted authorities.

**[Try it](https://telegraph-provider.vercel.app/#miner/site-certificate)**, no key or sign-in. Telegraph miner **#7350**, new in Part 2. Everything here is on Telegraph's testnet.

| | |
|---|---|
| Intent | `SSL_VERIFICATION_CERT` |
| Telegraph's entry test, answers that passed | 1 of 1 ([its public record](https://devnode.telegraphprotocol.com/api/miners/7350)) |
| Price | $0.01 for each answer, in test USDC |
| Reads | The website itself, Mozilla's trusted list ([terms](../../docs/sources.md)) |
| Cost to serve | No paid data source and no language model |
| Version and licence | 1.0.0, [MIT](../../LICENSE) |
| Uptime | [Asked every 30 minutes, failures included](https://github.com/investor567768/telegraph-provider/tree/uptime#readme) |
| Missions | Consumer Platform, Business & Commerce, Consumer Automation (our own view) |

## Ask it

- An expired one: [free preview](https://telegraph-provider.vercel.app/api/site-certificate?host=expired.badssl.com)

Through Telegraph, call `telegraph_ask_miner` on its MCP server with miner `7350`.

## How good is it?

7-day average score 1.000 on Anjoman on 31 December (Diamond badge): https://github.com/investor567768/telegraph-provider/blob/main/docs/earnings.md#a-perfect-7-day-average

## A paid request, with its receipt

"Is the certificate of microsoft.com valid?"

Yes, until 17 March 2027. It took 1.9 seconds on 31 December 2026 ([receipt](https://devnode.telegraphprotocol.com/engine/v1/signal/0x1b2c0939ae85f8365edc91bf2e4c8f28515c080ad3cd02baefdbfed6208c8f05), [all requests](../../docs/mcp-evidence.md)).

## What it will not do

[This one](https://telegraph-provider.vercel.app/api/site-certificate?host=expired.badssl.com) returns "not valid", with the expiry as the reason. A site that does not answer returns "unknown", never a guess.

## Code

- Registration file: [miner-site-certificate.yaml](../../miner-site-certificate.yaml)
- Code: [api/web-facts.js](../../api/web-facts.js), [lib/web-facts.js](../../lib/web-facts.js)
- Tests: [web-facts](../../test/web-facts.test.js). Run them all with `npm test`.

[All miners](../../README.md) · [Judges' guide](../../JUDGES.md)
