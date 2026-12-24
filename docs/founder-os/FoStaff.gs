/**
 * AP Villas Founder OS · Staff portal back end (the caretaker app at www.apvillasandresorts.in/staff/, Hindi first).
 * Added to the same Apps Script project as the other Fo*.gs files (paste as a new file "FoStaff" after FoGrowth).
 *
 * What staff can do (actions "f.st.*", their own sign-in, never the founder's routes):
 *   - see upcoming arrivals, guests in house and departures for their villas, on a list and a calendar built from the SAME
 *     Bookings and Blocks tabs as Founder OS, so their calendar always matches the founder's;
 *   - see only what is still to collect ("₹5,400 to collect", "Paid", "Paid online"), never booking totals, commissions or rates;
 *   - see a guest's phone number from one day before check-in until check-out (FO_STAFF.PHONE_DAYS_BEFORE);
 *   - mark a guest arrived / left, record cash or UPI they collected (goes into the Payments ledger as a normal payment; split UPI + cash
 *     with a payment screenshot: FoStaffPay.gs);
 *   - photograph rooms, bathrooms and kitchens every day: each photo is saved to the private Drive folder "AP Villas Staff Photos"
 *     and checked by AI (which area it shows, clean or not) with the FREE Gemini / Groq keys AP Brain already uses
 *     (Script Properties GEMINI_API_KEY / GROQ_API_KEY). No key, or AI turned off in Settings: the manager reviews the photos;
 *   - make restaurant / guest-service bills (numbered E-0001, E-0002 …). The PDF is drawn on the phone from the bill book template.
 *
 * Founder side (actions "f.staffadmin.*", normal Founder OS session and roles): staff logins (login ID = mobile number, PIN typed by
 * the founder, stored only as a PBKDF2 digest with the server pepper), villas each login may see, today's cleaning board, photo review,
 * bills, and settings (AI on/off, email alerts, how many rooms / bathrooms / kitchens each villa has).
 *
 * Security: staff sessions are separate Script Properties (FO_SS_*), so a staff token can never open a founder route; 7-day sessions
 * (a caretaker's own phone), 5 wrong PINs on a login → 15-minute pause and an email to the founder; 40 wrong PINs an hour in all → pause.
 */
const FO_STAFF = {
  SESSION_DAYS: 7, IDLE_DAYS: 3, PIN_MIN: 6, FAILS_PER_LOGIN: 5, FAILS_WINDOW_S: 900, FAILS_ALL_HOUR: 40,
  PHONE_DAYS_BEFORE: 1, AHEAD_DAYS: 60, PHOTO_MAX_B64: 2800000, PHOTOS_PER_DAY: 200, BILL_ITEMS: 40, BILLS_SHOWN: 40,
  FOLDER: 'AP Villas Staff Photos',
  CHECKOUT_TIME: '09:30', LATE_AFTER: '10:00',   // check-out 9:30 AM (business facts); after 10:00 counts as a late check-out
};
// Areas to photograph each day, per villa or per suite ("villa|suite"). Overridden by Settings key staff_areas (same shape, from Founder OS).
// Bedroom counts from content/business-facts.json; bathroom counts there are TODO for most villas, so 1 is assumed until the founder sets it.
const FO_STAFF_AREAS = {
  'divinestay': { room: 3, bathroom: 1, kitchen: 1 },
  'ap-suite': { room: 2, bathroom: 1, kitchen: 1 },
  'om-shanti-stay': { room: 2, bathroom: 1, kitchen: 1 },
  'villa-aranya': { room: 3, bathroom: 1, kitchen: 1 },
  'rudrangan-suites|classic': { room: 2, bathroom: 2, kitchen: 1 },   // 2 bedrooms, kitchenette, 2 washrooms
  'rudrangan-suites|deluxe': { room: 2, bathroom: 2, kitchen: 1 },    // 1 bedroom + big hall, kitchen, 2 washrooms
  'rudrangan-suites|supreme': { room: 2, bathroom: 2, kitchen: 1 },   // 1 bedroom + double hall, kitchen, 2 washrooms
};
const FO_STAFF_AREA_KEYS = ['room', 'bathroom', 'kitchen', 'other'];
// Room-ready checklist for every stay (the founder edits it in Founder OS → Staff & Housekeeping → Room checklist; saved as Settings staff_checklist).
// rule: how many to keep out: 'guest' = n per guest, 'room' = n per bedroom, 'bathroom' = n per bathroom, 'fixed' = n, 'check' = just a tick.
const FO_STAFF_CHECKLIST = [
  { id: 'water', en: 'Drinking water bottles', hi: 'पीने के पानी की बोतलें', rule: 'guest', n: 2 },
  { id: 'towels', en: 'Fresh towels', hi: 'साफ़ तौलिये', rule: 'guest', n: 1 },
  { id: 'linen', en: 'Fresh bedsheets and pillow covers', hi: 'नई चादर और तकिये के कवर', rule: 'room', n: 1 },
  { id: 'soap', en: 'Soap', hi: 'साबुन', rule: 'bathroom', n: 1 },
  { id: 'dispensers', en: 'Shampoo, body wash, hand wash filled', hi: 'शैम्पू, बॉडी वॉश, हैंड वॉश भरे हुए', rule: 'bathroom', n: 1 },
  { id: 'toiletries', en: 'Toiletries kit (toothpaste, comb)', hi: 'टॉयलेटरी किट (टूथपेस्ट, कंघी)', rule: 'guest', n: 1 },
  { id: 'tissue', en: 'Toilet paper / tissues', hi: 'टॉयलेट पेपर / टिश्यू', rule: 'bathroom', n: 1 },
  { id: 'dustbin', en: 'Empty dustbins with new bags', hi: 'डस्टबिन खाली, नई थैली', rule: 'check', n: 0 },
  { id: 'geyser', en: 'Hot water, lights, fans, AC and TV remote work', hi: 'गरम पानी, लाइट, पंखे, AC और TV रिमोट चालू', rule: 'check', n: 0 },
  { id: 'wifi_card', en: 'Wi-Fi and house rules card in the room', hi: 'वाई-फ़ाई और नियम वाला कार्ड कमरे में', rule: 'check', n: 0 },
];
const FO_STAFF_RULES = ['guest', 'room', 'bathroom', 'fixed', 'check'];
const FO_STAFF_BILL_CATS = ['dining', 'aarti', 'travel', 'extra_stay', 'laundry', 'other'];
const FO_STAFF_PAY = { cash: 'Cash', upi: 'UPI' };
const FO_STAFF_ONLINE = /upi|card|bank|razorpay|online|booking site|net ?banking|transfer/i;

// ---------------------------------------------------------------- helpers ----------------
function foStaffId_(v) { const d = String(v == null ? '' : v).replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; }
function foStaffSettings_() {
  const s = typeof foSettings_ === 'function' ? foSettings_() : {};
  let areas = {}; try { areas = JSON.parse(s.staff_areas || '{}') || {}; } catch (e) { areas = {}; }
  const hour = Math.round(foNum_(s.staff_report_hour)), h = s.staff_report_hour !== undefined && s.staff_report_hour !== '' && hour >= 0 && hour <= 23 ? hour : 19;
  let checklist = null; try { checklist = JSON.parse(s.staff_checklist || 'null'); } catch (e) { checklist = null; }
  return { ai: s.staff_ai === 'off' ? 'off' : 'on', alerts: s.staff_alerts === 'off' ? 'off' : 'on', report: s.staff_report === 'off' ? 'off' : 'on', report_hour: h, areas,
    checklist: Array.isArray(checklist) && checklist.length ? checklist : FO_STAFF_CHECKLIST };
}
function foStaffLite_(s) {
  return { login_id: s.login_id, name: s.name, phone: s.phone || s.login_id, email: s.email || '', lang: s.lang === 'en' ? 'en' : 'hi', property_ids: String(s.property_ids || 'all'), status: s.status, emp_id: s.emp_id || '', last_login: s.last_login || '', pin_set: !!s.pin_hash, role: s.role === 'manager' ? 'manager' : 'caretaker' };
}
/** A login linked to a team member (People & HR) works only while that person is active there. */
function foStaffEmpOk_(s) { if (!s.emp_id) return true; const e = foRows_('Employees').find(x => x.emp_id === s.emp_id); return !e || e.status === 'active'; }
function foStaffAllowed_(st, pid) { const ids = String(st.property_ids || 'all'); return ids === 'all' || ids.split(',').map(x => x.trim()).indexOf(pid) >= 0; }
function foStaffActor_(st) { return 'staff:' + st.login_id + (st.name ? ' ' + String(st.name).slice(0, 40) : ''); }
function foStaffAddDays_(d, n) { return new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); }
/** Every place the staff photograph: a villa, or each suite of a villa let as separate suites. */
function foStaffPlaces_(st, settings) {
  const set = settings || foStaffSettings_(), out = [];
  foRows_('Properties').filter(p => p.active !== 'no' && (!st || foStaffAllowed_(st, p.property_id))).forEach(p => {
    const suites = FO_UNITS[p.property_id] || [];
    const one = (unit, name) => {
      const key = p.property_id + (unit ? '|' + unit : ''), base = FO_STAFF_AREAS[key] || { room: Math.max(1, Math.round(foNum_(p.bedrooms)) || 1), bathroom: 1, kitchen: 1 };
      const o = set.areas[key] || {}, need = {};
      ['room', 'bathroom', 'kitchen'].forEach(a => { need[a] = o[a] !== undefined && isFinite(Number(o[a])) ? Math.max(0, Math.min(12, Math.round(Number(o[a])))) : base[a]; });
      out.push({ key, villa: p.property_id, unit: unit || '', name, need });
    };
    if (suites.length) suites.forEach(u => one(u[0], p.name + ' · ' + u[1])); else one('', p.name);
  });
  return out;
}
/** What the staff may see about money for one stay: never the total, only what is left to collect or that it is paid. */
function foStaffCollect_(bk, pays) {
  const mine = pays.filter(p => p.booking_id === bk.booking_id), paidAny = mine.some(p => p.type === 'payment' && foNum_(p.amount) > 0);
  const paidRows = mine.filter(p => p.type === 'payment' && foNum_(p.amount) > 0);   // "paid online" only when every payment was online (a split UPI + cash stay is just "paid")
  const online = /booking site/i.test(bk.payment_channel || '') || (paidRows.length > 0 && paidRows.every(p => FO_STAFF_ONLINE.test(p.method || '')));
  if (/booking site/i.test(bk.payment_channel || '') && !paidAny) return { state: 'online', amount: 0 };   // OTA collected it
  if (!foHasNum_(bk.gross_amount)) return { state: 'ask', amount: 0 };   // amount not entered in Founder OS yet
  const due = Math.round(foBookingDue_(bk, pays));
  if (due > 0.5) return { state: 'due', amount: due };
  return { state: online ? 'online' : 'paid', amount: 0 };
}
function foStaffAlert_(subject, body) {
  if (foStaffSettings_().alerts === 'off') return;
  const to = PropertiesService.getScriptProperties().getProperty('FO_FOUNDER_EMAIL'); if (!to) return;
  try { MailApp.sendEmail({ to, name: 'AP Villas Staff portal', subject, body: body + '\n\nFounder OS → People & HR → Staff app: https://www.apvillasandresorts.in/founder/#/hr/staffapp\n(Turn these emails off there under Settings.)' }); } catch (e) {}
}

/** The checklist for one stay: each item with how many to keep out (from guests, bedrooms, bathrooms) and whether it is ticked. */
function foStaffCheckFor_(bk, place, settings, checks) {
  const guests = Math.max(1, foNum_(bk.adults) + foNum_(bk.children)), need = (place && place.need) || { room: 1, bathroom: 1 };
  const done = {}; checks.filter(c => c.booking_id === bk.booking_id).forEach(c => { done[c.item_id] = c.done === 'yes' ? c.at : ''; });
  const items = settings.checklist.map(it => {
    const n = foNum_(it.n), qty = it.rule === 'guest' ? n * guests : it.rule === 'room' ? n * Math.max(1, need.room || 1) : it.rule === 'bathroom' ? n * Math.max(1, need.bathroom || 1) : it.rule === 'fixed' ? n : 0;
    return { id: it.id, qty, done: done[it.id] || '' };
  });
  return { total: items.length, done: items.filter(i => i.done).length, items };
}
function foStaffPlaceOf_(bk, places) { return places.find(p => p.key === bk.property_id + (FO_UNITS[bk.property_id] && bk.unit ? '|' + bk.unit : '')) || places.find(p => p.villa === bk.property_id); }

// ---------------------------------------------------------------- staff sign-in & sessions ----------------
function foStaffSessionKey_(token) { return 'FO_SS_' + foHmac_('st:' + String(token)).slice(0, 40); }
function foStaffLogin_(b) {
  const id = foStaffId_(b.login_id), pin = String(b.pin || '').slice(0, 64);
  const generic = { ok: false, code: 'bad', error: 'Mobile number or PIN is not right.' };
  if (foCounterValue_('FO_STF_ALL') >= FO_STAFF.FAILS_ALL_HOUR) return { ok: false, code: 'paused', error: 'Staff sign-in is paused for a while. Please ask the manager.' };
  if (id && foCounterValue_('FO_STF_' + id) >= FO_STAFF.FAILS_PER_LOGIN) return { ok: false, code: 'locked', error: 'Too many wrong PINs. Wait 15 minutes or ask the manager.' };
  const s0 = id ? foRows_('StaffLogins').find(x => x.login_id === id && x.status === 'active') : null, s = s0 && foStaffEmpOk_(s0) ? s0 : null;
  if (!s || !s.pin_hash) { foPbkdf2_(pin || 'x', 'decoy', FO.PASS_ROUNDS); foStaffFail_(id, s ? 'no PIN set' : 'unknown login'); return generic; }
  if (!foSafeEqual_(foPbkdf2_(pin, s.pin_salt, FO.PASS_ROUNDS), s.pin_hash)) { foStaffFail_(id, 'wrong PIN', s); return generic; }
  const token = foRandom_() + foRandom_(), now = Date.now();
  PropertiesService.getScriptProperties().setProperty(foStaffSessionKey_(token), JSON.stringify({ login_id: s.login_id, created: now, last: now }));
  s.last_login = foNow_(); foUpdate_('StaffLogins', s._row, s);
  foAudit_(foStaffActor_(s), 'staff_login', '', 'ok');
  foStaffPrune_();
  return { ok: true, token, staff: foStaffLite_(s), days: FO_STAFF.SESSION_DAYS };
}
function foStaffFail_(id, why, s) {
  const n = id ? foCounter_('FO_STF_' + id, FO_STAFF.FAILS_WINDOW_S) : 0;
  foCounter_('FO_STF_ALL', 3600);
  foAudit_('staff:' + (id || '(blank)'), 'staff_login_failed', why, 'denied');
  if (s && n === FO_STAFF.FAILS_PER_LOGIN) foStaffAlert_('Staff portal: ' + (s.name || id) + ' paused after wrong PINs', FO_STAFF.FAILS_PER_LOGIN + ' wrong PINs were tried for the staff login ' + id + ' (' + (s.name || '') + '), so it is paused for 15 minutes.\nIf this was not your staff member, open Founder OS and give that login a new PIN.');
}
function foStaffAuth_(token) {
  if (!token || String(token).length < 40) return { ok: false };
  const p = PropertiesService.getScriptProperties(), key = foStaffSessionKey_(token), raw = p.getProperty(key);
  if (!raw) return { ok: false };
  const x = JSON.parse(raw), now = Date.now();
  if (now - x.created > FO_STAFF.SESSION_DAYS * 86400000 || now - x.last > FO_STAFF.IDLE_DAYS * 86400000) { p.deleteProperty(key); return { ok: false }; }
  const s = foRows_('StaffLogins').find(r => r.login_id === x.login_id && r.status === 'active');
  if (!s || !foStaffEmpOk_(s)) { p.deleteProperty(key); return { ok: false }; }
  if (now - x.last > 60000) { x.last = now; p.setProperty(key, JSON.stringify(x)); }
  return { ok: true, staff: s, key };
}
function foStaffSignOut_(login_id) {
  const p = PropertiesService.getScriptProperties(), all = p.getProperties(); let n = 0;
  Object.keys(all).filter(k => k.indexOf('FO_SS_') === 0).forEach(k => { const x = JSON.parse(all[k] || '{}'); if (!login_id || x.login_id === login_id) { p.deleteProperty(k); n++; } });
  return n;
}
function foStaffPrune_() {
  const p = PropertiesService.getScriptProperties(), all = p.getProperties(), now = Date.now();
  Object.keys(all).filter(k => k.indexOf('FO_SS_') === 0).forEach(k => { const x = JSON.parse(all[k] || '{}'); if (now - x.created > FO_STAFF.SESSION_DAYS * 86400000 || now - x.last > FO_STAFF.IDLE_DAYS * 86400000) p.deleteProperty(k); });
}

/** Router for the staff app (called from foApi_ for actions starting "f.st."). */
function foStaffApi_(b) {
  const a = String(b.action || '');
  if (a === 'f.st.login') return foStaffLogin_(b);
  const sess = foStaffAuth_(b.token);
  if (!sess.ok) return { ok: false, auth: false, code: 'signed_out', error: 'Please sign in again.' };
  const st = sess.staff, routes = {
    'f.st.home': foStaffHome_, 'f.st.mark': foStaffMark_, 'f.st.pay': foStaffPay_, 'f.st.photo': foStaffPhoto_, 'f.st.photo.area': foStaffPhotoArea_,
    'f.st.bill.save': foStaffBillSave_, 'f.st.lang': foStaffLang_, 'f.st.check': foStaffCheck_, 'f.st.review': foStaffGuestReview_, 'f.st.checkout': foStaffCheckout_, 'f.st.issue': foStaffIssueAdd_, 'f.st.inspect': foStaffInspectSubmit_,
    'f.st.logout': () => { PropertiesService.getScriptProperties().deleteProperty(sess.key); foAudit_(foStaffActor_(st), 'staff_logout', '', 'ok'); return {}; },
    ...(typeof foSpayStaffRoutes_ === 'function' ? foSpayStaffRoutes_() : {}),   // money received: UPI with screenshot + cash, split (FoStaffPay.gs)
    ...(st.role === 'manager' && typeof foStaffMgrRoutes_ === 'function' ? foStaffMgrRoutes_() : {}),   // staff manager (FoStaffManager.gs): cleanliness checks + cameras
    ...(typeof foBfStaffRoutes_ === 'function' ? foBfStaffRoutes_() : {}),   // breakfast menu link, order status, caretaker notes (FoBreakfast.gs)
  };
  const fn = routes[a]; if (!fn) return { ok: false, code: 'unknown', error: 'Unknown action.' };
  const out = fn(b, st) || {};
  foFlush_();
  if (out.ok === undefined) out.ok = true;
  return out;
}

