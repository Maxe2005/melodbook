/* ---------- lecture sur grand écran : volet Plan et outils, vertical ou horizontal, mode scène ---------- */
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
const railMode = () =>
  sideLay() && ((S.view === 'song' && !!cur() && !S.stage) || (S.view === 'edit' && !!E)); // éditeur : js/20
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
  updFlow();
  return on;
}
function rRail() {
  if (S.view === 'edit') return rEdRail();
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
    `<div class="rhd"><p class="msec">${multi ? 'Plan' : 'Outils'}</p>${multi ? `<button class="ib" data-a="foldall" title="Tout replier ou déplier" aria-label="Tout replier ou déplier">${ic(s.parts.some(p => !FOLD.has(p.id)) ? 'up' : 'down')}</button>` : ''}<button class="ib" data-a="sideswap" title="Passer le volet ${left ? 'à droite' : 'à gauche'}" aria-label="Passer le volet ${left ? 'à droite' : 'à gauche'}">${ic('swap')}</button><button class="ib" data-a="sidetog" title="Masquer le volet (\\)" aria-label="Masquer le volet">${ic(left ? 'back' : 'right')}</button></div>${plan}<div class="rbot">${lc ? `<div class="rlist">${listNav()}</div>` : ''}${multi ? '<p class="msec">Outils</p>' : ''}<div class="rtools">${toolsHTML(s)}</div><div class="row rmore"><div class="segm rflow" title="Affichage (touche C)">${['v', 'h'].map(v => `<button data-a="flow" data-v="${v}" class="${(flowH() ? 'h' : 'v') === v ? 'on' : ''}">${v === 'h' ? ic('cols') + 'Horizontal' : ic('vflow') + 'Vertical'}</button>`).join('')}</div></div><div class="row rmore"><button class="btn" data-a="stage">${ic('stage')}Scène</button></div></div>`;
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

/* ---------- affichage vertical ou horizontal (specs 4.0, 1.2 et 1.3) ----------
   Réglage flow : 'v' (vertical, défaut) ou 'h' (horizontal) ; align : 'l', 'c' (défaut) ou 'r'.
   Vertical : la chanson est un bloc de la largeur de sa ligne la plus large, calé à gauche, au milieu
   ou à droite. Horizontal : colonnes de la hauteur de l'écran, côte à côte, défilement horizontal
   continu avec un aimant qui cale une colonne sur le bord gauche. Téléphone : toujours vertical,
   comme avant. Les grilles et les portées prennent la largeur de la ligne de paroles la plus large. */
ICONS.vflow = 'M7 4h10v16H7zM10 8h4M10 12h4M10 16h4';
const FGAP = 40; // espace entre deux colonnes en horizontal
const flowBig = () => layout() !== 'phone';
const flowH = () => flowBig() && S.prefs.flow === 'h';
const flowEl = () => $('#songc .sbx.fh'); // le cadre qui défile en horizontal
const flowStep = x => (+x.dataset.cw || x.clientWidth) + FGAP;
/* largeur de référence de la chanson : sa ligne de paroles (ou d'accords) la plus large, au moins
   la largeur lisible des grilles (4 cases) et des portées (nombre de mesures par ligne) */
function flowMeasure(sb) {
  sb.classList.add('fmeas');
  const x0 = sb.getBoundingClientRect().left,
    fs = parseFloat(getComputedStyle(sb).fontSize) || 17;
  let w = 0;
  sb.querySelectorAll('.cl, .ly, .cmt, .tab, .ph').forEach(e => {
    w = Math.max(w, e.getBoundingClientRect().right - x0);
  });
  const pr = document.createElement('span');
  pr.style.cssText = 'position:absolute;visibility:hidden;width:10ch';
  sb.appendChild(pr);
  const ch = pr.getBoundingClientRect().width / 10 || fs * 0.55;
  pr.remove();
  sb.classList.remove('fmeas');
  const s = cur();
  if (s && s.parts.some(p => p.kind !== 'staff' && p.lines.some(l => l.k === 'bars')))
    w = Math.max(w, 16 * fs + 20); // 4 cases de 4 em au moins
  if (s)
    s.parts.forEach((p, pi) => {
      if (p.kind === 'staff' && !staffEmpty(p)) w = Math.max(w, staffMinW(s, pi) + 20);
    });
  if (!w) w = 32 * ch;
  sb.dataset.lw = Math.ceil(w + 4);
  sb.dataset.ch = ch;
}
/* largeur minimale d'une portée : clé et armure, puis 80 px par mesure, jusqu'à 4 mesures par ligne
   (au-delà, abcjs passe à la ligne : option wrap dans renderStaffs) */
function staffMinW(s, pi) {
  let n = 1;
  try {
    n = (staffAbc(s.parts[pi].staff, stfOpts(s, pi)).abc.match(/\|/g) || []).length || 1;
  } catch (e) {}
  return 60 + 80 * Math.min(n, 4);
}
/* bas de la zone de lecture : le bord de l'écran, ou le haut de la barre du plan en bas */
function flowBottom() {
  const d = $('#dock');
  return d && !d.hidden && d.offsetHeight
    ? Math.min(innerHeight, d.getBoundingClientRect().top)
    : innerHeight;
}
/* En horizontal, .sb est une colonne de largeur fixe et de la hauteur de l'écran ; les colonnes
   suivantes débordent à droite dans le cadre .sbx, qui défile : on voit autant de colonnes que la
   largeur le permet. */
function updFlow() {
  const sb = $('#songc .sb'),
    bx = sb && sb.parentElement;
  document.body.classList.toggle('fh', !!sb && S.view === 'song' && flowH());
  if (!sb) return;
  const big = flowBig(),
    h = flowH();
  sb.classList.toggle('fv', big && !h);
  bx.classList.toggle('fh', h);
  sb.dataset.al = S.prefs.align || 'c';
  if (!big) {
    sb.style.width = sb.style.height = '';
    return;
  }
  if (!sb.dataset.lw) flowMeasure(sb);
  const lw = +sb.dataset.lw,
    ch = +sb.dataset.ch;
  if (!h) {
    sb.style.height = '';
    sb.style.width = lw + 'px';
    staffRefit(sb);
    return;
  }
  const avail = bx.clientWidth,
    cw = Math.floor(Math.min(avail, Math.max(28 * ch, Math.min(lw, 60 * ch)))),
    moved = bx.dataset.aw && +bx.dataset.aw !== avail;
  bx.dataset.cw = cw;
  bx.dataset.aw = avail;
  sb.style.width = cw + 'px';
  const top = sb.getBoundingClientRect().top + scrollY;
  sb.style.height = Math.max(260, flowBottom() - top - 14) + 'px';
  staffRefit(sb);
  // volet ouvert ou fermé : la place change, on reste sur la même ligne
  if (moved && flowA) flowShow(flowA);
  if (!bx.dataset.fl) {
    bx.dataset.fl = 1;
    bx.addEventListener(
      'scroll',
      () => {
        updateMapActive();
        flowMark();
        flowSnapLater();
      },
      { passive: true }
    );
    bx.addEventListener(
      'wheel',
      e => {
        if (!bx.classList.contains('fh') || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
        e.preventDefault();
        bx.scrollLeft += e.deltaY;
      },
      { passive: false }
    );
    bx.addEventListener('touchstart', () => (flowTouch = true), { passive: true });
    bx.addEventListener('touchend', () => {
      flowTouch = false;
      flowSnapLater();
    });
  }
}
/* portées : redessinées si leur place a changé de largeur (volet ouvert ou fermé, tablette qui tourne) */
function staffRefit(sb) {
  const s = cur();
  if (
    !s ||
    ![...sb.querySelectorAll('.stfv[data-sw]')].some(e => Math.abs(e.clientWidth - 14 - e.dataset.sw) > 16)
  )
    return;
  S.stfP = renderStaffs(sb, s, s.shift || 0, true);
}
/* aimant : une fois le défilement arrêté, une colonne se cale sur le bord gauche */
let flowSnapT = 0,
  flowTouch = false;
function flowSnapLater() {
  clearTimeout(flowSnapT);
  flowSnapT = setTimeout(() => {
    const sb = flowEl();
    if (!sb || S.scroll || flowTouch) return;
    const st = flowStep(sb),
      max = sb.scrollWidth - sb.clientWidth,
      x = Math.min(max, Math.round(sb.scrollLeft / st) * st);
    if (Math.abs(x - sb.scrollLeft) > 1 && sb.scrollLeft < max - 1)
      sb.scrollTo({ left: x, behavior: 'smooth' });
  }, 160);
}
/* avance ou recule de n colonnes ; renvoie false au bord (début ou fin), null hors horizontal */
function flowTurn(dir, n = 1) {
  const sb = flowEl();
  if (!sb) return null;
  const st = flowStep(sb),
    max = sb.scrollWidth - sb.clientWidth - 2;
  if ((dir > 0 && sb.scrollLeft >= max) || (dir < 0 && sb.scrollLeft <= 0)) return false;
  sb.scrollTo({ left: (Math.round(sb.scrollLeft / st) + dir * n) * st, behavior: 'smooth' });
  return true;
}
/* amène la colonne qui contient el sur le bord gauche (horizontal seulement) */
function flowGoto(el, smooth = true) {
  const sb = flowEl();
  if (!sb || !el || !sb.contains(el)) return false;
  const st = flowStep(sb),
    x = el.getBoundingClientRect().left - sb.getBoundingClientRect().left + sb.scrollLeft;
  sb.scrollTo({ left: Math.floor((x + 5) / st) * st, behavior: smooth ? 'smooth' : 'instant' });
  return true;
}
/* ligne en cours de lecture : la première visible (gardée quand la tablette tourne ou au changement
   d'affichage) */
function flowAnchor() {
  const sb = $('#songc .sb'),
    bx = flowEl();
  if (!sb) return null;
  const els = sb.querySelectorAll('.ln, .part');
  if (bx) {
    const x = bx.getBoundingClientRect().left - 4;
    for (const e of els) if (e.classList.contains('ln') && e.getBoundingClientRect().left >= x) return e;
    return null;
  }
  const lim = ($('#stk') || { offsetHeight: 0 }).offsetHeight + 4;
  for (const e of els) if (e.classList.contains('ln') && e.getBoundingClientRect().bottom > lim) return e;
  return null;
}
const anchorKey = e => (e ? S.cur + '|' + e.dataset.pi + ':' + e.dataset.li : null);
const anchorEl = k => {
  const m = k && k.match(/^(.*)\|(\d+):(\d+)$/);
  if (!m || m[1] !== String(S.cur)) return null;
  const [, , pi, li] = m;
  return $(`#songc .sb .ln[data-pi="${pi}"][data-li="${li}"]`);
};
function flowShow(k) {
  const el = anchorEl(k);
  if (!el || flowGoto(el, false)) return;
  const y = el.getBoundingClientRect().top + scrollY - ($('#stk') || { offsetHeight: 0 }).offsetHeight - 6;
  window.scrollTo(0, Math.max(0, y));
}
let flowA = null,
  flowDim = '',
  flowRaf = 0;
function flowMark() {
  cancelAnimationFrame(flowRaf);
  flowRaf = requestAnimationFrame(() => {
    // pendant une rotation, la page bouge seule : on garde la ligne d'avant
    if (S.view !== 'song' || flowDim !== innerWidth + 'x' + innerHeight) return;
    flowA = anchorKey(flowAnchor());
  });
}
addEventListener('scroll', flowMark, { passive: true });
function flowSet(v) {
  const k = anchorKey(flowAnchor());
  S.prefs.flow = v;
  savePrefs();
  updFlow();
  rTools();
  flowShow(k);
  flowA = k;
}
addEventListener('resize', () => {
  if (S.view !== 'song') return;
  const k = flowA;
  // tablette qui tourne (réglage Auto) : on passe du volet à la barre du bas, ou l'inverse
  const on = railMode();
  if (railWas !== null && on !== railWas) {
    S.tools = false;
    rSong();
    rTools();
  } else railSync();
  updFlow();
  flowDim = innerWidth + 'x' + innerHeight;
  // les portées se redessinent à la nouvelle largeur : on recale la ligne une fois qu'elles sont prêtes
  if (k) Promise.resolve(S.stfP).then(() => requestAnimationFrame(() => flowShow(k)));
});
flowDim = innerWidth + 'x' + innerHeight;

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
  const sb = flowEl(),
    c2 = flowTurn(dir, sb ? Math.max(1, Math.floor((sb.clientWidth + FGAP) / flowStep(sb))) : 1);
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
  flow: b => flowSet(b.dataset.v === 'h' ? 'h' : 'v'),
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
/* hors scène, en horizontal : flèches gauche / droite et Page suivante / précédente = une colonne */
document.addEventListener('keydown', e => {
  if (S.stage || S.view !== 'song' || !flowEl() || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!$('#modal').hidden || editable(e.target)) return;
  const n = ['PageDown', 'ArrowRight'].includes(e.key),
    p = ['PageUp', 'ArrowLeft'].includes(e.key);
  if (!n && !p) return;
  e.preventDefault();
  flowTurn(n ? 1 : -1);
});
/* C bascule entre vertical et horizontal (tablette et ordinateur) */
document.addEventListener('keydown', e => {
  if (e.key.toLowerCase() !== 'c' || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  if (S.view !== 'song' || !cur() || !flowBig() || !$('#modal').hidden || editable(e.target)) return;
  e.preventDefault();
  flowSet(flowH() ? 'v' : 'h');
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
