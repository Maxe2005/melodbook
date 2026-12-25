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
  sideLay() && ((S.view === 'song' && !!cur() && !S.stage && !isEmptySong(cur())) || (S.view === 'edit' && !!E)); // éditeur : js/20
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
  railWSync(open);
  updFlow();
  return on;
}

/* ---------- largeur du volet (specs 4.1, 1.5) ----------
   Le bord intérieur du volet (#railr, poignée de 8 px visible au survol) se tire à la souris ou au doigt,
   entre 220 et 480 px ; un double-clic revient à 260 px ; Alt+← / Alt+→ déplacent le bord de 20 px.
   Largeur retenue sur l'appareil, une par affichage : S.prefs.railW = {pc, tablet} (pas dans le compte). */
const RW_MIN = 220,
  RW_MAX = 480,
  RW_DEF = 260,
  RW_STEP = 20;
const railLay = () => (layout() === 'pc' ? 'pc' : 'tablet');
const rwClamp = v => Math.round(Math.max(RW_MIN, Math.min(RW_MAX, v)));
function railW() {
  const all = S.prefs.railW && typeof S.prefs.railW === 'object' ? S.prefs.railW : {},
    v = +all[railLay()];
  return isFinite(v) && v > 0 ? rwClamp(v) : RW_DEF;
}
let railWNow = 0;
/* pose la largeur (variable --rw) et place la poignée ; open = volet ouvert */
function railWSync(open, w) {
  const r = $('#railr');
  if (r) r.hidden = !open;
  if (!open) return;
  w = w || railW();
  railWNow = w;
  document.body.style.setProperty('--rw', w + 'px');
  if (r) {
    r.setAttribute('aria-valuenow', w);
    r.setAttribute('aria-valuetext', w + ' pixels');
  }
}
/* nouvelle largeur : colonnes recalculées (comme une tablette qui tourne), vidéo recalée ; save = retenue */
let railWRaf = 0;
function railWSet(w, save) {
  w = rwClamp(w);
  if (w !== railWNow) {
    railWSync(true, w);
    cancelAnimationFrame(railWRaf);
    railWRaf = requestAnimationFrame(() => {
      updFlow();
      if (typeof vfLater === 'function') vfLater();
    });
  }
  if (save) {
    const all = S.prefs.railW && typeof S.prefs.railW === 'object' ? S.prefs.railW : {};
    if (all[railLay()] !== w) {
      S.prefs.railW = { ...all, [railLay()]: w };
      savePrefs();
    }
  }
}
/* signe du déplacement : volet à droite, tirer vers la gauche l'élargit */
const rwDir = () => (S.prefs.sidePane === 'left' ? 1 : -1);
let RWD = null;
document.addEventListener('pointerdown', e => {
  const r = e.target.closest && e.target.closest('#railr');
  if (!r || e.button > 0) return;
  e.preventDefault();
  RWD = { x: e.clientX, w: railWNow || railW(), id: e.pointerId };
  try {
    r.setPointerCapture(e.pointerId);
  } catch (er) {}
  document.body.classList.add('rwdrag');
});
document.addEventListener('pointermove', e => {
  if (!RWD || e.pointerId !== RWD.id) return;
  railWSet(RWD.w + rwDir() * (e.clientX - RWD.x), false);
});
const rwEnd = () => {
  if (!RWD) return;
  RWD = null;
  document.body.classList.remove('rwdrag');
  railWSet(railWNow, true);
};
document.addEventListener('pointerup', rwEnd);
document.addEventListener('pointercancel', rwEnd);
document.addEventListener('dblclick', e => {
  if (e.target.closest && e.target.closest('#railr')) railWSet(RW_DEF, true);
});
/* Alt+← / Alt+→ partout (le bord du volet suit la flèche) ; ← → seules quand la poignée a le focus */
document.addEventListener('keydown', e => {
  if (!['ArrowLeft', 'ArrowRight'].includes(e.key) || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const onGrip = e.target.id === 'railr';
  if (!e.altKey && !onGrip) return;
  if (!railMode() || !railOpen() || !$('#modal').hidden || (!onGrip && editable(e.target))) return;
  e.preventDefault();
  e.stopPropagation();
  const mv = e.key === 'ArrowLeft' ? -RW_STEP : RW_STEP;
  railWSet((railWNow || railW()) + rwDir() * mv, true);
});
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
            `<button data-a="goto" data-pi="${pi}"${S.view !== 'edit' && isSinger() && stfHid(p) ? ' hidden' : ''} style="--pc:${pcol(p)}"><span>${p.mod && pi > 0 ? '↗ ' : ''}${esc(p.name)}</span>${p.rep > 1 ? '<small>×' + p.rep + '</small>' : ''}</button>`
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
  // en-tête replié (horizontal seulement, réglage par appareil)
  document.body.classList.toggle('hfold', !!sb && S.view === 'song' && flowH() && !!S.prefs.headFold);
  const ht = $('#songc .shtog');
  if (ht) ht.innerHTML = ic(S.prefs.headFold ? 'down' : 'up');
  if (!sb) return;
  const big = flowBig(),
    h = flowH();
  sb.classList.toggle('fv', big && !h);
  bx.classList.toggle('fh', h);
  sb.dataset.al = S.prefs.align || 'c';
  if (!big) {
    sb.style.width = sb.style.height = '';
    shAlign(0);
    return;
  }
  if (!sb.dataset.lw) flowMeasure(sb);
  const lw = +sb.dataset.lw,
    ch = +sb.dataset.ch;
  if (!h) {
    sb.style.height = '';
    sb.style.width = lw + 'px';
    shAlign(lw);
    staffRefit(sb);
    return;
  }
  shAlign(0);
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
        if (!bx.classList.contains('fh')) return;
        const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        if (!d) return;
        e.preventDefault();
        flowWheel(d, e.deltaMode);
      },
      { passive: false }
    );
    bx.addEventListener(
      'touchstart',
      e => {
        flowTouch = true;
        const t = e.touches[0];
        flowTch = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, t: Date.now(), x0: bx.scrollLeft } : null;
      },
      { passive: true }
    );
    bx.addEventListener('touchend', e => {
      flowTouch = false;
      const g = flowTch;
      flowTch = null;
      const sb = flowEl();
      if (g && sb && e.changedTouches.length) {
        // geste horizontal : une colonne pour un geste court, davantage si long ou rapide
        const dx = g.x - e.changedTouches[0].clientX,
          dy = Math.abs(g.y - e.changedTouches[0].clientY),
          dt = Math.max(1, Date.now() - g.t);
        if (Math.abs(dx) > 12 && Math.abs(dx) > dy) {
          const st = flowStep(sb),
            v = Math.abs(dx) / dt, // px par ms
            n = Math.max(1, Math.round((Math.abs(dx) + v * 300) / st));
          flowGo(Math.sign(dx), Math.min(n, 6), g.x0);
          return;
        }
      }
      flowSnapLater();
    });
  }
}
/* vertical (specs 4.1, 1.6) : l'en-tête (titre, artiste, pastilles) prend la largeur du bloc de la
   chanson et son alignement ; w = 0 rend l'en-tête normal (horizontal, téléphone) */
