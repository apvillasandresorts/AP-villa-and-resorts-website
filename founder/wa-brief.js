/**
 * AP Villas Founder OS · Morning update for the team on WhatsApp (front screen button, founder and managers).
 * Builds the day's caretaker message from the Founder OS ledger: each villa's check-ins grouped by suite/unit, with the guest's
 * name, mobile and what is still to collect, then the day's checkouts and the founder's daily lines. He edits it, then one tap
 * opens WhatsApp with the text filled in (wa.me share: he picks the group and taps send). WhatsApp has no way for a normal
 * number to post into a group from a link, so nothing is ever sent by itself.
 * The group invite link and the daily lines are kept on this device only (localStorage), never in this public repo.
 */
(function () {
  'use strict';
  var KEY_LINES = 'fo_wa_lines', KEY_GROUP = 'fo_wa_group', KEY_CO = 'fo_wa_checkouts', KEY_PREP = 'fo_wa_prep';
  var DEFAULT_LINES = 'Aajke saare checkout food payment k baad hi krwana complete.\nAnd food bill bhejdo sbko\nOr aajwale guest se bhi subh se khane ka or gaadi ka poochlena';

  // Room prep: same list and counts as the caretaker app (docs/founder-os/FoStaff.gs FO_STAFF_CHECKLIST / FO_STAFF_AREAS);
  // the founder's own list (Staff & Housekeeping → Room checklist, Settings staff_checklist) wins when saved.
  var CHECKLIST = [
    { id: 'water', en: 'Drinking water bottles', rule: 'guest', n: 2 }, { id: 'towels', en: 'Fresh towels', rule: 'guest', n: 1 },
    { id: 'linen', en: 'Fresh bedsheets and pillow covers', rule: 'room', n: 1 }, { id: 'soap', en: 'Soap', rule: 'bathroom', n: 1 },
    { id: 'dispensers', en: 'Shampoo, body wash, hand wash filled', rule: 'bathroom', n: 1 }, { id: 'toiletries', en: 'Toiletries kit (toothpaste, comb)', rule: 'guest', n: 1 },
    { id: 'tissue', en: 'Toilet paper / tissues', rule: 'bathroom', n: 1 }, { id: 'dustbin', en: 'Empty dustbins with new bags', rule: 'check', n: 0 },
    { id: 'geyser', en: 'Hot water, lights, fans, AC and TV remote work', rule: 'check', n: 0 }, { id: 'wifi_card', en: 'Wi-Fi and house rules card in the room', rule: 'check', n: 0 }];
  var AREAS = { 'divinestay': { room: 3, bathroom: 1 }, 'ap-suite': { room: 2, bathroom: 1 }, 'om-shanti-stay': { room: 2, bathroom: 1 }, 'villa-aranya': { room: 3, bathroom: 1 },
    'rudrangan-suites|classic': { room: 2, bathroom: 2 }, 'rudrangan-suites|deluxe': { room: 2, bathroom: 2 }, 'rudrangan-suites|supreme': { room: 2, bathroom: 2 } };
  // Sleeping places on beds (2 per king bed, 1 per single) and the most extra mattresses, from the owner's bed list (business-facts.json, 21 Dec 2026).
  // Villas whose beds are not recorded yet get a blank for him to fill.
  var BEDS = { 'rudrangan-suites|classic': [4, 4], 'rudrangan-suites|deluxe': [5, 10], 'rudrangan-suites|supreme': [8, 10] };
  // Short Hinglish words with a picture, one job per line, so the team can read it at a glance.
  var SAY = { water: ['💧', 'Paani bottle'], towels: ['🧺', 'Towel'], linen: ['🛏️', 'Nayi chadar + takiya cover'], soap: ['🧼', 'Sabun'], dispensers: ['🧴', 'Shampoo, handwash bharna'],
    toiletries: ['🪥', 'Toothpaste kit'], tissue: ['🧻', 'Tissue / toilet paper'], dustbin: ['🗑️', 'Dustbin khali, nayi thaili'], geyser: ['💡', 'Geyser, light, pankha, AC, TV check'], wifi_card: ['📶', 'WiFi card room me rakhna'] };
  var CLEAN = [['🧹', 'Jhadu pocha'], ['🚽', 'Bathroom dhona'], ['🍳', 'Kitchen saaf']];
  function parse(v, d) { if (v && typeof v === 'object') return v; try { var x = JSON.parse(v || 'null'); return x == null ? d : x; } catch (e) { return d; } }
  function sayOf(id) { var w = SAY[id]; return w ? w[0] + ' ' + w[1] : ''; }
  function word(cf, it) { return (cf.words && cf.words[it.id]) || sayOf(it.id) || '▪️ ' + (it.en || it.id); }
  /** The founder's message setup: saved in Founder OS (Settings wa_morning, every device), else this device's older copy, else defaults. */
  function config(settings) {
    var sv = parse(settings && settings.wa_morning, {}) || {}, dev = {};
    var dl = store('get', KEY_LINES), dg = store('get', KEY_GROUP); if (dl != null) dev.lines = dl; if (dg) dev.group = dg;
    var beds = {}; Object.keys(BEDS).forEach(function (k) { beds[k] = BEDS[k].slice(); });
    Object.keys(sv.beds || {}).forEach(function (k) { beds[k] = sv.beds[k]; });
    return { lines: sv.lines != null ? sv.lines : dev.lines != null ? dev.lines : DEFAULT_LINES, clean: sv.clean != null ? sv.clean : CLEAN.map(function (c) { return c[0] + ' ' + c[1]; }).join('\n'),
      group: sv.group != null && sv.group !== '' ? sv.group : dev.group || '', beds: beds, words: sv.words || {}, saved: !!settings && settings.wa_morning != null };
  }
  function amt(v) { return String(Math.round(v)); }   // his style: "4500/-"
  function dayLabel(d) { var t = new Date(String(d).slice(0, 10) + 'T00:00:00Z'); return isNaN(t) ? d : t.getUTCDate() + ' ' + t.toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' }).toLowerCase(); }
  function payLine(x) {
    if (!x || x.balance == null) return 'amount - ?';
    return x.balance > 0.5 ? 'pending - ' + amt(x.balance) + '/-' : 'payment complete ✅';
  }

  /**
   * Pure message builder (tests/founder/wa-brief.test.mjs).
   * o: { date, bookings, guests, properties, unitsOf(pid), balanceOf(b), propName(pid), checkouts (bool), lines (string) }
   */
  function build(o) {
    var guests = {}; (o.guests || []).forEach(function (g) { guests[g.guest_id] = g; });
    var live = (o.bookings || []).filter(function (b) { return b.status === 'confirmed' || b.status === 'tentative'; });
    var arr = live.filter(function (b) { return b.checkin === o.date; }), dep = live.filter(function (b) { return b.checkout === o.date; });
    var order = (o.properties || []).map(function (p) { return p.property_id; });
    function pidRank(pid) { var i = order.indexOf(pid); return i < 0 ? 999 : i; }
    var byProp = {}; arr.forEach(function (b) { (byProp[b.property_id] = byProp[b.property_id] || []).push(b); });
    var set = o.settings || {}, list = parse(set.staff_checklist, null), areas = parse(set.staff_areas, {}) || {}, cf = o.config || config(set);
    if (!Array.isArray(list) || !list.length) list = CHECKLIST;
    function need(b) {
      var key = b.property_id + (b.unit ? '|' + b.unit : ''), base = AREAS[key] || { room: 1, bathroom: 1 }, ov = areas[key] || {};
      return { room: isFinite(Number(ov.room)) && ov.room !== '' && ov.room != null ? Number(ov.room) : base.room, bathroom: isFinite(Number(ov.bathroom)) && ov.bathroom !== '' && ov.bathroom != null ? Number(ov.bathroom) : base.bathroom };
    }
    function guestLine(b) {
      var g = guests[b.guest_id] || {}, phone = String(g.phone || b.guest_phone || '').replace(/[^\d+]/g, '');
      var head = [b.guest_name || 'Guest', phone || 'number - ?', payLine(o.balanceOf(b))].join(' - ') + (b.status === 'tentative' ? ' (abhi pakka nahi)' : '');
      if (!o.prep) return head;
      var ad = Math.round(Number(b.adults) || 0), ch = Math.round(Number(b.children) || 0), rows = [head];
      rows.push('👥 Adults - ' + (ad ? ad : '?') + (ch ? ' + ' + ch + (ch === 1 ? ' bachcha' : ' bachche') : ''));
      var bed = cf.beds[b.property_id + (b.unit ? '|' + b.unit : '')];
      rows.push('🛏️ Extra gadda - ' + (bed && ad && bed[0] != null ? Math.min(bed[1] == null ? 99 : bed[1], Math.max(0, ad - bed[0])) : '?'));
      var people = Math.max(1, ad + ch), nd = need(b);
      list.forEach(function (it) {
        if (it.rule === 'check') return;
        var n = Number(it.n) || 0, q = it.rule === 'guest' ? n * people : it.rule === 'room' ? n * Math.max(1, nd.room || 1) : it.rule === 'bathroom' ? n * Math.max(1, nd.bathroom || 1) : it.rule === 'fixed' ? n : 0;
        if (!q) return;
        rows.push(word(cf, it) + ' - ' + q);
      });
      return rows.join('\n');
    }
    var out = [];
    Object.keys(byProp).sort(function (a, b) { return pidRank(a) - pidRank(b); }).forEach(function (pid) {
      var list = byProp[pid], units = o.unitsOf(pid) || [];
      out.push(o.propName(pid) + ' ' + dayLabel(o.date));
      if (units.length) {
        units.forEach(function (u) {
          var inU = list.filter(function (b) { return b.unit === u[0]; }); if (!inU.length) return;
          out.push('', '*' + u[1] + ' unit -*', '');
          inU.forEach(function (b, i) { if (i && o.prep) out.push(''); out.push(guestLine(b)); });
        });
        var none = list.filter(function (b) { return !units.some(function (u) { return u[0] === b.unit; }); });
        if (none.length) { out.push('', '*Unit abhi tay nahi -*', ''); none.forEach(function (b, i) { if (i && o.prep) out.push(''); out.push(guestLine(b)); }); }
      } else {
        out.push('');
        list.forEach(function (b, i) { if (i && o.prep) out.push(''); out.push(guestLine(b)); });
      }
      out.push('');
    });
    if (!arr.length) out.push(dayLabel(o.date) + ' · aaj koi check-in nahi hai', '');
    if (arr.length && o.prep) {
      out.push('*Guest aane se pehle -*', '');
      String(cf.clean || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (x) { out.push(x); });
      list.filter(function (it) { return it.rule === 'check'; }).forEach(function (it) { out.push(word(cf, it)); });
      out.push('');
    }
    if (o.checkouts && dep.length) {
      out.push('*Aaj checkout -*', '');
      dep.sort(function (a, b) { return pidRank(a.property_id) - pidRank(b.property_id); }).forEach(function (b) {
        var u = (o.unitsOf(b.property_id) || []).filter(function (x) { return x[0] === b.unit; })[0], x = o.balanceOf(b);
        out.push((b.guest_name || 'Guest') + ' - ' + o.propName(b.property_id) + (u ? ' ' + u[1] : '') + (x && x.balance > 0.5 ? ' - pending - ' + amt(x.balance) + '/-' : ''));
      });
      out.push('');
    }
    var lines = String(o.lines != null ? o.lines : cf.lines || '').trim();
    if (lines) out.push(lines);
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function store(op, k, v) { try { if (op === 'get') return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } return null; }
  function counts(U, date) {
    var live = U.S.data.bookings.filter(function (b) { return b.status === 'confirmed' || b.status === 'tentative'; });
    return { arr: live.filter(function (b) { return b.checkin === date; }).length, dep: live.filter(function (b) { return b.checkout === date; }).length };
  }
  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallbackCopy(text); });
    return Promise.resolve(fallbackCopy(text));
  }
  function fallbackCopy(text) {
    var t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t);
    t.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) {} t.remove(); return ok;
  }
  function validGroup(v) { return /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{10,40}(\?.*)?$/.test(String(v || '').trim()); }

  /** The card on the front screen. */
  function card() {
    var U = window.FoUI; if (!U || !U.S.data || (U.S.user && U.S.user.role === 'viewer')) return '';
    var t = U.today(), c = counts(U, t);
    return '<div class="fo-card fo-wa" id="fo-wa-card"><div class="fo-wa__txt"><b>Morning update for the team</b><span class="fo-hint">Today: ' + c.arr + ' check-in' + (c.arr === 1 ? '' : 's') + ' · ' + c.dep + ' checkout' + (c.dep === 1 ? '' : 's') + '. Opens in WhatsApp for the AP villas management group.</span></div>' +
      '<button class="btn fo-wa__btn" type="button" data-wa-open>' + waIcon() + '<span>Send morning update</span></button></div>';
  }
  function wire(page) { var b = page && page.querySelector('[data-wa-open]'); if (b) b.onclick = function () { open(); }; }
  function waIcon() { return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2c0 1.3.9 2.5 1 2.7.1.2 1.8 2.8 4.4 3.9 1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z"/></svg>'; }

  /** Every place a booking can be in: each suite of a villa let as suites, else the villa. */
  function places(U) {
    var out = [];
    (U.S.data.properties || []).forEach(function (pr) {
      var us = U.unitsOf(pr.property_id) || [];
      if (us.length) us.forEach(function (u) { out.push([pr.property_id + '|' + u[0], U.propName(pr.property_id) + ' · ' + u[1]]); });
      else out.push([pr.property_id, U.propName(pr.property_id)]);
    });
    return out;
  }

  /** The sheet: pick any date, edit the message, then send. Setup at the bottom is saved in Founder OS. */
  function open(date) {
    var U = window.FoUI, esc = U.esc, $ = U.$, S = U.S, founder = S.user && S.user.role === 'founder';
    var st = { date: date || U.today(), checkouts: store('get', KEY_CO) !== 'off', prep: store('get', KEY_PREP) !== 'off', edited: false };
    var cf = config(S.data.settings);
    var list = parse(S.data.settings && S.data.settings.staff_checklist, null); if (!Array.isArray(list) || !list.length) list = CHECKLIST;
    var num = function (v) { return v == null ? '' : String(v); };
    var p = U.drawer('<div class="fo-drawer__head"><div><h2>Morning update</h2><p class="fo-hint">For the AP villas management group. Pick the date, check it, then send.</p></div><button class="fo-iconbtn" data-close aria-label="Close">✕</button></div>' +
      '<div class="fo-wa__sheet">' +
      '<div class="fo-wa__row"><div class="fo-wa__seg" role="group" aria-label="Day"><button type="button" data-day="0">Today</button><button type="button" data-day="1">Tomorrow</button></div>' +
      '<label class="fo-wa__date">Date <input type="date" id="wa-date" class="fo-input" value="' + esc(st.date) + '"></label></div>' +
      '<div class="fo-wa__chks"><label class="fo-wa__chk"><input type="checkbox" id="wa-prep"' + (st.prep ? ' checked' : '') + '> Adults, mattresses &amp; room prep</label><label class="fo-wa__chk"><input type="checkbox" id="wa-co"' + (st.checkouts ? ' checked' : '') + '> Checkouts</label></div>' +
      '<label class="fo-field"><span>Message <small class="fo-hint" id="wa-edited"></small></span><textarea id="wa-msg" rows="18" spellcheck="false"></textarea></label>' +
      '<div class="fo-wa__actions">' +
      '<a class="btn fo-wa__btn fo-wa__send" id="wa-send" href="#" target="_blank" rel="noopener">' + waIcon() + '<span>Send on WhatsApp</span></a>' +
      '<a class="btn" id="wa-group" href="#" target="_blank" rel="noopener">Copy &amp; open group</a>' +
      (navigator.share ? '<button class="btn" type="button" id="wa-share">Share…</button>' : '') +
      '<button class="btn" type="button" id="wa-copy">Copy text</button></div>' +
      '<p class="fo-hint" style="margin:6px 0 0"><b>Send on WhatsApp</b> opens WhatsApp with this message filled in: pick <i>AP villas management</i> and tap send. <b>Copy &amp; open group</b> copies it and opens the group; press and hold the message box, then Paste. Names starting with @ are not tagged until you pick them in WhatsApp.</p>' +
      '<details class="fo-wa__more"' + (cf.group ? '' : '') + '><summary>Message setup <small class="fo-hint" id="wa-where">' + (cf.saved ? '(saved in Founder OS, every device)' : '(not saved yet)') + '</small></summary>' +
      '<label class="fo-field"><span>Daily lines (added at the end every day)</span><textarea id="wa-lines" rows="4">' + esc(cf.lines) + '</textarea></label>' +
      '<label class="fo-field"><span>Cleaning lines (one per line, shown once under “Guest aane se pehle”)</span><textarea id="wa-clean" rows="4">' + esc(cf.clean) + '</textarea></label>' +
      '<div class="fo-field"><span>Supply words <small class="fo-hint">(how many of each comes from the room checklist: People &amp; HR → Staff app → Room checklist)</small></span><div class="fo-wa__grid">' +
      list.map(function (it) { return '<label><small>' + esc(it.en || it.id) + '</small><input class="fo-input" data-word="' + esc(it.id) + '" value="' + esc(word(cf, it)) + '" maxlength="80"></label>'; }).join('') + '</div></div>' +
      '<div class="fo-field"><span>Beds and extra mattresses <small class="fo-hint">(extra gadda = adults minus bed places, up to the most mattresses; leave blank to show “?”)</small></span><div class="fo-tablewrap"><table class="fo-table fo-wa__beds"><tr><th>Suite / villa</th><th>Bed places</th><th>Most mattresses</th></tr>' +
      places(U).map(function (pl) { var v = cf.beds[pl[0]] || []; return '<tr><td>' + esc(pl[1]) + '</td><td><input class="fo-input" type="number" min="0" max="99" inputmode="numeric" data-bed="' + esc(pl[0]) + '" data-i="0" value="' + esc(num(v[0])) + '"></td><td><input class="fo-input" type="number" min="0" max="99" inputmode="numeric" data-bed="' + esc(pl[0]) + '" data-i="1" value="' + esc(num(v[1])) + '"></td></tr>'; }).join('') + '</table></div></div>' +
      '<label class="fo-field"><span>Group invite link (for “Copy &amp; open group”)</span><input class="fo-input" id="wa-glink" type="url" inputmode="url" placeholder="https://chat.whatsapp.com/…" value="' + esc(cf.group || '') + '"></label>' +
      (founder ? '<button class="btn btn--sm btn--primary" type="button" id="wa-save">Save setup</button> ' : '<p class="fo-hint">Only the founder can change the setup.</p>') + '<span class="fo-hint" id="wa-saved"></span></details>' +
      '</div>');
    var msg = $('#wa-msg', p);
    function generate() {
      msg.value = build({ date: st.date, bookings: S.data.bookings, guests: S.data.guests, properties: S.data.properties, unitsOf: U.unitsOf, balanceOf: U.balanceOf, propName: U.propName, checkouts: st.checkouts, prep: st.prep, settings: S.data.settings, config: cf });
      st.edited = false; $('#wa-edited', p).textContent = '· from bookings for ' + U.dmy(st.date); links(); marks();
    }
    function marks() {
      var t = U.today(), tm = U.M.addDays(t, 1);
      p.querySelectorAll('[data-day]').forEach(function (x) { x.classList.toggle('is-on', (x.dataset.day === '1' ? tm : t) === st.date); });
      $('#wa-date', p).value = st.date;
    }
    function links() {
      $('#wa-send', p).href = 'https://wa.me/?text=' + encodeURIComponent(msg.value);
      $('#wa-group', p).href = validGroup(cf.group) ? String(cf.group).trim() : '#';
    }
    function setDate(d) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) return marks();
      var prev = st.date; st.date = d;
      if (st.edited && !confirm('Rebuild the message for ' + U.dmy(d) + '? Your edits to it will be replaced.')) { st.date = prev; return marks(); }
      generate();
    }
    function regen() {
      if (st.edited && !confirm('Rebuild the message from bookings? Your edits to it will be replaced.')) return false;
      generate(); return true;
    }
    p.querySelectorAll('[data-day]').forEach(function (b) { b.onclick = function () { setDate(b.dataset.day === '1' ? U.M.addDays(U.today(), 1) : U.today()); }; });
    $('#wa-date', p).onchange = function () { setDate(this.value); };
    $('#wa-prep', p).onchange = function () { var c = this; st.prep = c.checked; store('set', KEY_PREP, c.checked ? 'on' : 'off'); if (!regen()) { c.checked = !c.checked; st.prep = c.checked; } };
    $('#wa-co', p).onchange = function () { var c = this; st.checkouts = c.checked; store('set', KEY_CO, c.checked ? 'on' : 'off'); if (!regen()) { c.checked = !c.checked; st.checkouts = c.checked; } };
    msg.oninput = function () { st.edited = true; $('#wa-edited', p).textContent = '· edited'; links(); };
    $('#wa-send', p).onclick = function () { copy(msg.value); U.toast('Opening WhatsApp · pick AP villas management and tap send'); };
    $('#wa-group', p).onclick = function (e) {
      if (!validGroup(cf.group)) { e.preventDefault(); p.querySelector('.fo-wa__more').open = true; $('#wa-glink', p).focus(); return U.toast('Paste the group invite link once in Message setup and tap Save setup.', true); }
      copy(msg.value); U.toast('Message copied · in the group, press and hold the message box, then Paste');
    };
    var sh = $('#wa-share', p); if (sh) sh.onclick = function () { navigator.share({ text: msg.value }).catch(function () {}); };
    $('#wa-copy', p).onclick = function () { copy(msg.value).then(function (ok) { U.toast(ok === false ? 'Could not copy. Select the text and copy it.' : 'Message copied'); }); };
    var sv = $('#wa-save', p); if (sv) sv.onclick = function () {
      var g = $('#wa-glink', p).value.trim();
      if (g && !validGroup(g)) return U.toast('That does not look like a WhatsApp group link (https://chat.whatsapp.com/…).', true);
      var words = {}; p.querySelectorAll('[data-word]').forEach(function (x) { var it = list.filter(function (l) { return l.id === x.dataset.word; })[0] || {}; var v = x.value.trim(); if (v && v !== (sayOf(it.id) || '▪️ ' + (it.en || it.id))) words[x.dataset.word] = v; });
      var beds = {}; p.querySelectorAll('[data-bed]').forEach(function (x) { var k = x.dataset.bed, v = x.value.trim(); beds[k] = beds[k] || [null, null]; beds[k][Number(x.dataset.i)] = v === '' ? null : Math.max(0, Math.min(99, Math.round(Number(v)) || 0)); });
      var next = { lines: $('#wa-lines', p).value, clean: $('#wa-clean', p).value, group: g, beds: beds, words: words };
      sv.disabled = true;
      U.api('f.wa.save', { config: next }).then(function (j) {
        sv.disabled = false;
        if (j && j.ok && j.settings) { S.data.settings = j.settings; $('#wa-saved', p).textContent = 'Saved in Founder OS.'; $('#wa-where', p).textContent = '(saved in Founder OS, every device)'; }
        else if (j && j.error === 'Unknown action.') { store('set', KEY_GROUP, g); store('set', KEY_LINES, next.lines); $('#wa-saved', p).textContent = 'Saved on this device only (the Founder OS server update is not in yet).'; }
        else return U.toast((j && j.error) || 'Could not save.', true);
        cf = Object.assign({}, cf, next, { beds: Object.assign({}, cf.beds, beds) });
        Object.keys(beds).forEach(function (k) { if (beds[k][0] == null && beds[k][1] == null) delete cf.beds[k]; });
        if (!st.edited) generate(); else links();
      }).catch(function () { sv.disabled = false; U.toast('Could not save. Check the connection and try again.', true); });
    };
    generate();
  }

  var api = { build: build, card: card, wire: wire, open: open, DEFAULT_LINES: DEFAULT_LINES };
  if (typeof window !== 'undefined') window.FoWaBrief = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
