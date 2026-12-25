/**
 * AP Villas Founder OS · Supplies the caretaker asks for, and bills he paid himself (paste as a new Apps Script file "FoSupplies", LAST in the file list).
 *
 *   - Supply request: in the staff app the caretaker types any item the villa needs (phenyl, glass cleaner, a mop, a broom, bulbs…),
 *     how many, which villa and how soon. The founder gets an email. In Founder OS → People & HR → Staff app → Supplies & bill claims
 *     the founder approves ("I will order it" or "buy it yourself and claim the bill") or says no, marks it ordered (where, when it comes)
 *     and delivered. The caretaker sees each step in his app and taps "received" when it reaches the villa.
 *   - Bill claim: when he pays for something for the property from his own pocket, he adds a photo of the bill (camera or gallery),
 *     the amount, what it was for, the shop and the date. The photo goes to the private Drive folder "AP Villas Staff Bill Claims"
 *     (no sharing link is ever made). The founder checks it, approves the full or a smaller amount (or says no), and later marks it
 *     reimbursed (UPI / cash / bank, reference) and can add it to Expenses in the same step. The staff app shows what is owed to him.
 *   - Nothing here pays, orders or sends money by itself: every step is a record the founder makes by hand.
 *
 * Who: caretaker logins only (not the surveillance role), for the villas their login covers. A caretaker sees the supply requests of his
 * villas and only his own bill claims. Founder OS: everyone with access sees the lists, managers and the founder open bill photos,
 * only the founder approves, rejects, orders and reimburses.
 *
 * Tab: StaffSupplies (one row per request or claim; `log` keeps each change as JSON).
 * Staff actions: f.st.sup.request, f.st.sup.cancel, f.st.sup.received, f.st.sup.claim, f.st.sup.img. The home screen gets `supplies`.
 * Founder actions: f.sup.list (viewer), f.sup.img (manager), f.sup.act (founder).
 * Install: add this file at the end. It joins the other files itself (see the end), nothing else to edit.
 */
const FO_SUP = { FOLDER: 'AP Villas Staff Bill Claims', MAX_B64: 2800000, PER_DAY: 60, ITEM_MAX: 80, NOTE_MAX: 300, MAX_AMOUNT: 50000, OLD_DAYS: 60, HOME_DAYS: 45, LIST_DAYS: 180, OLD_PIC_MIN: 30 * 1440 };
const FO_SUP_UNITS = ['pcs', 'bottle', 'litre', 'kg', 'packet', 'box', 'roll', 'set'];
const FO_SUP_URGENCY = ['normal', 'soon', 'today'];
const FO_SUP_COLS = ['req_id', 'kind', 'status', 'created_at', 'login_id', 'staff_name', 'property_id', 'item', 'qty', 'unit', 'urgency', 'note',
  'amount', 'paid_on', 'shop', 'file_id', 'hash', 'flags', 'orig_name', 'orig_size', 'source', 'age_min', 'link_req',
  'who_buys', 'order_ref', 'expected', 'approved_amount', 'founder_note', 'status_at', 'status_by', 'reimbursed_at', 'reimbursed_method', 'reimbursed_ref', 'expense_id', 'client_id', 'log'];
// request: requested → approved (founder orders) | approved_buy (staff buys, then claims) → ordered → delivered; or rejected / cancelled
// claim:   submitted → approved → reimbursed; or rejected
const FO_SUP_OPEN = ['requested', 'approved', 'approved_buy', 'ordered'];

function foSupFolder_() {
  const p = PropertiesService.getScriptProperties(), id = p.getProperty('FO_SUPPLY_FOLDER');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const f = DriveApp.createFolder(FO_SUP.FOLDER); p.setProperty('FO_SUPPLY_FOLDER', f.getId()); return f;
}
function foSupLog_(x, what, by, extra) {
  let l = []; try { l = JSON.parse(x.log || '[]'); } catch (e) { l = []; }
  l.push(Object.assign({ at: foNow_(), what, by: String(by || '').slice(0, 60) }, extra || {}));
  x.log = JSON.stringify(l.slice(-20));
}
function foSupMoney_(n) { return Math.round(foNum_(n) * 100) / 100; }
function foSupInr_(n) { return '₹' + foSupMoney_(n).toLocaleString('en-IN'); }
function foSupPlace_(id) { const p = foRows_('Properties').find(x => x.property_id === id); return p ? p.name : (id || 'All villas'); }
function foSupWhat_(x) { return x.kind === 'claim' ? (x.item || 'bill') : x.item + (x.qty ? ' × ' + x.qty + (x.unit && x.unit !== 'pcs' ? ' ' + x.unit : '') : ''); }

