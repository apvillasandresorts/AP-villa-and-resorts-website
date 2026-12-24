// Staff portal (FoStaff.gs): caretaker sign-in, what staff may see, payments, photos + AI check, bills. Real Apps Script code, in-memory Google.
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
const JPEG = '/9j/' + Buffer.from('fake jpeg bytes for the mock').toString('base64');
async function ready(http) {
  const env = makeEnv({ checkins: CHECKINS, http }); env.fo.foSetup();
  const ft = await env.login();
  const r = env.api({ action: 'f.staffadmin.login.save', token: ft, login: { login_id: '98765 43210', name: 'Ramesh', pin: '470215', lang: 'hi' } });
  assert.equal(r.ok, true, r.error);
  return { env, ft };
}
const stLogin = (env, pin = '470215') => env.api({ action: 'f.st.login', login_id: '9876543210', pin });

test('staff sign in with mobile + PIN; wrong PINs pause the login and tell the founder; staff tokens never open founder routes', async () => {
  const { env, ft } = await ready();
  const ok = stLogin(env); assert.equal(ok.ok, true); assert.equal(ok.staff.name, 'Ramesh'); assert.equal(ok.staff.lang, 'hi');
  assert.ok(!JSON.stringify(env.tab('StaffLogins')).includes('470215'), 'PIN never stored in clear');
  // a staff token is not a founder session
  const f = env.api({ action: 'f.data', token: ok.token }); assert.equal(f.ok, false); assert.equal(f.auth, false);
  // and a founder token is not a staff session
  assert.equal(env.api({ action: 'f.st.home', token: ft }).auth, false);
  for (let i = 0; i < 5; i++) assert.equal(stLogin(env, '000000').code, 'bad');
  assert.equal(stLogin(env).code, 'locked');
  assert.ok(env.mails.some(m => /paused after wrong PINs/.test(m.subject)));
  env.clock.advance(16 * 60000);
  assert.equal(stLogin(env).ok, true);
  // weak PINs refused; a new PIN signs the old phone out
  assert.match(env.api({ action: 'f.staffadmin.login.save', token: await env.login(), login: { login_id: '9876543210', name: 'Ramesh', pin: '123456' } }).error, /harder to guess/);
  const tok = stLogin(env).token;
  assert.equal(env.api({ action: 'f.staffadmin.login.save', token: await env.login(), login: { login_id: '9876543210', name: 'Ramesh', pin: '582904' } }).ok, true);
  assert.equal(env.api({ action: 'f.st.home', token: tok }).auth, false);
});

test('home: bookings with only what to collect, phone from one day before check-in, places to photograph', async () => {
  const { env } = await ready();
  const t = stLogin(env).token, h = env.api({ action: 'f.st.home', token: t });
  assert.equal(h.ok, true, h.error); assert.equal(h.today, '2026-10-16');
  const by = n => h.bookings.find(b => b.guest === n);
  assert.deepEqual(by('Guest Tomorrow').collect, { state: 'due', amount: 5400 });
  assert.equal(by('Guest Tomorrow').phone, '9000000011', 'arrives tomorrow: number shown');
  assert.equal(by('Guest Later').phone, '', 'arrives in 9 days: no number yet');
  assert.equal(by('Guest Later').collect.state, 'online');
  assert.equal(by('Guest Today').collect.state, 'paid');
  const s = JSON.stringify(h);
  ['16500', '8400', '11600', 'gross', 'commission'].forEach(x => assert.ok(!s.includes(x), 'staff never see ' + x));
  assert.ok(h.places.some(p => p.key === 'rudrangan-suites|deluxe' && p.need.bathroom === 2));
  assert.equal(h.places.find(p => p.key === 'divinestay').need.room, 3);
});

