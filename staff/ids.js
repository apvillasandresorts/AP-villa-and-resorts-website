/**
 * AP Villas staff app · guest ID check (back end: docs/founder-os/FoGuestIds.gs, actions f.st.ids.*).
 * On each stay (from the day before check-in until 3 days after check-out) the caretaker opens "Guest IDs":
 *   - what the guest filled in at e-check-in (main guest, adults, other guests, ID type and its last 4),
 *   - every ID file the guest sent: he opens it, marks it clear or not clear (with what is wrong),
 *   - adds a missing ID with the camera or from the gallery (made smaller on the phone; saved by the server next to the
 *     guest's own e-check-in files in the owner's private Drive folder, and shown in Founder OS),
 *   - then records his check: all IDs received, or some still missing (who).
 * Pictures are fetched one at a time and kept only on screen; nothing is stored on the phone.
 * Wired from app.js with StaffIds.init({...helpers}).
 */
(function () {
  'use strict';
  var H = null;   // helpers from app.js: t, nm, esc, api, sheet, close, toast, errText, icon, hm, dm, lang, data
  var W = {
    hi: {
      line_none: 'पहचान पत्र (ID): ई-चेक-इन नहीं हुआ · जाँचें', line_eci: 'पहचान पत्र (ID): ई-चेक-इन से आए · जाँच बाकी', line_ok: 'पहचान पत्र (ID): सब मिल गए ✓', line_missing: 'पहचान पत्र (ID): अभी बाकी हैं',
      line_bad: '{n} ID साफ़ नहीं', line_left: 'पहचान पत्र (ID): {got}/{need} मिले · {left} चेक-इन पर लें', line_all: 'पहचान पत्र (ID): सभी {need} मिले · जाँचें',
      to_collect: '{left} वयस्कों के ID अभी नहीं आए ({got}/{need} मिले)। चेक-इन के समय हर एक के ID की फोटो नीचे से जोड़ें।', title: 'मेहमानों के पहचान पत्र', loading: 'खुल रहा है…', eci_h: 'ई-चेक-इन में भरा', no_eci: 'इस बुकिंग का ई-चेक-इन नहीं मिला। सभी वयस्कों के ID की फोटो नीचे से जोड़ें।',
      main: 'मुख्य मेहमान', adults: '{n} वयस्क', kids: '{n} बच्चे', others: 'बाकी मेहमान', id_of: '{type}, आखिरी 4 अंक {last4}',
      files_h: 'ID फाइलें ({n})', no_files: 'अभी कोई ID फाइल नहीं।', from_guest: 'मेहमान ने भेजी', from_staff: '{by} ने जोड़ी', open: 'देखें', hide: 'छिपाएं', open_pdf: 'PDF खोलें', preview_note: 'यह छोटा प्रीव्यू है।',
      ok: 'साफ़ है', bad: 'ठीक नहीं', is_ok: 'साफ़ ✓', is_bad: 'ठीक नहीं ✗', bad_q: 'क्या गलत है? (धुंधली, कटी हुई, किसी और की, पुरानी)', save: 'सेव करें', cancel: 'रद्द करें',
      side_front: 'आगे', side_back: 'पीछे', side_one: '', other_adult: 'दूसरे वयस्क',
      add_h: 'जो ID नहीं आई, उसकी फोटो जोड़ें', who: 'किसका ID है? (नाम)', type: 'ID का प्रकार', side: 'कौन सी तरफ़', cam: 'फोटो लें', gal: 'गैलरी से', change: 'बदलें', add_go: 'ID सेव करें',
      add_help: 'ID पूरा, सीधा और साफ़ दिखे। आधार हो तो मास्क्ड आधार बेहतर है।', e_who: 'लिखें कि यह किसका ID है।', e_pic: 'पहले ID की फोटो लें।', added: 'ID सेव हो गया',
      check_h: 'आपकी जाँच', check_help: 'सभी {n} वयस्कों के ID देखने के बाद बताएं:', all_ok: 'सभी ID मिल गए', missing: 'कुछ ID अभी बाकी हैं', missing_q: 'किसका ID बाकी है?', checked: 'जाँच दर्ज हो गई',
      last: 'आखिरी जाँच: {what} · {by} · {when}', w_ok: 'सब मिल गए', w_missing: 'बाकी', close: 'बंद करें', types: { 'Aadhaar (masked)': 'आधार (मास्क्ड)', Aadhaar: 'आधार', Passport: 'पासपोर्ट', 'Driving licence': 'ड्राइविंग लाइसेंस', 'Voter ID': 'वोटर ID', Other: 'दूसरा', Visa: 'वीज़ा' },
      e_note: 'लिखें कि क्या गलत है।', e_image: 'फोटो नहीं खुली। दोबारा लें।', e_drive: 'फोटो सेव नहीं हुई। दोबारा कोशिश करें।', e_busy: 'अभी बहुत ज़्यादा। थोड़ी देर बाद कोशिश करें।', e_no_preview: 'यह फाइल यहाँ नहीं दिखती। मालिक से कहें।',
    },
    en: {
      line_none: 'Guest IDs: no e-check-in · check', line_eci: 'Guest IDs: sent through e-check-in · to check', line_ok: 'Guest IDs: all received ✓', line_missing: 'Guest IDs: some missing',
      line_bad: '{n} ID not clear', line_left: 'Guest IDs: {got} of {need} received · collect {left} at check-in', line_all: 'Guest IDs: all {need} received · check them',
      to_collect: '{left} adults\' IDs have not come yet ({got} of {need} received). At check-in, add a photo of each one below.', title: 'Guest IDs', loading: 'Opening…', eci_h: 'Filled in at e-check-in', no_eci: 'No e-check-in found for this booking. Add a photo of every adult\'s ID below.',
      main: 'Main guest', adults: '{n} adults', kids: '{n} children', others: 'Other guests', id_of: '{type}, last 4: {last4}',
      files_h: 'ID files ({n})', no_files: 'No ID files yet.', from_guest: 'sent by the guest', from_staff: 'added by {by}', open: 'View', hide: 'Hide', open_pdf: 'Open PDF', preview_note: 'This is a small preview.',
      ok: 'Clear', bad: 'Not clear', is_ok: 'Clear ✓', is_bad: 'Not clear ✗', bad_q: 'What is wrong? (blurred, cut off, someone else\'s, expired)', save: 'Save', cancel: 'Cancel',
      side_front: 'front', side_back: 'back', side_one: '', other_adult: 'other adult',
      add_h: 'Add a photo of an ID that did not come', who: 'Whose ID is it? (name)', type: 'ID type', side: 'Which side', cam: 'Take photo', gal: 'From gallery', change: 'Change', add_go: 'Save ID',
      add_help: 'The whole ID, straight and readable. For Aadhaar, the masked Aadhaar is better.', e_who: 'Write whose ID this is.', e_pic: 'Take the photo of the ID first.', added: 'ID saved',
      check_h: 'Your check', check_help: 'After seeing the IDs of all {n} adults:', all_ok: 'All IDs received', missing: 'Some IDs still missing', missing_q: 'Whose ID is still missing?', checked: 'Check recorded',
      last: 'Last check: {what} · {by} · {when}', w_ok: 'all received', w_missing: 'missing', close: 'Close', types: {},
      e_note: 'Write what is wrong.', e_image: 'Could not read the photo. Take it again.', e_drive: 'The photo could not be saved. Try again.', e_busy: 'Too many right now. Try again in a while.', e_no_preview: 'This file cannot be shown here. Tell the owner.',
    },
  };
  function w(k, o) { var d = W[H.lang() === 'en' ? 'en' : 'hi'], s = d[k] != null ? d[k] : W.en[k] || k; return String(s).replace(/\{(\w+)\}/g, function (m, x) { return o && o[x] != null ? o[x] : m; }); }
  function tp(x) { var m = W[H.lang() === 'en' ? 'en' : 'hi'].types; return (m && m[x]) || x || ''; }
  function nm(s) { return H.nm ? H.nm(s) : (s == null ? '' : String(s)); }
  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  var ID = 'M3 5h18v14H3zM8 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM5 16c.5-2 1.6-3 3-3s2.5 1 3 3M14 9h4M14 13h4';
  var GAL = 'M4 4h16v16H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01';
  function ic(d) { return '<svg class="st-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  function errOf(j) { var k = 'e_' + (j && j.code || ''); return W.en[k] ? w(k) : H.errText(j); }

  /** The line on a stay's card (only when the server sent an ID summary for it). */
  function line(b) {
    var x = b.ids; if (!x) return '';
    var c = x.check, cls = c && c.result === 'complete' && !x.bad ? 'ok' : '', txt = c ? (c.result === 'complete' ? w('line_ok') : w('line_missing')) : x.eci ? w('line_eci') : w('line_none');
    if (x.need && !(c && c.result === 'complete')) txt = x.left ? w('line_left', { got: x.got, need: x.need, left: x.left }) : w('line_all', { need: x.need });   // expected vs received (FoCheckinMail.gs)
    if (x.bad) txt += ' · ' + w('line_bad', { n: x.bad });
    return '<button class="st-photo-line gid-line ' + cls + '" data-ids="' + H.esc(b.id) + '">' + ic(ID) + H.esc(txt) + '</button>';
  }
  function wire(el) {
    $$('[data-ids]', el).forEach(function (x) { x.onclick = function () { var b = (H.data().bookings || []).filter(function (y) { return y.id === x.dataset.ids; })[0]; if (b) open(b); }; });
  }

  /** Reads a picked photo and makes it smaller (max 1800 px, JPEG). */
  function readPic(file) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var sc = Math.min(1, 1800 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.round(im.naturalWidth * sc); c.height = Math.round(im.naturalHeight * sc);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        res(c.toDataURL('image/jpeg', 0.82));
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('image')); };
      im.src = url;
    });
  }
  function sideTxt(s) { return s && s !== 'one' ? ' · ' + w('side_' + s) : ''; }
  function whoTxt(f) { return f.who === 'other adult' ? w('other_adult') : nm(f.who); }

  function open(b) {
    var p = H.sheet('<h2>' + H.esc(w('title')) + '</h2><p class="st-muted">' + H.esc(nm(b.guest) + ' · ' + H.dm(b.checkin) + ' → ' + H.dm(b.checkout)) + '</p><div id="gid-body"><p class="st-muted">' + H.esc(w('loading')) + '</p></div>', 'gid-sheet');
    H.api('f.st.ids.list', { booking_id: b.id }).then(function (j) {
      if (!j.ok) { $('#gid-body', p).innerHTML = '<p class="st-err">' + H.esc(errOf(j)) + '</p>'; return; }
      draw(p, b, j);
    });
  }
  function draw(p, b, j) {
    var adults = j.adults || b.adults || 0, body = $('#gid-body', p), last = (j.checks || []).slice(-1)[0];
    var eci = (j.checkins || []).length ? j.checkins.map(function (c) {
      return '<div class="gid-eci"><div><span class="st-muted">' + H.esc(w('main')) + ':</span> <b>' + H.esc(nm(c.guest)) + '</b></div>' +
        '<div class="st-muted">' + H.esc(w('adults', { n: c.adults || '?' }) + (Number(c.children) ? ', ' + w('kids', { n: c.children }) : '')) + '</div>' +
        (c.id_type ? '<div>' + H.esc(w('id_of', { type: tp(c.id_type), last4: c.id_last4 || '—' })) + '</div>' : '') +
        (c.members ? '<div class="gid-mem"><span class="st-muted">' + H.esc(w('others')) + ':</span> ' + H.esc(c.members) + '</div>' : '') + '</div>';
    }).join('') : '<p class="st-warnline">' + H.esc(w('no_eci')) + '</p>';
    var files = (j.files || []).map(function (f) {
      return '<div class="gid-file" data-key="' + H.esc(f.key) + '"><div class="gid-file__top"><div><b>' + H.esc(whoTxt(f) + sideTxt(f.side)) + '</b><div class="st-muted st-small">' + H.esc(tp(f.id_type) + ' · ' + (f.source === 'staff' ? w('from_staff', { by: nm(f.added_by) }) : w('from_guest')) + ' · ' + H.dm(String(f.added_at).slice(0, 10))) + '</div></div>' +
        (f.check ? '<span class="gid-tag gid-tag--' + f.check + '">' + H.esc(f.check === 'ok' ? w('is_ok') : w('is_bad')) + '</span>' : '') + '</div>' +
        (f.check === 'bad' && f.note ? '<div class="gid-note">' + H.esc(f.note) + '</div>' : '') +
        '<div class="gid-pic" hidden></div><div class="st-row gid-acts"><button class="st-btn st-btn--soft" data-view>' + H.esc(w('open')) + '</button><button class="st-btn" data-ok>' + H.esc(w('ok')) + '</button><button class="st-btn" data-bad>' + H.esc(w('bad')) + '</button></div>' +
        '<div class="gid-badform" hidden><textarea class="st-textarea" maxlength="300" placeholder="' + H.esc(w('bad_q')) + '"></textarea><div class="st-row"><button class="st-btn" data-badx>' + H.esc(w('cancel')) + '</button><button class="st-btn st-btn--primary st-btn--grow" data-badgo>' + H.esc(w('save')) + '</button></div></div></div>';
    }).join('');
    var whoOpts = [];
    (j.checkins || []).forEach(function (c) {
      if (c.guest) whoOpts.push(c.guest);
      String(c.members || '').split(/[;\n]+/).forEach(function (m) { var n = m.split(/[(,]/)[0].trim(); if (n && n.length < 40) whoOpts.push(n); });   // "Name (age, gender, relation); …"
    });
    if (!whoOpts.length && b.guest) whoOpts.push(b.guest);
    body.innerHTML =
      (j.count && j.count.left ? '<p class="st-warnline">' + H.esc(w('to_collect', j.count)) + '</p>' : '') +
      '<h3 class="gid-h">' + H.esc(w('eci_h')) + '</h3>' + eci +
      '<h3 class="gid-h">' + H.esc(w('files_h', { n: (j.files || []).length })) + '</h3>' + (files || '<p class="st-empty">' + H.esc(w('no_files')) + '</p>') +
      '<div class="gid-add"><h3 class="gid-h">' + H.esc(w('add_h')) + '</h3><p class="st-muted st-small">' + H.esc(w('add_help')) + '</p>' +
        '<label class="st-field">' + H.esc(w('who')) + '<input id="gid-who" maxlength="60" list="gid-wl" autocomplete="off"><datalist id="gid-wl">' + whoOpts.filter(function (x, i, a) { return a.indexOf(x) === i; }).map(function (x) { return '<option value="' + H.esc(x) + '">'; }).join('') + '</datalist></label>' +
        '<label class="st-field">' + H.esc(w('type')) + '<select id="gid-type">' + (j.types || ['Aadhaar (masked)', 'Aadhaar', 'Passport', 'Driving licence', 'Voter ID', 'Other']).map(function (x) { return '<option value="' + H.esc(x) + '">' + H.esc(tp(x)) + '</option>'; }).join('') + '</select></label>' +
        '<div class="st-field">' + H.esc(w('side')) + '<div class="st-seg" role="group"><button type="button" data-side="front" aria-pressed="true">' + H.esc(w('side_front')) + '</button><button type="button" data-side="back" aria-pressed="false">' + H.esc(w('side_back')) + '</button></div></div>' +
        '<div class="st-grid2" id="gid-pickers"><label class="st-btn sp-shot__btn">' + H.icon('cam') + H.esc(w('cam')) + '<input type="file" accept="image/*" capture="environment" data-pick hidden></label>' +
        '<label class="st-btn sp-shot__btn">' + ic(GAL) + H.esc(w('gal')) + '<input type="file" accept="image/*" data-pick hidden></label></div>' +
        '<div class="gid-prev" id="gid-prev" hidden><img alt=""><button type="button" class="st-btn" id="gid-chg">' + H.esc(w('change')) + '</button></div>' +
        '<div class="st-err" id="gid-ae"></div><button class="st-btn st-btn--gold st-btn--big" id="gid-add">' + H.esc(w('add_go')) + '</button></div>' +
      '<div class="gid-check"><h3 class="gid-h">' + H.esc(w('check_h')) + '</h3>' + (last ? '<p class="st-muted st-small">' + H.esc(w('last', { what: last.result === 'complete' ? w('w_ok') : w('w_missing'), by: nm(last.by), when: H.dm(String(last.at).slice(0, 10)) + ' ' + H.hm(last.at) })) + (last.note ? ' · ' + H.esc(last.note) : '') + '</p>' : '') +
        '<p>' + H.esc(w('check_help', { n: adults })) + '</p><div class="st-stack"><button class="st-btn st-btn--primary st-btn--big" id="gid-ok">' + H.icon('check') + H.esc(w('all_ok')) + '</button><button class="st-btn" id="gid-miss">' + H.esc(w('missing')) + '</button></div>' +
        '<div id="gid-mf" hidden><label class="st-field">' + H.esc(w('missing_q')) + '<textarea class="st-textarea" id="gid-mt" maxlength="300"></textarea></label><button class="st-btn st-btn--primary st-btn--grow" id="gid-mgo">' + H.esc(w('save')) + '</button></div>' +
        '<div class="st-err" id="gid-ce"></div></div>' +
      '<div class="st-row"><button class="st-btn st-btn--grow" data-x>' + H.esc(w('close')) + '</button></div>';
    wireFiles(p, b, j); wireAdd(p, b); wireCheck(p, b);
  }
  function reload(p, b) { H.api('f.st.ids.list', { booking_id: b.id }).then(function (j) { if (j.ok && p.parentNode) draw(p, b, j); }); }
  function wireFiles(p, b, j) {
    $$('.gid-file', p).forEach(function (box) {
      var key = box.dataset.key, pic = $('.gid-pic', box), vb = $('[data-view]', box), url = null;
      vb.onclick = function () {
        if (!pic.hidden) { pic.hidden = true; pic.innerHTML = ''; if (url) { URL.revokeObjectURL(url); url = null; } vb.textContent = w('open'); return; }
        vb.disabled = true;
        H.api('f.st.ids.img', { booking_id: b.id, key: key }).then(function (r) {
          vb.disabled = false;
          if (!r.ok) { H.toast(errOf(r), true); return; }
          if (r.pdf) {
            var bytes = atob(r.pdf), arr = new Uint8Array(bytes.length); for (var i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
            url = URL.createObjectURL(new Blob([arr], { type: 'application/pdf' }));
            pic.innerHTML = '<a class="st-btn st-btn--soft" target="_blank" rel="noopener" href="' + url + '">' + H.esc(w('open_pdf')) + '</a>';
          } else pic.innerHTML = '<img src="' + r.image + '" alt="">' + (r.preview ? '<div class="st-muted st-small">' + H.esc(w('preview_note')) + '</div>' : '');
          pic.hidden = false; vb.textContent = w('hide');
        });
      };
      $('[data-ok]', box).onclick = function () { mark(p, b, key, 'ok', '', this); };
      $('[data-bad]', box).onclick = function () { $('.gid-badform', box).hidden = false; $('textarea', box).focus(); };
      $('[data-badx]', box).onclick = function () { $('.gid-badform', box).hidden = true; };
      $('[data-badgo]', box).onclick = function () { var n = $('textarea', box).value.trim(); if (!n) { H.toast(w('e_note'), true); return; } mark(p, b, key, 'bad', n, this); };
    });
  }
  function mark(p, b, key, check, note, btn) {
    btn.disabled = true;
    H.api('f.st.ids.mark', { booking_id: b.id, key: key, check: check, note: note }).then(function (r) {
      btn.disabled = false;
      if (!r.ok) { H.toast(errOf(r), true); return; }
      if (b.ids) { b.ids.bad = Math.max(0, (b.ids.bad || 0) + (check === 'bad' ? 1 : 0)); }
      reload(p, b);
    });
  }
  function wireAdd(p, b) {
    var img = '', side = 'front';
    $$('[data-side]', p).forEach(function (x) { x.onclick = function () { side = x.dataset.side; $$('[data-side]', p).forEach(function (y) { y.setAttribute('aria-pressed', y === x); }); }; });
    $$('[data-pick]', p).forEach(function (inp) {
      inp.onchange = function () {
        var f = this.files && this.files[0]; if (!f) return;
        readPic(f).then(function (d) { img = d; var pv = $('#gid-prev', p); $('img', pv).src = d; pv.hidden = false; $('#gid-pickers', p).hidden = true; $('#gid-ae', p).textContent = ''; }, function () { $('#gid-ae', p).textContent = w('e_image'); });
        this.value = '';
      };
    });
    $('#gid-chg', p).onclick = function () { img = ''; $('#gid-prev', p).hidden = true; $('#gid-pickers', p).hidden = false; };
    $('#gid-add', p).onclick = function () {
      var who = $('#gid-who', p).value.trim(), e = $('#gid-ae', p);
      if (!who) { e.textContent = w('e_who'); return; }
      if (!img) { e.textContent = w('e_pic'); return; }
      var go = this; go.disabled = true; e.textContent = '';
      H.api('f.st.ids.upload', { booking_id: b.id, who: who, side: side, id_type: $('#gid-type', p).value, image: img, client_id: 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) }).then(function (r) {
        go.disabled = false;
        if (!r.ok) { e.textContent = errOf(r); return; }
        if (b.ids) { b.ids.staff = (b.ids.staff || 0) + 1; if (side !== 'back' && b.ids.need) { b.ids.got = (b.ids.got || 0) + 1; b.ids.left = Math.max(0, (b.ids.left || 0) - 1); } }
        H.toast(w('added')); reload(p, b);
      });
    };
  }
  function wireCheck(p, b) {
    function send(result, note, btn) {
      btn.disabled = true;
      H.api('f.st.ids.verify', { booking_id: b.id, result: result, note: note }).then(function (r) {
        btn.disabled = false;
        if (!r.ok) { $('#gid-ce', p).textContent = errOf(r); return; }
        b.ids = b.ids || { eci: 0, staff: 0, bad: 0 }; b.ids.check = r.check;
        H.toast(w('checked')); H.close(p); if (H.render) H.render();
      });
    }
    $('#gid-ok', p).onclick = function () { send('complete', '', this); };
    $('#gid-miss', p).onclick = function () { $('#gid-mf', p).hidden = false; $('#gid-mt', p).focus(); };
    $('#gid-mgo', p).onclick = function () { var n = $('#gid-mt', p).value.trim(); if (!n) { $('#gid-ce', p).textContent = w('missing_q'); return; } send('missing', n, this); };
  }

  window.StaffIds = { init: function (h) { H = h; }, line: line, wire: wire, open: open, words: W };
})();
