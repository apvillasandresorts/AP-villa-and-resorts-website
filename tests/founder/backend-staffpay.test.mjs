// Payments the caretaker records in the staff app (FoStaffPay.gs): split UPI + cash, screenshot from the gallery or a live photo,
// all in the Payments ledger, cash with the caretaker until the founder marks it received. Real Apps Script code, in-memory Google.
// node --test tests/founder/
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv } from './gas-mock.mjs';

// mock clock: 2026-10-16 12:00 IST
const CHECKINS = [
  { 'Submitted at': '2026-10-01T10:00:00', Reference: 'ECI-P1', 'Booked through': 'Direct (WhatsApp / phone / website)', Villa: 'AP Suite', 'Check-in': '2026-10-16', 'Check-out': '2026-10-18', Adults: 3, 'Main guest': 'Guest Split', Mobile: '9000000021', 'Payment status': 'Partly paid (advance)', 'Total ₹': 8400, 'Amount paid ₹': 3000, 'Balance due ₹': 5400, 'Paid through': 'UPI' },
  { 'Submitted at': '2026-10-01T10:00:00', Reference: 'ECI-P2', 'Booked through': 'Direct (WhatsApp / phone / website)', Villa: 'Villa Aranya', 'Check-in': '2026-10-16', 'Check-out': '2026-10-17', Adults: 5, 'Main guest': 'Guest Unknown', Mobile: '9000000022', 'Payment status': 'Not paid yet', 'Paid through': '' },
];
const JPEG = '/9j/' + Buffer.from('fake payment screenshot bytes').toString('base64');
const JPEG2 = '/9j/' + Buffer.from('another payment screenshot').toString('base64');

async function ready() {
  const env = makeEnv({ checkins: CHECKINS }); env.fo.foSetup();
  const ft = await env.login();
  const r = env.api({ action: 'f.staffadmin.login.save', token: ft, login: { login_id: '9876543210', name: 'Mahesh', pin: '470215', lang: 'hi' } });
  assert.equal(r.ok, true, r.error);
  const t = env.api({ action: 'f.st.login', login_id: '9876543210', pin: '470215' }).token;
  const home = env.api({ action: 'f.st.home', token: t });
  return { env, ft, t, home, by: g => home.bookings.find(x => x.guest === g) };
}

