# Are the miners up?

Each of the 16 live miners is asked one real question every 30 minutes, by GitHub's servers. Nobody edits this page: [the check](https://github.com/investor567768/telegraph-provider/blob/main/tools/uptime.mjs) writes it, and every result is in [uptime.csv](uptime.csv).

**100% answered:** 206 of 206 questions, in 13 rounds, from 2026-12-31 17:30 UTC to 2027-01-01 02:23 UTC.

| Miner | Number | Asked | Answered | Said "unknown" | Failed | Usual time | Slowest |
|---|---|---|---|---|---|---|---|
| Wash trading check | #7380 | 13 | 100% | 0 | 0 | 1.3 s | 1.8 s |
| Crypto price | #7360 | 13 | 100% | 0 | 0 | 0.2 s | 0.3 s |
| Wallet balance | #7371 | 13 | 100% | 0 | 0 | 0.2 s | 0.4 s |
| Transaction lookup | #7370 | 13 | 100% | 0 | 0 | 1.5 s | 2.1 s |
| Token supply | #7378 | 13 | 100% | 0 | 0 | 0.1 s | 0.5 s |
| Network fee | #7368 | 13 | 100% | 0 | 0 | 0.1 s | 0.4 s |
| Exit check | #7861 | 11 | 100% | 0 | 0 | 0.4 s | 0.8 s |
| Website certificate | #7350 | 13 | 100% | 0 | 0 | 0.4 s | 3.9 s |
| Email security | #7379 | 13 | 100% | 0 | 0 | 0.1 s | 0.2 s |
| DNS record | #7351 | 13 | 100% | 0 | 0 | 0.0 s | 0.1 s |
| SEC filings | #7119 | 13 | 100% | 0 | 0 | 0.9 s | 1.1 s |
| Storm and fire | #7066 | 13 | 100% | 0 | 0 | 2.8 s | 3.8 s |
| Australian grid price | #6895 | 13 | 100% | 0 | 0 | 3.9 s | 6.1 s |
| US grid price | #6129 | 13 | 100% | 0 | 0 | 0.6 s | 0.7 s |
| Bitcoin hashprice | #6354 | 13 | 100% | 0 | 0 | 2.2 s | 2.3 s |
| Freight route | #6224 | 13 | 100% | 0 | 0 | 3.3 s | 3.8 s |

"Usual time" is the middle one. A miner is asked once each round and is not given a second try. It has 30 seconds.

## What this does not show

- These go straight to the miners' own address, not through Telegraph.
- The same question is asked every time, so some replies come from a short cache. The last column of the file says which.
- The first two rounds were started by hand. A round can still start late, so the gaps are not always even.
- Exit Check (#7861) went live on the evening of 31 December, so it has been asked fewer times.

## When something was not answered

Nothing yet.
