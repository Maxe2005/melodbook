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
  const s = { ...E.draft, parts: r.parts, shift: 0 };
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
