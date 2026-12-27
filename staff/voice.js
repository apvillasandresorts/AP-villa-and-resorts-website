/**
 * AP Villas staff app · reads the screen aloud (Hindi first) for a caretaker who finds reading hard.
 * Uses the phone's own text-to-speech (speechSynthesis, voice hi-IN). Nothing is sent anywhere.
 * While it speaks, a bar at the bottom shows the words being read (so they can also be read) and a big Stop button.
 * No Hindi voice on the phone: the words still show in the bar, with how to add the Hindi voice (Settings → Text-to-speech → Google → Hindi).
 * No speech at all in this browser: the words open large on the screen instead.
 */
(function () {
  'use strict';
  var SS = window.speechSynthesis, ok = !!(SS && window.SpeechSynthesisUtterance);
  var W = {
    hi: { stop: 'रोकें', no_hi: 'इस फ़ोन में हिंदी आवाज़ नहीं मिली। फ़ोन की Settings → भाषा (Language) → Text-to-speech → Google → हिंदी (Hindi) डाउनलोड करें।', no_tts: 'इस फ़ोन में बोलने वाली आवाज़ नहीं है। यहाँ पढ़ें:', close: 'बंद करें', reading: 'सुनाया जा रहा है…' },
    en: { stop: 'Stop', no_hi: 'This phone has no Hindi voice. Open Settings → Language → Text-to-speech → Google and download Hindi.', no_tts: 'This phone cannot speak. Read it here:', close: 'Close', reading: 'Reading aloud…' },
  };
  var voices = [], cur = null, bar = null, keep = 0, ANDROID = /Android/i.test(navigator.userAgent);
  function w(lang, k) { return (W[lang] || W.hi)[k]; }
  function loadVoices() { try { voices = SS.getVoices() || []; } catch (e) { voices = []; } }
  if (ok) { loadVoices(); if ('onvoiceschanged' in SS) SS.onvoiceschanged = loadVoices; }
  function pick(lang) {
    var want = lang === 'en' ? /^en[-_]IN/i : /^hi/i, alt = lang === 'en' ? /^en/i : null;
    var list = voices.filter(function (v) { return want.test(v.lang); });
    if (!list.length && alt) list = voices.filter(function (v) { return alt.test(v.lang); });
    list.sort(function (a, b) { return (/google/i.test(b.name) ? 1 : 0) - (/google/i.test(a.name) ? 1 : 0) || (b.localService ? 1 : 0) - (a.localService ? 1 : 0); });
    return list[0] || null;
  }
  function hasHindi() { return !!pick('hi'); }
  /** Text the voice reads well: rupees as words, dots and arrows as pauses, "2/5" as "5 में से 2". */
  function sayable(s, lang) {
    s = String(s == null ? '' : s).replace(/\s+/g, ' ');
    s = s.replace(/₹\s?([\d,]+)/g, function (m, n) { return n.replace(/,/g, '') + (lang === 'en' ? ' rupees' : ' रुपये'); });
    s = s.replace(/(\d+)\s?\/\s?(\d+)/g, lang === 'en' ? '$1 of $2' : '$2 में से $1');
    s = s.replace(/\s\/\s/g, lang === 'en' ? ' or ' : ' या ');
    s = s.replace(/\s?→\s?/g, lang === 'en' ? ' to ' : ' से ').replace(/[·•|]/g, ', ').replace(/[✓✔★⚠×]/g, ' ').replace(/\s+([,.।])/g, '$1');
    return s.trim();
  }
  /** Long text in short pieces (some phones stop after about 15 seconds of one piece). */
  function pieces(s) {
    var out = [];
    String(s).replace(/([।.!?])\s+/g, '$1\n').split(/\n+/).forEach(function (p) {
      p = p.trim(); if (!p) return;
      while (p.length > 200) { var cut = p.lastIndexOf(',', 200); if (cut < 60) cut = p.lastIndexOf(' ', 200); if (cut < 60) cut = 200; out.push(p.slice(0, cut + 1).trim()); p = p.slice(cut + 1).trim(); }
      if (p) out.push(p);
    });
    return out;
  }
  function showBar(lang, text, note) {
    if (!bar) { bar = document.createElement('div'); bar.className = 'st-voicebar'; bar.setAttribute('role', 'status'); document.body.appendChild(bar); }
    bar.innerHTML = '<div class="st-voicebar__txt"><span class="st-voicebar__wave" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span id="st-vb-t"></span>' + (note ? '<small></small>' : '') + '</div>' +
      '<button type="button" class="st-voicebar__stop" id="st-vb-x"><svg class="st-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v10H7z"/></svg>' + esc(w(lang, 'stop')) + '</button>';
    bar.querySelector('#st-vb-t').textContent = text || w(lang, 'reading');
    if (note) bar.querySelector('small').textContent = note;
    bar.querySelector('#st-vb-x').onclick = stop;
    document.body.classList.add('st-speaking');
  }
  function hideBar() { if (bar) { bar.remove(); bar = null; } document.body.classList.remove('st-speaking'); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function mark(btn, on) { if (btn && btn.classList) { btn.classList.toggle('is-speaking', on); btn.setAttribute('aria-pressed', on ? 'true' : 'false'); } }
  function stop() {
    var c = cur; cur = null; clearInterval(keep);
    if (ok) try { SS.cancel(); } catch (e) {}
    if (c) { mark(c.btn, false); if (c.onEnd) c.onEnd(true); }
    hideBar();
  }
  /** No speech in this browser: the words, large, in a panel the caretaker can read or show someone. */
  function fallback(text, lang) {
    var p = document.createElement('div'); p.className = 'st-sheet-wrap';
    p.innerHTML = '<div class="st-sheet st-voicefb" role="dialog" aria-modal="true"><p class="st-muted">' + esc(w(lang, 'no_tts')) + '</p><div class="st-voicefb__txt"></div><button class="st-btn st-btn--primary st-btn--big" data-x>' + esc(w(lang, 'close')) + '</button></div>';
    p.querySelector('.st-voicefb__txt').textContent = text;
    p.addEventListener('click', function (e) { if (e.target === p || e.target.closest('[data-x]')) { p.remove(); document.body.classList.remove('st-noscroll'); } });
    document.body.appendChild(p); document.body.classList.add('st-noscroll');
  }
  /**
   * Speak. parts: a string, or a list of { text, mark } (mark is passed to opt.onPart when that part starts, to light up a step).
   * Tapping the same button again stops it. opt: { lang, btn, onPart(mark), onEnd(stopped) }.
   */
  function say(parts, opt) {
    opt = opt || {}; var lang = opt.lang === 'en' ? 'en' : 'hi';
    if (cur && opt.btn && cur.btn === opt.btn) { stop(); return; }
    stop();
    if (typeof parts === 'string') parts = [{ text: parts }];
    var queue = []; parts.forEach(function (p) { pieces(sayable(p.text, lang)).forEach(function (x, i) { queue.push({ text: x, mark: i === 0 ? p.mark : undefined }); }); });
    if (!queue.length) return;
    if (!ok) { fallback(queue.map(function (q) { return q.text; }).join(' '), lang); return; }
    loadVoices();
    var v = pick(lang), note = '';
    if (lang === 'hi' && !v && voices.length) { note = w(lang, 'no_hi'); }
    var me = cur = { btn: opt.btn, onEnd: opt.onEnd }, i = 0;
    mark(opt.btn, true);
    showBar(lang, queue[0].text, note);
    function next() {
      if (cur !== me) return;
      if (i >= queue.length) { cur = null; clearInterval(keep); mark(me.btn, false); hideBar(); if (me.onEnd) me.onEnd(false); return; }
      var q = queue[i++], u = new SpeechSynthesisUtterance(q.text);
      u.lang = lang === 'en' ? 'en-IN' : 'hi-IN'; if (v) u.voice = v; u.rate = lang === 'en' ? 0.95 : 0.9; u.pitch = 1;
      u.onstart = function () { if (cur !== me) return; var t = bar && bar.querySelector('#st-vb-t'); if (t) t.textContent = q.text; if (q.mark !== undefined && opt.onPart) opt.onPart(q.mark); };
      u.onend = function () { next(); };
      u.onerror = function (e) { if (cur !== me) return; if (e && (e.error === 'interrupted' || e.error === 'canceled')) return; if (i === 1 && e && /not-allowed|synthesis-unavailable|language-unavailable|voice-unavailable/.test(e.error || '')) { stop(); fallback(queue.map(function (x) { return x.text; }).join(' '), lang); return; } next(); };
      SS.speak(u);
    }
    if (!ANDROID) { clearInterval(keep); keep = setInterval(function () { if (cur !== me) return clearInterval(keep); try { if (SS.speaking && !SS.paused) { SS.pause(); SS.resume(); } } catch (e) {} }, 10000); }
    next();
  }
  /** Read what is on part of the screen: headings, text, labels and buttons, in order, once each. */
  function textOf(el) {
    if (!el) return '';
    var seen = {}, out = [];
    var nodes = el.querySelectorAll('h1, h2, h3, h4, p, label, .st-warnline, .st-muted, .st-pill, .st-sum, .st-tile__lbl, button, a.st-btn, .st-empty, .st-hint, .st-mark, .st-bk__dates');
    Array.prototype.forEach.call(nodes, function (n) {
      if (n.closest('[aria-hidden="true"], .st-say, .st-sheet__x, .st-sheet__say, [hidden]') || n.offsetParent === null && n.getClientRects().length === 0) return;
      if (n.querySelector('h1, h2, h3, p, label, button') && n.tagName !== 'BUTTON' && n.tagName !== 'LABEL') return;   // read the inner parts instead
      var s = (n.tagName === 'LABEL' ? (n.firstChild && n.firstChild.nodeType === 3 ? n.firstChild.nodeValue : n.textContent) : (n.getAttribute('aria-label') && !n.textContent.trim() ? '' : n.textContent)) || '';
      s = s.replace(/\s+/g, ' ').trim(); if (!s || s.length < 2 || seen[s]) return; seen[s] = 1;
      out.push(/[।.!?:]$/.test(s) ? s : s + '।');
    });
    return out.join(' ');
  }
  function read(el, opt) { var s = textOf(el); if (s) say(s, opt); }
  window.addEventListener('pagehide', stop);
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); });
  window.StaffVoice = { ok: ok, say: say, stop: stop, read: read, textOf: textOf, hasHindi: hasHindi, sayable: sayable, speaking: function () { return !!cur; } };
})();
