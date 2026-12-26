/**
 * AP Villas Founder OS · Founder Notes (front end: founder/notes.js, tab "Founder Notes" under Decisions & reports).
 *
 * A private notebook for the founder: advice worth keeping (an OTA representative's tips), business decisions and why they were
 * taken, strategies, operating rules. Founder only: managers, viewers, the staff app and the surveillance login never see it, and
 * it is not part of the data bundle (f.data) or AP Brain's context.
 *
 * - f.notes.list     every note, newest first, plus the category list
 * - f.notes.save     add or edit one note (title, text, category, tags, source, date, pinned); an edit made on another device in
 *                    between is refused instead of overwritten
 * - f.notes.pin      pin / unpin
 * - f.notes.delete   remove a note; it is kept whole in DeletedRecords (kind "note") so it can be brought back
 * - f.notes.restore  bring back a removed note (the "Undo" after a delete)
 *
 * Long notes: a sheet cell holds 5,000 characters here (foCell_), so the text is stored across body … body_4 (19,600 characters);
 * a removed note keeps the same four parts in DeletedRecords.
 * Self-installing: the live project needs only this one new file, placed after the others. No other file changes.
 */
const FO_NOTES = {
  CATS: { strategy: 'Strategy', decision: 'Decision', platform: 'Platform advice', operations: 'Operations', marketing: 'Marketing', finance: 'Finance', idea: 'Idea', other: 'Other' },
  CHUNK: 4900, PARTS: ['body', 'body_2', 'body_3', 'body_4'], MAX_BODY: 19600, MAX_NOTES: 2000,
  // the first note, saved once when the notebook is first opened (deleting it later does not bring it back)
  SEED: {
    title: 'Airbnb: how to get more views and bookings', category: 'platform', tags: 'airbnb, listing, photos, reviews', pinned: 'yes', note_date: '2026-12-26',
    source: 'Airbnb representative (support chat), 26 Dec 2026',
    body: 'My note: I asked the Airbnb representative how to improve our listing and get more bookings on Airbnb. This is what they told me.\n\n' +
      'Everything is fine. I’d suggest updating some photos and rearranging the interior to make your listing more appealing and help increase views and reservations.\n\n' +
      'To boost reservations on Airbnb, here are a few strategies:\n\n' +
      '1. Optimize your listing\n- High-quality photos: Use well-lit photos that highlight your space’s unique features.\n- Compelling description: Write a warm, engaging description that connects with what guests are looking for.\n\n' +
      '2. Competitive pricing\n- Research local listings to set competitive rates.\n- Consider seasonal adjustments and limited-time promotions or discounts.\n\n' +
      '3. Enhance the guest experience\n- Add thoughtful touches (for example, local snacks, coffee, or a welcome note).\n- Respond quickly to inquiries and communicate clearly before and during the stay.\n\n' +
      '4. Encourage reviews\n- Ask guests to leave feedback after their stay.\n- Address any concerns promptly and professionally.\n\n' +
      '5. Build a community\n- Provide a guidebook with local recommendations.\n- Be friendly and responsive to guests.\n\n' +
      '6. Continuous improvement\n- Refresh photos and update your listing when you make changes.\n- Use guest feedback to improve over time.',
  },
};

