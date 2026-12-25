/**
 * AP Villas Founder OS · Guest ID check by the caretaker (paste as a new Apps Script file "FoGuestIds", LAST in the file list).
 *
 *   - Guests send their photo IDs through e-check-in (checkin.html → docs/echeckin-apps-script.gs). The files sit in the private
 *     Drive folder "AP Villas E-Check-in IDs", one sub-folder per check-in, and the E-Check-in sheet row points to that sub-folder.
 *   - On each booking in the staff app the caretaker opens "Guest IDs": he sees the check-in details (main guest, adults, other
 *     guests, ID type and its last 4) and every ID file the guest sent, marks each one clear or not clear, and photographs any ID
 *     that is missing (camera or gallery). Then he records his check: "all IDs received" or "IDs still missing", with a note.
 *   - A photo he adds is saved in the SAME Drive place as the guest's own files (the check-in's sub-folder; a booking with no
 *     check-in gets its own sub-folder in the same parent folder). Files stay private: no sharing link is ever made.
 *   - Founder OS shows it all in the booking drawer → Guest IDs (files, who added or checked what and when, the check log),
 *     and the booking's history gets an entry for each upload and check. Every picture opened is written to the audit log.
 *
 * Who sees what: only a caretaker login (not the surveillance role), only for villas his login covers, and only from the day
 * before check-in until 3 days after check-out. Founder OS: everyone sees the summary; managers and the founder open the pictures.
 *
 * Tabs: GuestIds (photos the staff added, and the clear / not clear mark on each file), GuestIdChecks (each check the caretaker records).
 * Staff actions: f.st.ids.list, f.st.ids.img, f.st.ids.upload, f.st.ids.mark, f.st.ids.verify. Founder: f.ids.img.
 * Install: add this file at the end. It joins the other files itself (see the end), nothing else to edit.
 */
const FO_GID = { FOLDER: 'AP Villas E-Check-in IDs', MAX_B64: 2800000, PER_DAY: 120, VIEWS_PER_HOUR: 400, BEFORE_DAYS: 1, AFTER_DAYS: 3, WHO_MAX: 60, NOTE_MAX: 300, MAX_FILE: 8 * 1024 * 1024 };
const FO_GID_LABELS = ['id_front', 'id_back', 'other_ids', 'passport_page', 'visa_page'];   // e-check-in files that are IDs (payment screenshots / booking vouchers are not)
const FO_GID_TYPES = ['Aadhaar (masked)', 'Aadhaar', 'Passport', 'Driving licence', 'Voter ID', 'Other'];
const FO_GID_SIDES = ['front', 'back', 'one'];

