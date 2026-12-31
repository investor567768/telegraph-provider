# Requests made through Telegraph's MCP server

These are real requests sent through Telegraph's own MCP server, with the result and the payment receipt for each.

| | |
|---|---|
| Server | `@telegraphprotocol/telegraph-protocol-mcp`, versions 2.4.4 and 2.4.5, over stdio |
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

## 3. Three everyday decisions, twelve of our miners

Sent one after another on 31 December 2026 at 11:54 UTC, with server version 2.4.5. All twelve were answered, in 2 to 6 seconds, at $0.01 each. [The full replies](../mcp/2026-12-31.md) and [the notebook that asked them](../mcp/ask-our-miners.ipynb) are here. Anyone can run it from a phone with their own Anjoman key.

**Should I trade this token?**

| Question | Miner | Answer | Seconds | Receipt |
|---|---|---|---|---|
| Is the volume of BRETT on Base real? | #7380 | No clear sign of wash trading in the last 234 trades by 157 wallets. The older part of the transfers was not checked | 6.1 | [0xd704…ab43](https://devnode.telegraphprotocol.com/engine/v1/signal/0xd70434729a598715622d180e4397aefaea874bfe60a81b40b5702dcf643eab43) |
| How many BRETT exist, and how many are burned? | #7378 | 9,999,997,544 BRETT, of which 90,526,892 sit in burn addresses | 2.6 | [0x18ce…91b4](https://devnode.telegraphprotocol.com/engine/v1/signal/0x18cebade011e0f43743aa854c163f26a9dde0ce112a196406c3f1f71389491b4) |
| What does a transaction on Base cost now? | #7368 | 0.006 gwei, so a simple transfer costs about $0.0002 | 2.4 | [0x6d0f…c305](https://devnode.telegraphprotocol.com/engine/v1/signal/0x6d0fb3bd426923cbc65a25ec232ecc3f906f2924b8b64c4e9bc6246ad9dac305) |
| What is ETH worth now? | #7360 | $1,639.40, the middle of three sources | 2.0 | [0x33f5…c9d1](https://devnode.telegraphprotocol.com/engine/v1/signal/0x33f59fe8b0e29bd507ac19428d1cf4ca5c7f8e67cd12a1d968a54c0647fdc9d1) |
| How much ETH is in the Base burn address? | #7371 | 4.63755 ETH | 2.0 | [0x5595…7781](https://devnode.telegraphprotocol.com/engine/v1/signal/0x5595982bc8b5c6978577b321ad67ceb40b70849e41b38a85a88a3317e3c67781) |

**Is this US supplier real, and can I trust its email?**

| Question | Miner | Answer | Seconds | Receipt |
|---|---|---|---|---|
| Is the certificate of microsoft.com valid? | #7350 | Yes, until 17 March 2027 | 1.9 | [0xb81d…28d7](https://devnode.telegraphprotocol.com/engine/v1/signal/0xb81d8ddeb09c9580b252805aa8c17c2c50317e5aa42873afe23140358bdf28d7) |
| Where does its mail go? | #7351 | To Microsoft's own Outlook service | 2.7 | [0x43a5…5f56](https://devnode.telegraphprotocol.com/engine/v1/signal/0x43a5399431acc0066622c834d615967e2169e8ff19f0ebf4402d46e42de55f56) |
| Can someone fake its email? | #7379 | Its records tell mail servers to reject forged mail | 2.0 | [0x2f83…a71c](https://devnode.telegraphprotocol.com/engine/v1/signal/0x2f83aa10c790a4de8da7e3fc0a07c4ca56b360bb379d1077cf93ed9e6c76a71c) |
| What did Microsoft last file with the SEC? | #7119 | A 10-Q on 28 October 2026, with revenue of $92.28 billion | 2.6 | [0x0a94…0f66](https://devnode.telegraphprotocol.com/engine/v1/signal/0x0a94e1fdf53da87ecf433943a73d6dbdeb9d7abed8e255395929ccb88b650f66) |

**What is happening to power in Sydney, and did a payment arrive?**

| Question | Miner | Answer | Seconds | Receipt |
|---|---|---|---|---|
| What does power cost in Sydney now? | #6895 | 84.37 AUD per MWh | 5.4 | [0xf580…1161](https://devnode.telegraphprotocol.com/engine/v1/signal/0xf5801ee7edcd89d15043393498a4a706796cadbfbf60fe96e774183da9831161) |
| Is there storm, fire, cyclone or flood risk in Sydney? | #7066 | LOW, 0.232 out of 1. Gusts up to about 60 km/h, one bushfire within 50 km, no cyclone or major flood listed near | 4.6 | [0x567f…6575](https://devnode.telegraphprotocol.com/engine/v1/signal/0x567f8c9f48108dc6966fdc62684d07f4521f66a8493e68ab05b842a13cd76575) |
| Did this payment go through? | #7370 | Yes, it succeeded in block 46147 on 7 August 2015 | 3.2 | [0xa527…a643](https://devnode.telegraphprotocol.com/engine/v1/signal/0xa5271d234b7b1ab88b764e82a051028b93efb3709aafc7273c14bedf4ce4a643) |

## What did not work

- **No price came back** when we let Telegraph choose the miner for the NYISO question. Nothing was charged.
- **"Miner not found"** for both miners in a run shortly before 16:13 UTC on 25 December. The tool answered HOLD and paid nothing. We had asked by name; it now asks by registration number.

## Not done yet

Exit Check (#7861) is still in Telegraph's own test, so it has not been asked through the MCP server.
