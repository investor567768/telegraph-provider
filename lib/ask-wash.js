// Answers a wash trading question in either of the two ways people ask it:
//  1. "Is this token's volume real?" is measured live by wash-facts.js.
//  2. "Wallet A sells to B, B sells back to A. Is this wash trading?" gives the facts itself, so they are weighed here:
//     who traded with whom is followed as a graph, and each sign for or against is counted once.
// No language model. The answer names the signs it used and says they came from the question, not from the chain.
import { wash } from './wash-facts.js';

const N = String.raw`(?:(?:[Ww]allet|[Aa]ddress|[Aa]ccount|[Tt]rader|[Uu]ser|[Bb]ot|[Ee]ntity)\s+#?(?:0x[0-9a-fA-F.…]{3,}|[A-Z]\d{0,2}|\d{1,3}|[A-Z]\w+)|0x[0-9a-fA-F]{3,40}(?:(?:\.{2,3}|…)[0-9a-fA-F]{2,6})?|[WA]\d{1,3}|\b[A-Z]\b)`;
const key = s => s.replace(/^(?:wallet|address|account|trader|user|bot|entity)\s+#?/i, '').replace(/^(0x)?(.*)$/i, (m, x, y) => (x ? '0x' + y.toLowerCase() : y.toUpperCase()));
const ARROW = String.raw`\s*(?:-+>|→|⇒|➜|=>|\bto\b(?=\s+(?:[A-Z]\b|0x|[Ww]allet)))\s*`, MULT = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, mn: 1e6, b: 1e9, bn: 1e9, billion: 1e9 };
const num = (a, b) => Number(a.replace(/,/g, '')) * (MULT[(b || '').toLowerCase()] || 1);

