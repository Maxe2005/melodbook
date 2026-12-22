/* ---------- Export PDF (specs 4.1, section 7, tâche X1) ----------
   L'app fabrique elle-même un vrai fichier PDF (A4 portrait) et le télécharge : plus de fenêtre
   d'impression.
   - Bibliothèques : jsPDF 4.2.1 et svg2pdf.js 2.9.0 (MIT), hébergées dans lib/ avec une empreinte SRI,
     chargées seulement à l'ouverture de la fenêtre d'export (et mises en cache par le service worker).
   - Mise en page faite ici, en millimètres : le moteur produit une liste d'ordres de dessin par page
     (texte, traits, rectangles, chemins, portées). Cette liste est dessinée en SVG pour l'aperçu et par
     jsPDF pour le fichier : l'aperçu est fidèle.
     - chaque accord est placé à la largeur mesurée (getTextWidth, police Helvetica du PDF) du début de la
       ligne de paroles ; lignes de voix placées de la même façon ;
     - grilles en tableau à cases égales ; portées abcjs converties en dessin vectoriel (svg2pdf) ;
     - ♯, ♭, signes de reprise et noire du tempo dessinés en vectoriel (Helvetica ne les a pas) ;
     - pagination : une partie qui tient sur une page (ou une colonne) n'est jamais coupée ; sinon on
       coupe entre deux lignes, jamais entre une ligne d'accords et ses paroles, ni dans une grille ou
       une portée.
   - PDF d'une liste : page de garde avec un sommaire cliquable, une nouvelle page par chanson, ou les
     chansons à la suite (Compact).
   Pour mettre une bibliothèque à jour : remplacer le fichier de lib/ (pris sur npm, empreinte du paquet
   vérifiée) puis recalculer l'empreinte :
   echo "sha384-$(openssl dgst -sha384 -binary lib/jspdf.umd.min.js | base64 -w0)" */
const PDF_LIBS = [
  ['lib/jspdf.umd.min.js', 'sha384-qovJwSBbRDPP5cEjCp8S0UP66wrvnjaa60XMOGzTNanrThcrGfXfnZkvgY8N1KT3'],
  ['lib/svg2pdf.umd.min.js', 'sha384-vNyMZsDT/d+7kwFpauX34njiwXMRe3ZxsLNeO1NooSoUpIkeO77S39xRAJ4VQ+D2']
];
let pdfLibP = null;
function loadPdfLibs() {
  if (window.jspdf && window.jspdf.jsPDF && window.svg2pdf) return Promise.resolve(window.jspdf.jsPDF);
  if (pdfLibP) return pdfLibP;
  pdfLibP = (async () => {
    if (!(window.jspdf && window.jspdf.jsPDF)) await loadScript(PDF_LIBS[0]);
    if (!window.svg2pdf) await loadScript(PDF_LIBS[1]);
    if (!(window.jspdf && window.jspdf.jsPDF)) throw new Error('jspdf');
    return window.jspdf.jsPDF;
  })().catch(e => {
    pdfLibP = null;
    throw e;
  });
  return pdfLibP;
}

/* ---------- mesures ---------- */
const PDF_PT = 25.4 / 72; // 1 pt en mm
const PDF_W = 210,
  PDF_H = 297,
  PDF_ML = 17,
  PDF_MR = 15,
  PDF_MT = 15,
  PDF_MB = 17,
  PDF_GAP = 8; // entre deux colonnes
const PDF_CW = PDF_W - PDF_ML - PDF_MR;
const PDF_SIZES = { s: 9.5, m: 11, l: 13 };
const PDF_MIN = 9; // « Tenir sur une page » ne descend pas en dessous
const PDF_INK = '#111111',
  PDF_MUTE = '#666666',
  PDF_CH = '#9a4d00',
  PDF_NOTE = '#f1f1f1';
/* La police standard du PDF (Helvetica, codage Windows-1252) n'a que les caractères latins courants.
   Chaque caractère est remplacé par un seul autre (les positions des accords restent justes). */
const PDF_CP = new Set([...'€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ']);
const pdfTx = t =>
  String(t ?? '').replace(/[^\x20-\x7e\xa0-\xff]/g, c =>
    c === '\t'
      ? ' '
      : PDF_CP.has(c)
        ? c
        : c === '♯'
          ? '#'
          : c === '♭'
            ? 'b'
            : c === '\u2009' || c === '\u202f'
              ? ' '
              : '?'
  );
/* Polices du PDF (specs 4.2, 10.2). jsPDF n'accepte pas le woff2 : les polices de lecture et des accords
   choisies dans Plus › Apparence sont chargées en ttf (fonts/) au moment d'un export seulement, puis
   gardées en cache par le service worker. « Système » (ou échec du chargement) : Helvetica, comme avant. */
const PDF_FONTFILE = {
  atk: 'atkinson-hyperlegible',
  lex: 'lexend',
  lit: 'literata',
  jet: 'jetbrains-mono'
};
const PDF_FAM = { r: 'helvetica', c: 'helvetica' }; // police jsPDF de chaque rôle (r : paroles, c : accords)
const PDF_CSS = {}; // famille CSS de l'aperçu, par police jsPDF
const PDF_B64 = new Map();
let pdfFK = '';
async function pdfFontB64(file) {
  if (PDF_B64.has(file)) return PDF_B64.get(file);
  const r = await fetch('fonts/' + file + '.ttf');
  if (!r.ok) throw new Error('police ' + file);
  const u = new Uint8Array(await r.arrayBuffer());
  let b = '';
  for (let i = 0; i < u.length; i += 0x8000) b += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  const v = btoa(b);
  PDF_B64.set(file, v);
  return v;
}
/* charge les polices choisies ; renvoie une clé qui change quand le choix change */
async function pdfFontsLoad() {
  const want = { r: S.prefs.fRead, c: S.prefs.fChord };
  for (const role of ['r', 'c']) {
    const id = want[role];
    const fn = PDF_FONTFILE[id];
    PDF_FAM[role] = 'helvetica';
    delete PDF_CSS['mb' + role];
    if (!fn) continue;
    try {
      await Promise.all([pdfFontB64(fn + '-400'), pdfFontB64(fn + '-700')]);
      PDF_FAM[role] = 'mb' + role;
      PDF_CSS['mb' + role] = `'${(FONT_LIST[role === 'r' ? 'fRead' : 'fChord'].find(f => f[0] === id) || [])[2] || 'sans-serif'}', sans-serif`;
    } catch (e) {
      console.warn('police du PDF indisponible', e);
    }
  }
  const k = PDF_FAM.r + PDF_FAM.c + want.r + want.c;
  if (k !== pdfFK) {
    pdfFK = k;
    PDF_TW.clear();
    pdfM = null;
  }
}
/* inscrit les polices chargées dans un document jsPDF */
function pdfFontsApply(d) {
  for (const role of ['r', 'c']) {
    if (PDF_FAM[role] === 'helvetica') continue;
    const fn = PDF_FONTFILE[S.prefs[role === 'r' ? 'fRead' : 'fChord']];
    for (const [w, sts] of [
      ['400', ['normal', 'italic']],
      ['700', ['bold', 'bolditalic']]
    ]) {
      d.addFileToVFS(fn + '-' + w + '.ttf', PDF_B64.get(fn + '-' + w));
      for (const st of sts) d.addFont(fn + '-' + w + '.ttf', PDF_FAM[role], st);
    }
  }
}
let pdfM = null;
const PDF_TW = new Map();
/* largeur d'un texte en mm, mesurée par jsPDF dans la police du fichier */
function pdfW(t, pt, st = 'normal', f = 'helvetica') {
  if (!t) return 0;
  const k = f + st + pt + '|' + t;
  let w = PDF_TW.get(k);
  if (w == null) {
    pdfM.setFont(f, st);
    pdfM.setFontSize(pt);
    w = pdfM.getTextWidth(t);
    if (PDF_TW.size > 20000) PDF_TW.clear();
    PDF_TW.set(k, w);
  }
  return w;
}
const pdfCol = c => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : '');
/* couleur un peu plus sombre (titres des parties lisibles sur papier blanc) */
function pdfDark(c, k = 0.72) {
  c = pdfCol(c) || '#555555';
  const n = parseInt(c.slice(1), 16),
    f = v =>
      Math.round(v * k)
        .toString(16)
        .padStart(2, '0');
  return '#' + f(n >> 16) + f((n >> 8) & 255) + f(n & 255);
}
/* découpe un texte en lignes d'au plus maxW mm */
function pdfWrap(t, pt, st, maxW, f) {
  const out = [];
  for (const para of String(t ?? '')
    .split('\n')
    .map(pdfTx)) {
    const ws = para.split(/ +/);
    let cur = '';
    for (let w of ws) {
      while (pdfW(w, pt, st, f) > maxW && w.length > 1) {
        // mot trop long : coupé au caractère
        if (cur) (out.push(cur), (cur = ''));
        let i = w.length - 1;
        while (i > 1 && pdfW(w.slice(0, i), pt, st, f) > maxW) i--;
        out.push(w.slice(0, i));
        w = w.slice(i);
      }
      const nx = cur ? cur + ' ' + w : w;
      if (cur && pdfW(nx, pt, st, f) > maxW) {
        out.push(cur);
        cur = w;
      } else cur = nx;
    }
    out.push(cur);
  }
  return out;
}

