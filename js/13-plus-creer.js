/* ---------- PLUS ---------- */
const BOOKMARKLET =
  "javascript:(()=>{const l=[...new Set([...document.querySelectorAll('a[href*=\"/tab/\"]')].map(a=>a.href.split(/[?#]/)[0]).filter(h=>/\\/tab\\/[^/]+\\/[^/]+-\\d+$/.test(h)))];const t=document.createElement('textarea');t.value=l.join('\\n');t.style.cssText='position:fixed;left:8px;right:8px;top:8px;height:55%;z-index:2147483647;font:13px monospace;background:#fff;color:#000;border:2px solid #f5b800';document.body.appendChild(t);t.focus();t.select();try{document.execCommand('copy')}catch(e){}alert(l.length+' liens trouvés. Ils sont copiés (sinon, copie le texte affiché).')})()";
function histRows(list) {
  return list
    .map(h => {
      const s = S.songs.get(h.id);
      if (!s) return '';
      return `<li><button class="o" data-a="open" data-id="${esc(s.id)}"><span class="t1">${esc(lgTitle(s))}</span><span class="a1">${esc(lgArtist(s) || '—')} · ${esc(ago(h.at))}</span></button></li>`;
    })
    .join('');
}
function rHistory() {
  const v = $('#v-history');
  if (!v.dataset.built) {
    v.dataset.built = 1;
    v.innerHTML = `<button class="btn back" data-a="goback">${ic('back')}Bibliothèque</button><h1>Historique</h1>
  <div class="srch" style="margin-top:14px"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS.search}"/></svg><input type="search" id="hq" placeholder="Chercher dans l'historique" autocomplete="off" aria-label="Chercher dans l'historique"></div>
  <p class="sm" id="hcount" style="margin-top:12px"></p><ul class="hl" id="hres"></ul><div id="hfoot"></div>`;
    $('#hq').addEventListener('input', rHistory);
  }
  const q = norm($('#hq').value.trim());
  const all = S.hist.filter(h => S.songs.has(h.id));
  const list = q
    ? all
        .filter(h => {
          const x = ix(S.songs.get(h.id));
          return x.t.includes(q);
        })
        .sort((a, b) => {
          const xa = ix(S.songs.get(a.id)),
            xb = ix(S.songs.get(b.id));
          return qRank(q, xa.nt, xa.na) - qRank(q, xb.nt, xb.na) || b.at - a.at;
        })
    : all;
  $('#hcount').textContent = all.length
    ? q
      ? plural(list.length, 'chanson') + ' sur ' + all.length
      : plural(all.length, 'chanson') + ' ouverte' + (all.length > 1 ? 's' : '') + ' récemment'
    : '';
  $('#hres').innerHTML =
    histRows(list) ||
    `<li class="empty" style="display:block;border:0"><p>${all.length ? 'Aucune chanson ne correspond.' : 'Les chansons que tu ouvres apparaîtront ici.'}</p></li>`;
  $('#hfoot').innerHTML =
    all.length && !q
      ? `<button class="btn" style="margin-top:14px" data-a="clhist">Effacer l'historique</button>`
      : '';
}
/* ---------- CRÉER UNE CHANSON DE ZÉRO ---------- */
const HDR =
  /^\s*\[?\s*(intro|couplet|verse|refrain|chorus|pr[eé][- ]?refrain|pre[- ]?chorus|pont|bridge|solo|interlude|instrumental|outro|fin|coda)\b[^\]\n]{0,20}\]?\s*:?\s*$/i;
