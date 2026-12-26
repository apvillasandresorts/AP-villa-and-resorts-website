/**
 * AP Villas Founder OS · Aarti booking register (paste as a new Apps Script file "FoAarti", LAST in the file list, after FoSupplies).
 *
 *   - Each aarti / puja booking: guest name, aarti date, the package (or a one-off custom package), the amount the guest pays,
 *     the agent or pandit it was booked through and that person's commission as an amount. Optional: phone, people, the stay booking,
 *     whether the guest has paid, whether the commission has been settled, a note.
 *   - Packages: the founder sets each package's name, the aarti it covers and its rate; adds new ones; switches old ones off.
 *   - Agents and pandits: name, kind, phone, a usual commission amount, and a different amount for a package where needed.
 *     A new booking fills in the package rate and the person's commission; both can be changed on the booking.
 *   - Totals: bookings, booking value, commission, net after commission, commission still to settle (per person).
 *   - Nothing here pays or messages anyone: every row is a record the founder keeps by hand.
 *
 * Commission is read as what the agent or pandit earns on the booking, so "net" = amount − commission.
 * Tabs: AartiPackages, AartiPartners, AartiBookings (private data sheet; nothing goes to the public repo).
 * Founder actions: f.aarti.list (viewer); f.aarti.save, f.aarti.paid, f.aarti.pkg.save, f.aarti.partner.save (manager);
 *   f.aarti.delete, f.aarti.pkg.delete, f.aarti.partner.delete (founder).
 * Install: add this file at the end. It joins the other files itself (see the end), nothing else to edit.
 */
const FO_AAR = { NAME_MAX: 80, NOTE_MAX: 300, MAX_AMOUNT: 1000000, MAX_PEOPLE: 200 };
const FO_AAR_PKG_COLS = ['pkg_id', 'name', 'aarti', 'rate', 'note', 'kind', 'active', 'created_at', 'updated_at', 'updated_by'];
const FO_AAR_PARTNER_COLS = ['partner_id', 'name', 'kind', 'phone', 'commission', 'pkg_commissions', 'note', 'active', 'created_at', 'updated_at', 'updated_by'];
const FO_AAR_BOOK_COLS = ['aarti_id', 'created_at', 'aarti_date', 'guest_name', 'guest_phone', 'persons', 'pkg_id', 'pkg_name', 'aarti', 'amount',
  'partner_id', 'partner_name', 'partner_kind', 'commission', 'guest_paid', 'commission_paid', 'commission_paid_on', 'stay_booking_id', 'status', 'note',
  'client_id', 'created_by', 'updated_at', 'updated_by'];
const FO_AAR_STATUS = ['booked', 'done', 'cancelled'];
const FO_AAR_KINDS = ['agent', 'pandit'];

