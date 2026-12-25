/**
 * AP Villas Founder OS · Cameras (back end: docs/founder-os/FoCameras.gs; player: /assets/js/cam-player.js).
 * Live view of the property's EZVIZ cameras for the founder and Founder OS managers. The founder names each camera, links it to a
 * villa (or none = common area) and decides which ones the staff manager sees in the staff app. Nothing is recorded or stored.
 */
(function () {
  'use strict';
  var U = window.FoUI, S = U.S;
  var esc = U.esc, $ = U.$, $$ = U.$$, toast = U.toast;
  var X = { data: null, at: 0, thumbs: {} };
  function founder() { return S.user && S.user.role === 'founder'; }
  function canWatch() { return S.user && (S.user.role === 'founder' || S.user.role === 'manager'); }
  function card(title, sub, body, tools) { return '<div class="fo-card"><h3>' + esc(title) + (sub ? ' <small>' + esc(sub) + '</small>' : '') + (tools ? '<span class="fo-card__tools">' + tools + '</span>' : '') + '</h3>' + body + '</div>'; }
  function badge(t, cls) { return '<span class="fo-badge' + (cls ? ' ' + cls : '') + '">' + esc(t) + '</span>'; }
  function fetchList(fresh) {
    return U.api('f.cam.list', { fresh: !!fresh }).then(function (j) {
      if (!j.ok) throw new Error(j.error === 'Unknown action.' ? 'Cameras need the Founder OS server update: add FoCameras.gs (and FoStaffManager.gs), update FoCore.gs, then deploy a new version.' : j.error);
      X.data = j; X.at = Date.now(); return j;
    });
  }
  var CSS_DONE = false;
  function css() {
    if (CSS_DONE) return; CSS_DONE = true;
    var s = document.createElement('style');
    s.textContent = '.fc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}' +
      '.fc-cam{position:relative;display:flex;flex-direction:column;border-radius:16px;overflow:hidden;border:1px solid var(--line);background:var(--card);box-shadow:var(--shadow);text-align:left;font:inherit;color:inherit;cursor:pointer;padding:0;transition:transform .25s,box-shadow .25s,border-color .25s}' +
      '.fc-cam:hover,.fc-cam:focus-visible{transform:translateY(-3px);border-color:#B88A2C;box-shadow:0 16px 40px rgba(31,77,58,.18);outline:none}' +
      '.fc-shot{position:relative;aspect-ratio:16/9;background:radial-gradient(120% 120% at 30% 20%,#1F4D3A,#0E2618);display:grid;place-items:center;color:#DCBE7B}' +
      '.fc-shot img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.fc-shot svg{width:44px;height:44px;fill:none;stroke:currentColor;stroke-width:1.6;opacity:.8}' +
      '.fc-play{position:absolute;width:54px;height:54px;border-radius:50%;background:rgba(250,246,238,.92);display:grid;place-items:center;box-shadow:0 8px 24px rgba(0,0,0,.3);transition:transform .25s}.fc-cam:hover .fc-play{transform:scale(1.1)}' +
      '.fc-play i{display:block;width:0;height:0;border-left:16px solid #12301F;border-top:10px solid transparent;border-bottom:10px solid transparent;margin-left:4px}' +
      '.fc-dot{position:absolute;top:10px;left:10px;font-size:12px;font-weight:600;border-radius:999px;padding:3px 9px;background:rgba(14,38,24,.75);color:#FAF6EE;display:flex;gap:6px;align-items:center}.fc-dot i{width:8px;height:8px;border-radius:50%;background:#3FBF7F}.fc-dot.off i{background:#B23B23}' +
      '.fc-meta{padding:12px 14px}.fc-meta b{display:block;font-size:15px}.fc-meta small{color:var(--muted)}' +
      '.fc-keys{margin-top:12px}.fc-keys summary{cursor:pointer;margin-bottom:8px}.fc-steps{margin:8px 0 0 18px;line-height:1.7}.fc-steps code{background:var(--soft,#f3efe6);padding:1px 6px;border-radius:6px}' +
      '@media (prefers-reduced-motion:reduce){.fc-cam,.fc-play{transition:none}}';
    document.head.appendChild(s);
  }
  var CAM_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8a2 2 0 0 1 2-2h2l1.5-2h7L17 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"/></svg>';

  function view(page) {
    css();
    if (!canWatch()) { page.innerHTML = U.hello('Cameras', 'Live view') + '<div class="fo-card"><b>Your role cannot watch the cameras.</b><p class="fo-hint">Ask the founder to make you a manager in Settings.</p></div>'; return; }
    var T = U.tabs('cameras', [['live', 'Live view'], ['incidents', 'Incidents'], ['recordings', 'Recordings'], ['events', 'Events & AI'], ['insights', 'Insights & search'], ['zones', 'Zones']].concat(founder() ? [['setup', 'Names, AI & alerts']] : []));
    page.innerHTML = U.hello('Cameras', 'EZVIZ cameras across the property · live view and memory-card recordings') + T.html + '<div id="fc"><div class="fo-loading"><div class="fo-spin"></div></div></div>';
    U.wireTabs(page, 'cameras');
    var box = $('#fc', page);
    var CI = window.FoCamIntel;
    fetchList(false).then(function (d) {
      if (CI && d.ready && (T.cur === 'incidents' || T.cur === 'insights' || T.cur === 'zones' || (T.cur === 'recordings' && CI.recordings))) return CI[T.cur](box, d, watch);
      (T.cur === 'setup' && founder() ? vSetup : T.cur === 'events' ? vEvents : vLive)(box, d);
    }, function (e) { box.innerHTML = '<div class="fo-card"><b>Could not load the cameras.</b><p class="fo-hint">' + esc(e.message) + '</p></div>'; });
  }
  function notReady(d) {
    return card('Connect your EZVIZ cameras', 'one-time setup, about 10 minutes', '<p>' + esc(d.error || 'Cameras are not connected yet.') + '</p>' + steps());
  }
  function steps() {
    return '<ol class="fc-steps">' +
      '<li>On a computer, open the EZVIZ Open Platform for India, <a href="https://iindiaopen.ezviz.com" target="_blank" rel="noopener">iindiaopen.ezviz.com</a>, and sign in with the <b>same EZVIZ account</b> your cameras are on in the EZVIZ app.</li>' +
      '<li>Console → Account Settings → <b>Appkey management</b>: copy the <b>AppKey</b>, then press Check and copy the <b>Secret</b>.</li>' +
      '<li>Paste both under <b>Names, AI & alerts → Connect EZVIZ</b> here and press Save and test. Never send them in chat or email.</li>' +
      '<li>In the EZVIZ app, for each camera: Settings → <b>Video encryption</b> (Image encryption) → off. The web player cannot show encrypted video.</li>' +
      '<li>For events and alerts: in the EZVIZ app, turn on <b>Motion detection</b> (and <b>Human detection</b> where your model has it) for each camera.</li>' +
      '<li>Come back here, open <b>Names, AI & alerts</b> and press <b>Test connection</b>.</li></ol>';
  }
  function vLive(box, d) {
    if (!d.ready || (d.error && !d.cameras.length)) { box.innerHTML = notReady(d); return; }
    var on = d.cameras.filter(function (c) { return !c.hidden; });
    var groups = {}; on.forEach(function (c) { var k = c.villa_name || 'Common areas'; (groups[k] = groups[k] || []).push(c); });
    box.innerHTML = '<div class="fo-toolbar" style="margin-bottom:12px"><button class="btn" id="fc-snaps">Show a still from every camera</button><button class="btn" id="fc-ref">Refresh list</button><span class="fo-hint">' + on.length + ' camera' + (on.length === 1 ? '' : 's') + ' · ' + on.filter(function (c) { return c.online; }).length + ' online · every view is written in the Audit log</span></div>' +
      (on.length ? Object.keys(groups).map(function (g) { return '<h3 style="margin:16px 0 10px">' + esc(g) + '</h3><div class="fc-grid">' + groups[g].map(tile).join('') + '</div>'; }).join('') : '<div class="fo-empty">No cameras to show. Check Names & who sees them.</div>');
    $$('[data-cam]', box).forEach(function (b) { b.onclick = function () { watch(d.cameras.filter(function (c) { return c.id === b.dataset.cam; })[0]); }; });
    $('#fc-ref', box).onclick = function () { this.disabled = true; fetchList(true).then(function (j) { vLive(box, j); }); };
    $('#fc-snaps', box).onclick = function () {
      var btn = this; btn.disabled = true; var list = on.filter(function (c) { return c.online && !c.encrypted; }), i = 0;
      (function next() {
        if (i >= list.length) { btn.disabled = false; return; }
        var c = list[i++], el = $('[data-cam="' + c.id + '"] .fc-shot', box);
        U.api('f.cam.snap', { id: c.id }).then(function (j) { if (j.ok && j.image && el) { X.thumbs[c.id] = j.image; paintThumb(el, j.image); } next(); }, next);
      })();
    };
  }
  function paintThumb(el, src) { var im = el.querySelector('img') || document.createElement('img'); im.alt = ''; im.src = src; el.insertBefore(im, el.firstChild); }
  function tile(c) {
    return '<button class="fc-cam" data-cam="' + esc(c.id) + '" type="button"><span class="fc-shot">' + (X.thumbs[c.id] ? '<img alt="" src="' + X.thumbs[c.id] + '">' : CAM_SVG) +
      '<span class="fc-dot' + (c.online ? '' : ' off') + '"><i></i>' + (c.online ? 'Online' : 'Offline') + '</span>' + (c.online ? '<span class="fc-play"><i></i></span>' : '') + '</span>' +
      '<span class="fc-meta"><b>' + esc(c.name) + '</b><small>' + esc(c.villa_name || 'Common area') + (c.encrypted ? ' · encryption on' : '') + (founder() && c.manager ? ' · manager sees it' : '') + '</small></span></button>';
  }
  function watch(c) {
    if (!c) return;
    var ok = c.online && !c.encrypted;
    window.ApCam.open({ title: c.name, sub: (c.villa_name || 'Common area') + ' · live', stills: !!c.stills,
      live: function (hd) { return U.api('f.cam.live', { id: c.id, hd: hd }); },
      snap: function () { return U.api('f.cam.snap', { id: c.id }); },
      ptz: ok ? function (dir) { return U.api('f.cam.ptz', { id: c.id, dir: dir }); } : null,
      ai: ok ? function () { return U.api('f.cam.ai.now', { id: c.id }).then(function (j) { return j.ok === false ? j : { ok: true, note: { scene: j.note.scene_en, people: j.note.people, vehicles: j.note.vehicles, gate: j.note.gate, concerns: (j.note.concerns || []).map(function (x) { return { text: x.en, severity: x.severity }; }) } }; }); } : null });
  }
  function vSetup(box, d) {
    var villas = d.villas || [];
    var rows = (d.cameras || []).map(function (c) {
      return '<tr data-row="' + esc(c.id) + '"><td><input data-f="name" maxlength="60" value="' + esc(c.name) + '" style="min-width:150px"><br><small class="fo-hint">EZVIZ: ' + esc(c.ez_name) + ' · ' + esc(c.serial) + (c.channel > 1 ? ' ch ' + c.channel : '') + '</small></td>' +
        '<td><select data-f="villa"><option value="">Common area</option>' + villas.map(function (v) { return '<option value="' + esc(v.id) + '"' + (c.villa === v.id ? ' selected' : '') + '>' + esc(v.name) + '</option>'; }).join('') + '</select></td>' +
        '<td><label><input type="checkbox" data-f="manager"' + (c.manager ? ' checked' : '') + '> Chief Surveillance Officer can see</label></td>' +
        '<td><label><input type="checkbox" data-f="ai"' + (c.ai ? ' checked' : '') + '> AI look</label><br><label><input type="checkbox" data-f="night"' + (c.night ? ' checked' : '') + '> Night alerts</label><br><label title="For a camera that sends H.265 video, which browsers cannot play: shows a fresh photo every few seconds instead"><input type="checkbox" data-f="stills"' + (c.stills ? ' checked' : '') + '> Photo view (H.265)</label></td>' +
        '<td><label><input type="checkbox" data-f="hidden"' + (c.hidden ? ' checked' : '') + '> Hide</label></td>' +
        '<td><input data-f="order" type="number" min="0" max="999" style="width:70px" value="' + esc(c.order >= 100 ? '' : c.order) + '"></td>' +
        '<td>' + (c.online ? badge('online', 'fo-badge--ok') : badge('offline', 'fo-badge--bad')) + (c.encrypted ? ' ' + badge('encryption on', 'fo-badge--warn') : '') + '</td></tr>';
    }).join('');
    box.innerHTML = card('Connection', '', '<div class="fo-toolbar"><button class="btn btn--primary" id="fc-test">Test connection</button><span class="fo-hint" id="fc-tmsg">' + (d.ready ? 'EZVIZ keys are saved.' : 'No EZVIZ keys yet.') + '</span></div>' + (d.ready ? '' : steps()) + keysForm(d.ready)) +
      card('Cameras', 'name each camera, link it to a villa, and choose what the Chief Surveillance Officer sees', d.cameras && d.cameras.length ?
        '<div class="fo-tablewrap"><table class="fo-table"><thead><tr><th>Name</th><th>Villa</th><th>Chief Surveillance Officer</th><th>Watching</th><th>Founder OS</th><th>Order</th><th>Status</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<div class="fo-toolbar"><button class="btn btn--primary" id="fc-save">Save</button></div>' +
        '<p class="fo-hint">The Chief Surveillance Officer sees only cameras you tick here, and only in the villas their login may see (People & HR → Staff app → Logins). A camera with no villa counts as a common area. Keep cameras out of guest rooms and bathrooms, and tell guests where cameras are.</p>'
        : '<div class="fo-empty">' + esc(d.error || 'No cameras found yet. Test the connection first.') + '</div>') +
      '<div id="fc-watch"><div class="fo-loading"><div class="fo-spin"></div></div></div><div id="fc-intel"></div><div id="fc-backup"></div>';
    U.api('f.cam.log', { days: 1 }).then(function (j) { var w = $('#fc-watch', box); if (w && j.ok) watchCard(w, j.watch); else if (w) w.innerHTML = ''; });
    if (window.FoCamIntel) { window.FoCamIntel.settings($('#fc-intel', box)); if (window.FoCamIntel.backup) window.FoCamIntel.backup($('#fc-backup', box)); }
    $('#fc-test', box).onclick = function () {
      var b = this, m = $('#fc-tmsg', box); b.disabled = true; m.textContent = 'Testing…';
      U.api('f.cam.test', {}).then(function (j) { b.disabled = false; if (!j.ok) { m.textContent = j.error; return; } m.textContent = 'Connected (' + j.region + '): ' + j.cameras + ' camera' + (j.cameras === 1 ? '' : 's') + ' found.' + (j.error ? ' ' + j.error : ''); fetchList(true).then(function (x) { vSetup(box, x); $('#fc-tmsg', box).textContent = m.textContent; }); });
    };
    wireKeys(box);
    var sv = $('#fc-save', box); if (sv) sv.onclick = function () {
      var out = {}; $$('[data-row]', box).forEach(function (r) { var g = function (f) { return $('[data-f=' + f + ']', r); }; out[r.dataset.row] = { name: g('name').value, villa: g('villa').value, manager: g('manager').checked, ai: g('ai').checked, night: g('night').checked, stills: g('stills').checked, hidden: g('hidden').checked, order: g('order').value === '' ? 100 : Number(g('order').value) }; });
      sv.disabled = true; U.api('f.cam.save', { cameras: out }).then(function (j) { sv.disabled = false; if (!j.ok) return toast(j.error, true); toast('Saved'); fetchList(true).then(function (x) { vSetup(box, x); }); });
    };
  }

  /** Founder pastes the EZVIZ AppKey / AppSecret once; they are stored on the server only and never shown again. */
  function keysForm(ready) {
    var regions = [['india', 'India (iindiaopen.ezviz.com)'], ['singapore', 'Singapore'], ['europe', 'Europe'], ['north_america', 'North America'], ['south_america', 'South America']];
    return '<details class="fc-keys"' + (ready ? '' : ' open') + '><summary><b>' + (ready ? 'Change EZVIZ keys' : 'Connect EZVIZ') + '</b></summary><div class="fo-form">' +
      '<label class="fo-field">AppKey<input id="fk-key" type="password" autocomplete="off" spellcheck="false" maxlength="64"></label>' +
      '<label class="fo-field">AppSecret<input id="fk-sec" type="password" autocomplete="off" spellcheck="false" maxlength="64"></label>' +
      '<label class="fo-field">EZVIZ region' + U.sel('fk-reg', regions, 'india') + '</label></div>' +
      '<div class="fo-toolbar"><button class="btn btn--primary" id="fk-save">Save and test</button>' + (ready ? '<button class="btn" id="fk-del">Remove keys</button>' : '') + '<span class="fo-hint" id="fk-msg">Saved only on your Founder OS server, never shown again.</span></div></details>';
  }
  function wireKeys(box) {
    var s = $('#fk-save', box), m = $('#fk-msg', box), del = $('#fk-del', box);
    if (s) s.onclick = function () {
      var k = $('#fk-key', box), sec = $('#fk-sec', box); s.disabled = true; m.textContent = 'Saving and testing…';
      U.api('f.cam.keys', { app_key: k.value, app_secret: sec.value, region: $('#fk-reg', box).value }).then(function (j) {
        s.disabled = false;
        if (!j.ok) { m.textContent = j.error; if (j.saved) { k.value = ''; sec.value = ''; } return; }
        k.value = ''; sec.value = '';
        var msg = 'Connected (' + j.region + '): ' + j.cameras + ' camera' + (j.cameras === 1 ? '' : 's') + ' found.' + (j.error ? ' ' + j.error : '');
        fetchList(true).then(function (x) { vSetup(box, x); $('#fc-tmsg', box).textContent = msg; });
      }, function (e) { s.disabled = false; m.textContent = e.message; });
    };
    if (del) del.onclick = function () { if (!confirm('Remove the EZVIZ keys? The cameras stop working in Founder OS until you add them again.')) return; del.disabled = true; U.api('f.cam.keys', { remove: true }).then(function () { fetchList(true).then(function (x) { vSetup(box, x); }); }); };
  }

  /** Founder: when the AI looks, when the morning update comes, what counts as night. */
  function watchCard(w, x) {
    var hrs = []; for (var h = 0; h < 24; h++) hrs.push([String(h), (h % 12 || 12) + (h < 12 ? ' AM' : ' PM')]);
    w.innerHTML = card('Watching & notifications', 'checked every hour; no paid EZVIZ service needed', '<div class="fo-form">' +
      '<label class="fo-field">Watching' + U.sel('fw-on', [['on', 'On'], ['off', 'Off']], x.on) + '</label>' +
      '<label class="fo-field">Emails (offline cameras, movement at night, AI concerns, morning update)' + U.sel('fw-al', [['on', 'On'], ['off', 'Off (still saved under Events & AI)']], x.alerts) + '</label>' +
      '<label class="fo-field">Short alert emails to the Chief Surveillance Officer' + U.sel('fw-tm', [['off', 'Off'], ['on', 'On (offline, night movement, urgent AI concerns)']], x.team || 'off') + '</label>' +
      '<label class="fo-field">AI look at these hours (IST, comma between)<input id="fw-ai" value="' + esc(x.ai_hours.join(', ')) + '" placeholder="7, 13, 19, 22"></label>' +
      '<label class="fo-field">Morning property update' + U.sel('fw-br', hrs, String(x.brief_hour)) + '</label>' +
      '<label class="fo-field">Night starts' + U.sel('fw-nf', hrs, String(x.night_from)) + '</label><label class="fo-field">Night ends' + U.sel('fw-nt', hrs, String(x.night_to)) + '</label></div>' +
      '<div class="fo-toolbar"><button class="btn btn--primary" id="fw-save">Save</button></div>' +
      '<p class="fo-hint">AI look: at each hour above, a still from every camera marked "AI look" is checked by the same free Gemini / Groq key as the cleaning photos (gate open, water, smoke, mess, lights left on, view blocked). It counts people but never identifies anyone. Night alerts: movement the camera itself detects at night, on cameras marked "Night alerts". The full emails come only to you. When you turn on the Chief Surveillance Officer emails, each login with that role and an email gets a short Hindi + English line for the cameras it can see, and nothing else.</p>');
    $('#fw-save', w).onclick = function () {
      U.api('f.cam.watch.save', { watch: { on: $('#fw-on', w).value, alerts: $('#fw-al', w).value, team: $('#fw-tm', w).value, ai_hours: $('#fw-ai', w).value, brief_hour: $('#fw-br', w).value, night_from: $('#fw-nf', w).value, night_to: $('#fw-nt', w).value } })
        .then(function (j) { if (!j.ok) return toast(j.error, true); toast('Saved'); watchCard(w, j.watch); });
    };
  }
  var KIND = { motion: ['Movement', ''], ai: ['AI look', 'fo-badge--gold'], offline: ['Offline', 'fo-badge--bad'], online: ['Back online', 'fo-badge--ok'], report: ['Reported', 'fo-badge--warn'], zone: ['Zone count', 'fo-badge--gold'], health: ['Camera check', 'fo-badge--warn'] };
  /** Events & AI: what the cameras detected and what the AI saw, newest first. */
  function vEvents(box, d) {
    if (!d.ready) { box.innerHTML = notReady(d); return; }
    box.innerHTML = '<div class="fo-loading"><div class="fo-spin"></div></div>';
    U.api('f.cam.log', { days: 7 }).then(function (j) {
      if (!j.ok) { box.innerHTML = '<div class="fo-card">' + esc(j.error) + '</div>'; return; }
      var log = j.log || [], today = U.today(), t24 = log.filter(function (x) { return Date.now() - Date.parse(x.ts) < 864e5; });
      var cams = (d.cameras || []).filter(function (c) { return c.online && !c.hidden; });
      var sm = j.summary || { movement: t24.filter(function (x) { return x.kind === 'motion'; }).length, night: t24.filter(function (x) { return x.kind === 'motion' && x.severity !== 'low'; }).length, concerns: t24.filter(function (x) { return x.kind === 'ai' && x.severity !== 'low'; }).length, unchecked: 0, online: (d.cameras || []).filter(function (c) { return c.online && !c.hidden; }).length, cameras: (d.cameras || []).filter(function (c) { return !c.hidden; }).length };
      box.innerHTML = '<div class="fo-grid fo-grid--kpi">' + [['Movement, 24 h', sm.movement], ['At night, 24 h', sm.night], ['Concerns, 24 h', sm.concerns], ['Not checked yet', sm.unchecked], ['Cameras online', sm.online + ' of ' + sm.cameras]]
        .map(function (k) { return '<div class="fo-card"><div class="fo-kpi__label">' + esc(k[0]) + '</div><div class="fo-kpi__value">' + esc(k[1]) + '</div></div>'; }).join('') + '</div>' +
        '<div class="fo-toolbar" style="margin:12px 0"><select id="fe-cam">' + cams.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>'; }).join('') + '</select><button class="btn" id="fe-ai"' + (cams.length ? '' : ' disabled') + '>AI look now</button><span class="fo-hint" id="fe-msg">Events come from the cameras\' own motion / person detection, checked every hour.</span></div>' +
        card('Last 7 days', 'newest first', log.length ? '<div class="fo-tablewrap"><table class="fo-table"><thead><tr><th>When</th><th>Camera</th><th>What</th><th>Checked</th><th></th></tr></thead><tbody>' + log.slice(0, 300).map(function (x) {
          var k = KIND[x.kind] || [x.kind, '']; return '<tr><td>' + esc(U.when(x.ts)) + '</td><td><b>' + esc(x.cam_name) + '</b></td><td>' + badge(k[0], x.severity === 'high' ? 'fo-badge--bad' : x.severity === 'medium' ? 'fo-badge--warn' : k[1]) + ' ' + esc(x.text_en) + (x.people && x.people !== '0' ? ' <span class="fo-hint">· ' + esc(x.people) + ' people</span>' : '') + '</td><td>' + (x.ack_at ? '<span class="fo-hint">✓ ' + esc(x.ack_by) + ' · ' + esc(U.when(x.ack_at)) + (x.ack_note ? '<br>' + esc(x.ack_note) : '') + '</span>' : x.severity !== 'low' && x.kind !== 'online' && x.log_id ? '<button class="btn btn--sm" data-ack="' + esc(x.log_id) + '">Mark checked</button>' : '') + '</td><td>' + (x.cam_id ? '<button class="btn btn--sm" data-live="' + esc(x.cam_id) + '">Live</button>' : '') + (x.kind === 'motion' && window.FoCamIntel ? ' <button class="btn btn--sm" data-rec="' + esc(x.cam_id) + '" data-at="' + esc(x.ts) + '" title="Needs a memory card or EZVIZ cloud recording">Recording</button>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="fo-empty">Nothing yet. Events appear after the first hourly check once the keys are in and motion detection is on in the EZVIZ app.</div>');
      $$('[data-live]', box).forEach(function (b) { b.onclick = function () { watch((d.cameras || []).filter(function (c) { return c.id === b.dataset.live; })[0]); }; });
      $$('[data-rec]', box).forEach(function (b) { b.onclick = function () { var c = (d.cameras || []).filter(function (x) { return x.id === b.dataset.rec; })[0]; window.FoCamIntel.recording(c ? c.name : 'Camera', function () { return U.api('f.ci.rec', { id: b.dataset.rec, at: b.dataset.at }); }); }; });
      $$('[data-ack]', box).forEach(function (b) { b.onclick = function () { b.disabled = true; U.api('f.cam.ack', { log_id: b.dataset.ack, note: '' }).then(function (r) { if (!r.ok) { b.disabled = false; return toast(r.error, true); } toast('Marked checked'); vEvents(box, d); }); }; });
      var ai = $('#fe-ai', box); if (ai) ai.onclick = function () { ai.disabled = true; var m = $('#fe-msg', box); m.textContent = 'Taking a still and asking the AI…';
        U.api('f.cam.ai.now', { id: $('#fe-cam', box).value }).then(function (r) { ai.disabled = false; if (!r.ok) { m.textContent = r.error; return; } m.textContent = r.note.scene_en + (r.note.concerns.length ? ' · ' + r.note.concerns.map(function (c) { return c.en; }).join(' · ') : ' · nothing needs attention'); vEvents(box, d); }); };
    });
  }

  // under "Today", after the Operations Center
  var at = -1; U.MODULES.forEach(function (m, i) { if (m.id === 'ops') at = i; });
  if (!U.MODULES.some(function (m) { return m.id === 'cameras'; })) U.MODULES.splice(at + 1, 0, { id: 'cameras', label: 'Cameras', ic: 'cam' });
  U.VIEWS.cameras = view;
})();
