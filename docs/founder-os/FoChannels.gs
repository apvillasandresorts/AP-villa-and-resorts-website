/**
 * AP Villas Founder OS · AP Channel Manager (added to the e-check-in Apps Script project; routes in FoCore.gs).
 *
 * Founder OS is the brain; the agent (private repo ap-channel-agent, a real signed-in Chromium on an always-on machine) is the hands.
 * - Rates, open/close, minimum stay and stop-sell per villa · channel · night, as JOBS with a state machine:
 *   proposed → approved → queued → running → verifying → done | failed → (one automatic retry after 10 min) → needs_human
 *   needs_human → queued (Retry) | cancelled; rejected / cancelled are final. A job is done only when the agent read the value back.
 * - Pricing link: target net from the Live Pricing Desk (founder/desk.js), list price per channel = net ÷ keep share, nearest ₹50, where the keep
 *   share comes from the channel's earnings model (discounts, commission + its GST, TCS/TDS, room GST: FoMetrics.otaEarn). Desk prices stay
 *   inside the floor/ceiling; the owner's own prices (manual, scheduled, per-adult grid) win over the band after a warning.
 * - Schedules (PriceSchedules): the owner's prices for chosen nights, lead times and times of day; a 15-minute tick sends them and puts the
 *   price back when a schedule ends. MakeMyTrip nights carry the per-adult ladder (1 … base adults, extra adult, extra child) in `occ`.
 * - Modes per channel: 0 Observe (read only), 1 Propose (owner approves), 2 Auto-band (auto-approve small moves inside the band).
 * - A booking anywhere (any channel, direct, e-check-in, an owner block) closes that villa's nights on every other channel at once:
 *   those closures skip approval and are handed to the agent first. Per-villa iCal feeds are the official safety net.
 * - Reservations are read every 5 minutes. Every night the agent reads 400 days and the reconciler (02:00 IST) re-sends what drifted.
 * - A login or OTP screen pauses the channel and emails a sign-in link (one email per lapse); the channel resumes by itself once the session
 *   is back, and the changes that met the sign-in screen are sent again. Each channel's session age and next expected sign-in are kept
 *   (FO_CM_SESSION_LIFE, from the agent's heartbeats) for the Today tab.
 *   A page the recipe no longer fits pauses the channel and opens a repair task. Writes stay off until someone presses Resume.
 * - The agent has its own key (scope "agent", stored as a digest): it can pull jobs and report reads, never read guests or bookings.
 *   Reservations it reports are cut to an allowlist (no names, phones or emails) here as well as in the agent.
 * No passwords, sessions, selectors or extranet secrets live here. Evidence screenshots go to a private Drive folder (kept 30 days).
 */
const FO_CM = {
  CHANNELS: ['mmt', 'booking', 'airbnb'], PLATFORMS: ['mmt', 'goibibo', 'booking', 'airbnb'],
  NAMES: { mmt: 'MakeMyTrip / Goibibo', booking: 'Booking.com', airbnb: 'Airbnb' },
  LEDGER: { mmt: 'MakeMyTrip', booking: 'Booking.com', airbnb: 'Airbnb' },
  TYPES: ['rate', 'open', 'close', 'min_stay', 'max_stay', 'cta', 'ctd', 'stop_sell', 'inventory'], NUM: ['rate', 'min_stay', 'max_stay', 'inventory'], ONOFF: ['cta', 'ctd', 'stop_sell'],
  LABEL: { rate: 'Price', open: 'Open', close: 'Close', min_stay: 'Min stay', max_stay: 'Max stay', cta: 'Closed to arrival', ctd: 'Closed to departure', stop_sell: 'Stop-sell', inventory: 'Units to sell' },
  REASONS: ['pricing', 'booking_elsewhere', 'manual', 'reconcile', 'schedule'],
  OPEN: ['proposed', 'approved', 'queued', 'running', 'verifying', 'failed', 'needs_human'], FINAL: ['done', 'rejected', 'cancelled'],
  LEASE_MIN: 10, RETRY_MIN: 10, HORIZON: 90, PULL_MAX: 12, BAND: 0.10, DRY_DAYS: 3, READ_EVERY_H: 3, RES_EVERY_MIN: 5, FULL_DAYS: 400, RECON_HOUR: 2, SESSION_BAD_MIN: 60, PROPOSE_HOURS: [7, 11, 15, 19], RECON_FRESH_H: 26, RECON_MAX: 60, OFFLINE_MIN: 30,
  RES_FIELDS: ['reservation_id', 'villa', 'checkin', 'checkout', 'amount', 'currency', 'channel', 'status'],
  STOPS: ['login', 'otp', 'captcha', 'unusual_activity', 'unknown_screen', 'recipe_break'], SESSION: ['login', 'otp'], BREAKS: ['unknown_screen', 'recipe_break'],
};

// ---------------------------------------------------------------- settings ----------------
function foCmSettings_(readOnly) {
  let rows = foRows_('ChannelSettings');
  if (!rows.length) {   // first use: every channel switched on in Propose mode, dry-run for the first 3 days (the bundle only shows these defaults)
    const deskCom = (() => { try { return FoDesk.DEFAULTS.commission; } catch (e) { return {}; } })(), today = foToday_();
    rows = FO_CM.CHANNELS.map(ch => ({ channel: ch, enabled: 'yes', mode: 1, dry_run: 'yes', dry_until: FoMetrics.addDays(today, FO_CM.DRY_DAYS), paused: '', pause_reason: '',
      commission_pct: Math.round(((ch === 'mmt' ? deskCom.makemytrip : deskCom[ch]) || 0.15) * 100), markup_pct: 0, permission_note: 'Owner approval 28 Oct 2026: bots may write rates and availability (owner accepts OTA terms risk).', enabled_by: 'system', enabled_at: foNow_() }));
    if (!readOnly) { rows.forEach(r => foAppend_('ChannelSettings', r)); rows = foRows_('ChannelSettings'); }
  }
  const out = {}, today = foToday_();
  rows.forEach(r => { out[r.channel] = { channel: r.channel, enabled: r.enabled === 'yes', mode: Math.max(0, Math.min(2, Number(r.mode) || 0)), dryRun: r.dry_run === 'yes',
    dry_until: r.dry_until, paused: r.paused === 'yes', pause_reason: r.pause_reason, commission: Math.max(0, Math.min(50, foNum_(r.commission_pct))) / 100, markup: Math.max(-30, Math.min(30, foNum_(r.markup_pct))) / 100, _row: r._row }; });
  const em = foCmEarnModels_(); Object.keys(out).forEach(ch => { out[ch].earn = FoMetrics.earnModel(Object.assign({}, em[ch] || {}, { commission_pct: out[ch].commission * 100 })); });
  return out;
}
/** Earnings models per channel (script property FO_CM_EARN): discounts, promotions, GST/TCS/TDS. Commission lives in ChannelSettings. */
function foCmEarnModels_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('FO_CM_EARN') || '{}') || {}; } catch (e) { return {}; } }
function foCmGlobalPaused_() { return PropertiesService.getScriptProperties().getProperty('FO_CM_KILL') === 'yes'; }
/** Owner's switch for automatic room and availability updates (a booking closing the other channels, the nightly re-send). Prices follow the channel mode. */
function foCmAutoRooms_() { return PropertiesService.getScriptProperties().getProperty('FO_CM_AUTO_ROOMS') !== 'no'; }
/** A job reaches the agent when a person approved it, or when the automation that made it is switched on. */
function foCmMayRun_(j, s) { return /@/.test(String(j.approved_by || '')) || (j.type === 'rate' ? !!s[j.channel] && s[j.channel].mode === 2 : foCmAutoRooms_()); }
/** The two buttons on Today: automatic price changes (Auto-band on every channel, or back to Propose) and automatic room updates. */
function foCmAutoSet_(a, user) {
  if (a.rooms !== undefined) PropertiesService.getScriptProperties().setProperty('FO_CM_AUTO_ROOMS', a.rooms ? 'yes' : 'no');
  if (a.prices !== undefined) foCmSettings_() && foRows_('ChannelSettings').forEach(r => { const rec = Object.assign({}, r, { mode: a.prices ? 2 : Math.min(1, foNum_(r.mode)) }); delete rec._row; foUpdate_('ChannelSettings', r._row, rec); });
  foAudit_(user.email, 'cm_auto', JSON.stringify(a).slice(0, 80), 'ok'); foTouch_();
  return { result: { rooms: foCmAutoRooms_() } };
}
function foCmSettingsSet_(b, user) {
  if (b.auto) return foCmAutoSet_(b.auto, user);
  const s = foCmSettings_(), x = b.settings || {}, ch = String(x.channel || ''); if (!s[ch]) return { ok: false, error: 'Unknown channel.' };
  const row = foRows_('ChannelSettings').find(r => r.channel === ch), rec = Object.assign({}, row);
  if (x.enabled !== undefined) rec.enabled = x.enabled ? 'yes' : '';
  if (x.mode !== undefined) rec.mode = Math.max(0, Math.min(2, Math.round(foNum_(x.mode))));
  if (x.dry_run !== undefined) { rec.dry_run = x.dry_run ? 'yes' : ''; if (x.dry_run) rec.dry_until = FoMetrics.addDays(foToday_(), FO_CM.DRY_DAYS); }
  if (x.commission_pct !== undefined) { const c = foNum_(x.commission_pct); if (!(c >= 0 && c <= 50)) return { ok: false, error: 'Commission must be 0–50 %.' }; rec.commission_pct = c; }
  if (x.markup_pct !== undefined) { const m = foNum_(x.markup_pct); if (!(m >= -30 && m <= 30)) return { ok: false, error: 'Channel markup must be between −30 % and +30 %.' }; rec.markup_pct = m; }
  if (x.permission_note !== undefined) rec.permission_note = foClean_(x.permission_note, 300);
  if (x.paused !== undefined) { rec.paused = x.paused ? 'yes' : ''; rec.pause_reason = x.paused ? (foClean_(x.pause_reason, 120) || 'paused by owner') : ''; }
  rec.enabled_by = user.email; rec.enabled_at = foNow_(); delete rec._row;
  foUpdate_('ChannelSettings', row._row, rec); foAudit_(user.email, 'cm_settings', ch + ' ' + JSON.stringify(x).slice(0, 200), 'ok'); foTouch_();
  return { settings: foCmSettings_()[ch] };
}
function foCmKillswitch_(b, user) {
  const on = !!b.on, scope = String(b.scope || 'global');
  if (scope === 'global') { PropertiesService.getScriptProperties().setProperty('FO_CM_KILL', on ? 'yes' : ''); foAudit_(user.email, 'cm_killswitch', 'global ' + (on ? 'ON' : 'off'), 'ok'); foTouch_(); return { global: on }; }
  return foCmSettingsSet_({ settings: { channel: scope, paused: on, pause_reason: on ? 'kill switch' : '' } }, user);
}

