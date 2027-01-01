# Requests made through Telegraph's MCP server

These are real requests sent through Telegraph's own MCP server, with the result and the payment receipt for each.

| | |
|---|---|
| Server | `@telegraphprotocol/telegraph-protocol-mcp`, versions 2.4.4 and 2.4.5, over stdio |
| Network | Telegraph testnet (Ethereum Sepolia), paid in test USDC |
| Spending limit | $0.05 for one request |
| Who asked | Us. These are our own requests, not outside demand |
| Dates | 25 and 31 December 2026, and 1 January 2027 |

**Start with section 1.** It covers all eighteen miners, through a platform on Telegraph's Integrations page. The sections after it are earlier requests, newest first.

## 1. All eighteen miners, through LangChain

LangChain is one of the platforms on Telegraph's Integrations page. Sent on 31 December 2026 from 12:56 UTC with LangChain 1.7.0 and its MCP adapter. All sixteen questions were answered, at $0.01 each. [The full replies](../mcp/2026-12-31-langchain.md) and [the notebook](../mcp/ask-with-langchain.ipynb) are here.

| Question | Miner | Answer | Seconds | Receipt |
|---|---|---|---|---|
| Should I trade BRETT on Base? Is its volume real? | #7380 | Some signs, not enough to call it: one wallet made 38% of the volume in the pool it read | 6.7 | [0xfcbf…a7d8](https://devnode.telegraphprotocol.com/engine/v1/signal/0xfcbf6f224c05cb4446993ec4e1dfc5feb4f5538835068ac5a3b3d1276b21a7d8) |
| How many BRETT exist, and how many are burned? | #7378 | 9,999,997,544, of which 90,526,892 sit in burn addresses | 2.5 | [0x4e35…7dda](https://devnode.telegraphprotocol.com/engine/v1/signal/0x4e35733a4f647485f82b4d5eace849817cb924a518127f309ac9f100d5af7dda) |
| What does a transaction on Base cost now? | #7368 | 0.006 gwei, so a simple transfer costs about $0.0002 | 2.5 | [0x48e9…674a](https://devnode.telegraphprotocol.com/engine/v1/signal/0x48e9c20b1fbb6d9db0b09e03884f549df7f030f3cc4eaa848097aa715795674a) |
| What is ETH worth now? | #7360 | $1,637.20 | 3.1 | [0xbd9d…b234](https://devnode.telegraphprotocol.com/engine/v1/signal/0xbd9df3bd5f311a1394e22cc84fdf4c0ef77bd451579d4413311a17cb006eb234) |
| How much ETH is in the Base burn address? | #7371 | 4.63755 ETH | 2.3 | [0x8920…994d](https://devnode.telegraphprotocol.com/engine/v1/signal/0x8920da973e7399d1a734dbb1d8a4836f59043346af5c4fbbe4ed602a6ebb994d) |
| Did this payment go through? | #7370 | Yes, in block 46147 on 7 August 2015 | 3.5 | [0x613e…872a](https://devnode.telegraphprotocol.com/engine/v1/signal/0x613e48f6a721366adffb5cc24f19c011ea8f5617c815791a8715328bad7b872a) |
| Is the certificate of microsoft.com valid? | #7350 | Yes, until 17 March 2027 | 1.9 | [0x1b2c…8f05](https://devnode.telegraphprotocol.com/engine/v1/signal/0x1b2c0939ae85f8365edc91bf2e4c8f28515c080ad3cd02baefdbfed6208c8f05) |
| Where does its mail go? | #7351 | To Microsoft's own Outlook service | 1.9 | [0xc96a…dd2e](https://devnode.telegraphprotocol.com/engine/v1/signal/0xc96aa680832283d0a8f46172b07b5153526a592dc214b6f78f26ca866e1add2e) |
| Can someone fake its email? | #7379 | Its records tell mail servers to reject forged mail | 2.0 | [0x043b…ac44](https://devnode.telegraphprotocol.com/engine/v1/signal/0x043bc787e149887fd8a105e9c0780b6aa37bb65b900ac0f12cd1dcdc2fb5ac44) |
| What did Microsoft last file with the SEC? | #7119 | A 10-Q on 28 October 2026, with revenue of $92.28 billion | 2.9 | [0xcc3d…2e5f](https://devnode.telegraphprotocol.com/engine/v1/signal/0xcc3d72dbedb2668be7007027fcc87b0d1fbbf48c002554bd52e837c369cc2e5f) |
| What does power cost in Sydney now? | #6895 | 84.67 AUD per MWh | 6.0 | [0xcec4…847f](https://devnode.telegraphprotocol.com/engine/v1/signal/0xcec4834b574b5e4edc815e141576b7d8af3060d0f060e3e4d3e09790c6c4847f) |
| Is there storm, fire, cyclone or flood risk in Sydney? | #7066 | LOW, 0.234 out of 1. One bushfire within 50 km, no cyclone or major flood listed near | 5.6 | [0xa7b1…877d](https://devnode.telegraphprotocol.com/engine/v1/signal/0xa7b18bbbc0bdc61a662aefc4837899ae9f1ce696e29a894a450f8e7cb5c3877d) |
| What does power cost in western New York now? | #6129 | $36.45 per MWh | 3.3 | [0x9c57…12ea](https://devnode.telegraphprotocol.com/engine/v1/signal/0x9c57273a200dc3536cf0b8b9e4f7be83533eef5542ec32267b4d094e0abc12ea) |
| How long does a truck take from Lagos to Accra? | #6224 | About 10 h 52 min by truck, across 3 borders | 5.5 | [0x75a1…974b](https://devnode.telegraphprotocol.com/engine/v1/signal/0x75a1692ec8a2abc9acd94c94d79d3b381c8c86de3afc4e7c775865a650e4974b) |
| What does Bitcoin mining earn today? | #6354 | $25.41 per PH/s per day | 5.0 | [0xc27a…8320](https://devnode.telegraphprotocol.com/engine/v1/signal/0xc27a380392da046eefdb0320d3efa82e00e5f99861a9c2b1f34853a8715f8320) |
| Telegraph picks the miner: what is ETH worth now? | Telegraph chose | $1,637.15, from another builder's miner (#7129) | 19.9 | [0x3138…f67f](https://devnode.telegraphprotocol.com/engine/v1/signal/0x3138ab1ce70f5ac34916ab69530ffe605d163caf9d651ebda9abc2e34768f67f) |

