#!/usr/bin/env node
// Adds ?v=<content hash> to the shared CSS/JS links in every page so browsers
// always load the current file after a deploy. Run before every /ship.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
const assets = ['assets/css/style.css', 'assets/js/main.js', 'assets/js/journal.js', 'assets/js/aarti.js', 'assets/css/aarti.css'];
const hash = f => createHash('sha1').update(readFileSync(f)).digest('hex').slice(0, 8);
const ver = Object.fromEntries(assets.map(a => [a, hash(a)]));
const pages = [
  ...readdirSync('.').filter(f => f.endsWith('.html')),
  ...['blog', 'villas'].flatMap(d => existsSync(d) ? readdirSync(d).filter(f => f.endsWith('.html')).map(f => `${d}/${f}`) : []),
  'scripts/post-template.html',
];
let changed = 0;
for (const p of pages) {
  let s = readFileSync(p, 'utf8'); const o = s;
  for (const a of assets) {
    const re = new RegExp(`((?:\\.\\./|/)?${a.replace(/[./]/g, m => '\\' + m)})(\\?v=[0-9a-f]+)?"`, 'g');
    s = s.replace(re, `$1?v=${ver[a]}"`);
  }
  if (s !== o) { writeFileSync(p, s); changed++; }
}
// Founder portal (/founder/): its own files, linked relatively from founder/index.html
if (existsSync('founder/index.html')) {
  let f = readFileSync('founder/index.html', 'utf8'); const o = f;
  for (const a of ['founder.css', 'fx.js', 'metrics.js', 'charts.js', 'insights.js', 'desk.js', 'accounts.js', 'account.js', 'app.js', 'pricing.js', 'seo.js', 'people.js', 'channels-calendar.js', 'channels-prices.js', 'channels.js', 'invest-calc.js', 'invest-academy.js', 'invest.js', 'growth.js', 'cameras.js', 'cam-intel.js', 'guest-ids.js', 'supplies.js', 'staff-admin.js', 'staff-academy.js', 'payedit.js', 'modules.js']) {
    f = f.replace(new RegExp(`(${a.replace('.', '\\.')})(\\?v=[0-9a-f]+)?"`, 'g'), `$1?v=${hash('founder/' + a)}"`);
  }
  f = f.replace(/("\/assets\/js\/cam-player\.js)(\?v=[0-9a-f]+)?"/g, `$1?v=${hash('assets/js/cam-player.js')}"`);   // live camera player, shared with /staff/
  for (const a of ['notes.js']) f = f.replace(new RegExp(`(${a.replace('.', '\\.')})(\\?v=[0-9a-f]+)?"`, 'g'), `$1?v=${hash('founder/' + a)}"`);   // Founder Notes (own line, so branches adding files do not collide)
  if (f !== o) { writeFileSync('founder/index.html', f); changed++; }
}
// Staff portal (/staff/): its own files, linked relatively from staff/index.html
if (existsSync('staff/index.html')) {
  let f = readFileSync('staff/index.html', 'utf8'); const o = f;
  for (const a of ['staff.css', 'hindi-names.js', 'i18n.js', 'menu.js', 'bill.js', 'manager.js', 'pay.js', 'ids.js', 'academy.js', 'academy-data.js', 'supplies.js', 'app.js']) {
    f = f.replace(new RegExp(`"(${a.replace('.', '\\.')})(\\?v=[0-9a-f]+)?"`, 'g'), `"$1?v=${hash('staff/' + a)}"`);
  }
  f = f.replace(/("\/assets\/js\/cam-player\.js)(\?v=[0-9a-f]+)?"/g, `$1?v=${hash('assets/js/cam-player.js')}"`);
  if (f !== o) { writeFileSync('staff/index.html', f); changed++; }
}
// Admin login door page (/admin/): its own files, linked relatively from admin/index.html
if (existsSync('admin/index.html')) {
  let f = readFileSync('admin/index.html', 'utf8'); const o = f;
  for (const a of ['admin.css', 'admin.js']) f = f.replace(new RegExp(`"(${a.replace('.', '\\.')})(\\?v=[0-9a-f]+)?"`, 'g'), `"$1?v=${hash('admin/' + a)}"`);
  if (f !== o) { writeFileSync('admin/index.html', f); changed++; }
}
// Guest breakfast menu (/breakfast/): its own files, linked relatively from breakfast/index.html
if (existsSync('breakfast/index.html')) {
  let f = readFileSync('breakfast/index.html', 'utf8'); const o = f;
  for (const a of ['breakfast.css', 'app.js']) {
    f = f.replace(new RegExp(`"(${a.replace('.', '\\.')})(\\?v=[0-9a-f]+)?"`, 'g'), `"$1?v=${hash('breakfast/' + a)}"`);
  }
  if (f !== o) { writeFileSync('breakfast/index.html', f); changed++; }
}
console.log('asset versions', ver, 'pages updated', changed);