function foAarText_(v, n) { return foClean_(v, n || FO_AAR.NAME_MAX).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim(); }
function foAarMoney_(v) { return v === '' || v == null ? '' : Math.round(foNum_(v) * 100) / 100; }
function foAarInr_(n) { return '₹' + (Math.round(foNum_(n) * 100) / 100).toLocaleString('en-IN'); }
function foAarMoneyOk_(v, label, required) {
  if (v === '' || v == null) return required ? label + ' is needed.' : '';
  const s = String(v).replace(/[₹,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return label + ' should be a number in rupees.';
  if (Number(s) > FO_AAR.MAX_AMOUNT) return label + ' looks too large.';
  return '';
}
function foAarJson_(s) { try { const o = JSON.parse(s || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } }

function foAarPkgLite_(p) { return { pkg_id: p.pkg_id, name: p.name, aarti: p.aarti, rate: foAarMoney_(p.rate), note: p.note, kind: p.kind || 'standard', active: p.active !== 'no', updated_at: p.updated_at }; }
function foAarPartnerLite_(p) {
  const pc = foAarJson_(p.pkg_commissions), out = {};
  Object.keys(pc).forEach(k => { out[k] = foAarMoney_(pc[k]); });
  return { partner_id: p.partner_id, name: p.name, kind: p.kind, phone: p.phone, commission: foAarMoney_(p.commission), pkg_commissions: out, note: p.note, active: p.active !== 'no', updated_at: p.updated_at };
}
function foAarBookLite_(x) {
  return { aarti_id: x.aarti_id, created_at: x.created_at, aarti_date: x.aarti_date, guest_name: x.guest_name, guest_phone: x.guest_phone, persons: x.persons === '' ? '' : foNum_(x.persons),
    pkg_id: x.pkg_id, pkg_name: x.pkg_name, aarti: x.aarti, amount: foAarMoney_(x.amount), partner_id: x.partner_id, partner_name: x.partner_name, partner_kind: x.partner_kind,
    commission: foAarMoney_(x.commission), guest_paid: x.guest_paid === 'yes', commission_paid: x.commission_paid === 'yes', commission_paid_on: x.commission_paid_on,
    stay_booking_id: x.stay_booking_id, status: x.status || 'booked', note: x.note, created_by: x.created_by, updated_at: x.updated_at, updated_by: x.updated_by };
}
/** Totals over bookings that are not cancelled. */
function foAarTotals_(rows) {
  const live = rows.filter(r => r.status !== 'cancelled'), sum = (a, f) => Math.round(a.reduce((s, r) => s + foNum_(f(r)), 0) * 100) / 100;
  const amount = sum(live, r => r.amount), commission = sum(live, r => r.commission);
  return { bookings: live.length, amount, commission, net: Math.round((amount - commission) * 100) / 100,
    commission_due: sum(live.filter(r => r.commission_paid !== 'yes'), r => r.commission),
    guest_due: sum(live.filter(r => r.guest_paid !== 'yes'), r => r.amount) };
}

// ---------------------------------------------------------------- read ----------------
function foAarList_() {
  const pk = foRows_('AartiPackages'), pa = foRows_('AartiPartners'), bk = foRows_('AartiBookings');
  const per = {};
  bk.filter(r => r.status !== 'cancelled' && r.partner_id).forEach(r => {
    const p = per[r.partner_id] || (per[r.partner_id] = { partner_id: r.partner_id, name: r.partner_name, bookings: 0, amount: 0, commission: 0, due: 0 });
    p.bookings++; p.amount += foNum_(r.amount); p.commission += foNum_(r.commission); if (r.commission_paid !== 'yes') p.due += foNum_(r.commission);
  });
  return { today: foToday_(), packages: pk.map(foAarPkgLite_), partners: pa.map(foAarPartnerLite_), bookings: bk.map(foAarBookLite_).reverse(),
    totals: foAarTotals_(bk), by_partner: Object.keys(per).map(k => per[k]), statuses: FO_AAR_STATUS, kinds: FO_AAR_KINDS };
}

// ---------------------------------------------------------------- packages ----------------
function foAarPkgSave_(b, user) {
  const p = b.pkg || {}, name = foAarText_(p.name), by = user.name || user.email;
  if (!name) return { ok: false, error: 'Give the package a name.' };
  const bad = foAarMoneyOk_(p.rate, 'Rate', false); if (bad) return { ok: false, error: bad };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const rows = foRows_('AartiPackages'), id = String(p.pkg_id || '');
    if (rows.some(r => r.pkg_id !== id && r.name.toLowerCase() === name.toLowerCase() && r.active !== 'no')) return { ok: false, error: 'A package with this name already exists.' };
    const x = id ? rows.find(r => r.pkg_id === id) : null;
    if (id && !x) return { ok: false, error: 'Package not found.' };
    const rec = Object.assign(x || { pkg_id: foId_('APK'), created_at: foNow_() }, {
      name, aarti: foAarText_(p.aarti), rate: foAarMoney_(p.rate), note: foAarText_(p.note, FO_AAR.NOTE_MAX),
      kind: p.kind === 'custom' ? 'custom' : (x && x.kind) || 'standard', active: p.active === false || p.active === 'no' ? 'no' : 'yes', updated_at: foNow_(), updated_by: by });
    if (x) foUpdate_('AartiPackages', x._row, rec); else foAppend_('AartiPackages', rec);
    foAudit_(user.email, 'aarti_pkg_' + (x ? 'edit' : 'add'), rec.pkg_id + ' ' + name + (rec.rate !== '' ? ' ' + foAarInr_(rec.rate) : ''), 'ok');
    return { pkg: foAarPkgLite_(rec) };
  } finally { lock.releaseLock(); }
}
/** Adds several packages at once by name only (rates left blank), skipping names that already exist. */
function foAarPkgSeed_(b, user) {
  const names = (Array.isArray(b.names) ? b.names : []).map(n => foAarText_(n)).filter(String).slice(0, 40), by = user.name || user.email;
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const have = foRows_('AartiPackages').map(r => r.name.toLowerCase()); let added = 0;
    names.forEach(n => { if (have.indexOf(n.toLowerCase()) >= 0) return; have.push(n.toLowerCase()); added++;
      foAppend_('AartiPackages', { pkg_id: foId_('APK'), name: n, aarti: '', rate: '', note: '', kind: 'standard', active: 'yes', created_at: foNow_(), updated_at: foNow_(), updated_by: by }); });
    foAudit_(user.email, 'aarti_pkg_seed', added + ' packages', 'ok');
    return { added };
  } finally { lock.releaseLock(); }
}
function foAarPkgDelete_(b, user) {
  const id = String(b.pkg_id || ''), lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const x = foRows_('AartiPackages').find(r => r.pkg_id === id); if (!x) return { ok: false, error: 'Package not found.' };
    if (foRows_('AartiBookings').some(r => r.pkg_id === id)) {   // kept for the bookings that use it, just switched off
      x.active = 'no'; x.updated_at = foNow_(); x.updated_by = user.name || user.email; foUpdate_('AartiPackages', x._row, x);
      foAudit_(user.email, 'aarti_pkg_off', id + ' ' + x.name, 'ok'); return { switched_off: true };
    }
    foDeleteRow_('AartiPackages', x._row); foAudit_(user.email, 'aarti_pkg_delete', id + ' ' + x.name, 'ok'); return { deleted: true };
  } finally { lock.releaseLock(); }
}

