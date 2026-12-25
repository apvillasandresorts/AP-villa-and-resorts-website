/**
 * AP Villas Founder OS · Staff & housekeeping (back end: docs/founder-os/FoStaff.gs, staff app: /staff/).
 * Today's cleaning board with each photo's AI check and Approve / Redo, bills made by staff (open the same PDF the guest got),
 * what staff did (arrivals, departures, money collected), and staff logins (mobile number + a PIN you type) with settings.
 */
(function () {
  'use strict';
  var U = window.FoUI, S = U.S;
  var esc = U.esc, $ = U.$, $$ = U.$$, inr = U.inr, dm = U.dm, when = U.when, toast = U.toast;
  var AREA = { room: 'Room', bathroom: 'Bathroom', kitchen: 'Kitchen', other: 'Other', unknown: 'Not known' };
  var ACT = { staff_arrived: 'Guest arrived', staff_left: 'Guest left', staff_arrived_undo: 'Arrival undone', staff_left_undo: 'Departure undone', payment: 'Collected', staff_bill: 'Bill made', staff_bill_paid: 'Bill paid', staff_note: 'Note', breakfast_menu_sent: 'Breakfast menu sent', breakfast_preparing: 'Breakfast being prepared', breakfast_served: 'Breakfast served', breakfast_cancelled: 'Breakfast cancelled' };
  var X = { data: null, at: 0 };
  function founder() { return S.user && S.user.role === 'founder'; }
  function editor() { return S.user && (S.user.role === 'founder' || S.user.role === 'manager'); }
  function card(title, sub, body, tools) { return '<div class="fo-card"><h3>' + esc(title) + (sub ? ' <small>' + esc(sub) + '</small>' : '') + (tools ? '<span class="fo-card__tools">' + tools + '</span>' : '') + '</h3>' + body + '</div>'; }
  function badge(t, cls) { return '<span class="fo-badge' + (cls ? ' ' + cls : '') + '">' + esc(t) + '</span>'; }
  function table(head, rows, empty, numCols) {
    numCols = numCols || [];
    if (!rows.length) return '<div class="fo-empty">' + esc(empty || 'Nothing yet.') + '</div>';
    return '<div class="fo-tablewrap"><table class="fo-table"><thead><tr>' + head.map(function (h, i) { return '<th' + (numCols.indexOf(i) >= 0 ? ' class="num"' : '') + '>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr>' + r.map(function (c, i) { return '<td' + (numCols.indexOf(i) >= 0 ? ' class="num"' : '') + '>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  }
  function verdict(p) {
    if (p.review === 'ok') return badge('approved', 'fo-badge--ok');
    if (p.review === 'redo') return badge('redo asked', 'fo-badge--bad');
    return p.clean === 'clean' ? badge('clean (AI ' + (p.confidence || '?') + '%)', 'fo-badge--ok') : p.clean === 'not_clean' ? badge('not clean (AI)', 'fo-badge--bad') : p.clean === 'unsure' ? badge('AI unsure', 'fo-badge--warn') : badge('needs your check', 'fo-badge--warn');
  }
  function fetchData(days) {
    return U.api('f.staffadmin.get', { days: days || 14 }).then(function (j) {
      if (!j.ok) throw new Error(j.error === 'Unknown action.' ? 'The staff portal needs the Founder OS server update: paste FoStaff.gs (new file) and the new FoCore.gs into Apps Script, then Deploy → Manage deployments → edit → New version.' : j.error);
      X.data = j; X.at = Date.now(); return j;
    });
  }
  var SUBS = [['inspect', 'Inspections & guest-ready'], ['review', 'Daily review'], ['today', 'Cleaning today'], ['checklist', 'Room checklist'], ['breakfast', 'Breakfast menu'], ['guests', 'Guest reviews & retention'], ['issues', 'Problems'], ['photos', 'Photo history'], ['pays', 'Payments & cash'], ['supplies', 'Supplies & bill claims'], ['bills', 'Staff bills'], ['academy', 'Training & manuals'], ['kyc', 'KYC & monthly pay'], ['activity', 'Staff activity'], ['logins', 'Logins & settings']];
  /** People & HR → Staff app & housekeeping (also #/staffops). Its own sub-tabs, so it can sit inside the HR page. */
  function render(box, sub) {
    if (sub) X.sub = sub; X.sub = X.sub || 'inspect';
    box.innerHTML = '<p class="fo-hint" style="margin:0 0 10px">What your caretakers see and do in the staff app (<a href="/staff/" target="_blank" rel="noopener">/staff/</a>, Hindi first; <a href="/staff/?demo=1" target="_blank" rel="noopener">demo</a>). Give a team member app access from their profile in Team, or under Logins & settings here.</p>' +
      '<div class="fo-tabs" role="tablist">' + SUBS.map(function (t) { return '<button data-sx="' + t[0] + '" class="' + (t[0] === X.sub ? 'is-on' : '') + '">' + esc(t[1]) + '</button>'; }).join('') + '</div><div id="sx"><div class="fo-loading"><div class="fo-spin"></div></div></div>';
    $$('[data-sx]', box).forEach(function (b) { b.onclick = function () { render(box, b.dataset.sx); }; });
    var go = function () { ({ inspect: vInspect, review: vReview, today: vToday, checklist: vChecklist, breakfast: vBreakfast, guests: vGuests, issues: vIssues, photos: vPhotos, pays: vPays, supplies: function (el) { if (window.FoSupplies) window.FoSupplies.view(el); else el.innerHTML = '<div class="fo-empty">Supplies screen not loaded.</div>'; }, bills: vBills, academy: function (el) { if (window.FoStaffAcademy) window.FoStaffAcademy.view(el); else el.innerHTML = '<p class="fo-hint">Needs founder/staff-academy.js.</p>'; }, kyc: function (el) { if (window.FoStaffKyc) window.FoStaffKyc.view(el); else el.innerHTML = '<p class="fo-hint">Needs founder/staff-kyc.js.</p>'; }, activity: vActivity, logins: vLogins }[X.sub] || vInspect)($('#sx', box)); };
    if (X.data && Date.now() - X.at < 60000) go(); else fetchData().then(go, function (e) { $('#sx', box).innerHTML = '<div class="fo-card"><b>Could not load the staff data.</b><p class="fo-hint">' + esc(e.message) + '</p></div>'; });
  }
  function view(page) {
    page.innerHTML = U.hello('Staff app & housekeeping', 'Also in People & HR.') + '<div id="sxbox"></div>';
    render($('#sxbox', page), location.hash.split('/')[2]);
  }
  function ensure() { return X.data && Date.now() - X.at < 60000 ? Promise.resolve(X.data) : fetchData(); }
  function loginOf(e) { var ph = String(e.phone || '').replace(/\D/g, '').slice(-10); return (X.data && X.data.logins || []).filter(function (l) { return (e.emp_id && l.emp_id === e.emp_id) || (ph && l.login_id === ph); })[0]; }
  /** Team table: a staff-app badge per person. */
  function badges(body) {
    ensure().then(function () { $$('[data-sa]', body).forEach(function (s) { var e = (S.data.employees || []).filter(function (x) { return x.emp_id === s.dataset.sa; })[0], l = e && loginOf(e); s.outerHTML = l ? badge(l.status === 'active' && e.status === 'active' ? 'app on' : 'app off', l.status === 'active' && e.status === 'active' ? 'fo-badge--ok' : 'fo-badge--muted') : '<span class="fo-hint">no access</span>'; }); },
      function () { $$('[data-sa]', body).forEach(function (s) { s.textContent = '—'; }); });
  }
  /** A team member's profile: their staff app access with every control, and what they did in the app. */
  function profile(e, box, closeDrawer) {
    if (!box) return;
    box.innerHTML = '<div class="fo-card" style="margin:12px 0"><b>Staff app</b> <span class="fo-hint">loading…</span></div>';
    ensure().then(function (d) {
      var l = loginOf(e), who = function (x) { return String(x || '').indexOf(l ? l.login_id : '~') >= 0 || (l && String(x || '').indexOf(l.name) >= 0); };
      var ph = l ? d.photos.filter(function (p) { return who(p.taken_by); }) : [], bills = l ? d.bills.filter(function (b) { return who(b.created_by); }) : [], acts = l ? d.actions.filter(function (a) { return a.actor === l.name; }) : [];
      var dirty = ph.filter(function (p) { return p.clean === 'not_clean'; }).length, scored = ph.filter(function (p) { return p.score !== '' && p.score != null; });
      box.innerHTML = '<div class="fo-card" style="margin:12px 0"><h3>Staff app ' + (l ? badge(l.status === 'active' && e.status === 'active' ? 'access on' : 'access off', l.status === 'active' && e.status === 'active' ? 'fo-badge--ok' : 'fo-badge--muted') : badge('no access yet', 'fo-badge--muted')) + '</h3>' +
        (l ? U.kv('Login ID', esc(l.login_id)) + U.kv('Email', esc(l.email || 'not set: no daily emails')) + U.kv('Villas', esc(String(l.property_ids || 'all').split(',').map(function (id) { return id === 'all' ? 'All villas' : U.propName(id); }).join(', '))) + U.kv('Language', l.lang === 'en' ? 'English' : 'हिन्दी') + U.kv('Last sign-in', esc(l.last_login ? when(l.last_login) : 'never')) +
          U.kv('Last 14 days', ph.length + ' photos' + (scored.length ? ' · average AI score ' + Math.round(scored.reduce(function (s, p) { return s + Number(p.score); }, 0) / scored.length) : '') + (dirty ? ' · ' + dirty + ' not clean' : '') + ' · ' + bills.length + ' bills · ' + acts.length + ' check-ins, check-outs and payments') +
          (e.status !== 'active' ? '<p class="fo-hint">This person is not active in your team, so the app does not let them in.</p>' : '')
          : '<p class="fo-hint">Give ' + esc(e.name) + ' a login for the staff app: their mobile number and a PIN you choose.</p>') +
        (founder() ? '<div class="fo-toolbar">' + (l ? '<button class="btn btn--primary" id="sa-edit">Edit access, PIN and villas</button><button class="btn" id="sa-out">Sign out their phone</button><button class="btn' + (l.status === 'active' ? ' btn--danger' : '') + '" id="sa-tog">' + (l.status === 'active' ? 'Turn app access off' : 'Turn app access on') + '</button>' : '<button class="btn btn--primary" id="sa-new">Give staff app access</button>') + '</div>' : '') + '</div>';
      var nw = $('#sa-new', box); if (nw) nw.onclick = function () { if (closeDrawer) closeDrawer(); loginForm({}, e); };
      var ed = $('#sa-edit', box); if (ed) ed.onclick = function () { if (closeDrawer) closeDrawer(); loginForm(l, e); };
      var ot = $('#sa-out', box); if (ot) ot.onclick = function () { U.api('f.staffadmin.login.signout', { login_id: l.login_id }).then(function (j) { toast(j.ok ? 'Signed out ' + j.ended + ' phone(s)' : j.error, !j.ok); }); };
      var tg = $('#sa-tog', box); if (tg) tg.onclick = function () { U.api('f.staffadmin.login.save', { login: { login_id: l.login_id, name: l.name, phone: l.phone, emp_id: l.emp_id || e.emp_id, lang: l.lang, property_ids: String(l.property_ids || 'all').split(','), status: l.status === 'active' ? 'disabled' : 'active' } }).then(function (j) { if (!j.ok) return toast(j.error, true); toast('Saved'); fetchData().then(function () { profile(e, box, closeDrawer); }); }); };
    }, function (err) { box.innerHTML = '<div class="fo-card" style="margin:12px 0"><b>Staff app</b><p class="fo-hint">' + esc(err.message) + '</p></div>'; });
  }

  // ---------------------------------------------------------------- guest reviews → relationship & retention ----------------
  var REL = { 'Loyal / VIP': 'fo-badge--ok', Good: 'fo-badge--ok', Watch: 'fo-badge--warn', 'Do not rebook': 'fo-badge--bad' };
  function vGuests(body) {
    var d = X.data, rel = d.relationships || [], revs = d.reviews || [];
    var count = function (l) { return rel.filter(function (x) { return x.label === l; }).length; };
    body.innerHTML = '<div class="fo-grid fo-grid--kpi">' + [['Loyal / VIP', count('Loyal / VIP')], ['Good', count('Good')], ['Watch', count('Watch')], ['Do not rebook', count('Do not rebook')]].map(function (k) { return '<div class="fo-card"><div class="fo-kpi__label">' + esc(k[0]) + '</div><div class="fo-kpi__value">' + k[1] + '</div></div>'; }).join('') + '</div>' +
      card('Relationship and chance to book again', 'score 0–100 from the caretaker\'s reviews, repeat stays, how recent and direct bookings; the chance is an ESTIMATE from these rules, not a measured model', table(['Guest', 'Relationship', 'Score', 'Chance to return', 'Stays', 'Staff rating', 'Why'], rel.slice(0, 300).map(function (x) {
        return ['<b>' + esc(x.name || '—') + '</b>' + (x.city ? ' <small class="fo-hint">' + esc(x.city) + '</small>' : ''), badge(x.label, REL[x.label]), scoreBadge(x.score), esc(x.return_chance + '%'), esc(x.stays + (x.upcoming ? ' + ' + x.upcoming + ' coming' : '')) + (x.last_stay ? '<br><small class="fo-hint">last ' + esc(dm(x.last_stay)) + '</small>' : ''), x.rating !== '' ? '★ ' + esc(x.rating) : '—', '<small>' + esc(x.why || '') + '</small>'];
      }), 'No guests yet.')) +
      card('Reviews from the caretaker', 'filled in at check-out (the caretaker also gets the form by email)', table(['Date', 'Guest', 'Villa', 'Stars', 'Behaviour / room', 'Rules, damage, keys', 'Host again', 'Note'], revs.map(function (r) {
        return [esc(dm(r.checkout)) + (r.checkout_at ? '<br><small class="fo-hint">left ' + esc(String(when(r.checkout_at))) + '</small>' : '') + (r.late_checkout === 'yes' ? ' ' + badge('late check-out', 'fo-badge--warn') : ''), esc(r.guest_name), esc(U.propName(r.property_id)), '★'.repeat(Number(r.rating) || 0), esc((r.behaviour || '—') + ' / ' + (r.room_left || '—')),
          esc([r.rules ? 'broke: ' + r.rules : '', r.damage && r.damage !== 'none' ? r.damage + ' damage' + (r.damage_note ? ' (' + r.damage_note + ')' : '') : '', r.keys === 'no' ? 'keys NOT returned' : '', r.items_left ? 'left: ' + r.items_left : ''].filter(String).join('; ') || 'all fine'),
          badge(r.would_host || '—', r.would_host === 'yes' ? 'fo-badge--ok' : r.would_host === 'no' ? 'fo-badge--bad' : 'fo-badge--muted'), esc(r.note || '')];
      }), 'No reviews yet.'));
  }
  function vIssues(body) {
    var d = X.data, list = d.issues || [];
    body.innerHTML = card('Problems reported by staff', 'repairs, supplies running out, damage the AI saw; you get an email for each; a critical one keeps the villa from guest-ready until you mark it fixed', table(['Reported', 'Place', 'Problem', 'Status', ''], list.map(function (x) {
      var pl = (d.places.filter(function (p) { return p.key === x.place; })[0] || {}).name || x.place;
      return [esc(when(x.created_at)) + '<br><small class="fo-hint">' + esc(String(x.created_by || '').replace(/^staff:\d+\s*/, '')) + '</small>', esc(pl), (x.severity ? badge(x.severity, x.severity === 'critical' || x.severity === 'high' ? 'fo-badge--bad' : x.severity === 'medium' ? 'fo-badge--warn' : 'fo-badge--muted') + ' ' : x.urgent === 'yes' ? badge('urgent', 'fo-badge--bad') + ' ' : '') + (x.category && x.category !== 'other' ? '<small class="fo-hint">' + esc(x.category) + '</small> ' : '') + esc(x.text) + (x.file_id ? ' <a href="https://drive.google.com/file/d/' + encodeURIComponent(x.file_id) + '/view" target="_blank" rel="noopener">photo</a>' : '') + (x.resolution ? '<br><small class="fo-hint">Fix: ' + esc(x.resolution) + '</small>' : ''),
        badge(x.status, x.status === 'fixed' ? 'fo-badge--ok' : 'fo-badge--warn'), editor() ? (x.status === 'fixed' ? '<button class="btn btn--sm" data-reopen="' + esc(x.issue_id) + '">Reopen</button>' : '<button class="btn btn--sm btn--primary" data-fix="' + esc(x.issue_id) + '">Mark fixed</button>') : ''];
    }), 'No problems reported.'));
    $$('[data-fix]', body).forEach(function (b) { b.onclick = function () { var n = prompt('What was done? (optional)', '') ; if (n === null) return; U.api('f.staffadmin.issue.resolve', { issue_id: b.dataset.fix, note: n }).then(function (j) { if (!j.ok) return toast(j.error, true); toast('Marked fixed'); reload(); }); }; });
    $$('[data-reopen]', body).forEach(function (b) { b.onclick = function () { U.api('f.staffadmin.issue.resolve', { issue_id: b.dataset.reopen, status: 'open' }).then(function () { reload(); }); }; });
  }

  // ---------------------------------------------------------------- breakfast menu (guest page /breakfast/, back end FoBreakfast.gs) ----------------
  function vBreakfast(body) {
    var bf = X.data.breakfast;
    if (!bf) { body.innerHTML = card('Breakfast menu', '', '<p class="fo-hint">This needs the Founder OS server update: add the script file FoBreakfast (docs/founder-os/FoBreakfast.gs) and the new FoCore, FoData and FoStaff, then deploy a new version.</p>'); return; }
    var m = JSON.parse(JSON.stringify(bf.menu)), ST = { ordered: ['ordered', 'fo-badge--gold'], preparing: ['being prepared', 'fo-badge--warn'], served: ['served', 'fo-badge--ok'], cancelled: ['cancelled', 'fo-badge--muted'] };
    var nm = function (arr, id) { var x = (arr || []).filter(function (y) { return y.id === id; })[0]; return x ? x.en : id; };
    var desc = function (o) { var p = []; if (o.items.length) p.push(o.items.map(function (id) { return nm(bf.menu.included, id); }).join(', ') + ' × ' + o.members); if (o.tea) p.push('Tea × ' + o.tea); if (o.coffee) p.push('Coffee × ' + o.coffee); o.extras.forEach(function (e) { p.push(e.en + ' × ' + e.qty); }); return p.join(' · '); };
    var orders = table(['Morning', 'Guest', 'Villa', 'Members', 'What they chose', 'Extras ₹', 'Status'], bf.orders.map(function (o) {
      var s = ST[o.status] || [o.status, ''];
      return [esc(dm(o.date)), '<a href="#" data-bko="' + esc(o.booking_id) + '">' + esc(o.guest || o.booking_id) + '</a>', esc(U.propName(o.villa)) + (o.unit ? ' · ' + esc(o.unit) : ''), esc(o.members),
        esc(desc(o)) + (o.note ? '<br><small class="fo-hint">' + esc(o.note) + '</small>' : ''), o.extras_total ? inr(o.extras_total) : '—', badge(s[0], s[1])];
    }), 'No breakfast orders in the last 30 days.', [3, 5]);
    function row(kind, it, i, price) {
      return '<tr><td><input data-bk-k="hi" data-bk-l="' + kind + '" data-i="' + i + '" value="' + esc(it.hi || '') + '" placeholder="हिन्दी" style="width:100%"></td><td><input data-bk-k="en" data-bk-l="' + kind + '" data-i="' + i + '" value="' + esc(it.en || '') + '" placeholder="English" style="width:100%"></td>' +
        (price ? '<td><input data-bk-k="price" data-bk-l="' + kind + '" data-i="' + i + '" type="number" min="0" step="1" value="' + esc(it.price || 0) + '" style="width:84px"></td><td><label><input type="checkbox" data-bk-k="on" data-bk-l="' + kind + '" data-i="' + i + '"' + (it.on !== false ? ' checked' : '') + '> show</label></td>' : '') +
        '<td><button class="btn btn--sm btn--danger" data-bk-del="' + kind + '" data-i="' + i + '">Remove</button></td></tr>';
    }
    function list(kind, title, sub, price) {
      return '<h4 style="margin:16px 0 6px">' + esc(title) + ' <small class="fo-hint">' + esc(sub) + '</small></h4><div class="fo-tablewrap"><table class="fo-table"><thead><tr><th>Hindi</th><th>English</th>' + (price ? '<th>Price ₹</th><th>Guests see it</th>' : '') + '<th></th></tr></thead><tbody>' +
        m[kind].map(function (it, i) { return row(kind, it, i, price); }).join('') + '</tbody></table></div><button class="btn btn--sm" data-bk-add="' + kind + '">+ Add</button>';
    }
    function txt(k, label) { return '<label class="fo-field" style="display:block;margin:8px 0"><span class="fo-hint">' + esc(label) + '</span><input class="fo-input" data-bk-t="' + k + '" value="' + esc(m[k] || '') + '" style="width:100%"></label>'; }
    var editor = founder()
      ? txt('title_hi', 'Page title (Hindi)') + txt('title_en', 'Page title (English)') + txt('included_hi', 'Included items heading (Hindi)') + txt('included_en', 'Included items heading (English)') +
        txt('extras_hi', 'Extra items heading (Hindi)') + txt('extras_en', 'Extra items heading (English)') + txt('note_hi', 'Order-time line guests see (Hindi)') + txt('note_en', 'Order-time line guests see (English)') +
        '<div class="fo-toolbar"><label>Serving starts <input class="fo-input" type="time" data-bk-t="start" value="' + esc(m.start) + '" style="width:auto"></label><label>Orders for a morning close at <input class="fo-input" type="time" data-bk-t="end" value="' + esc(m.end) + '" style="width:auto"></label></div>' +
        list('included', 'Included breakfast', 'made for every member; the guest can untick what they do not want') + list('drinks', 'Drinks', 'tea or coffee, one per member') +
        list('extras', 'Extra items', 'with a price (extra plates, tea, coffee and water bottles to start); untick "Guests see it" to hide one', true) +
        '<div class="fo-toolbar" style="margin-top:14px"><button class="btn btn--primary" id="bk-save">Save menu</button><a class="btn" href="/breakfast/?demo=1" target="_blank" rel="noopener">See the guest page (demo)</a></div>' +
        '<p class="fo-hint">The caretaker sees the extra items total on the order and adds it to the guest\'s bill. A guest can change an order until the caretaker starts making it or the order time ends. Wording here is what guests read: the default does not call the breakfast free or complimentary.</p>'
      : table(['Item', 'Price'], m.included.map(function (x) { return [esc(x.en + ' · ' + x.hi), 'included']; }).concat(m.extras.map(function (x) { return [esc(x.en + ' · ' + x.hi), inr(x.price) + (x.on === false ? ' (hidden)' : '')]; })), 'No items.');
    body.innerHTML = card('Breakfast orders', 'last 30 days; the caretaker marks each one being prepared and served in the staff app; click a guest to open the booking', orders) +
      card('Breakfast menu for guests', 'the caretaker sends each stay its own link from the staff app (Send breakfast menu); the guest picks a morning, members, items and tea or coffee', editor);
    $$('[data-bko]', body).forEach(function (a) { a.onclick = function (e) { e.preventDefault(); U.openBooking(a.dataset.bko); }; });
    if (!founder()) return;
    function sync() {
      $$('[data-bk-t]', body).forEach(function (inp) { m[inp.dataset.bkT] = inp.value; });
      $$('[data-bk-k]', body).forEach(function (inp) { var it = m[inp.dataset.bkL][Number(inp.dataset.i)]; if (!it) return; var k = inp.dataset.bkK; it[k] = k === 'on' ? inp.checked : k === 'price' ? Number(inp.value) || 0 : inp.value; });
    }
    function redraw() { sync(); bf.menu = m; var y = window.scrollY; vBreakfast(body); window.scrollTo(0, y); }
    $$('[data-bk-add]', body).forEach(function (b) { b.onclick = function () { sync(); m[b.dataset.bkAdd].push(b.dataset.bkAdd === 'extras' ? { id: '', en: '', hi: '', price: 0, on: true } : { id: '', en: '', hi: '' }); redraw(); }; });
    $$('[data-bk-del]', body).forEach(function (b) { b.onclick = function () { sync(); m[b.dataset.bkDel].splice(Number(b.dataset.i), 1); redraw(); }; });
    $('#bk-save', body).onclick = function () {
      sync(); var btn = this; btn.disabled = true;
      U.api('f.bf.menu.save', { menu: m }).then(function (j) { btn.disabled = false; if (!j.ok) return toast(j.error === 'Unknown action.' ? 'This needs the Founder OS server update (FoBreakfast.gs).' : j.error, true); bf.menu = j.menu; toast('Breakfast menu saved: guests and the caretaker see it now'); vBreakfast(body); });
    };
  }

  // ---------------------------------------------------------------- room-ready checklist ----------------
  var RULES = [['guest', 'per guest'], ['room', 'per bedroom'], ['bathroom', 'per bathroom'], ['fixed', 'fixed number'], ['check', 'just a tick']];
  function vChecklist(body) {
    var d = X.data, list = (d.settings.checklist || []).map(function (x) { return Object.assign({}, x); });
    function rows() {
      return list.map(function (it, i) {
        return '<tr><td><input data-k="hi" data-i="' + i + '" value="' + esc(it.hi || '') + '" placeholder="हिन्दी" style="width:100%"></td><td><input data-k="en" data-i="' + i + '" value="' + esc(it.en || '') + '" placeholder="English" style="width:100%"></td>' +
          '<td><select data-k="rule" data-i="' + i + '">' + RULES.map(function (r) { return '<option value="' + r[0] + '"' + (it.rule === r[0] ? ' selected' : '') + '>' + esc(r[1]) + '</option>'; }).join('') + '</select></td>' +
          '<td><input data-k="n" data-i="' + i + '" type="number" min="0" max="50" value="' + esc(it.n || 0) + '" style="width:64px"' + (it.rule === 'check' ? ' disabled' : '') + '></td>' +
          '<td style="white-space:nowrap"><button class="btn btn--sm" data-up="' + i + '" aria-label="Move up">↑</button> <button class="btn btn--sm btn--danger" data-del="' + i + '">Remove</button></td></tr>';
      }).join('');
    }
    var stays = (d.stays || []).map(function (s) {
      var left = s.check.items.filter(function (i) { return !i.done; }).map(function (i) { var it = (d.settings.checklist || []).filter(function (x) { return x.id === i.id; })[0] || {}; return (it.en || i.id) + (i.qty ? ' × ' + i.qty : ''); });
      return [esc(dm(s.checkin)) + (s.checkin === d.today ? ' ' + badge('today', 'fo-badge--gold') : ''), esc(s.guest || '—') + ' <small class="fo-hint">' + s.guests + ' guests</small>', esc(U.propName(s.villa)) + (s.unit ? ' · ' + esc(s.unit) : ''),
        badge(s.check.done + '/' + s.check.total, s.check.done >= s.check.total ? 'fo-badge--ok' : s.checkin <= U.M.addDays(d.today, 1) ? 'fo-badge--bad' : 'fo-badge--muted'), esc(left.join(', ') || 'all done')];
    });
    body.innerHTML = card('Room-ready checklist', 'the caretaker ticks this for every stay before the guest arrives; quantities follow the guests, bedrooms and bathrooms',
      (founder() ? '<div class="fo-tablewrap"><table class="fo-table"><thead><tr><th>Hindi (what staff see)</th><th>English</th><th>How many</th><th>Number</th><th></th></tr></thead><tbody id="ck-rows">' + rows() + '</tbody></table></div>' +
        '<div class="fo-toolbar"><button class="btn" id="ck-add">+ Add item</button><button class="btn btn--primary" id="ck-save">Save checklist</button></div><p class="fo-hint">Example: water bottles 2 per guest → 6 bottles for 3 guests. Ticks already made on a stay are kept when you rename an item.</p>'
        : table(['Item', 'How many'], list.map(function (it) { return [esc(it.en) + ' <small class="fo-hint">' + esc(it.hi) + '</small>', esc(it.rule === 'check' ? 'tick' : it.n + ' ' + (RULES.filter(function (r) { return r[0] === it.rule; })[0] || ['', ''])[1])]; }), ''))) +
      card('Next 7 days', 'progress per stay', table(['Check-in', 'Guest', 'Villa', 'Done', 'Still to do'], stays, 'No stays in the next 7 days.'));
    if (!founder()) return;
    function sync() { $$('[data-k]', body).forEach(function (inp) { var it = list[Number(inp.dataset.i)]; if (it) it[inp.dataset.k] = inp.dataset.k === 'n' ? Number(inp.value) || 0 : inp.value; }); }
    function redraw() { $('#ck-rows', body).innerHTML = rows(); wire(); }
    function wire() {
      $$('[data-k="rule"]', body).forEach(function (s) { s.onchange = function () { sync(); redraw(); }; });
      $$('[data-del]', body).forEach(function (b) { b.onclick = function () { sync(); list.splice(Number(b.dataset.del), 1); redraw(); }; });
      $$('[data-up]', body).forEach(function (b) { b.onclick = function () { sync(); var i = Number(b.dataset.up); if (i > 0) { var x = list[i]; list[i] = list[i - 1]; list[i - 1] = x; } redraw(); }; });
    }
    wire();
    $('#ck-add', body).onclick = function () { sync(); list.push({ id: '', hi: '', en: '', rule: 'guest', n: 1 }); redraw(); var last = $$('[data-k="hi"]', body).pop(); if (last) last.focus(); };
    $('#ck-save', body).onclick = function () { sync(); U.api('f.staffadmin.checklist.save', { items: list }).then(function (j) { if (!j.ok) return toast(j.error === 'Unknown action.' ? 'This needs the Founder OS server update (FoStaff.gs).' : j.error, true); toast('Checklist saved: staff see it now'); reload(); }); };
  }
  function reload() { return fetchData().then(function () { U.renderPage(); }); }
  function loginFormFor() { return loginForm.apply(null, arguments); }

  // ---------------------------------------------------------------- daily review (AI) ----------------
  var STATUS = { ready: ['guest-ready', 'fo-badge--ok'], issues: ['needs fixing', 'fo-badge--bad'], missing: ['photos missing', 'fo-badge--warn'], no_photos: ['no photos today', 'fo-badge--bad'], to_check: ['waiting for your check', 'fo-badge--warn'] };
  function scoreBadge(n) { return '<b style="display:inline-block;min-width:54px;text-align:center;border-radius:10px;padding:4px 8px;background:' + (n >= 85 ? '#E3F3E9;color:#1E7A4B' : n >= 60 ? '#FFF1D2;color:#8A5A00' : '#FBE6E0;color:#B23B23') + '">' + n + '</b>'; }
  function vReview(body) {
    var d = X.data, r = d.review; if (!r) { body.innerHTML = '<div class="fo-empty">The daily review needs the server update.</div>'; return; }
    var places = r.places.slice().sort(function (a, b) { return (b.arrival.length - a.arrival.length) || (a.score - b.score); });
    var dates = []; (d.review_history || []).forEach(function (h) { if (dates.indexOf(h.date) < 0) dates.push(h.date); }); dates.sort(); dates = dates.slice(-14);
    var hist = dates.length ? table(['Villa / suite'].concat(dates.map(function (x) { return dm(x); })), d.places.map(function (p) {
      return [esc(p.name)].concat(dates.map(function (x) { var h = (d.review_history || []).filter(function (y) { return y.date === x && y.place === p.key; })[0]; return h ? scoreBadge(h.score) + (h.issues ? '<br><small class="fo-hint" title="' + esc(h.issues) + '">' + esc(String(h.issues).slice(0, 40)) + '</small>' : '') : '—'; }));
    }), '') : '<div class="fo-empty">The first evening review is saved at ' + d.settings.report_hour + ':00 IST, after staff take photos.</div>';
    body.innerHTML = '<div class="fo-grid fo-grid--kpi">' + [['Cleaning score today', scoreBadge(r.score) + ' <small class="fo-hint">/100</small>'], ['Guest-ready', String(r.ready) + ' of ' + r.places.length], ['Need attention', String(r.attention)], ['AI check', r.ai ? 'On' : 'Off: you check photos']]
      .map(function (k) { return '<div class="fo-card"><div class="fo-kpi__label">' + esc(k[0]) + '</div><div class="fo-kpi__value">' + k[1] + '</div></div>'; }).join('') + '</div>' +
      '<div class="fo-toolbar" style="margin:12px 0"><button class="btn" id="rv-run">Check unread photos with AI now</button>' + (founder() ? '<button class="btn" id="rv-mail">Email me this review now</button>' : '') +
      '<span class="fo-hint">Every evening at ' + d.settings.report_hour + ':00 IST this review is saved and ' + (d.settings.report === 'off' ? 'not emailed (turned off)' : 'emailed to you') + '.</span></div>' +
      card('Today, ' + dm(d.today), 'each villa / suite scored from its required photos; the newest photo of an area counts', table(['Villa / suite', 'Score', 'Status', 'Missing', 'To fix', ''], places.map(function (p) {
        var st = STATUS[p.status] || [p.status, ''];
        return [esc(p.name) + (p.arrival.length ? '<br><small style="color:#B23B23;font-weight:600">Arrival ' + esc(p.arrival.join(', ')) + '</small>' : ''), scoreBadge(p.score), badge(st[0], st[1]) + (p.unchecked ? '<br><small class="fo-hint">' + p.unchecked + ' not AI-checked</small>' : ''),
          esc(p.missing.join(', ') || '—'), p.issues.map(function (i) { return '<div><b>' + esc(AREA[i.area]) + ':</b> ' + esc(i.note_en) + (i.file_id ? ' <a href="https://drive.google.com/file/d/' + encodeURIComponent(i.file_id) + '/view" target="_blank" rel="noopener">photo</a>' : '') + '</div>'; }).join('') || '—',
          p.issues.map(function (i) { return editor() ? '<button class="btn btn--sm" data-ok="' + esc(i.photo_id) + '">Approve ' + esc(AREA[i.area].toLowerCase()) + '</button>' : ''; }).join(' ')];
      }), 'No villas.')) + card('Last 14 days', 'saved every evening', hist);
    wireReview(body);
    $('#rv-run', body).onclick = function () { this.disabled = true; U.api('f.staffadmin.review.run', {}).then(function (j) { if (!j.ok) return toast(j.error, true); toast(j.rechecked ? j.rechecked + ' photo(s) checked' : 'Nothing left to check'); reload(); }); };
    var m = $('#rv-mail', body); if (m) m.onclick = function () { U.api('f.staffadmin.review.run', { email: true }).then(function (j) { toast(j.ok ? 'Review emailed to you' : j.error, !j.ok); }); };
  }

  // ---------------------------------------------------------------- cleaning today ----------------
  function placeStatus(d, p) {
    var ph = d.photos.filter(function (x) { return x.place === p.key && x.date === d.today; }), out = { per: {}, got: 0, total: 0, dirty: 0, review: 0 };
    ['room', 'bathroom', 'kitchen'].forEach(function (a) {
      var need = p.need[a] || 0, have = ph.filter(function (x) { return x.area === a && x.review !== 'redo' && (x.clean === 'clean' || x.clean === 'unchecked' || x.review === 'ok'); }).length;
      out.per[a] = [Math.min(have, need), need]; out.got += Math.min(have, need); out.total += need;
    });
    out.dirty = ph.filter(function (x) { return x.clean === 'not_clean' && !x.review; }).length;
    out.review = ph.filter(function (x) { return (x.clean === 'unchecked' || x.clean === 'unsure') && !x.review; }).length;
    out.photos = ph; return out;
  }
  var CHK = { bed_made: 'bed made', fresh_linen: 'fresh linen', floor_clean: 'floor clean', dust_free: 'no dust', towels_fresh: 'fresh towels', toiletries: 'soap & toiletries', water_bottles: 'water bottles', bin_empty: 'bin empty', toilet_clean: 'toilet clean', basin_mirror: 'basin & mirror', stove_counter: 'stove & counter', sink_empty: 'sink empty', tidy: 'tidy' };
  /** What the AI saw in one photo, beyond clean / not clean. */
  function aiExtra(p) {
    var c = String(p.checks || '').split(',').filter(String), no = c.filter(function (x) { return /:n$/.test(x); }).map(function (x) { return CHK[x.split(':')[0]] || x; }), yes = c.filter(function (x) { return /:y$/.test(x); }).length;
    var out = [];
    if (/dup/.test(p.flags || '')) out.push(badge('same photo as before', 'fo-badge--bad'));
    if (/old/.test(p.flags || '')) out.push(badge('old gallery photo', 'fo-badge--bad'));
    if (/other_room/.test(p.flags || '')) out.push(badge('another room?', 'fo-badge--warn'));
    if (p.ref) out.push(badge('your standard photo', 'fo-badge--ok'));
    if (p.match !== '' && p.match != null) out.push(badge('standard match ' + p.match + '%', p.match >= 75 ? 'fo-badge--ok' : 'fo-badge--warn'));
    if (p.second) out.push(badge('2 AIs agreed', 'fo-badge--muted'));
    var txt = (no.length ? '<br><small>AI did not see: ' + esc(no.join(', ')) + '</small>' : yes ? '<br><small class="fo-hint">' + yes + ' items in place</small>' : '') +
      (p.damage ? '<br><small style="color:#B3261E">Damage: ' + esc(String(p.damage).replace(/^(minor|major):?\s*/, '$1 · ')) + '</small>' : '') + (p.left_items === 'yes' ? '<br><small style="color:#B3261E">Guest belongings may be left</small>' : '');
    return (out.length ? '<br>' + out.join(' ') : '') + txt;
  }
  function photoRow(p, d) {
    var place = (d.places.filter(function (x) { return x.key === p.place; })[0] || {}).name || p.place;
    return [esc(when(p.taken_at)), esc(place), esc(AREA[p.area] || p.area) + (p.area_source === 'staff' ? ' <small class="fo-hint">(staff)</small>' : ''), verdict(p) + (p.note_en ? '<br><small>' + esc(p.note_en) + '</small>' : '') + aiExtra(p) + (p.review_note ? '<br><small class="fo-hint">You: ' + esc(p.review_note) + '</small>' : ''),
      esc(String(p.taken_by || '').replace(/^staff:\d+\s*/, '')), '<a class="btn btn--sm" href="https://drive.google.com/file/d/' + encodeURIComponent(p.file_id || '') + '/view" target="_blank" rel="noopener">Open photo</a> <button class="btn btn--sm" data-cmp="' + esc(p.photo_id) + '">Compare</button>' +
      (editor() && ['room', 'bathroom', 'kitchen'].indexOf(p.area) >= 0 ? ' <button class="btn btn--sm" data-ref="' + esc(p.photo_id) + '" data-on="' + (p.ref ? '0' : '1') + '">' + (p.ref ? 'Remove as standard' : 'Set as standard') + '</button>' : '') +
      (editor() ? ' <button class="btn btn--sm" data-ok="' + esc(p.photo_id) + '">Approve</button> <button class="btn btn--sm btn--danger" data-redo="' + esc(p.photo_id) + '">Redo</button>' : '')];
  }
  function wireReview(body) {
    $$('[data-ok]', body).forEach(function (b) { b.onclick = function () { review(b.dataset.ok, 'ok', ''); }; });
    $$('[data-redo]', body).forEach(function (b) { b.onclick = function () { var note = prompt('What should the staff fix? (they see this in the app)', ''); if (note === null) return; review(b.dataset.redo, 'redo', note); }; });
    $$('[data-cmp]', body).forEach(function (b) { b.onclick = function () { compare(b.dataset.cmp); }; });
    $$('[data-ref]', body).forEach(function (b) { b.onclick = function () { U.api('f.staffadmin.photo.ref', { photo_id: b.dataset.ref, on: b.dataset.on === '1' }).then(function (j) { if (!j.ok) return toast(j.error, true); toast(b.dataset.on === '1' ? 'Standard photo set: new photos of this area are compared with it' : 'Removed as standard'); reload(); }); }; });
  }
  var IMG = {};
  function img(id) { return IMG[id] ? Promise.resolve(IMG[id]) : U.api('f.staffadmin.photo.img', { photo_id: id }).then(function (j) { if (!j.ok) throw new Error(j.error); IMG[id] = j.image; return j.image; }); }
  function allPhotos() { var d = X.data, seen = {}; return (d.photos || []).concat(d.refs || []).filter(function (p) { if (seen[p.photo_id]) return false; seen[p.photo_id] = 1; return true; }); }
  function placeName(key) { return ((X.data.places || []).filter(function (x) { return x.key === key; })[0] || {}).name || key; }
  /** Side by side: this photo next to the standard photo, an earlier photo of the same area, or the photo it replaced. */
  function compare(id) {
    var all = allPhotos(), p = all.filter(function (x) { return x.photo_id === id; })[0]; if (!p) return;
    var others = all.filter(function (x) { return x.photo_id !== id && x.place === p.place && x.area === p.area; }).sort(function (a, b) { return (b.ref - a.ref) || (a.taken_at < b.taken_at ? 1 : -1); });
    var opt = function (x) { return [x.photo_id, (x.ref ? 'Standard photo · ' : x.review === 'ok' ? 'Approved · ' : x.review === 'redo' ? 'Sent back · ' : '') + when(x.taken_at) + (x.score !== '' && x.score != null ? ' · ' + x.score + '/100' : '')]; };
    var pan = U.drawer('<div class="fo-drawer__head"><div><h2 class="serif" style="font-size:24px">Compare photos</h2><div class="fo-hint">' + esc(placeName(p.place) + ' · ' + (AREA[p.area] || p.area)) + '</div></div><button class="fo-iconbtn" data-close aria-label="Close">' + U.icon('x') + '</button></div>' +
      (others.length ? '<label class="fo-field">Compare with' + U.sel('cmp-o', others.map(opt), others[0].photo_id) + '</label>' : '<p class="fo-hint">No other photo of this area yet. Set a good photo as the standard to compare every new one with it.</p>') +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px"><figure style="margin:0" id="cmp-b"></figure><figure style="margin:0" id="cmp-a"></figure></div>');
    var show = function (box, x, label) {
      box.innerHTML = '<figcaption class="fo-hint" style="margin-bottom:4px"><b>' + esc(label) + '</b> · ' + esc(when(x.taken_at)) + '</figcaption><div class="fo-loading"><div class="fo-spin"></div></div>';
      img(x.photo_id).then(function (src) { box.innerHTML = '<figcaption class="fo-hint" style="margin-bottom:4px"><b>' + esc(label) + '</b> · ' + esc(when(x.taken_at)) + '</figcaption><a href="https://drive.google.com/file/d/' + encodeURIComponent(x.file_id || '') + '/view" target="_blank" rel="noopener" title="Open full size"><img src="' + src + '" alt="" style="width:100%;border-radius:10px;display:block"></a><div style="margin-top:6px">' + verdict(x) + aiExtra(x) + (x.note_en ? '<br><small>' + esc(x.note_en) + '</small>' : '') + '</div>'; },
        function (e) { box.innerHTML = '<div class="fo-empty">' + esc(e.message || 'Could not open the photo.') + '</div>'; });
    };
    show($('#cmp-a', pan), p, 'This photo');
    var sel = $('#cmp-o', pan), pick = function () { var o = others.filter(function (x) { return x.photo_id === sel.value; })[0]; if (o) show($('#cmp-b', pan), o, o.ref ? 'Standard' : 'Earlier'); };
    if (sel) { sel.onchange = pick; pick(); }
  }
  /** All of a villa's photos for one day, grouped by area, with the AI notes. */
  function gallery(place, date) {
    var ph = allPhotos().filter(function (x) { return x.place === place && x.date === date; }).sort(function (a, b) { return a.taken_at < b.taken_at ? -1 : 1; });
    var pan = U.drawer('<div class="fo-drawer__head"><div><h2 class="serif" style="font-size:24px">' + esc(placeName(place)) + '</h2><div class="fo-hint">Cleaning photos · ' + esc(dm(date)) + ' · tap a photo for full size</div></div><button class="fo-iconbtn" data-close aria-label="Close">' + U.icon('x') + '</button></div>' +
      (ph.length ? ['room', 'bathroom', 'kitchen', 'other', 'unknown'].map(function (a) { var g = ph.filter(function (x) { return x.area === a; }); return g.length ? '<h3 style="margin:14px 0 6px">' + esc(AREA[a]) + ' <small class="fo-hint">' + g.length + '</small></h3><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px">' + g.map(function (x) { return '<figure style="margin:0" data-g="' + esc(x.photo_id) + '"><div class="fo-loading"><div class="fo-spin"></div></div></figure>'; }).join('') + '</div>' : ''; }).join('') : '<div class="fo-empty">No photos for this day.</div>'));
    ph.reduce(function (chain, x) { return chain.then(function () { var box = $('[data-g="' + x.photo_id + '"]', pan); if (!box) return; return img(x.photo_id).then(function (src) { box.innerHTML = '<a href="https://drive.google.com/file/d/' + encodeURIComponent(x.file_id || '') + '/view" target="_blank" rel="noopener"><img src="' + src + '" alt="" style="width:100%;border-radius:10px;display:block"></a><figcaption style="margin-top:4px"><small class="fo-hint">' + esc(when(x.taken_at)) + '</small> ' + verdict(x) + aiExtra(x) + (x.note_en ? '<br><small>' + esc(x.note_en) + '</small>' : '') + ' <button class="btn btn--sm" data-cmp="' + esc(x.photo_id) + '">Compare</button></figcaption>'; $$('[data-cmp]', box).forEach(function (b) { b.onclick = function () { compare(b.dataset.cmp); }; }); }, function () { box.innerHTML = '<div class="fo-empty">Could not open.</div>'; }); }); }, Promise.resolve());
  }
  var RD = { guest_ready: ['Guest ready', 'fo-badge--ok'], approved: ['Cleaning approved', 'fo-badge--ok'], awaiting: ['Awaiting your approval', 'fo-badge--warn'], correction: ['Correction asked', 'fo-badge--bad'], in_progress: ['Cleaning in progress', 'fo-badge--muted'], pending: ['Cleaning pending', 'fo-badge--muted'], maintenance: ['Maintenance required', 'fo-badge--bad'] };
  function decide(insp, decision) {
    if (decision === 'approve') return U.api('f.staffadmin.inspect.decide', { insp_id: insp, decision: 'approve' }).then(function (j) { if (!j.ok) return toast(j.error, true); toast('Approved · the caretaker is told'); reload(); });
    var pan = U.drawer('<div class="fo-drawer__head"><div><h2 class="serif" style="font-size:24px">Ask for a correction</h2><div class="fo-hint">The caretaker gets this by email and in the app; only the areas you tick reopen. The first submission is kept.</div></div><button class="fo-iconbtn" data-close aria-label="Close">' + U.icon('x') + '</button></div>' +
      '<label class="fo-field">What needs to be corrected<textarea id="dc-n" rows="3" maxlength="300"></textarea></label><div class="fo-field">New photos needed of<div>' + ['room', 'bathroom', 'kitchen'].map(function (a) { return '<label style="display:inline-flex;gap:6px;margin:4px 12px 4px 0"><input type="checkbox" data-dca="' + a + '"> ' + AREA[a] + '</label>'; }).join('') + '</div></div>' +
      '<div class="fo-toolbar"><button class="btn btn--primary" id="dc-go">Send back</button></div>');
    $('#dc-go', pan).onclick = function () {
      U.api('f.staffadmin.inspect.decide', { insp_id: insp, decision: 'correction', note: $('#dc-n', pan).value, areas: $$('[data-dca]', pan).filter(function (c) { return c.checked; }).map(function (c) { return c.dataset.dca; }) })
        .then(function (j) { if (!j.ok) return toast(j.error, true); toast('Sent back to the caretaker'); pan.parentNode.remove(); reload(); });
    };
  }
  /** PROPERTY INSPECTION CONTROL CENTRE: where every villa stands, inspections to approve, history with filters, caretaker scorecards. */
  function vInspect(body) {
    var d = X.data, rd = d.readiness || [], ins = d.inspections || [], today = ins.filter(function (x) { return x.date === d.today; });
    var count = function (st) { return rd.filter(function (r) { return r.status === st; }).length; };
    var F = X.ifilter = X.ifilter || { place: '', status: '', by: '' };
    var kpi = [['Villas / suites', String(rd.length)], ['Submitted today', String(today.length)], ['Awaiting your approval', String(count('awaiting'))], ['Corrections asked', String(count('correction'))],
      ['Open problems', String((d.issues || []).filter(function (x) { return x.status !== 'fixed'; }).length)], ['Guest ready', String(count('guest_ready'))], ['Need attention', String(rd.length - count('guest_ready'))]];
    var rows = rd.map(function (r) {
      var last = ins.filter(function (x) { return x.insp_id === r.insp_id; })[0], ctx = [];
      if (r.arriving) ctx.push('arrival ' + (r.arriving === d.today ? 'today' : 'tomorrow')); if (r.leaving) ctx.push('checkout today'); if (r.staying) ctx.push('guests staying');
      return [esc(r.name), badge(RD[r.status][0], RD[r.status][1]) + (r.status === 'maintenance' ? '<br><small class="fo-hint">cleaning: ' + esc(RD[r.cleaning] ? RD[r.cleaning][0] : r.cleaning) + '</small>' : '') + (r.note ? '<br><small class="fo-hint">You: ' + esc(r.note) + '</small>' : ''),
        esc(ctx.join(' · ') || '—'), last ? esc((last.score !== '' ? last.score + '/100 · ' : '') + last.photos + ' photos' + (last.checklist ? ' · checklist ' + last.checklist : '')) + (last.revision > 1 ? ' ' + badge('try ' + last.revision, 'fo-badge--muted') : '') : '—',
        (r.critical ? badge(r.critical + ' critical', 'fo-badge--bad') + ' ' : '') + (r.open ? esc(r.open + ' open') : '—'),
        '<button class="btn btn--sm" data-gal="' + esc(r.key) + '">Photos</button>' + (editor() && r.cleaning === 'awaiting' && last ? ' <button class="btn btn--sm btn--primary" data-ap="' + esc(last.insp_id) + '">Approve</button> <button class="btn btn--sm btn--danger" data-co="' + esc(last.insp_id) + '">Correction</button>' : '')];
    });
    var opts = function (list) { return list.filter(function (v, i, a) { return v && a.indexOf(v) === i; }); };
    var hist = ins.filter(function (x) { return (!F.place || x.place === F.place) && (!F.status || x.status === F.status) && (!F.by || x.submitted_by === F.by); });
    var ST = { submitted: ['awaiting approval', 'fo-badge--warn'], approved: ['approved', 'fo-badge--ok'], correction: ['correction asked', 'fo-badge--bad'] };
    var hrows = hist.map(function (x) {
      return [esc(dm(x.date)), esc(placeName(x.place)), esc(x.submitted_by), esc(when(x.submitted_at)) + (x.arrival ? '<br><small class="fo-hint">guest ' + esc(dm(x.arrival)) + '</small>' : ''), esc(String(x.photos)), esc(x.checklist || '—'), x.score === '' ? '—' : esc(x.score + '/100'), esc(String(x.issues || 0)),
        badge((ST[x.status] || [x.status])[0], (ST[x.status] || [])[1]) + (x.revision > 1 ? ' ' + badge('try ' + x.revision, 'fo-badge--muted') : '') + (x.decision_note ? '<br><small class="fo-hint">' + esc(x.decision_note) + '</small>' : '') + (x.decided_by ? '<br><small class="fo-hint">' + esc(x.decided_by) + ' · ' + esc(when(x.decided_at)) + '</small>' : ''),
        '<small>' + esc(x.summary || '') + '</small>', '<button class="btn btn--sm" data-gal="' + esc(x.place) + '" data-gd="' + esc(x.date) + '">Photos</button>' + (editor() && x.status === 'submitted' ? ' <button class="btn btn--sm btn--primary" data-ap="' + esc(x.insp_id) + '">Approve</button> <button class="btn btn--sm btn--danger" data-co="' + esc(x.insp_id) + '">Correction</button>' : '')];
    });
    var pct = function (v) { return v === '' || v == null ? '—' : v + '%'; };
    var srows = (d.scorecards || []).map(function (c) {
      return [esc(c.name), esc(c.inspections + ' on ' + c.days_active + ' day' + (c.days_active === 1 ? '' : 's')), pct(c.first_time), esc(String(c.corrections)), pct(c.checklist), pct(c.on_time), c.avg_score === '' ? '—' : esc(c.avg_score + '/100'),
        (c.flagged ? badge(c.flagged + ' reused/old', 'fo-badge--warn') + ' ' : '') + (c.repeated.length ? '<small>' + esc(c.repeated.map(function (r) { var k = r.split(' '); return placeName(k[0]) + ' ' + k.slice(1).join(' '); }).join(', ')) + '</small>' : '—'), esc(String(c.reported))];
    });
    body.innerHTML = '<div class="fo-grid fo-grid--kpi">' + kpi.map(function (k) { return '<div class="fo-card fo-kpi"><div class="fo-kpi__label">' + esc(k[0]) + '</div><div class="fo-kpi__value">' + k[1] + '</div></div>'; }).join('') + '</div>' +
      card('Where each villa stands today', 'guest ready = cleaning approved by you and no critical problem open; the AI only helps, nothing is approved without you', table(['Villa / suite', 'Status', 'Guests', 'Last inspection', 'Problems', ''], rows, 'No villas.')) +
      card('Inspection history', hist.length + ' of ' + ins.length + ' · last 14 days · every submission and correction is kept', '<div class="fo-toolbar" style="margin-bottom:8px">' +
        U.sel('if-pl', [['', 'All villas']].concat(opts(ins.map(function (x) { return x.place; })).map(function (k) { return [k, placeName(k)]; })), F.place) +
        U.sel('if-st', [['', 'Any status'], ['submitted', 'Awaiting approval'], ['approved', 'Approved'], ['correction', 'Correction asked']], F.status) +
        U.sel('if-by', [['', 'Any caretaker']].concat(opts(ins.map(function (x) { return x.submitted_by; })).map(function (k) { return [k, k]; })), F.by) + '</div>' +
        table(['Date', 'Villa / suite', 'Caretaker', 'Submitted', 'Photos', 'Checklist', 'AI score', 'Problems', 'Status', 'Summary', ''], hrows, 'No inspections yet. The caretaker sends one with "Cleaning done" in the Photos tab of the staff app.')) +
      card('Caretaker scorecard', 'last 30 days · reporting real problems never counts against anyone; photo counts alone are not a score', table(['Caretaker', 'Inspections', 'Approved first time', 'Corrections', 'Checklist done', 'Ready before 1 PM on arrival days', 'Average AI score', 'Watch', 'Problems reported'], srows, 'No staff logins yet.'));
    ['if-pl', 'if-st', 'if-by'].forEach(function (k, i) { $('#' + k, body).onchange = function () { F[['place', 'status', 'by'][i]] = this.value; vInspect(body); }; });
    $$('[data-gal]', body).forEach(function (b) { b.onclick = function () { gallery(b.dataset.gal, b.dataset.gd || d.today); }; });
    $$('[data-ap]', body).forEach(function (b) { b.onclick = function () { decide(b.dataset.ap, 'approve'); }; });
    $$('[data-co]', body).forEach(function (b) { b.onclick = function () { decide(b.dataset.co, 'correction'); }; });
  }

  function review(id, r, note) { U.api('f.staffadmin.photo.review', { photo_id: id, review: r, note: note }).then(function (j) { if (!j.ok) return toast(j.error, true); toast(r === 'ok' ? 'Approved' : 'Sent back to staff'); reload(); }); }
  function vToday(body) {
    var d = X.data, arr = d.arrivals || [];
    var rows = d.places.map(function (p) {
      var s = placeStatus(d, p), coming = arr.filter(function (a) { return a.place === p.key; });
      return [esc(p.name) + (coming.length ? '<br><small class="fo-hint">Arrival ' + esc(coming.map(function (a) { return (a.checkin === d.today ? 'today' : 'tomorrow') + ': ' + a.guest; }).join(', ')) + '</small>' : ''),
        ['room', 'bathroom', 'kitchen'].filter(function (a) { return s.per[a][1]; }).map(function (a) { return badge(AREA[a] + ' ' + s.per[a][0] + '/' + s.per[a][1], s.per[a][0] >= s.per[a][1] ? 'fo-badge--ok' : coming.length ? 'fo-badge--bad' : 'fo-badge--muted'); }).join(' '),
        s.got >= s.total ? badge('done', 'fo-badge--ok') : coming.length ? badge('needed before check-in', 'fo-badge--bad') : badge(s.got + '/' + s.total, 'fo-badge--muted'),
        (s.dirty ? badge(s.dirty + ' not clean', 'fo-badge--bad') + ' ' : '') + (s.review ? badge(s.review + ' to check', 'fo-badge--warn') : '')];
    });
    var todays = d.photos.filter(function (x) { return x.date === d.today; });
    body.innerHTML = (d.ai_ready.any && d.settings.ai === 'on' ? '' : '<div class="fo-card" style="border-left:4px solid #C9962F"><b>Photos are not checked by AI right now.</b><p class="fo-hint">' + (d.settings.ai === 'off' ? 'AI checks are turned off in Logins & settings.' : 'No free AI key is set: add GEMINI_API_KEY (Google AI Studio, free) in Apps Script → Project Settings → Script properties, the same key AP Brain uses.') + ' Until then, approve or send back each photo here.</p></div>') +
      card('Cleaning board · ' + dm(d.today), 'rooms, bathrooms and kitchens photographed today', table(['Villa / suite', 'Areas', 'Status', 'Problems'], rows, 'No villas.')) +
      card('Photos taken today', todays.length + ' photo' + (todays.length === 1 ? '' : 's'), table(['Time', 'Place', 'Area', 'Check', 'By', ''], todays.map(function (p) { return photoRow(p, d); }), 'No photos yet today.'));
    wireReview(body);
  }
  function vPhotos(body) {
    var d = X.data;
    var refs = d.refs || [];
    body.innerHTML = card('Standard photos', 'how each area must look; every new photo of that area is compared with it by the AI', table(['Set', 'Place', 'Area', 'Check', 'By', ''], refs.map(function (p) { return photoRow(p, d); }), 'None yet. Pick a good photo below and press "Set as standard".')) +
      card('Last 14 days', d.photos.length + ' photos · saved in your Google Drive folder "AP Villas Staff Photos"', table(['Time', 'Place', 'Area', 'Check', 'By', ''], d.photos.slice(0, 300).map(function (p) { return photoRow(p, d); }), 'No photos yet.'));
    wireReview(body);
  }

  // ---------------------------------------------------------------- bills ----------------
  function vBills(body) {
    var d = X.data, bills = d.bills.filter(function (b) { return !b.void; }), td = d.today;
    function sum(list) { return list.reduce(function (s, b) { return s + Number(b.total || 0); }, 0); }
    var last7 = bills.filter(function (b) { return b.date >= U.M.addDays(td, -6); }), due = bills.filter(function (b) { return b.status === 'due'; });
    body.innerHTML = '<div class="fo-grid fo-grid--kpi">' + [['Bills today', inr(sum(bills.filter(function (b) { return b.date === td; })))], ['Last 7 days', inr(sum(last7)) + ' · ' + last7.length + ' bills'], ['Last 90 days', inr(sum(bills))], ['Still to collect', inr(sum(due)) + ' · ' + due.length + ' bills']]
      .map(function (k) { return '<div class="fo-card"><div class="fo-kpi__label">' + esc(k[0]) + '</div><div class="fo-kpi__value">' + esc(k[1]) + '</div></div>'; }).join('') + '</div>' +
      card('Bills made by staff', 'numbered E-0001 onwards, separate from the paper bill book', table(['Bill', 'Date', 'Guest', 'Villa', 'Items', 'Total', 'Paid', ''], d.bills.map(function (b) {
        return ['<b>' + esc(b.bill_no) + '</b>' + (b.void ? ' ' + badge('void', 'fo-badge--muted') : ''), esc(dm(b.date)), esc(b.guest_name), esc(b.place_name), esc(b.items.map(function (i) { return i.name + ' × ' + i.qty; }).join(', ')).slice(0, 160), inr(b.total),
          b.status === 'paid' ? badge((b.paid_method || b.payment) + '', 'fo-badge--ok') : badge(b.payment === 'villa' ? 'on villa bill' : 'due', 'fo-badge--bad'),
          '<button class="btn btn--sm" data-pdf="' + esc(b.bill_id) + '">PDF</button>' + (founder() && !b.void ? ' <button class="btn btn--sm btn--danger" data-void="' + esc(b.bill_id) + '">Void</button>' : '')];
      }), 'No bills yet.', [5]));
    $$('[data-pdf]', body).forEach(function (x) { x.onclick = function () { pdf(d.bills.filter(function (b) { return b.bill_id === x.dataset.pdf; })[0]); }; });
    $$('[data-void]', body).forEach(function (x) { x.onclick = function () { var why = prompt('Why is this bill void? (kept in the audit log)', ''); if (!why) return; U.api('f.staffadmin.bill.void', { bill_id: x.dataset.void, reason: why }).then(function (j) { if (!j.ok) return toast(j.error, true); toast('Bill marked void'); reload(); }); }; });
  }
  var billLib = null;
  function pdf(b) {
    if (!billLib) billLib = new Promise(function (res, rej) { if (window.StaffBill) return res(); var s = document.createElement('script'); s.src = '/staff/bill.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    billLib.then(function () { return window.StaffBill.make(b); }).then(function (r) { var a = document.createElement('a'); a.href = URL.createObjectURL(r.pdf); a.download = r.filename; document.body.appendChild(a); a.click(); a.remove(); }, function () { toast('Could not make the PDF.', true); });
  }

  // ---------------------------------------------------------------- payments the caretaker recorded (FoStaffPay.gs) ----------------
  var PIMG = {};
  function payImg(id) { return PIMG[id] ? Promise.resolve(PIMG[id]) : U.api('f.staffadmin.pay.img', { collection_id: id }).then(function (j) { if (!j.ok) throw new Error(j.error); PIMG[id] = j; return j; }); }
  var FLAG = { no_screenshot: ['no screenshot', 'fo-badge--bad'], same_screenshot: ['same screenshot used before', 'fo-badge--bad'], old_picture: ['old picture from gallery', 'fo-badge--warn'] };
  function payFlags(r) { return String(r.flags || '').split(',').filter(String).map(function (f) { return badge((FLAG[f] || [f.replace(/_/g, ' ')])[0], (FLAG[f] || ['', 'fo-badge--warn'])[1]); }).join(' '); }
  function staffName(r) { return r.staff_name || String(r.recorded_by || '').replace(/^staff:\d+\s*/, '') || 'Staff'; }
  /** One screenshot, full size, with what the caretaker entered next to it. */
  function shotView(r) {
    var pan = U.drawer('<div class="fo-drawer__head"><div><h2 class="serif" style="font-size:24px">UPI payment · ' + esc(inr(r.amount)) + '</h2><div class="fo-hint">' + esc((r.guest_name || '') + (r.bill_no ? ' · bill ' + r.bill_no : '') + ' · recorded by ' + staffName(r) + ' · ' + when(r.recorded_at)) + '</div></div><button class="fo-iconbtn" data-close aria-label="Close">' + U.icon('x') + '</button></div>' +
      '<div class="fo-note" style="margin-bottom:10px">' + (r.source === 'camera' ? 'Live photo of the guest\'s phone screen.' : 'Screenshot picked from the caretaker\'s gallery.') + (r.ref ? ' UTR entered: <b>' + esc(r.ref) + '</b>.' : ' No UTR entered.') + ' Check that the amount, date and UTR on the picture match. ' + payFlags(r) + '</div><div id="sv-img"><div class="fo-loading"><div class="fo-spin"></div></div></div>');
    payImg(r.collection_id).then(function (j) { $('#sv-img', pan).innerHTML = '<a href="https://drive.google.com/file/d/' + encodeURIComponent(j.file_id || '') + '/view" target="_blank" rel="noopener" title="Open in Drive (private)"><img src="' + j.image + '" alt="Payment screenshot" style="max-width:100%;max-height:75vh;border-radius:10px;display:block;margin:0 auto"></a>'; },
      function (e) { $('#sv-img', pan).innerHTML = '<div class="fo-empty">' + esc(e.message || 'Could not open the screenshot.') + '</div>'; });
  }
  function cashCell(r) {
    if (r.method !== 'Cash') return '';
    return r.cash_status === 'received' ? badge('received ' + dm(String(r.received_at).slice(0, 10)), 'fo-badge--ok') + (founder() ? ' <button class="btn btn--sm" data-cundo="' + esc(r.collection_id) + '">Undo</button>' : '')
      : badge('with ' + staffName(r), 'fo-badge--warn') + (founder() ? ' <button class="btn btn--sm" data-crecv="' + esc(r.collection_id) + '">Mark received</button>' : '');
  }
  function proofCell(r) { return r.method === 'UPI' ? (r.has_screenshot ? '<button class="btn btn--sm" data-shot="' + esc(r.collection_id) + '">View screenshot</button> ' : '') + payFlags(r) : cashCell(r); }
  function cashAct(body, rows, after) {
    $$('[data-shot]', body).forEach(function (b) { b.onclick = function () { shotView(rows.filter(function (r) { return r.collection_id === b.dataset.shot; })[0]); }; });
    var go = function (args, msg) { U.api('f.staffadmin.cash.received', args).then(function (j) { if (!j.ok) return toast(j.error, true); toast(msg.replace('{amt}', inr(j.amount))); after(); }); };
    $$('[data-crecv]', body).forEach(function (b) { b.onclick = function () { go({ ids: [b.dataset.crecv] }, 'Cash received: {amt}'); }; });
    $$('[data-cundo]', body).forEach(function (b) { b.onclick = function () { go({ ids: [b.dataset.cundo], undo: true }, 'Back to cash with staff: {amt}'); }; });
    $$('[data-call]', body).forEach(function (b) { b.onclick = function () { if (!confirm('Mark all ' + b.dataset.amt + ' cash from ' + b.dataset.name + ' as received?')) return; go({ login_id: b.dataset.call }, 'Cash received: {amt}'); }; });
  }
  var PAYS = { data: null, at: 0 };
  function vPays(body) {
    body.innerHTML = '<div class="fo-loading"><div class="fo-spin"></div></div>';
    var draw = function (d) {
      var rows = d.rows, td = d.today, month = td.slice(0, 7), sum = function (l) { return l.reduce(function (s, r) { return s + Number(r.amount || 0); }, 0); };
      var t = rows.filter(function (r) { return r.date === td; }), m = rows.filter(function (r) { return String(r.date).slice(0, 7) === month; });
      var withStaff = d.cash_with_staff.reduce(function (s, x) { return s + x.amount; }, 0), noShot = rows.filter(function (r) { return /no_screenshot|same_screenshot|old_picture/.test(r.flags || ''); });
      body.innerHTML = '<div class="fo-grid fo-grid--kpi">' + [['Cash with staff', inr(withStaff)], ['Today', 'Cash ' + inr(sum(t.filter(function (r) { return r.method === 'Cash'; }))) + ' · UPI ' + inr(sum(t.filter(function (r) { return r.method === 'UPI'; })))],
        ['This month', 'Cash ' + inr(sum(m.filter(function (r) { return r.method === 'Cash'; }))) + ' · UPI ' + inr(sum(m.filter(function (r) { return r.method === 'UPI'; })))], ['To check', noShot.length + ' UPI payment' + (noShot.length === 1 ? '' : 's')]]
        .map(function (k) { return '<div class="fo-card"><div class="fo-kpi__label">' + esc(k[0]) + '</div><div class="fo-kpi__value">' + esc(k[1]) + '</div></div>'; }).join('') + '</div>' +
        card('Cash with staff', 'cash the caretakers recorded and still hold; mark it received when they hand it over', d.cash_with_staff.length ? table(['Staff', 'Cash', 'Payments', 'Oldest', ''], d.cash_with_staff.map(function (x) {
          return ['<b>' + esc(x.name) + '</b>', inr(x.amount), String(x.count), esc(dm(x.since)), founder() && x.login_id ? '<button class="btn btn--sm btn--primary" data-call="' + esc(x.login_id) + '" data-amt="' + esc(inr(x.amount)) + '" data-name="' + esc(x.name) + '">All received</button>' : ''];
        }), '', [1]) : '<div class="fo-empty">No cash waiting with staff.</div>') +
        card('Money recorded in the staff app', 'last 90 days, newest first; every stay payment is also in the booking\'s Payments and the ledger', table(['When', 'Guest', 'For', 'Method', 'Amount', 'By', 'Screenshot / cash', 'Balance now'], rows.map(function (r) {
          return [esc(when(r.recorded_at)), r.booking_id ? '<a href="#" data-open="' + esc(r.booking_id) + '">' + esc(r.guest_name || r.booking_id) + '</a> <small class="fo-hint">' + esc(U.propName(r.property_id)) + '</small>' : esc(r.guest_name || ''),
            esc(r.kind === 'bill' ? 'Bill ' + (r.bill_no || '') : 'Stay'), esc(r.method) + (r.ref ? ' <small class="fo-hint">UTR ' + esc(r.ref) + '</small>' : ''), inr(r.amount), esc(staffName(r)), proofCell(r),
            r.kind === 'stay' && r.balance !== '' ? (Number(r.balance) > 0 ? inr(r.balance) + ' due' : badge('paid', 'fo-badge--ok')) : ''];
        }), 'Nothing recorded in the staff app yet.', [4]));
      $$('[data-open]', body).forEach(function (a) { a.onclick = function (e) { e.preventDefault(); U.openBooking(a.dataset.open); }; });
      cashAct(body, rows, function () { PAYS.at = 0; vPays(body); });
    };
    if (PAYS.data && Date.now() - PAYS.at < 60000) return draw(PAYS.data);
    U.api('f.staffadmin.pay.list', { days: 90 }).then(function (j) {
      if (!j.ok) { body.innerHTML = '<div class="fo-card"><b>Could not load the payments.</b><p class="fo-hint">' + esc(j.error === 'Unknown action.' ? 'This needs the Founder OS server update (FoStaffPay.gs).' : j.error) + '</p></div>'; return; }
      PAYS.data = j; PAYS.at = Date.now(); draw(j);
    });
  }
  /** Booking drawer → Payments: screenshot button, flags and cash status on the payments the caretaker recorded. */
  function payDecorate(box, bookingId) {
    U.api('f.staffadmin.pay.list', { booking_id: bookingId }).then(function (j) {
      if (!j.ok || !box) return;
      j.rows.forEach(function (r) {
        var tr = r.payment_id && $('tr[data-pid="' + r.payment_id + '"]', box), cell = tr && $('.bd-ref', tr); if (!cell) return;
        cell.innerHTML = (r.ref ? 'UTR ' + esc(r.ref) + ' ' : '') + proofCell(r);
      });
      var refresh = function () { PAYS.at = 0; payDecorate(box, bookingId); };
      cashAct(box, j.rows, refresh);
    });
  }

  // ---------------------------------------------------------------- activity ----------------
  function vActivity(body) {
    var d = X.data, bk = {}; (S.data.bookings || []).forEach(function (b) { bk[b.booking_id] = b; });
    body.innerHTML = card('What staff did', 'last 14 days, newest first; the same entries are in each booking\'s history', table(['When', 'Staff', 'What', 'Booking', 'Detail'], d.actions.map(function (a) {
      var b = bk[a.booking_id], det = ''; try { var o = JSON.parse(a.detail || '{}'); det = o.at && /^staff_(arrived|left)$/.test(a.action) ? 'at ' + when(o.at) + (o.late ? ' · late check-out' : '') : o.amount ? inr(o.amount) + (o.method ? ' · ' + o.method : '') : o.bill ? o.bill + (o.total ? ' · ' + inr(o.total) : '') + (o.payment ? ' · ' + o.payment : '') : ''; } catch (e) { det = a.detail; }
      return [esc(when(a.ts)), esc(a.actor), esc(ACT[a.action] || a.action), b ? '<a href="#" data-open="' + esc(b.booking_id) + '">' + esc(b.guest_name || b.booking_id) + '</a> <small class="fo-hint">' + esc(U.propName(b.property_id)) + '</small>' : esc(a.booking_id), esc(det)];
    }), 'Nothing yet.'));
    $$('[data-open]', body).forEach(function (a) { a.onclick = function (e) { e.preventDefault(); U.openBooking(a.dataset.open); }; });
  }

  // ---------------------------------------------------------------- logins & settings ----------------
  function vLogins(body) {
    var d = X.data, st = d.settings;
    var logins = table(['Name', 'Role', 'Login ID (mobile)', 'Villas', 'Language', 'Status', 'Last sign-in', ''], d.logins.map(function (l) {
      return ['<b>' + esc(l.name) + '</b>', l.role === 'manager' ? badge('Chief Surveillance Officer', 'fo-badge--gold') : esc('Caretaker'), esc(l.login_id || '—'), esc(String(l.property_ids || 'all').split(',').map(function (id) { return id === 'all' ? 'All villas' : U.propName(id); }).join(', ')), l.lang === 'en' ? 'English' : 'हिन्दी',
        badge(l.status, l.status === 'active' ? 'fo-badge--ok' : 'fo-badge--muted'), esc(l.last_login ? when(l.last_login) : 'never'),
        (founder() && !l.pin_set ? badge('no PIN yet: make a sign-in code in KYC & monthly pay', 'fo-badge--warn') + ' ' : '') + (founder() ? '<button class="btn btn--sm" data-edit="' + esc(l.login_id) + '">Edit / new PIN</button> <button class="btn btn--sm" data-out="' + esc(l.login_id) + '">Sign out phone</button>' : '')];
    }), 'No staff logins yet.');
    var areaRows = d.places.map(function (p) { return [esc(p.name)].concat(['room', 'bathroom', 'kitchen'].map(function (a) { return founder() ? '<input type="number" min="0" max="12" style="width:70px" data-area="' + esc(p.key) + '|' + a + '" value="' + p.need[a] + '">' : String(p.need[a]); })); });
    body.innerHTML = card('Staff logins', 'staff sign in at /staff/ with their mobile number and a PIN you set', (founder() ? '<div class="fo-toolbar"><button class="btn btn--primary" id="sl-add">+ Add staff login</button></div>' : '') + logins +
      '<p class="fo-hint">A PIN is 6 to 12 digits, typed by you here and kept only as a scrambled digest. A new PIN, or turning a login off, signs that phone out. 5 wrong PINs pause a login for 15 minutes and email you.</p>') +
      card('Settings', '', '<div class="fo-form">' +
        '<label class="fo-field">Check photos with AI' + U.sel('ss-ai', [['on', 'On: works out room / bathroom / kitchen and clean or not'], ['off', 'Off: I check every photo myself']], st.ai) + '</label>' +
        '<label class="fo-field">Email me when staff collect money, check guests in or out, or a photo is not clean' + U.sel('ss-al', [['on', 'On'], ['off', 'Off']], st.alerts) + '</label>' +
        '<label class="fo-field">Evening cleaning review by email' + U.sel('ss-rp', [['on', 'On'], ['off', 'Off (still saved in Daily review)']], st.report || 'on') + '</label>' +
        '<label class="fo-field">Review time (IST)' + U.sel('ss-rh', [16, 17, 18, 19, 20, 21, 22].map(function (h) { return [String(h), h + ':00']; }), String(st.report_hour || 19)) + '</label></div>' +
        '<p class="fo-hint">AI key: ' + (d.ai_ready.gemini ? 'Gemini key found' : 'no Gemini key') + ' · ' + (d.ai_ready.groq ? 'Groq key found' : 'no Groq key') + '. The photo check uses the same free keys as AP Brain (Script Properties GEMINI_API_KEY / GROQ_API_KEY); photos of rooms only, never guests.</p>' +
        '<h4 style="margin:14px 0 6px">Photos needed each day</h4>' + table(['Villa / suite', 'Rooms', 'Bathrooms', 'Kitchens'], areaRows, '') +
        (founder() ? '<div class="fo-toolbar"><button class="btn btn--primary" id="ss-save">Save settings</button></div>' : ''));
    var add = $('#sl-add', body); if (add) add.onclick = function () { loginForm({}); };
    $$('[data-edit]', body).forEach(function (b) { b.onclick = function () { loginForm(d.logins.filter(function (l) { return l.login_id === b.dataset.edit; })[0]); }; });
    $$('[data-out]', body).forEach(function (b) { b.onclick = function () { U.api('f.staffadmin.login.signout', { login_id: b.dataset.out }).then(function (j) { toast(j.ok ? 'Signed out ' + j.ended + ' phone(s)' : j.error, !j.ok); }); }; });
    var sv = $('#ss-save', body); if (sv) sv.onclick = function () {
      var areas = {}; $$('[data-area]', body).forEach(function (i) { var k = i.dataset.area.split('|'), a = k.pop(), key = k.join('|'); (areas[key] = areas[key] || {})[a] = Number(i.value) || 0; });
      U.api('f.staffadmin.settings', { ai: $('#ss-ai', body).value, alerts: $('#ss-al', body).value, report: $('#ss-rp', body).value, report_hour: $('#ss-rh', body).value, areas: areas }).then(function (j) { if (!j.ok) return toast(j.error, true); toast('Saved'); reload(); });
    };
  }
  function loginForm(l, emp) {
    var emps = (S.data.employees || []).filter(function (e) { return e.status === 'active'; }), ids = String(l.property_ids || (emp && emp.property_ids) || 'all').split(',');
    if (emp && !l.login_id) l = { name: emp.name, phone: emp.phone, email: emp.email || '', login_id: String(emp.phone || '').replace(/\D/g, '').slice(-10), emp_id: emp.emp_id, lang: 'hi', status: 'active', property_ids: emp.property_ids || 'all', _new: true };
    var p = U.drawer('<div class="fo-drawer__head"><div><h2 class="serif" style="font-size:24px">' + (l.login_id && !l._new ? 'Edit staff app access' : 'Give staff app access') + '</h2><div class="fo-hint">The staff member signs in at www.apvillasandresorts.in/staff/ (also "Admin login" in the website footer).</div></div><button class="fo-iconbtn" data-close aria-label="Close">' + U.icon('x') + '</button></div>' +
      '<div class="fo-form">' + (emps.length && !l.login_id && !l._new ? '<label class="fo-field full">From your team (People & HR)' + U.sel('sl-emp', [['', 'Choose…']].concat(emps.map(function (e) { return [e.emp_id, e.name + (e.phone ? ' · ' + e.phone : '')]; })), '') + '</label>' : '') +
      '<label class="fo-field">Name (shown in the app and in the guest message)<input id="sl-n" maxlength="60" value="' + esc(l.name || '') + '"></label>' +
      '<label class="fo-field">Mobile number = login ID<input id="sl-id" type="tel" maxlength="14" value="' + esc(l.login_id || '') + '"' + (l.login_id && !l._new ? ' readonly' : '') + '></label>' +
      '<label class="fo-field">Email for their daily work list, updates and the guest review form<input id="sl-em" type="email" maxlength="120" value="' + esc(l.email || '') + '"></label>' +
      '<label class="fo-field">Number guests should call (in the WhatsApp introduction)<input id="sl-ph" type="tel" maxlength="16" value="' + esc(l.phone || '') + '"></label>' +
      '<label class="fo-field">' + (l.login_id && !l._new ? 'New PIN (leave empty to keep the old one)' : 'PIN (6 to 12 digits)') + '<input id="sl-pin" type="password" inputmode="numeric" autocomplete="new-password" maxlength="12"></label>' +
      (l.login_id && !l._new ? '' : '<label class="fo-field" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="sl-setup"> Let him choose his own PIN (I get a one-time code to give him)</label>') +
      '<label class="fo-field">Role' + U.sel('sl-role', [['caretaker', 'Caretaker: arrivals, cleaning photos, bills'], ['manager', 'Chief Surveillance Officer: sees only the cameras you allow and their alerts']], l.role || (emp && emp.role === 'manager' ? 'manager' : 'caretaker')) + '</label>' +
      '<label class="fo-field">App language' + U.sel('sl-lang', [['hi', 'हिन्दी (Hindi)'], ['en', 'English']], l.lang || 'hi') + '</label>' +
      '<label class="fo-field">Status' + U.sel('sl-st', [['active', 'Active'], ['disabled', 'Turned off']], l.status || 'active') + '</label>' +
      '<div class="fo-field full">Villas this login may see<div>' + [['all', 'All villas']].concat((S.data.properties || []).map(function (x) { return [x.property_id, x.name]; })).map(function (o) { return '<label style="display:inline-flex;gap:6px;margin:4px 12px 4px 0"><input type="checkbox" data-pid="' + esc(o[0]) + '"' + (ids.indexOf(o[0]) >= 0 ? ' checked' : '') + '> ' + esc(o[1]) + '</label>'; }).join('') + '</div></div></div>' +
      '<div class="fo-toolbar"><button class="btn btn--primary" id="sl-go">Save</button></div><p class="fo-hint">Tell the PIN to the staff member in person. It is never shown again.</p>');
    var es = $('#sl-emp', p); if (es) es.onchange = function () { var e = emps.filter(function (x) { return x.emp_id === es.value; })[0]; if (!e) return; $('#sl-n', p).value = e.name; $('#sl-id', p).value = String(e.phone || '').replace(/\D/g, '').slice(-10); $('#sl-ph', p).value = e.phone || ''; };
    $('#sl-go', p).onclick = function () {
      var pids = $$('[data-pid]', p).filter(function (c) { return c.checked; }).map(function (c) { return c.dataset.pid; });
      var su = $('#sl-setup', p), setup = !!(su && su.checked);
      U.api('f.staffadmin.login.save', { login: { login_id: $('#sl-id', p).value, name: $('#sl-n', p).value, phone: $('#sl-ph', p).value, email: $('#sl-em', p).value, pin: setup ? '' : $('#sl-pin', p).value, setup: setup, lang: $('#sl-lang', p).value, role: $('#sl-role', p).value, status: $('#sl-st', p).value, emp_id: es && es.value ? es.value : (l.emp_id || ''), property_ids: pids.length ? pids : ['all'] } })
        .then(function (j) { if (!j.ok) return toast(j.error === 'Unknown action.' ? 'This needs the Founder OS server update (FoStaff.gs).' : j.error, true); toast('Saved' + (j.ended ? ' · old phone signed out' : '')); p.parentNode.remove(); if (j.setup && window.FoStaffKyc) window.FoStaffKyc.showCode(j.setup, j.login && j.login.name); reload(); });
    };
  }

  U.VIEWS.staffops = view;
  window.FoStaffAdmin = { render: render, profile: profile, badges: badges, loginForm: loginFormFor, payDecorate: payDecorate };
})();