// ---------------------------------------------------------------- what the staff see ----------------
function foStaffHome_(b, st) {
  const today = foToday_(), until = foStaffAddDays_(today, FO_STAFF.AHEAD_DAYS), settings = foStaffSettings_();
  const props = foRows_('Properties'), pays = foRows_('Payments'), guests = foRows_('Guests'), bills = foRows_('StaffBills');
  const marks = {};
  foRows_('History').forEach(h => { if (/^staff_(arrived|left)(_undo)?$/.test(h.action)) { const m = marks[h.booking_id] || (marks[h.booking_id] = {}), k = h.action.replace(/^staff_|_undo$/g, ''); let at = h.ts; try { const d = JSON.parse(h.detail || '{}'); if (d.at) at = d.at; if (k === 'left') m.late = /_undo$/.test(h.action) ? '' : (d.late ? 'yes' : ''); } catch (e) {} m[k] = /_undo$/.test(h.action) ? '' : at; } });
  const pname = id => { const p = props.find(x => x.property_id === id); return p ? p.name : id; };
  const allPlaces = foStaffPlaces_(null, settings), checks = foRows_('StaffChecks'), soon = foStaffAddDays_(today, 1);
  const reviewed = {}; foRows_('GuestReviews').forEach(r => { reviewed[r.booking_id] = true; });
  const bookings = foRows_('Bookings').filter(bk => FO_ACTIVE.concat(['completed']).indexOf(bk.status) >= 0 && foStaffAllowed_(st, bk.property_id) && bk.checkin <= until &&
      (bk.checkout >= today || (bk.checkout >= foStaffAddDays_(today, -3) && bk.checkin < today && !reviewed[bk.booking_id])))
    .sort((x, y) => x.checkin < y.checkin ? -1 : x.checkin > y.checkin ? 1 : 0)
    .map(bk => {
      const g = guests.find(x => x.guest_id === bk.guest_id) || {}, showPhone = foStaffAddDays_(bk.checkin, -FO_STAFF.PHONE_DAYS_BEFORE) <= today && today <= bk.checkout;
      const billsDue = bills.filter(x => x.booking_id === bk.booking_id && x.status === 'due' && x.void !== 'yes').reduce((s, x) => s + foNum_(x.total), 0);
      return { id: bk.booking_id, ref: bk.external_id || bk.booking_id, villa: bk.property_id, villa_name: pname(bk.property_id), unit: bk.unit || '', unit_name: foUnitName_(bk.property_id, bk.unit || ''),
        place: bk.property_id + (FO_UNITS[bk.property_id] && bk.unit ? '|' + bk.unit : ''), guest: bk.guest_name || '', checkin: bk.checkin, checkout: bk.checkout, nights: foNum_(bk.nights) || foNights_(bk.checkin, bk.checkout),
        adults: foNum_(bk.adults), children: foNum_(bk.children), tentative: bk.status === 'tentative', channel: bk.channel || '',
        collect: foStaffCollect_(bk, pays), bills_due: billsDue, phone: showPhone ? (g.phone || '') : '', phone_from: foStaffAddDays_(bk.checkin, -FO_STAFF.PHONE_DAYS_BEFORE),
        arrived: (marks[bk.booking_id] || {}).arrived || '', left: (marks[bk.booking_id] || {}).left || '', late: (marks[bk.booking_id] || {}).late === 'yes',
        check: bk.checkin <= soon && bk.checkout >= today ? foStaffCheckFor_(bk, foStaffPlaceOf_(bk, allPlaces), settings, checks) : null, reviewed: !!reviewed[bk.booking_id] };
    });
  const blocks = foRows_('Blocks').filter(x => foStaffAllowed_(st, x.property_id) && x.end > today && x.start <= until).map(x => ({ villa: x.property_id, villa_name: pname(x.property_id), start: x.start, end: x.end, reason: x.reason }));
  const photos = foRows_('StaffPhotos').filter(x => x.date === today && foStaffAllowed_(st, x.property_id)).map(foStaffPhotoLite_);
  const myBills = bills.filter(x => foStaffAllowed_(st, x.property_id) && x.void !== 'yes' && x.date >= foStaffAddDays_(today, -14)).slice(-FO_STAFF.BILLS_SHOWN).reverse().map(foStaffBillLite_);
  const places = foStaffPlaces_(st, settings), keys = places.map(p => p.key), rev = foStaffReview_(today, settings);
  const review = { score: rev.score, places: rev.places.filter(p => keys.indexOf(p.key) >= 0).map(p => ({ key: p.key, score: p.score, status: p.status, missing: p.missing, issues: p.issues.map(i => ({ area: i.area, photo_id: i.photo_id, note_en: i.note_en, note_hi: i.note_hi })) })) };
  const spay = typeof foSpayHome_ === 'function' ? foSpayHome_(st, bookings) : {};   // FoStaffPay.gs: payments per stay + the caretaker's cash
  const home = { today, server_time: foNow_(), staff: foStaffLite_(st), places, review, bookings, blocks, photos, bills: myBills, money: spay.money || null,
    checklist: settings.checklist.map(it => ({ id: it.id, en: it.en, hi: it.hi || it.en, rule: it.rule })),
    issues: foRows_('StaffIssues').filter(x => x.status !== 'fixed' && foStaffAllowed_(st, x.property_id)).map(x => ({ issue_id: x.issue_id, place: x.place, text: x.text, urgent: x.urgent === 'yes', severity: x.severity || (x.urgent === 'yes' ? 'high' : 'medium'), category: x.category || 'other', date: x.date, status: x.status })),
    readiness: foStaffReadiness_(today, settings).filter(r => keys.indexOf(r.key) >= 0), inspections: foRows_('StaffInspections').filter(x => x.date >= foStaffAddDays_(today, -7) && keys.indexOf(x.place) >= 0).slice(-40).reverse().map(foStaffInspLite_),
    ai: settings.ai === 'on' && foStaffAiReady_().any, villas: props.filter(p => p.active !== 'no' && foStaffAllowed_(st, p.property_id)).map(p => ({ id: p.property_id, name: p.name, units: (FO_UNITS[p.property_id] || []).map(u => ({ id: u[0], name: u[1] })) })) };
  return typeof foBfStaffExtend_ === 'function' ? foBfStaffExtend_(home) : home;   // breakfast orders and caretaker notes (FoBreakfast.gs)
}
function foStaffPhotoLite_(x) { return { photo_id: x.photo_id, date: x.date, place: x.place, villa: x.property_id, unit: x.unit, area: x.area, area_source: x.area_source, clean: x.clean, score: x.score === '' ? '' : foNum_(x.score), confidence: foNum_(x.confidence), note_en: x.note_en, note_hi: x.note_hi, taken_at: x.taken_at, taken_by: x.taken_by, review: x.review, review_note: x.review_note,
  checks: x.checks || '', damage: x.damage || '', left_items: x.left_items || '', match: x.match === '' || x.match == null ? '' : foNum_(x.match), ref: x.ref === 'yes', flags: x.flags || '', dup_of: x.dup_of || '', second: x.second === 'yes', provider: x.provider || '' }; }
function foStaffBillLite_(x) {
  let items = []; try { items = JSON.parse(x.items_json || '[]'); } catch (e) {}
  return { bill_id: x.bill_id, bill_no: x.bill_no, date: x.date, booking_id: x.booking_id, ref: x.booking_ref, villa: x.property_id, unit: x.unit, place_name: x.place_name, guest_name: x.guest_name, phone: x.phone, items, categories: String(x.categories || '').split(',').filter(String),
    subtotal: foNum_(x.subtotal), discount: foNum_(x.discount), total: foNum_(x.total), payment: x.payment, method_ref: x.method_ref, status: x.status, paid_at: x.paid_at, staff_name: x.staff_name, created_at: x.created_at, void: x.void === 'yes' };
}
function foStaffLang_(b, st) {
  const lang = b.lang === 'en' ? 'en' : 'hi'; if (st.lang === lang) return { lang };
  st.lang = lang; st.updated_at = foNow_(); foUpdate_('StaffLogins', st._row, st); return { lang };
}

/** Guest arrived / left (or undo, the same day). Written to the booking's History, so Founder OS shows it too. */
/** The time staff give for an arrival or a check-out ("HH:MM", today, IST); none = now. Late = after 10:00 on the check-out day, or a day later. */
function foStaffMarkAt_(b, bk, what) {
  const today = foToday_(), now = foNow_(), time = String(b.time || '').trim();
  let at = now;
  if (time) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return { ok: false, code: 'time', error: 'Write the time as HH:MM.' };
    at = today + 'T' + time + ':00+05:30';
    if (Date.parse(at) > Date.now() + 5 * 60000) return { ok: false, code: 'future', error: 'That time has not come yet.' };
  }
  const hhmm = Utilities.formatDate(new Date(Date.parse(at)), FO.TZ, 'HH:mm');
  const late = what === 'left' && (today > bk.checkout || (today === bk.checkout && hhmm > FO_STAFF.LATE_AFTER));
  return { at, hhmm, late };
}
function foStaffMark_(b, st) {
  const what = String(b.what || ''), today = foToday_();
  if (['arrived', 'left', 'arrived_undo', 'left_undo'].indexOf(what) < 0) return { ok: false, code: 'bad_request', error: 'Unknown step.' };
  const bk = foRows_('Bookings').find(x => x.booking_id === b.booking_id);
  if (!bk || !foStaffAllowed_(st, bk.property_id) || FO_ACTIVE.indexOf(bk.status) < 0) return { ok: false, code: 'not_found', error: 'Booking not found.' };
  if (/^arrived/.test(what) && today < foStaffAddDays_(bk.checkin, -1)) return { ok: false, code: 'too_early', error: 'This guest arrives on ' + bk.checkin + '.' };
  if (/^left/.test(what) && today < bk.checkin) return { ok: false, code: 'too_early', error: 'This guest has not arrived yet.' };
  const t = /_undo$/.test(what) ? { at: foNow_(), hhmm: '', late: false } : foStaffMarkAt_(b, bk, what);
  if (t.ok === false) return t;
  foHistory_(bk.booking_id, foStaffActor_(st), 'staff_' + what, what === 'left' ? { at: t.at, late: t.late, recorded: foNow_() } : { at: t.at, recorded: foNow_() });
  foAudit_(foStaffActor_(st), 'staff_' + what, bk.booking_id + (t.hhmm ? ' ' + t.hhmm : ''), 'ok');
  if (what === 'arrived' || what === 'left') {
    const due = foStaffCollect_(bk, foRows_('Payments'));
    foStaffAlert_('Staff: ' + (bk.guest_name || 'guest') + (what === 'arrived' ? ' checked in' : ' checked out') + ' · ' + bk.property_id + (t.late ? ' · LATE check-out ' + t.hhmm : ''),
      (st.name || st.login_id) + ' marked ' + (bk.guest_name || 'the guest') + ' as ' + (what === 'arrived' ? 'arrived' : 'left') + ' (' + bk.property_id + (bk.unit ? ' · ' + bk.unit : '') + ', ' + bk.checkin + ' to ' + bk.checkout + ') at ' + t.hhmm + ' IST' +
      (t.late ? ' (late: check-out time is ' + FO_STAFF.CHECKOUT_TIME + ')' : '') + '.' +
      (due.state === 'due' ? '\nStill to collect: ₹' + due.amount.toLocaleString('en-IN') + '.' : ''));
  }
  if (what === 'left' && !b._review_now && st.email && !foRows_('GuestReviews').some(r => r.booking_id === bk.booking_id))
    foStaffMail_(st, foStaffT_(st, 'review_subject', { guest: foStaffHi_(st, bk.guest_name || '') }), foStaffT_(st, 'review_body', { guest: foStaffHi_(st, bk.guest_name || ''), villa: foStaffHi_(st, (foRows_('Properties').find(p => p.property_id === bk.property_id) || {}).name || bk.property_id), link: 'https://www.apvillasandresorts.in/staff/#review=' + encodeURIComponent(bk.booking_id) }));
  return { mark: what, at: t.at, late: !!t.late };
}
/** Check-out in one step: the time the guest left and the caretaker's review of the guest. Nothing is saved if the review is incomplete. */
function foStaffCheckout_(b, st) {
  const bk = foRows_('Bookings').find(x => x.booking_id === b.booking_id);
  if (!bk || !foStaffAllowed_(st, bk.property_id) || FO_ACTIVE.indexOf(bk.status) < 0) return { ok: false, code: 'not_found', error: 'Booking not found.' };
  if (foToday_() < bk.checkin) return { ok: false, code: 'too_early', error: 'This guest has not arrived yet.' };
  const t = foStaffMarkAt_(b, bk, 'left'); if (t.ok === false) return t;
  if (!b.review || !(Math.round(foNum_(b.review.rating)) >= 1)) return { ok: false, code: 'rating', error: 'Choose 1 to 5 stars.' };
  const m = foStaffMark_({ booking_id: bk.booking_id, what: 'left', time: b.time, _review_now: true }, st); if (m.ok === false) return m;
  const r = foStaffGuestReview_({ booking_id: bk.booking_id, review: b.review, _checkout: { at: m.at, late: m.late } }, st);
  return Object.assign({}, r, { mark: 'left', at: m.at, late: m.late });
}
/** Tick or untick one checklist item for a stay (kept per booking in tab StaffChecks, shown in Founder OS). */
function foStaffCheck_(b, st) {
  const settings = foStaffSettings_(), item = settings.checklist.find(i => i.id === b.item_id);
  const bk = foRows_('Bookings').find(x => x.booking_id === b.booking_id);
  if (!item || !bk || !foStaffAllowed_(st, bk.property_id) || FO_ACTIVE.indexOf(bk.status) < 0) return { ok: false, code: 'not_found', error: 'Not found.' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const row = foRows_('StaffChecks').find(c => c.booking_id === bk.booking_id && c.item_id === item.id), rec = { booking_id: bk.booking_id, item_id: item.id, done: b.done ? 'yes' : '', at: foNow_(), by: foStaffActor_(st) };
    if (row) foUpdate_('StaffChecks', row._row, rec); else foAppend_('StaffChecks', rec);
  } finally { lock.releaseLock(); }
  const c = foStaffCheckFor_(bk, foStaffPlaceOf_(bk, foStaffPlaces_(null, settings)), settings, foRows_('StaffChecks'));
  if (c.done === c.total && b.done) foHistory_(bk.booking_id, foStaffActor_(st), 'staff_checklist_done', { items: c.total });
  return { check: c };
}

/** Cash / UPI the staff collected: for a stay (into Payments, like any payment) or for one of their bills. Never more than what is due. */
function foStaffPay_(b, st) {
  const amount = Math.round(foNum_(b.amount) * 100) / 100, method = FO_STAFF_PAY[String(b.method || '').toLowerCase()];
  if (!method) return { ok: false, code: 'method', error: 'Choose cash or UPI.' };
  if (!(amount > 0)) return { ok: false, code: 'amount', error: 'Enter the amount received.' };
  const ref = foClean_(b.ref, 40).replace(/[^\w\s\-\/.]/g, '').trim();
  if (b.kind === 'bill') {
    const lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      const x = foRows_('StaffBills').find(r => r.bill_id === b.bill_id);
      if (!x || !foStaffAllowed_(st, x.property_id) || x.void === 'yes') return { ok: false, code: 'not_found', error: 'Bill not found.' };
      if (x.status !== 'due') return { ok: false, code: 'already_paid', error: 'This bill is already paid.' };
      if (Math.abs(amount - foNum_(x.total)) > 1) return { ok: false, code: 'bill_amount', error: 'A bill is collected in full: ₹' + foNum_(x.total) + '.' };
      x.status = 'paid'; x.paid_at = foNow_(); x.paid_method = method; x.paid_ref = ref; x.paid_by = foStaffActor_(st);
      foUpdate_('StaffBills', x._row, x);
      if (x.booking_id) foHistory_(x.booking_id, foStaffActor_(st), 'staff_bill_paid', { bill: x.bill_no, amount, method });
      foAudit_(foStaffActor_(st), 'staff_bill_paid', x.bill_no + ' ₹' + amount + ' ' + method, 'ok');
      foStaffAlert_('Staff collected ₹' + amount.toLocaleString('en-IN') + ' for bill ' + x.bill_no, (st.name || st.login_id) + ' collected ₹' + amount.toLocaleString('en-IN') + ' by ' + method + (ref ? ' (ref ' + ref + ')' : '') + ' for bill ' + x.bill_no + ' (' + (x.guest_name || 'guest') + ').');
      return { bill: foStaffBillLite_(x) };
    } finally { lock.releaseLock(); }
  }
  const bk = foRows_('Bookings').find(x => x.booking_id === b.booking_id);
  if (!bk || !foStaffAllowed_(st, bk.property_id) || FO_ACTIVE.indexOf(bk.status) < 0) return { ok: false, code: 'not_found', error: 'Booking not found.' };
  const before = foStaffCollect_(bk, foRows_('Payments'));
  if (before.state !== 'due') return { ok: false, code: before.state === 'ask' ? 'ask' : 'already_paid', error: before.state === 'ask' ? 'The amount for this stay is not in Founder OS yet. Ask the manager.' : 'Nothing is left to collect for this stay.' };
  if (amount > before.amount + 1) return { ok: false, code: 'too_much', error: 'More than what is left to collect (₹' + before.amount + ').' };
  const r = foPaymentAdd_({ booking_id: bk.booking_id, amount, type: 'payment', date: foToday_(), method, reference: (ref ? ref + ' · ' : '') + 'collected by staff' }, { email: foStaffActor_(st) });
  if (r.ok === false) return r;
  const after = foStaffCollect_(bk, foRows_('Payments'));
  foStaffAlert_('Staff collected ₹' + amount.toLocaleString('en-IN') + ' · ' + (bk.guest_name || bk.booking_id),
    (st.name || st.login_id) + ' recorded ₹' + amount.toLocaleString('en-IN') + ' by ' + method + (ref ? ' (ref ' + ref + ')' : '') + ' from ' + (bk.guest_name || 'the guest') + ' (' + bk.property_id + ', ' + bk.checkin + ' to ' + bk.checkout + ').\n' +
    (after.state === 'due' ? 'Still to collect: ₹' + after.amount.toLocaleString('en-IN') + '.' : 'Nothing is left to collect for this stay.') + '\nIt is saved in Payments as payment ' + r.payment.payment_id + '.');
  return { collect: after, payment_id: r.payment.payment_id };
}

