/**
 * AP Villas Founder OS · Cameras → Incidents, Insights, Zones and alert settings (back end: docs/founder-os/FoCamIntel.gs).
 * Incidents come from fixed rules on what the cameras and the AI logged; the AI never decides alone. Everything shown here is
 * real logged data: nothing is made up for empty screens. Used by founder/cameras.js (window.FoCamIntel).
 */
(function () {
  'use strict';
  var U = window.FoUI;
  var esc = U.esc, $ = U.$, $$ = U.$$, toast = U.toast;
  var CAT = { fire_smoke: 'Smoke or fire', intrusion: 'Climbing in', safety: 'Needs help', zone: 'Restricted area', crowd: 'Too many people', night_movement: 'Night movement', unattended: 'Left alone',
    vehicle: 'Vehicle', animal: 'Animal', gate: 'Gate open', camera_health: 'Camera problem', maintenance: 'Upkeep', team_report: 'Team report', other: 'AI concern' };
  var PRI = { critical: ['Critical', 'fo-badge--bad'], high: ['High', 'fo-badge--warn'], medium: ['Medium', 'fo-badge--gold'], low: ['Low', ''] };
  var STATUS = { new: 'New', acknowledged: 'Acknowledged', investigating: 'Investigating', resolved: 'Resolved', false_positive: 'False positive' };
  var OPEN = ['new', 'acknowledged', 'investigating'];
  var ZTYPES = [['restricted', 'Restricted area'], ['entrance', 'Entrance'], ['exit', 'Exit'], ['parking', 'Parking'], ['reception', 'Reception'], ['common', 'Common area'], ['staff_only', 'Staff only'], ['terrace', 'Terrace'], ['custom', 'Custom']];
  var ZCOL = { restricted: '#B23B23', staff_only: '#E07A3F', entrance: '#2E9C8A', exit: '#4C6FBF', parking: '#D4A443', reception: '#7E63B8', common: '#5E8C3A', terrace: '#B8506A', custom: '#3C4A45' };
  function founder() { return U.S.user && U.S.user.role === 'founder'; }
  function card(title, sub, body, tools) { return '<div class="fo-card"><h3>' + esc(title) + (sub ? ' <small>' + esc(sub) + '</small>' : '') + (tools ? '<span class="fo-card__tools">' + tools + '</span>' : '') + '</h3>' + body + '</div>'; }
  function badge(t, cls) { return '<span class="fo-badge' + (cls ? ' ' + cls : '') + '">' + esc(t) + '</span>'; }
  function serverOld(j) { return j && /Unknown action/.test(j.error || ''); }
  function oldMsg() { return '<div class="fo-card"><b>This needs the new camera server code.</b><p class="fo-hint">The incident engine (FoCamIntel) is not deployed on the Founder OS server yet. Once it is, this page fills in by itself.</p></div>'; }
  function loading() { return '<div class="fo-loading"><div class="fo-spin"></div></div>'; }
  var CSS = false;
  function css() {
    if (CSS) return; CSS = true;
    var s = document.createElement('style');
    s.textContent = '.ci-inc{display:grid;grid-template-columns:auto 1fr auto;gap:12px;align-items:start;padding:12px 0;border-top:1px solid var(--line)}.ci-inc:first-child{border-top:0}' +
      '.ci-inc__bar{width:6px;align-self:stretch;border-radius:4px;background:#C9C2B2}.ci-inc[data-p=critical] .ci-inc__bar{background:#B23B23}.ci-inc[data-p=high] .ci-inc__bar{background:#E07A3F}.ci-inc[data-p=medium] .ci-inc__bar{background:#D4A443}' +
      '.ci-inc b{font-size:15px}.ci-inc p{margin:4px 0 0;color:var(--muted);font-size:13px;line-height:1.45}.ci-inc__tools{display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end}.ci-inc--closed{opacity:.62}' +
      '.ci-filters{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.ci-hist{margin:10px 0 0;padding:0;list-style:none;font-size:13px}.ci-hist li{padding:6px 0;border-top:1px dashed var(--line)}' +
      '.ci-ev{width:100%;border-radius:12px;margin-top:10px;background:#000}.ci-search{display:flex;gap:8px;flex-wrap:wrap}.ci-search input{flex:1;min-width:220px}.ci-pre{white-space:pre-wrap;font:13px/1.55 inherit;background:var(--soft,#f6f2e8);padding:12px;border-radius:12px;max-height:420px;overflow:auto}' +
      '.ci-z{position:relative;border-radius:14px;overflow:hidden;background:#0E2618;aspect-ratio:16/9;max-width:900px;touch-action:none}.ci-z img{position:absolute;inset:0;width:100%;height:100%;object-fit:fill}.ci-z svg{position:absolute;inset:0;width:100%;height:100%;cursor:crosshair}' +
      '.ci-z__empty{position:absolute;inset:0;display:grid;place-items:center;color:#DCBE7B;font-size:14px;text-align:center;padding:20px}.ci-zl{display:grid;gap:10px;margin-top:12px}.ci-zrow{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;align-items:end;padding:10px;border:1px solid var(--line);border-radius:12px}' +
      '.ci-zrow.is-on{border-color:#B88A2C;box-shadow:0 0 0 2px rgba(184,138,44,.25)}.ci-dot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px;vertical-align:middle}';
    document.head.appendChild(s);
  }

  /* ---------------------------------------------------------------- incidents ---------------- */
  var F = { status: 'open', pri: '', villa: '', days: 14 };
  function incidents(box, d, watch) {
    css(); box.innerHTML = loading();
    U.api('f.ci.list', { days: F.days, villa: F.villa }).then(function (j) {
      if (serverOld(j)) { box.innerHTML = oldMsg(); return; }
      if (!j.ok) { box.innerHTML = '<div class="fo-card">' + esc(j.error) + '</div>'; return; }
      var c = j.counts, list = (j.incidents || []).filter(function (x) {
        return (F.status === 'all' || (F.status === 'open' ? OPEN.indexOf(x.status) >= 0 : OPEN.indexOf(x.status) < 0)) && (!F.pri || x.priority === F.pri);
      });
      var villas = [['', 'All villas']].concat((d.villas || []).map(function (v) { return [v.id, v.name]; }));
      box.innerHTML = '<div class="fo-grid fo-grid--kpi">' + [['Open', c.open], ['Critical open', c.critical], ['High open', c.high], ['New today', c.today], ['Resolved, ' + F.days + ' days', c.resolved], ['False positives', c.false_positive]]
        .map(function (k) { return '<div class="fo-card"><div class="fo-kpi__label">' + esc(k[0]) + '</div><div class="fo-kpi__value">' + esc(k[1]) + '</div></div>'; }).join('') + '</div>' +
        '<div class="ci-filters">' + U.sel('ci-st', [['open', 'Open'], ['closed', 'Closed'], ['all', 'All']], F.status) + U.sel('ci-pr', [['', 'Any priority'], ['critical', 'Critical'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], F.pri) +
        U.sel('ci-vl', villas, F.villa) + U.sel('ci-dy', [['7', '7 days'], ['14', '14 days'], ['30', '30 days'], ['90', '90 days']], String(F.days)) + '<button class="btn" id="ci-rf">Refresh</button></div>' +
        card('Incidents', 'open first, most urgent first · rules decide, the AI only describes', list.length ? '<div>' + list.map(incRow).join('') + '</div>' :
          '<div class="fo-empty">' + (F.status === 'open' ? 'No open incidents. Nothing needs you right now.' : 'No incidents for this filter.') + '</div>');
      ['st', 'pr', 'vl', 'dy'].forEach(function (k) { var e = $('#ci-' + k, box); e.onchange = function () { if (k === 'st') F.status = e.value; if (k === 'pr') F.pri = e.value; if (k === 'vl') F.villa = e.value; if (k === 'dy') F.days = Number(e.value); incidents(box, d, watch); }; });
      $('#ci-rf', box).onclick = function () { incidents(box, d, watch); };
      $$('[data-open]', box).forEach(function (b) { b.onclick = function () { openInc(list.filter(function (x) { return x.incident_id === b.dataset.open; })[0], function () { incidents(box, d, watch); }, watch, d); }; });
      $$('[data-quick]', box).forEach(function (b) { b.onclick = function () { b.disabled = true; U.api('f.ci.update', { incident_id: b.dataset.quick, status: b.dataset.st }).then(function (r) { if (!r.ok) { b.disabled = false; return toast(r.error, true); } toast(STATUS[b.dataset.st]); incidents(box, d, watch); }); }; });
    });
  }
  function incRow(x) {
    var p = PRI[x.priority] || PRI.low, open = OPEN.indexOf(x.status) >= 0;
    return '<div class="ci-inc' + (open ? '' : ' ci-inc--closed') + '" data-p="' + esc(x.priority) + '"><span class="ci-inc__bar"></span><div><b>' + esc(x.title_en) + '</b> ' + badge(p[0], p[1]) + ' ' + badge(STATUS[x.status] || x.status, open ? '' : 'fo-badge--ok') +
      (x.count > 1 ? ' ' + badge('seen ' + x.count + '×', '') : '') + '<p>' + esc(x.cam_name) + (x.villa_name ? ' · ' + esc(x.villa_name) : '') + ' · ' + esc(U.when(x.opened_at)) + (x.count > 1 ? ', last ' + esc(U.when(x.last_at)) : '') +
      (x.assigned_to ? ' · with ' + esc(x.assigned_to) : '') + '</p><p>' + esc(x.detail_en) + '</p></div><div class="ci-inc__tools">' +
      (x.status === 'new' ? '<button class="btn btn--sm" data-quick="' + esc(x.incident_id) + '" data-st="acknowledged">Acknowledge</button>' : '') + '<button class="btn btn--sm btn--primary" data-open="' + esc(x.incident_id) + '">Open</button></div></div>';
  }
  function openInc(x, done, watch, d) {
    if (!x) return;
    var p = PRI[x.priority] || PRI.low, cam = (d.cameras || []).filter(function (c) { return c.id === x.cam_id; })[0];
    var el = U.drawer('<div class="fo-drawer__head"><h2>' + esc(x.title_en) + '</h2><button class="btn" data-close>Close</button></div><div class="fo-drawer__body">' +
      '<p>' + badge(p[0], p[1]) + ' ' + badge(CAT[x.category] || x.category, '') + ' ' + badge(STATUS[x.status], '') + '</p>' +
      [['Camera', x.cam_name + (x.villa_name ? ' · ' + x.villa_name : '')], ['Opened', U.when(x.opened_at)], ['Last seen', U.when(x.last_at) + (x.count > 1 ? ' (' + x.count + ' times)' : '')], ['Source', x.source || '—'], ['With', x.assigned_to || '—']].map(function (k) { return U.kv(k[0], esc(k[1])); }).join('') +
      '<p>' + esc(x.detail_en) + '</p><p class="fo-hint">The AI looks at still photos and can be wrong. Check the camera before acting.</p>' +
      '<div class="fo-toolbar">' + (x.evidence ? '<button class="btn" id="ci-ev">Show the photo kept</button>' : '<span class="fo-hint">No photo kept for this one.</span>') + (cam ? '<button class="btn" id="ci-live">Live</button><button class="btn" id="ci-rec">Recording at that time</button>' : '') + '</div><div id="ci-evbox"></div>' +
      '<h3 style="margin-top:18px">Update</h3><div class="fo-toolbar">' + ['acknowledged', 'investigating', 'resolved', 'false_positive'].map(function (s) { return '<button class="btn' + (x.status === s ? ' btn--primary' : '') + '" data-to="' + s + '">' + esc(STATUS[s]) + '</button>'; }).join('') + '</div>' +
      '<label class="fo-field">Note (what you found)<textarea id="ci-note" rows="2" maxlength="300"></textarea></label><div class="fo-toolbar"><button class="btn" id="ci-add">Add note only</button><span class="fo-hint" id="ci-msg"></span></div>' +
      '<h3 style="margin-top:18px">History</h3><ul class="ci-hist">' + (x.history || []).slice().reverse().map(function (h) { return '<li><b>' + esc(STATUS[h.action] || h.action) + '</b> · ' + esc(h.by) + ' · ' + esc(U.when(h.at)) + (h.note ? '<br>' + esc(h.note) : '') + '</li>'; }).join('') + '</ul></div>');
    var send = function (status) {
      var m = $('#ci-msg', el); m.textContent = 'Saving…';
      U.api('f.ci.update', { incident_id: x.incident_id, status: status || '', note: $('#ci-note', el).value }).then(function (r) { if (!r.ok) { m.textContent = r.error; return; } toast('Saved'); el.parentNode.remove(); done(); });
    };
    $$('[data-to]', el).forEach(function (b) { b.onclick = function () { send(b.dataset.to); }; });
    $('#ci-add', el).onclick = function () { if (!$('#ci-note', el).value.trim()) return toast('Write a note first', true); send(''); };
    var ev = $('#ci-ev', el); if (ev) ev.onclick = function () { ev.disabled = true; U.api('f.ci.evidence', { incident_id: x.incident_id }).then(function (r) { ev.disabled = false; $('#ci-evbox', el).innerHTML = r.ok ? '<img class="ci-ev" alt="Photo kept for this incident" src="' + r.image + '"><p class="fo-hint">Taken ' + esc(U.when(r.taken_at)) + ', when the incident opened.</p>' : '<p class="fo-hint">' + esc(r.error) + '</p>'; }); };
    var lv = $('#ci-live', el); if (lv) lv.onclick = function () { watch(cam); };
    var rc = $('#ci-rec', el); if (rc) rc.onclick = function () { recording(x.cam_name, function () { return U.api('f.ci.rec', { incident_id: x.incident_id }); }); };
  }
  function recording(name, fn, sub) {
    window.ApCam.open({ title: name, sub: sub || 'Recording from about a minute before to two minutes after', live: function () { return fn(); }, L: { live: 'REC' } });
  }

  /* ---------------------------------------------------------------- recordings at an exact date and time ---------------- */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function istParts(ms) { var d = new Date(ms + 330 * 60000); return { date: d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate()), time: pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes()) }; }
  function recordings(box, d) {
    css();
    var cams = (d.cameras || []).filter(function (c) { return !c.hidden; }), now = istParts(Date.now() - 15 * 60000), min = istParts(Date.now() - 60 * 864e5);
    box.innerHTML = card('Play a recording', 'pick a camera, a date and the exact time (India time)', '<div class="fo-form">' +
      '<label class="fo-field">Camera<select id="cr-cam">' + cams.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.encrypted ? ' disabled' : '') + '>' + esc(c.name) + (c.encrypted ? ' (encryption on)' : '') + '</option>'; }).join('') + '</select></label>' +
      '<label class="fo-field">Date<input id="cr-date" type="date" min="' + min.date + '" max="' + now.date + '" value="' + now.date + '"></label>' +
      '<label class="fo-field">From (time)<input id="cr-time" type="time" step="60" value="' + now.time + '"></label>' +
      '<label class="fo-field">Length' + U.sel('cr-len', [['1', '1 minute'], ['5', '5 minutes'], ['10', '10 minutes'], ['15', '15 minutes'], ['30', '30 minutes']], '5') + '</label></div>' +
      '<div class="fo-toolbar"><button class="btn btn--primary" id="cr-play"' + (cams.length ? '' : ' disabled') + '>Play</button><button class="btn" id="cr-save"' + (cams.length ? '' : ' disabled') + '>Save for a report</button></div>' +
      '<div class="fo-form" id="cr-notebox" hidden><label class="fo-field">What happened (for the report)<input id="cr-note" maxlength="300" placeholder="e.g. car touched the main gate"></label><div class="fo-toolbar"><button class="btn btn--primary" id="cr-saveok">Save</button></div></div>' +
      '<p class="fo-hint" id="cr-msg"></p>' +
      '<p class="fo-hint">The video comes from the memory card in the camera (or EZVIZ cloud recording, if you have it). The card keeps only as many days as fit on it, then records over the oldest, so save anything important soon. "Save for a report" adds the exact time to Incidents, where its Recording button plays the same minutes again.</p>');
    var m = $('#cr-msg', box), pick = function () { var c = $('#cr-cam', box), t = $('#cr-time', box).value, dt = $('#cr-date', box).value; return { id: c.value, name: c.options[c.selectedIndex] ? c.options[c.selectedIndex].text : 'Camera', from: dt && t ? dt + 'T' + t.slice(0, 5) : '', minutes: Number($('#cr-len', box).value) }; };
    $('#cr-play', box).onclick = function () {
      var p = pick(); if (!p.from) { m.textContent = 'Pick a date and time.'; return; } m.textContent = '';
      recording(p.name, function () { return U.api('f.cb.rec', { id: p.id, from: p.from, minutes: p.minutes }).then(function (r) { if (serverOld(r)) return { ok: false, error: 'This needs the latest Founder OS server update.' }; if (r.ok) m.textContent = r.from_nice + ' to ' + r.to_nice.split(', ').pop() + ', from the ' + r.source + '.'; return r; }); },
        'Recording from ' + p.from.replace('T', ' ') + ', ' + p.minutes + ' min');
    };
    $('#cr-save', box).onclick = function () { $('#cr-notebox', box).hidden = false; $('#cr-note', box).focus(); };
    $('#cr-saveok', box).onclick = function () {
      var p = pick(), b = this; if (!p.from) { m.textContent = 'Pick a date and time.'; return; } b.disabled = true;
      U.api('f.cb.mark', { id: p.id, from: p.from, minutes: p.minutes, note: $('#cr-note', box).value }).then(function (r) { b.disabled = false;
        if (serverOld(r)) { m.textContent = 'This needs the latest Founder OS server update.'; return; }
        if (!r.ok) { m.textContent = r.error; return; } $('#cr-note', box).value = ''; $('#cr-notebox', box).hidden = true; toast('Saved to Incidents'); m.textContent = 'Saved to Incidents: ' + r.when + '.'; });
    };
  }

  /* ---------------------------------------------------------------- insights: search, charts, health, report ---------------- */
  var G = { days: 7 };
  function insights(box, d) {
    css();
    box.innerHTML = card('Search what the cameras logged', 'in plain words, English or Hindi', '<div class="ci-search"><input id="ci-q" maxlength="300" placeholder="e.g. vehicles at the main gate between 8 pm and 11 pm yesterday"><button class="btn btn--primary" id="ci-go">Search</button></div>' +
        '<p class="fo-hint">Try: movement after midnight · camera disconnections this week · people at the gate yesterday · unattended bags. It searches the log (motion events, AI looks, zone counts, health checks, reports), not the video.</p><div id="ci-res"></div>') +
      '<div class="ci-filters">' + U.sel('ci-gd', [['7', 'Last 7 days'], ['14', 'Last 14 days'], ['30', 'Last 30 days']], String(G.days)) + '</div><div id="ci-charts">' + loading() + '</div>' +
      '<div id="ci-health">' + loading() + '</div>' + card('Report', 'from the real log, the same text as the Monday email', '<div class="fo-toolbar"><button class="btn" id="ci-rep">Make the report</button><button class="btn" id="ci-repdl" hidden>Download</button></div><div id="ci-reptxt"></div>');
    var go = function () {
      var q = $('#ci-q', box).value.trim(), out = $('#ci-res', box); if (!q) return;
      out.innerHTML = loading();
      U.api('f.ci.search', { q: q }).then(function (r) {
        if (serverOld(r)) { out.innerHTML = oldMsg(); return; }
        if (!r.ok) { out.innerHTML = '<p class="fo-hint">' + esc(r.error) + '</p>'; return; }
        out.innerHTML = '<p><b>Searched:</b> ' + esc(r.explain) + ' <span class="fo-hint">(' + (r.how === 'ai' ? 'filters set by the AI' : 'filters set by simple rules') + ')</span></p>' +
          (r.incidents.length ? '<h4>Incidents (' + r.incidents.length + ')</h4><div>' + r.incidents.slice(0, 30).map(incRow).join('') + '</div>' : '') +
          '<h4>Log entries (' + r.results.length + (r.results.length >= 200 ? '+' : '') + ')</h4>' + (r.results.length ? '<div class="fo-tablewrap"><table class="fo-table"><thead><tr><th>When</th><th>Camera</th><th>What</th></tr></thead><tbody>' +
          r.results.slice(0, 200).map(function (x) { return '<tr><td>' + esc(U.when(x.ts)) + '</td><td>' + esc(x.cam_name) + '</td><td>' + badge(x.kind, x.severity === 'high' ? 'fo-badge--bad' : x.severity === 'medium' ? 'fo-badge--warn' : '') + ' ' + esc(x.text_en) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="fo-empty">Nothing in the log matches.</div>') +
          '<p class="fo-hint">' + esc(r.note) + '</p>';
        $$('[data-open]', out).forEach(function (b) { b.onclick = function () { openInc(r.incidents.filter(function (x) { return x.incident_id === b.dataset.open; })[0], go, function () {}, d); }; });
      });
    };
    $('#ci-go', box).onclick = go; $('#ci-q', box).onkeydown = function (e) { if (e.key === 'Enter') go(); };
    $('#ci-gd', box).onchange = function () { G.days = Number(this.value); charts($('#ci-charts', box)); };
    charts($('#ci-charts', box)); health($('#ci-health', box), d);
    $('#ci-rep', box).onclick = function () {
      var b = this, t = $('#ci-reptxt', box); b.disabled = true;
      U.api('f.ci.report', { days: G.days }).then(function (r) { b.disabled = false; if (!r.ok) { t.innerHTML = '<p class="fo-hint">' + esc(r.error) + '</p>'; return; } t.innerHTML = '<div class="ci-pre">' + esc(r.text) + '</div>'; var dl = $('#ci-repdl', box); dl.hidden = false; dl.onclick = function () { window.FoCharts.download('surveillance-report-' + U.today() + '.txt', r.text, 'text/plain'); }; });
    };
  }
  function charts(host) {
    host.innerHTML = loading();
    U.api('f.ci.stats', { days: G.days }).then(function (s) {
      if (serverOld(s)) { host.innerHTML = oldMsg(); return; }
      if (!s.ok) { host.innerHTML = '<div class="fo-card">' + esc(s.error) + '</div>'; return; }
      var t = s.totals, C = window.FoCharts;
      host.innerHTML = '<div class="fo-grid fo-grid--kpi">' + [['Cameras online', t.online + ' of ' + t.cameras], ['Movement events', t.motion], ['AI looks', t.looks], ['Incidents', t.incidents], ['Still open', t.open]]
        .map(function (k) { return '<div class="fo-card"><div class="fo-kpi__label">' + esc(k[0]) + '</div><div class="fo-kpi__value">' + esc(k[1]) + '</div></div>'; }).join('') + '</div>' +
        '<div class="fo-grid fo-grid--2">' + card('Each day', 'movement, incidents and the most people the AI counted', '<div id="ci-c1"></div>') + card('Movement by hour', 'all days together, India time', '<div id="ci-c2"></div>') +
        card('Incidents by kind', '', '<div id="ci-c3"></div>') + card('Camera uptime', 'from the hourly health checks', '<div id="ci-c4"></div>') + '</div>' +
        (s.zones.length ? card('Zones', 'people and vehicles the AI counted inside each zone, all checks added up', '<div class="fo-tablewrap"><table class="fo-table"><thead><tr><th>Zone</th><th>Checks</th><th>People</th><th>Vehicles</th></tr></thead><tbody>' +
          s.zones.map(function (z) { return '<tr><td>' + esc(z.name) + '</td><td>' + z.checks + '</td><td>' + z.people + '</td><td>' + z.vehicles + '</td></tr>'; }).join('') + '</tbody></table></div>') : '');
      var lab = s.days.map(function (x) { return U.dm ? U.dm(x.date) : x.date.slice(5); });
      C.combo($('#ci-c1', host), { labels: lab, series: [{ name: 'Movement', values: s.days.map(function (x) { return x.motion; }) }, { name: 'At night', values: s.days.map(function (x) { return x.night; }) }, { name: 'Incidents', values: s.days.map(function (x) { return x.incidents; }) },
        { name: 'Most people seen', type: 'line', axis: 'right', values: s.days.map(function (x) { return x.people_max; }) }], empty: 'Nothing logged in these days yet.' });
      C.combo($('#ci-c2', host), { labels: s.hours.map(function (v, h) { return (h % 12 || 12) + (h < 12 ? 'a' : 'p'); }), series: [{ name: 'Movement', values: s.hours }], height: 200, empty: 'No movement events yet.' });
      C.donut($('#ci-c3', host), Object.keys(s.categories).map(function (k) { return { label: CAT[k] || k, value: s.categories[k] }; }), { empty: 'No incidents in these days.', centerLabel: 'incidents' });
      C.hbars($('#ci-c4', host), s.uptime.filter(function (u) { return u.pct !== null; }).map(function (u) { return { label: u.name, value: u.pct / 100 }; }), { kind: 'pct', empty: 'The hourly health checks start after the server update.' });
    });
  }
  function health(host, d) {
    U.api('f.ci.health', {}).then(function (h) {
      if (serverOld(h)) { host.innerHTML = ''; return; }
      if (!h.ok) { host.innerHTML = ''; return; }
      var ST = { ok: ['Picture OK', 'fo-badge--ok'], offline: ['Offline', 'fo-badge--bad'], frozen: ['Frozen picture?', 'fo-badge--bad'], dark: ['Dark or blocked?', 'fo-badge--warn'], no_picture: ['No picture', 'fo-badge--warn'] };
      host.innerHTML = card('Camera health', 'checked every hour, last 7 days', '<div class="fo-tablewrap"><table class="fo-table"><thead><tr><th>Camera</th><th>Now</th><th>Uptime</th><th>Pictures OK</th><th>Answer time</th><th>Problems</th>' + (founder() ? '<th></th>' : '') + '</tr></thead><tbody>' +
        h.cameras.map(function (c) { var l = c.last, st = l ? ST[l.status] || [l.status, ''] : ['Not checked yet', '']; return '<tr><td><b>' + esc(c.name) + '</b><br><small class="fo-hint">' + esc(c.villa_name || 'Common area') + '</small></td><td>' + badge(st[0], st[1]) + (l && l.note ? '<br><small class="fo-hint">' + esc(l.note) + '</small>' : '') + (l ? '<br><small class="fo-hint">' + esc(U.when(l.ts)) + '</small>' : '') + '</td><td>' + (c.uptime === null ? '—' : c.uptime + '%') + '</td><td>' + (c.pictures === null ? '—' : c.pictures + '%') + '</td><td>' + (c.avg_ms === null ? '—' : (c.avg_ms / 1000).toFixed(1) + ' s') + '</td><td>' + c.problems + '</td>' +
          (founder() ? '<td><button class="btn btn--sm" data-caps="' + esc(c.id) + '">What it supports</button></td>' : '') + '</tr>'; }).join('') + '</tbody></table></div><div id="ci-caps"></div>' +
        '<p class="fo-hint">Frozen: the same picture three checks in a row. Dark or blocked: the picture is much smaller than usual for that hour. Both are hints to check the camera, not proof.</p>');
      $$('[data-caps]', host).forEach(function (b) { b.onclick = function () { b.disabled = true; U.api('f.ci.caps', { id: b.dataset.caps }).then(function (r) { b.disabled = false; var box = $('#ci-caps', host); if (!r.ok) { box.innerHTML = '<p class="fo-hint">' + esc(r.error) + '</p>'; return; } var c = r.caps;
        box.innerHTML = '<div class="fo-card"><b>' + esc(c.name) + '</b> · as EZVIZ reports it<p>Model ' + esc(c.model || 'not given') + ' · ' + (c.online ? 'online' : 'offline') + ' · video encryption ' + (c.encrypted ? 'on' : 'off') + (c.net ? ' · ' + esc(c.net) : '') + (c.signal ? ' · signal ' + esc(c.signal) : '') + '</p><p>Supports: ' + esc(c.supports.join(', ') || 'nothing listed') + '</p>' + (c.error ? '<p class="fo-hint">' + esc(c.error) + '</p>' : '') + '</div>'; }); }; });
    });
  }

  /* ---------------------------------------------------------------- zones editor ---------------- */
  var Z = { cam: '', zones: [], cur: -1, img: '' };
  function zones(box, d) {
    css();
    var cams = (d.cameras || []).filter(function (c) { return !c.hidden; });
    if (!cams.length) { box.innerHTML = '<div class="fo-empty">No cameras yet.</div>'; return; }
    if (!Z.cam || !cams.some(function (c) { return c.id === Z.cam; })) Z.cam = cams[0].id;
    box.innerHTML = card('Zones', 'draw areas on a camera picture; the AI counts people and vehicles inside them at every AI look', '<div class="fo-toolbar">' + U.sel('cz-cam', cams.map(function (c) { return [c.id, c.name + (c.online ? '' : ' (offline)')]; }), Z.cam) +
      '<button class="btn" id="cz-pic">Fresh picture</button><button class="btn" id="cz-new">New zone</button><button class="btn" id="cz-undo">Undo point</button>' + (founder() ? '<button class="btn btn--primary" id="cz-save">Save zones</button>' : '') + '<button class="btn" id="cz-check">Check zones now</button></div>' +
      '<div class="ci-z" id="cz-stage"><div class="ci-z__empty">' + loading() + '</div></div><p class="fo-hint">Tap "New zone", then tap the picture at each corner of the area (3 to 12 points). The AI counts from a still photo at the AI-look hours, so a person who passes between looks is not counted. Keep zones away from neighbours\' property and guest rooms.</p>' +
      '<div class="ci-zl" id="cz-list"></div><div id="cz-out"></div>');
    $('#cz-cam', box).onchange = function () { Z.cam = this.value; Z.img = ''; load(); };
    var load = function () {
      Z.cur = -1; $('#cz-list', box).innerHTML = ''; $('#cz-out', box).innerHTML = '';
      U.api('f.ci.zones', { id: Z.cam }).then(function (r) { if (serverOld(r)) { box.innerHTML = oldMsg(); return; } Z.zones = r.ok ? (r.zones || []) : []; draw(); list(); });
      pic();
    };
    var pic = function () {
      var cam = Z.cam; Z.picMsg = 'Getting a picture… (about 10 seconds)'; draw();
      U.api('f.cam.snap', { id: cam }).then(function (j) { if (Z.cam !== cam) return; Z.picMsg = ''; if (j.ok && j.image) Z.img = j.image; else Z.picMsg = (j.error || 'No picture.') + ' You can still draw zones.'; draw(); }, function () { if (Z.cam !== cam) return; Z.picMsg = 'No picture. You can still draw zones.'; draw(); });
    };
    var draw = function () {
      var st = $('#cz-stage', box);
      var svg = '<svg viewBox="0 0 1000 562" preserveAspectRatio="none">' + Z.zones.map(function (z, i) {
        var col = ZCOL[z.type] || '#3C4A45', pts = z.points.map(function (p) { return Math.round(p[0] * 1000) + ',' + Math.round(p[1] * 562); }).join(' ');
        return '<polygon points="' + pts + '" fill="' + col + '" fill-opacity="' + (i === Z.cur ? 0.35 : 0.22) + '" stroke="' + col + '" stroke-width="' + (i === Z.cur ? 4 : 2) + '"/>' +
          z.points.map(function (p) { return '<circle cx="' + Math.round(p[0] * 1000) + '" cy="' + Math.round(p[1] * 562) + '" r="7" fill="#fff" stroke="' + col + '" stroke-width="3"/>'; }).join('') +
          (z.points.length ? '<text x="' + Math.round(z.points[0][0] * 1000 + 10) + '" y="' + Math.round(z.points[0][1] * 562 - 10) + '" fill="#fff" font-size="26" font-weight="700" stroke="#000" stroke-width=".8">' + esc(z.name) + '</text>' : '');
      }).join('') + '</svg>';
      st.innerHTML = (Z.img ? '<img alt="" src="' + Z.img + '">' : '<div class="ci-z__empty">' + esc(Z.picMsg || (Z.cur >= 0 ? 'No picture: drawing on a blank frame' : 'No picture yet')) + '</div>') + svg;
      st.querySelector('svg').onclick = function (e) {
        if (Z.cur < 0) return toast('Tap "New zone" first');
        var r = this.getBoundingClientRect(), z = Z.zones[Z.cur]; if (z.points.length >= 12) return toast('12 points at most', true);
        z.points.push([Math.round((e.clientX - r.left) / r.width * 1000) / 1000, Math.round((e.clientY - r.top) / r.height * 1000) / 1000]); draw();
      };
    };
    var list = function () {
      $('#cz-list', box).innerHTML = Z.zones.map(function (z, i) { var r = z.rules || {};
        return '<div class="ci-zrow' + (i === Z.cur ? ' is-on' : '') + '" data-zi="' + i + '"><label class="fo-field"><span><span class="ci-dot" style="background:' + (ZCOL[z.type] || '#3C4A45') + '"></span>Name</span><input data-k="name" maxlength="40" value="' + esc(z.name) + '"></label>' +
          '<label class="fo-field">Kind' + U.sel('cz-t' + i, ZTYPES, z.type).replace('<select', '<select data-k="type"') + '</label>' +
          '<label class="fo-field"><span><input type="checkbox" data-k="any_person"' + (r.any_person || z.type === 'restricted' ? ' checked' : '') + (z.type === 'restricted' ? ' disabled' : '') + '> Alert on anyone inside</span></label>' +
          '<label class="fo-field">Only from (hour, IST)<input data-k="from" type="number" min="0" max="23" value="' + esc(r.from === '' || r.from == null ? '' : r.from) + '" placeholder="any time"></label>' +
          '<label class="fo-field">until<input data-k="to" type="number" min="0" max="23" value="' + esc(r.to === '' || r.to == null ? '' : r.to) + '" placeholder="any time"></label>' +
          '<label class="fo-field">Most people allowed<input data-k="max_people" type="number" min="0" max="99" value="' + esc(r.max_people === '' || r.max_people == null ? '' : r.max_people) + '" placeholder="no limit"></label>' +
          '<label class="fo-field">Most vehicles allowed<input data-k="max_vehicles" type="number" min="0" max="99" value="' + esc(r.max_vehicles === '' || r.max_vehicles == null ? '' : r.max_vehicles) + '" placeholder="no limit"></label>' +
          '<label class="fo-field"><span><input type="checkbox" data-k="left_object"' + (r.left_object ? ' checked' : '') + '> Alert on a bag left here</span></label>' +
          '<div class="fo-toolbar"><button class="btn btn--sm" data-edit="' + i + '">' + (i === Z.cur ? 'Drawing…' : 'Draw') + '</button><button class="btn btn--sm" data-del="' + i + '">Delete</button><span class="fo-hint">' + z.points.length + ' points</span></div></div>';
      }).join('') || '<div class="fo-empty">No zones on this camera yet.</div>';
      $$('[data-zi]', box).forEach(function (row) { var i = Number(row.dataset.zi), z = Z.zones[i];
        $$('[data-k]', row).forEach(function (inp) { inp.onchange = function () { var k = inp.dataset.k; z.rules = z.rules || {};
          if (k === 'name') z.name = inp.value; else if (k === 'type') { z.type = inp.value; draw(); list(); } else if (inp.type === 'checkbox') z.rules[k] = inp.checked; else z.rules[k] = inp.value === '' ? '' : Number(inp.value); }; }); });
      $$('[data-edit]', box).forEach(function (b) { b.onclick = function () { Z.cur = Number(b.dataset.edit); draw(); list(); }; });
      $$('[data-del]', box).forEach(function (b) { b.onclick = function () { Z.zones.splice(Number(b.dataset.del), 1); Z.cur = -1; draw(); list(); }; });
    };
    $('#cz-pic', box).onclick = pic;
    $('#cz-new', box).onclick = function () { if (Z.zones.length >= 8) return toast('8 zones at most per camera', true); Z.zones.push({ id: 'z' + Date.now().toString(36).slice(-6), name: 'Zone ' + (Z.zones.length + 1), type: 'restricted', points: [], rules: {} }); Z.cur = Z.zones.length - 1; draw(); list(); };
    $('#cz-undo', box).onclick = function () { if (Z.cur >= 0) { Z.zones[Z.cur].points.pop(); draw(); list(); } };
    var sv = $('#cz-save', box); if (sv) sv.onclick = function () {
      var bad = Z.zones.filter(function (z) { return z.points.length < 3; }); if (bad.length) return toast('"' + bad[0].name + '" needs at least 3 points', true);
      sv.disabled = true; U.api('f.ci.zones.save', { id: Z.cam, zones: Z.zones }).then(function (r) { sv.disabled = false; if (!r.ok) return toast(r.error, true); Z.zones = r.zones; Z.cur = -1; draw(); list(); toast('Zones saved'); });
    };
    $('#cz-check', box).onclick = function () {
      var b = this, out = $('#cz-out', box); b.disabled = true; out.innerHTML = '<p class="fo-hint">Taking a picture and asking the AI…</p>';
      U.api('f.ci.zones.check', { id: Z.cam }).then(function (r) { b.disabled = false;
        if (!r.ok) { out.innerHTML = '<p class="fo-hint">' + esc(r.error) + '</p>'; return; }
        out.innerHTML = card('Zone check just now', 'by the AI from one still', '<div class="fo-tablewrap"><table class="fo-table"><thead><tr><th>Zone</th><th>People</th><th>Vehicles</th><th>Left alone</th><th>AI sure</th><th>Incidents</th></tr></thead><tbody>' +
          r.zones.map(function (z) { return '<tr><td>' + esc(z.name) + '</td><td>' + z.people + '</td><td>' + z.vehicles + '</td><td>' + (z.left ? 'yes' : 'no') + '</td><td>' + (z.confidence ? z.confidence + '%' : '—') + '</td><td>' + (z.incidents.length ? badge(z.incidents.length + ' opened', 'fo-badge--warn') : 'none') + '</td></tr>'; }).join('') + '</tbody></table></div>');
      });
    };
    load();
  }

  /* ---------------------------------------------------------------- alert settings + Telegram (founder) ---------------- */
  function settings(w) {
    w.innerHTML = loading();
    U.api('f.ci.set', {}).then(function (j) {
      if (serverOld(j)) { w.innerHTML = ''; return; }
      if (!j.ok) { w.innerHTML = ''; return; }
      var s = j.set, t = j.telegram, hrs = []; for (var h = 0; h < 24; h++) hrs.push([String(h), (h % 12 || 12) + (h < 12 ? ' AM' : ' PM')]);
      w.innerHTML = card('Incidents & alerts', 'rules for the incident engine', '<div class="fo-form">' +
        '<label class="fo-field">Telegram alerts from' + U.sel('cs-min', [['critical', 'Critical only'], ['high', 'High and critical'], ['medium', 'Medium and up']], s.tg_min) + '</label>' +
        '<label class="fo-field">Quiet hours (critical still comes)' + U.sel('cs-q', [['off', 'Off'], ['on', 'On']], s.quiet) + '</label>' +
        '<label class="fo-field">Quiet from' + U.sel('cs-qf', hrs, String(s.quiet_from)) + '</label><label class="fo-field">Quiet until' + U.sel('cs-qt', hrs, String(s.quiet_to)) + '</label>' +
        '<label class="fo-field">Keep a photo with each incident' + U.sel('cs-ev', [['on', 'On'], ['off', 'Off']], s.evidence) + '</label>' +
        '<label class="fo-field">Delete kept photos after (days)<input id="cs-keep" type="number" min="3" max="180" value="' + esc(s.keep_days) + '"></label>' +
        '<label class="fo-field">Hourly camera health check' + U.sel('cs-hl', [['on', 'On'], ['off', 'Off']], s.health) + '</label>' +
        '<label class="fo-field">Weekly report email (Mondays)' + U.sel('cs-wk', [['on', 'On'], ['off', 'Off']], s.weekly) + '</label></div>' +
        '<div class="fo-toolbar"><button class="btn btn--primary" id="cs-save">Save</button></div>' +
        '<h4 style="margin-top:16px">Telegram</h4><p id="cs-tgs">' + (t.token ? 'Bot @' + esc(t.bot || '') + ' connected' + (t.chat ? ', sending to your chat.' : '. Now send any message to the bot in Telegram, then press "Find my chat".') : 'Not connected. Optional: alerts with the photo come to your phone in Telegram.') + '</p>' +
        '<details' + (t.token ? '' : ' open') + '><summary><b>' + (t.token ? 'Change the bot' : 'Connect a Telegram bot') + '</b></summary><ol class="fc-steps"><li>In Telegram, open <b>@BotFather</b>, send <code>/newbot</code>, pick a name, and copy the token it gives you.</li><li>Paste the token here and press Save. Never send it in chat or email.</li><li>Open your new bot in Telegram and send it any message, then press <b>Find my chat</b> here.</li></ol>' +
        '<div class="fo-form"><label class="fo-field">Bot token<input id="cs-tok" type="password" autocomplete="off" spellcheck="false" maxlength="80"></label></div><div class="fo-toolbar"><button class="btn btn--primary" id="cs-tsave">Save token</button>' + (t.token ? '<button class="btn" id="cs-tdel">Remove</button>' : '') + '</div></details>' +
        (t.token ? '<div class="fo-toolbar"><button class="btn" id="cs-find">Find my chat</button><span id="cs-chats"></span></div>' : '') + '<p class="fo-hint" id="cs-msg"></p>');
      var m = $('#cs-msg', w);
      $('#cs-save', w).onclick = function () { U.api('f.ci.set.save', { set: { tg_min: $('#cs-min', w).value, quiet: $('#cs-q', w).value, quiet_from: $('#cs-qf', w).value, quiet_to: $('#cs-qt', w).value, evidence: $('#cs-ev', w).value, keep_days: $('#cs-keep', w).value, health: $('#cs-hl', w).value, weekly: $('#cs-wk', w).value } })
        .then(function (r) { if (!r.ok) return toast(r.error, true); toast('Saved'); settings(w); }); };
      $('#cs-tsave', w).onclick = function () { var i = $('#cs-tok', w); m.textContent = 'Checking with Telegram…'; U.api('f.ci.tg.save', { tg_token: i.value }).then(function (r) { i.value = ''; if (!r.ok) { m.textContent = r.error; return; } toast('Bot connected'); settings(w); }); };
      var del = $('#cs-tdel', w); if (del) del.onclick = function () { if (!confirm('Remove the Telegram bot? Alerts stop going to Telegram.')) return; U.api('f.ci.tg.save', { remove: true }).then(function () { settings(w); }); };
      var fd = $('#cs-find', w); if (fd) fd.onclick = function () { fd.disabled = true; U.api('f.ci.tg.find', {}).then(function (r) { fd.disabled = false; var c = $('#cs-chats', w); if (!r.ok) { m.textContent = r.error; return; }
        if (!r.chats.length) { m.textContent = 'No messages yet: send your bot any message in Telegram, then try again.'; return; }
        c.innerHTML = r.chats.map(function (x) { return '<button class="btn btn--sm" data-chat="' + esc(x.id) + '">Send to ' + esc(x.name) + '</button>'; }).join(' ');
        $$('[data-chat]', c).forEach(function (b) { b.onclick = function () { U.api('f.ci.tg.chat', { chat_id: b.dataset.chat }).then(function (x) { if (!x.ok) { m.textContent = x.error; return; } toast('Test message sent to Telegram'); settings(w); }); }; }); }); };
    });
  }

  /* ---------------------------------------------------------------- photo backup in Google Drive (founder) ---------------- */
  function backup(w) {
    U.api('f.cb.get', {}).then(function (j) {
      if (!j || !j.ok) { w.innerHTML = ''; return; }
      var s = j.set, when = j.last_at ? new Date(j.last_at) : null;
      w.innerHTML = card('Photo backup in Google Drive', 'free, private to your Drive', '<div class="fo-form">' +
        '<label class="fo-field">Save every camera picture to Drive' + U.sel('cb-on', [['on', 'On'], ['off', 'Off']], s.on) + '</label>' +
        '<label class="fo-field">Keep for (days)<input id="cb-keep" type="number" min="7" max="60" value="' + esc(s.keep_days) + '"></label></div>' +
        '<div class="fo-toolbar"><button class="btn btn--primary" id="cb-save">Save</button>' + (j.url ? '<a class="btn" href="' + esc(j.url) + '" target="_blank" rel="noopener">Open the Drive folder</a>' : '') + '</div>' +
        '<p class="fo-hint">' + (when ? 'Today: ' + esc(j.today) + ' picture' + (j.today === 1 ? '' : 's') + ' saved. Last at ' + esc(when.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })) + '.' : 'No pictures saved yet. The first ones come with the next hourly camera check.') + '</p>' +
        '<p class="fo-hint">The hourly camera health check takes one picture from each online camera; each one is kept in "AP Villas Camera Backup", one folder per day, and day folders older than the keep period go to the Drive trash. That is about 100 pictures a day for 4 cameras, well under 1 GB a month. These are photos, not video: for continuous video, use a memory card in each camera (the Recording button plays it). Turn the hourly health check on above, or no pictures are taken.</p>');
      $('#cb-save', w).onclick = function () { U.api('f.cb.save', { set: { on: $('#cb-on', w).value, keep_days: $('#cb-keep', w).value } }).then(function (r) { if (!r.ok) return toast(r.error, true); toast('Saved'); backup(w); }); };
    });
  }

  window.FoCamIntel = { incidents: incidents, insights: insights, zones: zones, settings: settings, recording: recording, backup: backup, recordings: recordings };
})();
