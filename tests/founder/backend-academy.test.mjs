// Caretaker training academy (FoAcademy.gs): lessons read, exams graded on the server, levels in order, daily limit,
// Founder OS progress, practical evaluation and the owner's product lists for the manuals. Real Apps Script code, in-memory Google.
// node --test tests/founder/
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { makeEnv } from './gas-mock.mjs';
import { FOUNDATION, BEGINNER } from '../../docs/founder-os/academy/courses-1.mjs';

const root = new URL('../../', import.meta.url);
const right = c => c.exam.map(q => q.a), wrong = c => c.exam.map(q => (q.a + 1) % q.o.length);

async function ready() {
  const env = makeEnv({});
  env.fo.foSetup();
  const ft = await env.login();
  env.props.set('FO_FOUNDER_EMAIL', 'owner@example.com');
  assert.equal(env.api({ action: 'f.staffadmin.login.save', token: ft, login: { login_id: '9876543210', name: 'Mahesh', pin: '470215', lang: 'hi' } }).ok, true);
  const st = env.api({ action: 'f.st.login', login_id: '9876543210', pin: '470215' }).token;
  const call = (action, b) => env.api(Object.assign({ action, token: st }, b || {}));
  const readAll = c => c.lessons.forEach(l => assert.equal(call('f.st.ac.read', { lesson_id: l.id }).ok, true));
  return { env, ft, st, call, readAll };
}

test('the generated files match the course sources, and the phone copy has no answers', () => {
  execFileSync(process.execPath, [new URL('docs/founder-os/academy/build-academy.mjs', root).pathname, '--check'], { stdio: 'pipe' });
  const data = readFileSync(new URL('staff/academy-data.js', root), 'utf8'), d = JSON.parse(data.slice(data.indexOf('{'), data.lastIndexOf('}') + 1));
  assert.equal(d.courses.length, 4); assert.equal(d.manuals.length, 10);
  assert.ok(d.courses.every(c => c.exam.every(q => q.a === undefined)), 'no answer index reaches the phone');
  assert.ok(!/"a":\d/.test(data));
});

test('lessons first, then the exam; the server grades it and shows the right answers', async () => {
  const { env, call, readAll } = await ready();
  const h = call('f.st.ac.home');
  assert.equal(h.ok, true, h.error); assert.equal(h.pass, 70);
  assert.equal(h.progress.courses.foundation.block, 'lessons');
  assert.equal(h.progress.courses.beginner.block, 'lessons');
  assert.equal(call('f.st.ac.exam', { course_id: 'foundation', answers: right(FOUNDATION) }).code, 'lessons', 'exam stays closed until every lesson is read');
  assert.equal(call('f.st.ac.read', { lesson_id: 'zz' }).code, 'not_found');
  readAll(FOUNDATION);
  call('f.st.ac.read', { lesson_id: FOUNDATION.lessons[0].id });   // reading twice is fine
  assert.equal(env.tab('AcademyLog').filter(r => r.kind === 'read').length, FOUNDATION.lessons.length, 'one row per lesson read');
  assert.equal(call('f.st.ac.home').progress.courses.foundation.block, '');
  assert.equal(call('f.st.ac.exam', { course_id: 'foundation', answers: [0, 1] }).code, 'answers', 'every question needs an answer');
  // a failed attempt: some wrong
  const a = right(FOUNDATION); a[0] = (a[0] + 1) % 4; a[1] = (a[1] + 1) % 4; a[2] = (a[2] + 1) % 4; a[3] = (a[3] + 1) % 4;
  const r1 = call('f.st.ac.exam', { course_id: 'foundation', answers: a, client_id: 'c1' });
  assert.equal(r1.ok, true, r1.error); assert.equal(r1.score, 6); assert.equal(r1.pct, 60); assert.equal(r1.passed, false);
  assert.equal(r1.results[0].ok, false); assert.equal(r1.results[0].right, FOUNDATION.exam[0].a); assert.equal(r1.results[9].ok, true);
  assert.equal(call('f.st.ac.exam', { course_id: 'foundation', answers: a, client_id: 'c1' }).score, 6, 'the same client id is not counted twice');
  assert.equal(env.tab('AcademyLog').filter(r => r.kind === 'exam').length, 1);
  assert.equal(env.mails.filter(m => /Training:/.test(m.subject)).length, 0, 'no email for a failed attempt');
  // beginner is locked until foundation is passed
  readAll(BEGINNER);
  assert.equal(call('f.st.ac.exam', { course_id: 'beginner', answers: right(BEGINNER) }).code, 'previous');
  const r2 = call('f.st.ac.exam', { course_id: 'foundation', answers: right(FOUNDATION), client_id: 'c2' });
  assert.equal(r2.passed, true); assert.equal(r2.pct, 100); assert.equal(r2.course.passed, true); assert.equal(r2.course.best, 100); assert.equal(r2.course.first_pct, 60);
  assert.equal(env.mails.filter(m => /Training: Mahesh passed Foundation \(100%\)/.test(m.subject)).length, 1, 'the owner gets an email when a level is passed');
  assert.equal(call('f.st.ac.home').progress.courses.beginner.block, '', 'the next level opens');
  assert.equal(call('f.st.ac.exam', { course_id: 'foundation', answers: right(FOUNDATION), client_id: 'c3' }).ok, true);
  assert.equal(call('f.st.ac.exam', { course_id: 'foundation', answers: right(FOUNDATION), client_id: 'c4' }).code, 'limit', '3 attempts a day per level');
  assert.equal(env.mails.filter(m => /Training:/.test(m.subject)).length, 1, 'passing again sends no second email');
  assert.equal(call('f.st.ac.exam', { course_id: 'beginner', answers: wrong(BEGINNER), ver: 'old' }).code, 'old', 'an old copy of the course is refused');
});

