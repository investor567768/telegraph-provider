// How our miners do in Telegraph's own scoring rounds, and who has paid for them. Reads public records only: no key, no wallet.
// node tools/scores.mjs [rounds=12] [hours=360]
import { readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const NODE = process.env.TELEGRAPH_NODE || 'https://devnode.telegraphprotocol.com', OURS = '0x57262d560b608957ed85ed31818beea73d4b365c';
const get = async (path, tries = 4) => { for (let i = 1; ; i++) { try { const r = await fetch(NODE + path, { headers: { 'user-agent': 'telegraph-provider scores' }, signal: AbortSignal.timeout(40000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.json(); } catch (e) { if (i >= tries) throw new Error(`${path}: ${e.message}`); await new Promise(f => setTimeout(f, 1500 * i)); } } };
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;

/** Each miner-Intent pair we registered, from the registration files themselves. */
export function pairs(dir = new URL('..', import.meta.url)) {
  return readdirSync(dir).filter(f => /^miner(-.*)?\.yaml$/.test(f)).flatMap(f => {
    const y = readFileSync(new URL(f, dir), 'utf8'), slug = /^slug:\s*(\S+)/m.exec(y)[1], block = /supported_intents:\s*\n((?:[ \t]+- \S+[ \t]*(?:\r?\n|$))+)/.exec(y)[1];
    return [...block.matchAll(/- (\S+)/g)].map(m => ({ slug, intent: m[1] }));
  });
}
/** Place over the last rounds of an Intent, among miners scored in at least three of them. Equal averages share a place. */
export function place(scores, slug, rounds = 12) {
  const last = new Set([...new Set(scores.map(s => +s.epoch_id))].sort((a, b) => b - a).slice(0, rounds)), by = {};
  for (const s of scores) if (last.has(+s.epoch_id)) ((by[s.miner_slug] ||= {})[s.epoch_id] ||= []).push(+s.score);
  const avg = Object.entries(by).map(([k, e]) => ({ slug: k, each: Object.entries(e).map(([r, v]) => ({ round: +r, score: mean(v) })).sort((a, b) => b.round - a.round) })).map(x => ({ ...x, mean: mean(x.each.map(r => r.score)) }));
  const table = avg.filter(x => x.each.length >= 3).map(x => ({ ...x, mean: Math.round(x.mean * 1e4) / 1e4 })).sort((a, b) => b.mean - a.mean), me = avg.find(x => x.slug === slug), row = table.find(x => x.slug === slug);
  return { rounds: me?.each.length || 0, mean: me ? Math.round(me.mean * 1e4) / 1e4 : null, place: row ? 1 + table.filter(x => x.mean > row.mean).length : null, shared: row ? table.filter(x => x.mean === row.mean).length - 1 : 0, of: table.length, each: me?.each || [], best: table[0] ? { slug: table[0].slug, mean: table[0].mean } : null };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rounds = +process.argv[2] || 12, hours = +process.argv[3] || 360, list = pairs(); let shown = false;
  console.log(`Read ${new Date().toISOString()}, last ${rounds} rounds of each Intent\n`);
  for (const p of list) {
    try {
      const all = []; for (let o = 0; o < 5000; o += 500) { const d = await get(`/scores?intent=${p.intent}&limit=500&offset=${o}`); all.push(...(d.scores || [])); if ((d.scores || []).length < 500) break; }
      if (!shown && all[0]) { shown = true; console.log('fields: ' + Object.keys(all[0]).join(', ') + '\n'); }
      const r = place(all, p.slug, rounds); console.log(`${p.slug} | ${p.intent} | ${r.place ? `place ${r.place} of ${r.of}${r.shared ? ` (level with ${r.shared})` : ''}` : 'not placed'} | ${r.rounds} rounds | mean ${r.mean} | first: ${r.best?.slug} ${r.best?.mean} | ${r.each.map(e => `${e.round}:${+e.score.toFixed(3)}`).join(' ')}`);
      // why a round went badly: our score and reason, beside how everyone else did on the same question
      for (const e of r.each.filter(x => x.score < 0.5)) { const same = all.filter(s => +s.epoch_id === e.round), us = same.find(s => s.miner_slug === p.slug), rest = same.filter(s => s.miner_slug !== p.slug).map(s => +s.score); console.log(`   round ${e.round}: ours ${+e.score.toFixed(3)}, reason ${JSON.stringify(us?.failure_reason ?? null).slice(0, 200)}, best ${Math.max(0, ...rest).toFixed(2)}, above 0: ${rest.filter(x => x > 0).length} of ${rest.length}`); }
    } catch (e) { console.log(`${p.slug} | ${p.intent} | could not be read: ${e.message}`); }
  }
  const slugs = new Set(list.map(p => p.slug)), page = o => get(`/daemon/api/questions?since_hours=${hours}&limit=100&offset=${o}`), first = await page(0), asks = [], keep = d => asks.push(...(d.results || []).filter(r => slugs.has(r.routing?.miner_slug)));
  keep(first); const more = []; for (let o = 100; o < first.total; o += 100) more.push(o); let lost = 0;
  for (let i = 0; i < more.length; i += 6) await Promise.all(more.slice(i, i + 6).map(async o => { try { keep(await page(o)); } catch { lost++; } }));
  const seen = new Map(asks.map(a => [a.signal_hash, a])); console.log(`\n${first.total} requests in the public feed over ${hours} hours, ${seen.size} went to our miners${lost ? `, ${lost} pages could not be read` : ''}`);
  for (const [hash, a] of [...seen].sort((x, y) => String(x[1].created_at).localeCompare(y[1].created_at))) { let w = 'unknown'; try { const s = await get(`/engine/v1/signal/${hash}`); w = (s?.signal?.wallet_address || s?.payload?.wallet_address || 'unknown').toLowerCase(); } catch { /* counted as unknown */ } console.log(`${a.created_at} | ${a.routing.miner_slug} | ${a.status} | ${w === OURS ? 'OURS' : w} | ${hash}`); }
}
