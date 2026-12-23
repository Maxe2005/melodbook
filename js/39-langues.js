/* ---------- Chansons en deux langues (specs « deux langues », étape L1) ----------
   Une seule chanson porte deux textes. Tout ce qui est musical est commun (plan, grilles, portées, nom des
   accords) ; par langue changent les paroles, la place des accords, le titre, l'artiste et la vidéo.
   - Chanson : lg = { a: langue principale, b: seconde langue, t?: titre, ar?: artiste, yt?: vidéo }
     (title, artist, yt restent ceux de la langue principale).
   - Ligne de paroles (k: 'l') : tw = { t: paroles, p: [position de chaque accord de ch, même ordre], rv?: 1 }.
     Le nom d'un accord n'est stocké qu'une fois (ch[i].c) : le changer le change dans les deux langues.
     rv : ligne à revoir (texte ou accords placés automatiquement, pas encore relus).
   - Partie : tb, minutage dans la vidéo de la seconde langue.
   - Couche perso : lgv, code de la langue affichée la dernière fois. Compte : S.prefs.lgPref, langue préférée.
   lgFix garantit les invariants (même nombre d'accords, positions croissantes) : une structure ou des accords
   différents d'une langue à l'autre sont impossibles dans les données. */
const LG_NAMES = {
  fr: 'Français',
  en: 'Anglais',
  es: 'Espagnol',
  de: 'Allemand',
  it: 'Italien',
  pt: 'Portugais'
};
const lgOk = v => typeof v === 'string' && /^[a-z]{2,3}$/.test(v);
const lgName = c => LG_NAMES[c] || String(c || '').toUpperCase();
const lgUp = c => String(c || '').toUpperCase();
/* l'article : « le français », « l'anglais » */
const lgDe = c => (/^[aeiouy]/i.test(lgName(c)) ? 'l’' : 'le ') + lgName(c).toLowerCase();
/* champ lg d'une chanson, contrôlé comme un fichier importé */
function lgSan(o) {
  if (!o || typeof o !== 'object' || !lgOk(o.b)) return null;
  const a = lgOk(o.a) ? o.a : 'fr';
  if (a === o.b) return null;
  const T = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : ''),
    r = { a, b: o.b },
    t = T(o.t, 120),
    ar = T(o.ar, 120),
    yt = T(o.yt, 300);
  if (t) r.t = t;
  if (ar) r.ar = ar;
  if (yt) r.yt = yt;
  return r;
}
/* résumé pour le comparateur et la fusion */
const lgDesc = v => (v && v.b ? `${lgUp(v.a)} · ${lgUp(v.b)}${v.t ? ' (' + v.t + ')' : ''}` : '—');

/* ---------- report automatique par syllabes (§ 5.3) ---------- */
const LG_VW = 'aeiouyàâäéèêëîïôöùûüÿæœáíóúãõ';
const LG_VRE = new RegExp('[' + LG_VW + ']+', 'giu');
/* débuts de syllabes d'un texte (groupes de voyelles ; la consonne qui précède ouvre la syllabe) */
function lgSyl(t) {
  const out = [],
    re = /[\p{L}\p{N}]+/gu;
  let m;
  while ((m = re.exec(t))) {
    const w = m[0],
      o = m.index,
      vg = [];
    let k;
    LG_VRE.lastIndex = 0;
    while ((k = LG_VRE.exec(w))) vg.push(k.index);
    if (!vg.length) {
      out.push(o);
      continue;
    }
    let end = 0; // fin du groupe de voyelles précédent
    vg.forEach((vi, j) => {
      if (!j) {
        out.push(o);
      } else {
        // consonnes entre deux voyelles : une seule ouvre la syllabe suivante ; deux se partagent, sauf
        // consonne + r ou l (« vr », « bl ») qui restent ensemble ; trois ou plus : la dernière (ou les deux)
        const cl = w.slice(end, vi).toLowerCase(),
          n = cl.length,
          liq = n >= 2 && /[rl]/.test(cl[n - 1]) && !/[rl]/.test(cl[n - 2]);
        out.push(o + vi - (n === 0 ? 0 : n === 1 ? 1 : liq ? 2 : 1));
      }
      LG_VRE.lastIndex = vi;
      end = vi + LG_VRE.exec(w)[0].length;
    });
  }
  return out;
}
/* positions des accords de la ligne src (aux positions sp) reportées dans dst : même rang de syllabe en
   proportion, accord de fin de ligne en fin de ligne, ordre gardé, deux accords jamais sur la même syllabe
   quand la ligne en a assez */
function lgMapPos(src, sp, dst) {
  const s1 = lgSyl(src),
    s2 = lgSyl(dst),
    e1 = src.replace(/\s+$/, '').length,
    e2 = dst.replace(/\s+$/, '').length,
    out = [];
  let prev = -1;
  for (const p of sp) {
    let q;
    if (!dst.trim()) q = 0;
    else if (p >= e1) q = e2;
    else if (!s1.length || !s2.length) q = Math.round((p / Math.max(1, e1)) * e2);
    else {
      let k = 0;
      while (k + 1 < s1.length && s1[k + 1] <= p) k++;
      const j = Math.min(s2.length - 1, Math.round((k / s1.length) * s2.length));
      q = s2[j];
    }
    if (q <= prev) {
      const nx = s2.find(x => x > prev);
      q = nx !== undefined && p < e1 ? nx : Math.max(q, prev);
    }
    q = Math.max(0, Math.min(dst.length, q));
    if (q < prev) q = prev;
    out.push(q);
    prev = q;
  }
  return out;
}

/* ---------- invariants ---------- */
function lgFixLine(l) {
  const n = l.ch.length,
    tw = l.tw && typeof l.tw === 'object' ? l.tw : null;
  // ligne vide ou d'accords seuls : la même dans les deux langues
  if (!String(l.text || '').trim()) {
    l.ch.sort((a, b) => a.p - b.p);
    l.tw = { t: l.text, p: l.ch.map(c => c.p) };
    return;
  }
  if (!tw) {
    l.ch.sort((a, b) => a.p - b.p);
    l.tw = {
      t: '',
      p: lgMapPos(
        l.text,
        l.ch.map(c => c.p),
        ''
      ),
      rv: 1
    };
    return;
  }
  const t = typeof tw.t === 'string' ? tw.t.replace(/[\r\n]+/g, ' ').slice(0, 500) : '';
  let p = Array.isArray(tw.p) ? tw.p.map(x => Math.floor(+x)) : null,
    rv = tw.rv ? 1 : 0;
  // ch dans l'ordre des positions, tw.p permuté de la même façon
  const idx = [...Array(n).keys()].sort((a, b) => l.ch[a].p - l.ch[b].p || a - b);
  if (idx.some((v, i) => v !== i)) {
    l.ch = idx.map(i => l.ch[i]);
    if (p && p.length === n) p = idx.map(i => p[i]);
  }
  const names = Array.isArray(tw.c) ? tw.c : null,
    okN = !names || (names.length === n && names.every((c, i) => normNC(String(c)) === l.ch[i].c)),
    okP =
      !!p &&
      p.length === n &&
      p.every((x, i) => Number.isFinite(x) && x >= 0 && x <= t.length && (!i || x >= p[i - 1]));
  if (names && !okN && Array.isArray(tw.p) && tw.p.length === names.length) {
    // accords changés depuis l'instantané (éditeur) : ceux qui restent gardent leur place dans l'autre langue
    const r = lgAlign(
      names.map(String),
      tw.p.map(x => Math.floor(+x)),
      l.ch.map(c => c.c),
      l.text,
      l.ch.map(c => c.p),
      t
    );
    p = r.p;
    if (r.rv || tw.x) rv = 1; // x : jumelle lue dans un texte, aux accords différents de la ligne
  } else if (!okN || !okP) {
    p = lgMapPos(
      l.text,
      l.ch.map(c => c.p),
      t
    );
    rv = 1;
  }
  l.tw = { t, p };
  if (Array.isArray(tw.vx) && tw.vx.length) l.tw.vx = tw.vx;
  // minutage par ligne de la seconde langue, quand elle a sa propre vidéo (js/41-paroles-synchro.js)
  if (tmSan(tw.tm) && t.trim()) l.tw.tm = tmSan(tw.tm);
  if (wdSan(tw.wd, t)) l.tw.wd = wdSan(tw.wd, t); // mot à mot de la seconde langue (ou de la principale, éditeur échangé)
  if (rv) l.tw.rv = 1;
  if (tw.ra) l.tw.ra = 1;
}
/* remet une chanson en forme : sans lg, plus aucune jumelle ; avec lg, une jumelle valide par ligne de paroles */
function lgFix(s) {
  if (!s || !Array.isArray(s.parts)) return s;
  if (s.lg) {
    const g = lgSan(s.lg);
    if (g) s.lg = g;
    else delete s.lg;
  }
  const on = !!s.lg;
  for (const p of s.parts) {
    if (!on || !(typeof p.tb === 'number' && p.tb >= 0)) delete p.tb;
    for (const l of p.lines || [])
      if (on && l.k === 'l' && Array.isArray(l.ch)) lgFixLine(l);
      else delete l.tw;
  }
  return s;
}
/* lignes à revoir dans la seconde langue */
const lgTodo = s =>
  s && s.lg ? s.parts.reduce((n, p) => n + (p.lines || []).filter(l => l.tw && l.tw.rv).length, 0) : 0;

