// Staff KYC, caretaker agreement, monthly pay records and first sign-in codes (FoKyc.gs).
// Real Apps Script code, in-memory Google. Sample data only (made-up numbers).
// node --test tests/founder/
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { makeEnv } from './gas-mock.mjs';

const require = createRequire(import.meta.url);
const A = require('../../staff/kyc-agreement.js');
const JPEG = 'data:image/jpeg;base64,/9j/' + Buffer.from('sample aadhaar photo').toString('base64');
const JPEG2 = 'data:image/jpeg;base64,/9j/' + Buffer.from('sample aadhaar back').toString('base64');
const PDF = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 sample e-aadhaar').toString('base64');
const SIG = 'data:image/png;base64,iVBOR' + Buffer.alloc(1600, 7).toString('base64');
const PROOF = 'data:image/jpeg;base64,/9j/' + Buffer.from('sample upi screenshot').toString('base64');

test('the agreement the app shows is the one the server accepts (hash in FoKyc.gs)', () => {
  const sha = createHash('sha256').update(A.text(), 'utf8').digest('hex');
  const gs = readFileSync(new URL('../../docs/founder-os/FoKyc.gs', import.meta.url), 'utf8');
  const m = gs.match(/AGREEMENT: \{ version: '([^']+)', sha256: '([0-9a-f]{64})' \}/);
  assert.ok(m, 'FO_KYC.AGREEMENT found');
  assert.equal(m[1], A.version, 'same version');
  assert.equal(m[2], sha, 'update FO_KYC.AGREEMENT.sha256 in FoKyc.gs to ' + sha);
  assert.equal(A.hi.length, A.en.length, 'Hindi and English have the same clauses');
});

async function ready() {
  const env = makeEnv({ checkins: [] });
  env.fo.foSetup();
  const ft = await env.login();
  return { env, ft };
}

test('new login with a first sign-in code: no PIN stored, the code makes his own PIN once; wrong codes pause like wrong PINs', async () => {
  const { env, ft } = await ready();
  const r = env.api({ action: 'f.staffadmin.login.save', token: ft, login: { login_id: '9000000001', name: 'Vishal', lang: 'hi', setup: true } });
  assert.equal(r.ok, true, r.error);
  assert.match(r.setup.code, /^\d{8}$/);
  assert.equal(r.login.pin_set, false, 'no PIN on the new login');
  assert.equal(env.api({ action: 'f.st.login', login_id: '9000000001', pin: '470215' }).ok, false, 'no PIN works before setup');
  const list = env.api({ action: 'f.kyc.list', token: ft });
  assert.ok(list.staff.find(s => s.name === 'Vishal').setup_until, 'founder sees the code is waiting');
  assert.equal(env.api({ action: 'f.st.setup', login_id: '9000000001', code: r.setup.code, pin: '123456' }).code, 'weak_pin');
  assert.equal(env.api({ action: 'f.st.setup', login_id: '9000000001', code: '00000000', pin: '739214' }).code, 'bad_setup');
  const ok = env.api({ action: 'f.st.setup', login_id: '9000000001', code: r.setup.code, pin: '739214' });
  assert.equal(ok.ok, true, ok.error); assert.ok(ok.token); assert.equal(ok.staff.name, 'Vishal');
  assert.equal(env.api({ action: 'f.st.setup', login_id: '9000000001', code: r.setup.code, pin: '739215' }).ok, false, 'a code works once');
  assert.equal(env.api({ action: 'f.st.login', login_id: '9000000001', pin: '739214' }).ok, true, 'his own PIN works');
  const row = env.tab('StaffLogins').find(x => x.login_id === '9000000001');
  assert.ok(!Object.values(row).join('|').includes('739214'), 'the PIN is never stored as typed');
  // a code for an existing login (forgot PIN), and pauses after wrong codes
  const c2 = env.api({ action: 'f.kyc.setup', token: ft, login_id: '9000000001' });
  for (let i = 0; i < 5; i++) env.api({ action: 'f.st.setup', login_id: '9000000001', code: '11111111', pin: '739216' });
  assert.equal(env.api({ action: 'f.st.setup', login_id: '9000000001', code: c2.code, pin: '739216' }).code, 'locked');
  // the code expires
  const c3 = env.api({ action: 'f.kyc.setup', token: ft, login_id: '9000000001' });
  env.clock.advance(73 * 3600000); env.cache.clear();
  assert.equal(env.api({ action: 'f.st.setup', login_id: '9000000001', code: c3.code, pin: '739217' }).code, 'bad_setup');
});

