// Revenue engine (founder/revenue-engine.js): projected inventory calendar, AI price setter, OTA fee maths, channel earnings.
// FICTIONAL sample bookings only (no real guest data).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const R = require('../../founder/revenue-engine.js');
const D = require('../../founder/desk.js');
const M = require('../../founder/metrics.js');
const FACTS = JSON.parse(readFileSync(new URL('../../content/business-facts.json', import.meta.url), 'utf8'));

const addD = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const TODAY = '2026-12-26';
// same suites as FO_UNITS in founder/app.js
const FO_UNITS = { 'rudrangan-suites': [['classic', 'Classic', 'Classic Suite', '', 8], ['deluxe', 'Deluxe', 'Deluxe Suite', '', 15], ['supreme', 'Supreme', 'Supreme Suite', '', 18]] };
const unitsOf = pid => FO_UNITS[pid] || [];
const props = [['rudrangan-suites', 'Rudrangan Suites', 4, 41, 5100], ['ap-suite', 'AP Suite', 2, 4, 4200], ['divinestay', 'Divinestay', 3, 8, 5500], ['om-shanti-stay', 'Om Shanti Stay', 2, 6, 4500], ['villa-aranya', 'Villa Aranya', 3, 8, 5800]]
  .map(([property_id, name, bedrooms, sleeps, from_rate]) => ({ property_id, name, bedrooms, sleeps, from_rate, units: 1, active: 'yes' }));
let k = 0;
const bk = (pid, ci, co, adults, extra = {}) => Object.assign({ booking_id: 'B' + (++k), property_id: pid, checkin: ci, checkout: co, nights: Math.round((Date.parse(co) - Date.parse(ci)) / 864e5), adults, children: 0, status: 'confirmed', channel: 'Direct', gross_amount: 10000, created_at: addD(TODAY, -10 + k) + 'T10:00:00' }, extra);
const base = (bookings, extra = {}) => Object.assign({ today: TODAY, serverTime: TODAY + 'T09:00:00+05:30', properties: props, channels: [], bookings, payments: [], blocks: [], settings: {}, competitors: [], market_rates: [], signals: [], recommendations: [], price_decisions: [] }, extra);

test('business facts: regular beds, price range and per-guest step per suite', () => {
  assert.equal(R.regularBeds('2 king beds + 4 extra mattresses'), 4);
  assert.equal(R.regularBeds('2 king beds and 1 single bed + up to 10 extra mattresses'), 5);
  assert.equal(R.regularBeds('3 king beds and 2 single beds + up to 10 extra mattresses'), 8);
  assert.deepEqual(R.priceRange('From ₹5,100 to ₹10,100 a night, depending on guests'), [5100, 10100]);
  const f = R.factsFor(FACTS, props);
  assert.equal(f['ap-suite'].from, 4200);
  const s = f['rudrangan-suites'].suites;
  assert.deepEqual(Object.keys(s).sort(), ['classic', 'deluxe', 'supreme'], 'the "all three together" line is not a suite');
  assert.equal(s.classic.extra, 1250); assert.equal(s.deluxe.extra, 500); assert.equal(s.supreme.extra, 500);
  assert.equal(R.guestPrice(s.classic, 5100, 4), 5100); assert.equal(R.guestPrice(s.classic, 5100, 8), 10100); assert.equal(R.guestPrice(s.supreme, 10100, 30), 15100, 'capped at the suite maximum');
});

test('projected calendar keeps stays in place, never changes the real data', () => {
  k = 0;
  const data = base([bk('divinestay', '2026-12-28', '2026-12-30', 6), bk('rudrangan-suites', '2026-12-28', '2026-12-31', 5, { unit: 'deluxe' })]);
  const before = JSON.stringify(data), p = R.project(data, { today: TODAY, unitsOf, facts: FACTS });
  assert.equal(JSON.stringify(data), before, 'nothing written');
  assert.equal(p.summary.keep, 2); assert.equal(p.moves.length, 0);
});

