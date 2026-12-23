
// ====== Sticky Nav ======
const nav = document.getElementById('nav');
if (nav) {
  window.addEventListener('scroll', () => {
    if (window.scrollY > 60) nav.classList.add('scrolled');
    else nav.classList.remove('scrolled');
  });
}

// ====== Header: call button + side menu (collapsible drawer, all screen sizes) ======
if (nav) {
  const inner = nav.querySelector('.nav__inner'), menu = nav.querySelector('.nav__menu');
  const book = inner && inner.querySelector(':scope > .btn');
  if (inner && menu && !nav.querySelector('.nav__actions')) {
    const home = menu.querySelector('a[href$="index.html"], a[href="/"]');
    const pre = home ? home.getAttribute('href').replace(/index\.html$/, '') : '';
    const phoneSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2Z"/></svg>';
    const actions = document.createElement('div');
    actions.className = 'nav__actions';
    actions.innerHTML = '<a class="nav__call" href="tel:+918999061598" aria-label="Call AP Villas on +91 89990 61598"><span class="nav__call-ic">' + phoneSvg + '</span><span class="nav__call-txt"><small>Call the host</small><b>+91 89990 61598</b></span></a>';
    if (book) actions.appendChild(book);
    const more = document.createElement('button');
    more.type = 'button'; more.className = 'nav__more';
    more.setAttribute('aria-label', 'Open menu'); more.setAttribute('aria-expanded', 'false'); more.setAttribute('aria-controls', 'side-menu');
    more.innerHTML = '<span></span><span></span><span></span>';
    actions.appendChild(more);
    inner.appendChild(actions);

    const I = d => '<span class="sd-ic"><svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg></span>';
    const ic = {
      home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z"/>',
      villa: '<path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/>',
      group: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
      diya: '<path d="M3 13h18l-2 4a4 4 0 0 1-3.6 2.3H8.6A4 4 0 0 1 5 17Z"/><path d="M12 3c1.6 2 2.4 3.5 2.4 4.8a2.4 2.4 0 0 1-4.8 0C9.6 6.5 10.4 5 12 3Z"/>',
      temple: '<path d="M12 2l2 4h-4z"/><path d="M8 10h8l1 4H7z"/><path d="M5 21h14"/><path d="M7 14v7M17 14v7M10 6l-2 4M14 6l2 4"/>',
      book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2Z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7Z"/>',
      food: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
      car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
      info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
      mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
      check: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 16 2 2 4-4"/>',
      doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h6"/>'
    };
    const G = [
      ['Stay', [['index.html', 'Home', 'Five villas near Mahakal', 'home'], ['villas.html', 'Villas', 'Compare all five, with prices', 'villa'], ['groups.html', 'Group stays', 'Book several villas together', 'group']]],
      ['Aarti &amp; darshan', [['aarti-packages.html', 'Aarti Packages', 'Rudrabhishek, Kaal Sarp puja and more', 'diya', 1], ['gallery.html', 'Explore Ujjain', 'Temples, ghats and what to see', 'temple'], ['blog.html', 'Journal', 'Darshan timings and trip guides', 'book']]],
      ['Food &amp; travel', [['menu.html', 'Dining', 'Breakfast, thalis and a cook on request', 'food'], ['travel.html', 'Travel', 'Cars and day trips at fixed prices', 'car']]],
      ['Help', [['about.html', 'About us', 'The family behind AP Villas', 'info'], ['contact.html', 'Contact', 'WhatsApp, call or email', 'mail'], ['checkin.html', 'E-Check-in', 'Register your guests before arrival', 'check'], ['policies.html', 'Policies', 'Cancellation and house rules', 'doc']]]
    ];
    const here = location.pathname.split('/').pop() || 'index.html';
    let d = 0;
    const groups = G.map(([h, links]) => '<div class="sdrawer__group"><h4>' + h + '</h4>' + links.map(([href, t, sub, k, hot]) =>
      '<a class="sdrawer__link' + (hot ? ' sdrawer__link--hot' : '') + (here === href ? ' is-current' : '') + '" style="--d:' + (d++) + '" href="' + pre + href + '"' + (here === href ? ' aria-current="page"' : '') + '>' + I(ic[k]) + '<span><b>' + t + '</b><small>' + sub + '</small></span></a>').join('') + '</div>').join('');
    const drawer = document.createElement('div');
    drawer.className = 'sdrawer'; drawer.id = 'side-menu';
    drawer.innerHTML = '<div class="sdrawer__scrim" data-close></div><div class="sdrawer__panel" role="dialog" aria-modal="true" aria-label="Menu">' +
      '<div class="sdrawer__head"><img src="' + pre + 'assets/brand/logo-full-400.webp" alt="AP Villas &amp; Resorts" width="160" height="40"><button type="button" class="sdrawer__close" data-close aria-label="Close menu">×</button></div>' + groups +
      '<div class="sdrawer__cta"><a class="btn btn--ghost" href="tel:+918999061598">Call us</a><a class="btn btn--primary" href="https://wa.me/918999061598?text=Hi%20Apoorv%2C%20I%27d%20like%20to%20enquire%20about%20AP%20Villas." target="_blank" rel="noopener">WhatsApp</a></div></div>';
    drawer.inert = true;
    document.body.appendChild(drawer);
    const setOpen = open => {
      drawer.classList.toggle('is-open', open); drawer.inert = !open;
      document.documentElement.classList.toggle('sd-locked', open);
      more.setAttribute('aria-expanded', String(open));
      if (open) drawer.querySelector('.sdrawer__close').focus({ preventScroll: true }); else if (drawer.contains(document.activeElement)) more.focus({ preventScroll: true });
    };
    more.addEventListener('click', () => setOpen(true));
    drawer.addEventListener('click', e => { if (e.target.closest('[data-close]') || e.target.closest('a')) setOpen(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && drawer.classList.contains('is-open')) setOpen(false); });

    // Short "Book" label for small phones (full words kept for screen readers).
    if (book && book.textContent.trim() === 'Book on WhatsApp') {
      book.setAttribute('aria-label', 'Book on WhatsApp');
      book.innerHTML = '<span>Book<span class="nav__book-more"> on WhatsApp</span></span>';
    }

    // Keep the whole header on one line at every screen width: if it doesn't fit,
    // fold the least important items away step by step (all of them stay in the
    // side menu). The menu button and the Book button never leave the screen.
    const FIT = 13;
    const fitNav = () => {
      for (let i = 1; i <= FIT; i++) nav.classList.remove('fit' + i);
      nav.classList.add('nav--measure'); // reserves 24px so the cream logo plate on the homepage hero always fits
      let i = 0;
      while (i < FIT && inner.scrollWidth > inner.clientWidth + 1) nav.classList.add('fit' + (++i));
      nav.classList.remove('nav--measure');
    };
    let fitQueued = false;
    const queueFit = () => { if (fitQueued) return; fitQueued = true; requestAnimationFrame(() => { fitQueued = false; fitNav(); }); };
    queueFit();
    window.addEventListener('resize', queueFit);
    window.addEventListener('load', queueFit);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(queueFit);
  }
}

// ====== Reveal-on-scroll ======
const io = new IntersectionObserver((entries) => {
  entries.forEach(e => {
    if (e.isIntersecting) {
      e.target.classList.add('in');
      io.unobserve(e.target);
    }
  });
}, { threshold: 0.12 });
document.querySelectorAll('.reveal, .reveal-left, .reveal-right, .reveal-scale').forEach(el => io.observe(el));

// ====== Cursor Spotlight (mouse-follow radial gradient) ======
const isTouch = window.matchMedia('(hover: none)').matches;

