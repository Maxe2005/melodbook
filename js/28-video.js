/* ---------- vidéo flottante (tablette et ordinateur) ----------
   Sur grand écran, la vidéo de la chanson (#vid) et le lecteur de minutage de l'éditeur (#evid) deviennent
   une fenêtre flottante :
   - déplaçable par sa barre de titre (souris, doigt, ou flèches du clavier quand la barre a le focus) ;
   - redimensionnable par le coin tourné vers le centre de l'écran, la vidéo garde le format 16:9 ;
   - aimantée aux bords et aux coins de la zone libre ;
   - réductible en pastille (la vidéo continue de jouer) ;
   - jamais sous le volet Plan et outils ni sous la barre du bas : lâchée dessus, elle se cale à côté.
   Position et taille sont retenues par affichage : S.prefs.vidPos.pc et S.prefs.vidPos.tablet.
   Sur téléphone, rien ne change : #vid reste dans le haut de la page, #evid en bas. Le même HTML sert aux
   deux, la classe .vfl (posée ici) décide ; on ne recharge donc jamais la vidéo quand l'affichage change. */
const VF_M = 8, // marge aux bords
  VF_SNAP = 28, // distance d'aimantation
  VF_MIN = 240, // largeur minimale
  VF_PILL = 52; // taille de la pastille
const VF_SEL = '#vid, #evid';
/* Zones que la fenêtre ne recouvre jamais. Colonnes (plus hautes que larges) : la fenêtre se cale à côté.
   Barres (plus larges que hautes) en bas : la fenêtre reste au-dessus. Un nouveau volet peut simplement
   porter l'attribut data-vfobst. */
const VF_OBST = '#rail:not([hidden]), #pane:not([hidden]), #dock:not([hidden]), [data-vfobst]:not([hidden])';

/* barre de titre (titre, boutons en plus, Réduire, Fermer) et pastille, communes aux deux fenêtres */
const vfBar = (title, extra, close) =>
  `<div class="vfh" tabindex="0" role="toolbar" aria-label="Vidéo : glisse la barre ou utilise les flèches pour la déplacer"><span class="vft">${ic('video')}<span>${esc(title)}</span></span>${extra || ''}<button class="ib" data-a="vfmin" title="Réduire en pastille" aria-label="Réduire la vidéo en pastille">${ic('minus')}</button><button class="ib" data-a="${close}" title="Fermer" aria-label="Fermer la vidéo">${ic('x')}</button></div>`;
const vfTail = `<button class="vfg" tabindex="-1" aria-hidden="true"></button><button class="vfpill" data-a="vfmax" title="Afficher la vidéo" aria-label="Afficher la vidéo">${ic('video')}</button>`;

function vfArea() {
  let l = 0,
    r = innerWidth,
    b = innerHeight;
  const nav = $('#nav');
  if (nav) {
    const n = nav.getBoundingClientRect();
    if (n.height > n.width) l = Math.max(l, n.right);
  }
  for (const o of $$(VF_OBST)) {
    const q = o.getBoundingClientRect();
    if (!q.width || !q.height) continue;
    if (q.height > q.width) {
      if (q.left + q.width / 2 > (l + r) / 2) r = Math.min(r, q.left);
      else l = Math.max(l, q.right);
    } else if (q.top > innerHeight / 2) b = Math.min(b, q.top);
  }
  return { l, r, t: 0, b };
}

/* position retenue pour l'affichage en cours ; les valeurs lues sont vérifiées */
function vfPos() {
  const all = S.prefs.vidPos && typeof S.prefs.vidPos === 'object' ? S.prefs.vidPos : {},
    p = (all[layout()] && typeof all[layout()] === 'object' && all[layout()]) || {},
    num = v => (typeof v === 'number' && isFinite(v) ? v : NaN),
    w = num(p.w);
  return {
    x: num(p.x),
    y: num(p.y),
    w: w > 0 ? w : layout() === 'pc' ? 480 : 400,
    sx: p.sx === 'l' || p.sx === 'r' ? p.sx : isFinite(num(p.x)) ? null : 'r',
    sy: p.sy === 't' || p.sy === 'b' ? p.sy : isFinite(num(p.y)) ? null : 'b'
  };
}
function vfSave(p) {
  const lay = layout();
  if (lay === 'phone') return;
  const all = S.prefs.vidPos && typeof S.prefs.vidPos === 'object' ? S.prefs.vidPos : {};
  S.prefs.vidPos = {
    ...all,
    [lay]: { x: Math.round(p.x), y: Math.round(p.y), w: Math.round(p.w), sx: p.sx, sy: p.sy }
  };
  savePrefs();
}

