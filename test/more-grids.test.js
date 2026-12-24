import test from 'node:test';
import assert from 'node:assert/strict';
import { answer, cache as priceCache } from '../api/aemo-price.js';
import { cache as gridCache } from '../api/grid-price.js';
import { moreLocation, cleanTime, localToUtc, ercotTable, cache, retry } from '../lib/more-grids.js';

// Real samples read on 24 Dec 2026: CAISO OASIS PRC_INTVL_LMP (05:00Z-05:15Z) and Elexon market index.
// The CAISO sample was cut before its LMP rows, so those rows are the sum of its four published components.
// ERCOT values are the real rows of 20 Dec 2026, set in a plain HTML table. The MISO file is made up in MISO's layout.
function zip(name, text) { // one stored file
  const n = Buffer.from(name), d = Buffer.from(text), l = Buffer.alloc(30), c = Buffer.alloc(46), e = Buffer.alloc(22);
  l.writeUInt32LE(0x04034b50, 0); l.writeUInt32LE(d.length, 18); l.writeUInt32LE(d.length, 22); l.writeUInt16LE(n.length, 26);
  c.writeUInt32LE(0x02014b50, 0); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(d.length, 24); c.writeUInt16LE(n.length, 28);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(1, 8); e.writeUInt16LE(1, 10); e.writeUInt32LE(46 + n.length, 12); e.writeUInt32LE(30 + n.length + d.length, 16);
  return Buffer.concat([l, n, d, c, n, e]);
}
const H = 'INTERVALSTARTTIME_GMT,INTERVALENDTIME_GMT,OPR_DT,OPR_HR,NODE_ID_XML,NODE_ID,NODE,MARKET_RUN_ID,LMP_TYPE,XML_DATA_ITEM,PNODE_RESMRID,GRP_TYPE,POS,VALUE,OPR_INTERVAL,GROUP';
const N = 'TH_NP15_GEN-APND', row = (m, type, v) => `2026-12-24T05:${m}:00-00:00,2026-12-24T05:${m}:00-00:00,2026-12-23,22,${N},${N},${N},RTM,${type},X,${N},ALL_APNODES,0,${v},1,1`;
const CAISO = [H, row('00', 'MCC', 2.85072), row('05', 'MCC', 3.33692), row('00', 'MCE', 45.0727), row('05', 'MCE', 45.00646), row('00', 'MGHG', 8.65592), row('05', 'MGHG', 8.64805),
  row('00', 'MCL', -0.29551), row('05', 'MCL', -0.2951), row('00', 'LMP', 56.28383), row('05', 'LMP', 56.69633)].join('\n');
const GB = { data: [{ startTime: '2026-12-24T08:30:00Z', dataProvider: 'APXMIDP', settlementDate: '2026-12-24', settlementPeriod: 18, price: 93.93, volume: 3296.25 },
  { startTime: '2026-12-24T08:00:00Z', dataProvider: 'APXMIDP', settlementDate: '2026-12-24', settlementPeriod: 17, price: 85.04, volume: 2723.65 },
  { startTime: '2026-12-24T06:00:00Z', dataProvider: 'APXMIDP', settlementDate: '2026-12-24', settlementPeriod: 13, price: -4.01, volume: 2712.65 }] };
const P = ['HB_BUSAVG', 'HB_HOUSTON', 'HB_HUBAVG', 'HB_NORTH', 'HB_PAN', 'HB_SOUTH', 'HB_WEST', 'LZ_AEN', 'LZ_CPS', 'LZ_HOUSTON', 'LZ_LCRA', 'LZ_NORTH', 'LZ_RAYBN', 'LZ_SOUTH', 'LZ_WEST'];
const tr = c => `<tr>${c.map(x => `<td class="t">${x}</td>`).join('')}</tr>`;
const ERCOT = `<table><tr>${['Oper Day', 'Interval Ending', ...P].map(x => `<th>${x}</th>`).join('')}</tr>`
  + tr(['12/20/2026', '0015', 21.18, 21.09, 21.41, 20.87, 19.71, 21.31, 22.36, 21.36, 21.49, 21.12, 21.45, 20.88, 20.83, 21.57, 23.04])
  + tr(['12/20/2026', '0030', 20.92, 20.89, 21.07, 20.75, 19.98, 20.91, 21.74, 21.06, 21.22, 21.0, 21.27, 20.75, 20.72, 22.21, 22.19])
  + tr(['12/20/2026', '2400', ...P.map(() => 17.86)]) + '</table>';
