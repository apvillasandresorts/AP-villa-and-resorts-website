/**
 * AP Villas Founder OS · Breakfast menu for guests. Paste as a new Apps Script file "FoBreakfast" after FoStaff.
 *
 *   - The caretaker sends a booking's guests a link from the staff app (WhatsApp): www.apvillasandresorts.in/breakfast/?k=<key>.
 *     The key is the booking ID signed with the server pepper (HMAC), so it opens only that booking and cannot be guessed or changed.
 *   - The guest page (no sign-in) shows the menu for that stay: the included breakfast items, tea or coffee for each member, and any
 *     extra items the founder has switched on (with their prices). The guest picks a morning, how many members, and what they want.
 *   - Each order is saved in tab BreakfastOrders (one per booking and morning; the guest can change it until the caretaker starts
 *     preparing it or the order time ends). The caretaker sees it on the booking in the staff app and marks it preparing / served.
 *   - Founder OS shows every order and the caretaker's notes on the booking (booking detail), in the bookings list, and in
 *     People & HR → Staff app → Breakfast menu, where the founder edits the menu (Settings key bf_menu).
 *
 * Wording guests see (titles, the order-time line) is in the menu settings, so the founder can change it without a code change.
 * Guest page actions: "f.bf.menu", "f.bf.order" (public, key only). Staff: "f.st.bf.link", "f.st.bf.status", "f.st.note". Founder: "f.bf.menu.save".
 * Install: add this file after FoStaff (and after FoStaffPay / FoCameras). It joins the other files itself (see the end), nothing else to edit.
 */
const FO_BF = { ORDERS_PER_HOUR: 150, READS_PER_HOUR: 1500, EXTRA_MEMBERS: 4, MAX_MEMBERS: 60, MAX_QTY: 30, EXTRAS_MAX: 30, NOTE_MAX: 300, STAFF_NOTE_MAX: 600 };
const FO_BF_STATUS = ['ordered', 'preparing', 'served', 'cancelled'];
// The default menu. Wording follows the owner's rule for guest materials: "breakfast orders taken 7 AM to 9 AM" (no "free" / "complimentary").
const FO_BF_DEFAULT = {
  title_en: 'Breakfast menu', title_hi: 'नाश्ते का मेन्यू',
  included_en: 'Included breakfast', included_hi: 'शामिल नाश्ता',
  extras_en: 'Extra items', extras_hi: 'अतिरिक्त चीज़ें',
  note_en: 'Breakfast orders are taken 7 AM to 9 AM. Choose here any time before 9 AM on the morning you want it.',
  note_hi: 'नाश्ते के ऑर्डर सुबह 7 से 9 बजे तक लिए जाते हैं। जिस सुबह नाश्ता चाहिए, उस दिन सुबह 9 बजे से पहले कभी भी यहाँ चुन लें।',
  start: '07:00', end: '09:00',
  included: [{ id: 'poha', en: 'Poha', hi: 'पोहा' }, { id: 'samosa', en: 'Samosa', hi: 'समोसा' }, { id: 'jalebi', en: 'Jalebi', hi: 'जलेबी' }, { id: 'toast', en: 'Bread toast', hi: 'ब्रेड टोस्ट' }],
  drinks: [{ id: 'tea', en: 'Tea', hi: 'चाय' }, { id: 'coffee', en: 'Coffee', hi: 'कॉफ़ी' }],
  // Extra items (24 Dec 2026). Owner's prices: tea and coffee ₹40 each beyond the included cup, water bottles 500 ml ₹20 and 1 litre ₹30, jalebi ₹100.
  // Poha ₹75 and samosa (2) ₹50 follow the printed menu card; bread toast ₹60 was Claude's pick when the owner left the rest to it.
  // More items and prices are added in Founder OS (People & HR → Staff app → Breakfast menu).
  extras: [{ id: 'extra-poha', en: 'Extra poha (plate)', hi: 'अतिरिक्त पोहा (प्लेट)', price: 75, on: true }, { id: 'extra-samosa', en: 'Extra samosa (2 pcs)', hi: 'अतिरिक्त समोसा (2)', price: 50, on: true },
    { id: 'extra-jalebi', en: 'Extra jalebi (plate)', hi: 'अतिरिक्त जलेबी (प्लेट)', price: 100, on: true }, { id: 'extra-toast', en: 'Extra bread toast (2 slices)', hi: 'अतिरिक्त ब्रेड टोस्ट (2 स्लाइस)', price: 60, on: true },
    { id: 'extra-tea', en: 'Extra tea', hi: 'अतिरिक्त चाय', price: 40, on: true }, { id: 'extra-coffee', en: 'Extra coffee', hi: 'अतिरिक्त कॉफ़ी', price: 40, on: true },
    { id: 'water-500', en: 'Water bottle (500 ml)', hi: 'पानी की बोतल (500 ml)', price: 20, on: true }, { id: 'water-1l', en: 'Water bottle (1 litre)', hi: 'पानी की बोतल (1 लीटर)', price: 30, on: true }],
};