const vfClamp = (v, a, b) => Math.max(a, Math.min(v, b));
/* place la fenêtre selon p ({x, y, w, sx, sy}) dans la zone libre */
function vfApply(el, p) {
  const a = vfArea(),
    M = VF_M,
    maxW = Math.max(160, a.r - a.l - 2 * M),
    w = Math.min(maxW, Math.max(VF_MIN, p.w));
  el.style.width = w + 'px';
  const h = el.offsetHeight;
  let x = p.sx === 'l' ? a.l + M : p.sx === 'r' ? a.r - w - M : p.x,
    y = p.sy === 't' ? a.t + M : p.sy === 'b' ? a.b - h - M : p.y;
  if (!isFinite(x)) x = a.r - w - M;
  if (!isFinite(y)) y = a.b - h - M;
  x = Math.max(a.l + M, Math.min(x, a.r - w - M));
  y = Math.max(a.t + M, Math.min(y, a.b - h - M));
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  // la poignée de taille est au coin tourné vers le centre de la zone libre
  el.dataset.g = (x + w / 2 > (a.l + a.r) / 2 ? 'l' : 'r') + (y + h / 2 > (a.t + a.b) / 2 ? 't' : 'b');
  return { x, y, w, sx: p.sx, sy: p.sy };
}
/* après un déplacement : aimante aux bords proches (au clavier, seulement au contact du bord) */
function vfSnap(el, d = VF_M + VF_SNAP) {
  const a = vfArea(),
    r = el.getBoundingClientRect();
  return {
    x: r.left,
    y: r.top,
    w: r.width,
    sx: r.left - a.l < d ? 'l' : a.r - r.right < d ? 'r' : null,
    sy: r.top - a.t < d ? 't' : a.b - r.bottom < d ? 'b' : null
  };
}

/* pastille : posée au coin de la fenêtre le plus proche du bord */
function vfMin(el) {
  if (el.classList.contains('min')) return;
  const a = vfArea(),
    r = el.getBoundingClientRect(),
    right = r.left + r.width / 2 > (a.l + a.r) / 2,
    bottom = r.top + r.height / 2 > (a.t + a.b) / 2;
  el.classList.add('min');
  el.style.width = '';
  el.style.left = (right ? r.right - VF_PILL : r.left) + 'px';
  el.style.top = (bottom ? r.bottom - VF_PILL : r.top) + 'px';
  const pill = el.querySelector('.vfpill');
  if (pill) pill.focus({ preventScroll: true });
}
/* retour de la pastille : la fenêtre s'ouvre du coin où se trouve la pastille */
function vfMax(el) {
  if (!el.classList.contains('min')) return;
  const r = el.getBoundingClientRect(),
    a = vfArea(),
    p = vfPos();
  el.classList.remove('min');
  const right = r.left + r.width / 2 > (a.l + a.r) / 2,
    bottom = r.top + r.height / 2 > (a.t + a.b) / 2;
  el.style.width = Math.max(VF_MIN, p.w) + 'px';
  const w = el.offsetWidth,
    h = el.offsetHeight;
  vfApply(el, { x: right ? r.right - w : r.left, y: bottom ? r.bottom - h : r.top, w: p.w });
  const q = vfApply(el, vfSnap(el));
  vfSave(q);
  const hd = el.querySelector('.vfh');
  if (hd) hd.focus({ preventScroll: true });
}
/* la pastille reste dans la zone libre */
function vfPillFit(el) {
  const a = vfArea(),
    r = el.getBoundingClientRect();
  el.style.left = vfClamp(r.left, a.l + VF_M, a.r - VF_PILL - VF_M) + 'px';
  el.style.top = vfClamp(r.top, a.t + VF_M, a.b - VF_PILL - VF_M) + 'px';
}

/* met chaque fenêtre ouverte dans l'état voulu par l'affichage (flottante ou non) */
function vfFit() {
  if (VD) return;
  const on = wide();
  for (const el of $$(VF_SEL)) {
    if (el.hidden || !el.innerHTML) {
      el.classList.remove('vfl', 'min');
      el.removeAttribute('style');
      continue;
    }
    if (!on) {
      if (el.classList.contains('vfl')) {
        el.classList.remove('vfl', 'min');
        el.removeAttribute('style');
        if (el.id === 'vid' && typeof setStkH === 'function') setStkH();
      }
      continue;
    }
    const was = el.classList.contains('vfl');
    el.classList.add('vfl');
    if (!was && el.id === 'vid' && typeof setStkH === 'function') setStkH();
    if (el.classList.contains('min')) vfPillFit(el);
    else vfApply(el, vfPos());
  }
}
/* à appeler juste après avoir ouvert une fenêtre */
function vfOpen(el) {
  el.classList.remove('min');
  el.removeAttribute('style');
  vfFit();
}
let vfRaf = 0;
const vfLater = () => {
  if (vfRaf) return;
  vfRaf = requestAnimationFrame(() => {
    vfRaf = 0;
    vfFit();
  });
};
addEventListener('resize', vfLater);
/* le volet, la barre du bas ou l'affichage changent : la fenêtre se recale */
const vfMO = new MutationObserver(vfLater);
vfMO.observe(document.documentElement, { attributes: true, attributeFilter: ['data-lay'] });
vfMO.observe(document.body, { attributes: true, attributeFilter: ['class'] });
for (const o of $$('#rail, #pane, #dock'))
  vfMO.observe(o, { attributes: true, attributeFilter: ['hidden', 'class'] });
