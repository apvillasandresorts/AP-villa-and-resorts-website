// AP Channel Manager over a channel manager API (docs/founder-os/FoChannelApi.gs) on the Apps Script mock: config without secrets,
// API channels skipped by the browser agent, per-channel prices, dry run sends nothing, suites' units from allotments, reservations
// with the channel's commission into the ledger, the push webhook token, a refused credential pauses the channel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv } from './gas-mock.mjs';

const CHECKINS = [
  { 'Submitted at': '2026-10-10T10:00:00', Reference: 'ECI-R1', 'Booked through': 'Direct (WhatsApp / phone / website)', Villa: 'Rudrangan Suites', 'Check-in': '2026-10-24', 'Check-out': '2026-10-26', Adults: 4, 'Main guest': 'Guest One', Mobile: '9000000001', 'Total ₹': 11000 },
];
const ROOMS = { 'ap-suite': [{ room: 'APS', plan: 'APS-EP', plans: { booking: 'APS-BDC' } }],
  'rudrangan-suites': [{ unit: 'classic', room: 'RC', plan: 'RC-EP', factor: 1 }, { unit: 'deluxe', room: 'RD', plan: 'RD-EP', factor: 1.2 }, { unit: 'supreme', room: 'RS', plan: 'RS-EP', factor: 1.8 }] };

async function ready(handler) {
  const env = makeEnv({ checkins: CHECKINS, http: r => (handler ? handler(r) : { code: 200, body: JSON.stringify({ success: true, message: 'ok' }) }) });
  env.fo.foSetup(); const token = await env.login();
  const save = api => env.api({ action: 'f.cm.api.save', token, api });
  return { env, token, save };
}
async function connected(handler, extra) {
  const x = await ready(handler);
  const r = x.save(Object.assign({ provider: 'aiosell', hotel_code: 'AP-HOTEL', partner: 'apvillas-pms', auth: 'bearer', secret: 'top-secret-credential', on: { booking: true, airbnb: true, mmt: true }, rooms: ROOMS }, extra || {}));
  assert.equal(r.ok, true, r.error);
  ['booking', 'airbnb', 'mmt'].forEach(c => x.env.api({ action: 'f.cm.settings.set', token: x.token, settings: { channel: c, dry_run: false } }));
  x.env.net.calls.length = 0;
  return x;
}
const jobsOf = env => env.tab('ChannelJobs');
const sent = env => env.net.calls.filter(c => /aiosell/.test(c.url)).map(c => ({ url: c.url, body: JSON.parse(c.payload), headers: c.headers }));

test('config: saved without echoing the credential; bad codes and non-https addresses refused; only the founder', async () => {
  const { env, token, save } = await ready();
  const r = save({ provider: 'aiosell', hotel_code: 'AP-HOTEL', partner: 'apvillas-pms', auth: 'bearer', secret: 'top-secret-credential', on: { booking: true }, rooms: ROOMS });
  assert.equal(r.ok, true, r.error); assert.equal(r.api.secret_set, true); assert.equal(r.api.ready, true); assert.equal(r.api.active, true);
  assert.ok(!JSON.stringify(r).includes('top-secret-credential'), 'credential never sent back');
  assert.ok(!JSON.stringify(env.api({ action: 'f.cm.api.get', token })).includes('top-secret-credential'));
  assert.equal(r.api.rooms['rudrangan-suites'].length, 3);
  assert.match(save({ hotel_code: 'bad code!' }).error, /Hotel code/);
  assert.match(save({ base: 'http://evil.example' }).error, /https/);
  assert.ok(!JSON.stringify(env.api({ action: 'f.cm.bundle', token }) || {}).includes('top-secret-credential'));
  env.setUserRole('manager');
  assert.match(env.api({ action: 'f.cm.api.save', token, api: { on: { airbnb: true } } }).error, /role/);
});

