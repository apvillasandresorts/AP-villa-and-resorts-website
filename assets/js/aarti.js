// Aarti & puja packages page: the "How it feels" steps light up one by one as you scroll,
// and the diya track fills with them. (The catalogue filter is shared code in main.js.)
(function () {
  const wrap = document.querySelector('[data-ap-journey]');
  if (!wrap) return;
  const steps = [...wrap.querySelectorAll('.ap-step')];
  const count = wrap.querySelector('[data-ap-count]');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { steps.forEach(s => s.classList.add('is-on')); wrap.style.setProperty('--ap-p', 1); return; }
  let ticking = false;
  function update() {
    ticking = false;
    const line = innerHeight * 0.62;
    let n = -1;
    steps.forEach((s, i) => { if (s.getBoundingClientRect().top < line) n = i; });
    steps.forEach((s, i) => s.classList.toggle('is-on', i <= n));
    const k = Math.max(0, n);
    wrap.style.setProperty('--ap-p', steps.length > 1 ? (n < 0 ? 0 : k / (steps.length - 1)) : 1);
    if (count) count.textContent = String(k + 1).padStart(2, '0');
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('resize', update);
  update();
})();
