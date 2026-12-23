#!/usr/bin/env node
// Runs the code-only signal adapters (no Claude): weather, holidays, Hindu calendar, expected arrivals → research/signals-auto.json
// (+ research/arrivals.json with the day-by-day rail / road / air ESTIMATE and its sources).
// Then: node scripts/push-market.mjs --signals research/signals-auto.json
import { writeFileSync, mkdirSync } from 'node:fs';
import * as weather from './weather.mjs';
import * as holidays from './holidays.mjs';
import * as calendar from './calendar.mjs';
import * as arrivals from './arrivals.mjs';
const now = new Date().toISOString(), today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10), out = [], report = [];
async function run(name, fn) { try { const rows = await fn(); out.push(...rows); report.push(name + ': ' + rows.length); } catch (e) { report.push(name + ': FAILED ' + e.message); } }
const only = process.argv.slice(2).filter(a => !a.startsWith('-'));
if (!only.length || only.includes('weather')) await run('weather', async () => weather.normalise(await weather.fetchRaw(), now));
let holRows = null;   // reused by the arrivals model (a failed holidays fetch just means no holiday uplift there)
if (!only.length || only.includes('holidays') || only.includes('arrivals')) await run('holidays', async () => (holRows = holidays.normalise(await holidays.fetchRaw(), now, today)));
if (!only.length || only.includes('calendar')) await run('calendar', async () => calendar.normalise(today, 120, now));
mkdirSync('research', { recursive: true });
if (!only.length || only.includes('arrivals')) await run('arrivals', async () => {
  const rows = arrivals.normalise(today, 90, arrivals.weekStart(), holRows);   // fetched_at = week start: one set of rows per week in the Signals tab
  writeFileSync('research/arrivals.json', JSON.stringify({ collected_at: now, label: 'ESTIMATE (modelled, not counted)', scale: arrivals.scale(), cross_check: arrivals.crossCheck(), sources: arrivals.sources(), days: arrivals.estimate(today, 90, { holidayRows: holRows || [], events: arrivals.events() }) }, null, 1));
  return rows;
});
writeFileSync('research/signals-auto.json', JSON.stringify({ collected_at: now, desk_signals: out }, null, 1));
console.log('signals: ' + report.join(' · ') + ' → research/signals-auto.json (' + out.length + ' rows)');
if (report.some(r => /FAILED/.test(r))) process.exitCode = 0;   // a failing adapter is retried next run; the others still go through