// ---------------------------------------------------------------- agents & pandits ----------------
function foAarPartnerSave_(b, user) {
  const p = b.partner || {}, name = foAarText_(p.name), by = user.name || user.email;
  if (!name) return { ok: false, error: 'Give the agent or pandit a name.' };
  if (FO_AAR_KINDS.indexOf(p.kind) < 0) return { ok: false, error: 'Choose agent or pandit.' };
  let bad = foAarMoneyOk_(p.commission, 'Usual commission', false); if (bad) return { ok: false, error: bad };
  const phone = String(p.phone || '').replace(/[^\d+]/g, '').slice(0, 15);
  const pkgIds = foRows_('AartiPackages').map(r => r.pkg_id), pc = {};
  const src = p.pkg_commissions && typeof p.pkg_commissions === 'object' ? p.pkg_commissions : {};
  for (const k of Object.keys(src)) {
    if (src[k] === '' || src[k] == null) continue;
    if (pkgIds.indexOf(k) < 0) continue;
    bad = foAarMoneyOk_(src[k], 'Package commission', false); if (bad) return { ok: false, error: bad };
    pc[k] = foAarMoney_(src[k]);
  }
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const rows = foRows_('AartiPartners'), id = String(p.partner_id || ''), x = id ? rows.find(r => r.partner_id === id) : null;
    if (id && !x) return { ok: false, error: 'Not found.' };
    if (rows.some(r => r.partner_id !== id && r.name.toLowerCase() === name.toLowerCase() && r.kind === p.kind && r.active !== 'no')) return { ok: false, error: 'This ' + p.kind + ' is already in the list.' };
    const rec = Object.assign(x || { partner_id: foId_('APT'), created_at: foNow_() }, {
      name, kind: p.kind, phone, commission: foAarMoney_(p.commission), pkg_commissions: JSON.stringify(pc), note: foAarText_(p.note, FO_AAR.NOTE_MAX),
      active: p.active === false || p.active === 'no' ? 'no' : 'yes', updated_at: foNow_(), updated_by: by });
    if (x) foUpdate_('AartiPartners', x._row, rec); else foAppend_('AartiPartners', rec);
    foAudit_(user.email, 'aarti_partner_' + (x ? 'edit' : 'add'), rec.partner_id + ' ' + p.kind + ' ' + name, 'ok');
    return { partner: foAarPartnerLite_(rec) };
  } finally { lock.releaseLock(); }
}
function foAarPartnerDelete_(b, user) {
  const id = String(b.partner_id || ''), lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const x = foRows_('AartiPartners').find(r => r.partner_id === id); if (!x) return { ok: false, error: 'Not found.' };
    if (foRows_('AartiBookings').some(r => r.partner_id === id)) {
      x.active = 'no'; x.updated_at = foNow_(); x.updated_by = user.name || user.email; foUpdate_('AartiPartners', x._row, x);
      foAudit_(user.email, 'aarti_partner_off', id + ' ' + x.name, 'ok'); return { switched_off: true };
    }
    foDeleteRow_('AartiPartners', x._row); foAudit_(user.email, 'aarti_partner_delete', id + ' ' + x.name, 'ok'); return { deleted: true };
  } finally { lock.releaseLock(); }
}

