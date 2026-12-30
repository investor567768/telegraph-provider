// The parts of a transaction question that a lookup alone cannot answer:
//  1. "The receipt shows status 0x0 and 48,000 gas at 20 gwei. Did it go through, and what did it cost?" gives the facts, so
//     they are read and worked out here.
//  2. "Did 0x… send 2 ETH to 0x… in block 19000000?" makes claims, so each one is checked against the chain.
//  3. "Does a failed transaction still cost gas?" is answered from a short list of rules.
// No language model. An answer worked out from the question says so.
import { generalAnswer } from './tx-rules.js';
const UNIT = { wei: 1e-18, gwei: 1e-9 }, COINS = 'ETH|BNB|POL|MATIC|AVAX|CELO|xDAI|SOL|BTC';
const NUM = String.raw`(\d[\d,]*(?:\.\d+)?)`;
const n = s => (s == null ? null : Number(String(s).replace(/,/g, '')));
const pick = (q, ...res) => { for (const re of res) { const m = q.match(re); if (m) return n(m[1]); } return null; };
const show = x => { const s = x >= 1e6 ? String(Math.round(x)) : x.toFixed(12).replace(/\.?0+$/, ''); const [i, f] = s.split('.'); return i.replace(/\B(?=(\d{3})+$)/g, ',') + (f ? '.' + f : ''); };

