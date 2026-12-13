// Channel Manager pricing controls (docs/founder-os/FoChannels.gs + founder/metrics.js): earnings model and calibration, the owner's
// manual prices winning over the desk, price schedules by night / lead time / time of day, and MakeMyTrip per-adult prices end to end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { makeEnv } from './gas-mock.mjs';
const M = createRequire(import.meta.url)('../../founder/metrics.js');

async function ready() {
  const env = makeEnv(); env.fo.foSetup(); const token = await env.login();
  const add = (urls, extra) => env.api(Object.assign({ action: 'f.cm.listings.add', token, urls }, extra || {}));
  add(['https://www.airbnb.co.in/rooms/123456789'], { role: 'own', villa: 'ap-suite', extranet_property_id: 'P1' });
  add(['https://www.booking.com/hotel/in/ap-suite-ujjain.en-gb.html'], { role: 'own', villa: 'ap-suite', extranet_property_id: 'B1', extranet_room_id: 'R1' });
  add(['https://www.makemytrip.com/hotels/hotel-details/?hotelId=201811221234567&city=CTUJN'], { role: 'own', villa: 'ap-suite', extranet_property_id: 'M1' });
  const key = env.api({ action: 'f.cm.agent.key', token }).key;
  const agent = (action, body) => env.api(Object.assign({ action, agent_key: key, agent_id: 'vm1' }, body || {}));
  const desk = (days) => env.api({ action: 'f.cm.ratedesk', token, villa: 'ap-suite', days: days || 14 }).desk;
  return { env, token, agent, desk };
}
const H = 3600000;
const jobsOf = (env, f) => env.tab('ChannelJobs').filter(f || (() => true));

test('earnings: every OTA cut step by step; calibrating from one statement reproduces the payout; price for a target keep', () => {
  const e = M.otaEarn({ commission_pct: 18, discount_pct: 10 }, 8000, '2026-12-20');
  assert.deepEqual([e.discount, e.after_discount, e.commission, e.gst_on_commission, e.tds], [800, 7200, 1296, 233, 7]);
  assert.equal(e.keep, 7200 - 1296 - 233 - 7);
  const c = M.calibrateEarn({ commission_pct: 18 }, { price: 8000, payout: 4000 });
  assert.ok(Math.abs(c.check.keep - 4000) <= 5, 'calibrated model gives the real payout: ' + c.check.keep);
  assert.ok(c.model.discount_pct > 30 && c.model.discount_pct < 40, 'the gap is the discounts: ' + c.model.discount_pct);
  assert.ok(Math.abs(M.priceForKeep(c.model, 4000) - 8000) < 10);
  // known amounts set their own share; the rest is still solved
  const k = M.calibrateEarn({ commission_pct: 18 }, { price: 8000, payout: 4000, commission: 1500 });
  assert.ok(Math.abs(k.check.keep - 4000) <= 5); assert.ok(k.model.commission_pct > 18);
  // dated and weekday promotions only on their nights; GST-inclusive prices take GST out before commission
  const m = { commission_pct: 20, promos: [{ name: 'Diwali', pct: 15, from: '2026-11-01', to: '2026-11-10' }, { name: 'Weekend', pct: 5, weekdays: [6] }] };
  assert.equal(M.otaEarn(m, 10000, '2026-11-05').discount_pct, 15);
  assert.equal(M.otaEarn(m, 10000, '2026-11-07').discount_pct, 20, 'Saturday inside Diwali stacks both');
  assert.equal(M.otaEarn(m, 10000, '2026-12-02').discount_pct, 0);
  assert.equal(M.otaEarn({ commission_pct: 0, gst_on_commission_pct: 0, tds_pct: 0, price_includes_gst: true, room_gst_pct: 5 }, 10500, '').keep, 10000);
  assert.match(M.calibrateEarn({}, { price: 4000, payout: 5000 }).error, /lower/);
});

