// Offline: every public server is faked here. Expected answers were written before the code was run against them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { keccak256, checksum, namehash } from '../lib/keccak.js';
import { CHAINS, TOKENS, findChain, readSymbol, readCoin, exact, textOf, readAddress, cryptoPrice, gasPrice, transaction, balance, supply, askAll, chainlink, priceOf, Upstream } from '../lib/chain-facts.js';
import { email } from '../lib/email-facts.js';
import { FEEDS } from '../lib/chainlink-feeds.js';
import handler from '../api/web-facts.js';

const word = n => BigInt(n).toString(16).padStart(64, '0'), hex = n => '0x' + BigInt(n).toString(16);
const str = s => '0x' + word(32) + word(s.length) + Buffer.from(s).toString('hex').padEnd(64, '0');
const ok = body => ({ ok: true, status: 200, json: async () => body, text: async () => String(body) }), no = status => ({ ok: false, status, json: async () => ({}), text: async () => '' });
// world: { rpc(host, method, params) -> result | Error, web: { 'part of url': body | status } }
function world({ rpc = () => new Error('down'), web = {} }) {
  const seen = [];
  globalThis.fetch = async (url, o = {}) => {
    seen.push(String(url));
    if (o.method === 'POST') { const { method, params } = JSON.parse(o.body), r = await rpc(new URL(url).hostname, method, params); return r instanceof Error ? ok({ error: { message: r.message } }) : ok({ jsonrpc: '2.0', id: 1, result: r }); }
    const k = Object.keys(web).find(k => String(url).includes(k)), v = k === undefined ? 404 : web[k]; return typeof v === 'number' && v >= 400 && v < 600 ? no(v) : ok(v);
  };
  return seen;
}
const POOL = (at, price, usd = 1e6) => ({ pairs: [{ baseToken: { address: at }, priceUsd: String(price), liquidity: { usd } }] });
const PRICES = (n, more = {}) => ({ 'coins/markets': [{ name: 'Coin', current_price: n, total_supply: 1000, circulating_supply: 900, last_updated: new Date().toISOString() }], ...Object.fromEntries([TOKENS.ethereum.WETH, TOKENS.ethereum.WBTC, 'So11111111111111111111111111111111111111112'].map(a => ['dex/tokens/' + a, POOL(a, n)])), ...more });
// A Chainlink contract: its name, 8 decimals and its latest round. `age` is in seconds.
const feed = (price, { age = 60, name } = {}) => (h, m, p) => {
  if (m !== 'eth_call') return new Error('no'); const [sym] = Object.entries(FEEDS).find(([, f]) => Object.values(f).includes(p[0].to.toLowerCase())) || []; if (!sym) return new Error('no');
  if (p[0].data === '0x7284e416') return str(name || `${sym} / USD`); if (p[0].data === '0x313ce567') return hex(8);
  const at = Math.floor(Date.now() / 1000) - age; return '0x' + [1, Math.round(price * 1e8), at, at, 1].map(word).join('');
};
const A = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed', B = '0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359', H = '0x' + 'ab'.repeat(32);

