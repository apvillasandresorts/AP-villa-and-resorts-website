// People & HR and CRM (docs/founder-os/FoPeople.gs) on the Apps Script mock: staff, salary → expense, reviews, emails, leads, message log.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv } from './gas-mock.mjs';

async function ready() { const env = makeEnv(); env.fo.foSetup(); return { env, token: await env.login() }; }

test('employees: add caretaker / sweeper / remote intern, edit, delete (founder only, kept in Deleted records)', async () => {
  const { env, token } = await ready();
  const a = env.api({ action: 'f.hr.emp.save', token, employee: { name: 'Mahesh Kumar', role: 'caretaker', property_ids: 'rudrangan-suites', phone: '+91 95224 87385', salary_amount: 12000, pay_day: 5 } });
  assert.equal(a.ok, true, a.error); assert.match(a.record.emp_id, /^EMP/);
  env.api({ action: 'f.hr.emp.save', token, employee: { name: 'Sunita', role: 'sweeper', salary_amount: 6000 } });
  const intern = env.api({ action: 'f.hr.emp.save', token, employee: { name: 'Riya', role: 'intern', work_mode: 'remote', email: 'riya@example.com', salary_cycle: 'stipend', salary_amount: 5000 } });
  assert.equal(intern.record.work_mode, 'remote');
  assert.match(env.api({ action: 'f.hr.emp.save', token, employee: { name: '' } }).error, /name/);
  assert.match(env.api({ action: 'f.hr.emp.save', token, employee: { name: 'X', email: 'not-an-email' } }).error, /email/);
  const ed = env.api({ action: 'f.hr.emp.save', token, employee: Object.assign({}, a.record, { salary_amount: 13000 }) });
  assert.equal(Number(ed.record.salary_amount), 13000);
  env.setUserRole('manager');
  assert.match(env.api({ action: 'f.hr.emp.delete', token, emp_id: a.record.emp_id }).error, /role/);
  env.setUserRole('founder');
  assert.equal(env.api({ action: 'f.hr.emp.delete', token, emp_id: a.record.emp_id, reason: 'left' }).ok, true);
  assert.equal(env.tab('Employees').length, 2);
  assert.equal(env.tab('DeletedRecords').filter(r => r.kind === 'employee').length, 1);
});

test('salary payment books the expense (Staff & caretakers) for the right villa; deleting it removes both', async () => {
  const { env, token } = await ready();
  const e = env.api({ action: 'f.hr.emp.save', token, employee: { name: 'Mahesh Kumar', role: 'caretaker', property_ids: 'rudrangan-suites', salary_amount: 12000 } }).record;
  const p = env.api({ action: 'f.hr.pay.save', token, payment: { emp_id: e.emp_id, amount: 12000, paid_on: '2026-10-05', period: '2026-10', mode: 'upi', ref: 'UPI123' } });
  assert.equal(p.ok, true, p.error);
  const ex = env.tab('Expenses'); assert.equal(ex.length, 1);
  assert.equal(ex[0].category, 'staff'); assert.equal(Number(ex[0].amount), 12000); assert.equal(ex[0].property_id, 'rudrangan-suites'); assert.equal(ex[0].vendor, 'Mahesh Kumar');
  assert.equal(p.record.expense_id, ex[0].expense_id); assert.equal(p.record.emp_name, 'Mahesh Kumar');
  assert.match(env.api({ action: 'f.hr.pay.save', token, payment: { emp_id: e.emp_id, amount: 0, paid_on: '2026-10-05' } }).error, /amount/);
  assert.match(env.api({ action: 'f.hr.pay.save', token, payment: { emp_id: 'nobody', amount: 10, paid_on: '2026-10-05' } }).error, /person/);
  assert.equal(env.api({ action: 'f.hr.pay.delete', token, pay_id: p.record.pay_id }).ok, true);
  assert.equal(env.tab('Expenses').length, 0); assert.equal(env.tab('SalaryPayments').length, 0);
});

test('reviews and feedback per employee; bundle carries staff, payments and reviews', async () => {
  const { env, token } = await ready();
  const e = env.api({ action: 'f.hr.emp.save', token, employee: { name: 'Sunita', role: 'sweeper' } }).record;
  assert.equal(env.api({ action: 'f.hr.review.save', token, review: { emp_id: e.emp_id, kind: 'appreciation', rating: 5, note: 'Guests praised the clean rooms' } }).ok, true);
  assert.match(env.api({ action: 'f.hr.review.save', token, review: { emp_id: e.emp_id } }).error, /feedback|rating/);
  const d = env.api({ action: 'f.data', token: await env.login() });
  assert.equal(d.employees.length, 1); assert.equal(d.employee_reviews.length, 1); assert.ok(Array.isArray(d.salary_payments));
});