// ---------------------------------------------------------------- listings registry ----------------
/** Paste any OTA links (one or many): platform and listing id are read from the URL; the same listing is never added twice. */
function foCmParseUrl_(u) {
  u = String(u || '').trim(); if (!/^https?:\/\//i.test(u)) return null;
  let m;
  if ((m = u.match(/airbnb\.[a-z.]+\/rooms\/(?:plus\/)?(\d+)/i))) return { platform: 'airbnb', id: m[1], url: 'https://www.airbnb.co.in/rooms/' + m[1] };
  if ((m = u.match(/booking\.com\/hotel\/([a-z]{2})\/([a-z0-9-]+)/i))) return { platform: 'booking', id: m[2].toLowerCase(), url: 'https://www.booking.com/hotel/' + m[1].toLowerCase() + '/' + m[2].toLowerCase() + '.html' };
  if ((m = u.match(/makemytrip\.com\/.*?[?&]hotelId=(\d+)/i)) || (m = u.match(/makemytrip\.com\/hotels\/[^?#]*?-(\d{6,})/i))) return { platform: 'mmt', id: m[1], url: 'https://www.makemytrip.com/hotels/hotel-details/?hotelId=' + m[1] };
  if ((m = u.match(/goibibo\.com\/hotels\/([a-z0-9-]+?)-(\d{6,})\/?/i))) return { platform: 'goibibo', id: m[2], url: 'https://www.goibibo.com/hotels/' + m[1].toLowerCase() + '-' + m[2] + '/' };
  return null;
}
function foCmListingsAdd_(b, user) {
  const urls = (Array.isArray(b.urls) ? b.urls : String(b.urls || '').split(/[\s,]+/)).map(x => String(x).trim()).filter(Boolean).slice(0, 60);
  const role = b.role === 'own' ? 'own' : 'competitor', villa = role === 'own' ? String(b.villa || '') : '';
  if (role === 'own' && !foRows_('Properties').some(p => p.property_id === villa)) return { ok: false, error: 'Choose which of your villas these links are.' };
  const have = foRows_('Listings'), out = { added: 0, skipped: 0, rejected: [] };
  urls.forEach(u => {
    const p = foCmParseUrl_(u); if (!p) { out.rejected.push(u.slice(0, 120)); return; }
    if (have.some(x => x.platform === p.platform && String(x.platform_listing_id) === p.id)) { out.skipped++; return; }
    const rec = { listing_id: foId_('LST'), platform: p.platform, platform_listing_id: p.id, url_clean: p.url, role, villa, extranet_property_id: foClean_(b.extranet_property_id, 40), extranet_room_id: foClean_(b.extranet_room_id, 40),
      bedrooms: foHasNum_(b.bedrooms) ? foNum_(b.bedrooms) : '', sleeps: foHasNum_(b.sleeps) ? foNum_(b.sleeps) : '', distance_band: foClean_(b.distance_band, 20), comp_set: ['2br', '3br', 'hotel_2rooms'].indexOf(b.comp_set) >= 0 ? b.comp_set : '',
      schedule: b.schedule === 'weekly' ? 'weekly' : 'daily', status: 'active', name: foClean_(b.name, 120), rating: '', reviews: '', added_at: foNow_() };
    foAppend_('Listings', rec); have.push(rec); out.added++;
  });
  foAudit_(user.email, 'cm_listings_add', out.added + ' added, ' + out.skipped + ' known, ' + out.rejected.length + ' not recognised', 'ok'); foTouch_();
  return { result: out };
}
function foCmListingsUpdate_(b, user) {
  const x = b.listing || {}, row = foRows_('Listings').find(r => r.listing_id === x.listing_id); if (!row) return { ok: false, error: 'Not found.' };
  const rec = Object.assign({}, row);
  ['extranet_property_id', 'extranet_room_id', 'distance_band', 'name'].forEach(k => { if (x[k] !== undefined) rec[k] = foClean_(x[k], 120); });
  ['bedrooms', 'sleeps'].forEach(k => { if (x[k] !== undefined) rec[k] = foHasNum_(x[k]) ? foNum_(x[k]) : ''; });
  if (x.role !== undefined) rec.role = x.role === 'own' ? 'own' : 'competitor';
  if (x.villa !== undefined) rec.villa = rec.role === 'own' ? String(x.villa) : '';
  if (x.comp_set !== undefined) rec.comp_set = ['2br', '3br', 'hotel_2rooms'].indexOf(x.comp_set) >= 0 ? x.comp_set : '';
  if (x.schedule !== undefined) rec.schedule = x.schedule === 'weekly' ? 'weekly' : 'daily';
  if (x.status !== undefined) rec.status = ['active', 'paused', 'broken'].indexOf(x.status) >= 0 ? x.status : rec.status;
  if (rec.role === 'own' && !foRows_('Properties').some(p => p.property_id === rec.villa)) return { ok: false, error: 'Choose the villa for your own listing.' };
  delete rec._row; foUpdate_('Listings', row._row, rec); foAudit_(user.email, 'cm_listings_update', rec.listing_id, 'ok'); foTouch_();
  return { listing: rec };
}
/** Own listing (villa on a channel) for the agent: extranet ids come only from here. */
function foCmOwn_(villa, ch) { return foRows_('Listings').find(r => r.role === 'own' && r.villa === villa && r.status !== 'paused' && (r.platform === ch || (ch === 'mmt' && r.platform === 'goibibo'))); }

// ---------------------------------------------------------------- pricing link ----------------
const foCm50_ = v => Math.round(v / 50) * 50;
/**
 * Channel list price for a net target (what AP Villas keeps after discounts, commission, its GST and TCS/TDS on that night),
 * and the band (floor/ceiling converted the same way). raw = the unclamped price; free = the owner's own price (not clamped).
 */
function foCmList_(net, floor, ceiling, st, date, free) {
  const em = st.earn || FoMetrics.earnModel({ commission_pct: st.commission * 100 }), k = (1 + st.markup) / FoMetrics.keepFactor(em, date || ''), fee = em.fixed_fee || 0;
  const lo = Math.ceil((floor + fee) * k / 50) * 50, hi = Math.floor((ceiling + fee) * k / 50) * 50, raw = foCm50_((net + fee) * k);
  return { price: free ? raw : Math.max(lo, Math.min(hi, raw)), lo, hi, raw, outside: raw < lo || raw > hi };
}
/** What AP Villas keeps from a channel price on one night (rounded ₹). */
function foCmKeep_(st, price, date) { return FoMetrics.otaEarn(st.earn || { commission_pct: st.commission * 100 }, price, date || '').keep; }
/** Last value written (done) or approved for one villa·channel·night and type. */
function foCmLastValue_(jobs, villa, ch, d, type, plan) {
  const hit = jobs.filter(j => j.villa === villa && j.channel === ch && j.type === type && String(j.rate_plan || '') === String(plan || '') && ['done', 'approved', 'queued', 'running', 'verifying'].indexOf(j.state) >= 0 && j.date_from <= d && j.date_to >= d && j.read_back !== 'dry_run')
    .sort((a, b) => String(b.approved_at || b.created_at) < String(a.approved_at || a.created_at) ? -1 : 1);
  return hit.length ? foNum_(hit[0].new_value) : null;
}
/** 90-night desk for one villa: target net, band, and per channel the list price, live OTA rate and status. */
function foCmDesk_(D, villa, days, extra) {
  const s = foCmSettings_(), cal = FoDesk.calendar(D, villa, days || FO_CM.HORIZON); if (!cal) return null;
  const state = {}; foRows_('ChannelState').forEach(r => { if (r.villa === villa) state[r.channel + '|' + String(r.date).slice(0, 10)] = r; });
  const jobs = foRows_('ChannelJobs'), ari = foCmAri_(villa), sold = foCmSold_(D, villa), base = foCmUnits_(villa), scheds = foCmSchedActive_(villa), occP = foCmOccProfile_(villa), today = foToday_(), hm = foCmNowHm_();
  if (extra) scheds.unshift(Object.assign(foCmSchedParse_(extra), { occ: foCmSchedOcc_(foCmJson_(extra.occ), villa) }));   // preview: the schedule being edited wins
  return cal.rows.map(q => {
    const a = ari[q.date] || {}, sch = foCmSchedFor_(scheds, q.date, today, hm), override = foHasNum_(a.price_net) && foNum_(a.price_net) > 0, pch = foCmJson_(a.price_channel), occN = foCmJson_(a.occ), anc = foCmJson_(a.live_ref), ch = {};
    let net = override ? foNum_(a.price_net) : q.price, source = override ? 'manual' : 'desk';
    const sv = sch && foHasNum_(sch.value);   // a schedule with only MakeMyTrip entries leaves the other channels alone
    if (sv && sch.price_mode === 'net') { net = foNum_(sch.value); source = 'schedule'; }
    else if (sv && sch.price_mode === 'pct') { net = foCm50_(q.price * (1 + foNum_(sch.value) / 100)); source = 'schedule'; }
    FO_CM.CHANNELS.forEach(c => {
      const st = s[c]; if (!st) return;
      const schOn = sch && (!sch.channels.length || sch.channels.indexOf(c) >= 0), schCh = sv && schOn && sch.price_mode === 'channel', schOcc = schOn && c === 'mmt' && sch.occ && foHasNum_(sch.occ[occP.base_adults]);
      const own = source !== 'desk' || schCh || foHasNum_(pch[c]) || (c === 'mmt' && foHasNum_(occN[occP.base_adults])), L = foCmList_(net, q.floor, q.ceiling, st, q.date, own);
      let list = L.price, from = source;
      if (sv && sch.price_mode !== 'channel' && sch.channels.length && sch.channels.indexOf(c) < 0) { const L2 = foCmList_(override ? foNum_(a.price_net) : q.price, q.floor, q.ceiling, st, q.date, override); list = L2.price; from = override ? 'manual' : 'desk'; }
      if (foHasNum_(pch[c]) && from !== 'schedule') { list = foCm50_(foNum_(pch[c])); from = 'manual'; }
      if (schCh) { list = foCm50_(foNum_(sch.value)); from = 'schedule'; }
      // MakeMyTrip asks one price per number of adults: the base-occupancy price is the list price, the others follow the ladder
      let occ = null;
      if (c === 'mmt') {
        const grid = schOcc ? sch.occ : foHasNum_(occN[occP.base_adults]) ? occN : null;
        if (grid && from !== 'schedule' || schOcc) { list = foCm50_(foNum_(grid[occP.base_adults])); from = schOcc ? 'schedule' : 'manual'; }
        occ = foCmOccLadder_(occP, list, grid);
      }
      const live = state[c + '|' + q.date] || {}, last = foCmLastValue_(jobs, villa, c, q.date, 'rate'), liveV = live.rate !== undefined && live.rate !== '' ? foNum_(live.rate) : null;
      // the regular price (no schedule), shown next to a schedule's price
      const reg = foCmList_(override ? foNum_(a.price_net) : q.price, q.floor, q.ceiling, st, q.date, override || foHasNum_(pch[c])).price, regP = foHasNum_(pch[c]) ? foCm50_(foNum_(pch[c])) : reg;
      const regOcc = c === 'mmt' ? foCmOccLadder_(occP, foHasNum_(occN[occP.base_adults]) ? foNum_(occN[occP.base_adults]) : regP, foHasNum_(occN[occP.base_adults]) ? occN : null) : null;
      let ref = null;
      if (sv && schOn && sch.price_mode === 'pct') {   // exact MakeMyTrip boxes win below, but the price from before is still remembered
        const f = 1 + foNum_(sch.value) / 100, A = anc[c];
        // % of the live price: the price before the schedule is remembered (live_ref), so every update works from the same base, never compounding
        if (sch.pct_base === 'live') ref = A && !A.ended && foHasNum_(A.v) ? { src: 'before', v: foNum_(A.v), occ: A.occ || null } : liveV != null ? { src: 'live', v: liveV, occ: (o => { delete o.nb; return Object.keys(o).length ? o : null; })(foCmOccClean_(foCmJson_(live.occ))) } : last != null ? { src: 'live', v: foNum_(last), occ: null } : null;
        if (schOcc) { /* typed boxes: list and occ already set from them */ }
        else if (ref) { list = foCm50_(ref.v * f); from = 'schedule'; }
        else ref = { src: 'recommended', v: regP, occ: regOcc };
        if (c === 'mmt' && !schOcc) { const g0 = ref.occ && foHasNum_(ref.occ[occP.base_adults]) ? ref.occ : foCmOccLadder_(occP, ref.v, null); occ = foCmOccScale_(occP, g0, f, list); }
      }
      ch[c] = { list, lo: L.lo, hi: L.hi, outside: list < L.lo || list > L.hi, from, keep: foCmKeep_(st, list, q.date), keep_pct: Math.round(FoMetrics.keepFactor(st.earn, q.date) * 1000) / 10, occ,
        live_occ: foCmJson_(live.occ), live: liveV, reg: regP, reg_occ: regOcc, ref, available: live.available || '', read_at: live.read_at || '', last,
        min_stay: live.min_stay || '', max_stay: live.max_stay || '', cta: live.cta || '', ctd: live.ctd || '', stop_sell: live.stop_sell || '', inventory: live.inventory !== undefined ? live.inventory : '' };
    });
    const units = foHasNum_(a.units) ? foNum_(a.units) : base;
    return { date: q.date, net, rec_net: q.price, override, source, schedule: sch ? { id: sch.schedule_id, name: sch.name, mode: sch.price_mode, value: foNum_(sch.value), pct_base: sch.pct_base || '' } : null, live_ref: anc, price_channel: pch, occ_manual: foHasNum_(occN[occP.base_adults]),
      floor: q.floor, ceiling: q.ceiling, booked: q.booked, blocked: q.blocked, chance: q.fill ? q.fill.chance : null, confidence: q.confidence, channels: ch,
      units, sold: sold[q.date] || 0, left: q.blocked ? 0 : Math.max(0, units - (sold[q.date] || 0)),
      ari: { min_stay: a.min_stay || '', max_stay: a.max_stay || '', cta: a.cta || '', ctd: a.ctd || '', stop_sell: a.stop_sell || '', closed: a.closed || '', note: a.note || '' } };
  });
}
// ---------------------------------------------------------------- inventory, restrictions and price overrides per villa·night (ARI) ----------------
/** Units the villa sells by default (Properties.units, at least 1). */
function foCmUnits_(villa) { const p = foRows_('Properties').find(x => x.property_id === villa); return Math.max(1, Math.round(foNum_(p && p.units) || 1)); }
function foCmAri_(villa) { const o = {}; foRows_('InventoryCalendar').forEach(r => { if (r.villa === villa) o[String(r.date).slice(0, 10)] = r; }); return o; }
/** Nights already sold per date (confirmed + tentative bookings). */
function foCmSold_(D, villa) { const o = {}; (D.bookings || []).forEach(b => { if (b.property_id !== villa || ['confirmed', 'tentative'].indexOf(b.status) < 0) return; for (let d = b.checkin; d < b.checkout; d = FoMetrics.addDays(d, 1)) o[d] = (o[d] || 0) + 1; }); return o; }
function foCmAriUpsert_(rows, actor) {
  const have = {}; foRows_('InventoryCalendar').forEach(r => { have[r.villa + '|' + String(r.date).slice(0, 10)] = r; });
  rows.forEach(x => {
    const k = x.villa + '|' + x.date, old = have[k], rec = Object.assign({}, old || {}, x, { updated_at: foNow_(), updated_by: actor }); delete rec._row;
    if (old) foUpdate_('InventoryCalendar', old._row, rec); else { foAppend_('InventoryCalendar', rec); have[k] = rec; }
  });
}
function foCmUnitsSet_(b, user) {
  const row = foRows_('Properties').find(p => p.property_id === b.villa); if (!row) return { ok: false, error: 'Choose a villa.' };
  const u = Math.round(foNum_(b.units)); if (!(u >= 1 && u <= 50)) return { ok: false, error: 'Units must be 1–50 (a whole villa is 1).' };
  const rec = Object.assign({}, row, { units: u }); delete rec._row; foUpdate_('Properties', row._row, rec);
  foAudit_(user.email, 'cm_units', b.villa + ' → ' + u, 'ok'); foTouch_();
  return { result: { villa: b.villa, units: u, sync: foCmSyncAvailability_(user.email) } };
}

// ---------------------------------------------------------------- rate plans (derived from the main price) ----------------
function foCmPlans_(villa, ch) {
  return foRows_('RatePlans').filter(p => p.active === 'yes' && (p.villa === 'all' || p.villa === villa) && (!p.channels || p.channels === 'all' || String(p.channels).split(',').indexOf(ch) >= 0));
}
function foCmPlanSave_(b, user) {
  const x = b.plan || {}, name = foClean_(x.name, 60); if (!name) return { ok: false, error: 'Give the plan a name.' };
  const pct = foNum_(x.adjust_pct), amt = foNum_(x.adjust_amt);
  if (!(pct >= -50 && pct <= 100) || !(amt >= -20000 && amt <= 20000)) return { ok: false, error: 'Adjustment must be −50…+100 % and −₹20,000…+₹20,000.' };
  const villa = x.villa === 'all' || foRows_('Properties').some(p => p.property_id === x.villa) ? x.villa : 'all';
  const chans = (Array.isArray(x.channels) ? x.channels : String(x.channels || 'all').split(',')).filter(c => FO_CM.CHANNELS.indexOf(c) >= 0);
  const ext = {}; FO_CM.CHANNELS.forEach(c => { const v = x.ext_ids && x.ext_ids[c]; if (v) ext[c] = foClean_(v, 40); });
  const rows = foRows_('RatePlans'), old = rows.find(r => r.plan_id === x.plan_id), now = foNow_();
  const rec = Object.assign({}, old || { plan_id: foId_('RP'), created_at: now }, { name, villa, channels: chans.length && chans.length < 3 ? chans.join(',') : 'all', adjust_pct: pct, adjust_amt: amt,
    meal: ['none', 'breakfast', 'half_board', 'full_board'].indexOf(x.meal) >= 0 ? x.meal : 'none', refund: x.refund === 'non_refundable' ? 'non_refundable' : 'flexible', ext_ids: JSON.stringify(ext), active: x.active === false ? '' : 'yes', updated_at: now, updated_by: user.email });
  delete rec._row; if (old) foUpdate_('RatePlans', old._row, rec); else foAppend_('RatePlans', rec);
  foAudit_(user.email, 'cm_plan_save', rec.plan_id + ' ' + name, 'ok'); foTouch_();
  return { plan: rec };
}
/** Price of a derived plan, kept inside the same floor/ceiling band. */
function foCmPlanPrice_(plan, base, lo, hi) { return Math.max(lo, Math.min(hi, foCm50_(base * (1 + foNum_(plan.adjust_pct) / 100) + foNum_(plan.adjust_amt)))); }
/** After creating a standard-rate range, the same range for every active derived plan. */
function foCmPlanJobs_(villa, ch, r, base, opts, user, jobs) {
  const out = [];
  foCmPlans_(villa, ch).forEach(p => {
    const v = foCmPlanPrice_(p, base, r.lo, r.hi);
    const res = foCmCreate_(Object.assign({}, opts, { type: 'rate', villa, channel: ch, date_from: r.from, date_to: r.to, new_value: v, lo: r.lo, hi: r.hi, rate_plan: p.plan_id }), user, jobs);
    out.push(res);
  });
  return out;
}

// ---------------------------------------------------------------- bulk edit (calendar) ----------------
/**
 * One edit for many villas · nights · channels, like the bulk-update screen of a channel manager:
 * bulk = { villas[], from, to | dates[], weekdays[], channels[], approve, preview,
 *          set: { price: { mode: net|channel|pct|recommended, value }, units, closed, stop_sell, min_stay, max_stay, cta, ctd, note } }
 * Saves the nightly settings (InventoryCalendar) and creates the channel jobs (merged into ranges). preview = count only, nothing saved.
 */
function foCmBulk_(b, user) {
  const x = b.bulk || {}, set = x.set || {}, preview = !!x.preview;
  const props = foRows_('Properties'), villas = (Array.isArray(x.villas) ? x.villas : [x.villas]).filter(v => props.some(p => p.property_id === v));
  if (!villas.length) return { ok: false, error: 'Choose at least one villa.' };
  const picked = Array.isArray(x.dates) && x.dates.length ? x.dates.map(foDate_).filter(Boolean).sort() : null, today = foToday_();
  const from = picked ? picked[0] : foDate_(x.from), to = picked ? picked[picked.length - 1] : foDate_(x.to || x.from);
  if (!from || !to || to < from) return { ok: false, error: 'Choose the dates.' };
  if (to > FoMetrics.addDays(today, 365)) return { ok: false, error: 'Dates can be at most a year ahead.' };
  const days = []; for (let d = from < today ? today : from; d <= to; d = FoMetrics.addDays(d, 1)) { const wd = new Date(d + 'T00:00:00Z').getUTCDay(); if ((!picked || picked.indexOf(d) >= 0) && (!Array.isArray(x.weekdays) || !x.weekdays.length || x.weekdays.indexOf(wd) >= 0)) days.push(d); }
  if (!days.length) return { ok: false, error: 'No dates match (past dates and unticked weekdays are skipped).' };
  const has = k => set[k] !== undefined && set[k] !== null && set[k] !== '';
  if (!['price', 'units', 'closed', 'stop_sell', 'min_stay', 'max_stay', 'cta', 'ctd', 'note'].some(has)) return { ok: false, error: 'Choose at least one thing to change.' };
  const price = has('price') ? set.price : null;
  if (price && ['net', 'channel', 'pct', 'recommended'].indexOf(price.mode) < 0) return { ok: false, error: 'Unknown price mode.' };
  if (price && price.mode !== 'recommended' && !foHasNum_(price.value)) return { ok: false, error: 'Enter the price or the % change.' };
  if (has('min_stay') && !(foNum_(set.min_stay) >= 1 && foNum_(set.min_stay) <= 30)) return { ok: false, error: 'Minimum stay must be 1–30 nights.' };
  if (has('max_stay') && !(foNum_(set.max_stay) >= 0 && foNum_(set.max_stay) <= 90)) return { ok: false, error: 'Maximum stay must be 0 (no limit) to 90 nights.' };
  if (has('units') && !(foNum_(set.units) >= 0 && foNum_(set.units) <= 50)) return { ok: false, error: 'Units must be 0–50.' };
  const chans = (Array.isArray(x.channels) && x.channels.length ? x.channels : FO_CM.CHANNELS).filter(c => FO_CM.CHANNELS.indexOf(c) >= 0);
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    const D = foDataLoad_(), s = foCmSettings_(), jobs = foRows_('ChannelJobs'), out = { nights: days.length * villas.length, saved: 0, jobs: 0, by_channel: {}, errors: [], warnings: [], preview };
    const onoff = v => v === true || v === 'on' || v === 'yes' ? 'on' : 'off';
    const opts = { state: x.approve ? 'queued' : 'proposed', approved_by: x.approve ? user.email : '', reason: 'manual', dry: preview, force: !!x.force };
    const count = (ch, res, label) => { if (res.job) { out.jobs++; out.by_channel[ch] = (out.by_channel[ch] || 0) + 1; } else if (!res.duplicate) out.errors.push(label + ': ' + res.error); };
    villas.forEach(villa => {
      const vname = (props.find(p => p.property_id === villa) || {}).name || villa, needDesk = !!price || has('units');
      const desk = needDesk ? (foCmDesk_(D, villa, Math.min(366, Math.round((Date.parse(to) - Date.parse(today)) / 864e5) + 1)) || []) : [], byDate = {}; desk.forEach(n => { byDate[n.date] = n; });
      // 1) nightly settings
      const ari = days.map(d => {
        const r = { villa, date: d };
        if (price && price.mode === 'net') r.price_net = foCm50_(foNum_(price.value));
        if (price && price.mode === 'pct') { const n = byDate[d]; if (n) r.price_net = foCm50_(n.rec_net * (1 + foNum_(price.value) / 100)); }
        if (price && price.mode === 'recommended') { r.price_net = ''; r.price_channel = ''; r.occ = ''; }
        if (price && price.mode === 'channel') { const pc = foCmJson_((byDate[d] || {}).price_channel); chans.forEach(c => { pc[c] = foCm50_(foNum_(price.value)); }); r.price_channel = JSON.stringify(pc); }
        if (price && (price.mode === 'net' || price.mode === 'pct')) { const pc = foCmJson_((byDate[d] || {}).price_channel); chans.forEach(c => { delete pc[c]; }); r.price_channel = Object.keys(pc).length ? JSON.stringify(pc) : ''; }
        if (has('units')) r.units = Math.round(foNum_(set.units));
        if (has('closed')) r.closed = set.closed === true || set.closed === 'yes' ? 'yes' : '';
        if (has('stop_sell')) r.stop_sell = onoff(set.stop_sell) === 'on' ? 'yes' : '';
        if (has('min_stay')) r.min_stay = Math.round(foNum_(set.min_stay));
        if (has('max_stay')) r.max_stay = Math.round(foNum_(set.max_stay)) || '';
        if (has('cta')) r.cta = onoff(set.cta) === 'on' ? 'yes' : '';
        if (has('ctd')) r.ctd = onoff(set.ctd) === 'on' ? 'yes' : '';
        if (has('note')) r.note = foClean_(set.note, 120);
        return r;
      });
      if (!preview) { foCmAriUpsert_(ari, user.email); out.saved += ari.length; }
      // 2) channel jobs
      chans.forEach(ch => {
        const st = s[ch]; if (!st || !st.enabled) { out.warnings.push(FO_CM.NAMES[ch] + ' is switched off in Settings: skipped'); return; }
        if (!foCmOwn_(villa, ch)) out.warnings.push(vname + ' has no ' + FO_CM.NAMES[ch] + ' listing yet: jobs wait until you add it');
        const job = (type, nights, extra) => foCmRanges_(nights).forEach(r => {
          const res = foCmCreate_(Object.assign({}, opts, extra || {}, { type, villa, channel: ch, date_from: r.from, date_to: r.to, old_value: r.old, new_value: r.value, lo: r.lo, hi: r.hi, mode: st.mode }), user.email, jobs);
          count(ch, res, vname + ' · ' + FO_CM.NAMES[ch] + ' ' + r.from + (r.to !== r.from ? '→' + r.to : ''));
          if (type === 'rate' && res.job) foCmPlanJobs_(villa, ch, r, r.value, Object.assign({}, opts, { mode: st.mode }), user.email, jobs).forEach(pr => count(ch, pr, vname + ' · plan'));
        });
        if (price) {
          let clamped = 0, outside = 0; const occP = ch === 'mmt' ? foCmOccProfile_(villa) : null;
          job('rate', days.map(d => {
            const n = byDate[d], c = n && n.channels[ch]; if (!c) return null;
            const mine = price.mode !== 'recommended', net = price.mode === 'net' ? foNum_(price.value) : price.mode === 'pct' ? n.rec_net * (1 + foNum_(price.value) / 100) : n.rec_net;
            const L = foCmList_(net, n.floor, n.ceiling, st, d, false), raw = price.mode === 'channel' ? foCm50_(foNum_(price.value)) : L.raw, out1 = raw < c.lo || raw > c.hi;
            if (out1 && mine) { if (x.force) outside++; else clamped++; }
            const value = out1 && mine && x.force ? raw : Math.max(c.lo, Math.min(c.hi, raw));
            return { date: d, value, old: c.live, lo: c.lo, hi: c.hi, occ: occP && occP.base_adults ? foCmOccLadder_(occP, value, null) : null };
          }).filter(Boolean));
          if (clamped) out.warnings.push(vname + ' · ' + FO_CM.NAMES[ch] + ': ' + clamped + ' night(s) kept inside your floor/ceiling (tick "send anyway" to use your price)');
          if (outside) out.warnings.push(vname + ' · ' + FO_CM.NAMES[ch] + ': ' + outside + ' night(s) outside your floor/ceiling, sent as you asked');
          const sample = days.map(d => byDate[d] && byDate[d].channels[ch] ? d : null).filter(Boolean)[0];
          if (sample) { const c = byDate[sample].channels[ch], net = price.mode === 'net' ? foNum_(price.value) : price.mode === 'pct' ? byDate[sample].rec_net * (1 + foNum_(price.value) / 100) : byDate[sample].rec_net;
            const v = price.mode === 'channel' ? foCm50_(foNum_(price.value)) : foCmList_(net, byDate[sample].floor, byDate[sample].ceiling, st, sample, !!x.force && price.mode !== 'recommended').price;
            (out.earn = out.earn || {})[villa + '|' + ch] = Object.assign(FoMetrics.otaEarn(st.earn, v, sample), { date: sample, lo: c.lo, hi: c.hi }); }
        }
        if (has('closed')) job(set.closed === true || set.closed === 'yes' ? 'close' : 'open', days.map(d => ({ date: d, value: set.closed === true || set.closed === 'yes' ? 'close' : 'open' })));
        ['stop_sell', 'cta', 'ctd'].forEach(k => { if (has(k)) job(k, days.map(d => ({ date: d, value: onoff(set[k]) }))); });
        if (has('min_stay')) job('min_stay', days.map(d => ({ date: d, value: Math.round(foNum_(set.min_stay)) })));
        if (has('max_stay')) job('max_stay', days.map(d => ({ date: d, value: Math.round(foNum_(set.max_stay)) })));
        if (has('units')) job('inventory', days.map(d => { const n = byDate[d]; return { date: d, value: Math.max(0, Math.round(foNum_(set.units)) - (n ? n.sold : 0)) }; }));
      });
    });
    out.warnings = out.warnings.filter((w, i, a) => a.indexOf(w) === i);
    if (!preview) { foAudit_(user.email, 'cm_bulk', villas.join(',') + ' ' + from + '→' + to + ' ' + Object.keys(set).join(',') + ' · ' + out.jobs + ' jobs', 'ok'); foTouch_(); }
    return { result: out };
  } finally { lock.releaseLock(); }
}

// ---------------------------------------------------------------- jobs ----------------
function foCmIdem_(j) { return [j.villa, j.channel, j.date_from, j.date_to, j.type, String(j.new_value)].concat(j.rate_plan ? [j.rate_plan] : []).concat(j.occ ? [typeof j.occ === 'string' ? j.occ : JSON.stringify(j.occ)] : []).join('|'); }
/**
 * Create one job unless the same change is already in flight. state: proposed | approved | queued (closures skip approval).
 * Returns the job or null (duplicate, out of band, unknown villa/channel).
 */
function foCmCreate_(j, user, jobs) {
  if (FO_CM.CHANNELS.indexOf(j.channel) < 0 || FO_CM.TYPES.indexOf(j.type) < 0) return { error: 'unknown channel or type' };
  if (!foDate_(j.date_from) || !foDate_(j.date_to) || j.date_to < j.date_from) return { error: 'bad dates' };
  const idem = foCmIdem_(j);
  if (jobs.some(x => x.idem_key === idem && FO_CM.OPEN.indexOf(x.state) >= 0)) return { duplicate: true };
  const outside = j.type === 'rate' && j.lo != null && (foNum_(j.new_value) < j.lo || foNum_(j.new_value) > j.hi);
  if (outside && !j.force) return { error: 'outside the floor/ceiling band ₹' + j.lo + '–₹' + j.hi, outside: true };
  if (j.type === 'rate' && !(foNum_(j.new_value) >= 500 && foNum_(j.new_value) <= 200000)) return { error: 'price must be ₹500–₹2,00,000' };
  if (j.occ) { const bad = foCmOccCheck_(typeof j.occ === 'string' ? foCmJson_(j.occ) : j.occ); if (bad) return { error: bad }; }
  if (j.type === 'min_stay' && !(foNum_(j.new_value) >= 1 && foNum_(j.new_value) <= 30)) return { error: 'minimum stay must be 1–30 nights' };
  if (j.type === 'max_stay' && !(foNum_(j.new_value) >= 0 && foNum_(j.new_value) <= 90)) return { error: 'maximum stay must be 0–90 nights' };
  if (j.type === 'inventory' && !(foNum_(j.new_value) >= 0 && foNum_(j.new_value) <= 50 && Math.round(foNum_(j.new_value)) === foNum_(j.new_value))) return { error: 'units must be a whole number 0–50' };
  if (FO_CM.ONOFF.indexOf(j.type) >= 0 && ['on', 'off'].indexOf(String(j.new_value)) < 0) return { error: j.type + ' must be on or off' };
  const now = foNow_(), rec = { job_id: foId_('CMJ'), idem_key: idem, type: j.type, villa: j.villa, channel: j.channel, date_from: j.date_from, date_to: j.date_to,
    rate_plan: j.rate_plan || '', old_value: j.old_value == null ? '' : j.old_value, new_value: j.new_value, band_lo: j.lo == null || outside ? '' : j.lo, band_hi: j.hi == null || outside ? '' : j.hi, reason: FO_CM.REASONS.indexOf(j.reason) >= 0 ? j.reason : 'manual', mode: j.mode == null ? '' : j.mode,
    occ: j.occ ? (typeof j.occ === 'string' ? j.occ : JSON.stringify(j.occ)) : '',
    state: j.state, attempts: 0, claimed_by: '', lease_until: '', failed_at: '', read_back: '', evidence_ref: '', error_code: '', message: outside ? 'Outside the floor/ceiling ₹' + j.lo + '–₹' + j.hi + ': the owner chose this price.' : (j.message || ''),
    created_by: user, created_at: now, approved_by: j.state === 'proposed' ? '' : (j.approved_by || user), approved_at: j.state === 'proposed' ? '' : now, done_at: '' };
  if (!j.dry) foAppend_('ChannelJobs', rec);
  jobs.push(rec);
  return { job: rec };
}
/** Merge consecutive nights with the same value into one job range. */
function foCmRanges_(nights) {
  const out = []; nights.sort((a, b) => a.date < b.date ? -1 : 1).forEach(n => {
    const last = out[out.length - 1];
    const occ = n.occ ? JSON.stringify(n.occ) : '';
    if (last && last.value === n.value && last.occKey === occ && FoMetrics.addDays(last.to, 1) === n.date && last.lo === n.lo && last.hi === n.hi) { last.to = n.date; last.old = last.old === n.old ? last.old : null; }
    else out.push({ from: n.date, to: n.date, value: n.value, old: n.old, lo: n.lo, hi: n.hi, occ: n.occ || null, occKey: occ });
  });
  return out;
}
/**
 * From the pricing desk: for every enabled channel and the next `days` nights, propose the list price wherever it differs from what the
 * channel shows (or last approved). Mode 0 proposes nothing; mode 2 auto-approves moves that pass every band rule.
 */
function foCmProposeFromDesk_(user, opts) {
  opts = opts || {};
  const D = foDataLoad_(), s = foCmSettings_(), cfg = FoDesk.settings(D), villas = opts.villa ? [opts.villa] : cfg.properties.filter(v => FO_CM.CHANNELS.some(c => foCmOwn_(v, c)) || opts.allVillas);
  const jobs = foRows_('ChannelJobs'), out = { proposed: 0, auto: 0, duplicates: 0, skipped: 0 }, today = foToday_();
  const autoToday = {}; jobs.filter(j => j.approved_by === 'auto-band' && String(j.approved_at).slice(0, 10) === today).forEach(j => { for (let d = j.date_from; d <= j.date_to; d = FoMetrics.addDays(d, 1)) autoToday[j.villa + '|' + j.channel + '|' + d] = 1; });
  const recentBooking = {}; (D.bookings || []).filter(x => x.status !== 'cancelled' && x.status !== 'void' && Date.now() - Date.parse(x.created_at || x.synced_at || 0) < 864e5).forEach(x => { for (let d = x.checkin; d < x.checkout; d = FoMetrics.addDays(d, 1)) recentBooking[x.property_id + '|' + d] = 1; });
  villas.forEach(villa => {
    const desk = foCmDesk_(D, villa, opts.days || 30); if (!desk) return;
    FO_CM.CHANNELS.forEach(ch => {
      const st = s[ch]; if (!st || !st.enabled || st.mode === 0) return;
      const nights = desk.filter(n => !n.booked && !n.blocked && !n.ari.closed && !n.ari.stop_sell && n.channels[ch] && n.channels[ch].from !== 'schedule').map(n => { const c = n.channels[ch], ref = c.live != null ? c.live : c.last; return ref === c.list ? null : { date: n.date, value: c.list, old: ref, lo: c.lo, hi: c.hi, occ: c.occ, force: c.from === 'manual' }; }).filter(Boolean);
      // an older proposal still waiting for approval is replaced when its nights now get a different price
      const nv = {}; nights.forEach(n => { nv[n.date] = n.value; });
      jobs.filter(j => j.villa === villa && j.channel === ch && j.type === 'rate' && j.reason === 'pricing' && j.state === 'proposed' && !j.rate_plan).forEach(j => {
        for (let d = j.date_from; d <= j.date_to; d = FoMetrics.addDays(d, 1)) if (nv[d] === undefined || String(nv[d]) === String(j.new_value)) return;
        j.state = 'cancelled'; j.message = 'Replaced by a newer price proposal.'; const r = j._row; delete j._row; foUpdate_('ChannelJobs', r, j); j._row = r; out.replaced = (out.replaced || 0) + 1;
      });
      foCmRanges_(nights).forEach(r => {
        let auto = st.mode === 2 && r.old != null && Math.abs(r.value - r.old) / r.old <= FO_CM.BAND;
        for (let d = r.from; auto && d <= r.to; d = FoMetrics.addDays(d, 1)) if (autoToday[villa + '|' + ch + '|' + d] || recentBooking[villa + '|' + d]) auto = false;
        const res = foCmCreate_({ type: 'rate', villa, channel: ch, date_from: r.from, date_to: r.to, old_value: r.old, new_value: r.value, lo: r.lo, hi: r.hi, reason: 'pricing', mode: st.mode, occ: r.occ, force: true,
          state: auto ? 'queued' : 'proposed', approved_by: auto ? 'auto-band' : '' }, user, jobs);
        if (res.job) foCmPlanJobs_(villa, ch, r, r.value, { reason: 'pricing', mode: st.mode, state: auto ? 'queued' : 'proposed', approved_by: auto ? 'auto-band' : '' }, user, jobs);
        if (res.duplicate) out.duplicates++; else if (res.error) out.skipped++; else if (auto) { out.auto++; for (let d = r.from; d <= r.to; d = FoMetrics.addDays(d, 1)) autoToday[villa + '|' + ch + '|' + d] = 1; } else out.proposed++;
      });
    });
  });
  foTouch_(); return out;
}
/** Portal: propose from the desk, or a manual change ("₹4,500 on all channels for these nights"). */
function foCmJobsPropose_(b, user) {
  if (!b.manual) return { result: foCmProposeFromDesk_(user.email, { villa: b.villa || '', days: Math.min(FO_CM.HORIZON, foNum_(b.days) || 30) }) };
  const m = b.manual, picked = Array.isArray(m.dates) ? m.dates.map(foDate_).filter(Boolean).sort().slice(0, FO_CM.HORIZON) : null;   // tapped nights (any order, gaps allowed)
  if (picked && picked.length) { m.from = picked[0]; m.to = picked[picked.length - 1]; }
  const from = foDate_(m.from), to = foDate_(m.to || m.from), type = String(m.type || 'rate'), chans = (Array.isArray(m.channels) && m.channels.length ? m.channels : FO_CM.CHANNELS).filter(c => FO_CM.CHANNELS.indexOf(c) >= 0);
  if (!foRows_('Properties').some(p => p.property_id === m.villa)) return { ok: false, error: 'Choose a villa.' };
  if (!from || !to || to < from) return { ok: false, error: 'Choose the nights.' };
  const days = []; for (let d = from; d <= to; d = FoMetrics.addDays(d, 1)) { const wd = new Date(d + 'T00:00:00Z').getUTCDay(); if ((!picked || picked.indexOf(d) >= 0) && (!Array.isArray(m.weekdays) || !m.weekdays.length || m.weekdays.indexOf(wd) >= 0)) days.push(d); }
  if (!days.length) return { ok: false, error: 'No nights match those weekdays.' };
  if (type === 'rate' && !(foNum_(m.value) >= 500 && foNum_(m.value) <= 200000)) return { ok: false, error: 'Enter a price between ₹500 and ₹2,00,000.' };
  const D = foDataLoad_(), s = foCmSettings_(), jobs = foRows_('ChannelJobs'), out = { created: [], errors: [], outside: [], earn: {}, preview: !!b.preview };
  const desk = type === 'rate' ? foCmDesk_(D, m.villa, Math.max(1, Math.round((Date.parse(to) - Date.parse(foToday_())) / 864e5) + 1)) : null;
  const occP = type === 'rate' ? foCmOccProfile_(m.villa) : null, perNight = {};
  chans.forEach(ch => {
    const st = s[ch]; if (!st) return;
    const nights = days.map(d => {
      if (type !== 'rate') return { date: d, value: ['min_stay', 'max_stay', 'inventory'].indexOf(type) >= 0 ? Math.round(foNum_(m.value)) : FO_CM.ONOFF.indexOf(type) >= 0 ? (m.value === false || m.value === 'off' ? 'off' : 'on') : type, old: null, lo: null, hi: null };
      const n = desk && desk.find(x => x.date === d), c = n && n.channels[ch];
      // the owner types the NET price (what AP Villas keeps after every OTA cut) or the price guests see on the channel; the owner's price is not clamped
      const value = m.basis === 'channel' ? foCm50_(foNum_(m.value)) : n ? foCmList_(foNum_(m.value), n.floor, n.ceiling, st, d, true).price : foCm50_(FoMetrics.priceForKeep(st.earn, foNum_(m.value), d));
      const occ = ch === 'mmt' && occP.base_adults ? foCmOccLadder_(occP, value, null) : null;
      (perNight[d] = perNight[d] || {})[ch] = value;
      if (c && (value < c.lo || value > c.hi)) out.outside.push(FO_CM.NAMES[ch] + ' ' + d + ' ₹' + value + ' (band ₹' + c.lo + '–₹' + c.hi + ')');
      return { date: d, value, old: c ? (c.live != null ? c.live : c.last) : null, lo: c ? c.lo : null, hi: c ? c.hi : null, occ };
    });
    if (type === 'rate' && nights.length) { const e = FoMetrics.otaEarn(st.earn, nights[0].value, nights[0].date); out.earn[ch] = Object.assign(e, { nights: nights.length, total_keep: nights.reduce((a, x) => a + foCmKeep_(st, x.value, x.date), 0) }); }
    if (b.preview) return;
    foCmRanges_(nights).forEach(r => {
      const res = foCmCreate_({ type, villa: m.villa, channel: ch, date_from: r.from, date_to: r.to, old_value: r.old, new_value: r.value, lo: r.lo, hi: r.hi, occ: r.occ, force: !!m.force, reason: 'manual', mode: st.mode, state: b.approve ? 'queued' : 'proposed', approved_by: b.approve ? user.email : '' }, user.email, jobs);
      if (res.job) out.created.push(res.job.job_id); else out.errors.push(FO_CM.NAMES[ch] + ' ' + r.from + (r.to !== r.from ? '→' + r.to : '') + ': ' + (res.duplicate ? 'already queued' : res.outside ? res.error + ' (tick "send anyway" to use your price)' : res.error));
    });
  });
  if (b.preview) return { result: out };
  // the owner's price becomes the night's price, so the daily desk proposal does not undo it
  if (type === 'rate' && out.created.length) {
    const have = foCmAri_(m.villa), every = FO_CM.CHANNELS.every(c => chans.indexOf(c) >= 0 && s[c]);
    const ari = days.map(d => {
      const r = { villa: m.villa, date: d }, pc = foCmJson_((have[d] || {}).price_channel);
      if (m.basis !== 'channel' && every) { r.price_net = foCm50_(foNum_(m.value)); chans.forEach(c => { delete pc[c]; }); }
      else Object.keys(perNight[d] || {}).forEach(c => { pc[c] = perNight[d][c]; });
      r.price_channel = Object.keys(pc).length ? JSON.stringify(pc) : '';
      return r;
    });
    foCmAriUpsert_(ari, user.email);
  }
  foAudit_(user.email, 'cm_jobs_manual', m.villa + ' ' + type + ' ' + from + '→' + to + ' ' + out.created.length + ' jobs', 'ok'); foTouch_();
  return { result: out };
}
/** Approve one or many proposed jobs, or "all within band" (every proposed rate inside its floor/ceiling). */
function foCmJobsApprove_(b, user) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const rows = foRows_('ChannelJobs').filter(j => j.state === 'proposed'), ids = Array.isArray(b.job_ids) ? b.job_ids : (b.job_id ? [b.job_id] : []);
    const pick = b.all_within_band ? rows.filter(j => j.type !== 'rate' || (j.band_lo === '' || (foNum_(j.new_value) >= foNum_(j.band_lo) && foNum_(j.new_value) <= foNum_(j.band_hi)))) : rows.filter(j => ids.indexOf(j.job_id) >= 0);
    let n = 0; const now = foNow_();
    pick.forEach(j => {
      if (j.type === 'rate' && j.band_lo !== '' && (foNum_(j.new_value) < foNum_(j.band_lo) || foNum_(j.new_value) > foNum_(j.band_hi))) return;   // never outside the band, even if asked
      j.state = 'queued'; j.approved_by = user.email; j.approved_at = now; const r = j._row; delete j._row; foUpdate_('ChannelJobs', r, j); n++;
    });
    foAudit_(user.email, 'cm_jobs_approve', n + ' jobs', 'ok'); foTouch_();
    return { result: { approved: n } };
  } finally { lock.releaseLock(); }
}
function foCmJobsSet_(b, user, allowed, next) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const ids = Array.isArray(b.job_ids) ? b.job_ids : [b.job_id], rows = foRows_('ChannelJobs').filter(j => ids.indexOf(j.job_id) >= 0); let n = 0;
    rows.forEach(j => { if (allowed.indexOf(j.state) < 0) return; j.state = next; if (next === 'queued') { j.attempts = 0; j.error_code = ''; j.message = ''; j.claimed_by = ''; j.lease_until = ''; } const r = j._row; delete j._row; foUpdate_('ChannelJobs', r, j); n++; });
    foAudit_(user.email, 'cm_jobs_' + next, n + ' jobs', 'ok'); foTouch_();
    return { result: { changed: n } };
  } finally { lock.releaseLock(); }
}
const foCmJobsCancel_ = (b, u) => foCmJobsSet_(b, u, ['proposed', 'approved', 'queued', 'failed', 'needs_human'], b.reject ? 'rejected' : 'cancelled');
const foCmJobsRetry_ = (b, u) => foCmJobsSet_(b, u, ['failed', 'needs_human'], 'queued');

