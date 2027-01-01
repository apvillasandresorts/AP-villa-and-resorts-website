/**
 * AP Villas Founder OS · Morning WhatsApp update setup (front end: founder/wa-brief.js).
 * Saves the founder's message setup as one setting, `wa_morning`, so every device shows the same daily lines, cleaning lines,
 * supply words, bed places / extra mattresses per suite or villa, and the group invite link. The setting reaches the portal
 * with every data load (foSettings_). Nothing is ever sent to WhatsApp from here.
 * Paste as a NEW file after all the others (it adds its route by wrapping foRoutes_ when the project loads).
 */
function foWaClean_(v, max) { return String(v == null ? '' : v).replace(/\r/g, '').slice(0, max); }
function foWaSave_(b, user) {
  const c = (b && b.config) || {}, out = {};
  out.lines = foWaClean_(c.lines, 3000);
  out.clean = foWaClean_(c.clean, 2000);
  const g = String(c.group || '').trim();
  out.group = /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{10,40}(\?[A-Za-z0-9=&%._-]{0,200})?$/.test(g) ? g : '';
  if (g && !out.group) return { ok: false, error: 'That does not look like a WhatsApp group link (https://chat.whatsapp.com/…).' };
  out.beds = {};
  Object.keys(c.beds || {}).slice(0, 60).forEach(k => {
    if (!/^[a-z0-9-]{1,60}(\|[a-z0-9-]{1,30})?$/.test(k)) return;
    const v = c.beds[k] || [], n = x => { const q = Math.round(Number(x)); return isFinite(q) && String(x) !== '' && x != null ? Math.max(0, Math.min(99, q)) : null; };
    const a = n(v[0]), m = n(v[1]); if (a == null && m == null) return;
    out.beds[k] = [a, m];
  });
  out.words = {};
  Object.keys(c.words || {}).slice(0, 60).forEach(k => { if (/^[a-z0-9_-]{1,40}$/i.test(k)) { const w = foWaClean_(c.words[k], 80).replace(/\n/g, ' ').trim(); if (w) out.words[k] = w; } });
  foSettingSet_('wa_morning', JSON.stringify(out));
  foAudit_(user.email, 'settings', 'wa_morning saved', 'ok');
  return { settings: foSettings_() };
}
(function foWaInstall_() {
  if (typeof foRoutes_ !== 'function' || foRoutes_.foWa) return;
  const routes0 = foRoutes_;
  foRoutes_ = function () { return Object.assign(routes0(), { 'f.wa.save': [foWaSave_, 'founder'] }); };
  foRoutes_.foWa = true;
})();
