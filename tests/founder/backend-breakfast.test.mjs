// Breakfast menu (FoBreakfast.gs): the caretaker's link, the guest page's order, staff status + notes, what Founder OS shows. Real Apps Script code, in-memory Google.
// node --test tests/founder/
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv } from './gas-mock.mjs';

// mock clock: 2026-10-16 12:00 IST
const CHECKINS = [
  { 'Submitted at': '2026-10-01T10:00:00', Reference: 'ECI-B1', 'Booked through': 'Direct (WhatsApp / phone / website)', Villa: 'AP Suite', 'Check-in': '2026-10-17', 'Check-out': '2026-10-19', Adults: 3, Children: 1, 'Main guest': 'Guest Tomorrow', Mobile: '9000000011', 'Payment status': 'Partly paid (advance)', 'Total ₹': 8400, 'Amount paid ₹': 3000, 'Balance due ₹': 5400, 'Paid through': 'UPI' },
  { 'Submitted at': '2026-10-01T10:00:00', Reference: 'ECI-B2', 'Booked through': 'Direct (WhatsApp / phone / website)', Villa: 'Villa Aranya', 'Check-in': '2026-10-16', 'Check-out': '2026-10-18', Adults: 5, 'Main guest': 'Guest Today', Mobile: '9000000013', 'Payment status': 'Fully paid', 'Total ₹': 11600, 'Amount paid ₹': 11600, 'Balance due ₹': 0, 'Paid through': 'Cash' },
];
async function ready() {
  const env = makeEnv({ checkins: CHECKINS }); env.fo.foSetup();
  const ft = await env.login();
  assert.equal(env.api({ action: 'f.staffadmin.login.save', token: ft, login: { login_id: '9876543210', name: 'Mahesh', pin: '470215', lang: 'hi' } }).ok, true);
  const st = env.api({ action: 'f.st.login', login_id: '9876543210', pin: '470215' }).token;
  const home = env.api({ action: 'f.st.home', token: st });
  const bk = n => home.bookings.find(b => b.guest === n);
  return { env, ft, st, home, bk };
}
const keyOf = url => new URL(url).searchParams.get('k');

test('caretaker gets a signed link per booking; the key opens only that booking and cannot be changed', async () => {
  const { env, ft, st, home, bk } = await ready();
  assert.ok(home.bf_menu && home.bf_menu.included.some(i => i.id === 'poha'), 'staff app gets the menu');
  assert.ok(!/free|complimentary/i.test(JSON.stringify(home.bf_menu)), 'default wording never says free or complimentary');
  assert.deepEqual(home.bf_menu.extras.map(e => [e.id, e.price]), [['extra-poha', 75], ['extra-samosa', 50], ['extra-jalebi', 100], ['extra-toast', 60], ['extra-tea', 40], ['extra-coffee', 40], ['water-500', 20], ['water-1l', 30]], 'owner prices (24 Dec 2026)');
  const b = bk('Guest Tomorrow'); assert.deepEqual(b.bf, []); assert.equal(b.bf_sent, ''); assert.deepEqual(b.notes, []);
  const r = env.api({ action: 'f.st.bf.link', token: st, booking_id: b.id, sent: true });
  assert.equal(r.ok, true, r.error); assert.match(r.url, /^https:\/\/www\.apvillasandresorts\.in\/breakfast\/\?k=[\w-]+\.[0-9a-f]{32}$/);
  assert.notEqual(env.api({ action: 'f.st.home', token: st }).bookings.find(x => x.id === b.id).bf_sent, '');
  const k = keyOf(r.url), view = env.api({ action: 'f.bf.menu', k });
  assert.equal(view.ok, true, view.error); assert.equal(view.stay.guest, 'Guest'); assert.equal(view.stay.members, 4); assert.equal(view.stay.max_members, 8);
  assert.deepEqual(view.mornings.map(m => m.date), ['2026-10-17', '2026-10-18', '2026-10-19']);
  const s = JSON.stringify(view); ['9000000011', '8400', '5400', 'Tomorrow'].forEach(x => assert.ok(!s.includes(x), 'guest page never shows ' + x));
  // a changed key, another booking's id with this signature, or no key: refused the same way
  const other = bk('Guest Today').id, [idPart, sig] = k.split('.');
  assert.equal(env.api({ action: 'f.bf.menu', k: idPart + '.' + sig.replace(/^./, c => c === 'a' ? 'b' : 'a') }).code, 'bad_link');
  assert.equal(env.api({ action: 'f.bf.menu', k: Buffer.from(other).toString('base64url') + '.' + sig }).code, 'bad_link');
  assert.equal(env.api({ action: 'f.bf.menu' }).code, 'bad_link');
  // a founder token is not needed and a staff token cannot change the menu
  assert.equal(env.api({ action: 'f.bf.menu.save', token: st, menu: {} }).auth, false);
  assert.equal(env.api({ action: 'f.booking.history', token: ft, booking_id: b.id }).history.some(h => h.action === 'breakfast_menu_sent'), true);
});

