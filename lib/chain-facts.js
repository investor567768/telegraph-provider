// Facts read from public blockchains: network fee, one transaction, a balance, a token's supply, and a coin's price in US dollars.
// Each one is asked of independent public servers at the same time, and the answer says whether they agree. No key, no language model.
import { transfersIn } from './tx-detail.js';
import { checksum, namehash } from './keccak.js';
import { FEEDS } from './chainlink-feeds.js';

const evm = (key, name, coin, price, words, ...urls) => ({ key, name, coin, price, words, urls, evm: true });
const pn = h => `https://${h}.publicnode.com`;
// Ethereum is last, so "Base mainnet" is Base and a bare "mainnet" is Ethereum.
export const CHAINS = [
  evm('arbitrum', 'Arbitrum One', 'ETH', 'ETH', /\b(arbitrum(?: one)?|arb one|42161)\b/, 'https://arb1.arbitrum.io/rpc', pn('arbitrum-one-rpc'), 'https://arbitrum.drpc.org'),
  evm('optimism', 'OP Mainnet', 'ETH', 'ETH', /\b(optimism|op mainnet)\b/, 'https://mainnet.optimism.io', pn('optimism-rpc'), 'https://optimism.drpc.org'),
  evm('polygon', 'Polygon', 'POL', 'POL', /\b(polygon(?: pos)?|matic|137)\b/, pn('polygon-bor-rpc'), 'https://polygon.drpc.org', 'https://polygon-rpc.com'),
  evm('bsc', 'BNB Smart Chain', 'BNB', 'BNB', /\b(bsc|bnb(?: smart)?(?: chain)?|binance(?: smart chain)?)\b/, 'https://bsc-dataseed.bnbchain.org', pn('bsc-rpc'), 'https://bsc.drpc.org'),
  evm('avalanche', 'Avalanche C-Chain', 'AVAX', 'AVAX', /\b(avalanche(?: c-chain)?|avax|c-chain|43114)\b/, 'https://api.avax.network/ext/bc/C/rpc', pn('avalanche-c-chain-rpc'), 'https://avalanche.drpc.org'),
  evm('base', 'Base', 'ETH', 'ETH', /\b(base|8453)\b/, 'https://mainnet.base.org', pn('base-rpc'), 'https://base.drpc.org'),
  evm('celo', 'Celo', 'CELO', 'CELO', /\b(celo|42220)\b/, 'https://forno.celo.org', pn('celo-rpc'), 'https://celo.drpc.org'),
  evm('gnosis', 'Gnosis Chain', 'xDAI', 'DAI', /\b(gnosis(?: chain)?|xdai)\b/, 'https://rpc.gnosischain.com', pn('gnosis-rpc'), 'https://gnosis.drpc.org'),
  evm('linea', 'Linea', 'ETH', 'ETH', /\b(linea|59144)\b/, 'https://rpc.linea.build', pn('linea-rpc'), 'https://linea.drpc.org'),
  { key: 'solana', name: 'Solana', coin: 'SOL', price: 'SOL', words: /\b(solana|sol)\b/, urls: ['https://api.mainnet-beta.solana.com', pn('solana-rpc')] },
  { key: 'bitcoin', name: 'Bitcoin', coin: 'BTC', price: 'BTC', words: /\b(bitcoin|btc)\b/, urls: ['https://mempool.space/api', 'https://blockstream.info/api'] },
  evm('ethereum', 'Ethereum', 'ETH', 'ETH', /\b(ethereum|eth|ether|mainnet|erc-?20)\b/, pn('ethereum-rpc'), 'https://eth.drpc.org', 'https://1rpc.io/eth'),
];
export const COVERED = 'Ethereum, Base, Arbitrum One, OP Mainnet, Polygon, BNB Smart Chain, Avalanche, Celo, Gnosis, Linea, Solana and Bitcoin';
// Names that share a word with a chain above but are other networks.
export const OTHER = /\b(sepolia|goerli|holesky|hoodi|testnet|devnet|amoy|fuji|alfajores|chiado|nova|zkevm|classic|bitcoin cash|bch|litecoin|dogecoin|tron|near|aptos|sui|cardano|polkadot|cosmos|zksync|scroll|blast|mantle|fantom|sonic|opbnb|unichain|starknet|sei|monad|berachain|hyperliquid)\b/;
// More networks, for looking up a transaction only. The test networks are never searched unless the question names one.
export const MORE = [
  evm('base-sepolia', 'Base Sepolia (a test network)', 'test ETH', null, /\b(base[ -]sepolia|84532)\b/, 'https://sepolia.base.org', pn('base-sepolia-rpc'), 'https://base-sepolia.drpc.org'),
  evm('arbitrum-sepolia', 'Arbitrum Sepolia (a test network)', 'test ETH', null, /\b(arb(?:itrum)?[ -]sepolia|421614)\b/, 'https://sepolia-rollup.arbitrum.io/rpc', pn('arbitrum-sepolia-rpc'), 'https://arbitrum-sepolia.drpc.org'),
  evm('optimism-sepolia', 'OP Sepolia (a test network)', 'test ETH', null, /\b((?:op|optimism)[ -]sepolia|11155420)\b/, 'https://sepolia.optimism.io', pn('optimism-sepolia-rpc'), 'https://optimism-sepolia.drpc.org'),
  evm('sepolia', 'Ethereum Sepolia (a test network)', 'test ETH', null, /\b(sepolia|11155111)\b/, pn('ethereum-sepolia-rpc'), 'https://sepolia.drpc.org'),
  evm('zksync', 'ZKsync Era', 'ETH', 'ETH', /\bzksync\b/, 'https://mainnet.era.zksync.io', 'https://zksync.drpc.org'),
  evm('scroll', 'Scroll', 'ETH', 'ETH', /\bscroll\b/, 'https://rpc.scroll.io', pn('scroll-rpc'), 'https://scroll.drpc.org'),
  evm('mantle', 'Mantle', 'MNT', null, /\bmantle\b/, 'https://rpc.mantle.xyz', pn('mantle-rpc'), 'https://mantle.drpc.org'),
  evm('blast', 'Blast', 'ETH', 'ETH', /\bblast\b/, 'https://rpc.blast.io', pn('blast-rpc'), 'https://blast.drpc.org'),
  evm('unichain', 'Unichain', 'ETH', 'ETH', /\bunichain\b/, 'https://mainnet.unichain.org', pn('unichain-rpc'), 'https://unichain.drpc.org'),
  evm('sonic', 'Sonic', 'S', null, /\bsonic\b/, 'https://rpc.soniclabs.com', pn('sonic-rpc'), 'https://sonic.drpc.org'),
];
export const findMore = raw => MORE.find(c => c.words.test(String(raw ?? '').toLowerCase().replace(/[_/]+/g, ' '))) || null;
export function findChain(raw, fallback = null) {
  const s = ` ${String(raw ?? '').trim().toLowerCase().replace(/^0x[0-9a-f]{1,6}$/, h => String(parseInt(h, 16))).replace(/[_/]+/g, ' ')} `;
  if (!s.trim()) return fallback;
  if (OTHER.test(s)) return null;
  const exact = { ' 1 ': 'ethereum', ' 10 ': 'optimism', ' 56 ': 'bsc', ' 100 ': 'gnosis', ' arb ': 'arbitrum', ' op ': 'optimism' }[s];
  return CHAINS.find(c => c.key === exact) || CHAINS.find(c => c.words.test(s)) || null;
}

