/**
 * AP Villas Founder OS · EZVIZ cameras (paste as a new file "FoCameras" after FoStaffManager).
 *
 * Live view of the property's EZVIZ Wi-Fi cameras inside Founder OS (Cameras) and the staff manager's app (/staff/, Cameras tab).
 * Uses the EZVIZ Open Platform (international): https://open.ezvizlife.com
 *   1. Script Properties (never in the repo): EZVIZ_APP_KEY, EZVIZ_APP_SECRET from the EZVIZ Open Platform developer console
 *      (Account Settings → Appkey management), for the same EZVIZ account the cameras are on. The founder pastes them once in
 *      Founder OS → Cameras → Names, AI & alerts → Connect EZVIZ (f.cam.keys), because the Apps Script settings page turns
 *      read-only after 50 properties. EZVIZ_API = the regional platform the developer account is on (India: iindiaopen.ezviz.com).
 *   2. The server gets an access token (valid about 7 days, kept in Script Properties and refreshed by itself), reads the camera
 *      list and, when someone taps a camera, asks EZVIZ for a short-lived HLS live address (10 minutes) for that one camera.
 *      The address goes only to a signed-in founder / manager; nothing is recorded or stored here, and every view is in the Audit tab.
 *   3. HLS works only for cameras with "Video encryption" (Image encryption) turned off in the EZVIZ app. A camera that is still
 *      encrypted is shown as such, with what to do. Optional EZVIZ_CODE_<SERIAL> = that camera's verification code, sent with the
 *      request for models that accept it.
 * Watching for you (foCamHourly_, every hour from foHourly; no paid EZVIZ service needed):
 *   - offline / back online per camera (email when one goes offline);
 *   - motion and person events the cameras already detect themselves (EZVIZ alarm messages; turn on Motion detection / Human
 *     detection in the EZVIZ app), saved in the CameraLog tab, with an email for events at night on cameras marked "night alerts";
 *   - "AI look": at the hours the founder picks, a still from each camera marked "AI look" is checked by the same free Gemini / Groq
 *     keys as the cleaning photos for things that need attention (gate open, water on the floor, smoke, mess, lights left on, view
 *     blocked). It counts people but never identifies anyone. A high concern is emailed at once;
 *   - a morning property update email with all of the above for the last 24 hours.
 * Who sees what: Founder OS role manager or founder: every camera. Staff manager: only cameras marked "manager can see" by the
 * founder and in the villas their login may see (a camera with no villa = common area). Caretakers never see cameras.
 */
