/* ---------- fusion « comme git » ----------
   Quand une chanson a été modifiée à deux endroits depuis une même version de départ (la « base »),
   on fusionne comme git :
     - les champs (titre, artiste, tonalité…) un par un ;
     - le contenu, ligne par ligne, sur le texte de la chanson (format du mode Texte) : les changements
       qui ne se touchent pas sont gardés tous les deux ; ceux qui se chevauchent sont des « conflits ».
   Pour chaque conflit, l'utilisateur choisit l'une des versions (ou les deux, pour du texte).
   Le texte plutôt que les identifiants : le mode Texte de l'éditeur recrée les lignes, leurs identifiants
   ne sont donc pas stables, alors que leur texte l'est. */

/* différences entre o et x (tableaux de lignes) : morceaux remplacés, d'après la plus longue sous-suite commune */
function lcsHunks(o, x) {
  const n = o.length,
    m = x.length,
    T = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      T[i][j] = o[i] === x[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
  const hunks = [];
  let i = 0,
    j = 0,
    hs = null;
  const flush = () => {
    if (hs) hunks.push({ oS: hs.i, oL: i - hs.i, sS: hs.j, sL: j - hs.j });
    hs = null;
  };
  while (i < n || j < m) {
    if (i < n && j < m && o[i] === x[j]) {
      flush();
      i++;
      j++;
    } else {
      if (!hs) hs = { i, j };
      if (j < m && (i >= n || T[i][j + 1] >= T[i + 1][j])) j++;
      else i++;
    }
  }
  flush();
  return hunks;
}
/* fusion à trois de tableaux de lignes : [{ ok: [...] } | { cf: { o, a, b } }].
   all : un changement de b seul devient aussi un choix (récupérer des éléments, choisir des passages, AD3) */
function merge3Lines(o, a, b, all) {
  const H = [
    ...lcsHunks(o, a).map(h => ({ ...h, s: 'a' })),
    ...lcsHunks(o, b).map(h => ({ ...h, s: 'b' }))
  ].sort((x, y) => x.oS - y.oS || (x.s < y.s ? -1 : 1));
  const src = { a, b },
    out = [];
  const side = (s, hs, st, en) => {
    const r = [];
    let p = st;
    for (const h of hs.filter(x => x.s === s)) {
      r.push(...o.slice(p, h.oS), ...src[s].slice(h.sS, h.sS + h.sL));
      p = h.oS + h.oL;
    }
    r.push(...o.slice(p, en));
    return r;
  };
  let pos = 0,
    i = 0;
  while (i < H.length) {
    const st = H[i].oS;
    let en = st + H[i].oL,
      j = i + 1;
    while (j < H.length && H[j].oS <= en) {
      en = Math.max(en, H[j].oS + H[j].oL);
      j++;
    }
    const g = H.slice(i, j);
    if (st > pos) out.push({ ok: o.slice(pos, st) });
    const sa = side('a', g, st, en),
      sb = side('b', g, st, en);
    if (!g.some(h => h.s === 'b')) out.push({ ok: sa });
    else if (!g.some(h => h.s === 'a'))
      out.push(all ? { cf: { o: o.slice(st, en), a: sa, b: sb } } : { ok: sb });
    else if (sa.join('\n') === sb.join('\n')) out.push({ ok: sa });
    else out.push({ cf: { o: o.slice(st, en), a: sa, b: sb } });
    pos = en;
    i = j;
  }
  if (pos < o.length) out.push({ ok: o.slice(pos) });
  return out;
}

/* champs fusionnés un par un */
const MFIELDS = {
  title: 'Titre',
  artist: 'Artiste',
  capo: 'Capo',
  bpm: 'Tempo',
  sig: 'Mesure',
  key: 'Tonalité',
  yt: 'Vidéo',
  src: 'Source',
  srcType: 'Origine',
  srcNote: 'Précision sur la source',
  notes: 'Notes',
  lg: 'Seconde langue'
};
/* valeur d'un champ en texte (comparateur, conflits) */
const mfTxt = (f, v) => (f === 'lg' ? lgDesc(v) : String(v ?? ''));
const jeq = (x, y) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null);
/* corps de la chanson au format texte, sans les métadonnées */
function songBody(s) {
  const t = toChordPro(s).split('\n'),
    i = t.indexOf('');
  return i < 0 ? [] : t.slice(i);
}
/* fusionne a et b depuis la base o (o peut manquer : tout ce qui diffère devient un conflit).
   choices : { idConflit: 'a' | 'b' | 'ab' }. Rend { song, conflicts } ; song part de a (identifiant,
   champs personnels) avec le contenu fusionné. Les conflits sans choix prennent provisoirement a.
   all : chaque changement de b (même sans changement de a au même endroit) devient un choix ; les changements de a
   seul restent gardés (specs 5.0, § 7.2 et 7.3 : rien n'est repris tout seul de la source ou de la proposition). */
