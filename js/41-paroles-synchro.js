/* ---------- Paroles synchronisées : import du minutage depuis LRCLIB (étape 1) ----------
   LRCLIB (https://lrclib.net) est une base libre de paroles synchronisées : sans compte ni clé, appelable
   depuis le navigateur (Access-Control-Allow-Origin: *), environ 45 recherches par minute et par appareil.
   On se présente avec l'en-tête Lrclib-Client, comme le demande sa documentation.

   Dans l'éditeur, « Importer le minutage » :
   1. cherche la chanson (titre et artiste, ou texte libre) et liste les enregistrements trouvés ;
   2. rapproche les lignes synchronisées de LRCLIB (format LRC, champ syncedLyrics) des lignes de la chanson,
      sans toucher ni aux paroles ni aux accords : les textes sont comparés mot à mot, dans l'ordre de lecture
      (parties, groupes de lignes et lignes répétés dépliés) ;
   3. enregistre le début de chaque passage de chaque ligne (ligne.tm, js/02-modele-import-texte.js) et remplit
      le minutage des parties avec le début de leur première ligne ;
   4. propose de caler le tout sur la vidéo : LRCLIB suit l'enregistrement de l'album, la vidéo peut commencer
      plus tôt ou plus tard. « Maintenant » au début d'une ligne décale tout le minutage d'autant. */

const LR_API = 'https://lrclib.net/api/';
const LR_CLIENT = () => `MelodBook ${APPV} (https://github.com/Maxe2005/melodbook)`;
const LR_MIN = 0.5; // ressemblance minimale entre deux lignes pour les rapprocher
const LR_REACT = 0.2; // temps de réaction retiré quand on touche « Maintenant »

/* ---------- LRCLIB ---------- */
async function lrFetch(path, params) {
  const u = LR_API + path + '?' + new URLSearchParams(params).toString();
  let r;
  try {
    r = await fetch(u, { headers: { 'Lrclib-Client': LR_CLIENT() } });
  } catch (e) {
    throw new Error(navigator.onLine === false ? 'offline' : 'net');
  }
  if (r.status === 429) {
    const e = new Error('busy');
    e.wait = +r.headers.get('Retry-After') || 30;
    throw e;
  }
  if (r.status === 404) return [];
  if (!r.ok) throw new Error('http');
  return r.json();
}
/* recherche : titre et artiste d'abord, puis texte libre ; 20 résultats au plus */
async function lrSearch(q, title, artist) {
  let res = [];
  if (title && q === lrDefQ(title, artist))
    res = await lrFetch('search', artist ? { track_name: title, artist_name: artist } : { track_name: title });
  if (!res.length && q) res = await lrFetch('search', { q });
  return (Array.isArray(res) ? res : []).filter(x => x && typeof x === 'object' && !x.instrumental);
}
const lrDefQ = (title, artist) => [title, artist].filter(Boolean).join(' ').trim();

/* ---------- LRC ---------- */
/* « [01:02.34] paroles » : [{ t, e, text }] dans l'ordre, e = début de la ligne suivante (lignes vides comprises) */
function lrcParse(txt) {
  const all = [];
  for (const raw of String(txt || '').split(/\r?\n/)) {
    const tags = [];
    let s = raw,
      m;
    while ((m = s.match(/^\s*\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/))) {
      tags.push(+m[1] * 60 + parseFloat(m[2].replace(':', '.')));
      s = s.slice(m[0].length);
    }
    if (!tags.length) continue;
    const text = s.replace(/<\d+:\d+(?:\.\d+)?>/g, '').trim();
    for (const t of tags) all.push({ t, text });
  }
  all.sort((a, b) => a.t - b.t);
  all.forEach((x, i) => (x.e = i + 1 < all.length ? all[i + 1].t : x.t + 5));
  return all.filter(x => lrWords(x.text).length);
}

/* ---------- Lyricsfile (YAML de LRCLIB : lignes et mots minutés) ----------
   Seule la forme écrite par LRCLIB est lue : « lines: » puis des éléments « - text: … » avec start_ms, end_ms
   et « words: », eux-mêmes des éléments « - text: … » avec start_ms. Le format est jeune et peut changer :
   à la moindre surprise, on rend null et l'on se rabat sur le LRC. */
function lfScalar(v) {
  v = String(v).trim();
  if (/^'.*'$/.test(v)) return v.slice(1, -1).replace(/''/g, "'");
  if (/^".*"$/.test(v)) {
    try {
      return JSON.parse(v);
    } catch (e) {
      return v.slice(1, -1);
    }
  }
  return v;
}
function lfParse(y) {
  if (typeof y !== 'string' || !/^lines:\s*$/m.test(y)) return null;
  const out = [];
  let inLines = false,
    ln = null,
    wd = null,
    lineInd = -1;
  for (const raw of y.split(/\r?\n/)) {
    if (!raw.trim() || /^\s*#/.test(raw)) continue;
    const ind = raw.match(/^ */)[0].length;
    if (ind === 0 && !/^- /.test(raw)) {
      inLines = /^lines:\s*$/.test(raw);
      continue;
    }
    if (!inLines) continue;
    const m = raw.match(/^( *)(- )?([a-z_]+):\s*(.*)$/);
    if (!m) continue;
    const at = m[1].length + (m[2] ? 2 : 0),
      key = m[3],
      val = m[4];
    if (m[2] && (lineInd < 0 || m[1].length === lineInd)) {
      // nouvel élément de « lines »
      lineInd = m[1].length;
      ln = { text: '', s: null, e: null, w: [] };
      out.push(ln);
      wd = null;
    } else if (m[2] && ln) {
      wd = { text: '', s: null };
      ln.w.push(wd);
    }
    if (!ln) continue;
    const tgt = wd && at > lineInd + 2 ? wd : ln;
    if (key === 'text') tgt.text = lfScalar(val);
    else if (key === 'start_ms') tgt.s = +val;
    else if (key === 'end_ms' && tgt === ln) ln.e = +val;
    else if (key === 'words') wd = null;
  }
  if (!out.length || out.some(l => !(typeof l.s === 'number' && l.s >= 0))) return null;
  out.sort((a, b) => a.s - b.s);
  return out
    .map((l, i) => ({
      t: l.s / 1000,
      e: l.e > l.s ? l.e / 1000 : i + 1 < out.length ? out[i + 1].s / 1000 : l.s / 1000 + 5,
      text: String(l.text || '').trim(),
      w: l.w.filter(x => typeof x.s === 'number' && x.s >= 0 && String(x.text).trim()).map(x => ({ t: x.s / 1000, text: String(x.text) }))
    }))
    .filter(x => lrWords(x.text).length);
}

/* ---------- rapprochement des lignes ---------- */
const lrWords = s =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’'`]/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
/* ressemblance de deux lignes (mots en commun, dans n'importe quel ordre) ; part : a n'est qu'un morceau de b */
function lrSim(a, b) {
  if (!a.length || !b.length) return { s: 0 };
  const cnt = new Map();
  for (const w of b) cnt.set(w, (cnt.get(w) || 0) + 1);
  let c = 0;
  for (const w of a) {
    const n = cnt.get(w);
    if (n) {
      c++;
      cnt.set(w, n - 1);
    }
  }
  const dice = (2 * c) / (a.length + b.length),
    inc = c / Math.min(a.length, b.length),
    part = a.length < b.length && a.length >= 2 && inc >= 0.8;
  return { s: Math.max(dice, Math.min(a.length, b.length) >= 3 || part ? inc * 0.9 : 0), part };
}
/* passages des lignes de paroles dans l'ordre de lecture : [{ pi, li, k (n° du passage de la ligne), r (tour de
   la partie), w (mots) }]. Une partie ×2, un groupe de lignes ×3, une ligne ×2 sont dépliés. */
function lrOccs(d) {
  const out = [];
  d.parts.forEach((p, pi) => {
    if (p.kind === 'staff') return;
    const L = p.lines || [],
      seq = [],
      lr = j => (L[j].rep > 1 ? L[j].rep : 1);
    for (let li = 0; li < L.length; ) {
      const l = L[li];
      if (l.blk > 1 && l.brep > 1) {
        const e = Math.min(L.length, li + l.blk);
        for (let r = 0; r < l.brep; r++) for (let j = li; j < e; j++) for (let q = 0; q < lr(j); q++) seq.push(j);
        li = e;
      } else {
        for (let q = 0; q < lr(li); q++) seq.push(li);
        li++;
      }
    }
    const cnt = new Map();
    for (let r = 0; r < (p.rep > 1 ? p.rep : 1); r++)
      for (const li of seq) {
        const l = L[li];
        if (l.k !== 'l' || !String(l.text || '').trim()) continue;
        const w = lrWords(l.text);
        if (!w.length) continue;
        const k = cnt.get(li) || 0;
        cnt.set(li, k + 1);
        out.push({ pi, li, k, r, w, n: l.text.trim().length });
      }
  });
  return out.slice(0, 3000);
}
/* meilleur rapprochement dans l'ordre (programmation dynamique) : chaque passage reçoit au plus une ligne de
   LRCLIB ; plusieurs passages qui se suivent peuvent partager la même ligne quand ce sont ses morceaux (une ligne
   de LRCLIB coupée en deux dans la chanson). Rend pour chaque passage l'indice de sa ligne LRCLIB, ou -1. */
function lrAlign(occ, lrc) {
  const n = occ.length,
    m = lrc.length,
    W = m + 1,
    NEG = -1e9,
    B = new Float64Array((n + 1) * W),
    M = new Float64Array((n + 1) * W).fill(NEG),
    mUp = new Uint8Array((n + 1) * W),
    bFr = new Uint8Array((n + 1) * W),
    lw = lrc.map(x => lrWords(x.text));
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const k = i * W + j,
        sm = lrSim(occ[i - 1].w, lw[j - 1]);
      if (sm.s >= LR_MIN) {
        const diag = B[k - W - 1],
          up = sm.part && M[k - W] > NEG ? M[k - W] : NEG;
        if (up > diag) {
          M[k] = up + sm.s;
          mUp[k] = 1;
        } else M[k] = diag + sm.s;
      }
      let b = B[k - W],
        f = 1;
      if (B[k - 1] > b) (b = B[k - 1]), (f = 2);
      if (M[k] > b) (b = M[k]), (f = 0);
      B[k] = b;
      bFr[k] = f;
    }
  }
  const res = new Array(n).fill(-1);
  let i = n,
    j = m,
    inM = false;
  while (i > 0 && j > 0) {
    const k = i * W + j;
    if (inM) {
      res[i - 1] = j - 1;
      if (mUp[k]) i--;
      else {
        i--;
        j--;
        inM = false;
      }
      continue;
    }
    const f = bFr[k];
    if (f === 0) inM = true;
    else if (f === 1) i--;
    else j--;
  }
  return res;
}
/* mots de la ligne (séparés par des espaces) retrouvés dans les mots minutés de LRCLIB, dans l'ordre :
   { t0 : début du premier mot retrouvé, rel(t) : début de chaque mot depuis t (null : pas retrouvé) } */