function splitBlocks(text, old) {
  const paras = String(text || '')
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
    .map(p =>
      p
        .split('\n')
        .map(l => l.replace(/\s+$/, ''))
        .filter(l => l.trim())
    );
  const out = [];
  for (const lines of paras) {
    if (!lines.length) continue;
    let name = '',
      type = '';
    if (HDR.test(lines[0])) {
      const h = lines
        .shift()
        .replace(/[\[\]:]/g, '')
        .trim();
      name = frName(h);
      type = guessType(h);
    }
    if (!lines.length && !name) continue;
    out.push({ name, type, lines, auto: !name });
  }
  const key = b => norm(b.lines.join('\n'));
  const cnt = {};
  out.forEach(b => {
    if (b.lines.length) {
      const k = key(b);
      cnt[k] = (cnt[k] || 0) + 1;
    }
  });
  const prev = {};
  (old || []).forEach(b => {
    if (!b.auto || b.touched) prev[key(b)] = b;
  });
  out.forEach(b => {
    const p = prev[key(b)];
    if (p && b.auto) {
      b.type = p.type;
      b.name = p.name;
      b.touched = true;
      b.auto = false;
    } else if (!b.type) b.type = b.lines.length && cnt[key(b)] > 1 ? 'refrain' : 'couplet';
  });
  const n = {};
  out.forEach(b => {
    if (!b.name) {
      if (b.type === 'couplet') {
        n.c = (n.c || 0) + 1;
        b.name = 'Couplet ' + n.c;
      } else b.name = PT[b.type][0];
    }
  });
  (old || [])
    .filter(b => b.instr)
    .forEach(b => {
      const i = Math.min(b.at, out.length);
      out.splice(i, 0, b);
    });
  return out;
}
function newCreate() {
  S.C = { step: 1, title: '', artist: '', capo: '', bpm: '', yt: '', text: '', blocks: [] };
}
function rCreate() {
  if (!S.C) newCreate();
  const C = S.C,
    v = $('#v-create');
  const st = [
    ['Infos', '1'],
    ['Paroles et parties', '2'],
    ['Accords', '3']
  ];
  let h = `<button class="btn back" data-a="goback">${ic('back')}Retour</button><h1>Créer une chanson</h1>
  <div class="steps3">${st.map(([l, n], i) => `<button data-a="cstep" data-s="${i + 1}" class="${C.step === i + 1 ? 'on' : C.step > i + 1 ? 'done' : ''}"><b>${n}</b>${l}</button>`).join('')}</div>`;
  if (C.step === 1) {
    h += `<div style="margin:12px 0"><label class="f" for="cti">Titre</label><input type="text" id="cti" value="${esc(C.title)}" placeholder="Titre de la chanson"></div>
    <div class="artf"><label class="f" for="cta">Artiste</label><input type="text" id="cta" data-art="1" autocomplete="off" value="${esc(C.artist)}" placeholder="Choisis un artiste connu ou écris-en un nouveau"><div class="artb"></div><div class="arts"></div></div>
    <div class="f3"><div><label class="f" for="cyt">Vidéo YouTube (facultatif)</label><input type="url" id="cyt" inputmode="url" value="${esc(C.yt)}" placeholder="Colle le lien de la vidéo"></div><div><label class="f" for="cbp">Tempo</label><input type="number" id="cbp" min="30" max="260" inputmode="numeric" value="${esc(C.bpm)}" placeholder="BPM"></div></div>
    <div class="row" style="margin-top:-4px"><a class="btn" data-yts="create" href="https://www.youtube.com/" target="_blank" rel="noopener">${ic('video')}Chercher sur YouTube</a></div><p class="sm" id="cyth" style="margin-top:4px"></p>
    <div class="cfoot"><span></span><button class="btn acc" data-a="cstep" data-s="2">Paroles et parties ${ic('right')}</button></div>`;
  } else if (C.step === 2) {
    h += `<p class="sm" style="margin-bottom:8px">Écris ou colle les paroles. <b>Sépare chaque partie par une ligne vide.</b> Tu peux commencer une partie par « [Refrain] », « Couplet 2 : »… Les parties répétées à l'identique sont reconnues comme refrain.</p>
    <div class="row" style="margin-bottom:8px"><button class="btn" data-a="cpaste">${ic('clip')}Coller</button><button class="btn" data-a="cinstr">${ic('plus')}Partie instrumentale</button></div>
    <textarea id="ctext" placeholder="Premier couplet…&#10;&#10;Refrain…">${esc(C.text)}</textarea>
    <h2 style="margin-top:16px">Structure <span class="sm" id="ccount" style="font-family:var(--sans)"></span></h2><div id="cblocks"></div>
    <div class="cfoot"><button class="btn" data-a="cstep" data-s="1">${ic('back')}Infos</button><button class="btn acc" data-a="cstep" data-s="3">Placer les accords ${ic('right')}</button></div>`;
  }
  v.innerHTML = h;
  if (C.step === 1) {
    updArt($('#cta'), false);
    updYtHint($('#cyt'), $('#cyth'));
  }
  if (C.step === 2) rBlocks();
}
function rBlocks() {
  const C = S.C,
    el = $('#cblocks');
  if (!el) return;
  cplRenum(C.blocks);
  $('#ccount').textContent = C.blocks.length ? '· ' + plural(C.blocks.length, 'partie') : '';
  el.innerHTML = C.blocks.length
    ? C.blocks
        .map(
          (
            b,
            i
          ) => `<div class="ep" style="--pc:${pcol(b)}"><div class="eph" style="grid-template-columns:minmax(0,1fr) minmax(0,1.2fr) 44px"><select data-cb="${i}" data-cf="type" aria-label="Type de partie">${Object.entries(
            PT
          )
            .map(([k, [n]]) => `<option value="${k}" ${b.type === k ? 'selected' : ''}>${n}</option>`)
            .join(
              ''
            )}</select><input type="text" data-cb="${i}" data-cf="name" value="${esc(b.name)}" aria-label="Nom de la partie"><button class="ib" data-a="cbmenu" data-i="${i}" aria-label="Options de la partie">${ic('dots')}</button></div>
    <p class="cbl">${b.staff ? '<i>Partition de piano : tu l\u2019écriras à l\u2019étape 3.</i>' : b.lines.length ? esc(b.lines.slice(0, 4).join('\n')) + (b.lines.length > 4 ? '\n…' : '') : '<i>Partie instrumentale : tu placeras les accords à l\u2019étape 3.</i>'}</p><p class="sm" style="margin-top:4px">${b.lines.length ? plural(b.lines.length, 'ligne') : ''}</p></div>`
        )
        .join('')
    : '<p class="sm">Les parties apparaîtront ici dès que tu écris les paroles.</p>';
}
function createToSong() {
  const C = S.C;
  const s = emptySong();
  const c = parseInt(C.capo, 10),
    bp = parseInt(C.bpm, 10);
  Object.assign(s, {
    title: C.title.trim().slice(0, 120),
    artist: C.artist.trim().slice(0, 120),
    capo: c > 0 && c <= 12 ? c : 0,
    bpm: bp >= 30 && bp <= 260 ? bp : 0,
    yt: ytId(C.yt) ? C.yt.trim() : ''
  });
  s.parts = C.blocks.map(b => {
    if (b.staff) return newStaffPart(b.name || PT[b.type][0], b.type);
    const p = newPart(b.name || PT[b.type][0], b.type);
    p.lines = b.lines.length ? b.lines.map(l => newLine(l)) : [newLine('    ')];
    return p;
  });
  if (!s.parts.length) {
    const p = newPart('Couplet 1', 'couplet');
    p.lines = [newLine('')];
    s.parts = [p];
  }
  return s;
}
let ctT = 0;

/* ---------- PAGE PLUS : sections, chacune dans sa sous-page ---------- */
Object.assign(ICONS, {
  user: 'M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8zM4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5',
  book: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11',
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z',
  sound: 'M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12',
  layout: 'M4 5h16v14H4zM4 10h16M10 10v9',
  info: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 11v6M12 7.5v.01'
});
/* ordre des specs 4.0 (8.1) ; les tâches suivantes ajoutent leurs réglages dans la sous-page voulue */
const MORE_SECS = [
  ['compte', 'Compte et groupes', 'user'],
  ['biblio', 'Bibliothèque', 'book'],
  ['sauve', 'Sauvegardes', 'download'],
  ['profil', 'Profil', 'user'],
  ['appar', 'Apparence', 'eye'],
  ['pastilles', 'Pastilles de la recherche', 'eye', 1], // sous-page d'Apparence (specs 5.13), hors de la liste de Plus
  ['polices', 'Polices', 'eye', 1], // sous-pages d'Apparence, hors de la liste de Plus
  ['couleurs', 'Couleurs', 'eye', 1],
  ['tags', 'Mes tags', 'tag', 1], // sous-page de Bibliothèque (js/43-tags.js)
  ['tag', 'Tag', 'tag', 1], // page d'un tag, sous-page de Mes tags (S.tgCur, js/43-tags.js)
  ['dispo', 'Disposition', 'layout'],
  ['lecture', 'Lecture et scène', 'play'],
  ['sons', 'Sons', 'sound'],
  ['aide', 'Aide et guide', 'help'], // js/30-aide.js (specs 4.1, § 2)
  ['apropos', 'À propos', 'info'],
  // specs 5.0, § 10.3 : plus de ligne dans Plus (5.67), le mode s'ouvre par l'onglet Admin (js/04) ; la route
  // « admin » reste pour adminOpen (js/40-admin.js, chargé à l'ouverture)
  ['admin', 'Passer en mode administration', 'lock', true]
];
/* sections affichées : Administration seulement pour le super admin (simple confort : la protection est dans
   les règles Firestore) */
