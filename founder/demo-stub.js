// PREVIEW-ONLY demo of Growth & strategy (removed before merging): answers the portal's API from demo-data.js (SAMPLE bookings/search figures).
(function () {
  var D = window.__FO_DEMO;
  try { localStorage.setItem('fo_t', 'demo-token'); localStorage.setItem('fo_u', JSON.stringify(D.user)); } catch (e) {}
  var real = window.fetch.bind(window);
  window.fetch = function (url, opts) {
    if (!/\/api\/fo$|script\.google\.com/.test(String(url))) return real(url, opts);
    var b = {}; try { b = JSON.parse(opts.body); } catch (e) {}
    var a = b.action, out = D[a] || (/^f\.(ga4|campaign\.report)/.test(a) ? { ok: true, ga: { connected: false, reason: 'Demo: GA4 not read in this preview.' }, report: { connected: false, reason: 'Demo: GA4 not read in this preview.' } } : { ok: false, error: 'Demo preview: this action is not available here.' });
    return Promise.resolve(new Response(JSON.stringify(out), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  };
  document.addEventListener('DOMContentLoaded', function () { var d = document.createElement('div'); d.textContent = 'PREVIEW DEMO · sample bookings and sample search figures · partner list is the real researched list'; d.style.cssText = 'position:fixed;bottom:0;left:0;right:0;z-index:9999;background:#7A5A12;color:#fff;font:600 12px Inter,sans-serif;padding:6px;text-align:center'; document.body.appendChild(d); });
})();
