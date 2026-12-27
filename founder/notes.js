/**
 * AP Villas Founder OS · Founder Notes (back end: docs/founder-os/FoNotes.gs). Tab "Founder Notes" under Decisions & reports, founder only.
 * A private notebook for advice worth keeping, business decisions and strategies: add, edit, remove (with undo), pin, categories,
 * tags, search, dates, CSV export, links and PDFs. Stored in the private Founder OS sheet (tab FounderNotes), so it is the same on every device.
 * Reports: PDFs in the private Drive folder "AP Villas Founder Notes Reports" turn into Report notes by themselves; "Open PDF" opens one here.
 */
(function () {
  'use strict';
  var U = window.FoUI; if (!U) return;
  var esc = U.esc, $ = U.$, $$ = U.$$, toast = U.toast;
  var CATS = { report: 'Report', strategy: 'Strategy', decision: 'Decision', platform: 'Platform advice', operations: 'Operations', marketing: 'Marketing', finance: 'Finance', idea: 'Idea', other: 'Other' };
  var HUE = { report: '#8A5A12', strategy: '#1B5A44', decision: '#7A5A12', platform: '#2F5D8A', operations: '#5B4B8A', marketing: '#A2453A', finance: '#2E7D5B', idea: '#B07A16', other: '#6B7280' };
  var X = { notes: null, deleted: [], folder: '', max: 19600, q: '', cat: 'all', tag: '', sort: 'updated', open: {}, err: '' };

  // the tab: Decisions & reports, right after Recommendations; founder only (managers and viewers never see it)
  var MODS = U.MODULES, at = -1;
  MODS.forEach(function (m, i) { if (m.id === 'strategy') at = i; });
  if (!MODS.some(function (m) { return m.id === 'notes'; })) MODS.splice(at >= 0 ? at + 1 : MODS.length, 0, { id: 'notes', label: 'Founder Notes', ic: 'report', founderOnly: true });

  (function css() {
    if (document.getElementById('fn-css')) return;
    var s = document.createElement('style'); s.id = 'fn-css';
    s.textContent = [
      '.fn-chips{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 14px}',
      '.fn-chip{border:1px solid var(--line);background:var(--card);color:inherit;border-radius:999px;padding:6px 12px;font:inherit;font-size:12.5px;cursor:pointer;display:inline-flex;gap:6px;align-items:center}',
      '.fn-chip small{color:var(--muted);font-size:11px}',
      '.fn-chip.is-on{background:var(--em-2);border-color:var(--em-2);color:#fff}.fn-chip.is-on small{color:rgba(255,255,255,.8)}',
      '.fn-sec{font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:18px 0 8px}',
      '.fn-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:12px;align-items:start}',
      '.fn-note{position:relative;border-left:4px solid var(--fn-c,var(--gold))}',
      '.fn-note.is-pin{box-shadow:0 0 0 1px rgba(201,162,79,.55),var(--shadow)}',
      '.fn-top{display:flex;gap:8px;align-items:center;justify-content:space-between;margin-bottom:6px}',
      '.fn-cat{display:inline-block;font-size:11px;font-weight:700;padding:3px 8px;border-radius:999px;color:#fff;background:var(--fn-c,var(--gold))}',
      '.fn-note h3{font-size:16px;margin:2px 0 4px;display:block;line-height:1.3}',
      '.fn-meta{font-size:11.5px;color:var(--muted);margin-bottom:8px}',
      '.fn-body{white-space:pre-wrap;word-break:break-word;font-size:13.5px;line-height:1.55;color:var(--ink)}',
      '.fn-body.is-clamp{display:-webkit-box;-webkit-line-clamp:6;-webkit-box-orient:vertical;overflow:hidden}',
      '.fn-body mark,.fn-note h3 mark{background:rgba(201,162,79,.35);color:inherit;border-radius:3px;padding:0 1px}',
      '.fn-tags{display:flex;flex-wrap:wrap;gap:5px;margin-top:10px}',
      '.fn-tag{font:inherit;font-size:11.5px;border:1px dashed var(--line);background:transparent;color:var(--ink-2);border-radius:999px;padding:2px 9px;cursor:pointer}',
      '.fn-tag:hover{border-color:var(--gold-2)}',
      '.fn-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px;padding-top:10px;border-top:1px solid var(--line)}',
      '.fn-pin{border:0;background:transparent;cursor:pointer;font-size:18px;line-height:1;color:var(--muted);padding:2px 4px;border-radius:6px}',
      '.fn-pin.is-on{color:var(--gold-2)}.fn-pin:hover{background:var(--gold-soft)}',
      '.fn-more{border:0;background:none;color:var(--em-2);font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;padding:4px 0}',
      '.fn-count{font-size:11.5px;color:var(--muted);text-align:right;margin-top:-8px}',
      '.fn-confirm{display:inline-flex;gap:6px;align-items:center;font-size:12.5px;color:var(--bad);font-weight:600}',
      '#fn-body{min-height:300px;resize:vertical;font:inherit;font-size:14px;line-height:1.5}',
      '.fn-links{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}',
      '.fn-link{display:inline-flex;align-items:center;gap:6px}',
      '.fn-edlinks{display:grid;gap:6px;margin:0 0 10px}',
      '.fn-edlink{display:flex;gap:8px;align-items:center;font-size:13px;border:1px solid var(--line);border-radius:10px;padding:6px 10px}',
      '.fn-edlink span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.fn-addlink{display:grid;grid-template-columns:1fr 2fr auto;gap:6px;margin-bottom:8px}',
      '@media (max-width:560px){.fn-grid{grid-template-columns:1fr}.fn-addlink{grid-template-columns:1fr}}',
    ].join('\n');
    document.head.appendChild(s);
  })();

  function need(j) { return j && j.error === 'Unknown action.' ? 'Founder Notes needs the Founder OS server update (add FoNotes.gs to the Apps Script project and deploy a new version).' : (j && j.error) || 'Something went wrong.'; }
  function fetchNotes(sync) {
    return U.api('f.notes.list', sync ? { sync: true } : {}).then(function (j) {
      if (!j.ok) throw new Error(need(j));
      X.notes = j.notes || []; X.deleted = j.deleted || []; X.folder = j.folder_url || ''; if (j.max_body) X.max = j.max_body; if (j.categories) CATS = j.categories; X.err = j.reports_error || '';
      if (j.reports_added) toast(j.reports_added + ' new report' + (j.reports_added > 1 ? 's' : '') + ' added from Drive');
      return j;
    });
  }
  function todayIst() { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); } catch (e) { return U.today(); } }
  function dateText(d) { return d ? U.dmy(d) : ''; }
  function tagsOf(n) { return String(n.tags || '').split(',').map(function (t) { return t.trim(); }).filter(Boolean); }
  function hay(n) { return [n.title, n.body, n.tags, n.source, CATS[n.category] || '', (n.links || []).map(function (l) { return l.label; }).join(' ')].join(' \n ').toLowerCase(); }
  function matches(n) {
    if (X.cat !== 'all' && n.category !== X.cat) return false;
    if (X.tag && tagsOf(n).indexOf(X.tag) < 0) return false;
    if (X.q) { var h = hay(n); return X.q.toLowerCase().split(/\s+/).filter(Boolean).every(function (w) { return h.indexOf(w) >= 0; }); }
    return true;
  }
  /** Marks the search words: the text is split on them and every piece escaped, so nothing a note says can become markup. */
  function hi(text) {
    var words = X.q.split(/\s+/).filter(function (w) { return w.length > 1; }).map(function (w) { return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); });
    if (!words.length) return esc(text);
    return String(text).split(new RegExp('(' + words.join('|') + ')', 'gi')).map(function (part, i) { return i % 2 ? '<mark>' + esc(part) + '</mark>' : esc(part); }).join('');
  }
  function sortList(list) {
    var key = X.sort === 'date' ? function (n) { return (n.note_date || n.created_at.slice(0, 10)) + n.created_at; } : X.sort === 'created' ? function (n) { return n.created_at; } : function (n) { return n.updated_at; };
    return list.slice().sort(function (a, b) { var x = key(a), y = key(b); return x < y ? 1 : x > y ? -1 : 0; });
  }

  function view(page) {
    if (!U.isFounder()) { page.innerHTML = '<div class="fo-card"><b>Founder Notes are for the founder only.</b></div>'; return; }
    page.innerHTML = U.hello('Founder Notes', 'Your private notebook: advice worth keeping, business decisions and the reasons behind them, strategies. Only you can see it.') + '<div id="fn-root"><div class="fo-loading"><div class="fo-spin"></div></div></div>';
    if (X.notes) draw(page);
    fetchNotes().then(function () { if ($('#fn-root', page)) draw(page); }).catch(function (e) { X.err = e.message; if ($('#fn-root', page)) draw(page); });
  }

  function draw(page) {
    var root = $('#fn-root', page); if (!root) return;
    if (!X.notes) { root.innerHTML = '<div class="fo-card"><b>Founder Notes could not load.</b><p class="fo-hint">' + esc(X.err) + '</p><div class="fo-toolbar"><button class="btn btn--sm" id="fn-retry">Try again</button></div></div>'; $('#fn-retry', root).onclick = function () { view(page); }; return; }
    var all = X.notes, list = sortList(all.filter(matches)), pinned = list.filter(function (n) { return n.pinned; }), rest = list.filter(function (n) { return !n.pinned; });
    var counts = {}; all.forEach(function (n) { counts[n.category] = (counts[n.category] || 0) + 1; });
    var chips = '<button class="fn-chip' + (X.cat === 'all' ? ' is-on' : '') + '" data-cat="all">All <small>' + all.length + '</small></button>' +
      Object.keys(CATS).filter(function (k) { return counts[k] || X.cat === k; }).map(function (k) { return '<button class="fn-chip' + (X.cat === k ? ' is-on' : '') + '" data-cat="' + esc(k) + '">' + esc(CATS[k]) + ' <small>' + (counts[k] || 0) + '</small></button>'; }).join('');
    root.innerHTML =
      (X.err ? '<div class="fo-alert fo-alert--bad">' + esc(X.err) + '</div>' : '') +
      '<div class="fo-toolbar"><input class="fo-input" id="fn-q" type="search" placeholder="Search notes: words, tags, source…" value="' + esc(X.q) + '" autocomplete="off">' +
      U.sel('fn-sort', [['updated', 'Last edited first'], ['date', 'By note date'], ['created', 'Newest added first']], X.sort) +
      '<button class="btn btn--primary" id="fn-new">+ New note</button><button class="btn btn--sm" id="fn-csv" title="Download every note as a spreadsheet file">Export CSV</button><button class="btn btn--sm" id="fn-sync" title="Look for new report PDFs in the Drive folder now">Check for new reports</button>' +
      (X.folder ? '<a class="btn btn--sm" href="' + esc(X.folder) + '" target="_blank" rel="noopener noreferrer">Reports folder in Drive</a>' : '') + '</div>' +
      '<div class="fn-chips">' + chips + (X.tag ? '<button class="fn-chip is-on" data-untag>#' + esc(X.tag) + ' ✕</button>' : '') + '</div>' +
      (!all.length ? '<div class="fo-card fo-empty">No notes yet. Tap “New note” to keep your first one: a piece of advice, a decision and why you took it, or a plan.</div>'
        : !list.length ? '<div class="fo-card fo-empty">No note matches this search. <button class="fo-linkbtn" id="fn-clear">Show all notes</button></div>'
        : (pinned.length ? '<div class="fn-sec">📌 Pinned · ' + pinned.length + '</div><div class="fn-grid">' + pinned.map(card).join('') + '</div>' : '') +
          (rest.length ? '<div class="fn-sec">' + (pinned.length ? 'Other notes' : 'Notes') + ' · ' + rest.length + '</div><div class="fn-grid">' + rest.map(card).join('') + '</div>' : '')) +
      (X.deleted.length ? '<details class="fo-card" style="margin-top:18px"><summary style="cursor:pointer;font-weight:600">Recently removed · ' + X.deleted.length + '</summary><div class="fo-tablewrap" style="margin-top:10px"><table class="fo-table"><tbody>' +
        X.deleted.map(function (d) { return '<tr><td>' + esc(d.summary) + '<br><small class="fo-hint">removed ' + esc(U.when(d.deleted_at)) + '</small></td><td class="num"><button class="btn btn--sm" data-restore="' + esc(d.deleted_id) + '">Bring back</button></td></tr>'; }).join('') +
        '</tbody></table></div></details>' : '');

    var q = $('#fn-q', root), t;
    q.oninput = function () { clearTimeout(t); t = setTimeout(function () { X.q = q.value.trim(); draw(page); var nq = $('#fn-q', page); if (nq) { nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); } }, 180); };
    $('#fn-sort', root).onchange = function () { X.sort = this.value; draw(page); };
    $('#fn-new', root).onclick = function () { editor(null, page); };
    $('#fn-csv', root).onclick = function () { exportCsv(); };
    $('#fn-sync', root).onclick = function () { var b = this; b.disabled = true; fetchNotes(true).then(function (j) { if (!j.reports_added) toast('No new reports in the Drive folder'); draw(page); }).catch(function (e) { b.disabled = false; toast(e.message, true); }); };
    $$('[data-pdf]', root).forEach(function (b) { b.onclick = function () { openPdf(b.dataset.pdf, b); }; });
    var clr = $('#fn-clear', root); if (clr) clr.onclick = function () { X.q = ''; X.cat = 'all'; X.tag = ''; draw(page); };
    $$('[data-cat]', root).forEach(function (b) { b.onclick = function () { X.cat = b.dataset.cat; draw(page); }; });
    $$('[data-untag]', root).forEach(function (b) { b.onclick = function () { X.tag = ''; draw(page); }; });
    $$('[data-tag]', root).forEach(function (b) { b.onclick = function () { X.tag = b.dataset.tag; draw(page); window.scrollTo({ top: 0, behavior: 'smooth' }); }; });
    $$('[data-more]', root).forEach(function (b) { b.onclick = function () { var id = b.dataset.more; X.open[id] = !X.open[id]; draw(page); }; });
    $$('[data-edit]', root).forEach(function (b) { b.onclick = function () { editor(byId(b.dataset.edit), page); }; });
    $$('[data-copy]', root).forEach(function (b) { b.onclick = function () { copy(byId(b.dataset.copy)); }; });
    $$('[data-pin]', root).forEach(function (b) { b.onclick = function () { pin(byId(b.dataset.pin), page); }; });
    $$('[data-del]', root).forEach(function (b) { b.onclick = function () { askDelete(b, byId(b.dataset.del), page); }; });
    $$('[data-restore]', root).forEach(function (b) { b.onclick = function () { b.disabled = true; restore(b.dataset.restore, page); }; });
  }
  function byId(id) { return (X.notes || []).filter(function (n) { return n.note_id === id; })[0]; }

  function card(n) {
    var c = HUE[n.category] || HUE.other, long = n.body.length > 420 || n.body.split('\n').length > 7, open = X.open[n.note_id] || !!X.q;
    var meta = [n.note_date ? dateText(n.note_date) : 'Added ' + dateText(n.created_at), n.source ? esc(n.source) : '', n.updated_at && n.updated_at !== n.created_at ? 'edited ' + esc(U.ago(n.updated_at)) : ''].filter(Boolean).join(' · ');
    return '<article class="fo-card fn-note' + (n.pinned ? ' is-pin' : '') + '" style="--fn-c:' + c + '">' +
      '<div class="fn-top"><span class="fn-cat">' + esc(CATS[n.category] || 'Other') + '</span><button class="fn-pin' + (n.pinned ? ' is-on' : '') + '" data-pin="' + esc(n.note_id) + '" title="' + (n.pinned ? 'Unpin' : 'Pin to the top') + '" aria-label="' + (n.pinned ? 'Unpin' : 'Pin to the top') + '" aria-pressed="' + n.pinned + '">' + (n.pinned ? '★' : '☆') + '</button></div>' +
      '<h3>' + hi(n.title) + '</h3><div class="fn-meta">' + meta + '</div>' +
      (n.body ? '<div class="fn-body' + (long && !open ? ' is-clamp' : '') + '">' + hi(n.body) + '</div>' + (long && !X.q ? '<button class="fn-more" data-more="' + esc(n.note_id) + '">' + (open ? 'Show less' : 'Read the whole note') + '</button>' : '') : '') +
      linksHtml(n) +
      (tagsOf(n).length ? '<div class="fn-tags">' + tagsOf(n).map(function (t) { return '<button class="fn-tag" data-tag="' + esc(t) + '">#' + esc(t) + '</button>'; }).join('') + '</div>' : '') +
      '<div class="fn-acts"><button class="btn btn--sm" data-edit="' + esc(n.note_id) + '">Edit</button><button class="btn btn--sm" data-copy="' + esc(n.note_id) + '">Copy text</button><span style="flex:1"></span><button class="btn btn--sm" data-del="' + esc(n.note_id) + '">Remove</button></div>' +
      '</article>';
  }

  function linksHtml(n) {
    var l = n.links || []; if (!l.length) return '';
    return '<div class="fn-links">' + l.map(function (x) {
      if (x.kind === 'pdf') return '<button class="btn btn--sm btn--primary fn-link" data-pdf="' + esc(x.file_id) + '">📄 ' + esc(x.label === 'Open PDF' ? 'Open PDF' : 'Open PDF: ' + x.label) + '</button>' +
        '<a class="btn btn--sm" href="https://drive.google.com/file/d/' + encodeURIComponent(x.file_id) + '/view" target="_blank" rel="noopener noreferrer" title="Open in Google Drive (signed in as the business account)">Drive</a>';
      return '<a class="btn btn--sm btn--primary fn-link" href="' + esc(x.url) + '" target="_blank" rel="noopener noreferrer">↗ ' + esc(x.label) + '</a>';
    }).join('') + '</div>';
  }
  /** Opens a linked PDF inside Founder OS: the server sends it, the phone shows it (works even if the phone is signed in to another Google account). */
  function openPdf(id, btn) {
    var w = null; try { w = window.open('', '_blank'); } catch (e) {}
    if (w) { try { w.document.title = 'Opening PDF…'; w.document.body.style.font = '15px sans-serif'; w.document.body.textContent = 'Opening the PDF…'; } catch (e) {} }
    if (btn) btn.disabled = true;
    U.api('f.notes.file', { file_id: id }).then(function (j) {
      if (btn) btn.disabled = false;
      if (!j.ok) { if (w) w.close(); toast(need(j), true); if (j.drive_url) window.open(j.drive_url, '_blank', 'noopener'); return; }
      var bin = atob(j.data), arr = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      var url = URL.createObjectURL(new Blob([arr], { type: 'application/pdf' }));
      if (w) w.location.href = url; else { var a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.download = j.name || 'report.pdf'; document.body.appendChild(a); a.click(); a.remove(); }
      setTimeout(function () { URL.revokeObjectURL(url); }, 120000);
    }).catch(function (e) { if (btn) btn.disabled = false; if (w) w.close(); toast(e.message, true); });
  }
  function editor(n, page) {
    var isNew = !n; n = n || { title: '', body: '', category: X.cat !== 'all' ? X.cat : 'strategy', tags: X.tag || '', source: '', note_date: todayIst(), pinned: false };
    var p = U.drawer('<div class="fo-drawer__head"><div><h2 class="serif" style="font-size:24px">' + (isNew ? 'New note' : 'Edit note') + '</h2>' +
      (isNew ? '<div class="fo-hint">Only you can see your notes.</div>' : '<div class="fo-hint">Added ' + esc(U.when(n.created_at)) + (n.updated_at !== n.created_at ? ' · last edited ' + esc(U.when(n.updated_at)) : '') + '</div>') +
      '</div><button class="fo-iconbtn" data-close aria-label="Close">' + U.icon('x') + '</button></div>' +
      '<div class="fo-form"><label class="fo-field full">Title<input id="fn-title" maxlength="160" placeholder="e.g. Airbnb tips: photos and interior" value="' + esc(n.title) + '"></label>' +
      '<label class="fo-field">Category' + U.sel('fn-cat', Object.keys(CATS).map(function (k) { return [k, CATS[k]]; }), n.category) + '</label>' +
      '<label class="fo-field">Date<input id="fn-date" type="date" value="' + esc(n.note_date || '') + '"></label>' +
      '<label class="fo-field full">Where it came from (optional)<input id="fn-src" maxlength="200" placeholder="e.g. Airbnb representative, a call with a travel agent, my own idea" value="' + esc(n.source) + '"></label>' +
      '<label class="fo-field full">Tags (optional, separated by commas)<input id="fn-tags" maxlength="400" placeholder="e.g. airbnb, pricing, photos" value="' + esc(n.tags) + '"></label>' +
      '<label class="fo-field full">Note<textarea id="fn-body" maxlength="' + X.max + '" placeholder="Write or paste the note. What was said or decided, why, and what to do next.">' + esc(n.body) + '</textarea></label>' +
      '<div class="fn-count full" id="fn-count"></div>' +
      '<div class="fo-field full">Links and PDFs (optional)<div class="fn-edlinks" id="fn-links"></div>' +
      '<div class="fn-addlink"><input id="fn-ll" maxlength="120" placeholder="Button name, e.g. Full report"><input id="fn-lu" type="url" placeholder="https://…"><button class="btn btn--sm" type="button" id="fn-ladd">Add link</button></div>' +
      '<label class="btn btn--sm" style="justify-self:start;cursor:pointer">📄 Attach a PDF<input type="file" id="fn-pdf" accept="application/pdf,.pdf" hidden></label><span class="fo-hint" id="fn-pdfmsg"> Saved in your private Drive folder, up to 15 MB.</span></div>' +
      '<label class="fo-field full" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="fn-pinned" style="width:auto"' + (n.pinned ? ' checked' : '') + '> Pin to the top</label></div>' +
      '<div class="fo-msg" id="fn-msg"></div>' +
      '<div class="fo-toolbar"><button class="btn btn--primary" id="fn-save">' + (isNew ? 'Save note' : 'Save changes') + '</button><button class="btn" data-close>Cancel</button><span class="fo-hint">Ctrl or ⌘ + Enter saves</span></div>');
    var body = $('#fn-body', p), cnt = $('#fn-count', p), links = (n.links || []).slice();
    var drawLinks = function () {
      $('#fn-links', p).innerHTML = links.length ? links.map(function (l, i) { return '<div class="fn-edlink">' + (l.kind === 'pdf' ? '📄' : '↗') + '<span>' + esc(l.label) + (l.kind === 'page' ? ' · ' + esc(l.url) : ' · PDF') + '</span><button class="fo-iconbtn" type="button" data-rmlink="' + i + '" aria-label="Remove this link">' + U.icon('x') + '</button></div>'; }).join('') : '<span class="fo-hint">None yet.</span>';
      $$('[data-rmlink]', p).forEach(function (b) { b.onclick = function () { links.splice(Number(b.dataset.rmlink), 1); drawLinks(); }; });
    };
    drawLinks();
    $('#fn-ladd', p).onclick = function () {
      var u = $('#fn-lu', p).value.trim(), lb = $('#fn-ll', p).value.trim();
      if (!/^https:\/\/\S+$/.test(u)) { $('#fn-msg', p).textContent = 'Paste a full link that starts with https://'; return; }
      links.push({ kind: 'page', label: lb || 'Open', url: u }); $('#fn-lu', p).value = ''; $('#fn-ll', p).value = ''; $('#fn-msg', p).textContent = ''; drawLinks();
    };
    $('#fn-pdf', p).onchange = function () {
      var f = this.files && this.files[0], msg = $('#fn-pdfmsg', p), inp = this; if (!f) return;
      if (f.size > 15 * 1024 * 1024) { msg.textContent = ' That PDF is over 15 MB.'; inp.value = ''; return; }
      msg.textContent = ' Uploading ' + f.name + '…';
      var rd = new FileReader();
      rd.onload = function () {
        U.api('f.notes.upload', { name: f.name, data: String(rd.result).split(',')[1] || '' }).then(function (j) {
          inp.value = '';
          if (!j.ok) { msg.textContent = ' ' + need(j); return; }
          links.push(j.link); drawLinks(); msg.textContent = ' Attached. Save the note to keep it.';
        }).catch(function (e) { inp.value = ''; msg.textContent = ' ' + e.message; });
      };
      rd.onerror = function () { msg.textContent = ' The file could not be read.'; };
      rd.readAsDataURL(f);
    };
    var count = function () { var l = body.value.length; cnt.textContent = l.toLocaleString('en-IN') + ' / ' + X.max.toLocaleString('en-IN') + ' characters'; };
    body.oninput = count; count();
    setTimeout(function () { (isNew ? $('#fn-title', p) : body).focus(); }, 30);
    var save = function () {
      var m = $('#fn-msg', p), btn = $('#fn-save', p);
      var rec = { note_id: n.note_id || '', version: n.version, title: $('#fn-title', p).value.trim(), category: $('#fn-cat', p).value, note_date: $('#fn-date', p).value, source: $('#fn-src', p).value.trim(), tags: $('#fn-tags', p).value, body: body.value, pinned: $('#fn-pinned', p).checked, links: links };
      if (!rec.title) { m.textContent = 'Give the note a title.'; $('#fn-title', p).focus(); return; }
      btn.disabled = true; m.textContent = '';
      U.api('f.notes.save', { note: rec }).then(function (j) {
        btn.disabled = false;
        if (!j.ok) { m.textContent = need(j); return; }
        X.notes = (X.notes || []).filter(function (x) { return x.note_id !== j.note.note_id; }).concat([j.note]);
        p.closest('.fo-drawer').remove(); toast(isNew ? 'Note saved' : 'Changes saved'); draw(page);
      }).catch(function (e) { btn.disabled = false; m.textContent = e.message; });
    };
    $('#fn-save', p).onclick = save;
    p.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); } });
  }

  function pin(n, page) {
    if (!n) return;
    var want = !n.pinned; n.pinned = want; draw(page);
    U.api('f.notes.pin', { note_id: n.note_id, pinned: want }).then(function (j) {
      if (!j.ok) { n.pinned = !want; draw(page); toast(need(j), true); return; }
      Object.assign(n, j.note); draw(page);
    }).catch(function (e) { n.pinned = !want; draw(page); toast(e.message, true); });
  }

  function askDelete(btn, n, page) {
    if (!n) return;
    var box = document.createElement('span'); box.className = 'fn-confirm'; box.innerHTML = 'Remove this note? <button class="btn btn--sm" data-yes>Remove</button><button class="btn btn--sm" data-no>Keep</button>';
    btn.replaceWith(box);
    $('[data-no]', box).onclick = function () { draw(page); };
    $('[data-yes]', box).onclick = function () {
      $('[data-yes]', box).disabled = true;
      U.api('f.notes.delete', { note_id: n.note_id }).then(function (j) {
        if (!j.ok) { toast(need(j), true); draw(page); return; }
        X.notes = X.notes.filter(function (x) { return x.note_id !== n.note_id; });
        X.deleted.unshift({ deleted_id: j.deleted_id, deleted_at: new Date().toISOString(), summary: (CATS[n.category] || 'Note') + ': ' + n.title });
        draw(page); undoToast(j.deleted_id, page);
      }).catch(function (e) { toast(e.message, true); draw(page); });
    };
  }
  function undoToast(delId, page) {
    var t = document.createElement('div'); t.className = 'fo-toast'; t.setAttribute('role', 'status');
    t.innerHTML = 'Note removed. <button class="fo-linkbtn" style="color:inherit;text-decoration:underline;margin-left:6px">Undo</button>';
    document.body.appendChild(t);
    var gone = setTimeout(function () { t.remove(); }, 8000);
    t.querySelector('button').onclick = function () { clearTimeout(gone); t.remove(); restore(delId, page); };
  }
  function restore(delId, page) {
    U.api('f.notes.restore', { deleted_id: delId }).then(function (j) {
      if (!j.ok) { toast(need(j), true); draw(page); return; }
      X.notes = X.notes.filter(function (x) { return x.note_id !== j.note.note_id; }).concat([j.note]);
      X.deleted = X.deleted.filter(function (d) { return d.deleted_id !== delId; });
      toast('Note is back'); draw(page);
    }).catch(function (e) { toast(e.message, true); draw(page); });
  }

  function plain(n) { return n.title + '\n' + [CATS[n.category], n.note_date ? dateText(n.note_date) : '', n.source].filter(Boolean).join(' · ') + '\n\n' + n.body + ((n.links || []).filter(function (l) { return l.kind === 'page'; }).map(function (l) { return '\n' + l.label + ': ' + l.url; }).join('')) + (tagsOf(n).length ? '\n\n' + tagsOf(n).map(function (t) { return '#' + t; }).join(' ') : ''); }
  function copy(n) {
    if (!n) return;
    var txt = plain(n);
    var done = function () { toast('Copied'); }, fail = function () { toast('Could not copy on this device. Open the note with Edit and copy from there.', true); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, fail); else fail();
  }
  function exportCsv() {
    var list = sortList(X.notes || []);
    U.csvDownload('founder-notes-' + todayIst(), ['Title', 'Category', 'Date', 'Source', 'Tags', 'Pinned', 'Note', 'Links', 'Added', 'Last edited'],
      list.map(function (n) { return [n.title, CATS[n.category] || n.category, n.note_date, n.source, n.tags, n.pinned ? 'yes' : '', n.body, (n.links || []).map(function (l) { return l.kind === 'pdf' ? 'https://drive.google.com/file/d/' + l.file_id + '/view' : l.url; }).join(' '), n.created_at, n.updated_at]; }));
  }

  U.VIEWS.notes = view;
  window.FoNotes = { view: view, reload: fetchNotes };
})();
