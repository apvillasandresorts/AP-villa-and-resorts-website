// Fix payments on a booking (FoPayEdit.gs): edit / remove / add rows, booking amount, change log, guest email. Real Apps Script code, in-memory Google.
// node --test tests/founder/
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv } from './gas-mock.mjs';

// a guest typed ₹1,23,500 paid on a ₹27,000 stay (the real case behind this feature, with made-up people)
const CHECKINS = [
  { 'Submitted at': '2026-10-01T10:00:00', Reference: 'ECI-PE1', 'Booked through': 'Direct (WhatsApp / phone / website)', Villa: 'AP Suite', 'Check-in': '2026-10-20', 'Check-out': '2026-10-22', Adults: 6,
    'Main guest': 'Test Pilgrim', Mobile: '9000000021', Email: 'guest@example.com', 'Payment status': 'Partly paid (advance)', 'Total ₹': 27000, 'Amount paid ₹': 123500, 'Balance due ₹': 0, 'Paid through': 'UPI' },
  { 'Submitted at': '2026-10-01T10:00:00', Reference: 'ECI-PE2', 'Booked through': 'Direct (WhatsApp / phone / website)', Villa: 'Villa Aranya', 'Check-in': '2026-10-24', 'Check-out': '2026-10-25', Adults: 2,
    'Main guest': 'No Email Guest', Mobile: '9000000022', 'Payment status': 'Not paid yet', 'Total ₹': 6000, 'Amount paid ₹': '', 'Balance due ₹': 6000 },
];
async function ready() {
  const env = makeEnv({ checkins: CHECKINS }); env.fo.foSetup();
  const ft = await env.login();
  const d = env.api({ action: 'f.data', token: ft });
  const id = n => d.bookings.find(b => b.guest_name === n).booking_id;
  return { env, ft, id };
}

test('the wrong e-check-in amount can be corrected; log, history, audit and issues follow; the sync never brings it back', async () => {
  const { env, ft, id } = await ready();
  const bid = id('Test Pilgrim');
  const l = env.api({ action: 'f.payment.list', token: ft, booking_id: bid });
  assert.equal(l.ok, true, l.error);
  assert.equal(l.payments.length, 1); assert.equal(l.state.collected, 123500); assert.equal(l.state.balance, -96500); assert.equal(l.guest_email, 'guest@example.com');
  assert.ok(l.issues.some(i => i.type === 'amount_discrepancy'), 'the check-in form issue is listed');
  const p = l.payments[0];
  // a stale signature is refused
  assert.equal(env.api({ action: 'f.payment.fix', token: ft, booking_id: bid, sig: 'old', changes: [{ payment_id: p.payment_id, amount: 12350, date: p.date, method: 'UPI' }] }).code, 'changed');
  // nothing changed
  assert.equal(env.api({ action: 'f.payment.fix', token: ft, booking_id: bid, sig: l.sig, changes: [{ payment_id: p.payment_id, amount: p.amount, date: p.date, method: p.method, reference: p.reference }] }).code, 'nothing');
  // zero amount refused
  assert.match(env.api({ action: 'f.payment.fix', token: ft, booking_id: bid, sig: l.sig, changes: [{ payment_id: p.payment_id, amount: 0, date: p.date }] }).error, /above zero/);
  const r = env.api({ action: 'f.payment.fix', token: ft, booking_id: bid, sig: l.sig, reason: 'Guest typed an extra digit', resolve: true, notify: 'none',
    changes: [{ payment_id: p.payment_id, amount: 12350, date: p.date, method: 'UPI', reference: 'UTR 1234' }], adds: [{ type: 'payment', amount: 5000, date: '2026-10-20', method: 'Cash' }] });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.before.collected, 123500); assert.equal(r.after.collected, 17350); assert.equal(r.after.balance, 9650); assert.equal(r.resolved >= 1, true); assert.equal(r.email.status, 'not sent');
  const pays = env.tab('Payments').filter(x => x.booking_id === bid);
  assert.equal(pays.length, 2); assert.equal(Number(pays.find(x => x.payment_id === p.payment_id).amount), 12350);
  const log = env.tab('PaymentEdits').filter(x => x.booking_id === bid);
  assert.deepEqual(log.map(x => x.action).sort(), ['add', 'edit']);
  const e = log.find(x => x.action === 'edit');
  assert.equal(JSON.parse(e.before_json).amount, '123500'); assert.equal(JSON.parse(e.after_json).amount, 12350); assert.equal(e.by, 'founder@example.com'); assert.equal(e.reason, 'Guest typed an extra digit');
  assert.ok(e.ts && e.collected_before == 123500 && e.collected_after == 17350);
  const h = env.api({ action: 'f.booking.history', token: ft, booking_id: bid });
  assert.ok(h.history.some(x => x.action === 'payments_fixed'));
  assert.ok(env.tab('Audit').some(a => a.action === 'payments_fixed' && /123500 → ₹17350/.test(a.detail)));
  assert.equal(env.tab('Exceptions').filter(x => x.booking_id === bid && x.status === 'open' && /discrepancy/.test(x.type)).length, 0, 'payment issues resolved');
  // the hourly e-check-in sync does not bring the old figure back
  env.fo.foSyncCheckins_('test');
  assert.equal(env.tab('Payments').filter(x => x.booking_id === bid).reduce((s, x) => s + Number(x.amount), 0), 17350);
  // f.data (what the portal shows as Collected) agrees
  const d = env.api({ action: 'f.data', token: ft });
  assert.equal(d.payments.filter(x => x.booking_id === bid).reduce((s, x) => s + Number(x.amount), 0), 17350);
});

