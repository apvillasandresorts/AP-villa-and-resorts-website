// Live Pricing Desk back end (docs/founder-os/FoSignals.gs + founder/desk.js as FoDesk.gs), end to end on the Apps Script mock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv } from './gas-mock.mjs';

async function ready() { const env = makeEnv(); env.fo.foSetup(); return { env, token: await env.login() }; }
const NOW = '2026-10-16T06:30:00.000Z';
const addD = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

test('signals import: validated (known id, index range, https/own_ledger source), idempotent, own-data ids refused', async () => {
  const { env, token } = await ready();
  const { key } = env.api({ action: 'f.automation.create', token });
  const r = env.api({ action: 'f.m.signals.import', key, signals: [
    { signal_id: 'holiday', for_date: '2026-11-08', index: 1.15, source_url: 'https://calendar.google.com/x', fetched_at: NOW, notes: 'Diwali' },
    { signal_id: 'weather', for_date: '2026-10-20', index: 0.9, source_url: 'https://api.met.no/x', fetched_at: NOW },
    { signal_id: 'pace', index: 1.2, source_url: 'own_ledger' }, { signal_id: 'search', index: 5, source_url: 'https://x' }, { signal_id: 'nope', index: 1, source_url: 'https://x' },
    { signal_id: 'temple', for_date: '2026-11-01', index: 1.1, source_url: 'http://insecure' } ] }).result;
  assert.equal(r.added, 2); assert.equal(r.rejected, 4);
  assert.equal(env.api({ action: 'f.m.signals.import', key, signals: [{ signal_id: 'holiday', for_date: '2026-11-08', index: 1.15, source_url: 'https://calendar.google.com/x', fetched_at: NOW }] }).result.skipped, 1, 'same signal twice is skipped');
  assert.match(env.api({ action: 'f.data', key }).error, /not allowed/, 'automation key still cannot read our data');
  assert.equal(env.api({ action: 'f.data', token }).signals.length, 2);
});

test('rate check: owner-entered prices and sold-outs stored with source, group size and target property', async () => {
  const { env, token } = await ready();
  const r = env.api({ action: 'f.ratecheck.save', token, property: 'ap-suite', stay_date: '2026-10-24', entries: [
    { competitor: 'Mahadev Mansion 2 BHK', price: 2700, platform: 'Airbnb', url: 'https://www.airbnb.co.in/rooms/1138158546480238220' },
    { competitor: 'Kanha Kasturi 2BHK', sold_out: true, platform: 'Airbnb' }, { competitor: 'Hotel Shreegopal', price: 4800, platform: 'Booking.com', tax: 'no' }, { competitor: '', price: 100 } ] });
  assert.equal(r.ok, true); assert.equal(r.result.prices, 2); assert.equal(r.result.sold_out, 1);
  const rows = env.tab('MarketRates');
  assert.ok(rows.every(x => x.target_property === 'ap-suite' && Number(x.group_size) === 4));
  assert.equal(rows.find(x => /Kanha/.test(x.competitor)).availability, 'sold out');
  assert.equal(rows.find(x => /Shreegopal/.test(x.competitor)).source_url, 'owner_check:booking.com');
  env.setUserRole('viewer');
  assert.match(env.api({ action: 'f.ratecheck.save', token, property: 'ap-suite', stay_date: '2026-10-24', entries: [{ competitor: 'X', price: 3000 }] }).error, /role/);
});

