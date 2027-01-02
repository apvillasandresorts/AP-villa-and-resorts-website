/**
 * AP Villas Founder OS · Fix payments on a booking (front end: founder/payedit.js, opened from the booking drawer).
 *
 * Why: a guest can type a wrong "amount paid" on the e-check-in form (₹1,23,500 for ₹12,350), and until now a payment row could only
 * be added, never corrected or taken away, so "Collected" stayed wrong and the guest's email kept the wrong figure.
 *
 * - f.payment.list   the booking's payments, booking amount, the change log, the guest's email and a signature of the current rows
 * - f.payment.fix    in one step: edit rows (amount, date, method, reference), remove rows, add missing rows, correct the booking
 *                    amount / discount; refused if the payments changed since the sheet was opened. Every change goes to the
 *                    PaymentEdits tab (who, when, before → after, why), the booking history and the audit log; a removed row is kept
 *                    whole in DeletedRecords. Optionally marks the booking's open payment issues resolved and emails the guest.
 * - f.booking.mail   preview (with unsaved changes too), send the corrected summary to the guest, or send a test to yourself
 *
 * The e-check-in sync imports a guest's payment only when it first creates the booking, so a fixed or removed row is never brought back.
 * Self-installing: the live project needs only this one new file, placed after the others. No other file changes.
 */
const FO_PE = { MAX_ROWS: 30, MAX_AMOUNT: 10000000, MONEY_EX: ['amount_discrepancy', 'payment_discrepancy', 'refund_discrepancy'], SITE: 'https://www.apvillasandresorts.in',
  OWNER: { name: 'Apoorv Singh', phone: '+91 89990 61598', wa: '918999061598' }, REPLY_TO: 'apvillasandresorts@gmail.com' };

// ---------------------------------------------------------------- small helpers ----------------
function foPeMoney_(v) { return Math.round(foNum_(v) * 100) / 100; }
function foPeSig_(pays) {   // what the sheet saw: any change in between (staff app, another device) refuses the save
  return foHmac_(pays.slice().sort((a, c) => (a.payment_id < c.payment_id ? -1 : 1)).map(p => [p.payment_id, p.type, foPeMoney_(p.amount), p.date, p.method, p.reference].join('~')).join('|')).slice(0, 24);
}
function foPeState_(bk, pays) {
  const sum = t => pays.filter(p => p.type === t).reduce((s, p) => s + foNum_(p.amount), 0), paid = sum('payment'), refunded = sum('refund');
  const has = foHasNum_(bk.gross_amount), dead = bk.status === 'cancelled' || bk.status === 'no_show';
  const due = !has ? null : dead ? foNum_(bk.retained_amount) : foNum_(bk.gross_amount) - foNum_(bk.discount);
  return { amount: has ? foNum_(bk.gross_amount) : null, discount: foNum_(bk.discount), due, paid, refunded, collected: paid - refunded, balance: due == null ? null : due - paid + refunded };
}
function foPeGuest_(bk) { return foRows_('Guests').find(g => g.guest_id && g.guest_id === bk.guest_id) || {}; }
function foPeEmailOk_(e) { return /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(String(e || '').trim()); }
function foPeClean_(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, max); }
function foPeBooking_(id) { return foRows_('Bookings').find(x => x.booking_id === id); }

