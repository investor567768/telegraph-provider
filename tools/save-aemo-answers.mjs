// Saves live /api/aemo-events answers into lib/aemo-saved.json before AEMO deletes the notices behind them.
// Usage: node tools/save-aemo-answers.mjs   (needs internet; Node 18 or later)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const API = 'https://telegraph-provider.vercel.app/api/aemo-events?';
const OUT = new URL('../lib/aemo-saved.json', import.meta.url);
// The South Australian loss of supply of 12 November 2026 (notices 146290 and 146292), and the same day in every region.
const WINDOWS = [
  { node_or_zone: 'SA1', interval_start: '2026-11-11T14:00:00Z', window_hours: '36' },
  { node_or_zone: 'SA1,NSW1,VIC1,QLD1,TAS1', interval_start: '2026-11-11T14:00:00Z', window_hours: '24' },
];
const key = a => `${a.region} ${a.window.start} ${a.window.hours}`;
const list = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : [];
const have = new Set(list.map(key));

async function ask(w) {
  let why;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(API + new URLSearchParams(w), { signal: AbortSignal.timeout(65000) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      const answers = j.regions || [j];
      // Only complete, settled answers are kept: every notice read and a plain yes or no for each region.
      const gap = answers.find(a => a.notices_unread !== 0 || a.supply_lost === null || !a.notices_checked);
      if (gap) throw new Error(`${gap.region}: ${gap.reason}`);
      return answers;
    } catch (e) { why = e.message; }
  }
  throw new Error(why);
}
for (const w of WINDOWS) for (const a of await ask(w)) if (!a.saved_copy && !have.has(key(a))) { list.push(a); have.add(key(a)); }
const sa = list.find(a => a.region === 'SA1' && a.window.hours === 24);
if (!sa || sa.supply_lost !== true || sa.load_lost_mw !== 28) throw new Error('The South Australian example is not as expected, so nothing was saved.');
writeFileSync(OUT, JSON.stringify(list, null, 1) + '\n');
console.log(`SAVED: ${list.map(key).join(', ')}`);
console.log(`AEMO SAYS: ${sa.events.find(e => e.supply_lost).aemo_says}`);
