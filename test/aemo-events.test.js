import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { answer, answerMany, parseNotice, supplyStatement } from '../api/aemo-events.js';
import { cache } from '../api/aemo-price.js';

const notice = (id, created, type, title, reason) => `-------------------------------------------------------------------
                           MARKET NOTICE
-------------------------------------------------------------------

From :              AEMO
To   :              NEMITWEB1
Creation Date :     ${created}

-------------------------------------------------------------------

Notice ID               :         ${id}
Notice Type ID          :         ${type}
Notice Type Description :         Emergency events/conditions
Issue Date              :         ${created.slice(0, 10)}
External Reference      :         ${title}

-------------------------------------------------------------------

Reason :

AEMO ELECTRICITY MARKET NOTICE.

${reason}

Manager NEM Real Time Operations
-------------------------------------------------------------------
END OF REPORT
-------------------------------------------------------------------
`;

// Wording copied from real AEMO notices (TAS line trip and its update, April 2024), moved to Dec 2026.
const TAS_TRIP = notice(900001, '12/12/2026     11:02:10', 'POWER SYSTEM EVENTS', 'Non-credible contingency event - TAS region - 12/12/2026',
  'Non-credible contingency event - TAS region - 12/12/2026\n\nAt 1048 hrs the Sheffield - Farrell No.2 220 kV line tripped during restoration due to fault on the line.\n\nAEMO did not instruct load shedding.\n\nAEMO has not been advised of any disconnection of bulk electrical load.\n\nThe cause of this non credible contingency event is not known at this stage.');
const TAS_BACK = notice(900004, '12/12/2026     13:10:00', 'POWER SYSTEM EVENTS', 'Update - Non-credible contingency event - TAS region - 12/12/2026',
  'Update - Non-credible contingency event - TAS region - 12/12/2026\n\nRefer AEMO Electricity Market Notice 900001\n\nAt 1304 hrs the Sheffield - Farrell No.2 220 kV line was returned to service.');
// SYNTHETIC (no recent real load-shedding notice to copy): a loss of supply and its restoration.
const SA_LOSS = notice(900002, '12/12/2026     19:20:00', 'POWER SYSTEM EVENTS', 'Non-credible contingency event - SA region - 12/12/2026',
  'Non-credible contingency event - SA region - 12/12/2026\n\nAt 1905 hrs the Davenport - Belalie 275 kV line tripped.\n\nAEMO has been advised of the disconnection of approximately 120 MW of bulk electrical load.\n\nThe cause of this non credible contingency event is not known at this stage.');
const SA_BACK = notice(900005, '12/12/2026     23:00:00', 'POWER SYSTEM EVENTS', 'Update - Non-credible contingency event - SA region - 12/12/2026',
  'Update - Non-credible contingency event - SA region - 12/12/2026\n\nRefer AEMO Electricity Market Notice 900002\n\nAt 2235 hrs all load was restored.');
const VIC_OTHER = notice(900003, '12/12/2026     12:00:00', 'RECLASSIFY CONTINGENCY', 'Reclassification of a Non-Credible Contingency Event: line in VIC1 due to Lightning.', 'Reclassification due to Lightning.');

// Real pattern seen live on 23 Dec 2026: a follow-up about an earlier day's event, with no time in it.
const VIC_OLD_UPDATE = notice(900006, '12/12/2026     15:48:59', 'POWER SYSTEM EVENTS', 'Update - Non-credible contingency event - VIC region - 11/12/2026',
  'Update - Non-credible contingency event - VIC region - 11/12/2026\n\nRefer AEMO Electricity Market Notice 899990\n\nThe cause of this non-credible contingency event has been identified and AEMO is satisfied that another occurrence of this event is unlikely under the current circumstances.');