// la fenêtre change de hauteur (lecteur YouTube chargé, texte d'aide) : elle reste dans l'écran
const vfRO = new ResizeObserver(vfLater);
for (const o of $$(VF_SEL)) vfRO.observe(o);
for (const o of $$('#dock')) vfRO.observe(o);

/* glisser la barre de titre, la poignée de taille ou la pastille */
let VD = null,
  vfNoClick = 0;
document.addEventListener('pointerdown', e => {
  const el = e.target.closest('.vfl');
  if (!el || e.button > 0) return;
  const h = e.target.closest('.vfh, .vfg, .vfpill');
  if (!h || (!h.classList.contains('vfpill') && e.target.closest('button:not(.vfg), a'))) return;
  if (!h.classList.contains('vfpill')) e.preventDefault();
  VD = {
    el,
    h,
    mode: h.classList.contains('vfg') ? 'size' : h.classList.contains('vfpill') ? 'pill' : 'move',
    id: e.pointerId,
    x0: e.clientX,
    y0: e.clientY,
    r: el.getBoundingClientRect(),
    g: el.dataset.g || 'rb',
    moved: false
  };
  try {
    h.setPointerCapture(e.pointerId);
  } catch (err) {}
});
document.addEventListener('pointermove', e => {
  if (!VD || e.pointerId !== VD.id) return;
  const dx = e.clientX - VD.x0,
    dy = e.clientY - VD.y0;
  if (!VD.moved) {
    if (Math.hypot(dx, dy) < 4) return;
    VD.moved = true;
    document.body.classList.add('vfdrag');
  }
  const { el, r } = VD;
  if (VD.mode === 'size') {
    const a = vfArea(),
      left = VD.g[0] === 'l',
      top = VD.g[1] === 't',
      maxW = left ? r.right - a.l - VF_M : a.r - r.left - VF_M,
      w = vfClamp(r.width + (left ? -dx : dx), VF_MIN, Math.max(VF_MIN, maxW));
    el.style.width = w + 'px';
    el.style.left = (left ? r.right - w : r.left) + 'px';
    el.style.top = (top ? r.bottom - el.offsetHeight : r.top) + 'px';
  } else {
    el.style.left = vfClamp(r.left + dx, 0, innerWidth - r.width) + 'px';
    el.style.top = vfClamp(r.top + dy, 0, innerHeight - Math.min(r.height, 40)) + 'px';
  }
});
function vfEnd(e) {
  if (!VD || e.pointerId !== VD.id) return;
  const { el, mode, moved } = VD;
  VD = null;
  document.body.classList.remove('vfdrag');
  if (!moved) return;
  if (mode === 'pill') {
    vfNoClick = Date.now();
    vfPillFit(el);
    return;
  }
  const p = vfApply(el, vfSnap(el));
  vfSave(p);
}
document.addEventListener('pointerup', vfEnd);
document.addEventListener('pointercancel', vfEnd);

/* clavier : flèches sur la barre de titre (Maj : plus vite) */
document.addEventListener('keydown', e => {
  const h = e.target.closest && e.target.closest('.vfl .vfh');
  if (!h || e.target !== h) return;
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!d) return;
  e.preventDefault();
  e.stopPropagation();
  const el = h.closest('.vfl'),
    r = el.getBoundingClientRect(),
    k = e.shiftKey ? 80 : 20;
  vfApply(el, { x: r.left + d[0] * k, y: r.top + d[1] * k, w: r.width });
  vfSave(vfApply(el, vfSnap(el, VF_M + 1)));
});

Object.assign(A, {
  vfmin: b => {
    const el = b.closest('.vfl');
    if (el) vfMin(el);
  },
  vfmax: b => {
    if (Date.now() - vfNoClick < 400) return;
    const el = b.closest('.vfl');
    if (el) vfMax(el);
  }
});
