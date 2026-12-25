// Surveillance intelligence (FoCamIntel.gs): incidents from rules, evidence, health, zones, search, stats, Telegram, recordings.
// Real Apps Script code, in-memory Google, a fake EZVIZ server, a fake Gemini and a fake Telegram.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv } from './gas-mock.mjs';

const CHECKINS = [
  { 'Submitted at': '2026-10-01T10:00:00', Reference: 'ECI-M1', 'Booked through': 'Direct (WhatsApp / phone / website)', Villa: 'Villa Aranya', 'Check-in': '2026-10-16', 'Check-out': '2026-10-18', Adults: 5, 'Main guest': 'Guest Today', Mobile: '9000000013', 'Payment status': 'Fully paid', 'Total ₹': 11600, 'Amount paid ₹': 11600, 'Balance due ₹': 0, 'Paid through': 'Cash' },
];

function fake(opts = {}) {
  const s = { tokens: 0, pics: 0, samePic: false, ai: [], tg: [], rec: [], ...opts };
  s.http = r => {
    const f = r.payload || {};
    if (/api\.telegram\.org/.test(r.url)) {
      const m = r.url.split('/').pop(); s.tg.push({ method: m, chat: f.chat_id, text: f.text || f.caption || '', photo: !!f.photo });
      if (!/bot1234567:[A-Za-z0-9_-]{35}\//.test(r.url)) return { code: 401, body: JSON.stringify({ ok: false, description: 'Unauthorized' }) };
      if (m === 'getMe') return { code: 200, body: JSON.stringify({ ok: true, result: { username: 'apvillas_cam_bot' } }) };
      if (m === 'getUpdates') return { code: 200, body: JSON.stringify({ ok: true, result: [{ message: { chat: { id: 555111, first_name: 'Apoorv', type: 'private' } } }] }) };
      return { code: 200, body: JSON.stringify({ ok: true, result: {} }) };
    }
    if (/generativelanguage/.test(r.url)) {
      const body = String(r.payload); let ans;
      if (/drew zones/.test(body)) { s.ai.push('zone'); ans = s.zoneAnswer || { zones: [] }; }
      else if (/search filters/.test(body)) { s.ai.push('search'); ans = s.searchAnswer || {}; }
      else { s.ai.push('look'); ans = s.aiAnswer || { scene_en: 'Front gate', scene_hi: 'गेट', people: 0, concerns: [] }; }
      return { code: 200, body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(ans) }] } }] }) };
    }
    if (/ezvizlife\.com\/api\//.test(r.url) && Object.values(f).some(v => typeof v !== 'string')) return { code: 200, body: JSON.stringify({ code: '10001', msg: 'format error' }) };
    if (/\/api\/lapp\/token\/get$/.test(r.url)) { s.tokens++; return { code: 200, body: JSON.stringify({ code: '200', data: { accessToken: 'at.' + s.tokens, expireTime: Date.now() + 7 * 864e5, areaDomain: 'https://isgpopen.ezvizlife.com' } }) }; }
    if (/camera\/list$/.test(r.url)) return { code: 200, body: JSON.stringify({ code: '200', page: { total: 3 }, data: [
      { deviceSerial: 'G11111111', channelNo: 1, channelName: 'Gate', status: s.gateOff ? 0 : 1, isEncrypt: 0 },
      { deviceSerial: 'A22222222', channelNo: 1, channelName: 'Aranya hall', status: 1, isEncrypt: 0 },
      { deviceSerial: 'D33333333', channelNo: 1, channelName: 'Divinestay lawn', status: 0, isEncrypt: 1 },
    ] }) };
    if (/device\/capture$/.test(r.url)) return { code: 200, body: JSON.stringify({ code: '200', data: { picUrl: 'https://isgpopen.ezvizlife.com/pic/' + f.deviceSerial + '.jpg' } }) };
    if (/\/pic\//.test(r.url)) { s.pics++; return { code: 200, body: s.samePic ? 'SAMEJPEG'.repeat(50) : 'JPEG' + s.pics + 'x'.repeat(400 + (s.pics % 7)) }; }
    if (/alarm\/list$/.test(r.url)) return { code: 200, body: JSON.stringify({ code: '200', data: s.alarms || [] }) };
    if (/live\/address\/get$/.test(r.url)) {
      s.rec.push(f.type); (s.recAt = s.recAt || []).push([f.startTime, f.stopTime]);
      if (f.type === '2' && !s.card) return { code: 200, body: JSON.stringify({ code: '60062', msg: 'no SD card' }) };
      if (f.type === '3' && !s.cloud) return { code: 200, body: JSON.stringify({ code: '60062', msg: 'no cloud recording' }) };
      return { code: 200, body: JSON.stringify({ code: '200', data: { url: 'https://isgpopen.ezvizlife.com:8883/v3/openlive/' + f.deviceSerial + '_1_2.m3u8?type=' + f.type } }) };
    }
    if (/device\/info$/.test(r.url)) return { code: 200, body: JSON.stringify({ code: '200', data: { model: 'CS-H8c', status: 1, isEncrypt: 0, netType: 'wireless', signal: '78' } }) };
    if (/device\/capacity$/.test(r.url)) return { code: 200, body: JSON.stringify({ code: '200', data: { support_ptz: '1', support_talk: '1', support_defence: '0' } }) };
    return { code: 404, body: '' };
  };
  return s;
}