const FILES = { 900006: VIC_OLD_UPDATE, 900001: TAS_TRIP, 900002: SA_LOSS, 900003: VIC_OTHER, 900004: TAS_BACK, 900005: SA_BACK };
const LIST = '<html>' + Object.keys(FILES).map(id => `<a href="/Reports/CURRENT/Market_Notice/NEMITWEB1_MKTNOTICE_20261212.R${id}">x</a>`).join('')
  + '<a href="/Reports/CURRENT/Market_Notice/NEMITWEB1_MKTNOTICE_20261025.R1">x</a></html>';
function mock() {
  cache.clear();
  globalThis.fetch = async url => {
    const m = String(url).match(/\.R(\d+)$/);
    const body = String(url).endsWith('/Market_Notice/') ? LIST : m && FILES[m[1]];
    return body ? { ok: true, status: 200, text: async () => body } : { ok: false, status: 404, text: async () => '' };
  };
}

test('AEMO standard wording is read as no loss of supply; a reported disconnection as a loss', () => {
  assert.equal(supplyStatement(parseNotice(TAS_TRIP).body).supply_lost, false);
  const s = supplyStatement(parseNotice(SA_LOSS).body);
  assert.equal(s.supply_lost, true); assert.equal(s.load_mw, 120);
});

test('a grid event without lost supply: supply_lost false, no outage length, restoration of the line noted', async () => {
  mock();
  const a = await answer({ node_or_zone: 'Tasmania', interval_start: '2026-12-12T00:00:00Z', window_hours: '6' });
  assert.equal(a.region, 'TAS1'); assert.equal(a.supply_lost, false); assert.equal(a.outage_hours, null); assert.equal(a.lasts_hours, null);
  assert.equal(a.events.length, 1);
  assert.equal(a.events[0].event_time_utc, '2026-12-12T00:48:00Z'); // 10:48 NEM time
  assert.equal(a.events[0].equipment_restored_utc, '2026-12-12T03:04:00Z');
  assert.equal(a.events[0].notices.length, 2);
});

test('a reported loss of supply gives an outage length from AEMO\'s own restoration notice', async () => {
  mock();
  const a = await answer({ node_or_zone: 'SA1', interval_start: '2026-12-12T08:00:00Z', window_hours: '4' });
  assert.equal(a.supply_lost, true); assert.equal(a.load_lost_mw, 120);
  assert.equal(a.events[0].event_time_utc, '2026-12-12T09:05:00Z');
  assert.equal(a.outage_hours, 3.5); assert.equal(a.lasts_hours, 3.5); // 19:05 to 22:35 NEM time
  assert.match(a.cause, /not known/); assert.equal(a.site_affected, null); // region-wide, never a named site
});

test('a quiet region says so, and windows before AEMO\'s kept notices are refused', async () => {
  mock();
  const a = await answer({ node_or_zone: 'VIC1', interval_start: '2026-12-12T00:00:00Z', window_hours: '6' });
  assert.equal(a.supply_lost, false); assert.equal(a.events.length, 0); // reclassification and an earlier day's follow-up are not events in this window
  await assert.rejects(answer({ node_or_zone: 'NSW1', interval_start: '2026-09-01T00:00:00Z' }), e => e.status === 404);
  await assert.rejects(answer({ node_or_zone: 'Perth', interval_start: '2026-12-12T00:00:00Z' }), e => e.status === 404);
});

test('an unreadable notice turns "no loss" into unknown', async () => {
  mock(); const real = globalThis.fetch;
  globalThis.fetch = async url => { if (String(url).endsWith('.R900003')) throw new Error('timeout'); return real(url); };
  const a = await answer({ node_or_zone: 'VIC1', interval_start: '2026-12-12T00:00:00Z', window_hours: '6' });
  assert.equal(a.supply_lost, null); assert.equal(a.notices_unread, 1); assert.match(a.reason, /could not be read/); assert.ok(a.unread_reason);
});

