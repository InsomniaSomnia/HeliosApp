/*
 * HeliosApp · efectos de presentación (sin dependencias).
 * Solo transform y opacity; todo respeta prefers-reduced-motion.
 */
(function (root) {
  'use strict';

  const reducir = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const SUAVE = 'cubic-bezier(0.2, 0, 0, 1)';

  /** Conteo numérico de `desde` a `hasta` (≤ 400 ms). */
  function contar(el, desde, hasta, dur, dec) {
    const f = Math.pow(10, dec || 0);
    const fmt = (n) => (Math.round(n * f) / f).toLocaleString('es-CO', { maximumFractionDigits: dec || 0 });
    if (reducir() || desde === hasta || !isFinite(desde)) { el.textContent = fmt(hasta); return; }
    const t0 = performance.now();
    const d = dur || 400;
    const paso = (t) => {
      const k = Math.min(1, (t - t0) / d);
      const e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(desde + (hasta - desde) * e);
      if (k < 1) requestAnimationFrame(paso);
    };
    el.textContent = fmt(desde);
    requestAnimationFrame(paso);
  }

  /** FLIP: guarda posiciones de [data-flip] y luego anima el desplazamiento. */
  function posiciones(raiz) {
    const m = new Map();
    if (!raiz) return m;
    raiz.querySelectorAll('[data-flip]').forEach((el) => m.set(el.dataset.flip, el.getBoundingClientRect().top));
    return m;
  }
  function flip(raiz, antes) {
    if (!raiz || !antes || !antes.size || reducir() || !raiz.animate) return;
    raiz.querySelectorAll('[data-flip]').forEach((el) => {
      const a = antes.get(el.dataset.flip);
      if (a == null) return;
      const dy = a - el.getBoundingClientRect().top;
      if (Math.abs(dy) < 2) return;
      el.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'translateY(0)' }], { duration: 350, easing: SUAVE });
    });
  }

  /** Desliza un indicador (nav o segmentado) desde el índice anterior. */
  function deslizar(el, desde, hacia) {
    if (!el) return;
    el.style.setProperty('--i', String(hacia));
    if (desde == null || desde === hacia || reducir() || !el.animate) return;
    const n = Number(getComputedStyle(el).getPropertyValue('--n')) || 1;
    el.animate(
      [{ transform: 'translateX(' + (desde * 100) + '%)' }, { transform: 'translateX(' + (hacia * 100) + '%)' }],
      { duration: 280, easing: SUAVE }
    );
    return n;
  }

  /** Asigna --i a hijos para el escalonado de 40 ms. */
  function escalonar(raiz) {
    if (!raiz) return;
    let i = 0;
    raiz.querySelectorAll(':scope > *, .stag').forEach((el) => { el.style.setProperty('--i', String(Math.min(i++, 12))); });
  }

  /** Ripple sutil en botones. */
  function ripple(ev) {
    const b = ev.target.closest('.btn, .nav button, .segmentado button, .icon-btn, .av-btn');
    if (!b || b.disabled || reducir() || !b.animate) return;
    const r = b.getBoundingClientRect();
    const s = Math.max(r.width, r.height) * 2;
    const o = document.createElement('span');
    o.className = 'ripple';
    o.style.width = o.style.height = s + 'px';
    o.style.left = (ev.clientX - r.left - s / 2) + 'px';
    o.style.top = (ev.clientY - r.top - s / 2) + 'px';
    b.appendChild(o);
    const a = o.animate([{ transform: 'scale(0)', opacity: 0.22 }, { transform: 'scale(1)', opacity: 0 }], { duration: 400, easing: 'ease-out' });
    a.onfinish = () => o.remove();
  }

  /** Texto flotante que sube y se desvanece (≤ 400 ms). */
  function flotar(cerca, texto) {
    if (!cerca) return;
    const r = cerca.getBoundingClientRect();
    const marco = document.getElementById('marco');
    const m = marco.getBoundingClientRect();
    const el = document.createElement('span');
    el.className = 'flotante';
    el.textContent = texto;
    el.style.left = (r.left - m.left + r.width / 2) + 'px';
    el.style.top = (r.top - m.top - 4) + 'px';
    marco.appendChild(el);
    if (!el.animate) { setTimeout(() => el.remove(), 400); return; }
    const marcos = reducir()
      ? [{ transform: 'translate(-50%, -16px)', opacity: 1 }, { transform: 'translate(-50%, -16px)', opacity: 0 }]
      : [{ transform: 'translate(-50%, 6px)', opacity: 0 }, { transform: 'translate(-50%, -10px)', opacity: 1, offset: 0.3 }, { transform: 'translate(-50%, -32px)', opacity: 0 }];
    const a = el.animate(marcos, { duration: 400, easing: 'ease-out', fill: 'forwards' });
    a.onfinish = () => el.remove();
  }

  /** Confeti ligero con partículas CSS. */
  function confeti() {
    if (reducir()) return;
    const marco = document.getElementById('marco');
    const capa = document.createElement('div');
    capa.className = 'confeti';
    capa.setAttribute('aria-hidden', 'true');
    const colores = ['#EBC925', '#9FD1E0', '#91B472', '#7EC4D6', '#F1DCB2', '#6A951F'];
    for (let i = 0; i < 28; i++) {
      const p = document.createElement('i');
      p.style.left = (5 + Math.random() * 90) + '%';
      p.style.background = colores[i % colores.length];
      p.style.setProperty('--dx', (Math.random() * 80 - 40).toFixed(0) + 'px');
      p.style.setProperty('--rot', (Math.random() * 540 - 270).toFixed(0) + 'deg');
      p.style.animationDelay = (Math.random() * 160).toFixed(0) + 'ms';
      capa.appendChild(p);
    }
    marco.appendChild(capa);
    setTimeout(() => capa.remove(), 1400);
  }

  /** Tragamonedas: tira de nombres que gira, desacelera y se detiene en el elegido. */
  function tragamonedas(tira, alto, indiceFinal) {
    return new Promise((resolve) => {
      const destino = 'translateY(' + (-indiceFinal * alto) + 'px)';
      if (reducir() || !tira.animate) { tira.style.transform = destino; setTimeout(resolve, 250); return; }
      const a = tira.animate([{ transform: 'translateY(0)' }, { transform: destino }], { duration: 2200, easing: 'cubic-bezier(0.12, 0.7, 0.18, 1)', fill: 'forwards' });
      a.onfinish = () => resolve();
    });
  }

  root.HeliosFx = { reducir, contar, posiciones, flip, deslizar, escalonar, ripple, flotar, confeti, tragamonedas };
})(window);