/* ---------- ordres de dessin ----------
   tx : texte {x, y (ligne de base), s (pt), st, f, c, txt, w}
   rc : rectangle {x, y, w, h, fill?, stroke?, lw?, r?}
   ln : trait {x1, y1, x2, y2, c, lw}
   ci : disque {x, y, r, c} · el : ellipse {x, y, rx, ry, c}
   pa : chemin {d: [['M', x, y], ['L', x, y], ['C', x1, y1, x2, y2, x, y], ['Z']], fill? | stroke + lw}
   svg : portée {x, y, w, h, el} · lk : lien vers une page {x, y, w, h, pg} */
function pdfText(ops, txt, x, y, pt, o = {}) {
  txt = pdfTx(txt);
  if (!txt) return 0;
  const st = o.st || 'normal',
    f = o.f || 'helvetica',
    w = pdfW(txt, pt, st, f);
  if (txt.trim()) ops.push({ t: 'tx', x, y, s: pt, st, f, c: o.c || PDF_INK, txt, w });
  return w;
}
/* déplace un ordre de dessin */
function pdfMv(op, dx, dy) {
  const o = { ...op };
  for (const k of ['x', 'x1', 'x2']) if (o[k] != null) o[k] += dx;
  for (const k of ['y', 'y1', 'y2']) if (o[k] != null) o[k] += dy;
  if (o.d) o.d = o.d.map(c => c.map((v, i) => (i === 0 ? v : v + (i % 2 ? dx : dy))));
  return o;
}
/* ♯ et ♭ dessinés (em : taille du texte en mm, y : ligne de base) */
const PDF_GW = { s: 0.5, f: 0.44 };
function pdfGlyph(ops, g, x, y, em, c) {
  const P = (a, b) => [x + a * em, y + b * em];
  if (g === 's') {
    for (const [a, top] of [
      [0.15, -0.82],
      [0.31, -0.88]
    ])
      ops.push({ t: 'rc', x: x + a * em, y: y + top * em, w: 0.055 * em, h: 0.9 * em, fill: c });
    for (const [yl, yr] of [
      [-0.5, -0.6],
      [-0.2, -0.3]
    ]) {
      const th = 0.12;
      ops.push({
        t: 'pa',
        fill: c,
        d: [
          ['M', ...P(0.03, yl)],
          ['L', ...P(0.47, yr)],
          ['L', ...P(0.47, yr + th)],
          ['L', ...P(0.03, yl + th)],
          ['Z']
        ]
      });
    }
  } else {
    ops.push({ t: 'rc', x: x + 0.05 * em, y: y - 0.86 * em, w: 0.07 * em, h: 0.88 * em, fill: c });
    ops.push({
      t: 'pa',
      stroke: c,
      lw: 0.08 * em,
      d: [
        ['M', ...P(0.1, -0.3)],
        ['C', ...P(0.24, -0.5), ...P(0.46, -0.42), ...P(0.37, -0.22)],
        ['C', ...P(0.31, -0.09), ...P(0.18, -0.03), ...P(0.1, 0.01)]
      ]
    });
  }
}
/* nom d'accord découpé : altérations dessinées (« Bbm7/F# » → B ♭ m7/F ♯) */
function pdfChordRuns(c) {
  const out = [];
  let buf = '';
  for (let i = 0; i < c.length; i++) {
    const ch = c[i];
    if (/[#♯b♭]/.test(ch) && /[A-G]/.test(c[i - 1] || '')) {
      if (buf) out.push({ t: buf });
      buf = '';
      out.push({ g: ch === '#' || ch === '♯' ? 's' : 'f' });
    } else buf += ch;
  }
  if (buf) out.push({ t: buf });
  return out;
}
function pdfChordW(c, pt, st = 'bold') {
  if (!CH.test(c)) return pdfW(pdfTx(c), pt, st, PDF_FAM.c);
  return pdfChordRuns(c).reduce(
    (a, r) => a + (r.g ? PDF_GW[r.g] * pt * PDF_PT : pdfW(pdfTx(r.t), pt, st, PDF_FAM.c)),
    0
  );
}
function pdfChord(ops, c, x, y, pt, col = PDF_CH, st = 'bold') {
  if (!CH.test(c)) return pdfText(ops, c, x, y, pt, { st, c: PDF_MUTE, f: PDF_FAM.c });
  const em = pt * PDF_PT;
  let w = 0;
  for (const r of pdfChordRuns(c)) {
    if (r.g) {
      pdfGlyph(ops, r.g, x + w, y, em, col);
      w += PDF_GW[r.g] * em;
    } else w += pdfText(ops, r.t, x + w, y, pt, { st, c: col, f: PDF_FAM.c });
  }
  return w;
}
/* signes de reprise ‖: et :‖ (mêmes formes que dans l'app, boîte de 10 × 20), hauteur h en mm */
function pdfRep(ops, kind, x, y, h, c = PDF_INK) {
  const k = h / 20,
    R = (a, w) => ops.push({ t: 'rc', x: x + a * k, y, w: w * k, h, fill: c }),
    D = a => [7, 13].forEach(b => ops.push({ t: 'ci', x: x + a * k, y: y + b * k, r: 1.4 * k, c }));
  if (kind === 's') {
    R(0, 2.6);
    R(4.2, 1);
    D(8.2);
  } else {
    D(1.8);
    R(4.8, 1);
    R(7.4, 2.6);
  }
  return 10 * k;
}
/* noire du tempo (♩) */
function pdfQuarter(ops, x, y, em, c) {
  ops.push({ t: 'el', x: x + 0.27 * em, y: y - 0.17 * em, rx: 0.27 * em, ry: 0.19 * em, c });
  ops.push({ t: 'rc', x: x + 0.48 * em, y: y - 0.95 * em, w: 0.07 * em, h: 0.78 * em, fill: c });
  return 0.6 * em;
}
/* ligne de base d'un texte de taille pt dans une bande de hauteur L commençant en top */
const pdfBase = (top, L, pt) => top + (L - pt * PDF_PT) / 2 + pt * PDF_PT * 0.78;

/* ---------- blocs : un bloc = {h, ops (relatifs à son coin haut gauche), k (sorte), keep} ---------- */
/* contexte : {s, o, W (largeur), pt} */
function pdfCtx(s, o, W, pt) {
  const em = pt * PDF_PT,
    fc = pt * 0.95,
    fv = pt * 0.78,
    fn = pt * 0.8;
  return {
    s,
    o,
    W,
    pt,
    em,
    fc,
    fv,
    fn,
    Lly: em * 1.32,
    Lch: fc * PDF_PT * 1.2,
    Lv: fv * PDF_PT * 1.3,
    sg: !!o.sing && isSinger()
  };
}
/* texte de l'accord affiché (transposition selon l'option) */
const pdfShow = (x, c) => (CH.test(c) ? showChord0(c, x.s, !!x.o.tr) : c);

/* notes sous une ligne (partagée, puis perso) */
function pdfNotes(x, ln, ops, y) {
  const list = [];
  if (x.o.notes && ln.note && String(ln.note).trim()) list.push({ t: ln.note, me: false });
  if (x.o.ann) {
    const n = annNotes(x.s, ln);
    if (n.length) list.push({ t: n.join('\n'), me: true });
  }
  for (const n of list) {
    const lab = n.me ? 'moi : ' : '',
      lw = lab ? pdfW(lab, x.fn, 'bold') : 0,
      rows = pdfWrap(n.t, x.fn, 'italic', x.W - 4 - lw),
      L = x.fn * PDF_PT * 1.3,
      h = rows.length * L + 1.6;
    y += 0.6;
    ops.push({ t: 'rc', x: 0, y, w: x.W, h, fill: PDF_NOTE, r: 1 });
    if (lab) pdfText(ops, lab, 1.6, pdfBase(y + 0.8, L, x.fn), x.fn, { st: 'bold', c: PDF_MUTE });
    rows.forEach((r, i) =>
      pdfText(ops, r, 1.6 + lw, pdfBase(y + 0.8 + i * L, L, x.fn), x.fn, { st: 'italic', c: '#333333' })
    );
    y += h;
  }
  return y;
}

/* ligne de paroles (accords au-dessus, lignes de voix en dessous), coupée en plusieurs rangées si besoin */
function pdfLyItem(x, ln, pi, mk) {
  const { s, o } = x,
    p = s.parts[pi];
  let text = pdfTx(ln.text || '');
  const hasText = !!text.trim();
  // vue Chanteur + Paroles seules : ma voix en couleur et en gras, les autres en gris (R2)
  const role = x.sg ? vxRole(s, ln.voice || (p && p.voice)) : '';
  const mv = role === 'me' ? vxVoice(s, myVoice(s)) : null;
  const lyC = role === 'me' ? pdfDark((mv && mv.color) || PDF_CH, 0.85) : role === 'ot' ? PDF_MUTE : PDF_INK,
    lySt = role === 'me' ? 'bold' : 'normal',
    lyPt = role === 'ot' ? x.pt * 0.88 : x.pt;
  const showCh = !(o.sing && hasText);
  const chords = showCh ? [...(ln.ch || [])].filter(c => c.c && c.c.trim()).sort((a, b) => a.p - b.p) : [];
  const rows = (ln.vx || []).filter(
    e => vxVoice(s, e.v) && e.segs && e.segs.length && (o.vx || (x.sg && vxRole(s, e.v) === 'me'))
  );
  // une ligne faite seulement de voix : des espaces gardent l'écart entre ses morceaux
  const far = Math.max(0, ...rows.flatMap(e => e.segs.map(g => g.p | 0)));
  if (!hasText && far > text.length) text = text.padEnd(far, ' ');
  const n = text.length,
    cl = v => clamp(v | 0, 0, n);
  // points d'ancrage : début, accords, morceaux de voix, débuts de mots
  const an = new Set([0]);
  chords.forEach(c => an.add(cl(c.p)));
  rows.forEach(e => e.segs.forEach(g => an.add(cl(g.p))));
  for (let i = 1; i < n; i++) if (/\s/.test(text[i - 1]) && !/\s/.test(text[i])) an.add(i);
  const pts = [...an].sort((a, b) => a - b);
  const gapC = x.em * 0.45;
  const units = pts.map((a, i) => {
    const b = i + 1 < pts.length ? pts[i + 1] : n,
      t = text.slice(a, b),
      cs = chords.filter(c => cl(c.p) === a).map(c => pdfShow(x, c.c)),
      sg = rows.map(e =>
        e.segs
          .filter(g => cl(g.p) === a)
          .map(g => g.t)
          .join(' ')
      );
    const tw = pdfW(t, lyPt, lySt, PDF_FAM.r),
      cw = cs.length ? cs.reduce((m, c) => m + pdfChordW(c, x.fc), 0) + gapC * (cs.length - 1) : 0,
      last = i === pts.length - 1;
    return {
      a,
      t,
      cs,
      sg,
      tw,
      w: cs.length ? Math.max(tw, cw + (last ? 0 : gapC)) : tw,
      ws: a === 0 || /\s/.test(text[a - 1])
    };
  });
  // préfixe (‖:, voix de la ligne) et suffixe (:‖ ×N)
  const rp = ln.rep > 1,
    st = rp || mk === 'gs';
  const bandH = (chords.length ? x.Lch : 0) + (hasText || !chords.length ? x.Lly : 0);
  const repW = h => (h / 20) * 10 + 1;
  const vchip = o.vx && ln.voice ? vxVoice(s, ln.voice) : null;
  const preW = (st ? repW(bandH) : 0) + (vchip ? pdfW(pdfTx(vchip.name), x.fv, 'bold') + 1.5 : 0);
  const endTxt = rp ? '×' + ln.rep : '',
    sufW = rp ? repW(bandH) + pdfW(endTxt, x.pt * 0.85, 'bold') + 1 : 0;
  // rangées : on coupe entre deux mots (un mot trop long est coupé entre ses morceaux)
  const words = [];
  units.forEach(u => (u.ws || !words.length ? words.push([u]) : words[words.length - 1].push(u)));
  const ind = x.em * 0.8,
    lines = [[]];
  let cx = preW;
  words.forEach((wd, wi) => {
    const ww = wd.reduce((m, u) => m + u.w, 0),
      room = x.W - (wi === words.length - 1 ? sufW : 0);
    if (lines[lines.length - 1].length && cx + ww > room) {
      lines.push([]);
      cx = ind;
    }
    for (const u of wd) {
      if (lines[lines.length - 1].length && cx + u.w > x.W) {
        lines.push([]);
        cx = ind;
      }
      lines[lines.length - 1].push(u);
      cx += u.w;
    }
  });
  const ops = [];
  let y = 0;
  lines.forEach((row, ri) => {
    const hasC = row.some(u => u.cs.length),
      rowText = row.some(u => u.t.trim()),
      top = y,
      hC = hasC ? x.Lch : 0,
      hL = rowText || (!hasC && !rows.length) ? x.Lly : 0;
    let xx = ri === 0 ? 0 : ind; // les rangées suivantes sont un peu en retrait
    if (ri === 0 && st) xx += pdfRep(ops, 's', xx, top + 0.4, Math.max(hC + hL, x.Lly) - 0.8) + 1;
    if (ri === 0 && vchip) {
      const c = pdfDark(vchip.color || '#666666', 0.8);
      xx += pdfText(ops, vchip.name, xx, pdfBase(top + hC, x.Lly, x.fv), x.fv, { st: 'bold', c }) + 1.5;
    }
    const pos = [];
    row.forEach(u => {
      pos.push(xx);
      let cxx = xx;
      u.cs.forEach(c => (cxx += pdfChord(ops, c, cxx, pdfBase(top, x.Lch, x.fc), x.fc) + gapC));
      if (u.t) pdfText(ops, u.t, xx, pdfBase(top + hC, x.Lly, lyPt), lyPt, { st: lySt, c: lyC, f: PDF_FAM.r });
      xx += u.w;
    });
    if (rp && ri === lines.length - 1) {
      xx += 1;
      xx += pdfRep(ops, 'e', xx, top + 0.4, Math.max(hC + hL, x.Lly) - 0.8) + 0.6;
      pdfText(ops, endTxt, xx, pdfBase(top + hC, x.Lly, x.pt * 0.85), x.pt * 0.85, {
        st: 'bold',
        c: PDF_MUTE
      });
    }
    y = top + hC + hL;
    // lignes de voix secondaires : le texte ne pousse pas les paroles, il déborde sur la suite de sa rangée
    rows.forEach((e, k) => {
      if (!row.some(u => u.sg[k])) return;
      const v = vxVoice(s, e.v),
        r = vxRole(s, e.v),
        c = r === 'ot' ? '#888888' : pdfDark(v.color || '#666666', 0.8),
        sty = r === 'me' ? 'bold' : 'italic',
        b = pdfBase(y, x.Lv, x.fv);
      let end = -1;
      const first = Math.min(...e.segs.map(g => cl(g.p)));
      row.forEach((u, j) => {
        if (!u.sg[k]) return;
        let px = Math.max(pos[j], end + 1);
        if (u.a === first) px += pdfText(ops, v.name + ' ', px, b, x.fv * 0.9, { st: 'bold', c });
        px += pdfText(ops, u.sg[k], px, b, x.fv, { st: sty, c });
        end = px;
      });
      y += x.Lv;
    });
  });
  y = pdfNotes(x, ln, ops, y);
  return { h: y, ops, k: hasText ? 'ly' : 'ch' };
}

/* grille de mesures : cases de largeur variable selon le nombre d'accords, retour à la ligne entre deux mesures,
   accords réduits jusqu'à 80 % au-delà de 4 (specs 4.2, § 9) ; signes de reprise */
function pdfGridItem(x, ln, mk) {
  const { s } = x,
    sig = s.sig || 4,
    bs = barsLayout(ln.cells, sig);
  const ops = [];
  if (!bs.length) {
    pdfText(ops, 'Grille vide', 0, pdfBase(0, x.Lly, x.fn), x.fn, { st: 'italic', c: PDF_MUTE });
    return { h: x.Lly, ops, k: 'grid' };
  }
  const H = x.fc * PDF_PT * 2.1,
    rp = ln.rep > 1,
    st = rp || mk === 'gs',
    left = st ? (H / 20) * 10 + 1.2 : 0,
    endTxt = rp ? '×' + ln.rep : '',
    right = rp ? (H / 20) * 10 + 1.6 + pdfW(endTxt, x.pt * 0.85, 'bold') : 0;
  // contenu de chaque mesure
  const sigOf = bar => bar.map(c => (c.cont ? '~' : c.c) + ':' + c.b).join(' ');
  let prev = '';
  const cells = bs.map(bar => {
    const sg = sigOf(bar),
      same = sg === prev && !bar[0].cont;
    prev = sg;
    if ((bar.length === 1 && bar[0].cont) || same)
      return { pc: true, need: pdfW('%', x.fc, 'bold', PDF_FAM.c) + 4, w: 1, fc: x.fc };
    const uneven = bar.length > 1 && !bar.every(c => Math.abs(c.b - bar[0].b) < 1e-6);
    const nb = bar.filter(c => !c.cont).length || bar.length,
      fc = x.fc * barScale(nb);
    const segs = bar.map(c => ({
      b: c.b,
      c: c.cont ? '' : pdfShow(x, c.c),
      dots: c.cont
        ? '·'.repeat(Math.max(1, Math.round(c.b)))
        : uneven && Number.isInteger(c.b) && c.b > 1
          ? ' ·'.repeat(c.b - 1)
          : ''
    }));
    const need =
      segs.reduce((m, g) => m + pdfChordW(g.c, fc) + pdfW(g.dots, fc, 'normal', PDF_FAM.c) + 2.4, 0) + 1.6;
    return { segs, need, w: barW(nb), fc };
  });
  // largeur de chaque mesure : sa part (w quarts de ligne), jamais moins que ses accords ; retour à la ligne entre deux mesures
  const avail = x.W - left - right,
    rows = [];
  let curRow = [],
    used = 0;
  cells.forEach(c => {
    c.bw = Math.min(avail, Math.max(c.need, (avail / 4) * c.w));
    if (curRow.length && used + c.bw > avail + 0.01) {
      rows.push(curRow);
      curRow = [];
      used = 0;
    }
    curRow.push(c);
    used += c.bw;
  });
  if (curRow.length) rows.push(curRow);
  const nRows = rows.length;
  for (let r = 0; r < nRows; r++) {
    const top = r * (H + 1.2),
      row = rows[r],
      x0 = left,
      tw = row.reduce((m, c) => m + c.bw, 0);
    if (st) pdfRep(ops, 's', 0, top, H);
    ops.push({ t: 'ln', x1: x0, y1: top, x2: x0 + tw, y2: top, c: '#555555', lw: 0.25 });
    ops.push({ t: 'ln', x1: x0, y1: top + H, x2: x0 + tw, y2: top + H, c: '#555555', lw: 0.25 });
    let cx = x0;
    for (let i = 0; i <= row.length; i++) {
      ops.push({
        t: 'ln',
        x1: cx,
        y1: top,
        x2: cx,
        y2: top + H,
        c: '#555555',
        lw: i === 0 || i === row.length ? 0.4 : 0.25
      });
      if (i < row.length) cx += row[i].bw;
    }
    cx = x0;
    row.forEach(cell => {
      const bx = cx,
        bw = cell.bw,
        fc = cell.fc,
        b = pdfBase(top, H, fc);
      cx += bw;
      if (cell.pc) {
        const w = pdfW('%', fc, 'bold', PDF_FAM.c);
        pdfText(ops, '%', bx + (bw - w) / 2, b, fc, { st: 'bold', c: PDF_MUTE, f: PDF_FAM.c });
        return;
      }
      if (cell.segs.length === 1 && !cell.segs[0].dots) {
        const w = pdfChordW(cell.segs[0].c, fc);
        pdfChord(ops, cell.segs[0].c, bx + Math.max(1.2, (bw - w) / 2), b, fc);
        return;
      }
      const tot = cell.segs.reduce((m, g) => m + g.b, 0) || 1;
      let sx = bx + 1.4;
      cell.segs.forEach(g => {
        let w = 0;
        if (g.c) w = pdfChord(ops, g.c, sx, b, fc);
        if (g.dots) pdfText(ops, g.dots, sx + w, b, fc, { c: '#999999', f: PDF_FAM.c });
        sx += ((bw - 2) * g.b) / tot;
      });
    });
    if (r === nRows - 1 && rp) {
      const b = pdfBase(top, H, x.fc),
        ex = x0 + tw + 0.8;
      const w = pdfRep(ops, 'e', ex, top, H);
      pdfText(ops, endTxt, ex + w + 0.8, b, x.pt * 0.85, { st: 'bold', c: PDF_MUTE });
    }
  }
  let y = nRows * (H + 1.2) - 1.2;
  y = pdfNotes(x, ln, ops, y);
  return { h: y, ops, k: 'grid' };
}
/* commentaire, tablature, ligne vide */
function pdfMiscItem(x, ln) {
  const ops = [];
  if (ln.k === 'tab') {
    const pt = x.pt * 0.85,
      L = pt * PDF_PT * 1.25;
    pdfText(ops, ln.text, 0, pdfBase(0, L, pt), pt, { f: 'courier', c: '#333333' });
    return { h: pdfNotes(x, ln, ops, L), ops, k: 'ly' };
  }
  if (ln.k === 'cmt') {
    const rows = pdfWrap('‹ ' + ln.text + ' ›', x.fn, 'italic', x.W),
      L = x.fn * PDF_PT * 1.35;
    rows.forEach((r, i) => pdfText(ops, r, 0, pdfBase(i * L, L, x.fn), x.fn, { st: 'italic', c: PDF_MUTE }));
    return { h: pdfNotes(x, ln, ops, rows.length * L), ops, k: 'ly' };
  }
  return { h: pdfNotes(x, ln, ops, x.Lly * 0.55), ops, k: 'gap' };
}
/* bandeau de fin de reprise : « :‖ ×2 Reprendre au début du refrain : « … » » */
function pdfRpEnd(x, n, label, words) {
  const ops = [],
    pt = x.pt * 0.82,
    L = pt * PDF_PT * 1.6;
  let xx = pdfRep(ops, 'e', 0, 0.5, L - 1) + 1;
  xx += pdfText(ops, '×' + n, xx, pdfBase(0, L, pt), pt, { st: 'bold' }) + 1.6;
  const t = 'Reprendre ' + label + (words ? ' : « ' + words + ' »' : ''),
    r = pdfWrap(t, pt, 'italic', x.W - xx)[0] || '';
  pdfText(ops, r, xx, pdfBase(0, L, pt), pt, { st: 'italic', c: PDF_MUTE });
  return { h: L + 0.6, ops, k: 'rp' };
}
/* modulation avant une partie */
function pdfModItem(x, pi) {
  const { s } = x,
    p = s.parts[pi],
    tr = !!x.o.tr,
    prev = effKey(s, pi - 1),
    d = keyDiff(prev, p.mod),
    sh = tr ? s.shift || 0 : 0,
    show = k => (sh || (tr && respell(s)) ? trKeyName(k, sh, !!s.fl) : k),
    k = show(p.mod),
    pt = x.pt * 0.85,
    L = pt * PDF_PT * 1.6,
    ops = [],
    b = pdfBase(0, L, pt);
  let xx = pdfText(ops, 'Modulation en ', 0, b, pt, { c: PDF_MUTE });
  xx += pdfChord(ops, k, xx, b, pt, PDF_INK);
  const fr = KEYFR(k) + (d ? `, ${d > 0 ? '+' : ''}${d} demi-ton${Math.abs(d) > 1 ? 's' : ''}` : '');
  if (fr) pdfText(ops, ' (' + fr + ')', xx, b, pt, { c: PDF_MUTE });
  return { h: L, ops, k: 'hd', keep: true };
}
/* titre d'une partie */
function pdfPartHead(x, p) {
  const ops = [],
    pt = x.pt * 1.0,
    L = pt * PDF_PT * 1.55,
    b = pdfBase(0, L, pt);
  let xx = 0;
  if (p.rep > 1) xx += pdfRep(ops, 's', 0, 0.6, L - 1.2) + 1.2;
  xx += pdfText(ops, p.name || 'Partie', xx, b, pt, { st: 'bold', c: pdfDark(pcol(p)) });
  if (x.o.vx && p.voice) {
    const v = vxVoice(x.s, p.voice);
    if (v)
      xx += 2 + pdfText(ops, v.name, xx + 2, b, x.fv, { st: 'bold', c: pdfDark(v.color || '#666666', 0.8) });
  }
  if (p.rep > 1) pdfText(ops, '×' + p.rep, xx + 2, b, pt * 0.9, { st: 'bold', c: PDF_MUTE });
  return { h: L + 0.4, ops, k: 'hd', keep: true };
}
/* portée : dessin abcjs préparé à l'avance (pdfStaffs), mis à la largeur de la colonne */
function pdfStaffItem(x, pi) {
  const r = x.stf && x.stf.get(x.s.id + ':' + pi),
    ops = [];
  if (!r) {
    pdfText(
      ops,
      'Partition indisponible (il faut une connexion la première fois).',
      0,
      pdfBase(0, x.Lly, x.fn),
      x.fn,
      {
        st: 'italic',
        c: PDF_MUTE
      }
    );
    return { h: x.Lly, ops, k: 'stf' };
  }
  let w = Math.min(x.W, r.w / PDF_PXMM),
    h = (r.h * w) / r.w;
  const max = PDF_H - PDF_MT - PDF_MB - 30;
  if (h > max) {
    w = (w * max) / h;
    h = max;
  }
  ops.push({ t: 'svg', x: 0, y: 0, w, h, el: r.el });
  return { h: h + 1, ops, k: 'stf' };
}
/* blocs d'une partie : [modulation], titre, lignes, [fin de reprise] */
function pdfPartItems(x, pi) {
  const { s, o } = x,
    p = s.parts[pi],
    out = [];
  if (!o.sing && pi > 0 && p.mod) out.push(pdfModItem(x, pi));
  out.push(pdfPartHead(x, p));
  if (p.kind === 'staff') {
    if (staffEmpty(p)) return [];
    out.push(pdfStaffItem(x, pi));
  } else {
    const lines = p.lines || [];
    let a = 0,
      b = lines.length;
    while (a < b && lines[a].k === 'l' && lineEmpty(lines[a])) a++;
    while (b > a && lines[b - 1].k === 'l' && lineEmpty(lines[b - 1])) b--;
    const one = (ln, mk) =>
      ln.k === 'bars'
        ? pdfGridItem(x, ln, mk)
        : ln.k === 'tab' || ln.k === 'cmt' || (ln.k === 'l' && lineEmpty(ln))
          ? pdfMiscItem(x, ln)
          : pdfLyItem(x, ln, pi, mk);
    let i = a;
    while (i < b) {
      const l = lines[i];
      if (l.blk > 1 && l.brep > 1) {
        const n = Math.min(l.blk, b - i);
        for (let j = i; j < i + n; j++) out.push(one(lines[j], j === i ? 'gs' : ''));
        if (S.prefs.rpBan !== false) out.push(pdfRpEnd(x, l.brep, 'au début du groupe', lineWords(l)));
        i += n;
      } else (out.push(one(l, '')), i++);
    }
  }
  if (p.rep > 1 && S.prefs.rpBan !== false)
    out.push(
      pdfRpEnd(x, p.rep, 'au début de ' + p.name, lineWords((p.lines || []).find(l => !lineEmpty(l))))
    );
  // espace autour des grilles qui touchent une ligne de paroles ou d'accords (specs 4.1, 1.9)
  const txt = k => k === 'ly' || k === 'ch';
  out.forEach((it, i) => {
    const pv = out[i - 1];
    it.gap = 0;
    if (!pv) return;
    if ((it.k === 'grid' && txt(pv.k)) || (pv.k === 'grid' && txt(it.k))) it.gap = x.em * 0.6;
    else if (it.k === 'grid' && pv.k === 'grid') it.gap = 1.4;
    else if (it.k === 'stf' || pv.k === 'stf') it.gap = 1;
  });
  return out;
}
/* en-tête de la chanson : titre, artiste, tonalité, tempo et mesure ; puis notes et diagrammes */
function pdfSongHead(x, compact) {
  const { s, o } = x,
    ops = [];
  let y = 0;
  const tp = compact ? 15 : 20,
    tL = tp * PDF_PT * 1.2;
  pdfWrap(s.title || 'Sans titre', tp, 'bold', x.W).forEach(r => {
    pdfText(ops, r, 0, pdfBase(y, tL, tp), tp, { st: 'bold' });
    y += tL;
  });
  if (s.artist) {
    const ap = compact ? 10.5 : 12,
      L = ap * PDF_PT * 1.35;
    pdfText(ops, pdfWrap(s.artist, ap, 'normal', x.W)[0], 0, pdfBase(y, L, ap), ap, { c: '#444444' });
    y += L;
  }
  const key = o.sing ? '' : o.tr ? songKey(s) : s.key || songKey({ ...s, shift: 0, fl: s.fl0 });
  if (key || s.bpm) {
    const mp = 9.5,
      L = mp * PDF_PT * 1.6,
      b = pdfBase(y, L, mp),
      em = mp * PDF_PT;
    let xx = 0;
    if (key) {
      xx += pdfText(ops, 'Tonalité ', xx, b, mp, { c: '#444444' });
      xx += pdfChord(ops, key, xx, b, mp, '#444444', 'normal');
    }
    if (s.bpm) {
      if (key) xx += pdfText(ops, ' · ', xx, b, mp, { c: '#444444' });
      xx += pdfQuarter(ops, xx, b, em, '#444444');
      xx += pdfText(ops, ' = ' + s.bpm + ' · ' + (s.sig || 4) + '/4', xx, b, mp, { c: '#444444' });
    }
    y += L;
  }
  y += compact ? 1.5 : 3;
  if (o.notes && s.notes && String(s.notes).trim()) {
    const rows = pdfWrap(s.notes, x.fn, 'normal', x.W - 4),
      L = x.fn * PDF_PT * 1.35,
      h = rows.length * L + 2.4;
    ops.push({ t: 'rc', x: 0, y, w: x.W, h, fill: PDF_NOTE, r: 1.2 });
    rows.forEach((r, i) => pdfText(ops, r, 2, pdfBase(y + 1.2 + i * L, L, x.fn), x.fn, { c: '#333333' }));
    y += h + 3;
  }
  if (o.diag && typeof gtBest === 'function') y = pdfDiagrams(x, ops, y);
  return { h: y, ops, k: 'hd', keep: true };
}
/* diagrammes d'accords (vue Guitariste) : un par accord distinct, dans l'ordre d'apparition */
function pdfDiagrams(x, ops, y) {
  const seen = new Set(),
    list = [];
  for (const c of allChords(x.s)) {
    const r = showChord0(c, x.s, !!x.o.tr);
    if (seen.has(r)) continue;
    seen.add(r);
    const p = gtBest(r);
    if (p) list.push({ c: r, p });
  }
  if (!list.length) return y;
  const dw = 15,
    gap = 3.5,
    per = Math.max(1, Math.floor((x.W + gap) / (dw + gap))),
    k = dw / 96,
    dh = 115 * k;
  list.forEach((d, i) => {
    const ox = (i % per) * (dw + gap),
      oy = y + Math.floor(i / per) * (dh + 2.5);
    const X = s => ox + (22 + s * 12) * k,
      T = oy + 34 * k,
      sy = 15 * k,
      p = d.p,
      base = p.base || gtBase(p.frets),
      Y = f => T + (f - base + 0.5) * sy;
    const nw = pdfChordW(d.c, 8.5);
    pdfChord(ops, d.c, ox + (22 + 30) * k - nw / 2, oy + 12 * k, 8.5);
    for (let s = 0; s < 6; s++)
      ops.push({ t: 'ln', x1: X(s), y1: T, x2: X(s), y2: T + 5 * sy, c: '#333333', lw: 0.2 });
    for (let i2 = 0; i2 <= 5; i2++)
      ops.push({
        t: 'ln',
        x1: X(0),
        y1: T + i2 * sy,
        x2: X(5),
        y2: T + i2 * sy,
        c: '#333333',
        lw: i2 === 0 && base === 1 ? 0.8 : 0.2
      });
    if (base > 1)
      pdfText(ops, String(base), X(0) - 1.2 - pdfW(String(base), 6), T + sy * 0.5 + 0.8, 6, { c: '#333333' });
    p.frets.forEach((f, s) => {
      const yy = T - 6 * k;
      if (f < 0)
        ops.push({
          t: 'pa',
          stroke: '#333333',
          lw: 0.25,
          d: [
            ['M', X(s) - 3 * k, yy - 3 * k],
            ['L', X(s) + 3 * k, yy + 3 * k],
            ['M', X(s) + 3 * k, yy - 3 * k],
            ['L', X(s) - 3 * k, yy + 3 * k]
          ]
        });
      else if (f === 0) ops.push({ t: 'ci', x: X(s), y: yy, r: 3.2 * k, c: '#333333', ring: 0.22 });
    });
    const b = p.barre;
    if (b)
      ops.push({
        t: 'rc',
        x: X(b.from) - 5 * k,
        y: Y(b.fret) - 5 * k,
        w: X(b.to) - X(b.from) + 10 * k,
        h: 10 * k,
        fill: PDF_CH,
        r: 5 * k
      });
    p.frets.forEach((f, s) => {
      if (f <= 0) return;
      const inB = b && f === b.fret && s >= b.from && s <= b.to;
      if (!inB) ops.push({ t: 'ci', x: X(s), y: Y(f), r: 5 * k, c: PDF_CH });
      if (p.fingers && p.fingers[s] && (!inB || s === b.from)) {
        const t = String(p.fingers[s]);
        pdfText(ops, t, X(s) - pdfW(t, 5, 'bold') / 2, Y(f) + 0.65, 5, { st: 'bold', c: '#ffffff' });
      }
    });
  });
  return y + Math.ceil(list.length / per) * (dh + 2.5) + 1.5;
}

/* ---------- pagination ---------- */
function pdfFlow(o) {
  const F = {
    pages: [],
    cols: o.cols ? 2 : 1,
    colW: o.cols ? (PDF_CW - PDF_GAP) / 2 : PDF_CW,
    pg: null,
    col: 0,
    top: PDF_MT,
    y: PDF_MT,
    bot: PDF_H - PDF_MB
  };
  F.newPage = () => {
    F.pg = { ops: [] };
    F.pages.push(F.pg);
    F.col = 0;
    F.top = F.y = PDF_MT;
  };
  F.x = () => PDF_ML + F.col * (F.colW + PDF_GAP);
  F.next = () => {
    if (F.col + 1 < F.cols) {
      F.col++;
      F.y = F.top;
    } else F.newPage();
  };
  F.nextTop = () => (F.col + 1 < F.cols ? F.top : PDF_MT);
  F.put = (it, x) => {
    for (const op of it.ops) F.pg.ops.push(pdfMv(op, x, F.y));
    F.y += it.h;
  };
  /* place une suite de blocs ; bar : couleur du trait de partie (à gauche) */
  F.part = (items, gapBefore, bar) => {
    const H = items.reduce((m, it, i) => m + it.h + (i ? it.gap || 0 : 0), 0);
    let g = F.y > F.top + 0.01 ? gapBefore : 0;
    if (g + H > F.bot - F.y && H <= F.bot - F.nextTop()) {
      F.next();
      g = 0;
    }
    F.y += g;
    let seg = F.y;
    const close = () => {
      if (bar && F.y - seg > 0.5)
        F.pg.ops.push({ t: 'rc', x: F.x() - 3.2, y: seg, w: 0.8, h: F.y - seg, fill: bar });
    };
    items.forEach((it, i) => {
      const gi = i ? it.gap || 0 : 0,
        need = gi + it.h + (it.keep && items[i + 1] ? (items[i + 1].gap || 0) + items[i + 1].h : 0);
      if (F.y + need > F.bot + 0.01 && F.y > F.top + 0.01) {
        close();
        F.next();
        seg = F.y;
      } else F.y += gi;
      F.put(it, F.x());
    });
    close();
  };
  return F;
}
/* met une chanson dans le flux ; renvoie la page où elle commence */
function pdfSongFlow(F, s, o, pt, stf, mode) {
  const x = pdfCtx(s, o, F.colW, pt);
  x.stf = stf;
  let start;
  const parts = s.parts
    .map((p, pi) => ({ p, pi }))
    .filter(({ p }) => !(o.sing && stfHid(p)) && !(p.kind === 'staff' && staffEmpty(p)));
  if (mode === 'compact') {
    // chansons à la suite : l'en-tête reste avec le début de la première partie
    const hd = pdfSongHead(x, true);
    if (F.y > F.top + 0.01) F.y += 6;
    const first = parts.length ? pdfPartItems(x, parts[0].pi) : [];
    const lead = [hd, ...first.slice(0, 2)];
    const H = lead.reduce((m, it) => m + it.h + (it.gap || 0), 0);
    if (H > F.bot - F.y) F.next();
    start = F.pages.length - 1;
    F.put(hd, F.x());
    if (parts.length) F.part(first, 0, pcol(parts[0].p));
    parts.slice(1).forEach(({ p, pi }) => F.part(pdfPartItems(x, pi), x.em * 0.9, pcol(p)));
    return start;
  }
  F.newPage();
  start = F.pages.length - 1;
  // en-tête sur toute la largeur, puis les colonnes en dessous
  const hx = pdfCtx(s, o, PDF_CW, pt);
  F.put(pdfSongHead(hx, false), PDF_ML);
  F.top = F.y;
  parts.forEach(({ p, pi }) => F.part(pdfPartItems(x, pi), x.em * 0.9, pcol(p)));
  return start;
}
/* pied de page : « Titre · 1/2 » et « Mélod’Book » */
function pdfFooters(pages, label, from = 0) {
  const n = pages.length;
  pages.forEach((pg, i) => {
    if (i < from) return;
    const y = PDF_H - 9;
    pg.ops.push({ t: 'ln', x1: PDF_ML, y1: y - 3.6, x2: PDF_W - PDF_MR, y2: y - 3.6, c: '#cccccc', lw: 0.2 });
    const l = pdfWrap(label, 8, 'normal', PDF_CW - 40)[0] + ' · ' + (i + 1) + '/' + n;
    pdfText(pg.ops, l, PDF_ML, y, 8, { c: '#888888' });
    const r = 'Mélod’Book';
    pdfText(pg.ops, r, PDF_W - PDF_MR - pdfW(r, 8, 'bold'), y, 8, { st: 'bold', c: '#888888' });
  });
}
/* mise en page complète : {pages, pt, fit (tient sur une page ?), toc} */
function pdfLayout(job, stf) {
  const o = job.o,
    base = PDF_SIZES[o.size] || PDF_SIZES.m;
  if (!job.list) {
    // une chanson, ou ses deux langues à la suite (chacune sur sa propre page)
    const s = job.songs[0],
      n = job.songs.length;
    let pt = base,
      F;
    for (;;) {
      F = pdfFlow(o);
      job.songs.forEach(x => pdfSongFlow(F, x, o, pt, stf, 'song'));
      if (!o.fit || F.pages.length <= n || pt <= PDF_MIN) break;
      pt = Math.max(PDF_MIN, pt - 0.5);
    }
    pdfFooters(F.pages, s.title || 'Sans titre');
    return { pages: F.pages, pt, fit: F.pages.length <= n };
  }
  // liste : les chansons, puis la page de garde et le sommaire devant
  const F = pdfFlow(o),
    starts = [];
  if (o.compact) F.newPage();
  job.songs.forEach(s => starts.push(pdfSongFlow(F, s, o, base, stf, o.compact ? 'compact' : 'song')));
  // deux passes : le nombre de pages du sommaire décale les numéros des chansons
  const toc = pdfToc(job, starts, pdfToc(job, starts, 0).pages.length);
  const pages = [...toc.pages, ...F.pages];
  pdfFooters(pages, job.list.name, toc.pages.length);
  return { pages, pt: base, fit: true, toc: starts.map(p => p + toc.pages.length) };
}
/* page de garde : nom de la liste et sommaire cliquable (numéros de page du fichier) */
function pdfToc(job, starts, off) {
  const pages = [],
    links = [];
  let pg = { ops: [] },
    y = PDF_MT + 30;
  pages.push(pg);
  const ops = pg.ops;
  pdfWrap(job.list.name, 26, 'bold', PDF_CW).forEach(r => {
    pdfText(ops, r, PDF_ML, y, 26, { st: 'bold' });
    y += 26 * PDF_PT * 1.25;
  });
  pdfText(
    ops,
    plural(job.songs.length, 'chanson') + ' · ' + new Date().toLocaleDateString('fr-FR'),
    PDF_ML,
    y + 2,
    11,
    {
      c: PDF_MUTE
    }
  );
  y += 16;
  pdfText(ops, 'Sommaire', PDF_ML, y, 14, { st: 'bold' });
  y += 4;
  ops.push({ t: 'ln', x1: PDF_ML, y1: y, x2: PDF_W - PDF_MR, y2: y, c: '#bbbbbb', lw: 0.3 });
  y += 2;
  const L = 7.4;
  job.songs.forEach((s, i) => {
    if (y + L > PDF_H - PDF_MB) {
      pg = { ops: [] };
      pages.push(pg);
      y = PDF_MT;
    }
    const b = y + 5,
      o = pg.ops,
      num = String(i + 1) + '.',
      pno = String(starts[i] + off + 1),
      pw = pdfW(pno, 11, 'bold');
    pdfText(o, num, PDF_ML + 7 - pdfW(num, 11), b, 11, { c: PDF_MUTE });
    let xx = PDF_ML + 9;
    const room = PDF_CW - 9 - pw - 6,
      t = pdfWrap(s.title || 'Sans titre', 11, 'bold', room)[0];
    xx += pdfText(o, t, xx, b, 11, { st: 'bold' });
    if (s.artist && xx + 4 < PDF_ML + 9 + room) {
      const a = pdfWrap(s.artist, 10, 'normal', PDF_ML + 9 + room - xx - 3)[0];
      xx += 3 + pdfText(o, a, xx + 3, b, 10, { c: PDF_MUTE });
    }
    // points de conduite
    const dx0 = xx + 2,
      dx1 = PDF_W - PDF_MR - pw - 2;
    for (let d = dx0; d < dx1; d += 1.6) o.push({ t: 'ci', x: d, y: b - 0.4, r: 0.18, c: '#aaaaaa' });
    pdfText(o, pno, PDF_W - PDF_MR - pw, b, 11, { st: 'bold' });
    const lk = { t: 'lk', x: PDF_ML, y, w: PDF_CW, h: L, pg: starts[i] + off };
    o.push(lk);
    links.push(lk);
    y += L;
  });
  return { pages, links };
}

/* ---------- portées : rendu abcjs hors écran, à l'échelle de l'app ---------- */
const PDF_PXMM = 740 / PDF_CW; // une portée de 740 px occupe toute la largeur de la page
const PDF_STF = new Map();
async function pdfStaffs(job) {
  const out = new Map(),
    o = job.o,
    colW = o.cols ? (PDF_CW - PDF_GAP) / 2 : PDF_CW;
  const todo = [];
  for (const s of job.songs)
    s.parts.forEach((p, pi) => {
      if (p.kind === 'staff' && !staffEmpty(p) && !(o.sing && stfHid(p))) todo.push({ s, p, pi });
    });
  if (!todo.length) return out;
  let A;
  try {
    A = await loadAbcjs();
  } catch (e) {
    return out;
  }
  const host = document.createElement('div');
  host.className = 'pdfoff';
  document.body.appendChild(host);
  try {
    for (const { s, p, pi } of todo) {
      const so = stfOpts(s, pi);
      so.bpm = 0; // le tempo est déjà dans l'en-tête
      if (o.sing) so.noCh = true;
      const abc = staffAbc(p.staff, so).abc,
        tr = o.tr ? s.shift || 0 : 0,
        sw = Math.round(colW * PDF_PXMM) - 12,
        key = abc + '|' + tr + '|' + sw;
      if (!PDF_STF.has(key)) {
        const el = document.createElement('div');
        host.appendChild(el);
        let r = null;
        try {
          A.renderAbc(el, abc, {
            staffwidth: sw,
            wrap: { minSpacing: 1.8, maxSpacing: 2.7, preferredMeasuresPerLine: 4 },
            paddingtop: 0,
            paddingbottom: 2,
            paddingleft: 0,
            paddingright: 0,
            visualTranspose: tr
          });
          const sv = el.querySelector('svg');
          if (sv) {
            const w = parseFloat(sv.getAttribute('width')) || sv.getBoundingClientRect().width,
              h = parseFloat(sv.getAttribute('height')) || sv.getBoundingClientRect().height;
            if (w > 0 && h > 0) {
              if (!sv.getAttribute('viewBox')) sv.setAttribute('viewBox', `0 0 ${w} ${h}`);
              // noir sur blanc, sans dépendre du thème de l'app
              for (const n of [sv, ...sv.querySelectorAll('*')])
                for (const a of ['fill', 'stroke'])
                  if ((n.getAttribute(a) || '').toLowerCase() === 'currentcolor')
                    n.setAttribute(a, '#000000');
              sv.querySelectorAll('title, desc').forEach(n => n.remove());
              r = { el: sv, w, h };
            }
          }
        } catch (e) {}
        el.remove();
        PDF_STF.set(key, r);
        if (PDF_STF.size > 60) PDF_STF.delete(PDF_STF.keys().next().value);
      }
      const r = PDF_STF.get(key);
      if (r) out.set(s.id + ':' + pi, r);
    }
  } finally {
    host.remove();
  }
  return out;
}

/* ---------- sortie SVG (aperçu) ---------- */
const pdfN = v => Math.round(v * 1000) / 1000;
function pdfPathD(d) {
  return d.map(c => c[0] + c.slice(1).map(pdfN).join(' ')).join(' ');
}
function pdfPageSVG(pg) {
  let h = `<svg class="pdfsv" viewBox="0 0 ${PDF_W} ${PDF_H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Aperçu de la page"><rect width="${PDF_W}" height="${PDF_H}" fill="#ffffff"/>`;
  pg.ops.forEach((op, i) => {
    if (op.t === 'tx') {
      const fam =
        op.f === 'courier'
          ? 'Courier New, Courier, monospace'
          : PDF_CSS[op.f] || 'Helvetica, Arial, sans-serif';
      h += `<text x="${pdfN(op.x)}" y="${pdfN(op.y)}" font-family="${fam}" font-size="${pdfN(op.s * PDF_PT)}"${/bold/.test(op.st) ? ' font-weight="700"' : ''}${/italic/.test(op.st) ? ' font-style="italic"' : ''} fill="${esc(op.c)}" textLength="${pdfN(op.w)}" lengthAdjust="spacingAndGlyphs" xml:space="preserve">${esc(op.txt)}</text>`;
    } else if (op.t === 'rc')
      h += `<rect x="${pdfN(op.x)}" y="${pdfN(op.y)}" width="${pdfN(op.w)}" height="${pdfN(op.h)}"${op.r ? ` rx="${pdfN(op.r)}"` : ''} fill="${op.fill ? esc(op.fill) : 'none'}"${op.stroke ? ` stroke="${esc(op.stroke)}" stroke-width="${pdfN(op.lw || 0.2)}"` : ''}/>`;
    else if (op.t === 'ln')
      h += `<line x1="${pdfN(op.x1)}" y1="${pdfN(op.y1)}" x2="${pdfN(op.x2)}" y2="${pdfN(op.y2)}" stroke="${esc(op.c)}" stroke-width="${pdfN(op.lw)}"/>`;
    else if (op.t === 'ci')
      h += op.ring
        ? `<circle cx="${pdfN(op.x)}" cy="${pdfN(op.y)}" r="${pdfN(op.r)}" fill="none" stroke="${esc(op.c)}" stroke-width="${pdfN(op.ring)}"/>`
        : `<circle cx="${pdfN(op.x)}" cy="${pdfN(op.y)}" r="${pdfN(op.r)}" fill="${esc(op.c)}"/>`;
    else if (op.t === 'el')
      h += `<ellipse cx="${pdfN(op.x)}" cy="${pdfN(op.y)}" rx="${pdfN(op.rx)}" ry="${pdfN(op.ry)}" fill="${esc(op.c)}"/>`;
    else if (op.t === 'pa')
      h += `<path d="${pdfPathD(op.d)}" fill="${op.fill ? esc(op.fill) : 'none'}"${op.stroke ? ` stroke="${esc(op.stroke)}" stroke-width="${pdfN(op.lw)}" stroke-linecap="round"` : ''}/>`;
    else if (op.t === 'svg') h += `<g class="pdfstf" data-i="${i}"></g>`;
  });
  return h + '</svg>';
}
/* l'aperçu reçoit une copie des portées (nœuds DOM d'abcjs, jamais du texte réinjecté) */
function pdfFillStaffs(root, pg) {
  root.querySelectorAll('g.pdfstf').forEach(g => {
    const op = pg.ops[+g.dataset.i];
    if (!op || !op.el) return;
    const c = op.el.cloneNode(true);
    for (const [a, v] of [
      ['x', op.x],
      ['y', op.y],
      ['width', op.w],
      ['height', op.h]
    ])
      c.setAttribute(a, pdfN(v));
    c.removeAttribute('style');
    c.removeAttribute('class');
    g.appendChild(c);
  });
}

/* ---------- sortie PDF (jsPDF) ---------- */
async function pdfMake(lay, meta) {
  const J = await loadPdfLibs();
  const d = new J({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  pdfFontsApply(d);
  d.setProperties({ title: pdfTx(meta.title), subject: pdfTx(meta.subject || ''), creator: 'Mélod’Book' });
  for (let i = 0; i < lay.pages.length; i++) {
    if (i) d.addPage('a4', 'portrait');
    for (const op of lay.pages[i].ops) {
      if (op.t === 'tx') {
        d.setFont(op.f, op.st);
        d.setFontSize(op.s);
        d.setTextColor(op.c);
        d.text(op.txt, op.x, op.y);
      } else if (op.t === 'rc') {
        if (op.fill) d.setFillColor(op.fill);
        if (op.stroke) {
          d.setDrawColor(op.stroke);
          d.setLineWidth(op.lw || 0.2);
        }
        const m = op.fill && op.stroke ? 'FD' : op.fill ? 'F' : 'S';
        if (op.r) d.roundedRect(op.x, op.y, op.w, op.h, op.r, op.r, m);
        else d.rect(op.x, op.y, op.w, op.h, m);
      } else if (op.t === 'ln') {
        d.setDrawColor(op.c);
        d.setLineWidth(op.lw);
        d.line(op.x1, op.y1, op.x2, op.y2);
      } else if (op.t === 'ci') {
        if (op.ring) {
          d.setDrawColor(op.c);
          d.setLineWidth(op.ring);
          d.circle(op.x, op.y, op.r, 'S');
        } else {
          d.setFillColor(op.c);
          d.circle(op.x, op.y, op.r, 'F');
        }
      } else if (op.t === 'el') {
        d.setFillColor(op.c);
        d.ellipse(op.x, op.y, op.rx, op.ry, 'F');
      } else if (op.t === 'pa') {
        // couleurs d'abord : rien d'autre ne doit se glisser entre le tracé et son remplissage
        if (op.fill) d.setFillColor(op.fill);
        else {
          d.setDrawColor(op.stroke);
          d.setLineWidth(op.lw);
          d.setLineCap('round');
        }
        for (const c of op.d) {
          if (c[0] === 'M') d.moveTo(c[1], c[2]);
          else if (c[0] === 'L') d.lineTo(c[1], c[2]);
          else if (c[0] === 'C') d.curveTo(c[1], c[2], c[3], c[4], c[5], c[6]);
          else if (c[0] === 'Z') d.close();
        }
        if (op.fill) d.fill();
        else {
          d.stroke();
          d.setLineCap('butt');
        }
      } else if (op.t === 'svg') {
        try {
          await d.svg(op.el, { x: op.x, y: op.y, width: op.w, height: op.h });
        } catch (e) {}
      } else if (op.t === 'lk') d.link(op.x, op.y, op.w, op.h, { pageNumber: op.pg + 1 });
    }
  }
  // signets du lecteur PDF (une entrée par chanson d'une liste)
  if (meta.toc && d.outline)
    meta.toc.forEach((p, i) =>
      d.outline.add(null, pdfTx(meta.songs[i].title || 'Sans titre'), { pageNumber: p + 1 })
    );
  return d.output('blob');
}

/* ---------- fenêtre d'export ---------- */
const pdfHasVx = ss => ss.some(s => (s.voices || []).length);
const pdfHasAnn = ss => ss.some(s => s.ann && s.ann.length);
const pdfHasNotes = ss =>
  ss.some(s => (s.notes && String(s.notes).trim()) || s.parts.some(p => (p.lines || []).some(l => l.note)));
const pdfCanShare = () => {
  try {
    return !!(
      navigator.canShare &&
      navigator.canShare({ files: [new File([''], 'a.pdf', { type: 'application/pdf' })] })
    );
  } catch (e) {
    return false;
  }
};
function pdfModal(listId) {
  const l = listId ? S.lists.get(listId) : null,
    raw = l ? (l.songIds || []).map(id => listSong(l, id)).filter(Boolean) : [cur()].filter(Boolean);
  if (!raw.length) {
    toast(l ? 'Liste vide : rien à exporter' : 'Aucune chanson ouverte');
    return;
  }
  const sing = isSinger(),
    keep = S.pdfo || {};
  const o = {
    size: keep.size || 'm',
    tr: sing ? false : raw.some(s => respell(s)),
    sing: keep.sing != null && keep.view === viewOf() ? keep.sing : sing,
    cols: !!keep.cols,
    notes: keep.notes !== false,
    vx: keep.vx != null ? keep.vx : S.prefs.vx !== '0',
    ann: keep.ann !== false,
    diag: isGuitar() && (keep.diag != null ? keep.diag : gtLvl() === 'deb'),
    fit: !l && !!keep.fit,
    compact: !!keep.compact,
    lg: l ? '' : lgSide(raw[0])
  };
  // chansons en deux langues : chacune dans la langue choisie (js/39-langues.js)
  const songs = lgPdfSongs(raw, l, o);
  S.pdf = { list: l ? { id: l.id, name: l.name || 'Liste' } : null, raw, songs, o, page: 0, lay: null, n: 0 };
  const s = songs[0],
    ck = (k, label, sub = '') =>
      `<label class="mi pdfck"><input type="checkbox" data-pdf="${k}"${o[k] ? ' checked' : ''}><span>${label}${sub ? `<br><span class="sm">${sub}</span>` : ''}</span></label>`;
  const trShown = !sing && songs.some(s => respell(s));
  modal(`<h2>${l ? `Exporter la liste en PDF` : 'Exporter en PDF'}</h2>
  <p class="sm pdfsub">${l ? esc(l.name) + ' · ' + plural(songs.length, 'chanson') : esc(s.title) + (s.artist ? ' · ' + esc(s.artist) : '')}</p>
  <div class="pdfw"><div class="pdfopts">
  <p class="pdfl">Taille du texte</p>
  <div class="segm pdfsz" role="group" aria-label="Taille du texte">${[
    ['s', 'Petite'],
    ['m', 'Normale'],
    ['l', 'Grande']
  ]
    .map(
      ([k, t]) =>
        `<button data-a="pdfsz" data-v="${k}" class="${o.size === k ? 'on' : ''}" aria-pressed="${o.size === k}">${t}</button>`
    )
    .join('')}</div>
  ${lgPdfHTML(raw, l, o)}
  ${l ? '' : ck('fit', 'Tenir sur une page', 'Réduit la taille du texte, jusqu’à 9 pt au plus petit')}
  ${l ? ck('compact', 'Compact', 'Les chansons à la suite, sans changer de page') : ''}
  ${trShown ? ck('tr', 'Avec la transposition actuelle' + (!l && s.shift ? ` (${s.shift > 0 ? '+' : ''}${s.shift})` : '')) : ''}
  ${ck('sing', 'Paroles seules', 'Sans les accords ; les grilles restent')}
  ${ck('cols', 'Sur deux colonnes')}
  ${pdfHasNotes(songs) ? ck('notes', 'Notes') : ''}
  ${pdfHasVx(songs) ? ck('vx', 'Voix secondaires') : ''}
  ${pdfHasAnn(songs) ? ck('ann', 'Mes annotations perso') : ''}
  ${isGuitar() ? ck('diag', 'Diagrammes d’accords') : ''}
  </div>
  <div class="pdfpv"><div class="pdfpg" id="pdfpg"><p class="sm pdfmsg">Préparation de l’aperçu…</p></div>
  <div class="pdfnav"><button class="ib" data-a="pdfpage" data-d="-1" aria-label="Page précédente" disabled>${ic('back')}</button><span id="pdfpn" class="sm">Page 1</span><button class="ib" data-a="pdfpage" data-d="1" aria-label="Page suivante" disabled>${ic('right')}</button></div>
  <p class="sm pdffit" id="pdffit" hidden></p></div></div>
  <div class="g2 pdfbtn"><button class="big" data-a="mclose">Annuler</button>${pdfCanShare() ? `<button class="big" data-a="pdfshare" disabled>${ic('share')}Partager</button>` : ''}<button class="big acc" data-a="pdfdl" disabled>${ic('download')}Télécharger</button></div>
  <p class="sm pdfhint">Pour imprimer, ouvre le fichier téléchargé.</p>`);
  $('#modal').classList.add('pdfwrap');
  pdfRefresh(0);
}
let pdfT = 0,
  pdfRun = 0;
function pdfRefresh(delay = 120) {
  clearTimeout(pdfT);
  pdfT = setTimeout(pdfRender, delay);
}
async function pdfRender() {
  const job = S.pdf,
    box = $('#pdfpg');
  if (!job || !box) return;
  const run = ++pdfRun;
  try {
    const J = await loadPdfLibs();
    await pdfFontsLoad();
    if (!pdfM) {
      pdfM = new J({ unit: 'mm', format: 'a4' });
      pdfFontsApply(pdfM);
    }
  } catch (e) {
    if (run !== pdfRun) return;
    box.innerHTML = `<p class="sm pdfmsg">Impossible de préparer le PDF : l’outil d’export ne s’est pas chargé. Vérifie la connexion puis réessaie.</p><button class="btn" data-a="pdfretry">Réessayer</button>`;
    return;
  }
  try {
    const stf = await pdfStaffs(job);
    if (run !== pdfRun || S.pdf !== job) return;
    job.lay = pdfLayout(job, stf);
  } catch (e) {
    if (run !== pdfRun) return;
    console.error(e);
    box.innerHTML = '<p class="sm pdfmsg">La mise en page du PDF a échoué pour cette chanson.</p>';
    return;
  }
  job.page = clamp(job.page, 0, job.lay.pages.length - 1);
  pdfShowPage();
  $$('#modal [data-a="pdfdl"], #modal [data-a="pdfshare"]').forEach(b => (b.disabled = false));
  const f = $('#pdffit');
  if (f) {
    const o = job.o;
    f.hidden = !o.fit;
    if (o.fit)
      f.textContent = job.lay.fit
        ? `Tient sur une page (texte en ${String(job.lay.pt).replace('.', ',')} pt).`
        : `Ne tient pas sur une page, même en 9 pt : ${plural(job.lay.pages.length, 'page')}.`;
  }
}
function pdfShowPage() {
  const job = S.pdf,
    box = $('#pdfpg');
  if (!job || !job.lay || !box) return;
  const n = job.lay.pages.length,
    pg = job.lay.pages[job.page];
  box.innerHTML = pdfPageSVG(pg);
  pdfFillStaffs(box, pg);
  $('#pdfpn').textContent = `Page ${job.page + 1}/${n}`;
  const [a, b] = $$('#modal [data-a="pdfpage"]');
  a.disabled = job.page <= 0;
  b.disabled = job.page >= n - 1;
}
const pdfName = job =>
  safeName(
    job.list ? job.list.name : job.songs[0].title + (job.songs[0].artist ? ' - ' + job.songs[0].artist : '')
  ) + '.pdf';
async function pdfBlob(job) {
  if (!job.lay) await pdfRender();
  return pdfMake(job.lay, {
    title: job.list
      ? job.list.name
      : job.songs[0].title + (job.songs[0].artist ? ' - ' + job.songs[0].artist : ''),
    toc: job.lay.toc,
    songs: job.songs
  });
}
function pdfBusy(on) {
  $$('#modal .pdfbtn button').forEach(b => {
    if (b.dataset.a !== 'mclose') b.disabled = on;
  });
}
Object.assign(A, {
  lpdf: () => {
    const id = S.curList;
    closeModal();
    pdfModal(id);
  },
  pdfsz: b => {
    if (!S.pdf) return;
    S.pdf.o.size = b.dataset.v;
    $$('#modal [data-a="pdfsz"]').forEach(x => {
      x.classList.toggle('on', x === b);
      x.setAttribute('aria-pressed', x === b);
    });
    pdfKeep();
    pdfRefresh();
  },
  pdfpage: b => {
    const job = S.pdf;
    if (!job || !job.lay) return;
    job.page = clamp(job.page + +b.dataset.d, 0, job.lay.pages.length - 1);
    pdfShowPage();
  },
  pdfretry: () => {
    const box = $('#pdfpg');
    if (box) box.innerHTML = '<p class="sm pdfmsg">Préparation de l’aperçu…</p>';
    pdfRefresh(0);
  },
  pdfdl: async () => {
    const job = S.pdf;
    if (!job) return;
    pdfBusy(true);
    try {
      const b = await pdfBlob(job),
        u = URL.createObjectURL(b),
        a = document.createElement('a');
      a.href = u;
      a.download = pdfName(job);
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        URL.revokeObjectURL(u);
        a.remove();
      }, 4000);
      toast('PDF téléchargé : ' + pdfName(job));
    } catch (e) {
      toast('Le PDF n’a pas pu être créé');
    }
    pdfBusy(false);
  },
  pdfshare: async () => {
    const job = S.pdf;
    if (!job) return;
    pdfBusy(true);
    try {
      const b = await pdfBlob(job),
        f = new File([b], pdfName(job), { type: 'application/pdf' });
      await navigator.share({ files: [f], title: job.list ? job.list.name : job.songs[0].title });
    } catch (e) {
      if (!(e && e.name === 'AbortError')) toast('Partage impossible : utilise « Télécharger »');
    }
    pdfBusy(false);
  }
});
/* options retenues pour la séance */
function pdfKeep() {
  if (S.pdf) S.pdfo = { ...S.pdf.o, view: viewOf() };
}
document.addEventListener('change', e => {
  const t = e.target;
  if (!t.dataset || !t.dataset.pdf || !S.pdf) return;
  S.pdf.o[t.dataset.pdf] = t.checked;
  pdfKeep();
  pdfRefresh();
});
