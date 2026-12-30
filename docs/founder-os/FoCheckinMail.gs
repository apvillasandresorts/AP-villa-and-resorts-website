/**
 * AP Villas Founder OS · the owner's "New e-check-in" email, and the ID count the caretaker sees
 * (paste as a new Apps Script file "FoCheckinMail", LAST in the file list; Code.gs calls foEcmOwnerMail_ when it exists).
 *
 *   - Every e-check-in (checkin.html → Code.gs doPost) emails the owner. This file builds that email in the AP Villas style
 *     (green, gold, cream): guest, stay, payment, ID documents expected vs received, other guests, special requests, and buttons
 *     that open the booking in Founder OS straight at the right place (details, edit, payment fix, + payment, guest IDs).
 *     The links carry only the check-in reference; Founder OS asks for its own sign-in and finds the booking itself.
 *   - IDs expected = one photo ID per adult (the rule on checkin.html: "a photo ID for every adult guest"). Received = the main
 *     guest's ID (front, or passport page for a foreign guest) + each file uploaded under "IDs of the other adults". The back
 *     side, visa page, payment screenshot and booking voucher are listed but are not extra people.
 *   - The IDs still missing go to the caretaker: the staff app shows "3 of 10 received · collect 7 at check-in" on the stay and
 *     in Guest IDs, where he photographs each one at check-in (staff/ids.js, FoGuestIds.gs). Staff photos (front or one side) count too.
 *
 * Run testOwnerCheckinEmail() from the editor to send yourself a sample (made-up guest).
 * Install: add this file at the end. It joins the other files itself (see the end), nothing else to edit except the one
 * call in Code.gs doPost (docs/echeckin-apps-script.gs).
 */
const FO_ECM = { FOUNDER: 'https://www.apvillasandresorts.in/founder/', STAFF: 'https://www.apvillasandresorts.in/staff/', LOGO: 'https://www.apvillasandresorts.in/assets/brand/logo-full-1200.png',
  GREEN: '#1F4D3A', GREEN2: '#2C6A50', GOLD: '#B88A2C', GOLD_L: '#E8C77A', CREAM: '#F6F1E7', CREAM2: '#FBF6EA', INK: '#1E1B16', MUTED: '#6B6458', LINE: '#E6DCC6',
  OK: '#177A40', OK_BG: '#E8F3EC', WARN: '#8A5A00', WARN_BG: '#FFF4DA', BAD: '#A33A2A', BAD_BG: '#FBEAE6' };
var FO_ECM_ON = false;
const FO_ECM_MAIN = ['ID-front', 'id_front'], FO_ECM_PASS = ['Passport', 'passport_page'], FO_ECM_OTHER = ['Other-adult-ID', 'other_ids'];

// ---------------------------------------------------------------- the count ----------------
/** labels: the e-check-in file labels as checkin.js sends them (ID-front, ID-back, Other-adult-ID, Passport, Visa, Payment-screenshot, Booking-voucher). */
function foEcmCount_(labels, adults, foreign) {
  const n = l => labels.filter(x => l.indexOf(x) >= 0).length;
  const main = n(FO_ECM_MAIN) > 0, pass = n(FO_ECM_PASS) > 0, others = n(FO_ECM_OTHER);
  const expected = Math.max(1, Math.round(Number(adults) || 0));
  const received = (main || pass ? 1 : 0) + others;
  return { expected, received, missing: Math.max(0, expected - received), main, back: n(['ID-back', 'id_back']) > 0, pass, visa: n(['Visa', 'visa_page']) > 0, others,
    others_expected: Math.max(0, expected - 1), foreign: !!foreign, payment: n(['Payment-screenshot', 'payment_proof']) > 0, voucher: n(['Booking-voucher', 'booking_voucher']) > 0, files: labels.length };
}
/** Same count from the files the guest IDs module lists (guest files + caretaker photos; a back side is not another person). */
function foEcmCountFiles_(files, adults) {
  const expected = Math.max(1, Math.round(Number(adults) || 0));
  const got = (files || []).filter(x => x.source === 'staff' ? x.side !== 'back' : ['id_front', 'passport_page', 'other_ids'].indexOf(x.label) >= 0).length;
  return { need: expected, got, left: Math.max(0, expected - got) };
}