test('guest orders for a morning, can change it until the caretaker starts; staff mark it; founder sees it on the booking', async () => {
  const { env, ft, st, bk } = await ready();
  // founder adds one priced extra (and one switched off)
  const save = env.api({ action: 'f.bf.menu.save', token: ft, menu: { included: [{ id: 'poha', en: 'Poha', hi: 'पोहा' }, { id: 'samosa', en: 'Samosa', hi: 'समोसा' }, { id: 'jalebi', en: 'Jalebi', hi: 'जलेबी' }, { id: 'toast', en: 'Bread toast', hi: 'ब्रेड टोस्ट' }],
    drinks: [{ id: 'tea', en: 'Tea', hi: 'चाय' }, { id: 'coffee', en: 'Coffee', hi: 'कॉफ़ी' }], extras: [{ en: 'Test extra', hi: 'टेस्ट', price: 60, on: true }, { en: 'Hidden', hi: 'छिपा', price: 10, on: false }], start: '07:00', end: '09:00' } });
  assert.equal(save.ok, true, save.error);
  const b = bk('Guest Tomorrow'), k = keyOf(env.api({ action: 'f.st.bf.link', token: st, booking_id: b.id }).url);
  const view = env.api({ action: 'f.bf.menu', k });
  assert.deepEqual(view.menu.extras.map(e => e.id), ['test-extra'], 'switched-off extras are not shown');
  const order = { action: 'f.bf.order', k, date: '2026-10-18', members: 4, tea: 3, coffee: 1, items: ['poha', 'jalebi', 'nope'], extras: [{ id: 'test-extra', qty: 2 }, { id: 'hidden', qty: 5 }], note: 'less sugar <b>' };
  assert.equal(env.api(Object.assign({}, order, { tea: 4, coffee: 1 })).code, 'drinks');
  assert.equal(env.api(Object.assign({}, order, { members: 9 })).code, 'members');
  assert.equal(env.api(Object.assign({}, order, { date: '2026-10-25' })).code, 'date');
  const o = env.api(order); assert.equal(o.ok, true, o.error);
  assert.deepEqual(o.order.items, ['poha', 'jalebi']); assert.deepEqual(o.order.extras.map(e => [e.id, e.qty]), [['test-extra', 2]]); assert.equal(o.order.extras_total, 120);
  assert.equal(o.order.note, 'less sugar b');
  assert.ok(env.mails.some(m => /Breakfast order: Guest Tomorrow/.test(m.subject)), 'founder told');
  // the guest changes it: still one order for that morning
  const o2 = env.api(Object.assign({}, order, { members: 3, tea: 3, coffee: 0 })); assert.equal(o2.ok, true); assert.equal(o2.changed, true);
  assert.equal(env.tab('BreakfastOrders').length, 1);
  // staff see it, mark preparing; the guest can no longer change it
  const sb = env.api({ action: 'f.st.home', token: st }).bookings.find(x => x.id === b.id);
  assert.equal(sb.bf.length, 1); assert.equal(sb.bf[0].members, 3); assert.equal(sb.bf[0].status, 'ordered');
  assert.equal(env.api({ action: 'f.st.bf.status', token: st, order_id: sb.bf[0].order_id, status: 'preparing' }).order.status, 'preparing');
  assert.equal(env.api(order).code, 'preparing');
  // caretaker note
  assert.equal(env.api({ action: 'f.st.note', token: st, booking_id: b.id, text: '' }).code, 'text');
  assert.equal(env.api({ action: 'f.st.note', token: st, booking_id: b.id, text: 'Guests want breakfast at 8:30, one elder needs a chair' }).ok, true);
  // Founder OS: booking detail and the data bundle
  const h = env.api({ action: 'f.booking.history', token: ft, booking_id: b.id });
  assert.equal(h.breakfast.length, 1); assert.equal(h.breakfast[0].status, 'preparing'); assert.equal(h.breakfast[0].status_by, 'Mahesh');
  assert.equal(h.staff_notes[0].text, 'Guests want breakfast at 8:30, one elder needs a chair'); assert.equal(h.staff_notes[0].by, 'Mahesh');
  assert.ok(h.history.some(x => x.action === 'breakfast_ordered') && h.history.some(x => x.action === 'breakfast_changed'));
  const d = env.api({ action: 'f.data', token: ft }); assert.equal(d.breakfast_orders.length, 1);
  const adm = env.api({ action: 'f.staffadmin.get', token: ft }); assert.equal(adm.breakfast.orders[0].guest, 'Guest Tomorrow'); assert.equal(adm.breakfast.menu.extras.length, 2);
});

test('orders for a morning close at the end of the order time', async () => {
  const { env, st, bk } = await ready();
  const k = keyOf(env.api({ action: 'f.st.bf.link', token: st, booking_id: bk('Guest Today').id }).url);
  // 12:00 IST on check-in day: today's order time (to 09:00) has ended, tomorrow's is open
  const v = env.api({ action: 'f.bf.menu', k });
  assert.deepEqual(v.mornings.map(m => [m.date, m.open]), [['2026-10-16', false], ['2026-10-17', true], ['2026-10-18', true]]);
  assert.equal(env.api({ action: 'f.bf.order', k, date: '2026-10-16', members: 2, items: ['poha'] }).code, 'too_late');
  assert.equal(env.api({ action: 'f.bf.order', k, date: '2026-10-17', members: 2, items: ['poha'] }).ok, true);
  env.clock.advance(21.5 * 3600e3);   // 09:30 IST on the 17th
  assert.equal(env.api({ action: 'f.bf.order', k, date: '2026-10-17', members: 3, items: ['poha'] }).code, 'too_late');
  assert.equal(env.api({ action: 'f.bf.menu.save', token: await env.login(), menu: { start: '09:00', end: '08:00', included: [{ en: 'Poha' }] } }).ok, false);
});
