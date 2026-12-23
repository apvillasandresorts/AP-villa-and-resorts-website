// Signal adapter: expected visitor arrivals in Ujjain per day (rail / road / air), next 90 days. A MODEL, never a count.
// Scale: the temple committee's 2025 darshan count, Indore airport's AAI passenger total, the open rail timetable (datameet, CC0)
// and the Simhastha 2016 rail share; all in arrivals-reference.json with source URL and date (those hosts are not fetched live:
// several refused automated access from the build network, and the figures change yearly, not daily).
// Daily shape: weekday and month profiles, the Hindu calendar (calendar.mjs, computed), public holidays (holidays.mjs, Google public
// iCal), school breaks and the Ujjain event list in founder/insights.js. Output: index (1.00 = an average 2025 day), index_dow (vs an
// average day of the same weekday: what the pricing desk receives) and a people-per-day ESTIMATE with a range.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as calendar from './calendar.mjs';
const require = createRequire(import.meta.url);
export const id = 'arrivals', sla_h = 24 * 10, weight = 0.4, source = 'Arrivals model: temple count, AAI Indore airport, open rail timetable, calendar', terms = 'public figures; modelled ESTIMATE';
export const SOURCE_URL = 'https://github.com/apvillasandresorts/AP-villa-and-resorts-website/blob/main/scripts/signals/arrivals-reference.json';
export const REF = JSON.parse(readFileSync(new URL('./arrivals-reference.json', import.meta.url), 'utf8'));
const F = REF.facts, A = REF.assumptions;
const add = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const days = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5) + 1;
const r2 = v => Math.round(v * 100) / 100, r100 = v => Math.round(v / 100) * 100;

/** Arrivals on an average 2025 day, from the temple count (top-down), and its rail / air parts. */
export function scale() {
  const t = F.temple_darshans_2025, perDay = t.value / days(t.from, t.to), people = perDay * A.outside_share.value / A.darshans_per_visitor.value;
  const a = F.indore_airport_fy2026, idrArrivals = a.passengers / days(a.from, a.to) / 2, air = idrArrivals * A.air_share_of_idr_arrivals.value;
  return { darshans_per_day: Math.round(perDay), people: Math.round(people), rail: Math.round(people * A.rail_share.value), air: Math.round(air), idr_arrivals_per_day: Math.round(idrArrivals) };
}
/** Bottom-up cross-check: trains × alighting + cars × people + flights (shown in the report, not used in the numbers). */
export function crossCheck(alightingPerTrain = 150, peoplePerCar = 4) {
  const r = F.rail_timetable_ujn, trains = r.trains_stopping - r.named_weekly + r.named_weekly / 7;
  return { rail: Math.round(trains * alightingPerTrain), car: F.cars_ordinary_day.value * peoplePerCar, air: scale().air, note: 'plus buses, two-wheelers and taxis from Indore, which no public figure covers' };
}
function inRange(date, from, to) { const md = date.slice(5); return from <= to ? md >= from && md <= to : md >= from || md <= to; }
function mega(date, events) { return (events || []).find(e => e.kind === 'mega' && date >= e.start && date <= e.end) || null; }
/** Multiplier for one day before normalisation, with its drivers. calRow / holRow = that night's calendar.mjs / holidays.mjs rows. */
export function shape(date, calRow, holRow) {
  const w = new Date(date + 'T00:00:00Z').getUTCDay(), m = Number(date.slice(5, 7)) - 1, why = [];
  let x = A.weekday.values[w] * A.month.values[m];
  const shravan = !!(calRow && /Shravan/.test(calRow.notes || ''));
  if (shravan) { x *= A.shravan_season.value; why.push('Shravan month ×' + A.shravan_season.value); }
  if (calRow && calRow.index > 1) {
    const E = A.festival_elasticity.value, f = Math.max(1, (1 + E * (calRow.index - 1)) / (shravan ? 1 + E * 0.12 : 1));
    if (f > 1.001) { x *= f; why.push(calRow.notes.split(' · ').filter(l => l !== 'Shravan month').slice(0, 2).join(' + ') + ' ×' + r2(f)); }
  }
  if (holRow && holRow.index > 1) { const h = 1 + A.holiday_elasticity.value * (holRow.index - 1); x *= h; why.push(holRow.notes + ' ×' + r2(h)); }
  A.school_breaks.values.forEach(([from, to, f, label]) => { if (inRange(date, from, to)) { x *= f; why.push(label + ' ×' + f); } });
  return { x, why, dow: A.weekday.values[w] / (A.weekday.values.reduce((a, b) => a + b, 0) / 7) };
}
let NORM = null;
/** Mean of shape() over 2025 (the temple-count year, no holiday feed), so index 1.00 = an average 2025 day. */
export function norm() {
  if (NORM) return NORM;
  const rows = calendar.normalise('2025-01-01', 365, '2025-01-01T00:00:00Z'), by = {}; rows.forEach(r => { by[r.for_date] = r; });
  let s = 0; for (let i = 0; i < 365; i++) { const d = add('2025-01-01', i); s += shape(d, by[d], null).x; }
  return (NORM = s / 365);
}
export function growth(date) { const g = A.growth_per_year, yrs = (Date.parse(date + 'T00:00:00Z') - Date.parse('2025-07-02T00:00:00Z')) / (365.25 * 864e5); return Math.min(g.cap, Math.pow(1 + g.value, yrs)); }
/**
 * Day-by-day estimate. opts.calendarRows / holidayRows: rows from calendar.normalise / holidays.normalise (holidays may be missing:
 * then holidays simply add nothing). opts.events: Ujjain event list (founder/insights.js allEvents) for the Simhastha window.
 */
