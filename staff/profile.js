/**
 * AP Villas staff app · profile: KYC, the caretaker agreement and monthly pay (back end: docs/founder-os/FoKyc.gs, actions f.st.kyc.*).
 *   - "KYC पूरा करें" (4 steps, each saved as he goes): 1) Aadhaar card photos (front + back) or the e-Aadhaar PDF, sent as picked
 *     (photos only made smaller to send); 2) a family member's name, relation and mobile; 3) ONE tick box that accepts the agreement,
 *     with "पढ़ें" opening the full text (staff/kyc-agreement.js); 4) his signature drawn with a finger and his full name, last.
 *   - "मेरी सैलरी": every payout the owner recorded (month, amount, date, UPI / bank / cash) with its proof.
 *   - "पहली बार? अपना PIN बनाएँ" on the sign-in screen: mobile number + the 8-digit code from the owner + a new PIN.
 * Opened from the ⋮ menu (मेरी प्रोफ़ाइल) and from a card on the Today screen while the KYC is not done.
 * Wired from app.js with StaffProfile.init({...helpers}).
 */
(function () {
  'use strict';
  var H = null;   // helpers from app.js: t, esc, api, sheet, close, toast, errText, inr, dm, lang, data, render, staff, demo, signedIn
  var W = {
    hi: {
      profile: 'मेरी प्रोफ़ाइल', mobile: 'मोबाइल', villas: 'विला', all_villas: 'सभी विला', kyc: 'KYC', kyc_go: 'KYC पूरा करें', kyc_cont: 'KYC जारी रखें', kyc_fix: 'KYC ठीक करें',
      card_t: 'अपना KYC पूरा करें', card_s: 'आधार कार्ड, परिवार का नंबर, समझौता और हस्ताक्षर। 4 आसान कदम, 5 मिनट।', card_sub: 'KYC जमा हो गया। मालिक जाँच करेंगे।', card_redo: 'मालिक ने KYC में बदलाव माँगा है',
      s_: 'शुरू नहीं हुआ', s_in_progress: 'अधूरा', s_submitted: 'जमा · जाँच बाकी', s_verified: 'पूरा ✓', s_redo: 'बदलाव चाहिए',
      owner_note: 'मालिक: {x}', step: 'कदम {n} / 4',
      st1: 'आधार कार्ड', st1_help: 'आधार कार्ड के दोनों तरफ़ की साफ़ फोटो लें, या e-Aadhaar PDF चुनें। पूरा कार्ड दिखे और पढ़ने में आए।', front: 'आगे की तरफ़', back: 'पीछे की तरफ़', pdf_ok: 'e-Aadhaar PDF में दोनों तरफ़ हैं, पीछे की फोटो नहीं चाहिए।',
      cam: 'फोटो लें', gal: 'गैलरी / PDF', saved: 'सेव हो गया ✓', change: 'बदलें', view: 'देखें', uploading: 'भेज रहे हैं…',
      st2: 'परिवार का सदस्य', st2_help: 'ज़रूरत पड़ने पर किसे फ़ोन करें। यह नंबर सिर्फ़ मालिक देख सकते हैं।', fam_name: 'नाम', fam_rel: 'आपसे रिश्ता', fam_phone: 'मोबाइल नंबर', choose: 'चुनें…',
      rel: { father: 'पिता', mother: 'माता', wife: 'पत्नी', husband: 'पति', brother: 'भाई', sister: 'बहन', son: 'बेटा', daughter: 'बेटी', other: 'अन्य' },
      st3: 'समझौता', st3_help: 'AP Villas and Resorts और आपके बीच काम का समझौता।', agree: 'मैंने AP Villas and Resorts के साथ केयरटेकर समझौता पढ़ लिया है और मैं इसे स्वीकार करता/करती हूँ।', read: 'पढ़ें',
      st4: 'ई-हस्ताक्षर', st4_help: 'नीचे बॉक्स में उंगली से अपना हस्ताक्षर करें और पूरा नाम लिखें। यह आख़िरी कदम है।', sign_here: 'यहाँ हस्ताक्षर करें', clear: 'मिटाएँ', full_name: 'आपका पूरा नाम',
      next: 'आगे', backb: 'पीछे', submit: 'KYC जमा करें', done_t: 'KYC जमा हो गया', done_s: 'धन्यवाद! मालिक जाँच करके पक्का करेंगे। समझौते की कॉपी आपकी प्रोफ़ाइल में है।', ok: 'ठीक है',
      agreement: 'केयरटेकर समझौता', accepted: 'आपने स्वीकार किया: {d}', open_copy: 'हस्ताक्षर वाली कॉपी', close: 'बंद करें',
      pay_h: 'मेरी सैलरी', no_pay: 'अभी कोई भुगतान दर्ज नहीं।', pay_for: '{m} की सैलरी', paid_on: '{d} को मिला', proof: 'प्रमाण देखें', new_pay: 'नया भुगतान: ₹{a} · {d}',
      mode: { UPI: 'UPI', Bank: 'बैंक', Cash: 'नकद' },
      first: 'पहली बार? अपना PIN बनाएँ', setup_t: 'अपना PIN बनाएँ', setup_help: 'मालिक से मिला 8 अंकों का कोड और अपना मोबाइल नंबर लिखें, फिर अपना नया PIN चुनें।', code: 'मालिक का कोड (8 अंक)', new_pin: 'नया PIN (6 से 12 अंक)', pin2: 'PIN फिर से लिखें', setup_go: 'PIN बनाएँ और अंदर जाएँ',
      e_file: 'साफ़ फोटो या आधार PDF जोड़ें।', e_big: 'फ़ाइल बहुत बड़ी है (2 MB से कम होनी चाहिए)।', e_fam_name: 'परिवार के सदस्य का नाम लिखें।', e_fam_rel: 'रिश्ता चुनें।', e_fam_phone: 'उनका 10 अंकों का मोबाइल नंबर लिखें।', e_fam_same: 'अपना नहीं, परिवार के सदस्य का नंबर लिखें।',
      e_need_doc: 'पहले आधार कार्ड के दोनों तरफ़ जोड़ें।', e_need_family: 'पहले परिवार का सदस्य जोड़ें।', e_agree: 'समझौता स्वीकार करने के लिए टिक लगाएँ।', e_sign: 'बॉक्स में उंगली से हस्ताक्षर करें।', e_sign_name: 'अपना पूरा नाम लिखें।',
      e_agreement_old: 'समझौता बदल गया है। ऐप रिफ़्रेश करके फिर पढ़ें।', e_locked: 'आपका KYC पहले ही जमा है।', e_drive: 'सेव नहीं हुआ। फिर कोशिश करें।', e_busy: 'आज बहुत ज़्यादा बार। मालिक से बात करें।',
      e_bad_setup: 'मोबाइल नंबर या कोड सही नहीं है, या कोड की समय सीमा ख़त्म हो गई।', e_pin_len: 'PIN 6 से 12 अंकों का हो।', e_weak_pin: 'ऐसा PIN चुनें जो आसानी से न सोचा जा सके (111111, 123456 या मोबाइल नंबर नहीं)।', e_pin_match: 'दोनों PIN एक जैसे नहीं हैं।',
    },
    en: {
      profile: 'My profile', mobile: 'Mobile', villas: 'Villas', all_villas: 'All villas', kyc: 'KYC', kyc_go: 'Complete your KYC', kyc_cont: 'Continue KYC', kyc_fix: 'Fix KYC',
      card_t: 'Complete your KYC', card_s: 'Aadhaar card, a family number, the agreement and your signature. 4 easy steps, 5 minutes.', card_sub: 'KYC submitted. The owner will check it.', card_redo: 'The owner asked for a change in your KYC',
      s_: 'Not started', s_in_progress: 'Not finished', s_submitted: 'Submitted · being checked', s_verified: 'Done ✓', s_redo: 'Change needed',
      owner_note: 'Owner: {x}', step: 'Step {n} of 4',
      st1: 'Aadhaar card', st1_help: 'Take clear photos of both sides of the Aadhaar card, or pick the e-Aadhaar PDF. The whole card must show and be readable.', front: 'Front', back: 'Back', pdf_ok: 'The e-Aadhaar PDF has both sides, no back photo needed.',
      cam: 'Take photo', gal: 'Gallery / PDF', saved: 'Saved ✓', change: 'Change', view: 'View', uploading: 'Sending…',
      st2: 'Family member', st2_help: 'Who to call if needed. Only the owner can see this number.', fam_name: 'Name', fam_rel: 'Relation to you', fam_phone: 'Mobile number', choose: 'Choose…',
      rel: { father: 'Father', mother: 'Mother', wife: 'Wife', husband: 'Husband', brother: 'Brother', sister: 'Sister', son: 'Son', daughter: 'Daughter', other: 'Other' },
      st3: 'Agreement', st3_help: 'The work agreement between AP Villas and Resorts and you.', agree: 'I have read the caretaker agreement with AP Villas and Resorts and I accept it.', read: 'Read',
      st4: 'E-signature', st4_help: 'Sign with your finger in the box below and write your full name. This is the last step.', sign_here: 'Sign here', clear: 'Clear', full_name: 'Your full name',
      next: 'Next', backb: 'Back', submit: 'Submit KYC', done_t: 'KYC submitted', done_s: 'Thank you! The owner will check and confirm it. A copy of the agreement is in your profile.', ok: 'OK',
      agreement: 'Caretaker agreement', accepted: 'You accepted it: {d}', open_copy: 'Signed copy', close: 'Close',
      pay_h: 'My pay', no_pay: 'No payments recorded yet.', pay_for: 'Pay for {m}', paid_on: 'paid on {d}', proof: 'View proof', new_pay: 'New payment: ₹{a} · {d}',
      mode: { UPI: 'UPI', Bank: 'Bank', Cash: 'Cash' },
      first: 'First time? Make your PIN', setup_t: 'Make your PIN', setup_help: 'Type the 8-digit code from the owner and your mobile number, then choose your new PIN.', code: 'Owner\'s code (8 digits)', new_pin: 'New PIN (6 to 12 digits)', pin2: 'Type the PIN again', setup_go: 'Make PIN and sign in',
      e_file: 'Add a clear photo or the Aadhaar PDF.', e_big: 'The file is too big (must be under 2 MB).', e_fam_name: 'Write the family member\'s name.', e_fam_rel: 'Choose the relation.', e_fam_phone: 'Write their 10-digit mobile number.', e_fam_same: 'Write a family member\'s number, not your own.',
      e_need_doc: 'Add both sides of the Aadhaar card first.', e_need_family: 'Add a family member first.', e_agree: 'Tick the box to accept the agreement.', e_sign: 'Sign in the box with your finger.', e_sign_name: 'Write your full name.',
      e_agreement_old: 'The agreement has changed. Refresh the app and read it again.', e_locked: 'Your KYC is already submitted.', e_drive: 'Not saved. Try again.', e_busy: 'Too many tries today. Ask the owner.',
      e_bad_setup: 'Mobile number or code is not right, or the code has expired.', e_pin_len: 'The PIN must be 6 to 12 digits.', e_weak_pin: 'Choose a PIN that is harder to guess (not 111111, 123456 or the mobile number).', e_pin_match: 'The two PINs are not the same.',
    },
  };
  var REL = ['father', 'mother', 'wife', 'husband', 'brother', 'sister', 'son', 'daughter', 'other'];
  var CAM = 'M3 8a2 2 0 0 1 2-2h2l1.5-2h7L17 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z';
  var GAL = 'M4 4h16v16H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01';
  var USER = 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6';
  var IDC = 'M3 5h18v14H3zM7 10h4M7 14h6M15 9h3v4h-3z';
  var PEN = 'M3 21l4-1 11-11-3-3L4 17zM14 6l3 3';
  var WAL = 'M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H3zM3 7l12-4v4M16 13h2';
  function L() { return W[H.lang() === 'en' ? 'en' : 'hi']; }
  function w(k, o) { var d = L(), s = d[k] != null ? d[k] : W.en[k] || k; return String(s).replace(/\{(\w+)\}/g, function (m, x) { return o && o[x] != null ? o[x] : m; }); }
  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  function ic(d) { return '<svg class="st-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  function k() { var d = H.data(); return (d && d.kyc) || null; }
  function store(j) { if (j && j.kyc && H.data()) H.data().kyc = j.kyc; }
  function errOf(j) { var key = 'e_' + (j && j.code || ''); return W.en[key] ? w(key) : H.errText(j); }
  function month(p) { var m = /^(\d{4})-(\d{2})$/.exec(p || ''); if (!m) return p; try { return new Date(Date.UTC(+m[1], +m[2] - 1, 1)).toLocaleDateString(H.lang() === 'en' ? 'en-IN' : 'hi-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }); } catch (e) { return p; } }
  function stTxt(s) { return w('s_' + (s || '')); }
  function stCls(s) { return { verified: 'ok', submitted: 'warn', redo: 'bad' }[s] || 'muted'; }
  function isStaffCaretaker() { var s = H.staff(); return s && s.role !== 'manager'; }
  function agreementText() { return window.StaffAgreement ? window.StaffAgreement.text() : ''; }

  /** The card on the Today screen: KYC still to do, and a payout of the last 10 days. */
  function banner() {
    var x = k(); if (!x || !isStaffCaretaker()) return '';
    var out = '', td = H.data().today || '';
    if (x.status !== 'verified' && x.status !== 'submitted') {
      out += '<button class="kyc-card' + (x.status === 'redo' ? ' kyc-card--redo' : '') + '" data-kyc="go">' + ic(IDC) + '<span><b>' + H.esc(x.status === 'redo' ? w('card_redo') : w('card_t')) + '</b><small>' +
        H.esc(x.status === 'redo' && x.review_note ? w('owner_note', { x: x.review_note }) : w('card_s')) + '</small></span><i>›</i></button>';
    }
    var recent = (x.payouts || []).filter(function (p) { return td && p.paid_on >= addDays(td, -10); })[0];
    if (recent) out += '<button class="kyc-pay-new" data-kyc="pay">' + ic(WAL) + '<span>' + H.esc(w('new_pay', { a: H.inr(recent.amount), d: H.dm(recent.paid_on) })) + '</span><i>›</i></button>';
    return out;
  }
  function addDays(d, n) { return new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10); }
  function wire(el) { $$('[data-kyc]', el).forEach(function (b) { b.onclick = function () { if (b.dataset.kyc === 'go') flow(); else open(); }; }); }

  /** The profile sheet: who he is, KYC, agreement, pay. */
  function open() {
    var s = H.staff() || {}, x = k() || { status: '', payouts: [] }, d = H.data() || {};
    var villas = String(s.property_ids || 'all') === 'all' ? w('all_villas') : (d.places || []).filter(function (p) { return String(s.property_ids).split(',').indexOf(p.villa) >= 0 && !p.unit; }).map(function (p) { return H.nm(p.name); }).join(', ') || String(s.property_ids);
    var kycBtn = x.status === 'verified' || x.status === 'submitted' ? '' : '<button class="st-btn st-btn--primary st-btn--grow" data-pf="kyc">' + H.esc(x.status === 'redo' ? w('kyc_fix') : x.status ? w('kyc_cont') : w('kyc_go')) + '</button>';
    var p = H.sheet('<h2>' + ic(USER) + ' ' + H.esc(w('profile')) + '</h2>' +
      '<div class="kyc-me"><b>' + H.esc(H.nm(s.name || '')) + '</b><span>' + H.esc(w('mobile')) + ': ' + H.esc(s.login_id || '') + '</span><span>' + H.esc(w('villas')) + ': ' + H.esc(villas) + '</span></div>' +
      '<section class="kyc-box"><div class="kyc-box__top"><h3>' + ic(IDC) + ' ' + H.esc(w('kyc')) + '</h3><span class="st-pill st-pill--' + stCls(x.status) + '">' + H.esc(stTxt(x.status)) + '</span></div>' +
        (x.status === 'redo' && x.review_note ? '<div class="sup-note">' + H.esc(w('owner_note', { x: x.review_note })) + '</div>' : '') +
        '<ul class="kyc-list">' + [[x.has_front && (x.front_type === 'application/pdf' || x.has_back), w('st1')], [!!x.family, w('st2')], [!!x.agreed_at, w('st3')], [!!x.signed_at, w('st4')]].map(function (r) { return '<li class="' + (r[0] ? 'on' : '') + '">' + (r[0] ? '✓' : '○') + ' ' + H.esc(r[1]) + '</li>'; }).join('') + '</ul>' +
        (x.agreed_at ? '<p class="st-muted st-small">' + H.esc(w('accepted', { d: H.dm(x.agreed_at) + ' ' + H.hm(x.agreed_at) })) + '</p>' : '') +
        '<div class="st-row">' + kycBtn + '<button class="st-btn" data-pf="read">' + H.esc(w('agreement')) + '</button>' + (x.has_pdf ? '<button class="st-btn" data-pf="pdf">' + H.esc(w('open_copy')) + '</button>' : '') + '</div></section>' +
      '<section class="kyc-box"><h3>' + ic(WAL) + ' ' + H.esc(w('pay_h')) + '</h3>' + ((x.payouts || []).length ? x.payouts.map(payRow).join('') : '<p class="st-muted">' + H.esc(w('no_pay')) + '</p>') + '</section>' +
      '<div class="st-row"><button class="st-btn st-btn--grow" data-x>' + H.esc(w('close')) + '</button></div>', 'st-sheet--full');
    var kb = $('[data-pf="kyc"]', p); if (kb) kb.onclick = function () { H.close(p); flow(); };
    $('[data-pf="read"]', p).onclick = function () { readAgreement(); };
    var pb = $('[data-pf="pdf"]', p); if (pb) pb.onclick = function () { fileView({ which: 'pdf' }, w('open_copy')); };
    $$('[data-proof]', p).forEach(function (b) { b.onclick = function () { fileView({ payout_id: b.dataset.proof }, w('proof')); }; });
  }
  function payRow(r) {
    return '<div class="kyc-pay"><div><b>₹' + H.inr(r.amount) + '</b> <span class="st-muted">· ' + H.esc(w('pay_for', { m: month(r.period) })) + '</span>' +
      '<div class="st-muted st-small">' + H.esc(w('paid_on', { d: H.dm(r.paid_on) })) + ' · ' + H.esc(L().mode[r.mode] || r.mode) + (r.ref ? ' · ' + H.esc(r.ref) : '') + '</div>' + (r.note ? '<div class="st-small">' + H.esc(r.note) + '</div>' : '') + '</div>' +
      (r.has_proof ? '<button class="st-btn st-btn--sm" data-proof="' + H.esc(r.payout_id) + '">' + H.esc(w('proof')) + '</button>' : '') + '</div>';
  }
  /** A picture or PDF from the server (his signed copy, the proof of a payout). */
  function fileView(args, title) {
    var p = H.sheet('<h2>' + H.esc(title) + '</h2><div id="kyc-fv" class="st-muted">…</div><div class="st-row"><button class="st-btn st-btn--grow" data-x>' + H.esc(w('close')) + '</button></div>', 'st-sheet--full');
    H.api('f.st.kyc.file', args).then(function (j) {
      var b = $('#kyc-fv', p); if (!b) return;
      if (!j.ok || !j.data) { b.textContent = errOf(j); return; }
      if (/^data:application\/pdf/.test(j.data)) {
        var url = ''; try { var bin = atob(j.data.split(',')[1]), arr = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i); url = URL.createObjectURL(new Blob([arr], { type: 'application/pdf' })); } catch (e) { url = j.data; }
        b.innerHTML = '<a class="st-btn st-btn--primary st-btn--big" href="' + url + '" target="_blank" rel="noopener" download="AP-Villas-agreement.pdf">PDF ↓</a>';
      } else b.innerHTML = '<img src="' + j.data + '" alt="" style="max-width:100%;border-radius:12px;display:block">';
    });
  }
  /** The full agreement, Hindi or English. */
  function readAgreement() {
    var A = window.StaffAgreement; if (!A) return H.toast(w('e_agreement_old'), true);
    var lang = H.lang() === 'en' ? 'en' : 'hi';
    function body() { return A[lang].map(function (t, i) { return i === 0 ? '<h3>' + H.esc(t) + '</h3>' : '<p>' + H.esc(t) + '</p>'; }).join(''); }
    var p = H.sheet('<div class="st-lang" role="group"><button type="button" data-al="hi" aria-pressed="' + (lang === 'hi') + '">हिन्दी</button><button type="button" data-al="en" aria-pressed="' + (lang === 'en') + '">English</button></div>' +
      '<div class="kyc-doc" id="kyc-doc">' + body() + '<p class="st-muted st-small">' + H.esc(A.version) + '</p></div><div class="st-row"><button class="st-btn st-btn--grow" data-x>' + H.esc(w('close')) + '</button></div>', 'st-sheet--full');
    $$('[data-al]', p).forEach(function (b) { b.onclick = function () { lang = b.dataset.al; $$('[data-al]', p).forEach(function (y) { y.setAttribute('aria-pressed', y === b); }); $('#kyc-doc', p).innerHTML = body() + '<p class="st-muted st-small">' + H.esc(A.version) + '</p>'; }; });
  }

  /** Reads a picked file: a photo is made smaller to send (max 2000 px, JPEG); a PDF is sent as it is. */
  function readFile(file) {
    return new Promise(function (res, rej) {
      if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '')) {
        if (file.size > 2000000) return rej(new Error('big'));
        var fr = new FileReader(); fr.onload = function () { res({ data: String(fr.result).replace(/^data:[^;]*;/, 'data:application/pdf;'), pdf: true }); }; fr.onerror = function () { rej(new Error('file')); }; fr.readAsDataURL(file); return;
      }
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var sc = Math.min(1, 2000 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.round(im.naturalWidth * sc); c.height = Math.round(im.naturalHeight * sc);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        var q = 0.9, out = c.toDataURL('image/jpeg', q); while (out.length > 2700000 && q > 0.5) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
        res({ data: out, pdf: false });
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('file')); };
      im.src = url;
    });
  }

  /** The 4 steps. Each step is saved on the server as he goes, so he can stop and come back. */
  function flow(startAt) {
    var x = k() || {}, step = startAt || (!(x.has_front && (x.front_type === 'application/pdf' || x.has_back)) ? 1 : !x.family ? 2 : 3), agreed = false, strokes = 0;
    var p = H.sheet('<div id="kyc-f"></div>', 'st-sheet--full');
    var box = $('#kyc-f', p);
    function bar() { return '<div class="kyc-steps">' + [1, 2, 3, 4].map(function (n) { return '<i class="' + (n < step ? 'done' : n === step ? 'on' : '') + '"></i>'; }).join('') + '</div><p class="kyc-stepn">' + H.esc(w('step', { n: step })) + '</p>'; }
    function nav(nextLbl, nextId) { return '<div class="st-err" id="kyc-e" role="alert"></div><div class="st-row">' + (step > 1 ? '<button class="st-btn" id="kyc-back">' + H.esc(w('backb')) + '</button>' : '<button class="st-btn" data-x>' + H.esc(H.t('cancel')) + '</button>') + '<button class="st-btn st-btn--primary st-btn--grow" id="' + nextId + '">' + H.esc(nextLbl) + '</button></div>'; }
    function err(j) { var e = $('#kyc-e', box); if (e) e.textContent = typeof j === 'string' ? j : errOf(j); }
    function go(n) { step = n; draw(); box.parentNode.scrollTop = 0; }
    function draw() {
      x = k() || {};
      if (step === 1) {
        var side = function (sd) {
          var has = sd === 'front' ? x.has_front : x.has_back, pdf = sd === 'front' && x.front_type === 'application/pdf';
          if (sd === 'back' && x.front_type === 'application/pdf') return '<div class="kyc-side kyc-side--ok"><b>' + H.esc(w('back')) + '</b><span>' + H.esc(w('pdf_ok')) + '</span></div>';
          return '<div class="kyc-side' + (has ? ' kyc-side--ok' : '') + '"><b>' + H.esc(w(sd)) + (has ? ' · ' + H.esc(w('saved')) + (pdf ? ' (PDF)' : '') : '') + '</b>' +
            '<div class="st-grid2"><label class="st-btn sp-shot__btn">' + ic(CAM) + '<span>' + H.esc(has ? w('change') : w('cam')) + '</span><input type="file" accept="image/*" capture="environment" data-side="' + sd + '" hidden></label>' +
            '<label class="st-btn sp-shot__btn">' + ic(GAL) + '<span>' + H.esc(w('gal')) + '</span><input type="file" accept="image/*,application/pdf" data-side="' + sd + '" hidden></label></div></div>';
        };
        box.innerHTML = bar() + '<h2>' + ic(IDC) + ' ' + H.esc(w('st1')) + '</h2><p class="st-muted">' + H.esc(w('st1_help')) + '</p>' + side('front') + side('back') + nav(w('next'), 'kyc-n1');
        $$('input[type=file]', box).forEach(function (inp) {
          inp.onchange = function () {
            var f = this.files && this.files[0], sd = this.dataset.side; this.value = ''; if (!f) return;
            var lbl = this.parentNode; lbl.classList.add('is-busy'); $('span', lbl).textContent = w('uploading');
            readFile(f).then(function (r) {
              if (sd === 'back' && r.pdf) { err(w('e_file')); draw(); return; }
              return H.api('f.st.kyc.doc', { side: sd, file: r.data }).then(function (j) { if (!j.ok) { draw(); return err(j); } store(j); draw(); });
            }, function (e2) { draw(); err(w(e2 && e2.message === 'big' ? 'e_big' : 'e_file')); });
          };
        });
        $('#kyc-n1', box).onclick = function () { var y = k() || {}; if (!(y.has_front && (y.front_type === 'application/pdf' || y.has_back))) return err(w('e_need_doc')); go(2); };
      } else if (step === 2) {
        var f0 = x.family || {};
        box.innerHTML = bar() + '<h2>' + ic(USER) + ' ' + H.esc(w('st2')) + '</h2><p class="st-muted">' + H.esc(w('st2_help')) + '</p>' +
          '<label class="st-field">' + H.esc(w('fam_name')) + '<input id="kyc-fn" maxlength="60" autocomplete="off" value="' + H.esc(f0.name || '') + '"></label>' +
          '<label class="st-field">' + H.esc(w('fam_rel')) + '<select id="kyc-fr"><option value="">' + H.esc(w('choose')) + '</option>' + REL.map(function (r) { return '<option value="' + r + '"' + (f0.relation === r ? ' selected' : '') + '>' + H.esc(L().rel[r]) + '</option>'; }).join('') + '</select></label>' +
          '<label class="st-field">' + H.esc(w('fam_phone')) + '<input id="kyc-fp" type="tel" inputmode="numeric" maxlength="14" placeholder="98XXXXXXXX" value="' + H.esc(f0.phone || '') + '"></label>' + nav(w('next'), 'kyc-n2');
        $('#kyc-back', box).onclick = function () { go(1); };
        $('#kyc-n2', box).onclick = function () {
          var btn = this, name = $('#kyc-fn', box).value.trim(), rel = $('#kyc-fr', box).value, ph = $('#kyc-fp', box).value.replace(/\D/g, '').slice(-10);
          if (name.length < 2) return err(w('e_fam_name')); if (!rel) return err(w('e_fam_rel')); if (ph.length !== 10) return err(w('e_fam_phone'));
          btn.disabled = true;
          H.api('f.st.kyc.family', { name: name, relation: rel, phone: ph }).then(function (j) { btn.disabled = false; if (!j.ok) return err(j); store(j); go(3); });
        };
      } else if (step === 3) {
        box.innerHTML = bar() + '<h2>' + ic(IDC) + ' ' + H.esc(w('st3')) + '</h2><p class="st-muted">' + H.esc(w('st3_help')) + '</p>' +
          '<label class="kyc-agree"><input type="checkbox" id="kyc-ag"' + (agreed ? ' checked' : '') + '><span>' + H.esc(w('agree')) + ' <button type="button" class="st-link" id="kyc-read">' + H.esc(w('read')) + '</button></span></label>' + nav(w('next'), 'kyc-n3');
        $('#kyc-back', box).onclick = function () { go(2); };
        $('#kyc-read', box).onclick = function (e) { e.preventDefault(); e.stopPropagation(); readAgreement(); };
        $('#kyc-ag', box).onchange = function () { agreed = this.checked; };
        $('#kyc-n3', box).onclick = function () { if (!agreed) return err(w('e_agree')); go(4); };
      } else if (step === 4) {
        box.innerHTML = bar() + '<h2>' + ic(PEN) + ' ' + H.esc(w('st4')) + '</h2><p class="st-muted">' + H.esc(w('st4_help')) + '</p>' +
          '<div class="kyc-sig"><canvas id="kyc-cv" width="600" height="220" aria-label="' + H.esc(w('sign_here')) + '"></canvas><span class="kyc-sig__hint" id="kyc-hint">' + H.esc(w('sign_here')) + '</span><button type="button" class="st-link kyc-sig__clr" id="kyc-clr">' + H.esc(w('clear')) + '</button></div>' +
          '<label class="st-field">' + H.esc(w('full_name')) + '<input id="kyc-nm" maxlength="60" autocomplete="name" value="' + H.esc(x.sign_name || '') + '"></label>' + nav(w('submit'), 'kyc-n4');
        $('#kyc-back', box).onclick = function () { go(3); };
        var cv = $('#kyc-cv', box), cx = cv.getContext('2d'), drawing = false, last = null;
        function blank() { cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.strokeStyle = '#12301F'; cx.lineWidth = 4; cx.lineCap = 'round'; cx.lineJoin = 'round'; strokes = 0; $('#kyc-hint', box).hidden = false; }
        function pt(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }; }
        blank();
        cv.addEventListener('pointerdown', function (e) { e.preventDefault(); drawing = true; last = pt(e); try { cv.setPointerCapture(e.pointerId); } catch (x2) {} $('#kyc-hint', box).hidden = true; });
        cv.addEventListener('pointermove', function (e) { if (!drawing) return; e.preventDefault(); var q = pt(e); cx.beginPath(); cx.moveTo(last.x, last.y); cx.lineTo(q.x, q.y); cx.stroke(); last = q; strokes++; });
        ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { cv.addEventListener(ev, function () { drawing = false; }); });
        $('#kyc-clr', box).onclick = blank;
        $('#kyc-n4', box).onclick = function () {
          var btn = this, nm = $('#kyc-nm', box).value.trim();
          if (strokes < 12) return err(w('e_sign')); if (nm.length < 2) return err(w('e_sign_name'));
          if (!agreed) { go(3); return; }
          btn.disabled = true;
          H.api('f.st.kyc.submit', { agree: true, agreement_version: window.StaffAgreement.version, agreement_text: agreementText(), signature: cv.toDataURL('image/png'), sign_name: nm, device: String(navigator.userAgent || '').slice(0, 120) }).then(function (j) {
            btn.disabled = false;
            if (!j.ok) { if (j.code === 'need_doc') return go(1); if (j.code === 'need_family') return go(2); return err(j); }
            store(j); step = 5; box.innerHTML = '<div class="kyc-done">' + ic('M5 12l5 5L20 7') + '<h2>' + H.esc(w('done_t')) + '</h2><p>' + H.esc(w('done_s')) + '</p><button class="st-btn st-btn--primary st-btn--big" data-x>' + H.esc(w('ok')) + '</button></div>';
            H.render();
          });
        };
      }
    }
    draw();
  }

  /** On the sign-in screen: the first sign-in with the owner's code. onIn(j) gets the login answer. */
  function setupForm(onIn, presetId) {
    var p = H.sheet('<h2>' + H.esc(w('setup_t')) + '</h2><p class="st-muted">' + H.esc(w('setup_help')) + '</p>' +
      '<label class="st-field">' + H.esc(H.t('mobile')) + '<input id="su-id" type="tel" inputmode="numeric" autocomplete="username" maxlength="14" placeholder="98XXXXXXXX" value="' + H.esc(presetId || '') + '"></label>' +
      '<label class="st-field">' + H.esc(w('code')) + '<input id="su-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="8"></label>' +
      '<label class="st-field">' + H.esc(w('new_pin')) + '<input id="su-pin" type="password" inputmode="numeric" autocomplete="new-password" maxlength="12"></label>' +
      '<label class="st-field">' + H.esc(w('pin2')) + '<input id="su-pin2" type="password" inputmode="numeric" autocomplete="new-password" maxlength="12"></label>' +
      '<div class="st-err" id="su-e" role="alert"></div><div class="st-row"><button class="st-btn" data-x>' + H.esc(H.t('cancel')) + '</button><button class="st-btn st-btn--primary st-btn--grow" id="su-go">' + H.esc(w('setup_go')) + '</button></div>', 'st-sheet--full');
    $('#su-go', p).onclick = function () {
      var e = $('#su-e', p), id = $('#su-id', p).value.replace(/\D/g, '').slice(-10), code = $('#su-code', p).value.replace(/\D/g, ''), pin = $('#su-pin', p).value.trim(), pin2 = $('#su-pin2', p).value.trim();
      if (id.length !== 10 || code.length !== 8) return (e.textContent = w('e_bad_setup'));
      if (!/^\d{6,12}$/.test(pin)) return (e.textContent = w('e_pin_len'));
      if (pin !== pin2) return (e.textContent = w('e_pin_match'));
      var btn = this; btn.disabled = true; e.textContent = '';
      H.api('f.st.setup', { login_id: id, code: code, pin: pin }).then(function (j) {
        btn.disabled = false;
        if (!j.ok) return (e.textContent = errOf(j));
        H.close(p); onIn(j);
      });
    };
  }

  window.StaffProfile = { init: function (h) { H = h; }, banner: banner, wire: wire, open: open, flow: flow, setupForm: setupForm, label: function () { return w('profile'); }, firstLabel: function () { return w('first'); } };
})();
