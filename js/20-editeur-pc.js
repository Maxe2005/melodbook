/* ---------- éditeur sur grand écran : texte et aperçu côte à côte, choix d'accord près de la ligne,
   glisser-déposer des parties, des lignes et des fichiers ---------- */

/* mode Texte : aperçu à droite, mis à jour pendant la frappe et calé sur la partie où se trouve le curseur */
let etpvT = 0;
function etPreviewOn() {
  return wide() && S.view === 'edit' && E && E.mode === 'text';
}
function rEtPreview() {
  const box = $('#etpv');
  if (!box || !E) return;
  let r;
  try {
    r = fromChordPro(E.text);
  } catch (e) {
    return;
  }
  const s = { ...E.draft, parts: r.parts, shift: 0 },
    same = E.tparts && E.tparts.map(p => p.name + p.rep).join('|') === r.parts.map(p => p.name + p.rep).join('|');
  E.tparts = r.parts;
  if (!same) edRailRefresh();
  box.innerHTML = r.parts.length
    ? `<p class="sm">Aperçu · ${plural(r.parts.length, 'partie')}</p><div class="pv sb" style="font-size:16px">${bodyHTML(s, { print: true, tr: false })}</div>`
    : '<p class="sm">L’aperçu apparaîtra ici dès la première partie (« ## Couplet »).</p>';
  etFollow();
}
/* partie du texte où se trouve le curseur : nombre de lignes « ## » avant lui */
function etFollow() {
  const ta = $('#etx'),
    box = $('#etpv');
  if (!ta || !box) return;
  const before = ta.value.slice(0, ta.selectionStart);
  const n = (before.match(/^##/gm) || []).length - 1;
  const secs = $$('#etpv .part');
  const el = secs[Math.max(0, Math.min(n, secs.length - 1))];
  secs.forEach(x => x.classList.toggle('cur', x === el && n >= 0));
  $$('#rail [data-a=etgoto]').forEach((b, i) => b.classList.toggle('on', i === n));
  railPlanFollow();
  if (el) {
    const br = box.getBoundingClientRect(),
      r = el.getBoundingClientRect();
    if (r.top < br.top || r.bottom > br.bottom)
      box.scrollTo({ top: box.scrollTop + r.top - br.top - 30, behavior: 'smooth' });
  }
}
function etSetup() {
  const ta = $('#etx');
  if (!ta || ta.dataset.pv) return;
  ta.dataset.pv = 1;
  const w = document.createElement('div');
  w.className = 'etxw';
  ta.parentNode.insertBefore(w, ta);
  w.appendChild(ta);
  const pv = document.createElement('div');
  pv.id = 'etpv';
  pv.setAttribute('aria-label', 'Aperçu');
  w.appendChild(pv);
  document.documentElement.style.setProperty('--edh', edH() + 'px');
  ta.addEventListener('keyup', etFollow);
  ta.addEventListener('click', etFollow);
  rEtPreview();
}
new MutationObserver(() => {
  if (etPreviewOn()) etSetup();
}).observe($('#v-edit'), { childList: true, subtree: true });
document.addEventListener('input', e => {
  if (e.target.id !== 'etx' || !$('#etpv')) return;
  clearTimeout(etpvT);
  etpvT = setTimeout(rEtPreview, 250);
});
addEventListener('resize', () => {
  if (etPreviewOn()) etSetup();
});

/* choix d'accord : sur grand écran, la fenêtre s'ouvre près de la ligne, le champ prend le clavier */
function pickerPlace() {
  if (!wide() || !E || !E.pk) return;
  cardNear($('#ebody .ec.tg') || $(`#ebody .el[data-pi="${E.pk.pi}"][data-li="${E.pk.li}"]`));
}
/* pose la fenêtre de saisie (accord, mots d'une voix) juste sous ou au-dessus de l'élément visé */
function cardNear(tg) {
  const m = $('#modal'),
    c = $('#modal .card.pkcard');
  if (!c || !tg) return;
  m.classList.add('pkat');
  const h = c.offsetHeight,
    w = c.offsetWidth,
    pad = 8;
  let r = tg.getBoundingClientRect();
  // ni dessous ni dessus : la ligne remonte en haut de l'écran et la fenêtre s'ouvre dessous
  if (r.bottom + 6 + h > innerHeight - pad && r.top - h - 6 < pad) {
    window.scrollBy(0, r.top - edH() - 4);
    r = tg.getBoundingClientRect();
  }
  let y = r.bottom + 6;
  if (y + h > innerHeight - pad && r.top - h - 6 >= pad) y = r.top - h - 6;
  c.style.left = Math.max(pad, Math.min(r.left - 20, innerWidth - w - pad)) + 'px';
  c.style.top = Math.max(pad, Math.min(y, innerHeight - h - pad)) + 'px';
}
{
  const open0 = pickerOpen;
  pickerOpen = function (...a) {
    open0.apply(this, a);
    if (!wide()) return;
    requestAnimationFrame(() => {
      pickerPlace();
      const v = $('#pkv');
      if (v) {
        v.focus();
        v.select();
      }
    });
  };
}
/* dans le champ d'accord : Alt+← / Alt+→ déplace la position de l'accord d'une lettre */
document.addEventListener('keydown', e => {
  if (e.target.id !== 'pkv' || !E || !E.pk) return;
  if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    e.preventDefault();
    A[e.key === 'ArrowLeft' ? 'pkl' : 'pkr']();
    setTimeout(() => {
      pickerPlace();
      const v = $('#pkv');
      if (v) v.focus();
    }, 0);
  }
});

/* glisser-déposer (souris) : la poignée est le bouton ⋯ de la partie ou de la ligne */
let DRAG = null;
document.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'mouse' || S.view !== 'edit' || !E || E.mode === 'text') return;
  const h = e.target.closest('#ebody [data-a=pmenu], #ebody [data-a=lmenu]');
  if (!h) return;
  const box = h.dataset.a === 'pmenu' ? h.closest('.ep') : h.closest('.el');
  if (box) box.draggable = true;
});
document.addEventListener('dragstart', e => {
  const t = e.target;
  if (!(t instanceof Element) || !t.draggable || !E) return;
  if (t.classList.contains('ep')) DRAG = { k: 'p', pi: +t.dataset.pi };
  else if (t.classList.contains('el')) DRAG = { k: 'l', pi: +t.dataset.pi, li: +t.dataset.li };
  else return;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', 'melodbook');
  t.classList.add('dragging');
});
function dropMark(el, after) {
  $$('.dropb,.dropa').forEach(x => {
    x.classList.toggle('dropb', false);
    x.classList.toggle('dropa', false);
  });
  if (el) el.classList.add(after ? 'dropa' : 'dropb');
}
function dropTarget(e) {
  if (!DRAG) return null;
  const el = e.target.closest(DRAG.k === 'p' ? '#ebody .ep' : '#ebody .el');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { el, after: e.clientY > r.top + r.height / 2 };
}
document.addEventListener('dragover', e => {
  // défilement automatique près des bords pendant le glisser
  if (DRAG) {
    if (e.clientY < edH() + 40) window.scrollBy(0, -18);
    else if (e.clientY > innerHeight - 50) window.scrollBy(0, 18);
  }
  const d = dropTarget(e);
  if (!d) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  dropMark(d.el, d.after);
});
function dragEnd() {
  $$('#ebody [draggable=true]').forEach(x => {
    x.draggable = false;
    x.classList.toggle('dragging', false);
  });
  dropMark(null);
  DRAG = null;
}
document.addEventListener('dragend', dragEnd);
document.addEventListener('drop', e => {
  const d = dropTarget(e);
  if (!d) return;
  e.preventDefault();
  const g = DRAG;
  dragEnd();
  if (g.k === 'p') {
    const ps = E.draft.parts;
    let to = +d.el.dataset.pi + (d.after ? 1 : 0);
    if (to === g.pi || to === g.pi + 1) return;
    mut(() => {
      const [p] = ps.splice(g.pi, 1);
      if (to > g.pi) to--;
      ps.splice(to, 0, p);
    });
    return;
  }
  const pj = +d.el.dataset.pi,
    lj = +d.el.dataset.li,
    src = E.draft.parts[g.pi].lines,
    dst = E.draft.parts[pj].lines;
  if (grpOf(src, g.li) >= 0 || grpOf(dst, lj) >= 0) {
    toast('Les lignes d’un groupe répété ne se déplacent pas une par une');
    return;
  }
  let to = lj + (d.after ? 1 : 0);
  if (pj === g.pi && (to === g.li || to === g.li + 1)) return;
  mut(() => {
    const [ln] = src.splice(g.li, 1);
    if (pj === g.pi && to > g.li) to--;
    dst.splice(to, 0, ln);
    if (!src.length) src.push(newLine(''));
  });
});

