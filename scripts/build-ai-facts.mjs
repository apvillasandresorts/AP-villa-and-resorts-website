#!/usr/bin/env node
// AI visibility: writes the files AI assistants (ChatGPT, Perplexity, Claude, Gemini, Copilot) read to describe AP Villas,
// all from content/business-facts.json so they never drift from the website. Fields marked TODO are never used.
//   llms.txt     plain-Markdown summary + links (llmstxt.org format) at https://www.apvillasandresorts.in/llms.txt
//   facts.html   "Quick facts" page: question-and-answer facts, villa table, FAQPage + LodgingBusiness JSON-LD
//   facts-hi.html the same Quick facts in Hindi (each translation is tied to the exact English fact; if that fact changes, the answer is left out until re-translated)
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
const gr = (min, max) => (min && min < max ? `${min} to ${max}` : `up to ${max}`);
const grHi = (min, max, noun = '') => (min && min < max ? `${min} से ${max}${noun}` : `${max}${noun} तक`);
const WORD = ['zero','one','two','three','four','five','six','seven','eight'];
const nice = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const firstSentence = s => String(s).split(/(?<=\.)\s/)[0];
// villas sold as separate suites (Rudrangan): "three suites: Classic (up to 4 guests, from ₹5,500 a night), Deluxe (up to 5) and Supreme (up to 10), or all three for groups of up to 20 (up to ₹15,000 a night)"
const suitesOf = v => (Array.isArray(v.units) ? v.units : []).filter(u => !/together/i.test(u.name));
const unitsLine = v => {
  const su = suitesOf(v); if (!su.length) return '';
  const part = u => { const n = u.name.replace(/ Suite$/, ''), from = /^From /.test(u.price || '') ? ', ' + u.price.toLowerCase() : ''; return from ? `${n} (${gr(u.min_guests, u.max_guests)} guests${from})` : `${n} (${gr(u.min_guests, u.max_guests)})`; };
  const list = su.map(part); const last = list.pop();
  return `${WORD[su.length] || su.length} suites: ${list.join(', ')} and ${last}, or all ${WORD[su.length] || su.length} for groups of ${gr(v.min_guests, v.sleeps)}` + (v.max_price_inr_per_night ? ` (up to ${inr(v.max_price_inr_per_night)} a night)` : '');
};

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
    occupancy: { '@type': 'QuantitativeValue', ...(v.min_guests ? { minValue: v.min_guests } : {}), maxValue: v.sleeps }, description: `${v.tagline} Best for: ${v.best_for}.` })),
  makesOffer: villas.map(v => ({ '@type': 'Offer', name: v.name + (suitesOf(v).length ? `, one suite or all ${WORD[suitesOf(v).length]} (${gr(v.min_guests, v.sleeps)} guests), per night` : ', whole villa, per night'), url: v.url,
    priceSpecification: { '@type': 'UnitPriceSpecification', minPrice: v.from_price_inr_per_night, ...(suitesOf(v).length && v.max_price_inr_per_night ? { maxPrice: v.max_price_inr_per_night } : {}), priceCurrency: 'INR', unitText: 'night' } })),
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
const HREFLANG = `<link rel="alternate" hreflang="en-IN" href="${SITE}/facts.html">\n<link rel="alternate" hreflang="hi-IN" href="${SITE}/facts-hi.html">\n<link rel="alternate" hreflang="x-default" href="${SITE}/facts.html">`;
page = page.replace(/(<link rel="canonical"[^>]*>)/, `$1\n${HREFLANG}`);
const shell = page;   // the Hindi page starts from the same shell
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
${villas.map(v => `      <tr><td><a href="villas/${v.page_slug}.html">${esc(v.name)}</a></td><td>${v.bedrooms}</td><td>${v.min_guests && v.min_guests < v.sleeps ? `${v.min_guests}–${v.sleeps}` : v.sleeps}</td><td>${inr(v.from_price_inr_per_night)}</td><td>${esc(suitesOf(v).length ? unitsLine(v).replace(/^./, c => c.toUpperCase()) : v.best_for.replace(/ \(up to \d+\)/, ''))}</td></tr>`).join('\n')}
    </tbody>
  </table></div>
  <p>Every booking is the whole villa for your group${villas.some(v => suitesOf(v).length) ? ` (at ${villas.filter(v => suitesOf(v).length).map(v => v.name).join(', ')}: one suite or all of them)` : ''}. Prices are starting prices; the exact price for your dates is confirmed on WhatsApp.</p>

  <h2 id="answers">Questions families ask</h2>