// ---------------------------------------------------------------- helpers ----------------
function foNoteClean_(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max); }
function foNoteTags_(v) {
  const seen = {}, out = [];
  String(v == null ? '' : v).split(/[,#\n]/).map(t => t.replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 30)).filter(Boolean).forEach(t => { if (!seen[t] && out.length < 12) { seen[t] = 1; out.push(t); } });
  return out.join(', ');
}
/** Splits text into n cell-sized parts. A part never starts with an apostrophe, which Sheets would swallow as its "text" marker. */
function foNotePieces_(text, n) {
  const out = []; let rest = String(text || '');
  for (let i = 0; i < n; i++) {
    let cut = Math.min(rest.length, FO_NOTES.CHUNK);
    while (cut < rest.length && cut > 1 && rest.charAt(cut) === "'") cut--;
    out.push(rest.slice(0, cut)); rest = rest.slice(cut);
  }
  return out;
}
function foNoteSplit_(body) { const p = foNotePieces_(body, FO_NOTES.PARTS.length), o = {}; FO_NOTES.PARTS.forEach((k, i) => { o[k] = p[i]; }); return o; }
function foNoteJoin_(r) { return FO_NOTES.PARTS.map(k => r[k] || '').join(''); }
function foNoteOut_(r) {
  return { note_id: r.note_id, title: r.title, body: foNoteJoin_(r), category: FO_NOTES.CATS[r.category] ? r.category : 'other', tags: r.tags || '', source: r.source || '', note_date: r.note_date || '',
    pinned: r.pinned === 'yes', created_at: r.created_at, created_by: r.created_by, updated_at: r.updated_at, updated_by: r.updated_by, version: Number(r.version || 1) };
}
function foNoteRow_(id) { return foRows_('FounderNotes').find(r => r.note_id === id); }
function foNoteSeed_(user) {
  if (foRows_('FounderNotes').length || foSettings_().notes_seeded === 'yes') return;
  const s = FO_NOTES.SEED, now = foNow_();
  foAppend_('FounderNotes', Object.assign({ note_id: foId_('NOTE'), title: s.title, category: s.category, tags: s.tags, source: s.source, note_date: s.note_date, pinned: s.pinned,
    created_at: now, created_by: user.email, updated_at: now, updated_by: user.email, version: 1 }, foNoteSplit_(s.body)));
  foSettingSet_('notes_seeded', 'yes');
  foAudit_(user.email, 'note_add', 'first note (Airbnb representative tips)', 'ok');
}

// ---------------------------------------------------------------- actions ----------------
function foNotesList_(b, user) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { foNoteSeed_(user); } finally { lock.releaseLock(); }
  const notes = foRows_('FounderNotes').map(foNoteOut_).sort((x, y) => (x.updated_at < y.updated_at ? 1 : -1));
  const deleted = foRows_('DeletedRecords').filter(d => d.kind === 'note').slice(-20).reverse().map(d => ({ deleted_id: d.deleted_id, deleted_at: d.deleted_at, summary: d.summary }));
  return { notes, categories: FO_NOTES.CATS, deleted, max_body: FO_NOTES.MAX_BODY };
}

function foNotesSave_(b, user) {
  const n = b.note || {};
  const title = foNoteClean_(n.title, 160), body = String(n.body == null ? '' : n.body).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/\s+$/, '');
  if (!title) return { ok: false, error: 'Give the note a title.' };
  if (body.length > FO_NOTES.MAX_BODY) return { ok: false, error: 'The note is too long (' + body.length.toLocaleString('en-IN') + ' characters; up to ' + FO_NOTES.MAX_BODY.toLocaleString('en-IN') + '). Split it into two notes.' };
  const category = FO_NOTES.CATS[n.category] ? n.category : 'other', date = n.note_date ? foDate_(n.note_date) : '';
  if (n.note_date && !date) return { ok: false, error: 'The date is not valid.' };
  const rec = Object.assign({ title, category, tags: foNoteTags_(n.tags), source: foNoteClean_(n.source, 200), note_date: date, pinned: n.pinned ? 'yes' : '' }, foNoteSplit_(body));
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const now = foNow_();
    if (n.note_id) {
      const cur = foNoteRow_(n.note_id); if (!cur) return { ok: false, code: 'gone', error: 'This note was removed (maybe on another device).' };
      if (n.version != null && Number(n.version) !== Number(cur.version || 1)) return { ok: false, code: 'changed', error: 'This note was changed on another device since you opened it. Close it and open it again so nothing is lost.' };
      const out = Object.assign({}, cur, rec, { updated_at: now, updated_by: user.email, version: Number(cur.version || 1) + 1 });
      foUpdate_('FounderNotes', cur._row, out);
      foAudit_(user.email, 'note_edit', cur.note_id + ' ' + title.slice(0, 80), 'ok');
      return { note: foNoteOut_(out) };
    }
    if (foRows_('FounderNotes').length >= FO_NOTES.MAX_NOTES) return { ok: false, error: 'The notebook is full (' + FO_NOTES.MAX_NOTES + ' notes). Remove a few old ones first.' };
    const out = Object.assign({ note_id: foId_('NOTE'), created_at: now, created_by: user.email, updated_at: now, updated_by: user.email, version: 1 }, rec);
    foAppend_('FounderNotes', out);
    foAudit_(user.email, 'note_add', out.note_id + ' ' + title.slice(0, 80), 'ok');
    return { note: foNoteOut_(out) };
  } finally { lock.releaseLock(); }
}