test('hourly: comp set chosen and logged, 2 properties × 90 nights stored once, unchanged nights not re-stored, brief once a day', async () => {
  const { env, token } = await ready();
  const comps = ['Mahadev Mansion 2 BHK', 'Kanha Kasturi 2BHK', 'RamRaj Family Stay', 'Nivasa 3BHK Villa', 'AvantiVilla 3BHK', 'Hotel Shreegopal', 'Om Paradise Hotel', 'Hotel Malwa Residency'];
  env.api({ action: 'f.market.import', token, competitors: comps.map((n, i) => ({ name: n, type: /Hotel/.test(n) ? 'hotel' : 'villa', bedrooms: /Hotel/.test(n) ? '' : /3BHK/.test(n) ? 3 : 2, distance_km: 1, source_url: 'https://example.com/' + i })),
    rates: comps.flatMap((n, i) => [0, 1, 2, 3].map(k => ({ competitor: n, observed_at: '2026-10-15', stay_date: addD('2026-10-16', k), nights: 1, price_per_night: 3000 + i * 400, source_url: 'https://example.com/' + i }))) });
  env.fo.foHourly();
  const recs = env.tab('Recommendations');
  assert.equal(recs.length, 180, 'both properties × 90 nights');
  assert.ok(recs.every(r => Number(r.price) % 100 === 0 && JSON.parse(r.channels).direct > 0));
  assert.ok(env.tab('CompSet').some(r => r.in_set === 'yes' && r.property === 'ap-suite'));
  assert.ok(env.tab('CompChanges').length >= 2, 'initial comp sets logged');
  const briefs = () => env.mails.filter(m => /^Price to set today/.test(m.subject || '')).length;
  assert.equal(briefs(), 1);
  env.clock.advance(3600000); env.fo.foHourly();
  assert.equal(env.tab('Recommendations').length, 180, 'nothing re-stored when nothing changed');
  assert.equal(briefs(), 1, 'brief once a day');
  const token3 = await env.login();
  const d = env.api({ action: 'f.data', token: token3 });
  assert.ok(d.recommendations, JSON.stringify(d).slice(0, 200));
  assert.ok(d.recommendations.length >= 180); assert.ok(d.comp_set.length);
  const today = env.api({ action: 'f.pricing.today', token: token3 });
  assert.ok(today.cards, JSON.stringify(today).slice(0, 300));
  assert.equal(today.cards.length, 2); assert.ok(today.cards[0].tonight.channels.booking.price > 0);
  const dt = env.api({ action: 'f.pricing.date', token: token3, property: 'rudrangan-suites', date: '2026-10-20' });
  assert.ok(dt.quote.steps.length >= 1 && dt.quote.inputs.length >= 15);
  assert.equal(env.api({ action: 'f.signals.health', token: token3 }).health.length >= 16, true);
});

test('decisions: accept or override with a reason; manager allowed, viewer not', async () => {
  const { env, token } = await ready();
  assert.match(env.api({ action: 'f.pricing.decide', token, property: 'ap-suite', for_date: '2026-10-20', recommended: 4200, set_price: 3900, accepted: false }).error, /reason/);
  const ok = env.api({ action: 'f.pricing.decide', token, property: 'ap-suite', for_date: '2026-10-20', channel: 'booking', recommended: 4200, set_price: 3900, accepted: false, reason: 'match Mahadev Mansion' });
  assert.equal(ok.decision.accepted, 'no');
  env.api({ action: 'f.pricing.decide', token, property: 'ap-suite', for_date: '2026-10-21', recommended: 4200, set_price: 4200, accepted: true });
  assert.equal(env.tab('PriceDecisions').length, 2);
  env.setUserRole('viewer');
  assert.match(env.api({ action: 'f.pricing.decide', token, property: 'ap-suite', for_date: '2026-10-22', set_price: 4000, accepted: true }).error, /role/);
});

test('desk settings: founder only, bounded, used by the engine', async () => {
  const { env, token } = await ready();
  const s = env.api({ action: 'f.desk.settings', token, desk: { floor_pct: 0.75, ceiling_pct: 3, commission: { airbnb: 0.15, booking: 0.15, makemytrip: 0.18 }, direct_discount: 0.05, positioning: { 'ap-suite': 9 }, comp: { pinned: ['Mahadev Mansion 2 BHK'] }, alerts: { brief: false } } });
  assert.equal(s.desk.positioning['ap-suite'], 0.5, 'positioning capped at +50%');
  assert.equal(s.desk.comp.pinned[0], 'Mahadev Mansion 2 BHK');
  env.fo.foHourly();
  assert.equal(env.mails.filter(m => /^Price to set today/.test(m.subject || '')).length, 0, 'brief switched off');
  env.setUserRole('manager');
  assert.match(env.api({ action: 'f.desk.settings', token, desk: {} }).error, /role/);
});