test('a login seeded from the FO_KYC_SEED Script Property appears once, with no PIN; the number is not in any code', async () => {
  const { env, ft } = await ready();
  env.props.set('FO_KYC_SEED', JSON.stringify({ name: 'Vishal', login_id: '9000000002', role: 'caretaker' }));
  const g = env.api({ action: 'f.staffadmin.get', token: ft });
  assert.equal(g.ok, true, g.error);
  const l = g.logins.find(x => x.login_id === '9000000002');
  assert.ok(l, 'login created'); assert.equal(l.pin_set, false); assert.equal(l.role, 'caretaker');
  assert.equal(env.props.has('FO_KYC_SEED'), false, 'the property is used once and deleted');
  env.api({ action: 'f.kyc.list', token: ft });
  assert.equal(env.tab('StaffLogins').filter(x => x.login_id === '9000000002').length, 1);
});

test('caretaker KYC: Aadhaar as uploaded, family contact, agreement tick, signature last; founder verifies or sends back', async () => {
  const { env, ft } = await ready();
  assert.equal(env.api({ action: 'f.staffadmin.login.save', token: ft, login: { login_id: '9000000003', name: 'Vishal', pin: '582913', lang: 'hi' } }).ok, true);
  const st = env.api({ action: 'f.st.login', login_id: '9000000003', pin: '582913' }).token;
  const home = env.api({ action: 'f.st.home', token: st });
  assert.equal(home.kyc.status, ''); assert.deepEqual(home.kyc.payouts, []);
  const ag = { agree: true, agreement_version: A.version, agreement_text: A.text(), signature: SIG, sign_name: 'Vishal Kumar' };
  assert.equal(env.api(Object.assign({ action: 'f.st.kyc.submit', token: st }, ag)).code, 'need_doc', 'the Aadhaar comes first');
  assert.equal(env.api({ action: 'f.st.kyc.doc', token: st, side: 'front', file: 'data:image/gif;base64,R0lG' }).code, 'file');
  const files0 = env.files.size;
  const d1 = env.api({ action: 'f.st.kyc.doc', token: st, side: 'front', file: JPEG });
  assert.equal(d1.ok, true, d1.error); assert.equal(d1.kyc.has_front, true); assert.equal(d1.kyc.status, 'in_progress');
  assert.equal(env.files.size, files0 + 1, 'saved in Drive');
  assert.equal([...env.files.values()].at(-1).data, Buffer.from(Buffer.from('/9j/' + Buffer.from('sample aadhaar photo').toString('base64'), 'base64')).toString('latin1'), 'kept exactly as uploaded (not masked or changed)');
  assert.ok(!JSON.stringify(d1).match(/"F\d+"/), 'no Drive file id reaches the phone');
  assert.equal(env.api(Object.assign({ action: 'f.st.kyc.submit', token: st }, ag)).code, 'need_doc', 'both sides needed for photos');
  env.api({ action: 'f.st.kyc.doc', token: st, side: 'back', file: JPEG2 });
  assert.equal(env.api(Object.assign({ action: 'f.st.kyc.submit', token: st }, ag)).code, 'need_family');
  assert.equal(env.api({ action: 'f.st.kyc.family', token: st, name: 'Ramesh', relation: 'father', phone: '9000000003' }).code, 'fam_same');
  assert.equal(env.api({ action: 'f.st.kyc.family', token: st, name: 'Ramesh', relation: 'uncle', phone: '9811111111' }).code, 'fam_rel');
  const fam = env.api({ action: 'f.st.kyc.family', token: st, name: 'Ramesh <b>Kumar</b>', relation: 'father', phone: '+91 98111 11111' });
  assert.equal(fam.ok, true, fam.error); assert.deepEqual(fam.kyc.family, { name: 'Ramesh bKumar/b', relation: 'father', phone: '9811111111' });
  // the agreement must be the exact current text, ticked, and signed
  assert.equal(env.api(Object.assign({ action: 'f.st.kyc.submit', token: st }, ag, { agree: false })).code, 'agree');
  assert.equal(env.api(Object.assign({ action: 'f.st.kyc.submit', token: st }, ag, { agreement_text: A.text() + ' extra' })).code, 'agreement_old');
  assert.equal(env.api(Object.assign({ action: 'f.st.kyc.submit', token: st }, ag, { signature: 'data:image/png;base64,iVBORw0K' })).code, 'sign');
  assert.equal(env.api(Object.assign({ action: 'f.st.kyc.submit', token: st }, ag, { sign_name: ' ' })).code, 'sign_name');
  const mails0 = env.mails.length;
  const sub = env.api(Object.assign({ action: 'f.st.kyc.submit', token: st, device: 'Android Chrome' }, ag));
  assert.equal(sub.ok, true, sub.error);
  assert.equal(sub.kyc.status, 'submitted'); assert.equal(sub.kyc.agree_version, A.version); assert.equal(sub.kyc.has_pdf, true, 'signed copy saved'); assert.ok(sub.kyc.signed_at);
  assert.equal(env.mails.length, mails0 + 1); assert.match(env.mails.at(-1).subject, /Staff KYC submitted: Vishal/);
  assert.ok(!env.mails.at(-1).body.includes('9811111111'), 'no personal numbers in the email');
  assert.equal(env.api({ action: 'f.st.kyc.doc', token: st, side: 'front', file: JPEG }).code, 'locked', 'no changes after submit');
  assert.equal(env.api({ action: 'f.st.kyc.file', token: st, which: 'pdf' }).ok, true, 'he can open his signed copy');
  // founder
  const list = env.api({ action: 'f.kyc.list', token: ft });
  const me = list.staff.find(s => s.name === 'Vishal');
  assert.equal(me.kyc.status, 'submitted'); assert.equal(me.kyc.family.phone, '9811111111');
  for (const w of ['front', 'back', 'sign', 'pdf']) assert.equal(env.api({ action: 'f.kyc.file', token: ft, login_id: '9000000003', which: w }).ok, true, w);
  assert.equal(env.api({ action: 'f.kyc.review', token: ft, login_id: '9000000003', act: 'redo' }).ok, false, 'a send-back needs a note');
  const back = env.api({ action: 'f.kyc.review', token: ft, login_id: '9000000003', act: 'redo', note: 'Back photo is blurred' });
  assert.equal(back.kyc.status, 'redo');
  const h2 = env.api({ action: 'f.st.home', token: st }).kyc;
  assert.equal(h2.status, 'redo'); assert.equal(h2.review_note, 'Back photo is blurred');
  assert.equal(env.api({ action: 'f.st.kyc.doc', token: st, side: 'back', file: JPEG }).ok, true, 'he can fix it');
  assert.equal(env.api(Object.assign({ action: 'f.st.kyc.submit', token: st }, ag)).kyc.status, 'submitted');
  assert.equal(env.api({ action: 'f.kyc.review', token: ft, login_id: '9000000003', act: 'verify' }).kyc.status, 'verified');
  // e-Aadhaar PDF is enough on its own
  assert.equal(env.api({ action: 'f.staffadmin.login.save', token: ft, login: { login_id: '9000000004', name: 'Second', pin: '582914', lang: 'hi' } }).ok, true);
  const st2 = env.api({ action: 'f.st.login', login_id: '9000000004', pin: '582914' }).token;
  assert.equal(env.api({ action: 'f.st.kyc.doc', token: st2, side: 'front', file: PDF }).kyc.front_type, 'application/pdf');
  env.api({ action: 'f.st.kyc.family', token: st2, name: 'Asha', relation: 'mother', phone: '9822222222' });
  assert.equal(env.api(Object.assign({ action: 'f.st.kyc.submit', token: st2 }, ag)).kyc.status, 'submitted');
  // a manager-role founder user sees statuses only
  env.setUserRole('manager');
  const ml = env.api({ action: 'f.kyc.list', token: ft });
  assert.equal(ml.ok, true, ml.error);
  assert.equal(ml.staff.find(s => s.name === 'Vishal').kyc.family, undefined, 'no family details for a manager');
  assert.equal(env.api({ action: 'f.kyc.file', token: ft, login_id: '9000000003', which: 'front' }).ok, false, 'Aadhaar opens for the founder only');
});