**The three newest miners.** Exit Check, Temperature now and Sensor check went live after that run. They were asked the same way on 1 January 2027 at 11:01 UTC, at $0.01 each. [The full replies](../mcp/2027-01-01-langchain.md) and [the notebook](../mcp/ask-three-newest.ipynb).

| Question | Miner | Answer | Seconds | Receipt |
|---|---|---|---|---|
| What do I get back if I sell 50 ETH into the WETH/USDC pool on Base? | #7861 | About 80,536 USDC for $80,790 of WETH, after the pool fee and slippage | 5.9 | [0x4a31…4b8d](https://devnode.telegraphprotocol.com/engine/v1/signal/0x4a314c8cb1eb54612934b838e4ea1b614208f035ef6a848ef649ff126a334b8d) |
| What did this wallet hold at block 23,000,000? | #7861 | 4.7796 ETH | 3.0 | [0x6c49…dfad](https://devnode.telegraphprotocol.com/engine/v1/signal/0x6c492496de4617f820d28044d1ebc333bec705d5de2d5c80b00f0ef7af1ddfad) |
| Is this US routing number valid? | #7861 | Yes, it belongs to JPMorgan Chase | 2.7 | [0x2481…7a58](https://devnode.telegraphprotocol.com/engine/v1/signal/0x24819d9a476b658698db52803b7603ec967dde28d4d96ed867289faea8f67a58) |
| How hot is it in Lagos now? | #7937 | 28.3°C, from one source: no airport nearby had reported, and it said so | 7.6 | [0x7eb9…e5ca](https://devnode.telegraphprotocol.com/engine/v1/signal/0x7eb97897dc1294f2d4b2ef0a35d4b47caddd523b078bfe267b22e5dca272e5ca) |
| Can I trust this cold room sensor, stuck at 4.0°C for 9 hours? | #7938 | No, it looks frozen | 3.2 | [0xb4bb…c4fa](https://devnode.telegraphprotocol.com/engine/v1/signal/0xb4bbee4669327bb0d06bf6cad04aa53c1952eaa42542672b1ba38858ffd0c4fa) |
| Is NOAA buoy 44013 still reporting? | #7938 | Yes, its last message was 23 minutes old | 2.2 | [0x9619…77ce](https://devnode.telegraphprotocol.com/engine/v1/signal/0x9619c11bbe8f42ec50ef51240ac1c93530f2aadabaac78d69640677d19a677ce) |

**An independent check.** For the last question on 31 December Telegraph picked the miner itself, and it chose another builder's. Its ETH price was within 5 cents of ours.

**A weakness this run showed us.** An hour earlier the wash trading miner had found no clear sign on BRETT. Two pools had almost the same volume, and it read a different one each time. It now reads the one with the most money in it when volumes are close, and says how much of the token's volume that pool carries.

## 2. Three everyday decisions, twelve of our miners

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

## 3. Should a Bitcoin mining site run or pause? (Mission 12)

The tool buys a Bitcoin hashprice and a grid power price, then answers RUN, PAUSE or HOLD. [How it works, and a run you can repeat without a key](mission-12/README.md).

| Run | Bought | Answer | Cost | Receipt |
|---|---|---|---|---|
| 25 Dec 2026, 07:48 UTC | Hashprice, #6354 | $23.29 per PH/s per day | $0.01 | [0xe2eb…8cdd](https://devnode.telegraphprotocol.com/engine/v1/signal/0xe2ebaec7dac6e728821daeb2daa13547c2f0927393f195bfca39f4be13598cdd) |
| | NYISO WEST power, #6129 | $1.16 per MWh | $0.01 | [0x3776…d997](https://devnode.telegraphprotocol.com/engine/v1/signal/0x377666264df3aeaba0c58799fe5aca15fb092c1bccc86eb676caf5a790a4d997) |
| 25 Dec 2026, 16:13 UTC | Hashprice, #6354 | $23.24 per PH/s per day | $0.01 | [0xe072…73ed](https://devnode.telegraphprotocol.com/engine/v1/signal/0xe072823664604cbf2ead7f228ce8c29d96f32c462417e82b1dbedf28f13273ed) |
| | NYISO WEST power, #6129 | $12.50 per MWh | $0.01 | [0x5fbc…c851](https://devnode.telegraphprotocol.com/engine/v1/signal/0x5fbc223e8b0aafa66b98e2dfbe209516d355626e33d440148acbd686419fc851) |

Both runs answered **RUN**.

## 4. What happened to Woolworths, and is there a storm or fire near the grid? (Cascade)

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

- **No price came back** when we let Telegraph choose the miner for the NYISO question on 25 December. Nothing was charged. The same kind of request worked for the ETH price on 31 December.
- **"Miner not found"** for both miners in a run shortly before 16:13 UTC on 25 December. The tool answered HOLD and paid nothing. We had asked by name; it now asks by registration number.
- **No receipt** for a security question on 1 January, when we let Telegraph choose the miner. An answer came back, but it named no miner and cost nothing, so we do not count it as a paid request.
