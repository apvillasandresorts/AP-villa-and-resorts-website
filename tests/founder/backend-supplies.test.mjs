// Supplies the caretaker asks for and bills he paid himself (FoSupplies.gs): staff app → Founder OS approve / order / reimburse.
// Real Apps Script code, in-memory Google. Sample data only.
// node --test tests/founder/
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv } from './gas-mock.mjs';

const JPEG = '/9j/' + Buffer.from('sample bill photo bytes').toString('base64');

async function ready() {
  const env = makeEnv({ checkins: [] });
  env.fo.foSetup();
  const ft = await env.login();
  const save = l => env.api({ action: 'f.staffadmin.login.save', token: ft, login: l });
  assert.equal(save({ login_id: '9876543210', name: 'Mahesh', pin: '470215', lang: 'hi' }).ok, true);
  assert.equal(save({ login_id: '9876543211', name: 'Only Divine', pin: '470216', lang: 'hi', property_ids: ['divinestay'] }).ok, true);
  assert.equal(save({ login_id: '9123456780', name: 'Suresh', pin: '608213', lang: 'hi', role: 'manager', email: 'suresh@example.com', property_ids: ['ap-suite'] }).ok, true);
  const tok = (id, pin) => env.api({ action: 'f.st.login', login_id: id, pin }).token;
  return { env, ft, st: tok('9876543210', '470215'), other: tok('9876543211', '470216'), mgr: tok('9123456780', '608213') };
}

test('caretaker asks for an item; founder approves, orders, caretaker receives; email on each new request', async () => {
  const { env, ft, st, other, mgr } = await ready();
  const home = env.api({ action: 'f.st.home', token: st });
  assert.ok(home.supplies, 'home screen carries the supplies block');
  assert.deepEqual([home.supplies.owed, home.supplies.pending, home.supplies.requests.length], [0, 0, 0]);
  assert.ok(home.supplies.villas.length >= 2);
  assert.equal(env.api({ action: 'f.st.sup.request', token: st, item: '', qty: 1 }).code, 'item');
  assert.equal(env.api({ action: 'f.st.sup.request', token: st, item: 'Phenyl', qty: 0 }).code, 'qty');
  assert.equal(env.api({ action: 'f.st.sup.request', token: other, item: 'Mop', qty: 1, property_id: 'ap-suite' }).code, 'villa', 'only his own villas');
  const mails0 = env.mails.length;
  const r = env.api({ action: 'f.st.sup.request', token: st, item: 'फिनाइल / Phenyl <b>', qty: 2, unit: 'bottle', urgency: 'today', property_id: 'ap-suite', note: 'खत्म हो गया', client_id: 'r1' });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.req.item, 'फिनाइल / Phenyl b', 'no markup kept');
  assert.equal(r.req.status, 'requested');
  assert.equal(env.api({ action: 'f.st.sup.request', token: st, item: 'फिनाइल / Phenyl', qty: 2, client_id: 'r1' }).duplicate, true, 'a second tap saves nothing new');
  assert.equal(env.mails.length, mails0 + 1);
  assert.match(env.mails.at(-1).subject, /URGENT · Supply request: फिनाइल \/ Phenyl b × 2 bottle/);
  assert.equal(env.api({ action: 'f.st.sup.request', token: mgr, item: 'Mop', qty: 1 }).code, 'not_found', 'the surveillance login has no supplies');
  assert.equal(env.api({ action: 'f.st.home', token: other }).supplies.requests.length, 0, 'another villa\'s caretaker does not see it');

  const fl = env.api({ action: 'f.sup.list', token: ft });
  assert.equal(fl.ok, true, fl.error);
  assert.equal(fl.rows.length, 1); assert.equal(fl.rows[0].kind, 'request');
  assert.equal(env.api({ action: 'f.sup.act', token: ft, req_id: r.req.req_id, act: 'reject' }).ok, false, 'a no needs a reason');
  assert.equal(env.api({ action: 'f.sup.act', token: ft, req_id: r.req.req_id, act: 'approve' }).row.status, 'approved');
  assert.equal(env.api({ action: 'f.st.sup.cancel', token: st, req_id: r.req.req_id }).code, 'state', 'cannot cancel after the owner acted');
  const o = env.api({ action: 'f.sup.act', token: ft, req_id: r.req.req_id, act: 'ordered', order_ref: 'Blinkit', expected: '2026-10-18' });
  assert.equal(o.row.status, 'ordered'); assert.equal(o.row.order_ref, 'Blinkit'); assert.equal(o.row.expected, '2026-10-18');
  const rc = env.api({ action: 'f.st.sup.received', token: st, req_id: r.req.req_id });
  assert.equal(rc.ok, true, rc.error); assert.equal(rc.req.status, 'delivered');
  assert.equal(rc.supplies.requests[0].status, 'delivered');
  const log = env.api({ action: 'f.sup.list', token: ft }).rows[0].log.map(x => x.what);
  assert.deepEqual(log, ['requested', 'approve', 'ordered', 'received']);
  // cancel while still requested
  const r2 = env.api({ action: 'f.st.sup.request', token: st, item: 'Broom', qty: 1, property_id: 'ap-suite' });
  assert.equal(env.api({ action: 'f.st.sup.cancel', token: st, req_id: r2.req.req_id }).req.status, 'cancelled');
});

