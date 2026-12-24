/**
 * AP Villas Founder OS · Surveillance intelligence on top of FoCameras.gs (paste as a new file "FoCamIntel", LAST in the project, after F.gs).
 *
 * What it adds, with no edits to any other file (it joins them itself when the project loads, see the end):
 *   - Incidents (tab CameraIncidents): deterministic rules turn camera events into incidents with a priority (critical, high,
 *     medium, low) and a status (new, acknowledged, investigating, resolved, false positive). Rules, not the AI, decide: smoke or
 *     fire, someone climbing in, someone who may need help, a person in a restricted zone = critical; movement at night, too many
 *     people = high; a bag left alone, a vehicle, an animal, a gate left open, a camera problem = medium. The same thing on the same
 *     camera within 3 hours joins the open incident (count + 1) instead of a new one. Each new incident keeps a still taken when it
 *     opened (private Drive folder "AP Villas Camera Evidence", deleted after the founder's retention days).
 *   - Camera health (tab CameraHealth): every hour each camera is asked for a still: online, picture ok, how long it took, frozen
 *     (the same picture three times in a row), much darker or blocked than usual for that hour. Uptime comes from these checks.
 *   - Zones: the founder draws areas on a camera's picture (restricted, entrance, exit, parking, reception, common area, staff only,
 *     terrace, custom) with rules (anyone inside, outside these hours, more than N people, more than N vehicles). At each AI look the
 *     AI counts people and vehicles inside each zone from the still; the rules then decide. It counts, never identifies anyone.
 *   - Search in plain words over what was logged (motion events, AI looks, zone checks, health checks, reports): the AI turns the
 *     question into filters, which are shown; without an AI key simple rules do it. It searches the log, not the video.
 *   - Charts and reports from the real log; a weekly report email on Mondays.
 *   - Telegram alerts (optional): the founder pastes a bot token from @BotFather; critical always goes, others by the chosen
 *     priority, outside quiet hours, at most 20 an hour.
 *   - Recording playback around an event, when the camera has a memory card or EZVIZ cloud recording (EZVIZ says otherwise).
 *   - What each camera supports, as EZVIZ reports it (model, turn/zoom, and so on).
 * Who sees what: Founder OS manager and founder roles see everything; the Chief Surveillance Officer (staff role "manager") sees the
 * incidents, health and search of the cameras FoCameras lets them see, and can acknowledge, investigate and resolve.
 */
const FO_CI = { MERGE_MIN: 180, KEEP_DAYS: 30, HEALTH_KEEP: 4000, TG_PER_HOUR: 20, FOLDER: 'AP Villas Camera Evidence', LIST_MAX: 300, ZONES_MAX: 8, POINTS_MAX: 12, SEARCH_DAYS: 30 };
const FO_CI_PRI = ['low', 'medium', 'high', 'critical'];
const FO_CI_STATUS = ['new', 'acknowledged', 'investigating', 'resolved', 'false_positive'];
const FO_CI_OPEN = ['new', 'acknowledged', 'investigating'];
const FO_CI_CAT = {
  fire_smoke: ['Possible smoke or fire', 'धुआँ या आग हो सकती है', 'critical'],
  intrusion: ['Someone may be climbing in', 'कोई दीवार या गेट पर चढ़ता दिख सकता है', 'critical'],
  safety: ['Someone may need help', 'किसी को मदद चाहिए हो सकती है', 'critical'],
  zone: ['Person in a restricted area', 'प्रतिबंधित जगह में कोई व्यक्ति', 'critical'],
  crowd: ['More people than allowed', 'तय सीमा से ज़्यादा लोग', 'high'],
  night_movement: ['Movement at night', 'रात में हलचल', 'high'],
  unattended: ['Bag or parcel left alone', 'लावारिस बैग या पार्सल', 'medium'],
  vehicle: ['Vehicle needs a look', 'गाड़ी पर ध्यान दें', 'medium'],
  animal: ['Animal on the property', 'परिसर में जानवर', 'medium'],
  gate: ['Gate or door left open', 'गेट या दरवाज़ा खुला', 'medium'],
  camera_health: ['Camera problem', 'कैमरे में दिक्कत', 'medium'],
  maintenance: ['Upkeep needs a look', 'रखरखाव पर ध्यान दें', 'low'],
  team_report: ['Reported by the team', 'टीम ने रिपोर्ट किया', 'medium'],
  other: ['AI concern', 'एआई को चिंता', 'medium'],
};
const FO_CI_ZONE_TYPES = ['restricted', 'entrance', 'exit', 'parking', 'reception', 'common', 'staff_only', 'terrace', 'custom'];
const FO_CI_ZONE_PROMPT = [
  'You look at ONE still photo from a security camera at a small holiday villa in Ujjain, India. The owner drew zones on this camera picture.',
  'Each zone is a polygon. A point is [x, y]: x is the fraction of the picture width from the left edge (0 to 1), y the fraction of the height from the top (0 to 1).',
  'For each zone count only what is INSIDE its polygon: people, vehicles (car, bike, truck, scooter), and whether a bag, parcel or object seems left there alone.',
  'Return JSON only: {"zones":[{"id": the zone id, "people": number, "vehicles": number, "left_object": true|false, "note_en": very short, "confidence": 0-100}]}.',
  'Never identify, name or describe a person beyond counting. If the picture is dark or the zone is hard to see, give your best count and a low confidence.',
].join('\n');

/* ---------------------------------------------------------------- settings ---------------- */
function foCiSet_() {
  let o = {}; try { o = JSON.parse((typeof foSettings_ === 'function' ? foSettings_() : {}).ci_set || '{}') || {}; } catch (e) { o = {}; }
  const hr = (v, d) => { const n = Math.round(foNum_(v)); return v !== undefined && v !== '' && n >= 0 && n <= 23 ? n : d; };
  return { tg_min: ['critical', 'high', 'medium'].indexOf(o.tg_min) >= 0 ? o.tg_min : 'high', quiet: o.quiet === 'on' ? 'on' : 'off', quiet_from: hr(o.quiet_from, 23), quiet_to: hr(o.quiet_to, 6),
    keep_days: Math.max(3, Math.min(180, Math.round(foNum_(o.keep_days)) || FO_CI.KEEP_DAYS)), evidence: o.evidence === 'off' ? 'off' : 'on', weekly: o.weekly === 'off' ? 'off' : 'on', health: o.health === 'off' ? 'off' : 'on' };
}
function foCiSetSave_(b, user) {
  const x = b.set || {};
  foSettingSet_('ci_set', JSON.stringify({ tg_min: x.tg_min, quiet: x.quiet, quiet_from: x.quiet_from, quiet_to: x.quiet_to, keep_days: x.keep_days, evidence: x.evidence, weekly: x.weekly, health: x.health }));
  const s = foCiSet_(); foAudit_(user.email, 'camera_intel_settings', JSON.stringify(s), 'ok'); return { set: s, telegram: foCiTgState_() };
}
function foCiIn_(h, from, to) { return from === to ? false : from > to ? (h >= from || h < to) : (h >= from && h < to); }
function foCiHourOf_(ts) { const ms = Date.parse(ts); return isFinite(ms) ? Number(Utilities.formatDate(new Date(ms), FO.TZ, 'H')) : -1; }
function foCiPriMax_(a, b) { return FO_CI_PRI.indexOf(a) >= FO_CI_PRI.indexOf(b) ? a : b; }
function foCiTxt_(v, n) { return foClean_(v, n || 300).replace(/[<>]/g, '').trim(); }

