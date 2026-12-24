/**
 * AP Villas staff app · staff manager screens (Hindi first). Shown only when the signed-in login has role "manager"
 * (set by the founder in Founder OS → People & HR → Staff app → Logins). Back end: docs/founder-os/FoStaffManager.gs + FoCameras.gs.
 *   (Hidden for now: only Cameras and Alerts show.) Check (जाँच): today's cleanliness for the manager's villas, cleaning waiting for approval, every photo with the AI's view,
 *                 approve or send back, ask for a correction, mark problems fixed.
 *   Cameras (कैमरे): only the cameras the founder allowed, live (assets/js/cam-player.js). Nothing is recorded.
 * The server checks every step again; this file only draws the screens.
 */
(function () {
  'use strict';
  var I = window.StaffI18n;
  Object.assign(I.T.hi, {
    m_login_title: 'निगरानी टीम लॉगिन', m_login_sub: 'कैमरे और अलर्ट', m_not_mgr: 'यह निगरानी टीम का लॉगिन नहीं है', m_not_mgr_help: '{name} का लॉगिन कैरटेकर का है। निगरानी टीम के लिए मालिक फ़ाउंडर ओएस → People & HR → Staff app → Logins में Role "Surveillance team" चुनें।', m_switch: 'दूसरे लॉगिन से जाएँ', m_tab_clean: 'जाँच', m_tab_cams: 'कैमरे', m_tab_alerts: 'अलर्ट',
    m_title: 'आज की सफ़ाई जाँच', m_score: 'आपके सभी विला का स्कोर', m_ready: 'तैयार', m_waiting: 'मंज़ूरी बाकी', m_fix: 'ठीक करना है', m_missing: 'फोटो बाकी',
    m_to_approve: 'आपकी मंज़ूरी के लिए', m_none_waiting: 'अभी कोई सफ़ाई मंज़ूरी के लिए नहीं है।', m_by: '{name} · {time}', m_rev: 'सुधार {n}',
    m_view: 'फोटो देखें', m_approve: 'मंज़ूर करें', m_correct: 'सुधार माँगें', m_corr_title: 'क्या ठीक करना है?', m_corr_note: 'कैरटेकर को क्या करना है, लिखें',
    m_corr_areas: 'किसकी नई फोटो चाहिए', m_send: 'सुधार के लिए भेजें', m_approved: 'सफ़ाई मंज़ूर कर दी', m_sent_back: 'सुधार के लिए भेज दिया',
    m_all: 'सभी विला', m_today: 'आज मेहमान: {g}', m_tomorrow: 'कल मेहमान: {g}', m_photos: 'आज की फोटो', m_no_photos: 'आज अभी कोई फोटो नहीं ली गई।',
    m_ok: 'ठीक है', m_redo: 'दोबारा', m_redo_note: 'क्या दोबारा साफ़ करना है?', m_items_missing: 'एआई को कमी दिखी', m_problems: 'खुली समस्याएँ', m_fixed: 'ठीक हो गया',
    m_ai_run: 'बची फोटो एआई से जाँचें', m_ai_done: '{n} फोटो जाँची गईं', m_need: '{have}/{need} फोटो', m_week: '7 दिन औसत {n}', m_prep: 'मेहमान की तैयारी', m_prep_left: 'बाकी: {x}',
    rs_guest_ready: 'मेहमान के लिए तैयार', rs_awaiting: 'मंज़ूरी बाकी', rs_correction: 'सुधार चल रहा है', rs_in_progress: 'सफ़ाई चल रही है', rs_pending: 'अभी शुरू नहीं', rs_maintenance: 'मरम्मत ज़रूरी',
    ai_clean: 'एआई: साफ़', ai_not: 'एआई: साफ़ नहीं', ai_unsure: 'एआई: पक्का नहीं', ai_none: 'जाँच बाकी', rv_ok: 'मंज़ूर', rv_redo: 'दोबारा माँगी', fl_dup: 'पहले वाली फोटो', fl_old: 'पुरानी फोटो', fl_room: 'दूसरा कमरा?',
    cam_title: 'कैमरे', cam_none: 'आपके लिए अभी कोई कैमरा चालू नहीं है। मालिक फ़ाउंडर ओएस में चुनेंगे कि आप कौन से कैमरे देखें।', cam_setup: 'कैमरे अभी जुड़े नहीं हैं। मालिक को बताएं।',
    cam_alerts: 'हाल की घटनाएँ (3 दिन)', cam_no_alerts: 'अभी कोई घटना नहीं।', k_motion: 'हलचल', k_ai: 'एआई', k_offline: 'बंद हुआ', k_online: 'फिर चालू', cam_people: '{n} लोग',
    cam_online: 'चालू', cam_offline: 'बंद', cam_enc: 'एन्क्रिप्शन चालू', cam_common: 'कॉमन एरिया', cam_note: 'सिर्फ़ लाइव देखने के लिए। कुछ रिकॉर्ड नहीं होता, और हर बार देखना लॉग में लिखा जाता है।',
    c_loading: 'कैमरा जुड़ रहा है…', c_hd: 'एचडी', c_snap: 'फोटो', c_full: 'पूरी स्क्रीन', c_close: 'बंद करें', c_mute: 'आवाज़ बंद', c_unmute: 'आवाज़ चालू', c_retry: 'फिर कोशिश करें', c_live: 'लाइव',
    c_failed: 'वीडियो नहीं चल पाया। कैमरा बंद हो सकता है या उसका एन्क्रिप्शन चालू है।', c_download: 'फोटो सेव करें',
    e_own: 'अपनी की हुई सफ़ाई को कोई दूसरा मंज़ूर करेगा।', e_note: 'कारण लिखें।', e_encrypted: 'इस कैमरे का वीडियो एन्क्रिप्शन चालू है। मालिक ईज़ीविज़ (EZVIZ) ऐप में इसे बंद करें।', e_offline: 'कैमरा बंद है (बिजली या वाई-फ़ाई नहीं)।', e_setup: 'कैमरे अभी जुड़े नहीं हैं। मालिक को बताएं।',
  });
  Object.assign(I.T.en, {
    m_login_title: 'Surveillance team login', m_login_sub: 'Cameras and alerts', m_not_mgr: 'This is not a surveillance team login', m_not_mgr_help: '{name} is signed in with a caretaker login. For the surveillance team, the owner sets Role to "Surveillance team" in Founder OS → People & HR → Staff app → Logins.', m_switch: 'Sign in with another login', m_tab_clean: 'Check', m_tab_cams: 'Cameras', m_tab_alerts: 'Alerts',
    m_title: "Today's cleanliness check", m_score: 'Score for all your villas', m_ready: 'Ready', m_waiting: 'To approve', m_fix: 'To fix', m_missing: 'Photos missing',
    m_to_approve: 'Waiting for your approval', m_none_waiting: 'No cleaning is waiting for your approval.', m_by: '{name} · {time}', m_rev: 'correction {n}',
    m_view: 'See photos', m_approve: 'Approve', m_correct: 'Ask for a correction', m_corr_title: 'What needs fixing?', m_corr_note: 'Write what the caretaker should do',
    m_corr_areas: 'New photos needed of', m_send: 'Send for correction', m_approved: 'Cleaning approved', m_sent_back: 'Sent back for a correction',
    m_all: 'All villas', m_today: 'Guest today: {g}', m_tomorrow: 'Guest tomorrow: {g}', m_photos: "Today's photos", m_no_photos: 'No photos taken here yet today.',
    m_ok: 'OK', m_redo: 'Redo', m_redo_note: 'What should be cleaned again?', m_items_missing: 'The AI saw missing', m_problems: 'Open problems', m_fixed: 'Fixed',
    m_ai_run: 'Check the rest with AI', m_ai_done: '{n} photo(s) checked', m_need: '{have}/{need} photos', m_week: '7-day average {n}', m_prep: 'Guest preparation', m_prep_left: 'Left: {x}',
    rs_guest_ready: 'Guest-ready', rs_awaiting: 'Waiting for approval', rs_correction: 'Correction under way', rs_in_progress: 'Cleaning under way', rs_pending: 'Not started', rs_maintenance: 'Repair needed',
    ai_clean: 'AI: clean', ai_not: 'AI: not clean', ai_unsure: 'AI: unsure', ai_none: 'not checked', rv_ok: 'approved', rv_redo: 'redo asked', fl_dup: 'repeated photo', fl_old: 'old photo', fl_room: 'other room?',
    cam_title: 'Cameras', cam_none: 'No camera is turned on for you yet. The owner chooses your cameras in Founder OS.', cam_setup: 'The cameras are not connected yet. Please tell the owner.',
    cam_alerts: 'Recent events (3 days)', cam_no_alerts: 'No events yet.', k_motion: 'Movement', k_ai: 'AI', k_offline: 'Went offline', k_online: 'Back online', cam_people: '{n} people',
    cam_online: 'online', cam_offline: 'offline', cam_enc: 'encryption on', cam_common: 'Common area', cam_note: 'Live view only. Nothing is recorded, and every view is logged.',
    c_loading: 'Connecting to the camera…', c_hd: 'HD', c_snap: 'Photo', c_full: 'Full screen', c_close: 'Close', c_mute: 'Sound off', c_unmute: 'Sound on', c_retry: 'Try again', c_live: 'LIVE',
    c_failed: 'The video could not be played. The camera may be offline, or its video encryption is on.', c_download: 'Save photo',
    e_own: 'Another person approves your own cleaning.', e_note: 'Write the reason.', e_encrypted: 'Video encryption is on for this camera. The owner can turn it off in the EZVIZ app.', e_offline: 'The camera is offline (no power or Wi-Fi).', e_setup: 'The cameras are not connected yet. Please tell the owner.',
  });

  var C, M = { board: null, at: 0, thumbs: {}, cams: null, camsAt: 0 };
  var AREAS = ['room', 'bathroom', 'kitchen'];
  function t(k, o) { return C.t(k, o); }
  function esc(s) { return C.esc(s); }
  function scoreCls(n) { return n >= 85 ? 'ok' : n >= 60 ? 'warn' : 'bad'; }
  function hm(ts) { return C.hm(ts); }
  function missTxt(list) { return (list || []).map(function (x) { return C.S.lang === 'en' ? x : String(x).replace(/^(\d+) (room|bathroom|kitchen)s?$/, function (m, n, a) { return n + ' ' + t('a_' + a); }); }).join(', '); }
  function itemsTxt(pr) { return C.S.lang === 'en' || !pr.items_missing_keys ? (pr.items_missing || []).join(', ') : pr.items_missing_keys.map(function (k) { return t('chk_' + k); }).join(', '); }
  function nmx(s) { return C.nm ? C.nm(s) : (s == null ? '' : String(s)); }
  function nm(p) { return C.S.lang === 'en' ? p.note_en : (p.note_hi || p.note_en); }

  function load(force) {
    if (!force && M.board && Date.now() - M.at < 60000) return Promise.resolve(M.board);
    return C.api('f.st.mgr.board').then(function (j) { if (!j.ok) throw j; M.board = j; M.at = Date.now(); return j; });
  }
  function ring(score) {
    var r = 46, c = 2 * Math.PI * r, off = c * (1 - Math.max(0, Math.min(100, score)) / 100);
    return '<svg class="mg-ring mg-ring--' + scoreCls(score) + '" viewBox="0 0 108 108" aria-hidden="true"><circle cx="54" cy="54" r="' + r + '" class="mg-ring__bg"/><circle cx="54" cy="54" r="' + r + '" class="mg-ring__fg" style="stroke-dasharray:' + c.toFixed(1) + ';--off:' + off.toFixed(1) + '"/></svg><b class="mg-ring__n">' + score + '<small>/100</small></b>';
  }
  function readyOf(key) { return (M.board.readiness || []).filter(function (r) { return r.key === key; })[0] || { status: 'pending' }; }
  function placeName(key) { var p = M.board.places.filter(function (x) { return x.key === key; })[0]; return nmx(p ? p.name : key); }

  // ------------------------------------------------------------ Check (जाँच) ------------------------------------------------------------
  function viewClean(el) {
    if (!M.board) el.innerHTML = '<div class="st-loading"><div class="st-spin"></div></div>';
    load(false).then(function () { drawClean(el); }, function (j) { el.innerHTML = '<div class="st-loading"><p>' + esc(C.errText(j)) + '</p><button class="st-btn st-btn--primary" id="mg-retry">' + esc(t('refresh')) + '</button></div>'; C.$('#mg-retry').onclick = function () { viewClean(el); }; });
  }
  function drawClean(el) {
    var b = M.board, rv = b.review, rd = b.readiness || [];
    var waiting = (b.inspections || []).filter(function (x) { return x.status === 'submitted'; });
    var ready = rd.filter(function (r) { return r.status === 'guest_ready'; }).length, fix = rd.filter(function (r) { return r.status === 'correction' || r.status === 'maintenance'; }).length;
    var missing = rv.places.filter(function (p) { return p.missing.length; }).length;
    var places = rv.places.slice().sort(function (a, c) { return (c.arrival.length - a.arrival.length) || (a.score - c.score); });
    el.innerHTML = '<section class="st-sec mg"><h2>' + esc(t('m_title')) + '</h2>' +
      '<div class="mg-hero"><div class="mg-ring__box">' + ring(rv.score) + '</div><div class="mg-hero__txt"><b>' + esc(t('m_score')) + '</b>' +
        '<div class="mg-kpis">' + kpi(ready + '/' + rd.length, t('m_ready'), 'ok') + kpi(waiting.length, t('m_waiting'), waiting.length ? 'warn' : '') + kpi(fix, t('m_fix'), fix ? 'bad' : '') + kpi(missing, t('m_missing'), missing ? 'warn' : '') + '</div>' +
        (b.ai ? '<button class="st-btn st-btn--soft mg-ai" id="mg-ai">' + C.icon('refresh') + esc(t('m_ai_run')) + '</button>' : '') + '</div></div>' +
      '<h2 class="mg-h">' + esc(t('m_to_approve')) + (waiting.length ? ' <small>' + waiting.length + '</small>' : '') + '</h2>' +
      (waiting.length ? waiting.map(inspCard).join('') : '<p class="st-empty">' + esc(t('m_none_waiting')) + '</p>') +
      ((rv.prep || []).length ? '<h2 class="mg-h">' + esc(t('m_prep')) + '</h2>' + rv.prep.map(function (x) { return '<div class="st-card mg-prep"><b>' + esc(nmx(x.place)) + '</b> · ' + esc(nmx(x.guest || '')) + ' · ' + esc(C.dm(x.checkin)) + '<div class="mg-bar"><i style="width:' + (x.total ? Math.round(100 * x.done / x.total) : 0) + '%"></i></div><span class="st-muted st-small">' + x.done + '/' + x.total + (x.left.length ? ' · ' + esc(t('m_prep_left', { x: (C.S.lang === 'en' ? x.left : (x.left_hi || x.left)).slice(0, 4).join(', ') })) : '') + '</span></div>'; }).join('') : '') +
      '<h2 class="mg-h">' + esc(t('m_all')) + '</h2>' + places.map(placeCard).join('') +
      ((b.issues || []).length ? '<h2 class="mg-h">' + esc(t('m_problems')) + ' <small>' + b.issues.length + '</small></h2>' + b.issues.map(issueRow).join('') : '') + '</section>';
    wire(el);
  }
  function kpi(n, label, cls) { return '<div class="mg-kpi' + (cls ? ' ' + cls : '') + '"><b>' + esc(n) + '</b><span>' + esc(label) + '</span></div>'; }
  function inspCard(x) {
    return '<article class="st-card mg-insp" style="--d:' + 0 + '"><div class="st-bk__top"><div><h3>' + esc(placeName(x.place)) + '</h3><div class="st-muted st-small">' + esc(t('m_by', { name: x.submitted_by || '', time: hm(x.submitted_at) })) + (x.revision > 1 ? ' · ' + esc(t('m_rev', { n: x.revision - 1 })) : '') + '</div></div>' +
      '<div class="st-score__n ' + scoreCls(x.score) + ' mg-mini">' + esc(x.score) + '</div></div>' +
      (x.checklist ? '<div class="st-muted st-small">✓ ' + esc(x.checklist) + '</div>' : '') + (x.summary ? '<p class="mg-sum">' + esc(C.S.lang === 'en' ? x.summary : (x.summary_hi || x.summary)) + '</p>' : '') +
      '<div class="mg-act"><button class="st-btn" data-place="' + esc(x.place) + '">' + C.icon('cam') + esc(t('m_view')) + '</button><button class="st-btn st-btn--danger" data-corr="' + esc(x.insp_id) + '">' + esc(t('m_correct')) + '</button><button class="st-btn st-btn--primary" data-appr="' + esc(x.insp_id) + '">' + C.icon('check') + esc(t('m_approve')) + '</button></div></article>';
  }
  function placeCard(p) {
    var r = readyOf(p.key), arr = p.arrival.map(function (a) { var k = a.split(': '); return t(k[0] === 'today' ? 'm_today' : 'm_tomorrow', { g: nmx(k.slice(1).join(': ')) }); });
    return '<button type="button" class="st-card mg-place" data-place="' + esc(p.key) + '"><span class="st-score__n ' + scoreCls(p.score) + ' mg-mini">' + p.score + '</span><span class="mg-place__txt"><b>' + esc(nmx(p.name)) + '</b>' +
      '<span class="st-ready st-ready--' + esc(r.status) + '">' + esc(t('rs_' + r.status)) + '</span>' +
      (arr.length ? '<span class="st-warnline">' + esc(arr.join(' · ')) + '</span>' : '') +
      '<span class="st-muted st-small">' + esc(t('m_need', { have: p.have, need: p.need })) + (p.missing.length ? ' · ' + esc(t('m_missing')) + ': ' + esc(missTxt(p.missing)) : '') + (p.issues.length ? ' · ' + esc(t('m_fix')) + ': ' + p.issues.length : '') + (p.week !== '' && p.week != null ? ' · ' + esc(t('m_week', { n: p.week })) : '') + '</span></span><span class="mg-chev" aria-hidden="true">›</span></button>';
  }
  function issueRow(x) {
    return '<div class="st-card mg-issue"><div><b>' + esc(placeName(x.place)) + '</b> <span class="st-pill st-pill--' + (x.severity === 'critical' || x.severity === 'high' ? 'bad' : 'warn') + '">' + esc(t('sev_' + x.severity)) + '</span><div>' + esc(x.text) + '</div><span class="st-muted st-small">' + esc(x.by || '') + ' · ' + esc(C.dm(x.date)) + '</span></div><button class="st-btn" data-fixed="' + esc(x.issue_id) + '">' + C.icon('check') + esc(t('m_fixed')) + '</button></div>';
  }
  function wire(el) {
    C.$$('[data-place]', el).forEach(function (b) { b.onclick = function () { placeSheet(b.dataset.place); }; });
    C.$$('[data-appr]', el).forEach(function (b) { b.onclick = function () { decide(b.dataset.appr, 'approve', '', [], b); }; });
    C.$$('[data-corr]', el).forEach(function (b) { b.onclick = function () { corrSheet(b.dataset.corr); }; });
    C.$$('[data-fixed]', el).forEach(function (b) { b.onclick = function () { b.disabled = true; C.api('f.st.mgr.issue', { issue_id: b.dataset.fixed, status: 'fixed' }).then(function (j) { b.disabled = false; if (!j.ok) return C.toast(C.errText(j), true); M.board.issues = M.board.issues.filter(function (x) { return x.issue_id !== b.dataset.fixed; }); refresh(); }); }; });
    var ai = C.$('#mg-ai', el); if (ai) ai.onclick = function () { ai.disabled = true; C.api('f.st.mgr.recheck').then(function (j) { ai.disabled = false; if (!j.ok) return C.toast(C.errText(j), true); if (j.board) { M.board = j.board; M.at = Date.now(); } C.toast(t('m_ai_done', { n: j.rechecked || 0 })); refresh(); }); };
  }
  function refresh() { if (C.S.tab === 'clean') C.render(); }
  function decide(id, decision, note, areas, btn) {
    if (btn) btn.disabled = true;
    return C.api('f.st.mgr.inspect', { insp_id: id, decision: decision, note: note, areas: areas }).then(function (j) {
      if (btn) btn.disabled = false;
      if (!j.ok) { C.toast(C.errText(j), true); return false; }
      C.toast(t(decision === 'approve' ? 'm_approved' : 'm_sent_back'));
      return load(true).then(function () { refresh(); return true; });
    });
  }
  function corrSheet(id) {
    var x = M.board.inspections.filter(function (i) { return i.insp_id === id; })[0], areas = [];
    var p = C.sheet('<h2>' + esc(t('m_corr_title')) + '</h2><p class="st-muted">' + esc(placeName(x.place)) + '</p>' +
      '<label class="st-field">' + esc(t('m_corr_note')) + '<textarea id="mg-n" rows="3" maxlength="300"></textarea></label>' +
      '<div class="st-field">' + esc(t('m_corr_areas')) + '<div class="st-chips">' + AREAS.map(function (a) { return '<button type="button" class="st-chip" data-ar="' + a + '" aria-pressed="false">' + esc(t('a_' + a)) + '</button>'; }).join('') + '</div></div>' +
      '<div class="st-err" id="mg-e" role="alert"></div><button class="st-btn st-btn--primary st-btn--big" id="mg-go">' + esc(t('m_send')) + '</button>');
    C.$$('[data-ar]', p).forEach(function (b) { b.onclick = function () { var a = b.dataset.ar, i = areas.indexOf(a); if (i >= 0) areas.splice(i, 1); else areas.push(a); b.setAttribute('aria-pressed', i < 0); }; });
    C.$('#mg-go', p).onclick = function () {
      var n = C.$('#mg-n', p).value.trim(); if (!n) { C.$('#mg-e', p).textContent = t('e_note'); return; }
      decide(id, 'correction', n, areas, this).then(function (ok) { if (ok) C.close(p); });
    };
  }
  /** One villa: today's photos (fetched one by one from the private folder), AI notes, approve or redo each photo. */
  function placeSheet(key) {
    var b = M.board, pr = b.review.places.filter(function (x) { return x.key === key; })[0] || { name: placeName(key), issues: [], items_missing: [], missing: [] };
    var ph = (b.photos || []).filter(function (x) { return x.place === key; }).sort(function (a, c) { return a.taken_at < c.taken_at ? 1 : -1; });
    var insp = (b.inspections || []).filter(function (x) { return x.place === key && x.status === 'submitted'; })[0];
    var p = C.sheet('<h2>' + esc(nmx(pr.name)) + '</h2><span class="st-ready st-ready--' + esc(readyOf(key).status) + '">' + esc(t('rs_' + readyOf(key).status)) + '</span>' +
      ((pr.items_missing || []).length ? '<div class="st-warnline">' + esc(t('m_items_missing')) + ': ' + esc(itemsTxt(pr)) + '</div>' : '') +
      (pr.missing.length ? '<div class="st-warnline">' + esc(t('m_missing')) + ': ' + esc(missTxt(pr.missing)) + '</div>' : '') +
      '<h3 class="mg-h3">' + esc(t('m_photos')) + ' <small>' + ph.length + '</small></h3>' +
      (ph.length ? '<div class="mg-photos">' + ph.map(photoCard).join('') + '</div>' : '<p class="st-empty">' + esc(t('m_no_photos')) + '</p>') +
      (insp ? '<div class="mg-act mg-act--sheet"><button class="st-btn st-btn--danger" data-corr2="' + esc(insp.insp_id) + '">' + esc(t('m_correct')) + '</button><button class="st-btn st-btn--primary" data-appr2="' + esc(insp.insp_id) + '">' + C.icon('check') + esc(t('m_approve')) + '</button></div>' : ''), 'st-sheet--full');
    ph.forEach(function (x) { thumb(x.photo_id, C.$('[data-img="' + x.photo_id + '"]', p)); });
    C.$$('[data-rv]', p).forEach(function (btn) { btn.onclick = function () { review(btn.dataset.id, btn.dataset.rv, btn, p); }; });
    C.$$('[data-zoom]', p).forEach(function (im) { im.onclick = function () { var s = M.thumbs[im.dataset.zoom]; if (s) C.sheet('<img class="mg-zoom" alt="" src="' + s + '">', 'st-sheet--full'); }; });
    var a2 = C.$('[data-appr2]', p); if (a2) a2.onclick = function () { decide(a2.dataset.appr2, 'approve', '', [], a2).then(function (ok) { if (ok) C.close(p); }); };
    var c2 = C.$('[data-corr2]', p); if (c2) c2.onclick = function () { C.close(p); corrSheet(c2.dataset.corr2); };
  }
  function verdict(x) {
    if (x.review === 'ok') return ['ok', t('rv_ok')]; if (x.review === 'redo') return ['bad', t('rv_redo')];
    return x.clean === 'clean' ? ['ok', t('ai_clean') + (x.score !== '' ? ' ' + x.score : '')] : x.clean === 'not_clean' ? ['bad', t('ai_not')] : x.clean === 'unsure' ? ['warn', t('ai_unsure')] : ['muted', t('ai_none')];
  }
  function photoCard(x) {
    var v = verdict(x), fl = String(x.flags || ''), flags = (/dup/.test(fl) ? [t('fl_dup')] : []).concat(/old/.test(fl) ? [t('fl_old')] : []).concat(/other_room/.test(fl) ? [t('fl_room')] : []);
    return '<figure class="mg-photo" data-pid="' + esc(x.photo_id) + '"><div class="mg-photo__img" data-img="' + esc(x.photo_id) + '" data-zoom="' + esc(x.photo_id) + '"><span class="st-spin"></span></div><figcaption>' +
      '<b>' + esc(t('a_' + (x.area || 'other'))) + '</b> <span class="st-pill st-pill--' + v[0] + '">' + esc(v[1]) + '</span>' + (flags.length ? ' <span class="st-pill st-pill--warn">' + esc(flags.join(', ')) + '</span>' : '') +
      (nm(x) ? '<div class="st-note">' + esc(nm(x)) + '</div>' : '') + (x.review_note ? '<div class="st-note">' + esc(x.review_note) + '</div>' : '') +
      '<span class="st-muted st-small">' + esc(hm(x.taken_at)) + (x.taken_by ? ' · ' + esc(String(x.taken_by).replace(/^staff:\d+\s*/, '')) : '') + (x.reviewed_by ? ' · ✓ ' + esc(x.reviewed_by) : '') + '</span>' +
      '<div class="mg-photo__act"><button class="st-btn" data-rv="redo" data-id="' + esc(x.photo_id) + '">' + esc(t('m_redo')) + '</button><button class="st-btn st-btn--primary" data-rv="ok" data-id="' + esc(x.photo_id) + '">' + C.icon('check') + esc(t('m_ok')) + '</button></div></figcaption></figure>';
  }
  function thumb(id, box) {
    if (!box) return;
    var paint = function (s) { box.innerHTML = '<img alt="" src="' + s + '">'; };
    if (M.thumbs[id]) return paint(M.thumbs[id]);
    C.api('f.st.mgr.img', { photo_id: id }).then(function (j) { if (j.ok && j.image) { M.thumbs[id] = j.image; paint(j.image); } else box.innerHTML = C.icon('cam'); });
  }
  function review(id, what, btn, sheetEl) {
    var go = function (note) {
      btn.disabled = true;
      C.api('f.st.mgr.photo', { photo_id: id, review: what, note: note || '' }).then(function (j) {
        btn.disabled = false; if (!j.ok) return C.toast(C.errText(j), true);
        M.board.photos = M.board.photos.map(function (x) { return x.photo_id === id ? Object.assign(x, j.photo, { reviewed_by: (C.S.staff && C.S.staff.name) || '' }) : x; });
        var fig = C.$('[data-pid="' + id + '"]', sheetEl); if (fig) { var tmp = document.createElement('div'); tmp.innerHTML = photoCard(M.board.photos.filter(function (x) { return x.photo_id === id; })[0]); fig.replaceWith(tmp.firstChild); thumb(id, C.$('[data-img="' + id + '"]', sheetEl)); C.$$('[data-pid="' + id + '"] [data-rv]', sheetEl).forEach(function (b2) { b2.onclick = function () { review(b2.dataset.id, b2.dataset.rv, b2, sheetEl); }; }); }
        M.at = 0;   // the board's scores change: reload when the sheet closes
      });
    };
    if (what !== 'redo') return go('');
    var q = C.sheet('<h2>' + esc(t('m_redo_note')) + '</h2><label class="st-field"><textarea id="mg-rn" rows="3" maxlength="200"></textarea></label><div class="st-err" id="mg-re" role="alert"></div><button class="st-btn st-btn--primary st-btn--big" id="mg-rgo">' + esc(t('m_redo')) + '</button>');
    C.$('#mg-rgo', q).onclick = function () { var n = C.$('#mg-rn', q).value.trim(); if (!n) { C.$('#mg-re', q).textContent = t('e_note'); return; } C.close(q); go(n); };
  }

  // ------------------------------------------------------------ Cameras (कैमरे) ------------------------------------------------------------
  function viewCams(el) {
    el.innerHTML = '<section class="st-sec"><h2>' + esc(t('cam_title')) + '</h2><div class="st-loading"><div class="st-spin"></div></div></section>';
    var get = M.cams && Date.now() - M.camsAt < 120000 ? Promise.resolve(M.cams) : C.api('f.st.cam.list').then(function (j) { if (!j.ok) throw j; M.cams = j; M.camsAt = Date.now(); return j; });
    get.then(function (d) {
      var sec = C.$('.st-sec', el);
      if (!d.ready) { sec.innerHTML = '<h2>' + esc(t('cam_title')) + '</h2><p class="st-empty">' + esc(t('cam_setup')) + '</p>'; return; }
      if (!d.cameras.length) { sec.innerHTML = '<h2>' + esc(t('cam_title')) + '</h2><p class="st-empty">' + esc(d.error || t('cam_none')) + '</p>'; return; }
      sec.innerHTML = '<h2>' + esc(t('cam_title')) + ' <small>' + d.cameras.length + '</small></h2><p class="st-muted st-small">' + esc(t('cam_note')) + '</p><div class="mg-cams">' + d.cameras.map(function (c, i) {
        return '<button type="button" class="mg-cam" data-cam="' + esc(c.id) + '" style="--i:' + i + '"><span class="mg-cam__shot">' + C.icon('cam') + (c.online ? '<span class="mg-cam__play"><i></i></span>' : '') +
          '<span class="mg-cam__dot' + (c.online ? '' : ' off') + '"><i></i>' + esc(t(c.online ? 'cam_online' : 'cam_offline')) + '</span></span><span class="mg-cam__meta"><b>' + esc(nmx(c.name)) + '</b><span>' + esc(c.villa_name || t('cam_common')) + (c.encrypted ? ' · ' + esc(t('cam_enc')) : '') + '</span></span></button>';
      }).join('') + '</div>';
      C.$$('[data-cam]', sec).forEach(function (b) { b.onclick = function () { var c = d.cameras.filter(function (x) { return x.id === b.dataset.cam; })[0]; watch(c); }; });
    }, function (j) { C.$('.st-sec', el).innerHTML = '<h2>' + esc(t('cam_title')) + '</h2><p class="st-empty">' + esc(C.errText(j)) + '</p>'; });
  }
  /** Alerts (अलर्ट): what the cameras saw in the last 3 days (movement, AI look, offline / back online), only for the manager's cameras. */
  function viewAlerts(el) {
    el.innerHTML = '<section class="st-sec"><h2>' + esc(t('cam_alerts')) + '</h2><div id="mg-log"><div class="st-spin"></div></div></section>';
    C.api('f.st.cam.log').then(function (j) {
      var box = C.$('#mg-log', el); if (!box) return;
      if (!j.ok) { box.innerHTML = '<p class="st-empty">' + esc(C.errText(j)) + '</p>'; return; }
      var log = j.log || [];
      box.innerHTML = log.length ? log.slice(0, 60).map(function (x) {
          var sev = x.severity === 'high' ? 'bad' : x.severity === 'medium' ? 'warn' : x.kind === 'online' ? 'ok' : 'muted';
          return '<div class="st-card mg-ev"><span class="st-pill st-pill--' + sev + '">' + esc(t('k_' + x.kind)) + '</span><div><b>' + esc(nmx(x.cam_name)) + '</b> <span class="st-muted st-small">' + esc(C.dm(x.ts) + ' ' + hm(x.ts)) + '</span><div>' + esc(C.S.lang === 'en' ? x.text_en : (x.text_hi || x.text_en)) + '</div></div></div>';
        }).join('') : '<p class="st-empty">' + esc(t('cam_no_alerts')) + '</p>';
    });
  }
  function watch(c) {
    if (!window.ApCam) return C.toast(t('e_generic'), true);
    var L = {}; ['loading', 'hd', 'snap', 'full', 'close', 'mute', 'unmute', 'retry', 'live', 'failed', 'download'].forEach(function (k) { L[k] = t('c_' + k); });
    var err = function (j) { if (j && j.ok === false) j.error = C.errText(j); return j; };
    window.ApCam.open({ title: nmx(c.name), sub: nmx(c.villa_name) || t('cam_common'), L: L,
      live: function (hd) { return C.api('f.st.cam.live', { id: c.id, hd: hd }).then(err); },
      snap: function () { return C.api('f.st.cam.snap', { id: c.id }).then(err); } });
  }

  window.StaffManager = {
    // For now (founder's choice, 24 Dec) the manager sees only surveillance: Cameras and Alerts. The cleanliness Check screens stay
    // in this file and come back by putting ['clean', 'check', 'm_tab_clean'] into tabs again.
    tabs: [['cams', 'cam', 'm_tab_cams'], ['alerts', 'bell', 'm_tab_alerts']],
    home: 'cams',
    init: function (ctx) { C = ctx; },
    views: { clean: function (el) { viewClean(el); }, cams: function (el) { viewCams(el); }, alerts: function (el) { viewAlerts(el); } },
    badge: function (tab) { if (tab !== 'clean' || !M.board) return 0; return (M.board.inspections || []).filter(function (x) { return x.status === 'submitted'; }).length; },
    reset: function () { M.board = null; M.cams = null; M.thumbs = {}; },
    prefetch: function () {},
  };
})();