test('Founder OS sees progress and attempts, evaluates, and sets the products for a manual', async () => {
  const { env, ft, call, readAll } = await ready();
  readAll(FOUNDATION);
  call('f.st.ac.exam', { course_id: 'foundation', answers: right(FOUNDATION) });
  const g = env.api({ action: 'f.ac.get', token: ft });
  assert.equal(g.ok, true, g.error);
  const p = g.people.find(x => x.login_id === '9876543210');
  assert.equal(p.progress.courses.foundation.passed, true); assert.equal(p.progress.courses.beginner.read, 0);
  assert.equal(g.attempts.length, 1); assert.equal(g.attempts[0].pct, 100); assert.equal(g.courses[0].key.length, FOUNDATION.exam.length);
  assert.equal(env.api({ action: 'f.ac.eval.save', token: ft, login_id: '9876543210', course_id: 'foundation', rating: 6, result: 'pass' }).ok, false, 'stars 1 to 5');
  const e = env.api({ action: 'f.ac.eval.save', token: ft, login_id: '9876543210', course_id: 'foundation', rating: 4, result: 'pass', note: 'अच्छा काम' });
  assert.equal(e.ok, true, e.error);
  assert.deepEqual([call('f.st.ac.home').progress.courses.foundation.eval.rating, call('f.st.ac.home').progress.courses.foundation.eval.note], [4, 'अच्छा काम'], 'the caretaker sees the evaluation');
  assert.equal(env.api({ action: 'f.ac.manual.save', token: ft, manual_id: 'nope', materials: [] }).ok, false);
  const m = env.api({ action: 'f.ac.manual.save', token: ft, manual_id: 'm_toilet', materials: ['टॉयलेट क्लीनर: Brand X', '', '  दस्ताने  ', '<b>x</b>'], note: 'हर बार दस्ताने धोएँ' });
  assert.equal(m.ok, true, m.error); assert.deepEqual(m.manuals.m_toilet.materials, ['टॉयलेट क्लीनर: Brand X', 'दस्ताने', 'bx/b']);
  env.api({ action: 'f.ac.manual.save', token: ft, manual_id: 'm_toilet', materials: ['A'], note: '' });
  assert.equal(env.tab('AcademyManuals').length, 1, 'one row per manual, updated in place');
  assert.deepEqual(call('f.st.ac.home').manuals.m_toilet.materials, ['A'], 'the caretaker app gets the owner\'s list');
  env.setUserRole('viewer');
  assert.equal(env.api({ action: 'f.ac.get', token: ft }).ok, true, 'a viewer can see progress');
  assert.equal(env.api({ action: 'f.ac.manual.save', token: ft, manual_id: 'm_toilet', materials: ['B'] }).ok, false, 'only a manager or the founder changes manuals');
});