test('hashing matches published values', () => {
  assert.equal(keccak256('').toString('hex'), 'c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470');
  assert.equal(keccak256('a'.repeat(200)).length, 32); assert.equal(checksum(A.toLowerCase()), A); assert.equal(checksum(B.toLowerCase()), B);
  assert.equal(namehash('eth'), '0x93cdeb708b7545dc668eb9280176169d1c33cfd8ed6f04690a0bcc88a93fc4ae'); assert.equal(namehash('foo.eth'), '0xde9b09fd7c5f901e23a3f19fecc54828e9c848539801e86591bd9801b019f84f');
});
test('every listed token address passes its checksum', () => { for (const [c, t] of Object.entries(TOKENS)) if (c !== 'solana') for (const a of Object.values(t)) assert.equal(checksum(a), a); });
test('networks are recognised, and look-alikes are not', () => {
  for (const [q, k] of [['Ethereum', 'ethereum'], ['Base mainnet', 'base'], ['mainnet', 'ethereum'], ['BNB Chain', 'bsc'], ['Celo', 'celo'], ['42220', 'celo'], ['10', 'optimism'], ['Arbitrum One', 'arbitrum'], ['solana', 'solana'], ['Bitcoin', 'bitcoin'], ['gas on Polygon PoS', 'polygon'], ['linea', 'linea'], ['Gnosis Chain', 'gnosis'], ['0xa4b1', 'arbitrum'], ['0x1', 'ethereum']]) assert.equal(findChain(q)?.key, k, q);
  for (const q of ['Ethereum Classic', 'Arbitrum Nova', 'Polygon zkEVM', 'Base Sepolia', 'Bitcoin Cash', 'Tron', 'banana', '']) assert.equal(findChain(q), null, q);
});
test('coin names are read from a question', () => {
  for (const [q, s] of [['BTC', 'BTC'], ['What is the current price of Ethereum (ETH) in USD?', 'ETH'], ['bitcoin', 'BTC'], ['BTC-USD', 'BTC'], ['SOL/USDT', 'SOL'], ['Bitcoin Cash', 'BCH'], ['BNB', 'BNB'], ['MATIC', 'POL'], ['price of USDC in USD', 'USDC'], ['$PEPE', 'PEPE'], ['Dogecoin', 'DOGE']]) assert.equal(readSymbol(q), s, q);
  assert.equal(readSymbol(''), null); assert.equal(readSymbol('hello there friend'), null);
});
test('a coin whose name contains another coin is not taken for it', () => {
  for (const [q, s] of [['Ethereum Classic', 'ETC'], ['price of Ethereum Classic in USD', 'ETC'], ['Bitcoin SV', 'BSV'], ['Bitcoin Gold', 'BTG'], ['Wrapped Bitcoin', 'WBTC'], ['Wrapped Ether (WETH)', 'WETH'], ['Lido Staked Ether', 'STETH'], ['Ethereum Name Service', 'ENS'], ['Shiba Inu', 'SHIB'], ['USD Coin', 'USDC'], ['Tron TRX', 'TRX'], ['near protocol', 'NEAR'], ['BTC/ETH', 'BTC'], ['ETH in EUR', 'ETH'], ['How much is one XRP worth in dollars', 'XRP'], ['What is the price of Bitcoin right now?', 'BTC'], ['PEPE token supply', 'PEPE'], ['How many LINK exist?', 'LINK']]) assert.equal(readSymbol(q), s, q);
  for (const [q, n] of [['Ethereum Fantasy Coin', 'ETHEREUM FANTASY'], ['dog wif hat', 'DOG WIF HAT'], ['First Digital USD', 'FIRST DIGITAL']]) assert.equal(readCoin(q).name, n, q);
});
test('price: an unlisted name is looked up by its full name, and never guessed', async () => {
  const market = (name, n) => [{ name, current_price: n, last_updated: new Date().toISOString() }], web = { '/search': { coins: [{ id: 'ethereum', symbol: 'ETH', name: 'Ethereum', market_cap_rank: 2 }, { id: 'inj', symbol: 'INJ', name: 'Injective Protocol', market_cap_rank: 60 }] }, 'ids=inj': market('Injective', 20) };
  const seen = world({ web }); const a = await cryptoPrice('Injective'); assert.deepEqual([a.symbol, a.price_usd], ['INJ', 20]); assert.ok(seen.some(u => u.includes('ids=inj')));
  world({ web: { '/search': { coins: [{ id: 'zed', symbol: 'ZD', name: 'Zedcoin Network', market_cap_rank: 60 }] }, 'ids=zed': market('Zedcoin Network', 3) } }); assert.equal((await cryptoPrice('Zedcoin')).price_usd, 3, 'an ending such as Network does not matter');
  world({ web }); const b = await cryptoPrice('Ethereum Fantasy Coin'); assert.equal(b.price_usd, null); assert.match(b.answer, /could not tell which coin/);
  world({ rpc: feed(20), web: { '/search': { coins: [{ id: 'foo', symbol: 'INJ', name: 'Foo Fantasy', market_cap_rank: 900 }] }, 'coins/markets': 429 } }); await assert.rejects(cryptoPrice('Foo Fantasy'), Upstream, 'a ticker shared with another coin is not enough');
});
test('amounts keep every digit', () => { assert.equal(exact(1n, 18), '0.000000000000000001'); assert.equal(exact(1500000n, 6), '1.5'); assert.equal(exact(0n, 18), '0'); assert.equal(exact(42n, 0), '42'); assert.equal(textOf(str('USDC')), 'USDC'); assert.equal(textOf('0x' + Buffer.from('MKR').toString('hex').padEnd(64, '0')), 'MKR'); assert.equal(textOf('0x'), ''); });
test('a mistyped address is refused', () => { assert.deepEqual(readAddress(A), { ok: A }); assert.deepEqual(readAddress(A.toLowerCase()), { ok: A }); assert.ok(readAddress(A.replace('5aA', '5AA')).bad); assert.equal(readAddress('0x1234'), null); assert.equal(readAddress(H), null); });

