/**
 * AP Villas Founder OS · AP Channel Manager, API connection (added to the e-check-in Apps Script project after FoChannels.gs and FoCore.gs,
 * before F.gs, FoCamTools.gs and FoCamIntel.gs).
 *
 * The channel manager's jobs (prices, open/close, minimum stay, units) can go out through a certified channel manager's REST API instead of
 * the browser agent. First provider: Aiosell (Indian channel manager, PMS-to-CM API: MakeMyTrip/Goibibo, Booking.com, Airbnb, Agoda …).
 * Founder OS stays the brain and the PMS: the same jobs, approvals, bands, dry run and kill switch apply. What changes:
 * - A channel switched to "API" in Channel Manager → Connection is sent by this file every 5 minutes (and at once on "Send now"),
 *   never handed to the browser agent. Other channels keep using the agent or Phone assist.
 * - Prices go per channel (toChannels), so each OTA gets its own list price (net ÷ keep share). Open/close and restrictions go per channel
 *   as stop-sell. Units left go to the shared pool once for all channels (that is what stops double bookings).
 * - Reservations from every channel are fetched every 5 minutes (and can be pushed to the web app by the channel manager), go into the
 *   ledger with the channel's own commission, taxes, TCS and TDS, and close the villa's nights on the other channels.
 * Config: script property FO_CX (JSON, no secrets) · FO_CX_SECRET (API credential, write-only from the portal) · FO_CX_HOOK (webhook token).
 * The push webhook (foCxWebhook_) needs one line in doPost (docs/echeckin-apps-script.gs) and is not wired yet: bookings are fetched every 5 minutes.
 * A job is "done" when the channel manager accepted it (read_back "accepted by Aiosell"); the nightly reconciler and the channel's own
 * read-backs still check what guests see.
 */
const FO_CX = {
  PROVIDERS: { aiosell: { name: 'Aiosell', base: 'https://live.aiosell.com/api/v2/cm' } },
  // our channel key → the channel manager's channel name (toChannels) and the names it uses on reservations
  OTA: { mmt: { to: 'makemytrip', match: /makemytrip|goibibo|mmt|go-?mmt/i, ledger: 'MakeMyTrip' }, booking: { to: 'booking.com', match: /booking/i, ledger: 'Booking.com' },
    airbnb: { to: 'airbnb', match: /airbnb/i, ledger: 'Airbnb' }, agoda: { to: 'agoda', match: /agoda/i, ledger: 'Agoda' } },
  PULL_MAX: 40, RES_DAYS: 3, HORIZON: 400, AUTH: ['none', 'bearer', 'basic', 'header'],
};

// ---------------------------------------------------------------- config ----------------
function foCxConf_() {
  let c = {}; try { c = JSON.parse(PropertiesService.getScriptProperties().getProperty('FO_CX') || '{}') || {}; } catch (e) { c = {}; }
  c.provider = FO_CX.PROVIDERS[c.provider] ? c.provider : ''; c.on = c.on || {}; c.rooms = c.rooms || {}; c.to = c.to || {};
  c.auth = FO_CX.AUTH.indexOf(c.auth) >= 0 ? c.auth : 'none';
  return c;
}
function foCxSecret_() { return PropertiesService.getScriptProperties().getProperty('FO_CX_SECRET') || ''; }
/** Rooms mapped for a villa: [{ unit, room, plan, plans: { channel: rateplanCode }, occ: { adults: rateplanCode }, factor }]. */
function foCxRooms_(villa, c) { c = c || foCxConf_(); const r = c.rooms[villa]; return (Array.isArray(r) ? r : r ? [r] : []).filter(x => x && x.room); }
/** The connection is usable: a provider, a hotel code and the partner id are set. */
function foCxReady_(c) { c = c || foCxConf_(); return !!(c.provider && c.hotel_code && c.partner); }
/** This channel's jobs go through the API (not the browser agent). */
function foCxOn_(ch, c) { c = c || foCxConf_(); return foCxReady_(c) && c.on[ch] === true; }
function foCxActive_() { const c = foCxConf_(); return foCxReady_(c) && Object.keys(c.on).some(k => c.on[k] === true); }
function foCxToName_(ch, c) { return (c.to && c.to[ch]) || (FO_CX.OTA[ch] || {}).to || ch; }

