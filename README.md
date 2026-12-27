# Telegraph Provider

**Track:** Miners / Providers · **Network:** Telegraph testnet (Ethereum Sepolia)
**Live endpoints:** https://telegraph-provider.vercel.app/api/grid-price · https://telegraph-provider.vercel.app/api/route-eta · https://telegraph-provider.vercel.app/api/hashprice
**Registered miner:** slug `chrysolite-telegraph-provider`, YAML id `7319205`, registration **#6129**, status **LIVE** (registered 19 Nov 2026, tx `0x20364b622e376235…451651e8`)
**Second registered miner:** slug `chrysolite-border-aware-route-eta`, YAML id `7319206`, registration **#6224**, status **LIVE** (registered 28 Nov 2026). It is described under [Second miner: Border-Aware Freight Route ETA](#second-miner-border-aware-freight-route-eta); the rubric table below is about the grid miner.
**Third miner:** slug `chrysolite-bitcoin-hashprice`, YAML id `7319208`, Intent `MINING_HASHPRICE_VERIFY_GENERAL`. Registration **#6354** (registered 6 Dec 2026). **Its first evaluation failed** (2 of 5 graded answers passed; 3 needed). Fixed and re-submitted on 7 Dec 2026; **passed re-evaluation and shows LIVE on 7 Dec 2026. No earnings claimed.** See [Third miner: Bitcoin Hashprice](#third-miner-bitcoin-hashprice).

A Telegraph miner for `GRID_POWER_PRICE_GENERAL` that answers wholesale electricity prices for **three US grid operators (CAISO, NYISO and MISO)** straight from each operator's own public price file. It never estimates: when it cannot answer, it says why.

