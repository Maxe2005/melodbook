/* ---------- navigation ---------- */
const TABS = [
  ['search', 'Recherche', 'search'],
  ['lists', 'Listes', 'list'],
  ['song', 'Chanson', 'music'],
  ['more', 'Plus', 'more']
];
/* barre d'onglets : en mode administration (specs 5.5, § 2), js/40-admin.js pose S.adm et ADM_TABS (Utilisateurs,
   Catalogue, Groupes, Journal) ; navBuild() redessine la barre à chaque bascule */
function navBuild() {
  const adm = !!S.adm && typeof ADM_TABS !== 'undefined';
  $('#nav').innerHTML =
    '<p class="sbt">Mélod’Book</p>' +
    (adm
      ? ADM_TABS.map(
          ([k, l, i]) => `<button data-a="admtab" data-v="adm" data-k="${k}">${ic(i)}${l}</button>`
        )
      : TABS.map(([v, l, i]) => `<button data-a="tab" data-v="${v}">${ic(i)}${l}</button>`)
    ).join('') +
    // 5e onglet, tout à droite, réservé au super admin : bascule entre le mode normal et le mode administration
    (typeof isSuperUser === 'function' && isSuperUser()
      ? `<button data-a="admsw" class="admsw">${ic(adm ? 'exit' : 'lock')}${adm ? 'Normal' : 'Admin'}</button>`
      : '') +
    // ordinateur : petit chevron en bas pour replier la barre sur les icônes (comme en tablette) ou la déplier
    `<button data-a="navtog" class="navtog" aria-label="Replier ou déplier la barre">${ic('back')}</button>`;
  document.body.classList.toggle('adm', adm);
  S.navSu = typeof isSuperUser === 'function' && isSuperUser();
  navOn();
  if (typeof reqBadge === 'function') reqBadge();
}
/* onglet allumé selon la vue ; en mode administration, une chanson ouverte depuis le Catalogue allume le Catalogue */
function navOn() {
  const v = S.view;
  if (S.adm && typeof ADM !== 'undefined') {
    const k = v === 'adm' || S.vis ? ADM.sec : 'cat';
    $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.k === k));
  } else {
    const tv =
      {
        list: 'lists',
        addsongs: 'lists',
        import: 'search',
        edit: 'song',
        history: 'more',
        mset: 'more',
        bk: 'more',
        create: 'search'
      }[v] || v;
    $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === tv));
  }
  if (typeof admBar === 'function') admBar();
}
navBuild();
function show(v, fromPop) {
  // page de comparaison ou de fusion ouverte par-dessus la vue (js/24-diff.js) : changer de vue la ferme
  if (S.cmp && cmpGuard(() => show(v, fromPop))) return;
  if (S.view === 'edit' && v !== 'edit' && E && E.dirty && !E.leaving) {
    ask('Quitter l’éditeur sans enregistrer tes modifications ?', 'Quitter', () => {
      E.leaving = true;
      show(v, fromPop);
    });
    if (fromPop) history.pushState({ v: 'edit' }, '');
    return;
  }
  // chanson visitée (specs 5.11, § 3.1) : quitter la vue Chanson termine la visite
  // page de comparaison ou de publication (specs 5.11, § 4) : elle ne survit qu'à la vue Administration, la visite reste ouverte derrière
  if (S.admPg && v !== 'adm' && typeof admPgDrop === 'function') admPgDrop();
  const wasVis = !!S.vis;
  if (S.vis && v !== 'song' && !(v === 'adm' && S.admPg) && typeof visEnd === 'function') visEnd();
  // mode administration : seuls ses onglets et la chanson ouverte depuis le Catalogue (et son éditeur) y restent ;
  // toute autre vue (retour de l'appareil jusqu'à Plus, par exemple) ramène en mode normal
  if (S.adm && !['adm', 'song', 'edit'].includes(v)) {
    S.adm = false;
    if (typeof admAccApply === 'function') admAccApply();
    navBuild();
  }
  if (S.view === 'song' && !wasVis) rememberScroll();
  // sous-page Plus : sa position de défilement est gardée pour que l'onglet Plus la rouvre (specs 4.3, 1)
  if (S.view === 'mset' && v !== 'mset') S.moreY = scrollY;
  // la page principale de Plus oublie la sous-page ouverte
  if (v === 'more') S.moreSec = null;
  if (typeof GP !== 'undefined' && v !== 'mset') GP.open = null;
  if (v !== 'song') {
    stopScroll();
    S.tools = false;
    S.annot = false;
    S.learn = false;
    document.body.classList.remove('learn');
  }
  if (v !== 'song' && S.stage) {
    S.stage = false;
    document.body.classList.remove('stage');
    $('#stagebar').hidden = true;
    $('#stagegear').hidden = true;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  if (v !== 'edit') closeTimer(true);
  if (staffPlayStop && v !== S.view) staffPlayStop();
  if (S.view !== v && !fromPop) history.pushState({ v }, '');
  S.view = v;
  if (v !== 'song' && v !== 'edit') {
    $('#dock').hidden = true;
    document.body.classList.remove('dk');
  }
  $$('.view').forEach(e => (e.hidden = e.id !== 'v-' + v));
  navOn();
  render();
  if (typeof sbMeasure === 'function') sbMeasure();
  if (v === 'song') {
    const t = !S.vis && S.tabs.find(x => x.id === S.cur);
    window.scrollTo(0, (t && t.y) || 0);
  } else window.scrollTo(0, 0);
  moreRestore();
}
/* rouvre la sous-page Plus à la position gardée (S.moreRestore, posée par l'onglet Plus) ; une sous-page
   « Sauvegardes » attend son rendu asynchrone et est restaurée à ce moment-là (js/13) */
function moreRestore() {
  if (S.moreRestore == null || S.view !== 'mset') return;
  window.scrollTo(0, S.moreRestore);
  if (S.moreSec !== 'sauve') S.moreRestore = null;
}
/* le défilement est géré par l'app (show, keepScroll) : le navigateur ne doit pas le restaurer au retour,
   sinon fermer une fenêtre de l'éditeur par le retour de l'appareil renvoyait en haut de la chanson */
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
window.addEventListener('popstate', e => {
  // aide en contexte, visite guidée, chapitre du guide (js/30-aide.js) : avant tout le reste
  if (typeof aidePop === 'function' && aidePop()) return;
  if (!$('#modal').hidden) {
    const y = scrollY;
    closeModal();
    history.pushState({ v: S.view }, '');
    if (S.view === 'edit' && Math.abs(scrollY - y) > 1) window.scrollTo(0, y);
    return;
  }
  // page de comparaison ou de fusion : le retour revient à l'écran d'origine (ou à la fenêtre qui l'a ouverte)
  if (S.cmp) {
    history.pushState({ v: S.view }, '');
    cmpBack();
    return;
  }
  // volet d'accords ouvert (ordinateur, tablette) : le retour le replie (js/20)
  if (typeof cpBack === 'function' && cpBack()) {
    history.pushState({ v: S.view }, '');
    return;
  }
  if (S.tools) {
    S.tools = false;
    rTools();
    history.pushState({ v: S.view }, '');
    return;
  }
  // page « Importer le minutage » du mode Minutage : le retour revient au minutage (js/41-paroles-synchro.js)
  if (S.view === 'edit' && E && E.lrp) {
    if (S.lr && S.lr.plan && E.lrp.title === 'Différences') lrReport();
    else if (S.lr && S.lr.pick && /Minutage trouvé/.test(E.lrp.title)) lrModal();
    else lrClose();
    history.pushState({ v: S.view }, '');
    return;
  }
  // éditeur en mode « Attribuer les voix » : retour quitte le mode (js/26-voix.js)
  if (S.view === 'edit' && E && E.vxa) {
    vxaClose();
    history.pushState({ v: S.view }, '');
    return;
  }
  if (typeof aidePopState === 'function') aidePopState(e.state);
  // chansons d'un groupe (js/25-groupe.js) : depuis la chanson, le retour rouvre la liste ; depuis la liste, la page du groupe
  if (e.state && e.state.v === 'mset') {
    if (e.state.gs && S.gpFrom && gpData(S.gpFrom.gid)) {
      GP.open = S.gpFrom.gid;
      GP.songs = true;
      S.moreSec = 'compte';
    } else if (GP.songs) GP.songs = false;
    if (!e.state.gi) GP.inv = false;
  }
  // sous-page (Pastilles, Polices, Couleurs) ouverte depuis Apparence : le retour revient à Apparence
  if (
    S.view === 'mset' &&
    ['pastilles', 'polices', 'couleurs'].includes(S.moreSec) &&
    e.state &&
    e.state.v === 'mset' &&
    e.state.sec !== S.moreSec
  )
    S.moreSec = 'appar';
  // page d'un tag : le retour revient à Mes tags ; Mes tags ouverte depuis Bibliothèque : le retour y revient (js/43-tags.js)
  if (S.view === 'mset' && e.state && e.state.v === 'mset') {
    if (S.moreSec === 'tag' && e.state.sec !== 'tag') S.moreSec = 'tags';
    else if (S.moreSec === 'tags' && S.tgFrom === 'biblio' && e.state.sec !== 'tags') S.moreSec = 'biblio';
  }
  show((e.state && e.state.v) || 'search', true);
});
function render() {
  if (typeof persoRefresh === 'function') persoRefresh(); // surlignage changé par la synchro du compte
  const v = S.view;
  document.body.classList.toggle('an', v === 'song' && S.annot);
  if (v === 'search') rSearch();
  else if (v === 'lists') rLists();
  else if (v === 'list') rList();
  else if (v === 'addsongs') rAddSongs();
  else if (v === 'song') rSong();
  else if (v === 'edit') rEdit();
  else if (v === 'more' || v === 'mset') rMore();
  else if (v === 'history') rHistory();
  else if (v === 'bk') rBk();
  else if (v === 'create') rCreate();
  else if (v === 'import') rImportStatic();
  else if (v === 'adm' && typeof rAdmin === 'function') rAdmin(); // mode administration (js/40-admin.js)
  rTools();
}