test('no notice readable is unknown, never "no loss" (reported by Go Hard Sensei: SA1, week from 6 Nov)', async () => {
  for (const fail of [async () => { throw new Error('timeout'); }, async () => ({ ok: false, status: 404, text: async () => '' }), async () => ({ ok: false, status: 503, text: async () => '' })]) {
    mock(); const real = globalThis.fetch;
    globalThis.fetch = async url => /\.R\d+$/.test(String(url)) ? fail() : real(url);
    const a = await answer({ node_or_zone: 'SA1', interval_start: '2026-12-12T00:00:00Z', window_hours: '24' });
    assert.equal(a.supply_lost, null); assert.equal(a.notices_checked, 0); assert.equal(a.confidence, 0); assert.ok(a.notices_unread > 0);
  }
});
test('the quote is the sentence about the load that was lost, even beside "did not instruct load shedding"', () => {
  const q = (...l) => supplyStatement(l.join('\n'));
  const no = 'AEMO did not instruct load shedding.';
  for (const loss of ['AEMO has been advised of the disconnection of approximately 28 MW of bulk electrical load.', 'AEMO has been advised of the disconnection of 28.5 MW of bulk electrical load.',
    'Approximately 30 MW of load was lost.', 'AEMO has been advised of the loss of about 30 MW.\u0020of load'.replace('.\u0020', ' ') + '.']) {
    const a = q('At 0843 hrs the line tripped.', no, loss, 'The cause is not known at this stage.');
    assert.equal(a.supply_lost, true, loss); assert.equal(a.quote, loss); assert.ok(a.load_mw >= 28);
  }
  const none = q(no, 'AEMO has not been advised of any disconnection of bulk electrical load.');
  assert.equal(none.supply_lost, false); assert.match(none.quote, /did not instruct.*not been advised/);
});

test('the wording AEMO really used for SA on 12 Nov 2026 (notices 146290 and 146292) is read as a loss', () => {
  const a = supplyStatement('AEMO did not instruct load shedding.\nAEMO has been advised disconnection of 28MW bulk electrical load.');
  assert.equal(a.supply_lost, true); assert.equal(a.load_mw, 28); assert.equal(a.quote, 'AEMO has been advised disconnection of 28MW bulk electrical load.');
  const b = supplyStatement('AEMO did not instruct load shedding.\nAEMO has been advised of disconnection of bulk electrical load.');
  assert.equal(b.supply_lost, true); assert.equal(b.load_mw, null); // a loss with no size given is still a loss
});

test('notices AEMO drops in a burst are read on the gentler passes', async () => {
  mock(); const real = globalThis.fetch; let open = 0; const tries = {};
  globalThis.fetch = async url => {
    if (!/\.R\d+$/.test(String(url))) return real(url);
    tries[url] = (tries[url] || 0) + 1; open++; await new Promise(r => setTimeout(r, 2)); const busy = open > 4; open--;
    return busy || tries[url] === 1 ? { ok: false, status: 403, text: async () => '' } : real(url);
  };
  const a = await answer({ node_or_zone: 'SA1', interval_start: '2026-12-12T08:00:00Z', window_hours: '4' });
  assert.equal(a.notices_unread, 0); assert.equal(a.supply_lost, true); assert.equal(a.unread_reason, null);
});

test('several regions in one question: each answered as if asked alone, notices downloaded once', async () => {
  mock(); const real = globalThis.fetch; let downloads = 0; globalThis.fetch = u => { if (/\.R\d+$/.test(String(u))) downloads++; return real(u); };
  const window = { interval_start: '2026-12-11T14:00:00Z', window_hours: '24' };
  const many = await answerMany({ node_or_zone: 'TAS1, SA1, Tasmania', ...window });
  assert.deepEqual(many.regions.map(a => a.region), ['TAS1', 'SA1']); assert.equal(many.supply_lost, true); assert.deepEqual(many.regions_with_loss, ['SA1']);
  assert.equal(downloads, new Set(Object.keys(FILES)).size);
  const alone = await answer({ node_or_zone: 'SA1', ...window }), same = ({ checked_at, ...x }) => x;
  assert.deepEqual(same(many.regions[1]), same(alone));
  assert.match(many.regions[1].events[0].notices[0].published_utc, /^2026-12-12T09:20:00Z$/);
  let body; const res = { setHeader() {}, end: b => { body = JSON.parse(b); } };
  await handler({ url: '/api/aemo-events?node_or_zone=TAS1,SA1&interval_start=2026-12-11T14:00:00Z' }, res); assert.equal(body.regions.length, 2);
  await handler({ url: '/api/aemo-events?node_or_zone=SA1,WA&interval_start=2026-12-11T14:00:00Z' }, res); assert.ok(res.statusCode >= 400 && body.error);
});

