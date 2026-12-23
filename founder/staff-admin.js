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
  var ACT = { staff_arrived: 'Guest arrived', staff_left: 'Guest left', staff_arrived_undo: 'Arrival undone', staff_left_undo: 'Departure undone', payment: 'Collected', staff_bill: 'Bill made', staff_bill_paid: 'Bill paid' };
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
  var SUBS = [['review', 'Daily review'], ['today', 'Cleaning today'], ['checklist', 'Room checklist'], ['guests', 'Guest reviews & retention'], ['issues', 'Problems'], ['photos', 'Photo history'], ['bills', 'Staff bills'], ['activity', 'Staff activity'], ['logins', 'Logins & settings']];
  /** People & HR → Staff app & housekeeping (also #/staffops). Its own sub-tabs, so it can sit inside the HR page. */
  function render(box, sub) {
    if (sub) X.sub = sub; X.sub = X.sub || 'review';
    box.innerHTML = '<p class="fo-hint" style="margin:0 0 10px">What your caretakers see and do in the staff app (<a href="/staff/" target="_blank" rel="noopener">/staff/</a>, Hindi first; <a href="/staff/?demo=1" target="_blank" rel="noopener">demo</a>). Give a team member app access from their profile in Team, or under Logins & settings here.</p>' +
      '<div class="fo-tabs" role="tablist">' + SUBS.map(function (t) { return '<button data-sx="' + t[0] + '" class="' + (t[0] === X.sub ? 'is-on' : '') + '">' + esc(t[1]) + '</button>'; }).join('') + '</div><div id="sx"><div class="fo-loading"><div class="fo-spin"></div></div></div>';
    $$('[data-sx]', box).forEach(function (b) { b.onclick = function () { render(box, b.dataset.sx); }; });
    var go = function () { ({ review: vReview, today: vToday, checklist: vChecklist, guests: vGuests, issues: vIssues, photos: vPhotos, bills: vBills, activity: vActivity, logins: vLogins }[X.sub] || vReview)($('#sx', box)); };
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
        return [esc(dm(r.checkout)), esc(r.guest_name), esc(U.propName(r.property_id)), '★'.repeat(Number(r.rating) || 0), esc((r.behaviour || '—') + ' / ' + (r.room_left || '—')),
          esc([r.rules ? 'broke: ' + r.rules : '', r.damage && r.damage !== 'none' ? r.damage + ' damage' + (r.damage_note ? ' (' + r.damage_note + ')' : '') : '', r.keys === 'no' ? 'keys NOT returned' : '', r.items_left ? 'left: ' + r.items_left : ''].filter(String).join('; ') || 'all fine'),
          badge(r.would_host || '—', r.would_host === 'yes' ? 'fo-badge--ok' : r.would_host === 'no' ? 'fo-badge--bad' : 'fo-badge--muted'), esc(r.note || '')];
      }), 'No reviews yet.'));
  }
  function vIssues(body) {
    var d = X.data, list = d.issues || [];
    body.innerHTML = card('Problems reported by staff', 'repairs, supplies running out; you get an email for each', table(['Reported', 'Place', 'Problem', 'Status', ''], list.map(function (x) {
      var pl = (d.places.filter(function (p) { return p.key === x.place; })[0] || {}).name || x.place;
      return [esc(when(x.created_at)) + '<br><small class="fo-hint">' + esc(String(x.created_by || '').replace(/^staff:\d+\s*/, '')) + '</small>', esc(pl), (x.urgent === 'yes' ? badge('urgent', 'fo-badge--bad') + ' ' : '') + esc(x.text) + (x.file_id ? ' <a href="https://drive.google.com/file/d/' + encodeURIComponent(x.file_id) + '/view" target="_blank" rel="noopener">photo</a>' : '') + (x.resolution ? '<br><small class="fo-hint">Fix: ' + esc(x.resolution) + '</small>' : ''),
        badge(x.status, x.status === 'fixed' ? 'fo-badge--ok' : 'fo-badge--warn'), editor() ? (x.status === 'fixed' ? '<button class="btn btn--sm" data-reopen="' + esc(x.issue_id) + '">Reopen</button>' : '<button class="btn btn--sm btn--primary" data-fix="' + esc(x.issue_id) + '">Mark fixed</button>') : ''];
    }), 'No problems reported.'));
    $$('[data-fix]', body).forEach(function (b) { b.onclick = function () { var n = prompt('What was done? (optional)', '') ; if (n === null) return; U.api('f.staffadmin.issue.resolve', { issue_id: b.dataset.fix, note: n }).then(function (j) { if (!j.ok) return toast(j.error, true); toast('Marked fixed'); reload(); }); }; });
    $$('[data-reopen]', body).forEach(function (b) { b.onclick = function () { U.api('f.staffadmin.issue.resolve', { issue_id: b.dataset.reopen, status: 'open' }).then(function () { reload(); }); }; });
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
  function photoRow(p, d) {
    var place = (d.places.filter(function (x) { return x.key === p.place; })[0] || {}).name || p.place;
    return [esc(when(p.taken_at)), esc(place), esc(AREA[p.area] || p.area) + (p.area_source === 'staff' ? ' <small class="fo-hint">(staff)</small>' : ''), verdict(p) + (p.note_en ? '<br><small>' + esc(p.note_en) + '</small>' : '') + (p.review_note ? '<br><small class="fo-hint">You: ' + esc(p.review_note) + '</small>' : ''),
      esc(String(p.taken_by || '').replace(/^staff:\d+\s*/, '')), '<a class="btn btn--sm" href="https://drive.google.com/file/d/' + encodeURIComponent(p.file_id || '') + '/view" target="_blank" rel="noopener">Open photo</a>' +
      (editor() ? ' <button class="btn btn--sm" data-ok="' + esc(p.photo_id) + '">Approve</button> <button class="btn btn--sm btn--danger" data-redo="' + esc(p.photo_id) + '">Redo</button>' : '')];
  }
  function wireReview(body) {
    $$('[data-ok]', body).forEach(function (b) { b.onclick = function () { review(b.dataset.ok, 'ok', ''); }; });
    $$('[data-redo]', body).forEach(function (b) { b.onclick = function () { var note = prompt('What should the staff fix? (they see this in the app)', ''); if (note === null) return; review(b.dataset.redo, 'redo', note); }; });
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
    body.innerHTML = card('Last 14 days', d.photos.length + ' photos · saved in your Google Drive folder "AP Villas Staff Photos"', table(['Time', 'Place', 'Area', 'Check', 'By', ''], d.photos.slice(0, 300).map(function (p) { return photoRow(p, d); }), 'No photos yet.'));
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

  // ---------------------------------------------------------------- activity ----------------
  function vActivity(body) {
    var d = X.data, bk = {}; (S.data.bookings || []).forEach(function (b) { bk[b.booking_id] = b; });
    body.innerHTML = card('What staff did', 'last 14 days, newest first; the same entries are in each booking\'s history', table(['When', 'Staff', 'What', 'Booking', 'Detail'], d.actions.map(function (a) {
      var b = bk[a.booking_id], det = ''; try { var o = JSON.parse(a.detail || '{}'); det = o.amount ? inr(o.amount) + (o.method ? ' · ' + o.method : '') : o.bill ? o.bill + (o.total ? ' · ' + inr(o.total) : '') + (o.payment ? ' · ' + o.payment : '') : ''; } catch (e) { det = a.detail; }
      return [esc(when(a.ts)), esc(a.actor), esc(ACT[a.action] || a.action), b ? '<a href="#" data-open="' + esc(b.booking_id) + '">' + esc(b.guest_name || b.booking_id) + '</a> <small class="fo-hint">' + esc(U.propName(b.property_id)) + '</small>' : esc(a.booking_id), esc(det)];
    }), 'Nothing yet.'));
    $$('[data-open]', body).forEach(function (a) { a.onclick = function (e) { e.preventDefault(); U.openBooking(a.dataset.open); }; });
  }

  // ---------------------------------------------------------------- logins & settings ----------------
  function vLogins(body) {
    var d = X.data, st = d.settings;
    var logins = table(['Name', 'Login ID (mobile)', 'Villas', 'Language', 'Status', 'Last sign-in', ''], d.logins.map(function (l) {
      return ['<b>' + esc(l.name) + '</b>', esc(l.login_id || '—'), esc(String(l.property_ids || 'all').split(',').map(function (id) { return id === 'all' ? 'All villas' : U.propName(id); }).join(', ')), l.lang === 'en' ? 'English' : 'हिन्दी',
        badge(l.status, l.status === 'active' ? 'fo-badge--ok' : 'fo-badge--muted'), esc(l.last_login ? when(l.last_login) : 'never'),
        founder() ? '<button class="btn btn--sm" data-edit="' + esc(l.login_id) + '">Edit / new PIN</button> <button class="btn btn--sm" data-out="' + esc(l.login_id) + '">Sign out phone</button>' : ''];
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
    var p = U.drawer('<div class="fo-drawer__head"><div><h2 class="serif" style="font-size:24px">' + (l.login_id && !l._new ? 'Edit staff app access' : 'Give staff app access') + '</h2><div class="fo-hint">The staff member signs in at www.apvillasandresorts.in/staff/ (also "Staff login" in the website footer).</div></div><button class="fo-iconbtn" data-close aria-label="Close">' + U.icon('x') + '</button></div>' +
      '<div class="fo-form">' + (emps.length && !l.login_id && !l._new ? '<label class="fo-field full">From your team (People & HR)' + U.sel('sl-emp', [['', 'Choose…']].concat(emps.map(function (e) { return [e.emp_id, e.name + (e.phone ? ' · ' + e.phone : '')]; })), '') + '</label>' : '') +
      '<label class="fo-field">Name (shown in the app and in the guest message)<input id="sl-n" maxlength="60" value="' + esc(l.name || '') + '"></label>' +
      '<label class="fo-field">Mobile number = login ID<input id="sl-id" type="tel" maxlength="14" value="' + esc(l.login_id || '') + '"' + (l.login_id && !l._new ? ' readonly' : '') + '></label>' +
      '<label class="fo-field">Email for their daily work list, updates and the guest review form<input id="sl-em" type="email" maxlength="120" value="' + esc(l.email || '') + '"></label>' +
      '<label class="fo-field">Number guests should call (in the WhatsApp introduction)<input id="sl-ph" type="tel" maxlength="16" value="' + esc(l.phone || '') + '"></label>' +
      '<label class="fo-field">' + (l.login_id && !l._new ? 'New PIN (leave empty to keep the old one)' : 'PIN (6 to 12 digits)') + '<input id="sl-pin" type="password" inputmode="numeric" autocomplete="new-password" maxlength="12"></label>' +
      '<label class="fo-field">App language' + U.sel('sl-lang', [['hi', 'हिन्दी (Hindi)'], ['en', 'English']], l.lang || 'hi') + '</label>' +
      '<label class="fo-field">Status' + U.sel('sl-st', [['active', 'Active'], ['disabled', 'Turned off']], l.status || 'active') + '</label>' +
      '<div class="fo-field full">Villas this login may see<div>' + [['all', 'All villas']].concat((S.data.properties || []).map(function (x) { return [x.property_id, x.name]; })).map(function (o) { return '<label style="display:inline-flex;gap:6px;margin:4px 12px 4px 0"><input type="checkbox" data-pid="' + esc(o[0]) + '"' + (ids.indexOf(o[0]) >= 0 ? ' checked' : '') + '> ' + esc(o[1]) + '</label>'; }).join('') + '</div></div></div>' +
      '<div class="fo-toolbar"><button class="btn btn--primary" id="sl-go">Save</button></div><p class="fo-hint">Tell the PIN to the staff member in person. It is never shown again.</p>');
    var es = $('#sl-emp', p); if (es) es.onchange = function () { var e = emps.filter(function (x) { return x.emp_id === es.value; })[0]; if (!e) return; $('#sl-n', p).value = e.name; $('#sl-id', p).value = String(e.phone || '').replace(/\D/g, '').slice(-10); $('#sl-ph', p).value = e.phone || ''; };
    $('#sl-go', p).onclick = function () {
      var pids = $$('[data-pid]', p).filter(function (c) { return c.checked; }).map(function (c) { return c.dataset.pid; });
      U.api('f.staffadmin.login.save', { login: { login_id: $('#sl-id', p).value, name: $('#sl-n', p).value, phone: $('#sl-ph', p).value, email: $('#sl-em', p).value, pin: $('#sl-pin', p).value, lang: $('#sl-lang', p).value, status: $('#sl-st', p).value, emp_id: es && es.value ? es.value : (l.emp_id || ''), property_ids: pids.length ? pids : ['all'] } })
        .then(function (j) { if (!j.ok) return toast(j.error === 'Unknown action.' ? 'This needs the Founder OS server update (FoStaff.gs).' : j.error, true); toast('Saved' + (j.ended ? ' · old phone signed out' : '')); p.parentNode.remove(); reload(); });
    };
  }

  U.VIEWS.staffops = view;
  window.FoStaffAdmin = { render: render, profile: profile, badges: badges, loginForm: loginFormFor };
})();