/** A row for the phone or the founder screen (never the Drive file id; `has_bill` instead). */
function foSupLite_(x, full) {
  const o = { req_id: x.req_id, kind: x.kind, status: x.status, created_at: x.created_at, staff_name: x.staff_name, property_id: x.property_id, place: foSupPlace_(x.property_id),
    item: x.item, qty: x.qty, unit: x.unit, urgency: x.urgency, note: x.note, amount: x.amount === '' ? '' : foSupMoney_(x.amount), paid_on: x.paid_on, shop: x.shop,
    has_bill: !!x.file_id, link_req: x.link_req, who_buys: x.who_buys, order_ref: x.order_ref, expected: x.expected, approved_amount: x.approved_amount === '' ? '' : foSupMoney_(x.approved_amount),
    founder_note: x.founder_note, status_at: x.status_at, status_by: x.status_by, reimbursed_at: x.reimbursed_at, reimbursed_method: x.reimbursed_method };
  if (full) Object.assign(o, { login_id: x.login_id, flags: x.flags, source: x.source, reimbursed_ref: x.reimbursed_ref, expense_id: x.expense_id, log: (() => { try { return JSON.parse(x.log || '[]'); } catch (e) { return []; } })() });
  return o;
}
/** Money owed to each staff login: approved claims not yet reimbursed; claims still to check. */
function foSupOwed_(rows, login_id) {
  const mine = rows.filter(r => r.kind === 'claim' && (!login_id || r.login_id === login_id));
  return { owed: foSupMoney_(mine.filter(r => r.status === 'approved').reduce((s, r) => s + foNum_(r.approved_amount), 0)),
    pending: foSupMoney_(mine.filter(r => r.status === 'submitted').reduce((s, r) => s + foNum_(r.amount), 0)),
    paid: foSupMoney_(mine.filter(r => r.status === 'reimbursed').reduce((s, r) => s + foNum_(r.approved_amount), 0)) };
}

// ---------------------------------------------------------------- staff app ----------------
function foSupStaffRoutes_() { return { 'f.st.sup.request': foSupRequest_, 'f.st.sup.cancel': foSupCancel_, 'f.st.sup.received': foSupReceived_, 'f.st.sup.claim': foSupClaim_, 'f.st.sup.img': foSupStaffImg_ }; }
function foSupNoRole_(st) { return st.role === 'manager' ? { ok: false, code: 'not_found', error: 'Not available for this login.' } : null; }
/** What the caretaker's app shows: requests for his villas, his own claims (recent, plus everything still open), his villas, what is owed to him. */
function foSupForStaff_(st) {
  const since = foStaffAddDays_(foToday_(), -FO_SUP.HOME_DAYS), rows = foRows_('StaffSupplies');
  const keep = r => FO_SUP_OPEN.indexOf(r.status) >= 0 || r.status === 'submitted' || r.status === 'approved' || String(r.created_at).slice(0, 10) >= since || String(r.status_at).slice(0, 10) >= since;
  const reqs = rows.filter(r => r.kind === 'request' && foStaffAllowed_(st, r.property_id || 'all') && keep(r));
  const claims = rows.filter(r => r.kind === 'claim' && r.login_id === st.login_id && keep(r));
  const villas = foRows_('Properties').filter(p => String(p.active) !== 'no' && foStaffAllowed_(st, p.property_id)).map(p => ({ id: p.property_id, name: p.name }));
  return Object.assign({ requests: reqs.reverse().slice(0, 60).map(r => foSupLite_(r)), claims: claims.reverse().slice(0, 60).map(r => foSupLite_(r)), villas, units: FO_SUP_UNITS }, foSupOwed_(rows, st.login_id));
}
function foSupVilla_(st, id) {
  id = String(id || '');
  if (!id) { const v = foRows_('Properties').filter(p => String(p.active) !== 'no' && foStaffAllowed_(st, p.property_id)); return v.length === 1 ? v[0].property_id : ''; }
  return foRows_('Properties').some(p => p.property_id === id) && foStaffAllowed_(st, id) ? id : null;
}
function foSupClient_(b) { return String(b.client_id || '').replace(/[^\w-]/g, '').slice(0, 40); }
function foSupText_(v, n) { return foClean_(v, n).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim(); }