if (!isTouch) {
  const cursorDot = document.createElement('div');
  cursorDot.className = 'cursor-dot';
  document.body.appendChild(cursorDot);
  const cursorRing = document.createElement('div');
  cursorRing.className = 'cursor-ring';
  document.body.appendChild(cursorRing);

  let mx = window.innerWidth / 2, my = window.innerHeight / 2;
  let rx = mx, ry = my;
  document.addEventListener('mousemove', (e) => {
    mx = e.clientX; my = e.clientY;
    cursorDot.style.transform = `translate(${mx}px, ${my}px) translate(-50%, -50%)`;
    document.documentElement.style.setProperty('--mouse-x', mx + 'px');
    document.documentElement.style.setProperty('--mouse-y', my + 'px');
  });
  // Smooth ring follow
  function loop() {
    rx += (mx - rx) * 0.18;
    ry += (my - ry) * 0.18;
    cursorRing.style.transform = `translate(${rx}px, ${ry}px) translate(-50%, -50%)`;
    requestAnimationFrame(loop);
  }
  loop();
  // Click: soft gold glow (restart the animation on every click)
  document.addEventListener('mousedown', () => {
    [cursorRing, cursorDot].forEach(el => { el.classList.remove('click'); void el.offsetWidth; el.classList.add('click'); });
  });
  [cursorRing, cursorDot].forEach(el => el.addEventListener('animationend', () => el.classList.remove('click')));
  // Hover state
  document.querySelectorAll('a, button, .villa-card, .blog-card, .review-card, .cat-card, .amenity, .car-card, .stat-card, .contact-card, .nav__menu a, .fab, .chatbot-toggle').forEach(el => {
    el.addEventListener('mouseenter', () => cursorRing.classList.add('hover'));
    el.addEventListener('mouseleave', () => cursorRing.classList.remove('hover'));
  });
}

// ====== Frame border scroll-reactive glow ======
window.addEventListener('scroll', () => {
  const max = document.body.scrollHeight - window.innerHeight;
  const pct = Math.min(1, window.scrollY / Math.max(1, max));
  document.documentElement.style.setProperty('--scroll-glow', (pct * 50) + 'px');
  document.documentElement.style.setProperty('--scroll-glow-opacity', (pct * 0.15));
});

// ====== Card mouse-pos for amenity hover gradient ======
document.querySelectorAll('.amenity').forEach(card => {
  card.addEventListener('mousemove', (e) => {
    const rect = card.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * 100;
    const my = ((e.clientY - rect.top) / rect.height) * 100;
    card.style.setProperty('--mx', mx + '%');
    card.style.setProperty('--my', my + '%');
  });
});

