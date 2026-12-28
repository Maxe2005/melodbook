/* ---------- grand écran : affichage, menus contextuels, raccourcis ---------- */
/* Affichage : téléphone (< 700 px), tablette (700 à 1100 px), ordinateur (> 1100 px).
   Le réglage S.prefs.disp ('auto' | 'phone' | 'tablet' | 'pc') force l'un des trois sur n'importe quel appareil. */
const DISP = [
  ['auto', 'Auto'],
  ['phone', 'Téléphone'],
  ['tablet', 'Tablette'],
  ['pc', 'Ordinateur']
];
const DISPFR = { phone: 'téléphone', tablet: 'tablette', pc: 'ordinateur' };
const autoLayout = () => (innerWidth < 700 ? 'phone' : innerWidth <= 1100 ? 'tablet' : 'pc');
const layout = () => document.documentElement.dataset.lay || 'phone';
const wide = () => layout() !== 'phone';
function applyLayout() {
  const p = S.prefs.disp;
  const lay = DISPFR[p] ? p : autoLayout();
  const root = document.documentElement;
  if (root.dataset.lay !== lay) {
    root.dataset.lay = lay;
    if (typeof setStkH === 'function') setTimeout(setStkH, 0);
  }
  root.classList.toggle('nc', lay === 'pc' && !!S.prefs.navFold);
  navH();
  if (typeof applySbar === 'function') applySbar();
}
addEventListener('resize', applyLayout);
/* ordinateur : la barre latérale se replie sur les icônes (largeur de la tablette) ou se déplie, choix retenu sur l'appareil */
Object.assign(A, {
  navtog: () => {
    S.prefs.navFold = !S.prefs.navFold;
    savePrefs();
    applyLayout();
  }
});

/* menus contextuels : la carte s'ouvre près du pointeur (ou du bouton) au lieu du bas de l'écran */
function modalAt(h, x, y, top) {
  modal(h);
  if (!wide()) return;
  const m = $('#modal'),
    c = m.querySelector('.card');
  m.classList.add('ctx');
  c.setAttribute('aria-modal', 'false');
  const r = c.getBoundingClientRect(),
    pad = 8;
  c.style.left = Math.max(pad, Math.min(x, innerWidth - r.width - pad)) + 'px';
  // pas la place en dessous du bouton : la carte s'ouvre au-dessus
  if (top != null && y + r.height > innerHeight - pad) y = top - r.height - 4;
  c.style.top = Math.max(pad, Math.min(y, innerHeight - r.height - pad)) + 'px';
}
function rowMenu(id, x, y) {
  const s = S.songs.get(id);
  if (!s) return;
  modalAt(
    `${mhead(esc(s.title || 'Sans titre'), esc(s.artist || ''))}
  <button class="mi" data-a="open" data-id="${esc(s.id)}">${ic('music')}Ouvrir</button>
  <button class="mi${s.fav ? ' on' : ''}" data-a="cxfav" data-id="${esc(s.id)}">${ic('star', s.fav)}${s.fav ? 'Retirer des favoris' : 'Ajouter aux favoris'}</button>
  <button class="mi" data-a="cxlist" data-id="${esc(s.id)}">${ic('list')}Listes…</button>
  <button class="mi" data-a="cxedit" data-id="${esc(s.id)}">${grpLocked(s) ? ic('lock') + 'Verrouillée' : ic('edit') + 'Modifier'}</button>`,
    x,
    y
  );
}
Object.assign(A, {
  cxfav: b => {
    const s = S.songs.get(b.dataset.id);
    if (!s) return;
    s.fav = !s.fav;
    saveSong(s);
    closeModal();
    render();
  },
  cxlist: b => {
    closeModal();
    addtoModal(b.dataset.id);
  },
  cxedit: b => {
    const s = S.songs.get(b.dataset.id);
    if (!s) return;
    closeModal();
    openEditor(s, false);
  }
});
const editable = t =>
  t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.closest('[contenteditable]'));

/* clic droit (souris ou pavé tactile seulement : un appui long au doigt garde son comportement) */
document.addEventListener('contextmenu', e => {
  if (e.pointerType === 'touch' || !matchMedia('(any-pointer: fine)').matches) return;
  if (editable(e.target) || !$('#modal').hidden) return;
  const row = e.target.closest('[data-a=open][data-id]');
  if (row) {
    e.preventDefault();
    rowMenu(row.dataset.id, e.clientX, e.clientY);
    return;
  }
  if (S.view === 'song' && cur() && e.target.closest('#songc') && !e.target.closest('a,iframe')) {
    e.preventDefault();
    songMenu({ x: e.clientX, y: e.clientY });
  }
});

/* raccourcis clavier : / recherche, Échap ferme, Ctrl+S enregistre, Ctrl+Z / Ctrl+Y annule et rétablit */
document.addEventListener('keydown', e => {
  if (e.defaultPrevented || e.isComposing) return;
  const mod = e.ctrlKey || e.metaKey,
    k = e.key.toLowerCase(),
    inField = editable(e.target),
    modalOpen = !$('#modal').hidden;
  if (mod && !e.altKey && k === 's') {
    e.preventDefault();
    if (S.view === 'edit' && E && !modalOpen) {
      if (inField) e.target.blur();
      setTimeout(() => S.view === 'edit' && E && saveEditor(), 0);
    }
    return;
  }
  if (mod && !e.altKey && (k === 'z' || k === 'y')) {
    if (S.view !== 'edit' || !E || inField || modalOpen) return;
    e.preventDefault();
    if (k === 'y' || e.shiftKey) A.eredo();
    else A.eundo();
    return;
  }
  if (mod || e.altKey) return;
  // mode administration (chanson visitée ou du Catalogue) : pas de saut vers la Recherche, qui quitterait le mode
  if (e.key === '/' && !inField && !modalOpen && !S.adm) {
    e.preventDefault();
    if (S.view !== 'search') {
      if (S.smode !== 'songs') S.smode = 'songs';
      show('search');
    }
    const q = $('#q');
    q.focus();
    q.select();
    return;
  }
  if (e.key === 'Escape') {
    if (modalOpen) return;
    if (S.tools) {
      S.tools = false;
      rTools();
    } else if (inField) e.target.blur();
    else if (['list', 'addsongs', 'history', 'bk'].includes(S.view)) history.back();
  }
});