test('CRM email: one email per person with their first name, every one logged; limits and validation', async () => {
  const { env, token } = await ready();
  const r = env.api({ action: 'f.crm.email', token, subject: 'Hello {name}', body: 'Dear {name}, your stay…', template: 'welcome',
    to: [{ email: 'riya@example.com', name: 'Riya Shah', contact_type: 'employee', contact_id: 'EMP1' }, { email: 'guest@example.com', name: 'Asha Rao', contact_type: 'guest' }, { email: 'bad', name: 'Nope' }] });
  assert.equal(r.ok, true, r.error); assert.deepEqual(r.result, { sent: 2, failed: 0 });
  const sent = env.mails.filter(m => /^Hello /.test(m.subject || ''));
  assert.deepEqual(sent.map(m => m.subject).sort(), ['Hello Asha', 'Hello Riya']); assert.match(sent[0].body, /^Dear (Riya|Asha)/);
  const log = env.tab('CrmMessages'); assert.equal(log.length, 2); assert.ok(log.every(x => x.channel === 'email' && x.status === 'sent'));
  assert.match(env.api({ action: 'f.crm.email', token, subject: 'x', body: 'y', to: [{ email: 'nope' }] }).error, /email address/);
});

test('CRM: WhatsApp/call logged, leads with stages and follow-ups, tasks and templates', async () => {
  const { env, token } = await ready();
  assert.equal(env.api({ action: 'f.crm.log', token, message: { channel: 'whatsapp', contact_type: 'lead', name: 'Vikram', to: '+919800000000', body: 'Quote for 2 nights', status: 'opened' } }).ok, true);
  const l = env.api({ action: 'f.crm.lead.save', token, lead: { name: 'Vikram', phone: '+91 98000 00000', source: 'Instagram', villa: 'AP Suite', checkin: '2026-11-08', nights: 2, guests: 4, stage: 'quoted', value_inr: 9000, next_followup: '2026-10-28' } });
  assert.equal(l.ok, true, l.error); assert.equal(l.record.stage, 'quoted');
  assert.match(env.api({ action: 'f.crm.lead.save', token, lead: {} }).error, /name, phone or email/);
  assert.equal(env.api({ action: 'f.crm.task.save', token, task: { title: 'Call Vikram back', due: '2026-10-28', contact_type: 'lead', contact_id: l.record.lead_id } }).ok, true);
  assert.equal(env.api({ action: 'f.crm.template.save', token, template: { name: 'Pre-arrival', channel: 'whatsapp', audience: 'guest', body: 'Namaste {name}, see you on {checkin}' } }).ok, true);
  const d = env.api({ action: 'f.data', token: await env.login() });
  assert.equal(d.crm_messages.length, 1); assert.equal(d.crm_leads.length, 1); assert.equal(d.crm_tasks.length, 1); assert.equal(d.crm_templates.length, 1);
  env.setUserRole('viewer');
  assert.match(env.api({ action: 'f.crm.lead.save', token, lead: { name: 'X' } }).error, /role/);
});

