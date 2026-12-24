/**
 * AP Villas Founder OS · backend part 2: the canonical booking ledger.
 * One Bookings tab for every channel (e-check-in, Booking.com / Airbnb / MakeMyTrip CSV exports, WhatsApp / phone / manual entry).
 * Rules: idempotent upserts keyed on (channel, account, external booking ID) or the source record reference;
 * uncertain matches are flagged in Exceptions, never merged; amounts from a source are never overwritten silently;
 * every change is written to History. Payments and refunds are separate rows (cash ≠ booking value).
 */
const FO_ACTIVE = ['tentative', 'confirmed'];               // statuses that hold inventory
const FO_STATUSES = ['tentative', 'confirmed', 'cancelled', 'no_show', 'void'];
const FO_EDITABLE = ['external_id', 'channel', 'source_account', 'property_id', 'guest_name', 'created_at', 'checkin', 'checkout', 'adults', 'children', 'status',
  'gross_amount', 'discount', 'taxes', 'commission', 'retained_amount', 'acquisition_source', 'payment_channel', 'comms_channel', 'notes', 'unit', 'source_code'];
const FO_MONEY = ['gross_amount', 'discount', 'taxes', 'commission', 'retained_amount'];
// Suites inside a villa that are let separately (content/business-facts.json → villas → units). Staff see which guest is in which suite.
// A booking's `unit` is '' (not allotted yet) or one of these keys. Keep in step with FO_UNITS in founder/app.js.
const FO_UNITS = { 'rudrangan-suites': [['classic', 'Classic Suite'], ['deluxe', 'Deluxe Suite'], ['supreme', 'Supreme Suite']] };
// A villa without named suites can still hold more than one stay a night: its Units setting (Properties tab, Channels → Inventory)
// gives it numbered units '1'…'N' (N ≥ 2). One unit means the villa is let whole, as before.
function foUnitsOf_(property_id) {
  if (FO_UNITS[property_id]) return FO_UNITS[property_id];
  const p = foRows_('Properties').find(x => x.property_id === property_id), n = Math.min(20, Math.round(foNum_(p && p.units) || 1)), out = [];
  if (n >= 2) for (let i = 1; i <= n; i++) out.push([String(i), 'Unit ' + i]);
  return out;
}
function foUnitName_(property_id, unit) { const u = foUnitsOf_(property_id).find(x => x[0] === unit); return u ? u[1] : ''; }

// ---------------------------------------------------------------- small helpers ----------------
function foNum_(v) { const n = Number(String(v == null ? '' : v).replace(/[₹,\s]/g, '')); return isFinite(n) ? n : 0; }
function foHasNum_(v) { return String(v == null ? '' : v).replace(/[₹,\s]/g, '') !== '' && isFinite(Number(String(v).replace(/[₹,\s]/g, ''))); }
function foDate_(v) {   // → YYYY-MM-DD or ''
  if (v instanceof Date) return Utilities.formatDate(v, FO.TZ, 'yyyy-MM-dd');
  const s = String(v || '').trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/))) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);   // DD/MM/YYYY (India)
  const d = new Date(s); return s && !isNaN(d) ? Utilities.formatDate(d, FO.TZ, 'yyyy-MM-dd') : '';
}
function foNights_(a, b) { return a && b ? Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000) : 0; }
function foChannel_(s) {
  s = String(s || '').toLowerCase();
  if (!s) return 'Unknown';
  if (/booking\.?com/.test(s)) return 'Booking.com';
  if (/airbnb/.test(s)) return 'Airbnb';
  if (/makemytrip|mmt/.test(s)) return 'MakeMyTrip';
  if (/goibibo/.test(s)) return 'Goibibo';
  if (/agoda/.test(s)) return 'Agoda';
  if (/walk/.test(s)) return 'Walk-in';
  if (/direct.*whatsapp|^whatsapp/.test(s) && !/phone|website/.test(s)) return 'Direct · WhatsApp';
  if (/^phone|direct.*phone/.test(s) && !/whatsapp|website/.test(s)) return 'Direct · Phone';
  if (/^website|direct.*website/.test(s) && !/whatsapp|phone/.test(s)) return 'Direct · Website';
  if (/direct|whatsapp|phone|website/.test(s)) return 'Direct';
  return 'Other';
}
function foPropertyId_(name, props) {
  const n = String(name || '').toLowerCase().replace(/[^a-z]/g, '');
  if (!n) return '';
  const p = props.find(x => x.property_id.replace(/-/g, '') === n || x.name.toLowerCase().replace(/[^a-z]/g, '') === n)
    || props.find(x => n.indexOf(x.name.toLowerCase().replace(/[^a-z]/g, '')) >= 0 || x.name.toLowerCase().replace(/[^a-z]/g, '').indexOf(n) >= 0 && n.length >= 5);
  return p ? p.property_id : '';
}
function foDigits_(s) { return String(s || '').replace(/\D/g, '').slice(-10); }
function foHash_(o) { return foBytesHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(o))).slice(0, 16); }
function foLooksTest_(name) { return /\btest\b|dummy|sample|asdf|qwerty/i.test(String(name || '')); }
function foHistory_(booking_id, actor, action, detail) { foAppend_('History', { ts: foNow_(), booking_id, actor, action, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) }); }
function foException_(type, severity, booking_id, origin_ref, detail, data, existing) {
  // one open exception per (type, booking, source record): re-runs never pile up duplicates
  const key = type + '|' + (booking_id || '') + '|' + (origin_ref || '');
  if (existing && existing[key]) return false;
  foAppend_('Exceptions', { exception_id: foId_('EX'), type, severity, booking_id, origin_ref, detail, data: data ? JSON.stringify(data) : '', status: 'open', created_at: foNow_() });
  if (existing) existing[key] = true;
  return true;
}
function foOpenExceptionKeys_() {
  const o = {}; foRows_('Exceptions').forEach(e => { if (e.status === 'open') o[e.type + '|' + (e.booking_id || '') + '|' + (e.origin_ref || '')] = true; }); return o;
}

// ---------------------------------------------------------------- guests ----------------
function foGuestFor_(g, guests) {
  const ph = foDigits_(g.phone), em = String(g.email || '').trim().toLowerCase();
  let row = guests.find(x => (ph.length === 10 && foDigits_(x.phone) === ph) || (em && String(x.email).toLowerCase() === em));
  if (row) return row.guest_id;
  if (!g.name && !ph && !em) return '';
  const guest_id = foId_('G');
  const rec = { guest_id, name: g.name || '', phone: g.phone || '', email: em, city: g.city || '', state: g.state || '', first_seen: foToday_() };
  foAppend_('Guests', rec); guests.push(rec);
  return guest_id;
}

