/* ---------- navigation ---------- */
const TABS = [
  ['search', 'Recherche', 'search'],
  ['lists', 'Listes', 'list'],
  ['song', 'Chanson', 'music'],
  ['more', 'Plus', 'more']
];
$('#nav').innerHTML =
  '<p class="sbt">Mélod’Book</p>' +
  TABS.map(([v, l, i]) => `<button data-a="tab" data-v="${v}">${ic(i)}${l}</button>`).join('');
function show(v, fromPop) {
  if (S.view === 'edit' && v !== 'edit' && E && E.dirty && !E.leaving) {
    ask('Quitter l’éditeur sans enregistrer tes modifications ?', 'Quitter', () => {
      E.leaving = true;
      show(v, fromPop);
    });
    if (fromPop) history.pushState({ v: 'edit' }, '');
    return;
  }
  if (S.view === 'song') rememberScroll();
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
  const tv =
    {
      list: 'lists',
      import: 'search',
      edit: 'song',
      history: 'more',
      mset: 'more',
      bk: 'more',
      create: 'search'
    }[v] || v;
  $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === tv));
  render();
  if (typeof sbMeasure === 'function') sbMeasure();
  if (v === 'song') {
    const t = S.tabs.find(x => x.id === S.cur);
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
  if (!$('#modal').hidden) {
    const y = scrollY;
    closeModal();
    history.pushState({ v: S.view }, '');
    if (S.view === 'edit' && Math.abs(scrollY - y) > 1) window.scrollTo(0, y);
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
  // éditeur en mode « Attribuer les voix » : retour quitte le mode (js/26-voix.js)
  if (S.view === 'edit' && E && E.vxa) {
    vxaClose();
    history.pushState({ v: S.view }, '');
    return;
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
  else if (v === 'song') rSong();
  else if (v === 'edit') rEdit();
  else if (v === 'more' || v === 'mset') rMore();
  else if (v === 'history') rHistory();
  else if (v === 'bk') rBk();
  else if (v === 'create') rCreate();
  else if (v === 'import') rImportStatic();
  rTools();
}
