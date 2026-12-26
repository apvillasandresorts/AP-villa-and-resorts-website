// Founder Notes (FoNotes.gs): first note, add / edit / pin / remove / bring back, long notes, founder only. Real Apps Script code, in-memory Google.
// node --test tests/founder/
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv } from './gas-mock.mjs';

async function ready() { const env = makeEnv(); env.fo.foSetup(); const ft = await env.login(); return { env, ft }; }

test('the first open saves the Airbnb representative tips once, pinned; removing it does not bring it back', async () => {
  const { env, ft } = await ready();
  const l = env.api({ action: 'f.notes.list', token: ft });
  assert.equal(l.ok, true, l.error);
  assert.equal(l.notes.length, 1);
  const n = l.notes[0];
  assert.equal(n.category, 'platform'); assert.equal(n.pinned, true); assert.equal(n.note_date, '2026-12-26');
  assert.match(n.title, /Airbnb/); assert.match(n.source, /Airbnb representative/);
  assert.match(n.body, /^My note: I asked the Airbnb representative/);
  assert.match(n.body, /updating some photos and rearranging the interior/);
  assert.match(n.body, /6\. Continuous improvement\n- Refresh photos/);
  assert.equal(env.api({ action: 'f.notes.list', token: ft }).notes.length, 1, 'not saved twice');
  assert.equal(env.api({ action: 'f.notes.delete', token: ft, note_id: n.note_id }).ok, true);
  assert.equal(env.api({ action: 'f.notes.list', token: ft }).notes.length, 0, 'the first note is not saved again after it was removed');
});

test('add, edit (refused when changed elsewhere), pin, remove and bring back', async () => {
  const { env, ft } = await ready();
  env.api({ action: 'f.notes.list', token: ft });
  assert.match(env.api({ action: 'f.notes.save', token: ft, note: { title: '  ', body: 'x' } }).error, /title/);
  assert.match(env.api({ action: 'f.notes.save', token: ft, note: { title: 'T', note_date: 'not a date' } }).error, /date/);
  const s = env.api({ action: 'f.notes.save', token: ft, note: { title: 'Decision: direct booking discount', category: 'decision', tags: 'Pricing, direct, pricing,  #web ', body: '=SUM(A1)\nGive 10% off on WhatsApp bookings.', note_date: '2026-12-20', source: 'My own call' } });
  assert.equal(s.ok, true, s.error);
  const n = s.note;
  assert.equal(n.tags, 'pricing, direct, web'); assert.equal(n.version, 1); assert.equal(n.pinned, false);
  assert.equal(n.body, '=SUM(A1)\nGive 10% off on WhatsApp bookings.', 'a note starting with = is kept as text');
  assert.equal(env.api({ action: 'f.notes.save', token: ft, note: { title: 'x', category: 'nonsense' } }).note.category, 'other');
  const e = env.api({ action: 'f.notes.save', token: ft, note: Object.assign({}, n, { title: 'Decision: 10% direct discount' }) });
  assert.equal(e.ok, true, e.error); assert.equal(e.note.version, 2); assert.equal(e.note.created_at, n.created_at);
  assert.equal(env.api({ action: 'f.notes.save', token: ft, note: Object.assign({}, n, { title: 'stale edit' }) }).code, 'changed', 'an edit from an older copy is refused');
  const p = env.api({ action: 'f.notes.pin', token: ft, note_id: n.note_id, pinned: true });
  assert.equal(p.note.pinned, true);
  const d = env.api({ action: 'f.notes.delete', token: ft, note_id: n.note_id });
  assert.equal(d.ok, true);
  let l = env.api({ action: 'f.notes.list', token: ft });
  assert.ok(!l.notes.some(x => x.note_id === n.note_id));
  assert.ok(l.deleted.some(x => x.deleted_id === d.deleted_id && /Decision: 10% direct discount/.test(x.summary)));
  assert.ok(env.tab('DeletedRecords').some(r => r.kind === 'note' && r.record_id === n.note_id));
  const r = env.api({ action: 'f.notes.restore', token: ft, deleted_id: d.deleted_id });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.note.title, 'Decision: 10% direct discount'); assert.equal(r.note.pinned, true); assert.equal(r.note.body, n.body);
  l = env.api({ action: 'f.notes.list', token: ft });
  assert.ok(l.notes.some(x => x.note_id === n.note_id)); assert.ok(!l.deleted.some(x => x.deleted_id === d.deleted_id));
  assert.equal(env.api({ action: 'f.notes.restore', token: ft, deleted_id: d.deleted_id }).ok, false);
  assert.ok(env.tab('Audit').some(a => a.action === 'note_edit') && env.tab('Audit').some(a => a.action === 'note_restore'));
});

test('long notes are kept whole (across cell-sized parts), also through remove and bring back', async () => {
  const { env, ft } = await ready();
  let body = '';
  for (let i = 0; body.length < 19000; i++) body += "Line " + i + ": guests' feedback said the photos look dark; refresh them.\n" + (i % 50 === 0 ? "'quoted start\n-dash start\n" : '');
  body = body.slice(0, 19000).replace(/\s+$/, '');
  // force a part to begin with an apostrophe or a dash
  const tricky = 'a'.repeat(4899) + "'" + 'b'.repeat(10) + '-x' + 'c'.repeat(4888) + "''" + 'end';
  for (const text of [body, tricky]) {
    const s = env.api({ action: 'f.notes.save', token: ft, note: { title: 'Long', body: text } });
    assert.equal(s.ok, true, s.error);
    const back = env.api({ action: 'f.notes.list', token: ft }).notes.find(x => x.note_id === s.note.note_id);
    assert.equal(back.body, text);
    const d = env.api({ action: 'f.notes.delete', token: ft, note_id: s.note.note_id });
    const r = env.api({ action: 'f.notes.restore', token: ft, deleted_id: d.deleted_id });
    assert.equal(r.note.body, text);
    assert.equal(env.api({ action: 'f.notes.list', token: ft }).notes.find(x => x.note_id === s.note.note_id).body, text);
  }
  assert.match(env.api({ action: 'f.notes.save', token: ft, note: { title: 'Too long', body: 'x'.repeat(19601) } }).error, /too long/);
});

test('founder only: a manager or viewer cannot list or change notes, and notes are not in the data bundle', async () => {
  const { env, ft } = await ready();
  env.api({ action: 'f.notes.list', token: ft });
  const id = env.api({ action: 'f.notes.save', token: ft, note: { title: 'Private plan', body: 'secret strategy' } }).note.note_id;
  const bundle = JSON.stringify(env.api({ action: 'f.data', token: ft }));
  assert.ok(!/secret strategy|Private plan/.test(bundle), 'not in f.data');
  for (const role of ['manager', 'viewer']) {
    env.setUserRole(role);
    for (const [action, extra] of [['f.notes.list', {}], ['f.notes.save', { note: { title: 'x' } }], ['f.notes.pin', { note_id: id, pinned: true }], ['f.notes.delete', { note_id: id }], ['f.notes.restore', { deleted_id: 'x' }]]) {
      const r = env.api(Object.assign({ action, token: ft }, extra));
      assert.equal(r.ok, false, role + ' ' + action); assert.match(r.error, /role/);
    }
  }
  env.setUserRole('founder');
  assert.ok(env.api({ action: 'f.notes.list', token: ft }).notes.some(x => x.note_id === id));
});