// ---------------------------------------------------------------- inventory ----------------
/** Bookings/blocks on the same villa that overlap [checkin, checkout).
 *  Villas with suites (FO_UNITS): two stays clash only in the same suite, or when every suite is already taken on a night
 *  (a stay with no suite allotted yet needs one free suite). A maintenance block closes the whole villa. */
function foConflicts_(b, bookings, blocks) {
  if (!b.property_id || !b.checkin || !b.checkout || FO_ACTIVE.indexOf(b.status) < 0) return [];
  const out = [], units = foUnitsOf_(b.property_id);
  const over = bookings.filter(x => x.booking_id !== b.booking_id && x.property_id === b.property_id && FO_ACTIVE.indexOf(x.status) >= 0 && x.checkin < b.checkout && b.checkin < x.checkout);
  const row = x => ({ kind: 'booking', id: x.booking_id, from: x.checkin, to: x.checkout, guest: x.guest_name, channel: x.channel, unit: x.unit || '' });
  if (!units.length || b.whole) over.forEach(x => out.push(row(x)));   // whole: a maintenance block closes every suite
  else {
    const same = b.unit ? over.filter(x => x.unit === b.unit) : [];
    if (same.length) same.forEach(x => out.push(row(x)));
    else {   // capacity: every night of the stay needs a free suite
      const full = {};
      for (let d = b.checkin; d < b.checkout; d = foAddDay_(d)) {
        const on = over.filter(x => x.checkin <= d && x.checkout > d);
        const taken = {}; on.forEach(x => { taken[x.unit || ('?' + x.booking_id)] = 1; });
        if (Object.keys(taken).length >= units.length) on.forEach(x => { full[x.booking_id] = x; });
      }
      Object.keys(full).forEach(k => out.push(row(full[k])));
    }
  }
  (blocks || []).forEach(x => { if (x.property_id === b.property_id && x.start < b.checkout && b.checkin < x.end) out.push({ kind: 'block', id: x.block_id, from: x.start, to: x.end, reason: x.reason }); });
  return out;
}
function foAddDay_(d) { return new Date(Date.parse(d + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10); }

// ---------------------------------------------------------------- the one ingestion path (every source goes through here) ----------------
/**
 * rec: canonical fields + origin/origin_ref + optional payment {amount, date, method, reference} + guest {name, phone, email, city, state}
 * Returns 'created' | 'matched' | 'unchanged' | 'failed'.
 */
function foIngest_(rec, ctx) {
  const props = ctx.props, bookings = ctx.bookings;
  rec.channel = rec.channel || 'Unknown';
  rec.source_account = rec.source_account || '';
  rec.checkin = foDate_(rec.checkin); rec.checkout = foDate_(rec.checkout);
  if (!rec.checkin || !rec.checkout || rec.checkout <= rec.checkin) {
    foException_('failed_import', 'high', '', rec.origin_ref, 'Missing or impossible stay dates (' + (rec.checkin || '?') + ' → ' + (rec.checkout || '?') + ').', rec, ctx.ex);
    return 'failed';
  }
  const snapshot = { channel: rec.channel, external_id: rec.external_id || '', property: rec.property_name || '', checkin: rec.checkin, checkout: rec.checkout,
    adults: rec.adults || '', children: rec.children || '', status: rec.status || '', gross: rec.gross_amount === '' ? '' : String(rec.gross_amount),
    commission: rec.commission === undefined ? '' : String(rec.commission), paid: rec.payment ? String(rec.payment.amount) : '' };
  const hash = foHash_(snapshot);
  if (ctx.deleted && ((rec.origin_ref && ctx.deleted['o:' + rec.origin + '|' + rec.origin_ref]) || (rec.external_id && ctx.deleted['x:' + rec.channel + '|' + String(rec.external_id).toLowerCase()]))) return 'unchanged';   // deleted by the founder

  // 1) exact match: same source record, or same (channel, account, external ID)
  let match = bookings.find(x => rec.origin_ref && x.origin === rec.origin && x.origin_ref === rec.origin_ref);
  if (!match && rec.external_id) match = bookings.find(x => x.channel === rec.channel && x.source_account === rec.source_account && String(x.external_id).toLowerCase() === String(rec.external_id).toLowerCase());
  if (match) {
    if (match.origin === rec.origin && match.origin_ref === rec.origin_ref && match.source_hash === hash) return 'unchanged';
    if (match.origin_ref !== rec.origin_ref || match.origin !== rec.origin) {
      // a second record for a booking we already have (e.g. two guests checked in for one booking, or a repeated CSV)
      foException_('duplicate_attempt', 'low', match.booking_id, rec.origin_ref, 'Another ' + rec.origin + ' record carries the same booking ID ' + (rec.external_id || '') + '. It was not added again.', snapshot, ctx.ex);
      const amt = foHasNum_(rec.gross_amount) && foNum_(rec.gross_amount) !== foNum_(match.gross_amount);
      if (amt) foException_('amount_discrepancy', 'medium', match.booking_id, rec.origin_ref, 'Amount differs between records: ledger ₹' + foNum_(match.gross_amount) + ' vs ₹' + foNum_(rec.gross_amount) + '.', snapshot, ctx.ex);
      return 'matched';
    }
    if (rec.origin === 'channel_agent') {   // the OTA decides stay dates and status: a moved stay must close its new nights now, only money waits for review
      const before = { status: match.status, checkin: match.checkin, checkout: match.checkout }, moved = before.status !== rec.status || before.checkin !== rec.checkin || before.checkout !== rec.checkout;
      if (foHasNum_(rec.gross_amount) && foNum_(rec.gross_amount) !== foNum_(match.gross_amount)) foException_('amount_discrepancy', 'medium', match.booking_id, rec.origin_ref + '#' + hash, 'The channel now shows ₹' + foNum_(rec.gross_amount) + ', the ledger ₹' + foNum_(match.gross_amount) + '.', snapshot, ctx.ex);
      Object.assign(match, { status: rec.status, checkin: rec.checkin, checkout: rec.checkout, nights: foNights_(rec.checkin, rec.checkout), source_hash: hash, updated_at: foNow_(), updated_by: 'channel-agent', version: Number(match.version || 0) + 1 });
      foUpdate_('Bookings', match._row, match); foHistory_(match.booking_id, 'channel-agent', 'channel_change', { before, after: { status: rec.status, checkin: rec.checkin, checkout: rec.checkout } });
      return moved ? 'changed' : 'unchanged';
    }
    // same source record changed since last import: never overwrite money or dates silently, ask the founder
    const old = match.source_hash ? JSON.parse(foSourceSnapshots_()[match.booking_id] || 'null') : null;
    foException_('source_changed', 'medium', match.booking_id, rec.origin_ref + '#' + hash, 'The source record changed after it was imported. Review and apply or keep the ledger values.', { before: old, after: snapshot, rec }, ctx.ex);
    return 'matched';
  }

  // 2) new booking
  const property_id = foPropertyId_(rec.property_name, props);
  const status = FO_STATUSES.indexOf(rec.status) >= 0 ? rec.status : 'confirmed';
  const b = {
    booking_id: foId_('APV'), external_id: rec.external_id || '', channel: rec.channel, source_account: rec.source_account, property_id,
    guest_id: foGuestFor_(rec.guest || {}, ctx.guests), guest_name: (rec.guest && rec.guest.name) || '',
    created_at: rec.created_at || '', created_basis: rec.created_basis || (rec.created_at ? 'source' : 'unknown'),
    checkin: rec.checkin, checkout: rec.checkout, nights: foNights_(rec.checkin, rec.checkout), adults: rec.adults || '', children: rec.children || '', status,
    gross_amount: foHasNum_(rec.gross_amount) ? foNum_(rec.gross_amount) : '', discount: foHasNum_(rec.discount) ? foNum_(rec.discount) : '',
    taxes: foHasNum_(rec.taxes) ? foNum_(rec.taxes) : '', commission: foHasNum_(rec.commission) ? foNum_(rec.commission) : '',
    commission_basis: foHasNum_(rec.commission) ? 'source' : '', retained_amount: '',
    acquisition_source: rec.acquisition_source || '', payment_channel: rec.payment_channel || '', comms_channel: rec.comms_channel || '',
    origin: rec.origin, origin_ref: rec.origin_ref || '', source_hash: hash, synced_at: foNow_(), updated_at: foNow_(), updated_by: ctx.actor, version: 1, notes: rec.notes || '',
  };
  foAppend_('Bookings', b); bookings.push(b);
  foAppend_('History', { ts: foNow_(), booking_id: b.booking_id, actor: ctx.actor, action: 'imported', detail: JSON.stringify({ origin: rec.origin, ref: rec.origin_ref, source: snapshot }) });
  if (rec.payment && foNum_(rec.payment.amount) > 0) {
    foAppend_('Payments', { payment_id: foId_('PAY'), booking_id: b.booking_id, date: foDate_(rec.payment.date) || '', type: 'payment', amount: foNum_(rec.payment.amount),
      method: rec.payment.method || '', reference: rec.payment.reference || '', origin: rec.origin, origin_ref: (rec.origin_ref || '') + ':paid', created_at: foNow_(), created_by: ctx.actor });
  }

  // 3) checks that need a human (flag, never auto-fix)
  if (!property_id) foException_('unknown_property', 'high', b.booking_id, rec.origin_ref, 'Villa "' + (rec.property_name || 'blank') + '" could not be matched. The booking is excluded from occupancy until a villa is set.', null, ctx.ex);
  if (!b.external_id && ['Booking.com', 'Airbnb', 'MakeMyTrip', 'Goibibo', 'Agoda'].indexOf(b.channel) >= 0) foException_('missing_source_id', 'medium', b.booking_id, rec.origin_ref, b.channel + ' booking without the platform booking ID, so a later import cannot be matched to it.', null, ctx.ex);
  if (b.gross_amount === '') foException_('missing_amount', 'medium', b.booking_id, rec.origin_ref, 'No booking amount recorded; revenue metrics will miss this stay.', null, ctx.ex);
  if (foLooksTest_(b.guest_name)) foException_('possible_test_record', 'low', b.booking_id, rec.origin_ref, 'Guest name "' + b.guest_name + '" looks like a test. Set the status to "void" if it is not a real stay.', null, ctx.ex);
  if (rec.check) rec.check(b, ctx);
  const c = foConflicts_(b, bookings, ctx.blocks);
  if (c.length) foException_('inventory_conflict', 'high', b.booking_id, rec.origin_ref, 'Overlaps ' + c.map(x => x.kind + ' ' + x.id + ' (' + x.from + ' → ' + x.to + ')').join(', ') + '.', c, ctx.ex);
  const dup = bookings.find(x => x.booking_id !== b.booking_id && x.status !== 'void' && x.property_id && x.property_id === b.property_id && x.checkin === b.checkin && x.checkout === b.checkout
    && (x.guest_id && x.guest_id === b.guest_id || String(x.guest_name).trim().toLowerCase() === String(b.guest_name).trim().toLowerCase()));
  if (dup) foException_('suspected_duplicate', 'high', b.booking_id, dup.booking_id, 'Same villa, dates and guest as ' + dup.booking_id + ' (' + dup.channel + '). Not merged: void one if they are the same stay.', null, ctx.ex);
  return 'created';
}
function foSourceSnapshots_() {   // booking_id → the snapshot JSON recorded when it was imported
  const o = {}; foRows_('History').forEach(h => { if (h.action === 'imported') { try { o[h.booking_id] = JSON.stringify(JSON.parse(h.detail).source); } catch (e) {} } }); return o;
}
function foCtx_(actor) {
  return { actor, props: foRows_('Properties'), bookings: foRows_('Bookings'), guests: foRows_('Guests'), blocks: foRows_('Blocks'), ex: foOpenExceptionKeys_(), deleted: foDeletedKeys_() };
}
/** Bookings the founder deleted (with OTP approval): their source record and OTA ID are never imported again. */
function foDeletedKeys_() {
  const k = {}; foRows_('DeletedRecords').filter(r => r.kind === 'booking').forEach(r => { if (r.origin && r.origin_ref) k['o:' + r.origin + '|' + r.origin_ref] = 1; if (r.external_id) k['x:' + r.channel + '|' + String(r.external_id).toLowerCase()] = 1; });
  return k;
}

// ---------------------------------------------------------------- source 1: the e-check-in sheet (real guest data) ----------------
function foSyncCheckins_(actor) {
  const sh = sheet_(), data = sh.getDataRange().getValues(), head = data[0] || [];
  const col = t => head.indexOf(t), v = (r, t) => { const i = col(t); return i < 0 ? '' : r[i]; };
  const ctx = foCtx_(actor || 'system');
  const tally = { rows: 0, created: 0, matched: 0, unchanged: 0, failed: 0 };
  const exBefore = Object.keys(ctx.ex).length;
  for (let i = 1; i < data.length; i++) {
    const r = data[i], ref = String(v(r, 'Reference') || '').trim();
    if (!ref) continue;
    if (/^\s*TEST\s*[–—-]/.test(String(v(r, 'Main guest') || ''))) continue;   // test submissions (e.g. "TEST – please delete") never enter the ledger
    tally.rows++;
    const paid = foNum_(v(r, 'Amount paid ₹')), total = v(r, 'Total ₹'), bal = v(r, 'Balance due ₹'), pstatus = String(v(r, 'Payment status'));
    const submitted = v(r, 'Submitted at');
    const res = foIngest_({
      origin: 'echeckin', origin_ref: ref, channel: foChannel_(v(r, 'Booked through')), source_account: '',
      external_id: String(v(r, 'Booking ID') || '').replace(/^'/, '').trim(), property_name: String(v(r, 'Villa') || ''),
      checkin: v(r, 'Check-in'), checkout: v(r, 'Check-out'), adults: String(v(r, 'Adults') || ''), children: String(v(r, 'Children') || ''),
      status: 'confirmed', gross_amount: total === '' ? '' : String(total),
      created_at: submitted instanceof Date ? Utilities.formatDate(submitted, FO.TZ, "yyyy-MM-dd'T'HH:mm:ssXXX") : String(submitted || ''),
      created_basis: 'proxy: e-check-in submitted',   // the real booking date is not on the check-in form
      acquisition_source: String(v(r, 'Found us via') || ''), payment_channel: String(v(r, 'Paid through') || ''), comms_channel: '',
      guest: { name: String(v(r, 'Main guest') || ''), phone: String(v(r, 'Mobile') || '').replace(/^'/, ''), email: String(v(r, 'Email') || ''), city: String(v(r, 'City') || ''), state: String(v(r, 'State') || '') },
      payment: paid > 0 ? { amount: paid, date: v(r, 'Paid on') || v(r, 'Check-in'), method: String(v(r, 'Paid through') || ''), reference: String(v(r, 'Payment ref') || '').replace(/^'/, '') } : null,
      check: (b, c) => {
        if (foHasNum_(total) && foHasNum_(bal) && Math.abs(foNum_(total) - paid - foNum_(bal)) > 1) foException_('amount_discrepancy', 'medium', b.booking_id, ref, 'Check-in form says total ₹' + foNum_(total) + ', paid ₹' + paid + ', balance ₹' + foNum_(bal) + ' (does not add up).', null, c.ex);
        if (/fully paid/i.test(pstatus) && foHasNum_(total) && paid + 1 < foNum_(total)) foException_('payment_discrepancy', 'medium', b.booking_id, ref, 'Marked "Fully paid" but only ₹' + paid + ' of ₹' + foNum_(total) + ' is recorded.', null, c.ex);
      },
    }, ctx);
    tally[res]++;
  }
  tally.exceptions = Object.keys(ctx.ex).length - exBefore;
  foAppend_('Imports', { import_id: foId_('IMP'), ts: foNow_(), source: 'E-Check-in sheet', file: 'E-Check-in tab', rows: tally.rows, created: tally.created, matched: tally.matched, unchanged: tally.unchanged, exceptions: tally.exceptions, failed: tally.failed, actor: actor || 'system', status: 'ok' });
  PropertiesService.getScriptProperties().setProperty('FO_LAST_SYNC', foNow_());
  try { foPruneSessions_(); } catch (e) {}
  return tally;
}
function foSyncNow_(b, user) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { const r = foSyncCheckins_(user.email); foAudit_(user.email, 'sync', JSON.stringify(r), 'ok'); return { result: r }; } finally { lock.releaseLock(); }
}

// ---------------------------------------------------------------- source 2: CSV exports (Booking.com, Airbnb, MakeMyTrip…) mapped in the browser ----------------
function foImportRows_(b, user) {
  const rows = Array.isArray(b.rows) ? b.rows.slice(0, 2000) : [];
  const channel = foChannel_(b.channel) === 'Unknown' ? 'Other' : foChannel_(b.channel);
  const file = String(b.file || 'upload.csv').slice(0, 120), account = String(b.account || '').slice(0, 80);
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    const ctx = foCtx_(user.email), exBefore = Object.keys(ctx.ex).length, tally = { rows: rows.length, created: 0, matched: 0, unchanged: 0, failed: 0 };
    rows.forEach((r, i) => {
      const ext = String(r.external_id || '').trim();
      const st = String(r.status || '').toLowerCase();
      const status = /cancel/.test(st) ? 'cancelled' : /no.?show/.test(st) ? 'no_show' : 'confirmed';
      tally[foIngest_({
        origin: 'csv:' + channel, origin_ref: ext ? channel + ':' + (account || '-') + ':' + ext : 'csv:' + file + ':' + (i + 1),
        channel, source_account: account, external_id: ext, property_name: r.property || '',
        checkin: r.checkin, checkout: r.checkout, adults: r.adults || '', children: r.children || '', status,
        gross_amount: r.gross_amount, commission: r.commission, taxes: r.taxes, discount: r.discount,
        created_at: foDate_(r.created_at) || '', created_basis: r.created_at ? 'source' : 'unknown',
        payment_channel: r.payment_channel || channel, guest: { name: r.guest_name || '', phone: r.phone || '', email: r.email || '' },
        payment: foNum_(r.paid) > 0 ? { amount: foNum_(r.paid), date: r.paid_on || r.checkin, method: channel + ' payout' } : null,
      }, ctx)]++;
      if (!ext) foException_('missing_source_id', 'medium', '', 'csv:' + file + ':' + (i + 1), 'Row ' + (i + 1) + ' has no booking ID, so re-importing this file will not recognise it.', null, ctx.ex);
    });
    tally.exceptions = Object.keys(ctx.ex).length - exBefore;
    foAppend_('Imports', { import_id: foId_('IMP'), ts: foNow_(), source: channel + ' CSV', file, rows: tally.rows, created: tally.created, matched: tally.matched, unchanged: tally.unchanged, exceptions: tally.exceptions, failed: tally.failed, actor: user.email, status: tally.failed ? 'partial' : 'ok' });
    foAudit_(user.email, 'import', channel + ' ' + file + ' ' + JSON.stringify(tally), 'ok');
    return { result: tally };
  } finally { lock.releaseLock(); }
}

// ---------------------------------------------------------------- source 3: manual / WhatsApp / phone entry and edits ----------------
function foBookingSave_(req, user) {
  const inB = req.booking || {};
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const ctx = foCtx_(user.email);
    const existing = inB.booking_id ? ctx.bookings.find(x => x.booking_id === inB.booking_id) : null;
    if (inB.booking_id && !existing) return { ok: false, error: 'Booking not found.' };
    if (existing && String(existing.version) !== String(inB.version)) return { ok: false, error: 'This booking was changed elsewhere. Reload and try again.', stale: true };
    const b = existing ? Object.assign({}, existing) : { booking_id: foId_('APV'), origin: 'manual', origin_ref: '', created_basis: 'entered', version: 0, commission_basis: '' };
    FO_EDITABLE.forEach(k => { if (inB[k] !== undefined) b[k] = typeof inB[k] === 'string' ? inB[k].trim().slice(0, 1000) : inB[k]; });
    if (b.source_code) b.source_code = String(b.source_code).toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 90);   // website code from the WhatsApp message, e.g. WEB-BLOG-KAL-BHAIRAV-TEMPLE-GUIDE
    b.checkin = foDate_(b.checkin); b.checkout = foDate_(b.checkout);
    if (!b.checkin || !b.checkout || b.checkout <= b.checkin) return { ok: false, error: 'Check-out must be after check-in.' };
    if (!ctx.props.some(p => p.property_id === b.property_id)) return { ok: false, error: 'Choose a villa.' };
    if (FO_STATUSES.indexOf(b.status) < 0) return { ok: false, error: 'Unknown status.' };
    b.unit = String(b.unit || '').toLowerCase();
    if (!foUnitsOf_(b.property_id).length) b.unit = '';   // villa without suites (or moved to one): no allotment
    else if (b.unit && !foUnitName_(b.property_id, b.unit)) return { ok: false, error: 'Choose one of this villa\'s suites.' };
    for (const k of FO_MONEY) { if (b[k] !== '' && b[k] != null) { if (!foHasNum_(b[k]) || foNum_(b[k]) < 0) return { ok: false, error: k.replace('_', ' ') + ' must be a positive amount.' }; b[k] = foNum_(b[k]); } }
    if (!existing || String(existing.commission) !== String(b.commission)) b.commission_basis = foHasNum_(b.commission) ? 'entered' : '';
    b.nights = foNights_(b.checkin, b.checkout);
    b.created_at = b.created_at || foNow_();
    if (!existing) { b.channel = b.channel || 'Direct · WhatsApp'; b.guest_id = foGuestFor_({ name: inB.guest_name, phone: inB.guest_phone, email: inB.guest_email }, ctx.guests); }
    // inventory: hard stop for manual bookings (never double-book a villa)
    const c = foConflicts_(b, ctx.bookings, ctx.blocks);
    if (c.length) return { ok: false, error: foUnitsOf_(b.property_id).length ? (b.unit && c.some(x => x.unit === b.unit) ? foUnitName_(b.property_id, b.unit) + ' is already allotted to another guest on those dates.' : 'Every ' + (FO_UNITS[b.property_id] ? 'suite' : 'unit') + ' of this villa is taken on those dates.') : 'This villa is already taken for those dates.', conflicts: c };
    b.updated_at = foNow_(); b.updated_by = user.email; b.version = Number(b.version || 0) + 1;
    const diff = {}; if (existing) FO_EDITABLE.concat(['nights']).forEach(k => { if (String(existing[k]) !== String(b[k])) diff[k] = [existing[k], b[k]]; });
    if (existing) { if (!Object.keys(diff).length) return { booking: b, unchanged: true }; foUpdate_('Bookings', existing._row, b); foHistory_(b.booking_id, user.email, 'edited', diff); }
    else { foAppend_('Bookings', b); foHistory_(b.booking_id, user.email, 'created', { channel: b.channel, property: b.property_id, checkin: b.checkin, checkout: b.checkout, gross: b.gross_amount }); }
    // manual entry can still be a duplicate of an imported booking: flag it
    const dup = ctx.bookings.find(x => x.booking_id !== b.booking_id && x.status !== 'void' && x.property_id === b.property_id && x.checkin === b.checkin && x.checkout === b.checkout);
    if (!existing && dup) foException_('suspected_duplicate', 'high', b.booking_id, dup.booking_id, 'Same villa and dates as ' + dup.booking_id + ' (' + dup.channel + ', ' + dup.guest_name + ').', null, ctx.ex);
    foAudit_(user.email, existing ? 'booking_edit' : 'booking_create', b.booking_id, 'ok');
    delete b._row; return { booking: b };
  } finally { lock.releaseLock(); }
}
function foBookingNote_(b, user) {
  const t = String(b.text || '').trim().slice(0, 1000); if (!t) return { ok: false, error: 'Write a note first.' };
  if (!foRows_('Bookings').some(x => x.booking_id === b.booking_id)) return { ok: false, error: 'Booking not found.' };
  foHistory_(b.booking_id, user.email, 'note', t); return {};
}
/** Allot a stay to one suite of a multi-suite villa (or take the allotment off). Changes nothing else on the booking. */
function foBookingUnit_(req, user) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const rows = foRows_('Bookings'), bk = rows.find(x => x.booking_id === req.booking_id);
    if (!bk) return { ok: false, error: 'Booking not found.' };
    if (req.version !== undefined && req.version !== '' && String(bk.version) !== String(req.version)) return { ok: false, error: 'This booking was changed elsewhere. Reload and try again.', stale: true };
    const units = foUnitsOf_(bk.property_id); if (!units.length) return { ok: false, error: 'This villa has no separate suites or units to allot.' };
    const unit = String(req.unit || '').toLowerCase(); if (unit && !foUnitName_(bk.property_id, unit)) return { ok: false, error: 'Choose one of this villa\'s ' + (FO_UNITS[bk.property_id] ? 'suites.' : 'units.') };
    const before = bk.unit || ''; if (before === unit) { delete bk._row; return { booking: bk, unchanged: true }; }
    if (unit) {
      const clash = rows.filter(x => x.booking_id !== bk.booking_id && x.property_id === bk.property_id && x.unit === unit && FO_ACTIVE.indexOf(x.status) >= 0 && FO_ACTIVE.indexOf(bk.status) >= 0 && x.checkin < bk.checkout && bk.checkin < x.checkout)
        .map(x => ({ kind: 'booking', id: x.booking_id, from: x.checkin, to: x.checkout, guest: x.guest_name, channel: x.channel, unit: x.unit }));
      if (clash.length) return { ok: false, error: foUnitName_(bk.property_id, unit) + ' is already allotted to another guest on those dates.', conflicts: clash };
    }
    bk.unit = unit; bk.updated_at = foNow_(); bk.updated_by = user.email; bk.version = Number(bk.version || 0) + 1;
    foUpdate_('Bookings', bk._row, bk);
    foHistory_(bk.booking_id, user.email, 'unit_allotted', { unit: [foUnitName_(bk.property_id, before), foUnitName_(bk.property_id, unit)] });
    foAudit_(user.email, 'booking_unit', bk.booking_id + ' → ' + (unit || 'not allotted'), 'ok');
    delete bk._row; return { booking: bk };
  } finally { lock.releaseLock(); }
}
function foBookingHistory_(b) {
  return Object.assign({ history: foRows_('History').filter(h => h.booking_id === b.booking_id).map(h => { delete h._row; return h; }),
    payments: foRows_('Payments').filter(p => p.booking_id === b.booking_id).map(p => { delete p._row; return p; }) },
    typeof foBfForBooking_ === 'function' ? foBfForBooking_(b.booking_id) : {});   // breakfast orders + caretaker notes (FoBreakfast.gs)
}