// ---------------------------------------------------------------- phone assist (backup while no agent machine is online) ----------------
/** The agent is online when its last heartbeat is under 15 minutes old. */
function foCmAgentOnline_() { const hb = foCmHeartbeatGet_(); return !!(hb && Date.now() - Date.parse(hb.at) < 15 * 60000); }
/**
 * The owner made the change by hand in the extranet (phone assist): the job is done on the owner's word (read_back "owner confirmed").
 * Jobs an online agent is running right now are left alone.
 */
function foCmJobsManualDone_(b, user) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const ids = Array.isArray(b.job_ids) ? b.job_ids : [b.job_id], now = foNow_(); let n = 0;
    foRows_('ChannelJobs').filter(j => ids.indexOf(j.job_id) >= 0).forEach(j => {
      const leased = (j.state === 'running' || j.state === 'verifying') && j.lease_until && Date.parse(j.lease_until) > Date.now();
      if (leased || ['proposed', 'approved', 'queued', 'failed', 'needs_human', 'running', 'verifying'].indexOf(j.state) < 0) return;
      j.state = 'done'; j.read_back = 'owner confirmed'; j.claimed_by = 'owner'; j.lease_until = ''; j.error_code = ''; j.done_at = now; if (!j.approved_at) { j.approved_by = user.email; j.approved_at = now; }
      j.message = ('Set by hand in the extranet by ' + user.email + (b.note ? ': ' + foClean_(b.note, 120) : '')).slice(0, 300);
      const r = j._row; delete j._row; foUpdate_('ChannelJobs', r, j); foCmStateFromJob_(j); n++;
    });
    foAudit_(user.email, 'cm_jobs_manual_done', n + ' jobs', 'ok'); foTouch_();
    return { result: { done: n } };
  } finally { lock.releaseLock(); }
}
/** Phone deep link to the right extranet page for a villa on a channel (Airbnb opens its app on a phone). */
function foCmExtranetLink_(villa, ch) {
  const l = foCmOwn_(villa, ch); if (!l) return '';
  if (ch === 'airbnb') return 'https://www.airbnb.co.in/multicalendar/' + (l.extranet_property_id || l.platform_listing_id);
  if (ch === 'booking') return l.extranet_property_id ? 'https://admin.booking.com/hotel/hoteladmin/extranet_ng/manage/calendar/index.html?hotel_id=' + encodeURIComponent(l.extranet_property_id) : 'https://admin.booking.com/';
  return 'https://in.goibibo.com/extranet/';
}
/**
 * While no agent is online: email the owner every NEW booking-driven closure at once (double-booking risk), and once a day a list of the
 * other changes waiting. Each job is emailed once.
 */