// ---------------------------------------------------------------- menu ----------------
function foBfMenu_() {
  const s = typeof foSettings_ === 'function' ? foSettings_() : {};
  let m = null; try { m = JSON.parse(s.bf_menu || 'null'); } catch (e) { m = null; }
  const out = Object.assign({}, FO_BF_DEFAULT, m && typeof m === 'object' ? m : {});
  ['included', 'drinks', 'extras'].forEach(k => { if (!Array.isArray(out[k])) out[k] = FO_BF_DEFAULT[k].slice(); });
  out.extras = out.extras.map(x => Object.assign({}, x, { price: foNum_(x.price), on: x.on !== false && x.on !== 'no' }));
  return out;
}
/** What the guest page and the staff app need (extras that are switched off are left out). */
function foBfMenuPublic_(m) {
  return { title_en: m.title_en, title_hi: m.title_hi, included_en: m.included_en, included_hi: m.included_hi, extras_en: m.extras_en, extras_hi: m.extras_hi, note_en: m.note_en, note_hi: m.note_hi,
    start: m.start, end: m.end, included: m.included.map(x => ({ id: x.id, en: x.en, hi: x.hi })), drinks: m.drinks.map(x => ({ id: x.id, en: x.en, hi: x.hi })),
    extras: m.extras.filter(x => x.on).map(x => ({ id: x.id, en: x.en, hi: x.hi, price: x.price })) };
}
function foBfTxt_(v, n) { return foClean_(v, n).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim(); }
function foBfTime_(v, d) { const s = String(v || '').trim(); return /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : d; }
/** Founder edits the menu: wording, order time, included items, drinks, extra items with prices (on/off). */
function foBfMenuSave_(b, user) {
  const x = b.menu || {}, cur = foBfMenu_();
  const list = (arr, n, withPrice) => (Array.isArray(arr) ? arr : []).slice(0, n).map((it, i) => {
    const o = { id: String(it.id || '').replace(/[^\w-]/g, '').slice(0, 30), en: foBfTxt_(it.en, 60), hi: foBfTxt_(it.hi, 60) };
    if (!o.en) o.en = o.hi; if (!o.hi) o.hi = o.en;
    if (!o.id) o.id = (o.en || 'item').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || ('item' + i);
    if (withPrice) { o.price = Math.max(0, Math.min(100000, Math.round(foNum_(it.price)))); o.on = it.on !== false && it.on !== 'no'; }
    return o;
  }).filter(o => o.en);
  const uniq = arr => { const seen = {}; arr.forEach(o => { while (seen[o.id]) o.id += 'x'; seen[o.id] = 1; }); return arr; };
  const m = {
    title_en: foBfTxt_(x.title_en, 80) || cur.title_en, title_hi: foBfTxt_(x.title_hi, 80) || cur.title_hi,
    included_en: foBfTxt_(x.included_en, 80) || cur.included_en, included_hi: foBfTxt_(x.included_hi, 80) || cur.included_hi,
    extras_en: foBfTxt_(x.extras_en, 80) || cur.extras_en, extras_hi: foBfTxt_(x.extras_hi, 80) || cur.extras_hi,
    note_en: foBfTxt_(x.note_en, 300), note_hi: foBfTxt_(x.note_hi, 300),
    start: foBfTime_(x.start, cur.start), end: foBfTime_(x.end, cur.end),
    included: uniq(list(x.included, 20)), drinks: uniq(list(x.drinks, 6)), extras: uniq(list(x.extras, FO_BF.EXTRAS_MAX, true)),
  };
  if (m.start >= m.end) return { ok: false, error: 'The order time must start before it ends (for example 07:00 to 09:00).' };
  if (!m.included.length && !m.extras.some(e => e.on)) return { ok: false, error: 'Keep at least one item on the menu.' };
  foSettingSet_('bf_menu', JSON.stringify(m));
  foAudit_(user.email, 'bf_menu', m.included.length + ' included · ' + m.extras.length + ' extras', 'ok');
  return { menu: foBfMenu_() };
}

