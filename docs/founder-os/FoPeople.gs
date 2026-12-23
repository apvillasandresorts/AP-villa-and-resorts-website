/**
 * AP Villas Founder OS · People & HR and CRM (added to the e-check-in Apps Script project; routes in FoCore.gs).
 *
 * People & HR: employees of any kind (caretakers, sweepers, remote interns, …), salary terms, salary payments (each one also books an
 * expense in Finance, category "Staff & caretakers", so the P&L stays right), reviews and feedback, and emails to staff.
 * CRM: every message to guests, leads, staff and vendors in one log (emails sent from here are sent and logged automatically; WhatsApp
 * messages are opened on the owner's phone with wa.me and logged when opened), leads with stages and follow-ups, tasks, message templates.
 * Data lives only in the private Founder OS sheet. Emails go out from the owner's Google account (MailApp, ~100 a day on a free account).
 */
const FO_HR_ROLES = ['caretaker', 'sweeper', 'intern', 'manager', 'cook', 'driver', 'security', 'other'];
const FO_CRM_CHANNELS = ['email', 'whatsapp', 'call', 'sms', 'note'];
const FO_CRM_STAGES = ['new', 'contacted', 'quoted', 'negotiating', 'won', 'lost', 'cold'];   // open: new…negotiating · converted: won · closed: lost · parked: cold

// ---------------------------------------------------------------- employees ----------------
function foHrEmpSave_(b, user) {
  const e = b.employee || {};
  const rec = { emp_id: e.emp_id || '', name: foClean_(e.name, 80).trim(), role: FO_HR_ROLES.indexOf(e.role) >= 0 ? e.role : 'other', role_title: foClean_(e.role_title, 60),
    work_mode: e.work_mode === 'remote' ? 'remote' : 'on-site', property_ids: String(e.property_ids || 'all').split(',').map(x => x.trim()).filter(Boolean).join(','),
    phone: foClean_(e.phone, 20).replace(/[^\d+ ]/g, ''), email: foClean_(e.email, 120).trim().toLowerCase(), joined: foDate_(e.joined) || '',
    salary_amount: foHasNum_(e.salary_amount) ? foNum_(e.salary_amount) : '', salary_cycle: ['monthly', 'weekly', 'daily', 'stipend', 'per-task'].indexOf(e.salary_cycle) >= 0 ? e.salary_cycle : 'monthly',
    pay_day: foHasNum_(e.pay_day) ? Math.max(1, Math.min(31, Math.round(foNum_(e.pay_day)))) : '', status: e.status === 'left' ? 'left' : 'active', notes: foClean_(e.notes, 500) };
  return foUpsert_('Employees', 'emp_id', 'EMP', rec, user, r => !r.name ? 'Type the name.' : (r.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email)) ? 'Check the email address.' :
    (r.salary_amount !== '' && !(r.salary_amount >= 0)) ? 'Check the salary.' : null);
}
/** Founder only. Payments and reviews stay (they carry the name), so salary history and the P&L are never rewritten. */
function foHrEmpDelete_(b, user) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const row = foRows_('Employees').find(r => r.emp_id === b.emp_id); if (!row) return { ok: false, error: 'Not found.' };
    foAppend_('DeletedRecords', { deleted_id: foId_('DEL'), deleted_at: foNow_(), deleted_by: user.email, kind: 'employee', record_id: row.emp_id, summary: row.name + ' · ' + row.role, reason: foClean_(b.reason, 200), data_json: JSON.stringify(Object.assign({}, row, { _row: undefined })) });
    foDeleteRow_('Employees', row._row); foAudit_(user.email, 'employee_delete', row.emp_id, 'ok'); foTouch_();
    return {};
  } finally { lock.releaseLock(); }
}