// ---------------------------------------------------------------- cleaning photos + AI check ----------------
function foStaffFolder_() {
  const p = PropertiesService.getScriptProperties(), id = p.getProperty('FO_STAFF_FOLDER');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const f = DriveApp.createFolder(FO_STAFF.FOLDER); p.setProperty('FO_STAFF_FOLDER', f.getId()); return f;
}
function foStaffAiReady_() { const p = PropertiesService.getScriptProperties(), gemini = !!p.getProperty('GEMINI_API_KEY'), groq = !!p.getProperty('GROQ_API_KEY'); return { gemini, groq, any: gemini || groq }; }
/** What the AI checks in each photo (answer per item: yes / no / na). */
const FO_STAFF_CHECKS = ['bed_made', 'fresh_linen', 'floor_clean', 'dust_free', 'towels_fresh', 'toiletries', 'water_bottles', 'bin_empty', 'toilet_clean', 'basin_mirror', 'stove_counter', 'sink_empty', 'tidy'];
const FO_STAFF_CHECK_EN = { bed_made: 'bed made', fresh_linen: 'fresh linen', floor_clean: 'floor clean', dust_free: 'no dust', towels_fresh: 'fresh towels', toiletries: 'soap & toiletries', water_bottles: 'water bottles', bin_empty: 'bin empty', toilet_clean: 'toilet clean', basin_mirror: 'basin & mirror clean', stove_counter: 'stove & counter clean', sink_empty: 'sink empty', tidy: 'tidy, no clutter' };
const FO_STAFF_CHECK_HI = { bed_made: 'बिस्तर ठीक से लगा', fresh_linen: 'साफ़ चादर', floor_clean: 'साफ़ फ़र्श', dust_free: 'धूल नहीं', towels_fresh: 'साफ़ तौलिये', toiletries: 'साबुन/शैम्पू', water_bottles: 'पानी की बोतलें', bin_empty: 'डस्टबिन खाली', toilet_clean: 'साफ़ टॉयलेट', basin_mirror: 'बेसिन और शीशा', stove_counter: 'चूल्हा और स्लैब', sink_empty: 'सिंक खाली', tidy: 'सामान व्यवस्थित' };
const FO_STAFF_OLD_PHOTO_MIN = 720;   // a photo picked from the gallery that is older than 12 hours is flagged
const FO_STAFF_VISION_PROMPT = [
  'You check daily housekeeping photos for a holiday villa in Ujjain, India. Look at this ONE photo.',
  'Reply with ONLY JSON: {"area":"bedroom|hall|bathroom|kitchen|balcony|other","clean":"clean|not_clean|unsure","score":0-100,"confidence":0-100,"checks":{"bed_made":"yes|no|na", ...},"damage":"none|minor|major","damage_en":"","damage_hi":"","left_items":"yes|no","issues_en":["..."],"issues_hi":["..."]}',
  'score: how ready the area is for a guest, 100 = spotless and guest-ready, 80 = small touch-ups, 50 = needs cleaning, 20 = dirty. Check: bed made with fresh linen, floor, dust, toilet and basin, mirror, towels, trash bin, sink and counter, stove.',
  'area: bedroom = beds; hall = living or sitting room; bathroom = toilet, washbasin, shower; kitchen = stove, sink with counter, utensils.',
  'not_clean = anything a guest would complain about: dirt or dust, stains, hair, trash, unmade or creased bed, used towels or linen, dishes or food in the sink or on the counter, wet or dirty floor, clutter, a dirty toilet or basin.',
  'unsure = too dark, blurry, too close, or not a room. If a person, an ID card, a document or a screen is visible, use area "other" and clean "unsure".',
  'checks: answer every item with "yes" (seen and fine), "no" (seen and not fine, or missing where it belongs in this area) or "na" (does not belong in this area or cannot be seen). Items: ' + FO_STAFF_CHECKS.join(', ') + '.',
  'Where items belong: bed_made, fresh_linen and water_bottles in a bedroom; towels_fresh, toiletries (soap, shampoo, hand wash), toilet_clean and basin_mirror in a bathroom; stove_counter and sink_empty in a kitchen; floor_clean, dust_free, bin_empty and tidy everywhere.',
  'damage: "none", "minor" or "major" for anything broken, cracked, leaking, burnt, torn, or a stain on furniture or walls (not ordinary dirt). damage_en and damage_hi: one short phrase each, empty when none.',
  'left_items: "yes" when a guest\'s personal belongings (bag, clothes, charger, jewellery, papers) seem to be left behind, otherwise "no".',
  'issues_en: up to 3 very short phrases naming what to fix (empty when clean). issues_hi: the same in simple Hindi (Devanagari) that a caretaker understands.',
].join('\n');
const FO_STAFF_COMPARE_PROMPT = [
  'You compare two housekeeping photos of the SAME area of a holiday villa. Image 1 is the owner\'s approved standard: how it must look before a guest arrives. Image 2 is today\'s photo.',
  'Reply with ONLY JSON: {"same_place":"yes|no|unsure","match":0-100,"diff_en":["..."],"diff_hi":["..."]}',
  'match: how closely today matches the standard in setup and cleanliness (bed and pillows, towels, amenities and objects in their place). Ignore light, angle and camera differences. same_place: "no" when image 2 seems to be a different room.',
  'diff_en: up to 3 very short things to change so it matches the standard (empty when it matches). diff_hi: the same in simple Hindi (Devanagari).',
].join('\n');
/** One AI call with one or more photos. Gemini or Groq, trying their vision models in turn; null when none answered. */
function foStaffVisionAsk_(prov, prompt, imgs, tried) {
  const p = PropertiesService.getScriptProperties(), key = p.getProperty(prov === 'gemini' ? 'GEMINI_API_KEY' : 'GROQ_API_KEY'); if (!key) return null;
  const parse = t => { const m = String(t || '').match(/\{[\s\S]*\}/); if (!m) return null; try { return JSON.parse(m[0]); } catch (e) { return null; } };
  const call = (url, headers, body, pick) => {
    try {
      const res = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', headers, payload: JSON.stringify(body), muteHttpExceptions: true });
      if (res.getResponseCode() !== 200) return { error: 'HTTP ' + res.getResponseCode() };
      return { j: parse(pick(JSON.parse(res.getContentText()))) };
    } catch (e) { return { error: 'network' }; }
  };
  if (prov === 'gemini') {
    const models = [p.getProperty('GEMINI_VISION_MODEL'), p.getProperty('GEMINI_MODEL_AUTO'), typeof FO_BRAIN !== 'undefined' ? FO_BRAIN.GEMINI_MODEL : '', 'gemini-2.5-flash'].filter((m, i, a) => m && a.indexOf(m) === i);
    for (const model of models.slice(0, 3)) {
      const r = call('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', { 'x-goog-api-key': key },
        { contents: [{ parts: [{ text: prompt }].concat(imgs.map(d => ({ inline_data: { mime_type: 'image/jpeg', data: d } }))) }], generationConfig: { temperature: 0, maxOutputTokens: 800, responseMimeType: 'application/json' } },
        j => j.candidates && j.candidates[0] && j.candidates[0].content && (j.candidates[0].content.parts || []).map(x => x.text || '').join(''));
      tried.push(model + ' ' + (r.j ? 'ok' : r.error || 'unreadable'));
      if (r.j) return { j: r.j, provider: 'Gemini', model };
    }
    return null;
  }
  const models = [p.getProperty('GROQ_VISION_MODEL'), 'meta-llama/llama-4-scout-17b-16e-instruct', 'meta-llama/llama-4-maverick-17b-128e-instruct'].filter((m, i, a) => m && a.indexOf(m) === i);
  for (const model of models.slice(0, 2)) {
    const r = call('https://api.groq.com/openai/v1/chat/completions', { Authorization: 'Bearer ' + key },
      { model, temperature: 0, max_tokens: 800, response_format: { type: 'json_object' }, messages: [{ role: 'user', content: [{ type: 'text', text: prompt }].concat(imgs.map(d => ({ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + d } }))) }] },
      j => j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content);
    tried.push(model + ' ' + (r.j ? 'ok' : r.error || 'unreadable'));
    if (r.j) return { j: r.j, provider: 'Groq', model };
  }
  return null;
}
/**
 * The full AI check of one cleaning photo:
 * 1. which area it shows, clean or not, a 0–100 score, a yes/no list of what is in place (towels, soap, water, bed made…),
 *    damage (broken / leaking / stained) and guest belongings left behind;
 * 2. a second opinion from the other AI when the first is unsure or the score is borderline, then the two are combined carefully;
 * 3. when the owner has set a standard photo for that area, a side-by-side comparison with it (match % and what differs).
 * opt.refFor(area) → base64 of the standard photo, or ''. Null when no key or every AI failed (the manager reviews).
 */