const moreSecs = () =>
  MORE_SECS.filter(x => !x[3] && (x[0] !== 'admin' || (typeof isSuperUser === 'function' && isSuperUser())));
/* Plus › Passer en mode administration (specs 5.5, § 2.1) : js/40-admin.js et css/40-admin.css sont ajoutés à la
   page seulement à la première bascule, hors de FILES (sw.js) et de index.html (specs 5.0, § 10.3). Une fois chargés
   en ligne, le service worker les garde : le mode s'ouvre aussi hors ligne (le Catalogue y marche).
   sec, sub : onglet et sous-onglet à ouvrir (« cat », « props » pour les propositions au catalogue). */
let ADMIN_LD = null;
function adminLoad() {
  if (typeof admEnter === 'function') return Promise.resolve();
  if (!ADMIN_LD)
    ADMIN_LD = new Promise((res, rej) => {
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = 'css/40-admin.css';
      document.head.appendChild(l);
      const sc = document.createElement('script');
      sc.src = 'js/40-admin.js';
      sc.onload = res;
      sc.onerror = () => {
        sc.remove();
        l.remove();
        ADMIN_LD = null;
        rej(new Error('js/40-admin.js'));
      };
      document.head.appendChild(sc);
    });
  return ADMIN_LD;
}
function adminOpen(sec, sub) {
  if (!isSuperUser()) {
    S.moreSec = null;
    return show('more');
  }
  if (sec) S.admSec = sec;
  if (sub) S.admSub = sub;
  if (typeof admEnter === 'function') return admEnter();
  adminLoad().then(
    () => admEnter(),
    () =>
      toast(
        navigator.onLine
          ? 'Mode administration indisponible : vérifie le réseau'
          : 'Mode administration indisponible hors ligne : ouvre-le une première fois en ligne'
      )
  );
}
const THEMES = [
  ['auto', 'Auto'],
  ['light', 'Clair'],
  ['dark', 'Sombre']
];
const TIMBRES = [
  ['doux', 'Piano doux'],
  ['epiano', 'Piano électrique'],
  ['feutre', 'Feutré']
];
const optLabel = (opts, k) => (opts.find(o => o[0] === k) || opts[0])[1];
/* boutons segmentés d'un réglage (action « pref ») */
function prefSegm(k, opts, cur) {
  return `<div class="segm">${opts.map(([v, l]) => `<button data-a="pref" data-k="${k}" data-v="${v}" class="${cur === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
}
/* réglage numérique − valeur + (action « pstep ») */
function prefStep(k, label, val) {
  return `<div class="pstep"><button class="ib" data-a="pstep" data-k="${k}" data-d="-1" aria-label="${label} : moins">${ic('minus')}</button><span>${val}</span><button class="ib" data-a="pstep" data-k="${k}" data-d="1" aria-label="${label} : plus">${ic('plus')}</button></div>`;
}
const PSTEP = { font: [12, 30], speed: [1, 10] };
/* réglages du défilement et des reprises (5.81) : Plus › Lecture et scène et fenêtre « Réglages de la scène » (5.85) ;
   s : chanson de la scène, « Chanson minutée » seulement si elle a un minutage */
function rpScrollBlocks(P, s) {
  return `   ${s && !lsHas(lgView(s)) ? '' : prefBlock(
     'Chanson minutée',
     prefSegm(
       'scMode',
       [
         ['tm', 'Suivre le minutage'],
         ['speed', 'Vitesse fixe']
       ],
       P.scMode === 'speed' ? 'speed' : 'tm'
     ),
     'Avec « Suivre le minutage », Défiler avance au rythme des lignes minutées, sans vidéo, reprises comprises ; − et + règlent le rythme (×0,5 à ×1,5).'
   )}
   ${prefBlock(
     'Reprises pendant le défilement',
     prefSegm(
       'rpScroll',
       [
         ['replay', 'Rejouer'],
         ['ignore', 'Ignorer']
       ],
       P.rpScroll === 'ignore' ? 'ignore' : 'replay'
     ),
     'Rejouer : en fin de partie ou de groupe ×N, la page remonte d’elle-même au début de la reprise, jusqu’au dernier passage.'
   )}
   ${
     P.rpScroll !== 'ignore'
       ? prefBlock(
           'Remonter quand la fin de la reprise arrive',
           prefSegm(
             'rpAt',
             [
               ['h', 'En haut'],
               ['m', 'Au milieu'],
               ['b', 'En bas']
             ],
             ['m', 'b'].includes(P.rpAt) ? P.rpAt : 'h'
           ),
           'Hauteur de l’écran où la page remonte (en horizontal : à gauche, au milieu ou à droite) ; le début de la reprise vient s’y placer.'
         )
       : ''
   }
   ${prefBlock(
     'Reprises à l’écran',
     prefSegm(
       'rpUnfold',
       [
         ['0', 'Signes et ×N'],
         ['1', 'Dépliées']
       ],
       P.rpUnfold === '1' ? '1' : '0'
     ),
     'Dépliées : chaque passage est écrit en entier, sans retour en arrière. Aussi dans les outils de la chanson.'
   )}`;
}
/* réglages du mode scène (pédale, pas en vertical) : Plus › Lecture et scène et fenêtre « Réglages de la scène » */
function stageNavBlocks(P) {
  return `${prefBlock(
    'Mode scène : la pédale avance',
    prefSegm(
      'stageNav',
      [
        ['line', 'Ligne par ligne'],
        ['page', 'Par page']
      ],
      P.stageNav === 'page' ? 'page' : 'line'
    ),
    P.stageNav === 'page'
      ? 'En horizontal, une colonne par appui ; en vertical, la part de l’écran choisie ci-dessous.'
      : 'Un appui passe à la ligne suivante (paroles, grille ou portée) ; les parties et groupes ×N sont rejoués.'
  )}
   ${
     P.stageNav === 'page'
       ? prefBlock(
           'En vertical, un appui descend de',
           prefSegm(
             'stageStep',
             [
               ['0.125', '1/8'],
               ['0.25', '1/4'],
               ['0.5', '1/2']
             ],
             stageStepVal()
           )
         )
       : ''
   }`;
}
/* un réglage des sous-pages de Plus : titre, choix, puis explication grise (specs 4.1, 1.2).
   Les blocs se suivent dans un conteneur .psets (trait fin entre deux blocs). */