function lrWordTimes(text, words) {
  const toks = String(text || '').match(/\S+/g) || [],
    lw = words.map(w => lrWords(w.text).join('')),
    abs = new Array(toks.length).fill(null);
  let j = 0;
  toks.forEach((tk, i) => {
    const k = lrWords(tk).join('');
    if (!k) return;
    // le premier mot est cherché dans toute la ligne (une ligne coupée en deux), les suivants juste après
    const lim = i === 0 || j === 0 ? lw.length : Math.min(lw.length, j + 4);
    for (let q = j; q < lim; q++)
      if (lw[q] === k || (k.length > 3 && (lw[q].startsWith(k) || k.startsWith(lw[q])) && lw[q].length > 2)) {
        abs[i] = words[q].t;
        j = q + 1;
        return;
      }
  });
  return {
    t0: abs[0],
    rel: t => (abs.some(x => x != null) ? abs.map(x => (x == null ? null : tmR(Math.max(0, Math.min(59, x - t))))) : null)
  };
}
/* minutage proposé pour la chanson d : { tm: Map(ligne → tm), parts: Map(pi → début), stats } */
function lrPlan(d, lrcText, lfText) {
  const lf = lfText ? lfParse(lfText) : null,
    lrc = lf && lf.length ? lf : lrcParse(lrcText),
    occ = lrOccs(d),
    a = lrAlign(occ, lrc),
    tm = new Map(),
    first = new Map(),
    used = new Set(),
    wd = new Map();
  // passages qui partagent une ligne de LRCLIB : répartis selon la longueur du texte
  for (let i = 0; i < occ.length; ) {
    let e = i + 1;
    if (a[i] >= 0) while (e < occ.length && a[e] === a[i]) e++;
    if (a[i] < 0) {
      i = e;
      continue;
    }
    const L = lrc[a[i]],
      dur = Math.max(0, Math.min(L.e, L.t + 15) - L.t),
      tot = occ.slice(i, e).reduce((x, o) => x + o.n, 0) || 1;
    let acc = 0;
    used.add(a[i]);
    for (let q = i; q < e; q++) {
      const o = occ[q],
        l = d.parts[o.pi].lines[o.li],
        ww = L.w && L.w.length ? lrWordTimes(l.text, L.w) : null;
      // avec le mot à mot, la ligne commence à son premier mot retrouvé ; sinon, au prorata du texte
      let t = tmR(L.t + (dur * acc) / tot);
      if (ww && ww.t0 != null) t = tmR(ww.t0);
      if (ww && !wd.has(l) && ww.rel(t)) wd.set(l, ww.rel(t));
      acc += o.n;
      if (!tm.has(l)) tm.set(l, []);
      tm.get(l)[o.k] = t;
      if (o.r === 0 && (!first.has(o.pi) || t < first.get(o.pi))) first.set(o.pi, t);
    }
    i = e;
  }
  // lignes de paroles de la chanson (une fois chacune) et celles restées sans minutage
  const lines = [],
    seen = new Set();
  for (const o of occ) {
    const l = d.parts[o.pi].lines[o.li];
    if (seen.has(l)) continue;
    seen.add(l);
    lines.push({ l, pi: o.pi, ok: tm.has(l) });
  }
  for (const [l, v] of tm) tm.set(l, Array.from(v, x => (x == null ? null : x)));
  return {
    tm,
    wd,
    parts: first,
    lines,
    diff: lrDiffRows(d, occ, lrc, a),
    stats: {
      words: wd.size,
      total: lines.length,
      ok: lines.filter(x => x.ok).length,
      lrc: lrc.length,
      unused: lrc.length - used.size
    }
  };
}

/* différentiel entre la chanson (passages dans l'ordre de lecture) et les lignes de LRCLIB, comme entre deux versions :
   { k: 'eq' (mêmes mots) | 'chg' (rapprochées, mots différents) | 'song' (seulement dans la chanson) | 'lrc' (seulement
   chez LRCLIB), pn : partie, a : texte de la chanson, b : texte de LRCLIB, t : début chez LRCLIB, sh : ligne partagée } */
function lrDiffRows(d, occ, lrc, a) {
  const rows = [];
  let j = 0,
    pn = '',
    prev = null; // dernière ligne de la chanson rencontrée : { part, l }
  const lrcOnly = (upto, next) => {
    for (; j < upto; j++) {
      // at : où insérer la ligne si on la reprend (après prev, ou en tête de la partie suivante)
      const at = prev ? { part: prev.part, after: prev.l } : next ? { part: next.part, after: null } : null;
      rows.push({ k: 'lrc', pn, b: lrc[j].text, t: lrc[j].t, at });
    }
  };
  occ.forEach((o, i) => {
    const part = d.parts[o.pi],
      l = part.lines[o.li],
      me = { part, l };
    pn = part.name + (o.r ? ` (${o.r + 1})` : '');
    const first = o.k === 0 && o.r === 0; // seul le premier passage d'une ligne peut être corrigé
    if (a[i] < 0) {
      rows.push({ k: 'song', pn, a: l.text.trim(), l, part, first });
      prev = me;
      return;
    }
    const sh = (i > 0 && a[i - 1] === a[i]) || (i + 1 < occ.length && a[i + 1] === a[i]);
    if (a[i] >= j) lrcOnly(a[i], me);
    const L = lrc[a[i]],
      same = !sh && lrWords(l.text).join(' ') === lrWords(L.text).join(' ');
    rows.push({ k: same ? 'eq' : 'chg', pn, a: l.text.trim(), b: L.text, t: L.t, sh, l, part, first });
    prev = me;
    j = Math.max(j, a[i] + 1);
  });
  pn = 'Après ta dernière ligne';
  lrcOnly(lrc.length, null);
  return rows;
}
/* mots différents de deux lignes rapprochées : <s> côté retiré, <ins> côté ajouté (plus longue sous-suite commune) */
function lrWordDiff(x, y) {
  const A = String(x || '').split(/(\s+)/).filter(s => s.trim()),
    B = String(y || '').split(/(\s+)/).filter(s => s.trim()),
    key = s => lrWords(s).join(''),
    n = A.length,
    m = B.length,
    L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let k = m - 1; k >= 0; k--) L[i][k] = key(A[i]) === key(B[k]) ? L[i + 1][k + 1] + 1 : Math.max(L[i + 1][k], L[i][k + 1]);
  const oa = [],
    ob = [];
  let i = 0,
    k = 0;
  while (i < n || k < m) {
    if (i < n && k < m && key(A[i]) === key(B[k])) oa.push(esc(A[i++])), ob.push(esc(B[k++]));
    else if (k < m && (i >= n || L[i][k + 1] >= L[i + 1][k])) ob.push(`<ins>${esc(B[k++])}</ins>`);
    else oa.push(`<s>${esc(A[i++])}</s>`);
  }
  return [oa.join(' '), ob.join(' ')];
}
/* une différence peut-elle être corrigée avec la version de LRCLIB ? (mode « corriger ma chanson ») */
const lrFixable = r =>
  r.k === 'lrc' ? !!(r.at && r.at.part) : (r.k === 'chg' || r.k === 'song') && !!r.first && !r.sh && !!r.l;
function lrDiffHTML(rows, fix) {
  const bad = rows.filter(r => r.k !== 'eq').length,
    on = !!(fix && fix.on);
  let h = '',
    pn = null,
    eq = [];
  const flush = () => {
    if (!eq.length) return;
    const inner = eq.map(r => `<div class="lrdr eq"><span>${esc(r.a)}</span><span>${esc(r.b)}</span></div>`).join('');
    h += eq.length > 2 ? `<details class="lrdeq"><summary class="sm">${eq.length} lignes identiques</summary>${inner}</details>` : inner;
    eq = [];
  };
  rows.forEach((r, i) => {
    if (r.pn !== pn) {
      flush();
      pn = r.pn;
      h += `<p class="lrdp">${esc(pn)}</p>`;
    }
    if (r.k === 'eq') {
      eq.push(r);
      return;
    }
    flush();
    const [x, y] = r.k === 'chg' && !r.sh ? lrWordDiff(r.a, r.b) : [esc(r.a || ''), esc(r.b || '')];
    const t = r.t != null ? `<em class="sm">${fmtTc(r.t)}</em>` : '';
    const can = on && lrFixable(r),
      sel = can && fix.sel.has(i),
      att = can ? ` data-a="lrfxrow" data-i="${i}" role="checkbox" aria-checked="${sel}" tabindex="0"` : '';
    h += `<div class="lrdr ${r.k}${can ? ' fx' : ''}${sel ? ' sel' : ''}"${att}><span>${r.k === 'lrc' ? '<i class="sm">absente de ta chanson</i>' : x}</span><span>${r.k === 'song' ? '<i class="sm">absente de LRCLIB : pas de minutage</i>' : y + t}${r.sh ? '<i class="sm"> (ligne partagée)</i>' : ''}</span></div>`;
  });
  flush();
  const nfix = rows.filter(lrFixable).length,
    tog = nfix
      ? `<button class="btn lrfxt${on ? ' on' : ''}" data-a="lrfxmode" aria-pressed="${on}">${ic(on ? 'check' : 'edit')}Corriger ma chanson</button>`
      : '';
  const bar = on
    ? `<div class="lrfxbar"><p class="sm">Touche une différence pour la corriger avec la version de LRCLIB, touche-la encore pour la laisser comme elle est.</p><div class="lrfxb"><button class="btn" data-a="lrfxall">Tout sélectionner</button><button class="btn" data-a="lrfxwords">Tout sauf les lignes ajoutées ou supprimées</button><button class="btn" data-a="lrfxnone">Tout désélectionner</button></div><button class="big acc" data-a="lrfxgo" id="lrfxgo"${fix.sel.size ? '' : ' disabled'}>${lrFixLbl(fix.sel.size)}</button></div>`
    : '';
  return `<p class="sm">${bad ? `${bad} ligne${bad > 1 ? 's' : ''} à regarder : en rouge, ce qui n’est que dans ta chanson ; en vert, ce qui n’est que chez LRCLIB.` : 'Toutes les lignes sont identiques.'}</p>${tog}${bar}<div class="lrdcols"><b>Ta chanson</b><b>LRCLIB</b></div><div class="lrdiff">${h}</div>`;
}
const lrFixLbl = n => (n ? `Corriger ma chanson (${n} différence${n > 1 ? 's' : ''})` : 'Choisis les différences à corriger');

/* ---- corriger sa chanson avec LRCLIB ----
   Chaque différence choisie est reprise telle que LRCLIB l'écrit : « mots différents » → le texte de la ligne est
   remplacé (les accords restent sur le même mot), « seulement dans ta chanson » → la ligne est retirée, « seulement
   chez LRCLIB » → la ligne est ajoutée après la précédente (sans accords). Un seul pas d'annulation de l'éditeur. */
