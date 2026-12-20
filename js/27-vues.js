/* ---------- vues : Pianiste, Guitariste, Chanteur (specs 4.0, section 7) ---------- */
/* Réglage S.prefs.view, valable dans toute l'app. C'est un réglage du compte (ACCT, js/22-synchro.js) :
   connecté, il suit l'utilisateur sur ses appareils (users/{uid}/prefs/compte) ; sinon il reste ici.
   - Pianiste (défaut) : l'affichage habituel.
   - Guitariste (K2) : bandeau de diagrammes en haut de la chanson, mode Apprendre en diagrammes de
     guitare, capo personnel par chanson (formes à jouer ou son réel), capo conseillé, réglage Niveau
     (Débutant, Confirmé) et simplification des accords enrichis. Le moteur est dans js/29-guitare.js.
   - Chanteur : accords masqués sur les paroles (les grilles restent : elles signalent les passages
     instrumentaux), ni tonalité, ni transposition, ni modes Apprendre et Analyser, texte plus grand et
     plus aéré. Ma voix en couleur et en gras, les autres voix plus petites et grisées, bouton « Note de
     départ » dans chaque partie, seules les partitions « Mélodie chantée » (R2, plus bas). */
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
    ? 'Paroles sans accords (les grilles restent), texte plus grand, ma voix en couleur, note de départ de chaque partie, seulement les partitions chantées. Ni tonalité, ni transposition, ni modes Apprendre et Analyser.'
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
  h += `<div class="chips gtopt">${deb ? `<button data-a="gtsimple" class="${gtSimpleOn() ? 'on' : ''}" aria-pressed="${gtSimpleOn()}">Simplifier</button>` : ''}<button data-a="gtfold" aria-expanded="${open}">Diagrammes ${ic(open ? 'up' : 'down')}</button></div>${aideBtn('vues', 'vue Guitariste et capo')}</div>`;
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

/* ---------- ma voix (R2, specs 4.0, 7.4) ----------
   - s.voice : identifiant de ma voix dans la chanson, « - » pour aucune. Couche personnelle (PERSO,
     js/22-synchro.js) : jamais envoyée au groupe.
   - S.prefs.voice : voix par défaut, par son nom (« Alto ») ; réglage du compte (ACCT) : il suit l'utilisateur
     sur ses appareils une fois connecté. Une chanson sans choix prend la voix du même nom, si elle en a une.
   - S.prefs.vxOnly = '1' : « Seulement ma voix », les lignes de voix secondaires des autres sont masquées.
   Ma voix ne change l'affichage qu'en vue Chanteur ; en vues Pianiste et Guitariste, les voix secondaires
   restent en petit et grisées (V1). */
