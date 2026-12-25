/**
 * AP Villas Founder OS · KYC & monthly pay for staff (back end: docs/founder-os/FoKyc.gs; staff app: staff/profile.js).
 * Lives in People & HR → Staff app → "KYC & monthly pay" (a sub-tab of staff-admin.js).
 *   - Each staff login: how they sign in (PIN set, or a one-time first sign-in code waiting), KYC status and steps.
 *     Open a KYC to see the Aadhaar card (as uploaded), the family contact, when the agreement was accepted and the signature,
 *     the signed PDF; mark it verified or send it back with a note he sees in his app.
 *   - Monthly pay: record each payout you made (month, amount, date, UPI / bank / cash, reference, proof screenshot). The caretaker
 *     sees every payout and its proof in his app. Optionally the same step adds the salary payment in People & HR (and its expense).
 *   - The caretaker agreement (staff/kyc-agreement.js), and what makes it hold up.
 * Nothing here pays anyone: it records payments you already made.
 */
(function () {
  'use strict';
  var U = window.FoUI; if (!U) return;
  var esc = U.esc, $ = U.$, $$ = U.$$, inr = U.inr, dm = U.dm, when = U.when, toast = U.toast;
  var X = { data: null, at: 0 };
  var KST = { '': ['not started', 'fo-badge--muted'], in_progress: ['started, not finished', 'fo-badge--warn'], submitted: ['submitted · check it', 'fo-badge--bad'], verified: ['verified', 'fo-badge--ok'], redo: ['sent back to him', 'fo-badge--warn'] };
  var REL = { father: 'Father', mother: 'Mother', wife: 'Wife', husband: 'Husband', brother: 'Brother', sister: 'Sister', son: 'Son', daughter: 'Daughter', other: 'Other' };
  function S() { return U.S || {}; }
  function founder() { return S().user && S().user.role === 'founder'; }
  function badge(t, cls) { return '<span class="fo-badge' + (cls ? ' ' + cls : '') + '">' + esc(t) + '</span>'; }
  function card(title, sub, body, tools) { return '<div class="fo-card"><h3>' + esc(title) + (sub ? ' <small>' + esc(sub) + '</small>' : '') + (tools ? '<span class="fo-card__tools">' + tools + '</span>' : '') + '</h3>' + body + '</div>'; }
  function table(head, rows, empty, num) {
    num = num || [];
    if (!rows.length) return '<div class="fo-empty">' + esc(empty) + '</div>';
    return '<div class="fo-tablewrap"><table class="fo-table"><thead><tr>' + head.map(function (h, i) { return '<th' + (num.indexOf(i) >= 0 ? ' class="num"' : '') + '>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr>' + r.map(function (c, i) { return '<td' + (num.indexOf(i) >= 0 ? ' class="num"' : '') + '>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  }
  function head(title, sub) { return '<div class="fo-drawer__head"><div><h2 class="serif" style="font-size:24px">' + esc(title) + '</h2>' + (sub ? '<div class="fo-hint">' + esc(sub) + '</div>' : '') + '</div><button class="fo-iconbtn" data-close aria-label="Close">' + U.icon('x') + '</button></div>'; }
  function need(j) { return j && j.error === 'Unknown action.' ? 'This needs the Founder OS server update (FoKyc.gs).' : (j && j.error) || 'Something went wrong.'; }
  function month(p) { var m = /^(\d{4})-(\d{2})$/.exec(p || ''); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, 1)).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : (p || ''); }
  function today() { return U.today ? U.today() : new Date(Date.now() + 330 * 6e4).toISOString().slice(0, 10); }
  function lastMonth() { var d = new Date(Date.parse(today() + 'T00:00:00Z')); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); }
  function fetchData() { return U.api('f.kyc.list', {}).then(function (j) { if (!j.ok) throw new Error(need(j)); X.data = j; X.at = Date.now(); return j; }); }
  function reload(body) { X.data = null; view(body); }

  function view(body) {
    body.innerHTML = '<div class="fo-loading"><div class="fo-spin"></div></div>';
    (X.data && Date.now() - X.at < 60000 ? Promise.resolve(X.data) : fetchData()).then(function (d) { draw(body, d); },
      function (e) { body.innerHTML = '<div class="fo-card"><b>Could not load KYC and pay.</b><p class="fo-hint">' + esc(e.message) + '</p></div>'; });
  }
  function signIn(s) {
    if (s.status !== 'active') return badge('turned off', 'fo-badge--muted');
    if (s.setup_until) return badge('code waiting · until ' + when(s.setup_until), 'fo-badge--warn');
    return s.pin_set ? badge('PIN set', 'fo-badge--ok') : badge('no PIN yet', 'fo-badge--bad');
  }
  function steps(k) {
    var a = [[k.has_front && (k.front_type === 'application/pdf' || k.has_back), 'Aadhaar'], [k.family || k.has_family, 'family'], [!!k.agreed_at, 'agreement'], [!!k.signed_at, 'signature']];
    return a.map(function (x) { return '<span style="margin-right:8px;color:' + (x[0] ? 'var(--ok,#1E7A4B)' : '#999') + '">' + (x[0] ? '✓' : '○') + ' ' + esc(x[1]) + '</span>'; }).join('');
  }
  function draw(body, d) {
    var f = founder(), staff = d.staff.filter(function (s) { return s.status === 'active' || s.payouts.length || s.kyc.status; });
    var mon = lastMonth(), paidMon = 0; staff.forEach(function (s) { s.payouts.forEach(function (p) { if (p.status !== 'void' && p.period === mon) paidMon += p.amount; }); });
    var check = staff.filter(function (s) { return s.kyc.status === 'submitted'; }).length;
    var pays = []; d.staff.forEach(function (s) { s.payouts.forEach(function (p) { pays.push(Object.assign({ name: s.name, login_id: s.login_id }, p)); }); });
    pays.sort(function (a, b) { return String(b.paid_on).localeCompare(String(a.paid_on)); });
    body.innerHTML = '<div class="fo-grid fo-grid--kpi">' + [['Staff logins', String(staff.length)], ['KYC verified', staff.filter(function (s) { return s.kyc.status === 'verified'; }).length + ' / ' + staff.length], ['KYC to check', String(check)], ['Pay recorded for ' + month(mon), inr(paidMon)]]
      .map(function (k) { return '<div class="fo-card"><div class="fo-kpi__label">' + esc(k[0]) + '</div><div class="fo-kpi__value">' + esc(k[1]) + '</div></div>'; }).join('') + '</div>' +
      card('Staff KYC', 'Aadhaar card, a family contact, the agreement tick and a signature, done by the staff member in the app (Profile → Complete your KYC)', table(['Name', 'Signs in with', 'KYC', 'Steps', ''], staff.map(function (s) {
        var st = KST[s.kyc.status || ''] || [s.kyc.status, ''];
        return ['<b>' + esc(s.name) + '</b><div class="fo-hint">' + (s.role === 'manager' ? 'Chief Surveillance Officer' : 'Caretaker') + (s.login_id ? ' · ' + esc(s.login_id) : '') + '</div>', signIn(s),
          badge(st[0], st[1]) + (s.kyc.review_note ? '<div class="fo-hint">You: ' + esc(s.kyc.review_note) + '</div>' : ''), steps(s.kyc),
          (f && s.status === 'active' && s.login_id ? '<button class="btn btn--sm" data-code="' + esc(s.login_id) + '">' + (s.pin_set ? 'New sign-in code' : 'First sign-in code') + '</button> ' : '') +
          (f && s.kyc.status ? '<button class="btn btn--sm' + (s.kyc.status === 'submitted' ? ' btn--primary' : '') + '" data-open="' + esc(s.login_id) + '">Open KYC</button>' : '')];
      }), 'No staff logins yet. Add one in Logins & settings.') +
      '<p class="fo-hint">A first sign-in code lets the staff member choose his own PIN: he opens /staff/, taps "First time? Make your PIN", types his mobile number, the 8-digit code and a new PIN. The code works once and for 72 hours; tell it to him in person or on a call. A new code also works when someone forgets the PIN.</p>') +
      card('Monthly pay', 'payouts you made, with proof; the caretaker sees each one in his app (Profile → My pay)', (f ? '<div class="fo-toolbar"><button class="btn btn--primary" id="kp-add">+ Record a payout</button></div>' : '') +
        table(['Month', 'Staff', 'Amount', 'Paid on', 'How', 'Proof', 'Salary record', ''], pays.map(function (p) {
          var v = p.status === 'void';
          return [esc(month(p.period)), esc(p.name), (v ? '<s>' + esc(inr(p.amount)) + '</s>' : '<b>' + esc(inr(p.amount)) + '</b>'), esc(dm(p.paid_on)), esc(p.mode + (p.ref ? ' · ' + p.ref : '')) + (p.note ? '<div class="fo-hint">' + esc(p.note) + '</div>' : ''),
            p.has_proof && f ? '<button class="btn btn--sm" data-proof="' + esc(p.payout_id) + '">View</button>' : (p.has_proof ? 'yes' : '—'),
            p.pay_id ? badge('in People & HR', 'fo-badge--ok') : '—', v ? badge('removed: ' + (p.void_reason || ''), 'fo-badge--muted') : (f ? '<button class="btn btn--sm" data-void="' + esc(p.payout_id) + '">Wrong entry</button>' : '')];
        }), 'No payouts recorded yet.', [2]) +
        '<p class="fo-hint">Recording a payout pays nothing: pay him first (UPI, bank or cash), then record it here with the screenshot. If his login is linked to a team member in People & HR, tick "also add to salary records" so Finance gets the expense once; do not add the same salary again there.</p>') +
      card('Caretaker agreement', 'version ' + d.agreement.version + ' · Hindi + English · draft for a lawyer to check', '<p class="fo-hint">Staff accept it with one tick box (with a "पढ़ें / Read" link that opens the full text) and sign on the screen. Each acceptance saves the version, its fingerprint (SHA-256), the time and the signature, plus a signed PDF in his private KYC folder.</p>' +
        '<div class="fo-toolbar"><button class="btn" id="ka-read">Read the agreement</button></div>' +
        '<p class="fo-hint">To make it stronger: have a lawyer check the text; for a legally recognised e-signature use Aadhaar eSign through a licensed provider (an OTP on his Aadhaar-linked mobile); or print the signed PDF on e-stamp paper and both sign in front of a notary (he must be there in person). A staff agreement does not need renewing every 11 months (that is a rental practice); it says both sides review it once a year.</p>');
    $$('[data-code]', body).forEach(function (b) { b.onclick = function () { makeCode(b.dataset.code, body); }; });
    $$('[data-open]', body).forEach(function (b) { b.onclick = function () { openKyc(d.staff.filter(function (s) { return s.login_id === b.dataset.open; })[0], body); }; });
    $$('[data-proof]', body).forEach(function (b) { b.onclick = function () { fileView({ payout_id: b.dataset.proof }, 'Payment proof'); }; });
    $$('[data-void]', body).forEach(function (b) { b.onclick = function () { voidPay(pays.filter(function (p) { return p.payout_id === b.dataset.void; })[0], body); }; });
    var add = $('#kp-add', body); if (add) add.onclick = function () { payForm(d, body); };
    $('#ka-read', body).onclick = readAgreement;
  }

  function makeCode(id, body) {
    var s = (X.data.staff || []).filter(function (x) { return x.login_id === id; })[0] || {};
    if (s.pin_set && !confirm('Make a new sign-in code for ' + s.name + '? His current PIN keeps working until he uses the code to choose a new one.')) return;
    U.api('f.kyc.setup', { login_id: id }).then(function (j) { if (!j.ok) return toast(need(j), true); showCode(j, s.name); reload(body); });
  }
  /** Shows a first sign-in code once (also used by the login form in staff-admin.js). */
  function showCode(j, name) {
    U.drawer(head('Sign-in code for ' + (name || 'staff'), 'Shown only now. It works once, until ' + when(j.until) + '.') +
      '<div style="text-align:center;margin:18px 0"><div style="font:700 40px/1.2 ui-monospace,monospace;letter-spacing:6px;color:var(--green,#1F4D3A)">' + esc(String(j.code).replace(/(\d{4})(\d{4})/, '$1 $2')) + '</div></div>' +
      '<ol class="fo-hint" style="line-height:1.7"><li>Tell him this code in person or on a call (not in a group).</li><li>On his phone he opens www.apvillasandresorts.in/staff/ and taps <b>पहली बार? अपना PIN बनाएँ</b> (First time? Make your PIN).</li><li>He types his mobile number, this code and a PIN only he knows. He is signed in at once.</li></ol>');
  }
  function fileView(args, title) {
    var p = U.drawer(head(title, '') + '<div id="kf-v" class="fo-loading"><div class="fo-spin"></div></div>');
    U.api('f.kyc.file', args).then(function (j) {
      var b = $('#kf-v', p); if (!b) return; b.className = '';
      if (!j.ok) { b.innerHTML = '<p class="fo-hint">' + esc(need(j)) + '</p>'; return; }
      if (/^data:application\/pdf/.test(j.data)) {
        var url = j.data; try { var bin = atob(j.data.split(',')[1]), arr = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i); url = URL.createObjectURL(new Blob([arr], { type: 'application/pdf' })); } catch (e) {}
        b.innerHTML = '<iframe src="' + url + '" style="width:100%;height:70vh;border:1px solid #ddd;border-radius:8px"></iframe><div class="fo-toolbar"><a class="btn" href="' + url + '" download="' + esc(title.replace(/\W+/g, '-')) + '.pdf">Download PDF</a></div>';
      } else b.innerHTML = '<img src="' + j.data + '" alt="" style="max-width:100%;border-radius:8px;display:block;margin:auto">';
    });
  }
  function openKyc(s, body) {
    if (!s) return; var k = s.kyc, fam = k.family || {}, st = KST[k.status || ''] || [k.status, ''];
    var p = U.drawer(head('KYC · ' + s.name, (s.role === 'manager' ? 'Chief Surveillance Officer' : 'Caretaker') + ' · ' + s.login_id) +
      '<p>' + badge(st[0], st[1]) + (k.reviewed_at ? ' <span class="fo-hint">checked ' + esc(when(k.reviewed_at)) + '</span>' : '') + '</p>' +
      table(['', ''], [
        ['Aadhaar card', (k.has_front ? '<button class="btn btn--sm" data-f="front">' + (k.front_type === 'application/pdf' ? 'e-Aadhaar PDF' : 'Front') + '</button> ' : 'not added ') + (k.has_back ? '<button class="btn btn--sm" data-f="back">Back</button>' : '')],
        ['Family contact', fam.name ? esc(fam.name) + ' · ' + esc(REL[fam.relation] || fam.relation) + ' · <a href="tel:' + esc(fam.phone) + '">' + esc(fam.phone) + '</a>' : 'not added'],
        ['Agreement', k.agreed_at ? 'accepted ' + esc(when(k.agreed_at)) + ' · ' + esc(k.agree_version) + (k.agree_version !== k.current_version ? ' ' + badge('older version', 'fo-badge--warn') : '') : 'not accepted'],
        ['Signature', k.signed_at ? esc(k.sign_name) + ' · ' + esc(when(k.signed_at)) + ' <button class="btn btn--sm" data-f="sign">View</button>' : 'not signed'],
        ['Signed copy', k.has_pdf ? '<button class="btn btn--sm" data-f="pdf">Open PDF</button>' : (k.signed_at ? 'the PDF could not be made; the signature and record are saved' : '—')],
        ['Phone used', esc(k.device || '—')],
      ].map(function (r) { return ['<b>' + esc(r[0]) + '</b>', r[1]]; }), '') +
      '<p class="fo-hint">The Aadhaar files are kept as he uploaded them, in the private Drive folder "AP Villas Staff KYC" (never shared, no link made). Only you (founder role) can open them here; each view is logged.</p>' +
      (k.status === 'submitted' || k.status === 'verified' ? '<label class="fo-field full">Note for him if you send it back (he sees it in the app)<input id="kk-note" maxlength="300"></label><div class="fo-toolbar">' +
        (k.status === 'submitted' ? '<button class="btn btn--primary" id="kk-ok">Mark verified</button> ' : '') + '<button class="btn" id="kk-redo">Send back to fix</button></div>' : '') +
      (k.log && k.log.length ? '<h4 style="margin:14px 0 6px">History</h4>' + table(['When', 'What', 'By'], k.log.slice().reverse().map(function (l) { return [esc(when(l.at)), esc(l.what), esc(String(l.by || '').replace(/^staff:\d+\s*/, ''))]; }), '') : ''));
    $$('[data-f]', p).forEach(function (b) { b.onclick = function () { fileView({ login_id: s.login_id, which: b.dataset.f }, s.name + ' · ' + b.textContent); }; });
    function act(a) {
      U.api('f.kyc.review', { login_id: s.login_id, act: a, note: ($('#kk-note', p) || {}).value || '' }).then(function (j) { if (!j.ok) return toast(need(j), true); toast(a === 'verify' ? 'KYC verified' : 'Sent back to him'); p.parentNode.remove(); reload(body); });
    }
    var ok = $('#kk-ok', p); if (ok) ok.onclick = function () { act('verify'); };
    var rd = $('#kk-redo', p); if (rd) rd.onclick = function () { act('redo'); };
  }
  /** Reads a picked proof: a picture becomes a JPEG (max 1600 px); a PDF goes as it is (under 2 MB). */
  function readProof(file) {
    return new Promise(function (res, rej) {
      if (file.type === 'application/pdf') { if (file.size > 2000000) return rej(new Error('The PDF is over 2 MB.')); var fr = new FileReader(); fr.onload = function () { res(String(fr.result)); }; fr.onerror = function () { rej(new Error('Could not read the file.')); }; fr.readAsDataURL(file); return; }
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () { var sc = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * sc); c.height = Math.round(im.naturalHeight * sc); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.85)); };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('Could not read the picture.')); };
      im.src = url;
    });
  }
  function payForm(d, body) {
    var list = d.staff.filter(function (s) { return s.status === 'active' && s.login_id; }), proof = '';
    var p = U.drawer(head('Record a payout', 'A payment you already made. The caretaker sees it, with the proof, in his app.') +
      '<div class="fo-form"><label class="fo-field">Staff member' + U.sel('kp-who', list.map(function (s) { return [s.login_id, s.name + (s.emp_name ? ' (team: ' + s.emp_name + ')' : '')]; }), list[0] ? list[0].login_id : '') + '</label>' +
      '<label class="fo-field">Pay for the month<input id="kp-m" type="month" value="' + lastMonth() + '" max="' + today().slice(0, 7) + '"></label>' +
      '<label class="fo-field">Amount (₹)<input id="kp-a" type="number" inputmode="decimal" min="1"></label>' +
      '<label class="fo-field">Date you paid<input id="kp-d" type="date" value="' + today() + '" max="' + today() + '"></label>' +
      '<label class="fo-field">How you paid' + U.sel('kp-mode', [['upi', 'UPI'], ['bank', 'Bank transfer'], ['cash', 'Cash']], 'upi') + '</label>' +
      '<label class="fo-field">Reference (UTR / transaction ID)<input id="kp-r" maxlength="60"></label>' +
      '<label class="fo-field full">Note he can read (optional, e.g. "includes ₹500 Diwali bonus")<input id="kp-n" maxlength="200"></label>' +
      '<label class="fo-field full">Proof: payment screenshot or bank receipt (needed for UPI / bank)<input id="kp-f" type="file" accept="image/*,application/pdf"></label>' +
      '<div class="fo-field full" id="kp-prev" hidden></div>' +
      '<label class="fo-field full" id="kp-sal-w" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="kp-sal" checked> Also add to his salary records in People &amp; HR (books the expense in Finance once)</label></div>' +
      '<div class="fo-toolbar"><button class="btn btn--primary" id="kp-go">Save payout</button></div><p class="fo-hint">Recording pays nothing. Pay him first, then save it here.</p>');
    var who = $('#kp-who', p);
    function sync() {
      var s = list.filter(function (x) { return x.login_id === who.value; })[0] || {}, w = $('#kp-sal-w', p);
      w.style.display = s.emp_id ? 'flex' : 'none'; $('#kp-sal', p).checked = !!s.emp_id;
      if (s.salary && s.salary.amount && !$('#kp-a', p).value) $('#kp-a', p).value = s.salary.amount;
    }
    if (who) { who.onchange = function () { $('#kp-a', p).value = ''; sync(); }; sync(); }
    $('#kp-f', p).onchange = function () {
      var f = this.files && this.files[0], pv = $('#kp-prev', p); if (!f) return;
      readProof(f).then(function (data) { proof = data; pv.hidden = false; pv.innerHTML = /^data:application\/pdf/.test(data) ? '<span class="fo-hint">PDF attached (' + esc(f.name) + ')</span>' : '<img src="' + data + '" alt="" style="max-height:220px;border-radius:8px">'; }, function (e) { toast(e.message, true); });
    };
    $('#kp-go', p).onclick = function () {
      var btn = this; btn.disabled = true;
      U.api('f.kyc.payout.save', { payout: { login_id: who ? who.value : '', period: $('#kp-m', p).value, amount: $('#kp-a', p).value, paid_on: $('#kp-d', p).value, mode: $('#kp-mode', p).value, ref: $('#kp-r', p).value, note: $('#kp-n', p).value,
        proof: proof, add_salary: $('#kp-sal-w', p).style.display !== 'none' && $('#kp-sal', p).checked } }).then(function (j) {
        btn.disabled = false; if (!j.ok) return toast(need(j), true);
        toast('Payout saved' + (j.payout.pay_id ? ' · added to salary records' : '')); p.parentNode.remove(); reload(body);
      });
    };
  }
  function voidPay(pay, body) {
    if (!pay) return;
    var reason = prompt('Why is this payout record wrong? (' + month(pay.period) + ' · ' + inr(pay.amount) + ' · ' + pay.name + ')\nIt disappears from his app' + (pay.pay_id ? ', and its salary record and expense are removed.' : '.'));
    if (!reason) return;
    U.api('f.kyc.payout.void', { payout_id: pay.payout_id, reason: reason }).then(function (j) { if (!j.ok) return toast(need(j), true); toast('Removed'); reload(body); });
  }
  function readAgreement() {
    var A = window.StaffAgreement; if (!A) return toast('The agreement file did not load (/staff/kyc-agreement.js).', true);
    var sect = function (arr) { return arr.map(function (t, i) { return i === 0 ? '<h3 style="margin:16px 0 8px">' + esc(t) + '</h3>' : '<p style="line-height:1.6">' + esc(t) + '</p>'; }).join(''); };
    U.drawer(head('Caretaker agreement', A.version + ' · draft for a lawyer to check · not legal advice') + sect(A.en) + '<hr>' + sect(A.hi));
  }

  window.FoStaffKyc = { view: view, showCode: showCode };
})();
