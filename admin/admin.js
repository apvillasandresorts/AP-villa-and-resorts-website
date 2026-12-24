/* Admin login: the door page. Builds the mandala and rising sparks, tilts the cards under the pointer and remembers which door was used last.
   No sign-in happens here: each portal checks its own sign-in on the server. */
(function () {
  'use strict';
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;

  // mandala petals (drawn in, then the whole wheel turns very slowly)
  var g = document.getElementById('ad-petals'), ns = 'http://www.w3.org/2000/svg';
  if (g) for (var i = 0; i < 24; i++) {
    var p = document.createElementNS(ns, 'path'), a = i * 15;
    p.setAttribute('d', 'M0 -24 C 10 -45, 10 -70, 0 -90 C -10 -70, -10 -45, 0 -24Z');
    p.setAttribute('transform', 'rotate(' + a + ')');
    p.style.setProperty('--k', i);
    g.appendChild(p);
  }

  // rising diya sparks
  var box = document.getElementById('ad-sparks');
  if (box && !calm) for (var s = 0; s < 18; s++) {
    var d = document.createElement('i'); d.className = 'ad-spark';
    d.style.setProperty('--x', (Math.random() * 100).toFixed(1) + '%');
    d.style.setProperty('--t', (9 + Math.random() * 9).toFixed(1) + 's');
    d.style.setProperty('--d', (-Math.random() * 16).toFixed(1) + 's');
    box.appendChild(d);
  }

  // greeting by the time in India
  var h = new Date(Date.now() + (new Date().getTimezoneOffset() + 330) * 60000).getHours();
  var greet = document.getElementById('ad-greet');
  if (greet) greet.textContent = h >= 4 && h < 12 ? 'Good morning · सुप्रभात' : h < 17 ? 'Good afternoon · नमस्ते' : 'Good evening · शुभ संध्या';

  // remember the last door on this device
  var cards = Array.prototype.slice.call(document.querySelectorAll('.ad-card'));
  var last = null; try { last = localStorage.getItem('ad_last'); } catch (e) {}
  cards.forEach(function (c) {
    if (c.dataset.door === last) c.classList.add('is-last');
    c.addEventListener('click', function () {
      try { localStorage.setItem('ad_last', c.dataset.door); } catch (e) {}
      if (c.target !== '_blank') c.classList.add('is-going');
    });
  });
  // back from the portal with the browser's Back button: clear the pressed look
  window.addEventListener('pageshow', function () { cards.forEach(function (c) { c.classList.remove('is-going'); }); });

  // 3D tilt and light that follow the pointer (mouse or trackpad only)
  if (fine && !calm) cards.forEach(function (c) {
    var raf = 0;
    c.addEventListener('pointermove', function (e) {
      var r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(function () {
        c.style.setProperty('--ry', ((x - 0.5) * 12).toFixed(2) + 'deg');
        c.style.setProperty('--rx', ((0.5 - y) * 10).toFixed(2) + 'deg');
        c.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
        c.style.setProperty('--my', (y * 100).toFixed(1) + '%');
      });
    });
    c.addEventListener('pointerleave', function () { cancelAnimationFrame(raf); c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg'); });
  });
  // after the entrance, let the tilt transform take over from the entrance animation
  setTimeout(function () { cards.forEach(function (c) { c.style.animation = 'none'; c.style.opacity = '1'; }); }, calm ? 0 : 1600);
})();
