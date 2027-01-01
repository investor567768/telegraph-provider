# Part 2 in detail

The short version is in the [README](../README.md). This page has the workings, what failed, and the limits.

## Last One Out

[Open the checker](https://telegraph-provider.vercel.app/check). It takes a token address and an amount, and gives three figures: what you get back if you sell first, after the ten biggest holders, and after everyone.

**How it is worked out**

1. Find the pool holding the most real money (SOL, ETH or dollars).
2. Read from the blockchain how much money and how many tokens are in it.
3. Work out how many tokens your money buys.
4. Put the other holders' tokens into the pool first, then yours. What comes out is your answer.

**When it gives no figure.** It is meant for new and small tokens. A token with $250,000 or more in its pool, with several pools, or listed on an exchange gets only the real money in the pool, because looking at one pool would mislead. The same goes for pool types that do not price the simple way. It works for Pump.fun launches, Pump.fun AMM, Raydium and Uniswap v2 style pools.

**Address:** `/api/token-exit?token=...&usd=100`. It is free and not a registered miner, because no Intent asks this question.

## Wash trading check

It reads up to the last 300 trades of the token's busiest pool and groups them by wallet. A wallet that buys and sells three or more times each, with at least 1% of the volume, is counted as a loop. On Ethereum-style networks it also asks the blockchain whether the top traders sent the token to each other. In a very large pool, loops are normally arbitrage bots, and the answer says so.

It also judges trades that the question describes, such as "Wallet A sells to B, and B sells it back to A". It follows who sold to whom, looks for a path that returns to its start, and weighs the signs for and against: linked wallets, matched sizes, no change in position, independent funding, market making. No language model is used. The answer names each sign and says that it came from the question, not from the chain. It reads English wording by fixed rules, so unusual phrasing can be missed.

## What failed, and what changed

| Miner | What happened | What changed |
|---|---|---|
| SEC filings | Registered in Part 1 as #6353. None of its 4 graded answers passed | Rebuilt: plain answer first, one line for each filing. Live since 25 December as #7119 |
| Storm and fire | Failed twice. The second time it answered all 5 questions, but the plain answer was at the end | The answer now comes first. Live since 24 December |
| Australian grid price | Failed on 23 and 24 December because it covered too few grids | Great Britain and 15 European zones added. Live since 26 December, after its test timed out, so it is not graded yet |
| Wash trading | One token's trades could not be read in our first live test | A second way to read them, straight from the blockchain |
| Wash trading | None of its 4 graded answers passed on 28 December. It could only look up a token, not judge trades given in the question | It now reads the whole question and does both. Passed the same day |
| Transaction, wallet balance, token supply | Rejected on 28 December: 0 of 4, 2 of 5 and 1 of 5 answers passed. They never saw the full question | They now read the whole question and answer it first. Balance and supply passed the same day. Transaction lookup failed again, 0 of 5: it now also checks claims, works out a receipt that the question describes, reads ten more networks, and replies to a question in plain text instead of JSON. We ran Telegraph's published grading model on 22 questions of our own: the same sentence passed 22 of 22 as plain text and 10 of 22 inside a JSON object. Over three lengths of reference answer, plain text passed 26 of 30 |
| Last One Out | Gave misleading figures for PEPE and Fartcoin, which sell in many places | Large tokens no longer get a figure |

## Wrong answers we found ourselves, and fixed

The table above is what Telegraph's tests caught. These are faults we caught by checking our own miners. Each one now has a test.

| Miner | What it did wrong | What it does now |
|---|---|---|
| Transaction lookup | Said "Yes" to a claim with the wrong fee, because it checked only the block and the amount | Checks the fee, gas used and gas price in the claim too |
| Transaction lookup | Left out the extra fee that Base and Optimism charge | Adds it and says so |
| Swap route (free tool) | Measured the cost of a swap against another pool's price: 0.54% where about 0.3% was right | Measures it against the price in the pool being used |
| Exit Check | Read "base fee" as the network called Base | Tells the two apart |
| Payment numbers | Could read the digits of an IBAN as a card number | Takes the IBAN out first |
| Wash trading | Read a different pool from one hour to the next when two had almost the same volume, so its answer changed | Reads the pool with the most money in it, and says how much of the volume that pool carries |
| Sensor check | In our own tests, said "Yes" to a river gauge that had jumped from 1.1 to 3.42 metres, because it judged only the older readings. Found before it was registered | Compares the new reading with the ones before it, and says to treat it as a real alarm until someone checks |
| Storm and fire | Could end with "disruption is unlikely" while a serious cyclone was near | Tells people to follow official instructions |

## What each miner will not answer

These are the limits of each miner. When it cannot answer, it says so and gives the reason instead of guessing.

| Miner | It will not | What you get instead |
|---|---|---|
| Exit Check (#7861) | Say whether a token blocks selling, or whether a bank account is open | What the pool would pay, and whether the number itself is valid |
| Wash trading (#7380) | Call a token safe, or accuse a person | A pattern, the wallets behind it, and how much of the trading it could read |
| Australian grid price (#6895) | Estimate a price for a grid it does not read | A reason |
| Storm and fire (#7066) | Say that something is damaged, or that power was cut. Say "no fires" outside New South Wales | "Not checked", which is different from "none" |
| SEC filings (#7119) | Cover companies outside the SEC's list | A reason. A period with no filing is answered as zero |
| Website certificate (#7350) | See a certificate that was cancelled early, or judge a site that does not respond | "Unknown", with what happened |
| DNS record (#7351) | Report broken name servers as a missing record | Three separate answers: no such domain, no such record, broken servers |
| Email security (#7379) | Say whether one particular email is genuine | What the domain's records tell a mail server to do |
| Crypto price (#7360) | Choose between two coins that may share a ticker | No price, and the reason |
| Network fee (#7368) | Guess the fee of a network it does not read | The list of networks it reads |
| Transaction lookup (#7370) | Accept a cut-off transaction number | What is wrong with it |
| Wallet balance (#7371) | Accept an address with a typing mistake | The reason |
| Temperature now (#7937) | Give a forecast or a past temperature | The temperature now, and how far apart its two sources are |
| Sensor check (#7938) | Read a private device, or say that a reading is true because its signature is right | What the figures show, and what is missing to be sure |
| Token supply (#7378) | Give a figure for a contract that does not carry the token's name | No figure, and the reason |

## Work with other builders

Anthony's [Cascade Desk](https://countersign.ink/cascade.html) reads the price shock endpoint live and shows it beside his port data ([his commit list, 23 Dec](https://github.com/ANThonyRix/countersign-miners/commits)). On his suggestion it now answers for the latest window by default and returns a ready-made graph, which his desk now reads directly. Since 27 December his desk also calls the price miner (#6895) and the storm miner (#7066) through Telegraph, paying for each answer. Rita asked for a grid card in her Cascade app: [pull request #4](https://github.com/Ritapossible/AdversarialEval/pull/4) to her project AdversarialEval, tested and merged by her on 23 Dec: "Tested Victoria live, 36 of 36 prices found". It is on [her Cascade page](https://adversarialeval.vercel.app/cascade). The storm card followed in [pull request #7](https://github.com/Ritapossible/AdversarialEval/pull/7), merged by her on 24 Dec. That project is hers; our part is the two cards. She also checked a fire reported by the storm miner against the Rural Fire Service's own feed on 23 Dec: "917 ha, under control, it matches." Go Hard Sensei reviewed the output for his contract cost miner (#7040), then ran supply events for all five regions, week by week, from 30 Oct to 23 Dec 2026. It found two real losses of supply, both in South Australia: 12 Nov (about 28 MW) and 19 Nov (about 30 MW). He also reported two faults, both fixed: an answer of "no loss" when no notice could be read, and the wrong AEMO sentence quoted beside a loss. On his suggestion the price endpoint returns `supply_lost: null` instead of `false`, and supply events report the share of the region affected.

Receipts and dates: [used by other builders](cascade-grid.md#used-by-other-builders). Our own part of Telegraph Cascade, checked against its requirements: [cascade-audit.md](cascade-audit.md).

## Limits

**Tokens.** Last One Out is a worst case, not a forecast, and fees are approximate. It does not show who bought at launch. The wash trading check reads one pool, cannot check transfers between wallets on Solana, and misses owners who link wallets through other addresses.

**Blockchains.** Free public servers may not hold very old transactions. If only one server answers in time, the reply says it was not cross-checked.

**Internet.** The certificate check does not see a certificate that was cancelled early.

**Power, storms and fires**

- Price shock is the size of the move at spot prices, not what any business paid.
- Supply events cover what AEMO reports, not a local fault in one suburb. An outage length is given only when AEMO says when supply came back. No real notice has done that yet, so that step is tested with a notice we wrote ourselves, labelled as synthetic in [the test](../test/aemo-events.test.js).
- The storm answer says what is near, never what is damaged. Fires and power lines cover New South Wales only. Cyclones and floods come from GDACS for the whole world, and official storm warnings for the United States only.
- The replay of a past day gives wind measured at the nearest airport. It has no rain and no past fires.

## Also done in Part 2

- The daily accuracy check of the Part 1 grid miner was repaired on 18 December. This is upkeep, not new work.
- A source of correct answers for `STOCK_PRICE_ASX_EQUITY` is in the [evaluator repo](https://github.com/investor567768/telegraph-evaluator/blob/main/asx-price-truth-source.yaml).