test('mark arrived / left goes to booking history; collecting cash goes into Payments and never above what is due', async () => {
  const { env, ft } = await ready();
  const t = stLogin(env).token, b = env.api({ action: 'f.st.home', token: t }).bookings.find(x => x.guest === 'Guest Tomorrow');
  assert.equal(env.api({ action: 'f.st.mark', token: t, booking_id: b.id, what: 'arrived' }).ok, true);
  assert.equal(env.api({ action: 'f.st.home', token: t }).bookings.find(x => x.id === b.id).arrived !== '', true);
  assert.equal(env.api({ action: 'f.st.pay', token: t, booking_id: b.id, amount: 9000, method: 'cash' }).code, 'too_much');
  const p = env.api({ action: 'f.st.pay', token: t, booking_id: b.id, amount: 5400, method: 'upi', ref: 'UTR 123' });
  assert.equal(p.ok, true, p.error); assert.equal(p.collect.state, 'online');
  const pay = env.tab('Payments').find(x => x.payment_id === p.payment_id);
  assert.equal(pay.method, 'UPI'); assert.match(pay.created_by, /^staff:9876543210/);
  assert.equal(env.api({ action: 'f.st.pay', token: t, booking_id: b.id, amount: 10, method: 'cash' }).code, 'already_paid');
  assert.ok(env.mails.some(m => /Staff collected ₹5,400/.test(m.subject)));
  const hist = env.api({ action: 'f.booking.history', token: ft, booking_id: b.id }).history.map(x => x.action);
  assert.ok(hist.includes('staff_arrived') && hist.includes('payment'));
});

test('photos: saved to Drive and checked by AI (Gemini), not-clean alerts the founder; without a key the staff choose the area', async () => {
  const http = r => /generativelanguage/.test(r.url)
    ? { code: 200, body: JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"area":"kitchen","clean":"not_clean","confidence":82,"issues_en":["dishes in sink"],"issues_hi":["सिंक में बर्तन"]}' }] } }] }) }
    : { code: 404, body: '' };
  const { env, ft } = await ready(http);
  const t = stLogin(env).token;
  assert.equal(env.api({ action: 'f.st.photo', token: t, place: 'ap-suite', image: JPEG }).ok, true, 'works with no key');
  const p0 = env.tab('StaffPhotos')[0]; assert.equal(p0.area, 'unknown'); assert.equal(p0.clean, 'unchecked');
  assert.equal(env.api({ action: 'f.st.photo.area', token: t, photo_id: p0.photo_id, area: 'bathroom' }).photo.area, 'bathroom');
  env.props.set('GEMINI_API_KEY', 'test-key');
  const r = env.api({ action: 'f.st.photo', token: t, place: 'rudrangan-suites|classic', image: JPEG });
  assert.equal(r.ok, true, r.error); assert.equal(r.photo.area, 'kitchen'); assert.equal(r.photo.clean, 'not_clean'); assert.equal(r.photo.note_hi, 'सिंक में बर्तन');
  assert.ok(env.mails.some(m => /does not look clean/.test(m.subject)));
  assert.equal(env.api({ action: 'f.st.photo', token: t, place: 'nowhere', image: JPEG }).code, 'place');
  assert.equal(env.api({ action: 'f.st.photo', token: t, place: 'ap-suite', image: 'not a jpeg' }).code, 'image');
  // founder review + settings
  const adm = env.api({ action: 'f.staffadmin.get', token: ft });
  assert.equal(adm.photos.length, 2); assert.ok(adm.photos[0].file_id);
  assert.equal(env.api({ action: 'f.staffadmin.photo.review', token: ft, photo_id: r.photo.photo_id, review: 'redo', note: 'Wash the dishes' }).photo.review, 'redo');
  assert.equal(env.api({ action: 'f.st.home', token: t }).photos.find(x => x.photo_id === r.photo.photo_id).review, 'redo');
  env.api({ action: 'f.staffadmin.settings', token: ft, ai: 'off', areas: { 'ap-suite': { room: 2, bathroom: 2, kitchen: 0 } } });
  assert.equal(env.api({ action: 'f.st.home', token: t }).places.find(p => p.key === 'ap-suite').need.bathroom, 2);
});