// ---------------------------------------------------------------- salary payments ----------------
/** A payment also books the expense (Staff & caretakers) for the villa(s) the person works at, so Finance never needs a second entry. */
function foHrPaySave_(b, user) {
  const x = b.payment || {}, emp = foRows_('Employees').find(r => r.emp_id === x.emp_id);
  if (!emp) return { ok: false, error: 'Choose the person.' };
  const amount = foNum_(x.amount), paidOn = foDate_(x.paid_on), period = /^\d{4}-\d{2}$/.test(String(x.period || '')) ? String(x.period) : (paidOn || '').slice(0, 7);
  if (!(amount > 0)) return { ok: false, error: 'Enter the amount paid.' };
  if (!paidOn) return { ok: false, error: 'Choose the date paid.' };
  const props = String(emp.property_ids || 'all').split(',').filter(Boolean), prop = props.length === 1 ? props[0] : 'all';
  const exp = foExpenseSave_({ expense: { date: paidOn, property_id: prop, category: 'staff', amount, vendor: emp.name, basis: 'actual', note: 'Salary ' + period + ' · ' + emp.role + (x.note ? ' · ' + x.note : '') } }, user);
  if (exp.ok === false) return exp;
  const rec = { pay_id: '', emp_id: emp.emp_id, emp_name: emp.name, period, amount, paid_on: paidOn, mode: ['cash', 'upi', 'bank', 'other'].indexOf(x.mode) >= 0 ? x.mode : 'cash',
    ref: foClean_(x.ref, 60), kind: ['salary', 'advance', 'bonus', 'deduction', 'stipend'].indexOf(x.kind) >= 0 ? x.kind : 'salary', note: foClean_(x.note, 300), expense_id: exp.record.expense_id };
  return foUpsert_('SalaryPayments', 'pay_id', 'PAY', rec, user, null);
}
function foHrPayDelete_(b, user) {
  const row = foRows_('SalaryPayments').find(r => r.pay_id === b.pay_id); if (!row) return { ok: false, error: 'Not found.' };
  if (row.expense_id) foDelete_('Expenses', 'expense_id', row.expense_id, user);
  return foDelete_('SalaryPayments', 'pay_id', row.pay_id, user);
}

// ---------------------------------------------------------------- reviews & feedback ----------------
function foHrReviewSave_(b, user) {
  const x = b.review || {};
  if (!foRows_('Employees').some(r => r.emp_id === x.emp_id)) return { ok: false, error: 'Choose the person.' };
  const rec = { review_id: x.review_id || '', emp_id: x.emp_id, date: foDate_(x.date) || foToday_(), kind: ['review', 'feedback', 'appreciation', 'warning', 'training'].indexOf(x.kind) >= 0 ? x.kind : 'feedback',
    rating: foHasNum_(x.rating) ? Math.max(1, Math.min(5, Math.round(foNum_(x.rating)))) : '', note: foClean_(x.note, 1000) };
  return foUpsert_('EmployeeReviews', 'review_id', 'REV', rec, user, r => !r.note && !r.rating ? 'Write the feedback or give a rating.' : null);
}

// ---------------------------------------------------------------- CRM: messages ----------------
/** Log any message (WhatsApp opened from the portal, a call, a note, or an email sent elsewhere). */
function foCrmLog_(b, user) {
  const x = b.message || {};
  const rec = { msg_id: '', at: foNow_(), channel: FO_CRM_CHANNELS.indexOf(x.channel) >= 0 ? x.channel : 'note', direction: x.direction === 'in' ? 'in' : 'out',
    contact_type: ['guest', 'lead', 'employee', 'vendor', 'ota', 'other'].indexOf(x.contact_type) >= 0 ? x.contact_type : 'other', contact_id: foClean_(x.contact_id, 40),
    name: foClean_(x.name, 80), to: foClean_(x.to, 120), subject: foClean_(x.subject, 160), body: foClean_(x.body, 1500), status: ['sent', 'opened', 'logged', 'failed'].indexOf(x.status) >= 0 ? x.status : 'logged',
    template: foClean_(x.template, 60), related: foClean_(x.related, 60), by: user.email };
  return foUpsert_('CrmMessages', 'msg_id', 'MSG', rec, user, null);
}
/** For other parts of the system (e-check-in welcome email, alerts) to record what they sent. Never throws. */
function foCrmLogMail_(m) {
  try { foAppend_('CrmMessages', Object.assign({ msg_id: foId_('MSG'), at: foNow_(), channel: 'email', direction: 'out', status: 'sent', by: 'system' }, m, { body: String(m.body || '').slice(0, 1500) })); } catch (e) {}
}
/**
 * Send one email to up to 30 people (guests, leads, staff). {name} in subject/body becomes each person's first name.
 * Each recipient gets their own email (no shared To/CC) and its own log row.
 */
