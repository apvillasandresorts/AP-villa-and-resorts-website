// Rudrangan Suites unit allotment (Classic / Deluxe / Supreme): real Apps Script code against in-memory Google services.
// node --test tests/founder/
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv } from './gas-mock.mjs';

const CHECKINS = [
  { 'Submitted at': '2026-12-10T10:00:00', Reference: 'ECI-R1', 'Booked through': 'Direct (WhatsApp / phone / website)', Villa: 'Rudrangan Suites', 'Check-in': '2026-12-24', 'Check-out': '2026-12-26', Adults: 6, 'Main guest': 'Guest One', Mobile: '9000000001', 'Total ₹': 11000 },
  { 'Submitted at': '2026-12-11T10:00:00', Reference: 'ECI-R2', 'Booked through': 'Direct (WhatsApp / phone / website)', Villa: 'Rudrangan Suites', 'Check-in': '2026-12-25', 'Check-out': '2026-12-27', Adults: 10, 'Main guest': 'Guest Two', Mobile: '9000000002', 'Total ₹': 12000 },
];
function ready() { const env = makeEnv({ checkins: CHECKINS }); env.fo.foSetup(); return env; }
const rud = env => env.tab('Bookings').filter(b => b.property_id === 'rudrangan-suites').sort((a, b) => a.checkin < b.checkin ? -1 : 1);

test('e-check-in Rudrangan bookings arrive unallotted; the Bookings tab gains a unit column without moving old columns', () => {
  const env = ready();
  const [a, b] = rud(env);
  assert.ok(a && b, 'both e-check-ins imported');
  assert.equal(a.unit, ''); assert.equal(b.unit, '');
  assert.ok(!env.tab('Exceptions').some(e => e.type === 'inventory_conflict'), 'two overlapping stays fit in a three-suite villa');
});

test('allot a stay to a suite: saved, versioned, in history; the same suite cannot hold two overlapping stays', async () => {
  const env = ready(); const token = await env.login();
  const [a, b] = rud(env);
  const r = env.api({ action: 'f.booking.unit', token, booking_id: a.booking_id, unit: 'deluxe', version: a.version });
  assert.equal(r.ok, true); assert.equal(r.booking.unit, 'deluxe'); assert.equal(Number(r.booking.version), Number(a.version) + 1);
  assert.equal(rud(env)[0].unit, 'deluxe');
  const clash = env.api({ action: 'f.booking.unit', token, booking_id: b.booking_id, unit: 'deluxe' });
  assert.equal(clash.ok, false); assert.match(clash.error, /Deluxe Suite is already allotted/); assert.equal(clash.conflicts[0].id, a.booking_id);
  assert.equal(env.api({ action: 'f.booking.unit', token, booking_id: b.booking_id, unit: 'supreme' }).ok, true);
  const h = env.api({ action: 'f.booking.history', token, booking_id: a.booking_id }).history;
  assert.equal(h.at(-1).action, 'unit_allotted'); assert.match(h.at(-1).detail, /Deluxe Suite/);
  // stale version, unknown suite, villa without suites, take the allotment off
  assert.equal(env.api({ action: 'f.booking.unit', token, booking_id: a.booking_id, unit: 'classic', version: a.version }).stale, true);
  assert.match(env.api({ action: 'f.booking.unit', token, booking_id: a.booking_id, unit: 'penthouse' }).error, /suites/);
  const ap = env.api({ action: 'f.booking.save', token, booking: { property_id: 'ap-suite', guest_name: 'X', checkin: '2026-12-24', checkout: '2026-12-25', status: 'confirmed' } }).booking;
  assert.match(env.api({ action: 'f.booking.unit', token, booking_id: ap.booking_id, unit: 'classic' }).error, /no separate suites/);
  assert.equal(env.api({ action: 'f.booking.unit', token, booking_id: a.booking_id, unit: '' }).booking.unit, '');
});

