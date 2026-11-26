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
    const hero = o.svg.classList.contains('yeux-hero');
    setTimeout(boucle, hero ? 2150 : 2600 + i * 900 + Math.random() * 2000);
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

  /* --- carte tramée : métropole, Corse et cartouches d'outre-mer, un point rattaché à son département --- */
  const hex = document.getElementById('hexagone');
  const hc = hex.getContext('2d');
  const bulle = document.getElementById('bulle');
  const CARTE = window.RELIQUE_CARTE || { h: 1, deps: [], groupes: [], cartouches: [] };
  const pts = [];
  const pasM = CARTE.groupes.length ? CARTE.groupes[0].pas : 1; // cartouches : points grossis pour peser autant que la métropole
  CARTE.groupes.forEach(g => g.pts.forEach(([x, y, i]) => pts.push({ x, y, i, pas: g.pas, k: g.pas < pasM ? 1.45 : 1, d: y * 1.1 + Math.random() * 0.3 })));
  const parDep = CARTE.deps.map(() => []);
  pts.forEach(p => parDep[p.i].push(p));
  let hw = 0, hh = 0, S = 1, M = 0, hexDebut = 0, hexVisible = false, survol = -1, epingle = -1;
  const pings = [];
  const mo = n => n >= 1e9 ? (n / 1e9).toFixed(1).replace('.', ',') + ' Go' : Math.round(n / 1e6) + ' Mo';
  function tailleHex() {
    hw = hex.getBoundingClientRect().width; M = hw * 0.015; S = hw - 2 * M; hh = S * CARTE.h + 2 * M;
    hex.style.height = hh + 'px';
    hex.width = hw * DPR; hex.height = hh * DPR; hc.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  const X = v => M + v * S;
  function trouver(px, py) {
    let best = -1, bd = Infinity;
    for (const p of pts) {
      const d = (X(p.x) - px) ** 2 + (X(p.y) - py) ** 2, lim = (p.pas * S * 1.3) ** 2;
      if (d < lim && d < bd) { bd = d; best = p.i; }
    }
    if (best < 0) for (const c of CARTE.cartouches) {
      const [x, y, w, h] = c.b;
      if (px > X(x) && px < X(x + w) && py > X(y) && py < X(y + h)) return c.i;
    }
    return best;
  }
  function montrer(i, px, py) {
    if (i < 0) { bulle.hidden = true; return; }
    const d = CARTE.deps[i];
    bulle.querySelector('b').innerHTML = `<i>${d.c}</i>${d.n}`;
    bulle.querySelector('span').textContent = d.z ? `Paquet ${mo(d.z)} · ${mo(d.i)} installés` : 'Paquet en préparation';
    bulle.style.left = Math.max(90, Math.min(hw - 90, px)) + 'px';
    bulle.style.top = Math.max(70, py) + 'px';
    bulle.hidden = false;
  }
  hex.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const r = hex.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    survol = trouver(px, py); montrer(survol, px, py);
    hex.style.cursor = survol >= 0 ? 'pointer' : 'crosshair';
  });
  hex.addEventListener('pointerleave', () => { survol = -1; if (epingle < 0) bulle.hidden = true; });
  hex.addEventListener('click', e => { // tactile : un appui épingle le département
    const r = hex.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    const i = trouver(px, py); epingle = i === epingle ? -1 : i; montrer(epingle, px, py);
    if (calme) dessinerHex(0);
  });
  function dessinerHex(t) {
    hc.clearRect(0, 0, hw, hh);
    const r = hex.getBoundingClientRect();
    const mx = souris.x - r.left, my = souris.y - r.top;
    const ecoule = hexDebut ? (t - hexDebut) / 1500 : 0;
    const actif = survol >= 0 ? survol : epingle;
    // cartouches : cadre fin et code, comme une carte de France imprimée
    hc.font = `${Math.max(9, S * 0.012)}px ui-monospace, Menlo, monospace`;
    hc.textBaseline = 'alphabetic';
    for (const c of CARTE.cartouches) {
      const [x, y, w, h] = c.b, on = c.i === actif;
      hc.globalAlpha = calme ? 1 : Math.min(1, Math.max(0, ecoule - 0.9));
      hc.strokeStyle = on ? '#c24a3a' : '#3a3935'; hc.lineWidth = 1;
      hc.strokeRect(X(x) + .5, X(y) + .5, w * S - 1, h * S - 1);
      hc.fillStyle = on ? '#f2efe7' : '#a9a79e';
      hc.fillText(CARTE.deps[c.i].c, X(x) + S * 0.012, X(y + h) - S * 0.012);
    }
    if (!calme && Math.random() < 0.03 && ecoule > 1) pings.push({ p: pts[(Math.random() * pts.length) | 0], t });
    for (const p of pts) {
      const x = X(p.x), y = X(p.y), pas = p.pas * S;
      const ap = calme ? 1 : Math.max(0, Math.min(1, (ecoule - p.d) * 3));
      if (ap <= 0) continue;
      const on = p.i === actif;
      const loupe = souris.vue && actif < 0 ? Math.exp(-((x - mx) ** 2 + (y - my) ** 2) / 5200) : 0;
      const onde = calme ? 0 : Math.sin(p.x * 9 + p.y * 7 - t * 0.0016) * 0.5 + 0.5;
      const rad = pas * p.k * (on ? 0.33 : 0.19 + onde * 0.07 + loupe * 0.2) * ap;
      hc.globalAlpha = on ? 1 : (actif >= 0 ? 0.28 : 0.35 + onde * 0.25 + loupe * 0.4);
      hc.fillStyle = on ? '#c24a3a' : '#f2efe7';
      hc.beginPath(); hc.arc(x, y, rad, 0, 6.283); hc.fill();
    }
    for (let k = pings.length - 1; k >= 0; k--) {
      const q = (t - pings[k].t) / 1800;
      if (q > 1) { pings.splice(k, 1); continue; }
      const p = pings[k].p, x = X(p.x), y = X(p.y), pas = p.pas * S;
      hc.globalAlpha = (1 - q) * 0.9; hc.strokeStyle = '#c24a3a'; hc.lineWidth = 1;
      hc.beginPath(); hc.arc(x, y, pas * (0.3 + q * 2.2), 0, 6.283); hc.stroke();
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
  const deps = CARTE.deps;
  const piste = liste => { const html = liste.map(d => `<span><b>${d.c}</b>${d.n}</span>`).join(''); return html + html; };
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
    setTimeout(coup, 3300);
  }
})();