function foCmAssistAlert_() {
  const manual = foCmManualChannels_(); if (!manual.length) return 'agent online';
  const p = PropertiesService.getScriptProperties(), sent = JSON.parse(p.getProperty('FO_CM_ASSIST_SENT') || '[]'), props = {}; foRows_('Properties').forEach(x => { props[x.property_id] = x.name; });
  const waiting = foRows_('ChannelJobs').filter(j => ['approved', 'queued', 'failed', 'needs_human'].indexOf(j.state) >= 0 && manual.indexOf(j.channel) >= 0);
  const urgent = waiting.filter(j => j.reason === 'booking_elsewhere' && sent.indexOf(j.job_id) < 0);
  const today = foToday_(), daily = p.getProperty('FO_CM_ASSIST_DAY') !== today && Number(Utilities.formatDate(new Date(), FO.TZ, 'H')) >= 8 && waiting.length;
  if (!urgent.length && !daily) return 'nothing new';
  const line = j => '• ' + (props[j.villa] || j.villa) + ' on ' + FO_CM.NAMES[j.channel] + ': ' + (j.type === 'rate' ? 'set ₹' + foNum_(j.new_value).toLocaleString('en-IN') + (j.rate_plan ? ' (rate plan ' + j.rate_plan + ')' : '') : FO_CM.LABEL[j.type] + (['min_stay', 'max_stay'].indexOf(j.type) >= 0 ? ' ' + j.new_value + ' nights' : j.type === 'inventory' ? ' ' + j.new_value : FO_CM.ONOFF.indexOf(j.type) >= 0 ? ' ' + j.new_value.toUpperCase() : '')) +
    ' for ' + j.date_from + (j.date_to !== j.date_from ? ' → ' + j.date_to : '') + '\n  ' + foCmExtranetLink_(j.villa, j.channel);
  const body = (urgent.length ? 'A booking came in. Close these nights now to avoid a double booking:\n\n' + urgent.map(line).join('\n') + '\n\n' : '') +
    (daily ? (foCmAgentOnline_() ? 'Changes waiting for you on ' + manual.map(c => FO_CM.NAMES[c]).join(', ') + ' (the channel agent cannot reach ' + (manual.length > 1 ? 'these channels' : 'this channel') + ' right now, so these are done by hand):\n\n' : 'Changes waiting for you (no channel agent is running, so these are done by hand):\n\n') + waiting.filter(j => urgent.indexOf(j) < 0).slice(0, 40).map(line).join('\n') + '\n\n' : '') +
    'After changing it in the extranet, tap "Done" in Channel Manager → Today: https://www.apvillasandresorts.in/founder/#/channels';
  try { MailApp.sendEmail({ to: foDeskRecipient_(), subject: urgent.length ? 'AP Channel Manager · close ' + urgent.length + ' night range' + (urgent.length > 1 ? 's' : '') + ' now (booking elsewhere)' : 'AP Channel Manager · ' + waiting.length + ' changes to make today', body }); } catch (e) { return 'mail failed'; }
  p.setProperty('FO_CM_ASSIST_SENT', JSON.stringify(sent.concat(urgent.map(j => j.job_id)).slice(-400)));
  if (daily) p.setProperty('FO_CM_ASSIST_DAY', today);
  return urgent.length + ' urgent, daily ' + (daily ? 'sent' : 'no');
}

// ---------------------------------------------------------------- availability sync (bookings anywhere → close everywhere) ----------------
/**
 * Every confirmed/tentative booking or owner block in the ledger closes those nights on the villa's other channels, at once,
 * without approval (reason booking_elsewhere). A cancellation proposes re-opening (owner approves). Idempotent: run hourly and on every
 * reservation report.
 */
function foCmTaken_(D, today, end) {
  const taken = {}, multi = {};   // villa|night → source channel ('' for direct/blocks); villa|night → units left on multi-unit villas
  (D.bookings || []).forEach(b => { if (['confirmed', 'tentative'].indexOf(b.status) < 0 || !b.property_id) return; for (let d = b.checkin; d < b.checkout; d = FoMetrics.addDays(d, 1)) if (d >= today && d < end) taken[b.property_id + '|' + d] = FoCmChannelOf_(b.channel); });
  (D.blocks || []).forEach(b => { for (let d = b.start; d < b.end; d = FoMetrics.addDays(d, 1)) if (d >= today && d < end) taken[b.property_id + '|' + d] = ''; });
  const villas = (D.properties || []).map(p => p.property_id);
  // multi-unit villas (more than 1 unit to sell): every channel gets the number of units LEFT instead of open/close
  const blocked = {}; (D.blocks || []).forEach(b => { for (let d = b.start; d < b.end; d = FoMetrics.addDays(d, 1)) blocked[b.property_id + '|' + d] = 1; });
  villas.forEach(villa => {
    const ari = foCmAri_(villa), base = foCmUnits_(villa), sold = foCmSold_(D, villa);
    for (let d = today; d < end; d = FoMetrics.addDays(d, 1)) {
      const a = ari[d] || {}, cap = foHasNum_(a.units) ? foNum_(a.units) : base;
      if (cap > 1) multi[villa + '|' + d] = blocked[villa + '|' + d] ? 0 : Math.max(0, cap - (sold[d] || 0));
      else if (cap <= 0 && taken[villa + '|' + d] === undefined) taken[villa + '|' + d] = '';   // owner set 0 units: closed everywhere
    }
  });
  return { taken, multi, villas };
}
function foCmSyncAvailability_(actor) {
  if (!foCmAutoRooms_()) return { closed: 0, reopen: 0, inventory: 0, held: true };
  const D = foDataLoad_(), jobs = foRows_('ChannelJobs'), today = foToday_(), end = FoMetrics.addDays(today, FO_CM.HORIZON), out = { closed: 0, reopen: 0 }, { taken, multi, villas } = foCmTaken_(D, today, end);
  const closedBy = {}; jobs.filter(j => j.type === 'close' && j.state !== 'rejected' && j.state !== 'cancelled').forEach(j => { for (let d = j.date_from; d <= j.date_to; d = FoMetrics.addDays(d, 1)) closedBy[j.villa + '|' + j.channel + '|' + d] = j; });
  const opened = {}; jobs.filter(j => j.type === 'open' && j.state !== 'rejected' && j.state !== 'cancelled').forEach(j => { for (let d = j.date_from; d <= j.date_to; d = FoMetrics.addDays(d, 1)) opened[j.villa + '|' + j.channel + '|' + d] = j.created_at; });
  const lastInv = {}; jobs.filter(j => j.type === 'inventory' && ['rejected', 'cancelled', 'failed', 'needs_human'].indexOf(j.state) < 0).sort((a, b) => a.created_at < b.created_at ? -1 : 1)
    .forEach(j => { for (let d = j.date_from; d <= j.date_to; d = FoMetrics.addDays(d, 1)) lastInv[j.villa + '|' + j.channel + '|' + d] = foNum_(j.new_value); });
  out.inventory = 0;
  villas.forEach(villa => FO_CM.CHANNELS.forEach(ch => {
    if (!foCmOwn_(villa, ch)) return;
    const inv = [];
    for (let d = today; d < end; d = FoMetrics.addDays(d, 1)) { const left = multi[villa + '|' + d]; if (left !== undefined && lastInv[villa + '|' + ch + '|' + d] !== left) inv.push({ date: d, value: left }); }
    foCmRanges_(inv).forEach(r => { const res = foCmCreate_({ type: 'inventory', villa, channel: ch, date_from: r.from, date_to: r.to, new_value: r.value, reason: 'booking_elsewhere', state: 'queued', approved_by: 'availability-sync' }, actor, jobs); if (res.job) out.inventory++; });
  }));
  villas.forEach(villa => FO_CM.CHANNELS.forEach(ch => {
    if (!foCmOwn_(villa, ch)) return;
    const need = [], reopen = [];
    for (let d = today; d < end; d = FoMetrics.addDays(d, 1)) {
      const k = villa + '|' + d, ck = villa + '|' + ch + '|' + d, src = taken[k];
      if (multi[k] !== undefined) continue;   // handled by units left above
      if (src !== undefined && src !== ch && !closedBy[ck]) need.push({ date: d, value: 'close', old: null, lo: null, hi: null });
      // a closure we made earlier whose booking is gone (cancelled/void) → propose re-opening, unless already re-opened after it
      if (src === undefined && closedBy[ck] && closedBy[ck].reason === 'booking_elsewhere' && !(opened[ck] && opened[ck] > closedBy[ck].created_at)) reopen.push({ date: d, value: 'open', old: null, lo: null, hi: null });
    }
    foCmRanges_(need).forEach(r => { const res = foCmCreate_({ type: 'close', villa, channel: ch, date_from: r.from, date_to: r.to, new_value: 'close', reason: 'booking_elsewhere', state: 'queued', approved_by: 'availability-sync' }, actor, jobs); if (res.job) out.closed++; });
    foCmRanges_(reopen).forEach(r => { const res = foCmCreate_({ type: 'open', villa, channel: ch, date_from: r.from, date_to: r.to, new_value: 'open', reason: 'manual', state: 'proposed' }, actor, jobs); if (res.job) out.reopen++; });
  }));
  if (out.closed || out.reopen || out.inventory) { foTouch_(); if (out.closed || out.inventory) out.assist = foCmAssistAlert_(); }
  return out;
}
function FoCmChannelOf_(ledgerChannel) { const c = String(ledgerChannel || '').toLowerCase(); return /airbnb/.test(c) ? 'airbnb' : /booking\.com/.test(c) ? 'booking' : /makemytrip|goibibo|mmt/.test(c) ? 'mmt' : ''; }

// ---------------------------------------------------------------- agent key & API ----------------
function foCmAgentKeyCreate_(b, user) {
  const key = 'apa_' + foRandom_() + foRandom_(), p = PropertiesService.getScriptProperties();
  p.setProperty('FO_AGENT_KEY', foHmac_('agent:' + key)); p.setProperty('FO_AGENT_META', JSON.stringify({ created_at: foNow_(), created_by: user.email }));
  foAudit_(user.email, 'agent_key_created', 'previous agent key (if any) revoked', 'ok');
  return { key, note: 'Shown once. Put it in the agent machine\'s .env (FOUNDER_OS_AGENT_KEY); never in a repo or a GitHub secret.' };
}
function foCmAgentKeyRevoke_(b, user) { const p = PropertiesService.getScriptProperties(); p.deleteProperty('FO_AGENT_KEY'); p.deleteProperty('FO_AGENT_META'); foAudit_(user.email, 'agent_key_revoked', '', 'ok'); return {}; }
const FO_AGENT_ROUTES = {
  'agent.pull': b => foCmPull_(b), 'agent.report': b => foCmReport_(b), 'agent.state': b => foCmState_(b), 'agent.reservations': b => foCmReservations_(b),
  'agent.observations': b => foCmObservations_(b), 'agent.evidence': b => foCmEvidence_(b), 'agent.heartbeat': b => foCmHeartbeat_(b),
};
/** Entry point for requests carrying agent_key (FoCore.gs foApi_). The agent can reach only FO_AGENT_ROUTES. */
function foAgentApi_(b) {
  const p = PropertiesService.getScriptProperties(), stored = p.getProperty('FO_AGENT_KEY');
  if (foKeyLocked_('agent')) return { ok: false, auth: false, error: 'Agent key not accepted.' };
  if (!stored || String(b.agent_key).length < 40 || !foSafeEqual_(foHmac_('agent:' + b.agent_key), stored)) { foKeyFail_('agent', 'bad agent key'); return { ok: false, auth: false, error: 'Agent key not accepted.' }; }
  if (foCounter_('FO_AGENT_CALLS', 3600) > 900) return { ok: false, error: 'Too many agent calls this hour.' };
  const fn = FO_AGENT_ROUTES[String(b.action || '')]; if (!fn) return { ok: false, error: 'Not allowed for the agent.' };
  const out = fn(b) || {}; foFlush_(); if (out.ok === undefined) out.ok = true; return out;
}
const foCmSessionPause_ = why => FO_CM.SESSION.some(c => String(why || '') === 'agent stopped: ' + c);
/** Why a channel is paused, for the agent's keep-alive: session (waiting for a sign-in), recipe (page changed), block (CAPTCHA, warning), owner. */
const foCmPauseKind_ = (paused, why) => (!paused ? '' : foCmSessionPause_(why) ? 'session' : /^recipe break/.test(String(why || '')) ? 'recipe' : /^agent stopped:/.test(String(why || '')) ? 'block' : 'owner');
function foCmSwitches_() {
  const s = foCmSettings_(), ch = {}; Object.keys(s).forEach(k => { ch[k] = { enabled: s[k].enabled, mode: s[k].mode, dryRun: s[k].dryRun, paused: s[k].paused, session_pause: foCmSessionPause_(s[k].pause_reason), pause_kind: foCmPauseKind_(s[k].paused, s[k].pause_reason) }; });
  return { global: foCmGlobalPaused_(), channels: ch };
}
/**
 * agent.pull: switches, jobs to run (claimed with a 10-minute lease; booking closures first), reads due, public listings to watch.
 * Housekeeping happens here too: expired leases fail, failed jobs retry once after 10 minutes, then need a human.
 */
function foCmPull_(b) {
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    const sw = foCmSwitches_(), s = foCmSettings_(), now = Date.now(), nowIso = foNow_(), agent = foClean_(b.agent_id, 40) || 'agent';
    const all = foRows_('ChannelJobs'), save = j => { const r = j._row; delete j._row; foUpdate_('ChannelJobs', r, j); j._row = r; };
    all.forEach(j => {
      if ((j.state === 'running' || j.state === 'verifying') && j.lease_until && Date.parse(j.lease_until) < now) { j.state = 'failed'; j.error_code = 'lease_expired'; j.failed_at = nowIso; save(j); }
      if (j.state === 'failed' && j.failed_at && now - Date.parse(j.failed_at) >= FO_CM.RETRY_MIN * 60000) { if (foNum_(j.attempts) < 2) { j.state = 'queued'; j.claimed_by = ''; } else { j.state = 'needs_human'; foCmAlert_('needs_human', j); } save(j); }
    });
    const out = { switches: sw, jobs: [], reads: [], res_reads: [], listings: {}, watch: [], server_time: nowIso };
    if (sw.global) return out;
    const live = ch => s[ch] && s[ch].enabled && !s[ch].paused;
    const only = Array.isArray(b.only) ? b.only.map(String) : null;   // a locked agent names the jobs it may take (usually none), so held jobs are never claimed and never time out
    const ready = all.filter(j => j.state === 'queued' && live(j.channel) && foCmMayRun_(j, s) && (!only || only.indexOf(j.job_id) >= 0))
      .sort((a, c) => (a.reason === 'booking_elsewhere' ? 0 : 1) - (c.reason === 'booking_elsewhere' ? 0 : 1) || (a.type === 'rate' && c.type === 'rate' && a.villa === c.villa && a.channel === c.channel && a.date_from <= c.date_to && c.date_from <= a.date_to ? (String(a.created_at) < String(c.created_at) ? -1 : String(a.created_at) > String(c.created_at) ? 1 : 0) : 0) || (a.date_from < c.date_from ? -1 : 1)).slice(0, FO_CM.PULL_MAX);   // overlapping prices: oldest first, so the newest is what stays
    const lease = new Date(now + FO_CM.LEASE_MIN * 60000).toISOString();
    ready.forEach(j => {
      const own = foCmOwn_(j.villa, j.channel);
      if (!own) { j.state = 'needs_human'; j.error_code = 'no_listing'; j.message = 'No own listing registered for this villa on ' + FO_CM.NAMES[j.channel]; save(j); return; }
      j.state = 'running'; j.claimed_by = agent; j.lease_until = lease; j.attempts = foNum_(j.attempts) + 1; save(j);
      out.jobs.push({ job_id: j.job_id, type: j.type, villa: j.villa, channel: j.channel, date_from: j.date_from, date_to: j.date_to, new_value: j.new_value, old_value: j.old_value,
        band: j.type === 'rate' && j.band_lo !== '' ? { lo: foNum_(j.band_lo), hi: foNum_(j.band_hi) } : null, dry_run: s[j.channel].dryRun, reason: j.reason, occ: j.occ ? foCmJson_(j.occ) : null, owner_price: j.type === 'rate' && j.band_lo === '',
        rate_plan: j.rate_plan || '', rate_plan_ext: j.rate_plan ? (() => { const p = foRows_('RatePlans').find(x => x.plan_id === j.rate_plan); try { return (JSON.parse((p && p.ext_ids) || '{}'))[j.channel] || ''; } catch (e) { return ''; } })() : '',
        listing: { platform: own.platform, extranet_property_id: own.extranet_property_id, extranet_room_id: own.extranet_room_id, url: own.url_clean } });
    });
    // reads: each enabled channel's own listings every 3 hours (or when the agent asks), the full 400 days once a day, reservations every 5 minutes
    const props = PropertiesService.getScriptProperties(), stamps = k => { try { return JSON.parse(props.getProperty(k) || '{}'); } catch (e) { return {}; } }, full = stamps('FO_CM_FULL'), resAt = stamps('FO_CM_RES_AT'), today = foToday_();
    const lastRead = {}; foRows_('ChannelState').forEach(r => { const k = r.channel + '|' + r.villa; if (!lastRead[k] || r.read_at > lastRead[k]) lastRead[k] = r.read_at; });
    foRows_('Listings').filter(r => r.role === 'own' && r.status === 'active').forEach(r => {
      const ch = r.platform === 'goibibo' ? 'mmt' : r.platform, listing = { platform: r.platform, extranet_property_id: r.extranet_property_id, extranet_room_id: r.extranet_room_id, url: r.url_clean };
      if (s[ch] && s[ch].enabled && !out.listings[ch]) out.listings[ch] = listing;   // a paused channel still needs its session checked
      if (!s[ch] || !s[ch].enabled || s[ch].paused) return;
      const k = ch + '|' + r.villa, isFull = full[k] !== today;
      if (now - (resAt[k] || 0) >= FO_CM.RES_EVERY_MIN * 60000 - 15000 && !out.res_reads.some(x => x.channel === ch && x.villa === r.villa)) { resAt[k] = now; out.res_reads.push({ channel: ch, villa: r.villa, listing }); }
      if (!isFull && !b.force_reads && lastRead[k] && now - Date.parse(lastRead[k]) < FO_CM.READ_EVERY_H * 3600000) return;
      if (out.reads.some(x => x.channel === ch && x.villa === r.villa)) return;
      if (isFull) full[k] = today;
      out.reads.push({ channel: ch, villa: r.villa, from: today, to: FoMetrics.addDays(today, (isFull ? FO_CM.FULL_DAYS : FO_CM.HORIZON) - 1), full: isFull, listing });
    });
    if (out.res_reads.length) props.setProperty('FO_CM_RES_AT', JSON.stringify(resAt));
    if (out.reads.some(x => x.full)) props.setProperty('FO_CM_FULL', JSON.stringify(full));
    // public listing watch (own + competitors) on schedule: what guests see, for parity and the market engines
    const lastObs = {}; foRows_('MarketRates').forEach(r => { if (r.listing_id && (!lastObs[r.listing_id] || r.observed_at > lastObs[r.listing_id])) lastObs[r.listing_id] = r.observed_at; });
    foRows_('Listings').filter(r => r.status === 'active').forEach(r => {
      const due = !lastObs[r.listing_id] || now - Date.parse(String(lastObs[r.listing_id]).slice(0, 10) + 'T00:00:00Z') >= (r.schedule === 'weekly' ? 7 : 1) * 864e5;
      if (due && out.watch.length < 40) out.watch.push({ listing_id: r.listing_id, url: r.url_clean, platform: r.platform, role: r.role, grid: { nights: [0, 1, 6, 13, 27].map(n => FoMetrics.addDays(foToday_(), n)), adults: foNum_(r.sleeps) >= 6 ? 6 : 4 } });
    });
    foTouch_();
    return out;
  } finally { lock.releaseLock(); }
}
/**
 * agent.report { job_id, result: done|failed|blocked|dry_run, read_back, error_code, message }.
 * done needs the read-back to equal the new value; anything else is a failure. blocked (login, OTP, CAPTCHA, unusual activity,
 * unknown screen) pauses the channel and asks the owner; nothing is retried around a block.
 */