test('e-check-in test rows (guest named TEST…) never enter the booking ledger', async () => {
  const env = makeEnv({ checkins: [{ 'Submitted at': '2026-10-15T10:00:00', Reference: 'ECI-T1', 'Booked through': 'Direct (WhatsApp / phone / website)', Villa: 'AP Suite', 'Check-in': '2026-12-30', 'Check-out': '2026-12-31', 'Main guest': 'TEST – please delete', Mobile: '9000000000' },
    { 'Submitted at': '2026-10-15T11:00:00', Reference: 'ECI-R1', 'Booked through': 'Airbnb', Villa: 'AP Suite', 'Check-in': '2026-11-02', 'Check-out': '2026-11-04', 'Main guest': 'Real Guest', Mobile: '9876500000' }] });
  env.fo.foSetup(); env.fo.foSyncCheckins_('test');
  const b = env.tab('Bookings');
  assert.ok(b.some(x => x.guest_name === 'Real Guest'));
  assert.ok(!b.some(x => /^TEST/.test(x.guest_name)), 'test submission skipped');
});

test('competitor bot: automation key gets comp-set listing links (public only) and can send sold-outs without a price', async () => {
  const { env, token } = await ready();
  const comps = ['Mahadev Mansion 2 BHK', 'Kanha Kasturi 2BHK', 'RamRaj Family Stay', 'Nivasa 3BHK Villa', 'Hotel Shreegopal'];
  env.api({ action: 'f.market.import', token, competitors: comps.map((n, i) => ({ name: n, type: /Hotel/.test(n) ? 'hotel' : 'villa', bedrooms: /Hotel/.test(n) ? '' : /3BHK/.test(n) ? 3 : 2, distance_km: 1,
    source_url: /Hotel/.test(n) ? 'https://www.booking.com/hotel/in/shreegopal.en-gb.html' : 'https://www.airbnb.co.in/rooms/10' + i })),
    rates: comps.map((n, i) => ({ competitor: n, observed_at: '2026-10-15', stay_date: '2026-10-18', nights: 1, price_per_night: 3000 + i * 300, source_url: 'https://example.com/' + i })) });
  const { key } = env.api({ action: 'f.automation.create', token });
  const r = env.api({ action: 'f.m.compset', key });
  assert.ok(r.listings.length >= 4, JSON.stringify(r).slice(0, 300));
  assert.ok(r.listings.every(l => /^https:\/\/(www\.)?(airbnb|booking)/.test(l.url) && l.adults > 0 && ['ap-suite', 'rudrangan-suites'].includes(l.property)));
  assert.ok(!JSON.stringify(r).match(/guest|phone|email|price/i), 'no own or guest data');
  const imp = env.api({ action: 'f.m.market.import', key, rates: [{ competitor: 'RamRaj Family Stay', observed_at: '2026-10-16', stay_date: '2026-10-20', nights: 1, availability: 'sold out', source_url: 'https://www.airbnb.co.in/rooms/102', platform: 'Airbnb' },
    { competitor: 'RamRaj Family Stay', observed_at: '2026-10-16', nights: 1, availability: 'sold out', source_url: 'https://www.airbnb.co.in/rooms/102' }] }).result;
  assert.equal(imp.rates, 1); assert.equal(imp.rejected, 1, 'a sold-out needs a stay date');
  assert.equal(env.tab('MarketRates').find(x => x.stay_date === '2026-10-20').availability, 'sold out');
});

test('news import: stored once, high-impact stories emailed once, automation key only', async () => {
  const { env, token } = await ready();
  const { key } = env.api({ action: 'f.automation.create', token });
  const n = (id, impact, title) => ({ news_id: id, title, url: 'https://example.in/' + id, source: 'example.in', published_at: '2026-10-24T10:00:00Z', fetched_at: '2026-10-25T10:00:00Z', category: 'temple', impact, direction: 'neutral', score: 80 });
  const r1 = env.api({ action: 'f.m.news.import', key, news: [n('N1', 'high', 'Mahakal aarti timings change from 27 October'), n('N2', 'low', 'Ujjain news'), { title: 'no id' }] }).result;
  assert.deepEqual([r1.added, r1.rejected, r1.alerted], [2, 1, 1]);
  assert.equal(env.mails.filter(m => /high-impact/.test(m.subject || '')).length, 1);
  const r2 = env.api({ action: 'f.m.news.import', key, news: [n('N1', 'high', 'Mahakal aarti timings change from 27 October')] }).result;
  assert.equal(r2.skipped, 1); assert.equal(env.mails.filter(m => /high-impact/.test(m.subject || '')).length, 1, 'no second email');
  assert.equal(env.api({ action: 'f.data', token: await env.login() }).news.length, 2);
});