/* ---------- langue affichée ---------- */
/* 'b' si la seconde langue est affichée : dernier choix pour la chanson (couche perso), sinon langue préférée */
/* langue retenue par une liste pour une famille (§ 2.5) : un code de langue, ou '' */
function lgListLang(l, fam) {
  const v = l && l.lgl && l.lgl[fam];
  return lgOk(v) ? v : '';
}
/* côté affiché : la liste d'où l'on vient (choix de la séance, puis lgl), puis la couche perso (lgv), puis la
   langue préférée du compte, sinon la langue principale. l : une liste précise (lignes d'une liste, PDF). */
function lgSide(s, l) {
  if (!s || !s.lg) return 'a';
  const ok = v => (v === s.lg.a || v === s.lg.b ? v : '');
  let v = '';
  if (l) v = ok(lgListLang(l, s.fam || famOf(s.id)));
  else if (S.listCtx && s.id === S.cur) {
    const k = listCtxOk();
    if (k) v = (k.c.lgi === k.c.idx ? ok(k.c.lg) : '') || ok(lgListLang(k.l, k.l.songIds[k.c.idx]));
  }
  if (!v) v = ok(lgOk(s.lgv) ? s.lgv : '') || ok(lgOk(S.prefs.lgPref) ? S.prefs.lgPref : '');
  return v && v === s.lg.b ? 'b' : 'a';
}
const lgCur = (s, l) => (s && s.lg ? (lgSide(s, l) === 'b' ? s.lg.b : s.lg.a) : '');
const lgTitle = (s, l) => (s && s.lg && lgSide(s, l) === 'b' && s.lg.t ? s.lg.t : (s && s.title) || '');
const lgArtist = (s, l) => (s && s.lg && lgSide(s, l) === 'b' && s.lg.ar ? s.lg.ar : (s && s.artist) || '');
/* ligne vue dans la seconde langue (avec ses propres voix secondaires, tw.vx) */
function lgLineB(l) {
  if (l.k !== 'l' || !l.tw) return l;
  const n = { ...l, text: l.tw.t, ch: l.ch.map((c, i) => ({ p: l.tw.p[i] ?? l.tw.t.length, c: c.c })) };
  if (l.tw.vx) n.vx = l.tw.vx;
  else delete n.vx;
  return n;
}
/* la chanson telle qu'elle s'affiche dans la langue choisie (copie de lecture : rien n'est enregistré dessus).
   sub : l'autre langue sous chaque ligne (réglage « Sous chaque ligne », Q4), dans _ot */
function lgView(s, side, sub = S.prefs.lgSub === '1') {
  if (!s || !s.lg) return s;
  const b = (side || lgSide(s)) === 'b';
  if (!b && !sub) return s;
  const L = s.lg,
    ln = l => {
      if (l.k !== 'l' || !l.tw) return l;
      const n = b ? lgLineB(l) : { ...l },
        o = b ? l.text : l.tw.t;
      if (sub && o && o.trim() && o !== n.text) n._ot = o;
      // autre vidéo : son propre minutage par ligne
      if (b && L.yt) {
        if (l.tw.tm) n.tm = l.tw.tm;
        else delete n.tm;
        if (l.tw.wd) n.wd = l.tw.wd;
        else delete n.wd;
      } else if (b) delete n.wd; // même vidéo : minutage des lignes commun, mais pas les mots
      return n;
    };
  const v = { ...s, parts: s.parts.map(p => ({ ...p, lines: (p.lines || []).map(ln) })) };
  if (!b) return v;
  Object.assign(v, { title: L.t || s.title, artist: L.ar || s.artist, yt: L.yt || s.yt, _lgb: 1 });
  // autre vidéo : son propre minutage
  if (L.yt) v.parts.forEach((q, i) => (q.t = s.parts[i].tb != null ? s.parts[i].tb : null));
  return v;
}
/* pastille « FR · EN » en tête de chanson : un appui bascule vers l'autre langue */
function lgTagHTML(s) {
  if (!s || !s.lg) return '';
  const b = lgSide(s) === 'b',
    on = b ? s.lg.b : s.lg.a,
    off = b ? s.lg.a : s.lg.b;
  return `<p class="lgtag"><button class="lgb" data-a="lgsw" aria-label="Langue affichée : ${esc(lgName(on))}. Passer à ${esc(lgDe(off))}" title="Passer à ${esc(lgDe(off))}"><span class="${b ? '' : 'on'}">${esc(lgUp(s.lg.a))}</span><span class="${b ? 'on' : ''}">${esc(lgUp(s.lg.b))}</span></button></p>`;
}
/* pastille de la recherche */
const lgBadge = s =>
  `<span class="bdg lg" title="Deux langues : ${esc(lgName(s.lg.a))} et ${esc(lgName(s.lg.b).toLowerCase())}" aria-label="Deux langues">${esc(lgUp(s.lg.a))}·${esc(lgUp(s.lg.b))}</span>`;

/* ---------- format texte (§ 3) ----------
   {language: fr} {language_2: en} {title_2: …} {artist_2: …} {youtube_2: …} ; sous chaque ligne de paroles,
   sa jumelle « ~en [Am]Let it go » (« ~en? » : ligne à revoir). Minutage de la seconde langue : « ~@1:12 »
   à la fin de l'en-tête de partie. */
function lgMetaText(s) {
  if (!s.lg) return [];
  const L = s.lg,
    o = [`{language: ${L.a}}`, `{language_2: ${L.b}}`];
  if (L.t) o.push(`{title_2: ${L.t}}`);
  if (L.ar) o.push(`{artist_2: ${L.ar}}`);
  if (L.yt) o.push(`{youtube_2: ${L.yt}}`);
  return o;
}
/* jumelle d'une ligne au format texte ('' s'il n'y en a pas à écrire) */
function lgLineText(s, l, lbl) {
  if (!s.lg || l.k !== 'l' || !l.tw || !String(l.text || '').trim()) return '';
  let t = l.tw.t;
  const cs = l.ch.map((c, i) => ({ p: l.tw.p[i] ?? t.length, c: c.c })).sort((a, b) => b.p - a.p);
  for (const c of cs) {
    if (t.length < c.p) t = t.padEnd(c.p, ' ');
    t = t.slice(0, c.p) + '[' + lbl(c.c) + ']' + t.slice(c.p);
  }
  return (
    ('~' + s.lg.b + (l.tw.rv ? '?' : '') + ' ' + t.replace(/\s+$/, '')).replace(/\s+$/, '') +
    (s.lg.yt && l.tw.t.trim() ? tmOut(l.tw.tm, wdSan(l.tw.wd, l.tw.t)) : '')
  );
}
/* lit une ligne « [Am]paroles » : { text, ch } */
function lgParseChords(L2) {
  let text = '',
    i = 0,
    mm;
  const ch = [],
    re = /\[([^\]]*)\]/g;
  while ((mm = re.exec(L2))) {
    text += L2.slice(i, mm.index);
    if (mm[1].trim()) ch.push({ p: text.length, c: normNC(mm[1].trim()) });
    i = re.lastIndex;
  }
  text += L2.slice(i);
  const mx = ch.length ? Math.max(...ch.map(c => c.p)) : -1;
  if (text.length < mx) text = text.padEnd(mx, ' ');
  return { text, ch };
}
/* ligne « ~en … » : rend la jumelle brute (noms d'accords compris, contrôlés par lgFix), ou null */
function lgTwinIn(l) {
  const m = l.match(/^~([a-z]{2,3})(\?)?(?:\s(.*))?$/);
  if (!m) return null;
  const ts = tmStrip(m[3] || ''),
    r = lgParseChords(ts.s);
  return {
    t: r.text,
    p: r.ch.map(c => c.p),
    c: r.ch.map(c => c.c),
    x: 1,
    ...(m[2] ? { rv: 1 } : {}),
    ...(ts.tm ? { tm: ts.tm } : {}),
    ...(ts.tm && ts.wd ? { wd: ts.wd } : {})
  };
}

