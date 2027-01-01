// Asks every live miner one real question, once, and adds the result to a table. Run by .github/workflows/uptime.yml.
// node tools/uptime.mjs <folder>   BASE=https://... to check another address
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { MINERS } from '../app/miners.js';

const HEAD = 'time_utc,miner,result,http_status,milliseconds,cache';
export const LIVE = MINERS.filter((m, i) => m.id && !m.test && MINERS.findIndex(x => x.id === m.id) === i); // a miner with several topics is asked about its first

export async function check(m, base, ask = fetch) {
  const t0 = performance.now();
  try {
    const r = await ask(`${base}/api/${m.path}?${new URLSearchParams(m.eg[0][1])}`, { signal: AbortSignal.timeout(30000), headers: { 'user-agent': 'telegraph-provider uptime check' } });
    const j = await r.json(), ms = Math.round(performance.now() - t0), text = typeof j === 'string' ? j : j.answer || j.reason || '';
    // "answered" means a real result came back. A polite "unknown" is counted apart, and anything else is a failure.
    let head = null; try { head = m.head ? m.head(j) : text; } catch { head = null; }
    const result = !r.ok ? 'failed' : /^Unknown\b/.test(text) || !head || head === 'No price given' ? 'unknown' : 'answered';
    return { id: m.id, result, status: r.status, ms, cache: r.headers?.get?.('x-vercel-cache') || '' };
  } catch (e) { return { id: m.id, result: 'failed', status: e.name === 'TimeoutError' ? 'timeout' : 'no reply', ms: Math.round(performance.now() - t0), cache: '' }; }
}

const mid = a => { const s = [...a].sort((x, y) => x - y), k = s.length >> 1; return s.length ? s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2 : null; };
const pct = (a, b) => b ? `${(Math.floor(1000 * a / b) / 10).toFixed(1).replace('.0', '')}%` : 'n/a', sec = x => x == null ? 'n/a' : `${(x / 1000).toFixed(1)} s`;

export function summary(csv) {
  const rows = csv.trim().split('\n').slice(1).map(l => l.split(',')).map(([time, id, result, status, ms, cache]) => ({ time, id, result, status, ms: +ms, cache }));
  const times = [...new Set(rows.map(r => r.time))].sort(), when = t => t.slice(0, 16).replace('T', ' ') + ' UTC', n = (a, k) => a.filter(r => r.result === k).length;
  const line = m => { const a = rows.filter(r => r.id === m.id), good = a.filter(r => r.result === 'answered').map(r => r.ms); return `| ${m.name} | #${m.id} | ${a.length} | ${pct(n(a, 'answered'), a.length)} | ${n(a, 'unknown')} | ${n(a, 'failed')} | ${sec(mid(good))} | ${sec(good.length ? Math.max(...good) : null)} |`; };
  const bad = rows.filter(r => r.result !== 'answered').slice(-25).reverse();
  return `# Are the miners up?

Each of the ${LIVE.length} live miners is asked one real question every 30 minutes, by GitHub's servers. Nobody edits this page: [the check](https://github.com/investor567768/telegraph-provider/blob/main/tools/uptime.mjs) writes it, and every result is in [uptime.csv](uptime.csv).

**${pct(n(rows, 'answered'), rows.length)} answered:** ${n(rows, 'answered')} of ${rows.length} questions, in ${times.length} round${times.length === 1 ? '' : 's'}, from ${when(times[0])} to ${when(times.at(-1))}.

| Miner | Number | Asked | Answered | Said "unknown" | Failed | Usual time | Slowest |
|---|---|---|---|---|---|---|---|
${LIVE.map(line).join('\n')}

"Usual time" is the middle one. A miner is asked once each round and is not given a second try. It has 30 seconds.

## What this does not show

- These go straight to the miners' own address, not through Telegraph.
- The same question is asked every time, so some replies come from a short cache. The last column of the file says which.
- The first two rounds were started by hand. A round can still start late, so the gaps are not always even.
- Exit Check (#7861) went live on the evening of 31 December, and Temperature (#7937) and Sensor check (#7938) on the night of 1 January, so they have been asked fewer times.

## When something was not answered

${bad.length ? `| Time | Miner | Result | Status |\n|---|---|---|---|\n${bad.map(r => `| ${when(r.time)} | #${r.id} | ${r.result} | ${r.status} |`).join('\n')}` : 'Nothing yet.'}
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2] || 'uptime', base = process.env.BASE || 'https://telegraph-provider.vercel.app', file = `${dir}/uptime.csv`;
  mkdirSync(dir, { recursive: true });
  const time = new Date().toISOString().slice(0, 19) + 'Z', got = [];
  for (const m of LIVE) got.push(await check(m, base)); // one at a time, so the check itself is not a burst of load
  const csv = (existsSync(file) ? readFileSync(file, 'utf8').trimEnd() : HEAD) + '\n' + got.map(g => [time, g.id, g.result, g.status, g.ms, g.cache].join(',')).join('\n') + '\n';
  writeFileSync(file, csv); writeFileSync(`${dir}/README.md`, summary(csv));
  console.log(got.map(g => `#${g.id} ${g.result} ${g.status} ${g.ms} ms ${g.cache}`).join('\n'));
}