// ---------------------------------------------------------------- payments & refunds ----------------
function foPaymentAdd_(b, user) {
  const type = b.type === 'refund' ? 'refund' : 'payment', amount = foNum_(b.amount), date = foDate_(b.date) || foToday_();
  if (!(amount > 0)) return { ok: false, error: 'Enter an amount above zero.' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const bk = foRows_('Bookings').find(x => x.booking_id === b.booking_id); if (!bk) return { ok: false, error: 'Booking not found.' };
    const pays = foRows_('Payments').filter(p => p.booking_id === bk.booking_id);
    const paid = pays.filter(p => p.type === 'payment').reduce((s, p) => s + foNum_(p.amount), 0), refunded = pays.filter(p => p.type === 'refund').reduce((s, p) => s + foNum_(p.amount), 0);
    if (type === 'refund' && amount > paid - refunded + 0.5) return { ok: false, error: 'A refund cannot be more than what was collected (₹' + (paid - refunded) + ').' };
    const rec = { payment_id: foId_(type === 'refund' ? 'RF' : 'PAY'), booking_id: bk.booking_id, date, type, amount, method: String(b.method || '').slice(0, 60), reference: String(b.reference || '').slice(0, 80), origin: 'manual', origin_ref: '', created_at: foNow_(), created_by: user.email };
    foAppend_('Payments', rec);
    foHistory_(bk.booking_id, user.email, type, { amount, date, method: rec.method });
    const due = foNum_(bk.gross_amount) - foNum_(bk.discount);
    if (type === 'payment' && foHasNum_(bk.gross_amount) && paid + amount - refunded > due + 1) foException_('payment_discrepancy', 'medium', bk.booking_id, rec.payment_id, 'Collected ₹' + (paid + amount - refunded) + ' is more than the booking amount ₹' + due + '.', null, foOpenExceptionKeys_());
    foAudit_(user.email, type, bk.booking_id + ' ₹' + amount, 'ok');
    return { payment: rec };
  } finally { lock.releaseLock(); }
}

