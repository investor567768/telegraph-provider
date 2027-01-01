# Data sources and their terms

What each Part 2 miner reads, and what the source's own terms say. Terms were read on 27 December 2026, and for the two newest miners on 1 January 2027. This is our reading, not legal advice.

| Used by | Source | Terms |
|---|---|---|
| Website certificate | The website's own server | The certificate it shows to every visitor |
| DNS record, email security | [Google Public DNS](https://developers.google.com/speed/public-dns), [Cloudflare DNS](https://developers.cloudflare.com/1.1.1.1/) | Public resolvers. The records belong to the domains |
| Crypto price, network fee in dollars, hashprice backup | [Chainlink price feeds](https://docs.chain.link/data-feeds) | Read from public contracts on the blockchain. The address list is from Chainlink's own package, MIT licence |
| Crypto price, wash trading, Last One Out | [DexScreener](https://docs.dexscreener.com/api/api-terms-and-conditions) | Commercial use allowed. Not for a competing product, and access to its API may not be passed on |
| Crypto price, supply of a network's own coin | [CoinGecko](https://www.coingecko.com/en/api_terms), **Powered by CoinGecko API** | Products built on it may charge. Credit required. Access to its API may not be resold |
| Wash trading | [GeckoTerminal](https://www.geckoterminal.com), **Powered by GeckoTerminal** | Same terms as CoinGecko. Credit required |
| Last One Out | [GoPlus Security](https://gopluslabs.io/en/security-api) | Described by GoPlus as open and licence-free |
| Last One Out | [RugCheck](https://rugcheck.xyz) | Public address, no key. **We found no published terms for it** |
| Network fee, transactions, balances, supply, wash trading | Public blockchain servers: the networks' own, [PublicNode](https://www.publicnode.com), [dRPC](https://drpc.org), [1RPC](https://www.1rpc.io) | Public blockchain data. Free servers with their own rate limits |
| Bitcoin fee, transactions, balances, hashprice | [mempool.space](https://mempool.space/docs/api), [Blockstream](https://blockstream.info) | Public blockchain data. Both limit free use, and Blockstream describes its free tier as meant for individual use and development |
| Temperature now, sensor check | [Aviation Weather Center](https://aviationweather.gov/data/api/), airport reports | US National Weather Service. Its [terms](https://www.weather.gov/disclaimer) put its information in the public domain |
| Temperature now | [MET Norway](https://api.met.no/) | CC BY 4.0. Commercial use allowed with credit |
| Sensor check | [NOAA National Data Buoy Center](https://www.ndbc.noaa.gov), [USGS Water Services](https://waterservices.usgs.gov) | US government data. Only looked up when the question names a public station |
| SEC filings | [SEC EDGAR](https://www.sec.gov) | US government public records |
| Australian grid, storms, fires | Listed with licences in [cascade-grid.md](cascade-grid.md#sources-and-licence) | |

## Before charging real money

Everything here runs on a testnet, paid in test USDC. Before mainnet we would replace the free blockchain servers and the Bitcoin sources with paid plans or our own nodes, take a CoinGecko plan that includes a commercial licence (its terms let products built on it charge, but its price list does not give the free plan that licence), and ask RugCheck for permission.

## What we changed

On 27 December we stopped using CoinPaprika, DefiLlama, Kraken and Coinbase prices. The first three limit free or commercial use, and we could not open Coinbase's terms to check. The registration of the crypto price miner (#7360) was written before that change, so its description on Telegraph still names those four. Its answers come from Chainlink, DexScreener and CoinGecko, and each answer names the sources it used. Telegraph does not let us register the same address twice, and replacing the registration would mean taking down a miner that has passed its test.

## The code

It uses Node's own libraries. The place-name lists come from the npm packages `all-the-cities` and `cities.json`.

**Exit Check** reads each pool's own contract through the public servers listed above, and works sales out with the quoter contracts that Uniswap and PancakeSwap publish on each network. DexScreener is used to find a pool by its address or its pair.

Its other four topics use: Blockscout and GoPlus (holder counts), RugCheck (holders on Solana), public servers that keep older blocks (past balances), and [binlist-data](https://github.com/iannuttall/binlist-data) by Ian Nuttall, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (the bank behind a card prefix; we kept the issuer, country and type and packed them into one small file). It is read from our own copy, so no card digits are sent anywhere, and replies hide the middle digits.

For a question about an exchange's order book, Binance's own public market data (data-api.binance.vision) is read.

The app's lettering is Sofia Sans Extra Condensed and Geist, both under the SIL Open Font License.