function foStaffVision_(b64, opt) {
  opt = opt || {};
  const ready = foStaffAiReady_(), tried = [], order = ['gemini', 'groq'].filter(x => ready[x]);
  let first = null, used = '';
  for (const prov of order) { const r = foStaffVisionAsk_(prov, FO_STAFF_VISION_PROMPT, [b64], tried); if (r) { first = r; used = prov; break; } }
  if (!first) { if (tried.length) foAudit_('system', 'staff_photo_ai', tried.join(' · ').slice(0, 800), 'failed'); return null; }
  let out = foStaffVisionClean_(first.j, first.provider, first.model);
  const other = used === 'gemini' ? 'groq' : 'gemini';
  if (ready[other] && (out.confidence < 60 || out.clean === 'unsure' || (out.score !== '' && out.score >= 50 && out.score < 80))) {
    const r2 = foStaffVisionAsk_(other, FO_STAFF_VISION_PROMPT, [b64], tried);
    if (r2) out = foStaffVisionMerge_(out, foStaffVisionClean_(r2.j, r2.provider, r2.model));
  }
  if (typeof opt.refFor === 'function' && ['room', 'bathroom', 'kitchen'].indexOf(out.area) >= 0) {
    const ref = opt.refFor(out.area);
    if (ref) {
      const r3 = foStaffVisionAsk_(used, FO_STAFF_COMPARE_PROMPT, [ref, b64], tried) || (ready[other] ? foStaffVisionAsk_(other, FO_STAFF_COMPARE_PROMPT, [ref, b64], tried) : null);
      if (r3) foStaffCompareApply_(out, r3.j);
    }
  }
  return out;
}
function foStaffVisionList_(v, n) { return (Array.isArray(v) ? v : []).map(s => foClean_(s, 80).replace(/[<>;]/g, ' ').trim()).filter(String).slice(0, n || 3); }
function foStaffVisionClean_(j, provider, model) {
  const area = { bedroom: 'room', hall: 'room', room: 'room', living: 'room', bathroom: 'bathroom', washroom: 'bathroom', toilet: 'bathroom', kitchen: 'kitchen' }[String(j.area || '').toLowerCase()] || 'other';
  const clean = ['clean', 'not_clean', 'unsure'].indexOf(String(j.clean)) >= 0 ? String(j.clean) : 'unsure';
  const score = isFinite(Number(j.score)) && j.score !== '' && j.score !== null && j.score !== undefined ? Math.max(0, Math.min(100, Math.round(Number(j.score)))) : (clean === 'clean' ? 90 : clean === 'not_clean' ? 35 : '');
  const c = j.checks && typeof j.checks === 'object' ? j.checks : {}, checks = {};
  FO_STAFF_CHECKS.forEach(k => { const v = String(c[k] || '').toLowerCase(); if (v === 'yes' || v === 'no') checks[k] = v === 'yes' ? 'y' : 'n'; });
  const damage = ['minor', 'major'].indexOf(String(j.damage).toLowerCase()) >= 0 ? String(j.damage).toLowerCase() : '';
  return { area, clean, score, confidence: Math.max(0, Math.min(100, Math.round(Number(j.confidence) || 0))), note_en: foStaffVisionList_(j.issues_en).join('; '), note_hi: foStaffVisionList_(j.issues_hi).join('; '),
    checks, damage, damage_en: damage ? foClean_(j.damage_en, 80).replace(/[<>]/g, '').trim() : '', damage_hi: damage ? foClean_(j.damage_hi, 80).replace(/[<>]/g, '').trim() : '',
    left_items: String(j.left_items).toLowerCase() === 'yes' ? 'yes' : '', match: '', flags: [], second: '', provider, model };
}
/** Two AI opinions on one photo → one careful answer (a confident "not clean" wins; a missing item seen by either counts). */
function foStaffVisionMerge_(a, b) {
  let clean;
  if (a.clean === b.clean) clean = a.clean;
  else if (a.clean === 'unsure' || b.clean === 'unsure') clean = a.clean === 'unsure' ? b.clean : a.clean;
  else clean = (a.clean === 'not_clean' ? a : b).confidence >= 50 ? 'not_clean' : 'unsure';
  const score = a.score !== '' && b.score !== '' ? Math.round((a.score + b.score) / 2) : a.score !== '' ? a.score : b.score;
  const join = (x, y) => { const seen = {}; return String(x || '').split('; ').concat(String(y || '').split('; ')).filter(s => s && !seen[s.toLowerCase()] && (seen[s.toLowerCase()] = 1)).slice(0, 3).join('; '); };
  const checks = Object.assign({}, a.checks); Object.keys(b.checks).forEach(k => { if (checks[k] !== 'n') checks[k] = b.checks[k]; });
  const sev = { '': 0, minor: 1, major: 2 }, dm = sev[b.damage] > sev[a.damage] ? b : a;
  return { area: a.area !== 'other' ? a.area : b.area, clean, score, confidence: a.clean === b.clean ? Math.max(a.confidence, b.confidence) : Math.min(a.confidence, b.confidence),
    note_en: join(a.note_en, b.note_en), note_hi: join(a.note_hi, b.note_hi), checks, damage: dm.damage, damage_en: dm.damage_en, damage_hi: dm.damage_hi,
    left_items: a.left_items || b.left_items, match: '', flags: [], second: 'yes', provider: a.provider + '+' + b.provider, model: a.model + ' + ' + b.model };
}
/** The comparison with the owner's standard photo: below 75% the differences become things to fix and pull the score down. */
function foStaffCompareApply_(out, j) {
  const match = isFinite(Number(j.match)) && j.match !== '' && j.match !== null ? Math.max(0, Math.min(100, Math.round(Number(j.match)))) : '';
  if (String(j.same_place).toLowerCase() === 'no') out.flags.push('other_room');
  if (match === '') return out;
  out.match = match;
  if (match < 75) {
    const add = (x, list) => { const seen = {}; return String(x || '').split('; ').concat(list).filter(s => s && !seen[s.toLowerCase()] && (seen[s.toLowerCase()] = 1)).slice(0, 3).join('; '); };
    out.note_en = add(out.note_en, foStaffVisionList_(j.diff_en)); out.note_hi = add(out.note_hi, foStaffVisionList_(j.diff_hi));
    if (out.score !== '') out.score = Math.round(0.7 * out.score + 0.3 * match);
    if (out.clean === 'clean' && match < 50) out.clean = 'not_clean';
  }
  return out;
}
function foStaffChecksStr_(c) { return Object.keys(c || {}).map(k => k + ':' + c[k]).join(','); }
/** Differing bits of two 64-bit photo fingerprints (16 hex characters). */
function foStaffHamming_(a, b) {
  if (!/^[0-9a-f]{16}$/.test(a) || !/^[0-9a-f]{16}$/.test(b)) return 64;
  let n = 0; for (let i = 0; i < 16; i++) { let v = parseInt(a[i], 16) ^ parseInt(b[i], 16); while (v) { n += v & 1; v >>= 1; } } return n;
}
/** The owner's standard photo for a villa/suite area, as base64 for the AI ('' when none). */
function foStaffRefB64_(rows, place, area) {
  const r = rows.filter(x => x.ref === 'yes' && x.place === place && x.area === area && x.file_id).pop(); if (!r) return '';
  try { return Utilities.base64Encode(DriveApp.getFileById(r.file_id).getBlob().getBytes()); } catch (e) { return ''; }
}
/** Writes an AI result onto a photo row (used for new photos and for re-checks). */
function foStaffApplyAi_(x, ai) {
  x.clean = ai.clean; x.score = ai.score; x.confidence = ai.confidence; x.note_en = ai.note_en; x.note_hi = ai.note_hi; x.provider = ai.provider + ' ' + ai.model;
  x.checks = foStaffChecksStr_(ai.checks); x.damage = ai.damage ? ai.damage + (ai.damage_en ? ': ' + ai.damage_en : '') : ''; x.left_items = ai.left_items; x.match = ai.match; x.second = ai.second;
  const flags = String(x.flags || '').split(',').filter(f => f && f !== 'other_room').concat(ai.flags || []);
  x.flags = flags.filter((f, i) => flags.indexOf(f) === i).join(',');
  if (x.area_source !== 'staff' && ai.area !== 'other') { x.area = ai.area; x.area_source = 'ai'; }
  x._dmg_hi = ai.damage_hi || '';
  return x;
}
/** After an AI check: damage opens a problem for the manager, belongings left behind and a reused or old photo alert the founder. */
function foStaffAfterAi_(x, place, who) {
  const link = x.file_id ? '\nPhoto: https://drive.google.com/file/d/' + x.file_id + '/view' : '';
  if (x.damage) {
    const text = 'AI saw in a cleaning photo (' + x.area + '): ' + x.damage.replace(/^(minor|major):?\s*/, '') + (x._dmg_hi ? ' / ' + x._dmg_hi : '');
    const open = foRows_('StaffIssues').some(i => i.status === 'open' && i.place === place.key && i.date === foToday_() && String(i.created_by).indexOf('ai') === 0);
    if (!open) {
      foAppend_('StaffIssues', { issue_id: foId_('ISS'), date: foToday_(), property_id: place.villa, unit: place.unit, place: place.key, text, urgent: /^major/.test(x.damage) ? 'yes' : '', status: 'open', file_id: x.file_id, created_at: foNow_(), created_by: 'ai photo ' + x.photo_id, severity: /^major/.test(x.damage) ? 'high' : 'medium', category: 'damage', area: x.area });
      foStaffAlert_((/^major/.test(x.damage) ? 'URGENT ' : '') + 'Damage seen at ' + place.name, text + '\nTaken by ' + who + '.' + link + '\nMark it fixed in Founder OS → People & HR → Staff app → Problems.');
    }
  }
  if (x.left_items === 'yes') foStaffAlert_('Guest belongings may be left at ' + place.name, 'The AI check of a ' + x.area + ' photo taken by ' + who + ' shows what may be a guest\'s belongings left behind. Please ask the caretaker to keep them safe and contact the guest.' + link);
  if (/dup|old/.test(x.flags || '')) foStaffAlert_('Cleaning photo at ' + place.name + ' looks ' + (/dup/.test(x.flags) ? 'repeated' : 'old'), who + ' sent a ' + (x.area || '') + ' photo that ' + (/dup/.test(x.flags) ? 'looks the same as one sent earlier' : 'was taken more than 12 hours before it was sent (picked from the gallery)') + '. It does not count towards today\'s cleaning score until you approve it.' + link);
  delete x._dmg_hi;
}
function foStaffPhoto_(b, st) {
  const today = foToday_(), place = foStaffPlaces_(st).find(x => x.key === String(b.place || ''));
  if (!place) return { ok: false, code: 'place', error: 'Choose a villa first.' };
  const img = String(b.image || '').replace(/^data:image\/jpeg;base64,/, '');
  if (!/^\/9j\//.test(img) || img.length > FO_STAFF.PHOTO_MAX_B64) return { ok: false, code: 'image', error: 'The photo could not be read. Please take it again.' };
  if (foCounter_('FO_STF_PH_' + st.login_id + '_' + today, 86400) > FO_STAFF.PHOTOS_PER_DAY) return { ok: false, code: 'limit', error: 'Too many photos today.' };
  const hint = FO_STAFF_AREA_KEYS.indexOf(b.area) >= 0 ? b.area : '';
  const at = foNow_(), id = foId_('PH');
  let fileId = '';
  try {
    const blob = Utilities.newBlob(Utilities.base64Decode(img), 'image/jpeg', today + ' ' + place.name.replace(/[^\w\s.-]/g, '') + ' ' + id + '.jpg');
    fileId = foStaffFolder_().createFile(blob).getId();
  } catch (e) { foAudit_(foStaffActor_(st), 'staff_photo', 'Drive save failed: ' + String(e && e.message || e).slice(0, 200), 'error'); return { ok: false, code: 'drive', error: 'The photo could not be saved. Try again.' }; }
  const all = foRows_('StaffPhotos'), hash = /^[0-9a-f]{16}$/.test(String(b.hash || '')) ? String(b.hash) : '';
  const age = b.age !== undefined && b.age !== '' && isFinite(Number(b.age)) ? Math.max(0, Math.round(Number(b.age))) : '';
  const since = foStaffAddDays_(today, -30), dup = hash ? all.find(x => x.hash && x.place === place.key && x.date >= since && foStaffHamming_(x.hash, hash) <= 3) : null;
  const flags = []; if (dup) flags.push('dup'); if (age !== '' && age > FO_STAFF_OLD_PHOTO_MIN) flags.push('old');
  const ai = foStaffSettings_().ai === 'on' ? foStaffVision_(img, { refFor: area => foStaffRefB64_(all, place.key, area) }) : null;
  const rec = { photo_id: id, date: today, property_id: place.villa, unit: place.unit, place: place.key, area: hint || 'unknown', area_source: hint ? 'staff' : '', clean: 'unchecked', confidence: '', note_en: '', note_hi: '',
    provider: '', file_id: fileId, taken_at: at, taken_by: foStaffActor_(st), review: '', review_note: '', reviewed_by: '', reviewed_at: '',
    width: Math.round(foNum_(b.w)) || '', height: Math.round(foNum_(b.h)) || '', sharp: Math.round(foNum_(b.sharp)) || '', light: Math.round(foNum_(b.light)) || '',
    score: '', ai_tries: foStaffSettings_().ai === 'on' ? 1 : 0, checks: '', damage: '', left_items: '', match: '', ref: '', hash, dup_of: dup ? dup.photo_id : '', age_min: age, flags: flags.join(','), second: '',
    orig_name: foClean_(b.name, 80).replace(/[<>]/g, ''), orig_size: Math.round(foNum_(b.size)) || '', client_time: /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(String(b.client_time || '')) ? String(b.client_time) : '' };
  if (ai) { foStaffApplyAi_(rec, ai); if (rec.area === 'unknown' && ai.area === 'other') { rec.area = 'other'; rec.area_source = 'ai'; } }
  const dmgHi = rec._dmg_hi; delete rec._dmg_hi;
  foAppend_('StaffPhotos', rec);
  const who = st.name || st.login_id;
  if (rec.clean === 'not_clean') foStaffAlert_('Staff photo: ' + place.name + ' ' + rec.area + ' does not look clean', 'AI check of a photo taken by ' + who + ' at ' + Utilities.formatDate(new Date(), FO.TZ, 'h:mm a') + ': ' + (rec.note_en || 'not clean') + (rec.match !== '' ? ' (matches your standard photo ' + rec.match + '%)' : '') + '.\nPhoto: https://drive.google.com/file/d/' + fileId + '/view');
  rec._dmg_hi = dmgHi; foStaffAfterAi_(rec, place, who);
  return { photo: foStaffPhotoLite_(rec) };
}
/** Staff tell which area a photo shows when the AI could not (same day, their own photo). */
function foStaffPhotoArea_(b, st) {
  const area = FO_STAFF_AREA_KEYS.indexOf(b.area) >= 0 ? b.area : ''; if (!area) return { ok: false, code: 'bad_request', error: 'Choose room, bathroom or kitchen.' };
  const x = foRows_('StaffPhotos').find(r => r.photo_id === b.photo_id);
  if (!x || x.date !== foToday_() || x.taken_by.indexOf('staff:' + st.login_id) !== 0) return { ok: false, code: 'not_found', error: 'Photo not found.' };
  x.area = area; x.area_source = 'staff'; foUpdate_('StaffPhotos', x._row, x);
  return { photo: foStaffPhotoLite_(x) };
}

// ---------------------------------------------------------------- bills (restaurant & guest services) ----------------
function foStaffBillSave_(b, st) {
  const x = b.bill || {}, today = foToday_();
  const items = (Array.isArray(x.items) ? x.items : []).slice(0, FO_STAFF.BILL_ITEMS).map(it => ({
    name: foClean_(it.name, 60).replace(/[<>]/g, '').trim(), name_hi: foClean_(it.name_hi, 60).replace(/[<>]/g, '').trim(),
    qty: Math.max(0, Math.min(999, Math.round(foNum_(it.qty)))), rate: Math.max(0, Math.min(200000, Math.round(foNum_(it.rate) * 100) / 100)) })).filter(it => it.name && it.qty > 0);
  if (!items.length) return { ok: false, code: 'no_items', error: 'Add at least one item.' };
  const subtotal = Math.round(items.reduce((s, it) => s + it.qty * it.rate, 0) * 100) / 100;
  const discount = Math.max(0, Math.min(subtotal, Math.round(foNum_(x.discount) * 100) / 100)), total = Math.round((subtotal - discount) * 100) / 100;
  if (!(total > 0)) return { ok: false, code: 'no_items', error: 'The bill total must be above zero.' };
  const payment = ['cash', 'upi', 'villa', 'unpaid'].indexOf(x.payment) >= 0 ? x.payment : '';
  if (!payment) return { ok: false, code: 'payment', error: 'Choose how the guest pays.' };
  let bk = null, pid = '', unit = '', guest = foClean_(x.guest_name, 60).replace(/[<>]/g, '').trim(), phone = String(x.phone || '').replace(/[^\d+]/g, '').slice(0, 15);
  if (x.booking_id) {
    bk = foRows_('Bookings').find(r => r.booking_id === x.booking_id);
    if (!bk || !foStaffAllowed_(st, bk.property_id)) return { ok: false, code: 'not_found', error: 'Booking not found.' };
    pid = bk.property_id; unit = bk.unit || ''; guest = guest || bk.guest_name || '';
    const showPhone = foStaffAddDays_(bk.checkin, -FO_STAFF.PHONE_DAYS_BEFORE) <= today && today <= bk.checkout;
    if (!phone && showPhone) { const g = foRows_('Guests').find(r => r.guest_id === bk.guest_id); phone = String(g && g.phone || '').replace(/[^\d+]/g, '').slice(0, 15); }
  } else {
    const place = foStaffPlaces_(st).find(p => p.key === String(x.place || ''));
    if (!place) return { ok: false, code: 'place', error: 'Choose the villa.' };
    pid = place.villa; unit = place.unit;
  }
  if (payment === 'villa' && !bk) return { ok: false, code: 'villa_needs_booking', error: 'Choose the guest\'s booking to add this to the villa bill.' };
  if (!guest) return { ok: false, code: 'guest', error: 'Write the guest\'s name.' };
  const cats = (Array.isArray(x.categories) ? x.categories : []).filter(c => FO_STAFF_BILL_CATS.indexOf(c) >= 0);
  const clientId = String(x.client_id || '').replace(/[^\w-]/g, '').slice(0, 40);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const rows = foRows_('StaffBills');
    if (clientId) { const same = rows.find(r => r.client_id === clientId); if (same) return { bill: foStaffBillLite_(same), duplicate: true }; }   // a second tap saves nothing new
    const seq = Math.round(foNum_((typeof foSettings_ === 'function' ? foSettings_() : {}).staff_bill_seq)) + 1;
    foSettingSet_('staff_bill_seq', seq);
    const pname = (foRows_('Properties').find(p => p.property_id === pid) || {}).name || pid;
    const rec = { bill_id: foId_('BILL'), bill_no: 'E-' + ('000' + seq).slice(-4), client_id: clientId, date: today, booking_id: bk ? bk.booking_id : '', booking_ref: bk ? (bk.external_id || bk.booking_id) : '',
      property_id: pid, unit, place_name: pname + (unit ? ' · ' + foUnitName_(pid, unit) : ''), guest_name: guest, phone, items_json: JSON.stringify(items), categories: cats.join(','),
      subtotal, discount, total, payment, method_ref: foClean_(x.ref, 40).replace(/[^\w\s\-\/.]/g, '').trim(), status: payment === 'cash' || payment === 'upi' ? 'paid' : 'due',
      paid_at: payment === 'cash' || payment === 'upi' ? foNow_() : '', paid_method: FO_STAFF_PAY[payment] || '', paid_ref: '', paid_by: payment === 'cash' || payment === 'upi' ? foStaffActor_(st) : '',
      created_at: foNow_(), created_by: foStaffActor_(st), staff_name: foClean_(st.name, 60), void: '' };
    foAppend_('StaffBills', rec);
    if (bk) foHistory_(bk.booking_id, foStaffActor_(st), 'staff_bill', { bill: rec.bill_no, total, payment });
    foAudit_(foStaffActor_(st), 'staff_bill', rec.bill_no + ' ₹' + total + ' ' + payment, 'ok');
    return { bill: foStaffBillLite_(rec) };
  } finally { lock.releaseLock(); }
}