/* ---------- bascule de langue ---------- */
/* ligne en haut de l'écran (lecture verticale) : retrouvée après le changement de langue */
function lgTopLine() {
  const top = 70;
  for (const e of document.querySelectorAll('#songc .sb .ln[data-pi]')) {
    const r = e.getBoundingClientRect();
    if (r.bottom > top) return { pi: e.dataset.pi, li: e.dataset.li, y: r.top };
  }
  return null;
}
Object.assign(A, {
  lgsw: async () => {
    const s = cur();
    if (!s || !s.lg) return;
    const k = lgTopLine(),
      to = lgSide(s) === 'b' ? s.lg.a : s.lg.b,
      lc = S.listCtx && listCtxOk();
    if (lc) {
      // dans une liste : choix de la séance, que l'on peut retenir pour la liste (§ 4)
      lc.c.lg = to;
      lc.c.lgi = lc.c.idx;
      rSong();
      rTools();
      if (!grpRO(lc.l) && lgListLang(lc.l, lc.l.songIds[lc.c.idx]) !== to)
        toastAct(`${lgName(to)} affiché`, 'Retenir pour cette liste', 'lglkeep');
    } else {
      s.lgv = to;
      if (!s._vis) await saveSong(s);
      rSong();
      if (!s._vis) rTools();
    }
    if (k && !flowEl()) {
      // deux fois : l'en-tête collant du téléphone peut changer de hauteur après le premier défilement
      const fix = () => {
        const e = document.querySelector(`#songc .sb .ln[data-pi="${k.pi}"][data-li="${k.li}"]`);
        if (!e) return;
        const off = () => e.getBoundingClientRect().top - k.y;
        if (Math.abs(off()) < 2) return;
        // la fenêtre d'abord ; sinon le premier parent qui défile vraiment
        window.scrollBy({ top: off(), behavior: 'instant' });
        for (let p = e.parentElement; p && Math.abs(off()) >= 2; p = p.parentElement) {
          const t0 = p.scrollTop;
          p.scrollTop = t0 + off();
          if (p.scrollTop === t0) continue;
        }
      };
      fix();
      requestAnimationFrame(() => requestAnimationFrame(fix));
    }
  }
});

/* « Retenir pour cette liste » : la langue affichée devient celle de la liste pour cette famille */
function lgListSet(l, fam, code) {
  if (!l || grpRO(l)) return;
  l.lgl = { ...(l.lgl || {}) };
  if (code) l.lgl[fam] = code;
  else delete l.lgl[fam];
  if (!Object.keys(l.lgl).length) delete l.lgl;
  saveList(l);
}
/* tuile du menu d'une entrée de liste : chanter cette chanson dans l'autre langue dans cette liste */
function lgListTile(l, i, s) {
  if (!s || !s.lg || grpRO(l)) return '';
  const on = lgCur(s, l),
    to = on === s.lg.b ? s.lg.a : s.lg.b;
  return `<button class="mi" data-a="lgltile" data-i="${i}" data-v="${esc(to)}">${ic('lang')}Chanter en ${esc(lgName(to).toLowerCase())} dans cette liste</button>`;
}
Object.assign(A, {
  lglkeep: () => {
    const lc = S.listCtx && listCtxOk(),
      s = cur();
    $('#toast').hidden = true;
    if (!lc || !s || !s.lg) return;
    const to = lgCur(s);
    lgListSet(lc.l, lc.l.songIds[lc.c.idx], to);
    toast(`${lgName(to)} retenu pour la liste « ${lc.l.name} »`);
  },
  lgltile: b => {
    const l = S.lists.get(S.curList);
    if (!l) return;
    lgListSet(l, l.songIds[+b.dataset.i], b.dataset.v);
    closeModal();
    rList();
  }
});

/* PDF (§ 9) : la langue de chaque chanson. Une chanson seule : celle choisie dans la fenêtre (o.lg : 'a', 'b', ou
   '2' pour les deux à la suite) ; une liste : la langue de la liste, sinon la langue ouverte d'habitude. */
function lgPdfSongs(raw, list, o) {
  if (list) return raw.map(s => lgView(s, lgSide(s, list), false));
  const s = raw[0];
  if (!s || !s.lg) return raw;
  if (o.lg === '2') return [lgView(s, 'a', false), lgView(s, 'b', false)];
  return [lgView(s, o.lg === 'b' ? 'b' : 'a', false)];
}
function lgPdfHTML(raw, list, o) {
  const s = raw[0];
  if (list || !s || !s.lg) return '';
  return `<p class="pdfl">Langue</p><div class="segm pdflg" role="group" aria-label="Langue">${[
    ['a', lgName(s.lg.a)],
    ['b', lgName(s.lg.b)],
    ['2', 'Les deux']
  ]
    .map(
      ([k, t]) =>
        `<button data-a="pdflg" data-v="${k}" class="${o.lg === k ? 'on' : ''}" aria-pressed="${o.lg === k}">${esc(t)}</button>`
    )
    .join('')}</div>`;
}
Object.assign(A, {
  pdflg: b => {
    const job = S.pdf;
    if (!job) return;
    job.o.lg = b.dataset.v;
    job.songs = lgPdfSongs(job.raw, job.list && S.lists.get(job.list.id), job.o);
    document.querySelectorAll('.pdflg button').forEach(x => {
      x.classList.toggle('on', x === b);
      x.setAttribute('aria-pressed', x === b);
    });
    pdfRefresh(0);
  }
});

/* Plus › Apparence : langue préférée (réglage du compte), montrée dès qu'une chanson a deux langues */
function lgPrefHTML() {
  const codes = new Set();
  for (const s of S.songs.values()) if (s.lg) codes.add(s.lg.a).add(s.lg.b);
  if (lgOk(S.prefs.lgPref)) codes.add(S.prefs.lgPref);
  if (!codes.size) return '';
  const order = Object.keys(LG_NAMES),
    L = [...codes].sort(
      (x, y) => (order.indexOf(x) + 1 || 99) - (order.indexOf(y) + 1 || 99) || x.localeCompare(y)
    );
  return (
    prefBlock(
      'Chansons en deux langues',
      prefSegm(
        'lgPref',
        [['', 'Principale'], ...L.map(c => [c, lgName(c)])],
        lgOk(S.prefs.lgPref) ? S.prefs.lgPref : ''
      ),
      'La langue ouverte par défaut. La pastille « FR · EN » d’une chanson bascule d’une langue à l’autre, et la chanson retient ton dernier choix.'
    ) +
    prefBlock(
      'L’autre langue sous chaque ligne',
      prefSegm(
        'lgSub',
        [
          ['', 'Non'],
          ['1', 'Oui']
        ],
        S.prefs.lgSub === '1' ? '1' : ''
      ),
      'En plus petit et sans accords, pour apprendre ou chanter un passage dans chaque langue.'
    )
  );
}

/* fusion à trois (js/23-fusion.js) : un conflit fait de lignes voisines, chacune modifiée d'un seul côté, se
   résout ligne à ligne (même nombre de lignes dans la base et des deux côtés). Sinon null : le conflit reste. */
function lgMergeHunk(cf) {
  const { o, a, b } = cf;
  if (!o || o.length !== a.length || o.length !== b.length) return null;
  const out = [];
  for (let i = 0; i < o.length; i++) {
    if (a[i] === b[i] || b[i] === o[i]) out.push(a[i]);
    else if (a[i] === o[i]) out.push(b[i]);
    else return null;
  }
  return out;
}

/* ---------- Ajouter une langue par collage (§ 5, étape L2) ----------
   Fenêtre en deux temps : langues, titre et paroles collées, puis aperçu côte à côte partie par partie (la ligne
   de la chanson à gauche, la ligne collée à droite avec ses accords placés). La chanson n'est modifiée qu'à
   l'enregistrement, par l'éditeur (cible d'enregistrement habituelle : adaptation, Lecteur, verrou). */
let LGA = null;
/* page « Ajouter une langue » / « Réunir avec une autre langue » : une page par-dessus la chanson (js/24-diff.js,
   cmpOpen), pas une fenêtre. back : ce que fait la flèche de l'en-tête, le retour de l'appareil et Échap
   (rien : ferme la page). */
function lgPage(title, sub, body, back, keep) {
  const y = window.scrollY,
    b = cmpOpen('Retour');
  S.cmp.lgb = back || null;
  b.className = 'lgpg';
  b.innerHTML = `<div class="lrph"><button class="ib" data-a="lgpback" aria-label="Retour">${ic('back')}</button><div><h2>${title}</h2>${sub ? `<p class="sm">${sub}</p>` : ''}</div></div>${body}`;
  window.scrollTo(0, keep ? y : 0);
}
/* lignes de paroles d'une partie (indices) : ce sont elles qui reçoivent une traduction */
const lgSlots = p =>
  p.kind === 'staff'
    ? []
    : (p.lines || [])
        .map((l, i) => (l.k === 'l' && String(l.text || '').trim() ? i : -1))
        .filter(i => i >= 0);
