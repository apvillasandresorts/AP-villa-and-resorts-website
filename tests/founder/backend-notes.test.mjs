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

test('reports: PDFs and indexed pages in the Drive folder become report notes once; PDFs open; uploads attach; links are checked', async () => {
  const { env, ft } = await ready();
  let l = env.api({ action: 'f.notes.list', token: ft });
  assert.equal(l.ok, true, l.error);
  const folderId = env.tab('Settings').find(r => r.key === 'notes_folder').value;
  assert.ok(folderId && /Founder Notes Reports/.test(folderId), 'folder made: ' + folderId);
  // drop a PDF and an index (as another session would, through Drive)
  env.files.set('PDF1ABCDEFGHIJ', { data: '%PDF-1.4 sample', type: 'application/pdf', name: 'AP-Villas-Sample-Plan-2027.pdf', parent: folderId, getBytes() { return [...Buffer.from(this.data)]; }, getDataAsString() { return this.data; } });
  env.files.set('PDF2ABCDEFGHIJ', { data: '%PDF-1.4 other', type: 'application/pdf', name: 'Second_report.pdf', parent: folderId, getBytes() { return [...Buffer.from(this.data)]; }, getDataAsString() { return this.data; } });
  const index = JSON.stringify({ reports: [
    { file: 'AP-Villas-Sample-Plan-2027.pdf', title: 'Sample plan 2027', date: '2026-12-26', category: 'marketing', summary: 'Budget split and what to expect.', tags: 'ads, plan' },
    { key: 'seo-page', url: 'https://claude.ai/artifact/SAMPLE', title: 'Sample SEO page', date: '2026-12-23', summary: 'A page, not a PDF.' },
    { key: 'bad', url: 'javascript:alert(1)', title: 'Bad link' },
  ] });
  env.files.set('IDX1ABCDEFGHIJ', { data: index, type: 'application/json', name: 'founder-notes-index.json', parent: folderId, getBytes() { return [...Buffer.from(this.data)]; }, getDataAsString() { return this.data; } });
  const extra = JSON.stringify({ reports: [{ key: 'outside-1', url: 'https://share.example/abc', title: 'Outside article', category: 'other', source: 'Outside article' }] });
  env.files.set('IDX2ABCDEFGHIJ', { data: extra, type: 'application/json', name: 'founder-notes-index-2026-12-27.json', parent: folderId, getBytes() { return [...Buffer.from(this.data)]; }, getDataAsString() { return this.data; } });
  l = env.api({ action: 'f.notes.list', token: ft });
  assert.equal(l.reports_added, 0, 'checked at most every 5 minutes');
  l = env.api({ action: 'f.notes.list', token: ft, sync: true });
  assert.equal(l.reports_added, 4, JSON.stringify(l.reports_error));
  const outside = l.notes.find(n => n.title === 'Outside article');
  assert.equal(outside.category, 'other'); assert.equal(outside.links[0].url, 'https://share.example/abc');
  const plan = l.notes.find(n => n.title === 'Sample plan 2027');
  assert.equal(plan.category, 'marketing'); assert.equal(plan.note_date, '2026-12-26'); assert.equal(plan.tags, 'ads, plan');
  assert.deepEqual(plan.links, [{ kind: 'pdf', label: 'Open PDF', file_id: 'PDF1ABCDEFGHIJ' }]);
  assert.match(plan.body, /^Budget split/);
  const second = l.notes.find(n => n.title === 'Second report');
  assert.equal(second.category, 'report');
  const page = l.notes.find(n => n.title === 'Sample SEO page');
  assert.equal(page.links[0].kind, 'page'); assert.equal(page.links[0].url, 'https://claude.ai/artifact/SAMPLE');
  assert.ok(!l.notes.some(n => n.title === 'Bad link'));
  // once only: removing or editing a report note never brings it back or overwrites it
  env.api({ action: 'f.notes.delete', token: ft, note_id: second.note_id });
  env.api({ action: 'f.notes.save', token: ft, note: Object.assign({}, plan, { title: 'My plan' }) });
  l = env.api({ action: 'f.notes.list', token: ft, sync: true });
  assert.equal(l.reports_added, 0);
  assert.ok(!l.notes.some(n => n.title === 'Second report')); assert.ok(l.notes.some(n => n.title === 'My plan' && n.links.length === 1));
  // opening a linked PDF
  const o = env.api({ action: 'f.notes.file', token: ft, file_id: 'PDF1ABCDEFGHIJ' });
  assert.equal(o.ok, true, o.error); assert.equal(Buffer.from(o.data, 'base64').toString(), '%PDF-1.4 sample'); assert.match(o.drive_url, /drive\.google\.com\/file\/d\/PDF1ABCDEFGHIJ/);
  assert.equal(env.api({ action: 'f.notes.file', token: ft, file_id: 'IDX1ABCDEFGHIJ' }).ok, false, 'only files a note links to');
  // upload a PDF and attach it to a new note
  assert.match(env.api({ action: 'f.notes.upload', token: ft, name: 'x.pdf', data: Buffer.from('hello').toString('base64') }).error, /Only PDF/);
  const up = env.api({ action: 'f.notes.upload', token: ft, name: 'Owner deck.pdf', data: Buffer.from('%PDF-1.7 deck').toString('base64') });
  assert.equal(up.ok, true, up.error); assert.equal(up.link.kind, 'pdf'); assert.equal(up.link.label, 'Owner deck');
  const s = env.api({ action: 'f.notes.save', token: ft, note: { title: 'Deck', links: [up.link, { kind: 'page', label: 'Site', url: 'https://www.apvillasandresorts.in/' }, { kind: 'page', url: 'http://insecure.example' }, { kind: 'pdf', file_id: '../etc' }] } });
  assert.equal(s.note.links.length, 2);
  assert.equal(env.api({ action: 'f.notes.file', token: ft, file_id: up.link.file_id }).ok, true);
  l = env.api({ action: 'f.notes.list', token: ft, sync: true });
  assert.equal(l.reports_added, 0, 'an uploaded PDF is not also turned into its own report note');
  env.setUserRole('manager');
  assert.equal(env.api({ action: 'f.notes.file', token: ft, file_id: 'PDF1ABCDEFGHIJ' }).ok, false);
});
