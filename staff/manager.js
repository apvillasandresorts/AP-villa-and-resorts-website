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
    m_login_title: 'मुख्य निगरानी अधिकारी लॉगिन', m_login_sub: 'कैमरे और अलर्ट', m_not_mgr: 'यह मुख्य निगरानी अधिकारी का लॉगिन नहीं है', m_not_mgr_help: '{name} का लॉगिन कैरटेकर का है। मुख्य निगरानी अधिकारी के लिए मालिक फ़ाउंडर ओएस → People & HR → Staff app → Logins में Role "Chief Surveillance Officer" चुनें।', m_switch: 'दूसरे लॉगिन से जाएँ', m_tab_clean: 'जाँच', m_tab_cams: 'कैमरे', m_tab_alerts: 'अलर्ट',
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
    cam_alerts: 'हाल की घटनाएँ', cam_no_alerts: 'अभी कोई घटना नहीं।', k_motion: 'हलचल', k_ai: 'एआई', k_offline: 'बंद हुआ', k_online: 'फिर चालू', cam_people: '{n} लोग',
    cam_online: 'चालू', cam_offline: 'बंद', cam_enc: 'एन्क्रिप्शन चालू', cam_common: 'कॉमन एरिया', cam_note: 'सिर्फ़ लाइव देखने के लिए। कुछ रिकॉर्ड नहीं होता, और हर बार देखना लॉग में लिखा जाता है।',
    c_loading: 'कैमरा जुड़ रहा है…', c_hd: 'एचडी', c_snap: 'फोटो', c_full: 'पूरी स्क्रीन', c_close: 'बंद करें', c_mute: 'आवाज़ बंद', c_unmute: 'आवाज़ चालू', c_retry: 'फिर कोशिश करें', c_live: 'लाइव',
    c_failed: 'वीडियो नहीं चल पाया। कैमरा बंद हो सकता है या उसका एन्क्रिप्शन चालू है।', c_download: 'फोटो सेव करें',
    m_not_staff: 'यह स्टाफ (ऑपरेशन) का लॉगिन नहीं है', m_not_staff_help: '{name} का लॉगिन मुख्य निगरानी अधिकारी का है, सिर्फ़ कैमरे और अलर्ट के लिए। कैमरे के दरवाज़े से खोलें।', m_go_cams: 'कैमरे और अलर्ट खोलें',
    s_alerts: 'अलर्ट', sum_motion: 'हलचल (24 घं.)', sum_night: 'रात में', sum_ai: 'एआई चिंता', sum_open: 'जाँच बाकी', sum_online: 'कैमरे चालू',
    f_all: 'सभी', f_open: 'जाँच बाकी', f_motion: 'हलचल', f_ai: 'एआई', f_report: 'रिपोर्ट', f_offline: 'बंद / चालू', d_3: '3 दिन', d_7: '7 दिन', k_report: 'रिपोर्ट', f_none: 'इस फ़िल्टर में कुछ नहीं।',
    ack_btn: 'जाँच लिया', ack_title: 'यह अलर्ट जाँच लिया?', ack_note: 'नोट (ज़रूरी नहीं), जैसे: मेहमान की गाड़ी थी', ack_done: 'जाँच लिया गया', ack_by: '✓ {name} ने जाँचा · {time}',
    rep_btn: 'कुछ दिखा? रिपोर्ट करें', rep_title: 'कैमरे पर क्या दिखा?', rep_cam: 'कैमरा', rep_text: 'क्या दिखा, लिखें', rep_sev: 'कितना ज़रूरी?', sev_low: 'सामान्य', sev_medium: 'ध्यान दें', sev_high: 'तुरंत',
    rep_send: 'मालिक को भेजें', rep_done: 'रिपोर्ट मालिक को भेज दी गई',
    ai_btn: 'एआई से देखें', ai_busy: 'एआई देख रहा है…', ai_none: 'कुछ गड़बड़ नहीं दिखी', ai_people: '{n} लोग', ai_vehicles: '{n} गाड़ियाँ', gate_open: 'गेट खुला', gate_closed: 'गेट बंद',
    ai_privacy: 'एआई सिर्फ़ लोग और गाड़ियाँ गिनता है, किसी को पहचानता नहीं।', photos_btn: 'सभी कैमरों की ताज़ा फोटो', photos_busy: 'फोटो आ रही हैं…',
    c_stills: 'फोटो व्यू', c_stills_on: 'हर कुछ सेकंड में नई फोटो', c_turn: 'घुमाएँ', c_noptz: 'यह कैमरा घूम या ज़ूम नहीं कर सकता।', c_ai: 'एआई से देखें',
    e_wait: 'एआई ने अभी इस कैमरे को देखा है। 3 मिनट बाद फिर कोशिश करें।', e_no_ptz: 'यह कैमरा घूम या ज़ूम नहीं कर सकता।',
    e_own: 'अपनी की हुई सफ़ाई को कोई दूसरा मंज़ूर करेगा।', e_note: 'कारण लिखें।', e_encrypted: 'इस कैमरे का वीडियो एन्क्रिप्शन चालू है। मालिक ईज़ीविज़ (EZVIZ) ऐप में इसे बंद करें।', e_offline: 'कैमरा बंद है (बिजली या वाई-फ़ाई नहीं)।', e_setup: 'कैमरे अभी जुड़े नहीं हैं। मालिक को बताएं।',
  });
  Object.assign(I.T.en, {
    m_login_title: 'Chief Surveillance Officer login', m_login_sub: 'Cameras and alerts', m_not_mgr: 'This is not a Chief Surveillance Officer login', m_not_mgr_help: '{name} is signed in with a caretaker login. For the Chief Surveillance Officer, the owner sets Role to "Chief Surveillance Officer" in Founder OS → People & HR → Staff app → Logins.', m_switch: 'Sign in with another login', m_tab_clean: 'Check', m_tab_cams: 'Cameras', m_tab_alerts: 'Alerts',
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
    cam_alerts: 'Recent events', cam_no_alerts: 'No events yet.', k_motion: 'Movement', k_ai: 'AI', k_offline: 'Went offline', k_online: 'Back online', cam_people: '{n} people',
    cam_online: 'online', cam_offline: 'offline', cam_enc: 'encryption on', cam_common: 'Common area', cam_note: 'Live view only. Nothing is recorded, and every view is logged.',
    c_loading: 'Connecting to the camera…', c_hd: 'HD', c_snap: 'Photo', c_full: 'Full screen', c_close: 'Close', c_mute: 'Sound off', c_unmute: 'Sound on', c_retry: 'Try again', c_live: 'LIVE',
    c_failed: 'The video could not be played. The camera may be offline, or its video encryption is on.', c_download: 'Save photo',
    m_not_staff: 'This is not a staff (operations) login', m_not_staff_help: '{name} is a Chief Surveillance Officer login, for cameras and alerts only. Please open it from the Chief Surveillance Officer door.', m_go_cams: 'Open cameras and alerts',
    s_alerts: 'Alerts', sum_motion: 'Movement (24 h)', sum_night: 'At night', sum_ai: 'AI concerns', sum_open: 'Not checked', sum_online: 'Cameras on',
    f_all: 'All', f_open: 'Not checked', f_motion: 'Movement', f_ai: 'AI', f_report: 'Reports', f_offline: 'Offline', d_3: '3 days', d_7: '7 days', k_report: 'Report', f_none: 'Nothing here for this filter.',
    ack_btn: 'Mark checked', ack_title: 'Mark this alert checked', ack_note: 'Note (optional), for example: guest car', ack_done: 'Marked checked', ack_by: '✓ Checked by {name} · {time}',
    rep_btn: 'Report something', rep_title: 'What did you see on a camera?', rep_cam: 'Camera', rep_text: 'Write what you saw', rep_sev: 'How urgent?', sev_low: 'Normal', sev_medium: 'Needs a look', sev_high: 'Urgent',
    rep_send: 'Send to the owner', rep_done: 'Report sent to the owner',
    ai_btn: 'AI look', ai_busy: 'The AI is looking…', ai_none: 'Nothing needs attention', ai_people: '{n} people', ai_vehicles: '{n} vehicles', gate_open: 'gate open', gate_closed: 'gate closed',
    ai_privacy: 'The AI only counts people and vehicles. It never identifies anyone.', photos_btn: 'Fresh photos from all cameras', photos_busy: 'Getting photos…',
    c_stills: 'Photo view', c_stills_on: 'A new photo every few seconds', c_turn: 'Turn', c_noptz: 'This camera cannot turn or zoom.', c_ai: 'AI look',
    e_wait: 'The AI looked at this camera a moment ago. Try again in 3 minutes.', e_no_ptz: 'This camera cannot turn or zoom.',
    e_own: 'Another person approves your own cleaning.', e_note: 'Write the reason.', e_encrypted: 'Video encryption is on for this camera. The owner can turn it off in the EZVIZ app.', e_offline: 'The camera is offline (no power or Wi-Fi).', e_setup: 'The cameras are not connected yet. Please tell the owner.',
  });
  Object.assign(I.T.hi, {
    inc_soon: 'घटनाएँ जल्द यहाँ दिखेंगी (सर्वर अपडेट बाकी है)।', m_tab_inc: 'घटनाएँ', inc_title: 'घटनाएँ (इंसिडेंट)', inc_open: 'खुली', inc_closed: 'बंद', inc_none: 'अभी कोई खुली घटना नहीं। सब ठीक है।', inc_none_closed: 'कोई बंद घटना नहीं।',
    p_critical: 'बहुत ज़रूरी', p_high: 'ज़रूरी', p_medium: 'ध्यान दें', p_low: 'सामान्य', s_new: 'नई', s_acknowledged: 'देख ली', s_investigating: 'जाँच चल रही', s_resolved: 'हल हो गई', s_false_positive: 'गलत अलर्ट',
    inc_ack: 'देख ली', inc_inv: 'जाँच शुरू', inc_res: 'हल हो गई', inc_fp: 'गलत अलर्ट', inc_photo: 'उस समय की फोटो', inc_rec: 'रिकॉर्डिंग', inc_seen: '{n} बार दिखा', inc_with: '{name} देख रहे हैं',
    inc_note_title: 'क्या मिला? लिखें', inc_note: 'नोट, जैसे: मेहमान की गाड़ी थी', inc_need_note: 'बहुत ज़रूरी घटना बंद करने से पहले लिखें कि क्या मिला।', inc_saved: 'सेव हो गया', inc_ai_hint: 'एआई फोटो से अंदाज़ा लगाता है, गलत भी हो सकता है। कैमरा देखकर पक्का करें।',
    srch_title: 'खोजें', srch_ph: 'जैसे: कल रात गेट पर हलचल', srch_btn: 'खोजें', srch_none: 'कुछ नहीं मिला।', srch_note: 'यह लॉग में खोजता है (हलचल, एआई जाँच, रिपोर्ट), वीडियो में नहीं।', srch_was: 'खोजा गया: {x}',
    hl_title: 'कैमरों की सेहत', hl_up: '{n}% चालू', hl_ok: 'तस्वीर ठीक', hl_frozen: 'तस्वीर अटकी?', hl_dark: 'अंधेरा या ढका?', hl_nopic: 'तस्वीर नहीं', hl_off: 'बंद', k_zone: 'ज़ोन', k_health: 'कैमरा जाँच', e_no_recording: 'उस समय की रिकॉर्डिंग नहीं है: कैमरे में मेमोरी कार्ड (या EZVIZ क्लाउड) चाहिए।',
  });
  Object.assign(I.T.en, {
    inc_soon: 'Incidents will show here soon (a server update is pending).', m_tab_inc: 'Incidents', inc_title: 'Incidents', inc_open: 'Open', inc_closed: 'Closed', inc_none: 'No open incidents. All is well.', inc_none_closed: 'No closed incidents.',
    p_critical: 'Critical', p_high: 'High', p_medium: 'Medium', p_low: 'Low', s_new: 'New', s_acknowledged: 'Acknowledged', s_investigating: 'Investigating', s_resolved: 'Resolved', s_false_positive: 'False alarm',
    inc_ack: 'Acknowledge', inc_inv: 'Start checking', inc_res: 'Resolved', inc_fp: 'False alarm', inc_photo: 'Photo from then', inc_rec: 'Recording', inc_seen: 'seen {n} times', inc_with: 'with {name}',
    inc_note_title: 'What did you find?', inc_note: 'Note, for example: guest car', inc_need_note: 'Write what you found before closing a critical incident.', inc_saved: 'Saved', inc_ai_hint: 'The AI guesses from a photo and can be wrong. Check the camera to be sure.',
    srch_title: 'Search', srch_ph: 'e.g. movement at the gate last night', srch_btn: 'Search', srch_none: 'Nothing found.', srch_note: 'This searches the log (movement, AI looks, reports), not the video.', srch_was: 'Searched: {x}',
    hl_title: 'Camera health', hl_up: '{n}% online', hl_ok: 'Picture OK', hl_frozen: 'Frozen picture?', hl_dark: 'Dark or blocked?', hl_nopic: 'No picture', hl_off: 'Offline', k_zone: 'Zone', k_health: 'Camera check', e_no_recording: 'No recording for that time: the camera needs a memory card (or EZVIZ cloud recording).',
  });


  var C, M = { board: null, at: 0, thumbs: {}, cams: null, camsAt: 0, log: null, sum: null, filter: 'all', days: 3, shots: {} };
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
  function camsGet(force) {
    if (!force && M.cams && Date.now() - M.camsAt < 120000) return Promise.resolve(M.cams);
    return C.api('f.st.cam.list').then(function (j) { if (!j.ok) throw j; M.cams = j; M.camsAt = Date.now(); return j; });
  }
  function camById(id) { return ((M.cams && M.cams.cameras) || []).filter(function (x) { return x.id === id; })[0]; }
  function viewCams(el) {
    el.innerHTML = '<section class="st-sec"><h2>' + esc(t('cam_title')) + '</h2><div class="st-loading"><div class="st-spin"></div></div></section>';
    logGet(false).catch(function () {});   // fills the Alerts badge (alerts nobody has checked)
    camsGet(false).then(function (d) {
      var sec = C.$('.st-sec', el);
      if (!d.ready) { sec.innerHTML = '<h2>' + esc(t('cam_title')) + '</h2><p class="st-empty">' + esc(t('cam_setup')) + '</p>'; return; }
      if (!d.cameras.length) { sec.innerHTML = '<h2>' + esc(t('cam_title')) + '</h2><p class="st-empty">' + esc(d.error || t('cam_none')) + '</p>'; return; }
      var on = d.cameras.filter(function (c) { return c.online; }).length;
      sec.innerHTML = '<h2>' + esc(t('cam_title')) + ' <small>' + on + '/' + d.cameras.length + ' ' + esc(t('cam_online')) + '</small></h2><p class="st-muted st-small">' + esc(t('cam_note')) + ' ' + esc(t('ai_privacy')) + '</p>' +
        '<div class="mg-tools"><button type="button" class="st-btn" id="mg-shots">' + C.icon('cam') + ' ' + esc(t('photos_btn')) + '</button><button type="button" class="st-btn" id="mg-rep">' + C.icon('bell') + ' ' + esc(t('rep_btn')) + '</button></div>' +
        '<div class="mg-cams">' + d.cameras.map(function (c, i) {
          var ok = c.online && !c.encrypted;
          return '<div class="mg-camw" style="--i:' + i + '"><button type="button" class="mg-cam" data-cam="' + esc(c.id) + '"><span class="mg-cam__shot" data-shot="' + esc(c.id) + '">' + (M.shots[c.id] ? '<img alt="" src="' + M.shots[c.id] + '">' : C.icon('cam')) + (c.online ? '<span class="mg-cam__play"><i></i></span>' : '') +
            '<span class="mg-cam__dot' + (c.online ? '' : ' off') + '"><i></i>' + esc(t(c.online ? 'cam_online' : 'cam_offline')) + '</span></span><span class="mg-cam__meta"><b>' + esc(nmx(c.name)) + '</b><span>' + esc(c.villa_name || t('cam_common')) + (c.encrypted ? ' · ' + esc(t('cam_enc')) : '') + '</span></span></button>' +
            '<div class="mg-cam__act"><button type="button" class="st-btn st-btn--sm" data-ai="' + esc(c.id) + '"' + (ok ? '' : ' disabled') + '>✦ ' + esc(t('ai_btn')) + '</button></div></div>';
        }).join('') + '</div><div id="mg-ai-out"></div>';
      C.$$('[data-cam]', sec).forEach(function (b) { b.onclick = function () { watch(camById(b.dataset.cam)); }; });
      C.$$('[data-ai]', sec).forEach(function (b) { b.onclick = function () { aiSheet(camById(b.dataset.ai), b); }; });
      C.$('#mg-rep', sec).onclick = function () { reportSheet(''); };
      var sh = C.$('#mg-shots', sec); sh.onclick = function () {
        sh.disabled = true; var label = sh.innerHTML; sh.textContent = t('photos_busy');
        var list = d.cameras.filter(function (c) { return c.online && !c.encrypted; });
        var one = function (i) {
          if (i >= list.length) { sh.disabled = false; sh.innerHTML = label; return; }
          C.api('f.st.cam.snap', { id: list[i].id }).then(function (j) {
            if (j.ok && j.image) { M.shots[list[i].id] = j.image; var box = C.$('[data-shot="' + list[i].id + '"]', sec); if (box) { var old = box.querySelector('img,.st-ic'); var im = document.createElement('img'); im.alt = ''; im.src = j.image; if (old) old.replaceWith(im); else box.prepend(im); } }
            one(i + 1);
          }, function () { one(i + 1); });
        };
        one(0);
      };
    }, function (j) { C.$('.st-sec', el).innerHTML = '<h2>' + esc(t('cam_title')) + '</h2><p class="st-empty">' + esc(C.errText(j)) + '</p>'; });
  }
  function noteText(n) {
    var en = C.S.lang === 'en';
    return { scene: en ? n.scene_en : (n.scene_hi || n.scene_en), people: n.people, vehicles: n.vehicles, gate: n.gate,
      concerns: (n.concerns || []).map(function (c) { return { text: en ? c.en : (c.hi || c.en), severity: c.severity }; }) };
  }
  function aiCall(c) { return C.api('f.st.cam.ai.now', { id: c.id }).then(function (j) { if (j.ok === false) { j.error = C.errText(j); return j; } M.log = null; return { ok: true, note: noteText(j.note) }; }); }
  function aiSheet(c, btn) {
    if (!c) return; btn.disabled = true;
    var p = C.sheet('<h2>✦ ' + esc(t('ai_btn')) + ': ' + esc(nmx(c.name)) + '</h2><div id="mg-aib"><div class="st-loading"><div class="st-spin"></div><p>' + esc(t('ai_busy')) + '</p></div></div><p class="st-muted st-small">' + esc(t('ai_privacy')) + '</p>');
    aiCall(c).then(function (j) {
      btn.disabled = false; var box = C.$('#mg-aib', p); if (!box) return;
      if (!j.ok) { box.innerHTML = '<p class="st-empty">' + esc(j.error) + '</p>'; return; }
      var n = j.note, facts = [n.people ? t('ai_people', { n: n.people }) : '', n.vehicles ? t('ai_vehicles', { n: n.vehicles }) : '', n.gate ? t('gate_' + n.gate) : ''].filter(String);
      box.innerHTML = '<div class="st-card mg-aires"><p><b>' + esc(n.scene) + '</b></p>' + (facts.length ? '<div class="st-chips">' + facts.map(function (f) { return '<span class="st-pill st-pill--muted">' + esc(f) + '</span>'; }).join('') + '</div>' : '') +
        (n.concerns.length ? n.concerns.map(function (x) { return '<p class="mg-concern mg-concern--' + esc(x.severity) + '">⚠ ' + esc(x.text) + '</p>'; }).join('') : '<p class="st-pill st-pill--ok">' + esc(t('ai_none')) + '</p>') + '</div>' +
        '<div class="mg-tools"><button type="button" class="st-btn st-btn--primary" id="mg-ai-live">' + esc(t('c_live')) + '</button>' + (n.concerns.length ? '<button type="button" class="st-btn" id="mg-ai-rep">' + esc(t('rep_btn')) + '</button>' : '') + '</div>';
      C.$('#mg-ai-live', p).onclick = function () { C.close(p); watch(c); };
      var rb = C.$('#mg-ai-rep', p); if (rb) rb.onclick = function () { C.close(p); reportSheet(c.id, n.concerns.map(function (x) { return x.text; }).join('; ')); };
    }, function () { btn.disabled = false; });
  }
  function reportSheet(camId, text) {
    camsGet(false).then(function (d) {
      var cams = (d.cameras || []), sev = 'medium';
      if (!cams.length) return C.toast(t('cam_none'), true);
      var p = C.sheet('<h2>' + esc(t('rep_title')) + '</h2>' +
        '<label class="st-field">' + esc(t('rep_cam')) + '<select id="mg-rc">' + cams.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === camId ? ' selected' : '') + '>' + esc(nmx(c.name)) + (c.villa_name ? ' · ' + esc(c.villa_name) : '') + '</option>'; }).join('') + '</select></label>' +
        '<label class="st-field">' + esc(t('rep_text')) + '<textarea id="mg-rt" rows="3" maxlength="300">' + esc(text || '') + '</textarea></label>' +
        '<div class="st-field">' + esc(t('rep_sev')) + '<div class="st-chips mg-sev">' + ['low', 'medium', 'high'].map(function (k) { return '<button type="button" class="st-chip" data-sev="' + k + '" aria-pressed="' + (k === sev) + '">' + esc(t('sev_' + k)) + '</button>'; }).join('') + '</div></div>' +
        '<div class="st-err" id="mg-rerr" role="alert"></div><button class="st-btn st-btn--primary st-btn--big" id="mg-rsend">' + esc(t('rep_send')) + '</button>');
      C.$$('[data-sev]', p).forEach(function (b) { b.onclick = function () { sev = b.dataset.sev; C.$$('[data-sev]', p).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); }; });
      C.$('#mg-rsend', p).onclick = function () {
        var go = this, txt = C.$('#mg-rt', p).value.trim(); if (!txt) { C.$('#mg-rerr', p).textContent = t('rep_text'); return; }
        go.disabled = true;
        C.api('f.st.cam.report', { id: C.$('#mg-rc', p).value, text: txt, severity: sev }).then(function (j) {
          go.disabled = false; if (!j.ok) { C.$('#mg-rerr', p).textContent = C.errText(j); return; }
          C.close(p); C.toast(t('rep_done')); M.log = null; if (C.S.tab === 'alerts') C.render();
        }, function () { go.disabled = false; });
      };
    }, function (j) { C.toast(C.errText(j), true); });
  }

  // ------------------------------------------------------------ Alerts (अलर्ट) ------------------------------------------------------------
  /** What the cameras saw (movement, AI look, offline / back online) and what the team reported, only for this login's cameras. */
  var FILTERS = { all: function () { return true; }, open: function (x) { return needsCheck(x) && !x.ack_at; }, motion: function (x) { return x.kind === 'motion'; }, ai: function (x) { return x.kind === 'ai'; }, report: function (x) { return x.kind === 'report'; }, offline: function (x) { return x.kind === 'offline' || x.kind === 'online'; } };
  function needsCheck(x) { return x.severity !== 'low' && x.kind !== 'online'; }
  function logGet(force) {
    if (!force && M.log && M.log.days === M.days && Date.now() - M.log.at < 60000) return Promise.resolve(M.log);
    return C.api('f.st.cam.log', { days: M.days }).then(function (j) { if (!j.ok) throw j; M.log = { days: M.days, at: Date.now(), log: j.log || [], summary: j.summary || null }; M.sum = j.summary || null; dot(); return M.log; });
  }
  function dot() {
    var b = document.querySelector('.st-nav [data-tab="alerts"]'); if (!b) return;
    var n = M.sum ? M.sum.unchecked : 0, i = b.querySelector('.st-dot');
    if (!n) { if (i) i.remove(); return; }
    if (!i) { i = document.createElement('i'); i.className = 'st-dot'; b.appendChild(i); }
    i.textContent = n > 99 ? '99+' : n;
  }
  function viewAlerts(el) {
    el.innerHTML = '<section class="st-sec"><h2>' + esc(t('s_alerts')) + '</h2><div id="mg-log"><div class="st-spin"></div></div></section>';
    logGet(false).then(function (d) { drawAlerts(el, d); }, function (j) { var box = C.$('#mg-log', el); if (box) box.innerHTML = '<p class="st-empty">' + esc(C.errText(j)) + '</p>'; });
  }
  function drawAlerts(el, d) {
    var box = C.$('#mg-log', el); if (!box) return;
    var s = d.summary, log = d.log, list = log.filter(FILTERS[M.filter] || FILTERS.all);
    var count = function (k) { return log.filter(FILTERS[k]).length; };
    box.innerHTML = (s ? '<div class="mg-sum">' + [[s.movement, 'sum_motion', ''], [s.night, 'sum_night', s.night ? 'warn' : ''], [s.concerns, 'sum_ai', s.concerns ? 'bad' : ''], [s.unchecked, 'sum_open', s.unchecked ? 'warn' : 'ok'], [s.online + '/' + s.cameras, 'sum_online', s.online < s.cameras ? 'warn' : 'ok']]
        .map(function (k) { return '<div class="mg-sumk ' + k[2] + '"><b>' + esc(k[0]) + '</b><span>' + esc(t(k[1])) + '</span></div>'; }).join('') + '</div>' : '') +
      '<div class="mg-tools"><button type="button" class="st-btn" id="mg-rep2">' + C.icon('bell') + ' ' + esc(t('rep_btn')) + '</button><div class="st-chips">' + [3, 7].map(function (n) { return '<button type="button" class="st-chip mg-f" data-days="' + n + '" aria-pressed="' + (M.days === n) + '">' + esc(t('d_' + n)) + '</button>'; }).join('') + '</div></div>' +
      '<div class="st-chips mg-filters">' + ['all', 'open', 'motion', 'ai', 'report', 'offline'].map(function (k) { return '<button type="button" class="st-chip mg-f" data-f="' + k + '" aria-pressed="' + (M.filter === k) + '">' + esc(t('f_' + k)) + ' <b>' + count(k) + '</b></button>'; }).join('') + '</div>' +
      (list.length ? list.slice(0, 80).map(evCard).join('') : '<p class="st-empty">' + esc(log.length ? t('f_none') : t('cam_no_alerts')) + '</p>');
    C.$$('[data-f]', box).forEach(function (b) { b.onclick = function () { M.filter = b.dataset.f; drawAlerts(el, d); }; });
    C.$$('[data-days]', box).forEach(function (b) { b.onclick = function () { M.days = +b.dataset.days; viewAlerts(el); }; });
    C.$$('[data-ack]', box).forEach(function (b) { b.onclick = function () { ackSheet(b.dataset.ack, el); }; });
    C.$$('[data-evlive]', box).forEach(function (b) { b.onclick = function () { camsGet(false).then(function () { var c = camById(b.dataset.evlive); if (c) watch(c); else C.toast(t('cam_none'), true); }); }; });
    C.$('#mg-rep2', box).onclick = function () { reportSheet(''); };
  }
  function evCard(x) {
    var sev = x.severity === 'high' ? 'bad' : x.severity === 'medium' ? 'warn' : x.kind === 'online' ? 'ok' : 'muted';
    var acked = x.ack_at ? '<div class="mg-ack">' + esc(t('ack_by', { name: nmx(x.ack_by), time: C.dm(x.ack_at) + ' ' + hm(x.ack_at) })) + (x.ack_note ? ' · ' + esc(x.ack_note) : '') + '</div>' : '';
    var act = '<div class="mg-ev__act">' + (needsCheck(x) && !x.ack_at && x.log_id ? '<button type="button" class="st-btn st-btn--sm" data-ack="' + esc(x.log_id) + '">✓ ' + esc(t('ack_btn')) + '</button>' : '') + (x.cam_id ? '<button type="button" class="st-btn st-btn--sm" data-evlive="' + esc(x.cam_id) + '">' + esc(t('c_live')) + '</button>' : '') + '</div>';
    return '<div class="st-card mg-ev' + (needsCheck(x) && !x.ack_at ? ' mg-ev--open' : '') + '"><span class="st-pill st-pill--' + sev + '">' + esc(t('k_' + x.kind)) + '</span><div class="mg-ev__body"><b>' + esc(nmx(x.cam_name)) + '</b> <span class="st-muted st-small">' + esc(C.dm(x.ts) + ' ' + hm(x.ts)) + '</span><div>' + esc(C.S.lang === 'en' ? x.text_en : (x.text_hi || x.text_en)) + '</div>' + acked + act + '</div></div>';
  }
  function ackSheet(id, el) {
    var p = C.sheet('<h2>' + esc(t('ack_title')) + '</h2><label class="st-field">' + esc(t('ack_note')) + '<textarea id="mg-an" rows="2" maxlength="200"></textarea></label><div class="st-err" id="mg-ae" role="alert"></div><button class="st-btn st-btn--primary st-btn--big" id="mg-ago">✓ ' + esc(t('ack_btn')) + '</button>');
    C.$('#mg-ago', p).onclick = function () {
      var go = this; go.disabled = true;
      C.api('f.st.cam.ack', { log_id: id, note: C.$('#mg-an', p).value.trim() }).then(function (j) {
        go.disabled = false; if (!j.ok) { C.$('#mg-ae', p).textContent = C.errText(j); return; }
        C.close(p); C.toast(t('ack_done'));
        if (M.log) { M.log.log.forEach(function (x) { if (x.log_id === id) { x.ack_at = j.ack_at; x.ack_by = j.ack_by; x.ack_note = j.ack_note; } }); if (M.log.summary) M.log.summary.unchecked = Math.max(0, M.log.summary.unchecked - 1); M.sum = M.log.summary; dot(); drawAlerts(el, M.log); }
      }, function () { go.disabled = false; });
    };
  }
  function watch(c) {
    if (!c) return;
    if (!window.ApCam) return C.toast(t('e_generic'), true);
    var L = {}; ['loading', 'hd', 'snap', 'full', 'close', 'mute', 'unmute', 'retry', 'live', 'failed', 'download', 'turn', 'noptz', 'ai', 'stills', 'stills_on'].forEach(function (k) { L[k] = t('c_' + k); });
    L.ai_busy = t('ai_busy'); L.ai_none = t('ai_none'); L.people = t('ai_people', { n: '' }).trim(); L.vehicles = t('ai_vehicles', { n: '' }).trim(); L.gate_open = t('gate_open'); L.gate_closed = t('gate_closed');
    var err = function (j) { if (j && j.ok === false) j.error = C.errText(j); return j; };
    var ok = c.online && !c.encrypted;
    window.ApCam.open({ title: nmx(c.name), sub: nmx(c.villa_name) || t('cam_common'), L: L, stills: !!c.stills,
      live: function (hd) { return C.api('f.st.cam.live', { id: c.id, hd: hd }).then(err); },
      snap: function () { return C.api('f.st.cam.snap', { id: c.id }).then(err); },
      ptz: ok ? function (dir) { return C.api('f.st.cam.ptz', { id: c.id, dir: dir }).then(err); } : null,
      ai: ok ? function () { return aiCall(c); } : null });
  }

  // ---------------------------------------------------------------- incidents (FoCamIntel.gs): rules decide, the officer checks and closes
  var IF = { open: true, list: null, at: 0 };
  function incGet(force) {
    if (!force && IF.list && Date.now() - IF.at < 60000) return Promise.resolve(IF.list);
    return C.api('f.st.ci.list', { days: 14 }).then(function (j) { if (!j.ok) throw j; IF.list = j; IF.at = Date.now(); dotInc(); return j; });
  }
  function dotInc() {
    var b = document.querySelector('.st-nav [data-tab="incidents"]'); if (!b) return;
    var n = IF.list ? IF.list.counts.open : 0, i = b.querySelector('.st-dot');
    if (!n) { if (i) i.remove(); return; }
    if (!i) { i = document.createElement('i'); i.className = 'st-dot'; b.appendChild(i); }
    i.textContent = n > 99 ? '99+' : n;
  }
  var OPENS = ['new', 'acknowledged', 'investigating'];
  function viewIncidents(el) {
    el.innerHTML = '<section class="st-sec"><h2>' + esc(t('inc_title')) + '</h2><div id="mg-inc"><div class="st-spin"></div></div></section>' +
      '<section class="st-sec"><h2>' + esc(t('srch_title')) + '</h2><div class="mg-srch"><input id="mg-q" maxlength="300" placeholder="' + esc(t('srch_ph')) + '"><button type="button" class="st-btn" id="mg-qgo">' + esc(t('srch_btn')) + '</button></div><div id="mg-qres"></div></section>' +
      '<section class="st-sec"><h2>' + esc(t('hl_title')) + '</h2><div id="mg-hl"><div class="st-spin"></div></div></section>';
    incGet(true).then(function (d) { drawInc(el, d); }, function (j) { var b = C.$('#mg-inc', el); if (b) b.innerHTML = '<p class="st-empty">' + esc(/Unknown/.test(j.error || '') ? t('inc_soon') : C.errText(j)) + '</p>'; });
    var go = function () {
      var q = C.$('#mg-q', el).value.trim(), out = C.$('#mg-qres', el); if (!q) return; out.innerHTML = '<div class="st-spin"></div>';
      C.api('f.st.ci.search', { q: q }).then(function (r) {
        if (!r.ok) { out.innerHTML = '<p class="st-empty">' + esc(C.errText(r)) + '</p>'; return; }
        out.innerHTML = '<p class="st-muted st-small">' + esc(t('srch_was', { x: r.explain })) + '</p>' + (r.incidents.length ? r.incidents.slice(0, 20).map(incCard).join('') : '') +
          (r.results.length ? r.results.slice(0, 60).map(evCard).join('') : (r.incidents.length ? '' : '<p class="st-empty">' + esc(t('srch_none')) + '</p>')) + '<p class="st-muted st-small">' + esc(t('srch_note')) + '</p>';
        wireInc(out, el);
      }, function () { out.innerHTML = '<p class="st-empty">' + esc(t('e_generic')) + '</p>'; });
    };
    C.$('#mg-qgo', el).onclick = go; C.$('#mg-q', el).onkeydown = function (e) { if (e.key === 'Enter') go(); };
    C.api('f.st.ci.health').then(function (h) {
      var b = C.$('#mg-hl', el); if (!b) return; if (!h.ok) { b.innerHTML = ''; return; }
      var ST = { ok: ['hl_ok', 'ok'], offline: ['hl_off', 'bad'], frozen: ['hl_frozen', 'bad'], dark: ['hl_dark', 'warn'], no_picture: ['hl_nopic', 'warn'] };
      b.innerHTML = h.cameras.map(function (c) { var l = c.last, st = l ? ST[l.status] || ['hl_ok', 'muted'] : [c.online ? 'cam_online' : 'cam_offline', c.online ? 'ok' : 'bad'];
        return '<div class="st-card mg-ev"><span class="st-pill st-pill--' + st[1] + '">' + esc(t(st[0])) + '</span><div class="mg-ev__body"><b>' + esc(nmx(c.name)) + '</b>' + (c.uptime !== null ? ' <span class="st-muted st-small">' + esc(t('hl_up', { n: c.uptime })) + '</span>' : '') + (l && l.note && l.status !== 'ok' && C.S.lang === 'en' ? '<div class="st-small">' + esc(l.note) + '</div>' : '') + '</div></div>'; }).join('');
    }, function () {});
  }
  function drawInc(el, d) {
    var box = C.$('#mg-inc', el); if (!box) return;
    var list = (d.incidents || []).filter(function (x) { return (OPENS.indexOf(x.status) >= 0) === IF.open; }), c = d.counts;
    box.innerHTML = '<div class="mg-sum">' + [[c.open, 'inc_open', c.open ? 'warn' : 'ok'], [c.critical, 'p_critical', c.critical ? 'bad' : ''], [c.high, 'p_high', c.high ? 'warn' : '']].map(function (k) { return '<div class="mg-sumk ' + k[2] + '"><b>' + esc(k[0]) + '</b><span>' + esc(t(k[1])) + '</span></div>'; }).join('') + '</div>' +
      '<div class="st-chips mg-filters">' + [[true, 'inc_open'], [false, 'inc_closed']].map(function (k) { return '<button type="button" class="st-chip" data-io="' + k[0] + '" aria-pressed="' + (IF.open === k[0]) + '">' + esc(t(k[1])) + '</button>'; }).join('') + '</div>' +
      (list.length ? list.map(incCard).join('') : '<p class="st-empty">' + esc(t(IF.open ? 'inc_none' : 'inc_none_closed')) + '</p>');
    C.$$('[data-io]', box).forEach(function (b) { b.onclick = function () { IF.open = b.dataset.io === 'true'; drawInc(el, d); }; });
    wireInc(box, el);
  }
  function incCard(x) {
    var sev = { critical: 'bad', high: 'warn', medium: 'gold', low: 'muted' }[x.priority] || 'muted', open = OPENS.indexOf(x.status) >= 0, hiTxt = C.S.lang === 'en' ? x.detail_en : (x.detail_hi || x.detail_en);
    return '<div class="st-card mg-ev mg-inc' + (open ? ' mg-ev--open' : '') + '" data-pr="' + esc(x.priority) + '"><span class="st-pill st-pill--' + sev + '">' + esc(t('p_' + x.priority)) + '</span><div class="mg-ev__body"><b>' + esc(C.S.lang === 'en' ? x.title_en : (x.title_hi || x.title_en)) + '</b>' +
      ' <span class="st-muted st-small">' + esc(nmx(x.cam_name)) + ' · ' + esc(C.dm(x.opened_at) + ' ' + hm(x.opened_at)) + (x.count > 1 ? ' · ' + esc(t('inc_seen', { n: x.count })) : '') + '</span><div>' + esc(hiTxt) + '</div>' +
      '<div class="st-small st-muted">' + esc(t('s_' + x.status)) + (x.assigned_to ? ' · ' + esc(t('inc_with', { name: nmx(x.assigned_to) })) : '') + '</div>' +
      '<div class="mg-ev__act">' + (x.status === 'new' ? '<button type="button" class="st-btn st-btn--sm" data-is="acknowledged" data-iid="' + esc(x.incident_id) + '">✓ ' + esc(t('inc_ack')) + '</button>' : '') +
      (open && x.status !== 'investigating' ? '<button type="button" class="st-btn st-btn--sm" data-is="investigating" data-iid="' + esc(x.incident_id) + '">' + esc(t('inc_inv')) + '</button>' : '') +
      (open ? '<button type="button" class="st-btn st-btn--sm" data-inote="resolved" data-iid="' + esc(x.incident_id) + '" data-ipr="' + esc(x.priority) + '">' + esc(t('inc_res')) + '</button><button type="button" class="st-btn st-btn--sm" data-inote="false_positive" data-iid="' + esc(x.incident_id) + '" data-ipr="' + esc(x.priority) + '">' + esc(t('inc_fp')) + '</button>' : '') +
      (x.evidence ? '<button type="button" class="st-btn st-btn--sm" data-iph="' + esc(x.incident_id) + '">' + esc(t('inc_photo')) + '</button>' : '') +
      '<button type="button" class="st-btn st-btn--sm" data-irec="' + esc(x.incident_id) + '" data-iname="' + esc(nmx(x.cam_name)) + '">' + esc(t('inc_rec')) + '</button>' +
      (x.cam_id ? '<button type="button" class="st-btn st-btn--sm" data-evlive="' + esc(x.cam_id) + '">' + esc(t('c_live')) + '</button>' : '') + '</div></div></div>';
  }
  function incSet(id, status, note) {
    return C.api('f.st.ci.update', { incident_id: id, status: status, note: note || '' }).then(function (j) { if (!j.ok) { C.toast(C.errText(j), true); return false; } C.toast(t('inc_saved')); IF.list = null; return true; });
  }
  function wireInc(box, el) {
    var again = function () { if (C.S.tab === 'incidents') viewIncidents(el); };
    C.$$('[data-is]', box).forEach(function (b) { b.onclick = function () { b.disabled = true; incSet(b.dataset.iid, b.dataset.is, '').then(function (ok) { b.disabled = false; if (ok) again(); }); }; });
    C.$$('[data-inote]', box).forEach(function (b) { b.onclick = function () {
      var crit = b.dataset.ipr === 'critical';
      var p = C.sheet('<h2>' + esc(t('inc_note_title')) + '</h2><p class="st-muted st-small">' + esc(t('inc_ai_hint')) + '</p><label class="st-field">' + esc(t('inc_note')) + '<textarea id="mg-in" rows="3" maxlength="300"></textarea></label><div class="st-err" id="mg-ie" role="alert"></div><button class="st-btn st-btn--primary st-btn--big" id="mg-igo">' + esc(t(b.dataset.inote === 'resolved' ? 'inc_res' : 'inc_fp')) + '</button>');
      C.$('#mg-igo', p).onclick = function () { var n = C.$('#mg-in', p).value.trim(); if (crit && !n) { C.$('#mg-ie', p).textContent = t('inc_need_note'); return; } this.disabled = true; incSet(b.dataset.iid, b.dataset.inote, n).then(function (ok) { if (ok) { C.close(p); again(); } }); };
    }; });
    C.$$('[data-iph]', box).forEach(function (b) { b.onclick = function () { b.disabled = true; C.api('f.st.ci.evidence', { incident_id: b.dataset.iph }).then(function (j) { b.disabled = false; if (!j.ok) return C.toast(C.errText(j), true); C.sheet('<img class="mg-zoom" alt="" src="' + j.image + '"><p class="st-muted st-small">' + esc(C.dm(j.taken_at) + ' ' + hm(j.taken_at)) + '</p>'); }); }; });
    C.$$('[data-irec]', box).forEach(function (b) { b.onclick = function () {
      if (!window.ApCam) return C.toast(t('e_generic'), true);
      var L = {}; ['loading', 'full', 'close', 'mute', 'unmute', 'retry', 'failed'].forEach(function (k) { L[k] = t('c_' + k); }); L.live = 'REC';
      window.ApCam.open({ title: b.dataset.iname, sub: t('inc_rec'), L: L, live: function () { return C.api('f.st.ci.rec', { incident_id: b.dataset.irec }).then(function (j) { if (j && j.code === 'no_recording') j.error = t('e_no_recording'); else if (j && j.ok === false) j.error = C.errText(j); return j; }); } });
    }; });
    C.$$('[data-ack]', box).forEach(function (b) { b.onclick = function () { ackSheet(b.dataset.ack, el); }; });
    C.$$('[data-evlive]', box).forEach(function (b) { b.onclick = function () { camsGet(false).then(function () { var c = camById(b.dataset.evlive); if (c) watch(c); else C.toast(t('cam_none'), true); }); }; });
  }

  window.StaffManager = {
    // For now (founder's choice, 24 Dec) the manager sees only surveillance: Cameras and Alerts. The cleanliness Check screens stay
    // in this file and come back by putting ['clean', 'check', 'm_tab_clean'] into tabs again.
    tabs: [['cams', 'cam', 'm_tab_cams'], ['incidents', 'shield', 'm_tab_inc'], ['alerts', 'bell', 'm_tab_alerts']],
    home: 'cams',
    init: function (ctx) { C = ctx; },
    views: { clean: function (el) { viewClean(el); }, cams: function (el) { viewCams(el); }, incidents: function (el) { viewIncidents(el); }, alerts: function (el) { viewAlerts(el); } },
    badge: function (tab) { if (tab === 'incidents') return IF.list ? IF.list.counts.open : 0; if (tab === 'alerts') return M.sum ? M.sum.unchecked : 0; if (tab !== 'clean' || !M.board) return 0; return (M.board.inspections || []).filter(function (x) { return x.status === 'submitted'; }).length; },
    reset: function () { IF.list = null; M.board = null; M.cams = null; M.thumbs = {}; M.log = null; M.sum = null; M.shots = {}; },
    // the Alerts tab shows how many alerts nobody has checked yet
    prefetch: function () { logGet(false).catch(function () {}); incGet(false).catch(function () {}); },
  };
})();
