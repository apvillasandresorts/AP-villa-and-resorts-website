// "Your stay is ready" guest email (FoStayReady.gs): timing around the arrival time, skips, content rules. Sample data only.
// node --test tests/founder/
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv } from './gas-mock.mjs';

const IST = (d, t) => Date.parse(d + 'T' + t + ':00+05:30');
const H = 3600000;

test('arrival time: accepts 24-hour, AM/PM and Sheets times; anything else is empty', () => {
  const { fo } = makeEnv({});
  assert.equal(fo.foSrTime_('14:00'), '14:00');
  assert.equal(fo.foSrTime_('2:30 PM'), '14:30');
  assert.equal(fo.foSrTime_('12:15 am'), '00:15');
  assert.equal(fo.foSrTime_(new Date(IST('1899-12-30', '09:45'))), '09:45');
  assert.equal(fo.foSrTime_(''), '');
  assert.equal(fo.foSrTime_('evening'), '');
  assert.equal(fo.foSrTime_('25:00'), '');
});

test('plan: 6 hours before, moved out of the night, 10:30 AM when no time was given', () => {
  const { fo } = makeEnv({});
  let p = fo.foSrPlan_('2027-01-15', '14:00');
  assert.equal(p.send, IST('2027-01-15', '08:00')); assert.equal(p.moved, ''); assert.equal(p.given, true);
  p = fo.foSrPlan_('2027-01-15', '');   // no time: check-in 10:30 → 04:30 is night → 7 AM (3.5 h before)
  assert.equal(p.time, '10:30'); assert.equal(p.given, false); assert.equal(p.send, IST('2027-01-15', '07:00')); assert.equal(p.moved, 'morning');
  p = fo.foSrPlan_('2027-01-15', '09:00');   // 03:00 → 7 AM is only 2 h before → 9 PM the evening before
  assert.equal(p.send, IST('2027-01-14', '21:00')); assert.equal(p.moved, 'evening before');
  p = fo.foSrPlan_('2027-01-15', '03:30');   // Bhasma Aarti arrivals: 21:30 the evening before, still daytime by our rule
  assert.equal(p.send, IST('2027-01-14', '21:30'));
  p = fo.foSrPlan_('2027-01-15', '05:00');   // 23:00 is night, 7 AM is after arrival → 9 PM the evening before
  assert.equal(p.send, IST('2027-01-14', '21:00'));
  p = fo.foSrPlan_('2027-01-15', '23:00');   // 17:00, daytime
  assert.equal(p.send, IST('2027-01-15', '17:00'));
});

function envWith(rows) {
  const env = makeEnv({});
  const sh = env.checkinSheet;
  ['Arrival time', 'Coming by', 'Vehicle'].forEach((t, i) => sh.set(1, 24 + i, t));
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  rows.forEach(c => sh.appendRow(head.map(h => (c[h] === undefined ? '' : c[h]))));
  env.fo.foSetup();   // Founder OS data sheet (the run keeps its log there)
  env.mails.length = 0;
  return env;
}
const guest = (o) => Object.assign({ 'Submitted at': '2027-01-10T10:00:00+05:30', Reference: 'ECI-1', 'Booked through': 'Direct (WhatsApp / phone / website)', Villa: 'Rudrangan Suites',
  'Check-in': '2027-01-15', 'Check-out': '2027-01-17', Adults: '4', Children: '1', 'Main guest': 'Sample Guest <i>', Email: 'guest@example.com', 'Arrival time': '14:00', 'Coming by': 'Train' }, o);
const at = (env, ms) => { env.clock.advance(ms - env.clock.now()); };

test('run: waits until 6 hours before, sends once, logs it, never twice', () => {
  const env = envWith([guest({})]);
  at(env, IST('2027-01-15', '07:45'));
  assert.match(env.fo.foSrRun_(env.clock.now()), /0 sent, 0 skipped, 1 waiting/);
  assert.equal(env.mails.length, 0);
  at(env, IST('2027-01-15', '08:05'));
  assert.match(env.fo.foSrRun_(env.clock.now()), /1 sent/);
  const m = env.mails.pop();
  assert.equal(m.to, 'guest@example.com'); assert.equal(m.name, 'AP Villas & Resorts'); assert.equal(m.replyTo, 'apvillasandresorts@gmail.com');
  assert.match(m.subject, /^Your stay is ready, Sample 🙏 Rudrangan Suites, 15 Jan · AP Villas & Resorts$/);
  at(env, IST('2027-01-15', '08:20'));
  assert.match(env.fo.foSrRun_(env.clock.now()), /0 sent/);
  assert.equal(env.mails.length, 0);
  const log = env.tab('StayReadyMails');
  assert.equal(log.length, 1); assert.equal(log[0].status, 'sent'); assert.equal(log[0].planned_at, '2027-01-15T08:00:00+05:30');
});

