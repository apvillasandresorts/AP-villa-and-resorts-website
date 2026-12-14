// Channel Manager automation engine (docs/founder-os/FoChannels.gs): a channel the agent cannot reach is noticed and handed to the owner,
// and pricing is re-checked several times a day without piling up stale proposals.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv } from './gas-mock.mjs';

async function ready() {
  const env = makeEnv(); env.fo.foSetup(); const token = await env.login();
  const add = (urls, extra) => env.api(Object.assign({ action: 'f.cm.listings.add', token, urls }, extra || {}));
  add(['https://www.airbnb.co.in/rooms/123456789'], { role: 'own', villa: 'ap-suite', extranet_property_id: 'P1' });
  add(['https://www.booking.com/hotel/in/ap-suite-ujjain.en-gb.html'], { role: 'own', villa: 'ap-suite', extranet_property_id: 'B1', extranet_room_id: 'R1' });
  add(['https://www.makemytrip.com/hotels/hotel-details/?hotelId=201811221234567&city=CTUJN'], { role: 'own', villa: 'ap-suite', extranet_property_id: 'M1' });
  const key = env.api({ action: 'f.cm.agent.key', token }).key;
  const agent = (action, body) => env.api(Object.assign({ action, agent_key: key, agent_id: 'mac' }, body || {}));
  return { env, token, agent };
}
const MIN = 60000;
const subj = (env, re) => env.mails.filter(m => re.test(m.subject || ''));

test('an unknown session error (e.g. a crashed browser window) that lasts an hour alerts once, and clears when the session is back', async () => {
  const { env, agent } = await ready();
  agent('agent.heartbeat', { version: '0.2.0', sessions: { mmt: 'error', booking: 'ok', airbnb: 'ok' } });
  assert.equal(subj(env, /session error/).length, 0, 'no alert for a short hiccup');
  env.clock.advance(61 * MIN);
  agent('agent.heartbeat', { version: '0.2.0', sessions: { mmt: 'error', booking: 'ok', airbnb: 'ok' } });
  const m = subj(env, /session error · MakeMyTrip/); assert.equal(m.length, 1, 'one alert after an hour');
  assert.match(m[0].body, /not been reachable/);
  assert.deepEqual([...env.fo.foCmManualChannels_()], ['mmt'], 'only MakeMyTrip is handed to the owner');
  env.clock.advance(5 * MIN); agent('agent.heartbeat', { version: '0.2.0', sessions: { mmt: 'error' } });
  assert.equal(subj(env, /session error/).length, 1, 'not repeated within 6 hours');
  agent('agent.heartbeat', { version: '0.2.0', sessions: { mmt: 'ok', booking: 'ok', airbnb: 'ok' } });
  assert.deepEqual([...env.fo.foCmManualChannels_()], [], 'session back: nothing for the owner to do by hand');
  assert.equal(JSON.parse(env.props.get('FO_CM_SESSION_BAD') || '{}').mmt, undefined);
});

test('agent online but MakeMyTrip unreachable: a booking emails only the MakeMyTrip closure to do by hand; the agent does the rest', async () => {
  const { env, agent } = await ready();
  agent('agent.heartbeat', { version: '0.2.0', sessions: { mmt: 'error', booking: 'ok', airbnb: 'ok' } });
  env.clock.advance(61 * MIN);
  agent('agent.heartbeat', { version: '0.2.0', sessions: { mmt: 'error', booking: 'ok', airbnb: 'ok' } });
  const bk = env.api({ action: 'f.booking.save', token: await env.login(), booking: { property_id: 'ap-suite', guest_name: 'Walk In', checkin: '2026-11-20', checkout: '2026-11-22', status: 'confirmed', gross_amount: 9000, channel: 'Direct' } });
  assert.equal(bk.ok, true, bk.error);
  env.fo.foCmHourly_();
  const m = subj(env, /close .* now/); assert.equal(m.length, 1);
  assert.match(m[0].body, /MakeMyTrip/);
  assert.ok(!/hotel_id=B1/.test(m[0].body) && !/multicalendar\/P1/.test(m[0].body), 'Booking.com and Airbnb are left to the agent');
  assert.ok(!/Walk In/.test(m[0].body), 'no guest name in the email');
});

test('every channel reachable: no hand-work emails while the agent is online', async () => {
  const { env, token, agent } = await ready();
  agent('agent.heartbeat', { version: '0.2.0', sessions: { mmt: 'ok', booking: 'ok', airbnb: 'ok' } });
  env.api({ action: 'f.booking.save', token, booking: { property_id: 'ap-suite', guest_name: 'X', checkin: '2026-11-20', checkout: '2026-11-21', status: 'confirmed', gross_amount: 4000, channel: 'Direct' } });
  env.fo.foCmHourly_();
  assert.equal(subj(env, /close .* now|Changes waiting/).length, 0);
});

test('pricing runs in slots through the day, and a newer proposal replaces an older unapproved one for the same nights', async () => {
  const { env, token } = await ready();
  ['mmt', 'booking', 'airbnb'].forEach(c => env.api({ action: 'f.cm.settings.set', token, settings: { channel: c, mode: 1 } }));
  const first = env.fo.foCmProposeFromDesk_('system', { days: 14 });
  const open = () => env.fo.foRows_('ChannelJobs').filter(j => j.reason === 'pricing' && j.state === 'proposed' && !j.rate_plan);
  const before = open(); assert.ok(first.proposed > 0 && before.length > 0, 'the desk proposes prices: ' + JSON.stringify(first));
  // an older proposal for the same nights at a different price (as if the market moved since this morning)
  const old = before[0], rec = Object.assign({}, old, { new_value: Number(old.new_value) + 700, idem_key: old.idem_key + '-old' }); delete rec._row;
  env.fo.foUpdate_('ChannelJobs', old._row, rec);
  const second = env.fo.foCmProposeFromDesk_('system', { days: 14 });
  assert.ok(second.replaced >= 1, 'the stale proposal is replaced: ' + JSON.stringify(second));
  const gone = env.fo.foRows_('ChannelJobs').find(j => j.job_id === old.job_id);
  assert.equal(gone.state, 'cancelled'); assert.match(gone.message, /newer price proposal/);
  assert.ok(open().some(j => j.villa === old.villa && j.channel === old.channel && j.date_from === old.date_from && String(j.new_value) === String(old.new_value)), 'the current price is proposed again');
  const third = env.fo.foCmProposeFromDesk_('system', { days: 14 });
  assert.equal(third.proposed, 0, 'nothing new: no duplicates'); assert.ok(!third.replaced);
  // the hourly run uses slots: 07, 11, 15, 19 (India time); each slot runs once
  const slots = new Set();
  for (let i = 0; i < 24; i++) { env.fo.foCmHourly_(); const k = env.props.get('FO_CM_PROPOSED'); if (k) slots.add(String(k).split('@')[1]); env.clock.advance(60 * MIN); }
  assert.deepEqual([...slots].sort((a, b) => a - b), ['7', '11', '15', '19']);
});

test('the agent-offline alert names no channel ("offline", not "offline · undefined")', async () => {
  const { env, agent } = await ready();
  agent('agent.heartbeat', { version: '0.2.0', sessions: { mmt: 'ok' } });
  env.clock.advance(3 * 3600000); env.fo.foCmHourly_();
  const m = env.mails.filter(x => /AP Channel Manager · offline/.test(x.subject || ''));
  assert.equal(m.length, 1); assert.equal(m[0].subject, 'AP Channel Manager · offline');
});