// ---------------------------------------------------------------- lead tracking: calls, negotiation, reminders ----------------
test('log a call on a lead: history kept, stage + next follow-up set from the outcome and the note, prices kept', async () => {
  const { env, token } = await ready();   // mock clock: 16 Oct 2026, 12:00 IST
  const l = env.api({ action: 'f.crm.lead.save', token, lead: { name: 'Vikram', phone: '9800000000', villa: 'AP Suite', checkin: '2026-11-08', nights: 2, guests: 4, stage: 'new' } }).record;
  const a = env.api({ action: 'f.crm.lead.touch', token, lead_id: l.lead_id, outcome: 'quoted', note: 'Sent 2 nights, he will call back on friday', offered_inr: 8400, guest_budget_inr: 7000 });
  assert.equal(a.ok, true, a.error);
  assert.equal(a.record.stage, 'quoted'); assert.equal(a.record.next_followup, '2026-10-23');   // Friday after Fri 16 Oct, from the note
  assert.match(a.record.next_reason, /note/); assert.equal(Number(a.record.offered_inr), 8400); assert.equal(Number(a.record.value_inr), 8400); assert.equal(Number(a.record.guest_budget_inr), 7000);
  assert.ok(a.record.last_contact.startsWith('2026-10-16')); assert.equal(a.record.last_outcome, 'quoted');
  const m = env.tab('CrmMessages').filter(x => x.contact_id === l.lead_id); assert.equal(m.length, 1);
  assert.equal(m[0].subject, 'Sent the price'); assert.match(m[0].body, /our price ₹8400, guest asks ₹7000/); assert.equal(m[0].related, 'quoted');
  const n = env.api({ action: 'f.crm.lead.touch', token, lead_id: l.lead_id, outcome: 'negotiating', note: 'wants 7500' });
  assert.equal(n.record.stage, 'negotiating'); assert.equal(n.record.next_followup, '2026-10-17');
  assert.match(env.api({ action: 'f.crm.lead.touch', token, lead_id: l.lead_id, outcome: 'not_interested' }).error, /why/);
  const lost = env.api({ action: 'f.crm.lead.touch', token, lead_id: l.lead_id, outcome: 'not_interested', lost_reason: 'Price too high', note: 'went with a hotel at 6000' });
  assert.equal(lost.record.stage, 'lost'); assert.equal(lost.record.lost_reason, 'Price too high'); assert.equal(lost.record.next_followup, ''); assert.ok(lost.record.closed_at);
  assert.equal(env.tab('CrmMessages').filter(x => x.contact_id === l.lead_id).length, 3);
  assert.match(env.api({ action: 'f.crm.lead.touch', token, lead_id: 'nope', outcome: 'booked' }).error, /not found/);
  env.setUserRole('viewer'); assert.match(env.api({ action: 'f.crm.lead.touch', token, lead_id: l.lead_id, outcome: 'booked' }).error, /role/);
});

test('three unanswered calls move a lead to cold; booked converts it; follow-up never after check-in', async () => {
  const { env, token } = await ready();
  const l = env.api({ action: 'f.crm.lead.save', token, lead: { name: 'Asha', phone: '9800000001', checkin: '2026-10-18', nights: 1, stage: 'contacted' } }).record;
  let r = env.api({ action: 'f.crm.lead.touch', token, lead_id: l.lead_id, outcome: 'no_answer' });
  assert.equal(r.record.next_followup, '2026-10-16');   // arrives in 2 days: try again today
  r = env.api({ action: 'f.crm.lead.touch', token, lead_id: l.lead_id, outcome: 'thinking', note: 'call next week' });
  assert.equal(r.record.next_followup, '2026-10-17'); assert.match(r.record.next_reason, /before check-in/);
  const c = env.api({ action: 'f.crm.lead.save', token, lead: { name: 'Ravi', phone: '9800000002', stage: 'new' } }).record;
  ['no_answer', 'no_answer', 'no_answer'].forEach(o => { r = env.api({ action: 'f.crm.lead.touch', token, lead_id: c.lead_id, outcome: o }); });
  assert.equal(r.record.stage, 'cold'); assert.equal(Number(r.record.attempts), 3); assert.equal(r.record.next_followup, '2026-10-23'); assert.equal(r.record.lost_reason, 'No reply');
  r = env.api({ action: 'f.crm.lead.touch', token, lead_id: c.lead_id, outcome: 'booked', note: 'paid advance' });
  assert.equal(r.record.stage, 'won'); assert.equal(r.record.next_followup, ''); assert.ok(r.record.closed_at);
});

