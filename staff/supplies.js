/**
 * AP Villas staff app · supplies and bill claims (back end: docs/founder-os/FoSupplies.gs, actions f.st.sup.*).
 *   - "सामान माँगें": the caretaker types any item the villa needs (or taps a common one), how many, which villa and how soon.
 *     The owner approves and orders it in Founder OS; each step shows here, and he taps "मिल गया" when it reaches the villa.
 *   - "बिल जमा करें": a bill he paid from his own pocket for the property: photo of the bill (camera or gallery, made smaller on
 *     the phone), amount, what for, shop, date. The owner checks it and pays him back by hand; here he sees what is owed to him.
 * The block sits on the Today screen. Wired from app.js with StaffSupplies.init({...helpers}).
 */
(function () {
  'use strict';
  var H = null;   // helpers from app.js: t, esc, api, sheet, close, toast, errText, inr, dm, hm, lang, data, render
  var W = {
    hi: {
      title: 'सामान और बिल', ask: 'सामान माँगें', claim: 'बिल जमा करें', owed: 'आपको मिलने हैं', pending: 'जाँच बाकी', paid: 'मिल चुके',
      open_h: 'चल रही माँगें', none: 'अभी कोई माँग नहीं।', all: 'सब देखें', reqs_h: 'सामान की माँगें', claims_h: 'आपके बिल', no_claims: 'अभी कोई बिल नहीं।',
      ask_title: 'सामान माँगें', ask_help: 'जो चाहिए, लिखें या नीचे से चुनें। मालिक मंज़ूर करके मँगवाएंगे।', item: 'क्या चाहिए?', item_ph: 'जैसे: फिनाइल, पोछा, झाड़ू', qty: 'कितना', unit: 'किसमें',
      villa: 'किस विला के लिए', all_villas: 'सभी विला', urg: 'कब तक चाहिए', note: 'कुछ और बताना है? (ज़रूरी नहीं)', send: 'मालिक को भेजें', sent: 'माँग मालिक को भेज दी',
      claim_title: 'बिल जमा करें', claim_help: 'प्रॉपर्टी के लिए अपनी जेब से जो पैसे दिए, उसका बिल यहाँ जमा करें। मालिक जाँच कर पैसे लौटाएंगे।', photo: 'बिल की फोटो', cam: 'फोटो लें', gal: 'गैलरी से',
      photo_help: 'पूरा बिल साफ़ दिखे: दुकान का नाम, तारीख और रकम।', change: 'फोटो बदलें', amount: 'कितने रुपये दिए', for_what: 'किस चीज़ का बिल', shop: 'दुकान का नाम (ज़रूरी नहीं)', paid_on: 'किस दिन पैसे दिए',
      claim_go: 'बिल जमा करें', claimed: 'बिल जमा हो गया', for_req: 'इस माँग के लिए: {item}', old_pic: 'यह फोटो पुरानी है। सही बिल है न?',
      cancel_req: 'वापस लें', cancel_q: 'यह माँग वापस लें?', received: 'मिल गया', received_q: 'क्या यह सामान विला में आ गया?', buy_now: 'खरीदें और बिल जमा करें', view_bill: 'बिल देखें', close: 'बंद करें',
      expected: 'आने की उम्मीद: {d}', via: 'कहाँ से: {x}', owner_note: 'मालिक: {x}', approved_amt: 'मंज़ूर: ₹{a}', yes: 'हाँ', no: 'नहीं',
      u: { pcs: 'पीस', bottle: 'बोतल', litre: 'लीटर', kg: 'किलो', packet: 'पैकेट', box: 'डिब्बा', roll: 'रोल', set: 'सेट' },
      g: { normal: 'जब हो सके', soon: '2-3 दिन में', today: 'आज ही (बहुत ज़रूरी)' },
      s: { requested: 'मालिक के पास', approved: 'मंज़ूर · मालिक मँगवाएंगे', approved_buy: 'मंज़ूर · आप खरीदें, बिल जमा करें', ordered: 'ऑर्डर हो गया', delivered: 'मिल गया ✓', rejected: 'मना', cancelled: 'वापस लिया',
        submitted: 'जाँच बाकी', c_approved: 'मंज़ूर · पैसे मिलने बाकी', reimbursed: 'पैसे मिल गए ✓', c_rejected: 'मना' },
      e_item: 'लिखें कि क्या चाहिए।', e_qty: 'लिखें कितना चाहिए।', e_villa: 'विला चुनें।', e_amount: 'बिल की रकम लिखें।', e_image: 'बिल की फोटो जोड़ें।', e_date: 'सही तारीख चुनें (पिछले 60 दिन में)।',
      e_drive: 'फोटो सेव नहीं हुई। दोबारा कोशिश करें।', e_busy: 'आज बहुत ज़्यादा। मालिक से बात करें।', e_state: 'मालिक इस पर पहले ही कुछ कर चुके हैं।', e_for: 'लिखें कि बिल किस चीज़ का है।',
    },
    en: {
      title: 'Supplies & bills', ask: 'Ask for supplies', claim: 'Claim a bill', owed: 'Owed to you', pending: 'To be checked', paid: 'Paid back',
      open_h: 'Open requests', none: 'No requests right now.', all: 'See all', reqs_h: 'Supply requests', claims_h: 'Your bills', no_claims: 'No bills yet.',
      ask_title: 'Ask for supplies', ask_help: 'Type what is needed or pick below. The owner approves and orders it.', item: 'What is needed?', item_ph: 'e.g. phenyl, mop, broom', qty: 'How many', unit: 'Unit',
      villa: 'For which villa', all_villas: 'All villas', urg: 'How soon', note: 'Anything else? (optional)', send: 'Send to owner', sent: 'Request sent to the owner',
      claim_title: 'Claim a bill', claim_help: 'A bill you paid from your own pocket for the property. The owner checks it and pays you back.', photo: 'Photo of the bill', cam: 'Take photo', gal: 'From gallery',
      photo_help: 'The whole bill, readable: shop name, date and amount.', change: 'Change photo', amount: 'Amount you paid (₹)', for_what: 'What was it for', shop: 'Shop name (optional)', paid_on: 'Date you paid',
      claim_go: 'Submit bill', claimed: 'Bill submitted', for_req: 'For the request: {item}', old_pic: 'This photo is old. Is it the right bill?',
      cancel_req: 'Take back', cancel_q: 'Take back this request?', received: 'Received', received_q: 'Has this reached the villa?', buy_now: 'Buy it and claim the bill', view_bill: 'View bill', close: 'Close',
      expected: 'Expected: {d}', via: 'From: {x}', owner_note: 'Owner: {x}', approved_amt: 'Approved: ₹{a}', yes: 'Yes', no: 'No',
      u: { pcs: 'pcs', bottle: 'bottle', litre: 'litre', kg: 'kg', packet: 'packet', box: 'box', roll: 'roll', set: 'set' },
      g: { normal: 'When possible', soon: 'In 2–3 days', today: 'Today (urgent)' },
      s: { requested: 'With the owner', approved: 'Approved · owner will order', approved_buy: 'Approved · you buy it, claim the bill', ordered: 'Ordered', delivered: 'Received ✓', rejected: 'Declined', cancelled: 'Taken back',
        submitted: 'To be checked', c_approved: 'Approved · payment due', reimbursed: 'Paid back ✓', c_rejected: 'Declined' },
      e_item: 'Write what is needed.', e_qty: 'Write how many.', e_villa: 'Choose the villa.', e_amount: 'Write the amount on the bill.', e_image: 'Add a photo of the bill.', e_date: 'Choose the right date (last 60 days).',
      e_drive: 'The photo could not be saved. Try again.', e_busy: 'Too many today. Ask the owner.', e_state: 'The owner has already acted on this.', e_for: 'Write what the bill was for.',
    },
  };
  // common items: Hindi / English, so the owner reads it either way
  var QUICK = ['फिनाइल / Phenyl', 'हार्पिक / Harpic', 'कोलिन / Colin', 'झाड़ू / Broom', 'पोछा / Mop', 'डिटर्जेंट / Detergent', 'साबुन / Soap', 'टॉयलेट पेपर / Toilet paper', 'कूड़े की थैली / Garbage bags', 'बल्ब / Bulb', 'मच्छर भगाने वाला / Mosquito repellent', 'रूम फ्रेशनर / Room freshener'];
  function L() { return W[H.lang() === 'en' ? 'en' : 'hi']; }
  function w(k, o) { var d = L(), s = d[k] != null ? d[k] : W.en[k] || k; return String(s).replace(/\{(\w+)\}/g, function (m, x) { return o && o[x] != null ? o[x] : m; }); }
  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  var BOX = 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10';
  var RCPT = 'M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4';
  var CAM = 'M3 8a2 2 0 0 1 2-2h2l1.5-2h7L17 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z';
  var GAL = 'M4 4h16v16H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01';
  function ic(d) { return '<svg class="st-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  function sup() { var d = H.data(); return (d && d.supplies) || null; }
  function errOf(j) { var k = 'e_' + (j && j.code || ''); return W.en[k] ? w(k) : H.errText(j); }
  function cid() { return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function today() { var d = H.data(); return d && d.today ? d.today : new Date(Date.now() + 330 * 6e4).toISOString().slice(0, 10); }
  function unitTxt(u) { return L().u[u] || u || ''; }
  function what(r) { return r.item + (r.qty ? ' × ' + r.qty + (r.unit && r.unit !== 'pcs' ? ' ' + unitTxt(r.unit) : '') : ''); }
  function stTxt(r) { var s = L().s; return r.kind === 'claim' && (r.status === 'approved' || r.status === 'rejected') ? s['c_' + r.status] : (s[r.status] || r.status); }
  function stCls(r) { return { delivered: 'ok', reimbursed: 'ok', rejected: 'bad', cancelled: 'muted', approved_buy: 'warn', submitted: 'warn', requested: 'muted' }[r.status] || (r.kind === 'claim' && r.status === 'approved' ? 'warn' : 'ok'); }
  var OPEN = ['requested', 'approved', 'approved_buy', 'ordered'];

  /** The block on the Today screen. */
  function summary() {
    var s = sup(); if (!s) return '';
    var open = s.requests.filter(function (r) { return OPEN.indexOf(r.status) >= 0; });
    var money = s.owed || s.pending ? '<div class="sup-money">' + (s.owed ? '<div><span>' + H.esc(w('owed')) + '</span><b>₹' + H.inr(s.owed) + '</b></div>' : '') + (s.pending ? '<div><span>' + H.esc(w('pending')) + '</span><b>₹' + H.inr(s.pending) + '</b></div>' : '') + '</div>' : '';
    return '<section class="st-sec sup"><h2>' + H.esc(w('title')) + (open.length ? ' <small>' + open.length + '</small>' : '') + '</h2>' +
      '<div class="st-grid2"><button class="st-btn sup-big" data-sup="ask">' + ic(BOX) + '<span>' + H.esc(w('ask')) + '</span></button><button class="st-btn sup-big" data-sup="claim">' + ic(RCPT) + '<span>' + H.esc(w('claim')) + '</span></button></div>' + money +
      (open.length ? open.slice(0, 4).map(row).join('') : '') +
      (s.requests.length || s.claims.length ? '<button class="st-btn st-btn--sm sup-all" data-sup="all">' + H.esc(w('all')) + '</button>' : '') + '</section>';
  }
  /** One request or claim line, with the action he can take on it. */
  function row(r) {
    var meta = [];
    if (r.kind === 'claim') { meta.push(H.dm(r.paid_on)); if (r.shop) meta.push(r.shop); if (r.status === 'approved' || r.status === 'reimbursed') { if (Number(r.approved_amount) !== Number(r.amount)) meta.push(w('approved_amt', { a: H.inr(r.approved_amount) })); } }
    else { if (r.place && r.property_id !== 'all') meta.push(H.nm ? H.nm(r.place) : r.place); if (r.urgency === 'today' && OPEN.indexOf(r.status) >= 0) meta.push('⚠ ' + L().g.today); if (r.order_ref) meta.push(w('via', { x: r.order_ref })); if (r.expected && r.status === 'ordered') meta.push(w('expected', { d: H.dm(r.expected) })); }
    var acts = '';
    if (r.kind === 'request' && r.status === 'requested') acts = '<button class="st-link" data-sup-cancel="' + H.esc(r.req_id) + '">' + H.esc(w('cancel_req')) + '</button>';
    if (r.kind === 'request' && (r.status === 'approved' || r.status === 'ordered')) acts = '<button class="st-btn st-btn--sm st-btn--primary" data-sup-recv="' + H.esc(r.req_id) + '">' + H.esc(w('received')) + '</button>';
    if (r.kind === 'request' && r.status === 'approved_buy') acts = '<button class="st-btn st-btn--sm st-btn--primary" data-sup-buy="' + H.esc(r.req_id) + '">' + H.esc(w('buy_now')) + '</button>';
    if (r.kind === 'claim' && r.has_bill) acts = '<button class="st-btn st-btn--sm" data-sup-bill="' + H.esc(r.req_id) + '">' + H.esc(w('view_bill')) + '</button>';
    return '<div class="sup-row"><div class="sup-row__top"><b>' + H.esc(r.kind === 'claim' ? '₹' + H.inr(r.amount) + ' · ' + r.item : what(r)) + '</b><span class="st-pill st-pill--' + stCls(r) + '">' + H.esc(stTxt(r)) + '</span></div>' +
      (meta.length ? '<div class="st-muted st-small">' + H.esc(meta.join(' · ')) + '</div>' : '') +
      (r.founder_note ? '<div class="sup-note">' + H.esc(w('owner_note', { x: r.founder_note })) + '</div>' : '') + (acts ? '<div class="sup-row__act">' + acts + '</div>' : '') + '</div>';
  }
  function wireSummary(el) { wireRows(el, function () { H.render(); }); }
  function wireRows(el, after) {
    $$('[data-sup]', el).forEach(function (b) { b.onclick = function () { ({ ask: askForm, claim: function () { claimForm(); }, all: allSheet })[b.dataset.sup](); }; });
    $$('[data-sup-cancel]', el).forEach(function (b) { b.onclick = function () { confirmAsk(w('cancel_q'), function () { act('f.st.sup.cancel', b.dataset.supCancel, after); }); }; });
    $$('[data-sup-recv]', el).forEach(function (b) { b.onclick = function () { confirmAsk(w('received_q'), function () { act('f.st.sup.received', b.dataset.supRecv, after); }); }; });
    $$('[data-sup-buy]', el).forEach(function (b) { b.onclick = function () { var r = find(b.dataset.supBuy); if (r) claimForm(r); }; });
    $$('[data-sup-bill]', el).forEach(function (b) { b.onclick = function () { billView(b.dataset.supBill); }; });
  }
  function find(id) { var s = sup(); return s ? s.requests.concat(s.claims).filter(function (r) { return r.req_id === id; })[0] : null; }
  function store(j) { if (j && j.supplies && H.data()) H.data().supplies = j.supplies; }
  function act(action, id, after) {
    H.api(action, { req_id: id }).then(function (j) { if (!j.ok) return H.toast(errOf(j), true); store(j); after(); });
  }
  function confirmAsk(q, yes) {
    var p = H.sheet('<h2>' + H.esc(q) + '</h2><div class="st-row"><button class="st-btn" data-x>' + H.esc(w('no')) + '</button><button class="st-btn st-btn--primary st-btn--grow" id="sup-yes">' + H.esc(w('yes')) + '</button></div>');
    $('#sup-yes', p).onclick = function () { H.close(p); yes(); };
  }
  function villaField(id) {
    var s = sup(), v = (s && s.villas) || [];
    if (v.length <= 1) return '';
    return '<label class="st-field">' + H.esc(w('villa')) + '<select id="' + id + '"><option value="">' + H.esc(w('all_villas')) + '</option>' + v.map(function (x) { return '<option value="' + H.esc(x.id) + '">' + H.esc(H.nm ? H.nm(x.name) : x.name) + '</option>'; }).join('') + '</select></label>';
  }

  /** Ask for an item. */
  function askForm() {
    var s = sup(), urg = 'normal', client = cid();
    var p = H.sheet('<h2>' + ic(BOX) + ' ' + H.esc(w('ask_title')) + '</h2><p class="st-muted">' + H.esc(w('ask_help')) + '</p>' +
      '<label class="st-field">' + H.esc(w('item')) + '<input id="sup-item" maxlength="80" placeholder="' + H.esc(w('item_ph')) + '" autocomplete="off"></label>' +
      '<div class="sup-quick">' + QUICK.map(function (q) { return '<button type="button" class="sup-q" data-q="' + H.esc(q) + '">' + H.esc(H.lang() === 'en' ? q.split(' / ')[1] : q.split(' / ')[0]) + '</button>'; }).join('') + '</div>' +
      '<div class="st-grid2"><label class="st-field">' + H.esc(w('qty')) + '<input id="sup-qty" type="number" inputmode="decimal" min="1" value="1"></label>' +
      '<label class="st-field">' + H.esc(w('unit')) + '<select id="sup-unit">' + ((s && s.units) || ['pcs']).map(function (u) { return '<option value="' + u + '">' + H.esc(unitTxt(u)) + '</option>'; }).join('') + '</select></label></div>' +
      villaField('sup-villa') +
      '<div class="st-field">' + H.esc(w('urg')) + '<div class="sup-urg" role="group">' + ['normal', 'soon', 'today'].map(function (g) { return '<button type="button" data-urg="' + g + '" aria-pressed="' + (g === urg) + '">' + H.esc(L().g[g]) + '</button>'; }).join('') + '</div></div>' +
      '<label class="st-field">' + H.esc(w('note')) + '<input id="sup-note" maxlength="300" autocomplete="off"></label>' +
      '<div class="st-err" id="sup-e"></div><div class="st-row"><button class="st-btn" data-x>' + H.esc(H.t('cancel')) + '</button><button class="st-btn st-btn--primary st-btn--grow" id="sup-go">' + H.esc(w('send')) + '</button></div>', 'st-sheet--full');
    $$('[data-q]', p).forEach(function (b) { b.onclick = function () { $('#sup-item', p).value = b.dataset.q; var u = /फिनाइल|हार्पिक|कोलिन|डिटर्जेंट|फ्रेशनर|मच्छर/.test(b.dataset.q) ? 'bottle' : /थैली/.test(b.dataset.q) ? 'packet' : /टॉयलेट/.test(b.dataset.q) ? 'roll' : 'pcs'; $('#sup-unit', p).value = u; }; });
    $$('[data-urg]', p).forEach(function (b) { b.onclick = function () { urg = b.dataset.urg; $$('[data-urg]', p).forEach(function (y) { y.setAttribute('aria-pressed', y === b); }); }; });
    $('#sup-go', p).onclick = function () {
      var e = $('#sup-e', p), item = $('#sup-item', p).value.trim(), qty = Number($('#sup-qty', p).value);
      if (!item) return (e.textContent = w('e_item'));
      if (!(qty > 0)) return (e.textContent = w('e_qty'));
      var btn = this; btn.disabled = true; e.textContent = '';
      var v = $('#sup-villa', p);
      H.api('f.st.sup.request', { item: item, qty: qty, unit: $('#sup-unit', p).value, urgency: urg, property_id: v ? v.value : '', note: $('#sup-note', p).value, client_id: client }).then(function (j) {
        btn.disabled = false;
        if (!j.ok) return (e.textContent = errOf(j));
        store(j); H.close(p); H.toast(w('sent')); H.render();
      });
    };
  }

  /** Reads a picked photo and makes it smaller (max 1600 px, JPEG). */
  function readPic(file, source) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var sc = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.round(im.naturalWidth * sc); c.height = Math.round(im.naturalHeight * sc);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        res({ image: c.toDataURL('image/jpeg', 0.82), source: source, name: String(file.name || '').slice(0, 80), size: file.size || 0,
          age: file.lastModified ? Math.max(0, Math.round((Date.now() - file.lastModified) / 60000)) : '' });
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('image')); };
      im.src = url;
    });
  }
  /** Claim a bill he paid. req: the approved request he bought it for (optional). */
  function claimForm(req) {
    var pic = null, client = cid(), td = today();
    var p = H.sheet('<h2>' + ic(RCPT) + ' ' + H.esc(w('claim_title')) + '</h2><p class="st-muted">' + H.esc(w('claim_help')) + '</p>' +
      (req ? '<div class="sup-note">' + H.esc(w('for_req', { item: what(req) })) + '</div>' : '') +
      '<div class="st-field">' + H.esc(w('photo')) + '<div class="st-grid2" id="sup-pick"><label class="st-btn sp-shot__btn">' + ic(CAM) + '<span>' + H.esc(w('cam')) + '</span><input type="file" accept="image/*" capture="environment" data-src="camera" hidden></label>' +
        '<label class="st-btn sp-shot__btn">' + ic(GAL) + '<span>' + H.esc(w('gal')) + '</span><input type="file" accept="image/*" data-src="gallery" hidden></label></div>' +
        '<div class="sup-prev" id="sup-prev" hidden><img alt=""><div><div class="sup-warn" id="sup-old" hidden>' + H.esc(w('old_pic')) + '</div><button type="button" class="st-link" id="sup-chg">' + H.esc(w('change')) + '</button></div></div>' +
        '<p class="st-muted st-small" id="sup-ph">' + H.esc(w('photo_help')) + '</p></div>' +
      '<label class="st-field">' + H.esc(w('amount')) + '<input id="sup-amt" type="number" inputmode="decimal" min="1"></label>' +
      '<label class="st-field">' + H.esc(w('for_what')) + '<input id="sup-for" maxlength="80" autocomplete="off" value="' + H.esc(req ? what(req) : '') + '"></label>' +
      (req ? '' : '<div class="sup-quick">' + QUICK.slice(0, 8).map(function (q) { return '<button type="button" class="sup-q" data-q="' + H.esc(q) + '">' + H.esc(H.lang() === 'en' ? q.split(' / ')[1] : q.split(' / ')[0]) + '</button>'; }).join('') + '</div>') +
      '<label class="st-field">' + H.esc(w('shop')) + '<input id="sup-shop" maxlength="60" autocomplete="off"></label>' +
      '<label class="st-field">' + H.esc(w('paid_on')) + '<input id="sup-date" type="date" max="' + td + '" value="' + td + '"></label>' +
      (req ? '' : villaField('sup-villa')) +
      '<label class="st-field">' + H.esc(w('note')) + '<input id="sup-note" maxlength="300" autocomplete="off"></label>' +
      '<div class="st-err" id="sup-e"></div><div class="st-row"><button class="st-btn" data-x>' + H.esc(H.t('cancel')) + '</button><button class="st-btn st-btn--primary st-btn--grow" id="sup-go">' + H.esc(w('claim_go')) + '</button></div>', 'st-sheet--full');
    var prev = $('#sup-prev', p), pick = $('#sup-pick', p), help = $('#sup-ph', p);
    function show(x) {
      pic = x; prev.hidden = !x; pick.hidden = !!x; help.hidden = !!x;
      if (x) { $('img', prev).src = x.image; $('#sup-old', p).hidden = !(x.source === 'gallery' && x.age !== '' && x.age > 30 * 1440); }
    }
    $$('input[type=file]', p).forEach(function (inp) {
      inp.onchange = function () { var f = this.files && this.files[0], src = this.dataset.src; this.value = ''; if (!f) return; readPic(f, src).then(show, function () { H.toast(w('e_image'), true); }); };
    });
    $('#sup-chg', p).onclick = function () { show(null); };
    $$('[data-q]', p).forEach(function (b) { b.onclick = function () { $('#sup-for', p).value = b.dataset.q; }; });
    $('#sup-go', p).onclick = function () {
      var e = $('#sup-e', p), amt = Number($('#sup-amt', p).value), item = $('#sup-for', p).value.trim();
      if (!pic) return (e.textContent = w('e_image'));
      if (!(amt > 0)) return (e.textContent = w('e_amount'));
      if (!item) return (e.textContent = w('e_for'));
      var btn = this; btn.disabled = true; e.textContent = '';
      var v = $('#sup-villa', p);
      H.api('f.st.sup.claim', { image: pic.image, source: pic.source, name: pic.name, size: pic.size, age: pic.age, amount: amt, item: item, shop: $('#sup-shop', p).value, paid_on: $('#sup-date', p).value,
        property_id: req ? req.property_id : (v ? v.value : ''), link_req: req ? req.req_id : '', note: $('#sup-note', p).value, client_id: client }).then(function (j) {
        btn.disabled = false;
        if (!j.ok) return (e.textContent = errOf(j));
        store(j); H.close(p); H.toast(w('claimed')); H.render();
      });
    };
  }
  function billView(id) {
    var p = H.sheet('<h2>' + H.esc(w('view_bill')) + '</h2><div id="sup-bv" class="st-muted">…</div><div class="st-row"><button class="st-btn st-btn--grow" data-x>' + H.esc(w('close')) + '</button></div>', 'st-sheet--full');
    H.api('f.st.sup.img', { req_id: id }).then(function (j) {
      var b = $('#sup-bv', p); if (!b) return;
      b.innerHTML = j.ok && j.image ? '<img src="' + j.image + '" alt="" style="max-width:100%;border-radius:12px;display:block">' : H.esc(errOf(j));
    });
  }
  /** Everything: his villas' requests and his own bills. */
  function allSheet() {
    var s = sup(); if (!s) return;
    var p = H.sheet('<h2>' + H.esc(w('title')) + '</h2>' +
      '<div class="sup-money">' + [['owed', s.owed], ['pending', s.pending], ['paid', s.paid]].map(function (m) { return '<div><span>' + H.esc(w(m[0])) + '</span><b>₹' + H.inr(m[1] || 0) + '</b></div>'; }).join('') + '</div>' +
      '<div class="st-grid2"><button class="st-btn" data-sup="ask">' + ic(BOX) + H.esc(w('ask')) + '</button><button class="st-btn" data-sup="claim">' + ic(RCPT) + H.esc(w('claim')) + '</button></div>' +
      '<h3 class="sup-h">' + H.esc(w('reqs_h')) + '</h3>' + (s.requests.length ? s.requests.map(row).join('') : '<p class="st-muted">' + H.esc(w('none')) + '</p>') +
      '<h3 class="sup-h">' + H.esc(w('claims_h')) + '</h3>' + (s.claims.length ? s.claims.map(row).join('') : '<p class="st-muted">' + H.esc(w('no_claims')) + '</p>') +
      '<div class="st-row"><button class="st-btn st-btn--grow" data-x>' + H.esc(w('close')) + '</button></div>', 'st-sheet--full');
    wireRows(p, function () { H.close(p); H.render(); allSheet(); });
    $$('[data-sup]', p).forEach(function (b) { var f = b.onclick; b.onclick = function () { H.close(p); f(); }; });
  }

  window.StaffSupplies = { init: function (h) { H = h; }, summary: summary, wireSummary: wireSummary };
})();
