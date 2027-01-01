# Judges' guide: Part 2 in five minutes

Everything counted here was made or rebuilt in Part 2 (17 December 2026 to 1 January 2027). Part 1 work is on [its own page](docs/part-1.md) and is not submitted again.

**Short on time?** [Watch the 2-minute demo on YouTube](https://youtu.be/Vrdo2q0vnSo), or [on X](https://x.com/kingChrys494/status/2138697894240702635).

## The five minutes

**Minute 1: use it.** Open [Last One Out](https://telegraph-provider.vercel.app/check?token=7T8KfqBrBrW7ZvgkhgzqvfogmBahRZ8bdsRqYS8Lpump). No sign-in. A wallet may say $50, but a seller is paid from the token's pool, so the real figure can be much lower. This is the token the builder lost money on: almost everyone has left, and only about $43 of real money remained in its pool on 31 December. Paste any other new token to compare.

**Minute 2: try your own question.** [Type it into the app](https://telegraph-provider.vercel.app), or pick [any miner](https://telegraph-provider.vercel.app/#miners). These are free previews; the paid ones are in minute 4. Or change the address in any of these:

- [Is this certificate valid?](https://telegraph-provider.vercel.app/api/site-certificate?host=github.com)
- [What does Bitcoin cost?](https://telegraph-provider.vercel.app/api/crypto-price?symbol=BTC)
- [Is this token's volume real?](https://telegraph-provider.vercel.app/api/wash-trading?token=BRETT&chain=base)

**Minute 3: break it.** It should refuse, not guess ([what each miner will not answer](docs/part-2.md#what-each-miner-will-not-answer)):

- [A coin that does not exist](https://telegraph-provider.vercel.app/api/crypto-price?symbol=NOTACOIN123)
- [A network we do not read](https://telegraph-provider.vercel.app/api/gas-price?chain=Tron)
- [A cut-off transaction number](https://telegraph-provider.vercel.app/api/transaction?tx_hash=0x1234)

**Minute 4: see it paid through Telegraph.** Open a receipt: [New York power price, 25 December](https://devnode.telegraphprotocol.com/engine/v1/signal/0x5fbc223e8b0aafa66b98e2dfbe209516d355626e33d440148acbd686419fc851), bought for the run-or-pause tool from our Part 1 miner. [All receipts](docs/mcp-evidence.md).

**Minute 5: run the tests.** `npm test` runs 450 of them with no key and no internet.

## How Part 2 is judged

Our summary of the [official rules](https://anjoman.ai/dashboard/hackathon/season-2/part-2/rules), read again on 31 December 2026.

- **Quality is the way in.** An entry needs 70 out of 100, and each counted miner needs 24 of the 35 quality points.
- **Then the count decides.** The more distinct, working miners pass, the higher the entry ranks. Copies and thin wrappers do not add to the count.
- **Ties** go to breadth and fit with the missions, then measured quality, then verified repeat use and reliability.
- **Telegraph's MCP server must be used** for a real task, with the request, the result and the record of payment.

## Each criterion, and the proof

| Criterion | Points | Proof | What we do not claim |
|---|---|---|---|
| **Independently tested intelligence quality** | 35 | All fifteen Part 2 miners are live. **The website certificate miner (#7350) has a 7-day average score of 1.000**, Anjoman's Diamond badge ([picture](docs/earnings.md#a-perfect-7-day-average)). Telegraph's entry test, by its own counts: token supply 5 of 5, SEC filings 3 of 3, email security 3 of 3, crypto price 2 of 2, temperature 2 of 2, sensor check 3 of 4, wash trading 4 of 5, Exit Check 4 of 5 on what a sale returns ([all counts](README.md#the-15-miners-added-in-part-2)). [Checks against other people's figures](#checked-against-other-peoples-figures) are below | No quality score out of 35. The Australian price miner (#6895) went live because its test timed out, so its answers have not been graded. The lowest passes were 3 of 5: storm, wallet balance, transaction lookup and Exit Check's payment numbers. Four miners failed their first test on 28 December and were rebuilt. Wallet balance (#7371), token supply (#7378) and wash trading (#7380) then passed the same day. Transaction lookup (#7370) kept failing. On 30 December we found that it answered "Yes" to a claim with a wrong fee, fixed that, and it passed the same day |
| **Reliability, uptime and capacity** | 20 | Blockchain and DNS questions go to two or three separate servers at once, so one failing does not stop the answer. The wash trading check has a second way to read trades. Failures come back with a reason. The certificate miner had gone 3.9 days without a failed or zero-score round on 31 December. GitHub's servers ask every live miner a question every 30 minutes, and [every result is published](https://github.com/investor567768/telegraph-provider/tree/uptime#readme), failures included | The uptime record is about a day long, and it goes straight to the miners, not through Telegraph. All miners share one website host |
| **Useful capability coverage and consumer outcomes enabled** | 15 | Fifteen miners on 17 Intents. Several of those Intents are core to one or more missions ([map](#missions)). Two finished uses: Last One Out for token buyers, and [run or pause](docs/mission-12/README.md) for a Bitcoin mining site | A mission listing an Intent does not mean its users have used our miner |
| **Verified meaningful consumption through Telegraph** | 10 | The Australian price miner (#6895) was the top earner in Energy & Infrastructure from 24 to 30 December, and the storm miner (#7066) in Climate & Weather from 26 December to 1 January ([pictures](docs/earnings.md#top-of-its-category-for-a-week-twice); Anjoman's estimates, test traffic included). **96 paid requests came from 7 wallets that are not ours** in the 15 days to 31 December, 89 of them to Part 2 miners. One wallet came back on four days in a row ([every wallet, with receipts](docs/usage.md)). Our own requests on three dates, 25 and 31 December and 1 January, with [receipts](docs/mcp-evidence.md). We know two of the wallets. **Anthony** called the Australian price miner ([0x9d77…0c23](https://devnode.telegraphprotocol.com/engine/v1/signal/0x9d776c11966914e447999f018b1c07aa8eba922474ea38540d3e82a39aa30c23)) and the storm miner ([0x07dc…237e](https://devnode.telegraphprotocol.com/engine/v1/signal/0x07dcc960801a96002fe9265688a33331d3b932e8805317e3aec34e8ec0d6237e)) for his Cascade Desk on 27 December. **NFT KING** called the storm miner on 25 December ([0xc0cd…346f](https://devnode.telegraphprotocol.com/engine/v1/signal/0xc0cd30b9a295157a1f8c68790ce956025621c6108a76e1a583f7e83196fa346f)) | NFT KING's call was a swap: we called his miner too. We have not called Anthony's miners. Both builders chose our miner by name, so no ranked routing is claimed. No use by Anthony on a second day is claimed yet. We do not know who the other five wallets belong to |
| **Cost, latency and serving economics** | 10 | $0.01 for each answer. No paid data source and no language model, so an answer costs almost nothing to serve. Telegraph's own record of single requests: Australian price 2.5 seconds, storm 7.4 seconds (Anthony's calls, 27 December), and 0.6 seconds for two of our Part 1 miners | All fifteen Part 2 miners were timed on 31 December or 1 January, through Telegraph from LangChain: 1.9 to 7.6 seconds. One request each is not an average |
| **Integration and documentation** | 10 | Every miner has a registration file, a link to try it, and a plain answer first. Most replies also carry the source, the time and how sure it is as separate fields. Transaction lookup answers in plain text only. [Sources and their terms](docs/sources.md). Our code is under the [MIT licence](LICENSE) | |

**Telegraph MCP (required).** We used Telegraph's own MCP server for five real tasks: whether a Bitcoin mining site should run, what an attack on Woolworths affected, whether to trade a token, whether to trust a supplier, and what is happening to power in Sydney. All eighteen miners answered through LangChain, one of the platforms on Telegraph's Integrations page, in 2 to 8 seconds each: fifteen on 31 December, and the three newest on 1 January. [Requests, answers and receipts](docs/mcp-evidence.md), and [a notebook to repeat them](mcp/ask-with-langchain.ipynb).

**Feedback on Telegraph's tools.** We reported a [fault in the MCP server](https://github.com/telegraphprotocol/telegraph-mcp/issues/42), with its cause and a suggested fix: when the miner list fails to load, a live miner looks as if it does not exist.

**Evaluation work on the same Intent.** In Part 1 we gave Telegraph two truth sources for liquidity depth, the Intent that Exit Check answers. They were added before the miner existed. We have added no evaluation material for any of our miners in Part 2.

**Public updates.** Posts in Telegraph's Discord showcase on [30 December](https://discord.com/channels/1438396125609463881/1573045614634209341/1587918184265158726) and [1 January](https://discord.com/channels/1438396125609463881/1573045614634209341/1588494394875715627), and the [demo on X](https://x.com/kingChrys494/status/2138697894240702635).

## Checked against other people's figures

| Miner | Compared with | Result |
|---|---|---|
| Token supply | ace's miner, USDC on Base, 27 December | The same number: 4,205,782,797.873339 |
| Transaction lookup | Four answers published by ace | All four match: sender, receiver, block and amount |
| Storm and fire | Rita compared one fire with the Rural Fire Service's own feed, 23 December | "917 ha, under control, it matches." |
| Australian grid price | Rita tested Victoria in her app, 23 December | "36 of 36 prices found" |
| Supply events | Go Hard Sensei ran five regions, week by week, 30 October to 23 December | Two real losses found. He reported two faults, both fixed |
| Temperature now | Open-Meteo, twice on 1 January. It is not one of the miner's sources | Nine cities at night: 0.6°C apart on average, 1.4°C at most. Twelve cities in the morning: 1.4°C on average, 4.4°C at most. The 4.4°C was New York, where the miner said that its own two sources disagreed |

The first two and the last were run by us.

## Used in other builders' apps

- **Telegraph Cascade**, the [community app](https://telegraph-cascade-community.vercel.app/) led by ace, uses the Australian price (#6895) and the storm miner (#7066). [Our merged changes](https://github.com/ace-coderr/telegraph-cascade/commits/main/?author=investor567768) are in its history.
- **Rita's** Cascade app shows our [grid card](https://github.com/Ritapossible/AdversarialEval/pull/4) and [storm card](https://github.com/Ritapossible/AdversarialEval/pull/7). She merged both.
- **Anthony's** [Cascade Desk](https://countersign.ink/cascade.html) calls two of our miners through Telegraph and pays for each answer: the [Australian price](https://devnode.telegraphprotocol.com/engine/v1/signal/0x9d776c11966914e447999f018b1c07aa8eba922474ea38540d3e82a39aa30c23) and the [storm risk](https://devnode.telegraphprotocol.com/engine/v1/signal/0x07dcc960801a96002fe9265688a33331d3b932e8805317e3aec34e8ec0d6237e). It also reads our price shock tool, live and in replay. On 27 December he called that tool "rock solid".

Rita's cards and Anthony's price shock panel read our site directly, so they do not count as use through Telegraph.

## Missions

From the organisers' [Intent catalogue](https://github.com/telegraphprotocol/bounties/blob/main/catalog/intents.json), read on 27 December.

| Intent | Core to these missions |
|---|---|
| Sensor telemetry | Resources & Agriculture, Autonomous Systems, Mining & Power, Science & Engineering |
| Grid power price | Resources & Agriculture, Autonomous Systems, Mining & Power, Science & Engineering |
| SEC filings | Legal, Asset Management, Business & Commerce |
| Wash trading | Exchange, Asset Management, Web3 Native & DeFi |
| Liquidity depth (Exit Check) | Exchange, Stablecoin, Institutional Markets, Asset Management, Web3 Native & DeFi |
| Token supply | Exchange |

That catalogue names no core mission for the other eight. Anjoman's own Intent page, read on 31 December, also lists on-chain metrics (Exit Check) in four missions, crypto price in three and network fee in one.

## What to know before scoring

- **Part 1 work is not counted.** #6129, #6224 and #6354 are Part 1. The SEC miner began there and never went live; its reply was rebuilt in Part 2.
- **Network:** Telegraph testnet, paid in test USDC.
- **Limits** are listed for each tool in [docs/part-2.md](docs/part-2.md#limits).