// ====== Animated counters ======
function animateCounter(el) {
  const target = parseFloat(el.dataset.target);
  const dur = parseInt(el.dataset.duration || '2000');
  const decimals = parseInt(el.dataset.decimals || '0');
  const start = performance.now();
  function step(now) {
    const t = Math.max(0, Math.min(1, (now - start) / dur));
    const eased = 1 - Math.pow(1 - t, 3);
    const v = target * eased;
    el.textContent = decimals > 0 ? v.toFixed(decimals) : Math.round(v).toLocaleString('en-IN');
    if (t < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}
const counterObserver = new IntersectionObserver((entries) => {
  entries.forEach(e => {
    if (e.isIntersecting) {
      animateCounter(e.target);
      counterObserver.unobserve(e.target);
    }
  });
}, { threshold: 0.5 });
document.querySelectorAll('[data-counter]').forEach(el => counterObserver.observe(el));

// ====== Galleries data (filled per page) ======
const GALLERIES = window.GALLERIES_DATA || {};
function openGallery(key) {
  const g = GALLERIES[key];
  if (!g) return;
  const modal = document.getElementById('gallery-modal');
  if (!modal) return;
  document.getElementById('gallery-modal-title').textContent = g.name + ' — ' + g.images.length + ' Photos';
  const grid = document.getElementById('gallery-modal-grid');
  // WebP copies made by scripts/responsive-images.mjs (fall back to the original if a copy is missing)
  grid.innerHTML = g.images.map(src => `<img src="${src.replace(/\.(jpe?g|png)$/i, '-960.webp')}" onerror="this.onerror=null;this.src='${src}'" alt="${g.name} interior" loading="lazy" decoding="async">`).join('');
  modal.classList.add('open');
  document.body.style.overflow = 'hidden';
}
window.openGallery = openGallery;
const galleryClose = document.getElementById('gallery-modal-close');
if (galleryClose) {
  galleryClose.addEventListener('click', () => {
    document.getElementById('gallery-modal').classList.remove('open');
    document.body.style.overflow = '';
  });
}
const galleryModal = document.getElementById('gallery-modal');
if (galleryModal) {
  galleryModal.addEventListener('click', (e) => {
    if (e.target.id === 'gallery-modal') {
      galleryModal.classList.remove('open');
      document.body.style.overflow = '';
    }
  });
}

// ====== Chatbot ======
const chatbot = document.getElementById('chatbot');
const chatbotToggle = document.getElementById('chatbot-toggle');
const chatbotClose = document.getElementById('chatbot-close');
const chatBody = document.getElementById('chatbot-body');
const chatInput = document.getElementById('chat-input');
const chatSend = document.getElementById('chat-send');

const WHATSAPP_LINK = 'https://wa.me/918999061598?text=Hi%20Apoorv%2C%20I%27d%20like%20to%20enquire%20about%20AP%20Villas.'; // rewritten to the structured message by waLink() below

function addBotMsg(text, quickReplies) {
  if (!chatBody) return;
  const div = document.createElement('div');
  div.className = 'chat-msg bot';
  div.innerHTML = text;
  chatBody.appendChild(div);
  if (quickReplies && quickReplies.length) {
    const qrDiv = document.createElement('div');
    qrDiv.className = 'chat-quick';
    quickReplies.forEach(q => {
      const btn = document.createElement('button');
      btn.textContent = q;
      btn.onclick = () => { addUserMsg(q); handleQuery(q); };
      qrDiv.appendChild(btn);
    });
    chatBody.appendChild(qrDiv);
  }
  chatBody.scrollTop = chatBody.scrollHeight;
}
function addUserMsg(text) {
  if (!chatBody) return;
  const div = document.createElement('div');
  div.className = 'chat-msg user';
  div.textContent = text;
  chatBody.appendChild(div);
  chatBody.scrollTop = chatBody.scrollHeight;
}
const KB = [
  { keys: ['check dates','availability','available'],
    answer: 'Opening WhatsApp with a short message — just fill in your dates and number of guests and we will reply with availability and the exact price.',
    quick: ['Show villas'] },
  { keys: ['check-in','check in','checkin','check-out','check out','checkout','arrival time','departure'],
    answer: '<b>Check-in is 10:30 AM</b> and <b>check-out is 9:30 AM</b>. We keep one hour in between to clean the villa properly for the next family. Need a later check-out? Ask us — we extend it whenever the villa is free.',
    quick: ['Check dates','Show villas'] },
  { keys: ['pet','pets','dog','puppy'],
    answer: 'Yes, <b>pets are welcome</b> at AP Villas. Please mention your pet when you enquire so we can prepare the villa.',
    quick: ['Check dates','Show villas'] },
  { keys: ['elder','senior','wheelchair','lift','elevator','parents','grandparent','old age','stairs'],
    answer: 'Our villas are <b>wheelchair friendly</b> with a <b>lift</b>, power backup, AC and geysers, so elders can rest comfortably between darshans. Tell us who is travelling and we will suggest the best villa.',
    quick: ['Check dates','Show villas'] },
  { keys: ['hello','hi','hey','namaste','start'],
    answer: 'Namaste! 🙏 Welcome to AP Villas & Resorts. I can help with availability, prices, shuttle service, amenities, and Mahakal darshan tips. What would you like to know?',
    quick: ['Show villas','Price per night','Mahakal distance','Shuttle service','Book now'] },
  { keys: ['villa','show villa','room','property','accommodation'],
    answer: 'We have <b>5 curated villas</b> in Ujjain:<br>◆ <b>Divinestay</b> — 3BR · sleeps 8 · from ₹5,500/night<br>◆ <b>AP Suite</b> — 2BR · sleeps 4 · from ₹4,200/night<br>◆ <b>Om Shanti Stay</b> — 2BR · sleeps 6 · from ₹4,500/night<br>◆ <b>Villa Aranya</b> — 3BR · sleeps 8 · from ₹5,800/night<br>◆ <b>Rudrangan Suites</b> (NEW) — 3 suites · up to 41 guests · ₹5,100–₹36,700/night<br><br>All include kitchen, shuttle, and 24-hour caretaker.',
    quick: ['Check availability','Book on WhatsApp'] },
  { keys: ['rudrangan','new villa','newest'],
    answer: '<b>Rudrangan Suites</b> is our newest property — three suites: <b>Classic</b> (400 sq ft, 2 bedrooms, up to 8 guests, ₹5,100–₹10,100/night), <b>Deluxe</b> (700 sq ft, up to 15, ₹6,500–₹11,500/night) and <b>Supreme</b> (1,200 sq ft with 3 balconies and a terrace, up to 18, ₹10,100–₹15,100/night), or all three together for groups of up to 41 (₹21,700–₹36,700/night). Rates depend on the number of guests. Designer finishes, within 2 km of Mahakaleshwar.',
    quick: ['Book Rudrangan','See all villas'] },
  { keys: ['price','cost','rate','tariff','charge','how much','per night'],
    answer: 'Rates start at <b>₹4,200/night</b> for AP Suite and go up to <b>₹14,000+</b> on peak dates like Mahashivratri. For an exact quote on your dates, share them on WhatsApp — usually replied within 5 minutes.',
    quick: ['Book on WhatsApp'] },
  { keys: ['mahakal','mahakaleshwar','jyotirlinga','temple','distance'],
    answer: '<b>2 km from Mahakaleshwar Jyotirlinga</b> · 6 minutes drive · 12 minutes walk. We offer a <b>complimentary shuttle</b> service. Mahakal Lok corridor is 2.2 km away.',
    quick: ['Bhasma Aarti booking','Shuttle timings'] },
  { keys: ['shuttle','transport','car','pick up','airport','drop','indore'],
    answer: 'We provide a <b>free Mahakal shuttle</b> for in-house guests. For longer transfers:<br>◆ Indore Airport (sedan): ₹2,500<br>◆ SUV Ertiga: ₹3,500<br>◆ Innova Crysta: ₹4,500<br>◆ Tempo Traveller: ₹6,500<br>◆ Omkareshwar day trip: ₹5,500',
    quick: ['Book shuttle','Sightseeing rates'] },
  { keys: ['amenity','amenities','facilities','what is included','include'],
    answer: 'Every villa includes:<br>✦ Full modular kitchen + microwave + kettle<br>✦ Mini fridge<br>✦ Premium mattresses & linens<br>✦ 40" HD smart TV<br>✦ 24×7 security cameras<br>✦ Private parking<br>✦ 24-hour caretaker<br>✦ High-speed WiFi<br>✦ Welcome tea + Mahakal prasad',
    quick: ['Show villas','Price per night'] },
  { keys: ['bhasma','aarti','darshan'],
    answer: 'The famous <b>Bhasma Aarti at Mahakaleshwar starts at 4 AM</b>. Tickets must be booked at the temple counter the previous evening (or online via mahakaleshwar.nic.in). Our caretaker will guide you on dress code and timings; our shuttle drops at 3:30 AM.',
    quick: ['Shuttle service','Book on WhatsApp'] },
  { keys: ['caretaker','staff','service','help'],
    answer: 'Each villa has a <b>24-hour dedicated caretaker</b> — check-in, daily housekeeping, kitchen support, transport coordination. Trained, vetted, and accountable.',
    quick: ['Show villas'] },
  { keys: ['kitchen','cook','food','breakfast','meal'],
    answer: 'Yes — every villa has a <b>full modular kitchen</b> with microwave, induction cooktop, fridge, kettle, and basic utensils. We can also arrange a local cook on request.',
    quick: ['Show villas','Catering options'] },
  { keys: ['family','children','kids','elderly','parent'],
    answer: 'AP Villas is built for <b>multi-generational pilgrim families</b>. Privacy, ground-floor bedrooms, kid-friendly inflatable pool at Om Shanti Stay, and a caretaker who understands elderly needs.',
    quick: ['Show villas','Book on WhatsApp'] },
  { keys: ['kumbh','simhastha','2028'],
    answer: '<b>Simhastha Kumbh 2028</b> runs 27 March – 27 May 2028 with 140 million expected pilgrims. We open early-bird booking from <b>Q3 2027</b>. Premium families are encouraged to register interest now via WhatsApp for our priority list.',
    quick: ['Register interest','Book on WhatsApp'] },
  { keys: ['cancel','cancellation','refund','policy'],
    answer: 'Cancellation depends on date and platform. <b>Free cancellation</b> typically up to 7 days before arrival on standard dates. Festival dates are usually <b>non-refundable</b>. Share dates on WhatsApp for the exact policy.',
    quick: ['Book on WhatsApp'] },
  { keys: ['available','availability','date','book'],
    answer: 'Availability changes by the hour during peak season. The fastest way to confirm dates is to <b>WhatsApp us</b> with check-in/out dates and number of guests. We usually reply within 5 minutes.',
    quick: ['Open WhatsApp','Show villas'] },
  { keys: ['discount','offer','deal','promotion','cheap'],
    answer: 'We offer <b>10% off for repeat guests</b> and <b>8% off on first-time direct bookings</b> (weekday only). Peak dates we maintain pricing — but value-adds (shuttle, welcome basket) are always included.',
    quick: ['Book on WhatsApp'] },
  { keys: ['gallery','photo','image'],
    answer: 'You can see photos of all our villas on our <a href="villas.html">Villas page</a>, and beautiful Ujjain temples on our <a href="gallery.html">Gallery page</a>.',
    quick: ['Show villas','Open gallery'] },
  { keys: ['blog','article','journal','guide'],
    answer: 'We publish guides on Mahakaleshwar, Ujjain attractions, history, and Omkareshwar. Visit our <a href="blog.html">Journal</a> for the full list.',
    quick: ['Open journal','Show villas'] },
  { keys: ['founder','about','apoorv','owner'],
    answer: 'AP Villas is founded and operated by <b>Apoorv</b>, in business since 2021 (5 years) and serving 600+ pilgrim families across 50+ cities and 8+ ethnicities. Read more on our <a href="about.html">About page</a>.',
    quick: ['Read about','Show villas'] },
  { keys: ['payment','pay','upi','card','razorpay'],
    answer: 'We accept UPI, bank transfer, Razorpay (cards), and platform payments via Airbnb / Booking.com / MakeMyTrip. <b>50% to confirm</b>, balance on arrival (standard dates). 100% advance for festival dates.',
    quick: ['Book on WhatsApp'] },
];
function handleQuery(q) {
  const text = q.toLowerCase();
  let match = null;
  for (const item of KB) {
    if (item.keys.some(k => text.includes(k))) { match = item; break; }
  }
  if (match) {
    setTimeout(() => addBotMsg(match.answer, match.quick), 500);
  } else {
    setTimeout(() => addBotMsg(
      "I'm not sure I have a perfect answer for that. For the fastest reply, would you like to chat with Apoorv on WhatsApp?",
      ['Open WhatsApp', 'Show villas', 'Mahakal distance']
    ), 500);
  }
  if (text.includes('whatsapp') || text.includes('open whatsapp') || text.includes('book on whatsapp') || text.includes('book now') || text.includes('book rudrangan') || text.includes('check dates')) {
    setTimeout(() => openWhatsApp(waLink({ villa: text.includes('rudrangan') ? 'Rudrangan Suites' : '', place: 'chat' }), 'chat'), 800);
  }
  if (text.includes('open gallery') || text.includes('open journal') || text.includes('read about')) {
    const map = { 'open gallery': 'gallery.html', 'open journal': 'blog.html', 'read about': 'about.html' };
    for (const k in map) {
      if (text.includes(k)) { setTimeout(() => window.location.href = map[k], 800); break; }
    }
  }
}

if (chatbotToggle) {
  chatbotToggle.addEventListener('click', () => {
    chatbot.classList.toggle('open');
    if (chatbot.classList.contains('open') && chatBody.children.length === 0) {
      addBotMsg('Namaste! 🙏 Quick answers about your Ujjain stay. For your exact dates and price, WhatsApp us.',
        ['Show villas', 'Price per night', 'Check-in time', 'Travelling with elders', 'Check dates']);
    }
  });
}
if (chatbotClose) chatbotClose.addEventListener('click', () => chatbot.classList.remove('open'));
if (chatSend) chatSend.addEventListener('click', () => {
  const v = chatInput.value.trim();
  if (!v) return;
  addUserMsg(v); handleQuery(v); chatInput.value = '';
});
if (chatInput) chatInput.addEventListener('keypress', e => {
  if (e.key === 'Enter') chatSend.click();
});

// ====== Logo shine: wrap brand logos so CSS can sweep a light across them ======
document.querySelectorAll('.nav__logo-full, .footer__logo-full').forEach(img => {
  if (img.parentElement.classList.contains('logo-shine')) return;
  const wrap = document.createElement('span');
  wrap.className = 'logo-shine' + (img.classList.contains('footer__logo-full') ? ' logo-shine--footer' : '');
  img.parentNode.insertBefore(wrap, img);
  wrap.appendChild(img);
});

// ====== Smart WhatsApp enquiries ======
// Every generic "enquire" link becomes a short structured message (villa, dates, guests)
// plus a reference code, so chats start with the facts and we can see which page produced them.
const WA_NUMBER = '918999061598';
const VILLA_CODES = { 'Divinestay': 'DIV', 'AP Suite': 'APS', 'Om Shanti Stay': 'OMS', 'Villa Aranya': 'ARA', 'Rudrangan Suites': 'RUD' };
function pageCode() {
  const p = location.pathname.replace(/\/$/, '/index.html');
  if (p.includes('/blog/')) return 'BLOG-' + p.split('/').pop().replace('.html', '').slice(0, 24).toUpperCase();
  if (p.includes('/villas/')) return 'VILLA';
  const name = (p.split('/').pop() || 'index.html').replace('.html', '');
  return ({ index: 'HOME', villas: 'VILLAS', contact: 'CONTACT', policies: 'POLICIES', '404': 'NOTFOUND', about: 'ABOUT', blog: 'JOURNAL', gallery: 'GALLERY', menu: 'DINING', travel: 'TRAVEL', 'mahakal-game': 'GAME' })[name] || name.toUpperCase();
}
function waRef(villa = '', place = '') {
  return 'WEB-' + pageCode() + (villa && VILLA_CODES[villa] ? '-' + VILLA_CODES[villa] : '') + (place ? '-' + place.toUpperCase() : '');
}
function waLink({ villa = '', checkin = '', checkout = '', nights = '', adults = '', children = '', elders = false, name = '', extras = [], request = '', place = '' } = {}) {
  const ref = waRef(villa, place);
  let lines;
  if (checkin || adults) {
    // From the "Check dates" form: a tidy summary of what the guest entered
    const a = +adults || 0, c = +children || 0;
    lines = [
      'Namaste Apoorv ji 🙏',
      "I'd like to check availability at AP Villas & Resorts, Ujjain.",
      '',
    ];
    if (name) lines.push('👤 Name: ' + name);
    lines.push('🏡 Villa: ' + (villa || 'please suggest the best one for us'));
    if (checkin) {
      lines.push('📅 Check-in: ' + checkin);
      if (checkout) lines.push('📅 Check-out: ' + checkout + (nights ? ' (' + nights + ' night' + (nights == 1 ? '' : 's') + ')' : ''));
      else if (nights) lines.push('🌙 Nights: ' + nights);
    } else {
      lines.push('📅 Dates: flexible, please suggest');
    }
    lines.push('👨‍👩‍👧 Guests: ' + a + ' adult' + (a === 1 ? '' : 's') + (c ? ', ' + c + ' child' + (c === 1 ? '' : 'ren') : '') + (c ? ' (total ' + (a + c) + ')' : ''));
    if (elders) lines.push('🙏 Travelling with elders, so a lift / easy access please');
    if (extras.length) lines.push('✨ Also need: ' + extras.join(', '));
    if (request) lines.push('📝 Special request: ' + request);
    lines.push('', 'Please share availability and the total price. Thank you!', '(Ref: ' + ref + ')');
  } else {
    // From a button: a short, natural opener; the guest types dates at the end
    lines = [
      'Namaste Apoorv ji 🙏',
      "I'm planning a stay at AP Villas & Resorts, Ujjain" + (villa ? ' and I am interested in ' + villa : '') + '.',
      'Could you please share availability and the price?',
      '(Ref: ' + ref + ')',
      '',
      'Our dates and number of guests: ',
    ];
  }
  return 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(lines.join('\n'));
}
// Opens WhatsApp reliably on phones and desktop (a real link click is never blocked as a pop-up)
// cta: where it came from ('chat'); false = already counted as its own lead (the "Check dates" form), so no second event
function openWhatsApp(url, cta) {
  const a = document.createElement('a');
  a.href = url; a.target = '_blank'; a.rel = 'noopener';
  if (cta === false) a.dataset.track = 'none'; else if (cta) a.dataset.cta = cta;
  document.body.appendChild(a); a.click(); a.remove();
}
window.openWhatsApp = openWhatsApp;
window.waLink = waLink;

function ctaPlace(a) {
  if (a.closest('.hero')) return 'hero';
  if (a.closest('.nav')) return 'nav';
  if (a.closest('.sdrawer')) return 'menu';
  if (a.closest('.villa-card')) return 'card';
  if (a.closest('.m-bar')) return 'bar';
  if (a.closest('.fab, .book-bar')) return 'float';
  if (a.closest('.post-stay')) return 'post-early';
  if (a.closest('.article')) return 'post';
  if (a.closest('.footer, .contact-card, .contact-bg')) return 'contact';
  return '';
}
document.querySelectorAll('a[href*="wa.me/918999061598"]').forEach(a => {
  let msg = '';
  try { msg = decodeURIComponent((a.href.split('text=')[1] || '').replace(/\+/g, ' ')); } catch (e) {}
  const m = msg.match(/^Hi Apoorv, I'd like to enquire about (.+?)\.?$/);
  if (!m) return; // keep special messages (food orders, travel services, game)
  const villa = VILLA_CODES[m[1]] ? m[1] : '';
  a.href = waLink({ villa, place: ctaPlace(a) });
  a.dataset.villa = villa;
});

// ====== Analytics events (Google Analytics only counts the live site; see the tag at the top of each page) ======
// Lead events (mark these as key events in GA4): whatsapp_click, phone_click, email_click, enquiry_form_submit, callback_request.
// Never send a guest's name, phone, email or message text to Google Analytics.
function track(name, params) { if (typeof window.gtag === 'function') window.gtag('event', name, params || {}); }
window.track = track;

// Where this visit came from, kept for the tab's session: landing page, outside referrer, campaign (UTM) tags.
// Sent with call-back leads so the Founder OS can tell which page and campaign brought each lead.
const leadSource = (() => {
  const KEY = 'apv_src';
  try { const saved = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (saved && saved.landing_page) return saved; } catch (e) {}
  const qs = new URLSearchParams(location.search), clip = v => String(v || '').slice(0, 100);
  let referrer = '';
  try { const r = document.referrer ? new URL(document.referrer) : null; if (r && r.host !== location.host) referrer = (r.origin + r.pathname).slice(0, 200); } catch (e) {}
  const src = {
    landing_page: location.pathname, referrer,
    utm_source: clip(qs.get('utm_source')), utm_medium: clip(qs.get('utm_medium')), utm_campaign: clip(qs.get('utm_campaign')),
    utm_term: clip(qs.get('utm_term')), utm_content: clip(qs.get('utm_content')), gclid_present: qs.get('gclid') ? 'yes' : '',
  };
  try { sessionStorage.setItem(KEY, JSON.stringify(src)); } catch (e) {}
  return src;
})();
window.leadSource = leadSource;
// The "(Ref: WEB-...)" code inside a WhatsApp link (only that code, never the rest of the message)
function refFromHref(href) {
  try { const m = decodeURIComponent(href).match(/\(Ref: (WEB-[A-Z0-9-]{1,80})\)/); return m ? m[1] : ''; } catch (e) { return ''; }
}
// Tap log to the Founder OS (switched on once its web app takes action f.tap)
const TAP_LOG = false;
function logTap(kind, extra) {
  if (!TAP_LOG || !navigator.sendBeacon || !/(^|\.)apvillasandresorts\.in$/.test(location.hostname)) return;
  try { navigator.sendBeacon(LEAD_URL, new Blob([JSON.stringify(Object.assign({ action: 'f.tap', kind, page: location.pathname }, extra, leadSource))], { type: 'text/plain;charset=utf-8' })); } catch (e) {}
}
document.addEventListener('click', e => {
  const a = e.target.closest('a[href*="wa.me/"], a[href^="tel:"], a[href^="mailto:"]');
  if (!a || a.dataset.track === 'none') return;
  const href = a.getAttribute('href') || '';
  // "Share on WhatsApp" (no phone number) is a share, not a lead
  if (/wa\.me\/(\?|$)/.test(href)) { track('share', { method: 'whatsapp', content_type: 'page', item_id: location.pathname }); return; }
  const isWa = href.includes('wa.me/');
  // On the e-check-in page WhatsApp carries a booked guest's details: not a new lead
  if (isWa && /^\/checkin(\.html)?$/.test(location.pathname)) { track('echeckin_whatsapp', { page_path: location.pathname }); return; }
  const kind = href.startsWith('tel:') ? 'phone' : href.startsWith('mailto:') ? 'email' : 'whatsapp';
  const params = { page_path: location.pathname, cta_location: a.dataset.cta || ctaPlace(a) || 'other', villa: a.dataset.villa || '', wa_ref: isWa ? refFromHref(href) : '' };
  track(kind + '_click', params);
  logTap(kind, { cta: params.cta_location, villa: params.villa, wa_ref: params.wa_ref });
}, true);

// ====== "Check dates & price" engine → opens WhatsApp with every detail filled in ======
const VILLA_SLEEPS = { 'Divinestay': 8, 'AP Suite': 4, 'Om Shanti Stay': 6, 'Villa Aranya': 8, 'Rudrangan Suites': 41 };
const VILLA_FROM = { 'Divinestay': 5500, 'AP Suite': 4200, 'Om Shanti Stay': 4500, 'Villa Aranya': 5800, 'Rudrangan Suites': 5100 };   // from content/business-facts.json
const inr = n => '₹' + n.toLocaleString('en-IN');
const ENQ_EXTRAS = ['Airport / railway pickup', 'Bhasma Aarti guidance', 'Meals in the villa', 'Early check-in', 'Omkareshwar trip'];
function isoDate(d) { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); }
function niceDate(v) { return v ? new Date(v + 'T00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : ''; }
// "Call me back": the same Apps Script web app as e-check-in; action f.callback only ADDS a lead to the owner's Founder OS CRM (docs/founder-os/FoCore.gs)
const LEAD_URL = 'https://script.google.com/macros/s/AKfycbzmtIwOzGohnjEOfp7RZ1cU8JtwkCb6mEZiHEa8j_gknh-zkVbHz4oEV1Mu5xTaNpo7/exec';
const mobileOk = v => /^(?:\+?91|0)?[6-9]\d{9}$/.test(String(v).replace(/[\s-]/g, '')) || /^\+[1-9]\d{10,14}$/.test(String(v).replace(/[\s-]/g, ''));
let enqCount = 0;
function mountEnquiry(host) {
  const id = 'enq' + (enqCount++);
  const preset = host.dataset.villa || '';
  const today = isoDate(new Date());
  const stepper = (key, label, val, min, max) => `
      <div class="enq-step" data-key="${key}" data-min="${min}" data-max="${max}">
        <span class="enq-label" id="${id}-${key}-l">${label}</span>
        <div class="enq-step__ctl" role="group" aria-labelledby="${id}-${key}-l">
          <button type="button" class="enq-step__btn" data-d="-1" aria-label="Fewer ${label.toLowerCase()}">−</button>
          <output class="enq-step__val" name="${key}" aria-live="polite">${val}</output>
          <button type="button" class="enq-step__btn" data-d="1" aria-label="More ${label.toLowerCase()}">+</button>
        </div>
      </div>`;
  host.innerHTML = `
  <form class="enquiry" id="${id}" novalidate>
    <div class="enquiry__head">
      <h3>Check dates &amp; price</h3>
      <p>Fill in your plan. WhatsApp opens with the message below ready to send to us, and we reply with availability and the exact price.</p>
    </div>
    <div class="enquiry__grid">
      <label class="enq-wide" for="${id}-villa"><span class="enq-label">Villa</span>
        <select id="${id}-villa" name="villa">
          <option value="">Help me choose</option>
          ${Object.keys(VILLA_CODES).map(v => `<option value="${v}"${v === preset ? ' selected' : ''}>${v}</option>`).join('')}
        </select></label>
      <label for="${id}-in"><span class="enq-label">Check-in</span>
        <input id="${id}-in" name="checkin" type="date" min="${today}"></label>
      <label for="${id}-out"><span class="enq-label">Check-out</span>
        <input id="${id}-out" name="checkout" type="date" min="${today}"></label>
      ${stepper('adults', 'Adults', 2, 1, 40)}
      ${stepper('children', 'Children', 0, 0, 20)}
      <label class="enq-wide" for="${id}-name"><span class="enq-label">Your name <small>(optional)</small></span>
        <input id="${id}-name" name="name" type="text" autocomplete="name" maxlength="60" placeholder="e.g. Sharma family"></label>
      <fieldset class="enq-full enq-cb"><legend class="enq-label">Prefer a phone call? <small>(optional)</small></legend>
        <label for="${id}-phone"><span class="enq-label">Mobile number</span>
          <input id="${id}-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="16" placeholder="10-digit mobile"></label>
        <label class="enquiry__check" for="${id}-cbok"><input id="${id}-cbok" name="cbconsent" type="checkbox"> <span>Please call me about this enquiry. AP Villas may keep my number for it (<a href="/policies.html#privacy" target="_blank" rel="noopener">privacy</a>).</span></label>
        <input type="text" name="website" class="enq-hp" tabindex="-1" autocomplete="off" aria-hidden="true">
        <button type="button" class="btn btn--ghost enq-cb__go">Call me back</button>
        <p class="enq-cb__msg" aria-live="polite"></p>
      </fieldset>
      <label class="enquiry__check enq-full" for="${id}-elders"><input id="${id}-elders" name="elders" type="checkbox"> Travelling with elders (need lift / easy access)</label>
      <fieldset class="enq-full enq-extras"><legend class="enq-label">Also need (optional)</legend>
        ${ENQ_EXTRAS.map((x, j) => `<label class="enq-chip"><input type="checkbox" name="extra" value="${x}"><span>${x}</span></label>`).join('')}
      </fieldset>
      <label class="enq-full" for="${id}-req"><span class="enq-label">Special request <small>(optional)</small></span>
        <textarea id="${id}-req" name="request" rows="3" maxlength="400" placeholder="Anniversary decoration, ground-floor room, Bhasma Aarti on a date, dietary needs…"></textarea></label>
    </div>
    <p class="enq-msg" aria-live="polite"></p>
    <p class="enq-price"></p>
    <details class="enq-preview"><summary>Preview your WhatsApp message</summary><pre></pre></details>
    <button type="submit" class="btn btn--primary enquiry__submit">Send on WhatsApp</button>
    <p class="enquiry__note">No payment now. Check-in 10:30 AM · check-out 9:30 AM. We reply within a few hours.</p>
  </form>`;
  const f = host.querySelector('form');
  const q = n => f.querySelector('[name="' + n + '"]');
  const cin = q('checkin'), cout = q('checkout');
  function data() {
    const ci = cin.value, co = cout.value;
    const nights = ci && co ? Math.round((new Date(co + 'T00:00') - new Date(ci + 'T00:00')) / 864e5) : '';
    return {
      villa: q('villa').value, checkin: niceDate(ci), checkout: co && nights > 0 ? niceDate(co) : '', nights: nights > 0 ? nights : '',
      adults: q('adults').value, children: q('children').value !== '0' ? q('children').value : '',
      elders: q('elders').checked, name: q('name').value.trim(),
      extras: [...f.querySelectorAll('[name="extra"]:checked')].map(x => x.value),
      request: q('request').value.trim().replace(/\s+/g, ' '), place: 'form',
    };
  }
  function refresh() {
    // check-out must be after check-in; default to one night
    if (cin.value) {
      const next = new Date(cin.value + 'T00:00'); next.setDate(next.getDate() + 1);
      cout.min = isoDate(next);
      if (!cout.value || cout.value <= cin.value) cout.value = isoDate(next);
    }
    const d = data(), msg = [];
    if (d.nights) msg.push(d.nights + ' night' + (d.nights === 1 ? '' : 's'));
    const total = (+d.adults) + (+d.children || 0);
    msg.push(total + ' guest' + (total === 1 ? '' : 's'));
    let warn = '';
    if (d.villa && total > VILLA_SLEEPS[d.villa]) warn = ` · ${d.villa} sleeps up to ${VILLA_SLEEPS[d.villa]}; we'll suggest a bigger villa or two villas together.`;
    else if (!d.villa && total > 8) warn = ' · For bigger groups we combine villas.';
    f.querySelector('.enq-msg').textContent = msg.join(' · ') + warn;
    f.querySelector('.enq-msg').classList.toggle('is-warn', !!warn);
    const n = d.nights || 1;
    f.querySelector('.enq-price').innerHTML = d.villa
      ? `${d.villa} starts from <b>${inr(VILLA_FROM[d.villa])}</b>/night${d.nights ? ` · from <b>${inr(VILLA_FROM[d.villa] * n)}</b> for ${n} night${n === 1 ? '' : 's'}` : ''}. We confirm the exact price for your dates on WhatsApp.`
      : `Villas from <b>${inr(Math.min(...Object.values(VILLA_FROM)))}</b>/night. Pick a villa to see its starting price.`;
    f.querySelector('.enq-preview pre').textContent = decodeURIComponent(waLink(d).split('text=')[1]);
  }
  f.addEventListener('click', e => {
    const b = e.target.closest('.enq-step__btn'); if (!b) return;
    const st = b.closest('.enq-step'), out = st.querySelector('output');
    out.value = out.textContent = Math.min(+st.dataset.max, Math.max(+st.dataset.min, +out.textContent + +b.dataset.d));
    refresh();
  });
  f.addEventListener('input', refresh);
  f.addEventListener('change', refresh);
  // Call me back: needs a valid mobile and the consent tick; sent once per form; WhatsApp stays the main way
  let cbSent = false;
  const cbMsg = f.querySelector('.enq-cb__msg');
  function callBack(fromSubmit) {
    const phone = q('phone').value.trim(), ok = q('cbconsent').checked;
    if (cbSent || (fromSubmit && (!phone || !ok))) return Promise.resolve(cbSent);
    if (!mobileOk(phone)) { cbMsg.textContent = 'Please enter a 10-digit mobile number.'; cbMsg.className = 'enq-cb__msg is-warn'; q('phone').focus(); return Promise.resolve(false); }
    if (!ok) { cbMsg.textContent = 'Please tick the box so we may call you.'; cbMsg.className = 'enq-cb__msg is-warn'; return Promise.resolve(false); }
    const d = data(), body = { action: 'f.callback', consent: true, phone, website: q('website').value, name: d.name, villa: d.villa, checkin: cin.value,
      nights: d.nights || '', guests: (+d.adults) + (+d.children || 0), elders: d.elders, extras: d.extras.join(', '), request: d.request, page: location.pathname, wa_ref: waRef(d.villa, 'form'), ...leadSource };
    cbSent = true;
    cbMsg.textContent = 'Sending…'; cbMsg.className = 'enq-cb__msg';
    return fetch(LEAD_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), keepalive: true })
      .then(r => r.json()).then(j => {
        if (j && j.ok) { track('callback_request', { page_path: location.pathname, villa: d.villa, wa_ref: waRef(d.villa, 'form') }); cbMsg.textContent = 'Thank you. We will call you on ' + phone + ' as soon as we can.'; cbMsg.className = 'enq-cb__msg is-ok'; return true; }
        cbSent = false; cbMsg.textContent = (j && j.error) || 'Could not send. Please WhatsApp us.'; cbMsg.className = 'enq-cb__msg is-warn'; return false;
      }).catch(() => { cbSent = false; cbMsg.textContent = 'Could not send. Please WhatsApp us or call +91 89990 61598.'; cbMsg.className = 'enq-cb__msg is-warn'; return false; });
  }
  f.querySelector('.enq-cb__go').addEventListener('click', () => callBack(false));
  f.addEventListener('submit', e => {
    e.preventDefault();
    refresh();
    const d = data();
    track('enquiry_form_submit', { page_path: location.pathname, villa: d.villa, nights: d.nights, adults: d.adults, extras: d.extras.length, has_request: !!d.request, wa_ref: waRef(d.villa, 'form') });
    callBack(true);   // also ask for a call if they gave a number and ticked the box (keepalive survives the switch to WhatsApp)
    openWhatsApp(waLink(d), false);
  });
  refresh();
  return f;
}
document.querySelectorAll('[data-enquiry]').forEach(h => mountEnquiry(h));

// Every "Check dates" button (villa cards, hero, phone bar) opens the form in a sheet, villa pre-selected
let enqSheet = null;
function openEnquirySheet(villa) {
  if (!window.HTMLDialogElement) return false;
  if (!enqSheet) {
    enqSheet = document.createElement('dialog');
    enqSheet.className = 'enq-sheet';
    enqSheet.setAttribute('aria-label', 'Check dates and price');
    enqSheet.innerHTML = '<button type="button" class="enq-sheet__close" aria-label="Close">×</button><div class="enq-sheet__body"></div>';
    document.body.appendChild(enqSheet);
    enqSheet.querySelector('.enq-sheet__close').addEventListener('click', () => enqSheet.close());
    enqSheet.addEventListener('click', e => { if (e.target === enqSheet) enqSheet.close(); });
    enqSheet.addEventListener('close', () => document.documentElement.classList.remove('enq-open'));
  }
  const body = enqSheet.querySelector('.enq-sheet__body');
  body.dataset.villa = villa || '';
  mountEnquiry(body);
  enqSheet.showModal();
  document.documentElement.classList.add('enq-open');
  body.querySelector('form').scrollTop = 0;
  track('enquiry_sheet_open', { page_path: location.pathname, villa: villa || '' });
  return true;
}
window.openEnquirySheet = openEnquirySheet;
document.addEventListener('click', e => {
  const a = e.target.closest('a[href*="wa.me/918999061598"]');
  if (!a || !/^\s*check dates/i.test(a.textContent)) return;
  if (openEnquirySheet(a.dataset.villa || a.closest('[data-villa]')?.dataset.villa || '')) e.preventDefault();
});

// ====== Phones: one bottom bar (WhatsApp · Call · Quick answers) instead of floating circles ======
(function () {
  const bar = document.createElement('nav');
  bar.className = 'm-bar';
  bar.setAttribute('aria-label', 'Contact AP Villas');
  const villaOnPage = document.querySelector('[data-enquiry]')?.dataset.villa || '';
  bar.innerHTML = `
    <a class="m-bar__wa" href="${waLink({ villa: villaOnPage, place: 'bar' })}" target="_blank" rel="noopener" data-villa="${villaOnPage}">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.05 2a9.9 9.9 0 0 0-8.5 14.96L2 22l5.2-1.53A9.9 9.9 0 1 0 12.05 2Zm5.8 13.9c-.25.7-1.43 1.33-2 1.4-.51.07-1.16.1-1.87-.12-.43-.14-.98-.32-1.69-.62-2.98-1.29-4.92-4.29-5.07-4.49-.15-.2-1.21-1.61-1.21-3.07s.77-2.18 1.04-2.48c.27-.3.6-.37.79-.37h.57c.18 0 .43-.07.67.51.25.6.84 2.06.92 2.21.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.39-.45.52-.15.15-.3.31-.13.6.17.3.77 1.27 1.65 2.06 1.13 1.01 2.09 1.32 2.39 1.47.3.15.47.12.64-.07.17-.2.74-.87.94-1.16.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.97.3.15.5.22.57.35.07.12.07.71-.18 1.41Z"/></svg>
      <span>Check dates</span></a>
    <a class="m-bar__call" href="tel:+918999061598">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2Z"/></svg>
      <span>Call</span></a>
    <button type="button" class="m-bar__ask" aria-controls="chatbot">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M9.5 9.5a2.5 2.5 0 0 1 4.8.9c0 1.6-2.3 2.1-2.3 3.1M12 16.5h.01"/></svg>
      <span>FAQs</span></button>`;
  document.body.appendChild(bar);
  document.body.classList.add('has-m-bar');
  bar.querySelector('.m-bar__ask').addEventListener('click', () => {
    const t = document.getElementById('chatbot-toggle');
    if (t) t.click();
  });
})();

// ====== Guest review ticker (homepage + every footer) ======
// Only real, verified 5-star MakeMyTrip reviews, quoted word for word (shortened with "…"), as the guests' public names show them.
// Collected 19 Dec 2026 from our MakeMyTrip pages (Rudrangan Suite; A.P Residency = AP Suite). Add new ones here; never write or edit a review.
(function () {
  const MMT = 'https://www.makemytrip.com/hotels/hotel-details/?hotelId=202511031238049127';
  const R = [
    ['Moment we entered, my Dadu said “Ye toh bhot achi jaghe hai”. I’m glad he was happy and satisfied.', 'Nishant K.', 'family stay, Rudrangan Suites'],
    ['Interiors and overall cleanliness, pearl white bedsheets, gave us a feeling like we’ve booked a real expensive hotel.', 'Srishti J.', 'family with a child, Rudrangan Suites'],
    ['If you are planning a visit to Ujjain with your parents, grandparents, children or pets, I would wholeheartedly recommend AP Villas and Resorts.', 'Rajendra D.', 'parents’ anniversary trip, Rudrangan Suites'],
    ['Good rooms, excellent amenities and proper cleanliness. The owner is very humble and the staff is cooperative… a premium hotel with the comfort of a home.', 'Prince K.', 'family with a child, Rudrangan Suites'],
    ['It’s really secure place to stay, especially for women who are travelling alone… the care taker was very responsive.', 'Sumita S.', 'solo traveller, Rudrangan Suites'],
    ['We visited Ujjain for the first time, and they helped us plan our entire trip… I would suggest people visiting Ujjain for the first time, or with your parents or grandparents to try this stay out.', 'Santu M.', 'group stay, Rudrangan Suites'],
    ['We had a peaceful stay. The property was clean, and the location was good too.', 'Komal S.', 'family with a child, Rudrangan Suites'],
    ['Very clean hotel and fulfill all the needs, very spacious.', 'Sarvesh K.', 'AP Suite'],
    ['Had an amazing stay, was there with my family, owner is nice and co-operative. Would recommend 10/10', 'Vijeta A.', 'family stay, Rudrangan Suites'],
    ['Our family enjoyed a lot at the villa. Its very spacious and best suited for the families. Our kids enjoyed a lot', 'Kumar R.', 'family stay, AP Suite'],
  ];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const items = R.map(([q, who, what]) => '<li class="rt__item"><span class="rt__stars" aria-hidden="true">★★★★★</span><q>' + esc(q) + '</q><span class="rt__who">' + esc(who) + ' · ' + esc(what) + '</span></li>').join('');
  function build(extra) {
    const el = document.createElement('div');
    el.className = 'rt' + (extra ? ' ' + extra : '');
    el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Guest reviews: verified 5-star stays');
    el.innerHTML = '<div class="rt__label"><b>5★ guest reviews</b><a href="' + MMT + '" target="_blank" rel="noopener nofollow">Verified on MakeMyTrip</a></div>' +
      '<div class="rt__viewport" tabindex="0"><ul class="rt__track">' + items + '</ul><ul class="rt__track" aria-hidden="true">' + items + '</ul></div>';
    return el;
  }
  document.querySelectorAll('[data-review-ticker]').forEach(h => { if (!h.querySelector('.rt')) h.appendChild(build('rt--home')); });
  const foot = document.querySelector('footer.footer .container');
  if (foot && !foot.querySelector('.rt')) { const copy = foot.querySelector('.footer__copy'); foot.insertBefore(build('rt--footer'), copy || null); }
})();

// ====== 3D distance map on the AP Suite + Rudrangan Suites pages (lazy) ======
(function () {
  if (!/\/villas\/(ap-suite|rudrangan-suites)(\.html)?\/?$/.test(location.pathname)) return;
  const D3_VER = 'fc0c74f9';
  const h = [...document.querySelectorAll('.vp-block h2')].find(x => /^\s*location\s*$/i.test(x.textContent));
  const me = document.querySelector('script[src*="assets/js/main.js"]');
  if (!h || !me) return;
  const load = () => { const s = document.createElement('script'); s.src = me.src.replace(/main\.js.*$/, 'distance-3d.js?v=' + D3_VER); s.defer = true; document.body.appendChild(s); };
  if (!('IntersectionObserver' in window)) return load();
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); load(); } }, { rootMargin: '700px 0px' });
  io.observe(h.parentElement);
})();

