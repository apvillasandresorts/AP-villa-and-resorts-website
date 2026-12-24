// Public website regression checks (node --test tests/). Every public page keeps the shared essentials from CLAUDE.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = f => readFileSync(new URL(f, root), 'utf8');
const pages = [
  ...readdirSync(root).filter(f => f.endsWith('.html') && !f.startsWith('_')),
  ...readdirSync(new URL('blog/', root)).filter(f => f.endsWith('.html')).map(f => 'blog/' + f),
  ...readdirSync(new URL('villas/', root)).filter(f => f.endsWith('.html')).map(f => 'villas/' + f),
];

test('every public page keeps canonical (www), shared script, footer and the one Admin login link', () => {
  for (const p of pages) {
    const s = read(p);
    if (p !== '404.html') assert.match(s, /<link rel="canonical" href="https:\/\/www\.apvillasandresorts\.in/, p + ' canonical');
    if (p === 'mahakal-game.html') continue;   // full-screen game: no site nav/footer by design
    assert.match(s, /assets\/js\/main\.js\?v=[0-9a-f]{8}"/, p + ' main.js');
    assert.match(s, /<footer/, p + ' footer');
    assert.match(s, /<a class="footer__admin" href="\/admin\/" rel="nofollow">Admin login<\/a>/, p + ' Admin login link');
    assert.equal((s.match(/class="footer__admin"/g) || []).length, 1, p + ' only one admin link in the footer (the portals are on /admin/)');
  }
});

test('founder portal: noindex, no analytics tag, not in sitemap, disallowed in robots, strict CSP on Vercel', () => {
  const html = read('founder/index.html');
  assert.match(html, /noindex/);
  assert.doesNotMatch(html, /googletagmanager|gtag\(/, 'admin activity is never sent to Google Analytics');
  assert.doesNotMatch(html, /<script>[^<]/, 'no inline scripts (CSP script-src self)');
  assert.doesNotMatch(read('sitemap.xml'), /founder/);
  assert.match(read('robots.txt'), /Disallow: \/founder\//);
  const v = JSON.parse(read('vercel.json')).headers.find(h => h.source.startsWith('/founder'));
  const csp = v.headers.find(h => h.key === 'Content-Security-Policy').value;
  assert.match(csp, /script-src 'self'/); assert.match(csp, /frame-ancestors 'none'/);
  assert.doesNotMatch(read('founder/app.js'), /\bon(click|load|error)="/, 'no inline event handlers');
});

test('staff portal: noindex, not in sitemap, disallowed in robots, strict CSP on Vercel, no inline handlers', () => {
  const html = read('staff/index.html');
  assert.match(html, /<meta name="robots" content="noindex/);
  assert.doesNotMatch(html, /googletagmanager|gtag\(/);
  assert.doesNotMatch(read('sitemap.xml'), /\/staff\//);
  assert.match(read('robots.txt'), /Disallow: \/staff\//);
  const v = JSON.parse(read('vercel.json')).headers.find(h => h.source.startsWith('/staff'));
  const csp = v.headers.find(h => h.key === 'Content-Security-Policy').value;
  assert.match(csp, /script-src 'self'(;|$)/); assert.match(csp, /frame-ancestors 'none'/);
  for (const f of ['staff/app.js', 'staff/bill.js', 'staff/demo.js', 'staff/manager.js', 'assets/js/cam-player.js', 'founder/cameras.js']) assert.doesNotMatch(read(f), /\bon(click|load|error)="/, f + ' no inline event handlers');
});

test('admin login page: noindex, not in sitemap, disallowed in robots, strict CSP, four doors, reduced motion respected', () => {
  const html = read('admin/index.html');
  assert.match(html, /<meta name="robots" content="noindex/);
  assert.doesNotMatch(html, /googletagmanager|gtag\(/);
  assert.doesNotMatch(html, /<script>[^<]|\bon(click|load|error)="/, 'no inline scripts or handlers');
  for (const href of ['/founder/', '/staff/?as=manager', '/staff/', 'https://ap-apeiron.pages.dev/']) assert.ok(html.includes('href="' + href + '"'), 'door ' + href);
  assert.doesNotMatch(read('sitemap.xml'), /\/admin\//);
  assert.match(read('robots.txt'), /Disallow: \/admin\//);
  const v = JSON.parse(read('vercel.json')).headers.find(h => h.source.startsWith('/admin'));
  const csp = v.headers.find(h => h.key === 'Content-Security-Policy').value;
  assert.match(csp, /script-src 'self'(;|$)/); assert.match(csp, /frame-ancestors 'none'/);
  assert.match(read('admin/admin.css'), /prefers-reduced-motion: reduce/);
  assert.match(read('scripts/post-template.html'), /href="\/admin\/" rel="nofollow">Admin login</, 'new journal posts get the same footer');
});

test('cameras: live video allowed only from EZVIZ hosts on the private portals, hls.js served from this site', () => {
  for (const src of ['/founder', '/staff']) {
    const csp = JSON.parse(read('vercel.json')).headers.find(h => h.source.startsWith(src)).headers.find(h => h.key === 'Content-Security-Policy').value;
    assert.match(csp, /media-src 'self' blob: https:\/\/\*\.ezvizlife\.com/, src + ' media-src');
    assert.match(csp, /script-src 'self'(;|$)/, src + ' still no outside scripts');
  }
  assert.ok(read('assets/vendor/hls/LICENSE').includes('Apache') || read('assets/vendor/hls/README.txt').includes('Apache-2.0'));
  assert.doesNotMatch(read('docs/founder-os/FoCameras.gs'), /EZVIZ_APP_(KEY|SECRET)['"]?\s*[:=]\s*['"][A-Za-z0-9]{8,}/, 'EZVIZ keys belong in Script Properties');
});

test('no secrets or real personal data in the founder backend source (the repo is public)', () => {
  for (const f of ['docs/founder-os/FoCore.gs', 'docs/founder-os/FoData.gs', 'docs/founder-os/FoStaff.gs', 'docs/founder-os/FoStaffManager.gs', 'docs/founder-os/FoCameras.gs', 'founder/app.js', 'staff/app.js', 'staff/demo.js']) {
    const s = read(f);
    assert.doesNotMatch(s, /apoorv7519/i, f + ' founder email belongs in Script Properties');
    assert.doesNotMatch(s, /FO_PEPPER['"]?\s*[:=]\s*['"][A-Za-z0-9_-]{10,}/, f + ' pepper');
  }
});
