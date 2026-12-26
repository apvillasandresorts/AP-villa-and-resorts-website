// BRANCH-ONLY PREVIEW (never merged): answers the portal's server calls in the browser so the Founder Notes tab can be tried on a phone.
// The Airbnb note is the real first note; the other two are made-up samples. Nothing is saved anywhere: a reload starts over.
(function () {
  try { localStorage.setItem('fo_t', 'demo'); localStorage.setItem('fo_u', JSON.stringify({ email: 'demo@example.com', role: 'founder', name: 'Apoorv' })); } catch (e) {}
  if (!location.hash) location.hash = '#/notes';
  var bundle = null, real = window.fetch.bind(window), seq = 100;
  function id(p) { return p + '-DEMO' + (seq++); }
  function now() { return new Date().toISOString(); }
  var AIRBNB = 'My note: I asked the Airbnb representative how to improve our listing and get more bookings on Airbnb. This is what they told me.\n\n' +
    'Everything is fine. I’d suggest updating some photos and rearranging the interior to make your listing more appealing and help increase views and reservations.\n\n' +
    'To boost reservations on Airbnb, here are a few strategies:\n\n' +
    '1. Optimize your listing\n- High-quality photos: Use well-lit photos that highlight your space’s unique features.\n- Compelling description: Write a warm, engaging description that connects with what guests are looking for.\n\n' +
    '2. Competitive pricing\n- Research local listings to set competitive rates.\n- Consider seasonal adjustments and limited-time promotions or discounts.\n\n' +
    '3. Enhance the guest experience\n- Add thoughtful touches (for example, local snacks, coffee, or a welcome note).\n- Respond quickly to inquiries and communicate clearly before and during the stay.\n\n' +
    '4. Encourage reviews\n- Ask guests to leave feedback after their stay.\n- Address any concerns promptly and professionally.\n\n' +
    '5. Build a community\n- Provide a guidebook with local recommendations.\n- Be friendly and responsive to guests.\n\n' +
    '6. Continuous improvement\n- Refresh photos and update your listing when you make changes.\n- Use guest feedback to improve over time.';
  function note(o) { return Object.assign({ note_id: id('NOTE'), tags: '', source: '', note_date: '', pinned: false, created_at: '2026-12-26T08:20:00+05:30', created_by: 'demo@example.com', updated_at: '2026-12-26T08:20:00+05:30', updated_by: 'demo@example.com', version: 1 }, o); }
  var N = [
    note({ title: 'Airbnb: how to get more views and bookings', category: 'platform', tags: 'airbnb, listing, photos, reviews', source: 'Airbnb representative (support chat), 26 Dec 2026', note_date: '2026-12-26', pinned: true, body: AIRBNB }),
    note({ title: 'Sample note: keep weekend rates firm in January', category: 'decision', tags: 'pricing, sample', source: 'Sample only', note_date: '2026-12-24', created_at: '2026-12-24T19:00:00+05:30', updated_at: '2026-12-24T19:00:00+05:30', body: 'A made-up example of a decision note.\n\nWhat I decided: no weekend discounts in January.\nWhy: weekends fill on their own.\nCheck again: 31 Jan.' }),
    note({ title: 'Sample note: idea for a welcome kit', category: 'idea', tags: 'guest experience, sample', source: 'Sample only', created_at: '2026-12-22T11:00:00+05:30', updated_at: '2026-12-23T09:30:00+05:30', body: 'A made-up example of an idea note: a small welcome kit with local snacks and a hand-written note.' }),
  ];
  var DEL = [], CATS = { strategy: 'Strategy', decision: 'Decision', platform: 'Platform advice', operations: 'Operations', marketing: 'Marketing', finance: 'Finance', idea: 'Idea', other: 'Other' };
  function tags(v) { var seen = {}, out = []; String(v || '').split(/[,#\n]/).map(function (t) { return t.replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 30); }).filter(Boolean).forEach(function (t) { if (!seen[t] && out.length < 12) { seen[t] = 1; out.push(t); } }); return out.join(', '); }
  function copy(o) { return JSON.parse(JSON.stringify(o)); }
  function find(i) { return N.filter(function (n) { return n.note_id === i; })[0]; }
  function handle(b) {
    var a = b.action;
    if (a === 'f.notes.list') return { ok: true, notes: copy(N), categories: CATS, deleted: copy(DEL), max_body: 19600 };
    if (a === 'f.notes.save') {
      var n = b.note || {}, title = String(n.title || '').trim().slice(0, 160), body = String(n.body || '').replace(/\s+$/, '');
      if (!title) return { ok: false, error: 'Give the note a title.' };
      if (body.length > 19600) return { ok: false, error: 'The note is too long.' };
      var rec = { title: title, category: CATS[n.category] ? n.category : 'other', tags: tags(n.tags), source: String(n.source || '').trim().slice(0, 200), note_date: n.note_date || '', pinned: !!n.pinned, body: body };
      if (n.note_id) { var cur = find(n.note_id); if (!cur) return { ok: false, error: 'This note was removed.' }; if (n.version != null && n.version !== cur.version) return { ok: false, error: 'This note was changed on another device since you opened it.' }; Object.assign(cur, rec, { updated_at: now(), version: cur.version + 1 }); return { ok: true, note: copy(cur) }; }
      var nn = note(Object.assign(rec, { created_at: now(), updated_at: now() })); N.push(nn); return { ok: true, note: copy(nn) };
    }
    if (a === 'f.notes.pin') { var p = find(b.note_id); if (!p) return { ok: false, error: 'This note was removed.' }; p.pinned = !!b.pinned; p.version++; return { ok: true, note: copy(p) }; }
    if (a === 'f.notes.delete') { var d = find(b.note_id); if (!d) return { ok: false, error: 'Already removed.' }; N = N.filter(function (x) { return x !== d; }); var did = id('DEL'); DEL.unshift({ deleted_id: did, deleted_at: now(), summary: CATS[d.category] + ': ' + d.title, _n: d }); return { ok: true, deleted_id: did }; }
    if (a === 'f.notes.restore') { var r = DEL.filter(function (x) { return x.deleted_id === b.deleted_id; })[0]; if (!r) return { ok: false, error: 'Not found.' }; DEL = DEL.filter(function (x) { return x !== r; }); r._n.version++; N.push(r._n); return { ok: true, note: copy(r._n) }; }
    return { ok: false, error: 'Demo page: this needs the real server.' };
  }
  window.fetch = function (url, opts) {
    var u = String(url);
    if (u.indexOf('/api/fo') >= 0 || u.indexOf('script.google.com') >= 0) {
      var body = {}; try { body = JSON.parse(opts && opts.body || '{}'); } catch (e) {}
      var reply = function (o) { return new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } }); };
      if (body.action === 'f.data') return (bundle ? Promise.resolve(bundle) : real('demo-bundle.json').then(function (r) { return r.json(); }).then(function (j) { bundle = j; return j; })).then(reply);
      return new Promise(function (res) { setTimeout(function () { res(reply(handle(body))); }, 250); });
    }
    return real(url, opts);
  };
  document.addEventListener('DOMContentLoaded', function () {
    var n = document.createElement('div'); n.textContent = 'PREVIEW · the Airbnb note is real, the other notes and all booking data are samples. Nothing is saved.';
    n.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:9999;background:#7A5A12;color:#fff;font:600 12px/1.4 Inter,sans-serif;text-align:center;padding:6px 10px';
    document.body.appendChild(n);
  });
})();
