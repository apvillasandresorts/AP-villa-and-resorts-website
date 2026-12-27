/**
 * AP Villas staff app (www.apvillasandresorts.in/staff/), Hindi first. Back end: docs/founder-os/FoStaff.gs (actions f.st.*).
 * The phone keeps only a staff session token (7 days, ended by the server) and the screen language. Every action is checked on the
 * server, which sends the staff only what they may see: what is left to collect (never totals) and a guest's number from the day before check-in.
 * ?demo=1 shows the app with sample data (staff/demo.js), nothing is sent or saved.
 */
(function () {
  'use strict';
  var DIRECT = 'https://script.google.com/macros/s/AKfycbzmtIwOzGohnjEOfp7RZ1cU8JtwkCb6mEZiHEa8j_gknh-zkVbHz4oEV1Mu5xTaNpo7/exec';
  var API = location.hostname === 'localhost' || location.hostname === '127.0.0.1' ? DIRECT : '/api/fo';
  if (location.hostname === 'localhost' && location.port === '3100') API = '/api';   // tests/founder/dev-server.mjs
  var I = window.StaffI18n, MENU = window.StaffMenu || [], DEMO = /[?&]demo=1\b/.test(location.search);
  var root = document.getElementById('st-root');
  var S = { token: get('st_t'), staff: JSON.parse(get('st_s') || 'null'), lang: get('st_lang') || 'hi', data: null, tab: location.hash.replace('#', ''), loadedAt: 0, thumbs: {}, busy: 0 };
  var AS_MGR = /[?&]as=manager\b/.test(location.search);   // opened from Admin login → Staff manager
  if (DEMO) { S.token = 'demo'; S.staff = null; }

  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function t(k, o) { return I.t(S.lang, k, o); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  function inr(n) { return Math.round(Number(n) || 0).toLocaleString('en-IN'); }
  function loc() { return I.locale(S.lang); }
  function dm(d, wd) { var x = new Date(String(d).slice(0, 10) + 'T00:00:00Z'); return isNaN(x) ? d : x.toLocaleDateString(loc(), Object.assign({ day: 'numeric', month: 'short', timeZone: 'UTC' }, wd ? { weekday: 'short' } : {})); }
  function hm(ts) { return I.time(S.lang, ts); }
  function nm(s) { return I.name(S.lang, s); }
  function addDays(d, n) { return new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10); }
  function today() { return S.data ? S.data.today : new Date(Date.now() + 330 * 6e4).toISOString().slice(0, 10); }
  function waNum(p) { var d = String(p || '').replace(/\D/g, ''); if (d.length === 10) d = '91' + d; return d.length >= 11 ? d : ''; }
  function toast(msg, bad) { var x = document.createElement('div'); x.className = 'st-toast' + (bad ? ' bad' : ''); x.setAttribute('role', 'status'); x.textContent = msg; document.body.appendChild(x); setTimeout(function () { x.remove(); }, bad ? 6000 : 3000); }
  function errText(j) { if (!j) return t('e_generic'); var k = 'e_' + (j.code || ''); var s = I.t(S.lang, k); return s !== k ? s : (j.error || t('e_generic')); }
  function busy(on) { S.busy += on ? 1 : -1; document.documentElement.classList.toggle('st-busy', S.busy > 0); }
  var IC = {
    phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z',
    wa: 'M3 21l1.7-5A8.5 8.5 0 1 1 8 19.3L3 21zM9 8.5c0 3 2.5 6.5 6.5 6.5l1-1.5-2-1-1 1c-1-.5-2.5-2-3-3l1-1-1-2L9 8.5z',
    shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3zM9 12l2 2 4-4',
    bell: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0',
    cam: 'M3 8a2 2 0 0 1 2-2h2l1.5-2h7L17 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    today: 'M4 5h16v15H4zM4 9h16M8 3v4M16 3v4', cal: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4M7 14h2M11 14h2M15 14h2M7 17h2M11 17h2',
    bill: 'M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4', menu: 'M12 5h.01M12 12h.01M12 19h.01', check: 'M5 12l5 5L20 7', rupee: 'M6 4h12M6 9h12M6 4c6 0 8 2 8 5s-2 5-8 5l8 6',
    door: 'M14 4H5v16h9M10 12h11M18 9l3 3-3 3', share: 'M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', x: 'M18 6 6 18M6 6l12 12', refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
    learn: 'M2 9l10-5 10 5-10 5zM6 11v5c2 2 10 2 12 0v-5M22 9v6', home: 'M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10',
    cup: 'M4 8h13v5a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6zM17 9h1.5a2.5 2.5 0 0 1 0 5H17M8 2v3M12 2v3', note: 'M5 3h10l4 4v14H5zM14 3v5h5M8 12h8M8 16h6',
  };
  function icon(n) { return '<svg class="st-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="' + IC[n] + '"/></svg>'; }
  // easy home screen + Hindi voice (staff/home.js, staff/voice.js). What this caretaker may see: data.access, set in Founder OS and enforced by the server (FoStaffAccess.gs)
  var HOME = window.StaffHome, VOICE = window.StaffVoice;
  function can(k) { var a = S.data && S.data.access; return !a || a[k] !== false; }
  function simple() { return !!HOME && can('simple'); }
  function sayBtn(attr, label) { return HOME && VOICE ? '<button type="button" class="st-say" ' + attr + ' aria-label="' + esc(label || HOME.w('listen')) + '">' + HOME.icon('speaker') + '</button>' : ''; }
  function go(tab, auto) { if (VOICE) VOICE.stop(); S.tab = tab; S.auto = !!auto; history.replaceState(null, '', (DEMO ? location.search : location.pathname) + '#' + tab); render(); window.scrollTo(0, 0); }
  if (HOME) HOME.init({ t: t, nm: nm, esc: esc, icon: icon, dm: dm, hm: hm, inr: inr, today: today, addDays: addDays, lang: function () { return S.lang; }, data: function () { return S.data; }, staff: function () { return S.staff; },
    go: go, autoplay: function () { var a = S.auto; S.auto = false; return a; }, bookingCard: function (b) { return bookingCard(b); }, wireCards: function (el) { wireCards(el); }, placesStatus: function () { return placesStatus(); },
    placeName: function (b) { return placeName(b); }, issueForm: function () { issueForm(); }, guestReview: function (b, co) { guestReview(b, co); }, bfDescribe: function (o) { return bfDescribe(o); } });
  var PAY = window.StaffPay;   // staff/pay.js: money received (UPI with screenshot + cash, split)
  if (PAY) PAY.init({ t: t, nm: nm, esc: esc, api: api, sheet: sheet, close: close, toast: toast, errText: errText, inr: inr, icon: icon, hm: hm, dm: dm, lang: function () { return S.lang; }, data: function () { return S.data; } });
  var IDS = window.StaffIds;   // staff/ids.js: guest ID check and missing ID photos (FoGuestIds.gs)
  if (IDS) IDS.init({ t: t, nm: nm, esc: esc, api: api, sheet: sheet, close: close, toast: toast, errText: errText, icon: icon, hm: hm, dm: dm, lang: function () { return S.lang; }, data: function () { return S.data; }, render: function () { render(); } });
  var SUP = window.StaffSupplies;   // staff/supplies.js: ask for supplies, claim bills he paid (FoSupplies.gs)
  if (SUP) SUP.init({ t: t, nm: nm, esc: esc, api: api, sheet: sheet, close: close, toast: toast, errText: errText, inr: inr, icon: icon, hm: hm, dm: dm, lang: function () { return S.lang; }, data: function () { return S.data; }, render: function () { render(); } });
  var ACAD = window.StaffAcademy;   // staff/academy.js: training courses, exams and manuals (FoAcademy.gs)
  if (ACAD) ACAD.init({ t: t, esc: esc, api: api, sheet: sheet, close: close, toast: toast, errText: errText, icon: icon, dm: dm, lang: function () { return S.lang; }, demo: function () { return DEMO; } });

  // ------------------------------------------------------------ server ------------------------------------------------------------
  function api(action, body) {
    if (DEMO) return window.StaffDemo.api(action, body || {});
    var payload = Object.assign({ action: action }, body || {});
    if (S.token && action !== 'f.st.login') payload.token = S.token;
    var opts = { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' };
    busy(true);
    return fetch(API, opts).catch(function () { return API === DIRECT ? Promise.reject(new Error('net')) : fetch(DIRECT, opts); })
      .then(function (r) { if (!r.ok) throw new Error('net'); return r.json(); })
      .then(function (j) {
        busy(false);
        if (j.auth === false && action === 'f.st.login') return { ok: false, code: 'server' };   // the server does not have the staff portal yet
        if (j.auth === false) { signOut(t('e_signed_out')); throw new Error('signed out'); }
        if (j.ok === false && j.error === 'Unknown action.') j.code = 'server';
        return j;
      }, function (e) { busy(false); if (e && e.message === 'signed out') throw e; return { ok: false, code: 'net' }; });
  }
  function load(quiet) {
    if (!quiet && !S.data) root.innerHTML = '<div class="st-loading"><div class="st-spin"></div></div>';
    return api('f.st.home').then(function (j) {
      if (!j.ok) { if (!S.data) root.innerHTML = '<div class="st-loading"><p>' + esc(errText(j)) + '</p><button class="st-btn st-btn--primary" id="st-retry">' + esc(t('refresh')) + '</button></div>', $('#st-retry').onclick = function () { load(); }; else toast(errText(j), true); return; }
      S.data = j; S.loadedAt = Date.now();
      if (j.staff) { S.staff = j.staff; if (!get('st_lang') && j.staff.lang) S.lang = j.staff.lang; if (!DEMO) set('st_s', JSON.stringify(j.staff)); }
      if (isMgr() && !S.mgrStart) { S.mgrStart = 1; if (!/^#\w/.test(location.hash)) S.tab = window.StaffManager.home; }
      render();
    }).catch(function () {});
  }
  function signOut(msg) { if (!DEMO) { set('st_t', null); set('st_s', null); } S.token = null; S.data = null; if (window.StaffManager) window.StaffManager.reset(); if (ACAD) ACAD.reset(); renderLogin(msg); }

  // ------------------------------------------------------------ sign-in ------------------------------------------------------------
  function langSwitch() { return '<div class="st-lang" role="group" aria-label="' + esc(t('language')) + '">' + I.LANGS.map(function (l) { return '<button type="button" data-lang="' + l[0] + '" aria-pressed="' + (S.lang === l[0]) + '">' + esc(l[1]) + '</button>'; }).join('') + '</div>'; }
  function wireLang(el) { $$('[data-lang]', el).forEach(function (b) { b.onclick = function () { S.lang = b.dataset.lang; set('st_lang', S.lang); document.documentElement.lang = S.lang; if (S.token && !DEMO) api('f.st.lang', { lang: S.lang }); render(); }; }); }
  function renderLogin(msg) {
    document.documentElement.lang = S.lang;
    var h = new Date().getHours(), greet = t(h >= 4 && h < 12 ? 'greet_morning' : h < 17 ? 'greet_day' : h < 21 ? 'greet_evening' : 'greet_night');
    var dateTxt = ''; try { dateTxt = new Date().toLocaleDateString(S.lang === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long' }); } catch (e) {}
    var diyas = ''; for (var i = 0; i < 7; i++) diyas += '<span class="st-diya" style="--x:' + (8 + i * 14) + '%;--d:' + (i * 1.7).toFixed(1) + 's;--s:' + (0.7 + (i % 3) * 0.2).toFixed(1) + '"></span>';
    root.innerHTML = '<main class="st-login">' +
      '<div class="st-login__sky" aria-hidden="true"><div class="st-login__sun"></div>' + diyas +
        '<svg class="st-login__temple" viewBox="0 0 400 120" preserveAspectRatio="xMidYMax slice"><path d="M0 120V96h40l10-14h18l8-20h10l8 20h18l10 14h40V78l14-16 10-30 6-18 4-14 4 14 6 18 10 30 14 16v18h40l10-14h18l8-20h10l8 20h18l10 14h40v24z"/><path class="st-login__flag" d="M200 0v-6l14 5-14 5z"/></svg></div>' +
      '<div class="st-login__card">' + langSwitch() +
      '<div class="st-login__logo-wrap"><span class="st-login__halo"></span><img src="/assets/brand/logo-emblem-512.webp" alt="" width="84" height="84" class="st-login__logo"></div>' +
      '<p class="st-login__greet">' + esc(greet) + '</p>' +
      '<h1>' + esc(t(AS_MGR ? 'm_login_title' : 'login_title')) + '</h1><p class="st-muted">' + esc(t('brand')) + ' · ' + esc(t(AS_MGR ? 'm_login_sub' : 'login_sub')) + '</p>' + (dateTxt ? '<p class="st-login__date">' + esc(dateTxt) + '</p>' : '') +
      '<form id="st-lf" novalidate><label class="st-field st-field--ic"><span class="st-field__lbl">' + esc(t('mobile')) + '</span><span class="st-field__box"><svg class="st-ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/></svg><input id="st-id" type="tel" inputmode="numeric" autocomplete="username" maxlength="14" placeholder="98XXXXXXXX" value="' + esc(S.staff ? S.staff.login_id : '') + '"></span></label>' +
      '<label class="st-field st-field--ic"><span class="st-field__lbl">' + esc(t('pin')) + '</span><span class="st-field__box"><svg class="st-ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg><input id="st-pin" type="password" inputmode="numeric" autocomplete="current-password" maxlength="12" pattern="[0-9]*"></span>' +
        '<span class="st-pindots" id="st-dots" aria-hidden="true"></span></label>' +
      '<label class="st-check"><input type="checkbox" id="st-show"> ' + esc(t('show_pin')) + '</label>' +
      '<div class="st-err" id="st-err" role="alert">' + esc(msg || '') + '</div><button class="st-btn st-btn--primary st-btn--big st-btn--shine" type="submit">' + esc(t('login_btn')) + '</button></form>' +
      '<p class="st-muted st-small">' + esc(t('login_help')) + '</p></div></main>';
    var dots = $('#st-dots'), pinEl = $('#st-pin');
    function paintDots() { var n = pinEl.value.length, o = ''; for (var k = 0; k < Math.max(6, n); k++) o += '<i' + (k < n ? ' class="on"' : '') + '></i>'; dots.innerHTML = o; }
    pinEl.addEventListener('input', paintDots); paintDots();
    if (msg) { var card = $('.st-login__card'); card.classList.add('st-shake'); setTimeout(function () { card.classList.remove('st-shake'); }, 600); }
    wireLang(root);
    $('#st-show').onchange = function () { $('#st-pin').type = this.checked ? 'text' : 'password'; };
    $('#st-lf').onsubmit = function (e) {
      e.preventDefault();
      var id = $('#st-id').value.replace(/\D/g, ''), pin = $('#st-pin').value.trim(), err = $('#st-err');
      if (id.length < 10 || !pin) { err.textContent = t('e_bad'); return; }
      err.textContent = '';
      api('f.st.login', { login_id: id, pin: pin }).then(function (j) {
        if (!j.ok) { err.textContent = errText(j); $('#st-pin').value = ''; paintDots(); var c = $('.st-login__card'); c.classList.remove('st-shake'); void c.offsetWidth; c.classList.add('st-shake'); return; }
        S.token = j.token; S.staff = j.staff; set('st_t', j.token); set('st_s', JSON.stringify(j.staff));
        if (!get('st_lang')) { S.lang = j.staff.lang || 'hi'; }
        S.data = null; if (isMgr() && !location.hash) S.tab = window.StaffManager.home; load();
      });
    };
  }

  // ------------------------------------------------------------ shell ------------------------------------------------------------
  var TABS = [['today', 'today', 'tab_today'], ['cal', 'cal', 'tab_cal'], ['photos', 'cam', 'tab_photos'], ['bills', 'bill', 'tab_bills']].concat(window.StaffAcademy ? [['learn', 'learn', 'tab_learn']] : []);
  // a staff manager (role set in Founder OS) gets only the manager tabs (for now: Cameras and Alerts): staff/manager.js
  function isMgr() { return !!(S.staff && S.staff.role === 'manager' && window.StaffManager); }
  /** Bottom bar: Home first on the easy screen; Calendar and Bills only when Founder OS allows them (Bills is a Home button on the easy screen). */
  function navTabs() {
    if (isMgr()) return window.StaffManager.tabs;
    var list = TABS.filter(function (x) { return (x[0] !== 'cal' || can('calendar')) && (x[0] !== 'bills' || (can('bills') && !simple())); });
    return simple() ? [['home', 'home', 'tab_home']].concat(list) : list;
  }
  function tabsNow() { var n = navTabs(); return isMgr() || !simple() ? n : n.concat([['work'], ['guests'], ['guest'], ['sup']], can('bills') ? [['bills']] : []); }
  function tabLabel(k) { return k === 'tab_home' && HOME ? HOME.w('home') : t(k); }
  function render() {
    document.documentElement.lang = S.lang;
    if (!S.token) return renderLogin();
    if (!S.data) return load();
    if (AS_MGR && S.staff && !isMgr()) return renderNotMgr();   // Staff manager door, but this login is a caretaker
    if (!AS_MGR && S.staff && isMgr()) return renderNotStaff();   // Staff door, but this login is the Chief Surveillance Officer (cameras only)
    if (!S.tab) S.tab = simple() ? 'home' : 'today';
    if (!tabsNow().some(function (x) { return x[0] === S.tab; })) S.tab = isMgr() ? window.StaffManager.home : simple() ? 'home' : 'today';
    var d = S.data, mins = Math.round((Date.now() - S.loadedAt) / 6e4);
    root.innerHTML = (DEMO ? '<div class="st-demo">' + esc(t('demo_banner')) + '</div>' : '') +
      '<header class="st-head"><img src="/assets/brand/logo-emblem-96.webp" alt="" width="40" height="40"><div class="st-head__txt"><b>' + esc(t('hello', { name: nm((S.staff && S.staff.name) || '') })) + '</b><span>' + esc(dm(d.today, true)) + ' · ' + esc(t('updated', { when: mins < 1 ? t('just_now') : t('min_ago', { n: mins }) })) + '</span></div>' +
      (HOME && VOICE && !isMgr() ? '<button class="st-headsay" id="st-say">' + HOME.icon('speaker') + '<span>' + esc(HOME.w('listen')) + '</span></button>' : '') +
      '<button class="st-iconbtn" id="st-reload" aria-label="' + esc(t('refresh')) + '">' + icon('refresh') + '</button><button class="st-iconbtn" id="st-more" aria-label="' + esc(t('language')) + '">' + icon('menu') + '</button></header>' +
      (simple() && !isMgr() && S.tab !== 'home' ? '<button class="st-homebar" id="st-home">' + icon('home') + '<span>' + esc(HOME.w('go_home')) + '</span></button>' : '') +
      '<main class="st-main' + (simple() && !isMgr() ? ' st-main--easy' : '') + '" id="st-view"></main>' +
      '<nav class="st-nav' + (isMgr() ? ' st-nav--mgr' : '') + (simple() && !isMgr() ? ' st-nav--easy' : '') + '">' + navTabs().map(function (x) { return '<button data-tab="' + x[0] + '" aria-current="' + (S.tab === x[0] ? 'page' : 'false') + '">' + icon(x[1]) + '<span>' + esc(tabLabel(x[2])) + '</span>' + badgeFor(x[0]) + '</button>'; }).join('') + '</nav>';
    $$('[data-tab]').forEach(function (b) { b.onclick = function () { go(b.dataset.tab); }; });
    var hb = $('#st-home'); if (hb) hb.onclick = function () { go('home'); };
    var sb = $('#st-say'); if (sb) sb.onclick = function () { VOICE.say(HOME.screenSay(S.tab, $('#st-view')), { lang: S.lang, btn: sb }); };
    $('#st-reload').onclick = function () { load(true).then(function () { toast(t('updated', { when: t('just_now') })); }); };
    $('#st-more').onclick = moreSheet;
    (Object.assign({ today: viewToday, cal: viewCal, photos: viewPhotos, bills: viewBills, learn: function (el) { ACAD.view(el); } }, HOME && !isMgr() ? HOME.views : {}, isMgr() ? window.StaffManager.views : {}))[S.tab]($('#st-view'));
  }
  /** Opened from Admin login → Staff manager with a login whose role is not Staff manager: show nothing of the caretaker app. */
  function renderNotStaff() {
    root.innerHTML = '<main class="st-login"><div class="st-login__card"><img src="/assets/brand/logo-emblem-96.webp" alt="" width="64" height="64">' +
      '<h1>' + esc(t('m_not_staff')) + '</h1><p class="st-muted">' + esc(t('m_not_staff_help', { name: nm((S.staff && S.staff.name) || '') })) + '</p>' +
      '<a class="st-btn st-btn--primary st-btn--big" href="/staff/?as=manager">' + esc(t('m_go_cams')) + '</a>' +
      '<button class="st-btn st-btn--big" id="st-ns-out" style="margin-top:10px">' + esc(t('m_switch')) + '</button></div></main>';
    $('#st-ns-out').onclick = function () { signOut(); };
  }
  function renderNotMgr() {
    root.innerHTML = '<main class="st-login"><div class="st-login__card"><img src="/assets/brand/logo-emblem-96.webp" alt="" width="64" height="64">' +
      '<h1>' + esc(t('m_not_mgr')) + '</h1><p class="st-muted">' + esc(t('m_not_mgr_help', { name: nm((S.staff && S.staff.name) || '') })) + '</p>' +
      '<button class="st-btn st-btn--primary st-btn--big" id="st-nm-out">' + esc(t('m_switch')) + '</button></div></main>';
    $('#st-nm-out').onclick = function () { signOut(); };
  }
  function badgeFor(tab) {
    if (isMgr()) { var w = window.StaffManager.badge(tab); return w ? '<i class="st-dot">' + w + '</i>' : ''; }
    if (tab === 'photos') { var left = placesStatus().filter(function (p) { return !p.done; }).length; return left ? '<i class="st-dot">' + left + '</i>' : ''; }
    if (tab === 'today') { var n = S.data.bookings.filter(function (b) { return b.checkin === today() && !b.arrived; }).length; return n ? '<i class="st-dot">' + n + '</i>' : ''; }
    return '';
  }
  function moreSheet() {
    var p = sheet('<h2>' + esc(t('language')) + '</h2>' + langSwitch() + '<div class="st-stack"><button class="st-btn" id="st-m-ref">' + icon('refresh') + esc(t('refresh')) + '</button>' +
      (DEMO ? '' : '<button class="st-btn st-btn--danger" id="st-m-out">' + icon('door') + esc(t('logout')) + '</button>') + '</div><p class="st-muted st-small">' + esc(t('install_hint')) + '</p>');
    wireLang(p); $('#st-m-ref', p).onclick = function () { close(p); load(true); };
    var o = $('#st-m-out', p); if (o) o.onclick = function () { close(p); api('f.st.logout').then(function () { signOut(); }); };
  }
  function sheet(html, cls) {
    var w = document.createElement('div'); w.className = 'st-sheet-wrap';
    w.innerHTML = '<div class="st-sheet ' + (cls || '') + '" role="dialog" aria-modal="true"><button class="st-sheet__x st-iconbtn" data-x aria-label="' + esc(t('cancel')) + '">' + icon('x') + '</button>' + sayBtn('data-saysheet') + html + '</div>';
    var ss = $('[data-saysheet]', w); if (ss) { ss.classList.add('st-sheet__say'); ss.onclick = function () { VOICE.read($('.st-sheet', w), { lang: S.lang, btn: ss }); }; }
    document.body.appendChild(w); document.body.classList.add('st-noscroll');
    w.addEventListener('click', function (e) { if (e.target === w || e.target.closest('[data-x]')) close(w); });
    var f = $('input, button.st-btn', w); if (f && f.tagName === 'INPUT') setTimeout(function () { f.focus(); }, 60);
    return w;
  }
  function close(w) { if (VOICE && w && w.parentNode) VOICE.stop(); if (w && w.parentNode) w.remove(); if (!$('.st-sheet-wrap')) document.body.classList.remove('st-noscroll'); }

  // ------------------------------------------------------------ today ------------------------------------------------------------
  function collectPill(b) {
    var c = b.collect || {}, cls = { due: 'due', paid: 'ok', online: 'ok', ask: 'warn' }[c.state] || 'warn';
    if (c.state === 'off') return '';   // money turned off for this caretaker in Founder OS
    var txt = c.state === 'due' ? t('c_due', { amt: inr(c.amount) }) : c.state === 'paid' ? t('c_paid') : c.state === 'online' ? t('c_online') : t('c_ask');
    return '<span class="st-pill st-pill--' + cls + '">' + esc(txt) + '</span>';
  }
  function placeRaw(b) { return b.villa_name + (b.unit_name ? ' · ' + b.unit_name : ''); }
  function placeName(b) { return nm(placeRaw(b)); }
  function bookingCard(b) {
    var td = today(), st = placesStatus().filter(function (p) { return p.key === b.place; })[0];
    var who = b.guests_hidden ? '' : [t('adults', { n: b.adults || 0 })].concat(b.children ? [t('children', { n: b.children })] : []).join(', ');
    var phone = b.phone_hidden ? '' : b.phone ? '<div class="st-row">' + (can('call') ? '<a class="st-btn st-btn--soft" href="tel:' + esc(String(b.phone).replace(/[^\d+]/g, '')) + '">' + icon('phone') + esc(t('call')) + '</a>' : '') +
      (waNum(b.phone) && can('whatsapp') ? '<a class="st-btn st-btn--wa" href="https://wa.me/' + waNum(b.phone) + '" target="_blank" rel="noopener">' + icon('wa') + esc(t('whatsapp')) + '</a>' : '') + '<span class="st-phone">' + esc(b.phone) + '</span></div>'
      : '<div class="st-hint">' + esc(td >= b.phone_from ? t('no_phone') : t('phone_later', { date: dm(b.phone_from) })) + '</div>';
    var acts = [];
    if (!b.arrived && td >= addDays(b.checkin, -1)) acts.push('<button class="st-btn st-btn--primary" data-mark="arrived" data-id="' + esc(b.id) + '">' + icon('check') + esc(t('arrived_btn')) + '</button>');
    if (b.arrived && !b.left) acts.push('<button class="st-btn" data-mark="left" data-id="' + esc(b.id) + '">' + icon('door') + esc(t('left_btn')) + '</button>');
    if (can('money') && (b.collect && (b.collect.state === 'due' || (PAY && b.collect.state === 'ask' && (b.arrived || td >= b.checkin)))) || b.bills_due > 0) acts.push('<button class="st-btn st-btn--gold" data-pay="' + esc(b.id) + '">' + icon('rupee') + esc(t('pay_btn')) + '</button>');
    if (b.phone && can('whatsapp')) acts.push('<button class="st-btn" data-intro="' + esc(b.id) + '">' + icon('wa') + esc(t('intro_btn')) + '</button>');
    if (b.phone && can('whatsapp') && !b.arrived) acts.push('<button class="st-btn" data-eci="' + esc(b.id) + '">' + icon('wa') + esc(t('echeckin_btn')) + '</button>');
    if ((b.left || b.checkout < td) && !b.reviewed) acts.unshift('<button class="st-btn st-btn--primary" data-review="' + esc(b.id) + '">' + icon('check') + esc(t('rv_btn')) + '</button>');
    if (b.reviewed) acts.push('<span class="st-mark">' + icon('check') + esc(t('rv_done')) + '</span>');
    if (can('bills') && (td >= b.checkin || b.arrived) && b.checkout >= td) acts.push('<button class="st-btn" data-bill="' + esc(b.id) + '">' + icon('bill') + esc(t('bill_btn')) + '</button>');
    if (td >= addDays(b.checkin, -1) && b.checkout >= td) acts.push('<button class="st-btn" data-bf="' + esc(b.id) + '">' + icon('cup') + esc(t('bf_btn')) + '</button>');
    if (td >= addDays(b.checkin, -1)) acts.push('<button class="st-btn" data-note="' + esc(b.id) + '">' + icon('note') + esc(t('note_btn')) + '</button>');
    var marks = (b.arrived ? '<span class="st-mark">' + icon('check') + esc(t('arrived_at', { time: hm(b.arrived) })) + (!b.left && String(b.arrived).slice(0, 10) === td ? ' <button class="st-link" data-mark="arrived_undo" data-id="' + esc(b.id) + '">' + esc(t('undo')) + '</button>' : '') + '</span>' : '') +
      (b.left ? '<span class="st-mark' + (b.late ? ' st-mark--late' : '') + '">' + icon('door') + esc(t('left_at', { time: hm(b.left) }) + (b.late ? ' · ' + t('co_late_tag') : '')) + (String(b.left).slice(0, 10) === td ? ' <button class="st-link" data-mark="left_undo" data-id="' + esc(b.id) + '">' + esc(t('undo')) + '</button>' : '') + '</span>' : '');
    var ck = b.check ? '<button class="st-photo-line ' + (b.check.done >= b.check.total ? 'ok' : '') + '" data-check="' + esc(b.id) + '">' + icon('check') + esc(b.check.done >= b.check.total ? t('chk_done') : t('chk_status', { done: b.check.done, total: b.check.total })) + '</button>' : '';
    var ph = st && !b.arrived && b.checkin <= addDays(td, 1) ? '<button class="st-photo-line ' + (st.done ? 'ok' : '') + '" data-goto="photos">' + icon('cam') + esc(st.done ? t('photo_status_ok') : t('photo_status', { done: st.got, total: st.total }) + ' · ' + t('photo_before')) + '</button>' : '';
    return '<article class="st-card st-bk">' +
      '<div class="st-bk__top"><div><h3>' + esc(nm(b.guest) || '—') + '</h3><div class="st-muted">' + esc(placeName(b)) + '</div></div>' + collectPill(b) + sayBtn('data-saybk="' + esc(b.id) + '"') + '</div>' +
      '<div class="st-bk__dates"><b>' + esc(dm(b.checkin, true)) + '</b> → <b>' + esc(dm(b.checkout, true)) + '</b> · ' + esc(t('nights', { n: b.nights })) + (who ? ' · ' + esc(who) : '') + (b.channel ? ' · <span class="st-muted">' + esc(t('via', { ch: nm(b.channel) })) + '</span>' : '') + '</div>' +
      (b.tentative ? '<div class="st-warnline">' + esc(t('tentative')) + '</div>' : '') +
      (b.bills_due > 0 ? '<div class="st-warnline">' + esc(t('bills_due', { amt: inr(b.bills_due) })) + '</div>' : '') +
      (marks ? '<div class="st-marks">' + marks + '</div>' : '') + (PAY && can('money') ? PAY.lines(b) : '') + phone + ck + (IDS ? IDS.line(b) : '') + ph + bfBlock(b) + notesBlock(b) +
      (acts.length ? '<div class="st-actions">' + acts.join('') + '</div>' : '') + '</article>';
  }
  function section(title, list, empty, open) {
    if (!list.length && !empty) return '';
    return '<section class="st-sec"><h2>' + esc(title) + ' <small>' + list.length + '</small></h2>' + (list.length ? list.map(bookingCard).join('') : '<p class="st-empty">' + esc(empty) + '</p>') + '</section>';
  }
  function viewToday(el) {
    var td = today(), tm = addDays(td, 1), bk = S.data.bookings;
    var pendingRv = bk.filter(function (b) { return b.checkout < td && !b.reviewed; });
    var arrive = bk.filter(function (b) { return b.checkin === td; }), stay = bk.filter(function (b) { return b.checkin < td && b.checkout > td; }),
      leave = bk.filter(function (b) { return b.checkout === td; }), tomorrow = bk.filter(function (b) { return b.checkin === tm; }), later = bk.filter(function (b) { return b.checkin > tm; });
    var ps = placesStatus(), done = ps.filter(function (p) { return p.done; }).length;
    el.innerHTML = '<div class="st-summary">' +
      sum(arrive.length, t('s_arrive_today')) + sum(stay.length + arrive.filter(function (b) { return b.arrived; }).length, t('s_in_house')) + sum(leave.length, t('s_leave_today')) +
      '<button class="st-sum ' + (done === ps.length ? 'ok' : 'todo') + '" data-goto="photos"><b>' + done + '/' + ps.length + '</b><span>' + esc(t('tab_photos')) + '</span></button></div>' + (PAY ? PAY.summary() : '') +
      (S.data.blocks.filter(function (x) { return x.start <= td && x.end > td; }).map(function (x) { return '<div class="st-warnline">' + esc(nm(x.villa_name) + ' · ' + t('block_reason', { r: x.reason })) + '</div>'; }).join('')) +
      '<div class="st-row" style="margin-top:4px"><button class="st-btn st-btn--soft st-btn--grow" id="st-issue">' + icon('plus') + esc(t('is_btn')) + '</button></div>' + (SUP ? SUP.summary() : '') +
      ((S.data.issues || []).length ? '<section class="st-sec"><h2>' + esc(t('is_open')) + ' <small>' + S.data.issues.length + '</small></h2>' + S.data.issues.map(function (x) { var pl = S.data.places.filter(function (p) { return p.key === x.place; })[0]; return '<div class="st-warnline' + (x.severity === 'critical' ? ' st-warnline--bad' : '') + '">' + (x.urgent ? '⚠ ' : '') + esc(nm(pl ? pl.name : x.place) + ': ' + x.text) + (x.severity ? ' · ' + esc(t('sev_' + x.severity)) : '') + '</div>'; }).join('') + '</section>' : '') +
      bfToday() +
      section(t('rv_pending'), pendingRv) +
      section(t('s_arrive_today'), arrive, t('none_today')) + section(t('s_leave_today'), leave) + section(t('s_in_house'), stay) + section(t('s_tomorrow'), tomorrow) +
      section(t('s_upcoming'), later.slice(0, 25), t('none_upcoming'));
    wireCards(el); if (PAY) PAY.wireSummary(el); if (SUP) SUP.wireSummary(el);
    $('#st-issue', el).onclick = issueForm;
    function sum(n, label) { return '<div class="st-sum"><b>' + n + '</b><span>' + esc(label) + '</span></div>'; }
  }
  function byId(id) { return S.data.bookings.filter(function (b) { return b.id === id; })[0]; }
  function wireCards(el) {
    $$('[data-mark]', el).forEach(function (x) { x.onclick = function () {
      var b = byId(x.dataset.id);
      if (x.dataset.mark === 'left' && b && ((b.collect && b.collect.state === 'due') || b.bills_due > 0)) {
        var q = sheet('<h2>' + esc(t('co_title')) + '</h2>' + (b.collect.state === 'due' ? '<p class="st-warnline">' + esc(t('co_due', { amt: inr(b.collect.amount) })) + '</p>' : '') + (b.bills_due > 0 ? '<p class="st-warnline">' + esc(t('co_bills', { amt: inr(b.bills_due) })) + '</p>' : '') +
          '<div class="st-stack"><button class="st-btn st-btn--gold st-btn--big" id="co-pay">' + icon('rupee') + esc(t('co_collect')) + '</button><button class="st-btn" id="co-any">' + esc(t('co_anyway')) + '</button></div>');
        $('#co-pay', q).onclick = function () { close(q); if (b.collect.state === 'due') payStay(b); else billsFor(b); };
        $('#co-any', q).onclick = function () { close(q); guestReview(b, true); };
        return;
      }
      if (x.dataset.mark === 'arrived' && b && b.check && b.check.done < b.check.total) {
        var p = sheet('<h2>' + esc(t('chk_title')) + '</h2><p>' + esc(t('chk_incomplete', { done: b.check.done, total: b.check.total })) + '</p><div class="st-stack"><button class="st-btn st-btn--primary st-btn--big" id="ck-open">' + esc(t('chk_open')) + '</button><button class="st-btn" id="ck-any">' + esc(t('chk_yes')) + '</button></div>');
        $('#ck-open', p).onclick = function () { close(p); checklist(b); }; $('#ck-any', p).onclick = function () { close(p); mark(b.id, 'arrived'); };
        return;
      }
      if (x.dataset.mark === 'left' && b) return guestReview(b, true);
      mark(x.dataset.id, x.dataset.mark);
    }; });
    $$('[data-check]', el).forEach(function (x) { x.onclick = function () { checklist(byId(x.dataset.check)); }; });
    $$('[data-saybk]', el).forEach(function (x) { x.onclick = function () { var b = byId(x.dataset.saybk); if (b) HOME.say(HOME.bookingSay(b), x); }; });
    $$('[data-review]', el).forEach(function (x) { x.onclick = function () { guestReview(byId(x.dataset.review)); }; });
    $$('[data-pay]', el).forEach(function (x) { x.onclick = function () { var b = byId(x.dataset.pay); if (b.collect.state === 'due' || b.collect.state === 'ask') payStay(b); else billsFor(b); }; });
    $$('[data-intro]', el).forEach(function (x) { x.onclick = function () { guestMsg(byId(x.dataset.intro), 'intro'); }; });
    $$('[data-eci]', el).forEach(function (x) { x.onclick = function () { guestMsg(byId(x.dataset.eci), 'echeckin'); }; });
    $$('[data-bill]', el).forEach(function (x) { x.onclick = function () { billForm(byId(x.dataset.bill)); }; });
    $$('[data-bf]', el).forEach(function (x) { x.onclick = function () { breakfastSend(byId(x.dataset.bf)); }; });
    $$('[data-note]', el).forEach(function (x) { x.onclick = function () { noteForm(byId(x.dataset.note)); }; });
    $$('[data-bfs]', el).forEach(function (x) { x.onclick = function () { breakfastStatus(x.dataset.order, x.dataset.bfs, x); }; });
    $$('[data-goto]', el).forEach(function (x) { x.onclick = function () { S.tab = x.dataset.goto; render(); window.scrollTo(0, 0); }; });
    if (IDS) IDS.wire(el);
  }
  function mark(id, what) {
    api('f.st.mark', { booking_id: id, what: what }).then(function (j) {
      if (!j.ok) return toast(errText(j), true);
      var b = byId(id), k = what.replace('_undo', ''); b[k] = /_undo$/.test(what) ? '' : j.at; toast(t('mark_saved')); render();
    });
  }
  /** Room-ready checklist for one stay (the list is the founder's, from Founder OS): big ticks, saved one by one. */
  function checklist(b) {
    var defs = S.data.checklist || [];
    function name(id) { var d = defs.filter(function (x) { return x.id === id; })[0] || { en: id, hi: id }; return S.lang === 'en' ? d.en : (d.hi || d.en); }
    function rows() { return b.check.items.map(function (i) { return '<button type="button" class="st-tick' + (i.done ? ' on' : '') + '" data-it="' + esc(i.id) + '"><span class="st-tick__box">' + (i.done ? icon('check') : '') + '</span><span>' + esc(name(i.id)) + '</span>' + (i.qty ? '<b>× ' + i.qty + '</b>' : '') + '</button>'; }).join(''); }
    var p = sheet('<h2>' + esc(t('chk_title')) + '</h2><p class="st-muted">' + esc(nm(b.guest) + ' · ' + placeName(b) + ' · ' + t('adults', { n: b.adults }) + (b.children ? ', ' + t('children', { n: b.children }) : '')) + '</p><div id="ck-n" class="st-ckn"></div><div id="ck-list" class="st-ticks"></div><button class="st-btn st-btn--primary st-btn--big" data-x>' + esc(t('b_close')) + '</button>');
    function draw() {
      $('#ck-n', p).innerHTML = '<span class="st-pill st-pill--' + (b.check.done >= b.check.total ? 'ok' : 'due') + '">' + esc(b.check.done >= b.check.total ? t('chk_done') : t('chk_status', { done: b.check.done, total: b.check.total })) + '</span>';
      $('#ck-list', p).innerHTML = rows();
      $$('[data-it]', p).forEach(function (x) { x.onclick = function () {
        var it = b.check.items.filter(function (i) { return i.id === x.dataset.it; })[0], was = it.done; it.done = was ? '' : new Date().toISOString(); b.check.done += was ? -1 : 1; draw();
        api('f.st.check', { booking_id: b.id, item_id: it.id, done: !was }).then(function (j) { if (!j.ok) { it.done = was; b.check.done += was ? 1 : -1; draw(); toast(errText(j), true); } else if (j.check) { b.check = j.check; draw(); } });
      }; });
    }
    draw();
    p.addEventListener('click', function (e) { if (e.target === p || e.target.closest('[data-x]')) render(); });
  }
  /** End of stay: the caretaker's review of the guest (goes to Founder OS: relationship and return chance). */
  function nowHM() { var p = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' }).formatToParts(new Date()), h = '00', m = '00'; p.forEach(function (q) { if (q.type === 'hour') h = q.value === '24' ? '00' : q.value; if (q.type === 'minute') m = q.value; }); return h + ':' + m; }
  function lateAt(b, hmTxt) { var td = today(); return td > b.checkout || (td === b.checkout && hmTxt > '10:00'); }
  /** End of stay. With co: the check-out itself (the time the guest left) and the review together, in one step. */
  function guestReview(b, co) {
    if (!b) return;
    var v = { rating: 0, rules: [] };
    function seg(k, opts, label) { return '<div class="st-field">' + esc(t(label || ('rv_' + k))) + '<div class="st-grid3 st-grid3--tight">' + opts.map(function (o) { return '<button type="button" class="st-btn" data-f="' + k + '" data-v="' + o[0] + '" aria-pressed="false">' + esc(t(o[1])) + '</button>'; }).join('') + '</div></div>'; }
    var p = sheet('<h2>' + esc(t(co ? 'co_sheet_title' : 'rv_title')) + '</h2><p class="st-muted">' + esc(nm(b.guest) + ' · ' + placeName(b) + ' · ' + dm(b.checkin) + ' → ' + dm(b.checkout)) + '</p>' +
      (co ? '<div class="st-field">' + esc(t('co_time')) + '<div class="st-row"><input id="co-time" type="time" class="st-time" value="' + nowHM() + '"><button type="button" class="st-btn" id="co-now">' + esc(t('co_now')) + '</button></div><div class="st-warnline" id="co-late" hidden>' + esc(t('co_late')) + '</div></div><h3 class="st-subh">' + esc(t('rv_title')) + '</h3>' : '') +
      '<div class="st-field">' + esc(t('rv_rating')) + '<div class="st-stars">' + [1, 2, 3, 4, 5].map(function (n) { return '<button type="button" data-star="' + n + '" aria-label="' + n + '">★</button>'; }).join('') + '</div></div>' +
      seg('behaviour', [['good', 'rv_good'], ['ok', 'rv_ok'], ['bad', 'rv_bad']]) + seg('room_left', [['clean', 'rv_clean'], ['normal', 'rv_normal'], ['messy', 'rv_messy']], 'rv_room') +
      '<div class="st-field">' + esc(t('rv_rules')) + '<div class="st-chips">' + ['smoking', 'alcohol', 'noise', 'extra_guests', 'late_checkout', 'other'].map(function (r) { return '<button type="button" class="st-chip" data-rule="' + r + '" aria-pressed="false">' + esc(t('r_' + r)) + '</button>'; }).join('') + '</div></div>' +
      seg('damage', [['none', 'rv_none'], ['minor', 'rv_minor'], ['major', 'rv_major']]) + '<label class="st-field" id="rv-dn" hidden>' + esc(t('rv_damage_note')) + '<input id="rv-dnote" maxlength="300"></label>' +
      seg('keys', [['yes', 'yes'], ['no', 'no']]) + '<label class="st-field">' + esc(t('rv_items')) + '<input id="rv-items" maxlength="200"></label>' +
      seg('would_host', [['yes', 'yes'], ['maybe', 'maybe'], ['no', 'no']], 'rv_host') + seg('return_hint', [['yes', 'yes'], ['maybe', 'maybe'], ['no', 'no']], 'rv_return') +
      '<label class="st-field">' + esc(t('rv_note')) + '<textarea id="rv-note" class="st-textarea" style="min-height:90px" maxlength="600"></textarea></label>' +
      '<div class="st-err" id="rv-e"></div><button class="st-btn st-btn--primary st-btn--big" id="rv-go">' + esc(t(co ? 'co_save' : 'rv_save')) + '</button>' + (co ? '<button class="st-btn st-btn--big" id="co-only" style="margin-top:8px">' + esc(t('co_only')) + '</button>' : ''), 'st-sheet--full');
    $$('[data-star]', p).forEach(function (s) { s.onclick = function () { v.rating = Number(s.dataset.star); $$('[data-star]', p).forEach(function (y) { y.classList.toggle('on', Number(y.dataset.star) <= v.rating); }); }; });
    $$('[data-f]', p).forEach(function (x) { x.onclick = function () { v[x.dataset.f] = x.dataset.v; $$('[data-f="' + x.dataset.f + '"]', p).forEach(function (y) { y.setAttribute('aria-pressed', y === x); }); if (x.dataset.f === 'damage') $('#rv-dn', p).hidden = x.dataset.v === 'none'; }; });
    $$('[data-rule]', p).forEach(function (x) { x.onclick = function () { var r = x.dataset.rule, i = v.rules.indexOf(r); if (i >= 0) v.rules.splice(i, 1); else v.rules.push(r); x.setAttribute('aria-pressed', i < 0); }; });
    if (co) {
      var tm = $('#co-time', p), autoLate = false, lateChip = $('[data-rule="late_checkout"]', p);
      var checkLate = function () {   // after 10:00 on the check-out day: late check-out, ticked for him (he can untick it)
        var late = !!tm.value && lateAt(b, tm.value); $('#co-late', p).hidden = !late;
        var on = v.rules.indexOf('late_checkout') >= 0;
        if (late && !on) { v.rules.push('late_checkout'); lateChip.setAttribute('aria-pressed', 'true'); autoLate = true; }
        if (!late && on && autoLate) { v.rules.splice(v.rules.indexOf('late_checkout'), 1); lateChip.setAttribute('aria-pressed', 'false'); autoLate = false; }
      };
      tm.onchange = tm.oninput = checkLate; $('#co-now', p).onclick = function () { tm.value = nowHM(); checkLate(); }; checkLate();
      $('#co-only', p).onclick = function () {
        if (!/^\d\d:\d\d$/.test(tm.value)) { $('#rv-e', p).textContent = t('e_time'); return; }
        var btn = this; btn.disabled = true;
        api('f.st.mark', { booking_id: b.id, what: 'left', time: tm.value }).then(function (j) { btn.disabled = false; if (!j.ok) { $('#rv-e', p).textContent = errText(j); return; } b.left = j.at; b.late = !!j.late; close(p); toast(t('mark_saved')); render(); });
      };
    }
    $('#rv-go', p).onclick = function () {
      if (!v.rating) { $('#rv-e', p).textContent = t('e_rating'); return; }
      v.damage_note = $('#rv-dnote', p).value; v.items_left = $('#rv-items', p).value; v.note = $('#rv-note', p).value;
      var go = this;
      if (co) {
        var tv = $('#co-time', p).value; if (!/^\d\d:\d\d$/.test(tv)) { $('#rv-e', p).textContent = t('e_time'); return; }
        go.disabled = true;
        return api('f.st.checkout', { booking_id: b.id, time: tv, review: v }).then(function (j) { go.disabled = false; if (!j.ok) { $('#rv-e', p).textContent = errText(j); return; } b.left = j.at; b.late = !!j.late; b.reviewed = true; close(p); toast(t('co_saved')); render(); });
      }
      go.disabled = true;
      api('f.st.review', { booking_id: b.id, review: v }).then(function (j) { go.disabled = false; if (!j.ok) { $('#rv-e', p).textContent = errText(j); return; } b.reviewed = true; close(p); toast(t('rv_saved')); render(); });
    };
  }
  /** Something broken or running out: goes to the manager straight away (urgent ones are marked). */
  function issueForm() {
    var img = '';
    var p = sheet('<h2>' + esc(t('is_title')) + '</h2><label class="st-field">' + esc(t('b_villa')) + '<select id="is-pl">' + S.data.places.map(function (x) { return '<option value="' + esc(x.key) + '">' + esc(nm(x.name)) + '</option>'; }).join('') + '</select></label>' +
      '<label class="st-field">' + esc(t('is_text')) + '<textarea id="is-t" class="st-textarea" style="min-height:100px" maxlength="400"></textarea></label>' +
      '<label class="st-field">' + esc(t('is_cat')) + '<select id="is-c">' + ['plumbing', 'leak', 'electrical', 'appliance', 'furniture', 'amenities', 'linen', 'pests', 'structure', 'other'].map(function (c) { return '<option value="' + c + '">' + esc(t('ic_' + c)) + '</option>'; }).join('') + '</select></label>' +
      '<div class="st-field">' + esc(t('is_sev')) + '<div class="st-grid2">' + ['low', 'medium', 'high', 'critical'].map(function (v) { return '<button type="button" class="st-btn st-sev st-sev--' + v + '" data-sev="' + v + '" aria-pressed="' + (v === 'medium') + '">' + esc(t('sev_' + v)) + '</button>'; }).join('') + '</div><div class="st-muted st-small">' + esc(t('is_sev_help')) + '</div></div>' +
      '<label class="st-btn" style="margin-top:12px">' + icon('cam') + esc(t('is_photo')) + '<input type="file" accept="image/*" capture="environment" id="is-f" hidden></label><img id="is-prev" class="st-preview" alt="" hidden>' +
      '<div class="st-err" id="is-e"></div><button class="st-btn st-btn--primary st-btn--big" id="is-go">' + esc(t('is_send')) + '</button>');
    $('#is-f', p).onchange = function () { var f = this.files && this.files[0]; if (!f) return; var u = URL.createObjectURL(f), im = new Image(); im.onload = function () { var c = document.createElement('canvas'), sc = Math.min(1, 1280 / Math.max(im.naturalWidth, im.naturalHeight)); c.width = Math.round(im.naturalWidth * sc); c.height = Math.round(im.naturalHeight * sc); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); img = c.toDataURL('image/jpeg', 0.72); var pv = $('#is-prev', p); pv.src = img; pv.hidden = false; URL.revokeObjectURL(u); }; im.src = u; };
    var sev = 'medium';
    $$('[data-sev]', p).forEach(function (x) { x.onclick = function () { sev = x.dataset.sev; $$('[data-sev]', p).forEach(function (y) { y.setAttribute('aria-pressed', y === x); }); }; });
    $('#is-go', p).onclick = function () {
      var txt = $('#is-t', p).value.trim(); if (!txt) { $('#is-e', p).textContent = t('e_text'); return; }
      var go = this; go.disabled = true;
      api('f.st.issue', { place: $('#is-pl', p).value, text: txt, severity: sev, category: $('#is-c', p).value, image: img }).then(function (j) { go.disabled = false; if (!j.ok) { $('#is-e', p).textContent = errText(j); return; } (S.data.issues = S.data.issues || []).push(j.issue); close(p); toast(t('is_sent')); render(); });
    };
  }
  function payStay(b) {
    if (PAY) return PAY.stay(b, function () { render(); if (!DEMO) setTimeout(function () { load(true); }, 1200); });
    var due = b.collect.amount, m = 'cash';
    var p = sheet('<h2>' + esc(t('pay_title', { guest: nm(b.guest) })) + '</h2><p class="st-muted">' + esc(placeName(b)) + ' · <b>' + esc(t('pay_left', { amt: inr(due) })) + '</b></p>' +
      '<label class="st-field">' + esc(t('pay_amount')) + '<input id="pp-a" type="number" inputmode="numeric" min="1" max="' + due + '" value="' + due + '"></label>' + methodPick() +
      '<label class="st-field" id="pp-rf" hidden>' + esc(t('pay_ref')) + '<input id="pp-r" maxlength="40"></label>' +
      '<div class="st-err" id="pp-e"></div><div class="st-row"><button class="st-btn" data-x>' + esc(t('cancel')) + '</button><button class="st-btn st-btn--primary st-btn--grow" id="pp-go">' + esc(t('save')) + '</button></div>');
    wireMethod(p, function (v) { m = v; $('#pp-rf', p).hidden = v !== 'upi'; });
    $('#pp-go', p).onclick = function () {
      var a = Number($('#pp-a', p).value); if (!(a > 0)) { $('#pp-e', p).textContent = t('e_amount'); return; }
      if (a > due + 1) { $('#pp-e', p).textContent = t('e_too_much'); return; }
      this.disabled = true;
      api('f.st.pay', { booking_id: b.id, amount: a, method: m, ref: $('#pp-r', p).value }).then(function (j) {
        if (!j.ok) { $('#pp-go', p).disabled = false; $('#pp-e', p).textContent = errText(j); return; }
        b.collect = j.collect; close(p); toast(t('pay_saved', { amt: inr(a) })); render();
      });
    };
  }
  function methodPick() { return '<div class="st-seg" role="group"><button type="button" data-m="cash" aria-pressed="true">' + esc(t('cash')) + '</button><button type="button" data-m="upi" aria-pressed="false">' + esc(t('upi')) + '</button></div>'; }
  function wireMethod(p, cb) { $$('[data-m]', p).forEach(function (x) { x.onclick = function () { $$('[data-m]', p).forEach(function (y) { y.setAttribute('aria-pressed', y === x); }); cb(x.dataset.m); }; }); }
  function billsFor(b) { S.tab = 'bills'; S.billFilter = b.id; render(); }
  // ------------------------------------------------------------ breakfast: menu link for the guest, their orders, caretaker notes ------------------------------------------------------------
  function bfName(arr, id) { var x = (arr || []).filter(function (y) { return y.id === id; })[0]; return x ? (S.lang === 'en' ? x.en : (x.hi || x.en)) : id; }
  function bfDescribe(o) {
    var m = S.data.bf_menu || { included: [], drinks: [] }, parts = [];
    if (o.items.length) parts.push(o.items.map(function (id) { return bfName(m.included, id); }).join(', ') + ' × ' + o.members);
    if (o.tea) parts.push(bfName(m.drinks, 'tea') + ' × ' + o.tea); if (o.coffee) parts.push(bfName(m.drinks, 'coffee') + ' × ' + o.coffee);
    o.extras.forEach(function (e) { parts.push((S.lang === 'en' ? e.en : (e.hi || e.en)) + ' × ' + e.qty); });
    return parts.join(' · ');
  }
  function bfOrderRow(o, b, withGuest) {
    var td = today(), btns = '';
    if (o.status === 'ordered') btns = '<button class="st-btn st-btn--soft" data-bfs="preparing" data-order="' + esc(o.order_id) + '">' + esc(t('bf_mark_preparing')) + '</button>';
    if (o.status === 'ordered' || o.status === 'preparing') btns += '<button class="st-btn st-btn--primary" data-bfs="served" data-order="' + esc(o.order_id) + '">' + icon('check') + esc(t('bf_mark_served')) + '</button>';
    var cls = o.status === 'served' ? 'ok' : o.status === 'preparing' ? 'warn' : 'due';
    return '<div class="st-bf__order">' +
      '<div class="st-bf__top"><b>' + esc(withGuest ? (nm(b.guest) + ' · ' + placeName(b)) : (o.date === td ? t('bf_today') : o.date === addDays(td, 1) ? t('bf_tomorrow') : dm(o.date, true))) + '</b><span class="st-pill st-pill--' + cls + '">' + esc(t('bf_st_' + o.status)) + '</span></div>' +
      '<div>' + esc(t('bf_members', { n: o.members })) + ' · ' + esc(bfDescribe(o)) + '</div>' +
      (o.extras_total ? '<div class="st-warnline">' + esc(t('bf_extra_total', { amt: inr(o.extras_total) })) + '</div>' : '') +
      (o.note ? '<div class="st-muted">“' + esc(o.note) + '”</div>' : '') +
      (btns && o.date >= addDays(td, -1) ? '<div class="st-row">' + btns + '</div>' : '') + '</div>';
  }
  function bfBlock(b) {
    var td = today(), list = (b.bf || []).filter(function (o) { return o.date >= td || o.status !== 'served'; });
    if (!list.length && !b.bf_sent) return '';
    return '<div class="st-bf"><div class="st-bf__h">' + icon('cup') + esc(t('bf_orders')) + (b.bf_sent ? ' <small class="st-muted">· ' + esc(t('bf_sent_at', { when: dm(b.bf_sent) + ' ' + hm(b.bf_sent) })) + '</small>' : '') + '</div>' +
      (list.length ? list.map(function (o) { return bfOrderRow(o, b); }).join('') : '<div class="st-muted st-small">' + esc(t('bf_none')) + '</div>') + '</div>';
  }
  function notesBlock(b) {
    var n = b.notes || []; if (!n.length) return '';
    return '<div class="st-notes"><div class="st-bf__h">' + icon('note') + esc(t('notes_h')) + '</div>' + n.slice(-3).map(function (x) { return '<div class="st-notes__n">' + esc(x.text) + ' <small class="st-muted">' + esc(dm(x.at) + ' ' + hm(x.at)) + '</small></div>'; }).join('') + '</div>';
  }
  /** Today's and tomorrow's breakfast orders across all stays, on top of the Today screen. */
  function bfToday() {
    var td = today(), rows = [];
    S.data.bookings.forEach(function (b) { (b.bf || []).forEach(function (o) { if ((o.date === td || o.date === addDays(td, 1)) && o.status !== 'served') rows.push({ o: o, b: b }); }); });
    if (!rows.length) return '';
    rows.sort(function (x, y) { return x.o.date < y.o.date ? -1 : x.o.date > y.o.date ? 1 : 0; });
    var part = function (d, title) { var r = rows.filter(function (x) { return x.o.date === d; }); return r.length ? '<h3 class="st-bf__day">' + esc(title) + ' <small>' + r.length + '</small></h3>' + r.map(function (x) { return bfOrderRow(x.o, x.b, true); }).join('') : ''; };
    return '<section class="st-sec st-bf st-bf--today"><h2>' + icon('cup') + ' ' + esc(t('bf_orders')) + '</h2>' + part(td, t('bf_today')) + part(addDays(td, 1), t('bf_tomorrow')) + '</section>';
  }
  function breakfastStatus(orderId, status, btn) {
    if (btn) btn.disabled = true;
    api('f.st.bf.status', { order_id: orderId, status: status }).then(function (j) {
      if (!j.ok) { if (btn) btn.disabled = false; return toast(errText(j), true); }
      S.data.bookings.forEach(function (b) { (b.bf || []).forEach(function (o, i) { if (o.order_id === orderId) b.bf[i] = j.order; }); });
      toast(t('bf_st_' + j.order.status)); render();
    });
  }
  /** The menu link goes to the guest on WhatsApp (or any app); it opens only this stay. Sending is written to the booking's history. */
  function breakfastSend(b) {
    if (!b) return;
    var gl = S.lang === 'en' ? 'en' : 'hi', url = '', logged = false;
    var p = sheet('<h2>' + esc(t('bf_title')) + '</h2><p class="st-muted">' + esc(nm(b.guest) + ' · ' + placeName(b) + (b.phone ? ' · ' + b.phone : '')) + '</p>' +
      '<div class="st-field">' + esc(t('msg_lang')) + '<div class="st-seg" role="group"><button type="button" data-gl="hi" aria-pressed="' + (gl === 'hi') + '">हिन्दी</button><button type="button" data-gl="en" aria-pressed="' + (gl === 'en') + '">English</button></div></div>' +
      '<textarea id="bm-t" rows="8" class="st-textarea" disabled>…</textarea>' + (b.phone ? '' : '<p class="st-hint">' + esc(t('bf_no_phone')) + '</p>') +
      '<div class="st-row"><button class="st-btn" id="bm-c" disabled>' + esc(t('copy')) + '</button>' + (navigator.share ? '<button class="st-btn" id="bm-sh" disabled>' + icon('share') + esc(t('bf_share')) + '</button>' : '') +
      (b.phone && waNum(b.phone) && can('whatsapp') ? '<a class="st-btn st-btn--wa st-btn--grow" id="bm-go" target="_blank" rel="noopener" aria-disabled="true">' + icon('wa') + esc(t('open_wa')) + '</a>' : '') + '</div><div class="st-err" id="bm-e"></div>');
    var ta = $('#bm-t', p), go = $('#bm-go', p);
    function text() {
      var m = S.data.bf_menu || {};
      return I.g(gl, 'breakfast', { guest: String(b.guest || '').split(' ')[0] || '', staff: (S.staff && S.staff.name) || '', villa: placeRaw(b), phone: (S.staff && S.staff.phone) || '',
        link: url + (url ? '&l=' + gl : ''), note: (gl === 'en' ? m.note_en : m.note_hi) || '' });
    }
    function upd() { if (go) go.href = 'https://wa.me/' + waNum(b.phone) + '?text=' + encodeURIComponent(ta.value); }
    function fillT() { ta.value = text(); upd(); }
    function logSent() { if (logged) return; logged = true; api('f.st.bf.link', { booking_id: b.id, sent: true }).then(function (j) { if (j.ok) { b.bf_sent = new Date().toISOString(); } }); }
    $$('[data-gl]', p).forEach(function (x) { x.onclick = function () { gl = x.dataset.gl; $$('[data-gl]', p).forEach(function (y) { y.setAttribute('aria-pressed', y === x); }); fillT(); }; });
    ta.oninput = upd;
    api('f.st.bf.link', { booking_id: b.id }).then(function (j) {
      if (!j.ok) { $('#bm-e', p).textContent = errText(j); return; }
      url = j.url; ta.disabled = false; $$('button[disabled]', p).forEach(function (x) { x.disabled = false; }); if (go) go.removeAttribute('aria-disabled'); fillT();
    });
    $('#bm-c', p).onclick = function () { (navigator.clipboard ? navigator.clipboard.writeText(ta.value) : Promise.reject()).then(function () { toast(t('copied')); logSent(); }, function () { ta.select(); }); };
    var sh = $('#bm-sh', p); if (sh) sh.onclick = function () { navigator.share({ text: ta.value }).then(logSent).catch(function () {}); };
    if (go) go.addEventListener('click', function (e) { if (!url) { e.preventDefault(); return; } logSent(); setTimeout(function () { close(p); render(); }, 300); });
  }
  /** The caretaker's note on a stay: the manager sees it on the booking in Founder OS. */
  function noteForm(b) {
    if (!b) return;
    var p = sheet('<h2>' + esc(t('note_title')) + '</h2><p class="st-muted">' + esc(nm(b.guest) + ' · ' + placeName(b)) + '</p>' +
      ((b.notes || []).length ? '<div class="st-notes">' + b.notes.map(function (x) { return '<div class="st-notes__n">' + esc(x.text) + ' <small class="st-muted">' + esc(dm(x.at) + ' ' + hm(x.at)) + '</small></div>'; }).join('') + '</div>' : '') +
      '<label class="st-field">' + esc(t('note_help')) + '<textarea id="nt-t" class="st-textarea" style="min-height:110px" maxlength="600"></textarea></label>' +
      '<div class="st-err" id="nt-e"></div><button class="st-btn st-btn--primary st-btn--big" id="nt-go">' + esc(t('note_save')) + '</button>');
    $('#nt-go', p).onclick = function () {
      var txt = $('#nt-t', p).value.trim(); if (!txt) { $('#nt-e', p).textContent = t('e_note'); return; }
      var go = this; go.disabled = true;
      api('f.st.note', { booking_id: b.id, text: txt }).then(function (j) { go.disabled = false; if (!j.ok) { $('#nt-e', p).textContent = errText(j); return; } (b.notes = b.notes || []).push(j.note); close(p); toast(t('note_saved')); render(); });
    };
  }
  function guestMsg(b, kind) {
    var gl = S.lang === 'en' ? 'en' : 'hi';
    function text() { return I.g(gl, kind, { guest: String(b.guest || '').split(' ')[0] || '', staff: (S.staff && S.staff.name) || '', villa: placeRaw(b), phone: (S.staff && S.staff.phone) || '' }); }
    var p = sheet('<h2>' + esc(t(kind === 'intro' ? 'intro_title' : 'echeckin_btn')) + '</h2><p class="st-muted">' + esc(nm(b.guest) + ' · ' + b.phone) + '</p>' +
      '<div class="st-field">' + esc(t('msg_lang')) + '<div class="st-seg" role="group"><button type="button" data-gl="hi" aria-pressed="' + (gl === 'hi') + '">हिन्दी</button><button type="button" data-gl="en" aria-pressed="' + (gl === 'en') + '">English</button></div></div>' +
      '<textarea id="gm-t" rows="10" class="st-textarea"></textarea><div class="st-row"><button class="st-btn" id="gm-c">' + esc(t('copy')) + '</button><a class="st-btn st-btn--wa st-btn--grow" id="gm-go" target="_blank" rel="noopener">' + icon('wa') + esc(t('open_wa')) + '</a></div>');
    var ta = $('#gm-t', p), go = $('#gm-go', p);
    function upd() { go.href = 'https://wa.me/' + waNum(b.phone) + '?text=' + encodeURIComponent(ta.value); }
    function fillT() { ta.value = text(); upd(); }
    $$('[data-gl]', p).forEach(function (x) { x.onclick = function () { gl = x.dataset.gl; $$('[data-gl]', p).forEach(function (y) { y.setAttribute('aria-pressed', y === x); }); fillT(); }; });
    ta.oninput = upd; fillT();
    $('#gm-c', p).onclick = function () { (navigator.clipboard ? navigator.clipboard.writeText(ta.value) : Promise.reject()).then(function () { toast(t('copied')); }, function () { ta.select(); }); };
    go.addEventListener('click', function () { setTimeout(function () { close(p); }, 300); });
  }

  // ------------------------------------------------------------ calendar (same ledger as Founder OS) ------------------------------------------------------------
  function viewCal(el) {
    var td = today(), days = []; for (var i = 0; i < 30; i++) days.push(addDays(td, i));
    var rows = S.data.places.map(function (p) { return { key: p.key, name: p.name, villa: p.villa }; });
    S.data.bookings.forEach(function (b) { if (!rows.some(function (r) { return r.key === b.place; })) rows.push({ key: b.place, name: b.villa_name + ' · ?', villa: b.villa }); });
    var head = '<tr><th class="st-cal__name"></th>' + days.map(function (d) { var x = new Date(d + 'T00:00:00Z'), w = x.getUTCDay(); return '<th class="' + (w === 0 || w === 6 ? 'we' : '') + (d === td ? ' td' : '') + '" data-day="' + d + '"><span>' + esc(x.toLocaleDateString(loc(), { weekday: 'narrow', timeZone: 'UTC' })) + '</span>' + x.getUTCDate() + '</th>'; }).join('') + '</tr>';
    var body = rows.map(function (r) {
      return '<tr><th class="st-cal__name">' + esc(nm(r.name)) + '</th>' + days.map(function (d) {
        var on = S.data.bookings.filter(function (b) { return b.place === r.key && b.checkin <= d && d < b.checkout; }), arr = on.filter(function (b) { return b.checkin === d; });
        var blk = S.data.blocks.some(function (x) { return x.villa === r.villa && x.start <= d && d < x.end; });
        var cls = blk ? 'blk' : arr.length ? 'arr' : on.length ? 'stay' : '', lbl = arr.length ? esc(String(arr[0].guest || '?').trim().charAt(0)) + (on.length > 1 ? '+' : '') : on.length > 1 ? on.length : '';
        return '<td class="' + cls + (d === td ? ' td' : '') + '" data-cell="' + esc(r.key) + '|' + d + '">' + lbl + '</td>';
      }).join('') + '</tr>';
    }).join('');
    el.innerHTML = '<section class="st-sec"><h2>' + esc(t('cal_title')) + '</h2><div class="st-legend"><span class="arr"></span>' + esc(t('cal_legend_arrive')) + '<span class="stay"></span>' + esc(t('cal_legend_stay')) + '<span class="blk"></span>' + esc(t('cal_legend_block')) + '</div>' +
      '<div class="st-cal"><table>' + head + body + '</table></div><p class="st-muted st-small">' + esc(t('cal_tap')) + '</p><div id="st-day"></div></section>';
    function showDay(d, key) {
      var list = S.data.bookings.filter(function (b) { return (!key || b.place === key) && b.checkin <= d && d <= b.checkout; });
      var blk = S.data.blocks.filter(function (x) { return x.start <= d && d < x.end; });
      $('#st-day', el).innerHTML = '<h2>' + esc(t('day_list', { date: dm(d, true) })) + '</h2>' + blk.map(function (x) { return '<div class="st-warnline">' + esc(nm(x.villa_name) + ' · ' + t('block_reason', { r: x.reason })) + '</div>'; }).join('') +
        (list.length ? list.map(bookingCard).join('') : '<p class="st-empty">' + esc(t('cal_free')) + '</p>');
      wireCards($('#st-day', el)); $('#st-day', el).scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    $$('[data-cell]', el).forEach(function (c) { c.onclick = function () { var k = c.dataset.cell.split('|'); showDay(k.pop(), k.join('|')); }; });
    $$('[data-day]', el).forEach(function (c) { c.onclick = function () { showDay(c.dataset.day); }; });
    var sc = $('.st-cal', el); if (sc) sc.scrollLeft = 0;
  }

  // ------------------------------------------------------------ cleaning photos ------------------------------------------------------------
  var AREAS = ['room', 'bathroom', 'kitchen'];
  function flagged(x) { return !x.review && /dup|old|other_room/.test(x.flags || ''); }
  function counts(photo) { return photo.review !== 'redo' && !flagged(photo) && (photo.clean === 'clean' || photo.clean === 'unchecked' || photo.review === 'ok'); }
  function placesStatus() {
    var td = today(), tm = addDays(td, 1);
    return S.data.places.map(function (p) {
      var ph = S.data.photos.filter(function (x) { return x.place === p.key; }), got = 0, total = 0, per = {};
      AREAS.forEach(function (a) { var need = p.need[a] || 0, have = ph.filter(function (x) { return x.area === a && counts(x); }).length; per[a] = { need: need, have: Math.min(have, need) }; got += Math.min(have, need); total += need; });
      var arriving = S.data.bookings.some(function (b) { return b.place === p.key && (b.checkin === td || b.checkin === tm) && !b.arrived; });
      // score and open problems, the same rules as the daily review on the server (foStaffReview_)
      var val = 0, issues = [];
      AREAS.forEach(function (a) {
        var n = p.need[a] || 0, mine = ph.filter(function (x) { return x.area === a; });
        val += mine.map(photoValue).sort(function (u, w) { return w - u; }).slice(0, n).reduce(function (s2, v) { return s2 + v; }, 0);
        var last = mine.slice().sort(function (u, w) { return u.taken_at < w.taken_at ? -1 : 1; }).pop();
        if (last && (last.review === 'redo' || flagged(last) || (!last.review && (last.clean === 'not_clean' || last.clean === 'unsure')))) issues.push({ area: a, photo: last });
      });
      return { key: p.key, name: p.name, per: per, got: got, total: total, done: got >= total && !issues.length, arriving: arriving, photos: ph, score: total ? Math.round(100 * val / total) : 100, issues: issues };
    });
  }
  function photoValue(x) {
    if (x.review === 'ok') return 1; if (x.review === 'redo') return 0; if (flagged(x)) return 0.2;
    var sc = x.score === '' || x.score == null ? null : Number(x.score) / 100;
    if (x.clean === 'clean') return sc != null ? Math.max(0.6, sc) : 0.9;
    if (x.clean === 'not_clean') return Math.min(0.5, sc != null ? sc : 0.3);
    return x.clean === 'unsure' ? 0.4 : 0.5;
  }
  function verdict(x) {
    var cls = x.review === 'redo' ? 'bad' : x.review === 'ok' || x.clean === 'clean' ? 'ok' : x.clean === 'not_clean' ? 'bad' : x.clean === 'unsure' ? 'warn' : 'muted';
    var txt = x.review === 'redo' ? t('ph_redo') : x.review === 'ok' ? t('ph_ok_mgr') : x.clean === 'clean' ? t('ph_clean') : x.clean === 'not_clean' ? t('ph_not_clean') : x.clean === 'unsure' ? t('ph_unsure') : t('ph_unchecked');
    var note = x.review === 'redo' && x.review_note ? x.review_note : S.lang === 'en' ? x.note_en : (x.note_hi || x.note_en);
    if (flagged(x)) { cls = 'bad'; txt = t(/dup/.test(x.flags) ? 'ph_dup' : /old/.test(x.flags) ? 'ph_old' : 'ph_other_room'); }
    var miss = String(x.checks || '').split(',').filter(function (c) { return /:n$/.test(c); }).map(function (c) { return t('chk_' + c.split(':')[0]); });
    return '<span class="st-pill st-pill--' + cls + '">' + esc(txt) + '</span>' + (note ? '<div class="st-note">' + esc(note) + '</div>' : '') +
      (miss.length && x.review !== 'ok' ? '<div class="st-note">' + esc(t('ph_missing_items') + ': ' + miss.join(', ')) + '</div>' : '') +
      (x.match !== '' && x.match != null ? '<div class="st-muted st-small">' + esc(t('ph_match', { n: x.match })) + '</div>' : '') +
      (x.damage ? '<div class="st-note">⚠ ' + esc(t('ph_damage')) + '</div>' : '') + (x.left_items === 'yes' ? '<div class="st-note">' + esc(t('ph_left_items')) + '</div>' : '');
  }
  function viewPhotos(el) {
    var ps = placesStatus().sort(function (a, b) { return (b.arriving - a.arriving) || (a.done - b.done); });
    var fixes = []; ps.forEach(function (p) { p.issues.forEach(function (i) { fixes.push({ p: p, i: i }); }); });
    var all = ps.reduce(function (s2, p) { return s2 + p.total; }, 0), score = all ? Math.round(ps.reduce(function (s2, p) { return s2 + p.score * p.total; }, 0) / all) : 100;
    el.innerHTML = '<section class="st-sec"><h2>' + esc(t('ph_title')) + '</h2>' +
      '<div class="st-score"><div class="st-score__n ' + (score >= 85 ? 'ok' : score >= 60 ? 'warn' : 'bad') + '">' + score + '<small>/100</small></div><div><b>' + esc(t('ph_score')) + '</b><div class="st-muted st-small">' + esc(S.data.ai ? t('ph_help') : t('ph_help_noai')) + '</div></div></div>' +
      (fixes.length ? '<div class="st-card st-fix"><h3>' + esc(t('ph_fix_title')) + ' <small>' + fixes.length + '</small></h3>' + fixes.map(function (f) {
        var note = f.i.photo.review === 'redo' ? (f.i.photo.review_note || t('ph_redo')) : S.lang === 'en' ? (f.i.photo.note_en || t('ph_not_clean')) : (f.i.photo.note_hi || f.i.photo.note_en || t('ph_not_clean'));
        return '<div class="st-fix__row"><div><b>' + esc(nm(f.p.name)) + ' · ' + esc(t('a_' + f.i.area)) + '</b><div class="st-note">' + esc(note) + '</div></div><label class="st-btn st-btn--gold">' + icon('cam') + esc(t('ph_fix_retake')) + '<input type="file" accept="image/*" capture="environment" data-place="' + esc(f.p.key) + '" hidden></label></div>';
      }).join('') + '</div>' : '') +
      ps.map(function (p) {
        var rd = readyOf(p.key);
        return '<article class="st-card st-place' + (p.done ? ' done' : '') + '"><div class="st-bk__top"><div><h3>' + esc(nm(p.name)) + '</h3>' + (p.arriving ? '<div class="st-warnline">' + esc(t('ph_arriving')) + '</div>' : '') + '</div>' +
          '<span class="st-pill st-pill--' + (p.done ? 'ok' : 'due') + '">' + esc(p.done ? t('ph_done_place') : p.got + '/' + p.total) + '</span></div>' +
          (rd ? '<div class="st-ready st-ready--' + rd.status + '">' + esc(t('rd_' + rd.status)) + (rd.revision > 1 ? ' · ' + esc(t('rd_rev', { n: rd.revision })) : '') + '</div>' + (rd.status === 'correction' && rd.note ? '<div class="st-note">' + esc(t('rd_fix') + ': ' + rd.note) + '</div>' : '') + (rd.critical ? '<div class="st-note">' + esc(t('rd_critical')) + '</div>' : '') : '') +
          (p.photos.length ? '<div class="st-muted st-small">' + esc(t('ph_score')) + ': <b>' + p.score + '/100</b></div>' : '') +
          '<div class="st-areas">' + AREAS.filter(function (a) { return p.per[a].need; }).map(function (a) { var x = p.per[a]; return '<span class="st-area' + (x.have >= x.need ? ' ok' : '') + '">' + (x.have >= x.need ? icon('check') : '') + esc(t('a_' + a)) + ' ' + x.have + '/' + x.need + '</span>'; }).join('') + '</div>' +
          (p.photos.length ? '<div class="st-thumbs">' + p.photos.slice().reverse().map(function (x) { return '<div class="st-thumb">' + (S.thumbs[x.photo_id] ? '<img src="' + S.thumbs[x.photo_id] + '" alt="">' : '<div class="st-thumb__ph">' + icon('cam') + '</div>') + '<div><b>' + esc(t('a_' + (x.area || 'unknown'))) + '</b> · <span class="st-muted">' + esc(hm(x.taken_at)) + '</span><br>' + verdict(x) + '</div></div>'; }).join('') + '</div>' : '') +
          '<label class="st-btn st-btn--primary st-btn--big st-cam">' + icon('cam') + esc(t('ph_take')) + '<input type="file" accept="image/*" capture="environment" data-place="' + esc(p.key) + '" hidden></label>' +
          (!rd || ['pending', 'in_progress', 'correction'].indexOf(rd.cleaning) >= 0 ? '<button class="st-btn st-btn--gold st-btn--big" data-submit="' + esc(p.key) + '"' + (p.got >= p.total ? '' : ' disabled') + '>' + icon('check') + esc(t(p.got >= p.total ? 'ins_submit' : 'ins_need_photos')) + '</button>' : '') + '</article>';
      }).join('') + '</section>';
    $$('input[data-place]', el).forEach(function (inp) { inp.onchange = function () { var f = inp.files && inp.files[0]; inp.value = ''; if (f) takePhoto(f, inp.dataset.place); }; });
    $$('[data-submit]', el).forEach(function (b) { b.onclick = function () { submitInspection(b.dataset.submit, b); }; });
  }
  function readyOf(key) { return (S.data.readiness || []).filter(function (r) { return r.key === key; })[0]; }
  /** The caretaker says a villa is cleaned: the manager gets it for approval. */
  function submitInspection(key, btn) {
    var pl = S.data.places.filter(function (p) { return p.key === key; })[0] || { name: key };
    var p = sheet('<h2>' + esc(t('ins_confirm_title')) + '</h2><p class="st-muted" style="font-size:17px">' + esc(t('ins_confirm', { place: nm(pl.name) })) + '</p><div class="st-err" id="ins-e"></div><div class="st-row"><button class="st-btn" id="ins-no">' + esc(t('cancel')) + '</button><button class="st-btn st-btn--primary st-btn--grow" id="ins-go">' + esc(t('ins_send')) + '</button></div>');
    $('#ins-no', p).onclick = function () { close(p); };
    $('#ins-go', p).onclick = function () {
      var go = this; go.disabled = true; if (btn) btn.disabled = true;
      api('f.st.inspect', { place: key }).then(function (j) {
        go.disabled = false; if (btn) btn.disabled = false;
        if (!j.ok) { $('#ins-e', p).textContent = j.code === 'missing' ? t('ins_missing', { list: (j.missing || []).join(', ') }) : errText(j); return; }
        close(p); toast(t(j.already ? 'ins_already' : 'ins_sent'));
        var r = readyOf(key); if (r && !j.already) { r.cleaning = 'awaiting'; r.status = r.critical ? 'maintenance' : 'awaiting'; r.revision = j.inspection.revision; r.note = ''; }
        render(); if (!DEMO) load(true);
      });
    };
  }
  /** Shrinks the photo on the phone (max 1280 px, JPEG), checks it is not too dark or blurry, then sends it. */
  function takePhoto(file, place) {
    var meta = { name: String(file.name || '').slice(0, 80), size: file.size || 0, age: file.lastModified ? Math.max(0, Math.round((Date.now() - file.lastModified) / 60000)) : '', client_time: file.lastModified ? new Date(file.lastModified).toISOString() : '' };
    var url = URL.createObjectURL(file), im = new Image();
    im.onload = function () {
      var max = 1280, sc = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.round(im.naturalWidth * sc); c.height = Math.round(im.naturalHeight * sc);
      var ctx = c.getContext('2d'); ctx.drawImage(im, 0, 0, c.width, c.height);
      var q = quality(c), data = c.toDataURL('image/jpeg', 0.72), thumb = thumbOf(c), hash = dhash(c);
      URL.revokeObjectURL(url);
      var problem = q.light < 45 ? 'ph_dark' : q.sharp < 18 ? 'ph_blur' : '';
      if (!problem) return send();
      var p = sheet('<h2>' + esc(t(problem)) + '</h2><img class="st-preview" src="' + thumb + '" alt=""><div class="st-row"><button class="st-btn" id="tp-any">' + esc(t('ph_send_anyway')) + '</button><label class="st-btn st-btn--primary st-btn--grow">' + icon('cam') + esc(t('ph_retake')) + '<input type="file" accept="image/*" capture="environment" hidden id="tp-re"></label></div>');
      $('#tp-any', p).onclick = function () { close(p); send(); };
      $('#tp-re', p).onchange = function () { var f = this.files && this.files[0]; close(p); if (f) takePhoto(f, place); };
      function send() {
        var w = sheet('<div class="st-loading"><div class="st-spin"></div><p>' + esc(t('ph_sending')) + '<br>' + esc(S.data.ai ? t('ph_checking') : '') + '</p></div>');
        var body = Object.assign({ place: place, image: data, w: c.width, h: c.height, sharp: q.sharp, light: q.light, hash: hash }, meta), tries = 0;
        (function attempt() { tries++; api('f.st.photo', body).then(function (j) {
          if (!j.ok && j.code === 'net' && tries < 2) return setTimeout(attempt, 2500);
          close(w);
          if (!j.ok && j.code === 'net') { var rp = sheet('<h2>' + esc(t('ph_net_title')) + '</h2><img class="st-preview" src="' + thumb + '" alt=""><p class="st-muted">' + esc(t('ph_net_kept')) + '</p><button class="st-btn st-btn--primary st-btn--big" id="rp-go">' + esc(t('ph_net_retry')) + '</button>'); $('#rp-go', rp).onclick = function () { close(rp); w = sheet('<div class="st-loading"><div class="st-spin"></div><p>' + esc(t('ph_sending')) + '</p></div>'); tries = 0; attempt(); }; return; }
          if (!j.ok) return toast(errText(j), true);
          S.thumbs[j.photo.photo_id] = thumb; S.data.photos.push(j.photo); render(); if (!DEMO) setTimeout(function () { load(true); }, 1500);
          if (flagged(j.photo)) toast(t(/dup/.test(j.photo.flags) ? 'ph_dup' : /old/.test(j.photo.flags) ? 'ph_old' : 'ph_other_room'), true);
          else if (j.photo.area === 'unknown' || j.photo.area === 'other') askArea(j.photo, thumb); else toast(t('a_' + j.photo.area) + ': ' + (j.photo.clean === 'clean' ? t('ph_clean') : j.photo.clean === 'not_clean' ? t('ph_not_clean') : j.photo.clean === 'unsure' ? t('ph_unsure') : t('ph_unchecked')), j.photo.clean === 'not_clean');
        }); })();
      }
    };
    im.onerror = function () { toast(t('e_image'), true); };
    im.src = url;
  }
  function askArea(photo, thumb) {
    var p = sheet('<h2>' + esc(t('ph_which')) + '</h2><img class="st-preview" src="' + thumb + '" alt=""><div class="st-grid3">' + ['room', 'bathroom', 'kitchen', 'other'].map(function (a) { return '<button class="st-btn st-btn--big" data-a="' + a + '">' + esc(t('a_' + a)) + '</button>'; }).join('') + '</div>');
    $$('[data-a]', p).forEach(function (b) { b.onclick = function () { api('f.st.photo.area', { photo_id: photo.photo_id, area: b.dataset.a }).then(function (j) { close(p); if (!j.ok) return toast(errText(j), true); photo.area = j.photo.area; render(); }); }; });
  }
  function quality(c) {
    var w = 160, h = Math.max(1, Math.round(c.height * w / c.width)), s = document.createElement('canvas'); s.width = w; s.height = h;
    var x = s.getContext('2d'); x.drawImage(c, 0, 0, w, h);
    var d = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h), sum = 0;
    for (var i = 0; i < w * h; i++) { g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]; sum += g[i]; }
    var mean = sum / (w * h), lap = 0, lap2 = 0, n = 0;
    for (var yy = 1; yy < h - 1; yy++) for (var xx = 1; xx < w - 1; xx++) { var k = yy * w + xx, v = 4 * g[k] - g[k - 1] - g[k + 1] - g[k - w] - g[k + w]; lap += v; lap2 += v * v; n++; }
    var m = lap / n; return { light: Math.round(mean), sharp: Math.round(Math.sqrt(lap2 / n - m * m)) };
  }
  /** A 64-bit picture fingerprint (difference hash): the same photo sent again is spotted on the server. */
  function dhash(c) {
    var s = document.createElement('canvas'); s.width = 9; s.height = 8; var x = s.getContext('2d'); x.drawImage(c, 0, 0, 9, 8);
    var d = x.getImageData(0, 0, 9, 8).data, hex = '', nib = 0, n = 0;
    for (var yy = 0; yy < 8; yy++) for (var xx = 0; xx < 8; xx++) { var i = (yy * 9 + xx) * 4, j = i + 4, a = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114, b = d[j] * 0.299 + d[j + 1] * 0.587 + d[j + 2] * 0.114; nib = (nib << 1) | (a > b ? 1 : 0); if (++n % 4 === 0) { hex += nib.toString(16); nib = 0; } }
    return hex;
  }
  function thumbOf(c) { var s = document.createElement('canvas'), w = 240; s.width = w; s.height = Math.round(c.height * w / c.width); s.getContext('2d').drawImage(c, 0, 0, s.width, s.height); return s.toDataURL('image/jpeg', 0.7); }

  // ------------------------------------------------------------ bills ------------------------------------------------------------
  function viewBills(el) {
    var bills = S.data.bills || [], f = S.billFilter; S.billFilter = null;
    if (f) bills = bills.filter(function (x) { return x.booking_id === f; }).concat(bills.filter(function (x) { return x.booking_id !== f; }));
    el.innerHTML = '<section class="st-sec"><button class="st-btn st-btn--primary st-btn--big" id="b-new">' + icon('plus') + esc(t('b_new')) + '</button>' +
      '<h2>' + esc(t('b_recent')) + '</h2>' + (bills.length ? bills.map(function (x) {
        return '<article class="st-card st-billrow"><div class="st-bk__top"><div><h3>' + esc(x.bill_no) + ' · ' + esc(nm(x.guest_name)) + '</h3><div class="st-muted">' + esc(nm(x.place_name)) + ' · ' + esc(dm(x.date)) + '</div></div>' +
          '<div class="st-right"><b class="st-amt">₹' + inr(x.total) + '</b><br><span class="st-pill st-pill--' + (x.status === 'paid' ? 'ok' : 'due') + '">' + esc(x.status === 'paid' ? t('b_status_paid') : t('b_status_due')) + '</span></div></div>' +
          '<div class="st-actions"><button class="st-btn" data-share="' + esc(x.bill_id) + '">' + icon('share') + esc(t('b_reshare')) + '</button>' + (x.status === 'due' && can('money') ? '<button class="st-btn st-btn--gold" data-bpay="' + esc(x.bill_id) + '">' + icon('rupee') + esc(t('pay_btn')) + '</button>' : '') + '</div></article>';
      }).join('') : '<p class="st-empty">' + esc(t('b_none')) + '</p>') + '</section>';
    $('#b-new', el).onclick = function () { billForm(null); };
    $$('[data-share]', el).forEach(function (b) { b.onclick = function () { billResult(findBill(b.dataset.share)); }; });
    $$('[data-bpay]', el).forEach(function (b) { b.onclick = function () { payBill(findBill(b.dataset.bpay)); }; });
  }
  function findBill(id) { return (S.data.bills || []).filter(function (x) { return x.bill_id === id; })[0]; }
  function payBill(x) {
    if (PAY) return PAY.bill(x, function () { load(true); });
    var m = 'cash';
    var p = sheet('<h2>' + esc(t('pay_bill_title', { no: x.bill_no })) + '</h2><p class="st-muted">' + esc(nm(x.guest_name)) + ' · <b>₹' + inr(x.total) + '</b></p>' + methodPick() +
      '<label class="st-field" id="bp-rf" hidden>' + esc(t('pay_ref')) + '<input id="bp-r" maxlength="40"></label><div class="st-err" id="bp-e"></div>' +
      '<div class="st-row"><button class="st-btn" data-x>' + esc(t('cancel')) + '</button><button class="st-btn st-btn--primary st-btn--grow" id="bp-go">' + esc(t('save')) + '</button></div>');
    wireMethod(p, function (v) { m = v; $('#bp-rf', p).hidden = v !== 'upi'; });
    $('#bp-go', p).onclick = function () {
      this.disabled = true;
      api('f.st.pay', { kind: 'bill', bill_id: x.bill_id, amount: x.total, method: m, ref: $('#bp-r', p).value }).then(function (j) {
        if (!j.ok) { $('#bp-go', p).disabled = false; $('#bp-e', p).textContent = errText(j); return; }
        Object.assign(x, j.bill); close(p); toast(t('pay_saved', { amt: inr(x.total) })); load(true);
      });
    };
  }
  function billForm(bk) {
    var td = today(), stays = S.data.bookings.filter(function (b) { return b.checkin <= addDays(td, 1) && b.checkout >= td; });
    var cart = [], pay = '', who = bk ? bk.id : (stays[0] ? stays[0].id : 'walkin'), q = '', bshot = PAY ? PAY.billShot() : null;
    var p = sheet('<h2>' + esc(t('b_new')) + '</h2>' +
      '<label class="st-field">' + esc(t('b_for')) + '<select id="bf-who">' + stays.map(function (b) { return '<option value="' + esc(b.id) + '">' + esc(nm(b.guest) + ' · ' + placeName(b)) + '</option>'; }).join('') + '<option value="walkin">' + esc(t('b_walkin')) + '</option></select></label>' +
      '<div id="bf-walk" hidden><label class="st-field">' + esc(t('b_guest_name')) + '<input id="bf-name" maxlength="60"></label><label class="st-field">' + esc(t('b_phone')) + '<input id="bf-phone" type="tel" inputmode="numeric" maxlength="14"></label>' +
      '<label class="st-field">' + esc(t('b_villa')) + '<select id="bf-place">' + S.data.places.map(function (x) { return '<option value="' + esc(x.key) + '">' + esc(nm(x.name)) + '</option>'; }).join('') + '</select></label></div>' +
      '<input id="bf-q" class="st-search" type="search" placeholder="' + esc(t('b_search')) + '"><div id="bf-menu" class="st-menu"></div>' +
      '<h3 class="st-h3">' + esc(t('b_items')) + '</h3><div id="bf-cart"></div>' +
      '<details class="st-other"><summary>' + icon('plus') + esc(t('b_add_other')) + '</summary><div class="st-grid2"><label class="st-field">' + esc(t('b_item_name')) + '<input id="bf-on" maxlength="60"></label><label class="st-field">' + esc(t('b_rate')) + '<input id="bf-or" type="number" inputmode="decimal" min="0"></label>' +
      '<label class="st-field">' + esc(t('b_qty')) + '<input id="bf-oq" type="number" inputmode="numeric" min="1" value="1"></label><label class="st-field">&nbsp;<select id="bf-oc">' + ['other', 'dining', 'aarti', 'travel', 'extra_stay', 'laundry'].map(function (c) { return '<option value="' + c + '">' + esc(t('cat_' + c)) + '</option>'; }).join('') + '</select></label></div><button class="st-btn" id="bf-oadd">' + icon('plus') + esc(t('b_add')) + '</button></details>' +
      '<label class="st-field">' + esc(t('b_discount')) + '<input id="bf-disc" type="number" inputmode="decimal" min="0" value="0"></label>' +
      '<div class="st-totals" id="bf-tot"></div>' +
      '<div class="st-field">' + esc(t('b_pay_how')) + '<div class="st-grid2" id="bf-pay">' + [['cash', 'b_pay_cash'], ['upi', 'b_pay_upi'], ['villa', 'b_pay_villa'], ['unpaid', 'b_pay_later']].map(function (x) { return '<button type="button" class="st-btn" data-pay="' + x[0] + '" aria-pressed="false">' + esc(t(x[1])) + '</button>'; }).join('') + '</div></div>' +
      '<label class="st-field" id="bf-rf" hidden>' + esc(t('pay_ref')) + '<input id="bf-ref" maxlength="40"></label>' + (bshot ? bshot.html : '') +
      '<div class="st-err" id="bf-e"></div><button class="st-btn st-btn--primary st-btn--big" id="bf-go">' + icon('bill') + esc(t('b_make')) + '</button>', 'st-sheet--full');
    var whoSel = $('#bf-who', p); whoSel.value = who;
    function syncWho() { who = whoSel.value; $('#bf-walk', p).hidden = who !== 'walkin'; }
    whoSel.onchange = syncWho; syncWho();
    function menuHtml() {
      var s = q.trim().toLowerCase(), list = MENU.filter(function (m) { return !s || m.en.toLowerCase().indexOf(s) >= 0 || m.hi.indexOf(s) >= 0; }), secs = [];
      list.forEach(function (m) { if (secs.indexOf(m.sec) < 0) secs.push(m.sec); });
      return secs.map(function (sec) { return '<div class="st-menu__sec"><h4>' + esc(t('menu_' + sec)) + '</h4><div class="st-chips">' + list.filter(function (m) { return m.sec === sec; }).map(function (m) { var i = MENU.indexOf(m); return '<button type="button" class="st-chip" data-add="' + i + '">' + esc(S.lang === 'en' ? m.en : m.hi) + (m.rate ? ' <b>₹' + m.rate + '</b>' : '') + '</button>'; }).join('') + '</div></div>'; }).join('');
    }
    function drawMenu() { $('#bf-menu', p).innerHTML = menuHtml(); $$('[data-add]', p).forEach(function (b) { b.onclick = function () { var m = MENU[Number(b.dataset.add)], ex = cart.filter(function (c) { return c.en === m.en; })[0]; if (ex) ex.qty++; else cart.push({ en: m.en, hi: m.hi, qty: 1, rate: m.rate, cat: m.cat }); drawCart(!m.rate ? m.en : ''); }; }); }
    function drawCart(focus) {
      $('#bf-cart', p).innerHTML = cart.length ? cart.map(function (c, i) {
        return '<div class="st-line"><div class="st-line__n"><b>' + esc(S.lang === 'en' ? c.en : (c.hi || c.en)) + '</b>' + (S.lang !== 'en' && c.hi ? '<small>' + esc(c.en) + '</small>' : '') + '</div>' +
          '<div class="st-qty"><button type="button" data-q="' + i + '" data-d="-1" aria-label="-">' + icon('minus') + '</button><b>' + c.qty + '</b><button type="button" data-q="' + i + '" data-d="1" aria-label="+">' + icon('plus') + '</button></div>' +
          '<input class="st-rate" type="number" inputmode="decimal" min="0" value="' + c.rate + '" data-r="' + i + '" aria-label="' + esc(t('b_rate')) + '"><b class="st-line__a">₹' + inr(c.qty * c.rate) + '</b></div>';
      }).join('') : '<p class="st-empty">' + esc(t('b_empty')) + '</p>';
      $$('[data-q]', p).forEach(function (b) { b.onclick = function () { var c = cart[Number(b.dataset.q)]; c.qty += Number(b.dataset.d); if (c.qty <= 0) cart.splice(Number(b.dataset.q), 1); drawCart(); }; });
      $$('[data-r]', p).forEach(function (r) { r.oninput = function () { cart[Number(r.dataset.r)].rate = Math.max(0, Number(r.value) || 0); totals(); var a = r.parentNode.querySelector('.st-line__a'); var c = cart[Number(r.dataset.r)]; a.textContent = '₹' + inr(c.qty * c.rate); }; });
      if (focus) { var idx = cart.map(function (c) { return c.en; }).indexOf(focus), r = $('[data-r="' + idx + '"]', p); if (r) { r.focus(); r.select(); } }
      totals();
    }
    function sums() { var sub = cart.reduce(function (s, c) { return s + c.qty * c.rate; }, 0), d = Math.min(sub, Math.max(0, Number($('#bf-disc', p).value) || 0)); return { sub: sub, disc: d, total: sub - d }; }
    function totals() { var s = sums(); $('#bf-tot', p).innerHTML = '<div><span>' + esc(t('b_subtotal')) + '</span><b>₹' + inr(s.sub) + '</b></div>' + (s.disc ? '<div><span>' + esc(t('b_discount')) + '</span><b>− ₹' + inr(s.disc) + '</b></div>' : '') + '<div class="big"><span>' + esc(t('b_total')) + '</span><b>₹' + inr(s.total) + '</b></div>'; }
    $('#bf-q', p).oninput = function () { q = this.value; drawMenu(); };
    $('#bf-disc', p).oninput = totals;
    $('#bf-oadd', p).onclick = function () { var n = $('#bf-on', p).value.trim(), r = Number($('#bf-or', p).value) || 0, qn = Math.max(1, Number($('#bf-oq', p).value) || 1); if (!n) return $('#bf-on', p).focus(); cart.push({ en: n, hi: '', qty: qn, rate: r, cat: $('#bf-oc', p).value }); $('#bf-on', p).value = ''; $('#bf-or', p).value = ''; drawCart(); };
    $$('[data-pay]', p).forEach(function (b) { b.onclick = function () { pay = b.dataset.pay; $$('[data-pay]', p).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); $('#bf-rf', p).hidden = pay !== 'upi'; if (bshot) bshot.show(p, pay === 'upi'); }; });
    if (bshot) bshot.wire(p);
    drawMenu(); drawCart();
    var clientId = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    $('#bf-go', p).onclick = function () {
      var err = $('#bf-e', p), items = cart.filter(function (c) { return c.qty > 0; }), s = sums();
      if (!items.length || !(s.total > 0)) { err.textContent = t('e_no_items'); return; }
      if (!pay) { err.textContent = t('e_payment'); return; }
      if (who === 'walkin' && !$('#bf-name', p).value.trim()) { err.textContent = t('e_guest'); return; }
      if (who === 'walkin' && pay === 'villa') { err.textContent = t('e_villa_needs_booking'); return; }
      var cats = []; items.forEach(function (c) { if (cats.indexOf(c.cat) < 0) cats.push(c.cat); });
      var bill = { client_id: clientId, items: items.map(function (c) { return { name: c.en, name_hi: c.hi, qty: c.qty, rate: c.rate }; }), discount: s.disc, payment: pay, ref: $('#bf-ref', p).value, categories: cats };
      if (pay === 'upi' && bshot && bshot.get()) bill.proof = bshot.get();
      if (who === 'walkin') { bill.place = $('#bf-place', p).value; bill.guest_name = $('#bf-name', p).value.trim(); bill.phone = $('#bf-phone', p).value; } else bill.booking_id = who;
      var go = this; go.disabled = true; go.textContent = t('b_making');
      api('f.st.bill.save', { bill: bill }).then(function (j) {
        go.disabled = false; go.innerHTML = icon('bill') + esc(t('b_make'));
        if (!j.ok) { err.textContent = errText(j); return; }
        S.data.bills = [j.bill].concat((S.data.bills || []).filter(function (x) { return x.bill_id !== j.bill.bill_id; }));
        var b = byId(j.bill.booking_id); if (b && j.bill.status === 'due' && !j.duplicate) b.bills_due = (b.bills_due || 0) + j.bill.total;
        close(p); billResult(j.bill); if (S.tab === 'bills' || S.tab === 'today') render();
      });
    };
  }
  function billResult(x) {
    var p = sheet('<h2>' + esc(t('b_made', { no: x.bill_no })) + '</h2><div class="st-loading"><div class="st-spin"></div></div>', 'st-sheet--full');
    window.StaffBill.make(Object.assign({ staff_name: (S.staff && S.staff.name) || x.staff_name }, x)).then(function (r) {
      var gl = S.lang === 'en' ? 'en' : 'hi', msg = I.g(gl, 'bill', { guest: String(x.guest_name || '').split(' ')[0], no: x.bill_no, total: inr(x.total), status: I.g(gl, x.status === 'paid' ? 'paid' : 'due'), items: x.items.map(function (i) { return '• ' + i.name + ' × ' + i.qty + ' = ₹' + inr(i.qty * i.rate); }).join('\n') });
      var file = window.File ? new File([r.pdf], r.filename, { type: 'application/pdf' }) : null, canFile = !!(file && navigator.canShare && navigator.canShare({ files: [file] }));
      var dl = URL.createObjectURL(r.pdf), wa = waNum(x.phone);
      $('.st-loading', p).outerHTML = '<img class="st-billimg" src="' + r.preview + '" alt="' + esc(x.bill_no) + '">' +
        '<div class="st-stack">' + (canFile ? '<button class="st-btn st-btn--wa st-btn--big" id="br-share">' + icon('share') + esc(t('b_share')) + '</button>' : '') +
        '<a class="st-btn' + (canFile ? '' : ' st-btn--primary st-btn--big') + '" href="' + dl + '" download="' + esc(r.filename) + '">' + esc(t('b_download')) + '</a>' +
        (wa ? '<a class="st-btn" target="_blank" rel="noopener" href="https://wa.me/' + wa + '?text=' + encodeURIComponent(msg) + '">' + icon('wa') + esc(t('b_msg')) + '</a>' : '') +
        '<button class="st-btn" data-x>' + esc(t('b_close')) + '</button></div>';
      var sh = $('#br-share', p); if (sh) sh.onclick = function () { navigator.share({ files: [file], title: x.bill_no, text: msg }).catch(function (e) { if (!e || e.name !== 'AbortError') toast(t('b_share_fail'), true); }); };
    }, function () { $('.st-loading', p).innerHTML = '<p>' + esc(t('e_generic')) + '</p>'; });
  }

  // ------------------------------------------------------------ start ------------------------------------------------------------
  if (window.StaffManager) window.StaffManager.init({ S: S, api: api, t: t, nm: nm, esc: esc, $: $, $$: $$, toast: toast, sheet: sheet, close: close, icon: icon, render: render, dm: dm, hm: hm, errText: errText });
  setInterval(function () { if (S.token && S.data && document.visibilityState === 'visible' && !$('.st-sheet-wrap') && Date.now() - S.loadedAt > 5 * 6e4) load(true); }, 30000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && S.token && S.data && Date.now() - S.loadedAt > 2 * 6e4 && !$('.st-sheet-wrap')) load(true); });
  function openFromLink() { var m = location.hash.match(/^#review=([^&]+)/); if (!m || !S.data) return; var b = byId(decodeURIComponent(m[1])); history.replaceState(null, '', location.pathname + (DEMO ? '?demo=1' : '') + '#today'); S.tab = 'today'; render(); if (b) guestReview(b); }
  var _load = load; load = function (q) { return _load(q).then(function () { openFromLink(); }); };
  if (/^#review=/.test(location.hash)) S.tab = 'today';
  if (DEMO) { var sc = document.createElement('script'); sc.src = '/staff/demo.js'; sc.onload = function () { render(); }; document.head.appendChild(sc); }
  else render();
})();
