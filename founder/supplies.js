/**
 * AP Villas Founder OS · Supplies & bill claims from the caretaker (back end: docs/founder-os/FoSupplies.gs; staff app: staff/supplies.js).
 * Lives in People & HR → Staff app → "Supplies & bill claims" (a sub-tab of staff-admin.js).
 *   - Supply requests: approve (you order it, or he buys it and claims the bill), say no with a reason, mark ordered (where, expected day), delivered.
 *   - Bill claims: open the bill photo, approve the full amount or less (with a reason), say no, mark paid back (UPI / cash / bank)
 *     and, in the same step, add it to Expenses. Running balance owed to each staff member.
 * Nothing here pays or orders anything: each button only records what you did.
 */
(function () {
  'use strict';
  var U = window.FoUI; if (!U) return;
  var esc = U.esc, $ = U.$, $$ = U.$$, inr = U.inr, dm = U.dm, when = U.when, toast = U.toast;
  var X = { data: null, at: 0 };
  var UNITS = { pcs: '', bottle: 'bottle', litre: 'litre', kg: 'kg', packet: 'packet', box: 'box', roll: 'roll', set: 'set' };
  var REQ_ST = { requested: ['waiting for you', 'fo-badge--warn'], approved: ['approved · you order', ''], approved_buy: ['approved · he buys', ''], ordered: ['ordered', ''], delivered: ['delivered', 'fo-badge--ok'], rejected: ['declined', 'fo-badge--muted'], cancelled: ['taken back', 'fo-badge--muted'] };
  var CLM_ST = { submitted: ['to check', 'fo-badge--warn'], approved: ['approved · to pay back', 'fo-badge--bad'], reimbursed: ['paid back', 'fo-badge--ok'], rejected: ['declined', 'fo-badge--muted'] };
  var URG = { normal: 'when possible', soon: '2–3 days', today: 'today · urgent' };
  function founder() { return S().user && S().user.role === 'founder'; }
  function manager() { return S().user && (S().user.role === 'founder' || S().user.role === 'manager'); }
  function S() { return U.S || {}; }
  function badge(t, cls) { return '<span class="fo-badge' + (cls ? ' ' + cls : '') + '">' + esc(t) + '</span>'; }
  function card(title, sub, body) { return '<div class="fo-card"><h3>' + esc(title) + (sub ? ' <small>' + esc(sub) + '</small>' : '') + '</h3>' + body + '</div>'; }
  function table(head, rows, empty, num) {
    num = num || [];
    if (!rows.length) return '<div class="fo-empty">' + esc(empty) + '</div>';
    return '<div class="fo-tablewrap"><table class="fo-table"><thead><tr>' + head.map(function (h, i) { return '<th' + (num.indexOf(i) >= 0 ? ' class="num"' : '') + '>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr>' + r.map(function (c, i) { return '<td' + (num.indexOf(i) >= 0 ? ' class="num"' : '') + '>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  }
  function place(r) { return r.property_id && r.property_id !== 'all' ? U.propName(r.property_id) : 'All villas'; }
  function what(r) { return r.item + (r.qty ? ' × ' + r.qty + (UNITS[r.unit] ? ' ' + UNITS[r.unit] : '') : ''); }
  function flagText(f) {
    return String(f || '').split(',').filter(String).map(function (x) {
      return x.indexOf('same_bill') === 0 ? 'same bill photo as ' + x.split(':')[1] : x === 'old_picture' ? 'photo older than 30 days' : x === 'same_amount_same_day' ? 'same amount, same day as another claim' : x.replace(/_/g, ' ');
    });
  }
  function need(j) { return j && j.error === 'Unknown action.' ? 'This needs the Founder OS server update (FoSupplies.gs).' : (j && j.error) || 'Something went wrong.'; }
  function fetchData() { return U.api('f.sup.list', { days: 180 }).then(function (j) { if (!j.ok) throw new Error(need(j)); X.data = j; X.at = Date.now(); return j; }); }

  function view(body) {
    body.innerHTML = '<div class="fo-loading"><div class="fo-spin"></div></div>';
    (X.data && Date.now() - X.at < 60000 ? Promise.resolve(X.data) : fetchData()).then(function (d) { draw(body, d); },
      function (e) { body.innerHTML = '<div class="fo-card"><b>Could not load supplies and bill claims.</b><p class="fo-hint">' + esc(e.message) + '</p></div>'; });
  }
  function draw(body, d) {
    var reqs = d.rows.filter(function (r) { return r.kind === 'request'; }), claims = d.rows.filter(function (r) { return r.kind === 'claim'; });
    var waiting = reqs.filter(function (r) { return r.status === 'requested'; }), onWay = reqs.filter(function (r) { return ['approved', 'approved_buy', 'ordered'].indexOf(r.status) >= 0; });
    var toCheck = claims.filter(function (r) { return r.status === 'submitted'; });
    var t = d.totals || {}, f = founder();
    body.innerHTML = '<div class="fo-grid fo-grid--kpi">' + [['Requests waiting for you', String(waiting.length)], ['Approved, not delivered', String(onWay.length)], ['Bill claims to check', toCheck.length + (t.pending ? ' · ' + inr(t.pending) : '')], ['Owed to staff', inr(t.owed || 0)]]
      .map(function (k) { return '<div class="fo-card"><div class="fo-kpi__label">' + esc(k[0]) + '</div><div class="fo-kpi__value">' + esc(k[1]) + '</div></div>'; }).join('') + '</div>' +
      '<p class="fo-note" style="margin:0 0 12px">Nothing here orders or pays anything. Order the item yourself (Blinkit, Amazon, a local shop) and pay staff back yourself, then record it here so the caretaker sees it in his app. You get an email for every new request and claim.</p>' +
      (d.owed && d.owed.length ? card('Balance owed to staff', 'approved claims not yet paid back, and claims still to check', table(['Staff', 'Approved, to pay back', 'Still to check'], d.owed.map(function (o) { return ['<b>' + esc(o.name) + '</b>', inr(o.owed), inr(o.pending)]; }), '', [1, 2])) : '') +
      card('Supply requests', 'what the caretaker asked for, newest first', table(['Asked', 'Item', 'Villa', 'How soon', 'By', 'Status', ''], reqs.map(function (r) {
        var st = REQ_ST[r.status] || [r.status, ''];
        return [esc(when(r.created_at)), '<b>' + esc(what(r)) + '</b>' + (r.note ? '<div class="fo-hint">' + esc(r.note) + '</div>' : ''), esc(place(r)), r.urgency === 'today' ? badge(URG.today, 'fo-badge--bad') : esc(URG[r.urgency] || ''), esc(r.staff_name || ''),
          badge(st[0], st[1]) + (r.order_ref ? '<div class="fo-hint">' + esc(r.order_ref) + (r.expected ? ' · expected ' + esc(dm(r.expected)) : '') + '</div>' : '') + (r.founder_note ? '<div class="fo-hint">You: ' + esc(r.founder_note) + '</div>' : ''),
          f ? reqButtons(r) : ''];
      }), 'No supply requests yet. The caretaker asks from the staff app (Today → Supplies & bills).')) +
      card('Bill claims', 'bills the caretaker paid himself for the property', table(['Submitted', 'For', 'Villa', 'Paid on', 'Amount', 'By', 'Bill', 'Status', ''], claims.map(function (r) {
        var st = CLM_ST[r.status] || [r.status, ''], fl = flagText(r.flags);
        return [esc(when(r.created_at)), '<b>' + esc(r.item) + '</b>' + (r.shop ? '<div class="fo-hint">' + esc(r.shop) + '</div>' : '') + (r.note ? '<div class="fo-hint">' + esc(r.note) + '</div>' : ''), esc(place(r)), esc(dm(r.paid_on)),
          inr(r.amount) + (r.approved_amount !== '' && Number(r.approved_amount) !== Number(r.amount) ? '<div class="fo-hint">approved ' + inr(r.approved_amount) + '</div>' : ''), esc(r.staff_name || ''),
          (r.has_bill && manager() ? '<button class="btn btn--sm" data-sbill="' + esc(r.req_id) + '">View bill</button>' : '') + (fl.length ? '<div>' + fl.map(function (x) { return badge(x, 'fo-badge--warn'); }).join(' ') + '</div>' : ''),
          badge(st[0], st[1]) + (r.reimbursed_at ? '<div class="fo-hint">' + esc(r.reimbursed_method + ' · ' + dm(String(r.reimbursed_at).slice(0, 10)) + (r.expense_id ? ' · in Expenses' : '')) + '</div>' : '') + (r.founder_note ? '<div class="fo-hint">You: ' + esc(r.founder_note) + '</div>' : ''),
          f ? claimButtons(r) : ''];
      }), 'No bill claims yet. The caretaker adds them from the staff app with a photo of the bill.', [4])) +
      (f ? '' : '<p class="fo-hint">Only the founder can approve, order and mark paid back.</p>');
    wire(body);
  }
  function b(label, act, id, primary) { return '<button class="btn btn--sm' + (primary ? ' btn--primary' : '') + '" data-sact="' + act + '" data-sid="' + esc(id) + '">' + esc(label) + '</button> '; }
  function reqButtons(r) {
    if (r.status === 'requested') return b('Approve · I order', 'approve', r.req_id, true) + b('Approve · he buys', 'approve_buy', r.req_id) + b('Ordered…', 'ordered', r.req_id) + b('Say no…', 'reject', r.req_id);
    if (r.status === 'approved' || r.status === 'approved_buy') return b('Ordered…', 'ordered', r.req_id, r.status === 'approved') + b('Delivered', 'delivered', r.req_id) + b('Say no…', 'reject', r.req_id);
    if (r.status === 'ordered') return b('Delivered', 'delivered', r.req_id, true);
    return b('Reopen', 'reopen', r.req_id);
  }
  function claimButtons(r) {
    if (r.status === 'submitted') return b('Approve', 'approve', r.req_id, true) + b('Approve less…', 'approve_less', r.req_id) + b('Say no…', 'reject', r.req_id);
    if (r.status === 'approved') return b('Mark paid back…', 'reimburse', r.req_id, true) + b('Undo approval', 'reopen', r.req_id);
    if (r.status === 'rejected') return b('Reopen', 'reopen', r.req_id);
    return '';
  }
  function row(id) { return X.data.rows.filter(function (r) { return r.req_id === id; })[0]; }
  function send(args, msg, body) {
    U.api('f.sup.act', args).then(function (j) {
      if (!j.ok) return toast(need(j), true);
      toast(msg); X.at = 0; view(body);
    });
  }
  function wire(body) {
    $$('[data-sbill]', body).forEach(function (x) { x.onclick = function () { billView(row(x.dataset.sbill)); }; });
    $$('[data-sact]', body).forEach(function (x) {
      x.onclick = function () {
        var r = row(x.dataset.sid), a = x.dataset.sact, id = r.req_id;
        if (a === 'reject') { var n = prompt('Why not? The caretaker sees this in his app.', ''); if (!n) return; return send({ req_id: id, act: 'reject', note: n }, 'Declined', body); }
        if (a === 'ordered') return orderForm(r, body);
        if (a === 'reimburse') return payBackForm(r, body);
        if (a === 'approve_less') {
          var amt = prompt('Approve how much? (bill: ' + inr(r.amount) + ')', String(r.amount)); if (amt === null) return;
          var why = Number(amt) < Number(r.amount) ? prompt('Why less than the bill? The caretaker sees this.', '') : ''; if (why === null) return;
          return send({ req_id: id, act: 'approve', amount: Number(amt), note: why || '' }, 'Approved ' + inr(amt), body);
        }
        if (r.kind === 'claim' && a === 'approve' && !confirm('Approve ' + inr(r.amount) + ' for ' + r.item + ' (' + (r.staff_name || 'staff') + ')? You still pay him back yourself.')) return;
        send({ req_id: id, act: a }, { approve: 'Approved', approve_buy: 'Approved: he buys it and claims the bill', delivered: 'Marked delivered', reopen: 'Reopened' }[a] || 'Saved', body);
      };
    });
  }
  function orderForm(r, body) {
    var p = U.drawer('<div class="fo-drawer__head"><div><h2 class="serif" style="font-size:24px">Mark ordered</h2><div class="fo-hint">' + esc(what(r) + ' · ' + place(r)) + '</div></div><button class="fo-iconbtn" data-close aria-label="Close">' + U.icon('x') + '</button></div>' +
      '<div class="fo-form"><label class="fo-field">Where / order number (optional)<input id="so-ref" maxlength="80" placeholder="e.g. Blinkit, Amazon #402-…, Gupta Kirana"></label>' +
      '<label class="fo-field">Expected on (optional)<input id="so-exp" type="date"></label>' +
      '<label class="fo-field full">Note for the caretaker (optional)<input id="so-note" maxlength="300"></label></div>' +
      '<div class="fo-toolbar"><button class="btn btn--primary" id="so-go">Save</button></div><p class="fo-hint">This only records that you ordered it. The caretaker sees it in his app and taps "received" when it arrives.</p>');
    $('#so-go', p).onclick = function () { var args = { req_id: r.req_id, act: 'ordered', order_ref: $('#so-ref', p).value, expected: $('#so-exp', p).value, note: $('#so-note', p).value }; p.parentNode.remove(); send(args, 'Marked ordered', body); };
  }
  function payBackForm(r, body) {
    var cats = (window.FoInsights && window.FoInsights.EXPENSE_CATEGORIES) || [['housekeeping', 'Housekeeping'], ['guest_supplies', 'Guest supplies & toiletries'], ['repairs', 'Repairs'], ['maintenance', 'Maintenance'], ['other', 'Other operating costs']];
    var guess = /bulb|बल्ब|electric|बिजली|plumb|मिस्त्री|repair/i.test(r.item) ? 'repairs' : /soap|साबुन|toilet|टॉयलेट|shampoo|tooth|towel/i.test(r.item) ? 'guest_supplies' : 'housekeeping';
    var p = U.drawer('<div class="fo-drawer__head"><div><h2 class="serif" style="font-size:24px">Paid back ' + esc(inr(r.approved_amount)) + '</h2><div class="fo-hint">' + esc(r.item + ' · ' + (r.staff_name || 'staff') + ' · paid ' + dm(r.paid_on)) + '</div></div><button class="fo-iconbtn" data-close aria-label="Close">' + U.icon('x') + '</button></div>' +
      '<div class="fo-note" style="margin-bottom:12px">Record this after you have paid him (this button does not send money).</div>' +
      '<div class="fo-form"><label class="fo-field">How you paid him' + U.sel('sp-m', [['UPI', 'UPI'], ['Cash', 'Cash'], ['Bank', 'Bank transfer']], 'UPI') + '</label>' +
      '<label class="fo-field">Reference (optional)<input id="sp-ref" maxlength="60" placeholder="UPI ref / note"></label>' +
      '<label class="fo-field">Date paid back<input id="sp-date" type="date" value="' + esc(U.today ? U.today() : '') + '"></label>' +
      '<label class="fo-field full" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="sp-exp" checked style="width:auto"> Also add ' + esc(inr(r.approved_amount)) + ' to Expenses (' + esc(place(r)) + ')</label>' +
      '<label class="fo-field">Expense category' + U.sel('sp-cat', cats.map(function (c) { return [c[0], c[1]]; }), guess) + '</label></div>' +
      '<div class="fo-toolbar"><button class="btn btn--primary" id="sp-go">Save</button></div>');
    $('#sp-go', p).onclick = function () {
      var args = { req_id: r.req_id, act: 'reimburse', method: $('#sp-m', p).value, ref: $('#sp-ref', p).value, paid_date: $('#sp-date', p).value, add_expense: $('#sp-exp', p).checked, category: $('#sp-cat', p).value };
      p.parentNode.remove(); send(args, 'Recorded as paid back' + (args.add_expense ? ' and added to Expenses' : ''), body);
    };
  }
  function billView(r) {
    var pan = U.drawer('<div class="fo-drawer__head"><div><h2 class="serif" style="font-size:24px">Bill · ' + esc(inr(r.amount)) + '</h2><div class="fo-hint">' + esc(r.item + (r.shop ? ' · ' + r.shop : '') + ' · paid ' + dm(r.paid_on) + ' · ' + (r.staff_name || '') + ' · ' + (r.source === 'camera' ? 'photo taken in the app' : 'picked from his gallery')) + '</div></div><button class="fo-iconbtn" data-close aria-label="Close">' + U.icon('x') + '</button></div>' +
      '<div class="fo-note" style="margin-bottom:10px">Check that the shop, date and amount on the bill match the claim.' + (flagText(r.flags).length ? ' <b>Check: ' + esc(flagText(r.flags).join(', ')) + '.</b>' : '') + '</div><div id="sb-img"><div class="fo-loading"><div class="fo-spin"></div></div></div>');
    U.api('f.sup.img', { req_id: r.req_id }).then(function (j) {
      var box = $('#sb-img', pan); if (!box) return;
      box.innerHTML = j.ok ? '<a href="https://drive.google.com/file/d/' + encodeURIComponent(j.file_id || '') + '/view" target="_blank" rel="noopener" title="Open in Drive (private)"><img src="' + j.image + '" alt="Bill photo" style="max-width:100%;max-height:75vh;border-radius:10px;display:block;margin:0 auto"></a>' : '<div class="fo-empty">' + esc(need(j)) + '</div>';
    });
  }

  window.FoSupplies = { view: view };
})();