async function ready(s) {
  const env = makeEnv({ checkins: CHECKINS, http: s.http }); env.fo.foSetup();
  const ft = await env.login();
  const save = login => { const r = env.api({ action: 'f.staffadmin.login.save', token: ft, login }); assert.equal(r.ok, true, r.error); return r; };
  save({ login_id: '9876543210', name: 'Ramesh', pin: '470215', lang: 'hi' });
  save({ login_id: '9123456780', name: 'Archana', pin: '608213', lang: 'hi', role: 'manager', email: 'officer@example.com', property_ids: ['villa-aranya'] });
  const st = (id, pin) => { const r = env.api({ action: 'f.st.login', login_id: id, pin }); assert.equal(r.ok, true, r.error); return r; };
  env.props.set('EZVIZ_APP_KEY', 'KEY'); env.props.set('EZVIZ_APP_SECRET', 'SECRET'); env.props.set('GEMINI_API_KEY', 'g');
  env.api({ action: 'f.cam.save', token: ft, cameras: { 'G11111111-1': { name: 'Main gate', manager: true, ai: true, night: true }, 'A22222222-1': { name: 'Aranya hall', villa: 'villa-aranya', manager: true }, 'D33333333-1': { name: 'Divinestay lawn', villa: 'divinestay' } } });
  env.api({ action: 'f.cam.watch.save', token: ft, watch: { ai_hours: '12', brief_hour: 11, night_from: 23, night_to: 5 } });
  return { env, ft, care: st('9876543210', '470215'), off: st('9123456780', '608213') };
}