test('earnings model drives channel prices: more discount → higher list price, same keep; calibrate route saves; bundle shows models and ledger stats', async () => {
  const { env, token, desk } = await ready();
  const before = desk(7)[3], mmt0 = before.channels.mmt;
  assert.ok(Math.abs(mmt0.keep - before.net) <= 60 || mmt0.list === mmt0.lo || mmt0.list === mmt0.hi, 'keep ≈ the desk net');
  const r = env.api({ action: 'f.cm.earn.calibrate', token, channel: 'mmt', statement: { price: 8000, payout: 4000 }, save: true });
  assert.equal(r.ok, true, r.error); assert.ok(r.result.saved);
  const after = desk(7)[3].channels.mmt;
  assert.ok(after.keep_pct < mmt0.keep_pct, 'keep share dropped: ' + mmt0.keep_pct + ' → ' + after.keep_pct);
  assert.ok(after.list >= mmt0.list, 'MakeMyTrip asks more to keep the same');
  assert.equal(env.api({ action: 'f.cm.earn.set', token, channel: 'nope', model: {} }).ok, false);
  const s = env.api({ action: 'f.cm.earn.set', token, channel: 'booking', model: { commission_pct: 17, discount_pct: 0, promos: [{ name: 'Genius', pct: 10 }] } });
  assert.equal(s.ok, true, s.error); assert.equal(s.result.model.commission_pct, 17);
  assert.equal(Number(env.tab('ChannelSettings').find(x => x.channel === 'booking').commission_pct), 17);
  const b = env.api({ action: 'f.data', token }).channel_manager;
  assert.ok(b.earn.mmt.discount_pct > 30 && b.earn.booking.commission_pct === 17);
  assert.ok(b.fee_stats.mmt && 'with_fees' in b.fee_stats.mmt);
  assert.ok(b.occ_profiles['ap-suite'] && Array.isArray(b.schedules));
});

test('manual price wins: saved for the nights, the daily proposal keeps it, a channel price sticks to its channel only', async () => {
  const { env, token, desk } = await ready();
  const d = desk(10)[5].date;
  const below = env.api({ action: 'f.cm.jobs.propose', token, manual: { villa: 'ap-suite', dates: [d], type: 'rate', value: 3000 }, approve: true });
  assert.equal(below.result.created.length, 0, 'below the floor: asks first'); assert.equal(below.result.outside.length, 3); assert.match(below.result.errors[0], /send anyway/);
  assert.equal(desk(10)[5].source, 'desk', 'nothing saved when nothing was sent');
  const r = env.api({ action: 'f.cm.jobs.propose', token, manual: { villa: 'ap-suite', dates: [d], type: 'rate', value: 3000, force: true }, approve: true });
  assert.equal(r.ok, true, r.error); assert.equal(r.result.created.length, 3); assert.ok(r.result.earn.mmt.keep > 0);
  const n = desk(10)[5]; assert.equal(n.source, 'manual'); assert.equal(n.net, 3000);
  env.api({ action: 'f.cm.jobs.propose', token, villa: 'ap-suite', days: 10 });
  assert.ok(!jobsOf(env, j => j.reason === 'pricing' && j.date_from <= d && j.date_to >= d && j.state === 'proposed').some(j => j.channel !== 'x' && Math.abs(Number(j.new_value) - n.channels[j.channel].list) > 0), 'desk proposals carry the manual price, not the recommendation');
  const d2 = desk(10)[7].date;
  env.api({ action: 'f.cm.jobs.propose', token, manual: { villa: 'ap-suite', dates: [d2], type: 'rate', value: 7777, basis: 'channel', channels: ['airbnb'], force: true }, approve: true });
  const n2 = desk(10)[7];
  assert.equal(n2.channels.airbnb.list, 7800); assert.equal(n2.channels.airbnb.from, 'manual');
  assert.equal(n2.channels.booking.from, 'desk', 'other channels keep the desk price');
  // preview: earnings per channel, nothing created
  const p = env.api({ action: 'f.cm.jobs.propose', token, preview: true, manual: { villa: 'ap-suite', dates: [d], type: 'rate', value: 8000, basis: 'channel' } });
  assert.equal(p.result.created.length, 0); assert.ok(p.result.earn.mmt.keep < 8000 && p.result.earn.booking.commission > 0);
});