/** Applies the asked changes to a copy of the rows. Returns { rows, steps } or { error }. Pure: used by the save and by the preview. */
function foPeApply_(pays, b, actor) {
  const changes = Array.isArray(b.changes) ? b.changes.slice(0, FO_PE.MAX_ROWS) : [], adds = Array.isArray(b.adds) ? b.adds.slice(0, 10) : [];
  const rows = pays.map(p => Object.assign({}, p)), steps = [];
  const check = (x, label) => {
    const amount = foPeMoney_(x.amount), date = foDate_(x.date);
    if (!foHasNum_(x.amount) || !(amount > 0)) return label + ': enter an amount above zero (or remove the row).';
    if (amount > FO_PE.MAX_AMOUNT) return label + ': that amount looks too large.';
    if (!date) return label + ': enter a date.';
    return '';
  };
  for (const c of changes) {
    const r = rows.find(x => x.payment_id === c.payment_id); if (!r) return { error: 'A payment on this booking no longer exists. Close and open the booking again.' };
    if (c.remove) { steps.push({ action: 'remove', before: Object.assign({}, r), after: null }); r._remove = true; continue; }
    const next = { amount: foPeMoney_(c.amount), date: foDate_(c.date), method: foPeClean_(c.method, 60), reference: foPeClean_(c.reference, 80) };
    const err = check(c, (r.type === 'refund' ? 'Refund' : 'Payment') + ' of ' + (r.date || 'no date')); if (err) return { error: err };
    if (next.amount === foPeMoney_(r.amount) && next.date === foDate_(r.date) && next.method === String(r.method || '') && next.reference === String(r.reference || '')) continue;
    const before = Object.assign({}, r); Object.assign(r, next); steps.push({ action: 'edit', before, after: Object.assign({}, r) });
  }
  adds.forEach((a, i) => {
    if (steps.error) return;
    const type = a.type === 'refund' ? 'refund' : 'payment', err = check(a, 'New ' + type + ' ' + (i + 1));
    if (err) { steps.error = err; return; }
    const r = { payment_id: foId_(type === 'refund' ? 'RF' : 'PAY'), booking_id: b.booking_id, date: foDate_(a.date), type, amount: foPeMoney_(a.amount), method: foPeClean_(a.method, 60),
      reference: foPeClean_(a.reference, 80), origin: 'manual', origin_ref: 'fix', created_at: foNow_(), created_by: actor, _new: true };
    rows.push(r); steps.push({ action: 'add', before: null, after: Object.assign({}, r) });
  });
  if (steps.error) return { error: steps.error };
  const live = rows.filter(r => !r._remove), paid = live.filter(r => r.type === 'payment').reduce((s, r) => s + foNum_(r.amount), 0), ref = live.filter(r => r.type === 'refund').reduce((s, r) => s + foNum_(r.amount), 0);
  if (ref > paid + 0.5) return { error: 'Refunds (₹' + ref + ') would be more than what was collected (₹' + paid + ').' };
  return { rows: live, steps };
}
/** Booking amount / discount asked in the same step (only these two money fields; everything else stays with Edit booking). */
function foPeAmounts_(bk, b) {
  const out = {};
  ['gross_amount', 'discount'].forEach(k => {
    if (b[k] === undefined || b[k] === null) return;
    const s = String(b[k]).trim(), v = s === '' ? '' : foPeMoney_(s);
    if (s !== '' && (!foHasNum_(s) || v < 0 || v > FO_PE.MAX_AMOUNT)) { out.error = (k === 'discount' ? 'Discount' : 'Booking amount') + ' must be a number of ₹0 or more.'; return; }
    const cur = String(bk[k] == null ? '' : bk[k]) === '' ? '' : foPeMoney_(bk[k]);
    if (v !== cur) out[k] = [cur, v];
  });
  if (!out.error) {
    const gross = out.gross_amount ? out.gross_amount[1] : bk.gross_amount, disc = out.discount ? out.discount[1] : bk.discount;
    if (foHasNum_(gross) && foNum_(disc) > foNum_(gross)) out.error = 'The discount cannot be more than the booking amount.';
  }
  return out;
}

// ---------------------------------------------------------------- actions ----------------
function foPeList_(b) {
  const bk = foPeBooking_(b.booking_id); if (!bk) return { ok: false, error: 'Booking not found.' };
  const pays = foRows_('Payments').filter(p => p.booking_id === bk.booking_id).map(p => { delete p._row; return p; }).sort((a, c) => (a.date + a.created_at < c.date + c.created_at ? -1 : 1));
  const g = foPeGuest_(bk);
  const edits = foRows_('PaymentEdits').filter(e => e.booking_id === bk.booking_id).slice(-60).reverse().map(e => { delete e._row; return e; });
  const issues = foRows_('Exceptions').filter(e => e.booking_id === bk.booking_id && e.status === 'open' && FO_PE.MONEY_EX.indexOf(e.type) >= 0).map(e => ({ id: e.exception_id, type: e.type, detail: e.detail }));
  return { booking: { booking_id: bk.booking_id, guest_name: bk.guest_name, gross_amount: bk.gross_amount, discount: bk.discount, status: bk.status, version: bk.version },
    payments: pays, state: foPeState_(bk, pays), sig: foPeSig_(pays), edits, issues, guest_email: foPeEmailOk_(g.email) ? String(g.email).trim() : '', mail_left: MailApp.getRemainingDailyQuota() };
}