test('incidents: rules turn night movement, AI concerns, offline and reports into incidents; repeats join; evidence is kept; statuses with history', async () => {
  const s = fake(); const { env, ft, off, care } = await ready(s);
  s.alarms = [{ alarmId: 'AL1', deviceSerial: 'G11111111', channelNo: 1, alarmName: 'Person detected', alarmType: 10002, alarmTime: Date.parse('2026-10-15T20:10:00Z') }];   // 01:40 IST
  s.aiAnswer = { scene_en: 'Main gate', scene_hi: 'गेट', people: 2, vehicles: 1, gate: 'open', concerns: [{ en: 'Smoke near the gate', hi: 'गेट के पास धुआँ', severity: 'medium' }, { en: 'Lights on in daylight', hi: 'दिन में बत्ती जली', severity: 'low' }] };
  env.fo.foHourly();
  const inc = env.tab('CameraIncidents');
  const night = inc.find(x => x.category === 'night_movement'), fire = inc.find(x => x.category === 'fire_smoke');
  assert.ok(night && night.priority === 'high' && night.status === 'new', 'night movement on a night-alert camera = high');
  assert.ok(fire && fire.priority === 'critical', 'smoke is critical whatever the AI level');
  assert.ok(!inc.some(x => x.category === 'maintenance'), 'a low concern stays in the log only');
  assert.ok(fire.evidence, 'a still is kept as evidence'); assert.ok(env.files.has(fire.evidence));
  assert.ok(env.tab('CameraLog').some(x => x.log_id === fire.log_ids), 'the incident points at its log entry');
  // the same thing again within 3 hours joins the open incident
  s.alarms = [{ alarmId: 'AL2', deviceSerial: 'G11111111', channelNo: 1, alarmName: 'Person detected', alarmType: 10002, alarmTime: Date.parse('2026-10-15T20:40:00Z') }];
  env.clock.advance(3600e3); env.cache.clear(); env.fo.foHourly();
  const n2 = env.tab('CameraIncidents').filter(x => x.category === 'night_movement');
  assert.equal(n2.length, 1); assert.equal(n2[0].count, '2');
  // founder list, update with history; a critical one needs a note to close
  const l = env.api({ action: 'f.ci.list', token: ft });
  assert.equal(l.ok, true, l.error); assert.equal(l.counts.critical, 1); assert.equal(l.incidents[0].priority, 'critical', 'open critical first');
  assert.equal(env.api({ action: 'f.ci.update', token: ft, incident_id: fire.incident_id, status: 'resolved' }).code, 'note');
  const up = env.api({ action: 'f.ci.update', token: ft, incident_id: fire.incident_id, status: 'false_positive', note: 'Cooking smoke from the neighbour' });
  assert.equal(up.ok, true, up.error); assert.equal(up.incident.status, 'false_positive'); assert.ok(up.incident.history.some(h => /neighbour/.test(h.note)));
  // the officer sees incidents for their cameras only, with opaque camera ids, and can investigate; a caretaker cannot
  const ol = env.api({ action: 'f.st.ci.list', token: off.token });
  assert.equal(ol.ok, true, ol.error); assert.ok(ol.incidents.length >= 1); assert.ok(!JSON.stringify(ol).includes('G11111111'));
  const inv = env.api({ action: 'f.st.ci.update', token: off.token, incident_id: night.incident_id, status: 'investigating', note: 'Checking with the guard' });
  assert.equal(inv.ok, true, inv.error); assert.equal(inv.incident.assigned_to, 'Archana');
  assert.equal(env.api({ action: 'f.st.ci.list', token: care.token }).code, 'unknown');
  const ev = env.api({ action: 'f.st.ci.evidence', token: off.token, incident_id: night.incident_id });
  assert.equal(ev.ok, true, ev.error); assert.match(ev.image, /^data:image\/jpeg;base64,/);
  assert.ok(env.tab('Audit').some(a => a.action === 'camera_evidence' && /^staff:9123456780/.test(a.actor)), 'evidence views are logged');
  // a team report becomes an incident; offline opens a camera problem that closes itself when the camera is back
  const cams = env.api({ action: 'f.st.cam.list', token: off.token }).cameras;
  assert.equal(env.api({ action: 'f.st.cam.report', token: off.token, id: cams.find(c => c.name === 'Main gate').id, text: 'Stranger at the gate', severity: 'high' }).ok, true);
  assert.ok(env.tab('CameraIncidents').some(x => x.category === 'team_report' && x.priority === 'high'));
  s.gateOff = true; env.cache.clear(); env.clock.advance(3600e3); env.fo.foHourly();
  assert.ok(env.tab('CameraIncidents').some(x => x.category === 'camera_health' && /offline/.test(x.title_en) && x.status === 'new'));
  s.gateOff = false; env.cache.clear(); env.clock.advance(3600e3); env.fo.foHourly();
  assert.ok(env.tab('CameraIncidents').some(x => x.category === 'camera_health' && /offline/.test(x.title_en) && x.status === 'resolved' && x.resolved_by === 'system'));
});

