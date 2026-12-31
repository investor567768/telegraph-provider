// Questions about execution that bring their own quotes, name a market we cannot quote, or ask how a large order should be placed.
// Nothing here is read live, and each answer says so.
import { usd, pct } from './figures.js';
const NUM = String.raw`\$?\s?(\d[\d,]*(?:\.\d+)?)\s*(k|m|bn|b|thousand|million|billion)?\b`, K = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9 };
const val = (n, k) => Number(String(n).replace(/,/g, '')) * (K[String(k || '').toLowerCase()] || 1), f = n => n.toLocaleString('en-US', { maximumFractionDigits: n >= 100 ? 2 : 6 });
const NAMES = String.raw`Uniswap(?: ?[vV][234])?|Curve|Balancer|SushiSwap|Sushi|PancakeSwap|Aerodrome|Velodrome|Raydium|Orca|Meteora|Jupiter|1inch|0x|CoW ?Swap|Matcha|ParaSwap|KyberSwap|Camelot|Trader ?Joe|Maverick|Fluid|Binance|Coinbase|Kraken|OKX|Bybit|Bitstamp|Hyperliquid|dYdX|NYSE|NASDAQ|(?:Venue|Route|Pool|Exchange|Path|Option|DEX|Broker|Market) ?(?:[A-Z]|\d)`;
const given = 'This is worked out from the figures in the question, not read live.';

/** Venues listed with their own quotes, or with their own costs in per cent. */
export function fromQuotes(q) {
  const t = String(q || ''), marks = [...t.matchAll(new RegExp(`\\b(${NAMES})(?![\\w])`, 'g'))].map(m => ({ name: m[1], at: m.index, end: m.index + m[0].length })).filter((m, i, l) => l.findIndex(x => x.name.toLowerCase() === m.name.toLowerCase()) === i);
  if (marks.length < 2) return null;
  const parts = marks.map((m, i) => ({ name: m.name, text: t.slice(m.end, marks[i + 1]?.at ?? t.length).split(/[?!]/)[0] })), first = t.slice(0, marks[0].at), all = `${first} ${t.slice(marks.at(-1).at)}`;
  const size = [...t.matchAll(new RegExp(String.raw`\$\s?(\d[\d,]*(?:\.\d+)?)\s*(k|m|bn|b|thousand|million|billion)?\b`, 'gi'))].map(m => val(m[1], m[2])).sort((a, b) => b - a)[0] || null;
  const cost = s => { let total = 0, n = 0, flat = 0; for (const m of s.matchAll(/(\d+(?:\.\d+)?)\s*(%|percent|bps|basis points?)/gi)) { total += Number(m[1]) / (/%|percent/i.test(m[2]) ? 1 : 100); n++; } const g = s.match(/(?:\b(?:gas|network fee|fixed fee|commission)\b[^\d$%]{0,18}\$\s?(\d[\d,]*(?:\.\d+)?)(?!\s*%))|(?:\$\s?(\d[\d,]*(?:\.\d+)?)\s*(?:in |of |for )?(?:gas|network fees?|commission))/i); if (g) { flat = val(g[1] || g[2]); n++; } return n ? { total, flat } : null; };
  // quotes: what each one gives back
  const outs = parts.map(p => { const s = p.text.replace(/\$?\s?\d[\d,]*(?:\.\d+)?\s*(?:in |of |for )?(?:gas|fees?|%|bps)|(?:gas|fees?)[^\d$]{0,12}\$?\s?\d[\d,]*(?:\.\d+)?/gi, ' '), m = s.match(new RegExp(String.raw`^[^\d$]{0,60}${NUM}\s*([A-Za-z]{2,6})?`)); return m && !/^\s*(?:%|bps|percent)/i.test(s.slice(m.index + m[0].length)) && val(m[1], m[2]) > 0 ? { name: p.name, out: val(m[1], m[2]), unit: /^[A-Z]{3,6}$/.test(m[3] || '') ? m[3] : null, flat: cost(p.text)?.flat || 0 } : null; });
  if (/\b(?:quotes?|quoted|returns?|gives?|offers?|outputs?|receive|get)\b/i.test(t) && outs.every(Boolean) && Math.max(...outs.map(o => o.out)) / Math.min(...outs.map(o => o.out)) < 1.5) {
    const unit = outs.find(o => o.unit)?.unit || '', dollar = !unit || /USD|DAI/.test(unit), flats = [...t.matchAll(/gas[^$]{0,30}\$\s?(\d+(?:\.\d+)?)(?:\s*(?:and|,|versus|vs\.?)\s*\$\s?(\d+(?:\.\d+)?))?/gi)].at(-1); if (flats?.[2] && outs.length === 2) { outs[0].flat = Number(flats[1]); outs[1].flat = Number(flats[2]); }
    const net = outs.map(o => ({ ...o, net: dollar ? o.out - o.flat : o.out })).sort((a, b) => b.net - a.net), [b, n] = net;
    return { answer: `${b.name} is the best route. ${net.map(o => `${o.name} returns ${f(o.out)}${unit ? ' ' + unit : ''}${o.flat && dollar ? `, or ${f(o.net)} after $${f(o.flat)} of gas` : ''}`).join('; ')}. That is ${f(b.net - n.net)}${unit ? ' ' + unit : ''} more than ${n.name} (${pct(100 * (b.net / n.net - 1))}). What counts is the amount received after every fee, not the fee alone. ${given}`, best_route: b.name, amount_out: b.net, basis: 'the question' };
  }
  const costs = parts.map(p => ({ name: p.name, ...(cost(p.text) || { none: true }) })); if (costs.some(c => c.none)) return null;
  const sum = c => (size ? size * c.total / 100 + c.flat : null), rank = [...costs].sort((a, b) => (size ? sum(a) - sum(b) : a.total - b.total)), [b, n] = rank;
  return { answer: `${b.name} is the best route${size ? ` for ${usd(size)}` : ''}. Adding fees, slippage and gas, ${rank.map(c => `${c.name} costs ${pct(c.total)}${c.flat ? ` plus $${f(c.flat)}` : ''}${size ? `, which is $${f(sum(c))}` : ''}`).join('; ')}.${size ? ` Choosing ${b.name} over ${n.name} saves $${f(sum(n) - sum(b))}, and about $${f(size - sum(b))} arrives.` : ''} ${given}`, best_route: b.name, amount_out: size ? size - sum(b) : null, basis: 'the question' };
}