function lrFixText(l, nt) {
  nt = String(nt || '').trim();
  const ot = String(l.text || ''),
    tk = t => [...t.matchAll(/\S+/g)].map(m => ({ s: m.index, e: m.index + m[0].length, k: lrWords(m[0]).join('') })),
    A = tk(ot),
    B = tk(nt),
    n = A.length,
    m = B.length,
    map = new Array(n).fill(-1),
    L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let k = m - 1; k >= 0; k--) L[i][k] = A[i].k === B[k].k ? L[i + 1][k + 1] + 1 : Math.max(L[i + 1][k], L[i][k + 1]);
  let i = 0,
    k = 0,
    dels = [],
    ins = [];
  const flush = nextK => {
    dels.forEach((di, z) => (map[di] = z < ins.length ? ins[z] : Math.min(nextK, m - 1)));
    dels = [];
    ins = [];
  };
  while (i < n || k < m) {
    if (i < n && k < m && A[i].k === B[k].k) {
      flush(k);
      map[i++] = k++;
    } else if (k < m && (i >= n || L[i][k + 1] >= L[i + 1][k])) ins.push(k++);
    else dels.push(i++);
  }
  flush(m - 1);
  l.ch = (l.ch || []).map(c => {
    const p = +c.p || 0;
    let ti = A.findIndex(t => p < t.e);
    if (ti < 0 || !B.length) return { ...c, p: nt.length };
    const off = Math.max(0, p - A[ti].s),
      b = B[map[ti]] || B[B.length - 1];
    return { ...c, p: Math.min(b.s + Math.min(off, b.e - b.s), nt.length) };
  });
  l.ch.sort((x, y) => x.p - y.p);
  l.text = nt;
}
function lrFixApply() {
  const g = S.lr;
  if (!g || !g.plan || !g.fix || !E) return;
  const rows = g.plan.diff,
    sel = [...g.fix.sel].sort((x, y) => x - y).map(i => rows[i]).filter(r => r && lrFixable(r)),
    d = E.draft;
  if (!sel.length) return;
  let n = 0;
  mut(() => {
    const cnt = new Map();
    // 1. lignes ajoutées (avant les retraits, pour que leur point d'insertion existe encore)
    for (const r of sel) {
      if (r.k !== 'lrc' || !d.parts.includes(r.at.part)) continue;
      const ls = r.at.part.lines,
        key = r.at.after || r.at.part,
        c = cnt.get(key) || 0;
      let at = r.at.after ? ls.indexOf(r.at.after) + 1 : 0;
      if (r.at.after && !at) continue;
      ls.splice(at + c, 0, newLine(String(r.b).trim()));
      cnt.set(key, c + 1);
      n++;
    }
    // 2. mots changés, 3. lignes retirées
    for (const r of sel) {
      if (r.k === 'chg') {
        lrFixText(r.l, r.b);
        delete r.l.wd;
        n++;
      }
    }
    for (const r of sel) {
      if (r.k !== 'song') continue;
      const at = r.part.lines.indexOf(r.l);
      if (at < 0) continue;
      r.part.lines.splice(at, 1);
      n++;
    }
  }, false);
  // le minuteur reprend avec LRCLIB : nouveau rapprochement sur la chanson corrigée
  g.fix = null;
  g.plan = lrPlan(E.draft, g.pick.syncedLyrics, g.pick.lyricsfile);
  toast(`${n} correction${n > 1 ? 's' : ''} faite${n > 1 ? 's' : ''} dans ta chanson`);
  lrReport();
}
function lrFixPick(f) {
  const g = S.lr;
  if (!g || !g.fix) return;
  g.fix.sel = new Set(g.plan.diff.map((r, i) => (lrFixable(r) && f(r) ? i : -1)).filter(i => i >= 0));
  lrFixSync();
}
function lrFixSync() {
  const g = S.lr;
  if (!g || !g.fix) return;
  document.querySelectorAll('.lrdr.fx').forEach(el => {
    const on = g.fix.sel.has(+el.dataset.i);
    el.classList.toggle('sel', on);
    el.setAttribute('aria-checked', on);
  });
  const b = $('#lrfxgo');
  if (b) {
    b.disabled = !g.fix.sel.size;
    b.textContent = lrFixLbl(g.fix.sel.size);
  }
  if (E && E.lrp) E.lrp.body = lrDiffHTML(g.plan.diff, g.fix);
}

/* ---------- fenêtre d'import ---------- */
const lrDur = v => (v > 0 ? fmtT(Math.round(v)) : '');
/* trois usages (S.lr.mode) : 'edit' minutage d'une chanson dans l'éditeur, 'new' nouvelle chanson (paroles et
   minutage, sans accords), 'lang' paroles d'une seconde langue (fenêtre « Ajouter une langue », js/39-langues.js) */
function lrCtx(mode) {
  if (mode === 'edit') return E && E.draft ? { title: E.draft.title, artist: E.draft.artist } : {};
  if (mode === 'lang') {
    const s = typeof LGA !== 'undefined' && LGA && S.songs.get(LGA.id);
    return s ? { title: LGA.t || s.title, artist: LGA.ar || s.artist } : {};
  }
  return {};
}
function lrOpen(mode = 'edit', q0) {
  if (mode === 'edit') {
    if (!E || !E.draft) return;
    if (E.mode !== 'timing') setMode('timing');
    if (E.mode !== 'timing') return; // texte invalide
  }
  const c = lrCtx(mode),
    q = q0 != null ? q0 : lrDefQ(c.title, c.artist);
  S.lr = { mode, q, res: null, err: '' };
  lrModal();
  if (q) lrGo();
  else setTimeout(() => $('#lrq') && $('#lrq').focus(), 50);
}
/* durée de la vidéo de la chanson (lecteur de minutage), en secondes, ou 0 tant qu'elle n'est pas connue */
function lrVidDur() {
  const id = E && ytId(E.draft.yt);
  if (!id) return 0;
  if (E.vdurId !== id) (E.vdur = 0), (E.vdurId = id);
  try {
    const v = YTP && YTP.getDuration ? Math.round(YTP.getDuration() || 0) : 0;
    if (v > 0) E.vdur = v;
  } catch (e) {}
  if (!E.vdur) lrDurProbe(id);
  return E.vdur || 0;
}
/* lecteur de minutage fermé : un lecteur caché, le temps de lire la durée de la vidéo */
let lrProbe = null;
async function lrDurProbe(id) {
  if (lrProbe) return;
  lrProbe = { id };
  try {
    await loadYT();
    const box = document.createElement('div');
    box.id = 'lrdurp';
    box.setAttribute('aria-hidden', 'true');
    box.style.cssText = 'position:fixed;left:-400px;top:0;width:200px;height:120px;opacity:0;pointer-events:none';
    box.innerHTML = '<div id="lrdurpp"></div>';
    document.body.appendChild(box);
    const done = () => {
      try {
        lrProbe.p && lrProbe.p.destroy();
      } catch (e) {}
      box.remove();
      setTimeout(() => (lrProbe = null), 3000);
    };
    lrProbe.p = new YT.Player('lrdurpp', {
      videoId: id,
      playerVars: { playsinline: 1, mute: 1 },
      events: {
        onReady: ev => {
          try {
            const v = Math.round(ev.target.getDuration() || 0);
            if (v > 0 && E && ytId(E.draft.yt) === id) (E.vdur = v), (E.vdurId = id);
          } catch (e) {}
          done();
        },
        onError: done
      }
    });
    // le faux lecteur des tests et un lecteur déjà prêt n'appellent pas toujours onReady
    if (lrProbe.p.getDuration && lrProbe.p.getDuration() > 0 && E) (E.vdur = Math.round(lrProbe.p.getDuration())), (E.vdurId = id), done();
  } catch (e) {
    lrProbe = null;
  }
}
/* résultats : synchronisés d'abord, puis du plus proche de la durée de la vidéo au plus lointain */
function lrSort(res, vd) {
  return res
    .map((x, i) => ({ x, i }))
    .sort(
      (a, b) =>
        !!b.x.syncedLyrics - !!a.x.syncedLyrics ||
        (vd ? Math.abs((a.x.duration || 0) - vd) - Math.abs((b.x.duration || 0) - vd) : 0) ||
        a.i - b.i
    )
    .map(y => y.x);
}
const lrGap = (d, vd) => {
  if (!vd || !d) return '';
  const g = Math.round(d - vd);
  return Math.abs(g) <= 2 ? '<span class="lrp ok">même durée que la vidéo</span>' : `<span class="lrp">${g > 0 ? '+' : '−'}${fmtT(Math.abs(g))} par rapport à la vidéo</span>`;
};
/* fenêtre ou page : dans l'éditeur, l'import est une page du mode Minutage (E.lrp) ; ailleurs, une fenêtre */
function lrView(title, sub, back, body) {
  if (S.lr && S.lr.mode === 'edit' && E) {
    const was = !!E.lrp;
    E.lrp = { title, sub, back, body };
    rEditBody();
    if (!was) window.scrollTo(0, 0);
    return;
  }
  // seconde langue : page « Ajouter une langue » (js/39-langues.js), la flèche revient aux paroles collées
  if (S.lr && S.lr.mode === 'lang' && typeof lgPage === 'function') return lgPage(title, sub, `<div class="lrpage">${body}</div>`, A.lrlangback, !!document.querySelector('#lrq'));
  modal(`${mhead(title, sub, 'mclose', back)}${body}`);
}
function lrPageHTML() {
  const p = E.lrp;
  return `<div class="lrpage"><div class="lrph"><button class="ib" data-a="${p.back || 'lrclose'}" aria-label="Retour">${ic('back')}</button><div><h2>${p.title}</h2>${p.sub ? `<p class="sm">${p.sub}</p>` : ''}</div></div>${p.body}</div>`;
}
function lrClose() {
  S.lr = null;
  if (E && E.lrp) {
    E.lrp = null;
    rEditBody();
  } else closeModal();
}
let lrDurT = 0;
function lrModal() {
  const g = S.lr;
  let body;
  const vd = g.mode === 'edit' ? lrVidDur() : 0;
  // durée pas encore connue (lecteur en chargement) : on redemande un peu plus tard
  clearTimeout(lrDurT);
  if (g.mode === 'edit' && !vd && E && ytId(E.draft.yt) && (g.durTry = (g.durTry || 0) + 1) < 15)
    lrDurT = setTimeout(() => S.lr === g && E && E.lrp && $('#lrq') && lrVidDur() && ((g.res = g.res && lrSort(g.res, lrVidDur())), lrModal()), 1000);
  if (g.err) body = `<p class="sm lrmsg">${esc(g.err)}</p>`;
  else if (!g.res) body = `<p class="sm lrmsg">${g.busy ? 'Recherche…' : ''}</p>`;
  else if (!g.res.length)
    body = `<p class="sm lrmsg">Rien trouvé. Essaie avec moins de mots, ou le titre seul.</p>`;
  else
    body = g.res
      .map((x, i) => {
        const syn = !!x.syncedLyrics,
          can = syn || (g.mode !== 'edit' && !!x.plainLyrics),
          pills =
            (syn
              ? `<span class="lrp on">Synchro par ligne</span>${x.hasWordSync ? '<span class="lrp on">Mot à mot</span>' : ''}`
              : '<span class="lrp">Paroles seules</span>') + lrGap(x.duration, vd);
        return `<button class="lrr" data-a="lrpick" data-i="${i}"${can ? '' : ' disabled aria-disabled="true"'}><span class="lrt"><b>${esc(x.trackName || '')}</b><span class="sm">${esc([x.artistName, x.albumName].filter(Boolean).join(' · '))}</span><span class="lrps">${pills}</span></span><em>${esc(lrDur(x.duration))}</em></button>`;
      })
      .join('');
  const T = {
    edit: ['Importer le minutage', 'Choisis l’enregistrement le plus proche de ta vidéo (même durée si possible). Tes paroles et tes accords ne changent pas : seul le minutage de chaque ligne est ajouté.'],
    new: ['Chercher les paroles', 'La chanson est créée avec ses paroles, découpées en parties, et leur minutage quand il existe. Tu ajoutes ensuite les accords et la vidéo.'],
    lang: ['Paroles de la seconde langue', 'Les paroles remplissent le champ « Paroles » : tu vérifies ensuite l’association avec chaque ligne. Si la seconde langue a sa vidéo, son minutage est repris.']
  }[g.mode || 'edit'];
  const dl =
    g.mode !== 'edit'
      ? ''
      : vd
        ? `<p class="lrvd">${ic('video')}Durée de ta vidéo : <b>${fmtT(vd)}</b></p>`
        : E && ytId(E.draft.yt)
          ? `<p class="lrvd sm">${ic('video')}Durée de ta vidéo : lecture en cours…</p>`
          : `<p class="lrvd sm">${ic('video')}Pas encore de vidéo : ajoute-la dans les infos de la chanson pour comparer les durées.</p>`;
  lrView(T[0], 'Paroles synchronisées de LRCLIB, base libre et collaborative', g.mode === 'lang' ? 'lrlangback' : '', `${dl}
  <div class="lrsr"><input type="search" id="lrq" value="${esc(g.q)}" placeholder="Titre et artiste" autocomplete="off" aria-label="Chanson à chercher"><button class="btn acc" data-a="lrgo">${ic('search')}Chercher</button></div>
  <p class="sm" style="margin:6px 0 4px">${T[1]}</p>
  <div class="lrres">${body}</div>`);
}
async function lrGo() {
  const g = S.lr,
    inp = $('#lrq');
  if (!g) return;
  if (inp) g.q = inp.value.trim();
  if (!g.q) return;
  g.busy = true;
  g.res = null;
  g.err = '';
  lrModal();
  const c = lrCtx(g.mode);
  try {
    const res = await lrSearch(g.q, c.title, c.artist);
    // les enregistrements synchronisés d'abord
    g.res = lrSort(res, g.mode === 'edit' ? lrVidDur() : 0);
  } catch (e) {
    g.err =
      e.message === 'offline'
        ? 'Pas de connexion : la recherche a besoin d’internet.'
        : e.message === 'busy'
          ? `LRCLIB reçoit trop de recherches : réessaie dans ${e.wait} s.`
          : 'LRCLIB ne répond pas. Réessaie dans un moment.';
  }
  g.busy = false;
  if (S.lr === g && $('#lrq')) lrModal();
}
function lrPick(i) {
  const g = S.lr,
    x = g && g.res && g.res[i];
  if (x && g.mode === 'new') return lrNew(x);
  if (x && g.mode === 'lang') return lrLang(x);
  if (!x || !x.syncedLyrics || !E) return;
  g.pick = x;
  g.fix = null;
  g.plan = lrPlan(E.draft, x.syncedLyrics, x.lyricsfile);
  lrReport();
}
function lrReport() {
  const g = S.lr,
    P = g.plan,
    x = g.pick,
    d = E.draft,
    st = P.stats,
    had = d.parts.some(p => (p.lines || []).some(l => l.tm)),
    timed = [...P.parts.keys()].filter(pi => d.parts[pi].t != null).length,
    miss = P.lines.filter(y => !y.ok);
  const list = miss.length
    ? `<details class="lrmiss"><summary class="sm">${miss.length} ligne${miss.length > 1 ? 's' : ''} sans minutage</summary><ul>${miss
        .slice(0, 30)
        .map(y => `<li><span class="sm">${esc(d.parts[y.pi].name)}</span> ${esc(y.l.text.trim())}</li>`)
        .join('')}${miss.length > 30 ? '<li class="sm">…</li>' : ''}</ul></details>`
    : '';
  const ndiff = P.diff.filter(r => r.k !== 'eq').length,
    dbtn = ndiff ? `<button class="btn lrdb" data-a="lrdiff">${ic('vers')}Voir les différences (${ndiff})</button>` : '';
  const body = st.ok
    ? `<p class="lrbig"><b>${st.ok} ligne${st.ok > 1 ? 's' : ''} sur ${st.total}</b> ${st.ok > 1 ? 'ont' : 'a'} trouvé ${st.ok > 1 ? 'leur' : 'sa'} place.</p>${st.words ? `<p class="sm">Mot à mot : ${st.words} ligne${st.words > 1 ? 's' : ''} (les mots se colorent au fil du chant en lecture).</p>` : ''}${list}${st.unused ? `<p class="sm">${st.unused} ligne${st.unused > 1 ? 's' : ''} de LRCLIB ne correspond${st.unused > 1 ? 'ent' : ''} à aucune ligne de ta chanson (un refrain non recopié, par exemple).</p>` : ''}${dbtn}
    <label class="mi"><input type="checkbox" id="lrparts" checked> Remplir le minutage des parties avec leur première ligne</label>
    ${timed ? `<label class="mi"><input type="checkbox" id="lrover"> Remplacer le minutage déjà pris pour ${timed} partie${timed > 1 ? 's' : ''}</label>` : ''}
    ${had ? '<p class="sm">Le minutage par ligne déjà présent sera remplacé.</p>' : ''}`
    : `<p class="lrbig">Aucune ligne ne correspond.</p><p class="sm">Vérifie que c’est bien la même chanson, ou essaie un autre résultat.</p>${dbtn}`;
  const vd = lrVidDur();
  lrView(
    'Minutage trouvé',
    esc([x.trackName, x.artistName].filter(Boolean).join(' · ')) + (x.duration ? ' · ' + lrDur(x.duration) : '') + (vd ? ` (vidéo : ${fmtT(vd)})` : ''),
    'lrback',
    `${body}
  <div class="g2" style="margin-top:12px"><button class="big" data-a="lrback">Autre résultat</button><button class="big acc" data-a="lrapply"${st.ok ? '' : ' disabled'}>Appliquer</button></div>`
  );
}
function lrApply() {
  const g = S.lr;
  if (!g || !g.plan || !E) return;
  const P = g.plan,
    d = E.draft,
    fill = !$('#lrparts') || $('#lrparts').checked,
    over = !!($('#lrover') && $('#lrover').checked),
    ids = [];
  mut(() => {
    for (const p of d.parts) for (const l of p.lines || []) delete l.tm, delete l.wd;
    for (const [l, v] of P.tm) {
      const s = tmSan(v);
      if (s) l.tm = s;
      const w = s && wdSan(P.wd.get(l), l.text);
      if (w) l.wd = w;
    }
    if (fill)
      for (const [pi, t] of P.parts) {
        const p = d.parts[pi];
        if (p.t != null && !over) continue;
        p.t = Math.floor(t);
        ids.push(p.id);
      }
  }, false);
  E.lrp = null;
  closeModal();
  const first = lrFirst(d);
  toast(`Minutage importé : ${P.stats.ok} ligne${P.stats.ok > 1 ? 's' : ''}`);
  if (first && ytId(d.yt)) lrCalStart(ids, first, g.pick.duration);
  else rEditBody();
  S.lr = null;
}
/* première ligne minutée de la chanson : { l, t } */
function lrFirst(d) {
  let best = null;
  for (const p of d.parts)
    for (const l of p.lines || []) {
      const t = (l.tm || []).find(x => x != null);
      if (t != null && (!best || t < best.t)) best = { l, t };
    }
  return best;
}