// ---------------------------------------------------------------- the email ----------------
/** Called by Code.gs doPost after the row is saved. files = body.files as the website sent them; saved = how many Drive saved. */
function foEcmOwnerMail_(f, ref, files, folderUrl, saved) {
  const labels = (files || []).slice(0, 20).map(x => String(x && x.label || ''));
  const foreign = /foreign/i.test(String(f.nationality || ''));
  const c = foEcmCount_(labels, f.adults, foreign);
  const m = foEcmBuild_(f, ref, c, folderUrl, saved);
  const to = (typeof NOTIFY_EMAIL !== 'undefined' && NOTIFY_EMAIL) || (typeof Session !== 'undefined' ? Session.getEffectiveUser().getEmail() : '');
  MailApp.sendEmail({ to, subject: m.subject, htmlBody: m.html, body: m.text, name: 'AP Villas · Check-in desk' });
  return c;
}

function foEcmBuild_(f, ref, c, folderUrl, saved) {
  const K = FO_ECM;
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const has = v => v != null && String(v).trim() !== '';
  const num = v => Number(String(v == null ? '' : v).replace(/[₹,\s]/g, '')) || 0;
  const inr = v => '₹' + String(Math.round(num(v))).replace(/(\d)(?=(\d\d)+\d$)/g, '$1,');   // Indian grouping (12,34,567); Apps Script's toLocaleString has no en-IN
  const day = d => { if (!d) return ''; const t = new Date(String(d).slice(0, 10) + 'T00:00:00'); return isNaN(t) ? String(d) : Utilities.formatDate(t, 'Asia/Kolkata', 'EEE, d MMM yyyy'); };
  const shortDay = d => { if (!d) return ''; const t = new Date(String(d).slice(0, 10) + 'T00:00:00'); return isNaN(t) ? String(d) : Utilities.formatDate(t, 'Asia/Kolkata', 'd MMM'); };
  const fo = act => K.FOUNDER + '#/checkin/' + encodeURIComponent(ref) + '/' + act;
  const digits = String(f.phone || '').replace(/\D/g, ''), wa = digits.length === 10 ? '91' + digits : digits;
  const first = String(f.guest_name || '').trim().split(/\s+/)[0] || '';
  const adults = Math.round(num(f.adults)), kids = Math.round(num(f.children));
  const nights = has(f.nights) ? num(f.nights) : '';

  // pieces
  const btn = (href, label, kind) => {
    const st = kind === 'primary' ? `background:${K.GREEN};color:#fff;border:1px solid ${K.GREEN}` : kind === 'gold' ? `background:${K.GOLD};color:#fff;border:1px solid ${K.GOLD}` : `background:#fff;color:${K.GREEN};border:1px solid ${K.GREEN}`;
    return `<a href="${esc(href)}" style="display:inline-block;${st};border-radius:999px;padding:10px 16px;margin:0 6px 8px 0;font:600 14px Arial,Helvetica,sans-serif;text-decoration:none;white-space:nowrap">${label}</a>`;
  };
  const edit = (href, label) => `<a href="${esc(href)}" style="float:right;font:600 12px Arial,Helvetica,sans-serif;color:${K.GOLD};text-decoration:none;border:1px solid ${K.GOLD_L};border-radius:999px;padding:4px 10px;margin-top:2px">${label || 'Edit'} ›</a>`;
  const h = (title, link) => `<tr><td style="padding:22px 24px 6px"><div style="border-bottom:1px solid ${K.LINE};padding-bottom:6px">${link || ''}<span style="font:600 18px Georgia,serif;color:${K.GREEN}">${title}</span></div></td></tr>`;
  const missing = (txt, href) => `<span style="color:${K.WARN};background:${K.WARN_BG};border-radius:6px;padding:1px 6px;font-size:13px">${txt || 'Not given'}</span>` + (href ? ` <a href="${esc(href)}" style="color:${K.GOLD};font-size:13px;font-weight:bold;text-decoration:none">Add ›</a>` : '');
  const row = (k, v) => `<tr><td style="padding:7px 12px 7px 0;color:${K.MUTED};font-size:13px;white-space:nowrap;vertical-align:top;width:118px">${k}</td><td style="padding:7px 0;font-size:15px;color:${K.INK};vertical-align:top">${v}</td></tr>`;
  const table = rows => `<tr><td style="padding:4px 24px 0"><table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%">${rows}</table></td></tr>`;
  const tick = (ok, yes, no) => ok ? `<span style="color:${K.OK};font-weight:bold">✓</span> ${yes}` : `<span style="color:${K.BAD};font-weight:bold">✗</span> ${no}`;
  const tile = (label, value, sub, tone) => {
    const bg = tone === 'ok' ? K.OK_BG : tone === 'warn' ? K.WARN_BG : tone === 'bad' ? K.BAD_BG : K.CREAM2, fg = tone === 'ok' ? K.OK : tone === 'warn' ? K.WARN : tone === 'bad' ? K.BAD : K.GREEN;
    return `<td valign="top" style="width:33%;padding:4px"><div style="background:${bg};border-radius:12px;padding:12px 12px 10px;min-height:66px"><div style="font:bold 11px Arial,Helvetica,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:${K.MUTED}">${label}</div><div style="font:bold 20px Georgia,serif;color:${fg};margin-top:4px">${value}</div><div style="font-size:12px;color:${K.MUTED};margin-top:2px">${sub}</div></div></td>`;
  };

  // payment
  const total = num(f.total_amount), paid = num(f.amount_paid), bal = num(f.balance_due);
  const pstat = String(f.payment_status || '');
  const sumOff = has(f.total_amount) && has(f.balance_due) && Math.abs(total - paid - bal) > 1;
  const payTone = sumOff ? 'bad' : /fully/i.test(pstat) || (has(f.balance_due) && bal === 0 && paid > 0) ? 'ok' : paid > 0 ? 'warn' : 'bad';
  const payValue = has(f.balance_due) ? (bal > 0 ? inr(bal) + ' due' : 'Paid') : paid > 0 ? inr(paid) + ' paid' : 'Not set';
  const paySub = [paid > 0 ? inr(paid) + ' paid' : '', total ? 'of ' + inr(total) : ''].filter(Boolean).join(' ') || esc(pstat) || 'no amount given';

  // ids
  const idTone = c.missing === 0 ? 'ok' : c.received === 0 ? 'bad' : 'warn';
  const pct = Math.min(100, Math.round(100 * c.received / c.expected));
  const idType = esc(f.id_type || '') + (has(f.id_last4) ? ' ending ' + esc(f.id_last4) : '');

  // header
  const stayLine = `${esc(f.villa || '')} · ${esc(shortDay(f.checkin_date))} → ${esc(shortDay(f.checkout_date))}${nights !== '' ? ' · ' + nights + ' night' + (nights === 1 ? '' : 's') : ''}`;
  const submitted = Utilities.formatDate(new Date(), 'Asia/Kolkata', "d MMM yyyy, h:mm a 'IST'");

  // the guest's WhatsApp, with a ready message asking for the missing IDs (he sends it himself from his phone)
  const askIds = `Namaste ${first} ji 🙏 Thank you for your e-check-in (ref ${ref}). We have ${c.received} of ${c.expected} photo IDs. Please send the IDs of the other ${c.missing} adult${c.missing === 1 ? '' : 's'} here, or keep them ready at check-in and our caretaker will photograph them. – Apoorv, AP Villas & Resorts`;
  const waLink = wa ? 'https://wa.me/' + wa : '', waAsk = wa ? waLink + '?text=' + encodeURIComponent(askIds) : '';

  const members = String(f.members || '').split(/;\s*/).map(s => s.trim()).filter(Boolean);
  const reqs = String(f.requests || '').trim();
  const alerts = [];
  if (c.missing) alerts.push(`<b>${c.missing} photo ID${c.missing === 1 ? '' : 's'} still to collect.</b> The caretaker sees this on the stay in the staff app and photographs them at check-in.`);
  if (sumOff) alerts.push(`<b>Payment does not add up:</b> total ${inr(total)} − paid ${inr(paid)} ≠ balance ${inr(bal)}. <a href="${esc(fo('fix'))}" style="color:${K.BAD};font-weight:bold">Fix payment ›</a>`);
  if (!has(f.email)) alerts.push('No guest email, so the guest did not get the welcome email.');
  if (/could not attach/i.test(reqs)) alerts.push('Some files failed on the guest\'s phone (see special requests). The guest was asked to send them on WhatsApp.');

  const html = `<!doctype html><html><body style="margin:0;padding:0;background:${K.CREAM}">
<div style="display:none;max-height:0;overflow:hidden">${esc(f.guest_name)} · ${stayLine} · IDs ${c.received}/${c.expected} · ${esc(payValue)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${K.CREAM};padding:18px 8px;font-family:Arial,Helvetica,sans-serif"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:#fff;border:1px solid ${K.LINE};border-radius:18px;overflow:hidden;border-collapse:separate">
  <tr><td style="background:${K.GREEN};padding:20px 24px 18px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td valign="middle"><div style="font:bold 11px Arial,Helvetica,sans-serif;letter-spacing:.16em;color:${K.GOLD_L}">NEW E-CHECK-IN</div>
        <div style="font:600 26px Georgia,serif;color:#fff;margin-top:6px;line-height:1.2">${esc(f.guest_name || 'Guest')}</div>
        <div style="font-size:14px;color:#E9E2D0;margin-top:6px">${stayLine}</div></td>
      <td valign="top" align="right" style="width:110px"><img src="${K.LOGO}" width="96" alt="AP Villas" style="width:96px;background:#fff;border-radius:10px;padding:5px 7px;display:block"></td>
    </tr></table>
    <div style="margin-top:12px"><span style="display:inline-block;background:rgba(232,199,122,.18);border:1px solid ${K.GOLD_L};color:${K.GOLD_L};border-radius:999px;padding:3px 10px;font:bold 12px Arial,Helvetica,sans-serif;letter-spacing:.04em">${esc(ref)}</span></div>
  </td></tr>
  <tr><td style="height:4px;background:${K.GOLD};font-size:0;line-height:0">&nbsp;</td></tr>

  <tr><td style="padding:16px 20px 4px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
    ${tile('Photo IDs', c.received + ' of ' + c.expected, c.missing ? c.missing + ' to collect at check-in' : 'all adults covered', idTone)}
    ${tile('Payment', esc(payValue), esc(paySub), payTone)}
    ${tile('Guests', adults + (kids ? ' + ' + kids : ''), adults + ' adult' + (adults === 1 ? '' : 's') + (kids ? ', ' + kids + ' child' + (kids === 1 ? '' : 'ren') : ''), '')}
  </tr></table></td></tr>

  <tr><td style="padding:12px 24px 4px">
    ${btn(fo('open'), 'Open in Founder OS', 'primary')}${btn(fo('edit'), 'Edit details')}${btn(fo('fix'), 'Fix payment')}${btn(fo('ids'), c.missing ? 'Add missing IDs' : 'Check IDs', 'gold')}
  </td></tr>
  ${alerts.length ? `<tr><td style="padding:6px 24px 0"><div style="background:${K.WARN_BG};border-left:4px solid ${K.GOLD};border-radius:10px;padding:10px 14px;font-size:14px;color:${K.INK};line-height:1.5">${alerts.join('<br>')}</div></td></tr>` : ''}

  ${h('Guest', edit(fo('edit')))}
  ${table(
    row('Name', esc(f.guest_name)) +
    row('Mobile', digits ? `<a href="tel:+${esc(wa)}" style="color:${K.INK};font-weight:bold;text-decoration:none">${esc(f.phone)}</a> &nbsp;<a href="tel:+${esc(wa)}" style="color:${K.GOLD};font-size:13px;font-weight:bold;text-decoration:none">Call</a> · <a href="${esc(waLink)}" style="color:${K.OK};font-size:13px;font-weight:bold;text-decoration:none">WhatsApp</a>` : missing('', fo('edit'))) +
    row('Email', has(f.email) ? `<a href="mailto:${esc(f.email)}" style="color:${K.INK}">${esc(f.email)}</a>` : missing('', fo('edit'))) +
    row('From', [f.city, f.state, f.pincode].filter(has).map(esc).join(', ') || missing()) +
    (c.foreign ? row('Nationality', esc(f.nationality) + (has(f.country) ? ' · passport ' + esc(f.country) : '')) : '') +
    (has(f.age) || has(f.gender) ? row('Age · gender', [f.age, f.gender].filter(has).map(esc).join(' · ')) : '')
  )}

  ${h('Stay', edit(fo('edit')))}
  ${table(
    row('Villa', `<b>${esc(f.villa)}</b>`) +
    row('Check-in', esc(day(f.checkin_date)) + (has(f.arrival_time) ? ` · arriving ${esc(f.arrival_time)}` : '')) +
    row('Check-out', esc(day(f.checkout_date))) +
    row('Guests', `${adults} adult${adults === 1 ? '' : 's'}${kids ? `, ${kids} child${kids === 1 ? '' : 'ren'}` : ''}`) +
    row('Booked through', esc(f.booking_source || '') + (has(f.booking_id) ? ` · <b>${esc(f.booking_id)}</b>` : '')) +
    (has(f.arrival_mode) ? row('Coming by', esc(f.arrival_mode) + (has(f.vehicle_number) ? ' · ' + esc(f.vehicle_number) : '')) : '') +
    (has(f.purpose) ? row('Purpose', esc(f.purpose)) : '') +
    (has(f.heard_from) ? row('Found us via', esc(f.heard_from)) : '')
  )}

  ${h('Payment', edit(fo('fix'), 'Fix'))}
  ${table(
    row('Status', `<b>${esc(pstat || '—')}</b>`) +
    row('Total', has(f.total_amount) ? inr(total) : missing('', fo('edit'))) +
    row('Paid', paid > 0 ? `<b style="color:${K.OK}">${inr(paid)}</b>` + (has(f.payment_mode) ? ' · ' + esc(f.payment_mode) : '') + (has(f.payment_date) ? ' · ' + esc(day(f.payment_date)) : '') : '₹0') +
    row('Balance', has(f.balance_due) ? `<b style="color:${bal > 0 ? K.BAD : K.OK}">${inr(bal)}</b>` : missing()) +
    (has(f.payment_ref) ? row('Payment ref', esc(f.payment_ref)) : '') +
    (has(f.payment_timing) ? row('When', esc(f.payment_timing)) : '')
  )}
  <tr><td style="padding:8px 24px 0">${btn(fo('pay'), '+ Record a payment')}</td></tr>

  ${h('ID documents', edit(fo('ids'), c.missing ? 'Add' : 'Check'))}
  <tr><td style="padding:6px 24px 0">
    <div style="font-size:14px;color:${K.INK}"><b>${c.received} of ${c.expected}</b> adult photo IDs received${c.missing ? ` · <b style="color:${K.WARN}">${c.missing} to collect</b>` : ` · <b style="color:${K.OK}">complete</b>`}</div>
    <div style="background:${K.LINE};border-radius:999px;height:10px;margin:8px 0 10px;overflow:hidden"><div style="background:${c.missing ? K.GOLD : K.OK};width:${pct}%;height:10px;border-radius:999px"></div></div>
    <div style="font-size:12px;color:${K.MUTED}">Expected: one photo ID for every adult (${c.expected} adult${c.expected === 1 ? '' : 's'}). Children need none.</div>
  </td></tr>
  ${table(
    row('Main guest', c.foreign ? tick(c.pass, 'Passport page', 'Passport page missing') + '<br>' + tick(c.visa, 'Visa page', 'Visa page missing')
      : tick(c.main, (idType || 'ID') + (c.back ? ' · front + back' : ' · front'), 'ID missing')) +
    row('Other adults', c.others_expected ? `${tick(c.others >= c.others_expected, '', '')} <b>${c.others}</b> of ${c.others_expected} received` : '<span style="color:' + K.MUTED + '">none (1 adult)</span>') +
    row('Also sent', [tick(c.payment, 'Payment screenshot', 'No payment screenshot'), tick(c.voucher, 'Booking voucher', 'No booking voucher')].join('<br>')) +
    row('Files saved', `${saved} file${saved === 1 ? '' : 's'}` + (folderUrl ? ` · <a href="${esc(folderUrl)}" style="color:${K.GOLD};font-weight:bold;text-decoration:none">Open ID folder ›</a> <span style="font-size:12px;color:${K.MUTED}">(private Drive)</span>` : ''))
  )}
  ${c.missing ? `<tr><td style="padding:10px 24px 0"><div style="background:${K.CREAM2};border:1px dashed ${K.GOLD_L};border-radius:12px;padding:12px 14px;font-size:14px;color:${K.INK};line-height:1.5">
    <b style="color:${K.GREEN}">Remaining ${c.missing} ID${c.missing === 1 ? '' : 's'}: collected at check-in</b><br>
    The caretaker sees <i>“${c.received} of ${c.expected} received · collect ${c.missing} at check-in”</i> on this stay in the staff app, from the day before arrival. He photographs each ID in Guest IDs and it lands in the same private Drive folder and in Founder OS.
    <div style="margin-top:10px">${waAsk ? btn(waAsk, 'Ask guest on WhatsApp', 'gold') : ''}${btn(K.STAFF, 'Open staff app')}</div>
    <div style="font-size:12px;color:${K.MUTED}">The WhatsApp button opens a ready message from you to the guest; nothing is sent until you send it.</div></div></td></tr>` : ''}

  ${members.length ? h('Other guests (' + members.length + ')', edit(fo('edit'))) + table(members.slice(0, 40).map((mm, i) => row(String(i + 2), esc(mm))).join('')) : ''}
  ${reqs ? h('Special requests') + `<tr><td style="padding:6px 24px 0"><div style="border-left:3px solid ${K.GOLD};background:${K.CREAM2};padding:10px 14px;border-radius:0 10px 10px 0;font:italic 15px Georgia,serif;color:${K.INK}">${esc(reqs)}</div></td></tr>` : ''}

  <tr><td style="padding:24px 24px 22px"><div style="border-top:1px solid ${K.LINE};padding-top:12px;font-size:12px;color:${K.MUTED};line-height:1.6">
    Reference <b style="color:${K.INK}">${esc(ref)}</b> · received ${esc(submitted)}<br>
    Buttons open Founder OS at this booking (sign in if asked). A brand-new check-in is brought into the bookings when you open it.
  </div></td></tr>
  <tr><td style="background:${K.GREEN};padding:12px 24px;text-align:center;font:italic 13px Georgia,serif;color:${K.GOLD_L}">AP Villas &amp; Resorts · Where devotion feels at home</td></tr>
</table></td></tr></table></body></html>`;

  const text = [
    `New e-check-in: ${f.guest_name} (${f.phone})`,
    `${f.villa}: ${f.checkin_date} → ${f.checkout_date}, ${adults} adults, ${kids} children`,
    `Booked through: ${f.booking_source || ''} ${f.booking_id || ''}`,
    `Payment: ${pstat} ${paid ? '₹' + paid + ' paid' : ''} ${has(f.balance_due) ? '· balance ₹' + bal : ''}`,
    `Photo IDs: ${c.received} of ${c.expected} received${c.missing ? ', ' + c.missing + ' to collect at check-in (caretaker, staff app)' : ''}. Files: ${folderUrl || '—'}`,
    `Open in Founder OS: ${fo('open')}`, `Edit: ${fo('edit')}`, `Fix payment: ${fo('fix')}`, `IDs: ${fo('ids')}`,
    `Reference: ${ref}`,
  ].join('\n');
  return { subject: `New e-check-in: ${f.guest_name} · ${f.villa} · ${shortDay(f.checkin_date)}${c.missing ? ' · IDs ' + c.received + '/' + c.expected : ''}`, html, text };
}