const STABLE = /^(?:USDC|USDT|DAI|USDE|PYUSD|FRAX|USDS|LUSD|GHO|USDBC|USDCE|FDUSD|TUSD|CUSD)$/;
/** How to place an order that we could not quote live. It names the usual venues and never a price. */
export function guide(q, { from, to, amount, chain } = {}) {
  const t = String(q || ''), has = re => re.test(t), A = from && from.replace(/^W(?=ETH|BTC|BNB)/, ''), B = to && to.replace(/^W(?=ETH|BTC|BNB)/, ''), pair = A && B ? `${amount ? f(amount) + ' ' : ''}${A} into ${B}` : null;
  const crypto = has(/\b(?:swap\w*|dex\w*|token|pool|amm|eth|btc|sol|usdc|usdt|dai|crypto|on-?chain|aggregators?|uniswap|curve|jupiter|1inch|bridge|arbitrum|base|solana|ethereum)\b/i) || pair;
  if (!crypto && !has(/\b(?:order|execut\w*|route|routing|venue|broker|shares|stock|twap|vwap|slippage|liquidity|dark pools?|fx|futures)\b/i)) return null;
  const sol = has(/\bsolana\b|\bSOL\b|\bjupiter\b|\braydium\b/i) || chain === 'solana', stable = A && B && STABLE.test(A.toUpperCase()) && STABLE.test(B.toUpperCase()), cross = has(/\bbridg\w*|cross-?chain|from (?:base|ethereum|arbitrum|optimism|polygon|solana)\b.*\bto (?:base|ethereum|arbitrum|optimism|polygon|solana)\b/i), cex = has(/\b(?:centrali[sz]ed|cex|order books?|binance|coinbase|kraken|okx|bybit)\b/i), stocks = !crypto || has(/\b(?:shares|stocks?|equit\w+|nasdaq|nyse|dark pools?)\b/i);
  const say = [];
  if (stocks) say.push('Send the order through a smart order router that compares the lit exchanges and dark pools on the all-in price: displayed price, access fee or rebate, and expected market impact.', 'A small order can take the best displayed price at once. A large one, say above 1% of the day\'s volume, should be cut into pieces with VWAP or TWAP, or shown to a dark pool first, so that it does not move the price.');
  else {
    if (cross) say.push('Compare two paths by what finally arrives: swap first and then bridge, or bridge a stablecoin and swap on the other side. Moving USDC by Circle\'s CCTP has no slippage, so for USDC it is usually best to bridge first and swap where the pools are deeper. An intent bridge such as Across is faster and charges a small spread.');
    else if (sol) say.push(`${pair ? `For ${pair}, the` : 'The'} best route on Solana is normally through Jupiter, which splits an order across Raydium, Orca and Meteora pools and compares the output of each path.`);
    else if (cex) say.push(`${pair ? `For ${pair}, use` : 'Use'} the exchange with the deepest order book for the pair after its taker fee, which is often Binance, with Coinbase or Kraken for dollar pairs. Add up the asks or bids to the full size on each book, then add the fee and the withdrawal cost.`);
    else if (stable) say.push(`${pair ? `For ${pair}, a` : 'A'} pool made for stablecoins is normally the best route: Curve or a Uniswap 0.01% pool. Their liquidity sits close to $1, so even a large swap slips very little.`);
    else say.push(`${pair ? `For ${pair}, compare` : 'Compare'} the full output from an aggregator such as 1inch, CoW Swap or 0x, which checks Uniswap, Curve, Balancer and other pools and splits the order where that returns more.${pair ? ` The 0.05% Uniswap pools usually suit the largest pairs, and a path through ${/ETH/.test(A + B) ? 'USDC' : 'WETH or USDC'} suits a token with no deep direct pool.` : ''}`);
    say.push('Choose the route with the largest amount received after pool fees, price impact and gas, not the one with the lowest fee.', 'For a large order, split it across several pools or over time (TWAP), set a slippage limit, and send it through a private or batch-auction route to avoid sandwich attacks.');
  }
  if (has(/\btwap\b/i)) say.unshift('TWAP cuts an order into equal pieces at regular times, so the average price is close to the time-weighted average. Use it when the order is large against the available depth and there is no hurry. The risk is that the price moves away while you wait.');
  if (has(/\bvwap\b/i)) say.unshift('VWAP trades more when the market trades more, following the usual volume through the day, so the order hides in the flow.');
  if (has(/\bsplit\w*\b/i) && !stocks) say.unshift('Yes, split it when the order is large against any one pool. The money lost to price impact grows faster than the size, so several smaller fills cost less in total. Stop adding venues when the extra gas is more than the slippage it saves.');
  return { answer: `${say.slice(0, 4).join(' ')} This is general guidance: no live quote was read for it.`, best_route: null, amount_out: null, basis: 'general rules', confidence: 0.5, verdict: 'explained' };
}