/** The caretaker asks for an item. */
function foSupRequest_(b, st) {
  const no = foSupNoRole_(st); if (no) return no;
  const item = foSupText_(b.item, FO_SUP.ITEM_MAX); if (!item) return { ok: false, code: 'item', error: 'Write what is needed.' };
  const qty = Math.round(foNum_(b.qty) * 100) / 100; if (!(qty > 0) || qty > 1000) return { ok: false, code: 'qty', error: 'Write how many.' };
  const unit = FO_SUP_UNITS.indexOf(b.unit) >= 0 ? b.unit : 'pcs', urgency = FO_SUP_URGENCY.indexOf(b.urgency) >= 0 ? b.urgency : 'normal';
  const pid = foSupVilla_(st, b.property_id); if (pid === null) return { ok: false, code: 'villa', error: 'Choose the villa.' };
  const client = foSupClient_(b);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (client) { const dup = foRows_('StaffSupplies').find(r => r.client_id === client && r.login_id === st.login_id); if (dup) return { duplicate: true, req: foSupLite_(dup), supplies: foSupForStaff_(st) }; }
    if (foCounter_('FO_SUP_' + st.login_id + '_' + foToday_(), 86400) > FO_SUP.PER_DAY) return { ok: false, code: 'busy', error: 'Too many requests today. Ask the owner.' };
    const rec = foSupBlank_({ req_id: foId_('SUP'), kind: 'request', status: 'requested', login_id: st.login_id, staff_name: foClean_(st.name, 60), property_id: pid || 'all', item, qty, unit, urgency,
      note: foSupText_(b.note, FO_SUP.NOTE_MAX), client_id: client });
    foSupLog_(rec, 'requested', st.name || st.login_id);
    foAppend_('StaffSupplies', rec);
    foAudit_(foStaffActor_(st), 'staff_supply_request', rec.req_id + ' ' + foSupWhat_(rec), 'ok');
    foStaffAlert_((urgency === 'today' ? 'URGENT · ' : '') + 'Supply request: ' + foSupWhat_(rec) + ' · ' + foSupPlace_(rec.property_id),
      (st.name || st.login_id) + ' asked for ' + foSupWhat_(rec) + ' for ' + foSupPlace_(rec.property_id) + '.\nHow soon: ' + ({ normal: 'when possible', soon: 'in 2–3 days', today: 'today, urgent' })[urgency] +
      (rec.note ? '\nNote: ' + rec.note : '') + '\n\nApprove, order or say no in Founder OS → People & HR → Staff app → Supplies & bill claims. Nothing is ordered until you do it.');
    return { req: foSupLite_(rec), supplies: foSupForStaff_(st) };
  } finally { lock.releaseLock(); }
}
function foSupBlank_(o) { const r = {}; FO_SUP_COLS.forEach(c => { r[c] = ''; }); return Object.assign(r, { created_at: foNow_() }, o); }
function foSupMine_(b, st, kind) {
  const x = foRows_('StaffSupplies').find(r => r.req_id === String(b.req_id || '') && r.kind === kind);
  if (!x) return null;
  if (kind === 'claim' ? x.login_id !== st.login_id : !foStaffAllowed_(st, x.property_id || 'all')) return null;
  return x;
}
/** He takes back a request the founder has not acted on yet. */
function foSupCancel_(b, st) {
  const no = foSupNoRole_(st); if (no) return no;
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const x = foSupMine_(b, st, 'request'); if (!x) return { ok: false, code: 'not_found', error: 'Request not found.' };
    if (x.status !== 'requested') return { ok: false, code: 'state', error: 'The owner has already acted on this request.' };
    Object.assign(x, { status: 'cancelled', status_at: foNow_(), status_by: st.name || st.login_id }); foSupLog_(x, 'cancelled', st.name || st.login_id);
    foUpdate_('StaffSupplies', x._row, x);
    return { req: foSupLite_(x), supplies: foSupForStaff_(st) };
  } finally { lock.releaseLock(); }
}
/** The item reached the villa (after the founder ordered it, or approved it). */
function foSupReceived_(b, st) {
  const no = foSupNoRole_(st); if (no) return no;
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const x = foSupMine_(b, st, 'request'); if (!x) return { ok: false, code: 'not_found', error: 'Request not found.' };
    if (['approved', 'ordered', 'approved_buy'].indexOf(x.status) < 0) return { ok: false, code: 'state', error: 'This request is not ordered yet.' };
    Object.assign(x, { status: 'delivered', status_at: foNow_(), status_by: st.name || st.login_id }); foSupLog_(x, 'received', st.name || st.login_id);
    foUpdate_('StaffSupplies', x._row, x);
    foAudit_(foStaffActor_(st), 'staff_supply_received', x.req_id + ' ' + foSupWhat_(x), 'ok');
    return { req: foSupLite_(x), supplies: foSupForStaff_(st) };
  } finally { lock.releaseLock(); }
}
/** A bill he paid for the property: photo first (so a Drive error records nothing), then the row; the founder gets an email. */
function foSupClaim_(b, st) {
  const no = foSupNoRole_(st); if (no) return no;
  const amount = foSupMoney_(b.amount); if (!(amount > 0) || amount > FO_SUP.MAX_AMOUNT) return { ok: false, code: 'amount', error: 'Write the amount on the bill.' };
  const item = foSupText_(b.item, FO_SUP.ITEM_MAX); if (!item) return { ok: false, code: 'item', error: 'Write what the bill was for.' };
  const td = foToday_(), paid = foDate_(b.paid_on) || td;
  if (paid > td || paid < foStaffAddDays_(td, -FO_SUP.OLD_DAYS)) return { ok: false, code: 'date', error: 'Choose the date you paid (within the last ' + FO_SUP.OLD_DAYS + ' days).' };
  const pid = foSupVilla_(st, b.property_id); if (pid === null) return { ok: false, code: 'villa', error: 'Choose the villa.' };
  const img = String(b.image || '').replace(/^data:image\/jpeg;base64,/, '');
  if (!/^\/9j\//.test(img) || img.length > FO_SUP.MAX_B64) return { ok: false, code: 'image', error: 'Add a clear photo of the bill.' };
  const client = foSupClient_(b), all = foRows_('StaffSupplies');
  if (client) { const dup = all.find(r => r.client_id === client && r.login_id === st.login_id); if (dup) return { duplicate: true, req: foSupLite_(dup), supplies: foSupForStaff_(st) }; }
  if (foCounter_('FO_SUP_' + st.login_id + '_' + td, 86400) > FO_SUP.PER_DAY) return { ok: false, code: 'busy', error: 'Too many today. Ask the owner.' };
  let link = String(b.link_req || '');
  if (link) { const lr = all.find(r => r.req_id === link && r.kind === 'request' && foStaffAllowed_(st, r.property_id || 'all')); if (!lr) link = ''; }
  const bytes = Utilities.base64Decode(img), hash = foBytesHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes)).slice(0, 32);
  const name = foClean_(b.name, 80).replace(/[<>]/g, ''), size = Math.round(foNum_(b.size)) || '', source = b.source === 'camera' ? 'camera' : 'gallery';
  const age = b.age !== undefined && b.age !== '' && isFinite(Number(b.age)) ? Math.max(0, Math.round(Number(b.age))) : '';
  const flags = [];
  const dup = all.find(r => r.kind === 'claim' && r.status !== 'rejected' && (r.hash === hash || (name && size && r.orig_name === name && String(r.orig_size) === String(size))));
  if (dup) flags.push('same_bill:' + dup.req_id);
  if (source === 'gallery' && age !== '' && age > FO_SUP.OLD_PIC_MIN) flags.push('old_picture');
  if (all.some(r => r.kind === 'claim' && r.status !== 'rejected' && r.login_id === st.login_id && foSupMoney_(r.amount) === amount && r.paid_on === paid && r.req_id !== (dup && dup.req_id))) flags.push('same_amount_same_day');
  let fileId;
  try {
    fileId = foSupFolder_().createFile(Utilities.newBlob(bytes, 'image/jpeg', (paid + ' ' + String(st.name || st.login_id).replace(/[^\w\s.-]/g, '').slice(0, 30) + ' ' + item.replace(/[^\w\s.-]/g, '').slice(0, 40) + ' Rs ' + amount + '.jpg').replace(/\s+/g, ' '))).getId();
  } catch (e) {
    foAudit_(foStaffActor_(st), 'staff_claim', 'Drive save failed: ' + String(e && e.message || e).slice(0, 200), 'error');
    return { ok: false, code: 'drive', error: 'The photo could not be saved. Try again.' };
  }
  const rec = foSupBlank_({ req_id: foId_('CLM'), kind: 'claim', status: 'submitted', login_id: st.login_id, staff_name: foClean_(st.name, 60), property_id: pid || 'all', item, note: foSupText_(b.note, FO_SUP.NOTE_MAX),
    amount, paid_on: paid, shop: foSupText_(b.shop, 60), file_id: fileId, hash, flags: flags.join(','), orig_name: name, orig_size: size, source, age_min: age, link_req: link, client_id: client });
  foSupLog_(rec, 'submitted', st.name || st.login_id);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    foAppend_('StaffSupplies', rec);
    if (link) { const lr = foRows_('StaffSupplies').find(r => r.req_id === link); if (lr && ['approved_buy', 'approved', 'ordered'].indexOf(lr.status) >= 0) { Object.assign(lr, { status: 'delivered', status_at: foNow_(), status_by: st.name || st.login_id }); foSupLog_(lr, 'bought by staff', st.name || st.login_id, { claim: rec.req_id }); foUpdate_('StaffSupplies', lr._row, lr); } }
  } finally { lock.releaseLock(); }
  foAudit_(foStaffActor_(st), 'staff_claim', rec.req_id + ' ' + foSupInr_(amount) + ' ' + item, 'ok');
  const owed = foSupOwed_(foRows_('StaffSupplies'), st.login_id);
  foStaffAlert_('Bill claim ' + foSupInr_(amount) + ': ' + item + ' · ' + (st.name || st.login_id),
    (st.name || st.login_id) + ' paid ' + foSupInr_(amount) + ' for ' + item + (rec.shop ? ' at ' + rec.shop : '') + ' on ' + paid + ' (' + foSupPlace_(rec.property_id) + ') and asks to be paid back.' +
    (rec.note ? '\nNote: ' + rec.note : '') + '\nBill photo (private): https://drive.google.com/file/d/' + fileId + '/view' + (flags.length ? '\nCheck: ' + flags.join(', ').replace(/_/g, ' ') : '') +
    '\nClaims to check from him now: ' + foSupInr_(owed.pending) + ' · approved, not yet paid back: ' + foSupInr_(owed.owed) +
    '\n\nApprove or say no in Founder OS → People & HR → Staff app → Supplies & bill claims. Nothing is paid until you pay him and mark it there.');
  return { req: foSupLite_(rec), supplies: foSupForStaff_(st) };
}
function foSupPicture_(x) {
  const f = DriveApp.getFileById(x.file_id);
  return { image: 'data:' + (f.getMimeType() || 'image/jpeg') + ';base64,' + Utilities.base64Encode(f.getBlob().getBytes()) };
}
/** He opens his own bill photo again. */
function foSupStaffImg_(b, st) {
  const no = foSupNoRole_(st); if (no) return no;
  const x = foSupMine_(b, st, 'claim'); if (!x || !x.file_id) return { ok: false, code: 'not_found', error: 'Bill not found.' };
  try { return foSupPicture_(x); } catch (e) { return { ok: false, code: 'drive', error: 'The photo could not be opened.' }; }
}