test('split payment: UPI with a screenshot + cash in one step, both in Payments, balance updated, founder emailed with the screenshot link', async () => {
  const { env, ft, t, by } = await ready();
  const b = by('Guest Split');
  assert.deepEqual(b.collect, { state: 'due', amount: 5400 });
  assert.equal(env.api({ action: 'f.st.pay', token: t, booking_id: b.id, parts: [{ method: 'upi', amount: 4000 }, { method: 'cash', amount: 2000 }] }).code, 'too_much');
  const r = env.api({ action: 'f.st.pay', token: t, booking_id: b.id, client_id: 'c-1', parts: [
    { method: 'upi', amount: 3000, ref: '412345678901', image: 'data:image/jpeg;base64,' + JPEG, source: 'camera', age: 0, name: 'image.jpg', size: 1000 },
    { method: 'cash', amount: 2000 }] });
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.collect, { state: 'due', amount: 400 });
  assert.equal(r.collections.length, 2);
  assert.equal(r.money.today_cash, 2000); assert.equal(r.money.today_upi, 3000); assert.equal(r.money.with_me, 2000);
  const pays = env.tab('Payments').filter(p => p.booking_id === b.id && /staff/.test(p.created_by));
  assert.deepEqual(pays.map(p => [p.method, Number(p.amount)]).sort(), [['Cash', 2000], ['UPI', 3000]]);
  assert.match(pays.find(p => p.method === 'UPI').reference, /^COL-\S+ · screenshot · collected by staff · UTR 412345678901$/);
  const col = env.tab('StaffCollections');
  assert.equal(col.length, 2);
  const upi = col.find(c => c.method === 'UPI'), cash = col.find(c => c.method === 'Cash');
  assert.ok(upi.file_id, 'screenshot saved in the private folder'); assert.equal(upi.source, 'camera'); assert.equal(upi.flags, '');
  assert.equal(cash.cash_status, 'with_staff'); assert.equal(cash.staff_name, 'Mahesh');
  assert.ok(env.mails.some(m => /Staff collected ₹5,000/.test(m.subject) && /drive\.google\.com\/file\/d\//.test(m.body) && /Still to collect: ₹400/.test(m.body)));
  // a second tap with the same client id saves nothing new
  const again = env.api({ action: 'f.st.pay', token: t, booking_id: b.id, client_id: 'c-1', parts: [{ method: 'cash', amount: 2000 }] });
  assert.equal(again.ok, true); assert.equal(again.duplicate, true); assert.equal(env.tab('StaffCollections').length, 2);
  // the stay shows its own payments in the app, never the total
  const home = env.api({ action: 'f.st.home', token: t }), hb = home.bookings.find(x => x.id === b.id);
  assert.equal(hb.paid_list.length, 2); assert.equal(home.money.with_me, 2000);
  assert.ok(!JSON.stringify(home).includes('8400'), 'no booking total in the staff app');
  // Founder OS: list, screenshot, booking balance
  const l = env.api({ action: 'f.staffadmin.pay.list', token: ft });
  assert.equal(l.ok, true, l.error); assert.equal(l.rows.length, 2); assert.equal(l.rows[0].balance, 400);
  assert.equal(l.rows.find(x => x.method === 'UPI').has_screenshot, true); assert.ok(!('file_id' in l.rows[0]), 'no Drive id in the list');
  assert.deepEqual(l.cash_with_staff.map(s => [s.name, s.amount]), [['Mahesh', 2000]]);
  const img = env.api({ action: 'f.staffadmin.pay.img', token: ft, collection_id: upi.collection_id });
  assert.equal(img.ok, true, img.error); assert.match(img.image, /^data:image\/jpeg;base64,/);
  assert.equal(env.api({ action: 'f.staffadmin.pay.img', token: t, collection_id: upi.collection_id }).auth, false, 'staff token never opens founder routes');
});

test('flags: no screenshot, old gallery picture, the same screenshot twice; the rest of the stay can still be collected', async () => {
  const { env, t, by } = await ready();
  const b = by('Guest Split');
  const a = env.api({ action: 'f.st.pay', token: t, booking_id: b.id, parts: [{ method: 'upi', amount: 1000, image: JPEG2, source: 'gallery', age: 30, name: 'Screenshot_1.jpg', size: 2222 }] });
  assert.equal(a.ok, true, a.error);
  const c = env.api({ action: 'f.st.pay', token: t, booking_id: b.id, parts: [{ method: 'upi', amount: 1000, image: JPEG2, source: 'gallery', age: 2000, name: 'Screenshot_1.jpg', size: 2222 }] });
  assert.equal(c.ok, true, c.error);
  const d = env.api({ action: 'f.st.pay', token: t, booking_id: b.id, parts: [{ method: 'upi', amount: 500 }] });
  assert.equal(d.ok, true, d.error);
  const rows = env.tab('StaffCollections');
  assert.equal(rows[0].flags, '');
  assert.equal(rows[1].flags, 'same_screenshot,old_picture'); assert.equal(rows[1].dup_of, rows[0].collection_id);
  assert.equal(rows[2].flags, 'no_screenshot');
  assert.equal(env.tab('Payments').find(p => p.payment_id === d.payment_id).reference.split(' · ')[1], 'no screenshot');
  assert.equal(d.collect.amount, 2900);
  assert.equal(env.api({ action: 'f.st.pay', token: t, booking_id: b.id, parts: [{ method: 'upi', amount: 10, image: 'data:image/png;base64,iVBOR' }] }).code, 'image');
  assert.equal(env.api({ action: 'f.st.pay', token: t, booking_id: b.id, parts: [{ method: 'card', amount: 10 }] }).code, 'method');
});

test('a stay with no amount in Founder OS can still be recorded (founder told); a paid stay cannot', async () => {
  const { env, t, by } = await ready();
  const u = by('Guest Unknown');
  assert.equal(u.collect.state, 'ask');
  const r = env.api({ action: 'f.st.pay', token: t, booking_id: u.id, parts: [{ method: 'cash', amount: 1500 }] });
  assert.equal(r.ok, true, r.error);
  assert.ok(env.mails.some(m => /not in Founder OS yet/.test(m.body)));
  const s = by('Guest Split');
  assert.equal(env.api({ action: 'f.st.pay', token: t, booking_id: s.id, parts: [{ method: 'cash', amount: 5400 }] }).collect.amount, 0);
  assert.equal(env.api({ action: 'f.st.pay', token: t, booking_id: s.id, parts: [{ method: 'cash', amount: 1 }] }).code, 'already_paid');
});

test('cash with the caretaker until the founder marks it received (all at once or one row), with undo; managers cannot', async () => {
  const { env, ft, t, by } = await ready();
  const b = by('Guest Split');
  env.api({ action: 'f.st.pay', token: t, booking_id: b.id, parts: [{ method: 'cash', amount: 1000 }] });
  env.api({ action: 'f.st.pay', token: t, booking_id: b.id, parts: [{ method: 'cash', amount: 700 }] });
  const ids = env.tab('StaffCollections').map(r => r.collection_id);
  const one = env.api({ action: 'f.staffadmin.cash.received', token: ft, ids: [ids[0]] });
  assert.equal(one.ok, true, one.error); assert.equal(one.amount, 1000);
  assert.equal(env.api({ action: 'f.st.home', token: t }).money.with_me, 700);
  const all = env.api({ action: 'f.staffadmin.cash.received', token: ft, login_id: '9876543210' });
  assert.equal(all.amount, 700);
  assert.equal(env.api({ action: 'f.staffadmin.pay.list', token: ft }).cash_with_staff.length, 0);
  assert.equal(env.api({ action: 'f.staffadmin.cash.received', token: ft, ids: [ids[1]], undo: true }).amount, 700);
  assert.equal(env.api({ action: 'f.st.home', token: t }).money.with_me, 700);
});

test('bills: split payment with a screenshot, and a bill made as "UPI received" keeps its screenshot; cash bills show as cash with staff', async () => {
  const { env, t, by } = await ready();
  const b = by('Guest Split');
  const due = env.api({ action: 'f.st.bill.save', token: t, bill: { booking_id: b.id, items: [{ name: 'Thali', qty: 2, rate: 225 }], payment: 'unpaid', categories: ['dining'], client_id: 'b-1' } });
  assert.equal(due.ok, true, due.error);
  assert.equal(env.api({ action: 'f.st.pay', token: t, kind: 'bill', bill_id: due.bill.bill_id, parts: [{ method: 'upi', amount: 100 }] }).code, 'bill_amount');
  const p = env.api({ action: 'f.st.pay', token: t, kind: 'bill', bill_id: due.bill.bill_id, parts: [{ method: 'upi', amount: 300, image: JPEG }, { method: 'cash', amount: 150 }] });
  assert.equal(p.ok, true, p.error); assert.equal(p.bill.status, 'paid');
  assert.equal(env.tab('StaffBills').find(x => x.bill_id === due.bill.bill_id).paid_method, 'UPI + Cash');
  const upiBill = env.api({ action: 'f.st.bill.save', token: t, bill: { booking_id: b.id, items: [{ name: 'Chai', qty: 2, rate: 40 }], payment: 'upi', proof: { image: JPEG2, source: 'gallery', age: 5 }, client_id: 'b-2' } });
  assert.equal(upiBill.ok, true, upiBill.error); assert.equal(upiBill.bill.status, 'paid');
  const cashBill = env.api({ action: 'f.st.bill.save', token: t, bill: { booking_id: b.id, items: [{ name: 'Chai', qty: 1, rate: 40 }], payment: 'cash', client_id: 'b-3' } });
  assert.equal(cashBill.ok, true, cashBill.error);
  const rows = env.tab('StaffCollections');
  assert.deepEqual(rows.map(r => [r.kind, r.method, Number(r.amount), !!r.file_id]), [['bill', 'UPI', 300, true], ['bill', 'Cash', 150, false], ['bill', 'UPI', 80, true], ['bill', 'Cash', 40, false]]);
  // a second tap on the same bill saves no second row
  env.api({ action: 'f.st.bill.save', token: t, bill: { booking_id: b.id, items: [{ name: 'Chai', qty: 1, rate: 40 }], payment: 'cash', client_id: 'b-3' } });
  assert.equal(env.tab('StaffCollections').length, 4);
  // bills are not stay payments: the stay balance is unchanged
  assert.deepEqual(env.api({ action: 'f.st.home', token: t }).bookings.find(x => x.id === b.id).collect, { state: 'due', amount: 5400 });
});