/* ---------------------------------------------------------------- rules: event to incident ---------------- */
function foCiClassify_(text) {
  const t = ' ' + String(text || '').toLowerCase() + ' ';
  if (/smoke|fire|flame/.test(t)) return 'fire_smoke';
  if (/climb|scaling|over the (wall|fence|gate)|jumping/.test(t)) return 'intrusion';
  if (/lying|on the ground|fallen|\bfall|need[s]? help|motionless|unconscious|fight|altercation/.test(t)) return 'safety';
  if (/crowd|gathering/.test(t)) return 'crowd';
  if (/\bbag|parcel|package|luggage|unattended|left alone/.test(t)) return 'unattended';
  if (/animal|\bdog|\bcow|monkey|\bcat\b|stray/.test(t)) return 'animal';
  if (/(gate|door)[^.]{0,30}open|open[^.]{0,20}(gate|door)/.test(t)) return 'gate';
  if (/vehicle|\bcar\b|\bbike|truck|scooter/.test(t)) return 'vehicle';
  if (/dark|block|blur|obstruct|covered|frozen|not visible/.test(t)) return 'camera_health';
  if (/water|leak|broken|garbage|mess|light|damage/.test(t)) return 'maintenance';
  return 'other';
}
/** The priority a rule gives: critical kinds stay critical whatever the AI said; otherwise the AI's own level can raise or lower it. */
function foCiPriority_(cat, aiSev, night) {
  const base = (FO_CI_CAT[cat] || FO_CI_CAT.other)[2];
  if (base === 'critical') return 'critical';
  let p = base;
  if (aiSev === 'high') p = foCiPriMax_(p, 'high');
  if (aiSev === 'low') p = 'low';
  if (aiSev === 'medium' && p === 'low') p = 'medium';
  if (night && (cat === 'gate' || cat === 'vehicle' || cat === 'unattended')) p = foCiPriMax_(p, 'high');
  return p;
}
function foCiNight_(ms) { const set = foCamWatchSet_(); return foCamNight_(set, ms || Date.now()); }
/** Open a new incident, or add to the open one for the same camera and kind within 3 hours. Returns the incident row. */
function foCiOpen_(cam, cat, pri, en, hi, logId, opt) {
  opt = opt || {};
  const now = foNow_(), nowMs = Date.now(), title = FO_CI_CAT[cat] || FO_CI_CAT.other;
  const open = foRows_('CameraIncidents').filter(r => r.cam_id === cam.id && r.category === cat && FO_CI_OPEN.indexOf(r.status) >= 0 && nowMs - Date.parse(r.last_at || r.opened_at) < FO_CI.MERGE_MIN * 60000).pop();
  if (open) {
    const hist = foCiHist_(open.history), raised = FO_CI_PRI.indexOf(pri) > FO_CI_PRI.indexOf(open.priority);
    hist.push({ at: now, by: 'system', action: 'again', note: foCiTxt_(en, 160) });
    const r = Object.assign({}, open, { count: String((foNum_(open.count) || 1) + 1), last_at: now, updated_at: now, priority: foCiPriMax_(pri, open.priority), detail_en: foCiTxt_(en), detail_hi: foCiTxt_(hi),
      log_ids: [open.log_ids, logId].filter(String).join(',').split(',').slice(-20).join(','), history: JSON.stringify(hist.slice(-30)) });
    if (cat === 'night_movement' && foNum_(r.count) >= 3) { r.title_en = 'Repeated movement at night'; r.title_hi = 'रात में बार-बार हलचल'; }
    delete r._row; foUpdate_('CameraIncidents', open._row, r);
    if (raised) foCiNotify_(r, cam, opt);
    return r;
  }
  const rec = { incident_id: foId_('INC'), opened_at: now, updated_at: now, date: foToday_(), cam_id: cam.id, cam_name: cam.name, villa: cam.villa || '', category: cat, priority: pri, status: 'new',
    title_en: opt.title_en || title[0], title_hi: opt.title_hi || title[1], detail_en: foCiTxt_(en), detail_hi: foCiTxt_(hi || en), count: '1', last_at: now, log_ids: logId || '', evidence: '', evidence_at: '',
    assigned_to: '', history: JSON.stringify([{ at: now, by: 'system', action: 'opened', note: opt.why || '' }]), resolved_at: '', resolved_by: '', source: opt.source || '' };
  if (opt.evidence !== false && foCiSet_().evidence === 'on' && FO_CI_PRI.indexOf(pri) >= 1) { const ev = foCiEvidence_(cam, rec.incident_id); if (ev) { rec.evidence = ev; rec.evidence_at = now; } }
  foAppend_('CameraIncidents', rec);
  foCiNotify_(rec, cam, opt);
  return rec;
}
function foCiHist_(s) { try { const a = JSON.parse(s || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
/** What a camera log entry means (motion, offline, back online, a team report). AI looks are handled with their concerns, below. */
function foCiFromLog_(cam, kind, severity, en, hi, logId) {
  if (kind === 'motion' && severity !== 'low' && cam.night) return foCiOpen_(cam, 'night_movement', 'high', en, hi, logId, { source: 'EZVIZ', why: 'Movement the camera detected at night' });
  if (kind === 'offline') return foCiOpen_(cam, 'camera_health', 'medium', en, hi, logId, { source: 'health', evidence: false, title_en: 'Camera went offline', title_hi: 'कैमरा बंद हो गया' });
  if (kind === 'online') {
    foRows_('CameraIncidents').filter(r => r.cam_id === cam.id && r.category === 'camera_health' && FO_CI_OPEN.indexOf(r.status) >= 0 && /offline/i.test(r.title_en)).forEach(r => {
      const hist = foCiHist_(r.history); hist.push({ at: foNow_(), by: 'system', action: 'resolved', note: 'Camera came back online' });
      const x = Object.assign({}, r, { status: 'resolved', resolved_at: foNow_(), resolved_by: 'system', updated_at: foNow_(), history: JSON.stringify(hist.slice(-30)) }); delete x._row; foUpdate_('CameraIncidents', r._row, x);
    });
    return null;
  }
  if (kind === 'report') return foCiOpen_(cam, 'team_report', ['low', 'medium', 'high'].indexOf(severity) >= 0 ? severity : 'medium', en, hi, logId, { source: 'team', why: 'Reported from the team app' });
  return null;
}
/** Each concern from an AI look, through the rules. Low concerns stay in the log only. */
function foCiFromAi_(cam, note, logId) {
  const night = foCiNight_(), out = [];
  (note.concerns || []).forEach(c => {
    const cat = foCiClassify_(c.en || c.hi), pri = foCiPriority_(cat, c.severity, night);
    if (pri === 'low') return;
    out.push(foCiOpen_(cam, cat, pri, 'AI look: ' + (c.en || c.hi) + (note.scene_en ? ' (' + note.scene_en + ')' : ''), 'एआई: ' + (c.hi || c.en), logId, { source: 'AI', why: 'AI look at a still; the AI can be wrong' }));
  });
  return out;
}

/* ---------------------------------------------------------------- evidence ---------------- */
function foCiFolder_() {
  const p = PropertiesService.getScriptProperties(), id = p.getProperty('FO_CI_FOLDER');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const f = DriveApp.createFolder(FO_CI.FOLDER); p.setProperty('FO_CI_FOLDER', f.getId()); return f;
}
function foCiStill_(cam) {
  if (!cam || !cam.online || cam.encrypted) return null;
  const j = foCamCall_('/api/lapp/device/capture', { deviceSerial: cam.serial, channelNo: cam.channel }), pic = j.data && String(j.data.picUrl || '');
  if (j.code !== '200' || !/^https:\/\//i.test(pic)) return { error: foCamErr_(j.code, j.msg) };
  try { const r = UrlFetchApp.fetch(pic, { muteHttpExceptions: true }); if (r.getResponseCode() === 200) return { bytes: r.getBlob().getBytes() }; } catch (e) {}
  return { error: 'The picture could not be downloaded.' };
}
/** A still taken when the incident opened, kept in a private Drive folder. Returns the Drive file id, or ''. */
function foCiEvidence_(cam, incId) {
  const s = foCiStill_(cam); if (!s || !s.bytes) return '';
  try { return foCiFolder_().createFile(Utilities.newBlob(s.bytes, 'image/jpeg', incId + '.jpg')).getId(); } catch (e) { return ''; }
}
function foCiEvidenceGet_(scope, b, actor) {
  const inc = foCiFind_(scope, b.incident_id); if (!inc) return { ok: false, code: 'not_found', error: 'Incident not found.' };
  if (!inc.evidence) return { ok: false, code: 'none', error: 'No photo was kept for this incident.' };
  let bytes = null; try { bytes = DriveApp.getFileById(inc.evidence).getBlob().getBytes(); } catch (e) {}
  if (!bytes) return { ok: false, code: 'gone', error: 'The photo was deleted after ' + foCiSet_().keep_days + ' days.' };
  foAudit_(actor, 'camera_evidence', inc.incident_id, 'ok');
  return { image: 'data:image/jpeg;base64,' + Utilities.base64Encode(bytes), taken_at: inc.evidence_at };
}

/* ---------------------------------------------------------------- incidents: list and update ---------------- */
function foCiFind_(scope, id) {
  id = String(id || ''); const inc = foRows_('CameraIncidents').find(r => r.incident_id === id); if (!inc) return null;
  if (scope.all) return inc;
  return foCamVisible_(scope).cameras.some(c => c.id === inc.cam_id) ? inc : null;
}
function foCiShape_(r, scope) {
  const o = { incident_id: r.incident_id, opened_at: r.opened_at, last_at: r.last_at, cam_id: scope.all ? r.cam_id : foCamSid_(r.cam_id), cam_name: r.cam_name, villa: r.villa, category: r.category, priority: r.priority, status: r.status,
    title_en: r.title_en, title_hi: r.title_hi, detail_en: r.detail_en, detail_hi: r.detail_hi, count: foNum_(r.count) || 1, evidence: !!r.evidence, evidence_at: r.evidence_at, assigned_to: r.assigned_to,
    history: foCiHist_(r.history).slice(-10), resolved_at: r.resolved_at, resolved_by: r.resolved_by, source: r.source };
  return o;
}
function foCiList_(scope, b) {
  const days = Math.max(1, Math.min(90, Math.round(foNum_(b.days)) || 14)), from = foStaffAddDays_(foToday_(), -days);
  const ids = scope.all ? null : foCamVisible_(scope).cameras.map(c => c.id), props = foRows_('Properties'), pname = id => (props.find(p => p.property_id === id) || {}).name || '';
  const all = foRows_('CameraIncidents').filter(r => (!ids || ids.indexOf(r.cam_id) >= 0));
  const list = all.filter(r => r.date >= from || FO_CI_OPEN.indexOf(r.status) >= 0).filter(r => !b.villa || r.villa === b.villa).slice(-FO_CI.LIST_MAX).reverse()
    .sort((a, c) => (FO_CI_OPEN.indexOf(a.status) >= 0 ? 0 : 1) - (FO_CI_OPEN.indexOf(c.status) >= 0 ? 0 : 1) || FO_CI_PRI.indexOf(c.priority) - FO_CI_PRI.indexOf(a.priority) || (a.last_at < c.last_at ? 1 : -1))
    .map(r => Object.assign(foCiShape_(r, scope), { villa_name: r.villa ? pname(r.villa) : '' }));
  const open = all.filter(r => FO_CI_OPEN.indexOf(r.status) >= 0), today = foToday_();
  return { incidents: list, counts: { open: open.length, critical: open.filter(r => r.priority === 'critical').length, high: open.filter(r => r.priority === 'high').length, today: all.filter(r => r.date === today).length,
    false_positive: all.filter(r => r.status === 'false_positive' && r.date >= from).length, resolved: all.filter(r => r.status === 'resolved' && r.date >= from).length } };
}
function foCiUpdate_(scope, b, actor, who) {
  const inc = foCiFind_(scope, b.incident_id); if (!inc) return { ok: false, code: 'not_found', error: 'Incident not found.' };
  const status = String(b.status || ''), note = foCiTxt_(b.note, 300);
  if (status && FO_CI_STATUS.indexOf(status) < 0) return { ok: false, code: 'status', error: 'Pick a status.' };
  if ((status === 'resolved' || status === 'false_positive') && !note && inc.priority === 'critical') return { ok: false, code: 'note', error: 'Write what you found before closing a critical incident.' };
  const now = foNow_(), name = foCiTxt_(who || actor, 60), hist = foCiHist_(inc.history);
  hist.push({ at: now, by: name, action: status || 'note', note });
  const r = Object.assign({}, inc, { updated_at: now, history: JSON.stringify(hist.slice(-30)) });
  if (status) r.status = status;
  if (b.assign !== undefined) r.assigned_to = foCiTxt_(b.assign, 60);
  else if (status === 'investigating' && !inc.assigned_to) r.assigned_to = name;
  if (status === 'resolved' || status === 'false_positive') { r.resolved_at = now; r.resolved_by = name; } else if (status) { r.resolved_at = ''; r.resolved_by = ''; }
  delete r._row; foUpdate_('CameraIncidents', inc._row, r);
  foAudit_(actor, 'camera_incident', inc.incident_id + ' ' + (status || 'note') + (note ? ' · ' + note.slice(0, 80) : ''), 'ok');
  return { incident: foCiShape_(r, scope) };
}

/* ---------------------------------------------------------------- camera health (hourly) ---------------- */
function foCiHealth_(cams) {
  const p = PropertiesService.getScriptProperties(), hour = foCamHour_(), out = { checked: 0, problems: 0 };
  let st = {}; try { st = JSON.parse(p.getProperty('FO_CI_HEALTH') || '{}') || {}; } catch (e) { st = {}; }
  cams.forEach(c => {
    const s = st[c.id] || { by_hour: {}, hashes: [], fails: 0, flag: '' };
    const rec = { ts: foNow_(), date: foToday_(), hour: String(hour), cam_id: c.id, cam_name: c.name, villa: c.villa || '', online: c.online ? 'yes' : 'no', snap: '', bytes: '', ms: '', status: c.online ? 'ok' : 'offline', note: '' };
    if (c.online && c.encrypted) { rec.snap = 'skipped'; rec.note = 'Video encryption is on, so no picture can be checked.'; }
    else if (c.online) {
      const t0 = Date.now(), still = foCiStill_(c); rec.ms = String(Date.now() - t0);
      if (!still || !still.bytes) { rec.snap = 'failed'; rec.status = 'no_picture'; rec.note = (still && still.error) || 'No picture.'; s.fails = (s.fails || 0) + 1; }
      else {
        s.fails = 0; const n = still.bytes.length; rec.snap = 'ok'; rec.bytes = String(n);
        const hash = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, still.bytes)).slice(0, 16);
        const same = (s.by_hour[hour] || []).slice().sort((a, x) => a - x), med = same.length ? same[Math.floor(same.length / 2)] : 0;
        if (s.hashes.length >= 2 && s.hashes.slice(-2).every(x => x === hash)) { rec.status = 'frozen'; rec.note = 'The picture has not changed for three checks in a row: the camera may be frozen.'; }
        else if (same.length >= 3 && med > 0 && n < med * 0.35) { rec.status = 'dark'; rec.note = 'The picture is much smaller than usual for this hour: it may be dark, covered or blocked.'; }
        s.hashes = s.hashes.concat(hash).slice(-3); s.by_hour[hour] = (s.by_hour[hour] || []).concat(n).slice(-7);
      }
      if (s.fails >= 3) { rec.status = 'no_picture'; rec.note = 'The camera is online but has not given a picture for three checks.'; }
    }
    foAppend_('CameraHealth', rec); out.checked++;
    const bad = ['frozen', 'dark', 'no_picture'].indexOf(rec.status) >= 0 && (rec.status !== 'no_picture' || s.fails >= 3);
    if (bad && s.flag !== rec.status) {
      out.problems++;
      const hi = rec.status === 'frozen' ? 'कैमरे की तस्वीर अटकी हुई लगती है।' : rec.status === 'dark' ? 'तस्वीर बहुत अंधेरी या ढकी हुई लगती है।' : 'कैमरा चालू है पर तस्वीर नहीं दे रहा।';
      const id = foId_('CAM'); FO_CI_SKIP.log = true;
      try { foCamLog_(c, 'health', 'medium', rec.note, hi, { log_id: id, source: 'health' }); } finally { FO_CI_SKIP.log = false; }
      foCiOpen_(c, 'camera_health', 'medium', rec.note, hi, id, { source: 'health', evidence: rec.status !== 'no_picture', why: 'Hourly camera check' });
    }
    s.flag = bad ? rec.status : '';
    st[c.id] = s;
  });
  p.setProperty('FO_CI_HEALTH', JSON.stringify(st));
  return out;
}
function foCiHealthView_(scope) {
  const cams = foCamVisible_(scope).cameras.filter(c => scope.all ? !c.hidden : true), ids = cams.map(c => c.id), since = foStaffAddDays_(foToday_(), -7);
  const rows = foRows_('CameraHealth').filter(r => r.date >= since && ids.indexOf(r.cam_id) >= 0);
  return { cameras: cams.map(c => {
    const mine = rows.filter(r => r.cam_id === c.id), last = mine[mine.length - 1] || null, on = mine.filter(r => r.online === 'yes').length, ok = mine.filter(r => r.snap === 'ok').length, ms = mine.filter(r => r.ms).map(r => foNum_(r.ms));
    return { id: scope.all ? c.id : foCamSid_(c.id), name: c.name, villa_name: c.villa_name, online: c.online, encrypted: c.encrypted, checks: mine.length, uptime: mine.length ? Math.round(on * 100 / mine.length) : null,
      pictures: mine.length ? Math.round(ok * 100 / mine.length) : null, avg_ms: ms.length ? Math.round(ms.reduce((a, x) => a + x, 0) / ms.length) : null, last: last ? { ts: last.ts, status: last.status, note: last.note } : null,
      problems: mine.filter(r => ['frozen', 'dark', 'no_picture'].indexOf(r.status) >= 0).length };
  }) };
}

/* ---------------------------------------------------------------- zones ---------------- */
function foCiZonesAll_() { try { return JSON.parse((typeof foSettings_ === 'function' ? foSettings_() : {}).cam_zones || '{}') || {}; } catch (e) { return {}; } }
function foCiZones_(camId) { const z = foCiZonesAll_()[camId]; return Array.isArray(z) ? z : []; }
function foCiZonesSave_(b, user) {
  const cam = foCamFind_({ all: true }, b.id); if (!cam) return { ok: false, code: 'not_found', error: 'Camera not found.' };
  const n = v => Math.max(0, Math.min(1, Math.round(foNum_(v) * 1000) / 1000));
  const hr = v => { const x = Math.round(foNum_(v)); return v === '' || v == null || x < 0 || x > 23 ? '' : x; };
  const zones = (Array.isArray(b.zones) ? b.zones : []).slice(0, FO_CI.ZONES_MAX).map((z, i) => {
    const pts = (Array.isArray(z.points) ? z.points : []).slice(0, FO_CI.POINTS_MAX).map(p => [n(p[0]), n(p[1])]);
    const r = z.rules || {};
    return { id: /^z[a-z0-9]{1,8}$/.test(String(z.id)) ? String(z.id) : 'z' + (i + 1), name: foCiTxt_(z.name, 40) || ('Zone ' + (i + 1)), type: FO_CI_ZONE_TYPES.indexOf(z.type) >= 0 ? z.type : 'custom', points: pts,
      rules: { any_person: r.any_person === true || r.any_person === 'yes', from: hr(r.from), to: hr(r.to), max_people: r.max_people === '' || r.max_people == null ? '' : Math.max(0, Math.min(99, Math.round(foNum_(r.max_people)))),
        max_vehicles: r.max_vehicles === '' || r.max_vehicles == null ? '' : Math.max(0, Math.min(99, Math.round(foNum_(r.max_vehicles)))), left_object: r.left_object === true || r.left_object === 'yes' } };
  }).filter(z => z.points.length >= 3);
  const all = foCiZonesAll_(); if (zones.length) all[cam.id] = zones; else delete all[cam.id];
  foSettingSet_('cam_zones', JSON.stringify(all));
  foAudit_(user.email, 'camera_zones', cam.id + ' · ' + zones.length + ' zone(s)', 'ok');
  return { zones };
}
/** AI counts people / vehicles inside each zone from a fresh still; the rules (code, not the AI) decide what is an incident. */
function foCiZoneCheck_(cam, actor) {
  const zones = foCiZones_(cam.id); if (!zones.length) return { ok: false, code: 'no_zones', error: 'This camera has no zones yet.' };
  const ai = typeof foStaffAiReady_ === 'function' ? foStaffAiReady_() : { any: false };
  if (!ai.any) return { ok: false, code: 'no_ai', error: 'No AI key: add GEMINI_API_KEY (free) in Script Properties.' };
  const still = foCiStill_(cam); if (!still || !still.bytes) return { ok: false, code: 'no_picture', error: (still && still.error) || 'The camera gave no picture.' };
  const b64 = Utilities.base64Encode(still.bytes), prompt = FO_CI_ZONE_PROMPT + '\nZONES: ' + JSON.stringify(zones.map(z => ({ id: z.id, name: z.name, points: z.points })));
  const tried = [], res = (ai.gemini && foStaffVisionAsk_('gemini', prompt, [b64], tried)) || (ai.groq && foStaffVisionAsk_('groq', prompt, [b64], tried));
  if (!res) return { ok: false, code: 'ai', error: 'The AI did not answer (' + tried.join(', ') + ').' };
  const got = Array.isArray(res.j && res.j.zones) ? res.j.zones : [], h = foCamHour_(), out = [];
  zones.forEach(z => {
    const a = got.find(x => String(x && x.id) === z.id) || {}, people = Math.max(0, Math.min(99, Math.round(foNum_(a.people)))), vehicles = Math.max(0, Math.min(99, Math.round(foNum_(a.vehicles))));
    const conf = Math.max(0, Math.min(100, Math.round(foNum_(a.confidence)))), left = a.left_object === true, r = z.rules || {};
    const win = r.from === '' || r.to === '' || r.from == null ? true : foCiIn_(h, r.from, r.to);
    const facts = [people + (people === 1 ? ' person' : ' people'), vehicles + (vehicles === 1 ? ' vehicle' : ' vehicles')].concat(left ? ['an object left alone'] : []).join(', ');
    const en = 'Zone "' + z.name + '": ' + facts + (conf ? ' (AI confidence ' + conf + '%)' : ''), hi = 'ज़ोन "' + z.name + '": ' + people + ' लोग, ' + vehicles + ' गाड़ियाँ' + (left ? ', कोई सामान अकेला पड़ा' : '');
    const logId = foId_('CAM'); FO_CI_SKIP.log = true;
    try { foCamLog_(cam, 'zone', 'low', en, hi, { log_id: logId, people: String(people), source: 'zone:' + z.id }); } finally { FO_CI_SKIP.log = false; }
    const zr = { zone: z.id, name: z.name, type: z.type, people, vehicles, left, confidence: conf, incidents: [] };
    const sure = conf >= 50, tag = sure ? '' : ' The AI is not sure; please check.';
    if (people > 0 && win && (z.type === 'restricted' || r.any_person)) zr.incidents.push(foCiOpen_(cam, 'zone', sure ? 'critical' : 'high', en + '.' + tag, hi, logId, { source: 'zone', why: 'Zone rule: ' + z.name, title_en: 'Person in ' + z.name, title_hi: z.name + ' में कोई व्यक्ति', email: true }));
    if (r.max_people !== '' && r.max_people != null && people > r.max_people) zr.incidents.push(foCiOpen_(cam, 'crowd', 'high', en + ' (limit ' + r.max_people + ').' + tag, hi, logId, { source: 'zone', why: 'Zone limit: ' + z.name }));
    if (r.max_vehicles !== '' && r.max_vehicles != null && vehicles > r.max_vehicles) zr.incidents.push(foCiOpen_(cam, 'vehicle', 'medium', en + ' (limit ' + r.max_vehicles + ' vehicles).', hi, logId, { source: 'zone', why: 'Zone limit: ' + z.name }));
    if (left && (r.left_object || z.type === 'restricted' || z.type === 'entrance')) zr.incidents.push(foCiOpen_(cam, 'unattended', 'medium', en + '.' + tag, hi, logId, { source: 'zone', why: 'Zone rule: ' + z.name }));
    zr.incidents = zr.incidents.map(x => x.incident_id); out.push(zr);
  });
  foAudit_(actor || 'system', 'camera_zone_check', cam.id + ' · ' + out.length + ' zone(s)', 'ok');
  return { zones: out, provider: res.provider };
}

/* ---------------------------------------------------------------- search in plain words ---------------- */
const FO_CI_KINDS = ['motion', 'ai', 'zone', 'offline', 'online', 'report', 'health'];
function foCiSearchPrompt_(q, cams) {
  return ['You turn a question about security-camera events into search filters. Today is ' + foToday_() + ' (India time), it is now ' + foCamHour_() + ':00.',
    'Cameras: ' + JSON.stringify(cams.map(c => c.name)) + '. Event kinds: motion (the camera detected movement or a person), ai (an AI look at a still: counts people and vehicles, notes concerns),',
    'zone (people/vehicles counted inside a drawn zone), offline, online, report (the team reported something), health (camera problem). Incident categories: ' + Object.keys(FO_CI_CAT).join(', ') + '.',
    'Return JSON only: {"from":"YYYY-MM-DD","to":"YYYY-MM-DD","hour_from":0-23 or null,"hour_to":0-24 or null,"cameras":[names from the list],"kinds":[kinds],"categories":[categories],',
    '"min_people":number or null,"min_vehicles":number or null,"words":[a few plain words that must appear],"incidents_only":true|false}. Use [] or null for anything not asked. "After midnight" = hour_from 0, hour_to 5.',
    'QUESTION: ' + q].join('\n');
}
function foCiRuleParse_(q, cams) {
  const t = q.toLowerCase(), today = foToday_(), f = { from: foStaffAddDays_(today, -7), to: today, hour_from: null, hour_to: null, cameras: [], kinds: [], categories: [], min_people: null, min_vehicles: null, words: [], incidents_only: false };
  if (/\btoday\b|आज/.test(t)) f.from = today; else if (/yesterday|कल/.test(t)) { f.from = foStaffAddDays_(today, -1); f.to = f.from; } else { const m = t.match(/last (\d{1,2}) days?/); if (m) f.from = foStaffAddDays_(today, -Number(m[1])); else if (/this month|month/.test(t)) f.from = foStaffAddDays_(today, -30); }
  const b = t.match(/between (\d{1,2})\s*(am|pm)? and (\d{1,2})\s*(am|pm)?/);
  const h24 = (n, ap) => { n = Number(n) % 12; return ap === 'pm' ? n + 12 : n; };
  if (b) { f.hour_from = h24(b[1], b[2] || b[4]); f.hour_to = h24(b[3], b[4]); }
  else if (/after midnight/.test(t)) { f.hour_from = 0; f.hour_to = 5; }
  else if (/\bnight\b|रात/.test(t)) { const w = foCamWatchSet_(); f.hour_from = w.night_from; f.hour_to = w.night_to; }
  cams.forEach(c => { if (t.indexOf(String(c.name).toLowerCase()) >= 0 || String(c.name).toLowerCase().split(/\s+/).some(w => w.length > 3 && !/rudrangan|camera/.test(w) && t.indexOf(w) >= 0)) f.cameras.push(c.name); });
  if (/vehicle|car\b|cars|bike|truck/.test(t)) { f.min_vehicles = 1; f.kinds = ['ai', 'zone']; }
  if (/people|person|someone|human|लोग|व्यक्ति/.test(t)) { f.min_people = 1; f.kinds = ['ai', 'zone', 'motion']; }
  if (/offline|disconnect|down|health|frozen/.test(t)) { f.kinds = ['offline', 'online', 'health']; f.min_people = null; }
  if (/intrusion|restricted/.test(t)) { f.categories = ['zone', 'intrusion']; f.incidents_only = true; }
  if (/unattended|bag|parcel|left behind/.test(t)) { f.categories = ['unattended']; f.incidents_only = true; }
  if (/smoke|fire/.test(t)) { f.categories = ['fire_smoke']; f.incidents_only = true; }
  if (/report/.test(t)) f.kinds = ['report'];
  if (/movement|motion/.test(t) && !f.kinds.length) f.kinds = ['motion'];
  return f;
}
function foCiSearch_(scope, b, actor) {
  const q = foCiTxt_(b.q, 300); if (!q) return { ok: false, code: 'q', error: 'Type what you are looking for.' };
  if (foCounter_('FO_CI_Q_' + foHmac_(String(actor)).slice(0, 10), 3600) > 60) return { ok: false, code: 'busy', error: 'Too many searches in the last hour. Try again later.' };
  const cams = foCamVisible_(scope).cameras.filter(c => scope.all ? !c.hidden : true), today = foToday_();
  let f = null, how = 'rules';
  const ai = typeof foStaffAiReady_ === 'function' ? foStaffAiReady_() : { any: false };
  if (ai.any && b.ai !== false) { const tried = [], r = (ai.gemini && foStaffVisionAsk_('gemini', foCiSearchPrompt_(q, cams), [], tried)) || (ai.groq && foStaffVisionAsk_('groq', foCiSearchPrompt_(q, cams), [], tried)); if (r && r.j) { f = r.j; how = 'ai'; } }
  if (!f) f = foCiRuleParse_(q, cams);
  const day = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '', lo = foStaffAddDays_(today, -FO_CI.SEARCH_DAYS);
  const hr = v => v === null || v === undefined || v === '' ? null : Math.max(0, Math.min(24, Math.round(foNum_(v))));
  const F = { from: day(f.from) || foStaffAddDays_(today, -7), to: day(f.to) || today, hour_from: hr(f.hour_from), hour_to: hr(f.hour_to),
    cameras: (Array.isArray(f.cameras) ? f.cameras : []).map(String).filter(n => cams.some(c => c.name === n)), kinds: (Array.isArray(f.kinds) ? f.kinds : []).filter(k => FO_CI_KINDS.indexOf(k) >= 0),
    categories: (Array.isArray(f.categories) ? f.categories : []).filter(k => FO_CI_CAT[k]), min_people: f.min_people == null || f.min_people === '' ? null : Math.max(0, Math.round(foNum_(f.min_people))),
    min_vehicles: f.min_vehicles == null || f.min_vehicles === '' ? null : Math.max(0, Math.round(foNum_(f.min_vehicles))), words: (Array.isArray(f.words) ? f.words : []).map(w => foCiTxt_(w, 30).toLowerCase()).filter(String).slice(0, 4), incidents_only: f.incidents_only === true };
  if (F.from < lo) F.from = lo; if (F.to > today) F.to = today; if (F.from > F.to) F.from = F.to;
  const camIds = cams.filter(c => !F.cameras.length || F.cameras.indexOf(c.name) >= 0).map(c => c.id);
  const inHours = ts => { if (F.hour_from === null || F.hour_to === null) return true; const h = foCiHourOf_(ts); return foCiIn_(h, F.hour_from, F.hour_to === 24 ? 0 : F.hour_to) || (F.hour_from === 0 && F.hour_to === 24); };
  const veh = x => { const m = String(x.text_en || '').match(/(\d+) vehicles?/); return m ? Number(m[1]) : 0; };
  const words = x => F.words.every(w => (String(x.text_en) + ' ' + String(x.title_en || '') + ' ' + String(x.detail_en || '') + ' ' + String(x.cam_name)).toLowerCase().indexOf(w) >= 0);
  const peopleOk = x => F.min_people === null || foNum_(x.people) >= F.min_people || (x.kind === 'motion' && /human|person|people/i.test(x.text_en));
  const results = F.incidents_only ? [] : foRows_('CameraLog').filter(x => x.date >= F.from && x.date <= F.to && camIds.indexOf(x.cam_id) >= 0 && inHours(x.ts) && (!F.kinds.length || F.kinds.indexOf(x.kind) >= 0)
    && peopleOk(x) && (F.min_vehicles === null || veh(x) >= F.min_vehicles) && words(x)).reverse().slice(0, 200)
    .map(x => ({ log_id: x.log_id, ts: x.ts, cam_id: scope.all ? x.cam_id : foCamSid_(x.cam_id), cam_name: x.cam_name, kind: x.kind, severity: x.severity, text_en: x.text_en, text_hi: x.text_hi, people: x.people }));
  const incidents = foRows_('CameraIncidents').filter(r => r.date >= F.from && r.date <= F.to && camIds.indexOf(r.cam_id) >= 0 && inHours(r.opened_at) && (!F.categories.length || F.categories.indexOf(r.category) >= 0) && (F.categories.length || F.incidents_only || words(r)) && words(r))
    .reverse().slice(0, 100).map(r => foCiShape_(r, scope));
  const nm = h => h === null ? '' : ((h % 12) || 12) + (h < 12 || h === 24 ? ' AM' : ' PM');
  const explain = [F.from === F.to ? F.from : F.from + ' to ' + F.to, F.hour_from !== null && F.hour_to !== null ? nm(F.hour_from) + ' to ' + nm(F.hour_to) : '', F.cameras.length ? F.cameras.join(', ') : 'all your cameras',
    F.kinds.length ? 'kinds: ' + F.kinds.join(', ') : '', F.categories.length ? 'incidents: ' + F.categories.join(', ') : '', F.min_people !== null ? 'at least ' + F.min_people + ' people' : '', F.min_vehicles !== null ? 'at least ' + F.min_vehicles + ' vehicles' : '',
    F.words.length ? 'words: ' + F.words.join(', ') : ''].filter(String).join(' · ');
  foAudit_(actor, 'camera_search', q.slice(0, 120) + ' → ' + results.length + '/' + incidents.length, 'ok');
  return { filters: F, explain, how, results, incidents, note: 'This searches what was logged: the cameras\' own motion events, AI looks at stills, zone counts, health checks and reports. It does not search through video.' };
}

/* ---------------------------------------------------------------- analytics and reports (real logged data only) ---------------- */
function foCiStats_(scope, b) {
  const days = Math.max(1, Math.min(60, Math.round(foNum_(b.days)) || 7)), today = foToday_(), from = foStaffAddDays_(today, -(days - 1));
  const cams = foCamVisible_(scope).cameras.filter(c => scope.all ? !c.hidden : true), ids = cams.map(c => c.id);
  const log = foRows_('CameraLog').filter(x => x.date >= from && ids.indexOf(x.cam_id) >= 0), inc = foRows_('CameraIncidents').filter(r => r.date >= from && ids.indexOf(r.cam_id) >= 0);
  const health = foRows_('CameraHealth').filter(r => r.date >= from && ids.indexOf(r.cam_id) >= 0), veh = x => { const m = String(x.text_en || '').match(/(\d+) vehicles?/); return m ? Number(m[1]) : 0; };
  const set = foCamWatchSet_(), dayList = [];
  for (let i = 0; i < days; i++) { const d = foStaffAddDays_(from, i), L = log.filter(x => x.date === d), looks = L.filter(x => x.kind === 'ai' || x.kind === 'zone');
    dayList.push({ date: d, motion: L.filter(x => x.kind === 'motion').length, night: L.filter(x => x.kind === 'motion' && x.severity !== 'low').length, looks: looks.length,
      people_max: looks.reduce((m, x) => Math.max(m, foNum_(x.people)), 0), vehicles_max: looks.reduce((m, x) => Math.max(m, veh(x)), 0), incidents: inc.filter(r => r.date === d).length }); }
  const hours = []; for (let h = 0; h < 24; h++) hours.push(0); log.filter(x => x.kind === 'motion').forEach(x => { const h = foCiHourOf_(x.ts); if (h >= 0) hours[h]++; });
  const cats = {}; inc.forEach(r => { cats[r.category] = (cats[r.category] || 0) + 1; });
  const status = {}; inc.forEach(r => { status[r.status] = (status[r.status] || 0) + 1; });
  const uptime = cams.map(c => { const m = health.filter(r => r.cam_id === c.id); return { name: c.name, checks: m.length, pct: m.length ? Math.round(m.filter(r => r.online === 'yes').length * 100 / m.length) : null }; });
  const zones = {}; log.filter(x => x.kind === 'zone').forEach(x => { const n = (String(x.text_en).match(/^Zone "([^"]+)"/) || [])[1] || 'zone', k = x.cam_name + ' · ' + n, z = zones[k] || (zones[k] = { name: k, checks: 0, people: 0, vehicles: 0 }); z.checks++; z.people += foNum_(x.people); z.vehicles += veh(x); });
  return { days: dayList, hours, categories: cats, statuses: status, uptime, zones: Object.keys(zones).map(k => zones[k]), night: { from: set.night_from, to: set.night_to },
    totals: { motion: log.filter(x => x.kind === 'motion').length, looks: log.filter(x => x.kind === 'ai' || x.kind === 'zone').length, incidents: inc.length, open: inc.filter(r => FO_CI_OPEN.indexOf(r.status) >= 0).length,
      false_positive: inc.filter(r => r.status === 'false_positive').length, cameras: cams.length, online: cams.filter(c => c.online).length } };
}
function foCiReport_(scope, days) {
  const s = foCiStats_(scope, { days }), t = s.totals, lines = [];
  lines.push('Surveillance report · last ' + days + ' day' + (days === 1 ? '' : 's') + ' to ' + Utilities.formatDate(new Date(), FO.TZ, 'd MMM yyyy'), '');
  lines.push('Cameras: ' + t.online + ' of ' + t.cameras + ' online now. Uptime from the hourly checks: ' + (s.uptime.map(u => u.name + ' ' + (u.pct === null ? 'no checks yet' : u.pct + '%')).join(', ') || 'no checks yet') + '.');
  lines.push('Movement the cameras detected: ' + t.motion + ' (busiest hour: ' + (t.motion ? (s.hours.indexOf(Math.max.apply(null, s.hours)) % 12 || 12) + (s.hours.indexOf(Math.max.apply(null, s.hours)) < 12 ? ' AM' : ' PM') : 'none') + '). AI looks at stills: ' + t.looks + '.');
  lines.push('Incidents: ' + t.incidents + ' (' + t.open + ' still open, ' + t.false_positive + ' marked false positive).');
  Object.keys(s.categories).sort((a, b) => s.categories[b] - s.categories[a]).forEach(k => lines.push('• ' + (FO_CI_CAT[k] || FO_CI_CAT.other)[0] + ': ' + s.categories[k]));
  if (s.zones.length) { lines.push('', 'Zones (people / vehicles counted by the AI, all checks added up):'); s.zones.forEach(z => lines.push('• ' + z.name + ': ' + z.people + ' / ' + z.vehicles + ' in ' + z.checks + ' checks')); }
  lines.push('', 'Every figure comes from the camera log in Founder OS. AI counts come from stills at the hours you chose, not from continuous video.');
  return { text: lines.join('\n'), stats: s };
}

/* ---------------------------------------------------------------- Telegram (optional) ---------------- */
function foCiTgState_() { const p = PropertiesService.getScriptProperties(); return { token: !!p.getProperty('TG_BOT_TOKEN'), chat: !!p.getProperty('TG_CHAT_ID'), bot: p.getProperty('TG_BOT_NAME') || '' }; }
function foCiTgCall_(method, payload) {
  const tok = PropertiesService.getScriptProperties().getProperty('TG_BOT_TOKEN'); if (!tok) return { ok: false, description: 'No bot token.' };
  try { const r = UrlFetchApp.fetch('https://api.telegram.org/bot' + tok + '/' + method, { method: 'post', payload: payload || {}, muteHttpExceptions: true }); return JSON.parse(r.getContentText() || '{}'); } catch (e) { return { ok: false, description: 'Telegram could not be reached.' }; }
}
function foCiTgSave_(b, user) {
  const p = PropertiesService.getScriptProperties();
  if (b.remove === true) { ['TG_BOT_TOKEN', 'TG_CHAT_ID', 'TG_BOT_NAME'].forEach(k => p.deleteProperty(k)); foAudit_(user.email, 'telegram', 'removed', 'ok'); return { telegram: foCiTgState_() }; }
  const tok = String(b.tg_token || '').trim();   /* b.token is the session */
  if (!/^\d{5,12}:[A-Za-z0-9_-]{30,60}$/.test(tok)) return { ok: false, error: 'That bot token does not look right: copy it again from @BotFather.' };
  const old = p.getProperty('TG_BOT_TOKEN'); p.setProperty('TG_BOT_TOKEN', tok);
  const me = foCiTgCall_('getMe', {});
  if (!me.ok) { if (old) p.setProperty('TG_BOT_TOKEN', old); else p.deleteProperty('TG_BOT_TOKEN'); foAudit_(user.email, 'telegram', 'token refused', 'failed'); return { ok: false, error: 'Telegram did not accept that token.' }; }
  p.setProperty('TG_BOT_NAME', String((me.result && me.result.username) || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 40)); p.deleteProperty('TG_CHAT_ID');
  foAudit_(user.email, 'telegram', 'token saved', 'ok');
  return { telegram: foCiTgState_() };
}
/** After the founder sends any message to the bot, this lists the chats that wrote to it, so they pick theirs. */
function foCiTgFind_() {
  const u = foCiTgCall_('getUpdates', { limit: '20' }); if (!u.ok) return { ok: false, error: u.description || 'Telegram did not answer.' };
  const seen = {}, chats = [];
  (u.result || []).forEach(x => { const c = (x.message || x.channel_post || x.my_chat_member || {}).chat; if (c && !seen[c.id]) { seen[c.id] = 1; chats.push({ id: String(c.id), name: foCiTxt_(c.title || [c.first_name, c.last_name].filter(Boolean).join(' ') || c.username || 'Chat', 60), type: String(c.type || '') }); } });
  return { chats };
}
function foCiTgChat_(b, user) {
  const id = String(b.chat_id || ''); if (!/^-?\d{3,20}$/.test(id)) return { ok: false, error: 'Pick a chat.' };
  const p = PropertiesService.getScriptProperties(); p.setProperty('TG_CHAT_ID', id);
  const r = foCiTgCall_('sendMessage', { chat_id: id, text: 'AP Villas cameras: alerts will come to this chat. (Test from Founder OS)' });
  if (!r.ok) { p.deleteProperty('TG_CHAT_ID'); return { ok: false, error: 'Telegram could not send to that chat: ' + foCiTxt_(r.description, 120) }; }
  foAudit_(user.email, 'telegram', 'chat set', 'ok'); return { telegram: foCiTgState_(), sent: true };
}
function foCiNotify_(inc, cam, opt) {
  opt = opt || {};
  const tg = foCiTgState_(), set = foCiSet_(), crit = inc.priority === 'critical';
  if (opt.email && crit && foCamWatchSet_().alerts === 'on') foCamMail_('Critical: ' + inc.title_en + ' · ' + inc.cam_name, inc.detail_en + '\n\nOpen the incident: https://www.apvillasandresorts.in/founder/#/cameras/incidents\nThe AI counts from a still and can be wrong: check the camera live.');
  if (!tg.token || !tg.chat) return;
  if (FO_CI_PRI.indexOf(inc.priority) < FO_CI_PRI.indexOf(set.tg_min) && !crit) return;
  if (!crit && set.quiet === 'on' && foCiIn_(foCamHour_(), set.quiet_from, set.quiet_to)) return;
  if (!crit && foCounter_('FO_CI_TG', 3600) > FO_CI.TG_PER_HOUR) return;
  const icon = { critical: '🔴', high: '🟠', medium: '🟡', low: '⚪' }[inc.priority] || '•';
  const text = icon + ' ' + inc.priority.toUpperCase() + ' · ' + inc.title_en + '\n' + inc.cam_name + (cam && cam.villa_name ? ' (' + cam.villa_name + ')' : '') + '\n' + Utilities.formatDate(new Date(Date.parse(inc.last_at || inc.opened_at) || Date.now()), FO.TZ, 'd MMM, h:mm a') +
    (foNum_(inc.count) > 1 ? ' · seen ' + inc.count + ' times' : '') + '\n' + String(inc.detail_en || '').slice(0, 500) + '\n\nOpen: https://www.apvillasandresorts.in/founder/#/cameras/incidents';
  const chat = PropertiesService.getScriptProperties().getProperty('TG_CHAT_ID');
  let sent = null;
  if (inc.evidence) { try { sent = foCiTgCall_('sendPhoto', { chat_id: chat, caption: text.slice(0, 1000), photo: DriveApp.getFileById(inc.evidence).getBlob() }); } catch (e) { sent = null; } }
  if (!sent || !sent.ok) sent = foCiTgCall_('sendMessage', { chat_id: chat, text });
  foAudit_('system', 'telegram_alert', inc.incident_id + ' ' + inc.priority, sent && sent.ok ? 'ok' : 'failed');
}

/* ---------------------------------------------------------------- recordings and capabilities ---------------- */
/** HLS for a recording around a moment: the camera's memory card first, then EZVIZ cloud recording. */
function foCiRec_(scope, b, actor) {
  let cam = null, at = Date.parse(b.at || '');
  if (b.incident_id) { const inc = foCiFind_(scope, b.incident_id); if (!inc) return { ok: false, code: 'not_found', error: 'Incident not found.' }; cam = foCamVisible_(scope).cameras.find(c => c.id === inc.cam_id); at = Date.parse(inc.opened_at); }
  else cam = foCamFind_(scope, b.id);
  if (!cam) return { ok: false, code: 'not_found', error: 'Camera not found.' };
  if (!isFinite(at)) return { ok: false, code: 'time', error: 'Pick a time.' };
  const fmt = ms => Utilities.formatDate(new Date(ms), FO.TZ, 'yyyy-MM-dd HH:mm:ss'), start = fmt(at - 60000), stop = fmt(at + 120000);
  let j = null;
  for (const type of [2, 3]) {
    j = foCamCall_('/api/lapp/live/address/get', { deviceSerial: cam.serial, channelNo: cam.channel, protocol: 2, quality: 2, type, startTime: start, stopTime: stop, expireTime: 600 });
    const url = j.data && String(j.data.url || '');
    if (j.code === '200' && /^https:\/\/[a-z0-9.-]+\.(ezvizlife\.com|ezviz\.com|ys7\.com)(:\d{2,5})?\//i.test(url)) { foAudit_(actor, 'camera_recording', cam.id + ' ' + start + (type === 2 ? ' card' : ' cloud'), 'ok'); return { url, from: start, to: stop, source: type === 2 ? 'memory card' : 'EZVIZ cloud' }; }
  }
  foAudit_(actor, 'camera_recording', cam.id + ' ' + (j && j.code), 'failed');
  return { ok: false, code: 'no_recording', error: 'No recording for that time: the camera needs a memory card (or EZVIZ cloud recording) and video encryption off. EZVIZ said: ' + foCamErr_(j && j.code, j && j.msg) };
}
function foCiCaps_(b, user) {
  const cam = foCamFind_({ all: true }, b.id); if (!cam) return { ok: false, code: 'not_found', error: 'Camera not found.' };
  const info = foCamCall_('/api/lapp/device/info', { deviceSerial: cam.serial }), cap = foCamCall_('/api/lapp/device/capacity', { deviceSerial: cam.serial });
  const d = info.code === '200' && info.data ? info.data : {}, c = cap.code === '200' && cap.data ? cap.data : {};
  const supports = Object.keys(c).filter(k => /^support_/.test(k) && String(c[k]) !== '0' && String(c[k]) !== '').map(k => k.replace(/^support_/, '').replace(/_/g, ' ')).slice(0, 40);
  const out = { id: cam.id, name: cam.name, model: foCiTxt_(d.model, 40), online: String(d.status) === '1' || cam.online, encrypted: String(d.isEncrypt) === '1', defence: d.defence !== undefined ? String(d.defence) : '', net: foCiTxt_(d.netType, 20),
    signal: d.signal !== undefined ? foCiTxt_(d.signal, 10) : '', supports, ptz: supports.some(s => /ptz/.test(s)), checked_at: foNow_(), error: info.code === '200' ? '' : foCamErr_(info.code, info.msg) };
  let all = {}; try { all = JSON.parse((typeof foSettings_ === 'function' ? foSettings_() : {}).cam_caps || '{}') || {}; } catch (e) {} all[cam.id] = out; foSettingSet_('cam_caps', JSON.stringify(all));
  foAudit_(user.email, 'camera_caps', cam.id, info.code === '200' ? 'ok' : 'failed');
  return { caps: out };
}

/* ---------------------------------------------------------------- hourly and daily ---------------- */
function foCiHourly_() {
  if (!foCamReady_() || foCamWatchSet_().on === 'off') return '';
  const set = foCiSet_(), out = [], cams = foCamVisible_({ all: true }).cameras.filter(c => !c.hidden);
  if (set.health === 'on' && cams.length) { const h = foCiHealth_(cams); out.push('health ' + h.checked + (h.problems ? ', ' + h.problems + ' problem(s)' : '')); }
  const all = typeof foSettings_ === 'function' ? foSettings_() : {}, today = foToday_(), hour = foCamHour_(), w = foCamWatchSet_();
  if (all.ci_daily_last !== today && hour >= w.brief_hour) { foSettingSet_('ci_daily_last', today); out.push(foCiDaily_(set)); }
  const dow = Number(Utilities.formatDate(new Date(), FO.TZ, 'u'));
  if (set.weekly === 'on' && dow === 1 && hour >= w.brief_hour && all.ci_week_last !== today && w.alerts === 'on') { foSettingSet_('ci_week_last', today); const r = foCiReport_({ all: true }, 7); if (foCamMail_('Weekly surveillance report · ' + Utilities.formatDate(new Date(), FO.TZ, 'd MMM'), r.text)) out.push('weekly report emailed'); }
  return out.filter(String).join('; ');
}
/** Once a day: delete evidence photos older than the retention days, keep the health tab to its last rows. */
function foCiDaily_(set) {
  let gone = 0;
  try { const cut = Date.now() - set.keep_days * 86400000, it = foCiFolder_().getFiles(); while (it.hasNext()) { const f = it.next(); if (f.getDateCreated().getTime() < cut) { f.setTrashed(true); gone++; } } } catch (e) {}
  try { const sh = foTab_('CameraHealth'), n = sh.getLastRow() - 1; if (n > FO_CI.HEALTH_KEEP) { sh.deleteRows(2, n - FO_CI.HEALTH_KEEP); delete FO_MEMO.rows.CameraHealth; delete FO_MEMO.last.CameraHealth; } } catch (e) {}
  return gone ? gone + ' old evidence photo(s) deleted' : '';
}

/* ---------------------------------------------------------------- routes ---------------- */
function foCiRoutes_() {
  const A = { all: true };
  return {
    'f.ci.list': [(b) => foCiList_(A, b), 'manager'],
    'f.ci.update': [(b, u) => foCiUpdate_(A, b, u.email, u.email), 'manager'],
    'f.ci.evidence': [(b, u) => foCiEvidenceGet_(A, b, u.email), 'manager'],
    'f.ci.rec': [(b, u) => foCiRec_(A, b, u.email), 'manager'],
    'f.ci.health': [() => foCiHealthView_(A), 'manager'],
    'f.ci.stats': [(b) => foCiStats_(A, b), 'manager'],
    'f.ci.report': [(b) => { const d = Math.max(1, Math.min(30, Math.round(foNum_(b.days)) || 7)); return { text: foCiReport_(A, d).text }; }, 'manager'],
    'f.ci.search': [(b, u) => foCiSearch_(A, b, u.email), 'manager'],
    'f.ci.zones': [(b) => { const cam = foCamFind_(A, b.id); return cam ? { zones: foCiZones_(cam.id), types: FO_CI_ZONE_TYPES } : { ok: false, error: 'Camera not found.' }; }, 'manager'],
    'f.ci.zones.save': [foCiZonesSave_, 'founder'],
    'f.ci.zones.check': [(b, u) => { const cam = foCamFind_(A, b.id); if (!cam) return { ok: false, error: 'Camera not found.' }; const c = CacheService.getScriptCache(), k = 'FO_CI_ZC_' + cam.id; if (c.get(k)) return { ok: false, code: 'wait', error: 'Zones were checked a moment ago. Try again in 2 minutes.' }; const r = foCiZoneCheck_(cam, u.email); if (r.ok !== false) c.put(k, '1', 120); return r; }, 'manager'],
    'f.ci.caps': [foCiCaps_, 'founder'],
    'f.ci.set': [() => ({ set: foCiSet_(), telegram: foCiTgState_() }), 'manager'],
    'f.ci.set.save': [foCiSetSave_, 'founder'],
    'f.ci.tg.save': [foCiTgSave_, 'founder'],
    'f.ci.tg.find': [() => foCiTgFind_(), 'founder'],
    'f.ci.tg.chat': [foCiTgChat_, 'founder'],
  };
}
function foCiStaffRoutes_() {
  return {
    'f.st.ci.list': (b, st) => foCiList_({ staff: st }, b),
    'f.st.ci.update': (b, st) => foCiUpdate_({ staff: st }, b, foStaffActor_(st), st.name),
    'f.st.ci.evidence': (b, st) => foCiEvidenceGet_({ staff: st }, b, foStaffActor_(st)),
    'f.st.ci.rec': (b, st) => foCiRec_({ staff: st }, b, foStaffActor_(st)),
    'f.st.ci.health': (b, st) => foCiHealthView_({ staff: st }),
    'f.st.ci.search': (b, st) => foCiSearch_({ staff: st }, b, foStaffActor_(st)),
  };
}

/* ---------------------------------------------------------------- install ---------------- */
/* Joins the other files when the project loads (this file comes last): two tabs, the founder and team routes, and every camera log
   entry, AI look and hourly check passes through the incident rules. A failure here never stops the camera code it wraps. */
const FO_CI_SKIP = { log: false };
const FO_CI_LAST = {};
(function foCiInstall_() {
  if (FO_TABS.CameraIncidents) return;
  FO_TABS.CameraIncidents = ['incident_id', 'opened_at', 'updated_at', 'date', 'cam_id', 'cam_name', 'villa', 'category', 'priority', 'status', 'title_en', 'title_hi', 'detail_en', 'detail_hi', 'count', 'last_at', 'log_ids',
    'evidence', 'evidence_at', 'assigned_to', 'history', 'resolved_at', 'resolved_by', 'source'];
  FO_TABS.CameraHealth = ['ts', 'date', 'hour', 'cam_id', 'cam_name', 'villa', 'online', 'snap', 'bytes', 'ms', 'status', 'note'];
  const routes0 = foRoutes_, staff0 = foStaffApi_, log0 = foCamLog_, ai0 = foCamAiCheck_, hourly0 = foCamHourly_;
  const safe = (what, fn) => { try { return fn(); } catch (e) { try { foAudit_('system', 'error', 'camera intel ' + what + ': ' + String(e && e.message || e).slice(0, 300), 'error'); } catch (x) {} return null; } };
  foRoutes_ = function () { return Object.assign(routes0(), foCiRoutes_()); };
  foStaffApi_ = function (b) {
    const fn = foCiStaffRoutes_()[String((b && b.action) || '')]; if (!fn) return staff0(b);
    const sess = foStaffAuth_(b.token);
    if (!sess.ok) return { ok: false, auth: false, code: 'signed_out', error: 'Please sign in again.' };
    if (sess.staff.role !== 'manager') return { ok: false, code: 'unknown', error: 'Unknown action.' };
    const out = fn(b, sess.staff) || {}; foFlush_(); if (out.ok === undefined) out.ok = true; return out;
  };
  foCamLog_ = function (cam, kind, severity, en, hi, extra) {
    const id = (extra && extra.log_id) || foId_('CAM'), r = log0(cam, kind, severity, en, hi, Object.assign({}, extra || {}, { log_id: id }));
    FO_CI_LAST[cam.id] = id;
    if (!FO_CI_SKIP.log && kind !== 'ai') safe('log', () => foCiFromLog_(cam, kind, severity, en, hi, id));
    return r;
  };
  foCamAiCheck_ = function (cam, actor) {
    const note = ai0(cam, actor);
    if (note && note.ok !== false) {
      const logId = FO_CI_LAST[cam.id] || '';
      safe('ai', () => foCiFromAi_(cam, note, logId));
      if (foCiZones_(cam.id).length) { const z = safe('zones', () => foCiZoneCheck_(cam, actor)); if (z && z.zones) note.zones = z.zones; }
    }
    return note;
  };
  foCamHourly_ = function () { const r = hourly0(), x = safe('hourly', () => foCiHourly_()); return [r, x].filter(v => v).join('; '); };
})();
