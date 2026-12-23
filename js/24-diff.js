/* ---------- comparateur « comme git » ----------
   Un seul composant pour comparer deux versions d'une chanson : historique des versions, sauvegardes,
   et plus tard versions perso/groupe et synchro en lot.
     - moteur : diff ligne par ligne sur le texte de la chanson (format du mode Texte, comme la fusion),
       puis mot par mot à l'intérieur des lignes changées ; les champs (titre, tonalité…) un par un ;
     - affichage : texte rendu en musique (accords au-dessus des paroles) ou texte brut ;
       téléphone : vue unifiée, passages identiques repliés, barre ↑ ↓ en bas ;
       ordinateur et tablette : deux colonnes alignées, mini-carte des changements dans la marge.
   API :
     diffModal({ title, a, b, la, lb, back, actions })   compare deux chansons
     diffBatch({ title, items, la, lb, actions })        liste de chansons (maître-détail)
     songDiff(a, b) / diffCount(a, b)                    moteur seul */

/* ---------- moteur ---------- */
/* morceaux d'une ligne : accords [X], mots, espaces, ponctuation */
const dfTok = l => String(l).match(/\[[^\]]*\]|\s+|[\p{L}\p{N}'’]+|[^\s[\p{L}\p{N}]/gu) || [];
const dfWs = t => /^\s+$/.test(t);
/* diff mot par mot entre deux lignes : [{ t, c }] pour chaque côté (c = changé) */
function diffWords(a, b) {
  const A = dfTok(a),
    B = dfTok(b),
    ca = A.map(() => false),
    cb = B.map(() => false);
  for (const h of lcsHunks(A, B)) {
    for (let i = h.oS; i < h.oS + h.oL; i++) ca[i] = !dfWs(A[i]);
    for (let j = h.sS; j < h.sS + h.sL; j++) cb[j] = !dfWs(B[j]);
  }
  return { a: A.map((t, i) => ({ t, c: ca[i] })), b: B.map((t, j) => ({ t, c: cb[j] })) };
}
/* ressemblance de deux lignes (0 à 1), sur les morceaux qui ne sont pas des espaces */
function dfSim(a, b) {
  const A = dfTok(a).filter(t => !dfWs(t)),
    B = dfTok(b).filter(t => !dfWs(t));
  if (!A.length && !B.length) return 1;
  if (!A.length || !B.length) return 0;
  let n = A.length;
  for (const h of lcsHunks(A, B)) n -= h.oL;
  return (2 * n) / (A.length + B.length);
}
/* dans un passage changé, associe les lignes retirées et ajoutées qui se ressemblent (alignement) */
function dfPair(R, D) {
  const n = R.length,
    m = D.length,
    out = [];
  if (n === 1 && m === 1) return [{ a: R[0], b: D[0] }]; // une ligne remplacée par une autre : modifiée
  if (!n || !m || n * m > 2500) {
    const k = n * m > 2500 ? Math.min(n, m) : 0;
    for (let i = 0; i < Math.max(n, m); i++)
      if (i < k) out.push({ a: R[i], b: D[i] });
      else {
        if (i < n) out.push({ a: R[i], b: null });
        if (i < m) out.push({ a: null, b: D[i] });
      }
    return out;
  }
  const sim = R.map(x => D.map(y => dfSim(x, y))),
    T = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      T[i][j] = Math.max(T[i + 1][j], T[i][j + 1], sim[i][j] >= 0.4 ? T[i + 1][j + 1] + sim[i][j] : 0);
  let i = 0,
    j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && sim[i][j] >= 0.4 && T[i][j] === T[i + 1][j + 1] + sim[i][j]) {
      out.push({ a: R[i++], b: D[j++] });
    } else if (i < n && (j >= m || T[i][j] === T[i + 1][j])) out.push({ a: R[i++], b: null });
    else out.push({ a: null, b: D[j++] });
  }
  return out;
}
/* sorte de chaque ligne du texte, pour l'affichage en musique */
function dfKinds(L) {
  let abc = false,
    tab = false;
  return L.map(l => {
    const t = l.trim();
    if (abc) {
      if (/^\{\s*(eoa|end_of_abc)\s*\}$/i.test(t)) abc = false;
      return abc ? 'abc' : 'd';
    }
    if (tab) {
      if (/^\{\s*(eot|end_of_tab)\s*\}$/i.test(t)) tab = false;
      return tab ? 'abc' : 'd';
    }
    if (/^\{\s*(soa|start_of_abc)\b/i.test(t)) return ((abc = true), 'd');
    if (/^\{\s*(sot|start_of_tab)\s*\}$/i.test(t)) return ((tab = true), 'd');
    if (!t) return 'gap';
    if (/^##\s/.test(t)) return 'h';
    if (/^\{.*\}$/.test(t)) return 'd';
    if (/^>/.test(t)) return 'cmt';
    if (/^%%/.test(t)) return 'note';
    if (isBarsText(t)) return 'bars';
    return 'lyr';
  });
}
/* valeur d'un champ, lisible */
function dfVal(f, v) {
  if (v == null || v === '' || (v === 0 && f !== 'sig')) return '—';
  if (f === 'sig') return (v || 4) + '/4';
  if (f === 'bpm') return v + ' bpm';
  if (f === 'srcType') return SRC_LBL[v] || String(v);
  if (f === 'lg') return lgDesc(v);
  const s = String(v).replace(/\s+/g, ' ');
  return s.length > 60 ? s.slice(0, 58) + '…' : s;
}
/* différences entre deux chansons :
   { fields: [{ f, label, a, b }], blocks: [{ eq: [[ia, ib]] } | { ch: [{ a: ia|null, b: ib|null }] }],
     A, B (lignes), KA, KB (sortes), n (nombre de passages différents) } */
function songDiff(a, b) {
  const fields = [];
  for (const f of Object.keys(MFIELDS)) {
    const va = a[f],
      vb = b[f];
    if (f === 'sig' ? (va || 4) !== (vb || 4) : !jeq(va || null, vb || null))
      fields.push({ f, label: MFIELDS[f], a: dfVal(f, va), b: dfVal(f, vb) });
  }
  const trim = L => {
    while (L.length && !L[0].trim()) L.shift();
    while (L.length && !L[L.length - 1].trim()) L.pop();
    return L;
  };
  const A = trim(songBody(a)),
    B = trim(songBody(b)),
    blocks = [];
  let i = 0,
    j = 0;
  const eq = (ei, ej) => {
    const r = [];
    while (i < ei) r.push([i++, j++]);
    if (r.length) blocks.push({ eq: r });
    j = ej;
  };
  for (const h of lcsHunks(A, B)) {
    eq(h.oS, h.sS);
    const R = [],
      D = [];
    for (let k = 0; k < h.oL; k++) R.push(h.oS + k);
    for (let k = 0; k < h.sL; k++) D.push(h.sS + k);
    const pr = dfPair(
      R.map(x => A[x]),
      D.map(y => B[y])
    );
    let ri = 0,
      di = 0;
    blocks.push({
      ch: pr.map(p => ({ a: p.a === null ? null : R[ri++], b: p.b === null ? null : D[di++] }))
    });
    i = h.oS + h.oL;
    j = h.sS + h.sL;
  }
  eq(A.length, B.length);
  return { fields, blocks, A, B, KA: dfKinds(A), KB: dfKinds(B), n: blocks.filter(x => x.ch).length };
}
/* nombre de passages différents (champs compris), pour les listes de chansons */
function diffCount(a, b) {
  const d = songDiff(a, b);
  return d.n + d.fields.length;
}

/* ---------- rendu d'une ligne ---------- */
const dfMk = (k, h) => (k ? `<mark class="dfw">${h}</mark>` : h);
function dfTokHTML(toks) {
  return toks.map(x => dfMk(x.c, esc(x.t))).join('');
}
/* enlève un préfixe de n caractères (« ## », « > », « %% ») */
function dfDrop(toks, n) {
  const r = toks.slice();
  while (n > 0 && r.length) {
    const t = r.shift();
    if (t.t.length > n) r.unshift({ t: t.t.slice(n), c: t.c });
    n -= t.t.length;
  }
  return r;
}
/* paroles avec accords au-dessus, comme unitsHTML, avec les mots et accords changés marqués */
function dfLyrHTML(toks) {
  if (!toks.some(x => /^\[/.test(x.t))) return `<div class="ly">${dfTokHTML(toks) || '&#8203;'}</div>`;
  const units = [];
  let u = null;
  for (const x of toks) {
    if (/^\[/.test(x.t)) {
      u = { c: x, p: [] };
      units.push(u);
    } else {
      if (!u || (!dfWs(x.t) && u.p.length && dfWs(u.p[u.p.length - 1].t))) {
        u = { c: null, p: [] };
        units.push(u);
      }
      u.p.push(x);
    }
  }
  return `<div class="cl">${units
    .map(
      v =>
        `<span class="u">${v.c ? `<b class="${v.c.c ? 'dfc' : ''}">${esc(v.c.t.slice(1, -1)) || '&#8203;'}</b>` : ''}<span>${dfTokHTML(v.p) || '&#8203;'}</span></span>`
    )
    .join('')}</div>`;
}
function dfLineHTML(line, kind, toks, raw) {
  toks = toks || dfTok(line).map(t => ({ t, c: false }));
  if (raw) return `<div class="dfraw">${dfTokHTML(toks) || '&#8203;'}</div>`;
  const pre = (line.match(/^\s*(##\s*|>\s?|%%\s?)/) || [''])[0].length;
  switch (kind) {
    case 'gap':
      return '<div class="gap"></div>';
    case 'h':
      return `<div class="dfh">${dfTokHTML(dfDrop(toks, pre))}</div>`;
    case 'cmt':
      return `<div class="cmt">${dfTokHTML(dfDrop(toks, pre))}</div>`;
    case 'note':
      return `<div class="lnn">${dfTokHTML(dfDrop(toks, pre))}</div>`;
    case 'lyr':
      return dfLyrHTML(toks);
    case 'bars':
      return `<div class="dfraw dfbars">${dfTokHTML(toks)}</div>`;
    default:
      return `<div class="dfraw dfd">${dfTokHTML(toks)}</div>`;
  }
}
/* lignes brutes marquées (écran de fusion) : { a: html, b: html } */
function dfMarkLines(A, B) {
  const ra = [],
    rb = [];
  const pr = dfPair(A, B);
  for (const p of pr) {
    const w = p.a !== null && p.b !== null ? diffWords(p.a, p.b) : null;
    if (p.a !== null) ra.push(w ? dfTokHTML(w.a) : `<mark class="dfw">${esc(p.a)}</mark>`);
    if (p.b !== null) rb.push(w ? dfTokHTML(w.b) : `<mark class="dfw">${esc(p.b)}</mark>`);
  }
  return { a: ra.join('\n'), b: rb.join('\n') };
}

/* ---------- vue d'une comparaison ---------- */
const DF_CTX = 2; // lignes identiques gardées autour d'un changement
/* corps de la comparaison (HTML) ; o : { raw, wide, open: Set des passages repliés ouverts } */
function diffBodyHTML(d, o) {
  const { A, B, KA, KB } = d,
    raw = o.raw,
    wide = o.wide;
  const cell = (side, idx, toks, cls) =>
    idx === null
      ? `<div class="dfx nil"></div>`
      : `<div class="dfx ${cls}">${dfLineHTML(side === 'a' ? A[idx] : B[idx], (side === 'a' ? KA : KB)[idx], toks, raw)}</div>`;
  const eqRow = ([ia, ib]) =>
    wide
      ? `<div class="dfr">${cell('a', ia, null, '')}${cell('b', ib, null, '')}</div>`
      : `<div class="dfr">${cell('b', ib, null, '')}</div>`;
  let h = '',
    nch = 0;
  d.blocks.forEach((bl, bi) => {
    if (bl.eq) {
      const L = bl.eq,
        first = bi === 0,
        last = bi === d.blocks.length - 1,
        head = first ? 0 : DF_CTX,
        tail = last ? 0 : DF_CTX;
      if (o.open.has(bi) || L.length <= head + tail + 2 || !d.n) {
        h += L.map(eqRow).join('');
        return;
      }
      h += L.slice(0, head).map(eqRow).join('');
      const k = L.length - head - tail;
      h += `<button class="dffold" data-a="dfunfold" data-b="${bi}">${ic('more')}${k} ligne${k > 1 ? 's' : ''} identique${k > 1 ? 's' : ''}</button>`;
      h += L.slice(L.length - tail)
        .map(eqRow)
        .join('');
      return;
    }
    const rows = bl.ch.map(p => {
      const w = p.a !== null && p.b !== null ? diffWords(A[p.a], B[p.b]) : null;
      return { ...p, ta: w ? w.a : null, tb: w ? w.b : null };
    });
    let inner = '';
    if (wide)
      inner = rows
        .map(r => `<div class="dfr">${cell('a', r.a, r.ta, 'del')}${cell('b', r.b, r.tb, 'add')}</div>`)
        .join('');
    else
      inner =
        rows
          .filter(r => r.a !== null)
          .map(r => `<div class="dfr">${cell('a', r.a, r.ta, 'del')}</div>`)
          .join('') +
        rows
          .filter(r => r.b !== null)
          .map(r => `<div class="dfr">${cell('b', r.b, r.tb, 'add')}</div>`)
          .join('');
    h += `<div class="dfch" id="dfc-${nch++}">${inner}</div>`;
  });
  return h;
}
function dfFieldsHTML(d) {
  return d.fields.length
    ? `<div class="dffl">${d.fields.map(f => `<span class="dff"><b>${esc(f.label)} :</b> <s>${esc(f.a)}</s> → <ins>${esc(f.b)}</ins></span>`).join('')}</div>`
    : '';
}

/* ---------- fenêtre de comparaison ---------- */
/* opts : { title, a, b, la, lb, back(), actions: [{ label, cls, fn }], into?, tog? }
   into : élément où dessiner la page (mode administration : le retour est dans le bandeau) ; sans lui, la page #v-cmp
   (cmpOpen, ci-dessous) avec le retour en en-tête, libellé backLbl (sinon « Retour »)
   tog : { cur, items: [{ k, label, off? }], note?, fn(k) } bascule en haut (« La source aujourd'hui | La version dont il est parti ») */
function diffModal(opts) {
  S.df = { one: opts, open: new Set(), cur: -1, into: opts.into || cmpOpen(opts.backLbl), cmp: !opts.into };
  rDiff();
}
/* hôte du comparateur : l'élément donné par l'option into (une page, specs 5.11 § 4.2) ou la fenêtre #modal */
const dfHost = () => (S.df && S.df.into) || $('#modal');
const dfSel = q => dfHost().querySelector(q);
const dfOn = () => !!S.df && !!dfHost() && !!dfSel('.dfpane');
/* opts : { title, backLbl?, into?, help?, items: [{ id, title, sub, a, b }], la, lb, actions: [{ label, cls, fn(ids) }] }
   help : page du guide ouverte par le bouton « ? » de l'en-tête (js/30-aide.js) */
function diffBatch(opts) {
  S.df = { batch: opts, act: wide() ? 0 : -1, sel: new Set(), open: new Set(), cur: -1, into: opts.into || cmpOpen(opts.backLbl), cmp: !opts.into };
  rDiff();
}
const dfRaw = () => !!S.prefs.dfRaw;
function dfCurOpts() {
  const g = S.df;
  if (g.one) return g.one;
  const it = g.batch.items[g.act];
  return it && { title: it.title, a: it.a, b: it.b, la: g.batch.la, lb: g.batch.lb };
}
/* volet de comparaison (en-tête, champs, corps, mini-carte, barre ↑ ↓) */
function dfTogHTML(t) {
  return t && t.items
    ? `<div class="dftogs" role="group">${t.items.map(x => `<button class="btn${x.k === t.cur ? ' on' : ''}" data-a="dftog" data-k="${esc(x.k)}" aria-pressed="${x.k === t.cur}"${x.off ? ' disabled' : ''}>${esc(x.label)}</button>`).join('')}</div>${t.note ? `<p class="sm dftogn">${esc(t.note)}</p>` : ''}`
    : '';
}
const cmpBackHTML = () => `<button class="btn back" data-a="cmpback">${ic('back')}${esc((S.cmp && S.cmp.lbl) || 'Retour')}</button>`;
function dfPaneHTML(o, d, sub) {
  const W = wide();
  return `${dfTogHTML(o.tog)}<div class="dfhd">${sub.cmp ? cmpBackHTML() : sub.back ? `<button class="btn back" data-a="${sub.back}">${ic('back')}${esc(sub.backLbl)}</button>` : ''}<div class="dft"><h2>${esc(o.title || '')}</h2><p class="sm">${d.n || d.fields.length ? `${plural(d.n, 'passage')} différent${d.n > 1 ? 's' : ''}${d.fields.length ? ' · ' + plural(d.fields.length, 'champ') : ''}` : 'Aucune différence'}</p></div>
    <button class="btn dftg${dfRaw() ? ' on' : ''}" data-a="dfraw" aria-pressed="${dfRaw()}">Texte brut</button>${sub.close ? `<button class="btn ico" data-a="mclose" aria-label="Fermer">${ic('x')}</button>` : ''}</div>
    ${dfFieldsHTML(d)}
    ${W ? `<div class="dfcols"><span class="del">${esc(o.la)}</span><span class="add">${esc(o.lb)}</span></div>` : `<div class="dfleg"><span class="del">${esc(o.la)}</span><span class="add">${esc(o.lb)}</span></div>`}
    <div class="dfbody"><div class="dfsc${W ? ' w' : ''}">${d.n ? diffBodyHTML(d, { raw: dfRaw(), wide: W, open: S.df.open }) : `<p class="sm dfsame">${d.fields.length ? 'Le texte de la chanson est identique.' : 'Les deux versions sont identiques.'}</p>`}</div>${W && d.n ? '<div class="dfmap" aria-hidden="true"></div>' : ''}</div>
    ${d.n ? `<div class="dfnav"><button class="btn ico" data-a="dfgo" data-d="-1" aria-label="Changement précédent (K)">${ic('up')}</button><span class="dfpos">${S.df.cur >= 0 ? S.df.cur + 1 : '–'} / ${d.n}</span><button class="btn ico" data-a="dfgo" data-d="1" aria-label="Changement suivant (J)">${ic('down')}</button></div>` : ''}`;
}
function dfActsHTML(acts, cnt) {
  return acts && acts.length
    ? `<div class="dfact">${acts.map((x, i) => `<button class="btn ${x.cls || ''}" data-a="dfact" data-i="${i}"${cnt === 0 ? ' disabled' : ''}>${esc(x.label)}${cnt ? ' (' + cnt + ')' : ''}</button>`).join('')}</div>`
    : '';
}
function rDiff() {
  const g = S.df;
  if (!g) return;
  const sc0 = dfHost() && dfSel('.dfsc'),
    y = sc0 ? sc0.scrollTop : 0,
    keep = !!sc0 && g.keep;
  g.keep = false;
  const W = wide();
  let h;
  if (g.one) {
    const d = (g.d = g.d || songDiff(g.one.a, g.one.b));
    h = `<div class="dfpane">${dfPaneHTML(g.one, d, { back: g.one.back && !g.into ? 'dfback' : '', backLbl: 'Retour', close: !g.into, cmp: g.cmp })}${dfActsHTML(g.one.actions)}</div>`;
  } else {
    const B = g.batch,
      sel = B.actions && B.actions.length;
    B.items.forEach(it => {
      if (it.n == null) it.n = diffCount(it.a, it.b);
    });
    const list = `<div class="dflist">${
      sel
        ? `<label class="dfall"><input type="checkbox" data-a="dfckall"${g.sel.size === B.items.length && B.items.length ? ' checked' : ''}> Tout sélectionner</label>`
        : ''
    }${B.items
      .map(
        (it, i) =>
          `<div class="dfit${i === g.act ? ' on' : ''}">${sel ? `<input type="checkbox" data-a="dfck" data-i="${i}" aria-label="Choisir ${esc(it.title)}"${g.sel.has(it.id) ? ' checked' : ''}>` : ''}<button class="o" data-a="dfopen" data-i="${i}"><span class="t1">${esc(it.title)}</span><span class="a1">${esc(it.sub ? it.sub + ' · ' : '')}${it.n ? plural(it.n, 'différence') : 'identiques'}</span></button>${W ? '' : ic('right')}</div>`
      )
      .join('')}</div>`;
    const o = dfCurOpts();
    if (o && !g.d) g.d = songDiff(o.a, o.b);
    if (W)
      h = `<div class="dfmd"><div class="dfside"><div class="dfhd">${g.cmp ? cmpBackHTML() : ''}<div class="dft"><h2>${esc(B.title)}${B.help ? aideBtn(B.help, B.title) : ''}</h2><p class="sm">${plural(B.items.length, 'chanson')} · ↑ ↓ chanson, J K changement</p></div></div>${list}${dfActsHTML(B.actions, sel ? g.sel.size : undefined)}</div><div class="dfpane">${o ? dfPaneHTML(o, g.d, { close: !g.into }) : '<p class="sm">Aucune chanson.</p>'}</div></div>`;
    else if (o)
      h = `<div class="dfpane">${dfPaneHTML(o, g.d, { back: 'dflist', backLbl: 'Liste', close: false })}</div>`;
    else
      h = `<div class="dfpane"><div class="dfhd">${g.cmp ? cmpBackHTML() : ''}<div class="dft"><h2>${esc(B.title)}${B.help ? aideBtn(B.help, B.title) : ''}</h2><p class="sm">${plural(B.items.length, 'chanson')}</p></div>${g.into ? '' : `<button class="btn ico" data-a="mclose" aria-label="Fermer">${ic('x')}</button>`}</div>${list}${dfActsHTML(B.actions, sel ? g.sel.size : undefined)}</div>`;
  }
  if (g.into) {
    g.into.className = 'dfpage';
    g.into.innerHTML = h;
  } else {
    modal(h);
    $('#modal').classList.add('dfwrap');
    $('#modal .card').classList.add('dfcard');
  }
  const sc = dfSel('.dfsc');
  if (sc && keep) sc.scrollTop = y;
  dfMap();
}
/* ---------- page de comparaison et de fusion (specs 5.11, § 4.2) ----------
   #v-cmp : une vue par-dessus l'onglet courant (ajoutée ici, au premier besoin) qui cache la vue d'origine sans en changer
   (S.view reste l'origine, la barre d'onglets reste visible). Elle accueille le comparateur et l'écran de fusion
   (diffModal, diffBatch, mergeModal) quand l'appelant ne donne pas d'élément into (mode administration : sa page à lui).
   S.cmp = { v: vue d'origine, y: son défilement, lbl: libellé du retour }. Retour : bouton de l'en-tête, retour du
   navigateur ou du téléphone, Échap ; changer d'onglet ferme la page (avec une question si des choix de fusion sont faits). */
function cmpOpen(lbl) {
  let sec = $('#v-cmp');
  if (!sec) {
    sec = document.createElement('section');
    sec.id = 'v-cmp';
    sec.className = 'view';
    sec.hidden = true;
    sec.innerHTML = '<div id="cmpbody"></div>';
    $('main').appendChild(sec);
  }
  if (!S.cmp) {
    // rouverte aussitôt après sa fermeture (une action ouvre une autre page) : on garde la position de la vue d'origine
    const k = S.cmpY && S.cmpY.v === S.view ? S.cmpY : null;
    S.cmp = { v: S.view, y: k ? k.y : window.scrollY, lbl: 'Retour' };
    S.cmpY = null;
    // une fenêtre ouverte (proposition, copier…) passe derrière la page : on la cache sans passer par closeModal,
    // qui fermerait aussi la page ; le retour (option back) la rouvre
    const m = $('#modal');
    if (m && !m.hidden) {
      if (m.querySelector('.fsp') && typeof fsEnd === 'function') fsEnd();
      m.hidden = true;
      m.innerHTML = '';
    }
    $$('.view').forEach(e => (e.hidden = e.id !== 'v-cmp'));
    document.body.classList.add('cmp');
  }
  S.cmp.lbl = lbl || 'Retour';
  window.scrollTo(0, 0);
  return $('#cmpbody');
}
/* ferme la page sans rien faire d'autre ; la vue d'origine reprend sa place et son défilement */
function cmpClose() {
  const g = S.cmp;
  if (!g) return;
  S.cmp = S.df = S.mg = null;
  const b = $('#cmpbody');
  b.textContent = '';
  b.className = '';
  document.body.classList.remove('cmp');
  $$('.view').forEach(e => (e.hidden = e.id !== 'v-' + g.v));
  S.cmpY = { v: g.v, y: g.y };
  window.scrollTo(0, g.y);
  setTimeout(() => {
    if (!S.cmp && S.cmpY) window.scrollTo(0, S.cmpY.y);
    S.cmpY = null;
  }, 0);
}
/* quitter la page par un geste de l'utilisateur : des choix de fusion déjà faits demandent confirmation */
function cmpGuard(fn) {
  if (!S.cmp) return false;
  if (S.mg && S.mg.opts.cmp && Object.keys(S.mg.ch).length) {
    ask('Quitter la fusion ? Les choix déjà faits ne seront pas gardés.', 'Quitter', () => {
      cmpClose();
      fn();
    });
    return true;
  }
  cmpClose();
  return false;
}
/* retour : à l'écran d'origine, ou à la fenêtre qui avait ouvert la page (option back de l'appelant) */
function cmpBack() {
  if (!S.cmp) return;
  if (S.cmp.lgb) return S.cmp.lgb(); // page « Ajouter une langue » (js/39-langues.js)
  const f = (S.df && S.df.one && S.df.one.back) || (S.mg && S.mg.opts.back);
  if (!cmpGuard(() => f && f()) && f) f();
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && S.cmp && $('#modal').hidden && !e.defaultPrevented) {
    e.preventDefault();
    cmpBack();
  }
});
/* mini-carte : un repère par changement, à sa hauteur dans le texte */
function dfMap() {
  const mp = dfHost() && dfSel('.dfmap'),
    sc = dfHost() && dfSel('.dfsc');
  if (!mp || !sc) return;
  requestAnimationFrame(() => {
    if (!S.df || !mp.isConnected) return;
    const H = sc.scrollHeight || 1,
      top = sc.getBoundingClientRect().top - sc.scrollTop;
    mp.innerHTML = [...sc.querySelectorAll('.dfch')]
      .map((el, i) => {
        const r = el.getBoundingClientRect(),
          y0 = ((r.top - top) / H) * 100,
          hh = Math.max(0.8, (r.height / H) * 100),
          k = el.querySelector('.dfx.del:not(.nil)')
            ? el.querySelector('.dfx.add:not(.nil)')
              ? 'mod'
              : 'del'
            : 'add';
        return `<button class="dfmk ${k}${i === S.df.cur ? ' on' : ''}" style="top:${y0.toFixed(2)}%;height:${hh.toFixed(2)}%" data-a="dfgoto" data-i="${i}" tabindex="-1" aria-label="Changement ${i + 1}"></button>`;
      })
      .join('');
  });
}
function dfGoto(i) {
  const g = S.df,
    sc = dfSel('.dfsc'),
    n = g && g.d ? g.d.n : 0;
  if (!sc || !n) return;
  g.cur = (i + n) % n;
  const el = $('#dfc-' + g.cur);
  dfHost().querySelectorAll('.dfch.on').forEach(e => e.classList.remove('on'));
  if (el) {
    el.classList.add('on');
    sc.scrollTop += el.getBoundingClientRect().top - sc.getBoundingClientRect().top - sc.clientHeight / 4;
  }
  const p = dfSel('.dfpos');
  if (p) p.textContent = g.cur + 1 + ' / ' + n;
  dfHost().querySelectorAll('.dfmk').forEach((m, k) => m.classList.toggle('on', k === g.cur));
}
function dfSelect(i) {
  const g = S.df;
  if (!g || !g.batch) return;
  const n = g.batch.items.length;
  if (!n) return;
  g.act = clamp(i, 0, n - 1);
  g.d = null;
  g.cur = -1;
  g.open = new Set();
  rDiff();
  const it = dfSel('.dfit.on');
  if (it) it.scrollIntoView({ block: 'nearest' });
}
Object.assign(A, {
  cmpback: () => cmpBack(),
  dfraw: () => {
    S.prefs.dfRaw = !dfRaw();
    savePrefs();
    S.df.keep = true;
    rDiff();
  },
  dfunfold: b => {
    S.df.open.add(+b.dataset.b);
    S.df.keep = true;
    rDiff();
  },
  dfgo: b => dfGoto(S.df.cur < 0 && +b.dataset.d < 0 ? -1 : S.df.cur + +b.dataset.d),
  dfgoto: b => dfGoto(+b.dataset.i),
  dfback: () => {
    const f = S.df && S.df.one && S.df.one.back;
    closeModal();
    S.df = null;
    if (f) f();
  },
  dflist: () => {
    S.df.act = -1;
    S.df.d = null;
    rDiff();
  },
  dfopen: b => dfSelect(+b.dataset.i),
  dftog: b => {
    const t = S.df && S.df.one && S.df.one.tog;
    if (t && t.fn && b.dataset.k !== t.cur) t.fn(b.dataset.k);
  },
  dfck: b => {
    const it = S.df.batch.items[+b.dataset.i];
    if (b.checked) S.df.sel.add(it.id);
    else S.df.sel.delete(it.id);
    S.df.keep = true;
    rDiff();
  },
  dfckall: b => {
    S.df.sel = new Set(b.checked ? S.df.batch.items.map(x => x.id) : []);
    S.df.keep = true;
    rDiff();
  },
  dfact: async b => {
    const g = S.df,
      x = (g.one || g.batch).actions[+b.dataset.i];
    if (!x) return;
    if (g.one) await x.fn();
    else await x.fn([...g.sel]);
  }
});
/* clavier : J / K changement suivant / précédent ; ↑ ↓ chanson suivante / précédente (liste) */
document.addEventListener('keydown', e => {
  if (!dfOn() || e.ctrlKey || e.metaKey || e.altKey || editable(e.target)) return;
  const k = e.key.toLowerCase();
  if (k === 'j' || k === 'k') {
    e.preventDefault();
    dfGoto(k === 'j' ? S.df.cur + 1 : S.df.cur < 0 ? -1 : S.df.cur - 1);
  } else if (S.df.batch && wide() && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    e.preventDefault();
    dfSelect(S.df.act + (e.key === 'ArrowDown' ? 1 : -1));
  }
});
let dfRz = 0;
addEventListener('resize', () => {
  clearTimeout(dfRz);
  dfRz = setTimeout(() => {
    if (dfOn()) {
      S.df.keep = true;
      rDiff();
    }
  }, 150);
});

/* ---------- historique des versions : comparer ---------- */
/* version → { snap, at, lbl } ; k = 'l:vid' (sur l'appareil) ou 'o:i' (en ligne) */
/* la date est celle de la ligne de la liste (la plus ancienne quand local et en ligne sont fusionnés) */
const dfVerAt = (k, at) => ((S.vrows || []).find(r => r.k === k) || { at }).at;
function dfVer(k) {
  if (k === 'cur') return { snap: cur(), at: (cur() || {}).updated, lbl: 'Actuelle' };
  if (k[0] === 'l') {
    const v = (S.vlist || []).find(x => x.vid === k.slice(2)),
      at = v && dfVerAt(k, v.at);
    return v && { snap: v.snap, at, lbl: dateLong(at), act: { a: 'vrest', id: v.vid } };
  }
  const i = +k.slice(2),
    v = (S.vonl || [])[i];
  if (!v) return null;
  let snap = null;
  try {
    snap = JSON.parse(v.j);
  } catch (e) {}
  snap = snap && normalizeSong(snap);
  return snap && { snap, at: v.u, lbl: dateLong(v.u) + ' (en ligne)', act: { a: 'vrestc', i } };
}
function verDiff(k1, k2) {
  let x = dfVer(k1),
    y = dfVer(k2);
  if (!x || !y) return toast('Version introuvable');
  if (k2 !== 'cur' && (x.at || 0) > (y.at || 0)) [x, y] = [y, x];
  const s = cur(),
    old = x.act;
  diffModal({
    title: s.title,
    a: x.snap,
    b: y.snap,
    la: x.lbl,
    lb: y.lbl,
    back: versionsModal,
    backLbl: 'Versions',
    actions:
      k2 === 'cur' && old
        ? [
            {
              label: 'Restaurer cette version',
              cls: 'acc',
              fn: () => A[old.a]({ dataset: old.a === 'vrest' ? { id: old.id } : { i: String(old.i) } })
            }
          ]
        : []
  });
}
Object.assign(A, {
  vcmp: b => verDiff(b.dataset.k, 'cur'),
  vck: () => {
    const on = $$('#modal .vck:checked'),
      bt = $('#modal [data-a="vcmp2"]');
    if (bt) {
      bt.disabled = on.length !== 2;
      bt.textContent =
        on.length === 2
          ? 'Comparer les 2 versions cochées'
          : `Coche 2 versions pour les comparer (${on.length}/2)`;
    }
  },
  vcmp2: () => {
    const on = $$('#modal .vck:checked').map(x => x.dataset.k);
    if (on.length === 2) verDiff(on[0], on[1]);
  }
});

/* ---------- sauvegardes : voir les différences d'une catégorie ---------- */
function bkCmp(k) {
  const sel = (S.bk || [])[S.bkSel],
    arr = sel && sel.diff && sel.diff[k];
  if (!arr || !arr.length) return;
  diffBatch({
    backLbl: 'Sauvegardes',
    title: k === 'newerBk' ? 'Plus récentes dans la sauvegarde' : 'Modifiées depuis dans l’app',
    la: 'Dans l’app',
    lb: 'Dans la sauvegarde',
    items: arr.map(x => ({
      id: x.a.id,
      title: x.a.title || x.s.title,
      sub: x.a.artist || '',
      a: x.a,
      b: normalizeSong({ ...x.s })
    }))
  });
}
A.bkcmp = b => bkCmp(b.dataset.c);