function shAlign(w) {
  const sh = $('#songc .sh');
  if (!sh) return;
  sh.classList.toggle('fv', !!w);
  sh.dataset.al = S.prefs.align || 'c';
  sh.style.width = w ? w + 'px' : '';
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
/* geste = colonne : cible = colonne de départ + n ; les gestes pendant l'animation s'ajoutent à la cible
   (file), une molette fine (pavé tactile) cumule ses deltas : une colonne par geste */
let flowTch = null,
  flowTgt = null,
  flowTgtT = 0,
  flowAcc = 0,
  flowAccT = 0,
  flowAccDone = false;
function flowGo(dir, n = 1, from) {
  const sb = flowEl();
  if (!sb) return;
  const st = flowStep(sb),
    max = sb.scrollWidth - sb.clientWidth,
    base = flowTgt !== null && Date.now() - flowTgtT < 450 ? flowTgt : Math.round((from ?? sb.scrollLeft) / st) * st;
  flowTgt = Math.max(0, base + dir * n * st);
  flowTgtT = Date.now();
  clearTimeout(flowSnapT);
  sb.scrollTo({ left: Math.min(max, flowTgt), behavior: 'smooth' });
  if (flowTgt > max) flowTgt = Math.floor(max / st) * st + (max % st > 1 ? st : 0);
}
function flowWheel(d, mode) {
  const px = mode === 1 ? d * 33 : mode === 2 ? d * innerHeight : d,
    now = Date.now();
  if (now - flowAccT > 160) {
    flowAcc = 0;
    flowAccDone = false;
  }
  flowAccT = now;
  // cran de molette (grand delta) : une colonne par cran ; pavé tactile (petits deltas) : une colonne par geste
  if (Math.abs(px) >= 50 || mode === 1) {
    flowGo(Math.sign(px), Math.min(3, Math.max(1, Math.round(Math.abs(px) / 120))));
    flowAccDone = true;
    return;
  }
  flowAcc += px;
  if (!flowAccDone && Math.abs(flowAcc) > 8) {
    flowAccDone = true;
    flowGo(Math.sign(flowAcc), 1);
  }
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

/* ---------- partie atteinte depuis le plan (specs 4.1, 1.10) ----------
   Une fois le défilement arrêté, la partie s'éclaire : fond de sa couleur (--pc) à 18 %, qui s'efface
   en 1,2 s (CSS .pflash ; moins d'animations : fond fixe 1 s, puis plus rien). Pas en mode scène. Réglage partFlash. */
let pflT = 0,
  pflEnd = 0;
function partFlash(el) {
  cancelAnimationFrame(pflT);
  if (!el || S.stage || S.prefs.partFlash === false) return;
  const box = () => el.closest('.fh') || null,
    pos = () => {
      const b = box();
      return (b ? b.scrollLeft : 0) + ',' + scrollY;
    };
  let last = pos(),
    still = 0,
    n = 0;
  const go = () => {
    clearTimeout(pflEnd);
    $$('.pflash').forEach(x => x.classList.remove('pflash', 'pfs'));
    if (!el.isConnected) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    void el.offsetWidth; // relance l'animation sur une partie déjà éclairée
    el.classList.add('pflash');
    el.classList.toggle('pfs', calm);
    pflEnd = setTimeout(() => el.classList.remove('pflash', 'pfs'), calm ? 1000 : 1250);
  };
  // le défilement doux est fini quand la position ne bouge plus pendant 6 images (au plus 1,5 s)
  const tick = () => {
    const p = pos();
    still = p === last ? still + 1 : 0;
    last = p;
    if (still >= 6 || ++n > 90) return go();
    pflT = requestAnimationFrame(tick);
  };
  pflT = requestAnimationFrame(tick);
}

/* ---------- mode scène (specs 4.0, section 2) ----------
   Plein écran, sans menus ; il suit l'affichage vertical ou horizontal. La pédale (ou flèches, Espace,
   Page suivante/précédente, toucher les bords) avance selon le réglage stageNav :
   - 'line' (défaut) : focus ligne par ligne (paroles, grille ou portée ; commentaires sautés), dans
     l'ordre joué : parties et groupes ×N rejoués avec un compteur « 2/3 », comme le bandeau Reprendre ;
   - 'page' : une colonne en horizontal, stageStep (1/4, 1/2, 3/4) de l'écran en vertical.
   En fin de chanson, pas de passage automatique : boutons « ‹ Précédente » et « Suivante › » de la
   liste (ou « Fin ») ; la pédale met le focus sur Suivante, l'appui suivant l'active. */
const stageLine = () => S.prefs.stageNav !== 'page';
const STG = { sid: null, i: -1, end: false, seq: [], fromView: false };
/* chansons voisines dans la liste en cours (-1 si aucune) */
function listNb() {
  const lc = listCtxOk();
  if (!lc) return null;
  const ids = lc.l.songIds || [];
  let p = -1,
    n = -1;
  for (let i = lc.c.idx - 1; i >= 0; i--)
    if (listSong(lc.l, ids[i])) {
      p = i;
      break;
    }
  for (let i = lc.c.idx + 1; i < ids.length; i++)
    if (listSong(lc.l, ids[i])) {
      n = i;
      break;
    }
  return { p, n, ids, l: lc.l };
}
/* boutons de fin de chanson, sous la dernière ligne (dans .sb : en horizontal, dans la dernière colonne) */
function stageEndHTML() {
  if (!S.stage) return '';
  const nb = listNb(),
    tt = i => esc(listSong(nb.l, nb.ids[i]).title);
  if (!nb || (nb.p < 0 && nb.n < 0)) return '<div class="stend"><p class="stfin">Fin</p></div>';
  return `<div class="stend">${nb.p >= 0 ? `<button class="stprev" data-a="lgo" data-i="${nb.p}"><b>‹ Précédente</b><span>${tt(nb.p)}</span></button>` : '<span></span>'}${nb.n >= 0 ? `<button class="stnext" data-a="lgo" data-i="${nb.n}"><b>Suivante ›</b><span>${tt(nb.n)}</span></button>` : '<p class="stfin">Fin</p>'}</div>`;
}
/* ordre joué des lignes : [{el, reps:[{k, pass, n}]}] ; k = clé du bandeau Reprendre (S.rp) */
function stageSeq() {
  const s = cur(),
    sb = $('#songc .sb'),
    out = [];
  if (!s || !sb) return out;
  const vis = el => el && el.offsetParent !== null;
  // reprises dépliées (js/44-reprises-defilement.js) : chaque passage est écrit, l'ordre joué est celui de la page
  if (rpUnf()) {
    for (const sec of sb.querySelectorAll('.part')) {
      const p = s.parts[+sec.dataset.pi];
      if (!p) continue;
      const one = sec.querySelector(':scope > .fprev') || (p.kind === 'staff' && sec.querySelector('.stfv'));
      if (one) {
        if (vis(one) && !(p.kind === 'staff' && staffEmpty(p) && !one.matches('.fprev'))) out.push({ el: one, reps: [] });
        continue;
      }
      for (const el of sec.querySelectorAll('.ln')) if (vis(el) && !el.matches('.cmt, .gap')) out.push({ el, reps: [] });
    }
    return out;
  }
  s.parts.forEach((p, pi) => {
    const sec = sb.querySelector(`.part[data-pi="${pi}"]`);
    if (!sec) return;
    const pr = p.rep > 1 ? p.rep : 1;
    // partie repliée ou portée : une seule « ligne »
    const one = sec.querySelector(':scope > .fprev') || (p.kind === 'staff' && sec.querySelector('.stfv'));
    for (let pass = 0; pass < pr; pass++) {
      const pk = pr > 1 ? [{ k: 'p' + pi, pass, n: pr }] : [];
      if (one) {
        if (vis(one) && !(p.kind === 'staff' && staffEmpty(p) && !one.matches('.fprev')))
          out.push({ el: one, reps: pk });
        continue;
      }
      const ls = p.lines;
      let i = 0;
      const put = (li, reps) => {
        const el = sec.querySelector(`.ln[data-pi="${pi}"][data-li="${li}"]`);
        if (vis(el) && !el.matches('.cmt, .gap')) out.push({ el, reps });
      };
      while (i < ls.length) {
        const l = ls[i];
        if (l.blk > 1 && l.brep > 1) {
          const n = Math.min(l.blk, ls.length - i);
          for (let g = 0; g < l.brep; g++)
            for (let j = i; j < i + n; j++) put(j, [...pk, { k: 'g' + pi + '-' + i, pass: g, n: l.brep }]);
          i += n;
        } else put(i++, pk);
      }
    }
  });
  return out;
}
/* bandeau Reprendre : même texte que l'appui sur le bandeau (js/15-actions.js, rpgo) */
function rpBanSet(k, done) {
  S.rp = S.rp || {};
  S.rp[k] = done;
  const b = $(`#songc button.rpend[data-k="${k}"]`);
  if (!b) return;
  const n = +b.dataset.n,
    last = done > 0 && done >= n - 1;
  b.classList.toggle('last', last);
  b.querySelector('b').textContent = done ? `${done + 1}/${n}` : '×' + n;
  b.querySelector('span').textContent = last
    ? S.prefs.rpNext !== false
      ? 'Dernier passage : touche pour passer à la suite ↓'
      : 'Dernier passage : on continue ↓'
    : b.dataset.lb || '';
}
/* le focus de scène suit la chanson redessinée (transposition, taille, liste…) */
function stageSync() {
  $$('#songc .stf').forEach(e => {
    e.classList.remove('stf');
    delete e.dataset.stc;
  });
  if (!S.stage || !cur()) return;
  if (STG.sid !== S.cur) {
    // en entrant en scène, on part de la ligne lue à l'écran ; une nouvelle chanson part du début
    STG.i = STG.fromView ? -1 : 0;
    STG.sid = S.cur;
    STG.end = false;
    STG.fromView = false;
  }
  STG.seq = stageLine() ? stageSeq() : [];
  if (STG.end) stageEndFocus(false);
  else if (stageLine() && STG.seq.length) {
    if (STG.i < 0) {
      // départ : la première ligne lue à l'écran
      const a = flowAnchor(),
        k = a && STG.seq.findIndex(x => x.el === a || x.el.contains(a) || a.contains(x.el));
      STG.i = k > 0 ? k : 0;
    }
    stageFocus(Math.min(STG.i, STG.seq.length - 1), false);
  }
}
function stageFocus(i, smooth = true) {
  const st = STG.seq[i];
  if (!st) return;
  STG.i = i;
  STG.end = false;
  $$('#songc .stf, #songc .stend .on').forEach(e => {
    e.classList.remove('stf', 'on');
    delete e.dataset.stc;
  });
  const el = st.el;
  el.classList.add('stf');
  const c = st.reps.map(r => `${r.pass + 1}/${r.n}`).join(' · ');
  if (c) el.dataset.stc = c;
  // compteurs du bandeau Reprendre : passage en cours, 0 pour les reprises hors du focus
  const ks = new Set();
  STG.seq.forEach(x => x.reps.forEach(r => ks.add(r.k)));
  ks.forEach(k => {
    const r = st.reps.find(x => x.k === k);
    rpBanSet(k, r ? r.pass : 0);
  });
  stageShow(el, smooth);
}
/* vertical : la ligne en focus vers le tiers haut ; horizontal : la colonne glisse si elle en sort */
function stageShow(el, smooth = true) {
  const bx = flowEl(),
    r = el.getBoundingClientRect();
  if (bx) {
    const b = bx.getBoundingClientRect();
    if (r.left < b.left - 2 || r.right > b.right + 2) flowGoto(el, smooth);
    return;
  }
  const y = Math.max(0, r.top + scrollY - innerHeight * 0.3);
  window.scrollTo({ top: y, behavior: smooth ? 'smooth' : 'instant' });
}
function stageEndFocus(smooth = true) {
  const e = $('#songc .stend');
  if (!e) return;
  STG.end = true;
  $$('#songc .stf').forEach(x => {
    x.classList.remove('stf');
    delete x.dataset.stc;
  });
  const b = e.querySelector('.stnext') || e.querySelector('.stfin');
  if (b) b.classList.add('on');
  stageShow(e, smooth);
}
/* un appui de pédale : renvoie rien ; dir = 1 (suivant) ou -1 (précédent) */
function stageGo(dir) {
  if (STG.sid !== S.cur) stageSync();
  if (STG.end) {
    if (dir > 0) {
      const n = $('#songc .stend .stnext');
      if (n) {
        toast(listSong(listNb().l, listNb().ids[+n.dataset.i]).title);
        A.lgo(n);
      } else toast('Fin de la chanson');
      return;
    }
    STG.end = false;
    $$('#songc .stend .on').forEach(x => x.classList.remove('on'));
    if (stageLine() && STG.seq.length) return stageFocus(STG.seq.length - 1);
    if (!flowEl()) window.scrollBy({ top: -innerHeight * stagePart(), behavior: 'smooth' });
    return;
  }
  if (stageLine()) {
    if (!STG.seq.length || !STG.seq[0].el.isConnected) STG.seq = stageSeq();
    if (!STG.seq.length) return pageTurn(dir);
    const i = STG.i + dir;
    if (i >= STG.seq.length) return stageEndFocus();
    if (i < 0) return;
    return stageFocus(i);
  }
  pageTurn(dir);
}
/* pas en vertical : 1/8, 1/4 (défaut) ou 1/2 de l'écran ; l'ancienne valeur 0.75 devient 0.5 */
const stagePart = () => +stageStepVal();
function stageStepVal() {
  const v = String(S.prefs.stageStep);
  return v === '0.125' || v === '0.5' || v === '0.75' ? (v === '0.75' ? '0.5' : v) : '0.25';
}
/* mode page : horizontal = une colonne ; vertical = la part d'écran réglée */
function pageTurn(dir) {
  const c2 = flowTurn(dir, 1);
  if (c2) return;
  const atEnd = c2 === false ? dir > 0 : innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
  if (dir > 0 && atEnd) {
    if (S.stage) stageEndFocus();
    else toast('Fin de la chanson');
    return;
  }
  if (dir < 0 && (c2 === false || scrollY <= 0)) return;
  let h = innerHeight * (S.stage ? stagePart() : 0.85);
  // la fin de la chanson (boutons) arrive : on s'arrête dessus plutôt que de la dépasser
  const e = S.stage && dir > 0 && $('#songc .stend');
  if (e && e.getBoundingClientRect().bottom < innerHeight + h && e.getBoundingClientRect().top < innerHeight)
    return stageEndFocus();
  window.scrollBy({ top: dir * h, behavior: 'smooth' });
}
/* fenêtre « Réglages de la scène » : mêmes valeurs que Plus (une seule copie), métronome et défilement de la
   chanson ; pédale et clavier sont sans effet tant qu'elle est ouverte (ils testent #modal) */
function stageSetHTML(s) {
  const P = S.prefs,
    sig = s.sig || 4;
  return `<div class="stgm"><h2>Réglages de la scène</h2>
  <div class="card2 psets">${stageNavBlocks(P)}</div>
  <h3>Défilement automatique</h3>
  ${speedCtrlHTML(s)}
  <div class="card2 psets">${rpScrollBlocks(P, s)}</div>
  <h3>Métronome</h3>
  <div class="seg x4"><button data-a="bdown" aria-label="Tempo plus lent">${ic('minus')}</button><button class="mid" data-a="met">${MET.on ? ic('pause') + 'Arrêter' : ic('play', 1) + 'Lancer'}<small>♩ ${s.bpm || '—'} BPM</small></button><button data-a="bup" aria-label="Tempo plus rapide">${ic('plus')}</button><button class="tapb" data-a="taptempo">Tap</button></div>
  <div class="card2 psets">${prefBlock('Mesure', `<div class="segm">${[2, 3, 4, 6].map(n => `<button data-a="metsig" data-v="${n}" class="${sig === n ? 'on' : ''}">${n}/4</button>`).join('')}</div>`)}
  ${prefBlock('Son du clic', prefSegm('click', [['1', 'Activé'], ['0', 'Coupé']], P.click ? '1' : '0'))}</div>
  <button class="big w acc stgok" data-a="mclose">Terminé</button></div>`;
}
function stageSetRefresh() {
  const m = $('#modal'),
    s = cur();
  if (!s || m.hidden || !m.querySelector('.stgm')) return;
  const sc = m.querySelector('.card').scrollTop;
  m.querySelector('.card').innerHTML = stageSetHTML(s);
  m.querySelector('.card').scrollTop = sc;
}
document.addEventListener('click', () => setTimeout(stageSetRefresh, 0));
function stageOn(on) {
  S.stage = on;
  STG.sid = null;
  STG.fromView = on;
  document.body.classList.toggle('stage', on);
  if (on) {
    S.tools = false;
    try {
      document.documentElement.requestFullscreen &&
        document.documentElement.requestFullscreen().catch(() => {});
    } catch (e) {}
  } else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  $('#stagebar').hidden = !on;
  $('#stagegear').hidden = !on;
  if (on) $('#stagegear button').innerHTML = ic('gear');
  rSong();
  rTools();
  if (on)
    toast(
      stageLine()
        ? 'Mode scène : pédale, flèches ou toucher les bords pour passer d’une ligne à l’autre'
        : 'Mode scène : pédale, flèches ou toucher les bords pour tourner les pages'
    );
}
Object.assign(A, {
  headfold: () => {
    const k = anchorKey(flowAnchor());
    S.prefs.headFold = !S.prefs.headFold;
    savePrefs();
    updFlow();
    flowShow(k);
    flowA = k;
  },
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
  stagegear: () => {
    const s = cur();
    if (s) modal(stageSetHTML(s));
  },
  metsig: b => {
    const s = cur();
    s.sig = +b.dataset.v;
    saveSong(s);
    rMet();
    rSong();
  },
  pgprev: () => stageGo(-1),
  pgnext: () => stageGo(1)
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
    stageGo(n ? 1 : -1);
  },
  true
);
/* en scène, toucher le tiers gauche recule, le reste avance (les accords ne s'ouvrent pas ; les boutons
   de fin de chanson restent actifs) */
document.addEventListener(
  'click',
  e => {
    if (!S.stage || S.view !== 'song' || e.target.closest('#stagebar,#stagegear,#modal,a,iframe,#vid,.stend button'))
      return;
    e.preventDefault();
    e.stopPropagation();
    stageGo(e.clientX < innerWidth / 3 ? -1 : 1);
  },
  true
);
