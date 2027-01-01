#!/usr/bin/env node
// Owner rule (22 Nov 2026): every blog post uses photos no other post shows.
// Compares each photo shown in a post with every photo shown in all other posts, by file and by what the
// pixels look like (a 16x16 difference hash), so a copy saved under another name or folder is caught too.
//
//   node scripts/photo-unique.mjs <slug>              → exit 1 if a photo repeats; prints each photo and its nearest match
//   node scripts/photo-unique.mjs <slug> --topic-only → same, ignoring villa photos (they are chosen later by photo-trio.mjs)
//   node scripts/photo-unique.mjs --used              → lists photos (library paths) and Commons pages already shown in posts
//
// One exception: once every Rudrangan Suites photo has been shown somewhere, a post may repeat one of them
// (the "Where to stay" section must show Rudrangan), using the least-shown one. Needs sharp (npm --prefix scripts install).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const sharp = createRequire(new URL('./package.json', import.meta.url))('sharp');
const lib = JSON.parse(fs.readFileSync('content/photo-library.json', 'utf8')).photos;
const posts = fs.readdirSync('blog').filter(f => f.endsWith('.html'));

// photos a post shows (its <img> tags; the shared gallery data is a script string, not an <img>)
const shown = f => [...new Set([...fs.readFileSync(`blog/${f}`, 'utf8').matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)]
  .map(m => m[1]).filter(s => !s.includes('/brand/') && !/^https?:|\$\{/.test(s)))];
const fromRoot = s => path.normalize(path.join('blog', s));
const stem = s => fromRoot(s).replace(/-(480|960|1200|1600)\.webp$/, '').replace(/\.(jpe?g|png|webp)$/i, '');
const libOf = s => lib.find(p => p.path.replace(/\.(jpe?g|png|webp)$/i, '') === stem(s));
const isVilla = s => stem(s).startsWith('villas/');
const isRudrangan = s => /^villas\/rudrangan\//.test(stem(s));

if (process.argv[2] === '--used') {
  const out = new Set();
  for (const f of posts) for (const s of shown(f)) { const p = libOf(s); out.add(p ? p.path : stem(s)); if (p?.source_page) out.add(p.source_page); }
  console.log([...out].sort().join('\n'));
  process.exit(0);
}

const slug = process.argv[2];
if (!slug || !fs.existsSync(`blog/${slug}.html`)) { console.error('Usage: node scripts/photo-unique.mjs <slug> [--topic-only] | --used'); process.exit(2); }
const topicOnly = process.argv.includes('--topic-only');

async function hash(s) {
  const d = await sharp(fromRoot(s)).rotate().resize(17, 16, { fit: 'fill' }).greyscale().raw().toBuffer();
  const h = []; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) h.push(d[y * 17 + x] < d[y * 17 + x + 1]);
  return h;
}
const others = [];
for (const f of posts.filter(f => f !== `${slug}.html`))
  for (const s of shown(f)) if (fs.existsSync(fromRoot(s))) others.push({ f, s, h: await hash(s), src: libOf(s)?.source_page });

const rudUsed = new Set(others.filter(o => isRudrangan(o.s)).map(o => stem(o.s)));
const rudAll = lib.filter(p => p.path.startsWith('villas/rudrangan/'));
// a Rudrangan photo counts as already shown when its file is shown, or a copy that looks the same (same test as a REPEAT
// below): otherwise a near-copy saved under a new name kept this exception from ever applying and blocked every post (Dec 2026)
const rudShown = async p => {
  const r = p.path.replace(/\.(jpe?g|png|webp)$/i, '');
  if (rudUsed.has(r)) return true;
  const f = ['', '-960.webp'].map(x => (x ? r + x : p.path)).find(x => fs.existsSync(x)); if (!f) return true;
  const h = await hash('../' + f);
  return others.some(o => o.h.filter((v, i) => v !== h[i]).length <= 30);
};
let rudExhausted = true;
for (const p of rudAll) if (!(await rudShown(p))) { rudExhausted = false; break; }

let bad = 0, rudRepeat = 0; const mine = [];
for (const s of shown(`${slug}.html`)) {
  if (topicOnly && isVilla(s)) continue;
  if (!fs.existsSync(fromRoot(s))) { console.log('MISSING', s); bad++; continue; }
  const h = await hash(s), src = libOf(s)?.source_page;
  const pool = [...others, ...mine];
  const best = pool.map(o => ({ ...o, d: o.h.filter((v, i) => v !== h[i]).length })).sort((a, b) => a.d - b.d)[0] || { d: 256, f: '-', s: '-' };
  const repeat = pool.some(o => stem(o.s) === stem(s) || (src && o.src === src)) || best.d <= 30;
  let tag = repeat ? 'REPEAT' : 'UNIQUE';
  if (repeat && isRudrangan(s) && rudExhausted && rudRepeat === 0 && best.f !== 'same post') { tag = 'ALLOWED (every Rudrangan photo is already shown somewhere)'; rudRepeat++; }
  else if (repeat) bad++;
  console.log(tag, best.d, s, '| nearest', best.f, best.s);
  mine.push({ f: 'same post', s, h, src });
}
console.log(`compared with ${others.length} photo uses in other posts; repeats: ${bad}`);
process.exit(bad ? 1 : 0);
