(function (FC) {
  'use strict';
  const U = FC.util;
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function format(v, kind) {
    if (kind === 'pct') return U.pct(v);
    if (kind === 'int') return String(Math.round(v));
    return U.money(v);
  }

  function countUp(root, animate) {
    root.querySelectorAll('[data-count]').forEach((el) => {
      const to = Number(el.dataset.count);
      const kind = el.dataset.fmt;
      if (!animate || reduced() || !Number.isFinite(to)) { el.textContent = format(to, kind); return; }
      const t0 = performance.now();
      const dur = 1100;
      const step = (now) => {
        const p = Math.min(1, (now - t0) / dur);
        const e = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
        el.textContent = format(to * e, kind);
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  function stagger(root) {
    root.querySelectorAll('.rise').forEach((el, i) => el.style.setProperty('--d', Math.min(i, 14) * 60 + 'ms'));
  }

  function run(root, animate) {
    stagger(root);
    countUp(root, animate);
  }

  // Brilho que acompanha o cursor dentro dos cards.
  function initGlow() {
    document.addEventListener('pointermove', (e) => {
      const card = e.target.closest && e.target.closest('.card');
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', e.clientX - r.left + 'px');
      card.style.setProperty('--my', e.clientY - r.top + 'px');
    }, { passive: true });
  }

  FC.fx = { run, initGlow, reduced };
})(window.FC);
