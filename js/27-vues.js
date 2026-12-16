/* ---------- vues : Pianiste, Guitariste, Chanteur (specs 4.0, section 7) ---------- */
/* Réglage S.prefs.view, valable dans toute l'app. C'est un réglage du compte (ACCT, js/22-synchro.js) :
   connecté, il suit l'utilisateur sur ses appareils (users/{uid}/prefs/compte) ; sinon il reste ici.
   - Pianiste (défaut) : l'affichage habituel.
   - Guitariste (K2) : bandeau de diagrammes en haut de la chanson, mode Apprendre en diagrammes de
     guitare, capo personnel par chanson (formes à jouer ou son réel), capo conseillé, réglage Niveau
     (Débutant, Confirmé) et simplification des accords enrichis. Le moteur est dans js/29-guitare.js.
   - Chanteur : accords masqués sur les paroles (les grilles restent : elles signalent les passages
     instrumentaux), ni tonalité, ni transposition, ni modes Apprendre et Analyser, texte plus grand et
     plus aéré. Ma voix, la note de départ et les portées chantées viennent avec la tâche R2. */
const VIEWS = [
  ['piano', 'Pianiste'],
  ['guitare', 'Guitariste'],
  ['chant', 'Chanteur']
];
const viewOf = () => (VIEWS.some(v => v[0] === S.prefs.view) ? S.prefs.view : 'piano');
const isSinger = () => viewOf() === 'chant';
/* taille du texte en vue Chanteur : un peu plus grande que le réglage (les accords libèrent de la place) */
const songFont = () => (isSinger() ? Math.round(S.prefs.font * 1.12) : S.prefs.font);
const viewHint = v =>
  v === 'chant'
    ? 'Paroles sans accords (les grilles restent), texte plus grand. Ni tonalité, ni transposition, ni modes Apprendre et Analyser.'
    : v === 'guitare'
      ? 'Accords sur les paroles, diagrammes des accords en haut de la chanson, capodastre par chanson, mode Apprendre à la guitare.'
      : 'Accords sur les paroles, transposition, modes Apprendre et Analyser.';
/* pose html[data-view] (styles propres à chaque vue) et quitte ce que la vue n'a plus */
function applyView() {
  const v = viewOf();
  document.documentElement.dataset.view = v;
  if (v === 'chant') {
    S.learn = false;
    document.body.classList.remove('learn');
    if (S.anOpen) closeModal();
  }
}
/* une action réservée aux instrumentistes ne fait rien en vue Chanteur (raccourci, menu resté ouvert…) */
const instrOnly = fn =>
  function () {
    if (isSinger()) return;
    return fn.apply(this, arguments);
  };
for (const k of ['tup', 'tdown', 'acc', 'learn', 'learnall', 'anopen', 'reset'])
  if (A[k]) A[k] = instrOnly(A[k]);

/* ---------- vue Guitariste (specs 4.0, section 7.2, tâche K2) ----------
   - Capo : s.gcapo, réglé par chanson, dans la couche perso (comme shift, jamais envoyé au groupe).
     Il ne change pas la tonalité : on affiche les formes à jouer, ou le son réel (S.gtReal) pour parler
     avec le pianiste. Il n'existe que dans cette vue.
   - Niveau (S.prefs.gtLvl) : 'deb' Débutant (défaut : capo conseillé, diagrammes visibles, simplification
     proposée) ou 'conf' Confirmé (diagrammes repliés, pas de conseil).
   - Simplification (S.prefs.gtSimple, débutant seulement) : Cadd9 → C, le nom d'origine en petit. */