// ---------------------------------------------------------------- founder side (Founder OS → Staff & housekeeping) ----------------
function foStaffRoutes_() {
  return {
    'f.staffadmin.get': [foStaffAdminGet_, 'viewer'],
    'f.staffadmin.login.save': [foStaffAdminLoginSave_, 'founder'],
    'f.staffadmin.login.signout': [(b, u) => { const n = foStaffSignOut_(foStaffId_(b.login_id)); foAudit_(u.email, 'staff_signout', foStaffId_(b.login_id) + ' · ' + n, 'ok'); return { ended: n }; }, 'founder'],
    'f.staffadmin.photo.review': [foStaffAdminReview_, 'manager'],
    'f.staffadmin.photo.ref': [foStaffAdminRef_, 'manager'],
    'f.staffadmin.photo.img': [foStaffAdminImg_, 'viewer'],
    'f.staffadmin.inspect.decide': [foStaffAdminInspDecide_, 'manager'],
    'f.staffadmin.settings': [foStaffAdminSettings_, 'founder'],
    'f.staffadmin.bill.void': [foStaffAdminBillVoid_, 'founder'],
    'f.staffadmin.checklist.save': [foStaffAdminChecklistSave_, 'founder'],
    'f.staffadmin.issue.resolve': [foStaffAdminIssueResolve_, 'manager'],
    'f.staffadmin.review.run': [(b, u) => { const r = foStaffRecheck_(8); const rev = foStaffReview_(foToday_()); if (b.email && u.role === 'founder') foStaffReviewMail_(rev, true); foAudit_(u.email, 'staff_review_run', r + (b.email ? ' · emailed' : ''), 'ok'); return { review: rev, rechecked: r }; }, 'manager'],
  };
}
function foStaffAdminGet_(b, user) {
  const today = foToday_(), from = foStaffAddDays_(today, -Math.max(1, Math.min(60, Math.round(foNum_(b.days)) || 14)));
  const settings = foStaffSettings_(), founder = user.role === 'founder';
  const photos = foRows_('StaffPhotos').filter(x => x.date >= from).reverse().slice(0, 600).map(x => Object.assign(foStaffPhotoLite_(x), { file_id: x.file_id, provider: x.provider, reviewed_by: x.reviewed_by }));
  const bills = foRows_('StaffBills').filter(x => x.date >= foStaffAddDays_(today, -90)).reverse().map(x => Object.assign(foStaffBillLite_(x), { paid_method: x.paid_method, paid_by: x.paid_by, created_by: x.created_by }));
  const actions = foRows_('History').filter(h => String(h.actor).indexOf('staff:') === 0 && String(h.ts).slice(0, 10) >= from).slice(-300).reverse().map(h => ({ ts: h.ts, booking_id: h.booking_id, actor: h.actor.replace(/^staff:\d+\s*/, ''), action: h.action, detail: h.detail }));
  const props = foRows_('Properties'), pname = id => (props.find(p => p.property_id === id) || {}).name || id;
  const arrivals = foRows_('Bookings').filter(bk => FO_ACTIVE.indexOf(bk.status) >= 0 && (bk.checkin === today || bk.checkin === foStaffAddDays_(today, 1))).map(bk => ({ place: bk.property_id + (FO_UNITS[bk.property_id] && bk.unit ? '|' + bk.unit : ''), villa: bk.property_id, checkin: bk.checkin, guest: bk.guest_name }));
  const hist = foRows_('StaffReviews').filter(r => r.date >= from).map(r => ({ date: r.date, place: r.place, name: r.name, score: foNum_(r.score), missing: r.missing, issues: r.issues, photos: foNum_(r.photos) }));
  const plc = foStaffPlaces_(null, settings), checks = foRows_('StaffChecks');
  const stays = foRows_('Bookings').filter(bk => FO_ACTIVE.indexOf(bk.status) >= 0 && bk.checkout >= today && bk.checkin <= foStaffAddDays_(today, 7)).sort((a, c) => a.checkin < c.checkin ? -1 : 1)
    .map(bk => ({ booking_id: bk.booking_id, guest: bk.guest_name, villa: bk.property_id, unit: bk.unit || '', checkin: bk.checkin, checkout: bk.checkout, guests: foNum_(bk.adults) + foNum_(bk.children), check: foStaffCheckFor_(bk, foStaffPlaceOf_(bk, plc), settings, checks) }));
  const reviews = foRows_('GuestReviews').slice(-400).reverse().map(r => { delete r._row; return r; });
  return { reviews, relationships: foStaffRelationships_(), issues: foRows_('StaffIssues').slice(-300).reverse().map(r => { delete r._row; return r; }),
    today, settings: { ai: settings.ai, alerts: settings.alerts, report: settings.report, report_hour: settings.report_hour, areas: settings.areas, checklist: settings.checklist }, ai_ready: foStaffAiReady_(), stays,
    review: foStaffReview_(today, settings), review_history: hist, places: foStaffPlaces_(null, settings), photos, bills, actions, arrivals,
    readiness: foStaffReadiness_(today, settings), inspections: foRows_('StaffInspections').filter(x => x.date >= from).reverse().map(foStaffInspLite_), scorecards: foStaffScorecards_(30),
    refs: foRows_('StaffPhotos').filter(x => x.ref === 'yes').map(x => Object.assign(foStaffPhotoLite_(x), { file_id: x.file_id })),
    logins: founder ? foRows_('StaffLogins').map(foStaffLite_) : foRows_('StaffLogins').map(s => ({ name: s.name, status: s.status, last_login: s.last_login, property_ids: s.property_ids })),
    villas: props.filter(p => p.active !== 'no').map(p => ({ id: p.property_id, name: pname(p.property_id) })), breakfast: typeof foBfAdmin_ === 'function' ? foBfAdmin_() : null };
}
/** Founder creates or edits a staff login. The PIN is typed by the founder and kept only as a salted, peppered digest. */
function foStaffAdminLoginSave_(b, user) {
  const x = b.login || {}, id = foStaffId_(x.login_id);
  if (!id) return { ok: false, error: 'Login ID must be the staff member\'s 10-digit mobile number.' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const rows = foRows_('StaffLogins'), ex = rows.find(r => r.login_id === id), pin = String(x.pin || '');
    if (!ex && !pin) return { ok: false, error: 'Set a PIN for the new login.' };
    if (pin && !/^\d{6,12}$/.test(pin)) return { ok: false, error: 'The PIN must be ' + FO_STAFF.PIN_MIN + ' to 12 digits (numbers only, so it is easy to type on the phone).' };
    if (pin && (/^(\d)\1+$/.test(pin) || '01234567890'.indexOf(pin) >= 0 || '09876543210'.indexOf(pin) >= 0 || pin === id.slice(-pin.length))) return { ok: false, error: 'Choose a PIN that is harder to guess (not 111111, 123456 or the mobile number).' };
    const ids = Array.isArray(x.property_ids) ? x.property_ids : String(x.property_ids || 'all').split(',');
    const known = foRows_('Properties').map(p => p.property_id), pids = ids.map(s => String(s).trim()).filter(s => known.indexOf(s) >= 0);
    const rec = Object.assign({}, ex || { login_id: id, created_at: foNow_(), created_by: user.email, last_login: '' }, {
      name: foClean_(x.name, 60).replace(/[<>]/g, '').trim() || (ex && ex.name) || '', phone: String(x.phone || (ex && ex.phone) || id).replace(/[^\d+ ]/g, '').slice(0, 16),
      emp_id: foClean_(x.emp_id, 40), lang: x.lang === 'en' ? 'en' : 'hi', email: x.email !== undefined ? String(x.email || '').trim().toLowerCase().slice(0, 120) : ((ex && ex.email) || ''), property_ids: ids.indexOf('all') >= 0 || !pids.length ? 'all' : pids.join(','),
      status: x.status === 'disabled' ? 'disabled' : 'active', role: x.role !== undefined ? (x.role === 'manager' ? 'manager' : 'caretaker') : ((ex && ex.role) || 'caretaker'), updated_at: foNow_(), updated_by: user.email });
    if (!rec.name) return { ok: false, error: 'Write the staff member\'s name.' };
    if (rec.email && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(rec.email)) return { ok: false, error: 'That email address does not look right.' };
    if (pin) { rec.pin_salt = foRandom_(); rec.pin_hash = foPbkdf2_(pin, rec.pin_salt, FO.PASS_ROUNDS); rec.pin_set_at = foNow_(); }
    if (ex) foUpdate_('StaffLogins', ex._row, rec); else foAppend_('StaffLogins', rec);
    let ended = 0; if (pin && ex || rec.status === 'disabled') ended = foStaffSignOut_(id);   // a new PIN or a disabled login signs the old phone out
    CacheService.getScriptCache().remove('FO_STF_' + id);
    if (ex && (ex.role || 'caretaker') !== rec.role && !pin) ended = foStaffSignOut_(id);   // a changed role starts a fresh session with the new screens
    foAudit_(user.email, ex ? 'staff_login_edit' : 'staff_login_create', id + (pin ? ' · new PIN' : '') + ' · ' + rec.status + ' · ' + rec.role, 'ok');
    return { login: foStaffLite_(rec), ended };
  } finally { lock.releaseLock(); }
}
function foStaffAdminReview_(b, user) {
  const x = foRows_('StaffPhotos').find(r => r.photo_id === b.photo_id); if (!x) return { ok: false, error: 'Photo not found.' };
  const review = ['ok', 'redo', ''].indexOf(b.review) >= 0 ? b.review : 'ok';
  x.review = review; x.review_note = foClean_(b.note, 200).replace(/[<>]/g, ''); x.reviewed_by = user.email; x.reviewed_at = foNow_();
  if (FO_STAFF_AREA_KEYS.indexOf(b.area) >= 0) { x.area = b.area; x.area_source = 'manager'; }
  foUpdate_('StaffPhotos', x._row, x); foAudit_(user.email, 'staff_photo_review', x.photo_id + ' ' + review, 'ok');
  if (review === 'redo') { const who = foRows_('StaffLogins').find(s => String(x.taken_by).indexOf('staff:' + s.login_id) === 0); if (who) foStaffMail_(who, foStaffT_(who, 'redo_subject', { place: foStaffHi_(who, (foStaffPlaces_(null).find(p => p.key === x.place) || {}).name || x.place) }), foStaffT_(who, 'redo_body', { place: foStaffHi_(who, (foStaffPlaces_(null).find(p => p.key === x.place) || {}).name || x.place), area: foStaffT_(who, 'a_' + x.area, {}), note: x.review_note || '' })); }
  return { photo: foStaffPhotoLite_(x) };
}
/** Marks a photo as the standard for its villa/suite area (one per area): every new photo of that area is compared with it. */
function foStaffAdminRef_(b, user) {
  const rows = foRows_('StaffPhotos'), x = rows.find(r => r.photo_id === b.photo_id); if (!x) return { ok: false, error: 'Photo not found.' };
  if (['room', 'bathroom', 'kitchen'].indexOf(x.area) < 0) return { ok: false, error: 'Set the area (room, bathroom or kitchen) first.' };
  const on = b.on !== false && b.on !== 'false';
  if (on) rows.filter(r => r.ref === 'yes' && r.place === x.place && r.area === x.area && r.photo_id !== x.photo_id).forEach(r => { r.ref = ''; foUpdate_('StaffPhotos', r._row, r); });
  x.ref = on ? 'yes' : '';
  if (on && !x.review) { x.review = 'ok'; x.reviewed_by = user.email; x.reviewed_at = foNow_(); }
  foUpdate_('StaffPhotos', x._row, x); foAudit_(user.email, 'staff_photo_ref', x.photo_id + ' ' + (on ? 'standard' : 'not standard'), 'ok');
  return { photo: foStaffPhotoLite_(x) };
}
function foStaffAdminSettings_(b, user) {
  if (b.ai !== undefined) foSettingSet_('staff_ai', b.ai === 'off' ? 'off' : 'on');
  if (b.alerts !== undefined) foSettingSet_('staff_alerts', b.alerts === 'off' ? 'off' : 'on');
  if (b.report !== undefined) foSettingSet_('staff_report', b.report === 'off' ? 'off' : 'on');
  if (b.report_hour !== undefined) foSettingSet_('staff_report_hour', String(Math.max(0, Math.min(23, Math.round(foNum_(b.report_hour))))));
  if (b.areas && typeof b.areas === 'object') {
    const keys = foStaffPlaces_(null, { areas: {} }).map(p => p.key), clean = {};
    Object.keys(b.areas).filter(k => keys.indexOf(k) >= 0).forEach(k => { const a = b.areas[k] || {}; clean[k] = {}; ['room', 'bathroom', 'kitchen'].forEach(t => { clean[k][t] = Math.max(0, Math.min(12, Math.round(foNum_(a[t])))); }); });
    foSettingSet_('staff_areas', JSON.stringify(clean));
  }
  foAudit_(user.email, 'staff_settings', JSON.stringify({ ai: b.ai, alerts: b.alerts, areas: !!b.areas }), 'ok');
  return { settings: foStaffSettings_() };
}
/** The founder's own room-ready checklist (replaces the default list). Ticks already made on a stay stay with their item id. */
function foStaffAdminChecklistSave_(b, user) {
  const list = (Array.isArray(b.items) ? b.items : []).slice(0, 40).map((it, i) => ({
    id: String(it.id || '').replace(/[^\w-]/g, '').slice(0, 30) || ('item' + Date.now().toString(36) + i),
    en: foClean_(it.en, 80).replace(/[<>]/g, '').trim(), hi: foClean_(it.hi, 80).replace(/[<>]/g, '').trim(),
    rule: FO_STAFF_RULES.indexOf(it.rule) >= 0 ? it.rule : 'check', n: Math.max(0, Math.min(50, Math.round(foNum_(it.n)))) })).filter(it => it.en || it.hi);
  list.forEach(it => { if (!it.en) it.en = it.hi; if (!it.hi) it.hi = it.en; if (it.rule === 'check') it.n = 0; else if (!it.n) it.n = 1; });
  const seen = {}; list.forEach(it => { while (seen[it.id]) it.id += 'x'; seen[it.id] = 1; });
  if (!list.length) return { ok: false, error: 'Keep at least one item on the checklist.' };
  foSettingSet_('staff_checklist', JSON.stringify(list));
  foAudit_(user.email, 'staff_checklist', list.length + ' items', 'ok');
  return { checklist: list };
}
function foStaffAdminBillVoid_(b, user) {
  const x = foRows_('StaffBills').find(r => r.bill_id === b.bill_id); if (!x) return { ok: false, error: 'Bill not found.' };
  x.void = 'yes'; x.updated_by = user.email; foUpdate_('StaffBills', x._row, x);
  foAudit_(user.email, 'staff_bill_void', x.bill_no + ' · ' + foClean_(b.reason, 120), 'ok'); return { bill: foStaffBillLite_(x) };
}

// ---------------------------------------------------------------- inspections: staff submit, owner approves or asks for a correction ----------------
function foStaffAtPlace_(bk, p) { return bk.property_id === p.villa && (!p.unit || !bk.unit || bk.unit === p.unit); }
const FO_STAFF_SEVERITY = ['low', 'medium', 'high', 'critical'];
const FO_STAFF_ISSUE_CATS = ['furniture', 'electrical', 'plumbing', 'leak', 'amenities', 'appliance', 'linen', 'pests', 'structure', 'damage', 'other'];
function foStaffInspLite_(x) {
  return { insp_id: x.insp_id, date: x.date, place: x.place, villa: x.property_id, unit: x.unit, revision: foNum_(x.revision) || 1, status: x.status, score: x.score === '' ? '' : foNum_(x.score), photos: foNum_(x.photos),
    checklist: x.checklist, issues: foNum_(x.issues), summary: x.summary, summary_hi: x.summary_hi || x.summary, arrival: x.arrival, submitted_at: x.submitted_at, submitted_by: String(x.submitted_by || '').replace(/^staff:\d+\s*/, ''),
    decided_at: x.decided_at, decided_by: x.decided_by, decision_note: x.decision_note, fix_areas: String(x.fix_areas || '').split(',').filter(String), prev_id: x.prev_id };
}
/** The caretaker says a villa/suite is cleaned: one inspection per place and day, never overwritten; a correction starts a new revision. */
function foStaffInspectSubmit_(b, st) {
  const today = foToday_(), place = foStaffPlaces_(st).find(p => p.key === String(b.place || ''));
  if (!place) return { ok: false, code: 'place', error: 'Choose the villa.' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const mine = foRows_('StaffInspections').filter(x => x.date === today && x.place === place.key), last = mine[mine.length - 1];
    if (last && (last.status === 'submitted' || last.status === 'approved')) return { inspection: foStaffInspLite_(last), already: true };
    const set = foStaffSettings_(), rev = foStaffReview_(today, set), pr = rev.places.find(p => p.key === place.key);
    if (!pr) return { ok: false, code: 'place', error: 'Choose the villa.' };
    if (pr.missing.length) return { ok: false, code: 'missing', missing: pr.missing, error: 'Photos still missing: ' + pr.missing.join(', ') + '.' };
    const tomorrow = foStaffAddDays_(today, 1), checks = foRows_('StaffChecks');
    const arr = foRows_('Bookings').filter(bk => FO_ACTIVE.indexOf(bk.status) >= 0 && (bk.checkin === today || bk.checkin === tomorrow) && foStaffAtPlace_(bk, place));
    const ck = arr.map(bk => foStaffCheckFor_(bk, place, set, checks)), done = ck.reduce((t, k) => t + k.done, 0), total = ck.reduce((t, k) => t + k.total, 0);
    const open = foRows_('StaffIssues').filter(x => x.status !== 'fixed' && x.place === place.key);
    const summary = [pr.score + '/100 from ' + pr.photos + ' photo' + (pr.photos === 1 ? '' : 's')]
      .concat(pr.issues.map(i => 'fix ' + i.area + ': ' + i.note_en)).concat((pr.items_missing || []).length ? ['AI saw missing: ' + pr.items_missing.join(', ')] : [])
      .concat(pr.flagged ? [pr.flagged + ' photo(s) look repeated or old'] : []).concat(open.length ? [open.length + ' open problem' + (open.length > 1 ? 's' : '')] : []).join(' · ');
    const AH = { room: 'कमरा', bathroom: 'बाथरूम', kitchen: 'रसोई', other: 'अन्य' };
    const summary_hi = [pr.score + '/100 · ' + pr.photos + ' फोटो'].concat(pr.issues.map(i => 'ठीक करें ' + (AH[i.area] || i.area) + ': ' + (i.note_hi || i.note_en)))
      .concat((pr.items_missing_keys || []).length ? ['एआई को कमी दिखी: ' + pr.items_missing_keys.map(k => FO_STAFF_CHECK_HI[k] || k).join(', ')] : [])
      .concat(pr.flagged ? [pr.flagged + ' फोटो पुरानी या दोहराई लगती हैं'] : []).concat(open.length ? [open.length + ' खुली समस्या'] : []).join(' · ');
    const rec = { insp_id: foId_('INS'), date: today, place: place.key, property_id: place.villa, unit: place.unit, revision: last ? foNum_(last.revision) + 1 : 1, status: 'submitted', score: pr.score, photos: pr.photos,
      checklist: total ? done + '/' + total : '', issues: open.length, summary, summary_hi, arrival: arr.length ? arr.map(bk => bk.checkin).sort()[0] : '', submitted_at: foNow_(), submitted_by: foStaffActor_(st),
      decided_at: '', decided_by: '', decision_note: '', fix_areas: '', prev_id: last ? last.insp_id : '' };
    foAppend_('StaffInspections', rec);
    foAudit_(foStaffActor_(st), 'staff_inspection', place.key + ' r' + rec.revision + ' ' + pr.score, 'ok');
    foStaffAlert_('Cleaning done at ' + place.name + (rec.revision > 1 ? ' (correction ' + (rec.revision - 1) + ')' : '') + ': ' + pr.score + '/100, waiting for your approval',
      (st.name || st.login_id) + ' finished cleaning ' + place.name + ' at ' + Utilities.formatDate(new Date(), FO.TZ, 'h:mm a') + '.\n' + summary + (rec.checklist ? '\nRoom checklist: ' + rec.checklist : '') +
      (rec.arrival ? '\nNext guest arrives ' + rec.arrival : '') + '\n\nApprove or ask for a correction: https://www.apvillasandresorts.in/founder/#/hr/staffapp\n(The AI check only helps you; the inspection is approved only when you approve it.)');
    if (typeof foStaffMgrNotify_ === 'function') foStaffMgrNotify_(place, st, rec, pr.score);   // the staff manager checks it too
    return { inspection: foStaffInspLite_(rec) };
  } finally { lock.releaseLock(); }
}
/** The owner approves an inspection, or asks for a correction (reason required, areas to redo); the caretaker is emailed. */
function foStaffAdminInspDecide_(b, user) {
  const rows = foRows_('StaffInspections'), x = rows.find(r => r.insp_id === b.insp_id); if (!x) return { ok: false, error: 'Inspection not found.' };
  if (x.status !== 'submitted') return { ok: false, error: 'This inspection is already ' + x.status + '.' };
  const decision = b.decision === 'approve' ? 'approved' : b.decision === 'correction' ? 'correction' : '';
  if (!decision) return { ok: false, error: 'Approve or ask for a correction.' };
  const note = foClean_(b.note, 300).replace(/[<>]/g, '').trim(), areas = (Array.isArray(b.areas) ? b.areas : []).filter(a => ['room', 'bathroom', 'kitchen'].indexOf(a) >= 0);
  if (decision === 'correction' && !note) return { ok: false, error: 'Write what needs to be corrected.' };
  x.status = decision; x.decided_at = foNow_(); x.decided_by = user.email; x.decision_note = note; x.fix_areas = areas.join(',');
  foUpdate_('StaffInspections', x._row, x);
  const photos = foRows_('StaffPhotos').filter(p => p.date === x.date && p.place === x.place);
  if (decision === 'approved') photos.filter(p => !p.review).forEach(p => { p.review = 'ok'; p.reviewed_by = user.email; p.reviewed_at = foNow_(); foUpdate_('StaffPhotos', p._row, p); });
  else areas.forEach(a => { const p = photos.filter(q => q.area === a).sort((u, w) => u.taken_at < w.taken_at ? -1 : 1).pop(); if (p) { p.review = 'redo'; p.review_note = note; p.reviewed_by = user.email; p.reviewed_at = foNow_(); foUpdate_('StaffPhotos', p._row, p); } });
  foAudit_(user.email, 'staff_inspection_' + decision, x.insp_id + ' ' + x.place, 'ok');
  const who = foRows_('StaffLogins').find(s => String(x.submitted_by).indexOf('staff:' + s.login_id) === 0), pl = (foStaffPlaces_(null).find(p => p.key === x.place) || {}).name || x.place;
  if (who) foStaffMail_(who, foStaffT_(who, decision === 'approved' ? 'insp_ok_subject' : 'insp_fix_subject', { place: foStaffHi_(who, pl) }),
    foStaffT_(who, decision === 'approved' ? 'insp_ok_body' : 'insp_fix_body', { place: foStaffHi_(who, pl), note, areas: areas.map(a => foStaffT_(who, 'a_' + a, {})).join(', ') || '-' }));
  return { inspection: foStaffInspLite_(x) };
}
/**
 * Where each villa/suite stands today. Cleaning approval and repairs are kept apart:
 * a critical open problem means "maintenance required" even after the cleaning is approved.
 */
