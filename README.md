# Telegraph Provider

**Specialist intelligence, served through Telegraph.** Ask a plain question and get an answer from public data, with its source. If a miner does not know, it says so instead of guessing.

**[Open the app](https://telegraph-provider.vercel.app)** · **[Watch the 2-minute demo](https://youtu.be/Vrdo2q0vnSo)** ([also on X](https://x.com/kingChrys494/status/2138697894240702635)) · **[Demo of the three newest miners](https://youtu.be/zkrIVuY45Wk)** · **[Judges' guide](JUDGES.md)** · **[Paid requests, with receipts](docs/mcp-evidence.md)**

**Updates in Telegraph's Discord:** [1 January, 18 miners live](https://discord.com/channels/1438396125609463881/1573045614634209341/1588494394875715627) · [30 December, 15 miners live](https://discord.com/channels/1438396125609463881/1573045614634209341/1587918184265158726)

Telegraph Hackathon Season II, Miners / Providers track. Built by Chrysolite.

- **Part 2 entry:** [15 new miners](#the-15-miners-added-in-part-2), 17 December 2026 to 1 January 2027.
- **Part 1 entry:** [3 miners](docs/part-1.md), November to December 2026.

## At a glance

- **18 miners.** 15 are new in Part 2, and 3 are from Part 1.
- **All 18 are live on Telegraph.** The newest two, Temperature now and Sensor check, went live on 1 January 2027.
- **One has a perfect score so far.** The website certificate miner's 7-day average is **1.000**, Anjoman's Diamond badge ([picture](docs/earnings.md#a-perfect-7-day-average)).
- **All 18 have been paid through Telegraph's MCP server,** with a [receipt for each](docs/mcp-evidence.md) (31 December 2026 and 1 January 2027).
- **96 paid requests from 7 wallets that are not ours,** in the 15 days to 31 December. One wallet asked the power and storm miners on four days in a row ([every wallet, with receipts](docs/usage.md)).
- **First of 33 on its topic.** The Australian power price has the best average in Telegraph's last 12 scoring rounds, read on 31 December. The average is 0.35: this Intent is hard for everyone.
- **Another builder has paid for two of them.** On 27 December, Anthony's [Cascade Desk](https://countersign.ink/cascade.html) requested the [power price](https://devnode.telegraphprotocol.com/engine/v1/signal/0x9d776c11966914e447999f018b1c07aa8eba922474ea38540d3e82a39aa30c23) and the [storm risk](https://devnode.telegraphprotocol.com/engine/v1/signal/0x07dcc960801a96002fe9265688a33331d3b932e8805317e3aec34e8ec0d6237e) through Telegraph.
- **Two of them have led their category for a week.** The Australian power price miner was the top earner in Energy & Infrastructure from 24 to 30 December, and the storm and fire miner in Climate & Weather from 26 December to 1 January ([pictures](docs/earnings.md#top-of-its-category-for-a-week-twice)). These are Anjoman's estimates and include test traffic.
- **Our miners work inside Telegraph Cascade,** and we helped build its community app ([what we did](#our-miners-in-telegraph-cascade)).

Everything runs on Telegraph's testnet, paid in test USDC.

## How to use it

**To try it:** [open the app](https://telegraph-provider.vercel.app). No key, wallet or sign-in. These answers are free previews, straight from the miner.

**For something that changes all day:** [Australia, right now](https://telegraph-provider.vercel.app/#now) shows the live power price and storm risk in five cities, and the two Telegraph requests behind it.

**To request it from an app or AI agent:** connect [Telegraph's MCP server](https://anjoman.ai/dashboard/integrations) and call `telegraph_ask_miner` with the miner's number. Telegraph passes on the request, takes the payment and gives a receipt. In the app, **Request it through Telegraph** shows the exact call for every live miner.

## The 15 miners added in Part 2

Tap a name to see it answer. Each miner also has [its own page](miners) with its test result, receipt, limits and code. [What each one will not answer](docs/part-2.md#what-each-miner-will-not-answer).

**Tokens and wallets**

- **[Wash trading check](https://telegraph-provider.vercel.app/#miner/wash-trading)** (#7380): is this token's volume real, or a few wallets trading with themselves?
- **[Crypto price](https://telegraph-provider.vercel.app/#miner/crypto-price)** (#7360): what is this coin worth?
- **[Token supply](https://telegraph-provider.vercel.app/#miner/token-supply)** (#7378): how many exist, and how many are burned?
- **[Wallet balance](https://telegraph-provider.vercel.app/#miner/wallet-balance)** (#7371): how much does this wallet hold?
- **[Transaction lookup](https://telegraph-provider.vercel.app/#miner/transaction)** (#7370): did it go through, and is this claim about it true?
- **[Network fee](https://telegraph-provider.vercel.app/#miner/gas-price)** (#7368): what does a transaction cost now?
- **[Exit Check](https://telegraph-provider.vercel.app/#miner/exit-check)** (#7861): if I sell this much, what do I really get back? It also checks [past balances](https://telegraph-provider.vercel.app/#miner/balance-at-block) and [payment numbers](https://telegraph-provider.vercel.app/#miner/payment-number).

**Websites, email and companies**

- **[Website certificate](https://telegraph-provider.vercel.app/#miner/site-certificate)** (#7350): is this site's certificate valid, and if not, why?
- **[Email security](https://telegraph-provider.vercel.app/#miner/email-security)** (#7379): can someone fake email from this domain?
- **[DNS record](https://telegraph-provider.vercel.app/#miner/dns-record)** (#7351): does this domain have this record?
- **[SEC filings](https://telegraph-provider.vercel.app/#miner/sec-brief)** (#7119): what has this company filed, and what did it say?

**Weather, power and sensors**

- **[Sensor check](https://telegraph-provider.vercel.app/#miner/sensor-check)** (#7938): can this reading be trusted, or is the sensor frozen, out of range or silent?
- **[Temperature now](https://telegraph-provider.vercel.app/#miner/temperature)** (#7937): how hot is it in this city? An airport thermometer checked against a second source.
- **[Storm and fire](https://telegraph-provider.vercel.app/#miner/storm-alert)** (#7066): is a storm, cyclone, flood or fire near this place?
- **[Australian grid price](https://telegraph-provider.vercel.app/#miner/power-price)** (#6895): what did power cost, in any five minutes? It went live because Telegraph's test timed out, so its answers are not graded yet.

<details>
<summary><b>Telegraph Intent and test result for each miner</b></summary>

Telegraph asks each new miner a few questions before letting it in. These are its own counts, read from its public record of each miner (tap a number) on 31 December 2026, and on 1 January 2027 for the newest two. They count only the answers it graded.

| Miner | Intent | Answers that passed |
|---|---|---|
| [#7380](https://devnode.telegraphprotocol.com/api/miners/7380) | `WASH_TRADING_DETECTION_GENERAL` | 4 of 5 |
| [#7360](https://devnode.telegraphprotocol.com/api/miners/7360) | `CRYPTO_PRICE_USD` | 2 of 2 |
| [#7378](https://devnode.telegraphprotocol.com/api/miners/7378) | `TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL` | 5 of 5 |
| [#7371](https://devnode.telegraphprotocol.com/api/miners/7371) | `WALLET_BALANCE_CHECK_GENERAL` | 3 of 5 |
| [#7370](https://devnode.telegraphprotocol.com/api/miners/7370) | `ONCHAIN_TX_LOOKUP_GENERAL` | 3 of 5 |
| [#7368](https://devnode.telegraphprotocol.com/api/miners/7368) | `GAS_PRICE_GENERAL` | Passed |
| [#7861](https://devnode.telegraphprotocol.com/api/miners/7861) | `LIQUIDITY_DEPTH_VERIFY_GENERAL`<br>`ONCHAIN_METRIC_VERIFY_GENERAL`<br>`PAYMENT_METHOD_VERIFY_GENERAL` | 4 of 5<br>3 of 4<br>3 of 5 |
| [#7350](https://devnode.telegraphprotocol.com/api/miners/7350) | `SSL_VERIFICATION_CERT` | 1 of 1 |
| [#7379](https://devnode.telegraphprotocol.com/api/miners/7379) | `EMAIL_SECURITY_GENERAL` | 3 of 3 |
| [#7351](https://devnode.telegraphprotocol.com/api/miners/7351) | `DNS_RECORD_LOOKUP_GENERAL` | Passed |
| [#7119](https://devnode.telegraphprotocol.com/api/miners/7119) | `REGULATORY_FILING_MONITOR_GENERAL` | 3 of 3 |
| [#7066](https://devnode.telegraphprotocol.com/api/miners/7066) | `STORM_ALERT_GENERAL` | 3 of 5 |
| [#7937](https://devnode.telegraphprotocol.com/api/miners/7937) | `WEATHER_CHECK_TEMPERATURE` | 2 of 2 |
| [#7938](https://devnode.telegraphprotocol.com/api/miners/7938) | `SENSOR_TELEMETRY_VERIFY_GENERAL` | 3 of 4 |
| [#6895](https://devnode.telegraphprotocol.com/api/miners/6895) | `GRID_POWER_PRICE_GENERAL` | Not graded: the test timed out |

</details>

## Our miners in Telegraph Cascade

[Telegraph Cascade](https://telegraph-cascade-community.vercel.app/) shows who else is affected when a company in Australia is hacked. It is a community app, led by ace ([code](https://github.com/ace-coderr/telegraph-cascade)).

**Two of our miners run in it:**

- **Australian grid price** (#6895) gives the live power price.
- **Storm and fire** (#7066) gives the storm and fire risk.

**What we helped build** ([our merged changes](https://github.com/ace-coderr/telegraph-cascade/commits/main/?author=investor567768)):

- the power grid route: what happens when the lights go out
- "what to do next" for your own situation
- clearer loss figures

## Last One Out: could you really cash out?

**Your token is down, and your wallet says $50. You may not even get that $50.**

When you sell, you are paid from the token's pool, and your own sale pushes the price down. How much you lose depends on how much real money is left in there:

| Your wallet says | Real money in the pool | You would get about |
|---|---|---|
| $50 | $10,000 | $49.75 |
| $50 | $500 | $45 |
| $50 | $50 | **$25** |

If others sell before you, you get even less. (Figures are for a simple pool, before fees.)

I learned this by losing money. I bought a new token, watched the developer sell, and could not get out. Most token checkers rate how a token is built. This one shows how many dollars you would get back if you sold last.

1. You paste a token and the amount you would put in.
2. It counts the real money in the token's pool: the SOL, ETH or dollars you could be paid with.
3. It works out what is left for you, in dollars, after every other holder has sold.

**The token I lost money on:** on 27 December 2026, [RugCheck](https://api.rugcheck.xyz/v1/tokens/7T8KfqBrBrW7ZvgkhgzqvfogmBahRZ8bdsRqYS8Lpump/report) listed no risks for it and showed about $2,403 of liquidity. Only about **$42.50** of that was real SOL. The rest was the token itself.

**[Check a token](https://telegraph-provider.vercel.app/check)** · [How it works and its limits](docs/part-2.md#last-one-out)

It never calls a token safe. It is a free tool, not one of the 18 miners, because no Telegraph Intent asks this question. Exit Check, one of the miners, answers a related one: what a sale of a given size returns.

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

450 tests, no internet or key needed. Needs Node 18 or later.

## Where everything is

| Page | What is in it |
|---|---|
| [JUDGES.md](JUDGES.md) | A five-minute path, and each judging criterion with its proof |
| [docs/part-2.md](docs/part-2.md) | Last One Out in detail, what failed and was fixed, work with other builders, limits |
| [docs/earnings.md](docs/earnings.md) | What six miners have earned on Telegraph testnet, with the screenshot |
| [docs/mcp-evidence.md](docs/mcp-evidence.md) | Requests made through Telegraph's MCP server, with receipts |
| [Are the miners up?](https://github.com/investor567768/telegraph-provider/tree/uptime#readme) | Every live miner asked a question every 30 minutes, every result kept, failures included |
| [docs/sources.md](docs/sources.md) | Every data source, its terms and the credits it asks for |
| [docs/mission-12](docs/mission-12/README.md) | The run-or-pause tool for a Bitcoin mining site |
| [docs/cascade-grid.md](docs/cascade-grid.md) | The Australian grid and fire tools: inputs, outputs, sources and licences |
| [docs/part-1.md](docs/part-1.md) | The three Part 1 miners (#6129, #6224, #6354). Not submitted again |

The code is in [api/](api) and [lib/](lib), the app is in [app/](app), the tests are in [test/](test), and each miner's registration file is `miner-*.yaml`.

## Licence

Our code is under the [MIT licence](LICENSE): anyone may use it, with credit. The data and typefaces it uses keep their own terms, listed in [docs/sources.md](docs/sources.md).
