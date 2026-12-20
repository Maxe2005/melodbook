/* ---------- accords ---------- */
const CH =
  /^\(?[A-G][#b♯♭]?(?:maj|min|m|dim|aug|sus|add|M|\+|°|ø)?\d*(?:(?:sus|add|maj|M|no|b|#|\+|-)\d+)*(?:\((?:[#b♯♭+\-]?\d+|sus\d?|add\d+|maj\d*)(?:[,\/ ]?(?:[#b♯♭+\-]?\d+))*\))?(?:\/[A-G][#b♯♭]?)?\)?\*?$/;
const OKT = /^(?:x\d+|\d+x|\|+|:?\|\|?:?|-+|n\.?c\.?|%|\(|\)|\.+|\/)$/i;
/* « N.C. » (No Chord) : silence, aucun accord. Variantes reconnues : N.C., N.C, NC, n.c., (N.C.) */
const NCR = /^\(?\s*n\.?c\.?\s*\)?$/i;
const isNC = c => NCR.test(String(c || '').trim());
const normNC = c => (isNC(c) ? 'N.C.' : c);
const isChordLine = l => {
  const tk = l.trim().split(/\s+/).filter(Boolean);
  if (!tk.length) return false;
  let c = 0;
  for (const t of tk) {
    if (CH.test(t)) c++;
    else if (!OKT.test(t)) return false;
  }
  return c > 0;
};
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
const showChord = (c, s, tr = true) => {
  const x = showChord0(c, s, tr);
  return CHORD_FX && tr && CH.test(c) ? CHORD_FX(x).c : x;
};
/* nom d'accord en HTML, avec le nom d'origine en petit quand la vue Guitariste l'a simplifié */
const chordLabel = (c, s, tr = true) => {
  const x = showChord0(c, s, tr);
  if (!(CHORD_FX && tr && CH.test(c))) return esc(x);
  const r = CHORD_FX(x);
  return esc(r.c) + (r.o ? `<small class="gto">${esc(r.o)}</small>` : '');
};
function allChords(s) {
  const out = [];
  for (const p of s.parts) {
    for (const l of p.lines) {
      if (l.k === 'l') for (const c of l.ch) if (CH.test(c.c) && !out.includes(c.c)) out.push(c.c);
      if (l.k === 'bars')
        for (const c of l.cells || []) if (CH.test(c.c) && !out.includes(c.c)) out.push(c.c);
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