function foCrmEmail_(b, user) {
  const list = (Array.isArray(b.to) ? b.to : []).slice(0, 30).map(t => ({ email: String(t.email || '').trim().toLowerCase(), name: foClean_(t.name, 80), contact_type: t.contact_type || 'other', contact_id: foClean_(t.contact_id, 40) }))
    .filter(t => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t.email));
  const subject = foClean_(b.subject, 160).trim(), body = foClean_(b.body, 5000).trim();
  if (!list.length) return { ok: false, error: 'Nobody with an email address was chosen.' };
  if (!subject || !body) return { ok: false, error: 'Write a subject and a message.' };
  if (MailApp.getRemainingDailyQuota() < list.length) return { ok: false, error: 'Google allows only ' + MailApp.getRemainingDailyQuota() + ' more emails today from this account.' };
  if (foCounter_('FO_CRM_MAILS', 3600) > 60) return { ok: false, error: 'Too many emails this hour. Please wait a little.' };
  let sent = 0;
  list.forEach(t => {
    const first = (t.name || '').split(/\s+/)[0] || 'there', s = subject.replace(/\{name\}/g, first), m = body.replace(/\{name\}/g, first);
    let status = 'sent';
    try { MailApp.sendEmail({ to: t.email, subject: s, body: m + '\n\n— Apoorv, AP Villas & Resorts, Ujjain · WhatsApp +91 89990 61598 · www.apvillasandresorts.in', name: 'AP Villas & Resorts', replyTo: 'apvillasandresorts@gmail.com' }); sent++; }
    catch (e) { status = 'failed'; }
    foAppend_('CrmMessages', { msg_id: foId_('MSG'), at: foNow_(), channel: 'email', direction: 'out', contact_type: t.contact_type, contact_id: t.contact_id, name: t.name, to: t.email, subject: s, body: m.slice(0, 1500), status, template: foClean_(b.template, 60), related: foClean_(b.related, 60), by: user.email });
  });
  foAudit_(user.email, 'crm_email', sent + ' of ' + list.length, 'ok'); foTouch_();
  return { result: { sent, failed: list.length - sent } };
}

// ---------------------------------------------------------------- CRM: leads, tasks, templates ----------------
function foCrmLeadSave_(b, user) {
  const x = b.lead || {};
  const rec = { lead_id: x.lead_id || '', name: foClean_(x.name, 80).trim(), phone: foClean_(x.phone, 20).replace(/[^\d+ ]/g, ''), email: foClean_(x.email, 120).trim().toLowerCase(),
    source: foClean_(x.source, 40), villa: foClean_(x.villa, 60), checkin: foDate_(x.checkin) || '', nights: foHasNum_(x.nights) ? foNum_(x.nights) : '', guests: foHasNum_(x.guests) ? foNum_(x.guests) : '',
    stage: FO_CRM_STAGES.indexOf(x.stage) >= 0 ? x.stage : 'new', value_inr: foHasNum_(x.value_inr) ? foNum_(x.value_inr) : '', next_followup: foDate_(x.next_followup) || '', lost_reason: foClean_(x.lost_reason, 120), notes: foClean_(x.notes, 1000) };
  if (foHasNum_(x.offered_inr)) rec.offered_inr = foNum_(x.offered_inr); if (foHasNum_(x.guest_budget_inr)) rec.guest_budget_inr = foNum_(x.guest_budget_inr);
  const before = x.lead_id ? foRows_('CrmLeads').find(r => r.lead_id === x.lead_id) : null;
  if (['won', 'lost'].indexOf(rec.stage) >= 0) { rec.closed_at = before && before.closed_at && before.stage === rec.stage ? before.closed_at : foNow_(); rec.next_followup = ''; }
  else rec.closed_at = '';
  if (before && before.next_followup !== rec.next_followup) rec.next_reason = rec.next_followup ? 'Date you chose' : '';
  return foUpsert_('CrmLeads', 'lead_id', 'LEAD', rec, user, r => !r.name && !r.phone && !r.email ? 'Add a name, phone or email.' : null);
}
/**
 * One call / WhatsApp / note on an enquiry: logged in the CRM message log (so the negotiation history stays on the lead) and the lead moves on:
 * stage, next follow-up date and why (FoMetrics.leadNext: outcome + any day written in the note), our price and the guest's ask.
 */
