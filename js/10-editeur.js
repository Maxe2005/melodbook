/* ---------- ÉDITEUR ---------- */
let E = null;
const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'],
  QUALS = ['', 'm', '7', 'm7', 'maj7', 'sus2', 'sus4', 'add9', 'dim', 'aug', '6', '9', '5', 'm7b5'];
function openEditor(s, isNew) {
  // chanson verrouillée par un admin du groupe : la page de modification ne s'ouvre pas (le bouton du menu Outils le dit)
  if (!isNew && typeof grpLocked === 'function' && grpLocked(s)) {
    toast(`Chanson verrouillée par un admin de ${spName(spaceOf(s))}`);
    return false;
  }
  S.stf = null;
  if (staffPlayStop) staffPlayStop();
  E = {
    draft: clone(strip(s)),
    orig: clone(strip(s)), // version de départ du brouillon (base des intégrations, répète en direct)
    ext: null, // modification arrivée d'ailleurs pendant l'édition : { who, u }
    isNew: !!isNew,
    mode: (E && E.mode) || 'chords',
    undo: [],
    redo: [],
    dirty: !!isNew,
    text: '',
    pk: null,
    moving: null,
    leaving: false,
    typing: false,
    tgt: saveTgt(s, isNew) // cible d'enregistrement (§ 6.1)
  };
  if (E.draft.lg) lgEdStart(s); // chanson en deux langues : l'éditeur s'ouvre dans la langue lue (js/39-langues.js)
  stopScroll();
  metStop();
  S.tools = false;
  show('edit');
}
const KEYRE = /^([A-G][#b♯♭]?)(m(?!aj))?/;
const flatKey = (r, minor) => /b|♭/.test(r) || (minor ? ['D', 'G', 'C', 'F'].includes(r) : r === 'F');
function keyChanged(prev, nv) {
  if (!E) return;
  E.keyPrev = nv;
  const a = String(prev || '').match(KEYRE),
    b = String(nv || '').match(KEYRE);
  if (!a || !b) return;
  const ia = IDX[a[1].replace('♯', '#').replace('♭', 'b')],
    ib = IDX[b[1].replace('♯', '#').replace('♭', 'b')];
  if (ia === undefined || ib === undefined || ia === ib || !!a[2] !== !!b[2]) return;
  if (!allChords(E.draft).length) return;
  let d = (((ib - ia) % 12) + 12) % 12;
  if (d > 6) d -= 12;
  S.kchg = { d, fl: flatKey(b[1], !!b[2]), from: prev, to: nv };
  modal(
    `<h2>Transposer la chanson ?</h2><p class="mq">Tu passes de <b>${esc(prev)}</b> à <b>${esc(nv)}</b> (${d > 0 ? '+' : ''}${d} demi-ton${Math.abs(d) > 1 ? 's' : ''}). Veux-tu transposer tous les accords dans la nouvelle tonalité ?</p><div class="g2"><button class="big" data-a="kno">Juste la tonalité</button><button class="big acc" data-a="kyes">Tout transposer</button></div>`
  );
}
const edH = () => {
  const h = $('.ehead');
  return (h ? h.offsetHeight : 60) + 12;
};
function snap() {
  E.undo.push(JSON.stringify(E.draft));
  if (E.undo.length > 200) E.undo.shift();
  E.redo = [];
  E.dirty = true;
  updUndo();
}
function mut(fn, rerender = true) {
  snap();
  fn();
  if (rerender) rEditBody();
}
/* couplets numérotés automatiquement (specs 4.2, § 7.2) : une partie de type couplet nommée exactement
   « Couplet n » est renumérotée dans l'ordre de la chanson après chaque ajout, suppression, duplication,
   déplacement ou changement de type. Les couplets renommés (« Couplet final », « Couplet 2 bis ») ne sont
   pas touchés et ne comptent pas (Q10 : B). Sert aussi aux blocs de la création (même forme name/type). */
const CPLRE = /^Couplet \d+$/;
function cplRenum(ps) {
  let n = 0;
  for (const p of ps || []) if (p.type === 'couplet' && CPLRE.test(p.name || '')) p.name = 'Couplet ' + ++n;
}
function updUndo() {
  $$('[data-a=eundo]').forEach(u => u.setAttribute('aria-disabled', E.undo.length ? 'false' : 'true'));
  $$('[data-a=eredo]').forEach(r => r.setAttribute('aria-disabled', E.redo.length ? 'false' : 'true'));
}
const lineOf = (pi, li) => E.draft.parts[pi] && E.draft.parts[pi].lines[li];
/* garder la zone de travail à l'écran quand l'éditeur se redessine */
function edAnchor() {
  const top = edH();
  if ((E && E.mode === 'text') || $('#ebx.fh')) return null;
  if (false) {
    const ta = $('#etx');
    if (!ta) return null;
    const r = ta.getBoundingClientRect(),
      lh = 21,
      pad = parseFloat(getComputedStyle(ta).paddingTop) || 0;
    const line = Math.max(0, Math.floor((top - r.top - pad) / lh));
    const L = (E.text || '').split('\n');
    let pi = -1;
    for (let i = 0; i <= Math.min(line, L.length - 1); i++) if (/^##\s/.test(L[i])) pi++;
    return { pi: String(Math.max(0, pi)), li: null, off: top + 4, text: true };
  }
  for (const el of $$('#ebody .el')) {
    const r = el.getBoundingClientRect();
    if (r.bottom > top + 4) return { pi: el.dataset.pi, li: el.dataset.li, off: r.top };
  }
  for (const el of $$('#ebody .ep')) {
    const r = el.getBoundingClientRect();
    if (r.bottom > top + 4) return { pi: el.dataset.pi, li: null, off: r.top };
  }
  return null;
}
function edRestore(a) {
  if (!a || (E && E.mode === 'text')) return;
  let y = null;
  if (E && E.mode === 'text') {
    const ta = $('#etx');
    if (!ta) return;
    autosize(ta);
    const L = (E.text || '').split('\n');
    let n = -1,
      line = 0;
    for (let i = 0; i < L.length; i++) {
      if (/^##\s/.test(L[i])) {
        n++;
        if (n === +a.pi) {
          line = i;
          break;
        }
      }
    }
    const r = ta.getBoundingClientRect(),
      pad = parseFloat(getComputedStyle(ta).paddingTop) || 0;
    y = r.top + pad + line * 21 - a.off;
  } else {
    const el =
      (a.li != null && $(`#ebody .el[data-pi="${a.pi}"][data-li="${a.li}"]`)) ||
      $(`#ebody .ep[data-pi="${a.pi}"]`);
    if (el) y = el.getBoundingClientRect().top - a.off;
  }
  if (y !== null && Math.abs(y) > 1) window.scrollTo(0, window.scrollY + y);
}
function keepScroll(fn) {
  if (S.view !== 'edit' || !$('#ebody')) return fn();
  const fx = $('#ebx.fh'),
    sl = fx ? fx.scrollLeft : null,
    ta0 = $('#etx'),
    tt = ta0 ? ta0.getBoundingClientRect().top : null,
    a = fx ? null : edAnchor(),
    m = $('main');
  m.style.minHeight = document.documentElement.scrollHeight + 'px';
  try {
    fn();
  } finally {
    if (E && E.mode === 'text') {
      const ta = $('#etx');
      if (ta) {
        ta.style.height = 'auto';
        ta.style.height = ta.scrollHeight + 'px';
      }
    }
    m.style.minHeight = '';
    edRestore(a);
    const nx = $('#ebx.fh');
    if (sl !== null && nx && Math.abs(nx.scrollLeft - sl) > 1) nx.scrollLeft = sl;
    // mode Texte : la zone de texte reste au même endroit de l'écran (volet ouvert ou masqué…)
    const ta = tt !== null && $('#etx');
    if (ta) {
      const d = ta.getBoundingClientRect().top - tt;
      if (Math.abs(d) > 1) window.scrollTo(0, window.scrollY + d);
    }
  }
}
/* ---------- fenêtre « Infos de la chanson » (lecture et éditeur, § 8.1) ---------- */
function infoGridHTML(d) {
  return `<div class="grid">
   <div class="s2"><label class="f" for="ft">Titre</label><input type="text" id="ft" data-f="title" value="${esc(d.title)}"></div>
   <div class="s2 artf" style="margin:0"><label class="f" for="fa">Artiste</label><input type="text" id="fa" data-f="artist" data-art="1" autocomplete="off" value="${esc(d.artist)}"><div class="artb"></div><div class="arts"></div></div>
   
   <div class="s2"><label class="f" for="fk">Tonalité de base</label><div class="row"><input type="text" id="fk" data-f="key" value="${esc(d.key)}" placeholder="Am, Cm, F…" style="flex:1;min-width:0">${(() => {
     const dk = songKey({ ...d, key: '', shift: 0, fl: d.fl0 });
     return dk && dk !== d.key
       ? `<button class="btn" data-a="keydetect" data-k="${esc(dk)}">Utiliser ${esc(dk)}</button>`
       : '';
   })()}</div><p class="sm" style="margin-top:4px">Idéalement celle de la version originale (la vidéo).</p></div>
   <div><label class="f" for="fb">Tempo (BPM)</label><input type="number" id="fb" data-f="bpm" min="30" max="260" inputmode="numeric" value="${d.bpm || ''}" placeholder="92"></div>
   <div><label class="f" for="fs">Mesure</label><select id="fs" data-f="sig">${[2, 3, 4, 5, 6, 7].map(n => `<option value="${n}" ${(d.sig || 4) === n ? 'selected' : ''}>${n} temps</option>`).join('')}</select></div>
   <div class="s2"><label class="f" for="fy">Vidéo YouTube</label><div class="row"><input type="url" id="fy" data-f="yt" value="${esc(d.yt)}" placeholder="Colle le lien de la vidéo" inputmode="url" style="flex:1;min-width:0"><a class="btn" data-yts="edit" href="https://www.youtube.com/" target="_blank" rel="noopener">Chercher</a></div><p class="sm" id="fyh" style="margin-top:4px"></p></div>
   <div class="s2"><label class="f" for="fsrc">Source</label><select id="fsrc" data-f="srcType">${[
     ['', 'Non renseignée'],
     ['ug', 'Ultimate Guitar'],
     ['ch', 'Chordie'],
     ['bac', 'La Boîte à chansons'],
     ['orig', 'Création originale'],
     ['ext', 'Autre source (lien ou mention)']
   ]
     .map(([k, l]) => `<option value="${k}" ${srcTypeOf(d) === k ? 'selected' : ''}>${l}</option>`)
     .join('')}</select>
    <input type="url" id="fsrcu" data-f="src" value="${esc(d.src || '')}" placeholder="Lien (facultatif)" inputmode="url" style="margin-top:6px" ${SRC_URL_TYPES.includes(srcTypeOf(d)) ? '' : 'hidden'}>
    <input type="text" id="fsrcn" data-f="srcNote" value="${esc(d.srcNote || '')}" placeholder="Mention : livre, site, professeur…" style="margin-top:6px" ${srcTypeOf(d) === 'ext' ? '' : 'hidden'}></div>
   ${vxEdMetaHTML(d)}
   <div class="s2"><label class="f" for="fn">Note générale</label><textarea id="fn" data-f="notes" rows="2">${esc(d.notes)}</textarea></div></div>`;
}
/* ouvre la fenêtre ; depuis la lecture, le brouillon est celui de l'éditeur (ouvert derrière, sans l'afficher) */
function infoShow() {
  if (!E) return;
  const d = E.draft;
  E.info = true;
  modal(
    `<div class="infom"><h2>Infos de la chanson</h2>${infoGridHTML(d)}${E.isNew ? '' : `<details class="provd"><summary>Provenance</summary>${provHTML(d, E.infoOnly && !E.dirty)}</details>`}${
      E.infoOnly
        ? `<div class="g2" style="margin-top:14px"><button class="big" data-a="infocancel">Annuler</button>${saveBtnHTML('infosave', 'big acc')}</div>`
        : `<button class="big acc w" style="margin-top:14px" data-a="mclose">${ic('check')}OK</button>`
    }</div>`
  );
  updArt($('#fa'), false);
  if (d.yt) updYtHint($('#fy'), $('#fyh'));
}
/* la fenêtre vient d'être fermée (croix, Échap, bouton) */
function infoDone() {
  if (!E) return;
  E.info = false;
  if (E.infoOnly) {
    E.infoOnly = false;
    if (!E.dirty && !E.leaving) {
      const id = E.draft.id;
      E = null;
      show(id && S.songs.has(id) ? 'song' : 'search');
    }
  }
}
function rEdit() {
  return keepScroll(rEdit0);
}
function rEditBody() {
  return keepScroll(rEditBody0);
}
/* Accords / Paroles / Texte : dans l'en-tête, ou dans le volet sur grand écran.
   Tout replier : dans le volet sur grand écran ; volet masqué, dans l'en-tête ;
   sinon (téléphone, tablette sans volet) en bas à gauche de la barre du plan (rDock), comme en lecture. */
const edModesHTML = () =>
  `<div class="segm emodes">${[
    ['chords', 'Accords'],
    ['lyrics', 'Paroles'],
    ['timing', 'Minutage'],
    ['text', 'Texte']
  ]
    .map(([m, l]) => `<button data-a="emode" data-m="${m}" class="${E.mode === m ? 'on' : ''}">${l}</button>`)
    .join('')}</div>`;
function edFoldHTML() {
  if (E.mode === 'text') return '';
  const any = E.draft.parts.some(p => !FOLD.has(p.id));
  return `<button class="ib" data-a="foldall" aria-label="${any ? 'Tout replier' : 'Tout déplier'}" title="${any ? 'Tout replier' : 'Tout déplier'}">${ic(any ? 'up' : 'down')}</button>`;
}
function rEdit0() {
  if (!E) {
    S.view = 'song';
    return rSong();
  }
  const d = E.draft;
  // grand écran avec le volet ouvert : Annuler, Rétablir et les modes passent dans le volet
  const rl = edRailOn();
  $('#v-edit').innerHTML =
    `<div class="ehead${rl ? ' erl' : ''}"><div class="ebar"><button class="ib" data-a="ecancel" aria-label="Fermer l'éditeur">${ic('x')}</button><button class="et" data-a="infoopen" aria-label="Infos de la chanson : modifier le titre, l’artiste, la tonalité…"><span id="ett">${esc(d.title || 'Nouvelle chanson')}</span>${ic('edit')}</button>${lgEdTagHTML()}${rl ? '' : `<button class="ib" data-a="eundo" aria-label="Annuler">${ic('undo')}</button><button class="ib" data-a="eredo" aria-label="Rétablir">${ic('redo')}</button>`}${rl ? aideBtn('modifier', 'modifier une chanson') : ''}${saveBtnHTML('esave', 'btn acc')}</div>
  ${rl ? '' : `<div class="erow2">${edModesHTML()}${railMode() ? edFoldHTML() : ''}<button class="ib" data-a="edmore" aria-label="Outils de l’éditeur" title="Outils de l’éditeur">${ic('dots')}</button>${aideBtn('modifier', 'modifier une chanson')}</div>`}</div>
  <p class="sm" id="ehint"></p>
  <div id="eext"></div><div id="ebanner"></div><div id="ebx"><div id="ebody"></div></div>`;
  edExtRefresh();
  rEditBody0();
  updUndo();
}
function rEditBody0() {
  const d = E.draft;
  /* les petits textes d'aide de chaque mode sont retirés (spec 4.3 § 7, T1 à T3) : le guide les explique */
  const eh = $('#ehint');
  if (eh) {
    eh.textContent = '';
    eh.hidden = true;
  }
  let b = '';
  // Lecteur dans le groupe du contexte, ou chanson verrouillée : la mention de la cible (specs 5.0, § 6.1)
  b += tgtNote();
  b += lgEdBanner(); // lignes à revoir dans l'une ou l'autre langue (js/39-langues.js)
  if (E.fromCreate && E.mode === 'chords')
    b += `<div class="banner" style="background:var(--s1);color:var(--ink)"><span>Étape 3 : touche une lettre pour poser un accord sur la bonne syllabe. Pour un refrain qui revient, ⋯ de la partie → « Copier les accords d'une autre partie ».</span><button class="btn" data-a="nofc">OK</button></div>`;
  if (E.mode === 'timing' && !E.lrp) b += lrCalBanner(); // calage du minutage par ligne sur la vidéo (js/41-paroles-synchro.js)
  if (E.moving)
    b += `<div class="banner"><span>Touche le nouvel emplacement de l'accord.</span><button class="btn" data-a="mvcancel">Annuler</button></div>`;
  if (E.vmove)
    b += `<div class="banner"><span>Touche le nouvel emplacement des mots, sous les paroles.</span><button class="btn" data-a="vxmvcancel">Annuler</button></div>`;
  if (d.shift)
    b += `<div class="banner"><span>La chanson est affichée transposée (${d.shift > 0 ? '+' : ''}${d.shift}). Ici tu vois la tonalité d'origine.</span><button class="btn" data-a="bake">Appliquer la transposition</button></div>`;
  $('#ebanner').innerHTML = b;
  setTimeout(() => (rDock(), edRailRefresh(), cpSync()), 0);
  if (E.mode === 'text') {
    $('#ebody').innerHTML =
      `<textarea id="etx" spellcheck="false" autocapitalize="off" wrap="off">${esc(E.text)}</textarea><details class="help"><summary class="sm" style="min-height:40px;display:flex;align-items:center">Aide sur le format texte</summary><pre>{title: Titre}  {artist: Artiste}
{tempo: 92}  {time: 4/4}  {youtube: https://youtu.be/…}

## Couplet 1 @0:25      → partie + minutage vidéo
[Am]Le matin se lè[F]ve  → accord juste avant la syllabe
Le soleil @0:31.20      → début de la ligne dans la vidéo
[Am]  [F]  [C]  [G]      → ligne d'accords seule
> (×2)                  → commentaire
%% Gratter doucement     → note sur la ligne précédente</pre></details>`;
    {
      const ta = $('#etx');
      if (ta) {
        ta.style.height = 'auto';
        ta.style.height = ta.scrollHeight + 'px';
      }
    }
    edFlow();
    return;
  }
  if (E.mode === 'timing') {
    // mode Minutage (js/41-paroles-synchro.js)
    $('#ebody').innerHTML = E.lrp ? lrPageHTML() : tmBodyHTML(d);
    tmMark();
    edFlow();
    ltMark();
    return;
  }
  $('#ebody').innerHTML =
    d.parts.map((p, pi) => emodHTML(p, pi) + partEditHTML(p, pi)).join('') +
    `<div class="g2" style="margin-top:6px"><button class="big" data-a="addpart">${ic('plus')}Partie</button><button class="big" data-a="addstaff">${ic('music')}Partition</button></div>`;
  if (E.mode === 'lyrics') $$('#ebody .lt').forEach(autosize);
  lgEdMark();
  d.parts.forEach((p, pi) => {
    if (p.kind === 'staff') renderStaffEdit(pi);
  });
  edFlow();
  ltMark();
}
function partEditHTML(p, pi) {
  const dnd = pdgFolded();
  return `<div class="ep${FOLD.has(p.id) ? ' folded' : ''}${dnd ? ' dnd' : ''}" data-pi="${pi}" style="--pc:${pcol(p)}">${p.rep > 1 ? `<div class="eprep">Partie jouée ${edRepB('p', pi, 0, p.rep)}</div>` : ''}<div class="eph">${dnd ? pgripHTML : ''}<button class="ib efold" data-a="fold" data-id="${esc(p.id)}" aria-expanded="${!FOLD.has(p.id)}" aria-label="${FOLD.has(p.id) ? 'Déplier' : 'Replier'} la partie">${ic(FOLD.has(p.id) ? 'right' : 'down')}</button><select data-pf="type" data-pi="${pi}" aria-label="Type de partie">${Object.entries(
    PT
  )
    .map(([k, [n]]) => `<option value="${k}" ${p.type === k ? 'selected' : ''}>${n}</option>`)
    .join(
      ''
    )}</select><input type="text" data-pf="name" data-pi="${pi}" value="${esc(p.name)}" aria-label="Nom de la partie"><button class="ib" data-a="pmenu" data-pi="${pi}" aria-label="Options de la partie">${ic('dots')}</button></div>${vxEdPartChip(p, pi)}
  ${FOLD.has(p.id) ? `<button class="fprev" data-a="fold" data-id="${esc(p.id)}">${esc(partPreview(p))}</button>` : p.kind === 'staff' ? staffCardHTML(p, pi) : `<div class="epl">${grpLines(p.lines, (ln, li) => (E.mode === 'chords' ? lineChordEdit(ln, pi, li) : lineLyricEdit(ln, pi, li)), { ed: true, pi })}</div><div class="row" style="gap:4px"><button class="addl" data-a="addline" data-pi="${pi}">${ic('plus')}Ligne</button><button class="addl" data-a="addbars" data-pi="${pi}">${ic('plus')}Grille de mesures</button></div>`}</div>`;
}
function emodHTML(p, pi) {
  if (!p.mod || pi === 0) return '';
  const d = keyDiff(effKey(E.draft, pi - 1), p.mod);
  return `<div class="emod">${ic('modu')}<span>Modulation en <b>${esc(p.mod)}</b>${d ? ` <span class="sm">(${d > 0 ? '+' : ''}${d})</span>` : ''}</span><button class="btn" data-a="modedit" data-pi="${pi}">Modifier</button><button class="ib" data-a="moddel" data-pi="${pi}" aria-label="Supprimer la modulation">${ic('x')}</button></div>`;
}
function modModal(pi) {
  const prev = effKey(E.draft, pi - 1),
    p = E.draft.parts[pi],
    m = String(prev).match(KEYRE);
  S.modPi = pi;
  {
    const cm = String(p.mod || '').match(/^([A-G][#b♯♭]?)(m?)$/);
    const toR = r => {
      const i = IDX[r.replace('♯', '#').replace('♭', 'b')];
      return i == null ? null : ROOTS[i];
    };
    S.modR = cm ? toR(cm[1]) : null;
    S.modMi = cm ? !!cm[2] : !!(m && m[2]);
  }
  const ri = IDX[m ? m[1].replace('♯', '#').replace('♭', 'b') : 'C'],
    kn = (i, mi) => {
      const a = SH[((i % 12) + 12) % 12],
        b = FL[((i % 12) + 12) % 12],
        t = mi ? MIN5 : MAJ5,
        fa = t[a],
        fb = t[b];
      return (fa == null ? 99 : Math.abs(fa)) <= (fb == null ? 99 : Math.abs(fb)) ? a : b;
    };
  const sugg = m
    ? [
        [1, '+½ ton'],
        [2, '+1 ton'],
        [3, '+1½ ton'],
        [-1, '−½ ton'],
        [-2, '−1 ton'],
        [5, 'Quarte']
      ]
        .map(([d, l]) => {
          const k = kn(ri + d, !!m[2]) + (m[2] ? 'm' : '');
          return `<button data-a="modpick" data-k="${esc(k)}">${esc(k)} <small>${l}</small></button>`;
        })
        .join('') +
      (() => {
        const rel = m[2] ? kn(ri + 3, false) : kn(ri - 3, true) + 'm';
        return `<button data-a="modpick" data-k="${esc(rel)}">${esc(rel)} <small>relatif</small></button>`;
      })()
    : '';
  modal(`<h2>Modulation avant « ${esc(p.name)} »</h2><p class="sm" style="margin-bottom:8px">Tonalité jusqu'ici : <b>${esc(prev || 'non définie')}</b>. Nouvelle tonalité à partir de cette partie :</p>
  <p class="sm" style="margin:0 0 4px">Choisis la note puis majeur ou mineur :</p>
  <div class="pkr modroot">${ROOTS.map(r => `<button data-a="modroot" data-r="${r}" class="${S.modR === r ? 'on' : ''}">${r}</button>`).join('')}</div>
  <div class="segm modq" style="margin:8px 0">${[
    ['0', 'Majeur'],
    ['1', 'Mineur']
  ]
    .map(
      ([k, l]) =>
        `<button data-a="modq" data-v="${k}" class="${(S.modMi ? '1' : '0') === k ? 'on' : ''}">${l}</button>`
    )
    .join('')}</div>
  <label class="f" for="modv" style="margin-top:4px">Tonalité choisie (ou à taper)</label>
  <input type="text" id="modv" value="${esc(p.mod || '')}" placeholder="Dm, E, F#m…" autocomplete="off" autocapitalize="off">
  ${sugg ? `<div class="pkc modsug" style="margin-top:10px">${sugg}</div>` : ''}
  <label class="mi" style="margin-top:8px"><input type="checkbox" id="modtr"> Transposer aussi les accords et portées jusqu'à la prochaine modulation</label>
  <div class="g2" style="margin-top:12px"><button class="big" data-a="mclose">Annuler</button><button class="big acc" data-a="modok">Valider</button></div>`);
}
const lmBtn = (pi, li) => {
  const l = E && lineOf(pi, li);
  return (
    (l && l.rep > 1 && l.k !== 'bars' ? edRepB('l', pi, li, l.rep) : '') +
    vxEdLineChip(l, pi, li) +
    `<button class="ib lm" data-a="lmenu" data-pi="${pi}" data-li="${li}" aria-label="Options de la ligne">${ic('dots')}</button>`
  );
};
function barsEditHTML(ln, pi, li) {
  const sig = E.draft.sig || 4,
    at = `data-pi="${pi}" data-li="${li}"`;
  let acc = 0;
  const cells = (ln.cells || [])
    .map((c, ci) => {
      acc += c.b;
      const eob = Math.abs(acc / sig - Math.round(acc / sig)) < 1e-6;
      return `<button class="ecell${eob ? ' eob' : ''}" data-a="cell" ${at} data-ci="${ci}" style="flex-grow:${c.b}"><b>${esc(c.c)}</b><small>${esc(durLbl(c.b, sig))}</small></button>`;
    })
    .join('');
  return `<div class="el" ${at}><div style="flex:1"><div class="ebars"><span class="lk">Grille</span>${cells}<button class="ecell add" data-a="cell" ${at} data-ci="-1" aria-label="Ajouter un accord">${ic('plus')}</button>${ln.rep > 1 ? edRepB('l', pi, li, ln.rep) : ''}</div>${ln.note ? `<div class="lnote">${esc(ln.note)}</div>` : ''}</div>${lmBtn(pi, li)}</div>`;
}
function lineChordEdit(ln, pi, li) {
  if (ln.k === 'bars') return barsEditHTML(ln, pi, li);
  const at = `data-pi="${pi}" data-li="${li}"`,
    note = ln.note ? `<div class="lnote">${esc(ln.note)}</div>` : '';
  if (ln.k === 'tab')
    return `<div class="el" ${at}><div style="flex:1"><div class="ecl tabv">${esc(ln.text) || ' '}</div>${note}</div>${lmBtn(pi, li)}</div>`;
  if (ln.k === 'cmt')
    return `<div class="el" ${at}><div style="flex:1"><div class="ecl cmtv">${esc(ln.text) || 'Commentaire vide'}</div>${note}</div>${lmBtn(pi, li)}</div>`;
  const map = {};
  ln.ch.forEach((c, i) => {
    (map[c.p] = map[c.p] || []).push(i);
  });
  const t = ln.text;
  let h = '';
  const pk = E.pk;
  for (let p = 0; p <= t.length; p++) {
    const cs = map[p],
      chr = p < t.length ? t[p] : null,
      tg = pk && pk.pi === pi && pk.li === li && pk.p === p;
    h += `<span class="ec${chr === ' ' ? ' sp' : ''}${chr === null ? ' end' : ''}${cs ? ' has' : ''}${tg ? ' tg' : ''}" data-p="${p}">${cs ? `<b${cs.every(i => isNC(ln.ch[i].c)) ? ' class="x"' : ''}>${esc(cs.map(i => ln.ch[i].c).join(' '))}</b>` : ''}${chr === null ? '+' : chr === ' ' ? '·' : esc(chr)}</span>`;
  }
  return `<div class="el" ${at}><div style="flex:1"><div class="ecl">${h}</div>${note}</div>${lmBtn(pi, li)}</div>`;
}
function chordRow(ln) {
  let out = '';
  for (const c of [...ln.ch].sort((a, b) => a.p - b.p)) {
    const pos = Math.max(c.p, out.length ? out.length + 1 : 0);
    out = out.padEnd(pos, ' ') + c.c;
  }
  return out;
}
function lineLyricEdit(ln, pi, li) {
  if (ln.k === 'bars') return barsEditHTML(ln, pi, li);
  const at = `data-pi="${pi}" data-li="${li}"`;
  if (ln.k !== 'l')
    return `<div class="el" ${at}><span class="lk">${ln.k === 'tab' ? 'Tab' : 'Comm.'}</span><div class="lw"><textarea class="lt ${ln.k}" rows="1" ${ln.k === 'tab' ? 'wrap="off"' : ''} ${at} spellcheck="false" autocapitalize="off" aria-label="Ligne ${li + 1}">${esc(ln.text)}</textarea></div>${lmBtn(pi, li)}</div>`;
  const w = Math.max(ln.text.length, chordRow(ln).length) + 3;
  return `<div class="el" ${at}><div class="lw"><pre class="lc" aria-hidden="true">${esc(chordRow(ln))}</pre><textarea class="lt" rows="1" wrap="off" ${at} spellcheck="true" style="width:${w}ch" aria-label="Paroles ligne ${li + 1}">${esc(ln.text)}</textarea>${vxEdRows(ln, pi, li)}</div>${lmBtn(pi, li)}</div>`;
}
/* Ajuste la hauteur sans faire sauter la page : on bloque la hauteur du document pendant la mesure */
function autosize(ta) {
  const y = window.scrollY,
    m = $('main'),
    mh = m ? m.style.minHeight : '';
  if (m) m.style.minHeight = document.documentElement.scrollHeight + 'px';
  ta.style.height = 'auto';
  ta.style.height = ta.scrollHeight + 'px';
  if (m) m.style.minHeight = mh;
  if (Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y);
}
function rLine(pi, li) {
  const el = $(`#ebody .el[data-pi="${pi}"][data-li="${li}"]`),
    ln = lineOf(pi, li);
  if (!el || !ln) return;
  const tmp = document.createElement('div');
  tmp.innerHTML = E.mode === 'chords' ? lineChordEdit(ln, pi, li) : lineLyricEdit(ln, pi, li);
  const nel = tmp.firstElementChild;
  el.replaceWith(nel);
  if (E.mode === 'lyrics') $$('.lt', nel).forEach(autosize);
}
function remap(old, neu, ch) {
  let a = 0;
  while (a < old.length && a < neu.length && old[a] === neu[a]) a++;
  let b = 0;
  while (b < old.length - a && b < neu.length - a && old[old.length - 1 - b] === neu[neu.length - 1 - b]) b++;
  const oe = old.length - b,
    d = neu.length - old.length;
  return ch
    .map(c => (c.p < a ? c : c.p >= oe ? { ...c, p: c.p + d } : { ...c, p: Math.min(a, neu.length) }))
    .map(c => ({ ...c, p: clamp(c.p, 0, neu.length) }));
}
function typingSnap() {
  if (!E.typing) snap();
  E.typing = true;
  clearTimeout(E.tt);
  E.tt = setTimeout(() => {
    if (E) E.typing = false;
  }, 900);
}
function onLyricInput(ta) {
  const pi = +ta.dataset.pi,
    li = +ta.dataset.li,
    ln = lineOf(pi, li);
  if (!ln) return;
  typingSnap();
  let v = ta.value;
  if (v.includes('\n')) {
    const parts = v.split('\n');
    const first = parts.shift();
    ln.ch = ln.k === 'l' ? remap(ln.text, first, ln.ch) : [];
    vxRemap(ln, ln.text, first);
    ln.text = first;
    E.draft.parts[pi].lines.splice(li + 1, 0, ...parts.map(t => newLine(t.replace(/\s+$/, ''), [], ln.k)));
    rEditBody();
    focusLine(pi, li + parts.length, 'end');
    return;
  }
  if (ln.k === 'l') {
    ln.ch = remap(ln.text, v, ln.ch);
    vxRemap(ln, ln.text, v);
    ln.text = v;
    const pre = ta.previousElementSibling;
    if (pre) pre.textContent = chordRow(ln);
    ta.style.width = Math.max(v.length, chordRow(ln).length) + 3 + 'ch';
    if (ln.vx) vxEdRowsRefresh(ta, ln, pi, li);
  } else ln.text = v;
  autosize(ta);
}
function focusLine(pi, li, pos) {
  const ta = $(`#ebody textarea.lt[data-pi="${pi}"][data-li="${li}"]`);
  if (!ta) return;
  ta.focus();
  const p = pos === 'end' ? ta.value.length : pos;
  try {
    ta.setSelectionRange(p, p);
  } catch (e) {}
  ta.scrollIntoView({ block: 'nearest' });
}
function onLyricKey(e) {
  const ta = e.target,
    pi = +ta.dataset.pi,
    li = +ta.dataset.li,
    ln = lineOf(pi, li);
  if (!ln) return;
  if (e.key === 'Enter') {
    e.preventDefault();
    const c = ta.selectionStart,
      ce = ta.selectionEnd;
    snap();
    const before = ln.text.slice(0, c),
      after = ln.text.slice(ce);
    const nl = newLine(
      after,
      ln.k === 'l' ? ln.ch.filter(x => x.p >= ce).map(x => ({ ...x, p: x.p - ce })) : [],
      ln.k
    );
    ln.ch = ln.ch.filter(x => x.p < c);
    if (ln.k === 'l') vxSplit(ln, nl, c, ce);
    ln.text = before;
    E.draft.parts[pi].lines.splice(li + 1, 0, nl);
    rEditBody();
    focusLine(pi, li + 1, 0);
    return;
  }
  if (e.key === 'Backspace' && ta.selectionStart === 0 && ta.selectionEnd === 0 && li > 0) {
    const pv = lineOf(pi, li - 1);
    if (!pv || pv.k !== ln.k) return;
    e.preventDefault();
    snap();
    const off = pv.text.length;
    pv.ch = pv.ch.concat(ln.ch.map(x => ({ ...x, p: x.p + off })));
    if (ln.k === 'l') vxJoin(pv, ln, off);
    pv.text += ln.text;
    if (ln.note) pv.note = (pv.note ? pv.note + '\n' : '') + ln.note;
    E.draft.parts[pi].lines.splice(li, 1);
    rEditBody();
    focusLine(pi, li - 1, off);
  }
}
function pickerOpen(pi, li, p, idx) {
  const ln = lineOf(pi, li);
  if (!ln) return;
  const c = idx >= 0 ? ln.ch[idx].c : '';
  const m = optOff(c).match(/^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/),
    old = E.pk;
  E.pk = { pi, li, p, idx, root: m ? m[1] : '', q: m ? m[2] : '', bass: (m && m[3]) || '', val: c, opt: isOpt(c) };
  // volet d'accords (ordinateur, tablette : js/20) : l'ancienne lettre perd sa marque, le volet s'ouvre
  if (cpPane()) {
    E.cpShut = false;
    if (old && (old.pi !== pi || old.li !== li)) rLine(old.pi, old.li);
    rLine(pi, li);
    cpShow();
    return;
  }
  rPicker(true);
  rLine(pi, li);
  requestAnimationFrame(() => {
    const el = $(`#ebody .el[data-pi="${pi}"][data-li="${li}"]`),
      card = $('#modal .card');
    if (!el || !card) return;
    const r = el.getBoundingClientRect(),
      limit = window.innerHeight - card.offsetHeight - 24;
    let dy = 0;
    if (r.bottom > limit) dy = r.bottom - limit;
    if (r.top - dy < edH()) dy = r.top - edH();
    if (Math.abs(dy) > 2) window.scrollBy({ top: dy, behavior: 'smooth' });
  });
}
/* Le volet d'accords est défini dans js/20 (grand écran) ; ces valeurs par défaut servent au téléphone. */
var cpPane = () => false,
  cpPinned = () => false,
  cpShow = () => {};
/* bouton Fermer des fenêtres d'accord et de case de grille (specs 4.2, § 6.3) : ne modifie rien */
const pkCloseBtn = (a = 'mclose') =>
  `<button class="btn pkx" data-a="${a}" title="Fermer sans rien changer (Échap)">${ic('x')}Fermer</button>`;
/* contenu du choix d'accord ; pane = dans le volet d'accords (sans réglage de taille, sans Annuler) */
function pkHTML(P, pane) {
  const ln = lineOf(P.pi, P.li),
    t = ln.text;
  const used = allChords(E.draft);
  const ctx = `${esc(t.slice(Math.max(0, P.p - 12), P.p))}<mark>${esc(t[P.p] && t[P.p] !== ' ' ? t[P.p] : '␣')}</mark>${esc(t.slice(P.p + 1, P.p + 13))}`;
  const sz = S.prefs.pkSize ?? 1,
    szl = ['Petite', 'Moyenne', 'Grande'];
  const grab = pane
    ? ''
    : `<div class="pkgrab"><button class="ib" data-a="pksize" data-d="-1" aria-label="Réduire la fenêtre" ${sz <= 0 ? 'aria-disabled="true"' : ''}>${ic('down')}</button><button class="hb" data-a="pksize" data-d="0" aria-label="Changer la taille de la fenêtre (${szl[sz]})"><span></span></button><button class="ib" data-a="pksize" data-d="1" aria-label="Agrandir la fenêtre" ${sz >= 2 ? 'aria-disabled="true"' : ''}>${ic('up')}</button>${pkCloseBtn()}</div>`;
  const keys = pane && cpPinned() && layout() === 'pc' ? ' title="← → : lettre précédente ou suivante"' : '';
  return `<div class="pk"><div class="pkA"><div class="pktop">${grab}<div class="pkh"${keys}><button class="ib" data-a="pkl" aria-label="Une lettre à gauche">${ic('back')}</button><div class="pctx">${ctx}</div><button class="ib" data-a="pkr" aria-label="Une lettre à droite">${ic('right')}</button></div>
  <input type="text" id="pkv" value="${esc(P.val)}" placeholder="Accord" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Accord"></div>
  <div class="pkc"><button data-a="pkopt" class="pkopt${P.opt ? ' on' : ''}" aria-pressed="${!!P.opt}" title="Accord facultatif, noté entre parenthèses">(Facultatif)</button><button data-a="pkuse" data-c="N.C." style="color:var(--mute)" aria-label="N.C., aucun accord">N.C.</button>${used
    .slice(0, 18)
    .map(c => `<button data-a="pkuse" data-c="${esc(c)}">${esc(c)}</button>`)
    .join('')}</div></div>
  <div class="pkB"><div class="pkr">${ROOTS.map(r => `<button data-a="pkroot" data-r="${r}" class="${P.root === r ? 'on' : ''}">${r}</button>`).join('')}</div>
  <div class="pkq">${QUALS.map(q => `<button data-a="pkq" data-q="${q}" class="${P.q === q && P.root ? 'on' : ''}">${q || 'maj'}</button>`).join('')}</div>
  <p class="pkl" id="pkbassl">Basse</p><div class="pkb" role="group" aria-labelledby="pkbassl">${['', ...ROOTS].map(r => `<button data-a="pkbass" data-r="${r}" class="${P.bass === r ? 'on' : ''}">${r ? '/' + r : '—'}</button>`).join('')}</div></div>
  <div class="g3 pkact">${P.idx >= 0 ? `<button class="big dan" data-a="pkdel">${ic('trash')}Retirer</button><button class="big" data-a="pkmove">${ic('move')}Déplacer</button>` : pane ? '<span></span><span></span>' : `<button class="big" data-a="mclose">Annuler</button><span></span>`}<button class="big acc" data-a="pkok">${ic('check')}Placer</button></div></div>`;
}
/* le champ texte remplace les boutons de note, qualité et basse */
function pkInput(P) {
  const v = $('#pkv');
  if (!v) return;
  v.addEventListener('input', e => {
    P.val = e.target.value.trim();
    P.root = '';
    P.q = '';
    P.bass = '';
    $$('.pkr button,.pkq button,.pkb button').forEach(b => b.classList.remove('on'));
  });
}
function rPicker(first) {
  if (cpPane()) return cpShow(true);
  const P = E.pk,
    sz = S.prefs.pkSize ?? 1,
    h = pkHTML(P, false);
  if (first) modal(h, true);
  else {
    const c = $('#modal .card'),
      st = c.scrollTop;
    c.innerHTML = h;
    c.scrollTop = st;
  }
  {
    const c = $('#modal .card');
    c.classList.add('pkcard');
    c.style.setProperty('--pkh', ['32vh', '50vh', '85vh'][sz]);
  }
  pkInput(P);
}
/* fin du choix : la fenêtre se ferme ; le volet se replie, sauf épinglé (la sélection reste) */
function pkEnd() {
  if (cpPane()) {
    E.pk = null;
    cpShow();
  } else closeModal();
}
const compose = P => {
  const c = P.root ? P.root + P.q + (P.bass ? '/' + P.bass : '') : P.val;
  return P.opt ? optOn(c) : c;
};
function placeChord(c) {
  const P = E.pk;
  if (!c) {
    toast('Choisis un accord');
    return;
  }
  c = normNC(c.slice(0, 16));
  if (P.opt) c = optOn(c); // « Facultatif » coché : l'accord est posé entre parenthèses
  mut(() => {
    const ln = lineOf(P.pi, P.li);
    if (P.idx >= 0) {
      ln.ch[P.idx] = { p: P.p, c };
      ln.ch = ln.ch.filter((x, i) => i === P.idx || x.p !== P.p);
    } else {
      ln.ch = ln.ch.filter(x => x.p !== P.p);
      ln.ch.push({ p: P.p, c });
    }
    if (P.p >= ln.text.length) ln.text = ln.text.padEnd(P.p + 1, ' ');
    ln.ch.sort((a, b) => a.p - b.p);
  }, false);
  const { pi, li } = P;
  if (cpPane() && cpPinned()) {
    // volet épinglé : la lettre reste sélectionnée, le volet montre l'accord posé
    const m = c.match(/^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/);
    Object.assign(P, {
      idx: lineOf(pi, li).ch.findIndex(x => x.p === P.p),
      val: c,
      root: m ? m[1] : '',
      q: m ? m[2] : '',
      bass: (m && m[3]) || ''
    });
    rLine(pi, li);
    cpShow(true);
    return;
  }
  pkEnd();
  rLine(pi, li);
}
/* Groupe répété contenant la ligne li (index de sa 1re ligne) */
function grpOf(lines, li) {
  for (let i = li; i >= 0; i--) {
    const l = lines[i];
    if (l.blk > 1 && l.brep > 1) return i + Math.min(l.blk, lines.length - i) > li ? i : -1;
  }
  return -1;
}
/* ---------- « ×n » touchable : Écrire en entier, changer le nombre, retirer (specs 4.2, § 7.3) ----------
   k : l (ligne), g (groupe de lignes, li = sa 1re ligne), p (partie). */
const edRepB = (k, pi, li, n) =>
  `<button class="rep repb${k === 'g' ? ' lgr' : ''}" data-a="repmenu" data-k="${k}" data-pi="${pi}" data-li="${li}" aria-label="Répété ×${n} : écrire en entier, changer ou retirer" title="Écrire en entier, changer le nombre de fois ou retirer">×${n}</button>`;
function repCur() {
  const r = S.rp,
    p = r && E && E.draft.parts[r.pi];
  if (!p) return 0;
  if (r.k === 'p') return p.rep > 1 ? p.rep : 0;
  const ln = p.lines[r.li];
  if (!ln) return 0;
  if (r.k === 'g') return ln.blk > 1 && ln.brep > 1 ? ln.brep : 0;
  return ln.rep > 1 ? ln.rep : 0;
}
function repMenu(k, pi, li) {
  S.rp = { k, pi, li };
  const n = repCur();
  if (!n) return closeModal();
  const p = E.draft.parts[pi],
    lines = p.lines,
    gn = k === 'g' ? Math.min(lines[li].blk, lines.length - li) : 0,
    what =
      k === 'p'
        ? `la partie « ${esc(p.name)} »`
        : k === 'g'
          ? `les lignes ${li + 1} à ${li + gn}`
          : `la ligne ${li + 1}`,
    sub = k === 'p' ? 'Partie jouée' : k === 'g' ? `Groupe de ${gn} lignes · ${esc(p.name)}` : `Ligne ${li + 1} · ${esc(p.name)}`;
  modal(`${mhead('Répétition ×' + n, sub)}
  ${tiles([tile('rpfull', 'copy', 'Écrire en entier'), tile('rpn', 'erase', 'Retirer la répétition', 'data-n="0"', 'dan')])}
  <p class="sm" style="margin:2px 0 10px">Écrire en entier : ${what} ${k === 'p' ? 'est recopiée' : k === 'g' ? 'sont recopiées' : 'est recopiée'} ${n} fois à la suite, accords compris, et le « ×${n} » disparaît.</p>
  <div class="sgrp">${srow('Fois', `<div class="chips">${[2, 3, 4].map(x => `<button data-a="rpn" data-n="${x}" class="${n === x ? 'on' : ''}">×${x}</button>`).join('')}<input type="number" class="repin${n > 4 ? ' on' : ''}" data-r="rp" min="2" max="99" inputmode="numeric" placeholder="×…" aria-label="Autre nombre de fois" value="${n > 4 ? n : ''}"></div>`)}</div>`);
}
/* change le nombre de fois (n > 1) ou retire la répétition (n ≤ 1) */
function repSet(n) {
  const r = S.rp,
    p = r && E && E.draft.parts[r.pi];
  if (!p) return;
  const ln = p.lines[r.li];
  mut(() => {
    if (r.k === 'p') {
      if (n > 1) p.rep = n;
      else delete p.rep;
    } else if (r.k === 'g') {
      if (n > 1) ln.brep = n;
      else {
        delete ln.blk;
        delete ln.brep;
      }
    } else if (n > 1) ln.rep = n;
    else delete ln.rep;
  });
  if (n > 1) repMenu(r.k, r.pi, r.li);
  else closeModal();
}
/* recopie une ligne (nouvel identifiant, sans répétition de groupe) */
const lnCopy = l => {
  const c = clone(l);
  c.id = 'l' + gid();
  delete c.blk;
  delete c.brep;
  return c;
};
/* Écrire en entier : recopie n fois à la suite et retire le « ×n ». Une partie devient n parties à la suite
   (comme Dupliquer : le minutage et la modulation restent sur la première). */
function repFull() {
  const r = S.rp,
    n = repCur(),
    ps = E && E.draft.parts,
    p = r && ps && ps[r.pi];
  if (!p || !n) return closeModal();
  closeModal();
  mut(() => {
    if (r.k === 'p') {
      delete p.rep;
      const cp = [];
      for (let i = 1; i < n; i++) {
        const c = clone(p);
        c.id = 'p' + gid();
        c.lines.forEach(l => (l.id = 'l' + gid()));
        delete c.t;
        delete c.mod;
        cp.push(c);
      }
      ps.splice(r.pi + 1, 0, ...cp);
      cplRenum(ps);
      return;
    }
    const lines = p.lines,
      f = lines[r.li];
    if (r.k === 'g') {
      const gn = Math.min(f.blk, lines.length - r.li),
        blk = lines.slice(r.li, r.li + gn);
      delete f.blk;
      delete f.brep;
      const cp = [];
      for (let i = 1; i < n; i++) cp.push(...blk.map(lnCopy));
      lines.splice(r.li + gn, 0, ...cp);
      return;
    }
    // une ligne dans un groupe répété : le groupe s'agrandit pour garder les copies
    const g = grpOf(lines, r.li);
    delete f.rep;
    const cp = [];
    for (let i = 1; i < n; i++) cp.push(lnCopy(f));
    lines.splice(r.li + 1, 0, ...cp);
    if (g >= 0) lines[g].blk += n - 1;
  });
  toast('Écrit en entier (annulable)');
}
function repIn(r, n) {
  if (!E) return;
  if (r === 'rp') return repSet(n);
  if (r === 'p') {
    const pi = S.pm,
      p = E.draft.parts[pi];
    mut(() => {
      p.rep = n;
    });
    pmenu(pi);
    return;
  }
  const { pi, li } = S.lm || {},
    ln = lineOf(pi, li);
  if (!ln) return;
  if (r === 'l') {
    mut(() => {
      ln.rep = n;
    }, false);
    rLine(pi, li);
    $$('#lrepseg button').forEach(x => x.classList.remove('on'));
    const ri = $('#lrepseg .repin');
    if (ri) ri.classList.add('on');
    return;
  }
  if (r === 'g') {
    mut(() => {
      ln.brep = n;
    });
    lgrpPage(pi, li);
    return;
  }
  if (r === 'gn') {
    const max = E.draft.parts[pi].lines.length - li;
    mut(() => {
      ln.blk = Math.min(n, max);
      ln.brep = ln.brep > 1 ? ln.brep : 2;
    });
    lgrpPage(pi, li);
  }
}
/* Ligne d'accords seule (texte vide ou lui-même une ligne d'accords) : ses accords, positionnés par colonne, sinon null */
function lineChordsOnly(ln) {
  if (!ln || ln.k !== 'l') return null;
  const t = ln.text || '';
  if (!t.trim()) return ln.ch.length ? ln.ch : null;
  if (!ln.ch.length && isChordLine(t)) {
    const ch = chordsAt(t);
    return ch.length ? ch : null;
  }
  return null;
}
function lmenu(pi, li) {
  const ln = lineOf(pi, li),
    p = E.draft.parts[pi];
  S.lm = { pi, li };
  S.lnSnap = 0;
  const lines = p.lines,
    g = grpOf(lines, li),
    gf = g >= 0 ? lines[g] : null,
    gn = gf ? Math.min(gf.blk, lines.length - g) : 0;
  const gval = gf ? (g === li ? `${gn} lignes ×${gf.brep}` : `lignes ${g + 1}–${g + gn} ×${gf.brep}`) : 'Non';
  modal(`${mhead('Ligne ' + (li + 1), esc(p.name), 'lmok')}
  ${tiles([
    tile('lins', 'plus', 'Ligne au-dessus', 'data-w="0"'),
    tile('lins', 'plus', 'Ligne en dessous', 'data-w="1"'),
    tile('ldup', 'copy', 'Dupliquer'),
    tile('ldel2', 'trash', 'Supprimer', '', 'dan'),
    tile('lmv', 'up', 'Monter', 'data-w="-1"'),
    tile('lmv', 'down', 'Descendre', 'data-w="1"'),
    li > 0 ? tile('lsplit', 'sci', 'Nouvelle partie ici') : '',
    ln.k === 'bars' && li > 0 && p.lines[li - 1].k === 'bars' ? tile('lmerge', 'back', 'Fusionner avec la précédente') : '',
    lineChordsOnly(ln) && p.lines[li + 1] && p.lines[li + 1].k === 'l' ? tile('lmergelyr', 'back', 'Fusionner avec les paroles en dessous') : '',
    ln.ch.length ? tile('lclr', 'erase', 'Effacer les accords') : '',
    ln.k === 'l' ? tile('vxadd', 'plus', 'Ligne de voix') : ''
  ])}
  <div class="sgrp">
  ${srow(
    'Type',
    `<div class="chips">${[
      ['l', 'Paroles'],
      ['bars', 'Grille'],
      ['cmt', 'Comm.']
    ]
      .map(([k, l]) => `<button data-a="lkind" data-k="${k}" class="${ln.k === k ? 'on' : ''}">${l}</button>`)
      .join('')}</div>`
  )}
  ${srow('Répéter', repChips('lrepseg', 'lrep', ln.rep, 'l'))}
  ${ln.k === 'l' ? snav('vxlpage', 'music', 'Voix de la ligne', vxEdLineVal(ln)) : ''}
  ${lines.length - li >= 2 || gf ? snav('lgrpopen', 'layers', 'Groupe de lignes', gval, `data-g="${g >= 0 ? g : li}"`) : ''}
  <div class="srow note"><span class="sl">Note</span><textarea id="lnote" rows="${Math.min(4, Math.max(1, (ln.note || '').split('\n').length))}" placeholder="Ajouter une note sur cette ligne…">${esc(ln.note || '')}</textarea></div>
  </div>`);
}
/* Sous-page : groupe de lignes répété */
function lgrpPage(pi, li) {
  S.lm = { pi, li };
  const lines = E.draft.parts[pi].lines,
    f = lines[li],
    on = f.blk > 1 && f.brep > 1,
    n = on ? Math.min(f.blk, lines.length - li) : 0,
    max = lines.length - li;
  modal(`${mhead('Groupe de lignes', `À partir de la ligne ${li + 1}`, 'lgrpdone', 'lgrpback')}
  <p class="sm" style="margin:0 0 10px">Les lignes du groupe sont jouées plusieurs fois à la suite ; un crochet les relie dans la chanson.</p>
  <div class="sgrp">${srow(
    'Lignes',
    `<div class="chips">${[0, 2, 3, 4, 5, 6]
      .filter(k => k <= max)
      .map(k => `<button data-a="lgrpn" data-n="${k}" class="${n === k ? 'on' : ''}">${k || 'Non'}</button>`)
      .join(
        ''
      )}${max > 6 ? `<input type="number" class="repin${n > 6 ? ' on' : ''}" data-r="gn" min="2" max="${max}" inputmode="numeric" placeholder="nb" aria-label="Autre nombre de lignes" value="${n > 6 ? n : ''}">` : ''}</div>`
  )}
  ${on ? srow('Fois', `<div class="chips">${[2, 3, 4].map(k => `<button data-a="lgrpr" data-n="${k}" class="${f.brep === k ? 'on' : ''}">×${k}</button>`).join('')}<input type="number" class="repin${f.brep > 4 ? ' on' : ''}" data-r="g" min="2" max="99" inputmode="numeric" placeholder="×…" aria-label="Autre nombre de fois" value="${f.brep > 4 ? f.brep : ''}"></div>`) : ''}</div>
  ${on ? `<p class="sm" style="margin:10px 0 0">Lignes ${li + 1} à ${li + n}, jouées ×${f.brep}.</p>` : ''}`);
}
function cellModal(pi, li, ci) {
  const ln = lineOf(pi, li);
  if (!ln) return;
  const sig = E.draft.sig || 4,
    c = ci >= 0 ? ln.cells[ci] : null,
    val = c ? c.c : '',
    m = optOff(val).match(/^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/);
  S.cel = {
    pi,
    li,
    ci,
    val,
    opt: isOpt(val),
    root: m ? m[1] : '',
    q: m ? m[2] : '',
    bass: (m && m[3]) || '',
    b: c ? c.b : ci < 0 && ln.cells && ln.cells.length ? ln.cells[ln.cells.length - 1].b : sig
  };
  rCell(true);
}
function rCell(first) {
  const C = S.cel,
    sig = E.draft.sig || 4,
    used = allChords(E.draft),
    ln = lineOf(C.pi, C.li);
  const durs = [];
  [
    [1, '1 temps'],
    [2, '2 temps'],
    [3, '3 temps'],
    [sig, '1 mesure'],
    [sig * 2, '2 mesures'],
    [sig * 3, '3 mesures'],
    [sig * 4, '4 mesures']
  ].forEach(([b, l]) => {
    if (b > sig && b < sig * 2 && b % sig) return;
    const i = durs.findIndex(x => x[0] === b);
    if (i >= 0) durs[i] = [b, l];
    else if (b < sig || b % sig === 0) durs.push([b, l]);
  });
  const h = `<div class="pk"><div class="pktop"><div class="pkxrow"><p class="sm">${C.ci < 0 ? 'Nouvel accord dans la grille' : 'Accord ' + (C.ci + 1) + ' de la grille'} · mesure à ${sig} temps</p>${pkCloseBtn()}</div>
  <input type="text" id="cellv" value="${esc(C.val)}" placeholder="Accord (ou N.C.)" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Accord"></div>
  <div class="pkc"><button data-a="cellopt" class="pkopt${C.opt ? ' on' : ''}" aria-pressed="${!!C.opt}" title="Accord facultatif, noté entre parenthèses">(Facultatif)</button><button data-a="celluse" data-c="N.C." aria-label="N.C., aucun accord" style="${C.val === 'N.C.' ? 'background:var(--ch);color:var(--bg)' : 'color:var(--mute)'}">N.C.</button>${used
    .slice(0, 18)
    .map(
      c =>
        `<button data-a="celluse" data-c="${esc(c)}" ${c === optOff(C.val) ? 'style="background:var(--ch);color:var(--bg)"' : ''}>${esc(c)}</button>`
    )
    .join('')}</div>
  <div class="pkr">${ROOTS.map(r => `<button data-a="cellroot" data-r="${r}" class="${C.root === r ? 'on' : ''}">${r}</button>`).join('')}</div>
  <div class="pkq">${QUALS.map(q => `<button data-a="cellq" data-q="${q}" class="${C.q === q && C.root ? 'on' : ''}">${q || 'maj'}</button>`).join('')}</div>
  <p class="pkl" id="cellbassl">Basse</p><div class="pkb" role="group" aria-labelledby="cellbassl">${['', ...ROOTS].map(r => `<button data-a="cellbass" data-r="${r}" class="${C.bass === r ? 'on' : ''}">${r ? '/' + r : '—'}</button>`).join('')}</div>
  <p class="pkl">Durée</p><div class="pkq">${durs.map(([b, l]) => `<button data-a="celldur" data-b="${b}" class="${Math.abs(C.b - b) < 1e-6 ? 'on' : ''}">${l}</button>`).join('')}</div>
  ${C.ci > 0 ? `<button class="big" style="margin-bottom:8px" data-a="cellbr">${ic('right')}Passer à la ligne</button>` : ''}
  <div class="g3 pkact">${C.ci >= 0 ? `<button class="big dan" data-a="celldel">${ic('trash')}Retirer</button><span class="row" style="gap:4px;justify-content:center"><button class="ib" data-a="cellmv" data-d="-1" aria-label="Déplacer à gauche">${ic('back')}</button><button class="ib" data-a="cellmv" data-d="1" aria-label="Déplacer à droite">${ic('right')}</button></span>` : `<button class="big" data-a="mclose">Terminé</button><span></span>`}<button class="big acc" data-a="cellok">${ic('check')}${C.ci < 0 ? 'Ajouter' : 'Valider'}</button></div></div>`;
  if (first) modal(h, true);
  else {
    const c = $('#modal .card'),
      st = c.scrollTop;
    c.innerHTML = h;
    c.scrollTop = st;
  }
  {
    const c = $('#modal .card');
    c.classList.add('pkcard');
    c.style.setProperty('--pkh', '55vh');
  }
  $('#cellv').addEventListener('input', e => {
    C.val = e.target.value.trim();
    C.root = '';
    C.q = '';
    C.bass = '';
  });
  if (first)
    requestAnimationFrame(() => {
      const el = $(`#ebody .el[data-pi="${C.pi}"][data-li="${C.li}"]`),
        card = $('#modal .card');
      if (!el || !card) return;
      const r = el.getBoundingClientRect(),
        limit = window.innerHeight - card.offsetHeight - 24;
      let dy = 0;
      if (r.bottom > limit) dy = r.bottom - limit;
      if (r.top - dy < edH()) dy = r.top - edH();
      if (Math.abs(dy) > 2) window.scrollBy({ top: dy, behavior: 'smooth' });
    });
}
function pmenu(pi) {
  const p = E.draft.parts[pi];
  S.pm = pi;
  const yt = ytId(E.draft.yt),
    ps = E.draft.parts,
    staff = p.kind === 'staff';
  modal(`${mhead(esc(p.name), esc((PT[p.type] || PT.autre)[0]) + (p.rep > 1 ? ' · ×' + p.rep : ''))}
  ${tiles([
    tile('pins', 'plus', 'Partie au-dessus', 'data-w="0"'),
    tile('pins', 'plus', 'Partie en dessous', 'data-w="1"'),
    tile('pdup', 'copy', 'Dupliquer'),
    tile('pdel', 'trash', 'Supprimer', '', 'dan'),
    tile('pmv', 'up', 'Monter', 'data-w="-1"'),
    tile('pmv', 'down', 'Descendre', 'data-w="1"'),
    pi > 0 && !staff && ps[pi - 1].kind !== 'staff'
      ? tile('pmerge', 'merge', 'Fusionner avec la précédente')
      : '',
    tile('pinsstaff', 'music', 'Partition en dessous'),
    !staff ? tile('pgrid', 'layers', 'Toute la partie en grille') : ''
  ])}
  <div class="sgrp">
  ${srow('Répéter', repChips('prepseg', 'prep', p.rep, 'p'))}
  ${!staff ? snav('vxppage', 'music', 'Voix de la partie', vxEdPartVal(p)) : ''}
  ${!staff ? snav('n0page', 'music', 'Note de départ', n0Val(p), `data-pi="${pi}"`) : ''}
  ${pi > 0 ? snav('modedit', 'modu', 'Modulation', p.mod ? esc(p.mod) : 'Aucune', `data-pi="${pi}"`) : ''}
  ${ps.length > 1 && !staff ? snav('pcopy', 'copy', 'Copier les accords d’une partie', '') : ''}
  ${yt && p.t != null ? snav('ptest', 'play', 'Tester le minutage', fmtT(p.t)) : ''}
  </div>`);
}
function applyText() {
  if (E.mode !== 'text') return true;
  const r = fromChordPro(E.text);
  if (!r.parts.length) {
    toast('Le texte ne contient aucune partie');
    return false;
  }
  const d = E.draft;
  d.parts = r.parts;
  for (const k of ['title', 'artist', 'key', 'yt', 'notes']) if (r.meta[k]) d[k] = r.meta[k];
  if (r.meta.capo) {
    d.capo = r.meta.capo;
    bakeCapo(d);
  }
  if (r.meta.bpm) d.bpm = r.meta.bpm;
  if (r.meta.sig) d.sig = r.meta.sig;
  if (r.meta.src) d.src = r.meta.src;
  if (r.meta.srcType) d.srcType = r.meta.srcType;
  if (r.meta.srcNote) d.srcNote = r.meta.srcNote;
  if (r.meta.voices.length) d.voices = r.meta.voices;
  else delete d.voices;
  // seconde langue (js/39-langues.js) : {language_2: …} et les lignes « ~en … »
  if (r.meta.lg) d.lg = r.meta.lg;
  else delete d.lg;
  lgFix(d);
  return true;
}
function setMode(m) {
  if (m === E.mode) return;
  const a = edAnchor();
  if (E.mode === 'text' && E.text !== E.text0) {
    const before = JSON.stringify(E.draft);
    if (!applyText()) return;
    const canon = x => JSON.stringify(x, (k, v) => (k === 'id' ? undefined : v));
    if (canon(E.draft) !== canon(JSON.parse(before))) {
      E.undo.push(before);
      E.redo = [];
      E.dirty = true;
    } else {
      E.draft = JSON.parse(before);
      E.dirty = !!E.dirty0;
    }
  }
  if (m === 'text') {
    E.text0 = E.text = toChordPro(E.draft);
    E.dirty0 = E.dirty;
  }
  // le lecteur de minutage vit dans le mode Minutage : il s'ouvre en y entrant et se ferme en le quittant
  if (E.mode === 'timing' && m !== 'timing') {
    E.lrp = E.tmSh = E.tmSc = null;
    E.lrCal = E.lt = null;
  }
  E.mode = m;
  E.pk = null;
  E.moving = null;
  const mn = $('main'),
    fx = $('#ebx.fh'),
    sl = fx ? fx.scrollLeft : 0;
  mn.style.minHeight = document.documentElement.scrollHeight + 'px';
  rEdit0();
  mn.style.minHeight = '';
  const nx = $('#ebx.fh');
  if (nx && sl) nx.scrollLeft = sl;
  // barre des modes défilante (téléphone) : le mode choisi reste entièrement visible
  const mo = $('.erow2 .emodes'),
    on = mo && mo.querySelector('.on');
  if (on && mo.scrollWidth > mo.clientWidth) {
    const r = on.getBoundingClientRect(),
      R = mo.getBoundingClientRect();
    if (r.right > R.right - 8) mo.scrollLeft += r.right - R.right + 16;
    else if (r.left < R.left + 8) mo.scrollLeft -= R.left - r.left + 16;
  }
  if (a) {
    if (a.text && m !== 'text') {
      a.li = null;
      a.off = edH() + 4;
    }
    edRestore(a);
  }
  // la vidéo ne s'ouvre plus toute seule en mode Minutage : « Ouvrir la vidéo » (outils, bandeau du mode)
  if (E.vt) vtLabel();
}
/* ---------- cible d'enregistrement (specs 5.0, § 6.1 ; AD1) ----------
   La cible est l'espace du contexte : la liste ouverte, sinon le sélecteur d'espace, sinon Perso (« Tout »,
   « Officiel »). Lecteur dans le groupe du contexte : Perso, avec la mention. Si la version affichée n'est pas
   dans la cible, une adaptation fam__cible naît au premier enregistrement (up = la version affichée) ; si la cible
   a déjà sa version, les changements y passent par la fusion (écran de fusion s'ils se touchent). */
/* espaces où j'écris : Perso, les groupes où je suis Éditeur ou Admin, le catalogue pour le super admin */
function wSpaces() {
  const g = LIBS.slice(1)
    .filter(x => x !== 'officiel' && grpIn(x) && spCanWrite(x))
    .sort((a, b) => spName(a).localeCompare(spName(b), 'fr', { sensitivity: 'base' }));
  return ['me', ...g, ...(LIBS.includes('officiel') && spCanWrite('officiel') ? ['officiel'] : [])];
}
/* { sp : la cible, why : '' | 'ro' (pas le droit d'écrire dans l'espace du contexte : Perso) | 'lock'
   (la version affichée est dans la cible mais verrouillée : la flèche propose les autres espaces), ctx } */
function saveTgt(s, isNew) {
  // ma version perso s'enregistre dans Perso, même ouverte depuis la liste d'un groupe ; sinon l'espace du contexte
  let c = !isNew && s && spaceOf(s) === 'me' ? 'me' : ctxSpace();
  if (c === 'all' || (c === 'officiel' && !spCanWrite('officiel'))) c = 'me';
  if (c !== 'me' && !spCanWrite(c)) return { sp: 'me', why: 'ro', ctx: c };
  if (!isNew && s && spaceOf(s) === c && grpLocked(s)) return { sp: c, why: 'lock', ctx: c };
  return { sp: c, why: '', ctx: c };
}
/* version que la cible a déjà de la famille (originale ou adaptation), hors de la version affichée */
const tgtHas = (fam, sp) => famVers(fam).find(v => spaceOf(v) === sp) || null;
/* mon nom affiché (jamais l'adresse, § 2.2) */
const myName = () => String((CL.user && CL.user.displayName) || '').trim().slice(0, 60);
const ctbAdd = (a, k) => {
  const n = myName();
  return sanCtb([...(Array.isArray(a) ? a : []), ...(n ? [{ n, k }] : [])]);
};
/* texte de la mention sous la barre de l'éditeur */
function tgtNote() {
  const t = E && E.tgt;
  if (!t || !t.why) return '';
  if (t.why === 'ro')
    return `<div class="banner ero" id="etgt">${ic('lock')}<span>${spRole(t.ctx) === 'r' ? `Tu es Lecteur dans ${esc(spName(t.ctx))} : tes changements iront dans Perso.` : `Tu ne peux pas écrire dans ${esc(spName(t.ctx))} pour l’instant : tes changements iront dans Perso.`} <button class="lnk" data-a="vprop">Proposer au groupe ?</button></span></div>`;
  return `<div class="banner ero" id="etgt">${ic('lock')}<span>Chanson verrouillée par un admin de ${esc(spName(t.sp))}. La flèche du bouton Enregistrer propose Perso.</span></div>`;
}
async function saveEditor() {
  if (E && E.tgt && E.tgt.why === 'lock') return toast(`Chanson verrouillée par un admin de ${spName(E.tgt.sp)}`);
  // modifiée ailleurs pendant l'édition : on intègre d'abord, pour ne rien écraser
  if (E.ext && !E.isNew) return edIntegrate(true);
  if (E.mode === 'text' && !applyText()) return;
  // deux langues : retour à la langue principale, puis report obligatoire sur l'autre langue (js/39-langues.js)
  if (E.draft.lg && !E.lgOk) return lgEdSave();
  const d = E.draft;
  d.title = (d.title || '').trim() || 'Sans titre';
  d.artist = (d.artist || '').trim();
  d.parts = d.parts.length ? d.parts : finishParts([]);
  vxEdClean(d);
  const tg = (E.tgt && E.tgt.sp) || 'me',
    prev = E.isNew ? null : S.songs.get(d.id);
  // la version affichée n'est pas dans la cible : adaptation (ou fusion avec la version de la cible)
  if (prev && spaceOf(prev) !== tg) return tgtSave(prev, tg);
  if (prev) await addVersion(prev);
  if (E.isNew) {
    d.fl0 = d.fl = detectFlats(d);
    d.sp = tg;
    d.ctb = ctbAdd(d.ctb, 'cree');
  }
  const s = clone(d);
  await saveSong(s);
  edSaved(s, E.isNew ? 'Chanson créée' : 'Modifications enregistrées');
}
/* fin d'un enregistrement : on revient à la lecture de la version enregistrée (la liste ouverte reste) */
function edSaved(s, msg) {
  persoTake(s); // la couche perso de la famille suit (js/22-synchro.js)
  E.dirty = false;
  E.leaving = true;
  toast(msg);
  const lc = listCtxOk(),
    ctx = lc ? { ...lc.c, pick: { ...(lc.c.pick || {}), [famOf(s.id)]: s.id } } : null;
  const t = S.tabs.find(x => x.id === E.orig.id);
  if (t && t.id !== s.id) {
    const dup = S.tabs.findIndex(x => x.id === s.id);
    if (dup >= 0) S.tabs.splice(dup, 1);
    t.id = s.id;
  }
  E = null;
  // enregistrée identique à la version d'un groupe ou de l'officielle : pas de doublon, Perso la suit (5.73)
  if (dupTarget(s))
    return dupFollow(s).then(t => {
      if (!t) return openSong(s.id, ctx), clSendNow(s.id);
      toast('Modifications enregistrées · ' + dupTxt(t));
      if (ctx) ctx.pick[famOf(s.id)] = t.id;
      openSong(t.id, ctx);
    });
  openSong(s.id, ctx);
  clSendNow(s.id);
}
/* enregistrer dans un autre espace que celui de la version affichée (§ 6.1) */
async function tgtSave(prev, tg) {
  const fam = famOf(prev.id),
    have = tgtHas(fam, tg),
    d = E.draft;
  if (!have) {
    // adaptation née au premier enregistrement effectif : fam__cible, partie de la version affichée
    const n = clone(d);
    n.id = fam + '__' + tg;
    n.sp = tg;
    n.fam = fam;
    n.up = { s: spaceOf(prev), id: prev.id, u: +E.orig.updated || +prev.updated || 0 };
    const nm = myName();
    if (nm) n.cp = { by: nm, at: Date.now() };
    else delete n.cp;
    n.ctb = ctbAdd(prev.ctb, 'adapte');
    delete n.lock;
    n.created = Date.now();
    await saveSong(n);
    return edSaved(n, `Adaptation enregistrée dans ${spName(tg)}`);
  }
  if (grpLocked(have)) return toast(`La version de ${spName(tg)} est verrouillée par un admin`);
  // la cible a déjà sa version : les changements (depuis la version de départ du brouillon) y sont fusionnés
  const theirs = clone(strip(have)),
    fin = async song => {
      if (!E) return;
      const n = { ...clone(song), ...spKeep(have), created: have.created };
      for (const f of PERSO) if (d[f] !== undefined) n[f] = clone(d[f]);
      await addVersion(have);
      await saveSong(n);
      edSaved(n, `Modifications fusionnées dans la version de ${spName(tg)}`);
    },
    res = mergeSongs(E.orig, clone(d), theirs);
  if (!res.conflicts.length) return fin(res.song);
  mergeModal({
    title: d.title || have.title,
    o: E.orig,
    a: clone(d),
    b: theirs,
    la: 'Tes changements',
    lb: 'Version de ' + spName(tg),
    intro: `${spName(tg)} a déjà sa version de cette chanson, modifiée aux mêmes endroits.`,
    backLbl: 'Éditeur',
    done: fin
  });
}
/* « Dupliquer en nouvelle chanson… » : une nouvelle famille dans la cible, avec la provenance (from) */
function dupAsk() {
  const d = E && E.draft;
  if (!d) return;
  modal(
    `${mhead('Dupliquer en nouvelle chanson', 'Une nouvelle chanson, sans lien avec celle-ci (la provenance est gardée).')}<label class="f" for="dupt">Titre</label><input type="text" id="dupt" value="${esc((d.title || 'Sans titre') + ' (variante)')}"><div class="g2" style="margin-top:14px"><button class="big" data-a="mclose">Annuler</button><button class="big acc" data-a="esdupok">Dupliquer dans ${esc(spName(dupSp()))}</button></div>`
  );
  setTimeout(() => $('#dupt') && $('#dupt').select(), 0);
}
const dupSp = () => (E && E.tgt && E.tgt.why !== 'lock' ? E.tgt.sp : 'me');
async function dupSave() {
  if (!E) return;
  if (E.mode === 'text' && !applyText()) return;
  if (E.lgb) lgEdUnswap();
  const t = (($('#dupt') && $('#dupt').value) || '').trim(),
    prev = S.songs.get(E.orig.id) || E.orig,
    n = clone(E.draft);
  closeModal();
  n.id = 's' + gid();
  n.fam = n.id;
  n.sp = dupSp();
  n.title = t || (n.title || 'Sans titre') + ' (variante)';
  n.from = { s: spaceOf(prev), id: prev.id, u: +E.orig.updated || 0 };
  delete n.up;
  delete n.lock;
  delete n.cp;
  n.ctb = ctbAdd([], 'cree');
  n.created = Date.now();
  // une nouvelle famille : la couche perso repart de zéro, sauf la transposition affichée
  for (const f of PERSO) if (f !== 'shift') delete n[f];
  await saveSong(n);
  E.orig = clone(strip(n)); // l'onglet passe à la nouvelle chanson
  edSaved(n, 'Nouvelle chanson créée');
}

/* bouton Enregistrer de l'éditeur (a : esave, barre de l'éditeur, ou infosave, fenêtre Infos) : il dit la cible ;
   sa flèche propose les autres espaces où j'écris et « Dupliquer en nouvelle chanson… » (bouton partagé de E2) */
function saveBtnHTML(a, cls) {
  const t = (E && E.tgt) || { sp: 'me', why: '' },
    lock = t.why === 'lock',
    solo = t.sp === 'me' && !spaceChoices().length, // app sans groupe ni catalogue : « Enregistrer » tout court
    nm = spName(t.sp),
    fam = famOf(E.draft.id),
    cur0 = E.isNew ? null : S.songs.get(E.draft.id),
    main = lock
      ? `<button class="${cls}" data-a="${a}" aria-disabled="true" title="Verrouillée par un admin">${ic('lock')}<span class="svl"><span>Verrouillée</span></span></button>`
      : `<button class="${cls}" data-a="${a}" aria-label="Enregistrer dans ${esc(nm)}">${ic('check')}<span class="svl"><span>Enregistrer</span>${solo ? '' : `<small>dans ${esc(nm)}</small>`}</span></button>`;
  const it = (act, sp, l, sub) =>
    `<button class="mi" role="menuitem" data-a="${act}"${sp ? ` data-sp="${esc(sp)}"` : ''}><span><b>${l}</b><small>${sub}</small></span></button>`;
  const others = wSpaces()
    .filter(x => x !== t.sp)
    // un espace dont la version de cette chanson est verrouillée par un admin n'est même pas proposé
    .filter(x => E.isNew || !grpLocked(tgtHas(fam, x)))
    .map(x => {
      const h = E.isNew ? null : tgtHas(fam, x),
        sub = E.isNew
          ? 'La chanson sera créée dans cet espace.'
          : cur0 && spaceOf(cur0) === x
            ? 'Modifie cette version.'
            : h
              ? `Tes changements seront fusionnés avec la version de ${esc(spName(x))}.`
              : `Crée une adaptation dans ${esc(spName(x))} (la version affichée ne change pas).`;
      return it('esaveto', x, `Enregistrer dans ${esc(spName(x))}`, sub);
    });
  if (!E.isNew)
    others.push(it('esdup', '', 'Dupliquer en nouvelle chanson…', 'Une nouvelle chanson avec un autre titre, sans lien actif.'));
  return `<span class="splitb${a === 'infosave' ? ' up' : ''}">${main}<button class="${cls} splt" data-a="esavearr" aria-haspopup="true" aria-expanded="false" aria-label="Autres façons d’enregistrer" title="Enregistrer ailleurs ou dupliquer">${ic('down')}</button><div class="splm" role="menu" hidden>${others.join('')}</div></span>`;
}
/* ferme le menu de la flèche quand on touche ailleurs */
document.addEventListener('click', e => {
  const m = document.querySelector('.splm:not([hidden])');
  if (!m || m.parentNode.contains(e.target)) return;
  m.hidden = true;
  const b = m.parentNode.querySelector('.splt');
  if (b) b.setAttribute('aria-expanded', 'false');
});
/* actions (ajoutées à A par js/15-actions.js, chargé après) */
const TGT_A = {
  esavearr: b => {
    const m = b.parentNode.querySelector('.splm');
    if (!m) return;
    m.hidden = !m.hidden;
    b.setAttribute('aria-expanded', String(!m.hidden));
  },
  esaveto: b => {
    if (!E) return;
    E.tgt = { sp: b.dataset.sp, why: '', ctx: E.tgt ? E.tgt.ctx : b.dataset.sp };
    if (E.info) {
      E.info = false;
      closeModal();
    }
    saveEditor();
  },
  esdup: () => {
    if (E && E.info) E.info = false;
    dupAsk();
  },
  esdupok: () => dupSave(),
  // « Proposer au groupe » : posé ici, branché par AD3 (propositions, § 7.3)
  vprop: () => toast('Les propositions au groupe arrivent bientôt')
};

/* ---------- répète en direct : intégrer une modification arrivée pendant l'édition (§ 8.4) ---------- */
function edExtRefresh() {
  const e = $('#eext');
  if (!e) return;
  const x = E && E.ext;
  e.innerHTML = x
    ? `<div class="banner live">${ic('merge')}<span>${esc(x.who ? x.who + ' vient de modifier cette chanson.' : 'Cette chanson vient d’être modifiée sur un autre appareil.')}</span><button class="btn acc" data-a="edint">Intégrer</button></div>`
    : '';
}
/* fusionne (diff3) la version arrivée dans le brouillon, depuis la version de départ du brouillon. Les passages
   modifiés des deux côtés passent par l'écran de fusion. save : enregistrer ensuite. */
function edIntegrate(save) {
  if (!E || !E.ext) return save ? saveEditor() : undefined;
  if (E.mode === 'text' && E.text !== E.text0 && !applyText()) return;
  if (E.lgb) lgEdUnswap(); // la version reçue est dans la langue principale
  const id = E.draft.id,
    theirs = S.songs.get(id),
    who = E.ext.who;
  if (!theirs) {
    // supprimée ailleurs : le brouillon sera enregistré (une modification l'emporte sur une suppression)
    E.ext = null;
    edExtRefresh();
    return save ? saveEditor() : toast('Chanson supprimée ailleurs : enregistre pour la garder');
  }
  const fin = song => {
    if (!E || E.draft.id !== id) return;
    if (JSON.stringify(song) !== JSON.stringify(E.draft)) {
      E.undo.push(JSON.stringify(E.draft));
      E.redo = [];
      E.draft = song;
    }
    E.orig = clone(strip(theirs));
    E.ext = null;
    if (E.mode === 'text') E.text0 = E.text = toChordPro(E.draft);
    if (save) return saveEditor();
    rEdit();
    toast(who ? 'Modifications de ' + who + ' intégrées' : 'Modifications intégrées');
  };
  const res = mergeSongs(E.orig, E.draft, clone(strip(theirs)));
  if (!res.conflicts.length) return fin(res.song);
  mergeModal({
    title: E.draft.title || theirs.title,
    o: E.orig,
    a: E.draft,
    b: clone(strip(theirs)),
    la: 'Ton brouillon',
    lb: who || 'Autre appareil',
    intro: `${who || 'Un autre appareil'} a modifié les mêmes passages que toi.`,
    backLbl: 'Éditeur',
    done: async song => fin(song)
  });
}

/* mode apprentissage : notes d'un accord au piano */
const FRN = {
  C: 'Do',
  'C#': 'Do♯',
  Db: 'Ré♭',
  D: 'Ré',
  'D#': 'Ré♯',
  Eb: 'Mi♭',
  E: 'Mi',
  F: 'Fa',
  'F#': 'Fa♯',
  Gb: 'Sol♭',
  G: 'Sol',
  'G#': 'Sol♯',
  Ab: 'La♭',
  A: 'La',
  'A#': 'La♯',
  Bb: 'Si♭',
  B: 'Si'
};
const IVN = {
  0: 'Fondamentale',
  2: 'Seconde',
  3: 'Tierce mineure',
  4: 'Tierce majeure',
  5: 'Quarte',
  6: 'Quinte diminuée',
  7: 'Quinte',
  8: 'Quinte augmentée',
  9: 'Sixte',
  10: 'Septième mineure',
  11: 'Septième majeure',
  13: 'Neuvième mineure',
  14: 'Neuvième',
  15: 'Neuvième augmentée',
  17: 'Onzième',
  18: 'Onzième augmentée',
  21: 'Treizième'
};
function chordIvs(q) {
  q = String(q || '')
    .replace(/[()]/g, '')
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b');
  if (q === '5') return [0, 7];
  if (q === '2') q = 'add9';
  if (q === '4') q = 'sus4';
  let third = 4,
    fifth = 7,
    sev = null;
  const ext = [];
  const minor = /^(m|min|-)(?!aj)/.test(q);
  if (/^(m7b5|min7b5|-7b5|ø)/.test(q)) {
    third = 3;
    fifth = 6;
    sev = 10;
  } else if (/^(dim|°)/.test(q)) {
    third = 3;
    fifth = 6;
    if (/7/.test(q)) sev = 9;
  } else {
    if (minor) third = 3;
    if (/aug|\+|#5/.test(q)) fifth = 8;
    if (/b5/.test(q)) fifth = 6;
    const core = q.replace(/add\d+/g, '').replace(/6\/9/, '');
    if (/maj|Maj|MAJ|M7|M9|Δ/.test(core) && /7|9|11|13|Δ/.test(core)) sev = 11;
    else if (/(7|9|11|13)/.test(core)) sev = 10;
  }
  if (/sus2/.test(q)) third = 2;
  else if (/sus/.test(q)) third = 5;
  if (/6/.test(q.replace(/b6|13/g, ''))) ext.push(9);
  if (/b9/.test(q)) ext.push(13);
  if (/#9/.test(q)) ext.push(15);
  if (/(^|[^b#])9|add2/.test(q)) ext.push(14);
  if (/(^|[^d])(11|13)/.test(q) && !ext.includes(14) && !/b9|#9/.test(q)) ext.push(14);
  if (/#11/.test(q)) ext.push(18);
  else if (/11|add4/.test(q)) ext.push(17);
  if (/13/.test(q)) ext.push(21);
  return [...new Set([0, third, fifth, ...(sev != null ? [sev] : []), ...ext])].sort((a, b) => a - b);
}
function chordInfo(c) {
  const m = String(c || '')
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .match(/^\(?([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?\)?\*?$/);
  if (!m || IDX[m[1]] === undefined) return null;
  const fl = /b/.test(m[1]) || (m[3] && /b/.test(m[3])) || (cur() && cur().fl && !/#/.test(m[1]));
  const name = i => (fl ? FL : SH)[((i % 12) + 12) % 12];
  const r = IDX[m[1]],
    ivs = chordIvs(m[2]),
    bass = m[3] && IDX[m[3]] !== undefined ? IDX[m[3]] : null;
  const base = bass !== null ? 12 : 0;
  let pos = ivs.map(iv => {
    let p = base + r + iv;
    while (p > 35) p -= 12;
    return p;
  });
  return {
    chord: c,
    root: m[1],
    r,
    ivs,
    bass,
    pos,
    bpos: bass !== null ? bass : null,
    name,
    notes: ivs.map(iv => ({ iv, n: name(r + iv) })),
    bassName: bass !== null ? name(bass) : null
  };
}
function pianoSVG(info) {
  const wk = 20,
    H = 100,
    bh = 62,
    bw = 13,
    whites = [0, 2, 4, 5, 7, 9, 11],
    blacks = [
      [1, 1],
      [3, 2],
      [6, 4],
      [8, 5],
      [10, 6]
    ];
  let w = '',
    b = '';
  const cls = p =>
    p === info.bpos
      ? 'bs'
      : info.pos.includes(p)
        ? (((p - info.r) % 12) + 12) % 12 === 0
          ? 'rt'
          : 'on'
        : '';
  const lbl = p => info.name(p);
  for (let o = 0; o < 3; o++) {
    whites.forEach((n, i) => {
      const p = o * 12 + n,
        x = (o * 7 + i) * wk,
        c = cls(p);
      w +=
        `<rect class="pw ${c}" x="${x}" y="0" width="${wk}" height="${H}" rx="2"/>` +
        (c ? `<text x="${x + wk / 2}" y="${H - 8}">${esc(lbl(p))}</text>` : '');
    });
    blacks.forEach(([n, after]) => {
      const p = o * 12 + n,
        x = (o * 7 + after) * wk - bw / 2,
        c = cls(p);
      b +=
        `<rect class="pb ${c}" x="${x}" y="0" width="${bw}" height="${bh}" rx="2"/>` +
        (c
          ? `<text class="l" x="${x + bw / 2}" y="${bh - 6}" style="font-size:8px">${esc(lbl(p))}</text>`
          : '');
    });
  }
  return `<svg class="pno" viewBox="0 0 ${21 * wk} ${H}" role="img" aria-label="Clavier de piano : ${esc(info.notes.map(x => x.n).join(', '))}">${w}${b}</svg>`;
}

/* ---------- déplacer les parties par glisser-déposer (specs 4.2, § 7.4) ----------
   Trois listes, chacune dans l'éditeur seulement (hors mode Texte et attribution des voix) :
     - les parties de #ebody, quand elles sont toutes repliées ;
     - le plan du volet (#rail .rplan) et la barre du plan (#dock .map), même si les parties sont dépliées.
   Poignée ≡ : le glisser part tout de suite (souris ou doigt). Ailleurs sur la partie : appui long, puis glisser.
   Une ligne d'insertion montre la place ; la liste défile près du bord. Le déplacement passe par mut()
   (annulable) et renumérote les couplets (§ 7.2). Monter / Descendre restent dans le menu de la partie. */
const pgripHTML = `<span class="pgrip" aria-hidden="true" title="Glisser pour déplacer">${ic('grip')}</span>`;
const pdgFolded = () =>
  !!E && E.mode !== 'text' && !E.vxa && E.draft.parts.length > 1 && E.draft.parts.every(p => FOLD.has(p.id));
let PDG = null,
  pdgT = 0;
const PDG_LONG = 450;
/* la liste sous le pointeur : { box, items, axis, sc (élément qui défile, ou null pour la page) } */
function pdgList(t) {
  if (S.view !== 'edit' || !E || E.mode === 'text' || E.vxa || E.draft.parts.length < 2) return null;
  let it = t.closest('#ebody > .ep.dnd');
  if (it) {
    const fx = $('#ebx.fh');
    return { it, box: $('#ebody'), sel: '#ebody > .ep', axis: 'y', sc: fx, scx: !!fx };
  }
  it = t.closest('#rail .rplan.dnd > button[data-a=goto]');
  if (it) return { it, box: it.parentNode, sel: '#rail .rplan > button', axis: 'y', sc: it.parentNode, scx: false };
  it = t.closest('#dock .map > button[data-a=goto]');
  if (it) return { it, box: it.parentNode, sel: '#dock .map > button', axis: 'x', sc: it.parentNode, scx: true };
  return null;
}
const pdgScroll = g => (g.sc ? (g.scx ? g.sc.scrollLeft : g.sc.scrollTop) : window.scrollY);
document.addEventListener('pointerdown', e => {
  pdgT = 0;
  if (PDG || (e.pointerType === 'mouse' && e.button !== 0)) return;
  const t = e.target;
  if (!t.closest || t.closest('input, select, textarea')) return;
  const g = pdgList(t);
  if (!g) return;
  const grip = !!t.closest('.pgrip');
  PDG = { ...g, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, on: false };
  PDG.from = +g.it.dataset.pi;
  if (grip) {
    e.preventDefault();
    pdgGo();
  } else PDG.tm = setTimeout(pdgGo, PDG_LONG);
});
function pdgGo() {
  const g = PDG;
  if (!g || g.on) return;
  g.on = true;
  clearTimeout(g.tm);
  g.s0 = pdgScroll(g);
  g.it.classList.add('pdgon');
  document.body.classList.add('pdg');
  const l = document.createElement('div');
  l.id = 'pdgl';
  l.className = g.axis;
  document.body.appendChild(l);
  g.line = l;
  if (navigator.vibrate && g.x === g.x0) navigator.vibrate(12);
  try {
    window.getSelection().removeAllRanges();
  } catch (_) {}
  pdgMove();
  g.raf = requestAnimationFrame(pdgTick);
}
document.addEventListener('pointermove', e => {
  const g = PDG;
  if (!g || e.pointerId !== g.id) return;
  g.x = e.clientX;
  g.y = e.clientY;
  if (!g.on) {
    // le doigt bouge avant la fin de l'appui long : c'est un défilement, pas un glisser
    if (Math.hypot(g.x - g.x0, g.y - g.y0) > 8) pdgEnd(false);
    return;
  }
  e.preventDefault();
  pdgMove();
});
/* pendant le glisser, le doigt ne fait pas défiler la page, et l'appui long n'ouvre pas de menu */
document.addEventListener(
  'touchmove',
  e => {
    if (PDG && PDG.on) e.preventDefault();
  },
  { passive: false }
);
document.addEventListener('contextmenu', e => {
  if (PDG) e.preventDefault();
});
document.addEventListener('pointerup', e => PDG && e.pointerId === PDG.id && pdgEnd(true));
document.addEventListener('pointercancel', e => PDG && e.pointerId === PDG.id && pdgEnd(false));
document.addEventListener('keydown', e => {
  if (PDG && PDG.on && e.key === 'Escape') pdgEnd(false);
});
/* le clic qui suit un glisser (ou un appui long) ne déplie pas la partie et ne saute pas dans le plan ;
   un nouvel appui remet pdgT à zéro, le clic suivant passe */
document.addEventListener(
  'click',
  e => {
    if (Date.now() - pdgT < 400) {
      e.preventDefault();
      e.stopPropagation();
    }
  },
  true
);
/* place de dépôt : la partie la plus proche du pointeur, avant ou après selon sa moitié */
function pdgMove() {
  const g = PDG,
    d = pdgScroll(g) - g.s0,
    dx = g.x - g.x0 + (g.scx ? d : 0),
    dy = g.y - g.y0 + (g.scx ? 0 : d);
  g.it.style.transform = g.axis === 'x' ? `translateX(${dx}px)` : `translate(${g.sc && !g.scx ? 0 : dx * 0.15}px, ${dy}px)`;
  let best = null,
    bd = Infinity;
  $$(g.sel).forEach(el => {
    if (el === g.it) return;
    const r = el.getBoundingClientRect(),
      ex = Math.max(r.left - g.x, 0, g.x - r.right),
      ey = Math.max(r.top - g.y, 0, g.y - r.bottom),
      dd = ex * ex + ey * ey * (g.axis === 'y' ? 4 : 1);
    if (dd < bd) {
      bd = dd;
      best = { el, r };
    }
  });
  if (!best) return;
  const r = best.r,
    after = g.axis === 'x' ? g.x > r.left + r.width / 2 : g.y > r.top + r.height / 2,
    tp = +best.el.dataset.pi;
  let to = tp + (after ? 1 : 0);
  if (to > g.from) to--;
  g.to = to;
  const l = g.line,
    gap = g.axis === 'x' ? 2 : best.el.matches('.ep') ? 6 : 1;
  if (g.axis === 'x') {
    Object.assign(l.style, {
      left: (after ? r.right + gap : r.left - gap) - 1.5 + 'px',
      top: r.top - 2 + 'px',
      height: r.height + 4 + 'px',
      width: ''
    });
  } else {
    Object.assign(l.style, {
      top: (after ? r.bottom + gap : r.top - gap) - 1.5 + 'px',
      left: r.left + 'px',
      width: r.width + 'px',
      height: ''
    });
  }
  l.hidden = to === g.from;
}
/* défilement près du bord de la liste */
function pdgTick() {
  const g = PDG;
  if (!g || !g.on) return;
  let a, b, p;
  if (g.sc) {
    const r = g.sc.getBoundingClientRect();
    [a, b, p] = g.scx ? [r.left, r.right, g.x] : [r.top, r.bottom, g.y];
  } else {
    const dk = $('#dock');
    a = edH() - 12;
    b = dk && !dk.hidden ? dk.getBoundingClientRect().top : innerHeight;
    p = g.y;
  }
  const z = Math.min(64, (b - a) / 4),
    v = p < a + z ? -Math.ceil(((a + z - p) / z) * 14) : p > b - z ? Math.ceil(((p - (b - z)) / z) * 14) : 0;
  if (v) {
    if (!g.sc) window.scrollBy(0, v);
    else if (g.scx) g.sc.scrollLeft += v;
    else g.sc.scrollTop += v;
    pdgMove();
  }
  g.raf = requestAnimationFrame(pdgTick);
}
function pdgEnd(ok) {
  const g = PDG;
  PDG = null;
  if (!g) return;
  clearTimeout(g.tm);
  if (!g.on) return;
  cancelAnimationFrame(g.raf);
  pdgT = Date.now();
  g.it.classList.remove('pdgon');
  g.it.style.transform = '';
  document.body.classList.remove('pdg');
  if (g.line) g.line.remove();
  if (!ok || g.to == null || g.to === g.from || !E) return;
  const ps = E.draft.parts,
    from = g.from,
    to = g.to;
  mut(() => {
    const [p] = ps.splice(from, 1);
    ps.splice(to, 0, p);
    cplRenum(ps);
  });
  toast('Partie déplacée (annulable)');
}
