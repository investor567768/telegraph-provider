# Exit Check

Says what you really get back if you sell this much: the money that reaches you after slippage and fees, from the pool's own contract. It also answers what a wallet held at a past block, and whether a payment number (card prefix, US routing number, IBAN, SWIFT) is valid.

**[Try it](https://telegraph-provider.vercel.app/#miner/exit-check)**, no key or sign-in. Telegraph miner **#7861**, new in Part 2. Everything here is on Telegraph's testnet.

| | |
|---|---|
| Intents | `LIQUIDITY_DEPTH_VERIFY_GENERAL`<br>`ONCHAIN_METRIC_VERIFY_GENERAL`<br>`PAYMENT_METHOD_VERIFY_GENERAL` |
| Telegraph's entry test, answers that passed | 4 of 5 on liquidity depth, 3 of 4 on past balances, 3 of 5 on payment numbers ([its public record](https://devnode.telegraphprotocol.com/api/miners/7861)) |
| Price | $0.01 for each answer, in test USDC |
| Reads | The pool's contract, The exchange's quoter, Servers that keep old blocks, Checksum rules, Card issuer list ([terms](../../docs/sources.md)) |
| Cost to serve | No paid data source and no language model |
| Version and licence | 1.0.0, [MIT](../../LICENSE) |
| Uptime | [Asked every 30 minutes, failures included](https://github.com/investor567768/telegraph-provider/tree/uptime#readme) |
| Missions | Exchange, Stablecoin, Institutional Markets, Asset Management, Web3 Native and DeFi (listed in the organisers' catalogue) |

## Ask it

- 50 ETH on Base: [free preview](https://telegraph-provider.vercel.app/api/exit-check?question=What+do+I+get+back+if+I+sell+50+ETH+into+the+WETH%2FUSDC+pool+on+Base%3F)
- vitalik.eth's address, block 23,000,000: [free preview](https://telegraph-provider.vercel.app/api/balance-at-block?question=What+was+the+ETH+balance+of+0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045+at+block+23000000+on+Ethereum%3F)
- A card prefix and a routing number: [free preview](https://telegraph-provider.vercel.app/api/payment-number?question=Is+BIN+411111+a+valid+Visa%2C+and+is+routing+number+021000021+valid%3F)

Through Telegraph, call `telegraph_ask_miner` on its MCP server with miner `7861`.

## How good is it?

Three Intents are claimed, the three that passed. Swap routes and token holders did not go live and are not claimed.

## Paid requests, with receipts

Through Telegraph's MCP server on 1 January 2027, at $0.01 each ([all requests](../../docs/mcp-evidence.md)).

| Question | Answer | Seconds | Receipt |
|---|---|---|---|
| What do I get back if I sell 50 ETH into the WETH/USDC pool on Base? | About 80,536 USDC for $80,790 of WETH, after the pool fee and slippage | 5.9 | [0x4a31…4b8d](https://devnode.telegraphprotocol.com/engine/v1/signal/0x4a314c8cb1eb54612934b838e4ea1b614208f035ef6a848ef649ff126a334b8d) |
| What did this wallet hold at block 23,000,000? | 4.7796 ETH | 3.0 | [0x6c49…dfad](https://devnode.telegraphprotocol.com/engine/v1/signal/0x6c492496de4617f820d28044d1ebc333bec705d5de2d5c80b00f0ef7af1ddfad) |
| Is this US routing number valid? | Yes, it belongs to JPMorgan Chase | 2.7 | [0x2481…7a58](https://devnode.telegraphprotocol.com/engine/v1/signal/0x24819d9a476b658698db52803b7603ec967dde28d4d96ed867289faea8f67a58) |

## What it will not do

It does not say whether a token blocks selling, and cannot say whether a bank account is open. Never send it a full card number. In Part 1 we also gave Telegraph two truth sources for liquidity depth, before this miner existed.

## Code

- Registration file: [miner-exit-check.yaml](../../miner-exit-check.yaml)
- Code: [lib/exit-facts.js](../../lib/exit-facts.js), [lib/depth-facts.js](../../lib/depth-facts.js), [lib/money-facts.js](../../lib/money-facts.js)
- Tests: [exit-facts](../../test/exit-facts.test.js), [depth-facts](../../test/depth-facts.test.js), [depth-words](../../test/depth-words.test.js), [money-facts](../../test/money-facts.test.js). Run them all with `npm test`.

[All miners](../../README.md) · [Judges' guide](../../JUDGES.md)
