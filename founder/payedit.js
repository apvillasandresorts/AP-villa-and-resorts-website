/**
 * AP Villas Founder OS · Fix payments (back end: docs/founder-os/FoPayEdit.gs).
 * Opened from a booking: change or remove any payment or refund row, add a missing one, correct the booking amount, see the new
 * Collected and Balance before saving, write why, and email the guest the corrected summary (preview first, or a test to yourself,
 * or skip the email for this change). Every change is kept in the change log on the same sheet.
 */
(function () {
  'use strict';
  var U = window.FoUI; if (!U) return;
  var S = U.S, esc = U.esc, $ = U.$, $$ = U.$$, inr = U.inr, dmy = U.dmy, when = U.when, toast = U.toast;
  var METHODS = ['UPI', 'Cash', 'Bank transfer', 'Card', 'Razorpay', 'OTA payout', 'Other'];
  var ACT = { edit: 'Changed', remove: 'Removed', add: 'Added', booking_gross_amount: 'Booking amount', booking_discount: 'Discount' };
  function num(v) { var x = Number(String(v == null ? '' : v).replace(/[₹,\s]/g, '')); return isFinite(x) ? x : 0; }
  function has(v) { return String(v == null ? '' : v).replace(/[₹,\s]/g, '') !== '' && isFinite(Number(String(v).replace(/[₹,\s]/g, ''))); }
  function money(v) { return v == null ? '—' : (v < -0.5 ? '−' : '') + inr(Math.abs(v)); }
  function who(c) { var m = String(c || '').match(/^staff:\d+\s*(.*)$/); return m ? (m[1] || 'Staff') + ' (staff app)' : c === 'schedule' || c === 'system' ? 'e-check-in sync' : String(c || '').split('@')[0]; }
  function sheet(html, cls) { var p = U.drawer(html); if (cls) p.classList.add(cls); return p; }
  function today() { return U.today(); }
  function mailBox(email, left) {
    return '<div class="fo-card pe-mail"><h3>Email the guest</h3>' +
      (email ? '<label class="pe-radio"><input type="radio" name="pe-notify" value="guest" checked> Send the corrected details to <b>' + esc(email) + '</b></label>' :
        '<p class="fo-hint">This guest has no email address on the booking, so no email can go. Add it with Edit booking if you have it.</p>') +
      '<label class="pe-radio"><input type="radio" name="pe-notify" value="none"' + (email ? '' : ' checked') + '> Don\'t email the guest for this change</label>' +
      '<label class="fo-field full" style="margin-top:8px">Note in the email (optional)<textarea id="pe-note" rows="2" maxlength="600" placeholder="For example: Sorry, the amount on your check-in form was entered wrongly."></textarea></label>' +
      '<div class="fo-toolbar"><button class="btn btn--sm" id="pe-preview">Preview the email</button><button class="btn btn--sm" id="pe-test">Send a test to me</button></div>' +
      (left != null && left < 5 ? '<p class="fo-hint">Google allows ' + left + ' more emails from this account today.</p>' : '') + '</div>';
  }
  function preview(payload) {
    var body = Object.assign({ mode: 'preview' }, payload);
    return U.api('f.booking.mail', body).then(function (j) {
      if (!j.ok) return toast(j.error === 'Unknown action.' ? 'Needs the Founder OS server update (FoPayEdit.gs).' : j.error, true);
      var d = document.createElement('div'); d.className = 'fo-drawer pe-preview';
      d.innerHTML = '<div class="fo-drawer__panel" role="dialog" aria-modal="true" aria-label="Email preview"><div class="fo-drawer__head"><div><h2 class="serif" style="font-size:20px">Email preview</h2><div class="fo-hint">To: ' + esc(j.to || 'no guest email') + '<br>Subject: ' + esc(j.subject) + '</div></div><button class="fo-iconbtn" data-close aria-label="Close">' + U.icon('x') + '</button></div>' +
        '<iframe class="pe-frame" title="Email preview" sandbox=""></iframe><p class="fo-hint">Nothing is sent from this preview.</p></div>';
      document.body.appendChild(d); $('iframe', d).srcdoc = j.html;
      d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('[data-close]')) d.remove(); });
    });
  }
  function sendTest(payload, btn) {
    btn.disabled = true;
    U.api('f.booking.mail', { booking_id: payload.booking_id, mode: 'me', note: payload.note }).then(function (j) {
      btn.disabled = false; if (!j.ok) return toast(j.error, true); toast('Test sent to ' + j.email.to + ' (saved figures, not your unsaved changes)', false, 6000);
    });
  }

  // ---------------------------------------------------------------- fix payments ----------------
  function open(b, focus) {
    var p = sheet('<div class="fo-drawer__head"><div><h2 class="serif" style="font-size:24px">Fix payments</h2><div class="fo-hint">' + esc(b.guest_name || 'Guest') + ' · ' + esc(b.booking_id) + '</div></div><button class="fo-iconbtn" data-close aria-label="Close">' + U.icon('x') + '</button></div><div id="pe-body" class="fo-hint">Loading…</div>');
    U.api('f.payment.list', { booking_id: b.booking_id }).then(function (j) {
      if (!j.ok) { $('#pe-body', p).innerHTML = '<div class="fo-note">' + esc(j.error === 'Unknown action.' ? 'This needs the Founder OS server update: add FoPayEdit.gs to Apps Script and deploy a new version.' : j.error) + '</div>'; return; }
      draw(p, b, j, focus);
    }).catch(function (e) { $('#pe-body', p).innerHTML = '<div class="fo-note">' + esc(e.message) + '</div>'; });
  }
  function draw(p, b, j, focus) {
    var X = { rows: j.payments.map(function (x) { return { id: x.payment_id, o: x, type: x.type, amount: String(num(x.amount)), date: String(x.date || '').slice(0, 10), method: x.method || '', reference: x.reference || '', remove: false }; }), adds: [] };
    var body = $('#pe-body', p); body.className = '';
    body.innerHTML =
      '<div class="pe-sum" id="pe-sum"></div>' +
      '<div class="fo-card"><h3>Booking amount <small>what the guest pays</small></h3><div class="fo-form">' +
        '<label class="fo-field">Booking amount ₹<input id="pe-gross" type="number" min="0" step="1" inputmode="numeric" value="' + esc(has(j.booking.gross_amount) ? num(j.booking.gross_amount) : '') + '"></label>' +
        '<label class="fo-field">Discount ₹<input id="pe-disc" type="number" min="0" step="1" inputmode="numeric" value="' + esc(has(j.booking.discount) ? num(j.booking.discount) : '') + '"></label></div></div>' +
      '<div class="fo-card"><h3>Payments and refunds <small>change any figure, or remove a wrong row</small></h3><div id="pe-rows"></div>' +
        '<div class="fo-toolbar"><button class="btn btn--sm" id="pe-addpay">+ Add a missing payment</button><button class="btn btn--sm" id="pe-addref">+ Add a refund</button></div></div>' +
      (j.issues.length ? '<div class="fo-card"><h3>Open payment issues</h3><ul class="pe-issues">' + j.issues.map(function (i) { return '<li>' + esc(i.detail) + '</li>'; }).join('') + '</ul><label class="pe-radio"><input type="checkbox" id="pe-resolve" checked> Mark these resolved when I save</label></div>' : '') +
      '<label class="fo-field full">Why (kept in the change log)<input class="fo-input" id="pe-reason" maxlength="300" placeholder="For example: guest typed ₹1,23,500 instead of ₹12,350"></label>' +
      mailBox(j.guest_email, j.mail_left) +
      '<div class="fo-msg" id="pe-msg" role="alert"></div><div class="fo-toolbar pe-save"><button class="btn btn--primary" id="pe-save">Save changes</button><button class="btn" data-close>Cancel</button></div>' +
      '<h3 style="margin:22px 0 8px">Change log</h3><div id="pe-log"></div>';

    function rowHtml(r, i, isNew) {
      var key = (isNew ? 'a' : 'r') + i, label = (r.type === 'refund' ? 'Refund' : 'Payment');
      var meta = isNew ? 'new' : (dmy(r.o.date) + ' · by ' + esc(who(r.o.created_by)) + (r.o.origin === 'echeckin' ? ' · from the guest\'s check-in form' : ''));
      var staff = !isNew && /^staff:/.test(r.o.created_by || '') ? '<div class="fo-hint">Recorded by the caretaker in the staff app. The staff app\'s own record keeps the first amount.</div>' : '';
      return '<div class="pe-row' + (r.remove ? ' is-removed' : '') + (isNew ? ' is-new' : '') + '" data-key="' + key + '">' +
        '<div class="pe-row__head"><span class="fo-badge ' + (r.type === 'refund' ? 'fo-badge--warn' : 'fo-badge--ok') + '">' + label + '</span><small>' + meta + '</small>' +
        '<button type="button" class="btn btn--sm pe-x" data-act="' + (isNew ? 'drop' : r.remove ? 'undo' : 'remove') + '">' + (isNew ? 'Discard' : r.remove ? 'Undo remove' : 'Remove') + '</button></div>' +
        (r.remove ? '<div class="pe-row__gone">' + inr(num(r.amount)) + ' will be removed. A full copy is kept in Deleted records.</div>' :
        '<div class="fo-form pe-row__form"><label class="fo-field">Amount ₹<input data-f="amount" type="number" min="1" step="1" inputmode="numeric" value="' + esc(r.amount) + '"></label>' +
        '<label class="fo-field">Date<input data-f="date" type="date" value="' + esc(r.date) + '"></label>' +
        '<label class="fo-field">Method<select data-f="method">' + METHODS.concat(r.method && METHODS.indexOf(r.method) < 0 ? [r.method] : []).map(function (m) { return '<option' + (m === r.method ? ' selected' : '') + '>' + esc(m) + '</option>'; }).join('') + '</select></label>' +
        '<label class="fo-field">Reference<input data-f="reference" maxlength="80" value="' + esc(r.reference) + '"></label></div>' + staff) + '</div>';
    }
    function rowsDraw() {
      $('#pe-rows', p).innerHTML = (X.rows.length || X.adds.length ? '' : '<p class="fo-hint">No payments recorded.</p>') + X.rows.map(function (r, i) { return rowHtml(r, i, false); }).join('') + X.adds.map(function (r, i) { return rowHtml(r, i, true); }).join('');
      $$('.pe-row', p).forEach(function (el) {
        var k = el.dataset.key, r = k[0] === 'a' ? X.adds[+k.slice(1)] : X.rows[+k.slice(1)];
        $$('[data-f]', el).forEach(function (inp) { inp.addEventListener('input', function () { r[inp.dataset.f] = inp.value; el.classList.toggle('is-changed', k[0] === 'r' && changed(r)); sum(); }); });
        $('.pe-x', el).onclick = function () {
          var a = this.dataset.act;
          if (a === 'drop') X.adds.splice(+k.slice(1), 1); else r.remove = a === 'remove';
          rowsDraw(); sum();
        };
        if (k[0] === 'r' && changed(r)) el.classList.add('is-changed');
      });
    }
    function changed(r) { return r.remove || num(r.amount) !== num(r.o.amount) || r.date !== String(r.o.date || '').slice(0, 10) || r.method !== (r.o.method || '') || r.reference !== (r.o.reference || ''); }
    function payload() {
      var out = { booking_id: b.booking_id, sig: j.sig, changes: [], adds: [] };
      X.rows.forEach(function (r) { if (!changed(r)) return; out.changes.push(r.remove ? { payment_id: r.id, remove: true } : { payment_id: r.id, amount: r.amount, date: r.date, method: r.method, reference: r.reference }); });
      X.adds.forEach(function (r) { out.adds.push({ type: r.type, amount: r.amount, date: r.date, method: r.method, reference: r.reference }); });
      var g = $('#pe-gross', p).value, d = $('#pe-disc', p).value;
      var g0 = has(j.booking.gross_amount) ? String(num(j.booking.gross_amount)) : '';
      if ((g === '' ? '' : String(num(g))) !== g0) out.gross_amount = g;
      if (num(d) !== num(j.booking.discount)) out.discount = d;
      out.note = $('#pe-note', p).value.trim(); out.reason = $('#pe-reason', p).value.trim();
      var n = $('input[name=pe-notify]:checked', p); out.notify = n ? n.value : 'none';
      var rs = $('#pe-resolve', p); out.resolve = !!(rs && rs.checked);
      return out;
    }
    function sum() {
      var live = X.rows.filter(function (r) { return !r.remove; }).concat(X.adds);
      var paid = live.filter(function (r) { return r.type === 'payment'; }).reduce(function (s, r) { return s + num(r.amount); }, 0), ref = live.filter(function (r) { return r.type === 'refund'; }).reduce(function (s, r) { return s + num(r.amount); }, 0);
      var g = $('#pe-gross', p).value, dead = j.booking.status === 'cancelled' || j.booking.status === 'no_show';
      var due = dead ? j.state.due : (g === '' ? null : num(g) - num($('#pe-disc', p).value)), bal = due == null ? null : due - paid + ref, c0 = j.state.collected, b0 = j.state.balance;
      var cell = function (label, a, z, warn) { return '<div class="pe-sum__c' + (warn ? ' is-warn' : '') + '"><small>' + label + '</small><b>' + money(z) + '</b>' + (Math.abs((a == null ? 0 : a) - (z == null ? 0 : z)) > 0.5 || (a == null) !== (z == null) ? '<s>' + money(a) + '</s>' : '') + '</div>'; };
      $('#pe-sum', p).innerHTML = cell('Booking amount', j.state.due, due) + cell('Collected', c0, paid - ref) + cell('Balance', b0, bal, bal != null && bal < -0.5);
      var pl = payload(), any = pl.changes.length || pl.adds.length || pl.gross_amount !== undefined || pl.discount !== undefined;
      $('#pe-save', p).disabled = !any;
      $('#pe-save', p).textContent = !any ? 'No changes yet' : pl.notify === 'guest' ? 'Save and email the guest' : 'Save changes';
    }
    function blank(type) { X.adds.push({ type: type, amount: '', date: today(), method: 'UPI', reference: '', o: {} }); rowsDraw(); sum(); var last = $$('.pe-row.is-new [data-f=amount]', p).pop(); if (last) last.focus(); }
    function logDraw() {
      var groups = {}, order = [];
      j.edits.forEach(function (e) { if (!groups[e.group_id]) { groups[e.group_id] = []; order.push(e.group_id); } groups[e.group_id].push(e); });
      var line = function (e) {
        var a = e.before_json ? JSON.parse(e.before_json) : null, z = e.after_json ? JSON.parse(e.after_json) : null, o = z || a || {};
        if (/^booking_/.test(e.action)) { var k = e.action.slice(8); return ACT[e.action] + ' ' + money(has(a[k]) ? num(a[k]) : null) + ' → ' + money(has(z[k]) ? num(z[k]) : null); }
        var t = (o.type === 'refund' ? 'refund' : 'payment') + ' ' + inr(num(o.amount));
        if (e.action === 'edit') { var d = []; ['amount', 'date', 'method', 'reference'].forEach(function (k) { if (String(a[k]) !== String(z[k])) d.push(k + ' ' + (k === 'amount' ? inr(num(a[k])) + ' → ' + inr(num(z[k])) : (a[k] || '∅') + ' → ' + (z[k] || '∅'))); }); return 'Changed ' + (a.type === 'refund' ? 'refund' : 'payment') + ': ' + d.join(', '); }
        return ACT[e.action] + ' ' + t + (o.date ? ' (' + dmy(o.date) + ', ' + (o.method || '') + ')' : '');
      };
      $('#pe-log', p).innerHTML = order.length ? '<ul class="fo-timeline">' + order.map(function (g) {
        var es = groups[g], e0 = es[0];
        return '<li><b>Collected ' + money(num(e0.collected_before)) + ' → ' + money(num(e0.collected_after)) + '</b><br>' + es.map(function (e) { return esc(line(e)); }).join('<br>') + (e0.reason ? '<br><i>' + esc(e0.reason) + '</i>' : '') +
          '<small>' + when(e0.ts) + ' · ' + esc(String(e0.by || '').split('@')[0]) + ' · email: ' + esc(e0.email || 'not sent') + '</small></li>';
      }).join('') + '</ul>' : '<p class="fo-hint">No changes yet. Each fix you save is listed here with who made it, when, the figures before and after, and why.</p>';
    }
    rowsDraw(); sum(); logDraw();
    if (focus) { var el = $('[data-key="r' + X.rows.map(function (r) { return r.id; }).indexOf(focus) + '"] [data-f=amount]', p); if (el) { el.focus(); el.select(); } }
    ['#pe-gross', '#pe-disc'].forEach(function (s) { $(s, p).addEventListener('input', sum); });
    $$('input[name=pe-notify]', p).forEach(function (r) { r.addEventListener('change', sum); });
    $('#pe-addpay', p).onclick = function () { blank('payment'); };
    $('#pe-addref', p).onclick = function () { blank('refund'); };
    $('#pe-preview', p).onclick = function () { var pl = payload(); preview({ booking_id: b.booking_id, note: pl.note, changes: pl.changes, adds: pl.adds, gross_amount: pl.gross_amount, discount: pl.discount }); };
    $('#pe-test', p).onclick = function () { sendTest(payload(), this); };
    $('#pe-save', p).onclick = function () {
      var btn = this, pl = payload(), msg = $('#pe-msg', p);
      if (pl.notify === 'guest' && !confirm('Save these changes and email the corrected details to ' + j.guest_email + '?')) return;
      btn.disabled = true; msg.textContent = 'Saving…';
      U.api('f.payment.fix', pl).then(function (r) {
        if (!r.ok) { btn.disabled = false; msg.textContent = r.error; return; }
        var e = r.email || {};
        toast('Saved. Collected ' + money(r.before.collected) + ' → ' + money(r.after.collected) + (e.status === 'sent' ? '. Email sent to ' + e.to : pl.notify === 'guest' ? '. The email did not go: ' + (e.error || e.status) : ''), pl.notify === 'guest' && e.status !== 'sent', 7000);
        p.parentNode.remove(); U.load(true).then(function () { U.openBooking(b.booking_id); });
      }).catch(function (err) { btn.disabled = false; msg.textContent = err.message; });
    };
  }

  // ---------------------------------------------------------------- email only (after Edit booking, or any time) ----------------
  function mail(b) {
    var p = sheet('<div class="fo-drawer__head"><div><h2 class="serif" style="font-size:24px">Email the guest</h2><div class="fo-hint">' + esc(b.guest_name || 'Guest') + ' · ' + esc(b.booking_id) + '</div></div><button class="fo-iconbtn" data-close aria-label="Close">' + U.icon('x') + '</button></div><div id="pe-body" class="fo-hint">Loading…</div>');
    U.api('f.payment.list', { booking_id: b.booking_id }).then(function (j) {
      var body = $('#pe-body', p);
      if (!j.ok) { body.innerHTML = '<div class="fo-note">' + esc(j.error === 'Unknown action.' ? 'This needs the Founder OS server update: add FoPayEdit.gs to Apps Script and deploy a new version.' : j.error) + '</div>'; return; }
      body.className = '';
      body.innerHTML = '<p>Sends the guest the booking\'s current details: villa, dates, guests, booking amount, what they have paid and the balance. Use it after you change a booking.</p>' +
        '<div class="pe-sum">' + ['Booking amount', 'Collected', 'Balance'].map(function (l, i) { var v = [j.state.due, j.state.collected, j.state.balance][i]; return '<div class="pe-sum__c' + (i === 2 && v != null && v < -0.5 ? ' is-warn' : '') + '"><small>' + l + '</small><b>' + money(v) + '</b></div>'; }).join('') + '</div>' +
        (j.guest_email ? '<p>To: <b>' + esc(j.guest_email) + '</b></p>' : '<div class="fo-note">This guest has no email address on the booking.</div>') +
        '<label class="fo-field full">Note in the email (optional)<textarea id="pe-note" rows="3" maxlength="600"></textarea></label>' +
        '<div class="fo-msg" id="pe-msg" role="alert"></div><div class="fo-toolbar"><button class="btn btn--primary" id="pe-send"' + (j.guest_email ? '' : ' disabled') + '>Send to the guest</button><button class="btn" id="pe-preview">Preview</button><button class="btn" id="pe-test">Send a test to me</button></div>';
      var note = function () { return $('#pe-note', p).value.trim(); };
      $('#pe-preview', p).onclick = function () { preview({ booking_id: b.booking_id, note: note() }); };
      $('#pe-test', p).onclick = function () { sendTest({ booking_id: b.booking_id, note: note() }, this); };
      $('#pe-send', p).onclick = function () {
        var btn = this; if (!confirm('Email the updated booking details to ' + j.guest_email + '?')) return;
        btn.disabled = true; $('#pe-msg', p).textContent = 'Sending…';
        U.api('f.booking.mail', { booking_id: b.booking_id, mode: 'guest', note: note() }).then(function (r) {
          if (!r.ok) { btn.disabled = false; $('#pe-msg', p).textContent = r.error; return; }
          toast('Sent to ' + r.email.to); p.parentNode.remove(); U.openBooking(b.booking_id);
        });
      };
    });
  }

  window.FoPayEdit = { open: open, mail: mail };
})();