function foCmReport_(b) {
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    const j = foRows_('ChannelJobs').find(x => x.job_id === b.job_id); if (!j) return { ok: false, error: 'Unknown job.' };
    if (['running', 'verifying'].indexOf(j.state) < 0) return { ok: false, error: 'Job is ' + j.state + ', not running.' };
    if (b.agent_id && j.claimed_by && foClean_(b.agent_id, 40) !== j.claimed_by) return { ok: false, error: 'Job is leased to another agent.' };
    let blank = false;
    const now = foNow_(), result = String(b.result || ''); j.error_code = ''; j.message = foClean_(b.message, 300); j.evidence_ref = foClean_(b.evidence_ref, 80) || j.evidence_ref;
    if (result === 'done' || result === 'dry_run') {
      const rb = String(b.read_back == null ? '' : b.read_back).trim(), want = String(j.new_value), match = FO_CM.NUM.indexOf(j.type) >= 0 ? foHasNum_(rb) && Math.abs(foNum_(rb) - foNum_(want)) < 1 : rb.toLowerCase() === want.toLowerCase();
      if (result === 'dry_run') { j.state = 'done'; j.read_back = 'dry_run'; j.done_at = now; j.message = 'Dry run: form filled and photographed, not submitted. ' + j.message; }
      else if (match) {
        j.state = 'done'; j.read_back = rb; j.done_at = now; const occOk = !j.occ || b.occ_written === true; foCmStateFromJob_(j, occOk);
        if (!occOk) { j.message = ('Base price saved. Per-adult prices still to set by hand: ' + foCmOccText_(foCmJson_(j.occ)) + '. ' + j.message).slice(0, 300); foCmOccTask_(j); }
      }
      else { j.state = 'failed'; j.read_back = rb; j.error_code = 'readback_mismatch'; j.failed_at = now; j.message = 'Wrote ' + want + ', channel shows ' + (rb || 'nothing'); blank = !rb; }
    } else if (result === 'blocked') {
      const code = FO_CM.STOPS.indexOf(b.error_code) >= 0 ? b.error_code : 'unknown_screen';
      j.state = 'needs_human'; j.error_code = code; j.claimed_by = ''; j.lease_until = '';
      if (FO_CM.BREAKS.indexOf(code) >= 0) foCmRecipeBreak_(j.channel, 'the page no longer matches during a ' + FO_CM.LABEL[j.type].toLowerCase() + ' change');
      else if (FO_CM.SESSION.indexOf(code) >= 0) { foCmPauseChannel_(j.channel, code); const P = PropertiesService.getScriptProperties(), bad = foCmJson_(P.getProperty('FO_CM_SESSION_BAD')); foCmLapseAlert_(bad, j.channel, code); P.setProperty('FO_CM_SESSION_BAD', JSON.stringify(bad)); }
      else { foCmPauseChannel_(j.channel, code); foCmAlert_('blocked', j); }
      // other jobs this agent holds for the paused channel were never attempted past the block: back to the queue, attempt not counted
      foRows_('ChannelJobs').filter(x => x.job_id !== j.job_id && x.channel === j.channel && (x.state === 'running' || x.state === 'verifying')).forEach(x => {
        x.state = 'queued'; x.claimed_by = ''; x.lease_until = ''; x.attempts = Math.max(0, foNum_(x.attempts) - 1); const xr = x._row; delete x._row; foUpdate_('ChannelJobs', xr, x); });
    } else if (result === 'verifying') { j.state = 'verifying'; j.lease_until = new Date(Date.now() + FO_CM.LEASE_MIN * 60000).toISOString(); }
    else { j.state = 'failed'; j.error_code = foClean_(b.error_code, 40) || 'failed'; j.failed_at = now; }
    const r = j._row; delete j._row; foUpdate_('ChannelJobs', r, j); foTouch_();
    // two saves in a day that show nothing when read back: the save or the read page changed, so writing blind must stop
    if (blank && foRows_('ChannelJobs').filter(x => x.channel === j.channel && x.error_code === 'readback_mismatch' && x.read_back === '' && Date.now() - Date.parse(x.failed_at) < 864e5).length >= 2) foCmRecipeBreak_(j.channel, 'saved changes could not be read back');
    return { job: { job_id: j.job_id, state: j.state, error_code: j.error_code } };
  } finally { lock.releaseLock(); }
}
function foCmPauseChannel_(ch, why) {
  const row = foRows_('ChannelSettings').find(r => r.channel === ch); if (!row || row.paused === 'yes') return;
  const rec = Object.assign({}, row, { paused: 'yes', pause_reason: /^recipe break/.test(why) ? why : 'agent stopped: ' + why }); delete rec._row; foUpdate_('ChannelSettings', row._row, rec);
}
/** The extranet no longer matches the recipe: writes stop (paused until Resume) and one repair task stays open until it is done. */
function foCmRecipeBreak_(ch, why) {
  foCmPauseChannel_(ch, 'recipe break: ' + why); foCmAlert_('recipe_break', { channel: ch, message: why });
  const title = 'Repair the ' + FO_CM.NAMES[ch] + ' bot recipe';
  if (foRows_('CrmTasks').some(t => t.title === title && !t.done)) return;
  foAppend_('CrmTasks', { task_id: foId_('TASK'), title, due: foToday_(), contact_type: '', contact_id: '', done: '', notes: 'Writes are stopped on this channel: ' + why + '. Run discovery on the agent machine, update the recipe, then press Resume in Channel Manager.', created_at: foNow_(), updated_at: foNow_(), updated_by: 'channel agent' });
}
/** Successful writes update what we believe the channel shows. */
function foCmStateFromJob_(j, occOk) {
  const rows = []; for (let d = j.date_from; d <= j.date_to; d = FoMetrics.addDays(d, 1)) {
    const r = { villa: j.villa, channel: j.channel, date: d, read_at: foNow_() };
    if (j.type === 'rate') { if (j.rate_plan) return; r.rate = foNum_(j.new_value); if (j.occ && occOk !== false) r.occ = j.occ; }
    else if (j.type === 'open' || j.type === 'close') r.available = j.type === 'open' ? 'yes' : 'no';
    else if (['min_stay', 'max_stay', 'inventory'].indexOf(j.type) >= 0) r[j.type] = foNum_(j.new_value);
    else if (FO_CM.ONOFF.indexOf(j.type) >= 0) r[j.type] = String(j.new_value) === 'off' ? '' : 'yes';
    rows.push(r);
  }
  foCmUpsertState_(rows, true);
}
/** ChannelState upsert by villa|channel|date; partial rows keep the other fields. */
function foCmUpsertState_(rows, partial) {
  const have = {}; foRows_('ChannelState').forEach(r => { have[r.villa + '|' + r.channel + '|' + String(r.date).slice(0, 10)] = r; });
  let n = 0;
  rows.forEach(x => {
    const k = x.villa + '|' + x.channel + '|' + x.date, old = have[k];
    const rec = { villa: x.villa, channel: x.channel, date: x.date, rate: x.rate !== undefined ? x.rate : old ? old.rate : '', available: x.available !== undefined ? x.available : old ? old.available : '',
      min_stay: x.min_stay !== undefined ? x.min_stay : old ? old.min_stay : '', stop_sell: x.stop_sell !== undefined ? x.stop_sell : old ? old.stop_sell : '',
      max_stay: x.max_stay !== undefined ? x.max_stay : old ? old.max_stay : '', cta: x.cta !== undefined ? x.cta : old ? old.cta : '', ctd: x.ctd !== undefined ? x.ctd : old ? old.ctd : '',
      inventory: x.inventory !== undefined ? x.inventory : old ? old.inventory : '', occ: x.occ !== undefined ? x.occ : old ? old.occ || '' : '', read_at: x.read_at || foNow_() };
    if (old) foUpdate_('ChannelState', old._row, rec); else { foAppend_('ChannelState', rec); have[k] = rec; }
    n++;
  });
  return n;
}
/** agent.state { channel, villa, rows: [{date, rate, available, min_stay, stop_sell}] }: what the extranet shows. Drift vs our last write → alert. */
function foCmState_(b) {
  const ch = String(b.channel || ''), villa = String(b.villa || ''); if (FO_CM.CHANNELS.indexOf(ch) < 0 || !foRows_('Properties').some(p => p.property_id === villa)) return { ok: false, error: 'Unknown channel or villa.' };
  const jobs = foRows_('ChannelJobs'), now = foNow_(), drift = [];
  const rows = (Array.isArray(b.rows) ? b.rows : []).slice(0, 400).map(r => ({ villa, channel: ch, date: foDate_(r.date), rate: foHasNum_(r.rate) ? foNum_(r.rate) : '', available: r.available === true || r.available === 'yes' ? 'yes' : r.available === false || r.available === 'no' ? 'no' : '',
    min_stay: foHasNum_(r.min_stay) ? foNum_(r.min_stay) : '', stop_sell: r.stop_sell ? 'yes' : '', max_stay: foHasNum_(r.max_stay) ? foNum_(r.max_stay) : '', cta: r.cta ? 'yes' : '', ctd: r.ctd ? 'yes' : '',
    inventory: foHasNum_(r.inventory) ? foNum_(r.inventory) : '', occ: r.occ && typeof r.occ === 'object' ? JSON.stringify(foCmOccClean_(r.occ)) : undefined, read_at: now })).filter(r => r.date);
  const doneJobs = jobs.filter(j => j.state === 'done' && j.type === 'rate' && j.villa === villa && j.channel === ch);
  rows.forEach(r => { const last = foCmLastValue_(doneJobs, villa, ch, r.date, 'rate'); if (last != null && r.rate !== '' && Math.abs(r.rate - last) >= 1) drift.push(r.date + ' ₹' + r.rate + ' (we set ₹' + last + ')'); });
  const n = foCmUpsertState_(rows);
  if (drift.length) foCmAlert_('drift', { channel: ch, villa, message: drift.slice(0, 10).join(', ') });
  foTouch_(); return { result: { saved: n, drift: drift.length } };
}
/**
 * agent.reservations { channel, rows } → allowlisted fields only (anything else is dropped here as well), ChannelReservations upsert,
 * ledger booking (origin channel_agent, no guest fields), then closures on the other channels.
 */
function foCmReservations_(b) {
  const ch = String(b.channel || ''); if (FO_CM.CHANNELS.indexOf(ch) < 0) return { ok: false, error: 'Unknown channel.' };
  const props = foRows_('Properties'), have = {}; foRows_('ChannelReservations').forEach(r => { have[r.channel + '|' + r.reservation_id] = r; });
  const ctx = foCtx_('channel-agent'), out = { saved: 0, ledger: 0, dropped_fields: 0 };
  (Array.isArray(b.rows) ? b.rows : []).slice(0, 200).forEach(raw => {
    Object.keys(raw || {}).forEach(k => { if (FO_CM.RES_FIELDS.indexOf(k) < 0) out.dropped_fields++; });
    const r = { reservation_id: foClean_(raw.reservation_id, 40), villa: String(raw.villa || ''), checkin: foDate_(raw.checkin), checkout: foDate_(raw.checkout), amount: foHasNum_(raw.amount) ? foNum_(raw.amount) : '',
      currency: foClean_(raw.currency || 'INR', 3).toUpperCase(), channel: ch, status: ['confirmed', 'cancelled', 'modified', 'no_show'].indexOf(raw.status) >= 0 ? raw.status : 'confirmed', read_at: foNow_() };
    if (!r.reservation_id || !r.checkin || !r.checkout || !props.some(p => p.property_id === r.villa)) return;
    const k = ch + '|' + r.reservation_id, old = have[k];
    if (old) foUpdate_('ChannelReservations', old._row, r); else foAppend_('ChannelReservations', r);
    out.saved++;
    const villaName = (props.find(p => p.property_id === r.villa) || {}).name;
    const res = foIngest_({ origin: 'channel_agent', origin_ref: k, channel: FO_CM.LEDGER[ch], external_id: r.reservation_id, property_name: villaName, checkin: r.checkin, checkout: r.checkout,
      status: r.status === 'cancelled' ? 'cancelled' : r.status === 'no_show' ? 'no_show' : 'confirmed', gross_amount: r.amount, guest: {}, created_basis: 'channel' }, ctx);
    if (res !== 'unchanged' && res !== 'failed') out.ledger++;
    if (res === 'changed') foCmAlert_('res_change', { channel: ch, villa: villaName + ' ' + r.reservation_id + (r.status === 'cancelled' ? ' (cancelled)' : ''), message: r.status === 'cancelled' ? 'cancelled by the guest or the channel. Re-opening those nights is waiting for your approval.' : 'now ' + r.checkin + ' to ' + r.checkout + '. The new nights are being closed on the other channels.' });
  });
  if (out.saved) { foTouch_(); FO_MEMO.dirty = true; if (out.ledger) out.availability = foCmSyncAvailability_('channel-agent'); }   // read every 5 minutes: only a real change re-runs the sync
  return { result: out };
}
/** agent.observations: public prices for registered listings → MarketRates (the market engines read them as before). */
function foCmObservations_(b) {
  const L = {}; foRows_('Listings').forEach(r => { L[r.listing_id] = r; });
  const seen = {}; foRows_('MarketRates').forEach(r => { if (r.listing_id) seen[r.listing_id + '|' + String(r.stay_date).slice(0, 10) + '|' + String(r.observed_at).slice(0, 10)] = 1; });
  let n = 0;
  (Array.isArray(b.rows) ? b.rows : []).slice(0, 500).forEach(x => {
    const l = L[x.listing_id], d = foDate_(x.stay_date), at = foDate_(x.observed_at) || foToday_(); if (!l || !d) return;
    const k = l.listing_id + '|' + d + '|' + at; if (seen[k]) return; seen[k] = 1;
    const avail = x.available === false || x.available === 'no' ? 'sold out' : 'available', p = foHasNum_(x.price_per_night_inr) ? foNum_(x.price_per_night_inr) : '';
    if (avail === 'available' && !(p >= 300 && p <= 200000)) return;
    foAppend_('MarketRates', { obs_id: foId_('OBS'), competitor: l.name || (FO_CM.NAMES[l.platform === 'goibibo' ? 'mmt' : l.platform] + ' ' + l.platform_listing_id), observed_at: at, stay_date: d, nights: foNum_(x.nights) || 1,
      bedrooms: l.bedrooms, sleeps: l.sleeps, price_total: p, price_per_night: p, taxes_included: ['yes', 'no'].indexOf(x.taxes_included) >= 0 ? x.taxes_included : 'unknown', source_type: l.role === 'own' ? 'own_listing' : 'listing_registry',
      source_url: l.url_clean, confidence: 'high', notes: 'channel agent', collected_by: 'channel-agent', created_at: foNow_(), availability: avail, group_size: foNum_(x.adults) || '', target_property: l.role === 'own' ? l.villa : '', platform: l.platform, listing_id: l.listing_id });
    n++;
  });
  if (n) foTouch_();
  return { result: { added: n } };
}
/** agent.evidence { job_id, png_base64 } → private Drive folder (kept 30 days). */
function foCmEvidence_(b) {
  const j = foRows_('ChannelJobs').find(x => x.job_id === b.job_id); if (!j) return { ok: false, error: 'Unknown job.' };
  const data = String(b.png_base64 || ''); if (!data || data.length > 2000000) return { ok: false, error: 'Screenshot missing or larger than 1.5 MB.' };
  const parent = foReportsFolder_(), it = parent.getFoldersByName('Channel evidence'), folder = it.hasNext() ? it.next() : parent.createFolder('Channel evidence');
  const file = folder.createFile(Utilities.newBlob(Utilities.base64Decode(data), 'image/png', j.job_id + '_' + foClean_(b.kind, 20) + '.png'));
  const rec = Object.assign({}, j, { evidence_ref: file.getId() }); delete rec._row; foUpdate_('ChannelJobs', j._row, rec); foTouch_();
  return { evidence_ref: file.getId() };
}
function foCmEvidencePurge_() {
  try {
    const it = foReportsFolder_().getFoldersByName('Channel evidence'); if (!it.hasNext()) return '0';
    const files = it.next().getFiles(), cutoff = Date.now() - 30 * 864e5; let n = 0;
    while (files.hasNext()) { const f = files.next(); if (f.getDateCreated().getTime() < cutoff) { f.setTrashed(true); n++; } }
    return n + ' evidence files removed';
  } catch (e) { return 'skipped: ' + e.message; }
}
/** agent.heartbeat { agent_id, version, sessions: {mmt:'ok'|'login'|…} } */
function foCmHeartbeat_(b) {
  const hb = { at: foNow_(), agent_id: foClean_(b.agent_id, 40), version: foClean_(b.version, 20), sessions: {} };
  FO_CM.CHANNELS.forEach(c => { const v = b.sessions && b.sessions[c]; if (v) hb.sessions[c] = foClean_(v, 20); });
  const info = foCmSessionInfoClean_(b.session_info); if (Object.keys(info).length) hb.info = info;   // agent v0.3+: session clock, auto-fill, keep-alive
  PropertiesService.getScriptProperties().setProperty('FO_CM_HEARTBEAT', JSON.stringify(hb));
  foCmSessionWatch_(hb.sessions, info);
  return { switches: foCmSwitches_() };
}
/** Sessions the agent reported: a stop screen pauses the channel and alerts; a recipe break stops writes; a session back to ok resumes. */
function foCmSessionWatch_(sessions, info) {
  const s = foCmSettings_(), P = PropertiesService.getScriptProperties(), bad = foCmJson_(P.getProperty('FO_CM_SESSION_BAD')), before = JSON.stringify(bad);
  foCmSessionLife_(sessions, info || {});
  Object.keys(sessions).forEach(ch => {
    const v = sessions[ch]; if (!s[ch] || !s[ch].enabled) return;
    // any state that is not "ok" (also an unknown agent error, like a crashed browser window) is tracked; 60+ minutes of it alerts once per 6 h
    if (/^ok/.test(v)) delete bad[ch];
    else {
      const sameLapse = bad[ch] && FO_CM.SESSION.indexOf(bad[ch].v) >= 0 && FO_CM.SESSION.indexOf(v) >= 0;   // login → code page is still the same sign-in
      if (sameLapse) bad[ch].v = v; else if (!bad[ch] || bad[ch].v !== v) bad[ch] = { v, since: foNow_() };
      if (FO_CM.STOPS.indexOf(v) < 0 && Date.now() - Date.parse(bad[ch].since) >= FO_CM.SESSION_BAD_MIN * 60000) foCmAlert_('session_error', { channel: ch, message: v + ' since ' + bad[ch].since });
    }
    if (FO_CM.BREAKS.indexOf(v) >= 0) foCmRecipeBreak_(ch, 'the page no longer matches');
    else if (FO_CM.SESSION.indexOf(v) >= 0) { foCmPauseChannel_(ch, v); foCmLapseAlert_(bad, ch, v); }
    else if (FO_CM.STOPS.indexOf(v) >= 0) { foCmPauseChannel_(ch, v); foCmAlert_('blocked', { channel: ch, error_code: v }); }
    else if (/^ok/.test(v) && s[ch].paused && foCmSessionPause_(s[ch].pause_reason)) {
      const row = foRows_('ChannelSettings').find(r => r.channel === ch), rec = Object.assign({}, row, { paused: '', pause_reason: '' }); delete rec._row; foUpdate_('ChannelSettings', row._row, rec);
      const again = foCmRequeueSession_(ch);
      foAudit_('channel-agent', 'cm_resumed', ch + ' session is back' + (again ? '; ' + again + ' changes sent again' : ''), 'ok'); foTouch_();
    }
  });
  if (JSON.stringify(bad) !== before) P.setProperty('FO_CM_SESSION_BAD', JSON.stringify(bad));
}
/** One email per sign-in lapse (login or code), however many jobs and heartbeats meet it; a new lapse within 30 minutes of the last email waits. */
function foCmLapseAlert_(bad, ch, code) {
  if (!bad[ch] || FO_CM.SESSION.indexOf(bad[ch].v) < 0) bad[ch] = { v: code, since: foNow_() };
  if (bad[ch].mailed) return;
  const P = PropertiesService.getScriptProperties(), last = foCmJson_(P.getProperty('FO_CM_LAPSE_MAILED'));
  if (last[ch] && Date.now() - Date.parse(last[ch]) < 30 * 60000) return;   // a session flapping on and off: no mail storm
  bad[ch].mailed = foNow_(); last[ch] = bad[ch].mailed; P.setProperty('FO_CM_LAPSE_MAILED', JSON.stringify(last));
  foCmAlert_('blocked', { channel: ch, error_code: code }, true);
}
/** The sign-in is back: changes that stopped at the sign-in screen go out again by themselves (past nights are left alone). */
function foCmRequeueSession_(ch) {
  const lock = LockService.getScriptLock(); if (!lock.tryLock(10000)) return 0;
  try {
    const today = foToday_(); let n = 0;
    foRows_('ChannelJobs').filter(j => j.channel === ch && j.state === 'needs_human' && FO_CM.SESSION.indexOf(j.error_code) >= 0 && String(j.date_to) >= today).forEach(j => {
      j.state = 'queued'; j.claimed_by = ''; j.lease_until = ''; j.error_code = ''; j.attempts = Math.max(0, foNum_(j.attempts) - 1); j.message = 'Sent again automatically after the sign-in came back.';
      const r = j._row; delete j._row; foUpdate_('ChannelJobs', r, j); n++;
    });
    return n;
  } finally { lock.releaseLock(); }
}
/** agent v0.3 session_info → only known fields, short strings and numbers (never a cookie or a value from the page). */
function foCmSessionInfoClean_(x) {
  const out = {}, t = v => (v && !isNaN(Date.parse(v)) ? new Date(Date.parse(v)).toISOString() : ''), oneOf = (v, list, d) => (list.indexOf(String(v)) >= 0 ? String(v) : d);
  FO_CM.CHANNELS.forEach(c => {
    const i = x && typeof x === 'object' && x[c]; if (!i || typeof i !== 'object') return;
    const l = i.last_lapse && typeof i.last_lapse === 'object' ? i.last_lapse : null, k = i.cookies && typeof i.cookies === 'object' ? i.cookies : null;
    out[c] = { signed_in_since: t(i.signed_in_since), last_ok: t(i.last_ok), browser_started: t(i.browser_started), autofill: oneOf(i.autofill, ['on', 'off', 'not_calibrated', 'stopped'], 'off'),
      keepalive_min: Math.max(0, Math.min(120, foNum_(i.keepalive_min))) || '',
      last_lapse: l ? { at: t(l.at), lasted_h: foHasNum_(l.lasted_h) ? Math.round(foNum_(l.lasted_h) * 10) / 10 : '', cause: oneOf(l.cause, ['restart', 'idle_gap', 'expired'], '') } : null,
      cookies: k ? { total: Math.max(0, Math.round(foNum_(k.total))), session_only: Math.max(0, Math.round(foNum_(k.session_only))), persist_until: foDate_(k.persist_until) || '' } : null };
  });
  return out;
}
/**
 * Session clock per channel (FO_CM_SESSION_LIFE): when the current sign-in started and how long the last ones lasted (newest 10), so the
 * portal can say "signed in for 3 days; usually lasts about 6; next sign-in expected around 27 Dec". Works with older agents too (times
 * from the heartbeats); a v0.3 agent adds why each lapse happened.
 */
