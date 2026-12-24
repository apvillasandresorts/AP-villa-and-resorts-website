/**
 * AP Villas staff app · money received (back end: docs/founder-os/FoStaffPay.gs, action f.st.pay).
 * A guest may pay part by UPI / online and part in cash. The caretaker records both in one step:
 *   - UPI / online: amount + a picture of the payment: a screenshot from the phone's gallery, or a live photo of the guest's phone
 *     screen showing "payment done" (and the UTR if the guest has it);
 *   - cash: amount. It shows as "cash with you" until the founder marks it received in Founder OS.
 * The picture is made smaller on the phone (max 1600 px, JPEG) and saved by the server in a private Drive folder.
 * Also: the payments recorded on each stay (shown on its card), today's money summary, and the screenshot for a bill paid by UPI.
 * Wired from app.js with StaffPay.init({...helpers}).
 */
(function () {
  'use strict';
  var H = null;   // helpers from app.js: t, esc, api, sheet, close, toast, errText, inr, icon, hm, dm, lang, data, demo
  var W = {
    hi: {
      how: 'पैसे कैसे मिले?', m_cash: 'नकद', m_upi: 'यूपीआई / ऑनलाइन', m_both: 'दोनों', both_hint: 'कुछ यूपीआई से, कुछ नकद',
      upi_amt: 'यूपीआई / ऑनलाइन से कितने मिले? ₹', cash_amt: 'नकद कितने मिले? ₹', shot: 'भुगतान का सबूत (स्क्रीनशॉट या फोटो)',
      shot_cam: 'मेहमान के फ़ोन की फोटो लें', shot_gal: 'गैलरी से स्क्रीनशॉट', shot_from_cam: 'फोटो: मेहमान के फ़ोन की', shot_from_gal: 'फोटो: गैलरी से', shot_remove: 'हटाएं', shot_change: 'बदलें',
      shot_help: 'मेहमान के फ़ोन पर "पेमेंट सफल" (Payment successful) वाली स्क्रीन की फोटो लें, या अपने फ़ोन पर आया स्क्रीनशॉट चुनें। रकम और यूटीआर साफ़ दिखें।',
      utr: 'यूटीआर / ट्रांज़ैक्शन नंबर (अगर हो)', total: 'कुल मिले', left_after: 'इसके बाद बाकी', nothing_left: 'इसके बाद कुछ बाकी नहीं', ask_left: 'इस बुकिंग की कुल राशि मैनेजर डालेंगे। जितने मिले, उतने लिखें।',
      no_shot_t: 'स्क्रीनशॉट नहीं जोड़ा', no_shot_p: 'यूपीआई के पैसे का स्क्रीनशॉट या मेहमान के फ़ोन की फोटो जोड़ें। इससे मालिक को पक्का पता रहता है कि पैसे आए।', no_shot_add: 'स्क्रीनशॉट जोड़ें', no_shot_go: 'बिना स्क्रीनशॉट सेव करें',
      e_parts: 'यूपीआई और नकद दोनों की रकम लिखें।', e_bill_full: 'बिल की पूरी रकम लें: ₹{amt}', saving: 'सेव हो रहा है…', saved: '₹{amt} दर्ज हो गए',
      old_pic: 'यह फोटो पुरानी है। अगर यह आज का भुगतान नहीं है, तो आज वाला स्क्रीनशॉट लगाएं।', e_image: 'फोटो नहीं खुली। दोबारा कोशिश करें।', e_busy: 'यह भुगतान सेव हो रहा है। थोड़ी देर में रीफ्रेश करें।',
      paid_here: 'यहाँ दर्ज भुगतान', with_proof: 'स्क्रीनशॉट ✓', no_proof: 'स्क्रीनशॉट नहीं', cash_with_you: 'आपके पास', cash_given: 'मालिक को मिल गया',
      today_got: 'आज मिले', with_you: 'आपके पास नकद', give_owner: 'मालिक / मैनेजर को देना है', see_all: 'सब देखें', recent_t: 'आपके दर्ज किए पैसे (7 दिन)', none: 'अभी कुछ दर्ज नहीं।',
      bill_word: 'बिल {no}', by: '{name} ने', close: 'बंद करें', close: 'बंद करें', upi_short: 'यूपीआई', cash_short: 'नकद',
    },
    en: {
      how: 'How was it paid?', m_cash: 'Cash', m_upi: 'UPI / online', m_both: 'Both', both_hint: 'part UPI, part cash',
      upi_amt: 'Received by UPI / online ₹', cash_amt: 'Received in cash ₹', shot: 'Proof of payment (screenshot or photo)',
      shot_cam: 'Photo of guest\'s phone', shot_gal: 'Screenshot from gallery', shot_from_cam: 'Photo of the guest\'s phone', shot_from_gal: 'From the gallery', shot_remove: 'Remove', shot_change: 'Change',
      shot_help: 'Take a photo of the "Payment successful" screen on the guest\'s phone, or pick the screenshot you received. The amount and UTR should be readable.',
      utr: 'UTR / transaction number (if any)', total: 'Total received', left_after: 'Left after this', nothing_left: 'Nothing left after this', ask_left: 'The manager will enter this stay\'s amount. Write what you received.',
      no_shot_t: 'No screenshot added', no_shot_p: 'Add the UPI screenshot or a photo of the guest\'s phone, so the owner can see the money came in.', no_shot_add: 'Add screenshot', no_shot_go: 'Save without screenshot',
      e_parts: 'Enter both the UPI and the cash amount.', e_bill_full: 'Collect the full bill: ₹{amt}', saving: 'Saving…', saved: '₹{amt} recorded',
      old_pic: 'This picture is old. If it is not today\'s payment, add today\'s screenshot.', e_image: 'Could not open the picture. Try again.', e_busy: 'This payment is being saved. Refresh in a moment.',
      paid_here: 'Recorded here', with_proof: 'screenshot ✓', no_proof: 'no screenshot', cash_with_you: 'with you', cash_given: 'owner has it',
      today_got: 'Received today', with_you: 'Cash with you', give_owner: 'to hand to the owner / manager', see_all: 'See all', recent_t: 'Money you recorded (7 days)', none: 'Nothing recorded yet.',
      bill_word: 'Bill {no}', by: 'by {name}', close: 'Close', close: 'Close', upi_short: 'UPI', cash_short: 'Cash',
    },
  };
  function nmp(s) { return H.nm ? H.nm(s) : (s == null ? '' : String(s)); }
  function w(k, o) { var d = W[H.lang() === 'en' ? 'en' : 'hi'], s = d[k] != null ? d[k] : W.en[k] || k; return String(s).replace(/\{(\w+)\}/g, function (m, x) { return o && o[x] != null ? o[x] : m; }); }
  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  var CAM = 'M3 8a2 2 0 0 1 2-2h2l1.5-2h7L17 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z';
  var GAL = 'M4 4h16v16H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01';
  function ic(d) { return '<svg class="st-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }

  /** Reads a picked picture, makes it smaller (max 1600 px) and returns {image, w, h, age, name, size}. */
  function readPic(file, source) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var sc = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.round(im.naturalWidth * sc); c.height = Math.round(im.naturalHeight * sc);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        res({ image: c.toDataURL('image/jpeg', 0.8), source: source, name: String(file.name || '').slice(0, 80), size: file.size || 0,
          age: file.lastModified ? Math.max(0, Math.round((Date.now() - file.lastModified) / 60000)) : '' });
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('image')); };
      im.src = url;
    });
  }
  /** The two picture buttons (live photo / gallery) and the preview. cb(pic or null). */
  function shotBox(id) {
    return '<div class="sp-shot" id="' + id + '"><div class="sp-shot__lbl">' + H.esc(w('shot')) + '</div>' +
      '<div class="st-grid2 sp-shot__btns"><label class="st-btn sp-shot__btn">' + ic(CAM) + '<span>' + H.esc(w('shot_cam')) + '</span><input type="file" accept="image/*" capture="environment" data-src="camera" hidden></label>' +
      '<label class="st-btn sp-shot__btn">' + ic(GAL) + '<span>' + H.esc(w('shot_gal')) + '</span><input type="file" accept="image/*" data-src="gallery" hidden></label></div>' +
      '<div class="sp-shot__prev" hidden><img alt=""><div><b class="sp-shot__from"></b><div class="sp-shot__warn" hidden></div><button type="button" class="st-link sp-shot__rm">' + H.esc(w('shot_remove')) + '</button></div></div>' +
      '<p class="st-muted st-small sp-shot__help">' + H.esc(w('shot_help')) + '</p></div>';
  }
  function wireShot(box, cb) {
    var prev = $('.sp-shot__prev', box), btns = $('.sp-shot__btns', box), help = $('.sp-shot__help', box);
    function show(pic) {
      prev.hidden = !pic; btns.hidden = !!pic; help.hidden = !!pic;
      if (pic) {
        $('img', prev).src = pic.image; $('.sp-shot__from', prev).textContent = w(pic.source === 'camera' ? 'shot_from_cam' : 'shot_from_gal');
        var warn = $('.sp-shot__warn', prev); warn.hidden = !(pic.source === 'gallery' && pic.age !== '' && pic.age > 720); warn.textContent = w('old_pic');
      }
      cb(pic);
    }
    $$('input[type=file]', box).forEach(function (inp) {
      inp.onchange = function () {
        var f = this.files && this.files[0], src = this.dataset.src; this.value = '';
        if (!f) return;
        readPic(f, src).then(show, function () { H.toast(w('e_image'), true); });
      };
    });
    $('.sp-shot__rm', box).onclick = function () { show(null); };
    return { open: function () { var i = $('input[data-src=camera]', box); if (i) i.click(); } };
  }

  /**
   * The "money received" sheet. o: { title, sub, due (number) | null when the stay amount is not set, fixed: true for a bill (full amount),
   * send(body) → Promise of the server answer, done(answer, total) }.
   */
  function paySheet(o) {
    var mode = 'cash', pic = null, clientId = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    var due = o.due == null ? null : Math.round(Number(o.due) || 0);
    var p = H.sheet('<h2>' + H.esc(o.title) + '</h2><p class="st-muted">' + o.sub + '</p>' +
      '<div class="st-field">' + H.esc(w('how')) + '<div class="sp-modes" role="group">' +
        [['cash', 'm_cash', ''], ['upi', 'm_upi', ''], ['both', 'm_both', 'both_hint']].map(function (m) { return '<button type="button" data-mode="' + m[0] + '" aria-pressed="' + (m[0] === mode) + '"><b>' + H.esc(w(m[1])) + '</b>' + (m[2] ? '<small>' + H.esc(w(m[2])) + '</small>' : '') + '</button>'; }).join('') + '</div></div>' +
      '<div id="sp-upi" hidden><label class="st-field">' + H.esc(w('upi_amt')) + '<input id="sp-ua" type="number" inputmode="numeric" min="1"></label>' + shotBox('sp-shot') +
        '<label class="st-field">' + H.esc(w('utr')) + '<input id="sp-ref" maxlength="40" inputmode="numeric" autocomplete="off"></label></div>' +
      '<div id="sp-cash"><label class="st-field">' + H.esc(w('cash_amt')) + '<input id="sp-ca" type="number" inputmode="numeric" min="1"></label></div>' +
      '<div class="st-totals" id="sp-tot"></div>' +
      '<div class="st-err" id="sp-e"></div><div class="st-row"><button class="st-btn" data-x>' + H.esc(H.t('cancel')) + '</button><button class="st-btn st-btn--primary st-btn--grow" id="sp-go">' + H.esc(H.t('save')) + '</button></div>', 'st-sheet--full');
    var ua = $('#sp-ua', p), ca = $('#sp-ca', p), shot = wireShot($('#sp-shot', p), function (x) { pic = x; });
    function num(i) { return Math.round(Number(i.value) || 0); }
    function setMode(m) {
      mode = m; $$('[data-mode]', p).forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.mode === m); });
      $('#sp-upi', p).hidden = m === 'cash'; $('#sp-cash', p).hidden = m === 'upi';
      var full = due == null ? '' : due;
      if (m === 'cash') { ca.value = full; ua.value = ''; } else if (m === 'upi') { ua.value = full; ca.value = ''; } else { ua.value = ''; ca.value = ''; }
      totals();
    }
    function totals() {
      var u = mode === 'cash' ? 0 : num(ua), c = mode === 'upi' ? 0 : num(ca), tot = u + c;
      var left = due == null ? null : due - tot;
      $('#sp-tot', p).innerHTML = '<div class="big"><span>' + H.esc(w('total')) + '</span><b>₹' + H.inr(tot) + '</b></div>' +
        (left == null ? '<div><span class="st-muted">' + H.esc(w('ask_left')) + '</span></div>' : o.fixed ? '' : '<div><span>' + H.esc(left > 0 ? w('left_after') : w('nothing_left')) + '</span><b>' + (left > 0 ? '₹' + H.inr(left) : '✓') + '</b></div>');
    }
    $$('[data-mode]', p).forEach(function (b) { b.onclick = function () { setMode(b.dataset.mode); }; });
    // in "both", typing the UPI amount fills the cash with what is left (and the other way round), so the two add up
    ua.oninput = function () { if (mode === 'both' && due != null && !ca.dataset.touched) ca.value = Math.max(0, due - num(ua)) || ''; totals(); };
    ca.oninput = function () { ca.dataset.touched = '1'; totals(); };
    setMode('cash');
    function save(skipShot) {
      var err = $('#sp-e', p), parts = [];
      var u = mode === 'cash' ? 0 : num(ua), c = mode === 'upi' ? 0 : num(ca);
      if (mode === 'both' && (!(u > 0) || !(c > 0))) { err.textContent = w('e_parts'); return; }
      if (mode !== 'cash' && !(u > 0)) { err.textContent = H.t('e_amount'); return; }
      if (mode !== 'upi' && !(c > 0)) { err.textContent = H.t('e_amount'); return; }
      if (o.fixed && Math.abs(u + c - due) > 1) { err.textContent = w('e_bill_full', { amt: H.inr(due) }); return; }
      if (!o.fixed && due != null && u + c > due + 1) { err.textContent = H.t('e_too_much'); return; }
      if (u > 0 && !pic && !skipShot) return askShot();
      if (u > 0) parts.push(Object.assign({ method: 'upi', amount: u, ref: $('#sp-ref', p).value.trim() }, pic || {}));
      if (c > 0) parts.push({ method: 'cash', amount: c });
      var go = $('#sp-go', p); go.disabled = true; go.textContent = w('saving'); err.textContent = '';
      o.send({ parts: parts, client_id: clientId }).then(function (j) {
        go.disabled = false; go.textContent = H.t('save');
        if (!j.ok) { err.textContent = j.code === 'busy' ? w('e_busy') : H.errText(j); return; }
        if (j.money && H.data()) H.data().money = j.money;
        H.close(p); H.toast(w('saved', { amt: H.inr(u + c) })); o.done(j, u + c);
      });
    }
    function askShot() {
      var q = H.sheet('<h2>' + H.esc(w('no_shot_t')) + '</h2><p>' + H.esc(w('no_shot_p')) + '</p><div class="st-stack"><button class="st-btn st-btn--primary st-btn--big" id="ns-add">' + ic(CAM) + H.esc(w('no_shot_add')) + '</button><button class="st-btn" id="ns-go">' + H.esc(w('no_shot_go')) + '</button></div>');
      $('#ns-add', q).onclick = function () { H.close(q); var box = $('#sp-shot', p); if (box) box.scrollIntoView({ block: 'center' }); shot.open(); };
      $('#ns-go', q).onclick = function () { H.close(q); save(true); };
    }
    $('#sp-go', p).onclick = function () { save(false); };
    return p;
  }

  function stay(b, done) {
    var c = b.collect || {}, due = c.state === 'due' ? c.amount : null;
    return paySheet({ title: H.t('pay_title', { guest: nmp(b.guest) }), sub: H.esc(nmp(b.villa_name + (b.unit_name ? ' · ' + b.unit_name : ''))) + (due != null ? ' · <b>' + H.esc(H.t('pay_left', { amt: H.inr(due) })) + '</b>' : ''),
      due: due, send: function (body) { return H.api('f.st.pay', Object.assign({ booking_id: b.id }, body)); },
      done: function (j, amt) {
        if (j.collect) b.collect = j.collect;
        b.paid_list = (b.paid_list || []).concat((j.collections || []).filter(function (x) { return !(b.paid_list || []).some(function (y) { return y.id === x.id; }); }));
        if (done) done(j, amt);
      } });
  }
  function bill(x, done) {
    return paySheet({ title: H.t('pay_bill_title', { no: x.bill_no }), sub: H.esc(nmp(x.guest_name)) + ' · <b>₹' + H.inr(x.total) + '</b>', due: x.total, fixed: true,
      send: function (body) { return H.api('f.st.pay', Object.assign({ kind: 'bill', bill_id: x.bill_id, amount: x.total }, body)); },
      done: function (j) { if (j.bill) Object.assign(x, j.bill); if (done) done(j); } });
  }

  /** The payments recorded on a stay, on its card (their own records, no totals). */
  function lines(b) {
    var l = b.paid_list || []; if (!l.length) return '';
    return '<div class="sp-lines"><div class="sp-lines__h">' + H.esc(w('paid_here')) + '</div>' + l.map(function (x) {
      return '<div class="sp-line"><b>₹' + H.inr(x.amount) + '</b> <span class="sp-tag sp-tag--' + (x.method === 'UPI' ? 'upi' : 'cash') + '">' + H.esc(x.method === 'UPI' ? w('upi_short') : w('cash_short')) + '</span>' +
        '<span class="st-muted">' + H.esc(H.dm(String(x.at).slice(0, 10)) + ' ' + H.hm(x.at) + (x.by ? ' · ' + x.by : '')) + '</span>' +
        (x.method === 'UPI' ? '<span class="sp-proof' + (x.proof ? '' : ' sp-proof--no') + '">' + H.esc(x.proof ? w('with_proof') : w('no_proof')) + '</span>' : '<span class="sp-proof sp-proof--cash">' + H.esc(x.cash_status === 'received' ? w('cash_given') : w('cash_with_you')) + '</span>') + '</div>';
    }).join('') + '</div>';
  }
  /** Today's money: cash and UPI received today, cash still with the caretaker. */
  function summary() {
    var m = H.data() && H.data().money; if (!m || !(m.today_cash || m.today_upi || m.with_me || (m.recent || []).length)) return '';
    return '<button class="sp-money" id="sp-money"><div><span>' + H.esc(w('today_got')) + '</span><b>' + H.esc(w('cash_short')) + ' ₹' + H.inr(m.today_cash) + ' · ' + H.esc(w('upi_short')) + ' ₹' + H.inr(m.today_upi) + '</b></div>' +
      '<div class="' + (m.with_me ? 'sp-money__due' : '') + '"><span>' + H.esc(w('with_you')) + '</span><b>₹' + H.inr(m.with_me) + '</b>' + (m.with_me ? '<small>' + H.esc(w('give_owner')) + '</small>' : '') + '</div><em>' + H.esc(w('see_all')) + ' ›</em></button>';
  }
  function wireSummary(el) {
    var b = $('#sp-money', el); if (!b) return;
    b.onclick = function () {
      var m = H.data().money || {}, l = m.recent || [];
      H.sheet('<h2>' + H.esc(w('recent_t')) + '</h2>' + (l.length ? l.map(function (x) {
        return '<div class="sp-line sp-line--row"><div><b>₹' + H.inr(x.amount) + '</b> <span class="sp-tag sp-tag--' + (x.method === 'UPI' ? 'upi' : 'cash') + '">' + H.esc(x.method === 'UPI' ? w('upi_short') : w('cash_short')) + '</span><br><span class="st-muted">' +
          H.esc((x.kind === 'bill' ? w('bill_word', { no: x.bill_no }) + ' · ' : '') + nmp(x.guest || '') + ' · ' + H.dm(String(x.at).slice(0, 10)) + ' ' + H.hm(x.at)) + '</span></div>' +
          (x.method === 'UPI' ? '<span class="sp-proof' + (x.proof ? '' : ' sp-proof--no') + '">' + H.esc(x.proof ? w('with_proof') : w('no_proof')) + '</span>' : '<span class="sp-proof sp-proof--cash">' + H.esc(x.cash_status === 'received' ? w('cash_given') : w('cash_with_you')) + '</span>') + '</div>';
      }).join('') : '<p class="st-empty">' + H.esc(w('none')) + '</p>') + '<div class="st-row"><button class="st-btn st-btn--grow" data-x>' + H.esc(w('close')) + '</button></div>');
    };
  }
  /** Bill form: the screenshot when the bill is paid by UPI. Returns {html, wire(p) → get()}. */
  function billShot() {
    var pic = null;
    return { html: '<div id="bf-shot" hidden>' + shotBox('bf-shotbox') + '</div>',
      wire: function (p) { wireShot($('#bf-shotbox', p), function (x) { pic = x; }); },
      show: function (p, on) { $('#bf-shot', p).hidden = !on; },
      get: function () { return pic; } };
  }

  window.StaffPay = { init: function (h) { H = h; }, stay: stay, bill: bill, lines: lines, summary: summary, wireSummary: wireSummary, billShot: billShot, words: W };
})();
