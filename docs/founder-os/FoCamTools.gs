/**
 * AP Villas Founder OS · surveillance tools for the Chief Surveillance Officer app and Founder OS → Cameras (used by FoCameras.gs).
 * Mark an alert checked, AI look on demand, turn / zoom a camera, report what you saw, summary counts, short alert emails to the team.
 * The live Apps Script copy is this same code on one line (the editor mangles multi-line pastes).
 */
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
  if (!scope || !scope.all) return { ok: false, code: 'no_ptz', error: 'Only the owner can turn or zoom cameras, from Founder OS.' };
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

