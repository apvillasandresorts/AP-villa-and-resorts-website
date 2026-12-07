#!/usr/bin/env node
// AI visibility: writes the files AI assistants (ChatGPT, Perplexity, Claude, Gemini, Copilot) read to describe AP Villas,
// all from content/business-facts.json so they never drift from the website. Fields marked TODO are never used.
//   llms.txt     plain-Markdown summary + links (llmstxt.org format) at https://www.apvillasandresorts.in/llms.txt
//   facts.html   "Quick facts" page: question-and-answer facts, villa table, FAQPage + LodgingBusiness JSON-LD
//   index.html   the homepage LodgingBusiness JSON-LD (between the AI-FACTS markers) is rebuilt from the same facts
// Usage: node scripts/build-ai-facts.mjs   (run after changing business-facts.json; then build-sitemap + asset-version)
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const SITE = 'https://www.apvillasandresorts.in';
const F = JSON.parse(readFileSync('content/business-facts.json', 'utf8'));
const B = F.business, S = F.shared_facts;
const ok = v => v != null && v !== '' && !/TODO/.test(String(v));
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inr = n => '₹' + Number(n).toLocaleString('en-IN');
// "updated" = when the owner's facts last changed (so a new blog post does not touch facts.html or the homepage)
const today = (() => { try { const d = execFileSync('git', ['log', '-1', '--format=%cs', '--', 'content/business-facts.json'], { encoding: 'utf8' }).trim(); if (d) return d; } catch {} return new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10); })();
const villas = F.villas.filter(v => ok(v.page_slug)).map(v => ({ ...v, url: `${SITE}/villas/${v.page_slug}.html` }));
const prices = villas.map(v => v.from_price_inr_per_night).filter(ok);
const lo = Math.min(...prices), hi = Math.max(...prices);
const maxSleeps = Math.max(...villas.map(v => v.sleeps));
const WORD = ['zero','one','two','three','four','five','six','seven','eight'];
const nice = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const firstSentence = s => String(s).split(/(?<=\.)\s/)[0];

// ---------------------------------------------------------------- the facts, as questions and answers
const QA = [
  ['What is AP Villas & Resorts?', `${B.name} is an owner-run collection of ${WORD[B.villa_count] || B.villa_count} private villas in Ujjain, Madhya Pradesh, India, near Mahakaleshwar Jyotirlinga. Families book the whole villa, with its own kitchen and a 24-hour caretaker. In business since ${B.founded_year}; founder ${B.founder}.`],
  ['How far are the villas from Mahakaleshwar Temple?', firstSentence(S.distance_to_mahakaleshwar).replace(/ \(owner confirmed[^)]*\)/, '') + '. ' + S.distance_to_ujjain_station + '.'],
  ['How much does a villa cost per night?', `From ${inr(lo)} to ${inr(hi)} per night for the whole villa, depending on the villa (starting prices). The exact price for your dates is confirmed on WhatsApp.`],
  ['How many guests can stay?', `Each villa sleeps 4 to ${maxSleeps} guests. Larger groups can book several villas together (all five sleep up to ${F.group_capacity.all_five_villas_combined_sleeps}).`],
  ['What is included?', S.included_in_every_villa.join(', ') + '.'],
  ['Is there a shuttle to Mahakaleshwar?', S.mahakal_shuttle + '.'],
  ['Do you help with Bhasma Aarti?', S.bhasma_aarti_help],
  ['Can we cook our own food?', S.food + '.'],
  ['What are the check-in and check-out times?', `Check-in ${S.check_in_time}. Check-out ${S.check_out_time}.`],
  ['What is the cancellation policy?', S.cancellation_policy],
  ['Are pets allowed?', ok(S.pets_policy) ? S.pets_policy + '. Please mention your pet when you enquire.' : null],
  ['Is it suitable for elderly parents or wheelchair users?', [S.wheelchair_access, S.lift_elevator, S.power_backup, S.ac_in_all_rooms].filter(ok).join('. ') + '.'],
  ['How do I book?', `Message ${B.whatsapp_number} on WhatsApp (${B.whatsapp_reply_time.toLowerCase()}), or book through ${B.booking_platforms.filter(p => !/^Direct/.test(p)).join(' or ')}. ${B.payments}.`],
  ['Which languages do the caretakers speak?', B.languages_spoken_by_caretakers.join(' and ') + '.'],
].filter(([, a]) => a && !/TODO/.test(a));

