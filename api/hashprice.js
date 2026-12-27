// Bitcoin Hashprice: a miner for Telegraph's MINING_HASHPRICE_VERIFY_GENERAL Intent.
//
// Answers "what does one PH/s of hashing power earn per day right now (or at block N)?" from
// the chain itself, not from a third-party index. The arithmetic is shown in every answer:
//
//   expected blocks per day for 1 PH/s = 1e15 * 86400 / (difficulty * 2^32)
//   hashprice (sats/PH/day)            = expected blocks per day * (block subsidy + average fees)
//   network hashrate (EH/s)            = difficulty * 2^32 / 600 / 1e18   (implied by difficulty)
//
// Subsidy comes from the block height (50 BTC halved every 210,000 blocks). Fees are the average
// over the recent blocks read (up to 15). USD uses the BTC price at the same moment.
//
// Sources (public, no key):
//   Primary   mempool.space API     blocks with difficulty and total fees; BTC/USD price
//   Second    Blockstream Esplora   same block's difficulty (cross-check), and a full fallback that
//                                   reads fees from each block's coinbase transaction
//   Price     Chainlink BTC / USD   read from the blockchain when mempool.space has no price;
//                                   for a past date, CoinGecko's daily price
//
// Scored fields: hashprice_sats_per_ph_day, block_height, hashrate_eh_s, hashprice_usd_per_ph_day.

import { chainlink } from '../lib/chain-facts.js';

const MEMPOOL = 'https://mempool.space/api';
const ESPLORA = 'https://blockstream.info/api';
const HISTORY = 'https://api.coingecko.com/api/v3/coins/bitcoin/history?localization=false&date=';
const TWO32 = 4294967296;
const HALVING = 210000;
const FALLBACK_BLOCKS = 6;

class AnswerError extends Error {
  constructor(status, msg, extra) { super(msg); this.status = status; this.extra = extra; }
}
const iso = d => new Date(d).toISOString().replace(/\.\d{3}Z$/, 'Z');
const round = (n, dp) => Math.round(n * 10 ** dp) / 10 ** dp;

const cache = new Map();
async function get(url, ttlMs, what, asText = false) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttlMs) return hit.body;
  let r;
  try { r = await fetch(url, { headers: { accept: asText ? 'text/plain' : 'application/json', 'user-agent': 'telegraph-provider/1.0 (+https://github.com/investor567768/telegraph-provider)' } }); }
  catch { throw new AnswerError(502, `${what} could not be reached.`); }
  if (r.status === 404) throw new AnswerError(404, `${what} has no record for that.`);
  if (!r.ok) throw new AnswerError(502, `${what} answered HTTP ${r.status}.`);
  const text = await r.text();
  let body = text.trim();
  if (!asText) { try { body = JSON.parse(text); } catch { throw new AnswerError(502, `${what} returned something that is not JSON.`); } }
  cache.set(url, { at: Date.now(), body });
  return body;
}

// --- inputs and arithmetic -----------------------------------------------------------------

// "latest", "", "tip", "now" mean the newest block. Otherwise one whole block number, which may be
// written "block 870,000" or "#870000". Anything else, or another network, is refused.
function parseHeight(raw) {
  const s = String(raw ?? '').trim().toLowerCase();
  if (/\b(litecoin|ltc|dogecoin|doge|kaspa|kas|monero|xmr|ethereum|eth|bitcoin cash|bch|zcash|zec)\b/.test(s)) {
    throw new AnswerError(422, 'This miner answers for Bitcoin only; that network is not covered.');
  }
  const bare = s.replace(/\b(bitcoin|btc|block|network|hashprice|at|the|current|currently|right now|difficulty|fee levels?|and)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (!bare || /^(latest|tip|now|today|newest|most recent|chain ?tip|live|present)$/.test(bare)) return null;
  const digits = s.replace(/\b(bitcoin|btc|block|height|at)\b/g, '').replace(/[#,_\s]/g, '');
  if (/^\d{1,7}$/.test(digits)) return Number(digits);
  const t = parseWhen(s);
  if (t != null) return { at: t };
  // A whole question with no number or date in it ("hashprice at current difficulty?") means now.
  if (!/\d/.test(s)) return null;
  throw new AnswerError(400, `"${raw}" is not a block number or a date. Give a block number such as 870000, a date such as 2026-11-01, or "latest".`);
}

// A date or a relative time, as a Unix time in seconds (block mined at or before it).
function parseWhen(s, now = Date.now()) {
  let m;
  if (/^yesterday\b/.test(s)) return Math.floor((now - DAY) / 1000);
  if ((m = s.match(/^(\d{1,4}) (hour|day|week|month|year)s? ago$/))) return Math.floor((now - +m[1] * { hour: 3600000, day: DAY, week: 7 * DAY, month: 30 * DAY, year: 365 * DAY }[m[2]]) / 1000);
  if ((m = s.match(/^(?:a|one) (day|week|month|year) ago$|^last (week|month|year)$/))) return Math.floor((now - { day: DAY, week: 7 * DAY, month: 30 * DAY, year: 365 * DAY }[m[1] || m[2]]) / 1000);
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[t ](\d{2}):(\d{2})(?::(\d{2}))?z?)?$/))) {
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 23, m[5] ? +m[5] : 59, m[6] ? +m[6] : 59);
    return Math.floor(Math.min(t, now) / 1000);
  }
  if (/[a-z]/.test(s) && /\d{4}/.test(s)) {
    const t = Date.parse(s + (/(utc|gmt|z)$/.test(s) ? '' : ' UTC'));
    if (Number.isFinite(t)) return Math.floor(Math.min(t + (/:\d{2}/.test(s) ? 0 : DAY - 1000), now) / 1000);
  }
  return null;
}
const DAY = 86400000;