/** Run from the editor: sends you a sample with a made-up guest (no real data, no Drive folder). */
function testOwnerCheckinEmail() {
  const f = { guest_name: 'Sample Guest (not real)', phone: '9000000000', email: '', villa: 'AP Suite', checkin_date: '2027-01-15', checkout_date: '2027-01-18', nights: '3', arrival_time: '11:00',
    adults: '10', children: '3', booking_source: 'Direct (WhatsApp / phone / website)', booking_id: '', payment_status: 'Partly paid (advance)', total_amount: '23000', amount_paid: '11000', balance_due: '12000',
    payment_mode: 'UPI', id_type: 'Driving licence', id_last4: '0000', city: 'Pune', state: 'Maharashtra', nationality: 'Indian', arrival_mode: 'Own car',
    members: 'Sample Person A (34, Female, wife); Sample Person B (60, Male, father); Sample Child C (8, Male, son)', requests: 'Sample request: ground floor room for the elders.' };
  const files = [{ label: 'ID-front' }, { label: 'ID-back' }, { label: 'Other-adult-ID' }, { label: 'Other-adult-ID' }];
  const c = foEcmCount_(files.map(x => x.label), f.adults, false), m = foEcmBuild_(f, 'ECI-SAMPLE-TEST', c, '', files.length);
  MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), subject: '[SAMPLE] ' + m.subject, htmlBody: m.html, body: m.text, name: 'AP Villas · Check-in desk' });
}