// Who sent to whom, in the order the question gives it. An amount is kept only when the question states one.
export function flows(q) {
  const out = [], put = (i, a, b, amt) => { if (key(a) !== key(b) || amt === 'self') out.push({ i, from: key(a), to: key(b), amount: typeof amt === 'number' ? amt : null }); };
  for (const m of q.matchAll(new RegExp(`${N}(?:${ARROW}${N})+`, 'g'))) { const l = m[0].match(new RegExp(N, 'g')); l.slice(1).forEach((b, k) => put(m.index + k / 100, l[k], b)); }
  const give = String.raw`(?:then\s+|later\s+|immediately\s+|also\s+)?(?:sells?|sold|sends?|sent|transfers?|transferred|moves?|moved|passes|passed|swaps?|swapped|returns?|returned|resells?|resold|lists?|flips?)`, take = String.raw`(?:then\s+|later\s+|immediately\s+|also\s+)?(?:buys?|bought|purchases?|purchased|receives?|received|rebuys?|rebought|repurchases?|repurchased)`;
  const amt = t => { const a = t.match(/(?<![\w.#])\$?(\d[\d,]*(?:\.\d+)?)\s*(k|m|b|mn|bn|thousand|million|billion)?\b/i); return a ? num(a[1], a[2]) : undefined; };
  for (const [verb, prep, back] of [[give, '(?:back\\s+)?to', false], [take, '(?:back\\s+)?from', true]])
    for (const m of q.matchAll(new RegExp(`(${N})\\s+${verb}\\b((?:(?!\\bto\\b|\\bfrom\\b)[^.;\\n]|\\.(?=\\d)){0,80}?)\\s*${prep}\\s+(${N})`, 'g'))) back ? put(m.index, m[3], m[1], amt(m[2])) : put(m.index, m[1], m[3], amt(m[2]));
  return out.sort((a, b) => a.i - b.i);
}
// The shortest way round from a wallet back to itself, or null.
export function ring(edges) {
  const next = new Map(); for (const e of edges) next.set(e.from, [...(next.get(e.from) || []), e.to]);
  let best = null;
  for (const start of next.keys()) { const line = [[start]], seen = new Set(); while (line.length) { const p = line.shift(); for (const n of next.get(p.at(-1)) || []) { if (n === start) { if (!best || p.length + 1 < best.length) best = [...p, start]; line.length = 0; break; } if (!seen.has(n)) { seen.add(n); line.push([...p, n]); } } } }
  return best;
}

const SMALL = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, dozen: 12 };
const NOT = /\b(?:no|not|never|none|without|neither|nor|lacks?|lacking|absence of|zero evidence|isn't|aren't|wasn't|weren't|don't|doesn't|didn't|cannot|can't|free of|rather than|instead of)\b[^,;]{0,45}$/i;
// [name, weight, pattern, what the answer says]. Each counts once.
const FOR = [
  ['self', 3, /\b(?:trad\w+|buy\w*|sell\w*|deal\w*) (?:\w+ ){0,2}against (?:itself|themselves|its own|their own)\b|\b(?:buy|sell|buying|selling|bought|sold)\b[^.;]{0,30}\b(?:its|their|his|her) own (?:token|coin|nft|collection|listing|order|asset)s?\b[^.;]{0,60}\b(?:wallets?|accounts?|bots?|address\w*)\b|\bself[- ]?(?:trad|deal|match)\w*|\b(?:to|with|from) (?:itself|himself|themselves)\b|\bsame (?:wallet|address|entity|owner|person|trader|account|user|party|beneficial owner)\b[^.;]{0,40}\b(?:both sides|buyer and (?:the )?seller|seller and (?:the )?buyer|(?:buys?|buying|bought) and (?:sells?|selling|sold))|\b(?:on )?both sides of (?:the|each|every|these|most|all) (?:trades?|transactions?|orders?)|\bbuyer and (?:the )?seller (?:are|is|were|was) (?:actually |really )?(?:the same|one)/i, 'one party is on both sides of the trades'],
  ['loop', 3, /\b(?:funds?|money|tokens?|assets?|coins?|nfts?|eth|usdc|usdt|proceeds|shares)\b[^.;]{0,90}\b(?:came|comes?|coming|goes|went|flow\w*|returned|returns?|sent|end\w* up) (?:right )?(?:back )?(?:to|with) (?:the |their |its )?(?:trader|seller|sender|owner|source|issuer|original\w*)\b|\bcircular(?:ly)?\b|\b(?:closed|transfer|trading|trade) loops?\b|\bin a loop\b|\bloops? (?:back|between|among)|\bcycl(?:es?|ed|ing|ical)\b|\bround[- ]?trip\w*|\bback[- ]and[- ]forth\b|\bping[- ]?pong|\b(?:in|around) (?:a|in) circles?\b|\bin circles\b|\b(?:bought|buys?|sold|sells?)\b[^.;]{0,30}\b\d+ times\b[^.;]{0,15}\b(?:bought|buys?|sold|sells?)\b[^.;]{0,30}\b\d+ times\b|\b(?:returns?|returned|returning|goes|went|comes?|came|cycled|sent|sold|flows?|flowed|ends? up|ended up) (?:back )?(?:to|at|in|with) (?:the |its |their |his )?(?:original|first|same|starting|initial|originating) (?:wallet|address|account|seller|owner|holder|sender)?/i, 'the asset goes round and comes back to where it started'],
  ['each other', 2, /\b(?:among|amongst|between) themselves\b|\b(?:fill|match|take|hit|accept|cross)\w* (?:each other|one another)(?:'s|’s)?\b|\btrad\w+ (?:only |exclusively |mostly |repeatedly |almost entirely )?(?:with|between|among) (?:each other|one another|(?:the |these |those )?(?:same )?(?:two|three|same) (?:\w+ )?(?:wallets|addresses|accounts))|\b(?:buy|sell|buying|selling|sold|bought|send|sending|transfer\w*)\b[^.;]{0,40}\b(?:to|from|between|with|among) (?:each other|one another|(?:the |these )?(?:same )?(?:two|three) (?:\w+ )?(?:wallets|addresses|accounts))\b/i, 'the same wallets trade with each other'],
  ['linked', 2.5, /\b(?:received|got|drew|took)\b[^.;]{0,30}\bfrom (?:the same|one|a single|a common)\b|\bsame (?:ip|device|kyc|phone|email|household|beneficial)\b|\bbuyer\b[^.;]{0,15}\b(?:got|received|borrowed)\b[^.;]{0,30}\bfrom (?:the )?seller\b|\b(?:wallets?|address\w*|accounts?|bots?) (?:that |which )?(?:it|they|he|she) (?:controls?|owns?|runs?|operates?)\b|\bseller\b[^.;]{0,20}\b(?:sent|funded|financed|gave|paid|lent|refunded|reimbursed)\b[^.;]{0,15}\bbuyer\b|\bbuyer\b[^.;]{0,20}\b(?:was |is )?(?:funded|financed|paid|refunded|reimbursed) by (?:the )?seller\b|\b(?:their|his|her|its|my|your) (?:own |other |second |another |alternate )+(?:\w+ )?(?:wallets?|address\w*|accounts?)\b|\bwallets?\b[^.;]{0,25}\b(?:were|was|are|is|got) (?:all |both |each )?funded by (?:wallet|address|account)\b|\bby one (?:\w+ )?(?:deployer|person|entity|wallet|owner|funder|address|team)\b|\bfund(?:ed|ing|s)?\b[^.;]{0,25}\b(?:by|from|through|via) (?:the |a |an )?(?:same|single|common|shared|one)\b|\b(?:same|common|shared|single) (?:\w+ )?(?:fund\w*|funder|source|parent|owner\w*|entity|operator|controller|deployer|cluster|beneficiary)\b|\b(?:linked|related|affiliated|connected|clustered|sybil|colluding|coordinated) (?:wallets?|address\w*|accounts?|entities|traders)\b|\b(?:controlled|owned|operated|run) by (?:the |a )?(?:same|one|single)\b|\b(?:wallets?|address\w*|accounts?|they)\b[^.;,]{0,20}\b(?:are|were|is|was) (?:all )?(?:linked|related|affiliated|connected)\b/i, 'the wallets are linked to one owner or funder'],
  ['timed', 1.5, /\b(?:identical|equal|matching|uniform|near[- ]identical|nearly identical|the same|exact same) (?:\w+ )?(?:sizes?|amounts?|quantit\w+|values?|sums?)\b|\bidentical trades\b|\bevery \w+ (?:seconds?|minutes?|blocks?)\b|\b(?:regular|fixed|exact|precise) intervals\b|\b(?:within|in) (?:the same|\d+|a few|one|two|three|five|ten|seconds|minutes) ?(?:blocks?|seconds?|minutes?)?(?= of| apart|,|\.|;|$)|\bsame block\b|\b(?:seconds|minutes|blocks) apart\b|\bsynchroni[sz]ed\b/i, 'the trades are matched in size or timing'],
  ['farming', 1.5, /\b(?:farm|earn|collect|claim|qualify for)\w*\b[^.;]{0,25}\b(?:rewards?|airdrops?|points|incentives|rebates)\b|\bzero[- ]fee\b|\bfee rebates?\b/i, 'there are rewards for trading volume'],
];
const FLAT = /\b(?:no|zero|near[- ]zero|negligible|minimal|little|without(?: any)?) (?:real |actual |net |meaningful |genuine |market )*(?:change|position|exposure|profit|economic (?:risk|purpose|change)|market risk|transfer of ownership|gain)(?: in (?:\w+ )?(?:ownership|position|holdings))?|\bnet (?:\w+ )?(?:position|balance|change|flow|exposure|holdings)\b[^.;]{0,30}(?:\bzero\b|\b0\b|unchanged|flat|no change)|\b(?:balances?|holdings|positions?|ownership)\b[^.;]{0,25}\b(?:unchanged|flat|(?:does|do|did) not change|never changes?|the same as before)|\b(?:same|identical) (?:\w+ )?(?:balance|holdings|position|inventory)\b[^.;]{0,30}\b(?:start\w*|began|begin\w*|before)\b/i;
const AGAINST = [
  ['apart', 2.5, /\bindependent(?:ly)?\b|\bdifferent (?:compan\w+|stocks?|securit\w+|tokens?|assets?)\b|\bunrelated\b|\bunaffiliated\b|\bunconnected\b|\b(?:different|separate|distinct|diverse|varied) (?:fund\w*|sources?|owners?|entities|exchanges|buyers|sellers|counterpart\w+)\b|\b(?:no|without|not? any) (?:\w+ ){0,2}(?:common|shared|circular|direct|linked|wallet|on-chain|repeat(?:ed)?|round[- ]trip|funding|self)[- ]?(?:\w+ ){0,2}(?:fund\w*|links?|linkage|connections?|flows?|loops?|overlap|trad\w+|transfers?|sources?|relationship|clusters?)\b|\bnot (?:linked|related|connected|affiliated)\b/i, 'the wallets look independent'],
  ['making', 2, /\bmarket[- ]mak\w+|\barbitrag\w+|\bhedg\w+|\bdelta[- ]neutral|\bprice (?:gaps?|differences?|discrepanc\w+)\b|\bacross (?:two|three|several|multiple|different) (?:exchanges|venues|dexe?s)\b/i, 'market making or arbitrage explains buying and selling the same asset'],
  ['held', 1.5, /\b(?:still |then |mostly |continue to )?(?:hold|holds|holding|held|kept|keep|retain\w*) (?:on to |onto )?(?:the|their|its|his|it|them|these|those|most|for)\b|\bnever (?:sells?|sold)\b|\bnet (?:buyers?|sellers?|long|accumulat\w+)\b/i, 'positions really change hands and are kept'],
  ['risk', 2, /\b(?:real|actual|genuine|market) (?:gains?|losses|risk|profits?|exposure)\b|\bopen (?:order ?book|market)\b/i, 'the trader takes real market risk against other people'],
  ['no trade', 2.5, /\b(?:hot|cold) (?:wallet|storage)\b|\bcustody\b|\binternal transfer\b/i, 'moving assets between wallets for storage is not a trade'],
  ['reason', 1, /\b(?:after|following|coincid\w+ with|driven by|due to|because of) (?:an? |the |its |major |new )*(?:\w+ )?(?:listing|announcement|news|launch|partnership|upgrade|earnings|integration)\b|\borganic\b|\bprice (?:moved|rose|fell|dropped|climbed|discovery|responds?|reacted)\b/i, 'there is an ordinary reason for the volume'],
];
// A request such as "check for circular trading" names a sign without saying that it was seen.
const ASKS = /^\s*(?:please |can you |could you |also |and |then )*(?:detect|check|identify|analy[sz]e|look|determine|assess|evaluate|find|show|flag|tell|search|scan|investigate|report|provide|list|explain|give|classify|return|is|are|does|do|did|has|have|was|were|what|which|how|who)\b/i;
const facts = q => q.replace(/([.?!;])\s+(?=[A-Z0-9$"'(])|\n+|:\s+/g, '$1\u0001').split('\u0001').map(s => s.trim()).filter(s => s && !(ASKS.test(s) && !/\b(?:if|when|where|given|that|after|because|with)\b.*\b(?:buyer|sells?|sold|sends?|sent|trad\w+|buys?|bought|funded|transfers?)\b|\d+(?:\.\d+)?\s*%|\b(?:wallet|address|account|trader) [A-Z0-9]\b|->|→/i.test(s))).join(' \n');
const pct = x => `${Math.round(x * 100)}%`, join = l => l.length > 1 ? `${l.slice(0, -1).join('; ')}; and ${l.at(-1)}` : l[0];

/** Weighs the facts a question gives. Null when it gives none. */
export function weigh(question) {
  let q = String(question || '').slice(0, 3000);
  // "Wallet Alpha" once, then only "Alpha": give the later mentions their full name.
  for (const n of new Set([...q.matchAll(/\b[Ww]allet ([A-Z][a-z]+)\b/g)].map(m => m[1]))) q = q.replace(new RegExp(`(?<![Ww]allet )\\b${n}\\b`, 'g'), `Wallet ${n}`);
  const t = facts(q), on = [], off = [];
  const edges = flows(q), way = ring(edges), hit = (re, skipNot) => { for (const m of t.matchAll(new RegExp(re.source, 'gi'))) if (skipNot || !NOT.test(t.slice(Math.max(0, m.index - 60), m.index).split(/[.;\n]/).at(-1))) return m; return null; };
  const add = (l, name, w, say) => l.push({ name, w, say });
  if (way) { const legs = way.slice(1).map((b, i) => edges.find(e => e.from === way[i] && e.to === b)), a = legs.map(e => e.amount); const same = a.every(x => x > 0) && Math.max(...a) <= Math.min(...a) * 1.05;
    add(on, 'loop', 3.5, `it goes ${way.join(' to ')}, back to where it started${same ? ', in nearly the same amount each time' : ''}`); if (same) add(on, 'timed', 1.5, ''); }
  for (const [name, w, re, say] of FOR) if (!on.some(x => x.name === name) && hit(re)) add(on, name, w, say);
  if (hit(FLAT, true)) add(on, 'flat', 2, 'nobody ends up with a different position');
  // "85% of the volume comes from 3 wallets"
  const c = t.match(/(\d+(?:\.\d+)?)\s*%[^.;%]{0,60}?\b(?:by|from|between|among|across|to|in|involv\w+)\s+(?:just |only |the same |the top |the |a cluster of |a group of |about )*(\d[\d,]*|one|two|three|four|five|six|seven|eight|nine|ten|dozen)\s+(?:\w+ ){0,2}(?:wallets?|address\w*|accounts?(?! for)|traders?)/i) || (() => { const m = t.match(/(?<!\b(?:from|by|to) (?:the same |just |only |a single )?)\b(\d[\d,]*|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:\w+ ){0,2}(?:wallets?|address\w*|accounts?(?! for)|traders?|bots?)\b(?:(?!\bwallets?|\baddress|\baccounts? (?!for)|\btraders?)[^.;%]){0,60}?(\d+(?:\.\d+)?)\s*%[^.;]{0,25}\b(?:volume|trades|trading|transactions|sales)/i); return m && [m[0], m[2], m[1]]; })();
  let share = null, few = null;
  if (c) { share = Number(c[1]) / 100; few = SMALL[c[2].toLowerCase()] ?? Number(c[2].replace(/,/g, '')); if (few <= 12 && share >= 0.5) add(on, 'few', 2, `${pct(share)} of the volume comes from ${few === 1 ? 'one wallet' : `${few} wallets`}`); else if (few <= 12 && share >= 0.2) add(on, 'few', 1, `${pct(share)} of the volume comes from ${few === 1 ? 'one wallet' : `${few} wallets`}`); else if (share <= 0.2) add(off, 'spread', 2, `${few <= 1 ? 'the largest wallet makes' : `the ${few} largest wallets make`} only ${pct(share)} of the volume`); }
  const crowd = [...t.matchAll(/(?<!\btop )\b(\d[\d,]*)\s*(k)?\s+(?:(?!tokens?|coins?|from|to|by|and|of|trades?|swaps?|times|eth|nfts?|usd\w?)\w+ ){0,2}(?:wallets?|address\w*|traders?|buyers|sellers|holders|users|participants)\b/gi)].map(m => num(m[1], m[2])).filter(n => n !== few), most = Math.max(0, ...crowd);
  const cash = re => { const m = t.match(re); return m ? num(m[1], m[2]) : 0; }, A = String.raw`\$?(\d[\d,]*(?:\.\d+)?)\s*(k|m|b|mn|bn|thousand|million|billion)?`;
  const vol = cash(new RegExp(`${A}\\s*(?:usd |in |of |daily |24h |24-hour )*(?:trading )?volume`, 'i')) || cash(new RegExp(`volume (?:of |is |was |at |hit |reached |: ?)*${A}`, 'i')), liq = cash(new RegExp(`${A}\\s*(?:usd |in |of |pool )*(?:liquidity|tvl|order book depth|market depth)`, 'i')) || cash(new RegExp(`(?:liquidity|tvl|order book depth|market depth) (?:of |is |was |at |only |just |: ?)*${A}`, 'i'));
  const each = vol && most ? vol / most : 0, many = /\b(?:thousands|hundreds|tens of thousands|millions) of (?:\w+ ){0,2}(?:wallets|address\w*|traders|buyers|holders|users|people|investors)\b/i.exec(t)?.[0];
  if (each >= 1e5) add(on, 'per user', 2.5, `the volume works out at $${Math.round(each).toLocaleString('en-US')} for each user`);
  else if (most >= 200) add(off, 'crowd', 2, `${most.toLocaleString('en-US')} different wallets took part`); else if (most && most <= 20 && !on.some(x => x.name === 'few') && /\bvolume\b/i.test(t)) add(on, 'few', 1, `only ${most} wallet${most === 1 ? '' : 's'} made the trades`);
  else if (many) add(off, 'crowd', 2, `${many.toLowerCase()} took part`);
  if (!on.some(x => x.name === 'few')) { const m = t.match(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*%[^.;%]{0,60}?\\bbetween (${N}) and (${N})`)); if (m && Number(m[1]) >= 50) { share = Number(m[1]) / 100; add(on, 'few', 2.5, `${m[1]}% of the trades are between ${m[2]} and ${m[3]}`); } }
  if (vol && liq && vol / liq >= 10) add(on, 'thin', 1.5, `the volume is ${Math.round(vol / liq)} times the liquidity`);
  for (const [name, w, re, say] of AGAINST) if (hit(re, name === 'apart')) add(off, name, w, say);
  // Linked and independent cannot both hold: the wording that denies the link is the later, more exact match.
  if (off.some(x => x.name === 'apart') && !way) for (const n of ['linked', 'each other']) { const i = on.findIndex(x => x.name === n); if (i >= 0 && !hit(/funded (?:by|from) the same|controlled by (?:the same|one)/i)) on.splice(i, 1); }
  if (!on.length && !off.length) return null;
  const a = on.reduce((s, x) => s + x.w, 0), b = off.reduce((s, x) => s + x.w, 0), net = a - b;
  const verdict = net >= 3 ? 'wash_trading' : net >= 1.5 ? 'likely_wash_trading' : net > -1 && a >= 1 ? 'unclear' : 'not_wash_trading';
  return { verdict, on, off, a, b, way, share, score: Math.round(Math.min(0.98, Math.max(0.02, 0.5 + net * 0.09)) * 100) / 100 };
}

const ADDR = /\b0x[0-9a-fA-F]{40}(?:[0-9a-fA-F]{24})?\b|\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/;
export async function askWash(question, token, chain, how) {
  const q = String(question || '').trim(), said = String(token || '').trim(), w = weigh(q);
  // Facts in the question settle it when there are enough of them, or when there is no contract to go and read.
  if (!w) return wash(said || q, chain, how);
  if (w.a + w.b < 3 && (ADDR.test(said) || ADDR.test(q))) { const live = await wash(ADDR.test(said) ? said : q, chain, how).catch(() => null); if (live?.confidence > 0) return live; }
  const why = l => join(l.filter(x => x.say).map(x => x.say)), yes = w.verdict !== 'not_wash_trading' && w.verdict !== 'unclear';
  const head = { wash_trading: 'Yes, on these facts this is wash trading', likely_wash_trading: 'Likely yes, this looks like wash trading', unclear: 'Unclear: this could be wash trading, but it is not enough to call it', not_wash_trading: 'No, this does not look like wash trading' }[w.verdict];
  const main = w.verdict === 'not_wash_trading' ? w.off : w.on, other = main === w.on ? w.off : w.on;
  const mean = yes ? ' Volume like this is artificial, because no real change of ownership or market risk stands behind it.' : w.verdict === 'unclear' ? ' Who funded the wallets, and whether the asset came back to its first owner, would settle it.' : '';
  const answer = `${head}: ${why(main)}.${other.length ? ` ${yes || w.verdict === 'unclear' ? 'Against that' : 'On the other side'}, ${why(other)}.` : ''}${mean} Judged from the facts in the question, not from chain data.`;
  return { wash_trading_detected: w.verdict === 'unclear' ? null : yes, answer, wash_trading_score: w.score, signs_for: w.on.filter(x => x.say).map(x => x.say), signs_against: w.off.map(x => x.say), ...(w.way && { circular_path: w.way }), ...(w.share != null && { stated_volume_share: w.share }), basis: 'the question', confidence: Math.round((0.55 + Math.min(0.35, Math.abs(w.a - w.b) * 0.06)) * 100) / 100, verdict: w.verdict, as_of: new Date().toISOString() };
}