${QA.map(([q, a]) => `  <h3>${esc(q)}</h3>\n  <p>${esc(a)}</p>`).join('\n')}

  <h2 id="contact">Contact</h2>
  <ul>
    <li><b>WhatsApp / phone:</b> ${esc(B.whatsapp_number)}</li>
    <li><b>Email:</b> <a href="mailto:${esc(B.email)}">${esc(B.email)}</a></li>
    <li><b>Area:</b> ${esc(B.address_line)}</li>
    <li>Hindi: <a href="facts-hi.html" hreflang="hi" lang="hi">यही जानकारी हिंदी में</a></li>
    <li>More detail: <a href="villas.html">all villas</a> · <a href="policies.html">stay policies</a> · <a href="travel.html">getting here</a> · <a href="blog.html">Ujjain travel guides</a></li>
  </ul>
</main>`;
swap(/<main class="policy">[\s\S]*?<\/main>/, main);
writeFileSync('facts.html', page);

// ---------------------------------------------------------------- facts-hi.html (Hindi). Free-text facts are translated here, keyed by the
// exact English text in business-facts.json: when the owner edits a fact, its Hindi answer is dropped (with a warning) until updated below.
const T = {
  'About 3 km from Ujjain Junction railway station': 'उज्जैन जंक्शन रेलवे स्टेशन से लगभग 3 किमी',
  'Complimentary villa-to-Mahakaleshwar shuttle for in-house guests (up to 5 guests per trip)': 'ठहरे हुए मेहमानों के लिए विला से महाकालेश्वर तक निःशुल्क शटल (एक बार में 5 मेहमान तक)',
  "Caretaker explains the Bhasma Aarti booking process (online or counter) on arrival evening; shuttle drops guests at the temple gate by 3:30 AM for the 4 AM aarti. The help is complimentary; the temple's own permit is booked by the guest.": 'पहुँचने की शाम केयरटेकर भस्म आरती की बुकिंग का तरीका (ऑनलाइन या काउंटर) समझाते हैं; सुबह 4 बजे की आरती के लिए शटल मेहमानों को 3:30 बजे तक मंदिर के द्वार पर छोड़ देती है। यह मदद निःशुल्क है; मंदिर की अनुमति (परमिट) मेहमान स्वयं बुक करते हैं।',
  'Every villa has a full kitchen so families can cook; a local cook can be arranged for simple home-style thalis on request': 'हर विला में पूरी रसोई है, इसलिए परिवार अपना खाना बना सकते हैं; अनुरोध पर सादी घर जैसी थाली के लिए स्थानीय रसोइया बुलाया जा सकता है',
  '9:30 AM (one hour is kept for cleaning before the next check-in; a later check-out can be arranged on request, subject to availability)': 'सुबह 9:30 बजे (अगले चेक-इन से पहले सफ़ाई के लिए एक घंटा रखा जाता है; उपलब्धता होने पर अनुरोध पर देर से चेक-आउट हो सकता है)',
  'Standard dates: free cancellation up to 7 days before arrival. Festival dates (Mahashivratri, Shravan Mondays, Kumbh/Simhastha): full advance, non-refundable. Exact policy confirmed on WhatsApp.': 'सामान्य तिथियाँ: आगमन से 7 दिन पहले तक निःशुल्क रद्दीकरण। त्योहार की तिथियाँ (महाशिवरात्रि, श्रावण सोमवार, कुंभ/सिंहस्थ): पूरी अग्रिम राशि, वापसी नहीं। सटीक नीति WhatsApp पर पक्की की जाती है।',
  'Pets are allowed': 'पालतू जानवरों को लाने की अनुमति है',
  'Wheelchair friendly': 'व्हीलचेयर के अनुकूल', 'Lift available': 'लिफ़्ट उपलब्ध', 'Power backup available': 'पावर बैकअप उपलब्ध', 'Air-conditioned': 'वातानुकूलित (AC)',
  'Usually within 5 minutes during waking hours': 'दिन के समय आमतौर पर 5 मिनट के भीतर जवाब',
  'International cards accepted via Razorpay, or platform payments via Booking.com / Airbnb': 'Razorpay से अंतरराष्ट्रीय कार्ड भी स्वीकार, या Booking.com / Airbnb पर भुगतान',
  'Complimentary breakfast': 'निःशुल्क नाश्ता', 'Premium mattresses and linens': 'अच्छे गद्दे और चादरें', 'Full modular kitchen with microwave and cookware': 'माइक्रोवेव और बर्तनों के साथ पूरी मॉड्यूलर रसोई',
  'Mini fridge and kettle': 'मिनी फ़्रिज और केतली', '40-inch HD smart TV': '40 इंच HD स्मार्ट टीवी', 'High-speed Wi-Fi': 'तेज़ वाई-फ़ाई', '24-hour private caretaker': '24 घंटे निजी केयरटेकर',
  '24x7 security cameras': '24x7 सुरक्षा कैमरे', 'Private parking': 'निजी पार्किंग', 'Welcome tea and prasad': 'स्वागत चाय और प्रसाद', 'Mahakal shuttle service': 'महाकाल शटल सेवा',
  'Hindi': 'हिंदी', 'English': 'अंग्रेज़ी',
  'Large families and three generations (up to 8)': 'बड़े परिवार और तीन पीढ़ियाँ', 'Couples and small families (up to 4)': 'दंपती और छोटे परिवार',
  'Families with children (up to 6)': 'बच्चों वाले परिवार', 'Large families who want calm interiors (up to 8)': 'शांत माहौल चाहने वाले बड़े परिवार',
  'Families who want our newest, freshest stay (up to 6)': 'हमारा सबसे नया विला चाहने वाले परिवार',
  'Families who want one suite, and groups of up to 20 who book all three': 'एक सुइट चाहने वाले परिवार, और तीनों सुइट लेने वाले 20 लोगों तक के समूह',
};
const HI_NUM = ['शून्य', 'एक', 'दो', 'तीन', 'चार', 'पाँच'], HI_SUITE = { Classic: 'क्लासिक', Deluxe: 'डीलक्स', Supreme: 'सुप्रीम' };
const unitsLineHi = v => { const su = suitesOf(v), n = HI_NUM[su.length] || su.length;
  return `${n} सुइट: ${su.map(u => `${HI_SUITE[u.name.replace(/ Suite$/, '')] || u.name} (${grHi(u.min_guests, u.max_guests)})`).join(', ')}, या पूरे समूह के लिए ${n === 'तीन' ? 'तीनों' : 'सभी'} एक साथ, ${grHi(v.min_guests, v.sleeps, ' लोगों')}` + (v.max_price_inr_per_night ? ` (${inr(v.max_price_inr_per_night)} प्रति रात तक)` : ''); };
const missing = new Set();
const t = en => { if (!ok(en)) return null; if (T[en]) return T[en]; missing.add(en); return null; };
const tAll = list => { const out = list.map(t); return out.includes(null) ? null : out; };
const km = (String(S.distance_to_mahakaleshwar).match(/within ([\d.]+) km/) || [])[1];
const car = (String(S.distance_to_mahakaleshwar).match(/(\d+) minutes by car/) || [])[1];
const walk = (String(S.distance_to_mahakaleshwar).match(/(\d+) minutes on foot/) || [])[1];
const hiTime = x => { const m = String(x).match(/^(\d{1,2}:\d{2}) (AM|PM)$/); return m ? `${m[2] === 'AM' ? 'सुबह' : 'शाम'} ${m[1]} बजे` : null; };
const inc = tAll(S.included_in_every_villa), langs = tAll(B.languages_spoken_by_caretakers);
const access = [S.wheelchair_access, S.lift_elevator, S.power_backup, S.ac_in_all_rooms].filter(ok).map(t);
const platforms = B.booking_platforms.filter(p => !/^Direct/.test(p));
const QA_HI = [
  ['AP Villas & Resorts क्या है?', `${B.name} उज्जैन (मध्य प्रदेश) में महाकालेश्वर ज्योतिर्लिंग के पास ${B.villa_count} निजी विला का संग्रह है, जिसे मालिक स्वयं चलाते हैं। परिवार पूरा विला बुक करते हैं, जिसमें अपनी रसोई और 24 घंटे केयरटेकर रहते हैं। ${B.founded_year} से सेवा में; संस्थापक: ${B.founder}।`],
  ['विला महाकालेश्वर मंदिर से कितनी दूर हैं?', km && car && walk && t(S.distance_to_ujjain_station) ? `सभी ${B.villa_count} विला महाकालेश्वर ज्योतिर्लिंग से ${km} किमी के भीतर हैं: कार से लगभग ${car} मिनट या पैदल लगभग ${walk} मिनट। ${t(S.distance_to_ujjain_station)}।` : null],
  ['एक रात का किराया कितना है?', `पूरे विला का किराया ${inr(lo)} से ${inr(hi)} प्रति रात से शुरू होता है, विला के अनुसार। आपकी तिथियों का सटीक किराया WhatsApp पर पक्का किया जाता है।`],
  ['कितने मेहमान ठहर सकते हैं?', `हर विला में 4 से ${maxSleeps} मेहमान ठहर सकते हैं। बड़े समूह एक साथ कई विला बुक कर सकते हैं (पाँचों विला में कुल ${F.group_capacity.all_five_villas_combined_sleeps} मेहमान तक)।`],
  ['किराये में क्या शामिल है?', inc && inc.join(', ') + '।'],
  ['क्या महाकालेश्वर के लिए शटल है?', t(S.mahakal_shuttle) && t(S.mahakal_shuttle) + '।'],
  ['क्या आप भस्म आरती में मदद करते हैं?', t(S.bhasma_aarti_help)],
  ['क्या हम अपना खाना बना सकते हैं?', t(S.food) && t(S.food) + '।'],
  ['चेक-इन और चेक-आउट का समय क्या है?', hiTime(S.check_in_time) && t(S.check_out_time) ? `चेक-इन ${hiTime(S.check_in_time)}। चेक-आउट ${t(S.check_out_time)}।` : null],
  ['रद्दीकरण नीति क्या है?', t(S.cancellation_policy)],
  ['क्या पालतू जानवर ला सकते हैं?', t(S.pets_policy) && t(S.pets_policy) + '। पूछताछ करते समय कृपया अपने पालतू के बारे में बताएँ।'],
  ['क्या यह बुज़ुर्ग माता-पिता या व्हीलचेयर वाले मेहमानों के लिए ठीक है?', access.length && !access.includes(null) ? access.join('। ') + '।' : null],
  ['बुकिंग कैसे करें?', t(B.whatsapp_reply_time) && t(B.payments) ? `WhatsApp पर ${B.whatsapp_number} पर संदेश भेजें (${t(B.whatsapp_reply_time)}), या ${platforms.join(' या ')} से बुक करें। ${t(B.payments)}।` : null],
  ['केयरटेकर कौन-सी भाषाएँ बोलते हैं?', langs && langs.join(' और ') + '।'],
].filter(([, a]) => a && !/TODO/.test(a));
const titleHi = 'AP Villas उज्जैन: मुख्य जानकारी, किराया और नियम';
const descHi = `AP Villas & Resorts, उज्जैन: महाकालेश्वर से ${km || 2} किमी के भीतर ${B.villa_count} पूरे विला, ${inr(lo)}–${inr(hi)} प्रति रात, 4–${maxSleeps} मेहमान, रसोई, केयरटेकर, निःशुल्क महाकाल शटल।`;
let hp = shell.replace(/<html lang="en">/, '<html lang="hi">')
  .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(titleHi)}</title>`)
  .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(descHi)}">`)
  .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(titleHi)}">`)
  .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(descHi)}">`)
  .replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${SITE}/facts-hi.html">`)
  .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${SITE}/facts-hi.html">`)
  .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, ld([
    { '@type': 'WebPage', '@id': SITE + '/facts-hi.html#page', url: SITE + '/facts-hi.html', name: titleHi, description: descHi, inLanguage: 'hi-IN', dateModified: today, about: { '@id': SITE + '/#business' } },
    { '@type': 'FAQPage', inLanguage: 'hi-IN', mainEntity: QA_HI.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name: 'मुख्य जानकारी', item: SITE + '/facts-hi.html' }] },
  ]));