function myVoice(s) {
  const vs = (s && s.voices) || [];
  if (!vs.length || s.voice === '-') return '';
  if (s.voice && vs.some(v => v.id === s.voice)) return s.voice;
  const d = vxSlug(S.prefs.voice || '');
  if (!S.prefs.voice) return '';
  const v = vs.find(x => x.id === d || vxSlug(x.name) === d);
  return v ? v.id : '';
}
const vxOnlyMine = () => S.prefs.vxOnly === '1';
/* rôle d'une voix à l'affichage, en vue Chanteur quand ma voix est choisie : 'me' (ma voix ou Tous), 'ot' */
function vxRole(s, id) {
  if (!id || !isSinger()) return '';
  const me = myVoice(s);
  if (!me) return '';
  return id === me || id === VX_ALL ? 'me' : 'ot';
}
/* marque une ligne de paroles selon la voix qui la chante (la sienne, sinon celle de la partie) */
function vxLineMark(h, s, pi, ln) {
  const p = s.parts[pi],
    r = vxRole(s, ln.voice || (p && p.voice));
  if (!r) return h;
  const v = vxVoice(s, myVoice(s));
  return h.replace(
    'class="',
    r === 'me' ? `style="--vc:${esc((v && v.color) || 'var(--acc)')}" class="vme ` : 'class="vot '
  );
}
function myVoicePill(s) {
  const v = vxVoice(s, myVoice(s));
  return `<button class="pill myv" data-a="myvoice">${vxDot(v ? v.color : '')}Ma voix : ${v ? esc(v.name) : 'aucune'}</button>`;
}
function myVoicePage() {
  const s = cur();
  if (!s) return;
  const me = myVoice(s),
    v = vxVoice(s, me),
    def = S.prefs.voice || '';
  modal(`${mhead('Ma voix', esc(s.title || ''))}
  <p class="sm" style="margin:0 0 10px">Pour toi seulement : ce choix n’est jamais envoyé au groupe. En vue Chanteur, ta voix est en couleur et en gras, les autres plus petites et grisées.</p>
  <div class="sgrp">${srow(
    'Je chante',
    vxChips('myvset', me || '-', [['-', 'Aucune'], ...(s.voices || []).map(x => [x.id, x.name, x.color])])
  )}
  ${srow(
    'Afficher',
    `<div class="chips vxchips">${[
      ['0', 'Toutes les voix'],
      ['1', 'Seulement ma voix']
    ]
      .map(
        ([k, l]) =>
          `<button data-a="myvonly" data-v="${k}" class="${(vxOnlyMine() ? '1' : '0') === k ? 'on' : ''}">${l}</button>`
      )
      .join('')}</div>`
  )}</div>
  <p class="sm" style="margin:10px 0 0">${
    v && vxSlug(v.name) !== vxSlug(def)
      ? `Voix par défaut : ${def ? esc(def) : 'aucune'}.</p><button class="btn w" style="margin-top:8px" data-a="myvdef">${ic('check')}Chanter ${esc(v.name)} par défaut</button>`
      : `Voix par défaut : ${def ? esc(def) : 'aucune'} (Plus › Affichage).</p>`
  }`);
}
/* Plus › Affichage : voix par défaut (réglage du compte) et « Seulement ma voix » */
function myVoicePrefsHTML() {
  const d = S.prefs.voice || '',
    opts = [['', 'Aucune'], ...VX_SUG.map(n => [n, n])];
  if (d && !opts.some(o => vxSlug(o[0]) === vxSlug(d))) opts.push([d, d]);
  return (
    prefBlock(
      'Ma voix par défaut',
      `<div class="chips vxchips">${opts
        .map(
          ([v, l]) =>
            `<button data-a="pref" data-k="voice" data-v="${esc(v)}" class="${vxSlug(v) === vxSlug(d) && !!v === !!d ? 'on' : ''}">${esc(l)}</button>`
        )
        .join('')}</div>`,
      'Prise dans chaque chanson qui a une voix de ce nom ; tu peux en choisir une autre chanson par chanson (« Ma voix », en vue Chanteur).' +
        (CL && CL.user ? ' Elle te suit sur tes appareils.' : '')
    ) +
    prefBlock(
      'En vue Chanteur',
      prefSegm(
        'vxOnly',
        [
          ['0', 'Toutes les voix'],
          ['1', 'Seulement ma voix']
        ],
        vxOnlyMine() ? '1' : '0'
      ),
      'Seulement ma voix : les lignes de voix des autres sont masquées, ainsi que leurs portées.'
    )
  );
}
Object.assign(A, {
  n0play: b => {
    const s = cur(),
      m = s && startNote(s, +b.dataset.pi);
    if (m != null) playKey(m, 1.3);
  },
  myvoice: () => myVoicePage(),
  myvset: b => {
    const s = cur();
    if (!s) return;
    s.voice = b.dataset.v || '-';
    saveSong(s);
    rSong();
    myVoicePage();
  },
  myvonly: b => {
    S.prefs.vxOnly = b.dataset.v;
    savePrefs();
    rSong();
    myVoicePage();
  },
  myvdef: () => {
    const s = cur(),
      v = s && vxVoice(s, myVoice(s));
    if (!v) return;
    setAcctPref('voice', v.name);
    toast(`${v.name} : ta voix par défaut`);
    myVoicePage();
  }
});