function foPeFix_(b, user) {
  const reason = foPeClean_(b.reason, 300), notify = ['guest', 'me'].indexOf(b.notify) >= 0 ? b.notify : 'none';
  let result, bkOut, paysOut;
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const bk = foPeBooking_(b.booking_id); if (!bk) return { ok: false, error: 'Booking not found.' };
    const pays = foRows_('Payments').filter(p => p.booking_id === bk.booking_id);
    if (b.sig !== foPeSig_(pays)) return { ok: false, code: 'changed', error: 'The payments on this booking changed since you opened it (maybe the caretaker recorded one). Close it and open it again.' };
    const amounts = foPeAmounts_(bk, b); if (amounts.error) return { ok: false, error: amounts.error };
    const ap = foPeApply_(pays, b, user.email); if (ap.error) return { ok: false, error: ap.error };
    const fields = Object.keys(amounts);
    if (!ap.steps.length && !fields.length) return { ok: false, code: 'nothing', error: 'Nothing changed.' };
    const before = foPeState_(bk, pays), group = foId_('PFX'), now = foNow_();
    // booking amount / discount
    if (fields.length) {
      fields.forEach(k => { bk[k] = amounts[k][1]; });
      bk.updated_at = now; bk.updated_by = user.email; bk.version = Number(bk.version || 0) + 1;
      foUpdate_('Bookings', bk._row, bk);
    }
    const after = foPeState_(bk, ap.rows);
    // rows: edits first (row numbers still valid), then additions, then removals bottom-up (deleting shifts the rows below)
    ap.steps.filter(s => s.action === 'edit').forEach(s => { const r = Object.assign({}, s.after); foUpdate_('Payments', s.before._row, r); });
    ap.steps.filter(s => s.action === 'add').forEach(s => { const r = Object.assign({}, s.after); delete r._new; foAppend_('Payments', r); });
    const removed = ap.steps.filter(s => s.action === 'remove').sort((x, y) => y.before._row - x.before._row);
    removed.forEach(s => {
      const r = Object.assign({}, s.before); delete r._row; delete r._remove;
      foAppend_('DeletedRecords', { deleted_id: foId_('DEL'), deleted_at: now, deleted_by: user.email, kind: 'payment', record_id: r.payment_id, origin: r.origin, origin_ref: r.origin_ref, channel: bk.channel, external_id: bk.external_id,
        summary: (r.type === 'refund' ? 'Refund ' : 'Payment ') + '₹' + foPeMoney_(r.amount) + ' · ' + (r.date || '') + ' · ' + (r.method || '') + ' · ' + bk.booking_id + ' ' + (bk.guest_name || ''), reason, data_json: JSON.stringify(r).slice(0, 45000) });
    });
    removed.forEach(s => { const cur = foRows_('Payments').find(p => p.payment_id === s.before.payment_id); if (cur) foDeleteRow_('Payments', cur._row); });
    // the change log: one row per change, all sharing this fix's id
    const strip = o => { if (!o) return ''; const c = {}; ['payment_id', 'type', 'amount', 'date', 'method', 'reference', 'origin', 'created_by'].forEach(k => { c[k] = o[k] == null ? '' : o[k]; }); return JSON.stringify(c); };
    const log = ap.steps.map(s => ({ action: s.action, payment_id: (s.before || s.after).payment_id, before_json: strip(s.before), after_json: strip(s.after) }));
    fields.forEach(k => log.push({ action: 'booking_' + k, payment_id: '', before_json: JSON.stringify({ [k]: amounts[k][0] }), after_json: JSON.stringify({ [k]: amounts[k][1] }) }));
    log.forEach(l => foAppend_('PaymentEdits', Object.assign(l, { edit_id: foId_('PE'), group_id: group, ts: now, booking_id: bk.booking_id, reason, by: user.email,
      collected_before: before.collected, collected_after: after.collected, balance_before: before.balance == null ? '' : before.balance, balance_after: after.balance == null ? '' : after.balance, email: notify === 'none' ? 'not sent' : 'sending' })));
    foHistory_(bk.booking_id, user.email, 'payments_fixed', Object.assign({ collected: ['₹' + before.collected, '₹' + after.collected], balance: [before.balance == null ? '' : '₹' + before.balance, after.balance == null ? '' : '₹' + after.balance],
      changes: log.map(l => l.action.replace(/_/g, ' ')).join(', ') }, reason ? { reason } : {}, fields.length ? { booking_amount: fields.map(k => k + ' ' + amounts[k][0] + ' → ' + amounts[k][1]).join(', ') } : {}));
    foAudit_(user.email, 'payments_fixed', bk.booking_id + ' collected ₹' + before.collected + ' → ₹' + after.collected + ' (' + log.length + ' change' + (log.length > 1 ? 's' : '') + ')' + (reason ? ' · ' + reason : ''), 'ok');
    // open payment issues on this booking, when asked
    let resolved = 0;
    if (b.resolve) foRows_('Exceptions').filter(e => e.booking_id === bk.booking_id && e.status === 'open' && FO_PE.MONEY_EX.indexOf(e.type) >= 0).forEach(e => {
      Object.assign(e, { status: 'resolved', resolved_at: now, resolved_by: user.email, resolution: ('Payments fixed: collected ₹' + before.collected + ' → ₹' + after.collected + (reason ? ' · ' + reason : '')).slice(0, 500) });
      foUpdate_('Exceptions', e._row, e); resolved++;
    });
    bkOut = foPeBooking_(bk.booking_id); paysOut = foRows_('Payments').filter(p => p.booking_id === bk.booking_id);
    result = { group, changes: log.length, before, after, resolved };
  } finally { lock.releaseLock(); }
  // the email goes after the save is safe: a mail problem never undoes a fix
  let mail = { status: 'not sent' };
  if (notify !== 'none') {
    mail = foPeSend_(bkOut, paysOut, { to: notify, note: b.note, user, group: result.group });
    try { foRows_('PaymentEdits').filter(e => e.group_id === result.group).forEach(e => { e.email = mail.status + (mail.to ? ' · ' + mail.to : ''); foUpdate_('PaymentEdits', e._row, e); }); } catch (e) {}
  }
  delete bkOut._row;
  return Object.assign(result, { booking: bkOut, email: mail });
}