test('schedule by date and time of day: applies only inside the window, goes out approved, never twice, regular price comes back after', async () => {
  const { env, token, desk } = await ready();
  const night = desk(10)[4].date, regular = desk(10)[4].channels.booking.list;   // clock: 12:00 IST
  const r = env.api({ action: 'f.cm.sched.save', token, schedule: { name: 'Evening deal', villas: ['ap-suite'], channels: ['booking'], date_from: night, date_to: night, time_from: '18:00', time_to: '20:00', price_mode: 'channel', value: 2500 } });
  assert.equal(r.ok, true, r.error); assert.equal(r.result.tick.created, 0, 'outside the window: nothing yet');
  assert.equal(desk(10)[4].channels.booking.from, 'desk');
  env.clock.advance(6.5 * H);   // 18:30 IST (the tick runs from a trigger, no session)
  const t = env.fo.foCmScheduleTick_(); assert.equal(t.created, 1, JSON.stringify(t));
  const t2 = await env.login(), desk2 = days => env.api({ action: 'f.cm.ratedesk', token: t2, villa: 'ap-suite', days }).desk;
  const j = jobsOf(env, x => x.reason === 'schedule')[0];
  assert.deepEqual([String(j.new_value), j.state, j.channel, j.date_from], ['2500', 'queued', 'booking', night]); assert.match(j.approved_by, /@/);
  assert.equal(env.fo.foCmScheduleTick_().created, 0, 'idempotent while open');
  assert.equal(desk2(10)[4].schedule.name, 'Evening deal');
  env.clock.advance(2 * H);   // 20:30 IST: window over before the agent ran
  const back = env.fo.foCmScheduleTick_();
  assert.equal(back.reverted, 1); assert.equal(back.cancelled, 1, 'the unsent schedule price is cancelled');
  const rv = jobsOf(env, x => x.reason === 'schedule' && x.state === 'queued');
  assert.equal(rv.length, 1); assert.equal(Number(rv[0].new_value), regular); assert.match(rv[0].message, /ended/);
  assert.equal(env.fo.foCmScheduleTick_().reverted, 0);
});

test('schedule by days ahead across midnight, % of recommended; newest wins over manual; pause puts prices back; Observe mode sends nothing', async () => {
  const { env, token, desk } = await ready();
  assert.equal(env.fo.foCmInWindow_('23:10', '22:00', '06:00'), true);
  assert.equal(env.fo.foCmInWindow_('05:59', '22:00', '06:00'), true);
  assert.equal(env.fo.foCmInWindow_('07:00', '22:00', '06:00'), false);
  const d0 = desk(3)[0];
  env.api({ action: 'f.cm.jobs.propose', token, manual: { villa: 'ap-suite', dates: [d0.date], type: 'rate', value: 5000, force: true }, approve: true });
  const r = env.api({ action: 'f.cm.sched.save', token, schedule: { name: 'Late tonight −20%', villas: ['all'], lead_from: 0, lead_to: 0, time_from: '11:00', time_to: '02:00', price_mode: 'pct', value: -20 } });
  assert.equal(r.ok, true, r.error);
  const n = desk(3)[0]; assert.equal(n.source, 'schedule'); assert.equal(n.net, Math.round(d0.rec_net * 0.8 / 50) * 50, 'percent of the recommended price, not of the manual one');
  assert.equal(desk(3)[1].source, 'desk', 'only tonight (0 days ahead)');
  assert.ok(r.result.tick.created >= 3, 'all three channels: ' + JSON.stringify(r.result.tick));
  const id = r.result.schedule.schedule_id;
  const p = env.api({ action: 'f.cm.sched.set', token, schedule_id: id, status: 'paused' });
  assert.equal(p.ok, true); assert.ok(p.result.tick.reverted >= 3 || p.result.tick.cancelled >= 3);
  assert.equal(desk(3)[0].source, 'manual', 'paused: the manual price is back');
  // Observe mode: schedules change nothing on that channel
  const row = env.tab('ChannelSettings').find(x => x.channel === 'airbnb');
  env.api({ action: 'f.cm.settings.set', token, settings: { channel: 'airbnb', mode: 0 } });
  const before = jobsOf(env, j => j.channel === 'airbnb').length;
  env.api({ action: 'f.cm.sched.save', token, schedule: { name: 'x', villas: ['ap-suite'], channels: ['airbnb'], lead_from: 1, lead_to: 3, price_mode: 'net', value: 3333 } });
  assert.equal(jobsOf(env, j => j.channel === 'airbnb').length, before, 'mode ' + row.mode + '→0 proposes and sends nothing');
  // validation
  assert.match(env.api({ action: 'f.cm.sched.save', token, schedule: { name: 'n', villas: ['ap-suite'], price_mode: 'net', value: 3000 } }).error, /nights/);
  assert.match(env.api({ action: 'f.cm.sched.save', token, schedule: { name: 'n', villas: ['ap-suite'], lead_from: 0, lead_to: 0, time_from: '25:00', price_mode: 'net', value: 3000 } }).error, /HH:MM/);
  assert.match(env.api({ action: 'f.cm.sched.save', token, schedule: { name: 'n', villas: ['ap-suite'], lead_from: 0, lead_to: 0, price_mode: 'pct', value: -70 } }).error, /−50/);
});