/** What the guest still owes: the same formula as outstanding_receivables in founder/metrics.js. */
function foBookingDue_(bk, pays) {
  const mine = pays.filter(p => p.booking_id === bk.booking_id), sum = t => mine.filter(p => p.type === t).reduce((s, p) => s + foNum_(p.amount), 0);
  return foNum_(bk.gross_amount) - foNum_(bk.discount) + foNum_(bk.retained_amount) - sum('payment') + sum('refund');
}
/** Several payments in one step (AP Brain "paid everything pending"). All balances are checked first, so a second tap or an old card saves nothing. */
function foPaymentSettle_(b, user) {
  const x = b.payment || {}, items = Array.isArray(x.items) ? x.items.slice(0, 20) : [];
  if (!items.length) return { ok: false, error: 'Nothing to record.' };
  const rows = foRows_('Bookings'), pays = foRows_('Payments');
  for (const it of items) {
    const bk = rows.find(r => r.booking_id === it.booking_id); if (!bk) return { ok: false, error: 'Booking not found.' };
    if (foHasNum_(it.expect_due) && Math.abs(foBookingDue_(bk, pays) - foNum_(it.expect_due)) > 1) return { ok: false, error: 'The balance on ' + bk.booking_id + ' has changed since this card was made. Ask again.' };
  }
  const saved = [];
  for (const it of items) {
    const r = foPaymentAdd_({ booking_id: it.booking_id, amount: it.amount, type: x.type, date: x.date, method: x.method, reference: x.reference }, user);
    if (r.ok === false) return { ok: false, error: r.error + (saved.length ? ' (' + saved.length + ' saved before this)' : '') };
    saved.push(r.payment.payment_id);
  }
  return { saved };
}