// ---------------------------------------------------------------- JSON-LD: one business entity, reused on the homepage
const business = {
  '@type': 'LodgingBusiness', '@id': SITE + '/#business', name: B.name, alternateName: 'AP Villas',
  description: `${(WORD[B.villa_count] || String(B.villa_count)).replace(/^./, c => c.toUpperCase())} private family villas within 2 km of Mahakaleshwar Jyotirlinga, Ujjain, with full kitchens, a 24-hour caretaker and a complimentary Mahakal shuttle.`,
  url: SITE + '/', logo: SITE + '/assets/brand/logo-full-1200.png', image: SITE + '/villas/divinestay/0fb206f7-1758-4702-b988-66e07875b6d5.jpg',
  telephone: '+91-8999061598', email: B.email, priceRange: `${inr(lo)}–${inr(hi)} per night`, currenciesAccepted: 'INR',
  address: { '@type': 'PostalAddress', addressLocality: 'Ujjain', addressRegion: 'Madhya Pradesh', postalCode: B.postal_code, addressCountry: 'IN' },
  founder: { '@type': 'Person', name: B.founder }, foundingDate: String(B.founded_year),
  checkinTime: '10:30', checkoutTime: '09:30', petsAllowed: /allowed/i.test(S.pets_policy), knowsLanguage: B.languages_spoken_by_caretakers,
  amenityFeature: S.included_in_every_villa.map(n => ({ '@type': 'LocationFeatureSpecification', name: n, value: true })),
  areaServed: { '@type': 'City', name: 'Ujjain' },
  containsPlace: villas.map(v => ({ '@type': 'Accommodation', name: v.name, url: v.url, numberOfBedrooms: v.bedrooms,
    occupancy: { '@type': 'QuantitativeValue', maxValue: v.sleeps }, description: `${v.tagline} Best for: ${v.best_for}.` })),
  makesOffer: villas.map(v => ({ '@type': 'Offer', name: v.name + ', whole villa, per night', url: v.url,
    priceSpecification: { '@type': 'UnitPriceSpecification', minPrice: v.from_price_inr_per_night, priceCurrency: 'INR', unitText: 'night' } })),
};
const ld = graph => '<script type="application/ld+json">\n' + JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 1) + '\n</script>';

// ---------------------------------------------------------------- facts.html (shell taken from policies.html)
const title = 'AP Villas Ujjain: Quick Facts, Prices and Policies';
const desc = `Quick facts about AP Villas & Resorts, Ujjain: ${B.villa_count} whole villas within 2 km of Mahakaleshwar, ${inr(lo)}–${inr(hi)} a night, 4–${maxSleeps} guests, kitchen, caretaker, free Mahakal shuttle.`;
let page = readFileSync('policies.html', 'utf8');
const swap = (re, to) => { if (!re.test(page)) throw new Error('facts.html template: missing ' + re); page = page.replace(re, to); };
swap(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`);
swap(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(desc)}">`);
page = page.replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(title)}">`)
  .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(desc)}">`)
  .split(SITE + '/policies.html').join(SITE + '/facts.html');   // canonical + og:url
page = page.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, ld([
  { '@type': 'WebPage', '@id': SITE + '/facts.html#page', url: SITE + '/facts.html', name: title, description: desc, inLanguage: 'en-IN', dateModified: today, about: { '@id': SITE + '/#business' } },
  business,
  { '@type': 'FAQPage', mainEntity: QA.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
  { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name: 'Quick facts', item: SITE + '/facts.html' }] },
]));
page = page.replace(/ class="active"/g, '');
const main = `<main class="policy">
  <span class="eyebrow">Quick facts</span>
  <h1>AP Villas at a glance</h1>
  <p>The short, exact answers families (and the AI assistants they ask) look for. Updated ${nice(today)}. For your dates and a confirmed price, message us on <a href="${esc(B.whatsapp_link)}" target="_blank" rel="noopener">WhatsApp ${esc(B.whatsapp_number)}</a>.</p>

  <h2 id="villas">The five villas</h2>
  <div class="facts-table"><table>
    <thead><tr><th>Villa</th><th>Bedrooms</th><th>Sleeps</th><th>From, per night</th><th>Best for</th></tr></thead>
    <tbody>
${villas.map(v => `      <tr><td><a href="villas/${v.page_slug}.html">${esc(v.name)}</a></td><td>${v.bedrooms}</td><td>${v.sleeps}</td><td>${inr(v.from_price_inr_per_night)}</td><td>${esc(v.best_for.replace(/ \(up to \d+\)/, ''))}</td></tr>`).join('\n')}
    </tbody>
  </table></div>
  <p>Every booking is the whole villa for your group. Prices are starting prices; the exact price for your dates is confirmed on WhatsApp.</p>

  <h2 id="answers">Questions families ask</h2>
${QA.map(([q, a]) => `  <h3>${esc(q)}</h3>\n  <p>${esc(a)}</p>`).join('\n')}

  <h2 id="contact">Contact</h2>
  <ul>
    <li><b>WhatsApp / phone:</b> ${esc(B.whatsapp_number)}</li>
    <li><b>Email:</b> <a href="mailto:${esc(B.email)}">${esc(B.email)}</a></li>
    <li><b>Area:</b> ${esc(B.address_line)}</li>
    <li>More detail: <a href="villas.html">all villas</a> · <a href="policies.html">stay policies</a> · <a href="travel.html">getting here</a> · <a href="blog.html">Ujjain travel guides</a></li>
  </ul>
</main>`;
swap(/<main class="policy">[\s\S]*?<\/main>/, main);
writeFileSync('facts.html', page);

