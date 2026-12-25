// BRANCH-ONLY PREVIEW (never merged): answers the portal's server calls with a FICTIONAL sample bundle so the new screens can be checked on a phone.
(function () {
  try { localStorage.setItem('fo_t', 'demo'); localStorage.setItem('fo_u', JSON.stringify({ email: 'demo@example.com', role: 'founder', name: 'Demo' })); } catch (e) {}
  var bundle = null, real = window.fetch.bind(window);
  window.fetch = function (url, opts) {
    var u = String(url);
    if (u.indexOf('/api/fo') >= 0 || u.indexOf('script.google.com') >= 0) {
      var body = {}; try { body = JSON.parse(opts && opts.body || '{}'); } catch (e) {}
      var reply = function (o) { return new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } }); };
      if (body.action === 'f.data') return (bundle ? Promise.resolve(bundle) : real('demo-bundle.json').then(function (r) { return r.json(); }).then(function (j) { bundle = j; return j; })).then(reply);
      return Promise.resolve(reply({ ok: false, error: 'Demo page: this needs the real server.' }));
    }
    return real(url, opts);
  };
})();