// ---------------------------------------------------------------- HTTP ----------------
/** POST {base}/{path}/{partner} with the configured credential. Returns { ok, code, json, error }. Never logs the credential. */
function foCxCall_(path, body, c) {
  c = c || foCxConf_();
  const base = String(c.base || FO_CX.PROVIDERS[c.provider || 'aiosell'].base).replace(/\/+$/, ''), url = base + '/' + path + '/' + encodeURIComponent(c.partner || '');
  const headers = {}, sec = foCxSecret_();
  if (c.auth === 'bearer' && sec) headers.Authorization = 'Bearer ' + sec;
  if (c.auth === 'basic' && sec) headers.Authorization = 'Basic ' + Utilities.base64Encode(sec);
  if (c.auth === 'header' && sec) headers[String(c.auth_header || 'X-API-KEY').replace(/[^A-Za-z0-9-]/g, '') || 'X-API-KEY'] = sec;
  let res;
  try { res = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', payload: JSON.stringify(body), headers, muteHttpExceptions: true }); }
  catch (e) { return { ok: false, code: 0, error: 'network: ' + String(e && e.message || e).slice(0, 160) }; }
  const code = res.getResponseCode(), text = String(res.getContentText() || '');
  let json = null; try { json = JSON.parse(text); } catch (e) {}
  const ok = code >= 200 && code < 300 && (json == null || Array.isArray(json) || json.success !== false);
  return { ok, code, json, error: ok ? '' : ((json && (json.message || json.error)) || text || ('HTTP ' + code)).toString().slice(0, 200) };
}

// ---------------------------------------------------------------- jobs → payloads ----------------
const foCx50_ = v => Math.round(v / 50) * 50;
/** Nights a booking holds per unit (allotted suite) and how many stays are not allotted yet: villa → date → { units: {unit:1}, loose }. */
function foCxHeld_(villa, from, to) {
  const out = {};
  foRows_('Bookings').forEach(b => {
    if (b.property_id !== villa || ['confirmed', 'tentative'].indexOf(b.status) < 0) return;
    for (let d = b.checkin; d < b.checkout; d = FoMetrics.addDays(d, 1)) {
      if (d < from || d > to) continue; const o = out[d] = out[d] || { units: {}, loose: 0 };
      if (b.unit) o.units[b.unit] = 1; else o.loose++;
    }
  });
  return out;
}
/** Units left on a night → available per mapped room. Never more rooms open than units left; allotted suites stay shut. */
function foCxRoomAvail_(rooms, left, held) {
  const free = rooms.map(r => (r.unit && held.units[r.unit] ? 0 : 1)); let loose = held.loose || 0;
  for (let i = free.length - 1; i >= 0 && loose > 0; i--) if (free[i]) { free[i] = 0; loose--; }
  let open = free.reduce((a, x) => a + x, 0);
  for (let i = free.length - 1; i >= 0 && open > left; i--) if (free[i]) { free[i] = 0; open--; }
  return free;
}
/** One job → one API call body (path + JSON). Returns { path, body, summary } or { error }. */
function foCxPayload_(j, c) {
  c = c || foCxConf_();
  const rooms = foCxRooms_(j.villa, c); if (!rooms.length) return { error: 'This villa is not mapped to a channel manager room yet (Channel Manager → Connection).' };
  const hotelCode = String(c.hotel_code), to = [foCxToName_(j.channel, c)], span = { startDate: j.date_from, endDate: j.date_to };
  if (j.type === 'rate') {
    const v = foNum_(j.new_value), occ = j.occ ? foCmJson_(j.occ) : null, rates = [];
    let planExt = '';
    if (j.rate_plan) { const p = foRows_('RatePlans').find(x => x.plan_id === j.rate_plan); try { planExt = (JSON.parse((p && p.ext_ids) || '{}'))[j.channel] || ''; } catch (e) {} if (!planExt) return { error: 'Rate plan ' + j.rate_plan + ' has no channel manager code for ' + FO_CM.NAMES[j.channel] + '.' }; }
    rooms.forEach(r => {
      const f = foHasNum_(r.factor) && foNum_(r.factor) > 0 ? foNum_(r.factor) : 1, plan = planExt || (r.plans && r.plans[j.channel]) || r.plan;
      if (!plan) return;
      if (occ && r.occ && j.channel === 'mmt' && !planExt) {   // MakeMyTrip per-adult prices: one rate plan per number of adults when mapped
        Object.keys(r.occ).forEach(a => { const p = foHasNum_(occ[a]) ? foNum_(occ[a]) : null; if (p != null) rates.push({ roomCode: r.room, rateplanCode: r.occ[a], rate: foCx50_(p * f) }); });
      } else rates.push({ roomCode: r.room, rateplanCode: plan, rate: foCx50_(v * f) });
    });
    if (!rates.length) return { error: 'No rate plan code mapped for ' + FO_CM.NAMES[j.channel] + '.' };
    return { path: 'update-rates', body: { hotelCode, toChannels: to, updates: [Object.assign({}, span, { rates })] }, summary: rates.map(x => x.roomCode + ' ₹' + x.rate).join(', ') };
  }
  if (j.type === 'inventory') {   // the shared pool: the same units-left number for every channel, sent once per night range
    const left = Math.max(0, Math.round(foNum_(j.new_value))), held = foCxHeld_(j.villa, j.date_from, j.date_to), updates = [];
    if (rooms.length === 1) updates.push(Object.assign({}, span, { rooms: [{ roomCode: rooms[0].room, available: left }] }));
    else for (let d = j.date_from; d <= j.date_to; d = FoMetrics.addDays(d, 1)) { const a = foCxRoomAvail_(rooms, left, held[d] || { units: {}, loose: 0 }); updates.push({ startDate: d, endDate: d, rooms: rooms.map((r, i) => ({ roomCode: r.room, available: a[i] })) }); }
    return { path: 'update', body: { hotelCode, updates }, summary: 'units left ' + left };
  }
  const rs = {};
  if (j.type === 'open' || j.type === 'close') rs.stopSell = j.type === 'close';
  else if (j.type === 'stop_sell') rs.stopSell = String(j.new_value) === 'on';
  else if (j.type === 'min_stay') rs.minimumStay = Math.round(foNum_(j.new_value));
  else if (j.type === 'max_stay') rs.maximumStay = foNum_(j.new_value) > 0 ? Math.round(foNum_(j.new_value)) : null;
  else if (j.type === 'cta') rs.closeOnArrival = String(j.new_value) === 'on';
  else if (j.type === 'ctd') rs.closeOnDeparture = String(j.new_value) === 'on';
  else return { error: 'Unknown change type ' + j.type };
  return { path: 'update', body: { hotelCode, toChannels: to, updates: [Object.assign({}, span, { rooms: rooms.map(r => ({ roomCode: r.room, restrictions: rs })) })] }, summary: JSON.stringify(rs) };
}

// ---------------------------------------------------------------- sending ----------------
let foCmMayRunAll_ = null;   // the original rule (FoChannels.gs), kept by the install below: the browser agent's copy skips API channels
/**
 * Sends every queued job of the API channels (oldest first; booking closures first) and reports it through the same state machine
 * the agent uses (foCmReport_), so retries, needs-human, alerts and ChannelState stay as they are.
 */
function foCxSend_(opts) {
  opts = opts || {};
  const c = foCxConf_(); if (!foCxReady_(c)) return { skipped: 'not connected' };
  if (foCmGlobalPaused_()) return { skipped: 'kill switch' };
  const lock = LockService.getScriptLock(); if (!lock.tryLock(20000)) return { skipped: 'busy' };
  const out = { sent: 0, dry: 0, failed: 0, held: 0 }, claimed = [];
  try {
    const s = foCmSettings_(), now = Date.now(), nowIso = foNow_(), mayRun = foCmMayRunAll_ || foCmMayRun_;
    const all = foRows_('ChannelJobs'), save = j => { const r = j._row; delete j._row; foUpdate_('ChannelJobs', r, j); j._row = r; };
    all.forEach(j => {   // the same housekeeping the agent's pull does, for API channels only
      if (!foCxOn_(j.channel, c)) return;
      if ((j.state === 'running' || j.state === 'verifying') && j.lease_until && Date.parse(j.lease_until) < now) { j.state = 'failed'; j.error_code = 'lease_expired'; j.failed_at = nowIso; save(j); }
      if (j.state === 'failed' && j.failed_at && now - Date.parse(j.failed_at) >= FO_CM.RETRY_MIN * 60000) { if (foNum_(j.attempts) < 2) { j.state = 'queued'; j.claimed_by = ''; } else { j.state = 'needs_human'; foCmAlert_('needs_human', j); } save(j); }
    });
    const live = ch => s[ch] && s[ch].enabled && !s[ch].paused && foCxOn_(ch, c);
    const ready = all.filter(j => j.state === 'queued' && live(j.channel) && mayRun(j, s))
      .sort((a, b) => (a.reason === 'booking_elsewhere' ? 0 : 1) - (b.reason === 'booking_elsewhere' ? 0 : 1) || (String(a.created_at) < String(b.created_at) ? -1 : 1)).slice(0, opts.max || FO_CX.PULL_MAX);
    const lease = new Date(now + FO_CM.LEASE_MIN * 60000).toISOString();
    ready.forEach(j => { j.state = 'running'; j.claimed_by = 'api:' + c.provider; j.lease_until = lease; j.attempts = foNum_(j.attempts) + 1; save(j); claimed.push(j); });
  } finally { foFlush_(); lock.releaseLock(); }
  // the HTTP calls run outside the lock; one inventory call covers every channel, so the same pool update is sent once
  const s = foCmSettings_(), poolSent = {};
  claimed.forEach(j => {
    const p = foCxPayload_(j, c), agent_id = 'api:' + c.provider;
    if (p.error) { foCmReport_({ job_id: j.job_id, agent_id, result: 'failed', error_code: 'not_mapped', message: p.error }); out.failed++; return; }
    if (s[j.channel] && s[j.channel].dryRun) {
      foCmReport_({ job_id: j.job_id, agent_id, result: 'dry_run', message: '' });
      const d = foRows_('ChannelJobs').find(x => x.job_id === j.job_id);   // the agent's dry-run wording speaks of a form; say what really happened
      if (d) { d.message = 'Dry run: ' + FO_CX.PROVIDERS[c.provider].name + ' call prepared, not sent: ' + p.summary; const r = d._row; delete d._row; foUpdate_('ChannelJobs', r, d); }
      out.dry++; return;
    }
    const pk = p.path + '|' + JSON.stringify(p.body);
    const r = poolSent[pk] || foCxCall_(p.path, p.body, c); if (j.type === 'inventory') poolSent[pk] = r;
    if (r.ok) { foCmReport_({ job_id: j.job_id, agent_id, result: 'done', read_back: String(j.new_value), message: 'Accepted by ' + FO_CX.PROVIDERS[c.provider].name + ' (' + p.summary + ').' }); out.sent++; }
    else {
      foCmReport_({ job_id: j.job_id, agent_id, result: 'failed', error_code: 'api_' + (r.code || 'net'), message: r.error }); out.failed++;
      if (r.code === 401 || r.code === 403) { foCmPauseChannel_(j.channel, 'channel manager refused the credential'); foCxMailOnce_('auth_' + j.channel, FO_CM.NAMES[j.channel] + ' is paused: ' + FO_CX.PROVIDERS[c.provider].name + ' refused the API credential (' + r.error + '). Check it in Channel Manager → Connection, then press Resume.'); }
    }
  });
  foCxStamp_('send', out); foTouch_();
  return out;
}

// ---------------------------------------------------------------- reservations ----------------
/** Our channel key for a channel manager channel name ('' when it is not one of ours, e.g. the booking engine). */
function foCxChannelOf_(name) { const n = String(name || ''); return Object.keys(FO_CX.OTA).find(k => FO_CX.OTA[k].match.test(n)) || ''; }
/** Villa for a room code, from the mapping. */
function foCxVillaOf_(room, c) { let v = ''; Object.keys(c.rooms || {}).forEach(k => { if (foCxRooms_(k, c).some(r => String(r.room) === String(room))) v = k; }); return v; }
/** Unit (suite) for a room code. */
function foCxUnitOf_(villa, room, c) { const r = foCxRooms_(villa, c).find(x => String(x.room) === String(room)); return (r && r.unit) || ''; }
/** One channel manager booking (fetched or pushed) → ChannelReservations + ledger. Returns 'created' | 'changed' | 'unchanged' | 'failed' | 'skipped'. */
function foCxIngestOne_(raw, c, ctx) {
  if (!raw || typeof raw !== 'object') return 'skipped';
  const id = foClean_(raw.bookingId || raw.cmBookingId, 60); if (!id) return 'skipped';
  const firstRoom = (Array.isArray(raw.rooms) && raw.rooms[0]) || {}, villa = foCxVillaOf_(firstRoom.roomCode, c);
  const ch = foCxChannelOf_(raw.channel), ledger = ch ? FO_CX.OTA[ch].ledger : (foClean_(raw.channel, 30) || 'Channel manager');
  const action = String(raw.action || 'book').toLowerCase(), status = action === 'cancel' ? 'cancelled' : 'confirmed';
  const prev = ctx.have[(ch || 'other') + '|' + id];
  if (action === 'cancel' && !raw.checkin && prev) { raw.checkin = prev.checkin; raw.checkout = prev.checkout; }
  const amt = raw.amount || {}, adults = (raw.rooms || []).reduce((a, r) => a + foNum_((r.occupancy || {}).adults), 0), kids = (raw.rooms || []).reduce((a, r) => a + foNum_((r.occupancy || {}).children), 0);
  const gross = foHasNum_(amt.amountAfterTax) ? foNum_(amt.amountAfterTax) : foHasNum_(amt.amountBeforeTax) ? foNum_(amt.amountBeforeTax) : '';
  const row = { reservation_id: id, channel: ch || 'other', villa: villa || (prev && prev.villa) || '', checkin: foDate_(raw.checkin), checkout: foDate_(raw.checkout), amount: gross,
    currency: foClean_(amt.currency || 'INR', 3).toUpperCase() || 'INR', status, read_at: foNow_() };
  if (!row.checkin || !row.checkout) return 'failed';
  if (prev) foUpdate_('ChannelReservations', prev._row, Object.assign({}, row)); else { foAppend_('ChannelReservations', row); ctx.have[row.channel + '|' + id] = row; }
  const villaName = (ctx.props.find(p => p.property_id === row.villa) || {}).name || '';
  const g = raw.guest || {}, name = [g.firstName, g.lastName].filter(Boolean).join(' ').trim() || foClean_(firstRoom.guestName, 80);
  const notes = ['Via ' + FO_CX.PROVIDERS[c.provider].name + (raw.cmBookingId && raw.cmBookingId !== id ? ' (' + foClean_(raw.cmBookingId, 40) + ')' : ''), raw.pah === true ? 'Pay at hotel' : raw.pah === false ? 'Prepaid' : '',
    foHasNum_(amt.tcs) ? 'TCS ₹' + foNum_(amt.tcs) : '', foHasNum_(amt.tds) ? 'TDS ₹' + foNum_(amt.tds) : '', raw.specialRequests ? 'Request: ' + foClean_(raw.specialRequests, 160) : ''].filter(Boolean).join(' · ');
  // origin_ref is the same reference the browser agent's reads use, so a stay it already saved is matched
  const rec = { origin: 'channel_agent', origin_ref: (ch || 'other') + '|' + id, channel: ledger, external_id: id, property_name: villaName, checkin: row.checkin, checkout: row.checkout,
    status, gross_amount: gross, commission: foHasNum_(amt.commission) ? foNum_(amt.commission) : undefined, taxes: foHasNum_(amt.tax) ? foNum_(amt.tax) : '',
    adults: adults || '', children: kids || '', created_at: foClean_(raw.bookedOn, 30), created_basis: raw.bookedOn ? 'source' : 'channel', notes,
    guest: { name, phone: foClean_(g.phone, 20), email: foClean_(g.email, 120) } };
  const res = foIngest_(rec, ctx.ing);
  if (res === 'created' || res === 'changed') {   // the suite the guest booked becomes the allotment when the ledger has none
    const unit = villa ? foCxUnitOf_(villa, firstRoom.roomCode, c) : '';
    if (unit) { const b = foRows_('Bookings').find(x => x.origin_ref === rec.origin_ref); if (b && !b.unit) { b.unit = unit; const r = b._row; delete b._row; foUpdate_('Bookings', r, b); } }
  }
  if (res === 'changed') foCmAlert_('res_change', { channel: ch, villa: (villaName || row.villa) + ' ' + id + (status === 'cancelled' ? ' (cancelled)' : ''), message: status === 'cancelled' ? 'cancelled. Re-opening those nights is waiting for your approval.' : 'now ' + row.checkin + ' to ' + row.checkout + '. The new nights are being closed on the other channels.' });
  return res;
}
function foCxIngestCtx_() {
  const have = {}; foRows_('ChannelReservations').forEach(r => { have[r.channel + '|' + r.reservation_id] = r; });
  return { have, props: foRows_('Properties'), ing: foCtx_('channel-manager') };
}
/** Fetch the last few days of reservations (every 5 minutes) and ingest them. */
function foCxFetchReservations_() {
  const c = foCxConf_(); if (!foCxReady_(c) || !foCxActive_()) return { skipped: 'not connected' };
  const today = foToday_(), r = foCxCall_('data', { type: 'reservation', hotelCode: String(c.hotel_code), startDate: FoMetrics.addDays(today, -FO_CX.RES_DAYS), endDate: today }, c);
  if (!r.ok) { foCxStamp_('res', { error: r.error, code: r.code }); return { error: r.error }; }
  const list = Array.isArray(r.json) ? r.json : (r.json && (r.json.reservations || r.json.data)) || [];
  const ctx = foCxIngestCtx_(), out = { seen: list.length, created: 0, changed: 0, failed: 0 };
  list.slice(0, 300).forEach(x => { const res = foCxIngestOne_(x, c, ctx); if (out[res] !== undefined) out[res]++; });
  if (out.created || out.changed) { FO_MEMO.dirty = true; out.availability = foCmSyncAvailability_('channel-manager'); }
  foCxStamp_('res', out); foTouch_();
  return out;
}
/**
 * Push from the channel manager to the web app: POST …/exec?cx=<token> with one booking (book | modify | cancel).
 * Called from doPost (docs/echeckin-apps-script.gs). The token is compared in constant time; a wrong token changes nothing.
 */
function foCxWebhook_(e) {
  const want = PropertiesService.getScriptProperties().getProperty('FO_CX_HOOK') || '', got = String((e && e.parameter && e.parameter.cx) || '');
  if (!want || !foSafeEqual_(got, want)) return { success: false, message: 'Not accepted' };
  const c = foCxConf_(); if (!foCxReady_(c)) return { success: false, message: 'Not connected' };
  let body = null; try { body = JSON.parse(e.postData.contents); } catch (x) { return { success: false, message: 'Bad JSON' }; }
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    const ctx = foCxIngestCtx_(), res = foCxIngestOne_(body, c, ctx);
    if (res === 'created' || res === 'changed') { FO_MEMO.dirty = true; foCmSyncAvailability_('channel-manager'); }
    foCxStamp_('hook', { result: res }); foFlush_();
    const word = String(body.action || 'book').toLowerCase();
    return res === 'failed' || res === 'skipped' ? { success: false, message: 'Reservation not saved' } : { success: true, message: word === 'cancel' ? 'Reservation Cancelled Successfully' : word === 'modify' ? 'Reservation Modified Successfully' : 'Reservation Updated Successfully' };
  } finally { lock.releaseLock(); }
}

