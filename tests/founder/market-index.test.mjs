// Ujjain market demand index (Dec 2026): monthly demand counts (e.g. Justdial category counts) as a season shape for forecasts and prices.
// FICTIONAL figures only: the real counts live in the private Founder OS sheet, never in this public repo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const M = require('../../founder/metrics.js'); globalThis.FoMetrics = M;
const I = require('../../founder/insights.js'); globalThis.FoInsights = I;
const D = require('../../founder/desk.js');
const addD = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

// a fictional market: busy Jan and Jun, quiet Feb (index = value / 1000)
const SHAPE = [1200, 800, 1000, 900, 950, 1150, 1000, 1050, 950, 1000, 950, 1050];
function signals(extra) {
  const rows = SHAPE.map((v, i) => ({ date: (i === 11 ? '2025' : '2026') + '-' + String(i + 1).padStart(2, '0') + '-01', source: 'testdir', metric: 'monthly_count', keyword: 'stays', value: v, period: 'month', notes: '' }));
  return rows.concat(extra || []);
}

test('market index: months average to 1, partial months and thin series are left out', () => {
  const mi = I.marketIndex({ demand_signals: signals([{ date: '2026-12-01', source: 'testdir', metric: 'monthly_count', keyword: 'stays', value: 300, period: 'month', notes: 'partial month' }]) });
  assert.equal(mi.ok, true); assert.equal(mi.months, 12);
  const mean = SHAPE.reduce((a, b) => a + b, 0) / 12;
  assert.ok(Math.abs(mi.index['01'] - 1200 / mean) < 1e-9, 'January from its count');
  assert.ok(Math.abs(mi.index['12'] - 1050 / mean) < 1e-9, 'December from the full 2025 month, not the partial 2026 row');
  assert.match(mi.label, /testdir/);
  const thin = I.marketIndex({ demand_signals: signals().slice(0, 4) });
  assert.equal(thin.ok, false); assert.equal(thin.index['01'], 1, 'flat when there is not enough data');
  assert.equal(I.marketIndex({ demand_signals: [{ date: '2026-01-05', source: 'ga4', metric: 'sessions_28d', value: 500, period: '28d' }] }).ok, false, 'only period "month" counts');
});

function pricingData(extra) {
  return Object.assign({ today: '2026-10-16', properties: [{ property_id: 'v1', name: 'Villa 1', units: 1, active: 'yes', bedrooms: 3, sleeps: 8, from_rate: 5000 }],
    channels: [{ channel: 'Direct · WhatsApp', kind: 'direct' }], bookings: [], payments: [], blocks: [], events: [], market_rates: [], demand_signals: [], settings: {} }, extra || {});
}
test('pricing: without your own season the market index sets a labelled season factor (±15% at most)', () => {
  const none = I.pricing(pricingData(), 'v1', '2027-01-12', 1).rows[0];
  assert.ok(!none.factors.some(f => /season/.test(f.key)), 'no index, no season factor');
  const P = pricingData({ demand_signals: signals() });
  const jan = I.pricing(P, 'v1', '2027-01-12', 1).rows[0], feb = I.pricing(P, 'v1', '2027-02-09', 1).rows[0];   // Tuesdays, no events
  const fj = jan.factors.find(f => f.key === 'market_season'), fb = feb.factors.find(f => f.key === 'market_season');
  assert.ok(fj && fj.mult > 1 && fj.mult <= 1.15, 'busy month lifts'); assert.ok(fb && fb.mult < 1 && fb.mult >= 0.85, 'quiet month eases');
  assert.match(fj.basis, /market demand index/); assert.ok(jan.recommended > feb.recommended);
  assert.equal(jan.confidence, 'medium', 'an imported market index counts as one measured input');
});