// ---------------------------------------------------------------- staff app: IDs expected vs received ----------------
function foEcmStaffCount_(bk) {
  const staffN = foRows_('GuestIds').filter(r => r.booking_id === bk.booking_id && r.source === 'staff' && r.status !== 'removed').length;
  const cache = CacheService.getScriptCache(), key = 'ecmN_' + bk.booking_id + '_' + staffN + '_' + foNum_(bk.adults);
  const hit = cache.get(key); if (hit) return JSON.parse(hit);
  const out = foEcmCountFiles_(foGidFiles_(bk, foGidRefsFor_(bk)), bk.adults);
  cache.put(key, JSON.stringify(out), 900);
  return out;
}

// ---------------------------------------------------------------- install ----------------
// Joins the other files when the project loads (needs FoGuestIds.gs): the count on each stay of the caretaker's home screen and in Guest IDs.
(function foEcmInstall_() {
  if (typeof foStaffHome_ !== 'function' || typeof foGidFiles_ !== 'function' || FO_ECM_ON) return;
  FO_ECM_ON = true;
  const home0 = foStaffHome_, staff0 = foStaffApi_;
  foStaffHome_ = function (b, st) {
    const h = home0(b, st);
    try {
      if (h && Array.isArray(h.bookings)) {
        const bks = {}; foRows_('Bookings').forEach(x => { bks[x.booking_id] = x; });
        h.bookings.forEach(x => { if (x.ids && bks[x.id]) { try { Object.assign(x.ids, foEcmStaffCount_(bks[x.id])); } catch (e) {} } });
      }
    } catch (e) { foAudit_('system', 'error', 'ecm home: ' + String(e && e.message || e).slice(0, 200), 'error'); }
    return h;
  };
  foStaffApi_ = function (b) {
    const out = staff0(b);
    try { if (b && b.action === 'f.st.ids.list' && out && out.ok && out.booking_id) Object.assign(out, { count: foEcmCountFiles_(out.files, out.adults) }); } catch (e) {}
    return out;
  };
})();