test('a row can be removed (kept whole in DeletedRecords), booking amount corrected, refunds never above collected', async () => {
  const { env, ft, id } = await ready();
  const bid = id('Test Pilgrim');
  let l = env.api({ action: 'f.payment.list', token: ft, booking_id: bid });
  const p = l.payments[0];
  assert.match(env.api({ action: 'f.payment.fix', token: ft, booking_id: bid, sig: l.sig, adds: [{ type: 'refund', amount: 200000, date: '2026-10-20', method: 'UPI' }] }).error, /more than what was collected/);
  assert.match(env.api({ action: 'f.payment.fix', token: ft, booking_id: bid, sig: l.sig, gross_amount: 27000, discount: 30000 }).error, /discount/);
  const r = env.api({ action: 'f.payment.fix', token: ft, booking_id: bid, sig: l.sig, reason: 'Wrong row', changes: [{ payment_id: p.payment_id, remove: true }], gross_amount: 28000, discount: 1000 });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.after.collected, 0); assert.equal(r.after.due, 27000); assert.equal(Number(r.booking.version), 2); assert.equal(Number(r.booking.gross_amount), 28000);
  assert.equal(env.tab('Payments').filter(x => x.booking_id === bid).length, 0);
  const del = env.tab('DeletedRecords').find(x => x.record_id === p.payment_id);
  assert.ok(del && del.kind === 'payment' && JSON.parse(del.data_json).amount === '123500' && del.reason === 'Wrong row');
  const log = env.tab('PaymentEdits').filter(x => x.booking_id === bid).map(x => x.action).sort();
  assert.deepEqual(log, ['booking_discount', 'booking_gross_amount', 'remove']);
  // other payments on other bookings untouched
  l = env.api({ action: 'f.payment.list', token: ft, booking_id: bid }); assert.equal(l.payments.length, 0);
});

test('guest email: preview with unsaved changes, test to me, send to guest, skip; never without an address', async () => {
  const { env, ft, id } = await ready();
  const bid = id('Test Pilgrim'), l = env.api({ action: 'f.payment.list', token: ft, booking_id: bid }), p = l.payments[0];
  const before = env.mails.length;
  const pv = env.api({ action: 'f.booking.mail', token: ft, booking_id: bid, mode: 'preview', note: 'Sorry for the mix-up <b>', changes: [{ payment_id: p.payment_id, amount: 12350, date: p.date, method: 'UPI' }] });
  assert.equal(pv.ok, true, pv.error);
  assert.equal(env.mails.length, before, 'a preview sends nothing');
  assert.equal(pv.to, 'guest@example.com'); assert.match(pv.subject, /Updated booking details · AP Suite/);
  assert.match(pv.html, /₹12,350/); assert.match(pv.html, /₹14,650/, 'balance after the unsaved change'); assert.ok(!/1,23,500/.test(pv.html), 'old figure gone');
  assert.match(pv.html, /Sorry for the mix-up &lt;b&gt;|Sorry for the mix-up  b/); assert.match(pv.html, /replaces the payment details/); assert.match(pv.html, /logo-full-1200\.png/);
  assert.ok(!/9000000021/.test(pv.html), 'no phone number of the guest in the email');
  // test to me
  const t = env.api({ action: 'f.booking.mail', token: ft, booking_id: bid, mode: 'me' });
  assert.equal(t.ok, true, t.error); assert.equal(t.email.to, 'founder@example.com');
  assert.match(env.mails[env.mails.length - 1].subject, /^\[Test\] Updated booking details/);
  assert.equal(env.mails[env.mails.length - 1].replyTo, 'apvillasandresorts@gmail.com');
  // fix + send to the guest in one step
  const r = env.api({ action: 'f.payment.fix', token: ft, booking_id: bid, sig: l.sig, notify: 'guest', note: 'Corrected', changes: [{ payment_id: p.payment_id, amount: 12350, date: p.date, method: 'UPI' }] });
  assert.equal(r.ok, true, r.error); assert.equal(r.email.status, 'sent'); assert.equal(r.email.to, 'guest@example.com');
  const m = env.mails[env.mails.length - 1]; assert.equal(m.to, 'guest@example.com'); assert.match(m.htmlBody, /₹12,350/); assert.match(m.body, /Balance due: ₹14,650/);
  assert.ok(env.tab('PaymentEdits').filter(x => x.booking_id === bid).every(x => /^sent · guest@example\.com/.test(x.email)));
  assert.ok(env.api({ action: 'f.booking.history', token: ft, booking_id: bid }).history.some(x => x.action === 'guest_emailed'));
  // a guest without an email: refused, nothing sent
  const n = env.mails.length;
  assert.match(env.api({ action: 'f.booking.mail', token: ft, booking_id: id('No Email Guest'), mode: 'guest' }).error, /no email address/);
  assert.equal(env.mails.length, n);
});

test('viewer role cannot fix or email', async () => {
  const { env, ft, id } = await ready();
  env.setUserRole('viewer');
  assert.match(env.api({ action: 'f.payment.fix', token: ft, booking_id: id('Test Pilgrim'), sig: 'x' }).error, /role/);
  assert.match(env.api({ action: 'f.booking.mail', token: ft, booking_id: id('Test Pilgrim'), mode: 'guest' }).error, /role/);
});
