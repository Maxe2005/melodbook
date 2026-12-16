/* ---------- guitare : positions, diagrammes, difficulté, capo conseillé (moteur seul) ----------
   Specs 4.0, section 7.2 (tâche K1). Aucun écran ici : la vue Guitariste (K2) s'en sert.
   Cordes numérotées de 0 (Mi grave) à 5 (Mi aigu). Case -1 = corde étouffée (x), 0 = à vide (o).
   Avec un capo, les cases sont comptées depuis le capo : le capo joue le rôle du sillet. */

const GT_OPEN_MIDI = [40, 45, 50, 55, 59, 64];
const GT_TUNE = GT_OPEN_MIDI.map(m => m % 12);
const GT_NM = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const GT_LVL = { easy: 'Facile', barre: 'Barré', ext: 'Extension' };
const GT_MAXF = 12;

/* Positions ouvertes classiques, écrites à la main : « cases doigts ».
   L'accord joué par chaque position est retrouvé à partir de ses notes (pas de nom à tenir à jour). */
const GT_DICT = [
  'x32010 x32010', // C
  'x32310 x32410', // C7
  'x32000 x32000', // Cmaj7
  'x32033 x21034', // Cadd9
  'x32030 x21030', // Cadd9
  'x32210 x42310', // C6
  '032010 032010', // C/E
  '332010 342010', // C/G
  'xx0232 xx0132', // D
  'xx0231 xx0231', // Dm
  'xx0212 xx0213', // D7
  'xx0211 xx0211', // Dm7
  'xx0222 xx0123', // Dmaj7
  'xx0230 xx0130', // Dsus2
  'xx0233 xx0134', // Dsus4
  '2x0232 1x0243', // D/F#
  '022100 023100', // E
  '022000 023000', // Em
  '020100 020100', // E7
  '020000 020000', // Em7
  '022030 012030', // Em7
  '021100 031200', // Emaj7
  '022200 023400', // Esus4
  '020200 020300', // E7sus4
  'xx3211 xx3211', // F (petit barré)
  'xx3210 xx3210', // Fmaj7
  '320003 210003', // G
  '320033 210034', // G
  '320001 320001', // G7
  '320002 320001', // Gmaj7
  '320000 210000', // G6
  'x20003 x10003', // G/B
  'x02220 x01230', // A
  'x02210 x02310', // Am
  'x02020 x02030', // A7
  'x02010 x02010', // Am7
  'x02120 x02130', // Amaj7
  'x02200 x01200', // Asus2
  'x02230 x01240', // Asus4
  'x02030 x02040', // A7sus4
  'x21202 x21304', // B7
  'x20202 x10203' //  B7 (sans le 4e doigt)
].map(e => {
  const [f, d] = e.split(' ');
  const rd = s => [...s].map(ch => (ch === 'x' ? -1 : +ch));
  return { frets: rd(f), fingers: rd(d).map(x => Math.max(0, x)) };
});

/* Lecture d'un nom d'accord : fondamentale, notes (classes 0 à 11), basse.
   Repose sur chordIvs (js/10-editeur.js) et IDX (js/01-accords.js). */
