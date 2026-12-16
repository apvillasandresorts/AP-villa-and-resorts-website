#!/usr/bin/env node
// Keeps every Journal card on blog.html showing its post's real hero photo.
//
// Why: the blog pipeline writes the card when the post is first drafted. Later steps can change the
// post's hero (a repeated photo is replaced, or a photo is moved into images/blog/<slug>/), and those
// steps only rewrite the post itself, so the card kept pointing at a file that no longer exists and
// showed a broken image (blog.html, the homepage "From the Journal" block and related posts all read it).
//
// Rule: a card's image = the hero <figure class="post-figure post-figure--hero"> image of the post it links to.
// Also fixes content/published.json "hero" when it points at a missing file.
//
//   node scripts/sync-blog-cards.mjs           fix blog.html + published.json in place
//   node scripts/sync-blog-cards.mjs --check   report only; exit 1 if any card image is wrong or missing
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const check = process.argv.includes('--check');
const SITE = 'https://www.apvillasandresorts.in/';
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
const stem = s => (s || '').split('?')[0].replace(/(-\d{3,4})?\.(jpe?g|png|webp)$/i, '');
const fromPost = s => (s || '').replace(/^(\.\.\/)+/, '');           // post paths are ../images/...; cards are images/...
const onDisk = s => !!s && !/^(https?:|data:|\/\/)/.test(s) && existsSync(s.split('?')[0].replace(/^\//, ''));

const index = readFileSync('blog.html', 'utf8');
const m = index.match(/(<!-- POSTS:START -->)([\s\S]*?)(<!-- POSTS:END -->)/);
if (!m) { console.error('blog.html: POSTS markers not found'); process.exit(1); }

const problems = [];
const fixedHeroes = new Map();   // slug -> hero path for published.json
let changed = 0;

const block = m[2].replace(/<article class="blog-card\b[\s\S]*?<\/article>/g, card => {
  const slug = card.match(/href="blog\/([^"]+)\.html"/)?.[1];
  const img = card.match(/<img\b[^>]*>/)?.[0];
  if (!slug || !img) return card;
  const cardSrc = attr(img, 'src');
  const postFile = `blog/${slug}.html`;
  if (!existsSync(postFile)) { problems.push(`${slug}: card links to a missing post`); return card; }
  const post = readFileSync(postFile, 'utf8');
  const heroImg = post.match(/<figure class="post-figure post-figure--hero">\s*<img\b[^>]*>/)?.[0]?.replace(/^[\s\S]*?(<img\b)/, '$1');
  if (!heroImg) {   // older hand-made posts have no hero figure: only complain if the card image is missing
    if (!onDisk(cardSrc)) problems.push(`${slug}: card image ${cardSrc} is missing and the post has no hero figure to copy`);
    return card;
  }
  const heroSrc = fromPost(attr(heroImg, 'src'));
  const og = post.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
  if (og?.startsWith(SITE)) fixedHeroes.set(slug, og.slice(SITE.length));
  if (stem(heroSrc) === stem(cardSrc) && onDisk(cardSrc)) return card;   // already right

  problems.push(`${slug}: card shows ${cardSrc}${onDisk(cardSrc) ? '' : ' (missing)'} but the post's hero is ${heroSrc}`);
  if (!onDisk(heroSrc)) { problems.push(`${slug}: the post's own hero ${heroSrc} is missing too; fix the post first`); return card; }
  const srcset = attr(heroImg, 'srcset');
  const w = attr(heroImg, 'width'), h = attr(heroImg, 'height');
  const alt = attr(heroImg, 'alt') ?? attr(img, 'alt') ?? '';
  const parts = [
    w && h ? `width="${w}" height="${h}"` : '',
    srcset ? `sizes="(max-width: 900px) 100vw, 50vw" srcset="${srcset.split(',').map(p => fromPost(p.trim())).join(', ')}"` : '',
    `src="${heroSrc}"`, `alt="${alt}"`, 'loading="lazy"',
  ].filter(Boolean);
  changed++;
  return card.replace(img, `<img ${parts.join(' ')}>`);
});

// published.json: a hero that points at a missing file gets the post's og:image path
let pubChanged = 0;
const pubFile = 'content/published.json';
const pub = existsSync(pubFile) ? JSON.parse(readFileSync(pubFile, 'utf8')) : null;
for (const p of pub?.posts ?? []) {
  const want = fixedHeroes.get(p.slug);
  if (p.hero && want && !onDisk(p.hero) && onDisk(want)) {
    problems.push(`${p.slug}: published.json hero ${p.hero} is missing (post uses ${want})`);
    p.hero = want; pubChanged++;
  }
}

for (const p of problems) console.log(`${check ? '✗' : '•'} ${p}`);
if (check) {
  console.log(problems.length ? `${problems.length} card image problem(s). Run: node scripts/sync-blog-cards.mjs` : 'All Journal card images match their posts.');
  process.exit(problems.length ? 1 : 0);
}
if (changed) writeFileSync('blog.html', index.replace(m[0], m[1] + block + m[3]));
if (pubChanged) writeFileSync(pubFile, JSON.stringify(pub, null, 2) + '\n');
console.log(`Journal cards: ${changed} card image(s) fixed, ${pubChanged} published.json hero(es) fixed.`);
const left = problems.filter(p => p.includes('fix the post first') || p.includes('no hero figure') || p.includes('missing post'));
process.exit(left.length ? 1 : 0);
