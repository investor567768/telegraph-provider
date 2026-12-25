# Mission 12: should this Bitcoin site run or pause?

A miner with cheap machines loses money when power gets expensive, and power prices change every five minutes.
This tool buys two answers through Telegraph, a Bitcoin hashprice and a grid power price, and returns **RUN**, **PAUSE** or **HOLD**.
It returns HOLD when an input is missing or old, because a decision without one would be a guess.

## Repeat the recorded decision (no key, no cost)

```bash
node tools/run-or-pause.mjs --replay docs/mission-12/request-log-2026-12-25.json
```

It prints RUN, with the margin and both receipts. Add `--j-per-th 30` to see the same prices with older machines.

## Run it live

```bash
node tools/run-or-pause.mjs --zone "NYISO WEST" --j-per-th 17.5
```

It needs Node 20 or later and an Anjoman API key in `TELEGRAPH_API_KEY` or `~/.anjoman/key`. It costs about $0.02 in test USDC,
stops at $0.05 for one ask and $0.50 for a day, and saves every request and reply to a file. The requests go through Telegraph's official MCP server.

## The recorded run, 25 December 2026, 07:48 UTC

| Bought | Answer | Miner | Cost | Receipt |
|---|---|---|---|---|
| Bitcoin hashprice | $23.29 per PH/s per day at block 981,532 | #6354 | $0.01 | `0xe2ebaec7dac6e728821daeb2daa13547c2f0927393f195bfca39f4be13598cdd` |
| NYISO zone A (WEST) price | $1.16/MWh for the five minutes from 07:45 UTC | #6129 | $0.01 | `0x377666264df3aeaba0c58799fe5aca15fb092c1bccc86eb676caf5a790a4d997` |

**Decision: RUN.** At 17.5 J/TH, one PH/s uses 0.42 MWh a day, so break-even is $55.45/MWh. Each answer took about 60 seconds, sent in one batch with eight other requests.

| Simulated case | Margin for each PH/s in a day | Decision |
|---|---|---|
| $100/MWh | -$18.71 | PAUSE |
| -$20/MWh | $31.69 | RUN |
| No price, or one more than 20 minutes old | none | HOLD |
| The daily spending limit refuses the second ask (rehearsed against a mock node) | none | HOLD, and nothing is paid |

**The failure we kept.** We asked for the same NYISO price with `telegraph_ask`, so that Telegraph would choose the miner. No price came back and nothing was charged.
The full reply is in the [request log](request-log-2026-12-25.json).

**A second failure, 25 December 2026, about 16:08 UTC.** The first live run of this tool answered HOLD and paid nothing: both miners came back as "miner not found",
although both were active and online a minute later. We had asked for them by name. The tool now asks by registration id, which needs no lookup.

## Limits

- 17.5 J/TH is our example. Use your own machines' figure.
- It counts wholesale energy only: no delivery charges, cooling, hosting, pool fees or demand charges.
- It looks at one moment. Stopping and starting machines has its own cost, which is not included.
- Both miners are ours and were built in Part 1. These are our own test calls on a testnet, not outside usage. The decision tool, its tests and the MCP runs are the Part 2 work.
- No machine was started or stopped.