const subsidySats = h => {
  const halvings = Math.floor(h / HALVING);
  return halvings >= 64 ? 0 : Math.floor(5000000000 / 2 ** halvings);
};

function compute({ height, difficulty, avgFeesSats, btcUsd }) {
  const subsidy = subsidySats(height);
  const blocksPerDayPerPh = (1e15 * 86400) / (difficulty * TWO32);
  const sats = blocksPerDayPerPh * (subsidy + avgFeesSats);
  return {
    hashprice_sats_per_ph_day: Math.round(sats),
    hashprice_usd_per_ph_day: btcUsd ? round(sats / 1e8 * btcUsd, 2) : null,
    hashprice_sats_per_th_day: round(sats / 1000, 2),
    hashprice_usd_per_th_day: btcUsd ? round(sats / 1e8 * btcUsd / 1000, 4) : null,
    hashrate_eh_s: round(difficulty * TWO32 / 600 / 1e18, 2),
    subsidy_sats: subsidy,
    avg_fees_sats: Math.round(avgFeesSats),
    expected_blocks_per_day_per_ph: blocksPerDayPerPh,
  };
}

// --- sources --------------------------------------------------------------------------------

async function blockAtTime(ts) {
  const b = await get(`${MEMPOOL}/v1/mining/blocks/timestamp/${ts}`, 86400000, 'mempool.space');
  if (!Number.isFinite(b?.height)) throw new AnswerError(404, 'No block was found for that time.');
  return b.height;
}

// Latest only: fees over the last 144 blocks (about one day) and the measured 3-day hashrate.
async function dayStats() {
  const out = {};
  try {
    const r = await get(`${MEMPOOL}/v1/mining/reward-stats/144`, 300000, 'mempool.space reward stats');
    const fee = Number(r?.totalFee), a = Number(r?.startBlock), b = Number(r?.endBlock);
    if (fee > 0 && a && b) out.fees = { avg: fee / (b - a + 1), from: a, to: b, blocks: b - a + 1 };
  } catch { /* keep the 15-block window */ }
  try {
    const h = await get(`${MEMPOOL}/v1/mining/hashrate/3d`, 300000, 'mempool.space hashrate');
    if (Number(h?.currentHashrate) > 0) out.hashrate = Number(h.currentHashrate);
  } catch { /* keep the difficulty-implied figure */ }
  return out;
}

async function fromMempool(height) {
  const url = height == null ? `${MEMPOOL}/v1/blocks` : `${MEMPOOL}/v1/blocks/${height}`;
  const blocks = await get(url, height == null ? 60000 : 86400000, 'mempool.space');
  if (!Array.isArray(blocks) || !blocks.length) throw new AnswerError(502, 'mempool.space returned no blocks.');
  const tip = blocks[0];
  if (height != null && tip.height !== height) throw new AnswerError(404, `Block ${height} is not on mempool.space yet.`);
  const fees = blocks.map(b => b?.extras?.totalFees).filter(Number.isFinite);
  if (!Number.isFinite(tip.difficulty) || !fees.length) throw new AnswerError(502, 'mempool.space blocks lack difficulty or fee totals.');
  return {
    height: tip.height, hash: tip.id, timestamp: tip.timestamp, difficulty: tip.difficulty,
    avgFeesSats: fees.reduce((a, b) => a + b, 0) / fees.length, feeBlocks: fees.length,
    feeRange: [blocks[blocks.length - 1].height, tip.height],
    source: 'mempool.space', source_url: `https://mempool.space/block/${tip.id}`,
  };
}

