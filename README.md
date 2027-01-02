# Are the miners up?

Each of the 18 live miners is asked one real question every 30 minutes, by GitHub's servers. Nobody edits this page: [the check](https://github.com/investor567768/telegraph-provider/blob/main/tools/uptime.mjs) writes it, and every result is in [uptime.csv](uptime.csv).

**99.2% answered:** 1042 of 1050 questions, in 62 rounds, from 2026-12-31 17:30 UTC to 2027-01-02 02:54 UTC.

| Miner | Number | Asked | Answered | Said "unknown" | Failed | Usual time | Slowest |
|---|---|---|---|---|---|---|---|
| Wash trading check | #7380 | 62 | 98.3% | 1 | 0 | 1.3 s | 2.5 s |
| Crypto price | #7360 | 62 | 100% | 0 | 0 | 0.2 s | 0.5 s |
| Wallet balance | #7371 | 62 | 100% | 0 | 0 | 0.3 s | 0.7 s |
| Transaction lookup | #7370 | 62 | 95.1% | 3 | 0 | 1.5 s | 5.3 s |
| Token supply | #7378 | 62 | 100% | 0 | 0 | 0.2 s | 0.5 s |
| Network fee | #7368 | 62 | 100% | 0 | 0 | 0.2 s | 1.5 s |
| Exit check | #7861 | 60 | 100% | 0 | 0 | 0.4 s | 1.6 s |
| Website certificate | #7350 | 62 | 95.1% | 3 | 0 | 0.5 s | 6.4 s |
| Email security | #7379 | 62 | 100% | 0 | 0 | 0.1 s | 0.4 s |
| DNS record | #7351 | 62 | 100% | 0 | 0 | 0.1 s | 0.2 s |
| SEC filings | #7119 | 62 | 98.3% | 0 | 1 | 1.0 s | 2.3 s |
| Storm and fire | #7066 | 62 | 100% | 0 | 0 | 2.8 s | 4.3 s |
| Temperature now | #7937 | 30 | 100% | 0 | 0 | 1.3 s | 5.5 s |
| Australian grid price | #6895 | 62 | 100% | 0 | 0 | 3.6 s | 6.1 s |
| US grid price | #6129 | 62 | 100% | 0 | 0 | 0.7 s | 0.8 s |
| Bitcoin hashprice | #6354 | 62 | 100% | 0 | 0 | 2.3 s | 9.4 s |
| Sensor check | #7938 | 30 | 100% | 0 | 0 | 0.5 s | 1.1 s |
| Freight route | #6224 | 62 | 100% | 0 | 0 | 3.2 s | 4.0 s |

"Usual time" is the middle one. A miner is asked once each round and is not given a second try. It has 30 seconds.

## What this does not show

- These go straight to the miners' own address, not through Telegraph.
- The same question is asked every time, so some replies come from a short cache. The last column of the file says which.
- The first two rounds were started by hand. A round can still start late, so the gaps are not always even.
- Exit Check (#7861) went live on the evening of 31 December, and Temperature (#7937) and Sensor check (#7938) on the night of 1 January, so they have been asked fewer times.

## When something was not answered

| Time | Miner | Result | Status |
|---|---|---|---|
| 2027-01-02 02:54 UTC | #7119 | failed | 503 |
| 2027-01-02 01:24 UTC | #7370 | unknown | 200 |
| 2027-01-02 00:54 UTC | #7350 | unknown | 200 |
| 2027-01-02 00:54 UTC | #7370 | unknown | 200 |
| 2027-01-01 11:53 UTC | #7370 | unknown | 200 |
| 2027-01-01 11:23 UTC | #7350 | unknown | 200 |
| 2027-01-01 08:23 UTC | #7380 | unknown | 200 |
| 2027-01-01 05:23 UTC | #7350 | unknown | 200 |