/* texte collé → blocs { h: { name, type } | null, lines: [{ t, c: [{p, c}] | null }] } */
function lgPasteParse(raw) {
  const blocks = [];
  let cur = null,
    pend = null;
  for (const l0 of String(raw || '')
    .replace(/\r/g, '')
    .replace(/\t/g, '    ')
    .split('\n')) {
    const l = l0.replace(/\s+$/, ''),
      tr = l.trim();
    let m,
      h = null;
    if (!tr) {
      if (cur && cur.lines.length) cur = null;
      pend = null;
      continue;
    }
    if (/^\{.*\}$/.test(tr) || /^(>|%%|~[a-z]{2,3}\b|&)/.test(tr) || /^\|/.test(tr)) continue;
    if ((m = tr.match(/^##\s*(.+?)(?:\s+[x×]\d+)?(?:\s+@.*)?$/)))
      h = { name: m[1].slice(0, 40), type: guessType(m[1]) };
    else {
      const sh = secHead(tr);
      if (sh) h = { name: sh.name, type: sh.type };
    }
    if (h) {
      cur = { h, lines: [] };
      blocks.push(cur);
      pend = null;
      continue;
    }
    if (!/\[/.test(l) && isChordLine(l)) {
      pend = { at: l, c: chordsAt(l) };
      continue;
    }
    let t, c;
    if (/\[[^\]]*\]/.test(l)) {
      const r = lgParseChords(l);
      t = r.text;
      c = r.ch;
    } else {
      t = l;
      c = pend ? pend.c : null;
    }
    pend = null;
    const lead = t.length - t.trimStart().length;
    t = t.trim();
    if (c) c = c.map(x => ({ p: Math.max(0, Math.min(t.length, x.p - lead)), c: x.c }));
    if (!cur) {
      cur = { h: null, lines: [] };
      blocks.push(cur);
    }
    cur.lines.push({ t: t.slice(0, 500), c: c && c.length ? c : null });
  }
  return blocks.filter(b => b.lines.length);
}
/* blocs → parties de la chanson : par type et rang si le texte a des en-têtes, sinon dans l'ordre. Un bloc
   répété à l'identique juste après une partie à reprises (×2) n'est pris qu'une fois. */
function lgPasteMatch(s, blocks) {
  const tp = s.parts.map((p, pi) => ({ pi, n: lgSlots(p).length })).filter(x => x.n),
    P = {};
  for (const x of tp) P[x.pi] = [];
  if (!tp.length) return P;
  let j = 0,
    prev = null,
    prevPi = -1;
  for (const b of blocks) {
    const sig = b.lines.map(x => x.t).join('\n');
    if (prev === sig && prevPi >= 0 && s.parts[prevPi].rep > 1) continue;
    if (b.h) {
      const k = tp.findIndex((x, i) => i >= j && s.parts[x.pi].type === b.h.type);
      if (k >= 0) j = k;
    }
    const tgt = tp[Math.min(j, tp.length - 1)];
    P[tgt.pi].push(...b.lines.map(x => ({ ...x })));
    prev = sig;
    prevPi = tgt.pi;
    j++;
  }
  return P;
}
/* mêmes accords (ou les mêmes transposés) ? */
function lgSameChords(a, b) {
  if (a.length !== b.length) return false;
  for (let k = 0; k < 12; k++)
    if (a.every((x, i) => trChord(x, 0, false) === trChord(b[i], k, false))) return true;
  return false;
}
/* place des accords d'une ligne de la chanson dans sa traduction : ceux du texte collé s'ils suivent ceux de
   la chanson, sinon le report par syllabes (ligne à revoir) */
function lgPlace(l, x) {
  const t = (x && x.t) || '';
  if (
    x &&
    x.c &&
    lgSameChords(
      l.ch.map(c => c.c),
      x.c.map(c => c.c)
    )
  )
    return { p: x.c.map(c => Math.min(c.p, t.length)), rv: 0 };
  return {
    p: lgMapPos(
      l.text,
      l.ch.map(c => c.p),
      t
    ),
    rv: l.ch.length ? 1 : 0
  };
}
const lgOpts = sel =>
  Object.keys(LG_NAMES)
    .map(c => `<option value="${c}"${c === sel ? ' selected' : ''}>${esc(LG_NAMES[c])}</option>`)
    .join('') +
  (sel && !LG_NAMES[sel] ? `<option value="${esc(sel)}" selected>${esc(lgUp(sel))}</option>` : '');
function lgAddOpen() {
  const s = cur();
  if (!s || s.lg) return;
  LGA = { id: s.id, a: 'fr', b: 'en', t: '', ar: '', yt: '', raw: '', P: null };
  lgAddPaste();
}
function lgAddPaste() {
  const s = S.songs.get(LGA.id);
  if (!s) return closeModal();
  lgPage(
    'Ajouter une langue',
    esc(s.title || 'Sans titre'),
    `<div class="lgadd"><p class="sm">Colle les paroles dans l’autre langue : le plan et les accords restent ceux de la chanson, l’app place chaque accord sur la ligne qui correspond. Tu vérifies ensuite l’association.</p>
    <div class="g2"><div><label class="f" for="lga">Langue de la chanson</label><select id="lga">${lgOpts(LGA.a)}</select></div><div><label class="f" for="lgb">Nouvelle langue</label><select id="lgb">${lgOpts(LGA.b)}</select></div></div>
    <label class="f" for="lgt">Titre dans la nouvelle langue</label><input type="text" id="lgt" maxlength="120" value="${esc(LGA.t)}" placeholder="${esc(s.title || '')}">
    <div class="g2"><div><label class="f" for="lgr">Artiste (facultatif)</label><input type="text" id="lgr" maxlength="120" value="${esc(LGA.ar)}" placeholder="${esc(s.artist || '')}"></div><div><label class="f" for="lgy">Vidéo YouTube (facultatif)</label><input type="url" id="lgy" inputmode="url" value="${esc(LGA.yt)}" placeholder="Lien de la vidéo"></div></div>
    <div class="lgpl"><label class="f" for="lgp">Paroles</label><button class="lnk" data-a="lrlang">${ic('search')}Chercher sur LRCLIB</button></div><textarea id="lgp" rows="10" spellcheck="false" placeholder="Paroles seules, ou avec leurs accords (au-dessus des paroles ou entre crochets), avec ou sans [Couplet], [Refrain]…">${esc(LGA.raw)}</textarea>
    <div class="g2" style="margin-top:14px"><button class="big" data-a="mclose">Annuler</button><button class="big acc" data-a="lgmap">${ic('right')}Associer</button></div></div>`
  );
  if (!LGA.raw) setTimeout(() => $('#lgp') && $('#lgp').focus(), 0);
}
function lgAddRead() {
  const v = id => (($('#' + id) && $('#' + id).value) || '').trim();
  if (!$('#lgp')) return;
  LGA.a = v('lga') || LGA.a;
  LGA.b = v('lgb') || LGA.b;
  LGA.t = v('lgt');
  LGA.ar = v('lgr');
  LGA.yt = v('lgy');
  LGA.raw = ($('#lgp') && $('#lgp').value) || '';
}
/* une ligne collée et sa place : aperçu avec les accords */
function lgRowPv(s, l, x) {
  if (!x) return '<span class="sm lgmiss">ligne à traduire</span>';
  const pl = lgPlace(l, x),
    ln = { text: x.t, ch: l.ch.map((c, i) => ({ p: pl.p[i], c: c.c })) };
  return `<div class="cl">${unitsHTML(ln, s, false)}</div>${pl.rv ? '<span class="lgrv" title="Accords placés automatiquement : à revoir">à revoir</span>' : ''}`;
}
function lgAddMap(keep) {
  const s = S.songs.get(LGA.id);
  if (!s) return closeModal();
  const tp = s.parts.map((p, pi) => ({ p, pi, sl: lgSlots(p) })).filter(x => x.sl.length),
    A = lgName(LGA.a).toLowerCase(),
    B = lgName(LGA.b).toLowerCase();
  let bad = 0,
    miss = 0;
  const secs = tp
    .map((x, k) => {
      const P = LGA.P[x.pi] || [],
        n = Math.max(x.sl.length, P.length),
        off = P.length !== x.sl.length;
      if (off) bad++;
      miss += Math.max(0, x.sl.length - P.length);
      let rows = '';
      for (let i = 0; i < n; i++) {
        const l = i < x.sl.length ? x.p.lines[x.sl[i]] : null,
          y = P[i],
          ex = !l;
        const tools = y
          ? `<div class="lgtools">${i + 1 < P.length ? `<button class="lnk" data-a="lgjoin" data-pi="${x.pi}" data-i="${i}">Joindre à la suivante</button>` : ''}<button class="lnk" data-a="lgcut" data-pi="${x.pi}" data-i="${i}">Couper au curseur</button>${i === 0 && k > 0 ? `<button class="lnk" data-a="lgup" data-pi="${x.pi}">${ic('up')}Partie précédente</button>` : ''}${i === P.length - 1 && k + 1 < tp.length ? `<button class="lnk" data-a="lgdn" data-pi="${x.pi}">${ic('down')}Partie suivante</button>` : ''}<button class="lnk" data-a="lgins" data-pi="${x.pi}" data-i="${i}">Ligne vide avant</button>${ex ? `<button class="lnk dan" data-a="lgdel" data-pi="${x.pi}" data-i="${i}">Retirer</button>` : ''}</div>`
          : `<div class="lgtools"><button class="lnk" data-a="lgins" data-pi="${x.pi}" data-i="${i}">Ajouter une ligne</button></div>`;
        rows += `<div class="lgrow${ex ? ' ex' : ''}${y ? '' : ' mi'}"><div class="lgl">${l ? `<div class="cl">${unitsHTML(l, s, false)}</div>` : '<span class="sm">en trop</span>'}</div><div class="lgr">${y ? `<input type="text" class="lgin" data-pi="${x.pi}" data-i="${i}" value="${esc(y.t)}" aria-label="Ligne ${i + 1} en ${esc(B)}"><div class="lgpv" data-pi="${x.pi}" data-i="${i}">${l ? lgRowPv(s, l, y) : ''}</div>` : lgRowPv(s, l, null)}${tools}</div></div>`;
      }
      return `<section class="lgsec${off ? ' bad' : ''}"><h4>${esc(x.p.name)} <small>${plural(x.sl.length, 'ligne')} en ${esc(A)}, ${P.length} en ${esc(B)}</small></h4>${rows}</section>`;
    })
    .join('');
  const tg = saveTgt(s, false);
  lgPage(
    'Vérifier l’association',
    `Chaque ligne en ${esc(A)}, avec sa traduction en ${esc(B)}`,
    `<div class="lgadd lgmap"><p class="sm">${bad ? `${plural(bad, 'partie')} n’${bad > 1 ? 'ont' : 'a'} pas le même nombre de lignes (en orange) : joins, coupe ou déplace les lignes. ` : 'Chaque ligne a sa traduction. '}Les accords marqués « à revoir » ont été placés automatiquement ; tu pourras les déplacer dans l’éditeur.${miss ? ` ${miss} ${miss > 1 ? 'lignes resteront' : 'ligne restera'} à traduire.` : ''}</p>${secs}
    <div class="g2 lgfoot"><button class="big" data-a="lgback">${ic('back')}Retour</button><button class="big acc" data-a="lgok"${tg.why === 'lock' ? ' aria-disabled="true"' : ''}>${ic('check')}${tg.why === 'lock' ? 'Verrouillée' : spaceChoices().length ? 'Enregistrer dans ' + esc(spName(tg.sp)) : 'Enregistrer'}</button></div></div>`,
    lgAddPaste,
    keep
  );
}
/* les deux langues de la chanson, telles qu'elles seront enregistrées */
function lgApply(d) {
  d.lg = lgSan({ a: LGA.a, b: LGA.b, t: LGA.t, ar: LGA.ar, yt: LGA.yt });
  if (!d.lg) return false;
  d.parts.forEach((p, pi) => {
    const sl = lgSlots(p),
      P = (LGA.P[pi] || []).slice();
    // lignes en trop : jointes à la dernière ligne de la partie, à revoir
    let extra = '';
    if (P.length > sl.length && sl.length)
      extra = P.splice(sl.length)
        .map(x => x.t)
        .filter(Boolean)
        .join(' ');
    sl.forEach((li, i) => {
      const l = p.lines[li],
        x = P[i] ? { ...P[i] } : null;
      if (x && extra && i === sl.length - 1) {
        x.t = (x.t + ' ' + extra).trim();
        x.c = null;
      }
      const pl = lgPlace(l, x);
      l.tw = { t: x ? x.t : '', p: pl.p };
      if (pl.rv || !x || !x.t) l.tw.rv = 1;
    });
  });
  lgFix(d);
  return true;
}
document.addEventListener('input', e => {
  const t = e.target;
  if (!LGA || !LGA.P || !t.matches || !t.matches('.lgin')) return;
  const pi = +t.dataset.pi,
    i = +t.dataset.i,
    s = S.songs.get(LGA.id),
    x = LGA.P[pi] && LGA.P[pi][i];
  if (!x || !s) return;
  x.t = t.value.slice(0, 500);
  if (x.c) x.c = null; // texte changé : on replace les accords par syllabes
  const sl = lgSlots(s.parts[pi]),
    pv = $(`.lgpv[data-pi="${pi}"][data-i="${i}"]`);
  if (pv && i < sl.length) pv.innerHTML = lgRowPv(s, s.parts[pi].lines[sl[i]], x);
});
const lgP = b => LGA && LGA.P && LGA.P[+b.dataset.pi];
/* parties traduisibles voisines */
const lgNb = (pi, d) => {
  const s = S.songs.get(LGA.id),
    L = s.parts.map((p, i) => (lgSlots(p).length ? i : -1)).filter(i => i >= 0),
    k = L.indexOf(pi) + d;
  return k >= 0 && k < L.length ? L[k] : -1;
};
/* garde la ligne touchée à la même place à l'écran après le nouvel aperçu */
function lgReMap(b) {
  const y = b && b.getBoundingClientRect().top;
  lgAddMap(true);
  const e = b && $(`.lgpg [data-pi="${b.dataset.pi}"]${b.dataset.i ? `[data-i="${b.dataset.i}"]` : ''}`);
  if (e && y != null) window.scrollBy(0, e.getBoundingClientRect().top - y);
}
Object.assign(A, {
  lgpback: () => cmpBack(),
  lgadd: () => {
    closeModal();
    lgAddOpen();
  },
  lgmap: () => {
    lgAddRead();
    if (!LGA.raw.trim()) return toast('Colle d’abord les paroles');
    if (!lgOk(LGA.a) || !lgOk(LGA.b) || LGA.a === LGA.b) return toast('Choisis deux langues différentes');
    const s = S.songs.get(LGA.id);
    LGA.P = lgPasteMatch(s, lgPasteParse(LGA.raw));
    if (!Object.values(LGA.P).some(a => a.length)) return toast('Aucune ligne de paroles reconnue');
    lgAddMap();
  },
  lgback: () => lgAddPaste(),
  lgjoin: b => {
    const P = lgP(b),
      i = +b.dataset.i;
    if (!P || !P[i + 1]) return;
    P[i] = { t: (P[i].t + ' ' + P[i + 1].t).replace(/\s+/g, ' ').trim(), c: null };
    P.splice(i + 1, 1);
    lgReMap(b);
  },
  lgcut: b => {
    const P = lgP(b),
      i = +b.dataset.i,
      inp = $(`.lgin[data-pi="${b.dataset.pi}"][data-i="${i}"]`);
    if (!P || !P[i] || !inp) return;
    const t = P[i].t;
    let k = inp.selectionStart;
    if (!(k > 0 && k < t.length)) {
      // pas de curseur dans le texte : au milieu, entre deux mots
      const m = t.length / 2;
      k = [...t.matchAll(/\s+/g)].map(x => x.index).sort((x, y) => Math.abs(x - m) - Math.abs(y - m))[0] || 0;
    }
    if (!(k > 0 && k < t.length)) return toast('Place le curseur à l’endroit où couper');
    P.splice(i, 1, { t: t.slice(0, k).trim(), c: null }, { t: t.slice(k).trim(), c: null });
    lgReMap(b);
  },
  lgup: b => {
    const pi = +b.dataset.pi,
      q = lgNb(pi, -1),
      P = lgP(b);
    if (q < 0 || !P || !P.length) return;
    LGA.P[q].push(P.shift());
    lgReMap(b);
  },
  lgdn: b => {
    const pi = +b.dataset.pi,
      q = lgNb(pi, 1),
      P = lgP(b);
    if (q < 0 || !P || !P.length) return;
    LGA.P[q].unshift(P.pop());
    lgReMap(b);
  },
  lgins: b => {
    const P = lgP(b);
    if (!P) return;
    P.splice(Math.min(+b.dataset.i, P.length), 0, { t: '', c: null });
    lgReMap(b);
  },
  lgdel: b => {
    const P = lgP(b);
    if (!P) return;
    P.splice(+b.dataset.i, 1);
    lgReMap(b);
  },
  lgok: async () => {
    const s = S.songs.get(LGA && LGA.id);
    if (!s) return closeModal();
    if (saveTgt(s, false).why === 'lock') return toast('Chanson verrouillée par un admin');
    closeModal();
    openEditor(s, false);
    if (!lgApply(E.draft)) return toast('Choisis deux langues différentes');
    // paroles reprises de LRCLIB : minutage de la seconde langue avec sa vidéo (js/41-paroles-synchro.js)
    const nt = LGA.lr ? lrLangApply(E.draft, LGA.lr) : 0;
    if (nt) setTimeout(() => toast(`Minutage de la seconde langue repris : ${nt} ligne${nt > 1 ? 's' : ''}`), 1200);
    E.dirty = true;
    const join = LGA.join && S.songs.get(LGA.join),
      fam = famOf(s.id);
    LGA = null;
    await saveEditor();
    // réunion (§ 8.2) : seulement si la chanson a bien été enregistrée avec ses deux langues
    if (join && [...S.songs.values()].some(x => famOf(x.id) === fam && x.lg)) {
      await lgJoinDone(fam, join);
      toast(`Réunies : « ${join.title} » est maintenant la seconde langue`);
    }
  }
});

/* ---------- Corriger et reporter (§ 6 et 7, étape L3) ---------- */
/* accords d'une ligne changés : on (noms d'avant) aux positions op dans dst ; nn (noms d'après) aux positions sp
   dans src. Même nombre : chacun garde sa place (accord renommé). Sinon les accords communs (plus longue
   sous-suite commune) gardent la leur, les nouveaux sont placés par syllabes entre leurs voisins (rv). */
function lgAlign(on, op, nn, src, sp, dst) {
  const n = nn.length,
    m = on.length;
  if (m === n) return { p: op.slice(), rv: false };
  const L = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--)
    for (let j = n - 1; j >= 0; j--)
      L[i][j] = on[i] === nn[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = new Array(n).fill(null);
  for (let i = 0, j = 0; i < m && j < n; )
    if (on[i] === nn[j]) {
      out[j] = op[i];
      i++;
      j++;
    } else if (L[i + 1][j] >= L[i][j + 1]) i++;
    else j++;
  const auto = lgMapPos(src, sp, dst);
  let rv = false;
  for (let j = 0; j < n; j++) {
    if (out[j] !== null) continue;
    rv = true;
    const lo = j ? out[j - 1] : 0,
      hiK = out.findIndex((x, k) => k > j && x !== null),
      hi = hiK >= 0 ? out[hiK] : dst.length;
    out[j] = Math.max(lo, Math.min(hi, auto[j]));
  }
  for (let j = 1; j < n; j++) if (out[j] < out[j - 1]) out[j] = out[j - 1];
  return { p: out, rv };
}
/* instantané des noms d'accords : lgFix saura ce qui a changé depuis */
function lgSnap(d) {
  for (const p of d.parts || []) for (const l of p.lines || []) if (l.tw) l.tw.c = l.ch.map(c => c.c);
  return d;
}
/* échange les deux langues d'une chanson (éditeur dans la seconde langue, § 8.3 langue principale) :
   paroles et place des accords, voix secondaires, titre, artiste, vidéo, minutage, drapeaux à revoir
   (rv : la jumelle, ra : la ligne principale) */
function lgSwap(d) {
  lgFix(d);
  const L = d.lg;
  if (!L) return d;
  const own = !!L.yt;
  for (const [k, lk] of [
    ['title', 't'],
    ['artist', 'ar'],
    ['yt', 'yt']
  ]) {
    const x = d[k] || '',
      y = L[lk] || '';
    d[k] = y || x;
    L[lk] = x;
    if (!L[lk] || L[lk] === d[k]) delete L[lk];
  }
  [L.a, L.b] = [L.b, L.a];
  for (const p of d.parts) {
    if (own) {
      const t = p.t,
        tb = p.tb;
      p.t = tb != null ? tb : null;
      if (t != null) p.tb = t;
      else delete p.tb;
    }
    for (const l of p.lines || []) {
      if (!l.tw) continue;
      const b = l.tw,
        a = { t: l.text, p: l.ch.map(c => c.p), vx: l.vx, tm: l.tm, wd: l.wd };
      l.text = b.t;
      // minutage par ligne : échangé seulement si chaque langue a sa vidéo (sinon le même pour les deux)
      if (own) {
        if (b.tm) l.tm = b.tm;
        else delete l.tm;
      }
      // mot à mot : toujours échangé (il suit le texte)
      if (b.wd) l.wd = b.wd;
      else delete l.wd;
      l.ch = l.ch.map((c, i) => ({ p: b.p[i] ?? b.t.length, c: c.c }));
      if (b.vx) l.vx = b.vx;
      else delete l.vx;
      l.tw = { t: a.t, p: a.p };
      if (a.vx) l.tw.vx = a.vx;
      if (own && a.tm) l.tw.tm = a.tm;
      if (a.wd) l.tw.wd = a.wd;
      if (b.ra) l.tw.rv = 1;
      if (b.rv) l.tw.ra = 1;
    }
  }
  return lgSnap(d);
}
/* l'éditeur s'ouvre : dans la langue lue */
function lgEdStart(s) {
  E.lgb = false;
  lgFix(E.draft);
  if (lgSide(s) === 'b') {
    lgSwap(E.draft);
    E.lgb = true;
  } else lgSnap(E.draft);
  E.lgo = clone(E.draft);
}
/* lignes dont la langue affichée a été touchée (paroles ou accords) depuis l'instantané : plus à revoir */
function lgEdTouch() {
  const o = new Map();
  for (const p of E.lgo ? E.lgo.parts : []) for (const l of p.lines || []) o.set(l.id, l);
  for (const p of E.draft.parts)
    for (const l of p.lines || []) {
      const x = o.get(l.id);
      if (l.tw && l.tw.ra && x && (x.text !== l.text || JSON.stringify(x.ch) !== JSON.stringify(l.ch)))
        delete l.tw.ra;
    }
}
function lgEdUnswap() {
  if (!E || !E.lgb) return;
  lgEdTouch();
  lgSwap(E.draft);
  E.lgb = false;
  E.lgo = clone(E.draft);
}
/* nombre de lignes à revoir : dans la langue affichée (ra) et dans l'autre (rv) */
function lgEdTodo(d) {
  let ra = 0,
    rv = 0;
  for (const p of d.parts) for (const l of p.lines || []) if (l.tw) (l.tw.ra && ra++, l.tw.rv && rv++);
  return { ra, rv };
}
/* pastille de l'éditeur : dans la barre, sauf sur téléphone (barre trop étroite) où elle ouvre les bandeaux */
const lgEdTagHTML = () => (layout() === 'phone' ? '' : lgEdPill());
function lgEdPill() {
  const d = E && E.draft;
  if (!d || !d.lg) return '';
  // dans l'éditeur, d.lg.a est toujours la langue affichée (les langues sont échangées en seconde langue)
  const a = E.lgb ? d.lg.b : d.lg.a,
    b = E.lgb ? d.lg.a : d.lg.b;
  return `<button class="lgb" data-a="lgedsw" aria-label="Langue modifiée : ${esc(lgName(d.lg.a))}. Passer à ${esc(lgDe(d.lg.b))}" title="Passer à ${esc(lgDe(d.lg.b))}"><span class="${E.lgb ? '' : 'on'}">${esc(lgUp(a))}</span><span class="${E.lgb ? 'on' : ''}">${esc(lgUp(b))}</span></button>`;
}
function lgEdBanner() {
  const d = E && E.draft;
  if (!d || !d.lg) return '';
  if (E.mode === 'text')
    return layout() === 'phone'
      ? `<div class="lgedrow"><span class="sm">Langue modifiée</span>${lgEdPill()}</div>`
      : '';
  const t = lgEdTodo(d);
  let h =
    layout() === 'phone'
      ? `<div class="lgedrow"><span class="sm">Langue modifiée</span>${lgEdPill()}</div>`
      : '';
  if (t.ra)
    h += `<div class="banner lgban"><span>${t.ra > 1 ? `${t.ra} lignes à revoir` : '1 ligne à revoir'} en ${esc(lgName(d.lg.a).toLowerCase())} (marquées dans la marge) : place les accords sur la bonne syllabe, corrige le texte.</span><span class="row"><button class="btn" data-a="lgednext">${ic('down')}Suivante</button><button class="btn" data-a="lgedok">${ic('check')}Tout est bon</button></span></div>`;
  if (t.rv)
    h += `<div class="banner lgban"><span>${t.rv > 1 ? `${t.rv} lignes à revoir` : '1 ligne à revoir'} en ${esc(lgName(d.lg.b).toLowerCase())}.</span><button class="btn" data-a="lgedsw">${ic('lang')}Passer en ${esc(lgName(d.lg.b).toLowerCase())}</button></div>`;
  return h;
}
/* trait dans la marge des lignes à revoir */
function lgEdMark() {
  const d = E && E.draft;
  if (!d || !d.lg) return;
  d.parts.forEach((p, pi) =>
    (p.lines || []).forEach((l, li) => {
      if (l.tw && l.tw.ra)
        $$(`#ebody .el[data-pi="${pi}"][data-li="${li}"]`).forEach(e => e.classList.add('lgra'));
    })
  );
}
/* ---------- fenêtre de report (§ 7) ---------- */
const lgLnHTML = (d, l, side) =>
  `<span class="lglang">${esc(lgUp(side === 'b' ? d.lg.b : d.lg.a))}</span><div class="cl">${String((side === 'b' ? l.tw && l.tw.t : l.text) || '').trim() || l.ch.length ? unitsHTML(side === 'b' ? lgLineB(l) : l, d, false) : '<span class="sm">(vide)</span>'}</div>`;
/* ce qui, entre la version de départ et le brouillon (langue principale tous les deux), touche les deux langues */
function lgEdReport(o, d) {
  const items = [],
    oP = new Map(o.parts.map((p, i) => [p.id, { p, i }])),
    dP = new Map(d.parts.map((p, i) => [p.id, { p, i }])),
    oL = new Map();
  for (const p of o.parts) for (const l of p.lines || []) oL.set(l.id, l);
  const dL = new Set();
  for (const p of d.parts) for (const l of p.lines || []) dL.add(l.id);
  for (const [id, x] of dP) {
    const y = oP.get(id);
    if (!y)
      items.push({ k: 'pa', txt: `Partie « ${x.p.name} » ajoutée : elle existe dans les deux langues.` });
    else {
      if (y.p.name !== x.p.name)
        items.push({ k: 'pn', txt: `Partie « ${y.p.name} » renommée « ${x.p.name} ».` });
      if ((y.p.rep || 1) !== (x.p.rep || 1))
        items.push({
          k: 'pr',
          txt: `Reprises de « ${x.p.name} » changées : ×${x.p.rep || 1} dans les deux langues.`
        });
    }
  }
  for (const [id, y] of oP)
    if (!dP.has(id)) items.push({ k: 'pd', txt: `Partie « ${y.p.name} » supprimée dans les deux langues.` });
  {
    const a = o.parts.map(p => p.id).filter(id => dP.has(id)),
      b = d.parts.map(p => p.id).filter(id => oP.has(id));
    if (a.join() !== b.join())
      items.push({ k: 'po', txt: 'Ordre des parties changé dans les deux langues.' });
  }
  for (const p of d.parts)
    for (const l of p.lines || []) {
      if (l.k !== 'l' || !l.tw) continue;
      const x = oL.get(l.id),
        ea = !String(l.text || '').trim(),
        eb = !String(l.tw.t || '').trim();
      if (!x) {
        if (ea && eb) continue;
        if (ea !== eb) items.push({ k: 'ln', l, side: ea ? 'a' : 'b' });
        continue;
      }
      const na = x.ch.map(c => c.c),
        nb = l.ch.map(c => c.c);
      if (na.join('|') === nb.join('|')) continue;
      if (na.length === nb.length) {
        const ch = na.map((c, i) => [c, nb[i]]).filter(([a, b]) => a !== b);
        items.push({
          k: 'cr',
          l,
          txt: `${ch.length > 1 ? 'Accords changés' : 'Accord changé'} : ${ch
            .slice(0, 4)
            .map(([a, b]) => a + ' → ' + b)
            .join(', ')}, dans les deux langues.`
        });
      } else items.push({ k: 'ca', l, n: nb.length - na.length });
    }
  for (const p of o.parts)
    if (dP.has(p.id))
      for (const l of p.lines || [])
        if (
          l.k === 'l' &&
          !dL.has(l.id) &&
          (String(l.text || '').trim() || (l.tw && String(l.tw.t || '').trim()))
        )
          items.push({ k: 'ld', l });
  return items;
}
function lgRepModal(items) {
  const d = E.draft,
    info = items.filter(x => x.txt && !x.l),
    rows = items
      .map((x, i) => {
        if (x.k === 'ln')
          return `<div class="lgit"><p class="lgik">Ligne ajoutée : sa traduction en ${esc(lgName(x.side === 'b' ? d.lg.b : d.lg.a).toLowerCase())}</p><div class="lgpair">${lgLnHTML(d, x.l, x.side === 'b' ? 'a' : 'b')}</div><input type="text" class="lgrin" data-i="${i}" maxlength="500" placeholder="Traduction (facultatif : sinon la ligne reste à traduire)"></div>`;
        if (x.k === 'ca')
          return `<div class="lgit"><p class="lgik">${x.n > 0 ? 'Accord ajouté' : 'Accord retiré'} : ${x.n > 0 ? 'place proposée dans l’autre langue' : 'retiré aussi dans l’autre langue'}</p><div class="lgpair">${lgLnHTML(d, x.l, 'a')}</div><div class="lgpair">${lgLnHTML(d, x.l, 'b')}${x.l.tw.rv || x.l.tw.ra ? '<span class="lgrv">à revoir</span>' : ''}</div></div>`;
        if (x.k === 'cr') return `<div class="lgit"><p class="lgik">${esc(x.txt)}</p></div>`;
        if (x.k === 'ld')
          return `<div class="lgit"><p class="lgik">Ligne supprimée dans les deux langues</p><div class="lgpair lgdel">${lgLnHTML(E.orig, x.l, 'a')}</div>${x.l.tw && x.l.tw.t ? `<div class="lgpair lgdel">${lgLnHTML(E.orig, x.l, 'b')}</div>` : ''}</div>`;
        return '';
      })
      .join(''),
    todo = lgEdTodo(d);
  modal(
    `<div class="lgrep">${mhead('Reporter sur l’autre langue', `${esc(lgName(d.lg.a))} et ${esc(lgName(d.lg.b).toLowerCase())}`)}<p class="sm">Le plan et les accords sont communs aux deux langues : voici ce que l’app a reporté. Vérifie avant d’enregistrer.</p>${info.length ? `<ul class="lginfo">${info.map(x => `<li>${esc(x.txt)}</li>`).join('')}</ul>` : ''}${rows}
    <div class="lgfoot g3"><button class="big" data-a="mclose">Annuler</button>${todo.ra || todo.rv ? `<button class="big" data-a="lgrepedit">${ic('edit')}Revoir dans l’éditeur</button>` : ''}<button class="big acc" data-a="lgrepok">${ic('check')}Valider et enregistrer</button></div></div>`
  );
  E.lgItems = items;
}
async function lgEdSave() {
  if (!E || !E.draft.lg) return;
  if (E.lgb) {
    E.draft.lgv = E.draft.lg.a; // la lecture rouvre la langue modifiée
    lgEdUnswap();
  } else lgEdTouch();
  lgFix(E.draft);
  const items = lgEdReport(E.orig, E.draft);
  if (!items.length) return lgEdGo();
  lgRepModal(items);
}
async function lgEdGo() {
  if (!E) return;
  for (const p of E.draft.parts) for (const l of p.lines || []) if (l.tw) delete l.tw.c;
  E.lgOk = true;
  try {
    await saveEditor();
  } finally {
    if (E) E.lgOk = false;
  }
}
Object.assign(A, {
  lgedsw: () => {
    if (!E || !E.draft.lg) return;
    if (E.mode === 'text' && E.text !== E.text0 && !applyText()) return;
    lgEdTouch();
    lgSwap(E.draft);
    E.lgb = !E.lgb;
    E.lgo = clone(E.draft);
    // l'historique d'annulation est propre à une langue
    E.undo = [];
    E.redo = [];
    if (E.mode === 'text') E.text0 = E.text = toChordPro(E.draft);
    rEdit();
    toast('Modification en ' + lgName(E.draft.lg.a).toLowerCase());
  },
  lgednext: () => {
    const L = $$('#ebody .el.lgra');
    if (!L.length) return;
    const y = 90,
      e = L.find(x => x.getBoundingClientRect().top > y + 4) || L[0];
    e.scrollIntoView({ block: 'center' });
    e.classList.remove('lgfl');
    void e.offsetWidth;
    e.classList.add('lgfl');
  },
  lgedok: () => {
    if (!E) return;
    for (const p of E.draft.parts) for (const l of p.lines || []) if (l.tw) delete l.tw.ra;
    E.dirty = true;
    rEditBody();
  },
  lgrepedit: () => {
    if (!E) return;
    closeModal();
    const t = lgEdTodo(E.draft);
    // la langue où il reste le plus à revoir
    if (t.rv > t.ra) A.lgedsw();
    else rEdit();
    setTimeout(() => A.lgednext(), 50);
  },
  lgrepok: async () => {
    if (!E) return;
    const d = E.draft,
      items = E.lgItems || [];
    for (const inp of $$('#modal .lgrin')) {
      const x = items[+inp.dataset.i],
        v = inp.value.replace(/\s+/g, ' ').trim().slice(0, 500);
      if (!x || !v) continue;
      const l = x.l;
      if (x.side === 'b') {
        l.tw.t = v;
        l.tw.p = lgMapPos(
          l.text,
          l.ch.map(c => c.p),
          v
        );
        if (l.ch.length) l.tw.rv = 1;
        else delete l.tw.rv;
      } else {
        const pb = l.tw.p;
        l.text = v;
        l.ch = l.ch.map((c, i) => ({ c: c.c, p: lgMapPos(l.tw.t, pb, v)[i] }));
        if (l.ch.length) l.tw.ra = 1;
        else delete l.tw.ra;
      }
    }
    closeModal();
    await lgEdGo();
  }
});

/* ---------- Séparer, réunir, langue principale (§ 8, étape L4) ---------- */
/* listes où j'écris qui contiennent la famille */
const lgListsOf = fam =>
  [...S.lists.values()].filter(
    l => l.songIds.includes(fam) && (spaceOf(l) === 'me' || spCanWrite(spaceOf(l)))
  );
/* l'éditeur derrière la fenêtre (comme Infos) : la cible d'enregistrement habituelle s'applique */
function lgEdFor(s) {
  if (saveTgt(s, false).why === 'lock') {
    toast('Chanson verrouillée par un admin');
    return false;
  }
  openEditor(s, false);
  if (E.lgb) lgEdUnswap();
  return true;
}
/* § 8.3 : la seconde langue devient la langue principale (titre affiché par défaut aux autres, anciennes versions) */
function lgMainAsk() {
  const s = cur();
  if (!s || !s.lg) return;
  ask(
    `Faire ${lgDe(s.lg.b)} la langue principale de « ${lgTitle(s)} » ? Le titre ${s.lg.t ? `« ${s.lg.t} »` : 'de cette langue'} devient le titre principal. Rien d’autre ne change.`,
    'Changer',
    async () => {
      if (!lgEdFor(s)) return;
      lgSwap(E.draft);
      E.dirty = true;
      await lgEdGo();
    },
    false
  );
}
/* § 8.1 : la seconde langue devient une chanson à part (nouvelle famille) */
function lgSplitAsk() {
  const s = cur();
  if (!s || !s.lg) return;
  const L = lgListsOf(s.fam || famOf(s.id)),
    bt = s.lg.t || s.title;
  modal(
    `${mhead('Séparer les langues', esc(lgName(s.lg.a)) + ' et ' + esc(lgName(s.lg.b).toLowerCase()))}<p class="sm">« ${esc(bt)} » deviendra une chanson à part, en ${esc(lgName(s.lg.b).toLowerCase())}, avec le même plan et les mêmes accords. « ${esc(s.title)} » garde ses listes, son historique et ses versions dans les groupes, en ${esc(lgName(s.lg.a).toLowerCase())} seulement.</p>${L.length ? `<label class="ckl" style="margin-top:10px"><input type="checkbox" id="lgspl" checked> Ajouter « ${esc(bt)} » aux mêmes listes (${plural(L.length, 'liste')})</label>` : ''}<p class="sm" style="margin-top:8px">Pour revenir en arrière, il faudra passer par l’historique des versions.</p><div class="g2" style="margin-top:14px"><button class="big" data-a="mclose">Annuler</button><button class="big acc" data-a="lgsplok">Séparer</button></div>`
  );
}
async function lgSplit(withLists) {
  const s = cur();
  if (!s || !s.lg || !lgEdFor(s)) return;
  const fam = famOf(s.id),
    sp = E.tgt && E.tgt.why !== 'lock' ? E.tgt.sp : 'me',
    n = lgSwap(clone(E.draft));
  // la nouvelle chanson : la seconde langue seule, une nouvelle famille, la provenance gardée
  delete n.lg;
  lgFix(n);
  n.id = 's' + gid();
  n.fam = n.id;
  n.sp = sp;
  n.from = { s: spaceOf(s), id: s.id, u: +s.updated || 0 };
  for (const f of ['up', 'lock', 'cp', 'lgv', 'fav', 'ann', 'opened']) delete n[f];
  n.ctb = ctbAdd([], 'cree');
  n.created = Date.now();
  await saveSong(n);
  persoTake(n);
  if (withLists)
    for (const l of lgListsOf(fam)) {
      if (l.songIds.includes(n.id)) continue;
      l.songIds.splice(l.songIds.indexOf(fam) + 1, 0, n.id);
      await saveList(l);
    }
  // la chanson d'origine : la langue principale seule
  delete E.draft.lg;
  delete E.draft.lgv;
  lgFix(E.draft);
  E.dirty = true;
  await lgEdGo();
  toast(`« ${n.title} » est maintenant une chanson à part`);
}
/* § 8.2 : réunir avec une chanson qui existe déjà dans l'autre langue (même espace, que je peux supprimer) */
const lgCanJoin = (s, o) =>
  o.id !== s.id &&
  !o.lg &&
  !o._ref &&
  spaceOf(o) === spaceOf(s) &&
  (spaceOf(o) === 'me' || spRole(spaceOf(o)) === 'a') &&
  !isEmptySong(o);
function lgJoinPick(q) {
  const s = cur();
  if (!s || s.lg) return;
  const nq = norm(q || ''),
    L = [...S.songs.values()]
      .filter(o => lgCanJoin(s, o) && (!nq || ix(o).t.includes(nq)))
      .sort((a, b) => SR_COLL(a.title || '', b.title || ''))
      .slice(0, 60);
  const rows = L.map(
    o =>
      `<li><button class="o" data-a="lgjoinpick" data-id="${esc(o.id)}"><span class="t1">${esc(o.title || 'Sans titre')}</span><span class="a1">${esc(o.artist || '—')}</span></button></li>`
  ).join('');
  if ($('#lgjl')) {
    $('#lgjl').innerHTML = rows || '<li class="sm">Aucune chanson</li>';
    return;
  }
  lgPage(
    'Réunir avec une autre langue',
    esc(s.title || ''),
    `<div class="lgadd"><p class="sm">Choisis la même chanson dans l’autre langue. Ses paroles et ses accords servent à l’association ; elle est ensuite supprimée et ses listes passent à « ${esc(s.title)} ».</p><input type="search" id="lgjq" placeholder="Titre ou artiste" autocomplete="off"><ul class="hl" id="lgjl" style="margin-top:8px">${rows || '<li class="sm">Aucune chanson</li>'}</ul></div>`
  );
  setTimeout(() => $('#lgjq') && $('#lgjq').focus(), 0);
}
document.addEventListener('input', e => {
  if (e.target && e.target.id === 'lgjq') lgJoinPick(e.target.value);
});
/* l'autre chanson au format texte, accords entre crochets, pour l'écran d'association */
function lgJoinText(o) {
  const t = toChordPro(o).split('\n'),
    i = t.indexOf('');
  return (i < 0 ? t : t.slice(i)).filter(x => !/^\{|^%%|^>|^&/.test(x.trim())).join('\n');
}
/* après l'enregistrement de la chanson réunie : l'autre est supprimée, ses listes passent à la famille gardée */
async function lgJoinDone(keepFam, other) {
  const ofam = other.fam || famOf(other.id);
  for (const l of S.lists.values()) {
    if (!l.songIds.includes(ofam) || !(spaceOf(l) === 'me' || spCanWrite(spaceOf(l)))) continue;
    l.songIds = l.songIds.includes(keepFam)
      ? l.songIds.filter(x => x !== ofam)
      : l.songIds.map(x => (x === ofam ? keepFam : x));
    await saveList(l);
  }
  await delSong(other.id);
}
Object.assign(A, {
  lgmain: () => {
    closeModal();
    lgMainAsk();
  },
  lgsplit: () => {
    closeModal();
    lgSplitAsk();
  },
  lgsplok: () => {
    const w = !!($('#lgspl') && $('#lgspl').checked);
    closeModal();
    lgSplit(w);
  },
  lgjoin0: () => {
    closeModal();
    lgJoinPick('');
  },
  lgjoinpick: b => {
    const s = cur(),
      o = S.songs.get(b.dataset.id);
    if (!s || !o || !lgCanJoin(s, o)) return;
    closeModal();
    LGA = {
      id: s.id,
      a: 'fr',
      b: 'en',
      t: o.title && o.title !== s.title ? o.title : '',
      ar: o.artist && o.artist !== s.artist ? o.artist : '',
      yt: o.yt && o.yt !== s.yt ? o.yt : '',
      raw: lgJoinText(o),
      P: null,
      join: o.id
    };
    lgAddPaste();
    A.lgmap();
  }
});
/* tuiles du menu ⋯ de la chanson */
function lgMenuTiles(s, sing) {
  if (sing || !s) return [];
  if (!s.lg)
    return [
      tile('lgadd', 'lang', 'Ajouter une langue'),
      tile('lgjoin0', 'merge', 'Réunir avec une autre langue')
    ];
  return [
    tile('lgmain', 'lang', 'Langue principale : ' + lgName(s.lg.b).toLowerCase()),
    tile('lgsplit', 'split', 'Séparer les langues')
  ];
}