test('bills: numbered E-0001…, a double tap saves once, villa-bill amounts show as due on the stay and can be collected', async () => {
  const { env } = await ready();
  const t = stLogin(env).token, b = env.api({ action: 'f.st.home', token: t }).bookings.find(x => x.guest === 'Guest Today');
  const bill = { booking_id: b.id, items: [{ name: 'Indori Poha', qty: 2, rate: 75 }, { name: 'Masala Chai', qty: 3, rate: 39 }], discount: 10, payment: 'villa', categories: ['dining'], client_id: 'abc-1' };
  const r = env.api({ action: 'f.st.bill.save', token: t, bill });
  assert.equal(r.ok, true, r.error); assert.equal(r.bill.bill_no, 'E-0001'); assert.equal(r.bill.total, 257); assert.equal(r.bill.status, 'due');
  assert.equal(r.bill.phone, '9000000013', 'guest in house: number on the bill');
  assert.equal(env.api({ action: 'f.st.bill.save', token: t, bill }).bill.bill_no, 'E-0001', 'same client id = same bill');
  assert.equal(env.api({ action: 'f.st.home', token: t }).bookings.find(x => x.id === b.id).bills_due, 257);
  assert.equal(env.api({ action: 'f.st.bill.save', token: t, bill: { place: 'ap-suite', guest_name: 'Walk-in', items: [{ name: 'Thali', qty: 1, rate: 225 }], payment: 'cash' } }).bill.bill_no, 'E-0002');
  assert.equal(env.api({ action: 'f.st.bill.save', token: t, bill: { place: 'ap-suite', guest_name: 'X', items: [{ name: 'Thali', qty: 1, rate: 225 }], payment: 'villa' } }).code, 'villa_needs_booking');
  assert.equal(env.api({ action: 'f.st.pay', token: t, kind: 'bill', bill_id: r.bill.bill_id, amount: 100, method: 'cash' }).code, 'bill_amount');
  assert.equal(env.api({ action: 'f.st.pay', token: t, kind: 'bill', bill_id: r.bill.bill_id, amount: 257, method: 'cash' }).bill.status, 'paid');
  assert.equal(env.api({ action: 'f.st.home', token: t }).bookings.find(x => x.id === b.id).bills_due, 0);
});

test('daily review: score per villa from the AI checks, what to fix, saved and emailed once in the evening; unread photos re-checked', async () => {
  let reply = '{"area":"bathroom","clean":"clean","score":95,"confidence":90,"issues_en":[],"issues_hi":[]}';
  const http = r => /generativelanguage/.test(r.url) ? { code: 200, body: JSON.stringify({ candidates: [{ content: { parts: [{ text: reply }] } }] }) } : { code: 404, body: '' };
  const { env, ft } = await ready(http);
  const t = stLogin(env).token;
  // no key yet: photo saved unchecked; the hourly job re-checks it once a key exists
  env.api({ action: 'f.st.photo', token: t, place: 'ap-suite', image: JPEG, area: 'bathroom' });
  env.props.set('GEMINI_API_KEY', 'k');
  env.fo.foStaffHourly_();
  const p0 = env.tab('StaffPhotos')[0]; assert.equal(p0.clean, 'clean'); assert.equal(p0.score, '95');
  reply = '{"area":"kitchen","clean":"not_clean","score":30,"confidence":80,"issues_en":["dishes in sink"],"issues_hi":["सिंक में बर्तन"]}';
  env.api({ action: 'f.st.photo', token: t, place: 'ap-suite', image: JPEG });
  const rev = env.api({ action: 'f.st.home', token: t }).review.places.find(p => p.key === 'ap-suite');
  assert.equal(rev.status, 'issues'); assert.equal(rev.issues[0].note_hi, 'सिंक में बर्तन'); assert.deepEqual(rev.missing, ['2 rooms']);
  assert.equal(rev.score, Math.round(100 * (0.95 + 0.3) / 4));
  // a later clean kitchen photo fixes the problem
  reply = '{"area":"kitchen","clean":"clean","score":92,"confidence":85,"issues_en":[],"issues_hi":[]}';
  env.api({ action: 'f.st.photo', token: t, place: 'ap-suite', image: JPEG });
  assert.equal(env.api({ action: 'f.staffadmin.get', token: ft }).review.places.find(p => p.key === 'ap-suite').issues.length, 0);
  // evening: saved once, emailed once (mock clock is 12:00 IST; report hour 19 → move 8 hours)
  assert.equal(env.fo.foStaffHourly_(), '');
  env.clock.advance(8 * 3600e3);
  assert.match(env.fo.foStaffHourly_(), /review 2026-10-16 saved/);
  assert.equal(env.fo.foStaffHourly_(), '');
  assert.ok(env.tab('StaffReviews').length >= 7);
  assert.equal(env.mails.filter(m => /^Cleaning review/.test(m.subject)).length, 1);
  assert.match(env.mails.find(m => /^Cleaning review/.test(m.subject)).body, /AP Suite: \d+\/100/);
});

