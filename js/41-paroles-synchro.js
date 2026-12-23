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
/* minutage proposé pour la chanson d : { tm: Map(ligne → tm), parts: Map(pi → début), stats } */
function lrPlan(d, lrcText) {
  const lrc = lrcParse(lrcText),
    occ = lrOccs(d),
    a = lrAlign(occ, lrc),
    tm = new Map(),
    first = new Map(),
    used = new Set();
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
        t = tmR(L.t + (dur * acc) / tot),
        l = d.parts[o.pi].lines[o.li];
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
    parts: first,
    lines,
    stats: {
      total: lines.length,
      ok: lines.filter(x => x.ok).length,
      lrc: lrc.length,
      unused: lrc.length - used.size
    }
  };
}

/* ---------- fenêtre d'import ---------- */
const lrDur = v => (v > 0 ? fmtT(Math.round(v)) : '');
function lrOpen() {
  if (!E || !E.draft) return;
  if (E.mode === 'text' && !applyText()) return;
  const d = E.draft,
    q = lrDefQ(d.title, d.artist);
  S.lr = { q, res: null, err: '' };
  lrModal();
  if (q) lrGo();
  else setTimeout(() => $('#lrq') && $('#lrq').focus(), 50);
}
function lrModal() {
  const g = S.lr;
  let body;
  if (g.err) body = `<p class="sm lrmsg">${esc(g.err)}</p>`;
  else if (!g.res) body = `<p class="sm lrmsg">${g.busy ? 'Recherche…' : ''}</p>`;
  else if (!g.res.length)
    body = `<p class="sm lrmsg">Rien trouvé. Essaie avec moins de mots, ou le titre seul.</p>`;
  else
    body = g.res
      .map((x, i) => {
        const syn = !!x.syncedLyrics,
          pills = syn
            ? `<span class="lrp on">Synchro par ligne</span>${x.hasWordSync ? '<span class="lrp on">Mot à mot</span>' : ''}`
            : '<span class="lrp">Paroles seules</span>';
        return `<button class="lrr" data-a="lrpick" data-i="${i}"${syn ? '' : ' disabled aria-disabled="true"'}><span class="lrt"><b>${esc(x.trackName || '')}</b><span class="sm">${esc([x.artistName, x.albumName].filter(Boolean).join(' · '))}</span><span class="lrps">${pills}</span></span><em>${esc(lrDur(x.duration))}</em></button>`;
      })
      .join('');
  modal(`${mhead('Importer le minutage', 'Paroles synchronisées de LRCLIB, base libre et collaborative')}
  <div class="lrsr"><input type="search" id="lrq" value="${esc(g.q)}" placeholder="Titre et artiste" autocomplete="off" aria-label="Chanson à chercher"><button class="btn acc" data-a="lrgo">${ic('search')}Chercher</button></div>
  <p class="sm" style="margin:6px 0 4px">Choisis l’enregistrement le plus proche de ta vidéo (même durée si possible). Tes paroles et tes accords ne changent pas : seul le minutage de chaque ligne est ajouté.</p>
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
  const d = E && E.draft;
  try {
    const res = await lrSearch(g.q, d && d.title, d && d.artist);
    // les enregistrements synchronisés d'abord
    g.res = res.map((x, i) => ({ x, i })).sort((a, b) => !!b.x.syncedLyrics - !!a.x.syncedLyrics || a.i - b.i).map(y => y.x);
  } catch (e) {
    g.err =
      e.message === 'offline'
        ? 'Pas de connexion : la recherche a besoin d’internet.'
        : e.message === 'busy'
          ? `LRCLIB reçoit trop de recherches : réessaie dans ${e.wait} s.`
          : 'LRCLIB ne répond pas. Réessaie dans un moment.';
  }
  g.busy = false;
  if (S.lr === g && !$('#modal').hidden && $('#lrq')) lrModal();
}
function lrPick(i) {
  const g = S.lr,
    x = g && g.res && g.res[i];
  if (!x || !x.syncedLyrics || !E) return;
  g.pick = x;
  g.plan = lrPlan(E.draft, x.syncedLyrics);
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
  const body = st.ok
    ? `<p class="lrbig"><b>${st.ok} ligne${st.ok > 1 ? 's' : ''} sur ${st.total}</b> ${st.ok > 1 ? 'ont' : 'a'} trouvé ${st.ok > 1 ? 'leur' : 'sa'} place.</p>${list}${st.unused ? `<p class="sm">${st.unused} ligne${st.unused > 1 ? 's' : ''} de LRCLIB ne correspond${st.unused > 1 ? 'ent' : ''} à aucune ligne de ta chanson (un refrain non recopié, par exemple).</p>` : ''}
    <label class="mi"><input type="checkbox" id="lrparts" checked> Remplir le minutage des parties avec leur première ligne</label>
    ${timed ? `<label class="mi"><input type="checkbox" id="lrover"> Remplacer le minutage déjà pris pour ${timed} partie${timed > 1 ? 's' : ''}</label>` : ''}
    ${had ? '<p class="sm">Le minutage par ligne déjà présent sera remplacé.</p>' : ''}`
    : '<p class="lrbig">Aucune ligne ne correspond.</p><p class="sm">Vérifie que c’est bien la même chanson, ou essaie un autre résultat.</p>';
  modal(`${mhead('Minutage trouvé', esc([x.trackName, x.artistName].filter(Boolean).join(' · ')) + (x.duration ? ' · ' + lrDur(x.duration) : ''), 'mclose', 'lrback')}
  ${body}
  <div class="g2" style="margin-top:12px"><button class="big" data-a="lrback">Autre résultat</button><button class="big acc" data-a="lrapply"${st.ok ? '' : ' disabled'}>Appliquer</button></div>`);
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
    for (const p of d.parts) for (const l of p.lines || []) delete l.tm;
    for (const [l, v] of P.tm) {
      const s = tmSan(v);
      if (s) l.tm = s;
    }
    if (fill)
      for (const [pi, t] of P.parts) {
        const p = d.parts[pi];
        if (p.t != null && !over) continue;
        p.t = Math.floor(t);
        ids.push(p.id);
      }
  }, false);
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
      if (p.t != null && (!c || !c.ids || c.ids.includes(p.id))) p.t = Math.max(0, Math.floor(p.t + dt + 0.5));
    }
    for (const p of d.parts) for (const l of p.lines || []) if (!l.tm) delete l.tm;
  });
}
/* pastille de l'éditeur : début de la ligne dans la vidéo */
function lrChip(l) {
  const t = l && l.k === 'l' && l.tm ? l.tm.find(x => x != null) : null;
  return t == null ? '' : `<span class="ltm" title="Début de la ligne dans la vidéo">${fmtT(t)}</span>`;
}
const lrSec = v => (v > 0 ? '+' : v < 0 ? '−' : '') + String(Math.abs(Math.round(v * 10) / 10)).replace('.', ',') + ' s';

Object.assign(A, {
  lropen: () => lrOpen(),
  lrgo: () => lrGo(),
  lrpick: b => lrPick(+b.dataset.i),
  lrback: () => {
    if (!S.lr) return closeModal();
    lrModal();
  },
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
  if (e.key === 'Enter' && e.target && e.target.id === 'lrq') {
    e.preventDefault();
    lrGo();
  }
});