test('overbooking: the later booking moves to the best-fitting free villa; earlier booking keeps its place', () => {
  k = 0;
  const first = bk('ap-suite', '2026-12-30', '2027-01-01', 4), second = bk('ap-suite', '2026-12-31', '2027-01-02', 3);
  const p = R.project(base([first, second, bk('om-shanti-stay', '2026-12-29', '2027-01-03', 5)]), { today: TODAY, unitsOf, facts: FACTS });
  assert.equal(p.plan[first.booking_id].action, 'keep');
  const m = p.plan[second.booking_id];
  assert.equal(m.action, 'move');
  assert.match(m.reason, /clashes/);
  // 3 guests: the smallest free place that sleeps 3 is Classic Suite (8), before the 8-sleeper villas; Om Shanti is taken
  assert.equal(m.to[0], 'rudrangan-suites|classic', 'smallest fitting free place, so bigger ones stay free');
});

test('unallotted Rudrangan group goes to the one suite that fits; a 30-guest group gets two suites together', () => {
  k = 0;
  const g16 = bk('rudrangan-suites', '2026-12-30', '2027-01-01', 16), g30 = bk('rudrangan-suites', '2027-01-05', '2027-01-07', 30);
  const p = R.project(base([g16, g30]), { today: TODAY, unitsOf, facts: FACTS });
  assert.equal(p.plan[g16.booking_id].action, 'allot');
  assert.deepEqual(p.plan[g16.booking_id].to, ['rudrangan-suites|supreme']);
  assert.deepEqual(p.plan[g30.booking_id].to.sort(), ['rudrangan-suites|deluxe', 'rudrangan-suites|supreme'], 'fewest suites that together sleep 30');
});

test('too big, blocked, split stay and no room at all', () => {
  k = 0;
  const big = bk('ap-suite', '2027-01-10', '2027-01-12', 7);   // AP Suite sleeps 4
  const inBlock = bk('villa-aranya', '2027-01-15', '2027-01-16', 6);
  const p = R.project(base([big, inBlock], { blocks: [{ property_id: 'villa-aranya', start: '2027-01-14', end: '2027-01-17', reason: 'paint' }] }), { today: TODAY, unitsOf, facts: FACTS });
  assert.equal(p.plan[big.booking_id].action, 'move'); assert.match(p.plan[big.booking_id].reason, /more than AP Suite sleeps/);
  assert.equal(p.plan[inBlock.booking_id].action, 'move'); assert.match(p.plan[inBlock.booking_id].reason, /blocked/);
  assert.notEqual(p.plan[inBlock.booking_id].to[0].split('|')[0], 'villa-aranya');

  // an 18-guest group whose villa is double-booked: every big place is taken on 2 Feb, so nothing works (needs a decision)
  k = 0;
  const g = bk('divinestay', '2027-02-01', '2027-02-04', 18);
  const full = [bk('divinestay', '2027-01-31', '2027-02-05', 6, { created_at: '2026-12-01' })].concat(['classic', 'deluxe', 'supreme'].map(u => bk('rudrangan-suites', '2027-02-02', '2027-02-03', 4, { unit: u })));
  const q = R.project(base(full.concat([g])), { today: TODAY, unitsOf, facts: FACTS });
  assert.equal(q.plan[g.booking_id].action, 'unplaced');
  // with 2 Feb free, Supreme (sleeps 18) takes the group on its own
  const q1 = R.project(base([full[0], g]), { today: TODAY, unitsOf, facts: FACTS });
  assert.deepEqual(q1.plan[g.booking_id].to, ['rudrangan-suites|supreme']);
  // a 6-guest stay: no place is free for all three nights, but one change of place works
  k = 0;
  const s6 = bk('ap-suite', '2027-03-01', '2027-03-04', 6);
  const n1 = ['om-shanti-stay', 'divinestay'].map(v => bk(v, '2027-03-01', '2027-03-02', 2)).concat(['classic', 'supreme'].map(u => bk('rudrangan-suites', '2027-03-01', '2027-03-02', 2, { unit: u })));
  const n3 = [bk('villa-aranya', '2027-03-03', '2027-03-04', 2), bk('rudrangan-suites', '2027-03-03', '2027-03-04', 2, { unit: 'deluxe' })];
  const ap = bk('ap-suite', '2027-03-02', '2027-03-03', 2, { created_at: '2026-12-01' });   // AP Suite is taken too (and sleeps only 4)
  const q2 = R.project(base(n1.concat(n3, [ap, s6])), { today: TODAY, unitsOf, facts: FACTS });
  assert.equal(q2.plan[s6.booking_id].action, 'split');
  assert.equal(q2.plan[s6.booking_id].segments.length, 2);
  assert.equal(q2.plan[ap.booking_id].action, 'keep');
  // the same stay with AP Suite free: it stays put with a too-small warning rather than splitting the group's stay
  const q3 = R.project(base(n1.concat(n3, [s6])), { today: TODAY, unitsOf, facts: FACTS });
  assert.equal(q3.plan[s6.booking_id].warning, 'too_big');
});