/* ---------- nouvelle chanson depuis LRCLIB (étape 4) ----------
   Les strophes des paroles simples (séparées par une ligne vide) deviennent les parties ; une strophe qui revient
   à l'identique est un refrain. Le minutage (et le mot à mot) est ensuite posé par le même rapprochement que
   dans l'éditeur. La chanson s'ouvre dans l'éditeur, comme une chanson créée : rien n'est enregistré avant. */
function lrStanzas(x) {
  let st = String(x.plainLyrics || '')
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
    .map(b => b.split('\n').map(l => l.trim()).filter(Boolean))
    .filter(b => b.length);
  if (!st.length && x.syncedLyrics) st = [lrcParse(x.syncedLyrics).map(l => l.text)];
  return st;
}
function lrSongText(x) {
  const st = lrStanzas(x),
    key = b => b.map(l => lrWords(l).join(' ')).join('|'),
    seen = new Map();
  for (const b of st) seen.set(key(b), (seen.get(key(b)) || 0) + 1);
  let n = 0;
  const o = [`{title: ${x.trackName || ''}}`, `{artist: ${x.artistName || ''}}`];
  for (const b of st) {
    o.push('', seen.get(key(b)) > 1 ? '## Refrain' : `## Couplet ${++n}`);
    // « [ ] » devant chaque ligne : elle reste une ligne de paroles, même si elle ressemble à un en-tête ou à des accords
    for (const l of b) o.push('[ ]' + l);
  }
  return o.join('\n') + '\n';
}
function lrNew(x) {
  const s = normalizeSong(buildSong(parseAny(lrSongText(x))));
  s.title = String(x.trackName || s.title || '').slice(0, 120);
  s.artist = String(x.artistName || s.artist || '').slice(0, 120);
  // source : la fiche LRCLIB d'où viennent les paroles (lien https + mention « LRCLIB »)
  if (x.id != null && /^\d+$/.test(String(x.id))) {
    s.src = LR_API + 'get/' + x.id;
    s.srcNote = 'LRCLIB';
  }
  let st = null;
  if (x.syncedLyrics) {
    const P = lrPlan(s, x.syncedLyrics, x.lyricsfile);
    for (const [l, v] of P.tm) {
      const t = tmSan(v);
      if (t) l.tm = t;
      const w = t && wdSan(P.wd.get(l), l.text);
      if (w) l.wd = w;
    }
    for (const [pi, t] of P.parts) s.parts[pi].t = Math.floor(t);
    st = P.stats;
  }
  closeModal();
  S.lr = null;
  openEditor(s, true);
  toast(st ? `Paroles et minutage importés : ${st.ok} ligne${st.ok > 1 ? 's' : ''} sur ${st.total}` : 'Paroles importées (sans minutage)');
  setTimeout(() => typeof infoShow === 'function' && infoShow(), 300); // la vidéo, la tonalité…
}

/* ---------- seconde langue depuis LRCLIB (étape 4) ---------- */
function lrLang(x) {
  if (typeof LGA === 'undefined' || !LGA) return closeModal();
  LGA.raw = lrStanzas(x)
    .map(b => b.join('\n'))
    .join('\n\n');
  LGA.lr = x.syncedLyrics ? { lrc: x.syncedLyrics, lf: x.lyricsfile || null } : null;
  if (!LGA.t && x.trackName) LGA.t = String(x.trackName).slice(0, 120);
  S.lr = null;
  lgAddPaste();
  toast('Paroles reprises de LRCLIB : vérifie l’association');
}
/* après « Ajouter une langue » (lgok) : minutage de la seconde langue, si elle a sa propre vidéo.
   Rend le nombre de lignes minutées. */
function lrLangApply(d, lr) {
  if (!lr || !d || !d.lg || !d.lg.yt) return 0;
  const v = lgView(d, 'b', false),
    P = lrPlan(v, lr.lrc, lr.lf),
    by = new Map();
  for (const [l, t] of P.tm) by.set(l.id, { t: tmSan(t), w: P.wd.get(l) });
  let n = 0;
  d.parts.forEach((p, pi) => {
    for (const l of p.lines || []) {
      const x = by.get(l.id);
      if (!x || !x.t || !l.tw) continue;
      l.tw.tm = x.t;
      const w = wdSan(x.w, l.tw.t);
      if (w) l.tw.wd = w;
      else delete l.tw.wd;
      n++;
    }
    if (P.parts.has(pi) && p.tb == null) p.tb = Math.floor(P.parts.get(pi));
  });
  return n;
}

