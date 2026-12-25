/**
 * AP Villas Founder OS — camera photo backup in Google Drive (FoCamBackup.gs).
 *
 * Every still the camera code takes (the hourly health check, incident photos, zone checks) is also saved in a
 * private Drive folder, "AP Villas Camera Backup", one folder per day, and day folders older than the keep
 * period (30 days unless the owner changes it) go to the Drive trash once a day. Free: no paid EZVIZ or Google
 * service. It is photos, about one per camera per hour, not video: a full video backup needs a computer at the
 * property and more Drive storage (see the owner's notes).
 *
 * Self-installing, like FoCamIntel.gs: put this file AFTER FoCamIntel.gs in the Apps Script editor. It wraps
 * foCiStill_, foCiDaily_ and foRoutes_ at load; a failure here never stops the camera code it wraps.
 * Also: play a recording from an exact date and time (the camera's memory card first, then EZVIZ cloud recording), and
 * save that time window as an incident for a report.
 * Routes: f.cb.get, f.cb.save (founder); f.cb.rec, f.cb.mark (Founder OS logins that can watch cameras).
 */
const FO_CB = { FOLDER: 'AP Villas Camera Backup', KEEP: 30, MIN: 7, MAX: 60, DAY_CACHE_S: 21600, REC_MIN: [1, 5, 30], BACK_DAYS: 60 };