test('replay: as_of answers with only what AEMO had published by then', async () => {
  const q = { node_or_zone: 'SA1', interval_start: '2026-12-12T00:00:00Z', window_hours: '24' };
  mock(); // the line trips 09:05 UTC, AEMO reports it 09:20, and reports supply back 13:00
  const before = await answer({ ...q, as_of: '2026-12-12T09:10:00Z' });
  assert.equal(before.events.length, 0); assert.equal(before.supply_lost, false);
  assert.match(before.reason, /known at 2026-12-12T09:10:00Z/); assert.doesNotMatch(before.reason, /and 2026-12-13T00:00:00Z \(/);
  assert.equal(before.window.complete, false); assert.equal(before.window.covered_to, '2026-12-12T09:10:00Z');
  const during = await answer({ ...q, as_of: '2026-12-12T10:00:00Z' });
  assert.equal(during.supply_lost, true); assert.equal(during.outage_hours, null);
  assert.equal(during.events[0].supply_restored_utc, null); assert.equal(during.events[0].notices.length, 1);
  assert.equal(during.load_lost_pct_of_region, null);
  const after = await answer({ ...q, as_of: '2026-12-13T06:00:00Z' });
  assert.equal(after.outage_hours, 3.5); assert.equal(after.window.complete, true); assert.equal(after.as_of, '2026-12-13T06:00:00Z');
});

test('replay: as_of must be a real date or moment after the window starts and not in the future', async () => {
  mock(); const q = { node_or_zone: 'SA1', interval_start: '2026-12-12T00:00:00Z' };
  for (const as_of of ['yesterday', '2026-13-45', '2026-12-11T10:00:00Z', '2099-01-01T00:00:00Z'])
    await assert.rejects(answer({ ...q, as_of }), e => e.status === 400, as_of);
});

test('replay: a notice with no publication time makes "no loss" unknown', async () => {
  mock(); const good = FILES[900003]; FILES[900003] = good.replace(/Creation Date.*/, 'Creation Date :');
  try {
    const a = await answer({ node_or_zone: 'QLD1', interval_start: '2026-12-12T00:00:00Z', window_hours: '6', as_of: '2026-12-12T05:00:00Z' });
    assert.equal(a.supply_lost, null); assert.match(a.reason, /publication time/);
  } finally { FILES[900003] = good; }
});

test('a window that has not ended is reported as the position so far', async () => {
  mock(); const RealDate = Date, now = Date.parse('2026-12-12T06:00:00Z');
  globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } };
  try {
    const a = await answer({ node_or_zone: 'QLD1', interval_start: '2026-12-12T00:00:00Z', window_hours: '24' });
    assert.equal(a.window.complete, false); assert.equal(a.window.covered_to, '2026-12-12T06:00:00Z');
    assert.match(a.reason, /has not ended yet/);
  } finally { globalThis.Date = RealDate; }
  mock(); const done = await answer({ node_or_zone: 'QLD1', interval_start: '2026-12-12T00:00:00Z', window_hours: '6' });
  assert.equal(done.window.complete, true); assert.equal(done.as_of, null); assert.doesNotMatch(done.reason, /so far|known at/);
});

test('replay: a bare date means everything published by the end of that day, as the Cascade app sends it', async () => {
  mock(); const q = { node_or_zone: 'SA1', interval_start: '2026-12-12T00:00:00Z', window_hours: '24' };
  const a = await answer({ ...q, as_of: '2026-12-12' });
  assert.equal(a.as_of, '2026-12-12T23:59:59Z'); assert.equal(a.supply_lost, true); assert.equal(a.outage_hours, 3.5);
});
