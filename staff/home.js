/**
 * AP Villas staff app · easy home screen for a caretaker who finds reading hard (Hindi first, voice on every screen).
 *   - Home: big picture buttons with colours and counts, one job each, and a speaker on each that says what it is for.
 *   - "आज का काम" (today's work): read aloud in Hindi from today's real bookings, the founder's room-ready checklist, cleaning photos
 *     still to take, breakfast orders, guests to review and open problems. Each job is a big numbered card that lights up while it is read;
 *     tapping a card opens just that job.
 *   - Guest lists: one group at a time (arriving today, leaving today, staying, tomorrow, money to collect), each card with its own speaker.
 * What a caretaker may see (guest numbers, phone, calendar, money, bills, supplies) comes from Founder OS switches and is enforced by the
 * server (docs/founder-os/FoStaffAccess.gs); this file only follows data.access.
 */
(function () {
  'use strict';
  var H = null, V = window.StaffVoice;
  var W = {
    hi: {
      home: 'होम', go_home: 'होम पर जाएँ', listen: 'सुनें', listen_all: 'सब सुनें', stop: 'रोकें', open: 'खोलें',
      work_btn: 'आज का काम सुनें', work_sub: 'दबाएँ और सुनें: आज क्या-क्या करना है', work_title: 'आज का काम', work_n: 'आज {n} काम हैं',
      t_arrive: 'आज आने वाले', t_leave: 'आज जाने वाले', t_stay: 'रुके हुए मेहमान', t_tomorrow: 'कल आने वाले', t_photos: 'सफ़ाई फोटो', t_money: 'पैसे लेने हैं',
      t_bills: 'बिल बनाएँ', t_cal: 'कैलेंडर', t_learn: 'सीखें', t_sup: 'सामान माँगें', t_issue: 'समस्या बताएँ', t_all: 'सारी बुकिंग',
      s_arrive: 'यह बटन आज आने वाले मेहमानों के लिए है। आज {n} मेहमान आ रहे हैं।', s_leave: 'यह बटन आज जाने वाले मेहमानों के लिए है। आज {n} मेहमान जा रहे हैं।',
      s_stay: 'यह बटन अभी रुके हुए मेहमानों के लिए है। अभी {n} मेहमान रुके हैं।', s_tomorrow: 'यह बटन कल आने वाले मेहमानों के लिए है। कल {n} मेहमान आएँगे।',
      s_photos: 'यह बटन सफ़ाई की फोटो लेने के लिए है। {left} जगह की फोटो बाकी है।', s_photos_ok: 'यह बटन सफ़ाई की फोटो के लिए है। आज की सारी फोटो हो गई हैं।',
      s_money: 'यह बटन मेहमानों से पैसे लेने के लिए है। {n} मेहमानों से पैसे लेने बाकी हैं।', s_bills: 'यह बटन खाने या सेवा का बिल बनाने के लिए है।',
      s_cal: 'यह बटन कैलेंडर के लिए है। इसमें आगे की सारी बुकिंग दिखती है।', s_learn: 'यह बटन काम सीखने के लिए है। इसमें सफ़ाई और धुलाई के तरीके सुन सकते हैं।',
      s_sup: 'यह बटन सामान माँगने के लिए है, जैसे फिनाइल, झाड़ू या साबुन।', s_issue: 'यह बटन किसी समस्या के लिए है, जैसे कुछ टूट गया या खराब हो गया।', s_all: 'यह बटन सारी बुकिंग की पूरी सूची के लिए है।',
      home_say: 'नमस्ते {name} जी। यह होम है। सबसे ऊपर का पीला बटन दबाएँ, आज का काम सुनाया जाएगा। नीचे बड़े बटन हैं। हर बटन पर छोटा स्पीकर दबाकर सुन सकते हैं कि वह बटन किस लिए है।',
      g_none: 'इसमें अभी कोई मेहमान नहीं है।', g_title_money: 'पैसे लेने हैं',
      // today's work, spoken
      w_hello: 'नमस्ते {name} जी। आज {date} है।', w_count: 'आज आपके {n} काम हैं। ध्यान से सुनिए।', w_none: 'आज कोई मेहमान नहीं आ रहा और कोई नहीं जा रहा।',
      w_end: 'बस, आज के काम इतने ही हैं। हर काम होने पर ऐप में उसका बटन ज़रूर दबाएँ। धन्यवाद।',
      ord: ['पहला', 'दूसरा', 'तीसरा', 'चौथा', 'पाँचवाँ', 'छठा', 'सातवाँ', 'आठवाँ', 'नौवाँ', 'दसवाँ'], ord_n: 'काम नंबर {n}', job: '{ord} काम।',
      leave_t: '{guest} जी आज जाएँगे', leave_s: '{guest} जी आज {place} से जा रहे हैं।', leave_do: 'जाते समय चाबी वापस लें और ऐप में "मेहमान चले गए" दबाएँ। फिर कमरा साफ़ करके फोटो लें।',
      arrive_t: '{guest} जी आज आएँगे', arrive_s: '{guest} जी आज {place} में आ रहे हैं।', arrive_do: 'आने पर पहचान पत्र देखें और ऐप में "मेहमान आ गए" दबाएँ।',
      tom_t: 'कल {guest} जी आएँगे', tom_s: 'कल {guest} जी {place} में आएँगे। आज ही कमरा साफ़ करके तैयार रखें।',
      who: '{a} बड़े', who_c: '{a} बड़े और {c} बच्चे', keep: 'कमरे में रखें: {list}।', keep_done: 'कमरे की सारी चीज़ें तैयार हैं।',
      due_in: 'उनसे {amt} रुपये लेने हैं।', bills_in: 'बिल के {amt} रुपये भी बाकी हैं।',
      stay_t: '{n} मेहमान रुके हुए हैं', stay_s: 'अभी ये मेहमान रुके हुए हैं: {names}।', stay_due: '{guest} जी से {amt} रुपये लेने बाकी हैं।',
      ph_t: 'सफ़ाई की फोटो', ph_s: 'सफ़ाई की फोटो बाकी है: {list}। हर कमरे, बाथरूम और रसोई की फोटो लें।',
      bf_t: 'नाश्ता: {guest} जी', bf_s: '{when} {guest} जी के लिए नाश्ता बनाना है: {what}।', bf_today: 'आज', bf_tom: 'कल',
      rv_t: '{guest} जी का फ़ॉर्म', rv_s: '{guest} जी चले गए हैं। उनके बारे में छोटा सा फ़ॉर्म भरना बाकी है।',
      is_t: '{n} समस्या ठीक नहीं हुई', is_s: 'ये समस्याएँ अभी ठीक नहीं हुईं: {list}।',
      card_hint: 'कार्ड दबाकर खोलें',
    },
    en: {
      home: 'Home', go_home: 'Go to Home', listen: 'Listen', listen_all: 'Listen to all', stop: 'Stop', open: 'Open',
      work_btn: 'Hear today\'s work', work_sub: 'Tap and listen: what to do today', work_title: 'Today\'s work', work_n: '{n} jobs today',
      t_arrive: 'Arriving today', t_leave: 'Leaving today', t_stay: 'Guests staying', t_tomorrow: 'Arriving tomorrow', t_photos: 'Cleaning photos', t_money: 'Money to collect',
      t_bills: 'Make a bill', t_cal: 'Calendar', t_learn: 'Learn', t_sup: 'Ask for supplies', t_issue: 'Report a problem', t_all: 'All bookings',
      s_arrive: 'This button is for guests arriving today. {n} guests arrive today.', s_leave: 'This button is for guests leaving today. {n} guests leave today.',
      s_stay: 'This button is for guests staying now. {n} guests are staying.', s_tomorrow: 'This button is for guests arriving tomorrow. {n} arrive tomorrow.',
      s_photos: 'This button is for cleaning photos. {left} places still need photos.', s_photos_ok: 'This button is for cleaning photos. All of today\'s photos are done.',
      s_money: 'This button is for money to collect from guests. {n} guests still have to pay.', s_bills: 'This button makes a food or service bill.',
      s_cal: 'This button opens the calendar with all bookings ahead.', s_learn: 'This button is for training: how to clean, wash and more.',
      s_sup: 'This button asks for supplies, like phenyl, a broom or soap.', s_issue: 'This button reports a problem, like something broken.', s_all: 'This button shows the full list of bookings.',
      home_say: 'Hello {name}. This is Home. Tap the yellow button at the top to hear today\'s work. Below are big buttons. Tap the small speaker on any button to hear what it is for.',
      g_none: 'No guests here right now.', g_title_money: 'Money to collect',
      w_hello: 'Hello {name}. Today is {date}.', w_count: 'You have {n} jobs today. Please listen.', w_none: 'No guest arrives or leaves today.',
      w_end: 'That is all for today. Tap the button in the app when each job is done. Thank you.',
      ord: ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'], ord_n: 'Job {n}', job: '{ord} job.',
      leave_t: '{guest} leaves today', leave_s: '{guest} leaves {place} today.', leave_do: 'Take the keys back and tap "Guest left" in the app. Then clean the room and take photos.',
      arrive_t: '{guest} arrives today', arrive_s: '{guest} arrives at {place} today.', arrive_do: 'When they arrive, check their ID and tap "Guest arrived" in the app.',
      tom_t: '{guest} arrives tomorrow', tom_s: 'Tomorrow {guest} arrives at {place}. Clean and get the room ready today.',
      who: '{a} adults', who_c: '{a} adults and {c} children', keep: 'Keep in the room: {list}.', keep_done: 'Everything for the room is ready.',
      due_in: 'Collect {amt} rupees from them.', bills_in: 'Bills of {amt} rupees are also unpaid.',
      stay_t: '{n} guests staying', stay_s: 'These guests are staying now: {names}.', stay_due: 'Collect {amt} rupees from {guest}.',
      ph_t: 'Cleaning photos', ph_s: 'Cleaning photos are left for: {list}. Take a photo of every room, bathroom and kitchen.',
      bf_t: 'Breakfast: {guest}', bf_s: 'Breakfast for {guest} {when}: {what}.', bf_today: 'today', bf_tom: 'tomorrow',
      rv_t: 'Form for {guest}', rv_s: '{guest} has left. A short form about the stay is still to fill in.',
      is_t: '{n} problems open', is_s: 'These problems are not fixed yet: {list}.',
      card_hint: 'Tap a card to open it',
    },
  };
  var IC = {
    speaker: 'M4 9v6h4l5 4V5L8 9H4zM16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12',
    home: 'M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10',
    play: 'M8 5v14l11-7z', stop: 'M7 7h10v10H7z',
    in: 'M10 17l5-5-5-5M15 12H3M14 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5', out: 'M14 17l5-5-5-5M19 12H7M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5',
    bed: 'M3 18V7M3 13h18v5M21 18v-3a3 3 0 0 0-3-3H10v1M7 11.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z', sun: 'M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    cam: 'M3 8a2 2 0 0 1 2-2h2l1.5-2h7L17 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    rupee: 'M6 4h12M6 9h12M6 4c6 0 8 2 8 5s-2 5-8 5l8 6', bill: 'M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4',
    cal: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4', learn: 'M2 9l10-5 10 5-10 5zM6 11v5c2 2 10 2 12 0v-5M22 9v6',
    box: 'M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8', warn: 'M12 3l10 18H2zM12 10v5M12 18h.01', list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
    cup: 'M4 8h13v5a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6zM17 9h1.5a2.5 2.5 0 0 1 0 5H17', note: 'M5 3h10l4 4v14H5zM14 3v5h5M8 12h8M8 16h6', chev: 'M9 6l6 6-6 6',
  };
  function ic(n) { return '<svg class="st-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="' + (IC[n] || '') + '"/></svg>'; }
  function lang() { return H.lang() === 'en' ? 'en' : 'hi'; }
  function w(k, o) { var d = W[lang()], s = d[k] != null ? d[k] : W.en[k]; if (s == null) return k; return typeof s === 'string' ? s.replace(/\{(\w+)\}/g, function (m, x) { return o && o[x] != null ? o[x] : m; }) : s; }
  function esc(s) { return H.esc(s); }
  function D() { return H.data(); }
  function acc(k) { var a = D() && D().access; return !a || a[k] !== false; }
  function first(b) { return H.nm(String(b.guest || '').trim()) || (lang() === 'en' ? 'the guest' : 'मेहमान'); }
  function say(parts, btn, extra) { if (!V) return; V.say(parts, Object.assign({ lang: lang(), btn: btn }, extra || {})); }
  function speakerBtn(attr, label) { return '<button type="button" class="st-say" ' + attr + ' aria-label="' + esc(label || w('listen')) + '">' + ic('speaker') + '</button>'; }

  // ------------------------------------------------------------ who is where today ------------------------------------------------------------
  function groups() {
    var d = D(), td = H.today(), tm = H.addDays(td, 1), bk = d.bookings || [];
    return {
      arrive: bk.filter(function (b) { return b.checkin === td; }),
      leave: bk.filter(function (b) { return b.checkout === td; }),
      stay: bk.filter(function (b) { return (b.checkin < td && b.checkout > td) || (b.checkin === td && b.arrived && b.checkout > td); }),
      tomorrow: bk.filter(function (b) { return b.checkin === tm; }),
      money: acc('money') ? bk.filter(function (b) { return (b.collect && b.collect.state === 'due') || b.bills_due > 0; }) : [],
      review: bk.filter(function (b) { return (b.left || b.checkout < td) && !b.reviewed; }),
    };
  }
  function whoTxt(b) { if (b.guests_hidden || b.adults == null) return ''; return b.children ? w('who_c', { a: b.adults || 0, c: b.children }) : w('who', { a: b.adults || 0 }); }
  /** Room-ready items still to keep out for a stay, with how many (the founder's checklist in Founder OS). */
  function keepList(b) {
    if (!b.check || !b.check.items) return null;
    var defs = D().checklist || [];
    return b.check.items.filter(function (i) { return !i.done; }).map(function (i) {
      var d = defs.filter(function (x) { return x.id === i.id; })[0] || { en: i.id, hi: i.id };
      return (lang() === 'en' ? d.en : (d.hi || d.en)) + (i.qty ? ' ' + i.qty : '');
    });
  }
  function moneyTxt(b) {
    if (!acc('money')) return '';
    var s = '';
    if (b.collect && b.collect.state === 'due') s += ' ' + w('due_in', { amt: b.collect.amount });
    if (b.bills_due > 0) s += ' ' + w('bills_in', { amt: b.bills_due });
    return s;
  }
  function dot() { return lang() === 'en' ? '.' : '।'; }
  function bookingSay(b) {
    var td = H.today(), place = H.placeName(b), who = whoTxt(b), keep = keepList(b), s, whoS = who ? ' ' + who + dot() : '';
    if (b.checkout === td && !b.left) s = w('leave_s', { guest: first(b), place: place }) + moneyTxt(b) + ' ' + w('leave_do');
    else if (b.checkin === td && !b.arrived) s = w('arrive_s', { guest: first(b), place: place }) + whoS + (keep ? ' ' + (keep.length ? w('keep', { list: keep.join(dot() + ' ') }) : w('keep_done')) : '') + moneyTxt(b) + ' ' + w('arrive_do');
    else if (b.checkin === H.addDays(td, 1)) s = w('tom_s', { guest: first(b), place: place }) + whoS + (keep && keep.length ? ' ' + w('keep', { list: keep.join(dot() + ' ') }) : '');
    else if ((b.left || b.checkout < td) && !b.reviewed) s = w('rv_s', { guest: first(b) });
    else s = first(b) + ', ' + place + dot() + ' ' + H.dm(b.checkin, true) + ' → ' + H.dm(b.checkout, true) + dot() + whoS + moneyTxt(b);
    return s.replace(/\s+/g, ' ').trim();
  }

  // ------------------------------------------------------------ today's work ------------------------------------------------------------
  function steps() {
    var d = D(), td = H.today(), g = groups(), out = [];
    g.leave.filter(function (b) { return !b.left; }).forEach(function (b) { out.push({ ic: 'out', col: 'orange', title: w('leave_t', { guest: first(b) }), sub: H.placeName(b), say: bookingSay(b), go: function () { open('guest', b.id); } }); });
    g.arrive.filter(function (b) { return !b.arrived; }).forEach(function (b) { out.push({ ic: 'in', col: 'green', title: w('arrive_t', { guest: first(b) }), sub: H.placeName(b) + (whoTxt(b) ? ' · ' + whoTxt(b) : ''), say: bookingSay(b), go: function () { open('guest', b.id); } }); });
    var stayDue = g.stay.filter(function (b) { return acc('money') && b.collect && b.collect.state === 'due'; });
    if (g.stay.length) out.push({ ic: 'bed', col: 'blue', title: w('stay_t', { n: g.stay.length }), sub: g.stay.map(function (b) { return first(b); }).join(', '),
      say: w('stay_s', { names: g.stay.map(function (b) { return first(b) + ' (' + H.placeName(b) + ')'; }).join(', ') }) + stayDue.map(function (b) { return ' ' + w('stay_due', { guest: first(b), amt: b.collect.amount }); }).join(''),
      go: function () { open('guests', 'stay'); } });
    var ps = H.placesStatus().filter(function (p) { return !p.done; });
    if (ps.length) out.push({ ic: 'cam', col: 'teal', title: w('ph_t'), sub: ps.length + ' · ' + ps.map(function (p) { return H.nm(p.name); }).slice(0, 3).join(', '), say: w('ph_s', { list: ps.map(function (p) { return H.nm(p.name); }).join(', ') }), go: function () { H.go('photos'); } });
    (d.bookings || []).forEach(function (b) {
      (b.bf || []).forEach(function (o) {
        if (o.status === 'served' || (o.date !== td && o.date !== H.addDays(td, 1))) return;
        var what = H.bfDescribe ? H.bfDescribe(o) : '';
        out.push({ ic: 'cup', col: 'gold', title: w('bf_t', { guest: first(b) }), sub: (o.date === td ? w('bf_today') : w('bf_tom')) + ' · ' + what, say: w('bf_s', { guest: first(b), when: o.date === td ? w('bf_today') : w('bf_tom'), what: what }), go: function () { open('guest', b.id); } });
      });
    });
    g.tomorrow.forEach(function (b) { out.push({ ic: 'sun', col: 'purple', title: w('tom_t', { guest: first(b) }), sub: H.placeName(b), say: bookingSay(b), go: function () { open('guest', b.id); } }); });
    g.review.forEach(function (b) { out.push({ ic: 'note', col: 'gray', title: w('rv_t', { guest: first(b) }), sub: H.placeName(b), say: w('rv_s', { guest: first(b) }), go: function () { H.guestReview(b); } }); });
    var iss = d.issues || [];
    if (iss.length) out.push({ ic: 'warn', col: 'red', title: w('is_t', { n: iss.length }), sub: iss.map(function (x) { return x.text; }).slice(0, 2).join(' · '), say: w('is_s', { list: iss.map(function (x) { return x.text; }).join(', ') }), go: function () { H.go('today'); } });
    return out;
  }
  function ordinal(i) { var o = w('ord'); return o[i] || w('ord_n', { n: i + 1 }); }
  function workParts(list) {
    var st = H.staff() || {}, date = H.dm(H.today(), true);
    var parts = [{ text: w('w_hello', { name: H.nm(String(st.name || '').split(' ')[0]), date: date }), mark: -1 }];
    if (!list.length) parts.push({ text: w('w_none'), mark: -1 });
    else parts.push({ text: w('w_count', { n: list.length }), mark: -1 });
    list.forEach(function (s, i) { parts.push({ text: w('job', { ord: ordinal(i) }) + ' ' + s.say, mark: i }); });
    parts.push({ text: w('w_end'), mark: -2 });
    return parts;
  }
  function viewWork(el, auto) {
    var list = steps();
    el.innerHTML = '<section class="st-sec st-work"><div class="st-work__head"><h2>' + ic('list') + ' ' + esc(w('work_title')) + '</h2><span class="st-muted">' + esc(H.dm(H.today(), true)) + ' · ' + esc(w('work_n', { n: list.length })) + '</span></div>' +
      '<button type="button" class="st-bigplay" id="wk-play">' + ic('play') + '<span>' + esc(w('listen_all')) + '</span></button>' +
      (list.length ? '<p class="st-muted st-small">' + esc(w('card_hint')) + '</p><ol class="st-steps">' + list.map(function (s, i) {
        return '<li class="st-step st-step--' + s.col + '" data-step="' + i + '"><button type="button" class="st-step__main" data-stepgo="' + i + '"><span class="st-step__n">' + (i + 1) + '</span><span class="st-step__ic">' + ic(s.ic) + '</span>' +
          '<span class="st-step__txt"><b>' + esc(s.title) + '</b><small>' + esc(s.sub || '') + '</small></span>' + ic('chev') + '</button>' + speakerBtn('data-stepsay="' + i + '"') + '</li>';
      }).join('') + '</ol>' : '<p class="st-empty">' + esc(w('w_none')) + '</p>') + '</section>';
    var play = el.querySelector('#wk-play');
    function light(i) { el.querySelectorAll('.st-step').forEach(function (x) { x.classList.toggle('is-now', Number(x.dataset.step) === i); }); var c = el.querySelector('.st-step[data-step="' + i + '"]'); if (c && c.scrollIntoView) c.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    function start() {
      play.innerHTML = ic('stop') + '<span>' + esc(w('stop')) + '</span>';
      say(workParts(list), play, { onPart: light, onEnd: function () { light(-9); play.innerHTML = ic('play') + '<span>' + esc(w('listen_all')) + '</span>'; } });
    }
    play.onclick = start;
    el.querySelectorAll('[data-stepgo]').forEach(function (b) { b.onclick = function () { if (V) V.stop(); list[Number(b.dataset.stepgo)].go(); }; });
    el.querySelectorAll('[data-stepsay]').forEach(function (b) { b.onclick = function () { var i = Number(b.dataset.stepsay); light(i); say(w('job', { ord: ordinal(i) }) + ' ' + list[i].say, b, { onEnd: function () { light(-9); } }); }; });
    if (auto) start();
  }

  // ------------------------------------------------------------ home ------------------------------------------------------------
  function tiles() {
    var g = groups(), ps = H.placesStatus(), left = ps.filter(function (p) { return !p.done; }).length, out = [];
    out.push({ k: 'arrive', ic: 'in', col: 'green', n: g.arrive.filter(function (b) { return !b.arrived; }).length, say: w('s_arrive', { n: g.arrive.length }), go: function () { open('guests', 'arrive'); } });
    out.push({ k: 'leave', ic: 'out', col: 'orange', n: g.leave.filter(function (b) { return !b.left; }).length, say: w('s_leave', { n: g.leave.length }), go: function () { open('guests', 'leave'); } });
    out.push({ k: 'stay', ic: 'bed', col: 'blue', n: g.stay.length, say: w('s_stay', { n: g.stay.length }), go: function () { open('guests', 'stay'); } });
    out.push({ k: 'photos', ic: 'cam', col: 'teal', n: left, badge: left ? left : '✓', say: left ? w('s_photos', { left: left }) : w('s_photos_ok'), go: function () { H.go('photos'); } });
    out.push({ k: 'tomorrow', ic: 'sun', col: 'purple', n: g.tomorrow.length, say: w('s_tomorrow', { n: g.tomorrow.length }), go: function () { open('guests', 'tomorrow'); } });
    if (acc('money')) out.push({ k: 'money', ic: 'rupee', col: 'gold', n: g.money.length, say: w('s_money', { n: g.money.length }), go: function () { open('guests', 'money'); } });
    if (acc('bills')) out.push({ k: 'bills', ic: 'bill', col: 'indigo', say: w('s_bills'), go: function () { H.go('bills'); } });
    if (acc('calendar')) out.push({ k: 'cal', ic: 'cal', col: 'slate', say: w('s_cal'), go: function () { H.go('cal'); } });
    if (window.StaffAcademy) out.push({ k: 'learn', ic: 'learn', col: 'pink', say: w('s_learn'), go: function () { H.go('learn'); } });
    if (acc('supplies') && window.StaffSupplies && D().supplies) out.push({ k: 'sup', ic: 'box', col: 'brown', say: w('s_sup'), go: function () { H.go('sup'); } });
    out.push({ k: 'issue', ic: 'warn', col: 'red', say: w('s_issue'), go: function () { H.issueForm(); } });
    out.push({ k: 'all', ic: 'list', col: 'gray', say: w('s_all'), go: function () { H.go('today'); } });
    return out;
  }
  var LBL = { arrive: 't_arrive', leave: 't_leave', stay: 't_stay', tomorrow: 't_tomorrow', photos: 't_photos', money: 't_money', bills: 't_bills', cal: 't_cal', learn: 't_learn', sup: 't_sup', issue: 't_issue', all: 't_all' };
  function viewHome(el) {
    var list = tiles(), n = steps().length, prof = window.StaffProfile;
    el.innerHTML = (prof && prof.banner ? prof.banner() : '') +
      '<button type="button" class="st-hero" id="hm-work"><span class="st-hero__ic">' + ic('speaker') + '</span><span class="st-hero__txt"><b>' + esc(w('work_btn')) + '</b><small>' + esc(w('work_sub')) + '</small></span>' +
        '<span class="st-hero__n">' + n + '</span></button>' +
      '<div class="st-tiles">' + list.map(function (x, i) {
        var badge = x.badge != null ? x.badge : x.n;
        return '<div class="st-tile st-tile--' + x.col + '"><button type="button" class="st-tile__go" data-tile="' + i + '"><span class="st-tile__ic">' + ic(x.ic) + '</span><span class="st-tile__lbl">' + esc(w(LBL[x.k])) + '</span>' +
          (badge != null && badge !== 0 ? '<span class="st-tile__n">' + esc(badge) + '</span>' : '') + '</button>' + speakerBtn('data-tilesay="' + i + '"', w(LBL[x.k])) + '</div>';
      }).join('') + '</div>';
    el.querySelector('#hm-work').onclick = function () { H.go('work', true); };
    el.querySelectorAll('[data-tile]').forEach(function (b) { b.onclick = function () { if (V) V.stop(); list[Number(b.dataset.tile)].go(); }; });
    el.querySelectorAll('[data-tilesay]').forEach(function (b) { b.onclick = function () { say(w(LBL[list[Number(b.dataset.tilesay)].k]) + dot() + ' ' + list[Number(b.dataset.tilesay)].say, b); }; });
    if (prof && prof.wire) prof.wire(el);
  }
  function homeSay() { var st = H.staff() || {}; return w('home_say', { name: H.nm(String(st.name || '').split(' ')[0]) }); }

  // ------------------------------------------------------------ one group of guests, or one guest ------------------------------------------------------------
  var SCREEN = { group: 'arrive', id: '' };
  function open(kind, v) { if (kind === 'guest') { SCREEN.id = v; H.go('guest'); } else { SCREEN.group = v; H.go('guests'); } }
  var GT = { arrive: 't_arrive', leave: 't_leave', stay: 't_stay', tomorrow: 't_tomorrow', money: 'g_title_money' };
  function viewGuests(el) {
    var list = groups()[SCREEN.group] || [];
    el.innerHTML = '<section class="st-sec"><div class="st-work__head"><h2>' + esc(w(GT[SCREEN.group] || 't_all')) + ' <small>' + list.length + '</small></h2>' + (list.length ? speakerBtn('id="gs-all"', w('listen_all')) : '') + '</div>' +
      (list.length ? list.map(H.bookingCard).join('') : '<p class="st-empty">' + esc(w('g_none')) + '</p>') + '</section>';
    H.wireCards(el);
    var all = el.querySelector('#gs-all'); if (all) all.onclick = function () { say(list.map(function (b, i) { return { text: bookingSay(b), mark: i }; }), all); };
  }
  function viewGuest(el) {
    var b = (D().bookings || []).filter(function (x) { return x.id === SCREEN.id; })[0];
    if (!b) return H.go('home');
    el.innerHTML = '<section class="st-sec st-one">' + H.bookingCard(b) + '</section>';
    H.wireCards(el);
  }
  function viewSup(el) {
    var S = window.StaffSupplies;
    el.innerHTML = '<section class="st-sec"><h2>' + ic('box') + ' ' + esc(w('t_sup')) + '</h2>' + (S ? S.summary() : '') + '</section>';
    if (S) S.wireSummary(el);
  }
  /** What the header speaker reads on each screen. */
  function screenSay(tab, el) {
    if (tab === 'home') return homeSay();
    if (tab === 'work') return workParts(steps());
    if (tab === 'guest') { var b = (D().bookings || []).filter(function (x) { return x.id === SCREEN.id; })[0]; return b ? bookingSay(b) : ''; }
    if (tab === 'guests') { var l = groups()[SCREEN.group] || []; return [{ text: w(GT[SCREEN.group] || 't_all') + dot() + ' ' + (l.length ? '' : w('g_none')) }].concat(l.map(function (b) { return { text: bookingSay(b) }; })); }
    return V ? V.textOf(el) : '';
  }

  window.StaffHome = {
    init: function (h) { H = h; },
    views: { home: viewHome, work: function (el) { viewWork(el, H.autoplay && H.autoplay()); }, guests: viewGuests, guest: viewGuest, sup: viewSup },
    bookingSay: bookingSay, screenSay: screenSay, icon: ic, w: w, say: say,
  };
})();
