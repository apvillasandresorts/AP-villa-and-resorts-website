/**
 * AP Villas Founder OS · Staff KYC, caretaker agreement, monthly pay records and first sign-in codes
 * (paste as a new Apps Script file "FoKyc", LAST in the file list, after FoSupplies).
 *
 *   - KYC in the staff app (Profile → "Complete your KYC"): 1) Aadhaar card (front + back photos, or the e-Aadhaar PDF), kept as
 *     uploaded in a private Drive folder "AP Villas Staff KYC" (one sub-folder per staff member, never shared, no link made);
 *     2) one family member's name, relation and phone for emergencies; 3) a single tick box to accept the caretaker agreement, with a
 *     "पढ़ें / Read" link that opens the full text (staff/kyc-agreement.js; the server accepts only that exact text, checked by SHA-256);
 *     4) a signature drawn on the screen and his full name, last. On submit a signed copy (PDF: agreement text, his details, date, time,
 *     signature) is saved in his folder and the founder gets an email (no Aadhaar details in it). The founder marks the KYC verified or
 *     asks him to redo it with a note.
 *   - Monthly pay records: the founder records each payout in Founder OS (month, amount, date paid, UPI / bank / cash, reference,
 *     screenshot or photo of the proof). The caretaker sees every payout with its proof in his app. When the login is linked to a
 *     team member in People & HR, the same step can also add the salary payment there (which books the expense in Finance).
 *     Recording a payout pays nothing: it only records what the founder already paid.
 *   - First sign-in code: instead of typing a PIN for a staff member, the founder makes a one-time 8-digit code (valid 72 hours).
 *     The staff member opens the app, taps "First time? Make your PIN", types his mobile number, the code and a new PIN.
 *     No PIN is ever stored in this code, the repo or Founder OS (only a salted, peppered digest, as before).
 *   - New login without retyping: Script Property FO_KYC_SEED (JSON {"name","login_id","role","property_ids"}) is turned into a staff
 *     login with no PIN the next time Founder OS opens the staff screens, then the property is deleted. Personal numbers stay in
 *     Script Properties and the private sheet only, never in this public repo.
 *
 * Tabs: StaffKyc (one row per staff login), StaffPayouts (one row per payout).
 * Staff actions: f.st.setup (no session: first sign-in with the code), f.st.kyc.get, f.st.kyc.doc, f.st.kyc.family, f.st.kyc.submit,
 *   f.st.kyc.file (his own signed copy / Aadhaar / payout proof). The home screen gets `kyc`.
 * Founder actions: f.kyc.list (manager; personal details only for the founder), f.kyc.file, f.kyc.review, f.kyc.setup, f.kyc.payout.save,
 *   f.kyc.payout.void (founder). f.staffadmin.login.save also takes login.setup = true (new login with a first sign-in code, no PIN).
 * Install: add this file at the end. It joins the other files itself (see the end), nothing else to edit.
 */
const FO_KYC = {
  FOLDER: 'AP Villas Staff KYC', MAX_B64: 2800000, SIG_MAX_B64: 600000, SETUP_HOURS: 72, PAYOUT_MAX: 500000, PAYOUTS_SHOWN: 36,
  AGREEMENT: { version: 'v1-2026-12', sha256: 'cc2038e2f1fdd825527b6eb1f6f1d05195cca1188b45aa91039b032d1126f1aa' },   // staff/kyc-agreement.js StaffAgreement.text()
};
const FO_KYC_RELATIONS = ['father', 'mother', 'wife', 'husband', 'brother', 'sister', 'son', 'daughter', 'other'];
const FO_KYC_COLS = ['login_id', 'staff_name', 'status', 'doc_front', 'doc_front_type', 'doc_back', 'doc_back_type', 'doc_at', 'family_name', 'family_relation', 'family_phone', 'family_at',
  'agree_version', 'agree_sha', 'agreed_at', 'sign_file', 'sign_name', 'signed_at', 'pdf_file', 'device', 'submitted_at', 'review_note', 'reviewed_at', 'reviewed_by', 'folder_id', 'log'];
const FO_KYC_PAY_COLS = ['payout_id', 'login_id', 'staff_name', 'emp_id', 'period', 'amount', 'paid_on', 'mode', 'ref', 'note', 'proof_file', 'proof_type', 'proof_hash', 'pay_id', 'expense_id',
  'status', 'void_reason', 'created_at', 'created_by', 'updated_at', 'updated_by'];
const FO_KYC_MODES = { upi: 'UPI', bank: 'Bank', cash: 'Cash' };
// status: '' (not started) → in_progress → submitted → verified; redo = the founder asked for changes (he edits and submits again)

