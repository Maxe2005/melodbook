/* ---------- multi-voix (V1) : voix de la chanson, attributions, lignes de voix superposées ----------
   Modèle :
   - song.voices : [{id, name, color}] (absent quand la chanson n'a pas de voix). L'identifiant est tiré du
     nom (« Alto » → « alto ») : le format texte désigne les voix par leur nom, et une relecture du texte
     (mode Texte de l'éditeur, fusion) retrouve ainsi les mêmes identifiants.
   - part.voice, line.voice : identifiant d'une voix, ou « * » pour Tous.
   - line.tag : indication sur la ligne principale (« solo », « tutti »…).
   - line.vx : [{v, tag?, segs: [{p, t}]}] : lignes secondaires sous les paroles ; chaque morceau de texte t
     est placé à la position de caractère p des paroles, exactement comme les accords.
   Format texte (ChordPro adapté) :
   - {voices: Lead #c8487e, Alto, Basse} : liste des voix (couleur facultative) ;
   - ## Refrain &Tous x2 @1:23 : partie attribuée ;
   - [G]Je t'ai cherché par[D]tout &Alto <solo> : ligne attribuée, avec une indication ;
   - &Alto     ouh          ouh : ligne secondaire alignée par des espaces sous la ligne principale telle
     qu'elle est écrite (les crochets d'accords comptent) ;
   - &Alto: Je t'ai cherché : même chose, mais les colonnes partent après « : » (pour un texte qui commence
     sous le début de la ligne, là où le nom de la voix prend la place) ;
   - &Alto <bouche fermée>   mmm : indication sur une ligne secondaire.
   Les espaces d'un nom de voix s'écrivent « _ » après « & ». */