test('bulk delete: founder only, emailed code, records moved to DeletedRecords with payments, never re-imported by the sync', async () => {
  const rows = [{ 'Submitted at': '2026-10-15T10:00:00', Reference: 'ECI-A1', 'Booked through': 'Direct (WhatsApp / phone / website)', Villa: 'AP Suite', 'Check-in': '2026-10-14', 'Check-out': '2026-10-15', 'Main guest': 'Sneha Rajput', Mobile: '9000000001', 'Total ₹': '10000000', 'Amount paid ₹': '500' },
    { 'Submitted at': '2026-10-15T11:00:00', Reference: 'ECI-A2', 'Booked through': 'Airbnb', Villa: 'AP Suite', 'Check-in': '2026-11-02', 'Check-out': '2026-11-04', 'Main guest': 'Real Guest', Mobile: '9876500000' }];
  const env = makeEnv({ checkins: rows }); env.fo.foSetup(); env.fo.foSyncCheckins_('test');
  const token = await env.login();
  const typo = env.tab('Bookings').find(b => b.guest_name === 'Sneha Rajput');
  assert.ok(typo && env.tab('Payments').some(p => p.booking_id === typo.booking_id));
  const req = env.api({ action: 'f.bookings.delete.request', token, booking_ids: [typo.booking_id], reason: 'typo amount' });
  assert.ok(req.challenge, JSON.stringify(req)); assert.equal(req.count, 1);
  const mail = env.mails.filter(m => /approve deleting/.test(m.subject || '')).pop(); assert.ok(mail && /Sneha Rajput/.test(mail.body));
  const code = mail.body.match(/Code to approve: (\d{6})/)[1];
  assert.match(env.api({ action: 'f.bookings.delete.confirm', token, challenge: req.challenge, otp: '000000' }).error, /not right/);
  const ok = env.api({ action: 'f.bookings.delete.confirm', token, challenge: req.challenge, otp: code });
  assert.deepEqual(ok.result, { deleted: 1, payments: 1 });
  assert.ok(!env.tab('Bookings').some(b => b.booking_id === typo.booking_id)); assert.ok(!env.tab('Payments').some(p => p.booking_id === typo.booking_id));
  const del = env.tab('DeletedRecords'); assert.equal(del.length, 1); assert.equal(del[0].reason, 'typo amount'); assert.ok(JSON.parse(del[0].data_json).payments.length === 1);
  env.fo.foSyncCheckins_('test');
  assert.ok(!env.tab('Bookings').some(b => b.guest_name === 'Sneha Rajput'), 'not re-imported');
  assert.ok(env.tab('Bookings').some(b => b.guest_name === 'Real Guest'));
  assert.match(env.api({ action: 'f.bookings.delete.confirm', token, challenge: req.challenge, otp: code }).error, /expired/, 'code works once');
  env.setUserRole('manager');
  assert.match(env.api({ action: 'f.bookings.delete.request', token, booking_ids: ['x'] }).error, /role/);
});

test('comp-set re-rank twice: each villa keeps exactly its own set (no stale row numbers)', async () => {
  const { env, token } = await ready();
  const comps = ['Mahadev Mansion 2 BHK', 'Kanha Kasturi 2BHK', 'RamRaj Family Stay', 'Nivasa 3BHK Villa', 'AvantiVilla 3BHK', 'Hotel Shreegopal', 'Om Paradise Hotel', 'Hotel Malwa Residency'];
  env.api({ action: 'f.market.import', token, competitors: comps.map((n, i) => ({ name: n, type: /Hotel/.test(n) ? 'hotel' : 'villa', bedrooms: /Hotel/.test(n) ? '' : /3BHK/.test(n) ? 3 : 2, distance_km: 1, source_url: 'https://example.com/' + i })),
    rates: comps.flatMap((n, i) => [0, 1, 2, 3].map(k => ({ competitor: n, observed_at: '2026-10-15', stay_date: addD('2026-10-16', k), nights: 1, price_per_night: 3000 + i * 400, source_url: 'https://example.com/' + i }))) });
  env.fo.foCompRerank_('2026-10-16');
  const count = () => { const c = {}; env.tab('CompSet').forEach(r => { c[r.property] = (c[r.property] || 0) + 1; }); return c; };
  const first = count();
  assert.ok(Object.keys(first).length >= 2, JSON.stringify(first));
  env.fo.foCompRerank_('2026-10-17'); env.fo.foCompRerank_('2026-10-18');
  assert.deepEqual(count(), first, 'the same number of rows per villa after repeated re-ranks');
});