// ---------------------------------------------------------------- maintenance / owner blocks ----------------
function foBlockSave_(b, user) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const blk = { block_id: foId_('BLK'), property_id: String(b.property_id || ''), start: foDate_(b.start), end: foDate_(b.end), reason: String(b.reason || 'Maintenance').slice(0, 120), created_at: foNow_(), created_by: user.email };
    if (!foRows_('Properties').some(p => p.property_id === blk.property_id)) return { ok: false, error: 'Choose a villa.' };
    if (!blk.start || !blk.end || blk.end <= blk.start) return { ok: false, error: 'The end date must be after the start date.' };
    const c = foConflicts_({ booking_id: '', whole: true, property_id: blk.property_id, checkin: blk.start, checkout: blk.end, status: 'confirmed' }, foRows_('Bookings'), []);
    if (c.length) return { ok: false, error: 'Guests are booked in those dates.', conflicts: c };
    foAppend_('Blocks', blk); foAudit_(user.email, 'block_add', JSON.stringify(blk), 'ok'); return { block: blk };
  } finally { lock.releaseLock(); }
}
function foBlockDelete_(b, user) {
  const row = foRows_('Blocks').find(x => x.block_id === b.block_id); if (!row) return { ok: false, error: 'Not found.' };
  foDeleteRow_('Blocks', row._row); foAudit_(user.email, 'block_delete', b.block_id, 'ok'); return {};
}

