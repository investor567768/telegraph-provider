// Which bank issued a card, from the first six digits. Read from a list kept with the code, so no card digits are sent anywhere.
// The list is iannuttall/binlist-data on GitHub (CC BY 4.0), cut down to issuer, country and type. Packed as "issuer<tab>country"
// lines, a blank line, then runs of prefixes: how far on from the last one, how many in a row, and which issuer.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
let runs, names;
function load() {
  const [a, b] = gunzipSync(readFileSync(new URL('./card-issuers.gz', import.meta.url))).toString('utf8').split('\n\n'); names = a.split('\n').map(l => l.split('\t')); let last = 0;
  runs = b.split(' ').map(r => { const [, gap, more, who, type] = r.match(/^([0-9a-f]+)(?:\+([0-9a-f]+))?,([0-9a-f]+?)(?:([st]))?$/) || [], from = last + parseInt(gap, 16), to = from + parseInt(more || '0', 16); last = to; return [from, to, parseInt(who, 16), type]; });
}
export function issuer(prefix) {
  if (!runs) load(); const n = Number(String(prefix).slice(0, 6)); let lo = 0, hi = runs.length - 1;
  while (lo <= hi) { const m = (lo + hi) >> 1, [a, b, who, type] = runs[m]; if (n < a) hi = m - 1; else if (n > b) lo = m + 1; else { const [bank, country] = names[who]; return { bank, country: country || null, type: { s: 'debit', t: 'credit' }[type] || null }; } }
  return null;
}
