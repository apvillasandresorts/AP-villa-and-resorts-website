#!/usr/bin/env node
// Writes plain-HTML link lists of every Journal post (read from the blog.html cards) into
//   travel.html  between <!-- GUIDES:START --> and <!-- GUIDES:END -->   (all posts, grouped)
//   index.html   between <!-- GUIDES:START --> and <!-- GUIDES:END -->   (where-to-stay + key planning guides)
// Why: posts linked only from blog.html and other posts sit in "Discovered – currently not indexed".
// Static links from the strongest pages help Google crawl and rank them. Runs in the blog workflow.
// Usage: node scripts/build-guide-hub.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHECK = process.argv.includes('--check');
const START = '<!-- GUIDES:START -->', END = '<!-- GUIDES:END -->';

const esc = s => s.replace(/&(?!amp;|lt;|gt;|quot;|#\d+;)/g, '&amp;').replace(/</g, '&lt;');
const blog = readFileSync(join(ROOT, 'blog.html'), 'utf8');
const list = blog.slice(blog.indexOf('<!-- POSTS:START -->'), blog.indexOf('<!-- POSTS:END -->'));
let broken = 0;
const posts = [...list.matchAll(/<article class="blog-card\b[\s\S]*?<\/article>/g)].map(m => {
  const a = m[0];
  const n = (a.match(/href="blog\//g) || []).length;
  if (n !== 1) { broken++; console.error(`blog.html: a card holds ${n} post links (an unclosed card?): ${(a.match(/href="blog\/([^"]+)"/g) || []).join(' ')}`); }
  return {
    slug: (a.match(/href="blog\/([^"]+)\.html"/) || [])[1],
    tag: ((a.match(/blog-card__tag">([^<]*)/) || [])[1] || '').trim(),
    title: ((a.match(/<h3>([\s\S]*?)<\/h3>/) || [])[1] || '').replace(/<[^>]+>/g, '').trim(),
  };
}).filter(p => p.slug && p.title);

// First matching group wins. Order matters.
const GROUPS = [
  ['stay', 'Where to stay near Mahakal', p => p.tag === 'Where to Stay' || /rukne-ki-jagah|stay-for|stay-with/.test(p.slug)],
  ['reach', 'Getting to Ujjain', p => /-to-ujjain|how-to-reach|indore-airport|ujjain-to-indore|bangalore-to-ujjain/.test(p.slug)],
  ['darshan', 'Mahakal darshan & aarti', p => /^mahakaleshwar|^mahakal-(aarti|bhasm|quick|darshan-with|sham|lok)|bhasma|aarti-tim|kal-bhairav|what-to-carry|dress-code/.test(p.slug) && !/diwali|new-year|mahashivratri/.test(p.slug)],
  ['festivals', 'Festivals, Simhastha & seasons', p => /Festival|Simhastha|Season/.test(p.tag) || /ujjain-in-|kumbh|simhastha|long-weekend/.test(p.slug)],
  ['trips', 'Day trips & itineraries', p => /Day Trip|Itinerary|Getting There/.test(p.tag) || /^ujjain-to-|omkareshwar|itinerary/.test(p.slug)],
  ['city', 'Temples, food & things to do', () => true],
];
const grouped = GROUPS.map(([id, label]) => ({ id, label, items: [] }));
for (const p of posts) grouped[GROUPS.findIndex(g => g[2](p))].items.push(p);

const li = (p, prefix) => `<li><a href="${prefix}blog/${p.slug}.html">${esc(p.title)}</a></li>`;
const block = (groups, prefix, heading, intro) => `${START}
<section class="guide-hub" aria-labelledby="guide-hub-title">
  <div class="container">
    <div class="section-head reveal">
      <span class="eyebrow">Plan your trip</span>
      <h2 id="guide-hub-title">${heading}</h2>
      <p>${intro}</p>
    </div>
    <div class="guide-hub__grid">
${groups.filter(g => g.items.length).map(g => `      <div class="guide-hub__group">
        <h3>${g.label}</h3>
        <ul>${g.items.map(p => li(p, prefix)).join('')}</ul>
      </div>`).join('\n')}
    </div>
  </div>
</section>
${END}`;

// Homepage: the guides people search for most (Search Console), then the newest of each group.
const PRIORITY = {
  stay: ['where-to-stay-near-mahakaleshwar-temple', 'best-area-to-stay-in-ujjain', 'villa-vs-hotel-vs-dharamshala-ujjain', 'ujjain-stay-for-large-families-and-groups', 'ujjain-stay-with-kitchen', 'ujjain-mein-rukne-ki-jagah'],
  reach: ['how-to-reach-ujjain', 'indore-airport-to-ujjain', 'delhi-to-ujjain', 'mumbai-to-ujjain', 'ahmedabad-to-ujjain', 'bhopal-to-ujjain'],
  darshan: ['mahakaleshwar-darshan-timings', 'kal-bhairav-temple-guide', 'bhasma-aarti-booking-guide', 'mahakal-aarti-timings-winter-2026', 'mahakal-quick-darshan-sheeghra-ticket', 'mahakaleshwar-dress-code'],
};
const pick = id => {
  const items = grouped.find(g => g.id === id).items;
  const bySlug = new Map(posts.map(p => [p.slug, p]));
  const out = PRIORITY[id].map(s => bySlug.get(s)).filter(Boolean);
  for (const p of items) if (out.length < 6 && !out.includes(p)) out.push(p);
  return out.slice(0, 6);
};
const homeGroups = [
  { label: 'Where to stay near Mahakal', items: pick('stay') },
  { label: 'Getting to Ujjain', items: pick('reach') },
  { label: 'Mahakal darshan & aarti', items: pick('darshan') },
];

const TARGETS = [
  ['travel.html', block(grouped, '', 'Every Ujjain guide in one place',
    'Written by a local host family: how to reach Ujjain from your city, darshan and aarti timings, festivals, temples and where to stay.')],
  ['index.html', block(homeGroups, '', 'Guides families read before they come',
    'Darshan timings, the best way to reach Ujjain and how to choose a stay near the temple.')],
];

let problems = 0;
for (const [file, html] of TARGETS) {
  const path = join(ROOT, file);
  const src = readFileSync(path, 'utf8');
  const a = src.indexOf(START), b = src.indexOf(END);
  if (a < 0 || b < a) { console.error(`${file}: GUIDES markers missing`); problems++; continue; }
  const next = src.slice(0, a) + html + src.slice(b + END.length);
  if (next === src) { console.log(`${file}: up to date`); continue; }
  if (CHECK) { console.error(`${file}: guide links out of date (run node scripts/build-guide-hub.mjs)`); problems++; continue; }
  writeFileSync(path, next);
  console.log(`${file}: wrote ${(html.match(/<li>/g) || []).length} guide links`);
}
console.log(`${posts.length} posts: ${grouped.map(g => `${g.id} ${g.items.length}`).join(', ')}`);
process.exit(problems || broken ? 1 : 0);