/* ---------- calage sur la vidéo ---------- */
/* ids : parties dont le minutage suit les lignes (remplies à l'import) ; null : toutes */
function lrCalStart(ids, first, dur) {
  first = first || lrFirst(E.draft);
  if (!first) return;
  E.lrCal = { ids, lid: first.l.id, dur: dur || 0 };
  if (!E.vt) openTimer();
  else rEditBody();
}
function lrCalLine() {
  const c = E && E.lrCal;
  if (!c) return null;
  for (const p of E.draft.parts) for (const l of p.lines || []) if (l.id === c.lid && l.tm) return l;
  const f = lrFirst(E.draft);
  if (f) c.lid = f.l.id;
  return f ? f.l : null;
}
function lrCalBanner() {
  const c = E && E.lrCal,
    l = c && lrCalLine();
  if (!l) return '';
  const t = l.tm.find(x => x != null);
  return `<div class="banner lrcal"><span>${ic('clock')}<span>Caler sur la vidéo : lance la vidéo et touche <b>Maintenant</b> quand commence « ${esc(l.text.trim())} » (${fmtTc(t)} pour l’instant).</span></span><div class="lrcb"><button class="btn acc" data-a="lrcalnow">Maintenant</button><button class="btn" data-a="lrcaltest">${ic('play', 1)}Écouter</button><button class="btn" data-a="lrshift" data-d="-0.5" aria-label="Avancer tout le minutage d’une demi-seconde">−0,5 s</button><button class="btn" data-a="lrshift" data-d="0.5" aria-label="Retarder tout le minutage d’une demi-seconde">+0,5 s</button><button class="btn" data-a="lrcalend">Terminé</button></div></div>`;
}
/* décale le minutage des lignes (et des parties de c.ids, ou de toutes) de dt secondes */
function lrShift(dt) {
  const c = E.lrCal,
    d = E.draft;
  mut(() => {
    for (const p of d.parts) {
      for (const l of p.lines || [])
        if (l.tm) l.tm = tmSan(l.tm.map(x => (x == null ? null : Math.max(0, x + dt)))) || undefined;
      // le début d'une partie garde sa valeur exacte (le temps affiché est tronqué à la seconde) : un décalage de ±0,5 s
      // la suit donc toujours, même si l'affichage ne change qu'une fois sur deux
      if (p.t != null && (!c || !c.ids || c.ids.includes(p.id))) p.t = tmR(Math.max(0, p.t + dt));
    }
    for (const p of d.parts) for (const l of p.lines || []) if (!l.tm) delete l.tm;
  });
}
const lrSec = v => (v > 0 ? '+' : v < 0 ? '−' : '') + String(Math.abs(Math.round(v * 10) / 10)).replace('.', ',') + ' s';

Object.assign(A, {
  lropen: () => lrOpen(),
  lrnew: () => {
    closeModal();
    lrOpen('new', '');
    setTimeout(() => $('#lrq') && $('#lrq').focus(), 60);
  },
  lrlang: () => {
    if (typeof lgAddRead === 'function') lgAddRead();
    lrOpen('lang');
  },
  lrlangback: () => {
    S.lr = null;
    lgAddPaste();
  },
  lrgo: () => lrGo(),
  lrpick: b => lrPick(+b.dataset.i),
  lrback: () => {
    if (!S.lr) return lrClose();
    lrModal();
  },
  lrclose: () => lrClose(),
  lrdiff: () => {
    const g = S.lr;
    if (!g || !g.plan) return;
    lrView('Différences', 'Ta chanson et les paroles de LRCLIB, ligne par ligne', 'lrrep', lrDiffHTML(g.plan.diff, g.fix));
  },
  lrfxmode: () => {
    const g = S.lr;
    if (!g || !g.plan) return;
    g.fix = g.fix && g.fix.on ? { on: false, sel: new Set() } : { on: true, sel: new Set() };
    lrView('Différences', 'Ta chanson et les paroles de LRCLIB, ligne par ligne', 'lrrep', lrDiffHTML(g.plan.diff, g.fix));
  },
  lrfxrow: b => {
    const g = S.lr,
      i = +b.dataset.i;
    if (!g || !g.fix) return;
    g.fix.sel.has(i) ? g.fix.sel.delete(i) : g.fix.sel.add(i);
    lrFixSync();
  },
  lrfxall: () => lrFixPick(() => true),
  lrfxwords: () => lrFixPick(r => r.k === 'chg'),
  lrfxnone: () => lrFixPick(() => false),
  lrfxgo: () => lrFixApply(),
  lrrep: () => (S.lr && S.lr.plan ? lrReport() : lrClose()),
  lrapply: () => lrApply(),
  lrcal: () => lrCalStart(null),
  lrcalnow: () => {
    const l = lrCalLine();
    if (!l) return;
    if (!YTP || !YTP.getCurrentTime) return toast('Le lecteur se charge…');
    const t = l.tm.find(x => x != null),
      dt = tmR(Math.max(0, curT() - LR_REACT) - t);
    if (Math.abs(dt) < 0.05) return toast('Le minutage tombait déjà juste');
    lrShift(dt);
    toast('Minutage décalé de ' + lrSec(dt));
  },
  lrcaltest: () => {
    const l = lrCalLine();
    if (!l || !YTP || !YTP.seekTo) return toast('Le lecteur se charge…');
    YTP.seekTo(Math.max(0, l.tm.find(x => x != null) - 2), true);
    YTP.playVideo();
  },
  lrshift: b => {
    const dt = +b.dataset.d;
    lrShift(dt);
    toast('Minutage décalé de ' + lrSec(dt));
  },
  lrcalend: () => {
    E.lrCal = null;
    rEditBody();
  }
});
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.classList && e.target.classList.contains('lrdr') && e.target.dataset.a === 'lrfxrow') {
    e.preventDefault();
    return A.lrfxrow(e.target);
  }
  if (e.key === 'Enter' && e.target && e.target.id === 'lrq') {
    e.preventDefault();
    lrGo();
  }
});

/* ---------- Lecture : suivre la vidéo ligne par ligne (étape 2) ----------
   Quand la chanson affichée a des lignes minutées, la vidéo de lecture (#vid, js/09-menus.js) utilise le lecteur
   YouTube pilotable plutôt qu'une simple fenêtre : on sait alors où en est la vidéo. Toutes les 200 ms, la ligne en
   cours est mise en valeur (.lnow) et, si « Suivre » est actif (S.prefs.lsFollow, actif par défaut), la page défile
   pour la garder en vue (en vertical comme en horizontal ; pas sur scène, où l'on tourne les pages soi-même).
   Faire défiler à la main suspend le suivi quelques secondes. Un appui long sur une ligne minutée lance la vidéo
   à cette ligne (au passage le plus proche du moment en cours). */
let RYT = null,
  lsTimer = 0,
  lsKey = '',
  lsHold = 0,
  lsIdxC = null;
const LS_HOLD = 6000; // suivi suspendu après un défilement à la main
const lsOn = () => S.prefs.lsFollow !== '0';
/* la chanson (telle qu'affichée) a-t-elle des lignes minutées ? */
function lsHas(s) {
  return !!(s && s.parts && s.parts.some(p => (p.lines || []).some(l => l.k === 'l' && l.tm && l.tm.some(x => x != null))));
}
const lsFollowBtn = cls =>
  cls
    ? `<button class="ib lsf${lsOn() ? ' on' : ''}" data-a="lsfollow" aria-pressed="${lsOn()}" title="Suivre la vidéo ligne par ligne" aria-label="Suivre la vidéo ligne par ligne">${ic('scroll')}</button>`
    : `<button class="lsf${lsOn() ? ' on' : ''}" data-a="lsfollow" aria-pressed="${lsOn()}" aria-label="Suivre la vidéo ligne par ligne">${ic(lsOn() ? 'check' : 'scroll')}Suivre</button>`;
/* passages minutés de la chanson affichée, dans l'ordre du temps : [{ t, pi, li }] */
function lsIdx() {
  const s = lgView(cur());
  if (!s) return [];
  const k = s.id + '|' + s.updated + '|' + (s._lgb ? 'b' : 'a');
  if (lsIdxC && lsIdxC.k === k) return lsIdxC.v;
  const v = [];
  s.parts.forEach((p, pi) =>
    (p.lines || []).forEach((l, li) => {
      if (l.k === 'l' && l.tm) l.tm.forEach((t, k) => t != null && v.push({ t, pi, li, k, wd: wdSan(l.wd, l.text), text: l.text }));
    })
  );
  v.sort((a, b) => a.t - b.t);
  lsIdxC = { k, v };
  return v;
}
/* passage en cours au temps t (ou null : avant la première ligne, ou longue pause instrumentale) */
function lsAt(v, t) {
  let lo = 0,
    hi = v.length - 1,
    r = -1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (v[m].t <= t + 0.15) (r = m), (lo = m + 1);
    else hi = m - 1;
  }
  if (r < 0) return null;
  const nx = v[r + 1];
  if (t - v[r].t > 12 && (!nx || nx.t - v[r].t > 12)) return null;
  return v[r];
}
function lsStart(id, t) {
  lsStop();
  loadYT()
    .then(() => {
      if (!S.vid || S.vid.id !== id || !$('#rytp')) return;
      RYT = new YT.Player('rytp', {
        videoId: id,
        host: 'https://www.youtube-nocookie.com',
        playerVars: { start: t, autoplay: 1, playsinline: 1, rel: 0, modestbranding: 1 },
        events: { onError: () => toast('Cette vidéo refuse d’être lue hors de YouTube : ouvre-la dans YouTube') }
      });
      lsTimer = setInterval(lsTick, 100);
    })
    .catch(() => {
      // YouTube injoignable : simple fenêtre, sans suivi
      const el = $('#rytp');
      if (el && S.vid && S.vid.id === id) el.outerHTML = vidFrame(id, t);
    });
}
function lsStop() {
  clearInterval(lsTimer);
  lsTimer = 0;
  try {
    RYT && RYT.destroy();
  } catch (e) {}
  RYT = null;
  lsKey = '';
  $$('#songc .lnow').forEach(e => e.classList.remove('lnow'));
}
/* la vidéo demandée est déjà dans le lecteur pilotable : on s'y déplace */
function lsSeek(sid, id, t) {
  if (!RYT || !RYT.seekTo || !S.vid || S.vid.sid !== sid || S.vid.id !== id || $('#vid').hidden) return false;
  RYT.seekTo(Math.max(0, t), true);
  RYT.playVideo();
  lsHold = 0;
  return true;
}
const lsTime = () => {
  try {
    return RYT && RYT.getCurrentTime ? RYT.getCurrentTime() || 0 : 0;
  } catch (e) {
    return 0;
  }
};
function lsTick() {
  if (!RYT || S.view !== 'song' || !S.vid || S.vid.sid !== (cur() && cur().id)) return;
  const v = lsIdx(),
    t = lsTime(),
    o = lsAt(v, t),
    k = o ? o.pi + ':' + o.li + ':' + o.k : '',
    el = o ? tmEl(o) : null; // reprises dépliées : la copie du passage (js/44-reprises-defilement.js)
  for (const e of $$('#songc .lnow')) if (e !== el) e.classList.remove('lnow');
  if (el && !el.classList.contains('lnow')) el.classList.add('lnow');
  if (el && o.wd) lsWords(el, o, t);
  const playing = RYT.getPlayerState && RYT.getPlayerState() === 1;
  if (k === lsKey) return;
  lsKey = k;
  if (o) rpFollow(o); // bandeaux « Reprendre » : passage en cours
  if (!el || !playing || !lsOn() || Date.now() < lsHold || S.stage) return;
  if (S.scroll) {
    stopScroll(); // le suivi remplace le défilement à vitesse fixe
    if (typeof rTools === 'function') rTools();
  }
  lsShow(el);
}
/* mot à mot : les mots de la ligne en cours s'allument au fil du chant (.kw.on, le mot chanté : .kw.cur).
   Les mots sont entourés une fois, à la première activation de la ligne (le texte des paroles, hors accords,
   est exactement celui de la ligne : on le découpe aux mêmes endroits). */
