# Requests made through Telegraph's MCP server

These are real requests sent through Telegraph's own MCP server, with the result and the payment receipt for each.

| | |
|---|---|
| Server | `@telegraphprotocol/telegraph-protocol-mcp`, version 2.4.4, over stdio |
| Network | Telegraph testnet (Ethereum Sepolia), paid in test USDC |
| Spending limit | $0.05 for one request |
| Who asked | Us. These are our own requests, not outside demand |

## 1. Should a Bitcoin mining site run or pause? (Mission 12)

The tool buys a Bitcoin hashprice and a grid power price, then answers RUN, PAUSE or HOLD. [How it works, and a run you can repeat without a key](mission-12/README.md).

| Run | Bought | Answer | Cost | Receipt |
|---|---|---|---|---|
| 25 Dec 2026, 07:48 UTC | Hashprice, #6354 | $23.29 per PH/s per day | $0.01 | [0xe2eb…8cdd](https://devnode.telegraphprotocol.com/engine/v1/signal/0xe2ebaec7dac6e728821daeb2daa13547c2f0927393f195bfca39f4be13598cdd) |
| | NYISO WEST power, #6129 | $1.16 per MWh | $0.01 | [0x3776…d997](https://devnode.telegraphprotocol.com/engine/v1/signal/0x377666264df3aeaba0c58799fe5aca15fb092c1bccc86eb676caf5a790a4d997) |
| 25 Dec 2026, 16:13 UTC | Hashprice, #6354 | $23.24 per PH/s per day | $0.01 | [0xe072…73ed](https://devnode.telegraphprotocol.com/engine/v1/signal/0xe072823664604cbf2ead7f228ce8c29d96f32c462417e82b1dbedf28f13273ed) |
| | NYISO WEST power, #6129 | $12.50 per MWh | $0.01 | [0x5fbc…c851](https://devnode.telegraphprotocol.com/engine/v1/signal/0x5fbc223e8b0aafa66b98e2dfbe209516d355626e33d440148acbd686419fc851) |

Both runs answered **RUN**.

## 2. What happened to Woolworths, and is there a storm or fire near the grid? (Cascade)

Sent on 25 December 2026 at 07:47 UTC. The first four went to other builders' miners.

| Question | Seconds | Cost | Receipt |
|---|---|---|---|
| Who depends on Woolworths Group, step by step? | 53.4 | $0.01 | [0x6a0e…7460](https://devnode.telegraphprotocol.com/engine/v1/signal/0x6a0ecc3c69c6f689f02ec7fe68d9b1e762b7587a1dce2bced5cdb1de59047460) |
| What has Woolworths told the ASX since the incident? | 57.4 | $0.01 | [0xdc6c…db07](https://devnode.telegraphprotocol.com/engine/v1/signal/0xdc6c25336d4ea0a237bf736581c383d2ba19e34b496ac27928fbcdf24808db07) |
| Where did customer spending go afterwards? | 59.8 | $0.01 | [0x58b1…7557](https://devnode.telegraphprotocol.com/engine/v1/signal/0x58b1aa6ccb3f1d766e63fd810f3d572420d68c0bb2851855a788f045b7887557) |
| How did Woolworths shares react to the 14 December update? | 53.4 | $0.01 | [0x27d9…229a](https://devnode.telegraphprotocol.com/engine/v1/signal/0x27d9dfec0b5c703296a2346d4ebe191f879f2dc708af62eaaaae1091a056229a) |
| Is there storm or fire risk near Gilgandra, NSW in the next 24 hours? (#7066) | 62.2 | $0.01 | [0xa288…e7d3](https://devnode.telegraphprotocol.com/engine/v1/signal/0xa2889b8ff0ece7c5f68cf71b0846bb95cb5da7dc37c23b5dc34ebb37d889e7d3) |

The storm answer was LOW, 0.071 on a scale from 0 to 1, with a strongest gust of about 38 km/h and one bushfire listed within 50 km.

The seconds are for a batch of ten requests sent together. Telegraph's own record of the 16:13 requests shows 567 milliseconds for each.

## What did not work

- **No price came back** when we let Telegraph choose the miner for the NYISO question. Nothing was charged.
- **"Miner not found"** for both miners in a run shortly before 16:13 UTC on 25 December. The tool answered HOLD and paid nothing. We had asked by name; it now asks by registration number.

## Not done yet

The miners registered on 27 December have not been asked through the MCP server yet. This page will list those requests when they are made.