// ---------------------------------------------------------------- trigger, status ----------------
function foCxMailOnce_(key, text) {
  try { const c = CacheService.getScriptCache(); if (c.get('FO_CX_AL_' + key)) return; c.put('FO_CX_AL_' + key, '1', 21600);
    MailApp.sendEmail({ to: foDeskRecipient_(), subject: 'AP Channel Manager · channel manager connection', body: text + '\n\nhttps://www.apvillasandresorts.in/founder/#/channels' }); } catch (e) {}
}
function foCxStamp_(k, v) { try { const p = PropertiesService.getScriptProperties(), o = foCmJson_(p.getProperty('FO_CX_LAST')); o[k] = Object.assign({ at: foNow_() }, v || {}); p.setProperty('FO_CX_LAST', JSON.stringify(o)); } catch (e) {} }
/** Every 5 minutes: send queued jobs, then read new reservations. */
function foCxTick() {
  if (!foCxActive_()) return 'not connected';
  const out = {};
  try { out.send = foCxSend_(); } catch (e) { out.send = String(e && e.message || e).slice(0, 200); }
  try { out.res = foCxFetchReservations_(); } catch (e) { out.res = String(e && e.message || e).slice(0, 200); }
  foFlush_();
  return JSON.stringify(out);
}
function foCxEnsureTick_() {
  try { if (foCxActive_() && !ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'foCxTick')) ScriptApp.newTrigger('foCxTick').timeBased().everyMinutes(5).create(); } catch (e) {}
}
function foCxStatus_() {
  const c = foCxConf_(), p = PropertiesService.getScriptProperties(), safe = JSON.parse(JSON.stringify(c));
  return { provider: c.provider, providers: Object.keys(FO_CX.PROVIDERS).map(k => ({ id: k, name: FO_CX.PROVIDERS[k].name })), hotel_code: c.hotel_code || '', partner: c.partner || '', base: c.base || '', auth: c.auth, auth_header: c.auth_header || '',
    secret_set: !!foCxSecret_(), hook_set: !!p.getProperty('FO_CX_HOOK'), on: safe.on, rooms: safe.rooms, to: safe.to, ready: foCxReady_(c), active: foCxActive_(), last: foCmJson_(p.getProperty('FO_CX_LAST')),
    channels: Object.keys(FO_CX.OTA).map(k => ({ id: k, name: FO_CM.NAMES[k] || k, to: foCxToName_(k, c) })), units: (() => { const o = {}; foRows_('Properties').forEach(x => { o[x.property_id] = (foUnitsOf_(x.property_id) || []).map(u => u[0]); }); return o; })() };
}

