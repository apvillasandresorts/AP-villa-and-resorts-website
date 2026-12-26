// BRANCH-ONLY PREVIEW (never merged): answers the portal's server calls with FICTIONAL sample data so the Aarti Bookings screens can be tried on a phone.
// Nothing is saved anywhere: a reload starts over. All names, rates and commissions here are made up for the demo.
(function () {
  try { localStorage.setItem('fo_t', 'demo'); localStorage.setItem('fo_u', JSON.stringify({ email: 'demo@example.com', role: 'founder', name: 'Demo' })); } catch (e) {}
  if (!location.hash) location.hash = '#/aarti';
  var bundle = null, real = window.fetch.bind(window), seq = 100;
  function id(p) { return p + '-DEMO' + (seq++); }
  var A = {
    packages: [
      { pkg_id: 'P1', name: 'Bhasma Aarti at Mahakaleshwar', aarti: 'Bhasma Aarti', rate: 2500, note: 'Sample rate', kind: 'standard', active: true },
      { pkg_id: 'P2', name: 'Rudrabhishek at Mahakaleshwar', aarti: 'Rudrabhishek', rate: 3100, note: 'Sample rate', kind: 'standard', active: true },
      { pkg_id: 'P3', name: 'Kaal Sarp Dosh puja', aarti: '', rate: 5100, note: '', kind: 'standard', active: true },
      { pkg_id: 'P4', name: 'Shipra aarti at Ram Ghat', aarti: 'Shipra aarti', rate: '', note: '', kind: 'standard', active: true },
    ],
    partners: [
      { partner_id: 'T1', name: 'Sample Agent One', kind: 'agent', phone: '+910000000001', commission: 300, pkg_commissions: { P1: 500 }, note: '', active: true },
      { partner_id: 'T2', name: 'Sample Pandit Ji', kind: 'pandit', phone: '', commission: 500, pkg_commissions: {}, note: 'Kaal Sarp puja', active: true },
      { partner_id: 'T3', name: 'Sample Agent Two', kind: 'agent', phone: '', commission: 200, pkg_commissions: {}, note: '', active: true },
    ],
    bookings: [],
  };
  function bk(o) { return Object.assign({ aarti_id: id('AAR'), created_at: '2026-12-20T10:00:00+05:30', guest_phone: '', persons: '', aarti: '', guest_paid: false, commission_paid: false, commission_paid_on: '', stay_booking_id: '', status: 'booked', note: '', created_by: 'Demo' }, o); }
  A.bookings = [
    bk({ aarti_date: '2026-12-28', guest_name: 'Sample Guest A', persons: 4, pkg_id: 'P1', pkg_name: 'Bhasma Aarti at Mahakaleshwar', aarti: 'Bhasma Aarti', amount: 10000, partner_id: 'T1', partner_name: 'Sample Agent One', partner_kind: 'agent', commission: 2000, guest_paid: true }),
    bk({ aarti_date: '2026-12-24', guest_name: 'Sample Guest B', persons: 2, pkg_id: 'P3', pkg_name: 'Kaal Sarp Dosh puja', amount: 5100, partner_id: 'T2', partner_name: 'Sample Pandit Ji', partner_kind: 'pandit', commission: 500, guest_paid: true, status: 'done' }),
    bk({ aarti_date: '2026-12-21', guest_name: 'Sample Group C', persons: 9, pkg_id: '', pkg_name: 'Rudrabhishek + Bhasma Aarti for the group', aarti: 'Custom', amount: 21000, partner_id: 'T2', partner_name: 'Sample Pandit Ji', partner_kind: 'pandit', commission: 3000, guest_paid: true, commission_paid: true, commission_paid_on: '2026-12-22', status: 'done' }),
    bk({ aarti_date: '2026-12-30', guest_name: 'Sample Guest D', pkg_id: 'P2', pkg_name: 'Rudrabhishek at Mahakaleshwar', amount: 3100, partner_id: 'T3', partner_name: 'Sample Agent Two', partner_kind: 'agent', commission: 200 }),
    bk({ aarti_date: '2026-12-26', guest_name: 'Sample Guest E', pkg_id: 'P4', pkg_name: 'Shipra aarti at Ram Ghat', amount: 1100, partner_id: '', partner_name: '', partner_kind: '', commission: 0, status: 'cancelled' }),
  ];
  function num(v) { var x = Number(String(v == null ? '' : v).replace(/[₹,\s]/g, '')); return isFinite(x) ? x : 0; }
  function money(v) { return v === '' || v == null ? '' : num(v); }
  function list() { return { ok: true, today: '2026-12-26', packages: A.packages, partners: A.partners, bookings: A.bookings, totals: {}, by_partner: [] }; }
  function handle(b) {
    var a = b.action;
    if (a === 'f.aarti.list') return list();
    if (a === 'f.aarti.pkg.seed') { var added = 0; (b.names || []).forEach(function (n) { if (A.packages.some(function (p) { return p.name.toLowerCase() === n.toLowerCase(); })) return; added++; A.packages.push({ pkg_id: id('APK'), name: n, aarti: '', rate: '', note: '', kind: 'standard', active: true }); }); return { ok: true, added: added }; }
    if (a === 'f.aarti.pkg.save') {
      var p = b.pkg; if (!String(p.name || '').trim()) return { ok: false, error: 'Give the package a name.' };
      var x = A.packages.filter(function (q) { return q.pkg_id === p.pkg_id; })[0];
      var rec = { pkg_id: x ? x.pkg_id : id('APK'), name: p.name.trim(), aarti: p.aarti || '', rate: money(p.rate), note: p.note || '', kind: p.kind === 'custom' ? 'custom' : 'standard', active: p.active !== false };
      if (x) Object.assign(x, rec); else A.packages.push(rec); return { ok: true, pkg: rec };
    }
    if (a === 'f.aarti.pkg.delete') { var used = A.bookings.some(function (q) { return q.pkg_id === b.pkg_id; }); A.packages = A.packages.filter(function (q) { if (q.pkg_id !== b.pkg_id) return true; if (used) { q.active = false; return true; } return false; }); return { ok: true, switched_off: used }; }
    if (a === 'f.aarti.partner.save') {
      var t = b.partner; if (!String(t.name || '').trim()) return { ok: false, error: 'Give the agent or pandit a name.' };
      var y = A.partners.filter(function (q) { return q.partner_id === t.partner_id; })[0], pc = {}; Object.keys(t.pkg_commissions || {}).forEach(function (k) { pc[k] = money(t.pkg_commissions[k]); });
      var r2 = { partner_id: y ? y.partner_id : id('APT'), name: t.name.trim(), kind: t.kind, phone: t.phone || '', commission: money(t.commission), pkg_commissions: pc, note: t.note || '', active: t.active !== false };
      if (y) Object.assign(y, r2); else A.partners.push(r2); return { ok: true, partner: r2 };
    }
    if (a === 'f.aarti.partner.delete') { var u2 = A.bookings.some(function (q) { return q.partner_id === b.partner_id; }); A.partners = A.partners.filter(function (q) { if (q.partner_id !== b.partner_id) return true; if (u2) { q.active = false; return true; } return false; }); return { ok: true, switched_off: u2 }; }
    if (a === 'f.aarti.paid') { var n = 0; A.bookings.forEach(function (q) { if ((b.ids || []).indexOf(q.aarti_id) >= 0 && !q.commission_paid) { q.commission_paid = true; q.commission_paid_on = '2026-12-26'; n++; } }); return { ok: true, changed: n }; }
    if (a === 'f.aarti.delete') { A.bookings = A.bookings.filter(function (q) { return q.aarti_id !== b.aarti_id; }); return { ok: true, deleted: true }; }
    if (a === 'f.aarti.save') {
      var s = b.booking; if (!String(s.guest_name || '').trim()) return { ok: false, error: 'Guest name is needed.' };
      if (s.amount === '') return { ok: false, error: 'Booking amount is needed.' };
      if (num(s.commission) > num(s.amount)) return { ok: false, error: 'Commission is more than the booking amount.' };
      var pk = A.packages.filter(function (q) { return q.pkg_id === s.pkg_id; })[0], pid = s.pkg_id, name = pk ? pk.name : s.custom_name;
      if (!pk && !String(s.custom_name || '').trim()) return { ok: false, error: 'Choose a package or type a custom one.' };
      if (!pk && s.save_package) { var np = handle({ action: 'f.aarti.pkg.save', pkg: { name: s.custom_name, aarti: s.aarti, rate: s.amount, kind: 'custom' } }); pid = np.pkg.pkg_id; }
      var pt = A.partners.filter(function (q) { return q.partner_id === s.partner_id; })[0], z = A.bookings.filter(function (q) { return q.aarti_id === s.aarti_id; })[0];
      var r3 = Object.assign(z || { aarti_id: id('AAR'), created_at: new Date().toISOString(), created_by: 'Demo' }, { aarti_date: s.aarti_date, guest_name: s.guest_name.trim(), guest_phone: s.guest_phone, persons: s.persons === '' ? '' : num(s.persons),
        pkg_id: pid || '', pkg_name: name, aarti: s.aarti || (pk && pk.aarti) || '', amount: num(s.amount), partner_id: pt ? pt.partner_id : '', partner_name: pt ? pt.name : '', partner_kind: pt ? pt.kind : '', commission: pt ? num(s.commission) : 0,
        guest_paid: !!s.guest_paid, commission_paid: !!s.commission_paid, commission_paid_on: s.commission_paid ? '2026-12-26' : '', stay_booking_id: s.stay_booking_id || '', status: s.status, note: s.note || '' });
      if (!z) A.bookings.unshift(r3); return { ok: true, booking: r3 };
    }
    return { ok: false, error: 'Demo page: this needs the real server.' };
  }
  window.fetch = function (url, opts) {
    var u = String(url);
    if (u.indexOf('/api/fo') >= 0 || u.indexOf('script.google.com') >= 0) {
      var body = {}; try { body = JSON.parse(opts && opts.body || '{}'); } catch (e) {}
      var reply = function (o) { return new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } }); };
      if (body.action === 'f.data') return (bundle ? Promise.resolve(bundle) : real('demo-bundle.json').then(function (r) { return r.json(); }).then(function (j) { bundle = j; return j; })).then(reply);
      return Promise.resolve(reply(handle(body)));
    }
    return real(url, opts);
  };
  document.addEventListener('DOMContentLoaded', function () {
    var n = document.createElement('div'); n.textContent = 'DEMO · sample data only (made-up names, rates and commissions). Nothing is saved.';
    n.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:9999;background:#7A5A12;color:#fff;font:600 12px/1.4 Inter,sans-serif;text-align:center;padding:6px 10px';
    document.body.appendChild(n);
  });
})();