> **Part 2 judges:** everything new is in the [Part 2](#part-2-17-dec-2026-to-1-jan-2027) section right below. The rest of this page is Part 1 work, kept for context and not submitted again.

## Part 2 (17 Dec 2026 to 1 Jan 2027)

Australian grid intelligence, built for Telegraph Cascade. It connects a physical event on Australia's
power grid to its economic consequences. New data, new questions and new code: nothing here wraps a
Part 1 miner. It shares this repo and website with Part 1, and each miner has its own endpoint.

| New in Part 2 | Question it answers | Intent and registration | Status on 26 Dec 2026 | Try it | Code |
|---|---|---|---|---|---|
| **AEMO grid price** | What was the 5-minute wholesale price in this Australian region? | `GRID_POWER_PRICE_GENERAL`, **#6895**, [miner-aemo.yaml](miner-aemo.yaml) | **Live** since 26 Dec. Two earlier checks, on 23 and 24 Dec, did not pass because it covered too few grids, so Great Britain and 15 European zones were added. The third check timed out before any question was asked, and Telegraph lets a miner through in that case: **none of its new answers has been graded yet** | [Victoria now](https://telegraph-provider.vercel.app/api/aemo-price?node_or_zone=VIC1) | [aemo-price.js](api/aemo-price.js), [more-grids.js](lib/more-grids.js), [europe.js](lib/europe.js) |
| **Grid price shock** | How far did the price move from normal, and what does that cost each industry in the state? | Not registered: no Intent fits it. Called directly, and used by [Countersign Cascade](https://countersign.ink/cascade.html) | Live, free, no key | [Victoria, 22 Dec evening](https://telegraph-provider.vercel.app/api/aemo-exposure?node_or_zone=VIC1&interval_start=2026-12-22T07:00:00Z&window_hours=3) | [aemo-exposure.js](api/aemo-exposure.js) |
| **Grid supply events** | Did AEMO report that power was actually lost, and for how long? | Not registered: no Intent fits it. Called directly, and used by Telegraph Cascade | Live, free, no key | [Victoria, 22 Dec](https://telegraph-provider.vercel.app/api/aemo-events?node_or_zone=VIC1&interval_start=2026-12-22T00:00:00Z&window_hours=24) | [aemo-events.js](api/aemo-events.js) |
| **Storm, fire and grid** | How bad is the storm risk here, and in New South Wales, which live fires are close to power lines, substations or power stations? | `STORM_ALERT_GENERAL`, **#7066**, [miner-storm-grid.yaml](miner-storm-grid.yaml) | **Live** since 24 Dec, on its third check. The first two failed. The second answered all 5 questions, but only 1 answer was graded good: the reply was long, with the plain answer at the end. Putting it first, at `/api/storm-alert`, was the change before it passed. Another builder has called it through Telegraph and shared the [receipt hash](docs/cascade-grid.md#used-by-other-builders) | [Gilgandra NSW, next 24 hours](https://telegraph-provider.vercel.app/api/storm-grid?location=Gilgandra%20NSW&window_hours=24) | [storm-grid.js](api/storm-grid.js) |
| **SEC filing monitor** | Has this company filed its 10-K, 10-Q or 8-K, when did the SEC accept it, and what did it say? | `REGULATORY_FILING_MONITOR_GENERAL`, **#7119**, [miner-sec-filings.yaml](miner-sec-filings.yaml) | **Live** since 25 Dec. Started in Part 1 as #6353, where 0 of its 4 graded answers passed, so it never went live. In Part 2 the reply was rebuilt: plain answer first, one line per filing, acceptance time in US Eastern as EDGAR gives it | [Tesla, latest 10-Q](https://telegraph-provider.vercel.app/api/sec-brief?entity=Tesla&period=latest%2010-Q) | [sec-filings.js](api/sec-filings.js) |

### Last One Out: check a token before you buy

**[Open the checker](https://telegraph-provider.vercel.app/check)** and paste any token on Solana or ten Ethereum-style networks.

It answers one question: **if you put in $100 and everyone else sells before you, how much do you get back?** The answer is worked out from the SOL, ETH or dollars really in the pool.

**What it does differently**

| Most token checks | This one |
|---|---|
| Score how the token is built: who can mint, who can freeze | Puts you at the back of the queue and says how many dollars reach you |
| Show "liquidity" with the token itself counted in | Counts only the money you could be paid with |
| Show trading volume | Shows how much of it is the same few wallets, names them and gives transactions as proof |
| Give a verdict | Says "unknown" when it cannot know, and never calls a token safe |

Tools that find bundled launches or simulate one sale already exist. We searched on 27 December 2026 and did not find one that answers the last one out question.

**A real case.** The builder lost money on [a Pump.fun token](https://telegraph-provider.vercel.app/check?token=7T8KfqBrBrW7ZvgkhgzqvfogmBahRZ8bdsRqYS8Lpump) after its developer sold. On 27 December 2026 [RugCheck](https://api.rugcheck.xyz/v1/tokens/7T8KfqBrBrW7ZvgkhgzqvfogmBahRZ8bdsRqYS8Lpump/report) listed no risks for it and showed about $2,403 of liquidity. About $42.50 of that was SOL.

**Limits.** It is a worst case, not a forecast. The figure works for Pump.fun launches and simple pools (Pump.fun AMM, Raydium, Uniswap v2 style); other pools show the real money only. It is meant for new and small tokens. One that also sells on exchanges, in several pools, or has $250,000 or more in its pool gets no figure, because looking at one pool would mislead. It does not yet show who bought at launch. The volume check is a Telegraph miner (`WASH_TRADING_DETECTION_GENERAL`); the last one out figure is a free page and address, `/api/token-exit`, because no Intent asks that question.

### Internet and blockchain facts (new on 27 December)

Questions with a checkable answer. Every reply starts with the answer, then one plain sentence. Sources are asked separately and the reply says whether they agree. When something cannot be known, the reply says so instead of guessing.

| Miner | Question it answers | Intent | Registration | Try it |
|---|---|---|---|---|
| **Website certificate** | Is this site's certificate valid now, and if not, why? Checks up to three of its servers. | `SSL_VERIFICATION_CERT` | **#7350**, [miner-site-certificate.yaml](miner-site-certificate.yaml) | [An expired one](https://telegraph-provider.vercel.app/api/site-certificate?host=expired.badssl.com) |
| **DNS record** | Does this domain have this record? Google and Cloudflare are asked separately. | `DNS_RECORD_LOOKUP_GENERAL` | **#7351**, [miner-dns-record.yaml](miner-dns-record.yaml) | [Gmail MX](https://telegraph-provider.vercel.app/api/dns-record?name=gmail.com&record_type=MX) |
| **Email security** | Did the lookup work, and what do SPF and DMARC tell a mail server to do with forged mail? | `EMAIL_SECURITY_GENERAL` | not registered yet, [miner-email-security.yaml](miner-email-security.yaml) | [Google DMARC](https://telegraph-provider.vercel.app/api/email-security?domain=google.com&record_type=DMARC) |
| **Crypto price** | What is this coin worth in US dollars? The middle of up to four sources. | `CRYPTO_PRICE_USD` | not registered yet, [miner-crypto-price.yaml](miner-crypto-price.yaml) | [Bitcoin](https://telegraph-provider.vercel.app/api/crypto-price?symbol=BTC) |
| **Network fee** | What does a transaction cost now? 12 networks, including Celo, Solana and Bitcoin. | `GAS_PRICE_GENERAL` | not registered yet, [miner-gas-price.yaml](miner-gas-price.yaml) | [Celo](https://telegraph-provider.vercel.app/api/gas-price?chain=celo) |
| **Transaction lookup** | What happened to this transaction? With no network named, it is found for you. | `ONCHAIN_TX_LOOKUP_GENERAL` | not registered yet, [miner-transaction.yaml](miner-transaction.yaml) | [The first Ethereum transaction](https://telegraph-provider.vercel.app/api/transaction?tx_hash=0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060) |
| **Wallet balance** | How much of a coin or token does this wallet hold? | `WALLET_BALANCE_CHECK_GENERAL` | not registered yet, [miner-wallet-balance.yaml](miner-wallet-balance.yaml) | [A burn address on Celo](https://telegraph-provider.vercel.app/api/wallet-balance?address=0x000000000000000000000000000000000000dEaD&chain=celo) |
| **Token supply** | How many of this token exist, and how many are burned? | `TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL` | not registered yet, [miner-token-supply.yaml](miner-token-supply.yaml) | [USDC on Celo](https://telegraph-provider.vercel.app/api/token-supply?token=USDC%20on%20Celo) |
| **Wash trading check** | Is this token's volume real, or a few wallets trading with themselves? Names the wallets and gives transactions as proof. | `WASH_TRADING_DETECTION_GENERAL` | not registered yet, [miner-wash-trading.yaml](miner-wash-trading.yaml) | [BRETT on Base](https://telegraph-provider.vercel.app/api/wash-trading?token=BRETT&chain=base) |

Code: [web-facts.js](lib/web-facts.js), [email-facts.js](lib/email-facts.js), [chain-facts.js](lib/chain-facts.js). Limits: early certificate revocation is not checked, and public servers may not hold very old transactions.

**Using these answers through Telegraph:** [Run or pause?](docs/mission-12/README.md) buys a Bitcoin hashprice and a grid price through Telegraph's MCP server and decides whether a mining site should run. It has receipts, a failure case, and a recorded run you can repeat with no key (Mission 12).

**Try it in 60 seconds, no key or wallet:**

**All of it on one page:** open [Cascade: Australia](https://telegraph-provider.vercel.app/#cascade) and pick a state.

1. Open the [Australian grid page](https://telegraph-provider.vercel.app/#aemo).
2. Under "Price shock", click **Victoria, 22 Dec evening spike**. The price averaged A$391/MWh against a normal A$111, which is about A$5.0 million across all electricity used in the state over 3 hours.
3. Under "Did the power actually go out?", click **Victoria, 22 Dec**. AEMO reported no grid-level loss of supply, so the price spike was not a blackout.
4. Under "Storm, fire and the power grid", click **Gilgandra NSW** for the storm risk, the live fires listed nearby and how far each one is from the closest power line.

**What we do not claim:** no ranking or earnings for these miners yet, and no graded answers yet for #6895. The price shock is the
size of the move at spot prices, not what any business paid. Supply events cover what AEMO reports, not local
faults in one suburb. An outage length is given only when AEMO says when supply came back. No real notice has done that
yet, so that step is tested only with a notice we wrote ourselves, labelled as synthetic in [the test](test/aemo-events.test.js).
The storm answer says what is near, never what is damaged. Every answer says where its wind gust came from,
and labels it as an estimate when no gust forecast could be read. Fires and the power network cover New South Wales only.

**Built with other builders:** Anthony's [Cascade Desk](https://countersign.ink/cascade.html) reads the price shock endpoint live and shows it
beside his port data ([his commit list, 23 Dec](https://github.com/ANThonyRix/countersign-miners/commits)). On his suggestion it
now answers for the latest window by default and returns a ready-made graph, which his desk now reads directly.
Rita asked for a grid card in her Cascade app: [pull request #4](https://github.com/Ritapossible/AdversarialEval/pull/4)
to her project AdversarialEval, tested and merged by her on 23 Dec: "Tested Victoria live, 36 of 36 prices found". It is on
[her Cascade page](https://adversarialeval.vercel.app/cascade). The storm card followed in
[pull request #7](https://github.com/Ritapossible/AdversarialEval/pull/7), merged by her on 24 Dec. That project is hers; our part is the two cards. She also checked a fire
reported by the storm miner against the Rural Fire Service's own feed on 23 Dec: "917 ha, under control, it matches." Go Hard Sensei reviewed the output for his contract cost miner (#7040), then ran supply events
for all five regions, week by week, from 30 Oct to 23 Dec 2026. It found two real losses of supply, both in South Australia:
12 Nov (about 28 MW) and 19 Nov (about 30 MW). He also reported two faults, both fixed: an answer of "no loss" when no notice
could be read, and the wrong AEMO sentence quoted beside a loss. On his suggestion the price endpoint returns `supply_lost: null` instead of `false`, and supply events report the
share of the region affected.

**Also done in Part 2:** the daily accuracy check of the Part 1 grid miner was repaired on 18 Dec (upkeep, not
new work). A truth source for `STOCK_PRICE_ASX_EQUITY` is in the
[evaluator repo](https://github.com/investor567768/telegraph-evaluator/blob/main/asx-price-truth-source.yaml).

Inputs, outputs, a real answer and the limits: [docs/cascade-grid.md](docs/cascade-grid.md). Tests: `npm test` (262 tests, offline). Checked against the Telegraph Cascade requirements: [docs/cascade-audit.md](docs/cascade-audit.md).

---

# Part 1

## How this entry answers the judging rubric (Miners / Providers, 100 points)

Source: the [official Season II rules](https://anjoman.ai/dashboard/hackathon/season-2/rules), section 6, read on 26 Nov 2026. Winning needs 70/100 and at least 24 of the 35 quality points. Each row says what we can show and, where it applies, what we do not claim.

| What the rules score | Points | Our evidence |
|---|---|---|
| Independently evaluated intelligence quality (minimum 24) | 35 | 24 of 24 answers match the operators' own files, rechecked every day on GitHub's servers ([public run](https://github.com/investor567768/telegraph-provider/actions/runs/50250234983)). An independent builder, Jennycruzy, checked 15 answers against files she pulled from the operators herself: 15 of 15 match, after fixes her first test prompted ([Evidence](#evidence)). What it cannot answer is refused with a reason, never guessed. **No live network ranking is claimed.** |
| Reliability, availability, and capacity | 15 | Daily public accuracy workflow; answers are cached; a throttled CAISO request is retried twice before any error; uncovered operators get a clear 404. |
| Verified Intent coverage and application enablement | 10 | `GRID_POWER_PRICE_GENERAL` for three US operators: CAISO (day-ahead), NYISO (real-time and day-ahead, including archived days and the clock-change hour) and MISO (current operating day). Built for Mission 12, Mining & Power. |
| Verified H2 mission application consumption | 10 | Earnings on Telegraph: **$0.1557 USDC earned across 15 periods** (#18 to #88, as of 2 Dec 2026), shown in Anjoman → Activity. **We do not claim** use by a named mission app, independent app groups or ranked routing beyond what those records show. |
| Cost, latency, and serving economics | 5 | No paid data source and no API key: every answer comes from the operator's own public file. Median response about 0.8 s over 5 live requests on 26 Nov 2026 (0.65 to 0.90 s; the first request after idle took 3.2 s because it had to fetch the operator's file). |
| Integration and documentation | 5 | Registered YAML pinned to one commit (#6129), run-it-yourself steps, 26 tests, sample requests and error cases below. |
| Organic growth, education, and developer activation | 20 | An outside developer tested the miner, filed a [public issue](https://github.com/investor567768/telegraph-provider/issues/1), and confirmed the fixes in a rerun. Steps for another developer to try it are in this README. A [2-minute demo video and public post on X](https://x.com/kingChrys494/status/2126013019054633373) (26 Nov 2026) explain the problem and show the miner working, and a [showcase post in the Telegraph Discord](https://discord.com/channels/1438396125609463881/1573045614634209341/1575573243824177152) (26 Nov 2026) shares it with other builders. |

## The five steps the organisers ask judges to take

| Step | What to do here |
|---|---|
| Run it | Ask the live miner something new: [N.Y.C. now](https://telegraph-provider.vercel.app/api/grid-price?node_or_zone=NYC), [MISO Indiana hub now](https://telegraph-provider.vercel.app/api/grid-price?node_or_zone=MISO%20Indiana%20hub) or [CAISO SP15](https://telegraph-provider.vercel.app/api/grid-price?node_or_zone=SP15). Or sign in at anjoman.ai and follow [Ask it yourself through Telegraph](#ask-it-yourself-through-telegraph). No key needed for the endpoint. |
| Check it | Every answer names the operator, the exact interval in UTC, the operator's own time stamp and the source file. Compare the number with that file, or open the [public accuracy run](https://github.com/investor567768/telegraph-provider/actions/runs/50250234983) (24 of 24 match). |
| Inspect it | Anjoman → Activity shows registration #6129 and its paid periods ([screenshot, 2 Dec 2026](miners-earnings-2dec.png), $0.1557 USDC across 15 periods). The claim transaction of 26 Nov 2026 ($0.1197) is on the [Sepolia explorer](https://sepolia.etherscan.io/tx/0x81cdf8c69f8b1c9c1b07a4aac21f1a8adc8e5759a8eb4566513cd6a92e7f6f32). |
| Break it | Ask for something it should not answer: [ERCOT](https://telegraph-provider.vercel.app/api/grid-price?node_or_zone=ERCOT%20Houston%20hub) (refused with a 404 and a reason), a date in the future, or a place that does not exist. It refuses instead of guessing. |
| Reproduce it | `git clone https://github.com/investor567768/telegraph-provider`, then `npm test` (262 tests, Node 18+). The daily [accuracy workflow](https://github.com/investor567768/telegraph-provider/actions/workflows/accuracy.yml) and [test/accuracy.ps1](test/accuracy.ps1) repeat the live check. |

## For judges (5 minutes)

| Check | Where | Time |
|---|---|---|
| Watch the demo: live answers from all three operators, a refused ERCOT question, the 24 of 24 accuracy run, and the $0.1197 USDC claim | [2-minute demo video on X](https://x.com/kingChrys494/status/2126013019054633373) (26 Nov 2026) | 2 min |
| Ask it the Intent's own scored question (CAISO day-ahead, 2026-09-13 14:00 UTC) | [live answer](https://telegraph-provider.vercel.app/api/grid-price?node_or_zone=CAISO&interval_start=2026-09-13T14:00:00Z), expected `38.09459`, the value in CAISO's OASIS file | 30 s |
| See 24 of 24 answers match the operators' files, checked on GitHub's servers | [public accuracy run](https://github.com/investor567768/telegraph-provider/actions/runs/50250234983) (Summary table) | 1 min |
| See that the check repeats every day | [Actions → Grid price accuracy](https://github.com/investor567768/telegraph-provider/actions/workflows/accuracy.yml) | 30 s |
| See the rewards it earned: **$0.1557 USDC across 15 periods** (#18 to #88) | [earnings screenshot, 2 Dec 2026](miners-earnings-2dec.png) (Anjoman → Activity → Contributions and rewards) | 30 s |
| See that another builder tested it independently: **15 of 15** answers matched the operators' own files, after three fixes | [Evidence table](#evidence): Jennycruzy's report, the fixes and the rerun (26 Nov 2026) | 1 min |
| Read the registered YAML (registration #6129), pinned to one commit | [miner.yaml at e18a1ec](https://raw.githubusercontent.com/investor567768/telegraph-provider/e18a1ec5cf2a70cf8dbbc983b902830549f66418/miner.yaml), SHA-256 `0x678c732b…1b8c7b` | 1 min |
| Try any location yourself | [N.Y.C. now](https://telegraph-provider.vercel.app/api/grid-price?node_or_zone=NYC) · [MISO Indiana hub now](https://telegraph-provider.vercel.app/api/grid-price?node_or_zone=MISO%20Indiana%20hub) · [CAISO SP15](https://telegraph-provider.vercel.app/api/grid-price?node_or_zone=SP15) · [ERCOT, refused honestly](https://telegraph-provider.vercel.app/api/grid-price?node_or_zone=ERCOT%20Houston%20hub) | 2 min |

## Miner–Intent pair and what it enables

| Miner | Intent | Registration | Mission | Network |
|---|---|---|---|---|
| `chrysolite-telegraph-provider` (YAML id `7319205`) | `GRID_POWER_PRICE_GENERAL` | #6129, LIVE | 12 Mining & Power | Telegraph testnet (Ethereum Sepolia) |
| `chrysolite-border-aware-route-eta` (YAML id `7319206`) | `ROUTE_ETA_GENERAL` | #6224, LIVE | 06 Resources & Agriculture | Telegraph testnet (Ethereum Sepolia) |
| `chrysolite-bitcoin-hashprice` (YAML id `7319208`) | `MINING_HASHPRICE_VERIFY_GENERAL` | **#6354**: first evaluation failed 6 Dec; fixed and re-submitted 7 Dec; **LIVE** after re-evaluation, no earnings claimed | Mining and Power (mapping in `docs/MISSIONS.md`, not a claim of use) | Online now; live on Telegraph testnet |

**What it enables.** An app that decides when to draw or curtail power (a data-centre scheduler, an EV fleet, a bitcoin miner) can buy an operator-published price for an exact interval, with the source file, instead of a guessed or smoothed number. Mission 12 builders can test an app against it today: [N.Y.C. now](https://telegraph-provider.vercel.app/api/grid-price?node_or_zone=NYC), [CAISO SP15](https://telegraph-provider.vercel.app/api/grid-price?node_or_zone=SP15).

**What we do not claim.** No named H2 mission app and no independent app group has used this miner yet, and we do not claim ranked routing. The earnings are the $0.1557 USDC (as of 2 Dec 2026) shown under [Paid usage on Telegraph](#paid-usage-on-telegraph).

## Missions this miner enables

`GRID_POWER_PRICE_GENERAL` is mapped to missions 06, 11 and 12 in `docs/MISSIONS.md` of the organisers' bounties repo (https://github.com/telegraphprotocol/bounties), as read on 2 Dec 2026. Missions 11 and 12 also list it on their mission pages, and the table below says where. A mapping says the Intent can be used there; it does not mean a mission app has used this miner.

| Mission | Where the Intent appears | What a builder can do with this miner | Repeatable test |
|---|---|---|---|
| 12 Mining & Power | Listed as a shared Intent on the mission page | Decide when to run or curtail power-hungry work against a published price for an exact interval | [N.Y.C. now](https://telegraph-provider.vercel.app/api/grid-price?node_or_zone=NYC) |
| 11 Autonomous Systems | Bought in the example build "A closed economy inside one portfolio", next to sensor and weather checks | Give an autonomous agent a real power price to budget against, from the operator's own file | [MISO Indiana hub now](https://telegraph-provider.vercel.app/api/grid-price?node_or_zone=MISO%20Indiana%20hub), then compare with [N.Y.C. now](https://telegraph-provider.vercel.app/api/grid-price?node_or_zone=NYC) |

Of the 41 miners on this Intent, this is the only one serving NYISO and MISO; the others are mostly CAISO-only or European. A dispatch agent that compares two North American markets therefore needs this miner.

These rows say what the miner can serve. They are not a claim that a mission app has already been accepted on it.

The second miner, `ROUTE_ETA_GENERAL`, is listed on Mission 06 as a shared network-wide Intent, and the same `docs/MISSIONS.md` maps it to Mission 11 (Autonomous Systems) as well. As with the grid miner, a mapping is not a claim that a mission app has used it:

| Mission | Where the Intent appears | What a builder can do with this miner | Repeatable test |
|---|---|---|---|
| 06 Resources & Agriculture | Listed as a shared Intent on the mission page | Plan a freight or produce haul with the driving time, every border crossed in order, a truck time and a ferry flag, instead of one bare number | [Paris to Berlin](https://telegraph-provider.vercel.app/api/route-eta?origin=Paris&destination=Berlin): the countries it crosses, in order. Compare the order of countries with a map. |
| 11 Autonomous Systems | Mapped to this Intent in `docs/MISSIONS.md`; not seen on the mission page we read | An autonomous agent planning a delivery leg can buy the driving time and the borders on the route, instead of one bare number | [Nairobi to Mombasa](https://telegraph-provider.vercel.app/api/route-eta?origin=Nairobi&destination=Mombasa) |

## Second miner: Border-Aware Freight Route ETA

Registration **#6224**, YAML id `7319206`, Intent `ROUTE_ETA_GENERAL`, LIVE since 28 Nov 2026. It answers the scored `duration` field in seconds, plus extras a freight planner needs:

- driving time and distance (public OSRM server),
- every border crossed, in order, with the countries on the route,
- a truck time and a ferry flag (public Valhalla server),
- the place names it resolved (Nominatim), so you can see what it understood.

It never guesses a place. If a name could mean two different countries and nothing in the request settles it, it returns a 422 with the options instead of picking one. Add the country to the name.

**What we do not claim.** The border list works on routes up to about 3,600 km. Valhalla's public server refuses to trace a path over 1,000 km, so longer routes are cut into pieces of about 450 km and joined in order (found on Paris to Barcelona, 1,036 km, on 29 Nov and fixed the same day); beyond 3,600 km the list is reported as not available. No live traffic: times are typical driving times. The truck time is an extra, not the scored field, and is estimated by a different public routing server than the car time, so the two can disagree (on Paris to Barcelona the truck time is shorter); it looks conservative. Anjoman shows 20 miners on this Intent and 42 requests in the last 30 days, which includes free-trial and test traffic, so we claim no paid usage, no mission app and no ranked routing for it yet.

| Try it | Link |
|---|---|
| Borders in order | [Paris to Berlin](https://telegraph-provider.vercel.app/api/route-eta?origin=Paris&destination=Berlin) |
| Another region | [Nairobi to Mombasa](https://telegraph-provider.vercel.app/api/route-eta?origin=Nairobi&destination=Mombasa) |
| A far point with no border data (answers the driving time only and says why the border list and truck time are missing) | [Paris to a point in the Sahara](https://telegraph-provider.vercel.app/api/route-eta?origin=Paris&destination=21.8,-2.8) |
| In the browser | [Try-it box on the site](https://telegraph-provider.vercel.app/#route) |
| Watch it | [Public post on X with a 38-second demo video](https://x.com/kingChrys494/status/2126728335262691482) (28 Nov 2026): a route with borders in order, a route typed by hand, and a refused ambiguous place |
| Showcase | [Post in the Telegraph Discord showcase](https://discord.com/channels/1438396125609463881/1573045614634209341/1576288514222456866) (28 Nov 2026), with the same try-it link and the two limits stated openly |
| Reproduce it | `npm test` runs 14 route tests with mocked services, no network needed. |

## Third miner: Bitcoin Hashprice

Intent `MINING_HASHPRICE_VERIFY_GENERAL`, YAML `miner-hashprice.yaml` (slug `chrysolite-bitcoin-hashprice`). **Registration status: #6354, registered 6 Dec 2026; live on 7 Dec 2026 after re-evaluation. No earnings claimed.**

**What went wrong and what changed (7 Dec 2026).** The first evaluation failed: 2 of 5 graded answers passed, 3 needed. The likely causes, since the questions are hidden: it only took a block number (a question asked by date was refused), averaged fees over 15 blocks rather than a day, and reported only the difficulty-implied hashrate. Now a date or "3 days ago" is answered at the block mined then; for the newest block fees are averaged over the last 144 blocks (one day) and the hashrate is the measured 3-day figure, with the implied figure and a hashprice at measured hashrate alongside; and a whole question with no number in it is read as "now". 3 new tests (13 for this miner). Endpoint: `https://telegraph-provider.vercel.app/api/hashprice`.

It answers "what does one PH/s of Bitcoin hashing power earn per day?" at the newest block, any block number, or a date. The scored fields are `hashprice_sats_per_ph_day`, `block_height`, `hashrate_eh_s` and `hashprice_usd_per_ph_day`. The arithmetic is printed in every answer: `sats/PH/day = 1e15 x 86400 / (difficulty x 2^32) x (subsidy + average fees)`. The subsidy comes from the block height (50 BTC halved every 210,000 blocks), for the newest block, fees are averaged over the last 144 blocks (about one day) and the hashrate is the one measured over 3 days (mempool.space), with the difficulty-implied figure alongside; for a past block, fees are averaged over the recent blocks read (up to 15) and the hashrate is the one implied by difficulty.

- **Two sources:** mempool.space is the primary source; Blockstream Esplora independently reports the same block's difficulty. They agree: confidence 1. They differ: the answer is kept and confidence drops to 0.6. A second source that cannot be reached: confidence 0.85.
- **If the primary fails:** the answer is rebuilt from Blockstream alone, reading fees from each block's coinbase transaction over 6 blocks, and the answer says so.
- **No price is not an error:** if no BTC price is available, the sats figure stands and the USD field is left empty with the reason.

**What we do not claim.** Bitcoin only: other networks (Litecoin, Dogecoin and so on) are refused with HTTP 422. A block that is not mined yet returns HTTP 404. The hashrate is implied by difficulty, not a measured figure. Fees are an average over recent blocks, not a forecast. It does not include a miner's power cost, pool fees or hardware efficiency.

| Try it | Link |
|---|---|
| In the browser | [Try-it box on the site](https://telegraph-provider.vercel.app/#hash) |
| Newest block | [Hashprice now](https://telegraph-provider.vercel.app/api/hashprice?block_height=latest) |
| A past block | [Block 840,000](https://telegraph-provider.vercel.app/api/hashprice?block_height=840000) |
| Refused honestly | [Litecoin](https://telegraph-provider.vercel.app/api/hashprice?block_height=Litecoin) |
| Watch it | [Captioned demo video on X](https://x.com/kingChrys494/status/2129896801234788636) (7 Dec 2026), also shared in the [Telegraph Discord](https://discord.com/channels/1438396125609463881/1573045614634209341/1579455198315937823) |
| Reproduce it | `npm test` runs 13 hashprice tests with mocked answers, no network needed. |

## Paid usage on Telegraph

Anjoman's Activity page shows what this miner has earned, in Telegraph testnet USDC. As of 2 Dec 2026, registration #6129 has earned **$0.1557 USDC** in **15 separate periods** between #18 and #88, all claimed to the miner's fee wallet `0xd020…8484` (nothing left to claim). The largest single period was #25 ($0.052 paid). Earnings came period after period, not in one burst. We do not claim who the buyers were: the asks include our own tests and tests by other builders, and the Activity page does not separate them. On 26 Nov 2026 the first $0.1197 USDC was claimed on camera in the [demo video](https://x.com/kingChrys494/status/2126013019054633373); the claim transaction ([0x81cdf8c6…7f6f32](https://sepolia.etherscan.io/tx/0x81cdf8c69f8b1c9c1b07a4aac21f1a8adc8e5759a8eb4566513cd6a92e7f6f32)) shows Success on the Sepolia testnet explorer: 0.119679 USDC sent to the miner's fee wallet. The five later periods (#60 to #88, $0.036 paid) bring the claimed total to $0.1557.

![Earnings of both miners by period, 2 Dec 2026](miners-earnings-2dec.png)

Earlier snapshot, 26 Nov 2026 (10 periods, $0.1197): [miner-6129-earnings.png](miner-6129-earnings.png)

Second miner, registration #6224 (`chrysolite-border-aware-route-eta`): Anjoman's Activity page shows **$0.024 USDC earned** in 1 period (#93), not yet claimed as of 2 Dec 2026 (top of the same screenshot).

## Reciprocal test with another entrant (2 Dec 2026)

Another entrant, PYTHON (Touchstone), sent one paid ask to each of our two miners, and we sent one paid ask to his validator miner in return. This was an exchange between two entrants. It is not demand from outside buyers.

| What | Where |
|---|---|
| His record of it | [Who has used it](https://github.com/miracle352/touchstone#who-has-used-it) in his README. It lists `chrysolite-border-aware-route-eta` (Paris to Berlin, 38,825 s, about 10.8 hours, checked only as "plausible for road freight") and `chrysolite-telegraph-provider` (NYC, 07:00 UTC on 2 Dec 2026, $41.59 per MWh, NYISO day-ahead). It records no source comparison for the grid answer. |
| His note on a first try | His first grid try, without `interval_start`, was rejected and not billed. This is why the examples above now include `interval_start`. |
| His statement | [His Discord message](https://discord.com/channels/1438396125609463881/1577400480609599488/1577616902673404005): both miners "came back clean on my side". This is his statement. |
| Our ask to his miner | His README records it as the return leg of the reciprocal test, checked by him on beaconcha.in. |

We compared the $41.59 with NYISO's own day-ahead file for 2 Dec 2026: the N.Y.C. row for 02:00 Eastern time (07:00 UTC) shows 41.59, the same value (the 07:00 row of that file shows 72.49, so the miner picked the right hour). What this does not show: it is one ask per miner, between two entrants, and it says nothing about other zones or hours.

## Ask it yourself through Telegraph

1. Sign in at [anjoman.ai](https://anjoman.ai) and click **New job**.
2. Ask a grid price question, for example: `What was the CAISO day-ahead price at NP15 for 2026-09-13 14:00 UTC?` (expected `38.09459` USD/MWh) or `What is the real-time price in New York City right now?`
3. Telegraph routes it to `GRID_POWER_PRICE_GENERAL`, which several miners serve, so your job may or may not land on this one. An answer from this miner names the operator, the interval and the source file. Compare it with the [live endpoint](https://telegraph-provider.vercel.app/api/grid-price?node_or_zone=CAISO&interval_start=2026-09-13T14:00:00Z).

Testnet only (Ethereum Sepolia). Each call costs about $0.01 in testnet USDC.

### Ask this miner directly (needs an Anjoman API key)

Telegraph's Intent needs both inputs, so send both. Per Telegraph's [Ask docs](https://anjoman.ai/docs/using/engine-ask), a direct ask goes to the miner by its registration number, here `6129`:

```json
{"intent": "GRID_POWER_PRICE_GENERAL", "params": {"node_or_zone": "CAISO", "interval_start": "2026-09-13T14:00:00Z"}}
```

Expected `38.09459` USD/MWh, the value in CAISO's OASIS file. A request with only `node_or_zone` is refused by Telegraph, because `interval_start` is required there.

## Why it matters

A wholesale power price can swing several-fold within an hour, and it can go below zero. In our own 19 Nov run, MISO's Indiana hub went from **85.96** to **349.88 USD/MWh** in 70 minutes, and New York City was **−52.24** at 11:10 UTC while the Capital zone was **+46.52**. Anything that decides *when* to draw power (a data-centre or AI-compute scheduler, an EV fleet charging plan, a bitcoin miner deciding whether to curtail) loses money on every wrong or stale number, and a "smoothed" or guessed price is exactly the wrong number at the moments that matter. Agents need the operator's real figure for the exact interval, with proof of where it came from.

## What makes this miner different

Compared with the other miners serving `GRID_POWER_PRICE_GENERAL` (37 on 19 Nov 2026):

1. **Three US operators in one miner.** CAISO day-ahead (hubs and any node, any date), NYISO real-time and day-ahead (11 zones), MISO real-time (8 hubs and any node). No other miner on this Intent answers NYISO or MISO.
2. **Public, repeating proof of accuracy.** A GitHub Actions job asks the live miner 24 questions every day and compares each answer with a file it downloads from the operator separately. First run: **24 of 24 exact matches**.
3. **Read by code, not guessed.** It is the only miner on this Intent with an `intent_mapping`, so the node reads `lmp_usd_per_mwh` from a fixed path instead of asking a model to find the number.
4. **Answers that can be checked.** Every answer carries the operator, the exact interval in UTC, the operator's own time stamp, the price components (energy, congestion, losses and, for CAISO, greenhouse gas) and the source URL.
5. **Honest refusals.** ERCOT, PJM, ISO-NE, SPP and CAISO real-time are not covered yet, and the miner says so with HTTP 404 and a reason. Real negative prices are reported as published.

## Coverage

| Operator | Market | Locations | Dates | Source (no API key) |
|---|---|---|---|---|
| CAISO | Day-ahead, hourly | NP15, SP15, ZP26 hubs and any node by OASIS name; a question naming only "CAISO" uses NP15 and says so | Any date OASIS holds | OASIS `PRC_LMP`, market `DAM` (zipped CSV) |
| NYISO | Real-time 5-minute and day-ahead hourly | 11 zones (WEST … LONGIL, `N.Y.C.`) | Any date | NYISO public zonal LBMP CSVs |
| MISO | Real-time 5-minute ex-post | 8 trading hubs and any node | Current operating day | MISO public API, rolling file |

## Request and answer

`GET /api/grid-price?node_or_zone=CAISO&interval_start=2026-09-13T14:00:00Z`

```json
{
  "lmp_usd_per_mwh": 38.09459,
  "node_or_zone": "TH_NP15_GEN-APND",
  "market": "CAISO day-ahead hourly LMP (DAM)",
  "interval_start": "2026-09-13T14:00:00Z",
  "interval_end": "2026-09-13T15:00:00Z",
  "currency": "USD",
  "operator": "CAISO",
  "marginal_cost_losses_usd_per_mwh": 0.20224,
  "marginal_cost_congestion_usd_per_mwh": -0.26689,
  "marginal_cost_energy_usd_per_mwh": 27.70032,
  "marginal_cost_ghg_usd_per_mwh": 10.45891,
  "operator_time_stamp": "2026-09-13 hour ending 8 Pacific (operating day, OPR_HR)",
  "source_url": "http://oasis.caiso.com/oasisapi/SingleZip?queryname=PRC_LMP&...",
  "verdict": "found",
  "confidence": 1,
  "reason": "CAISO published 38.09459 USD/MWh for TH_NP15_GEN-APND for the interval starting 2026-09-13T14:00:00Z. No CAISO location was named, so the NP15 trading hub (TH_NP15_GEN-APND) was used."
}
```

| Parameter | Required | Meaning |
|---|---|---|
| `node_or_zone` | Yes | Operator name (`N.Y.C.`, `INDIANA.HUB`, `TH_SP15_GEN-APND`) or a common name (`NYC`, `NYISO zone J`, `MISO Indiana hub`, `SP15`, `CAISO`) |
| `interval_start` | No on this endpoint. Required through Telegraph. | RFC 3339 time in UTC. Any time inside an interval selects that interval. On this endpoint you may omit it for the latest. Through Telegraph, always send it: the `GRID_POWER_PRICE_GENERAL` Intent lists both `node_or_zone` and `interval_start` as required, and a request without it is refused. |
| `market` | No | `real_time` or `day_ahead`. Defaults: CAISO day-ahead; NYISO and MISO real-time. |

Errors are explicit, never a guessed price: unknown location (404), operator not covered (404), no data for that time (404), operator unreachable (502), CAISO rate limit (503).

## Time handling

- **NYISO** stamps real-time prices at the **end** of each 5-minute interval in US Eastern prevailing time; the miner converts to the interval **start** in UTC, with daylight-saving handled.
- **MISO** publishes in EST (UTC−5) all year.
- **CAISO** publishes GMT start and end times, used as they are.

## Evidence

| Evidence | Link |
|---|---|
| Daily accuracy runs (public logs and Summary tables) | [Actions → Grid price accuracy](https://github.com/investor567768/telegraph-provider/actions/workflows/accuracy.yml) |
| First run, 24 of 24 | [run 44534807922](https://github.com/investor567768/telegraph-provider/actions/runs/44534807922) |
| Accuracy script (independent of the miner's code) | [test/accuracy.ps1](test/accuracy.ps1) |
| Unit tests (72 in total, 53 of them for the three live miners: 26 grid and CVE truth source, 14 route and 13 hashprice, including the real CAISO file of 13 Sep 2026 and a real zip holding the clock-change hour) | [test/](test/) · run `npm test` |
| Independent test, 26 Nov 2026 | Jennycruzy (Discord, builder of [MONEY OWED](https://github.com/Jennycruzy/moneyowed)) checked 12 live answers against files she downloaded from the operators herself: 10 matched, 2 failed. Both fixed in [e9b7551](https://github.com/investor567768/telegraph-provider/commit/e9b7551). Her rerun the same day, again against her own operator files: **15 of 15 match**, including both edges of the repeated clock-change hour (04:55Z, 05:55Z, 06:55Z) and a day from the October monthly archive. This was a reciprocal test between two entrants: we also tested her project and filed [issues #2](https://github.com/Jennycruzy/moneyowed/issues/2) and [#3](https://github.com/Jennycruzy/moneyowed/issues/3) on it. Her report was written on her own and is public. [Her report](https://github.com/investor567768/telegraph-provider/issues/1) |
| Public showcase post, Telegraph Discord (26 Nov 2026) | [Showcase post](https://discord.com/channels/1438396125609463881/1573045614634209341/1575573243824177152) |
| Registered YAML | [miner.yaml](miner.yaml) |
| Earnings, 15 periods, $0.1557 USDC (2 Dec 2026) | [miners-earnings-2dec.png](miners-earnings-2dec.png) |
| Earlier snapshot, 10 periods, $0.1197 USDC (26 Nov 2026) | [miner-6129-earnings.png](miner-6129-earnings.png) |

## Honest limits

- **Not covered yet:** ERCOT, PJM, ISO-NE, SPP, CAISO real-time, MISO day-ahead. Each returns a clear 404.
- **Bug fixed on 20 Nov 2026:** ERCOT names such as `HB_WEST`, `LZ_WEST` and `HB_NORTH` were matched to NYISO zones WEST and NORTH, so an ERCOT question could get a New York price. Reported publicly by the Ballast team (Anjoman rejected the answers). ERCOT names are now refused with a 404, and the generic words `WEST` and `NORTH` only match NYISO when the question says NYISO. A regression test covers it.
- **Bugs fixed on 26 Nov 2026,** found by independent tester Jennycruzy: (1) NYISO answers for 1 Nov 2026, the clock-change day, came back as "not published" because the daily file had rolled into NYISO's monthly archive and the 01:00 hour repeats. The miner now reads the monthly zip and handles the repeated hour (05:00Z gives 33.33, 06:00Z gives 33.46). (2) A CAISO question about a future date gave a vague error; it now says that no price exists yet. (3) When CAISO OASIS throttles a burst of requests, the miner used to answer with an error; it now waits and retries twice (2 s, then 4 s) before giving up. Tests cover all three.
- **MISO** history is limited to the current operating day, because the public feed is a rolling file.
- **Default location:** the Intent's scored question names no location, so a bare "CAISO" is answered for NP15, the most-used CAISO hub. The answer says so. If a truth source uses a different node, a bare "CAISO" question would be scored against it; questions that name a node are unaffected.
- **Scoring:** on 19 Nov 2026 no evaluator was yet ranked for this Intent, so every miner's leaderboard score was 0.000.
- The accuracy job checks against the same public files the miner reads. It proves the miner reads them correctly and on the right interval; it cannot prove the operators' own figures.

## Tests

- `npm test`: 72 unit tests, 53 of them for the three live miners: 26 for the grid miner (location matching, daylight saving, NYISO including the clock-change archive, MISO, CAISO zip parsing and error cases, and the CVE truth source), 14 for the route miner and 13 for the hashprice miner (dates, a full day of fees, measured hashrate, subsidy halvings, the arithmetic, block input, the second-source fallback, disagreement, a missing price, future blocks and refusals). All use mocked answers, so no network is needed.
- `test/accuracy.ps1`: the live accuracy check, run daily by GitHub Actions.

Note (21 Nov 2026): `api/truth/cve.js` is part of my Evaluators entry, not this miner. It was first deployed here by mistake and now lives in [telegraph-evaluator](https://github.com/investor567768/telegraph-evaluator). This copy stays online only because an earlier truth-source submission still points to it.