// ---------------------------------------------------------------- bookings ----------------
/** New or edited aarti booking. `custom_name` books a one-off package; with `save_package` it is also kept in the package list. */
function foAarSave_(b, user) {
  const a = b.booking || {}, by = user.name || user.email;
  const guest = foAarText_(a.guest_name); if (!guest) return { ok: false, error: 'Guest name is needed.' };
  const date = foDate_(a.aarti_date); if (!date) return { ok: false, error: 'Choose the aarti date.' };
  let bad = foAarMoneyOk_(a.amount, 'Booking amount', true) || foAarMoneyOk_(a.commission, 'Commission', false); if (bad) return { ok: false, error: bad };
  const amount = foAarMoney_(a.amount), commission = a.commission === '' || a.commission == null ? 0 : foAarMoney_(a.commission);
  if (commission > amount) return { ok: false, error: 'Commission (' + foAarInr_(commission) + ') is more than the booking amount (' + foAarInr_(amount) + ').' };
  const persons = a.persons === '' || a.persons == null ? '' : Math.round(foNum_(a.persons));
  if (persons !== '' && (persons < 1 || persons > FO_AAR.MAX_PEOPLE)) return { ok: false, error: 'Number of people looks wrong.' };
  const status = FO_AAR_STATUS.indexOf(a.status) >= 0 ? a.status : 'booked';
  const stay = String(a.stay_booking_id || '').slice(0, 60);
  if (stay && !foRows_('Bookings').some(r => r.booking_id === stay)) return { ok: false, error: 'That stay booking was not found.' };

  // agent or pandit (optional: a booking made directly has none)
  let partner = null; const partnerId = String(a.partner_id || '');
  if (partnerId) { partner = foRows_('AartiPartners').find(r => r.partner_id === partnerId); if (!partner) return { ok: false, error: 'Agent or pandit not found.' }; }
  if (!partner && commission > 0) return { ok: false, error: 'Choose who earns the commission, or set it to 0.' };

  // package: one from the list, or a custom one for this booking
  let pkg = null, pkgName = '', aarti = foAarText_(a.aarti), pkgId = String(a.pkg_id || '');
  const customName = foAarText_(a.custom_name);
  if (pkgId) {
    pkg = foRows_('AartiPackages').find(r => r.pkg_id === pkgId); if (!pkg) return { ok: false, error: 'Package not found.' };
    pkgName = pkg.name; if (!aarti) aarti = pkg.aarti;
  } else if (customName) {
    pkgName = customName;
    if (a.save_package) {
      const r = foAarPkgSave_({ pkg: { name: customName, aarti, rate: amount, kind: 'custom' } }, user);
      if (r.ok === false) return r;
      pkgId = r.pkg.pkg_id;
    }
  } else return { ok: false, error: 'Choose a package or type a custom one.' };

  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const rows = foRows_('AartiBookings'), id = String(a.aarti_id || ''), cid = foAarText_(a.client_id, 40);
    if (!id && cid) { const dup = rows.find(r => r.client_id === cid); if (dup) return { booking: foAarBookLite_(dup), duplicate: true }; }
    const x = id ? rows.find(r => r.aarti_id === id) : null; if (id && !x) return { ok: false, error: 'Booking not found.' };
    const paidNow = a.commission_paid === true || a.commission_paid === 'yes';
    const rec = Object.assign(x || { aarti_id: foId_('AAR'), created_at: foNow_(), created_by: by, client_id: cid }, {
      aarti_date: date, guest_name: guest, guest_phone: String(a.guest_phone || '').replace(/[^\d+]/g, '').slice(0, 15), persons,
      pkg_id: pkgId, pkg_name: pkgName, aarti, amount,
      partner_id: partner ? partner.partner_id : '', partner_name: partner ? partner.name : '', partner_kind: partner ? partner.kind : '', commission,
      guest_paid: a.guest_paid === true || a.guest_paid === 'yes' ? 'yes' : '',
      commission_paid: paidNow ? 'yes' : '', commission_paid_on: paidNow ? ((x && x.commission_paid === 'yes' && x.commission_paid_on) || foToday_()) : '',
      stay_booking_id: stay, status, note: foAarText_(a.note, FO_AAR.NOTE_MAX), updated_at: foNow_(), updated_by: by });
    if (x) foUpdate_('AartiBookings', x._row, rec); else foAppend_('AartiBookings', rec);
    foAudit_(user.email, 'aarti_booking_' + (x ? 'edit' : 'add'), rec.aarti_id + ' ' + pkgName + ' ' + foAarInr_(amount) + (partner ? ' via ' + partner.name + ' ' + foAarInr_(commission) : ''), 'ok');
    return { booking: foAarBookLite_(rec) };
  } finally { lock.releaseLock(); }
}
/** Commission settled (or not) for one or more bookings. */
function foAarPaid_(b, user) {
  const ids = (Array.isArray(b.ids) ? b.ids : [b.aarti_id]).map(String).filter(String).slice(0, 200), on = b.paid !== false, by = user.name || user.email;
  if (!ids.length) return { ok: false, error: 'Nothing chosen.' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    let n = 0;
    foRows_('AartiBookings').filter(r => ids.indexOf(r.aarti_id) >= 0).forEach(r => {
      if ((r.commission_paid === 'yes') === on) return;
      r.commission_paid = on ? 'yes' : ''; r.commission_paid_on = on ? (foDate_(b.date) || foToday_()) : ''; r.updated_at = foNow_(); r.updated_by = by;
      foUpdate_('AartiBookings', r._row, r); n++;
    });
    foAudit_(user.email, 'aarti_commission_' + (on ? 'paid' : 'unpaid'), n + ' bookings', 'ok');
    return { changed: n };
  } finally { lock.releaseLock(); }
}
function foAarDelete_(b, user) {
  const id = String(b.aarti_id || ''), lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const x = foRows_('AartiBookings').find(r => r.aarti_id === id); if (!x) return { ok: false, error: 'Booking not found.' };
    foDeleteRow_('AartiBookings', x._row); foAudit_(user.email, 'aarti_booking_delete', id + ' ' + x.pkg_name + ' ' + x.guest_name.slice(0, 1) + '…', 'ok'); return { deleted: true };
  } finally { lock.releaseLock(); }
}

