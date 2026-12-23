// Expected arrivals in Ujjain (scripts/signals/arrivals.mjs): a labelled ESTIMATE from public figures + calendar, never a count.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as arrivals from '../scripts/signals/arrivals.mjs';
import * as holidays from '../scripts/signals/holidays.mjs';

const NOW = '2026-10-25T10:00:00.000Z';
const fx = f => readFileSync(new URL('./fixtures/' + f, import.meta.url), 'utf8');

test('reference table: every FACT has an https source and a date; every modelling choice is labelled ASSUMPTION', () => {
  const R = arrivals.REF;
  assert.match(R.checked, /^\d{4}-\d{2}-\d{2}$/);
  Object.entries(R.facts).forEach(([k, f]) => { assert.equal(f.label, 'FACT', k); assert.match(f.url, /^https:\/\//, k); assert.ok(f.source && f.what, k); });
  Object.entries(R.assumptions).forEach(([k, a]) => assert.equal(a.label, 'ASSUMPTION', k));
  assert.ok(!/@|\+91/.test(JSON.stringify(R)), 'no personal data');
});

test('scale: an average 2025 day comes from the temple count; rail and air parts are a minority; cross-check is shown', () => {
  const s = arrivals.scale();
  assert.equal(s.darshans_per_day, Math.round(55000000 / 349));
  assert.ok(s.people > 50000 && s.people < 150000, String(s.people));
  assert.ok(s.rail > 0 && s.rail < s.people * 0.3 && s.air > 0 && s.air < s.rail);
  const c = arrivals.crossCheck(); assert.ok(c.rail > 0 && c.car > 0 && /buses/.test(c.note));
});

test('index: 1.00 = an average 2025 day; weekends and festivals up, May heat down; Mahashivratri and Shravan Mondays peak', () => {
  const peak = arrivals.estimate('2027-02-20', 20), ms = peak.find(e => e.date === '2027-03-06');
  assert.ok(ms.index >= 2, 'Mahashivratri ≥ 2× an average day: ' + ms.index); assert.ok(ms.drivers.some(d => /Mahashivratri/.test(d)));
  const year = arrivals.estimate('2025-01-01', 365, { calendarRows: undefined });
  const mean = year.reduce((a, e) => a + e.index, 0) / year.length; assert.ok(Math.abs(mean - 1) < 0.02, 'mean ' + mean);
  const shravanMon = arrivals.estimate('2026-07-25', 40).filter(e => e.drivers.some(d => /Shravan Monday/.test(d)));
  assert.deepEqual(shravanMon.map(e => e.date), ['2026-08-03', '2026-08-10', '2026-08-17', '2026-08-24'], 'same Mondays as the calendar test'); assert.ok(shravanMon.every(e => e.index > 1.8));
  const may = arrivals.estimate('2027-05-10', 7), sat = may.find(e => new Date(e.date + 'T00:00:00Z').getUTCDay() === 6), tue = may.find(e => new Date(e.date + 'T00:00:00Z').getUTCDay() === 2);
  assert.ok(sat.index > tue.index, 'Saturday above Tuesday'); assert.ok(tue.index < 1, 'a May weekday is below average');
});

test('rail / road / air add up to people per day within rounding; range brackets the estimate; peak growth goes to road', () => {
  arrivals.estimate('2026-12-23', 90).forEach(e => {
    assert.ok(Math.abs(e.rail + e.road + e.air - e.people) <= 200, e.date);
    assert.ok(e.low < e.people && e.people < e.high);
  });
  const [normal] = arrivals.estimate('2027-03-02', 1), [peak] = arrivals.estimate('2027-03-06', 1);
  assert.ok(peak.road / peak.people > normal.road / normal.people, 'trains are capacity-limited');
});

test('holidays feed lifts its nights; the Simhastha window is flagged, not modelled', () => {
  const hol = holidays.normalise(fx('india-holidays.ics'), NOW, '2026-10-25', 90);
  const without = arrivals.estimate('2026-11-01', 10), withH = arrivals.estimate('2026-11-01', 10, { holidayRows: hol });
  const d = '2026-11-08'; assert.ok(withH.find(e => e.date === d).index > without.find(e => e.date === d).index, 'Diwali holiday lifts arrivals');
  const sim = arrivals.estimate('2028-04-10', 2, { events: arrivals.events() });
  assert.ok(sim.every(e => e.mega && e.people === null && e.index === 2));
});

test('desk rows: valid signal rows (index 0.5–2.0, https source, ESTIMATE label, sources named), fetched_at pinned to the week', () => {
  const wk = arrivals.weekStart(Date.parse('2026-12-24T10:00:00Z'));
  assert.equal(wk, '2026-12-20T18:30:00.000Z', 'Monday 21 Dec 00:00 IST');
  const rows = arrivals.normalise('2026-12-23', 90, wk);
  assert.equal(rows.length, 90);
  rows.forEach(r => {
    assert.equal(r.signal_id, 'arrivals'); assert.ok(r.index >= 0.5 && r.index <= 2); assert.match(r.source_url, /^https:\/\//);
    assert.match(r.raw_value, /^ESTIMATE/); assert.match(r.notes, /Modelled, not counted/); assert.ok(r.notes.length <= 300 && r.raw_value.length <= 300);
    assert.equal(r.fetched_at, wk);
  });
  const est = arrivals.estimate('2026-12-23', 90), sat = est.find(e => e.date === '2027-01-09'), tue = est.find(e => e.date === '2027-01-12');
  assert.ok(sat.index > tue.index && Math.abs(sat.index_dow - tue.index_dow) < 0.05, 'the desk index leaves the weekday pattern to the price models');
  assert.equal(rows.find(r => r.for_date === '2027-01-09').index, sat.index_dow); assert.match(rows.find(r => r.for_date === '2027-01-09').notes, /normal Saturday/);
});

test('rail scale can be recomputed from the open timetable format (datameet, CC0)', () => {
  const schedules = [{ station_code: 'UJN', train_number: '1' }, { station_code: 'UJN', train_number: '2' }, { station_code: 'UJN', train_number: '2' }, { station_code: 'INDB', train_number: '3' }];
  const trains = { features: [{ properties: { number: '1', name: 'Ujjain Express', from_station_code: 'UJN' } }, { properties: { number: '2', name: 'Somewhere (Weekly) Special', to_station_code: 'X' } }] };
  assert.deepEqual(arrivals.trainsAt(schedules, trains), { station: 'UJN', trains_stopping: 2, named_weekly: 1, originating: 1, terminating: 0 });
});
