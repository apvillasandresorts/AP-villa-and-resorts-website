/**
 * AP Villas Founder OS · Training & manuals for the caretaker (People & HR → Staff app → Training & manuals).
 * Back end: docs/founder-os/FoAcademy.gs (grades every exam on the server). Staff side: staff/academy.js ("सीखें" tab).
 *   - Progress: each staff login × each level (lessons read, attempts, best and first score, passed), and your practical evaluation.
 *   - Attempts: every exam with the questions answered wrongly (the question text comes from /staff/academy-data.js).
 *   - Evaluate: stars, passed / learn again, and a note the caretaker sees on the course card.
 *   - Manuals: replace the general product list with the products AP Villas really uses, and add a note. Empty = the general list.
 */
(function () {
  'use strict';
  function U() { return window.FoUI; }
  var X = { d: null, content: null, sub: 'progress' };
  function content() {
    if (window.StaffAcademyData) return Promise.resolve(window.StaffAcademyData);
    return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = '/staff/academy-data.js'; s.onload = function () { res(window.StaffAcademyData); }; s.onerror = function () { rej(new Error('Could not load the course text.')); }; document.head.appendChild(s); });
  }
  function fetchAll() {
    return Promise.all([U().api('f.ac.get', {}), content()]).then(function (r) {
      if (!r[0].ok) throw new Error(r[0].error === 'Unknown action.' ? 'This needs the Founder OS server update (FoAcademy.gs).' : r[0].error);
      X.d = r[0]; X.content = r[1]; return X;
    });
  }
  function canEdit() { var u = U().S.user; return u && (u.role === 'founder' || u.role === 'manager'); }
  function stars(n) { return '<span style="color:#B88A2C;letter-spacing:1px">' + '★★★★★'.slice(0, n) + '<span style="color:#D9CFB6">' + '★★★★★'.slice(n) + '</span></span>'; }
  function course(id) { return (X.content.courses || []).filter(function (c) { return c.id === id; })[0]; }

  function view(box) {
    box.innerHTML = '<div class="fo-loading"><div class="fo-spin"></div></div>';
    fetchAll().then(function () { draw(box); }, function (e) { box.innerHTML = '<div class="fo-card"><b>Training & manuals</b><p class="fo-hint">' + U().esc(e.message) + '</p></div>'; });
  }
  function draw(box) {
    var u = U(), esc = u.esc;
    box.innerHTML = '<div class="fo-tabs" role="tablist" style="margin-bottom:12px">' + [['progress', 'Progress & scores'], ['attempts', 'Exam attempts'], ['manuals', 'Manuals: products we use'], ['courses', 'Course contents']].map(function (t) {
      return '<button data-ac="' + t[0] + '" class="' + (X.sub === t[0] ? 'is-on' : '') + '">' + esc(t[1]) + '</button>'; }).join('') + '</div><div id="ac-body"></div>';
    u.$$('[data-ac]', box).forEach(function (b) { b.onclick = function () { X.sub = b.dataset.ac; draw(box); }; });
    var body = u.$('#ac-body', box);
    ({ progress: vProgress, attempts: vAttempts, manuals: vManuals, courses: vCourses }[X.sub] || vProgress)(body, box);
  }
  function card(title, sub, html) { var esc = U().esc; return '<div class="fo-card"><h3>' + esc(title) + (sub ? ' <small>' + esc(sub) + '</small>' : '') + '</h3>' + html + '</div>'; }
  function table(head, rows, empty) {
    var esc = U().esc;
    if (!rows.length) return '<p class="fo-empty">' + esc(empty) + '</p>';
    return '<div class="fo-tablewrap"><table class="fo-table"><thead><tr>' + head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  }

  // ---------------------------------------------------------------- progress ----------------
  function cell(p, person, c) {
    var u = U(), esc = u.esc, x = p.courses[c.id] || {}, out = [];
    if (x.passed) out.push('<span class="fo-badge fo-badge--ok">Passed ' + x.best + '%</span>');
    else if (x.attempts) out.push('<span class="fo-badge fo-badge--warn">Best ' + x.best + '%</span>');
    else if (x.read) out.push('<span class="fo-badge fo-badge--muted">Reading</span>');
    else out.push('<span class="fo-hint">not started</span>');
    out.push('<small class="fo-hint">' + x.read + '/' + x.lessons + ' lessons' + (x.attempts ? ' · ' + x.attempts + ' attempt' + (x.attempts > 1 ? 's' : '') + ' · first ' + x.first_pct + '%' : '') + '</small>');
    if (x.eval) out.push('<small>' + stars(x.eval.rating) + ' ' + esc(x.eval.result === 'pass' ? 'practical passed' : 'learn again') + '</small>');
    if (canEdit()) out.push('<button class="btn btn--sm" data-ev="' + esc(person.login_id) + '|' + esc(c.id) + '">' + (x.eval ? 'Re-evaluate' : 'Evaluate') + '</button>');
    return out.join('<br>');
  }
  function vProgress(body, box) {
    var u = U(), esc = u.esc, d = X.d, cs = d.courses;
    var people = d.people.filter(function (p) { return p.status === 'active' && p.role !== 'manager'; }).concat(d.people.filter(function (p) { return !(p.status === 'active' && p.role !== 'manager') && (p.progress.read.length || Object.keys(p.progress.courses).some(function (k) { return p.progress.courses[k].attempts; })); }));
    var levels = people.map(function (p) { return cs.filter(function (c) { return p.progress.courses[c.id] && p.progress.courses[c.id].passed; }).length; });
    body.innerHTML = '<div class="fo-grid fo-grid--kpi">' + [['Levels', cs.length], ['Lessons', cs.reduce(function (s, c) { return s + c.lessons; }, 0)], ['Exam questions', cs.reduce(function (s, c) { return s + c.questions; }, 0)], ['Pass mark', d.pass + '%']].map(function (k) {
      return '<div class="fo-card"><div class="fo-kpi__label">' + esc(k[0]) + '</div><div class="fo-kpi__value">' + esc(k[1]) + '</div></div>'; }).join('') + '</div>' +
      card('Training progress', 'Hindi courses in the staff app → सीखें. Lessons must be read before the exam; each level opens after the one before is passed; up to ' + d.per_day + ' attempts per level a day. You get an email when someone passes a level.',
        table(['Staff', 'Levels passed'].concat(cs.map(function (c) { return 'L' + c.level + ' ' + c.en; })), people.map(function (p, i) {
          return ['<b>' + esc(p.name) + '</b><br><small class="fo-hint">' + esc(p.login_id) + (p.status !== 'active' ? ' · off' : '') + '</small>', levels[i] + ' / ' + cs.length].concat(cs.map(function (c) { return cell(p.progress, p, c); }));
        }), 'No caretaker logins yet. Add one under Logins & settings.')) +
      card('Your evaluations', 'what you saw them do in person, beside the exam score; the caretaker sees the stars and note on the course card', table(['When', 'Staff', 'Level', 'Stars', 'Result', 'Note', 'By'], d.evals.map(function (e) {
        var c = course(e.course_id) || { en: e.course_id };
        return [esc(u.when(e.at)), esc(e.name), esc(c.en), stars(e.rating), esc(e.result === 'pass' ? 'passed' : 'learn again'), esc(e.note), esc(e.by)];
      }), 'No evaluations yet.'));
    u.$$('[data-ev]', body).forEach(function (b) { b.onclick = function () { var a = b.dataset.ev.split('|'); evalForm(a[0], a[1], box); }; });
  }
  function evalForm(login_id, course_id, box) {
    var u = U(), esc = u.esc, p = X.d.people.filter(function (x) { return x.login_id === login_id; })[0], c = X.d.courses.filter(function (x) { return x.id === course_id; })[0];
    if (!p || !c) return;
    var x = p.progress.courses[c.id] || {}, cur = x.eval || {};
    var pnl = u.drawer('<div class="fo-drawer__head"><div><h2 class="serif" style="font-size:24px">Evaluate ' + esc(p.name) + '</h2><div class="fo-hint">Level ' + c.level + ' · ' + esc(c.en) + ' (' + esc(c.hi) + ') · exam: ' + (x.attempts ? (x.passed ? 'passed' : 'not passed') + ', best ' + x.best + '%' : 'not taken') + '</div></div><button class="btn btn--sm" data-close>Close</button></div>' +
      '<div class="fo-form"><div class="fo-field full">Stars (how well they do it in practice)<div id="ae-st" style="font-size:28px;cursor:pointer">' + [1, 2, 3, 4, 5].map(function (n) { return '<span data-n="' + n + '" style="color:' + (n <= (cur.rating || 0) ? '#B88A2C' : '#D9CFB6') + '">★</span>'; }).join('') + '</div></div>' +
      '<label class="fo-field">Result' + u.sel('ae-r', [['pass', 'Practical passed'], ['redo', 'Needs to learn again']], cur.result || 'pass') + '</label>' +
      '<label class="fo-field full">Note for the caretaker (shown in the app; write in Hindi if he reads only Hindi)<textarea id="ae-n" maxlength="400" rows="3">' + esc(cur.note || '') + '</textarea></label></div>' +
      '<div class="fo-toolbar"><button class="btn btn--primary" id="ae-go">Save evaluation</button></div>');
    var rating = cur.rating || 0;
    u.$$('#ae-st [data-n]', pnl).forEach(function (s) { s.onclick = function () { rating = Number(s.dataset.n); u.$$('#ae-st [data-n]', pnl).forEach(function (y) { y.style.color = Number(y.dataset.n) <= rating ? '#B88A2C' : '#D9CFB6'; }); }; });
    u.$('#ae-go', pnl).onclick = function () {
      var btn = this; btn.disabled = true;
      u.api('f.ac.eval.save', { login_id: login_id, course_id: course_id, rating: rating, result: u.$('#ae-r', pnl).value, note: u.$('#ae-n', pnl).value }).then(function (j) {
        btn.disabled = false; if (!j.ok) return u.toast(j.error, true);
        u.toast('Evaluation saved'); pnl.parentNode.remove(); view(box);
      });
    };
  }

  // ---------------------------------------------------------------- attempts ----------------
  function vAttempts(body) {
    var u = U(), esc = u.esc;
    body.innerHTML = card('Every exam attempt', 'newest first; open one to see the questions answered wrongly', table(['When', 'Staff', 'Level', 'Score', 'Result', ''], X.d.attempts.map(function (a, i) {
      var c = course(a.course_id) || { en: a.course_id, level: '' };
      return [esc(u.when(a.at)), esc(a.name), esc('L' + c.level + ' ' + c.en), a.score + '/' + a.total + ' · <b>' + a.pct + '%</b>', a.passed ? '<span class="fo-badge fo-badge--ok">passed</span>' : '<span class="fo-badge fo-badge--bad">not passed</span>',
        a.ver === X.d.ver ? '<button class="btn btn--sm" data-at="' + i + '">Wrong answers</button>' : '<small class="fo-hint">older course version</small>'];
    }), 'No exams taken yet.'));
    u.$$('[data-at]', body).forEach(function (b) { b.onclick = function () { wrong(X.d.attempts[Number(b.dataset.at)]); }; });
  }
  function wrong(a) {
    var u = U(), esc = u.esc, c = course(a.course_id), k = (X.d.courses.filter(function (x) { return x.id === a.course_id; })[0] || {}).key || '', ans = String(a.answers || '').split(',').map(Number);
    if (!c) return;
    var rows = c.exam.map(function (q, i) { return ans[i] === Number(k[i]) ? '' : '<div class="fo-note" style="margin:8px 0"><b>' + (i + 1) + '. ' + esc(q.q) + '</b><br><span style="color:#B23B23">✗ ' + esc(q.o[ans[i]] || '—') + '</span><br><span style="color:#1E7A4B">✓ ' + esc(q.o[Number(k[i])]) + '</span></div>'; }).filter(Boolean);
    u.drawer('<div class="fo-drawer__head"><div><h2 class="serif" style="font-size:24px">' + esc(a.name) + ' · ' + esc(c.en) + '</h2><div class="fo-hint">' + esc(u.when(a.at)) + ' · ' + a.score + '/' + a.total + ' (' + a.pct + '%)</div></div><button class="btn btn--sm" data-close>Close</button></div>' +
      (rows.length ? rows.join('') : '<p class="fo-empty">Every answer was right.</p>'));
  }

  // ---------------------------------------------------------------- manuals ----------------
  function vManuals(body) {
    var u = U(), esc = u.esc, own = X.d.manuals || {};
    body.innerHTML = card('Products we use, per manual', 'the caretaker sees your list in the manual; leave a list empty to show the general one. One product per line, Hindi is best (for example: "टॉयलेट क्लीनर: <brand name>, सिर्फ़ कमोड के अंदर").',
      X.content.manuals.map(function (m) {
        var o = own[m.id], list = o && o.materials.length ? o.materials : [];
        return '<div class="fo-card" style="margin:10px 0;box-shadow:none;border:1px solid #E3DCCB"><h3>' + esc(m.en) + ' <small>' + esc(m.hi) + (o && o.updated_at ? ' · changed ' + esc(u.when(o.updated_at)) + ' by ' + esc(o.updated_by) : ' · general list') + '</small></h3>' +
          '<div class="fo-grid" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px"><label class="fo-field">Your products (one per line)<textarea data-mm="' + esc(m.id) + '" rows="7" placeholder="' + esc(m.materials.join('\n')) + '"' + (canEdit() ? '' : ' readonly') + '>' + esc(list.join('\n')) + '</textarea></label>' +
          '<div><div class="fo-hint">General list (shown when yours is empty)</div><ul style="margin:6px 0 10px;padding-left:18px">' + m.materials.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' +
          '<label class="fo-field">Your note in this manual (optional)<input data-mn="' + esc(m.id) + '" maxlength="400" value="' + esc(o ? o.note : '') + '"' + (canEdit() ? '' : ' readonly') + '></label></div></div>' +
          (canEdit() ? '<div class="fo-toolbar"><button class="btn btn--sm btn--primary" data-ms="' + esc(m.id) + '">Save</button>' + (list.length ? ' <button class="btn btn--sm" data-mc="' + esc(m.id) + '">Copy the general list to edit</button>' : ' <button class="btn btn--sm" data-mc="' + esc(m.id) + '">Start from the general list</button>') + '</div>' : '') + '</div>';
      }).join(''));
    u.$$('[data-mc]', body).forEach(function (b) { b.onclick = function () { var m = X.content.manuals.filter(function (x) { return x.id === b.dataset.mc; })[0], ta = u.$('[data-mm="' + b.dataset.mc + '"]', body); if (m && ta && (!ta.value.trim() || confirm('Replace your list with the general list?'))) ta.value = m.materials.join('\n'); }; });
    u.$$('[data-ms]', body).forEach(function (b) {
      b.onclick = function () {
        var id = b.dataset.ms; b.disabled = true;
        u.api('f.ac.manual.save', { manual_id: id, materials: u.$('[data-mm="' + id + '"]', body).value.split('\n'), note: u.$('[data-mn="' + id + '"]', body).value }).then(function (j) {
          b.disabled = false; if (!j.ok) return u.toast(j.error, true);
          X.d.manuals = j.manuals; u.toast('Saved: the caretaker sees it the next time he opens the manual'); vManuals(body);
        });
      };
    });
  }

  // ---------------------------------------------------------------- course contents ----------------
  function vCourses(body) {
    var u = U(), esc = u.esc;
    body.innerHTML = card('What the courses teach', 'Hindi, read aloud on the phone if he taps सुनें; change the text in docs/founder-os/academy/ and run the build script', X.content.courses.map(function (c) {
      var k = (X.d.courses.filter(function (x) { return x.id === c.id; })[0] || {}).key || '';
      return '<details style="margin:8px 0"><summary><b>Level ' + c.level + ' · ' + esc(c.en) + '</b> · ' + esc(c.title_hi) + ' <small class="fo-hint">(' + c.lessons.length + ' lessons, ' + c.exam.length + ' questions)</small></summary>' +
        '<ol>' + c.lessons.map(function (l) { return '<li>' + esc(l.en) + ' · ' + esc(l.hi) + '</li>'; }).join('') + '</ol><p class="fo-hint">Exam (right answer in green):</p><ol>' + c.exam.map(function (q, i) {
          return '<li>' + esc(q.q) + '<br><small>' + q.o.map(function (o, j) { return j === Number(k[i]) ? '<b style="color:#1E7A4B">' + esc(o) + '</b>' : esc(o); }).join(' · ') + '</small></li>';
        }).join('') + '</ol></details>';
    }).join('') + '<h4 style="margin-top:14px">Manuals</h4><ul>' + X.content.manuals.map(function (m) { return '<li>' + esc(m.en) + ' · ' + esc(m.hi) + '</li>'; }).join('') + '</ul>');
  }

  window.FoStaffAcademy = { view: view };
})();