// ---------------------------------------------------------------- Founder OS ----------------
function foSupRoutes_() { return { 'f.sup.list': [foSupList_, 'viewer'], 'f.sup.img': [foSupAdminImg_, 'manager'], 'f.sup.act': [foSupAct_, 'founder'] }; }
function foSupList_(b) {
  const days = Math.min(730, Math.max(7, Math.round(foNum_(b.days)) || FO_SUP.LIST_DAYS)), since = foStaffAddDays_(foToday_(), -days), rows = foRows_('StaffSupplies');
  const list = rows.filter(r => FO_SUP_OPEN.indexOf(r.status) >= 0 || r.status === 'submitted' || r.status === 'approved' || String(r.created_at).slice(0, 10) >= since).reverse();
  const staff = {}; rows.filter(r => r.kind === 'claim').forEach(r => { const k = r.login_id; if (!staff[k]) staff[k] = { login_id: k, name: r.staff_name || k }; });
  return { today: foToday_(), rows: list.map(r => foSupLite_(r, true)), owed: Object.keys(staff).map(k => Object.assign(staff[k], foSupOwed_(rows, k))).filter(x => x.owed || x.pending),
    totals: foSupOwed_(rows), units: FO_SUP_UNITS };
}
function foSupAdminImg_(b, user) {
  const x = foRows_('StaffSupplies').find(r => r.req_id === String(b.req_id || '') && r.kind === 'claim');
  if (!x || !x.file_id) return { ok: false, error: 'Bill not found.' };
  try { const pic = foSupPicture_(x); foAudit_(user.email, 'staff_claim_view', x.req_id, 'ok'); pic.file_id = x.file_id; return pic; }
  catch (e) { return { ok: false, error: 'The bill photo could not be opened.' }; }
}
/** Every founder step, by hand: approve / reject / order / deliver a request; approve (full or less) / reject / reimburse a claim; undo the last step. */
function foSupAct_(b, user) {
  const act = String(b.act || ''), note = foSupText_(b.note, FO_SUP.NOTE_MAX), by = user.name || user.email;
  // Paying back can also add an Expenses row. That save takes the script lock itself, so it runs first, outside ours.
  let expense_id = '';
  if (act === 'reimburse') {
    const x0 = foRows_('StaffSupplies').find(r => r.req_id === String(b.req_id || ''));
    if (!x0 || x0.kind !== 'claim') return { ok: false, error: 'Not found.' };
    if (x0.status !== 'approved') return { ok: false, error: 'Approve the claim first.' };
    if (['UPI', 'Cash', 'Bank'].indexOf(b.method) < 0) return { ok: false, error: 'Choose how you paid him back.' };
    if (b.add_expense) {
      const r = foExpenseSave_({ expense: { date: foDate_(b.paid_date) || foToday_(), property_id: x0.property_id || 'all', category: String(b.category || 'other'), amount: foSupMoney_(x0.approved_amount), vendor: x0.shop || x0.staff_name || 'staff', basis: 'actual',
        note: 'Staff bill claim ' + x0.req_id + ': ' + x0.item + ' (paid by ' + (x0.staff_name || x0.login_id) + ' on ' + x0.paid_on + ')' } }, user);
      if (!r || r.ok === false) return { ok: false, error: 'Not saved: ' + ((r && r.error) || 'the expense could not be added.') };
      expense_id = (r.record && r.record.expense_id) || '';
    }
  }
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const x = foRows_('StaffSupplies').find(r => r.req_id === String(b.req_id || '')); if (!x) return { ok: false, error: 'Not found.' };
    const st = x.status, set = (status, extra) => { Object.assign(x, extra || {}, { status, status_at: foNow_(), status_by: by }); if (note) x.founder_note = note; };
    let mail = '';
    if (x.kind === 'request') {
      if (act === 'approve' || act === 'approve_buy') {
        if (['requested', 'rejected'].indexOf(st) < 0) return { ok: false, error: 'Already ' + st + '.' };
        set(act === 'approve' ? 'approved' : 'approved_buy', { who_buys: act === 'approve' ? 'founder' : 'staff' });
      } else if (act === 'reject') {
        if (['requested', 'approved', 'approved_buy'].indexOf(st) < 0) return { ok: false, error: 'Cannot say no now (' + st + ').' };
        if (!note) return { ok: false, error: 'Write a short reason (the caretaker sees it).' };
        set('rejected');
      } else if (act === 'ordered') {
        if (['requested', 'approved', 'approved_buy'].indexOf(st) < 0) return { ok: false, error: 'Cannot mark ordered now (' + st + ').' };
        set('ordered', { who_buys: 'founder', order_ref: foSupText_(b.order_ref, 80), expected: foDate_(b.expected) || '' });
      } else if (act === 'delivered') {
        if (['approved', 'approved_buy', 'ordered'].indexOf(st) < 0) return { ok: false, error: 'Cannot mark delivered now (' + st + ').' };
        set('delivered');
      } else if (act === 'reopen') {
        if (['rejected', 'delivered', 'cancelled'].indexOf(st) < 0) return { ok: false, error: 'Nothing to undo.' };
        set('requested', { who_buys: '', order_ref: '', expected: '' });
      } else return { ok: false, error: 'Unknown step.' };
    } else {
      if (act === 'approve') {
        if (['submitted', 'rejected'].indexOf(st) < 0) return { ok: false, error: 'Already ' + st + '.' };
        const amt = b.amount === undefined || b.amount === '' ? foSupMoney_(x.amount) : foSupMoney_(b.amount);
        if (!(amt > 0) || amt > foSupMoney_(x.amount)) return { ok: false, error: 'Approve an amount above zero and not more than the bill (' + foSupInr_(x.amount) + ').' };
        if (amt < foSupMoney_(x.amount) && !note) return { ok: false, error: 'Write why you approve less than the bill (the caretaker sees it).' };
        set('approved', { approved_amount: amt });
      } else if (act === 'reject') {
        if (['submitted', 'approved'].indexOf(st) < 0) return { ok: false, error: 'Cannot say no now (' + st + ').' };
        if (!note) return { ok: false, error: 'Write a short reason (the caretaker sees it).' };
        set('rejected', { approved_amount: '' });
      } else if (act === 'reimburse') {
        if (st !== 'approved') return { ok: false, error: 'Approve the claim first.' + (expense_id ? ' (An expense ' + expense_id + ' was added: delete it in Expenses.)' : '') };
        set('reimbursed', { reimbursed_at: foNow_(), reimbursed_method: b.method, reimbursed_ref: foSupText_(b.ref, 60), expense_id });
        mail = 'reimbursed';
      } else if (act === 'reopen') {
        if (['rejected', 'approved'].indexOf(st) < 0) return { ok: false, error: st === 'reimbursed' ? 'Already paid back: fix it in Expenses if needed.' : 'Nothing to undo.' };
        set('submitted', { approved_amount: '' });
      } else return { ok: false, error: 'Unknown step.' };
    }
    foSupLog_(x, act, by, note ? { note } : null);
    foUpdate_('StaffSupplies', x._row, x);
    foAudit_(user.email, 'staff_supply_' + act, x.req_id + ' ' + foSupWhat_(x) + (x.kind === 'claim' ? ' ' + foSupInr_(x.approved_amount || x.amount) : ''), 'ok');
    return { row: foSupLite_(x, true), mail };
  } finally { lock.releaseLock(); }
}

