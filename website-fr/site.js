/* RELIQUE — site vitrine : yeux qui suivent, trame vivante, carte tramée, compteurs. Sans dépendance. */
(() => {
  'use strict';
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fin = matchMedia('(pointer: fine)').matches;
  const DPR = Math.min(devicePixelRatio || 1, 2);
  const souris = { x: innerWidth / 2, y: innerHeight * 0.4, vue: false };

  addEventListener('pointermove', e => { souris.x = e.clientX; souris.y = e.clientY; souris.vue = true; }, { passive: true });
  document.addEventListener('pointerleave', () => { souris.vue = false; });

  /* --- barre --- */
  const bar = document.getElementById('bar');
  const surDefil = () => bar.classList.toggle('pleine', scrollY > 30);
  addEventListener('scroll', surDefil, { passive: true }); surDefil();

  /* --- yeux : les pupilles suivent, les paupières clignent --- */
  const yeux = [...document.querySelectorAll('.yeux')].map(svg => ({
    svg, g: svg.querySelector('.pupille:not(.miroir)'), d: svg.querySelector('.pupille.miroir')
  }));
  let errance = 0;
  function regarder(t) {
    let cx = souris.x, cy = souris.y;
    if (!fin || !souris.vue) { // sans souris : le regard erre doucement
      errance = t / 1000;
      cx = innerWidth * (0.5 + 0.35 * Math.sin(errance * 0.5));
      cy = innerHeight * (0.45 + 0.25 * Math.sin(errance * 0.37 + 1));
    }
    for (const o of yeux) {
      const r = o.svg.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) continue;
      const vx = cx - (r.left + r.width / 2), vy = cy - (r.top + r.height / 2);
      const n = Math.hypot(vx, vy) || 1, f = Math.min(1, n / 260);
      const dx = (vx / n) * f * 4.2, dy = Math.max(-1.6, Math.min(2.6, (vy / n) * f * 2.8));
      o.g.setAttribute('transform', `translate(${dx.toFixed(2)} ${dy.toFixed(2)})`);
      o.d.setAttribute('transform', `translate(${(-dx).toFixed(2)} ${dy.toFixed(2)})`);
    }
  }
  function cligner(o) {
    o.svg.classList.add('cligne');
    setTimeout(() => o.svg.classList.remove('cligne'), 130);
    if (Math.random() < 0.25) setTimeout(() => { o.svg.classList.add('cligne'); setTimeout(() => o.svg.classList.remove('cligne'), 120); }, 260);
  }
  if (!calme) yeux.forEach((o, i) => {
    const boucle = () => { cligner(o); setTimeout(boucle, 2600 + Math.random() * 4200); };
    setTimeout(boucle, 2600 + i * 900 + Math.random() * 2000);
  });

  /* --- trame du hero : champ de points qui ondule, se gonfle sous le curseur --- */
  const trame = document.getElementById('trame');
  const tc = trame.getContext('2d');
  let tw = 0, th = 0, heroVisible = true;
  const PAS = 15;
  function tailleTrame() {
    const r = trame.getBoundingClientRect(); tw = r.width; th = r.height;
    trame.width = tw * DPR; trame.height = th * DPR; tc.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  function dessinerTrame(t) {
    const s = t * 0.00025;
    tc.clearRect(0, 0, tw, th);
    const r = trame.getBoundingClientRect();
    const mx = souris.x - r.left, my = souris.y - r.top;
    const balayage = ((t * 0.00006) % 1.4 - 0.2) * th;
    for (let y = PAS / 2, j = 0; y < th; y += PAS, j++) {
      for (let x = PAS / 2 + (j % 2 ? PAS / 2 : 0); x < tw; x += PAS) {
        let n = Math.sin(x * 0.009 + s * 3) * Math.cos(y * 0.011 - s * 2) + Math.sin((x + y) * 0.004 + s * 1.3) * 0.8;
        let rad = Math.max(0, n + 0.35) * 1.15;
        const d2 = (x - mx) ** 2 + (y - my) ** 2;
        const halo = souris.vue ? Math.exp(-d2 / 11000) : 0;
        const bande = Math.exp(-((y - balayage) ** 2) / 900);
        rad += halo * 2.4 + bande * 0.9;
        if (rad < 0.25) continue;
        tc.globalAlpha = Math.min(1, 0.16 + halo * 0.4 + bande * 0.18);
        tc.fillStyle = halo > 0.72 ? '#c24a3a' : '#f2efe7';
        tc.beginPath(); tc.arc(x, y, Math.min(rad, PAS * 0.42), 0, 6.283); tc.fill();
      }
    }
    tc.globalAlpha = 1;
  }

  /* --- carte tramée de l'Hexagone --- */
  const hex = document.getElementById('hexagone');
  const hc = hex.getContext('2d');
  const FR = window.RELIQUE_FR || { ratio: 1, pts: [] };
  const pts = [];
  for (let i = 0; i < FR.pts.length; i += 2) pts.push({ x: FR.pts[i], y: FR.pts[i + 1], d: 0, p: 0 });
  pts.forEach(p => { p.d = p.y * 1.3 + Math.random() * 0.35; });
  let hw = 0, hh = 0, hexDebut = 0, hexVisible = false;
  const pings = [];
  function tailleHex() {
    const r = hex.getBoundingClientRect(); hw = r.width; hh = r.height;
    hex.width = hw * DPR; hex.height = hh * DPR; hc.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  function dessinerHex(t) {
    hc.clearRect(0, 0, hw, hh);
    const marge = hw * 0.04, w = hw - marge * 2;
    const pas = w / 46;
    const r = hex.getBoundingClientRect();
    const mx = souris.x - r.left, my = souris.y - r.top;
    const ecoule = hexDebut ? (t - hexDebut) / 1600 : 0;
    if (!calme && Math.random() < 0.035 && ecoule > 1) pings.push({ p: pts[(Math.random() * pts.length) | 0], t });
    for (const p of pts) {
      const x = marge + p.x * w, y = marge + p.y * w;
      const ap = calme ? 1 : Math.max(0, Math.min(1, (ecoule - p.d) * 3));
      if (ap <= 0) continue;
      const d2 = (x - mx) ** 2 + (y - my) ** 2;
      const loupe = souris.vue ? Math.exp(-d2 / 5200) : 0;
      const onde = calme ? 0 : Math.sin(p.x * 9 + p.y * 7 - t * 0.0016) * 0.5 + 0.5;
      const rad = pas * (0.17 + onde * 0.07 + loupe * 0.22) * ap;
      hc.globalAlpha = 0.35 + onde * 0.25 + loupe * 0.4;
      hc.fillStyle = loupe > 0.78 ? '#c24a3a' : '#f2efe7';
      hc.beginPath(); hc.arc(x, y, rad, 0, 6.283); hc.fill();
    }
    for (let i = pings.length - 1; i >= 0; i--) {
      const k = (t - pings[i].t) / 1800;
      if (k > 1) { pings.splice(i, 1); continue; }
      const x = marge + pings[i].p.x * w, y = marge + pings[i].p.y * w;
      hc.globalAlpha = 1 - k; hc.strokeStyle = '#c24a3a'; hc.lineWidth = 1;
      hc.beginPath(); hc.arc(x, y, pas * (0.3 + k * 2.2), 0, 6.283); hc.stroke();
      hc.fillStyle = '#c24a3a'; hc.beginPath(); hc.arc(x, y, pas * 0.26, 0, 6.283); hc.fill();
    }
    hc.globalAlpha = 1;
  }

  /* --- boucle unique --- */
  function image(t) {
    regarder(t);
    if (heroVisible) dessinerTrame(t);
    if (hexVisible) dessinerHex(t);
    if (!calme) requestAnimationFrame(image);
  }
  function redim() { tailleTrame(); tailleHex(); if (calme) { dessinerTrame(0); dessinerHex(0); } }
  addEventListener('resize', redim); redim();

  new IntersectionObserver(([e]) => { heroVisible = e.isIntersecting; }).observe(trame);
  new IntersectionObserver(([e]) => {
    hexVisible = e.isIntersecting;
    if (hexVisible && !hexDebut) hexDebut = performance.now();
  }, { threshold: 0.15 }).observe(hex);
  if (calme) { regarder(0); dessinerTrame(0); dessinerHex(0); } else requestAnimationFrame(image);

  /* --- ruban des départements --- */
  const deps = window.RELIQUE_DEPS || [];
  const piste = (liste) => {
    const html = liste.map(d => { const i = d.indexOf(' '); return `<span><b>${d.slice(0, i)}</b>${d.slice(i + 1)}</span>`; }).join('');
    return html + html;
  };
  document.getElementById('piste-a').innerHTML = piste(deps.slice(0, 51));
  document.getElementById('piste-b').innerHTML = piste(deps.slice(51).reverse());

  /* --- apparitions, compteurs, pied --- */
  const compter = el => {
    const n = +el.dataset.n, t0 = performance.now(), dur = 1500;
    const pas = ts => {
      const k = Math.min(1, (ts - t0) / dur), e = 1 - Math.pow(1 - k, 4);
      el.textContent = Math.round(n * e);
      if (k < 1) requestAnimationFrame(pas);
    };
    requestAnimationFrame(pas);
  };
  const compteurs = [...document.querySelectorAll('.compteur')];
  if (!calme) compteurs.forEach(c => { c.textContent = '0'; });
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const el = e.target;
    el.classList.add('vu'); io.unobserve(el);
    if (!calme) el.querySelectorAll('.compteur').forEach(compter);
  }), { threshold: 0.2, rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.reveler').forEach((el, i) => {
    const frere = el.parentElement.querySelectorAll(':scope > .reveler');
    el.style.transitionDelay = `${[...frere].indexOf(el) * 90}ms`;
    io.observe(el);
  });
  document.querySelectorAll('.mot span').forEach((s, i) => { s.style.transitionDelay = `${i * 70}ms`; });
  io.observe(document.getElementById('pied'));

  /* --- cartes à lueur --- */
  document.querySelectorAll('.lueur').forEach(c => c.addEventListener('pointermove', e => {
    const r = c.getBoundingClientRect();
    c.style.setProperty('--mx', `${e.clientX - r.left}px`);
    c.style.setProperty('--my', `${e.clientY - r.top}px`);
  }));

  /* --- étapes : le fil se remplit au défilement --- */
  const etapes = document.getElementById('etapes');
  const lis = [...etapes.querySelectorAll('li')];
  const surEtapes = () => {
    const r = etapes.getBoundingClientRect(), milieu = innerHeight * 0.6;
    const p = Math.max(0, Math.min(1, (milieu - r.top) / r.height));
    etapes.style.setProperty('--p', p.toFixed(3));
    lis.forEach(li => { const n = li.querySelector('.num').getBoundingClientRect(); li.classList.toggle('passe', n.top + 22 < milieu); });
  };
  addEventListener('scroll', surEtapes, { passive: true }); surEtapes();

  /* --- glitch ponctuel sur « survit. » --- */
  const g = document.querySelector('.glitch');
  if (g && !calme) {
    const coup = () => { g.classList.remove('actif'); void g.offsetWidth; g.classList.add('actif'); setTimeout(coup, 3800 + Math.random() * 4200); };
    setTimeout(coup, 2400);
  }
})();
