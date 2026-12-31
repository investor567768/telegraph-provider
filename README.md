# Telegraph Provider

Specialist intelligence, served through Telegraph. Sixteen miners that any app or AI agent can request through Telegraph. They read public data, show where each answer came from, and say "unknown" instead of guessing.

**[Open the app](https://telegraph-provider.vercel.app)** · **[All the miners](https://telegraph-provider.vercel.app/#miners)** · **[Last One Out token checker](https://telegraph-provider.vercel.app/check)** · **[Judges' guide](JUDGES.md)** · **[Telegraph requests with receipts](docs/mcp-evidence.md)**

Entry for Telegraph Hackathon Season II, Part 2 (17 December 2026 to 1 January 2027), Miners / Providers track. Built by Chrysolite, Lagos. Telegraph testnet.

## Try it in one minute

No key, wallet or sign-in. [Ask a question in the app](https://telegraph-provider.vercel.app), or open [any miner](https://telegraph-provider.vercel.app/#miners) with an example ready. Answers there are free previews, straight from the miner. Answers requested through Telegraph are paid for and come with a [receipt](docs/mcp-evidence.md).

1. **[Check a token before you buy it](https://telegraph-provider.vercel.app/check?token=7T8KfqBrBrW7ZvgkhgzqvfogmBahRZ8bdsRqYS8Lpump).** This is the one the builder lost money on.
2. **[Ask about an expired website certificate](https://telegraph-provider.vercel.app/api/site-certificate?host=expired.badssl.com).** It says what is wrong and since when.
3. **[See an Australian power price spike](https://telegraph-provider.vercel.app/#cascade)** and what it cost each industry in the state.

## The idea we are proudest of: Last One Out

> If you put $100 into a token and everyone else sells before you, how much do you get back?

The builder bought a launch, watched the developer sell, and could not get out. Most token checks score how a token is built. This one puts you at the back of the queue and answers in dollars, from the money really sitting in the pool.

| Most token checks | This one |
|---|---|
| Score who can mint or freeze the token | Says how many dollars reach you if you sell last |
| Count the token itself as "liquidity" | Counts only the SOL, ETH or dollars you could be paid with |
| Show trading volume | Shows how much of it is the same few wallets, with their transactions |
| Give a verdict | Says when it does not know, and never calls a token safe |

**Example.** On 27 December 2026 [RugCheck](https://api.rugcheck.xyz/v1/tokens/7T8KfqBrBrW7ZvgkhgzqvfogmBahRZ8bdsRqYS8Lpump/report) listed no risks for that token and showed about $2,403 of liquidity. About $42.50 of it was SOL.

Tools that find bundled launches, or simulate one sale, already exist. We searched on 27 December and did not find one that answers this question. [How it works and its limits](docs/part-2.md#last-one-out).

## Miners added in Part 2

Thirteen miners on 15 Intents. Twelve are live. Status on 31 December 2026. What each one will not answer is [listed here](docs/part-2.md#what-each-miner-will-not-answer).

| Miner (tap to try) | It answers | Status | Intent |
|---|---|---|---|
| [Exit Check](https://telegraph-provider.vercel.app/api/exit-check?question=What%20do%20I%20get%20back%20if%20I%20sell%2050%20ETH%20into%20the%20WETH/USDC%20pool%20on%20Base?) | If I sell this much, what do I really get back? Last One Out, made into a miner. The same miner also says what an address held at a past block, and [whether a payment number is valid](https://telegraph-provider.vercel.app/api/payment-number?question=Is%20routing%20number%20021000021%20valid) | Failed its first test on 30 December: payment numbers passed, two other topics did not and were taken out. Sent again<br>#7861 | `LIQUIDITY_DEPTH_VERIFY_GENERAL`, `ONCHAIN_METRIC_VERIFY_GENERAL`, `PAYMENT_METHOD_VERIFY_GENERAL` |
| [Wash trading check](https://telegraph-provider.vercel.app/api/wash-trading?token=BRETT&chain=base) | Is this token's volume real, or a few wallets trading with themselves? Also judges trades you describe | **Live**<br>#7380 | `WASH_TRADING_DETECTION_GENERAL` |
| [Australian grid price](https://telegraph-provider.vercel.app/api/aemo-price?node_or_zone=VIC1) | What did power cost in this region, in this 5 minutes? | **Live**, not graded yet<br>#6895 | `GRID_POWER_PRICE_GENERAL` |
| [Storm and fire risk](https://telegraph-provider.vercel.app/api/storm-alert?location=Gilgandra%20NSW) | How bad is the storm risk here, and are there fires near? | **Live**<br>#7066 | `STORM_ALERT_GENERAL` |
| [SEC filings](https://telegraph-provider.vercel.app/api/sec-brief?entity=Tesla&period=latest%2010-Q) | Has this company filed, when, and what did it say? Reads the filing itself, so it can find a hack that was not reported under the official cyber item | **Live**<br>#7119 | `REGULATORY_FILING_MONITOR_GENERAL` |
| [Website certificate](https://telegraph-provider.vercel.app/api/site-certificate?host=expired.badssl.com) | Is this site's certificate valid now, and if not, why? Checks up to three of the site's servers, so one bad server is caught | **Live**<br>#7350 | `SSL_VERIFICATION_CERT` |
| [DNS record](https://telegraph-provider.vercel.app/api/dns-record?name=gmail.com&record_type=MX) | Does this domain have this record? | **Live**<br>#7351 | `DNS_RECORD_LOOKUP_GENERAL` |
| [Email security](https://telegraph-provider.vercel.app/api/email-security?domain=google.com&record_type=DMARC) | What do a domain's records tell a mail server to do with forged mail? | **Live**<br>#7379 | `EMAIL_SECURITY_GENERAL` |
| [Crypto price](https://telegraph-provider.vercel.app/api/crypto-price?symbol=BTC) | What is this coin worth in US dollars? | **Live**<br>#7360 | `CRYPTO_PRICE_USD` |
| [Network fee](https://telegraph-provider.vercel.app/api/gas-price?chain=celo) | What does a transaction cost now? | **Live**<br>#7368 | `GAS_PRICE_GENERAL` |
| [Transaction lookup](https://telegraph-provider.vercel.app/api/transaction?tx_hash=0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060) | What happened to this transaction? Also checks claims about it, and works out a receipt you describe | **Live** since 30 December, after several failed tests<br>#7370 | `ONCHAIN_TX_LOOKUP_GENERAL` |
| [Wallet balance](https://telegraph-provider.vercel.app/api/wallet-balance?address=0x000000000000000000000000000000000000dEaD&chain=celo) | How much does this wallet hold? | **Live**<br>#7371 | `WALLET_BALANCE_CHECK_GENERAL` |
| [Token supply](https://telegraph-provider.vercel.app/api/token-supply?token=USDC%20on%20Celo) | How many of this token exist, and how many are burned? | **Live**<br>#7378 | `TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL` |

Five more free tools are not registered miners: [where to swap](https://telegraph-provider.vercel.app/api/swap-route?question=Best%20route%20to%20swap%20250000%20USDC%20into%20WETH%20on%20Base), [how many wallets hold a token](https://telegraph-provider.vercel.app/api/token-holders?question=How%20many%20addresses%20hold%20USDC%20on%20Base), **Last One Out**, the **price shock** (what a power spike cost each industry) and **supply events** (did the power really go out?).

**All fifteen live miners asked through Telegraph's MCP server** on 31 December, from LangChain, a platform on Telegraph's Integrations page. Every one answered, with a [receipt for each](docs/mcp-evidence.md). Twelve are from Part 2 and three from Part 1.

**Top of its category:** from 24 to 30 December, the Australian grid price miner (#6895) was the top earner in Energy & Infrastructure on Anjoman ([picture](docs/earnings.md#top-of-its-category-for-a-week)). Anjoman's figure is an estimate that includes test traffic.

**Used by another builder:** Anthony's [Cascade Desk](https://countersign.ink/cascade.html), part of Countersign, pays for the grid price and storm miners through Telegraph. Receipts: [grid price](https://devnode.telegraphprotocol.com/engine/v1/signal/0x9d776c11966914e447999f018b1c07aa8eba922474ea38540d3e82a39aa30c23), [storm](https://devnode.telegraphprotocol.com/engine/v1/signal/0x07dcc960801a96002fe9265688a33331d3b932e8805317e3aec34e8ec0d6237e).

## How the answers are made

- **The answer comes first,** in one plain sentence, then the details as fields.
- **More than one source where possible.** Blockchain and DNS answers are asked of separate servers, and the reply says whether they agree.
- **No paid data and no language model.** Code reads each figure from a public source and names it.
- **"Unknown" is a real answer.** When a source is down or the question cannot be settled, the reply says so.

## Run it yourself

```bash
git clone https://github.com/investor567768/telegraph-provider
cd telegraph-provider
npm test
```

426 tests, no internet or key needed. Needs Node 18 or later.

## Where everything is

| Page | What is in it |
|---|---|
| [JUDGES.md](JUDGES.md) | A five-minute path, and each judging criterion with its proof |
| [docs/part-2.md](docs/part-2.md) | Last One Out in detail, what failed and was fixed, work with other builders, limits |
| [docs/earnings.md](docs/earnings.md) | What six miners have earned on Telegraph testnet, with the screenshot |
| [docs/mcp-evidence.md](docs/mcp-evidence.md) | Requests made through Telegraph's MCP server, with receipts |
| [docs/sources.md](docs/sources.md) | Every data source, its terms and the credits it asks for |
| [docs/mission-12](docs/mission-12/README.md) | The run-or-pause tool for a Bitcoin mining site |
| [docs/cascade-grid.md](docs/cascade-grid.md) | The Australian grid and fire tools: inputs, outputs, sources and licences |
| [docs/part-1.md](docs/part-1.md) | The three Part 1 miners (#6129, #6224, #6354). Not submitted again |

The code is in [api/](api) and [lib/](lib), the app is in [app/](app), the tests are in [test/](test), and each miner's registration file is `miner-*.yaml`.