const hrs = f => Array.from({ length: 24 }, (_, i) => f(i + 1)).join(',');
const MISO = `Day Ahead Market ExPost LMPs\n12/23/2026\n\n\nNode,Type,Value,${hrs(i => `HE ${i}`)}\nINDIANA.HUB,Hub,LMP,${hrs(i => 30 + i)}\nINDIANA.HUB,Hub,MCC,${hrs(() => 1.5)}\nINDIANA.HUB,Hub,MLC,${hrs(() => 0.5)}\n`;
const ECB = 'Date,USD,AUD,GBP,\n2026-12-23,1.0700,1.6500,0.8560,\n2026-12-18,1.0600,1.6400,0.8500,\n';

let status = {}, asked;
test.beforeEach(() => {
  cache.clear(); priceCache.clear(); gridCache.clear(); status = {}; asked = []; retry.sleep = async () => {};
  globalThis.fetch = async url => {
    asked.push(url);
    const s = Object.keys(status).find(k => url.includes(k));
    const code = s ? (Array.isArray(status[s]) ? status[s].shift() || 200 : status[s]) : 200;
    const b = url.includes('PRC_INTVL_LMP') ? zip('a.csv', CAISO) : url.includes('elexon') ? Buffer.from(JSON.stringify(GB))
      : url.includes('20261220_real_time_spp') ? Buffer.from(ERCOT) : url.includes('20261223_da_expost') ? Buffer.from(MISO) : url.includes('eurofxref') ? zip('e.csv', ECB) : null;
    return { ok: !!b && code === 200, status: b ? code : 404, text: async () => String(b), arrayBuffer: async () => b };
  };
});

