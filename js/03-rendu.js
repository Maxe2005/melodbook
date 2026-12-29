/* ---------- rendu d'une ligne : accords au-dessus des paroles ---------- */
function unitsHTML(ln, s, tr) {
  const t = ln.text,
    cs = [...ln.ch].sort((a, b) => a.p - b.p);
  const segs = [];
  if (!cs.length || cs[0].p > 0) segs.push({ c: null, t: t.slice(0, cs.length ? cs[0].p : t.length) });
  cs.forEach((c, i) => {
    const end = i + 1 < cs.length ? cs[i + 1].p : t.length;
    segs.push({ c: c.c, t: t.slice(c.p, Math.max(c.p, end)) });
  });
  /* un mot coupé par un accord (« chan[G]son ») reste dans un seul conteneur insécable (.wd) :
     la ligne ne passe à la suivante qu'entre deux mots */
  const units = [];
  for (const g of segs) {
    const pieces = g.t ? g.t.split(/(?<=\s)(?=\S)/) : [''];
    pieces.forEach((pc, j) => {
      const c = j === 0 ? g.c : null;
      const b =
        c === null || c === undefined
          ? ''
          : CH.test(c)
            ? `<b data-c="${esc(showChord(c, s, tr))}"${isOpt(c) ? ' class="op" title="Accord facultatif"' : ''}>${chordLabel(c, s, tr)}</b>`
            : isNC(c)
              ? `<b class="x nc" data-nc="1">${esc(normNC(c))}</b>`
              : `<b class="x">${chordLabel(c, s, tr)}</b>`;
      units.push({ h: `<span class="u">${b}<span>${pc ? esc(pc) : '&#8203;'}</span></span>`, end: !pc || /\s$/.test(pc) });
    });
  }
  let h = '',
    run = [];
  units.forEach((u, i) => {
    run.push(u.h);
    if (u.end || i === units.length - 1) {
      h += run.length > 1 ? `<span class="wd">${run.join('')}</span>` : run[0];
      run = [];
    }
  });
  return h;
}
/* Signes de reprise (dessinés, pas de glyphe musical : Android ne les affiche pas toujours) */
const RS_S =
  '<svg class="rsg" viewBox="0 0 10 20" aria-hidden="true"><rect x="0" y="0" width="2.6" height="20"/><rect x="4.2" y="0" width="1" height="20"/><circle cx="8.2" cy="7" r="1.4"/><circle cx="8.2" cy="13" r="1.4"/></svg>';
const RS_E =
  '<svg class="rsg" viewBox="0 0 10 20" aria-hidden="true"><circle cx="1.8" cy="7" r="1.4"/><circle cx="1.8" cy="13" r="1.4"/><rect x="4.8" y="0" width="1" height="20"/><rect x="7.4" y="0" width="2.6" height="20"/></svg>';