test('camera health: hourly check per camera, frozen picture found, uptime; health view for founder and officer', async () => {
  const s = fake(); const { env, ft, off } = await ready(s);
  env.fo.foHourly();
  const h = env.tab('CameraHealth');
  assert.equal(h.length, 3); assert.ok(h.some(x => x.cam_name === 'Divinestay lawn' && x.online === 'no' && x.status === 'offline'));
  assert.ok(h.some(x => x.cam_name === 'Main gate' && x.snap === 'ok' && Number(x.bytes) > 0));
  s.samePic = true;
  for (let i = 0; i < 3; i++) { env.clock.advance(3600e3); env.cache.clear(); env.fo.foHourly(); }
  assert.ok(env.tab('CameraHealth').some(x => x.status === 'frozen'));
  const fr = env.tab('CameraIncidents').filter(x => x.category === 'camera_health' && /frozen/.test(x.detail_en));
  assert.ok(fr.length >= 1, 'a frozen picture opens a camera problem');
  env.clock.advance(3600e3); env.cache.clear(); env.fo.foHourly();
  assert.equal(env.tab('CameraIncidents').filter(x => x.category === 'camera_health' && /frozen/.test(x.detail_en)).length, fr.length, 'not opened again while it stays frozen');
  const hv = env.api({ action: 'f.ci.health', token: ft });
  assert.equal(hv.ok, true, hv.error); const g = hv.cameras.find(c => c.name === 'Main gate');
  assert.equal(g.uptime, 100); assert.ok(g.checks >= 5); assert.ok(g.problems >= 1);
  assert.equal(hv.cameras.find(c => c.name === 'Divinestay lawn').uptime, 0);
  const oh = env.api({ action: 'f.st.ci.health', token: off.token });
  assert.deepEqual(oh.cameras.map(c => c.name).sort(), ['Aranya hall', 'Main gate']);
});

test('zones: founder draws zones with rules; AI counts inside each zone; rules decide (restricted = critical + email, too many people, vehicles)', async () => {
  const s = fake(); const { env, ft, off } = await ready(s);
  const zones = [
    { id: 'z1', name: 'Back gate', type: 'restricted', points: [[0.1, 0.1], [0.4, 0.1], [0.4, 0.5], [0.1, 0.5]] },
    { id: 'z2', name: 'Parking', type: 'parking', points: [[0.5, 0.5], [0.9, 0.5], [0.9, 0.9]], rules: { max_vehicles: 2 } },
    { id: 'z3', name: 'Lawn', type: 'common', points: [[0, 0], [1, 0], [1, 1]], rules: { max_people: 5 } },
    { id: 'zx', name: 'Bad', type: 'custom', points: [[0, 0], [1, 1]] },
  ];
  assert.match(env.api({ action: 'f.ci.zones.save', token: off.token, id: 'G11111111-1', zones }).error, /sign in|role|Unknown/i);
  const sv = env.api({ action: 'f.ci.zones.save', token: ft, id: 'G11111111-1', zones });
  assert.equal(sv.ok, true, sv.error); assert.equal(sv.zones.length, 3, 'a zone needs 3 points');
  s.zoneAnswer = { zones: [{ id: 'z1', people: 1, vehicles: 0, confidence: 80 }, { id: 'z2', people: 0, vehicles: 3, confidence: 90 }, { id: 'z3', people: 7, vehicles: 0, confidence: 70 }] };
  const before = env.mails.length;
  const r = env.api({ action: 'f.ci.zones.check', token: ft, id: 'G11111111-1' });
  assert.equal(r.ok, true, r.error); assert.equal(r.zones.length, 3);
  const inc = env.tab('CameraIncidents');
  assert.ok(inc.some(x => x.category === 'zone' && x.priority === 'critical' && /Back gate/.test(x.title_en)));
  assert.ok(inc.some(x => x.category === 'crowd' && x.priority === 'high'));
  assert.ok(inc.some(x => x.category === 'vehicle' && /limit 2 vehicles/.test(x.detail_en)));
  assert.ok(env.mails.slice(before).some(m => /^Critical: Person in Back gate/.test(m.subject)), 'a critical zone incident is emailed at once');
  assert.ok(env.tab('CameraLog').filter(x => x.kind === 'zone').length === 3);
  assert.equal(env.api({ action: 'f.ci.zones.check', token: ft, id: 'G11111111-1' }).code, 'wait', 'rate-limited');
  // unsure AI: high, not critical, and says so
  env.cache.clear(); s.zoneAnswer = { zones: [{ id: 'z1', people: 1, vehicles: 0, confidence: 30 }] };
  env.api({ action: 'f.ci.update', token: ft, incident_id: inc.find(x => x.category === 'zone').incident_id, status: 'resolved', note: 'Gardener' });
  env.api({ action: 'f.ci.zones.check', token: ft, id: 'G11111111-1' });
  assert.ok(env.tab('CameraIncidents').some(x => x.category === 'zone' && x.priority === 'high' && /not sure/.test(x.detail_en)));
  // zones run with the scheduled AI look too
  env.cache.clear(); const z0 = s.ai.filter(x => x === 'zone').length; env.fo.foHourly();
  assert.equal(s.ai.filter(x => x === 'zone').length, z0 + 1);
});

