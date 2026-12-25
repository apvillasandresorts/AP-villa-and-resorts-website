// Demand and price forecast upgrades (Dec 2026): booking pace, event calendar and recent market level, checked on FICTIONAL worlds only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const M = require('../../founder/metrics.js'); globalThis.FoMetrics = M;
const I = require('../../founder/insights.js'); globalThis.FoInsights = I;
const D = require('../../founder/desk.js');
const addD = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const wdOf = d => new Date(d + 'T00:00:00Z').getUTCDay();
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Five fictional villas; demand = weekday × weekly swings × Ujjain events; busy nights book earlier. */
function stays(seed) {
  const r = rng(seed), props = [1, 2, 3, 4, 5].map(i => ({ property_id: 'v' + i, name: 'Villa ' + i, units: 1, active: 'yes' })), ev = {}, busy = {}, bookings = [];
  [['2026-08-01', '2026-08-28'], ['2026-10-11', '2026-10-19'], ['2026-11-06', '2026-11-10'], ['2026-11-23', '2026-11-24'], ['2026-12-25', '2026-12-27']].forEach(([a, b]) => { for (let d = a; d <= b; d = addD(d, 1)) ev[d] = 1; });
  let ar = 0, k = 0;
  for (let d = '2026-01-01'; d <= '2027-02-28'; d = addD(d, 1), k++) {
    if (k % 7 === 0) ar = 0.6 * ar + (r() - 0.5) * 0.5;
    const we = wdOf(d) === 5 || wdOf(d) === 6, p = Math.min(0.95, (0.28 + (we ? 0.3 : 0)) * (1 + ar) * (ev[d] ? 2 : 1));
    props.forEach(pr => {
      if (busy[pr.property_id + d] || r() > p) return;
      const n = r() < 0.4 ? 2 : 1, lead = Math.min(90, Math.floor(-Math.log(1 - r()) * (ev[d] ? 24 : we ? 12 : 7)));
      for (let i = 0; i < n; i++) busy[pr.property_id + addD(d, i)] = 1;
      bookings.push({ booking_id: 'F' + bookings.length, property_id: pr.property_id, channel: 'Direct · WhatsApp', checkin: d, checkout: addD(d, n), nights: n, gross_amount: 5000 * n, discount: '', taxes: '', commission: '', status: 'confirmed', created_at: addD(d, -lead) + 'T10:00:00+05:30', created_basis: 'entered' });
    });
  }
  return { properties: props, channels: [{ channel: 'Direct · WhatsApp', kind: 'direct' }], bookings, payments: [], blocks: [], expenses: [], budgets: [], exceptions: [], events: [] };
}
const asOf = (W, today) => Object.assign({}, W, { today, bookings: W.bookings.filter(b => b.created_at.slice(0, 10) < today) });

test('demand: booking pace and event calendar are backtested next to the old methods and cut the real future error', () => {
  let before = 0, after = 0, actual = 0;
  for (const seed of [3, 11]) {
    const W = stays(seed), full = Object.assign({}, W, { today: '2027-03-01' });
    for (const today of ['2026-10-25', '2026-12-15']) {
      const X = asOf(W, today), act = I.daily(full, today, addD(today, 13), 'occupied');
      const old = I.forecast(X, 'occupied', 14, null, { dated: false }), neu = I.forecast(X, 'occupied', 14);
      assert.ok(neu.sufficient && old.sufficient);
      assert.ok(neu.accuracy.some(a => a.method === 'pickup') && neu.accuracy.some(a => a.method === 'calendar') && neu.accuracy.some(a => a.method === 'ensemble'));
      assert.ok(old.accuracy.every(a => !(a.method in I.DATED)));
      assert.ok(neu.accuracy[0].wape <= old.accuracy[0].wape + 1e-9, 'the new pick is at least as good in the backtest');
      neu.points.forEach((p, i) => { assert.ok(p.forecast >= p.on_books); after += Math.abs(p.forecast - act[i].value); before += Math.abs(old.points[i].forecast - act[i].value); actual += act[i].value; });
    }
  }
  assert.ok(after < before * 0.95, 'out-of-sample error falls: ' + (before / actual).toFixed(3) + ' → ' + (after / actual).toFixed(3));
});

test('demand: pickup curve learns how many nights usually come in after each lead time, and needs no future bookings', () => {
  const W = stays(7), X = asOf(W, '2026-11-01'), nb = I.nightBook(X, 'occupied');
  const c = I.pickupCurve(nb, '2026-11-01', 14);
  assert.equal(c.length, 14);
  assert.ok(c[13].all >= c[0].all - 1e-9, 'more is still to come two weeks out than today');
  Object.keys(nb).forEach(d => nb[d].forEach(x => assert.ok(x.made < '2026-11-01')));
});

