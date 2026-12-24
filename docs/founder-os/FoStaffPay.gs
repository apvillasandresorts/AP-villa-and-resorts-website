/**
 * AP Villas Founder OS · Guest payments the caretaker records in the staff app (paste as a new file "FoStaffPay" after FoStaff).
 *
 * A guest often pays part by UPI / online and part in cash. In the staff app the caretaker records each part:
 *   - UPI / online: the amount, a photo of the payment (a screenshot picked from the phone's gallery, or a live photo of the guest's
 *     phone screen showing "payment done"), and the UTR if the guest has it. The picture is saved in the private Drive folder
 *     "AP Villas Payment Screenshots" (never a public link; the founder opens it inside Founder OS);
 *   - cash: the amount. It shows as "cash with <caretaker>" in Founder OS until the founder marks it received.
 * Each part is a normal row in the Payments ledger (method UPI / Cash, reference names the screenshot), so booking balances,
 * "Pending payments", reports and exports update at once. Every part is also one row in tab StaffCollections (who, when, screenshot,
 * flags, cash received or not). Bills made in the staff app are covered the same way.
 *
 * Flags on a screenshot (shown to the founder, never block the caretaker): no screenshot, picture from the gallery older than 12 hours,
 * the same picture used for an earlier payment.
 *
 * Staff actions (override in FoStaff routes): f.st.pay (stay or bill, one or more parts), f.st.bill.save (adds the screenshot / cash row).
 * Founder actions (FoCore routes): f.staffadmin.pay.list, f.staffadmin.pay.img, f.staffadmin.cash.received.
 */
const FO_SPAY = { FOLDER: 'AP Villas Payment Screenshots', MAX_B64: 2800000, PER_DAY: 150, PARTS: 4, OLD_MIN: 720, KEEP_DAYS: 120 };
const FO_SPAY_METHOD = { cash: 'Cash', upi: 'UPI' };

function foSpayFolder_() {
  const p = PropertiesService.getScriptProperties(), id = p.getProperty('FO_PAY_FOLDER');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const f = DriveApp.createFolder(FO_SPAY.FOLDER); p.setProperty('FO_PAY_FOLDER', f.getId()); return f;
}
function foSpayStaffRoutes_() { return { 'f.st.pay': foSpayPay_, 'f.st.bill.save': foSpayBillSave_ }; }
function foSpayAdminRoutes_() {
  return {
    'f.staffadmin.pay.list': [foSpayAdminList_, 'viewer'],
    'f.staffadmin.pay.img': [foSpayAdminImg_, 'manager'],
    'f.staffadmin.cash.received': [foSpayCashReceived_, 'founder'],
  };
}