const FO_CAM = { BASE: 'https://open.ezvizlife.com', LIVE_S: 600, LIST_TTL_S: 300, SNAP_TTL_S: 20, PAGE: 50, MAX: 200 };
const FO_CAM_ERR = {
  '10001': 'EZVIZ says a value in the request is wrong.', '10002': 'The EZVIZ access token expired.', '10005': 'This EZVIZ AppKey is frozen.',
  '10017': 'EZVIZ does not know this AppKey. Check EZVIZ_APP_KEY, and that the app was made on the international EZVIZ Open Platform.',
  '10030': 'The EZVIZ AppKey and AppSecret do not match.', '10031': 'The EZVIZ app is limited. Check it in the EZVIZ Open Platform console.',
  '20002': 'EZVIZ cannot find this camera on the account.', '20007': 'The camera is offline (no power or no Wi-Fi).', '20008': 'The camera did not answer in time.',
  '20014': 'The camera serial number is not right.', '20018': 'This EZVIZ account does not own this camera.', '49999': 'EZVIZ had a problem. Try again in a moment.',
  '60019': 'Video encryption is on for this camera.', '60020': 'This camera does not support the request.', '60060': 'Video encryption is on for this camera.',
};
function foCamProps_() { return PropertiesService.getScriptProperties(); }
function foCamReady_() { const p = foCamProps_(); return !!(p.getProperty('EZVIZ_APP_KEY') && p.getProperty('EZVIZ_APP_SECRET')); }
function foCamBase_() { const v = String(foCamProps_().getProperty('EZVIZ_API') || '').trim().replace(/\/+$/, ''); return /^https:\/\/[a-z0-9.-]+\.(ezvizlife\.com|ezviz\.com|ys7\.com)$/i.test(v) ? v : FO_CAM.BASE; }
function foCamErr_(code, msg) { return FO_CAM_ERR[String(code)] || ('EZVIZ: ' + String(msg || code || 'no answer').slice(0, 160)); }
function foCamPost_(url, form) {
  let r; try { r = UrlFetchApp.fetch(url, { method: 'post', payload: Object.fromEntries(Object.entries(form || {}).map(([k, v]) => [k, String(v)])), muteHttpExceptions: true }); } catch (e) { return { code: 'net', msg: 'EZVIZ could not be reached.' }; }
  let j = null; try { j = JSON.parse(r.getContentText()); } catch (e) {}
  if (!j) return { code: 'http' + r.getResponseCode(), msg: 'EZVIZ did not answer properly (HTTP ' + r.getResponseCode() + ').' };
  j.code = String(j.code); return j;
}
/** Access token + the regional API address EZVIZ gives for this account. Kept until an hour before it expires. */
function foCamToken_(force) {
  const p = foCamProps_(), key = p.getProperty('EZVIZ_APP_KEY'), secret = p.getProperty('EZVIZ_APP_SECRET');
  if (!key || !secret) return { ok: false, code: 'setup', error: 'Cameras are not connected yet: paste the EZVIZ AppKey and AppSecret under Cameras → Names, AI & alerts → Connect EZVIZ.' };
  const fp = foHmac_('ez:' + key + ':' + secret).slice(0, 16);
  let t = null; try { t = JSON.parse(p.getProperty('FO_EZ_TOKEN') || 'null'); } catch (e) {}
  if (!force && t && t.fp === fp && t.exp - Date.now() > 3600000) return { ok: true, token: t.token, area: t.area };
  const ask = h => foCamPost_(h + '/api/lapp/token/get', { appKey: key, appSecret: secret });
  let host = foCamBase_().replace(/\.ezviz\.com$/i, '.ezvizlife.com'), j = ask(host); if (/^(http|net)/.test(j.code) && host !== FO_CAM.BASE) { host = FO_CAM.BASE; j = ask(host); }
  if (j.code !== '200' || !j.data || !j.data.accessToken) { foAudit_('system', 'camera_token', j.code + ' ' + String(j.msg || '').slice(0, 80), 'failed'); return { ok: false, code: 'token', error: foCamErr_(j.code, j.msg) }; }
  const area = /^https:\/\/[a-z0-9.-]+\.(ezvizlife\.com|ezviz\.com|ys7\.com)\/?$/i.test(String(j.data.areaDomain || '')) ? String(j.data.areaDomain).replace(/\/+$/, '') : host;
  t = { token: j.data.accessToken, area, exp: foNum_(j.data.expireTime) || Date.now() + 6 * 86400000, fp };
  p.setProperty('FO_EZ_TOKEN', JSON.stringify(t));
  return { ok: true, token: t.token, area };
}
/** One EZVIZ call with the access token; an expired token is renewed once. */
function foCamCall_(path, form) {
  let tk = foCamToken_(false); if (!tk.ok) return { code: tk.code, msg: tk.error, setup: tk.code === 'setup' };
  let j = foCamPost_(tk.area + path, Object.assign({ accessToken: tk.token }, form || {}));
  if (j.code === '10002') { tk = foCamToken_(true); if (!tk.ok) return { code: tk.code, msg: tk.error }; j = foCamPost_(tk.area + path, Object.assign({ accessToken: tk.token }, form || {})); }
  return j;
}
function foCamId_(serial, ch) { return String(serial || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 32) + '-' + (Math.max(1, Math.round(foNum_(ch))) || 1); }
/** Every camera channel on the EZVIZ account (cached 5 minutes). */
function foCamDevices_(fresh) {
  const c = CacheService.getScriptCache(), hit = !fresh && c.get('FO_EZ_LIST'); if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  const out = []; let err = '';
  for (let page = 0; page * FO_CAM.PAGE < FO_CAM.MAX; page++) {
    const j = foCamCall_('/api/lapp/camera/list', { pageStart: page, pageSize: FO_CAM.PAGE });
    if (j.code !== '200') { err = foCamErr_(j.code, j.msg); break; }
    (Array.isArray(j.data) ? j.data : []).forEach(x => out.push({ id: foCamId_(x.deviceSerial, x.channelNo), serial: String(x.deviceSerial || ''), channel: Math.max(1, foNum_(x.channelNo)) || 1,
      ez_name: foClean_(x.channelName || x.deviceName || x.deviceSerial, 60).replace(/[<>]/g, ''), online: String(x.status) === '1', encrypted: String(x.isEncrypt) === '1' }));
    const total = foNum_(j.page && j.page.total); if (!total || (page + 1) * FO_CAM.PAGE >= total || !(Array.isArray(j.data) && j.data.length)) break;
  }
  const res = { cameras: out, error: out.length ? '' : err };
  if (!err) c.put('FO_EZ_LIST', JSON.stringify(res), FO_CAM.LIST_TTL_S);
  return res;
}
/** The founder's names, villas and "manager can see" flags (Settings key "cameras"). */
function foCamConfig_() { let o = {}; try { o = JSON.parse((typeof foSettings_ === 'function' ? foSettings_() : {}).cameras || '{}') || {}; } catch (e) { o = {}; } return o; }
/** The cameras one viewer may see. scope: { all: true } for Founder OS, or { staff } for a staff manager. */
function foCamVisible_(scope, fresh) {
  const d = foCamDevices_(fresh), cfg = foCamConfig_(), props = foRows_('Properties'), pname = id => (props.find(p => p.property_id === id) || {}).name || '';
  const list = d.cameras.map((x, i) => { const k = cfg[x.id] || {}; return Object.assign({}, x, { name: k.name || x.ez_name, villa: k.villa || '', villa_name: k.villa ? pname(k.villa) : '', manager: k.manager === 'yes', hidden: k.hidden === 'yes', ai: cfg[x.id] ? k.ai === 'yes' : true, night: cfg[x.id] ? k.night === 'yes' : true, stills: k.stills === 'yes', order: k.order != null ? foNum_(k.order) : 100 + i }); })
    .filter(x => scope.all ? true : !x.hidden && x.manager && (!x.villa || foStaffAllowed_(scope.staff, x.villa)))
    .sort((a, b) => a.order - b.order || (a.name < b.name ? -1 : 1));
  return { cameras: list, error: d.error };
}
/** Staff see an opaque camera id, never the device serial number. */
function foCamSid_(id) { return 'c' + foHmac_('cam:' + id).replace(/[^A-Za-z0-9]/g, '').slice(0, 14); }
function foCamFind_(scope, id) { id = String(id || ''); return foCamVisible_(scope).cameras.find(x => scope.all ? x.id === id : foCamSid_(x.id) === id); }
/** A live HLS address for one camera, valid 10 minutes. */
function foCamLive_(scope, b, actor) {
  if (!foCamReady_()) return { ok: false, code: 'setup', error: foCamToken_().error };
  const cam = foCamFind_(scope, b.id); if (!cam) return { ok: false, code: 'not_found', error: 'Camera not found.' };
  const form = { deviceSerial: cam.serial, channelNo: cam.channel, protocol: 2, quality: b.hd ? 1 : 2, expireTime: FO_CAM.LIVE_S, type: 1 };
  const code = foCamProps_().getProperty('EZVIZ_CODE_' + cam.serial.toUpperCase()); if (code) form.code = code;
  const j = foCamCall_('/api/lapp/live/address/get', form);
  const url = j.data && String(j.data.url || '');
  if (j.code !== '200' || !/^https:\/\/[a-z0-9.-]+\.(ezvizlife\.com|ezviz\.com|ys7\.com)(:\d{2,5})?\//i.test(url)) {
    foAudit_(actor, 'camera_live', cam.id + ' ' + j.code, 'failed');
    const enc = j.code === '60019' || j.code === '60060' || (cam.encrypted && !code);
    return { ok: false, code: enc ? 'encrypted' : j.code === '20007' ? 'offline' : 'ezviz', error: enc ? 'Video encryption is on for this camera. Turn it off in the EZVIZ app (camera → Settings → Video encryption), then try again.' : foCamErr_(j.code, j.msg) };
  }
  foAudit_(actor, 'camera_live', cam.id + ' ' + cam.name + (b.hd ? ' HD' : ''), 'ok');
  return { url, expires_in: FO_CAM.LIVE_S, camera: { id: cam.id, name: cam.name, villa_name: cam.villa_name } };
}
/** A still picture from one camera (EZVIZ takes it now), passed through as a data URL so the picture link never reaches the browser. */
function foCamSnap_(scope, b, actor) {
  const cam = foCamFind_(scope, b.id); if (!cam) return { ok: false, code: 'not_found', error: 'Camera not found.' };
  const c = CacheService.getScriptCache(), ck = 'FO_EZ_SNAP_' + cam.id, hit = c.get(ck); if (hit) return { image: hit, cached: true };
  const j = foCamCall_('/api/lapp/device/capture', { deviceSerial: cam.serial, channelNo: cam.channel });
  const pic = j.data && String(j.data.picUrl || '');
  if (j.code !== '200' || !/^https:\/\//i.test(pic)) return { ok: false, code: j.code === '20007' ? 'offline' : 'ezviz', error: foCamErr_(j.code, j.msg) };
  let r; try { r = UrlFetchApp.fetch(pic, { muteHttpExceptions: true }); } catch (e) { return { ok: false, code: 'ezviz', error: 'The picture could not be downloaded.' }; }
  if (r.getResponseCode() !== 200) return { ok: false, code: 'ezviz', error: 'The picture could not be downloaded.' };
  const img = 'data:image/jpeg;base64,' + Utilities.base64Encode(r.getBlob ? r.getBlob().getBytes() : r.getContent());
  if (img.length < 90000) c.put(ck, img, FO_CAM.SNAP_TTL_S);
  foAudit_(actor, 'camera_snapshot', cam.id + ' ' + cam.name, 'ok');
  return { image: img };
}

// ---------------------------------------------------------------- routes ----------------
/** Founder OS (FoCore.gs adds these): manager and founder roles watch; only the founder names cameras and decides who sees them. */
function foCamRoutes_() {
  return {
    'f.cam.list': [(b, u) => { const r = foCamVisible_({ all: true }, !!b.fresh); return { ready: foCamReady_(), cameras: r.cameras, error: r.error, villas: foRows_('Properties').filter(p => p.active !== 'no').map(p => ({ id: p.property_id, name: p.name })), founder: u.role === 'founder' }; }, 'manager'],
    'f.cam.live': [(b, u) => foCamLive_({ all: true }, b, u.email), 'manager'],
    'f.cam.snap': [(b, u) => foCamSnap_({ all: true }, b, u.email), 'manager'],
    'f.cam.save': [foCamSave_, 'founder'],
    'f.cam.log': [(b, u) => { const log = foCamLogRows_({ all: true }, Math.max(1, Math.min(30, Math.round(foNum_(b.days)) || 7))); return { log, summary: foCamSummary_(log, foCamVisible_({ all: true }).cameras.filter(c => !c.hidden)), watch: foCamWatchSet_() }; }, 'manager'],
    'f.cam.ai.now': [(b, u) => { const cam = foCamFind_({ all: true }, b.id); if (!cam) return { ok: false, error: 'Camera not found.' }; const r = foCamAiCheck_(cam, u.email); return r.ok === false ? r : { note: r }; }, 'manager'],
    'f.cam.watch.save': [foCamWatchSave_, 'founder'],
    'f.cam.ack': [(b, u) => foCamAck_({ all: true }, b, u.email, u.email), 'manager'],
    'f.cam.ptz': [(b, u) => foCamPtz_({ all: true }, b, u.email), 'manager'],
    'f.cam.keys': [foCamKeys_, 'founder'],
    'f.cam.test': [(b, u) => { const t = foCamToken_(true); foAudit_(u.email, 'camera_test', t.ok ? 'ok' : t.code, t.ok ? 'ok' : 'failed'); if (!t.ok) return { ok: false, error: t.error, code: t.code }; CacheService.getScriptCache().remove('FO_EZ_LIST'); const d = foCamDevices_(true); return { connected: true, region: t.area.replace(/^https:\/\//, ''), cameras: d.cameras.length, error: d.error }; }, 'founder'],
  };
}
/** Founder pastes the AppKey / AppSecret once. They go only into Script Properties; the answer never contains them. */
const FO_CAM_REGIONS = { india: 'https://iindiaopen.ezvizlife.com', singapore: 'https://isgpopen.ezvizlife.com', europe: 'https://ieuopen.ezvizlife.com', north_america: 'https://iusopen.ezvizlife.com', south_america: 'https://isaopen.ezvizlife.com' };
function foCamKeys_(b, user) {
  const p = foCamProps_();
  if (b.remove === true) { ['EZVIZ_APP_KEY', 'EZVIZ_APP_SECRET', 'FO_EZ_TOKEN', 'FO_EZ_STATE'].forEach(k => p.deleteProperty(k)); CacheService.getScriptCache().remove('FO_EZ_LIST'); foAudit_(user.email, 'camera_keys', 'removed', 'ok'); return { ready: false }; }
  const key = String(b.app_key || '').trim(), secret = String(b.app_secret || '').trim(), region = String(b.region || 'india');
  if (!/^[A-Za-z0-9]{16,64}$/.test(key)) return { ok: false, error: 'That AppKey does not look right: copy it again from EZVIZ (Account Settings → Appkey management).' };
  if (!/^[A-Za-z0-9]{16,64}$/.test(secret)) return { ok: false, error: 'That AppSecret does not look right: press Check, then Copy next to Secret in EZVIZ, and paste it again.' };
  if (!FO_CAM_REGIONS[region]) return { ok: false, error: 'Pick the EZVIZ region your developer account is on.' };
  p.setProperties({ EZVIZ_APP_KEY: key, EZVIZ_APP_SECRET: secret, EZVIZ_API: FO_CAM_REGIONS[region] });
  p.deleteProperty('FO_EZ_TOKEN'); CacheService.getScriptCache().remove('FO_EZ_LIST');
  const t = foCamToken_(true);
  foAudit_(user.email, 'camera_keys', 'saved · ' + region + ' · ' + (t.ok ? 'token ok' : t.code), t.ok ? 'ok' : 'failed');
  if (!t.ok) return { ok: false, saved: true, error: 'Keys saved, but EZVIZ did not accept them: ' + t.error };
  const d = foCamDevices_(true);
  return { connected: true, region: t.area.replace(/^https:\/\//, ''), cameras: d.cameras.length, error: d.error };
}
/** Staff manager app (added by FoStaffManager.gs to the manager's own routes). */
function foCamStaffRoutes_() {
  return {
    'f.st.cam.list': (b, st) => { if (!foCamReady_()) return { ready: false, cameras: [] }; const r = foCamVisible_({ staff: st }); return { ready: true, cameras: r.cameras.map(x => ({ id: foCamSid_(x.id), name: x.name, villa_name: x.villa_name, online: x.online, encrypted: x.encrypted, stills: x.stills })), error: r.error }; },
    'f.st.cam.live': (b, st) => foCamLive_({ staff: st }, b, foStaffActor_(st)),
    'f.st.cam.snap': (b, st) => foCamSnap_({ staff: st }, b, foStaffActor_(st)),
    'f.st.cam.log': (b, st) => { const scope = { staff: st }, log = foCamLogRows_(scope, Math.max(1, Math.min(7, Math.round(foNum_(b.days)) || 3))); return { summary: foCamSummary_(log, foCamVisible_(scope).cameras),
      log: log.map(x => ({ log_id: x.log_id, ts: x.ts, cam_id: foCamSid_(x.cam_id), cam_name: x.cam_name, kind: x.kind, severity: x.severity, text_en: x.text_en, text_hi: x.text_hi, people: x.people, ack_by: x.ack_by, ack_at: x.ack_at, ack_note: x.ack_note })) }; },
    'f.st.cam.ai.now': (b, st) => foCamAiNow_({ staff: st }, b, foStaffActor_(st)),
    'f.st.cam.ack': (b, st) => foCamAck_({ staff: st }, b, foStaffActor_(st), st.name),
    'f.st.cam.ptz': (b, st) => foCamPtz_({ staff: st }, b, foStaffActor_(st)),
    'f.st.cam.report': (b, st) => foCamReport_({ staff: st }, b, foStaffActor_(st), st.name),
  };
}
function foCamSave_(b, user) {
  const known = foRows_('Properties').map(p => p.property_id), out = {};
  Object.keys(b.cameras || {}).slice(0, FO_CAM.MAX).forEach(id => {
    if (!/^[A-Za-z0-9]{1,32}-\d{1,3}$/.test(id)) return;
    const x = b.cameras[id] || {};
    const yes = v => v === true || v === 'yes' ? 'yes' : '';
    out[id] = { name: foClean_(x.name, 60).replace(/[<>]/g, '').trim(), villa: known.indexOf(x.villa) >= 0 ? x.villa : '', manager: yes(x.manager), hidden: yes(x.hidden), ai: yes(x.ai), night: yes(x.night), stills: yes(x.stills), order: Math.max(0, Math.min(999, Math.round(foNum_(x.order)))) };
  });
  foSettingSet_('cameras', JSON.stringify(out));
  foAudit_(user.email, 'camera_settings', Object.keys(out).length + ' cameras · manager can see ' + Object.keys(out).filter(k => out[k].manager).length, 'ok');
  return { saved: Object.keys(out).length };
}

// ---------------------------------------------------------------- surveillance tools: check alerts, AI on demand, turn / zoom, report ----------------
/** Counts for the top of Alerts / Events & AI: last 24 hours, plus alerts nobody has checked yet. */
function foCamSummary_(log, cams) {
  const since = Date.now() - 864e5, d = log.filter(x => Date.parse(x.ts) >= since), need = x => x.severity !== 'low' && x.kind !== 'online';
  return { movement: d.filter(x => x.kind === 'motion').length, night: d.filter(x => x.kind === 'motion' && x.severity !== 'low').length,
    concerns: d.filter(x => (x.kind === 'ai' || x.kind === 'report') && x.severity !== 'low').length, ai_looks: d.filter(x => x.kind === 'ai').length,
    unchecked: log.filter(x => need(x) && !x.ack_at).length, online: cams.filter(c => c.online).length, cameras: cams.length };
}
/** Someone on the team has looked into an alert: who, when and an optional note. */
function foCamAck_(scope, b, actor, who) {
  const id = String(b.log_id || ''), ids = scope.all ? null : foCamVisible_(scope).cameras.map(c => c.id);
  const row = foRows_('CameraLog').find(x => x.log_id === id && (!ids || ids.indexOf(x.cam_id) >= 0));
  if (!id || !row) return { ok: false, code: 'not_found', error: 'Alert not found.' };
  const r = Object.assign({}, row, { ack_by: foClean_(who || actor, 60).replace(/[<>]/g, ''), ack_at: foNow_(), ack_note: foClean_(b.note, 200).replace(/[<>]/g, '').trim() });
  delete r._row; foUpdate_('CameraLog', row._row, r); foAudit_(actor, 'camera_ack', id + (r.ack_note ? ' · ' + r.ack_note : ''), 'ok');
  return { log_id: id, ack_by: r.ack_by, ack_at: r.ack_at, ack_note: r.ack_note };
}
/** The surveillance team asks the AI to look at one camera now (once every 3 minutes per camera). */
function foCamAiNow_(scope, b, actor) {
  const cam = foCamFind_(scope, b.id); if (!cam) return { ok: false, code: 'not_found', error: 'Camera not found.' };
  if (!cam.online) return { ok: false, code: 'offline', error: foCamErr_('20007') };
  const c = CacheService.getScriptCache(), k = 'FO_EZ_AI_' + cam.id;
  if (c.get(k)) return { ok: false, code: 'wait', error: 'The AI looked at this camera a moment ago. Try again in 3 minutes.' };
  const r = foCamAiCheck_(cam, actor); if (r.ok === false) return r;
  c.put(k, '1', 180);
  return { note: r };
}
/** Turn or zoom a camera that can move (pan / tilt / zoom models). A short nudge: start, wait, stop. */
const FO_CAM_PTZ = { up: 0, down: 1, left: 2, right: 3, zoomin: 8, zoomout: 9 };
function foCamPtz_(scope, b, actor) {
  const cam = foCamFind_(scope, b.id); if (!cam) return { ok: false, code: 'not_found', error: 'Camera not found.' };
  const dir = FO_CAM_PTZ[String(b.dir || '')]; if (dir === undefined) return { ok: false, code: 'dir', error: 'Pick a direction.' };
  if (!cam.online) return { ok: false, code: 'offline', error: foCamErr_('20007') };
  const j = foCamCall_('/api/lapp/device/ptz/start', { deviceSerial: cam.serial, channelNo: cam.channel, direction: dir, speed: 1 });
  if (j.code !== '200') { const no = ['60000', '60020', '60001'].indexOf(String(j.code)) >= 0; return { ok: false, code: no ? 'no_ptz' : 'ezviz', error: no ? 'This camera cannot turn or zoom.' : foCamErr_(j.code, j.msg) }; }
  Utilities.sleep(Math.max(200, Math.min(1500, Math.round(foNum_(b.ms)) || 600)));
  foCamCall_('/api/lapp/device/ptz/stop', { deviceSerial: cam.serial, channelNo: cam.channel, direction: dir });
  foAudit_(actor, 'camera_ptz', cam.id + ' ' + b.dir, 'ok');
  return { moved: String(b.dir) };
}
/** The surveillance team reports something they saw on a camera: saved as an alert and emailed to the owner. */
function foCamReport_(scope, b, actor, who) {
  const cam = foCamFind_(scope, b.id); if (!cam) return { ok: false, code: 'not_found', error: 'Camera not found.' };
  const text = foClean_(b.text, 300).replace(/[<>]/g, '').trim(); if (!text) return { ok: false, code: 'note', error: 'Write what you saw.' };
  const sev = ['low', 'medium', 'high'].indexOf(b.severity) >= 0 ? b.severity : 'medium', name = foClean_(who || 'Team', 60).replace(/[<>]/g, '');
  foCamLog_(cam, 'report', sev, name + ': ' + text, name + ': ' + text, { source: 'team' });
  foAudit_(actor, 'camera_report', cam.id + ' ' + sev, 'ok');
  if (foCamWatchSet_().alerts === 'on') foCamMail_((sev === 'high' ? 'Urgent: ' : '') + 'Reported by ' + name + ' · ' + cam.name, '• ' + cam.name + (cam.villa_name ? ' (' + cam.villa_name + ')' : '') + ' · ' + sev + '\n' + text + '\n\nReported from the surveillance team app at ' + Utilities.formatDate(new Date(), FO.TZ, 'd MMM, h:mm a') + '.');
  return { reported: true };
}
/** Short alert emails to the surveillance team (logins with that role and an email), when the owner turns them on. One mail per person. */
function foCamTeamMail_(cams, subject, line) {
  if (!cams.length || foCamWatchSet_().team !== 'on') return 0;
  let sent = 0;
  foRows_('StaffLogins').filter(m => m.role === 'manager' && m.status === 'active' && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m.email || '')).forEach(m => {
    const mine = cams.filter((c, i, a) => a.indexOf(c) === i && (!c.villa || foStaffAllowed_(m, c.villa)));
    if (!mine.length) return;
    try { MailApp.sendEmail({ to: m.email, name: 'AP Villas Cameras', subject: subject + ': ' + mine.map(c => c.name).join(', ').slice(0, 80), body: mine.map(c => '• ' + line(c)).join('\n') + '\n\nकैमरा ऐप / Camera app: https://www.apvillasandresorts.in/staff/?as=manager' }); sent++; } catch (e) {}
  });
  return sent;
}

// ---------------------------------------------------------------- watching: health, events, AI look, morning update ----------------
const FO_CAM_WATCH = { ai_hours: [7, 13, 19, 22], brief_hour: 8, night_from: 23, night_to: 5, alerts: 'on', on: 'on', AI_MAX: 6, EVENTS_MAX: 200 };
const FO_CAM_AI_PROMPT = [
  'You look at ONE still photo from a security camera at a small holiday villa in Ujjain, India, for the owner. Report only what you can see.',
  'Return JSON only: {"scene_en": one short sentence, "scene_hi": the same in simple Hindi (Devanagari), "people": how many people are visible (0 if none),',
  '"concerns": [{"en": short English, "hi": short Hindi, "severity": "low"|"medium"|"high"}]}.',
  'Also give "vehicles": how many cars, bikes or other vehicles are visible (0 if none), and "gate": "open", "closed" or "not visible" for the main gate or door.',
  'Concerns to look for: main gate or door left open, lights on in full daylight, water on the floor or a leak, smoke or fire (high), garbage or mess,',
  'something broken, a vehicle blocking the entrance, someone climbing a wall, gate or fence (high), the camera view blocked, dark or blurred,',
  'a person lying on the ground or someone who may need help (high), a bag or parcel left alone near the entrance (medium), a stray animal inside',
  'the property (medium), a crowd gathering at the gate (medium), a vehicle parked inside the gate area at night with its lights on (low).',
  'Never identify, name or describe a person beyond how many there are, and never guess who they are. If nothing needs attention, "concerns" is [].',
].join('\n');
function foCamWatchSet_() {
  let o = {}; try { o = JSON.parse((typeof foSettings_ === 'function' ? foSettings_() : {}).cam_watch || '{}') || {}; } catch (e) { o = {}; }
  const hours = (Array.isArray(o.ai_hours) ? o.ai_hours : FO_CAM_WATCH.ai_hours).map(h => Math.round(foNum_(h))).filter(h => h >= 0 && h <= 23).filter((h, i, a) => a.indexOf(h) === i).sort((a, b) => a - b).slice(0, 8);
  const hr = (v, d) => { const n = Math.round(foNum_(v)); return v !== undefined && v !== '' && n >= 0 && n <= 23 ? n : d; };
  return { on: o.on === 'off' ? 'off' : 'on', alerts: o.alerts === 'off' ? 'off' : 'on', team: o.team === 'on' ? 'on' : 'off', ai_hours: hours, brief_hour: hr(o.brief_hour, FO_CAM_WATCH.brief_hour), night_from: hr(o.night_from, FO_CAM_WATCH.night_from), night_to: hr(o.night_to, FO_CAM_WATCH.night_to) };
}
function foCamWatchSave_(b, user) {
  const x = b.watch || {};
  foSettingSet_('cam_watch', JSON.stringify({ on: x.on === 'off' ? 'off' : 'on', alerts: x.alerts === 'off' ? 'off' : 'on', team: x.team === 'on' ? 'on' : 'off', ai_hours: Array.isArray(x.ai_hours) ? x.ai_hours : String(x.ai_hours || '').split(/[\s,]+/).filter(String),
    brief_hour: x.brief_hour, night_from: x.night_from, night_to: x.night_to }));
  const w = foCamWatchSet_(); foAudit_(user.email, 'camera_watch', JSON.stringify(w), 'ok'); return { watch: w };
}
function foCamHour_() { return Number(Utilities.formatDate(new Date(), FO.TZ, 'H')); }
function foCamLog_(cam, kind, severity, en, hi, extra) {
  foAppend_('CameraLog', Object.assign({ log_id: foId_('CAM'), ts: foNow_(), date: foToday_(), cam_id: cam.id, cam_name: cam.name, villa: cam.villa || '', kind, severity: severity || 'low',
    text_en: foClean_(en, 300), text_hi: foClean_(hi, 300), people: '', source: '', event_id: '' }, extra || {}));
}
function foCamLogRows_(scope, days) {
  const from = foStaffAddDays_(foToday_(), -days), ids = scope.all ? null : foCamVisible_(scope).cameras.map(c => c.id);
  return foRows_('CameraLog').filter(x => x.date >= from && (!ids || ids.indexOf(x.cam_id) >= 0)).slice(-400).reverse().map(x => { delete x._row; return x; });
}
function foCamMail_(subject, body) {
  const to = foCamProps_().getProperty('FO_FOUNDER_EMAIL'); if (!to) return false;
  try { MailApp.sendEmail({ to, name: 'AP Villas Cameras', subject, body: body + '\n\nFounder OS → Cameras: https://www.apvillasandresorts.in/founder/#/cameras\n(Change these emails there, under Watching.)' }); return true; } catch (e) { return false; }
}
function foCamNight_(set, ms) { const h = Number(Utilities.formatDate(new Date(ms), FO.TZ, 'H')); return set.night_from > set.night_to ? (h >= set.night_from || h < set.night_to) : (h >= set.night_from && h < set.night_to); }
/** Motion / person events the cameras detected themselves, between two times (ms). */
function foCamAlarms_(from, to) {
  const out = [];
  for (let page = 0; page < 4; page++) {
    const j = foCamCall_('/api/lapp/alarm/list', { startTime: from, endTime: to, alarmType: -1, status: 2, pageStart: page, pageSize: 50 });
    if (j.code !== '200') break;
    (Array.isArray(j.data) ? j.data : []).forEach(a => out.push({ id: String(a.alarmId || ''), cam: foCamId_(a.deviceSerial, a.channelNo), at: foNum_(a.alarmTime) || to, name: foClean_(a.alarmName || a.alarmType || 'Motion', 80).replace(/[<>]/g, ''), type: String(a.alarmType || '') }));
    if (!(Array.isArray(j.data) && j.data.length === 50)) break;
  }
  return out.slice(0, FO_CAM_WATCH.EVENTS_MAX);
}
/** The AI looks at a fresh still from one camera. Returns the note it saved. */
function foCamAiCheck_(cam, actor) {
  const ai = typeof foStaffAiReady_ === 'function' ? foStaffAiReady_() : { any: false };
  if (!ai.any) return { ok: false, error: 'No AI key: add GEMINI_API_KEY (free) in Script Properties, the same key the cleaning photos use.' };
  const j = foCamCall_('/api/lapp/device/capture', { deviceSerial: cam.serial, channelNo: cam.channel }), pic = j.data && String(j.data.picUrl || '');
  if (j.code !== '200' || !/^https:\/\//i.test(pic)) return { ok: false, error: foCamErr_(j.code, j.msg) };
  let b64 = ''; try { const r = UrlFetchApp.fetch(pic, { muteHttpExceptions: true }); if (r.getResponseCode() === 200) b64 = Utilities.base64Encode(r.getBlob().getBytes()); } catch (e) {}
  if (!b64) return { ok: false, error: 'The camera picture could not be downloaded.' };
  const tried = [], res = (ai.gemini && foStaffVisionAsk_('gemini', FO_CAM_AI_PROMPT, [b64], tried)) || (ai.groq && foStaffVisionAsk_('groq', FO_CAM_AI_PROMPT, [b64], tried));
  if (!res) return { ok: false, error: 'The AI did not answer (' + tried.join(', ') + ').' };
  const r = res.j || {}, sev = ['low', 'medium', 'high'], cl = v => foClean_(v, 160).replace(/[<>]/g, '').trim();
  const concerns = (Array.isArray(r.concerns) ? r.concerns : []).slice(0, 5).map(c => ({ en: cl(c && c.en), hi: cl(c && c.hi), severity: sev.indexOf(c && c.severity) >= 0 ? c.severity : 'low' })).filter(c => c.en || c.hi);
  const top = concerns.reduce((m, c) => sev.indexOf(c.severity) > sev.indexOf(m) ? c.severity : m, concerns.length ? 'low' : 'none');
  const note = { scene_en: cl(r.scene_en), scene_hi: cl(r.scene_hi), people: Math.max(0, Math.min(99, Math.round(foNum_(r.people)))), vehicles: Math.max(0, Math.min(99, Math.round(foNum_(r.vehicles)))),
    gate: ['open', 'closed'].indexOf(String(r.gate)) >= 0 ? String(r.gate) : '', concerns, severity: top, provider: res.provider };
  const facts = (en) => [note.people ? note.people + (en ? ' people' : ' लोग') : '', note.vehicles ? note.vehicles + (en ? ' vehicles' : ' गाड़ियाँ') : '', note.gate ? (en ? 'gate ' + note.gate : (note.gate === 'open' ? 'गेट खुला' : 'गेट बंद')) : ''].filter(String).join(', ');
  foCamLog_(cam, 'ai', top === 'none' ? 'low' : top, [note.scene_en, facts(true)].concat(concerns.map(c => '⚠ ' + c.en)).filter(String).join(' · '), [note.scene_hi, facts(false)].concat(concerns.map(c => '⚠ ' + (c.hi || c.en))).filter(String).join(' · '),
    { people: String(note.people), source: res.provider });
  foAudit_(actor || 'system', 'camera_ai', cam.id + ' ' + top, 'ok');
  return note;
}
/** Hourly, from foHourly. Returns a short line for the Jobs tab, or '' when cameras are not set up. */
function foCamHourly_() {
  if (!foCamReady_()) return '';
  const set = foCamWatchSet_(); if (set.on === 'off') return '';
  const p = foCamProps_(), now = Date.now(), hour = foCamHour_(), today = foToday_(), out = [];
  const vis = foCamVisible_({ all: true }, true), cams = vis.cameras.filter(c => !c.hidden);
  if (!cams.length) return vis.error ? 'camera list: ' + vis.error : '';
  // 1. offline / back online
  let state = {}; try { state = JSON.parse(p.getProperty('FO_EZ_STATE') || '{}') || {}; } catch (e) {}
  const went = cams.filter(c => state[c.id] === true && !c.online), back = cams.filter(c => state[c.id] === false && c.online);
  const added = Object.keys(state).length ? cams.filter(c => !(c.id in state)) : []; added.forEach(c => foCamLog_(c, 'added', 'low', 'New camera found on the EZVIZ account: now watched (AI look and night alerts on).', 'EZVIZ खाते में नया कैमरा मिला: अब इस पर नज़र रखी जा रही है।')); if (added.length && set.alerts === 'on') foCamMail_('New camera added: ' + added.map(c => c.name).join(', '), added.map(c => '• ' + c.name).join('\n') + '\n\nFound on your EZVIZ account and now watched: AI look and night alerts are on. Name it and link it to a villa in Founder OS → Cameras → Names, AI & alerts.');
  cams.forEach(c => { state[c.id] = c.online; }); p.setProperty('FO_EZ_STATE', JSON.stringify(state));
  went.forEach(c => foCamLog_(c, 'offline', 'medium', 'Camera went offline (no power or Wi-Fi).', 'कैमरा बंद हो गया (बिजली या वाई-फ़ाई नहीं)।'));
  back.forEach(c => foCamLog_(c, 'online', 'low', 'Camera is back online.', 'कैमरा फिर से चालू है।'));
  if (went.length && set.alerts === 'on') foCamMail_('Camera offline: ' + went.map(c => c.name).join(', '), went.map(c => '• ' + c.name + (c.villa_name ? ' (' + c.villa_name + ')' : '')).join('\n') + '\n\nThese cameras stopped answering in the last hour: check power and Wi-Fi.');
  if (went.length) foCamTeamMail_(went.filter(c => c.manager), 'कैमरा बंद / Camera offline', c => c.name + ': कैमरा बंद है (बिजली या वाई-फ़ाई देखें) / offline, check power and Wi-Fi');
  if (went.length || back.length) out.push(went.length + ' offline, ' + back.length + ' back');
  // 2. events the cameras detected (motion / person), since the last run
  const since = Math.max(foNum_(p.getProperty('FO_EZ_ALARM_AT')) || now - 3600000, now - 86400000), byId = {}; cams.forEach(c => { byId[c.id] = c; });
  const seen = {}; foRows_('CameraLog').filter(x => x.date >= foStaffAddDays_(today, -2) && x.event_id).forEach(x => { seen[x.event_id] = 1; });
  const ev = foCamAlarms_(since, now).filter(a => byId[a.cam] && !(a.id && seen[a.id]));
  p.setProperty('FO_EZ_ALARM_AT', String(now));
  const night = [];
  ev.forEach(a => {
    const c = byId[a.cam], isNight = foCamNight_(set, a.at), at = Utilities.formatDate(new Date(a.at), FO.TZ, 'h:mm a');
    foCamLog_(c, 'motion', isNight ? 'medium' : 'low', a.name + ' at ' + at + (isNight ? ' (night)' : ''), a.name + ' · ' + at + (isNight ? ' (रात)' : ''), { event_id: a.id, source: 'EZVIZ', ts: Utilities.formatDate(new Date(a.at), FO.TZ, "yyyy-MM-dd'T'HH:mm:ssXXX") });
    if (isNight && c.night) night.push(c.name + ' · ' + a.name + ' · ' + at);
  });
  if (night.length && set.alerts === 'on') foCamMail_('Movement at night: ' + night.length + ' event' + (night.length > 1 ? 's' : ''), night.map(x => '• ' + x).join('\n') + '\n\nOpen the camera live in Founder OS to check.');
  const nightTeam = ev.filter(a => byId[a.cam].manager && foCamNight_(set, a.at)); if (nightTeam.length) foCamTeamMail_(nightTeam.map(a => byId[a.cam]), 'रात में हलचल / Movement at night', c => { const a = nightTeam.filter(x => x.cam === c.id)[0]; return c.name + ': ' + a.name + ' · ' + Utilities.formatDate(new Date(a.at), FO.TZ, 'h:mm a'); });
  if (ev.length) out.push(ev.length + ' event(s)' + (night.length ? ', ' + night.length + ' at night' : ''));
  // 3. AI look at the hours the founder picked
  const all = typeof foSettings_ === 'function' ? foSettings_() : {};
  if (set.ai_hours.indexOf(hour) >= 0 && all.cam_ai_last !== today + '-' + hour) {
    foSettingSet_('cam_ai_last', today + '-' + hour);
    const high = []; let n = 0;
    const highCams = [];
    cams.filter(c => c.ai && c.online && !c.encrypted).slice(0, FO_CAM_WATCH.AI_MAX).forEach(c => { const r = foCamAiCheck_(c, 'system'); if (r && r.ok !== false) { n++; r.concerns.filter(x => x.severity === 'high').forEach(x => { high.push(c.name + ': ' + x.en); highCams.push({ c, x }); }); } });
    if (highCams.length) foCamTeamMail_(highCams.filter(h => h.c.manager).map(h => h.c), 'तुरंत देखें / Needs attention', c => c.name + ': ' + highCams.filter(h => h.c === c).map(h => (h.x.hi || h.x.en) + ' / ' + h.x.en).join('; '));
    if (high.length && set.alerts === 'on') foCamMail_('Needs attention: ' + high[0].slice(0, 80), high.map(x => '• ' + x).join('\n') + '\n\nSeen by the AI in a camera still just now. Open the camera live to check; the AI can be wrong.');
    if (n) out.push('AI looked at ' + n + ' camera(s)' + (high.length ? ', ' + high.length + ' high' : ''));
  }
  // 4. morning property update
  if (hour >= set.brief_hour && hour < set.brief_hour + 4 && all.cam_brief_last !== today) {
    foSettingSet_('cam_brief_last', today);
    if (set.alerts === 'on' && foCamBrief_(cams)) out.push('property update emailed');
  }
  return out.join('; ');
}
function foCamBrief_(cams) {
  const since = Date.now() - 86400000, log = foRows_('CameraLog').filter(x => Date.parse(x.ts) >= since), off = cams.filter(c => !c.online);
  const lines = ['Good morning. Your property in the last 24 hours (' + Utilities.formatDate(new Date(), FO.TZ, 'd MMM') + '):', '',
    'Cameras: ' + (cams.length - off.length) + ' of ' + cams.length + ' online' + (off.length ? ' · offline now: ' + off.map(c => c.name).join(', ') : '') + '.'];
  const mo = log.filter(x => x.kind === 'motion'), nt = mo.filter(x => /night|रात/.test(x.text_en));
  if (mo.length) { const per = {}; mo.forEach(x => { per[x.cam_name] = (per[x.cam_name] || 0) + 1; }); lines.push('Movement detected: ' + mo.length + ' (' + Object.keys(per).map(k => k + ' ' + per[k]).join(', ') + ')' + (nt.length ? ', ' + nt.length + ' at night' : '') + '.'); }
  else lines.push('Movement detected: none recorded by the cameras.');
  const ai = log.filter(x => x.kind === 'ai'), flagged = ai.filter(x => x.severity !== 'low');
  if (ai.length) { lines.push('', 'AI look (' + ai.length + ' stills):'); (flagged.length ? flagged : ai.slice(-4)).slice(0, 10).forEach(x => lines.push('• ' + x.cam_name + ' ' + Utilities.formatDate(new Date(Date.parse(x.ts)), FO.TZ, 'h:mm a') + ': ' + x.text_en)); if (!flagged.length) lines.push('Nothing needed attention.'); }
  if (typeof foStaffReview_ === 'function' && foRows_('StaffLogins').length) { try { const rv = foStaffReview_(foStaffAddDays_(foToday_(), -1)); lines.push('', 'Cleaning yesterday: ' + rv.score + '/100, ' + rv.ready + ' of ' + rv.places.length + ' guest-ready.'); } catch (e) {} }
  return foCamMail_('Property update · ' + Utilities.formatDate(new Date(), FO.TZ, 'd MMM'), lines.join('\n'));
}