test('monthly payouts: founder records with proof (and the salary record), caretaker sees each with its proof; void removes it', async () => {
  const { env, ft } = await ready();
  const emp = env.api({ action: 'f.hr.emp.save', token: ft, employee: { name: 'Vishal', role: 'caretaker', salary_amount: 12000, pay_day: 5 } }).record;
  assert.equal(env.api({ action: 'f.staffadmin.login.save', token: ft, login: { login_id: '9000000005', name: 'Vishal', pin: '582915', lang: 'hi', emp_id: emp.emp_id } }).ok, true);
  assert.equal(env.api({ action: 'f.staffadmin.login.save', token: ft, login: { login_id: '9000000006', name: 'Other', pin: '582916', lang: 'hi' } }).ok, true);
  const st = env.api({ action: 'f.st.login', login_id: '9000000005', pin: '582915' }).token, other = env.api({ action: 'f.st.login', login_id: '9000000006', pin: '582916' }).token;
  const pay = o => env.api({ action: 'f.kyc.payout.save', token: ft, payout: Object.assign({ login_id: '9000000005', period: '2026-09', amount: 12000, paid_on: '2026-10-05', mode: 'upi', ref: 'UTR 123' }, o) });
  assert.match(pay({}).error, /screenshot/, 'UPI needs proof');
  assert.match(pay({ proof: PROOF, period: '2026-13' }).error, /month/);
  assert.match(pay({ proof: PROOF, paid_on: '2099-01-01' }).error, /date/);
  const p = pay({ proof: PROOF, add_salary: true });
  assert.equal(p.ok, true, p.error); assert.ok(p.payout.pay_id, 'salary record added too');
  assert.equal(env.tab('SalaryPayments').length, 1, 'People & HR salary payment saved');
  assert.ok(env.tab('Expenses').some(r => Object.values(r).join('|').includes('Salary 2026-09')), 'and the expense in Finance');
  assert.equal(pay({ proof: PROOF, period: '2026-10' }).code, 'same_proof', 'the same screenshot twice is caught');
  assert.equal(pay({ mode: 'cash', period: '2026-10', amount: 2000, proof: '' }).ok, true, 'cash may have no proof');
  assert.match(env.api({ action: 'f.kyc.payout.save', token: ft, payout: { login_id: '9000000006', period: '2026-09', amount: 100, paid_on: '2026-10-05', mode: 'cash', add_salary: true } }).error, /Link this login/);
  const h = env.api({ action: 'f.st.home', token: st }).kyc.payouts;
  assert.equal(h.length, 2); assert.equal(h.find(x => x.period === '2026-09').has_proof, true); assert.equal(h[0].amount + h[1].amount, 14000);
  assert.equal(env.api({ action: 'f.st.home', token: other }).kyc.payouts.length, 0, 'another caretaker sees none');
  const pid = h.find(x => x.period === '2026-09').payout_id;
  assert.equal(env.api({ action: 'f.st.kyc.file', token: st, payout_id: pid }).ok, true, 'he opens the proof');
  assert.equal(env.api({ action: 'f.st.kyc.file', token: other, payout_id: pid }).ok, false, 'not someone else\'s');
  assert.equal(env.api({ action: 'f.kyc.payout.void', token: ft, payout_id: pid }).ok, false, 'a reason is needed');
  assert.equal(env.api({ action: 'f.kyc.payout.void', token: ft, payout_id: pid, reason: 'wrong month' }).payout.status, 'void');
  assert.equal(env.tab('SalaryPayments').length, 0, 'its salary record is removed');
  assert.equal(env.api({ action: 'f.st.home', token: st }).kyc.payouts.length, 1);
  env.setUserRole('manager');
  assert.equal(env.api({ action: 'f.kyc.payout.save', token: ft, payout: { login_id: '9000000005', period: '2026-11', amount: 1, paid_on: '2026-10-05', mode: 'cash' } }).ok, false, 'only the founder records pay');
});
