/**
 * AP Villas Founder OS · Aarti bookings (back end: docs/founder-os/FoAarti.gs). Menu: Bookings → Aarti Bookings.
 *   - Bookings: guest, aarti date, package (or a one-off custom package), amount, the agent or pandit it went through and their commission.
 *     The package rate and the person's commission fill in by themselves and can be changed on each booking.
 *     Totals for the period: bookings, booking value, commission, net after commission, commission still to settle.
 *   - Packages: name, aarti, rate. Add, edit, switch off. Custom packages made on a booking can be kept here.
 *   - Agents & pandits: usual commission (₹) and a different amount for a package where needed.
 * Nothing here pays or messages anyone: each button only records what you did.
 */
(function () {
  'use strict';
  var U = window.FoUI; if (!U) return;
  var esc = U.esc, $ = U.$, $$ = U.$$, inr = U.inr, dm = U.dm, dmy = U.dmy, toast = U.toast;
  var X = { data: null, at: 0, f: { period: 'this_month', who: 'all', q: '', status: 'live' } };
  // Package names from the website's Aarti Packages page (aarti-packages.html). Names only: rates are yours to set.
  var SITE_PACKAGES = ['Bhasma Aarti at Mahakaleshwar', 'Rudrabhishek at Mahakaleshwar', 'Sandhya and Shayan aarti', 'Kaal Sarp Dosh puja', 'Mangal Dosh Bhat Pooja', 'Mahamrityunjaya jaap', 'Navgraha Shanti puja',
    'Shipra aarti at Ram Ghat', 'Harsiddhi Mata aarti and Deep Stambh', 'Kaal Bhairav darshan and offering', 'Pind daan and Pitru Dosh puja', 'Deepdaan on the Shipra', 'Satyanarayan katha or griha puja at your villa'];
  var KIND = { agent: 'Agent', pandit: 'Pandit' };
  function S() { return U.S || {}; }
  function role() { return (S().user && S().user.role) || 'viewer'; }
  function canEdit() { return role() === 'founder' || role() === 'manager'; }
  function canDelete() { return role() === 'founder'; }
  function n(v) { var x = Number(String(v == null ? '' : v).replace(/[₹,\s]/g, '')); return isFinite(x) ? x : 0; }
  function money(v) { return v === '' || v == null ? '—' : inr(n(v)); }
  function badge(t, cls) { return '<span class="fo-badge' + (cls ? ' ' + cls : '') + '">' + esc(t) + '</span>'; }
  function card(title, sub, body, tools) { return '<div class="fo-card"><h3>' + esc(title) + (sub ? ' <small>' + esc(sub) + '</small>' : '') + (tools ? '<span class="fo-card__tools">' + tools + '</span>' : '') + '</h3>' + body + '</div>'; }
  function kpi(label, value, note) { return '<div class="fo-card"><div class="fo-kpi__label">' + esc(label) + '</div><div class="fo-kpi__value">' + esc(value) + '</div>' + (note ? '<div class="fo-kpi__cmp"><span class="flat">' + esc(note) + '</span></div>' : '') + '</div>'; }
  function need(j) { return j && j.error === 'Unknown action.' ? 'This needs the Founder OS server update (FoAarti.gs).' : (j && j.error) || 'Something went wrong.'; }
  function fetchData() { return U.api('f.aarti.list', {}).then(function (j) { if (!j.ok) throw new Error(need(j)); X.data = j; X.at = Date.now(); return j; }); }
  function pkgById(id) { return (X.data.packages || []).filter(function (p) { return p.pkg_id === id; })[0]; }
  function partnerById(id) { return (X.data.partners || []).filter(function (p) { return p.partner_id === id; })[0]; }
  function today() { return U.today(); }
  function addDays(d, k) { var t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + k); return t.toISOString().slice(0, 10); }
  function period(p) {
    var t = today(), m0 = t.slice(0, 8) + '01';
    if (p === 'this_month') return [m0, addDays(addDays(m0, 32).slice(0, 8) + '01', -1)];
    if (p === 'last_month') { var lm = addDays(m0, -1).slice(0, 8) + '01'; return [lm, addDays(m0, -1)]; }
    if (p === 'next30') return [t, addDays(t, 30)];
    if (p === 'last90') return [addDays(t, -90), t];
    return ['0000-00-00', '9999-12-31'];
  }
  /** What the person usually earns on this package: the package amount if set, else their usual amount. */
  function commissionFor(partner, pkgId) {
    if (!partner) return 0;
    var pc = partner.pkg_commissions || {};
    if (pkgId && pc[pkgId] !== undefined && pc[pkgId] !== '') return n(pc[pkgId]);
    return partner.commission === '' ? '' : n(partner.commission);
  }
  function sum(rows, f) { return rows.reduce(function (s, r) { return s + n(f(r)); }, 0); }

  // ------------------------------------------------------------ page ------------------------------------------------------------
  function view(page) {
    var T = U.tabs('aarti', [['bookings', 'Bookings'], ['packages', 'Packages & rates'], ['partners', 'Agents & pandits']]);
    page.innerHTML = U.hello('Aarti bookings', 'Aarti and puja packages you book for guests, who you booked them through, and their commission.') + T.html + '<div id="aa-body"><div class="fo-loading"><div class="fo-spin"></div></div></div>';
    U.wireTabs(page, 'aarti');
    var body = $('#aa-body', page);
    (X.data && Date.now() - X.at < 60000 ? Promise.resolve(X.data) : fetchData()).then(function () {
      if (T.cur === 'packages') drawPackages(body); else if (T.cur === 'partners') drawPartners(body); else drawBookings(body);
    }, function (e) { body.innerHTML = '<div class="fo-card"><b>Could not load aarti bookings.</b><p class="fo-hint">' + esc(e.message) + '</p></div>'; });
  }
  function refresh() { X.at = 0; U.renderPage(); }

  // ------------------------------------------------------------ bookings ------------------------------------------------------------
  function filtered() {
    var f = X.f, r = period(f.period), q = f.q.trim().toLowerCase();
    return X.data.bookings.filter(function (b) {
      if (b.aarti_date < r[0] || b.aarti_date > r[1]) return false;
      if (f.who !== 'all' && (f.who === 'direct' ? b.partner_id : b.partner_id !== f.who)) return false;
      if (f.status === 'live' && b.status === 'cancelled') return false;
      if (f.status !== 'live' && f.status !== 'all' && b.status !== f.status) return false;
      if (q && [b.guest_name, b.guest_phone, b.pkg_name, b.aarti, b.partner_name, b.note, b.aarti_id].join(' ').toLowerCase().indexOf(q) < 0) return false;
      return true;
    }).sort(function (a, b) { return a.aarti_date < b.aarti_date ? 1 : a.aarti_date > b.aarti_date ? -1 : String(b.created_at).localeCompare(String(a.created_at)); });
  }
  function drawBookings(body) {
    var d = X.data, rows = filtered(), live = rows.filter(function (b) { return b.status !== 'cancelled'; });
    var amt = sum(live, function (b) { return b.amount; }), com = sum(live, function (b) { return b.commission; });
    var due = sum(live.filter(function (b) { return !b.commission_paid && b.partner_id; }), function (b) { return b.commission; });
    var who = [['all', 'Everyone'], ['direct', 'Direct (no agent)']].concat(d.partners.map(function (p) { return [p.partner_id, p.name + ' · ' + (KIND[p.kind] || p.kind)]; }));
    var owed = {}; d.bookings.forEach(function (b) { if (b.status === 'cancelled' || b.commission_paid || !b.partner_id || !n(b.commission)) return; var o = owed[b.partner_id] || (owed[b.partner_id] = { id: b.partner_id, name: b.partner_name, kind: b.partner_kind, amt: 0, ids: [] }); o.amt += n(b.commission); o.ids.push(b.aarti_id); });
    var owedList = Object.keys(owed).map(function (k) { return owed[k]; }).sort(function (a, b) { return b.amt - a.amt; });
    body.innerHTML =
      '<div class="fo-toolbar aa-filters">' + (canEdit() ? '<button class="btn btn--primary" id="aa-new">+ Add aarti booking</button>' : '') +
      U.sel('aa-period', [['this_month', 'This month'], ['last_month', 'Last month'], ['next30', 'Next 30 days'], ['last90', 'Last 90 days'], ['all', 'All dates']], X.f.period) +
      U.sel('aa-who', who, X.f.who) + U.sel('aa-st', [['live', 'Not cancelled'], ['booked', 'Booked'], ['done', 'Done'], ['cancelled', 'Cancelled'], ['all', 'All']], X.f.status) +
      '<input class="fo-input" id="aa-q" placeholder="Search guest, package, agent…" value="' + esc(X.f.q) + '"></div>' +
      '<div class="fo-grid fo-grid--kpi">' + kpi('Aarti bookings', String(live.length), rows.length > live.length ? (rows.length - live.length) + ' cancelled not counted' : '') + kpi('Booking value', inr(amt), 'what guests pay') +
      kpi('Commission', inr(com), 'to agents and pandits') + kpi('Net after commission', inr(amt - com), amt ? Math.round((amt - com) / amt * 100) + '% of booking value' : '') + kpi('Commission to settle', inr(due), 'in this view') + '</div>' +
      (d.packages.length ? '' : '<div class="fo-note" style="margin:12px 0">No packages yet. Open <a href="#/aarti/packages">Packages &amp; rates</a> to add yours (you can start with the names from your website and add the rates).</div>') +
      card('Bookings', rows.length + ' shown · newest aarti date first', rows.length ? '<div class="aa-list">' + rows.map(rowHtml).join('') + '</div>' : '<div class="fo-empty">No aarti bookings for these filters yet.' + (canEdit() ? ' Tap “Add aarti booking” to record one.' : '') + '</div>',
        '<button class="btn btn--sm" id="aa-csv">CSV</button>') +
      (owedList.length ? card('Commission to settle', 'all dates · bookings not cancelled', '<div class="aa-list">' + owedList.map(function (o) {
        return '<div class="aa-row"><div class="aa-row__main"><b>' + esc(o.name) + '</b> ' + badge(KIND[o.kind] || o.kind) + '<div class="fo-hint">' + o.ids.length + ' booking' + (o.ids.length === 1 ? '' : 's') + '</div></div><div class="aa-row__money"><b>' + inr(o.amt) + '</b>' +
          (canEdit() ? '<button class="btn btn--sm" data-settle="' + esc(o.id) + '">Mark settled</button>' : '') + '</div></div>';
      }).join('') + '</div><p class="fo-hint">“Mark settled” only records that you have paid them; it does not send money.</p>') : '');
    $('#aa-period', body).onchange = function () { X.f.period = this.value; drawBookings(body); };
    $('#aa-who', body).onchange = function () { X.f.who = this.value; drawBookings(body); };
    $('#aa-st', body).onchange = function () { X.f.status = this.value; drawBookings(body); };
    var q = $('#aa-q', body); q.oninput = function () { X.f.q = q.value; clearTimeout(q._t); q._t = setTimeout(function () { var pos = q.selectionStart; drawBookings(body); var q2 = $('#aa-q', body); q2.focus(); try { q2.setSelectionRange(pos, pos); } catch (e) {} }, 250); };
    var nb = $('#aa-new', body); if (nb) nb.onclick = function () { bookingForm(null); };
    $$('[data-aa]', body).forEach(function (el) { el.onclick = function () { bookingForm(X.data.bookings.filter(function (b) { return b.aarti_id === el.dataset.aa; })[0]); }; });
    $$('[data-settle]', body).forEach(function (el) { el.onclick = function () {
      var o = owed[el.dataset.settle]; if (!confirm('Record ' + inr(o.amt) + ' commission as settled with ' + o.name + ' (' + o.ids.length + ' bookings)? This does not send money.')) return;
      el.disabled = true; U.api('f.aarti.paid', { ids: o.ids, paid: true }).then(function (j) { if (!j.ok) { el.disabled = false; return toast(need(j), true); } toast('Recorded as settled'); refresh(); });
    }; });
    $('#aa-csv', body).onclick = function () {
      U.csvDownload('ap-villas-aarti-bookings-' + today(), ['aarti_id', 'aarti_date', 'guest', 'phone', 'people', 'package', 'aarti', 'amount', 'through', 'agent_or_pandit', 'commission', 'net', 'status', 'guest_paid', 'commission_settled', 'settled_on', 'stay_booking', 'note'],
        rows.map(function (b) { return [b.aarti_id, b.aarti_date, b.guest_name, b.guest_phone, b.persons, b.pkg_name, b.aarti, n(b.amount), b.partner_kind, b.partner_name, n(b.commission), n(b.amount) - n(b.commission), b.status, b.guest_paid ? 'yes' : 'no', b.commission_paid ? 'yes' : 'no', b.commission_paid_on, b.stay_booking_id, b.note]; }));
    };
  }
  function rowHtml(b) {
    var cancelled = b.status === 'cancelled', net = n(b.amount) - n(b.commission);
    var tags = [cancelled ? badge('cancelled', 'fo-badge--bad') : b.status === 'done' ? badge('done', 'fo-badge--muted') : badge(b.aarti_date < today() ? 'booked · date passed' : 'booked', b.aarti_date < today() ? 'fo-badge--warn' : ''),
      b.guest_paid ? badge('guest paid', 'fo-badge--ok') : badge('guest not paid yet', 'fo-badge--warn'),
      b.partner_id && n(b.commission) ? (b.commission_paid ? badge('commission settled', 'fo-badge--ok') : badge('commission to settle', 'fo-badge--warn')) : ''].join(' ');
    return '<button type="button" class="aa-row' + (cancelled ? ' is-off' : '') + '" data-aa="' + esc(b.aarti_id) + '"' + (canEdit() ? '' : ' disabled') + '>' +
      '<div class="aa-row__date"><b>' + esc(dm(b.aarti_date)) + '</b><span>' + esc(b.aarti_date.slice(0, 4)) + '</span></div>' +
      '<div class="aa-row__main"><b>' + esc(b.guest_name) + '</b>' + (b.persons ? ' <span class="fo-hint">· ' + esc(b.persons) + ' people</span>' : '') +
      '<div>' + esc(b.pkg_name) + (b.aarti && b.aarti !== b.pkg_name ? ' <span class="fo-hint">· ' + esc(b.aarti) + '</span>' : '') + (!b.pkg_id ? ' ' + badge('custom', 'fo-badge--gold') : '') + '</div>' +
      '<div class="fo-hint">' + (b.partner_id ? 'via ' + esc(b.partner_name) + ' (' + esc(KIND[b.partner_kind] || b.partner_kind) + ')' : 'direct, no agent') + '</div><div class="aa-tags">' + tags + '</div></div>' +
      '<div class="aa-row__money"><b>' + money(b.amount) + '</b><span class="fo-hint">commission ' + money(b.commission) + '</span><span class="aa-net">net ' + inr(net) + '</span></div></button>';
  }

  function bookingForm(b) {
    var d = X.data, edit = !!b; b = b || { aarti_date: today(), status: 'booked' };
    var pkgs = d.packages.filter(function (p) { return p.active || p.pkg_id === b.pkg_id; });
    var custom = edit && !b.pkg_id;
    var partners = d.partners.filter(function (p) { return p.active || p.partner_id === b.partner_id; });
    var stays = (S().data && S().data.bookings || []).filter(function (s) { return U.liveStay(s) && s.checkout >= addDays(today(), -30); }).sort(function (x, y) { return x.checkin < y.checkin ? -1 : 1; }).slice(0, 80);
    var pOpts = [['', 'Choose a package…']].concat(pkgs.map(function (p) { return [p.pkg_id, p.name + (p.rate !== '' ? ' · ' + inr(p.rate) : '')]; })).concat([['__custom', '+ Custom package for this booking…']]);
    var wOpts = [['', 'Direct, no agent or pandit']].concat(partners.filter(function (p) { return p.kind === 'agent'; }).map(function (p) { return [p.partner_id, 'Agent · ' + p.name]; }))
      .concat(partners.filter(function (p) { return p.kind === 'pandit'; }).map(function (p) { return [p.partner_id, 'Pandit · ' + p.name]; }));
    var sOpts = [['', 'Not linked to a stay']].concat(stays.map(function (s) { return [s.booking_id, (s.guest_name || 'Guest') + ' · ' + U.propName(s.property_id) + ' · ' + dm(s.checkin) + '–' + dm(s.checkout)]; }));
    var p = U.drawer('<div class="fo-drawer__head"><div><h2 class="serif" style="font-size:24px">' + (edit ? 'Edit aarti booking' : 'New aarti booking') + '</h2>' + (edit ? '<div class="fo-hint">' + esc(b.aarti_id) + ' · added ' + esc(dmy(String(b.created_at).slice(0, 10))) + (b.created_by ? ' by ' + esc(b.created_by) : '') + '</div>' : '') + '</div><button class="fo-iconbtn" data-close aria-label="Close">' + U.icon('x') + '</button></div>' +
      '<div class="fo-form">' +
      '<label class="fo-field">Aarti date<input id="af-date" type="date" value="' + esc(b.aarti_date || '') + '"></label>' +
      '<label class="fo-field">Staying guest (optional)' + U.sel('af-stay', sOpts, b.stay_booking_id || '') + '</label>' +
      '<label class="fo-field">Guest name<input id="af-guest" maxlength="80" value="' + esc(b.guest_name || '') + '" autocomplete="off"></label>' +
      '<label class="fo-field">Phone (optional)<input id="af-phone" inputmode="tel" maxlength="16" value="' + esc(b.guest_phone || '') + '"></label>' +
      '<label class="fo-field full">Aarti / package' + U.sel('af-pkg', pOpts, custom ? '__custom' : (b.pkg_id || '')) + '</label>' +
      '<div class="full aa-custom"' + (custom ? '' : ' hidden') + '><div class="fo-form">' +
      '<label class="fo-field">Custom package name<input id="af-cname" maxlength="80" value="' + esc(custom ? b.pkg_name : '') + '" placeholder="e.g. Rudrabhishek + Bhasma Aarti for 6"></label>' +
      '<label class="fo-field">Which aarti / puja (optional)<input id="af-aarti" maxlength="80" value="' + esc(b.aarti || '') + '"></label>' +
      '<label class="fo-field full aa-check"><input type="checkbox" id="af-keep"> Also save it in my packages for next time</label></div></div>' +
      '<label class="fo-field">People (optional)<input id="af-persons" type="number" min="1" max="200" inputmode="numeric" value="' + esc(b.persons || '') + '"></label>' +
      '<label class="fo-field">Booking amount (₹)<input id="af-amount" inputmode="decimal" value="' + esc(b.amount === undefined ? '' : b.amount) + '" placeholder="what the guest pays"></label>' +
      '<label class="fo-field">Booked through' + U.sel('af-who', wOpts, b.partner_id || '') + '</label>' +
      '<label class="fo-field">Their commission (₹)<input id="af-com" inputmode="decimal" value="' + esc(b.commission === undefined ? '' : b.commission) + '"></label>' +
      '<div class="full aa-netline" id="af-net"></div>' +
      '<label class="fo-field">Status' + U.sel('af-status', [['booked', 'Booked'], ['done', 'Done (aarti happened)'], ['cancelled', 'Cancelled']], b.status || 'booked') + '</label>' +
      '<label class="fo-field">Note (optional)<input id="af-note" maxlength="300" value="' + esc(b.note || '') + '"></label>' +
      '<label class="fo-field aa-check"><input type="checkbox" id="af-gpaid"' + (b.guest_paid ? ' checked' : '') + '> Guest has paid</label>' +
      '<label class="fo-field aa-check"><input type="checkbox" id="af-cpaid"' + (b.commission_paid ? ' checked' : '') + '> Commission settled with the agent / pandit</label>' +
      '</div><div class="fo-msg" id="af-msg"></div>' +
      '<div class="fo-toolbar"><button class="btn btn--primary" id="af-save">' + (edit ? 'Save changes' : 'Save booking') + '</button>' + (edit && canDelete() ? '<button class="btn" id="af-del">Delete</button>' : '') + '</div>' +
      '<p class="fo-hint">The amount fills from the package rate and the commission from what you set for the agent or pandit. Change either for this booking if it was different.</p>');
    var touched = { amount: edit, com: edit }, cid = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    function el(id) { return $('#' + id, p); }
    function net() { var a = n(el('af-amount').value), c = el('af-who').value ? n(el('af-com').value) : 0; el('af-net').innerHTML = el('af-amount').value ? 'Net to you after commission: <b>' + inr(a - c) + '</b>' : ''; }
    function fill() {
      var pk = el('af-pkg').value, isC = pk === '__custom'; $('.aa-custom', p).hidden = !isC;
      var pkg = isC ? null : pkgById(pk);
      if (!touched.amount && pkg && pkg.rate !== '') el('af-amount').value = pkg.rate;
      var who = partnerById(el('af-who').value);
      el('af-com').disabled = !who; if (!who) el('af-com').value = '';
      if (who && !touched.com) { var c = commissionFor(who, isC ? '' : pk); el('af-com').value = c === '' ? '' : c; }
      net();
    }
    el('af-pkg').onchange = fill; el('af-who').onchange = function () { touched.com = false; fill(); };
    el('af-amount').oninput = function () { touched.amount = true; net(); }; el('af-com').oninput = function () { touched.com = true; net(); };
    el('af-stay').onchange = function () { var s = stays.filter(function (x) { return x.booking_id === el('af-stay').value; })[0]; if (s && !el('af-guest').value) el('af-guest').value = s.guest_name || ''; };
    fill();
    el('af-save').onclick = function () {
      var pk = el('af-pkg').value, msg = el('af-msg');
      var args = { aarti_id: edit ? b.aarti_id : '', client_id: edit ? '' : cid, aarti_date: el('af-date').value, guest_name: el('af-guest').value, guest_phone: el('af-phone').value, persons: el('af-persons').value,
        pkg_id: pk === '__custom' ? '' : pk, custom_name: pk === '__custom' ? el('af-cname').value : '', aarti: pk === '__custom' ? el('af-aarti').value : (edit && b.pkg_id === pk ? b.aarti : ''), save_package: pk === '__custom' && el('af-keep').checked,
        amount: el('af-amount').value, partner_id: el('af-who').value, commission: el('af-who').value ? el('af-com').value : '', status: el('af-status').value, note: el('af-note').value,
        guest_paid: el('af-gpaid').checked, commission_paid: el('af-cpaid').checked, stay_booking_id: el('af-stay').value };
      if (!args.guest_name.trim()) { msg.className = 'fo-msg'; msg.textContent = 'Add the guest name.'; return; }
      if (!pk) { msg.className = 'fo-msg'; msg.textContent = 'Choose a package, or a custom one.'; return; }
      el('af-save').disabled = true; msg.className = 'fo-msg'; msg.textContent = 'Saving…';
      U.api('f.aarti.save', { booking: args }).then(function (j) {
        el('af-save').disabled = false;
        if (!j.ok) { msg.textContent = need(j); return; }
        p.parentNode.remove(); toast(edit ? 'Booking updated' : 'Aarti booking saved'); refresh();
      }, function (e) { el('af-save').disabled = false; msg.textContent = e.message; });
    };
    var del = el('af-del'); if (del) del.onclick = function () {
      if (!confirm('Delete this aarti booking for ' + b.guest_name + '? To keep a record, set the status to Cancelled instead.')) return;
      U.api('f.aarti.delete', { aarti_id: b.aarti_id }).then(function (j) { if (!j.ok) return toast(need(j), true); p.parentNode.remove(); toast('Deleted'); refresh(); });
    };
  }

  // ------------------------------------------------------------ packages ------------------------------------------------------------
  function drawPackages(body) {
    var d = X.data, used = {}; d.bookings.forEach(function (b) { if (b.pkg_id && b.status !== 'cancelled') used[b.pkg_id] = (used[b.pkg_id] || 0) + 1; });
    var list = d.packages.slice().sort(function (a, b) { return (b.active - a.active) || a.name.localeCompare(b.name); });
    var missing = SITE_PACKAGES.filter(function (nm) { return !d.packages.some(function (p) { return p.name.toLowerCase() === nm.toLowerCase(); }); });
    body.innerHTML = '<div class="fo-toolbar">' + (canEdit() ? '<button class="btn btn--primary" id="ap-new">+ Add package</button>' + (missing.length ? '<button class="btn" id="ap-seed">Add the ' + missing.length + ' packages from my website</button>' : '') : '') + '</div>' +
      card('Packages & rates', 'the rate fills the booking amount; change it on any booking', list.length ? '<div class="aa-list">' + list.map(function (pk) {
        return '<button type="button" class="aa-row' + (pk.active ? '' : ' is-off') + '" data-pk="' + esc(pk.pkg_id) + '"' + (canEdit() ? '' : ' disabled') + '><div class="aa-row__main"><b>' + esc(pk.name) + '</b> ' + (pk.kind === 'custom' ? badge('custom', 'fo-badge--gold') : '') + (pk.active ? '' : badge('switched off', 'fo-badge--muted')) +
          (pk.aarti ? '<div class="fo-hint">' + esc(pk.aarti) + '</div>' : '') + (pk.note ? '<div class="fo-hint">' + esc(pk.note) + '</div>' : '') + '</div><div class="aa-row__money"><b>' + (pk.rate === '' ? '<span class="fo-hint">rate not set</span>' : inr(pk.rate)) + '</b><span class="fo-hint">' + (used[pk.pkg_id] || 0) + ' booking' + (used[pk.pkg_id] === 1 ? '' : 's') + '</span></div></button>';
      }).join('') + '</div>' : '<div class="fo-empty">No packages yet.' + (canEdit() ? ' Add your own, or start with the package names from your website and fill in the rates.' : '') + '</div>');
    var nb = $('#ap-new', body); if (nb) nb.onclick = function () { pkgForm(null); };
    var sd = $('#ap-seed', body); if (sd) sd.onclick = function () {
      if (!confirm('Add these ' + missing.length + ' packages from your Aarti Packages page?\n\n' + missing.join('\n') + '\n\nOnly the names are added. You set each rate.')) return;
      sd.disabled = true; U.api('f.aarti.pkg.seed', { names: missing }).then(function (j) { if (!j.ok) { sd.disabled = false; return toast(need(j), true); } toast(j.added + ' packages added. Tap one to set its rate.'); refresh(); });
    };
    $$('[data-pk]', body).forEach(function (el) { el.onclick = function () { pkgForm(pkgById(el.dataset.pk)); }; });
  }
  function pkgForm(pk) {
    var edit = !!pk; pk = pk || { active: true, rate: '' };
    var p = U.drawer('<div class="fo-drawer__head"><h2 class="serif" style="font-size:24px">' + (edit ? 'Edit package' : 'New package') + '</h2><button class="fo-iconbtn" data-close aria-label="Close">' + U.icon('x') + '</button></div>' +
      '<div class="fo-form"><label class="fo-field full">Package name<input id="pf-name" maxlength="80" value="' + esc(pk.name || '') + '"></label>' +
      '<label class="fo-field">Which aarti / puja (optional)<input id="pf-aarti" maxlength="80" value="' + esc(pk.aarti || '') + '"></label>' +
      '<label class="fo-field">Rate for the guest (₹)<input id="pf-rate" inputmode="decimal" value="' + esc(pk.rate) + '" placeholder="leave blank if it changes each time"></label>' +
      '<label class="fo-field full">What is included (optional)<input id="pf-note" maxlength="300" value="' + esc(pk.note || '') + '"></label>' +
      '<label class="fo-field full aa-check"><input type="checkbox" id="pf-active"' + (pk.active ? ' checked' : '') + '> Offer this package (untick to hide it from new bookings)</label></div>' +
      '<div class="fo-msg" id="pf-msg"></div><div class="fo-toolbar"><button class="btn btn--primary" id="pf-save">Save</button>' + (edit && canDelete() ? '<button class="btn" id="pf-del">Delete</button>' : '') + '</div>');
    $('#pf-save', p).onclick = function () {
      var m = $('#pf-msg', p); m.textContent = 'Saving…';
      U.api('f.aarti.pkg.save', { pkg: { pkg_id: edit ? pk.pkg_id : '', name: $('#pf-name', p).value, aarti: $('#pf-aarti', p).value, rate: $('#pf-rate', p).value, note: $('#pf-note', p).value, active: $('#pf-active', p).checked, kind: pk.kind } })
        .then(function (j) { if (!j.ok) { m.textContent = need(j); return; } p.parentNode.remove(); toast('Package saved'); refresh(); });
    };
    var del = $('#pf-del', p); if (del) del.onclick = function () {
      if (!confirm('Delete ' + pk.name + '? If bookings use it, it is switched off instead so they keep their record.')) return;
      U.api('f.aarti.pkg.delete', { pkg_id: pk.pkg_id }).then(function (j) { if (!j.ok) return toast(need(j), true); p.parentNode.remove(); toast(j.switched_off ? 'Used by bookings, so switched off' : 'Deleted'); refresh(); });
    };
  }

  // ------------------------------------------------------------ agents & pandits ------------------------------------------------------------
  function drawPartners(body) {
    var d = X.data, stats = {};
    d.bookings.forEach(function (b) { if (!b.partner_id || b.status === 'cancelled') return; var s = stats[b.partner_id] || (stats[b.partner_id] = { n: 0, com: 0, due: 0 }); s.n++; s.com += n(b.commission); if (!b.commission_paid) s.due += n(b.commission); });
    var list = d.partners.slice().sort(function (a, b) { return (b.active - a.active) || a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name); });
    body.innerHTML = '<div class="fo-toolbar">' + (canEdit() ? '<button class="btn btn--primary" id="pp-new">+ Add agent or pandit</button>' : '') + '</div>' +
      card('Agents & pandits', 'their usual commission fills each booking; set a different amount per package where needed', list.length ? '<div class="aa-list">' + list.map(function (x) {
        var s = stats[x.partner_id] || { n: 0, com: 0, due: 0 }, special = Object.keys(x.pkg_commissions || {}).length;
        return '<button type="button" class="aa-row' + (x.active ? '' : ' is-off') + '" data-pp="' + esc(x.partner_id) + '"' + (canEdit() ? '' : ' disabled') + '><div class="aa-row__main"><b>' + esc(x.name) + '</b> ' + badge(KIND[x.kind] || x.kind, x.kind === 'pandit' ? 'fo-badge--gold' : '') + (x.active ? '' : ' ' + badge('switched off', 'fo-badge--muted')) +
          '<div class="fo-hint">' + (x.phone ? esc(x.phone) + ' · ' : '') + 'usual commission ' + money(x.commission) + (special ? ' · ' + special + ' package amount' + (special === 1 ? '' : 's') : '') + '</div>' + (x.note ? '<div class="fo-hint">' + esc(x.note) + '</div>' : '') + '</div>' +
          '<div class="aa-row__money"><b>' + s.n + ' booking' + (s.n === 1 ? '' : 's') + '</b><span class="fo-hint">commission ' + inr(s.com) + '</span>' + (s.due ? '<span class="aa-due">to settle ' + inr(s.due) + '</span>' : '') + '</div></button>';
      }).join('') + '</div>' : '<div class="fo-empty">No agents or pandits yet.' + (canEdit() ? ' Add the people you book aarti packages through, with the commission you give them.' : '') + '</div>');
    var nb = $('#pp-new', body); if (nb) nb.onclick = function () { partnerForm(null); };
    $$('[data-pp]', body).forEach(function (el) { el.onclick = function () { partnerForm(partnerById(el.dataset.pp)); }; });
  }
  function partnerForm(x) {
    var edit = !!x; x = x || { kind: 'agent', active: true, commission: '', pkg_commissions: {} };
    var pkgs = X.data.packages.filter(function (pk) { return pk.active || (x.pkg_commissions || {})[pk.pkg_id] !== undefined; });
    var p = U.drawer('<div class="fo-drawer__head"><h2 class="serif" style="font-size:24px">' + (edit ? 'Edit ' + esc((KIND[x.kind] || '').toLowerCase()) : 'New agent or pandit') + '</h2><button class="fo-iconbtn" data-close aria-label="Close">' + U.icon('x') + '</button></div>' +
      '<div class="fo-form"><label class="fo-field">Name<input id="xf-name" maxlength="80" value="' + esc(x.name || '') + '"></label>' +
      '<label class="fo-field">Agent or pandit' + U.sel('xf-kind', [['agent', 'Agent'], ['pandit', 'Pandit']], x.kind) + '</label>' +
      '<label class="fo-field">Phone (optional)<input id="xf-phone" inputmode="tel" maxlength="16" value="' + esc(x.phone || '') + '"></label>' +
      '<label class="fo-field">Usual commission per booking (₹)<input id="xf-com" inputmode="decimal" value="' + esc(x.commission) + '"></label>' +
      '<label class="fo-field full">Note (optional)<input id="xf-note" maxlength="300" value="' + esc(x.note || '') + '"></label>' +
      '<label class="fo-field full aa-check"><input type="checkbox" id="xf-active"' + (x.active ? ' checked' : '') + '> Active (untick to hide from new bookings)</label></div>' +
      (pkgs.length ? '<h3 style="margin:6px 0 4px;font-size:15px">Different commission for a package <small class="fo-hint">leave blank to use the usual amount</small></h3><div class="aa-pkgcom">' + pkgs.map(function (pk) {
        var v = (x.pkg_commissions || {})[pk.pkg_id]; return '<label><span>' + esc(pk.name) + (pk.rate !== '' ? ' <small class="fo-hint">rate ' + inr(pk.rate) + '</small>' : '') + '</span><input class="fo-input" data-pc="' + esc(pk.pkg_id) + '" inputmode="decimal" value="' + esc(v === undefined ? '' : v) + '" placeholder="₹"></label>';
      }).join('') + '</div>' : '<p class="fo-hint">Add packages first to set a different commission per package.</p>') +
      '<div class="fo-msg" id="xf-msg"></div><div class="fo-toolbar"><button class="btn btn--primary" id="xf-save">Save</button>' + (edit && canDelete() ? '<button class="btn" id="xf-del">Delete</button>' : '') + '</div>');
    $('#xf-save', p).onclick = function () {
      var pc = {}; $$('[data-pc]', p).forEach(function (i) { if (i.value.trim() !== '') pc[i.dataset.pc] = i.value.trim(); });
      var m = $('#xf-msg', p); m.textContent = 'Saving…';
      U.api('f.aarti.partner.save', { partner: { partner_id: edit ? x.partner_id : '', name: $('#xf-name', p).value, kind: $('#xf-kind', p).value, phone: $('#xf-phone', p).value, commission: $('#xf-com', p).value, note: $('#xf-note', p).value, active: $('#xf-active', p).checked, pkg_commissions: pc } })
        .then(function (j) { if (!j.ok) { m.textContent = need(j); return; } p.parentNode.remove(); toast('Saved'); refresh(); });
    };
    var del = $('#xf-del', p); if (del) del.onclick = function () {
      if (!confirm('Delete ' + x.name + '? If bookings use them, they are switched off instead so the bookings keep their record.')) return;
      U.api('f.aarti.partner.delete', { partner_id: x.partner_id }).then(function (j) { if (!j.ok) return toast(need(j), true); p.parentNode.remove(); toast(j.switched_off ? 'Used by bookings, so switched off' : 'Deleted'); refresh(); });
    };
  }

  // ------------------------------------------------------------ register ------------------------------------------------------------
  var at = -1; U.MODULES.forEach(function (m, i) { if (m.id === 'bookings') at = i; });
  if (!U.MODULES.some(function (m) { return m.id === 'aarti'; })) U.MODULES.splice(at + 1, 0, { id: 'aarti', label: 'Aarti Bookings', ic: 'diya' });
  U.VIEWS.aarti = view;
  window.FoAarti = { view: view, commissionFor: commissionFor, period: period };
})();