function lsWrap(el, text) {
  if (el.dataset.kw) return el.dataset.kw === '1';
  el.dataset.kw = '0';
  if (el.classList.contains('vxl')) return false; // voix secondaires : pas de mot à mot
  const nodes = [];
  const walk = n => {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) {
        if (c.data !== '\u200b') nodes.push(c);
      } else if (c.nodeType === 1 && !c.matches('b, .rps, .rpe, .lgsub, .lnn, .cmk, button, svg')) walk(c);
    }
  };
  walk(el);
  if (nodes.map(n => n.data).join('') !== text) return false;
  const toks = [],
    re = /\S+/g;
  let m;
  while ((m = re.exec(text))) toks.push([m.index, m.index + m[0].length]);
  let off = 0;
  for (const n of nodes) {
    const s0 = off,
      s1 = off + n.data.length,
      frag = document.createDocumentFragment();
    let p = s0;
    toks.forEach(([a, b], i) => {
      const x = Math.max(a, s0),
        y = Math.min(b, s1);
      if (x >= y) return;
      if (x > p) frag.appendChild(document.createTextNode(text.slice(p, x)));
      const sp = document.createElement('span');
      sp.className = 'kw';
      sp.dataset.w = i;
      sp.textContent = text.slice(x, y);
      frag.appendChild(sp);
      p = y;
    });
    if (p < s1) frag.appendChild(document.createTextNode(text.slice(p, s1)));
    n.replaceWith(frag);
    off = s1;
  }
  el.dataset.kw = '1';
  return true;
}
function lsWords(el, o, t) {
  if (!lsWrap(el, o.text)) return;
  let last = -1,
    prev = 0;
  const on = o.wd.map((d, i) => {
    const s = d == null ? prev : o.t + d;
    prev = s;
    const ok = s <= t + 0.05;
    if (ok) last = i;
    return ok;
  });
  for (const sp of el.querySelectorAll('.kw')) {
    const i = +sp.dataset.w;
    sp.classList.toggle('on', !!on[i]);
    sp.classList.toggle('cur', i === last);
  }
}
/* garde la ligne en vue : vers le tiers haut de l'écran (sous la vidéo et la barre du haut) */
function lsShow(el) {
  const hz = typeof flowEl === 'function' && flowEl();
  if (hz) {
    const r = el.getBoundingClientRect(),
      b = hz.getBoundingClientRect();
    if (r.left < b.left || r.right > b.right) flowGoto(el, true);
    return;
  }
  const top = ($('#stk') || { offsetHeight: 0 }).offsetHeight,
    r = el.getBoundingClientRect(),
    room = innerHeight - top,
    want = top + room * 0.3;
  if (r.top < top + 8 || r.bottom > top + room * 0.75) window.scrollBy({ top: r.top - want, behavior: 'smooth' });
}
for (const ev of ['wheel', 'touchmove']) addEventListener(ev, () => RYT && (lsHold = Date.now() + LS_HOLD), { passive: true });
addEventListener('keydown', e => {
  if (RYT && /^(Arrow(Up|Down)|Page(Up|Down)|Home|End| )$/.test(e.key)) lsHold = Date.now() + LS_HOLD;
});

/* appui long sur une ligne minutée : la vidéo à cette ligne */
let lsLP = null,
  lsNoClick = 0,
  lsSelT = 0;
const lsSelOff = () => {
  clearTimeout(lsSelT);
  lsSelT = setTimeout(() => !lsLP && document.body.classList.remove('lslp'), 700);
};
document.addEventListener(
  'pointerdown',
  e => {
    if (S.view !== 'song' || S.annot || S.learn || e.button > 0) return;
    const el = e.target.closest && e.target.closest('#songc .sb .ln[data-pi]');
    if (!el) return;
    const s = lgView(cur()),
      l = s && s.parts[+el.dataset.pi] && s.parts[+el.dataset.pi].lines[+el.dataset.li];
    if (!l || !l.tm || !ytId(s.yt)) return;
    clearTimeout(lsLP && lsLP.tm);
    // pas de sélection du texte sous le doigt pendant l'appui (retirée au relâcher, js/41 lsCancel)
    clearTimeout(lsSelT);
    document.body.classList.add('lslp');
    lsLP = {
      x: e.clientX,
      y: e.clientY,
      tm: setTimeout(() => {
        lsLP = null;
        lsNoClick = Date.now();
        try {
          getSelection().removeAllRanges();
        } catch (e) {}
        const now = RYT ? lsTime() : 0,
          ts = l.tm.filter(x => x != null),
          t = RYT ? ts.reduce((a, b) => (Math.abs(b - now) < Math.abs(a - now) ? b : a)) : ts[0];
        if (navigator.vibrate) navigator.vibrate(15);
        lsHold = 0;
        lsKey = '';
        if (!lsSeek(s.id, ytId(s.yt), Math.max(0, t - 0.3))) playAt(t);
      }, 500)
    };
  },
  true
);
const lsCancel = e => {
  if (e.type !== 'pointermove') lsSelOff();
  if (!lsLP) return;
  if (e.type === 'pointermove' && Math.hypot(e.clientX - lsLP.x, e.clientY - lsLP.y) < 10) return;
  clearTimeout(lsLP.tm);
  lsLP = null;
  lsSelOff();
};
document.addEventListener('selectstart', e => {
  if (lsLP || Date.now() - lsNoClick < 700) e.preventDefault();
});
for (const ev of ['pointermove', 'pointerup', 'pointercancel']) document.addEventListener(ev, lsCancel, true);
// l'appui long ne doit ni ouvrir les outils ni montrer le menu du navigateur
document.addEventListener(
  'click',
  e => {
    if (Date.now() - lsNoClick < 700) {
      e.stopPropagation();
      e.preventDefault();
    }
  },
  true
);
document.addEventListener('contextmenu', e => {
  if (Date.now() - lsNoClick < 700 || (lsLP && e.target.closest && e.target.closest('#songc .sb .ln'))) e.preventDefault();
});

Object.assign(A, {
  lsfollow: () => {
    S.prefs.lsFollow = lsOn() ? '0' : '1';
    savePrefs();
    lsHold = 0;
    lsKey = '';
    for (const b of $$('#vid .lsf')) {
      b.classList.toggle('on', lsOn());
      b.setAttribute('aria-pressed', lsOn());
      if (!b.classList.contains('ib')) b.innerHTML = ic(lsOn() ? 'check' : 'scroll') + 'Suivre';
    }
    toast(lsOn() ? 'La page suit la vidéo' : 'La page ne suit plus la vidéo');
  }
});

/* ---------- Éditeur : minuter les lignes à la main (étape 2) ----------
   Pour une chanson absente de LRCLIB, ou un live : la vidéo joue, on touche « Ligne suivante » au début de chaque
   ligne (Entrée au clavier). Les passages sont pris dans l'ordre de lecture (lrOccs : parties, groupes et lignes
   répétés dépliés). Une partie sans minutage prend le début de sa première ligne. */
const ltOccs = () => lrOccs(E.draft);
function ltStart() {
  if (!E) return;
  const occ = ltOccs();
  if (!occ.length) return toast('Aucune ligne de paroles à minuter');
  let i = occ.findIndex(o => {
    const l = E.draft.parts[o.pi].lines[o.li];
    return !l.tm || l.tm[o.k] == null;
  });
  if (i < 0) i = 0;
  E.lrCal = null;
  E.lt = { i };
  if (!E.vt) openTimer();
  else rEditBody();
}
/* la barre de prise est dans la fenêtre du lecteur (#ltbar), toujours à portée de main */
function ltBarHTML() {
  if (!E || !E.lt || !E.vt) return '';
  const occ = ltOccs(),
    o = occ[E.lt.i];
  if (!o) return '';
  const l = E.draft.parts[o.pi].lines[o.li],
    has = l.tm && l.tm[o.k] != null;
  return `<div class="ltb"><p class="sm"><b>Pas à pas</b> : touche <b>Ligne suivante</b> au début de chaque ligne. Prochaine (${E.lt.i + 1}/${occ.length}) : « ${esc(l.text.trim())} »${has ? ` (déjà à ${fmtTc(l.tm[o.k])})` : ''}</p><div class="lrcb"><button class="btn acc ltgo" data-a="lttake">Ligne suivante</button><button class="btn" data-a="ltback"${E.lt.i ? '' : ' disabled'}>Revenir</button><button class="btn" data-a="ltskip">Passer</button><button class="btn" data-a="ltend">Terminé</button></div></div>`;
}
/* la ligne à minuter, repérée dans l'éditeur */
function ltMark() {
  $$('#ebody .el.lcur').forEach(e => e.classList.remove('lcur'));
  const bar = $('#ltbar'),
    h = ltBarHTML();
  if (bar && bar.innerHTML !== h) {
    bar.innerHTML = h;
    const ev = $('#evid .evh');
    if (ev) ev.hidden = !!h;
  }
  if (!E || !E.lt || !E.vt) return;
  const o = ltOccs()[E.lt.i],
    el = o && $(`#ebody .el[data-pi="${o.pi}"][data-li="${o.li}"]`);
  if (!el) return;
  el.classList.add('lcur');
  clearTimeout(ltMark.tm);
  ltMark.tm = setTimeout(() => ltSee(el), 80); // après le recalage de l'éditeur (edAnchor)
}
function ltSee(el) {
  if (!el.isConnected) return;
  // entre la barre de l'éditeur et le lecteur (en bas sur téléphone)
  const r = el.getBoundingClientRect(),
    top = typeof edH === 'function' ? edH() : 0,
    ev = $('#evid'),
    bot = ev && !ev.classList.contains('vfl') ? ev.getBoundingClientRect().top : innerHeight;
  if (r.top < top + 8 || r.bottom > bot - 8)
    window.scrollBy({ top: r.top - top - Math.max(8, (bot - top) * 0.25), behavior: 'smooth' });
}
function ltTake() {
  if (!E || !E.lt) return;
  if (!YTP || !YTP.getCurrentTime) return toast('Le lecteur se charge…');
  const occ = ltOccs(),
    o = occ[E.lt.i];
  if (!o) return;
  const t = tmR(Math.max(0, curT() - LR_REACT)),
    p = E.draft.parts[o.pi],
    firstOfPart = o.r === 0 && !occ.some((x, j) => j < E.lt.i && x.pi === o.pi),
    l0 = p.lines[o.li],
    old = l0.tm && l0.tm[o.k] != null ? l0.tm[o.k] : null;
  E.tmSh = null;
  mut(() => {
    const l = p.lines[o.li],
      a = (l.tm || []).slice();
    while (a.length < o.k) a.push(null);
    a[o.k] = t;
    l.tm = tmSan(a);
    if (firstOfPart && p.t == null) p.t = Math.floor(t);
    E.lt.i++;
  });
  // reprise d'une ligne déjà minutée : décaler la suite d'autant ?
  if (old != null && tmMode()) tmShiftOffer({ pi: o.pi, li: o.li, k: o.k, d: t - old });
  if (E.lt.i >= occ.length) {
    E.lt = null;
    toast('Toutes les lignes sont minutées');
    rEditBody();
  }
}
Object.assign(A, {
  ltopen: () => ltStart(),
  lttake: () => ltTake(),
  ltskip: () => {
    if (!E || !E.lt) return;
    E.lt.i++;
    if (E.lt.i >= ltOccs().length) E.lt = null;
    rEditBody();
  },
  ltback: () => {
    if (!E || !E.lt || !E.lt.i) return;
    E.lt.i--;
    const o = ltOccs()[E.lt.i],
      l = o && E.draft.parts[o.pi].lines[o.li],
      t = l && l.tm && l.tm[o.k];
    // la vidéo repart juste avant la ligne à reprendre
    if (t != null && YTP && YTP.seekTo) YTP.seekTo(Math.max(0, tmR(t - 3)), true);
    rEditBody();
  },
  ltend: () => {
    if (!E) return;
    E.lt = null;
    rEditBody();
  }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !E || !E.lt || !E.vt || S.view !== 'edit' || !$('#modal').hidden) return;
  if (e.target.closest && e.target.closest('input,textarea,select,[contenteditable]')) return;
  e.preventDefault();
  ltTake();
});