const hiDate = new Date(today + 'T00:00:00Z').toLocaleDateString('hi-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
hp = hp.replace(/<main class="policy">[\s\S]*?<\/main>/, `<main class="policy" lang="hi">
  <span class="eyebrow">मुख्य जानकारी</span>
  <h1>AP Villas एक नज़र में</h1>
  <p>परिवारों (और वे जिन AI सहायकों से पूछते हैं) के लिए छोटे और सटीक उत्तर। अद्यतन: ${hiDate}। अपनी तिथियों और पक्के किराये के लिए <a href="${esc(B.whatsapp_link)}" target="_blank" rel="noopener">WhatsApp ${esc(B.whatsapp_number)}</a> पर संदेश भेजें। <a href="facts.html" hreflang="en" lang="en">Read in English</a></p>

  <h2 id="villas">पाँच विला</h2>
  <div class="facts-table"><table>
    <thead><tr><th>विला</th><th>बेडरूम</th><th>मेहमान</th><th>किराया (प्रति रात से)</th><th>किसके लिए</th></tr></thead>
    <tbody>
${villas.map(v => `      <tr><td><a href="villas/${v.page_slug}.html">${esc(v.name)}</a></td><td>${v.bedrooms}</td><td>${v.min_guests && v.min_guests < v.sleeps ? `${v.min_guests}–${v.sleeps}` : v.sleeps}</td><td>${inr(v.from_price_inr_per_night)}</td><td>${esc(suitesOf(v).length ? unitsLineHi(v) : (t(v.best_for) || ''))}</td></tr>`).join('\n')}
    </tbody>
  </table></div>
  <p>हर बुकिंग में पूरा विला आपके समूह के लिए होता है। ये शुरुआती किराये हैं; आपकी तिथियों का सटीक किराया WhatsApp पर पक्का किया जाता है।</p>

  <h2 id="answers">परिवारों के सवाल</h2>
${QA_HI.map(([q, a]) => `  <h3>${esc(q)}</h3>\n  <p>${esc(a)}</p>`).join('\n')}

  <h2 id="contact">संपर्क</h2>
  <ul>
    <li><b>WhatsApp / फ़ोन:</b> ${esc(B.whatsapp_number)}</li>
    <li><b>ईमेल:</b> <a href="mailto:${esc(B.email)}">${esc(B.email)}</a></li>
    <li><b>पता:</b> महाकालेश्वर मंदिर के पास, उज्जैन, मध्य प्रदेश ${esc(B.postal_code)}</li>
    <li>और जानकारी: <a href="villas.html">सभी विला</a> · <a href="policies.html">नियम</a> · <a href="travel.html">उज्जैन कैसे पहुँचें</a> · <a href="blog.html">उज्जैन यात्रा गाइड</a></li>
  </ul>
</main>`);
writeFileSync('facts-hi.html', hp);
if (missing.size) console.warn('facts-hi.html: no Hindi yet for (answer left out):\n  ' + [...missing].join('\n  '));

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

${villas.map(v => suitesOf(v).length
  ? `- [${v.name}](${v.url}): ${unitsLine(v)}. ${v.tagline} Best for ${v.best_for.replace(/ \(up to \d+\)/, '').toLowerCase()}.`
  : `- [${v.name}](${v.url}): ${v.bedrooms} bedrooms, sleeps ${v.sleeps}, from ${inr(v.from_price_inr_per_night)} a night. ${v.tagline} Best for ${v.best_for.replace(/ \(up to \d+\)/, '').toLowerCase()}.`).join('\n')}

## Plan and book

- [Quick facts](${SITE}/facts.html): prices, distances, inclusions and policies on one page ([in Hindi](${SITE}/facts-hi.html))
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
console.log(`facts.html: ${QA.length} answers, facts-hi.html: ${QA_HI.length}, ${villas.length} villas · llms.txt: ${posts.length} guides (${Math.min(40, posts.length)} listed) · index.html JSON-LD rebuilt`);