// ---------------------------------------------------------------- reconciliation center ----------------
function foExceptionResolve_(b, user) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const e = foRows_('Exceptions').find(x => x.exception_id === b.exception_id); if (!e) return { ok: false, error: 'Not found.' };
    if (e.status !== 'open') return { ok: false, error: 'Already ' + e.status + '.' };
    const action = b.resolution === 'ignored' ? 'ignored' : 'resolved', note = String(b.note || '').slice(0, 500);
    if (b.apply === 'source' && e.type === 'source_changed') {   // founder chose the new source values
      const data = JSON.parse(e.data || '{}'), rec = data.rec || {}, bk = foRows_('Bookings').find(x => x.booking_id === e.booking_id);
      if (bk) {
        const before = {}; const after = { checkin: foDate_(rec.checkin), checkout: foDate_(rec.checkout), adults: rec.adults || bk.adults, children: rec.children || bk.children };
        if (foHasNum_(rec.gross_amount)) after.gross_amount = foNum_(rec.gross_amount);
        if (rec.external_id) after.external_id = rec.external_id;
        Object.keys(after).forEach(k => { before[k] = bk[k]; bk[k] = after[k]; });
        bk.nights = foNights_(bk.checkin, bk.checkout); bk.source_hash = String(e.origin_ref).split('#')[1] || bk.source_hash;
        bk.updated_at = foNow_(); bk.updated_by = user.email; bk.version = Number(bk.version || 0) + 1;
        foUpdate_('Bookings', bk._row, bk); foHistory_(bk.booking_id, user.email, 'applied_source_change', { before, after });
      }
    } else if (b.apply === 'keep' && e.type === 'source_changed') {
      const bk = foRows_('Bookings').find(x => x.booking_id === e.booking_id);
      if (bk) { bk.source_hash = String(e.origin_ref).split('#')[1] || bk.source_hash; foUpdate_('Bookings', bk._row, bk); foHistory_(bk.booking_id, user.email, 'kept_ledger_values', note); }
    }
    e.status = action; e.resolved_at = foNow_(); e.resolved_by = user.email; e.resolution = note || (b.apply ? 'apply ' + b.apply : action);
    foUpdate_('Exceptions', e._row, e);
    if (e.booking_id) foHistory_(e.booking_id, user.email, 'exception_' + action, e.type + (note ? ': ' + note : ''));
    foAudit_(user.email, 'exception_' + action, e.exception_id + ' ' + e.type, 'ok');
    return {};
  } finally { lock.releaseLock(); }
}

