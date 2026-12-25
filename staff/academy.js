/**
 * AP Villas staff app · training academy, the "सीखें" (Learn) tab (back end: docs/founder-os/FoAcademy.gs, actions f.st.ac.*).
 *   Courses: four levels (Foundation → Beginner → Intermediate → Advanced). Each has Hindi lessons; "पढ़ लिया" marks a lesson read.
 *            When every lesson of a level is read (and the level before is passed) the exam opens. The server grades it and keeps
 *            every attempt; the owner sees the scores in Founder OS and adds his own practical evaluation.
 *   Manuals: step-by-step guides (washing, toilet, mopping, …) with the products to use. The owner can change the product list in
 *            Founder OS; his list shows here instead of the general one.
 * The lesson text is in staff/academy-data.js (generated, loaded only when this tab opens). Any lesson or manual can be read aloud.
 * Wired from app.js with StaffAcademy.init({...helpers}).
 */
(function () {
  'use strict';
  var H = null;   // helpers from app.js: t, esc, api, sheet, close, toast, errText, icon, lang, demo
  var SRC = (document.currentScript && document.currentScript.getAttribute('data-content')) || 'academy-data.js';
  var A = { data: null, home: null, tab: 'courses', course: null, loading: null };
  var W = {
    hi: {
      tab: 'सीखें', title: 'प्रशिक्षण केंद्र', sub: 'कोर्स पढ़ें, परीक्षा दें, और काम के मैनुअल देखें।', s_courses: 'कोर्स', s_manuals: 'मैनुअल',
      level: 'स्तर {n}', lessons: '{n} पाठ', read_of: '{a}/{b} पाठ पढ़े', mins: '{n} मिनट', passed: 'पास ✓ {p}%', best: 'सबसे अच्छा {p}%', not_yet: 'परीक्षा बाकी',
      locked_prev: 'पहले "{name}" पास करें', locked_read: 'परीक्षा के लिए पहले सभी पाठ पढ़ें', locked_limit: 'आज की {n} कोशिशें पूरी। कल फिर कोशिश करें।',
      open: 'खोलें', back: 'वापस', exam: 'परीक्षा दें', exam_again: 'परीक्षा फिर से दें', exam_h: '{name}: परीक्षा', exam_help: '{n} सवाल। हर सवाल का एक सही जवाब चुनें। पास होने के लिए {p}% चाहिए।',
      answered: 'जवाब दिए: {a}/{b}', submit: 'जवाब जमा करें', need_all: 'सभी सवालों के जवाब दें।', result_pass: 'बधाई हो! आप पास हो गए', result_fail: 'इस बार पास नहीं हुए',
      score: '{s}/{t} सही · {p}%', your: 'आपका जवाब', right: 'सही जवाब', review_h: 'जवाब देखें', fail_help: 'गलत जवाब वाले पाठ फिर से पढ़ें और दोबारा कोशिश करें। आज {n} कोशिशें बाकी।',
      fail_none: 'आज की कोशिशें पूरी। पाठ फिर से पढ़ें और कल कोशिश करें।', owner_eval: 'मालिक की जाँच', ev_pass: 'पास', ev_redo: 'फिर से सीखें', attempts: '{n} बार परीक्षा दी',
      mark_read: 'पढ़ लिया ✓', is_read: 'पढ़ा हुआ ✓', next: 'अगला पाठ', done_course: 'सभी पाठ पूरे! अब परीक्षा दे सकते हैं।', listen: 'सुनें', stop: 'रोकें',
      say: 'ऐसे बोलें', purpose: 'किसलिए', when: 'कब करें', materials: 'सामग्री (हम क्या इस्तेमाल करते हैं)', owner_note: 'मालिक की बात', steps: 'तरीका, कदम दर कदम', donts: 'ये न करें',
      loading: 'खुल रहा है…', e_load: 'प्रशिक्षण नहीं खुला। इंटरनेट देखें और फिर कोशिश करें।', retry: 'फिर कोशिश करें', progress: '{a} में से {b} स्तर पास',
      e_lessons: 'पहले इस कोर्स के सभी पाठ पढ़ें।', e_previous: 'पहले पिछला स्तर पास करें।', e_limit: 'आज की कोशिशें पूरी। कल फिर कोशिश करें।', e_answers: 'सभी सवालों के जवाब दें।', e_old: 'कोर्स बदल गया है। ऐप दोबारा खोलें।',
      sure_leave: 'परीक्षा बीच में छोड़ें? आपके जवाब सेव नहीं होंगे।',
    },
    en: {
      tab: 'Learn', title: 'Training centre', sub: 'Read the courses, take the exams and see the work manuals.', s_courses: 'Courses', s_manuals: 'Manuals',
      level: 'Level {n}', lessons: '{n} lessons', read_of: '{a}/{b} lessons read', mins: '{n} min', passed: 'Passed ✓ {p}%', best: 'Best {p}%', not_yet: 'Exam not taken',
      locked_prev: 'Pass "{name}" first', locked_read: 'Read every lesson to open the exam', locked_limit: 'All {n} attempts used today. Try again tomorrow.',
      open: 'Open', back: 'Back', exam: 'Take the exam', exam_again: 'Take the exam again', exam_h: '{name}: exam', exam_help: '{n} questions. Pick the one right answer for each. You need {p}% to pass.',
      answered: 'Answered: {a}/{b}', submit: 'Submit answers', need_all: 'Answer every question.', result_pass: 'Well done! You passed', result_fail: 'Not passed this time',
      score: '{s}/{t} right · {p}%', your: 'Your answer', right: 'Right answer', review_h: 'See the answers', fail_help: 'Read the lessons again and try again. {n} attempts left today.',
      fail_none: 'No attempts left today. Read the lessons again and try tomorrow.', owner_eval: "Owner's check", ev_pass: 'passed', ev_redo: 'learn again', attempts: '{n} attempt(s)',
      mark_read: 'I have read this ✓', is_read: 'Read ✓', next: 'Next lesson', done_course: 'All lessons read! You can take the exam now.', listen: 'Listen', stop: 'Stop',
      say: 'Say it like this', purpose: 'What it is for', when: 'When', materials: 'What we use', owner_note: "Owner's note", steps: 'Step by step', donts: "Don't",
      loading: 'Opening…', e_load: 'Training did not open. Check the internet and try again.', retry: 'Try again', progress: '{b} of {a} levels passed',
      e_lessons: 'Read every lesson of this course first.', e_previous: 'Pass the previous level first.', e_limit: 'No attempts left today. Try again tomorrow.', e_answers: 'Answer every question.', e_old: 'The course has changed. Open the app again.',
      sure_leave: 'Leave the exam? Your answers will not be saved.',
    },
  };
  var BOOK = 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h7M8 11h7', CAP = 'M2 9l10-5 10 5-10 5zM6 11v5c2 2 10 2 12 0v-5M22 9v6', SPK = 'M4 9h4l5-4v14l-5-4H4zM17 9a4 4 0 0 1 0 6M19.5 6.5a8 8 0 0 1 0 11',
    LOCK = 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4', TIP = 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.6.6 1 1.4 1 2.5h6c0-1.1.4-1.9 1-2.5A6 6 0 0 0 12 3z', WARN = 'M12 3l10 18H2zM12 10v4M12 17h.01';
  function w(k, o) { var d = W[H && H.lang() === 'en' ? 'en' : 'hi'], s = d[k] != null ? d[k] : W.hi[k] || k; return String(s).replace(/\{(\w+)\}/g, function (m, x) { return o && o[x] != null ? o[x] : m; }); }
  function esc(s) { return H.esc(s); }
  function ic(d) { return '<svg class="st-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  function errOf(j) { var k = 'e_' + (j && j.code || ''); return W.hi[k] ? w(k) : H.errText(j); }
  function demo() { return H.demo ? H.demo() : /[?&]demo=1\b/.test(location.search); }

  // ------------------------------------------------------------ data ------------------------------------------------------------
  function script(src) { return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
  function content() {
    if (window.StaffAcademyData) return Promise.resolve(window.StaffAcademyData);
    return script('/staff/' + SRC).then(function () { return window.StaffAcademyData; });
  }
  function api(action, body) {
    if (!demo()) return H.api(action, body);
    return (window.StaffAcademyDemo ? Promise.resolve() : script('/staff/academy-demo.js')).then(function () { return window.StaffAcademyDemo.api(action, body || {}); });
  }
  function load(force) {
    if (A.loading && !force) return A.loading;
    A.loading = Promise.all([content(), api('f.st.ac.home', {})]).then(function (r) {
      A.data = r[0]; if (!r[1] || !r[1].ok) { A.loading = null; throw r[1]; }
      A.home = r[1]; return A;
    }, function (e) { A.loading = null; throw e; });
    return A.loading;
  }
  function course(id) { return (A.data.courses || []).filter(function (c) { return c.id === id; })[0]; }
  function prog(id) { return (A.home.progress.courses || {})[id] || { read: 0, lessons: 0, attempts: 0 }; }
  function isRead(lid) { return (A.home.progress.read || []).indexOf(lid) >= 0; }

  // ------------------------------------------------------------ the tab ------------------------------------------------------------
  var EL = null;
  function view(el) {
    EL = el;
    if (A.home && A.data) return draw();
    el.innerHTML = '<section class="st-sec"><p class="st-empty">' + esc(w('loading')) + '</p></section>';
    load().then(function () { if (EL === el) draw(); }, function (j) {
      el.innerHTML = '<section class="st-sec"><p class="st-empty">' + esc(j && j.code ? errOf(j) : w('e_load')) + '</p><button class="st-btn st-btn--primary" id="ac-retry">' + esc(w('retry')) + '</button></section>';
      $('#ac-retry', el).onclick = function () { view(el); };
    });
  }
  function draw() {
    if (!EL || !EL.isConnected) return;
    if (A.course) return drawCourse(course(A.course));
    var passed = A.data.courses.filter(function (c) { return prog(c.id).passed; }).length;
    EL.innerHTML = '<section class="st-sec ac">' +
      '<div class="ac-hero">' + ic(CAP) + '<div><h2>' + esc(w('title')) + '</h2><p class="st-muted st-small">' + esc(w('sub')) + '</p>' +
      '<div class="ac-bar"><i style="width:' + Math.round(100 * passed / A.data.courses.length) + '%"></i></div><p class="st-small"><b>' + esc(w('progress', { a: A.data.courses.length, b: passed })) + '</b></p></div></div>' +
      '<div class="st-seg ac-seg" role="tablist"><button data-act="courses" aria-pressed="' + (A.tab === 'courses') + '">' + esc(w('s_courses')) + '</button><button data-act="manuals" aria-pressed="' + (A.tab === 'manuals') + '">' + esc(w('s_manuals')) + '</button></div>' +
      (A.tab === 'courses' ? A.data.courses.map(courseCard).join('') : A.data.manuals.map(manualCard).join('')) + '</section>';
    $$('[data-act]', EL).forEach(function (b) { b.onclick = function () { A.tab = b.dataset.act; draw(); }; });
    $$('[data-course]', EL).forEach(function (b) { b.onclick = function () { A.course = b.dataset.course; draw(); window.scrollTo(0, 0); }; });
    $$('[data-manual]', EL).forEach(function (b) { b.onclick = function () { openManual(b.dataset.manual); }; });
  }
  function status(c) {
    var p = prog(c.id);
    if (p.passed) return '<span class="st-pill st-pill--ok">' + esc(w('passed', { p: p.best })) + '</span>';
    if (p.block === 'previous') { var pv = A.data.courses.filter(function (x) { return x.level === c.level - 1; })[0]; return '<span class="st-pill st-pill--muted">' + ic(LOCK) + esc(w('locked_prev', { name: pv ? pv.hi : '' })) + '</span>'; }
    if (p.attempts) return '<span class="st-pill st-pill--warn">' + esc(w('best', { p: p.best })) + '</span>';
    return '<span class="st-pill st-pill--muted">' + esc(w('not_yet')) + '</span>';
  }
  function evalLine(p) {
    if (!p.eval) return '';
    return '<div class="ac-eval">' + esc(w('owner_eval')) + ': <span class="ac-stars">' + '★★★★★'.slice(0, p.eval.rating) + '<i>' + '★★★★★'.slice(p.eval.rating) + '</i></span> · ' + esc(p.eval.result === 'pass' ? w('ev_pass') : w('ev_redo')) + (p.eval.note ? '<br><span class="st-muted st-small">' + esc(p.eval.note) + '</span>' : '') + '</div>';
  }
  function courseCard(c) {
    var p = prog(c.id), pct = Math.round(100 * (p.read || 0) / (c.lessons.length || 1));
    return '<button class="st-card ac-card ac-lv' + c.level + (p.passed ? ' is-done' : '') + '" data-course="' + esc(c.id) + '"><div class="ac-card__top"><span class="ac-lv">' + esc(w('level', { n: c.level })) + ' · ' + esc(c.hi) + '</span>' + status(c) + '</div>' +
      '<h3>' + esc(c.title_hi) + '</h3><p class="st-muted st-small">' + esc(c.about_hi) + '</p><div class="ac-bar"><i style="width:' + pct + '%"></i></div><p class="st-small">' + esc(w('read_of', { a: p.read || 0, b: c.lessons.length })) + (p.attempts ? ' · ' + esc(w('attempts', { n: p.attempts })) : '') + '</p>' + evalLine(p) + '</button>';
  }
  function manualCard(m) {
    return '<button class="st-card ac-card ac-man" data-manual="' + esc(m.id) + '">' + ic(BOOK) + '<div><h3>' + esc(m.hi) + '</h3><p class="st-muted st-small">' + esc(m.purpose_hi) + '</p></div></button>';
  }
  function drawCourse(c) {
    if (!c) { A.course = null; return draw(); }
    var p = prog(c.id), blk = p.block;
    var exam = blk === 'lessons' ? '<p class="ac-lock">' + ic(LOCK) + esc(w('locked_read')) + '</p>'
      : blk === 'previous' ? '<p class="ac-lock">' + ic(LOCK) + esc(w('locked_prev', { name: (A.data.courses.filter(function (x) { return x.level === c.level - 1; })[0] || {}).hi || '' })) + '</p>'
      : blk === 'limit' ? '<p class="ac-lock">' + esc(w('locked_limit', { n: A.home.per_day })) + '</p>'
      : '<button class="st-btn st-btn--gold st-btn--big" id="ac-exam">' + ic(CAP) + esc(p.attempts ? w('exam_again') : w('exam')) + '</button>';
    EL.innerHTML = '<section class="st-sec ac"><button class="st-btn st-btn--soft st-btn--sm" id="ac-back">← ' + esc(w('back')) + '</button>' +
      '<div class="st-card ac-card ac-lv' + c.level + '"><div class="ac-card__top"><span class="ac-lv">' + esc(w('level', { n: c.level })) + ' · ' + esc(c.hi) + '</span>' + status(c) + '</div><h2>' + esc(c.title_hi) + '</h2><p class="st-muted st-small">' + esc(c.about_hi) + '</p>' +
      (p.last ? '<p class="st-small">' + esc(w('score', { s: p.last.score, t: p.last.total, p: p.last.pct })) + ' · ' + esc(H.dm ? H.dm(p.last.at) : String(p.last.at).slice(0, 10)) + '</p>' : '') + evalLine(p) + '</div>' +
      '<ol class="ac-lessons">' + c.lessons.map(function (l, i) {
        return '<li><button class="ac-lesson' + (isRead(l.id) ? ' is-read' : '') + '" data-lesson="' + i + '"><span class="ac-num">' + (isRead(l.id) ? '✓' : i + 1) + '</span><span><b>' + esc(l.hi) + '</b><small class="st-muted">' + esc(w('mins', { n: l.mins || 5 })) + '</small></span></button></li>';
      }).join('') + '</ol>' + exam + '</section>';
    $('#ac-back', EL).onclick = function () { A.course = null; draw(); window.scrollTo(0, 0); };
    $$('[data-lesson]', EL).forEach(function (b) { b.onclick = function () { openLesson(c, Number(b.dataset.lesson)); }; });
    var ex = $('#ac-exam', EL); if (ex) ex.onclick = function () { openExam(c); };
  }

  // ------------------------------------------------------------ reading ------------------------------------------------------------
  function blocks(list) {
    return list.map(function (b) {
      var o = '';
      if (b.h) o += '<h3>' + esc(b.h) + '</h3>';
      if (b.p) o += '<p>' + esc(b.p) + '</p>';
      if (b.li) o += '<ul>' + b.li.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
      if (b.steps) o += '<ol class="ac-steps">' + b.steps.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>';
      if (b.say) o += '<div class="ac-say"><b>' + esc(w('say')) + ':</b>' + b.say.map(function (x) { return '<q>' + esc(x) + '</q>'; }).join('') + '</div>';
      if (b.tip) o += '<div class="ac-tip">' + ic(TIP) + '<span>' + esc(b.tip) + '</span></div>';
      if (b.warn) o += '<div class="ac-warn">' + ic(WARN) + '<span>' + esc(b.warn) + '</span></div>';
      return o;
    }).join('');
  }
  function plain(list) {
    return list.map(function (b) { return [b.h, b.p].concat(b.li || [], b.steps || [], b.say || [], b.tip ? [b.tip] : [], b.warn ? [b.warn] : []).filter(Boolean).join('। '); }).join('। ');
  }
  // read aloud with the phone's own Hindi voice (nothing leaves the phone)
  var talking = null;
  function speakBtn() { return 'speechSynthesis' in window ? '<button class="st-btn st-btn--soft st-btn--sm ac-speak">' + ic(SPK) + '<span>' + esc(w('listen')) + '</span></button>' : ''; }
  function wireSpeak(p, text) {
    var b = $('.ac-speak', p); if (!b) return;
    b.onclick = function () {
      var ss = window.speechSynthesis;
      if (talking) { ss.cancel(); talking = null; $('span', b).textContent = w('listen'); return; }
      var parts = String(text).match(/[^।.!?]+[।.!?]?/g) || [text], voice = (ss.getVoices() || []).filter(function (v) { return /^hi/i.test(v.lang); })[0];
      talking = b; $('span', b).textContent = w('stop'); ss.cancel();
      parts.forEach(function (s, i) {
        var u = new SpeechSynthesisUtterance(s.trim()); u.lang = 'hi-IN'; u.rate = 0.95; if (voice) u.voice = voice;
        if (i === parts.length - 1) u.onend = function () { if (talking === b) { talking = null; $('span', b).textContent = w('listen'); } };
        ss.speak(u);
      });
    };
  }
  function stopTalk() { if (talking && window.speechSynthesis) window.speechSynthesis.cancel(); talking = null; }
  function closeSheet(p) { stopTalk(); H.close(p); }
  function openLesson(c, i) {
    var l = c.lessons[i]; if (!l) return;
    var p = H.sheet('<div class="ac-read"><p class="ac-lv">' + esc(w('level', { n: c.level })) + ' · ' + esc(c.hi) + ' · ' + (i + 1) + '/' + c.lessons.length + '</p><h2>' + esc(l.hi) + '</h2>' + speakBtn() + blocks(l.body) +
      '<div class="st-row ac-foot">' + (isRead(l.id) ? '<span class="st-pill st-pill--ok">' + esc(w('is_read')) + '</span>' : '<button class="st-btn st-btn--primary st-btn--grow" id="ac-read">' + esc(w('mark_read')) + '</button>') +
      (i + 1 < c.lessons.length ? '<button class="st-btn st-btn--grow" id="ac-next">' + esc(w('next')) + ' →</button>' : '') + '</div></div>', 'st-sheet--full');
    p.addEventListener('click', function (e) { if (e.target === p || e.target.closest('[data-x]')) stopTalk(); });
    wireSpeak(p, l.hi + '। ' + plain(l.body));
    var rd = $('#ac-read', p);
    if (rd) rd.onclick = function () {
      rd.disabled = true;
      api('f.st.ac.read', { lesson_id: l.id }).then(function (j) {
        if (!j.ok) { rd.disabled = false; return H.toast(errOf(j), true); }
        A.home.progress.read = j.read; A.home.progress.courses[c.id] = j.course;
        rd.outerHTML = '<span class="st-pill st-pill--ok">' + esc(w('is_read')) + '</span>';
        if (j.course.read >= j.course.lessons) H.toast(w('done_course'));
        draw();
      }, function () { rd.disabled = false; H.toast(w('e_load'), true); });
    };
    var nx = $('#ac-next', p); if (nx) nx.onclick = function () { closeSheet(p); openLesson(c, i + 1); };
  }
  function openManual(id) {
    var m = A.data.manuals.filter(function (x) { return x.id === id; })[0]; if (!m) return;
    var own = (A.home.manuals || {})[id], mats = own && own.materials && own.materials.length ? own.materials : m.materials, note = own && own.note;
    var p = H.sheet('<div class="ac-read"><p class="ac-lv">' + esc(w('s_manuals')) + '</p><h2>' + esc(m.hi) + '</h2>' + speakBtn() +
      '<h3>' + esc(w('purpose')) + '</h3><p>' + esc(m.purpose_hi) + '</p><h3>' + esc(w('when')) + '</h3><p>' + esc(m.when_hi) + '</p>' +
      '<h3>' + esc(w('materials')) + '</h3><ul class="ac-mats">' + mats.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' +
      (note ? '<div class="ac-tip">' + ic(TIP) + '<span><b>' + esc(w('owner_note')) + ':</b> ' + esc(note) + '</span></div>' : '') +
      '<h3>' + esc(w('steps')) + '</h3><ol class="ac-steps">' + m.steps.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>' +
      '<div class="ac-warn">' + ic(WARN) + '<span><b>' + esc(w('donts')) + ':</b><br>' + m.donts.map(esc).join('<br>') + '</span></div></div>', 'st-sheet--full');
    p.addEventListener('click', function (e) { if (e.target === p || e.target.closest('[data-x]')) stopTalk(); });
    wireSpeak(p, [m.hi, m.purpose_hi, w('when'), m.when_hi, w('materials')].concat(mats, [w('steps')], m.steps, [w('donts')], m.donts).join('। '));
  }

  // ------------------------------------------------------------ exam ------------------------------------------------------------
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  function range(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; }
  function openExam(c) {
    var order = shuffle(range(c.exam.length)), opts = c.exam.map(function (q) { return shuffle(range(q.o.length)); }), ans = c.exam.map(function () { return -1; });
    var cid = 'ac' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), done = false;
    var p = H.sheet('<div class="ac-read ac-exam"><p class="ac-lv">' + esc(w('level', { n: c.level })) + ' · ' + esc(c.hi) + '</p><h2>' + esc(w('exam_h', { name: c.hi })) + '</h2><p class="st-muted">' + esc(w('exam_help', { n: c.exam.length, p: A.home.pass })) + '</p>' +
      order.map(function (qi, n) {
        var q = c.exam[qi];
        return '<fieldset class="st-card ac-q" data-q="' + qi + '"><legend><b>' + (n + 1) + '.</b> ' + esc(q.q) + '</legend>' + opts[qi].map(function (oi) {
          return '<button type="button" class="ac-opt" data-o="' + oi + '" aria-pressed="false">' + esc(q.o[oi]) + '</button>';
        }).join('') + '</fieldset>';
      }).join('') +
      '<div class="ac-submit"><span class="st-small" id="ac-n">' + esc(w('answered', { a: 0, b: c.exam.length })) + '</span><div class="st-err" id="ac-e"></div><button class="st-btn st-btn--primary st-btn--big" id="ac-go" disabled>' + esc(w('submit')) + '</button></div></div>', 'st-sheet--full ac-noclose');
    // a tap outside or the close button asks first, so the answers are not lost by mistake
    var x = $('[data-x]', p); if (x) x.removeAttribute('data-x');
    var leave = function () { if (done || !ans.some(function (v) { return v >= 0; }) || window.confirm(w('sure_leave'))) H.close(p); };
    if (x) x.onclick = leave;
    p.addEventListener('click', function (e) { if (e.target === p) { e.stopImmediatePropagation(); leave(); } }, true);
    $$('.ac-q', p).forEach(function (f) {
      $$('.ac-opt', f).forEach(function (b) {
        b.onclick = function () {
          if (done) return;
          ans[Number(f.dataset.q)] = Number(b.dataset.o);
          $$('.ac-opt', f).forEach(function (y) { y.setAttribute('aria-pressed', String(y === b)); });
          var n = ans.filter(function (v) { return v >= 0; }).length;
          $('#ac-n', p).textContent = w('answered', { a: n, b: c.exam.length }); $('#ac-go', p).disabled = n < c.exam.length;
        };
      });
    });
    $('#ac-go', p).onclick = function () {
      if (ans.some(function (v) { return v < 0; })) { $('#ac-e', p).textContent = w('need_all'); return; }
      var go = this; go.disabled = true;
      api('f.st.ac.exam', { course_id: c.id, answers: ans, client_id: cid, ver: A.data.ver }).then(function (j) {
        if (!j.ok) { go.disabled = false; $('#ac-e', p).textContent = errOf(j); return; }
        done = true; A.home.progress.courses[c.id] = j.course; result(p, c, j, order, ans); draw();
      }, function () { go.disabled = false; $('#ac-e', p).textContent = w('e_load'); });
    };
  }
  function result(p, c, j, order, ans) {
    var left = Math.max(0, (A.home.per_day || 3) - (j.course.today || 0));
    var box = $('.ac-exam', p);
    box.innerHTML = '<div class="ac-result ' + (j.passed ? 'is-pass' : 'is-fail') + '">' + ic(j.passed ? CAP : TIP) + '<h2>' + esc(j.passed ? w('result_pass') : w('result_fail')) + '</h2><p class="ac-big">' + esc(w('score', { s: j.score, t: j.total, p: j.pct })) + '</p>' +
      (j.passed ? '' : '<p>' + esc(left ? w('fail_help', { n: left }) : w('fail_none')) + '</p>') + '</div><h3>' + esc(w('review_h')) + '</h3>' +
      order.map(function (qi, n) {
        var q = c.exam[qi], r = j.results[qi] || {};
        return '<div class="st-card ac-q ' + (r.ok ? 'is-ok' : 'is-bad') + '"><p><b>' + (n + 1) + '.</b> ' + esc(q.q) + '</p><p class="st-small">' + (r.ok ? '✓ ' : '✗ ') + esc(w('your')) + ': ' + esc(q.o[ans[qi]]) + '</p>' +
          (r.ok ? '' : '<p class="st-small ac-right">✓ ' + esc(w('right')) + ': ' + esc(q.o[r.right]) + '</p>') + '</div>';
      }).join('') + '<button class="st-btn st-btn--primary st-btn--big" id="ac-close">' + esc(w('back')) + '</button>';
    p.scrollTop = 0; var sh = $('.st-sheet', p); if (sh) sh.scrollTop = 0;
    $('#ac-close', p).onclick = function () { H.close(p); };
  }

  window.StaffAcademy = {
    init: function (h) { H = h; if (window.StaffI18n) { window.StaffI18n.T.hi.tab_learn = W.hi.tab; window.StaffI18n.T.en.tab_learn = W.en.tab; } },
    view: view,
    reset: function () { A.home = null; A.loading = null; A.course = null; },
  };
  if (window.StaffI18n) { window.StaffI18n.T.hi.tab_learn = W.hi.tab; window.StaffI18n.T.en.tab_learn = W.en.tab; }
})();