// ---------------------------------------------------------------- the guest's key ----------------
function foBfB64_(s) { return Utilities.base64EncodeWebSafe(Utilities.newBlob(String(s)).getBytes()).replace(/=+$/, ''); }
function foBfUnB64_(s) { try { const t = String(s).replace(/[^\w-]/g, ''); return Utilities.newBlob(Utilities.base64DecodeWebSafe(t + '==='.slice((t.length + 3) % 4))).getDataAsString(); } catch (e) { return ''; } }
function foBfKey_(booking_id) { return foBfB64_(booking_id) + '.' + foHmac_('bf1:' + booking_id).slice(0, 32); }
function foBfLink_(booking_id) { return 'https://www.apvillasandresorts.in/breakfast/?k=' + foBfKey_(booking_id); }
/** The booking a key opens, or null. Never says why a key is wrong. */
function foBfBooking_(k) {
  const s = String(k || ''), i = s.lastIndexOf('.');
  if (i < 1 || s.length > 200) return null;
  const id = foBfUnB64_(s.slice(0, i)), sig = s.slice(i + 1);
  if (!id || !foSafeEqual_(sig, foHmac_('bf1:' + id).slice(0, 32))) return null;
  return foRows_('Bookings').find(x => x.booking_id === id) || null;
}

// ---------------------------------------------------------------- mornings and orders ----------------
function foBfNowHm_() { return Utilities.formatDate(new Date(), FO.TZ, 'HH:mm'); }
/** Mornings a stay can order for: check-in day to check-out day, and only while that morning's order time has not ended. */
function foBfMornings_(bk, m) {
  const today = foToday_(), hm = foBfNowHm_(), out = [];
  for (let d = bk.checkin; d && d <= bk.checkout && out.length < 40; d = foStaffAddDays_(d, 1)) out.push({ date: d, open: d > today || (d === today && hm < m.end) });
  return out;
}
function foBfMaxMembers_(bk) { return Math.min(FO_BF.MAX_MEMBERS, Math.max(1, foNum_(bk.adults) + foNum_(bk.children)) + FO_BF.EXTRA_MEMBERS); }
function foBfOrderLite_(x) {
  let extras = []; try { extras = JSON.parse(x.extras_json || '[]'); } catch (e) {}
  return { order_id: x.order_id, booking_id: x.booking_id, date: x.for_date, members: foNum_(x.members), tea: foNum_(x.tea), coffee: foNum_(x.coffee),
    items: String(x.items || '').split(',').filter(String), extras, extras_total: foNum_(x.extras_total), note: x.guest_note || '', status: x.status, ordered_at: x.ordered_at,
    updated_at: x.updated_at, status_at: x.status_at || '', status_by: String(x.status_by || '').replace(/^staff:\d+\s*/, ''), revision: foNum_(x.revision) };
}
function foBfOrdersOf_(booking_id) { return foRows_('BreakfastOrders').filter(x => x.booking_id === booking_id && x.status !== 'cancelled').sort((a, c) => a.for_date < c.for_date ? -1 : 1).map(foBfOrderLite_); }
/** Item names for an order, in one language (for emails and the founder's views). */
function foBfDescribe_(o, m, lang) {
  const nm = (arr, id) => { const it = arr.find(x => x.id === id); return it ? (lang === 'hi' ? it.hi : it.en) : id; };
  const parts = [];
  if (o.items.length) parts.push(o.items.map(id => nm(m.included, id)).join(', ') + ' × ' + o.members);
  if (o.tea) parts.push(nm(m.drinks, 'tea') + ' × ' + o.tea);
  if (o.coffee) parts.push(nm(m.drinks, 'coffee') + ' × ' + o.coffee);
  o.extras.forEach(e => parts.push((lang === 'hi' ? e.hi || e.en : e.en) + ' × ' + e.qty + (e.price ? ' (₹' + e.price * e.qty + ')' : '')));
  return parts.join('; ');
}