// ---------------------------------------------------------------- settings ----------------
function foChannelSave_(b, user) {
  const ch = foRows_('Channels').find(x => x.channel === b.channel); if (!ch) return { ok: false, error: 'Unknown channel.' };
  for (const k of ['commission_pct', 'payment_fee_pct']) {
    if (b[k] === undefined) continue;
    const v = String(b[k]).trim();
    if (v !== '' && (!foHasNum_(v) || foNum_(v) < 0 || foNum_(v) > 60)) return { ok: false, error: 'Rates must be between 0 and 60%.' };
    ch[k] = v === '' ? '' : foNum_(v);
  }
  ch.notes = String(b.notes || ch.notes || '').slice(0, 200);
  foUpdate_('Channels', ch._row, ch); foAudit_(user.email, 'channel_rates', JSON.stringify(ch), 'ok'); return {};
}

// ---------------------------------------------------------------- everything the portal needs in one call ----------------
/**
 * The portal's data bundle. Cached on the server (CacheService, 1 hour) under the current data version: any write anywhere
 * changes the version (foTouch_/foFlush_), so a cached bundle is never stale; a cache hit avoids ~20 sheet reads.
 */
function foDataLoad_() {
  const p = PropertiesService.getScriptProperties(), key = 'FO_D_' + (p.getProperty('FO_DATA_VER') || '0');
  let d = FO_MEMO.dirty ? null : foCacheGet_(key), cached = !!d;
  if (!d) {
    // never re-enter: a part of the bundle that loads the bundle again recursed until the stack overflowed (hourly job timed out 14–17 Dec)
    if (FO_MEMO.building) throw new Error('foDataLoad_ called while the data bundle is being built: use foRows_ inside bundle parts.');
    FO_MEMO.building = true;
    try { d = foDataBuild_(); } finally { FO_MEMO.building = false; }
    if (!FO_MEMO.dirty) foCachePut_(key, d);
  }
  d.serverTime = foNow_(); d.today = foToday_(); d.lastSync = p.getProperty('FO_LAST_SYNC') || ''; d.cached = cached;
  d.automation = typeof foAutomationStatus_ === 'function' ? foAutomationStatus_() : { active: false };
  return d;
}
function foCachePut_(key, obj, ttl) {
  try {
    const s = JSON.stringify(obj), size = 90000, n = Math.ceil(s.length / size), o = {};
    if (n > 40) return;   // > 3.6 MB: just rebuild each time
    for (let i = 0; i < n; i++) o[key + '_' + i] = s.slice(i * size, (i + 1) * size);
    o[key + '_n'] = String(n);
    CacheService.getScriptCache().putAll(o, ttl || 3600);
  } catch (e) {}
}
function foCacheGet_(key) {
  try {
    const c = CacheService.getScriptCache(), n = Number(c.get(key + '_n') || 0); if (!n) return null;
    const keys = []; for (let i = 0; i < n; i++) keys.push(key + '_' + i);
    const got = c.getAll(keys); let s = '';
    for (const k of keys) { if (got[k] == null) return null; s += got[k]; }
    return JSON.parse(s);
  } catch (e) { return null; }
}
/** Recommendations for the bundle: per property and night, the latest row and the latest made before today (for the daily-change limit and backtests). */
function foDeskRecsForBundle_() {
  const today = foToday_(), lo = FoMetrics.addDays(today, -180), hi = FoMetrics.addDays(today, 120), latest = {}, before = {};
  foRows_('Recommendations').forEach(r => {
    const d = String(r.for_date).slice(0, 10); if (d < lo || d > hi) return;
    const k = r.property + '|' + d; delete r._row;
    if (!latest[k] || r.computed_at > latest[k].computed_at) latest[k] = r;
    if (String(r.computed_at).slice(0, 10) < today && (!before[k] || r.computed_at > before[k].computed_at)) before[k] = r;
  });
  const out = Object.keys(latest).map(k => latest[k]);
  Object.keys(before).forEach(k => { if (before[k] !== latest[k]) out.push(before[k]); });
  return out;
}
function foDataBuild_() {
  const strip = r => { delete r._row; return r; };
  const ex = foRows_('Exceptions');
  return Object.assign({
    serverTime: foNow_(), today: foToday_(), lastSync: PropertiesService.getScriptProperties().getProperty('FO_LAST_SYNC') || '',
    properties: foRows_('Properties').map(strip), channels: foRows_('Channels').map(strip),
    bookings: foRows_('Bookings').map(strip), payments: foRows_('Payments').map(strip), blocks: foRows_('Blocks').map(strip),
    guests: foRows_('Guests').map(g => ({ guest_id: g.guest_id, name: g.name, city: g.city, state: g.state, first_seen: g.first_seen, phone: g.phone, email: g.email })),
    exceptions: ex.filter(e => e.status === 'open').concat(ex.filter(e => e.status !== 'open').slice(-100)).map(strip),
    imports: foRows_('Imports').slice(-50).map(strip),
    competitors: foRows_('Competitors').map(strip), market_rates: foMarketRatesForBundle_(), demand_signals: foRows_('DemandSignals').slice(-600).map(strip),
    seo_keywords: foRows_('SeoKeywords').map(strip), seo_ranks: foRows_('SeoRanks').slice(-3000).map(strip), seo_topics: foRows_('SeoTopics').map(strip), campaigns: foRows_('Campaigns').map(strip),
    signals: foRows_('Signals').slice(-3000).map(strip), comp_set: foRows_('CompSet').map(strip), comp_changes: foRows_('CompChanges').slice(-200).map(strip),
    recommendations: foDeskRecsForBundle_(), price_decisions: foRows_('PriceDecisions').slice(-1500).map(strip),
    bot_runs: foRows_('BotRuns').slice(-300).map(strip),
    deleted_records: foRows_('DeletedRecords').slice(-300).map(r => ({ deleted_id: r.deleted_id, deleted_at: r.deleted_at, deleted_by: r.deleted_by, kind: r.kind, record_id: r.record_id, summary: r.summary, reason: r.reason })),
    search_keywords: (() => { const rows = foRows_('SearchKeywords'), d = rows.map(r => String(r.date)).sort(); const keep = d.filter((v, i) => d.indexOf(v) === i).slice(-14); return rows.filter(r => keep.indexOf(String(r.date)) >= 0).map(strip); })(),
    search_extra: (() => { const rows = foRows_('SearchExtra'), last = rows.map(r => String(r.date)).sort().pop(); return rows.filter(r => String(r.date) === last).map(strip); })(),
    employees: foRows_('Employees').map(strip), salary_payments: foRows_('SalaryPayments').slice(-1500).map(strip), employee_reviews: foRows_('EmployeeReviews').slice(-800).map(strip),
    crm_messages: foRows_('CrmMessages').slice(-1500).map(strip), crm_leads: foRows_('CrmLeads').map(strip), crm_tasks: foRows_('CrmTasks').map(strip), crm_templates: foRows_('CrmTemplates').map(strip),
    channel_manager: typeof foCmBundle_ === 'function' ? foCmBundle_() : null,
    breakfast_orders: typeof foBfBundle_ === 'function' ? foBfBundle_() : [],   // guest breakfast orders (FoBreakfast.gs)
    news: foRows_('News').filter(r => String(r.fetched_at) >= (foDate_(new Date(Date.now() - 30 * 86400000)) || '')).slice(-400).map(strip),
  }, typeof foInsightsData_ === 'function' ? foInsightsData_() : {});
}

