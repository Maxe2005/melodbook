/* ---------- démarrage ---------- */
(async () => {
  const ok = await DB.open();
  // mode « en ligne seulement » : stockage mixte, avant toute lecture (js/32-stockage.js)
  await stoBoot();
  try {
    const [songs, lists, prefs, hist, tabs] = await Promise.all([
      DB.all('songs'),
      DB.all('lists'),
      DB.get('meta', 'prefs'),
      DB.get('meta', 'history'),
      DB.get('meta', 'tabs')
    ]);
    for (const s of songs) {
      const n = normalizeSong(s);
      if (n) S.songs.set(n.id, n);
    }
    for (const l of lists)
      if (l && l.id) S.lists.set(l.id, { ...l, songIds: Array.isArray(l.songIds) ? l.songIds : [] });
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
  if ('serviceWorker' in navigator && /^https:|^http:\/\/localhost/.test(location.href))
    navigator.serviceWorker.register('sw.js').catch(() => {});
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
