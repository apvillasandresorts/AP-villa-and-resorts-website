#!/usr/bin/env node
// IndexNow: tells Bing, Yandex, Seznam and Naver (and through Bing, ChatGPT search and Copilot) that pages changed,
// so they recrawl in hours instead of weeks. Free, no account. The key is public by design: it only proves we own the site
// (the file /8ec2841ad1012edbda085157f6f610f4.txt holds it).
// Usage, after a deploy is live:  node scripts/indexnow.mjs --all            (every URL in sitemap.xml)
//                                 node scripts/indexnow.mjs blog/x.html ...  (just these pages)
import { readFileSync } from 'node:fs';
const SITE = 'https://www.apvillasandresorts.in', HOST = 'www.apvillasandresorts.in', KEY = '8ec2841ad1012edbda085157f6f610f4';
const args = process.argv.slice(2);
const urls = args.includes('--all')
  ? [...readFileSync('sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]).concat(SITE + '/llms.txt')
  : args.map(p => p.startsWith('http') ? p : SITE + '/' + p.replace(/^\/+/, ''));
if (!urls.length) { console.error('Nothing to send. Pass --all or page paths.'); process.exit(1); }
const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation: SITE + '/' + KEY + '.txt', urlList: urls.slice(0, 10000) }),
});
console.log('IndexNow:', res.status, res.status === 200 || res.status === 202 ? 'accepted' : await res.text(), '·', urls.length, 'URLs');
if (res.status >= 400) process.exit(1);