/** Preview / send the corrected summary. b.mode: preview | guest | me. A preview can include unsaved changes (same fields as f.payment.fix). */
function foPeMailApi_(b, user) {
  const bk = foPeBooking_(b.booking_id); if (!bk) return { ok: false, error: 'Booking not found.' };
  let pays = foRows_('Payments').filter(p => p.booking_id === bk.booking_id), view = Object.assign({}, bk);
  if (b.mode === 'preview' && (b.changes || b.adds || b.gross_amount !== undefined || b.discount !== undefined)) {
    const amounts = foPeAmounts_(bk, b); if (amounts.error) return { ok: false, error: amounts.error };
    Object.keys(amounts).forEach(k => { view[k] = amounts[k][1]; });
    const ap = foPeApply_(pays, b, user.email); if (ap.error) return { ok: false, error: ap.error };
    pays = ap.rows;
  }
  const g = foPeGuest_(bk), m = foPeBuild_(view, pays, { note: b.note });
  if (b.mode === 'preview') return { subject: m.subject, html: m.html, to: foPeEmailOk_(g.email) ? String(g.email).trim() : '', me: user.email };
  if (b.mode !== 'guest' && b.mode !== 'me') return { ok: false, error: 'Choose preview, guest or me.' };
  const r = foPeSend_(bk, pays, { to: b.mode, note: b.note, user });
  if (r.status !== 'sent') return { ok: false, error: r.error || 'The email was not sent.', email: r };
  return { email: r };
}

function foPeSend_(bk, pays, opt) {
  const g = foPeGuest_(bk), test = opt.to === 'me', to = test ? String(opt.user.email || '') : String(g.email || '').trim();
  if (!foPeEmailOk_(to)) return { status: 'no email', error: test ? 'Your account has no email address.' : 'This guest has no email address on the booking.' };
  if (MailApp.getRemainingDailyQuota() < 1) return { status: 'not sent', error: 'Google allows no more emails from this account today.' };
  const m = foPeBuild_(bk, pays, { note: opt.note });
  try {
    MailApp.sendEmail({ to, subject: (test ? '[Test] ' : '') + m.subject, htmlBody: m.html, body: m.text, name: 'AP Villas & Resorts', replyTo: FO_PE.REPLY_TO });
  } catch (e) {
    foAudit_(opt.user.email, 'booking_mail', bk.booking_id + ': ' + String(e && e.message || e).slice(0, 200), 'error');
    return { status: 'failed', error: 'Google did not send the email: ' + String(e && e.message || e).slice(0, 120) };
  }
  if (!test) foHistory_(bk.booking_id, opt.user.email, 'guest_emailed', { what: 'updated booking details', to, collected: '₹' + foPeState_(bk, pays).collected });
  foAudit_(opt.user.email, test ? 'booking_mail_test' : 'booking_mail', bk.booking_id + ' → ' + to, 'ok');
  return { status: 'sent', to, test };
}

