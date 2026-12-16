/* ---------- lecture sur grand écran : volet Plan et outils, colonnes, mode scène ---------- */
/* Sur ordinateur (et sur tablette selon le réglage tabletTools), la page chanson a un volet latéral
   fixe (#rail), à droite (défaut) ou à gauche (réglage sidePane) : en haut le plan des parties, qui
   défile seul ; en bas, toujours visibles, la navigation de liste et les outils. Le volet se masque
   (bouton ou touche \) ; un petit bouton au bord de l'écran (#railo) le rouvre. */
ICONS.swap = 'M4 7h15M16 4l3 3-3 3M20 17H5M8 14l-3 3 3 3';
/* tablette : 'auto' (volet en paysage, barre du plan en bas en portrait), 'pane' ou 'bottom' */
const tabletPane = () => {
  const t = S.prefs.tabletTools || 'auto';
  return t === 'pane' || (t === 'auto' && innerWidth > innerHeight);
};
const sideLay = () => layout() === 'pc' || (layout() === 'tablet' && tabletPane());
const railMode = () => sideLay() && S.view === 'song' && !!cur() && !S.stage;
const railOpen = () => S.prefs.sideOpen !== false;
let railWas = null; // dernier état du volet, pour repérer une tablette qui tourne
function railSync() {
  const on = railMode(),
    open = on && railOpen();
  const b = document.body;
  railWas = on;
  b.classList.toggle('rl', open);
  b.classList.toggle('rlh', on && !open);
  b.classList.toggle('rleft', S.prefs.sidePane === 'left');
  $('#rail').hidden = !open;
  const o = $('#railo');
  o.hidden = !on || open;
  if (on && !open) o.innerHTML = ic(S.prefs.sidePane === 'left' ? 'right' : 'back');
  if (open) rRail();
  else $('#rail').innerHTML = '';
  updCols();
  return on;
}
function rRail() {
  const s = cur(),
    lc = listCtxOk(),
    left = S.prefs.sidePane === 'left',
    multi = s.parts.length > 1,
    old = $('#rail .rplan'),
    st = old ? old.scrollTop : 0;
  const plan = multi
    ? `<div class="rplan">${s.parts
        .map(
          (p, pi) =>
            `<button data-a="goto" data-pi="${pi}" style="--pc:${pcol(p)}"><span>${p.mod && pi > 0 ? '↗ ' : ''}${esc(p.name)}</span>${p.rep > 1 ? '<small>×' + p.rep + '</small>' : ''}</button>`
        )
        .join('')}</div>`
    : '<div class="rplan"></div>';
  $('#rail').innerHTML =
    `<div class="rhd"><p class="msec">${multi ? 'Plan' : 'Outils'}</p>${multi ? `<button class="ib" data-a="foldall" title="Tout replier ou déplier" aria-label="Tout replier ou déplier">${ic(s.parts.some(p => !FOLD.has(p.id)) ? 'up' : 'down')}</button>` : ''}<button class="ib" data-a="sideswap" title="Passer le volet ${left ? 'à droite' : 'à gauche'}" aria-label="Passer le volet ${left ? 'à droite' : 'à gauche'}">${ic('swap')}</button><button class="ib" data-a="sidetog" title="Masquer le volet (\\)" aria-label="Masquer le volet">${ic(left ? 'back' : 'right')}</button></div>${plan}<div class="rbot">${lc ? `<div class="rlist">${listNav()}</div>` : ''}${multi ? '<p class="msec">Outils</p>' : ''}<div class="rtools">${toolsHTML(s)}</div>${colsOn() ? `<div class="row rpg"><button class="btn" data-a="pgprev" aria-label="Page précédente">${ic('back')}</button><span class="sm" id="c2pg"></span><button class="btn" data-a="pgnext" aria-label="Page suivante">${ic('right')}</button></div>` : ''}<div class="row rmore"><button class="btn" data-a="colstog" title="${colsOn() ? 'Lire sur 1 colonne' : 'Lire sur 2 colonnes'}">${ic('cols')}${colsOn() ? '1 col.' : '2 col.'}</button><button class="btn" data-a="stage">${ic('stage')}Scène</button></div></div>`;
  const np = $('#rail .rplan');
  if (np) np.scrollTop = st;
  updateMapActive();
}
/* garde la partie surlignée visible dans le plan, sans faire défiler la page */
function railPlanFollow() {
  const pl = $('#rail .rplan'),
    b = pl && pl.querySelector('.on');
  if (!b || pl.scrollHeight <= pl.clientHeight) return;
  const t = b.offsetTop - pl.offsetTop,
    pad = 30;
  if (t < pl.scrollTop + pad) pl.scrollTop = Math.max(0, t - pad);
  else if (t + b.offsetHeight > pl.scrollTop + pl.clientHeight - pad)
    pl.scrollTop = t + b.offsetHeight - pl.clientHeight + pad;
}

