/**
 * AP Villas Founder OS · what each caretaker may see and do in the staff app (switches per staff login).
 * Paste as a new file "FoStaffAccess" at the END of the Apps Script project (after FoSupplies, and after FoKyc if that is there).
 * It joins the other files when the project loads, so no other file changes.
 *
 * Founder OS → People & HR → Staff app → Logins & settings → "What each caretaker can see and do": one row per caretaker, one switch
 * per feature. Saved as Settings key staff_access = { "<login_id>": { "<switch>": false, ... } }. A switch that was never set is ON,
 * so every caretaker keeps today's app until the founder turns something off.
 *
 * Switches are enforced here on the server, not only hidden on the phone:
 *   guests    number of guests on each stay (adults / children). Off: the counts are not sent. Room-ready quantities still show,
 *             because the caretaker needs them to keep out the right number of water bottles and towels.
 *   call      the Call button for a guest.
 *   whatsapp  the WhatsApp buttons (introduction, e-check-in link, breakfast menu). With Call and WhatsApp both off the guest's
 *             phone number is not sent at all (on stays and on bills).
 *   calendar  the calendar and bookings further ahead. Off: only stays that have started, end today or arrive by tomorrow are sent.
 *   money     collecting cash / UPI and the "₹ to collect" amounts. Off: amounts are not sent and f.st.pay is refused.
 *   bills     making restaurant / service bills. Off: the bill list is not sent and f.st.bill.save is refused.
 *   supplies  asking for supplies and bill claims. Off: the supplies block is not sent and f.st.sup.* changes are refused.
 *   simple    the easy home screen with big picture buttons and Hindi voice (a screen choice, nothing to enforce).
 * The Chief Surveillance Officer login (role manager) has its own screens and is not changed by these switches.
 */
const FO_SACC_KEYS = ['simple', 'guests', 'call', 'whatsapp', 'calendar', 'money', 'bills', 'supplies'];
const FO_SACC_ROUTES = {
  'f.st.pay': 'money', 'f.st.bill.save': 'bills',
  'f.st.sup.request': 'supplies', 'f.st.sup.cancel': 'supplies', 'f.st.sup.received': 'supplies', 'f.st.sup.claim': 'supplies', 'f.st.sup.img': 'supplies',
};

function foSaccAll_() {
  let all = {}; try { all = JSON.parse((foSettings_() || {}).staff_access || '{}') || {}; } catch (e) { all = {}; }
  return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
}
/** One login's switches, every key present (true unless the founder turned it off). */
function foSaccFor_(st, all) {
  const mine = ((all || foSaccAll_())[st && st.login_id]) || {}, out = {};
  FO_SACC_KEYS.forEach(k => { out[k] = mine[k] !== false; });
  return out;
}
/** What the server sends to the phone, cut down to what this caretaker may see. */
function foSaccHome_(h, acc) {
  h.access = acc;
  if (!h || !Array.isArray(h.bookings)) return h;
  const today = h.today || foToday_(), tm = foStaffAddDays_(today, 1);
  if (!acc.calendar) {
    h.bookings = h.bookings.filter(b => b.checkin <= tm);
    h.blocks = (h.blocks || []).filter(x => x.start <= tm);
  }
  const noPhone = !acc.call && !acc.whatsapp;
  h.bookings.forEach(b => {
    if (!acc.guests) { b.adults = null; b.children = null; b.guests_hidden = true; }
    if (noPhone) { b.phone = ''; b.phone_hidden = true; }
    if (!acc.money) { b.collect = { state: 'off', amount: 0 }; b.bills_due = 0; b.paid_list = []; }
  });
  if (!acc.money) h.money = null;
  if (!acc.bills) h.bills = [];
  else if (noPhone) (h.bills || []).forEach(x => { x.phone = ''; });
  if (!acc.supplies) delete h.supplies;
  return h;
}
/** Founder saves one caretaker's switches (only the known keys; true/false). */
function foSaccSave_(b, user) {
  const id = foStaffId_(b.login_id);
  const s = id ? foRows_('StaffLogins').find(r => r.login_id === id) : null;
  if (!s) return { ok: false, error: 'Staff login not found.' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const all = foSaccAll_(), mine = {}, x = b.access || {};
    FO_SACC_KEYS.forEach(k => { if (x[k] === false || x[k] === 'false' || x[k] === 'off') mine[k] = false; });
    if (Object.keys(mine).length) all[id] = mine; else delete all[id];
    foSettingSet_('staff_access', JSON.stringify(all));
    foAudit_(user.email, 'staff_access', id + ' · off: ' + (Object.keys(mine).join(',') || 'none'), 'ok');
    return { login_id: id, access: foSaccFor_(s, all), all: foSaccList_(all) };
  } finally { lock.releaseLock(); }
}
function foSaccList_(all) {
  const a = all || foSaccAll_(), out = {};
  foRows_('StaffLogins').forEach(s => { out[s.login_id] = foSaccFor_(s, a); });
  return out;
}

// ---------------------------------------------------------------- install ----------------
// Joins the other files when the project loads (this file comes last): the gate on the staff routes, the trimmed home screen,
// the switches in People & HR → Staff app, and the founder's save route.
(function foSaccInstall_() {
  if (typeof foStaffApi_ !== 'function' || foStaffApi_.__sacc) return;
  const staff0 = foStaffApi_, home0 = foStaffHome_, admin0 = foStaffAdminGet_, routes0 = foRoutes_;
  foStaffApi_ = function (b) {
    const need = FO_SACC_ROUTES[String((b && b.action) || '')];
    if (need) {
      const sess = foStaffAuth_(b.token);
      if (!sess.ok) return { ok: false, auth: false, code: 'signed_out', error: 'Please sign in again.' };
      if (sess.staff.role !== 'manager' && !foSaccFor_(sess.staff)[need]) {
        foAudit_(foStaffActor_(sess.staff), 'staff_access_denied', String(b.action), 'denied');
        return { ok: false, code: 'off', error: 'This is turned off for you. Please ask the manager.' };
      }
    }
    return staff0(b);
  };
  foStaffApi_.__sacc = true;
  foStaffHome_ = function (b, st) {
    const h = home0(b, st);
    if (!h || !Array.isArray(h.bookings) || !st || st.role === 'manager') return h;
    try { return foSaccHome_(h, foSaccFor_(st)); }
    catch (e) { foAudit_('system', 'error', 'staff access home: ' + String(e && e.message || e).slice(0, 200), 'error'); h.bookings = []; h.access = foSaccFor_(st, {}); return h; }
  };
  foStaffAdminGet_ = function (b, user) {
    const d = admin0(b, user);
    if (d && d.ok !== false) { d.access = user.role === 'founder' ? foSaccList_() : {}; d.access_keys = FO_SACC_KEYS; }
    return d;
  };
  foRoutes_ = function () { return Object.assign(routes0(), { 'f.staffadmin.access.save': [foSaccSave_, 'founder'] }); };
})();