// ---------------------------------------------------------------- helpers ----------------
function foKycText_(v, n) { return foClean_(v, n).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim(); }
function foKycLog_(x, what, by) {
  let l = []; try { l = JSON.parse(x.log || '[]'); } catch (e) { l = []; }
  l.push({ at: foNow_(), what, by: String(by || '').slice(0, 60) }); x.log = JSON.stringify(l.slice(-30));
}
function foKycRow_(login_id) { return foRows_('StaffKyc').find(r => r.login_id === login_id) || null; }
function foKycSave_(x) { if (x._row) foUpdate_('StaffKyc', x._row, x); else foAppend_('StaffKyc', x); }
function foKycNew_(st) { return { login_id: st.login_id, staff_name: foClean_(st.name, 60), status: '', log: '[]' }; }
/** A file sent from the phone or Founder OS: JPEG, PNG or PDF as a data URL. → { bytes, type, ext } or null. */
function foKycDecode_(data, max) {
  const m = /^data:(image\/jpeg|image\/png|application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(String(data || ''));
  if (!m || m[2].length > (max || FO_KYC.MAX_B64)) return null;
  const head = { 'image/jpeg': '/9j/', 'image/png': 'iVBOR', 'application/pdf': 'JVBER' }[m[1]];
  if (m[2].indexOf(head) !== 0) return null;
  return { bytes: Utilities.base64Decode(m[2]), type: m[1], ext: { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' }[m[1]] };
}
/** The private folder for one staff member (created on first use; never shared, no link is made). */
function foKycFolder_(x) {
  if (x.folder_id) { try { return DriveApp.getFolderById(x.folder_id); } catch (e) {} }
  const p = PropertiesService.getScriptProperties(); let root = null; const rid = p.getProperty('FO_KYC_FOLDER');
  if (rid) { try { root = DriveApp.getFolderById(rid); } catch (e) { root = null; } }
  if (!root) { root = DriveApp.createFolder(FO_KYC.FOLDER); p.setProperty('FO_KYC_FOLDER', root.getId()); }
  const f = root.createFolder((String(x.staff_name || 'Staff').replace(/[^\w\s\u0900-\u097F.-]/g, '').slice(0, 40) || 'Staff') + ' · ' + String(x.login_id).slice(-4));
  x.folder_id = f.getId(); return f;
}
function foKycTrash_(id) { if (!id) return; try { const f = DriveApp.getFileById(id); if (f.setTrashed) f.setTrashed(true); } catch (e) {} }
function foKycFileData_(id) {
  const f = DriveApp.getFileById(id), type = f.getMimeType() || 'image/jpeg';
  return { data: 'data:' + type + ';base64,' + Utilities.base64Encode(f.getBlob().getBytes()), type };
}
function foKycMonth_(p) { const m = /^(\d{4})-(\d{2})$/.exec(String(p || '')); return m && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? p : ''; }

/** What the staff member sees about his own KYC and pay (never Drive file ids). */
function foKycLite_(x, full) {
  x = x || {};
  const o = { status: x.status || '', has_front: !!x.doc_front, front_type: x.doc_front_type || '', has_back: !!x.doc_back, back_type: x.doc_back_type || '',
    family: x.family_name ? { name: x.family_name, relation: x.family_relation, phone: x.family_phone } : null,
    agree_version: x.agree_version || '', agreed_at: x.agreed_at || '', sign_name: x.sign_name || '', signed_at: x.signed_at || '', has_sign: !!x.sign_file, has_pdf: !!x.pdf_file,
    submitted_at: x.submitted_at || '', review_note: x.review_note || '', reviewed_at: x.reviewed_at || '', current_version: FO_KYC.AGREEMENT.version };
  if (full === false) { delete o.family; o.has_family = !!x.family_name; }
  return o;
}
function foKycPayLite_(p) {
  return { payout_id: p.payout_id, period: p.period, amount: foNum_(p.amount), paid_on: p.paid_on, mode: p.mode, ref: p.ref, note: p.note, has_proof: !!p.proof_file, proof_type: p.proof_type || '', status: p.status || 'active', created_at: p.created_at };
}
function foKycForStaff_(st) {
  const pays = foRows_('StaffPayouts').filter(p => p.login_id === st.login_id && p.status !== 'void').sort((a, b) => String(b.paid_on).localeCompare(String(a.paid_on))).slice(0, FO_KYC.PAYOUTS_SHOWN);
  return Object.assign(foKycLite_(foKycRow_(st.login_id)), { payouts: pays.map(foKycPayLite_) });
}
function foKycEditable_(x) { return !x || ['', 'in_progress', 'redo'].indexOf(x.status || '') >= 0; }

// ---------------------------------------------------------------- staff app ----------------
function foKycStaffRoutes_() { return { 'f.st.kyc.get': foKycGet_, 'f.st.kyc.doc': foKycDoc_, 'f.st.kyc.family': foKycFamily_, 'f.st.kyc.submit': foKycSubmit_, 'f.st.kyc.file': foKycStaffFile_ }; }
function foKycGet_(b, st) { return { kyc: foKycForStaff_(st) }; }
/** Step 1: the Aadhaar card, as uploaded (front + back photos, or one e-Aadhaar PDF as the front). */
function foKycDoc_(b, st) {
  const side = b.side === 'back' ? 'back' : b.side === 'front' ? 'front' : '';
  if (!side) return { ok: false, code: 'side', error: 'Choose front or back.' };
  const f = foKycDecode_(b.file); if (!f) return { ok: false, code: 'file', error: 'Add a clear photo or the PDF of the Aadhaar card.' };
  if (foCounter_('FO_KYC_UP_' + st.login_id, 86400) > 30) return { ok: false, code: 'busy', error: 'Too many uploads today. Ask the owner.' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const x = foKycRow_(st.login_id) || foKycNew_(st);
    if (!foKycEditable_(x)) return { ok: false, code: 'locked', error: 'Your KYC is already submitted.' };
    let id;
    try { id = foKycFolder_(x).createFile(Utilities.newBlob(f.bytes, f.type, 'Aadhaar ' + side + ' ' + foToday_() + '.' + f.ext)).getId(); }
    catch (e) { foAudit_(foStaffActor_(st), 'staff_kyc_doc', 'Drive save failed: ' + String(e && e.message || e).slice(0, 200), 'error'); return { ok: false, code: 'drive', error: 'The file could not be saved. Try again.' }; }
    foKycTrash_(x['doc_' + side]);   // a new picture replaces the old one
    x['doc_' + side] = id; x['doc_' + side + '_type'] = f.type; x.doc_at = foNow_(); x.staff_name = foClean_(st.name, 60) || x.staff_name;
    if (side === 'front' && f.type === 'application/pdf' && x.doc_back) { foKycTrash_(x.doc_back); x.doc_back = ''; x.doc_back_type = ''; }   // the PDF has both sides
    if (!x.status) x.status = 'in_progress';
    foKycLog_(x, 'aadhaar_' + side, foStaffActor_(st)); foKycSave_(x);
    foAudit_(foStaffActor_(st), 'staff_kyc_doc', side + ' · ' + f.type, 'ok');
    return { kyc: foKycForStaff_(st) };
  } finally { lock.releaseLock(); }
}
/** Step 2: one family member for emergencies. */
function foKycFamily_(b, st) {
  const name = foKycText_(b.name, 60), relation = FO_KYC_RELATIONS.indexOf(b.relation) >= 0 ? b.relation : '', phone = foStaffId_(b.phone);
  if (name.length < 2) return { ok: false, code: 'fam_name', error: 'Write the family member\'s name.' };
  if (!relation) return { ok: false, code: 'fam_rel', error: 'Choose how they are related to you.' };
  if (!phone || !/^[6-9]/.test(phone)) return { ok: false, code: 'fam_phone', error: 'Write their 10-digit mobile number.' };
  if (phone === st.login_id) return { ok: false, code: 'fam_same', error: 'Write a family member\'s number, not your own.' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const x = foKycRow_(st.login_id) || foKycNew_(st);
    if (!foKycEditable_(x)) return { ok: false, code: 'locked', error: 'Your KYC is already submitted.' };
    Object.assign(x, { family_name: name, family_relation: relation, family_phone: phone, family_at: foNow_() }); if (!x.status) x.status = 'in_progress';
    foKycLog_(x, 'family', foStaffActor_(st)); foKycSave_(x);
    foAudit_(foStaffActor_(st), 'staff_kyc_family', relation, 'ok');
    return { kyc: foKycForStaff_(st) };
  } finally { lock.releaseLock(); }
}
function foKycSha_(text) { return foBytesHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text), Utilities.Charset.UTF_8)); }
function foKycEsc_(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
/** The signed copy: agreement text, the staff member's details, the time and the signature, as one PDF in his folder. */
function foKycPdf_(x, st, text, sigB64) {
  const rel = { father: 'Father / पिता', mother: 'Mother / माता', wife: 'Wife / पत्नी', husband: 'Husband / पति', brother: 'Brother / भाई', sister: 'Sister / बहन', son: 'Son / बेटा', daughter: 'Daughter / बेटी', other: 'Other / अन्य' };
  const paras = String(text).split(/\n\n/).map(p => p === '----' ? '<hr>' : '<p>' + foKycEsc_(p) + '</p>').join('');
  const html = '<html><head><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;font-size:11pt;color:#1C2421;margin:28px}h1{color:#1F4D3A;font-size:16pt;margin:0 0 4px}' +
    'table{border-collapse:collapse;margin:10px 0 16px}td{border:1px solid #ccc;padding:5px 8px;font-size:10pt;vertical-align:top}hr{border:0;border-top:1px solid #B88A2C;margin:18px 0}.s{margin-top:16px}</style></head><body>' +
    '<h1>AP Villas and Resorts · Caretaker agreement / केयरटेकर समझौता</h1><div style="color:#5B6660;font-size:9pt">Accepted electronically in the AP Villas staff app · version ' + foKycEsc_(x.agree_version) + ' · SHA-256 ' + foKycEsc_(x.agree_sha) + '</div>' +
    '<table><tr><td>Caretaker / केयरटेकर</td><td>' + foKycEsc_(x.sign_name) + ' (app name: ' + foKycEsc_(st.name) + ')</td></tr><tr><td>Mobile / मोबाइल</td><td>' + foKycEsc_(st.login_id) + '</td></tr>' +
    '<tr><td>Aadhaar copy / आधार कॉपी</td><td>Kept in the private KYC folder (' + (x.doc_front_type === 'application/pdf' ? 'e-Aadhaar PDF' : 'front and back photos') + ')</td></tr>' +
    '<tr><td>Family contact / परिवार</td><td>' + foKycEsc_(x.family_name) + ' · ' + foKycEsc_(rel[x.family_relation] || x.family_relation) + ' · ' + foKycEsc_(x.family_phone) + '</td></tr>' +
    '<tr><td>Accepted and signed / स्वीकार और हस्ताक्षर</td><td>' + foKycEsc_(x.signed_at) + ' (IST)</td></tr></table>' + paras +
    '<div class="s"><b>Signature / हस्ताक्षर:</b><br><img src="data:image/png;base64,' + sigB64 + '" style="width:260px;border-bottom:1px solid #999"><br>' + foKycEsc_(x.sign_name) + ' · ' + foKycEsc_(x.signed_at) + '</div>' +
    '<div class="s"><b>For AP Villas and Resorts:</b><br><br>______________________ (signature, name, date)</div></body></html>';
  const pdf = Utilities.newBlob(html, 'text/html', 'agreement.html').getAs('application/pdf');
  pdf.setName('Caretaker agreement signed ' + String(x.signed_at).slice(0, 10) + '.pdf');
  return foKycFolder_(x).createFile(pdf).getId();
}
/** Step 3 + 4: the tick on the agreement and the signature, last. Everything before must be there. */
function foKycSubmit_(b, st) {
  if (b.agree !== true) return { ok: false, code: 'agree', error: 'Tick the box to accept the agreement.' };
  const text = String(b.agreement_text || '');
  if (b.agreement_version !== FO_KYC.AGREEMENT.version || foKycSha_(text) !== FO_KYC.AGREEMENT.sha256) return { ok: false, code: 'agreement_old', error: 'The agreement has changed. Refresh the app and read it again.' };
  const sig = foKycDecode_(b.signature, FO_KYC.SIG_MAX_B64);
  if (!sig || sig.type !== 'image/png' || String(b.signature).length < 1500) return { ok: false, code: 'sign', error: 'Sign in the box with your finger.' };
  const name = foKycText_(b.sign_name, 60); if (name.length < 2) return { ok: false, code: 'sign_name', error: 'Write your full name.' };
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    const x = foKycRow_(st.login_id) || foKycNew_(st);
    if (!foKycEditable_(x)) return { ok: false, code: 'locked', error: 'Your KYC is already submitted.' };
    if (!x.doc_front || (x.doc_front_type !== 'application/pdf' && !x.doc_back)) return { ok: false, code: 'need_doc', error: 'Add both sides of the Aadhaar card first.' };
    if (!x.family_name) return { ok: false, code: 'need_family', error: 'Add a family member first.' };
    const now = foNow_();
    let sigId;
    try { sigId = foKycFolder_(x).createFile(Utilities.newBlob(sig.bytes, 'image/png', 'Signature ' + foToday_() + '.png')).getId(); }
    catch (e) { foAudit_(foStaffActor_(st), 'staff_kyc_submit', 'Drive save failed: ' + String(e && e.message || e).slice(0, 200), 'error'); return { ok: false, code: 'drive', error: 'Could not save. Try again.' }; }
    foKycTrash_(x.sign_file); foKycTrash_(x.pdf_file);
    Object.assign(x, { agree_version: FO_KYC.AGREEMENT.version, agree_sha: FO_KYC.AGREEMENT.sha256, agreed_at: now, sign_file: sigId, sign_name: name, signed_at: now,
      device: foClean_(b.device, 120).replace(/[<>]/g, ''), submitted_at: now, status: 'submitted', review_note: x.status === 'redo' ? x.review_note : '', staff_name: foClean_(st.name, 60) || x.staff_name, pdf_file: '' });
    try { x.pdf_file = foKycPdf_(x, st, text, String(b.signature).split(',')[1]); }
    catch (e) { foAudit_(foStaffActor_(st), 'staff_kyc_pdf', String(e && e.message || e).slice(0, 200), 'error'); }   // the signature and the record are saved either way
    foKycLog_(x, 'submitted ' + FO_KYC.AGREEMENT.version, foStaffActor_(st)); foKycSave_(x);
    foAudit_(foStaffActor_(st), 'staff_kyc_submit', FO_KYC.AGREEMENT.version + (x.pdf_file ? ' · signed copy saved' : ' · no PDF'), 'ok');
    foStaffAlert_('Staff KYC submitted: ' + (st.name || st.login_id), (st.name || st.login_id) + ' finished the KYC in the staff app: Aadhaar card, family contact, the caretaker agreement (' + FO_KYC.AGREEMENT.version + ') and a signature.\n' +
      'Check it and mark it verified in Founder OS → People & HR → Staff app → KYC & monthly pay.');
    return { kyc: foKycForStaff_(st) };
  } finally { lock.releaseLock(); }
}
/** His own files: the signed copy, his Aadhaar pictures, the proof of a payout to him. */
function foKycStaffFile_(b, st) {
  try {
    if (b.payout_id) {
      const p = foRows_('StaffPayouts').find(r => r.payout_id === String(b.payout_id) && r.login_id === st.login_id && r.status !== 'void');
      if (!p || !p.proof_file) return { ok: false, code: 'not_found', error: 'Proof not found.' };
      return foKycFileData_(p.proof_file);
    }
    const x = foKycRow_(st.login_id), key = { pdf: 'pdf_file', front: 'doc_front', back: 'doc_back' }[b.which];
    if (!x || !key || !x[key]) return { ok: false, code: 'not_found', error: 'Not found.' };
    return foKycFileData_(x[key]);
  } catch (e) { return { ok: false, code: 'drive', error: 'The file could not be opened.' }; }
}