function foCmSessionLife_(sessions, info) {
  const P = PropertiesService.getScriptProperties(), life = foCmJson_(P.getProperty('FO_CM_SESSION_LIFE')), before = JSON.stringify(life), now = foNow_(); let turned = false;
  Object.keys(sessions).forEach(ch => {
    if (FO_CM.CHANNELS.indexOf(ch) < 0) return;
    const v = String(sessions[ch]), L = life[ch] = life[ch] || { since: '', lapses: [] }, i = info[ch] || {};
    if (/^ok/.test(v)) { if (!L.since) { L.since = i.signed_in_since && i.signed_in_since < now ? i.signed_in_since : now; turned = true; } L.last_ok = now; }
    else if (FO_CM.SESSION.indexOf(v) >= 0 && L.since) {
      const cause = i.last_lapse && i.last_lapse.at && Math.abs(Date.parse(i.last_lapse.at) - Date.now()) < 3 * 3600000 ? i.last_lapse.cause : '';
      L.lapses = (L.lapses || []).concat([{ at: now, lasted_h: Math.round((Date.parse(L.last_ok || now) - Date.parse(L.since)) / 360000) / 10, cause }]).slice(-10); L.since = ''; turned = true;
    }
  });
  if (JSON.stringify(life) !== before) P.setProperty('FO_CM_SESSION_LIFE', JSON.stringify(life));
  if (turned) foTouch_();   // the portal shows the new sign-in state (a heartbeat with nothing new leaves the cached data alone)
}
/** For the Today tab: per channel, signed in since, typical length (median of past sign-ins), next expected sign-in, last lapse and its cause. */
function foCmSessionSummary_() {
  const life = foCmJson_(PropertiesService.getScriptProperties().getProperty('FO_CM_SESSION_LIFE')), out = {};
  FO_CM.CHANNELS.forEach(ch => {
    const L = life[ch]; if (!L) return;
    const h = (L.lapses || []).map(x => foNum_(x.lasted_h)).filter(x => x > 0).sort((a, b) => a - b), med = h.length ? h[Math.floor((h.length - 1) / 2)] : null, last = (L.lapses || []).slice(-1)[0] || null;
    out[ch] = { since: L.since || '', typical_h: med, samples: h.length, next_expected: L.since && med != null && h.length >= 2 ? new Date(Date.parse(L.since) + med * 3600000).toISOString() : '', last_lapse: last };
  });
  return out;
}
/** Channels the agent cannot update right now: all of them while it is offline, else the paused ones and those with a session problem for 60+ min. */
function foCmManualChannels_() {
  if (!foCmAgentOnline_()) return FO_CM.CHANNELS.slice();
  const s = foCmSettings_(), bad = foCmJson_(PropertiesService.getScriptProperties().getProperty('FO_CM_SESSION_BAD'));
  return FO_CM.CHANNELS.filter(ch => s[ch] && s[ch].enabled && (s[ch].paused || (bad[ch] && Date.now() - Date.parse(bad[ch].since) >= FO_CM.SESSION_BAD_MIN * 60000)));
}
function foCmSigninUrl_() { return PropertiesService.getScriptProperties().getProperty('FO_CM_SIGNIN_URL') || ''; }
function foCmSigninSet_(b, user) {
  const u = String(b.url || '').trim(); if (u && !/^https?:\/\/[^\s]+$/.test(u)) return { ok: false, error: 'Paste a full link starting with http.' };
  PropertiesService.getScriptProperties().setProperty('FO_CM_SIGNIN_URL', u); foAudit_(user.email, 'cm_signin_url', u ? 'set' : 'cleared', 'ok'); foTouch_(); return { url: u };
}
function foCmHeartbeatGet_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('FO_CM_HEARTBEAT') || 'null'); } catch (e) { return null; } }

// ---------------------------------------------------------------- alerts ----------------
/** One email per kind·channel·villa per 6 hours (blocked sessions, jobs needing a human, someone changing a rate by hand, parity). */
function foCmAlert_(kind, j, force) {
  try {
    const key = 'FO_CM_AL_' + kind + '_' + (j.channel || '') + '_' + (j.villa || ''), c = CacheService.getScriptCache(); if (!force && c.get(key)) return; c.put(key, '1', 21600);   // force: the caller already limits it (one per sign-in lapse)
    const ch = FO_CM.NAMES[j.channel] || j.channel, v = j.villa || '';
    const text = {
      blocked: ch + ' needs you: the agent stopped at a ' + String(j.error_code).replace('_', ' ') + ' screen and paused this channel. ' + (foCmSigninUrl_() ? 'Tap to sign in on the agent machine: ' + foCmSigninUrl_() : 'Sign in on the agent machine (noVNC from your phone).') + (FO_CM.SESSION.indexOf(j.error_code) >= 0 ? ' The channel resumes by itself once the session is back, and the changes that were waiting go out on their own. This is the only email for this sign-in.' : ' Then press Resume in Channel Manager.'),
      recipe_break: ch + ' changed its pages, so the bot stopped writing there: ' + (j.message || '') + '. A repair task is open in CRM. Prices and closures on this channel need Phone assist until it is fixed.',
      res_change: 'Booking ' + v + ' on ' + ch + ': ' + (j.message || ''),
      offline: 'The channel agent has not reported since ' + (j.message || 'earlier') + '. No channel is being updated. Check the agent machine; Phone assist and the calendar feeds still work.',
      reconcile: 'Nightly check: ' + (j.message || ''),
      needs_human: 'A ' + j.type + ' change for ' + v + ' on ' + ch + ' (' + j.date_from + (j.date_to !== j.date_from ? '→' + j.date_to : '') + ') failed twice: ' + (j.error_code || '') + '. Open Channel Manager → Jobs to retry or cancel.',
      session_error: ch + ' has not been reachable for the channel agent for over an hour (' + (j.message || '') + '). Changes for ' + ch + ' are not going out; the daily list of changes to make by hand will include them. Check the agent machine or sign in again.',
      drift: 'Rates on ' + ch + ' for ' + v + ' differ from what AP Villas set (changed by hand or by the channel?): ' + (j.message || ''),
      parity: 'Price parity: ' + (j.message || ''),
    }[kind] || kind;
    MailApp.sendEmail({ to: foDeskRecipient_(), subject: 'AP Channel Manager · ' + (kind === 'blocked' || kind === 'recipe_break' ? 'action needed on ' + ch : kind.replace('_', ' ') + (j.channel ? ' · ' + ch : '')), body: text + '\n\nhttps://www.apvillasandresorts.in/founder/#/channels' });
  } catch (e) {}
}

// ---------------------------------------------------------------- nightly reconciler ----------------
/**
 * Compares what each channel showed in the last read (up to 400 days) with what should be there and re-sends the difference.
 * A booked night still open is closed at once, in every mode. Other drift follows the channel's mode: Observe counts it, Propose asks,
 * Auto-band re-sends. Nights with no fresh read are never judged; a night with a change already in flight is left alone.
 */
function foCmReconcile_(actor) {
  const D = foDataLoad_(), jobs = foRows_('ChannelJobs'), s = foCmSettings_(), today = foToday_(), end = FoMetrics.addDays(today, FO_CM.FULL_DAYS), { taken, multi, villas } = foCmTaken_(D, today, end);
  const out = { at: foNow_(), checked: 0, unread: 0, drift: 0, closed: 0, queued: 0, proposed: 0, observed: 0, skipped: [], capped: 0 };
  const save = () => { PropertiesService.getScriptProperties().setProperty('FO_CM_RECON', JSON.stringify(out)); foTouch_(); return out; };
  if (foCmGlobalPaused_()) { out.skipped.push('kill switch on'); return save(); }
  const stateOf = {}; foRows_('ChannelState').forEach(r => { stateOf[r.villa + '|' + r.channel + '|' + String(r.date).slice(0, 10)] = r; });
  const busy = {}, last = {}, kind = t => t === 'open' || t === 'close' ? 'avail' : t;
  jobs.filter(j => !j.rate_plan).sort((a, b) => String(a.done_at) < String(b.done_at) ? -1 : 1).forEach(j => {
    const live = FO_CM.OPEN.indexOf(j.state) >= 0, done = j.state === 'done' && j.read_back !== 'dry_run'; if (!live && !done) return;
    for (let d = j.date_from; d <= j.date_to; d = FoMetrics.addDays(d, 1)) { const k = j.villa + '|' + j.channel + '|' + d + '|' + kind(j.type); if (live) busy[k] = 1; else last[k] = j; }
  });
  const fresh = Date.now() - FO_CM.RECON_FRESH_H * 3600000;
  villas.forEach(villa => FO_CM.CHANNELS.forEach(ch => {
    if (!foCmOwn_(villa, ch)) return; const c = s[ch];
    if (!c || !c.enabled || c.paused) { if (out.skipped.indexOf(ch) < 0) out.skipped.push(ch); return; }
    const need = {}, add = (type, date, value, j) => { const k = type + '|' + (j ? j.band_lo + '|' + j.band_hi : ''); (need[k] = need[k] || { type, lo: j && j.band_lo !== '' ? foNum_(j.band_lo) : null, hi: j && j.band_hi !== '' ? foNum_(j.band_hi) : null, nights: [] }).nights.push({ date, value, lo: null, hi: null }); out.drift++; };
    for (let d = today; d < end; d = FoMetrics.addDays(d, 1)) {
      const k = villa + '|' + ch + '|' + d, st = stateOf[k], at = villa + '|' + d; if (!st || Date.parse(st.read_at) < fresh) { out.unread++; continue; }
      out.checked++;
      const free = t => !busy[k + '|' + t], lastOf = t => last[k + '|' + t];
      if (multi[at] !== undefined) { if (st.inventory !== '' && foNum_(st.inventory) !== multi[at] && free('inventory')) add('inventory', d, multi[at]); }
      else if (taken[at] !== undefined) { if (taken[at] !== ch && st.available === 'yes' && free('avail')) add('close', d, 'close'); }
      else if (st.available === 'no' && free('avail') && lastOf('avail') && lastOf('avail').type === 'open') add('open', d, 'open');
      const lr = lastOf('rate'); if (lr && st.rate !== '' && Math.abs(foNum_(st.rate) - foNum_(lr.new_value)) >= 1 && free('rate')) add('rate', d, foNum_(lr.new_value), lr);
      ['min_stay', 'max_stay'].forEach(t => { const j = lastOf(t); if (j && st[t] !== '' && foNum_(st[t]) !== foNum_(j.new_value) && free(t)) add(t, d, foNum_(j.new_value)); });
      FO_CM.ONOFF.forEach(t => { const j = lastOf(t); if (j && String(j.new_value) === 'off' && st[t] === 'yes' && free(t)) add(t, d, 'off'); });   // "on" cannot be judged: an unread flag and an off flag look the same
    }
    Object.keys(need).forEach(k => {
      const n = need[k], safety = n.type === 'close' || (n.type === 'inventory' && c.mode > 0), state = n.type !== 'rate' && !foCmAutoRooms_() ? '' : safety || c.mode === 2 ? 'queued' : c.mode === 1 ? 'proposed' : '';
      foCmRanges_(n.nights).forEach(r => {
        if (!state) { out.observed++; return; } if (out.closed + out.queued + out.proposed >= FO_CM.RECON_MAX) { out.capped++; return; }
        const res = foCmCreate_({ type: n.type, villa, channel: ch, date_from: r.from, date_to: r.to, new_value: r.value, lo: n.lo, hi: n.hi, reason: safety ? 'booking_elsewhere' : 'reconcile', state, approved_by: 'reconciler' }, actor, jobs);
        if (res.job) { if (n.type === 'close') out.closed++; else out[state === 'queued' ? 'queued' : 'proposed']++; }
      });
    });
  }));
  if (out.drift) foCmAlert_('reconcile', { message: out.drift + ' nights differ across ' + (out.closed + out.queued + out.proposed + out.observed) + ' ranges: ' + out.closed + ' closed at once, ' + out.queued + ' re-sent, ' + out.proposed + ' waiting for your approval, ' + out.observed + ' only noted (Observe).' });
  return save();
}

// ---------------------------------------------------------------- parity ----------------
/** Same villa·night: the lowest guest price across channels vs direct (direct must be the cheapest). */
function foCmParity_(D, villa, days) {
  const desk = foCmDesk_(D, villa, days || 30) || [], out = [];
  desk.forEach(n => {
    const lives = FO_CM.CHANNELS.map(c => n.channels[c] && n.channels[c].live != null ? { c, p: n.channels[c].live } : null).filter(Boolean); if (lives.length < 1) return;
    const min = lives.reduce((a, x) => x.p < a.p ? x : a), max = lives.reduce((a, x) => x.p > a.p ? x : a), direct = n.net;
    if (min.p < direct || (lives.length > 1 && max.p / min.p - 1 > 0.15)) out.push({ date: n.date, direct, min: min.p, min_channel: min.c, max: max.p, max_channel: max.c, issue: min.p < direct ? 'channel cheaper than direct' : 'channels differ by ' + Math.round((max.p / min.p - 1) * 100) + '%' });
  });
  return out;
}

