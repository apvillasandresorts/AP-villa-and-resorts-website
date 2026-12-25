// Staff manager (FoStaffManager.gs) and EZVIZ cameras (FoCameras.gs). Real Apps Script code, in-memory Google, a fake EZVIZ server.
// node --test tests/founder/
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv } from './gas-mock.mjs';

const CHECKINS = [
  { 'Submitted at': '2026-10-01T10:00:00', Reference: 'ECI-M1', 'Booked through': 'Direct (WhatsApp / phone / website)', Villa: 'Villa Aranya', 'Check-in': '2026-10-16', 'Check-out': '2026-10-18', Adults: 5, 'Main guest': 'Guest Today', Mobile: '9000000013', 'Payment status': 'Fully paid', 'Total ₹': 11600, 'Amount paid ₹': 11600, 'Balance due ₹': 0, 'Paid through': 'Cash' },
];
const JPEG = '/9j/' + Buffer.from('fake jpeg bytes for the mock').toString('base64');

/** A fake EZVIZ Open Platform: token, camera list, live address, capture. */
function ezviz(opts = {}) {
  const s = { tokens: 0, lives: [], ...opts };
  s.http = r => {
    const f = r.payload || {};
    if (/generativelanguage/.test(r.url)) { if (/security camera/.test(String(r.payload))) s.ai = (s.ai || 0) + 1; return { code: 200, body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(s.aiAnswer || { scene_en: 'Front gate and parking', scene_hi: 'मुख्य गेट और पार्किंग', people: 0, concerns: [] }) }] } }] }) }; }
    if (/ezvizlife\.com\/api\//.test(r.url) && Object.values(f).some(v => typeof v !== 'string')) return { code: 200, body: JSON.stringify({ code: '10001', msg: 'The start page(pageStart) format error!' }) };
    if (/iindiaopen\.ezviz\.com\//.test(r.url)) { s.consoleHits = (s.consoleHits || 0) + 1; return { code: 404, body: '<html>404</html>' }; }
    if (/^https:\/\/open\.ezvizlife\.com\/api\/lapp\/token\/get$/.test(r.url) && s.goodKey && f.appKey === s.goodKey) return { code: 200, body: JSON.stringify({ code: '10017', msg: 'India key on the global host' }) };
    if (/(^https:\/\/open|iindiaopen)\.ezvizlife\.com\/api\/lapp\/token\/get$/.test(r.url)) {
      s.tokens++; s.tokenHost = r.url.split('/api/')[0];
      if (!(f.appKey === 'KEY' && f.appSecret === 'SECRET') && !(f.appKey === s.goodKey && f.appSecret === s.goodSecret)) return { code: 200, body: JSON.stringify({ code: '10017', msg: 'appKey不存在' }) };
      return { code: 200, body: JSON.stringify({ code: '200', data: { accessToken: 'at.' + s.tokens, expireTime: Date.now() + 7 * 864e5, areaDomain: 'https://isgpopen.ezvizlife.com' } }) };
    }
    if (!/^https:\/\/isgpopen\.ezvizlife\.com\//.test(r.url)) return { code: 404, body: '' };
    if (f.accessToken !== 'at.' + s.tokens) return { code: 200, body: JSON.stringify({ code: '10002', msg: 'accessToken expired' }) };
    if (/camera\/list$/.test(r.url)) return { code: 200, body: JSON.stringify({ code: '200', page: { total: 3 }, data: [
      { deviceSerial: 'G11111111', channelNo: 1, channelName: 'Gate', status: 1, isEncrypt: 0 },
      { deviceSerial: 'A22222222', channelNo: 1, channelName: 'Aranya hall', status: 1, isEncrypt: 0 },
      { deviceSerial: 'D33333333', channelNo: 1, channelName: 'Divinestay lawn', status: 0, isEncrypt: 1 },
    ] }) };
    if (/live\/address\/get$/.test(r.url)) {
      s.lives.push(f);
      if (f.deviceSerial === 'D33333333') return { code: 200, body: JSON.stringify({ code: '60019', msg: 'encrypted' }) };
      return { code: 200, body: JSON.stringify({ code: '200', data: { id: 'x', url: 'https://isgpopen.ezvizlife.com:8883/v3/openlive/' + f.deviceSerial + '_1_2.m3u8?expire=1', expireTime: '2026-10-16 12:10:00' } }) };
    }
    if (/device\/capture$/.test(r.url)) return { code: 200, body: JSON.stringify({ code: '200', data: { picUrl: 'https://isgpopen.ezvizlife.com/pic/' + f.deviceSerial + '.jpg' } }) };
    if (/\/pic\//.test(r.url)) return { code: 200, body: 'JPEGBYTES' };
    if (/alarm\/list$/.test(r.url)) return { code: 200, body: JSON.stringify({ code: '200', data: s.alarms || [] }) };
    if (/ptz\/(start|stop)$/.test(r.url)) { (s.ptz = s.ptz || []).push(r.url.split('/ptz/')[1] + ':' + f.deviceSerial + ':' + f.direction); return { code: 200, body: JSON.stringify(f.deviceSerial === 'A22222222' ? { code: '60020', msg: 'not supported' } : { code: '200' }) }; }
    return { code: 404, body: '' };
  };
  return s;
}

async function ready(http) {
  const env = makeEnv({ checkins: CHECKINS, http }); env.fo.foSetup();
  const ft = await env.login();
  const save = login => { const r = env.api({ action: 'f.staffadmin.login.save', token: ft, login }); assert.equal(r.ok, true, r.error); return r; };
  save({ login_id: '9876543210', name: 'Ramesh', pin: '470215', lang: 'hi' });
  const m = save({ login_id: '9123456780', name: 'Suresh', pin: '608213', lang: 'hi', role: 'manager', email: 'suresh@example.com', property_ids: ['villa-aranya', 'ap-suite'] });
  assert.equal(m.login.role, 'manager');
  const st = (id, pin) => { const r = env.api({ action: 'f.st.login', login_id: id, pin }); assert.equal(r.ok, true, r.error); return r; };
  return { env, ft, care: st('9876543210', '470215'), mgr: st('9123456780', '608213') };
}

test('staff manager: role from Founder OS, own board for their villas only; a caretaker never reaches manager or camera routes', async () => {
  const { env, ft, care, mgr } = await ready();
  assert.equal(care.staff.role, 'caretaker'); assert.equal(mgr.staff.role, 'manager');
  for (const a of ['f.st.mgr.board', 'f.st.mgr.photo', 'f.st.mgr.inspect', 'f.st.cam.list', 'f.st.cam.live']) assert.equal(env.api({ action: a, token: care.token }).code, 'unknown', a + ' closed to caretakers');
  const b = env.api({ action: 'f.st.mgr.board', token: mgr.token });
  assert.equal(b.ok, true, b.error);
  assert.deepEqual(b.places.map(p => p.key).sort(), ['ap-suite', 'villa-aranya']);
  assert.deepEqual(b.review.places.map(p => p.key).sort(), ['ap-suite', 'villa-aranya']);
  assert.ok(!JSON.stringify(b).includes('11600') && !JSON.stringify(b).includes('9000000013'), 'no money and no guest numbers on the board');
  assert.equal(b.cameras, false);
  // the manager's own app home still works, with the role
  assert.equal(env.api({ action: 'f.st.home', token: mgr.token }).staff.role, 'manager');
  // changing the role signs the phone out, so the next sign-in brings the right screens
  const r = env.api({ action: 'f.staffadmin.login.save', token: ft, login: { login_id: '9123456780', name: 'Suresh', role: 'caretaker' } });
  assert.equal(r.ended, 1);
  assert.equal(env.api({ action: 'f.st.mgr.board', token: mgr.token }).auth, false);
});

test('staff manager approves or sends back the caretaker\'s cleaning; the caretaker and the manager are emailed; no approving your own cleaning', async () => {
  const { env, ft, care, mgr } = await ready();
  env.api({ action: 'f.staffadmin.settings', token: ft, areas: { 'villa-aranya': { room: 1, bathroom: 0, kitchen: 0 } } });
  env.api({ action: 'f.staffadmin.login.save', token: ft, login: { login_id: '9876543210', name: 'Ramesh', email: 'ramesh@example.com' } });
  const ph = env.api({ action: 'f.st.photo', token: care.token, place: 'villa-aranya', image: JPEG, area: 'room' }).photo;
  const s1 = env.api({ action: 'f.st.inspect', token: care.token, place: 'villa-aranya' });
  assert.equal(s1.ok, true, s1.error);
  assert.ok(env.mails.some(m => m.to === 'suresh@example.com' && /सफ़ाई जाँचें: विला अरण्य/.test(m.subject)), 'manager told in Hindi');
  const b = env.api({ action: 'f.st.mgr.board', token: mgr.token });
  assert.equal(b.inspections[0].status, 'submitted'); assert.equal(b.photos.length, 1);
  assert.ok(env.api({ action: 'f.st.mgr.img', token: mgr.token, photo_id: ph.photo_id }).image.startsWith('data:image/jpeg;base64,'));
  assert.equal(env.api({ action: 'f.st.mgr.photo', token: mgr.token, photo_id: ph.photo_id, review: 'redo' }).code, 'note', 'a send-back needs a reason');
  const c = env.api({ action: 'f.st.mgr.inspect', token: mgr.token, insp_id: s1.inspection.insp_id, decision: 'correction', note: 'Bedsheet has a stain', areas: ['room'] });
  assert.equal(c.inspection.status, 'correction'); assert.match(c.inspection.decided_by, /^staff:9123456780 Suresh/);
  assert.ok(env.mails.some(m => m.to === 'ramesh@example.com' && /सुधार/.test(m.subject)), 'caretaker gets the correction');
  assert.ok(env.tab('Audit').some(a => /^staff:9123456780/.test(a.actor) && a.action === 'staff_inspection_correction'));
  env.api({ action: 'f.st.photo', token: care.token, place: 'villa-aranya', image: JPEG, area: 'room' });
  const s2 = env.api({ action: 'f.st.inspect', token: care.token, place: 'villa-aranya' });
  assert.equal(env.api({ action: 'f.st.mgr.inspect', token: mgr.token, insp_id: s2.inspection.insp_id, decision: 'approve' }).inspection.status, 'approved');
  assert.equal(env.api({ action: 'f.st.mgr.board', token: mgr.token }).readiness.find(x => x.key === 'villa-aranya').status, 'guest_ready');
  // the manager's own cleaning goes to someone else
  env.api({ action: 'f.staffadmin.settings', token: ft, areas: { 'ap-suite': { room: 1, bathroom: 0, kitchen: 0 } } });
  env.api({ action: 'f.st.photo', token: mgr.token, place: 'ap-suite', image: JPEG, area: 'room' });
  const own = env.api({ action: 'f.st.inspect', token: mgr.token, place: 'ap-suite' });
  assert.equal(env.api({ action: 'f.st.mgr.inspect', token: mgr.token, insp_id: own.inspection.insp_id, decision: 'approve' }).code, 'own');
  // a villa outside the manager's login stays out of reach
  env.api({ action: 'f.staffadmin.settings', token: ft, areas: { divinestay: { room: 1, bathroom: 0, kitchen: 0 } } });
  const dph = env.api({ action: 'f.st.photo', token: care.token, place: 'divinestay', image: JPEG, area: 'room' }).photo;
  assert.equal(env.api({ action: 'f.st.mgr.photo', token: mgr.token, photo_id: dph.photo_id, review: 'ok' }).code, 'not_found');
  assert.equal(env.api({ action: 'f.st.mgr.img', token: mgr.token, photo_id: dph.photo_id }).code, 'not_found');
});

test('cameras: not connected until the owner adds the EZVIZ keys; founder names cameras and picks what the manager sees; live addresses only for allowed cameras', async () => {
  const ez = ezviz();
  const { env, ft, care, mgr } = await ready(ez.http);
  let l = env.api({ action: 'f.cam.list', token: ft });
  assert.equal(l.ready, false); assert.match(l.error, /Connect EZVIZ/);
  assert.equal(env.api({ action: 'f.st.cam.list', token: mgr.token }).ready, false);
  env.props.set('EZVIZ_APP_KEY', 'WRONG'); env.props.set('EZVIZ_APP_SECRET', 'SECRET');
  assert.match(env.api({ action: 'f.cam.test', token: ft }).error, /does not know this AppKey/);
  env.props.set('EZVIZ_APP_KEY', 'KEY');
  const t = env.api({ action: 'f.cam.test', token: ft });
  assert.equal(t.ok, true, t.error); assert.equal(t.cameras, 3); assert.equal(t.region, 'isgpopen.ezvizlife.com');
  l = env.api({ action: 'f.cam.list', token: ft });
  assert.equal(l.cameras.length, 3); assert.equal(l.founder, true);
  assert.ok(!JSON.stringify(env.tab('Audit')).includes('SECRET') && !JSON.stringify(l).includes('at.'), 'no secret or token leaves the server');
  // nothing is shared with the manager until the founder says so
  assert.deepEqual(env.api({ action: 'f.st.cam.list', token: mgr.token }).cameras, []);
  const saved = env.api({ action: 'f.cam.save', token: ft, cameras: {
    'G11111111-1': { name: 'Main gate', manager: true, order: 1 },
    'A22222222-1': { name: 'Aranya hall', villa: 'villa-aranya', manager: true, order: 2 },
    'D33333333-1': { name: 'Divinestay lawn', villa: 'divinestay', manager: true, order: 3 },
    '<script>-1': { name: 'x' } } });
  assert.equal(saved.saved, 3);
  const ml = env.api({ action: 'f.st.cam.list', token: mgr.token });
  assert.deepEqual(ml.cameras.map(c => c.name), ['Main gate', 'Aranya hall'], 'common area + the manager\'s villa, not Divinestay');
  assert.ok(!JSON.stringify(ml).includes('G11111111'), 'no serial numbers in the staff app');
  // live view
  const live = env.api({ action: 'f.st.cam.live', token: mgr.token, id: ml.cameras[1].id });
  assert.equal(live.ok, true, live.error); assert.match(live.url, /^https:\/\/isgpopen\.ezvizlife\.com:8883\/.+\.m3u8/, 'EZVIZ India serves live video on port 8883');
  assert.equal(ez.lives.pop().protocol, '2', 'HLS (sent as text, as EZVIZ India needs)');
  assert.equal(env.api({ action: 'f.st.cam.live', token: mgr.token, id: 'D33333333-1' }).code, 'not_found');
  assert.equal(env.api({ action: 'f.st.cam.live', token: care.token, id: ml.cameras[1].id }).code, 'unknown');
  const enc = env.api({ action: 'f.cam.live', token: ft, id: 'D33333333-1' });
  assert.equal(enc.code, 'encrypted'); assert.match(enc.error, /Video encryption/);
  assert.ok(env.tab('Audit').some(a => a.action === 'camera_live' && /^staff:9123456780/.test(a.actor)), 'every view is logged');
  // a viewer role in Founder OS cannot watch; only the founder can change who sees what
  env.setUserRole('viewer');
  const vt = await env.login();
  assert.match(env.api({ action: 'f.cam.live', token: vt, id: 'G11111111-1' }).error, /role/);
  env.setUserRole('manager');
  const mt = await env.login();
  assert.equal(env.api({ action: 'f.cam.live', token: mt, id: 'G11111111-1' }).ok, true);
  assert.match(env.api({ action: 'f.cam.save', token: mt, cameras: {} }).error, /role/);
  // an expired token is renewed once, by itself
  const before = ez.tokens;
  env.props.set('FO_EZ_TOKEN', JSON.stringify({ token: 'at.old', area: 'https://isgpopen.ezvizlife.com', exp: Date.now() + 5 * 864e5, fp: JSON.parse(env.props.get('FO_EZ_TOKEN')).fp }));
  assert.equal(env.api({ action: 'f.cam.live', token: mt, id: 'G11111111-1' }).ok, true);
  assert.equal(ez.tokens, before + 1);
  // a still picture comes back as data, never as an EZVIZ link
  const snap = env.api({ action: 'f.cam.snap', token: ft, id: 'G11111111-1' });
  assert.ok(snap.image.startsWith('data:image/jpeg;base64,')); assert.ok(!JSON.stringify(snap).includes('/pic/'));
});

test('watching: offline alert, motion events (email at night on chosen cameras), AI look at the chosen hours, morning property update', async () => {
  const ez = ezviz();
  const { env, ft, mgr } = await ready(ez.http);
  env.props.set('EZVIZ_APP_KEY', 'KEY'); env.props.set('EZVIZ_APP_SECRET', 'SECRET'); env.props.set('GEMINI_API_KEY', 'g');
  env.api({ action: 'f.cam.save', token: ft, cameras: { 'G11111111-1': { name: 'Main gate', manager: true, ai: true, night: true }, 'A22222222-1': { name: 'Aranya hall', villa: 'villa-aranya', manager: true } } });
  // 12:00 IST in the mock: AI look at 12, morning update window from 11
  assert.equal(env.api({ action: 'f.cam.watch.save', token: ft, watch: { ai_hours: '12, 18', brief_hour: 11, night_from: 23, night_to: 5 } }).watch.ai_hours.join(), '12,18');
  ez.alarms = [{ alarmId: 'AL1', deviceSerial: 'G11111111', channelNo: 1, alarmName: 'Person detected', alarmType: 10002, alarmTime: Date.parse('2026-10-15T20:10:00Z') }];   // 01:40 IST
  ez.aiAnswer = { scene_en: 'Main gate at night', scene_hi: 'रात में मुख्य गेट', people: 1, concerns: [{ en: 'Main gate is open', hi: 'मुख्य गेट खुला है', severity: 'high' }] };
  env.fo.foHourly();
  const log = env.tab('CameraLog');
  assert.ok(log.some(x => x.kind === 'motion' && x.event_id === 'AL1' && /night/.test(x.text_en)));
  assert.ok(log.some(x => x.kind === 'ai' && x.severity === 'high' && /gate is open/.test(x.text_en) && x.people === '1'));
  assert.equal(ez.ai, 1, 'only cameras marked for the AI look');
  const subj = env.mails.map(m => m.subject);
  assert.ok(subj.some(x => /Movement at night/.test(x)), 'night movement emailed');
  assert.ok(subj.some(x => /Needs attention: Main gate: Main gate is open/.test(x)), 'high concern emailed');
  assert.ok(subj.some(x => /Property update/.test(x)), 'morning update emailed');
  // the same events are never logged twice; the AI looks once per chosen hour
  env.fo.foHourly();
  assert.equal(env.tab('CameraLog').filter(x => x.event_id === 'AL1').length, 1);
  assert.equal(ez.ai, 1);
  // a camera going offline is noticed and emailed
  const before = env.mails.length;
  const orig = ez.http; ez.http = r => { const o = orig(r); if (/camera\/list$/.test(r.url)) o.body = o.body.replace('"deviceSerial":"G11111111","channelNo":1,"channelName":"Gate","status":1', '"deviceSerial":"G11111111","channelNo":1,"channelName":"Gate","status":0'); return o; };
  env.net.handler = ez.http; env.cache.clear();
  env.fo.foHourly();
  assert.ok(env.mails.slice(before).some(m => /Camera offline: Main gate/.test(m.subject)));
  // the manager sees the log for their cameras, in Hindi too; the founder sees it all
  const ml = env.api({ action: 'f.st.cam.log', token: mgr.token });
  assert.ok(ml.log.some(x => x.kind === 'ai' && /गेट खुला/.test(x.text_hi)));
  assert.ok(!JSON.stringify(ml).includes('G11111111'));
  assert.ok(env.api({ action: 'f.cam.log', token: ft }).log.length >= 3);
  // run the AI look by hand from Founder OS
  ez.aiAnswer = { scene_en: 'Quiet hall', scene_hi: 'शांत हॉल', people: 0, concerns: [] };
  const now = env.api({ action: 'f.cam.ai.now', token: ft, id: 'A22222222-1' });
  assert.equal(now.ok, true, now.error); assert.equal(now.note.severity, 'none');
});

test('cameras: the founder pastes the EZVIZ keys in Founder OS; India region; keys never come back; a staff manager cannot set them', async () => {
  const ez = ezviz({ goodKey: 'a'.repeat(32), goodSecret: 'b'.repeat(32) });
  const { env, ft, mgr } = await ready(ez.http);
  assert.equal(env.api({ action: 'f.st.cam.keys', token: mgr.token, app_key: 'a'.repeat(32), app_secret: 'b'.repeat(32) }).code, 'unknown', 'staff manager cannot set keys');
  assert.match(env.api({ action: 'f.cam.keys', token: ft, app_key: 'short', app_secret: 'b'.repeat(32) }).error, /AppKey does not look right/);
  const bad = env.api({ action: 'f.cam.keys', token: ft, app_key: 'c'.repeat(32), app_secret: 'b'.repeat(32), region: 'india' });
  assert.equal(bad.ok, false); assert.equal(bad.saved, true); assert.match(bad.error, /did not accept/);
  const r = env.api({ action: 'f.cam.keys', token: ft, app_key: 'a'.repeat(32), app_secret: 'b'.repeat(32), region: 'india' });
  assert.equal(r.ok, true, r.error); assert.equal(r.cameras, 3); assert.equal(ez.tokenHost, 'https://iindiaopen.ezvizlife.com', 'India keys are checked on the India API host');
  assert.ok(!JSON.stringify(r).includes('a'.repeat(32)) && !JSON.stringify(r).includes('b'.repeat(32)), 'keys never in the answer');
  assert.equal(env.props.get('EZVIZ_API'), 'https://iindiaopen.ezvizlife.com');
  env.props.set('EZVIZ_API', 'https://iindiaopen.ezviz.com'); env.props.deleteProperty ? env.props.deleteProperty('FO_EZ_TOKEN') : env.props.delete('FO_EZ_TOKEN');
  const old = env.api({ action: 'f.cam.test', token: ft });
  assert.equal(old.connected, true, old.error); assert.equal(ez.tokenHost, 'https://iindiaopen.ezvizlife.com', 'keys saved with the old console address still work');
  assert.ok(!env.tab('Audit').some(a => JSON.stringify(a).includes('a'.repeat(32))), 'keys never in the Audit log');
  const fl = env.api({ action: 'f.cam.list', token: ft });
  assert.equal(fl.ready, true); assert.ok(fl.cameras.every(c => c.ai && c.night && !c.manager), 'a new camera is watched by default; the staff manager sees it only when ticked');
  assert.equal(env.api({ action: 'f.cam.keys', token: ft, remove: true }).ready, false);
  assert.equal(env.api({ action: 'f.cam.list', token: ft }).ready, false);
});

test('surveillance tools: summary counts, AI look on demand (rate-limited), mark an alert checked, team cannot turn cameras (founder only), report what you saw, team alert emails only when turned on', async () => {
  const ez = ezviz();
  const { env, ft, care, mgr } = await ready(ez.http);
  env.props.set('EZVIZ_APP_KEY', 'KEY'); env.props.set('EZVIZ_APP_SECRET', 'SECRET'); env.props.set('GEMINI_API_KEY', 'g');
  env.api({ action: 'f.cam.save', token: ft, cameras: { 'G11111111-1': { name: 'Main gate', manager: true, ai: true, night: true }, 'A22222222-1': { name: 'Aranya hall', villa: 'villa-aranya', manager: true }, 'D33333333-1': { name: 'Divinestay lawn', villa: 'divinestay' } } });
  for (const a of ['f.st.cam.ai.now', 'f.st.cam.ack', 'f.st.cam.ptz', 'f.st.cam.report']) assert.equal(env.api({ action: a, token: care.token }).code, 'unknown', a + ' closed to caretakers');
  const cams = env.api({ action: 'f.st.cam.list', token: mgr.token }).cameras, gate = cams.find(c => c.name === 'Main gate'), hall = cams.find(c => c.name === 'Aranya hall');
  assert.equal(gate.stills, false);
  env.api({ action: 'f.cam.save', token: ft, cameras: { 'G11111111-1': { name: 'Main gate', manager: true, ai: true, night: true, stills: true }, 'A22222222-1': { name: 'Aranya hall', villa: 'villa-aranya', manager: true } } });
  assert.equal(env.api({ action: 'f.st.cam.list', token: mgr.token }).cameras.find(c => c.name === 'Main gate').stills, true, 'photo view for an H.265 camera reaches the team app');
  // AI look from the team app: counts people and vehicles, never names anyone; once every 3 minutes per camera
  ez.aiAnswer = { scene_en: 'Front gate', scene_hi: 'मुख्य गेट', people: 2, vehicles: 1, gate: 'open', concerns: [{ en: 'Bag left near the gate', hi: 'गेट के पास बैग छूटा है', severity: 'medium' }] };
  const look = env.api({ action: 'f.st.cam.ai.now', token: mgr.token, id: gate.id });
  assert.equal(look.ok, true, look.error); assert.equal(look.note.vehicles, 1); assert.equal(look.note.gate, 'open');
  assert.equal(env.api({ action: 'f.st.cam.ai.now', token: mgr.token, id: gate.id }).code, 'wait');
  assert.equal(env.api({ action: 'f.st.cam.ai.now', token: mgr.token, id: 'D33333333-1' }).code, 'not_found', 'no serials, no hidden cameras');
  let lg = env.api({ action: 'f.st.cam.log', token: mgr.token });
  const ai = lg.log.find(x => x.kind === 'ai');
  assert.match(ai.text_en, /2 people, 1 vehicles, gate open/); assert.match(ai.text_hi, /गेट खुला/);
  assert.equal(lg.summary.ai_looks, 1); assert.equal(lg.summary.concerns, 1); assert.equal(lg.summary.unchecked, 1); assert.equal(lg.summary.cameras, 2);
  // mark it checked, with a note
  const ack = env.api({ action: 'f.st.cam.ack', token: mgr.token, log_id: ai.log_id, note: 'Guest bag, <b>returned</b>' });
  assert.equal(ack.ok, true, ack.error); assert.equal(ack.ack_by, 'Suresh'); assert.equal(ack.ack_note, 'Guest bag, breturned/b');
  lg = env.api({ action: 'f.st.cam.log', token: mgr.token });
  assert.equal(lg.summary.unchecked, 0); assert.ok(lg.log.find(x => x.log_id === ai.log_id).ack_at);
  assert.equal(env.api({ action: 'f.st.cam.ack', token: mgr.token, log_id: 'nope' }).code, 'not_found');
  // the surveillance team cannot turn or zoom: the owner fixes the view in Founder OS
  const mv = env.api({ action: 'f.st.cam.ptz', token: mgr.token, id: gate.id, dir: 'left' });
  assert.equal(mv.ok, false); assert.equal(mv.code, 'no_ptz'); assert.equal(ez.ptz, undefined, 'the camera never moved');
  // report what you saw: logged and emailed to the owner
  assert.equal(env.api({ action: 'f.st.cam.report', token: mgr.token, id: gate.id, text: '' }).code, 'note');
  const before = env.mails.length;
  assert.equal(env.api({ action: 'f.st.cam.report', token: mgr.token, id: gate.id, text: 'Stray dog inside the gate', severity: 'high' }).ok, true);
  assert.ok(env.mails.slice(before).some(m => /Urgent: Reported by Suresh · Main gate/.test(m.subject)));
  assert.ok(env.api({ action: 'f.cam.log', token: ft }).log.some(x => x.kind === 'report' && /Stray dog/.test(x.text_en)));
  assert.equal(env.api({ action: 'f.cam.log', token: ft }).summary.unchecked, 1);
  // team alert emails: off by default, on when the owner turns them on, only for the team's own cameras
  ez.alarms = [{ alarmId: 'AL9', deviceSerial: 'G11111111', channelNo: 1, alarmName: 'Person detected', alarmType: 10002, alarmTime: Date.parse('2026-10-15T20:10:00Z') }];
  env.fo.foHourly();
  assert.ok(!env.mails.some(m => m.to === 'suresh@example.com'), 'team emails are off until the owner turns them on');
  assert.equal(env.api({ action: 'f.cam.watch.save', token: ft, watch: { team: 'on' } }).watch.team, 'on');
  ez.alarms = [{ alarmId: 'AL10', deviceSerial: 'G11111111', channelNo: 1, alarmName: 'Person detected', alarmType: 10002, alarmTime: Date.parse('2026-10-15T20:20:00Z') }];
  env.cache.clear(); env.fo.foHourly();
  const tm = env.mails.filter(m => m.to === 'suresh@example.com');
  assert.ok(tm.some(m => /Movement at night: Main gate/.test(m.subject)), 'the surveillance team hears about night movement');
  // the founder can check alerts and turn cameras too
  const fl = env.api({ action: 'f.cam.log', token: ft }).log.find(x => x.kind === 'report');
  assert.equal(env.api({ action: 'f.cam.ack', token: ft, log_id: fl.log_id }).ok, true);
  const fm = env.api({ action: 'f.cam.ptz', token: ft, id: 'G11111111-1', dir: 'zoomin' });
  assert.equal(fm.ok, true, fm.error); assert.deepEqual(ez.ptz, ['start:G11111111:8', 'stop:G11111111:8'], 'only the founder moves cameras');
  assert.equal(env.api({ action: 'f.cam.ptz', token: ft, id: 'A22222222-1', dir: 'up' }).code, 'no_ptz');
  assert.equal(env.api({ action: 'f.cam.ptz', token: ft, id: 'G11111111-1', dir: 'spin' }).code, 'dir');
});
