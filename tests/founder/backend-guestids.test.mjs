// Guest ID check (FoGuestIds.gs): the caretaker sees the e-check-in IDs of his bookings, marks them, adds a missing one, records his check;
// Founder OS shows it on the booking. Real Apps Script code, in-memory Google. Sample data only (no real IDs).
// node --test tests/founder/
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv } from './gas-mock.mjs';

// mock clock: 2026-10-16 12:00 IST
const CHECKINS = [
  { 'Submitted at': '2026-10-01T10:00:00', Reference: 'ECI-G1', 'Booked through': 'Direct (WhatsApp / phone / website)', Villa: 'AP Suite', 'Check-in': '2026-10-16', 'Check-out': '2026-10-18', Adults: 3, 'Main guest': 'Sample Guest One', Mobile: '9000000031', 'Payment status': 'Fully paid', 'Total ₹': 8400, 'Amount paid ₹': 8400, 'Balance due ₹': 0, 'Paid through': 'UPI' },
  { 'Submitted at': '2026-10-01T10:00:00', Reference: 'ECI-G2', 'Booked through': 'Direct (WhatsApp / phone / website)', Villa: 'Villa Aranya', 'Check-in': '2026-10-17', 'Check-out': '2026-10-19', Adults: 4, 'Main guest': 'Sample Guest Two', Mobile: '9000000032', 'Payment status': 'Fully paid', 'Total ₹': 9000, 'Amount paid ₹': 9000, 'Balance due ₹': 0, 'Paid through': 'UPI' },
  { 'Submitted at': '2026-10-01T10:00:00', Reference: 'ECI-G3', 'Booked through': 'Direct (WhatsApp / phone / website)', Villa: 'Divinestay', 'Check-in': '2026-10-25', 'Check-out': '2026-10-27', Adults: 2, 'Main guest': 'Sample Guest Later', Mobile: '9000000033', 'Payment status': 'Fully paid', 'Total ₹': 5000, 'Amount paid ₹': 5000, 'Balance due ₹': 0, 'Paid through': 'UPI' },
];
const JPEG = '/9j/' + Buffer.from('sample id photo bytes').toString('base64');
const file = (name, type) => ({ data: 'sample ' + name, type, name, getBytes: () => [...Buffer.from('sample ' + name)] });

async function ready() {
  const env = makeEnv({ checkins: CHECKINS });
  // the e-check-in columns this feature reads (as in docs/echeckin-apps-script.gs)
  const sh = env.checkinSheet, extra = ['Other guests (name, age, gender, relation)', 'ID type', 'ID last 4', 'ID files (Drive)'], base = sh.getLastColumn();
  extra.forEach((h, i) => sh.set(1, base + 1 + i, h));
  [2, 3, 4].forEach((r, i) => { sh.set(r, base + 2, 'Aadhaar (masked)'); sh.set(r, base + 3, '0000'); });
  sh.set(2, base + 1, 'Sample Member A (30, Female, wife); Sample Member B (60, Male, father)');
  sh.set(2, base + 4, 'https://drive.google.com/drive/folders/SAMPLEFOLDER123');   // ECI-G1 sent files; ECI-G2 sent none
  env.files.set('E1', file('ECI-261001-AB12_ID-front_1_front.jpg', 'image/jpeg'));
  env.files.set('E2', file('ECI-261001-AB12_Other-adult-ID_2_member.jpg', 'image/jpeg'));
  env.files.set('E3', file('ECI-261001-AB12_Payment-screenshot_3_upi.jpg', 'image/jpeg'));   // not an ID: never listed
  env.fo.foSetup();
  const ft = await env.login();
  const save = l => env.api({ action: 'f.staffadmin.login.save', token: ft, login: l });
  assert.equal(save({ login_id: '9876543210', name: 'Mahesh', pin: '470215', lang: 'hi' }).ok, true);
  assert.equal(save({ login_id: '9876543211', name: 'Only Divine', pin: '470216', lang: 'hi', property_ids: ['divinestay'] }).ok, true);
  assert.equal(save({ login_id: '9123456780', name: 'Suresh', pin: '608213', lang: 'hi', role: 'manager', email: 'suresh@example.com', property_ids: ['villa-aranya', 'ap-suite'] }).ok, true);
  const st = env.api({ action: 'f.st.login', login_id: '9876543210', pin: '470215' }).token;
  const home = env.api({ action: 'f.st.home', token: st });
  const bk = n => home.bookings.find(b => b.guest === n);
  return { env, ft, st, home, bk, other: env.api({ action: 'f.st.login', login_id: '9876543211', pin: '470216' }).token, mgr: env.api({ action: 'f.st.login', login_id: '9123456780', pin: '608213' }).token };
}