// ---------------------------------------------------------------- portal routes ----------------
/** f.cm.api.save: provider, codes, which channels use the API, room mapping; the credential only when typed (never sent back). */
function foCxSave_(b, user) {
  const x = b.api || {}, c = foCxConf_(), next = Object.assign({}, c);
  if (x.provider !== undefined) { if (x.provider && !FO_CX.PROVIDERS[x.provider]) return { ok: false, error: 'Unknown channel manager.' }; next.provider = x.provider || ''; }
  for (const k of ['hotel_code', 'partner']) { if (x[k] === undefined) continue; const v = String(x[k] || '').trim(); if (v && !/^[A-Za-z0-9._-]{1,60}$/.test(v)) return { ok: false, error: (k === 'partner' ? 'Partner id' : 'Hotel code') + ': letters, digits, dot, dash or underscore only.' }; next[k] = v; }
  if (x.base !== undefined) { const v = String(x.base || '').trim(); if (v && !/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[A-Za-z0-9._\/-]*)?$/i.test(v)) return { ok: false, error: 'The API address must start with https://' }; next.base = v; }
  if (x.auth !== undefined) { if (FO_CX.AUTH.indexOf(x.auth) < 0) return { ok: false, error: 'Unknown sign-in type.' }; next.auth = x.auth; }
  if (x.auth_header !== undefined) next.auth_header = String(x.auth_header || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 40);
  if (x.on && typeof x.on === 'object') { next.on = Object.assign({}, c.on); Object.keys(x.on).forEach(k => { if (FO_CX.OTA[k]) next.on[k] = x.on[k] === true; }); }
  if (x.to && typeof x.to === 'object') { next.to = Object.assign({}, c.to); Object.keys(x.to).forEach(k => { if (FO_CX.OTA[k]) next.to[k] = String(x.to[k] || '').trim().slice(0, 40); }); }
  if (x.rooms && typeof x.rooms === 'object') {
    const props = foRows_('Properties').map(p => p.property_id), code = v => String(v == null ? '' : v).trim().slice(0, 60);
    next.rooms = Object.assign({}, c.rooms);
    Object.keys(x.rooms).forEach(v => {
      if (props.indexOf(v) < 0) return;
      const list = (Array.isArray(x.rooms[v]) ? x.rooms[v] : [x.rooms[v]]).filter(r => r && code(r.room)).slice(0, 10).map(r => {
        const o = { room: code(r.room), plan: code(r.plan) };
        if (r.unit) o.unit = code(r.unit);
        if (foHasNum_(r.factor) && foNum_(r.factor) > 0 && foNum_(r.factor) <= 5) o.factor = foNum_(r.factor);
        if (r.plans && typeof r.plans === 'object') { o.plans = {}; Object.keys(r.plans).forEach(k => { if (FO_CX.OTA[k] && code(r.plans[k])) o.plans[k] = code(r.plans[k]); }); }
        if (r.occ && typeof r.occ === 'object') { o.occ = {}; Object.keys(r.occ).forEach(a => { if (/^[1-9]$|^1[0-9]$/.test(a) && code(r.occ[a])) o.occ[a] = code(r.occ[a]); }); if (!Object.keys(o.occ).length) delete o.occ; }
        return o;
      });
      if (list.length) next.rooms[v] = list; else delete next.rooms[v];
    });
  }
  const p = PropertiesService.getScriptProperties();
  if (next.on.agoda === true && FO_CM.CHANNELS.indexOf('agoda') < 0) { FO_CM.CHANNELS.push('agoda'); FO_CM.PLATFORMS.push('agoda'); } p.setProperty('FO_CX', JSON.stringify(next));
  if (x.secret !== undefined && String(x.secret)) p.setProperty('FO_CX_SECRET', String(x.secret).trim().slice(0, 400));
  if (x.secret_clear) p.deleteProperty('FO_CX_SECRET');
  foAudit_(user.email, 'cm_api_save', JSON.stringify({ provider: next.provider, on: next.on, rooms: Object.keys(next.rooms).length, secret: x.secret ? 'changed' : 'kept' }), 'ok');
  foCxEnsureTick_(); foTouch_();
  return { api: foCxStatus_() };
}
/** f.cm.api.test: reads tomorrow's rates from the channel manager. Changes nothing anywhere. */
function foCxTest_(b, user) {
  const c = foCxConf_(); if (!foCxReady_(c)) return { ok: false, error: 'Choose the channel manager and enter the hotel code and partner id first.' };
  const t = FoMetrics.addDays(foToday_(), 1), r = foCxCall_('data', { type: 'rates', hotelCode: String(c.hotel_code), startDate: t, endDate: t }, c);
  foCxStamp_('test', { ok: r.ok, code: r.code, error: r.error }); foAudit_(user.email, 'cm_api_test', r.ok ? 'ok' : 'HTTP ' + r.code, r.ok ? 'ok' : 'error');
  const rooms = []; ((r.json && r.json.updates) || []).forEach(u => (u.rates || []).forEach(x => { if (rooms.indexOf(x.roomCode + ' / ' + x.rateplanCode) < 0) rooms.push(x.roomCode + ' / ' + x.rateplanCode); }));
  return r.ok ? { result: { ok: true, rooms: rooms.slice(0, 40) } } : { ok: false, error: 'The channel manager answered: ' + r.error + (r.code ? ' (HTTP ' + r.code + ')' : '') };
}
/** f.cm.api.run: send now and read reservations now (the 5-minute tick, on demand). */
function foCxRun_(b, user) {
  if (!foCxActive_()) return { ok: false, error: 'No channel is switched to the API yet.' };
  const send = foCxSend_(), res = b && b.send_only ? null : foCxFetchReservations_();
  foAudit_(user.email, 'cm_api_run', JSON.stringify({ send, res }).slice(0, 300), 'ok');
  return { result: { send, res } };
}
/** f.cm.api.hook: a new webhook link (the old one stops working). */
function foCxHookNew_(b, user) {
  const p = PropertiesService.getScriptProperties(), t = (foRandom_() + foRandom_()).replace(/[^A-Za-z0-9]/g, '').slice(0, 48); p.setProperty('FO_CX_HOOK', t);
  let base = ''; try { base = ScriptApp.getService().getUrl(); } catch (e) {}
  foAudit_(user.email, 'cm_api_hook', 'new webhook link', 'ok');
  return { url: (base || 'https://script.google.com/macros/s/…/exec') + '?cx=' + t };
}
function foCxRoutes_() {
  return { 'f.cm.api.get': [() => ({ api: foCxStatus_() }), 'viewer'], 'f.cm.api.save': [foCxSave_, 'founder'], 'f.cm.api.test': [foCxTest_, 'founder'],
    'f.cm.api.run': [foCxRun_, 'founder'] };   // f.cm.api.hook (foCxHookNew_) comes once doPost routes ?cx= here
}