// token -> contract, by chain. Every address here is checked against its checksum in the tests, and the contract's own symbol is
// read with each answer: if it is not the token asked for, no figure is given.
export const TOKENS = {
  ethereum: { USDC: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', USDT: '0xdAC17F958D2ee523a2206206994597C13D831ec7', DAI: '0x6B175474E89094C44Da98b954EedeAC495271d0F', WETH: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', WBTC: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599', LINK: '0x514910771AF9Ca656af840dff83E8264EcF986CA', UNI: '0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984', AAVE: '0x7Fc66500c84A76Ad7e9c93437bFc5Ac33E2DDaE9', SHIB: '0x95aD61b0a150d79219dCF64E1E6Cc01f0B64C4cE', PEPE: '0x6982508145454Ce325dDbE47a25d4ec3d2311933', STETH: '0xae7ab96520DE3A18E5e111B5EaAb095312D7fE84', WSTETH: '0x7f39C581F595B53c5cb19bD0b3f8dA6c935E2Ca0', LDO: '0x5A98FcBEA516Cf06857215779Fd812CA3beF1B32', USDE: '0x4c9EDD5852cd905f086C759E8383e09bff1E68B3', PYUSD: '0x6c3ea9036406852006290770BEdFcAbA0e23A0e8' },
  base: { USDBC: '0xd9aAEc86B65D86f6A7B5B1b0c42FFA531710b6CA', LINK: '0x88Fb150BDc53A65fe94Dea0c9BA0a6dAf8C6e196', USDC: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', WETH: '0x4200000000000000000000000000000000000006', DAI: '0x50c5725949A6F0c72E6C4a641F24049A917DB0Cb', CBBTC: '0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf', AERO: '0x940181a94A35A4569E4529A3CDfB74e38FD98631' },
  arbitrum: { USDCE: '0xFF970A61A04b1cA14834A43f5dE4533eBDDB5CC8', DAI: '0xDA10009cBd5D07dd0CeCc66161FC93D7c9000da1', WBTC: '0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f', LINK: '0xf97f4df75117a78c1A5a0DBb814Af92458539FB4', USDC: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831', USDT: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9', ARB: '0x912CE59144191C1204E64559FE8253a0e49E6548', WETH: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1' },
  optimism: { USDCE: '0x7F5c764cBc14f9669B88837ca1490cCa17c31607', DAI: '0xDA10009cBd5D07dd0CeCc66161FC93D7c9000da1', WBTC: '0x68f180fcCe6836688e9084f035309E29Bf0A2095', USDC: '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85', USDT: '0x94b008aA00579c1307B0EF2c499aD98a8ce58e58', OP: '0x4200000000000000000000000000000000000042', WETH: '0x4200000000000000000000000000000000000006' },
  polygon: { USDCE: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174', DAI: '0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063', WBTC: '0x1BFD67037B42Cf73acF2047067bd4F2C47D9BfD6', LINK: '0x53E0bca35eC356BD5ddDFebbD1Fc0fD03FaBad39', USDC: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359', USDT: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F', WETH: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619' },
  bsc: { USDT: '0x55d398326f99059fF775485246999027B3197955', USDC: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d', CAKE: '0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82', WBNB: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c' },
  avalanche: { USDCE: '0xA7D7079b0FEaD91F3e65f86E8915Cb59c1a4C664', USDTE: '0xc7198437980c041c805A1EDcbA50c1Ce5db95118', USDC: '0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E', USDT: '0x9702230A8Ea53601f5cD2dc00fDBc13d4dF4A8c7', WAVAX: '0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7' },
  celo: { CEUR: '0xD8763CBa276a3738E6DE85b4b3bF5FDed6D6cA73', CUSD: '0x765DE816845861e75A25fCA122bb6898B8B1282a', USDC: '0xcebA9300f2b948710d2653dD7B07f33A8B32118C', USDT: '0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e' },
  gnosis: { USDC: '0xDDAfbb505ad214D7b80b1f830fcCc89B60fb7A83', USDCE: '0x2a22f9c3b484c3629090FeED35F17Ff8F88f76F0', GNO: '0x9C58BAcC331c9aa871AFD802DB6379a98e80CEdb' },
  linea: { USDC: '0x176211869cA2b568f2A7D4EE941E073a821EE1ff' },
  solana: { USDC: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', USDT: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB' },
};
// A contract may call itself something slightly different from the everyday name.
const ALSO = { CUSD: ['USDM', 'CUSD'], USDT: ['USD0', 'USDT0', 'USDT', 'USD₮0', 'USD₮', 'USDTE'], USDCE: ['USDC', 'USDC.E'], USDTE: ['USDT.E'], CEUR: ['EURM', 'CEUR'] };
// "USDC.e" is the bridged USDC, a different contract from USDC itself. How the answer names it:
const SHOWN = { USDCE: 'USDC.e (bridged)', USDTE: 'USDT.e (bridged)', USDBC: 'USDbC (bridged)', CUSD: 'cUSD', CEUR: 'cEUR', STETH: 'stETH', WSTETH: 'wstETH', USDE: 'USDe', CBBTC: 'cbBTC' };
export const dotted = s => String(s).replace(/\bbridged\s+(usdc|usdt)\b/gi, '$1.e').replace(/\b(usdc|usdt)\s*\.\s*e\b/gi, '$1e');
const sameToken = (want, got) => { const g = String(got || '').toUpperCase(); return g === want || (ALSO[want] || []).includes(g); };

export class Upstream extends Error {}
const clean = n => Number(n.toPrecision(12));
// A figure in an Ethereum reply is always 0x and digits. JavaScript would read an empty reply as zero, and zero is an answer.
const big = h => { if (typeof h !== 'string' || !/^0x[0-9a-f]+$/i.test(h)) throw new Upstream('an answer that is not a number'); return BigInt(h); };
// A server that answers with something other than the number asked for is treated as one that did not answer.
const number = (v, min = 0) => { const n = typeof v === 'string' && v.trim() ? Number(v) : v; if (typeof n !== 'number' || !Number.isFinite(n) || n < min) throw new Upstream('an answer that is not a number'); return n; };
// An exact decimal string from an integer amount and its number of decimals.
export function exact(value, decimals) {
  const s = value.toString().padStart(decimals + 1, '0'), i = s.slice(0, s.length - decimals), f = decimals ? s.slice(-decimals).replace(/0+$/, '') : '';
  return f ? `${i}.${f}` : i;
}
const say = s => { const [i, f] = String(s).split('.'); return i.replace(/\B(?=(\d{3})+$)/g, ',') + (f ? '.' + f : ''); };

export async function http(url, { body, ms = 3500, text = false } = {}) {
  const r = await fetch(url, { method: body ? 'POST' : 'GET', headers: { accept: 'application/json', ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Upstream(`HTTP ${r.status}`);
  return text ? r.text() : r.json();
}
export async function rpc(url, method, params) {
  const j = await http(url, { body: { jsonrpc: '2.0', id: 1, method, params } });
  if (!j || j.error || !('result' in j)) { const e = new Upstream(j?.error?.message || 'no result'); e.reverted = /revert|invalid opcode|execution/i.test(j?.error?.message || ''); throw e; }
  return j.result;
}
// Ask every server of a chain at once. Two answers are enough; after the first one, a slow server gets `grace` ms more.
export function askAll(chain, read, { grace = 1200, need = 2 } = {}) {
  return new Promise((resolve, reject) => {
    const got = [], bad = []; let timer, done = false;
    const end = () => { if (done) return; done = true; clearTimeout(timer); got.length ? resolve(got) : reject(bad.find(e => e.reverted) || new Upstream(`No public server for ${chain.name} answered just now (${bad[0]?.message || 'no reply'}).`)); };
    for (const url of chain.urls) Promise.resolve().then(() => read(url)).then(v => { got.push({ server: new URL(url).hostname, v }); if (got.length >= need) end(); else timer ||= setTimeout(end, grace); }, e => bad.push(e)).finally(() => { if (got.length + bad.length === chain.urls.length) end(); });
  });
}
const stamp = (chain, got, agree, extra) => ({ chain: chain.name, ...extra, servers: got.map(g => g.server), servers_agree: got.length > 1 ? agree : null, as_of: new Date().toISOString(), confidence: got.length > 1 ? (agree ? 0.98 : 0.7) : 0.85, source: `${chain.name}, read directly from public servers` });
const agreed = (got, agree) => got.length < 2 ? ' Only one server answered in time, so it is not cross-checked.' : agree ? ` ${got.length} independent servers agree.` : '';
export const none = (fields, reason, extra = {}) => ({ ...fields, answer: `Unknown: ${reason}`, ...extra, as_of: new Date().toISOString(), confidence: 0, verdict: 'unknown', reason });
export const notRead = raw => `"${String(raw).slice(0, 60)}" is not a network we read. We read ${COVERED}.`;

// ---------- price ----------
// ticker -> CoinGecko id
const GECKO = { BTC: 'bitcoin', ETH: 'ethereum', SOL: 'solana', BNB: 'binancecoin', XRP: 'ripple', ADA: 'cardano', DOGE: 'dogecoin', TRX: 'tron', AVAX: 'avalanche-2', DOT: 'polkadot', LINK: 'chainlink', LTC: 'litecoin', BCH: 'bitcoin-cash', XLM: 'stellar', UNI: 'uniswap', DAI: 'dai', USDC: 'usd-coin', USDT: 'tether', CELO: 'celo', POL: 'polygon-ecosystem-token' };
const NAMES = { BITCOIN: 'BTC', ETHEREUM: 'ETH', ETHER: 'ETH', SOLANA: 'SOL', RIPPLE: 'XRP', CARDANO: 'ADA', DOGECOIN: 'DOGE', TRON: 'TRX', AVALANCHE: 'AVAX', POLKADOT: 'DOT', CHAINLINK: 'LINK', LITECOIN: 'LTC', STELLAR: 'XLM', UNISWAP: 'UNI', TETHER: 'USDT', XBT: 'BTC', MATIC: 'POL', POLYGON: 'POL', BINANCECOIN: 'BNB', TON: 'TON', TONCOIN: 'TON', INJECTIVE: 'INJ', SANDBOX: 'SAND', DECENTRALAND: 'MANA', COSMOS: 'ATOM', ALGORAND: 'ALGO', APTOS: 'APT', FILECOIN: 'FIL', HEDERA: 'HBAR', VECHAIN: 'VET', ARBITRUM: 'ARB', OPTIMISM: 'OP', CELESTIA: 'TIA', JUPITER: 'JUP', KASPA: 'KAS', MONERO: 'XMR', ZCASH: 'ZEC', TEZOS: 'XTZ', FANTOM: 'FTM', STACKS: 'STX', HYPERLIQUID: 'HYPE', BITTENSOR: 'TAO', PANCAKESWAP: 'CAKE', ETHENA: 'ENA', ALGO: 'ALGO', BONK: 'BONK', FLOKI: 'FLOKI', CRONOS: 'CRO', MANTLE: 'MNT', QUANT: 'QNT', LIDO: 'LDO', MAKER: 'MKR', CURVE: 'CRV', GRAPH: 'GRT', IMMUTABLE: 'IMX', STARKNET: 'STRK', WORLDCOIN: 'WLD', PENDLE: 'PENDLE' };
// Whole names that contain another coin's name. "Ethereum Classic" is not Ethereum.
const LONG = { 'ETHEREUM CLASSIC': 'ETC', 'ETHER CLASSIC': 'ETC', 'BITCOIN CASH': 'BCH', 'BITCOIN SV': 'BSV', 'BITCOIN GOLD': 'BTG', 'WRAPPED BITCOIN': 'WBTC', 'WRAPPED BTC': 'WBTC', 'WRAPPED ETHER': 'WETH', 'WRAPPED ETHEREUM': 'WETH', 'WRAPPED ETH': 'WETH', 'LIDO STAKED ETHER': 'STETH', 'STAKED ETHER': 'STETH', 'ETHEREUM NAME SERVICE': 'ENS', 'SHIBA INU': 'SHIB', 'USD COIN': 'USDC', 'BINANCE COIN': 'BNB', 'BNB SMART': 'BNB', 'BNB CHAIN': 'BNB' };
const SKIP = new Set('WHAT WHATS IS ARE THERE THE THIS THAT CURRENT CURRENTLY PRICE PRICED PRICES COST QUOTE RATE OF IN TO AT ON FOR FROM WITH AND US DOLLARS DOLLAR NOW RIGHT TODAY LATEST LIVE SPOT REAL TIME EXACT EXACTLY MARKET TRADING TRADE AN COIN COINS TOKEN TOKENS CRYPTO CRYPTOCURRENCY VALUE HOW MUCH MANY WORTH ONE GIVE ME GET CHECK VERIFY PLEASE TELL SHOW FIND TOTAL SUPPLY CIRCULATING MINTED EXIST EXISTS BURNED BURNT ONCHAIN CHAIN NETWORK MAINNET PROTOCOL ERC20 ERC CONTRACT'.split(' '));
// -> { symbol } when the coin is certain, { name } when it has to be looked up by its full name, or null.
export function readCoin(raw) {
  const s = String(raw ?? '').normalize('NFKC').trim().slice(0, 200); if (!s) return null;
  const inside = s.match(/\(\s*\$?([A-Za-z0-9]{2,10})\s*\)/)?.[1]?.toUpperCase(); if (inside && inside !== 'USD' && !SKIP.has(inside)) return { symbol: NAMES[inside] || inside };
  const up = s.toUpperCase().replace(/\bUSD COIN\b/g, 'USDC').replace(/\b([A-Z0-9]{2,10})\s*[-/_]\s*(USDT?|USDC|EUR|BTC|ETH)\b/g, '$1');
  const words = up.split(/[^A-Z0-9]+/).filter(w => w && !SKIP.has(w) && !/^\d+$/.test(w)), core = words.filter((w, i) => w.length > 1 && !(w === 'USD' && words.length > 1 && (i === words.length - 1 || !LONG[words.join(' ')])));
  if (!core.length) return null;
  const phrase = core.join(' '), long = Object.keys(LONG).filter(k => ` ${phrase} `.includes(` ${k} `)).sort((a, b) => b.length - a.length)[0]; if (long) return { symbol: LONG[long] };
  const known = [...new Set(core.map(w => NAMES[w] || (GECKO[w] ? w : null)))];
  if (known.length === 1 && known[0]) return { symbol: known[0] };
  if (core.length === 1) return { symbol: core[0], check: true };
  // a coin next to words that are not a coin's name: a ticker written in capitals is taken, anything else is looked up as a name
  const tick = core.filter(w => new RegExp(`\\$?\\b${w}\\b`).test(s) && GECKO[w]); if (tick.length === 1) return { symbol: tick[0] };
  return core.length <= 5 ? { name: phrase } : null;
}
export const readSymbol = raw => readCoin(raw)?.symbol || null;
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
// A coin that is not on our short list is looked up first: by ticker, then by its full name. The best-ranked match is taken.
const COINGECKO = 'https://api.coingecko.com/api/v3';
async function lookUp(q, ms) {
  const f = await http(`${COINGECKO}/search?query=${encodeURIComponent(q)}`, { ms }), want = q.toUpperCase().replace(/^THE /, ''), list = (f?.coins || []).filter(c => c.market_cap_rank > 0).sort((a, b) => a.market_cap_rank - b.market_cap_rank);
  // "Injective" and "Injective Protocol" are one coin; "Ethereum" and "Ethereum Classic" are not, so only these endings are dropped
  const plain = n => String(n || '').toUpperCase().replace(/^THE /, '').replace(/ (PROTOCOL|NETWORK|TOKEN|COIN|FINANCE|DAO)$/, '');
  return list.find(c => c.symbol?.toUpperCase() === want) || list.find(c => c.name?.toUpperCase().replace(/^THE /, '') === want) || list.find(c => plain(c.name) === plain(want)) || null;
}
// Chainlink's price, read from its contract on up to three networks; the most recently updated one is used. Its contract must carry the coin's own name.
const DAY = 90000; // feeds write at least once a day, so a price older than 25 hours means the feed has stopped
export async function chainlink(sym, now = Date.now() / 1000) {
  const feeds = Object.entries(FEEDS[sym] || {}); if (!feeds.length) throw new Upstream('no feed');
  const read = ([key, to]) => askAll(CHAINS.find(c => c.key === key), async u => {
    const ask = data => rpc(u, 'eth_call', [{ to, data }, 'latest']), [name, dec, round] = await Promise.all(['0x7284e416', '0x313ce567', '0xfeaf968c'].map(ask));
    const label = textOf(name).toUpperCase().replace(/\s/g, ''); if (label !== `${sym}/USD` && !(sym === 'POL' && label === 'MATIC/USD')) throw new Upstream('another feed');
    const part = n => BigInt('0x' + round.slice(2 + 64 * n, 66 + 64 * n)), at = Number(part(3)), price = Number(BigInt.asIntN(256, part(1))) / 10 ** Number(big(dec));
    if (!(price > 0) || !(at > now - DAY && at < now + 600)) throw new Upstream('stopped'); return { price, at, network: key };
  }, { need: 1 }).then(g => g[0].v);
  const got = (await Promise.allSettled(feeds.map(read))).filter(r => r.value).map(r => r.value); if (!got.length) throw new Upstream('no feed answered');
  return got.reduce((a, b) => b.at > a.at ? b : a);
}
// The price in the coin's deepest pool. Only for coins whose contract is on our list, so a copy with the same ticker is never read.
const IN_POOLS = { ETH: ['ethereum', 'WETH'], BTC: ['ethereum', 'WBTC'], BNB: ['bsc', 'WBNB'], AVAX: ['avalanche', 'WAVAX'], SOL: ['solana', 'WSOL'] }, WSOL_MINT = 'So11111111111111111111111111111111111111112';
async function pools(sym, ms) {
  const [key, name] = IN_POOLS[sym] || [Object.keys(TOKENS).find(k => TOKENS[k][sym]), sym], at = name === 'WSOL' ? WSOL_MINT : TOKENS[key]?.[name]; if (!at) throw new Upstream('contract not listed');
  const j = await http(`https://api.dexscreener.com/latest/dex/tokens/${at}`, { ms }), best = (j?.pairs || []).filter(p => p.baseToken?.address?.toLowerCase() === at.toLowerCase() && p.liquidity?.usd >= 500000 && Number(p.priceUsd) > 0).sort((a, b) => b.liquidity.usd - a.liquidity.usd)[0];
  if (!best) throw new Upstream('no deep pool'); return { price: Number(best.priceUsd) };
}
export async function priceOf(sym, { ms = 2500, id = GECKO[sym] } = {}) {
  const num = v => { const n = Number(v); if (!(n > 0 && Number.isFinite(n))) throw new Upstream('no price'); return n; };
  const jobs = {
    Chainlink: async () => ({ price: num((await chainlink(sym)).price) }),
    DexScreener: () => pools(sym, ms),
    CoinGecko: async () => {
      const found = id || (await lookUp(sym, ms))?.id; if (!found) throw new Upstream('not listed');
      const t = (await http(`${COINGECKO}/coins/markets?vs_currency=usd&ids=${encodeURIComponent(found)}`, { ms }))?.[0]; if (!t || Date.now() - Date.parse(t.last_updated) > 1800e3) throw new Upstream('stale');
      return { price: num(t.current_price), name: t.name, supply: t.total_supply, circulating: t.circulating_supply };
    },
  };
  const keys = Object.keys(jobs), res = await Promise.allSettled(keys.map(k => jobs[k]()));
  const all = keys.map((k, i) => ({ k, ...(res[i].value || {}) })).filter(x => x.price);
  if (!all.length) return { feeds: {}, dead: /HTTP (5|429)|timeout|abort|fetch/i.test(String(res.at(-1).reason?.name) + res.at(-1).reason?.message) }; // CoinGecko, the last, is the one that knows every coin
  // The ticker of a small coin can belong to two projects: with only two far-apart prices nobody can tell which is meant.
  const mid = median(all.map(x => x.price)), near = all.filter(x => Math.abs(x.price / mid - 1) <= 0.02);
  const info = all.find(x => x.name);
  return { price: near.length ? median(near.map(x => x.price)) : null, feeds: Object.fromEntries(all.map(x => [x.k, x.price])), left: all.filter(x => !near.includes(x)).map(x => x.k), used: near.length, name: info?.name, supply: info?.supply, circulating: info?.circulating };
}
// CoinGecko asks for this credit wherever its data is shown.
const SAID = { Chainlink: 'Chainlink price feeds, read from the blockchain', DexScreener: 'DexScreener', CoinGecko: 'CoinGecko (Powered by CoinGecko API)' }, credit = feeds => Object.keys(feeds).map(k => SAID[k]).join('; ');
const money = n => n >= 1 ? n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : String(Number(n.toPrecision(5)));
const digits = n => Number(n.toFixed(n >= 1 ? 4 : 12));
export async function cryptoPrice(raw) {
  const coin = readCoin(raw); let symbol = coin?.symbol || null, id;
  if (!coin) return none({ price_usd: null, symbol: null }, 'name one cryptocurrency, for example BTC or Ethereum.');
  if (coin.name || coin.check) {
    const c = await lookUp(coin.name || symbol, 2500).catch(() => null);
    if (c) { symbol = c.symbol.toUpperCase(); id = c.id; } else if (coin.name) return none({ price_usd: null, symbol: null }, `we could not tell which coin "${coin.name.slice(0, 60)}" is. Give its ticker, for example BTC.`);
  }
  const p = await priceOf(symbol, id ? { id } : {});
  // A coin found by its name may share its ticker with a better-known one, so its own listing has to be among the prices.
  if (coin.name && !p.feeds.CoinGecko) throw new Upstream('The price source for this coin did not answer just now.');
  if (!p.price) { if (p.dead) throw new Upstream('No price source answered just now.'); return none({ price_usd: null, symbol }, Object.keys(p.feeds).length ? `the sources disagree about ${symbol} (${Object.entries(p.feeds).map(([k, v]) => `${k} $${money(v)}`).join(', ')}), so two coins may share that ticker.` : `no source lists a US dollar price for ${symbol}.`, { feed_prices: p.feeds }); }
  const reason = `${p.name && p.name.toUpperCase() !== symbol ? `${p.name} (${symbol})` : symbol} is $${money(p.price)}, the middle price of ${p.used} source${p.used > 1 ? 's' : ''}: ${Object.keys(p.feeds).filter(k => !p.left.includes(k)).join(', ')}.${p.left.length ? ` Left out for being more than 2% away: ${p.left.join(', ')}.` : ''}`;
  return { price_usd: digits(p.price), answer: reason, symbol, name: p.name || null, currency: 'USD', feed_prices: p.feeds, sources_used: p.used, as_of: new Date().toISOString(), confidence: p.used > 2 ? 0.99 : p.used === 2 ? 0.95 : 0.7, verdict: 'priced', reason, source: credit(p.feeds) };
}

// ---------- network fee ----------
export async function gasPrice(raw) {
  const chain = findChain(raw);
  if (!chain) return none({ chain: null, gas_price_gwei: null, transfer_fee_usd: null }, String(raw ?? '').trim() ? notRead(raw) : 'name a network, for example Ethereum.');
  const coin = priceOf(chain.price, { ms: 2000 }).catch(() => ({}));
  if (chain.key === 'bitcoin') {
    const got = await askAll(chain, async u => number(u.includes('mempool') ? (await http(`${u}/v1/fees/recommended`))?.halfHourFee : (await http(`${u}/fee-estimates`))?.['3'], 0.01));
    const rates = got.map(g => Number(g.v)), rate = clean(median(rates)), p = (await coin).price, usd = p ? digits(rate * 141 / 1e8 * p) : null, agree = Math.max(...rates) / Math.min(...rates) < 1.5;
    const reason = `The Bitcoin network fee is about ${rate} sat/vB to confirm within roughly half an hour${usd != null ? `, so a simple payment costs about $${money(usd)}` : ''}. Bitcoin has no gas price in gwei.${agreed(got, agree)}${got.length > 1 && !agree ? ` The two servers estimate differently (${got.map(g => `${g.server} ${clean(g.v)}`).join(', ')} sat/vB), and this is the middle.` : ''}`;
    return { ...stamp(chain, got, agree, { gas_price_gwei: null, fee_rate: rate, fee_unit: 'sat/vB', transfer_fee_usd: usd }), answer: reason, verdict: 'priced', reason };
  }
  if (chain.key === 'solana') {
    const got = await askAll(chain, async u => { const f = await rpc(u, 'getRecentPrioritizationFees', []); return number(median(f.slice(-50).map(x => number(x.prioritizationFee)))); });
    const p = (await coin).price, usd = p ? digits(5000 / 1e9 * p) : null;
    const reason = `Solana charges a fixed 5,000 lamports (0.000005 SOL${usd != null ? `, about $${money(usd)}` : ''}) per signature, plus an optional priority fee. Recent blocks accepted a priority fee of ${got[0].v} micro-lamports per compute unit or less at the median. Solana has no gas price in gwei.`;
    return { ...stamp(chain, got, true, { gas_price_gwei: null, fee_rate: 5000, fee_unit: 'lamports per signature', transfer_fee_usd: usd }), answer: reason, verdict: 'priced', reason };
  }
  const got = await askAll(chain, async u => { const [g, b] = await Promise.all([rpc(u, 'eth_gasPrice', []), rpc(u, 'eth_getBlockByNumber', ['latest', false])]); big(b?.number); return { gas: Number(big(g)) / 1e9, base: b?.baseFeePerGas ? Number(big(b.baseFeePerGas)) / 1e9 : null, block: Number(b.number) }; });
  const g = got.map(x => x.v.gas), gwei = clean(median(g)), agree = Math.max(...g) / Math.min(...g) < 1.25, top = got.reduce((a, b) => b.v.block > a.v.block ? b : a).v, p = (await coin).price;
  const usd = p ? digits(gwei * 21000 / 1e9 * p) : null, l2 = ['arbitrum', 'optimism', 'base', 'linea'].includes(chain.key);
  const reason = `The gas price on ${chain.name} is ${Number(gwei.toPrecision(5))} gwei at block ${top.block}${usd != null ? `, so a simple ${chain.coin} transfer costs about $${money(usd)}${l2 ? ' before the small fee for posting it to Ethereum' : ''}` : ''}.${agreed(got, agree)}${got.length > 1 && !agree ? ` The servers suggest different prices (${g.map(x => Number(x.toPrecision(4))).join(' and ')} gwei), and this is the middle.` : ''}`;
  return { ...stamp(chain, got, agree, { gas_price_gwei: gwei, base_fee_gwei: top.base == null ? null : clean(top.base), transfer_fee_usd: usd, block_number: top.block }), answer: reason, verdict: 'priced', reason };
}

// ---------- one transaction ----------
const EMPTY_TX = { status: null, tx_hash: null, from: null, to: null, block_number: null, value_eth: null };
const readEvmTx = hash => async url => {
  const [t, r] = await Promise.all([rpc(url, 'eth_getTransactionByHash', [hash]), rpc(url, 'eth_getTransactionReceipt', [hash]).catch(e => ({ failed: e }))]);
  if (!t) return { missing: true };
  if (!t.from || t.value === undefined) throw new Upstream('half an answer');
  if (t.blockNumber && r?.failed) throw r.failed; // half an answer cannot say whether it succeeded
  return { from: checksum(t.from), to: t.to ? checksum(t.to) : null, created: r?.contractAddress ? checksum(r.contractAddress) : null, value: big(t.value), block: t.blockNumber ? Number(big(t.blockNumber)) : null, ok: !t.blockNumber || !r ? null : r.status == null ? 'old' : r.status === '0x1', input: t.input || '0x', // Base, Optimism and networks built like them also charge for posting the transaction to Ethereum, and list it apart.
    fee: r?.gasUsed && r.effectiveGasPrice ? BigInt(r.gasUsed) * BigInt(r.effectiveGasPrice) + big(r.l1Fee || '0x0') : null, posting: r?.l1Fee && big(r.l1Fee) > 0n ? exact(big(r.l1Fee), 18) : null, gas: r?.gasUsed ? Number(BigInt(r.gasUsed)) : null, limit: t.gas ? Number(BigInt(t.gas)) : null, price: r?.effectiveGasPrice ? exact(BigInt(r.effectiveGasPrice), 9) : null, nonce: t.nonce == null ? null : Number(BigInt(t.nonce)), logs: Array.isArray(r?.logs) ? r.logs.length : null, moves: transfersIn(r?.logs),
    extra: { type: t.type == null ? null : Number(t.type), index: t.transactionIndex == null ? null : Number(t.transactionIndex), max_fee_gwei: t.maxFeePerGas ? exact(BigInt(t.maxFeePerGas), 9) : null, tip_gwei: t.maxPriorityFeePerGas ? exact(BigInt(t.maxPriorityFeePerGas), 9) : null, value_wei: String(big(t.value)), selector: !t.to ? undefined : !t.input || t.input === '0x' ? null : t.input.slice(0, 10).toLowerCase() } };
};
async function lookEvm(chain, hash) {
  const got = await askAll(chain, readEvmTx(hash)), found = got.filter(g => !g.v.missing);
  // one server saying "never heard of it" may only be behind, so the remaining one is asked before "not found" is said
  if (!found.length && got.length < chain.urls.length) for (const u of chain.urls.filter(u => !got.some(g => g.server === new URL(u).hostname))) { const v = await readEvmTx(hash)(u).catch(() => null); if (v && !v.missing) { found.push({ server: new URL(u).hostname, v }); break; } }
  return { chain, got, found };
}
export async function transaction(rawHash, rawChain) {
  const text = String(rawHash ?? '').trim(), hex = text.match(/\b(0x)?([0-9a-fA-F]{64})\b/), sig = text.match(/\b[1-9A-HJ-NP-Za-km-z]{80,90}\b/)?.[0];
  if (!hex && !sig) return none(EMPTY_TX, 'that is not a transaction hash. Give 0x and 64 characters, a Bitcoin transaction id or a Solana signature.');
  const named = String(rawChain ?? '').trim(), chain = named ? findMore(named) || findChain(named) : null;
  if (named && !chain) return none(EMPTY_TX, notRead(named), { tx_hash: text.slice(0, 100) });
  if (sig && !hex) return solanaTx(sig);
  const id = hex[2].toLowerCase();
  if (chain?.key === 'bitcoin' || (!chain && !hex[1])) { const b = await bitcoinTx(id); if (b.status !== 'not_found' || chain) return b; }
  if (chain?.key === 'solana') return none(EMPTY_TX, 'that is not a Solana signature.', { tx_hash: text.slice(0, 100), chain: 'Solana' });
  const hash = '0x' + id; let where = chain ? [chain] : CHAINS.filter(c => c.evm);
  let looks = await Promise.allSettled(where.map(c => lookEvm(c, hash)));
  if (!chain && !looks.some(l => l.value?.found.length)) { const next = MORE.filter(c => !/test network/.test(c.name)); where = [...where, ...next]; looks = [...looks, ...await Promise.allSettled(next.map(c => lookEvm(c, hash)))]; }
  const hit = looks.map(l => l.value).find(l => l?.found.length), silent = where.filter((c, i) => looks[i].status === 'rejected').map(c => c.name);
  if (!hit) {
    if (silent.length === where.length) throw looks[0].reason;
    if (silent.length) return none({ ...EMPTY_TX, tx_hash: hash }, `it was not found on the networks that answered, and ${silent.join(', ')} did not answer.`);
    const reason = chain ? `Status: not found. ${chain.name} has no transaction and no receipt with this hash, so it is not confirmed there. No block, sender, recipient, amount or confirmations can be given. The hash may be mistyped, on another network, dropped, or never sent.`
      : 'Status: not found. None of the networks we read has a transaction or a receipt with this hash, so it is not confirmed on any of them. No block, sender, recipient, amount or confirmations can be given. The hash may be mistyped, on a network we do not read, dropped, or never sent.';
    return { ...EMPTY_TX, status: 'not_found', tx_hash: hash, answer: reason, chain: chain?.name || null, as_of: new Date().toISOString(), confidence: 0.9, verdict: 'not_found', reason, source: 'Public servers of each network' };
  }
  const { chain: c, found, got } = hit, t = found[0].v, agree = got.length > 1 && got.every(g => !g.v.missing && g.v.block === t.block && g.v.ok === t.ok);
  const status = t.block == null ? 'pending' : t.ok === false ? 'failed' : 'confirmed', value = exact(t.value, 18);
  let token = null; const m = t.input.match(/^0xa9059cbb0{24}([0-9a-f]{40})([0-9a-f]{64})/i);
  if (m && t.to) { const info = await tokenInfo(c, t.to).catch(() => null); if (info) token = { symbol: info.symbol, amount: exact(BigInt('0x' + m[2]), info.decimals), to: checksum('0x' + m[1]), contract: t.to }; }
  // An approval and the token transfers in the logs, named. A token that cannot be read is left out, not guessed.
  let approval = null; const ap = t.input.match(/^0x095ea7b30{24}([0-9a-f]{40})([0-9a-f]{64})/i);
  if (ap && t.to) { const info = await tokenInfo(c, t.to).catch(() => null), raw = BigInt('0x' + ap[2]); if (info) approval = { spender: checksum('0x' + ap[1]), amount: exact(raw, info.decimals), symbol: info.symbol, unlimited: raw >= 2n ** 255n }; }
  const names = {}; for (const a of [...new Set(t.moves.slice(0, 4).map(x => x.contract))]) names[a] = await tokenInfo(c, a).catch(() => null);
  const transfers = t.moves.slice(0, 4).filter(x => names[x.contract]).map(x => ({ amount: exact(x.raw, names[x.contract].decimals), symbol: names[x.contract].symbol, from: checksum(x.from), to: checksum(x.to) }));
  const what = token ? `a transfer of ${say(token.amount)} ${token.symbol} to ${token.to}` : t.to ? `${say(value)} ${c.coin} to ${t.to}${t.input !== '0x' ? ', calling a contract' : ''}` : `the creation of contract ${t.created || '(address not known yet)'}`;
  const reason = `${status === 'confirmed' ? 'Confirmed' : status === 'failed' ? 'Failed' : 'Pending'}: ${what}, from ${t.from}${t.block != null ? `, in block ${t.block}` : ', not in a block yet'} on ${c.name}.${status === 'failed' ? ' It was included but reverted, so nothing was transferred.' : ''}${t.ok === 'old' ? ' A block this old records no success flag.' : ''}${agreed(found, agree)}`;
  return { status, answer: reason, tx_hash: hash, from: t.from, to: t.to, block_number: t.block, value_eth: Number(value), value_exact: value, coin: c.coin, token_transfer: token, fee_paid: t.fee == null ? null : exact(t.fee, 18), fee_for_posting: t.posting, gas_used: t.gas, gas_limit: t.limit, gas_price_gwei: t.price, nonce: t.nonce, event_count: t.logs, transfers, transfer_count: t.moves.length, approval, extra: t.extra, ...(t.ok === 'old' && { no_success_flag: true }), ...(t.to ? {} : { contract_created: t.created }), ...stamp(c, found, agree, {}), verdict: status, reason };
}
async function bitcoinTx(id) {
  const chain = CHAINS.find(c => c.key === 'bitcoin'), got = await askAll(chain, async u => { const t = await http(`${u}/tx/${id}`); if (t && !(Array.isArray(t.vin) && Array.isArray(t.vout) && t.status)) throw new Upstream('half an answer'); return t; }), hits = got.filter(g => g.v);
  if (!hits.length) { const reason = 'No Bitcoin transaction with this id was found.'; return { ...EMPTY_TX, status: 'not_found', tx_hash: id, answer: reason, ...stamp(chain, got, true, {}), verdict: 'not_found', reason }; }
  const t = hits[0].v, sats = t.vout.reduce((n, o) => n + BigInt(o.value), 0n), ins = [...new Set(t.vin.map(i => i.prevout?.scriptpubkey_address).filter(Boolean))], outs = [...new Set(t.vout.map(o => o.scriptpubkey_address).filter(Boolean))], status = t.status.confirmed ? 'confirmed' : 'pending', value = exact(sats, 8), agree = hits.length === got.length && hits.every(h => h.v.status.block_height === t.status.block_height);
  const from = t.vin[0]?.is_coinbase ? null : ins[0] || null, reason = `${status === 'confirmed' ? 'Confirmed' : 'Pending'}: ${say(value)} BTC in outputs, ${t.vin[0]?.is_coinbase ? 'newly mined' : `from ${ins.length > 1 ? `${ins.length} addresses including ` : ''}${from || 'an unnamed script'}`} to ${outs.length > 1 ? `${outs.length} addresses including ` : ''}${outs[0] || 'an unnamed script'}${status === 'confirmed' ? `, in block ${t.status.block_height}` : ', not in a block yet'} on Bitcoin. The total may include change returned to the sender.${agreed(hits, agree)}`;
  return { status, answer: reason, tx_hash: id, from, to: outs[0] || null, block_number: t.status.block_height ?? null, value_eth: null, value_exact: value, coin: 'BTC', fee_paid: t.fee == null ? null : exact(BigInt(t.fee), 8), ...stamp(chain, hits, agree, {}), verdict: status, reason };
}
async function solanaTx(sig) {
  const chain = CHAINS.find(c => c.key === 'solana'), got = await askAll(chain, u => rpc(u, 'getTransaction', [sig, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0, commitment: 'confirmed' }])), hits = got.filter(g => g.v);
  if (!hits.length) { const reason = 'No Solana transaction with this signature was found. Very old ones may not be held by the public servers.'; return { ...EMPTY_TX, status: 'not_found', tx_hash: sig, answer: reason, ...stamp(chain, got, true, { confidence: 0.6 }), confidence: 0.6, verdict: 'not_found', reason }; }
  const t = hits[0].v, status = t.meta?.err ? 'failed' : 'confirmed', keys = t.transaction.message.accountKeys, from = keys[0]?.pubkey || keys[0], pay = t.transaction.message.instructions.find(i => i.program === 'system' && i.parsed?.type === 'transfer')?.parsed.info, value = pay ? exact(BigInt(pay.lamports), 9) : null, agree = hits.length === got.length && hits.every(h => h.v.slot === t.slot);
  const reason = `${status === 'failed' ? 'Failed' : 'Confirmed'}: ${pay ? `${say(value)} SOL from ${pay.source} to ${pay.destination}` : `signed by ${from}`}, in slot ${t.slot} on Solana.${agreed(hits, agree)}`;
  return { status, answer: reason, tx_hash: sig, from: pay?.source || from, to: pay?.destination || null, block_number: t.slot, value_eth: null, value_exact: value, coin: 'SOL', fee_paid: t.meta?.fee == null ? null : exact(BigInt(t.meta.fee), 9), ...stamp(chain, hits, agree, {}), verdict: status, reason };
}

// ---------- token contracts ----------
const call = (url, to, data) => rpc(url, 'eth_call', [{ to, data }, 'latest']);
const uint = h => { if (!/^0x[0-9a-f]{64,}$/i.test(h || '')) throw Object.assign(new Upstream('not a token contract'), { reverted: true }); return BigInt(h.slice(0, 66)); };
export function textOf(h) { // a string, or an old bytes32 name
  const b = Buffer.from(String(h || '0x').slice(2), 'hex'); if (b.length === 32) return b.toString('utf8').replace(/\0+$/, '').trim();
  if (b.length < 64) return ''; const n = Number(b.readBigUInt64BE(56)); return n > 0 && n <= 100 ? b.subarray(64, 64 + n).toString('utf8').trim() : '';
}
async function tokenInfo(chain, address) {
  const got = await askAll(chain, async u => { const [s, d] = await Promise.all([call(u, address, '0x95d89b41'), call(u, address, '0x313ce567')]); return { symbol: textOf(s), decimals: Number(uint(d)) }; }, { need: 1 });
  if (got[0].v.decimals > 60) throw new Upstream('odd decimals'); return got[0].v;
}
const ZERO = '0'.repeat(24), DEAD = '0x000000000000000000000000000000000000dEaD';
const holds = (url, token, who) => call(url, token, '0x70a08231' + ZERO + who.slice(2).toLowerCase()).then(uint);

// A 0x address with mixed case carries a checksum; if it does not match, a character was mistyped.
export function readAddress(raw) {
  const a = String(raw ?? '').match(/0x[0-9a-fA-F]{40}(?![0-9a-fA-F])/)?.[0]; if (!a) return null;
  const body = a.slice(2); if (body !== body.toLowerCase() && body !== body.toUpperCase() && checksum(a) !== a) return { bad: a }; return { ok: checksum(a) };
}
export async function ens(name) {
  const eth = CHAINS.find(c => c.key === 'ethereum'), node = namehash(name).slice(2);
  const got = await askAll(eth, async u => { const r = await call(u, '0x00000000000C2E074eC69A0dFb2997BA6C7d2e1e', '0x0178b8bf' + node), res = '0x' + r.slice(26, 66); if (/^0x0{40}$/.test(res)) return null; const a = await call(u, res, '0x3b3b57de' + node), out = '0x' + a.slice(26, 66); return /^0x(0{40})?$/.test(out) ? null : checksum(out); });
  return got.find(g => g.v)?.v || null;
}

// ---------- balance ----------
export async function balance(rawAddress, rawChain, rawToken) {
  const text = String(rawAddress ?? '').trim(), fields = { address: null, chain: null, balance: null, token_symbol: null };
  const evmAddr = readAddress(text), name = text.toLowerCase().match(/\b([a-z0-9-]+\.)+eth\b/)?.[0], btc = text.match(/\b(bc1[ac-hj-np-z02-9]{11,71}|[13][1-9A-HJ-NP-Za-km-z]{25,34})\b/)?.[0], sol = !evmAddr && !btc && !name ? text.match(/\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/)?.[0] : null;
  if (evmAddr?.bad) return none(fields, `${evmAddr.bad} has a typing mistake: its capital letters do not match the address.`);
  if (!evmAddr && !name && !btc && !sol) return none(fields, 'no wallet address was given. Use a 0x address, a .eth name, or a Bitcoin or Solana address.');
  const said = String(rawChain ?? '').trim(); let chain = said ? findChain(said) : CHAINS.find(c => c.key === (btc ? 'bitcoin' : sol ? 'solana' : 'ethereum'));
  if (!chain) return none({ ...fields, address: text.slice(0, 100) }, notRead(said));
  if ((btc && chain.key !== 'bitcoin') || (sol && chain.key !== 'solana') || ((evmAddr || name) && !chain.evm)) return none({ ...fields, address: text.slice(0, 100), chain: chain.name }, `that address does not belong to ${chain.name}.`);
  const done = (address, bal, symbol, got, agree, extra = {}) => { const reason = `${name ? `${name} (${address})` : address} holds ${say(bal)} ${symbol} on ${chain.name}${extra.block_number ? ` at block ${extra.block_number}` : ''}.${agreed(got, agree)}${got.length > 1 && !agree ? ' The servers gave different balances, so it was probably moving; this is the newest one.' : ''}`; return { address, balance: Number(bal), answer: reason, balance_exact: bal, token_symbol: symbol, ...(name && { ens_name: name }), ...stamp(chain, got, agree, extra), verdict: 'read', reason }; };
  const want = String(rawToken ?? '').trim(), W = want.toUpperCase().replace(/[^A-Z0-9]/g, ''), native = !want || W === chain.coin.toUpperCase() || (chain.key === 'polygon' && W === 'MATIC') || /^(NATIVE|COIN|NATIVECOIN|NONE|ETHER)$/.test(W) || W === chain.name.toUpperCase();
  if (btc) {
    if (!native) return none({ ...fields, address: btc, chain: chain.name }, 'only bitcoin itself is read on Bitcoin.');
    const got = await askAll(chain, async u => { const a = await http(`${u}/address/${btc}`); if (!a) throw new Upstream('no such address'); return BigInt(a.chain_stats.funded_txo_sum) - BigInt(a.chain_stats.spent_txo_sum); });
    return done(btc, exact(got[0].v, 8), 'BTC', got, got.every(g => g.v === got[0].v));
  }
  if (sol) {
    if (native) { const got = await askAll(chain, async u => { const r = await rpc(u, 'getBalance', [sol]); return { v: BigInt(number(r?.value)), block: number(r.context?.slot) }; }), top = got.reduce((a, b) => b.v.block > a.v.block ? b : a).v; return done(sol, exact(top.v, 9), 'SOL', got, got.every(g => g.v.v === top.v), { block_number: top.block }); }
    const mint = TOKENS.solana[W] || want.match(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/)?.[0]; if (!mint) return none({ ...fields, address: sol, chain: chain.name }, `we do not know the token "${want.slice(0, 40)}" on Solana. Give its mint address.`);
    const got = await askAll(chain, async u => { const r = await rpc(u, 'getTokenAccountsByOwner', [sol, { mint }, { encoding: 'jsonParsed' }]); const a = r.value.map(x => x.account.data.parsed.info.tokenAmount); return { v: a.reduce((n, x) => n + BigInt(x.amount), 0n), d: a[0]?.decimals ?? 0, block: r.context.slot }; }), top = got.reduce((a, b) => b.v.block > a.v.block ? b : a).v;
    return done(sol, exact(top.v, top.d), TOKENS.solana[W] ? W : 'tokens', got, got.every(g => g.v.v === top.v), { token_contract: mint, block_number: top.block });
  }
  const address = evmAddr?.ok || await ens(name); if (!address) return none({ ...fields, address: name, chain: chain.name }, `${name} does not point to an address.`);
  if (native) { const got = await askAll(chain, async u => { const [b, n] = await Promise.all([rpc(u, 'eth_getBalance', [address, 'latest']), rpc(u, 'eth_blockNumber', [])]); return { v: big(b), block: Number(big(n)) }; }), top = got.reduce((a, b) => b.v.block > a.v.block ? b : a).v; return done(address, exact(top.v, 18), chain.coin, got, got.every(g => g.v.v === top.v), { block_number: top.block }); }
  const t = await findToken(want, chain); if (t.why) return none({ ...fields, address, chain: chain.name }, t.why);
  let info; try { info = await tokenInfo(chain, t.address); } catch (e) { if (e.reverted) return none({ ...fields, address, chain: chain.name }, `${t.address} is not a token contract on ${chain.name}.`); throw e; }
  if (t.symbol && !sameToken(t.symbol, info.symbol)) return none({ ...fields, address, chain: chain.name }, `the contract we have for ${t.symbol} calls itself ${info.symbol}, so no figure is given.`);
  const got = await askAll(chain, async u => { const [b, n] = await Promise.all([holds(u, t.address, address), rpc(u, 'eth_blockNumber', [])]); return { v: b, block: Number(big(n)) }; }), top = got.reduce((a, b) => b.v.block > a.v.block ? b : a).v;
  return done(address, exact(top.v, info.decimals), SHOWN[t.symbol] || t.symbol || info.symbol || 'tokens', got, got.every(g => g.v.v === top.v), { token_contract: t.address, block_number: top.block });
}
async function findToken(raw, chain) {
  const a = readAddress(raw); if (a?.bad) return { why: `${a.bad} has a typing mistake: its capital letters do not match the address.` }; if (a) return { address: a.ok };
  const dot = dotted(raw).match(/\b[a-z0-9]{2,10}\.[a-z]{1,3}\b/i)?.[0]; if (dot) return { why: `we do not know the token "${dot}" on ${chain.name}. Give its contract address.` };
  const list = TOKENS[chain.key] || {}, words = dotted(raw).toUpperCase().replace(/\bUSD COIN\b/g, 'USDC').replace(/\bWRAPPED (BITCOIN|BTC)\b/g, 'WBTC').replace(/\bWRAPPED (ETHER|ETHEREUM|ETH)\b/g, 'WETH').replace(/\bSHIBA INU\b/g, 'SHIB').replace(/₮/g, 'T').split(/[^A-Z0-9]+/).filter(Boolean), names = { TETHER: 'USDT', CHAINLINK: 'LINK', UNISWAP: 'UNI', PANCAKESWAP: 'CAKE', USDM: 'CUSD', EURM: 'CEUR', SHIBA: 'SHIB' };
  const hit = words.map(w => list[w] ? w : list[names[w]] ? names[w] : null).find(Boolean); if (hit) return { address: list[hit], symbol: hit };
  return { why: `we do not know the token "${String(raw).trim().slice(0, 40)}" on ${chain.name}. Give its contract address.` };
}

// ---------- supply ----------
export async function supply(rawToken, rawChain) {
  const text = dotted(String(rawToken ?? '').trim()), fields = { total_supply: null }; if (!text) return none(fields, 'name a token, for example USDC on Base.');
  const other = OTHER.test(text.toLowerCase()) || (rawChain && !findChain(rawChain)), addr = readAddress(text), known = c => Object.keys(TOKENS[c.key] || {});
  if (other) return none(fields, notRead(rawChain || text));
  const on = text.match(/\b(?:on|in)\s+(?:the\s+)?([a-z0-9 .-]+)/i)?.[1], chain = findChain(rawChain) || findChain(on) || (text.match(/\b(?:ERC-?20)\b/i) && findChain('ethereum'));
  const rest = on ? text.slice(0, text.search(/\b(?:on|in)\s+(?:the\s+)?[a-z0-9 .-]+/i)) : text, sym = addr ? null : readSymbol(rest), coin = sym && CHAINS.find(c => c.coin.toUpperCase() === sym);
  if (!addr && coin && !(sym === 'ETH' && chain && chain.key !== 'ethereum' && chain.coin !== 'ETH')) return coinSupply(sym);
  const where = chain || CHAINS.find(c => c.key === 'ethereum');
  if (where.key === 'solana') {
    const mint = TOKENS.solana[sym] || text.match(/\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/)?.[0]; if (!mint) return none(fields, `we do not know that token on Solana. Give its mint address.`);
    const got = await askAll(where, async u => { const r = await rpc(u, 'getTokenSupply', [mint]); return { v: BigInt(r.value.amount), d: r.value.decimals, block: r.context.slot }; }), top = got.reduce((a, b) => b.v.block > a.v.block ? b : a).v, s = exact(top.v, top.d), agree = got.every(g => g.v.v === top.v), reason = `The total supply of ${TOKENS.solana[sym] ? sym : mint} on Solana is ${say(s)} tokens at slot ${top.block}.${agreed(got, agree)}`;
    return { total_supply: Number(s), answer: reason, total_supply_exact: s, token_symbol: TOKENS.solana[sym] ? sym : null, token_contract: mint, decimals: top.d, ...stamp(where, got, agree, { block_number: top.block }), verdict: 'read', reason };
  }
  if (!where.evm) return none(fields, `${where.name} has no token contracts. Its own coin is ${where.coin}.`);
  let t = await findToken(sym && !/[a-z0-9]\.[a-z]/i.test(rest) && (TOKENS[where.key]?.[sym] || !/\s/.test(rest.trim())) ? sym : rest, where);
  if (t.why && !chain && !addr) { const c = CHAINS.find(c => c.evm && known(c).includes(sym)); if (c) return supply(`${sym} on ${c.name}`); }
  if (t.why) return none(fields, t.why);
  const read = async u => { const [s, dead, zero, n] = await Promise.all([call(u, t.address, '0x18160ddd').then(uint), holds(u, t.address, DEAD).catch(() => null), holds(u, t.address, '0x' + '0'.repeat(40)).catch(() => null), rpc(u, 'eth_blockNumber', [])]); return { v: s, burnt: dead == null && zero == null ? null : (dead || 0n) + (zero || 0n), block: Number(big(n)) }; };
  let got, info; try { [got, info] = await Promise.all([askAll(where, read), tokenInfo(where, t.address)]); } catch (e) { if (e.reverted) return none({ ...fields, token_contract: t.address }, `${t.address} is not a token contract on ${where.name}.`); throw e; }
  if (t.symbol && !sameToken(t.symbol, info.symbol)) return none(fields, `the contract we have for ${t.symbol} calls itself ${info.symbol}, so no figure is given.`);
  const top = got.reduce((a, b) => b.v.block > a.v.block ? b : a).v, s = exact(top.v, info.decimals), agree = got.every(g => g.v.v === top.v), label = SHOWN[t.symbol] || t.symbol || info.symbol || 'This token';
  if (top.burnt != null && top.burnt > top.v) top.burnt = null;
  const burnt = top.burnt == null ? null : exact(top.burnt, info.decimals), reason = `The total supply of ${label} on ${where.name} is ${say(s)} tokens at block ${top.block}, read from contract ${t.address}.${top.burnt > 0n ? ` Of these, ${say(burnt)} sit in burn addresses and can never move.` : ''}${agreed(got, agree)}`;
  return { total_supply: Number(s), answer: reason, total_supply_exact: s, burnt_balance: burnt == null ? null : Number(burnt), supply_not_burnt: burnt == null ? null : Number(exact(top.v - top.burnt, info.decimals)), token_symbol: label, token_contract: t.address, decimals: info.decimals, ...stamp(where, got, agree, { block_number: top.block }), verdict: 'read', reason };
}
async function coinSupply(sym) {
  if (sym === 'BTC') {
    const chain = CHAINS.find(c => c.key === 'bitcoin'), got = await askAll(chain, async u => number(await http(`${u}/blocks/tip/height`, { text: true }), 1)), h = Math.max(...got.map(g => g.v)); let left = h + 1, r = 5000000000n, sats = 0n; while (left > 0 && r > 0n) { const n = Math.min(left, 210000); sats += BigInt(n) * r; left -= n; r /= 2n; }
    const s = exact(sats, 8), reason = `${say(s)} BTC have been issued up to block ${h}, worked out from Bitcoin's fixed schedule. The limit is 21 million. A few early miners claimed slightly less than allowed, so the spendable total is a little lower.`;
    return { total_supply: Number(s), answer: reason, total_supply_exact: s, token_symbol: 'BTC', max_supply: 21000000, ...stamp(chain, got, got.every(g => Math.abs(g.v - h) < 2), { block_number: h }), verdict: 'read', reason };
  }
  const p = await priceOf(sym); if (!p.supply) { if (p.dead) throw new Upstream('No supply source answered just now.'); return none({ total_supply: null }, `${sym} is a network's own coin, with no contract to read, and no source gave its supply just now.`); }
  const reason = `The total supply of ${p.name} (${sym}) is ${say(String(p.supply))}, as reported by CoinGecko. It is a network's own coin, so there is no contract to read it from.`;
  return { total_supply: p.supply, answer: reason, token_symbol: sym, circulating_supply: p.circulating ?? null, chain: null, as_of: new Date().toISOString(), confidence: 0.8, verdict: 'reported', reason, source: SAID.CoinGecko };
}