// ---------------------------------------------------------------- the email ----------------
function foPeBuild_(bk, pays, opt) {
  const esc = v => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const inr = n => '₹' + Math.abs(Math.round(Number(n) || 0)).toLocaleString('en-IN');
  const D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = d => { const s = foDate_(d); if (!s) return ''; const t = new Date(s + 'T12:00:00Z'); return D[t.getUTCDay()] + ', ' + t.getUTCDate() + ' ' + MO[t.getUTCMonth()] + ' ' + t.getUTCFullYear(); };
  const short = d => { const s = foDate_(d); if (!s) return ''; const t = new Date(s + 'T12:00:00Z'); return t.getUTCDate() + ' ' + MO[t.getUTCMonth()] + ' ' + t.getUTCFullYear(); };
  const site = typeof SITE !== 'undefined' ? SITE : FO_PE.SITE, owner = typeof OWNER !== 'undefined' && OWNER && OWNER.phone ? OWNER : FO_PE.OWNER;
  const g = foPeGuest_(bk), prop = foRows_('Properties').find(p => p.property_id === bk.property_id) || {};
  const villa = (prop.name || bk.property_id || 'AP Villas') + (bk.unit && typeof foUnitName_ === 'function' && foUnitName_(bk.property_id, bk.unit) ? ' · ' + foUnitName_(bk.property_id, bk.unit) : '');
  const first = String(g.name || bk.guest_name || '').trim().split(/\s+/)[0] || 'ji', st = foPeState_(bk, pays), ref = bk.origin === 'echeckin' && bk.origin_ref ? bk.origin_ref : bk.booking_id;
  const guests = (foNum_(bk.adults) ? foNum_(bk.adults) + ' adult' + (foNum_(bk.adults) === 1 ? '' : 's') : '') + (foNum_(bk.children) ? ', ' + foNum_(bk.children) + ' child' + (foNum_(bk.children) === 1 ? '' : 'ren') : '');
  const balLine = st.balance == null ? '' : st.balance > 0.5 ? inr(st.balance) : st.balance < -0.5 ? inr(-st.balance) + ' paid above the booking amount (we will settle this with you)' : 'Nothing due: fully paid';
  const note = foPeClean_(opt && opt.note, 600);
  const gold = '#B88A2C', green = '#1F4D3A', muted = '#6B6458';
  const row = (k, v, strong) => v === '' || v == null ? '' : `<tr><td style="padding:6px 14px 6px 0;color:${muted};font-size:14px;white-space:nowrap;vertical-align:top">${k}</td><td style="padding:6px 0;font-size:15px;color:#1E1B16">${strong ? '<b>' + v + '</b>' : v}</td></tr>`;
  const list = pays.slice().sort((a, c) => (a.date < c.date ? -1 : 1));
  const payRows = list.map(p => `<tr><td style="padding:5px 0;font-size:14px;border-bottom:1px dotted #E6DCC6">${esc(short(p.date))}</td><td style="padding:5px 8px;font-size:14px;border-bottom:1px dotted #E6DCC6">${esc(p.type === 'refund' ? 'Refund' : 'Payment')}${p.method ? ' · ' + esc(p.method) : ''}</td><td style="padding:5px 0;font-size:14px;text-align:right;border-bottom:1px dotted #E6DCC6">${p.type === 'refund' ? '−' : ''}${inr(p.amount)}</td></tr>`).join('');
  const html = `<div style="background:#F6F1E7;padding:24px 12px;font-family:Arial,Helvetica,sans-serif">
  <div style="max-width:620px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;border:1px solid #E6DCC6">
    ${typeof foGuestHeader_ === 'function' ? foGuestHeader_({ site: site }) : `<div style="background:${green};padding:22px 26px;text-align:center">
      <img src="${site}/assets/brand/logo-full-1200.png" alt="AP Villas &amp; Resorts" width="220" style="max-width:220px;background:#fff;border-radius:10px;padding:6px 10px">
      <div style="color:#E8C77A;font:italic 15px Georgia,serif;margin-top:10px">Where devotion feels at home</div>
    </div>`}
    <div style="padding:24px 26px 30px;color:#1E1B16;line-height:1.55">
      <p style="font-size:17px;margin:0 0 6px">Namaste ${esc(first)} 🙏</p>
      <p style="margin:0 0 4px">We have updated the details of your booking. This summary replaces the payment details in our earlier email.</p>
      ${note ? `<p style="margin:12px 0 0;padding:10px 12px;background:#FBF6EA;border-left:3px solid ${gold};border-radius:6px">${esc(note)}</p>` : ''}
      <h2 style="font:600 20px Georgia,serif;color:${green};margin:26px 0 10px">Your booking</h2>
      <table style="border-collapse:collapse">${row('Reference', esc(ref))}${row('Villa', esc(villa))}${row('Check-in', esc(day(bk.checkin)))}${row('Check-out', esc(day(bk.checkout)))}${row('Nights', esc(bk.nights || ''))}${row('Guests', esc(guests))}</table>
      <h2 style="font:600 20px Georgia,serif;color:${green};margin:26px 0 10px">Payment summary</h2>
      <table style="border-collapse:collapse">${row('Booking amount', st.due == null ? 'to be confirmed' : inr(st.due) + (st.discount && st.amount != null && bk.status !== 'cancelled' && bk.status !== 'no_show' ? ' <span style="color:' + muted + ';font-size:13px">(' + inr(st.amount) + ' less discount ' + inr(st.discount) + ')</span>' : ''), true)}
        ${row('Paid so far', inr(st.collected), true)}${row('Balance due', esc(balLine), true)}</table>
      ${payRows ? `<table style="border-collapse:collapse;width:100%;margin-top:12px"><tr><td colspan="3" style="padding:0 0 4px;font:600 15px Georgia,serif;color:${gold}">Payments received</td></tr>${payRows}</table>` : `<p style="margin:10px 0 0;color:${muted};font-size:14px">No payment is recorded yet.</p>`}
      <p style="margin:20px 0 0;font-size:14px">If anything here does not match your records, reply to this email or WhatsApp ${esc(owner.name)} on <a href="https://wa.me/${esc(owner.wa)}" style="color:#177A40">${esc(owner.phone)}</a> and we will sort it out.</p>
      <p style="margin:24px 0 0">Har Har Mahadev! 🙏</p>
      <p style="margin:6px 0 0"><b>${esc(owner.name)}</b><br>AP Villas &amp; Resorts, Ujjain<br><a href="${site}" style="color:#B5532A">${esc(site.replace('https://', ''))}</a></p>
    </div>
  </div>
</div>`;
  const text = `Namaste ${first},\n\nWe have updated the details of your booking. This summary replaces the payment details in our earlier email.\n` + (note ? '\n' + note + '\n' : '') +
    `\nReference: ${ref}\nVilla: ${villa}\nStay: ${day(bk.checkin)} to ${day(bk.checkout)}\nGuests: ${guests}\n` +
    `\nBooking amount: ${st.due == null ? 'to be confirmed' : inr(st.due)}\nPaid so far: ${inr(st.collected)}\nBalance due: ${balLine}\n` +
    (list.length ? '\nPayments received:\n' + list.map(p => '- ' + short(p.date) + ' · ' + (p.type === 'refund' ? 'Refund' : 'Payment') + (p.method ? ' · ' + p.method : '') + ' · ' + (p.type === 'refund' ? '−' : '') + inr(p.amount)).join('\n') + '\n' : '') +
    `\nIf anything does not match your records, reply to this email or WhatsApp ${owner.name} on ${owner.phone}.\n\nHar Har Mahadev!\n${owner.name}\nAP Villas & Resorts, Ujjain\n${site}`;
  return { subject: `Updated booking details · ${prop.name || 'AP Villas'}, ${short(bk.checkin)} · AP Villas & Resorts`, html, text };
}

// ---------------------------------------------------------------- install ----------------
// Joins the other files when the project loads (this file comes after them): the PaymentEdits tab and three founder routes.
(function foPeInstall_() {
  if (FO_TABS.PaymentEdits) return;
  FO_TABS.PaymentEdits = ['edit_id', 'group_id', 'ts', 'booking_id', 'payment_id', 'action', 'before_json', 'after_json', 'reason', 'by',
    'collected_before', 'collected_after', 'balance_before', 'balance_after', 'email'];
  const routes0 = foRoutes_;
  foRoutes_ = function () {
    return Object.assign(routes0(), { 'f.payment.list': [foPeList_, 'manager'], 'f.payment.fix': [foPeFix_, 'manager'], 'f.booking.mail': [foPeMailApi_, 'manager'] });
  };
})();