const rsStart = () => `<span class="rps" title="Début de la reprise">${RS_S}</span>`;
const rsEnd = n => `<span class="rpe" title="Fin de la reprise">${RS_E}×${n}</span>`;
const lineWords = l => {
  if (!l) return '';
  const tx = String(l.text || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (tx) return tx.split(' ').slice(0, 5).join(' ') + (tx.split(' ').length > 5 ? '…' : '');
  if (l.k === 'bars')
    return (l.cells || [])
      .slice(0, 4)
      .map(c => c.c)
      .join(' | ');
  return [...(l.ch || [])]
    .sort((a, b) => a.p - b.p)
    .slice(0, 4)
    .map(c => c.c)
    .join(' ');
};
/* Bandeau de fin de reprise : rappelle où reprendre ; un appui remonte au début et compte les passages */
function rpEndHTML(key, n, label, words, tgt, print) {
  // bandeau masqué : un repère invisible garde la fin de la reprise pour le défilement (js/44-reprises-defilement.js)
  if (S.prefs.rpBan === false)
    return print ? '' : `<i class="rpmk" aria-hidden="true" data-k="${esc(key)}" data-n="${n}" data-tgt="${esc(tgt)}"></i>`;
  const done = (S.rp && S.rp[key]) || 0,
    last = done >= n - 1;
  if (print)
    return `<div class="rpend">${RS_E}<b>×${n}</b><span>Reprendre ${esc(label)}${words ? ` : « ${esc(words)} »` : ''}</span></div>`;
  return `<button class="rpend${last && done ? ' last' : ''}" data-a="rpgo" data-k="${esc(key)}" data-n="${n}" data-tgt="${esc(tgt)}" data-lb="${esc(`↺ Reprendre ${label}${words ? ` : « ${words} »` : ''}`)}">${RS_E}<b>${done ? `${done + 1}/${n}` : '×' + n}</b><span>${last && done ? (S.prefs.rpNext !== false ? 'Dernier passage : touche pour passer à la suite ↓' : 'Dernier passage : on continue ↓') : `↺ Reprendre ${esc(label)}${words ? ` : « ${esc(words)} »` : ''}`}</span></button>`;
}
/* Groupes de lignes répétés : la 1re ligne porte blk (nombre de lignes) et brep (nombre de fois) */
function grpLines(lines, fn, rd) {
  let o = '',
    i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (l.blk > 1 && l.brep > 1) {
      const n = Math.min(l.blk, lines.length - i);
      let inner = '';
      for (let j = i; j < i + n; j++) inner += fn(lines[j], j, j === i ? 'gs' : '');
      o += rd && rd.ed
        ? `<div class="lgrp">${inner}${edRepB('g', rd.pi, i, l.brep)}</div>`
        : rd
        ? `<div class="lgrp rd" id="g-${rd.pi}-${i}">${inner}${rpEndHTML('g' + rd.pi + '-' + i, l.brep, 'au début du groupe', lineWords(l), 'g-' + rd.pi + '-' + i, rd.print)}</div>`
        : `<div class="lgrp">${inner}<span class="rep lgr">×${l.brep}</span></div>`;
      i += n;
    } else {
      o += fn(l, i, '');
      i++;
    }
  }
  return o;
}
/* Reprises dépliées (js/44-reprises-defilement.js) : chaque groupe ×N et ligne ×N écrits N fois, sans signes ;
   fn(ligne, li, k) reçoit k, le n° du passage de la ligne dans l'ordre joué (compteur cnt partagé par les tours
   de la partie : c'est l'indice de son minutage, ligne.tm[k]) */