/* déposer un fichier .txt, .cho ou une sauvegarde .json n'importe où dans l'app pour l'importer */
const isFileDrag = e => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
document.addEventListener('dragover', e => {
  if (DRAG || !isFileDrag(e) || editable(e.target)) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'copy';
  document.body.classList.add('fdrop');
});
document.addEventListener('dragleave', e => {
  if (!e.relatedTarget) document.body.classList.toggle('fdrop', false);
});
document.addEventListener('drop', e => {
  document.body.classList.toggle('fdrop', false);
  if (DRAG || !isFileDrag(e) || editable(e.target)) return;
  e.preventDefault();
  if (S.view === 'edit' && E && E.dirty) {
    toast('Enregistre ou ferme d’abord l’éditeur');
    return;
  }
  const f = e.dataTransfer.files[0];
  if (f) handleFile(f);
});

/* multi-voix : glisser les mots d'une ligne de voix (souris ou stylet) pour les décaler lettre par lettre */
let VXD = null,
  vxDragT = 0;
document.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch' || e.button !== 0 || S.view !== 'edit' || !E || E.mode !== 'lyrics') return;
  const s = e.target.closest('#ebody .evs');
  if (!s) return;
  const row = s.closest('.evx');
  VXD = {
    s,
    x0: e.clientX,
    chw: s.getBoundingClientRect().width / Math.max(1, s.textContent.length),
    pi: +row.dataset.pi,
    li: +row.dataset.li,
    ri: +row.dataset.ri,
    si: +s.dataset.si,
    p0: +s.dataset.p,
    d: 0
  };
  try {
    s.setPointerCapture(e.pointerId);
  } catch (x) {}
  e.preventDefault();
});
document.addEventListener('pointermove', e => {
  if (!VXD) return;
  const d = Math.max(-VXD.p0, Math.round((e.clientX - VXD.x0) / VXD.chw));
  if (d === VXD.d) return;
  VXD.d = d;
  VXD.s.classList.add('drag');
  VXD.s.style.transform = `translateX(${d * VXD.chw}px)`;
});
function vxDragEnd(ok) {
  const g = VXD;
  VXD = null;
  if (!g) return;
  g.s.classList.remove('drag');
  g.s.style.transform = '';
  if (!g.d) return;
  vxDragT = Date.now();
  if (ok) vxSegMove(g.pi, g.li, g.ri, g.si, g.pi, g.li, g.ri, g.p0 + g.d);
}
document.addEventListener('pointerup', () => vxDragEnd(true));
document.addEventListener('pointercancel', () => vxDragEnd(false));