function prefBlock(titre, choix, explication) {
  return `<div class="pset"><p class="pst">${titre}</p>${choix}${explication ? `<p class="psx">${explication}</p>` : ''}</div>`;
}
/* ---------- Personnalisation : polices et couleurs (specs 4.2, 10.2 et 10.3) ----------
   Les polices sont embarquées (fonts/, woff2, licences OFL) ; réglage par appareil.
   Le surlignage (S.prefs.hl : id de HL_SET) et les couleurs des parties (S.prefs.pc : { type: id } de
   nuancier PC_SET) suivent le compte : saveMeta('prefs') suffit, le document prefs/compte les envoie (A1).
   HL_SET et PC_SET sont dans js/theme-initial.js, appliqués dès le démarrage. */
/* [id, libellé, famille CSS] ; « sys » = police actuelle de l'app */
const FONT_LIST = {
  fRead: [
    ['sys', 'Système', ''],
    ['atk', 'Atkinson Hyperlegible', 'Atkinson Hyperlegible'],
    ['lex', 'Lexend', 'Lexend'],
    ['lit', 'Literata', 'Literata']
  ],
  fChord: [
    ['sys', 'Système', ''],
    ['atk', 'Atkinson Hyperlegible', 'Atkinson Hyperlegible'],
    ['lex', 'Lexend', 'Lexend'],
    ['jet', 'JetBrains Mono', 'JetBrains Mono']
  ],
  fEdit: [
    ['sys', 'Système', ''],
    ['atkm', 'Atkinson Hyperlegible Mono', 'Atkinson Hyperlegible Mono'],
    ['jet', 'JetBrains Mono', 'JetBrains Mono'],
    ['fira', 'Fira Mono', 'Fira Mono']
  ]
};
const PC_TYPES = ['intro', 'couplet', 'pre', 'refrain', 'pont', 'solo', 'outro'];
const fontCss = (k, id) => {
  const f = FONT_LIST[k].find(x => x[0] === id);
  return f && f[2] ? `'${f[2]}', ${k === 'fEdit' ? 'monospace' : 'sans-serif'}` : '';
};
/* choix de police : chaque bouton est écrit dans sa propre police */
function fontSegm(k) {
  const cur = FONT_LIST[k].some(f => f[0] === S.prefs[k]) ? S.prefs[k] : 'sys';
  return `<div class="segm fsegm">${FONT_LIST[k]
    .map(
      ([v, l]) =>
        `<button data-a="pref" data-k="${k}" data-v="${v}" class="${cur === v ? 'on' : ''}"${fontCss(k, v) ? ` style="font-family:${fontCss(k, v)}"` : ''}>${l}${v === 'sys' ? ' (actuelle)' : ''}</button>`
    )
    .join('')}</div>`;
}
/* aperçu : une ligne de paroles avec accords, dans les polices actuelles */
function fontPreview() {
  return `<div class="card2 fprev" aria-label="Aperçu des polices"><div class="sb"><div class="ln cl"><span class="u"><b>Am</b><span>Je marche </span></span><span class="u"><b>F</b><span>sur les </span></span><span class="u"><b>C</b><span>mots</span></span></div></div><pre class="lc" style="margin:8px 0 0">Am     F    C</pre></div>`;
}
/* nuancier sur une ligne (specs 4.3, § 9) : couleur choisie en premier, trait, puis les autres dans l'ordre du
   nuancier (pastille D en tête) ; items : [id, libellé, couleur CSS], id « » = Par défaut */
function swatchRow(label, items, cur, act, extra) {
  const btn = ([id, l, c]) => {
    const on = cur === id,
      d = id === '';
    return `<button data-a="${act}"${extra} data-v="${id}" class="${on ? 'on' : ''}${d ? ' sdef' : ''}" style="--sw:${c}" aria-label="${esc(l)}" aria-pressed="${on}" title="${esc(l)}">${on ? ic('check') : d ? 'D' : ''}</button>`;
  };
  const first = items.find(x => x[0] === cur) || items[0];
  return `<div class="swat" role="group" aria-label="${esc(label)}">${btn(first)}<i class="ssep" aria-hidden="true"></i>${items
    .filter(x => x !== first)
    .map(btn)
    .join('')}</div>`;
}
function swatchHL() {
  const cur = HL_SET[S.prefs.hl] ? S.prefs.hl : '';
  return swatchRow(
    'Couleur de surlignage',
    [
      ['', 'Par défaut', HL_DEF],
      ...Object.entries(HL_SET).map(([id, h]) => [id, h[0], `light-dark(${h[1]}, ${h[2]})`])
    ],
    cur,
    'hl',
    ''
  );
}
/* couleur du mode administration (5.38) : surlignage propre au mode (violet par défaut), réglage de l'appareil
   (localStorage mb.admhl : id de HL_SET, ou « jaune » pour la couleur de l'app). Posée sur <body> tant que le mode est
   actif : elle remplace --acc et --ch pour tout ce que le mode affiche, bandeau compris (css/40-admin.css). */
