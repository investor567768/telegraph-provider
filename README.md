# Are the miners up?

Each of the 16 live miners is asked one real question every 30 minutes, by GitHub's servers. Nobody edits this page: [the check](https://github.com/investor567768/telegraph-provider/blob/main/tools/uptime.mjs) writes it, and every result is in [uptime.csv](uptime.csv).

**99.6% answered:** 301 of 302 questions, in 19 rounds, from 2026-12-31 17:30 UTC to 2027-01-01 05:23 UTC.

| Miner | Number | Asked | Answered | Said "unknown" | Failed | Usual time | Slowest |
|---|---|---|---|---|---|---|---|
| Wash trading check | #7380 | 19 | 100% | 0 | 0 | 1.3 s | 2.5 s |
| Crypto price | #7360 | 19 | 100% | 0 | 0 | 0.2 s | 0.3 s |
| Wallet balance | #7371 | 19 | 100% | 0 | 0 | 0.2 s | 0.4 s |
| Transaction lookup | #7370 | 19 | 100% | 0 | 0 | 1.5 s | 2.1 s |
| Token supply | #7378 | 19 | 100% | 0 | 0 | 0.1 s | 0.5 s |
| Network fee | #7368 | 19 | 100% | 0 | 0 | 0.1 s | 0.4 s |
| Exit check | #7861 | 17 | 100% | 0 | 0 | 0.4 s | 0.8 s |
| Website certificate | #7350 | 19 | 94.7% | 1 | 0 | 0.9 s | 6.4 s |
| Email security | #7379 | 19 | 100% | 0 | 0 | 0.1 s | 0.2 s |
| DNS record | #7351 | 19 | 100% | 0 | 0 | 0.1 s | 0.1 s |
| SEC filings | #7119 | 19 | 100% | 0 | 0 | 0.9 s | 1.5 s |
| Storm and fire | #7066 | 19 | 100% | 0 | 0 | 2.8 s | 3.8 s |
| Australian grid price | #6895 | 19 | 100% | 0 | 0 | 3.5 s | 6.1 s |
| US grid price | #6129 | 19 | 100% | 0 | 0 | 0.6 s | 0.7 s |
| Bitcoin hashprice | #6354 | 19 | 100% | 0 | 0 | 2.2 s | 2.4 s |
| Freight route | #6224 | 19 | 100% | 0 | 0 | 3.3 s | 3.8 s |

"Usual time" is the middle one. A miner is asked once each round and is not given a second try. It has 30 seconds.

## What this does not show

- These go straight to the miners' own address, not through Telegraph.
- The same question is asked every time, so some replies come from a short cache. The last column of the file says which.
- The first two rounds were started by hand. A round can still start late, so the gaps are not always even.
- Exit Check (#7861) went live on the evening of 31 December, so it has been asked fewer times.

## When something was not answered

| Time | Miner | Result | Status |
|---|---|---|---|
| 2027-01-01 05:23 UTC | #7350 | unknown | 200 |