test('search in plain words: AI turns the question into filters; rules without AI; only the asker\'s cameras', async () => {
  const s = fake(); const { env, ft, off } = await ready(s);
  s.alarms = [{ alarmId: 'AL1', deviceSerial: 'G11111111', channelNo: 1, alarmName: 'Person detected', alarmType: 10002, alarmTime: Date.parse('2026-10-15T20:10:00Z') }];
  s.aiAnswer = { scene_en: 'Parking', scene_hi: 'पार्किंग', people: 3, vehicles: 2, concerns: [] };
  env.fo.foHourly();
  s.searchAnswer = { from: '2026-10-15', to: '2026-10-16', hour_from: 0, hour_to: 5, cameras: ['Main gate'], kinds: ['motion'], categories: [], min_people: null, min_vehicles: null, words: [], incidents_only: false };
  const r = env.api({ action: 'f.ci.search', token: ft, q: 'Show movement at the main gate after midnight' });
  assert.equal(r.ok, true, r.error); assert.equal(r.how, 'ai'); assert.equal(r.results.length, 1); assert.equal(r.results[0].kind, 'motion');
  assert.match(r.explain, /Main gate/); assert.match(r.note, /does not search through video/);
  // vehicles via the rules (no AI)
  const v = env.api({ action: 'f.ci.search', token: ft, q: 'vehicles today', ai: false });
  assert.equal(v.how, 'rules'); assert.ok(v.results.some(x => x.kind === 'ai' && /2 vehicles/.test(x.text_en)));
  // the officer never gets another villa's camera, even if the AI names it
  s.searchAnswer = { cameras: ['Divinestay lawn'], kinds: [] };
  const o = env.api({ action: 'f.st.ci.search', token: off.token, q: 'divinestay' });
  assert.equal(o.ok, true, o.error); assert.deepEqual(o.filters.cameras, []); assert.ok(o.results.every(x => x.cam_name !== 'Divinestay lawn'));
});