// ---------------------------------------------------------------- install ----------------
// Joins the other files when the project loads (this file comes last): the tab, the staff and founder routes, and `supplies` on the staff home screen.
(function foSupInstall_() {
  if (FO_TABS.StaffSupplies) return;
  FO_TABS.StaffSupplies = FO_SUP_COLS;
  const routes0 = foRoutes_, staff0 = foStaffApi_, home0 = foStaffHome_;
  foRoutes_ = function () { return Object.assign(routes0(), foSupRoutes_()); };
  foStaffApi_ = function (b) {
    const fn = foSupStaffRoutes_()[String((b && b.action) || '')]; if (!fn) return staff0(b);
    const sess = foStaffAuth_(b.token);
    if (!sess.ok) return { ok: false, auth: false, code: 'signed_out', error: 'Please sign in again.' };
    const out = fn(b, sess.staff) || {}; foFlush_(); if (out.ok === undefined) out.ok = true; return out;
  };
  foStaffHome_ = function (b, st) {
    const h = home0(b, st);
    try { if (h && Array.isArray(h.bookings) && st && st.role !== 'manager') h.supplies = foSupForStaff_(st); } catch (e) { foAudit_('system', 'error', 'supplies home: ' + String(e && e.message || e).slice(0, 200), 'error'); }
    return h;
  };
})();