test('MakeMyTrip per-adult prices: profile ladder, night grid with checks, jobs carry the grid, agent gets it, read-back and hand-set fallback', async () => {
  const { env, token, agent, desk } = await ready();
  assert.match(env.api({ action: 'f.cm.occ.save', token, villa: 'ap-suite', grids: {} }).error, /base occupancy/);
  const pr = env.api({ action: 'f.cm.occ.profile', token, villa: 'ap-suite', profile: { base_adults: 4, max_adults: 6, max_children: 2, step_mode: 'amt', step: 300, extra_adult: 800, extra_child: 400 } });
  assert.equal(pr.ok, true, pr.error);
  const o = desk(5)[2].channels.mmt.occ;
  assert.deepEqual(Object.keys(o).sort(), ['1', '2', '3', '4', 'xa', 'xc']);
  assert.ok(o[1] <= o[2] && o[2] <= o[3] && o[3] <= o[4]); assert.equal(o[4], desk(5)[2].channels.mmt.list); assert.deepEqual([o.xa, o.xc], [800, 400]);
  assert.equal(desk(5)[2].channels.booking.occ, null, 'only MakeMyTrip asks per adult');
  const d1 = desk(5)[2].date, d2 = desk(5)[3].date;
  const bad = env.api({ action: 'f.cm.occ.save', token, villa: 'ap-suite', grids: { [d1]: { 1: 3000, 2: 5000, 3: 4000, 4: 6000 } } });
  assert.match(bad.error, /3 adults .* cannot cost less than 2/);
  const pv = env.api({ action: 'f.cm.occ.save', token, villa: 'ap-suite', preview: true, grids: { [d1]: { 1: 3000, 2: 3500, 3: 4000, 4: 4500, xa: 900, xc: 0 } } });
  assert.equal(pv.ok, true, pv.error); assert.equal(pv.result.created.length, 0); assert.ok(pv.result.earn[d1][4] < 4500 && pv.result.earn[d1][1] < pv.result.earn[d1][4]);
  const sv = env.api({ action: 'f.cm.occ.save', token, villa: 'ap-suite', approve: true, force: true, grids: { [d1]: { 1: 3000, 2: 3500, 3: 4000, 4: 4500, xa: 900, xc: 0 }, [d2]: { 1: 3000, 2: 3500, 3: 4000, 4: 4500, xa: 900, xc: 0 } } });
  assert.equal(sv.ok, true, sv.error); assert.equal(sv.result.created.length, 1, 'two equal nights → one range ' + JSON.stringify(sv.result));
  const n = desk(5)[2]; assert.equal(n.occ_manual, true); assert.equal(n.channels.mmt.list, 4500); assert.equal(n.channels.mmt.from, 'manual');
  const j = jobsOf(env, x => x.channel === 'mmt' && x.state === 'queued')[0]; assert.equal(JSON.parse(j.occ)[1], 3000);
  // agent: the job arrives with the grid; base price read back; grid not written (recipe not calibrated) → task with the exact values
  env.api({ action: 'f.cm.settings.set', token, settings: { channel: 'mmt', dry_run: false } });
  agent('agent.heartbeat', { version: 't', sessions: { mmt: 'ok', booking: 'ok', airbnb: 'ok' } });
  const pull = agent('agent.pull', {}); const pj = pull.jobs.find(x => x.job_id === j.job_id);
  assert.ok(pj, 'job handed out'); assert.deepEqual(pj.occ, { 1: 3000, 2: 3500, 3: 4000, 4: 4500, xa: 900, xc: 0 });
  agent('agent.report', { job_id: j.job_id, result: 'done', read_back: '4500', occ_written: false });
  const jj = env.tab('ChannelJobs').find(x => x.job_id === j.job_id);
  assert.equal(jj.state, 'done'); assert.match(jj.message, /Per-adult prices still to set by hand: 1 adult ₹3,000/);
  assert.ok(env.tab('CrmTasks').some(t => /MakeMyTrip per-adult/.test(t.title) && /extra adult ₹900/.test(t.notes)));
  // a later read from the extranet shows the live ladder in the desk
  agent('agent.state', { channel: 'mmt', villa: 'ap-suite', rows: [{ date: d1, rate: 4500, available: true, occ: { 1: 3000, 2: 3500, 3: 4000, 4: 4500, xa: 900, xc: 0, junk: 5 } }] });
  assert.deepEqual(desk(5)[2].channels.mmt.live_occ, { 1: 3000, 2: 3500, 3: 4000, 4: 4500, xa: 900, xc: 0 });
  // clearing a night returns it to the ladder
  env.api({ action: 'f.cm.occ.save', token, villa: 'ap-suite', grids: { [d2]: null } });
  assert.equal(desk(5)[3].occ_manual, false);
});

