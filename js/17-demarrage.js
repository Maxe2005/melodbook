/* ---------- démarrage ---------- */
(async () => {
  const ok = await DB.open();
  // mode « en ligne seulement » : stockage mixte, avant toute lecture (js/32-stockage.js)
  await stoBoot();
  try {
    let [songs, lists] = await Promise.all([DB.all('songs'), DB.all('lists')]);
    // migration 5.0 (specs 5.0, § 11) : une seule fois, avant toute lecture, après une sauvegarde complète
    try {
      const m = await mig5(songs || [], lists || []);
      if (m) [songs, lists] = [m.songs, m.lists.filter(Boolean)];
    } catch (e) {
      console.error('migration 5.0', e);
    }
    const [prefs, hist, tabs, perso, refs] = await Promise.all([
      DB.get('meta', 'prefs'),
      DB.get('meta', 'history'),
      DB.get('meta', 'tabs'),
      DB.get('meta', 'perso'),
      DB.get('meta', 'refs')
    ]);
    for (const s of songs) {
      const n = normalizeSong(s);
      if (n) S.songs.set(n.id, n);
    }
    for (const l of lists) {
      const n = normList(l);
      if (n) S.lists.set(n.id, { ...n, updated: +l.updated || n.updated });
    }
    // couche perso par famille et renvois reçus (js/22-synchro.js)
    persoBoot(perso);
    refsBoot(refs);
    cpBoot(); // familles disparues, travail de copie interrompu (js/35-copier.js)
    await vgBoot(); // groupes perdus, quittés, suppressions en cours (js/36-vie-groupe.js)
    if (prefs) Object.assign(S.prefs, prefs);
    delete S.prefs.pane; // ancien volet de gauche (supprimé en 4.0)
    if ('cols' in S.prefs) {
      // 1 colonne / 2 colonnes (avant la 4.0) devient vertical / horizontal
      if (!(prefs && prefs.flow) && S.prefs.cols === '2') S.prefs.flow = 'h';
      delete S.prefs.cols;
    }
    if (Array.isArray(hist)) S.hist = hist.filter(h => S.songs.has(h.id));
    if (tabs && Array.isArray(tabs.tabs)) {
      S.tabs = tabs.tabs.filter(t => S.songs.has(t.id)).map(t => ({ id: t.id, pin: !!t.pin, y: 0 }));
      S.cur = S.tabs.some(t => t.id === tabs.cur) ? tabs.cur : (S.tabs[0] || {}).id || null;
    }
  } catch (e) {
    console.error(e);
    toast('Lecture des données impossible');
  }
  applyLayout();
  applyView();
  if (!DB.online) bkdLoad();
  stoBootGate();
  cloudBoot();
  if (!ok) toast('Stockage indisponible : rien ne sera gardé');
  history.replaceState({ v: 'search' }, '');
  const qp = new URLSearchParams(location.search);
  if (qp.has('text') || qp.has('url') || qp.has('title')) {
    const txt = [qp.get('text') || '', qp.get('url') || ''].filter(Boolean).join('\n');
    history.replaceState({ v: 'search' }, '', location.pathname);
    resetImport();
    show('import');
    $('#imp').value = txt;
    impPreview();
    if (!impEd.t && qp.get('title')) $('#it').value = qp.get('title');
  } else if (aideFromHash()) {
    // lien direct vers une page du guide : #aide/<id> (js/30-aide.js)
  } else {
    let rv = null;
    try {
      rv = sessionStorage.getItem('sb.resume');
      sessionStorage.removeItem('sb.resume');
    } catch (e) {}
    if (rv === 'more') show('more');
    else if (rv && rv.startsWith('more:')) {
      show('more');
      S.moreSec = rv.slice(5);
      show('mset');
    } else render();
  }
  swSetup();
  try {
    if (
      navigator.storage &&
      navigator.storage.persisted &&
      !DB.online &&
      !(await navigator.storage.persisted()) &&
      S.songs.size >= 1
    )
      navigator.storage.persist().catch(() => {});
  } catch (e) {}
})();

/* ---------- mises à jour de l'app ----------
   Le service worker sert toujours une version complète et cohérente (index.html + scripts du même cache).
   Une nouvelle version s'installe en arrière-plan (fichiers relus sur le réseau, sans cache HTTP), puis prend
   la main : si rien n'a encore été touché depuis l'ouverture, la page se recharge seule ; sinon un bandeau
   propose « Recharger », pour ne pas couper une modification en cours. Vérification à l'ouverture, au retour
   dans l'app et toutes les 30 minutes. */
let swTouched = false;
function swSetup() {
  if (!('serviceWorker' in navigator) || !/^https:|^http:\/\/localhost/.test(location.href)) return;
  const sw = navigator.serviceWorker;
  const hadCtl = !!sw.controller;
  ['pointerdown', 'keydown'].forEach(ev =>
    addEventListener(ev, () => (swTouched = true), { once: true, capture: true })
  );
  let done = false;
  sw.addEventListener('controllerchange', () => {
    if (!hadCtl || done) return; // première installation : la page vient déjà du réseau
    done = true;
    S.swNew = true;
    if (!swTouched) location.reload();
    else swBanner();
  });
  sw.register('sw.js', { updateViaCache: 'none' })
    .then(reg => {
      const check = () => reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => document.hidden || check());
      setInterval(check, 30 * 60 * 1000);
    })
    .catch(() => {});
}
function swBanner() {
  const t = $('#toast');
  clearTimeout(toastT);
  t.innerHTML = `<span>Nouvelle version de l’app prête</span> · <button class="tact" data-a="swreload">Recharger</button>`;
  t.hidden = false;
}