function foStaffReadiness_(date, settings) {
  const set = settings || foStaffSettings_(), places = foStaffPlaces_(null, set), insp = foRows_('StaffInspections').filter(x => x.date === date);
  const issues = foRows_('StaffIssues').filter(x => x.status !== 'fixed'), photos = foRows_('StaffPhotos').filter(x => x.date === date);
  const tomorrow = foStaffAddDays_(date, 1), books = foRows_('Bookings').filter(b => FO_ACTIVE.indexOf(b.status) >= 0 && b.checkout >= date && b.checkin <= tomorrow);
  return places.map(p => {
    const last = insp.filter(x => x.place === p.key).pop(), open = issues.filter(x => x.place === p.key), critical = open.filter(x => x.severity === 'critical').length;
    const mine = books.filter(b => foStaffAtPlace_(b, p)), arriving = mine.filter(b => b.checkin === date || b.checkin === tomorrow).map(b => b.checkin).sort()[0] || '';
    const leaving = mine.some(b => b.checkout === date), staying = mine.some(b => b.checkin < date && b.checkout > date);
    const cleaning = last ? { submitted: 'awaiting', approved: 'approved', correction: 'correction' }[last.status] || 'awaiting' : photos.some(x => x.place === p.key) ? 'in_progress' : 'pending';
    const status = critical ? 'maintenance' : cleaning === 'approved' ? 'guest_ready' : cleaning;
    return { key: p.key, name: p.name, status, cleaning, critical, open: open.length, arriving, leaving, staying, insp_id: last ? last.insp_id : '', revision: last ? foNum_(last.revision) : 0,
      note: last && last.status === 'correction' ? last.decision_note : '', fix_areas: last && last.status === 'correction' ? String(last.fix_areas || '').split(',').filter(String) : [] };
  });
}
/** Caretaker scorecard over the last days: consistency, first-time approval, checklist, repeated problems, on time. Reporting real problems is shown, never counted against them. */
function foStaffScorecards_(days) {
  const from = foStaffAddDays_(foToday_(), -days), insp = foRows_('StaffInspections').filter(x => x.date >= from), photos = foRows_('StaffPhotos').filter(x => x.date >= from), issues = foRows_('StaffIssues').filter(x => x.date >= from);
  return foRows_('StaffLogins').map(s => {
    const me = x => String(x || '').indexOf('staff:' + s.login_id) === 0, mi = insp.filter(x => me(x.submitted_by)), firsts = mi.filter(x => foNum_(x.revision) === 1 && x.status !== 'submitted');
    const ck = mi.filter(x => /^\d+\/\d+$/.test(x.checklist)).map(x => { const k = x.checklist.split('/'); return foNum_(k[0]) / Math.max(1, foNum_(k[1])); });
    const due = mi.filter(x => x.arrival), onTime = due.filter(x => x.arrival > x.date || String(x.submitted_at).slice(11, 16) < '13:00');
    const mp = photos.filter(x => me(x.taken_by)), scored = mp.filter(x => x.score !== '' && x.score != null);
    const areaIssues = {}; mp.filter(x => x.clean === 'not_clean').forEach(x => { const k = x.place + ' ' + x.area; areaIssues[k] = (areaIssues[k] || 0) + 1; });
    return { login_id: s.login_id, name: s.name, days, inspections: mi.length, days_active: Object.keys(mi.reduce((o, x) => (o[x.date] = 1, o), {})).length,
      first_time: firsts.length ? Math.round(100 * firsts.filter(x => x.status === 'approved').length / firsts.length) : '', corrections: mi.filter(x => x.status === 'correction').length,
      checklist: ck.length ? Math.round(100 * ck.reduce((t, v) => t + v, 0) / ck.length) : '', on_time: due.length ? Math.round(100 * onTime.length / due.length) : '',
      avg_score: scored.length ? Math.round(scored.reduce((t, x) => t + foNum_(x.score), 0) / scored.length) : '', photos: mp.length, flagged: mp.filter(x => /dup|old/.test(x.flags || '')).length,
      repeated: Object.keys(areaIssues).filter(k => areaIssues[k] >= 3).map(k => k.split('|').join(' ') + ' ×' + areaIssues[k]), reported: issues.filter(x => me(x.created_by)).length };
  });
}
/** A photo for the owner's side-by-side view (from the private Drive folder, never a public link). */
function foStaffAdminImg_(b) {
  const x = foRows_('StaffPhotos').find(r => r.photo_id === b.photo_id) || foRows_('StaffIssues').find(r => r.issue_id === b.photo_id); if (!x || !x.file_id) return { ok: false, error: 'Photo not found.' };
  try { const bl = DriveApp.getFileById(x.file_id).getBlob(); return { image: 'data:image/jpeg;base64,' + Utilities.base64Encode(bl.getBytes()) }; } catch (e) { return { ok: false, error: 'The photo could not be opened.' }; }
}

// ---------------------------------------------------------------- daily cleanliness review ----------------
/** What one photo is worth towards a required area (0–1): approved 1, AI clean = its score, unsure 0.4, not clean ≤ 0.5, not checked yet 0.5, redo 0. */
function foStaffPhotoValue_(x) {
  if (x.review === 'ok') return 1; if (x.review === 'redo') return 0;
  if (/dup|old|other_room/.test(x.flags || '')) return 0.2;   // repeated, old or another room: counts little until the manager approves it
  const sc = x.score === '' || x.score == null ? null : foNum_(x.score) / 100;
  if (x.clean === 'clean') return sc != null ? Math.max(0.6, sc) : 0.9;
  if (x.clean === 'not_clean') return Math.min(0.5, sc != null ? sc : 0.3);
  if (x.clean === 'unsure') return 0.4;
  return 0.5;   // saved, not checked by AI (manager will look)
}
/** The day's review of every villa / suite: a 0–100 score from the required photos, what is missing, what to fix (latest photo of an area wins). */
function foStaffReview_(date, settings) {
  const set = settings || foStaffSettings_(), photos = foRows_('StaffPhotos').filter(x => x.date === date), tomorrow = foStaffAddDays_(date, 1);
  const arrivals = foRows_('Bookings').filter(b => FO_ACTIVE.indexOf(b.status) >= 0 && (b.checkin === date || b.checkin === tomorrow));
  const AREA_EN = { room: 'room', bathroom: 'bathroom', kitchen: 'kitchen' };
  const checks = foRows_('StaffChecks'), allPl = foStaffPlaces_(null, set);
  const prep = arrivals.map(b => { const pl = foStaffPlaceOf_(b, allPl), c = foStaffCheckFor_(b, pl, set, checks); return { guest: b.guest_name, place: pl ? pl.name : b.property_id, checkin: b.checkin, done: c.done, total: c.total,
    left: c.items.filter(i => !i.done).map(i => { const it = set.checklist.find(x => x.id === i.id) || {}; return (it.en || i.id) + (i.qty ? ' × ' + i.qty : ''); }),
    left_hi: c.items.filter(i => !i.done).map(i => { const it = set.checklist.find(x => x.id === i.id) || {}; return (it.hi || it.en || i.id) + (i.qty ? ' × ' + i.qty : ''); }) }; });
  const weekFrom = foStaffAddDays_(date, -7), week = foRows_('StaffReviews').filter(r => r.date >= weekFrom && r.date < date);
  const places = foStaffPlaces_(null, set).map(p => {
    const mine = photos.filter(x => x.place === p.key).sort((a, b) => a.taken_at < b.taken_at ? -1 : 1);
    let need = 0, got = 0, have = 0; const missing = [], issues = [];
    ['room', 'bathroom', 'kitchen'].forEach(a => {
      const n = p.need[a] || 0; if (!n) return; need += n;
      const vals = mine.filter(x => x.area === a).map(x => ({ x, v: foStaffPhotoValue_(x) })).sort((u, w) => w.v - u.v);
      have += Math.min(n, vals.length); got += vals.slice(0, n).reduce((s, o) => s + o.v, 0);
      if (vals.length < n) missing.push((n - vals.length) + ' ' + AREA_EN[a] + (n - vals.length > 1 ? 's' : ''));
      // an open problem: the newest photo of this area is not clean, unsure or sent back (a later clean photo fixes it)
      const last = mine.filter(x => x.area === a).pop();
      const flagged = last && !last.review && /dup|old|other_room/.test(last.flags || '');
      if (last && (last.review === 'redo' || flagged || (!last.review && (last.clean === 'not_clean' || last.clean === 'unsure'))))
        issues.push({ area: a, photo_id: last.photo_id, file_id: last.file_id, flags: last.flags || '',
          note_en: last.review === 'redo' ? (last.review_note || 'sent back for a new photo') : flagged ? (/dup/.test(last.flags) ? 'same photo as before: take a new one' : /old/.test(last.flags) ? 'old photo from the gallery: take a new one' : 'looks like another room: take the right one') : (last.note_en || (last.clean === 'unsure' ? 'photo unclear' : 'not clean')),
          note_hi: flagged ? (/dup/.test(last.flags) ? 'पहले वाली फोटो दोबारा भेजी गई, नई फोटो लें' : /old/.test(last.flags) ? 'पुरानी फोटो, अभी नई फोटो लें' : 'यह दूसरा कमरा लगता है, सही कमरे की फोटो लें') : (last.note_hi || '') });
    });
    const unchecked = mine.filter(x => x.clean === 'unchecked' && !x.review).length;
    const score = need ? Math.round(100 * got / need) : 100, arrival = arrivals.filter(b => b.property_id === p.villa && (!FO_UNITS[p.villa] || b.unit === p.unit || !b.unit)).map(b => (b.checkin === date ? 'today' : 'tomorrow') + ': ' + (b.guest_name || 'guest'));
    const status = !mine.length ? 'no_photos' : issues.length ? 'issues' : missing.length ? 'missing' : unchecked ? 'to_check' : 'ready';
    const past = week.filter(r => r.place === p.key && foNum_(r.need) > 0), wk = past.length ? Math.round(past.reduce((t, r) => t + foNum_(r.score), 0) / past.length) : '';
    const missingItems = {}; mine.forEach(x => String(x.checks || '').split(',').forEach(c => { const k = c.split(':'); if (k[1] === 'n') missingItems[k[0]] = 1; }));
    return { key: p.key, name: p.name, score, need, have, missing, issues, unchecked, photos: mine.length, arrival, status, week: wk, week_days: past.length,
      items_missing: Object.keys(missingItems).filter(k => !mine.some(x => new RegExp('(^|,)' + k + ':y').test(x.checks || '') && x.taken_at > (mine.filter(y => new RegExp('(^|,)' + k + ':n').test(y.checks || '')).pop() || {}).taken_at)).map(k => FO_STAFF_CHECK_EN[k] || k),
      items_missing_keys: Object.keys(missingItems).filter(k => !mine.some(x => new RegExp('(^|,)' + k + ':y').test(x.checks || '') && x.taken_at > (mine.filter(y => new RegExp('(^|,)' + k + ':n').test(y.checks || '')).pop() || {}).taken_at)),
      flagged: mine.filter(x => !x.review && /dup|old|other_room/.test(x.flags || '')).length, compared: mine.filter(x => x.match !== '' && x.match != null).map(x => foNum_(x.match)) };
  });
  const need = places.reduce((s, p) => s + p.need, 0);
  return { date, prep, score: need ? Math.round(places.reduce((s, p) => s + p.score * p.need, 0) / need) : 100, places,
    ready: places.filter(p => p.status === 'ready').length, attention: places.filter(p => p.status !== 'ready').length, ai: set.ai === 'on' && foStaffAiReady_().any };
}
function foStaffReviewMail_(rev, force) {
  const to = PropertiesService.getScriptProperties().getProperty('FO_FOUNDER_EMAIL'); if (!to) return false;
  if (!force && foStaffSettings_().report === 'off') return false;
  const order = { issues: 0, no_photos: 1, missing: 2, to_check: 3, ready: 4 }, label = { issues: 'needs fixing', no_photos: 'no photos today', missing: 'photos missing', to_check: 'waiting for your check', ready: 'guest-ready' };
  const lines = rev.places.slice().sort((a, b) => (b.arrival.length - a.arrival.length) || (order[a.status] - order[b.status])).map(p =>
    '• ' + p.name + ': ' + p.score + '/100, ' + label[p.status] + (p.arrival.length ? ' · ARRIVAL ' + p.arrival.join(', ') : '') +
    (p.missing.length ? '\n    Missing: ' + p.missing.join(', ') : '') +
    p.issues.map(i => '\n    Fix ' + i.area + ': ' + i.note_en + (i.file_id ? ' (https://drive.google.com/file/d/' + i.file_id + '/view)' : '')).join('') +
    (p.unchecked ? '\n    ' + p.unchecked + ' photo(s) not checked by AI: please look in Founder OS' : '') +
    ((p.items_missing || []).length ? '\n    AI saw missing: ' + p.items_missing.join(', ') : '') +
    (p.flagged ? '\n    ' + p.flagged + ' photo(s) look repeated, old or from another room: approve or send back' : '') +
    ((p.compared || []).length ? '\n    Matches your standard photos: ' + Math.round(p.compared.reduce((t, v) => t + v, 0) / p.compared.length) + '%' : '') +
    (p.week !== '' && p.week !== undefined ? '\n    7-day average ' + p.week + '/100 (' + (p.score > p.week + 4 ? 'better today' : p.score < p.week - 4 ? 'worse today' : 'about the same') + ')' : ''));
  try {
    MailApp.sendEmail({ to, name: 'AP Villas Staff portal', subject: 'Cleaning review ' + Utilities.formatDate(new Date(rev.date + 'T12:00:00Z'), FO.TZ, 'd MMM') + ': ' + rev.score + '/100 · ' + (rev.attention ? rev.attention + ' place' + (rev.attention > 1 ? 's' : '') + ' need attention' : 'all guest-ready'),
      body: 'Today\'s cleaning photos, checked ' + (rev.ai ? 'by AI' : 'without AI (no key or turned off)') + ':\n\n' + lines.join('\n') +
        ((rev.prep || []).length ? '\n\nRoom-ready checklist for arrivals:\n' + rev.prep.map(x => '• ' + x.place + ' · ' + (x.guest || 'guest') + ' (' + x.checkin + '): ' + x.done + '/' + x.total + (x.left.length ? ' · still to do: ' + x.left.join(', ') : ' · all done')).join('\n') : '') + '\n\nReview and approve or send back photos: https://www.apvillasandresorts.in/founder/#/hr/staffapp\n(Change the time or turn this summary off in Founder OS → People & HR → Staff app → Logins & settings.)' });
    return true;
  } catch (e) { return false; }
}
/** Photos saved while the AI could not answer get another try (max 3 tries, last 2 days). Returns how many were checked now. */
function foStaffRecheck_(max) {
  if (foStaffSettings_().ai !== 'on' || !foStaffAiReady_().any) return 0;
  const since = foStaffAddDays_(foToday_(), -1), rows = foRows_('StaffPhotos'); let n = 0;
  rows.filter(x => x.clean === 'unchecked' && !x.review && x.date >= since && x.file_id && foNum_(x.ai_tries) < 3).slice(0, max || 8).forEach(x => {
    let b64 = ''; try { b64 = Utilities.base64Encode(DriveApp.getFileById(x.file_id).getBlob().getBytes()); } catch (e) { return; }
    const ai = foStaffVision_(b64, { refFor: area => foStaffRefB64_(rows, x.place, area) }); x.ai_tries = foNum_(x.ai_tries) + 1;
    if (ai) { foStaffApplyAi_(x, ai); n++; }
    const dmgHi = x._dmg_hi; delete x._dmg_hi;
    foUpdate_('StaffPhotos', x._row, x);
    if (ai) { const pl = foStaffPlaces_(null).find(p => p.key === x.place); if (pl) { x._dmg_hi = dmgHi; foStaffAfterAi_(x, pl, String(x.taken_by || '').replace(/^staff:\d+\s*/, '') || 'staff'); } }
  });
  return n;
}
/** Hourly (from foHourly): re-check unread photos; once a day after the report hour, save the day's review and email it. */
function foStaffHourly_() {
  if (!foRows_('StaffLogins').length) return '';   // staff portal not in use yet
  const set = foStaffSettings_(), today = foToday_(), out = [];
  const r = foStaffRecheck_(8); if (r) out.push(r + ' photo(s) re-checked');
  const hour = Number(Utilities.formatDate(new Date(), FO.TZ, 'H')), last = (typeof foSettings_ === 'function' ? foSettings_() : {}).staff_report_last;
  if (hour >= set.report_hour && last !== today) {
    const rev = foStaffReview_(today, set), now = foNow_();
    rev.places.forEach(p => foAppend_('StaffReviews', { date: today, place: p.key, name: p.name, score: p.score, need: p.need, have: p.have, missing: p.missing.join(', '), issues: p.issues.map(i => i.area + ': ' + i.note_en).join('; '), photos: p.photos, arrival: p.arrival.join(', '), created_at: now }));
    foSettingSet_('staff_report_last', today);
    const mailed = foStaffReviewMail_(rev, false);
    out.push('review ' + today + ' saved (' + rev.score + '/100)' + (mailed ? ', emailed' : ''));
    const n = foStaffReviewToStaff_(rev); if (n) out.push('review sent to ' + n + ' staff');
  }
  const lastBrief = (typeof foSettings_ === 'function' ? foSettings_() : {}).staff_brief_last;
  if (hour >= 8 && hour < 12 && lastBrief !== today) { foSettingSet_('staff_brief_last', today); const n = foStaffBriefs_(); if (n) out.push('morning brief to ' + n + ' staff'); }
  return out.join('; ');
}

// HINDI-NAMES:START (same code in docs/founder-os/FoStaff.gs; tests/founder/backend-staff.test.mjs checks they match)
/**
 * Writes names in Devanagari for the Hindi staff screens and emails: villas, suites, booking sources, guests and staff.
 * Known words come from a list (villa names, booking sites, common Indian first names and surnames); any other Latin word is
 * spelt by sound (Sharma → शर्मा, Mahesh → महेश). Digits, symbols and words already in Devanagari stay as they are.
 * Spelling by sound is a best guess; the original English name is kept in the data and shown in English mode.
 */