test('prices: approved jobs go out per channel with the credential; the browser agent never gets them; accepted = done', async () => {
  const { env, token } = await connected();
  const key = env.api({ action: 'f.cm.agent.key', token }).key;
  const r = env.api({ action: 'f.cm.jobs.propose', token, manual: { villa: 'ap-suite', from: '2026-10-21', to: '2026-10-22', type: 'rate', value: 4000, channels: ['booking', 'airbnb'] }, approve: true });
  assert.equal(r.result.created.length, 2, JSON.stringify(r.result));
  assert.equal(env.api({ action: 'agent.pull', agent_key: key, agent_id: 'mac' }).jobs.length, 0, 'API channels are not handed to the browser agent');
  const out = env.fo.foCxSend_(); assert.equal(out.sent, 2, JSON.stringify(out));
  const calls = sent(env); assert.equal(calls.length, 2);
  calls.forEach(c => { assert.match(c.url, /\/update-rates\/apvillas-pms$/); assert.equal(c.headers.Authorization, 'Bearer top-secret-credential'); assert.equal(c.body.hotelCode, 'AP-HOTEL'); });
  const bdc = calls.find(c => c.body.toChannels[0] === 'booking.com'), abb = calls.find(c => c.body.toChannels[0] === 'airbnb');
  assert.equal(bdc.body.updates[0].rates[0].rateplanCode, 'APS-BDC', 'channel-specific rate plan');
  assert.equal(abb.body.updates[0].rates[0].rateplanCode, 'APS-EP');
  assert.deepEqual([bdc.body.updates[0].startDate, bdc.body.updates[0].endDate], ['2026-10-21', '2026-10-22']);
  assert.ok(jobsOf(env).every(j => j.state === 'done' && /Accepted by Aiosell/.test(j.message)));
  assert.equal(Number(env.tab('ChannelState').find(s => s.channel === 'booking' && s.date === '2026-10-21').rate), bdc.body.updates[0].rates[0].rate);
});

test('dry run: the call is prepared and logged, nothing is sent; proposed jobs wait for approval', async () => {
  const { env, token } = await connected();
  env.api({ action: 'f.cm.settings.set', token, settings: { channel: 'airbnb', dry_run: true } });
  env.api({ action: 'f.cm.jobs.propose', token, manual: { villa: 'ap-suite', from: '2026-10-21', to: '2026-10-21', type: 'rate', value: 4000, channels: ['airbnb'] }, approve: true });
  env.api({ action: 'f.cm.jobs.propose', token, manual: { villa: 'ap-suite', from: '2026-10-23', to: '2026-10-23', type: 'rate', value: 4000, channels: ['booking'] } });   // not approved
  const out = env.fo.foCxSend_(); assert.deepEqual([out.sent, out.dry], [0, 1]);
  assert.equal(sent(env).length, 0);
  const j = jobsOf(env); assert.ok(j.some(x => x.channel === 'airbnb' && x.read_back === 'dry_run' && /prepared, not sent/.test(x.message)));
  assert.ok(j.some(x => x.channel === 'booking' && x.state === 'proposed'));
});

test('closures and restrictions go per channel as stop-sell / min stay; a villa without a mapping fails with a clear reason', async () => {
  const { env, token } = await connected();
  env.api({ action: 'f.cm.jobs.propose', token, manual: { villa: 'ap-suite', from: '2026-11-03', to: '2026-11-04', type: 'close', channels: ['mmt'] }, approve: true });
  env.api({ action: 'f.cm.jobs.propose', token, manual: { villa: 'ap-suite', from: '2026-12-30', to: '2027-01-01', type: 'min_stay', value: 2, channels: ['airbnb'] }, approve: true });
  env.api({ action: 'f.cm.jobs.propose', token, manual: { villa: 'om-shanti-stay', from: '2026-11-03', to: '2026-11-03', type: 'close', channels: ['mmt'] }, approve: true });
  env.fo.foCxSend_();
  const calls = sent(env); assert.equal(calls.length, 2);
  const close = calls.find(c => c.body.toChannels[0] === 'makemytrip'), ms = calls.find(c => c.body.toChannels[0] === 'airbnb');
  assert.match(close.url, /\/update\/apvillas-pms$/); assert.equal(close.body.updates[0].rooms[0].restrictions.stopSell, true);
  assert.equal(ms.body.updates[0].rooms[0].restrictions.minimumStay, 2);
  const unmapped = jobsOf(env).find(j => j.villa === 'om-shanti-stay'); assert.ok(unmapped, 'job created'); assert.equal(unmapped.error_code, 'not_mapped');
});

