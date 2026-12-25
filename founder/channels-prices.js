/**
 * AP Villas Founder OS · Channel Manager price controls (part of channels.js; back end docs/founder-os/FoChannels.gs, maths founder/metrics.js).
 * MakeMyTrip rates: the extranet's per-adult screen (1 … base adults, extra adult, extra child) night by night, with what you keep in each cell.
 * Schedules: your own prices for chosen nights, days ahead (0 = tonight) and times of day; sent every 15 minutes, put back when they end.
 * Earnings & fees: what reaches you from a channel price (discounts, commission, GST on commission, TCS/TDS, room GST), calibrated from
 * a real payout; every channel price the system sets is worked out from these numbers.
 */
(function () {
  'use strict';
  var U = window.FoUI, S = U.S, M = U.M;
  var esc = U.esc, $ = U.$, $$ = U.$$, inr = U.inr, dm = U.dm, toast = U.toast, sel = U.sel, num = M.num;
  var CH = ['mmt', 'booking', 'airbnb'], NAMES = { mmt: 'MakeMyTrip / Goibibo', booking: 'Booking.com', airbnb: 'Airbnb' }, SHORT = { mmt: 'MMT', booking: 'Booking', airbnb: 'Airbnb' };
  NAMES.agoda = 'Agoda'; SHORT.agoda = 'Agoda';
  /** Agoda shows once it is switched on through the channel manager API (FoChannelApi.gs adds it to the server's channel list). */
  function syncCh(cm) { var s = (cm && cm.settings) || {}, i = CH.indexOf('agoda'); if (s.agoda && i < 0) CH.push('agoda'); else if (!s.agoda && i >= 0) CH.splice(i, 1); return cm; }
  var WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MODES = [['net', 'What I keep (₹, after every channel cut)'], ['channel', 'Price guests see on the channel (₹)'], ['pct', '% up or down (from the live prices or the recommended price)']];

  function D() { return S.data || {}; }
  function C() { return syncCh(D().channel_manager || {}); }
  function founder() { return S.user && S.user.role === 'founder'; }
  function today() { return U.today(); }
  function addDays(d, n) { return new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10); }
  function villas() { return (D().properties || []).map(function (p) { return [p.property_id, p.name]; }); }
  function vname(id) { return U.propName ? U.propName(id) : id; }
  function badge(t, cls) { return '<span class="fo-badge' + (cls ? ' ' + cls : '') + '">' + esc(t) + '</span>'; }
  function card(title, sub, body, tools) { return '<div class="fo-card"><h3>' + esc(title) + (sub ? ' <small>' + esc(sub) + '</small>' : '') + (tools ? '<span class="fo-card__tools">' + tools + '</span>' : '') + '</h3>' + body + '</div>'; }
  function head(title, sub) { return '<div class="fo-drawer__head"><div><h2 class="serif" style="font-size:24px">' + esc(title) + '</h2>' + (sub ? '<div class="fo-hint">' + sub + '</div>' : '') + '</div><button class="fo-iconbtn" data-close aria-label="Close">' + U.icon('x') + '</button></div>'; }
  function field(label, html, full) { return '<label class="fo-field' + (full ? ' full' : '') + '">' + esc(label) + html + '</label>'; }
  function input(id, v, type, extra) { return '<input id="' + id + '" type="' + (type || 'text') + '" value="' + esc(v == null ? '' : v) + '"' + (extra || '') + '>'; }
  function val(p, id) { var e = $('#' + id, p); return e ? (e.type === 'checkbox' ? e.checked : e.value) : ''; }
  function checks(attr, list, on) { return '<div class="fo-checks">' + list.map(function (x) { return '<label><input type="checkbox" ' + attr + '="' + esc(x[0]) + '"' + (on(x[0]) ? ' checked' : '') + '> ' + esc(x[1]) + '</label>'; }).join(' ') + '</div>'; }
  function picked(p, attr) { return $$('[' + attr + ']', p).filter(function (x) { return x.checked; }).map(function (x) { return x.getAttribute(attr); }); }
  function save(action, body, msg) { return U.api(action, body).then(function (j) { if (!j.ok) { toast(j.error, true); return j; } if (msg) toast(msg); return U.load(true).then(function () { return j; }); }); }
  function model(ch) { return (C().earn || {})[ch] || { commission_pct: ch === 'mmt' ? 18 : 15 }; }
  function adults(n) { return n + ' adult' + (n === 1 ? '' : 's'); }

  /** Step-by-step: guest price → what you keep. */
  function breakdown(e, ch) {
    var rows = [['Price on ' + (ch ? SHORT[ch] : 'the channel'), inr(e.price)]];
    if (e.discount) rows.push(['− Discounts you give (' + e.discount_pct + '%' + (e.promos.length ? ': ' + e.promos.join(', ') : '') + ')', '− ' + inr(e.discount)]);
    if (e.room_gst) rows.push(['− Room GST inside the price', '− ' + inr(e.room_gst)]);
    rows.push(['− Commission', '− ' + inr(e.commission)]);
    if (e.gst_on_commission) rows.push(['− GST on the commission', '− ' + inr(e.gst_on_commission)]);
    if (e.tcs || e.tds) rows.push(['− TCS / TDS (you can claim these back in your tax return)', '− ' + inr(e.tcs + e.tds)]);
    if (e.fixed_fee) rows.push(['− Fixed fee per booking', '− ' + inr(e.fixed_fee)]);
    rows.push(['<b>You keep</b>', '<b>' + inr(e.keep) + '</b> <small class="fo-hint">' + e.keep_pct + '%</small>']);
    return '<table class="fo-table cm-earn"><tbody>' + rows.map(function (r) { return '<tr><td>' + r[0] + '</td><td class="num">' + r[1] + '</td></tr>'; }).join('') + '</tbody></table>';
  }
  function keepOf(ch, price, date) { return M.otaEarn(model(ch), price, date || '').keep; }

  // ============================================================ MakeMyTrip rates (per adult) ============================================================
  var occ = { villa: null, start: null, rows: null, key: '', edits: {}, cleared: {}, msg: '' };
  function occProfile(v) { return (C().occ_profiles || {})[v] || {}; }
  function occView(body) {
    if (!occ.villa) { var own = (C().listings || []).filter(function (l) { return l.role === 'own' && (l.platform === 'mmt' || l.platform === 'goibibo'); })[0]; occ.villa = own ? own.villa : (villas()[0] || [])[0]; }
    if (!occ.start || occ.start < today()) occ.start = today();
    var P = occProfile(occ.villa), days = Math.min(90, Math.round((Date.parse(occ.start) - Date.parse(today())) / 864e5) + 14), key = occ.villa + '|' + days;
    if (!P.base_adults) return occRender(body, P, null);
    if (occ.rows && occ.key === key) return occRender(body, P, occ.rows);
    body.innerHTML = '<div class="fo-empty">Loading MakeMyTrip prices…</div>';
    U.api('f.cm.ratedesk', { villa: occ.villa, days: days }).then(function (j) {
      if (!j.ok) { body.innerHTML = '<div class="fo-empty">' + esc(j.error || 'Could not load.') + '</div>'; return; }
      occ.rows = j.desk || []; occ.key = key; occRender(body, P, occ.rows);
    });
  }
  function profileCard(P) {
    var on = !!P.base_adults;
    return '<details class="fo-card"' + (on ? '' : ' open') + '><summary><b>MakeMyTrip occupancy set-up · ' + esc(vname(occ.villa)) + '</b> <small class="fo-hint">' + (on ? 'base ' + adults(P.base_adults) + (P.step ? ' · ' + (P.step_mode === 'pct' ? P.step + '%' : inr(P.step)) + ' less per adult fewer' : '') + ' · extra adult ' + inr(P.extra_adult) + ' · extra child ' + inr(P.extra_child) : 'not set yet') + '</small></summary>' +
      '<p class="fo-hint">As on MakeMyTrip: the <b>base occupancy</b> is how many adults the main price covers; parties up to that size pay the per-adult price below it, more guests pay the extra charges. The step fills smaller parties automatically on nights you do not set by hand.</p>' +
      '<div class="fo-form">' + field('Base occupancy (adults)', input('op-b', P.base_adults || '', 'number', ' min="1" max="20"')) + field('Maximum adults', input('op-m', P.max_adults || '', 'number', ' min="1" max="30"')) +
      field('Maximum children', input('op-c', P.max_children || 0, 'number', ' min="0" max="20"')) + field('Smaller parties pay', sel('op-sm', [['amt', '₹ less per adult fewer'], ['pct', '% less per adult fewer']], P.step_mode || 'amt')) +
      field('Step', input('op-s', P.step || 0, 'number', ' min="0" step="50"')) + field('Extra adult (each, per night ₹)', input('op-xa', P.extra_adult || 0, 'number', ' min="0" step="50"')) +
      field('Extra child (each, per night ₹)', input('op-xc', P.extra_child || 0, 'number', ' min="0" step="50"')) + '</div>' +
      (founder() ? '<div class="fo-toolbar"><button class="btn btn--primary" id="op-save">Save set-up</button></div>' : '') + '</details>';
  }
  function occRender(body, P, rows) {
    var tb = '<div class="fo-toolbar">' + sel('oc-v', villas(), occ.villa) + (P.base_adults ? '<button class="btn" id="oc-prev"' + (occ.start <= today() ? ' disabled' : '') + '>← 14 nights</button>' + input('oc-start', occ.start, 'date', ' min="' + today() + '" max="' + addDays(today(), 76) + '"') + '<button class="btn" id="oc-next">14 nights →</button>' : '') + '</div>';
    if (!P.base_adults) { body.innerHTML = tb + '<div class="fo-alert">MakeMyTrip asks a separate price for each number of adults. Set this villa\'s base occupancy first; then this screen shows the same grid as the extranet, night by night.</div>' + profileCard(P); return wire(body, P); }
    var nights = rows.filter(function (n) { return n.date >= occ.start; }).slice(0, 14), base = P.base_adults, keys = [];
    for (var i = 1; i <= base; i++) keys.push(String(i)); keys.push('xa', 'xc');
    var cur = function (n, kk) { var e = occ.edits[n.date]; if (occ.cleared[n.date]) return ''; if (e && e[kk] !== undefined) return e[kk]; var o = (n.channels.mmt || {}).occ || {}; return o[kk] != null ? o[kk] : ''; };
    var label = function (kk) { return kk === 'xa' ? 'Extra adult (each)' : kk === 'xc' ? 'Extra child (each)' : adults(Number(kk)) + (Number(kk) === base ? ' · base' : ''); };
    var html = '<div class="cm-grid cm-occ"><table><thead><tr><th class="cm-grid__lab">₹ per night</th>' + nights.map(function (n) {
      var src = (n.channels.mmt || {}).from, tag = n.booked ? 'booked' : n.blocked ? 'blocked' : src === 'schedule' ? 'schedule' : n.occ_manual || src === 'manual' ? 'yours' : '';
      return '<th><b>' + WD[new Date(n.date + 'T00:00:00Z').getUTCDay()].slice(0, 2) + ' ' + Number(n.date.slice(8)) + '</b> <small>' + MON[Number(n.date.slice(5, 7)) - 1] + '</small>' + (tag ? '<br><small class="fo-hint">' + tag + '</small>' : '') +
        (n.occ_manual && founder() ? ' <button class="cm-occ__reset" data-reset="' + n.date + '" title="Back to the set-up ladder">↺</button>' : '') + '</th>';
    }).join('') + '</tr></thead><tbody>' +
      keys.map(function (kk) {
        return '<tr' + (kk === String(base) ? ' class="cm-grid__strong"' : '') + '><th class="cm-grid__lab">' + esc(label(kk)) + '</th>' + nights.map(function (n) {
          var v = cur(n, kk), live = ((n.channels.mmt || {}).live_occ || {})[kk], ch = occ.edits[n.date] && occ.edits[n.date][kk] !== undefined;
          var keep = /^\d+$/.test(kk) && num(v) ? keepOf('mmt', num(v), n.date) : null;
          return '<td><input inputmode="numeric" data-d="' + n.date + '" data-k="' + kk + '" value="' + esc(v) + '"' + (ch ? ' class="is-changed"' : '') + (founder() && !n.booked ? '' : ' disabled') + ' aria-label="' + esc(label(kk) + ' ' + n.date) + '">' +
            '<small>' + (keep != null ? 'keep ' + inr(keep) : '&nbsp;') + '</small>' + (live != null && Number(live) !== num(v) ? '<small>MMT now ' + inr(live) + '</small>' : '') + '</td>';
        }).join('') + '</tr>';
      }).join('') +
      '<tr class="cm-grid__sub"><th class="cm-grid__lab">MMT\'s own net (read)</th>' + nights.map(function (n) { var o = (n.channels.mmt || {}).live_occ || {}, b = o[base]; return '<td>' + (o.nb ? inr(o.nb) + (b ? '<br><small>' + Math.round((1 - o.nb / b) * 100) + '% to MMT</small>' : '') : '·') + '</td>'; }).join('') + '</tr>' +
      '<tr class="cm-grid__sub"><th class="cm-grid__lab">Recommended (base)</th>' + nights.map(function (n) { var x = n.channels.mmt || {}; return '<td>' + (x.list ? inr(x.list) : '') + (x.outside ? '<br><small class="fo-warn">outside band</small>' : '') + '</td>'; }).join('') + '</tr>' +
      '</tbody></table></div>';
    var changed = Object.keys(occ.edits).length + Object.keys(occ.cleared).length;
    body.innerHTML = tb + profileCard(P) +
      '<p class="fo-hint">The same grid as Goibibo extranet → Inventory → Bulk update → Rates. Type over any price; "keep" under each cell is what reaches you after the discounts, commission, GST and TCS/TDS set in Earnings &amp; fees. A party of fewer adults can never pay more than a bigger one.</p>' + html +
      (founder() ? '<div class="fo-toolbar"><button class="btn" id="oc-copy">Copy the first night to all 14</button><button class="btn" id="oc-undo"' + (changed ? '' : ' disabled') + '>Undo my edits</button></div>' +
        '<label class="cm-approve"><input type="checkbox" id="oc-ok" checked> Send to MakeMyTrip straight away (unticked: waits in Jobs for approval)</label>' +
        '<label class="cm-approve" id="oc-force-l" hidden><input type="checkbox" id="oc-force"> Send anyway: some base prices are outside my floor/ceiling</label>' +
        '<div class="fo-toolbar"><button class="btn" id="oc-pv"' + (changed ? '' : ' disabled') + '>Preview</button><button class="btn btn--primary" id="oc-go"' + (changed ? '' : ' disabled') + '>Save ' + changed + ' night' + (changed === 1 ? '' : 's') + '</button></div><div id="oc-out">' + occ.msg + '</div>' : '') +
      '<p class="fo-hint">Until the bot\'s MakeMyTrip occupancy screen is calibrated, it sets the base price and you get a task with the other prices to type (also in Phone assist). The read-only lock still holds every change until you lift it.</p>';
    occ.msg = '';
    wire(body, P, nights, keys, base);
  }
  function occPayload() {
    var g = {}; Object.keys(occ.cleared).forEach(function (d) { g[d] = null; });
    Object.keys(occ.edits).forEach(function (d) {
      var n = (occ.rows || []).filter(function (x) { return x.date === d; })[0]; if (!n) return;
      var o = Object.assign({}, (n.channels.mmt || {}).occ || {}, occ.edits[d]); delete o.nb; g[d] = {}; Object.keys(o).forEach(function (k) { if (String(o[k]) !== '') g[d][k] = num(o[k]); });
    });
    return g;
  }
  function occCheck(g, base) {
    var bad = []; Object.keys(g).forEach(function (d) { var o = g[d]; if (!o) return; if (!num(o[base])) bad.push(dm(d) + ': base price missing'); for (var i = 2; i <= base; i++) if (num(o[i]) && num(o[i - 1]) && num(o[i]) < num(o[i - 1])) bad.push(dm(d) + ': ' + adults(i) + ' cheaper than ' + adults(i - 1)); });
    return bad;
  }
  function wire(body, P, nights, keys, base) {
    $('#oc-v', body).onchange = function () { occ.villa = this.value; occ.rows = null; occ.edits = {}; occ.cleared = {}; occView(body); };
    var s = $('#oc-start', body); if (s) s.onchange = function () { if (this.value) { occ.start = this.value; occView(body); } };
    var pv = $('#oc-prev', body); if (pv) pv.onclick = function () { occ.start = addDays(occ.start, -14); if (occ.start < today()) occ.start = today(); occView(body); };
    var nx = $('#oc-next', body); if (nx) nx.onclick = function () { occ.start = addDays(occ.start, 14); occView(body); };
    var ps = $('#op-save', body); if (ps) ps.onclick = function () {
      occ.rows = null; save('f.cm.occ.profile', { villa: occ.villa, profile: { base_adults: val(body, 'op-b'), max_adults: val(body, 'op-m'), max_children: val(body, 'op-c'), step_mode: val(body, 'op-sm'), step: val(body, 'op-s'), extra_adult: val(body, 'op-xa'), extra_child: val(body, 'op-xc') } }, 'Set-up saved')
        ;
    };
    if (!nights) return;
    $$('[data-k]', body).forEach(function (inp) {
      inp.oninput = function () {
        var d = inp.dataset.d, kk = inp.dataset.k; (occ.edits[d] = occ.edits[d] || {})[kk] = inp.value.replace(/[^\d]/g, ''); delete occ.cleared[d]; inp.classList.add('is-changed');
        var sm = inp.nextElementSibling; if (sm && /^\d+$/.test(kk)) sm.textContent = num(inp.value) ? 'keep ' + inr(keepOf('mmt', num(inp.value), d)) : '';
        ['#oc-pv', '#oc-go', '#oc-undo'].forEach(function (id) { var b = $(id, body); if (b) b.disabled = false; });
        var go = $('#oc-go', body); if (go) { var c = Object.keys(occ.edits).length + Object.keys(occ.cleared).length; go.textContent = 'Save ' + c + ' night' + (c === 1 ? '' : 's'); }
      };
    });
    $$('[data-reset]', body).forEach(function (b) { b.onclick = function () { occ.cleared[b.dataset.reset] = true; delete occ.edits[b.dataset.reset]; occRender(body, P, occ.rows); }; });
    var cp = $('#oc-copy', body); if (cp) cp.onclick = function () {
      var first = nights.filter(function (n) { return !n.booked; })[0]; if (!first) return;
      var src = {}; keys.forEach(function (kk) { var e = occ.edits[first.date], o = (first.channels.mmt || {}).occ || {}; src[kk] = e && e[kk] !== undefined ? e[kk] : o[kk]; });
      nights.forEach(function (n) { if (!n.booked && n.date !== first.date) { occ.edits[n.date] = Object.assign({}, src); delete occ.cleared[n.date]; } });
      occRender(body, P, occ.rows);
    };
    var un = $('#oc-undo', body); if (un) un.onclick = function () { occ.edits = {}; occ.cleared = {}; occRender(body, P, occ.rows); };
    function send(preview) {
      var g = occPayload(), bad = occCheck(g, base); if (bad.length) { $('#oc-out', body).innerHTML = '<div class="fo-alert fo-alert--bad">' + bad.slice(0, 6).map(esc).join('<br>') + '</div>'; return; }
      var b = { villa: occ.villa, grids: g, approve: val(body, 'oc-ok'), force: val(body, 'oc-force'), preview: preview };
      U.api('f.cm.occ.save', b).then(function (j) {
        if (!j.ok) return toast(j.error, true);
        var r = j.result; if (r.outside.length) $('#oc-force-l', body).hidden = false;
        var html = '<div class="fo-alert' + (r.errors.length ? ' fo-alert--bad' : '') + '"><b>' + (preview ? 'Preview: ' : 'Saved: ') + r.nights + ' night' + (r.nights === 1 ? '' : 's') + '</b>' + (preview ? '' : ' · ' + r.created.length + ' MakeMyTrip change' + (r.created.length === 1 ? '' : 's') + ' ' + (b.approve ? 'sent to the agent' : 'waiting in Jobs')) +
          (r.outside.length ? '<br>Outside your floor/ceiling: ' + esc(r.outside.slice(0, 4).join(', ')) + (b.force ? ' (sent as you asked)' : ' (tick "Send anyway" to use your price)') : '') +
          (r.errors.length ? '<ul>' + r.errors.slice(0, 6).map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul>' : '') + '</div>';
        if (preview) { $('#oc-out', body).innerHTML = html; return; }
        occ.edits = {}; occ.cleared = {};   // the nights are saved even when a channel job is refused; the message says which
        occ.rows = null; occ.msg = html; toast('MakeMyTrip prices saved'); U.load(true);
      });
    }
    var p1 = $('#oc-pv', body); if (p1) p1.onclick = function () { send(true); };
    var g1 = $('#oc-go', body); if (g1) g1.onclick = function () { send(false); };
  }

  // ============================================================ Schedules ============================================================
  function schedNights(x) {
    var a = [];
    if (x.date_from || x.date_to) a.push((x.date_from ? dm(x.date_from) : 'now') + ' → ' + (x.date_to ? dm(x.date_to) : 'on'));
    if (x.lead_from !== '' && x.lead_from != null || x.lead_to !== '' && x.lead_to != null) {
      var f = num(x.lead_from), t = x.lead_to === '' || x.lead_to == null ? null : num(x.lead_to);
      a.push(f === 0 && t === 0 ? 'tonight' : f === 1 && t === 1 ? 'tomorrow night' : (f === 0 ? 'tonight' : f + ' days ahead') + ' → ' + (t == null ? 'on' : t + ' days ahead'));
    }
    if (x.weekdays) a.push(String(x.weekdays).split(',').map(function (d) { return WD[Number(d)]; }).join(' '));
    return a.join(' · ');
  }
  function schedPrice(x) {
    var og = x.occ ? (typeof x.occ === 'string' ? JSON.parse(x.occ || '{}') : x.occ) : {}, nv = Object.keys(og).some(function (k2) { return /^\d+$/.test(k2); }) ? 1 : Object.keys(og).length;
    var occTxt = nv ? ' + exact MMT entries' + (nv > 1 ? ' (' + nv + ' villas)' : '') : '';
    if (x.value === '' || x.value == null) return 'Exact MMT entries' + (nv > 1 ? ' (' + nv + ' villas)' : '');
    return (x.price_mode === 'pct' ? (num(x.value) > 0 ? '+' : '') + num(x.value) + '% ' + (x.pct_base === 'live' ? 'from live prices' : 'from recommended') : x.price_mode === 'channel' ? inr(num(x.value)) + ' guest price' : 'keep ' + inr(num(x.value))) + occTxt;
  }
  function schedules(body) {
    var list = (C().schedules || []).slice().sort(function (a, b) { return String(b.updated_at || b.created_at) < String(a.updated_at || a.created_at) ? -1 : 1; });
    body.innerHTML = '<p class="fo-hint">Your own prices, on autopilot: choose the nights (dates, or days ahead where 0 = tonight), optional weekdays and a time of day (India time, may cross midnight). While a schedule covers a night its price wins over your own night price and the recommendation; the newest schedule wins when two overlap. Every 15 minutes the system sends what changed and puts the regular price back when a schedule ends. Observe-mode, paused and switched-off channels are left alone.</p>' +
      (founder() ? '<div class="fo-toolbar"><button class="btn btn--primary" id="sc-new">New schedule</button><button class="btn" data-tpl="live10">−10% on live prices</button><button class="btn" data-tpl="tonight">Tonight after 8 pm</button><button class="btn" data-tpl="weekend">Weekend nights</button><button class="btn" data-tpl="early">30+ days ahead</button></div>' : '') +
      card('Schedules', list.length + '', list.length ? '<div class="fo-tablewrap"><table class="fo-table"><thead><tr><th>Name</th><th>Villas</th><th>Channels</th><th>Nights</th><th>Time (IST)</th><th>Price</th><th>Status</th><th></th></tr></thead><tbody>' + list.map(function (x) {
        return '<tr><td><b>' + esc(x.name) + '</b></td><td>' + esc(x.villas === 'all' ? 'All villas' : String(x.villas).split(',').map(vname).join(', ')) + '</td><td>' + esc(x.channels ? String(x.channels).split(',').map(function (c) { return SHORT[c]; }).join(', ') : 'All') + '</td>' +
          '<td>' + esc(schedNights(x)) + '</td><td>' + esc(x.time_from || x.time_to ? (x.time_from || '00:00') + '–' + (x.time_to || '24:00') : 'all day') + '</td><td>' + esc(schedPrice(x)) + '</td>' +
          '<td>' + badge(x.status === 'active' ? 'Active' : 'Paused', x.status === 'active' ? 'fo-badge--ok' : '') + '</td>' +
          '<td>' + (founder() ? '<button class="btn btn--sm" data-edit="' + esc(x.schedule_id) + '">Edit</button> <button class="btn btn--sm" data-st="' + esc(x.schedule_id) + '" data-to="' + (x.status === 'active' ? 'paused' : 'active') + '">' + (x.status === 'active' ? 'Pause' : 'Resume') + '</button> <button class="btn btn--sm" data-st="' + esc(x.schedule_id) + '" data-to="deleted">Delete</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="fo-empty">No schedules yet. Start with a template above.</div>');
    var nw = $('#sc-new', body); if (nw) nw.onclick = function () { schedDrawer({}, body); };
    $$('[data-tpl]', body).forEach(function (b) { b.onclick = function () {
      var t = { tonight: { name: 'Tonight after 8 pm', lead_from: 0, lead_to: 0, time_from: '20:00', time_to: '', price_mode: 'pct', value: -15, pct_base: 'live' }, live10: { name: '−10% on live prices, next 3 nights', lead_from: 0, lead_to: 2, price_mode: 'pct', value: -10, pct_base: 'live' }, weekend: { name: 'Weekend nights', lead_from: 0, lead_to: 60, weekdays: '5,6', price_mode: 'pct', value: 10 }, early: { name: '30+ days ahead', lead_from: 30, lead_to: 90, price_mode: 'pct', value: 5 } }[b.dataset.tpl];
      schedDrawer(Object.assign({ villas: 'all' }, t), body);
    }; });
    $$('[data-edit]', body).forEach(function (b) { b.onclick = function () { schedDrawer(list.filter(function (x) { return x.schedule_id === b.dataset.edit; })[0] || {}, body); }; });
    $$('[data-st]', body).forEach(function (b) { b.onclick = function () {
      if (b.dataset.to === 'deleted' && !confirm('Delete this schedule? Its prices go back to the regular price on the channels.')) return;
      save('f.cm.sched.set', { schedule_id: b.dataset.st, status: b.dataset.to }).then(function (j) { if (j.ok) toast(tickText(j.result.tick, b.dataset.to === 'active' ? 'Resumed' : b.dataset.to === 'paused' ? 'Paused' : 'Deleted')); });
    }; });
  }
  function tickText(t, first) { t = t || {}; return first + (t.created || t.reverted ? ' · ' + (t.created ? t.created + ' price change' + (t.created === 1 ? '' : 's') + ' sent now' : '') + (t.created && t.reverted ? ', ' : '') + (t.reverted ? t.reverted + ' put back' : '') : ' · nothing to send right now'); }
  function schedDrawer(x, body) {
    var vs = x.villas === 'all' || !x.villas ? ['all'] : String(x.villas).split(','), cs = x.channels ? String(x.channels).split(',') : CH.slice(), wds = x.weekdays !== undefined && x.weekdays !== '' ? String(x.weekdays).split(',') : [];
    var byLead = x.lead_from !== undefined && x.lead_from !== '' || x.lead_to !== undefined && x.lead_to !== '';
    var o0 = x.occ ? (typeof x.occ === 'string' ? JSON.parse(x.occ || '{}') : x.occ) : {}, o = {}, dirty = {};
    if (Object.keys(o0).some(function (k2) { return /^\d+$/.test(k2); })) { if (vs.length === 1 && vs[0] !== 'all') o[vs[0]] = o0; } else o = o0;   // older schedules: one grid
    Object.keys(o).forEach(function (v) { dirty[v] = true; });
    var p = U.drawer(head(x.schedule_id ? 'Edit schedule' : 'New schedule', 'Times are India time. A window like 22:00 → 06:00 crosses midnight. Leave the times empty for all day.') +
      '<div class="fo-form">' + field('Name', input('sd-n', x.name || '', 'text', ' maxlength="60" placeholder="e.g. Tonight after 8 pm"'), true) +
      field('Villas', checks('data-sv', [['all', 'All villas']].concat(villas()), function (v) { return vs.indexOf(v) >= 0; }), true) +
      field('Channels', checks('data-sc', CH.map(function (c) { return [c, NAMES[c]]; }), function (c) { return cs.indexOf(c) >= 0; }), true) +
      field('Choose nights by', sel('sd-by', [['lead', 'Days ahead (0 = tonight, 1 = tomorrow)'], ['dates', 'Dates']], byLead || !x.date_from ? 'lead' : 'dates'), true) +
      '<div class="fo-field full" data-by="lead"><div class="fo-form">' + field('From (days ahead)', input('sd-lf', x.lead_from !== undefined ? x.lead_from : 0, 'number', ' min="0" max="365"')) + field('To (days ahead)', input('sd-lt', x.lead_to !== undefined ? x.lead_to : 0, 'number', ' min="0" max="365"')) + '</div></div>' +
      '<div class="fo-field full" data-by="dates"><div class="fo-form">' + field('From', input('sd-df', x.date_from || today(), 'date', ' min="' + today() + '"')) + field('To', input('sd-dt', x.date_to || addDays(today(), 6), 'date', ' min="' + today() + '"')) + '</div></div>' +
      field('Weekdays (none ticked = every day)', checks('data-sw', WD.map(function (w, i) { return [String(i), w]; }), function (i) { return wds.indexOf(i) >= 0; }), true) +
      field('From time', input('sd-tf', x.time_from || '', 'time')) + field('To time', input('sd-tt', x.time_to || '', 'time')) +
      field('Price', sel('sd-pm', MODES, x.price_mode || 'net')) + field('Value', input('sd-v', x.value != null ? x.value : '', 'number', ' step="50" inputmode="numeric"')) +
      '<label class="fo-field full" id="sd-pb-f">Change from' + sel('sd-pb', [['live', 'The live prices on each channel now (fastest: every MakeMyTrip box moves by the same %)'], ['recommended', 'The recommended price']], x.pct_base || (x.schedule_id ? 'recommended' : 'live')) +
      '<small class="fo-hint">Live: the system remembers each night\'s price from before the change, so every 15-minute update works from that same price (never −10% of −10%), and puts it back when the schedule ends.</small></label></div>' +
      '<div id="sd-earn"></div><div id="sd-pv"></div>' +
      '<div class="fo-card cm-bsec" id="sd-occ-box"><h3>MakeMyTrip entries</h3><p class="fo-hint">The exact boxes on the MakeMyTrip extranet: one price per number of adults, extra adult, extra child.</p><div id="sd-occ"></div></div>' +
      '<label class="cm-approve"><input type="checkbox" id="sd-active"' + (x.status === 'paused' ? '' : ' checked') + '> Active (sends prices while it covers a night)</label>' +
      '<div class="fo-toolbar"><button class="btn btn--primary" id="sd-go">Save schedule</button></div>');
    function by() { $$('[data-by]', p).forEach(function (e) { e.hidden = e.dataset.by !== val(p, 'sd-by'); }); }
    function vlist() { var vv = picked(p, 'data-sv'); return vv.indexOf('all') >= 0 || !vv.length ? villas().map(function (x2) { return x2[0]; }) : vv; }
    function mmtBase() {   // MakeMyTrip base-occupancy price that follows from the schedule's price (null for %: that follows each night's recommendation)
      var m = val(p, 'sd-pm'), v = num(val(p, 'sd-v')); if (!v || m === 'pct') return null;
      return m === 'channel' ? v : Math.round(M.priceForKeep(model('mmt'), v, '') / 50) * 50;
    }
    function ladder(P, b) {
      var out = {}, n; for (n = 1; n <= P.base_adults; n++) { var less = P.base_adults - n, v2 = P.step_mode === 'pct' ? b * (1 - P.step / 100 * less) : b - P.step * less; out[n] = n === P.base_adults ? b : Math.max(500, Math.round(v2 / 50) * 50); }
      for (n = P.base_adults - 1; n >= 1; n--) if (out[n] > out[n + 1]) out[n] = out[n + 1];
      out.xa = P.extra_adult; out.xc = P.extra_child; return out;
    }
    function occBox() {
      var box = $('#sd-occ', p), wrap = $('#sd-occ-box', p), on = picked(p, 'data-sc').indexOf('mmt') >= 0; wrap.hidden = !on; if (!on) return;
      var b = mmtBase(), only = picked(p, 'data-sc').length === 1;
      box.innerHTML = '<p class="fo-hint">' + (b ? 'Filled from your price (' + inr(b) + ' for the base party) with each villa\'s set-up. Type over any box to send exactly that; edited villas show in gold.' : val(p, 'sd-pm') === 'pct' ? 'With a % change every MakeMyTrip box (each number of adults, extra adult, extra child) moves by the same %, from the ' + (val(p, 'sd-pb') === 'live' ? 'live prices' : 'recommended price') + '. Or type exact boxes for a villa.' : 'Type the price above, or fill these boxes' + (only ? ' (with MakeMyTrip alone the boxes are enough)' : '') + '.') + '</p>' +
        vlist().map(function (v) {
          var P = occProfile(v);
          if (!P.base_adults) return '<div class="fo-alert">' + esc(vname(v)) + ': MakeMyTrip set-up missing (how many adults the base price covers). <button class="btn btn--sm" data-occsetup="' + esc(v) + '">Set it up</button> Until then this villa gets ' + (b ? 'the price above' : 'no MakeMyTrip change') + '.</div>';
          if (!dirty[v] && val(p, 'sd-pm') === 'pct') return '<div class="fo-toolbar"><span><b>' + esc(vname(v)) + '</b>: the % moves every box (see "What goes out" above).</span> <button class="btn btn--sm" data-occexact="' + esc(v) + '">Type exact boxes instead</button></div>';
          var g = dirty[v] ? o[v] || {} : (b ? ladder(P, b) : {}), ks = [], i;
          for (i = 1; i <= P.base_adults; i++) ks.push(String(i)); ks.push('xa', 'xc');
          return '<div class="cm-occ cm-grid"><table><thead><tr><th class="cm-grid__lab">' + esc(vname(v)) + (dirty[v] ? ' <button class="cm-occ__reset" data-occreset="' + esc(v) + '" title="Back to the price above">↺</button>' : '') + '</th>' + ks.map(function (kk) { return '<th>' + (kk === 'xa' ? 'Extra adult' : kk === 'xc' ? 'Extra child' : adults(Number(kk)) + (Number(kk) === P.base_adults ? ' · base' : '')) + '</th>'; }).join('') + '</tr></thead><tbody><tr><th class="cm-grid__lab">₹ per night</th>' +
            ks.map(function (kk) { var vv2 = g[kk] != null ? g[kk] : ''; return '<td><input inputmode="numeric" data-sov="' + esc(v) + '" data-sok="' + kk + '" value="' + esc(vv2) + '"' + (dirty[v] ? ' class="is-changed"' : '') + '><small>' + (/^\d+$/.test(kk) && num(vv2) ? 'keep ' + inr(keepOf('mmt', num(vv2))) : '&nbsp;') + '</small></td>'; }).join('') + '</tr></tbody></table></div>';
        }).join('');
      $$('[data-sov]', box).forEach(function (e) { e.oninput = function () {
        var v = e.dataset.sov; if (!dirty[v]) { o[v] = {}; $$('[data-sov="' + v + '"]', box).forEach(function (e2) { if (e2.value !== '') o[v][e2.dataset.sok] = num(e2.value); }); dirty[v] = true; $$('[data-sov="' + v + '"]', box).forEach(function (e2) { e2.classList.add('is-changed'); }); }
        if (e.value === '') o[v][e.dataset.sok] = undefined; else o[v][e.dataset.sok] = num(e.value);
        var sm = e.nextElementSibling; if (/^\d+$/.test(e.dataset.sok)) sm.textContent = num(e.value) ? 'keep ' + inr(keepOf('mmt', num(e.value))) : '';
      }; });
      $$('[data-occexact]', box).forEach(function (bt) { bt.onclick = function () {
        var v = bt.dataset.occexact, blk = (pvData || []).filter(function (z) { return z.villa === v; })[0], n0 = blk && blk.nights[0], g0 = n0 && n0.channels.mmt && n0.channels.mmt.occ;
        dirty[v] = true; o[v] = g0 ? Object.assign({}, g0) : {}; occBox();
      }; });
      $$('[data-occreset]', box).forEach(function (bt) { bt.onclick = function () { dirty[bt.dataset.occreset] = false; o[bt.dataset.occreset] = null; occBox(); }; });
      $$('[data-occsetup]', box).forEach(function (bt) { bt.onclick = function () { occ.villa = bt.dataset.occsetup; occ.rows = null; var x3 = p.closest('.fo-drawer'); var cl = x3 && x3.querySelector('[data-close]'); if (cl) cl.click(); location.hash = '#channels/occ'; }; });
    }
    function earn() {
      var m = val(p, 'sd-pm'), v = num(val(p, 'sd-v')), chans = picked(p, 'data-sc'), box = $('#sd-earn', p);
      $('#sd-pb-f', p).hidden = m !== 'pct';
      if (!v || m === 'pct') { box.innerHTML = ''; return; }
      box.innerHTML = '<table class="fo-table"><thead><tr><th>Channel</th><th class="num">Guest price</th><th class="num">You keep</th></tr></thead><tbody>' + chans.map(function (c) {
        var price = m === 'channel' ? v : Math.round(M.priceForKeep(model(c), v, '') / 50) * 50, e = M.otaEarn(model(c), price, '');
        return '<tr><td>' + esc(NAMES[c]) + '</td><td class="num">' + inr(price) + '</td><td class="num"><b>' + inr(e.keep) + '</b> <small class="fo-hint">' + e.keep_pct + '%</small></td></tr>';
      }).join('') + '</tbody></table><p class="fo-hint">Before dated promotions; the exact figure per night shows in the Rate desk.</p>';
    }
    var pvData = null, pvT = null;
    function grids() {
      var g = {}, vl = vlist();
      Object.keys(dirty).forEach(function (v) { if (!dirty[v] || vl.indexOf(v) < 0 || !o[v]) return; var q = {}; Object.keys(o[v]).forEach(function (k3) { if (o[v][k3] != null) q[k3] = o[v][k3]; }); if (Object.keys(q).length) g[v] = q; });   // only villas whose boxes you typed; the rest follow the price
      return g;
    }
    function sched() {
      var lead = val(p, 'sd-by') === 'lead', g = grids();
      return { schedule_id: x.schedule_id, name: val(p, 'sd-n'), villas: picked(p, 'data-sv'), channels: picked(p, 'data-sc'), weekdays: picked(p, 'data-sw').map(Number),
        lead_from: lead ? val(p, 'sd-lf') : '', lead_to: lead ? val(p, 'sd-lt') : '', date_from: lead ? '' : val(p, 'sd-df'), date_to: lead ? '' : val(p, 'sd-dt'),
        time_from: val(p, 'sd-tf'), time_to: val(p, 'sd-tt'), price_mode: val(p, 'sd-pm'), value: val(p, 'sd-v'), pct_base: val(p, 'sd-pb'),
        occ: picked(p, 'data-sc').indexOf('mmt') >= 0 && Object.keys(g).length ? g : null, status: val(p, 'sd-active') ? 'active' : 'paused' };
    }
    function boxes(o2, P) { var ks = [], i; for (i = 1; i <= P.base_adults; i++) ks.push(String(i)); ks.push('xa', 'xc'); return ks.map(function (kk) { return '<td>' + (o2 && o2[kk] != null ? inr(o2[kk]) : '·') + '</td>'; }).join(''); }
    function preview() {
      clearTimeout(pvT); var box = $('#sd-pv', p);
      pvT = setTimeout(function () {
        if (!picked(p, 'data-sc').length || (!val(p, 'sd-v') && !Object.keys(grids()).length)) { box.innerHTML = ''; return; }
        U.api('f.cm.sched.preview', { schedule: sched() }).then(function (j) {
          if (!j.ok) { box.innerHTML = '<p class="fo-hint">' + esc(j.error) + '</p>'; return; }
          pvData = j.result.preview;
          var pct = val(p, 'sd-pm') === 'pct', live = pct && val(p, 'sd-pb') === 'live';
          box.innerHTML = '<h4 class="serif">What goes out</h4>' + pvData.map(function (blk) {
            var n0 = blk.nights[0]; if (!n0) return '<p class="fo-hint"><b>' + esc(vname(blk.villa)) + '</b>: no night in the coming weeks matches these settings yet.</p>';
            var P = occProfile(blk.villa);
            return '<p><b>' + esc(vname(blk.villa)) + '</b> · first night ' + dm(n0.date) + (blk.nights.length > 1 ? ' (then ' + blk.nights.slice(1).map(function (z) { return dm(z.date); }).join(', ') + '…)' : '') + '</p>' +
              '<div class="fo-tablewrap"><table class="fo-table"><thead><tr><th>Channel</th><th class="num">Live now</th><th class="num">Recommended</th><th class="num">This schedule</th><th class="num">You keep</th></tr></thead><tbody>' +
              Object.keys(n0.channels).map(function (c) {
                var z = n0.channels[c], own = blk.own.indexOf(c) >= 0;
                var note = !own ? '<br><small class="fo-hint">no listing: nothing sent</small>' : live && z.ref && z.ref.src === 'recommended' ? '<br><small class="fo-hint">no live price read yet: from the recommendation</small>' : z.ref && z.ref.src === 'before' ? '<br><small class="fo-hint">from your price before the schedule, ' + inr(z.ref.v) + '</small>' : '';
                return '<tr><td>' + esc(SHORT[c]) + '</td><td class="num">' + (z.live != null ? inr(z.live) : '—') + '</td><td class="num">' + inr(z.reg) + '</td><td class="num"><b>' + inr(z.list) + '</b>' + (z.outside ? ' <small class="fo-warn">outside band</small>' : '') + note + '</td><td class="num">' + inr(z.keep) + '</td></tr>';
              }).join('') + '</tbody></table></div>' +
              (n0.channels.mmt && n0.channels.mmt.occ && P.base_adults ? '<div class="cm-occ cm-grid"><table><thead><tr><th class="cm-grid__lab">MakeMyTrip boxes</th>' + (function () { var h = '', i; for (i = 1; i <= P.base_adults; i++) h += '<th>' + adults(i) + '</th>'; return h + '<th>Extra adult</th><th>Extra child</th>'; })() + '</tr></thead><tbody>' +
                '<tr class="cm-grid__sub"><th class="cm-grid__lab">Live now</th>' + boxes(n0.channels.mmt.live_occ, P) + '</tr>' +
                '<tr class="cm-grid__sub"><th class="cm-grid__lab">Recommended</th>' + boxes(n0.channels.mmt.reg_occ, P) + '</tr>' +
                '<tr class="cm-grid__strong"><th class="cm-grid__lab">This schedule</th>' + boxes(n0.channels.mmt.occ, P) + '</tr></tbody></table></div>' : '');
          }).join('');
        });
      }, 450);
    }
    by(); occBox(); earn(); preview();
    var both = function () { earn(); occBox(); preview(); };
    $('#sd-pb', p).onchange = both;
    ['sd-lf', 'sd-lt', 'sd-df', 'sd-dt', 'sd-tf', 'sd-tt'].forEach(function (id) { $('#' + id, p).addEventListener('change', preview); });
    $$('[data-sw]', p).forEach(function (c) { c.addEventListener('change', preview); });
    $('#sd-occ', p).addEventListener('change', preview);
    $('#sd-by', p).onchange = by; ['sd-pm', 'sd-v'].forEach(function (id) { $('#' + id, p).oninput = both; $('#' + id, p).onchange = both; });
    $$('[data-sc]', p).forEach(function (c) { c.onchange = both; });
    $$('[data-sv]', p).forEach(function (c) { c.onchange = function () { if (c.dataset.sv === 'all' && c.checked) $$('[data-sv]', p).forEach(function (o2) { if (o2.dataset.sv !== 'all') o2.checked = false; }); else if (c.checked) $('[data-sv="all"]', p).checked = false; occBox(); preview(); }; });
    $('#sd-go', p).onclick = function () {
      var g = grids();
      var bad = []; Object.keys(g).forEach(function (v) { var P = occProfile(v), q = g[v]; if (!num(q[P.base_adults])) bad.push(vname(v) + ': fill the ' + adults(P.base_adults) + ' (base) box'); for (var i = 2; i <= P.base_adults; i++) if (num(q[i]) && num(q[i - 1]) && num(q[i]) < num(q[i - 1])) bad.push(vname(v) + ': ' + adults(i) + ' cheaper than ' + adults(i - 1)); });
      if (bad.length) return toast(bad[0], true);
      var s = sched();
      if (!s.channels.length) return toast('Choose at least one channel.', true);
      var btn = this; btn.disabled = true;
      save('f.cm.sched.save', { schedule: s }).then(function (j) { btn.disabled = false; if (!j.ok) return; toast(tickText(j.result.tick, 'Schedule saved')); var dr = p.closest('.fo-drawer, .fo-overlay') || p; var x2 = dr.querySelector('[data-close]'); if (x2) x2.click(); });
    };
  }

  // ============================================================ Earnings & fees ============================================================
  function earnings(body) {
    var c = C(), st = c.fee_stats || {}, calc = earnings.calc || (earnings.calc = { ch: 'mmt', price: 8000, keep: 4000, date: today() });
    body.innerHTML = '<p class="fo-hint">What reaches you from a price on each channel: the discounts you give → the commission → 18% GST on that commission → TCS / TDS. Every channel price the system sets (recommendations, your manual prices, schedules) is worked out from what you want to keep using these numbers, so the closer they are to your payouts, the closer your earnings are to plan. The quickest way to make them exact: one real booking statement in "Match a real payout".</p>' +
      card('Calculator', 'guest price ⇄ what you keep', '<div class="fo-toolbar">' + sel('ec-ch', CH.map(function (x) { return [x, NAMES[x]]; }), calc.ch) + '<label class="fo-field">Guest price ₹' + input('ec-p', calc.price, 'number', ' step="50" inputmode="numeric"') + '</label><label class="fo-field">Night' + input('ec-d', calc.date, 'date') + '</label><label class="fo-field">or: I want to keep ₹' + input('ec-k', calc.keep, 'number', ' step="50" inputmode="numeric"') + '</label></div><div id="ec-out"></div>') +
      CH.map(function (ch) {
        var m = model(ch), s = st[ch] || {};
        var ledger = s.bookings ? s.bookings + ' booking' + (s.bookings === 1 ? '' : 's') + ' in 12 months' + (s.with_fees ? ', ' + s.with_fees + ' with the discount/commission filled in: you kept ' + s.keep_pct + '% (discount ' + s.discount_pct + '%, commission ' + s.commission_pct + '%)' : ', none with the discount or commission filled in yet (add them when you record OTA bookings and this line becomes your real average)') : 'no bookings from this channel in the last 12 months';
        return card(NAMES[ch], 'you keep about ' + Math.round(M.keepFactor(m, '') * 1000) / 10 + '% of the price', '<p class="fo-hint">Ledger: ' + esc(ledger) + '.' + (m.source ? ' Numbers: ' + esc(m.source) + '.' : ' Numbers: standard rates, not yet matched to a payout.') + '</p>' +
          '<div class="fo-form">' + field('Discount always on (%: basic promotion, member deal…)', input('em-d-' + ch, m.discount_pct, 'number', ' min="0" max="90" step="0.5"')) + field('Commission (%)', input('em-c-' + ch, m.commission_pct, 'number', ' min="0" max="50" step="0.5"')) +
          field('GST on commission (%)', input('em-g-' + ch, m.gst_on_commission_pct, 'number', ' min="0" max="28"')) + field('TCS (%: only if you are GST-registered)', input('em-t-' + ch, m.tcs_pct, 'number', ' min="0" max="5" step="0.1"')) +
          field('TDS (%)', input('em-s-' + ch, m.tds_pct, 'number', ' min="0" max="5" step="0.1"')) + field('Fixed fee per booking (₹)', input('em-f-' + ch, m.fixed_fee, 'number', ' min="0" step="10"')) +
          field('Price on the channel includes room GST', sel('em-i-' + ch, [['no', 'No (GST added on top or not registered)'], ['yes', 'Yes']], m.price_includes_gst ? 'yes' : 'no')) + field('Room GST (%)', input('em-r-' + ch, m.room_gst_pct, 'number', ' min="0" max="28"')) + '</div>' +
          '<b>Dated promotions</b> <small class="fo-hint">(added to the discount on their nights: e.g. Diwali 15%, Weekend 5% on Fri–Sat)</small><div data-promos="' + ch + '">' + (m.promos || []).map(function (x, i) { return promoRow(ch, x, i); }).join('') + '</div>' +
          (founder() ? '<div class="fo-toolbar"><button class="btn btn--sm" data-padd="' + ch + '">Add a promotion</button><button class="btn btn--primary" data-esave="' + ch + '">Save ' + esc(SHORT[ch]) + ' numbers</button></div>' +
            '<details class="cm-bsec"><summary><b>Match a real payout</b> <small class="fo-hint">from one booking statement</small></summary><p class="fo-hint">Type the price the guest booked at and the payout you received for one booking (from the extranet\'s booking or payment page). Fill any other line you can see; whatever is still unexplained is treated as discounts.</p><div class="fo-form">' +
            field('Price on the channel (₹)', input('ek-p-' + ch, '', 'number')) + field('Payout you received (₹)', input('ek-y-' + ch, '', 'number')) + field('Discount shown (₹, optional)', input('ek-d-' + ch, '', 'number')) + field('Commission (₹, optional)', input('ek-c-' + ch, '', 'number')) +
            field('GST on commission (₹, optional)', input('ek-g-' + ch, '', 'number')) + field('TCS (₹, optional)', input('ek-t-' + ch, '', 'number')) + field('TDS (₹, optional)', input('ek-s-' + ch, '', 'number')) + '</div>' +
            '<div class="fo-toolbar"><button class="btn" data-kchk="' + ch + '">Check</button><button class="btn btn--primary" data-kuse="' + ch + '" disabled>Use these numbers</button></div><div id="ek-out-' + ch + '"></div></details>' : ''));
      }).join('');
    function calcOut() {
      calc.ch = val(body, 'ec-ch'); calc.price = num(val(body, 'ec-p')); calc.date = val(body, 'ec-d'); calc.keep = num(val(body, 'ec-k'));
      var m = model(calc.ch), need = calc.keep ? Math.ceil(M.priceForKeep(m, calc.keep, calc.date) / 50) * 50 : null;
      $('#ec-out', body).innerHTML = (calc.price ? breakdown(M.otaEarn(m, calc.price, calc.date), calc.ch) : '') + (need ? '<p>To keep <b>' + inr(calc.keep) + '</b> on ' + esc(NAMES[calc.ch]) + ' that night, set the price at <b>' + inr(need) + '</b>.</p>' : '');
    }
    ['ec-ch', 'ec-p', 'ec-d', 'ec-k'].forEach(function (id) { $('#' + id, body).oninput = calcOut; $('#' + id, body).onchange = calcOut; }); calcOut();
    function collect(ch) {
      var promos = $$('[data-promos="' + ch + '"] .cm-promo', body).map(function (r) { return { name: $('[data-pn]', r).value, pct: num($('[data-pp]', r).value), from: $('[data-pf]', r).value, to: $('[data-pt]', r).value, weekdays: $$('[data-pw]', r).filter(function (x) { return x.checked; }).map(function (x) { return Number(x.dataset.pw); }) }; }).filter(function (x) { return x.pct > 0; });
      return { discount_pct: val(body, 'em-d-' + ch), commission_pct: val(body, 'em-c-' + ch), gst_on_commission_pct: val(body, 'em-g-' + ch), tcs_pct: val(body, 'em-t-' + ch), tds_pct: val(body, 'em-s-' + ch), fixed_fee: val(body, 'em-f-' + ch),
        price_includes_gst: val(body, 'em-i-' + ch) === 'yes', room_gst_pct: val(body, 'em-r-' + ch), promos: promos, source: (model(ch).source && !/^set by/.test(model(ch).source) ? model(ch).source + ', edited' : '') };
    }
    $$('[data-padd]', body).forEach(function (b) { b.onclick = function () { var box = $('[data-promos="' + b.dataset.padd + '"]', body); box.insertAdjacentHTML('beforeend', promoRow(b.dataset.padd, {}, box.children.length)); wirePromos(); }; });
    function wirePromos() { $$('[data-pdel]', body).forEach(function (b) { b.onclick = function () { b.closest('.cm-promo').remove(); }; }); }
    wirePromos();
    $$('[data-esave]', body).forEach(function (b) { b.onclick = function () { var ch = b.dataset.esave; save('f.cm.earn.set', { channel: ch, model: collect(ch) }).then(function (j) { if (j.ok) toast(SHORT[ch] + ': you keep about ' + j.result.keep_pct + '% · channel prices follow on the next update'); }); }; });
    function stmt(ch) { var g = function (id) { var v = val(body, id + '-' + ch); return v === '' ? undefined : num(v); }; return { price: g('ek-p'), payout: g('ek-y'), discount: g('ek-d'), commission: g('ek-c'), gst_on_commission: g('ek-g'), tcs: g('ek-t'), tds: g('ek-s') }; }
    $$('[data-kchk]', body).forEach(function (b) { b.onclick = function () {
      var ch = b.dataset.kchk; U.api('f.cm.earn.calibrate', { channel: ch, statement: stmt(ch) }).then(function (j) {
        if (!j.ok) return toast(j.error, true); var r = j.result, m = r.model;
        $('#ek-out-' + ch, body).innerHTML = '<div class="fo-alert">With these numbers a ' + inr(r.check.price) + ' booking pays you <b>' + inr(r.check.keep) + '</b> (your statement: ' + inr(stmt(ch).payout) + '). Discount ' + m.discount_pct + '%, commission ' + m.commission_pct + '%, GST on commission ' + m.gst_on_commission_pct + '%, TCS ' + m.tcs_pct + '%, TDS ' + m.tds_pct + '%.</div>' + breakdown(r.check, ch);
        $('[data-kuse="' + ch + '"]', body).disabled = false;
      });
    }; });
    $$('[data-kuse]', body).forEach(function (b) { b.onclick = function () { var ch = b.dataset.kuse; save('f.cm.earn.calibrate', { channel: ch, statement: stmt(ch), save: true }).then(function (j) { if (j.ok) toast(SHORT[ch] + ' numbers now match your payout'); }); }; });
  }
  function promoRow(ch, x, i) {
    var wd = x.weekdays || [];
    return '<div class="cm-promo fo-toolbar"><input data-pn placeholder="Name" value="' + esc(x.name || '') + '" maxlength="60"><input data-pp type="number" min="0" max="90" step="0.5" placeholder="%" value="' + esc(x.pct || '') + '" style="width:70px">' +
      '<input data-pf type="date" value="' + esc(x.from || '') + '" aria-label="From"><input data-pt type="date" value="' + esc(x.to || '') + '" aria-label="To"><span class="fo-checks">' + WD.map(function (w, d) { return '<label><input type="checkbox" data-pw="' + d + '"' + (wd.indexOf(d) >= 0 ? ' checked' : '') + '> ' + w + '</label>'; }).join(' ') + '</span>' +
      '<button class="btn btn--sm" data-pdel aria-label="Remove">✕</button></div>';
  }

  /** Earnings per channel for the manual-price drawer (server preview, so floor/ceiling and dated promotions are exact). */
  function earnTable(earn, outside) {
    var rows = Object.keys(earn || {}).map(function (ch) { var e = earn[ch]; return '<tr><td>' + esc(NAMES[ch] || ch) + '</td><td class="num">' + inr(e.price) + '</td><td class="num">− ' + inr(e.price - e.keep) + '</td><td class="num"><b>' + inr(e.keep) + '</b> <small class="fo-hint">' + e.keep_pct + '%</small></td><td class="num">' + (e.nights > 1 ? inr(e.total_keep) + ' <small class="fo-hint">' + e.nights + ' nights</small>' : '') + '</td></tr>'; });
    if (!rows.length) return '';
    return '<table class="fo-table"><thead><tr><th>Channel</th><th class="num">Guest price</th><th class="num">Discounts, commission, taxes</th><th class="num">You keep (first night)</th><th class="num">All nights</th></tr></thead><tbody>' + rows.join('') + '</tbody></table>' +
      (outside && outside.length ? '<div class="fo-alert fo-alert--bad">Outside your floor/ceiling: ' + esc(outside.slice(0, 4).join(', ')) + (outside.length > 4 ? '…' : '') + '</div>' : '');
  }

  window.FoChannelsPrices = { occ: occView, schedules: schedules, earnings: earnings, earnTable: earnTable, breakdown: breakdown, keepOf: keepOf };
})();
