/* ---------- accords ---------- */
const CH =
  /^\(?[A-G][#b♯♭]?(?:maj|Maj|MAJ|min|Min|MIN|m|dim|Dim|DIM|aug|Aug|AUG|sus|Sus|SUS|add|Add|ADD|M|\+|°|ø)?\d*(?:(?:sus|Sus|SUS|add|Add|ADD|maj|Maj|MAJ|M|no|No|NO|b|#|\+|-)\d+)*(?:\((?:[#b♯♭+\-]?\d+|[Ss]us\d?|[Aa]dd\d+|[Mm]aj\d*)(?:[,\/ ]?(?:[#b♯♭+\-]?\d+))*\))?(?:\/[A-G][#b♯♭]?)?\)?\*{0,3}$/;
const OKT = /^(?:x\d+|\d+x|\|+|:?\|\|?:?|-+|n\.?c\.?|%|\(|\)|\.+|\/|\*{1,3})$/i;
/* « N.C. » (No Chord) : silence, aucun accord. Variantes reconnues : N.C., N.C, NC, n.c., (N.C.) */
const NCR = /^\(?\s*n\.?c\.?\s*\)?$/i;
const isNC = c => NCR.test(String(c || '').trim());
const normNC = c => (isNC(c) ? 'N.C.' : c);
const isChordLine = l => {
  const tk = l.trim().split(/\s+/).filter(Boolean);
  if (!tk.length) return false;
  let c = 0;
  for (const t of tk) {
    if (CH.test(t) || isNC(t)) c++;
    else if (!OKT.test(t)) return false;
  }
  return c > 0;
};
/* Accords facultatifs : écrits entre parenthèses « (Am) » ou entre crochets « [ Am ] » dans les grilles copiées,
   seuls ou en groupe « (C G Am) ». Gardés dans la chanson sous la forme « (Am) », un accord à la fois : la
   transposition, les diagrammes et l'analyse lisent l'accord sans ses parenthèses. */
const isOpt = c => /^\(.+\)$/.test(String(c || '')) && CH.test(String(c));
const optOff = c => (isOpt(c) ? String(c).slice(1, -1) : String(c || ''));
const optOn = c => (!c || isNC(c) || isOpt(c) || !CH.test(c) ? c : '(' + c + ')');
/* jetons d'une ligne d'accords (textes) → mêmes jetons, accords d'un groupe entre parenthèses marqués facultatifs
   un par un (« (C G) » → « (C) », « (G) »), parenthèses seules vidées (''), le reste inchangé */
function optMark(tk) {
  const bal = s => (s.match(/\(/g) || []).length - (s.match(/\)/g) || []).length;
  let grp = false;
  return tk.map(t => {
    if (t === '(' || t === ')') {
      grp = t === '(';
      return '';
    }
    let core = t,
      open = false,
      close = false;
    if (core[0] === '(' && bal(core) > 0) {
      open = true;
      core = core.slice(1);
    }
    if (core.endsWith(')') && bal(core) < 0) {
      close = true;
      core = core.slice(0, -1);
    }
    const inG = open || close || grp;
    if (open) grp = true;
    if (close) grp = false;
    if (inG && core && CH.test(core) && !isNC(core)) return '(' + core + ')';
    return open || close ? core || t : t;
  });
}
/* [{p, t}] → [{p, c}] : un accord précédé d'une parenthèse seule prend sa position */
function optToks(tk) {
  const m = optMark(tk.map(x => x.t)),
    out = [];
  let at = -1;
  m.forEach((c, i) => {
    if (!c) {
      if (tk[i].t === '(') at = tk[i].p;
      return;
    }
    out.push({ p: at >= 0 ? at : tk[i].p, c });
    at = -1;
  });
  return out;
}
/* ligne d'accords copiée avec des crochets (« D7 G7sus4 [ C ] », « [ G/B ] C6 ») : lue avec des parenthèses à la
   place, à la même largeur (« [C] » seul n'a jamais été un en-tête : secHead refuse un nom d'accord). Toute autre
   ligne : inchangée. */
function optBr(l) {
  if (!/[\[\]]/.test(l)) return l;
  const v = l.replace(/\[/g, '(').replace(/\]/g, ')');
  return isChordLine(v) || (typeof isGrid === 'function' && isGrid(v)) ? v : l;
}
/* grille avec accords facultatifs (« | F/A (Fm/Ab) | », « | ( C | G ) | ») : chaque accord marqué seul */
function optGrid(l) {
  const parts = String(l).split(/(\s+|\|)/),
    at = [];
  parts.forEach((t, i) => t && !/^\s+$|^\|$/.test(t) && at.push(i));
  if (!at.some(i => /[()]/.test(parts[i]))) return l;
  const m = optMark(at.map(i => parts[i]));
  at.forEach((i, j) => (parts[i] = m[j]));
  return parts.join('');
}
const isTab = l =>
  /^\s*[A-Ga-g][#b]?\s*\|.*[-0-9]/.test(l) || (/^\s*\|?[-0-9hpbr\/\\~x|]{8,}\s*$/.test(l) && /-{3}/.test(l));
const SH = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'],
  FL = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const IDX = {
  C: 0,
  'B#': 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  F: 5,
  'E#': 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
  Cb: 11
};
const trN = (n, k, fl) => {
  const i = IDX[n.replace('♯', '#').replace('♭', 'b')];
  return i === undefined ? n : (fl ? FL : SH)[(((i + k) % 12) + 12) % 12];
};
const trChord = (c, k, fl) => c.replace(/[A-G][#b♯♭]?/g, m => trN(m, k, fl));
const respell = s => (s.shift || 0) !== 0 || !!s.fl !== !!s.fl0;
/* Transformation d'affichage posée le temps de dessiner une chanson (vue Guitariste, js/27-vues.js :
   formes au capo, simplification). Reçoit l'accord transposé, renvoie {c : nom affiché, o : nom d'origine
   montré en petit, ou rien}. Nulle partout ailleurs (éditeur, analyse, export). */
let CHORD_FX = null;
const showChord0 = (c, s, tr = true) =>
  CH.test(c) && tr && respell(s) ? trChord(c, s.shift || 0, !!s.fl) : c;
/* un accord facultatif « (G) » passe par CHORD_FX sans ses parenthèses, remises ensuite */
const chordFx = x => {
  if (!isOpt(x)) return CHORD_FX(x);
  const r = CHORD_FX(optOff(x));
  return { c: '(' + r.c + ')', o: r.o };
};
const showChord = (c, s, tr = true) => {
  const x = showChord0(c, s, tr);
  return CHORD_FX && tr && CH.test(c) ? chordFx(x).c : x;
};
/* nom d'accord en HTML, avec le nom d'origine en petit quand la vue Guitariste l'a simplifié */
const chordLabel = (c, s, tr = true) => {
  const x = showChord0(c, s, tr);
  if (!(CHORD_FX && tr && CH.test(c))) return esc(x);
  const r = chordFx(x);
  return esc(r.c) + (r.o ? `<small class="gto">${esc(r.o)}</small>` : '');
};
function allChords(s) {
  const out = [];
  for (const p of s.parts) {
    for (const l of p.lines) {
      for (const c of l.k === 'l' ? l.ch : l.k === 'bars' ? l.cells || [] : []) {
        const x = optOff(c.c);
        if (CH.test(x) && !out.includes(x)) out.push(x);
      }
    }
    if (p.kind === 'staff' && p.staff)
      for (const v of ['rh', 'lh'])
        for (const e of p.staff[v] || []) if (e.c && CH.test(e.c) && !out.includes(e.c)) out.push(e.c);
  }
  return out;
}
function detectFlats(s) {
  let f = 0,
    h = 0;
  for (const c of allChords(s)) {
    const m = c.match(/^\(?[A-G]([#b♯♭])/);
    if (m) {
      if (m[1] === 'b' || m[1] === '♭') f++;
      else h++;
    }
  }
  return f > h;
}
function songKey(s) {
  const raw = s.key || detectKey(s);
  if (!raw) return '';
  const m = raw.match(/^([A-G][#b♯♭]?)(.*)$/);
  return m && respell(s) ? trN(m[1], s.shift || 0, !!s.fl) + m[2] : raw;
}