test('reminder email: due leads with last call, price talk, free villas and bookings on their nights; evening only the uncalled; dates passed close', async () => {
  const { env, token } = await ready();
  env.api({ action: 'f.booking.save', token, booking: { channel: 'Direct · WhatsApp', property_id: 'ap-suite', guest_name: 'Meera Joshi', guest_phone: '9811122233', checkin: '2026-10-20', checkout: '2026-10-22', status: 'confirmed', gross_amount: '8400' } });
  const l = env.api({ action: 'f.crm.lead.save', token, lead: { name: 'Vikram', phone: '9800000000', villa: 'AP Suite', checkin: '2026-10-21', nights: 2, guests: 4, stage: 'new', next_followup: '2026-10-16' } }).record;
  env.api({ action: 'f.crm.lead.touch', token, lead_id: l.lead_id, outcome: 'negotiating', note: 'wants 7500 for both nights', offered_inr: 8400, guest_budget_inr: 7500, next_followup: '2026-10-16' });
  env.api({ action: 'f.crm.lead.save', token, lead: { name: 'Later', phone: '9800000003', stage: 'quoted', next_followup: '2026-10-30' } });
  const old = env.api({ action: 'f.crm.lead.save', token, lead: { name: 'Past', phone: '9800000004', checkin: '2026-10-10', stage: 'quoted' } }).record;
  const r = env.api({ action: 'f.crm.remind.now', token, slot: 'am' });
  assert.equal(r.ok, true, r.error); assert.match(r.result, /closed \(dates passed\)/); assert.match(r.result, /am: 1 sent/);
  const mail = env.mails.filter(x => /^Calls to make today/.test(x.subject)).pop(); assert.ok(mail, 'morning email');
  assert.match(mail.subject, /1 enquiry \(1 hot\)/);
  assert.match(mail.body, /Vikram · negotiating/); assert.match(mail.body, /our price ₹8,400, guest asks ₹7,500/); assert.match(mail.body, /Negotiating the price: wants 7500/);
  assert.match(mail.body, /AP Suite on these nights: partly free \(2026-10-21 taken\)/); assert.match(mail.body, /Bookings on these nights: AP Suite: Meera Joshi/);
  assert.match(mail.body, /Free all nights: .*Divinestay/); assert.match(mail.body, /wa\.me\/919800000000/);
  assert.doesNotMatch(mail.body, /Later/);
  const past = env.tab('CrmLeads').find(x => x.lead_id === old.lead_id); assert.equal(past.stage, 'lost'); assert.match(past.lost_reason, /dates passed/);
  // evening: the lead was called today, so nothing left to remind
  assert.match(env.api({ action: 'f.crm.remind.now', token, slot: 'pm' }).result, /pm: nothing due/);
  // the hourly job: once per slot per day (mock clock is 12:00 IST → the morning slot), never before 09:00, off switch
  const before = env.mails.length;
  assert.match(env.fo.foCrmRemind_({}), /am: 1 sent/); assert.equal(env.fo.foCrmRemind_({}), 'not due'); assert.equal(env.mails.length, before + 1);
  env.clock.advance(7 * 3600000);   // 19:00 IST: the evening list (Vikram was called today → nothing due, no email)
  assert.match(env.fo.foCrmRemind_({}), /pm: nothing due/); assert.equal(env.mails.length, before + 1);
  env.clock.advance(11 * 3600000);  // 06:00 IST next day: too early
  assert.equal(env.fo.foCrmRemind_({}), 'not due');
  env.fo.foSettingSet_('crm_reminders', 'off'); env.clock.advance(4 * 3600000);
  assert.equal(env.fo.foCrmRemind_({}), 'not due');
});

test('a lead that became a booking (same phone, nearby dates) is marked won and linked, not lost; call-back keeps where the visitor came from', async () => {
  const { env, token } = await ready();
  const bk = env.api({ action: 'f.booking.save', token, booking: { channel: 'Direct · WhatsApp', property_id: 'ap-suite', guest_name: 'Asha Rao', guest_phone: '+91 98111 44455', checkin: '2026-10-21', checkout: '2026-10-23', status: 'confirmed', gross_amount: '8400', source_code: 'web-blog-kal-bhairav-temple-guide' } });
  assert.equal(bk.ok, true, bk.error);
  const l = env.api({ action: 'f.crm.lead.save', token, lead: { name: 'Asha', phone: '9811144455', checkin: '2026-10-20', stage: 'quoted' } }).record;
  env.api({ action: 'f.crm.remind.now', token, slot: 'am' });
  const won = env.tab('CrmLeads').find(x => x.lead_id === l.lead_id);
  assert.equal(won.stage, 'won'); assert.match(won.notes, /Booked: /);
  assert.equal(env.tab('Bookings').find(x => x.guest_name === 'Asha Rao').source_code, 'WEB-BLOG-KAL-BHAIRAV-TEMPLE-GUIDE');
  const cb = env.api({ action: 'f.callback', consent: true, phone: '9876500011', name: 'Web visitor', page: '/blog/kal-bhairav-temple-guide.html', landing: 'https://www.apvillasandresorts.in/blog/kal-bhairav-temple-guide.html?utm_source=x', referrer: 'https://www.google.com/search?q=secret', utm_source: 'google', utm_medium: 'organic', utm_campaign: 'dec<script>', source_code: 'WEB-BLOG-KAL-BHAIRAV-TEMPLE-GUIDE' });
  assert.equal(cb.ok, true, cb.error);
  const lead = env.tab('CrmLeads').find(x => x.name === 'Web visitor');
  assert.equal(lead.landing_page, '/blog/kal-bhairav-temple-guide.html'); assert.equal(lead.referrer, 'www.google.com');
  assert.equal(lead.utm_source, 'google'); assert.equal(lead.utm_campaign, 'decscript'); assert.equal(lead.source_code, 'WEB-BLOG-KAL-BHAIRAV-TEMPLE-GUIDE');
});