export function estimate(today, n = 90, opts = {}) {
  const cal = {}, hol = {}, S = scale(), N = norm(), out = [];
  (opts.calendarRows || calendar.normalise(today, n, opts.fetchedAt)).forEach(r => { cal[r.for_date] = r; });
  (opts.holidayRows || []).filter(r => r.status !== 'blocked').forEach(r => { hol[r.for_date] = r; });
  for (let i = 0; i < n; i++) {
    const d = add(today, i), sh = shape(d, cal[d], hol[d]), ev = mega(d, opts.events), idx = sh.x / N, g = growth(d);
    if (ev) { out.push({ date: d, index: 2, index_dow: 2, people: null, rail: null, road: null, air: null, low: null, high: null, mega: true, drivers: [ev.name + ' (' + ev.confidence + '): crowds far beyond this model; use the mela authority\'s plans'] }); continue; }
    const people = S.people * g * idx, rail = S.rail * g * (1 + A.rail_elasticity.value * (idx - 1)), air = S.air * g * (1 + A.air_elasticity.value * (idx - 1));
    out.push({ date: d, index: r2(idx), index_dow: r2(idx / sh.dow), people: r100(people), rail: r100(rail), road: r100(Math.max(0, people - rail - air)), air: r100(air), low: r100(people * A.range.low), high: r100(people * A.range.high), drivers: sh.why });
  }
  return out;
}
export function sources() {
  return Object.keys(F).map(k => ({ id: k, what: F[k].what, source: F[k].source, url: F[k].url })).concat([{ id: 'calendar', what: 'Hindu calendar, computed', source: calendar.source, url: calendar.SOURCE_URL }]);
}
const fmt = v => Math.round(v).toLocaleString('en-IN'), DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Desk signal rows (one per night). fetched_at is pinned to the IST week start so repeat runs in a week do not add duplicate rows. */
export function events() { try { return require('../../founder/insights.js').allEvents(); } catch (e) { return []; } }
export function normalise(today, n = 90, fetchedAt = new Date().toISOString(), holidayRows = null, ev = events()) {
  return estimate(today, n, { holidayRows, events: ev, fetchedAt }).map(e => ({
    // the desk index compares with a normal day of the SAME weekday (price models already price weekends): people per day include it
    signal_id: id, for_date: e.date, index: Math.max(0.5, Math.min(2, e.index_dow)), source_url: SOURCE_URL, fetched_at: fetchedAt, status: 'live',
    raw_value: e.mega ? 'ESTIMATE not modelled (mega event)' : 'ESTIMATE ~' + fmt(e.people) + ' arrivals (range ' + fmt(e.low) + '–' + fmt(e.high) + '): rail ' + fmt(e.rail) + ' · road ' + fmt(e.road) + ' · air ' + fmt(e.air),
    notes: ('Modelled, not counted. Index vs a normal ' + DOW[new Date(e.date + 'T00:00:00Z').getUTCDay()] + '. ' + (e.drivers.length ? e.drivers.join('; ') + '. ' : 'ordinary day. ') + 'Scale: temple count 2025, AAI Indore FY26, rail timetable, MP Tourism').slice(0, 300),
  }));
}
export function weekStart(nowMs = Date.now()) { const ist = new Date(nowMs + 330 * 60000), d = ist.toISOString().slice(0, 10), w = ist.getUTCDay(); return new Date(Date.parse(add(d, -((w + 6) % 7)) + 'T00:00:00+05:30')).toISOString(); }
/** Rail scale from the open timetable (datameet/railways, CC0): distinct trains stopping at a station. */
export function trainsAt(schedules, trains, code = 'UJN') {
  const tb = {}; (trains.features || trains).forEach(f => { const p = f.properties || f; tb[p.number] = p; });
  const nums = [...new Set(schedules.filter(s => s.station_code === code).map(s => s.train_number))];
  return { station: code, trains_stopping: nums.length, named_weekly: nums.filter(nn => /weekly/i.test((tb[nn] || {}).name || '') && !/bi-?weekly|tri-?weekly/i.test(tb[nn].name)).length,
    originating: nums.filter(nn => (tb[nn] || {}).from_station_code === code).length, terminating: nums.filter(nn => (tb[nn] || {}).to_station_code === code).length };
}
if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href && process.argv[2] === '--rail') {
  console.log(JSON.stringify(trainsAt(JSON.parse(readFileSync(process.argv[3], 'utf8')), JSON.parse(readFileSync(process.argv[4], 'utf8')), process.argv[5] || 'UJN')));
}