// ---------------------------------------------------------------- small helpers ----------------
function foCmJson_(v) { if (v && typeof v === 'object') return Object.assign({}, v); try { const o = JSON.parse(String(v || '') || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
function foCmNowHm_() { return Utilities.formatDate(new Date(), FO.TZ, 'HH:mm'); }
const foCmHm_ = v => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || '')) ? String(v) : '';
const foCmInr_ = v => '₹' + Math.round(foNum_(v)).toLocaleString('en-IN');

// ---------------------------------------------------------------- earnings model (what reaches AP Villas from a channel price) ----------------
/** f.cm.earn.set { channel, model }: discounts, promotions, commission, GST on commission, TCS/TDS, room GST. Commission is kept in ChannelSettings. */
function foCmEarnSet_(b, user) {
  const ch = String(b.channel || ''); if (FO_CM.CHANNELS.indexOf(ch) < 0) return { ok: false, error: 'Choose a channel.' };
  const m = FoMetrics.earnModel(b.model || {}); m.source = foClean_((b.model || {}).source, 120) || 'set by ' + user.email; m.updated_at = foNow_();
  return foCmEarnStore_(ch, m, b.model && foHasNum_(b.model.commission_pct) ? foNum_(b.model.commission_pct) : null, user);
}
function foCmEarnStore_(ch, m, commission, user) {
  const all = foCmEarnModels_(), keep = Object.assign({}, m); delete keep.commission_pct; all[ch] = keep;
  PropertiesService.getScriptProperties().setProperty('FO_CM_EARN', JSON.stringify(all));
  if (commission != null) { const row = foRows_('ChannelSettings').find(r => r.channel === ch); if (row) { const rec = Object.assign({}, row, { commission_pct: Math.max(0, Math.min(50, Math.round(commission * 10) / 10)) }); delete rec._row; foUpdate_('ChannelSettings', row._row, rec); } }
  foAudit_(user.email, 'cm_earn_set', ch + ' ' + JSON.stringify(Object.assign({}, keep, { promos: keep.promos.length })).slice(0, 250), 'ok'); foTouch_();
  const st = foCmSettings_()[ch];
  return { result: { channel: ch, model: st.earn, keep_pct: Math.round(FoMetrics.keepFactor(st.earn, '') * 1000) / 10 } };
}
/** f.cm.earn.calibrate { channel, statement: { price, payout, discount?, commission?, gst_on_commission?, tcs?, tds? }, save }: fit the model to one real payout. */
function foCmEarnCalibrate_(b, user) {
  const ch = String(b.channel || ''); if (FO_CM.CHANNELS.indexOf(ch) < 0) return { ok: false, error: 'Choose a channel.' };
  const st = foCmSettings_()[ch], r = FoMetrics.calibrateEarn(st.earn, b.statement || {}); if (r.error) return { ok: false, error: r.error };
  if (!b.save) return { result: r };
  r.model.source = 'calibrated from a booking statement (' + foCmInr_(b.statement.price) + ' → payout ' + foCmInr_(b.statement.payout) + ') on ' + foToday_(); r.model.updated_at = foNow_();
  const saved = foCmEarnStore_(ch, r.model, r.model.commission_pct, user);
  return { result: Object.assign(r, { saved: true, model: saved.result.model }) };
}

// ---------------------------------------------------------------- price schedules (the owner's prices by night, lead time and time of day) ----------------
/**
 * One row = "these villas, these channels, these nights (dates and/or days ahead, weekdays), during this time of day (IST): this price".
 * price_mode net (what I keep) | channel (price guests see) | pct (± % of the recommended price); occ = MakeMyTrip per-adult grid (optional).
 * The newest active schedule that covers a night right now wins over the night's own price and the desk.
 */
function foCmSchedParse_(r) {
  const list = v => String(v || '').split(',').map(x => x.trim()).filter(Boolean);
  return Object.assign({}, r, { villas: list(r.villas), channels: list(r.channels), weekdays: list(r.weekdays).map(Number), occ: r.occ ? foCmJson_(r.occ) : null });
}
/** A schedule's MakeMyTrip entries: { villa: grid } (one per villa), or one plain grid for every villa (older schedules). */
function foCmSchedOcc_(occ, villa) {
  if (!occ) return null;
  if (Object.keys(occ).some(k => /^\d+$/.test(k))) return occ;
  const g = occ[villa]; return g && Object.keys(g).length ? g : null;
}
function foCmSchedActive_(villa) {
  return foRows_('PriceSchedules').filter(r => r.status === 'active').map(foCmSchedParse_).map(r => villa ? Object.assign(r, { occ: foCmSchedOcc_(r.occ, villa) }) : r)
    .filter(r => !villa || !r.villas.length || r.villas.indexOf('all') >= 0 || r.villas.indexOf(villa) >= 0)
    .sort((a, b) => String(b.updated_at || b.created_at) < String(a.updated_at || a.created_at) ? -1 : 1);
}
/** Is the clock time hm inside [from, to)? A window may cross midnight (22:00 → 06:00). Empty ends mean start / end of the day. */
function foCmInWindow_(hm, from, to) {
  if (!from && !to) return true; const m = FoMetrics.minutes(hm), a = from ? FoMetrics.minutes(from) : 0, z = to ? FoMetrics.minutes(to) : 1440;
  return a <= z ? m >= a && m < z : m >= a || m < z;
}
function foCmSchedFor_(list, date, today, hm) {
  const lead = Math.round((Date.parse(date) - Date.parse(today)) / 864e5), wd = new Date(date + 'T00:00:00Z').getUTCDay();
  return (list || []).find(r => {
    if (r.date_from && date < String(r.date_from).slice(0, 10)) return false;
    if (r.date_to && date > String(r.date_to).slice(0, 10)) return false;
    if (foHasNum_(r.lead_from) && lead < foNum_(r.lead_from)) return false;
    if (foHasNum_(r.lead_to) && lead > foNum_(r.lead_to)) return false;
    if (r.weekdays.length && r.weekdays.indexOf(wd) < 0) return false;
    return foCmInWindow_(hm, foCmHm_(r.time_from), foCmHm_(r.time_to));
  }) || null;
}
/** f.cm.sched.save { schedule }: create or edit; then the tick runs at once so a schedule already in its window goes out now. */
function foCmSchedSave_(b, user) {
  const x = b.schedule || {}, props = foRows_('Properties'), today = foToday_();
  const name = foClean_(x.name, 60); if (!name) return { ok: false, error: 'Give the schedule a name (e.g. "Tonight after 8 pm").' };
  const villas = (Array.isArray(x.villas) ? x.villas : String(x.villas || '').split(',')).map(String).filter(v => v === 'all' || props.some(p => p.property_id === v));
  if (!villas.length) return { ok: false, error: 'Choose at least one villa.' };
  const chans = (Array.isArray(x.channels) ? x.channels : String(x.channels || '').split(',')).filter(c => FO_CM.CHANNELS.indexOf(c) >= 0);
  const from = x.date_from ? foDate_(x.date_from) : '', to = x.date_to ? foDate_(x.date_to) : '';
  if ((x.date_from && !from) || (x.date_to && !to) || (from && to && to < from)) return { ok: false, error: 'Check the dates.' };
  if (to && to > FoMetrics.addDays(today, 365)) return { ok: false, error: 'Dates can be at most a year ahead.' };
  const lf = foHasNum_(x.lead_from) ? Math.round(foNum_(x.lead_from)) : '', lt = foHasNum_(x.lead_to) ? Math.round(foNum_(x.lead_to)) : '';
  if ((lf !== '' && !(lf >= 0 && lf <= 365)) || (lt !== '' && !(lt >= 0 && lt <= 365)) || (lf !== '' && lt !== '' && lt < lf)) return { ok: false, error: 'Days ahead must be 0 (tonight) to 365, "from" before "to".' };
  if (!from && !to && lf === '' && lt === '') return { ok: false, error: 'Choose the nights: dates, or days ahead (0 = tonight).' };
  const tf = foCmHm_(x.time_from), tt = foCmHm_(x.time_to); if ((x.time_from && !tf) || (x.time_to && !tt)) return { ok: false, error: 'Times are HH:MM (24-hour, India time).' };
  const mode = ['net', 'channel', 'pct'].indexOf(x.price_mode) >= 0 ? x.price_mode : 'net', v = foNum_(x.value);
  // MakeMyTrip asks one price per number of adults: one grid per villa ({ villa: { "1": …, "<base>": …, xa, xc } })
  const allV = villas.indexOf('all') >= 0 ? props.map(p => p.property_id) : villas, mmtOn = !chans.length || chans.indexOf('mmt') >= 0;
  let occ = null;
  if (mmtOn && x.occ && typeof x.occ === 'object') {
    const legacy = Object.keys(x.occ).some(k => /^\d+$/.test(k)), src = legacy ? (allV.length === 1 ? { [allV[0]]: x.occ } : null) : x.occ;
    if (!src) return { ok: false, error: 'Give the MakeMyTrip entries per villa.' };
    for (const vId of Object.keys(src)) {
      if (allV.indexOf(vId) < 0) continue;
      const g = foCmOccClean_(src[vId] || {}); delete g.nb; if (!Object.keys(g).length) continue;
      const P = foCmOccProfile_(vId), nm = (props.find(p => p.property_id === vId) || {}).name || vId;
      if (!P.base_adults) return { ok: false, error: nm + ': set the MakeMyTrip base occupancy first (MakeMyTrip rates tab).' };
      if (!foHasNum_(g[P.base_adults])) return { ok: false, error: nm + ': fill the ' + P.base_adults + '-adult (base) MakeMyTrip price.' };
      const bad = foCmOccCheck_(g); if (bad) return { ok: false, error: nm + ': ' + bad };
      (occ = occ || {})[vId] = g;
    }
  }
  // a price is needed unless the schedule only sets MakeMyTrip and every villa has its MakeMyTrip entries
  const onlyGrids = chans.length === 1 && chans[0] === 'mmt' && occ && allV.every(vId => occ[vId]);
  if (!onlyGrids || foHasNum_(x.value)) {
    if (mode === 'pct' ? !(v >= -50 && v <= 100) : !(v >= 500 && v <= 200000)) return { ok: false, error: onlyGrids || !occ ? (mode === 'pct' ? 'The change must be −50 % to +100 %.' : 'Enter a price between ₹500 and ₹2,00,000.') : 'Enter the price for the other channels' + (chans.length === 1 ? ' and villas without MakeMyTrip entries' : '') + ' (₹500–₹2,00,000).' };
  }
  const wds = (Array.isArray(x.weekdays) ? x.weekdays : []).map(Number).filter(d => d >= 0 && d <= 6);
  const rows = foRows_('PriceSchedules'), old = rows.find(r => r.schedule_id === x.schedule_id), now = foNow_();
  const rec = Object.assign({}, old || { schedule_id: foId_('SCH'), created_by: user.email, created_at: now }, { name, villas: villas.indexOf('all') >= 0 ? 'all' : villas.join(','), channels: chans.length && chans.length < FO_CM.CHANNELS.length ? chans.join(',') : '',
    date_from: from, date_to: to, weekdays: wds.join(','), lead_from: lf, lead_to: lt, time_from: tf, time_to: tt, price_mode: mode, value: foHasNum_(x.value) ? v : (onlyGrids ? '' : v), occ: occ ? JSON.stringify(occ) : '',
    status: x.status === 'paused' ? 'paused' : 'active', updated_at: now, updated_by: user.email, pct_base: mode === 'pct' && x.pct_base === 'live' ? 'live' : '' });
  if (b.preview) return { result: { preview: foCmSchedPreview_(rec, allV, chans) } };
  delete rec._row; if (old) foUpdate_('PriceSchedules', old._row, rec); else foAppend_('PriceSchedules', rec);
  foAudit_(user.email, 'cm_sched_save', rec.schedule_id + ' ' + name, 'ok'); foCmEnsureTick_();
  const tick = foCmScheduleTick_();
  return { result: { schedule: rec, tick } };
}
/** What a schedule would send on its first nights: per villa and channel, the live price, the regular (recommended) price and the new one, every MakeMyTrip box. */
function foCmSchedPreviewRoute_(b, user) { const x = Object.assign({}, b.schedule || {}); if (!x.name) x.name = 'Preview'; return foCmSchedSave_({ schedule: x, preview: true }, user); }
function foCmSchedPreview_(rec, villas, chans) {
  const D = foDataLoad_(), out = [], s = foCmSettings_(), today = foToday_();
  const lt = foHasNum_(rec.lead_to) ? foNum_(rec.lead_to) + 1 : 0, dt = rec.date_to ? Math.round((Date.parse(rec.date_to) - Date.parse(today)) / 864e5) + 1 : 0;
  const days = Math.min(FO_CM.HORIZON, Math.max(14, lt, dt));
  villas.slice(0, 6).forEach(villa => {
    const desk = foCmDesk_(D, villa, days, Object.assign({}, rec, { status: 'active', schedule_id: rec.schedule_id || 'preview' })) || [];
    const nights = desk.filter(n => n.schedule && n.schedule.id === (rec.schedule_id || 'preview') && !n.booked && !n.blocked).slice(0, 3);
    out.push({ villa, own: FO_CM.CHANNELS.filter(c => foCmOwn_(villa, c)), nights: nights.map(n => {
      const o = { date: n.date, channels: {} };
      (chans.length ? chans : FO_CM.CHANNELS).forEach(c => { const x = n.channels[c]; if (!x || !s[c]) return; o.channels[c] = { live: x.live, live_occ: x.live_occ, reg: x.reg, reg_occ: x.reg_occ, list: x.list, occ: x.occ, from: x.from, ref: x.ref, keep: x.keep, outside: x.outside }; });
      return o;
    }) });
  });
  return out;
}
/** f.cm.sched.set { schedule_id, status: active | paused | deleted }: pausing or deleting puts the prices back on the next tick (run now). */
function foCmSchedSet_(b, user) {
  const row = foRows_('PriceSchedules').find(r => r.schedule_id === b.schedule_id); if (!row) return { ok: false, error: 'Unknown schedule.' };
  const st = ['active', 'paused', 'deleted'].indexOf(b.status) >= 0 ? b.status : 'paused', rec = Object.assign({}, row, { status: st, updated_at: foNow_(), updated_by: user.email }); delete rec._row;
  foUpdate_('PriceSchedules', row._row, rec); foAudit_(user.email, 'cm_sched_' + st, row.schedule_id, 'ok');
  return { result: { schedule_id: row.schedule_id, status: st, tick: foCmScheduleTick_() } };
}
/** Latest rate job (standard plan) covering one villa·channel·night, whatever its state except rejected/cancelled. */
function foCmLastJob_(jobs, villa, ch, d) {
  let best = null;
  jobs.forEach(j => { if (j.type !== 'rate' || j.rate_plan || j.villa !== villa || j.channel !== ch || j.date_from > d || j.date_to < d || j.state === 'rejected' || j.state === 'cancelled') return; if (!best || String(j.created_at) >= String(best.created_at)) best = j; });   // same second: the later row is newer
  return best;
}
/**
 * Every 15 minutes (and right after a schedule changes): nights a schedule covers now get its price; nights whose last price came from a
 * schedule that no longer applies get the regular price back. Jobs are approved by the schedule's owner, so they run in Propose mode too.
 * Observe mode, paused or switched-off channels, booked/closed nights are left alone. Idempotent: the same price is never queued twice.
 */
function foCmScheduleTick_() {
  const all = foRows_('PriceSchedules'); if (!all.length) return { created: 0, reverted: 0, cancelled: 0 };
  const s = foCmSettings_(), D = foDataLoad_(), jobs = foRows_('ChannelJobs'), today = foToday_(), out = { created: 0, reverted: 0, cancelled: 0, errors: [] };
  const recent = r => r.status === 'active' || Date.now() - Date.parse(r.updated_at || r.created_at || 0) < 3 * 864e5;
  const villas = {}; all.filter(recent).map(foCmSchedParse_).forEach(r => { (r.villas.indexOf('all') >= 0 || !r.villas.length ? foRows_('Properties').map(p => p.property_id) : r.villas).forEach(v => { villas[v] = 1; }); });
  let horizon = 1; all.filter(recent).forEach(r => { const a = r.date_to ? Math.round((Date.parse(String(r.date_to).slice(0, 10)) - Date.parse(today)) / 864e5) + 1 : 0, b2 = foHasNum_(r.lead_to) ? foNum_(r.lead_to) + 1 : r.date_to ? 0 : 30; horizon = Math.max(horizon, a, b2); });
  horizon = Math.min(FO_CM.HORIZON, horizon);
  const owner = id => { const r = all.find(x => x.schedule_id === id); return r && /@/.test(r.created_by) ? r.created_by : 'schedule@founder'; };
  Object.keys(villas).forEach(villa => {
    if (!FO_CM.CHANNELS.some(c => foCmOwn_(villa, c))) return;
    const desk = foCmDesk_(D, villa, horizon) || [], refs = {}, refDirty = {};
    desk.forEach(n => { refs[n.date] = Object.assign({}, n.live_ref || {}); });
    FO_CM.CHANNELS.forEach(ch => {
      const st = s[ch]; if (!st || !st.enabled || st.paused || st.mode === 0 || !foCmOwn_(villa, ch)) return;
      const want = [];
      desk.forEach(n => {
        if (n.booked || n.blocked || n.ari.closed || n.ari.stop_sell) return;
        const c = n.channels[ch]; if (!c) return;
        const last = foCmLastJob_(jobs, villa, ch, n.date), ref = last && FO_CM.OPEN.concat(['done']).indexOf(last.state) >= 0 ? foNum_(last.new_value) : c.live;
        const occKey = c.occ ? JSON.stringify(c.occ) : '', lastOcc = last ? String(last.occ || '') : '';
        const differs = ref !== c.list || (ch === 'mmt' && occKey && last && last.reason === 'schedule' && occKey !== lastOcc);
        const A = refs[n.date][ch];
        if (c.from === 'schedule') {
          if (c.ref && c.ref.src === 'live') { refs[n.date][ch] = { v: c.ref.v, occ: c.ref.occ && Object.keys(c.ref.occ).length ? c.ref.occ : null, at: foNow_() }; refDirty[n.date] = 1; }   // remember the price before the cut
          else if (A && !(c.ref && c.ref.src === 'before')) { delete refs[n.date][ch]; refDirty[n.date] = 1; }   // another kind of schedule: nothing to put back
          if (differs) want.push({ date: n.date, value: c.list, old: c.live != null ? c.live : c.last, lo: c.lo, hi: c.hi, occ: c.occ, by: owner(n.schedule.id), revert: false });
        } else if (last && last.reason === 'schedule') {
          // schedule over: the price from before a live-% schedule comes back; otherwise the regular price
          const back = A && foHasNum_(A.v) ? { value: foNum_(A.v), occ: ch === 'mmt' ? (A.occ ? foCmOccClean_(A.occ) : c.occ) : null, before: true } : { value: c.list, occ: c.occ };
          if (back.occ) delete back.occ.nb;
          const bk = back.occ ? JSON.stringify(back.occ) : '';
          if (ref !== back.value || (ch === 'mmt' && bk && bk !== lastOcc)) want.push({ date: n.date, value: back.value, old: c.live != null ? c.live : c.last, lo: c.lo, hi: c.hi, occ: back.occ, by: /@/.test(last.approved_by) ? last.approved_by : 'schedule@founder', revert: true, before: !!back.before });
          if (A && !A.ended) { refs[n.date][ch] = Object.assign({}, A, { ended: true }); refDirty[n.date] = 1; }
        }
      });
      if (!want.length) return;
      // an older price that has not gone out yet must not overwrite the new one: older schedule prices on these nights, and any older
      // unsent price whose nights are all being replaced now
      const wantAt = {}; want.forEach(w => { wantAt[w.date] = w.value; });
      const covered = j => { for (let d = j.date_from; d <= j.date_to; d = FoMetrics.addDays(d, 1)) if (wantAt[d] === undefined || String(wantAt[d]) === String(j.new_value)) return false; return true; };
      jobs.filter(j => j.villa === villa && j.channel === ch && j.type === 'rate' && !j.rate_plan && ['proposed', 'approved', 'queued', 'failed', 'needs_human'].indexOf(j.state) >= 0 &&
          (j.reason === 'schedule' ? want.some(w => j.date_from <= w.date && j.date_to >= w.date && String(w.value) !== String(j.new_value)) : covered(j)))
        .forEach(j => { j.state = 'cancelled'; j.message = 'Replaced by a newer schedule price.'; const r = j._row; delete j._row; foUpdate_('ChannelJobs', r, j); j._row = r; out.cancelled++; });
      [false, true].forEach(rev => {
        const group = want.filter(w => w.revert === rev); const byOwner = {}; group.forEach(w => { (byOwner[w.by] = byOwner[w.by] || []).push(w); });
        Object.keys(byOwner).forEach(by => foCmRanges_(byOwner[by]).forEach(r => {
          r.before = byOwner[by].some(w => w.before && w.date >= r.from && w.date <= r.to);
          const res = foCmCreate_({ type: 'rate', villa, channel: ch, date_from: r.from, date_to: r.to, old_value: r.old, new_value: r.value, lo: r.lo, hi: r.hi, occ: r.occ, force: true, reason: 'schedule', mode: st.mode,
            state: 'queued', approved_by: by, message: rev ? (r.before ? 'Schedule ended: your price from before the schedule is back.' : 'Schedule ended: regular price back.') : '' }, 'schedule', jobs);
          if (res.job) { rev ? out.reverted++ : out.created++; foCmPlanJobs_(villa, ch, r, r.value, { reason: 'schedule', mode: st.mode, state: 'queued', approved_by: by }, 'schedule', jobs); }
          else if (res.error) out.errors.push(villa + ' ' + ch + ' ' + r.from + ': ' + res.error);
        }));
      });
    });
    const dd = Object.keys(refDirty); if (dd.length) foCmAriUpsert_(dd.map(d => ({ villa, date: d, live_ref: Object.keys(refs[d]).length ? JSON.stringify(refs[d]) : '' })), 'schedule');
  });
  if (out.created || out.reverted || out.cancelled) { foAppend_('Jobs', { job: 'schedules', started: foNow_(), finished: foNow_(), status: 'ok', detail: JSON.stringify(out).slice(0, 900) }); foTouch_(); }
  return out;
}
/** Trigger target (every 15 minutes). */
function foCmTick() {
  const lock = LockService.getScriptLock(); if (!lock.tryLock(20000)) return;
  try { foCmScheduleTick_(); } catch (e) { foAppend_('Jobs', { job: 'schedules', started: foNow_(), finished: foNow_(), status: 'failed', detail: String(e && e.message || e).slice(0, 900) }); }
  finally { foFlush_(); lock.releaseLock(); }
}
function foCmEnsureTick_() {
  try { if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'foCmTick')) ScriptApp.newTrigger('foCmTick').timeBased().everyMinutes(15).create(); } catch (e) {}
}