/* ---------- éditeur : note de départ d'une partie, partitions chantées et voix liées (R2) ---------- */
function n0Page(pi) {
  const p = E.draft.parts[pi];
  S.pm = pi;
  const st = (d, l, lbl) =>
    `<button class="ib" data-a="n0step" data-d="${d}" aria-label="${lbl}">${l}</button>`;
  modal(`${mhead('Note de départ', esc(p.name), 'mclose', 'vxpback')}
  <p class="sm" style="margin:0 0 10px">La première note chantée de la partie. En vue Chanteur, un bouton la joue avec le timbre choisi, transposition comprise.</p>
  <div class="n0ed">${st(-12, '«', 'Une octave plus bas')}${st(-1, ic('minus'), 'Un demi-ton plus bas')}<b>${p.n0 ? esc(noteOut(p.n0)) : '—'}</b>${st(1, ic('plus'), 'Un demi-ton plus haut')}${st(12, '»', 'Une octave plus haut')}</div>
  <div class="g2" style="margin-top:12px"><button class="big" data-a="n0clr">Aucune</button><button class="big acc" data-a="n0hear"${p.n0 ? '' : ' disabled'}>${ic('play', 1)}Écouter</button></div>`);
}
const n0Val = p => (p.n0 ? esc(noteOut(p.n0)) : 'Aucune');
function stfSingHTML(p, pi) {
  const vs = E.draft.voices || [];
  const vb = k => {
    const v = p.sv && p.sv[k] && vxVoice(E.draft, p.sv[k]);
    return `<button class="tcb" data-a="stfsv" data-pi="${pi}" data-k="${k}">${v ? vxDot(v.color) : ''}${p.staff.two ? STF_VN[k] : 'Voix'} : ${v ? esc(v.name) : 'aucune'}</button>`;
  };
  return `<div class="stfsg"><button class="tcb${stfSung(p) ? ' on' : ''}" data-a="stfsung" data-pi="${pi}" aria-pressed="${stfSung(p)}">${ic(stfSung(p) ? 'check' : 'music')}Mélodie chantée${typeof p.sung === 'boolean' ? '' : ' (auto)'}</button>${vs.length ? stfVs(p).map(vb).join('') : ''}</div>`;
}
Object.assign(A, {
  n0page: b => n0Page(b.dataset.pi != null ? +b.dataset.pi : S.pm),
  n0step: b => {
    const p = E.draft.parts[S.pm];
    mut(() => {
      p.n0 = p.n0 ? clamp(p.n0 + +b.dataset.d, 21, 108) : 60;
    }, false);
    playKey(p.n0, 0.6);
    n0Page(S.pm);
  },
  n0clr: () => {
    mut(() => delete E.draft.parts[S.pm].n0, false);
    n0Page(S.pm);
  },
  n0hear: () => {
    const p = E.draft.parts[S.pm];
    if (p.n0) playKey(p.n0, 1.3);
  },
  stfsung: b => {
    const pi = +b.dataset.pi,
      p = E.draft.parts[pi];
    mut(() => {
      p.sung = !stfSung(p);
    }, false);
    rStaffCard(pi);
  },
  stfsv: b => {
    const pi = +b.dataset.pi,
      k = b.dataset.k,
      p = E.draft.parts[pi];
    S.stfsv = { pi, k };
    modal(`${mhead('Voix de la portée', esc(p.name) + (p.staff.two ? ' · ' + STF_VN[k] : ''))}
    <p class="sm" style="margin:0 0 10px">La voix de la chanson que chante cette portée : elle est surlignée pour qui chante cette voix, et donne sa note de départ.</p>
    <div class="sgrp">${srow('Voix', vxChips('stfsvset', (p.sv && p.sv[k]) || '', [['', 'Aucune'], ...(E.draft.voices || []).map(v => [v.id, v.name, v.color])]))}</div>`);
  },
  stfsvset: b => {
    const { pi, k } = S.stfsv,
      p = E.draft.parts[pi],
      v = b.dataset.v;
    mut(() => {
      p.sv = { ...(p.sv || {}) };
      if (v) p.sv[k] = v;
      else delete p.sv[k];
      if (!p.sv.rh && !p.sv.lh) delete p.sv;
    }, false);
    closeModal();
    rStaffCard(pi);
  }
});
/* paroles sous les notes d'une portée (w:), validées à la sortie du champ */
document.addEventListener('change', e => {
  const t = e.target;
  if (!t.classList || !t.classList.contains('stfwin') || !E) return;
  const pi = +t.dataset.pi,
    v = t.dataset.v,
    p = E.draft.parts[pi];
  if (!p || p.kind !== 'staff') return;
  mut(() => {
    const w = { ...(p.staff.w || {}), [v]: t.value };
    p.staff.w = w;
    sanStaffW(p.staff);
  }, false);
  renderStaffEdit(pi);
});
