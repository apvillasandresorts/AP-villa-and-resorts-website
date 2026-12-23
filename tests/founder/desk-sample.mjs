// FICTIONAL SAMPLE market for the pricing backtest (no real competitor, guest or booking data). Seeded, so every run is identical.
// World: 10 two-bedroom homes + 3 hotels near the temple; each night's true demand F = weekday profile × crowd effect, where the crowd
// effect follows the arrivals model (a stated assumption of this world, so the arrivals part of the backtest is not independent proof).
// Bots scan every 2 days for the next 21 nights with 5% noise, 4% outliers (typos / wrong units) and demand-driven sell-outs.
// "Achieved" = the net price a well-priced 2-bedroom villa got that night: 92% of the true comp median, net of 15% commission, ±3%.
import * as arrivals from '../../scripts/signals/arrivals.mjs';
import * as calendar from '../../scripts/signals/calendar.mjs';

export const addD = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const wdOf = d => new Date(d + 'T00:00:00Z').getUTCDay();
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const WD_TRUE = [1.06, 1.1, 0.93, 0.94, 0.97, 1.14, 1.26];   // Sun..Sat
const COMPS = [['Sample Home A', 3200], ['Sample Home B', 3500], ['Sample Home C', 3700], ['Sample Home D', 3900], ['Sample Home E', 4100], ['Sample Home F', 4300], ['Sample Home G', 4500], ['Sample Home H', 4800], ['Sample Home I', 5100], ['Sample Home J', 5500]];
const HOTELS = [['Sample Hotel X', 3800], ['Sample Hotel Y', 4600], ['Sample Hotel Z', 5200]];

export function world(opts = {}) {
  const from = opts.from || '2026-08-20', to = opts.to || '2026-12-15', r = rng(opts.seed || 7), crowd = opts.crowd == null ? 0.3 : opts.crowd;
  const n = Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1;
  const A = {}; arrivals.estimate(from, n).forEach(e => { A[e.date] = e.index_dow; });
  const F = d => WD_TRUE[wdOf(d)] * (1 + crowd * ((A[d] || 1) - 1));
  const gauss = () => { let u = 0; for (let i = 0; i < 6; i++) u += r(); return (u - 3) / Math.sqrt(0.5); };
  const competitors = COMPS.map(([name], i) => ({ competitor_id: 'S' + i, name, type: 'homestay', bedrooms: 2, sleeps: 4, distance_km: 0.5 + (i % 4) * 0.4, review_themes: 'rating 4.8 from 60 reviews', amenities: 'kitchen, parking', source_url: 'https://www.airbnb.co.in/rooms/sample' + i }))
    .concat(HOTELS.map(([name], i) => ({ competitor_id: 'H' + i, name, type: 'hotel', distance_km: 0.8, review_themes: 'Booking.com score 8.2 from 90 reviews', source_url: 'https://www.booking.com/hotel/in/sample' + i + '.html' })));
  const market_rates = [], achieved = {};
  for (let d = from; d <= to; d = addD(d, 1)) {
    const true_ = COMPS.map(([, p]) => p * F(d)).sort((a, b) => a - b), med = (true_[4] + true_[5]) / 2;
    achieved[d] = Math.round(med * 0.92 * 0.85 * (1 + 0.03 * gauss()));
  }
  for (let at = from; at <= to; at = addD(at, 2)) {
    for (let k = 0; k < 21; k++) {
      const night = addD(at, k); if (night > to) break;
      const f = F(night), pSold = Math.max(0, Math.min(0.85, 0.12 + 0.9 * (f - 1)));
      COMPS.concat(HOTELS).forEach(([name, base], i) => {
        const sold = r() < pSold * (k <= 3 ? 1 : 0.6);
        let p = base * f * (1 + 0.05 * gauss());
        const u = r(); if (u < 0.02) p *= 2.8; else if (u < 0.04) p *= 0.33;   // bot typos, wrong unit (whole stay as one night), room-only listings
        market_rates.push({ competitor: name, observed_at: at, stay_date: night, nights: 1, bedrooms: i < COMPS.length ? 2 : 2, price_per_night: sold ? '' : Math.round(p), availability: sold ? 'sold out' : '', source_url: competitors.find(c => c.name === name).source_url, platform: i < COMPS.length ? 'Airbnb' : 'Booking.com' });
      });
    }
  }
  return { from, to, competitors, market_rates, achieved, crowd };
}

const props = [['rudrangan-suites', 'Rudrangan Suites', 3, 6, 5200], ['ap-suite', 'AP Suite', 2, 4, 4200]].map(([property_id, name, bedrooms, sleeps, from_rate]) => ({ property_id, name, bedrooms, sleeps, from_rate, units: 1, active: 'yes' }));
/** What the desk could see on `asOf`: scans up to that day, calendar + arrivals signals fetched that morning. */
export function snapshot(W, asOf, desk = {}, withArrivals = true) {
  const fetched = asOf + 'T00:30:00.000Z', end = n => addD(asOf, n - 1);
  if (!W.cal) { W.cal = calendar.normalise(W.from, 260, 'x'); W.arr = arrivals.normalise(W.from, 230, 'x', null, []); }   // computed once, sliced per day
  const pick = (rows, n) => rows.filter(r => r.for_date >= asOf && r.for_date <= end(n)).map(r => Object.assign({}, r, { fetched_at: fetched }));
  const signals = pick(W.cal, 120).concat(withArrivals ? pick(W.arr, 90) : []);
  return { today: asOf, serverTime: asOf + 'T09:00:00+05:30', properties: props, channels: [], bookings: [], payments: [], blocks: [], events: [], comp_set: [], recommendations: [], price_decisions: [],
    settings: { desk: JSON.stringify(desk) }, competitors: W.competitors, market_rates: W.market_rates.filter(m => m.observed_at <= asOf), signals };
}
/** Recommended (net) vs achieved per night and lead time; MAPE, bias, band coverage. D = a FoDesk build. */
export function backtest(D, W, opts = {}) {
  const leads = opts.leads || [2, 10, 30], evalFrom = opts.evalFrom || '2026-10-01', evalTo = opts.evalTo || W.to, byAsOf = {};
  for (let d = evalFrom; d <= evalTo; d = addD(d, 1)) leads.forEach(L => { const a = addD(d, -L); (byAsOf[a] = byAsOf[a] || []).push([d, L]); });
  const rows = [];
  Object.keys(byAsOf).sort().forEach(asOf => {
    const X = snapshot(W, asOf, opts.desk || {}, opts.arrivals !== false), cx = D.ctxFor(X, 'ap-suite');
    byAsOf[asOf].forEach(([d, L]) => { const q = D.quote(X, cx, d, { noPrev: true }), a = W.achieved[d]; rows.push({ date: d, lead: L, rec: q.price, low: q.low, high: q.high, achieved: a, err: q.price / a - 1, conf: q.confidence }); });
  });
  const med = a => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const sum = rs => ({ n: rs.length, mape: Math.round(rs.reduce((s, r) => s + Math.abs(r.err), 0) / rs.length * 1000) / 10, bias: Math.round(med(rs.map(r => r.err)) * 1000) / 10,
    coverage: Math.round(rs.filter(r => r.achieved >= r.low && r.achieved <= r.high).length / rs.length * 100), width: Math.round(med(rs.map(r => (r.high - r.low) / r.rec)) * 1000) / 10 });
  const out = { all: sum(rows) }; leads.forEach(L => { out['lead ' + L] = sum(rows.filter(r => r.lead === L)); });
  return { summary: out, rows };
}