/** The facts a question states about a transaction. Null when it states none. */
export function facts(question) {
  const q = String(question || '').replace(/0x[0-9a-fA-F]{40,}/g, ' ');
  const flag = q.match(/\bstatus(?:\s+(?:field|code|flag|value))?["'`\s]*(?:is|of|was|as|shows?|reads?|equals|returned|=|:|,)*["'`\s]*(0x0?[01]\b|[01]\b(?!\s*(?:eth|gwei|confirm))|success\w*|succeeded|fail\w*|revert\w*|confirmed|pending)/i)?.[1]?.toLowerCase();
  const told = q.replace(/[^.;!\n]*\?/g, s => (/\b(?:if|when|where|given|shows?|showing|with|but|and it|which|that)\b/i.test(s) ? s : ' '));
  const said = re => re.test(told);
  const out = {
    status: flag ? (/^0x0?1$|^1$|succ|confirmed/.test(flag) ? 'confirmed' : flag === 'pending' ? 'pending' : 'failed')
      : said(/\bout of gas\b|\breverted\b|\bexecution reverted\b|\btransaction (?:has )?failed\b/i) ? 'failed'
      : said(/\b(?:blockNumber|block number|block hash|receipt)\b["'`\s]*(?:is|=|:|of|was|returns?)*["'`\s]*(?:null|none|empty|missing)\b|\bstill (?:pending|in the mempool)\b|\bin the mempool\b|\bno receipt\b|\bnot (?:yet )?(?:been )?(?:mined|included)\b/i) ? 'pending' : null,
    gas: pick(q, new RegExp(`\\bgas[ _]?used["'\`\\s]*(?:is|was|of|=|:)*["'\`\\s]*${NUM}`, 'i'), new RegExp(`\\b(?:used|uses|consumed|consumes|burned|using|costs?)\\s+${NUM}\\s*(?:units of )?gas\\b`, 'i'), new RegExp(`${NUM}\\s*(?:units of )?gas (?:was |were )?(?:used|consumed)`, 'i'), new RegExp(`${NUM}\\s*gas\\b(?!\\s*limit)`, 'i')),
    limit: pick(q, new RegExp(`\\bgas[ _]?limit["'\`\\s]*(?:is|was|of|=|:)*["'\`\\s]*${NUM}`, 'i'), new RegExp(`${NUM}\\s*gas limit`, 'i')),
    gwei: pick(q, new RegExp(`\\b(?:effective[ _]?)?gas[ _]?price["'\`\\s]*(?:is|was|of|=|:)*["'\`\\s]*${NUM}\\s*gwei`, 'i'), new RegExp(`\\bat\\s+(?:an? (?:\\w+ ){0,3}of\\s+)?${NUM}\\s*gwei`, 'i')),
    base: pick(q, new RegExp(`\\bbase fee(?: per gas)?\\s*(?:is|was|of|=|:)*\\s*${NUM}\\s*gwei`, 'i')),
    tip: pick(q, new RegExp(`\\b(?:priority fee|tip)(?: per gas)?\\s*(?:is|was|of|=|:)*\\s*${NUM}\\s*gwei`, 'i')),
    block: pick(q, /\b(?:in|at|mined in|included in|confirmed in)\s+block\s*(?:number\s*)?#?(\d[\d,]{2,})/i, /\bblock[ _]?number["'`\s]*(?:is|was|of|=|:)*["'`\s]*(\d[\d,]{2,})/i),
    head: pick(q, /\b(?:latest|current|head|newest|tip)(?: chain)?(?: block| height)*(?: number| height)?["'`\s]*(?:is|was|of|=|:|at|now)*["'`\s]*#?(\d[\d,]{2,})/i, /\bchain is (?:now )?at (?:block )?#?(\d[\d,]{2,})/i),
    coin: q.match(new RegExp(`\\b(${COINS})\\b`))?.[1] || (/\bpolygon\b/i.test(q) ? 'POL' : /\b(?:bsc|bnb)\b/i.test(q) ? 'BNB' : /\bavalanche\b/i.test(q) ? 'AVAX' : 'ETH'),
  };
  const v = q.match(new RegExp(`${NUM}\\s*(${COINS}|wei)\\b`, 'i')); out.value = v ? n(v[1]) * (UNIT[v[2].toLowerCase()] || 1) : null;
  if (out.gwei == null && out.base != null) out.gwei = out.base + (out.tip || 0);
  if (out.gas == null && out.status === 'failed' && /\bout of gas\b/i.test(q)) out.gas = out.limit;
  return out.status || (out.gas != null && out.gwei != null) || (out.block != null && out.head != null) ? out : null;
}

/** An answer worked out from the facts in the question. `note` says what the chain itself had, when it was asked. */
export function fromFacts(question, note = '') {
  const f = facts(question); if (!f) return null;
  const fee = f.gas != null && f.gwei != null ? (f.gas * f.gwei) / 1e9 : null, depth = f.block != null && f.head != null && f.head >= f.block ? f.head - f.block + 1 : null;
  const lead = { confirmed: 'The transaction succeeded: a receipt status of 1 (0x1) means it was included in a block and executed.', failed: `The transaction failed${f.limit != null && f.gas != null && f.gas >= f.limit ? ' because it ran out of gas' : ''}: it was included in a block but reverted (status 0, or 0x0), so its transfer and other changes were undone.`, pending: 'The transaction is still pending: it is in no block yet, so it has not succeeded or failed, and nothing has moved.' }[f.status];
  const parts = [lead,
    fee != null ? `The fee ${f.status === 'pending' ? 'would be' : 'was'} ${show(fee)} ${f.coin} (${show(f.gas)} gas × ${show(f.gwei)} gwei).${f.status === 'failed' ? ' It is still charged, because the network did the work.' : ''}` : f.status === 'failed' ? 'The gas it used is still charged.' : null,
    f.status === 'failed' && f.value ? `The ${show(f.value)} ${f.coin} stayed with the sender.` : null,
    fee != null && f.value && f.status === 'confirmed' ? `With the ${show(f.value)} ${f.coin} sent, the sender paid ${show(f.value + fee)} ${f.coin} in all.` : null,
    depth != null ? `It has ${show(depth)} confirmation${depth === 1 ? '' : 's'}: block ${f.block} to block ${f.head}, counting its own.` : null].filter(Boolean);
  return { answer: `${parts.join(' ')} ${note || 'This is worked out from the facts in the question, not read from the chain.'}`, status: f.status, block_number: f.block, value_eth: f.value, ...(f.gas != null && { gas_used: f.gas }), ...(fee != null && { fee_paid: show(fee), coin: f.coin }), ...(depth != null && { confirmations: depth }), basis: 'the question', confidence: note ? 0.6 : 0.8, verdict: f.status || 'worked_out', as_of: new Date().toISOString() };
}

const units = q => {
  const m = q.match(new RegExp(`${NUM}\\s*(gwei|wei)\\b[^?]*\\b(?:in|to|into|as)\\s+(${COINS}|ether)\\b`, 'i')) || q.match(/(\d{12,})()\s*(?:wei\b|(?=[^?]*\bwei\b))/i); if (!m) return null;
  const amount = show(n(m[1]) * UNIT[(m[2] || 'wei').toLowerCase()]), coin = !m[3] || /ether/i.test(m[3]) ? 'ETH' : m[3].toUpperCase();
  return m[2]?.toLowerCase() === 'gwei' ? `${m[1]} gwei is ${amount} ${coin}, because 1 ${coin} is 1,000,000,000 gwei. A gas price is for each unit of gas, so the fee is that price multiplied by the gas used.` : `${m[1]} wei is ${amount} ${coin}, because 1 ${coin} is 1,000,000,000,000,000,000 wei (10^18).`;
};
/** What to say when the question has no usable id. */
export function withoutId(question) {
  const q = String(question || ''), meaning = /\b(?:what does|meaning of|what do)\b[^?]*\bmean/i.test(q) && facts(q)?.gas == null, told = meaning ? null : fromFacts(q); if (told) return told;
  const near = q.match(/\b0x[0-9a-fA-F]+\b/g)?.find(h => h.length !== 66 && h.length !== 42 && h.length > 12);
  const text = near ? `That is not a valid transaction hash, so no transaction can be looked up. It has ${near.length - 2} characters after 0x, and a hash has 64. It may have been cut short or mistyped.` : units(q) ?? generalAnswer(q);
  return text ? { answer: text, status: near ? 'invalid_hash' : null, block_number: null, value_eth: null, basis: near ? 'the hash as written' : 'general rules', confidence: 0.8, verdict: near ? 'invalid_hash' : 'explained', as_of: new Date().toISOString() } : null;
}

const same = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase(), near = (a, b) => a === b || Math.abs(a / b - 1) < 0.005;
/** What a yes-or-no question claims about a transaction, each checked: [{ ok, say }]. */
// A figure given to two digits or more is right when the real one rounds to it.
const fits = (said, real) => { const v = n(said), d = String(said).replace(/[,.]/g, '').replace(/^0+/, '').length; return near(v, real) || (d >= 2 && Number(real.toPrecision(d)) === v); };
const FEE = [/\b(?:fees?|gas cost|cost)\b(?:\s+(?:paid|of|was|is|were|about|around|exactly|only|equal(?:s|ed)?|to|came|charged|for|the|it|transaction|in|total|a|sender)){0,5}\s*[:=~]?\s*(\d[\d,]*(?:\.\d+)?)\s*(gwei|(?:test )?[A-Za-z]{2,5})\b/i, /(?<![\w.])(\d[\d,]*(?:\.\d+)?)\s*(gwei|(?:test )?[A-Za-z]{2,5})\s+(?:(?:in|as|for|of|a|the|total|transaction|network|gas)\s+){0,4}(?:fees?|gas)\b/i];
const GAS = [/\bgas used\b\s*(?:was|is|of|:|=|equals?)?\s*(\d[\d,]{3,})\b/i, /\b(?:used|consumed|burned|using)\s+(?:exactly |about )?(\d[\d,]{3,})\s+(?:units of )?gas\b/i], PRICE = /\bgas price\b\s*(?:was|is|of|:|=)?\s*(\d[\d,]*(?:\.\d+)?)\s*gwei\b/i;
export function checks(question, o) {
  const q = String(question || ''), out = [];
  if (!/^\s*(?:please |can you |could you )*(?:is|are|was|were|did|does|do|has|have|verify|confirm|check|true)\b|\b(?:is it true|true or false|is this (?:true|correct|right)|correct\?|verify that|confirm that|claims?)\b|[.!?]\s+(?:did|was|has|is|does)\b/i.test(q)) return out;
  let text = q.replace(/\b0x[0-9a-fA-F]{64}\b|\b[0-9a-fA-F]{64}\b/g, ' ');
  // The gas price, the gas used and the fee are taken out first, so that none of them is read as the amount sent.
  const cost = [], take = re => { const m = text.match(re); if (m) text = text.replace(m[0], ' '); return m; }, coin = String(o.coin || '').replace(/^test /, '');
  const price = take(PRICE); if (price && o.gas_price_gwei) cost.push({ ok: fits(price[1], Number(o.gas_price_gwei)), say: `the gas price was ${show(Number(o.gas_price_gwei))} gwei` });
  const used = take(GAS[0]) || take(GAS[1]); if (used && o.gas_used != null) cost.push({ ok: n(used[1]) === o.gas_used, say: `it used ${show(o.gas_used)} gas` });
  const paid = FEE.map(re => text.match(re)).find(m => m && (/^gwei$/i.test(m[2]) || same(m[2].replace(/^test /i, ''), coin)));
  if (paid) { text = text.replace(paid[0], ' '); const real = o.fee_paid == null ? null : Number(o.fee_paid) * (/gwei/i.test(paid[2]) ? 1e9 : 1); if (real) cost.push({ ok: fits(paid[1], real), say: `the fee was ${o.fee_paid} ${o.coin}` }); }
  const asksOk = /\b(?:succe\w+|go(?:ne)? through|went through|confirmed|complete\w*|mined|included)\b/i.test(text), asksBad = /\b(?:fail\w*|revert\w*)\b/i.test(text);
  if (asksOk !== asksBad && o.status !== 'pending' && !o.no_success_flag) out.push({ plain: true, ok: asksOk ? o.status === 'confirmed' : o.status === 'failed', say: `it ${o.status === 'confirmed' ? 'succeeded' : 'failed'}` });
  if (asksOk && !asksBad && o.status === 'pending') out.push({ plain: true, ok: false, say: 'it is still pending' });
  const sym = o.token_transfer?.symbol, real = o.token_transfer ? Number(o.token_transfer.amount) : o.value_exact == null ? null : Number(o.value_exact), unit = sym || o.coin;
  const m = text.match(/(?<![\w.])(\d[\d,]*(?:\.\d+)?)\s*([A-Za-z]{2,6})\b/g)?.map(x => x.match(/([\d,.]+)\s*([A-Za-z]+)/)).find(x => same(x[2], String(unit || '').replace(/^test /, '')));
  // A reverted payment moved nothing, so "did it send 1 ETH?" and "did the sender lose it?" are both answered no.
  const lost = /\b(?:los[et]|lost)\b/i.test(text), moved = /\b(?:sen[dt]|receiv\w*|mov\w*|transfer\w*|arriv\w*|pa(?:y|id)|deliver\w*|lose|lost)\b/i.test(text);
  if (o.status === 'failed' && moved && !asksBad && ((m && n(m[1]) > 0) || lost)) out.push({ ok: false, say: `the transaction was reverted, so ${m && real != null && !near(n(m[1]), real) ? `nothing moved, and the amount tried was ${show(real)} ${unit}` : 'nothing moved and the amount stayed with the sender'}` });
  else if (m && real != null) out.push({ ok: near(n(m[1]), real), say: `the amount was ${show(real)} ${unit}` });
  const block = pick(text, /\bblock\s*(?:number\s*)?#?(\d[\d,]{2,})/i); if (block != null && o.block_number != null) out.push({ ok: block === o.block_number, say: `it is in block ${o.block_number}` });
  const to = o.token_transfer?.to || o.to;
  for (const a of text.matchAll(/\b(from|by|sender(?: is| was)?|to|recipient(?: is| was)?|receiver(?: is| was)?)\s+(?:address\s+|wallet\s+)?(0x[0-9a-fA-F]{40})\b/gi)) { const s = /^(from|by|sender)/i.test(a[1]); out.push(s ? { ok: same(a[2], o.from), say: `the sender was ${o.from}` } : { ok: same(a[2], to) || same(a[2], o.to), say: `the recipient was ${to}` }); }
  return [...out, ...cost];
}
/** "Yes" or "No" with what was wrong, to put before the answer. Empty when the question claims nothing. */
export function ruling(question, o) {
  const list = checks(question, o); if (!list.length) return '';
  if (list.length === 1 && list[0].plain) return list[0].ok ? 'Yes. ' : 'No. '; // the next sentence says it
  const bad = list.filter(x => !x.ok); return bad.length ? `No: ${bad.map(x => x.say).join(', and ')}. ` : `Yes, ${list.map(x => x.say).join(', and ')}. `;
}
/** What kind of question it was, for the server's own log. Never its words. */
export const kindOf = (q, r) => ({ miner: 'transaction', length: String(q || '').length, has_id: /\b(?:0x)?[0-9a-fA-F]{64}\b|\b[1-9A-HJ-NP-Za-km-z]{80,90}\b/.test(q || ''), has_facts: !!facts(q), claims: r?.claims ?? 0, status: r?.status ?? null, chain: r?.chain ?? null, basis: r?.basis || 'the chain' });