const VX_ALL = '*';
const VX_COLORS = ['#d9480f', '#2b8a3e', '#1c7ed6', '#ae3ec9', '#e67700', '#0c8599', '#c2255c', '#5c940d'];
const VX_MAX = 12;
const VX_NAME = /^[^\s:&<>]{1,30}$/;
const vxIsAll = n => /^(tous|tutti|all|toutes)$/i.test(String(n || '').replace(/_/g, ' '));
function vxSlug(name) {
  return (
    String(name || '')
      .toLowerCase()
      .replace(/œ/g, 'oe')
      .replace(/æ/g, 'ae')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^\w]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 30) || 'v'
  );
}
/* Contexte de lecture d'un texte : voix déclarées ou rencontrées, retrouvées par leur nom */
function vxCtx() {
  const voices = [];
  const byName = n => {
    const k = String(n || '')
      .replace(/_/g, ' ')
      .trim()
      .toLowerCase();
    return voices.find(v => v.name.toLowerCase() === k);
  };
  const add = (name, color) => {
    name = String(name || '')
      .replace(/_/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 30);
    if (!name || vxIsAll(name)) return null;
    const old = byName(name);
    if (old) {
      if (color) old.color = color;
      return old;
    }
    if (voices.length >= VX_MAX) return null;
    let id = vxSlug(name),
      n = 2;
    while (id === VX_ALL || voices.some(v => v.id === id)) id = vxSlug(name).slice(0, 27) + '-' + n++;
    const v = { id, name, color: color || VX_COLORS[voices.length % VX_COLORS.length] };
    voices.push(v);
    return v;
  };
  /* identifiant d'une voix d'après son nom (créée si besoin), ou « * », ou '' */
  const ref = name => {
    if (vxIsAll(name)) return VX_ALL;
    const v = add(name);
    return v ? v.id : '';
  };
  /* {voices: Lead #c8487e, Alto, Basse} */
  const declare = txt => {
    for (const it of String(txt || '').split(',')) {
      const m = it.trim().match(/^(.*?)\s*(#[0-9a-f]{6})?$/i);
      if (m && m[1]) add(m[1], m[2] ? m[2].toLowerCase() : '');
    }
  };
  return { voices, ref, declare };
}
/* Colonne du texte brut (crochets d'accords compris) → position dans les paroles */
function vxColMap(raw) {
  if (raw == null) return c => c;
  const map = [];
  let pos = 0,
    i = 0;
  const re = /\[[^\]]*\]/g;
  let m;
  while ((m = re.exec(raw))) {
    for (; i < m.index; i++) map[i] = pos++;
    for (; i < re.lastIndex; i++) map[i] = pos;
  }
  for (; i < raw.length; i++) map[i] = pos++;
  return c => (c < map.length ? map[c] : pos + (c - map.length));
}
/* Lit une ligne « &Nom … ». Rend null si ce n'est pas une ligne de voix. */
function vxParseLine(l) {
  const m = String(l || '')
    .replace(/\s+$/, '')
    .match(/^(\s*&([^\s:&<>]{1,30})(?:\s*<([^<>]{1,30})>)?)(:\s?|\s+|$)(.*)$/);
  if (!m) return null;
  const rel = m[4][0] === ':',
    off = m[1].length + m[4].length,
    segs = [],
    re = /\S+(?: \S+)*/g;
  let w;
  while ((w = re.exec(m[5]))) segs.push({ col: rel ? w.index : off + w.index, t: w[0].slice(0, 200) });
  return { name: m[2], tag: (m[3] || '').trim(), segs };
}
/* Rattache une ligne de voix lue à la ligne principale ln. col2p : colonne → position dans les paroles */
function vxAttach(ln, r, ctx, col2p) {
  const v = ctx.ref(r.name);
  if (!v) return;
  const segs = r.segs.map(g => ({ p: Math.max(0, col2p(g.col)), t: g.t })).slice(0, 40);
  const e = { v, segs };
  if (r.tag) e.tag = r.tag;
  (ln.vx = ln.vx || []).push(e);
  const mx = segs.length ? Math.max(...segs.map(g => g.p)) : -1;
  if (ln.text.length < mx + 1) ln.text = ln.text.padEnd(mx + 1, ' ');
  if (ln.vx.length > 8) ln.vx.length = 8;
}
/* Fin d'une ligne principale : « &Alto » et « <solo » » ; rend le texte sans eux */
function vxLineSuffix(t, ln, ctx) {
  for (let k = 0; k < 2; k++) {
    let m = t.match(/^(.*\S)\s+<([^<>]{1,30})>$/);
    if (m && !ln.tag) {
      ln.tag = m[2].trim();
      t = m[1];
      continue;
    }
    m = t.match(/^(.*\S)\s+&([^\s:&<>]{1,30})$/);
    if (m && !ln.voice) {
      const v = ctx.ref(m[2]);
      if (v) {
        ln.voice = v;
        t = m[1];
        continue;
      }
    }
    break;
  }
  return t;
}
/* Nom de partie « Refrain &Tous » → {name, voice} */
function vxPartName(nm, ctx) {
  const m = String(nm).match(/^(.*\S)\s+&([^\s:&<>]{1,30})$/);
  if (!m) return { name: nm, voice: '' };
  const v = ctx.ref(m[2]);
  return v ? { name: m[1], voice: v } : { name: nm, voice: '' };
}

/* ---------- écriture au format texte ---------- */
const vxRefName = (s, id) => {
  if (id === VX_ALL) return 'Tous';
  const v = (s.voices || []).find(x => x.id === id);
  return v ? v.name.replace(/\s+/g, '_') : '';
};
const vxDeclText = s =>
  s.voices && s.voices.length ? `{voices: ${s.voices.map(v => `${v.name} ${v.color}`).join(', ')}}` : '';
const vxRefSuffix = (s, id) => {
  const n = id ? vxRefName(s, id) : '';
  return n ? ' &' + n : '';
};
const vxTagSuffix = t => (t ? ` <${t}>` : '');
/* Lignes « &Nom … » d'une ligne principale. col(p) : colonne de la position p dans la ligne écrite */
function vxLinesText(s, ln, col) {
  const out = [];
  for (const e of ln.vx || []) {
    const n = vxRefName(s, e.v);
    if (!n || !e.segs.length) continue;
    const pre = '&' + n + vxTagSuffix(e.tag),
      segs = [...e.segs].sort((a, b) => a.p - b.p),
      c0 = col(segs[0].p),
      abs = c0 >= pre.length + 1;
    let t = abs ? pre : pre + ': ';
    const base = abs ? 0 : t.length;
    segs.forEach((g, i) => {
      let c = base + col(g.p);
      if (i > 0 && c < t.length + 2) c = t.length + 2;
      t = t.padEnd(c, ' ') + g.t;
    });
    out.push(t);
  }
  return out;
}
/* Colonne d'écriture de la position p dans une ligne où les accords ch sont écrits [X] avant leur position */
function vxColOf(ch, lbl) {
  const cs = (ch || []).map(c => ({ p: c.p, w: lbl(c).length + 2 }));
  return p => p + cs.reduce((a, c) => a + (c.p <= p ? c.w : 0), 0);
}

/* ---------- sécurité (normalizeSong) ---------- */
function vxSanVoices(arr) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const v of arr) {
    if (!v || typeof v !== 'object' || out.length >= VX_MAX) continue;
    const id = String(v.id || '');
    const name = String(v.name || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 30);
    if (!/^[\w-]{1,40}$/.test(id) || !name || out.some(x => x.id === id)) continue;
    out.push({
      id,
      name,
      color: /^#[0-9a-f]{6}$/i.test(v.color)
        ? v.color.toLowerCase()
        : VX_COLORS[out.length % VX_COLORS.length]
    });
  }
  return out;
}
const vxOkRef = (voices, v) => v === VX_ALL || voices.some(x => x.id === v);
const vxSanTag = t =>
  typeof t === 'string'
    ? t
        .replace(/[<>\n]/g, '')
        .trim()
        .slice(0, 30)
    : '';