/** The parts of one payment, checked. Accepts {parts:[…]} or the older single {method, amount, ref}. */
function foSpayParts_(b) {
  const raw = Array.isArray(b.parts) ? b.parts : [{ method: b.method, amount: b.amount, ref: b.ref }];
  if (!raw.length || raw.length > FO_SPAY.PARTS) return { error: 'Enter how much was received.', code: 'amount' };
  const parts = [];
  for (const x of raw) {
    const method = String(x && x.method || '').toLowerCase();
    if (!FO_SPAY_METHOD[method]) return { error: 'Choose cash or UPI.', code: 'method' };
    const amount = Math.round(foNum_(x.amount) * 100) / 100;
    if (!(amount > 0)) return { error: 'Enter the amount received.', code: 'amount' };
    const img = method === 'upi' ? String(x.image || '').replace(/^data:image\/jpeg;base64,/, '') : '';
    if (img && (!/^\/9j\//.test(img) || img.length > FO_SPAY.MAX_B64)) return { error: 'The screenshot could not be read. Add it again.', code: 'image' };
    parts.push({ method, amount, ref: foClean_(x.ref, 40).replace(/[^\w\s\-\/.]/g, '').trim(), img,
      source: img ? (x.source === 'camera' ? 'camera' : 'gallery') : '', age: img && x.age !== undefined && x.age !== '' && isFinite(Number(x.age)) ? Math.max(0, Math.round(Number(x.age))) : '',
      name: foClean_(x.name, 80).replace(/[<>]/g, ''), size: Math.round(foNum_(x.size)) || '' });
  }
  return { parts, total: Math.round(parts.reduce((s, p) => s + p.amount, 0) * 100) / 100 };
}

/** Saves the screenshots first (so a Drive error records nothing), with flags against earlier screenshots. */
function foSpaySaveProofs_(parts, st, label) {
  const old = foRows_('StaffCollections').filter(r => r.file_id && r.recorded_at >= foStaffAddDays_(foToday_(), -FO_SPAY.KEEP_DAYS));
  for (const p of parts) {
    p.flags = [];
    if (p.method !== 'upi') continue;
    if (!p.img) { p.flags.push('no_screenshot'); continue; }
    const bytes = Utilities.base64Decode(p.img);
    p.hash = foBytesHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes)).slice(0, 32);
    const dup = old.find(r => r.hash === p.hash || (p.name && p.size && r.orig_name === p.name && String(r.orig_size) === String(p.size)));
    if (dup) { p.flags.push('same_screenshot'); p.dup_of = dup.collection_id; }
    if (p.source === 'gallery' && p.age !== '' && p.age > FO_SPAY.OLD_MIN) p.flags.push('old_picture');
    try {
      p.file_id = foSpayFolder_().createFile(Utilities.newBlob(bytes, 'image/jpeg', foToday_() + ' ' + String(label).replace(/[^\w\s.-]/g, '').slice(0, 60) + ' UPI ' + p.amount + '.jpg')).getId();
    } catch (e) {
      foAudit_(foStaffActor_(st), 'staff_pay_proof', 'Drive save failed: ' + String(e && e.message || e).slice(0, 200), 'error');
      return { ok: false, code: 'drive', error: 'The screenshot could not be saved. Try again.' };
    }
  }
  return null;
}
function foSpayRow_(p, st, o) {
  const rec = { collection_id: o.collection_id || foId_('COL'), group_id: o.group_id, date: foToday_(), kind: o.kind, booking_id: o.booking_id || '', bill_id: o.bill_id || '', bill_no: o.bill_no || '',
    property_id: o.property_id || '', unit: o.unit || '', guest_name: o.guest_name || '', method: FO_SPAY_METHOD[p.method], amount: p.amount, ref: p.ref, payment_id: o.payment_id || '',
    file_id: p.file_id || '', source: p.source || '', age_min: p.age, hash: p.hash || '', dup_of: p.dup_of || '', flags: (p.flags || []).join(','), orig_name: p.name || '', orig_size: p.size,
    cash_status: p.method === 'cash' ? 'with_staff' : '', received_at: '', received_by: '', received_note: '', recorded_at: foNow_(), recorded_by: foStaffActor_(st), staff_name: foClean_(st.name, 60), login_id: st.login_id };
  foAppend_('StaffCollections', rec);
  return rec;
}
function foSpayLine_(rows) {
  return rows.map(r => '₹' + foNum_(r.amount).toLocaleString('en-IN') + ' ' + r.method + (r.ref ? ' (UTR ' + r.ref + ')' : '') +
    (r.file_id ? ' · screenshot ' + (r.source === 'camera' ? '(photo of guest phone)' : '(from gallery)') + ': https://drive.google.com/file/d/' + r.file_id + '/view' : r.method === 'UPI' ? ' · no screenshot' : ' · cash with ' + (r.staff_name || 'staff')) +
    (r.flags && r.flags !== 'no_screenshot' ? ' · check: ' + r.flags.replace(/_/g, ' ') : '')).join('\n');
}
function foSpayGroup_(b) { return String(b.client_id || '').replace(/[^\w-]/g, '').slice(0, 40); }

