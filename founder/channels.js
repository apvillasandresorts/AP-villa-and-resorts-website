/**
 * AP Villas Founder OS · AP Channel Manager (back end: docs/founder-os/FoChannels.gs; the hands: private repo ap-channel-agent).
 * Today (agent and channel health, kill switch) · Rate desk (recommended vs live per channel, tap nights, apply to every channel) ·
 * Availability (open / close / minimum stay / stop-sell per channel) · Jobs (state, read-back, evidence, approve / retry / cancel) ·
 * Reservations (allowlisted: no guest names, phones or emails) · Parity · Listings (paste OTA links) · Settings (modes, dry-run, keys, iCal).
 * Nothing here talks to an OTA: every change becomes a job the agent runs, reads back and proves.
 */
(function () {
  'use strict';
  var U = window.FoUI, S = U.S, M = U.M;
  var esc = U.esc, $ = U.$, $$ = U.$$, inr = U.inr, dmy = U.dmy, dm = U.dm, when = U.when, toast = U.toast, sel = U.sel, num = M.num;
  var CH = ['mmt', 'booking', 'airbnb'], NAMES = { mmt: 'MakeMyTrip / Goibibo', booking: 'Booking.com', airbnb: 'Airbnb' }, SHORT = { mmt: 'MMT', booking: 'Booking', airbnb: 'Airbnb' };
  NAMES.agoda = 'Agoda'; SHORT.agoda = 'Agoda';
  /** Agoda shows once it is switched on through the channel manager API (FoChannelApi.gs adds it to the server's channel list). */
  function syncCh(cm) { var s = (cm && cm.settings) || {}, i = CH.indexOf('agoda'); if (s.agoda && i < 0) CH.push('agoda'); else if (!s.agoda && i >= 0) CH.splice(i, 1); return cm; }
  var MODES = [['0', 'Observe (read only)'], ['1', 'Propose (I approve)'], ['2', 'Auto-band (small moves automatic)']];
  var TYPES = { rate: 'Price', open: 'Open', close: 'Close', min_stay: 'Min stay', max_stay: 'Max stay', cta: 'Closed to arrival', ctd: 'Closed to departure', stop_sell: 'Stop-sell', inventory: 'Units' };
  var STATE_CLS = { proposed: 'fo-badge--gold', approved: '', queued: '', running: '', verifying: '', done: 'fo-badge--ok', failed: 'fo-badge--warn', needs_human: 'fo-badge--bad', rejected: '', cancelled: '' };
  var desk = { villa: null, rows: null, parity: null, loading: false, picked: {} };
  function D() { return S.data || {}; }
  function C() { return syncCh(D().channel_manager || { settings: {}, listings: [], jobs: [], state: [], reservations: [], ical: {} }); }
  function founder() { return S.user && S.user.role === 'founder'; }
  function card(title, sub, body, tools) { return '<div class="fo-card"><h3>' + esc(title) + (sub ? ' <small>' + esc(sub) + '</small>' : '') + (tools ? '<span class="fo-card__tools">' + tools + '</span>' : '') + '</h3>' + body + '</div>'; }
  function kpi(label, value, note, cls) { return '<div class="fo-card"><div class="fo-kpi__label">' + esc(label) + '</div><div class="fo-kpi__value' + (cls ? ' ' + cls : '') + '">' + value + '</div>' + (note ? '<div class="fo-kpi__cmp"><span class="flat">' + note + '</span></div>' : '') + '</div>'; }
  var SESSION_WORDS = { ok: 'signed in', ok_uncalibrated: 'signed in, not calibrated', login: 'sign-in needed', otp: 'code needed', captcha: 'security check', unusual_activity: 'blocked by channel', unknown_screen: 'page changed', recipe_break: 'page changed', error: 'could not check' };
  function sessionWord(v) { return SESSION_WORDS[v] || String(v).replace(/_/g, ' '); }
  function signinNeeded(v) { return ['login', 'otp', 'captcha', 'unusual_activity'].indexOf(v) >= 0; }
  var LAPSE_WHY = { restart: 'lost when the agent browser restarted', idle_gap: 'agent machine was asleep or off', expired: 'the site ended it' };
  function span(h) { h = Math.max(0, h); return h < 1 ? Math.round(h * 60) + ' min' : h < 48 ? Math.round(h) + ' h' : Math.round(h / 24) + ' days'; }
  /** Under the session badge: signed in for how long, how long a sign-in usually lasts here, when the next one is likely, and why the last one ended. */
  function sessionNote(ch, c, hb) {
    var L = (c.sessions || {})[ch], I = hb && hb.info && hb.info[ch], bits = [];
    if (L && L.since) bits.push('signed in ' + span((Date.now() - Date.parse(L.since)) / 36e5));
    if (L && L.typical_h != null && L.samples >= 2) bits.push('usually lasts ~' + span(L.typical_h));
    if (L && L.next_expected) bits.push(Date.parse(L.next_expected) > Date.now() ? 'next sign-in ~' + dm(String(L.next_expected).slice(0, 10)) : 'a sign-in may be asked any time');
    else if (L && L.since && L.samples < 2) bits.push('next sign-in: learning');
    if (L && !L.since && L.last_lapse && LAPSE_WHY[L.last_lapse.cause]) bits.push('last one ' + LAPSE_WHY[L.last_lapse.cause]);
    if (I && I.autofill === 'on') bits.push('auto sign-in on'); else if (I && I.autofill === 'stopped') bits.push('auto sign-in stopped (password refused)');
    return bits.length ? '<div class="fo-hint">' + esc(bits.join(' · ')) + '</div>' : '';
  }
  function badge(t, cls) { return '<span class="fo-badge' + (cls ? ' ' + cls : '') + '">' + esc(t) + '</span>'; }
  function table(head, rows, empty, numCols) {
    numCols = numCols || [];
    if (!rows.length) return '<div class="fo-empty">' + esc(empty || 'Nothing yet.') + '</div>';
    return '<div class="fo-tablewrap"><table class="fo-table"><thead><tr>' + head.map(function (h, i) { return '<th' + (numCols.indexOf(i) >= 0 ? ' class="num"' : '') + '>' + h + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr>' + r.map(function (c, i) { return '<td' + (numCols.indexOf(i) >= 0 ? ' class="num"' : '') + '>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  }
  function head(title, sub) { return '<div class="fo-drawer__head"><div><h2 class="serif" style="font-size:24px">' + esc(title) + '</h2>' + (sub ? '<div class="fo-hint">' + sub + '</div>' : '') + '</div><button class="fo-iconbtn" data-close aria-label="Close">' + U.icon('x') + '</button></div>'; }
  function field(label, html, full) { return '<label class="fo-field' + (full ? ' full' : '') + '">' + esc(label) + html + '</label>'; }
  function input(id, v, type, extra) { return '<input id="' + id + '" type="' + (type || 'text') + '" value="' + esc(v == null ? '' : v) + '"' + (extra || '') + '>'; }
  function val(p, id) { var e = $('#' + id, p); return e ? (e.type === 'checkbox' ? e.checked : e.value) : ''; }
  function save(action, body, msg) { return U.api(action, body).then(function (j) { if (!j.ok) { toast(j.error, true); return j; } if (msg) toast(msg); desk.rows = null; return U.load(true).then(function () { return j; }); }); }
  function villas() { return (D().properties || []).map(function (p) { return [p.property_id, p.name]; }); }
  function vname(id) { return U.propName ? U.propName(id) : id; }
  function range(j) { return dm(j.date_from) + (j.date_to !== j.date_from ? ' → ' + dm(j.date_to) : ''); }
  function jobValue(j) {
    if (j.type === 'rate') return inr(num(j.new_value)) + (j.rate_plan ? ' <small class="fo-hint">' + esc(planName(j.rate_plan)) + '</small>' : '');
    if (j.type === 'min_stay' || j.type === 'max_stay') return TYPES[j.type] + ' ' + (num(j.new_value) || 'no limit') + (num(j.new_value) ? ' nights' : '');
    if (j.type === 'inventory') return 'Units ' + j.new_value;
    if (j.type === 'cta' || j.type === 'ctd' || j.type === 'stop_sell') return TYPES[j.type] + ' ' + String(j.new_value).toUpperCase();
    return TYPES[j.type] || j.type;
  }
  function planName(id) { var p = (C().rate_plans || []).filter(function (x) { return x.plan_id === id; })[0]; return p ? p.name : 'rate plan'; }
  function ageMin(ts) { return ts ? Math.round((Date.now() - Date.parse(ts)) / 60000) : null; }
  function ownOn(villa, ch) { return C().listings.some(function (l) { return l.role === 'own' && l.villa === villa && (l.platform === ch || (ch === 'mmt' && l.platform === 'goibibo')); }); }
  function wd(d) { return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(d + 'T00:00:00Z').getUTCDay()]; }

  function view(page) {
    var T = U.tabs('channels', [['today', 'Today'], ['calendar', 'Calendar'], ['rates', 'Rate desk'], ['jobs', 'Jobs'], ['res', 'Reservations'], ['plans', 'Rate plans'], ['occ', 'MakeMyTrip rates'], ['sched', 'Schedules'], ['earn', 'Earnings & fees'], ['perf', 'Performance'], ['parity', 'Parity'], ['listings', 'Listings'], ['api', 'Connection'], ['settings', 'Settings']]);
    page.innerHTML = U.hello('Channel Manager', 'One place for MakeMyTrip / Goibibo, Booking.com and Airbnb: prices, open and closed nights, minimum stays and bookings. Every change is run by your channel agent, read back from the extranet and proven with a screenshot.') + T.html + '<div id="cm"></div>';
    U.wireTabs(page, 'channels');
    var CAL = window.FoChannelsCal, PR = window.FoChannelsPrices;
    ({ occ: PR.occ, sched: PR.schedules, earn: PR.earnings, today: today, calendar: CAL.view, avail: CAL.view, rates: rates, jobs: jobs, res: reservations, plans: CAL.plans, perf: CAL.performance, parity: parity, listings: listings, api: connection, settings: settings }[T.cur] || today)($('#cm'));
  }

  // ------------------------------------------------------------ Today ------------------------------------------------------------
  function today(body) {
    var c = C(), hb = c.heartbeat, age = hb ? ageMin(hb.at) : null, js = c.jobs || [];
    var count = function (st) { return js.filter(function (j) { return j.state === st; }).length; };
    var agentOk = age != null && age <= 15, closures = js.filter(function (j) { return j.reason === 'booking_elsewhere' && ['queued', 'running', 'verifying'].indexOf(j.state) >= 0; });
    var setupLeft = [];
    if (!c.listings.some(function (l) { return l.role === 'own'; }) && !(c.api && c.api.active)) setupLeft.push('Add your own listing links (Listings tab) so the agent knows each villa on each channel.');
    if (!c.agent_key && hb) setupLeft.push('Create the agent key (Settings) and put it on the agent machine.');
    if (!Object.keys(c.ical || {}).length) setupLeft.push('Create the calendar feed links (Settings) and add them in Airbnb and Booking.com: booked nights then close there automatically, with or without the agent.');
    body.innerHTML = (c.global_paused ? '<div class="fo-alert fo-alert--bad"><b>Everything is paused.</b> The agent reads nothing and writes nothing until you resume. ' + (founder() ? '<button class="btn btn--sm" id="cm-resume-all">Resume all channels</button>' : '') + '</div>' : '') +
      (setupLeft.length ? card('Finish setting up', '', '<ol class="fo-steps">' + setupLeft.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>') : '') +
      (!c.agent_online ? assistCard(c) : '') +
      '<div class="fo-grid fo-grid--kpi">' +
      kpi('Channel agent', agentOk ? 'Online' : hb ? 'Offline' : 'Not connected', hb ? 'last seen ' + (age < 1 ? 'just now' : age + ' min ago') + (hb.version ? ' · v' + esc(hb.version) : '') : 'no heartbeat yet', agentOk ? 'up' : 'down') +
      kpi('Waiting for you', String(count('proposed')), count('proposed') ? 'price changes to approve' : 'nothing to approve') +
      kpi('Running now', String(count('queued') + count('running') + count('verifying')), closures.length ? closures.length + ' booking closures first' : 'queue') +
      kpi('Needs you', String(count('needs_human')), count('needs_human') ? 'sign-in, OTP or a failed write' : 'all clear', count('needs_human') ? 'down' : '') + '</div>' +
      autoCard(c) + apiToday(c) +
      card('Channels', 'session and switches', table(['Channel', 'Listings', 'Mode', 'Session', 'Status', ''], CH.map(function (ch) {
        var s = c.settings[ch] || {}, sess = hb && hb.sessions && hb.sessions[ch], own = c.listings.filter(function (l) { return l.role === 'own' && (l.platform === ch || (ch === 'mmt' && l.platform === 'goibibo')); }).length;
        var status = !s.enabled ? badge('off') : s.paused ? badge('paused: ' + (s.pause_reason || ''), 'fo-badge--bad') : s.dryRun ? badge('dry-run', 'fo-badge--gold') : badge('live', 'fo-badge--ok');
        return ['<b>' + esc(NAMES[ch]) + '</b>', own + ' own', esc((MODES[s.mode] || MODES[0])[1]), (sess ? badge(sessionWord(sess), /^ok/.test(sess) ? 'fo-badge--ok' : 'fo-badge--bad') : '—') + sessionNote(ch, c, hb), status,
          founder() ? (signinNeeded(sess) && c.signin_url ? '<a class="btn btn--sm btn--primary" href="' + esc(c.signin_url) + '" target="_blank" rel="noopener">Sign in again</a> ' : '') + (s.paused ? '<button class="btn btn--sm" data-resume="' + ch + '">Resume</button>' : '<button class="btn btn--sm" data-pause="' + ch + '">Pause</button>') : ''];
      }))) +
      (c.reconcile ? '<p class="fo-hint">Nightly check ' + when(c.reconcile.at) + ': ' + c.reconcile.checked + ' nights compared' + (c.reconcile.unread ? ', ' + c.reconcile.unread + ' not read yet' : '') + ', ' + c.reconcile.drift + ' differed' + (c.reconcile.drift ? ' (' + c.reconcile.closed + ' closed at once, ' + c.reconcile.queued + ' re-sent, ' + c.reconcile.proposed + ' waiting for you' + (c.reconcile.capped ? ', ' + c.reconcile.capped + ' for tomorrow' : '') + ')' : '') + '.</p>' : '') +
      card('Latest activity', '', table(['When', 'Villa', 'Channel', 'Change', 'Nights', 'State'], js.slice().sort(function (a, b) { return String(b.done_at || b.approved_at || b.created_at) < String(a.done_at || a.approved_at || a.created_at) ? -1 : 1; }).slice(0, 12).map(function (j) {
        return [when(j.done_at || j.approved_at || j.created_at), esc(vname(j.villa)), esc(SHORT[j.channel]), jobValue(j) + (j.reason === 'booking_elsewhere' ? ' <small class="fo-hint">booked elsewhere</small>' : ''), range(j), badge(j.state.replace('_', ' '), STATE_CLS[j.state])];
      }), 'No changes yet.')) +
      (founder() ? '<div class="fo-toolbar"><button class="btn btn--danger" id="cm-kill">' + (c.global_paused ? 'Resume everything' : 'Kill switch: pause every channel') + '</button><button class="btn" id="cm-sync">Re-check bookings and closures now</button></div>' : '');
    wireAssist(body);
    var k = $('#cm-kill'); if (k) k.onclick = function () { if (c.global_paused || confirm('Pause every channel now? The agent will stop reading and writing until you resume.')) save('f.cm.killswitch', { on: !c.global_paused }, c.global_paused ? 'Resumed' : 'Everything paused'); };
    var ap = $('#cm-auto-prices'); if (ap) ap.onclick = function () { var on = ap.dataset.on === '1'; if (on || confirm('Turn on automatic price changes? The agent will make small moves inside your band without asking.')) save('f.cm.settings.set', { auto: { prices: !on } }, on ? 'Automatic price changes off' : 'Automatic price changes on'); };
    var ar = $('#cm-auto-rooms'); if (ar) ar.onclick = function () { var on = ar.dataset.on === '1'; if (on || confirm('Turn on automatic room updates? A new booking will change rooms and close nights on your channels without asking.')) save('f.cm.settings.set', { auto: { rooms: !on } }, on ? 'Automatic room updates off' : 'Automatic room updates on'); };
    var ra = $('#cm-resume-all'); if (ra) ra.onclick = function () { save('f.cm.killswitch', { on: false }, 'Resumed'); };
    var an = $('#cx-now'); if (an) an.onclick = function () { an.disabled = true; U.api('f.cm.api.run', {}).then(function (j) { an.disabled = false; if (!j.ok) return toast(j.error, true); var x = j.result.send || {}, r = j.result.res || {}; toast((x.sent || 0) + ' sent · ' + (x.dry || 0) + ' dry-run · ' + (x.failed || 0) + ' failed · ' + (r.created || 0) + ' new bookings'); return U.load(true); }); };
    var sy = $('#cm-sync'); if (sy) sy.onclick = function () { save('f.cm.sync', {}).then(function (j) { if (j.ok) toast(j.result.held ? 'Automatic room updates are off: nothing was sent' : j.result.closed + ' closures queued · ' + j.result.reopen + ' re-openings proposed'); }); };
    $$('[data-pause]', body).forEach(function (b) { b.onclick = function () { save('f.cm.killswitch', { scope: b.dataset.pause, on: true }, 'Paused'); }; });
    $$('[data-resume]', body).forEach(function (b) { b.onclick = function () { save('f.cm.killswitch', { scope: b.dataset.resume, on: false }, 'Resumed'); }; });
  }

  /** Channel manager API (FoChannelApi.gs): which channels it sends, and when it last sent and read bookings. */
  function apiToday(c) {
    var a = c.api; if (!a || !a.active) return '';
    var on = CH.concat(['agoda']).filter(function (ch, i, all) { return all.indexOf(ch) === i && a.on && a.on[ch]; }), L = a.last || {};
    var line = function (k, t) { var x = L[k]; return x ? t + ' ' + when(x.at) + (x.error ? ' · ' + esc(x.error) : '') : t + ': not yet'; };
    return card('Channel manager connection', esc((a.providers.filter(function (p) { return p.id === a.provider; })[0] || {}).name || a.provider),
      '<p>' + on.map(function (ch) { return badge(NAMES[ch] || ch, 'fo-badge--ok'); }).join(' ') + ' go out through the API every 5 minutes. The browser agent leaves these channels alone.</p>' +
      '<p class="fo-hint">' + line('send', 'Last send') + ' · ' + line('res', 'Bookings read') + (L.send && !L.send.error ? ' · ' + (L.send.sent || 0) + ' sent, ' + (L.send.dry || 0) + ' dry-run, ' + (L.send.failed || 0) + ' failed' : '') + '</p>' +
      (founder() ? '<div class="fo-toolbar"><button class="btn btn--sm btn--primary" id="cx-now">Send now and read bookings</button></div>' : ''));
  }

  // ------------------------------------------------------------ Connection (channel manager API) ------------------------------------------------------------
  function connection(body) {
    var c = C(), a = c.api, f = founder();
    if (!a) { body.innerHTML = card('Channel manager connection', '', '<div class="fo-empty">This needs the Founder OS server update with FoChannelApi.gs.</div>'); return; }
    var ALL = ['mmt', 'booking', 'airbnb', 'agoda'], vs = villas(), dis = f ? '' : ' disabled';
    var roomRow = function (v, r, unit) {
      r = r || {}; var occ = r.occ ? Object.keys(r.occ).map(function (k) { return k + '=' + r.occ[k]; }).join(', ') : '';
      return '<tr data-room="' + esc(v) + '" data-unit="' + esc(unit || '') + '"><td>' + esc(vname(v)) + (unit ? '<br><small class="fo-hint">' + esc(unit) + '</small>' : '') + '</td>' +
        '<td><input data-k="room" value="' + esc(r.room || '') + '" style="width:110px"' + dis + '></td><td><input data-k="plan" value="' + esc(r.plan || '') + '" style="width:110px"' + dis + '></td>' +
        ALL.map(function (ch) { return '<td><input data-p="' + ch + '" value="' + esc((r.plans || {})[ch] || '') + '" placeholder="same" style="width:90px"' + dis + '></td>'; }).join('') +
        '<td><input data-k="factor" type="number" step="0.05" min="0.2" max="5" value="' + esc(r.factor || '') + '" placeholder="1" style="width:60px"' + dis + '></td>' +
        '<td><input data-k="occ" value="' + esc(occ) + '" placeholder="1=CODE, 2=CODE" style="width:130px"' + dis + '></td></tr>';
    };
    var rows = []; vs.forEach(function (v) {
      var units = (a.units || {})[v[0]] || [], have = (a.rooms || {})[v[0]] || [];
      if (units.length) units.forEach(function (u) { rows.push(roomRow(v[0], have.filter(function (r) { return r.unit === u; })[0], u)); });
      else rows.push(roomRow(v[0], have[0], ''));
    });
    var last = a.last || {}, lastLine = function (k, t) { var x = last[k]; return x ? '<li>' + t + ' ' + when(x.at) + ': ' + esc(x.error ? x.error : JSON.stringify(x).replace(/"at":"[^"]*",?/, '').replace(/[{}"]/g, '').replace(/,/g, ', ')) + '</li>' : ''; };
    body.innerHTML = card('Channel manager connection', a.active ? 'connected' : a.ready ? 'ready, no channel switched on' : 'not set up',
      '<p>A certified channel manager sends your prices, closed nights, minimum stays and units to every OTA through their official connections, and sends every booking back here. Founder OS stays in charge: approvals, your floor and ceiling, dry-run and the kill switch work as before. Channels you switch on below stop using the browser agent.</p>' +
      '<div class="fo-form">' + field('Channel manager', sel('cx-prov', [['', 'None (browser agent / phone assist)']].concat(a.providers.map(function (p) { return [p.id, p.name]; })), a.provider || '')) +
      field('Hotel code', input('cx-hotel', a.hotel_code, 'text', dis)) + field('Partner id (from the channel manager)', input('cx-partner', a.partner, 'text', dis)) +
      field('API address (leave empty for the standard one)', input('cx-base', a.base, 'url', ' placeholder="https://live.aiosell.com/api/v2/cm"' + dis)) +
      field('Sign-in type', sel('cx-auth', [['none', 'None'], ['bearer', 'Bearer token'], ['basic', 'User:password (Basic)'], ['header', 'Key in a header']], a.auth || 'none')) +
      field('Header name (for "Key in a header")', input('cx-hname', a.auth_header, 'text', ' placeholder="X-API-KEY"' + dis)) +
      (f ? field('API credential' + (a.secret_set ? ' (saved; leave empty to keep it)' : ''), '<input id="cx-secret" type="password" autocomplete="new-password" style="width:100%">', true) : '') + '</div>') +
      card('Channels through the API', 'tick to switch a channel over', table(['Channel', 'Send through the API', 'Name at the channel manager'], ALL.map(function (ch) {
        var x = (a.channels || []).filter(function (y) { return y.id === ch; })[0] || {};
        return ['<b>' + esc(NAMES[ch] || ch) + '</b>', '<input type="checkbox" data-cxon="' + ch + '"' + (a.on && a.on[ch] ? ' checked' : '') + dis + '>', '<input data-cxto="' + ch + '" value="' + esc((a.to || {})[ch] || '') + '" placeholder="' + esc(x.to || ch) + '" style="width:140px"' + dis + '>'];
      })) + '<p class="fo-hint">Agoda appears in the other tabs once it is switched on here; enter its commission in Settings before turning it on there.</p>') +
      card('Room mapping', 'codes from the channel manager', '<p class="fo-hint">Room code and rate plan code for each villa (each suite for Rudrangan). Channel columns are only needed when an OTA uses its own rate plan code. Factor scales the villa price for that room (e.g. 1.2 for a bigger suite). MakeMyTrip per-adult codes are optional.</p>' +
        '<div class="fo-tablewrap"><table class="fo-table"><thead><tr><th>Villa</th><th>Room code</th><th>Rate plan</th>' + ALL.map(function (ch) { return '<th>' + esc(SHORT[ch] || ch) + ' plan</th>'; }).join('') + '<th>Factor</th><th>MMT per adult</th></tr></thead><tbody>' + rows.join('') + '</tbody></table></div>') +
      (f ? '<div class="fo-toolbar"><button class="btn btn--primary" id="cx-save">Save</button><button class="btn" id="cx-test"' + (a.ready ? '' : ' disabled') + '>Test the connection</button><button class="btn" id="cx-run"' + (a.active ? '' : ' disabled') + '>Send now</button><button class="btn" id="cx-hook">' + (a.hook_set ? 'New booking webhook link' : 'Booking webhook link') + '</button></div><div id="cx-out"></div>' : '') +
      ((last.send || last.res || last.test || last.hook) ? card('Last runs', '', '<ul>' + lastLine('test', 'Test') + lastLine('send', 'Send') + lastLine('res', 'Bookings read') + lastLine('hook', 'Webhook') + '</ul>') : '');
    if (!f) return;
    var collect = function () {
      var on = {}, to = {}, rooms = {};
      ALL.forEach(function (ch) { on[ch] = $('[data-cxon="' + ch + '"]', body).checked; to[ch] = $('[data-cxto="' + ch + '"]', body).value.trim(); });
      $$('[data-room]', body).forEach(function (tr) {
        var g = function (k) { var e = $('[data-k="' + k + '"]', tr); return e ? e.value.trim() : ''; }, v = tr.dataset.room, r = { room: g('room'), plan: g('plan'), plans: {} };
        if (!r.room) { rooms[v] = rooms[v] || []; return; }
        if (tr.dataset.unit) r.unit = tr.dataset.unit; if (g('factor')) r.factor = num(g('factor'));
        ALL.forEach(function (ch) { var x = $('[data-p="' + ch + '"]', tr).value.trim(); if (x) r.plans[ch] = x; });
        var o = {}; g('occ').split(/[,;\s]+/).forEach(function (pair) { var m = pair.match(/^(\d{1,2})=(.+)$/); if (m) o[m[1]] = m[2]; }); if (Object.keys(o).length) r.occ = o;
        (rooms[v] = rooms[v] || []).push(r);
      });
      var x = { provider: val(body, 'cx-prov'), hotel_code: val(body, 'cx-hotel').trim(), partner: val(body, 'cx-partner').trim(), base: val(body, 'cx-base').trim(), auth: val(body, 'cx-auth'), auth_header: val(body, 'cx-hname').trim(), on: on, to: to, rooms: rooms };
      var sec = val(body, 'cx-secret'); if (sec) x.secret = sec;
      return x;
    };
    $('#cx-save', body).onclick = function () {
      var x = collect(), turning = ALL.filter(function (ch) { return x.on[ch] && !(a.on && a.on[ch]); });
      if (turning.length && !confirm('Switch ' + turning.map(function (ch) { return NAMES[ch] || ch; }).join(', ') + ' to the channel manager API? Approved changes for these channels will go out through it (dry-run still applies until you turn it off in Settings).')) return;
      save('f.cm.api.save', { api: x }, 'Connection saved');
    };
    $('#cx-test', body).onclick = function () { U.api('f.cm.api.test', {}).then(function (j) { $('#cx-out', body).innerHTML = j.ok ? '<div class="fo-alert">Connected. ' + (j.result.rooms.length ? 'Room / rate plan codes it knows: ' + esc(j.result.rooms.join(', ')) : 'No rates for tomorrow yet.') + '</div>' : '<div class="fo-alert fo-alert--bad">' + esc(j.error) + '</div>'; }); };
    $('#cx-run', body).onclick = function () { U.api('f.cm.api.run', {}).then(function (j) { if (!j.ok) return toast(j.error, true); var x = j.result.send || {}, r = j.result.res || {}; toast((x.sent || 0) + ' sent · ' + (x.dry || 0) + ' dry-run · ' + (x.failed || 0) + ' failed · ' + (r.created || 0) + ' new bookings'); return U.load(true); }); };
    $('#cx-hook', body).onclick = function () {
      if (a.hook_set && !confirm('Make a new link? The old one stops working.')) return;
      U.api('f.cm.api.hook', {}).then(function (j) { if (!j.ok) return toast(j.error, true); $('#cx-out', body).innerHTML = '<div class="fo-alert"><b>Give this link to the channel manager as your booking push address (shown once):</b><br><input readonly value="' + esc(j.url) + '" class="cm-copy" style="width:100%"></div>'; $$('.cm-copy', body).forEach(function (e) { e.onfocus = function () { e.select(); }; }); });
    };
  }

  /** The owner's on/off buttons for what may change on the channels without a tap. */
  function autoCard(c) {
    var prices = CH.some(function (ch) { var s = c.settings[ch] || {}; return s.enabled && s.mode === 2; }), rooms = c.auto_rooms !== false;
    var row = function (id, label, on, help) { return ['<b>' + esc(label) + '</b><br><small class="fo-hint">' + esc(help) + '</small>', badge(on ? 'On' : 'Off', on ? 'fo-badge--ok' : ''), founder() ? '<button class="btn btn--sm' + (on ? '' : ' btn--primary') + '" id="' + id + '" data-on="' + (on ? 1 : 0) + '">Turn ' + (on ? 'off' : 'on') + '</button>' : '']; };
    return card('Automatic updates', 'your changes in the Channel Manager always go through', table(['What', 'Now', ''], [
      row('cm-auto-prices', 'Automatic price changes', prices, 'On: small moves inside your band go out by themselves. Off: prices wait for your approval.'),
      row('cm-auto-rooms', 'Automatic room updates', rooms, 'On: a booking updates rooms and closes nights on your channels by itself. Off: nothing changes until you change it; the nightly check tells you what differs.')
    ]));
  }

  /** Phone assist: while no agent machine is online, every approved change is a task: open the extranet, make it, tap Done. */
  function assistCard(c) {
    var todo = (c.jobs || []).filter(function (j) { return ['approved', 'queued', 'failed', 'needs_human'].indexOf(j.state) >= 0; })
      .sort(function (a, b) { return (a.reason === 'booking_elsewhere' ? 0 : 1) - (b.reason === 'booking_elsewhere' ? 0 : 1) || (a.date_from < b.date_from ? -1 : 1); });
    var body = '<p class="fo-hint">No channel agent is running, so changes are made by you in each extranet (it takes a minute on the phone). Booking closures come first and are emailed to you the moment a booking arrives. Calendar feeds keep Airbnb and Booking.com closed automatically once you add them.</p>';
    if (!todo.length) return card('Phone assist', 'nothing to do', body + '<div class="fo-empty">All channels are up to date.</div>');
    return card('Phone assist', todo.length + ' to do', body + '<div class="cm-tasks">' + todo.slice(0, 60).map(function (j) {
      var link = (c.links || {})[j.villa + '|' + j.channel], urgent = j.reason === 'booking_elsewhere';
      var what = j.type === 'rate' ? 'Set price <b>' + inr(num(j.new_value)) + '</b>' : '<b>' + esc(TYPES[j.type] || j.type) + '</b>' + (j.type === 'min_stay' ? ' ' + esc(j.new_value) + ' nights' : '');
      return '<div class="cm-task' + (urgent ? ' cm-task--urgent' : '') + '"><label class="cm-task__main"><input type="checkbox" data-asel="' + esc(j.job_id) + '"><span>' + (urgent ? badge('booked elsewhere', 'fo-badge--bad') + '<br>' : '') +
        '<b>' + esc(NAMES[j.channel]) + '</b> · ' + esc(vname(j.villa)) + '<br>' + what + ' · ' + range(j) + '</span></label><div class="cm-task__btns">' +
        (link ? '<a class="btn btn--sm" href="' + esc(link) + '" target="_blank" rel="noopener">Open ' + esc(SHORT[j.channel]) + '</a>' : '<small class="fo-hint">add the listing link</small>') +
        (j.type === 'rate' ? '<button class="btn btn--sm" data-copy="' + esc(String(Math.round(num(j.new_value)))) + '">Copy price</button>' : '') +
        '<button class="btn btn--sm btn--primary" data-adone="' + esc(j.job_id) + '">Done</button></div></div>';
    }).join('') + '</div><div class="fo-toolbar"><button class="btn" id="as-done">Mark ticked as done</button></div>');
  }
  function wireAssist(body) {
    $$('[data-adone]', body).forEach(function (b) { b.onclick = function () { save('f.cm.jobs.done', { job_id: b.dataset.adone }, 'Marked done'); }; });
    $$('[data-copy]', body).forEach(function (b) { b.onclick = function () { try { navigator.clipboard.writeText(b.dataset.copy); toast('Copied ' + b.dataset.copy); } catch (e) { toast(b.dataset.copy); } }; });
    var all = $('#as-done'); if (all) all.onclick = function () { var ids = $$('[data-asel]', body).filter(function (x) { return x.checked; }).map(function (x) { return x.dataset.asel; }); if (!ids.length) return toast('Tick the ones you have done.', true); save('f.cm.jobs.done', { job_ids: ids }, ids.length + ' marked done'); };
  }

  // ------------------------------------------------------------ Rate desk ------------------------------------------------------------
  function loadDesk(body, fn) {
    if (!desk.villa) desk.villa = (villas().filter(function (v) { return CH.some(function (c) { return ownOn(v[0], c); }); })[0] || villas()[0] || [])[0];
    if (desk.rows && desk.rows.villa === desk.villa) return fn();
    body.innerHTML = '<div class="fo-empty">Loading the 30-night desk…</div>';
    U.api('f.cm.ratedesk', { villa: desk.villa, days: 30 }).then(function (j) {
      if (!j.ok) { body.innerHTML = '<div class="fo-empty">' + esc(j.error || 'Could not load the desk.') + '</div>'; return; }
      desk.rows = j.desk || []; desk.rows.villa = j.villa; desk.parity = j.parity || []; desk.settings = j.settings; fn();
    });
  }
  function villaBar(id) { return sel(id, villas(), desk.villa); }
  function rates(body) {
    loadDesk(body, function () {
      var picked = Object.keys(desk.picked).filter(function (d) { return desk.picked[d]; });
      body.innerHTML = '<div class="fo-toolbar">' + villaBar('rd-v') + (founder() ? '<button class="btn btn--primary" id="rd-propose">Propose prices from the desk</button><button class="btn" id="rd-set"' + (picked.length ? '' : ' disabled') + '>Set price for ' + picked.length + ' night' + (picked.length === 1 ? '' : 's') + '</button>' : '') +
        '<span class="fo-hint">Recommended = the Live Pricing Desk\'s price that sells, grossed up for each channel\'s discounts, commission, GST and TCS/TDS (Earnings &amp; fees), rounded to ₹50 and kept inside your floor and ceiling. Your own prices and schedules win over it. "keep" = what reaches you. Live = what the agent last read on the extranet.</span></div>' +
        table(['', 'Night', 'You keep', 'Chance'].concat(CH.map(function (c) { return esc(SHORT[c]) + '<br><small>live · recommended</small>'; })), desk.rows.map(function (n) {
          var cells = CH.map(function (c) {
            var x = n.channels[c]; if (!x) return '—';
            var diff = x.live != null && x.live !== x.list, own = ownOn(desk.villa, c);
            return (x.live != null ? inr(x.live) : '<span class="fo-hint">—</span>') + ' · <b' + (diff ? ' class="fo-warn"' : '') + '>' + inr(x.list) + '</b>' + (x.available === 'no' ? ' ' + badge('closed') : '') +
              '<br><small class="fo-hint">keep ' + inr(x.keep) + (x.outside ? ' · outside band' : '') + '</small>' + (!own ? '<br><small class="fo-hint">no listing</small>' : '');
          });
          var tag = n.booked ? badge('booked', 'fo-badge--ok') : n.blocked ? badge('blocked') : n.schedule ? badge('schedule: ' + n.schedule.name, 'fo-badge--gold') : n.source === 'manual' ? badge('your price', 'fo-badge--gold') : '';
          return ['<input type="checkbox" data-pick="' + n.date + '"' + (desk.picked[n.date] ? ' checked' : '') + (n.booked || n.blocked ? ' disabled' : '') + ' aria-label="Pick ' + n.date + '">', '<b>' + wd(n.date) + ' ' + dm(n.date) + '</b> ' + tag,
            inr(n.net) + '<br><small class="fo-hint">' + inr(n.floor) + '–' + inr(n.ceiling) + '</small>', n.chance != null ? n.chance + '%' : '—'].concat(cells);
        }), 'No nights to show.', [2, 3]);
      $('#rd-v').onchange = function () { desk.villa = this.value; desk.rows = null; desk.picked = {}; rates(body); };
      $$('[data-pick]', body).forEach(function (b) { b.onchange = function () { desk.picked[b.dataset.pick] = b.checked; rates(body); }; });
      var pr = $('#rd-propose'); if (pr) pr.onclick = function () { save('f.cm.jobs.propose', { villa: desk.villa, days: 30 }).then(function (j) { if (j.ok) toast(j.result.proposed + ' changes to approve · ' + j.result.auto + ' automatic (auto-band) · ' + j.result.duplicates + ' already queued'); }); };
      var st = $('#rd-set'); if (st) st.onclick = function () { changeDrawer('rate', picked); };
    });
  }
  /** One drawer for every manual change: price (net or channel), open, close, min stay, stop-sell, on any channels. */
  function changeDrawer(type, dates) {
    var p = U.drawer(head(TYPES[type] + ' · ' + vname(desk.villa), dates.length + ' night' + (dates.length === 1 ? '' : 's') + ': ' + dates.slice(0, 8).map(dm).join(', ') + (dates.length > 8 ? '…' : '')) +
      '<div class="fo-form">' + (type === 'rate' ? field('Price', input('ch-v', '', 'number', ' min="500" step="50" inputmode="numeric"')) + field('This price is', sel('ch-b', [['net', 'what I keep (discounts, commission and taxes added per channel)'], ['channel', 'the price guests see on the channel']], 'net')) :
        type === 'min_stay' ? field('Minimum nights', input('ch-v', '2', 'number', ' min="1" max="30"')) : '') +
      field('Channels', '<div class="fo-checks">' + CH.map(function (c) { return '<label><input type="checkbox" data-chk="' + c + '" checked> ' + esc(NAMES[c]) + '</label>'; }).join(' ') + '</div>', true) +
      field('Approve now', '<label><input type="checkbox" id="ch-ok" checked> send to the agent straight away</label>', true) + '</div>' +
      (type === 'rate' ? '<div id="ch-earn" class="fo-hint">Type a price to see what you keep on each channel.</div><label class="cm-approve" id="ch-force-l" hidden><input type="checkbox" id="ch-force"> Send anyway: use my price even outside my floor/ceiling</label>' : '') +
      '<div class="fo-toolbar"><button class="btn btn--primary" id="ch-go">Apply</button></div><div id="ch-out"></div>');
    var chans0 = function () { return $$('[data-chk]', p).filter(function (x) { return x.checked; }).map(function (x) { return x.dataset.chk; }); }, tmr = null;
    var preview = function () {
      if (type !== 'rate') return; clearTimeout(tmr);
      tmr = setTimeout(function () {
        var v = num(val(p, 'ch-v')); if (!v || !chans0().length) { $('#ch-earn', p).innerHTML = 'Type a price to see what you keep on each channel.'; return; }
        U.api('f.cm.jobs.propose', { preview: true, manual: { villa: desk.villa, dates: dates, type: 'rate', value: v, basis: val(p, 'ch-b'), channels: chans0() } }).then(function (j) {
          if (!j.ok) { $('#ch-earn', p).textContent = j.error; return; }
          $('#ch-earn', p).innerHTML = window.FoChannelsPrices.earnTable(j.result.earn, j.result.outside); $('#ch-force-l', p).hidden = !j.result.outside.length;
        });
      }, 350);
    };
    if (type === 'rate') { $('#ch-v', p).oninput = preview; $('#ch-b', p).onchange = preview; $$('[data-chk]', p).forEach(function (c) { c.addEventListener('change', preview); }); }
    $('#ch-go', p).onclick = function () {
      var chans = $$('[data-chk]', p).filter(function (x) { return x.checked; }).map(function (x) { return x.dataset.chk; });
      if (!chans.length) return toast('Choose at least one channel.', true);
      var m = { villa: desk.villa, dates: dates, type: type, channels: chans };
      if (type === 'rate' || type === 'min_stay') { m.value = num(val(p, 'ch-v')); if (!m.value) return toast('Enter the value.', true); }
      if (type === 'rate') { m.basis = val(p, 'ch-b'); m.force = val(p, 'ch-force'); }
      save('f.cm.jobs.propose', { manual: m, approve: val(p, 'ch-ok') }).then(function (j) {
        if (!j.ok) return;
        $('#ch-out', p).innerHTML = '<p>' + j.result.created.length + ' job' + (j.result.created.length === 1 ? '' : 's') + ' created.</p>' + (j.result.errors.length ? '<ul class="fo-hint">' + j.result.errors.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul>' : '');
        desk.picked = {}; if (!j.result.errors.length) setTimeout(function () { if (p.parentNode) p.parentNode.remove(); }, 900);
      });
    };
  }

  // ------------------------------------------------------------ Jobs ------------------------------------------------------------
  var jobFilter = 'open';
  function jobs(body) {
    var all = (C().jobs || []).slice().sort(function (a, b) { return String(b.created_at) < String(a.created_at) ? -1 : 1; });
    var open = ['proposed', 'approved', 'queued', 'running', 'verifying', 'failed', 'needs_human'];
    var list = all.filter(function (j) { return jobFilter === 'all' || (jobFilter === 'open' ? open.indexOf(j.state) >= 0 : j.state === jobFilter); });
    var proposed = all.filter(function (j) { return j.state === 'proposed'; });
    body.innerHTML = '<div class="fo-toolbar">' + sel('jb-f', [['open', 'Open'], ['proposed', 'To approve'], ['needs_human', 'Needs you'], ['done', 'Done'], ['all', 'Last 14 days']], jobFilter) +
      (founder() && proposed.length ? '<button class="btn btn--primary" id="jb-all">Approve all within band (' + proposed.length + ')</button><button class="btn" id="jb-sel">Approve selected</button><button class="btn" id="jb-rej">Reject selected</button>' : '') + '</div>' +
      table(['', 'Villa', 'Channel', 'Change', 'Was', 'Nights', 'State', 'Read back', ''], list.slice(0, 300).map(function (j) {
        var ev = j.evidence_ref ? ' <a href="https://drive.google.com/file/d/' + encodeURIComponent(j.evidence_ref) + '/view" target="_blank" rel="noopener">screenshot</a>' : '';
        return [j.state === 'proposed' ? '<input type="checkbox" data-jsel="' + esc(j.job_id) + '">' : '', esc(vname(j.villa)), esc(SHORT[j.channel]),
          jobValue(j) + (j.reason === 'booking_elsewhere' ? '<br><small class="fo-hint">booked elsewhere</small>' : j.approved_by === 'auto-band' ? '<br><small class="fo-hint">auto-band</small>' : ''),
          j.old_value !== '' && j.type === 'rate' ? inr(num(j.old_value)) : '—', range(j), badge(j.state.replace('_', ' '), STATE_CLS[j.state]) + (j.error_code ? '<br><small class="fo-hint">' + esc(j.error_code) + '</small>' : ''),
          esc(j.read_back === 'dry_run' ? 'dry run' : j.read_back || '') + ev + (j.message ? '<br><small class="fo-hint">' + esc(j.message) + '</small>' : ''),
          founder() ? (['failed', 'needs_human'].indexOf(j.state) >= 0 ? '<button class="btn btn--sm" data-retry="' + esc(j.job_id) + '">Retry</button> ' : '') + (['proposed', 'approved', 'queued', 'failed', 'needs_human'].indexOf(j.state) >= 0 ? '<button class="btn btn--sm" data-cancel="' + esc(j.job_id) + '">Cancel</button>' : '') : ''];
      }), 'No jobs here.');
    $('#jb-f').onchange = function () { jobFilter = this.value; jobs(body); };
    var picked = function () { return $$('[data-jsel]', body).filter(function (x) { return x.checked; }).map(function (x) { return x.dataset.jsel; }); };
    var a = $('#jb-all'); if (a) a.onclick = function () { save('f.cm.jobs.approve', { all_within_band: true }).then(function (j) { if (j.ok) toast(j.result.approved + ' approved'); }); };
    var s = $('#jb-sel'); if (s) s.onclick = function () { var ids = picked(); if (!ids.length) return toast('Tick some jobs first.', true); save('f.cm.jobs.approve', { job_ids: ids }, 'Approved'); };
    var r = $('#jb-rej'); if (r) r.onclick = function () { var ids = picked(); if (!ids.length) return toast('Tick some jobs first.', true); save('f.cm.jobs.cancel', { job_ids: ids, reject: true }, 'Rejected'); };
    $$('[data-retry]', body).forEach(function (b) { b.onclick = function () { save('f.cm.jobs.retry', { job_id: b.dataset.retry }, 'Queued again'); }; });
    $$('[data-cancel]', body).forEach(function (b) { b.onclick = function () { save('f.cm.jobs.cancel', { job_id: b.dataset.cancel }, 'Cancelled'); }; });
  }

  // ------------------------------------------------------------ Reservations ------------------------------------------------------------
  function reservations(body) {
    var rs = (C().reservations || []).slice().sort(function (a, b) { return a.checkin < b.checkin ? -1 : 1; });
    var bk = D().bookings || [];
    body.innerHTML = '<p class="fo-hint">Read from each extranet by the agent. Only the reservation number, villa, dates, amount and status are kept (never guest names, phones or emails); each one is in your booking ledger and closes the other channels.</p>' +
      table(['Channel', 'Reservation', 'Villa', 'Stay', 'Amount', 'Status', 'Ledger'], rs.map(function (r) {
        var inLedger = bk.some(function (b) { return String(b.external_id) === String(r.reservation_id); });
        return [esc(SHORT[r.channel]), esc(r.reservation_id), esc(vname(r.villa)), dm(r.checkin) + ' → ' + dm(r.checkout), r.amount !== '' ? inr(num(r.amount)) : '—', badge(r.status, r.status === 'cancelled' ? 'fo-badge--bad' : 'fo-badge--ok'), inLedger ? '✓' : badge('check', 'fo-badge--warn')];
      }), 'No channel reservations read yet.', [4]);
  }

  // ------------------------------------------------------------ Parity ------------------------------------------------------------
  function parity(body) {
    loadDesk(body, function () {
      var p = desk.parity || [];
      body.innerHTML = '<div class="fo-toolbar">' + villaBar('pa-v') + '<span class="fo-hint">Same villa and night across channels: direct must stay the cheapest, and channels should not drift more than 15% apart.</span></div>' +
        table(['Night', 'Direct (you keep)', 'Cheapest channel', 'Dearest channel', 'Issue'], p.map(function (x) {
          return [wd(x.date) + ' ' + dm(x.date), inr(x.direct), inr(x.min) + ' ' + esc(SHORT[x.min_channel]), inr(x.max) + ' ' + esc(SHORT[x.max_channel]), badge(x.issue, 'fo-badge--warn')];
        }), 'No parity issues in the next 30 nights (or no live rates read yet).', [1, 2, 3]);
      $('#pa-v').onchange = function () { desk.villa = this.value; desk.rows = null; parity(body); };
    });
  }

  // ------------------------------------------------------------ Listings ------------------------------------------------------------
  function listings(body) {
    var ls = C().listings || [];
    body.innerHTML = (founder() ? card('Add listing links', 'paste one or many', '<div class="fo-form">' + field('Links (Airbnb, Booking.com, MakeMyTrip, Goibibo)', '<textarea id="ls-u" rows="4" placeholder="https://www.airbnb.co.in/rooms/…"></textarea>', true) +
      field('These are', sel('ls-r', [['competitor', 'Competitors (watched for prices)'], ['own', 'My own villa']], 'competitor')) + field('Villa (own listings)', sel('ls-v', [['', '—']].concat(villas()), '')) +
      field('Comp set', sel('ls-c', [['', '—'], ['2br', '2-bedroom'], ['3br', '3-bedroom'], ['hotel_2rooms', 'Hotel, 2 rooms']], '')) + field('Bedrooms', input('ls-b', '', 'number')) + field('Sleeps', input('ls-s', '', 'number')) + field('Check', sel('ls-sc', [['daily', 'Daily'], ['weekly', 'Weekly']], 'daily')) + '</div>' +
      '<div class="fo-toolbar"><button class="btn btn--primary" id="ls-go">Add</button><span class="fo-hint">Tracking parts of links are removed. The same listing is never added twice.</span></div>') : '') +
      table(['Platform', 'Name / id', 'Role', 'Villa', 'Extranet ids', 'Size', 'Status', ''], ls.map(function (l) {
        return [esc(l.platform), '<a href="' + esc(l.url_clean) + '" target="_blank" rel="noopener">' + esc(l.name || l.platform_listing_id) + '</a>', l.role === 'own' ? badge('own', 'fo-badge--gold') : 'competitor', esc(l.villa ? vname(l.villa) : '—'),
          esc([l.extranet_property_id, l.extranet_room_id].filter(Boolean).join(' / ') || '—'), esc([l.bedrooms ? l.bedrooms + ' BR' : '', l.sleeps ? 'sleeps ' + l.sleeps : ''].filter(Boolean).join(' · ') || '—'), badge(l.status, l.status === 'active' ? 'fo-badge--ok' : ''),
          founder() ? '<button class="btn btn--sm" data-ls="' + esc(l.listing_id) + '">Edit</button>' : ''];
      }), 'No listings yet. Paste your own villa links first, then competitors.');
    var go = $('#ls-go'); if (go) go.onclick = function () {
      save('f.cm.listings.add', { urls: val(body, 'ls-u'), role: val(body, 'ls-r'), villa: val(body, 'ls-v'), comp_set: val(body, 'ls-c'), bedrooms: val(body, 'ls-b'), sleeps: val(body, 'ls-s'), schedule: val(body, 'ls-sc') }).then(function (j) {
        if (j.ok) toast(j.result.added + ' added · ' + j.result.skipped + ' already known' + (j.result.rejected.length ? ' · ' + j.result.rejected.length + ' links not recognised' : ''), !!j.result.rejected.length);
      });
    };
    $$('[data-ls]', body).forEach(function (b) { b.onclick = function () { listingDrawer(ls.filter(function (l) { return l.listing_id === b.dataset.ls; })[0]); }; });
  }
  function listingDrawer(l) {
    var p = U.drawer(head('Listing', esc(l.url_clean)) + '<div class="fo-form">' + field('Name', input('le-n', l.name)) + field('Role', sel('le-r', [['competitor', 'Competitor'], ['own', 'My own villa']], l.role)) + field('Villa', sel('le-v', [['', '—']].concat(villas()), l.villa)) +
      field('Extranet property id', input('le-p', l.extranet_property_id)) + field('Extranet room id', input('le-rm', l.extranet_room_id)) + field('Bedrooms', input('le-b', l.bedrooms, 'number')) + field('Sleeps', input('le-s', l.sleeps, 'number')) +
      field('Status', sel('le-st', [['active', 'Active'], ['paused', 'Paused'], ['broken', 'Link broken']], l.status)) + '</div>' +
      '<p class="fo-hint">Extranet ids: the agent\'s discovery run lists them for you to confirm. They are kept only in your private Sheet.</p>' +
      '<div class="fo-toolbar"><button class="btn btn--primary" id="le-go">Save</button><button class="btn btn--danger" id="le-del">Remove</button></div>');
    $('#le-go', p).onclick = function () { save('f.cm.listings.update', { listing: { listing_id: l.listing_id, name: val(p, 'le-n'), role: val(p, 'le-r'), villa: val(p, 'le-v'), extranet_property_id: val(p, 'le-p'), extranet_room_id: val(p, 'le-rm'), bedrooms: val(p, 'le-b'), sleeps: val(p, 'le-s'), status: val(p, 'le-st') } }, 'Saved').then(function (j) { if (j.ok) p.parentNode.remove(); }); };
    $('#le-del', p).onclick = function () { if (confirm('Remove this listing?')) save('f.cm.listings.delete', { listing_id: l.listing_id }, 'Removed').then(function (j) { if (j.ok) p.parentNode.remove(); }); };
  }

  // ------------------------------------------------------------ Settings ------------------------------------------------------------
  function settings(body) {
    var c = C(), f = founder();
    body.innerHTML = window.FoChannelsCal.inventoryCard() + card('Channels', 'mode, dry-run, commission', table(['Channel', 'On', 'Mode', 'Dry-run', 'Commission %', 'Channel markup %', ''], CH.map(function (ch) {
      var s = c.settings[ch] || {};
      return ['<b>' + esc(NAMES[ch]) + '</b>', '<input type="checkbox" data-on="' + ch + '"' + (s.enabled ? ' checked' : '') + (f ? '' : ' disabled') + '>', sel('md-' + ch, MODES, String(s.mode || 0)),
        '<input type="checkbox" data-dry="' + ch + '"' + (s.dryRun ? ' checked' : '') + (f ? '' : ' disabled') + '>' ,
        input('cp-' + ch, Math.round((s.commission || 0) * 100), 'number', ' min="0" max="50" style="width:70px"'), input('mk-' + ch, Math.round((s.markup || 0) * 100), 'number', ' min="-30" max="30" style="width:70px"'),
        f ? '<button class="btn btn--sm" data-save="' + ch + '">Save</button>' : ''];
    })) + '<p class="fo-hint"><b>Observe</b>: the agent only reads. <b>Propose</b>: price changes wait for your tap. <b>Auto-band</b>: changes inside your floor and ceiling, within 10% of the last price, at most once a day per night and never within a day of a booking go automatically. Dry-run: the agent fills the form and takes a screenshot but does not save. It stays on until you turn it off.</p>') +
      (!c.heartbeat ? card('Agent machine', 'set up later', '<p>The channel agent changes prices for you automatically. It needs a small always-on computer: free on Oracle Cloud (needs a card check, never charged) plus the free Tailscale app for a private remote screen on your phone. Until then <b>Phone assist</b> (Today tab) and the calendar feeds keep every channel right.</p>' +
        '<ol class="fo-steps"><li><a href="https://signup.cloud.oracle.com/" target="_blank" rel="noopener">Create the Oracle Cloud Free Tier account</a> (region India South or India West)</li><li><a href="https://login.tailscale.com/start" target="_blank" rel="noopener">Create a Tailscale account</a> and install the Tailscale app on your phone</li><li>Tell Claude in the console: it creates the machine settings, installs the agent and walks you through signing in to each extranet once.</li></ol>') : '') +
      card('Channel agent', c.heartbeat ? 'last seen ' + when(c.heartbeat.at) : 'not connected', '<p>' + (c.agent_key ? 'An agent key is active.' : 'No agent key yet.') + ' The key lets the agent pull jobs and report what it reads; it cannot see guests or bookings. It is shown once: put it in the agent machine\'s .env file, never in a repository.</p>' +
        (f ? '<div class="fo-toolbar"><button class="btn btn--primary" id="ag-new">' + (c.agent_key ? 'Replace the agent key' : 'Create the agent key') + '</button>' + (c.agent_key ? '<button class="btn btn--danger" id="ag-rev">Revoke</button>' : '') + '</div><div id="ag-out"></div>' : '')) +
      (f ? card('Sign-in link', 'for session alerts', '<p>When a channel asks for a new sign-in, the email and the Today tab show this link to the agent machine\'s screen.</p>' + input('cm-signin', c.signin_url || '', 'url', ' style="width:100%" placeholder="http://agent-machine:6080/vnc.html"') + '<div class="fo-toolbar"><button class="btn" id="cm-signin-save">Save link</button></div>') : '') +
      (f ? card('AP Apeiron copy', (c.cloud && c.cloud.set ? 'key saved ' + when(c.cloud.saved_at) : 'off'), '<p>Copies your ledger each night to AP Apeiron, without guest names, phones, emails or notes. Paste the Supabase secret key here. It is stored and never shown again.</p>' +
        (c.cloud && c.cloud.last ? '<p class="fo-hint">Last run ' + when(c.cloud.last.at) + ': ' + esc(c.cloud.last.status) + ' · ' + esc(c.cloud.last.detail) + '</p>' : '') +
        '<input id="cl-key" type="password" autocomplete="new-password" aria-label="Supabase secret key" placeholder="sb_secret_…" style="width:100%"><div class="fo-toolbar"><button class="btn btn--primary" id="cl-save">Save key</button>' + (c.cloud && c.cloud.set ? '<button class="btn" id="cl-run">Run now</button><button class="btn btn--danger" id="cl-del">Remove key</button>' : '') + '</div>') : '') +
      card('Calendar feeds (iCal)', 'safety net', '<p>Import these into Airbnb (Calendar → Availability → Connect calendars) and Booking.com (Rates & availability → Sync calendars). Even when the agent is offline, nights booked anywhere stay closed there. Busy dates only, no guest data.</p>' +
        (Object.keys(c.ical || {}).length ? table(['Villa', 'Feed link'], Object.keys(c.ical).map(function (v) { return [esc(vname(v)), '<input readonly value="' + esc(c.ical[v]) + '" class="cm-copy" style="width:100%">']; })) : '') +
        (f ? '<div class="fo-toolbar"><button class="btn" id="ic-new">' + (Object.keys(c.ical || {}).length ? 'New links (old ones stop working)' : 'Create feed links') + '</button></div>' : ''));
    window.FoChannelsCal.wireInventory(body);
    $$('.cm-copy', body).forEach(function (x) { x.onfocus = function () { x.select(); }; });
    $$('[data-save]', body).forEach(function (b) {
      b.onclick = function () {
        var ch = b.dataset.save;
        save('f.cm.settings.set', { settings: { channel: ch, enabled: $('[data-on="' + ch + '"]', body).checked, mode: num(val(body, 'md-' + ch)), dry_run: $('[data-dry="' + ch + '"]', body).checked, commission_pct: num(val(body, 'cp-' + ch)), markup_pct: num(val(body, 'mk-' + ch)) } }, NAMES[ch] + ' saved');
      };
    });
    var an = $('#ag-new'); if (an) an.onclick = function () {
      if (c.agent_key && !confirm('Replace the agent key? The agent stops until you put the new key on it.')) return;
      U.api('f.cm.agent.key', {}).then(function (j) { if (!j.ok) return toast(j.error, true); $('#ag-out', body).innerHTML = '<div class="fo-alert"><b>Copy this now (shown once):</b><br><input readonly value="' + esc(j.key) + '" class="cm-copy" style="width:100%"><br><small>' + esc(j.note) + '</small></div>'; var k = $('#ag-out .cm-copy', body); k.focus(); k.select(); });
    };
    var ar = $('#ag-rev'); if (ar) ar.onclick = function () { if (confirm('Revoke the agent key? The agent stops at once.')) save('f.cm.agent.revoke', {}, 'Agent key revoked'); };
    var cs = $('#cl-save'); if (cs) cs.onclick = function () { var k = $('#cl-key'); save('f.cloud.save', { key: k.value }, 'Key saved'); };
    var cr = $('#cl-run'); if (cr) cr.onclick = function () { cr.disabled = true; toast('Copying, about a minute…'); U.api('f.cloud.run', {}).then(function (j) { toast(j.ok ? String(j.detail).slice(0, 90) : j.error, !j.ok); return U.load(true); }); };
    var cd = $('#cl-del'); if (cd) cd.onclick = function () { if (confirm('Remove the key? The nightly copy stops.')) save('f.cloud.clear', {}, 'Key removed'); };
    var si = $('#cm-signin-save'); if (si) si.onclick = function () { save('f.cm.signin.set', { url: val(body, 'cm-signin') }, 'Sign-in link saved'); };
    var ic = $('#ic-new'); if (ic) ic.onclick = function () { save('f.cm.ical.token', {}, 'Feed links ready'); };
  }

  U.VIEWS.channels = view;
  window.FoChannels = { view: view };
})();