/* ---------- Mode d'édition « Minutage » (5.54) ----------
   Quatrième mode de l'éditeur (E.mode = 'timing'), entre Paroles et Texte : tout le minutage au même endroit.
   - En tête : Importer (LRCLIB), Pas à pas (Ligne suivante au début de chaque ligne), Caler sur la vidéo,
     décaler tout de ±0,5 s, effacer le minutage des lignes.
   - Le lecteur vidéo s'ouvre avec « Ouvrir la vidéo » (ou Caler, Pas à pas) et reste ouvert d'un mode à l'autre.
   - Chaque partie : son début (modifiable, Prendre, Écouter) ; chaque ligne de paroles : le début de chacun de ses
     passages (ligne ×2, partie ×2…), modifiable au clavier (« 1:02.35 »), Prendre et Écouter avec le lecteur ;
     la pastille « mots » signale le mot à mot.
   Les autres modes n'ont plus rien de minutage. */
const tmMode = () => !!E && E.mode === 'timing';
/* « 1:02.35 », « 62.35 », « 1:02 » → secondes ; '' → null ; sinon NaN */
function tmParse(v) {
  v = String(v || '')
    .trim()
    .replace(',', '.');
  if (!v || v === '-') return null;
  let m = v.match(/^(\d{1,3}):(\d{1,2}(?:\.\d{1,2})?)$/);
  if (m && +m[2] < 60) return tmR(+m[1] * 60 + parseFloat(m[2]));
  m = v.match(/^\d{1,4}(?:\.\d{1,2})?$/);
  if (m) return tmR(parseFloat(v));
  return NaN;
}
/* nombre de passages de chaque ligne (Map ligne → n), dans l'ordre de lecture */
function tmCounts(d) {
  const n = new Map();
  for (const o of lrOccs(d)) {
    const l = d.parts[o.pi].lines[o.li];
    n.set(l, Math.max(n.get(l) || 0, o.k + 1));
  }
  return n;
}
function tmBarHTML(d) {
  const yt = !!ytId(d.yt),
    has = !!lrFirst(d);
  return `<div class="tmbar">${
    yt
      ? ''
      : `<div class="banner"><span>Ajoute le lien YouTube dans les infos de la chanson pour minuter avec la vidéo.</span><button class="btn" data-a="infoopen">Infos</button></div>`
  }<div class="lrrow">${yt && !E.vt ? `<button class="btn" data-a="edvt">${ic('video')}Ouvrir la vidéo</button>` : ''}<button class="btn" data-a="lropen">${ic('download')}Importer (LRCLIB)</button>${yt ? `<button class="btn" data-a="ltopen">${ic('clock')}Pas à pas</button>` : ''}${yt && has ? `<button class="btn" data-a="lrcal">${ic('refresh')}Caler</button>` : ''}${has ? `<button class="btn" data-a="lrshift" data-d="-0.5" aria-label="Avancer tout le minutage d’une demi-seconde">−0,5 s</button><button class="btn" data-a="lrshift" data-d="0.5" aria-label="Retarder tout le minutage d’une demi-seconde">+0,5 s</button><button class="btn${E.tmSc ? ' on' : ''}" data-a="tmsc">${ic('move')}Recaler</button><button class="btn" data-a="tmclear">${ic('trash')}Effacer</button>` : ''}</div>${tmScHTML()}<div id="tmchk"></div></div>`;
}
function tmBodyHTML(d) {
  const cnt = tmCounts(d),
    vt = !!E.vt,
    occ = (l, pi, li, k, t) =>
      `<span class="tmg"><input type="text" class="tmi" data-pi="${pi}" data-li="${li}" data-k="${k}" value="${t == null ? '' : fmtTc(t)}" placeholder="–:––" inputmode="decimal" autocomplete="off" aria-label="Début${cnt.get(l) > 1 ? ' du passage ' + (k + 1) : ''} : ${esc(l.text.trim().slice(0, 40))}">${vt ? `<button class="ib" data-a="tmtake" data-pi="${pi}" data-li="${li}" data-k="${k}" title="Prendre le moment de la vidéo" aria-label="Prendre le moment de la vidéo">${ic('clock')}</button>${t != null ? `<button class="ib" data-a="tmplay" data-t="${t}" title="Écouter depuis ce moment" aria-label="Écouter depuis ${fmtTc(t)}">${ic('play', 1)}</button>` : ''}` : ''}</span>`;
  const parts = d.parts
    .map((p, pi) => {
      const head = `<div class="tmph"><b>${esc(p.name)}</b>${p.rep > 1 ? `<span class="rep">×${p.rep}</span>` : ''}<span class="tmg"><input type="text" class="tc" data-pf="t" data-pi="${pi}" value="${fmtT(p.t)}" placeholder="0:00" aria-label="Début de la partie ${esc(p.name)}">${vt ? `<button class="ib" data-a="vtake" data-pi="${pi}" title="Prendre le moment de la vidéo" aria-label="Prendre le moment de la vidéo">${ic('clock')}</button>${p.t != null ? `<button class="ib" data-a="vseek" data-pi="${pi}" title="Écouter depuis ${fmtT(p.t)}" aria-label="Écouter depuis ${fmtT(p.t)}">${ic('play', 1)}</button>` : ''}` : ''}</span></div>`;
      const rows = (p.lines || [])
        .map((l, li) => {
          if (!cnt.has(l)) return '';
          const n = Math.max(cnt.get(l), l.tm ? l.tm.length : 0),
            ins = Array.from({ length: n }, (_, k) => occ(l, pi, li, k, l.tm ? l.tm[k] : null)).join('');
          return `<div class="el tmr" data-pi="${pi}" data-li="${li}"><span class="tmt">${esc(l.text.trim())}${wdSan(l.wd, l.text) ? '<span class="lrp on" title="Mot à mot">mots</span>' : ''}</span><span class="tmo">${ins}</span></div>${E.tmSh && !E.tmSh.part && E.tmSh.pi === pi && E.tmSh.li === li ? tmShiftHTML() : ''}`;
        })
        .join('');
      const sh = E.tmSh && E.tmSh.part && E.tmSh.pi === pi ? tmShiftHTML() : '';
      return `<div class="ep tmp" data-pi="${pi}" style="--pc:${pcol(p)}">${head}${sh}${rows || (p.kind === 'staff' ? '' : '<p class="sm">Pas de paroles dans cette partie.</p>')}</div>`;
    })
    .join('');
  return tmBarHTML(d) + parts;
}
/* saisie d'un début de passage */
document.addEventListener('change', e => {
  const t = e.target;
  if (!t.classList || !t.classList.contains('tmi') || !tmMode()) return;
  const l = lineOf(+t.dataset.pi, +t.dataset.li),
    k = +t.dataset.k;
  if (!l) return;
  const v = tmParse(t.value);
  if (Number.isNaN(v)) {
    toast('Minutage : écris par ex. 1:02.35');
    t.value = l.tm && l.tm[k] != null ? fmtTc(l.tm[k]) : '';
    return;
  }
  const a = (l.tm || []).slice();
  while (a.length <= k) a.push(null);
  if (a[k] === v) return;
  const old = a[k];
  a[k] = v;
  snap();
  l.tm = tmSan(a) || undefined;
  if (!l.tm) delete l.tm, delete l.wd;
  t.value = v == null ? '' : fmtTc(v);
  tmMark();
  if (old != null && v != null) tmShiftOffer({ pi: +t.dataset.pi, li: +t.dataset.li, k, d: v - old });
});
Object.assign(A, {
  tmtake: b => {
    if (!YTP || !YTP.getCurrentTime) return toast('Le lecteur se charge…');
    const l = lineOf(+b.dataset.pi, +b.dataset.li),
      k = +b.dataset.k;
    if (!l) return;
    const t = tmR(Math.max(0, curT() - LR_REACT)),
      old = l.tm && l.tm[k] != null ? l.tm[k] : null;
    E.tmSh = null;
    mut(() => {
      const a = (l.tm || []).slice();
      while (a.length <= k) a.push(null);
      a[k] = t;
      l.tm = tmSan(a);
    });
    toast('Ligne : ' + fmtTc(t));
    if (old != null) tmShiftOffer({ pi: +b.dataset.pi, li: +b.dataset.li, k, d: t - old });
  },
  tmplay: b => {
    if (!YTP || !YTP.seekTo) return toast('Le lecteur se charge…');
    YTP.seekTo(Math.max(0, +b.dataset.t - 1), true);
    YTP.playVideo();
  },
  tmclear: () =>
    ask('Effacer le minutage de toutes les lignes ? Le début des parties est gardé.', 'Effacer', () => {
      mut(() => {
        for (const p of E.draft.parts) for (const l of p.lines || []) delete l.tm, delete l.wd;
      });
      E.lrCal = E.lt = null;
      rEditBody();
    })
});

/* ---------- Recalage (5.57) ----------
   1. Décaler la suite : après un changement d'un minutage déjà pris (saisie, Prendre, Pas à pas), une barre sous
      l'élément propose de décaler d'autant ses lignes / les parties suivantes (partie) ou la suite de la partie /
      toute la suite de la chanson (ligne). Les choix s'ajoutent (« et/ou ») ; chaque bouton ne sert qu'une fois.
   2. Validateur : les minutages doivent avancer dans l'ordre de lecture (début de partie, puis chaque passage de
      ses lignes) ; ceux qui reviennent en arrière sont marqués (.tmbad) et comptés en tête du mode.
   3. Recalage proportionnel : on cale le début (premier minutage) et la fin (dernier) de la chanson ou d'un groupe
      de parties ; tout ce qui est entre les deux (parties, lignes, mots) est étiré ou resserré d'autant. */

/* éléments minutés dans l'ordre de lecture : { pi, t, part: true } ou { pi, li, k, i (indice du passage), t } */
function tmSeq(d, a, b) {
  const occ = lrOccs(d),
    out = [];
  a = a == null ? 0 : a;
  b = b == null ? d.parts.length - 1 : b;
  let oi = 0;
  for (let pi = 0; pi < d.parts.length; pi++) {
    const p = d.parts[pi],
      inR = pi >= a && pi <= b;
    if (inR) out.push({ pi, part: true, t: p.t == null ? null : p.t });
    for (; oi < occ.length && occ[oi].pi === pi; oi++) {
      const o = occ[oi],
        l = p.lines[o.li];
      if (inR) out.push({ pi, li: o.li, k: o.k, i: oi, t: l.tm && l.tm[o.k] != null ? l.tm[o.k] : null });
    }
  }
  return out;
}
/* minutages qui reviennent en arrière : clés « p<pi> » et « l<pi>.<li>.<k> » → minutage précédent */
const tmKey = x => (x.part ? 'p' + x.pi : `l${x.pi}.${x.li}.${x.k}`);
function tmCheck(d) {
  const bad = new Map();
  let prev = null;
  for (const x of tmSeq(d)) {
    if (x.t == null) continue;
    // le début d'une partie est en secondes entières : il peut précéder sa première ligne de moins d'une seconde
    if (prev && x.t < prev.t - (prev.part || x.part ? 0.999 : 0.001)) bad.set(tmKey(x), prev.t);
    else prev = x;
  }
  return bad;
}
function tmMark() {
  if (!tmMode() || E.lrp) return;
  const bad = tmCheck(E.draft);
  $$('#ebody .tmi, #ebody .tmph .tc').forEach(el => {
    const k = el.classList.contains('tc') ? 'p' + el.dataset.pi : `l${el.dataset.pi}.${el.dataset.li}.${el.dataset.k}`,
      b = bad.get(k);
    el.classList.toggle('tmbad', b != null);
    if (b != null) el.title = `Avant le minutage précédent (${fmtTc(b)}) : vérifie l’ordre`;
    else el.removeAttribute('title');
  });
  const box = $('#tmchk');
  if (box)
    box.innerHTML = bad.size
      ? `<div class="banner tmwarn"><span><b>${bad.size} minutage${bad.size > 1 ? 's' : ''} pas dans l’ordre</b> : ${bad.size > 1 ? 'ils reviennent' : 'il revient'} avant le précédent.</span><button class="btn" data-a="tmbadgo">Voir</button></div>`
      : '';
}

