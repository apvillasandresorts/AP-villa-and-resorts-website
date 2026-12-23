// Live Pricing Desk model refinements (Dec 2026): scan outliers trimmed, weekday levels learned, arrivals demand signal (bounded,
// residual to the calendar), calibrated low–high bands, and a backtest on the FICTIONAL SAMPLE market (tests/founder/desk-sample.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { world, backtest } from './desk-sample.mjs';
const require = createRequire(import.meta.url);
const D = require('../../founder/desk.js');

const addD = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const TODAY = '2026-11-02';   // a Monday
const props = [['rudrangan-suites', 'Rudrangan Suites', 3, 6, 5200], ['ap-suite', 'AP Suite', 2, 4, 4200]].map(([property_id, name, bedrooms, sleeps, from_rate]) => ({ property_id, name, bedrooms, sleeps, from_rate, units: 1, active: 'yes' }));
const homes = [['Home A', 3200], ['Home B', 3500], ['Home C', 3800], ['Home D', 4100], ['Home E', 4400], ['Home F', 4700], ['Home G', 5000], ['Home H', 5300]];
/** 8 two-bedroom homes scanned yesterday for the next 30 nights; price(name, base, night) may change any price. */
function data(price = (n, b) => b, desk = {}, extra = {}) {
  const competitors = homes.map(([name], i) => ({ competitor_id: 'C' + i, name, type: 'homestay', bedrooms: 2, sleeps: 4, distance_km: 0.6, review_themes: 'rating 4.8 from 50 reviews', amenities: 'kitchen', source_url: 'https://www.airbnb.co.in/rooms/t' + i }));
  const market_rates = [];
  homes.forEach(([name, base], i) => { for (let k = 0; k < 30; k++) { const night = addD(TODAY, k), p = price(name, base, night); market_rates.push({ competitor: name, observed_at: addD(TODAY, -1), stay_date: night, nights: 1, price_per_night: p, availability: '', source_url: 'https://www.airbnb.co.in/rooms/t' + i, platform: 'Airbnb' }); } });
  return Object.assign({ today: TODAY, serverTime: TODAY + 'T09:00:00+05:30', properties: props, channels: [], bookings: [], payments: [], blocks: [], events: [], comp_set: [], recommendations: [], price_decisions: [],
    settings: { desk: JSON.stringify(Object.assign({ mode: 'fill' }, desk)) }, competitors, market_rates, signals: [] }, extra);
}
const quote = (X, night, opts) => D.quote(X, D.ctxFor(X, 'ap-suite'), night, opts || { noPrev: true });

test('outliers: a typo price (3×) and a whole-stay total are not used; a festival night where everyone doubles is kept', () => {
  const night = addD(TODAY, 5), cfg = X => D.settings(X), now = X => Date.parse(X.serverTime);
  const typo = data((n, b, d) => d === night && n === 'Home B' ? b * 3 : d === night && n === 'Home C' ? b * 0.3 : b);
  const mk = D.marketAt(typo, 'ap-suite', night, cfg(typo), now(typo));
  assert.equal(mk.outliers, 2); assert.equal(mk.n, homes.length - 2);
  assert.ok(mk.rows.find(r => r.name === 'Home B').platforms[0].outlier === 10500, 'the dropped price is kept for display');
  const q = quote(typo, night); assert.ok(Math.max(...q.fill.ladder) < 6000, 'typo not in the ladder');
  const off = data((n, b, d) => d === night && n === 'Home B' ? b * 3 : b, { model: { trim: false } });
  assert.equal(D.marketAt(off, 'ap-suite', night, cfg(off), now(off)).outliers, 0, 'switchable');
  const fest = data((n, b, d) => d === night ? b * 2.3 : b), mf = D.marketAt(fest, 'ap-suite', night, cfg(fest), now(fest));
  assert.equal(mf.outliers, 0); assert.ok(mf.median > 9000, 'a real market-wide spike stays');
});