test('suites: units left go to the shared pool once, an allotted suite stays shut, never more rooms open than units left', async () => {
  const { env, token } = await connected();
  const b = env.tab('Bookings').find(x => x.property_id === 'rudrangan-suites');
  assert.equal(env.api({ action: 'f.booking.unit', token, booking_id: b.booking_id, unit: 'deluxe' }).ok, true);
  ['booking', 'airbnb'].forEach(ch => env.api({ action: 'f.cm.jobs.propose', token, manual: { villa: 'rudrangan-suites', from: '2026-10-24', to: '2026-10-24', type: 'inventory', value: 2, channels: [ch] }, approve: true }));
  env.fo.foCxSend_();
  const calls = sent(env); assert.equal(calls.length, 1, 'same pool update sent once for both channels');
  assert.equal(calls[0].body.toChannels, undefined);
  assert.deepEqual(calls[0].body.updates[0].rooms.map(r => [r.roomCode, r.available]), [['RC', 1], ['RD', 0], ['RS', 1]]);
  assert.ok(jobsOf(env).filter(j => j.type === 'inventory').every(j => j.state === 'done'));
  // one unit left with nothing allotted: only one room stays open
  env.net.calls.length = 0;
  env.api({ action: 'f.cm.jobs.propose', token, manual: { villa: 'rudrangan-suites', from: '2026-10-28', to: '2026-10-28', type: 'inventory', value: 1, channels: ['mmt'] }, approve: true });
  env.fo.foCxSend_();
  assert.deepEqual(sent(env)[0].body.updates[0].rooms.map(r => r.available), [1, 0, 0]);
});