function vxSanPart(p, voices) {
  return voices.length && vxOkRef(voices, p.voice) ? { voice: p.voice } : {};
}
function vxSanLine(l, voices) {
  if (l.k && l.k !== 'l') return {};
  const o = {},
    tag = vxSanTag(l.tag);
  if (tag) o.tag = tag;
  if (!voices.length) return o;
  if (vxOkRef(voices, l.voice)) o.voice = l.voice;
  if (Array.isArray(l.vx)) {
    const vx = l.vx
      .filter(e => e && vxOkRef(voices, e.v) && Array.isArray(e.segs))
      .slice(0, 8)
      .map(e => {
        const x = {
          v: e.v,
          segs: e.segs
            .filter(g => g && typeof g.t === 'string' && g.t.trim() && Number.isFinite(+g.p) && g.p >= 0)
            .slice(0, 40)
            .map(g => ({
              p: Math.min(5000, Math.floor(g.p)),
              t: g.t.replace(/\s+/g, ' ').trim().slice(0, 200)
            }))
        };
        const tg = vxSanTag(e.tag);
        if (tg) x.tag = tg;
        return x;
      })
      .filter(e => e.segs.length);
    if (vx.length) o.vx = vx;
  }
  return o;
}

/* ---------- fusion : les voix des deux côtés sont gardées ---------- */
function vxMerge(song, a, b, r) {
  const all = [
    ...(r && r.meta && r.meta.voices ? r.meta.voices : []),
    ...(a.voices || []),
    ...(b.voices || [])
  ];
  const out = [];
  for (const v of all) if (!out.some(x => x.id === v.id) && out.length < VX_MAX) out.push({ ...v });
  if (out.length) song.voices = out;
  else delete song.voices;
}

/* ---------- édition des paroles : les morceaux de voix suivent le texte, comme les accords ---------- */
function vxRemap(ln, old, neu) {
  if (!ln.vx) return;
  for (const e of ln.vx) e.segs = remap(old, neu, e.segs);
}

/* ---------- rendu ---------- */
const vxShown = () => S.prefs.vx !== '0';
const vxVoice = (s, id) =>
  id === VX_ALL ? { id, name: 'Tous', color: '' } : (s.voices || []).find(v => v.id === id) || null;