/** Money received for a stay (one or more parts) or for a bill. Never more than what is left to collect. */
function foSpayPay_(b, st) {
  const chk = foSpayParts_(b); if (chk.error) return { ok: false, code: chk.code, error: chk.error };
  const parts = chk.parts, total = chk.total, group = foSpayGroup_(b) || foId_('GRP');
  if (foCounter_('FO_SPAY_' + st.login_id + '_' + foToday_(), 86400) > FO_SPAY.PER_DAY) return { ok: false, code: 'limit', error: 'Too many payments recorded today.' };
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    const same = foRows_('StaffCollections').filter(r => r.group_id === group);
    if (same.length) return foSpayAnswer_(b, st, same, true);   // a second tap saves nothing new
    const cache = CacheService.getScriptCache(), busyKey = 'FO_SPAY_G_' + group;
    if (cache.get(busyKey)) return { ok: false, code: 'busy', error: 'This payment is already being saved. Refresh in a moment.' };
    cache.put(busyKey, '1', 120);
    if (b.kind === 'bill') {
      const x = foRows_('StaffBills').find(r => r.bill_id === b.bill_id);
      if (!x || !foStaffAllowed_(st, x.property_id) || x.void === 'yes') return { ok: false, code: 'not_found', error: 'Bill not found.' };
      if (x.status !== 'due') return { ok: false, code: 'already_paid', error: 'This bill is already paid.' };
      if (Math.abs(total - foNum_(x.total)) > 1) return { ok: false, code: 'bill_amount', error: 'A bill is collected in full: ₹' + foNum_(x.total) + '.' };
      const err = foSpaySaveProofs_(parts, st, x.bill_no + ' ' + (x.guest_name || '')); if (err) return err;
      const methods = parts.map(p => FO_SPAY_METHOD[p.method]).filter((m, i, a) => a.indexOf(m) === i);
      x.status = 'paid'; x.paid_at = foNow_(); x.paid_method = methods.join(' + '); x.paid_ref = parts.map(p => p.ref).filter(String).join(', ').slice(0, 80); x.paid_by = foStaffActor_(st);
      foUpdate_('StaffBills', x._row, x);
      const rows = parts.map(p => foSpayRow_(p, st, { group_id: group, kind: 'bill', booking_id: x.booking_id, bill_id: x.bill_id, bill_no: x.bill_no, property_id: x.property_id, unit: x.unit, guest_name: x.guest_name }));
      if (x.booking_id) foHistory_(x.booking_id, foStaffActor_(st), 'staff_bill_paid', { bill: x.bill_no, amount: total, method: x.paid_method });
      foAudit_(foStaffActor_(st), 'staff_bill_paid', x.bill_no + ' ₹' + total + ' ' + x.paid_method, 'ok');
      foStaffAlert_('Staff collected ₹' + total.toLocaleString('en-IN') + ' for bill ' + x.bill_no, (st.name || st.login_id) + ' collected ₹' + total.toLocaleString('en-IN') + ' for bill ' + x.bill_no + ' (' + (x.guest_name || 'guest') + '):\n' + foSpayLine_(rows));
      return foSpayAnswer_(b, st, rows, false);
    }
    const bk = foRows_('Bookings').find(x => x.booking_id === b.booking_id);
    if (!bk || !foStaffAllowed_(st, bk.property_id) || FO_ACTIVE.indexOf(bk.status) < 0) return { ok: false, code: 'not_found', error: 'Booking not found.' };
    const before = foStaffCollect_(bk, foRows_('Payments'));
    if (before.state === 'paid' || before.state === 'online') return { ok: false, code: 'already_paid', error: 'Nothing is left to collect for this stay.' };
    if (before.state === 'due' && total > before.amount + 1) return { ok: false, code: 'too_much', error: 'More than what is left to collect (₹' + before.amount + ').' };
    const err = foSpaySaveProofs_(parts, st, bk.guest_name || bk.booking_id); if (err) return err;
    const rows = [];
    lock.releaseLock();   // foPaymentAdd_ takes the same lock
    try {
      for (const p of parts) {
        // The ledger reference starts with the collection ID, so Founder OS can open the screenshot from the booking.
        const cid = foId_('COL'), r = foPaymentAdd_({ booking_id: bk.booking_id, amount: p.amount, type: 'payment', date: foToday_(), method: FO_SPAY_METHOD[p.method],
          reference: [cid, p.method === 'upi' ? (p.file_id ? 'screenshot' : 'no screenshot') : 'cash', 'collected by staff', p.ref ? 'UTR ' + p.ref : ''].filter(String).join(' · ') }, { email: foStaffActor_(st) });
        if (r.ok === false) { if (!rows.length) return r; break; }
        rows.push(foSpayRow_(p, st, { collection_id: cid, group_id: group, kind: 'stay', booking_id: bk.booking_id, property_id: bk.property_id, unit: bk.unit, guest_name: bk.guest_name, payment_id: r.payment.payment_id }));
      }
    } finally { lock.waitLock(25000); }
    const after = foStaffCollect_(bk, foRows_('Payments'));
    foStaffAlert_('Staff collected ₹' + total.toLocaleString('en-IN') + ' · ' + (bk.guest_name || bk.booking_id),
      (st.name || st.login_id) + ' recorded ₹' + total.toLocaleString('en-IN') + ' from ' + (bk.guest_name || 'the guest') + ' (' + bk.property_id + (bk.unit ? ' · ' + bk.unit : '') + ', ' + bk.checkin + ' to ' + bk.checkout + '):\n' + foSpayLine_(rows) + '\n' +
      (before.state === 'ask' ? 'The amount for this stay is not in Founder OS yet: set it on the booking so the balance is right.' : after.state === 'due' ? 'Still to collect: ₹' + after.amount.toLocaleString('en-IN') + '.' : 'Nothing is left to collect for this stay.') +
      '\nSee it in Founder OS → the booking → Payments, or People & HR → Staff app → Payments.');
    return foSpayAnswer_(b, st, rows, false);
  } finally { try { lock.releaseLock(); } catch (e) {} }
}
function foSpayAnswer_(b, st, rows, duplicate) {
  const out = { collections: rows.map(foSpayLite_), duplicate };
  if (b.kind === 'bill') { const x = foRows_('StaffBills').find(r => r.bill_id === b.bill_id); if (x) out.bill = foStaffBillLite_(x); return out; }
  const bk = foRows_('Bookings').find(x => x.booking_id === b.booking_id);
  if (bk) out.collect = foStaffCollect_(bk, foRows_('Payments'));
  if (rows[0] && rows[0].payment_id) out.payment_id = rows[0].payment_id;
  out.money = foSpayMoney_(st);
  return out;
}
/** What the staff app shows of one collection: their own record, no totals. */
function foSpayLite_(r) {
  return { id: r.collection_id, kind: r.kind, booking_id: r.booking_id, bill_no: r.bill_no, guest: r.guest_name, method: r.method, amount: foNum_(r.amount), ref: r.ref, proof: !!r.file_id, source: r.source,
    at: r.recorded_at, by: r.staff_name || '', cash_status: r.cash_status, received_at: r.received_at };
}
/** Money the caretaker collected: today's cash and UPI, and the cash still with them. */
function foSpayMoney_(st) {
  const mine = foRows_('StaffCollections').filter(r => r.login_id === st.login_id), td = foToday_();
  const sum = list => Math.round(list.reduce((s, r) => s + foNum_(r.amount), 0));
  const withMe = mine.filter(r => r.method === 'Cash' && r.cash_status === 'with_staff');
  return { today_cash: sum(mine.filter(r => r.date === td && r.method === 'Cash')), today_upi: sum(mine.filter(r => r.date === td && r.method === 'UPI')),
    with_me: sum(withMe), with_me_count: withMe.length, recent: mine.filter(r => r.date >= foStaffAddDays_(td, -7)).slice(-30).reverse().map(foSpayLite_) };
}
/** Staff app home: each stay's own payments recorded in the app, and the caretaker's money summary. */
function foSpayHome_(st, bookings) {
  try {
    const rows = foRows_('StaffCollections'), ids = {};
    bookings.forEach(b => { ids[b.id] = b; b.paid_list = []; });
    rows.forEach(r => { if (r.kind === 'stay' && ids[r.booking_id]) ids[r.booking_id].paid_list.push(foSpayLite_(r)); });
    return { money: foSpayMoney_(st) };
  } catch (e) { return {}; }
}