test('price: the middle of three sources, and one far away is left out', async () => {
  world({ rpc: feed(100), web: PRICES(100) }); const a = await cryptoPrice('BTC'); assert.equal(a.price_usd, 100); assert.equal(a.sources_used, 3); assert.equal(Object.keys(a)[0], 'price_usd'); assert.match(a.source, /Powered by CoinGecko API/); assert.deepEqual(Object.keys(a.feed_prices), ['Chainlink', 'DexScreener', 'CoinGecko']);
  world({ rpc: feed(140), web: PRICES(100) }); const b = await cryptoPrice('Ethereum'); assert.equal(b.price_usd, 100); assert.match(b.answer, /Left out.*Chainlink/);
  world({ rpc: feed(100), web: {} }); const c = await cryptoPrice('BTC'); assert.equal(c.price_usd, 100); assert.equal(c.sources_used, 1); assert.doesNotMatch(c.source, /CoinGecko/, 'only a source that was used is credited');
});
test('price: a stopped feed, a feed with another name and a shallow pool are not used', async () => {
  world({ rpc: feed(100, { age: 100000 }) }); await assert.rejects(chainlink('BTC')); world({ rpc: feed(100, { name: 'EUR / USD' }) }); await assert.rejects(chainlink('BTC')); world({ rpc: feed(-1) }); await assert.rejects(chainlink('BTC'));
  world({ rpc: feed(0.5, { name: 'MATIC / USD' }) }); assert.equal((await chainlink('POL')).price, 0.5);
  world({ web: { dex: POOL(TOKENS.ethereum.WBTC, 5, 1000) } }); assert.equal((await priceOf('BTC')).price, undefined);
  world({ web: { dex: POOL(A, 5) } }); assert.equal((await priceOf('BTC')).price, undefined, 'another token is never read');
  world({ web: { 'coins/markets': [{ name: 'Coin', current_price: 9, last_updated: '2026-01-01T00:00:00Z' }] } }); assert.equal((await priceOf('BTC')).price, undefined, 'an old price is not used');
});
test('price: every feed address is well formed and on a network we read', () => { for (const [s, f] of Object.entries(FEEDS)) { assert.match(s, /^[A-Z0-9]+$/); for (const [c, a] of Object.entries(f)) { assert.ok(CHAINS.some(x => x.key === c && x.evm), c); assert.match(a, /^0x[0-9a-f]{40}$/); } } });
test('price: two coins with one ticker, an unknown coin, and all sources down are three different answers', async () => {
  const market = n => [{ name: 'Zed', current_price: n, last_updated: new Date().toISOString() }];
  world({ rpc: feed(5), web: { '/search': { coins: [{ id: 'x', symbol: 'INJ', name: 'Zed', market_cap_rank: 9 }] }, 'coins/markets': market(0.01) } }); const two = await cryptoPrice('INJ'); assert.equal(two.price_usd, null); assert.match(two.answer, /share that ticker/);
  world({ web: { '/search': { coins: [] } } }); assert.equal((await cryptoPrice('QQQQ')).price_usd, null);
  world({ web: { 'api.': 503 } }); await assert.rejects(cryptoPrice('BTC'), Upstream);
});
test('price: a tiny price keeps its digits', async () => { world({ web: { '/search': { coins: [{ id: 'pepe', symbol: 'PEPE', name: 'Pepe', market_cap_rank: 30 }] }, 'coins/markets': [{ name: 'Pepe', current_price: 0.0000071234, last_updated: new Date().toISOString() }] } }); const a = await cryptoPrice('PEPE'); assert.equal(a.price_usd, 0.0000071234); assert.match(a.answer, /\$0\.0000071234/); });