const ADM_HLK = 'mb.admhl';
function admHlGet() {
  let v = '';
  try {
    v = localStorage.getItem(ADM_HLK) || '';
  } catch (e) {}
  return v === 'jaune' || HL_SET[v] ? v : 'violet';
}
function admAccApply() {
  const st = document.body.style,
    v = admHlGet(),
    h = v === 'jaune' ? null : HL_SET[v];
  if (!S.adm) {
    st.removeProperty('--acc');
    st.removeProperty('--ch');
    return;
  }
  st.setProperty('--acc', h ? `light-dark(${h[1]}, ${h[2]})` : HL_DEF);
  st.setProperty('--ch', h ? `light-dark(${h[3]}, ${h[4]})` : 'light-dark(#b35c00, #ffc94a)');
}
function swatchAdm() {
  const cur = admHlGet(),
    sw = id => (id === 'jaune' ? HL_DEF : `light-dark(${HL_SET[id][1]}, ${HL_SET[id][2]})`);
  return swatchRow(
    'Couleur du mode administration',
    ['violet', ...Object.keys(HL_SET).filter(x => x !== 'violet'), 'jaune'].map(id => [id, id === 'jaune' ? 'Jaune' : HL_SET[id][0], sw(id)]),
    cur,
    'admhl',
    ''
  );
}
/* couleur d'origine du type ; une couleur du nuancier identique à celle-ci est la pastille D (pas de doublon) */
const pcOrig = t => PT[t][1];
const pcIsDef = (t, id) => {
  const c = PC_SET.find(x => x[0] === id);
  return !c || c[2] === pcOrig(t);
};
function swatchPC(t) {
  const v = S.prefs.pc && S.prefs.pc[t],
    cur = v && !pcIsDef(t, v) ? v : '';
  return swatchRow(
    'Couleur : ' + PT[t][0],
    [['', 'Par défaut', pcOrig(t)], ...PC_SET.filter(x => x[2] !== pcOrig(t))],
    cur,
    'pcl',
    ` data-t="${t}"`
  );
}
/* molette de la souris → défilement horizontal du nuancier (le doigt et le clavier défilent déjà) */
document.addEventListener(
  'wheel',
  e => {
    const w = e.target.closest && e.target.closest('.swat');
    if (!w || Math.abs(e.deltaY) <= Math.abs(e.deltaX) || w.scrollWidth <= w.clientWidth) return;
    e.preventDefault();
    w.scrollLeft += e.deltaY;
  },
  { passive: false }
);
/* fondu sur le bord droit seulement quand le nuancier déborde ; il disparaît en fin de défilement */
function swatFade() {
  document.querySelectorAll('#v-mset .swat').forEach(w => {
    const upd = () => {
      w.classList.toggle('fade', w.scrollWidth > w.clientWidth + 1);
      w.classList.toggle('end', w.scrollLeft + w.clientWidth >= w.scrollWidth - 2);
    };
    upd();
    w.addEventListener('scroll', upd, { passive: true });
  });
}
/* sous-pages Polices et Couleurs de Plus › Apparence */
function fontsHTML() {
  return (
    '<div class="card2 psets">' +
    prefBlock('Police de lecture', fontSegm('fRead'), 'Paroles, en lecture, en mode scène et dans le PDF.') +
    prefBlock(
      'Police des accords',
      fontSegm('fChord'),
      'Accords au-dessus des paroles et dans les grilles, aussi dans le PDF.'
    ) +
    prefBlock(
      'Police de l’éditeur',
      fontSegm('fEdit'),
      'Chasse fixe seulement : l’éditeur aligne les accords sur les caractères.'
    ) +
    '</div>' +
    fontPreview()
  );
}
function colorsHTML() {
  return (
    '<div class="card2 psets">' +
    prefBlock(
      'Couleur de surlignage',
      swatchHL(),
      'Boutons actifs, repères et accords. Chaque couleur a sa version claire et sombre. Suit ton compte.'
    ) +
    (typeof isSuperUser === 'function' && isSuperUser()
      ? prefBlock('Couleur du mode administration', swatchAdm(), 'Boutons actifs et bandeau du mode administration. Réglage de cet appareil, violet par défaut.')
      : '') +
    prefBlock(
      'Couleur des parties',
      PC_TYPES.map(
        t => `<p class="pst" style="margin-top:10px;font-size:14px">${PT[t][0]}</p>${swatchPC(t)}`
      ).join(''),
      'Pour chaque type de partie, en lecture, plan, éditeur, mode scène et PDF. Suit ton compte.'
    ) +
    '</div>'
  );
}
/* résumés des sous-pages */
const fontsSub = () => {
  const n = k => optLabel(FONT_LIST[k], S.prefs[k] || 'sys');
  return n('fRead') + ' · accords ' + n('fChord').toLowerCase() + ' · éditeur ' + n('fEdit').toLowerCase();
};
const colorsSub = () =>
  'Surlignage ' + (HL_SET[S.prefs.hl] ? HL_SET[S.prefs.hl][0].toLowerCase() : 'par défaut') + ' · couleurs des parties';
