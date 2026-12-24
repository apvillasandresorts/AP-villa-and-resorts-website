/**
 * AP Villas · guest breakfast menu (www.apvillasandresorts.in/breakfast/?k=…). The caretaker sends this link from the staff app.
 * The key opens only this one stay (signed on the server, docs/founder-os/FoBreakfast.gs). Hindi and English; the menu, its titles
 * and the order-time line come from Founder OS. ?demo=1 shows sample data and sends nothing.
 */
(function () {
  'use strict';
  var DIRECT = 'https://script.google.com/macros/s/AKfycbzmtIwOzGohnjEOfp7RZ1cU8JtwkCb6mEZiHEa8j_gknh-zkVbHz4oEV1Mu5xTaNpo7/exec';
  var API = location.hostname === 'localhost' || location.hostname === '127.0.0.1' ? DIRECT : '/api/fo';
  if (location.hostname === 'localhost' && location.port === '3100') API = '/api';   // tests/founder/dev-server.mjs
  var qs = new URLSearchParams(location.search), KEY = qs.get('k') || '', DEMO = qs.get('demo') === '1';
  var root = document.getElementById('bf-root');
  var L = qs.get('l') === 'hi' || qs.get('l') === 'en' ? qs.get('l') : (function () { try { return localStorage.getItem('bf_lang') || (/^hi/i.test(navigator.language || '') ? 'hi' : 'en'); } catch (e) { return 'en'; } })();
  var W = {
    en: { hello: 'Namaste {name} ji', stay: '{villa} · {from} to {to}', morning: 'Which morning?', closed: 'closed', members: 'How many members?', drinks: 'Tea or coffee for each member',
      drinks_left: '{n} without a drink', items_help: 'Untick anything you do not want. It is made for every member.', extras_help: 'Charged on your villa bill.', note: 'Anything the caretaker should know? (optional)',
      note_ph: 'For example: less sugar, ready by 8 AM', send: 'Send order', update: 'Change order', sending: 'Sending…', total: 'Extra items total: ₹{n}', each: '₹{n} each',
      sent: 'Thank you, your order is with the caretaker.', changed: 'Your order is changed.', your_orders: 'Your breakfast orders', st_ordered: 'Order received', st_preparing: 'Being prepared', st_served: 'Served',
      edit: 'Change', ended: 'This stay has ended. Thank you for staying with us.', no_open: 'Orders for your stay have closed.', e_net: 'Could not send. Check the internet and try again.',
      e_bad_link: 'This link does not work. Please ask the caretaker for a new one.', e_empty: 'Choose at least one item.', locked: 'The caretaker has started this order. Call or WhatsApp them for changes.',
      demo: 'Demo: sample menu, nothing is sent.', for_m: '{n} members', tea: 'Tea', coffee: 'Coffee', brand: 'AP Villas & Resorts', retry: 'Try again', minus: 'One less', plus: 'One more' },
    hi: { hello: 'नमस्ते {name} जी', stay: '{villa} · {from} से {to}', morning: 'किस सुबह के लिए?', closed: 'बंद', members: 'कितने सदस्य?', drinks: 'हर सदस्य के लिए चाय या कॉफ़ी',
      drinks_left: '{n} के लिए कोई पेय नहीं', items_help: 'जो नहीं चाहिए उसका टिक हटा दें। यह हर सदस्य के लिए बनेगा।', extras_help: 'इसका पैसा विला के बिल में जुड़ेगा।', note: 'केयरटेकर को कुछ बताना है? (अगर चाहें)',
      note_ph: 'जैसे: कम चीनी, सुबह 8 बजे तक', send: 'ऑर्डर भेजें', update: 'ऑर्डर बदलें', sending: 'भेजा जा रहा है…', total: 'अतिरिक्त चीज़ों का कुल: ₹{n}', each: '₹{n} प्रति',
      sent: 'धन्यवाद, आपका ऑर्डर केयरटेकर तक पहुँच गया है।', changed: 'आपका ऑर्डर बदल गया है।', your_orders: 'आपके नाश्ते के ऑर्डर', st_ordered: 'ऑर्डर मिल गया', st_preparing: 'बन रहा है', st_served: 'परोस दिया',
      edit: 'बदलें', ended: 'आपका ठहराव पूरा हो गया। हमारे साथ रुकने के लिए धन्यवाद।', no_open: 'आपके ठहराव के ऑर्डर बंद हो गए हैं।', e_net: 'नहीं भेज पाए। इंटरनेट देखकर दोबारा कोशिश करें।',
      e_bad_link: 'यह लिंक काम नहीं कर रहा। केयरटेकर से नया लिंक लें।', e_empty: 'कम से कम एक चीज़ चुनें।', locked: 'केयरटेकर ने यह ऑर्डर बनाना शुरू कर दिया है। बदलाव के लिए उन्हें फ़ोन या WhatsApp करें।',
      demo: 'डेमो: नमूना मेन्यू, कुछ भी नहीं भेजा जाता।', for_m: '{n} सदस्य', tea: 'चाय', coffee: 'कॉफ़ी', brand: 'AP Villas & Resorts', retry: 'दोबारा कोशिश करें', minus: 'एक कम', plus: 'एक ज़्यादा' },
  };
  var S = { data: null, date: '', members: 1, tea: 0, coffee: 0, items: {}, extras: {}, note: '', msg: '' };

  function t(k, o) { return String((W[L] || W.en)[k] || W.en[k] || k).replace(/\{(\w+)\}/g, function (m, x) { return o && o[x] != null ? o[x] : m; }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  function nm(x) { return L === 'hi' ? (x.hi || x.en) : (x.en || x.hi); }
  function mt(k) { var m = S.data.menu; return L === 'hi' ? (m[k + '_hi'] || m[k + '_en']) : (m[k + '_en'] || m[k + '_hi']); }
  function day(d, long) { var x = new Date(d + 'T00:00:00Z'); return isNaN(x) ? d : x.toLocaleDateString(L === 'hi' ? 'hi-IN' : 'en-IN', long ? { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' } : { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }); }
  function inr(n) { return Math.round(Number(n) || 0).toLocaleString('en-IN'); }

  function api(action, body) {
    if (DEMO) return demo(action, body || {});
    var opts = { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action: action, k: KEY }, body || {})), credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' };
    return fetch(API, opts).catch(function () { return API === DIRECT ? Promise.reject(new Error('net')) : fetch(DIRECT, opts); })
      .then(function (r) { if (!r.ok) throw new Error('net'); return r.json(); })
      .catch(function () { return { ok: false, code: 'net' }; });
  }
  function errText(j) { var k = 'e_' + (j && j.code || ''); return (W[L][k] || W.en[k]) ? t(k) : (j && j.error) || t('e_net'); }

  function shell(inner) {
    document.documentElement.lang = L;
    root.innerHTML = (DEMO ? '<div class="bf-demo">' + esc(t('demo')) + '</div>' : '') +
      '<header class="bf-head"><img src="/assets/brand/logo-emblem-96.webp" alt="" width="44" height="44"><div><b>' + esc(t('brand')) + '</b><span>' + esc(S.data ? mt('title') : 'Breakfast menu · नाश्ते का मेन्यू') + '</span></div>' +
      '<div class="bf-lang" role="group" aria-label="Language / भाषा"><button type="button" data-l="hi" aria-pressed="' + (L === 'hi') + '">हिन्दी</button><button type="button" data-l="en" aria-pressed="' + (L === 'en') + '">English</button></div></header>' +
      '<main class="bf-main">' + inner + '</main>';
    $$('[data-l]').forEach(function (b) { b.onclick = function () { L = b.dataset.l; try { localStorage.setItem('bf_lang', L); } catch (e) {} render(); }; });
  }
  function load() {
    shell('<div class="bf-loading"><div class="bf-spin"></div></div>');
    if (!KEY && !DEMO) { shell('<div class="bf-card bf-center"><p>' + esc(t('e_bad_link')) + '</p></div>'); return; }
    api('f.bf.menu').then(function (j) {
      if (!j.ok) { shell('<div class="bf-card bf-center"><p>' + esc(errText(j)) + '</p>' + (j.code === 'net' || j.code === 'busy' ? '<button class="bf-btn bf-btn--primary" id="bf-retry">' + esc(t('retry')) + '</button>' : '') + '</div>'); var r = $('#bf-retry'); if (r) r.onclick = load; return; }
      S.data = j; pickDefault(); render();
    });
  }
  function orderFor(d) { return (S.data.orders || []).filter(function (o) { return o.date === d; })[0]; }
  function openMornings() { return S.data.mornings.filter(function (m) { return m.open; }); }
  /** First open morning after check-in day (or check-in day if it is the only one), prefilled from an order already made. */
  function pickDefault() {
    var open = openMornings(), pick = open.filter(function (m) { return m.date > S.data.stay.checkin && !orderFor(m.date); })[0] || open.filter(function (m) { return !orderFor(m.date); })[0] || open[0];
    setDate(pick ? pick.date : '');
  }
  function setDate(d) {
    var m = S.data.menu, o = d && orderFor(d);
    S.date = d; S.msg = '';
    S.members = o ? o.members : S.data.stay.members;
    S.items = {}; m.included.forEach(function (x) { S.items[x.id] = o ? o.items.indexOf(x.id) >= 0 : true; });
    S.tea = o ? o.tea : S.members; S.coffee = o ? o.coffee : 0;
    S.extras = {}; if (o) o.extras.forEach(function (e) { S.extras[e.id] = e.qty; });
    S.note = o ? o.note : '';
  }
  function stepper(id, val, min, max) {
    return '<div class="bf-step" data-step="' + id + '"><button type="button" data-d="-1" aria-label="' + esc(t('minus')) + '"' + (val <= min ? ' disabled' : '') + '>−</button><output>' + val + '</output><button type="button" data-d="1" aria-label="' + esc(t('plus')) + '"' + (val >= max ? ' disabled' : '') + '>+</button></div>';
  }
  function statusPill(o) { return '<span class="bf-pill bf-pill--' + esc(o.status) + '">' + esc(t('st_' + o.status)) + '</span>'; }
  function describe(o) {
    var m = S.data.menu, parts = [];
    if (o.items.length) parts.push(o.items.map(function (id) { var x = m.included.filter(function (y) { return y.id === id; })[0]; return x ? nm(x) : id; }).join(', ') + ' × ' + o.members);
    if (o.tea) parts.push(t('tea') + ' × ' + o.tea); if (o.coffee) parts.push(t('coffee') + ' × ' + o.coffee);
    o.extras.forEach(function (e) { parts.push(nm(e) + ' × ' + e.qty); });
    return parts.join(' · ');
  }
  function render() {
    if (!S.data) return load();
    var d = S.data, m = d.menu, st = d.stay, open = openMornings(), cur = S.date && orderFor(S.date), locked = cur && cur.status !== 'ordered';
    var head = '<section class="bf-hero"><p class="bf-hello">' + esc(t('hello', { name: st.guest || '' })) + '</p><h1>' + esc(mt('title')) + '</h1><p class="bf-stay">' + esc(t('stay', { villa: st.villa + (st.unit ? ' · ' + st.unit : ''), from: day(st.checkin), to: day(st.checkout) })) + '</p>' +
      (mt('note') ? '<p class="bf-note">' + esc(mt('note')) + '</p>' : '') + '</section>';
    var mine = (d.orders || []).length ? '<section class="bf-card"><h2>' + esc(t('your_orders')) + '</h2>' + d.orders.map(function (o) {
      var mo = d.mornings.filter(function (x) { return x.date === o.date; })[0];
      return '<div class="bf-order"><div><b>' + esc(day(o.date, true)) + '</b> ' + statusPill(o) + '<div class="bf-muted">' + esc(describe(o)) + (o.extras_total ? ' · ₹' + inr(o.extras_total) : '') + '</div>' + (o.note ? '<div class="bf-muted">“' + esc(o.note) + '”</div>' : '') + '</div>' +
        (o.status === 'ordered' && mo && mo.open && o.date !== S.date ? '<button type="button" class="bf-btn bf-btn--sm" data-edit="' + esc(o.date) + '">' + esc(t('edit')) + '</button>' : '') + '</div>';
    }).join('') + '</section>' : '';
    if (st.ended || !open.length) { shell(head + mine + '<div class="bf-card bf-center"><p>' + esc(st.ended ? t('ended') : t('no_open')) + '</p></div>'); wireEdit(); return; }
    var drinksLeft = S.members - S.tea - S.coffee, total = m.extras.reduce(function (s, e) { return s + (S.extras[e.id] || 0) * e.price; }, 0);
    var form = '<form class="bf-card" id="bf-form" novalidate>' +
      '<h2>' + esc(t('morning')) + '</h2><div class="bf-days">' + d.mornings.map(function (x) { var o = orderFor(x.date); return '<button type="button" class="bf-day" data-day="' + esc(x.date) + '" aria-pressed="' + (x.date === S.date) + '"' + (x.open ? '' : ' disabled') + '><b>' + esc(day(x.date)) + '</b><small>' + esc(!x.open ? t('closed') : o ? t('st_' + o.status) : '') + '</small></button>'; }).join('') + '</div>' +
      '<div class="bf-row"><h2>' + esc(t('members')) + '</h2>' + stepper('members', S.members, 1, st.max_members) + '</div>' +
      (m.included.length ? '<h2>' + esc(mt('included')) + ' <small>' + esc(t('for_m', { n: S.members })) + '</small></h2><p class="bf-muted bf-small">' + esc(t('items_help')) + '</p><div class="bf-items">' + m.included.map(function (x) { return '<button type="button" class="bf-item" data-item="' + esc(x.id) + '" aria-pressed="' + !!S.items[x.id] + '"><span class="bf-tick" aria-hidden="true"></span>' + esc(nm(x)) + '</button>'; }).join('') + '</div>' : '') +
      (m.drinks.length ? '<h2>' + esc(t('drinks')) + '</h2>' + m.drinks.map(function (x) { return '<div class="bf-row bf-row--line"><span>' + esc(nm(x)) + '</span>' + stepper(x.id, S[x.id] || 0, 0, S.members - (S.tea + S.coffee) + (S[x.id] || 0)) + '</div>'; }).join('') +
        (drinksLeft > 0 ? '<p class="bf-muted bf-small">' + esc(t('drinks_left', { n: drinksLeft })) + '</p>' : '') : '') +
      (m.extras.length ? '<h2>' + esc(mt('extras')) + '</h2><p class="bf-muted bf-small">' + esc(t('extras_help')) + '</p>' + m.extras.map(function (x) { return '<div class="bf-row bf-row--line"><span>' + esc(nm(x)) + '<small class="bf-muted"> · ' + esc(t('each', { n: inr(x.price) })) + '</small></span>' + stepper('x:' + x.id, S.extras[x.id] || 0, 0, 30) + '</div>'; }).join('') +
        (total ? '<p class="bf-total">' + esc(t('total', { n: inr(total) })) + '</p>' : '') : '') +
      '<label class="bf-field"><span>' + esc(t('note')) + '</span><textarea id="bf-note" maxlength="300" rows="2" placeholder="' + esc(t('note_ph')) + '">' + esc(S.note) + '</textarea></label>' +
      (locked ? '<p class="bf-warn">' + esc(t('locked')) + '</p>' : '') +
      '<div class="bf-msg" id="bf-msg" role="status">' + esc(S.msg) + '</div><button class="bf-btn bf-btn--primary bf-btn--big" type="submit"' + (locked ? ' disabled' : '') + '>' + esc(cur ? t('update') : t('send')) + '</button></form>';
    var y = window.scrollY; shell(head + mine + form); window.scrollTo(0, y);
    wireEdit();
    $$('[data-day]').forEach(function (b) { b.onclick = function () { setDate(b.dataset.day); render(); }; });
    $$('[data-item]').forEach(function (b) { b.onclick = function () { S.items[b.dataset.item] = !S.items[b.dataset.item]; render(); }; });
    $$('[data-step]').forEach(function (w) { $$('button', w).forEach(function (b) { b.onclick = function () {
      var k = w.dataset.step, dlt = Number(b.dataset.d);
      if (k === 'members') { S.members = Math.max(1, Math.min(st.max_members, S.members + dlt)); while (S.tea + S.coffee > S.members) { if (S.coffee) S.coffee--; else S.tea--; } if (dlt > 0 && S.tea + S.coffee === S.members - 1) S.tea++; }
      else if (k.indexOf('x:') === 0) { var id = k.slice(2); S.extras[id] = Math.max(0, Math.min(30, (S.extras[id] || 0) + dlt)); }
      else S[k] = Math.max(0, Math.min(S.members - (S.tea + S.coffee) + (S[k] || 0), (S[k] || 0) + dlt));
      S.note = $('#bf-note').value; render();
    }; }); });
    $('#bf-note').oninput = function () { S.note = this.value; };
    $('#bf-form').onsubmit = function (e) {
      e.preventDefault();
      var items = m.included.filter(function (x) { return S.items[x.id]; }).map(function (x) { return x.id; }), extras = Object.keys(S.extras).filter(function (k) { return S.extras[k] > 0; }).map(function (k) { return { id: k, qty: S.extras[k] }; });
      if (!items.length && !extras.length && !S.tea && !S.coffee) { $('#bf-msg').textContent = t('e_empty'); return; }
      var btn = $('button[type="submit"]', this); btn.disabled = true; btn.textContent = t('sending');
      api('f.bf.order', { date: S.date, members: S.members, tea: S.tea, coffee: S.coffee, items: items, extras: extras, note: S.note, lang: L }).then(function (j) {
        if (!j.ok) { btn.disabled = false; btn.textContent = cur ? t('update') : t('send'); $('#bf-msg').textContent = j.code === 'preparing' ? t('locked') : errText(j); return; }
        var list = (S.data.orders || []).filter(function (o) { return o.date !== j.order.date; }); list.push(j.order); list.sort(function (a, c) { return a.date < c.date ? -1 : 1; }); S.data.orders = list;
        var was = S.date; setDate(was); S.msg = j.changed ? t('changed') : t('sent'); render();
        var mm = $('#bf-msg'); if (mm) mm.classList.add('bf-msg--ok');
        var mo = $('.bf-card'); if (mo) mo.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    };
  }
  function wireEdit() { $$('[data-edit]').forEach(function (b) { b.onclick = function () { setDate(b.dataset.edit); render(); var f = $('#bf-form'); if (f) f.scrollIntoView({ behavior: 'smooth', block: 'start' }); }; }); }

  // ---- demo (?demo=1): sample stay and menu, made up on the phone ----
  function demo(action, b) {
    var td = new Date(Date.now() + 330 * 6e4).toISOString().slice(0, 10), add = function (n) { return new Date(Date.parse(td + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10); };
    window.__bfDemo = window.__bfDemo || { ok: true, today: td, now: '07:30',
      menu: { title_en: 'Breakfast menu', title_hi: 'नाश्ते का मेन्यू', included_en: 'Included breakfast', included_hi: 'शामिल नाश्ता', extras_en: 'Extra items', extras_hi: 'अतिरिक्त चीज़ें',
        note_en: 'Breakfast orders are taken 7 AM to 9 AM. Choose here any time before 9 AM on the morning you want it.', note_hi: 'नाश्ते के ऑर्डर सुबह 7 से 9 बजे तक लिए जाते हैं। जिस सुबह नाश्ता चाहिए, उस दिन सुबह 9 बजे से पहले कभी भी यहाँ चुन लें।', start: '07:00', end: '09:00',
        included: [{ id: 'poha', en: 'Poha', hi: 'पोहा' }, { id: 'samosa', en: 'Samosa', hi: 'समोसा' }, { id: 'jalebi', en: 'Jalebi', hi: 'जलेबी' }, { id: 'toast', en: 'Bread toast', hi: 'ब्रेड टोस्ट' }],
        drinks: [{ id: 'tea', en: 'Tea', hi: 'चाय' }, { id: 'coffee', en: 'Coffee', hi: 'कॉफ़ी' }], extras: [{ id: 'extra-poha', en: 'Extra poha (plate)', hi: 'अतिरिक्त पोहा (प्लेट)', price: 75 }, { id: 'extra-samosa', en: 'Extra samosa (2 pcs)', hi: 'अतिरिक्त समोसा (2)', price: 50 }, { id: 'extra-jalebi', en: 'Extra jalebi (plate)', hi: 'अतिरिक्त जलेबी (प्लेट)', price: 100 }, { id: 'extra-toast', en: 'Extra bread toast (2 slices)', hi: 'अतिरिक्त ब्रेड टोस्ट (2 स्लाइस)', price: 60 }, { id: 'extra-tea', en: 'Extra tea', hi: 'अतिरिक्त चाय', price: 40 }, { id: 'extra-coffee', en: 'Extra coffee', hi: 'अतिरिक्त कॉफ़ी', price: 40 }, { id: 'water-500', en: 'Water bottle (500 ml)', hi: 'पानी की बोतल (500 ml)', price: 20 }, { id: 'water-1l', en: 'Water bottle (1 litre)', hi: 'पानी की बोतल (1 लीटर)', price: 30 }] },
      stay: { villa: 'Rudrangan Suites', unit: 'Classic Suite', guest: 'Sample', checkin: td, checkout: add(2), members: 6, max_members: 10, ended: false },
      mornings: [{ date: td, open: true }, { date: add(1), open: true }, { date: add(2), open: true }], orders: [] };
    var D = window.__bfDemo, out;
    if (action === 'f.bf.menu') out = D;
    else {
      var ex = D.orders.filter(function (o) { return o.date === b.date; })[0], m = D.menu;
      var o = { date: b.date, members: b.members, tea: b.tea, coffee: b.coffee, items: b.items, extras: b.extras.map(function (e) { var x = m.extras.filter(function (y) { return y.id === e.id; })[0]; return { id: e.id, en: x.en, hi: x.hi, price: x.price, qty: e.qty }; }), note: b.note, status: 'ordered' };
      o.extras_total = o.extras.reduce(function (s, e) { return s + e.price * e.qty; }, 0);
      D.orders = D.orders.filter(function (x) { return x.date !== b.date; }).concat([o]);
      out = { ok: true, order: o, changed: !!ex };
    }
    return new Promise(function (res) { setTimeout(function () { res(JSON.parse(JSON.stringify(out))); }, 300); });
  }
  load();
})();