function unfoldLines(lines, fn, cnt) {
  let o = '',
    i = 0;
  const put = j => {
    for (let q = 0, n = lines[j].rep > 1 ? lines[j].rep : 1; q < n; q++) {
      const k = cnt.get(j) || 0;
      cnt.set(j, k + 1);
      o += fn(lines[j], j, k);
    }
  };
  while (i < lines.length) {
    const l = lines[i];
    if (l.blk > 1 && l.brep > 1) {
      const n = Math.min(l.blk, lines.length - i);
      for (let g = 0; g < l.brep; g++) for (let j = i; j < i + n; j++) put(j);
      i += n;
    } else put(i++);
  }
  return o;
}
function lineHTML(ln, s, opt, pi, li, mk, k) {
  const rp = ln.rep > 1 && !opt.unfold,
    st = rp || mk === 'gs' || mk === 'ps' ? rsStart() : '',
    en = rp ? rsEnd(ln.rep) : '';
  const at = ` data-pi="${pi}" data-li="${li}"${rp ? ' data-rp="1"' : ''}${k != null ? ` data-k="${k}"` : ''}`;
  let h;
  if (ln.k === 'bars')
    h = `<div class="ln bl${rp || st ? ' rpl rpb' : ''}"${at}>${st}${barsHTML(ln, s, opt.tr !== false, en)}</div>`;
  else if (ln.k === 'tab') h = `<pre class="tab ln"${at}>${esc(ln.text)}</pre>`;
  else if (opt.sing && ln.k === 'l' && ln.ch.length && ln.text.trim() && !vxNeeded(ln, s))
    /* vue Chanteur : les paroles sans leurs accords (une ligne d'accords seuls reste, comme une grille) */
    h = `<div class="ly ln${rp ? ' rpl' : ''}"${at}>${st}${esc(ln.text)}${en}</div>`;
  else if (vxNeeded(ln, s))
    h = `<div class="cl vxl${vxOnly(ln) ? ' vxo' : ''} ln${rp ? ' rpl' : ''}"${at}>${vxUnitsHTML(ln, s, opt.tr !== false, st, en)}</div>`;
  else if (ln.k === 'cmt')
    h = `<div class="cmt ln"${at}>${st}<span class="cmk">&lt;</span> ${esc(ln.text)} <span class="cmk">&gt;</span></div>`;
  else if (!ln.text.trim() && !ln.ch.length) h = `<div class="gap ln"${at}></div>`;
  else if (!ln.ch.length) h = `<div class="ly ln${rp ? ' rpl' : ''}"${at}>${st}${esc(ln.text)}${en}</div>`;
  else h = `<div class="cl ln${rp ? ' rpl' : ''}"${at}>${st}${unitsHTML(ln, s, opt.tr !== false)}${en}</div>`;
  // vue Chanteur : ma voix en couleur et en gras, les autres plus petites et grisées (R2)
  if (opt.sing && ln.k === 'l') h = vxLineMark(h, s, pi, ln);
  // chanson en deux langues : l'autre langue sous la ligne, en plus petit (réglage, js/39-langues.js)
  if (ln._ot) h += `<div class="lgsub">${esc(ln._ot)}</div>`;
  // annotations : partagée (ln.note, dans la chanson) puis perso (couche personnelle, js/25-groupe.js)
  if (opt.edit && S.annot && S.ed && S.ed.pi === pi && S.ed.li === li) h += k ? '' : ledHTML(s, ln);
  else if (opt.notes !== false) {
    if (ln.note) h += `<div class="lnn">${esc(ln.note)}</div>`;
    if (s.ann && s.ann.length) h += annLineHTML(annNotes(s, ln));
  }
  return h;
}
/* Grille de mesures : ligne k='bars', cells=[{c:accord, b:durée en temps}], rep = nombre de répétitions */
function barsLayout(cells, sig) {
  const bar = sig || 4,
    out = [];
  let cur = [],
    acc = 0;
  for (const c of cells || []) {
    let left = +c.b || bar,
      first = true;
    while (left > 1e-6) {
      const take = Math.min(bar - acc, left);
      cur.push({ c: c.c, b: take, cont: !first });
      first = false;
      left -= take;
      acc += take;
      if (acc >= bar - 1e-6) {
        out.push(cur);
        cur = [];
        acc = 0;
      }
    }
  }
  if (cur.length) out.push(cur);
  return out;
}
function barsToText(cells, sig, rp) {
  sig = sig || 4;
  const bs = barsLayout(cells, sig).map(bar => {
    if (bar.length === 1 && bar[0].cont) return '%';
    const full = bar.reduce((a, x) => a + x.b, 0),
      eq =
        !bar.some(x => x.cont) &&
        bar.every(x => Math.abs(x.b - bar[0].b) < 1e-6) &&
        Math.abs(full - sig) < 1e-6;
    if (eq) return bar.map(x => x.c).join(' ');
    if (bar.every(x => Number.isInteger(x.b)))
      return bar.map(x => [x.cont ? '.' : x.c, ...Array(x.b - 1).fill('.')].join(' ')).join(' ');
    return bar.map(x => (x.cont ? '.' : x.c)).join(' ');
  });
  return '| ' + bs.join(' | ') + ' |' + (rp > 1 ? ' x' + rp : '');
}
/* Grilles « jazz » : |F#   |F#   |A#m  |A#m  |  — tolère ||: :||, ‖, mesures vides (= répétition), N.C., x2 */
const gridTok = t => CH.test(t) || /^(%|\.+|\/+|-|n\.?c\.?|\*{1,3})$/i.test(t);
function gridRep(s) {
  let rp = 0;
  s = s
    .replace(/\s*\(?\s*[x×]\s*(\d{1,2})\s*\)?\s*$/i, (m, n) => {
      rp = +n;
      return '';
    })
    .replace(/^\s*\(?\s*(\d{1,2})\s*[x×]\s*\)?\s*(?=\|)/i, (m, n) => {
      rp = +n;
      return '';
    });
  return { s, rp };
}
function isGrid(l) {
  const g = gridRep(optGrid(String(l || '').replace(/‖/g, '||')));
  const s = g.s.trim();
  if (!/\|/.test(s)) return false;
  let c = 0;
  for (const t of s.split(/[|\s]+/)) {
    const u = t.replace(/^:+|:+$/g, '');
    if (!u) continue;
    if (!gridTok(u)) return false;
    if (/^[(]?[A-G]/.test(u)) c++;
  }
  return c > 0;
}
function normGrid(l) {
  const g = gridRep(String(l || '').replace(/‖/g, '||'));
  let s = g.s.trim().replace(/:?\|\|:?|\|:|:\|/g, '|');
  if (s[0] !== '|') s = '|' + s;
  if (s[s.length - 1] !== '|') s += '|';
  const seg = s
    .split('|')
    .slice(1, -1)
    .map(x => x.replace(/:/g, '').trim());
  const out = [];
  for (const x of seg) {
    if (x) out.push(x);
    else if (out.length) out.push('%');
  }
  return '| ' + out.join(' | ') + ' |' + (g.rp > 1 ? ' x' + g.rp : '');
}
/* Texte brut d'une ligne (accords replacés à leur position si la ligne n'a pas de paroles) */
function lineRaw(ln) {
  const tx = ln.text || '';
  if (!(ln.ch || []).length || tx.trim()) return tx;
  const n = Math.max(...ln.ch.map(c => c.p + c.c.length));
  const a = Array(n).fill(' ');
  for (const c of ln.ch) for (let i = 0; i < c.c.length; i++) a[c.p + i] = c.c[i];
  return a.join('');
}
/* Passe une ligne en grille sans rien perdre : grille reconnue, sinon un accord par mesure ; les paroles éventuelles vont dans la note de la ligne */
function lineToBarsLine(ln, sig) {
  sig = sig || 4;
  /* Paroles qui ne sont en fait que des accords (« D#m A#m C# G# ») : ce sont les accords de la grille, pas une note */
  const tx0 = ln.text || '';
  if (tx0.trim() && isChordLine(tx0)) {
    const own = [],
      re = /\S+/g;
    let m;
    while ((m = re.exec(tx0))) own.push({ p: m.index, t: m[0] });
    own.splice(0, own.length, ...optToks(own).map(x => ({ p: x.p, c: normNC(x.c) })));
    ln = Object.assign(ln, { text: '', ch: [...(ln.ch || []), ...own].sort((a, b) => a.p - b.p) });
  }
  const raw = lineRaw(ln);
  let cells,
    rp = 0,
    keep = '';
  if (isGrid(raw)) {
    const r = parseBars(raw, sig);
    cells = r.cells;
    rp = r.rep;
  } else {
    cells = (ln.ch || [])
      .filter(c => c.c.trim() && !OKT.test(c.c))
      .sort((a, b) => a.p - b.p)
      .map(c => ({ c: c.c, b: sig }));
    const m = raw.match(/^(.*\S)\s+\(?[x×]\s?(\d{1,2})\)?\s*$/);
    if ((ln.text || '').trim()) keep = ln.text.trim();
    if (!keep && (ln.ch || []).some(c => /^[x×]\d{1,2}$|^\d{1,2}[x×]$/i.test(c.c))) {
      const k = ln.ch.find(c => /^[x×]\d{1,2}$|^\d{1,2}[x×]$/i.test(c.c));
      rp = +k.c.replace(/\D/g, '');
    }
  }
  ln.k = 'bars';
  ln.cells = cells;
  ln.text = '';
  ln.ch = [];
  if (rp > 1) ln.rep = rp;
  if (keep) ln.note = (ln.note ? ln.note + '\n' : '') + keep;
  return ln;
}
function parseBars(l, sig) {
  sig = sig || 4;
  l = optGrid(l);
  if (isGrid(l)) l = normGrid(l);
  let rp = 0;
  l = l.replace(/\s*[x×]\s*(\d{1,2})\s*$/, (m, n) => {
    rp = +n;
    return '';
  });
  const cells = [];
  let prev = null;
  for (const bar of l
    .split('|')
    .map(x => x.replace(/:/g, '').trim())
    .filter(Boolean)) {
    const tk = bar.split(/\s+/).filter(t => t && !/^\*+$/.test(t));
    if (!tk.length) continue;
    if (tk.length === 1 && /^(%|\/)$/.test(tk[0])) {
      if (prev && prev.length > 1) {
        const cp = prev.map(c => ({ ...c }));
        cells.push(...cp);
        prev = cp;
      } else if (cells.length) cells[cells.length - 1].b += sig;
      continue;
    }
    const u = sig / tk.length,
      mine = [];
    for (const t of tk) {
      if (/^(\.|\/|-)$/.test(t)) {
        if (cells.length) cells[cells.length - 1].b += u;
        continue;
      }
      const c = { c: t.slice(0, 16), b: u };
      cells.push(c);
      mine.push(c);
    }
    prev = mine.length ? mine : null;
  }
  cells.forEach(c => (c.b = Math.round(c.b * 100) / 100));
  return { cells, rep: rp };
}
const isBarsText = l =>
  isGrid(l) ||
  (/^\s*\|/.test(l) &&
    /\|\s*([x×]\s*\d{1,2})?\s*$/.test(l) &&
    /[A-G]/.test(l) &&
    l
      .replace(/[x×]\s*\d{1,2}\s*$/, '')
      .split(/[|\s]+/)
      .filter(Boolean)
      .every(t => CH.test(t.replace(/:/g, '')) || /^(%|\.|\/|-|:+|N\.?C\.?)$/i.test(t)));
const repHTML = n => (n > 1 ? `<span class="rep">×${n}</span>` : '');
const durLbl = (b, sig) => {
  sig = sig || 4;
  if (Math.abs(b / sig - Math.round(b / sig)) < 1e-6 && b >= sig) {
    const n = Math.round(b / sig);
    return n + (n > 1 ? ' mesures' : ' mesure');
  }
  return Math.round(b * 100) / 100 + (b > 1 ? ' temps' : ' temps');
};
/* Grilles chargées (specs 4.2, § 9) : largeur d'une mesure selon son nombre d'accords (1 ou 2 : une case,
   puis +½ case par accord, 4 cases au plus) ; au-delà de 4 accords, accords réduits d'un peu, jusqu'à 80 % */
const barW = n => Math.min(4, Math.max(1, n / 2));
const barScale = n => (n > 4 ? Math.max(0.8, 1 - 0.05 * (n - 4)) : 1);
const barStyle = n => `--w:${barW(n)};--fs:${barScale(n)}`;
function barsHTML(ln, s, tr, en) {
  const bs = barsLayout(ln.cells, s.sig);
  if (!bs.length) return '<span class="sm">Grille vide</span>';
  const sigOf = bar => bar.map(x => (x.cont ? '~' : x.c) + ':' + x.b).join(' ');
  let prev = '';
  return `<div class="barsw"><div class="bars">${bs
    .map(bar => {
      const sg = sigOf(bar),
        same = sg === prev && !bar[0].cont;
      prev = sg;
      const uneven = bar.length > 1 && !bar.every(x => Math.abs(x.b - bar[0].b) < 1e-6);
      if ((bar.length === 1 && bar[0].cont) || same)
        return '<span class="bx"><span class="sg pc">%</span></span>';
      const nb = bar.filter(x => !x.cont).length || bar.length;
      return `<span class="bx" style="${barStyle(nb)}">${bar
        .map(x => {
          const dots =
            uneven && Number.isInteger(x.b) && x.b > 1
              ? `<span class="ct">${' ·'.repeat(x.b - 1)}</span>`
              : '';
          return `<span class="sg" style="flex:${x.b}">${x.cont ? `<span class="ct">${'·'.repeat(Math.max(1, Math.round(x.b)))}</span>` : CH.test(x.c) ? `<b data-c="${esc(showChord(x.c, s, tr))}"${isOpt(x.c) ? ' class="op" title="Accord facultatif"' : ''}>${chordLabel(x.c, s, tr)}</b>` : isNC(x.c) ? `<b class="x nc" data-nc="1">${esc(normNC(x.c))}</b>` : `<b class="x">${esc(x.c)}</b>`}${x.cont ? '' : dots}</span>`;
        })
        .join('')}</span>`;
    })
    .join('')}</div>${en != null ? en : repHTML(ln.rep)}</div>`;
}
const lineEmpty = l =>
  !l.text.trim() && !l.ch.length && !(l.cells && l.cells.length) && !(l.vx && l.vx.length);
function trimPart(p) {
  while (p.lines.length && p.lines[0].k === 'l' && lineEmpty(p.lines[0])) p.lines.shift();
  while (p.lines.length && p.lines[p.lines.length - 1].k === 'l' && lineEmpty(p.lines[p.lines.length - 1]))
    p.lines.pop();
}
function partToBars(p, sig) {
  let n = 0;
  p.lines = p.lines
    .filter(l => !(l.k === 'l' && lineEmpty(l)))
    .map(l => {
      if (l.k !== 'l' || !(l.ch.length || isGrid(l.text) || isChordLine(l.text))) return l;
      n++;
      return lineToBarsLine({ ...l }, sig);
    });
  return n;
}
const trCells = (l, d, fl) => {
  if (l.cells) l.cells = l.cells.map(c => (CH.test(c.c) ? { ...c, c: trChord(c.c, d, fl) } : c));
};
const FOLD = new Set(
  (() => {
    try {
      return JSON.parse(localStorage.getItem('sb.fold') || '[]');
    } catch (e) {
      return [];
    }
  })()
);
const saveFold = () => {
  try {
    localStorage.setItem('sb.fold', JSON.stringify([...FOLD].slice(-3000)));
  } catch (e) {}
};
function partPreview(p) {
  if (p.kind === 'staff') return staffEmpty(p) ? 'Partition vide' : 'Partition de piano';
  const bl = p.lines.find(l => l.k === 'bars' && l.cells && l.cells.length);
  const l = p.lines.find(l => l.k !== 'tab' && l.text.trim());
  if (l) return l.text.trim();
  const c = p.lines.flatMap(l => l.ch.map(x => x.c));
  return c.length ? c.join('  ') : bl ? barsToText(bl.cells, 4, 0) : 'Partie vide';
}
function trKeyName(k, d, fl) {
  const m = String(k || '').match(/^([A-G][#b♯♭]?)(.*)$/);
  return m ? trN(m[1], d, fl) + m[2] : k;
}
function keyDiff(a, b) {
  const x = String(a || '').match(KEYRE),
    y = String(b || '').match(KEYRE);
  if (!x || !y) return null;
  const ia = IDX[x[1].replace('♯', '#').replace('♭', 'b')],
    ib = IDX[y[1].replace('♯', '#').replace('♭', 'b')];
  if (ia == null || ib == null) return null;
  let d = (((ib - ia) % 12) + 12) % 12;
  if (d > 6) d -= 12;
  return d;
}
const KEYFR = k => {
  const m = String(k || '').match(/^([A-G])([#b♯♭]?)(m?)/);
  if (!m) return '';
  return FR_L[m[1]] + (m[2] === '#' || m[2] === '♯' ? '♯' : m[2] ? '♭' : '') + (m[3] ? ' mineur' : ' majeur');
};
function modHTML(s, pi, tr) {
  const p = s.parts[pi];
  if (!p.mod || pi === 0) return '';
  const prev = effKey(s, pi - 1),
    d = keyDiff(prev, p.mod);
  const sh = tr ? s.shift || 0 : 0,
    fl = !!s.fl;
  const show = k => (sh || (tr && respell(s)) ? trKeyName(k, sh, fl) : k);
  return `<div class="modl">${ic('modu')}<span>Modulation en <b>${esc(show(p.mod))}</b> <span class="sm">(${esc(KEYFR(show(p.mod)))}${d ? `, ${d > 0 ? '+' : ''}${d} demi-ton${Math.abs(d) > 1 ? 's' : ''}` : ''})</span></span></div>`;
}
function bodyHTML(s, opt = {}) {
  s = lgView(s); // chanson en deux langues : la langue choisie (js/39-langues.js)
  const yt = ytId(s.yt),
    un = !!opt.unfold && !opt.print; // reprises dépliées (js/44-reprises-defilement.js) ; pas les portées
  return s.parts
    .map((p, pi) => {
      const u = un && p.kind !== 'staff',
        pr = u && p.rep > 1 ? p.rep : 1,
        cnt = new Map();
      let h = opt.sing ? '' : modHTML(s, pi, opt.tr !== false);
      for (let r = 0; r < pr; r++)
        h += `<section class="part${!opt.print && FOLD.has(p.id) ? ' folded' : ''}${opt.sing && stfHid(p) ? ' sghid' : ''}" id="p-${esc(p.id)}${r ? '-' + (r + 1) : ''}" data-pi="${pi}" style="--pc:${pcol(p)}"><h3 class="ph">${opt.print ? `${p.rep > 1 && !u ? rsStart() : ''}<span>${esc(p.name)}</span>` : `<button class="pfold" data-a="fold" data-id="${esc(p.id)}" aria-expanded="${!FOLD.has(p.id)}">${ic(FOLD.has(p.id) ? 'right' : 'down')}${p.rep > 1 && !u ? rsStart() : ''}<span>${esc(p.name)}</span></button>`}${vxPartChip(s, p)}${u ? (pr > 1 ? `<span class="rep rpn">${r + 1}/${pr}</span>` : '') : repHTML(p.rep)}${!opt.print ? n0Btn(s, pi, !opt.sing) : ''}${!opt.print && p.kind === 'staff' && !staffEmpty(p) ? `<button class="tcb" data-a="stfplayv" data-pi="${pi}" aria-label="Écouter la partition">${ic('music')}Écouter</button>` : ''}${!opt.print && p.t != null && yt ? `<button class="tcb" data-a="play" data-t="${p.t}" aria-label="Lire la vidéo à ${fmtT(p.t)}">${ic('play', 1)}${fmtT(p.t)}</button>` : ''}</h3>${!opt.print && FOLD.has(p.id) ? `<button class="fprev" data-a="fold" data-id="${esc(p.id)}">${esc(partPreview(p))}</button>` : p.kind === 'staff' ? `<div class="stfv" data-pi="${pi}"></div>` : u ? unfoldLines(p.lines, (ln, li, k) => lineHTML(ln, s, opt, pi, li, '', k), cnt) : grpLines(p.lines, (ln, li, mk) => lineHTML(ln, s, opt, pi, li, mk), { pi, print: opt.print })}${p.rep > 1 && !u && !(!opt.print && FOLD.has(p.id)) ? rpEndHTML('p' + pi, p.rep, 'au début de ' + p.name, lineWords(p.lines.find(l => !lineEmpty(l))), 'p-' + p.id, opt.print) : ''}</section>`;
      return h;
    })
    .join('');
}

/* ---------- utilitaires d'interface ---------- */
let toastT = 0;
function toast(m) {
  const t = $('#toast');
  t.textContent = m;
  t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(toastEnd, 2800);
}
/* fin d'un message : le bandeau « nouvelle version » revient s'il attend (js/17-demarrage.js) */
function toastEnd() {
  if (S.swNew) swBanner();
  else $('#toast').hidden = true;
}
function modal(h, light) {
  const m = $('#modal');
  m.className = light ? 'light' : '';
  m.innerHTML = `<div class="card" role="dialog" aria-modal="${light ? 'false' : 'true'}">${h}</div>`;
  m.hidden = false;
}
function closeModal() {
  const m = $('#modal');
  // la page de comparaison ou de fusion (js/24-diff.js) se ferme avec ce que fermait la fenêtre : action faite, « Annuler »
  if (S.cmp && typeof cmpClose === 'function') cmpClose();
  if (m.querySelector('.fsp')) fsEnd();
  const wasInfo = !!m.querySelector('.infom');
  if (S.anBack && !m.hidden && m.querySelector('.pno,.gtm') && cur()) {
    S.anBack = false;
    anModal();
    const card = m.querySelector('.card'),
      el = m.querySelector(S.anBackTo || '#an-chords');
    if (card && el) card.scrollTop += el.getBoundingClientRect().top - card.getBoundingClientRect().top - 10;
    return;
  }
  if (S.anOpen) {
    S.anOpen = false;
    if (S.tools && S.view === 'song') {
      S.tools = false;
      setTimeout(rTools, 0);
    }
  }
  S.anBack = false;
  m.hidden = true;
  m.innerHTML = '';
  m.className = '';
  S.mfn = null;
  // le volet d'accords (js/20) garde sa sélection quand une autre fenêtre se ferme
  if (E && !(typeof cpPane === 'function' && cpPane())) {
    E.pk = null;
    $$('.ec.tg').forEach(e => e.classList.remove('tg'));
  }
  // fenêtre « Infos de la chanson » : fermée, ou rouverte après une fenêtre qu'elle a ouverte (tonalité, voix)
  if (E && E.info) {
    if (wasInfo) infoDone();
    else setTimeout(() => E && E.info && $('#modal').hidden && infoShow(), 0);
  }
}
function ask(msg, ok, fn, danger = true) {
  S.mfn = fn;
  modal(
    `<p class="mq">${esc(msg)}</p><div class="g2"><button class="big" data-a="mclose">Annuler</button><button class="big ${danger ? 'dan' : 'acc'}" data-a="mok">${esc(ok)}</button></div>`
  );
}
const ago = t => {
  const d = (Date.now() - t) / 1000;
  if (d < 60) return "à l'instant";
  if (d < 3600) return 'il y a ' + Math.floor(d / 60) + ' min';
  if (d < 86400) return 'il y a ' + Math.floor(d / 3600) + ' h';
  if (d < 86400 * 7) return 'il y a ' + plural(Math.floor(d / 86400), 'jour');
  return new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
};
const dateLong = t =>
  new Date(t).toLocaleString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
const isAndroid = /Android/i.test(navigator.userAgent);
const UG_APP_INTENT =
  'intent://www.ultimate-guitar.com/#Intent;scheme=https;package=com.ultimateguitar.tabs;S.browser_fallback_url=' +
  encodeURIComponent('https://play.google.com/store/apps/details?id=com.ultimateguitar.tabs') +
  ';end';
/* ouvre l'app Ultimate Guitar (Android) après avoir copié la recherche, à coller dans la sienne. Un lien intent://
   peut échouer sans rien dire (app installée qui refuse le lien, navigateur qui le bloque) : si la page est encore
   visible peu après, un message propose la recherche sur le site. */
function ugNav(u) {
  try {
    location.href = u;
  } catch (e) {}
}
function ugAppOpen() {
  const q = (S.q || '').trim();
  let left = false;
  const away = e => {
    if (e.type === 'pagehide' || document.hidden) left = true;
  };
  const go = () => {
    document.addEventListener('visibilitychange', away);
    window.addEventListener('pagehide', away);
    ugNav(UG_APP_INTENT);
    setTimeout(() => {
      document.removeEventListener('visibilitychange', away);
      window.removeEventListener('pagehide', away);
      if (left || document.hidden) return;
      toastAct('L’app Ultimate Guitar ne s’est pas ouverte', 'Chercher sur le site', 'shugweb');
    }, 2000);
  };
  if (q && navigator.clipboard) {
    navigator.clipboard
      .writeText(q)
      .then(() => {
        toast('« ' + q + ' » copié : colle-le dans la recherche de l\u2019app');
        setTimeout(go, 350);
      })
      .catch(go);
  } else go();
}
function ugLinks(q) {
  const web = q
    ? 'https://www.ultimate-guitar.com/search.php?search_type=title&value=' + encodeURIComponent(q)
    : 'https://www.ultimate-guitar.com/';
  const app = isAndroid
    ? `intent://${web.replace(/^https:\/\//, '')}#Intent;scheme=https;package=com.ultimateguitar.tabs;S.browser_fallback_url=${encodeURIComponent(web)};end`
    : web;
  return { web, app };
}
/* Chordie : la recherche s'ouvre directement. La Boîte à chansons n'a pas d'adresse de recherche (formulaire envoyé par
   POST) : on copie la recherche et on ouvre le site, à coller dans son champ. */
const chordieLink = q => (q ? 'https://www.chordie.com/search/?query=' + encodeURIComponent(q) : 'https://www.chordie.com/');
const BAC_URL = 'https://www.boiteachansons.net/';
function bacOpen() {
  const q = (S.q || '').trim(),
    go = () => window.open(BAC_URL, '_blank', 'noopener');
  if (q && navigator.clipboard)
    navigator.clipboard.writeText(q).then(
      () => {
        toast('« ' + q + ' » copié : colle-le dans la recherche du site');
        go();
      },
      go
    );
  else go();
}
function downloadFile(name, text, type = 'text/plain') {
  const b = new Blob([text], { type }),
    u = URL.createObjectURL(b),
    a = document.createElement('a');
  a.href = u;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(u);
    a.remove();
  }, 1500);
}
async function shareFile(name, text, title) {
  try {
    const f = new File([text], name, { type: 'text/plain' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      await navigator.share({ files: [f], title });
      return true;
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return 'abort'; // annulé : rien n'est partagé, mais pas de repli
  }
  return false;
}
const safeName = s =>
  String(s || 'chanson')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\w .-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60) || 'chanson';