var AP_HINDI_WORDS = {
  // villas, suites and the brand
  divinestay: 'डिवाइनस्टे', ap: 'एपी', suite: 'सूट', suites: 'सूट्स', om: 'ओम', shanti: 'शांति', stay: 'स्टे', villa: 'विला', villas: 'विलाज़', aranya: 'अरण्य',
  rudrangan: 'रुद्रांगन', classic: 'क्लासिक', deluxe: 'डीलक्स', supreme: 'सुप्रीम', resorts: 'रिज़ॉर्ट्स', resort: 'रिज़ॉर्ट', and: 'एंड', ujjain: 'उज्जैन', mahakal: 'महाकाल',
  // booking sources
  direct: 'सीधी', whatsapp: 'व्हाट्सऐप', phone: 'फ़ोन', website: 'वेबसाइट', airbnb: 'एयरबीएनबी', 'booking.com': 'बुकिंग.कॉम', booking: 'बुकिंग', makemytrip: 'मेकमायट्रिप',
  goibibo: 'गोआईबीबो', agoda: 'अगोडा', expedia: 'एक्सपीडिया', instagram: 'इंस्टाग्राम', google: 'गूगल', referral: 'रेफ़रल', walk: 'वॉक', 'in': 'इन', repeat: 'रिपीट', guest: 'गेस्ट',
  email: 'ईमेल', call: 'कॉल', agent: 'एजेंट', travel: 'ट्रैवल', ota: 'ओटीए', other: 'अन्य', sample: 'सैंपल', demo: 'डेमो', team: 'टीम', family: 'फ़ैमिली', group: 'ग्रुप',
  // titles
  mr: 'श्री', mrs: 'श्रीमती', ms: 'सुश्री', miss: 'सुश्री', dr: 'डॉ.', shri: 'श्री', smt: 'श्रीमती', ji: 'जी',
  // surnames
  sharma: 'शर्मा', verma: 'वर्मा', varma: 'वर्मा', gupta: 'गुप्ता', singh: 'सिंह', kumar: 'कुमार', kumari: 'कुमारी', patel: 'पटेल', khan: 'ख़ान', iyer: 'अय्यर', rao: 'राव',
  agarwal: 'अग्रवाल', aggarwal: 'अग्रवाल', agrawal: 'अग्रवाल', jain: 'जैन', mishra: 'मिश्रा', tiwari: 'तिवारी', pandey: 'पांडे', yadav: 'यादव', joshi: 'जोशी', mehta: 'मेहता',
  shah: 'शाह', reddy: 'रेड्डी', nair: 'नायर', chauhan: 'चौहान', thakur: 'ठाकुर', chaudhary: 'चौधरी', choudhary: 'चौधरी', dubey: 'दुबे', dwivedi: 'द्विवेदी', trivedi: 'त्रिवेदी',
  chaturvedi: 'चतुर्वेदी', srivastava: 'श्रीवास्तव', shrivastava: 'श्रीवास्तव', saxena: 'सक्सेना', kapoor: 'कपूर', malhotra: 'मल्होत्रा', khanna: 'खन्ना', bansal: 'बंसल', goel: 'गोयल',
  goyal: 'गोयल', mittal: 'मित्तल', garg: 'गर्ग', rathore: 'राठौर', rajput: 'राजपूत', sinha: 'सिन्हा', prasad: 'प्रसाद', das: 'दास', roy: 'रॉय', banerjee: 'बनर्जी', chatterjee: 'चटर्जी',
  mukherjee: 'मुखर्जी', ghosh: 'घोष', bose: 'बोस', sen: 'सेन', naidu: 'नायडू', pillai: 'पिल्लई', menon: 'मेनन', kulkarni: 'कुलकर्णी', deshpande: 'देशपांडे', patil: 'पाटिल',
  jadhav: 'जाधव', pawar: 'पवार', shinde: 'शिंदे', sawant: 'सावंत', desai: 'देसाई', bhatt: 'भट्ट', bhat: 'भट', vyas: 'व्यास', soni: 'सोनी', sahu: 'साहू', nayak: 'नायक',
  tripathi: 'त्रिपाठी', shukla: 'शुक्ला', upadhyay: 'उपाध्याय', dixit: 'दीक्षित', awasthi: 'अवस्थी', bajpai: 'बाजपेयी', rastogi: 'रस्तोगी', arora: 'अरोड़ा', bhatia: 'भाटिया',
  sethi: 'सेठी', chopra: 'चोपड़ा', grover: 'ग्रोवर', ahuja: 'आहूजा', kohli: 'कोहली', gill: 'गिल', sandhu: 'संधू', dhillon: 'ढिल्लों', rana: 'राणा', negi: 'नेगी', rawat: 'रावत',
  bisht: 'बिष्ट', parmar: 'परमार', solanki: 'सोलंकी', jadeja: 'जडेजा', modi: 'मोदी', gandhi: 'गांधी', kaur: 'कौर', ali: 'अली', ahmed: 'अहमद', ahmad: 'अहमद', hussain: 'हुसैन',
  qureshi: 'क़ुरैशी', sheikh: 'शेख़', ansari: 'अंसारी', siddiqui: 'सिद्दीक़ी', fernandes: 'फ़र्नांडिस', dsouza: 'डिसूज़ा', thomas: 'थॉमस', george: 'जॉर्ज', joseph: 'जोसेफ़',
  mathew: 'मैथ्यू', john: 'जॉन', paul: 'पॉल', kaushik: 'कौशिक', bhardwaj: 'भारद्वाज', vashisht: 'वशिष्ठ', purohit: 'पुरोहित', vaishnav: 'वैष्णव', sharan: 'शरण', lal: 'लाल',
  nath: 'नाथ', chand: 'चंद', dev: 'देव', bhai: 'भाई', ben: 'बेन', devi: 'देवी', raj: 'राज',
  // first names
  mahesh: 'महेश', ramesh: 'रमेश', suresh: 'सुरेश', rajesh: 'राजेश', dinesh: 'दिनेश', ganesh: 'गणेश', naresh: 'नरेश', mukesh: 'मुकेश', rakesh: 'राकेश', umesh: 'उमेश',
  hitesh: 'हितेश', paresh: 'परेश', jignesh: 'जिग्नेश', amit: 'अमित', sumit: 'सुमित', rahul: 'राहुल', rohit: 'रोहित', mohit: 'मोहित', ankit: 'अंकित', ankur: 'अंकुर',
  vivek: 'विवेक', vikas: 'विकास', vijay: 'विजय', ajay: 'अजय', sanjay: 'संजय', manoj: 'मनोज', anil: 'अनिल', sunil: 'सुनील', ravi: 'रवि', hari: 'हरि', mani: 'मणि', ram: 'राम', shyam: 'श्याम',
  krishna: 'कृष्णा', gopal: 'गोपाल', arun: 'अरुण', varun: 'वरुण', karan: 'करण', arjun: 'अर्जुन', aditya: 'आदित्य', abhishek: 'अभिषेक', akash: 'आकाश', aman: 'अमन',
  anand: 'आनंद', ashok: 'अशोक', deepak: 'दीपक', gaurav: 'गौरव', harsh: 'हर्ष', manish: 'मनीष', nitin: 'नितिन', pankaj: 'पंकज', pradeep: 'प्रदीप', prakash: 'प्रकाश',
  rajat: 'रजत', sachin: 'सचिन', saurabh: 'सौरभ', shubham: 'शुभम', siddharth: 'सिद्धार्थ', vishal: 'विशाल', yash: 'यश', apoorv: 'अपूर्व', apurv: 'अपूर्व', ayush: 'आयुष',
  aryan: 'आर्यन', kunal: 'कुणाल', nikhil: 'निखिल', prateek: 'प्रतीक', pratik: 'प्रतीक', rishabh: 'ऋषभ', tarun: 'तरुण', utkarsh: 'उत्कर्ष', vinod: 'विनोद', vipin: 'विपिन',
  yogesh: 'योगेश', lokesh: 'लोकेश', kamlesh: 'कमलेश', brijesh: 'बृजेश', jitendra: 'जितेंद्र', narendra: 'नरेंद्र', surendra: 'सुरेंद्र', mahendra: 'महेंद्र', rajendra: 'राजेंद्र',
  devendra: 'देवेंद्र', shailendra: 'शैलेंद्र', dharmendra: 'धर्मेंद्र', ashish: 'आशीष', sandeep: 'संदीप', kuldeep: 'कुलदीप', mandeep: 'मनदीप', gurpreet: 'गुरप्रीत',
  harpreet: 'हरप्रीत', priya: 'प्रिया', pooja: 'पूजा', puja: 'पूजा', neha: 'नेहा', anjali: 'अंजलि', sneha: 'स्नेहा', kavita: 'कविता', sunita: 'सुनीता', anita: 'अनीता',
  geeta: 'गीता', gita: 'गीता', sita: 'सीता', seeta: 'सीता', radha: 'राधा', lakshmi: 'लक्ष्मी', laxmi: 'लक्ष्मी', meena: 'मीना', rekha: 'रेखा', shweta: 'श्वेता', swati: 'स्वाति',
  divya: 'दिव्या', nisha: 'निशा', ritu: 'रितु', shalini: 'शालिनी', sonia: 'सोनिया', ananya: 'अनन्या', aarti: 'आरती', arti: 'आरती', jyoti: 'ज्योति', kiran: 'किरण',
  preeti: 'प्रीति', priti: 'प्रीति', rashmi: 'रश्मि', poonam: 'पूनम', suman: 'सुमन', usha: 'उषा', asha: 'आशा', manisha: 'मनीषा', monika: 'मोनिका', komal: 'कोमल',
  kajal: 'काजल', payal: 'पायल', riya: 'रिया', tanvi: 'तन्वी', shruti: 'श्रुति', isha: 'ईशा', khushi: 'ख़ुशी', sakshi: 'साक्षी', simran: 'सिमरन', aditi: 'अदिति',
  ankita: 'अंकिता', bhavna: 'भावना', deepa: 'दीपा', deepika: 'दीपिका', hema: 'हेमा', jaya: 'जया', mamta: 'ममता', nidhi: 'निधि', pallavi: 'पल्लवी', rachna: 'रचना',
  sapna: 'सपना', savita: 'सविता', shilpa: 'शिल्पा', smita: 'स्मिता', vandana: 'वंदना', varsha: 'वर्षा', mohammad: 'मोहम्मद', mohammed: 'मोहम्मद', imran: 'इमरान',
  apurva: 'अपूर्वा', apoorva: 'अपूर्वा', smriti: 'स्मृति', kriti: 'कृति', srishti: 'सृष्टि', rishi: 'ऋषि', tanaji: 'तानाजी', bhau: 'भाऊ', rajabhau: 'राजाभाऊ', atul: 'अतुल',
  salman: 'सलमान', irfan: 'इरफ़ान', farhan: 'फ़रहान', ayesha: 'आयशा', fatima: 'फ़ातिमा', zoya: 'ज़ोया',
};
var AP_HINDI_LETTERS = { a: 'ए', b: 'बी', c: 'सी', d: 'डी', e: 'ई', f: 'एफ़', g: 'जी', h: 'एच', i: 'आई', j: 'जे', k: 'के', l: 'एल', m: 'एम', n: 'एन', o: 'ओ', p: 'पी', q: 'क्यू', r: 'आर', s: 'एस', t: 'टी', u: 'यू', v: 'वी', w: 'डब्ल्यू', x: 'एक्स', y: 'वाई', z: 'ज़ेड' };
var AP_HINDI_CONS = [['chh', 'छ'], ['ksh', 'क्ष'], ['kh', 'ख'], ['gh', 'घ'], ['ch', 'च'], ['jh', 'झ'], ['th', 'थ'], ['dh', 'ध'], ['ph', 'फ'], ['bh', 'भ'], ['sh', 'श'], ['ck', 'क'],
  ['k', 'क'], ['g', 'ग'], ['c', 'क'], ['j', 'ज'], ['t', 'त'], ['d', 'द'], ['n', 'न'], ['p', 'प'], ['b', 'ब'], ['m', 'म'], ['y', 'य'], ['r', 'र'], ['l', 'ल'], ['v', 'व'], ['w', 'व'],
  ['s', 'स'], ['h', 'ह'], ['f', 'फ़'], ['z', 'ज़'], ['q', 'क'], ['x', 'क्स']];
var AP_HINDI_VOW = [['aa', 'आ', 'ा'], ['ai', 'ऐ', 'ै'], ['au', 'औ', 'ौ'], ['ee', 'ई', 'ी'], ['ii', 'ई', 'ी'], ['oo', 'ऊ', 'ू'], ['ou', 'औ', 'ौ'], ['ei', 'ए', 'े'], ['ey', 'ए', 'े'],
  ['a', 'अ', ''], ['e', 'ए', 'े'], ['i', 'इ', 'ि'], ['o', 'ओ', 'ो'], ['u', 'उ', 'ु']];
/** One Latin word spelt by sound. */
function apHindiSound(w) {
  if (/(or|ur|in)e$/.test(w) && w.length > 4) w = w.slice(0, -1);   // a silent final e (Kishore → किशोर); Shinde, Badadhe keep it
  if (/[^aeiouy]y$/.test(w)) w = w.slice(0, -1) + 'ee';   // Sunny → सन्नी
  var noA = /ndra$|ntra$/.test(w);   // Jitendra → जितेंद्र, not जितेंद्रा
  var out = '', i = 0, pend = false, prevN = false;   // pend: the last letter was a consonant with no vowel yet
  while (i < w.length) {
    var v = null, c = null, k;
    for (k = 0; k < AP_HINDI_VOW.length; k++) if (w.substr(i, AP_HINDI_VOW[k][0].length) === AP_HINDI_VOW[k][0]) { v = AP_HINDI_VOW[k]; break; }
    if (v) {
      var end = i + v[0].length >= w.length;
      if (pend) out += end && v[0] === 'a' ? (noA ? '' : 'ा') : end && v[0] === 'i' ? 'ी' : v[2];
      else out += v[1];
      i += v[0].length; pend = false; prevN = false; continue;
    }
    for (k = 0; k < AP_HINDI_CONS.length; k++) if (w.substr(i, AP_HINDI_CONS[k][0].length) === AP_HINDI_CONS[k][0]) { c = AP_HINDI_CONS[k]; break; }
    if (!c) { out += w.charAt(i); i++; pend = false; prevN = false; continue; }
    if (pend) {
      if (prevN && 'yrhvwnm'.indexOf(c[0].charAt(0)) < 0) out = out.slice(0, -1) + 'ं';   // n/m before a consonant: anusvara (Shankar → शंकर)
      else out += '्';
    }
    out += c[1]; prevN = c[0] === 'n' || (c[0] === 'm' && 'pb'.indexOf(w.charAt(i + 1)) >= 0); pend = true; i += c[0].length;
  }
  return out;
}
/** A name or label in Devanagari (Hindi screens); anything that is not a Latin word stays as it is. */
function apHindiName(s) {
  if (s === null || s === undefined) return '';
  return String(s).replace(/[A-Za-z]+(?:\.[A-Za-z]+)*/g, function (word) {
    var low = word.toLowerCase();
    if (AP_HINDI_WORDS.hasOwnProperty(low)) return AP_HINDI_WORDS[low];
    if (/^[A-Z]{2,4}$/.test(word)) return word.split('').map(function (x) { return AP_HINDI_LETTERS[x.toLowerCase()]; }).join('');
    if (word.length === 1) return AP_HINDI_LETTERS[low] || word;
    return low.split('.').map(apHindiSound).join('.');
  });
}
// HINDI-NAMES:END
/** A name for one staff member's email: Devanagari when their app language is Hindi. */
function foStaffHi_(st, s) { return st && st.lang === 'en' ? String(s == null ? '' : s) : apHindiName(s); }