const gasRpc = (g, b = 100) => (h, m) => m === 'eth_gasPrice' ? hex(typeof g === 'function' ? g(h) : g) : { number: hex(b), baseFeePerGas: hex(5e8) };
test('gas: price, fee in dollars and agreement', async () => {
  world({ rpc: gasRpc(1e9), web: PRICES(2000) }); const a = await gasPrice('Ethereum'); assert.equal(a.gas_price_gwei, 1); assert.equal(a.chain, 'Ethereum'); assert.equal(a.transfer_fee_usd, 0.042); assert.equal(a.base_fee_gwei, 0.5); assert.equal(a.servers_agree, true); assert.equal(a.block_number, 100);
  world({ rpc: gasRpc(h => h.includes('drpc') ? 3e9 : 1e9), web: {} }); const b = await gasPrice('celo'); assert.ok(b.gas_price_gwei >= 1 && b.gas_price_gwei <= 3); assert.equal(b.transfer_fee_usd, null);
});
test('gas: Bitcoin and Solana are answered in their own units, never as gwei', async () => {
  world({ web: PRICES(100000, { 'mempool.space/api/v1/fees': { halfHourFee: 4 }, 'blockstream.info': { 3: 4 } }) }); const b = await gasPrice('bitcoin'); assert.equal(b.gas_price_gwei, null); assert.equal(b.fee_rate, 4); assert.equal(b.fee_unit, 'sat/vB'); assert.equal(b.transfer_fee_usd, 0.564);
  world({ rpc: () => [{ slot: 1, prioritizationFee: 0 }], web: PRICES(100) }); const s = await gasPrice('Solana'); assert.equal(s.fee_unit, 'lamports per signature'); assert.equal(s.transfer_fee_usd, 0.0005);
});
test('gas: Bitcoin servers that differ are both shown', async () => { world({ web: { 'mempool.space/api/v1/fees': { halfHourFee: 1 }, 'blockstream.info': { 3: 0.174 } } }); const a = await gasPrice('bitcoin'); assert.equal(a.servers_agree, false); assert.match(a.answer, /mempool\.space 1.*0\.174.*middle/s); });
test('gas: unknown network and dead servers', async () => { world({}); assert.match((await gasPrice('Tron')).answer, /not a network we read/); await assert.rejects(gasPrice('base'), Upstream); });