test('CAISO real-time: the interval asked for, from the real sample', async () => {
  const a = await answer({ node_or_zone: 'CAISO NP15', market: 'real_time', interval_start: '2026-12-24T05:07:00Z' });
  assert.equal(a.lmp_usd_per_mwh, 56.69633);
  assert.equal(a.interval_start, '2026-12-24T05:05:00Z');
  assert.equal(a.interval_end, '2026-12-24T05:10:00Z');
  assert.equal(a.marginal_cost_energy_usd_per_mwh, 45.00646);
  assert.match(a.market, /real-time 5-minute/);
});
test('Great Britain: half-hour price in pounds, converted at that day\'s ECB rate, credited to Elexon', async () => {
  const a = await answer({ node_or_zone: 'UK electricity', interval_start: '2026-12-24T08:10:00Z' });
  assert.equal(a.price_gbp_per_mwh, 85.04);
  assert.equal(a.lmp_usd_per_mwh, Math.round(85.04 * 1.07 / 0.856 * 1e4) / 1e4);
  assert.equal(a.fx_rate_date, '2026-12-23');
  assert.equal(a.interval_start, '2026-12-24T08:00:00Z');
  assert.match(a.attribution, /Elexon/);
  const neg = await answer({ node_or_zone: 'Great Britain', interval_start: '2026-12-24T06:00:00Z' });
  assert.ok(neg.lmp_usd_per_mwh < 0);
  await assert.rejects(answer({ node_or_zone: 'GB', market: 'day_ahead' }), /not covered/);
});
test('ERCOT: interval endings are Texas time, 2400 is the last quarter hour', async () => {
  const a = await answer({ node_or_zone: 'HB_NORTH', interval_start: '2026-12-20T06:00:00Z' });
  assert.equal(a.lmp_usd_per_mwh, 20.87); assert.equal(a.interval_start, '2026-12-20T06:00:00Z');
  const b = await answer({ node_or_zone: 'ERCOT West load zone', interval_start: '2026-12-20T06:20:00Z' });
  assert.equal(b.lmp_usd_per_mwh, 22.19); assert.equal(b.node_or_zone, 'LZ_WEST');
  const c = await answer({ node_or_zone: 'Houston', interval_start: '2026-12-21T05:45:00Z' });
  assert.equal(c.lmp_usd_per_mwh, 17.86); assert.equal(c.node_or_zone, 'HB_HOUSTON');
  assert.equal(ercotTable('<table></table>'), null);
});
test('ERCOT refusing the request is an error that says so, never a price', async () => {
  status = { ercot: 403 };
  await assert.rejects(answer({ node_or_zone: 'ERCOT', interval_start: '2026-12-20T06:00:00Z' }), e => e.status === 502 && /refusing automated requests/.test(e.message));
});
test('MISO day-ahead: hour ending in EST', async () => {
  const a = await answer({ node_or_zone: 'MISO Indiana Hub', market: 'day_ahead', interval_start: '2026-12-23T19:30:00Z' }); // 14:30 EST, hour ending 15
  assert.equal(a.lmp_usd_per_mwh, 45); assert.equal(a.interval_start, '2026-12-23T19:00:00Z'); assert.equal(a.marginal_cost_congestion_usd_per_mwh, 1.5);
});
test('a busy operator is asked once more', async () => {
  status = { PRC_INTVL: [429] };
  assert.equal((await answer({ node_or_zone: 'NP15 real-time', interval_start: '2026-12-24T05:00:00Z' })).lmp_usd_per_mwh, 56.28383);
});
test('only the grid named: one known location, said in the answer, lower confidence', async () => {
  const a = await answer({ node_or_zone: 'ERCOT', interval_start: '2026-12-20T06:00:00Z' });
  assert.equal(a.node_or_zone, 'HB_HUBAVG'); assert.equal(a.confidence, 0.8); assert.match(a.reason, /hub average/);
  assert.equal(moreLocation('NYISO').name, 'N.Y.C.');
  assert.equal(moreLocation('What is the MISO real-time price?').name, 'INDIANA.HUB');
  assert.equal(moreLocation('current AEMO spot price').name, 'NSW1');
  assert.equal(moreLocation('Australia').name, 'NSW1');
});
test('names that must not be mixed up', () => {
  for (const q of ['New South Wales', 'New England', 'ISO-NE', 'MISO Texas Hub', 'TEXAS.HUB', 'NSW1', 'Victoria', 'South Australia', 'PJM', 'CAISO', 'NP15', 'NYISO WEST', 'Northern Ireland']) assert.equal(moreLocation(q), null, q);
  assert.equal(moreLocation('LZ_WEST').name, 'LZ_WEST');
  assert.equal(moreLocation('San Antonio').name, 'LZ_CPS');
  assert.equal(moreLocation('SCE').name, 'DLAP_SCE-APND');
});
test('times: words mean latest, named zones become UTC, summer and winter', () => {
  assert.equal(cleanTime('latest'), undefined);
  assert.equal(cleanTime('2026-12-23 14:00 PT'), '2026-12-23T22:00:00Z');
  assert.equal(cleanTime('2026-07-01 14:00 PT'), '2026-07-01T21:00:00Z');
  assert.equal(cleanTime('2026-12-23T14:00:00Z'), '2026-12-23T14:00:00Z');
  assert.equal(cleanTime('2026-12-23T14:00:00Z/2026-12-23T15:00:00Z'), '2026-12-23T14:00:00Z');
  assert.equal(localToUtc(Date.UTC(2026, 2, 8, 12), 'America/Chicago').toISOString(), '2026-03-08T17:00:00.000Z');
});