// ---------------------------------------------------------------- first sign-in with a one-time code ----------------
function foKycSetupKey_(id) { return 'FO_STSETUP_' + id; }
/** Makes the code (8 digits, 72 hours). Shown once to the founder; only its digest is kept. */
function foKycSetupMake_(id) {
  const code = String(Math.floor(10000000 + (parseInt(foRandom_().replace(/[^0-9]/g, '').slice(0, 9) || '0', 10) % 90000000))).slice(0, 8);
  const salt = foRandom_(), until = Date.now() + FO_KYC.SETUP_HOURS * 3600000;
  PropertiesService.getScriptProperties().setProperty(foKycSetupKey_(id), JSON.stringify({ salt, hash: foPbkdf2_(code, salt, FO.PASS_ROUNDS), until }));
  return { code, until: Utilities.formatDate(new Date(until), FO.TZ, "yyyy-MM-dd'T'HH:mm:ssXXX") };
}
function foKycPinBad_(pin, id) {
  if (!/^\d{6,12}$/.test(pin)) return 'The PIN must be ' + FO_STAFF.PIN_MIN + ' to 12 digits.';
  if (/^(\d)\1+$/.test(pin) || '01234567890'.indexOf(pin) >= 0 || '09876543210'.indexOf(pin) >= 0 || pin === id.slice(-pin.length)) return 'Choose a PIN that is harder to guess.';
  return '';
}
/** The staff member types mobile + code + a new PIN; on success he is signed in. Same pauses as a wrong PIN. */
function foKycSetupUse_(b) {
  const id = foStaffId_(b.login_id), code = String(b.code || '').replace(/\D/g, '').slice(0, 12), pin = String(b.pin || '').slice(0, 64);
  const generic = { ok: false, code: 'bad_setup', error: 'Mobile number or code is not right, or the code has expired.' };
  if (foCounterValue_('FO_STF_ALL') >= FO_STAFF.FAILS_ALL_HOUR) return { ok: false, code: 'paused', error: 'Staff sign-in is paused for a while. Please ask the manager.' };
  if (id && foCounterValue_('FO_STF_' + id) >= FO_STAFF.FAILS_PER_LOGIN) return { ok: false, code: 'locked', error: 'Too many wrong tries. Wait 15 minutes or ask the manager.' };
  const bad = foKycPinBad_(pin, id || ''); if (id && bad) return { ok: false, code: /harder/.test(bad) ? 'weak_pin' : 'pin_len', error: bad };
  const p = PropertiesService.getScriptProperties(), raw = id ? p.getProperty(foKycSetupKey_(id)) : null;
  const s = id ? foRows_('StaffLogins').find(x => x.login_id === id && x.status === 'active') : null;
  let rec = null; try { rec = raw ? JSON.parse(raw) : null; } catch (e) { rec = null; }
  if (!s || !foStaffEmpOk_(s) || !rec || rec.until < Date.now() || !code) { foPbkdf2_(code || 'x', 'decoy', FO.PASS_ROUNDS); foStaffFail_(id, 'setup code: ' + (!s ? 'unknown login' : !rec ? 'no code' : 'expired'), s); return generic; }
  if (!foSafeEqual_(foPbkdf2_(code, rec.salt, FO.PASS_ROUNDS), rec.hash)) { foStaffFail_(id, 'wrong setup code', s); return generic; }
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const row = foRows_('StaffLogins').find(x => x.login_id === id);
    row.pin_salt = foRandom_(); row.pin_hash = foPbkdf2_(pin, row.pin_salt, FO.PASS_ROUNDS); row.pin_set_at = foNow_(); row.updated_at = foNow_(); row.updated_by = 'staff:' + id + ' (first sign-in code)';
    foUpdate_('StaffLogins', row._row, row);
    p.deleteProperty(foKycSetupKey_(id)); foStaffSignOut_(id); CacheService.getScriptCache().remove('FO_STF_' + id);
    foAudit_(foStaffActor_(row), 'staff_pin_set', 'first sign-in code used', 'ok');
  } finally { lock.releaseLock(); }
  return foStaffLogin_({ login_id: id, pin });
}