test('gap nights and free units to sell', () => {
  k = 0;
  const p = R.project(base([bk('ap-suite', '2027-01-01', '2027-01-03', 2), bk('ap-suite', '2027-01-04', '2027-01-06', 2)]), { today: TODAY, unitsOf, facts: FACTS });
  assert.ok(p.gaps('2027-01-01', 6).some(g => g.key === 'ap-suite|' && g.date === '2027-01-03'));
  const f = p.freeOn('2027-01-02');
  assert.equal(f['ap-suite'].free, 0); assert.equal(f['rudrangan-suites'].total, 3); assert.equal(f['rudrangan-suites'].free, 3);
});

test('OTA price from the full fee model pays out the net target; the desk shortcut falls short', () => {
  const model = { commission_pct: 15, gst_on_commission_pct: 18, tds_pct: 0.1 };
  const r = R.otaPrice(M, model, 5000, '2027-01-10', 0, 50);
  assert.ok(r.earn.keep >= 5000 && r.earn.keep < 5050, 'keeps the target, rounded up by at most one step');
  const s = R.simplePrice(M, model, 5000, '2027-01-10', 100);
  assert.equal(s.price, 5900); assert.ok(5000 - s.keep >= 140, 'desk rule pays out ~₹150 less');
  // GST inside the price: 18% slab above ₹7,500 a night
  assert.equal(R.roomGstPct(7500), 5); assert.equal(R.roomGstPct(7501), 18);
  const g = R.otaPrice(M, Object.assign({ price_includes_gst: true }, model), 9000, '', 0, 50);
  assert.equal(g.model.room_gst_pct, 18); assert.ok(g.earn.keep >= 9000);
});

