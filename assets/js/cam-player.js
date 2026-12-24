/**
 * AP Villas · live camera player for Founder OS (/founder/) and the staff manager app (/staff/).
 * Plays the short-lived EZVIZ HLS address that the Founder OS server hands to a signed-in founder or manager (docs/founder-os/FoCameras.gs).
 * Safari / iPhone play HLS natively; other browsers use hls.js (assets/vendor/hls, Apache-2.0), loaded only when a camera is opened.
 * Nothing is recorded: the video goes from EZVIZ to this screen only, and stops when the player closes.
 *
 * ApCam.open({ title, sub, live: hd => Promise<{ ok, url, error, code, expires_in }>, snap: () => Promise<{ ok, image, error }>, ptz?: dir => Promise<{ ok, code, error }>, ai?: () => Promise<{ ok, note, error }>, L: labels })
 * stills: true opens in photo view (a fresh still every few seconds), for a camera that sends H.265 video, which browsers cannot play;
 *   any camera with snap can switch to it with the Photo view button.
 * ptz shows a turn / zoom pad (up, down, left, right, zoomin, zoomout) for cameras that can move; a fixed camera answers code 'no_ptz' and the pad hides.
 */
(function () {
  'use strict';
  var HLS_SRC = '/assets/vendor/hls/hls.light.min.js';
  var L0 = { loading: 'Connecting to the camera…', hd: 'HD', sd: 'Smooth', snap: 'Photo', full: 'Full screen', close: 'Close', mute: 'Sound off', unmute: 'Sound on', retry: 'Try again', live: 'LIVE', failed: 'The video could not be played. The camera may be offline, or its video encryption is on.', saved: 'Photo ready', download: 'Save photo', stills: 'Photo view', stills_on: 'A new photo every few seconds', turn: 'Turn', noptz: 'This camera cannot turn or zoom.', ai: 'AI look', ai_busy: 'The AI is looking…', ai_none: 'Nothing needs attention', people: 'people', vehicles: 'vehicles', gate_open: 'gate open', gate_closed: 'gate closed' };
  var hlsReady = null;
  function loadHls() {
    if (window.Hls) return Promise.resolve(window.Hls);
    if (hlsReady) return hlsReady;
    hlsReady = new Promise(function (res, rej) { var s = document.createElement('script'); s.src = HLS_SRC; s.async = true; s.onload = function () { res(window.Hls); }; s.onerror = function () { hlsReady = null; rej(new Error('player')); }; document.head.appendChild(s); });
    return hlsReady;
  }
  var CSS = '.apc-wrap{position:fixed;inset:0;z-index:9999;background:rgba(6,18,11,.92);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:max(12px,env(safe-area-inset-top)) 12px max(12px,env(safe-area-inset-bottom));animation:apcIn .3s ease both;font-family:inherit;color:#FAF6EE}' +
    '.apc-box{width:min(1100px,100%);display:flex;flex-direction:column;gap:10px}' +
    '.apc-head{display:flex;align-items:center;gap:10px}.apc-head b{font-size:18px;font-weight:600}.apc-head small{display:block;font-size:13px;opacity:.7;font-weight:400}.apc-head>div{flex:1;min-width:0}' +
    '.apc-live{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;letter-spacing:.06em;color:#fff;background:#B23B23;border-radius:999px;padding:3px 9px}.apc-live i{width:7px;height:7px;border-radius:50%;background:#fff;animation:apcBlink 1.4s infinite}' +
    '.apc-stage{position:relative;width:100%;aspect-ratio:16/9;background:#000;border-radius:16px;overflow:hidden;border:1px solid rgba(220,190,123,.3);box-shadow:0 30px 80px rgba(0,0,0,.5)}' +
    '.apc-stage video,.apc-stage img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000}' +
    '.apc-msg{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center;padding:20px;font-size:15px;line-height:1.5}' +
    '.apc-spin{width:34px;height:34px;border-radius:50%;border:3px solid rgba(220,190,123,.25);border-top-color:#DCBE7B;animation:apcSpin .9s linear infinite}' +
    '.apc-bar{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}' +
    '.apc-btn{font:inherit;font-size:14px;font-weight:600;color:#FAF6EE;background:rgba(220,190,123,.12);border:1px solid rgba(220,190,123,.35);border-radius:999px;padding:9px 16px;cursor:pointer;min-height:40px;text-decoration:none;display:inline-flex;align-items:center}' +
    '.apc-btn:hover,.apc-btn:focus-visible{background:rgba(220,190,123,.25);outline:none}.apc-btn[aria-pressed=true]{background:#DCBE7B;color:#0E2618}.apc-x{margin-left:auto}' +
    '.apc-pad{position:absolute;right:12px;bottom:12px;display:grid;grid-template-columns:repeat(3,40px);grid-template-rows:repeat(3,40px);gap:4px;z-index:2}.apc-pad[hidden]{display:none}' +
    '.apc-pad button{font:inherit;font-size:16px;color:#FAF6EE;background:rgba(14,38,24,.72);border:1px solid rgba(220,190,123,.45);border-radius:12px;cursor:pointer;backdrop-filter:blur(4px)}.apc-pad button:active,.apc-pad button:focus-visible{background:#DCBE7B;color:#0E2618;outline:none}.apc-pad button:disabled{opacity:.5}' +
    '.apc-ai{background:rgba(14,38,24,.6);border:1px solid rgba(220,190,123,.3);border-radius:14px;padding:10px 14px;font-size:14px;line-height:1.5}.apc-ai b{color:#DCBE7B}.apc-ai .hi{color:#FFB4A2}' +
    '@keyframes apcIn{from{opacity:0}}@keyframes apcSpin{to{transform:rotate(360deg)}}@keyframes apcBlink{50%{opacity:.25}}' +
    '@media (max-width:560px){.apc-pad{grid-template-columns:repeat(3,34px);grid-template-rows:repeat(3,34px);right:8px;bottom:8px}.apc-pad button{font-size:14px;border-radius:10px}}' +
    '@media (prefers-reduced-motion:reduce){.apc-wrap,.apc-live i{animation:none}.apc-spin{animation-duration:3s}}';
  function css() { if (document.getElementById('apc-css')) return; var s = document.createElement('style'); s.id = 'apc-css'; s.textContent = CSS; document.head.appendChild(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function open(o) {
    css();
    var L = Object.assign({}, L0, o.L || {}), hd = false, hls = null, timer = 0, closed = false, tries = 0, stillMode = !!(o.stills && o.snap), stillTimer = 0, stillN = 0;
    var w = document.createElement('div'); w.className = 'apc-wrap'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); w.setAttribute('aria-label', o.title || 'Camera');
    w.innerHTML = '<div class="apc-box"><div class="apc-head"><div><b>' + esc(o.title) + '</b>' + (o.sub ? '<small>' + esc(o.sub) + '</small>' : '') + '</div><span class="apc-live" hidden><i></i>' + esc(L.live) + '</span><button class="apc-btn apc-x" data-a="close">' + esc(L.close) + '</button></div>' +
      '<div class="apc-stage"><video playsinline muted autoplay></video><div class="apc-msg"><div class="apc-spin"></div><span>' + esc(L.loading) + '</span></div>' +
      (o.ptz ? '<div class="apc-pad" role="group" aria-label="' + esc(L.turn) + '"><span></span><button data-p="up" aria-label="up">▲</button><button data-p="zoomin" aria-label="zoom in">+</button><button data-p="left" aria-label="left">◀</button><span></span><button data-p="right" aria-label="right">▶</button><button data-p="zoomout" aria-label="zoom out">−</button><button data-p="down" aria-label="down">▼</button><span></span></div>' : '') + '</div>' +
      (o.ai ? '<div class="apc-ai" hidden></div>' : '') +
      '<div class="apc-bar"><button class="apc-btn" data-a="q" aria-pressed="false">' + esc(L.hd) + '</button><button class="apc-btn" data-a="mute">' + esc(L.unmute) + '</button>' + (o.snap ? '<button class="apc-btn" data-a="snap">' + esc(L.snap) + '</button>' : '') + (o.ai ? '<button class="apc-btn" data-a="ai">' + esc(L.ai) + '</button>' : '') + (o.snap ? '<button class="apc-btn" data-a="stills" aria-pressed="' + stillMode + '">' + esc(L.stills) + '</button>' : '') + '<button class="apc-btn" data-a="full">' + esc(L.full) + '</button></div></div>';
    document.body.appendChild(w); document.body.style.overflow = 'hidden';
    var v = w.querySelector('video'), msg = w.querySelector('.apc-msg'), badge = w.querySelector('.apc-live'), stage = w.querySelector('.apc-stage');
    function say(t, retry) { msg.style.cssText = ''; msg.hidden = false; msg.innerHTML = '<span>' + esc(t) + '</span>' + (retry ? '<button class="apc-btn" data-a="retry">' + esc(L.retry) + '</button>' : ''); badge.hidden = true; }
    function busy() { msg.style.cssText = ''; msg.hidden = false; msg.innerHTML = '<div class="apc-spin"></div><span>' + esc(L.loading) + '</span>'; }
    function stop() { clearTimeout(timer); clearTimeout(stillTimer); if (hls) { try { hls.destroy(); } catch (e) {} hls = null; } try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {} }
    /** Photo view: a fresh still every few seconds (about 3 minutes, then it waits for a tap so the camera is not asked forever). */
    function stills() {
      stop(); badge.hidden = true; stillN = 0; busy();
      var shot = function () {
        if (closed || !stillMode) return;
        o.snap().then(function (j) {
          if (closed || !stillMode) return;
          if (!j || j.ok === false || !j.image) { say((j && j.error) || L.failed, true); return; }
          var im = stage.querySelector('img'); if (!im) { im = document.createElement('img'); im.alt = o.title || ''; stage.insertBefore(im, msg); }
          im.src = j.image; msg.hidden = false; msg.style.cssText = 'inset:auto 0 10px 0;justify-content:flex-start;flex-direction:row;padding:0 12px;pointer-events:none';
          msg.innerHTML = '<span class="apc-live" style="background:#1F4D3A"><i></i>' + esc(L.stills_on) + ' · ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' }) + '</span>';
          if (++stillN < 36) stillTimer = setTimeout(shot, 5000);
          else { msg.style.cssText = 'inset:auto 0 10px 0;justify-content:center;flex-direction:row'; msg.innerHTML = '<button class="apc-btn" data-a="stills-go">' + esc(L.stills_on) + '</button>'; }
        }, function () { if (!closed) say(L.failed, true); });
      };
      shot();
    }
    function play() {
      if (stillMode) { stills(); return; }
      stop(); busy(); var old = stage.querySelector('img'); if (old) old.remove();
      o.live(hd).then(function (j) {
        if (closed) return;
        if (!j || j.ok === false || !j.url) { say((j && j.error) || L.failed, !(j && (j.code === 'encrypted' || j.code === 'setup'))); return; }
        var url = j.url, renew = Math.max(60, (j.expires_in || 600) - 45) * 1000;
        timer = setTimeout(function () { if (!closed) play(); }, renew);   // a fresh address before this one runs out
        var native = v.canPlayType('application/vnd.apple.mpegurl') && !window.MediaSource && !window.ManagedMediaSource;
        var go = function () { v.play().catch(function () {}); };
        if (native) { v.src = url; v.addEventListener('loadedmetadata', go, { once: true }); return; }
        loadHls().then(function (Hls) {
          if (closed) return;
          if (!Hls || !Hls.isSupported()) { v.src = url; go(); return; }
          hls = new Hls({ enableWorker: false, lowLatencyMode: false, liveSyncDurationCount: 3, manifestLoadingMaxRetry: 2, levelLoadingMaxRetry: 2, fragLoadingMaxRetry: 3 });
          hls.on(Hls.Events.MANIFEST_PARSED, go);
          hls.on(Hls.Events.ERROR, function (e, d) {
            if (!d || !d.fatal) return;
            if (d.type === Hls.ErrorTypes.MEDIA_ERROR) { try { hls.recoverMediaError(); return; } catch (x) {} }
            if (tries++ < 1) { play(); return; }   // the address may have run out: ask for a new one once
            stop(); say(L.failed, true);
          });
          hls.loadSource(url); hls.attachMedia(v);
        }, function () { say(L.failed, true); });
      }, function () { if (!closed) say(L.failed, true); });
    }
    v.addEventListener('playing', function () { msg.hidden = true; badge.hidden = false; tries = 0; });
    v.addEventListener('error', function () { if (!hls && !closed) say(L.failed, true); });
    function close() { if (closed) return; closed = true; stop(); w.remove(); document.body.style.overflow = ''; document.removeEventListener('keydown', key); if (o.onClose) o.onClose(); }
    function key(e) { if (e.key === 'Escape') close(); }
    function aiBox(html) { var x = w.querySelector('.apc-ai'); if (!x) { x = document.createElement('div'); x.className = 'apc-ai'; w.querySelector('.apc-bar').before(x); } x.hidden = false; x.innerHTML = html; }
    document.addEventListener('keydown', key);
    w.addEventListener('click', function (e) {
      var pb = e.target.closest('[data-p]');
      if (pb && o.ptz) {
        var pad = w.querySelector('.apc-pad'), all = pad.querySelectorAll('button'); all.forEach(function (x) { x.disabled = true; });
        o.ptz(pb.dataset.p).then(function (j) { all.forEach(function (x) { x.disabled = false; }); if (closed || !j || j.ok !== false) return; if (j.code === 'no_ptz') { pad.hidden = true; aiBox(esc(L.noptz)); } else aiBox(esc(j.error || L.failed)); }, function () { all.forEach(function (x) { x.disabled = false; }); });
        return;
      }
      var b = e.target.closest('[data-a]'); if (!b) { if (e.target === w) close(); return; }
      var a = b.dataset.a;
      if (a === 'close') close();
      else if (a === 'retry') { tries = 0; play(); }
      else if (a === 'stills' || a === 'stills-go') { if (a === 'stills') stillMode = !stillMode; var sb = w.querySelector('[data-a=stills]'); if (sb) sb.setAttribute('aria-pressed', String(stillMode)); if (!stillMode) { var oi = stage.querySelector('img'); if (oi) oi.remove(); } tries = 0; play(); }
      else if (a === 'q') { hd = !hd; b.setAttribute('aria-pressed', String(hd)); tries = 0; play(); }
      else if (a === 'ai') {
        b.disabled = true; aiBox(esc(L.ai_busy));
        o.ai().then(function (j) {
          b.disabled = false; if (closed) return;
          if (!j || j.ok === false || !j.note) { aiBox(esc((j && j.error) || L.failed)); return; }
          var n = j.note, facts = [n.people ? n.people + ' ' + L.people : '', n.vehicles ? n.vehicles + ' ' + L.vehicles : '', n.gate ? L['gate_' + n.gate] : ''].filter(String).join(' · ');
          aiBox('<b>' + esc(L.ai) + ':</b> ' + esc(n.scene || n.scene_en || '') + (facts ? ' · ' + esc(facts) : '') + '<br>' + ((n.concerns || []).length ? n.concerns.map(function (c) { return '<span class="' + (c.severity === 'high' ? 'hi' : '') + '">⚠ ' + esc(c.text || c.en) + '</span>'; }).join('<br>') : esc(L.ai_none)));
        }, function () { b.disabled = false; aiBox(esc(L.failed)); });
      }
      else if (a === 'mute') { v.muted = !v.muted; b.textContent = v.muted ? L.unmute : L.mute; }
      else if (a === 'full') { var el = stage; if (v.webkitEnterFullscreen && !el.requestFullscreen) v.webkitEnterFullscreen(); else if (el.requestFullscreen) el.requestFullscreen().catch(function () { if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); }); }
      else if (a === 'snap') {
        b.disabled = true;
        o.snap().then(function (j) {
          b.disabled = false; if (closed) return;
          if (!j || j.ok === false || !j.image) { say((j && j.error) || L.failed, true); return; }
          stop(); badge.hidden = true; msg.hidden = true;
          var im = document.createElement('img'); im.src = j.image; im.alt = o.title || ''; stage.appendChild(im);
          msg.hidden = false; msg.style.cssText = 'inset:auto 0 12px 0;justify-content:flex-end;flex-direction:row'; msg.innerHTML = '<a class="apc-btn" download="' + esc((o.title || 'camera').replace(/[^\w-]+/g, '-')) + '.jpg" href="' + j.image + '">' + esc(L.download) + '</a><button class="apc-btn" data-a="retry">' + esc(L.live) + '</button>';
        }, function () { b.disabled = false; });
      }
    });
    w.querySelector('[data-a=close]').focus();
    play();
    return { close: close };
  }
  window.ApCam = { open: open };
})();