function gtParse(c) {
  const m = String(c || '')
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .replace(/\*$/, '')
    .match(/^\(?([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?\)?$/);
  if (!m || IDX[m[1]] === undefined) return null;
  const r = IDX[m[1]],
    q = m[2],
    ivs = chordIvs(q),
    bass = m[3] && IDX[m[3]] !== undefined ? IDX[m[3]] : null;
  const rel = [...new Set(ivs.map(iv => iv % 12))];
  /* Notes facultatives à la guitare : la quinte juste des accords de 4 sons ou plus ; pour les
     accords de 11e et 13e, les extensions intermédiaires (et la tierce pour un accord de 11e). */
  const opt = new Set(rel.length >= 4 ? [7] : []);
  if (ivs.includes(21)) [14, 17].forEach(x => opt.add(x % 12));
  if (ivs.includes(17) && !/add/.test(q) && ivs.some(x => x === 10 || x === 11)) {
    opt.add(2);
    opt.add(3);
    opt.add(4);
  }
  const pcs = new Set(rel.map(x => (r + x) % 12));
  const req = new Set(rel.filter(x => x === 0 || !opt.has(x)).map(x => (r + x) % 12));
  if (bass !== null) {
    pcs.add(bass);
    req.add(bass);
  }
  return { r, q, bass, pcs, req, low: bass !== null ? bass : r };
}

/* Doigtés : 1 à 4, barré du 1er doigt quand il y a plus de 4 notes à poser. */
function gtFingers(frets) {
  const on = frets.map((f, s) => ({ f, s })).filter(x => x.f > 0);
  const fingers = frets.map(() => 0);
  if (!on.length) return { fingers, barre: null };
  const byFret = (a, b) => a.f - b.f || a.s - b.s;
  const minF = Math.min(...on.map(x => x.f)),
    at = on.filter(x => x.f === minF).map(x => x.s),
    from = Math.min(...at),
    to = Math.max(...at);
  let ok = at.length > 1;
  for (let s = from; s <= to && ok; s++) if (frets[s] >= 0 && frets[s] < minF) ok = false;
  /* barré si plus de 4 notes, ou si 3 cordes ou plus partagent la case la plus basse */
  if (on.length <= 4 && !(ok && at.length >= 3)) {
    on.sort(byFret).forEach((x, i) => (fingers[x.s] = i + 1));
    return { fingers, barre: null };
  }
  if (ok) {
    const rest = on.filter(x => x.f > minF).sort(byFret);
    if (rest.length <= 3) {
      at.forEach(s => (fingers[s] = 1));
      rest.forEach((x, i) => (fingers[x.s] = i + 2));
      return { fingers, barre: { fret: minF, from, to } };
    }
  }
  /* sinon, petit barré du dernier doigt sur les cordes aiguës (forme de La de C9, par exemple) */
  const tf = frets[5];
  if (tf <= minF) return null;
  let tfrom = 5;
  while (tfrom > 0 && frets[tfrom - 1] === tf) tfrom--;
  const low = on.filter(x => x.s < tfrom).sort(byFret);
  if (tfrom === 5 || low.length > 3 || low.some(x => x.f > tf)) return null;
  low.forEach((x, i) => (fingers[x.s] = i + 1));
  for (let s = tfrom; s <= 5; s++) fingers[s] = low.length + 1;
  return { fingers, barre: { fret: tf, from: tfrom, to: 5 } };
}

/* Barré déduit d'un doigté écrit à la main (même doigt sur plusieurs cordes, même case). */
function gtBarreOf(frets, fingers) {
  const by = {};
  frets.forEach((f, s) => {
    if (f > 0 && fingers[s]) (by[fingers[s]] = by[fingers[s]] || []).push(s);
  });
  for (const d in by) {
    const ss = by[d];
    if (ss.length > 1 && ss.every(s => frets[s] === frets[ss[0]]))
      return { fret: frets[ss[0]], from: Math.min(...ss), to: Math.max(...ss) };
  }
  return null;
}

/* Note de difficulté : score (plus bas = plus facile) et niveau easy / barre / ext. */
function gtRate(p) {
  const on = p.frets.filter(f => f > 0),
    snd = p.frets.map((f, s) => (f >= 0 ? s : -1)).filter(s => s >= 0),
    lo = Math.min(...snd),
    hi = Math.max(...snd);
  const span = on.length ? Math.max(...on) - Math.min(...on) : 0;
  const bn = p.barre ? p.barre.to - p.barre.from + 1 : 0;
  const opens = p.frets.filter(f => f === 0).length;
  let sc = new Set(p.fingers.filter(Boolean)).size * 0.4;
  if (bn >= 5) sc += 5;
  else if (bn >= 3) sc += 4;
  else if (bn === 2) sc += opens ? 1 : 2.5;
  if (span >= 3) sc += 3 * (span - 2);
  if (span === 2 && !opens && !bn) sc += 0.5;
  for (let s = lo; s <= hi; s++) if (p.frets[s] < 0) sc += 2;
  sc += 0.4 * (6 - snd.length) + 0.6 * (5 - hi);
  if (lo > 1) sc += 1;
  if (on.length && Math.max(...on) > 7) sc += 0.3 * (Math.max(...on) - 7);
  if (p.src === 'dict') sc -= 0.5;
  const lvl = span >= 3 ? 'ext' : bn >= 3 || (bn === 2 && !opens) ? 'barre' : 'easy';
  return { score: Math.round(sc * 10) / 10, lvl };
}

/* La position joue-t-elle exactement l'accord (bonnes notes, bonne basse) ? */
function gtFits(frets, ch) {
  const snd = frets.map((f, s) => (f >= 0 ? (GT_TUNE[s] + f) % 12 : -1)).filter(x => x >= 0);
  if (snd.length < 3 || snd[0] !== ch.low) return false;
  if (!snd.every(x => ch.pcs.has(x))) return false;
  for (const x of ch.req) if (!snd.includes(x)) return false;
  return true;
}

/* Recherche des positions jouables, fenêtre de 4 cases par 4 cases (formes de Mi et de La comprises). */
function gtSearch(ch) {
  const out = [];
  for (let b = 1; b <= GT_MAXF - 3; b++) {
    const opts = GT_TUNE.map(t => {
      const o = [-1];
      if (b <= 2 && ch.pcs.has(t)) o.push(0);
      for (let f = b; f <= b + 3; f++) if (ch.pcs.has((t + f) % 12)) o.push(f);
      return o;
    });
    const fr = [];
    const go = s => {
      if (s === 6) {
        if (!fr.some(f => f === b)) return;
        if (!gtFits(fr, ch)) return;
        const snd = fr.map((f, i) => (f >= 0 ? i : -1)).filter(i => i >= 0);
        if (snd.length < 4 || snd[snd.length - 1] < 4) return;
        for (let i = snd[0]; i <= snd[snd.length - 1]; i++) if (fr[i] < 0) return;
        const fg = gtFingers(fr);
        if (!fg) return;
        const bb = fg.barre,
          form =
            bb &&
            bb.to === 5 &&
            bb.from === snd[0] &&
            snd[0] < 2 &&
            fr[snd[0]] === bb.fret &&
            Math.max(...fr) - bb.fret <= 2;
        out.push({
          frets: fr.slice(),
          fingers: fg.fingers,
          barre: bb,
          src: form ? (snd[0] ? 'A' : 'E') : 'calc'
        });
        return;
      }
      for (const f of opts[s]) {
        fr[s] = f;
        go(s + 1);
      }
    };
    go(0);
  }
  return out;
}

const GT_C = new Map();
/* Toutes les positions d'un accord, de la plus facile à la plus difficile.
   Ordre : positions ouvertes classiques (src 'dict'), puis barrés en forme de Mi ou de La ('E', 'A'),
   puis les autres positions trouvées ('calc') ; dans chaque groupe, de la plus facile à la plus difficile.
   Chaque position : {frets, fingers, barre, base, src, score, lvl}. */
function gtPositions(c, max = 8) {
  const k = c + '|' + max;
  if (GT_C.has(k)) return GT_C.get(k);
  const ch = gtParse(c);
  let res = [];
  if (ch) {
    const seen = new Set(),
      all = [];
    const add = p => {
      const key = p.frets.join(',');
      if (seen.has(key)) return;
      seen.add(key);
      all.push(Object.assign(p, gtRate(p), { base: gtBase(p.frets) }));
    };
    for (const d of GT_DICT)
      if (gtFits(d.frets, ch))
        add({
          frets: d.frets.slice(),
          fingers: d.fingers.slice(),
          barre: gtBarreOf(d.frets, d.fingers),
          src: 'dict'
        });
    gtSearch(ch).forEach(add);
    const rk = p => (p.src === 'dict' ? 0 : p.src === 'calc' ? 2 : 1);
    const bf = p => (p.src === 'E' || p.src === 'A' ? p.barre.fret : 0);
    all.sort((a, b) => rk(a) - rk(b) || bf(a) - bf(b) || a.score - b.score || a.base - b.base);
    /* garder des positions variées : pas deux fois la même zone du manche avec le même niveau */
    const zones = new Set();
    for (const p of all) {
      const z = p.base + p.lvl + p.frets.findIndex(f => f >= 0);
      if (p.src === 'calc' && zones.has(z)) continue;
      zones.add(z);
      res.push(p);
      if (res.length >= max) break;
    }
  }
  GT_C.set(k, res);
  return res;
}
const gtBest = c => gtPositions(c)[0] || null;

/* Première case affichée sur le diagramme (5 cases visibles). */
function gtBase(frets) {
  const on = frets.filter(f => f > 0);
  if (!on.length || Math.max(...on) <= 5) return 1;
  return Math.min(...on);
}

/* Notes jouées (numéros MIDI), du grave à l'aigu, pour « Écouter ». */
const gtMidi = (p, capo = 0) =>
  p.frets.map((f, s) => (f >= 0 ? GT_OPEN_MIDI[s] + f + capo : -1)).filter(m => m >= 0);

/* Nom d'un accord transposé avec l'orthographe habituelle des guitaristes (Bb, F#, Eb…). */
const gtTr = (c, k) =>
  String(c).replace(/[A-G][#b♯♭]?/g, m => {
    const i = IDX[m.replace('♯', '#').replace('♭', 'b')];
    return i === undefined ? m : GT_NM[(((i + k) % 12) + 12) % 12];
  });
/* Forme à jouer avec un capo en case N (« Capo 2 : forme G = son A »). */
const gtShape = (c, capo) => (capo ? gtTr(c, -capo) : c);

/* Simplification pour débutant : accord de base (Cadd9 → C, Am7 → Am, Dsus4 → D). */
function gtSimplify(c) {
  const m = String(c || '').match(/^\(?([A-G][#b♯♭]?)(.*?)(?:\/[A-G][#b♯♭]?)?\)?\*?$/);
  if (!m) return c;
  const q = m[2].replace(/[()]/g, '');
  if (/^(m7b5|min7b5|-7b5|ø|dim|°)/.test(q)) return m[1] + 'dim';
  if (/^(aug|\+)/.test(q)) return m[1] + 'aug';
  if (/^(m|min|-)(?!aj)/.test(q)) return m[1] + 'm';
  return m[1];
}

/* Accords de la chanson tels qu'affichés (transposition appliquée), sans doublon, avec leur nombre. */
function gtSongChords(s) {
  const n = new Map();
  const put = c => {
    if (!CH.test(c)) return;
    const x = showChord(c, s);
    n.set(x, (n.get(x) || 0) + 1);
  };
  for (const p of s.parts || []) {
    for (const l of p.lines || []) {
      if (l.k === 'l') for (const c of l.ch || []) put(c.c);
      if (l.k === 'bars') for (const c of l.cells || []) put(c.c);
    }
    if (p.kind === 'staff' && p.staff)
      for (const v of ['rh', 'lh']) for (const e of p.staff[v] || []) if (e.c) put(e.c);
  }
  return n;
}

/* Difficulté d'une suite d'accords avec un capo donné. */
function gtCost(chords, capo, simple) {
  let cost = 0,
    barres = 0,
    ext = 0;
  const shapes = [];
  for (const c of chords) {
    let sh = gtShape(c, capo);
    if (simple) sh = gtSimplify(sh);
    const p = gtBest(sh);
    if (!shapes.includes(sh)) shapes.push(sh);
    if (!p) {
      cost += 10;
      continue;
    }
    cost += p.score;
    if (p.lvl === 'barre') barres++;
    if (p.lvl === 'ext') ext++;
  }
  return { capo, cost: Math.round((cost + capo * 0.3) * 10) / 10, barres, ext, shapes };
}

/* Capo conseillé (cases 0 à 7) pour une chanson ou une liste d'accords.
   Renvoie {best, all, text} ; best = null quand sans capo est déjà le plus simple. Rien n'est appliqué. */
function gtAdvise(src, opt = {}) {
  const chords = Array.isArray(src) ? [...new Set(src)] : [...gtSongChords(src).keys()];
  if (!chords.length) return { best: null, all: [], text: '' };
  const all = [];
  for (let k = 0; k <= 7; k++) all.push(gtCost(chords, k, !!opt.simple));
  const zero = all[0];
  const best = all.slice().sort((a, b) => a.barres + a.ext - (b.barres + b.ext) || a.cost - b.cost)[0];
  const better =
    best.capo > 0 &&
    (best.barres + best.ext < zero.barres + zero.ext ||
      (best.barres + best.ext === zero.barres + zero.ext && best.cost <= zero.cost - 1.5));
  const res = better ? best : null;
  return { best: res, all, text: res ? gtAdviceText(res) : '' };
}
const gtAdviceText = r => {
  const pl = (n, w) => n + ' ' + w + (n > 1 ? 's' : '');
  const hard = [r.barres && pl(r.barres, 'barré'), r.ext && pl(r.ext, 'extension')].filter(Boolean);
  return `Capo ${r.capo} → ${r.shapes.join(', ')} : ${hard.length ? hard.join(' et ') : 'sans barré'}`;
};

/* Diagramme SVG (position des doigts). Couleurs reprises du thème (currentColor, --ch, --bg).
   opt : {name : nom affiché au-dessus, fingers : numéros de doigts (oui par défaut), w : largeur en px}. */
function gtSVG(p, opt = {}) {
  const NF = 5,
    sx = 12,
    sy = 15,
    L = 22,
    T = opt.name ? 34 : 18,
    W = L + sx * 5 + 14,
    H = T + sy * NF + 6,
    fing = opt.fingers !== false,
    base = p.base || gtBase(p.frets);
  const X = s => L + s * sx,
    Y = f => T + (f - base + 0.5) * sy;
  let g = '';
  if (opt.name)
    g += `<text x="${L + sx * 2.5}" y="13" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--ch,currentColor)">${esc(opt.name)}</text>`;
  for (let s = 0; s < 6; s++)
    g += `<line x1="${X(s)}" y1="${T}" x2="${X(s)}" y2="${T + sy * NF}" stroke="currentColor" stroke-width="1"/>`;
  for (let i = 0; i <= NF; i++)
    g += `<line x1="${X(0)}" y1="${T + i * sy}" x2="${X(5)}" y2="${T + i * sy}" stroke="currentColor" stroke-width="${i === 0 && base === 1 ? 4 : 1}"/>`;
  if (base > 1)
    g += `<text x="${L - 6}" y="${T + sy * 0.5 + 4}" text-anchor="end" font-size="10" fill="currentColor">${base}</text>`;
  p.frets.forEach((f, s) => {
    const y = T - 6;
    if (f < 0)
      g += `<path d="M${X(s) - 3} ${y - 3}l6 6m0-6l-6 6" stroke="currentColor" stroke-width="1.4" fill="none"/>`;
    else if (f === 0)
      g += `<circle cx="${X(s)}" cy="${y}" r="3.2" fill="none" stroke="currentColor" stroke-width="1.2"/>`;
  });
  const b = p.barre;
  if (b)
    g += `<rect x="${X(b.from) - 5}" y="${Y(b.fret) - 5}" width="${X(b.to) - X(b.from) + 10}" height="10" rx="5" style="fill:var(--ch,currentColor)"/>`;
  p.frets.forEach((f, s) => {
    if (f <= 0) return;
    const inB = b && f === b.fret && s >= b.from && s <= b.to;
    if (!inB) g += `<circle cx="${X(s)}" cy="${Y(f)}" r="5" style="fill:var(--ch,currentColor)"/>`;
    if (fing && p.fingers[s] && (!inB || s === b.from))
      g += `<text x="${X(s)}" y="${Y(f) + 3.2}" text-anchor="middle" font-size="8" font-weight="700" style="fill:var(--bg,#fff)">${p.fingers[s]}</text>`;
  });
  const w = opt.w || W;
  return `<svg class="gtd" viewBox="0 0 ${W} ${H}" width="${w}" height="${Math.round((w * H) / W)}" role="img" aria-label="${esc((opt.name ? opt.name + ' : ' : '') + gtTab(p))}" font-family="var(--sans,sans-serif)">${g}</svg>`;
}
/* Position en texte (« x32010 »), pour l'accessibilité et les tests. */
const gtTab = p => p.frets.map(f => (f < 0 ? 'x' : f > 9 ? '(' + f + ')' : f)).join('');
