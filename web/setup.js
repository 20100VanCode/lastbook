'use strict';
/* Lastbook setup: choose a library and the local AI, then download, check, unpack and switch. The contract is docs/SETUP-API.md.
   Works on its own page in setup mode (no library, so none of /api/topics and the rest) and inside the app (Library → Library and local AI).
   Views: manage (what is here now), choose (what to get), job (progress, pause, errors), done. Plain fetch: in the app the bridge adds the key. */
(() => {
  const $ = s => document.querySelector(s);
  const main = $('#main'), live = $('#live');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const WIN = document.documentElement.classList.contains('plat-win');
  const UNIT = WIN ? 1024 : 1000;   // each system's own way of counting a gigabyte, so the numbers match Finder or Explorer
  const CAN = { removeAi: true, repair: true };   // one switch each, should a build of the engine be without remove-ai or repair
  const MANAGE_ASKED = /manage/.test(location.hash);   // #manage: the bridge allows no ?query on the top page

  const ICO = {
    disk: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 15h.01M11 15h6"/>',
    chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
    gpu: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="9" cy="12" r="3"/><path d="M15 10h3M15 14h3"/>',
    book: '<path d="M4 4v16M9 4v16M14 5l4 15M3 20h18"/>',
    ai: '<path d="M4 5h16v11H9l-5 4z"/><path d="M9 9.5h6M9 12.5h4"/>',
    ok: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    warn: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>',
    file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
    pause: '<path d="M9 6v12M15 6v12"/>',
    play: '<path d="m8 5 11 7-11 7z"/>',
    back: '<path d="M15 18 9 12l6-6"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    retry: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
    repair: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8 6.2 21l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
    down: '<path d="M12 5v14M5 12l7 7 7-7"/>',
    up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
    map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  };
  const ico = (k, cls) => `<svg viewBox="0 0 24 24" aria-hidden="true"${cls ? ` class="${cls}"` : ''}>${ICO[k] || ''}</svg>`;

  /* ------------------------------------------------------------ numbers */
  function size(b) {
    if (b == null || !isFinite(b)) return '';
    const g = b / UNIT ** 3;
    if (g >= 100) return Math.round(g).toLocaleString() + ' GB';
    if (g >= 1) return g.toFixed(1) + ' GB';
    const m = b / UNIT ** 2;
    return (m >= 10 ? Math.round(m) : m.toFixed(1)) + ' MB';
  }
  const ram = b => Math.round(b / 1024 ** 3) + ' GB';   // memory is counted in binary by both systems
  const rate = bps => bps > 0 ? (bps / UNIT ** 2 >= 10 ? Math.round(bps / UNIT ** 2) : (bps / UNIT ** 2).toFixed(1)) + ' MB/s' : '';
  function eta(s) {
    if (s == null || !isFinite(s) || s < 0) return '';
    if (s < 60) return 'moins d’une minute';
    const m = Math.round(s / 60);
    if (m < 60) return `environ ${m}\u00a0min`;
    const h = Math.floor(m / 60), r = m % 60;
    return `environ ${h}\u00a0h${r ? `\u00a0${r}\u00a0min` : ''}`;
  }
  const home = p => String(p || '').replace(/^\/Users\/[^/]+/, '~').replace(/^[A-Z]:\\Users\\[^\\]+\\/i, '');   // ~/… on a Mac; Documents\… on Windows, as Explorer names it

  /* ------------------------------------------------------------ the engine */
  async function call(path, body) {
    const opts = body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    let r; try { r = await fetch('/api/setup/' + path, opts) } catch { throw Object.assign(new Error('RELIQUE n’a pas répondu. Fermez l’application puis rouvrez-la.'), { status: 0 }) }
    let d = null; try { d = await r.json() } catch { }
    if (!r.ok && !(d && (d.error || d.need_bytes))) throw Object.assign(new Error(r.status === 404 ? 'Indisponible.' : 'RELIQUE a renvoyé une réponse illisible.'), { status: r.status });
    return d;
  }
  const errCode = e => e && (typeof e === 'object' ? e.code : null);
  const errText = e => e && (typeof e === 'object' ? e.message || e.error : e);

  /* ------------------------------------------------------------ state */
  let S = null;           // GET state
  let view = 'choose';
  let choice = { pack: null, ai: false, map: null };   // map: the selected state code
  let folder = '';
  let shortfall = null;   // the answer to a start that had no room: {need_bytes, free_bytes}
  let pollT = 0;
  let confirmCancel = false, confirmRemove = false, confirmOld = false;
  let note = '', noteOk = false;
  let repair = null;      // a repair under way: {fixed} turns true once it had to download something

  const packs = () => (S.manifest && S.manifest.packs) || [];
  const model = () => ((S.manifest && S.manifest.models) || [])[0] || null;
  const cur = () => S.current || null;
  const packById = id => packs().find(p => p.id === id);
  function packNeedsInstall(pack) {
    if (!pack) return false;
    const current = cur();
    if (!current || pack.id !== current.pack) return true;
    return Boolean(pack.revision && pack.revision !== current.content_revision);
  }

  /* state maps (docs/SETUP-API.md, State maps). The person picks the state; Lastbook never looks for where it is */
  const maps = () => ((S.manifest && S.manifest.maps) || []).slice().sort((a, b) => String(a.title).localeCompare(String(b.title)));   // by name, as people look for theirs
  const mapById = id => maps().find(m => m.id === id);
  const mapName = id => id === 'us' ? 'l’ensemble des États-Unis' : (mapById(id) || {}).title || id;
  /* the detailed map the library will have once the chosen pack is in: the person's state map, or the one the pack carries */
  const PACK_MAP = { medium: 'CA', all: 'us' };   // what the packs carry today; a manifest packs[].map, when there, wins
  const packMap = id => { const p = packById(id) || {}; return 'map' in p ? p.map || null : PACK_MAP[id] || null };
  const mapNow = () => { const c = cur() || {}; return choice.pack && choice.pack !== c.pack ? packMap(choice.pack) : (c.map && c.map !== 'base' ? c.map : packMap(c.pack)) };
  const selectedState = () => choice.map || (mapNow() !== 'us' && mapNow()) || ((cur() || {}).address_indexes || [])[0] || '';
  const addresses = () => (S.manifest && S.manifest.address_indexes) || [];
  const addressById = id => addresses().find(a => a.id === id);
  const addressAdds = () => { const a = addressById(selectedState()); return a && a.available !== false && !((cur() || {}).address_indexes || []).includes(a.id) ? a : null };
  const mapMissing = () => !selectedState();
  const mapAdds = () => choice.map && choice.map !== mapNow() && mapNow() !== 'us' ? mapById(choice.map) : null;
  function packSummary(p) {
    const text = p.summary || '';
    if (p.id !== 'medium' || !maps().length) return text;
    // The manifest describes the archive's bundled map. Setup replaces it with the chosen state map.
    const state = selectedState();
    return text.replace(/\ba detailed map of California\b/, () => 'une carte détaillée de ' + (state ? mapName(state) : 'votre région'));
  }
  const packDl = p => p.download_bytes || (p.files || []).reduce((n, f) => n + (f.size || 0), 0);
  const SEP = WIN ? '\\' : '/', DATA = 'LastbookData';
  const asData = p => /[\\/]LastbookData[\\/]?$/i.test(p) ? p.replace(/[\\/]$/, '') : String(p).replace(/[\\/]$/, '') + SEP + DATA;
  /* a file already on this computer, of the right size, for a pack or the model: setup uses it instead of downloading */
  const foundFor = (kind, id) => (S.found || []).find(f => f.kind === kind && (f.size_ok !== false) && (kind === 'model' || f.id === id || f.pack === id));
  const aiFits = () => !!(S.hardware && S.hardware.ai && S.hardware.ai.fits);

  function diskFor(path) {
    const ds = (S.hardware && S.hardware.disks) || [];
    const norm = s => WIN ? String(s).toLowerCase().replace(/\//g, '\\') : String(s);
    const p = norm(path);
    let best = null;
    for (const d of ds) if (p.startsWith(norm(d.path)) && (!best || d.path.length > best.path.length)) best = d;
    return best || (path ? null : ds[0] || null);   // a folder on a disk the engine did not report: its free space is not known here
  }
  const diskName = d => !d ? 'ce disque' : d.name || (WIN ? (String(d.path).match(/^[A-Z]:/i) || ['ce disque'])[0].toUpperCase()   // C:, D:
    : /^\/Volumes\/[^/]+/.test(d.path) ? d.path.split('/')[2] : /Linux/.test(navigator.platform || '') ? 'cet ordinateur' : 'ce Mac');

  function plan() {   // what the current choice adds: bytes to download, space it needs (download + unpacked + 2 GB, as the engine counts)
    const c = cur() || {};
    let dl = 0, need = 0;
    const p = packById(choice.pack);
    if (packNeedsInstall(p)) {
      const got = foundFor('pack', p.id);
      if (!got) dl += packDl(p);
      need += (got ? 0 : packDl(p)) + (p.installed_bytes || 0);
      if (p.id === c.pack) need += c.map_bytes || 0;
    }
    const m = model();
    if (choice.ai && m && !c.model && aiFits()) { const got = foundFor('model'); if (!got) { dl += m.size || 0; need += m.size || 0 } else need += m.size || 0 }
    const mp = mapAdds();
    if (mp) { const got = foundFor('map', mp.id); if (!got) dl += packDl(mp); need += (got ? 0 : packDl(mp)) + (mp.installed_bytes || 0) }
    const a = addressAdds();
    if (a) { dl += packDl(a); need += packDl(a) + (a.installed_bytes || 0) }
    if (need) need += 2 * 1000 ** 3;
    return { dl, need };
  }

  async function load() {
    try { S = await call('state') }
    catch (e) { main.innerHTML = `<div class="s-err" role="alert">${ico('warn')}<div><b>La configuration n’a pas pu démarrer.</b><p>${esc(e.message)}</p><p><button class="btn" id="again">Réessayer</button></p></div></div>`; $('#again').onclick = load; return }
    const rf = (S.recommend || {}).folder;
    folder = folder || (cur() && cur().folder) || S.default_folder || (rf ? asData(rf) : '');
    if (!choice.pack) {
      const rec = S.recommend || {};
      const small = packById('small');
      choice.pack = small && small.available !== false ? 'small' : null;
      choice.ai = !!rec.ai && aiFits();
      if (cur()) { choice.pack = cur().pack; choice.ai = !!cur().model }
    }
    const j = S.job;
    if (j && j.state && j.state !== 'done' && !(j.state === 'failed' && errCode(j.error) === 'cancelled')) view = 'job';
    else if (j && j.state === 'done') view = 'done';
    else if (cur() || S.mode === 'manage' || MANAGE_ASKED) view = cur() ? 'manage' : 'choose';
    $('#sBack').hidden = !cur();
    render(true);
  }

  /* ------------------------------------------------------------ views */
  function render(focus) {
    clearTimeout(pollT);
    shapeKey = '';
    if (view === 'manage') manageView();
    else if (view === 'choose') chooseView();
    else if (view === 'job') jobView(S.job);
    else if (view === 'done') doneView();
    if (focus) { const h = main.querySelector('h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }) } scrollTo(0, 0) }
  }
  function go(v) { view = v; confirmCancel = confirmRemove = confirmOld = false; note = ''; render(true) }

  /* ---- this computer */
  function computer() {
    const h = S.hardware || {}, d = diskFor(folder), tiles = [];
    if (d) tiles.push([ico('disk'), size(d.free_bytes), `libre sur ${esc(diskName(d))}`]);
    if (h.ram_bytes) tiles.push([ico('chip'), ram(h.ram_bytes), h.unified_memory ? 'mémoire, partagée avec le graphisme' : 'mémoire']);
    if (!h.unified_memory) {
      const g = (h.gpus || []).slice().sort((a, b) => (b.vram_bytes || 0) - (a.vram_bytes || 0))[0];
      tiles.push(g ? [ico('gpu'), g.vram_bytes ? ram(g.vram_bytes) : '—', `graphisme\u00a0: ${esc(g.name)}`] : [ico('gpu'), 'Aucune', 'carte graphique pour l’IA']);
    }
    return `<section class="s-pc" aria-label="Cet ordinateur">${tiles.map(t => `<div class="s-tile">${t[0]}<b>${t[1]}</b><small>${t[2]}</small></div>`).join('')}</section>`;
  }
  function recommendLine() {
    const r = S.recommend || {}, p = packById(r.pack);
    if (!p) return r.why ? `<p class="s-rec bad">${ico('warn')}<span>${esc(r.why)}</span></p>` : '';
    const what = `${esc(p.title)}${r.ai && aiFits() ? ' avec l’IA locale' : ''}`;
    return `<p class="s-rec">${ico('ok')}<span><b>Suggéré\u00a0: ${what}.</b> ${esc(r.why || '')}</span></p>`;
  }

  /* ---- choose */
  function chooseView() {
    const c = cur(), m = model();
    const packCards = packs().map(p => {
      const update = c && c.pack === p.id && packNeedsInstall(p);
      const off = p.available === false, here = c && c.pack === p.id && !update, rec = (S.recommend || {}).pack === p.id && !c;
      const badge = off ? '<span class="s-badge later">Bientôt disponible</span>' : update ? '<span class="s-badge rec">Mise à jour disponible</span>' : here ? '<span class="s-badge here">Installé</span>' : rec ? '<span class="s-badge rec">Suggéré</span>' : '';
      return `<label class="s-opt${off ? ' off' : ''}">
        <input type="radio" name="pack" value="${esc(p.id)}"${choice.pack === p.id ? ' checked' : ''}${off ? ' disabled' : ''}>
        <span class="s-opt-in"><span class="s-opt-h"><b>${esc(p.title)}</b>${badge}</span>
        <small data-pack-summary="${esc(p.id)}">${esc(packSummary(p))}</small>
        <span class="s-sizes">${off ? 'Pas encore prêt à être téléchargé' : here ? 'Sur cet ordinateur' : `<span>${foundFor('pack', p.id) ? 'Déjà téléchargé' : size(packDl(p)) + ' à télécharger'}</span><span>${size(p.installed_bytes)} sur le disque</span>`}</span></span></label>`;
    }).join('');
    let ai = '';
    if (m && m.available !== false) {
      const has = c && c.model;
      ai = aiFits() || has
        ? `<label class="s-opt s-ai"><input type="checkbox" id="aiBox"${choice.ai || has ? ' checked' : ''}${has ? ' disabled' : ''}>
            <span class="s-opt-in"><span class="s-opt-h"><b>IA locale</b>${has ? '<span class="s-badge here">Installé</span>' : (S.recommend || {}).ai && !c ? '<span class="s-badge rec">Suggéré</span>' : '<span class="s-badge">Facultatif</span>'}</span>
            <small>Répond aux questions à partir de la bibliothèque, en mots simples. Fonctionne hors-ligne.</small>
            <span class="s-sizes">${has ? 'Sur cet ordinateur' : foundFor('model') ? '<span>Déjà téléchargé</span>' : `<span>Environ ${size(m.size)} à télécharger</span>`}</span></span></label>`
        : `<div class="s-opt s-ai off" role="group" aria-label="IA locale"><span class="s-opt-in"><span class="s-opt-h"><b>IA locale</b><span class="s-badge later">Pas pour cet ordinateur</span></span>
            <small>${esc((S.hardware.ai && S.hardware.ai.why) || 'Cet ordinateur n’a pas assez de mémoire pour cela.')}</small></span></div>`;
    }
    const found = (S.found || []).map((f, i) => f.rejected ? `<div class="s-found off">${ico('file')}<span><b>${esc(f.name || f.path.split(/[\\/]/).pop())}</b><small>${esc(home(f.path))} · ne correspond pas au fichier publié, il n’est donc pas utilisé</small></span></div>`
      : f.size_ok === false ? '' : `<div class="s-found">${ico(f.kind === 'library' ? 'folder' : 'file')}<span><b>${esc(f.kind === 'library' ? 'Une bibliothèque RELIQUE' : f.kind === 'model' ? 'Le fichier d’IA locale' : (packById(f.id) ? packById(f.id).title + ' — bibliothèque' : f.title || f.name))}</b><small>${esc(home(f.path))}${f.size ? ' · ' + size(f.size) : ''}</small></span>
        <button class="btn plain" data-use="${i}">Utiliser le fichier déjà présent</button></div>`).join('');

    main.innerHTML = `${c ? `<button class="s-link" id="toManage">${ico('back')}<span>Bibliothèque et IA locale</span></button>` : ''}
      <h1>${c ? 'Changer de bibliothèque' : 'Configurer RELIQUE'}</h1>
      ${c ? '' : '<p class="lead">Choisissez votre département. RELIQUE télécharge sa carte et la bibliothèque pour un usage hors-ligne.</p>'}
      ${computer()}
      ${c ? '' : recommendLine()}
      ${found ? `<h2>Trouvé sur cet ordinateur</h2><div class="s-founds">${found}</div>` : ''}
      <section id="mapBox" class="s-map-panel" aria-label="Votre carte locale"></section>
      <h2 id="packH">Bibliothèque</h2>
      <div class="s-opts" role="radiogroup" aria-labelledby="packH">${packCards}</div>
      ${ai ? `<h2>IA locale</h2>${ai}` : ''}
      <section class="s-sum" id="sum" aria-live="polite"></section>
      <div class="s-go">
        <button class="btn big" id="start"></button>
        ${c ? '' : '<button class="s-link" id="haveLib">Choisir un dossier de bibliothèque existant</button>'}
        <button class="s-link" id="haveFile">Choisir un fichier zip de bibliothèque ou un modèle d’IA</button>
      </div>
      <p class="s-note" id="haveNote" hidden></p>`;
    main.querySelectorAll('input[name=pack]').forEach(r => r.onchange = () => { choice.pack = r.value; shortfall = null; mapSection(); summary() });
    const box = $('#aiBox'); if (box && !box.disabled) box.onchange = () => { choice.ai = box.checked; shortfall = null; summary() };
    main.querySelectorAll('[data-use]').forEach(b => b.onclick = () => useFile((S.found || [])[+b.dataset.use].path, b));
    $('#start').onclick = start;
    if ($('#toManage')) $('#toManage').onclick = () => go('manage');
    if ($('#haveLib')) $('#haveLib').onclick = () => haveLibrary(false);
    $('#haveFile').onclick = () => haveLibrary(true);
    mapSection();
    summary();
  }
  /* Map geometry and address indexes are separate downloads, chosen by state.
     RELIQUE : le département se choisit sur une carte tramée (carte.js, la même que le site), la liste reste pour le clavier. */
  const CARTE = window.RELIQUE_CARTE || null;
  const carteDep = i => CARTE && CARTE.deps[i] ? 'FR-' + CARTE.deps[i].c : null;
  function mapCost(id) {
    const now = mapNow(), m = mapById(id), a = addressById(id);
    if (!m) return null;
    const included = now === 'us' || id === now, addressIncluded = ((cur() || {}).address_indexes || []).includes(id);
    const off = !included && m.available === false;
    const bytes = (included ? 0 : packDl(m)) + (a && a.available !== false && !addressIncluded ? packDl(a) : 0);
    return { m, off, bytes, details: off ? 'bientôt' : bytes ? size(bytes) + ' à télécharger' : 'inclus' };
  }
  function mapHint() {
    const now = mapNow(), selected = selectedState(), sel = mapById(selected), a = addressAdds();
    const mapIncluded = now === 'us' || selected === now;
    const bytes = (sel && !mapIncluded ? packDl(sel) : 0) + (a ? packDl(a) : 0);
    const disk = (sel && !mapIncluded ? sel.installed_bytes || 0 : 0) + (a ? a.installed_bytes || 0 : 0);
    const unavailable = selected && addresses().length && (!addressById(selected) || addressById(selected).available === false);
    if (!sel) return 'Cliquez sur votre département pour continuer.';
    let hint = `<b>${esc(sel.title)}</b> · ` + (bytes ? `${size(bytes)} à télécharger · ${size(disk)} sur le disque` : 'déjà inclus');
    if (unavailable) hint += ' · la recherche d’adresses n’est pas encore disponible ici';
    return hint;
  }
  function chooseMap(id) {
    const c = mapCost(id);
    if (!c || c.off) return;
    choice.map = id; shortfall = null;
    const sel = $('#mapSel'); if (sel) sel.value = id;
    $('#mapHint').innerHTML = mapHint();
    if (carteDraw) carteDraw();
    summary();
  }
  let carteDraw = null;
  function mapSection() {
    const box = $('#mapBox');
    if (!box) return;
    main.querySelectorAll('[data-pack-summary]').forEach(el => { el.textContent = packSummary(packById(el.dataset.packSummary)) });
    const selected = selectedState();
    const opts = maps().map(m => { const c = mapCost(m.id); return `<option value="${esc(m.id)}"${selected === m.id ? ' selected' : ''}${c.off ? ' disabled' : ''}>${esc(m.title)} — ${c.details}</option>` }).join('');
    box.innerHTML = `<h2>${ico('map')}Votre département</h2>
      <p class="s-mapnote">Rues, bâtiments, eau, relief, cultures et adresses de votre département. Disponible hors-ligne.</p>
      ${CARTE ? `<div class="s-carte"><canvas id="mapCv" role="img" aria-label="Carte des départements : cliquez sur le vôtre"></canvas><div class="s-bulle" id="mapTip" hidden></div></div>` : ''}
      <p class="s-hint" id="mapHint" aria-live="polite">${mapHint()}</p>
      <label class="s-maplabel" for="mapSel">${CARTE ? 'Ou choisissez dans la liste' : 'Choisissez votre département'}</label>
      <select id="mapSel" class="s-select" required><option value="" disabled${selected ? '' : ' selected'}>Sélectionnez un département</option>${opts}</select>`;
    $('#mapSel').onchange = e => chooseMap(e.target.value);
    carteDraw = CARTE ? carte($('#mapCv'), $('#mapTip')) : null;
  }
  function carte(cv, tip) {
    const ctx = cv.getContext('2d'), DPR = Math.min(devicePixelRatio || 1, 2);
    const pts = [];
    const pasM = CARTE.groupes[0].pas;
    CARTE.groupes.forEach(g => g.pts.forEach(([x, y, i]) => pts.push({ x, y, i, pas: g.pas, k: g.pas < pasM ? 1.45 : 1 })));
    let W = 0, H = 0, S = 1, M = 0, hover = -1;
    const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
    const X = v => M + v * S;
    function resize() {
      W = cv.getBoundingClientRect().width || 480; M = W * 0.015; S = W - 2 * M; H = S * CARTE.h + 2 * M;
      cv.style.height = H + 'px'; cv.width = W * DPR; cv.height = H * DPR; ctx.setTransform(DPR, 0, 0, DPR, 0, 0); draw();
    }
    function find(px, py) {
      let best = -1, bd = Infinity;
      for (const p of pts) { const d = (X(p.x) - px) ** 2 + (X(p.y) - py) ** 2, lim = (p.pas * S * 1.3) ** 2; if (d < lim && d < bd) { bd = d; best = p.i } }
      if (best < 0) for (const c of CARTE.cartouches) { const [x, y, w, h] = c.b; if (px > X(x) && px < X(x + w) && py > X(y) && py < X(y + h)) return c.i }
      return best;
    }
    function draw() {
      const ink = css('--ink') || '#111', line = css('--line') || '#ccc', acc = css('--accent') || '#c24a3a', ink3 = css('--ink3') || '#777';
      const sel = (CARTE.deps.findIndex(d => 'FR-' + d.c === selectedState()));
      ctx.clearRect(0, 0, W, H);
      ctx.font = `${Math.max(10, S * 0.014)}px ui-monospace, Menlo, monospace`;
      for (const c of CARTE.cartouches) {
        const [x, y, w, h] = c.b, on = c.i === sel || c.i === hover;
        ctx.strokeStyle = on ? acc : line; ctx.lineWidth = 1; ctx.strokeRect(X(x) + .5, X(y) + .5, w * S - 1, h * S - 1);
        ctx.fillStyle = on ? acc : ink3; ctx.fillText(CARTE.deps[c.i].c, X(x) + S * 0.012, X(y + h) - S * 0.012);
      }
      for (const p of pts) {
        const on = p.i === sel, hv = p.i === hover;
        ctx.globalAlpha = on || hv ? 1 : (sel >= 0 || hover >= 0 ? 0.32 : 0.55);
        ctx.fillStyle = on ? acc : hv ? acc : ink;
        ctx.beginPath(); ctx.arc(X(p.x), X(p.y), p.pas * S * p.k * (on ? 0.34 : hv ? 0.3 : 0.22), 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    cv.addEventListener('pointermove', e => {
      const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, i = find(px, py);
      if (i !== hover) { hover = i; draw() }
      cv.style.cursor = i >= 0 ? 'pointer' : 'default';
      const id = carteDep(i), c = id && mapCost(id);
      if (!c) { tip.hidden = true; return }
      tip.innerHTML = `<b>${esc(c.m.title)}</b><span>${c.details}</span>`;
      tip.style.left = Math.max(90, Math.min(W - 90, px)) + 'px'; tip.style.top = py + 'px'; tip.hidden = false;
    });
    cv.addEventListener('pointerleave', () => { hover = -1; tip.hidden = true; draw() });
    cv.addEventListener('click', e => { const r = cv.getBoundingClientRect(), id = carteDep(find(e.clientX - r.left, e.clientY - r.top)); if (id) chooseMap(id) });
    new ResizeObserver(resize).observe(cv);
    resize();
    return draw;
  }
  function summary() {
    const { dl, need } = plan(), d = diskFor(folder), free = d ? d.free_bytes : null;
    const short = shortfall || (need && free != null && free < need ? { need_bytes: need, free_bytes: free } : null);
    const pct = need && free ? Math.min(100, need / free * 100) : short ? 100 : 0;
    const c = cur();
    $('#sum').innerHTML = need ? `
      <div class="s-nums"><span><small>Téléchargement</small><b>${dl ? size(dl) : 'Aucun'}</b></span><span><small>Espace nécessaire</small><b>${size(short ? short.need_bytes : need)}</b></span><span><small>Libre sur ${esc(diskName(d))}</small><b>${short ? size(short.free_bytes) : free != null ? size(free) : 'Vérifié au démarrage'}</b></span></div>
      ${free == null && !short ? '' : `<div class="s-meter${short ? ' bad' : ''}" role="img" aria-label="Utilise ${Math.round(pct)} pour cent de l’espace libre"><i style="width:${pct}%"></i></div>`}
      ${short ? `<p class="s-short">${ico('warn')}<span>Pas assez de place\u00a0: cela nécessite ${size(short.need_bytes)}, et ${esc(diskName(d))} a ${size(short.free_bytes)} de libre. Choisissez une bibliothèque plus petite ou un autre dossier.</span></p>` : ''}
      ${folderRow()}`
      : `<p class="s-nothing">${c ? 'Voici ce que vous avez actuellement.' : 'Choisissez une bibliothèque.'}</p>${c ? '' : folderRow()}`;
    const b = $('#start');
    b.disabled = !need || !!short || mapMissing();
    const newPack = c && packNeedsInstall(packById(choice.pack)), newAi = c && choice.ai && !c.model, newMap = c && mapAdds(), newAddresses = c && addressAdds();
    const parts = [newPack && packById(choice.pack).title, newAi && 'l’IA locale', newMap && `la carte ${newMap.title}`, newAddresses && !newMap && 'recherche d’adresses hors-ligne'].filter(Boolean);
    b.textContent = mapMissing() ? 'Choisissez votre département pour continuer' : !c ? 'Télécharger et installer' : parts.length ? 'Obtenir ' + parts.join(parts.length > 2 ? ', ' : ' et ').replace(/, ([^,]*)$/, ' et $1') : 'Rien à ajouter';
    if (newPack && choice.pack === c.pack && !mapMissing()) b.textContent = 'Télécharger et installer la mise à jour';
    const ch = $('#chFolder'); if (ch) ch.onclick = pickFolder;
  }
  const folderRow = () => `<div class="s-folder">${ico('folder')}<span><small>Enregistré dans</small><b title="${esc(folder)}">${esc(home(folder))}</b></span>${cur() ? '' : '<button class="btn plain" id="chFolder">Modifier…</button>'}</div>`;

  async function pickFolder() {
    const b = $('#chFolder'); b.disabled = true;
    try {
      const r = await call('pick', {});
      if (r && r.path) {
        folder = asData(r.path);
        if (r.free_bytes != null) (S.hardware.disks = S.hardware.disks || []).push({ path: r.path, name: r.disk, free_bytes: r.free_bytes });   // the chosen place's own disk
        shortfall = null;
        const pc = main.querySelector('.s-pc'); if (pc) pc.outerHTML = computer();
      }
      summary();
    } catch { b.disabled = false; b.textContent = 'Impossible de modifier ici' }
  }
  async function haveLibrary(files) {
    const n = $('#haveNote');
    try {
      const r = await call('pick', { files });
      if (r && r.path) return useFile(r.path, $(files ? '#haveFile' : '#haveLib'));
      if (r && (r.cancelled || r.path === null)) return;
      throw 0;
    } catch {
      n.hidden = false;
      n.textContent = 'Le sélecteur n’a pas pu s’ouvrir. Réessayez en choisissant le fichier ou le dossier.';
    }
  }
  async function useFile(path, btn) {
    if (btn) btn.disabled = true;
    try {
      const r = await call('use', { path });
      if (r && r.error) throw new Error(r.error);
      if (r && r.noted) { S = await call('state').catch(() => S); choice.ai = true; chooseView(); const n = $('#haveNote'); n.hidden = false; n.textContent = 'Le fichier d’IA locale sera utilisé. Inutile de le télécharger.'; return }
      S.job = r; go(r.state === 'done' ? 'done' : 'job'); poll();
    } catch (e) {
      if (btn) btn.disabled = false;
      const n = $('#haveNote'); n.hidden = false; n.textContent = e.message;
    }
  }
  async function start() {
    if (mapMissing()) { $('#mapSel')?.focus(); return }
    const b = $('#start'); b.disabled = true;
    const r = await call('start', { pack: packNeedsInstall(packById(choice.pack)) ? choice.pack : null, ai: !!choice.ai && aiFits() && !(cur() || {}).model, map: mapAdds() ? choice.map : null, address_id: addressById(selectedState())?.available !== false && addressById(selectedState()) ? selectedState() : null, folder }).catch(e => ({ error: e.message }));
    if (r && r.need_bytes) { shortfall = r; summary(); return }
    if (!r || r.error) { b.disabled = false; const n = $('#haveNote'); n.hidden = false; n.textContent = (r && r.error) || 'La configuration n’a pas pu démarrer.'; return }
    S.job = r; go('job'); poll();
  }

  /* ---- manage */
  function manageView() {
    const c = cur(), p = packById(c.pack), m = model();
    const libraryUpdate = p && p.available !== false && packNeedsInstall(p);
    const o = [].concat(c.old || [])[0], old = o ? (typeof o === 'string' ? { path: o } : o) : null;   // the engine lists the paths it moved aside
    const larger = packs().filter(x => (x.installed_bytes || 0) > ((p && p.installed_bytes) || 0));
    const bigger = larger.filter(x => x.available !== false), later = larger.find(x => x.available === false);
    main.innerHTML = `<h1>Bibliothèque et IA locale</h1>
      <div class="s-have">
        <div class="s-row">${ico('book', 's-ri')}<span><b>${esc(p ? p.title : c.pack || 'Bibliothèque')} bibliothèque</b><small>${libraryUpdate ? 'Édition mise à jour disponible · ' : p ? size(p.installed_bytes) + ' · ' : ''}${esc(home(c.folder))}</small></span>
          ${libraryUpdate ? `<button class="btn" id="libraryUpdate">Mettre à jour ${esc(p.title)}</button>` : bigger.length ? `<button class="btn" id="upgrade">${ico('up')}Obtenir ${esc(bigger[0].title)}</button>` : later ? `<span class="s-badge later">${esc(later.title)} arrive plus tard</span>` : '<span class="s-badge here">La plus grande</span>'}</div>
        ${m && m.available !== false ? `<div class="s-row">${ico('ai', 's-ri')}<span><b>IA locale</b><small>${c.model ? 'Sur cet ordinateur · ' + size(m.size) : aiFits() ? 'Non installée · environ ' + size(m.size) : esc((S.hardware.ai && S.hardware.ai.why) || 'Pas pour cet ordinateur.')}</small></span>
          ${c.model ? (!CAN.removeAi ? '' : confirmRemove ? `<span class="s-confirm"><button class="btn danger" id="rmYes">Retirer</button><button class="btn plain" id="rmNo">Conserver</button></span>` : '<button class="btn plain" id="rmAi">Retirer</button>') : aiFits() ? `<button class="btn" id="addAi">Ajouter</button>` : ''}</div>` : ''}
        ${maps().length ? (() => { const mNow = c.map && c.map !== 'base' ? c.map : packMap(c.pack);
          return `<div class="s-row">${ico('map', 's-ri')}<span><b>${mNow ? 'Carte détaillée\u00a0: ' + esc(mapName(mNow)) : 'Carte détaillée'}</b><small>${mNow ? (mNow === 'us' ? 'Rues et relief locaux partout' : 'Rues, bâtiments et relief locaux') : 'Aucune pour le moment. Ajoutez-en une pour votre région.'}</small></span>
          <button class="btn plain" id="mapCh">${(c.address_indexes || []).length ? 'Choisir une région' : 'Ajouter la recherche d’adresses'}</button></div>` })() : ''}
      </div>
      ${old ? `<div class="s-row s-old">${ico('folder', 's-ri')}<span><b>L’ancienne bibliothèque est toujours ici</b><small>${esc(home(old.path))}${old.bytes ? ' · ' + size(old.bytes) : ''}</small></span>${confirmOld ? `<span class="s-confirm"><span>La supprimer définitivement\u00a0?</span><button class="btn danger" id="oldYes">Supprimer</button><button class="btn plain" id="oldNo">Conserver</button></span>` : `<button class="btn plain" id="rmOld">${ico('trash')}La supprimer</button>`}</div>` : ''}
      ${computer()}
      ${CAN.repair ? `<div class="s-go left"><button class="btn plain" id="repair">${ico('repair')}Vérifier et réparer</button></div>` : ''}
      <p class="s-note${noteOk ? ' ok' : ''}" id="haveNote"${note ? '' : ' hidden'}>${esc(note)}</p>`;
    if ($('#libraryUpdate')) $('#libraryUpdate').onclick = () => { choice.pack = c.pack; choice.ai = !!c.model; go('choose') };
    if ($('#upgrade')) $('#upgrade').onclick = () => { choice.pack = bigger[0].id; choice.ai = !!c.model; go('choose') };
    if ($('#mapCh')) $('#mapCh').onclick = () => { choice.pack = c.pack; choice.ai = !!c.model; choice.map = null; go('choose'); const m = $('#mapSel'); if (m) m.focus() };
    if ($('#addAi')) $('#addAi').onclick = () => { choice.pack = c.pack; choice.ai = true; go('choose') };
    if ($('#rmAi')) $('#rmAi').onclick = () => { confirmRemove = true; manageView(); $('#rmNo').focus() };
    if ($('#rmNo')) $('#rmNo').onclick = () => { confirmRemove = false; manageView(); $('#rmAi').focus() };
    if ($('#rmYes')) $('#rmYes').onclick = () => act('remove-ai', 'L’IA locale a été retirée.');   // the engine stops the AI first
    if ($('#rmOld')) $('#rmOld').onclick = () => { confirmOld = true; manageView(); $('#oldNo').focus() };
    if ($('#oldNo')) $('#oldNo').onclick = () => { confirmOld = false; manageView(); $('#rmOld').focus() };
    if ($('#oldYes')) $('#oldYes').onclick = () => act('delete-old', 'L’ancienne bibliothèque est en cours de suppression.', { path: old.path });
    if ($('#repair')) $('#repair').onclick = async () => {
      const r = await call('start', { repair: true, ai: !!c.model }).catch(e => ({ error: e.message }));
      if (!r || r.error) { note = (r && r.error) || 'La réparation n’a pas pu démarrer.'; manageView(); return }
      repair = { fixed: false }; S.job = r; go('job'); poll();
    };
  }
  async function act(path, done, body) {
    const r = await call(path, body || {}).catch(e => ({ error: e.status === 404 ? 'Cette version de RELIQUE ne peut pas encore le faire.' : e.message }));
    confirmRemove = confirmOld = false;
    noteOk = !(r && r.error);
    if (r && r.error) note = r.error;
    else { note = done; S = await call('state').catch(() => S) }
    manageView();
    const n = $('#haveNote'); if (n) { n.tabIndex = -1; n.focus() }
  }

  /* ---- job */
  const STEPS = { pack: [['downloading', 'Téléchargement'], ['verifying', 'Vérification'], ['unpacking', 'Décompression'], ['activating', 'Finalisation']],
                  model: [['downloading', 'Téléchargement'], ['verifying', 'Vérification'], ['activating', 'Finalisation']] };
  STEPS.map = [['downloading', 'Téléchargement'], ['unpacking', 'Décompression']];   // the engine's map item: waiting, downloading, unpacking, done
  STEPS.addresses = STEPS.map;
  const WORD = { waiting: 'En attente', downloading: 'Téléchargement en cours', paused: 'En pause', verifying: 'Vérification', unpacking: 'Décompression', activating: 'Finalisation', done: 'Terminé', failed: 'Arrêté' };
  const ACTIVE = new Set(['waiting', 'downloading', 'verifying', 'unpacking', 'activating']);
  let shapeKey = '', lastAct = null;   // lastAct: the button just pressed, so focus lands on what replaced it

  function errorBox(j) {
    const e = j.error, code = errCode(e) || j.code, c = cur();
    const safe = c ? 'Votre bibliothèque est intacte et fonctionne toujours.' : 'Rien d’autre sur cet ordinateur n’a été modifié.';
    const d = diskFor(j.folder || folder);
    const T = {
      found_mismatch: (() => {   // a file of the person's own that did not match: nothing was downloaded, and their file is left alone
        const f = String((e && e.file) || ''), name = f.split(/[\\/]/).pop() || 'fichier', at = f.split(/[\\/]/).slice(-2, -1)[0];
        return [`Le fichier ${esc(name)}${at ? ' dans ' + esc(at) : ''} ne correspond pas au fichier publié, il n’a donc pas été utilisé.`, 'Il est resté tel quel. Le télécharger plutôt\u00a0?', 'download'];
      })(),
      no_space: [`Pas assez de place sur ${esc(diskName(d))}${e && e.need_bytes ? `\u00a0: cela nécessite ${size(e.need_bytes)}, et ${size(e.free_bytes)} est libre` : ''}.`, 'Libérez de l’espace, puis réessayez, ou revenez en arrière et choisissez moins.', 'retry'],
      network: ['La connexion Internet a été interrompue.', 'Le contenu téléchargé est conservé. Réessayez une fois de retour en ligne.', 'retry'],
      checksum: ['Le téléchargement est arrivé endommagé deux fois, il n’a donc pas été utilisé.', 'Réessayez pour le télécharger à nouveau.', 'retry'],
      unpack: ['La décompression ne s’est pas terminée.', 'Vérifiez qu’il y a de la place sur le disque, puis réessayez.', 'retry'],
      activate: ['La nouvelle bibliothèque est prête mais n’a pas pu être activée.', 'Réessayez, ou fermez RELIQUE et rouvrez-le.', 'retry'],
      cancelled: ['Le téléchargement a été annulé.', 'Recommencez quand vous êtes prêt.', 'back'],
    }[code] || [esc(errText(e) || 'Une erreur est survenue.'), 'Réessayez, ou revenez en arrière et choisissez à nouveau.', 'retry'];
    return `<div class="s-err" role="alert">${ico('warn')}<div><b>${T[0]}</b><p>${T[1]}${code === 'found_mismatch' && !c ? '' : ' ' + safe}</p>
      <p class="s-acts">${T[2] === 'retry' ? `<button class="btn" data-act="retry">${ico('retry')}Réessayer</button>` : T[2] === 'download' ? `<button class="btn" data-act="retry">${ico('down')}Télécharger</button>` : ''}<button class="btn ${T[2] === 'back' ? '' : 'plain'}" data-act="back">Choisir à nouveau</button></p></div></div>`;
  }
  function itemHTML(it, j) {
    const FAILED_AT = { checksum: 'verifying', found_mismatch: 'verifying', unpack: 'unpacking', activate: 'activating' };
    const steps = STEPS[it.kind] || STEPS.pack;
    const st = it.state === 'paused' && noDownload(it) ? (it.paused_from && it.paused_from !== 'downloading' ? it.paused_from : 'verifying')
      : it.state === 'paused' || it.state === 'waiting' ? 'downloading' : it.state === 'failed' ? FAILED_AT[errCode(it.error) || errCode(j.error)] || 'downloading' : it.state;
    const at = it.state === 'done' ? steps.length : (it.state === 'waiting' || it.state === 'paused') && !it.bytes_done && !noDownload(it) ? -1 : Math.max(0, steps.findIndex(s => s[0] === st));
    const busy = ['verifying', 'activating'].includes(it.state) || (it.state === 'unpacking' && !it.bytes_total);
    return `<div class="s-item${it.state === 'failed' ? ' bad' : ''}${it.state === 'done' ? ' ok' : ''}" data-item="${esc(it.id)}" data-kind="${esc(it.kind)}">
      <div class="s-item-h">${ico(it.kind === 'model' ? 'ai' : it.kind === 'map' ? 'map' : 'book', 's-ri')}<b>${esc(itemTitle(it))}</b><span class="s-state" data-f="word">${it.state === 'done' ? ico('ok') : ''}${Object.hasOwn(WORD, it.state) ? WORD[it.state] : ''}</span></div>
      <div class="s-bar new${busy && j.state !== 'paused' ? ' busy' : ''}" role="progressbar" aria-label="${esc(it.title)}" aria-valuemin="0" aria-valuemax="100" data-f="bar"><i></i></div>
      <p class="s-line" data-f="line"></p>
      <ol class="s-steps" aria-label="Étapes">${steps.map((s, i) => `<li class="${i < at ? 'done' : i === at && it.state !== 'failed' ? 'now' : i === at ? 'stop' : ''}">${s[1]}</li>`).join('')}</ol>
    </div>`;
  }
  const itemTitle = it => it.kind === 'model' ? 'IA locale' : it.kind === 'map' ? `carte ${(mapById(it.id) || it).title || it.id}` : it.kind === 'addresses' ? it.title : it.id === 'library' || it.id === 'repair' || /library/i.test(it.title) ? it.title : it.title + ' — bibliothèque';
  /* an item that needs nothing from the internet: the person's own file, or one stopped after its download was complete.
     source and paused_from come from the engine (docs/SETUP-API.md); without them, a complete download still counts */
  const noDownload = it => it.source === 'found' || (!!it.paused_from && it.paused_from !== 'downloading') || (it.bytes_total > 0 && it.bytes_done >= it.bytes_total);
  const STOPPED = { verifying: 'Vérification arrêtée', unpacking: 'Décompression arrêtée', activating: 'Finalisation arrêtée' };
  const behind = it => { const items = (S.job && S.job.items) || [], i = items.findIndex(x => x.id === it.id && x.kind === it.kind); return items.slice(0, i).some(x => x.state !== 'done' && !noDownload(x)) };
  function fillItem(el, it) {
    const pct = it.bytes_total ? Math.min(100, it.bytes_done / it.bytes_total * 100) : it.state === 'done' ? 100 : 0;
    const bar = el.querySelector('[data-f=bar]'), line = el.querySelector('[data-f=line]');
    const showPct = !bar.classList.contains('busy');
    bar.firstChild.style.width = (showPct ? pct : 100) + '%';
    if (showPct) bar.setAttribute('aria-valuenow', Math.round(pct)); else bar.removeAttribute('aria-valuenow');
    let t = '';
    if (it.state === 'done') t = it.bytes_total ? size(it.bytes_total) : '';
    else if (it.state === 'downloading') t = [`${size(it.bytes_done)} sur ${size(it.bytes_total)}`, rate(it.rate_bps), eta(it.eta_s)].filter(Boolean).join(' · ');
    else if (it.state === 'paused' && noDownload(it)) t = `${STOPPED[it.paused_from] || 'Arrêté'}${it.paused_from === 'unpacking' && it.bytes_done && it.bytes_total ? ` à ${size(it.bytes_done)} sur ${size(it.bytes_total)}` : ''}. Rien à télécharger.`;
    else if ((it.state === 'waiting' || it.state === 'paused') && !it.bytes_done) t = it.bytes_total ? `${size(it.bytes_total)} à télécharger${behind(it) ? ', après celui du dessus' : ''}` : '';
 else if (it.state === 'paused' || it.state === 'waiting' || it.state === 'failed') t = it.bytes_total && it.bytes_done ? `${size(it.bytes_done)} sur ${size(it.bytes_total)}` : '';
    else if (it.state === 'verifying') t = 'Vérification que chaque octet est correct';
    else if (it.state === 'unpacking') t = it.bytes_total ? `Décompression\u00a0: ${size(it.bytes_done)} sur ${size(it.bytes_total)}${it.eta_s != null ? ' · ' + eta(it.eta_s) : ''}` : 'Ouverture des fichiers dans le dossier de la bibliothèque';
    else if (it.state === 'activating') t = it.kind === 'map' ? 'Activation de la nouvelle carte' : 'Activation de la nouvelle bibliothèque';
    line.textContent = t;
  }
  function jobView(j) {
    if (!j) { go(cur() ? 'manage' : 'choose'); return }
    if (j.state === 'done') { go('done'); return }
    const key = j.state + '|' + errCode(j.error) + '|' + confirmCancel + '|' + j.items.map(i => i.kind + ':' + i.id + ':' + i.state).join(',');
    const head = { paused: 'En pause', failed: errCode(j.error) === 'cancelled' ? 'Annulé' : 'Arrêté' }[j.state] || (repair && !repair.fixed ? 'Vérification de la bibliothèque' : repair ? 'Réparation' : 'Installation');
    if (key !== shapeKey) {
      const had = lastAct || (document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.act : null);
      lastAct = null;
      const first = !shapeKey;
      shapeKey = key;
      const quiet = j.state === 'paused' && j.items.filter(i => i.state === 'paused').every(noDownload);
      const lead = quiet ? 'Arrêté à la fermeture de RELIQUE. Reprenez pour terminer\u00a0; rien n’a besoin d’être téléchargé.'
        : j.state === 'paused' ? 'Le contenu téléchargé est conservé. Reprenez quand vous voulez, même après avoir fermé RELIQUE.'
        : j.state === 'failed' ? '' : 'Vous pouvez continuer à utiliser cet ordinateur. Fermer RELIQUE le met en pause.';
      main.innerHTML = `<h1>${head}</h1>${lead ? `<p class="lead">${lead}</p>` : ''}
        ${j.state === 'failed' ? errorBox(j) : ''}
        <div class="s-items">${j.items.map(it => itemHTML(it, j)).join('')}</div>
        ${j.state === 'failed' ? '' : `<div class="s-go left">${confirmCancel
          ? `<span class="s-confirm"><span>Arrêter et abandonner le téléchargement\u00a0?</span><button class="btn danger" data-act="cancel-yes">Arrêter</button><button class="btn plain" data-act="cancel-no">Continuer</button></span>`
          : `${j.state === 'paused' ? `<button class="btn" data-act="resume">${ico('play')}Reprendre</button>` : j.state === 'downloading' || j.state === 'waiting' ? `<button class="btn plain" data-act="pause">${ico('pause')}Pause</button>` : ''}
             <button class="btn plain" data-act="cancel">${ico('x')}Annuler</button>`}</div>`}`;
      main.querySelectorAll('[data-act]').forEach(b => b.onclick = () => jobAct(b.dataset.act, b));
      const again = had && main.querySelector(`[data-act="${had}"]`) || (had && main.querySelector('[data-act]'));
      if (again) again.focus();
      else if (first) { const h = main.querySelector('h1'); h.tabIndex = -1; h.focus({ preventScroll: true }) }
      const s = j.state === 'failed' ? '' : head + (j.items.find(i => ACTIVE.has(i.state)) ? '\u00a0: ' + WORD[j.items.find(i => ACTIVE.has(i.state)).state] + ' ' + j.items.find(i => ACTIVE.has(i.state)).title : '');
      if (s && live.textContent !== s) live.textContent = s;
    }
    const fresh = main.querySelectorAll('.s-bar.new');
    j.items.forEach(it => { const el = main.querySelector(`[data-item="${CSS.escape(it.id)}"][data-kind="${CSS.escape(it.kind)}"]`); if (el) fillItem(el, it) });
    if (fresh.length) { void main.offsetWidth; fresh.forEach(b => b.classList.remove('new')) }   // a new screen shows the bar where it is, without growing from nothing
  }
  async function jobAct(a, b) {
    if (a === 'back') { S = await call('state').catch(() => S); S.job = null; shortfall = null; go('choose'); return }   // fresh: found[] may now mark a file as not matching
    if (a === 'cancel') { confirmCancel = true; jobView(S.job); main.querySelector('[data-act="cancel-no"]').focus(); return }
    if (a === 'cancel-no') { confirmCancel = false; jobView(S.job); return }
    if (a === 'cancel-yes') { confirmCancel = false; a = 'cancel' }
    b.disabled = true; lastAct = a;
    try { const j = await call(a, {}); if (j && j.items) S.job = j } catch { }
    if (a === 'cancel') { S = await call('state').catch(() => S); S.job = null; go(cur() ? 'manage' : 'choose'); live.textContent = 'Le téléchargement a été annulé.'; return }
    jobView(S.job);
    poll();
  }
  function poll() {
    clearTimeout(pollT);
    if (!S.job || !ACTIVE.has(S.job.state)) return;
    pollT = setTimeout(async () => {
      try { const j = await call('job'); if (j) S.job = j } catch { pollT = setTimeout(poll, 3000); return }
      if (repair && S.job && S.job.items.some(i => i.state === 'downloading' || i.state === 'unpacking')) repair.fixed = true;
      if (view !== 'job') return;
      if (S.job && S.job.state === 'done') { go('done'); return }
      jobView(S.job);
      poll();
    }, 1000);
  }

  /* ---- done */
  function doneView() {
    const j = S.job || { items: [] }, fixed = repair && repair.fixed, checked = repair && !fixed;
    const got = j.items.filter(i => i.id !== 'repair' && i.id !== 'library').map(i => esc(itemTitle(i))).join(', ').replace(/, ([^,]*)$/, ' et $1');
    main.innerHTML = `<div class="s-done">${ico('ok', 's-big')}<h1>${checked ? 'Tout va bien' : fixed ? 'Réparée' : 'Prête'}</h1>
      <p class="lead">${checked ? 'La bibliothèque a été vérifiée et est complète.' : fixed ? 'Une partie endommagée a été retéléchargée. La copie endommagée est mise de côté\u00a0; vous pouvez la supprimer dans Bibliothèque et IA locale.' : got ? `Installé\u00a0: ${got}.` : 'La bibliothèque est installée.'}</p>
      <button class="btn big" id="open">Ouvrir la bibliothèque</button><p class="s-note" id="openNote" hidden></p></div>`;
    live.textContent = checked ? 'La bibliothèque a été vérifiée.' : 'Installée. Prête à être ouverte.';
    $('#open').onclick = async () => {
      const b = $('#open'); b.disabled = true; b.textContent = 'Ouverture de votre bibliothèque…';
      const r = await call('finish', {}).catch(e => ({ error: e.message }));   // on {ok} the app relaunches itself into the library
      if (!r || r.error) { b.disabled = false; b.textContent = 'Ouvrir la bibliothèque'; const n = $('#openNote'); n.hidden = false; n.textContent = (r && r.error) || 'La bibliothèque ne s’est pas ouverte. Réessayez.' }
      else live.textContent = 'Ouverture de votre bibliothèque…';
    };
  }

  /* keyboard: Escape closes a question that is open */
  addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (confirmCancel) { confirmCancel = false; jobView(S.job); const b = main.querySelector('[data-act="cancel"]'); if (b) b.focus() }
    else if (confirmRemove || confirmOld) { const f = confirmRemove ? '#rmAi' : '#rmOld'; confirmRemove = confirmOld = false; manageView(); $(f).focus() }
  });
  /* the window comes back to the front: the job may have moved on, or a restart paused it */
  addEventListener('focus', () => { if (view === 'job') call('job').then(j => { if (j) { S.job = j; jobView(j); poll() } }).catch(() => { }) });

  load().then(() => { if (view === 'job') poll() });
})();
