// The kinds of question the services were asked lately, by topic. Kinds only: never the words, a hash or an address.
// Each one is kept in this server's memory and, on the live site, also in the site's own cache for a day, because the memory
// empties whenever the server restarts. One cache address holds one entry; an address that holds nothing answers 404.
import { kindOf } from './ask-tx.js';
const ABOUT = { nonce: /\bnonce\b/i, method: /\b(?:method|function|selector|calldata|input data|decode)\b/i, events: /\b(?:logs?|events?|topics?)\b/i, token: /\b(?:tokens?|usdc|usdt|dai|erc-?\d+|nfts?)\b/i,
  amount: /\b(?:amount|value|how much|how many)\b/i, parties: /\b(?:sender|recipient|from|to whom|who)\b/i, block: /\bblock\b/i, time: /\b(?:when|time|timestamp|date)\b/i, fee: /\b(?:fee|gas|cost)\b/i,
  status: /\b(?:status|succe\w+|fail\w*|confirm\w*|pending|revert\w*|final\w*)\b/i, why: /\bwhy\b|\breason\b/i, compare: /\b(?:versus|vs|difference|compare|which of)\b/i, claim: /\b(?:claims?|says?|true|verify|proof|prove)\b/i, network: /\b(?:chain|network|explorer)\b/i, steps: /\b(?:how (?:do|can|to|would|should)|steps?|explain)\b/i };
const SITE = 'https://telegraph-provider.vercel.app/api/web-facts?view=tx&slot=', HEAD = 'x-question-kind', SLOTS = 48, HOURS = 2;
const OPENS = ['what', 'did', 'is', 'was', 'has', 'how', 'why', 'which', 'who', 'when', 'where', 'can', 'does', 'look', 'check', 'find', 'get', 'verify', 'given', 'show', 'confirm', 'transaction', 'none', 'other'];
const recent = [], hour = (at, back = 0) => new Date(at.getTime() - back * 3600e3).toISOString().slice(0, 13).replace('T', '-');
const word = v => v === null || (typeof v === 'string' && /^[A-Za-z0-9 _()\-']{0,48}$/.test(v)), yes = v => typeof v === 'boolean', num = v => v === null || (Number.isInteger(v) && v >= 0 && v < 1e6);
// Why a question got no answer, in one or two words, so that the cause can be told from the outside.
const WHY = ['network', 'no pool', 'no pool named', 'no address', 'name', 'future', 'servers', 'no size', 'token', 'none', 'other'];
const SHAPE = { why: v => WHY.includes(v), topic: v => ['transaction', 'depth', 'route', 'holders', 'at block', 'payment'].includes(v), at: v => typeof v === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(v), length: num, ms: num, tag: num, sent: v => Array.isArray(v) && v.every(a => ['question', 'tx_hash', 'chain'].includes(a)), opens: v => OPENS.includes(v), has_id: yes, has_address: yes, has_short_id: yes, has_json: yes, asks: v => Array.isArray(v) && v.every(a => a in ABOUT), status: word, verdict: word, chain: word, basis: word };
/** The entry a request carries, or null unless it is exactly a list of kinds. Nothing else can be put in the cache this way. */
export function carried(headers) {
  try { const k = JSON.parse(Buffer.from(String(headers?.[HEAD] || ''), 'base64').toString()); return Object.keys(k).length === Object.keys(SHAPE).length && Object.entries(SHAPE).every(([f, ok]) => ok(k[f])) ? k : null; } catch { return null; }
}
const at = (slot, k, ms) => fetch(SITE + slot, { headers: k ? { [HEAD]: Buffer.from(JSON.stringify(k)).toString('base64') } : {}, signal: AbortSignal.timeout(ms) }).then(r => (r.ok ? r.json() : null)).catch(() => null);

export async function note(question, reply, when = new Date(), started = when, sent = ['question'], topic = 'transaction') {
  const q = String(question || ''), k = kindOf(q, reply), safe = v => (v == null ? null : word(String(v)) ? String(v) : 'other');
  const first = q.trim().toLowerCase().match(/^[a-z]+/)?.[0] || 'none';
  const entry = { why: reply?.why ? (WHY.includes(reply.why) ? reply.why : 'other') : 'none', topic, at: when.toISOString(), tag: Math.floor(Math.random() * 1e6), sent, opens: OPENS.includes(first) ? first : 'other', length: k.length, ms: Math.max(0, when - started), has_id: k.has_id, has_address: /\b0x[0-9a-fA-F]{40}\b/.test(q), has_short_id: /\b0x[0-9a-fA-F]{1,63}\b/.test(q.replace(/\b0x[0-9a-fA-F]{40}\b/g, '')), has_json: /[{[]\s*"/.test(q), asks: Object.keys(ABOUT).filter(a => ABOUT[a].test(q)), status: safe(k.status), verdict: safe(reply?.verdict), chain: safe(k.chain), basis: safe(k.basis) };
  recent.push(entry); if (recent.length > 60) recent.shift();
  if (!process.env.VERCEL) return;
  const start = Math.floor(Math.random() * SLOTS); // a taken address gives back the entry already there, so another is tried
  for (let i = 0; i < 5; i++) { const slot = `${hour(when)}-${(start + i * 5) % SLOTS}`; await at(slot, entry, 5000); const kept = await at(slot, null, 5000); if (kept?.tag === entry.tag && kept.at === entry.at) return; } // read back: two at once can both think they were first
}
export async function kinds(now = new Date()) {
  const kept = process.env.VERCEL ? (await Promise.all(Array.from({ length: HOURS * SLOTS }, (_, i) => at(`${hour(now, Math.floor(i / SLOTS))}-${i % SLOTS}`, null, 6000)))).filter(k => k?.at) : [];
  const all = [...new Map([...recent, ...kept].map(k => [k.at + k.tag, k])).values()].sort((a, b) => (a.at < b.at ? 1 : -1));
  return { about: `Kinds of question asked in the last ${HOURS} hours, newest first. No question, hash or address is kept.`, count: all.length, recent: all };
}