// ---------------------------------------------------------------- MakeMyTrip per-adult prices (occupancy ladder) ----------------
/**
 * MakeMyTrip / Goibibo sell one price per number of adults up to the room's base occupancy, then extra adult / extra child charges.
 * Profile per villa (script property FO_CM_OCC): base_adults, max_adults, max_children, step (₹ or % less per adult fewer), extra_adult, extra_child.
 * A night's grid (InventoryCalendar.occ) overrides the ladder: {"1": ₹, …, "<base>": ₹, "xa": ₹ per extra adult, "xc": ₹ per child}.
 */
function foCmOccProfiles_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('FO_CM_OCC') || '{}') || {}; } catch (e) { return {}; } }
function foCmOccProfile_(villa) {
  const p = foCmOccProfiles_()[villa] || {}, base = Math.round(foNum_(p.base_adults)) || null;
  return { base_adults: base, max_adults: Math.max(base || 0, Math.round(foNum_(p.max_adults)) || base || 0), max_children: Math.round(foNum_(p.max_children)) || 0,
    step_mode: p.step_mode === 'pct' ? 'pct' : 'amt', step: Math.max(0, foNum_(p.step)), extra_adult: Math.max(0, foNum_(p.extra_adult)), extra_child: Math.max(0, foNum_(p.extra_child)) };
}
function foCmOccClean_(o) {
  const out = {}; Object.keys(o || {}).forEach(k => { if ((/^\d{1,2}$/.test(k) && +k >= 1 && +k <= 20 || k === 'xa' || k === 'xc' || k === 'nb') && foHasNum_(o[k])) out[k] = Math.round(foNum_(o[k])); });   // nb = MakeMyTrip's own net for the base price (read only)
  return out;
}
/** A smaller party must never pay more than a bigger one; prices ₹500–₹2,00,000 (the agent's own limits); extra charges 0–₹50,000. */
function foCmOccCheck_(o) {
  const ks = Object.keys(o || {}).filter(k => /^\d+$/.test(k)).map(Number).sort((a, b) => a - b);
  for (let i = 0; i < ks.length; i++) {
    const v = foNum_(o[ks[i]]); if (!(v >= 500 && v <= 200000)) return ks[i] + ' adult' + (ks[i] > 1 ? 's' : '') + ': price must be ₹500–₹2,00,000';
    if (i && v < foNum_(o[ks[i - 1]])) return ks[i] + ' adults (' + foCmInr_(v) + ') cannot cost less than ' + ks[i - 1] + ' (' + foCmInr_(o[ks[i - 1]]) + ')';
  }
  if (['xa', 'xc'].some(k => o[k] !== undefined && !(foNum_(o[k]) >= 0 && foNum_(o[k]) <= 50000))) return 'Extra adult / child charges must be ₹0–₹50,000';
  return '';
}
/** The full grid for a base-occupancy price: the night's own grid where filled, else the profile's step below the base. */
/** Every MakeMyTrip box × f (a % change): prices rounded to ₹50 (min ₹500), extra adult / child too; the base box is the channel price; never more for fewer adults. */
function foCmOccScale_(P, grid, f, basePrice) {
  if (!P || !P.base_adults || !grid) return null; const out = {}, b = P.base_adults;
  for (let n = 1; n <= b; n++) out[n] = Math.max(500, foCm50_(foNum_(foHasNum_(grid[n]) ? grid[n] : grid[b]) * f));
  out[b] = basePrice;
  for (let n = b - 1; n >= 1; n--) if (out[n] > out[n + 1]) out[n] = out[n + 1];
  out.xa = Math.max(0, foCm50_(foNum_(foHasNum_(grid.xa) ? grid.xa : P.extra_adult) * f)); out.xc = Math.max(0, foCm50_(foNum_(foHasNum_(grid.xc) ? grid.xc : P.extra_child) * f));
  return out;
}
function foCmOccLadder_(P, basePrice, grid) {
  if (!P || !P.base_adults) return null; const g = grid || {}, out = {}, b = P.base_adults;
  for (let n = 1; n <= b; n++) {
    if (foHasNum_(g[n])) { out[n] = Math.round(foNum_(g[n])); continue; }
    const less = b - n, v = P.step_mode === 'pct' ? basePrice * (1 - P.step / 100 * less) : basePrice - P.step * less;
    out[n] = Math.max(500, foCm50_(v));
  }
  out[b] = Math.round(foNum_(foHasNum_(g[b]) ? g[b] : basePrice));
  for (let n = b - 1; n >= 1; n--) if (out[n] > out[n + 1]) out[n] = out[n + 1];   // never more for fewer adults
  out.xa = Math.round(foHasNum_(g.xa) ? foNum_(g.xa) : P.extra_adult); out.xc = Math.round(foHasNum_(g.xc) ? foNum_(g.xc) : P.extra_child);
  return out;
}
function foCmOccText_(o) {
  const ks = Object.keys(o || {}).filter(k => /^\d+$/.test(k)).sort((a, b) => a - b);
  return ks.map(k => k + ' adult' + (k > 1 ? 's' : '') + ' ' + foCmInr_(o[k])).concat(o && o.xa !== undefined ? ['extra adult ' + foCmInr_(o.xa)] : []).concat(o && o.xc !== undefined ? ['extra child ' + foCmInr_(o.xc)] : []).join(' · ');
}
/** The agent saved the base price but could not fill the per-adult prices: one task with the exact values to type. */
function foCmOccTask_(j) {
  const title = 'Set MakeMyTrip per-adult prices · ' + j.villa + ' · ' + j.date_from + (j.date_to !== j.date_from ? ' → ' + j.date_to : '');
  if (foRows_('CrmTasks').some(t => t.title === title && !t.done)) return;
  foAppend_('CrmTasks', { task_id: foId_('TASK'), title, due: foToday_(), contact_type: '', contact_id: '', done: '', notes: ('Goibibo extranet → Inventory → Bulk update → Rates, these nights: ' + foCmOccText_(foCmJson_(j.occ))).slice(0, 900), created_at: foNow_() });
}
/** f.cm.occ.profile { villa, profile }: the villa's MakeMyTrip occupancy set-up (base adults, ladder step, extra charges). */
function foCmOccProfileSet_(b, user) {
  if (!foRows_('Properties').some(p => p.property_id === b.villa)) return { ok: false, error: 'Choose a villa.' };
  const x = b.profile || {}, base = Math.round(foNum_(x.base_adults)), max = Math.round(foNum_(x.max_adults)) || base;
  if (!(base >= 1 && base <= 20)) return { ok: false, error: 'Base occupancy must be 1–20 adults (as set on MakeMyTrip).' };
  if (max < base || max > 30) return { ok: false, error: 'Maximum adults must be at least the base and at most 30.' };
  const step = foNum_(x.step), mode = x.step_mode === 'pct' ? 'pct' : 'amt';
  if (!(step >= 0 && (mode === 'pct' ? step <= 30 : step <= 20000))) return { ok: false, error: mode === 'pct' ? 'Step must be 0–30 % per adult.' : 'Step must be ₹0–₹20,000 per adult.' };
  const all = foCmOccProfiles_();
  all[b.villa] = { base_adults: base, max_adults: max, max_children: Math.max(0, Math.min(20, Math.round(foNum_(x.max_children)))), step_mode: mode, step, extra_adult: Math.max(0, Math.round(foNum_(x.extra_adult))), extra_child: Math.max(0, Math.round(foNum_(x.extra_child))), updated_at: foNow_() };
  PropertiesService.getScriptProperties().setProperty('FO_CM_OCC', JSON.stringify(all));
  foAudit_(user.email, 'cm_occ_profile', b.villa + ' ' + JSON.stringify(all[b.villa]), 'ok'); foTouch_();
  return { result: { villa: b.villa, profile: foCmOccProfile_(b.villa) } };
}
/**
 * f.cm.occ.save { villa, grids: { 'YYYY-MM-DD': { "1": ₹, …, "xa": ₹, "xc": ₹ } | null }, approve, force, preview }:
 * the MakeMyTrip rate screen, night by night. null clears a night back to the ladder. Saves the nights and queues MakeMyTrip jobs.
 */
function foCmOccSave_(b, user) {
  const villa = String(b.villa || ''); if (!foRows_('Properties').some(p => p.property_id === villa)) return { ok: false, error: 'Choose a villa.' };
  const P = foCmOccProfile_(villa); if (!P.base_adults) return { ok: false, error: 'Set the villa\'s MakeMyTrip base occupancy first.' };
  const today = foToday_(), grids = b.grids || {}, dates = Object.keys(grids).map(foDate_).filter(d => d && d >= today && d <= FoMetrics.addDays(today, 365)).sort();
  if (!dates.length) return { ok: false, error: 'Change at least one night.' };
  const errs = [], clean = {};
  dates.forEach(d => { if (grids[d] === null) { clean[d] = null; return; } const g = foCmOccClean_(grids[d]); delete g.nb; if (!foHasNum_(g[P.base_adults])) { errs.push(d + ': fill the ' + P.base_adults + '-adult (base) price'); return; } const bad = foCmOccCheck_(g); if (bad) errs.push(d + ': ' + bad); else clean[d] = g; });
  if (errs.length) return { ok: false, error: errs.slice(0, 4).join(' · ') };
  const s = foCmSettings_(), st = s.mmt, D = foDataLoad_(), out = { nights: dates.length, created: [], errors: [], outside: [], earn: {}, preview: !!b.preview };
  if (!st) return { ok: false, error: 'MakeMyTrip is not set up in Settings.' };
  if (!b.preview) foCmAriUpsert_(dates.map(d => ({ villa, date: d, occ: clean[d] ? JSON.stringify(clean[d]) : '' })), user.email);
  const desk = foCmDesk_(D, villa, Math.round((Date.parse(dates[dates.length - 1]) - Date.parse(today)) / 864e5) + 1) || [], byDate = {}; desk.forEach(n => { byDate[n.date] = n; });
  const nights = dates.map(d => {
    const n = byDate[d], c = n && n.channels.mmt; if (!c) return null;
    const grid = clean[d] ? foCmOccLadder_(P, clean[d][P.base_adults], clean[d]) : c.occ, value = clean[d] ? clean[d][P.base_adults] : c.list;
    if (value < c.lo || value > c.hi) out.outside.push(d + ' ₹' + value + ' (band ₹' + c.lo + '–₹' + c.hi + ')');
    out.earn[d] = {}; Object.keys(grid).filter(k => /^\d+$/.test(k)).forEach(k => { out.earn[d][k] = foCmKeep_(st, grid[k], d); });
    return { date: d, value, occ: grid, old: c.live != null ? c.live : c.last, lo: c.lo, hi: c.hi };
  }).filter(Boolean);
  if (b.preview) return { result: out };
  if (st.enabled) foCmRanges_(nights).forEach(r => {
    const res = foCmCreate_({ type: 'rate', villa, channel: 'mmt', date_from: r.from, date_to: r.to, old_value: r.old, new_value: r.value, lo: r.lo, hi: r.hi, occ: r.occ, force: !!b.force, reason: 'manual', mode: st.mode,
      state: b.approve ? 'queued' : 'proposed', approved_by: b.approve ? user.email : '' }, user.email, foRows_('ChannelJobs'));
    if (res.job) out.created.push(res.job.job_id); else out.errors.push(r.from + (r.to !== r.from ? '→' + r.to : '') + ': ' + (res.duplicate ? 'already queued' : res.outside ? res.error + ' (tick "send anyway" to use your price)' : res.error));
  });
  else out.errors.push('MakeMyTrip is switched off in Settings: nights saved, nothing sent');
  foAudit_(user.email, 'cm_occ_save', villa + ' ' + dates[0] + '→' + dates[dates.length - 1] + ' · ' + out.created.length + ' jobs', 'ok'); foTouch_();
  return { result: out };
}

// ---------------------------------------------------------------- portal reads ----------------
function foCmCalendar_(b) {
  const D = foDataLoad_(), villa = String(b.villa || ''), cfg = FoDesk.settings(D), v = villa || cfg.properties[0];
  return { villa: v, desk: foCmDesk_(D, v, Math.min(b.long ? 366 : FO_CM.HORIZON, foNum_(b.days) || FO_CM.HORIZON)), settings: foCmSettings_(), parity: foCmParity_(D, v, 30) };
}
function foCmRatedesk_(b) { return foCmCalendar_(Object.assign({}, b, { days: b.days || 30 })); }
/** Bundle part (f.data): everything the Channel Manager screens need; no guest data (reservations are allowlisted). */
function foCmBundle_() {
  const today = foToday_(), s = foCmSettings_(true), settings = {}; Object.keys(s).forEach(k => { settings[k] = Object.assign({}, s[k]); delete settings[k]._row; });
  const strip = r => { delete r._row; return r; };
  return { settings, auto_rooms: foCmAutoRooms_(), global_paused: foCmGlobalPaused_(), heartbeat: foCmHeartbeatGet_(), sessions: foCmSessionSummary_(), agent_key: !!PropertiesService.getScriptProperties().getProperty('FO_AGENT_KEY'),
    listings: foRows_('Listings').map(strip), jobs: foRows_('ChannelJobs').filter(j => FO_CM.OPEN.indexOf(j.state) >= 0 || String(j.created_at) >= FoMetrics.addDays(today, -14)).slice(-800).map(strip),
    state: foRows_('ChannelState').filter(r => String(r.date).slice(0, 10) >= today && String(r.date).slice(0, 10) < FoMetrics.addDays(today, 366)).map(strip), signin_url: foCmSigninUrl_(), cloud: foCloudStatus_(), reconcile: (() => { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('FO_CM_RECON') || 'null'); } catch (e) { return null; } })(), reservations: foRows_('ChannelReservations').filter(r => String(r.checkout) >= FoMetrics.addDays(today, -30)).map(strip),
    ical: foCmIcalUrls_(), agent_online: foCmAgentOnline_(), rate_plans: foRows_('RatePlans').map(strip),
    earn: (() => { const o = {}; Object.keys(settings).forEach(k => { o[k] = s[k].earn; }); return o; })(),
    fee_stats: (() => { try { const D = { bookings: foRows_('Bookings') }, o = {};   // rows only: calling foDataLoad_ here re-entered the bundle build (14–17 Dec hourly timeouts)
       FO_CM.CHANNELS.forEach(c => { o[c] = FoMetrics.feeStats(D, c === 'mmt' ? ['MakeMyTrip', 'Goibibo'] : [FO_CM.LEDGER[c]], FoMetrics.addDays(today, -365)); }); return o; } catch (e) { return {}; } })(),
    schedules: foRows_('PriceSchedules').filter(r => r.status !== 'deleted').map(strip), occ_profiles: (() => { const o = {}; foRows_('Properties').forEach(p => { o[p.property_id] = foCmOccProfile_(p.property_id); }); return o; })(),
    now_hm: foCmNowHm_(),
    ari: foRows_('InventoryCalendar').filter(r => String(r.date).slice(0, 10) >= today).map(strip),
    links: (() => { const o = {}; foRows_('Properties').forEach(p => FO_CM.CHANNELS.forEach(c => { const u = foCmExtranetLink_(p.property_id, c); if (u) o[p.property_id + '|' + c] = u; })); return o; })() };
}

// ---------------------------------------------------------------- iCal export (official calendar sync safety net) ----------------
function foCmIcalToken_(b, user) {
  const p = PropertiesService.getScriptProperties(); p.setProperty('FO_CM_ICAL', foRandom_() + foRandom_());
  foAudit_(user.email, 'cm_ical_token', 'new feed links (old links stop working)', 'ok'); foTouch_();
  return { ical: foCmIcalUrls_() };
}
function foCmIcalUrls_() {
  const t = PropertiesService.getScriptProperties().getProperty('FO_CM_ICAL'); if (!t) return {};
  let base = ''; try { base = ScriptApp.getService().getUrl(); } catch (e) {}
  const out = {}; foRows_('Properties').forEach(p => { out[p.property_id] = (base || 'https://script.google.com/macros/s/…/exec') + '?ical=' + encodeURIComponent(p.property_id) + '&t=' + t; });
  return out;
}
/** doGet hook (Code.gs): busy nights only, no guest data. Returns null when the request is not for a feed. */
function foCmIcal_(e) {
  const prm = (e && e.parameter) || {}; if (!prm.ical) return null;
  const t = PropertiesService.getScriptProperties().getProperty('FO_CM_ICAL');
  if (!t || !foSafeEqual_(String(prm.t || ''), t)) return ContentService.createTextOutput('Not found').setMimeType(ContentService.MimeType.TEXT);
  const villa = String(prm.ical), D = foDataLoad_(), ev = [], stamp = foNow_().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  (D.bookings || []).filter(b => b.property_id === villa && ['confirmed', 'tentative'].indexOf(b.status) >= 0 && b.checkout >= foToday_()).forEach(b => ev.push([b.checkin, b.checkout, 'Booked', b.booking_id]));
  (D.blocks || []).filter(b => b.property_id === villa && b.end >= foToday_()).forEach(b => ev.push([b.start, b.end, 'Not available', 'BLK-' + b.start]));
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//AP Villas//Channel Manager//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:AP Villas ' + villa];
  ev.forEach(x => lines.push('BEGIN:VEVENT', 'UID:' + foHmac_('ical:' + x[3]).slice(0, 24) + '@apvillasandresorts.in', 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + x[0].replace(/-/g, ''), 'DTEND;VALUE=DATE:' + x[1].replace(/-/g, ''), 'SUMMARY:' + x[2], 'END:VEVENT'));
  lines.push('END:VCALENDAR');
  return ContentService.createTextOutput(lines.join('\r\n')).setMimeType(ContentService.MimeType.ICAL);
}

// ---------------------------------------------------------------- hourly ----------------
/** foHourly: availability sync every hour; pricing proposals once a day (after the 07:00 desk run) for the next 30 nights. */
function foCmHourly_() {
  if (!foRows_('Listings').some(r => r.role === 'own') && !(typeof foCxActive_ === 'function' && foCxActive_())) return 'no own listings yet';   // FoChannelApi.gs: API channels need no browser listing
  const out = { availability: foCmSyncAvailability_('system') }, p = PropertiesService.getScriptProperties(), today = foToday_(), hb = foCmHeartbeatGet_(), hour = Number(Utilities.formatDate(new Date(), FO.TZ, 'H'));
  if (hb && Date.now() - Date.parse(hb.at) > FO_CM.OFFLINE_MIN * 60000) foCmAlert_('offline', { message: hb.at });
  if (p.getProperty('FO_CM_RECON_DAY') !== today && hour >= FO_CM.RECON_HOUR) { out.reconcile = foCmReconcile_('reconciler'); p.setProperty('FO_CM_RECON_DAY', today); }
  const slot = FO_CM.PROPOSE_HOURS.filter(h => hour >= h).pop(), slotKey = slot == null ? '' : today + '@' + slot;
  if (slotKey && p.getProperty('FO_CM_PROPOSED') !== slotKey) { out.pricing = foCmProposeFromDesk_('system', { days: 30 }); p.setProperty('FO_CM_PROPOSED', slotKey); }
  out.schedules = foCmScheduleTick_(); foCmEnsureTick_();   // backup for the 15-minute tick
  out.assist = foCmAssistAlert_();
  return JSON.stringify(out);
}