// ---------------------------------------------------------------- guest page (public, key only) ----------------
function foBfPublicApi_(b) {
  const a = String(b.action || '');
  if (foCounter_('FO_BF_READS', 3600) > FO_BF.READS_PER_HOUR) return { ok: false, code: 'busy', error: 'Too many requests right now. Please message the caretaker on WhatsApp.' };
  const bk = foBfBooking_(b.k);
  if (!bk) return { ok: false, code: 'bad_link', error: 'This link does not work. Please ask the caretaker for a new one.' };
  if (FO_ACTIVE.concat(['completed']).indexOf(bk.status) < 0) return { ok: false, code: 'closed', error: 'This booking is no longer active.' };
  const m = foBfMenu_();
  if (a === 'f.bf.menu') return foBfGuestView_(bk, m);
  if (a === 'f.bf.order') { const out = foBfGuestOrder_(b, bk, m); foFlush_(); return out; }
  return { ok: false, error: 'Unknown action.' };
}
function foBfGuestView_(bk, m) {
  const props = foRows_('Properties'), p = props.find(x => x.property_id === bk.property_id) || {};
  return { ok: true, menu: foBfMenuPublic_(m), today: foToday_(), now: foBfNowHm_(),
    stay: { villa: p.name || bk.property_id, unit: foUnitName_(bk.property_id, bk.unit || ''), guest: String(bk.guest_name || '').split(' ')[0], checkin: bk.checkin, checkout: bk.checkout,
      members: Math.max(1, foNum_(bk.adults) + foNum_(bk.children)), max_members: foBfMaxMembers_(bk), ended: bk.checkout < foToday_() },
    mornings: foBfMornings_(bk, m), orders: foBfOrdersOf_(bk.booking_id).map(o => { delete o.booking_id; delete o.order_id; delete o.status_by; return o; }) };
}
function foBfGuestOrder_(b, bk, m) {
  if (foCounter_('FO_BF_ORDERS', 3600) > FO_BF.ORDERS_PER_HOUR) return { ok: false, code: 'busy', error: 'Too many orders right now. Please message the caretaker on WhatsApp.' };
  const date = foDate_(b.date), morning = foBfMornings_(bk, m).find(x => x.date === date);
  if (!morning) return { ok: false, code: 'date', error: 'Choose a morning during your stay.' };
  if (!morning.open) return { ok: false, code: 'too_late', error: 'Orders for this morning have closed (' + m.end + ').' };
  const max = foBfMaxMembers_(bk), members = Math.round(foNum_(b.members));
  if (!(members >= 1 && members <= max)) return { ok: false, code: 'members', error: 'Members must be between 1 and ' + max + '.' };
  const tea = Math.max(0, Math.round(foNum_(b.tea))), coffee = Math.max(0, Math.round(foNum_(b.coffee)));
  if (tea + coffee > members) return { ok: false, code: 'drinks', error: 'Tea and coffee together cannot be more than the members.' };
  const ids = m.included.map(x => x.id), items = (Array.isArray(b.items) ? b.items : []).map(String).filter((id, i, a) => ids.indexOf(id) >= 0 && a.indexOf(id) === i);
  const extras = [];
  (Array.isArray(b.extras) ? b.extras : []).forEach(e => {
    const it = m.extras.find(x => x.on && x.id === String(e && e.id)), qty = Math.round(foNum_(e && e.qty));
    if (it && qty > 0 && !extras.some(x => x.id === it.id)) extras.push({ id: it.id, en: it.en, hi: it.hi, price: it.price, qty: Math.min(FO_BF.MAX_QTY, qty) });
  });
  if (!items.length && !extras.length && !tea && !coffee) return { ok: false, code: 'empty', error: 'Choose at least one item.' };
  const note = foBfTxt_(b.note, FO_BF.NOTE_MAX), total = extras.reduce((s, e) => s + e.price * e.qty, 0);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let rec, isNew;
  try {
    const ex = foRows_('BreakfastOrders').find(x => x.booking_id === bk.booking_id && x.for_date === date && x.status !== 'cancelled');
    if (ex && ex.status !== 'ordered') return { ok: false, code: 'preparing', error: 'The caretaker has already started this order. Please call or WhatsApp them for changes.' };
    isNew = !ex;
    rec = Object.assign({}, ex || { order_id: foId_('BF'), booking_id: bk.booking_id, for_date: date, ordered_at: foNow_(), revision: 0 }, {
      property_id: bk.property_id, unit: bk.unit || '', members, tea, coffee, items: items.join(','), extras_json: JSON.stringify(extras), extras_total: total, guest_note: note,
      lang: b.lang === 'hi' ? 'hi' : 'en', status: 'ordered', updated_at: foNow_(), updated_by: 'guest' });
    if (ex) { rec.revision = foNum_(ex.revision) + 1; foUpdate_('BreakfastOrders', ex._row, rec); } else foAppend_('BreakfastOrders', rec);
  } finally { lock.releaseLock(); }
  const o = foBfOrderLite_(rec), txt = foBfDescribe_(o, m, 'en');
  foHistory_(bk.booking_id, 'guest', isNew ? 'breakfast_ordered' : 'breakfast_changed', { date, members, order: txt, extras_total: total, note });
  foStaffAlert_('Breakfast ' + (isNew ? 'order' : 'order changed') + ': ' + (bk.guest_name || 'guest') + ' · ' + bk.property_id + ' · ' + date,
    (bk.guest_name || 'The guest') + ' (' + bk.property_id + (bk.unit ? ' · ' + bk.unit : '') + ') ' + (isNew ? 'ordered' : 'changed their') + ' breakfast for ' + date + ':\n' + txt +
    (total ? '\nExtra items: ₹' + total.toLocaleString('en-IN') : '') + (note ? '\nNote: ' + note : '') + '\nThe caretaker sees it in the staff app.');
  delete o.booking_id; delete o.order_id; delete o.status_by;
  return { ok: true, order: o, changed: !isNew };
}