async function esploraBlock(hash) { return get(`${ESPLORA}/block/${hash}`, 86400000, 'Blockstream Esplora'); }
async function esploraHashAt(height) {
  if (height == null) height = Number(await get(`${ESPLORA}/blocks/tip/height`, 30000, 'Blockstream Esplora', true));
  return get(`${ESPLORA}/block-height/${height}`, 86400000, 'Blockstream Esplora', true);
}

// Full fallback: walk back FALLBACK_BLOCKS blocks; each block's fees = coinbase outputs - subsidy.
async function fromEsplora(height) {
  const blocks = [];
  let hash = await esploraHashAt(height);
  for (let i = 0; i < FALLBACK_BLOCKS && hash; i++) {
    const b = await esploraBlock(hash);
    blocks.push(b); hash = b.previousblockhash;
  }
  const coinbases = await Promise.all(blocks.map(b => get(`${ESPLORA}/block/${b.id}/txs/0`, 86400000, 'Blockstream Esplora')));
  const fees = coinbases.map((txs, i) => {
    const out = (txs?.[0]?.vout || []).reduce((a, v) => a + (v.value || 0), 0);
    return Math.max(0, out - subsidySats(blocks[i].height));
  });
  const tip = blocks[0];
  return {
    height: tip.height, hash: tip.id, timestamp: tip.timestamp, difficulty: tip.difficulty,
    avgFeesSats: fees.reduce((a, b) => a + b, 0) / fees.length, feeBlocks: fees.length,
    feeRange: [blocks[blocks.length - 1].height, tip.height],
    source: 'Blockstream Esplora', source_url: `https://blockstream.info/block/${tip.id}`,
  };
}

async function priceAt(latest, timestamp) {
  try {
    if (latest) {
      const p = await get(`${MEMPOOL}/v1/prices`, 60000, 'mempool.space prices');
      if (Number.isFinite(p?.USD) && p.USD > 0) return { usd: p.USD, source: 'mempool.space prices', time: p.time ? iso(p.time * 1000) : null };
    } else {
      const p = await get(`${MEMPOOL}/v1/historical-price?currency=USD&timestamp=${timestamp}`, 86400000, 'mempool.space prices');
      const row = p?.prices?.[0];
      if (Number.isFinite(row?.USD) && row.USD > 0) return { usd: row.USD, source: 'mempool.space historical price', time: row.time ? iso(row.time * 1000) : null };
    }
  } catch { /* try the backup */ }
  try {
    if (latest) { const p = await chainlink('BTC'); return { usd: p.price, source: 'Chainlink BTC / USD, read from the blockchain', time: iso(p.at * 1000) }; }
    const day = new Date(timestamp * 1000).toISOString().slice(0, 10), p = await get(HISTORY + day.split('-').reverse().join('-'), 86400000, 'CoinGecko price'), usd = Number(p?.market_data?.current_price?.usd);
    if (usd > 0) return { usd, source: `CoinGecko daily price (${day}), Powered by CoinGecko API`, time: null };
  } catch { /* no price */ }
  return null;
}

// --- answer ---------------------------------------------------------------------------------