/** Fictional ledger: 60 days of steady stays, so the backtested forecast is not possible yet for 90 days or 12 months. */
function shortLedger(withIndex) {
  const props = [1, 2, 3, 4].map(i => ({ property_id: 'v' + i, name: 'Villa ' + i, units: 1, active: 'yes' })), bookings = [];
  let k = 0;
  for (let d = '2026-10-01'; d < '2026-11-30'; d = addD(d, 1), k++) props.forEach((p, j) => { if ((k + j) % 3 === 0) bookings.push({ booking_id: 'B' + bookings.length, property_id: p.property_id, channel: 'Direct · WhatsApp', checkin: d, checkout: addD(d, 1), nights: 1, gross_amount: 5000, status: 'confirmed', created_at: addD(d, -3) + 'T10:00:00+05:30' }); });
  return { today: '2026-11-30', properties: props, channels: [{ channel: 'Direct · WhatsApp', kind: 'direct' }], bookings, payments: [], blocks: [], expenses: [], events: [], demand_signals: withIndex ? signals() : [] };
}
test('forecast: short history still says "not enough" unless a projection is asked for, which is labelled and shaped by the market', () => {
  const W = shortLedger(true);
  const plain = I.forecast(W, 'occupied', 90);
  assert.equal(plain.sufficient, false);
  const pr = I.forecast(W, 'occupied', 90, null, { projection: true });
  assert.equal(pr.sufficient, true); assert.equal(pr.projection, true); assert.equal(pr.method, 'market_projection');
  assert.match(pr.interval, /not tested/); assert.deepEqual(pr.accuracy, []);
  const jan = pr.monthly.find(m => m.month === '2027-01'), feb = pr.monthly.find(m => m.month === '2027-02');
  assert.ok(jan.forecast / 31 > feb.forecast / 28, 'January (busy market) above February (quiet market)');
  pr.points.forEach(p => { assert.ok(p.forecast <= 4 + 1e-9, 'never above the 4 villas available'); assert.ok(p.lower <= p.forecast && p.forecast <= p.upper); });
  const flat = I.forecast(shortLedger(false), 'occupied', 90, null, { projection: true });
  assert.equal(flat.sufficient, true); assert.match(flat.method_label, /no market index/);
  const year = I.forecast(W, 'revenue', 365, null, { projection: true });
  assert.equal(year.points.length, 365); assert.equal(year.monthly.length >= 12, true);
  assert.equal(I.forecast(W, 'cash', 90, null, { projection: true }).sufficient, false, 'cash is not projected');
});

test('forecast: the market method is backtested beside the others once there is enough history', () => {
  const props = [1, 2, 3].map(i => ({ property_id: 'v' + i, name: 'V' + i, units: 1, active: 'yes' })), bookings = [];
  let k = 0;
  for (let d = '2025-12-01'; d < '2026-11-28'; d = addD(d, 1), k++) props.forEach((p, j) => { if ((k * 7 + j * 3) % 5 < 2) bookings.push({ booking_id: 'X' + bookings.length, property_id: p.property_id, channel: 'Direct · WhatsApp', checkin: d, checkout: addD(d, 1), nights: 1, gross_amount: 4000, status: 'confirmed', created_at: addD(d, -2) + 'T10:00:00+05:30' }); });
  const W = { today: '2026-11-28', properties: props, channels: [{ channel: 'Direct · WhatsApp', kind: 'direct' }], bookings, payments: [], blocks: [], events: [], demand_signals: signals() };
  const r = I.forecast(W, 'occupied', 14);
  assert.equal(r.sufficient, true); assert.ok(r.accuracy.some(a => a.method === 'market'), 'market method in the backtest table');
  const r0 = I.forecast(Object.assign({}, W, { demand_signals: [] }), 'occupied', 14);
  assert.ok(!r0.accuracy.some(a => a.method === 'market'), 'no index, no market method');
});

test('desk: the market season export exists and the pricing desk keeps a market season step', () => {
  assert.equal(typeof D.forecast, 'function');
  const P = pricingData({ demand_signals: signals() }), r = I.pricing(P, 'v1', '2027-06-08', 1).rows[0];
  assert.ok(r.factors.some(f => f.key === 'market_season'));
});

test('pricing: realised rate leaves out a huge group night, and the projection caps one huge day', () => {
  const bookings = [];
  for (let i = 0; i < 20; i++) bookings.push({ booking_id: 'n' + i, property_id: 'v1', channel: 'Direct · WhatsApp', checkin: addD('2026-09-01', i * 2), checkout: addD('2026-09-01', i * 2 + 1), nights: 1, gross_amount: 6000, status: 'confirmed', created_at: '2026-08-20T10:00:00+05:30' });
  bookings.push({ booking_id: 'grp', property_id: 'v1', channel: 'Direct · WhatsApp', checkin: '2026-10-05', checkout: '2026-10-09', nights: 4, gross_amount: 400000, status: 'confirmed', created_at: '2026-09-20T10:00:00+05:30' });
  const r = I.pricing(pricingData({ bookings }), 'v1', '2026-12-01', 1).rows[0], f = r.factors.find(x => x.key === 'realised');
  assert.equal(f.value, 6000, 'typical nights only'); assert.match(f.basis, /4 unusually high nights left out/);
  const W = shortLedger(false); W.bookings.push({ booking_id: 'big', property_id: 'v1', channel: 'Direct · WhatsApp', checkin: '2026-11-20', checkout: '2026-11-21', nights: 1, gross_amount: 500000, status: 'confirmed', created_at: '2026-11-10T10:00:00+05:30' });
  const p = I.forecast(W, 'revenue', 90, null, { projection: true });
  assert.ok(p.capped_days >= 1); assert.match(p.note, /capped/);
  assert.ok(p.total < 2000000, 'one ₹5 lakh day does not set the level');
});