// ---------------------------------------------------------------- staff app ----------------
function foBfStaffRoutes_() { return { 'f.st.bf.link': foBfStaffLink_, 'f.st.bf.status': foBfStaffStatus_, 'f.st.note': foBfStaffNote_ }; }
function foBfStaffBooking_(b, st) {
  const bk = foRows_('Bookings').find(x => x.booking_id === b.booking_id);
  return bk && foStaffAllowed_(st, bk.property_id) && FO_ACTIVE.concat(['completed']).indexOf(bk.status) >= 0 ? bk : null;
}
/** The link for one stay (the staff app puts it in a WhatsApp message). With sent: true it is written to the booking's history. */
function foBfStaffLink_(b, st) {
  const bk = foBfStaffBooking_(b, st); if (!bk) return { ok: false, code: 'not_found', error: 'Booking not found.' };
  if (bk.checkout < foToday_()) return { ok: false, code: 'ended', error: 'This stay has ended.' };
  if (b.sent) { foHistory_(bk.booking_id, foStaffActor_(st), 'breakfast_menu_sent', { by: st.name || st.login_id }); foAudit_(foStaffActor_(st), 'bf_link_sent', bk.booking_id, 'ok'); }
  return { url: foBfLink_(bk.booking_id) };
}
/** The caretaker marks an order preparing / served (or cancels it, for example when the guest asks on the phone). */
function foBfStaffStatus_(b, st) {
  const status = String(b.status || '');
  if (FO_BF_STATUS.indexOf(status) < 0) return { ok: false, code: 'bad_request', error: 'Unknown step.' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const x = foRows_('BreakfastOrders').find(r => r.order_id === b.order_id);
    if (!x || !foStaffAllowed_(st, x.property_id)) return { ok: false, code: 'not_found', error: 'Order not found.' };
    x.status = status; x.status_at = foNow_(); x.status_by = foStaffActor_(st); x.updated_at = foNow_(); x.updated_by = foStaffActor_(st);
    foUpdate_('BreakfastOrders', x._row, x);
    foHistory_(x.booking_id, foStaffActor_(st), 'breakfast_' + status, { date: x.for_date });
    return { order: foBfOrderLite_(x) };
  } finally { lock.releaseLock(); }
}
/** The caretaker's note on a stay (what the guest asked for, anything the founder should know). Kept in the booking's history. */
function foBfStaffNote_(b, st) {
  const bk = foBfStaffBooking_(b, st); if (!bk) return { ok: false, code: 'not_found', error: 'Booking not found.' };
  const text = foClean_(b.text, FO_BF.STAFF_NOTE_MAX).replace(/[<>]/g, '').trim(); if (!text) return { ok: false, code: 'text', error: 'Write the note first.' };
  const at = foNow_(); foHistory_(bk.booking_id, foStaffActor_(st), 'staff_note', text);
  return { note: { text, at, by: st.name || '' } };
}
function foBfNotesOf_(hist, booking_id) {
  return hist.filter(h => h.booking_id === booking_id && h.action === 'staff_note').map(h => ({ text: h.detail, at: h.ts, by: String(h.actor || '').replace(/^staff:\d+\s*/, '') }));
}
/** Adds the menu, each stay's orders, the last time the menu was sent and the caretaker's notes to the staff app's home screen. */
function foBfStaffExtend_(home) {
  const ids = {}; home.bookings.forEach(x => { ids[x.id] = 1; });
  const orders = foRows_('BreakfastOrders').filter(x => ids[x.booking_id] && x.status !== 'cancelled').map(foBfOrderLite_).sort((a, c) => a.date < c.date ? -1 : 1);
  const hist = foRows_('History').filter(h => ids[h.booking_id] && (h.action === 'staff_note' || h.action === 'breakfast_menu_sent'));
  home.bookings.forEach(x => {
    x.bf = orders.filter(o => o.booking_id === x.id);
    const sent = hist.filter(h => h.booking_id === x.id && h.action === 'breakfast_menu_sent').pop(); x.bf_sent = sent ? sent.ts : '';
    x.notes = foBfNotesOf_(hist, x.id);
  });
  home.bf_menu = foBfMenuPublic_(foBfMenu_());
  return home;
}

