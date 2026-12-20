/* Distance-to-Mahakal "exploded view" (AP Suite + Rudrangan Suites pages).
   Loaded lazily by main.js when the page's Location section comes near the screen.
   Pure CSS 3D (no WebGL, no libraries). Drag to turn; the layers pull apart and back.
   Distances come only from content/business-facts.json -> shared_facts
   (Mahakaleshwar: within 2 km, about 6 min by car or 12 min on foot; Ujjain Junction: about 3 km).
   The scene is an illustration, not to scale, and says so. */
(function () {
  if (window.__d3dist) return; window.__d3dist = true;

  const FACTS = {
    mahakal: { name: 'Mahakaleshwar Jyotirlinga', pre: 'within', km: '2', meta: 'About 6 min by car · 12 min on foot' },
    station: { name: 'Ujjain Junction', pre: 'about', km: '3', meta: 'Railway station' },
    shuttle: 'Free Mahakal shuttle for in-house guests, up to 5 per trip'
  };

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const h1 = document.querySelector('.vp-hero h1');
  const villaName = h1 ? h1.textContent.trim() : 'Your villa';

  // ---------- styles ----------
  const css = `
.d3{margin:26px 0 6px;position:relative}
.d3__stage{position:relative;width:100%;aspect-ratio:16/10.2;border-radius:var(--r-md,22px);overflow:hidden;
  background:radial-gradient(120% 90% at 50% 18%,#2a6049 0%,#1F4D3A 42%,#12301F 100%);
  box-shadow:0 30px 80px rgba(18,48,31,.28), inset 0 0 0 1px rgba(220,190,123,.22);
  perspective:1500px;perspective-origin:50% 38%;touch-action:pan-y;user-select:none;-webkit-user-select:none}
.d3__stage::before{content:"";position:absolute;inset:0;pointer-events:none;
  background:radial-gradient(60% 40% at 50% 0%,rgba(220,190,123,.20),transparent 70%),
  repeating-linear-gradient(90deg,rgba(255,255,255,.025) 0 1px,transparent 1px 64px),
  repeating-linear-gradient(0deg,rgba(255,255,255,.025) 0 1px,transparent 1px 64px)}
.d3__world{position:absolute;left:50%;top:56%;width:0;height:0;transform-style:preserve-3d}
.d3 .p3,.d3 .b,.d3 .ly{position:absolute;transform-style:preserve-3d}
.d3 .f{position:absolute;backface-visibility:visible}
.d3__board-top{position:absolute;inset:0;border-radius:6px;overflow:hidden;background:#F6EFE1}
.d3__board-top svg{position:absolute;inset:0;width:100%;height:100%}
.d3 .ly{left:0;top:0;width:580px;height:400px;pointer-events:none}
.d3 .route{fill:none;stroke-linecap:round}
.d3 .route--glow{stroke:rgba(184,138,44,.28);stroke-width:9}
.d3 .route--line{stroke:#B88A2C;stroke-width:3;stroke-dasharray:2 9;animation:d3dash 1.6s linear infinite}
.d3 .route--rail{stroke:#B5532A}
@keyframes d3dash{to{stroke-dashoffset:-22}}
.d3 .bb{position:absolute;left:0;top:0;width:max-content;transform-origin:0 0;white-space:nowrap;pointer-events:none}
.d3 .tag{display:flex;flex-direction:column;align-items:center}
.d3 .tag__card{background:rgba(255,255,255,.96);border:1px solid rgba(184,138,44,.45);border-radius:10px;padding:5px 11px 6px;
  box-shadow:0 10px 26px rgba(18,48,31,.25);text-align:center}
.d3 .tag__name{font-family:'Cormorant Garamond','Cormorant Fallback',Georgia,serif;font-style:italic;font-weight:600;font-size:17px;color:#1F4D3A;line-height:1.1}
.d3 .tag__sub{font:600 9px/1.3 Inter,'Inter Fallback',sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#8C6512}
.d3 .tag__stem{width:1px;height:26px;background:linear-gradient(#B88A2C,rgba(184,138,44,0))}
.d3 .pill{background:#1F4D3A;color:#fff;border:1px solid #DCBE7B;border-radius:999px;padding:3px 10px;
  font:600 11px/1.4 Inter,'Inter Fallback',sans-serif;letter-spacing:.02em;box-shadow:0 6px 16px rgba(18,48,31,.35)}
.d3 .pill b{color:#DCBE7B;font-weight:700}
.d3 .win{position:absolute;display:flex;justify-content:space-evenly;align-items:center;inset:18% 6% 26%}
.d3 .win i{display:block;height:100%;width:13%;border-radius:2px;background:linear-gradient(#FFE3A3,#F3B856);box-shadow:0 0 8px rgba(255,196,90,.85);animation:d3glow 4s ease-in-out infinite}
.d3 .win i:nth-child(2n){animation-delay:-1.3s}.d3 .win i:nth-child(3n){animation-delay:-2.6s;opacity:.85}
@keyframes d3glow{50%{filter:brightness(1.18)}}
.d3 .rail-glass{position:absolute;inset:0;background:linear-gradient(rgba(220,190,123,.55),rgba(220,190,123,.15));border-top:2px solid #C9A045}
.d3 .arches{position:absolute;inset:30% 5% 0;display:flex;justify-content:space-evenly;align-items:flex-end}
.d3 .arches i{display:block;width:9%;height:78%;border-radius:40px 40px 0 0;background:#7A2A1E;box-shadow:inset 0 0 0 2px #E7C58C}
.d3 .clock{position:absolute;left:50%;top:14%;width:15px;height:15px;margin-left:-7.5px;border-radius:50%;background:#FFF8E8;box-shadow:0 0 0 2px #8C6512}
.d3 .clock::after{content:"";position:absolute;left:7px;top:2px;width:1px;height:6px;background:#1A1A1A;transform-origin:50% 100%;animation:d3tick 12s steps(12) infinite}
@keyframes d3tick{to{transform:rotate(360deg)}}
.d3 .pillars{position:absolute;inset:8% 4% 0;display:flex;justify-content:space-between}
.d3 .pillars i{display:block;width:12%;background:linear-gradient(90deg,#E9D6AE,#F8EBD0,#D9BF8C)}
.d3 .kalash{width:12px;height:16px;border-radius:50% 50% 45% 45%;background:radial-gradient(circle at 35% 35%,#FFE9A8,#C9962E 60%,#8C6512);box-shadow:0 0 14px rgba(255,200,90,.9)}
.d3 .flag{position:relative;width:30px;height:40px}
.d3 .flag::before{content:"";position:absolute;left:0;top:0;width:2px;height:100%;background:#6B4A12}
.d3 .flag::after{content:"";position:absolute;left:2px;top:0;width:26px;height:16px;background:linear-gradient(90deg,#E2701C,#F2A23C);
  clip-path:polygon(0 0,100% 50%,0 100%);transform-origin:0 50%;animation:d3flag 1.4s ease-in-out infinite}
@keyframes d3flag{50%{transform:skewY(-9deg) scaleX(.9)}}
.d3 .diya{width:6px;height:6px;border-radius:50%;background:#FFD27A;box-shadow:0 0 10px 3px rgba(255,180,70,.8);animation:d3glow 2.2s ease-in-out infinite}
.d3 .shadow{position:absolute;border-radius:50%;background:rgba(31,40,30,.22);filter:blur(6px)}
.d3__panel{position:absolute;width:262px;border-radius:16px;background:#fff;border:1px solid rgba(184,138,44,.35);
  box-shadow:0 18px 40px rgba(18,48,31,.28);padding:14px 16px;font-family:Inter,'Inter Fallback',sans-serif;color:#1A1A1A}
.d3__eyebrow{font:600 9.5px/1.3 Inter,'Inter Fallback',sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#8C6512}
.d3__title{font-family:'Cormorant Garamond','Cormorant Fallback',Georgia,serif;font-style:italic;font-weight:600;font-size:23px;line-height:1.1;color:#1F4D3A;margin:4px 0 4px}
.d3__muted{font-size:11.5px;line-height:1.45;color:#5C5C5C;margin:0}
.d3__row{display:flex;gap:11px;align-items:flex-start}
.d3__mark{flex:none;width:24px;height:24px;border-radius:50%;display:grid;place-items:center;font:700 11px/1 Inter,sans-serif;color:#fff;background:#B88A2C;box-shadow:0 0 0 3px rgba(184,138,44,.2)}
.d3__mark--b{background:#B5532A;box-shadow:0 0 0 3px rgba(181,83,42,.2)}
.d3__mark--c{background:#1F4D3A;box-shadow:0 0 0 3px rgba(31,77,58,.18)}
.d3__name{font-family:'Cormorant Garamond','Cormorant Fallback',Georgia,serif;font-style:italic;font-weight:600;font-size:18px;line-height:1.15;color:#1F4D3A}
.d3__km{font-family:'Cormorant Garamond','Cormorant Fallback',Georgia,serif;font-weight:600;font-size:34px;line-height:1;color:#1A1A1A;margin:4px 0 3px}
.d3__km small{font:500 11px/1 Inter,'Inter Fallback',sans-serif;color:#5C5C5C;margin-left:3px;letter-spacing:.02em}
.d3__km em{font:500 11px/1 Inter,'Inter Fallback',sans-serif;font-style:normal;color:#8C6512;margin-right:5px;letter-spacing:.06em;text-transform:uppercase}
.d3__bar{display:flex;align-items:center;gap:14px;justify-content:center;margin-top:14px;flex-wrap:wrap}
.d3__btn{background:#1F4D3A;color:#fff;border-radius:999px;padding:11px 22px;font:600 13.5px/1 Inter,'Inter Fallback',sans-serif;letter-spacing:.02em;
  box-shadow:0 10px 24px rgba(31,77,58,.28);transition:transform .3s var(--ease,ease),background .3s}
.d3__btn:hover{background:#12301F;transform:translateY(-2px)}
.d3__btn:focus-visible{outline:2px solid #B88A2C;outline-offset:3px}
.d3__hint{font-size:13px;color:#5C5C5C}
.d3__flat{display:none;gap:10px;margin-top:14px}
.d3__flat .d3__panel{position:static;width:auto;box-shadow:0 8px 22px rgba(18,48,31,.08)}
.d3__note{font-size:11.5px;color:#5C5C5C;text-align:center;margin-top:8px}
.d3--compact .d3__stage{aspect-ratio:1/0.95}
.d3--compact .d3__panels3d{display:none}
.d3--compact .d3__flat{display:grid}
@media (min-width:480px){.d3--compact .d3__flat{grid-template-columns:1fr 1fr}.d3--compact .d3__flat .d3__panel:first-child,.d3--compact .d3__flat .d3__panel:last-child{grid-column:1/-1}}
`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  // ---------- helpers ----------
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const px = n => n + 'px';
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

  // ---------- layout (board coordinates, 580 x 400) ----------
  const BW = 580, BH = 400, SLAB = 16;
  const P = { villa: [292, 300], temple: [148, 128], station: [452, 112] };
  const ROUTE_T = 'M 292 286 C 262 236, 214 196, 166 160';
  const ROUTE_S = 'M 304 286 C 338 232, 392 192, 438 150';

  // ---------- markup ----------
  const fig = el('figure', 'd3');
  fig.setAttribute('aria-label', `Illustrated map: ${villaName} is within 2 km of Mahakaleshwar Jyotirlinga and about 3 km from Ujjain Junction railway station`);
  const stage = el('div', 'd3__stage'); stage.setAttribute('aria-hidden', 'true');
  const world = el('div', 'd3__world');
  stage.appendChild(world); fig.appendChild(stage);

  // root that we transform (centred on the board + panels)
  const root = el('div', 'p3'); root.style.cssText = 'left:0;top:0;width:0;height:0'; world.appendChild(root);

  // Board slab
  const board = box(0, 0, BW, BH, SLAB, { top: '#F6EFE1', front: 'linear-gradient(#EADFC9,#D8C8A8)', side: 'linear-gradient(90deg,#E2D4B8,#CDBB98)', back: '#D8C8A8' }, { radius: '0' });
  root.appendChild(board);
  const top = board.querySelector('.ft'); top.classList.add('d3__board-top');
  top.innerHTML = `<svg viewBox="0 0 ${BW} ${BH}" preserveAspectRatio="none" aria-hidden="true">
    <defs><pattern id="d3blk" width="38" height="30" patternUnits="userSpaceOnUse"><rect x="3" y="3" width="32" height="24" rx="3" fill="#EFE5D2"/></pattern>
    <linearGradient id="d3riv" x1="0" x2="1"><stop offset="0" stop-color="#9CC3C9"/><stop offset="1" stop-color="#B9D7D6"/></linearGradient></defs>
    <rect width="${BW}" height="${BH}" fill="url(#d3blk)"/>
    <path d="M -10 70 C 40 60, 70 120, 52 190 S 60 330, 20 420" fill="none" stroke="url(#d3riv)" stroke-width="30" stroke-linecap="round"/>
    <path d="M -10 70 C 40 60, 70 120, 52 190 S 60 330, 20 420" fill="none" stroke="#FFFFFF" stroke-opacity=".35" stroke-width="2" stroke-dasharray="6 10"/>
    <g fill="none" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round" opacity=".95">
      <path d="M 100 380 C 180 330, 250 320, 300 330 S 470 360, 590 330"/><path d="M 296 410 L 300 330 L 310 240 C 316 200, 330 170, 350 150"/>
      <path d="M 60 160 C 140 150, 260 120, 360 130 S 520 160, 590 150"/><path d="M 190 40 C 200 120, 230 200, 300 240"/></g>
    <g fill="none" stroke="#E4D6BB" stroke-width="1.2"><path d="M 100 380 C 180 330, 250 320, 300 330 S 470 360, 590 330"/><path d="M 60 160 C 140 150, 260 120, 360 130 S 520 160, 590 150"/></g>
    <g stroke="#8E8576" stroke-width="2"><path d="M 340 186 L 590 186"/><path d="M 340 194 L 590 194"/></g>
    <g stroke="#B5A88F" stroke-width="1.4">${Array.from({ length: 32 }, (_, i) => `<path d="M ${344 + i * 8} 183 L ${344 + i * 8} 197"/>`).join('')}</g>
    <text x="40" y="300" transform="rotate(-80 40 300)" font-family="Cormorant Garamond, Georgia, serif" font-style="italic" font-size="17" fill="#4E7E86">Shipra river</text>
    <text x="380" y="372" font-family="Inter, Arial, sans-serif" font-size="9" letter-spacing="2" fill="#9C8B6A">INDORE ROAD</text>
    <g transform="translate(540 50)"><circle r="16" fill="#fff" stroke="#DCBE7B"/><path d="M 0 -11 L 5 4 L 0 1 L -5 4 Z" fill="#B88A2C"/><text y="-19" text-anchor="middle" font-family="Inter, Arial" font-size="9" font-weight="700" fill="#8C6512">N</text></g>
    <text x="${BW - 14}" y="${BH - 12}" text-anchor="end" font-family="Inter, Arial, sans-serif" font-size="9" fill="#A08D68">Illustration · not to scale</text>
    <g fill="#B5532A" opacity=".55"><circle cx="128" cy="232" r="2"/><circle cx="210" cy="262" r="2"/></g>
  </svg>`;
  // shadows (stay on the board)
  [[P.villa, 120, 70], [P.temple, 120, 90], [P.station, 180, 46]].forEach(([p, w, d]) => {
    const s = el('div', 'shadow'); s.style.cssText = `left:${p[0] - w / 2 + 14}px;top:${p[1] - d / 2 + 12}px;width:${w}px;height:${d}px`; top.appendChild(s);
  });

  const layer = z => { const l = el('div', 'ly'); l.dataset.z = z; root.appendChild(l); return l; };
  const Lroute = layer(SLAB + 1), Lmodels = layer(SLAB), Llabels = layer(SLAB);

  // Routes
  Lroute.innerHTML = `<svg viewBox="0 0 ${BW} ${BH}" width="${BW}" height="${BH}" style="position:absolute;inset:0;overflow:visible">
    <path class="route route--glow" d="${ROUTE_T}"/><path class="route route--line" d="${ROUTE_T}"/>
    <path class="route route--glow" d="${ROUTE_S}" style="stroke:rgba(181,83,42,.22)"/><path class="route route--line route--rail" d="${ROUTE_S}"/>
    <circle cx="166" cy="160" r="5" fill="#B88A2C"/><circle cx="438" cy="150" r="5" fill="#B5532A"/><circle cx="298" cy="288" r="6" fill="#1F4D3A" stroke="#DCBE7B" stroke-width="2"/></svg>`;
  const pathT = Lroute.querySelectorAll('path')[1];

  // ----- Villa (modern multi-storey villa: balconies, terrace garden, warm windows) -----
  const V = el('div', 'p3'); V.style.cssText = `left:${P.villa[0] - 60}px;top:${P.villa[1] - 44}px;width:120px;height:88px;transform:scale3d(.86,.86,.86)`;
  const cream = { top: '#F3EBDD', front: 'linear-gradient(#F7F0E4,#E9DDC8)', side: 'linear-gradient(90deg,#DCCDB2,#CBB894)' };
  const stone = { top: '#E7DCC6', front: 'linear-gradient(#5B4A3A,#3E3228)', side: '#3A2F25' };
  V.appendChild(box(-26, -10, 172, 116, 2, { top: '#8DB27A', front: '#6E9460', side: '#6E9460' }));          // lawn
  V.appendChild(box(50, 92, 20, 14, 2.5, { top: '#E9DDC8', front: '#D5C6A8' }, { z: 2 }));                        // path
  V.appendChild(box(0, 0, 120, 88, 34, { top: '#E9DDC8', front: 'linear-gradient(#3F3A33,#2C2823)', side: '#2C2823' }, { z: 2, frontHTML: wins(5) })); // ground floor (dark stone)
  V.appendChild(box(-4, -4, 128, 96, 3, { top: '#F7F0E4', front: '#B88A2C', side: '#9E7526' }, { z: 36 }));     // gold slab line
  V.appendChild(box(0, 0, 120, 84, 30, cream, { z: 39, frontHTML: wins(4) }));                                    // first floor
  V.appendChild(box(-2, 84, 124, 16, 2.5, { top: '#EFE6D6', front: '#CFC2A6' }, { z: 39 }));                      // balcony slab
  V.appendChild(box(-2, 98, 124, 2, 10, { front: 'transparent', top: '#C9A045', side: 'rgba(220,190,123,.35)' }, { z: 41.5, frontHTML: '<div class="rail-glass"></div>' })); // glass rail
  V.appendChild(box(-4, -4, 128, 92, 3, { top: '#F7F0E4', front: '#B88A2C', side: '#9E7526' }, { z: 69 }));
  V.appendChild(box(0, 0, 120, 80, 28, cream, { z: 72, frontHTML: wins(4) }));                                   // second floor
  V.appendChild(box(-2, 80, 124, 14, 2.5, { top: '#EFE6D6', front: '#CFC2A6' }, { z: 72 }));
  V.appendChild(box(-2, 92, 124, 2, 10, { front: 'transparent', top: '#C9A045', side: 'rgba(220,190,123,.35)' }, { z: 74.5, frontHTML: '<div class="rail-glass"></div>' }));
  V.appendChild(box(-4, -4, 128, 88, 4, { top: '#9BBE86', front: '#B88A2C', side: '#9E7526' }, { z: 100 }));       // terrace garden roof
  [[8, 6], [8, 56], [96, 56]].forEach(([x, y]) => V.appendChild(box(x, y, 14, 14, 2, { top: '#C9A045', front: '#B88A2C' }, { z: 104 })));      // terrace seating
  V.appendChild(box(54, 8, 46, 28, 18, { top: 'repeating-linear-gradient(90deg,#C9A045 0 3px,transparent 3px 9px)', front: 'transparent', side: 'transparent' }, { z: 104, noBack: true })); // pergola
  // trees in the garden
  [[-14, 4], [-16, 70], [138, 70]].forEach(([x, y]) => {
    V.appendChild(box(x + 4, y + 4, 4, 4, 10, { front: '#6B4A2A' }, { z: 2 }));
    V.appendChild(box(x, y, 12, 12, 14, { top: '#5E8F55', front: 'linear-gradient(#6FA163,#4E7C47)', side: '#4A7543' }, { z: 12, radius: '4px' }));
  });
  Lmodels.appendChild(V);

  // ----- Mahakal temple (plinth, mandapa, stepped shikhara, gold kalash, saffron flag) -----
  const T = el('div', 'p3'); T.style.cssText = `left:${P.temple[0] - 66}px;top:${P.temple[1] - 56}px;width:132px;height:112px;transform:scale3d(.86,.86,.86)`;
  T.appendChild(box(0, 0, 132, 112, 8, { top: '#EFE4CD', front: 'linear-gradient(#E3D3B2,#CDB78E)', side: '#C9B28A' }));
  T.appendChild(box(12, 10, 108, 92, 8, { top: '#F4EAD5', front: 'linear-gradient(#EADBBB,#D5C09A)', side: '#CFB993' }, { z: 8 }));
  T.appendChild(box(40, 66, 52, 30, 24, { top: '#E8D2A2', front: '#F2E4C7', side: '#DCC79D' }, { z: 16, frontHTML: '<div class="pillars"><i></i><i></i><i></i><i></i><i></i></div>' })); // mandapa
  T.appendChild(box(38, 64, 56, 34, 4, { top: '#D8B470', front: '#C9A045', side: '#B88A2C' }, { z: 40 }));
  T.appendChild(box(46, 70, 40, 22, 8, { top: '#E6CB8E', front: '#D9B97A', side: '#C9A45E' }, { z: 44 }));
  T.appendChild(box(36, 22, 60, 50, 30, { top: '#EBD9B3', front: 'linear-gradient(#F1E2C2,#DCC59A)', side: 'linear-gradient(90deg,#D8BF92,#C6AA79)' }, { z: 16 })); // garbhagriha
  const tiers = 8; let z = 46;
  for (let i = 0; i < tiers; i++) {
    const s = 58 - i * 6.2, hh = 9 - i * 0.35, c = i % 2 ? ['#EAD3A2', '#D9B97A', '#C9A45E'] : ['#F3E4C4', '#E6CFA0', '#D3B686'];
    T.appendChild(box(66 - s / 2, 47 - s / 2, s, s, hh, { top: c[0], front: c[1], side: c[2] }, { z, radius: i > 5 ? '3px' : '1px' }));
    z += hh;
  }
  T.appendChild(box(57, 38, 18, 18, 5, { top: '#E8C46A', front: '#C9962E', side: '#B07F22' }, { z, radius: '50%' })); // amalaka
  Lmodels.appendChild(T);
  const tz = z * 0.86;

  // ----- Ujjain Junction (station hall, clock tower, platform canopy, train) -----
  const S = el('div', 'p3'); S.style.cssText = `left:${P.station[0] - 95}px;top:${P.station[1] - 40}px;width:190px;height:80px;transform:scale3d(.85,.85,.85)`;
  S.appendChild(box(20, 0, 150, 40, 26, { top: '#E9DCC0', front: 'linear-gradient(#F4E8CF 0 58%,#8E2F22 58% 66%,#F4E8CF 66%)', side: '#D9C7A2' }, { frontHTML: '<div class="arches"><i></i><i></i><i></i><i></i><i></i><i></i></div>' }));
  S.appendChild(box(16, -4, 158, 48, 3, { top: '#8E2F22', front: '#7A2A1E', side: '#6A241A' }, { z: 26 }));
  S.appendChild(box(83, 6, 24, 24, 54, { top: '#8E2F22', front: 'linear-gradient(#F4E8CF,#E3D2AE)', side: '#D9C7A2' }, { frontHTML: '<div class="clock"></div>' }));
  S.appendChild(box(80, 3, 30, 30, 4, { top: '#B88A2C', front: '#9E7526' }, { z: 54 }));
  S.appendChild(box(0, 50, 190, 16, 4, { top: '#DCCFB6', front: '#BBAA88', side: '#BBAA88' }));                   // platform
  for (let i = 0; i < 6; i++) S.appendChild(box(10 + i * 34, 56, 3, 3, 18, { front: '#5E5A52' }, { z: 4 }));
  S.appendChild(box(2, 50, 186, 18, 2.5, { top: 'linear-gradient(#2F6B57,#1F4D3A)', front: '#173B2C', side: '#173B2C' }, { z: 22 })); // canopy
  Lmodels.appendChild(S);

  // Train on the tracks (board y ~190)
  const train = el('div', 'p3'); train.style.cssText = 'left:0;top:183px;width:0;height:0';
  for (let i = 0; i < 4; i++) {
    const eng = i === 0;
    train.appendChild(box(i * 31, 0, 29, 12, 11, { top: eng ? '#1F4D3A' : '#2A3A6B', front: eng ? 'linear-gradient(#2F6B57,#1F4D3A)' : 'linear-gradient(#F2E6CF 0 45%,#2A3A6B 45%)', side: '#24335E' }, { z: 0 }));
  }
  Lmodels.appendChild(train);

  // Shuttle (small car on the villa -> temple route)
  const car = el('div', 'p3'); car.style.cssText = 'left:0;top:0;width:0;height:0';
  car.appendChild(box(-7, -4, 14, 8, 5, { top: '#FFFFFF', front: '#F2ECDF', side: '#DCD4C3' }, { z: 1 }));
  car.appendChild(box(-4, -3.5, 7, 7, 3.5, { top: '#2A3A6B', front: '#3E5191', side: '#2A3A6B' }, { z: 6 }));
  Lmodels.appendChild(car);

  // diyas around the temple
  const bbs = [];
  const OFF = { tag: '-50%,-100%', kalash: '-50%,-100%', flag: '-1px,-100%', pill: '-50%,-50%', diya: '-50%,-50%' };
  const bb = (cls, html, x, y, zz, layerEl) => { const e = el('div', 'bb'); const inner = el('div', cls, html); e.appendChild(inner); (layerEl || Llabels).appendChild(e); bbs.push({ e, x, y, z: zz, off: OFF[cls] }); return e; };
  [[86, 98], [210, 98], [86, 176], [210, 176]].forEach(([x, y]) => bb('diya', '', x, y, 9, Lmodels));
  bb('kalash', '', P.temple[0], P.temple[1] - 8, tz + 5, Lmodels);
  bb('flag', '', P.temple[0] + 2, P.temple[1] - 8, tz + 15, Lmodels);

  // labels
  const tag = (name, sub) => `<div class="tag__card"><div class="tag__name">${name}</div><div class="tag__sub">${sub}</div></div><div class="tag__stem"></div>`;
  bb('tag', tag(villaName, 'Your stay'), P.villa[0], P.villa[1] - 10, 108, Llabels);
  bb('tag', tag('Mahakaleshwar', 'Jyotirlinga'), P.temple[0], P.temple[1] - 8, tz + 30, Llabels);
  bb('tag', tag('Ujjain Junction', 'Railway station'), P.station[0], P.station[1] - 14, 62, Llabels);
  bb('pill', `<b>${FACTS.mahakal.pre} ${FACTS.mahakal.km} km</b> · ~6 min`, 214, 206, 26, Llabels);
  bb('pill', `<b>${FACTS.station.pre} ${FACTS.station.km} km</b>`, 380, 214, 26, Llabels);

  // ---------- info panels (3D on wide screens, flat cards on phones) ----------
  const panelHTML = [
    `<div class="d3__eyebrow">From your door</div><div class="d3__title">${villaName} to Mahakal &amp; the station</div><p class="d3__muted">How close you stay to the temple and the trains.</p>`,
    `<div class="d3__row"><span class="d3__mark">A</span><div><div class="d3__name">${FACTS.mahakal.name}</div><div class="d3__km"><em>${FACTS.mahakal.pre}</em>${FACTS.mahakal.km}<small>km</small></div><p class="d3__muted">${FACTS.mahakal.meta}</p></div></div>`,
    `<div class="d3__row"><span class="d3__mark d3__mark--b">B</span><div><div class="d3__name">${FACTS.station.name}</div><div class="d3__km"><em>${FACTS.station.pre}</em>${FACTS.station.km}<small>km</small></div><p class="d3__muted">${FACTS.station.meta}</p></div></div>`,
    `<div class="d3__row"><span class="d3__mark d3__mark--c">✦</span><div><div class="d3__name">Darshan, door to gate</div><p class="d3__muted">${FACTS.shuttle}.</p></div></div>`
  ];
  const panels3d = el('div', 'p3 d3__panels3d'); panels3d.style.cssText = 'left:0;top:0;width:0;height:0'; root.appendChild(panels3d);
  const PX = BW + 30, PY = [-34, 108, 220, 332];
  const pEls = panelHTML.map((h, i) => { const p = el('div', 'd3__panel', h); p.style.left = px(PX); p.style.top = px(PY[i]); panels3d.appendChild(p); return p; });
  // panel base plate (like the board, a slab under the cards)
  const plate = box(PX - 12, -46, 286, 482, 10, { top: '#EFE6D3', front: 'linear-gradient(#E4D7BC,#D2C19E)', side: '#CDBB98' });
  panels3d.insertBefore(plate, panels3d.firstChild);

  const flat = el('div', 'd3__flat'); panelHTML.forEach(h => flat.appendChild(el('div', 'd3__panel', h))); fig.appendChild(flat);

  const bar = el('div', 'd3__bar');
  const btn = el('button', 'd3__btn', 'Put it back together'); btn.type = 'button';
  bar.appendChild(btn); bar.appendChild(el('span', 'd3__hint', 'Drag to turn the map.'));
  fig.appendChild(bar);
  fig.appendChild(el('p', 'd3__note', 'The map drawing is an illustration, not to scale.'));

  // ---------- mount: inside the Location section ----------
  const loc = [...document.querySelectorAll('.vp-block h2')].find(h => /^\s*location\s*$/i.test(h.textContent));
  const host = loc ? loc.parentElement : document.querySelector('.vp-main');
  if (!host) return;
  host.appendChild(fig);

  // ---------- state + render ----------
  let compact = false, W = 0;
  const S0 = { rx: 50, rz: -16, ex: reduce ? 1 : 0 };
  const cur = { ...S0 }, tgt = { rx: 50, rz: -16, ex: 1 };
  let dragging = false, lastX = 0, lastY = 0, lastDrag = -1e9, visible = false, raf = 0, t0 = performance.now(), introDone = reduce;

  function layout() {
    W = stage.clientWidth;
    compact = W < 640;
    fig.classList.toggle('d3--compact', compact);
  }
  const ro = 'ResizeObserver' in window ? new ResizeObserver(() => { layout(); draw(performance.now()); }) : null;
  if (ro) ro.observe(stage); else addEventListener('resize', layout);
  layout();

  const pathLen = pathT.getTotalLength();
  function draw(now) {
    const H = stage.clientHeight;
    const contentW = compact ? BW : PX + 270, contentH = BH;
    const sc = compact ? Math.min(W / 630, H / 500) : Math.min(W / (contentW + 130), H / 540);
    root.style.transform = `scale(${sc.toFixed(4)}) rotateX(${cur.rx}deg) rotateZ(${cur.rz}deg) translate(${-contentW / 2}px,${-contentH / 2}px)`;
    const e = cur.ex;
    // exploded offsets
    Lroute.style.transform = `translateZ(${SLAB + 1 + e * 26}px)`;
    Lmodels.style.transform = `translateZ(${SLAB + e * 52}px)`;
    Llabels.style.transform = `translateZ(${SLAB + e * 84}px)`;
    plate.style.transform = `translateZ(0px)`;
    pEls.forEach((p, i) => { p.style.transform = `translateZ(${10 + 2 + e * (26 + i * 34)}px) rotateZ(${e * (i % 2 ? 1.2 : -1.2)}deg)`; });
    // billboards: face the camera
    const counter = `rotateZ(${-cur.rz}deg) rotateX(${-cur.rx}deg)`;
    for (const b of bbs) b.e.style.transform = `translate3d(${b.x}px,${b.y}px,${b.z}px) ${counter} translate(${b.off})`;
    // shuttle + train
    const t = reduce ? 0.35 : ((now - t0) / 9000) % 1;
    const k = t < 0.5 ? t * 2 : 2 - t * 2; // there and back
    const p = pathT.getPointAtLength(pathLen * (0.04 + k * 0.9)), q = pathT.getPointAtLength(Math.min(pathLen, pathLen * (0.04 + k * 0.9) + 1));
    const ang = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI + (t < 0.5 ? 0 : 180);
    car.style.transform = `translate3d(${p.x}px,${p.y}px,0) rotateZ(${ang}deg)`;
    const tt = reduce ? 0.5 : ((now - t0) / 7000) % 1;
    train.style.transform = `translate3d(${338 + tt * 260 - 124}px,0,0)`;
    train.style.opacity = reduce ? 1 : Math.min(1, Math.min(tt, 1 - tt) * 8);
  }

  function frame(now) {
    raf = 0;
    if (!dragging && !reduce && now - lastDrag > 2500) tgt.rz = -16 + Math.sin((now - t0) / 3200) * 7;
    const f = reduce ? 1 : 0.085;
    cur.rx += (tgt.rx - cur.rx) * f; cur.rz += (tgt.rz - cur.rz) * f; cur.ex += (tgt.ex - cur.ex) * (reduce ? 1 : 0.05);
    draw(now);
    if (visible && !reduce) raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

  const io = new IntersectionObserver(es => {
    es.forEach(en => {
      visible = en.isIntersecting;
      if (visible && !introDone) { introDone = true; cur.ex = 0; tgt.ex = 1; }
      if (visible) kick();
    });
  }, { threshold: 0.15 });
  io.observe(stage);

  btn.addEventListener('click', () => {
    tgt.ex = tgt.ex > 0.5 ? 0 : 1;
    btn.textContent = tgt.ex > 0.5 ? 'Put it back together' : 'Pull it apart';
    if (reduce) { cur.ex = tgt.ex; draw(performance.now()); } else kick();
  });

  stage.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; lastY = e.clientY; stage.setPointerCapture && stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY; lastX = e.clientX; lastY = e.clientY;
    tgt.rz += dx * 0.35; tgt.rx = Math.max(24, Math.min(72, tgt.rx - dy * 0.25)); lastDrag = performance.now();
    if (reduce) { cur.rz = tgt.rz; cur.rx = tgt.rx; draw(performance.now()); } else kick();
  });
  const end = () => { dragging = false; lastDrag = performance.now(); };
  stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end); stage.addEventListener('lostpointercapture', end);

  draw(performance.now());
})();