/* ---------- volet Plan et outils dans l'éditeur, vertical ou horizontal (specs 4.0, section 3) ----------
   Même volet que la lecture (#rail, js/19), au même endroit et avec les mêmes réglages (sidePane,
   tabletTools, masquage par \). Outils propres à l'éditeur : Annuler, Rétablir, Accords/Paroles/Texte,
   affichage, ajouts. Volet ouvert, ces outils quittent l'en-tête de l'éditeur. */
const edRailOn = () => S.view === 'edit' && !!E && railMode() && railOpen();
function rEdRail() {
  const text = E.mode === 'text',
    left = S.prefs.sidePane === 'left',
    parts = text ? E.tparts || [] : E.draft.parts,
    old = $('#rail .rplan'),
    st = old ? old.scrollTop : 0;
  const plan = parts
    .map(
      (p, pi) =>
        `<button data-a="${text ? 'etgoto' : 'goto'}" data-pi="${pi}" style="--pc:${pcol(p)}"><span>${p.mod && pi > 0 ? '↗ ' : ''}${esc(p.name || 'Sans nom')}</span>${p.rep > 1 ? '<small>×' + p.rep + '</small>' : ''}</button>`
    )
    .join('');
  const flow = flowBig()
    ? `<div class="segm rflow" title="Affichage (touche C)">${['v', 'h'].map(v => `<button data-a="flow" data-v="${v}" class="${(flowH() ? 'h' : 'v') === v ? 'on' : ''}">${v === 'h' ? ic('cols') + 'Horizontal' : ic('vflow') + 'Vertical'}</button>`).join('')}</div>`
    : '';
  $('#rail').innerHTML =
    `<div class="rhd"><p class="msec">Plan</p>${edFoldHTML()}<button class="ib" data-a="sideswap" title="Passer le volet ${left ? 'à droite' : 'à gauche'}" aria-label="Passer le volet ${left ? 'à droite' : 'à gauche'}">${ic('swap')}</button><button class="ib" data-a="sidetog" title="Masquer le volet (\\)" aria-label="Masquer le volet">${ic(left ? 'back' : 'right')}</button></div><div class="rplan">${plan}</div><div class="rbot erail"><p class="msec">Outils</p><div class="g2"><button class="btn" data-a="eundo" title="Annuler (Ctrl+Z)">${ic('undo')}Annuler</button><button class="btn" data-a="eredo" title="Rétablir (Ctrl+Y)">${ic('redo')}Rétablir</button></div>${edModesHTML()}${
      text
        ? '<p class="sm">En mode Texte, l’aperçu reste à droite du texte. Le plan suit le curseur.</p>'
        : `${flow}<button class="btn${E.vxa ? ' on' : ''}" data-a="vxaopen" title="Attribuer les voix" aria-pressed="${!!E.vxa}">${ic('brush')}Voix</button><p class="msec">Ajouter</p><div class="g2"><button class="btn" data-a="addpart">${ic('plus')}Partie</button><button class="btn" data-a="addstaff">${ic('music')}Partition</button></div>${E.vt ? '' : `<button class="btn" data-a="vtopen">${ic('clock')}Minuter avec la vidéo</button>`}`
    }</div>`;
  const np = $('#rail .rplan');
  if (np) np.scrollTop = st;
  updUndo();
  if (text) etFollow();
  else updateMapActive();
}
/* le plan et les boutons Annuler/Rétablir suivent chaque changement de la chanson */
function edRailRefresh() {
  if (S.view !== 'edit' || !E) return;
  const r = $('#rail');
  if (r && !r.hidden && railMode()) rEdRail();
}