// ---------------------------------------------------------------- Founder OS ----------------
function foKycRoutes_() {
  return {
    'f.kyc.list': [foKycList_, 'manager'], 'f.kyc.file': [foKycAdminFile_, 'founder'], 'f.kyc.review': [foKycReview_, 'founder'], 'f.kyc.setup': [foKycSetup_, 'founder'],
    'f.kyc.payout.save': [foKycPayoutSave_, 'founder'], 'f.kyc.payout.void': [foKycPayoutVoid_, 'founder'],
  };
}
/** FO_KYC_SEED (Script Property) → a staff login with no PIN; the founder then makes a first sign-in code. Runs once. */
function foKycSeed_() {
  const p = PropertiesService.getScriptProperties(), raw = p.getProperty('FO_KYC_SEED'); if (!raw) return '';
  let s = null; try { s = JSON.parse(raw); } catch (e) { s = null; }
  const id = s && foStaffId_(s.login_id), name = s ? foKycText_(s.name, 60) : '';
  if (!id || !name) { p.deleteProperty('FO_KYC_SEED'); return ''; }
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (!foRows_('StaffLogins').some(r => r.login_id === id)) {
      const known = foRows_('Properties').map(x => x.property_id), pids = String(s.property_ids || 'all').split(',').map(x => x.trim()).filter(x => known.indexOf(x) >= 0);
      foAppend_('StaffLogins', { login_id: id, name, phone: id, emp_id: '', lang: 'hi', property_ids: pids.length ? pids.join(',') : 'all', status: 'active', pin_salt: '', pin_hash: '', pin_set_at: '', last_login: '',
        created_at: foNow_(), created_by: 'setup (FO_KYC_SEED)', updated_at: foNow_(), updated_by: 'setup (FO_KYC_SEED)', email: '', role: s.role === 'manager' ? 'manager' : 'caretaker' });
      foAudit_('system', 'staff_login_create', id + ' · from FO_KYC_SEED · no PIN yet', 'ok');
    }
    p.deleteProperty('FO_KYC_SEED');
    return id;
  } finally { lock.releaseLock(); }
}
function foKycList_(b, user) {
  try { foKycSeed_(); } catch (e) { foAudit_('system', 'error', 'kyc seed: ' + String(e && e.message || e).slice(0, 200), 'error'); }
  const founder = user.role === 'founder', kyc = foRows_('StaffKyc'), pays = foRows_('StaffPayouts'), props = PropertiesService.getScriptProperties();
  const emps = foRows_('Employees');
  const staff = foRows_('StaffLogins').map(s => {
    const x = kyc.find(k => k.login_id === s.login_id), setup = (() => { try { const r = JSON.parse(props.getProperty(foKycSetupKey_(s.login_id)) || 'null'); return r && r.until > Date.now() ? Utilities.formatDate(new Date(r.until), FO.TZ, "yyyy-MM-dd'T'HH:mm:ssXXX") : ''; } catch (e) { return ''; } })();
    const emp = s.emp_id ? emps.find(e => e.emp_id === s.emp_id) : null;
    return { login_id: founder ? s.login_id : '', name: s.name, role: s.role === 'manager' ? 'manager' : 'caretaker', status: s.status, pin_set: !!s.pin_hash, setup_until: setup, emp_id: s.emp_id || '', emp_name: emp ? emp.name : '',
      salary: emp && founder ? { amount: emp.salary_amount, cycle: emp.salary_cycle, pay_day: emp.pay_day } : null,
      kyc: Object.assign(foKycLite_(x, founder), founder && x ? { log: (() => { try { return JSON.parse(x.log || '[]'); } catch (e) { return []; } })(), device: x.device } : {}),
      payouts: pays.filter(p => p.login_id === s.login_id).sort((a, c) => String(c.paid_on).localeCompare(String(a.paid_on))).map(p => Object.assign(foKycPayLite_(p), { pay_id: p.pay_id, void_reason: p.void_reason, created_by: p.created_by })) };
  });
  return { today: foToday_(), staff, agreement: FO_KYC.AGREEMENT, relations: FO_KYC_RELATIONS };
}
function foKycAdminFile_(b, user) {
  try {
    let id = '';
    if (b.payout_id) { const p = foRows_('StaffPayouts').find(r => r.payout_id === String(b.payout_id)); id = p && p.proof_file; }
    else { const x = foKycRow_(foStaffId_(b.login_id)), key = { front: 'doc_front', back: 'doc_back', sign: 'sign_file', pdf: 'pdf_file' }[b.which]; id = x && key ? x[key] : ''; }
    if (!id) return { ok: false, error: 'Not found.' };
    foAudit_(user.email, 'staff_kyc_view', (b.payout_id || foStaffId_(b.login_id) + ' ' + b.which), 'ok');
    return foKycFileData_(id);
  } catch (e) { return { ok: false, error: 'The file could not be opened.' }; }
}
function foKycReview_(b, user) {
  const act = b.act === 'verify' ? 'verify' : b.act === 'redo' ? 'redo' : '', note = foKycText_(b.note, 300);
  if (!act) return { ok: false, error: 'Unknown step.' };
  if (act === 'redo' && !note) return { ok: false, error: 'Write what he should change (he sees it in the app).' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const x = foKycRow_(foStaffId_(b.login_id)); if (!x) return { ok: false, error: 'No KYC for this login yet.' };
    if (act === 'verify' && x.status !== 'submitted') return { ok: false, error: 'Only a submitted KYC can be marked verified.' };
    if (act === 'redo' && ['submitted', 'verified'].indexOf(x.status) < 0) return { ok: false, error: 'Nothing submitted to send back.' };
    Object.assign(x, { status: act === 'verify' ? 'verified' : 'redo', review_note: note, reviewed_at: foNow_(), reviewed_by: user.name || user.email });
    foKycLog_(x, act + (note ? ': ' + note : ''), user.email); foKycSave_(x);
    foAudit_(user.email, 'staff_kyc_' + act, x.login_id, 'ok');
    return { kyc: foKycLite_(x, true) };
  } finally { lock.releaseLock(); }
}
function foKycSetup_(b, user) {
  const id = foStaffId_(b.login_id), s = foRows_('StaffLogins').find(r => r.login_id === id);
  if (!s) return { ok: false, error: 'Login not found.' };
  if (s.status !== 'active') return { ok: false, error: 'Turn the login on first.' };
  const out = foKycSetupMake_(id);
  foAudit_(user.email, 'staff_setup_code', id + ' · valid until ' + out.until, 'ok');
  return out;
}
/** A payout the founder already made, recorded with its proof. Optionally also a salary payment in People & HR (books the expense). */
function foKycPayoutSave_(b, user) {
  const x = b.payout || {}, id = foStaffId_(x.login_id), s = foRows_('StaffLogins').find(r => r.login_id === id);
  if (!s) return { ok: false, error: 'Choose the staff member.' };
  const period = foKycMonth_(x.period); if (!period) return { ok: false, error: 'Choose the month this pay is for.' };
  const amount = Math.round(foNum_(x.amount) * 100) / 100; if (!(amount > 0) || amount > FO_KYC.PAYOUT_MAX) return { ok: false, error: 'Enter the amount paid.' };
  const paid = foDate_(x.paid_on); if (!paid || paid > foToday_()) return { ok: false, error: 'Choose the date you paid (today or earlier).' };
  const mode = FO_KYC_MODES[x.mode] ? x.mode : ''; if (!mode) return { ok: false, error: 'Choose how you paid: UPI, bank or cash.' };
  const proof = x.proof ? foKycDecode_(x.proof) : null;
  if (x.proof && !proof) return { ok: false, error: 'The proof could not be read. Add a JPEG/PNG screenshot or a PDF under 2 MB.' };
  if (!proof && mode !== 'cash') return { ok: false, error: 'Attach the payment screenshot (the caretaker sees it in his app).' };
  let hash = '';
  if (proof) {
    hash = foBytesHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, proof.bytes)).slice(0, 32);
    const dup = foRows_('StaffPayouts').find(p => p.proof_hash === hash && p.status !== 'void');
    if (dup && !x.allow_same_proof) return { ok: false, code: 'same_proof', error: 'This screenshot is already attached to the payout of ' + dup.period + ' (' + dup.staff_name + '). Attach the right one.' };
  }
  // People & HR salary record first (it takes the script lock itself and books the expense).
  let pay_id = '', expense_id = '';
  if (x.add_salary) {
    if (!s.emp_id) return { ok: false, error: 'Link this login to a team member in People & HR first, or untick "also add to salary records".' };
    const r = foHrPaySave_({ payment: { emp_id: s.emp_id, amount, paid_on: paid, period, mode: mode === 'upi' ? 'upi' : mode === 'bank' ? 'bank' : 'cash', ref: foKycText_(x.ref, 60), kind: 'salary', note: 'Recorded with proof in KYC & monthly pay' } }, user);
    if (!r || r.ok === false) return { ok: false, error: 'Not saved: ' + ((r && r.error) || 'the salary record could not be added.') };
    pay_id = r.record.pay_id; expense_id = r.record.expense_id || '';
  }
  let file = '', k = null, folder0 = '';
  if (proof) {
    try {
      k = foKycRow_(id) || foKycNew_(s); folder0 = k.folder_id || '';
      file = foKycFolder_(k).createFile(Utilities.newBlob(proof.bytes, proof.type, 'Pay ' + period + ' ' + amount + ' ' + paid + '.' + proof.ext)).getId();
    } catch (e) {
      if (pay_id) foHrPayDelete_({ pay_id }, user);
      foAudit_(user.email, 'staff_payout', 'Drive save failed: ' + String(e && e.message || e).slice(0, 200), 'error');
      return { ok: false, error: 'The proof could not be saved in Drive. Nothing was recorded. Try again.' };
    }
  }
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const rec = { payout_id: foId_('SPO'), login_id: id, staff_name: foClean_(s.name, 60), emp_id: s.emp_id || '', period, amount, paid_on: paid, mode: FO_KYC_MODES[mode], ref: foKycText_(x.ref, 60), note: foKycText_(x.note, 200),
      proof_file: file, proof_type: proof ? proof.type : '', proof_hash: hash, pay_id, expense_id, status: 'active', void_reason: '', created_at: foNow_(), created_by: user.email, updated_at: foNow_(), updated_by: user.email };
    foAppend_('StaffPayouts', rec);
    if (k && k.folder_id !== folder0) { const cur = foKycRow_(id); if (cur) { cur.folder_id = k.folder_id; foKycSave_(cur); } else foKycSave_(k); }   // remember his folder
    foAudit_(user.email, 'staff_payout', rec.payout_id + ' · ' + s.name + ' · ' + period + ' · ₹' + amount + (pay_id ? ' · salary ' + pay_id : ''), 'ok');
    return { payout: Object.assign(foKycPayLite_(rec), { pay_id }) };
  } finally { lock.releaseLock(); }
}
/** Wrong entry: the payout is kept (marked void, with the reason) and no longer shown in the app; its salary record and expense are removed. */
function foKycPayoutVoid_(b, user) {
  const reason = foKycText_(b.reason, 200); if (!reason) return { ok: false, error: 'Write why this record is wrong.' };
  const p0 = foRows_('StaffPayouts').find(r => r.payout_id === String(b.payout_id || ''));
  if (!p0) return { ok: false, error: 'Not found.' };
  if (p0.status === 'void') return { ok: false, error: 'Already removed.' };
  if (p0.pay_id) { const r = foHrPayDelete_({ pay_id: p0.pay_id }, user); if (r && r.ok === false && r.error !== 'Not found.') return r; }
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const p = foRows_('StaffPayouts').find(r => r.payout_id === p0.payout_id);
    Object.assign(p, { status: 'void', void_reason: reason, updated_at: foNow_(), updated_by: user.email });
    foUpdate_('StaffPayouts', p._row, p);
    foAudit_(user.email, 'staff_payout_void', p.payout_id + ' · ' + reason, 'ok');
    return { payout: foKycPayLite_(p) };
  } finally { lock.releaseLock(); }
}
/** f.staffadmin.login.save with login.setup = true and no PIN: the login is made without a PIN and a first sign-in code comes back. */
function foKycLoginSave_(orig, b, user) {
  const l = b.login || {}, id = foStaffId_(l.login_id);
  if (!l.setup || l.pin || !id) return orig(b, user);
  const ex = foRows_('StaffLogins').find(r => r.login_id === id);
  let temp = ''; if (!ex) { temp = String(Date.now()).slice(-6) + String(Math.floor(100000 + Math.random() * 899999)); while (foKycPinBad_(temp, id)) temp = String(Math.floor(100000000000 + Math.random() * 899999999999)); }
  const out = orig(Object.assign({}, b, { login: Object.assign({}, l, { pin: temp }) }), user);
  if (!out || out.ok === false) return out;
  if (!ex) {   // nobody knows the temporary PIN: clear it, so the only way in is the code
    const lock = LockService.getScriptLock(); lock.waitLock(20000);
    try { const row = foRows_('StaffLogins').find(r => r.login_id === id); Object.assign(row, { pin_salt: '', pin_hash: '', pin_set_at: '' }); foUpdate_('StaffLogins', row._row, row); out.login = foStaffLite_(row); }
    finally { lock.releaseLock(); }
  }
  const code = foKycSetupMake_(id);
  foAudit_(user.email, 'staff_setup_code', id + ' · valid until ' + code.until, 'ok');
  return Object.assign(out, { setup: code });
}

