// The kinds of question the transaction service was asked lately. Kinds only: never the words, a hash or an address.
// Kept in this server's memory, so it empties when the server restarts, and a second server keeps its own.
import { kindOf } from './ask-tx.js';
const ABOUT = { nonce: /\bnonce\b/i, method: /\b(?:method|function|selector|calldata|input data|decode)\b/i, events: /\b(?:logs?|events?|topics?)\b/i, token: /\b(?:tokens?|usdc|usdt|dai|erc-?\d+|nfts?)\b/i,
  amount: /\b(?:amount|value|how much|how many)\b/i, parties: /\b(?:sender|recipient|from|to whom|who)\b/i, block: /\bblock\b/i, time: /\b(?:when|time|timestamp|date)\b/i, fee: /\b(?:fee|gas|cost)\b/i,
  status: /\b(?:status|succe\w+|fail\w*|confirm\w*|pending|revert\w*|final\w*)\b/i, why: /\bwhy\b|\breason\b/i, compare: /\b(?:versus|vs|difference|compare|which of)\b/i, claim: /\b(?:claims?|says?|true|verify|proof|prove)\b/i, network: /\b(?:chain|network|explorer)\b/i, steps: /\b(?:how (?:do|can|to|would|should)|steps?|explain)\b/i };
const recent = [];
export function note(question, reply, at = new Date()) {
  const q = String(question || ''), k = kindOf(q, reply);
  recent.push({ at: at.toISOString(), length: k.length, has_id: k.has_id, has_address: /\b0x[0-9a-fA-F]{40}\b/.test(q), has_short_id: /\b0x[0-9a-fA-F]{1,63}\b/.test(q.replace(/\b0x[0-9a-fA-F]{40}\b/g, '')), has_json: /[{[]\s*"/.test(q), asks: Object.keys(ABOUT).filter(a => ABOUT[a].test(q)), status: k.status, chain: k.chain, basis: k.basis });
  if (recent.length > 60) recent.shift();
}
export const kinds = () => ({ about: 'Kinds of question asked lately, newest first. No question, hash or address is kept.', count: recent.length, recent: [...recent].reverse() });