// ---------------------------------------------------------------- Founder OS ----------------
function foBfRoutes_() { return { 'f.bf.menu.save': [foBfMenuSave_, 'founder'] }; }
/** For the booking detail: the stay's orders and the caretaker's notes. */
function foBfForBooking_(booking_id) {
  const m = foBfMenu_();
  return { breakfast: foBfOrdersOf_(booking_id).map(o => Object.assign(o, { text: foBfDescribe_(o, m, 'en') })), staff_notes: foBfNotesOf_(foRows_('History'), booking_id), breakfast_link: foBfLink_(booking_id) };
}
/** For the data bundle (bookings list): orders of the last 60 days and the next 60. */
function foBfBundle_() {
  const lo = foStaffAddDays_(foToday_(), -60), hi = foStaffAddDays_(foToday_(), 60);
  return foRows_('BreakfastOrders').filter(x => x.for_date >= lo && x.for_date <= hi && x.status !== 'cancelled').map(foBfOrderLite_);
}
/** People & HR → Staff app → Breakfast menu: the whole menu (with switched-off extras) and recent orders. */
function foBfAdmin_() {
  const lo = foStaffAddDays_(foToday_(), -30), bks = foRows_('Bookings');
  const orders = foRows_('BreakfastOrders').filter(x => x.for_date >= lo).reverse().slice(0, 300).map(x => {
    const o = foBfOrderLite_(x), bk = bks.find(y => y.booking_id === x.booking_id) || {};
    return Object.assign(o, { guest: bk.guest_name || '', villa: x.property_id, unit: x.unit });
  });
  return { menu: foBfMenu_(), orders };
}