test('demand: with no booking dates (all entered on arrival) the forecast still works and never errors', () => {
  const W = stays(5); W.bookings.forEach(b => { b.created_at = b.checkin + 'T09:00:00+05:30'; });
  const f = I.forecast(asOf(W, '2026-12-01'), 'revenue', 30);
  assert.ok(f.sufficient && f.points.length === 30 && isFinite(f.total));
});

const BASES = [3200, 3500, 3700, 3900, 4100, 4300, 4500, 4800, 5100, 5500];
/** Fictional comp set; prices = weekday × slow season wave and local swings (no calendar feed lists them) × 5% noise. */
function market(seed, flat) {
  const r = rng(seed), g = () => { let u = 0; for (let i = 0; i < 6; i++) u += r(); return (u - 3) / Math.sqrt(0.5); }, WD = [1.05, 1, 0.94, 0.95, 0.98, 1.15, 1.25], lvl = {}, truth = {}, market_rates = [];
  let ar = 0, k = 0; for (let d = '2026-08-20'; d <= '2026-12-31'; d = addD(d, 1), k++) { ar = 0.93 * ar + 0.025 * g(); lvl[d] = flat ? 1 : 1 + 0.12 * Math.sin(k / 30) + ar; }
  const F = d => WD[wdOf(d)] * lvl[d];
  const competitors = BASES.map((b, i) => ({ competitor_id: 'S' + i, name: 'Sample Home ' + 'ABCDEFGHIJ'[i], type: 'homestay', bedrooms: 2, sleeps: 4, distance_km: 0.5 + (i % 4) * 0.4, review_themes: 'rating 4.8 from 60 reviews', amenities: 'kitchen, parking', source_url: 'https://www.airbnb.co.in/rooms/sample' + i }));
  for (let d = '2026-08-20'; d <= '2026-12-31'; d = addD(d, 1)) { const s = BASES.map(b => b * F(d)).sort((a, b) => a - b); truth[d] = (s[4] + s[5]) / 2; }
  for (let at = '2026-08-20'; at <= '2026-12-31'; at = addD(at, 2)) for (let j = 0; j < 21; j++) { const night = addD(at, j); if (night > '2026-12-31') break; competitors.forEach((c, i) => market_rates.push({ competitor: c.name, observed_at: at, stay_date: night, nights: 1, bedrooms: 2, price_per_night: Math.round(BASES[i] * F(night) * (1 + 0.05 * g())), availability: '', source_url: c.source_url, platform: 'Airbnb' })); }
  return { competitors, market_rates, truth };
}
const snap = (W, today, desk) => ({ today, serverTime: today + 'T09:00:00+05:30', properties: [{ property_id: 'ap-suite', name: 'AP Suite', bedrooms: 2, sleeps: 4, from_rate: 4200, units: 1, active: 'yes' }], channels: [], bookings: [], payments: [], blocks: [], events: [], comp_set: [], recommendations: [], price_decisions: [], settings: { desk: JSON.stringify(desk || {}) }, competitors: W.competitors, market_rates: W.market_rates.filter(m => m.observed_at <= today), signals: [] });
function priceError(W, desk) { let e = 0, n = 0; ['2026-10-01', '2026-10-30', '2026-11-25'].forEach(today => { const X = snap(W, today, desk); [3, 10, 20].forEach(L => { const d = addD(today, L), f = D.forecast(X, 'ap-suite', d); e += Math.abs(f.median / W.truth[d] - 1); n++; }); }); return e / n; }

test('price: recent market level follows season swings the calendar does not list', () => {
  const W = market(7), old = priceError(W, { model: { local: false } }), neu = priceError(W, {});
  assert.ok(neu < old * 0.8, 'forward price error ' + (old * 100).toFixed(1) + '% → ' + (neu * 100).toFixed(1) + '%');
  const f = D.forecast(snap(W, '2026-11-01'), 'ap-suite', '2026-11-08');
  assert.ok(f.local_nights >= 2 && f.local >= 0.75 && f.local <= 1.35);
});

test('price: in a flat market the recent-level step changes almost nothing', () => {
  const W = market(11, true), old = priceError(W, { model: { local: false } }), neu = priceError(W, {});
  assert.ok(Math.abs(neu - old) < 0.01, old + ' vs ' + neu);
});