const tx = (o = {}) => ({ from: A.toLowerCase(), to: B.toLowerCase(), value: hex(15n * 10n ** 17n), blockNumber: hex(500), input: '0x', ...o }), rcpt = (o = {}) => ({ status: '0x1', gasUsed: hex(21000), effectiveGasPrice: hex(1e9), contractAddress: null, ...o });
const txRpc = (t, r = rcpt(), only = null) => (h, m, p) => m === 'eth_getTransactionByHash' ? (only && !h.includes(only) ? null : t) : m === 'eth_getTransactionReceipt' ? r : m === 'eth_call' ? (p[0].data === '0x95d89b41' ? str('USDC') : '0x' + word(6)) : null;
test('tx: confirmed, failed, pending', async () => {
  world({ rpc: txRpc(tx()) }); const a = await transaction(H, 'ethereum'); assert.deepEqual([a.status, a.from, a.to, a.block_number, a.value_eth, a.fee_paid, a.servers_agree], ['confirmed', A, B, 500, 1.5, '0.000021', true]);
  world({ rpc: txRpc(tx(), rcpt({ status: '0x0' })) }); const f = await transaction(H, 'base'); assert.equal(f.status, 'failed'); assert.match(f.answer, /nothing was transferred/);
  world({ rpc: txRpc(tx({ blockNumber: null }), null) }); assert.equal((await transaction(H, 'celo')).status, 'pending');
  world({ rpc: txRpc(tx(), rcpt({ status: undefined })) }); assert.match((await transaction(H, 'ethereum')).answer, /no success flag/);
});
test('tx: a token transfer is described as one', async () => { world({ rpc: txRpc(tx({ value: '0x0', input: '0xa9059cbb' + B.slice(2).toLowerCase().padStart(64, '0') + word(2500000) })) }); const a = await transaction(H, 'base'); assert.deepEqual([a.token_transfer.symbol, a.token_transfer.amount, a.token_transfer.to], ['USDC', '2.5', B]); assert.match(a.answer, /transfer of 2\.5 USDC/); });
test('tx: a contract creation has no recipient', async () => { world({ rpc: txRpc(tx({ to: null, input: '0x60' }), rcpt({ contractAddress: B })) }); const a = await transaction(H, 'ethereum'); assert.equal(a.to, null); assert.match(a.answer, new RegExp(`creation of contract ${B}`)); });
test('tx: with no network named, every network is searched', async () => { world({ rpc: txRpc(tx(), rcpt(), 'celo') }); const a = await transaction(H); assert.equal(a.chain, 'Celo'); assert.equal(a.status, 'confirmed'); });
test('tx: not found, one server behind, no receipt, and not a hash', async () => {
  world({ rpc: () => null }); assert.equal((await transaction(H, 'ethereum')).status, 'not_found'); assert.equal((await transaction(H)).status, 'not_found');
  world({ rpc: txRpc(tx(), rcpt(), '1rpc') }); assert.equal((await transaction(H, 'ethereum')).status, 'confirmed');
  world({ rpc: (h, m) => m === 'eth_getTransactionByHash' ? tx() : new Error('needs a paid plan') }); await assert.rejects(transaction(H, 'arbitrum'), Upstream);
  world({}); assert.match((await transaction('0x1234', 'ethereum')).answer, /not a transaction hash/); assert.match((await transaction(H, 'tron')).answer, /not a network we read/); await assert.rejects(transaction(H, 'base'), Upstream);
});
test('tx: Bitcoin', async () => {
  const t = { status: { confirmed: true, block_height: 9 }, fee: 200, vin: [{ prevout: { scriptpubkey_address: 'bc1qfrom' } }], vout: [{ value: 5000, scriptpubkey_address: '1To' }, { value: 1000, scriptpubkey_address: '1Change' }] };
  world({ web: { [`/tx/${'cd'.repeat(32)}`]: t } }); const a = await transaction('cd'.repeat(32)); assert.deepEqual([a.status, a.chain, a.from, a.to, a.block_number, a.value_exact, a.value_eth], ['confirmed', 'Bitcoin', 'bc1qfrom', '1To', 9, '0.00006', null]); assert.match(a.answer, /may include change/);
});
test('tx: Solana', async () => { const sig = '5'.repeat(88); world({ rpc: () => ({ slot: 7, meta: { err: null, fee: 5000 }, transaction: { message: { accountKeys: [{ pubkey: 'Payer' }], instructions: [{ program: 'system', parsed: { type: 'transfer', info: { lamports: 2e9, source: 'Payer', destination: 'Dest' } } }] } } }) }); const a = await transaction(sig, 'solana'); assert.deepEqual([a.status, a.from, a.to, a.block_number, a.value_exact], ['confirmed', 'Payer', 'Dest', 7, '2']); });