// ---------------------------------------------------------------- e-check-in records ----------------
var FO_GID_MEMO = null;
/** The E-Check-in sheet rows, read once per request: ref → { ref, guest, external_id, checkin, villa, adults, children, members, id_type, id_last4, folder_id }. */
function foGidCheckins_() {
  if (FO_GID_MEMO) return FO_GID_MEMO;
  const out = [];
  try {
    const data = sheet_().getDataRange().getValues(), head = data[0] || [], col = t => head.indexOf(t);
    const c = { ref: col('Reference'), guest: col('Main guest'), ext: col('Booking ID'), ci: col('Check-in'), villa: col('Villa'), ad: col('Adults'), ch: col('Children'), mem: col('Other guests (name, age, gender, relation)'),
      type: col('ID type'), last4: col('ID last 4'), files: col('ID files (Drive)') };
    const v = (r, i) => i < 0 ? '' : r[i];
    for (let i = 1; i < data.length; i++) {
      const r = data[i], ref = String(v(r, c.ref) || '').trim(); if (!ref) continue;
      const m = String(v(r, c.files) || '').match(/folders\/([\w-]{10,})/);
      out.push({ ref, row: i + 1, guest: String(v(r, c.guest) || ''), external_id: String(v(r, c.ext) || '').replace(/^'/, '').trim(), checkin: foDate_(v(r, c.ci)), villa: String(v(r, c.villa) || ''),
        adults: String(v(r, c.ad) || ''), children: String(v(r, c.ch) || ''), members: String(v(r, c.mem) || '').slice(0, 600), id_type: String(v(r, c.type) || ''), id_last4: String(v(r, c.last4) || '').replace(/^'/, ''),
        folder_id: m ? m[1] : '', files_col: c.files });
    }
  } catch (e) { foAudit_('system', 'error', 'guest ids: e-check-in sheet: ' + String(e && e.message || e).slice(0, 200), 'error'); }
  return (FO_GID_MEMO = out);
}
/** The e-check-ins that belong to a booking: the one it was made from, any that matched it later (same booking ID), or same OTA ID + check-in day. */
function foGidRefsFor_(bk, rows, exceptions) {
  rows = rows || foGidCheckins_();
  const byRef = {}; rows.forEach(r => { byRef[r.ref] = r; });
  const refs = [];
  const add = ref => { if (ref && byRef[ref] && refs.indexOf(ref) < 0) refs.push(ref); };
  if (bk.origin === 'echeckin') add(bk.origin_ref);
  (exceptions || foRows_('Exceptions')).forEach(e => { if (e.booking_id === bk.booking_id && e.type === 'duplicate_attempt') add(String(e.origin_ref || '').split('#')[0]); });
  const ext = String(bk.external_id || '').toLowerCase();
  if (ext) rows.forEach(r => { if (r.external_id && r.external_id.toLowerCase() === ext && r.checkin === bk.checkin) add(r.ref); });
  return refs.map(ref => byRef[ref]);
}

// ---------------------------------------------------------------- files ----------------
function foGidParent_() {
  const it = DriveApp.getRootFolder().getFoldersByName(FO_GID.FOLDER);
  return it.hasNext() ? it.next() : DriveApp.getRootFolder().createFolder(FO_GID.FOLDER);
}
/** E-check-in names files "<ref>_<label>_<n>_<name>", label as assets/js/checkin.js sends it (ID-front, ID-back, Other-adult-ID, Passport, Visa, …). */
const FO_GID_LABEL_MAP = { 'ID-front': 'id_front', 'ID-back': 'id_back', 'Other-adult-ID': 'other_ids', Passport: 'passport_page', Visa: 'visa_page', id_front: 'id_front', id_back: 'id_back', other_ids: 'other_ids', passport_page: 'passport_page', visa_page: 'visa_page' };
function foGidLabelOf_(name) {
  const m = String(name).match(/^[A-Za-z0-9-]+?_(ID-front|ID-back|Other-adult-ID|Passport|Visa|id_front|id_back|other_ids|passport_page|visa_page)_\d+_/);
  return m ? FO_GID_LABEL_MAP[m[1]] : '';
}
/** Every ID file of a booking: the guest's own from e-check-in, and the photos staff added. Each item knows its Drive file (kept server-side). */
function foGidFiles_(bk, cis) {
  const marks = {}, staff = [];
  foRows_('GuestIds').forEach(r => {
    if (r.booking_id !== bk.booking_id) return;
    if (r.source === 'staff' && r.status !== 'removed') staff.push(r);
    if (r.file_id) marks[r.file_id] = r;
  });
  const items = [];
  cis.forEach(ci => {
    if (!ci.folder_id) return;
    let folder; try { folder = DriveApp.getFolderById(ci.folder_id); } catch (e) { return; }
    const it = folder.getFiles();
    let n = 0;
    while (it.hasNext() && n < 40) {
      const f = it.next(), name = f.getName(), label = foGidLabelOf_(name);
      if (FO_GID_LABELS.indexOf(label) < 0) continue;   // payment screenshots, vouchers and staff photos are not listed here
      n++;
      const mk = marks[f.getId()] || {};
      items.push({ file_id: f.getId(), source: 'echeckin', ref: ci.ref, label, who: label === 'other_ids' ? 'other adult' : label === 'id_back' ? ci.guest + ' (back)' : ci.guest, side: label === 'id_back' ? 'back' : 'front',
        id_type: label === 'passport_page' ? 'Passport' : label === 'visa_page' ? 'Visa' : ci.id_type, mime: f.getMimeType(), added_at: Utilities.formatDate(f.getDateCreated(), FO.TZ, "yyyy-MM-dd'T'HH:mm:ssXXX"), added_by: 'guest (e-check-in)',
        check: mk.check || '', check_at: mk.check_at || '', check_by: mk.check_by || '', note: mk.note || '' });
    }
  });
  staff.forEach(r => items.push({ file_id: r.file_id, source: 'staff', ref: r.eci_ref, label: 'staff', who: r.who, side: r.side, id_type: r.id_type, mime: r.mime || 'image/jpeg', added_at: r.added_at, added_by: r.added_by,
    check: r.check || '', check_at: r.check_at || '', check_by: r.check_by || '', note: r.note || '' }));
  items.sort((a, c) => a.added_at < c.added_at ? -1 : a.added_at > c.added_at ? 1 : 0);
  items.forEach((x, i) => { x.key = 'G' + (i + 1) + '-' + foBytesHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'gid:' + x.file_id)).slice(0, 10); });   // a stable key that does not reveal the Drive file id
  return items;
}
function foGidLite_(x) { const o = Object.assign({}, x); delete o.file_id; return o; }
function foGidChecksOf_(booking_id) {
  return foRows_('GuestIdChecks').filter(r => r.booking_id === booking_id).map(r => ({ result: r.result, adults: r.adults, files: foNum_(r.files), note: r.note, at: r.at, by: r.by }));
}
/** A picture for the screen: images as they are (or Drive's large preview if very big), PDFs as the PDF itself for the phone's viewer. */
function foGidPicture_(file_id) {
  const f = DriveApp.getFileById(file_id), mime = f.getMimeType(), size = f.getSize();
  if (/^image\//.test(mime) && size <= FO_GID.MAX_FILE) return { image: 'data:' + mime + ';base64,' + Utilities.base64Encode(f.getBlob().getBytes()) };
  if (mime === 'application/pdf' && size <= FO_GID.MAX_FILE) return { pdf: Utilities.base64Encode(f.getBlob().getBytes()) };
  const th = f.getThumbnail(); if (th) return { image: 'data:image/png;base64,' + Utilities.base64Encode(th.getBytes()), preview: true };
  return { ok: false, code: 'no_preview', error: 'This file cannot be shown here.' };
}

// ---------------------------------------------------------------- staff app ----------------
function foGidStaffRoutes_() { return { 'f.st.ids.list': foGidStaffList_, 'f.st.ids.img': foGidStaffImg_, 'f.st.ids.upload': foGidStaffUpload_, 'f.st.ids.mark': foGidStaffMark_, 'f.st.ids.verify': foGidStaffVerify_ }; }
function foGidWindowOk_(bk) {
  const td = foToday_();
  return foStaffAddDays_(bk.checkin, -FO_GID.BEFORE_DAYS) <= td && td <= foStaffAddDays_(bk.checkout, FO_GID.AFTER_DAYS);
}
/** The booking, if this caretaker may see its guests' IDs now. */
function foGidStaffBooking_(b, st) {
  if (st.role === 'manager') return null;   // the surveillance login never sees guest IDs
  const bk = foRows_('Bookings').find(x => x.booking_id === String(b.booking_id || ''));
  return bk && foStaffAllowed_(st, bk.property_id) && FO_ACTIVE.concat(['completed']).indexOf(bk.status) >= 0 && foGidWindowOk_(bk) ? bk : null;
}
function foGidNoAccess_() { return { ok: false, code: 'not_found', error: 'Booking not found.' }; }
/** Everything the caretaker needs to check a booking's IDs (no Drive links: pictures come one by one through f.st.ids.img). */
function foGidStaffList_(b, st) {
  const bk = foGidStaffBooking_(b, st); if (!bk) return foGidNoAccess_();
  const cis = foGidRefsFor_(bk), files = foGidFiles_(bk, cis);
  return { booking_id: bk.booking_id, adults: foNum_(bk.adults), children: foNum_(bk.children), guest: bk.guest_name || '',
    checkins: cis.map(c => ({ ref: c.ref, guest: c.guest, adults: c.adults, children: c.children, members: c.members, id_type: c.id_type, id_last4: c.id_last4 })),
    files: files.map(foGidLite_), checks: foGidChecksOf_(bk.booking_id), types: FO_GID_TYPES };
}
function foGidFind_(bk, key) {
  return foGidFiles_(bk, foGidRefsFor_(bk)).find(x => x.key === String(key || ''));
}
function foGidStaffImg_(b, st) {
  const bk = foGidStaffBooking_(b, st); if (!bk) return foGidNoAccess_();
  if (foCounter_('FO_GIDV_' + st.login_id, 3600) > FO_GID.VIEWS_PER_HOUR) return { ok: false, code: 'busy', error: 'Too many pictures opened. Try again in a while.' };
  const x = foGidFind_(bk, b.key); if (!x) return { ok: false, code: 'not_found', error: 'File not found.' };
  try {
    const pic = foGidPicture_(x.file_id);
    foAudit_(foStaffActor_(st), 'guest_id_view', bk.booking_id + ' ' + x.key, 'ok');
    return pic;
  } catch (e) { return { ok: false, code: 'drive', error: 'The file could not be opened.' }; }
}
/** The caretaker adds a missing ID: a photo from the camera or the gallery, saved next to the guest's own e-check-in files. */
function foGidStaffUpload_(b, st) {
  const bk = foGidStaffBooking_(b, st); if (!bk) return foGidNoAccess_();
  const img = String(b.image || '').replace(/^data:image\/jpeg;base64,/, '');
  if (!/^\/9j\//.test(img) || img.length > FO_GID.MAX_B64) return { ok: false, code: 'image', error: 'The photo could not be read. Take it again.' };
  const who = foClean_(b.who, FO_GID.WHO_MAX).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  if (!who) return { ok: false, code: 'who', error: 'Write whose ID this is.' };
  const side = FO_GID_SIDES.indexOf(b.side) >= 0 ? b.side : 'one', id_type = FO_GID_TYPES.indexOf(b.id_type) >= 0 ? b.id_type : 'Other';
  const client = String(b.client_id || '').replace(/[^\w-]/g, '').slice(0, 40);
  if (client) { const dup = foRows_('GuestIds').find(r => r.client_id === client && r.booking_id === bk.booking_id); if (dup) return { duplicate: true, file: { who: dup.who, side: dup.side, id_type: dup.id_type, added_at: dup.added_at } }; }
  if (foCounter_('FO_GIDU_' + st.login_id, 86400) > FO_GID.PER_DAY) return { ok: false, code: 'busy', error: 'Too many photos today. Ask the owner.' };
  const cis = foGidRefsFor_(bk), ci = cis[0] || null, actor = foStaffActor_(st);
  let folder, fileId;
  try {
    if (ci && ci.folder_id) folder = DriveApp.getFolderById(ci.folder_id);
    else {
      const parent = foGidParent_(), name = (ci ? ci.ref + ' ' + String(ci.guest).slice(0, 40) : bk.booking_id + ' ' + String(bk.guest_name || 'guest').slice(0, 40) + ' (staff)');
      const it = parent.getFoldersByName(name); folder = it.hasNext() ? it.next() : parent.createFolder(name);
      if (ci && ci.files_col >= 0) {   // the check-in had no files: point its sheet row to the new sub-folder (only when the cell is empty)
        try { const cell = sheet_().getRange(ci.row, ci.files_col + 1); if (!String(cell.getValue() || '').trim()) cell.setValue(folder.getUrl()); } catch (e) {}
      }
    }
    const n = foRows_('GuestIds').filter(r => r.booking_id === bk.booking_id && r.source === 'staff').length + 1;
    const slug = who.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'guest';
    fileId = folder.createFile(Utilities.newBlob(Utilities.base64Decode(img), 'image/jpeg', ((ci ? ci.ref : bk.booking_id) + '_staff_' + slug + '_' + side + '_' + n + '.jpg').slice(0, 120))).getId();
  } catch (e) {
    foAudit_(actor, 'guest_id_upload', 'Drive save failed: ' + String(e && e.message || e).slice(0, 200), 'error');
    return { ok: false, code: 'drive', error: 'The photo could not be saved. Try again.' };
  }
  const rec = { gid: foId_('GID'), booking_id: bk.booking_id, property_id: bk.property_id, source: 'staff', eci_ref: ci ? ci.ref : '', who, side, id_type, file_id: fileId, mime: 'image/jpeg',
    added_at: foNow_(), added_by: st.name || st.login_id, login_id: st.login_id, status: 'active', check: 'ok', check_at: foNow_(), check_by: st.name || st.login_id, note: '', client_id: client };
  foAppend_('GuestIds', rec);
  foHistory_(bk.booking_id, actor, 'guest_id_uploaded', { who, side, id_type, by: st.name || st.login_id });
  foAudit_(actor, 'guest_id_upload', bk.booking_id + ' · ' + id_type + ' · ' + side, 'ok');
  return { file: { who, side, id_type, added_at: rec.added_at } };
}
/** Clear / not clear on one file (with a note when not clear). */
function foGidStaffMark_(b, st) {
  const bk = foGidStaffBooking_(b, st); if (!bk) return foGidNoAccess_();
  const check = b.check === 'ok' ? 'ok' : b.check === 'bad' ? 'bad' : '';
  if (!check) return { ok: false, code: 'bad_request', error: 'Choose clear or not clear.' };
  const note = foClean_(b.note, FO_GID.NOTE_MAX).replace(/[<>]/g, '').trim();
  if (check === 'bad' && !note) return { ok: false, code: 'note', error: 'Write what is wrong with this ID.' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const x = foGidFind_(bk, b.key); if (!x) return { ok: false, code: 'not_found', error: 'File not found.' };
    const row = foRows_('GuestIds').find(r => r.file_id === x.file_id && r.booking_id === bk.booking_id), at = foNow_(), by = st.name || st.login_id;
    if (row) foUpdate_('GuestIds', row._row, Object.assign(row, { check, check_at: at, check_by: by, note }));
    else foAppend_('GuestIds', { gid: foId_('GID'), booking_id: bk.booking_id, property_id: bk.property_id, source: 'echeckin', eci_ref: x.ref, who: x.who, side: x.side, id_type: x.id_type, file_id: x.file_id, mime: x.mime,
      added_at: x.added_at, added_by: x.added_by, login_id: '', status: 'active', check, check_at: at, check_by: by, note, client_id: '' });
    foHistory_(bk.booking_id, foStaffActor_(st), check === 'ok' ? 'guest_id_clear' : 'guest_id_not_clear', { who: x.who, side: x.side, note });
    return { key: x.key, check, check_at: at, check_by: by, note };
  } finally { lock.releaseLock(); }
}
/** The caretaker's check of the whole booking: all IDs received, or some still missing (note says whose). */
function foGidStaffVerify_(b, st) {
  const bk = foGidStaffBooking_(b, st); if (!bk) return foGidNoAccess_();
  const result = b.result === 'complete' ? 'complete' : b.result === 'missing' ? 'missing' : '';
  if (!result) return { ok: false, code: 'bad_request', error: 'Choose all received or still missing.' };
  const note = foClean_(b.note, FO_GID.NOTE_MAX).replace(/[<>]/g, '').trim();
  if (result === 'missing' && !note) return { ok: false, code: 'note', error: 'Write whose ID is still missing.' };
  const files = foGidFiles_(bk, foGidRefsFor_(bk));
  const rec = { booking_id: bk.booking_id, property_id: bk.property_id, result, adults: String(foNum_(bk.adults)), files: files.length, bad: files.filter(f => f.check === 'bad').length, note, at: foNow_(), by: st.name || st.login_id, login_id: st.login_id };
  foAppend_('GuestIdChecks', rec);
  foHistory_(bk.booking_id, foStaffActor_(st), result === 'complete' ? 'guest_ids_complete' : 'guest_ids_missing', { files: files.length, adults: rec.adults, note });
  if (result === 'missing') foStaffAlert_('Guest IDs missing: ' + (bk.guest_name || 'guest') + ' · ' + bk.property_id + ' · ' + bk.checkin,
    (st.name || st.login_id) + ' checked the IDs of ' + (bk.guest_name || 'the guest') + ' (' + bk.property_id + ', ' + bk.checkin + ' to ' + bk.checkout + ', ' + rec.adults + ' adults) and says some are still missing:\n' + note + '\nSee the booking in Founder OS → Guest IDs.');
  return { check: { result, adults: rec.adults, files: rec.files, note, at: rec.at, by: rec.by } };
}
/** Adds a small ID summary to each stay on the caretaker's home screen (no Drive reads here: the sheet and the two tabs only). */
function foGidStaffExtend_(home, st) {
  if (!st || st.role === 'manager' || !Array.isArray(home.bookings)) return home;
  const rows = foGidCheckins_(), exc = foRows_('Exceptions'), bks = {}, ids = foRows_('GuestIds'), checks = foRows_('GuestIdChecks');
  foRows_('Bookings').forEach(x => { bks[x.booking_id] = x; });
  home.bookings.forEach(x => {
    const bk = bks[x.id]; if (!bk || !foGidWindowOk_(bk)) return;
    const mine = ids.filter(r => r.booking_id === bk.booking_id), last = checks.filter(r => r.booking_id === bk.booking_id).pop();
    x.ids = { eci: foGidRefsFor_(bk, rows, exc).length, staff: mine.filter(r => r.source === 'staff' && r.status !== 'removed').length, bad: mine.filter(r => r.check === 'bad').length,
      check: last ? { result: last.result, at: last.at, by: last.by } : null };
  });
  return home;
}

// ---------------------------------------------------------------- Founder OS ----------------
function foGidRoutes_() { return { 'f.ids.img': [foGidAdminImg_, 'manager'] }; }
/** Booking drawer → Guest IDs: the check-ins, every file with who added and checked it, and the caretaker's checks. */
function foGidForBooking_(booking_id, user) {
  const bk = foRows_('Bookings').find(x => x.booking_id === booking_id); if (!bk) return {};
  const cis = foGidRefsFor_(bk), canSee = user && (FO.ROLES[user.role] || 0) >= FO.ROLES.manager;
  let files = []; try { files = foGidFiles_(bk, cis).map(foGidLite_); } catch (e) { files = []; }
  return { guest_ids: { checkins: cis.map(c => ({ ref: c.ref, guest: c.guest, adults: c.adults, children: c.children, members: c.members, id_type: c.id_type, id_last4: c.id_last4, folder: canSee && c.folder_id ? 'https://drive.google.com/drive/folders/' + c.folder_id : '' })),
    files, checks: foGidChecksOf_(booking_id), can_view: !!canSee } };
}
function foGidAdminImg_(b, user) {
  const bk = foRows_('Bookings').find(x => x.booking_id === String(b.booking_id || '')); if (!bk) return { ok: false, error: 'Booking not found.' };
  const x = foGidFind_(bk, b.key); if (!x) return { ok: false, error: 'File not found.' };
  try { const pic = foGidPicture_(x.file_id); foAudit_(user.email, 'guest_id_view', bk.booking_id + ' ' + x.key, 'ok'); return pic; }
  catch (e) { return { ok: false, error: 'The file could not be opened.' }; }
}
/** For the bookings list: the last ID check of each stay. */
function foGidBundle_() {
  const o = {}; foRows_('GuestIdChecks').forEach(r => { o[r.booking_id] = { result: r.result, at: r.at, by: r.by }; }); return o;
}

// ---------------------------------------------------------------- install ----------------
// Joins the other files when the project loads (this file comes last): two tabs, the staff and founder routes, the ID summary on the
// staff home screen, Guest IDs in the booking detail and the last check per booking in the data bundle.
(function foGidInstall_() {
  if (FO_TABS.GuestIds) return;
  FO_TABS.GuestIds = ['gid', 'booking_id', 'property_id', 'source', 'eci_ref', 'who', 'side', 'id_type', 'file_id', 'mime', 'added_at', 'added_by', 'login_id', 'status', 'check', 'check_at', 'check_by', 'note', 'client_id'];
  FO_TABS.GuestIdChecks = ['booking_id', 'property_id', 'result', 'adults', 'files', 'bad', 'note', 'at', 'by', 'login_id'];
  const routes0 = foRoutes_, staff0 = foStaffApi_, home0 = foStaffHome_, hist0 = foBookingHistory_, build0 = foDataBuild_;
  foRoutes_ = function () { return Object.assign(routes0(), foGidRoutes_()); };
  foStaffApi_ = function (b) {
    const fn = foGidStaffRoutes_()[String((b && b.action) || '')]; if (!fn) return staff0(b);
    const sess = foStaffAuth_(b.token);
    if (!sess.ok) return { ok: false, auth: false, code: 'signed_out', error: 'Please sign in again.' };
    const out = fn(b, sess.staff) || {}; foFlush_(); if (out.ok === undefined) out.ok = true; return out;
  };
  foStaffHome_ = function (b, st) {
    const h = home0(b, st);
    try { return h && Array.isArray(h.bookings) ? foGidStaffExtend_(h, st) : h; } catch (e) { foAudit_('system', 'error', 'guest ids home: ' + String(e && e.message || e).slice(0, 200), 'error'); return h; }
  };
  foBookingHistory_ = function (b, user) {
    const h = hist0(b, user);
    try { return Object.assign(h, foGidForBooking_(b.booking_id, user)); } catch (e) { return h; }
  };
  foDataBuild_ = function () { const d = build0(); try { d.guest_id_checks = foGidBundle_(); } catch (e) {} return d; };
})();