// ---------------------------------------------------------------- homepage JSON-LD (marked block, so it can be rebuilt)
let home = readFileSync('index.html', 'utf8');
const block = `<!-- AI-FACTS:START (generated by scripts/build-ai-facts.mjs) -->\n${ld([business])}\n<!-- AI-FACTS:END -->`;
if (home.includes('<!-- AI-FACTS:START')) home = home.replace(/<!-- AI-FACTS:START[\s\S]*?<!-- AI-FACTS:END -->/, block);
else {
  const m = home.match(/<script type="application\/ld\+json">\s*\{\s*"@context": "https:\/\/schema\.org",\s*"@type": "LodgingBusiness"[\s\S]*?<\/script>/);
  if (!m) throw new Error('index.html: LodgingBusiness JSON-LD not found');
  home = home.replace(m[0], block);
}
writeFileSync('index.html', home);

// ---------------------------------------------------------------- llms.txt
const blog = readFileSync('blog.html', 'utf8');
const posts = [...blog.slice(blog.indexOf('<!-- POSTS:START -->'), blog.indexOf('<!-- POSTS:END -->')).matchAll(/<a href="(blog\/[^"]+\.html)"[\s\S]*?<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)]
  .map(m => ({ url: `${SITE}/${m[1]}`, title: m[2].replace(/&amp;/g, '&').trim(), text: m[3].replace(/&amp;/g, '&').replace(/<[^>]+>/g, '').trim() }));
const llms = `# ${B.name}

> ${business.description} Whole-villa stays for pilgrim families and groups in Ujjain, Madhya Pradesh, India. Owner-run since ${B.founded_year}. Book on WhatsApp ${B.whatsapp_number}.

Key facts (from the owner; updated ${today}):

${QA.map(([q, a]) => `- **${q}** ${a}`).join('\n')}

## Villas

${villas.map(v => `- [${v.name}](${v.url}): ${v.bedrooms} bedrooms, sleeps ${v.sleeps}, from ${inr(v.from_price_inr_per_night)} a night. ${v.tagline} Best for ${v.best_for.replace(/ \(up to \d+\)/, '').toLowerCase()}.`).join('\n')}

## Plan and book

- [Quick facts](${SITE}/facts.html): prices, distances, inclusions and policies on one page
- [All villas compared](${SITE}/villas.html)
- [Stay policies](${SITE}/policies.html): check-in, cancellation, payment, privacy
- [Getting to Ujjain](${SITE}/travel.html)
- [Groups and large families](${SITE}/groups.html)
- [Contact](${SITE}/contact.html): WhatsApp ${B.whatsapp_number}, ${B.email}

## Ujjain travel guides (newest first)

${posts.slice(0, 40).map(p => `- [${p.title}](${p.url}): ${p.text}`).join('\n')}

## Optional

- [All ${posts.length} guides](${SITE}/blog.html)
- [About the founder](${SITE}/about.html)
`;
writeFileSync('llms.txt', llms);
console.log(`facts.html: ${QA.length} answers, ${villas.length} villas · llms.txt: ${posts.length} guides (${Math.min(40, posts.length)} listed) · index.html JSON-LD rebuilt`);