test('staff email: morning brief in Hindi, review form link at checkout; guest review feeds the relationship score; problems reach the founder', async () => {
  const { env, ft } = await ready();
  assert.equal(env.api({ action: 'f.staffadmin.login.save', token: ft, login: { login_id: '9876543210', name: 'Ramesh', email: 'caretaker@example.com' } }).ok, true);
  const t = stLogin(env).token, b = env.api({ action: 'f.st.home', token: t }).bookings.find(x => x.guest === 'Guest Today');
  // morning brief (mock clock 12:00 IST is past 08:00 but the window is 08–12: move back 2 hours)
  env.clock.advance(-3 * 3600e3);
  env.fo.foStaffHourly_();
  const brief = env.mails.find(m => m.to === 'caretaker@example.com' && /आज का काम/.test(m.subject));
  assert.ok(brief, 'Hindi brief sent'); assert.match(brief.body, /गेस्ट .* · विला अरण्य/, 'names in Devanagari for a Hindi login'); assert.match(brief.body, /नमस्ते रमेश जी/); assert.match(brief.body, /कल आने वाले मेहमान/); assert.ok(!/16500|11600|8400/.test(brief.body), 'no totals');
  env.clock.advance(3 * 3600e3);
  // checkout → review link by email → review saved → relationship
  env.clock.advance(2 * 86400e3);
  const t2 = stLogin(env).token;
  assert.equal(env.api({ action: 'f.st.mark', token: t2, booking_id: b.id, what: 'arrived' }).ok, true);
  assert.equal(env.api({ action: 'f.st.mark', token: t2, booking_id: b.id, what: 'left' }).ok, true);
  assert.ok(env.mails.some(m => m.to === 'caretaker@example.com' && /staff\/#review=/.test(m.body)));
  const r = env.api({ action: 'f.st.review', token: t2, booking_id: b.id, review: { rating: 5, behaviour: 'good', room_left: 'clean', damage: 'none', keys: 'yes', would_host: 'yes', return_hint: 'yes', note: 'Very polite family' } });
  assert.equal(r.ok, true, r.error);
  const ft2 = await env.login();   // the founder's session from two days ago has ended
  const adm = env.api({ action: 'f.staffadmin.get', token: ft2 });
  const rel = adm.relationships.find(x => x.name === 'Guest Today');
  assert.ok(rel.score >= 75, 'score ' + rel.score); assert.equal(rel.label, 'Loyal / VIP'); assert.ok(rel.return_chance > 50);
  assert.equal(env.api({ action: 'f.st.home', token: t2 }).bookings.find(x => x.id === b.id).reviewed, true);
  // a bad review marks do-not-rebook
  env.api({ action: 'f.st.review', token: t2, booking_id: b.id, review: { rating: 1, would_host: 'no', rules: ['smoking'], damage: 'major', damage_note: 'broken lamp' } });
  const rel2 = env.api({ action: 'f.staffadmin.get', token: ft2 }).relationships.find(x => x.name === 'Guest Today');
  assert.equal(rel2.label, 'Do not rebook'); assert.ok(env.mails.some(m => /needs your attention/.test(m.subject)));
  // problem report
  const iss = env.api({ action: 'f.st.issue', token: t2, place: 'ap-suite', text: 'Geyser not heating', urgent: true });
  assert.equal(iss.ok, true); assert.ok(env.mails.some(m => /URGENT Problem at AP Suite/.test(m.subject)));
  assert.equal(env.api({ action: 'f.st.home', token: t2 }).issues.length, 1);
  env.api({ action: 'f.staffadmin.issue.resolve', token: ft2, issue_id: iss.issue.issue_id, note: 'Element replaced' });
  assert.equal(env.api({ action: 'f.st.home', token: t2 }).issues.length, 0);
});

test('AI check v2: items in place, damage opens a problem, a borderline answer gets a second opinion, the standard photo is compared, reused and old photos are flagged', async () => {
  let gem = '{"area":"bathroom","clean":"clean","score":70,"confidence":55,"checks":{"towels_fresh":"yes","toiletries":"no","toilet_clean":"yes","bed_made":"na"},"damage":"minor","damage_en":"cracked tile","damage_hi":"टूटी टाइल","left_items":"no","issues_en":["refill soap"],"issues_hi":["साबुन भरें"]}';
  let groq = '{"area":"bathroom","clean":"not_clean","score":40,"confidence":80,"checks":{"towels_fresh":"no"},"damage":"none","issues_en":["hair in basin"],"issues_hi":["बेसिन में बाल"]}';
  let cmp = '{"same_place":"yes","match":40,"diff_en":["towels not folded"],"diff_hi":["तौलिये मोड़ें"]}';
  const http = r => {
    const body = JSON.parse(r.payload || '{}'), two = JSON.stringify(body).split('image').length > 3;
    if (/generativelanguage/.test(r.url)) return { code: 200, body: JSON.stringify({ candidates: [{ content: { parts: [{ text: /compare two/.test(JSON.stringify(body)) ? cmp : gem }] } }] }) };
    if (/groq/.test(r.url)) return { code: 200, body: JSON.stringify({ choices: [{ message: { content: two && /compare two/.test(JSON.stringify(body)) ? cmp : groq } }] }) };
    return { code: 404, body: '' };
  };
  const { env, ft } = await ready(http);
  env.props.set('GEMINI_API_KEY', 'g'); env.props.set('GROQ_API_KEY', 'q');
  const t = stLogin(env).token;
  const r = env.api({ action: 'f.st.photo', token: t, place: 'ap-suite', image: JPEG, hash: 'ffff0000ffff0000', age: 1, name: 'IMG_1.jpg', size: 245000, client_time: '2026-10-16T06:20:00.000Z' });
  assert.equal(r.ok, true, r.error);
  const p = r.photo;
  assert.equal(p.second, true, 'borderline score → second opinion');
  assert.equal(p.clean, 'not_clean', 'a confident not-clean wins');
  assert.equal(p.score, 55);
  assert.match(p.checks, /towels_fresh:n/); assert.match(p.checks, /toiletries:n/); assert.doesNotMatch(p.checks, /bed_made/);
  assert.match(p.note_hi, /साबुन भरें/); assert.match(p.note_hi, /बेसिन में बाल/);
  assert.match(p.damage, /^minor: cracked tile/);
  const iss = env.tab('StaffIssues'); assert.equal(iss.length, 1); assert.equal(iss[0].severity, 'medium'); assert.match(iss[0].text, /cracked tile/);
  const row = env.tab('StaffPhotos')[0]; assert.equal(row.orig_name, 'IMG_1.jpg'); assert.equal(row.client_time, '2026-10-16T06:20:00.000Z');
  // the owner sets it as the standard bathroom photo; the next one is compared with it
  assert.equal(env.api({ action: 'f.staffadmin.photo.ref', token: ft, photo_id: p.photo_id }).photo.ref, true);
  gem = '{"area":"bathroom","clean":"clean","score":95,"confidence":95,"checks":{},"damage":"none","left_items":"yes","issues_en":[],"issues_hi":[]}';
  const r2 = env.api({ action: 'f.st.photo', token: t, place: 'ap-suite', image: JPEG, hash: '0000ffff0000ffff', age: 2 }).photo;
  assert.equal(r2.second, false, 'confident and clear → one AI');
  assert.equal(r2.match, 40); assert.equal(r2.score, Math.round(0.7 * 95 + 0.3 * 40)); assert.equal(r2.clean, 'not_clean', 'far from the standard');
  assert.match(r2.note_hi, /तौलिये मोड़ें/);
  assert.ok(env.mails.some(m => /belongings may be left/.test(m.subject)));
  // the same photo again (fingerprint within 3 bits) and an old gallery photo are flagged and count little
  const r3 = env.api({ action: 'f.st.photo', token: t, place: 'ap-suite', image: JPEG, hash: 'ffff0000ffff0001', age: 1 }).photo;
  assert.match(r3.flags, /dup/); assert.equal(r3.dup_of, p.photo_id);
  const r4 = env.api({ action: 'f.st.photo', token: t, place: 'ap-suite', image: JPEG, hash: '123456789abcdef0', age: 2000 }).photo;
  assert.match(r4.flags, /old/);
  assert.ok(env.mails.some(m => /looks repeated/.test(m.subject)));
  const rev = env.api({ action: 'f.staffadmin.get', token: ft }).review.places.find(x => x.key === 'ap-suite');
  assert.equal(rev.flagged, 2); assert.match(rev.issues.find(i => i.area === 'bathroom').note_en, /old photo/);
  assert.ok(rev.items_missing.indexOf('soap & toiletries') >= 0);
});

test('inspections: missing photos block it, one submission per place, the owner approves or asks for a correction (new revision); a critical problem keeps a villa from guest-ready', async () => {
  const http = r => /generativelanguage/.test(r.url) ? { code: 200, body: JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"area":"room","clean":"clean","score":92,"confidence":90,"checks":{},"damage":"none","issues_en":[],"issues_hi":[]}' }] } }] }) } : { code: 404, body: '' };
  const { env, ft } = await ready(http);
  env.props.set('GEMINI_API_KEY', 'g');
  env.api({ action: 'f.staffadmin.settings', token: ft, areas: { 'villa-aranya': { room: 1, bathroom: 0, kitchen: 0 } } });
  const t = stLogin(env).token;
  const miss = env.api({ action: 'f.st.inspect', token: t, place: 'villa-aranya' });
  assert.equal(miss.code, 'missing'); assert.deepEqual(miss.missing, ['1 room']);
  env.api({ action: 'f.st.photo', token: t, place: 'villa-aranya', image: JPEG });
  const s1 = env.api({ action: 'f.st.inspect', token: t, place: 'villa-aranya' });
  assert.equal(s1.ok, true, s1.error); assert.equal(s1.inspection.status, 'submitted'); assert.equal(s1.inspection.revision, 1); assert.equal(s1.inspection.arrival, '2026-10-16');
  assert.equal(env.api({ action: 'f.st.inspect', token: t, place: 'villa-aranya' }).already, true, 'a double tap does not submit twice');
  assert.equal(env.tab('StaffInspections').length, 1);
  assert.ok(env.mails.some(m => /Cleaning done at Villa Aranya/.test(m.subject)));
  let rd = env.api({ action: 'f.st.home', token: t }).readiness.find(x => x.key === 'villa-aranya'); assert.equal(rd.status, 'awaiting');
  assert.match(env.api({ action: 'f.staffadmin.inspect.decide', token: ft, insp_id: s1.inspection.insp_id, decision: 'correction' }).error, /what needs to be corrected/);
  const c = env.api({ action: 'f.staffadmin.inspect.decide', token: ft, insp_id: s1.inspection.insp_id, decision: 'correction', note: 'Pillows not arranged', areas: ['room'] });
  assert.equal(c.inspection.status, 'correction');
  rd = env.api({ action: 'f.st.home', token: t }).readiness.find(x => x.key === 'villa-aranya'); assert.equal(rd.status, 'correction'); assert.equal(rd.note, 'Pillows not arranged');
  assert.equal(env.tab('StaffPhotos')[0].review, 'redo', 'only the named area reopens');
  env.api({ action: 'f.st.photo', token: t, place: 'villa-aranya', image: JPEG });
  const s2 = env.api({ action: 'f.st.inspect', token: t, place: 'villa-aranya' });
  assert.equal(s2.inspection.revision, 2); assert.equal(s2.inspection.prev_id, s1.inspection.insp_id);
  assert.equal(env.tab('StaffInspections').length, 2, 'the first submission is kept');
  assert.equal(env.api({ action: 'f.staffadmin.inspect.decide', token: ft, insp_id: s2.inspection.insp_id, decision: 'approve' }).inspection.status, 'approved');
  assert.equal(env.api({ action: 'f.st.home', token: t }).readiness.find(x => x.key === 'villa-aranya').status, 'guest_ready');
  // a critical problem: maintenance required, though the cleaning stays approved
  const iss = env.api({ action: 'f.st.issue', token: t, place: 'villa-aranya', text: 'Gas leak smell in kitchen', severity: 'critical', category: 'appliance' });
  assert.equal(iss.issue.severity, 'critical');
  assert.ok(env.mails.some(m => /CRITICAL: not guest-ready/.test(m.subject)));
  rd = env.api({ action: 'f.staffadmin.get', token: ft }).readiness.find(x => x.key === 'villa-aranya');
  assert.equal(rd.status, 'maintenance'); assert.equal(rd.cleaning, 'approved');
  env.api({ action: 'f.staffadmin.issue.resolve', token: ft, issue_id: iss.issue.issue_id, note: 'fixed' });
  const adm = env.api({ action: 'f.staffadmin.get', token: ft });
  assert.equal(adm.readiness.find(x => x.key === 'villa-aranya').status, 'guest_ready');
  const sc = adm.scorecards.find(x => x.name === 'Ramesh');
  assert.equal(sc.inspections, 2); assert.equal(sc.first_time, 0); assert.equal(sc.corrections, 1); assert.equal(sc.reported, 1); assert.equal(sc.on_time, 100);
  assert.ok(env.api({ action: 'f.staffadmin.photo.img', token: ft, photo_id: env.tab('StaffPhotos')[0].photo_id }).image.indexOf('data:image/jpeg;base64,') === 0);
});


test('check-out with the time the guest left and the guest review in one step; a check-out after 10:00 is late and marked as a broken rule', async () => {
  const { env, ft } = await ready();
  const t = stLogin(env).token;
  const b = env.api({ action: 'f.st.home', token: t }).bookings.find(x => x.guest === 'Guest Today');
  env.api({ action: 'f.st.mark', token: t, booking_id: b.id, what: 'arrived', time: '11:45' });
  let h = env.api({ action: 'f.st.home', token: t }).bookings.find(x => x.id === b.id);
  assert.equal(h.arrived, '2026-10-16T11:45:00+05:30', 'the time the staff gave, not the time they pressed');
  assert.equal(env.api({ action: 'f.st.mark', token: t, booking_id: b.id, what: 'left', time: '18:00' }).code, 'future', 'no future time (clock is 12:00)');
  assert.equal(env.api({ action: 'f.st.mark', token: t, booking_id: b.id, what: 'left', time: '9.30' }).code, 'time');
  assert.equal(env.api({ action: 'f.st.checkout', token: t, booking_id: b.id, time: '11:50', review: {} }).code, 'rating', 'no stars: nothing saved');
  assert.equal(env.tab('History').filter(r => r.action === 'staff_left').length, 0);
  // the checkout day: 2 days later, at 12:00 → a check-out at 11:20 is late (check-out time 9:30)
  env.clock.advance(2 * 86400000);
  const t2 = stLogin(env).token, sent = env.mails.length;
  const r = env.api({ action: 'f.st.checkout', token: t2, booking_id: b.id, time: '11:20', review: { rating: 4, behaviour: 'good', room_left: 'clean', keys: 'yes', would_host: 'yes', return_hint: 'maybe' } });
  assert.equal(r.ok, true, r.error); assert.equal(r.late, true); assert.equal(r.at, '2026-10-18T11:20:00+05:30');
  const gr = env.tab('GuestReviews')[0];
  assert.equal(gr.checkout_at, '2026-10-18T11:20:00+05:30'); assert.equal(gr.late_checkout, 'yes'); assert.match(gr.rules, /late_checkout/);
  assert.ok(env.mails.slice(sent).some(m => /LATE check-out 11:20/.test(m.subject)), 'the founder hears about the late check-out');
  assert.ok(!env.mails.slice(sent).some(m => /रिव्यू दें|Review the guest/.test(m.subject)), 'no review form email: the review was given at check-out');
  // a check-out by 10:00 is on time
  const ft2 = await env.login(); void ft2;
  assert.equal(env.fo.foStaffMarkAt_({ time: '09:55' }, { checkout: '2026-10-18' }, 'left').late, false);
  assert.equal(env.fo.foStaffMarkAt_({ time: '10:05' }, { checkout: '2026-10-18' }, 'left').late, true);
  assert.equal(env.fo.foStaffMarkAt_({ time: '08:00' }, { checkout: '2026-10-17' }, 'left').late, true, 'a day after the check-out date');
});

test('Hindi names: the staff app and the server spell names the same way', async () => {
  const fs = await import('node:fs');
  const cut = t => t.slice(t.indexOf('// HINDI-NAMES:START'), t.indexOf('// HINDI-NAMES:END'));
  const app = cut(fs.readFileSync(new URL('../../staff/hindi-names.js', import.meta.url), 'utf8')), gs = cut(fs.readFileSync(new URL('../../docs/founder-os/FoStaff.gs', import.meta.url), 'utf8'));
  assert.ok(app.length > 1000); assert.equal(gs, app, 'copy staff/hindi-names.js into FoStaff.gs between the markers');
  const { env } = await ready();
  const h = env.fo.apHindiName;
  assert.equal(h('Rudrangan Suites · Classic Suite'), 'रुद्रांगन सूट्स · क्लासिक सूट');
  assert.equal(h('Direct · WhatsApp'), 'सीधी · व्हाट्सऐप');
  assert.equal(h('Mahesh Kumar'), 'महेश कुमार'); assert.equal(h('Sharma'), 'शर्मा'); assert.equal(h('Shankar'), 'शंकर'); assert.equal(h('Jitendra'), 'जितेंद्र');
  assert.equal(h('Booking.com'), 'बुकिंग.कॉम'); assert.match(h('Room 2'), / 2$/, 'digits stay');
  assert.equal(h('पहले से हिन्दी'), 'पहले से हिन्दी');
});