test('run: late check-in goes at the next run (after the welcome mail), never after arrival; skips', () => {
  const env = envWith([
    guest({ Reference: 'ECI-LATE', 'Submitted at': '2027-01-15T12:00:00+05:30' }),   // 2 h before a 14:00 arrival
    guest({ Reference: 'ECI-NOMAIL', Email: '', 'Main guest': 'No Mail' }),
    guest({ Reference: 'ECI-TEST', 'Main guest': 'TEST – please delete', Email: 'x@example.com' }),
    guest({ Reference: 'ECI-TWICE', Email: 'GUEST@example.com', 'Submitted at': '2027-01-10T09:00:00+05:30' }),   // same guest, same stay, filled twice
  ]);
  at(env, IST('2027-01-15', '12:05'));
  env.fo.foSrRun_(env.clock.now());
  assert.equal(env.mails.length, 1, 'the earlier form of the same guest');
  at(env, IST('2027-01-15', '12:15'));
  env.fo.foSrRun_(env.clock.now());
  assert.deepEqual(env.mails.map(m => m.to), ['GUEST@example.com']);
  const status = Object.fromEntries(env.tab('StayReadyMails').map(r => [r.ref, r.status + ' ' + r.detail]));
  assert.match(status['ECI-NOMAIL'], /skipped no email/);
  assert.match(status['ECI-TEST'], /skipped test guest/);
  assert.ok(/sent|already sent/.test(status['ECI-LATE']) && /sent|already sent/.test(status['ECI-TWICE']));
  assert.equal(env.mails.length, 1, 'one email per guest per stay');
});

test('run: nothing after the arrival time has passed', () => {
  const env = envWith([guest({ Reference: 'ECI-PAST', 'Submitted at': '2027-01-15T15:00:00+05:30' })]);
  at(env, IST('2027-01-15', '15:20'));
  env.fo.foSrRun_(env.clock.now());
  assert.equal(env.mails.length, 0);
  assert.match(env.tab('StayReadyMails')[0].detail, /after the arrival time/);
});

test('email: AP Villas template, personal to how they come, Ujjain tips, house rules worded as the owner set them', () => {
  const env = makeEnv({});
  const base = { ref: 'ECI-S', guest_name: '<b>Sam</b> Guest', email: 'g@example.com', villa: 'Rudrangan Suites', checkin_date: '2027-01-15', checkout_date: '2027-01-17', arrival_time: '09:00', adults: '2', children: '0' };
  const train = env.fo.foSrBuild_(Object.assign({}, base, { arrival_mode: 'Train' }), { now: IST('2027-01-14', '21:00') });
  assert.ok(train.html.includes('#1F4D3A') && train.html.includes('#B88A2C') && train.html.includes('logo-full-1200.png'), 'green, gold, logo');
  assert.ok(train.html.includes('Where devotion feels at home') && train.html.includes('&#10022;') && /linear-gradient\(135deg,#7A5518/.test(train.html), 'shared guest header with the gold frame');
  assert.match(env.fo.foGuestHeader_({ site: 'https://x.test', kicker: 'THE AP VILLAS JOURNAL' }), /THE AP VILLAS JOURNAL/);
  assert.ok(train.html.includes('&lt;b&gt;Sam&lt;/b&gt;') && !train.html.includes('<b>Sam'), 'escaped');
  assert.match(train.html, /tomorrow, Friday, 15 January/); assert.match(train.html, /9:00 AM/);
  assert.match(train.html, /Ujjain Junction/); assert.doesNotMatch(train.html, /Indore airport/);
  assert.match(train.html, /Arriving before 10:30 AM/);
  assert.match(train.html, /official website or at the temple counters/);
  assert.match(train.html, /Mobile phones are not allowed/);
  assert.match(train.html, /Winter mornings/);
  assert.match(train.html, /orders are taken from 7 AM to 9 AM/);
  assert.match(train.html, /available for in-house guests/);
  assert.match(train.html, /no smoking and no alcohol/);
  assert.match(train.html, /place_id:ChIJoURgpAh1YzkR-EA--R8-S4o/, 'Rudrangan map pin');
  assert.doesNotMatch(train.html + train.text, /free|complimentary|within 2 km/i);
  const car = env.fo.foSrBuild_(Object.assign({}, base, { arrival_mode: 'Own car', vehicle_number: 'MP 13 AB 1234', arrival_time: '15:00', checkin_date: '2027-05-10' }), { now: IST('2027-05-10', '09:00') });
  assert.match(car.html, /private parking is ready/); assert.match(car.html, /MP 13 AB 1234/); assert.match(car.html, /today, Monday, 10 May/);
  assert.doesNotMatch(car.html, /Arriving before 10:30/); assert.match(car.html, /very hot/);
  const fly = env.fo.foSrBuild_(Object.assign({}, base, { arrival_mode: 'Flight (Indore)', villa: 'AP Suite' }), { now: IST('2027-01-10', '09:00') });
  assert.match(fly.html, /Indore airport/); assert.match(fly.html, /send you the villa pin/); assert.doesNotMatch(fly.html, /tomorrow|today/);
  assert.match(fly.text, /Getting here\n- From Indore airport:/);
});

test('switch: FO_SR_OFF = 1 stops the run', () => {
  const env = envWith([guest({})]);
  env.props.set('FO_SR_OFF', '1');
  at(env, IST('2027-01-15', '08:05'));
  assert.equal(env.fo.foSrTick(), 'off');
  assert.equal(env.mails.length, 0);
});
