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
  if (!okN || !okP) {
    p = lgMapPos(
      l.text,
      l.ch.map(c => c.p),
      t
    );
    rv = 1;
  }
  l.tw = { t, p };
  if (rv) l.tw.rv = 1;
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
function lgSide(s) {
  if (!s || !s.lg) return 'a';
  const v = lgOk(s.lgv) ? s.lgv : lgOk(S.prefs.lgPref) ? S.prefs.lgPref : '';
  return v && v === s.lg.b ? 'b' : 'a';
}
const lgCur = s => (s && s.lg ? (lgSide(s) === 'b' ? s.lg.b : s.lg.a) : '');
const lgTitle = s => (s && s.lg && lgSide(s) === 'b' && s.lg.t ? s.lg.t : (s && s.title) || '');
const lgArtist = s => (s && s.lg && lgSide(s) === 'b' && s.lg.ar ? s.lg.ar : (s && s.artist) || '');
/* ligne vue dans la seconde langue */
function lgLineB(l) {
  if (l.k !== 'l' || !l.tw) return l;
  const n = { ...l, text: l.tw.t, ch: l.ch.map((c, i) => ({ p: l.tw.p[i] ?? l.tw.t.length, c: c.c })) };
  delete n.vx; // lignes de voix secondaires de la seconde langue : étape L5
  return n;
}
/* la chanson telle qu'elle s'affiche dans la langue choisie (copie de lecture : rien n'est enregistré dessus) */
function lgView(s, side) {
  if (!s || !s.lg || (side || lgSide(s)) !== 'b') return s;
  const L = s.lg;
  return {
    ...s,
    title: L.t || s.title,
    artist: L.ar || s.artist,
    yt: L.yt || s.yt,
    _lgb: 1,
    parts: s.parts.map(p => {
      const q = { ...p, lines: (p.lines || []).map(lgLineB) };
      if (L.yt) q.t = p.tb != null ? p.tb : null; // autre vidéo : son propre minutage
      return q;
    })
  };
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
  return ('~' + s.lg.b + (l.tw.rv ? '?' : '') + ' ' + t.replace(/\s+$/, '')).replace(/\s+$/, '');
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
  const r = lgParseChords(m[3] || '');
  return { t: r.text, p: r.ch.map(c => c.p), c: r.ch.map(c => c.c), ...(m[2] ? { rv: 1 } : {}) };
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
    const k = lgTopLine();
    s.lgv = lgSide(s) === 'b' ? s.lg.a : s.lg.b;
    if (s._vis) {
      rSong();
    } else {
      await saveSong(s);
      rSong();
      rTools();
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
  return prefBlock(
    'Chansons en deux langues',
    prefSegm(
      'lgPref',
      [['', 'Principale'], ...L.map(c => [c, lgName(c)])],
      lgOk(S.prefs.lgPref) ? S.prefs.lgPref : ''
    ),
    'La langue ouverte par défaut. La pastille « FR · EN » d’une chanson bascule d’une langue à l’autre, et la chanson retient ton dernier choix.'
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