function foCbSet_() {
  let o = {}; try { o = JSON.parse((typeof foSettings_ === 'function' ? foSettings_() : {}).cb_set || '{}') || {}; } catch (e) { o = {}; }
  const k = Math.round(foNum_(o.keep_days));
  return { on: o.on === 'off' ? 'off' : 'on', keep_days: k >= FO_CB.MIN && k <= FO_CB.MAX ? k : FO_CB.KEEP };
}
function foCbRoot_() {
  const p = PropertiesService.getScriptProperties(), id = p.getProperty('FO_CB_FOLDER');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const f = DriveApp.createFolder(FO_CB.FOLDER); p.setProperty('FO_CB_FOLDER', f.getId()); return f;
}
/** The folder for one day (yyyy-MM-dd, India time), made once and remembered for the day. */
function foCbDay_(day) {
  const c = CacheService.getScriptCache(), ck = 'FO_CB_DAY_' + day, id = c.get(ck);
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const root = foCbRoot_(), it = root.getFoldersByName(day), f = it.hasNext() ? it.next() : root.createFolder(day);
  c.put(ck, f.getId(), FO_CB.DAY_CACHE_S); return f;
}
function foCbName_(s) { return String(s || 'Camera').replace(/[\\/:*?"<>|#%]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Camera'; }
/** Save one still. Returns the Drive file id, or ''. */
function foCbSave_(cam, bytes) {
  if (!cam || !bytes || !bytes.length || foCbSet_().on !== 'on') return '';
  const d = new Date(), day = Utilities.formatDate(d, FO.TZ, 'yyyy-MM-dd'), hm = Utilities.formatDate(d, FO.TZ, 'HH:mm').replace(':', '-');
  const f = foCbDay_(day).createFile(Utilities.newBlob(bytes, 'image/jpeg', foCbName_(cam.name) + ' ' + day + ' ' + hm + '.jpg'));
  const p = PropertiesService.getScriptProperties(); let st = {}; try { st = JSON.parse(p.getProperty('FO_CB_STATS') || '{}') || {}; } catch (e) { st = {}; }
  if (st.day !== day) st = { day, today: 0, cams: {} };
  st.today = (st.today || 0) + 1; st.last_at = foNow_(); st.cams = st.cams || {}; st.cams[cam.id] = { name: foCbName_(cam.name), at: st.last_at };
  p.setProperty('FO_CB_STATS', JSON.stringify(st));
  return f.getId();
}
/** Once a day: day folders older than the keep period go to the Drive trash (Drive empties its trash after 30 days). */
function foCbClean_() {
  const set = foCbSet_(), cut = Utilities.formatDate(new Date(Date.now() - set.keep_days * 86400000), FO.TZ, 'yyyy-MM-dd');
  let gone = 0; const it = foCbRoot_().getFolders();
  while (it.hasNext()) { const f = it.next(), n = f.getName(); if (/^\d{4}-\d{2}-\d{2}$/.test(n) && n < cut) { f.setTrashed(true); gone++; } }
  return gone ? gone + ' old backup day(s) moved to the Drive trash' : '';
}
function foCbGet_() {
  const p = PropertiesService.getScriptProperties(), id = p.getProperty('FO_CB_FOLDER');
  let st = {}; try { st = JSON.parse(p.getProperty('FO_CB_STATS') || '{}') || {}; } catch (e) { st = {}; }
  const today = Utilities.formatDate(new Date(), FO.TZ, 'yyyy-MM-dd');
  let url = ''; if (id) { try { url = DriveApp.getFolderById(id).getUrl(); } catch (e) {} }
  return { set: foCbSet_(), url, last_at: st.last_at || '', today: st.day === today ? (st.today || 0) : 0, cams: Object.keys(st.cams || {}).map(k => st.cams[k]) };
}
function foCbSave_route_(b, user) {
  const x = b.set || {}, k = Math.round(foNum_(x.keep_days));
  foSettingSet_('cb_set', JSON.stringify({ on: x.on === 'off' ? 'off' : 'on', keep_days: k >= FO_CB.MIN && k <= FO_CB.MAX ? k : FO_CB.KEEP }));
  foAudit_(user.email, 'camera_backup_settings', JSON.stringify(foCbSet_()), 'ok');
  return foCbGet_();
}

/* ---------------------------------------------------------------- recordings at an exact time ---------------- */
/** "2026-12-25T14:05" (India time) → ms, or NaN. */
function foCbAt_(s) { const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(String(s || '')); return m ? Date.parse(m[1] + 'T' + m[2] + ':' + m[3] + ':00+05:30') : NaN; }
function foCbWin_(b) {
  const from = isFinite(b.from_ms) ? Number(b.from_ms) : foCbAt_(b.from), n = Math.round(foNum_(b.minutes)) || FO_CB.REC_MIN[1];
  const minutes = Math.max(FO_CB.REC_MIN[0], Math.min(FO_CB.REC_MIN[2], n));
  if (!isFinite(from)) return { error: 'Pick a date and time.' };
  if (from > Date.now() - 60000) return { error: 'That time has not happened yet.' };
  if (from < Date.now() - FO_CB.BACK_DAYS * 86400000) return { error: 'That is more than ' + FO_CB.BACK_DAYS + ' days ago: the memory card will have recorded over it.' };
  return { from, to: Math.min(from + minutes * 60000, Date.now()), minutes };
}
function foCbFmt_(ms) { return Utilities.formatDate(new Date(ms), FO.TZ, 'yyyy-MM-dd HH:mm:ss'); }
function foCbNice_(ms) { return Utilities.formatDate(new Date(ms), FO.TZ, 'd MMM yyyy, h:mm a'); }
/** HLS for a camera's recording from an exact time: the memory card first, then EZVIZ cloud recording. */
function foCbRec_(scope, b, actor) {
  const cam = foCamFind_(scope, b.id); if (!cam) return { ok: false, code: 'not_found', error: 'Camera not found.' };
  const w = foCbWin_(b); if (w.error) return { ok: false, code: 'time', error: w.error };
  if (cam.encrypted) return { ok: false, code: 'encrypted', error: 'Video encryption is on for this camera, so its recording cannot be played here.' };
  const start = foCbFmt_(w.from), stop = foCbFmt_(w.to), exp = w.minutes * 60 + 600; let j = null;
  for (const type of [2, 3]) {
    j = foCamCall_('/api/lapp/live/address/get', { deviceSerial: cam.serial, channelNo: cam.channel, protocol: 2, quality: 2, type, startTime: start, stopTime: stop, expireTime: exp });
    const url = j.data && String(j.data.url || '');
    if (j.code === '200' && /^https:\/\/[a-z0-9.-]+\.(ezvizlife\.com|ezviz\.com|ys7\.com)(:\d{2,5})?\//i.test(url)) {
      foAudit_(actor, 'camera_recording', cam.id + ' ' + start + ' ' + w.minutes + 'm' + (type === 2 ? ' card' : ' cloud'), 'ok');
      return { url, from: start, to: stop, from_nice: foCbNice_(w.from), to_nice: foCbNice_(w.to), minutes: w.minutes, expires_in: exp, source: type === 2 ? 'memory card' : 'EZVIZ cloud', cam_name: cam.name };
    }
  }
  foAudit_(actor, 'camera_recording', cam.id + ' ' + start + ' ' + (j && j.code), 'failed');
  return { ok: false, code: 'no_recording', error: 'No recording for that time. The memory card may be missing or full of newer video (it records over the oldest days). EZVIZ said: ' + foCamErr_(j && j.code, j && j.msg) };
}
/** Save a time window as an incident (low priority) so it can be found and played again for a report. */
function foCbMark_(scope, b, actor, by) {
  const cam = foCamFind_(scope, b.id); if (!cam) return { ok: false, code: 'not_found', error: 'Camera not found.' };
  const w = foCbWin_(b); if (w.error) return { ok: false, code: 'time', error: w.error };
  const note = String(b.note || '').replace(/\s+/g, ' ').trim().slice(0, 300), now = foNow_();
  const when = foCbNice_(w.from) + ' to ' + foCbNice_(w.to).split(', ').pop() + ' (India time)';
  const rec = { incident_id: foId_('INC'), opened_at: now, updated_at: now, date: foToday_(), cam_id: cam.id, cam_name: cam.name, villa: cam.villa || '', category: 'recording', priority: 'low', status: 'new',
    title_en: 'Recording saved for a report', title_hi: 'रिपोर्ट के लिए रिकॉर्डिंग', detail_en: (cam.name + ', ' + when + '.' + (note ? ' ' + note : '')).slice(0, 500), detail_hi: (cam.name + ', ' + when + '.' + (note ? ' ' + note : '')).slice(0, 500),
    count: '1', last_at: now, log_ids: 'REC:' + w.from + '|' + w.minutes, evidence: '', evidence_at: '', assigned_to: '', history: JSON.stringify([{ at: now, by: by || actor, action: 'opened', note: 'Recording saved: ' + when }]),
    resolved_at: '', resolved_by: '', source: 'recording' };
  foAppend_('CameraIncidents', rec); foAudit_(actor, 'camera_recording_saved', cam.id + ' ' + foCbFmt_(w.from) + ' ' + w.minutes + 'm', 'ok');
  return { incident_id: rec.incident_id, when };
}

/* ---------------------------------------------------------------- install ---------------- */
(function foCbInstall_() {
  if (typeof foCiStill_ !== 'function' || typeof foRoutes_ !== 'function' || foRoutes_.__cb) return;
  const still0 = foCiStill_, daily0 = typeof foCiDaily_ === 'function' ? foCiDaily_ : null, routes0 = foRoutes_;
  const safe = (what, fn) => { try { return fn(); } catch (e) { try { foAudit_('system', 'error', 'camera backup ' + what + ': ' + String(e && e.message || e).slice(0, 300), 'error'); } catch (x) {} return ''; } };
  foCiStill_ = function (cam) { const r = still0(cam); if (r && r.bytes) safe('save', () => foCbSave_(cam, r.bytes)); return r; };
  if (daily0) foCiDaily_ = function (set) { const a = daily0(set), b = safe('clean', () => foCbClean_()); return [a, b].filter(String).join('; '); };
  const A = { all: true };
  foRoutes_ = function () { return Object.assign(routes0(), { 'f.cb.get': [() => foCbGet_(), 'founder'], 'f.cb.save': [foCbSave_route_, 'founder'],
    'f.cb.rec': [(b, u) => foCbRec_(A, b, u.email), 'manager'], 'f.cb.mark': [(b, u) => foCbMark_(A, b, u.email, u.email), 'manager'] }); };
  // an incident saved from a recording plays its own saved window, not the minutes around when it was saved
  const rec0 = foCiRec_;
  foCiRec_ = function (scope, b, actor) {
    if (b && b.incident_id) { const inc = safe('find', () => foCiFind_(scope, b.incident_id)), m = inc && /^REC:(\d+)\|(\d+)$/.exec(inc.log_ids || '');
      if (m) { const cam = foCamVisible_(scope).cameras.find(c => c.id === inc.cam_id); if (cam) return foCbRec_(scope, { id: scope.all ? cam.id : foCamSid_(cam.id), from_ms: Number(m[1]), minutes: Number(m[2]) }, actor); } }
    return rec0(scope, b, actor);
  };
  foRoutes_.__cb = true;
})();
