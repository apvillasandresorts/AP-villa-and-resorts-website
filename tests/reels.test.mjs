// Reels engine (scripts/reels/): the writer's checks and the learning step. Needs python3 (with Pillow for plan.py).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const py = spawnSync('python3', ['-c', 'import PIL'], { encoding: 'utf8' }).status === 0 ? 'python3' : null;
const dir = mkdtempSync(join(tmpdir(), 'reels-'));
const good = {
  date: '2026-12-28', format: 'pov_time', topic: 't', hook: ["It's 7 PM in Ujjain", 'and you are at Harsiddhi'],
  shots: Array.from({ length: 8 }, () => ({ tags: ['bedroom'] })),
  captions: [{ text: 'Within 2 km of Mahakaleshwar', shots: [0, 2] }],
  youtube: { title: 'It is 7 PM in Ujjain #Shorts', description: 'x' }, instagram: { caption: 'x' },
};
function check(s) {
  const f = join(dir, 's.json'); writeFileSync(f, JSON.stringify(s));
  const r = spawnSync(py, ['scripts/reels/plan.py', '--check', f], { encoding: 'utf8' });
  return { ok: r.status === 0, out: r.stdout + r.stderr };
}

test('reels writer checks: a clean script passes', { skip: !py }, () => { assert.ok(check(good).ok, check(good).out); });

test('reels writer checks: never call breakfast or the shuttle free', { skip: !py }, () => {
  const s = structuredClone(good); s.captions[0].text = 'Free shuttle to Mahakal for guests';
  const r = check(s); assert.equal(r.ok, false); assert.match(r.out, /free\/complimentary/);
  const s2 = structuredClone(good); s2.instagram.caption = 'Complimentary breakfast every morning';
  assert.equal(check(s2).ok, false);
});

test('reels writer checks: stories and news need sources, hooks stay short', { skip: !py }, () => {
  const s = structuredClone(good); s.format = 'mahakal_story';
  assert.match(check(s).out, /needs at least one source/);
  const s2 = structuredClone(good); s2.hook = ['one two three four five six seven eight nine ten eleven twelve'];
  assert.match(check(s2).out, /hook line 1/);
});

test('reels learning step: winners get picked more, every format keeps a chance', { skip: !py }, () => {
  const reels = [];
  for (let i = 0; i < 40; i++) {
    const fmt = i % 2 ? 'pov_time' : 'stay_tour';
    reels.push({ date: `2026-11-${String(1 + (i % 28)).padStart(2, '0')}`, made_at: '2026-11-01T00:00:00Z', format: fmt, topic: 'x', hour: '18', length: 'short', song_source: 'own',
      metrics: { age_hours: 100, youtube: { views: fmt === 'pov_time' ? 900 + i : 100 + i } } });
  }
  reels.push({ date: '2026-12-01', format: 'mahakal_story' }, { date: '2026-12-02', format: 'guide_tip' });   // last two: not repeated today
  const log = join(dir, 'log.json'), out = join(dir, 'learn.json');
  writeFileSync(log, JSON.stringify({ reels }));
  const picks = {};
  for (let seed = 0; seed < 30; seed++) {
    execFileSync(py, ['scripts/reels/learn.py', log, out, '--seed', String(seed)]);
    const p = JSON.parse(readFileSync(out, 'utf8')); picks[p.format] = (picks[p.format] || 0) + 1;
    assert.notEqual(p.format, 'guide_tip'); assert.notEqual(p.format, 'mahakal_story');
  }
  assert.ok((picks.pov_time || 0) > (picks.stay_tour || 0), JSON.stringify(picks));
  const lb = JSON.parse(readFileSync(out, 'utf8')).leaderboard.format;
  assert.equal(lb[0].value, 'pov_time');
});

test('reels: brand line and end card take the number and site from the facts file; workflow never posts to Instagram unless public', () => {
  const r = readFileSync('scripts/reels/render_reel.py', 'utf8');
  assert.match(r, /FACTS\["whatsapp_number"\]/); assert.match(r, /FACTS\["website"\]/);
  const p = readFileSync('scripts/reels/publish.py', 'utf8');
  assert.match(p, /if mode != "public": return \{"instagram": "not posted/);
  const w = readFileSync('.github/workflows/reels.yml', 'utf8');
  assert.match(w, /vars\.REELS_MODE \|\| 'private'/); assert.doesNotMatch(w, /secrets\.[A-Z_]+ *[:=] *['"][A-Za-z0-9]/);
});