/* applique et enregistre la personnalisation (copie sur l'appareil pour le démarrage hors ligne) */
function persoStore() {
  const o = {};
  for (const k of ['fRead', 'fChord', 'fEdit', 'hl']) if (S.prefs[k]) o[k] = S.prefs[k];
  try {
    localStorage.setItem('sb.perso', JSON.stringify(o));
  } catch (e) {}
  applyPerso(o);
}
/* après une synchro du compte : remet les réglages à jour si le surlignage a changé ailleurs */
function persoRefresh() {
  let cur = '';
  try {
    cur = localStorage.getItem('sb.perso') || '{}';
  } catch (e) {}
  const o = {};
  for (const k of ['fRead', 'fChord', 'fEdit', 'hl']) if (S.prefs[k]) o[k] = S.prefs[k];
  if (JSON.stringify(o) !== cur) persoStore();
}
/* résumé de la sous-page Pastilles de la recherche */
const pastSub = () => {
  const n = pastAll().filter(x => !pastHid(x[0])).length;
  return n === pastAll().length ? 'Toutes affichées' : n + ' sur ' + pastAll().length + ' affichées';
};
/* résumé affiché sous le nom de chaque section */
function moreSub(k) {
  const P = S.prefs;
  if (k === 'compte') {
    if (!CLOUD_ON) return 'Synchronisation non disponible';
    if (!CL.user) return 'Non connecté';
    if (CL.acc === 'wait') return (CL.user.email || CL.meta.email) + ' · demande d’accès en attente';
    if (CL.acc === 'no') return (CL.user.email || CL.meta.email) + ' · accès refusé';
    const cf = [...CL.cfl.values()].filter(c => S.songs.has(c.id)).length;
    return (
      (CL.user.email || CL.meta.email || 'Connecté') +
      (cf ? ' · ' + plural(cf, 'chanson') + ' à départager' : '')
    );
  }
  if (k === 'biblio') return 'Historique, importer mes favoris Ultimate Guitar';
  if (k === 'sauve')
    return (
      plural(S.songs.size, 'chanson') +
      ', ' +
      plural(S.lists.size, 'liste') +
      ' · exporter, importer, examiner'
    );
  if (k === 'profil')
    return (
      'Vue ' +
      optLabel(VIEWS, viewOf()) +
      (isGuitar() ? ' · ' + (gtLvl() === 'deb' ? 'débutant' : 'confirmé') : '')
    );
  if (k === 'appar')
    return (
      'Thème ' + optLabel(THEMES, P.theme).toLowerCase() + ' · polices, couleurs · texte ' + P.font + ' px'
    );
  if (k === 'dispo')
    return 'Affichage ' + optLabel(DISP, P.disp || 'auto').toLowerCase() + ' · volets, outils, lecture';
  if (k === 'lecture') return 'Défilement, bandeau Reprendre, scène, vidéo';
  if (k === 'sons')
    return optLabel(TIMBRES, P.timbre || 'doux') + ' · métronome ' + (P.click ? 'activé' : 'coupé');
  if (k === 'aide') return 'Guide en ' + aideList().length + ' chapitres, recherche, visite guidée';
  if (k === 'apropos') return 'Mélod’Book ' + APPV;
  if (k === 'admin') return 'Utilisateurs, catalogue, groupes, journal';
  return '';
}
/* page Plus : la liste des sections. rMore() redessine aussi la sous-page ouverte */
function rMore() {
  if (S.view === 'mset') return rMoreSec();
  $('#v-more').innerHTML = `<div class="top"><h1>Plus</h1></div><div class="plist">${moreSecs()
    .map(
      ([k, l, i]) =>
        `<button class="prow" data-a="msec" data-k="${k}">${ic(i)}<span class="pt"><b>${l}</b><small>${esc(moreSub(k))}</small></span>${k === 'admin' && CL.reqN ? `<span class="pbadge">Demandes · ${CL.reqN}</span>` : ''}${ic('right')}</button>`
    )
    .join('')}</div>
  ${plusFootHTML()}`;
}
/* ---------- bas de la page Plus : une information par ligne (specs 4.1, 1.3) ---------- */
/* date et heure courtes : « aujourd’hui 22:14 », « hier 22:14 », « 12 déc. 22:14 » */
function dayTime(t) {
  const d = new Date(t),
    hm = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
    j = x => new Date(x).toDateString(),
    now = Date.now();
  if (j(t) === j(now)) return 'aujourd’hui ' + hm;
  if (j(t) === j(now - 864e5)) return 'hier ' + hm;
  return (
    d.toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'short',
      ...(d.getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' })
    }) +
    ' ' +
    hm
  );
}
/* état de la sauvegarde : [ligne État (HTML), ligne Dernière sauvegarde] */
function plusState() {
  const cloudAt = (CL.meta && +CL.meta.at) || 0,
    file = BKAT ? 'Dernier fichier exporté : ' + ago(BKAT) : 'Aucun fichier exporté',
    known = cloudAt ? 'Dernière sauvegarde en ligne : ' + dayTime(cloudAt) : file;
  if (!CLOUD_ON) return [esc('Sans compte : tes données restent sur ' + DEVICE), file];
  if (!CL.user && !CL.meta.on) return [esc('Non connecté : tes données restent sur ' + DEVICE), file];
  if (!navigator.onLine || CL.st === 'offline')
    return [esc('Hors ligne : les modifications seront envoyées au retour du réseau'), known];
  if (CL.st === 'err' && S.swNew)
    return [
      `Synchro refusée : cette version de l’app n’est plus à jour · <button class="hlink lnk" data-a="swreload">Recharger</button>`,
      known
    ];
  if (CL.st === 'err')
    return [
      `Synchro en erreur · <button class="hlink lnk" data-a="msec" data-k="compte">voir Compte et groupes</button>`,
      known
    ];
  if (CL.user && (CL.acc === 'wait' || CL.acc === 'no'))
    return [
      esc(
        (CL.acc === 'wait' ? 'Demande d’accès en attente' : 'Accès refusé') +
          ' : tes données restent sur ' +
          DEVICE
      ),
      file
    ];
  if (!CL.user || CL.st === 'load') return [esc('Connexion à ton compte…'), known];
  if (CL.st === 'sync' || CL.fly.size) return [esc('Connecté · envoi en cours…'), known];
  return [
    esc(`Connecté (${CL.user.email || CL.meta.email}) · sauvegarde en ligne active`),
    cloudAt ? 'Sauvegardé en ligne ' + ago(cloudAt) : file
  ];
}
/* ligne Stockage : la tâche O1 (mode en ligne seulement) la complète */
let STORE_MO = null;
function storeLine() {
  if (STO.mode !== 'full')
    return (
      (DB.online
        ? 'En ligne seulement : rien de perso n’est gardé sur '
        : 'En ligne seulement pour les groupes et le catalogue : ta bibliothèque perso reste sur ') +
      DEVICE +
      (STO.pend.size ? ' · ' + plural(STO.pend.size, 'modification') + ' en attente' : '')
    );
  return STORE_MO == null
    ? 'Tout sur ' + DEVICE
    : 'Tout sur ' + DEVICE + ' · ' + STORE_MO.toFixed(1).replace('.', ',') + ' Mo';
}
function storeMeasure() {
  try {
    if (!(navigator.storage && navigator.storage.estimate)) return;
    navigator.storage.estimate().then(
      e => {
        const mo = (e.usage || 0) / 1048576;
        if (STORE_MO != null && Math.abs(mo - STORE_MO) < 0.05) return;
        STORE_MO = mo;
        plusFootRefresh();
      },
      () => {}
    );
  } catch (e) {}
}
function plusFootInner() {
  const [st, last] = plusState();
  return `<span>Mélod’Book ${esc(APPV)}</span><span>${st}</span><span>${esc(last)}</span><span class="pfstore">${esc(storeLine())}</span>`;
}
function plusFootHTML() {
  storeMeasure();
  return `<p class="pfoot sm" aria-live="polite">${plusFootInner()}</p>`;
}
function plusFootRefresh() {
  const els = document.querySelectorAll('.pfoot');
  if (!els.length) return;
  const h = plusFootInner();
  els.forEach(el => {
    if (el.innerHTML !== h) el.innerHTML = h;
  });
}
window.addEventListener('online', plusFootRefresh);
window.addEventListener('offline', plusFootRefresh);
/* sous-page d'une section */
async function rMoreSec() {
  const k = S.moreSec || 'compte',
    sec = MORE_SECS.find(x => x[0] === k) || MORE_SECS[0];
  if (k === 'aide') return rAide(); // sous-page du guide : js/30-aide.js
  if (k === 'admin') return adminOpen(); // Administration : js/40-admin.js, chargé à la demande
  if (k === 'tag') return tgTagRender(); // page d'un tag et de ses chansons : js/43-tags.js
  const P = S.prefs,
    url = location.href.replace(/[?#].*$/, '');
  if (k === 'sauve') {
    try {
      if (navigator.storage && navigator.storage.persisted) S.persisted = await navigator.storage.persisted();
    } catch (e) {}
    if (S.view !== 'mset' || S.moreSec !== k) return;
  }
  let h = '';
  if (k === 'compte') {
    if (GP.open && gpData(GP.open)) return gpRender(); // page d'un groupe (js/25-groupe.js)
    GP.open = null;
    h =
      (CLOUD_ON ? cloudCardHTML() + groupsCardHTML() + stoPrefHTML() : '') ||
      `<div class="card2"><p class="sm">La synchronisation en ligne n’est pas configurée dans cette version de l’app : tes données restent sur ${DEVICE}.</p></div>`;
  } else if (k === 'biblio') {
    const hl = S.hist.filter(x => S.songs.has(x.id));
    h = `<div class="card2 plist"><button class="prow" data-a="tgpage"><span class="pt"><b>Mes tags</b><small>${esc(tgPageSub())}</small></span>${ic('right')}</button></div><div class="card2"><h2><button class="hlink" data-a="gohist">Historique de consultation ${ic('right')}</button></h2>${hl.length ? `<ul class="hl">${histRows(hl.slice(0, 3))}</ul>${hl.length > 3 ? `<button class="btn" style="margin-top:8px" data-a="gohist">Tout l'historique (${hl.length})</button>` : ''}` : '<p class="sm">Les chansons que tu ouvres apparaîtront ici.</p>'}</div>
  <details class="card2 fold"><summary><h2>Importer mes favoris Ultimate Guitar</h2>${ic('down')}</summary><ol class="steps" style="margin:4px 0 10px">
   <li>Copie le code ci-dessous et crée un favori Chrome nommé <b>liensug</b> dont l'adresse est ce code.</li>
   <li>Sur ultimate-guitar.com, connecté, ouvre « My tabs », choisis « All » et fais défiler jusqu'en bas.</li>
   <li>Tape <b>liensug</b> dans la barre d'adresse et touche le favori : tous les liens sont copiés.</li>
   <li>Ici : Ajouter, colle les liens, puis « Créer les chansons ».</li></ol>
   <div class="url" id="bmk">${esc(BOOKMARKLET)}</div><div class="row"><button class="btn acc" data-a="copybm">${ic('copy')}Copier le code</button><button class="btn" data-a="goimp">${ic('plus')}Coller les liens</button></div></details>`;
  } else if (k === 'sauve') {
    h = `<div class="card2"><h2>Fichier de sauvegarde</h2><p class="sm">${plural(S.songs.size, 'chanson')} et ${plural(S.lists.size, 'liste')} sur ${DEVICE}. Exporte un fichier de temps en temps : il contient tout et peut être réimporté ici ou sur un autre appareil.</p>
   <div class="row" style="margin-top:10px"><button class="btn acc" data-a="bexport">${ic('download')}Exporter</button><button class="btn" data-a="bshare">${ic('share')}Partager la sauvegarde</button><button class="btn" data-a="ifile">${ic('upload')}Importer un fichier</button></div></div>
  <div class="card2"><h2>Examiner</h2><p class="sm">Compare une ou plusieurs sauvegardes avec l’app et récupère une chanson ou une liste précise.</p><button class="btn w" style="margin-top:10px" data-a="bexam">${ic('search')}Examiner des sauvegardes</button></div>
  ${bkdCardHTML()}
  ${stoCardHTML()}
  <div class="card2"><h2>Stockage persistant</h2><p class="sm">${S.persisted ? 'Stockage protégé : le navigateur ne videra pas tes données.' : 'Stockage non protégé : le navigateur pourrait libérer l’espace s’il en manque.'}</p>${S.persisted ? '' : `<button class="btn" style="margin-top:8px" data-a="persist">Protéger mes données</button>`}</div>`;
  } else if (k === 'profil') {
    h = `<div class="card2 psets">${prefBlock('Vue', prefSegm('view', VIEWS, viewOf()), viewHint(viewOf()))}
   ${myVoicePrefsHTML()}${
     isGuitar()
       ? prefBlock(
           'Niveau à la guitare',
           prefSegm(
             'gtLvl',
             [
               ['deb', 'Débutant'],
               ['conf', 'Confirmé']
             ],
             gtLvl()
           ),
           gtLvl() === 'deb'
             ? 'Débutant : diagrammes toujours visibles, capo conseillé, accords enrichis simplifiables (Cadd9 → C).'
             : 'Confirmé : diagrammes repliés, pas de conseil de capo.'
         )
       : ''
   }</div>`;
  } else if (k === 'appar') {
    h = `<div class="card2 psets">${prefBlock('Thème', prefSegm('theme', THEMES, P.theme))}
   ${prefBlock(
     'Taille du texte des chansons',
     prefStep('font', 'Taille du texte', P.font + ' px'),
     'Aussi réglable dans les outils de la chanson (A− A+).'
   )}${lgPrefHTML()}</div>
   <div class="card2 plist"><button class="prow" data-a="appsub" data-k="polices"><span class="pt"><b>Polices</b><small>${esc(fontsSub())}</small></span>${ic('right')}</button>
   <button class="prow" data-a="appsub" data-k="couleurs"><span class="pt"><b>Couleurs</b><small>${esc(colorsSub())}</small></span>${ic('right')}</button>
   <button class="prow" data-a="pastopen"><span class="pt"><b>Pastilles de la recherche</b><small>${esc(pastSub())}</small></span>${ic('right')}</button></div>`;
  } else if (k === 'tags') {
    h = tgPageHTML();
  } else if (k === 'polices') {
    h = fontsHTML();
  } else if (k === 'couleurs') {
    h = colorsHTML();
  } else if (k === 'pastilles') {
    h = `<p class="sm">Choisis les pastilles que la recherche affiche sur chaque chanson. Masquer une pastille ne change ni les filtres ni les résultats.</p>
   <div class="card2 plist pastl">${pastAll()
     .map(([c, n, ex, d]) => {
       const on = !pastHid(c);
       return `<div class="prow past"><span class="pt"><b>${n}</b><span class="pex" aria-hidden="true">${ex}</span><small>${d}</small></span><button class="sw${on ? ' on' : ''}" role="switch" aria-checked="${on}" aria-label="${esc(n)}" data-a="pastsw" data-k="${c}"><i></i></button></div>`;
     })
     .join('')}</div>`;
  } else if (k === 'dispo') {
    const d = P.disp || 'auto';
    const big = layout() !== 'phone';
    h = `<div class="card2 psets">${prefBlock(
      'Type d’affichage',
      prefSegm('disp', DISP, d),
      d === 'auto'
        ? `Automatique : affichage ${DISPFR[autoLayout()]} pour cet écran de ${innerWidth} px de large.`
        : `Affichage ${DISPFR[d]} imposé, quelle que soit la taille de l’écran.`
    )}
   ${
     big
       ? ''
       : prefBlock(
           'Barre de recherche',
           prefSegm(
             'sbar',
             [
               ['top', 'En haut'],
               ['bottom', 'En bas']
             ],
             P.sbar === 'bottom' ? 'bottom' : 'top'
           ),
           'Sur téléphone : En bas ancre le champ, les sous-onglets, le bouton Filtres et les filtres actifs au-dessus des onglets, à portée du pouce ; les résultats restent en haut. Vaut pour toutes les recherches de l’app.'
         )
   }
   ${prefBlock(
     'Volet Plan et outils',
     prefSegm(
       'sidePane',
       [
         ['left', 'À gauche'],
         ['right', 'À droite']
       ],
       P.sidePane || 'right'
     ),
     'Sur ordinateur, et sur tablette quand le volet est choisi, en lecture comme dans l’éditeur. Touche \\ pour le masquer ou le rouvrir.'
   )}
   ${prefBlock(
     'Outils sur tablette',
     prefSegm(
       'tabletTools',
       [
         ['auto', 'Auto'],
         ['pane', 'Volet'],
         ['bottom', 'Barre en bas']
       ],
       P.tabletTools || 'auto'
     ),
     'Auto : volet en paysage, barre du plan en bas en portrait. Barre en bas : touche la chanson pour ouvrir les outils.'
   )}
   ${prefBlock(
     'Volet d’accords',
     prefSegm(
       'cpPos',
       [
         ['auto', 'Auto'],
         ['side', 'À côté du volet'],
         ['other', 'De l’autre côté'],
         ['bottom', 'En bas']
       ],
       S.prefs.cpPos || 'auto'
     ),
     'Sur ordinateur et tablette, en mode Accords de l’éditeur : le choix d’accord s’ouvre dans un volet au lieu d’une fenêtre. Auto : à côté du volet Plan et outils, en bas sur tablette en portrait. L’épingle le garde ouvert ; son bord se tire pour l’agrandir.'
   )}
   ${
     big
       ? prefBlock(
           'Affichage des chansons',
           prefSegm(
             'flow',
             [
               ['v', 'Vertical'],
               ['h', 'Horizontal']
             ],
             P.flow === 'h' ? 'h' : 'v'
           ),
           'Horizontal : la chanson en colonnes de la hauteur de l’écran, qu’on fait défiler vers la droite. Touche C pour basculer. S’applique aussi à l’éditeur (Accords et Paroles). Sur téléphone, toujours vertical.'
         ) +
         prefBlock(
           'Position en vertical',
           prefSegm(
             'align',
             [
               ['l', 'À gauche'],
               ['c', 'Au milieu'],
               ['r', 'À droite']
             ],
             P.align || 'c'
           )
         )
       : ''
   }</div>`;
  } else if (k === 'lecture') {
    h = `<div class="card2 psets">${prefBlock(
      'Vitesse de défilement',
      prefStep('speed', 'Vitesse de défilement', 'vitesse ' + spFmt(P.speed)),
      'Vitesse de départ du défilement automatique, aussi réglable pendant la lecture. Une chanson peut retenir sa propre vitesse (bouton « Retenir pour cette chanson » dans les outils).'
    )}
   ${rpScrollBlocks(P)}
   ${prefBlock(
     'Bandeau « Reprendre » en fin de reprise',
     prefSegm(
       'rpBan',
       [
         ['1', 'Affiché'],
         ['0', 'Masqué']
       ],
       P.rpBan !== false ? '1' : '0'
     )
   )}
   ${
     P.rpBan !== false
       ? prefBlock(
           'Au dernier passage, un appui sur le bandeau',
           prefSegm(
             'rpNext',
             [
               ['1', 'Fait défiler la suite'],
               ['0', 'Ne fait rien']
             ],
             P.rpNext !== false ? '1' : '0'
           )
         )
       : ''
   }
   ${prefBlock(
     'Mettre en évidence la partie atteinte',
     prefSegm(
       'partFlash',
       [
         ['1', 'Activé'],
         ['0', 'Désactivé']
       ],
       P.partFlash !== false ? '1' : '0'
     ),
     'Après un toucher dans le plan, la partie s’éclaire brièvement de sa couleur.'
   )}
   ${stageNavBlocks(P)}
   ${prefBlock(
     'Voix secondaires (multi-voix)',
     prefSegm(
       'vx',
       [
         ['1', 'Affichées'],
         ['0', 'Masquées']
       ],
       P.vx !== '0' ? '1' : '0'
     ),
     'Harmonies, échos et chœurs écrits sous les paroles, en petit et grisé, avec le nom de la voix.'
   )}
   ${prefBlock(
     'Vidéo YouTube',
     prefSegm(
       'video',
       [
         ['embed', 'Lecteur intégré'],
         ['app', 'App YouTube']
       ],
       P.video
     )
   )}</div>`;
  } else if (k === 'sons') {
    h = `<div class="card2 psets">${prefBlock('Timbre des partitions et accords', prefSegm('timbre', TIMBRES, P.timbre || 'doux'))}
   ${prefBlock(
     'Métronome (clic)',
     prefSegm(
       'click',
       [
         ['1', 'Activé'],
         ['0', 'Coupé']
       ],
       P.click ? '1' : '0'
     )
   )}</div>`;
  } else if (k === 'apropos') {
    h = `<div class="card2"><h2>Partager l'app</h2><p class="sm">Envoie ce lien à tes amis : ils installent l'app sur leur téléphone, leur tablette ou leur ordinateur et ont leur propre Mélod’Book. Pour leur envoyer une chanson, utilise « Partager la chanson » dans ses options.</p><div class="url">${esc(url)}</div><div class="row"><button class="btn acc" data-a="shareapp">${ic('share')}Partager le lien</button><button class="btn" data-a="copyapp">${ic('copy')}Copier</button></div></div>
  <div class="card2"><h2>Recharger l’app</h2><p class="sm">Utile après une mise à jour. Tes chansons ouvertes en onglets sont conservées.</p><button class="btn w" style="margin-top:10px" data-a="reload">${ic('refresh')}Recharger l’app</button></div>
  ${techHTML()}
  ${plusFootHTML()}`;
  }
  $('#v-mset').innerHTML =
    `<button class="btn back" data-a="goback">${ic('back')}${k === 'pastilles' ? (S.pastFrom === 'search' ? 'Recherche' : 'Apparence') : k === 'polices' || k === 'couleurs' ? 'Apparence' : k === 'tags' ? TG_BACK[S.tgFrom] || 'Retour' : 'Plus'}</button><h1>${sec[1]}</h1>${h}`;
  if (k === 'appar' || k === 'couleurs') swatFade();
  if (k === 'sauve') {
    // rendu après l’attente : on remet la position gardée (specs 4.3, 1), une seule fois
    moreRestore();
    S.moreRestore = null;
    stoLoad(); // mesure l'espace utilisé après l'affichage
  }
}
