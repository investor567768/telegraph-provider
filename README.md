# Are the miners up?

Each of the 15 live miners is asked one real question about twice an hour, by GitHub's servers. Nobody edits this page: [the check](https://github.com/investor567768/telegraph-provider/blob/main/tools/uptime.mjs) writes it, and every result is in [uptime.csv](uptime.csv).

**100% answered:** 15 of 15 questions, in 1 round, from 2026-12-31 17:30 UTC to 2026-12-31 17:30 UTC.

| Miner | Number | Asked | Answered | Said "unknown" | Failed | Usual time | Slowest |
|---|---|---|---|---|---|---|---|
| Wash trading check | #7380 | 1 | 100% | 0 | 0 | 0.7 s | 0.7 s |
| Crypto price | #7360 | 1 | 100% | 0 | 0 | 0.2 s | 0.2 s |
| Wallet balance | #7371 | 1 | 100% | 0 | 0 | 0.4 s | 0.4 s |
| Transaction lookup | #7370 | 1 | 100% | 0 | 0 | 1.5 s | 1.5 s |
| Token supply | #7378 | 1 | 100% | 0 | 0 | 0.5 s | 0.5 s |
| Network fee | #7368 | 1 | 100% | 0 | 0 | 0.2 s | 0.2 s |
| Website certificate | #7350 | 1 | 100% | 0 | 0 | 0.4 s | 0.4 s |
| Email security | #7379 | 1 | 100% | 0 | 0 | 0.1 s | 0.1 s |
| DNS record | #7351 | 1 | 100% | 0 | 0 | 0.1 s | 0.1 s |
| SEC filings | #7119 | 1 | 100% | 0 | 0 | 0.6 s | 0.6 s |
| Storm and fire | #7066 | 1 | 100% | 0 | 0 | 3.8 s | 3.8 s |
| Australian grid price | #6895 | 1 | 100% | 0 | 0 | 6.1 s | 6.1 s |
| US grid price | #6129 | 1 | 100% | 0 | 0 | 0.3 s | 0.3 s |
| Bitcoin hashprice | #6354 | 1 | 100% | 0 | 0 | 1.8 s | 1.8 s |
| Freight route | #6224 | 1 | 100% | 0 | 0 | 3.4 s | 3.4 s |

"Usual time" is the middle one. A miner is asked once each round and is not given a second try. It has 30 seconds.

## What this does not show

- These go straight to the miners' own address, not through Telegraph.
- The same question is asked every time, so some replies come from a short cache. The last column of the file says which.
- GitHub sometimes starts a round late or skips one, so the gaps are not even.

## When something was not answered

Nothing yet.
