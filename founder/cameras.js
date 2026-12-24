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
      '.fc-steps{margin:8px 0 0 18px;line-height:1.7}.fc-steps code{background:var(--soft,#f3efe6);padding:1px 6px;border-radius:6px}' +
      '@media (prefers-reduced-motion:reduce){.fc-cam,.fc-play{transition:none}}';
    document.head.appendChild(s);
  }
  var CAM_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8a2 2 0 0 1 2-2h2l1.5-2h7L17 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"/></svg>';

  function view(page) {
    css();
    if (!canWatch()) { page.innerHTML = U.hello('Cameras', 'Live view') + '<div class="fo-card"><b>Your role cannot watch the cameras.</b><p class="fo-hint">Ask the founder to make you a manager in Settings.</p></div>'; return; }
    var T = U.tabs('cameras', founder() ? [['live', 'Live view'], ['setup', 'Names & who sees them']] : [['live', 'Live view']]);
    page.innerHTML = U.hello('Cameras', 'EZVIZ cameras across the property · live, nothing is recorded here') + T.html + '<div id="fc"><div class="fo-loading"><div class="fo-spin"></div></div></div>';
    U.wireTabs(page, 'cameras');
    var box = $('#fc', page);
    fetchList(false).then(function (d) { (T.cur === 'setup' && founder() ? vSetup : vLive)(box, d); }, function (e) { box.innerHTML = '<div class="fo-card"><b>Could not load the cameras.</b><p class="fo-hint">' + esc(e.message) + '</p></div>'; });
  }
  function notReady(d) {
    return card('Connect your EZVIZ cameras', 'one-time setup, about 10 minutes', '<p>' + esc(d.error || 'Cameras are not connected yet.') + '</p>' + steps());
  }
  function steps() {
    return '<ol class="fc-steps">' +
      '<li>On a computer, open <a href="https://open.ezvizlife.com" target="_blank" rel="noopener">open.ezvizlife.com</a> and sign in with the <b>same EZVIZ account</b> your cameras are on in the EZVIZ app.</li>' +
      '<li>Open the developer console, create an application, and copy its <b>AppKey</b> and <b>AppSecret</b>.</li>' +
      '<li>Apps Script (Founder OS project) → Project Settings → Script properties: add <code>EZVIZ_APP_KEY</code> and <code>EZVIZ_APP_SECRET</code> with those values. Type them there yourself; never send them in chat or email.</li>' +
      '<li>In the EZVIZ app, for each camera: Settings → <b>Video encryption</b> (Image encryption) → off. The web player cannot show encrypted video.</li>' +
      '<li>Come back here, open <b>Names & who sees them</b> and press <b>Test connection</b>.</li></ol>';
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
    window.ApCam.open({ title: c.name, sub: (c.villa_name || 'Common area') + ' · live',
      live: function (hd) { return U.api('f.cam.live', { id: c.id, hd: hd }); },
      snap: function () { return U.api('f.cam.snap', { id: c.id }); } });
  }
  function vSetup(box, d) {
    var villas = d.villas || [];
    var rows = (d.cameras || []).map(function (c) {
      return '<tr data-row="' + esc(c.id) + '"><td><input data-f="name" maxlength="60" value="' + esc(c.name) + '" style="min-width:150px"><br><small class="fo-hint">EZVIZ: ' + esc(c.ez_name) + ' · ' + esc(c.serial) + (c.channel > 1 ? ' ch ' + c.channel : '') + '</small></td>' +
        '<td><select data-f="villa"><option value="">Common area</option>' + villas.map(function (v) { return '<option value="' + esc(v.id) + '"' + (c.villa === v.id ? ' selected' : '') + '>' + esc(v.name) + '</option>'; }).join('') + '</select></td>' +
        '<td><label><input type="checkbox" data-f="manager"' + (c.manager ? ' checked' : '') + '> Staff manager can see</label></td>' +
        '<td><label><input type="checkbox" data-f="hidden"' + (c.hidden ? ' checked' : '') + '> Hide</label></td>' +
        '<td><input data-f="order" type="number" min="0" max="999" style="width:70px" value="' + esc(c.order >= 100 ? '' : c.order) + '"></td>' +
        '<td>' + (c.online ? badge('online', 'fo-badge--ok') : badge('offline', 'fo-badge--bad')) + (c.encrypted ? ' ' + badge('encryption on', 'fo-badge--warn') : '') + '</td></tr>';
    }).join('');
    box.innerHTML = card('Connection', '', '<div class="fo-toolbar"><button class="btn btn--primary" id="fc-test">Test connection</button><span class="fo-hint" id="fc-tmsg">' + (d.ready ? 'EZVIZ keys found in Script Properties.' : 'No EZVIZ keys yet.') + '</span></div>' + (d.ready ? '' : steps())) +
      card('Cameras', 'name each camera, link it to a villa, and choose what the staff manager sees', d.cameras && d.cameras.length ?
        '<div class="fo-tablewrap"><table class="fo-table"><thead><tr><th>Name</th><th>Villa</th><th>Staff manager</th><th>Founder OS</th><th>Order</th><th>Status</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<div class="fo-toolbar"><button class="btn btn--primary" id="fc-save">Save</button></div>' +
        '<p class="fo-hint">The staff manager sees only cameras you tick here, and only in the villas their login may see (People & HR → Staff app → Logins). A camera with no villa counts as a common area. Keep cameras out of guest rooms and bathrooms, and tell guests where cameras are.</p>'
        : '<div class="fo-empty">' + esc(d.error || 'No cameras found yet. Test the connection first.') + '</div>');
    $('#fc-test', box).onclick = function () {
      var b = this, m = $('#fc-tmsg', box); b.disabled = true; m.textContent = 'Testing…';
      U.api('f.cam.test', {}).then(function (j) { b.disabled = false; if (!j.ok) { m.textContent = j.error; return; } m.textContent = 'Connected (' + j.region + '): ' + j.cameras + ' camera' + (j.cameras === 1 ? '' : 's') + ' found.' + (j.error ? ' ' + j.error : ''); fetchList(true).then(function (x) { vSetup(box, x); $('#fc-tmsg', box).textContent = m.textContent; }); });
    };
    var sv = $('#fc-save', box); if (sv) sv.onclick = function () {
      var out = {}; $$('[data-row]', box).forEach(function (r) { var g = function (f) { return $('[data-f=' + f + ']', r); }; out[r.dataset.row] = { name: g('name').value, villa: g('villa').value, manager: g('manager').checked, hidden: g('hidden').checked, order: g('order').value === '' ? 100 : Number(g('order').value) }; });
      sv.disabled = true; U.api('f.cam.save', { cameras: out }).then(function (j) { sv.disabled = false; if (!j.ok) return toast(j.error, true); toast('Saved'); fetchList(true).then(function (x) { vSetup(box, x); }); });
    };
  }

  // under "Today", after the Operations Center
  var at = -1; U.MODULES.forEach(function (m, i) { if (m.id === 'ops') at = i; });
  if (!U.MODULES.some(function (m) { return m.id === 'cameras'; })) U.MODULES.splice(at + 1, 0, { id: 'cameras', label: 'Cameras', ic: 'cam' });
  U.VIEWS.cameras = view;
})();
