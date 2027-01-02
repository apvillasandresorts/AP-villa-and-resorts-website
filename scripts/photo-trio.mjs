// Turns the single Rudrangan Suites photo in a new post's "Where to stay" section into a three-photo collage
// that no other post shows (owner rule 22 Nov 2026: no repeated photos):
//   large: the least-shown good room photo from one of our other villas,
//   small: the least-shown photo from a third villa, and the least-shown Rudrangan Suites photo.
// The caption is rebuilt from the photos' library descriptions, so it always matches what is shown.
// Run responsive-images.mjs afterwards (it adds the WebP srcset).
// Usage: node scripts/photo-trio.mjs blog/<slug>.html
import fs from 'fs';

const lib = JSON.parse(fs.readFileSync('content/photo-library.json', 'utf8')).photos;
const files = process.argv.slice(2);
if (!files.length) { console.error('Usage: node scripts/photo-trio.mjs blog/<slug>.html'); process.exit(2); }

const base = p => p.replace(/^(\.\.\/)+/, '').replace(/-(480|960|1200|1600)\.webp$/, '').replace(/\.(jpe?g|png|webp)$/i, '');
const shownIn = f => [...fs.readFileSync(f, 'utf8').matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)].map(m => base(m[1]));
const GOOD = /bedroom|living-room|lounge|pool|outdoor|dining|kitchen|garden|balcony|facade|terrace/;
const WEAK = /bathroom|wardrobe|decor|hallway|ceiling|wall-art/;
const score = p => (GOOD.test(p.tags.join(' ')) ? 0 : 2) + (WEAK.test(p.tags.join(' ')) ? 1 : 0);
const plain = p => p.alt.replace(/ at [^,]+, AP Villas Ujjain$/, '');
const lower = s => s.charAt(0).toLowerCase() + s.slice(1);

for (const file of files) {
  let html = fs.readFileSync(file, 'utf8');
  const re = /<figure class="post-figure">\s*<img[^>]*src="[^"]*villas\/rudrangan\/[^"]+"[^>]*>\s*<figcaption>[\s\S]*?<\/figcaption>\s*<\/figure>/;
  const m = html.match(re);
  if (!m) { console.log(file, ': no single Rudrangan photo to turn into a collage'); continue; }
  const uses = new Map();
  for (const f of fs.readdirSync('blog').filter(f => f.endsWith('.html') && 'blog/' + f !== file))
    for (const b of new Set(shownIn('blog/' + f))) uses.set(b, (uses.get(b) || 0) + 1);
  const mine = new Set(shownIn(file));
  const rank = list => list.filter(p => !mine.has(base(p.path)))
    .map(p => ({ p, n: uses.get(base(p.path)) || 0 }))
    .sort((a, b) => a.n - b.n || score(a.p) - score(b.p) || a.p.path.localeCompare(b.p.path));
  const villaPhotos = lib.filter(p => /^villas\/[^/]+\//.test(p.path) && p.villa && p.villa !== 'none');
  const rudList = rank(villaPhotos.filter(p => p.path.startsWith('villas/rudrangan/')));
  // a good room photo over a bathroom or wall detail when it is shown at most once more than the least-shown one
  // the section sells the stay: a bed or living space, never a close-up of a fitting (an air conditioner, a basin)
  const showy = o => /\bbed\b|living|lounge|garden|pool|facade|terrace|balcony/i.test(o.p.alt) && !/^(split )?air conditioner|washbasin|toilet|shower/i.test(o.p.alt);
  const rud = rudList.find(showy) || rudList[0];   // least-shown photo that shows a bed or living space
  const others = rank(villaPhotos.filter(p => !p.path.startsWith('villas/rudrangan/') && !p.path.startsWith('villas/Rudrangan')));
  // only photos no other post shows yet (owner rule); once our other villas' photos are all used, the section keeps one photo
  const fresh = others.filter(o => o.n === 0);
  const big = fresh.find(o => score(o.p) === 0) || fresh[0];
  const second = big && fresh.find(o => o.p.villa !== big.p.villa && o.p !== big.p);
  const SZ = ' sizes="(max-width: 900px) 40vw, 300px"';
  const img = (p, small) => `<img${small ? SZ : ''} src="../${p.path}" alt="${p.alt}" loading="lazy">`;
  if (rud && (!big || !second)) {
    // single least-shown Rudrangan Suites photo (photo-unique.mjs allows one repeat once every Rudrangan photo is shown)
    html = html.replace(m[0], `<figure class="post-figure">${img(rud.p)}<figcaption>${plain(rud.p)} at Rudrangan Suites, our newest villa.</figcaption></figure>`);
    fs.writeFileSync(file, html);
    console.log(file, '→ single photo (no unused photos of our other villas left):', `${rud.p.path} (shown in ${rud.n} other posts)`);
    continue;
  }
  if (!rud) { console.log(file, ': not enough villa photos'); continue; }
  const caption = `${plain(big.p)} at ${big.p.villa_name}; ${lower(plain(second.p))} at ${second.p.villa_name}; and ${lower(plain(rud.p))} at Rudrangan Suites, our newest villa.`;
  const trio = `<figure class="post-figure post-figure--trio"><div class="trio">${img(big.p)}${img(second.p, true)}${img(rud.p, true)}</div><figcaption>${caption}</figcaption></figure>`;
  html = html.replace(m[0], trio);
  fs.writeFileSync(file, html);
  console.log(file, '→', [big, second, rud].map(o => `${o.p.path} (shown in ${o.n} other posts)`).join(', '));
}