// ---------------------------------------------------------------- install ----------------
// Joins the other files when the project loads (this file comes after FoCore, FoData and FoStaff), so the live project needs only
// this one new file and no edits elsewhere: the BreakfastOrders tab, the guest page's two public actions, the staff and founder
// routes, and breakfast data on the staff home screen, the booking detail, the data bundle and People & HR → Staff app.
(function foBfInstall_() {
  if (FO_TABS.BreakfastOrders) return;
  FO_TABS.BreakfastOrders = ['order_id', 'booking_id', 'property_id', 'unit', 'for_date', 'members', 'tea', 'coffee', 'items', 'extras_json', 'extras_total', 'guest_note', 'lang', 'status',
    'ordered_at', 'updated_at', 'updated_by', 'status_at', 'status_by', 'revision'];
  const api0 = foApi_, routes0 = foRoutes_, staff0 = foStaffApi_, home0 = foStaffHome_, admin0 = foStaffAdminGet_, hist0 = foBookingHistory_, build0 = foDataBuild_;
  foApi_ = function (b) {
    const a = String((b && b.action) || '');
    if (a !== 'f.bf.menu' && a !== 'f.bf.order') return api0(b);
    try { return foBfPublicApi_(b); }
    catch (e) { foAudit_('system', 'error', a + ': ' + String(e && e.message || e).slice(0, 300), 'error'); return { ok: false, error: 'Something went wrong on the server. It has been logged.' }; }
  };
  foRoutes_ = function () { return Object.assign(routes0(), foBfRoutes_()); };
  foStaffApi_ = function (b) {
    const fn = foBfStaffRoutes_()[String(b.action || '')]; if (!fn) return staff0(b);
    const sess = foStaffAuth_(b.token);
    if (!sess.ok) return { ok: false, auth: false, code: 'signed_out', error: 'Please sign in again.' };
    const out = fn(b, sess.staff) || {}; foFlush_(); if (out.ok === undefined) out.ok = true; return out;
  };
  foStaffHome_ = function (b, st) { const h = home0(b, st); return h && Array.isArray(h.bookings) ? foBfStaffExtend_(h) : h; };
  foStaffAdminGet_ = function (b, user) { const d = admin0(b, user); if (d && d.ok !== false) d.breakfast = foBfAdmin_(); return d; };
  foBookingHistory_ = function (b) { return Object.assign(hist0(b), foBfForBooking_(b.booking_id)); };
  foDataBuild_ = function () { const d = build0(); d.breakfast_orders = foBfBundle_(); return d; };
})();