test('caretaker sees the e-check-in IDs of his booking, opens and marks them; payment screenshots are not listed', async () => {
  const { env, ft, st, bk } = await ready();
  const b = bk('Sample Guest One');
  assert.deepEqual(b.ids, { eci: 1, staff: 0, bad: 0, check: null, need: 3, got: 2, left: 1 }, 'home card gets the ID summary, with IDs expected vs received (FoCheckinMail.gs)');
  assert.deepEqual(env.api({ action: 'f.st.ids.list', token: st, booking_id: b.id }).count, { need: 3, got: 2, left: 1 });
  assert.equal(bk('Sample Guest Two').ids.eci, 1);
  const l = env.api({ action: 'f.st.ids.list', token: st, booking_id: b.id });
  assert.equal(l.ok, true, l.error);
  assert.equal(l.checkins[0].ref, 'ECI-G1'); assert.match(l.checkins[0].members, /Sample Member A/); assert.equal(l.checkins[0].id_last4, '0000');
  assert.deepEqual(l.files.map(f => [f.source, f.label, f.side]), [['echeckin', 'id_front', 'front'], ['echeckin', 'other_ids', 'front']]);
  assert.ok(!JSON.stringify(l).includes('E1') && !JSON.stringify(l).includes('drive.google.com'), 'no Drive file ids or links reach the phone');
  const img = env.api({ action: 'f.st.ids.img', token: st, booking_id: b.id, key: l.files[0].key });
  assert.equal(img.ok, true, img.error); assert.match(img.image, /^data:image\/jpeg;base64,/);
  assert.equal(env.api({ action: 'f.st.ids.img', token: st, booking_id: b.id, key: 'G9-E3' }).code, 'not_found', 'only the booking\'s own ID files open');
  assert.ok(env.tab('Audit').some(a => a.action === 'guest_id_view' && /^staff:9876543210/.test(a.actor)), 'each view is audited');
  assert.equal(env.api({ action: 'f.st.ids.mark', token: st, booking_id: b.id, key: l.files[1].key, check: 'bad' }).code, 'note');
  assert.equal(env.api({ action: 'f.st.ids.mark', token: st, booking_id: b.id, key: l.files[1].key, check: 'bad', note: 'blurred' }).ok, true);
  assert.equal(env.api({ action: 'f.st.ids.mark', token: st, booking_id: b.id, key: l.files[0].key, check: 'ok' }).ok, true);
  const l2 = env.api({ action: 'f.st.ids.list', token: st, booking_id: b.id });
  assert.deepEqual(l2.files.map(f => f.check), ['ok', 'bad']); assert.equal(l2.files[1].note, 'blurred'); assert.equal(l2.files[1].check_by, 'Mahesh');
  assert.equal(env.api({ action: 'f.st.home', token: st }).bookings.find(x => x.id === b.id).ids.bad, 1);
  // Founder OS: the drawer shows the files and checks; managers+ open pictures
  const h = env.api({ action: 'f.booking.history', token: ft, booking_id: b.id });
  assert.equal(h.guest_ids.files.length, 2); assert.equal(h.guest_ids.can_view, true); assert.match(h.guest_ids.checkins[0].folder, /drive\.google\.com\/drive\/folders\/SAMPLEFOLDER123/);
  assert.equal(env.api({ action: 'f.ids.img', token: ft, booking_id: b.id, key: h.guest_ids.files[0].key }).ok, true);
  assert.ok(h.history.some(x => x.action === 'guest_id_not_clear'));
});

