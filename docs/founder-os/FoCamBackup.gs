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
 * Routes (founder only): f.cb.get, f.cb.save.
 */
const FO_CB = { FOLDER: 'AP Villas Camera Backup', KEEP: 30, MIN: 7, MAX: 60, DAY_CACHE_S: 21600 };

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

/* ---------------------------------------------------------------- install ---------------- */
(function foCbInstall_() {
  if (typeof foCiStill_ !== 'function' || typeof foRoutes_ !== 'function' || foRoutes_.__cb) return;
  const still0 = foCiStill_, daily0 = typeof foCiDaily_ === 'function' ? foCiDaily_ : null, routes0 = foRoutes_;
  const safe = (what, fn) => { try { return fn(); } catch (e) { try { foAudit_('system', 'error', 'camera backup ' + what + ': ' + String(e && e.message || e).slice(0, 300), 'error'); } catch (x) {} return ''; } };
  foCiStill_ = function (cam) { const r = still0(cam); if (r && r.bytes) safe('save', () => foCbSave_(cam, r.bytes)); return r; };
  if (daily0) foCiDaily_ = function (set) { const a = daily0(set), b = safe('clean', () => foCbClean_()); return [a, b].filter(String).join('; '); };
  foRoutes_ = function () { return Object.assign(routes0(), { 'f.cb.get': [() => foCbGet_(), 'founder'], 'f.cb.save': [foCbSave_route_, 'founder'] }); };
  foRoutes_.__cb = true;
})();