test('bill claim with photo → founder approves less with a reason → reimbursed and added to Expenses; balance owed follows', async () => {
  const { env, ft, st, other, mgr } = await ready();
  assert.equal(env.api({ action: 'f.st.sup.claim', token: st, amount: 120, item: 'Colin', image: '' }).code, 'image', 'a bill photo is needed');
  assert.equal(env.api({ action: 'f.st.sup.claim', token: st, amount: 0, item: 'Colin', image: JPEG }).code, 'amount');
  assert.equal(env.api({ action: 'f.st.sup.claim', token: st, amount: 120, item: 'Colin', image: JPEG, paid_on: '2099-01-01' }).code, 'date');
  // a request he is told to buy himself, then claimed
  const rq = env.api({ action: 'f.st.sup.request', token: st, item: 'Colin', qty: 1, property_id: 'ap-suite' }).req;
  assert.equal(env.api({ action: 'f.sup.act', token: ft, req_id: rq.req_id, act: 'approve_buy' }).row.status, 'approved_buy');
  const filesBefore = env.files.size, mails0 = env.mails.length;
  const c = env.api({ action: 'f.st.sup.claim', token: st, amount: 150, item: 'Colin glass cleaner', shop: 'Gupta Kirana', property_id: 'ap-suite', image: 'data:image/jpeg;base64,' + JPEG, source: 'gallery', age: 30, name: 'IMG_1.jpg', size: 2000, link_req: rq.req_id, client_id: 'c1' });
  assert.equal(c.ok, true, c.error);
  assert.equal(env.files.size, filesBefore + 1, 'bill photo saved in Drive');
  assert.ok(!JSON.stringify(c).includes(String([...env.files.keys()].at(-1)) + '"'), 'no Drive file id reaches the phone');
  assert.equal(c.req.has_bill, true);
  assert.equal(c.supplies.pending, 150); assert.equal(c.supplies.owed, 0);
  assert.equal(c.supplies.requests.find(x => x.req_id === rq.req_id).status, 'delivered', 'the linked request is closed');
  assert.equal(env.mails.length, mails0 + 1); assert.match(env.mails.at(-1).subject, /Bill claim ₹150: Colin glass cleaner/);
  assert.equal(env.api({ action: 'f.st.sup.claim', token: st, amount: 150, item: 'Colin glass cleaner', image: JPEG, client_id: 'c1' }).duplicate, true);
  // the same picture again is flagged for the founder
  const c2 = env.api({ action: 'f.st.sup.claim', token: st, amount: 150, item: 'again', image: JPEG });
  assert.match(env.api({ action: 'f.sup.list', token: ft }).rows.find(x => x.req_id === c2.req.req_id).flags, /same_bill/);
  assert.equal(env.api({ action: 'f.sup.act', token: ft, req_id: c2.req.req_id, act: 'reject', note: 'Same bill twice' }).row.status, 'rejected');
  // claims are personal
  assert.equal(env.api({ action: 'f.st.home', token: other }).supplies.claims.length, 0);
  assert.equal(env.api({ action: 'f.st.sup.img', token: other, req_id: c.req.req_id }).code, 'not_found');
  assert.match(env.api({ action: 'f.st.sup.img', token: st, req_id: c.req.req_id }).image, /^data:image\/jpeg;base64,/);
  assert.equal(env.api({ action: 'f.st.sup.claim', token: mgr, amount: 10, item: 'x', image: JPEG }).code, 'not_found');
  // founder
  const img = env.api({ action: 'f.sup.img', token: ft, req_id: c.req.req_id });
  assert.equal(img.ok, true, img.error); assert.ok(env.tab('Audit').some(a => a.action === 'staff_claim_view'));
  assert.equal(env.api({ action: 'f.sup.act', token: ft, req_id: c.req.req_id, act: 'reimburse', method: 'UPI' }).ok, false, 'approve first');
  assert.equal(env.api({ action: 'f.sup.act', token: ft, req_id: c.req.req_id, act: 'approve', amount: 200 }).ok, false, 'not more than the bill');
  assert.equal(env.api({ action: 'f.sup.act', token: ft, req_id: c.req.req_id, act: 'approve', amount: 120 }).ok, false, 'less needs a reason');
  assert.equal(env.api({ action: 'f.sup.act', token: ft, req_id: c.req.req_id, act: 'approve', amount: 120, note: '₹30 was his tea' }).row.approved_amount, 120);
  const h = env.api({ action: 'f.st.home', token: st }).supplies;
  assert.deepEqual([h.owed, h.pending], [120, 0]);
  assert.equal(h.claims.find(x => x.req_id === c.req.req_id).founder_note, '₹30 was his tea');
  const fl = env.api({ action: 'f.sup.list', token: ft });
  assert.deepEqual(fl.owed.map(x => [x.name, x.owed]), [['Mahesh', 120]]);
  assert.equal(env.api({ action: 'f.sup.act', token: ft, req_id: c.req.req_id, act: 'reimburse' }).ok, false, 'how he was paid back is needed');
  const rb = env.api({ action: 'f.sup.act', token: ft, req_id: c.req.req_id, act: 'reimburse', method: 'UPI', ref: '1234', add_expense: true, category: 'housekeeping' });
  assert.equal(rb.ok, true, rb.error); assert.equal(rb.row.status, 'reimbursed'); assert.match(rb.row.expense_id, /^EXP-/);
  const exp = env.tab('Expenses').find(e => e.expense_id === rb.row.expense_id);
  assert.equal(Number(exp.amount), 120); assert.equal(exp.category, 'housekeeping'); assert.equal(exp.property_id, 'ap-suite');
  const h2 = env.api({ action: 'f.st.home', token: st }).supplies;
  assert.deepEqual([h2.owed, h2.paid], [0, 120]);
  assert.equal(env.api({ action: 'f.sup.act', token: ft, req_id: c.req.req_id, act: 'reopen' }).ok, false, 'a paid claim is not reopened here');
});

test('only the founder acts; a viewer sees the list', async () => {
  const { env, ft, st } = await ready();
  const r = env.api({ action: 'f.st.sup.request', token: st, item: 'Bulb', qty: 3, property_id: 'ap-suite' });
  env.setUserRole('viewer');
  assert.equal(env.api({ action: 'f.sup.list', token: ft }).ok, true);
  assert.equal(env.api({ action: 'f.sup.act', token: ft, req_id: r.req.req_id, act: 'approve' }).ok, false);
  assert.equal(env.api({ action: 'f.sup.img', token: ft, req_id: 'x' }).ok, false);
});