test('caretaker adds a missing ID: saved in Drive next to the e-check-in files, shown in Founder OS; his check is recorded', async () => {
  const { env, ft, st, bk } = await ready();
  const b = bk('Sample Guest Two');   // e-check-in with no files
  assert.deepEqual(env.api({ action: 'f.st.ids.list', token: st, booking_id: b.id }).files, []);
  assert.equal(env.api({ action: 'f.st.ids.upload', token: st, booking_id: b.id, who: '', image: JPEG }).code, 'who');
  assert.equal(env.api({ action: 'f.st.ids.upload', token: st, booking_id: b.id, who: 'Sample Guest Two', image: 'data:image/png;base64,AAAA' }).code, 'image');
  const n0 = env.files.size;
  const u = env.api({ action: 'f.st.ids.upload', token: st, booking_id: b.id, who: 'Sample Guest Two', side: 'front', id_type: 'Voter ID', image: 'data:image/jpeg;base64,' + JPEG, client_id: 'c1' });
  assert.equal(u.ok, true, u.error); assert.equal(env.files.size, n0 + 1);
  const saved = [...env.files.values()].pop(); assert.match(saved.name, /^ECI-G2_staff_Sample-Guest-Two_front_1\.jpg$/); assert.equal(saved.type, 'image/jpeg');
  assert.equal(env.api({ action: 'f.st.ids.upload', token: st, booking_id: b.id, who: 'Sample Guest Two', side: 'front', id_type: 'Voter ID', image: JPEG, client_id: 'c1' }).duplicate, true, 'a retry is not saved twice');
  assert.equal(env.files.size, n0 + 1);
  // the e-check-in row now points to the Drive sub-folder (it was empty)
  const sh = env.checkinSheet, col = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].indexOf('ID files (Drive)') + 1;
  assert.match(String(sh.getRange(3, col).getValue()), /drive\.google\.com/);
  const l = env.api({ action: 'f.st.ids.list', token: st, booking_id: b.id });
  assert.deepEqual(l.files.map(f => [f.source, f.who, f.id_type, f.added_by, f.check]), [['staff', 'Sample Guest Two', 'Voter ID', 'Mahesh', 'ok']]);
  // his check
  assert.equal(env.api({ action: 'f.st.ids.verify', token: st, booking_id: b.id, result: 'missing' }).code, 'note');
  const v = env.api({ action: 'f.st.ids.verify', token: st, booking_id: b.id, result: 'missing', note: 'Two adults still to give ID' });
  assert.equal(v.ok, true, v.error); assert.equal(v.check.result, 'missing'); assert.equal(v.check.files, 1);
  assert.ok(env.mails.some(m => /Guest IDs missing: Sample Guest Two/.test(m.subject)), 'founder told when IDs are missing');
  assert.equal(env.api({ action: 'f.st.ids.verify', token: st, booking_id: b.id, result: 'complete' }).ok, true);
  assert.equal(env.api({ action: 'f.st.home', token: st }).bookings.find(x => x.id === b.id).ids.check.result, 'complete');
  const h = env.api({ action: 'f.booking.history', token: ft, booking_id: b.id });
  assert.equal(h.guest_ids.files[0].source, 'staff'); assert.deepEqual(h.guest_ids.checks.map(c => c.result), ['missing', 'complete']);
  assert.ok(['guest_id_uploaded', 'guest_ids_missing', 'guest_ids_complete'].every(a => h.history.some(x => x.action === a)));
  assert.equal(env.api({ action: 'f.data', token: ft }).guest_id_checks[b.id].result, 'complete');
});

test('only his villas, only around the stay, never the surveillance login; viewers cannot open pictures', async () => {
  const { env, ft, st, other, mgr, bk, home } = await ready();
  const b = bk('Sample Guest One');
  assert.equal(env.api({ action: 'f.st.ids.list', token: other, booking_id: b.id }).code, 'not_found', 'a login for another villa');
  assert.equal(env.api({ action: 'f.st.ids.list', token: mgr, booking_id: b.id }).code, 'not_found', 'the surveillance role');
  assert.equal(env.api({ action: 'f.st.ids.upload', token: mgr, booking_id: b.id, who: 'x', image: JPEG }).code, 'not_found');
  assert.equal(env.api({ action: 'f.st.ids.list', booking_id: b.id }).auth, false, 'signed out');
  const later = home.bookings.find(x => x.guest === 'Sample Guest Later');
  if (later) { assert.equal(later.ids, undefined, 'no ID summary weeks before the stay'); assert.equal(env.api({ action: 'f.st.ids.list', token: st, booking_id: later.id }).code, 'not_found'); }
  env.setUserRole('viewer');
  const h = env.api({ action: 'f.booking.history', token: ft, booking_id: b.id });
  assert.equal(h.guest_ids.can_view, false); assert.equal(h.guest_ids.checkins[0].folder, '');
  assert.equal(env.api({ action: 'f.ids.img', token: ft, booking_id: b.id, key: h.guest_ids.files[0].key }).ok, false);
});