function foNotesPin_(b, user) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const cur = foNoteRow_(b.note_id); if (!cur) return { ok: false, code: 'gone', error: 'This note was removed (maybe on another device).' };
    cur.pinned = b.pinned ? 'yes' : ''; cur.version = Number(cur.version || 1) + 1;   // pinning keeps "last edited" as it was
    foUpdate_('FounderNotes', cur._row, cur);
    return { note: foNoteOut_(cur) };
  } finally { lock.releaseLock(); }
}

function foNotesDelete_(b, user) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const cur = foNoteRow_(b.note_id); if (!cur) return { ok: false, code: 'gone', error: 'This note was already removed.' };
    const keep = Object.assign({}, cur); delete keep._row;
    const deleted_id = foId_('DEL');
    // the copy: the details as JSON, the text in its four cell-sized parts across the other DeletedRecords text columns
    const meta = Object.assign({}, keep); FO_NOTES.PARTS.forEach(k => { delete meta[k]; });
    foAppend_('DeletedRecords', { deleted_id, deleted_at: foNow_(), deleted_by: user.email, kind: 'note', record_id: cur.note_id, data_json: JSON.stringify(meta),
      origin: keep.body || '', origin_ref: keep.body_2 || '', channel: keep.body_3 || '', external_id: keep.body_4 || '',
      summary: ((FO_NOTES.CATS[cur.category] || 'Note') + ': ' + cur.title).slice(0, 200), reason: foNoteClean_(b.reason, 300) });
    foDeleteRow_('FounderNotes', cur._row);
    foAudit_(user.email, 'note_delete', cur.note_id + ' ' + String(cur.title).slice(0, 80), 'ok');
    return { deleted_id };
  } finally { lock.releaseLock(); }
}

function foNotesRestore_(b, user) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const d = foRows_('DeletedRecords').find(x => x.deleted_id === b.deleted_id && x.kind === 'note'); if (!d) return { ok: false, error: 'That removed note was not found.' };
    let rec; try { rec = JSON.parse(String(d.data_json || '')); } catch (e) { return { ok: false, error: 'That removed note could not be read back.' }; }
    Object.assign(rec, { body: d.origin || '', body_2: d.origin_ref || '', body_3: d.channel || '', body_4: d.external_id || '' });
    if (foNoteRow_(rec.note_id)) return { ok: false, error: 'This note is already back.' };
    rec.version = Number(rec.version || 1) + 1;
    foAppend_('FounderNotes', rec);
    foDeleteRow_('DeletedRecords', d._row);
    foAudit_(user.email, 'note_restore', rec.note_id + ' ' + String(rec.title).slice(0, 80), 'ok');
    return { note: foNoteOut_(rec) };
  } finally { lock.releaseLock(); }
}

// ---------------------------------------------------------------- install ----------------
// Joins the other files when the project loads (this file comes after them): the FounderNotes tab and five founder-only routes.
(function foNotesInstall_() {
  if (FO_TABS.FounderNotes) return;
  FO_TABS.FounderNotes = ['note_id', 'title', 'category', 'tags', 'source', 'note_date', 'pinned', 'body', 'body_2', 'body_3', 'body_4', 'created_at', 'created_by', 'updated_at', 'updated_by', 'version'];
  const routes0 = foRoutes_;
  foRoutes_ = function () {
    return Object.assign(routes0(), { 'f.notes.list': [foNotesList_, 'founder'], 'f.notes.save': [foNotesSave_, 'founder'], 'f.notes.pin': [foNotesPin_, 'founder'],
      'f.notes.delete': [foNotesDelete_, 'founder'], 'f.notes.restore': [foNotesRestore_, 'founder'] });
  };
})();
