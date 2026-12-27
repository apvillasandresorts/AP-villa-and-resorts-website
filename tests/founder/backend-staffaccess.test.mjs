// Per-caretaker switches (FoStaffAccess.gs): Founder OS turns features off for one caretaker; the server trims the home screen and refuses the routes.
// Real Apps Script code, in-memory Google. Sample data only.
// node --test tests/founder/
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv } from './gas-mock.mjs';

// mock clock: 2026-10-16 12:00 IST
const CHECKINS = [
  { 'Submitted at': '2026-10-01T10:00:00', Reference: 'ECI-T1', 'Booked through': 'Direct (WhatsApp / phone / website)', Villa: 'AP Suite', 'Check-in': '2026-10-17', 'Check-out': '2026-10-19', Adults: 3, Children: 1, 'Main guest': 'Guest Tomorrow', Mobile: '9000000011', 'Payment status': 'Partly paid (advance)', 'Total ₹': 8400, 'Amount paid ₹': 3000, 'Balance due ₹': 5400, 'Paid through': 'UPI' },
  { 'Submitted at': '2026-10-01T10:00:00', Reference: 'ECI-T2', 'Booked through': 'Booking.com', 'Booking ID': 'BC-77', Villa: 'Divinestay', 'Check-in': '2026-10-25', 'Check-out': '2026-10-27', Adults: 6, 'Main guest': 'Guest Later', Mobile: '9000000012', 'Payment status': 'Fully paid', 'Total ₹': 16500, 'Amount paid ₹': 16500, 'Balance due ₹': 0, 'Paid through': 'On the booking site' },
  { 'Submitted at': '2026-10-01T10:00:00', Reference: 'ECI-T3', 'Booked through': 'Direct (WhatsApp / phone / website)', Villa: 'Villa Aranya', 'Check-in': '2026-10-16', 'Check-out': '2026-10-18', Adults: 5, 'Main guest': 'Guest Today', Mobile: '9000000013', 'Payment status': 'Fully paid', 'Total ₹': 11600, 'Amount paid ₹': 11600, 'Balance due ₹': 0, 'Paid through': 'Cash' },
];

async function ready() {
  const env = makeEnv({ checkins: CHECKINS }); env.fo.foSetup();
  const ft = await env.login();
  const save = l => env.api({ action: 'f.staffadmin.login.save', token: ft, login: l });
  assert.equal(save({ login_id: '9876543210', name: 'Mahesh', pin: '470215', lang: 'hi' }).ok, true);
  assert.equal(save({ login_id: '9876543211', name: 'Vishal', pin: '470216', lang: 'hi' }).ok, true);
  const tok = (id, pin) => env.api({ action: 'f.st.login', login_id: id, pin }).token;
  return { env, ft, a: tok('9876543210', '470215'), b: tok('9876543211', '470216') };
}

test('every switch is on until the founder turns one off; the list comes with the staff admin data', async () => {
  const { env, ft, a } = await ready();
  const h = env.api({ action: 'f.st.home', token: a });
  assert.equal(h.ok, true, h.error);
  assert.deepEqual(h.access, { simple: true, guests: true, call: true, whatsapp: true, calendar: true, money: true, bills: true, supplies: true });
  assert.ok(h.bookings.some(b => b.guest === 'Guest Later'), 'calendar on: stays 9 days ahead are sent');
  const d = env.api({ action: 'f.staffadmin.get', token: ft });
  assert.equal(d.access['9876543210'].money, true);
  assert.ok(d.access_keys.includes('whatsapp'));
});

test('turned off for one caretaker: guest counts, phone, later bookings, money, bills, supplies are not sent and the routes are refused', async () => {
  const { env, ft, a, b } = await ready();
  const r = env.api({ action: 'f.staffadmin.access.save', token: ft, login_id: '98765 43210', access: { guests: false, call: false, whatsapp: false, calendar: false, money: false, bills: false, supplies: false, simple: true, junk: false } });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.access.money, false); assert.equal(r.access.simple, true); assert.equal(r.access.junk, undefined);
  const h = env.api({ action: 'f.st.home', token: a });
  const s = JSON.stringify(h.bookings);
  assert.ok(!s.includes('9000000011'), 'no guest phone');
  assert.ok(!h.bookings.some(x => x.guest === 'Guest Later'), 'calendar off: nothing beyond tomorrow');
  assert.ok(h.bookings.every(x => x.adults === null && x.children === null && x.guests_hidden));
  assert.ok(h.bookings.every(x => x.collect.state === 'off' && x.collect.amount === 0));
  assert.ok(!s.includes('5400'), 'no amount to collect');
  assert.equal(h.money, null); assert.deepEqual(h.bills, []); assert.equal(h.supplies, undefined);
  const t = h.bookings.find(x => x.guest === 'Guest Tomorrow');
  assert.ok(t.check && t.check.items.some(i => i.qty > 0), 'room-ready quantities still there');
  const pay = env.api({ action: 'f.st.pay', token: a, booking_id: t.id, amount: 100, method: 'cash' });
  assert.equal(pay.code, 'off');
  assert.equal(env.api({ action: 'f.st.bill.save', token: a, bill: {} }).code, 'off');
  assert.equal(env.api({ action: 'f.st.sup.request', token: a, item: 'Mop', qty: 1 }).code, 'off');
  assert.ok(env.tab('Audit').some(x => x.action === 'staff_access_denied'));
  // the other caretaker still has everything
  const hb = env.api({ action: 'f.st.home', token: b });
  assert.equal(hb.access.money, true);
  assert.ok(JSON.stringify(hb.bookings).includes('9000000011'));
  assert.ok(hb.bookings.some(x => x.guest === 'Guest Later'));
  // Call on, WhatsApp off: the number is sent (the phone hides the WhatsApp buttons)
  env.api({ action: 'f.staffadmin.access.save', token: ft, login_id: '9876543210', access: { whatsapp: false } });
  const h2 = env.api({ action: 'f.st.home', token: a });
  assert.ok(JSON.stringify(h2.bookings).includes('9000000011'));
  assert.equal(h2.access.whatsapp, false); assert.equal(h2.access.money, true);
  assert.notEqual(env.api({ action: 'f.st.pay', token: a, booking_id: t.id, amount: 100, method: 'cash' }).code, 'off', 'money back on');
  // all back on removes the row
  env.api({ action: 'f.staffadmin.access.save', token: ft, login_id: '9876543210', access: {} });
  assert.ok(!JSON.stringify(env.tab('Settings')).includes('"9876543210"'), 'no row left for him');
  assert.equal(env.api({ action: 'f.st.home', token: a }).access.calendar, true);
});

test('only the founder can change switches; a staff token cannot', async () => {
  const { env, ft, a } = await ready();
  assert.equal(env.api({ action: 'f.staffadmin.access.save', token: a, login_id: '9876543210', access: { money: false } }).ok, false);
  env.setUserRole('manager');
  const m = env.api({ action: 'f.staffadmin.access.save', token: ft, login_id: '9876543210', access: { money: false } });
  assert.equal(m.ok, false);
  assert.equal(env.api({ action: 'f.staffadmin.access.save', token: ft, login_id: '1111111111', access: {} }).ok, false);
});
