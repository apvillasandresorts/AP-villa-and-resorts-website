/**
 * AP Villas Founder OS · the guest's "Your stay is ready" email, about 6 hours before the arrival time they gave at e-check-in.
 * (paste as a NEW Apps Script file "FoStayReady", LAST in the file list; then run foSrSetup() once from the editor.)
 *
 *   - checkin.html asks "Expected arrival time at the villa" (required). Code.gs already stores it in the e-check-in sheet
 *     (column "Arrival time"). Nothing in Code.gs changes.
 *   - Every 15 minutes foSrTick() looks at e-check-ins arriving in the next two days and sends each guest, once, a warm
 *     AP Villas email: your stay is ready, how to reach the villa (by the way they said they are coming), Ujjain good-to-know
 *     (temple bookings only through official channels, phones, dress, crowds, weather), getting around, the villa basics
 *     and who to call.
 *   - When: arrival minus 6 hours. If that falls at night (10 PM to 7 AM IST) it goes at 7 AM, or at 9 PM the evening before
 *     when 7 AM would be less than 3 hours before arrival. No arrival time (older check-ins) = check-in time 10:30 AM.
 *     A guest who checks in less than 6 hours before arriving gets it at the next run (at least 10 minutes after the welcome
 *     email), never after the arrival time.
 *   - Never sent: no valid email, a TEST guest, the booking is cancelled / no-show in Founder OS, the arrival time has passed,
 *     or one already went to that email for that check-in date. Founder OS check-in date wins if the dates were changed there.
 *   - Every send or skip is one row in the StayReadyMails tab, and a sent mail goes on the booking's history.
 *   - Stop it any time: Script property FO_SR_OFF = 1 (or delete the foSrTick trigger).
 *
 *   - foGuestHeader_() is the shared header of every guest email (see below); Code.gs, FoPayEdit.gs and BlogMailer use it when present.
 *
 * Run testStayReadyEmail() from the editor to send yourself a [SAMPLE] (made-up guest).
 */
const FO_SR = {
  SITE: 'https://www.apvillasandresorts.in', REPLY_TO: 'apvillasandresorts@gmail.com',
  HOURS_BEFORE: 6, QUIET_FROM: 22, QUIET_TO: 7, EVENING: 21, MIN_GAP_H: 3, DEFAULT_TIME: '10:30', CHECKIN_TIME: '10:30',
  MAPS: { 'Rudrangan Suites': 'https://www.google.com/maps/place/?q=place_id:ChIJoURgpAh1YzkR-EA--R8-S4o' },
  OWNER: { name: 'Apoorv Singh', phone: '+91 89990 61598', wa: '918999061598' },
  GREEN: '#1F4D3A', GOLD: '#B88A2C', GOLD_L: '#E8C77A', CREAM: '#F6F1E7', CREAM2: '#FBF6EA', MINT: '#F3F6F4', INK: '#1E1B16', MUTED: '#6B6458', LINE: '#E6DCC6', LINK: '#B5532A', WA: '#177A40',
};