async function answer(params = {}) {
  let asked = parseHeight(params.block_height ?? params.block ?? params.height ?? params.date);
  let askedTime = null;
  if (asked && typeof asked === 'object') { askedTime = asked.at; asked = await blockAtTime(askedTime); }
  let chain, fellBack = false, primaryError = null;
  try { chain = await fromMempool(asked); }
  catch (e) {
    // Any failure (including "block not found", in case mempool.space is behind) goes to Esplora.
    primaryError = e.message; fellBack = true;
    try { chain = await fromEsplora(asked); }
    catch (e2) {
      if (e2.status === 404 && asked != null) throw new AnswerError(404, `Block ${asked} has not been mined yet, or neither source has it.`);
      throw new AnswerError(502, `Neither chain source answered (${primaryError}; ${e2.message}).`);
    }
  }

  // Cross-check difficulty at the same block on the second source.
  let check = { agreed: null, note: '' };
  if (!fellBack) {
    try {
      const hash = await esploraHashAt(chain.height);
      const b = await esploraBlock(hash);
      const gap = Math.abs(b.difficulty - chain.difficulty) / chain.difficulty;
      check = gap < 1e-6
        ? { agreed: true, note: 'Blockstream Esplora reports the same difficulty for this block.' }
        : { agreed: false, note: `Blockstream Esplora reports a difficulty ${round(gap * 100, 4)}% different for this block.` };
    } catch { check = { agreed: null, note: 'The second source (Blockstream Esplora) could not be reached for a cross-check.' }; }
  } else {
    check = { agreed: null, note: `Primary source failed (${primaryError}); computed from Blockstream Esplora alone.` };
  }

  // For the newest block, average fees over a full day of blocks and report the measured hashrate.
  let measured = null;
  if (asked == null && !fellBack) {
    const day = await dayStats();
    if (day.fees && day.fees.to === chain.height) { chain.avgFeesSats = day.fees.avg; chain.feeBlocks = day.fees.blocks; chain.feeRange = [day.fees.from, day.fees.to]; }
    if (day.hashrate) measured = day.hashrate;
  }
  const price = await priceAt(asked == null, chain.timestamp);
  const r = compute({ height: chain.height, difficulty: chain.difficulty, avgFeesSats: chain.avgFeesSats, btcUsd: price?.usd });
  const confidence = check.agreed === true ? 1 : check.agreed === false ? 0.6 : 0.85;
  const btc = (r.subsidy_sats / 1e8).toString();
  const usdText = r.hashprice_usd_per_ph_day != null ? ` (about $${r.hashprice_usd_per_ph_day.toFixed(2)} at $${Math.round(price.usd).toLocaleString('en-US')} per BTC)` : ' (no BTC price was available, so the USD figure is left empty)';

  return {
    network: 'bitcoin',
    block_height: chain.height,
    block_hash: chain.hash,
    block_time: iso(chain.timestamp * 1000),
    hashprice_sats_per_ph_day: r.hashprice_sats_per_ph_day,
    hashprice_usd_per_ph_day: r.hashprice_usd_per_ph_day,
    hashprice_sats_per_th_day: r.hashprice_sats_per_th_day,
    hashprice_usd_per_th_day: r.hashprice_usd_per_th_day,
    hashrate_eh_s: measured ? round(measured / 1e18, 2) : r.hashrate_eh_s,
    hashrate_basis: measured ? 'measured over the last 3 days (mempool.space)' : 'implied by difficulty (difficulty x 2^32 / 600 s)',
    hashrate_implied_eh_s: r.hashrate_eh_s,
    hashprice_sats_per_ph_day_at_measured_hashrate: measured ? Math.round((86400 / 600) * (r.subsidy_sats + r.avg_fees_sats) * 1e15 / measured) : null,
    asked_time: askedTime ? iso(askedTime * 1000) : null,
    difficulty: chain.difficulty,
    subsidy_sats: r.subsidy_sats,
    avg_fees_sats: r.avg_fees_sats,
    fee_window: { blocks: chain.feeBlocks, from_height: chain.feeRange[0], to_height: chain.feeRange[1] },
    btc_usd: price ? price.usd : null,
    price_source: price ? price.source : null,
    formula: 'sats/PH/day = 1e15 x 86400 / (difficulty x 2^32) x (subsidy + average fees)',
    cross_check: check,
    source_url: chain.source_url,
    sources: [chain.source, ...(fellBack ? [] : ['Blockstream Esplora (cross-check)']), ...(price ? [price.source] : [])],
    verdict: 'computed',
    confidence,
    reason: `At block ${chain.height.toLocaleString('en-US')} (difficulty ${chain.difficulty.toExponential(4)}), 1 PH/s earns about ${r.hashprice_sats_per_ph_day.toLocaleString('en-US')} sats a day${usdText}: a ${btc} BTC subsidy plus ${r.avg_fees_sats.toLocaleString('en-US')} sats average fees over the last ${chain.feeBlocks} blocks. ${measured ? `Network hashrate is ${round(measured / 1e18, 2)} EH/s measured over 3 days (${r.hashrate_eh_s} EH/s implied by difficulty).` : `Network hashrate implied by difficulty is ${r.hashrate_eh_s} EH/s.`}${askedTime ? ` Block ${chain.height} is the last one mined at or before ${iso(askedTime * 1000)}.` : ''} ${check.note}`,
    checked_at: iso(new Date()),
  };
}

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const params = Object.fromEntries(url.searchParams.entries());
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('access-control-allow-origin', '*');
  try {
    res.statusCode = 200;
    res.end(JSON.stringify(await answer(params)));
  } catch (e) {
    const status = e instanceof AnswerError ? e.status : 500;
    res.statusCode = status;
    res.end(JSON.stringify({ verdict: status === 422 ? 'not_covered' : status === 404 ? 'not_found' : 'error', confidence: 0, error: e.message, reason: e.message, ...(e.extra || {}), checked_at: iso(new Date()) }));
  }
}

export { answer, parseHeight, parseWhen, subsidySats, compute, AnswerError, cache };