// ---------------------------------------------------------------- install ----------------
/* Joins FoChannels.gs and FoCore.gs when the project loads (this file comes after both): Agoda as a fourth channel, the API routes,
   API channels skipped by the browser agent and by Phone assist, API channels count as "own listing" once their villa is mapped, and the
   5-minute trigger. Anything that fails here leaves the channel manager as it was. */
(function foCxInstall_() {
  if (typeof FO_CM === 'undefined' || FO_CM.CX_INSTALLED) return;
  FO_CM.CX_INSTALLED = true;
  FO_CM.NAMES.agoda = 'Agoda'; FO_CM.LEDGER.agoda = 'Agoda';
  try { if (foCxConf_().on.agoda === true && FO_CM.CHANNELS.indexOf('agoda') < 0) { FO_CM.CHANNELS.push('agoda'); FO_CM.PLATFORMS.push('agoda'); } } catch (e) {}   // Agoda is a channel only once the owner sends it through the API
  const routes0 = foRoutes_, mayRun0 = foCmMayRun_, own0 = foCmOwn_, manual0 = foCmManualChannels_, bundle0 = foCmBundle_, chOf0 = FoCmChannelOf_, link0 = foCmExtranetLink_, settings0 = foCmSettings_, set0 = foCmSettingsSet_, after0 = foCmAfter_, hourly0 = foCmHourly_;
  foCmMayRunAll_ = mayRun0;
  foRoutes_ = function () { return Object.assign(routes0(), foCxRoutes_()); };
  foCmMayRun_ = function (j, s) { return !foCxOn_(j.channel) && mayRun0(j, s); };   // the browser agent never takes an API channel's job
  foCmOwn_ = function (villa, ch) { const l = own0(villa, ch); if (l) return l; return foCxOn_(ch) && foCxRooms_(villa).length ? { role: 'own', villa, platform: ch, status: 'active', api: true, extranet_property_id: '', extranet_room_id: '', url_clean: '' } : undefined; };
  foCmManualChannels_ = function () { return manual0().filter(ch => !foCxOn_(ch)); };
  FoCmChannelOf_ = function (ledger) { return chOf0(ledger) || (/agoda/i.test(String(ledger || '')) ? 'agoda' : ''); };
  foCmExtranetLink_ = function (villa, ch) { return ch === 'agoda' ? (foCmOwn_(villa, ch) ? 'https://ycs.agoda.com/' : '') : link0(villa, ch); };
  // a channel added after the first set-up (Agoda) gets its own settings row: off, Propose, dry run, commission to be entered by the owner
  foCmSettings_ = function (readOnly) {
    if (!foRows_('ChannelSettings').length && FO_CM.CHANNELS.indexOf('agoda') >= 0) {   // the very first set-up seeds the original three only (on, with default commissions)
      FO_CM.CHANNELS.splice(FO_CM.CHANNELS.indexOf('agoda'), 1);
      try { settings0(readOnly); } finally { FO_CM.CHANNELS.push('agoda'); }
    }
    const out = settings0(readOnly);
    if (!readOnly && Object.keys(out).length) { const miss = FO_CM.CHANNELS.filter(ch => !out[ch]);
      if (miss.length) { miss.forEach(ch => foAppend_('ChannelSettings', { channel: ch, enabled: '', mode: 1, dry_run: 'yes', dry_until: FoMetrics.addDays(foToday_(), FO_CM.DRY_DAYS), paused: '', pause_reason: '', commission_pct: '', markup_pct: 0, permission_note: '', enabled_by: 'system', enabled_at: foNow_() })); return settings0(readOnly); } }
    return out;
  };
  foCmSettingsSet_ = function (b, user) {
    const x = (b && b.settings) || {};
    if (x.enabled === true) { foCmSettings_(); const row = foRows_('ChannelSettings').find(r => r.channel === x.channel); const pct = x.commission_pct !== undefined ? x.commission_pct : row && row.commission_pct; if (row && !foHasNum_(pct)) return { ok: false, error: 'Enter ' + (FO_CM.NAMES[x.channel] || x.channel) + '’s commission % before switching it on, so its prices carry the right cut.' }; }
    return set0(b, user);
  };
  foCmAfter_ = function (fn) {   // a saved booking or block closes the API channels too, even with no browser listing registered
    const wrapped = after0(fn);
    return (b, u, sess) => { if (foRows_('Listings').some(l => l.role === 'own') || !foCxActive_()) return wrapped(b, u, sess); const out = fn(b, u, sess); if (out && out.ok !== false) { try { foCmSyncAvailability_(u.email); } catch (e) {} } return out; };
  };
  foCmHourly_ = function () {   // the hourly run skips villas with no browser listing; API channels need none, so run the same steps for them
    if (!foRows_('Listings').some(r => r.role === 'own') && foCxActive_()) {
      const out = { availability: foCmSyncAvailability_('system') }, p = PropertiesService.getScriptProperties(), today = foToday_(), hour = Number(Utilities.formatDate(new Date(), FO.TZ, 'H'));
      if (p.getProperty('FO_CM_RECON_DAY') !== today && hour >= FO_CM.RECON_HOUR) { out.reconcile = foCmReconcile_('reconciler'); p.setProperty('FO_CM_RECON_DAY', today); }
      const slot = FO_CM.PROPOSE_HOURS.filter(h => hour >= h).pop(), slotKey = slot == null ? '' : today + '@' + slot;
      if (slotKey && p.getProperty('FO_CM_PROPOSED') !== slotKey) { out.pricing = foCmProposeFromDesk_('system', { days: 30 }); p.setProperty('FO_CM_PROPOSED', slotKey); }
      out.schedules = foCmScheduleTick_(); foCmEnsureTick_(); foCxEnsureTick_();
      return JSON.stringify(out);
    }
    const r = hourly0(); foCxEnsureTick_(); return r;
  };
  foCmBundle_ = function () { const o = bundle0(); try { o.api = foCxStatus_(); } catch (e) {} return o; };
})();