/* colonnes : Auto (2 colonnes sur grand écran en paysage, s'il y a la place), 1 ou 2 colonnes */
const colsOn = () => {
  const c = S.prefs.cols || 'auto';
  if (c === '2') return true;
  if (c === '1') return false;
  const sb = $('#songc .sb');
  return wide() && innerWidth > innerHeight && !!sb && sb.parentElement.clientWidth >= 720;
};
/* En 2 colonnes, la chanson est mise en pages : chaque page fait la hauteur de l'écran,
   les colonnes suivantes se rangent à droite et l'on tourne la page horizontalement. */
const C2GAP = 40;
function updCols() {
  const sb = $('#songc .sb');
  if (!sb) return;
  const on = colsOn();
  sb.classList.toggle('c2', on);
  if (!on) {
    sb.style.height = '';
    return;
  }
  const top = sb.getBoundingClientRect().top + scrollY;
  sb.style.height = Math.max(260, innerHeight - top - 14) + 'px';
  if (!sb.dataset.c2) {
    sb.dataset.c2 = 1;
    sb.addEventListener('scroll', updateMapActive, { passive: true });
    sb.addEventListener(
      'wheel',
      e => {
        if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || !sb.classList.contains('c2')) return;
        e.preventDefault();
        sb.scrollLeft += e.deltaY;
      },
      { passive: false }
    );
  }
  c2Pager();
}
const c2El = () => $('#songc .sb.c2');
const c2Step = sb => sb.clientWidth + C2GAP;
function c2Pager() {
  const sb = c2El(),
    el = $('#c2pg');
  if (!el) return;
  if (!sb) {
    el.textContent = '';
    return;
  }
  const st = c2Step(sb),
    n = Math.max(1, Math.round((sb.scrollWidth + C2GAP) / st)),
    i = Math.min(n, Math.round(sb.scrollLeft / st) + 1);
  el.textContent = `Page ${i} sur ${n}`;
}
/* tourne une page en 2 colonnes ; renvoie false au bord (début ou fin) */
function c2Turn(dir) {
  const sb = c2El();
  if (!sb) return null;
  const st = c2Step(sb),
    max = sb.scrollWidth - sb.clientWidth - 2;
  if ((dir > 0 && sb.scrollLeft >= max) || (dir < 0 && sb.scrollLeft <= 0)) return false;
  sb.scrollTo({ left: Math.round(sb.scrollLeft / st + dir) * st, behavior: 'smooth' });
  setTimeout(c2Pager, 400);
  return true;
}
function c2Goto(el) {
  const sb = c2El();
  if (!sb || !sb.contains(el)) return false;
  const st = c2Step(sb),
    x = el.getBoundingClientRect().left - sb.getBoundingClientRect().left + sb.scrollLeft;
  sb.scrollTo({ left: Math.floor((x + 5) / st) * st, behavior: 'smooth' });
  setTimeout(c2Pager, 400);
  return true;
}
addEventListener('resize', () => {
  if (S.view !== 'song') return;
  // tablette qui tourne (réglage Auto) : on passe du volet à la barre du bas, ou l'inverse
  const on = railMode();
  if (railWas !== null && on !== railWas) {
    S.tools = false;
    rSong();
    rTools();
  } else railSync();
  updCols();
});