function foCrmLeadTouch_(b, user) {
  const lead = foRows_('CrmLeads').find(r => r.lead_id === b.lead_id); if (!lead) return { ok: false, error: 'Enquiry not found.' };
  const outcome = FoMetrics.LEAD_OUTCOMES.some(o => o[0] === b.outcome) ? b.outcome : 'note', note = foClean_(b.note, 1500).trim();
  if (outcome === 'note' && !note) return { ok: false, error: 'Write what was said.' };
  if (outcome === 'not_interested' && !foClean_(b.lost_reason, 120).trim()) return { ok: false, error: 'Choose why it was lost.' };
  const today = foToday_(), plan = FoMetrics.leadNext(lead, { outcome, note, next_followup: foDate_(b.next_followup) || '' }, today);
  const offered = foHasNum_(b.offered_inr) ? foNum_(b.offered_inr) : '', ask = foHasNum_(b.guest_budget_inr) ? foNum_(b.guest_budget_inr) : '';
  const label = (FoMetrics.LEAD_OUTCOMES.find(o => o[0] === outcome) || [, 'Note'])[1];
  const price = [offered !== '' ? 'our price ₹' + offered : '', ask !== '' ? 'guest asks ₹' + ask : ''].filter(Boolean).join(', ');
  const channel = FO_CRM_CHANNELS.indexOf(b.channel) >= 0 ? b.channel : 'call';
  foAppend_('CrmMessages', { msg_id: foId_('MSG'), at: foNow_(), channel, direction: b.direction === 'in' ? 'in' : 'out', contact_type: 'lead', contact_id: lead.lead_id, name: lead.name, to: lead.phone || lead.email,
    subject: label, body: [note, price].filter(Boolean).join(' · ').slice(0, 1500), status: 'logged', template: '', related: outcome, by: user.email });
  const set = Object.assign({}, lead, { stage: plan.stage, next_followup: plan.date, next_reason: plan.why, attempts: plan.attempts || '', last_outcome: outcome === 'note' ? lead.last_outcome : outcome });
  if (outcome !== 'note') set.last_contact = foNow_();
  if (offered !== '') { set.offered_inr = offered; set.value_inr = offered; }
  if (ask !== '') set.guest_budget_inr = ask;
  if (outcome === 'not_interested') set.lost_reason = foClean_(b.lost_reason, 120).trim();
  if (plan.stage === 'cold' && !set.lost_reason) set.lost_reason = 'No reply';
  set.closed_at = ['won', 'lost'].indexOf(plan.stage) >= 0 ? (lead.closed_at || foNow_()) : '';
  delete set._row;
  const r = foUpsert_('CrmLeads', 'lead_id', 'LEAD', set, user, null); foTouch_();
  return r.ok === false ? r : { record: r.record, plan };
}

// ---------------------------------------------------------------- CRM: automatic reminders ----------------
/**
 * Hourly (foHourly). 09:00 IST: today's call list. 18:00 IST: the ones still not called today. Each lead shows the last call, the price talk and
 * what is free / booked on the nights being discussed. Every run: enquiries whose stay dates have passed are closed as lost ("Stay dates passed").
 * Off with Settings → crm_reminders = off. b.force = 'am' | 'pm' sends now (Founder OS button / tests).
 */