test('stats and weekly report come only from the log; Telegram alerts after the founder pastes a bot token; recordings; what a camera supports', async () => {
  const s = fake(); const { env, ft, off } = await ready(s);
  s.alarms = [{ alarmId: 'AL1', deviceSerial: 'G11111111', channelNo: 1, alarmName: 'Motion', alarmType: 10000, alarmTime: Date.parse('2026-10-15T20:10:00Z') }];
  s.aiAnswer = { scene_en: 'Gate', scene_hi: 'गेट', people: 4, vehicles: 1, concerns: [] };
  env.fo.foHourly();
  const st = env.api({ action: 'f.ci.stats', token: ft, days: 7 });
  assert.equal(st.ok, true, st.error); assert.equal(st.days.length, 7); assert.equal(st.totals.motion, 1); assert.equal(st.hours[1], 1, '01:40 IST');
  assert.equal(st.days[6].people_max, 4); assert.equal(st.categories.night_movement, 1);
  const rep = env.api({ action: 'f.ci.report', token: ft, days: 7 });
  assert.match(rep.text, /Movement the cameras detected: 1/); assert.match(rep.text, /not from continuous video/);
  // Telegram: bad token refused, good one checked with Telegram and never returned; pick the chat; critical goes with the photo
  assert.match(env.api({ action: 'f.ci.tg.save', token: ft, tg_token: 'x' }).error, /does not look right/);
  const TOK = '1234567:' + 'A'.repeat(35);
  const ok = env.api({ action: 'f.ci.tg.save', token: ft, tg_token: TOK });
  assert.equal(ok.ok, true, ok.error); assert.deepEqual(ok.telegram, { token: true, chat: false, bot: 'apvillas_cam_bot' }); assert.ok(!JSON.stringify(ok).includes(TOK));
  assert.equal(env.api({ action: 'f.ci.tg.save', token: off.token, tg_token: TOK }).ok, false);
  const fc = env.api({ action: 'f.ci.tg.find', token: ft }); assert.deepEqual(fc.chats, [{ id: '555111', name: 'Apoorv', type: 'private' }]);
  assert.equal(env.api({ action: 'f.ci.tg.chat', token: ft, chat_id: '555111' }).sent, true);
  s.aiAnswer = { scene_en: 'Gate', people: 1, concerns: [{ en: 'Someone climbing the wall', severity: 'high' }] };
  env.cache.clear(); env.api({ action: 'f.cam.ai.now', token: ft, id: 'G11111111-1' });
  const sent = s.tg.filter(x => x.method === 'sendPhoto');
  assert.equal(sent.length, 1); assert.match(sent[0].text, /CRITICAL · Someone may be climbing in/); assert.equal(sent[0].chat, '555111');
  // medium alerts are not sent when the founder asked for high and up
  s.aiAnswer = { scene_en: 'Gate', people: 0, concerns: [{ en: 'A stray dog inside', severity: 'medium' }] };
  env.cache.clear(); env.api({ action: 'f.cam.ai.now', token: ft, id: 'A22222222-1' });
  assert.equal(s.tg.filter(x => /sendPhoto|sendMessage/.test(x.method) && /dog|Animal/.test(x.text)).length, 0);
  // recordings: memory card first, then EZVIZ cloud; a clear answer when neither has it
  const inc = env.tab('CameraIncidents')[0];
  const nr = env.api({ action: 'f.ci.rec', token: ft, incident_id: inc.incident_id });
  assert.equal(nr.code, 'no_recording'); assert.match(nr.error, /memory card/);
  s.cloud = true; const rr = env.api({ action: 'f.ci.rec', token: ft, incident_id: inc.incident_id });
  assert.equal(rr.ok, true, rr.error); assert.equal(rr.source, 'EZVIZ cloud');
  // capabilities as EZVIZ reports them
  const cp = env.api({ action: 'f.ci.caps', token: ft, id: 'G11111111-1' });
  assert.equal(cp.caps.model, 'CS-H8c'); assert.ok(cp.caps.ptz); assert.ok(cp.caps.supports.indexOf('defence') < 0);
  // settings: founder only
  const ss = env.api({ action: 'f.ci.set.save', token: ft, set: { tg_min: 'critical', quiet: 'on', quiet_from: 22, quiet_to: 7, keep_days: 14 } });
  assert.equal(ss.set.keep_days, 14); assert.equal(ss.set.tg_min, 'critical');
});