function foAarRoutes_() {
  return { 'f.aarti.list': [foAarList_, 'viewer'], 'f.aarti.save': [foAarSave_, 'manager'], 'f.aarti.paid': [foAarPaid_, 'manager'], 'f.aarti.delete': [foAarDelete_, 'founder'],
    'f.aarti.pkg.save': [foAarPkgSave_, 'manager'], 'f.aarti.pkg.seed': [foAarPkgSeed_, 'manager'], 'f.aarti.pkg.delete': [foAarPkgDelete_, 'founder'],
    'f.aarti.partner.save': [foAarPartnerSave_, 'manager'], 'f.aarti.partner.delete': [foAarPartnerDelete_, 'founder'] };
}

// ---------------------------------------------------------------- install ----------------
// Joins the other files when the project loads (this file comes last): the three tabs and the founder routes.
(function foAarInstall_() {
  if (FO_TABS.AartiBookings) return;
  FO_TABS.AartiPackages = FO_AAR_PKG_COLS; FO_TABS.AartiPartners = FO_AAR_PARTNER_COLS; FO_TABS.AartiBookings = FO_AAR_BOOK_COLS;
  const routes0 = foRoutes_;
  foRoutes_ = function () { return Object.assign(routes0(), foAarRoutes_()); };
})();