// ---------------------------------------------------------------- emails to staff (Hindi or English, their setting) ----------------
const FO_STAFF_MAIL = {
  hi: {
    brief_subject: 'आज का काम · {date}', a_room: 'कमरा', a_bathroom: 'बाथरूम', a_kitchen: 'रसोई', a_other: 'अन्य',
    brief_intro: 'नमस्ते {name} जी, आज ({date}) का काम:', arrive: 'आज आने वाले मेहमान', leave: 'आज जाने वाले मेहमान', tomorrow: 'कल आने वाले मेहमान', stay: 'रुके हुए मेहमान', none: 'कोई नहीं',
    collect: '₹{amt} लेना है', paid: 'भुगतान हो गया', ask: 'राशि मैनेजर से पूछें', checklist: 'तैयारी {done}/{total}', photos: 'आज सफ़ाई की फोटो लें: {list}', issues: 'खुली समस्याएं: {list}',
    open_app: 'स्टाफ ऐप खोलें: https://www.apvillasandresorts.in/staff/',
    review_subject: 'मेहमान का रिव्यू दें: {guest}', review_body: 'नमस्ते,\n{guest} ({villa}) चले गए हैं। कृपया 1 मिनट में उनका रिव्यू भरें (कैसे रहे, कमरा कैसा छोड़ा, नियम, नुकसान, चाबी):\n{link}\n\nधन्यवाद, AP Villas & Resorts',
    redo_subject: 'दोबारा फोटो लें: {place}', redo_body: 'नमस्ते,\nमैनेजर ने {place} के {area} की फोटो दोबारा लेने को कहा है।\n{note}\n\nसाफ़ करके स्टाफ ऐप से फोटो लें: https://www.apvillasandresorts.in/staff/#photos',
    eve_subject: 'आज की सफ़ाई जांच: {score}/100', eve_intro: 'आज की सफ़ाई फोटो की जांच:', fix: 'ठीक करें', missing: 'फोटो बाकी',
    insp_ok_subject: 'सफ़ाई मंज़ूर: {place}', insp_ok_body: 'नमस्ते,\nमैनेजर ने {place} की सफ़ाई मंज़ूर कर दी है। धन्यवाद!',
    insp_fix_subject: 'सफ़ाई में सुधार करें: {place}', insp_fix_body: 'नमस्ते,\nमैनेजर ने {place} में सुधार करने को कहा है:\n{note}\nदोबारा फोटो लें: {areas}\n\nठीक करके स्टाफ ऐप से फोटो लें और फिर से भेजें: https://www.apvillasandresorts.in/staff/#photos',
  },
  en: {
    brief_subject: 'Today\'s work · {date}', a_room: 'room', a_bathroom: 'bathroom', a_kitchen: 'kitchen', a_other: 'other',
    brief_intro: 'Hello {name}, your work for today ({date}):', arrive: 'Arriving today', leave: 'Leaving today', tomorrow: 'Arriving tomorrow', stay: 'Staying', none: 'none',
    collect: '₹{amt} to collect', paid: 'paid', ask: 'ask the manager for the amount', checklist: 'room ready {done}/{total}', photos: 'Take cleaning photos today: {list}', issues: 'Open problems: {list}',
    open_app: 'Open the staff app: https://www.apvillasandresorts.in/staff/',
    review_subject: 'Review the guest: {guest}', review_body: 'Hello,\n{guest} ({villa}) has left. Please fill in their review in 1 minute (how they were, how they left the room, rules, damage, keys):\n{link}\n\nThank you, AP Villas & Resorts',
    redo_subject: 'Take the photo again: {place}', redo_body: 'Hello,\nThe manager asked for a new photo of the {area} in {place}.\n{note}\n\nClean it, then take the photo in the staff app: https://www.apvillasandresorts.in/staff/#photos',
    eve_subject: 'Today\'s cleaning check: {score}/100', eve_intro: 'Today\'s cleaning photos, checked:', fix: 'Fix', missing: 'Photos missing',
    insp_ok_subject: 'Cleaning approved: {place}', insp_ok_body: 'Hello,\nThe manager approved the cleaning of {place}. Thank you!',
    insp_fix_subject: 'Correction needed: {place}', insp_fix_body: 'Hello,\nThe manager asked for a correction in {place}:\n{note}\nNew photos needed: {areas}\n\nFix it, take the photos in the staff app and send it again: https://www.apvillasandresorts.in/staff/#photos',
  },
};
function foStaffT_(s, k, o) { const d = FO_STAFF_MAIL[s && s.lang === 'en' ? 'en' : 'hi']; return String(d[k] != null ? d[k] : FO_STAFF_MAIL.en[k] || k).replace(/\{(\w+)\}/g, (m, x) => o && o[x] != null ? o[x] : m); }
/** Email to one staff member (their own address from Founder OS). Nothing is sent without an address. */
function foStaffMail_(s, subject, body) {
  if (!s || !s.email || s.status !== 'active' || !foStaffEmpOk_(s)) return false;
  try { MailApp.sendEmail({ to: s.email, name: 'AP Villas & Resorts', subject, body: body + '\n\n— AP Villas Staff' }); return true; } catch (e) { return false; }
}
/** 08:00–12:00 IST, once a day: each staff member's work for today, in their language. */
function foStaffBriefs_() {
  const today = foToday_(), tomorrow = foStaffAddDays_(today, 1), set = foStaffSettings_(), pays = foRows_('Payments'), checks = foRows_('StaffChecks'), places = foStaffPlaces_(null, set);
  const books = foRows_('Bookings').filter(b => FO_ACTIVE.indexOf(b.status) >= 0 && b.checkout >= today && b.checkin <= tomorrow);
  const rev = foStaffReview_(foStaffAddDays_(today, -1) === today ? today : today, set), issues = foRows_('StaffIssues').filter(x => x.status !== 'fixed');
  let n = 0;
  foRows_('StaffLogins').filter(s => s.status === 'active' && s.email).forEach(s => {
    const mine = books.filter(b => foStaffAllowed_(s, b.property_id));
    const line = b => { const c = foStaffCollect_(b, pays), pl = foStaffPlaceOf_(b, places), k = foStaffCheckFor_(b, pl, set, checks);
      return '• ' + (foStaffHi_(s, b.guest_name) || '—') + ' · ' + foStaffHi_(s, pl ? pl.name : b.property_id) + ' · ' + (Number(b.adults || 0) + Number(b.children || 0)) + ' · ' +
        (c.state === 'due' ? foStaffT_(s, 'collect', { amt: c.amount.toLocaleString('en-IN') }) : c.state === 'ask' ? foStaffT_(s, 'ask', {}) : foStaffT_(s, 'paid', {})) + ' · ' + foStaffT_(s, 'checklist', { done: k.done, total: k.total }); };
    const sec = (k, list) => foStaffT_(s, k, {}) + ':\n' + (list.length ? list.map(line).join('\n') : '• ' + foStaffT_(s, 'none', {}));
    const myPlaces = rev.places.filter(p => foStaffAllowed_(s, p.key.split('|')[0]) && p.status !== 'ready').map(p => foStaffHi_(s, p.name));
    const myIssues = issues.filter(x => foStaffAllowed_(s, x.property_id)).map(x => x.text);
    const body = foStaffT_(s, 'brief_intro', { name: foStaffHi_(s, s.name), date: today }) + '\n\n' + sec('arrive', mine.filter(b => b.checkin === today)) + '\n\n' + sec('leave', mine.filter(b => b.checkout === today)) + '\n\n' +
      sec('stay', mine.filter(b => b.checkin < today && b.checkout > today)) + '\n\n' + sec('tomorrow', mine.filter(b => b.checkin === tomorrow)) +
      (myPlaces.length ? '\n\n' + foStaffT_(s, 'photos', { list: myPlaces.join(', ') }) : '') + (myIssues.length ? '\n\n' + foStaffT_(s, 'issues', { list: myIssues.join('; ') }) : '') + '\n\n' + foStaffT_(s, 'open_app', {});
    if (foStaffMail_(s, foStaffT_(s, 'brief_subject', { date: today }), body)) n++;
  });
  return n;
}
/** Evening: each staff member gets the cleaning review of their own villas (the founder gets the full one). */
/** "2 rooms, 1 bathroom" in the staff member's language. */
function foStaffMissing_(s, list) { return list.map(x => s && s.lang === 'en' ? x : x.replace(/^(\d+) (room|bathroom|kitchen)s?$/, (m, n, a) => n + ' ' + foStaffT_(s, 'a_' + a, {}))).join(', '); }
function foStaffReviewToStaff_(rev) {
  let n = 0;
  foRows_('StaffLogins').filter(s => s.status === 'active' && s.email).forEach(s => {
    const mine = rev.places.filter(p => foStaffAllowed_(s, p.key.split('|')[0])); if (!mine.length) return;
    const all = mine.reduce((a, p) => a + p.need, 0), score = all ? Math.round(mine.reduce((a, p) => a + p.score * p.need, 0) / all) : 100;
    const body = foStaffT_(s, 'eve_intro', {}) + '\n\n' + mine.map(p => '• ' + foStaffHi_(s, p.name) + ': ' + p.score + '/100' + (p.missing.length ? '\n   ' + foStaffT_(s, 'missing', {}) + ': ' + foStaffMissing_(s, p.missing) : '') +
      p.issues.map(i => '\n   ' + foStaffT_(s, 'fix', {}) + ' ' + foStaffT_(s, 'a_' + i.area, {}) + ': ' + (s.lang === 'en' ? i.note_en : (i.note_hi || i.note_en))).join('')).join('\n') + '\n\n' + foStaffT_(s, 'open_app', {});
    if (foStaffMail_(s, foStaffT_(s, 'eve_subject', { score }), body)) n++;
  });
  return n;
}

// ---------------------------------------------------------------- guest review at checkout → relationship & retention (Founder OS) ----------------
const FO_STAFF_RULE_KEYS = ['smoking', 'alcohol', 'noise', 'extra_guests', 'late_checkout', 'other'];
function foStaffGuestReview_(b, st) {
  const bk = foRows_('Bookings').find(x => x.booking_id === b.booking_id);
  if (!bk || !foStaffAllowed_(st, bk.property_id)) return { ok: false, code: 'not_found', error: 'Booking not found.' };
  if (foToday_() < bk.checkin) return { ok: false, code: 'too_early', error: 'The guest has not arrived yet.' };
  const x = b.review || {}, one = (v, list) => list.indexOf(v) >= 0 ? v : '';
  const rating = Math.max(0, Math.min(5, Math.round(foNum_(x.rating))));
  if (!rating) return { ok: false, code: 'rating', error: 'Choose 1 to 5 stars.' };
  const rec = { booking_id: bk.booking_id, guest_id: bk.guest_id || '', guest_name: bk.guest_name || '', property_id: bk.property_id, checkin: bk.checkin, checkout: bk.checkout, rating,
    behaviour: one(x.behaviour, ['good', 'ok', 'bad']), room_left: one(x.room_left, ['clean', 'normal', 'messy']),
    rules: (Array.isArray(x.rules) ? x.rules : []).filter(r => FO_STAFF_RULE_KEYS.indexOf(r) >= 0).join(','),
    damage: one(x.damage, ['none', 'minor', 'major']), damage_note: foClean_(x.damage_note, 300).replace(/[<>]/g, ''), keys: one(x.keys, ['yes', 'no']),
    items_left: foClean_(x.items_left, 200).replace(/[<>]/g, ''), would_host: one(x.would_host, ['yes', 'maybe', 'no']), return_hint: one(x.return_hint, ['yes', 'maybe', 'no']),
    note: foClean_(x.note, 600).replace(/[<>]/g, ''), by: foStaffActor_(st), updated_at: foNow_(), checkout_at: '', late_checkout: '' };
  let co = b._checkout;
  if (!co) { const h = foRows_('History').filter(r => r.booking_id === bk.booking_id && /^staff_left(_undo)?$/.test(r.action)).pop(); if (h && h.action === 'staff_left') { try { const d = JSON.parse(h.detail || '{}'); co = { at: d.at || h.ts, late: !!d.late }; } catch (e) { co = { at: h.ts, late: false }; } } }
  if (co) { rec.checkout_at = co.at; rec.late_checkout = co.late ? 'yes' : ''; if (co.late && rec.rules.split(',').indexOf('late_checkout') < 0) rec.rules = rec.rules ? rec.rules + ',late_checkout' : 'late_checkout'; }
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const ex = foRows_('GuestReviews').find(r => r.booking_id === bk.booking_id);
    if (ex) { rec.review_id = ex.review_id; rec.created_at = ex.created_at; foUpdate_('GuestReviews', ex._row, rec); }
    else { rec.review_id = foId_('GR'); rec.created_at = foNow_(); foAppend_('GuestReviews', rec); }
  } finally { lock.releaseLock(); }
  foHistory_(bk.booking_id, foStaffActor_(st), 'staff_guest_review', { rating, would_host: rec.would_host, damage: rec.damage, rules: rec.rules });
  const flags = [rec.would_host === 'no' ? 'would NOT host again' : '', rec.damage === 'major' || rec.damage === 'minor' ? rec.damage + ' damage' + (rec.damage_note ? ': ' + rec.damage_note : '') : '', rec.rules ? 'rules broken: ' + rec.rules : '', rec.keys === 'no' ? 'keys not returned' : '', rec.items_left ? 'left behind: ' + rec.items_left : ''].filter(String);
  foStaffAlert_('Guest review: ' + (bk.guest_name || bk.booking_id) + ' ' + '★'.repeat(rating) + (flags.length ? ' · needs your attention' : ''),
    (st.name || st.login_id) + ' reviewed ' + (bk.guest_name || 'the guest') + ' (' + bk.property_id + ', ' + bk.checkin + ' to ' + bk.checkout + '): ' + rating + '/5, behaviour ' + (rec.behaviour || '—') + ', room left ' + (rec.room_left || '—') + ', would host again: ' + (rec.would_host || '—') + '.' +
    (flags.length ? '\nAttention: ' + flags.join('; ') + '.' : '') + (rec.note ? '\nNote: ' + rec.note : ''));
  return { review: rec };
}
/** Every guest with a stay or a staff review: a 0–100 relationship score and an ESTIMATED chance they book again (rule-based, explained). */
function foStaffRelationships_() {
  const books = foRows_('Bookings').filter(b => ['confirmed', 'completed', 'tentative'].indexOf(b.status) >= 0), revs = foRows_('GuestReviews'), today = foToday_(), guests = foRows_('Guests');
  const by = {};
  books.forEach(b => { const k = b.guest_id || ('name:' + String(b.guest_name || '').toLowerCase().trim()); if (!k || k === 'name:') return; (by[k] = by[k] || { stays: [], reviews: [] }).stays.push(b); });
  revs.forEach(r => { const k = r.guest_id || ('name:' + String(r.guest_name || '').toLowerCase().trim()); (by[k] = by[k] || { stays: [], reviews: [] }).reviews.push(r); });
  return Object.keys(by).map(k => {
    const g = by[k], past = g.stays.filter(b => b.checkin < today), last = past.map(b => b.checkout).sort().pop() || '', direct = g.stays.filter(b => /direct|walk-in/i.test(b.channel || '')).length;
    const ratings = g.reviews.map(r => foNum_(r.rating)).filter(Boolean), avg = ratings.length ? ratings.reduce((a, x) => a + x, 0) / ratings.length : null, why = [];
    let score = 50;
    if (avg != null) { score += (avg - 3) * 12; why.push('staff rating ' + avg.toFixed(1) + '/5'); }
    if (g.reviews.some(r => r.would_host === 'no')) { score -= 35; why.push('staff would not host again'); } else if (g.reviews.some(r => r.would_host === 'yes')) { score += 10; why.push('staff would host again'); }
    if (g.reviews.some(r => r.rules)) { score -= 15; why.push('house rules broken'); }
    if (g.reviews.some(r => r.damage === 'major')) { score -= 20; why.push('major damage'); } else if (g.reviews.some(r => r.damage === 'minor')) { score -= 5; why.push('minor damage'); }
    if (g.reviews.some(r => r.return_hint === 'yes')) { score += 8; why.push('said they will come back'); }
    if (past.length > 1) { score += Math.min(24, (past.length - 1) * 8); why.push(past.length + ' stays'); }
    if (last && last >= foStaffAddDays_(today, -180)) { score += 6; why.push('stayed in the last 6 months'); }
    if (direct) { score += 5; why.push('booked direct'); }
    score = Math.max(0, Math.min(100, Math.round(score)));
    const banned = g.reviews.some(r => r.would_host === 'no');
    const label = banned ? 'Do not rebook' : score >= 75 ? 'Loyal / VIP' : score >= 55 ? 'Good' : score >= 35 ? 'Watch' : 'Do not rebook';
    const chance = banned ? 3 : Math.max(3, Math.min(90, Math.round(10 + 0.6 * score + (past.length > 1 ? 15 : 0) - (last && last < foStaffAddDays_(today, -365) ? 10 : 0))));
    const guest = g.stays[0] || g.reviews[0], gr = guests.find(x => x.guest_id === (guest.guest_id || '')) || {};
    return { key: k, guest_id: guest.guest_id || '', name: guest.guest_name || gr.name || '', city: gr.city || '', stays: past.length, upcoming: g.stays.length - past.length, last_stay: last, reviews: g.reviews.length, rating: avg == null ? '' : Math.round(avg * 10) / 10,
      score, label, return_chance: chance, why: why.join(', ') };
  }).filter(x => x.reviews || x.stays).sort((a, b) => b.score - a.score);
}

// ---------------------------------------------------------------- problems staff report (repairs, shortages) ----------------
function foStaffIssueAdd_(b, st) {
  const place = foStaffPlaces_(st).find(p => p.key === String(b.place || ''));
  if (!place) return { ok: false, code: 'place', error: 'Choose the villa.' };
  const text = foClean_(b.text, 400).replace(/[<>]/g, '').trim(); if (!text) return { ok: false, code: 'text', error: 'Write what is wrong.' };
  let fileId = '';
  const img = String(b.image || '').replace(/^data:image\/jpeg;base64,/, '');
  if (img && /^\/9j\//.test(img) && img.length <= FO_STAFF.PHOTO_MAX_B64) { try { fileId = foStaffFolder_().createFile(Utilities.newBlob(Utilities.base64Decode(img), 'image/jpeg', foToday_() + ' problem ' + place.name + '.jpg')).getId(); } catch (e) {} }
  const severity = FO_STAFF_SEVERITY.indexOf(b.severity) >= 0 ? b.severity : b.urgent ? 'high' : 'medium', category = FO_STAFF_ISSUE_CATS.indexOf(b.category) >= 0 ? b.category : 'other';
  const rec = { issue_id: foId_('ISS'), date: foToday_(), property_id: place.villa, unit: place.unit, place: place.key, text, urgent: severity === 'high' || severity === 'critical' ? 'yes' : '', status: 'open', file_id: fileId, created_at: foNow_(), created_by: foStaffActor_(st),
    severity, category, area: FO_STAFF_AREA_KEYS.indexOf(b.area) >= 0 ? b.area : '' };
  foAppend_('StaffIssues', rec); foAudit_(foStaffActor_(st), 'staff_issue', place.key + ': ' + severity + ' ' + text.slice(0, 100), 'ok');
  foStaffAlert_((severity === 'critical' ? 'CRITICAL: not guest-ready · ' : severity === 'high' ? 'URGENT ' : '') + 'Problem at ' + place.name + ': ' + text.slice(0, 60), (st.name || st.login_id) + ' reported: ' + text + (fileId ? '\nPhoto: https://drive.google.com/file/d/' + fileId + '/view' : '') + '\nMark it fixed in Founder OS → People & HR → Staff app → Problems.');
  return { issue: { issue_id: rec.issue_id, place: rec.place, text, urgent: rec.urgent === 'yes', severity, category, date: rec.date, status: 'open' } };
}
function foStaffAdminIssueResolve_(b, user) {
  const x = foRows_('StaffIssues').find(r => r.issue_id === b.issue_id); if (!x) return { ok: false, error: 'Not found.' };
  x.status = b.status === 'open' ? 'open' : 'fixed'; x.resolved_at = x.status === 'fixed' ? foNow_() : ''; x.resolved_by = user.email; x.resolution = foClean_(b.note, 300).replace(/[<>]/g, '');
  foUpdate_('StaffIssues', x._row, x); foAudit_(user.email, 'staff_issue_' + x.status, x.issue_id, 'ok'); return {};
}