// ====== Partners: MP Tourism badge in the top bar + partners strip above the footer ======
// Facts come from content/business-facts.json (shared_facts.ota_partners,
// mp_tourism_partnership, guest_types_hosted; owner stated 2026-12-21).
// Text badges only: no official OTA or MP Tourism logo files are in the repo.
(function () {
  const nav = document.querySelector('.nav__inner');
  const foot = document.querySelector('footer.footer');
  if (!nav && !foot) return;
  const OTAS = ['MakeMyTrip', 'Goibibo', 'Airbnb', 'Booking.com', 'Agoda'];
  const GUESTS = ['IAS officers', 'IPS officers', 'Commissioners', 'Government officials', 'Large families'];
  const me = document.querySelector('script[src*="assets/js/main.js"]');
  const base = me ? me.src.replace(/assets\/js\/main\.js.*$/, '') : '/';
  // MP Tourism Home Stay seal: the logo the owner gave for the homestay menu card (2026-12-22); owner: registered with MP Tourism.
  const seal = cls => '<img class="mpt-logo ' + (cls || '') + '" src="' + base + 'assets/brand/partners/mp-tourism-homestay.webp" width="320" height="320" alt="" decoding="async">';
  const css = document.createElement('style');
  css.textContent = `
.mpt-logo{display:block;flex:none;height:46px;width:auto;max-width:none;aspect-ratio:1/1;border-radius:50%;box-shadow:0 4px 12px rgba(80,40,20,.25)}
.mpt-top{display:flex;align-items:center;gap:10px;margin-right:auto;margin-left:6px;text-decoration:none}
.mpt-top__txt{display:flex;flex-direction:column;line-height:1.15;white-space:nowrap}
.mpt-top__txt small{font:600 9px/1.2 var(--font-body,Inter,system-ui,sans-serif);letter-spacing:.2px;text-transform:none;color:#8C6512}
.mpt-top__txt span{font:600 15px/1.2 var(--font-display,'Cormorant Garamond',Georgia,serif);color:#1F4D3A}
@media (max-width:1439px){.mpt-top__txt{display:none}}
@media (max-width:900px){.nav__logo-full,.mpt-top{flex-shrink:0}}
@media (max-width:600px){.nav__inner{position:relative}.mpt-top{position:absolute;top:calc(100% + 8px);right:20px;margin:0;gap:0;transition:opacity .25s}.mpt-top .mpt-logo{height:34px;box-shadow:0 0 0 2px #fff,0 4px 12px rgba(0,0,0,.25)}.nav.scrolled .mpt-top,.nav--open .mpt-top{opacity:0;pointer-events:none}}
.partners{position:relative;padding:72px 0 64px;background:linear-gradient(180deg,#FAF6EE 0%,#F4EBD8 100%);text-align:center;overflow:hidden}
.partners::before,.partners::after{content:'';position:absolute;left:0;right:0;height:1px;background:linear-gradient(90deg,transparent,#B88A2C 20%,#DCBE7B 50%,#B88A2C 80%,transparent)}
.partners::before{top:0}.partners::after{bottom:0}
.partners__eyebrow{display:inline-block;font:600 11px/1 var(--font-body,Inter,system-ui,sans-serif);letter-spacing:.2px;text-transform:none;color:#8C6512;padding:8px 16px;border:1px solid rgba(184,138,44,.45);border-radius:999px;background:rgba(255,255,255,.6)}
.partners h2{font:500 clamp(28px,3.4vw,40px)/1.15 var(--font-display,'Cormorant Garamond',Georgia,serif);color:#1F4D3A;margin:18px 0 8px}
.partners h2 em{color:#B88A2C}
.partners__lede{color:#5b6b63;font-size:15px;max-width:560px;margin:0 auto 34px}
.partners__mpt{display:inline-flex;align-items:center;gap:16px;padding:14px 26px 14px 16px;margin:0 auto 30px;border-radius:999px;background:linear-gradient(135deg,#1F4D3A,#14392a);box-shadow:0 14px 34px rgba(20,57,42,.28),inset 0 0 0 1px rgba(220,190,123,.5);text-align:left}
.partners__mpt .mpt-logo{height:64px;box-shadow:0 0 0 2px rgba(220,190,123,.6)}
.partners__mpt small{display:block;font:600 10px/1.3 var(--font-body,Inter,system-ui,sans-serif);letter-spacing:.2px;text-transform:none;color:#DCBE7B}
.partners__mpt strong{display:block;font:500 22px/1.2 var(--font-display,'Cormorant Garamond',Georgia,serif);color:#FAF6EE}
.partners__row{display:grid;grid-template-columns:repeat(5,1fr);gap:14px;max-width:1000px;margin:0 auto}
.partners__ota{display:flex;align-items:center;justify-content:center;min-height:72px;padding:12px;border-radius:14px;background:#fff;border:1px solid rgba(184,138,44,.28);box-shadow:0 8px 22px rgba(31,77,58,.07);
 font:600 19px/1 var(--font-body,Inter,system-ui,sans-serif);letter-spacing:-.3px;color:#1F4D3A;transition:transform .35s ease,box-shadow .35s ease,border-color .35s ease}
.partners__ota:hover{transform:translateY(-3px);box-shadow:0 14px 30px rgba(31,77,58,.13);border-color:#B88A2C}
.partners__ota span{display:block}.partners__ota small{display:block;font:500 9.5px/1 var(--font-body,Inter,system-ui,sans-serif);letter-spacing:.2px;text-transform:none;color:#8C6512;margin-top:7px}
.partners__guests{margin:36px auto 0;max-width:1000px}
.partners__guests h3{font:600 11px/1 var(--font-body,Inter,system-ui,sans-serif);letter-spacing:.2px;text-transform:none;color:#8C6512;margin:0 0 14px}
.partners__chips{display:flex;flex-wrap:wrap;justify-content:center;gap:10px}
.partners__chips span{font:500 14px/1 var(--font-body,Inter,system-ui,sans-serif);color:#1F4D3A;padding:11px 18px;border-radius:999px;background:rgba(255,255,255,.75);border:1px solid rgba(31,77,58,.16)}
.partners__chips span::before{content:'✦';color:#B88A2C;margin-right:8px;font-size:11px}
@media (max-width:900px){.partners{padding:56px 0 48px}.partners__row{grid-template-columns:repeat(2,1fr);gap:10px}.partners__ota{min-height:62px;font-size:17px}.partners__ota:last-child{grid-column:1/-1}
 .partners__mpt{padding:12px 20px 12px 12px;gap:12px}.partners__mpt strong{font-size:19px}.partners__chips span{font-size:13px;padding:10px 14px}}
`;
  document.head.appendChild(css);
  if (nav && !nav.querySelector('.mpt-top')) {
    const b = document.createElement('div');
    b.className = 'mpt-top';
    b.setAttribute('role', 'note');
    b.setAttribute('aria-label', 'Registered with MP Tourism');
    b.title = 'Registered with MP Tourism';
    b.innerHTML = seal() + '<span class="mpt-top__txt"><small>Registered with</small><span>MP Tourism</span></span>';
    const brand = nav.querySelector('.nav__brand');
    brand ? brand.after(b) : nav.prepend(b);
  }
  if (foot && !document.querySelector('.partners')) {
    const s = document.createElement('section');
    s.className = 'partners';
    s.setAttribute('aria-labelledby', 'partners-title');
    s.innerHTML = '<div class="container">' +
      '<span class="partners__eyebrow">Our partners</span>' +
      '<h2 id="partners-title">Trusted by travellers, <em>listed where you book.</em></h2>' +
      '<p class="partners__lede">Find AP Villas on India\'s leading travel platforms, or book with us directly on WhatsApp.</p>' +
      '<div class="partners__mpt">' + seal() + '<div><small>Registered with</small><strong>MP Tourism</strong></div></div>' +
      '<div class="partners__row">' + OTAS.map(n => '<div class="partners__ota"><div><span>' + n + '</span><small>Listed on</small></div></div>').join('') + '</div>' +
      '<div class="partners__guests"><h3>Guests we regularly host</h3><div class="partners__chips">' + GUESTS.map(g => '<span>' + g + '</span>').join('') + '</div></div>' +
      '</div>';
    foot.before(s);
  }
})();