test('price setter: every place, floor at published price, OTA prices keep the same net, flags', () => {
  k = 0;
  const comps = [['Home A', 2, 3200], ['Home B', 2, 3600], ['Home C', 3, 4400], ['Home D', 3, 5200], ['Home E', 2, 4000], ['Home F', 3, 6100]];
  const competitors = comps.map(([name, bedrooms], i) => ({ competitor_id: 'C' + i, name, type: 'homestay', bedrooms, sleeps: bedrooms * 2, distance_km: 1, review_themes: 'rating 4.8 from 40 reviews', amenities: 'kitchen, parking', source_url: 'https://www.airbnb.co.in/rooms/' + i }));
  const market_rates = []; comps.forEach(([name, bedrooms, price]) => { for (let i = 0; i < 10; i++) market_rates.push({ competitor: name, observed_at: addD(TODAY, -1), stay_date: addD(TODAY, i), nights: 1, bedrooms, price_per_night: price, availability: 'available', source_url: 'https://www.airbnb.co.in/rooms/x' }); });
  const data = base([bk('ap-suite', addD(TODAY, 2), addD(TODAY, 4), 2)], { competitors, market_rates, channels: [{ channel: 'Booking.com', commission_pct: 18 }],
    channel_manager: { settings: { booking: { commission: 0.15, markup: 0 }, airbnb: { commission: 0.15, markup: 0 }, mmt: { commission: 0.18, markup: 0 } }, earn: {} } });
  const r = R.priceSetter(data, { desk: D, metrics: M, facts: FACTS, unitsOf, today: TODAY, days: 7 });
  const keys = [...new Set(r.rows.map(x => x.key))];
  assert.equal(keys.length, 7, '3 Rudrangan suites + 4 villas');
  assert.equal(r.rows.length, 49);
  const fb = R.factsFor(FACTS, props);
  r.rows.forEach(x => {
    const floor = x.suite ? x.suite.from : fb[x.pid].from;
    assert.ok(x.net >= floor, x.label + ' ' + x.date + ' at or above its published price');
    Object.keys(x.ota).forEach(ch => { const o = x.ota[ch]; assert.ok(o.keep >= x.net - 1 && o.keep < x.net + 80, ch + ' pays out the net'); });
    assert.ok(x.direct >= x.net);
  });
  const sup = r.rows.find(x => x.unit === 'supreme');
  assert.equal(sup.guests[0].g, 8); assert.equal(sup.guests[sup.guests.length - 1].g, 18);
  sup.guests.reduce((p, g) => { assert.ok(g.price >= p); return g.price; }, 0);
  assert.ok(r.rows.some(x => x.key === 'ap-suite|' && x.booked), 'booked nights are marked');
  assert.ok(r.flags.some(f => /15\.5%/.test(f.text)), 'Airbnb fee flagged');
  assert.ok(r.flags.some(f => /Channels list/.test(f.text)), 'two commission sources disagree');
  const m = R.priceSetter(data, { desk: D, metrics: M, facts: FACTS, unitsOf, today: TODAY, days: 7, floor: 'market' });
  assert.ok(m.rows.length === 49);
});

test('channel earnings for upcoming stays: commission, GST on it, TDS, payout, collected', () => {
  k = 0;
  const b1 = bk('ap-suite', addD(TODAY, 2), addD(TODAY, 4), 2, { channel: 'Booking.com', gross_amount: 10000 });
  const b2 = bk('divinestay', addD(TODAY, 3), addD(TODAY, 4), 6, { channel: 'Direct (WhatsApp / phone / website)', gross_amount: 6000 });
  const data = base([b1, b2], { payments: [{ booking_id: b2.booking_id, amount: 2000, type: 'payment' }], channel_manager: { settings: { booking: { commission: 0.15 } }, earn: {} } });
  const e = R.channelEarnings(data, { metrics: M, today: TODAY });
  const bc = e.channels.find(c => c.channel === 'Booking.com');
  assert.equal(bc.commission, 1500); assert.equal(bc.gst_on_commission, 270); assert.equal(bc.withheld, 10); assert.equal(bc.keep, 8220);
  const dir = e.channels.find(c => c.channel === 'Direct');
  assert.equal(dir.keep, 6000); assert.equal(dir.collected, 2000);
  assert.equal(e.total.gross, 16000);
});

test('founder/business-facts.json matches content/business-facts.json (content/ is not deployed, so Founder OS reads the copy)', () => {
  const copy = JSON.parse(readFileSync(new URL('../../founder/business-facts.json', import.meta.url), 'utf8'));
  const keep = ['name', 'bedrooms', 'sleeps', 'from_price_inr_per_night', 'max_price_inr_per_night', 'units'];
  const want = FACTS.villas.map(v => Object.fromEntries(keep.filter(k => k in v).map(k => [k, v[k]])));
  assert.deepEqual(copy.villas, want, 'copy the villas from content/business-facts.json into founder/business-facts.json');
});
