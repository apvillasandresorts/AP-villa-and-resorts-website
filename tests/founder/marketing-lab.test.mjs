// Marketing lab (Dec 2026): Monte Carlo of the monthly ad mix. FICTIONAL ledgers only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const M = require('../../founder/metrics.js'); globalThis.FoMetrics = M;
const I = require('../../founder/insights.js'); globalThis.FoInsights = I;
const L = require('../../founder/marketing-lab.js');
const months = ['2027-01', '2027-02', '2027-03'];

test('lab: same seed, same answer; more budget buys more bookings at a higher cost each', () => {
  const a = L.simulate({ mix: { google: 3000, meta: 0 }, months }), b = L.simulate({ mix: { google: 3000, meta: 0 }, months });
  assert.deepEqual(a, b);
  const big = L.simulate({ mix: { google: 9000, meta: 0 }, months });
  assert.ok(big.bookings > a.bookings); assert.ok(big.cost_per_booking > a.cost_per_booking, 'diminishing returns');
  assert.ok(a.net_p10 <= a.net_p50 && a.net_p50 <= a.net_p90); assert.ok(a.p_profit >= 0 && a.p_profit <= 1);
});
test('lab: Justdial costs its fee plus GST and pays per booking less well than search under the plan ranges', () => {
  const j = L.simulate({ mix: { google: 0, meta: 0, justdial: true }, months });
  assert.ok(Math.abs(j.spend - 3540) < 1e-6);
  const g = L.simulate({ mix: { google: 3540, meta: 0 }, months });
  assert.ok(g.cost_per_booking < j.cost_per_booking);
});
test('lab: busy market months bring more bookings than quiet ones', () => {
  const idx = { '01': 1.2, '02': 0.8 };
  const jan = L.simulate({ mix: { google: 4000 }, months: ['2027-01'], index: idx }), feb = L.simulate({ mix: { google: 4000 }, months: ['2027-02'], index: idx });
  assert.ok(jan.bookings > feb.bookings);
});
test('lab: calibration uses your direct booking values and Google Ads figures only when there is enough, and says so', () => {
  const ch = [{ channel: 'Direct · WhatsApp', kind: 'direct' }];
  const bookings = Array.from({ length: 10 }, (_, i) => ({ booking_id: 'b' + i, channel: 'Direct · WhatsApp', property_id: 'v1', checkin: '2026-11-' + String(10 + i).padStart(2, '0'), checkout: '2026-11-' + String(11 + i).padStart(2, '0'), nights: 1, gross_amount: 8000 + i * 200, status: 'confirmed', created_at: '2026-11-01T10:00:00+05:30' }));
  bookings.push({ booking_id: 'grp', channel: 'Direct · WhatsApp', property_id: 'v1', checkin: '2026-11-25', checkout: '2026-11-29', nights: 4, gross_amount: 400000, status: 'confirmed', created_at: '2026-11-01T10:00:00+05:30' });
  const D = { channels: ch, bookings };
  const c0 = L.calibrate({ channels: ch, bookings: [] }, [], '2026-12-26');
  assert.equal(c0.measured.length, 0); assert.equal(c0.params.value_p10, L.DEFAULTS.value_p10);
  const ads = Array.from({ length: 20 }, (_, i) => ({ platform: 'google_ads', date: '2026-12-' + String(1 + i).padStart(2, '0'), spend: 300, clicks: 15, conversions: 1 }));
  const c = L.calibrate(D, ads, '2026-12-26');
  assert.ok(c.params.value_p90 < 20000, 'the group outlier is left out'); assert.match(c.measured[0], /group booking left out/);
  assert.ok(c.measured.some(x => /cost per click: ₹20/.test(x)), 'CPC = 6000 / 300');
  assert.ok(Math.abs(c.params.google.enquiry[1] - 20 / 300) < 1e-9);
});
test('lab: Justdial tracker counts leads and bookings since the start date and gives a verdict after 90 days', () => {
  const data = { bookings: [{ booking_id: 'j1', status: 'confirmed', acquisition_source: 'Justdial', created_at: '2027-01-20T10:00:00+05:30' }, { booking_id: 'j2', status: 'confirmed', acquisition_source: 'Justdial', created_at: '2027-02-20T10:00:00+05:30' }] };
  const leads = [{ source: 'Justdial', created_at: '2027-01-10' }, { source: 'Google', created_at: '2027-01-11' }];
  const early = L.justdialTrack(data, leads, '2027-01-01', '2027-02-01', 3000, 9000, 0.8);
  assert.equal(early.leads, 1); assert.match(early.verdict, /running/);
  const late = L.justdialTrack(data, leads, '2027-01-01', '2027-04-05', 3000, 9000, 0.8);
  assert.equal(late.bookings, 2); assert.match(late.verdict, /keep|stop/);
  assert.ok(Math.abs(late.breakeven_per_month - 3540 / 7200) < 1e-9);
});