// ====== Homepage: Bhasma Aarti ride (car follows the road as you scroll) ======
(function () {
  const sec = document.querySelector('[data-darshan]');
  const svg = sec && sec.querySelector('.ride__svg');
  const road = svg && svg.querySelector('#rideRoad');
  if (!road || !road.getTotalLength) return;
  const ride = sec.querySelector('.ride'), car = svg.querySelector('.ride__car'), trail = svg.querySelector('.ride__trail');
  const clock = sec.querySelector('.ride__clock'), label = sec.querySelector('.ride__time-label'), steps = [...sec.querySelectorAll('.steps li')];
  const L = road.getTotalLength();
  let last = -1, ticking = false;
  function draw(q) {
    const p = Math.max(0, Math.min(1, q));
    if (Math.abs(p - last) < 0.002 && q <= 1) return;
    last = p;
    const a = road.getPointAtLength(p * L), b = road.getPointAtLength(Math.min(L, p * L + 2));
    const deg = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    car.setAttribute('transform', 'translate(' + a.x.toFixed(1) + ' ' + a.y.toFixed(1) + ') rotate(' + deg.toFixed(1) + ')');
    trail.style.setProperty('--ride-off', (1 - p).toFixed(3));
    svg.style.setProperty('--ride-p', p.toFixed(3));
    clock.textContent = '3:' + String(15 + Math.round(p * 15)).padStart(2, '0') + ' AM';
    label.textContent = p < 0.06 ? 'Leaving the villa' : p < 0.97 ? 'On the way to Mahakal' : 'At the temple gate';
    const on = q < 0.1 ? 0 : q < 1.12 ? 1 : 2;
    steps.forEach((li, i) => li.classList.toggle('is-lit', i === on));
  }
  function update() {
    ticking = false;
    const r = ride.getBoundingClientRect(), vh = innerHeight;
    draw((vh * 0.88 - r.top) / (vh * 0.62));
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { draw(1); return; }
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  new IntersectionObserver(es => es.forEach(e => {
    sec.classList.toggle('is-riding', e.isIntersecting);
    if (e.isIntersecting) { addEventListener('scroll', onScroll, { passive: true }); update(); } else removeEventListener('scroll', onScroll);
  }), { rootMargin: '0px 0px -10% 0px' }).observe(sec);
  draw(0);
})();

// ====== Amenity / package filters (homepage amenities and aarti catalogue) ======
document.querySelectorAll('.amen-filter').forEach(bar => {
  const list = bar.nextElementSibling;
  if (!list) return;
  bar.addEventListener('click', e => {
    const b = e.target.closest('button[data-f]');
    if (!b) return;
    bar.querySelectorAll('button').forEach(x => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
    const f = b.dataset.f;
    list.querySelectorAll('[data-cat]').forEach(el => el.classList.toggle('is-hidden', f !== 'all' && el.dataset.cat !== f));
    track('filter_click', { page_path: location.pathname, filter: f });
  });
});
document.querySelectorAll('.amen-grid').forEach(g => {
  if (!('IntersectionObserver' in window)) { g.classList.add('in'); return; }
  const o = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { g.classList.add('in'); o.disconnect(); } }), { threshold: 0.12 });
  o.observe(g);
});
// "about ₹690 per person" counts up when it scrolls into view
document.querySelectorAll('.why-value__count').forEach(el => { el.dataset.target = el.dataset.to; el.dataset.duration = '1600'; counterObserver.observe(el); });