function mergeSongs(o, a, b, choices = {}, all = false) {
  const conflicts = [],
    song = clone(a);
  for (const f of Object.keys(MFIELDS)) {
    const va = a[f],
      vb = b[f],
      vo = o ? o[f] : undefined;
    if (jeq(va, vb) || jeq(vb, vo)) song[f] = va;
    else if (o && jeq(va, vo) && !all) song[f] = vb;
    else {
      const id = 'f:' + f;
      conflicts.push({ id, label: MFIELDS[f], a: [mfTxt(f, va)], b: [mfTxt(f, vb)], text: false });
      song[f] = choices[id] === 'b' ? vb : va;
    }
    if (song[f] === undefined) delete song[f];
  }
  song.fl0 = o && jeq(a.fl0, o.fl0) ? b.fl0 : a.fl0;
  const A = songBody(a),
    B = songBody(b),
    O = o ? songBody(o) : [];
  if (A.join('\n') === B.join('\n')) song.parts = clone(a.parts);
  else if (o && !all && O.join('\n') === A.join('\n')) song.parts = clone(b.parts);
  else if (o && O.join('\n') === B.join('\n')) song.parts = clone(a.parts);
  else {
    const out = [];
    let n = 0;
    for (const c of merge3Lines(O, A, B, all)) {
      if (c.ok) {
        out.push(...c.ok);
        continue;
      }
      // chanson en deux langues : une ligne et sa jumelle se suivent ; une modification de chaque côté sur deux
      // lignes voisines (paroles françaises ici, anglaises là) se fusionne ligne à ligne (js/39-langues.js)
      if (!all && (a.lg || b.lg)) {
        const r = lgMergeHunk(c.cf);
        if (r) {
          out.push(...r);
          continue;
        }
      }
      const id = 't' + n++,
        h = [...out].reverse().find(l => /^## /.test(l)),
        nx = !h && [...c.cf.a, ...c.cf.b].find(l => /^## /.test(l));
      conflicts.push({
        id,
        label:
          h || nx ? 'Partie « ' + (h || nx).slice(3).replace(/\s+(x\d+|@[\d:]+)\s*$/g, '') + ' »' : 'Début',
        a: c.cf.a,
        b: c.cf.b,
        text: true
      });
      const ch = choices[id];
      out.push(...(ch === 'b' ? c.cf.b : ch === 'ab' ? [...c.cf.a, ...c.cf.b] : c.cf.a));
    }
    const r = fromChordPro(toChordPro({ ...song, parts: [] }) + '\n' + out.join('\n'));
    song.parts = r.parts.length ? r.parts : clone(a.parts);
    vxMerge(song, a, b, r);
  }
  /* voix : celles des deux côtés sont gardées (les identifiants relus en premier) */
  vxMerge(song, a, b, { meta: { voices: song.voices || [] } });
  lgFix(song); // jumelles relues dans le texte fusionné (js/39-langues.js)
  return { song, conflicts };
}
/* listes : nom champ par champ (la plus récente gagne en cas de conflit), chansons fusionnées sans conflit */
function mergeLists(o, a, b) {
  const l = clone(a.updated >= b.updated ? a : b);
  l.id = a.id;
  if (o && jeq(a.name, o.name)) l.name = b.name;
  else if (o && jeq(b.name, o.name)) l.name = a.name;
  const ids = [];
  for (const c of merge3Lines(o ? o.songIds : [], a.songIds, b.songIds))
    for (const x of c.ok || [...c.cf.a, ...c.cf.b]) if (!ids.includes(x)) ids.push(x);
  l.songIds = ids;
  return l;
}

/* ---------- écran de fusion ---------- */
/* opts : { title, o, a, b, la, lb, intro, done(song), all?, ch? (choix déjà faits), ok? (libellé du bouton),
   into? (élément où dessiner la page : pas de « Plus tard », le retour est dans le bandeau d'administration ; sans lui,
   la page #v-cmp de 24-diff.js avec le retour en en-tête), backLbl? (libellé de ce retour), back? (appelée au retour),
   leave? (appelée avant done quand la fusion est validée en page) } */
function mergeModal(opts) {
  if (!opts.into) {
    opts.into = cmpOpen(opts.backLbl);
    opts.cmp = true;
  }
  S.mg = { opts, ch: { ...(opts.ch || {}) } };
  rMerge();
}
function rMerge() {
  const g = S.mg,
    { opts } = g,
    { conflicts } = mergeSongs(opts.o, opts.a, opts.b, g.ch, !!opts.all),
    left = conflicts.filter(c => !g.ch[c.id]).length;
  /* mots qui diffèrent entre les deux côtés surlignés (comparateur, 24-diff.js) */
  const side = (c, v, lab, lines) => {
    const tr = L => {
        const r = L.slice();
        while (r.length && !r[0].trim()) r.shift();
        while (r.length && !r[r.length - 1].trim()) r.pop();
        return r;
      },
      mk = dfMarkLines(tr(c.a), tr(c.b))[v];
    return `<button class="mgo${g.ch[c.id] === v ? ' on' : ''}" data-a="mgpick" data-c="${esc(c.id)}" data-v="${v}"><span class="mgl">${g.ch[c.id] === v ? ic('check') : ''}${esc(lab)}</span><pre>${lines.length ? mk || '(ligne vide)' : '(supprimé)'}</pre></button>`;
  };
  const html =
    `${opts.cmp ? `<div class="dfhd">${cmpBackHTML()}<div class="dft"><h2>${esc(opts.h2 || 'Fusionner « ' + opts.title + ' »')}</h2></div></div>` : `<h2>${esc(opts.h2 || 'Fusionner « ' + opts.title + ' »')}</h2>`}<p class="sm">${esc(opts.intro || '')} ${opts.all ? (conflicts.length ? 'Choisis pour chaque différence :' : 'Aucune différence à choisir.') : 'Les changements qui ne se touchent pas sont déjà fusionnés. Choisis pour chaque différence :'}</p>
    ${conflicts
      .map(
        c =>
          `<div class="mgc"><p class="msec">${esc(c.label)}</p><div class="mgs">${side(c, 'a', opts.la, c.a)}${side(c, 'b', opts.lb, c.b)}</div>${c.text ? `<button class="linkb${g.ch[c.id] === 'ab' ? ' on' : ''}" data-a="mgpick" data-c="${esc(c.id)}" data-v="ab">${g.ch[c.id] === 'ab' ? ic('check') : ''}Garder les deux (${esc(opts.la)} puis ${esc(opts.lb)})</button>` : ''}</div>`
      )
      .join('')}
    <div class="row" style="margin:10px 0 4px"><button class="btn" data-a="mgall" data-v="a">Tout : ${esc(opts.la)}</button><button class="btn" data-a="mgall" data-v="b">Tout : ${esc(opts.lb)}</button></div>
    <div class="g2" style="margin-top:12px">${opts.into ? '' : '<button class="big" data-a="mclose">Plus tard</button>'}<button class="big acc${opts.into ? ' w' : ''}" data-a="mgok"${left ? ' disabled' : ''}>${left ? 'Encore ' + left + ' choix' : esc(opts.ok || 'Fusionner')}</button></div>`;
  if (opts.into) {
    opts.into.className = 'mgpage';
    opts.into.innerHTML = html;
    return;
  }
  modal(html);
  const m = $('#modal .card');
  if (m) m.classList.add('mgcard');
}
Object.assign(A, {
  mgpick: b => {
    S.mg.ch[b.dataset.c] = b.dataset.v;
    const into = S.mg.opts.into,
      card = into ? null : $('#modal .card'),
      y = into ? window.scrollY : card ? card.scrollTop : 0;
    rMerge();
    if (into) window.scrollTo(0, y);
    else if ($('#modal .card')) $('#modal .card').scrollTop = y;
  },
  mgall: b => {
    const { opts } = S.mg;
    for (const c of mergeSongs(opts.o, opts.a, opts.b, {}, !!opts.all).conflicts) S.mg.ch[c.id] = b.dataset.v;
    rMerge();
  },
  mgok: async () => {
    const { opts, ch } = S.mg,
      r = mergeSongs(opts.o, opts.a, opts.b, ch, !!opts.all);
    if (r.conflicts.some(c => !ch[c.id])) return;
    if (opts.cmp) cmpClose();
    else if (opts.into) {
      opts.into.innerHTML = '';
      if (opts.leave) opts.leave();
    } else closeModal();
    S.mg = null;
    await opts.done(r.song);
  }
});
