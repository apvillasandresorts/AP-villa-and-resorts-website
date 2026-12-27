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
 * - f.notes.file     a PDF linked to a note, sent to Founder OS to open (only a file that a note links to)
 * - f.notes.upload   attach a PDF from the phone or computer: saved in the private Drive folder below, linked to the note
 *
 * Reports: every PDF put in the private Drive folder "AP Villas Founder Notes Reports" (owned by the business Google account) becomes
 * a "Report" note by itself, with a button that opens the PDF. A file founder-notes-index.json in that folder can give a report its
 * title, date, category and a short summary, and can list reports that are pages (a link) rather than PDFs; more index files
 * named founder-notes-index-<anything>.json are read too. Each file or index entry is
 * brought in once: an edited or removed report note is never overwritten or brought back. Checked at most every 5 minutes.
 *
 * Long notes: a sheet cell holds 5,000 characters here (foCell_), so the text is stored across body … body_4 (19,600 characters);
 * a removed note keeps the same four parts in DeletedRecords.
 * Self-installing: the live project needs only this one new file, placed after the others. No other file changes.
 */
const FO_NOTES = {
  CATS: { report: 'Report', strategy: 'Strategy', decision: 'Decision', platform: 'Platform advice', operations: 'Operations', marketing: 'Marketing', finance: 'Finance', idea: 'Idea', other: 'Other' },
  FOLDER: 'AP Villas Founder Notes Reports', INDEX: 'founder-notes-index.json', MAX_LINKS: 10, MAX_PDF: 15 * 1024 * 1024, SYNC_S: 300,
  CHUNK: 4900, PARTS: ['body', 'body_2', 'body_3', 'body_4'], MAX_BODY: 19600, MAX_NOTES: 2000,
  // the first note, saved once when the notebook is first opened (deleting it later does not bring it back)
  SEED: {
    title: 'Airbnb: how to get more views and bookings', category: 'platform', tags: 'airbnb, listing, photos, reviews', pinned: 'yes', note_date: '2026-12-26',
    source: 'Airbnb representative (support chat)',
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
    pinned: r.pinned === 'yes', links: foNoteLinksOf_(r), origin: r.origin || '', created_at: r.created_at, created_by: r.created_by, updated_at: r.updated_at, updated_by: r.updated_by, version: Number(r.version || 1) };
}
/** A note's links: [{ kind: 'pdf', label, file_id } | { kind: 'page', label, url }]. Only https pages; a PDF is a Drive file id. */
function foNoteLinksOf_(r) { let l = []; try { l = JSON.parse(r.links || '[]'); } catch (e) {} return Array.isArray(l) ? l : []; }
function foNoteLinksClean_(list) {
  const out = [];
  (Array.isArray(list) ? list : []).slice(0, FO_NOTES.MAX_LINKS).forEach(x => {
    if (!x) return;
    const label = foNoteClean_(x.label, 120);
    if (x.kind === 'pdf' && /^[A-Za-z0-9_-]{2,100}$/.test(String(x.file_id || ''))) out.push({ kind: 'pdf', label: label || 'PDF', file_id: String(x.file_id) });
    else if (x.kind !== 'pdf' && /^https:\/\/[^\s<>"']{4,600}$/.test(String(x.url || '').trim())) out.push({ kind: 'page', label: label || 'Open', url: String(x.url).trim() });
  });
  return JSON.stringify(out);
}
function foNoteDriveUrl_(id) { return 'https://drive.google.com/file/d/' + id + '/view'; }
function foNoteFolder_() {
  const id = foSettings_().notes_folder;
  if (id) { try { const f = DriveApp.getFolderById(id); if (f && f.getName() === FO_NOTES.FOLDER) return f; } catch (e) {} }
  const root = DriveApp.getRootFolder(), it = root.getFoldersByName(FO_NOTES.FOLDER);
  const f = it.hasNext() ? it.next() : root.createFolder(FO_NOTES.FOLDER);
  foSettingSet_('notes_folder', f.getId());
  return f;
}
function foNoteTitleOf_(name) { return String(name || 'Report').replace(/\.pdf$/i, '').replace(/[_]+/g, ' ').replace(/\s*-\s*/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160) || 'Report'; }
/** Brings new reports in from the Drive folder (PDFs, and page links listed in the index file). Each key once. */
function foNotesSync_(user, force) {
  const cache = CacheService.getScriptCache();
  if (!force && cache.get('FO_NOTES_SYNC')) return { skipped: true };
  cache.put('FO_NOTES_SYNC', '1', FO_NOTES.SYNC_S);
  let folder; try { folder = foNoteFolder_(); } catch (e) { return { error: 'The reports folder in Drive could not be opened.' }; }
  let seen = []; try { seen = JSON.parse(foSettings_().notes_imported || '[]'); } catch (e) {}
  const known = {}; seen.forEach(k => { known[k] = 1; });
  foRows_('FounderNotes').forEach(r => { if (r.origin) known[r.origin] = 1; foNoteLinksOf_(r).forEach(l => { if (l.file_id) known['file:' + l.file_id] = 1; }); });
  const files = [], it = folder.getFiles();
  while (it.hasNext()) files.push(it.next());
  // index files: founder-notes-index.json and any founder-notes-index-<anything>.json (so a later report can bring its own small file)
  let index = [];
  files.filter(f => /^founder-notes-index[^/]*\.json$/i.test(f.getName())).forEach(ix => {
    try { const j = JSON.parse(DriveApp.getFileById(ix.getId()).getBlob().getDataAsString()); index = index.concat(Array.isArray(j) ? j : (j.reports || [])); } catch (e) {}
  });
  const byFile = {}; index.forEach(e => { if (e && e.file) byFile[String(e.file)] = e; });
  const add = [], now = foNow_();
  const make = (key, e, links, fallbackTitle, fallbackDate) => {
    const body = foNoteClean_(e.summary, 4000) + (e.summary ? '\n\n' : '') + (links[0].kind === 'pdf' ? 'Tap “Open PDF” to read the report.' : 'Tap the button below to open it.');
    add.push(Object.assign({ note_id: foId_('NOTE'), title: foNoteClean_(e.title, 160) || fallbackTitle, category: FO_NOTES.CATS[e.category] ? e.category : 'report',
      tags: foNoteTags_(e.tags || 'report'), source: foNoteClean_(e.source, 200) || 'Report', note_date: foDate_(e.date) || fallbackDate || '', pinned: e.pinned ? 'yes' : '',
      links: foNoteLinksClean_(links), origin: key, created_at: now, created_by: 'reports folder', updated_at: now, updated_by: 'reports folder', version: 1 }, foNoteSplit_(body)));
    known[key] = 1; seen.push(key);
  };
  files.filter(f => f.getMimeType() === 'application/pdf').forEach(f => {
    const key = 'file:' + f.getId(); if (known[key]) return;
    const e = byFile[f.getName()] || {}, d = f.getDateCreated ? Utilities.formatDate(f.getDateCreated(), FO.TZ, 'yyyy-MM-dd') : '';
    make(key, e, [{ kind: 'pdf', label: 'Open PDF', file_id: f.getId() }], foNoteTitleOf_(f.getName()), d);
  });
  index.filter(e => e && e.url && !e.file).forEach(e => {
    const key = 'page:' + String(e.key || e.url).slice(0, 200); if (known[key]) return;
    if (!/^https:\/\//.test(String(e.url))) return;
    make(key, e, [{ kind: 'page', label: foNoteClean_(e.label, 60) || 'Open the report', url: String(e.url) }], 'Report', '');
  });
  if (add.length) {
    const lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      add.forEach(r => foAppend_('FounderNotes', r));
      foSettingSet_('notes_imported', JSON.stringify(seen.slice(-3000)));
      foAudit_(user.email, 'notes_reports_in', add.length + ' report' + (add.length > 1 ? 's' : '') + ' from the Drive folder', 'ok');
    } finally { lock.releaseLock(); }
  }
  return { added: add.length };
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
  let sync = {}; try { sync = foNotesSync_(user, !!b.sync); } catch (e) { sync = { error: 'Reports from Drive could not be checked just now.' }; }
  const notes = foRows_('FounderNotes').map(foNoteOut_).sort((x, y) => (x.updated_at < y.updated_at ? 1 : -1));
  const deleted = foRows_('DeletedRecords').filter(d => d.kind === 'note').slice(-20).reverse().map(d => ({ deleted_id: d.deleted_id, deleted_at: d.deleted_at, summary: d.summary }));
  let folder_url = ''; try { const id = foSettings_().notes_folder; if (id) folder_url = 'https://drive.google.com/drive/folders/' + id; } catch (e) {}
  return { notes, categories: FO_NOTES.CATS, deleted, max_body: FO_NOTES.MAX_BODY, reports_added: sync.added || 0, reports_error: sync.error || '', folder_url };
}

function foNotesSave_(b, user) {
  const n = b.note || {};
  const title = foNoteClean_(n.title, 160), body = String(n.body == null ? '' : n.body).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/\s+$/, '');
  if (!title) return { ok: false, error: 'Give the note a title.' };
  if (body.length > FO_NOTES.MAX_BODY) return { ok: false, error: 'The note is too long (' + body.length.toLocaleString('en-IN') + ' characters; up to ' + FO_NOTES.MAX_BODY.toLocaleString('en-IN') + '). Split it into two notes.' };
  const category = FO_NOTES.CATS[n.category] ? n.category : 'other', date = n.note_date ? foDate_(n.note_date) : '';
  if (n.note_date && !date) return { ok: false, error: 'The date is not valid.' };
  const rec = Object.assign({ title, category, tags: foNoteTags_(n.tags), source: foNoteClean_(n.source, 200), note_date: date, pinned: n.pinned ? 'yes' : '' }, foNoteSplit_(body));
  if (n.links !== undefined) rec.links = foNoteLinksClean_(n.links);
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

function foNotesFile_(b, user) {
  const id = String(b.file_id || '');
  if (!foRows_('FounderNotes').some(r => foNoteLinksOf_(r).some(l => l.kind === 'pdf' && l.file_id === id))) return { ok: false, error: 'This PDF is not linked to any note.' };
  let f; try { f = DriveApp.getFileById(id); } catch (e) { return { ok: false, code: 'gone', error: 'The PDF is no longer in Drive (maybe it was moved or deleted).' }; }
  if (f.getMimeType() !== 'application/pdf') return { ok: false, error: 'That file is not a PDF.' };
  if (Number(f.getSize()) > FO_NOTES.MAX_PDF * 1.4) return { ok: false, code: 'big', error: 'This PDF is too big to open here. Use “Open in Drive”.', drive_url: foNoteDriveUrl_(id) };
  foAudit_(user.email, 'note_pdf_open', id, 'ok');
  return { name: f.getName(), mime: 'application/pdf', data: Utilities.base64Encode(f.getBlob().getBytes()), drive_url: foNoteDriveUrl_(id) };
}

function foNotesUpload_(b, user) {
  const name = foNoteClean_(b.name, 150).replace(/[\\/:*?"<>|]+/g, ' ') || 'Report.pdf', data = String(b.data || '');
  if (!data) return { ok: false, error: 'No file was sent.' };
  if (data.length > FO_NOTES.MAX_PDF * 1.37) return { ok: false, error: 'The PDF is too big (up to 15 MB).' };
  let bytes; try { bytes = Utilities.base64Decode(data); } catch (e) { return { ok: false, error: 'The file could not be read.' }; }
  if (String.fromCharCode.apply(null, bytes.slice(0, 4).map(x => (x + 256) % 256)) !== '%PDF') return { ok: false, error: 'Only PDF files can be attached.' };
  const folder = foNoteFolder_(), file = folder.createFile(Utilities.newBlob(bytes, 'application/pdf', /\.pdf$/i.test(name) ? name : name + '.pdf'));
  const id = file.getId();
  // remember it so the folder check does not also turn it into a separate report note
  let seen = []; try { seen = JSON.parse(foSettings_().notes_imported || '[]'); } catch (e) {}
  seen.push('file:' + id); foSettingSet_('notes_imported', JSON.stringify(seen.slice(-3000)));
  foAudit_(user.email, 'note_pdf_upload', id + ' ' + name.slice(0, 80), 'ok');
  return { link: { kind: 'pdf', label: name.replace(/\.pdf$/i, '').slice(0, 120), file_id: id } };
}

// ---------------------------------------------------------------- install ----------------
// Joins the other files when the project loads (this file comes after them): the FounderNotes tab and seven founder-only routes.
(function foNotesInstall_() {
  if (FO_TABS.FounderNotes) return;
  FO_TABS.FounderNotes = ['note_id', 'title', 'category', 'tags', 'source', 'note_date', 'pinned', 'links', 'origin', 'body', 'body_2', 'body_3', 'body_4', 'created_at', 'created_by', 'updated_at', 'updated_by', 'version'];
  const routes0 = foRoutes_;
  foRoutes_ = function () {
    return Object.assign(routes0(), { 'f.notes.list': [foNotesList_, 'founder'], 'f.notes.save': [foNotesSave_, 'founder'], 'f.notes.pin': [foNotesPin_, 'founder'],
      'f.notes.delete': [foNotesDelete_, 'founder'], 'f.notes.restore': [foNotesRestore_, 'founder'], 'f.notes.file': [foNotesFile_, 'founder'], 'f.notes.upload': [foNotesUpload_, 'founder'] });
  };
})();