/** A bill made in the staff app: the same bill, plus the screenshot (UPI) or a cash row so the founder sees the money. */
function foSpayBillSave_(b, st) {
  const x = b.bill || {}, pay = String(x.payment || '');
  let parts = [];
  if (pay === 'cash' || pay === 'upi') {
    parts = [{ method: pay, amount: 0, ref: foClean_(x.ref, 40).replace(/[^\w\s\-\/.]/g, '').trim(), img: '', flags: [] }];
    const img = pay === 'upi' ? String(x.proof && x.proof.image || '').replace(/^data:image\/jpeg;base64,/, '') : '';
    if (img && (!/^\/9j\//.test(img) || img.length > FO_SPAY.MAX_B64)) return { ok: false, code: 'image', error: 'The screenshot could not be read. Add it again.' };
    const pr = x.proof || {};
    Object.assign(parts[0], { img, source: img ? (pr.source === 'camera' ? 'camera' : 'gallery') : '', age: img && pr.age !== undefined && pr.age !== '' && isFinite(Number(pr.age)) ? Math.max(0, Math.round(Number(pr.age))) : '',
      name: foClean_(pr.name, 80).replace(/[<>]/g, ''), size: Math.round(foNum_(pr.size)) || '' });
  }
  if (x.proof) delete x.proof;
  const out = foStaffBillSave_(b, st);
  if (!out || out.ok === false || out.duplicate || !parts.length || !out.bill) return out;
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    const bill = foRows_('StaffBills').find(r => r.bill_id === out.bill.bill_id); if (!bill) return out;
    parts[0].amount = foNum_(bill.total);
    const err = foSpaySaveProofs_(parts, st, bill.bill_no + ' ' + (bill.guest_name || ''));
    if (err) { out.proof_error = err.error; return out; }   // the bill is saved; the founder still sees the money as a bill paid by UPI
    const rows = [foSpayRow_(parts[0], st, { group_id: 'BILL-' + bill.bill_id, kind: 'bill', booking_id: bill.booking_id, bill_id: bill.bill_id, bill_no: bill.bill_no, property_id: bill.property_id, unit: bill.unit, guest_name: bill.guest_name })];
    if (parts[0].method === 'upi' || parts[0].flags.length) foStaffAlert_('Staff bill ' + bill.bill_no + ' paid by ' + rows[0].method + ' · ₹' + foNum_(bill.total).toLocaleString('en-IN'), (st.name || st.login_id) + ' made bill ' + bill.bill_no + ' for ' + (bill.guest_name || 'a guest') + ':\n' + foSpayLine_(rows));
    out.collections = rows.map(foSpayLite_); out.money = foSpayMoney_(st);
  } finally { lock.releaseLock(); }
  return out;
}

// ---------------------------------------------------------------- founder side ----------------
function foSpayAdminList_(b, user) {
  const days = Math.max(1, Math.min(365, Math.round(foNum_(b.days)) || 90)), from = foStaffAddDays_(foToday_(), -days);
  const all = foRows_('StaffCollections'), bid = String(b.booking_id || ''), list = bid ? all.filter(r => r.booking_id === bid) : all.filter(r => r.date >= from || (r.method === 'Cash' && r.cash_status === 'with_staff'));
  const bks = {}; foRows_('Bookings').forEach(x => { bks[x.booking_id] = x; });
  const pays = foRows_('Payments');
  const rows = list.slice().reverse().map(r => {
    const o = Object.assign({}, r); delete o._row; delete o.hash; delete o.orig_size; o.amount = foNum_(r.amount); o.has_screenshot = !!r.file_id; delete o.file_id;
    const bk = bks[r.booking_id]; o.balance = bk && foHasNum_(bk.gross_amount) ? Math.round(foBookingDue_(bk, pays)) : '';
    o.checkin = bk ? bk.checkin : ''; o.checkout = bk ? bk.checkout : '';
    return o;
  });
  const byStaff = {};
  all.filter(r => r.method === 'Cash' && r.cash_status === 'with_staff').forEach(r => { const k = r.login_id || r.recorded_by, s = byStaff[k] || (byStaff[k] = { login_id: r.login_id, name: r.staff_name || r.recorded_by, amount: 0, count: 0, since: r.date }); s.amount += foNum_(r.amount); s.count++; if (r.date < s.since) s.since = r.date; });
  return { today: foToday_(), rows, cash_with_staff: Object.keys(byStaff).map(k => byStaff[k]).sort((a, c) => c.amount - a.amount) };
}
/** The screenshot, read from the private Drive folder (never a public link). */
function foSpayAdminImg_(b, user) {
  const id = String(b.collection_id || ''), x = foRows_('StaffCollections').find(r => r.collection_id === id);
  if (!x || !x.file_id) return { ok: false, error: 'No screenshot for this payment.' };
  try {
    const bl = DriveApp.getFileById(x.file_id).getBlob();
    foAudit_(user.email, 'staff_pay_screenshot_view', id, 'ok');
    return { image: 'data:image/jpeg;base64,' + Utilities.base64Encode(bl.getBytes()), file_id: x.file_id };
  } catch (e) { return { ok: false, error: 'The screenshot could not be opened.' }; }
}
/** Founder got the cash from the caretaker: one or more cash rows, or everything a login still holds. */
function foSpayCashReceived_(b, user) {
  const ids = (Array.isArray(b.ids) ? b.ids : []).map(String).slice(0, 300), login = String(b.login_id || ''), undo = !!b.undo, note = foClean_(b.note, 200).replace(/[<>]/g, '');
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    const rows = foRows_('StaffCollections').filter(r => r.method === 'Cash' && (ids.indexOf(r.collection_id) >= 0 || (login && !ids.length && r.login_id === login)) && r.cash_status === (undo ? 'received' : 'with_staff'));
    if (!rows.length) return { ok: false, error: undo ? 'Nothing to undo.' : 'No cash is waiting to be received there.' };
    let amount = 0;
    rows.forEach(r => {
      amount += foNum_(r.amount);
      if (undo) Object.assign(r, { cash_status: 'with_staff', received_at: '', received_by: '', received_note: '' });
      else Object.assign(r, { cash_status: 'received', received_at: foNow_(), received_by: user.email, received_note: note });
      foUpdate_('StaffCollections', r._row, r);
    });
    foAudit_(user.email, undo ? 'staff_cash_received_undo' : 'staff_cash_received', rows.length + ' rows ₹' + amount, 'ok');
    return { updated: rows.length, amount };
  } finally { lock.releaseLock(); }
}