/** Questions about holders that need no lookup: what the figure means, and how evenly a supply is spread. */
export function holderWords(q) {
  const t = String(q || ''), top = t.match(/top\s*(\d+)[^.?!%]{0,60}?(\d+(?:\.\d+)?)\s*(?:%|percent)/i);
  if (top) { const n = Number(top[1]), p = Number(top[2]); return { answer: `${p >= 50 ? 'No, ownership is concentrated' : p >= 25 ? 'Ownership is fairly concentrated' : 'Ownership looks fairly spread out'}: the top ${n} addresses hold ${pct(p)}. ${p >= 50 ? 'A few of them selling could take most of the money in the pool.' : ''} A holder count does not show this, because many addresses can hold almost nothing. First check whether the top addresses are exchanges, pools or locked contracts, which are not single owners. ${given}`.replace(/ {2,}/g, ' '), holders_count: null, basis: 'the question' }; }
  if (/\b(?:what (?:does|is|are)|mean\w*|why|how (?:is|are|do|does|can) .{0,30}(?:count(?:ed)?|calculated|measured|inflated)|difference|reliable|explain|define)\b/i.test(t) && /\bholders?\b/i.test(t)) return { answer: 'A holder count is the number of distinct addresses with a balance above zero in the token\'s contract. An explorer works it out by adding up every Transfer event. It is not a count of people: one person can own many addresses, and one exchange address can stand for thousands of customers. It can be inflated cheaply by sending dust to many wallets, so read it with the share held by the top addresses and with real trading. Two sources can differ because they update at different times or treat tiny balances differently.', holders_count: null, basis: 'general rules', confidence: 0.6, verdict: 'explained' };
  if (/\b(?:bitcoin|btc)\b/i.test(t) || /\bhow many (?:holders|addresses|wallets)\b.{0,30}\b(?:ETH|ether|ethereum|SOL|solana|BNB)\b(?! (?:chain|mainnet|network))/i.test(t) && !/\b(?:token|on ethereum|on solana)\b/i.test(t)) return { answer: 'A native coin has no token contract, so there is no holder count to read as there is for a token. Explorers give the number of addresses with a balance instead, which counts wallets and not people, and we do not read that figure.', holders_count: null, basis: 'general rules', confidence: 0.5, verdict: 'explained' };
  return null;
}