test('reservations: fetched every run into the ledger with the channel commission; the suite booked becomes the allotment; other channels close', async () => {
  const RES = [{ action: 'book', bookingId: 'BDC-77', cmBookingId: 'CM-1', channel: 'Booking.com', segment: 'OTA', checkin: '2026-11-10', checkout: '2026-11-12', bookedOn: '2026-10-16 09:00:00', pah: false,
    amount: { amountBeforeTax: 9000, amountAfterTax: 10080, tax: 1080, commission: 1350, tcs: 45, tds: 9, currency: 'INR' }, guest: { firstName: 'Test', lastName: 'Guest', email: null, phone: null },
    rooms: [{ roomCode: 'RS', rateplanCode: 'RS-EP', occupancy: { adults: 3, children: 1 } }] }];
  const { env } = await connected(r => (/\/data\//.test(r.url) ? { code: 200, body: JSON.stringify(RES) } : { code: 200, body: JSON.stringify({ success: true }) }));
  const out = env.fo.foCxFetchReservations_(); assert.equal(out.created, 1, JSON.stringify(out));
  const b = env.tab('Bookings').find(x => x.external_id === 'BDC-77');
  assert.deepEqual([b.channel, b.property_id, b.checkin, b.checkout, Number(b.gross_amount), Number(b.commission), b.commission_basis, b.unit, Number(b.adults)], ['Booking.com', 'rudrangan-suites', '2026-11-10', '2026-11-12', 10080, 1350, 'source', 'supreme', 3]);
  assert.match(b.notes, /TCS ₹45/);
  assert.equal(env.tab('ChannelReservations').find(r => r.reservation_id === 'BDC-77').channel, 'booking');
  assert.equal(env.fo.foCxFetchReservations_().created, 0, 'the same booking is not added twice');
  const shut = jobsOf(env).filter(j => j.villa === 'rudrangan-suites' && ['close', 'inventory'].indexOf(j.type) >= 0 && j.reason === 'booking_elsewhere' && j.date_from <= '2026-11-10' && j.date_to >= '2026-11-11');
  assert.deepEqual([...new Set(shut.map(j => j.channel))].sort(), ['airbnb', 'mmt'], 'the other channels close at once; Booking.com already holds the stay');
  // a cancel the next day: the stay is cancelled in the ledger
  RES[0].action = 'cancel';
  const c2 = env.fo.foCxFetchReservations_(); assert.equal(c2.changed, 1, JSON.stringify(c2));
  assert.equal(env.tab('Bookings').find(x => x.external_id === 'BDC-77').status, 'cancelled');
});

test('webhook: wrong token changes nothing; the right one saves the booking and answers like the channel manager expects', async () => {
  const { env, token } = await connected();
  env.props.set('FO_CX_HOOK', 'hooktoken-for-test'); const t = 'hooktoken-for-test';   // the link button comes once doPost routes ?cx=
  const body = { action: 'book', hotelCode: 'AP-HOTEL', channel: 'Agoda', bookingId: 'AG-5', checkin: '2026-11-20', checkout: '2026-11-21', amount: { amountAfterTax: 5000, commission: 900 }, guest: { firstName: 'A' }, rooms: [{ roomCode: 'APS', occupancy: { adults: 2 } }] };
  const call = cx => JSON.parse(JSON.stringify(env.fo.foCxWebhook_({ parameter: { cx }, postData: { contents: JSON.stringify(body) } })));
  assert.equal(call('nope').success, false); assert.equal(env.tab('Bookings').filter(x => x.external_id === 'AG-5').length, 0);
  const ok = call(t); assert.deepEqual([ok.success, ok.message], [true, 'Reservation Updated Successfully']);
  const b = env.tab('Bookings').find(x => x.external_id === 'AG-5'); assert.deepEqual([b.channel, b.property_id, Number(b.commission)], ['Agoda', 'ap-suite', 900]);
  assert.ok(jobsOf(env).some(j => j.villa === 'ap-suite' && j.type === 'close' && j.channel === 'booking' && j.date_from === '2026-11-20'), 'an Agoda booking closes the other channels');
});

test('a refused credential pauses the channel and emails once; the kill switch stops every send', async () => {
  const { env, token } = await connected(() => ({ code: 401, body: JSON.stringify({ success: false, message: 'Invalid token' }) }));
  env.api({ action: 'f.cm.jobs.propose', token, manual: { villa: 'ap-suite', from: '2026-10-21', to: '2026-10-21', type: 'rate', value: 4000, channels: ['booking'] }, approve: true });
  const out = env.fo.foCxSend_(); assert.equal(out.failed, 1);
  const j = jobsOf(env)[0]; assert.deepEqual([j.state, j.error_code], ['failed', 'api_401']);
  assert.equal(env.tab('ChannelSettings').find(s => s.channel === 'booking').paused, 'yes');
  assert.equal(env.mails.filter(m => /channel manager connection/.test(m.subject)).length, 1);
  env.api({ action: 'f.cm.killswitch', token, on: true });
  assert.equal(env.fo.foCxSend_().skipped, 'kill switch');
});

test('Agoda: a fourth channel only once switched on through the API, and it needs its commission before it can be enabled', async () => {
  const { env, token } = await connected(null, { on: { booking: true, agoda: true } });
  // the channel list is read when the project loads: a fresh execution picks Agoda up
  const r = env.api({ action: 'f.cm.settings.set', token, settings: { channel: 'agoda', enabled: true } });
  assert.equal(r.ok, false, JSON.stringify(r) + JSON.stringify(env.tab('ChannelSettings').map(x => [x.channel, x.commission_pct]))); assert.match(r.error, /commission/);
  const r2 = env.api({ action: 'f.cm.settings.set', token, settings: { channel: 'agoda', enabled: true, commission_pct: 18, dry_run: false } });
  assert.equal(r2.ok, true, r2.error);
});