const balRpc = ({ native = 10n ** 18n, held = 5000000n, symbol = 'USDC', dec = 6 } = {}) => (h, m, p) => m === 'eth_getBalance' ? hex(native) : m === 'eth_blockNumber' ? hex(77) : m === 'eth_call' ? ({ '0x95d89b41': str(symbol), '0x313ce567': '0x' + word(dec), '0x18160ddd': '0x' + word(9000000) }[p[0].data] ?? '0x' + word(held)) : null;
test('balance: the coin, a token by name, a token by contract', async () => {
  world({ rpc: balRpc() }); const a = await balance(A, 'celo'); assert.deepEqual([a.address, a.chain, a.balance, a.token_symbol, a.block_number], [A, 'Celo', 1, 'CELO', 77]);
  assert.equal((await balance(A)).chain, 'Ethereum'); assert.equal((await balance(A, 'base', 'ETH')).token_symbol, 'ETH');
  const t = await balance(A, 'base', 'USDC'); assert.deepEqual([t.balance, t.token_symbol, t.token_contract], [5, 'USDC', TOKENS.base.USDC]);
  assert.equal((await balance(A, 'base', TOKENS.base.USDC)).balance, 5);
});
test('balance: no figure when the contract is not the token, is no token, or the request makes no sense', async () => {
  world({ rpc: balRpc({ symbol: 'FAKE' }) }); assert.match((await balance(A, 'base', 'USDC')).answer, /calls itself FAKE/);
  world({ rpc: (h, m) => m === 'eth_call' ? new Error('execution reverted') : hex(1) }); assert.match((await balance(A, 'base', B)).answer, /not a token contract/);
  for (const [a, c, t, w] of [['bob', 'ethereum', '', /no wallet address/], [A.replace('5aA', '5AA'), 'ethereum', '', /typing mistake/], [A, 'tron', '', /not a network/], [A, 'bitcoin', '', /does not belong to Bitcoin/], [A, 'base', 'BANANA', /do not know the token/]]) { const r = await balance(a, c, t); assert.equal(r.balance, null); assert.match(r.answer, w); }
  world({}); await assert.rejects(balance(A, 'base'), Upstream);
});
test('balance: an ENS name is resolved, and one that points nowhere says so', async () => {
  const names = (addr) => (h, m, p) => m === 'eth_call' && p[0].data.startsWith('0x0178b8bf') ? '0x' + B.slice(2).padStart(64, '0') : m === 'eth_call' ? '0x' + addr.padStart(64, '0') : balRpc()(h, m, p);
  world({ rpc: names(A.slice(2).toLowerCase()) }); const a = await balance('Someone.eth', 'ethereum'); assert.equal(a.address, A); assert.equal(a.ens_name, 'someone.eth');
  world({ rpc: names('0') }); assert.match((await balance('nobody.eth')).answer, /does not point to an address/);
});
test('balance: Bitcoin and Solana', async () => {
  world({ web: { '/address/': { chain_stats: { funded_txo_sum: 5000, spent_txo_sum: 2000 } } } }); const b = await balance('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa'); assert.deepEqual([b.chain, b.balance_exact, b.token_symbol], ['Bitcoin', '0.00003', 'BTC']);
  const w = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM'; world({ rpc: (h, m) => m === 'getBalance' ? { value: 1500000000, context: { slot: 4 } } : { value: [], context: { slot: 4 } } }); assert.equal((await balance(w)).balance, 1.5); assert.equal((await balance(w, 'solana', 'USDC')).balance, 0);
});
test('supply: a token, its burned part, by name or contract, on any network', async () => {
  world({ rpc: balRpc({ held: 1000000n }) }); const a = await supply('USDC on Base'); assert.deepEqual([a.total_supply, a.chain, a.burnt_balance, a.supply_not_burnt, a.token_contract], [9, 'Base', 2, 7, TOKENS.base.USDC]); assert.equal(Object.keys(a)[0], 'total_supply');
  assert.equal((await supply('USDC')).chain, 'Ethereum'); assert.equal((await supply('USDC', 'celo')).chain, 'Celo'); assert.equal((await supply(`${TOKENS.celo.USDC} on Celo`)).chain, 'Celo');
  world({ rpc: balRpc({ symbol: 'AERO', dec: 0 }) }); assert.equal((await supply('AERO')).chain, 'Base', 'a token we know on one network only');
  world({ rpc: balRpc({ symbol: 'FAKE' }) }); assert.equal((await supply('USDT on Base')).total_supply, null); assert.match((await supply('USDC on Base')).answer, /calls itself FAKE/);
});
test('a bridged token is not taken for the original', async () => {
  world({ rpc: balRpc({ symbol: 'USDC', held: 0n }) });
  for (const q of ['USDC.e on Arbitrum', 'bridged USDC on Arbitrum']) { const r = await supply(q); assert.equal(r.token_contract, TOKENS.arbitrum.USDCE, q); assert.match(r.answer, /USDC\.e \(bridged\)/); }
  assert.equal((await supply('USDC on Arbitrum')).token_contract, TOKENS.arbitrum.USDC); assert.equal((await balance(A, 'polygon', 'USDC.e')).token_contract, TOKENS.polygon.USDCE);
  assert.equal((await supply('USDC.n on Arbitrum')).total_supply, null, 'an unknown ending is not guessed'); assert.equal((await balance(A, 'ethereum', 'usd coin')).token_contract, TOKENS.ethereum.USDC);
  world({ rpc: balRpc({ symbol: 'USDC', held: 9000000n }) }); assert.equal((await supply('USDC on Base')).burnt_balance, null, 'more burned than exist is not believable');
});
test('supply: coins without a contract', async () => {
  world({ web: { '/blocks/tip/height': 840000 } }); const b = await supply('Bitcoin'); assert.equal(b.total_supply, 19687503.125); // 210000*50 + 210000*25 + 210000*12.5 + 210000*6.25 + 3.125
  world({ web: PRICES(1) }); const e = await supply('ETH'); assert.equal(e.total_supply, 1000); assert.match(e.answer, /reported by CoinGecko/);
  world({}); for (const q of ['NOTATOKEN', 'USDC on Tron']) assert.equal((await supply(q)).total_supply, null, q);
  world({ rpc: () => ({ value: { amount: '7000000', decimals: 6 }, context: { slot: 3 } }) }); assert.equal((await supply('USDC on Solana')).total_supply, 7);
});
test('a server that answers with nonsense counts as no answer', async () => {
  for (const web of [{ '/api/': 'oops' }, { '/api/': {} }, { '/api/': [] }]) { world({ web }); await assert.rejects(gasPrice('bitcoin'), Upstream); await assert.rejects(transaction('cd'.repeat(32), 'bitcoin'), Upstream); }
  world({ web: { '/blocks/tip/height': 'oops' } }); await assert.rejects(supply('BTC'), Upstream);
  for (const v of [{}, [], 'zz', '0x']) { world({ rpc: () => v }); for (const f of [() => gasPrice('base'), () => gasPrice('solana'), () => transaction(H, 'base'), () => balance(A, 'base')]) await assert.rejects(f(), undefined, JSON.stringify(v)); }
});
test('email: an unknown record type is not refused', async () => { const a = await email('example.com', 'banana', '', dns(SAFE)); assert.equal(a.lookup_ok, true); assert.match(a.answer, /not a record type we know, so MX/); });
test('two answers are enough, and one slow server cannot hold up the rest', async () => {
  const c = { name: 'X', urls: ['https://a.x', 'https://b.x', 'https://c.x'] }, wait = (ms, v) => new Promise(r => setTimeout(() => r(v), ms)); let t = Date.now();
  assert.equal((await askAll(c, u => u.includes('c.') ? wait(2000, 1) : wait(5, 1))).length, 2); assert.ok(Date.now() - t < 500);
  t = Date.now(); assert.equal((await askAll(c, u => u.includes('a.') ? wait(5, 1) : wait(2000, 1), { grace: 50 })).length, 1); assert.ok(Date.now() - t < 500);
});