/* mode scène : plein écran, sans menus ; pédale Bluetooth ou clavier pour tourner les pages */
function stageOn(on) {
  S.stage = on;
  document.body.classList.toggle('stage', on);
  if (on) {
    S.tools = false;
    try {
      document.documentElement.requestFullscreen &&
        document.documentElement.requestFullscreen().catch(() => {});
    } catch (e) {}
  } else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  $('#stagebar').hidden = !on;
  rSong();
  rTools();
  if (on) toast('Mode scène : pédale, flèches ou toucher les bords pour tourner les pages');
}
function pageTurn(dir) {
  const c2 = c2Turn(dir);
  if (c2) return;
  const h = innerHeight * 0.85,
    atEnd = c2 === false ? dir > 0 : innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
  if (dir > 0 && atEnd) {
    const lc = listCtxOk();
    const ids = lc ? lc.l.songIds : [];
    if (lc) {
      for (let i = lc.c.idx + 1; i < ids.length; i++)
        if (S.songs.has(ids[i])) {
          A.lgo({ dataset: { i } });
          toast(S.songs.get(ids[i]).title);
          return;
        }
    }
    toast('Fin de la chanson');
    return;
  }
  if (dir < 0 && (c2 === false || scrollY <= 0)) return;
  window.scrollBy({ top: dir * h, behavior: 'smooth' });
}
Object.assign(A, {
  sidetog: () => {
    S.prefs.sideOpen = !railOpen();
    savePrefs();
    rTools();
  },
  sideswap: () => {
    S.prefs.sidePane = S.prefs.sidePane === 'left' ? 'right' : 'left';
    savePrefs();
    rTools();
  },
  colstog: () => {
    S.prefs.cols = colsOn() ? '1' : '2';
    savePrefs();
    updCols();
    rTools();
  },
  stage: () => {
    closeModal();
    stageOn(true);
  },
  stageoff: () => stageOn(false),
  pgprev: () => pageTurn(-1),
  pgnext: () => pageTurn(1)
});
/* \ masque ou rouvre le volet Plan et outils (AltGr+8 sur un clavier AZERTY : Ctrl et Alt acceptés) */
document.addEventListener('keydown', e => {
  if (e.key !== '\\' || e.metaKey || e.isComposing || !railMode()) return;
  if (!$('#modal').hidden || editable(e.target)) return;
  e.preventDefault();
  A.sidetog();
});
/* hors scène, en 2 colonnes : Page suivante / précédente et flèches gauche / droite tournent les pages */
document.addEventListener('keydown', e => {
  if (S.stage || S.view !== 'song' || !c2El() || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!$('#modal').hidden || editable(e.target)) return;
  const n = ['PageDown', 'ArrowRight'].includes(e.key),
    p = ['PageUp', 'ArrowLeft'].includes(e.key);
  if (!n && !p) return;
  e.preventDefault();
  pageTurn(n ? 1 : -1);
});
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && S.stage) stageOn(false);
});
const PEDAL_NEXT = ['PageDown', 'ArrowDown', 'ArrowRight', ' ', 'Enter'],
  PEDAL_PREV = ['PageUp', 'ArrowUp', 'ArrowLeft'];
document.addEventListener(
  'keydown',
  e => {
    if (!S.stage || S.view !== 'song' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!$('#modal').hidden) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      stageOn(false);
      return;
    }
    const n = PEDAL_NEXT.includes(e.key) && !(e.key === ' ' && e.shiftKey),
      p = PEDAL_PREV.includes(e.key) || (e.key === ' ' && e.shiftKey);
    if (!n && !p) return;
    e.preventDefault();
    e.stopPropagation();
    pageTurn(n ? 1 : -1);
  },
  true
);
/* en scène, toucher le tiers gauche recule, le reste avance (les accords ne s'ouvrent pas) */
document.addEventListener(
  'click',
  e => {
    if (!S.stage || S.view !== 'song' || e.target.closest('#stagebar,#modal,a,iframe,#vid')) return;
    e.preventDefault();
    e.stopPropagation();
    pageTurn(e.clientX < innerWidth / 3 ? -1 : 1);
  },
  true
);