/* Vertical : le corps de l'éditeur prend la largeur de sa ligne la plus large (CSS fit-content), calé
   à gauche, au milieu ou à droite (réglage align), et les infos et bandeaux s'alignent dessus.
   Horizontal : colonnes de la hauteur de l'écran, côte à côte, dans le cadre #ebx qui défile vers la
   droite. Le mode Texte garde sa zone de texte et son aperçu. Téléphone : inchangé. */
const EFGAP = 40;
const edFlowOn = () => S.view === 'edit' && !!E && E.mode !== 'text' && flowBig();
let edRO = null;
function edFlow() {
  const bx = $('#ebx'),
    eb = $('#ebody'),
    ve = $('#v-edit');
  if (!bx || !eb) return;
  const on = edFlowOn(),
    h = on && flowH();
  document.body.classList.toggle('efh', h);
  bx.classList.toggle('fh', h);
  eb.classList.toggle('efv', on && !h);
  ve.classList.toggle('efv', on && !h);
  ve.dataset.al = S.prefs.align || 'c';
  if (!edRO && window.ResizeObserver)
    edRO = new ResizeObserver(() => {
      const b = $('#ebody.efv');
      if (b) $('#v-edit').style.setProperty('--ebw', b.offsetWidth + 'px');
    });
  if (edRO) {
    edRO.disconnect();
    if (on && !h) edRO.observe(eb);
  }
  if (!h) {
    eb.style.width = eb.style.height = '';
    if (on) ve.style.setProperty('--ebw', eb.offsetWidth + 'px');
    return;
  }
  // largeur d'une colonne : la ligne la plus large, bornée par l'écran
  const sl = bx.scrollLeft;
  eb.style.width = eb.style.height = '';
  eb.classList.add('efv', 'emeas');
  const lw = eb.offsetWidth + 8;
  eb.classList.remove('efv', 'emeas');
  // autant de colonnes entières que la largeur le permet, élargies pour remplir la place
  const avail = bx.clientWidth,
    cw0 = Math.min(avail, Math.max(380, Math.min(lw, 820))),
    n = Math.max(1, Math.floor((avail + EFGAP) / (cw0 + EFGAP))),
    cw = Math.floor((avail + EFGAP) / n - EFGAP);
  bx.dataset.cw = cw;
  eb.style.width = cw + 'px';
  // hauteur : jusqu'au bas de l'écran (ou de la barre du plan), au moins 300 px
  const top = bx.getBoundingClientRect().top + scrollY;
  eb.style.height = Math.max(300, flowBottom() - top - 12) + 'px';
  if (sl) bx.scrollLeft = sl;
  if (!bx.dataset.fl) {
    bx.dataset.fl = 1;
    bx.addEventListener(
      'scroll',
      () => {
        updateMapActive();
        edSnapLater();
      },
      { passive: true }
    );
    bx.addEventListener(
      'wheel',
      e => {
        if (!bx.classList.contains('fh') || Math.abs(e.deltaY) <= Math.abs(e.deltaX) || e.ctrlKey) return;
        if (e.target.closest('textarea, select')) return;
        e.preventDefault();
        bx.scrollLeft += e.deltaY;
      },
      { passive: false }
    );
  }
}
const edStep = () => {
  const bx = $('#ebx.fh');
  return bx ? (+bx.dataset.cw || bx.clientWidth) + EFGAP : 0;
};
/* aimant : une fois le défilement arrêté, une colonne se cale sur le bord gauche */
let edSnapT = 0;
function edSnapLater() {
  clearTimeout(edSnapT);
  edSnapT = setTimeout(() => {
    const bx = $('#ebx.fh');
    if (!bx || DRAG || VXD || !$('#modal').hidden) return;
    const st = edStep(),
      max = bx.scrollWidth - bx.clientWidth,
      x = Math.min(max, Math.round(bx.scrollLeft / st) * st);
    if (Math.abs(x - bx.scrollLeft) > 1 && bx.scrollLeft < max - 1) bx.scrollTo({ left: x, behavior: 'smooth' });
  }, 200);
}
/* amène la colonne qui contient el sur le bord gauche, et le cadre sous l'en-tête */
function edColGoto(el, smooth = true) {
  const bx = $('#ebx.fh');
  if (!bx || !el) return false;
  const st = edStep(),
    x = el.getBoundingClientRect().left - bx.getBoundingClientRect().left + bx.scrollLeft;
  bx.scrollTo({ left: Math.floor((x + 5) / st) * st, behavior: smooth ? 'smooth' : 'instant' });
  const y = bx.getBoundingClientRect().top + scrollY - edH() + 4;
  if (Math.abs(scrollY - y) > 2) window.scrollTo({ top: Math.max(0, y), behavior: smooth ? 'smooth' : 'instant' });
  return true;
}
/* première ligne à l'écran, gardée quand on change d'affichage */
function edFirstLine() {
  const bx = $('#ebx.fh'),
    x = bx ? bx.getBoundingClientRect().left - 4 : 0,
    top = edH() + 4;
  for (const el of $$('#ebody .el, #ebody .ep')) {
    const r = el.getBoundingClientRect();
    if (bx ? r.left >= x && r.height : r.bottom > top) return el;
  }
  return null;
}
function edFlowSet(v) {
  const a = edFirstLine(),
    sel = a && (a.classList.contains('el') ? `.el[data-pi="${a.dataset.pi}"][data-li="${a.dataset.li}"]` : `.ep[data-pi="${a.dataset.pi}"]`);
  S.prefs.flow = v;
  savePrefs();
  edFlow();
  rTools();
  const el = sel && $('#ebody ' + sel);
  if (!el) return;
  if (!edColGoto(el, false)) window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + scrollY - edH() - 4));
}
{
  const flow0 = A.flow,
    goto0 = A.goto,
    tog0 = A.sidetog,
    swap0 = A.sideswap;
  Object.assign(A, {
    flow: b => (S.view === 'edit' && E ? edFlowSet(b.dataset.v === 'h' ? 'h' : 'v') : flow0(b)),
    goto: b => {
      if (!(S.view === 'edit' && E && $('#ebx.fh'))) return goto0(b);
      const pi = +b.dataset.pi,
        p = E.draft.parts[pi];
      if (!p) return;
      if (FOLD.has(p.id)) {
        FOLD.delete(p.id);
        saveFold();
        rEditBody();
      }
      const el = $(`#ebody .ep[data-pi="${pi}"]`);
      edColGoto(el);
      partFlash(el);
    },
    // le volet ouvert ou masqué change l'en-tête de l'éditeur (Annuler, Rétablir, modes)
    sidetog: () => {
      if (!(S.view === 'edit' && E)) return tog0();
      // la place change (volet, en-tête) : la zone de travail reste au même endroit de l'écran
      keepScroll(() => {
        tog0();
        rEdit0();
      });
    },
    sideswap: () => {
      swap0();
      if (S.view === 'edit' && E) edFlow();
    },
    etgoto: b => etGoto(+b.dataset.pi)
  });
}
/* la police à chasse fixe arrive après le premier dessin : les largeurs changent */
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => edFlow());
document.addEventListener(
  'toggle',
  e => {
    if (e.target.id === 'emeta' && S.view === 'edit') edFlow();
  },
  true
);
/* la largeur disponible change avec le volet (railSync appelle updFlow) */
{
  const upd0 = updFlow;
  updFlow = function () {
    upd0();
    if (S.view === 'edit') edFlow();
  };
}
/* tablette qui tourne, fenêtre redimensionnée : volet ou barre du bas, en-tête, colonnes */
addEventListener('resize', () => {
  if (S.view !== 'edit' || !E) return;
  if (edRailOn() !== !!$('.ehead.erl')) rEdit();
  rTools();
  edFlow();
});
/* C bascule vertical / horizontal ; en horizontal, ← → et Page suivante / précédente = une colonne */
document.addEventListener('keydown', e => {
  if (S.view !== 'edit' || !E || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  if (!$('#modal').hidden || editable(e.target)) return;
  if (e.key.toLowerCase() === 'c' && edFlowOn()) {
    e.preventDefault();
    edFlowSet(flowH() ? 'v' : 'h');
    return;
  }
  const bx = $('#ebx.fh'),
    n = ['PageDown', 'ArrowRight'].includes(e.key),
    p = ['PageUp', 'ArrowLeft'].includes(e.key);
  if (!bx || (!n && !p)) return;
  e.preventDefault();
  const st = edStep();
  bx.scrollTo({ left: (Math.round(bx.scrollLeft / st) + (n ? 1 : -1)) * st, behavior: 'smooth' });
});
/* glisser une partie ou une ligne en horizontal : le cadre défile près des bords gauche et droit */
document.addEventListener('dragover', e => {
  const bx = DRAG && $('#ebx.fh');
  if (!bx) return;
  const r = bx.getBoundingClientRect();
  if (e.clientX < r.left + 50) bx.scrollLeft -= 18;
  else if (e.clientX > r.right - 50) bx.scrollLeft += 18;
});

/* mode Texte : le plan du volet vient des « ## » du texte ; toucher une partie y place le curseur */
function etGoto(n) {
  const ta = $('#etx');
  if (!ta) return;
  const L = ta.value.split('\n');
  let k = -1,
    pos = 0,
    line = 0;
  for (let i = 0; i < L.length; i++) {
    if (/^##/.test(L[i]) && ++k === n) {
      line = i;
      break;
    }
    pos += L[i].length + 1;
  }
  if (k !== n) return;
  ta.focus({ preventScroll: true });
  ta.setSelectionRange(pos, pos);
  const cs = getComputedStyle(ta),
    lh = parseFloat(cs.lineHeight) || 21,
    y = ta.getBoundingClientRect().top + scrollY + (parseFloat(cs.paddingTop) || 0) + line * lh - edH() - 8;
  window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  etFollow();
}
