/* ================= Analyse harmonique du morceau =================
   - détection de tonalité (24 tonalités, appartenance à la gamme, accords de début/fin, cadences)
   - degrés en chiffres romains, progressions connues
   - fautes de frappe probables, incohérences entre parties répétées, écriture mixte ♯/♭
   - modulations probables, répétitions d’affilée, parties qui ressemblent à un refrain */
const AN_MAJ = { 0: 'M', 2: 'm', 4: 'm', 5: 'M', 7: 'M', 9: 'm', 11: 'd' },
  AN_MIN = { 0: 'm', 2: 'd', 3: 'M', 5: 'm', 7: 'm', 8: 'M', 10: 'M' };
const AN_RN = ['I', '♭II', 'II', '♭III', 'III', 'IV', '♯IV', 'V', '♭VI', 'VI', '♭VII', 'VII'];
function chQ(c) {
  const m = String(c || '')
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .match(/^\(?([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?\)?\*?$/);
  if (!m || IDX[m[1]] == null || !CH.test(c)) return null;
  const iv = chordIvs(m[2]),
    has = x => iv.includes(x);
  const q =
    has(3) && !has(4)
      ? has(6) && !has(7)
        ? 'd'
        : 'm'
      : has(4)
        ? has(8) && !has(7)
          ? 'a'
          : 'M'
        : has(5) || has(2)
          ? 's'
          : '5';
  return {
    r: IDX[m[1]],
    b: m[3] && IDX[m[3]] != null ? IDX[m[3]] : null,
    q,
    sev: has(10) ? '7' : has(11) ? 'M7' : '',
    root: m[1]
  };
}
/* Statut d'un accord dans une tonalité : dia (diatonique), alt (emprunt / dominante secondaire), out (hors tonalité) */
function anFit(x, t, mi) {
  const d = (((x.r - t) % 12) + 12) % 12,
    D = mi ? AN_MIN : AN_MAJ,
    exp = D[d];
  if (exp) {
    if (x.q === exp || x.q === 's' || x.q === '5' || (exp === 'd' && x.q === 'm' && x.sev === '7'))
      return ['dia', 1, d];
    return mi && d === 7 && x.q === 'M' ? ['dia', 0.9, d] : ['alt', 0.2, d];
  }
  if (mi && d === 11 && x.q === 'd') return ['dia', 0.8, d];
  if (
    !mi &&
    ((d === 10 && x.q === 'M') ||
      (d === 5 && x.q === 'm') ||
      (d === 8 && x.q === 'M') ||
      (d === 3 && x.q === 'M'))
  )
    return ['alt', 0.35, d];
  if (mi && d === 5 && x.q === 'M') return ['alt', 0.35, d];
  if (x.q === 'M' && D[(d + 5) % 12] !== undefined) return ['alt', x.sev === '7' ? 0.35 : 0.15, d];
  return ['out', -0.6, d];
}
const anTonic = (x, t, mi) =>
  x && x.r === t && (mi ? x.q === 'm' : x.q === 'M' || x.q === 's' || x.q === '5');
/* Score d'une suite d'accords [{x,w}] pour la tonalité (t,mi) */
function anScore(seq, t, mi, edges) {
  let s = 0,
    W = 0;
  for (let i = 0; i < seq.length; i++) {
    const a = seq[i],
      f = anFit(a.x, t, mi);
    s += f[1] * a.w;
    W += a.w;
    if (anTonic(a.x, t, mi)) s += 0.5 * a.w;
    if (i) {
      const p = seq[i - 1].x,
        dp = (((p.r - t) % 12) + 12) % 12;
      if (anTonic(a.x, t, mi)) {
        if (dp === 7 && (p.q === 'M' || p.sev === '7')) s += 1.5;
        else if (dp === 7 && mi && p.q === 'm') s += 0.6;
        else if (dp === 5) s += 0.5;
        else if (dp === 11 && p.q === 'd') s += 0.8;
      }
      const da = (((a.x.r - t) % 12) + 12) % 12;
      if (dp === 2 && da === 7 && (p.q === 'm' || p.q === 'd')) s += 0.7;
    }
  }
  if (edges !== false && seq.length) {
    if (anTonic(seq[0].x, t, mi)) s += 2;
    if (anTonic(seq[seq.length - 1].x, t, mi)) s += 3;
  }
  return W ? s : 0;
}
/* Nom de tonalité avec l'écriture la plus simple (♯ ou ♭) */
function anKeyName(t, mi, preferFlat) {
  const tb = mi ? MIN5 : MAJ5,
    a = SH[t],
    b = FL[t];
  let n;
  if (a === b) n = a;
  else {
    const fa = tb[a],
      fb = tb[b],
      da = fa == null ? 99 : Math.abs(fa),
      db = fb == null ? 99 : Math.abs(fb);
    n = db < da ? b : da < db ? a : preferFlat ? b : a;
  }
  return n + (mi ? 'm' : '');
}
const anFr = k => {
  const m = String(k).match(/^([A-G][#b♯♭]?)(m?)$/);
  if (!m) return k;
  const r = m[1].replace('♯', '#').replace('♭', 'b');
  return (FRN[r] || r) + (m[2] ? ' mineur' : ' majeur');
};
function anDetect(seq, preferFlat, edges) {
  if (!seq.length) return [];
  const out = [];
  for (let t = 0; t < 12; t++)
    for (const mi of [false, true]) out.push({ t, mi, sc: anScore(seq, t, mi, edges) });
  out.sort((a, b) => b.sc - a.sc);
  const W = seq.reduce((a, b) => a + b.w, 0) || 1;
  out.forEach(o => {
    const e = seq.find(e => e.x && e.x.r === o.t && e.x.root.length > 1);
    o.name = e
      ? e.x.root.replace('♯', '#').replace('♭', 'b') + (o.mi ? 'm' : '')
      : anKeyName(o.t, o.mi, preferFlat);
    o.n = o.sc / W;
  });
  return out;
}
/* Tous les accords du morceau, dans l'ordre, avec leur emplacement */
function anSeq(s) {
  const out = [];
  s.parts.forEach((p, pi) => {
    if (p.kind === 'staff') return;
    const pr = Math.min(4, p.rep || 1),
      gf = p.lines.map(() => 1);
    p.lines.forEach((l, i) => {
      if (l.blk > 1 && l.brep > 1)
        for (let j = i; j < Math.min(p.lines.length, i + l.blk); j++) gf[j] = Math.min(4, l.brep);
    });
    p.lines.forEach((l, li) => {
      const rep = Math.min(8, (l.rep || 1) * gf[li] * pr);
      if (l.k === 'l')
        [...l.ch]
          .sort((a, b) => a.p - b.p)
          .filter(c => !isNC(c.c))
          .forEach(c => out.push({ c: c.c, x: chQ(c.c), pi, li, w: 1 * rep, ref: c, t: 'ch', txt: l.text }));
      else if (l.k === 'bars')
        (l.cells || []).forEach(c => {
          if (c.c && c.c !== '%' && !isNC(c.c))
            out.push({
              c: c.c,
              x: chQ(c.c),
              pi,
              li,
              w: Math.max(0.5, (c.b || 4) / 4) * rep,
              ref: c,
              t: 'cell'
            });
        });
    });
  });
  return out;
}
const anFlat = s => {
  let f = 0,
    sh = 0;
  for (const c of allChords(s)) {
    const m = c.match(/^\(?[A-G]([#b♯♭])/);
    if (m) /[b♭]/.test(m[1]) ? f++ : sh++;
  }
  return f > sh;
};
/* Tonalité détectée (utilisée quand le champ tonalité est vide) — mise en cache */
const AN_C = new Map();
function detectKey(s) {
  const seq = anSeq(s).filter(e => e.x);
  const sig =
    seq.length +
    '|' +
    seq.map(e => e.c).join(',').length +
    '|' +
    (seq[0] && seq[0].c) +
    '|' +
    (seq.length && seq[seq.length - 1].c);
  const ck = s.id || 'x',
    c = AN_C.get(ck);
  if (c && c.sig === sig) return c.k;
  const pf = anFlat(s),
    all = anSeq(s),
    mk = anMarks(s);
  let base = seq.filter(e => !mk[e.pi]);
  if (base.length < 3) base = seq;
  let r = anDetect(base, pf);
  if (r[0]) {
    const W = anWalk(s, all, { t: r[0].t, mi: r[0].mi }, pf);
    const main = seq.filter(e => W.parts[e.pi] && W.parts[e.pi].inMain);
    if (main.length >= 3) r = anDetect(main, pf);
  }
  const k = r[0] ? r[0].name : '';
  AN_C.set(ck, { sig, k });
  return k;
}
function anParseKey(k) {
  const m = String(k || '')
    .trim()
    .match(/^([A-G][#b♯♭]?)\s*(m(?!aj)|min|mineur)?/);
  if (!m) return null;
  const t = IDX[m[1].replace('♯', '#').replace('♭', 'b')];
  return t == null ? null : { t, mi: !!m[2] };
}
function anRoman(x, t, mi) {
  const d = (((x.r - t) % 12) + 12) % 12;
  let r = AN_RN[d];
  if (x.q === 'm' || x.q === 'd') r = r.toLowerCase();
  if (x.q === 'd') r += x.sev === '7' ? 'ø' : '°';
  if (x.q === 'a') r += '+';
  if (x.sev === '7') r += x.q === 'M' ? '7' : x.q === 'd' ? '' : '7';
  if (x.sev === 'M7') r += 'Δ';
  if (x.q === 's') r += 'sus';
  return r;
}
const AN_PROG = [
  ['I–V–vi–IV', 'la progression pop'],
  ['vi–IV–I–V', 'la progression pop (version mineure)'],
  ['I–vi–IV–V', 'la progression « années 50 »'],
  ['ii–V–I', 'le II-V-I jazz'],
  ['ii7–V7–I', 'le II-V-I jazz'],
  ['i–♭VII–♭VI–V', 'la cadence andalouse'],
  ['I–IV–V', 'le I-IV-V blues/rock'],
  ['vi–ii–V–I', 'le cycle des quintes'],
  ['I–♭VII–IV', 'la progression mixolydienne']
];
/* Variantes proches d'un accord (faute de frappe) */
const AN_FR = { do: 'C', re: 'D', ré: 'D', mi: 'E', fa: 'F', sol: 'G', la: 'A', si: 'B' };
function anVariants(c) {
  const v = new Set(),
    m = String(c).match(/^(\(?)([A-Ga-g][#b♯♭]?)(.*)$/);
  const fr = String(c).match(/^(do|ré|re|mi|fa|sol|la|si)([#b♯♭]?)(.*)$/i);
  if (fr) {
    v.add(AN_FR[fr[1].toLowerCase()] + fr[2] + fr[3]);
  }
  if (/^H/.test(c)) v.add('B' + c.slice(1));
  if (m) {
    const R = m[2][0].toUpperCase() + m[2].slice(1),
      q = m[3];
    v.add(m[1] + R + q);
    v.add(
      m[1] +
        R +
        q
          .replace(/^min/, 'm')
          .replace(/^-(?=\d|$)/, 'm')
          .replace(/^mi(?!n)/, 'm')
    );
    if (/^m(?!aj)/.test(q)) v.add(m[1] + R + q.slice(1));
    else v.add(m[1] + R + 'm' + q);
    const i = IDX[R.replace('♯', '#').replace('♭', 'b')];
    if (i != null)
      for (const d of [1, -1]) {
        const n = (i + d + 12) % 12;
        v.add(m[1] + SH[n] + q);
        v.add(m[1] + FL[n] + q);
      }
  }
  v.delete(c);
  return [...v].filter(x => chQ(x));
}
function anSpellFlat(pc, ref, pf) {
  const kn = anKeyName(ref.t, ref.mi, pf).replace(/m$/, ''),
    f5 = (ref.mi ? MIN5 : MAJ5)[kn] ?? 0,
    d = (((pc - ref.t) % 12) + 12) % 12,
    D = ref.mi ? AN_MIN : AN_MAJ;
  if (D[d] !== undefined) return f5 < 0;
  if (ref.mi && [4, 9, 11].includes(d)) return f5 <= -5;
  if (!ref.mi && [1, 3, 8, 10].includes(d)) return f5 <= 2;
  return f5 < 0;
}
function anProgOf(dd, k) {
  const rn = dd.slice(0, 16).map(e => anRoman(e.x, k.t, k.mi));
  const str = rn.join('–'),
    core = rn.map(r => r.replace(/(7|Δ|sus|ø)$/, '')).join('–');
  let prog = AN_PROG.filter(
    ([pr]) => ('–' + str + '–').includes('–' + pr + '–') || ('–' + core + '–').includes('–' + pr + '–')
  )
    .map(x => x[1])
    .filter((v, i, a) => a.indexOf(v) === i);
  if (prog.length > 1 && prog.includes(AN_PROG[0][1]) && prog.includes(AN_PROG[1][1])) {
    const i0 = ('–' + str + '–').indexOf('–I–V–vi–IV–'),
      i1 = ('–' + str + '–').indexOf('–vi–IV–I–V–');
    prog = prog.filter(v => v !== (i0 <= i1 ? AN_PROG[1][1] : AN_PROG[0][1]));
  }
  return { rn, prog };
}
/* Repères de modulation explicites : tonalité active pour chaque partie (null = tonalité de départ) */
function anNameIn(k, es, pf) {
  const e = es.find(e => e.x && e.x.r === k.t && e.x.root.length > 1);
  return e ? e.x.root.replace('♯', '#').replace('♭', 'b') + (k.mi ? 'm' : '') : anKeyName(k.t, k.mi, pf);
}
function anMarks(s) {
  let a = null;
  return s.parts.map(p => {
    if (p.mod) {
      const k = anParseKey(p.mod);
      if (k) a = k;
    }
    return a;
  });
}
const anSame = (a, b) => !!a && !!b && a.t === b.t && a.mi === b.mi;
const anRel = (a, b) =>
  !!a && !!b && a.mi !== b.mi && ((!a.mi && b.t === (a.t + 9) % 12) || (a.mi && b.t === (a.t + 3) % 12));
/* Parcours des parties : tonalité effective de chaque partie (repères + modulations détectées) */
function anWalk(s, all, ref, pf) {
  const parts = [],
    mods = [];
  let curK = ref,
    lastDet = null;
  s.parts.forEach((p, pi) => {
    const ps = all.filter(e => e.pi === pi && e.x);
    let explicit = false;
    if (p.mod) {
      const mk = anParseKey(p.mod);
      if (mk) {
        curK = mk;
        explicit = true;
      }
      lastDet = null;
    } else if (
      lastDet &&
      ref &&
      ps.length >= 3 &&
      anScore(ps, ref.t, ref.mi, false) > anScore(ps, curK.t, curK.mi, false) + ps.length * 0.3
    ) {
      lastDet.back = { pi, key: anKeyName(ref.t, ref.mi, pf) };
      curK = ref;
      lastDet = null;
    }
    const P = { pi, name: p.name, type: p.type, n: ps.length, ps };
    parts.push(P);
    if (ps.length >= 4 && curK && !p.mod) {
      const lb = anDetect(ps, pf, false)[0],
        cs = anScore(ps, curK.t, curK.mi, false),
        W = ps.reduce((a, b) => a + b.w, 0);
      if (lb && !anSame(lb, curK) && !anRel(curK, lb) && (lb.sc - cs) / W > 0.3) {
        P.det = lb.name;
        lastDet = {
          k: 'mod',
          sev: 1,
          title: `Modulation probable : ${p.name} en ${lb.name}`,
          txt: `Les accords de cette partie collent mieux à ${anFr(lb.name)} qu’à ${anFr(anKeyName(curK.t, curK.mi, pf))}.`,
          pi,
          toKey: lb.name,
          back: null
        };
        mods.push(lastDet);
        curK = { t: lb.t, mi: lb.mi };
      }
    } else if (p.mod && ps.length >= 4) {
      const mk = anParseKey(p.mod),
        loc = anDetect(ps, pf, false)[0];
      if (mk && loc && !anSame(loc, mk) && anScore(ps, mk.t, mk.mi, false) < loc.sc * 0.7)
        mods.push({
          k: 'mod',
          sev: 0,
          title: `${p.name} : repère ${p.mod} à vérifier`,
          txt: `Les accords suggèrent plutôt ${loc.name}.`,
          pi,
          toKey: loc.name
        });
    }
    P.k = curK;
    P.explicit = explicit || !!p.mod;
    P.key = curK
      ? P.inMain === false || !ref || !anSame(curK, ref)
        ? anNameIn(curK, ps, pf)
        : anKeyName(curK.t, curK.mi, pf)
      : '';
    P.inMain = !curK || !ref || anSame(curK, ref);
    const dd = [];
    for (const e of ps) {
      if (!dd.length || dd[dd.length - 1].c !== e.c) dd.push(e);
    }
    P.dd = dd;
    if (curK) {
      const r = anProgOf(dd, curK);
      P.rn = r.rn;
      P.prog = r.prog;
    }
  });
  return { parts, mods };
}
function anTable(es, k) {
  const cnt = new Map();
  for (const e of es) {
    if (!cnt.has(e.c)) cnt.set(e.c, { c: e.c, n: 0, w: 0, x: e.x, occ: [] });
    const o = cnt.get(e.c);
    o.n++;
    o.w += e.w;
    o.occ.push(e);
  }
  const t = [...cnt.values()].sort((a, b) => b.w - a.w);
  for (const o of t) {
    if (!o.x) {
      o.st = 'bad';
      continue;
    }
    if (!k) {
      o.st = 'dia';
      continue;
    }
    o.st = anFit(o.x, k.t, k.mi)[0];
    o.rn = anRoman(o.x, k.t, k.mi);
  }
  return t;
}
const anFitPct = (es, k) => {
  let d = 0,
    W = 0;
  for (const e of es) {
    if (!e.x) continue;
    W += e.w;
    if (anFit(e.x, k.t, k.mi)[0] === 'dia') d += e.w;
  }
  return W ? Math.round((100 * d) / W) : 0;
};
/* Relation entre deux tonalités */
function anRelation(a, b, pf) {
  const d = (((b.t - a.t) % 12) + 12) % 12;
  if (a.mi === b.mi) {
    const T = {
      0: ['même tonalité que la tonalité principale détectée', '', 1],
      1: ['un demi-ton au-dessus', 'la montée « camionneur », très courante pour un dernier refrain', 1],
      2: ['un ton au-dessus', 'la montée classique d’un dernier refrain', 1],
      11: ['un demi-ton en dessous', '', 0],
      10: ['un ton en dessous', '', 0],
      7: ['à la quinte', 'tonalité voisine (celle de la dominante)', 1],
      5: ['à la quarte', 'tonalité voisine (celle de la sous-dominante)', 1],
      3: ['une tierce mineure au-dessus', 'modulation par tierce', 0],
      9: ['une tierce mineure en dessous', 'modulation par tierce', 0],
      4: ['une tierce majeure au-dessus', 'modulation par tierce, assez éloignée', 0],
      8: ['une tierce majeure en dessous', 'modulation par tierce, assez éloignée', 0],
      6: ['au triton', 'modulation très éloignée', 0]
    };
    const r = T[d];
    return { txt: r[0] + (r[1] ? ' : ' + r[1] : ''), close: !!r[2] };
  }
  if (d === 0) return { txt: 'même tonique, mode changé (tonalité homonyme)', close: true };
  if (anRel(a, b)) return { txt: 'tonalité relative (mêmes notes, autre centre)', close: true };
  const rb = b.mi ? { t: (b.t + 3) % 12, mi: false } : { t: (b.t + 9) % 12, mi: true },
    d2 = (((rb.t - a.t) % 12) + 12) % 12;
  if (rb.mi === a.mi && (d2 === 7 || d2 === 5))
    return { txt: 'relative d’une tonalité voisine', close: true };
  return { txt: 'changement de mode et de tonique : modulation éloignée', close: false };
}
/* Sections modulées : parties consécutives hors tonalité principale */
function anSections(s, W, ref, all, pf) {
  const secs = [];
  let cur = null;
  for (const P of W.parts) {
    if (!P.n && cur) {
      cur.pis.push(P.pi);
      continue;
    }
    if (!P.inMain && P.k) {
      if (cur && anSame(cur.k, P.k)) cur.pis.push(P.pi);
      else {
        cur = { k: P.k, pis: [P.pi], explicit: P.explicit, det: !!P.det };
        secs.push(cur);
      }
    } else cur = null;
  }
  for (const S2 of secs) {
    const es = all.filter(e => S2.pis.includes(e.pi) && e.x),
      k = S2.k;
    S2.key = anNameIn(k, es, pf);
    S2.name = S2.pis
      .map(i => s.parts[i].name)
      .filter((v, i, a) => a.indexOf(v) === i)
      .join(', ');
    S2.chords = anTable(
      all.filter(e => S2.pis.includes(e.pi)),
      k
    );
    S2.fitNew = anFitPct(es, k);
    S2.fitOld = ref ? anFitPct(es, ref) : 0;
    S2.notes = [];
    let ok = true;
    if (ref) {
      const rel = anRelation(ref, k, pf);
      S2.notes.push(`Relation avec ${anKeyName(ref.t, ref.mi, pf)} : ${rel.txt}.`);
      /* résumé court pour la ligne du tableau de bord */
      S2.rel = rel.txt.split(' : ')[0];
      S2.prep = '';
      /* préparation */
      const before = all.filter(e => e.x && e.pi < S2.pis[0]),
        prev = before[before.length - 1],
        first = es[0];
      if (prev) {
        const dv = (((prev.x.r - k.t) % 12) + 12) % 12;
        if (dv === 7 && (prev.x.q === 'M' || prev.x.sev === '7')) {
          S2.notes.push(`Préparée par ${prev.c}, la dominante de ${S2.key} : enchaînement très naturel.`);
          S2.prep = `préparée par ${prev.c} (dominante)`;
        } else if (
          prev.x.sev !== '7' &&
          anFit(prev.x, ref.t, ref.mi)[0] === 'dia' &&
          anFit(prev.x, k.t, k.mi)[0] === 'dia'
        ) {
          S2.notes.push(
            `Accord pivot : ${prev.c} appartient aux deux tonalités (${anRoman(prev.x, ref.t, ref.mi)} → ${anRoman(prev.x, k.t, k.mi)}).`
          );
          S2.prep = `accord pivot ${prev.c}`;
        } else {
          S2.notes.push(
            `Modulation directe, sans préparation (${prev.c} → ${first ? first.c : '…'}) : fréquent en pop, plus abrupt à l’oreille.`
          );
          S2.prep = 'directe, sans préparation';
        }
      }
      if (first && anTonic(first.x, k.t, k.mi))
        S2.notes.push(
          `La partie démarre sur la tonique ${first.c}, ce qui installe bien la nouvelle tonalité.`
        );
      /* même enchaînement que dans la tonalité principale ? */
      const d = (((k.t - ref.t) % 12) + 12) % 12;
      for (const pi of S2.pis) {
        const p = s.parts[pi],
          ps = all.filter(e => e.pi === pi && e.x);
        if (ps.length < 3) continue;
        const twin = W.parts.find(
          Q =>
            Q.inMain &&
            Q.n === ps.length &&
            Q.pi !== pi &&
            (s.parts[Q.pi].type === p.type ||
              norm(s.parts[Q.pi].name).replace(/\d+/g, '') === norm(p.name).replace(/\d+/g, '')) &&
            Q.ps.every((e, i) => (((ps[i].x.r - e.x.r - d) % 12) + 12) % 12 === 0 && ps[i].x.q === e.x.q)
        );
        if (twin)
          S2.notes.push(
            `${p.name} reprend exactement ${twin.name} transposé${d ? ` de ${d <= 6 ? '+' + d : '−' + (12 - d)} demi-ton${(d <= 6 ? d : 12 - d) > 1 ? 's' : ''}` : ''} : modulation cohérente.`
          );
      }
      /* cohérence */
      if (S2.fitNew < 60) {
        ok = false;
        S2.notes.push(
          `Seulement ${S2.fitNew} % des accords sont dans la gamme de ${S2.key} : la tonalité de cette partie est incertaine.`
        );
      } else if (S2.fitOld >= S2.fitNew) {
        ok = false;
        S2.notes.push(
          `Les accords collent autant à ${anKeyName(ref.t, ref.mi, pf)} (${S2.fitOld} %) qu’à ${S2.key} (${S2.fitNew} %) : le repère de modulation n’est peut-être pas utile.`
        );
      } else
        S2.notes.push(
          `${S2.fitNew} % des accords dans la gamme de ${S2.key}, contre ${S2.fitOld} % dans celle de ${anKeyName(ref.t, ref.mi, pf)}.`
        );
      const after = W.parts.find(Q => Q.pi > S2.pis[S2.pis.length - 1] && Q.n);
      if (after)
        S2.notes.push(
          after.inMain
            ? `Retour en ${anKeyName(ref.t, ref.mi, pf)} à partir de ${after.name}.`
            : `Pas de retour à la tonalité principale ensuite.`
        );
      else S2.notes.push('Le morceau se termine dans cette tonalité.');
      S2.ok = ok;
      S2.coh = `${S2.fitNew} % dans la gamme`;
    }
  }
  return secs;
}
/* Répétitions d'affilée : lignes, groupes de lignes, parties */
function anLineSig(l) {
  if (l.k === 'bars')
    return 'b|' + (l.cells || []).map(c => c.c + ':' + c.b).join(' ') + '|' + (l.note || '');
  const tx = String(l.text || '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase(),
    ch = [...(l.ch || [])]
      .sort((a, b) => a.p - b.p)
      .map(c => c.c)
      .join(' ');
  if (!tx && !ch) return '';
  return l.k + '|' + tx + '|' + ch + '|' + (l.note || '');
}
function anLineLabel(l) {
  if (l.k === 'bars') return '| ' + (l.cells || []).map(c => c.c).join(' | ') + ' |';
  const tx = String(l.text || '')
    .replace(/\s+/g, ' ')
    .trim();
  return (
    tx ||
    [...(l.ch || [])]
      .sort((a, b) => a.p - b.p)
      .map(c => c.c)
      .join(' ')
  );
}
const anCut = (x, n = 30) => (x.length > n ? x.slice(0, n) + '…' : x);
/* Le groupe (lignes a à b exclues) est-il tout le contenu de la partie, à part des lignes vides ? */
const anWhole = (L, a, b) => L.every((x, j) => (j >= a && j < b) || (x.k === 'l' && lineEmpty(x)));
function anRepeats(s) {
  const out = [];
  s.parts.forEach((p, pi) => {
    if (p.kind === 'staff') return;
    const L = p.lines,
      n = L.length,
      sig = L.map(anLineSig),
      inG = new Array(n).fill(false);
    L.forEach((l, i) => {
      if (l.blk > 1 && l.brep > 1) for (let j = i + 1; j < Math.min(n, i + l.blk); j++) inG[j] = true;
    });
    let i = 0;
    while (i < n) {
      const l = L[i];
      if (l.blk > 1 && l.brep > 1) {
        const B = Math.min(l.blk, n - i);
        let k = 0;
        while (i + B * (k + 2) <= n) {
          let eq = true;
          for (let j = 0; j < B; j++) {
            const a = i + j,
              b = i + B * (k + 1) + j;
            if (
              !sig[a] ||
              sig[a] !== sig[b] ||
              (L[a].rep || 1) !== (L[b].rep || 1) ||
              (j === 0 ? false : L[b].blk > 1) ||
              (j === 0 && L[b].blk > 1)
            ) {
              eq = false;
              break;
            }
          }
          if (!eq) break;
          k++;
        }
        if (anWhole(L, i, i + B * (k + 1))) {
          /* Le groupe (avec ses copies éventuelles) est toute la partie : la répétition va sur la partie */
          const tot = (p.rep || 1) * (l.brep + k);
          out.push({
            k: 'rep',
            sev: 0,
            mode: 'whole',
            pi,
            li: i,
            L: B,
            n: k + 1,
            tot,
            title: `Toute la partie ${p.name} se répète`,
            txt: k
              ? `Le groupe de ${B} lignes ×${l.brep} est recopié juste après et rien d’autre n’est dans la partie. Garder un seul exemplaire et jouer la partie ×${tot}.`
              : `Le groupe de ${B} lignes ×${l.brep} forme toute la partie. Mettre la répétition sur la partie (×${tot}).`
          });
        } else if (k) {
          out.push({
            k: 'rep',
            sev: 0,
            mode: 'grpx',
            pi,
            li: i,
            L: B,
            extra: k,
            nb: l.brep + k,
            title: `Le groupe de ${B} lignes ×${l.brep} est recopié juste après`,
            txt: `Dans ${p.name} (« ${anCut(anLineLabel(l))} »). Le passer à ×${l.brep + k} et supprimer ${k > 1 ? 'les copies' : 'la copie'}.`
          });
        }
        i += B * (k + 1);
        continue;
      }
      if (!sig[i] || inG[i]) {
        i++;
        continue;
      }
      let best = null;
      for (let B = 1; B <= 8 && i + 2 * B <= n; B++) {
        let ok = true;
        for (let j = 0; j < B; j++)
          if (!sig[i + j] || inG[i + j] || (j > 0 && L[i + j].blk > 1)) {
            ok = false;
            break;
          }
        if (!ok) break;
        let k = 1;
        while (i + B * (k + 1) <= n) {
          let eq = true;
          for (let j = 0; j < B; j++) {
            const a = i + j,
              b = i + B * k + j;
            if (
              sig[a] !== sig[b] ||
              inG[b] ||
              L[b].blk > 1 ||
              (B > 1 && (L[a].rep || 1) !== (L[b].rep || 1))
            ) {
              eq = false;
              break;
            }
          }
          if (!eq) break;
          k++;
        }
        if (B > 1) {
          let allSame = true;
          for (let j = 1; j < B; j++) if (sig[i + j] !== sig[i]) allSame = false;
          if (allSame) continue;
        }
        if (k >= 2 && (!best || B * k > best.B * best.k)) best = { B, k };
      }
      if (best) {
        const { B, k } = best;
        if (B === 1) {
          let tot = 0;
          for (let j = 0; j < k; j++) tot += L[i + j].rep || 1;
          out.push({
            k: 'rep',
            sev: 0,
            mode: 'line',
            pi,
            li: i,
            L: 1,
            n: k,
            tot,
            title: `« ${anCut(anLineLabel(l))} » ${k} fois d’affilée`,
            txt: `Dans ${p.name}, ligne${k > 1 ? 's' : ''} ${i + 1} à ${i + k}. Garder une seule ligne jouée ×${tot}.`
          });
        } else if (anWhole(L, i, i + B * k)) {
          const tot = (p.rep || 1) * k;
          out.push({
            k: 'rep',
            sev: 0,
            mode: 'whole',
            pi,
            li: i,
            L: B,
            n: k,
            tot,
            title: `Toute la partie ${p.name} se répète`,
            txt: `Les lignes ${i + 1} à ${i + B} (« ${anCut(anLineLabel(l), 24)} »…) sont recopiées ${k} fois et rien d’autre n’est dans la partie. Garder un seul exemplaire et jouer la partie ×${tot}.`
          });
        } else
          out.push({
            k: 'rep',
            sev: 0,
            mode: 'grp',
            pi,
            li: i,
            L: B,
            n: k,
            title: `${B} lignes répétées ${k} fois d’affilée`,
            txt: `Dans ${p.name}, lignes ${i + 1} à ${i + B * k} (« ${anCut(anLineLabel(l), 24)} »…). Garder un seul exemplaire, marqué ×${k}.`
          });
        i += B * k;
      } else i++;
    }
  });
  /* parties identiques qui se suivent */
  const psig = p =>
    p.kind === 'staff'
      ? ''
      : p.lines.map(anLineSig).join('\n') +
        '|' +
        p.lines.map(l => (l.rep || 1) + ':' + (l.blk || 0) + ':' + (l.brep || 0)).join(',');
  for (let i = 0; i < s.parts.length; ) {
    const a = s.parts[i],
      sa = psig(a);
    let k = 1;
    if (sa.replace(/[|\n:,0-9]/g, ''))
      while (
        i + k < s.parts.length &&
        psig(s.parts[i + k]) === sa &&
        !s.parts[i + k].mod &&
        norm(s.parts[i + k].name)
          .replace(/\d+/g, '')
          .trim() === norm(a.name).replace(/\d+/g, '').trim()
      )
        k++;
    if (k >= 2) {
      let tot = 0;
      for (let j = 0; j < k; j++) tot += s.parts[i + j].rep || 1;
      out.push({
        k: 'rep',
        sev: 0,
        mode: 'part',
        pi: i,
        n: k,
        tot,
        title: `« ${a.name} » ${k} fois d’affilée`,
        txt: `Les ${k} parties sont identiques. Garder une seule partie jouée ×${tot}.`
      });
    }
    i += k;
  }
  return out;
}
function analyse(s) {
  const A = { issues: [], parts: [] },
    all = anSeq(s),
    seq = all.filter(e => e.x),
    pf = anFlat(s);
  /* 1er passage : tonalité sur les parties sans repère de modulation */
  const mk = anMarks(s);
  let base = seq.filter(e => !mk[e.pi]);
  if (base.length < 3) base = seq;
  let k0 = anDetect(base, pf)[0];
  if (k0) {
    const more = seq.filter(e => mk[e.pi] && anSame(mk[e.pi], k0));
    if (more.length)
      k0 = anDetect(
        base.concat(more).sort((a, b) => a.pi - b.pi || a.li - b.li),
        pf
      )[0];
  }
  const uk = anParseKey(s.key);
  let ref = uk || (k0 ? { t: k0.t, mi: k0.mi } : null);
  let W = anWalk(s, all, ref, pf);
  /* 2e passage : tonalité principale sans les parties modulées */
  let main = seq.filter(e => W.parts[e.pi] && W.parts[e.pi].inMain);
  if (main.length < 3) main = seq;
  A.cands = anDetect(main, pf);
  let best = A.cands[0];
  if (!uk && best && !anSame(best, ref)) {
    ref = { t: best.t, mi: best.mi };
    W = anWalk(s, all, ref, pf);
    main = seq.filter(e => W.parts[e.pi] && W.parts[e.pi].inMain);
    if (main.length < 3) main = seq;
    A.cands = anDetect(main, pf);
    best = A.cands[0];
  }
  A.key = best ? best.name : '';
  const sec = A.cands[1];
  A.conf = !best || !sec ? 0 : Math.max(0, Math.min(1, (best.sc - sec.sc) / (Math.abs(best.sc) * 0.25 + 1)));
  A.alts = A.cands.slice(1, 4).filter(o => best && o.sc > best.sc * 0.85);
  A.ref = ref;
  A.parts = W.parts;
  A.excl = seq.length - main.length;
  const mainAll = all.filter(e => !W.parts[e.pi] || W.parts[e.pi].inMain);
  A.chords = anTable(mainAll, ref);
  const allT = anTable(all, ref);
  /* 1. accords non reconnus */
  for (const o of allT.filter(o => !o.x && !OKT.test(o.c.trim()) && !/^n\.?c\.?$/i.test(o.c.trim()))) {
    const v = anVariants(o.c);
    A.issues.push({
      k: 'typo',
      sev: 2,
      title: `Accord non reconnu : « ${o.c} »`,
      txt: `${o.n} fois.${v.length ? ` Peut-être ${v.slice(0, 1).join('')} ?` : ' L’app ne peut ni le transposer ni le jouer.'}`,
      from: o.c,
      to: v[0] || null,
      occ: o.occ
    });
  }
  /* 2. accord isolé hors tonalité qui ressemble à un accord fréquent (dans la tonalité de sa partie) */
  const freq = new Map(allT.filter(o => o.x).map(o => [o.c, o]));
  for (const o of allT) {
    if (!o.x || o.n > 1) continue;
    const e = o.occ[0],
      P = W.parts[e.pi],
      k = (P && P.k) || ref;
    if (!k) continue;
    const st = anFit(o.x, k.t, k.mi)[0];
    if (st === 'dia') continue;
    let bestV = null;
    for (const v of anVariants(o.c)) {
      const f = freq.get(v);
      if (!f || !f.x || anFit(f.x, k.t, k.mi)[0] !== 'dia') continue;
      const qv =
        v.replace(/^(\(?[A-G][#b♯♭]?)m(?!aj)/, '$1') === o.c.replace(/^(\(?[A-G][#b♯♭]?)m(?!aj)/, '$1');
      if (st === 'alt' && !(qv && f.n >= 3)) continue;
      if (f.n >= 2 && (!bestV || f.n > bestV.n)) bestV = f;
    }
    if (bestV) {
      const p = s.parts[e.pi];
      A.issues.push({
        k: 'typo',
        sev: 1,
        title: `${o.c} n’apparaît qu’une fois`,
        txt: `Dans ${p.name || 'une partie'}${e.txt && e.txt.trim() ? ` (« ${e.txt.trim().slice(0, 28)}${e.txt.trim().length > 28 ? '…' : ''} »)` : ''}. Il sort de la tonalité, alors que ${bestV.c} (${bestV.n} fois) y est : faute de frappe ?`,
        from: o.c,
        to: bestV.c,
        occ: o.occ
      });
    }
  }
  /* 3. écriture mixte ♯ / ♭ */
  const roots = new Map();
  for (const o of allT) {
    if (!o.x) continue;
    const r = o.x.root;
    if (r.length < 2) continue;
    const k = o.x.r;
    if (!roots.has(k)) roots.set(k, new Map());
    const m = roots.get(k);
    m.set(r, (m.get(r) || 0) + o.n);
  }
  for (const [pc, m] of roots) {
    if (m.size < 2) continue;
    const flatName = FL[pc],
      sharpName = SH[pc],
      keyFlat = ref ? anSpellFlat(pc, ref, pf) : pf;
    const to = keyFlat ? flatName : sharpName,
      from = keyFlat ? sharpName : flatName;
    A.issues.push({
      k: 'enh',
      sev: 1,
      title: `Écriture mixte : ${sharpName} et ${flatName}`,
      txt: `C’est la même note écrite de deux façons (${m.get(sharpName) || 0} × ${sharpName}, ${m.get(flatName) || 0} × ${flatName}). Dans cette tonalité, on écrit plutôt ${to}.`,
      fromRoot: from,
      toRoot: to
    });
  }
  /* 4. parties répétées qui diffèrent légèrement */
  const sigOf = pi => all.filter(e => e.pi === pi && e.x);
  const groups = new Map();
  s.parts.forEach((p, pi) => {
    if (p.kind === 'staff') return;
    const g =
      p.type && p.type !== 'autre'
        ? p.type
        : norm(p.name || '')
            .replace(/\d+/g, '')
            .trim();
    if (!g) return;
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(pi);
  });
  for (const [g, pis] of groups) {
    if (pis.length < 2) continue;
    const sq = pis.map(sigOf);
    const byLen = new Map();
    sq.forEach((q, i) => {
      if (q.length >= 4) {
        if (!byLen.has(q.length)) byLen.set(q.length, []);
        byLen.get(q.length).push(i);
      }
    });
    for (const [L, idx] of byLen) {
      if (idx.length < 2) continue;
      /* décalage (refrain modulé) : on compare après transposition vers la première */
      const off = idx.map(i => {
        const d = (((sq[i][0].x.r - sq[idx[0]][0].x.r) % 12) + 12) % 12;
        return d;
      });
      for (let pos = 0; pos < L; pos++) {
        const vals = idx.map((i, j) => {
          const x = sq[i][pos].x;
          return ((((x.r - off[j]) % 12) + 12) % 12) + x.q;
        });
        const tally = {};
        vals.forEach(v => (tally[v] = (tally[v] || 0) + 1));
        const top = Object.entries(tally).sort((a, b) => b[1] - a[1])[0];
        if (top[1] === idx.length) continue;
        let diffs = 0;
        for (let p2 = 0; p2 < L; p2++) {
          const v2 = idx.map((i, j) => {
            const x = sq[i][p2].x;
            return ((((x.r - off[j]) % 12) + 12) % 12) + x.q;
          });
          if (new Set(v2).size > 1) diffs++;
        }
        if (diffs > Math.max(2, L * 0.25)) break;
        if (top[1] >= 2 && top[1] > idx.length / 2) {
          idx.forEach((i, j) => {
            if (vals[j] === top[0]) return;
            const e = sq[i][pos],
              good = sq[idx[vals.indexOf(top[0])]][pos];
            const tgt =
              off[j] === off[vals.indexOf(top[0])]
                ? good.c
                : trChord(good.c, off[j] - off[vals.indexOf(top[0])], /b/.test(e.c));
            const p = s.parts[e.pi];
            A.issues.push({
              k: 'inc',
              sev: 2,
              title: `${p.name} : ${e.c} au lieu de ${tgt} ?`,
              txt: `Les autres « ${PT[g] ? PT[g][0] : g} » ont ${tgt} à cet endroit (${pos + 1}ᵉ accord)${e.txt && e.txt.trim() ? `, ligne « ${e.txt.trim().slice(0, 28)}${e.txt.trim().length > 28 ? '…' : ''} »` : ''}.`,
              from: e.c,
              to: tgt,
              occ: [e]
            });
          });
        } else if (idx.length === 2) {
          const a = sq[idx[0]][pos],
            b = sq[idx[1]][pos];
          if (diffs <= 2)
            A.issues.push({
              k: 'inc',
              sev: 0,
              title: `${s.parts[a.pi].name} et ${s.parts[b.pi].name} diffèrent`,
              txt: `${pos + 1}ᵉ accord : ${a.c} d’un côté, ${b.c} de l’autre. Variation voulue ou oubli ?`,
              occ: []
            });
        }
      }
    }
  }
  /* 5. modulations */
  A.issues.push(...W.mods);
  A.secs = ref ? anSections(s, W, best ? { t: best.t, mi: best.mi } : ref, all, pf) : [];
  /* répétitions d'affilée */
  A.issues.push(...anRepeats(s));
  /* 6. partie générique qui ressemble à un refrain */
  const normT = x =>
    norm(String(x || ''))
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const lyr = new Map();
  s.parts.forEach((p, pi) =>
    p.lines.forEach((l, li) => {
      const t = normT(l.text);
      if (l.k === 'l' && t.length >= 12) {
        if (!lyr.has(t)) lyr.set(t, []);
        lyr.get(t).push(pi + ':' + li);
      }
    })
  );
  s.parts.forEach((p, pi) => {
    if (p.kind === 'staff') return;
    const L = p.lines;
    if (L.filter(l => l.k !== 'cmt').length < 6) return;
    const rep = L.map((l, li) => {
      const t = normT(l.text);
      return t.length >= 12 && (lyr.get(t) || []).some(x => x !== pi + ':' + li);
    });
    /* partie générique qui ressemble à un refrain */
    if (p.type === 'autre') {
      const r = rep.filter(Boolean).length / Math.max(1, L.filter(l => l.text.trim()).length);
      if (r >= 0.6)
        A.issues.push({
          k: 'name',
          sev: 0,
          title: `${p.name} ressemble à un refrain`,
          txt: 'La plupart de ses paroles reviennent ailleurs dans le morceau.',
          pi,
          nm: 'Refrain',
          ty: 'refrain'
        });
    }
  });
  /* tonalité détectée différente de celle indiquée : on analyse aussi dans la tonalité détectée, pour comparer */
  if (uk && best && !anSame(uk, best)) {
    const r2 = { t: best.t, mi: best.mi };
    A.ref2 = r2;
    for (const o of A.chords) {
      if (!o.x) continue;
      o.st2 = anFit(o.x, r2.t, r2.mi)[0];
      o.rn2 = anRoman(o.x, r2.t, r2.mi);
    }
    const ms = mainAll.filter(e => e.x);
    A.fit1 = anFitPct(ms, ref);
    A.fit2 = anFitPct(ms, r2);
    let k2 = r2;
    A.parts.forEach(P => {
      if (!P.inMain && P.k) k2 = P.k;
      else if (P.inMain) k2 = r2;
      P.key2 = !P.inMain && P.k ? P.key : anKeyName(k2.t, k2.mi, pf);
      if (P.dd) {
        const r = anProgOf(P.dd, k2);
        P.rn2 = r.rn;
        P.prog2 = r.prog;
      }
    });
  }
  if (S.anSkip) A.issues = A.issues.filter(x => !S.anSkip.has(x.title + '|' + x.txt));
  A.issues.sort((a, b) => b.sev - a.sev);
  return A;
}
/* ---------- interface ---------- */
const AN_STL = {
  dia: ['Diatonique', 'var(--ok,#2f9a72)'],
  alt: ['Emprunt / dominante secondaire', '#2b86c4'],
  out: ['Hors tonalité', '#e0822b'],
  bad: ['Non reconnu', '#d24a4a']
};
function anTiles(list, s, two, sec) {
  const sh = x => esc(showChord(x, s));
  return `<div class="anc">${list.map(o => (two ? `<button data-a="anchord" data-c="${esc(o.c)}"${sec != null ? ` data-sec="${sec}"` : ''} class="two" style="--c:${AN_STL[o.st][1]};--c2:${AN_STL[o.st2 || o.st][1]}"><b>${sh(o.c)}</b><span class="dg"><small>${o.rn ? esc(o.rn) : '?'}</small><small class="k2">${o.rn2 ? esc(o.rn2) : '?'}</small></span><i>${o.n}×</i></button>` : `<button data-a="anchord" data-c="${esc(o.c)}"${sec != null ? ` data-sec="${sec}"` : ''} style="--c:${AN_STL[o.st][1]}"><b>${sh(o.c)}</b><small>${o.rn ? esc(o.rn) : '?'}</small><i>${o.n}×</i></button>`)).join('')}</div>`;
}
const anLegend = list =>
  `<p class="sm" style="margin:6px 0 0">${Object.entries(AN_STL)
    .filter(([k]) => list.some(o => o.st === k || o.st2 === k))
    .map(
      ([k, [l, c]]) =>
        `<span style="display:inline-flex;align-items:center;gap:4px;margin-right:10px"><span style="width:10px;height:10px;border-radius:3px;background:${c}"></span>${l}</span>`
    )
    .join('')}</p>`;
/* Carte repliable du tableau de bord ; l'état replié est retenu dans S.prefs.anFold */
function anCard(id, title, body, def) {
  const F = S.prefs.anFold || {},
    f = id in F ? !!F[id] : !!def;
  return `<section class="ancard${f ? ' fold' : ''}" data-f="${id}"><button class="anhd" data-a="anfold" data-f="${id}" aria-expanded="${!f}"><span>${title}</span>${ic('down')}</button><div class="anbody">${body}</div></section>`;
}
function anModal() {
  const s = cur();
  if (!s) return;
  S.anOpen = true;
  const A = analyse(s);
  S.an = A;
  const sh = x => esc(showChord(x, s));
  const kd = k => {
    if (!k) return '—';
    const m = k.match(/^([A-G][#b]?)(m?)$/);
    return m && respell(s) ? trN(m[1], s.shift || 0, !!s.fl) + m[2] : k;
  };
  const trT = t =>
    s.shift ? t.replace(/\b[A-G][#b♯♭]?[^\s,:»«()….]*/g, m => (CH.test(m) ? showChord(m, s) : m)) : t;
  const conf = A.conf > 0.6 ? 'élevée' : A.conf > 0.25 ? 'moyenne' : 'faible',
    same = s.key && anSame(anParseKey(s.key), A.cands[0]);
  const head = `<div class="mhd"><div class="mht"><h2>Analyse du morceau</h2><p class="sm">${esc(s.title || '')}</p></div><button class="ib" data-a="mclose" aria-label="Fermer">${ic('x')}</button></div>`;
  if (!A.chords.length && !(A.secs || []).length) {
    modal(head + `<p>Aucun accord à analyser.</p><button class="big w" data-a="mclose">Fermer</button>`);
    return;
  }
  const k1 = A.ref ? kd(anKeyName(A.ref.t, A.ref.mi, anFlat(s))) : '',
    k2 = A.ref2 ? kd(anKeyName(A.ref2.t, A.ref2.mi, anFlat(s))) : '',
    two = !!A.ref2 && !!S.anCmp;
  /* --- Tonalité --- */
  let kh = `<div class="ankeys"><div><p class="sm">Indiquée</p><p class="ankv">${s.key ? esc(kd(s.key)) : '—'}</p><p class="sm">${s.key ? esc(anFr(kd(s.key))) : 'aucune'}</p></div><div><p class="sm">Détectée</p><p class="ankv" style="color:var(--ch)">${esc(kd(A.key))}</p><p class="sm">${esc(anFr(kd(A.key)))}</p></div><div><p class="sm">Confiance</p><p class="ankv anconf c${conf === 'élevée' ? 3 : conf === 'moyenne' ? 2 : 1}"><i></i><i></i><i></i></p><p class="sm">${conf}</p></div></div>`;
  if (A.excl)
    kh += `<p class="sm">Calculée sans les parties modulées (${A.secs.map(x => esc(x.name)).join(', ')}).</p>`;
  if (A.alts.length)
    kh += `<p class="sm">Autre${A.alts.length > 1 ? 's' : ''} possibilité${A.alts.length > 1 ? 's' : ''} : ${A.alts.map(o => `<button class="lnk" data-a="ankey" data-k="${esc(o.name)}">${esc(kd(o.name))}</button>`).join(', ')}</p>`;
  if (same) kh += `<p class="sm">C’est bien la tonalité de base indiquée.</p>`;
  else {
    if (two)
      kh += `<p class="sm">Accords dans la gamme : <b>${A.fit1} %</b> en ${esc(k1)}, <b>${A.fit2} %</b> en ${esc(k2)}.</p>`;
    kh += `<div class="row ankbt"><button class="btn acc" data-a="ankey" data-k="${esc(A.key)}">Appliquer ${esc(kd(A.key))}</button>${A.ref2 ? `<button class="btn${two ? ' on' : ''}" data-a="ancmp" aria-pressed="${two}">${two ? 'Arrêter la comparaison' : 'Comparer côte à côte'}</button>` : ''}</div>`;
  }
  const cKey = anCard('key', 'Tonalité', kh);
  /* --- Degrés et progressions --- */
  let dh = '';
  if (two)
    dh += `<p class="sm" style="margin:0 0 8px">À gauche, la tonalité indiquée <b>${esc(k1)}</b> ; à droite, la tonalité détectée <b style="color:var(--ch)">${esc(k2)}</b>. La barre de couleur suit le même ordre.</p>`;
  if (A.chords.length)
    dh +=
      `<div id="an-chords">${anTiles(A.chords, s, two)}</div>` +
      anLegend(A.chords) +
      `<p class="sm" style="margin:4px 0 0">Touche un accord pour ${isGuitar() ? 'voir son diagramme à la guitare' : 'le voir au piano'}.${A.secs.length ? ' Parties modulées à part.' : ''}</p>`;
  const parts = A.parts.filter(P => P.n);
  if (parts.length)
    dh += `<div class="antab">${parts
      .map(P => {
        const two2 = two && P.inMain;
        const cols =
          (P.rn || [])
            .map(
              (r, i) =>
                `<span class="col"><i>${sh(P.dd[i].c)}</i><b>${esc(r)}</b>${two2 ? `<b class="k2">${esc((P.rn2 || [])[i] || '')}</b>` : ''}</span>`
            )
            .join('') + ((P.rn || []).length >= 16 ? '<span class="col"><i>&nbsp;</i><b>…</b></span>' : '');
        const tags = `<span class="col ktag"><i>&nbsp;</i><b><span class="ank">${esc(kd(P.key))}</span></b>${two2 ? `<b><span class="ank k2">${esc(kd(P.key2))}</span></b>` : ''}</span>`;
        const pr = [
          ...(P.prog || []).map(x => [x, two2 ? k1 : '']),
          ...(two2 ? (P.prog2 || []).map(x => [x, k2, 1]) : [])
        ];
        return `<div class="anp" style="border-left:3px solid ${pcol(s.parts[P.pi])}"><div class="row" style="justify-content:space-between"><b>${esc(P.name)}</b>${!P.inMain ? '<span class="sm">modulée ↗</span>' : ''}</div>${P.rn ? `<div class="angrid">${tags}${cols}</div>` : ''}${pr.length ? `<div class="antags">${pr.map(([x, k, b]) => `<span class="antag${b ? ' k2' : ''}">${k ? `<b>${esc(k)}</b> ` : ''}${esc(x)}</span>`).join('')}</div>` : ''}</div>`;
      })
      .join('')}</div>`;
  const cDeg = anCard('deg', `Degrés et progressions${two ? '' : k1 ? ` en ${esc(k1)}` : ''}`, dh);
  /* --- Modulations : une ligne par partie modulée --- */
  const cMod = A.secs.length
    ? anCard(
        'mod',
        `Modulations <span class="anct">${A.secs.length}</span>`,
        A.secs
          .map(
            (x, i) =>
              `<div class="ans ${x.ok === false ? 'chk' : 'ok'}" id="an-sec${i}"><div class="row anmr"><b>${esc(x.name)}</b><span>→ <b style="color:var(--ch)">${esc(kd(x.key))}</b></span><span class="antag ${x.ok === false ? 'chk' : 'ok'}">${x.ok === false ? 'à vérifier' : 'cohérente'}</span></div>
      <p class="sm anms">${[x.rel, x.prep, x.coh].filter(Boolean).map(esc).join(' · ') || esc(anFr(kd(x.key)))}${x.explicit ? '' : ' · <i>pas encore de repère</i>'}</p>
      <details${S.anBackTo === '#an-sec' + i ? ' open' : ''}><summary class="sm">Détails</summary><ul class="anl">${x.notes.map(n => `<li>${esc(trT(n))}</li>`).join('')}</ul>${anTiles(x.chords, s, false, i)}</details></div>`
          )
          .join('')
      )
    : '';
  /* --- Suggestions : repliées par défaut au-delà de 3 --- */
  const iss = A.issues;
  const ico = { typo: '⚠︎', inc: '≠', enh: '♯♭', mod: '↗', name: '✎', rep: '×' };
  const sgh = iss.length
    ? iss
        .map((x, i) => {
          let act = '';
          if ((x.k === 'typo' || x.k === 'inc') && x.to && x.occ.length)
            act = `<button class="btn acc" data-a="anfix" data-i="${i}">Remplacer par ${sh(x.to)}</button>`;
          else if (x.k === 'enh')
            act = `<button class="btn acc" data-a="anfix" data-i="${i}">Tout écrire en ${esc(x.toRoot)}</button>`;
          else if (x.k === 'mod')
            act = `<button class="btn acc" data-a="anfix" data-i="${i}">Ajouter le repère ${esc(kd(x.toKey))}${x.back ? ` (et retour en ${esc(kd(x.back.key))})` : ''}</button>`;
          else if (x.k === 'rep')
            act = `<button class="btn acc" data-a="anfix" data-i="${i}">${x.mode === 'grpx' ? 'Passer à ×' + x.nb : x.mode === 'whole' ? 'Jouer la partie ×' + x.tot : 'Regrouper en ×' + (x.mode === 'grp' ? x.n : x.tot)}</button>`;
          else if (x.k === 'name')
            act = `<button class="btn acc" data-a="anfix" data-i="${i}">Renommer en ${esc(x.nm)}</button>`;
          const T = x.k === 'typo' || x.k === 'inc' ? trT(x.title) : x.title;
          return `<div class="ani sev${x.sev}"><div class="row" style="gap:8px;align-items:flex-start"><span class="anic">${ico[x.k] || '•'}</span><div style="flex:1;min-width:0"><b>${esc(T)}</b><p class="sm" style="margin:2px 0 0">${esc(x.txt)}</p>${act ? `<div class="row" style="margin-top:8px;gap:6px;flex-wrap:wrap">${act}<button class="btn" data-a="anskip" data-i="${i}">Ignorer</button></div>` : ''}</div></div></div>`;
        })
        .join('')
    : `<p class="sm" style="margin:0">Rien à signaler : pas de faute de frappe probable, pas d’incohérence entre les parties répétées.</p>`;
  const cSug = anCard(
    'sug',
    `Suggestions <span class="anct${iss.some(x => x.sev >= 2) ? ' hi' : ''}">${iss.length}</span>`,
    sgh,
    iss.length > 3
  );
  const h =
    head +
    `<div class="anboard"><div class="ancol c1">${cKey}${cMod}</div><div class="ancol c2">${cDeg}</div><div class="ancol c3">${cSug}</div></div>` +
    `<p class="sm anfoot">L’analyse est une aide : elle se base sur les règles habituelles de l’harmonie et peut se tromper sur les morceaux très chromatiques ou modaux. Chaque correction peut être annulée depuis l’historique des versions.</p><button class="big w anclose" data-a="mclose">Fermer</button>`;
  /* on garde la position de lecture quand le tableau de bord est redessiné (correction, comparaison) */
  const m = $('#modal'),
    old = !m.hidden && m.querySelector('.anboard') ? m.querySelector('.card').scrollTop : null;
  modal(h);
  m.classList.add('anw');
  if (old != null) m.querySelector('.card').scrollTop = old;
}
async function anApply(i) {
  const s = cur(),
    x = S.an && S.an.issues[i];
  if (!s || !x) return;
  await addVersion(clone(s));
  let msg = '';
  if (x.k === 'typo' || x.k === 'inc') {
    for (const e of x.occ) e.ref.c = x.to;
    msg = `${x.from} → ${x.to}`;
  } else if (x.k === 'enh') {
    const re = new RegExp('(^\\(?|/)' + x.fromRoot.replace('#', '\\#') + '(?![#b])', 'g');
    const f = c => c.replace(re, '$1' + x.toRoot);
    for (const p of s.parts) {
      for (const l of p.lines) {
        for (const c of l.ch || []) c.c = f(c.c);
        for (const c of l.cells || []) c.c = f(c.c);
      }
    }
    msg = `Écrit en ${x.toRoot}`;
  } else if (x.k === 'mod') {
    s.parts[x.pi].mod = x.toKey;
    if (x.back) s.parts[x.back.pi].mod = x.back.key;
    msg = 'Repère de modulation ajouté';
  } else if (x.k === 'rep') {
    if (x.mode === 'part') {
      s.parts[x.pi].rep = x.tot;
      s.parts.splice(x.pi + 1, x.n - 1);
      msg = 'Parties regroupées ×' + x.tot;
    } else {
      const L = s.parts[x.pi].lines,
        f = L[x.li];
      if (x.mode === 'line') {
        f.rep = x.tot;
        L.splice(x.li + 1, x.n - 1);
        msg = 'Lignes regroupées ×' + x.tot;
      } else if (x.mode === 'grp') {
        f.blk = x.L;
        f.brep = x.n;
        L.splice(x.li + x.L, x.L * (x.n - 1));
        msg = x.L + ' lignes regroupées ×' + x.n;
      } else if (x.mode === 'whole') {
        /* Le groupe forme toute la partie : un seul exemplaire, la répétition passe sur la partie */
        const keep = L.slice(x.li, x.li + x.L);
        delete keep[0].blk;
        delete keep[0].brep;
        s.parts[x.pi].lines = keep;
        s.parts[x.pi].rep = x.tot;
        msg = 'Partie jouée ×' + x.tot;
      } else if (x.mode === 'grpx') {
        f.brep += x.extra;
        L.splice(x.li + x.L, x.L * x.extra);
        msg = 'Groupe passé à ×' + f.brep;
      }
    }
  } else if (x.k === 'name') {
    const p = s.parts[x.pi];
    p.name = x.nm;
    p.type = x.ty;
    msg = 'Partie renommée';
  }
  await saveSong(s);
  rSong();
  if (S.tools) rTools();
  toast(msg);
  anModal();
}
function ncModal() {
  modal(`<h2 style="font-family:var(--sans);font-weight:700;color:var(--mute)">N.C.</h2>
  <p>N.C. : No Chord. On ne joue aucun accord : silence, ou seulement la voix.</p>
  <button class="big w" style="margin-top:12px" data-a="mclose">Fermer</button>`);
}
function learnModal(c) {
  c = optOff(c); // accord facultatif « (G) » : celui de G
  if (isGuitar()) return gtModal(gtPlayed(c, cur())); // vue Guitariste : diagramme (js/27-vues.js)
  const info = chordInfo(c);
  if (!info) {
    toast('Accord non reconnu : ' + c);
    return;
  }
  S.lchord = c;
  const s = cur();
  const others = s ? [...new Set(allChords(s).map(x => showChord(x, s)))] : [];
  modal(`<h2 style="font-family:var(--sans);font-weight:700;color:var(--ch)">${esc(c)}</h2>${pianoSVG(info)}
  <div class="cn">${info.bassName ? `<span class="bs"><b>${esc(info.bassName)}</b>${esc(FRN[info.bassName] || '')}<br><small>Basse</small></span>` : ''}${info.notes.map(x => `<span class="${x.iv === 0 ? 'r' : ''}"><b>${esc(x.n)}</b>${esc(FRN[x.n] || '')}<br><small>${esc(IVN[x.iv] || '')}</small></span>`).join('')}</div>
  <div class="g2"><button class="big acc" data-a="cplay">${ic('play', 1)}Écouter</button><button class="big" data-a="carp">${ic('music')}Arpège</button></div>
  ${others.length > 1 ? `<p class="sm" style="margin:12px 0 6px">Autres accords de la chanson</p><div class="pkc">${others.map(o => `<button data-a="lchip" data-c="${esc(o)}" ${o === c ? 'style="background:var(--ch);color:var(--bg)"' : ''}>${esc(o)}</button>`).join('')}</div>` : ''}
  <button class="big w" style="margin-top:12px" data-a="mclose">${S.anBack ? 'Retour à l’analyse' : 'Fermer'}</button>`);
}
function playChord(arp) {
  const info = chordInfo(S.lchord);
  if (!info) return;
  try {
    MET.ac = MET.ac || new (window.AudioContext || window.webkitAudioContext)();
    const a = MET.ac;
    a.resume();
    const ps = [...(info.bpos !== null ? [info.bpos] : []), ...info.pos].sort((x, y) => x - y);
    ps.forEach((p, i) => {
      const t = a.currentTime + (arp ? i * 0.22 : i * 0.015),
        f = 440 * Math.pow(2, (48 + p - 69) / 12);
      softNote(a, f, t, arp ? 1.1 : 1.8, 0.85);
    });
  } catch (e) {
    toast('Son indisponible');
  }
}