test('manual Rudrangan bookings: up to three overlapping stays, a fourth is refused; same suite refused; blocks close every suite', async () => {
  const env = ready(); const token = await env.login();
  const base = { property_id: 'rudrangan-suites', checkin: '2026-12-25', checkout: '2026-12-26', status: 'confirmed', channel: 'Direct · Phone' };
  // two e-check-ins already overlap the night of 25 Dec
  const sameSuite = env.api({ action: 'f.booking.unit', token, booking_id: rud(env)[0].booking_id, unit: 'classic' });
  assert.equal(sameSuite.ok, true);
  const c1 = env.api({ action: 'f.booking.save', token, booking: Object.assign({}, base, { guest_name: 'In Classic too', unit: 'classic' }) });
  assert.equal(c1.ok, false); assert.match(c1.error, /Classic Suite is already allotted/);
  const third = env.api({ action: 'f.booking.save', token, booking: Object.assign({}, base, { guest_name: 'Third group', unit: 'supreme' }) });
  assert.equal(third.ok, true); assert.equal(third.booking.unit, 'supreme');
  const fourth = env.api({ action: 'f.booking.save', token, booking: Object.assign({}, base, { guest_name: 'Fourth group' }) });
  assert.equal(fourth.ok, false); assert.match(fourth.error, /Every suite/);
  // a villa without suites still refuses any overlap, and a suite on it is dropped
  const v = { property_id: 'villa-aranya', checkin: '2026-12-25', checkout: '2026-12-26', status: 'confirmed', guest_name: 'A', unit: 'classic' };
  const va = env.api({ action: 'f.booking.save', token, booking: v });
  assert.equal(va.ok, true); assert.equal(va.booking.unit, '');
  assert.equal(env.api({ action: 'f.booking.save', token, booking: Object.assign({}, v, { guest_name: 'B' }) }).ok, false);
  // a maintenance block over a Rudrangan night with any stay is refused
  const blk = env.api({ action: 'f.block.save', token, property_id: 'rudrangan-suites', start: '2026-12-25', end: '2026-12-26', reason: 'Painting' });
  assert.equal(blk.ok, false);
});

test('an edit that does not touch the suite keeps the allotment, and the hourly e-check-in sync never clears it', async () => {
  const env = ready(); const token = await env.login();
  const a = rud(env)[0];
  const r = env.api({ action: 'f.booking.unit', token, booking_id: a.booking_id, unit: 'supreme' }).booking;
  const e = env.api({ action: 'f.booking.save', token, booking: { booking_id: r.booking_id, version: r.version, notes: 'Late arrival' } });
  assert.equal(e.ok, true); assert.equal(e.booking.unit, 'supreme');
  env.api({ action: 'f.sync', token });
  assert.equal(rud(env)[0].unit, 'supreme');
  const d = env.api({ action: 'f.data', token });
  assert.equal(d.bookings.find(x => x.booking_id === a.booking_id).unit, 'supreme', 'the portal receives the allotment');
});

test('a villa without named suites holds as many stays a night as its Units setting (numbered units 1…N)', async () => {
  const env = ready(); const token = await env.login();
  const base = { property_id: 'ap-suite', checkin: '2026-12-28', checkout: '2026-12-30', status: 'confirmed', channel: 'Direct · Phone' };
  const a = env.api({ action: 'f.booking.save', token, booking: Object.assign({}, base, { guest_name: 'AP one' }) });
  assert.equal(a.ok, true);
  // let whole (Units = 1): a second overlapping stay is refused, and a unit cannot be allotted
  assert.match(env.api({ action: 'f.booking.save', token, booking: Object.assign({}, base, { guest_name: 'AP two' }) }).error, /already taken/);
  assert.match(env.api({ action: 'f.booking.unit', token, booking_id: a.booking.booking_id, unit: '1' }).error, /no separate suites or units/);
  // two units: two overlapping stays fit, a third is refused; units can be allotted and the same unit refuses a second stay
  assert.equal(env.api({ action: 'f.cm.units', token, villa: 'ap-suite', units: 2 }).ok, true);
  const b = env.api({ action: 'f.booking.save', token, booking: Object.assign({}, base, { guest_name: 'AP two', unit: '2' }) });
  assert.equal(b.ok, true); assert.equal(b.booking.unit, '2');
  const c = env.api({ action: 'f.booking.save', token, booking: Object.assign({}, base, { guest_name: 'AP three' }) });
  assert.equal(c.ok, false); assert.match(c.error, /Every unit/);
  const one = env.api({ action: 'f.booking.unit', token, booking_id: a.booking.booking_id, unit: '2' });
  assert.equal(one.ok, false); assert.match(one.error, /Unit 2 is already allotted/);
  assert.equal(env.api({ action: 'f.booking.unit', token, booking_id: a.booking.booking_id, unit: '1' }).booking.unit, '1');
  assert.match(env.api({ action: 'f.booking.unit', token, booking_id: a.booking.booking_id, unit: '3' }).error, /units/);
  // move a stay to another villa (the calendar's Move): the unit goes, the villa changes
  const cur = env.tab('Bookings').find(x => x.booking_id === b.booking.booking_id);
  const mv = env.api({ action: 'f.booking.save', token, booking: { booking_id: cur.booking_id, version: cur.version, property_id: 'divinestay', unit: '' } });
  assert.equal(mv.ok, true); assert.equal(mv.booking.property_id, 'divinestay'); assert.equal(mv.booking.unit, '');
});