const dns = map => ({ get: async url => { const u = new URL(url), n = u.searchParams.get('name'), t = u.searchParams.get('type'), r = map[`${n} ${t}`]; return { ok: true, json: async () => r === undefined ? { Status: n in map ? map[n] : 0 } : { Status: 0, Answer: r.map(d => ({ type: Number(t), TTL: 60, data: d })) } }; } });
const SAFE = { 'example.com 15': ['5 mx.example.com.'], 'example.com 16': ['"v=spf1 include:x -all"'], '_dmarc.example.com 16': ['"v=DMARC1; p=reject"'], 'google._domainkey.example.com 16': ['"v=DKIM1; p=AAA"'] };
test('email: the lookup asked for, then what SPF and DMARC mean', async () => {
  const a = await email('user@example.com', undefined, undefined, dns(SAFE)); assert.deepEqual([a.lookup_ok, a.record_type, a.has_record, a.dmarc_policy, a.protected_against_forgery], [true, 'MX', true, 'reject', true]); assert.match(a.answer, /^The MX lookup for example\.com succeeded/);
  for (const [t, n] of [['SPF', 'example.com'], ['DMARC', '_dmarc.example.com'], ['TXT', 'example.com'], ['mx record', 'example.com']]) { const r = await email('example.com', t, '', dns(SAFE)); assert.equal(r.lookup_ok, true, t); assert.equal(r.name_asked, n); }
});
test('email: DKIM with and without a selector', async () => {
  const g = await email('example.com', 'DKIM', '', dns(SAFE)); assert.deepEqual([g.lookup_ok, g.has_record, g.selector], [true, true, 'google']);
  const m = await email('example.com', 'DKIM', 'mykey', dns({ ...SAFE, 'mykey._domainkey.example.com': 3 })); assert.equal(m.lookup_ok, false);
  const n = await email('plain.org', 'DKIM', '', dns(Object.fromEntries(['google', 'selector1', 'selector2', 'default', 'k1'].map(s => [`${s}._domainkey.plain.org`, 3])))); assert.equal(n.lookup_ok, true); assert.match(n.answer, /give the selector/);
});
test('email: a missing record is a lookup that worked; a missing domain is not', async () => {
  const a = await email('bare.org', 'MX', '', dns({})); assert.deepEqual([a.lookup_ok, a.has_record, a.protected_against_forgery], [true, false, false]); assert.match(a.answer, /No MX record is published/);
  const b = await email('gone.org', 'MX', '', dns({ 'gone.org': 3, '_dmarc.gone.org': 3 })); assert.equal(b.lookup_ok, false); assert.match(b.answer, /NXDOMAIN/);
  const c = await email('broken.org', 'MX', '', dns({ 'broken.org': 2, '_dmarc.broken.org': 2 })); assert.equal(c.lookup_ok, false); assert.match(c.answer, /SERVFAIL/);
  await assert.rejects(email('example.com', 'MX', '', { get: async () => { throw new Error('down'); } }));
});
test('the endpoint: 400 only when nothing was asked, 502 when the sources are down, 200 with a reason otherwise', async () => {
  const ask = async url => { let body; const res = { setHeader() {}, end: b => body = JSON.parse(b) }; await handler({ url: '/api/web-facts?' + url }, res); return [res.statusCode, body]; };
  world({}); for (const v of ['price', 'gas', 'tx', 'balance', 'supply', 'email']) assert.equal((await ask(`view=${v}`))[0], 400, v);
  assert.equal((await ask('view=gas&chain=base'))[0], 502); const [s, b] = await ask('view=gas&chain=tron'); assert.equal(s, 200); assert.equal(b.gas_price_gwei, null); assert.ok(b.answer);
});