function foCrmRemind_(b) {
  b = b || {};
  if (!b.force && String(foSettings_().crm_reminders || '').toLowerCase() === 'off') return 'not due';
  const p = PropertiesService.getScriptProperties(), today = foToday_(), hour = Number(Utilities.formatDate(new Date(), FO.TZ, 'H'));
  let st = {}; try { st = JSON.parse(p.getProperty('FO_CRM_REMIND') || '{}'); } catch (e) {}
  const out = [];
  {   // every run: an open or cold enquiry for a stay that has already started cannot convert any more → closed as lost
    let n = 0, won = 0;
    // a booking for the same phone number with nearby dates means the enquiry converted: it is closed as WON and linked, not lost
    const ph = {}; foRows_('Guests').forEach(g => { const d = foDigits_(g.phone); if (d.length === 10) ph[g.guest_id] = d; });
    const bks = foRows_('Bookings').filter(x => FO_ACTIVE.indexOf(x.status) >= 0 && ph[x.guest_id]);
    const near = (a, b2) => a && b2 && Math.abs(Date.parse(a + 'T00:00:00Z') - Date.parse(String(b2).slice(0, 10) + 'T00:00:00Z')) <= 3 * 86400000;
    foRows_('CrmLeads').forEach(l => {
      if (['won', 'lost'].indexOf(l.stage) >= 0) return;
      const d = foDigits_(l.phone), bk = d.length === 10 && bks.find(x => ph[x.guest_id] === d && (!l.checkin || near(x.checkin, l.checkin)) && String(x.created_at || x.checkin).slice(0, 10) >= String(l.created_at).slice(0, 10));
      if (bk) {
        const rec = Object.assign({}, l, { stage: 'won', value_inr: l.value_inr || bk.gross_amount || '', next_followup: '', next_reason: '', closed_at: foNow_(), notes: (l.notes ? l.notes + ' ' : '') + 'Booked: ' + bk.booking_id + '.' }); delete rec._row;
        foUpsert_('CrmLeads', 'lead_id', 'LEAD', rec, { email: 'system' }, null); won++; return;
      }
      if (!l.checkin || String(l.checkin) >= today) return;
      const rec = Object.assign({}, l, { stage: 'lost', lost_reason: l.lost_reason || 'Stay dates passed, not booked', next_followup: '', next_reason: '', closed_at: foNow_() }); delete rec._row;
      foUpsert_('CrmLeads', 'lead_id', 'LEAD', rec, { email: 'system' }, null); n++;
    });
    if (won) { foTouch_(); out.push(won + ' enquiries marked won (booking found)'); }
    if (n) { foTouch_(); out.push(n + ' enquiries closed (dates passed)'); }
  }
  const slot = b.force || (hour >= 18 && st.pm !== today ? 'pm' : hour >= 9 && st.am !== today ? 'am' : '');
  if (slot) {
    const sent = foCrmRemindSend_(slot, today);
    out.push(slot + ': ' + sent);
    if (!b.force) { st[slot] = today; if (slot === 'pm') st.am = today; }
  }
  p.setProperty('FO_CRM_REMIND', JSON.stringify(st));
  return out.length ? out.join('; ') : 'not due';
}
function foCrmRemindSend_(slot, today) {
  const leads = foRows_('CrmLeads'), msgs = foRows_('CrmMessages').filter(m => m.contact_type === 'lead');
  const open = l => FoMetrics.LEAD_OPEN.indexOf(l.stage) >= 0 || l.stage === 'cold';
  let due = leads.filter(l => open(l) && l.next_followup && String(l.next_followup) <= today);
  if (slot === 'pm') due = due.filter(l => !l.last_contact || String(l.last_contact).slice(0, 10) < today);
  // open enquiries with no date at all are never forgotten: they join the morning list
  if (slot === 'am') due = due.concat(leads.filter(l => FoMetrics.LEAD_OPEN.indexOf(l.stage) >= 0 && !l.next_followup));
  if (!due.length) return 'nothing due';
  const D = foDataLoad_(), ari = foRows_('InventoryCalendar'), props = {}; (D.properties || []).forEach(x => { props[x.property_id] = x.name; });
  const rank = l => (FoMetrics.leadHeat(l, today).heat === 'hot' ? 0 : 1) * 1e6 + (l.checkin ? Math.max(0, Math.round((Date.parse(l.checkin) - Date.parse(today)) / 864e5)) : 9999);
  due.sort((a, b) => rank(a) - rank(b));
  const esc = v => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const inr = v => '₹' + Math.round(foNum_(v)).toLocaleString('en-IN');
  const text = [], html = [];
  due.forEach(l => {
    const heat = FoMetrics.leadHeat(l, today), last = msgs.filter(m => m.contact_id === l.lead_id).pop();
    const w = l.checkin ? FoMetrics.stayWindow(D, String(l.checkin).slice(0, 10), l.nights || 1, ari) : null;
    const free = w ? w.villas.filter(v => v.free_all).map(v => v.name) : [], partly = w ? w.villas.filter(v => !v.free_all && v.free_some).map(v => v.name) : [];
    const booked = w ? w.bookings.map(x => (props[x.property_id] || x.property_id) + ': ' + (x.guest_name || 'guest') + ' (' + (x.channel || '') + ', ' + x.checkin + '→' + x.checkout + (x.status === 'tentative' ? ', tentative' : '') + ')') : [];
    const wanted = l.villa && w ? w.villas.find(v => v.name === l.villa || v.property_id === l.villa) : null;
    const dates = l.checkin ? String(l.checkin).slice(0, 10) + (l.nights ? ' · ' + l.nights + ' night' + (Number(l.nights) === 1 ? '' : 's') : '') : 'dates not known';
    const lines = [
      (heat.heat === 'hot' ? '🔥 ' : '') + (l.name || l.phone) + ' · ' + l.stage + (l.next_followup && String(l.next_followup) < today ? ' · OVERDUE since ' + l.next_followup : ''),
      'Phone: ' + (l.phone || '—') + (l.phone ? '  WhatsApp: https://wa.me/' + String(l.phone).replace(/\D/g, '').replace(/^(\d{10})$/, '91$1') : ''),
      'Wants: ' + [l.villa || 'any villa', dates, l.guests ? l.guests + ' guests' : ''].filter(Boolean).join(' · '),
      'Price talk: ' + ([l.offered_inr !== '' ? 'our price ' + inr(l.offered_inr) : '', l.guest_budget_inr !== '' ? 'guest asks ' + inr(l.guest_budget_inr) : ''].filter(Boolean).join(', ') || 'none yet'),
      'Last contact: ' + (last ? String(last.at).slice(0, 16).replace('T', ' ') + ' · ' + (last.subject || last.channel) + (last.body ? ': ' + String(last.body).slice(0, 220) : '') : 'never'),
      'Why now: ' + (l.next_reason || (l.next_followup ? 'follow-up date' : 'no follow-up date set')),
    ];
    if (w) {
      if (wanted) lines.push(wanted.name + ' on these nights: ' + (wanted.free_all ? 'FREE' : wanted.free_some ? 'partly free (' + wanted.nights.filter(n => !n.free).map(n => n.date).join(', ') + ' taken)' : 'NOT free'));
      lines.push('Free all nights: ' + (free.join(', ') || 'none') + (partly.length ? ' · partly free: ' + partly.join(', ') : ''));
      lines.push('Bookings on these nights: ' + (booked.join('; ') || 'none'));
    }
    text.push(lines.join('\n'));
    html.push('<tr><td style="padding:10px 12px;border-bottom:1px solid #e3e8e4;vertical-align:top">' + lines.map((x, i) => i ? esc(x) : '<b style="font-size:15px">' + esc(x) + '</b>').join('<br>') + '</td></tr>');
  });
  const hot = due.filter(l => FoMetrics.leadHeat(l, today).heat === 'hot').length;
  const subject = (slot === 'am' ? 'Calls to make today: ' : 'Still to call today: ') + due.length + ' enquir' + (due.length === 1 ? 'y' : 'ies') + (hot ? ' (' + hot + ' hot)' : '');
  const intro = slot === 'am' ? 'Good morning. These enquiries need a call today. After each call, log it in Founder OS → CRM → Leads (outcome + a short note): the next reminder date is set from it.' : 'These enquiries were due today and have not been called yet.';
  const link = 'https://www.apvillasandresorts.in/founder/#/crm';
  MailApp.sendEmail({ to: foDeskRecipient_(), subject, name: 'AP Villas Founder OS', body: intro + '\n\n' + text.join('\n\n') + '\n\n' + link,
    htmlBody: '<div style="font-family:Arial,sans-serif;color:#1d2b24"><p>' + esc(intro) + '</p><table style="border-collapse:collapse;width:100%;max-width:720px">' + html.join('') + '</table><p><a href="' + link + '">Open the leads in Founder OS</a></p></div>' });
  return due.length + ' sent';
}
function foCrmTaskSave_(b, user) {
  const x = b.task || {};
  const rec = { task_id: x.task_id || '', title: foClean_(x.title, 160).trim(), due: foDate_(x.due) || '', contact_type: foClean_(x.contact_type, 20), contact_id: foClean_(x.contact_id, 40), done: x.done ? 'yes' : '', notes: foClean_(x.notes, 500) };
  return foUpsert_('CrmTasks', 'task_id', 'TASK', rec, user, r => !r.title ? 'Write the task.' : null);
}
function foCrmTemplateSave_(b, user) {
  const x = b.template || {};
  const rec = { template_id: x.template_id || '', name: foClean_(x.name, 60).trim(), channel: x.channel === 'whatsapp' ? 'whatsapp' : 'email', audience: ['guest', 'lead', 'employee', 'any'].indexOf(x.audience) >= 0 ? x.audience : 'any', subject: foClean_(x.subject, 160), body: foClean_(x.body, 3000) };
  return foUpsert_('CrmTemplates', 'template_id', 'TPL', rec, user, r => !r.name ? 'Name the template.' : !r.body ? 'Write the message.' : null);
}