// ---------------------------------------------------------------- install ----------------
// Joins the other files when the project loads (this file comes last): tabs, staff + founder routes, the first sign-in action,
// `kyc` on the staff home screen, and the "first sign-in code" option of the founder's login form.
(function foKycInstall_() {
  if (FO_TABS.StaffKyc) return;
  FO_TABS.StaffKyc = FO_KYC_COLS; FO_TABS.StaffPayouts = FO_KYC_PAY_COLS;
  const routes0 = foRoutes_, staff0 = foStaffApi_, home0 = foStaffHome_;
  foRoutes_ = function () {
    const r = Object.assign(routes0(), foKycRoutes_()), save0 = r['f.staffadmin.login.save'], get0 = r['f.staffadmin.get'];
    if (save0) r['f.staffadmin.login.save'] = [(b, u) => foKycLoginSave_(save0[0], b, u), save0[1]];
    if (get0) r['f.staffadmin.get'] = [(b, u) => { try { foKycSeed_(); } catch (e) {} return get0[0](b, u); }, get0[1]];
    return r;
  };
  foStaffApi_ = function (b) {
    const a = String((b && b.action) || '');
    if (a === 'f.st.setup') { const out = foKycSetupUse_(b); foFlush_(); return out; }
    const fn = foKycStaffRoutes_()[a]; if (!fn) return staff0(b);
    const sess = foStaffAuth_(b.token);
    if (!sess.ok) return { ok: false, auth: false, code: 'signed_out', error: 'Please sign in again.' };
    const out = fn(b, sess.staff) || {}; foFlush_(); if (out.ok === undefined) out.ok = true; return out;
  };
  foStaffHome_ = function (b, st) {
    const h = home0(b, st);
    try { if (h && st) h.kyc = foKycForStaff_(st); } catch (e) { foAudit_('system', 'error', 'kyc home: ' + String(e && e.message || e).slice(0, 200), 'error'); }
    return h;
  };
})();