function vxChip(s, id, cls = '') {
  const v = vxVoice(s, id);
  if (!v) return '';
  return `<span class="vtag${cls}"${v.color ? ` style="--vc:${esc(v.color)}"` : ''}>${esc(v.name)}</span>`;
}
const vxInd = t => (t ? `<span class="vind">${esc(t)}</span>` : '');
function vxPartChip(s, p) {
  return vxShown() && p.voice ? vxChip(s, p.voice, ' vpart') : '';
}
/* La ligne a-t-elle besoin du rendu multi-voix ? */
function vxNeeded(ln) {
  return vxShown() && ln.k === 'l' && !!((ln.vx && ln.vx.length) || ln.voice || ln.tag);
}
/* Ligne de paroles avec accords au-dessus et lignes de voix en dessous, alignées par position */
function vxUnitsHTML(ln, s, tr, st, en) {
  const t = ln.text,
    rows = (ln.vx || []).filter(e => vxVoice(s, e.v) && e.segs.length),
    nr = rows.length;
  const empty = () => '<i class="vr">&#8203;</i>'.repeat(nr);
  const chordB = c =>
    `${CH.test(c) ? `<b data-c="${esc(showChord(c, s, tr))}">` : '<b class="x">'}${esc(showChord(c, s, tr))}</b>`;
  const cs = [...ln.ch].sort((a, b) => a.p - b.p);
  const firstOf = new Map();
  rows.forEach((e, ri) => firstOf.set(ri, Math.min(...e.segs.map(g => g.p))));
  const anchors = [
    ...new Set([0, ...cs.map(c => c.p), ...rows.flatMap(e => e.segs.map(g => g.p))].filter(p => p >= 0))
  ].sort((a, b) => a - b);
  const lastA = anchors[anchors.length - 1];
  let h = '';
  if (ln.voice) h += `<span class="u"><span>${vxChip(s, ln.voice)}</span>${empty()}</span>`;
  anchors.forEach((a, i) => {
    const end = i + 1 < anchors.length ? anchors[i + 1] : Math.max(a, t.length),
      chunk = t.slice(a, end),
      here = cs.filter(c => c.p === a);
    here
      .slice(0, -1)
      .forEach(c => (h += `<span class="u">${chordB(c.c)}<span>&#8203;</span>${empty()}</span>`));
    const c = here.length ? here[here.length - 1].c : null;
    const vr = rows.map((e, ri) => {
      const g = e.segs.filter(x => x.p === a);
      if (!g.length) return null;
      const v = vxVoice(s, e.v),
        lead = firstOf.get(ri) === a ? `<em class="vn">${esc(v.name)}</em>${vxInd(e.tag)}` : '';
      /* le texte d'une voix ne pousse pas les paroles : il déborde sur la suite de sa rangée, sauf en fin de ligne */
      return `<i class="vr on${a < lastA ? ' fl' : ''}"${v.color ? ` style="--vc:${esc(v.color)}"` : ''}><span class="vt">${lead}${esc(g.map(x => x.t).join(' '))}</span>&#8203;</i>`;
    });
    if (vr.some(Boolean)) {
      h += `<span class="u">${c !== null ? chordB(c) : ''}<span>${chunk ? esc(chunk) : '&#8203;'}</span>${vr.map(x => x || '<i class="vr">&#8203;</i>').join('')}</span>`;
      return;
    }
    if (!chunk && c === null) return;
    const pieces = chunk ? chunk.split(/(?<=\s)(?=\S)/) : [''];
    pieces.forEach((pc, j) => {
      const cc = j === 0 ? c : null;
      h += `<span class="u">${cc !== null ? chordB(cc) : ''}<span>${pc ? esc(pc) : '&#8203;'}</span>${empty()}</span>`;
    });
  });
  if (ln.tag) h += `<span class="u"><span>${vxInd(ln.tag)}</span>${empty()}</span>`;
  return `${st}${h}${en}`;
}
/* Ligne faite seulement de voix secondaires (pas de paroles ni d'accords) */
const vxOnly = ln => !ln.text.trim() && !ln.ch.length && !!(ln.vx && ln.vx.length);