test('schedule asks the exact MakeMyTrip entries per villa: per-adult grid goes out as typed, other channels untouched, bad grids refused', async () => {
  const { env, token, desk } = await ready();
  env.api({ action: 'f.cm.occ.profile', token, villa: 'ap-suite', profile: { base_adults: 4, max_adults: 6, max_children: 2, step_mode: 'amt', step: 300, extra_adult: 800, extra_child: 400 } });
  const night = desk(10)[4].date, booking0 = desk(10)[4].channels.booking;
  const S = (x) => env.api({ action: 'f.cm.sched.save', token, schedule: Object.assign({ name: 'MMT party prices', villas: ['ap-suite'], channels: ['mmt'], date_from: night, date_to: night, price_mode: 'channel' }, x) });
  const grid = { 1: 2600, 2: 3000, 3: 3400, 4: 4000, xa: 900, xc: 450 };
  // refused: smaller party dearer, villa without a set-up, other channels without a price
  assert.match(S({ occ: { 'ap-suite': Object.assign({}, grid, { 1: 3500 }) } }).error, /cannot cost less/);
  assert.match(S({ villas: ['ap-suite', 'villa-aranya'], occ: { 'ap-suite': grid, 'villa-aranya': { 4: 5000 } } }).error, /base occupancy first/);
  assert.match(S({ channels: ['mmt', 'booking'], occ: { 'ap-suite': grid } }).error, /other channels/);
  assert.match(S({ occ: { 'ap-suite': { 1: 2600 } } }).error, /base\) MakeMyTrip price/);
  // MakeMyTrip only, grid only: no price needed
  const r = S({ occ: { 'ap-suite': grid } }); assert.ok(r.ok, r.error);
  const sch = env.tab('PriceSchedules')[0]; assert.equal(String(sch.value), ''); assert.deepEqual(JSON.parse(sch.occ), { 'ap-suite': { 1: 2600, 2: 3000, 3: 3400, 4: 4000, xa: 900, xc: 450 } });
  const j = jobsOf(env, x => x.reason === 'schedule' && x.channel === 'mmt');
  assert.equal(j.length, 1, JSON.stringify(r.result.tick)); assert.equal(Number(j[0].new_value), 4000);
  assert.deepEqual(JSON.parse(j[0].occ), { 1: 2600, 2: 3000, 3: 3400, 4: 4000, xa: 900, xc: 450 });
  const n = desk(10)[4];
  assert.equal(n.channels.mmt.from, 'schedule'); assert.equal(n.channels.mmt.occ['2'], 3000);
  assert.equal(n.channels.booking.from, booking0.from); assert.equal(n.channels.booking.list, booking0.list);   // the other channels keep their price
  assert.equal(jobsOf(env, x => x.reason === 'schedule' && x.channel !== 'mmt').length, 0);
  // a price plus entries: other channels get the price, MakeMyTrip gets the typed grid
  const r2 = S({ schedule_id: sch.schedule_id, channels: ['mmt', 'booking'], value: 5000, occ: { 'ap-suite': grid } }); assert.ok(r2.ok, r2.error);
  const n2 = desk(10)[4]; assert.equal(n2.channels.booking.list, 5000); assert.equal(n2.channels.mmt.list, 4000);
});