/* ---- 1. décaler la suite ---- */
function tmShiftOffer(w) {
  if (!w || !w.d || Math.abs(w.d) < 0.005) return;
  E.tmSh = { ...w, done: [] };
  const old = $('#ebody .tmsh');
  if (old) old.remove();
  const row = w.part ? $(`#ebody .ep.tmp[data-pi="${w.pi}"] .tmph`) : $(`#ebody .el.tmr[data-pi="${w.pi}"][data-li="${w.li}"]`);
  if (row) row.insertAdjacentHTML('afterend', tmShiftHTML());
}
function tmShiftHTML() {
  const s = E.tmSh;
  if (!s) return '';
  const d = E.draft,
    n = tmShiftTargets(s),
    b = (w, lab) => (n[w] ? `<button class="btn${s.done.includes(w) ? ' on' : ''}" data-a="tmshapply" data-w="${w}"${s.done.includes(w) ? ' disabled' : ''}>${lab} (${n[w]})</button>` : '');
  const btns = s.part
    ? b('plines', 'Ses lignes') + b('pnext', 'Les parties suivantes')
    : b('lpart', 'La suite de la partie') + b('lall', 'Toute la suite');
  if (!btns) return '';
  return `<div class="tmsh"><p class="sm">${esc(s.part ? d.parts[s.pi].name : 'Ligne')} : <b>${lrSec(s.d)}</b>. Décaler aussi d’autant :</p><div class="lrrow">${btns}<button class="ib" data-a="tmshno" aria-label="Ne rien décaler" title="Ne rien décaler">${ic('x')}</button></div></div>`;
}
/* ce que chaque choix décale : { w → nombre de minutages } et, avec run, le fait */
function tmShiftTargets(s, run) {
  const d = E.draft,
    seq = tmSeq(d),
    me = s.part ? -1 : seq.findIndex(x => !x.part && x.pi === s.pi && x.li === s.li && x.k === s.k),
    pick = {
      plines: x => s.part && !x.part && x.pi === s.pi,
      pnext: x => s.part && x.pi > s.pi,
      lpart: (x, j) => !s.part && j > me && x.pi === s.pi && !x.part,
      lall: (x, j) => !s.part && j > me
    },
    n = {};
  for (const w in pick) {
    if (run && run !== w) continue;
    // après « la suite de la partie », « toute la suite » ne redécale pas ces lignes
    const xs = seq.filter((x, j) => x.t != null && pick[w](x, j) && !(w === 'lall' && s.done.includes('lpart') && pick.lpart(x, j)));
    n[w] = xs.length;
    if (!run) continue;
    for (const x of xs) {
      if (x.part) d.parts[x.pi].t = Math.max(0, Math.floor(x.t + s.d + 0.5));
      else {
        const l = d.parts[x.pi].lines[x.li];
        l.tm = tmSan(l.tm.map((v, k) => (k === x.k && v != null ? Math.max(0, v + s.d) : v))) || undefined;
      }
    }
  }
  return n;
}

/* ---- 3. recalage proportionnel ---- */
function tmScRange() {
  const c = E.tmSc,
    seq = tmSeq(E.draft, c.a, c.b).filter(x => x.t != null);
  if (!seq.length) return null;
  let s = seq[0],
    e = seq[0];
  for (const x of seq) {
    if (x.t < s.t) s = x;
    if (x.t > e.t) e = x;
  }
  return { seq, s, e };
}
const tmLabel = x => {
  const p = E.draft.parts[x.pi];
  return x.part ? `début de ${p.name}` : `« ${p.lines[x.li].text.trim().slice(0, 50)} »`;
};
function tmScHTML() {
  const c = E.tmSc,
    d = E.draft;
  if (!c) return '';
  const R = tmScRange(),
    opts = sel => d.parts.map((p, i) => `<option value="${i}"${i === sel ? ' selected' : ''}>${esc(p.name)}</option>`).join(''),
    vt = !!E.vt,
    row = (w, x, lab) =>
      `<div class="tmscr"><span class="sm">${lab} : ${esc(tmLabel(x))}, ${fmtTc(x.t)} →</span><span class="tmg"><input type="text" class="tmsci" id="tmsc${w}" value="${c[w] != null ? fmtTc(c[w]) : ''}" placeholder="${fmtTc(x.t)}" inputmode="decimal" autocomplete="off" aria-label="${lab} : nouveau minutage">${vt ? `<button class="ib" data-a="tmsctake" data-w="${w}" title="Prendre le moment de la vidéo" aria-label="Prendre le moment de la vidéo">${ic('clock')}</button><button class="ib" data-a="tmplay" data-t="${x.t}" title="Écouter depuis l’ancien minutage" aria-label="Écouter depuis ${fmtTc(x.t)}">${ic('play', 1)}</button>` : ''}</span></div>`;
  return `<div class="banner tmsc"><div><p><b>Recaler proportionnellement</b></p><p class="sm">Cale le début et la fin : tout ce qui est entre les deux (parties, lignes, mots) s’étire ou se resserre d’autant.</p>
  <div class="tmscp"><label class="sm">De <select id="tmsca">${opts(c.a)}</select></label><label class="sm">à <select id="tmscb">${opts(c.b)}</select></label></div>
  ${R && R.s !== R.e ? row('s', R.s, 'Début') + row('e', R.e, 'Fin') : '<p class="sm">Il faut au moins deux minutages dans ces parties.</p>'}
  ${c.b < d.parts.length - 1 ? `<label class="mi sm"><input type="checkbox" id="tmscnext"${c.next ? ' checked' : ''}> Décaler aussi la suite de la chanson comme la fin</label>` : ''}
  <div class="lrrow"><button class="btn acc" data-a="tmscgo"${R && R.s !== R.e ? '' : ' disabled'}>Recaler</button><button class="btn" data-a="tmscno">Annuler</button></div></div></div>`;
}
function tmScApply() {
  const c = E.tmSc,
    d = E.draft,
    R = tmScRange();
  if (!R || R.s === R.e) return;
  const s0 = R.s.t,
    e0 = R.e.t,
    s1 = c.s != null ? c.s : s0,
    e1 = c.e != null ? c.e : e0;
  if (e1 <= s1) return toast('La fin doit venir après le début');
  const f = (e1 - s1) / (e0 - s0),
    map = t => Math.max(0, s1 + (t - s0) * f),
    lines = new Set();
  mut(() => {
    for (const x of R.seq) {
      if (x.part) d.parts[x.pi].t = Math.max(0, Math.floor(map(x.t) + 0.5));
      else {
        const l = d.parts[x.pi].lines[x.li];
        l.tm = tmSan(l.tm.map((v, k) => (k === x.k && v != null ? map(v) : v))) || undefined;
        lines.add(l);
      }
    }
    // mot à mot : relatif au début de la ligne, il s'étire aussi
    for (const l of lines) if (l.wd) l.wd = wdSan(l.wd.map(v => (v == null ? null : v * f)), l.text) || undefined;
    // la suite de la chanson suit la fin
    if (c.next && c.b < d.parts.length - 1) {
      const dt = e1 - e0;
      for (const x of tmSeq(d, c.b + 1, d.parts.length - 1)) {
        if (x.t == null) continue;
        if (x.part) d.parts[x.pi].t = Math.max(0, Math.floor(x.t + dt + 0.5));
        else {
          const l = d.parts[x.pi].lines[x.li];
          l.tm = tmSan(l.tm.map((v, k) => (k === x.k && v != null ? Math.max(0, v + dt) : v))) || undefined;
        }
      }
    }
    for (const p of d.parts) for (const l of p.lines || []) if (!l.tm) delete l.tm, delete l.wd;
    E.tmSc = null;
  });
  toast(`Recalé : ×${String(Math.round(f * 1000) / 1000).replace('.', ',')}`);
}

document.addEventListener('change', e => {
  const t = e.target;
  if (!E || !E.tmSc || !t.id || !tmMode()) return;
  const c = E.tmSc;
  if (t.id === 'tmsca' || t.id === 'tmscb') {
    c[t.id === 'tmsca' ? 'a' : 'b'] = +t.value;
    if (c.a > c.b) t.id === 'tmsca' ? (c.b = c.a) : (c.a = c.b);
    c.s = c.e = null;
    rEditBody();
  } else if (t.id === 'tmscnext') c.next = t.checked;
  else if (t.id === 'tmscs' || t.id === 'tmsce') {
    const v = tmParse(t.value);
    if (Number.isNaN(v)) {
      toast('Minutage : écris par ex. 1:02.35');
      t.value = '';
      return;
    }
    c[t.id === 'tmscs' ? 's' : 'e'] = v;
    t.value = v == null ? '' : fmtTc(v);
  }
});

Object.assign(A, {
  tmshapply: b => {
    const s = E && E.tmSh,
      w = b.dataset.w;
    if (!s || s.done.includes(w)) return;
    snap();
    tmShiftTargets(s, w);
    for (const p of E.draft.parts) for (const l of p.lines || []) if (!l.tm) delete l.tm, delete l.wd;
    s.done.push(w);
    // « toute la suite » contient « la suite de la partie », et inversement « ses lignes » ne gêne pas « les parties suivantes »
    if (w === 'lall') s.done.push('lpart');
    rEditBody();
    toast('Décalé : ' + lrSec(s.d));
  },
  tmshno: () => {
    E.tmSh = null;
    const el = $('#ebody .tmsh');
    if (el) el.remove();
  },
  tmbadgo: () => {
    const el = $('#ebody .tmbad');
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    setTimeout(() => el.focus({ preventScroll: true }), 300);
  },
  tmsc: () => {
    E.tmSh = null;
    E.tmSc = E.tmSc ? null : { a: 0, b: E.draft.parts.length - 1, s: null, e: null, next: true };
    rEditBody();
    if (E.tmSc) window.scrollTo({ top: 0, behavior: 'smooth' });
  },
  tmscno: () => {
    E.tmSc = null;
    rEditBody();
  },
  tmsctake: b => {
    if (!YTP || !YTP.getCurrentTime) return toast('Le lecteur se charge…');
    E.tmSc[b.dataset.w] = tmR(Math.max(0, curT() - LR_REACT));
    rEditBody();
  },
  tmscgo: () => {
    // une valeur tapée sans quitter le champ compte aussi
    for (const w of ['s', 'e']) {
      const el = $('#tmsc' + w);
      if (el && el.value.trim()) {
        const v = tmParse(el.value);
        if (!Number.isNaN(v)) E.tmSc[w] = v;
      }
    }
    tmScApply();
  }
});