test('weekday levels: Saturdays priced above Fridays in the scans → the forecast for an unscanned Saturday is above its Friday', () => {
  const wd = d => new Date(d + 'T00:00:00Z').getUTCDay(), price = (n, b, d) => wd(d) === 6 ? b * 1.3 : wd(d) === 5 ? b * 1.1 : b;
  const X = data(price), fri = addD(TODAY, 46), sat = addD(TODAY, 47);   // 46 days out: never scanned
  assert.equal(wd(fri), 5);
  const f = D.forecast(X, 'ap-suite', fri), s = D.forecast(X, 'ap-suite', sat);
  assert.ok(s.median > f.median * 1.08, s.median + ' vs ' + f.median); assert.ok(s.weekday > 1 && f.weekday < 1);
  const off = data(price, { model: { weekday: false } });
  assert.equal(D.forecast(off, 'ap-suite', fri).median, D.forecast(off, 'ap-suite', sat).median, 'off: Fri and Sat share one weekend level');
});

test('arrivals: more expected visitors lift the price, fewer lower it, bounded at ±6%, and nothing extra when the calendar already lifted the night', () => {
  const at = TODAY + 'T00:30:00+05:30', night = addD(TODAY, 40);   // forecast ladder (unscanned), so the effect is visible
  const sig = (id, idx, d = night) => ({ signal_id: id, for_date: d, index: idx, source_url: 'https://example.com/' + id, fetched_at: at, status: 'live', raw_value: 'ESTIMATE test', notes: 'Modelled, not counted' });
  const p = (...s) => quote(data(undefined, {}, { signals: s }), night);
  const flat = p(sig('arrivals', 1)), up = p(sig('arrivals', 1.6)), down = p(sig('arrivals', 0.7)), huge = p(sig('arrivals', 2));
  assert.ok(up.price > flat.price && flat.price > down.price, [up.price, flat.price, down.price].join(' > '));
  assert.ok(up.fill.pressure.some(x => x.key === 'arrivals' && x.mult > 1 && x.mult <= 1.18 + 1e-9), 'bounded: 3 × 6% cap');
  assert.equal(huge.fill.pressure.find(x => x.key === 'arrivals').mult, up.fill.pressure.find(x => x.key === 'arrivals').mult, 'capped');
  const cal = p(sig('calendar', 1.3), sig('arrivals', 1.6));
  assert.ok(!cal.fill.pressure.some(x => x.key === 'arrivals'), 'the calendar already priced the crowd in');
  assert.equal(flat.inputs.find(x => x.id === 'arrivals').status, 'live');
  const classic = quote(data(undefined, { mode: 'classic' }, { signals: [sig('arrivals', 1.6)] }), night), st = classic.steps.find(x => x.key === 'arrivals');
  assert.ok(st && st.mult > 1 && st.mult <= 1.06 + 1e-9 && /ESTIMATE/.test(st.basis));
  const h = D.health(data()); assert.equal(h.find(x => x.id === 'arrivals').status, 'missing'); assert.ok(D.SIGNALS.some(s => s.id === 'arrivals' && s.kind === 'demand'));
});

test('bands: inside floor and ceiling, contain the price; fill mode reaches up to the market median; fixed bands still available', () => {
  const X = data(), q = quote(X, addD(TODAY, 4)), qf = quote(data(undefined, { model: { bands: 'fixed' } }), addD(TODAY, 4));
  assert.ok(q.low <= q.price && q.price <= q.high && q.low >= q.floor && q.high <= q.ceiling, [q.low, q.price, q.high].join(' '));
  assert.ok(q.high >= Math.floor(q.fill.median * 0.85 / 100) * 100, 'top of the band reaches the market median (net)');
  assert.ok(q.band && /ladder|forecast|confidence/.test(q.band.basis));
  assert.equal(qf.band.basis, 'by confidence'); assert.ok(qf.high - qf.low < q.high - q.low);
  const unseen = quote(X, addD(TODAY, 45)); assert.equal(unseen.band.basis, 'measured forecast error');
});

test('backtest on the SAMPLE market: recommended vs achieved; trimming outliers cuts the error; calibrated bands cover most nights', () => {
  const W = world(), opts = { evalFrom: '2026-11-20', evalTo: '2026-11-30', leads: [3, 30] };
  const on = backtest(D, W, opts).summary.all, off = backtest(D, W, Object.assign({ desk: { model: { trim: false } } }, opts)).summary.all;
  assert.equal(on.n, 22);
  assert.ok(on.mape < off.mape, 'trim on ' + on.mape + '% < off ' + off.mape + '%');
  assert.ok(on.mape < 12, 'MAPE ' + on.mape + '% (the engine before these changes: 15.5% on this window, band coverage 41%)');
  assert.ok(on.coverage >= 70, 'band covers ' + on.coverage + '% of achieved prices');
});
