# Are the miners up?

Each of the 15 live miners is asked one real question about twice an hour, by GitHub's servers. Nobody edits this page: [the check](https://github.com/investor567768/telegraph-provider/blob/main/tools/uptime.mjs) writes it, and every result is in [uptime.csv](uptime.csv).

**100% answered:** 30 of 30 questions, in 2 rounds, from 2026-12-31 17:30 UTC to 2026-12-31 18:26 UTC.

| Miner | Number | Asked | Answered | Said "unknown" | Failed | Usual time | Slowest |
|---|---|---|---|---|---|---|---|
| Wash trading check | #7380 | 2 | 100% | 0 | 0 | 0.7 s | 0.7 s |
| Crypto price | #7360 | 2 | 100% | 0 | 0 | 0.3 s | 0.3 s |
| Wallet balance | #7371 | 2 | 100% | 0 | 0 | 0.3 s | 0.4 s |
| Transaction lookup | #7370 | 2 | 100% | 0 | 0 | 1.7 s | 1.8 s |
| Token supply | #7378 | 2 | 100% | 0 | 0 | 0.3 s | 0.5 s |
| Network fee | #7368 | 2 | 100% | 0 | 0 | 0.2 s | 0.2 s |
| Website certificate | #7350 | 2 | 100% | 0 | 0 | 0.5 s | 0.5 s |
| Email security | #7379 | 2 | 100% | 0 | 0 | 0.2 s | 0.2 s |
| DNS record | #7351 | 2 | 100% | 0 | 0 | 0.1 s | 0.1 s |
| SEC filings | #7119 | 2 | 100% | 0 | 0 | 0.7 s | 0.7 s |
| Storm and fire | #7066 | 2 | 100% | 0 | 0 | 3.0 s | 3.8 s |
| Australian grid price | #6895 | 2 | 100% | 0 | 0 | 5.4 s | 6.1 s |
| US grid price | #6129 | 2 | 100% | 0 | 0 | 0.3 s | 0.3 s |
| Bitcoin hashprice | #6354 | 2 | 100% | 0 | 0 | 2.1 s | 2.3 s |
| Freight route | #6224 | 2 | 100% | 0 | 0 | 3.4 s | 3.4 s |

"Usual time" is the middle one. A miner is asked once each round and is not given a second try. It has 30 seconds.

## What this does not show

- These go straight to the miners' own address, not through Telegraph.
- The same question is asked every time, so some replies come from a short cache. The last column of the file says which.
- GitHub sometimes starts a round late or skips one, so the gaps are not even.

## When something was not answered

Nothing yet.