const isGuitar = () => viewOf() === 'guitare';
const gtLvl = () => (S.prefs.gtLvl === 'conf' ? 'conf' : 'deb');
const gtCapo = s => (isGuitar() && s ? +s.gcapo || 0 : 0);
const gtSimpleOn = () => gtLvl() === 'deb' && S.prefs.gtSimple === true;
/* accord affiché (déjà transposé) → {c : nom à afficher, o : nom d'origine en petit} */
function gtFx(s) {
  const k = gtCapo(s),
    simp = gtSimpleOn();
  if (!(k && !S.gtReal) && !simp) return null;
  return x => {
    const c = k && !S.gtReal ? gtShape(x, k) : x;
    if (simp) {
      const b = gtSimplify(c);
      if (b !== c) return { c: b, o: c };
    }
    return { c };
  };
}
/* dessine avec les formes au capo et la simplification (vue Guitariste seulement) */
function withChordFx(s, fn) {
  CHORD_FX = isGuitar() ? gtFx(s) : null;
  try {
    return fn();
  } finally {
    CHORD_FX = null;
  }
}
/* nom affiché → forme jouée (en son réel, les noms affichés sont ceux qui sonnent) */
const gtPlayed = (c, s) => {
  const k = gtCapo(s);
  return k && S.gtReal ? gtTr(c, -k) : c;
};
/* accords de la chanson dans l'ordre d'apparition : {real : son réel transposé, shape : forme jouée} */
function gtChordList(s) {
  const k = gtCapo(s),
    simp = gtSimpleOn(),
    seen = new Set(),
    out = [];
  for (const c of allChords(s)) {
    const real = showChord0(c, s);
    let shape = k ? gtShape(real, k) : real;
    if (simp) shape = gtSimplify(shape);
    if (seen.has(shape)) continue;
    seen.add(shape);
    out.push({ real: k ? gtTr(shape, k) : real, shape });
  }
  return out;
}
const GT_ADV = new Map();
function gtAdviceFor(s) {
  const real = [...new Set(allChords(s).map(c => showChord0(c, s)))],
    simp = gtSimpleOn(),
    key = real.join(' ') + '|' + simp;
  if (!GT_ADV.has(key)) GT_ADV.set(key, gtAdvise(real, { simple: simp }));
  return GT_ADV.get(key);
}
/* diagrammes repliés ? Confirmé : repliés par défaut ; un toucher sur « Diagrammes » vaut pour la séance */
const gtOpen = () => (S.gtFold != null ? !S.gtFold : gtLvl() === 'deb');
/* bandeau de la vue Guitariste, en haut de la chanson */
function gtBannerHTML(s) {
  if (!isGuitar()) return '';
  const k = gtCapo(s),
    deb = gtLvl() === 'deb',
    list = gtChordList(s);
  if (!list.length) return '';
  const open = gtOpen();
  let h = `<div class="gtb"><div class="gtbar"><div class="seg gtcap"><button data-a="gtcap" data-d="-1" aria-label="Descendre le capo"${k ? '' : ' aria-disabled="true"'}>${ic('minus')}</button><div><small>Capo</small>${k ? 'Case ' + k : 'Sans'}</div><button data-a="gtcap" data-d="1" aria-label="Monter le capo"${k >= 11 ? ' aria-disabled="true"' : ''}>${ic('plus')}</button></div>`;
  if (k)
    h += `<div class="segm gtsw" role="group" aria-label="Noms des accords"><button data-a="gtreal" data-v="0" class="${S.gtReal ? '' : 'on'}">Formes</button><button data-a="gtreal" data-v="1" class="${S.gtReal ? 'on' : ''}">Son réel</button></div>`;
  h += `<div class="chips gtopt">${deb ? `<button data-a="gtsimple" class="${gtSimpleOn() ? 'on' : ''}" aria-pressed="${gtSimpleOn()}">Simplifier</button>` : ''}<button data-a="gtfold" aria-expanded="${open}">Diagrammes ${ic(open ? 'up' : 'down')}</button></div></div>`;
  if (k) {
    const x = list[0];
    h += `<p class="sm gtinfo">Capo ${k} : ${S.gtReal ? 'les accords affichés sont ceux qui sonnent' : 'les accords affichés sont les formes à jouer'} (forme ${esc(x.shape)} = son ${esc(x.real)})</p>`;
  }
  if (deb) {
    const a = gtAdviceFor(s);
    if (a.best && a.best.capo !== k)
      h += `<button class="gtadv" data-a="gtadv" data-n="${a.best.capo}">Conseil : ${esc(a.text)}</button>`;
  }
  if (open)
    h += `<div class="gtds">${list
      .map(x => {
        const p = gtBest(x.shape);
        return `<button class="gtdi" data-a="gtpos" data-c="${esc(x.shape)}" aria-label="${esc(x.shape)} : autres positions">${p ? gtSVG(p, { name: x.shape, w: 76 }) : `<span class="gtno"><b>${esc(x.shape)}</b><small>pas de position</small></span>`}${k ? `<small>son ${esc(x.real)}</small>` : ''}</button>`;
      })
      .join('')}</div>`;
  return h + '</div>';
}
/* fenêtre d'un accord : diagramme, autres positions, écoute, accords voisins (bandeau et mode Apprendre) */
function gtModal(shape, i = 0) {
  const s = cur(),
    k = gtCapo(s),
    ps = gtPositions(shape),
    list = s ? gtChordList(s) : [],
    at = list.findIndex(x => x.shape === shape);
  i = Math.max(0, Math.min(ps.length - 1, i));
  S.gtm = { c: shape, i };
  S.lchord = shape;
  const p = ps[i];
  const real = k ? gtTr(shape, k) : '';
  modal(`<div class="gtm"><h2 style="font-family:var(--sans);font-weight:700;color:var(--ch)">${esc(shape)}${real ? ` <small class="sm">capo ${k}, son ${esc(real)}</small>` : ''}</h2>
  ${
    p
      ? `<div class="gtbig">${gtSVG(p, { w: 200 })}</div><p class="sm gtlv">${ps.length > 1 ? `Position ${i + 1} sur ${ps.length} · ` : ''}${GT_LVL[p.lvl]}${p.barre ? ` · barré case ${p.barre.fret}` : ''}</p>
  ${ps.length > 1 ? `<p class="sm" style="margin:10px 0 6px">Autres positions</p><div class="gtps">${ps.map((q, j) => `<button data-a="gtsel" data-i="${j}" class="${j === i ? 'on' : ''}" aria-label="Position ${j + 1} : ${GT_LVL[q.lvl]}">${gtSVG(q, { w: 54, fingers: false })}<small>${GT_LVL[q.lvl]}</small></button>`).join('')}</div>` : ''}
  <div class="g2" style="margin-top:12px"><button class="big acc" data-a="gtplay">${ic('play', 1)}Écouter</button><button class="big" data-a="gtplay" data-arp="1">${ic('music')}Arpège</button></div>`
      : `<p class="sm">Aucune position trouvée pour cet accord.</p>`
  }
  ${list.length > 1 ? `<div class="g2" style="margin-top:10px"><button class="big" data-a="gtnext" data-d="-1"${at > 0 ? '' : ' aria-disabled="true"'}>${ic('back')}Précédent</button><button class="big" data-a="gtnext" data-d="1"${at >= 0 && at < list.length - 1 ? '' : ' aria-disabled="true"'}>Suivant${ic('right')}</button></div><p class="sm" style="margin:12px 0 6px">Accords de la chanson</p><div class="pkc">${list.map(x => `<button data-a="gtchip" data-c="${esc(x.shape)}" ${x.shape === shape ? 'style="background:var(--ch);color:var(--bg)"' : ''}>${esc(x.shape)}</button>`).join('')}</div>` : ''}
  <button class="big w" style="margin-top:12px" data-a="mclose">${S.anBack ? 'Retour à l’analyse' : 'Fermer'}</button></div>`);
}
/* joue la position affichée (avec le capo : on entend le son réel) */
function gtPlay(arp) {
  const s = cur(),
    g = S.gtm,
    p = g && gtPositions(g.c)[g.i];
  if (!p) return;
  try {
    MET.ac = MET.ac || new (window.AudioContext || window.webkitAudioContext)();
    const a = MET.ac;
    a.resume();
    gtMidi(p, gtCapo(s)).forEach((m, i) => {
      const t = a.currentTime + (arp ? i * 0.22 : i * 0.03),
        f = 440 * Math.pow(2, (m - 69) / 12);
      softNote(a, f, t, arp ? 1.1 : 1.8, 0.85);
    });
  } catch (e) {
    toast('Son indisponible');
  }
}
function gtRedraw() {
  rSong();
  rTools();
}
async function gtSetCapo(s, n) {
  n = Math.max(0, Math.min(11, n | 0));
  if (n) s.gcapo = n;
  else delete s.gcapo;
  await saveSong(s);
  gtRedraw();
}
Object.assign(A, {
  gtcap: b => {
    const s = cur();
    if (s && isGuitar()) gtSetCapo(s, gtCapo(s) + +b.dataset.d);
  },
  gtadv: b => {
    const s = cur();
    if (!s || !isGuitar()) return;
    gtSetCapo(s, +b.dataset.n);
    toast('Capo ' + b.dataset.n + ' appliqué');
  },
  gtreal: b => {
    S.gtReal = b.dataset.v === '1';
    gtRedraw();
  },
  gtsimple: () => {
    S.prefs.gtSimple = !gtSimpleOn();
    savePrefs();
    gtRedraw();
  },
  gtfold: () => {
    S.gtFold = gtOpen();
    gtRedraw();
  },
  gtpos: b => gtModal(b.dataset.c),
  gtchip: b => gtModal(b.dataset.c),
  gtsel: b => S.gtm && gtModal(S.gtm.c, +b.dataset.i),
  gtnext: b => {
    const s = cur(),
      list = s ? gtChordList(s) : [],
      at = S.gtm ? list.findIndex(x => x.shape === S.gtm.c) : -1,
      n = list[at + +b.dataset.d];
    if (n) gtModal(n.shape);
  },
  gtplay: b => gtPlay(b.dataset.arp === '1')
});