test('schedule −% of the LIVE prices: every MakeMyTrip box scaled, recommendation shown beside it, never compounds, the earlier live prices come back after', async () => {
  const { env, token, agent, desk } = await ready();
  env.api({ action: 'f.cm.occ.profile', token, villa: 'ap-suite', profile: { base_adults: 4, max_adults: 6, max_children: 2, step_mode: 'amt', step: 300, extra_adult: 800, extra_child: 400 } });
  ['mmt', 'booking'].forEach(ch => env.api({ action: 'f.cm.settings.set', token, settings: { channel: ch, dry_run: false } }));
  agent('agent.heartbeat', { version: 't', sessions: { mmt: 'ok', booking: 'ok', airbnb: 'ok' } });
  const N = desk(10)[4].date, liveGrid = { 1: 4000, 2: 4800, 3: 5400, 4: 6000, xa: 1000, xc: 500 };
  agent('agent.state', { channel: 'mmt', villa: 'ap-suite', rows: [{ date: N, rate: 6000, available: true, occ: Object.assign({ nb: 4900 }, liveGrid) }] });
  agent('agent.state', { channel: 'booking', villa: 'ap-suite', rows: [{ date: N, rate: 5000, available: true }] });
  const sched = { name: 'Last-minute −10%', villas: ['ap-suite'], channels: ['mmt', 'booking'], date_from: N, date_to: N, price_mode: 'pct', value: -10, pct_base: 'live' };
  // preview: live → new for every box, recommendation beside it, nothing saved or sent
  const pv = env.api({ action: 'f.cm.sched.preview', token, schedule: sched });
  assert.equal(pv.ok, true, pv.error); assert.equal(env.tab('PriceSchedules').length, 0); assert.equal(jobsOf(env).length, 0);
  const pn = pv.result.preview[0].nights[0]; assert.equal(pn.date, N);
  assert.equal(pn.channels.mmt.live, 6000); assert.equal(pn.channels.mmt.list, 5400); assert.equal(pn.channels.booking.list, 4500);
  assert.deepEqual(pn.channels.mmt.occ, { 1: 3600, 2: 4300, 3: 4850, 4: 5400, xa: 900, xc: 450 });
  assert.ok(pn.channels.mmt.reg > 0 && pn.channels.mmt.reg_occ && pn.channels.mmt.ref.src === 'live');
  // save: goes out now, the price before the cut is remembered
  const r = env.api({ action: 'f.cm.sched.save', token, schedule: sched }); assert.ok(r.ok, r.error); assert.equal(r.result.tick.created, 2, JSON.stringify(r.result.tick));
  const ref = JSON.parse(env.tab('InventoryCalendar').find(x => x.villa === 'ap-suite' && String(x.date).slice(0, 10) === N).live_ref);
  assert.equal(ref.mmt.v, 6000); assert.deepEqual(ref.mmt.occ, liveGrid); assert.equal(ref.booking.v, 5000);
  const mj = jobsOf(env, x => x.channel === 'mmt' && x.reason === 'schedule')[0]; assert.equal(Number(mj.new_value), 5400); assert.deepEqual(JSON.parse(mj.occ), { 1: 3600, 2: 4300, 3: 4850, 4: 5400, xa: 900, xc: 450 });
  // the agent sets the new prices and reads them back: the next updates work from the remembered price, not the cut one
  const pull = agent('agent.pull', {}); pull.jobs.forEach(j => agent('agent.report', { job_id: j.job_id, result: 'done', read_back: String(j.new_value), occ_written: true }));
  agent('agent.state', { channel: 'mmt', villa: 'ap-suite', rows: [{ date: N, rate: 5400, available: true, occ: { 1: 3600, 2: 4300, 3: 4850, 4: 5400, xa: 900, xc: 450 } }] });
  for (let i = 0; i < 3; i++) { const t = env.fo.foCmScheduleTick_(); assert.equal(t.created + t.reverted, 0, 'no compounding: ' + JSON.stringify(t)); }
  const t1 = await env.login(), n = env.api({ action: 'f.cm.ratedesk', token: t1, villa: 'ap-suite', days: 10 }).desk[4];
  assert.equal(n.channels.mmt.list, 5400); assert.equal(n.channels.mmt.ref.src, 'before');
  // pause: the exact live prices from before come back, every box; then it stays put
  const back = env.api({ action: 'f.cm.sched.set', token: t1, schedule_id: env.tab('PriceSchedules')[0].schedule_id, status: 'paused' });
  assert.equal(back.result.tick.reverted, 2, JSON.stringify(back.result.tick));
  const rv = jobsOf(env, x => x.reason === 'schedule' && x.state === 'queued');
  const rm = rv.find(x => x.channel === 'mmt'), rb = rv.find(x => x.channel === 'booking');
  assert.equal(Number(rm.new_value), 6000); assert.deepEqual(JSON.parse(rm.occ), liveGrid); assert.match(rm.message, /from before the schedule/); assert.equal(Number(rb.new_value), 5000);
  const t3 = env.fo.foCmScheduleTick_(); assert.equal(t3.created + t3.reverted, 0, JSON.stringify(t3));
});

