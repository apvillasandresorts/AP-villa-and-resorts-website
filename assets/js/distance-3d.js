/* Distance-to-Mahakal "exploded view" (AP Suite + Rudrangan Suites pages).
   Loaded lazily by main.js when the page's Location section comes near the screen.
   Pure CSS 3D (no WebGL, no libraries). Drag to turn; the layers pull apart and back.
   Words come only from content/business-facts.json (shared_facts, included_in_every_villa,
   transport prices). Road shapes are traced from Google Maps driving directions (Dec 2026):
   north on Indore Rd, then west to Mahakal or north-east to Ujjain Junction. Rudrangan Suites
   starts by Hotel Anjushree; AP Suite starts at its Google Maps listing "A.P. Residency
   (Full Villa)", Vrindawan Dham Colony (owner confirmed the pin, 21 Dec 2026). */
(function () {
  if (window.__d3dist) return; window.__d3dist = true;

  // ---------- facts (content/business-facts.json) ----------
  const FACTS = {
    mahakal: { name: 'Mahakaleshwar Jyotirlinga', pre: 'within', km: '2', meta: 'About 6 min by car, 12 min on foot' },
    station: { name: 'Ujjain Junction', pre: 'about', km: '3', meta: 'Railway station' },
    advantages: [
      'Free Mahakal shuttle for in-house guests, up to 5 per trip',
      'Shuttle drop at the temple gate by 3:30 AM for the 4 AM Bhasma Aarti',
      'Your caretaker explains Bhasma Aarti booking on arrival evening',
      'Fixed-price cars to Indore airport and day trips'
    ],
    amenities: ['Complimentary breakfast', 'Full kitchen', 'High-speed Wi-Fi', '24-hour caretaker', 'Private parking', 'Lift', 'Power backup', 'Air-conditioned']
  };

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const h1 = document.querySelector('.vp-hero h1');
  const villaName = h1 ? h1.textContent.trim() : 'Your villa';
  const isRud = /rudrangan/i.test(location.pathname);
  const traced = true; // both villas' routes are traced from Google Maps

  // ---------- styles ----------
  const css = `
.d3{margin:26px 0 6px;position:relative}
.d3__stage{position:relative;width:100%;aspect-ratio:16/10.4;border-radius:var(--r-md,22px);overflow:hidden;isolation:isolate;
  background:radial-gradient(110% 80% at 50% 8%,#34715a 0%,#1d4838 38%,#0f2a1e 100%);
  box-shadow:0 34px 90px rgba(15,42,30,.34), inset 0 0 0 1px rgba(220,190,123,.38), inset 0 1px 0 rgba(255,236,190,.25);
  perspective:1500px;perspective-origin:50% 36%;touch-action:pan-y;user-select:none;-webkit-user-select:none}
.d3__stage::before{content:"";position:absolute;inset:0;pointer-events:none;z-index:-1;
  background:radial-gradient(55% 38% at 50% 0%,rgba(232,200,130,.28),transparent 72%),
  radial-gradient(70% 60% at 50% 110%,rgba(0,0,0,.35),transparent 70%),
  repeating-linear-gradient(90deg,rgba(255,255,255,.022) 0 1px,transparent 1px 56px),
  repeating-linear-gradient(0deg,rgba(255,255,255,.022) 0 1px,transparent 1px 56px)}
.d3__dust{position:absolute;inset:0;pointer-events:none;z-index:2}
.d3__dust i{position:absolute;width:3px;height:3px;border-radius:50%;background:#F5D58A;box-shadow:0 0 8px 2px rgba(245,213,138,.55);opacity:0;animation:d3dust 9s linear infinite}
@keyframes d3dust{0%{opacity:0;transform:translateY(0)}15%{opacity:.85}85%{opacity:.6}100%{opacity:0;transform:translateY(-70px)}}
.d3__world{position:absolute;left:50%;top:55%;width:0;height:0;transform-style:preserve-3d}
.d3 .p3,.d3 .b,.d3 .ly{position:absolute;transform-style:preserve-3d}
.d3 .f{position:absolute;backface-visibility:visible}
.d3__board-top{position:absolute;inset:0;border-radius:4px;overflow:hidden;background:#F8F2E6;box-shadow:inset 0 0 0 2px rgba(184,138,44,.55),inset 0 0 0 6px #F8F2E6,inset 0 0 0 7px rgba(184,138,44,.35)}
.d3__board-top svg{position:absolute;inset:0;width:100%;height:100%}
.d3 .ly{left:0;top:0;width:580px;height:400px;pointer-events:none}
.d3 .rt{fill:none;stroke-linecap:round;stroke-linejoin:round}
.d3 .rt--glow{stroke-width:16;opacity:.28}
.d3 .rt--case{stroke:#FFFDF6;stroke-width:7.5}
.d3 .rt--line{stroke-width:3.6}
.d3 .rt--flow{stroke:#FFF1C8;stroke-width:2.2;stroke-dasharray:10 34;animation:d3flow 2.4s linear infinite;opacity:.95}
@keyframes d3flow{to{stroke-dashoffset:-44}}
.d3 .bb{position:absolute;left:0;top:0;width:max-content;transform-origin:0 0;white-space:nowrap;pointer-events:none}
.d3 .tag{display:flex;flex-direction:column;align-items:center}
.d3 .tag__card{background:linear-gradient(180deg,rgba(255,253,247,.97),rgba(250,243,228,.97));border:1px solid rgba(184,138,44,.6);border-radius:12px;padding:6px 13px 7px;
  box-shadow:0 12px 30px rgba(10,30,20,.32),inset 0 1px 0 #fff;text-align:center}
.d3 .tag__name{font-family:var(--font-display,'Cormorant Garamond',Georgia,serif);font-weight:600;font-size:18px;color:#1F4D3A;line-height:1.1}
.d3 .tag__sub{font:600 9px/1.4 var(--font-body,Inter,sans-serif);letter-spacing:.02em;color:#8C6512}
.d3 .tag__sub b{color:#1F4D3A;font-weight:700}
.d3 .tag__stem{width:1px;height:28px;background:linear-gradient(#C9A045,rgba(201,160,69,0))}
.d3 .win{position:absolute;display:flex;justify-content:space-evenly;align-items:center;inset:18% 6% 26%}
.d3 .win i{display:block;height:100%;width:13%;border-radius:2px;background:linear-gradient(#FFE6AE,#F0B550);box-shadow:0 0 9px rgba(255,196,90,.9);animation:d3glow 4s ease-in-out infinite}
.d3 .win i:nth-child(2n){animation-delay:-1.3s}.d3 .win i:nth-child(3n){animation-delay:-2.6s;opacity:.85}
@keyframes d3glow{50%{filter:brightness(1.2)}}
.d3 .rail-glass{position:absolute;inset:0;background:linear-gradient(rgba(220,190,123,.6),rgba(220,190,123,.15));border-top:2px solid #D4AE5A}
.d3 .rail-glass--w{background:linear-gradient(rgba(214,232,236,.75),rgba(214,232,236,.25));border-top:1.5px solid #FFFFFF}
.d3 .win--glass{inset:14% 5% 18%;background:linear-gradient(#3A4246,#22282B);border-radius:2px;padding:0 4%;box-shadow:inset 0 0 0 1.5px #C9A045}
.d3 .win--glass i{width:16%;opacity:.95}
.d3 .arches{position:absolute;inset:30% 5% 0;display:flex;justify-content:space-evenly;align-items:flex-end}
.d3 .arches i{display:block;width:9%;height:78%;border-radius:40px 40px 0 0;background:#7A2A1E;box-shadow:inset 0 0 0 2px #E7C58C}
.d3 .clock{position:absolute;left:50%;top:14%;width:15px;height:15px;margin-left:-7.5px;border-radius:50%;background:#FFF8E8;box-shadow:0 0 0 2px #8C6512}
.d3 .clock::after{content:"";position:absolute;left:7px;top:2px;width:1px;height:6px;background:#1A1A1A;transform-origin:50% 100%;animation:d3tick 12s steps(12) infinite}
@keyframes d3tick{to{transform:rotate(360deg)}}
.d3 .pillars{position:absolute;inset:8% 4% 0;display:flex;justify-content:space-between}
.d3 .pillars i{display:block;width:12%;background:linear-gradient(90deg,#E9D6AE,#F8EBD0,#D9BF8C)}
.d3 .kalash{width:12px;height:16px;border-radius:50% 50% 45% 45%;background:radial-gradient(circle at 35% 35%,#FFF0B8,#D4A23A 60%,#8C6512);box-shadow:0 0 16px rgba(255,205,100,.95)}
.d3 .flag{position:relative;width:30px;height:40px}
.d3 .flag::before{content:"";position:absolute;left:0;top:0;width:2px;height:100%;background:#6B4A12}
.d3 .flag::after{content:"";position:absolute;left:2px;top:0;width:26px;height:16px;background:linear-gradient(90deg,#E2701C,#F2A23C);
  clip-path:polygon(0 0,100% 50%,0 100%);transform-origin:0 50%;animation:d3flag 1.4s ease-in-out infinite}
@keyframes d3flag{50%{transform:skewY(-9deg) scaleX(.9)}}
.d3 .diya{width:6px;height:6px;border-radius:50%;background:#FFD27A;box-shadow:0 0 10px 3px rgba(255,180,70,.85);animation:d3glow 2.2s ease-in-out infinite}
.d3 .shadow{position:absolute;border-radius:50%;background:rgba(31,40,30,.24);filter:blur(7px)}
.d3__panel{position:absolute;width:282px;border-radius:16px;background:linear-gradient(180deg,#FFFDF8,#FBF5EA);border:1px solid rgba(184,138,44,.42);
  box-shadow:0 20px 44px rgba(10,30,20,.3),inset 0 1px 0 #fff;padding:14px 16px 15px;font-family:var(--font-body,Inter,sans-serif);color:#1A1A1A}
.d3__panel::before{content:"";position:absolute;left:16px;right:16px;top:0;height:2px;border-radius:2px;background:linear-gradient(90deg,transparent,#C9A045,transparent)}
.d3__eyebrow{font:600 9.5px/1.3 var(--font-body,Inter,sans-serif);letter-spacing:.02em;color:#8C6512}
.d3__title{font-family:var(--font-display,'Cormorant Garamond',Georgia,serif);font-weight:600;font-size:23px;line-height:1.1;color:#1F4D3A;margin:4px 0 5px}
.d3__muted{font-size:11.5px;line-height:1.45;color:#5C5C5C;margin:0}
.d3__dist{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.d3__dist>div{border-left:2px solid #C9A045;padding-left:10px}
.d3__dist>div+div{border-left-color:#B5532A}
.d3__name{font-family:var(--font-display,'Cormorant Garamond',Georgia,serif);font-weight:600;font-size:16.5px;line-height:1.15;color:#1F4D3A}
.d3__km{font-family:var(--font-display,'Cormorant Garamond',Georgia,serif);font-weight:600;font-size:34px;line-height:1;color:#1A1A1A;margin:5px 0 3px}
.d3__km small{font:500 11px/1 var(--font-body,Inter,sans-serif);color:#5C5C5C;margin-left:3px}
.d3__km em{display:block;font:600 9px/1.2 var(--font-body,Inter,sans-serif);font-style:normal;color:#8C6512;letter-spacing:.02em;margin-bottom:3px}
.d3__list{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:6px}
.d3__list li{position:relative;padding-left:16px;font-size:12px;line-height:1.45;color:#2B2B2B}
.d3__list li::before{content:"✦";position:absolute;left:0;top:0;color:#B88A2C;font-size:10px}
.d3__chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:9px}
.d3__chips span{font-size:11px;line-height:1;padding:6px 9px;border-radius:999px;background:#fff;border:1px solid rgba(184,138,44,.45);color:#1F4D3A;white-space:nowrap}
.d3__bar{display:flex;align-items:center;gap:14px;justify-content:center;margin-top:14px;flex-wrap:wrap}
.d3__btn{background:linear-gradient(180deg,#245a45,#1F4D3A);color:#fff;border-radius:999px;padding:11px 22px;font:600 13.5px/1 var(--font-body,Inter,sans-serif);letter-spacing:.02em;
  box-shadow:0 10px 24px rgba(31,77,58,.3),inset 0 0 0 1px rgba(220,190,123,.5);transition:transform .3s var(--ease,ease)}
.d3__btn:hover{transform:translateY(-2px)}
.d3__btn:focus-visible{outline:2px solid #B88A2C;outline-offset:3px}
.d3__hint{font-size:13px;color:#5C5C5C}
.d3__flat{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:16px}
.d3__panels3d{display:none}
.d3__flat .d3__panel{position:relative;width:auto;box-shadow:0 8px 22px rgba(18,48,31,.08)}
.d3__flat .d3__panel{padding:18px 20px}.d3__flat .d3__list li{font-size:13.5px}.d3__flat .d3__chips span{font-size:12.5px;padding:7px 11px}
.d3__note{font-size:11.5px;color:#5C5C5C;text-align:center;margin-top:8px}
.d3--compact .d3__stage{aspect-ratio:1/0.95}
.d3--compact .d3__flat{grid-template-columns:1fr}
`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  // ---------- helpers ----------
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  // A box standing on its layer: footprint w x d at (x,y), height h, lifted z. Faces: top, front, back, left, right.
  function box(x, y, w, d, h, c, o = {}) {
    const b = el('div', 'b' + (o.cls ? ' ' + o.cls : ''));
    b.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${d}px;transform:translateZ(${o.z || 0}px)`;
    const face = (cls, css, bg, html) => { const f = el('div', 'f ' + cls, html || ''); f.style.cssText = css + ';background:' + bg; b.appendChild(f); return f; };
    face('ft', `left:0;top:0;width:${w}px;height:${d}px;transform:translateZ(${h}px)`, c.top || c.front);
    if (!o.noBack) face('fb', `left:0;top:${-h}px;width:${w}px;height:${h}px;transform-origin:50% 100%;transform:rotateX(-90deg)`, c.back || c.side || c.front);
    face('fl', `left:${-h}px;top:0;width:${h}px;height:${d}px;transform-origin:100% 50%;transform:rotateY(90deg)`, c.side || c.front);
    face('fr', `left:${w - h}px;top:0;width:${h}px;height:${d}px;transform-origin:100% 50%;transform:rotateY(90deg)`, c.side2 || c.side || c.front);
    face('ff', `left:0;top:${d - h}px;width:${w}px;height:${h}px;transform-origin:50% 100%;transform:rotateX(-90deg)`, c.front, o.frontHTML);
    if (o.radius) b.querySelectorAll('.f').forEach(f => f.style.borderRadius = o.radius);
    return b;
  }
  const wins = n => '<div class="win">' + '<i></i>'.repeat(n) + '</div>';

  // ---------- geography ----------
  // Points read off Google Maps' driving route (screen pixels at one zoom), turned so north points right.
  const G = ([x, y]) => [+(30 + (700 - y) * 0.8).toFixed(1), +(50 + (x - 760) * 0.8).toFixed(1)];
  const trunkFull = [[1062, 646], [1048, 605], [1030, 540], [1000, 495], [918, 370], [880, 300], [858, 265], [850, 230], [845, 205]];
  // AP Suite (A.P. Residency pin) joins the same Indore Rd trunk further north.
  const trunk = isRud ? trunkFull : [[984, 474]].concat(trunkFull.slice(4));
  const toTemple = [[838, 195], [827, 186], [807, 186], [797, 192], [798, 150], [798, 112]];
  const toStation = [[858, 195], [880, 180], [912, 160], [938, 154]];
  const d = pts => 'M ' + pts.map(G).map(p => p.join(' ')).join(' L ');
  const BW = 580, BH = 400, SLAB = 16;
  const P = { temple: G([798, 100]), station: G([944, 152]), villa: isRud ? [70, 322] : [207, 262] };
  const ROUTE_T = d(trunk.concat(toTemple));
  const ROUTE_S = d(trunk.concat(toStation));
  const ROUTE_TS = d(toTemple.slice().reverse().concat([[845, 205]], toStation)); // Mahakal <-> station road
  const road = pts => `<path d="${d(pts)}"/>`;
  const RIVER = [[690, 60], [760, 200], [812, 240], [840, 300], [880, 420], [930, 560], [1000, 700], [1040, 760]];
  const ROADS = [[[640, 255], [760, 240], [850, 235], [1000, 250], [1170, 300]], [[700, 380], [860, 430], [1040, 600], [1300, 530]], [[1062, 646], [1085, 720], [1100, 800]], trunkFull, toTemple.slice(0, 5), toStation];

  // ---------- markup ----------
  const fig = el('figure', 'd3');
  fig.setAttribute('aria-label', `Map: ${villaName} is ${FACTS.mahakal.pre} ${FACTS.mahakal.km} km of Mahakaleshwar Jyotirlinga and ${FACTS.station.pre} ${FACTS.station.km} km from Ujjain Junction railway station`);
  const stage = el('div', 'd3__stage'); stage.setAttribute('aria-hidden', 'true');
  const world = el('div', 'd3__world');
  stage.appendChild(world); fig.appendChild(stage);
  const dust = el('div', 'd3__dust');
  if (!reduce) for (let i = 0; i < 14; i++) { const s = el('i'); s.style.cssText = `left:${(i * 37) % 100}%;top:${25 + (i * 53) % 70}%;animation-delay:${-i * 0.7}s;animation-duration:${8 + (i % 5)}s`; dust.appendChild(s); }
  stage.appendChild(dust);

  const root = el('div', 'p3'); root.style.cssText = 'left:0;top:0;width:0;height:0'; world.appendChild(root);

  // Board slab with a gilded edge
  const board = box(0, 0, BW, BH, SLAB, { top: '#F8F2E6', front: 'linear-gradient(#F3DFA8,#C99A3E 55%,#9E7526)', side: 'linear-gradient(90deg,#E8CD8A,#B88A2C)', back: '#B88A2C' });
  root.appendChild(board);
  const top = board.querySelector('.ft'); top.classList.add('d3__board-top');
  const [ctx, cty] = [528, 352];
  top.innerHTML = `<svg viewBox="0 0 ${BW} ${BH}" preserveAspectRatio="none" aria-hidden="true">
    <defs><pattern id="d3blk" width="26" height="20" patternUnits="userSpaceOnUse"><rect x="2.5" y="2.5" width="21" height="15" rx="2.5" fill="#F1E7D3"/></pattern>
    <linearGradient id="d3riv" x1="0" x2="1"><stop offset="0" stop-color="#8FBFC4"/><stop offset="1" stop-color="#B6D8D5"/></linearGradient>
    <radialGradient id="d3lake"><stop offset="0" stop-color="#A9D3D2"/><stop offset="1" stop-color="#86B9BE"/></radialGradient></defs>
    <rect width="${BW}" height="${BH}" fill="url(#d3blk)"/>
    <g fill="#DCE8CF" opacity=".9"><ellipse cx="200" cy="300" rx="70" ry="38"/><ellipse cx="460" cy="320" rx="60" ry="30"/><ellipse cx="300" cy="60" rx="46" ry="24"/></g>
    <path d="${d(RIVER)}" fill="none" stroke="url(#d3riv)" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="${d(RIVER)}" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1.4" stroke-dasharray="5 9"/>
    <ellipse cx="438" cy="104" rx="30" ry="14" fill="url(#d3lake)" transform="rotate(-8 438 104)"/>
    <g fill="none" stroke="#E2D3B4" stroke-width="10" stroke-linecap="round" stroke-linejoin="round">${ROADS.map(road).join('')}</g>
    <g fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">${ROADS.map(road).join('')}</g>
    <g stroke="#8E8576" stroke-width="1.6"><path d="M 330 228 L 580 228"/><path d="M 330 235 L 580 235"/></g>
    <g stroke="#B5A88F" stroke-width="1.2">${Array.from({ length: 32 }, (_, i) => `<path d="M ${332 + i * 8} 225 L ${332 + i * 8} 238"/>`).join('')}</g>
    <g font-family="Inter, Arial, sans-serif" font-size="8.5" letter-spacing="2" fill="#9C8B6A">
      <text transform="translate(205 236) rotate(-27)">INDORE ROAD</text>
      <text transform="translate(150 232) rotate(-58)">RING ROAD</text></g>
    <text transform="translate(170 178) rotate(-21)" font-family="Georgia, serif" font-style="italic" font-size="15" fill="#4E7E86">Shipra river</text>
    <text x="438" y="128" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-size="11" fill="#4E7E86">Rudra Sagar</text>
    ${traced ? '' : `<circle cx="${P.temple[0]}" cy="${P.temple[1]}" r="210" fill="rgba(201,160,69,.07)" stroke="#C9A045" stroke-width="1.6" stroke-dasharray="6 7"/><text x="${P.temple[0] - 150}" y="${P.temple[1] + 175}" font-family="Inter, Arial" font-size="9" letter-spacing="1.5" fill="#8C6512">2 KM AROUND THE TEMPLE</text>`}
    <g transform="translate(${ctx} ${cty})"><circle r="17" fill="#fff" stroke="#C9A045"/><circle r="12.5" fill="none" stroke="#EAD9B2"/><path d="M 12 0 L -3 5 L 0 0 L -3 -5 Z" fill="#B88A2C"/><text x="21" y="3.5" font-family="Inter, Arial" font-size="9" font-weight="700" fill="#8C6512">N</text></g>
    <text x="${BW - 14}" y="${BH - 10}" text-anchor="end" font-family="Inter, Arial, sans-serif" font-size="8.5" fill="#A08D68">${traced ? 'Roads traced from Google Maps · simplified' : 'Simplified drawing'}</text>
  </svg>`;
  [[P.villa, 118, 70], [P.temple, 112, 84], [P.station, 170, 44]].forEach(([p, w, dd]) => {
    const s = el('div', 'shadow'); s.style.cssText = `left:${p[0] - w / 2 + 12}px;top:${p[1] - dd / 2 + 10}px;width:${w}px;height:${dd}px`; top.appendChild(s);
  });

  const layer = () => { const l = el('div', 'ly'); root.appendChild(l); return l; };
  const Lroute = layer(), Lmodels = layer(), Llabels = layer();

  // Routes: gold to Mahakal, terracotta to the station
  const routeSVG = (dd, color, cls) => `<path class="rt rt--glow" d="${dd}" style="stroke:${color}"/><path class="rt rt--case" d="${dd}"/><path class="rt rt--line ${cls || ''}" d="${dd}" style="stroke:${color}"/>${reduce ? '' : `<path class="rt rt--flow" d="${dd}"/>`}`;
  const dot = (pt, c, r) => `<circle cx="${G(pt)[0]}" cy="${G(pt)[1]}" r="${r || 5}" fill="${c}" stroke="#fff" stroke-width="2"/>`;
  Lroute.innerHTML = `<svg viewBox="0 0 ${BW} ${BH}" width="${BW}" height="${BH}" style="position:absolute;inset:0;overflow:visible">
    ${traced ? routeSVG(ROUTE_S, '#B5532A') + routeSVG(ROUTE_T, '#B88A2C', 'rt--car') : routeSVG(ROUTE_TS, '#B88A2C', 'rt--car')}
    ${dot([798, 112], '#B88A2C')}${dot([938, 154], '#B5532A')}${traced ? dot(trunk[0], '#1F4D3A', 6) : ''}</svg>`;
  const carPath = Lroute.querySelector('.rt--car');

  // ----- Villa: white, premium (owner: both AP Suite and Rudrangan are white villas). Rudrangan G+2, AP Suite G+1. -----
  const V = el('div', 'p3'); V.style.cssText = `left:${P.villa[0] - 60}px;top:${P.villa[1] - 44}px;width:120px;height:88px;transform:scale3d(.84,.84,.84)`;
  const white = { top: '#FFFFFF', front: 'linear-gradient(#FFFFFF,#EDEFEE)', side: 'linear-gradient(90deg,#E6E8E6,#D2D6D3)' };
  const slab = { top: '#FBFAF7', front: 'linear-gradient(#FFFFFF 0 62%,#D9B865 62% 78%,#F4F2EC 78%)', side: '#D9D6CE' };
  const glass = n => '<div class="win win--glass">' + '<i></i>'.repeat(n) + '</div>';
  const FL = isRud ? 3 : 2, FH = 30;
  // lawn, marble forecourt and steps
  V.appendChild(box(-26, -10, 172, 120, 2, { top: 'radial-gradient(circle at 40% 40%,#A9CC93,#8DB57A)', front: '#7EA56C', side: '#7EA56C' }));
  V.appendChild(box(-8, 86, 136, 22, 2.5, { top: 'linear-gradient(135deg,#F7F5F0,#E9E5DC)', front: '#D9D4C8', side: '#D9D4C8' }, { z: 2 }));
  V.appendChild(box(46, 100, 28, 10, 4, { top: '#F3F0E8', front: '#DCD6C9' }, { z: 2 }));
  // floors
  for (let i = 0; i < FL; i++) {
    const z = 2 + i * (FH + 3), inset = i === 0 ? 0 : 2;
    V.appendChild(box(inset, inset, 120 - inset * 2, 84 - inset, FH, white, { z, frontHTML: glass(i === 0 ? 3 : 4) }));
    V.appendChild(box(-5, -5, 130, 96 - inset, 3, slab, { z: z + FH }));                 // projecting slab with brass band
    if (i > 0) V.appendChild(box(-3, 88 - inset, 126, 2, 9, { front: 'transparent', top: '#E3E5E4', side: 'rgba(255,255,255,.5)' }, { z: z + 0.5, frontHTML: '<div class="rail-glass rail-glass--w"></div>' }));
  }
  const roofZ = 2 + FL * (FH + 3);
  // entrance canopy + door glow on the ground floor
  V.appendChild(box(40, 84, 40, 14, 2.5, slab, { z: 24 }));
  V.appendChild(box(50, 83.5, 20, 1, 20, { front: 'linear-gradient(#F6D79A,#D9A84B)' }, { z: 2 }));
  // vertical white fins at the corners (modern look)
  [[-5, 84], [119, 84]].forEach(([x, y]) => V.appendChild(box(x, y, 6, 6, roofZ - 2, white, { z: 2 })));
  // roof terrace: white parapet, deck, brass pergola
  V.appendChild(box(0, 0, 120, 86, 2, { top: 'repeating-linear-gradient(90deg,#E9DCC2 0 6px,#E0D0B2 6px 7px)', front: '#F4F2EC' }, { z: roofZ }));
  [[0, 0, 120, 3], [0, 83, 120, 3], [0, 0, 3, 86], [117, 0, 3, 86]].forEach(([x, y, w, d]) => V.appendChild(box(x, y, w, d, 8, white, { z: roofZ })));
  V.appendChild(box(58, 10, 46, 30, 18, { top: 'repeating-linear-gradient(90deg,#D4AE5A 0 3px,transparent 3px 9px)', front: 'transparent', side: 'transparent' }, { z: roofZ + 2, noBack: true }));
  [[58, 10], [100, 10], [58, 36], [100, 36]].forEach(([x, y]) => V.appendChild(box(x, y, 3, 3, 18, { front: '#C9A045', side: '#A8832F' }, { z: roofZ + 2 })));
  // white planters with clipped greens along the front
  [[-14, 92], [128, 92], [-14, 30], [128, 30]].forEach(([x, y]) => {
    V.appendChild(box(x, y, 10, 10, 7, white, { z: 2 }));
    V.appendChild(box(x + 1, y + 1, 8, 8, 9, { top: '#6FA163', front: 'linear-gradient(#7BAE6E,#5A8C50)', side: '#56864C' }, { z: 9, radius: '4px' }));
  });
  Lmodels.appendChild(V);

  // ----- Mahakal temple (plinth, mandapa, stepped shikhara, gold kalash, saffron flag) -----
  const T = el('div', 'p3'); T.style.cssText = `left:${P.temple[0] - 66}px;top:${P.temple[1] - 56}px;width:132px;height:112px;transform:scale3d(.8,.8,.8)`;
  T.appendChild(box(0, 0, 132, 112, 8, { top: '#EFE4CD', front: 'linear-gradient(#E3D3B2,#CDB78E)', side: '#C9B28A' }));
  T.appendChild(box(12, 10, 108, 92, 8, { top: '#F4EAD5', front: 'linear-gradient(#EADBBB,#D5C09A)', side: '#CFB993' }, { z: 8 }));
  T.appendChild(box(40, 66, 52, 30, 24, { top: '#E8D2A2', front: '#F2E4C7', side: '#DCC79D' }, { z: 16, frontHTML: '<div class="pillars"><i></i><i></i><i></i><i></i><i></i></div>' }));
  T.appendChild(box(38, 64, 56, 34, 4, { top: '#D8B470', front: '#C9A045', side: '#B88A2C' }, { z: 40 }));
  T.appendChild(box(46, 70, 40, 22, 8, { top: '#E6CB8E', front: '#D9B97A', side: '#C9A45E' }, { z: 44 }));
  T.appendChild(box(36, 22, 60, 50, 30, { top: '#EBD9B3', front: 'linear-gradient(#F1E2C2,#DCC59A)', side: 'linear-gradient(90deg,#D8BF92,#C6AA79)' }, { z: 16 }));
  let z = 46;
  for (let i = 0; i < 8; i++) {
    const s = 58 - i * 6.2, hh = 9 - i * 0.35, c = i % 2 ? ['#EAD3A2', '#D9B97A', '#C9A45E'] : ['#F3E4C4', '#E6CFA0', '#D3B686'];
    T.appendChild(box(66 - s / 2, 47 - s / 2, s, s, hh, { top: c[0], front: c[1], side: c[2] }, { z, radius: i > 5 ? '3px' : '1px' }));
    z += hh;
  }
  T.appendChild(box(57, 38, 18, 18, 5, { top: '#E8C46A', front: '#C9962E', side: '#B07F22' }, { z, radius: '50%' }));
  Lmodels.appendChild(T);
  const tz = z * 0.8;

  // ----- Ujjain Junction (station hall, clock tower, platform canopy) -----
  const S = el('div', 'p3'); S.style.cssText = `left:${P.station[0] - 95}px;top:${P.station[1] - 40}px;width:190px;height:80px;transform:scale3d(.8,.8,.8)`;
  S.appendChild(box(20, 0, 150, 40, 26, { top: '#E9DCC0', front: 'linear-gradient(#F4E8CF 0 58%,#8E2F22 58% 66%,#F4E8CF 66%)', side: '#D9C7A2' }, { frontHTML: '<div class="arches"><i></i><i></i><i></i><i></i><i></i><i></i></div>' }));
  S.appendChild(box(16, -4, 158, 48, 3, { top: '#8E2F22', front: '#7A2A1E', side: '#6A241A' }, { z: 26 }));
  S.appendChild(box(83, 6, 24, 24, 54, { top: '#8E2F22', front: 'linear-gradient(#F4E8CF,#E3D2AE)', side: '#D9C7A2' }, { frontHTML: '<div class="clock"></div>' }));
  S.appendChild(box(80, 3, 30, 30, 4, { top: '#C9A045', front: '#9E7526' }, { z: 54 }));
  S.appendChild(box(0, 50, 190, 16, 4, { top: '#DCCFB6', front: '#BBAA88', side: '#BBAA88' }));
  for (let i = 0; i < 6; i++) S.appendChild(box(10 + i * 34, 56, 3, 3, 18, { front: '#5E5A52' }, { z: 4 }));
  S.appendChild(box(2, 50, 186, 18, 2.5, { top: 'linear-gradient(#2F6B57,#1F4D3A)', front: '#173B2C', side: '#173B2C' }, { z: 22 }));
  Lmodels.appendChild(S);

  const train = el('div', 'p3'); train.style.cssText = 'left:0;top:226px;width:0;height:0';
  for (let i = 0; i < 4; i++) {
    const eng = i === 0;
    train.appendChild(box(i * 31, 0, 29, 11, 11, { top: eng ? '#1F4D3A' : '#2A3A6B', front: eng ? 'linear-gradient(#2F6B57,#1F4D3A)' : 'linear-gradient(#F2E6CF 0 45%,#2A3A6B 45%)', side: '#24335E' }));
  }
  Lmodels.appendChild(train);

  const car = el('div', 'p3'); car.style.cssText = 'left:0;top:0;width:0;height:0';
  car.appendChild(box(-7, -4, 14, 8, 5, { top: '#FFFFFF', front: '#F2ECDF', side: '#DCD4C3' }, { z: 1 }));
  car.appendChild(box(-4, -3.5, 7, 7, 3.5, { top: '#1F4D3A', front: '#2F6B57', side: '#1F4D3A' }, { z: 6 }));
  Lmodels.appendChild(car);

  // billboards (always face the camera); each needs a real size or Chrome drops it in 3D
  const bbs = [];
  const OFF = { tag: '-50%,-100%', kalash: '-50%,-100%', flag: '-1px,-100%', diya: '-50%,-50%' };
  const bb = (cls, html, x, y, zz, layerEl) => { const e = el('div', 'bb'); e.appendChild(el('div', cls, html)); layerEl.appendChild(e); bbs.push({ e, x, y, z: zz, off: OFF[cls] }); return e; };
  const [tx, ty] = P.temple;
  [[-40, -32], [40, -32], [-40, 34], [40, 34]].forEach(([dx, dy]) => bb('diya', '', tx + dx, ty + dy, 8, Lmodels));
  bb('kalash', '', tx, ty - 7, tz + 4, Lmodels);
  bb('flag', '', tx + 2, ty - 7, tz + 14, Lmodels);
  const tag = (name, sub) => `<div class="tag__card"><div class="tag__name">${name}</div><div class="tag__sub">${sub}</div></div><div class="tag__stem"></div>`;
  bb('tag', tag(villaName, 'Your stay'), P.villa[0], P.villa[1] - 8, 104, Llabels);
  bb('tag', tag('Mahakaleshwar', `<b>${FACTS.mahakal.pre} ${FACTS.mahakal.km} km</b> · Jyotirlinga`), tx, ty - 6, tz + 34, Llabels);
  bb('tag', tag('Ujjain Junction', `<b>${FACTS.station.pre} ${FACTS.station.km} km</b> · Station`), P.station[0], P.station[1] - 12, 60, Llabels);
  bbs[bbs.length - 1].off = '-112%,-20%';  // sit beside the station so it doesn't cover the temple

  // ---------- written part (3D cards on wide screens, flat cards on phones) ----------
  const panelHTML = [
    `<div class="d3__eyebrow">From your door</div><div class="d3__title">${villaName} to Mahakal &amp; the station</div><p class="d3__muted">${traced ? 'Road route traced from Google Maps.' : 'The gold circle marks 2 km around the temple.'}</p>`,
    `<div class="d3__dist"><div><div class="d3__name">Mahakal temple</div><div class="d3__km"><em>${FACTS.mahakal.pre}</em>${FACTS.mahakal.km}<small>km</small></div><p class="d3__muted">${FACTS.mahakal.meta}</p></div><div><div class="d3__name">Ujjain Junction</div><div class="d3__km"><em>${FACTS.station.pre}</em>${FACTS.station.km}<small>km</small></div><p class="d3__muted">${FACTS.station.meta}</p></div></div>`,
    `<div class="d3__eyebrow">Location advantages</div><ul class="d3__list">${FACTS.advantages.map(a => `<li>${a}</li>`).join('')}</ul>`,
    `<div class="d3__eyebrow">Amenities in every stay</div><div class="d3__chips">${FACTS.amenities.map(a => `<span>${a}</span>`).join('')}</div>`
  ];
  const panels3d = el('div', 'p3 d3__panels3d'); panels3d.style.cssText = 'left:0;top:0;width:0;height:0'; root.appendChild(panels3d);
  const PX = BW + 34, PW = 282;
  const pEls = panelHTML.map(h => { const p = el('div', 'd3__panel', h); p.style.left = PX + 'px'; panels3d.appendChild(p); return p; });
  let plate = null, panelsH = BH;

  const flat = el('div', 'd3__flat'); panelHTML.forEach(h => flat.appendChild(el('div', 'd3__panel', h)));
  const bar = el('div', 'd3__bar');
  const btn = el('button', 'd3__btn', 'Put it back together'); btn.type = 'button';
  bar.appendChild(btn); bar.appendChild(el('span', 'd3__hint', 'Drag to turn the map.'));
  fig.appendChild(bar);
  fig.appendChild(el('p', 'd3__note', traced ? 'Road shapes follow Google Maps; the drawing is simplified.' : 'The drawing is simplified.'));
  fig.appendChild(flat);

  // ---------- mount: inside the Location section ----------
  const loc = [...document.querySelectorAll('.vp-block h2')].find(hh => /^\s*location\s*$/i.test(hh.textContent));
  const host = loc ? loc.parentElement : document.querySelector('.vp-main');
  if (!host) return;
  host.appendChild(fig);

  // stack the 3D cards by their real heights, centred on the board
  function stackPanels() {
    const hs = pEls.map(p => p.offsetHeight), gap = 14;
    if (!hs[0]) return;
    panelsH = hs.reduce((a, b) => a + b, 0) + gap * (hs.length - 1);
    let y = (BH - panelsH) / 2;
    pEls.forEach((p, i) => { p.style.top = y + 'px'; y += hs[i] + gap; });
    if (plate) plate.remove();
    plate = box(PX - 12, (BH - panelsH) / 2 - 12, PW + 24, panelsH + 24, 10, { top: 'linear-gradient(160deg,#F6EEDC,#EEE2C8)', front: 'linear-gradient(#F3DFA8,#C99A3E 55%,#9E7526)', side: 'linear-gradient(90deg,#E8CD8A,#B88A2C)' });
    panels3d.insertBefore(plate, panels3d.firstChild);
  }

  // ---------- state + render ----------
  let compact = false, W = 0;
  const cur = { rx: 50, rz: -14, ex: reduce ? 1 : 0 }, tgt = { rx: 50, rz: -14, ex: 1 };
  let dragging = false, lastX = 0, lastY = 0, lastDrag = -1e9, visible = false, raf = 0, t0 = performance.now(), introDone = reduce;

  function layout() { W = stage.clientWidth; const was = compact; compact = W < 640; fig.classList.toggle('d3--compact', compact); }
  const ro = 'ResizeObserver' in window ? new ResizeObserver(() => { layout(); draw(performance.now()); }) : null;
  if (ro) ro.observe(stage); else addEventListener('resize', layout);
  layout();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => draw(performance.now()));

  const carLen = carPath.getTotalLength();
  function draw(now) {
    const H = stage.clientHeight;
    const contentW = BW;
    const sc = Math.min(W / 660, H / 560);
    root.style.transform = `translateY(${(H * 0.08).toFixed(1)}px) scale(${sc.toFixed(4)}) rotateX(${cur.rx}deg) rotateZ(${cur.rz}deg) translate(${-contentW / 2}px,${-BH / 2}px)`;
    const e = cur.ex;
    Lroute.style.transform = `translateZ(${SLAB + 1 + e * 24}px)`;
    Lmodels.style.transform = `translateZ(${SLAB + e * 50}px)`;
    Llabels.style.transform = `translateZ(${SLAB + e * 80}px)`;
    pEls.forEach((p, i) => { p.style.transform = `translateZ(${12 + e * (22 + i * 26)}px) rotateZ(${e * (i % 2 ? 1 : -1)}deg)`; });
    const counter = `rotateZ(${-cur.rz}deg) rotateX(${-cur.rx}deg)`;
    for (const b of bbs) b.e.style.transform = `translate3d(${b.x}px,${b.y}px,${b.z}px) ${counter} translate(${b.off})`;
    const t = reduce ? 0.3 : ((now - t0) / (traced ? 11000 : 8000)) % 1;
    const k = t < 0.5 ? t * 2 : 2 - t * 2;
    const at = carLen * (0.03 + k * 0.94);
    const p = carPath.getPointAtLength(at), q = carPath.getPointAtLength(Math.min(carLen, at + 1));
    const ang = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI + (t < 0.5 ? 0 : 180);
    car.style.transform = `translate3d(${p.x}px,${p.y}px,0) rotateZ(${ang}deg)`;
    const tt = reduce ? 0.5 : ((now - t0) / 7000) % 1;
    train.style.transform = `translate3d(${330 + tt * 250 - 124}px,0,0)`;
    train.style.opacity = reduce ? 1 : Math.min(1, Math.min(tt, 1 - tt) * 8);
  }

  function frame(now) {
    raf = 0;
    if (!dragging && !reduce && now - lastDrag > 2500) tgt.rz = -14 + Math.sin((now - t0) / 3200) * 6;
    const f = reduce ? 1 : 0.085;
    cur.rx += (tgt.rx - cur.rx) * f; cur.rz += (tgt.rz - cur.rz) * f; cur.ex += (tgt.ex - cur.ex) * (reduce ? 1 : 0.05);
    draw(now);
    if (visible && !reduce) raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

  new IntersectionObserver(es => es.forEach(en => {
    visible = en.isIntersecting;
    if (visible && !introDone) { introDone = true; cur.ex = 0; tgt.ex = 1; }
    if (visible) kick();
  }), { threshold: 0.15 }).observe(stage);

  btn.addEventListener('click', () => {
    tgt.ex = tgt.ex > 0.5 ? 0 : 1;
    btn.textContent = tgt.ex > 0.5 ? 'Put it back together' : 'Pull it apart';
    if (reduce) { cur.ex = tgt.ex; draw(performance.now()); } else kick();
  });

  stage.addEventListener('pointerdown', ev => { dragging = true; lastX = ev.clientX; lastY = ev.clientY; stage.setPointerCapture && stage.setPointerCapture(ev.pointerId); });
  stage.addEventListener('pointermove', ev => {
    if (!dragging) return;
    const dx = ev.clientX - lastX, dy = ev.clientY - lastY; lastX = ev.clientX; lastY = ev.clientY;
    tgt.rz += dx * 0.35; tgt.rx = Math.max(24, Math.min(72, tgt.rx - dy * 0.25)); lastDrag = performance.now();
    if (reduce) { cur.rz = tgt.rz; cur.rx = tgt.rx; draw(performance.now()); } else kick();
  });
  const end = () => { dragging = false; lastDrag = performance.now(); };
  stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end); stage.addEventListener('lostpointercapture', end);

  draw(performance.now());
})();