test('photo backup in Drive: every hourly still saved per day folder, founder sees the folder, old days trashed, can be turned off', async () => {
  const s = fake(); const { env, ft } = await ready(s);
  env.fo.foHourly();
  const day = d => env.folder.kids.find(k => k.getName() === d && !k.trashed);
  const filesIn = f => [...env.files.values()].filter(b => b.parent === f.getId());
  const d1 = day('2026-10-16'); assert.ok(d1, 'a folder for today');
  const pics = filesIn(d1); assert.equal(pics.length, 2, 'the two online cameras without encryption');
  assert.ok(pics.every(b => /^(Main gate|Aranya hall) 2026-10-16 12-00\.jpg$/.test(b.name) && b.type === 'image/jpeg'), pics.map(b => b.name).join());
  let g = env.api({ action: 'f.cb.get', token: ft });
  assert.equal(g.ok, true, g.error); assert.equal(g.set.on, 'on'); assert.equal(g.set.keep_days, 30); assert.equal(g.today, 2); assert.match(g.url, /^https:\/\/drive\.google\.com\//);
  // 31 days later the old day goes to the trash, the new day is kept
  env.clock.advance(31 * 864e5); env.cache.clear(); env.fo.foHourly();
  assert.equal(day('2026-10-16'), undefined, 'older than 30 days: trashed'); assert.ok(day('2026-11-16'));
  // keep period is limited to 7..60 days; off stops new photos
  const ft2 = await env.login();
  g = env.api({ action: 'f.cb.save', token: ft2, set: { on: 'off', keep_days: 500 } });
  assert.equal(g.ok, true, g.error); assert.equal(g.set.on, 'off'); assert.equal(g.set.keep_days, 30);
  const before = env.files.size; env.clock.advance(3600e3); env.cache.clear(); env.fo.foHourly();
  assert.equal(env.files.size, before, 'no new photos while off');
  assert.ok(env.tab('CameraHealth').length >= 6, 'the health check itself goes on');
  g = env.api({ action: 'f.cb.save', token: ft2, set: { on: 'on', keep_days: 14 } }); assert.equal(g.set.keep_days, 14);
});

test('recordings: play a camera from an exact date and time (card first), save it for a report, play the saved window again', async () => {
  const s = fake({ card: true }); const { env, ft } = await ready(s);
  // now is 16 Oct 2026, 12:00 India time
  let r = env.api({ action: 'f.cb.rec', token: ft, id: 'G11111111-1', from: '2026-10-15T21:40', minutes: 10 });
  assert.equal(r.ok, true, r.error); assert.equal(r.source, 'memory card'); assert.match(r.url, /^https:\/\/isgpopen\.ezvizlife\.com/);
  assert.deepEqual(s.recAt.pop(), ['2026-10-15 21:40:00', '2026-10-15 21:50:00']); assert.equal(r.from_nice, '15 Oct 2026, 9:40 PM');
  assert.equal(env.api({ action: 'f.cb.rec', token: ft, id: 'G11111111-1', from: '2026-10-16T13:00', minutes: 5 }).code, 'time', 'the future is refused');
  assert.equal(env.api({ action: 'f.cb.rec', token: ft, id: 'G11111111-1', from: 'yesterday' }).code, 'time');
  assert.equal(env.api({ action: 'f.cb.rec', token: ft, id: 'G11111111-1', from: '2026-10-16T11:58', minutes: 30 }).to, '2026-10-16 12:00:00', 'never past now');
  assert.equal(env.api({ action: 'f.cb.rec', token: ft, id: 'G11111111-1', from: '2026-10-15T08:00', minutes: 99 }).minutes, 30, 'at most 30 minutes');
  assert.equal(env.api({ action: 'f.cb.rec', token: ft, id: 'D33333333-1', from: '2026-10-15T08:00' }).code, 'encrypted');
  // save for a report: a low incident with the exact window; its Recording button plays that window
  const m = env.api({ action: 'f.cb.mark', token: ft, id: 'G11111111-1', from: '2026-10-15T21:40', minutes: 10, note: 'Car hit the gate' });
  assert.equal(m.ok, true, m.error); assert.equal(m.when, '15 Oct 2026, 9:40 PM to 9:50 PM (India time)');
  const inc = env.tab('CameraIncidents').find(x => x.incident_id === m.incident_id);
  assert.equal(inc.category, 'recording'); assert.equal(inc.priority, 'low'); assert.match(inc.detail_en, /Main gate, 15 Oct 2026, 9:40 PM to 9:50 PM \(India time\)\. Car hit the gate/);
  assert.equal(env.mails.filter(x => /Recording saved/.test(x.subject || '')).length, 0, 'no alert for a saved recording');
  r = env.api({ action: 'f.ci.rec', token: ft, incident_id: m.incident_id });
  assert.equal(r.ok, true, r.error); assert.deepEqual(s.recAt.pop(), ['2026-10-15 21:40:00', '2026-10-15 21:50:00']);
  // no card and no cloud: a plain message
  s.card = false; r = env.api({ action: 'f.cb.rec', token: ft, id: 'G11111111-1', from: '2026-10-15T21:40' });
  assert.equal(r.code, 'no_recording'); assert.match(r.error, /memory card/);
});