test('live −% with typed MakeMyTrip boxes still remembers the live price and puts it back', async () => {
  const { env, token, agent, desk } = await ready();
  env.api({ action: 'f.cm.occ.profile', token, villa: 'ap-suite', profile: { base_adults: 4, max_adults: 6, step_mode: 'amt', step: 300 } });
  env.api({ action: 'f.cm.settings.set', token, settings: { channel: 'mmt', dry_run: false } });
  agent('agent.heartbeat', { version: 't', sessions: { mmt: 'ok', booking: 'ok', airbnb: 'ok' } });
  const N = desk(10)[4].date, liveGrid = { 1: 4000, 2: 4800, 3: 5400, 4: 6000, xa: 1000, xc: 500 };
  agent('agent.state', { channel: 'mmt', villa: 'ap-suite', rows: [{ date: N, rate: 6000, available: true, occ: liveGrid }] });
  const r = env.api({ action: 'f.cm.sched.save', token, schedule: { name: 'Typed', villas: ['ap-suite'], channels: ['mmt'], date_from: N, date_to: N, price_mode: 'pct', value: -10, pct_base: 'live', occ: { 'ap-suite': { 1: 3500, 2: 4300, 3: 4850, 4: 5400 } } } });
  assert.ok(r.ok, r.error);
  const j = jobsOf(env, x => x.channel === 'mmt' && x.reason === 'schedule')[0]; assert.equal(JSON.parse(j.occ)[1], 3500);
  const ref = JSON.parse(env.tab('InventoryCalendar').find(x => x.villa === 'ap-suite' && String(x.date).slice(0, 10) === N).live_ref);
  assert.equal(ref.mmt.v, 6000); assert.deepEqual(ref.mmt.occ, liveGrid);
  const back = env.api({ action: 'f.cm.sched.set', token, schedule_id: env.tab('PriceSchedules')[0].schedule_id, status: 'deleted' });
  const rv = jobsOf(env, x => x.reason === 'schedule' && x.state === 'queued' && Number(x.new_value) === 6000);
  assert.equal(back.result.tick.reverted, 1); assert.equal(rv.length, 1); assert.deepEqual(JSON.parse(rv[0].occ), liveGrid);
});