// ---------------------------------------------------------------- timing ----------------
/** "14:00", "2:30 PM", a Sheets time (Date) → "HH:mm", or '' when it is not a time. */
function foSrTime_(v) {
  if (v && typeof v === "object" && typeof v.getTime === "function") return isNaN(v.getTime()) ? "" : Utilities.formatDate(v, FO.TZ, "HH:mm");
  const m = String(v == null ? '' : v).trim().match(/^(\d{1,2})[:.](\d{2})(?::\d{2})?\s*([ap]\.?m\.?)?$/i);
  if (!m) return '';
  let h = Number(m[1]); const min = Number(m[2]), ap = (m[3] || '').toLowerCase();
  if (ap) { if (h < 1 || h > 12) return ''; h = h % 12 + (ap[0] === 'p' ? 12 : 0); }
  return h > 23 || min > 59 ? '' : ('0' + h).slice(-2) + ':' + ('0' + min).slice(-2);
}
/** IST wall time → epoch ms. India has no daylight saving. */
function foSrAt_(date, hhmm) { return Date.parse(date + 'T' + hhmm + ':00+05:30'); }
function foSrHour_(ms) { return Number(Utilities.formatDate(new Date(ms), FO.TZ, 'H')); }
function foSrDay_(ms) { return Utilities.formatDate(new Date(ms), FO.TZ, 'yyyy-MM-dd'); }
function foSrShift_(day, n) { const t = new Date(day + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }

/** When the mail should go: arrival − 6 h, moved out of the night (see the header). */
function foSrPlan_(checkin, time) {
  const given = foSrTime_(time), hhmm = given || FO_SR.DEFAULT_TIME, arrive = foSrAt_(checkin, hhmm);
  let send = arrive - FO_SR.HOURS_BEFORE * 3600000, moved = '';
  const h = foSrHour_(send);
  if (h >= FO_SR.QUIET_FROM || h < FO_SR.QUIET_TO) {
    const d = foSrDay_(send), morning = foSrAt_(h >= FO_SR.QUIET_FROM ? foSrShift_(d, 1) : d, ('0' + FO_SR.QUIET_TO).slice(-2) + ':00');
    if (arrive - morning >= FO_SR.MIN_GAP_H * 3600000) { send = morning; moved = 'morning'; }
    else { send = foSrAt_(h >= FO_SR.QUIET_FROM ? d : foSrShift_(d, -1), FO_SR.EVENING + ':00'); moved = 'evening before'; }
  }
  return { arrive, send, time: hhmm, given: !!given, moved };
}
/** Is it night now (no late mails then, unless the guest arrives before the night is over)? */
function foSrQuiet_(now) { const h = foSrHour_(now); return h >= FO_SR.QUIET_FROM || h < FO_SR.QUIET_TO; }

// ---------------------------------------------------------------- the run ----------------
const FO_SR_TAB = ['ref', 'email', 'guest_name', 'villa', 'checkin', 'arrival', 'planned_at', 'sent_at', 'status', 'detail', 'booking_id'];

/** Every 15 minutes (time trigger). Returns a one-line summary. */
function foSrTick() {
  if (String(PropertiesService.getScriptProperties().getProperty('FO_SR_OFF') || '') === '1') return 'off';
  const lock = LockService.getScriptLock(); if (!lock.tryLock(20000)) return 'busy';
  try { const r = foSrRun_(Date.now()); foFlush_(); return r; } finally { lock.releaseLock(); }
}

function foSrRun_(now) {
  const sh = sheet_(), data = sh.getDataRange().getValues(), head = (data[0] || []).map(String);
  const col = t => head.indexOf(t), v = (r, t) => { const i = col(t); return i < 0 ? '' : r[i]; };
  const today = foSrDay_(now), from = foSrShift_(today, -1), to = foSrShift_(today, 2);
  const done = {};
  foRows_('StayReadyMails').forEach(x => { if (/^(sent|skipped)/.test(x.status)) { done['r|' + x.ref] = x.status; if (x.status === 'sent') done['e|' + String(x.email).toLowerCase() + '|' + x.checkin] = true; } });
  const bookings = {};
  foRows_('Bookings').forEach(b => { if (b.origin === 'echeckin' && b.origin_ref) bookings[b.origin_ref] = b; });
  const out = { sent: 0, skipped: 0, waiting: 0 };
  for (let i = data.length - 1; i >= 1; i--) {   // newest first: a guest who filled the form twice gets the latest details
    const r = data[i], ref = String(v(r, 'Reference') || '').trim();
    if (!ref || done['r|' + ref]) continue;
    const bk = bookings[ref] || null;
    const checkin = foDate_(bk && bk.checkin ? bk.checkin : v(r, 'Check-in'));
    if (!checkin || checkin < from || checkin > to) continue;
    const f = {
      ref, guest_name: String(v(r, 'Main guest') || ''), email: String(v(r, 'Email') || '').trim(), villa: String(v(r, 'Villa') || ''),
      checkin_date: checkin, checkout_date: foDate_(bk && bk.checkout ? bk.checkout : v(r, 'Check-out')), arrival_time: v(r, 'Arrival time'),
      adults: String(v(r, 'Adults') || ''), children: String(v(r, 'Children') || ''), arrival_mode: String(v(r, 'Coming by') || ''),
      vehicle_number: String(v(r, 'Vehicle') || '').replace(/^'/, ''), booking_id: bk ? bk.booking_id : '',
    };
    const plan = foSrPlan_(checkin, f.arrival_time);
    const submitted = v(r, 'Submitted at'), subMs = submitted instanceof Date ? submitted.getTime() : Date.parse(String(submitted || '')) || 0;
    const base = { ref, email: f.email, guest_name: f.guest_name.slice(0, 80), villa: f.villa, checkin, arrival: plan.time + (plan.given ? '' : ' (not given)'), planned_at: foSrIso_(plan.send), booking_id: f.booking_id };
    const skip = why => { foAppend_('StayReadyMails', Object.assign({}, base, { status: 'skipped', detail: why })); done['r|' + ref] = 'skipped'; out.skipped++; };
    if (now >= plan.arrive) { if (subMs && subMs >= plan.arrive) skip('checked in after the arrival time'); else if (now - plan.arrive > 6 * 3600000) skip('arrival time passed'); continue; }
    if (now < plan.send) { out.waiting++; continue; }
    if (subMs && now - subMs < 10 * 60000) { out.waiting++; continue; }   // just checked in: the welcome email goes first
    if (now - plan.send > 30 * 60000 && foSrQuiet_(now) && plan.arrive - now > 3 * 3600000) { out.waiting++; continue; }   // late, at night, and there is still time in the morning
    if (/^\s*TEST\b/i.test(f.guest_name)) { skip('test guest'); continue; }
    if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(f.email)) { skip('no email'); continue; }
    if (bk && /cancel|no_show/.test(String(bk.status))) { skip('booking ' + bk.status); continue; }
    if (done['e|' + f.email.toLowerCase() + '|' + checkin]) { skip('already sent for this stay'); continue; }
    if (MailApp.getRemainingDailyQuota() < 1) { out.waiting++; break; }
    const m = foSrBuild_(f, { now });
    try {
      MailApp.sendEmail({ to: f.email, subject: m.subject, htmlBody: m.html, body: m.text, name: 'AP Villas & Resorts', replyTo: FO_SR.REPLY_TO });
    } catch (e) { foAppend_('StayReadyMails', Object.assign({}, base, { status: 'failed', detail: String(e && e.message || e).slice(0, 200) })); continue; }   // retried next run
    foAppend_('StayReadyMails', Object.assign({}, base, { sent_at: foNow_(), status: 'sent', detail: plan.moved ? 'moved to ' + plan.moved : '' }));
    if (f.booking_id) foHistory_(f.booking_id, 'system', 'guest_emailed', { what: 'stay-ready email', to: f.email, arrival: plan.time });
    done['r|' + ref] = 'sent'; done['e|' + f.email.toLowerCase() + '|' + checkin] = true; out.sent++;
  }
  return 'stay-ready: ' + out.sent + ' sent, ' + out.skipped + ' skipped, ' + out.waiting + ' waiting';
}
function foSrIso_(ms) { return Utilities.formatDate(new Date(ms), FO.TZ, "yyyy-MM-dd'T'HH:mm:ssXXX"); }

// ---------------------------------------------------------------- the email ----------------
function foSrBuild_(f, opt) {
  const K = FO_SR, now = (opt && opt.now) || Date.now();
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const site = typeof SITE !== 'undefined' ? SITE : K.SITE;
  const owner = typeof OWNER !== 'undefined' && OWNER && OWNER.phone ? OWNER : K.OWNER;
  const care = typeof CARETAKER !== 'undefined' && CARETAKER && /\d{6}/.test(String(CARETAKER.phone).replace(/\D/g, '')) ? CARETAKER : null;   // the repo has a placeholder; the live script has the real number
  const wifi = typeof WIFI !== 'undefined' && WIFI ? WIFI[f.villa] : null;
  const address = typeof ADDRESS !== 'undefined' && ADDRESS ? ADDRESS[f.villa] || '' : '';
  const maps = K.MAPS[f.villa] || '';
  const plan = foSrPlan_(f.checkin_date, f.arrival_time);
  const time12 = hhmm => { const [h, m] = hhmm.split(':').map(Number); return (h % 12 || 12) + ':' + ('0' + m).slice(-2) + (h < 12 ? ' AM' : ' PM'); };
  const dayName = d => Utilities.formatDate(new Date(d + 'T12:00:00+05:30'), FO.TZ, 'EEEE, d MMMM');
  const rel = plan.arrive - now < 36 * 3600000 ? (foSrDay_(plan.arrive) === foSrDay_(now) ? 'today' : foSrDay_(plan.arrive) === foSrShift_(foSrDay_(now), 1) ? 'tomorrow' : '') : '';
  const when = (rel ? rel + ', ' : '') + dayName(f.checkin_date);
  const first = String(f.guest_name || '').trim().split(/\s+/)[0] || 'ji';
  const villa = f.villa && !/not sure/i.test(f.villa) ? f.villa : 'your villa';
  const adults = Math.round(Number(f.adults) || 0), kids = Math.round(Number(f.children) || 0);
  const guests = (adults ? adults + ' adult' + (adults === 1 ? '' : 's') : '') + (kids ? ', ' + kids + ' child' + (kids === 1 ? '' : 'ren') : '');
  const early = plan.given && plan.time < K.CHECKIN_TIME;
  const month = Number(String(f.checkin_date).slice(5, 7));
  const mode = String(f.arrival_mode || '');
  const tel = p => 'tel:' + String(p).replace(/[^\d+]/g, '');

  const h2 = t => `<h2 style="font:600 19px Georgia,serif;color:${K.GREEN};margin:28px 0 10px;padding-bottom:6px;border-bottom:2px solid ${K.GOLD_L};border-image:linear-gradient(90deg,${K.GOLD} 0%,${K.GOLD_L} 40%,rgba(232,199,122,0) 100%) 1">${t}</h2>`;
  const li = (title, text) => `<li style="margin:0 0 9px">${title ? `<b>${title}</b> ` : ''}${text}</li>`;
  const ul = items => `<ul style="padding-left:18px;margin:0;font-size:14.5px">${items.join('')}</ul>`;
  const row = (k, val) => val ? `<tr><td style="padding:5px 14px 5px 0;color:${K.MUTED};font-size:13px;white-space:nowrap;vertical-align:top">${k}</td><td style="padding:5px 0;font-size:15px;color:${K.INK}"><b>${val}</b></td></tr>` : '';
  const btn = (href, label, solid) => `<a href="${esc(href)}" style="display:inline-block;${solid ? `background-color:${K.GREEN};background-image:linear-gradient(135deg,#2C6A50 0%,#163A2B 100%);color:#fff` : `background-color:#fff;background-image:linear-gradient(180deg,#FFFFFF 0%,#F6F1E7 100%);color:${K.GREEN}`};border:1px solid ${K.GREEN};border-radius:999px;padding:10px 16px;margin:0 6px 8px 0;font:600 14px Arial,Helvetica,sans-serif;text-decoration:none;white-space:nowrap">${label}</a>`;

  // getting here, by how they said they are coming
  const reach = [];
  if (/flight/i.test(mode)) reach.push(li('From Indore airport:', 'Indore is the nearest airport, about an hour and a half from Ujjain by road. If you would like us to send a car, WhatsApp us (sedan from ₹2,500, one way; we confirm the exact fare on WhatsApp).'));
  else if (/train/i.test(mode)) reach.push(li('From Ujjain Junction:', 'autos and e-rickshaws wait outside the station. Agree the fare before you sit, or book a cab on an app.'));
  else if (/own car/i.test(mode)) reach.push(li('Coming by car:', 'private parking is ready for you' + (f.vehicle_number ? ' (we have your vehicle number, ' + esc(f.vehicle_number) + ')' : '') + '. Set your map to the villa, not the temple: the roads around Mahakal get very crowded.'));
  else if (/bus/i.test(mode)) reach.push(li('Coming by bus:', 'autos and e-rickshaws are easy to find at the bus stand. Agree the fare before you sit, or book a cab on an app.'));
  else if (/taxi/i.test(mode)) reach.push(li('Coming by taxi:', 'please give your driver the villa location (below), not the temple. The roads around Mahakal get very crowded.'));
  if (maps || address) reach.push(li('Location:', (address ? esc(address) + '. ' : '') + (maps ? `<a href="${esc(maps)}" style="color:${K.LINK}">Open in Google Maps</a>` : '')));
  else reach.push(li('Location:', 'WhatsApp our caretaker and we will send you the villa pin.'));
  reach.push(li('About 30 minutes away?', 'Share your live location with our caretaker on WhatsApp, so we can be ready to welcome you at the gate.'));
  if (early) reach.push(li('Arriving before 10:30 AM?', 'Check-in is from 10:30 AM. WhatsApp us and we will do our best to have the villa ready earlier, if no guest is staying in it before you.'));

  const weather = month >= 11 || month <= 2 ? 'Winter mornings and nights in Ujjain are cold, especially before dawn if you go for Bhasma Aarti. A shawl or jacket helps.'
    : month <= 6 ? 'Afternoons in Ujjain get very hot. Carry water, and plan temple visits for early morning or evening.'
    : month <= 9 ? 'It is the rainy season. Carry an umbrella and expect wet, busy roads.' : 'Days are pleasant and evenings cool. Early mornings can be chilly for Bhasma Aarti.';
  const aware = [
    li('Book temple services only through official channels.', 'Bhasma Aarti, darshan and puja are booked on the Mahakaleshwar temple\'s official website or at the temple counters. People near the temple may offer "VIP" or quick darshan for money: please say no politely. Ujjain police have shut down fake booking websites and caught fake VIP passes. Our caretaker will show you the right way.'),
    li('Phones stay outside.', 'Mobile phones are not allowed inside the Mahakal temple. Leave phones, leather items and big bags at the villa.'),
    li('For Bhasma Aarti,', 'men usually wear a dhoti and women a saree or other traditional clothes. Carry the same photo ID you used to book.'),
    li('Crowds:', 'Mondays, weekends and festival days are the busiest. Keep wallets, phones and children close in the queues and markets.'),
    li('Weather:', weather),
  ];
  const around = [
    li('Mahakal shuttle:', 'available for in-house guests. Ask our caretaker for the timing.'),
    li('Autos and e-rickshaws', 'are the easiest way to hop between temples, ghats and markets. Agree the fare before you sit.'),
    li('A car for the day:', 'for Kal Bhairav, Mangalnath, Harsiddhi, Ram Ghat and more, we can arrange a car (half-day temple tour from ₹2,500, full day from ₹3,500; we confirm the exact fare on WhatsApp). <a href="' + esc(site) + '/travel.html" style="color:' + K.LINK + '">See trips</a>'),
  ];
  const villaBits = [
    li('Breakfast:', 'orders are taken from 7 AM to 9 AM: poha, samosa, jalebi, bread toast, with tea or coffee.'),
    li('Drinking water:', 'bottled pure RO water with added minerals, UV and carbon filtered.'),
    li('Wi-Fi:', wifi && wifi.name ? 'network <b>' + esc(wifi.name) + '</b>, password <b>' + esc(wifi.password) + '</b>.' : 'Our caretaker will share the network and password when you arrive.'),
    li('House rules:', 'no smoking and no alcohol at the villas, so every family can stay in peace. Check-out is by 9:30 AM.'),
  ];
  const who = (role, phone, wa, note, bg, bg2) => `<tr><td style="padding:13px 14px;background-color:${bg};background-image:linear-gradient(135deg,${bg} 0%,${bg2} 100%);border-radius:12px;border:1px solid ${K.LINE};vertical-align:top">
      <b style="color:${K.GREEN};font:600 16px Georgia,serif">${role}</b><br><a href="${esc(tel(phone))}" style="color:${K.LINK};font-size:16px;font-weight:bold;text-decoration:none">${esc(phone)}</a> · <a href="https://wa.me/${esc(wa)}" style="color:${K.WA}">WhatsApp</a><br>
      <span style="font-size:13px;color:${K.MUTED}">${note}</span></td></tr>`;

  const html = `<!doctype html><html><body style="margin:0;padding:0;background:${K.CREAM}">
<div style="display:none;max-height:0;overflow:hidden">We are getting ${esc(villa)} ready for you. Arriving ${esc(when)}, around ${time12(plan.time)}.</div>
<div style="background-color:${K.CREAM};background-image:linear-gradient(180deg,#EADFC6 0%,${K.CREAM} 260px);padding:22px 10px;font-family:Arial,Helvetica,sans-serif">
  <div style="max-width:620px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;border:1px solid ${K.LINE};box-shadow:0 8px 28px rgba(31,77,58,.12)">
    ${foGuestHeader_({ site })}
    <div style="padding:24px 26px 30px;color:${K.INK};line-height:1.55">
      <div style="font:bold 11px Arial,Helvetica,sans-serif;letter-spacing:.16em;color:${K.GOLD}">YOUR STAY IS READY</div>
      <p style="font:600 22px Georgia,serif;color:${K.GREEN};margin:6px 0 8px">Namaste ${esc(first)} 🙏 welcome to Ujjain</p>
      <p style="margin:0 0 6px">We are getting <b>${esc(villa)}</b> ready for you, and we look forward to welcoming your family ${esc(when)}, around <b>${time12(plan.time)}</b>.</p>
      <p style="margin:0;color:${K.MUTED};font-size:14px">A few things below will make your arrival and your darshan easy. If your plans change, just reply or WhatsApp us.</p>

      <table style="border-collapse:separate;margin:16px 0 4px;background-color:${K.CREAM2};background-image:linear-gradient(135deg,#FFFCF5 0%,#F7EDD6 100%);border:1px solid ${K.LINE};border-left:4px solid ${K.GOLD};border-radius:12px;width:100%"><tr><td style="padding:12px 14px">
        <table style="border-collapse:collapse">${row('Villa', esc(villa))}${row('Arriving', esc(dayName(f.checkin_date)) + ', around ' + time12(plan.time))}${row('Check-out', f.checkout_date ? esc(dayName(f.checkout_date)) + ', by 9:30 AM' : '')}${row('Guests', esc(guests))}${row('Reference', esc(f.ref))}</table>
      </td></tr></table>
      <p style="margin:14px 0 0">${maps ? btn(maps, 'Open villa in Maps', true) : ''}${care ? btn('https://wa.me/' + care.wa, 'WhatsApp caretaker', !maps) : ''}${btn('https://wa.me/' + owner.wa, 'WhatsApp owner', !maps && !care)}</p>

      ${h2('Getting here')}
      ${ul(reach)}

      ${h2('Ujjain: good to know')}
      ${ul(aware)}

      ${h2('Getting around')}
      ${ul(around)}

      ${h2('At your villa')}
      ${ul(villaBits)}

      ${h2('Who to call')}
      <table style="border-collapse:separate;border-spacing:0;width:100%">
        ${care ? who('Caretaker', care.phone, care.wa, 'At the villa: arrival and keys, Wi-Fi, housekeeping, shuttle and Bhasma Aarti help.', '#FFFDF8', '#F5EBD3') + '<tr><td style="height:8px"></td></tr>' : ''}
        ${who('Owner', owner.phone, owner.wa, 'Food orders, cars and trips, payments, and any change to your stay.', '#FBFDFC', '#E3EEE8')}
      </table>

      <p style="margin:28px 0 0">May Baba Mahakal bless your family with a peaceful darshan. See you soon! Har Har Mahadev 🙏</p>
      <p style="margin:6px 0 0"><b>${esc(owner.name)}</b><br>AP Villas &amp; Resorts, Ujjain<br><a href="${esc(site)}" style="color:${K.LINK}">${esc(site.replace('https://', ''))}</a></p>
    </div>
  </div>
</div></body></html>`;

  const plain = s => s.replace(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g, '$2 ($1)').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const section = (t, items) => '\n' + t + '\n' + items.map(x => '- ' + plain(x).trim()).join('\n') + '\n';
  const text = `Namaste ${first}, welcome to Ujjain.\n\nWe are getting ${villa} ready for you, and we look forward to welcoming your family ${when}, around ${time12(plan.time)}.\nReference: ${f.ref}\n` +
    section('Getting here', reach) + section('Ujjain: good to know', aware) + section('Getting around', around) + section('At your villa', villaBits) +
    `\nWho to call\n${care ? '- Caretaker: ' + care.phone + '\n' : ''}- Owner: ${owner.phone}\n\nHar Har Mahadev!\n${owner.name}\nAP Villas & Resorts, Ujjain\n${site}`;
  return { subject: `Your stay is ready, ${first} 🙏 ${villa === 'your villa' ? '' : villa + ', '}${Utilities.formatDate(new Date(f.checkin_date + 'T12:00:00+05:30'), FO.TZ, 'd MMM')} · AP Villas & Resorts`, html, text };
}

// ---------------------------------------------------------------- the guest mail header (every guest email) ----------------
/**
 * One header for every email that goes to guests: this stay-ready email, the e-check-in welcome (Code.gs guestEmail_),
 * the updated booking email (FoPayEdit.gs) and the Journal emails (BlogMailer). Deep green with a soft light, the owner's logo
 * (unchanged) on an ivory plate inside a gold gradient frame, a fine gold outline around the whole header, a gold ornament
 * and the tagline, with gold gradient bars above and below. Colour fallbacks are set for mail apps that ignore gradients.
 * opt.site: site root; opt.kicker: an optional small line under the tagline (e.g. THE AP VILLAS JOURNAL); opt.href: logo link.
 */
function foGuestHeader_(opt) {
  opt = opt || {};
  const site = opt.site || (typeof SITE !== 'undefined' ? SITE : FO_SR.SITE);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const goldBar = h => `<div style="height:${h}px;background-color:#B88A2C;background-image:linear-gradient(90deg,#6E4C14 0%,#B88A2C 18%,#F5E3A8 50%,#B88A2C 82%,#6E4C14 100%);font-size:0;line-height:0">&nbsp;</div>`;
  const rule = dir => `<td width="70" valign="middle" style="width:70px;vertical-align:middle"><div style="height:1px;background-color:#B88A2C;background-image:linear-gradient(${dir},rgba(232,199,122,0) 0%,#E8C77A 100%);font-size:0;line-height:0;overflow:hidden">&nbsp;</div></td>`;
  const logo = `<img src="${esc(site)}/assets/brand/logo-full-1200.png" alt="AP Villas &amp; Resorts" width="232" style="display:block;width:232px;max-width:100%;height:auto;border:0">`;
  return `<div style="background-color:#1F4D3A;background-image:radial-gradient(120% 90% at 50% 0%,#2E6E53 0%,#1F4D3A 52%,#11301F 100%);text-align:center">
      ${goldBar(3)}
      <div style="padding:14px">
        <div style="border:1px solid #B88A2C;border-color:rgba(232,199,122,.55);border-radius:14px;padding:22px 16px 18px">
          <table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:0 auto;border-collapse:separate"><tr>
            <td style="background-color:#B88A2C;background-image:linear-gradient(135deg,#7A5518 0%,#E8C77A 26%,#B88A2C 50%,#F5E3A8 74%,#8C6420 100%);border-radius:16px;padding:2px">
              <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate"><tr>
                <td style="background-color:#FFFDF7;background-image:linear-gradient(180deg,#FFFFFF 0%,#F7EEDA 100%);border-radius:14px;padding:12px 22px">${opt.href ? `<a href="${esc(opt.href)}">${logo}</a>` : logo}</td>
              </tr></table>
            </td>
          </tr></table>
          <table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:16px auto 0"><tr>${rule('90deg')}<td style="padding:0 10px;color:#E8C77A;font:13px Georgia,serif;line-height:1">&#10022;</td>${rule('270deg')}</tr></table>
          <div style="color:#F3DFA2;font:italic 16px Georgia,serif;margin-top:9px;letter-spacing:.3px">Where devotion feels at home</div>
          ${opt.kicker ? `<div style="font:600 10.5px Arial,Helvetica,sans-serif;letter-spacing:.28em;color:#E8C77A;margin-top:10px">${esc(opt.kicker)}</div>` : ''}
        </div>
      </div>
      ${goldBar(4)}
    </div>`;
}

// ---------------------------------------------------------------- editor helpers ----------------
/** Run once after pasting this file: creates the 15-minute trigger (safe to re-run) and the StayReadyMails tab. */
function foSrSetup() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'foSrTick').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('foSrTick').timeBased().everyMinutes(15).create();
  foTab_('StayReadyMails');
  return 'foSrTick runs every 15 minutes';
}
/** Sends the founder a [SAMPLE] stay-ready email with a made-up guest. */
function testStayReadyEmail() {
  const to = String(PropertiesService.getScriptProperties().getProperty('FO_FOUNDER_EMAIL') || Session.getEffectiveUser().getEmail());
  const d = foSrShift_(foToday_(), 1);
  const m = foSrBuild_({ ref: 'ECI-SAMPLE', guest_name: 'Sample Guest (not real)', email: to, villa: 'Rudrangan Suites', checkin_date: d, checkout_date: foSrShift_(d, 2), arrival_time: '14:00', adults: '4', children: '2', arrival_mode: 'Train' });
  MailApp.sendEmail({ to, subject: '[SAMPLE] ' + m.subject, htmlBody: m.html, body: m.text, name: 'AP Villas & Resorts', replyTo: FO_SR.REPLY_TO });
  return 'sent to ' + to;
}

// ---------------------------------------------------------------- install ----------------
(function foSrInstall_() { if (typeof FO_TABS !== 'undefined' && !FO_TABS.StayReadyMails) FO_TABS.StayReadyMails = FO_SR_TAB; })();