/** Competitor prices for the portal and the engines: the last 30 days of observations (newest 6000), lean fields only. */
function foMarketRatesForBundle_() {
  const since = foDate_(new Date(Date.now() - 30 * 86400000)) || '';
  return foRows_('MarketRates').filter(r => !since || String(r.observed_at) >= since).slice(-6000).map(r => ({ competitor: r.competitor, observed_at: r.observed_at, stay_date: r.stay_date, nights: r.nights,
    unit_type: r.unit_type, bedrooms: r.bedrooms, sleeps: r.sleeps, price_total: r.price_total, price_per_night: r.price_per_night, taxes_included: r.taxes_included, source_type: r.source_type,
    source_url: r.source_url, confidence: r.confidence, availability: r.availability, group_size: r.group_size, target_property: r.target_property, platform: r.platform, collected_by: r.collected_by, obs_id: r.obs_id }));
}

// ---------------------------------------------------------------- bulk delete (founder only, emailed code) ----------------
/** Step 1: the founder picks bookings; a 6-digit code listing them is emailed to the founder's main address (valid 10 minutes). */
function foBookingsDeleteRequest_(b, user) {
  const ids = (Array.isArray(b.booking_ids) ? b.booking_ids : []).map(String).filter((x, i, a) => x && a.indexOf(x) === i).slice(0, 100);
  const all = foRows_('Bookings'), picked = ids.map(id => all.find(x => x.booking_id === id)).filter(Boolean);
  if (!picked.length) return { ok: false, error: 'Select at least one booking.' };
  if (foCounter_('FO_DELREQ', 3600) > 6) return { ok: false, error: 'Too many delete requests this hour. Please wait.' };
  const id = foRandom_(), otp = foOtp_(), to = foDeskRecipient_();
  CacheService.getScriptCache().put('FO_D_' + id, JSON.stringify({ ids: picked.map(x => x.booking_id), reason: foClean_(b.reason, 300), by: user.email, digest: foHmac_(id + ':' + otp), tries: 0, created: Date.now() }), 630);
  const lines = picked.map(x => '• ' + x.booking_id + ' · ' + (x.guest_name || 'guest') + ' · ' + x.property_id + ' · ' + x.checkin + ' → ' + x.checkout + (foHasNum_(x.gross_amount) ? ' · ₹' + foNum_(x.gross_amount) : '')).join('\n');
  MailApp.sendEmail({ to: to, subject: 'AP Villas: approve deleting ' + picked.length + ' booking' + (picked.length === 1 ? '' : 's'),
    body: 'Code to approve: ' + otp + '\n\nThis deletes these bookings (and their payments) from the Founder OS ledger. A full copy is kept in the DeletedRecords sheet.\n\n' + lines + (b.reason ? '\n\nReason: ' + foClean_(b.reason, 300) : '') + '\n\nRequested by ' + user.email + '. The code expires in 10 minutes. If you did not ask for this, ignore this email.' });
  foAudit_(user.email, 'delete_requested', picked.length + ' bookings', 'ok');
  return { challenge: id, count: picked.length, to: foMask_(to) };
}
/** Step 2: with the right code, each booking and its payments move to DeletedRecords; source records are remembered so syncs never re-import them. */
function foBookingsDeleteConfirm_(b, user) {
  const cache = CacheService.getScriptCache(), key = 'FO_D_' + String(b.challenge || ''), raw = cache.get(key);
  if (!raw) return { ok: false, error: 'This approval has expired. Select the bookings and request a new code.' };
  const ch = JSON.parse(raw);
  if (ch.by !== user.email) return { ok: false, error: 'This approval belongs to another user.' };
  if (foHmac_(b.challenge + ':' + String(b.otp || '').trim()) !== ch.digest) {
    ch.tries++; if (ch.tries >= 5) { cache.remove(key); return { ok: false, error: 'Too many wrong codes. Request a new one.' }; }
    cache.put(key, JSON.stringify(ch), 600); return { ok: false, error: 'That code is not right. ' + (5 - ch.tries) + ' tries left.' };
  }
  cache.remove(key);
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    const now = foNow_(), bookings = foRows_('Bookings'), payments = foRows_('Payments'), del = [], rowsB = [], rowsP = [];
    ch.ids.forEach(id => {
      const x = bookings.find(r => r.booking_id === id); if (!x) return;
      const pays = payments.filter(p => p.booking_id === id), clean = o => { const c = Object.assign({}, o); delete c._row; return c; };
      del.push({ deleted_id: foId_('DEL'), deleted_at: now, deleted_by: user.email, kind: 'booking', record_id: id, origin: x.origin || '', origin_ref: x.origin_ref || '', channel: x.channel || '', external_id: x.external_id || '',
        summary: (x.guest_name || 'guest') + ' · ' + x.property_id + ' · ' + x.checkin + ' → ' + x.checkout + (foHasNum_(x.gross_amount) ? ' · ₹' + foNum_(x.gross_amount) : '') + (pays.length ? ' · ' + pays.length + ' payment(s)' : ''),
        reason: ch.reason || '', data_json: JSON.stringify({ booking: clean(x), payments: pays.map(clean) }).slice(0, 45000) });
      rowsB.push(x._row); pays.forEach(p => rowsP.push(p._row));
    });
    del.forEach(r => foAppend_('DeletedRecords', r));
    rowsP.sort((a, c) => c - a).forEach(r => foDeleteRow_('Payments', r));   // bottom-up so row numbers stay valid
    rowsB.sort((a, c) => c - a).forEach(r => foDeleteRow_('Bookings', r));
    foAudit_(user.email, 'bookings_deleted', del.map(d => d.record_id).join(', ').slice(0, 500), 'ok');
    foTouch_();
    return { result: { deleted: del.length, payments: rowsP.length } };
  } finally { lock.releaseLock(); }
}
