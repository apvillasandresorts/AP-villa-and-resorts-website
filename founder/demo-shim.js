/* PREVIEW ONLY (throwaway branch, never merged): answers the Founder OS API from fictional sample data so the Growth tab can be reviewed without signing in. */
(function () {
  var x = new XMLHttpRequest(); x.open('GET', 'demo-rec.json', false); x.send(); var D = JSON.parse(x.responseText);
  var fx = new XMLHttpRequest(); fx.open('GET', 'demo-facts.json', false); fx.send(); var FACTS = fx.status === 200 ? JSON.parse(fx.responseText) : null;
  localStorage.setItem('fo_t', 'demo'); localStorage.setItem('fo_u', JSON.stringify(D.user));
  var canned = {
    'f.growth.facts': FACTS ? { ok: true, facts: FACTS } : { ok: false, error: 'facts missing in preview' },
    'f.growth.partner.find': { ok: true, found: { source: 'OpenStreetMap (SAMPLE preview rows)', rows: [
      { org: 'SAMPLE Travels One', kind: 'travel_agency', city: 'Indore', address: 'Sample Road, Indore', website: 'https://example.com', phone: '+91 90000 00001', source_url: 'https://www.openstreetmap.org/' },
      { org: 'SAMPLE Tours Two', kind: 'tour_operator', city: 'Indore', address: 'Sample Nagar, Indore', website: '', phone: '', source_url: 'https://www.openstreetmap.org/' },
      { org: 'SAMPLE Holidays Three', kind: 'travel_agency', city: 'Indore', address: '', website: 'https://example.org', email: 'hello@example.org', source_url: 'https://www.openstreetmap.org/', already: true } ] } },
    'f.growth.partner.check': { ok: true, check: { host: 'example.com', pages: ['https://example.com/', 'https://example.com/contact'], emails: [{ email: 'hello@example.com', page: 'https://example.com/contact', same_domain: true }], phones: [{ phone: '+91 90000 00002', page: 'https://example.com/contact' }] } },
    'f.growth.people': { ok: true, people: { host: 'example.com', pages: ['https://example.com/team'], people: [{ name: 'Sample Person B', role: 'Director', email: '', page: 'https://example.com/team' }], emails: [] } },
  };
  var real = window.fetch.bind(window);
  window.fetch = function (url, opts) {
    var u = String(url);
    if (u.indexOf('/api/fo') < 0 && u.indexOf('script.google.com') < 0) return real(url, opts);
    var b = {}; try { b = JSON.parse(opts && opts.body || '{}'); } catch (e) {}
    var out = canned[b.action] || D.rec[b.action] || { ok: true, demo: true };
    if (/\.(save|send|log|import|delete|logged)$/.test(b.action) && !D.rec[b.action]) out = { ok: false, error: 'Preview only: nothing is saved here.' };
    return new Promise(function (r) { setTimeout(function () { r(new Response(JSON.stringify(out), { status: 200, headers: { 'Content-Type': 'application/json' } })); }, 150); });
  };
})();
