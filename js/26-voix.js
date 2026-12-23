/* ---------- multi-voix (V1) : voix de la chanson, attributions, lignes de voix superposées ----------
   Modèle :
   - song.voices : [{id, name, color}] (absent quand la chanson n'a pas de voix). L'identifiant est tiré du
     nom (« Alto » → « alto ») : le format texte désigne les voix par leur nom, et une relecture du texte
     (mode Texte de l'éditeur, fusion) retrouve ainsi les mêmes identifiants.
   - part.voice, line.voice : identifiant d'une voix, ou « * » pour Tous.
   - line.vx : [{v, segs: [{p, t}]}] : lignes secondaires sous les paroles ; chaque morceau de texte t
     est placé à la position de caractère p des paroles, exactement comme les accords.
   Format texte (ChordPro adapté) :
   - {voices: Lead #c8487e, Alto, Basse} : liste des voix (couleur facultative) ;
   - ## Refrain &Tous x2 @1:23 : partie attribuée ;
   - [G]Je t'ai cherché par[D]tout &Alto : ligne attribuée ;
   - &Alto     ouh          ouh : ligne secondaire alignée par des espaces sous la ligne principale telle
     qu'elle est écrite (les crochets d'accords comptent) ;
   - &Alto: Je t'ai cherché : même chose, mais les colonnes partent après « : » (pour un texte qui commence
     sous le début de la ligne, là où le nom de la voix prend la place) ;
   Indications (specs 4.1, Q6) : « <solo> » en fin de ligne ou après « &Alto » est encore lu sans erreur, puis
   ignoré ; il n'est plus écrit, et normalizeSong retire line.tag et vx[].tag des anciennes données.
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
  return { name: m[2], segs };
}
/* Rattache une ligne de voix lue à la ligne principale ln. col2p : colonne → position dans les paroles */
function vxAttach(ln, r, ctx, col2p) {
  const v = ctx.ref(r.name);
  if (!v) return;
  const segs = r.segs.map(g => ({ p: Math.max(0, col2p(g.col)), t: g.t })).slice(0, 40);
  const e = { v, segs };
  (ln.vx = ln.vx || []).push(e);
  const mx = segs.length ? Math.max(...segs.map(g => g.p)) : -1;
  if (ln.text.length < mx + 1) ln.text = ln.text.padEnd(mx + 1, ' ');
  if (ln.vx.length > 8) ln.vx.length = 8;
}
/* Fin d'une ligne principale : « &Alto » ; une ancienne indication « <solo> » est lue puis ignorée.
   Rend le texte sans eux */
function vxLineSuffix(t, ln, ctx) {
  let tag = false;
  for (let k = 0; k < 2; k++) {
    let m = t.match(/^(.*\S)\s+<([^<>]{1,30})>$/);
    if (m && !tag) {
      tag = true;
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
/* Lignes « &Nom … » d'une ligne principale. col(p) : colonne de la position p dans la ligne écrite */
function vxLinesText(s, ln, col) {
  const out = [];
  for (const e of ln.vx || []) {
    const n = vxRefName(s, e.v);
    if (!n || !e.segs.length) continue;
    const pre = '&' + n,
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
function vxSanPart(p, voices) {
  const o = voices.length && vxOkRef(voices, p.voice) ? { voice: p.voice } : {};
  // R2 : note de départ d'une partie de paroles ; drapeau « Mélodie chantée » et voix liées d'une partition
  if (p.kind === 'staff') {
    if (typeof p.sung === 'boolean') o.sung = p.sung;
    const sv = {};
    for (const k of ['rh', 'lh'])
      if (p.sv && typeof p.sv[k] === 'string' && voices.some(v => v.id === p.sv[k])) sv[k] = p.sv[k];
    if (sv.rh || sv.lh) o.sv = sv;
  } else if (Number.isInteger(p.n0) && p.n0 >= 21 && p.n0 <= 108) o.n0 = p.n0;
  return o;
}
function vxSanLine(l, voices) {
  if (l.k && l.k !== 'l') return {};
  // les indications (line.tag, vx[].tag) ne sont plus gardées (specs 4.1, Q6)
  const o = {};
  if (!voices.length) return o;
  if (vxOkRef(voices, l.voice)) o.voice = l.voice;
  if (Array.isArray(l.vx)) {
    const vx = l.vx
      .filter(e => e && vxOkRef(voices, e.v) && Array.isArray(e.segs))
      .slice(0, 8)
      .map(e => ({
        v: e.v,
        segs: e.segs
          .filter(g => g && typeof g.t === 'string' && g.t.trim() && Number.isFinite(+g.p) && g.p >= 0)
          .slice(0, 40)
          .map(g => ({
            p: Math.min(5000, Math.floor(g.p)),
            t: g.t.replace(/\s+/g, ' ').trim().slice(0, 200)
          }))
      }))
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
function vxPartChip(s, p) {
  return vxShown() && p.voice ? vxChip(s, p.voice, ' vpart') : '';
}
/* La ligne a-t-elle besoin du rendu multi-voix ? (s : en vue Chanteur, les lignes de ma voix restent même
   quand les voix secondaires sont masquées) */
function vxNeeded(ln, s) {
  if (ln.k !== 'l') return false;
  if (vxShown() && !!((ln.vx && ln.vx.length) || ln.voice)) return true;
  return !!s && !!ln.vx && ln.vx.some(e => vxRole(s, e.v) === 'me');
}
/* une ligne de voix secondaire est-elle affichée ? Ma voix toujours (vue Chanteur) ; les autres selon les
   réglages « Voix secondaires » et « Seulement ma voix » */
function vxRowOn(s, e) {
  const r = vxRole(s, e.v);
  if (r === 'me') return true;
  return vxShown() && !(r === 'ot' && vxOnlyMine());
}
/* Ligne de paroles avec accords au-dessus et lignes de voix en dessous, alignées par position */
function vxUnitsHTML(ln, s, tr, st, en) {
  const t = ln.text,
    rows = (ln.vx || []).filter(e => vxVoice(s, e.v) && e.segs.length && vxRowOn(s, e)),
    nr = rows.length;
  const empty = () => '<i class="vr">&#8203;</i>'.repeat(nr);
  const chordB = c =>
    CH.test(c)
      ? `<b data-c="${esc(showChord(c, s, tr))}">${chordLabel(c, s, tr)}</b>`
      : isNC(c)
        ? `<b class="x nc" data-nc="1">${esc(normNC(c))}</b>`
        : `<b class="x">${chordLabel(c, s, tr)}</b>`;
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
        lead = firstOf.get(ri) === a ? `<em class="vn">${esc(v.name)}</em>` : '';
      /* le texte d'une voix ne pousse pas les paroles : il déborde sur la suite de sa rangée, sauf en fin de ligne */
      const ro = vxRole(s, e.v);
      return `<i class="vr on${a < lastA ? ' fl' : ''}${ro ? ' ' + ro : ''}"${v.color ? ` style="--vc:${esc(v.color)}"` : ''}><span class="vt">${lead}${esc(g.map(x => x.t).join(' '))}</span>&#8203;</i>`;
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
  return `${st}${h}${en}`;
}
/* Ligne faite seulement de voix secondaires (pas de paroles ni d'accords) */
const vxOnly = ln => !ln.text.trim() && !ln.ch.length && !!(ln.vx && ln.vx.length);

/* ---------- éditeur multi-voix (V2) ----------
   - Infos de la chanson : liste des voix (ajouter, renommer, couleur, retirer) ;
   - ⋯ d'une partie : « Voix de la partie » ; ⋯ d'une ligne : « Voix et indication » et « Ligne de voix » ;
   - mode Paroles : sous la ligne, une rangée par voix, en police à chasse fixe alignée sur les paroles :
     toucher une case place des mots à cette position (comme un accord), toucher des mots les modifie,
     les déplace ou les retire ; sur ordinateur, on les glisse (20-editeur-pc.js).
   État : E.vk (saisie en cours {pi, li, ri, si, p, val}), E.vmove (mots à déplacer {pi, li, ri, si}),
   S.vxv (fenêtre d'une voix de la chanson), S.vxr (ligne de voix ouverte {pi, li, ri}). */
const VX_SUG = ['Lead', 'Alto', 'Soprano', 'Ténor', 'Basse', 'Chœurs'];
const VX_WORDS = ['ouh', 'mmm', 'ah', 'oh', 'hey'];
/* les caractères qui ont un sens dans le format texte ne vont pas dans un nom */
const vxCleanName = n =>
  String(n || '')
    .replace(/[:&<>_#,{}[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 30);
const vxDot = c => `<i class="vdot" style="--vc:${esc(c || 'var(--mute)')}"></i>`;

/* --- voix de la chanson --- */
function vxAddVoice(d, name, color) {
  name = vxCleanName(name);
  const vs = d.voices || [];
  if (!name) return { err: 'Donne un nom à la voix' };
  if (vxIsAll(name)) return { err: '« Tous » existe déjà : choisis-le dans la liste' };
  if (vs.some(v => v.name.toLowerCase() === name.toLowerCase())) return { err: 'Cette voix existe déjà' };
  if (vs.length >= VX_MAX) return { err: `${VX_MAX} voix au plus` };
  const base = vxSlug(name);
  let id = base,
    n = 2;
  while (id === VX_ALL || vs.some(v => v.id === id)) id = base.slice(0, 27) + '-' + n++;
  const v = {
    id,
    name,
    color:
      color || VX_COLORS.find(c => !vs.some(x => x.color === c)) || VX_COLORS[vs.length % VX_COLORS.length]
  };
  d.voices = [...vs, v];
  return { v };
}
/* nombre d'endroits où la voix est utilisée (parties, lignes, lignes de voix) */
function vxUses(d, id) {
  let n = 0;
  for (const p of d.parts) {
    if (p.voice === id) n++;
    for (const l of p.lines || []) {
      if (l.voice === id) n++;
      n += (l.vx || []).filter(e => e.v === id).length;
    }
  }
  return n;
}
function vxDropVoice(d, id) {
  d.voices = (d.voices || []).filter(v => v.id !== id);
  const none = !d.voices.length,
    gone = v => v === id || (none && v === VX_ALL);
  for (const p of d.parts) {
    if (gone(p.voice)) delete p.voice;
    for (const l of p.lines || []) {
      if (gone(l.voice)) delete l.voice;
      if (l.vx) {
        l.vx = l.vx.filter(e => !gone(e.v));
        if (!l.vx.length) delete l.vx;
      }
    }
  }
  if (none) delete d.voices;
}
/* avant l'enregistrement : lignes de voix vides et références perdues retirées */
function vxEdClean(d) {
  const vs = d.voices || [];
  if (!vs.length) delete d.voices;
  const ok = v => vs.length && vxOkRef(vs, v);
  for (const p of d.parts) {
    if (p.voice && !ok(p.voice)) delete p.voice;
    for (const l of p.lines || []) {
      if (l.voice && !ok(l.voice)) delete l.voice;
      delete l.tag;
      if (l.vx) {
        l.vx = l.vx.filter(e => ok(e.v) && e.segs && e.segs.length);
        for (const e of l.vx) delete e.tag;
        if (!l.vx.length) delete l.vx;
      }
    }
  }
}

/* --- coupe et fusion de lignes en mode Paroles : les mots suivent, comme les accords --- */
function vxSplit(ln, nl, c, ce) {
  if (!ln.vx) return;
  const keep = [],
    move = [];
  for (const e of ln.vx) {
    const a = e.segs.filter(g => g.p < c),
      b = e.segs.filter(g => g.p >= ce).map(g => ({ ...g, p: g.p - ce }));
    if (a.length || !b.length) keep.push({ ...e, segs: a });
    if (b.length) move.push({ ...e, segs: b });
  }
  ln.vx = keep;
  if (!keep.length) delete ln.vx;
  if (move.length) nl.vx = move;
}
function vxJoin(pv, ln, off) {
  if (!ln.vx) return;
  pv.vx = pv.vx || [];
  for (const e of ln.vx) {
    const segs = e.segs.map(g => ({ ...g, p: g.p + off })),
      same = pv.vx.find(x => x.v === e.v);
    if (same) same.segs = same.segs.concat(segs).slice(0, 40);
    else if (pv.vx.length < 8) pv.vx.push({ ...e, segs });
  }
  if (!pv.voice && ln.voice) pv.voice = ln.voice;
}

/* --- affichage dans l'éditeur --- */
function vxEdMetaHTML(d) {
  const vs = d.voices || [];
  return `<div class="s2 vxmeta"><label class="f">Voix de la chanson</label><div class="vxlist">${vs
    .map(
      v =>
        `<button class="vxch" data-a="vxvedit" data-id="${esc(v.id)}" style="--vc:${esc(v.color)}">${vxDot(v.color)}${esc(v.name)}</button>`
    )
    .join(
      ''
    )}<button class="btn" data-a="vxvnew">${ic('plus')}Voix</button></div><p class="sm" style="margin-top:4px">${vs.length ? 'Touche une voix pour la renommer, changer sa couleur ou la retirer.' : 'Pour une chanson à plusieurs voix (harmonies, chœurs, réponses) : crée les voix par rôle, puis attribue-les avec le ⋯ d’une partie ou d’une ligne.'}</p></div>`;
}
const vxEdName = (d, id) => (vxVoice(d, id) || { name: '' }).name;
function vxEdLineVal(ln) {
  const a = ln.voice ? vxEdName(E.draft, ln.voice) : '';
  return esc(a || 'Aucune');
}
const vxEdPartVal = p => esc((p.voice && vxEdName(E.draft, p.voice)) || 'Aucune');
function vxEdPartChip(p, pi) {
  if (!p.voice || !vxVoice(E.draft, p.voice)) return '';
  return `<button class="evl evp" data-a="vxppage" data-pi="${pi}" aria-label="Voix de la partie">${vxChip(E.draft, p.voice)}</button>`;
}
function vxEdLineChip(l, pi, li) {
  if (!E || !l || l.k !== 'l' || !l.voice || !vxVoice(E.draft, l.voice)) return '';
  return `<button class="evl" data-a="vxlpage" data-pi="${pi}" data-li="${li}" aria-label="Voix de la ligne">${vxChip(E.draft, l.voice)}</button>`;
}
/* rangées des voix sous une ligne de paroles (mode Paroles) : une case par lettre, alignée sur le texte */
function vxEdRows(ln, pi, li) {
  if (ln.k !== 'l' || !ln.vx || !ln.vx.length) return '';
  const d = E.draft,
    K = E.vk,
    M = E.vmove;
  return ln.vx
    .map((e, ri) => {
      const v = vxVoice(d, e.v),
        here = o => o && o.pi === pi && o.li === li && o.ri === ri,
        segs = e.segs.map((g, si) => ({ ...g, si })).sort((a, b) => a.p - b.p);
      let h = '',
        col = 0;
      const blank = c =>
        `<span class="evk${here(K) && K.si < 0 && K.p === c ? ' tg' : ''}" data-p="${c}"> </span>`;
      for (const g of segs) {
        const at = Math.max(g.p, col ? col + 1 : 0);
        while (col < at) h += blank(col++);
        h += `<span class="evs${here(K) && K.si === g.si ? ' tg' : ''}${here(M) && M.si === g.si ? ' mv' : ''}" data-si="${g.si}" data-p="${g.p}">${esc(g.t)}</span>`;
        col += g.t.length;
      }
      const W = Math.max(ln.text.length + 2, col + 2);
      while (col < W) h += blank(col++);
      return `<div class="evx" data-pi="${pi}" data-li="${li}" data-ri="${ri}"${v && v.color ? ` style="--vc:${esc(v.color)}"` : ''}><span class="evr" role="group" aria-label="Voix ${esc(v ? v.name : '')} : touche une case pour placer des mots">${h}</span><button class="evn" data-a="vxrow" data-pi="${pi}" data-li="${li}" data-ri="${ri}">${esc(v ? v.name : '?')}</button></div>`;
    })
    .join('');
}
function vxEdRowsRefresh(ta, ln, pi, li) {
  const lw = ta.parentNode;
  if (!lw) return;
  $$('.evx', lw).forEach(x => x.remove());
  lw.insertAdjacentHTML('beforeend', vxEdRows(ln, pi, li));
}

/* --- placer des mots --- */
function vxPlaceOpen(pi, li, ri, si, p) {
  const ln = lineOf(pi, li),
    e = ln && ln.vx && ln.vx[ri];
  if (!e) return;
  const g = si >= 0 ? e.segs[si] : null;
  E.pk = null;
  E.vk = { pi, li, ri, si, p: g ? g.p : p, val: g ? g.t : '' };
  vxPlaceRender(true);
  rLine(pi, li);
  requestAnimationFrame(() => {
    const tg = $('#ebody .evx .tg') || $(`#ebody .el[data-pi="${pi}"][data-li="${li}"]`),
      card = $('#modal .card');
    if (!tg || !card) return;
    if (wide()) cardNear(tg);
    else {
      const r = tg.getBoundingClientRect(),
        limit = window.innerHeight - card.offsetHeight - 24;
      let dy = 0;
      if (r.bottom > limit) dy = r.bottom - limit;
      if (r.top - dy < edH()) dy = r.top - edH();
      if (Math.abs(dy) > 2) window.scrollBy({ top: dy, behavior: 'smooth' });
    }
    const v = $('#vxv');
    if (v) {
      v.focus();
      v.select();
    }
  });
}
function vxPlaceRender(first) {
  const K = E.vk,
    ln = lineOf(K.pi, K.li),
    e = ln.vx[K.ri],
    v = vxVoice(E.draft, e.v),
    t = ln.text;
  const ctx = `${esc(t.slice(Math.max(0, K.p - 12), K.p))}<mark>${esc(t[K.p] && t[K.p] !== ' ' ? t[K.p] : '␣')}</mark>${esc(t.slice(K.p + 1, K.p + 13))}`;
  // le mot des paroles à cet endroit (pour un écho), puis les sons courants
  let w = '';
  if (t[K.p] && t[K.p] !== ' ') {
    let a = K.p,
      b = K.p;
    while (a > 0 && t[a - 1] !== ' ') a--;
    while (b < t.length && t[b] !== ' ') b++;
    w = t.slice(a, b).replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, '');
  }
  const sug = [...new Set([w, ...VX_WORDS].filter(Boolean))];
  const h = `<div class="pk vxpk"${v && v.color ? ` style="--vc:${esc(v.color)}"` : ''}><div class="pktop"><p class="sm vxpkt">${v ? `${vxDot(v.color)}Voix&nbsp;<b>${esc(v.name)}</b>` : 'Voix'}</p><div class="pkh"><button class="ib" data-a="vxpl" aria-label="Une lettre à gauche">${ic('back')}</button><div class="pctx">${ctx}</div><button class="ib" data-a="vxpr" aria-label="Une lettre à droite">${ic('right')}</button></div>
  <input type="text" id="vxv" value="${esc(K.val)}" placeholder="Mots de la voix : ouh, mmm, écho…" autocomplete="off" spellcheck="false" maxlength="200" aria-label="Mots de la voix"></div>
  <div class="pkc">${sug.map(x => `<button data-a="vxuse" data-t="${esc(x)}">${esc(x)}</button>`).join('')}</div>
  <div class="g3 pkact">${K.si >= 0 ? `<button class="big dan" data-a="vxdel">${ic('trash')}Retirer</button><button class="big" data-a="vxmove">${ic('move')}Déplacer</button>` : `<button class="big" data-a="mclose">Annuler</button><span></span>`}<button class="big acc" data-a="vxok">${ic('check')}Placer</button></div></div>`;
  if (first) modal(h, true);
  else {
    const c = $('#modal .card'),
      st = c.scrollTop;
    c.innerHTML = h;
    c.scrollTop = st;
  }
  const c = $('#modal .card');
  c.classList.add('pkcard');
  c.style.setProperty('--pkh', '50vh');
  $('#vxv').addEventListener('input', ev => (K.val = ev.target.value));
}
/* déplace les mots si de la ligne de voix (pi, li, ri) vers la position p de la ligne de voix (pj, lj, rj) */
function vxSegMove(pi, li, ri, si, pj, lj, rj, p) {
  const src = lineOf(pi, li),
    dst = lineOf(pj, lj),
    es = src && src.vx && src.vx[ri],
    ed = dst && dst.vx && dst.vx[rj],
    g = es && es.segs[si];
  if (!g || !ed || p < 0) return rEditBody();
  if (es === ed && g.p === p) return rEditBody();
  mut(() => {
    es.segs.splice(si, 1);
    ed.segs = ed.segs.filter(x => x.p !== p);
    ed.segs.push({ p, t: g.t });
    ed.segs.sort((a, b) => a.p - b.p);
    if (p >= dst.text.length) dst.text = dst.text.padEnd(p + 1, ' ');
  }, false);
  rLine(pi, li);
  if (pi !== pj || li !== lj) rLine(pj, lj);
}
function vxPlace(t) {
  const K = E.vk;
  if (!K) return;
  t = String(t || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
  if (!t) {
    if (K.si >= 0) return A.vxdel();
    toast('Écris les mots de la voix');
    return;
  }
  mut(() => {
    const ln = lineOf(K.pi, K.li),
      e = ln.vx[K.ri],
      old = K.si >= 0 ? e.segs[K.si] : null;
    if (!old && e.segs.length >= 40) return toast('40 morceaux au plus par ligne de voix');
    e.segs = e.segs.filter(x => x !== old && x.p !== K.p);
    e.segs.push({ p: K.p, t });
    e.segs.sort((a, b) => a.p - b.p);
    if (K.p >= ln.text.length) ln.text = ln.text.padEnd(K.p + 1, ' ');
  }, false);
  const { pi, li } = K;
  closeModal();
  rLine(pi, li);
}

/* --- fenêtres : voix de la chanson, voix d'une partie, d'une ligne, d'une ligne de voix --- */
const vxChips = (a, cur, opts) =>
  `<div class="chips vxchips">${opts
    .map(
      ([v, l, c]) =>
        `<button data-a="${a}" data-v="${esc(v)}" class="${(cur || '') === v ? 'on' : ''}">${c ? vxDot(c) : ''}${esc(l)}</button>`
    )
    .join('')}</div>`;
/* Choix d'une voix en liste verticale (specs 4.1, 4.2), pensé pour 5 à 10 voix ou plus : en haut « Aucune »
   et « Tous », puis une ligne par voix (pastille, nom, coche), et « + Nouvelle voix » en bas. Au-delà de
   8 voix, un champ « Chercher une voix ». Même composant pour la voix d'une ligne, d'une partie, d'une
   ligne de voix et Ma voix (27-vues.js).
   o : {a (action des lignes, data-v = identifiant, '' pour Aucune, '+' pour Nouvelle voix), cur, voices,
   none (libellé de « Aucune », ou rien), all (proposer Tous), add (proposer Nouvelle voix)} */
const VX_PICK_FIND = 8;
function vxPickList(o) {
  const vs = o.voices || [],
    cur = o.cur || '';
  const row = (v, label, dot, cls = '') =>
    `<button class="vplr${cls}${cur === v ? ' on' : ''}" data-a="${o.a}" data-v="${esc(v)}" role="option" aria-selected="${cur === v}">${dot}<span>${esc(label)}</span>${cur === v ? ic('check') : ''}</button>`;
  return `<div class="vpl" role="listbox" aria-label="Voix">${
    vs.length > VX_PICK_FIND
      ? `<input type="search" class="vplq" placeholder="Chercher une voix" aria-label="Chercher une voix" autocomplete="off">`
      : ''
  }${o.none ? row('', o.none, '<i class="vdot vnone"></i>') : ''}${o.all && vs.length ? row(VX_ALL, 'Tous', '<i class="vdot vall"></i>') : ''}${vs
    .map(v => row(v.id, v.name, vxDot(v.color), ' vplv'))
    .join('')}${
    o.add
      ? `<button class="vplr vpladd" data-a="${o.a}" data-v="+">${ic('plus')}<span>Nouvelle voix</span></button>`
      : ''
  }<p class="sm vplno" hidden>Aucune voix de ce nom.</p></div>`;
}
/* recherche dans la liste : les voix dont le nom contient le texte */
document.addEventListener('input', e => {
  const q = e.target;
  if (!q.classList || !q.classList.contains('vplq')) return;
  const k = vxSlug(q.value).replace(/-/g, ' ').trim(),
    box = q.closest('.vpl');
  let n = 0;
  $$('.vplv', box).forEach(b => {
    const on = !k || vxSlug(b.textContent).replace(/-/g, ' ').includes(k);
    b.hidden = !on;
    if (on) n++;
  });
  $('.vplno', box).hidden = n > 0;
});
function vxVoiceModal(id, ret) {
  const d = E.draft,
    v = id ? (d.voices || []).find(x => x.id === id) : null;
  S.vxv = { id: v ? v.id : '', name: v ? v.name : '', color: v ? v.color : '', ret: ret || null };
  vxVoiceRender();
  requestAnimationFrame(() => {
    const i = $('#vxname');
    if (i && wide()) i.focus();
  });
}
function vxVoiceRender() {
  const V = S.vxv,
    d = E.draft,
    vs = d.voices || [],
    col = V.color || VX_COLORS.find(c => !vs.some(x => x.color === c)) || VX_COLORS[0];
  const sug = VX_SUG.filter(n => !vs.some(x => x.name.toLowerCase() === n.toLowerCase()));
  modal(`${mhead(V.id ? 'Voix « ' + esc(V.name) + ' »' : 'Nouvelle voix', 'Voix de la chanson, par rôle')}
  <label class="f" for="vxname">Nom</label><input type="text" id="vxname" value="${esc(V.name)}" maxlength="30" placeholder="Alto, Chœurs, Soprano 1…" autocomplete="off">
  ${!V.id && sug.length ? `<div class="pkc" style="margin-top:8px">${sug.map(n => `<button data-a="vxvsug" data-n="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}
  <label class="f" style="margin-top:12px">Couleur</label><div class="vxcols">${VX_COLORS.map(c => `<button data-a="vxvcol" data-c="${c}" class="${c === col ? 'on' : ''}" style="--vc:${c}" aria-label="Couleur ${c}"></button>`).join('')}</div>
  ${V.id ? `<p class="sm" style="margin:10px 0 0">Utilisée ${vxUses(d, V.id)} fois dans la chanson.</p>` : ''}
  <div class="${V.id ? 'g3' : 'g2'}" style="margin-top:14px">${V.id ? `<button class="big dan" data-a="vxvdel">${ic('trash')}Retirer</button>` : ''}<button class="big" data-a="mclose">Annuler</button><button class="big acc" data-a="vxvok">${ic('check')}${V.id ? 'Valider' : 'Créer'}</button></div>`);
  S.vxv.color = col;
}
/* applique une voix choisie (ou créée) selon l'endroit d'où on vient */
function vxApplyRet(ret, id) {
  if (!ret) return;
  if (ret.k === 'part') E.draft.parts[ret.pi].voice = id;
  else if (ret.k === 'line') {
    const ln = lineOf(ret.pi, ret.li);
    if (ln) ln.voice = id;
  } else if (ret.k === 'row') {
    const ln = lineOf(ret.pi, ret.li);
    if (ln) {
      ln.vx = ln.vx || [];
      if (ln.vx.length >= 8) return toast('8 lignes de voix au plus sous une ligne');
      ln.vx.push({ v: id, segs: [] });
    }
  } else if (ret.k === 'rowv') {
    const e = vxRowOf(ret);
    if (e) e.v = id;
  } else if (ret.k === 'vxa' && E.vxa) {
    E.vxa.v = vxaLast = id;
    E.vxa.gk = -1;
  }
}
const vxRowOf = r => {
  const ln = r && lineOf(r.pi, r.li);
  return ln && ln.vx && ln.vx[r.ri];
};
function vxAfterRet(ret) {
  if (ret && ret.k === 'row') return vxRowAdded(ret.pi, ret.li);
  rEdit();
}
function vxRowAdded(pi, li) {
  closeModal();
  if (E.mode !== 'lyrics') setMode('lyrics');
  rEdit();
  const el = $(`#ebody .el[data-pi="${pi}"][data-li="${li}"]`);
  if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  toast('Touche une case sous les paroles pour placer les mots de la voix');
}
/* fenêtre « Voix de … » : la liste, et un toucher choisit la voix et ferme la fenêtre */
function vxPickModal(title, sub, back, o, foot = '') {
  modal(`${mhead(title, sub, 'mclose', back)}${vxPickList({ voices: E.draft.voices, ...o })}${foot}`);
  requestAnimationFrame(() => {
    const q = $('#modal .vplq');
    if (q && wide()) q.focus();
  });
}
function vxPartPage(pi) {
  const p = E.draft.parts[pi];
  S.pm = pi;
  vxPickModal(
    'Voix de la partie',
    esc(p.name),
    'vxpback',
    { a: 'vxpset', cur: p.voice, none: 'Aucune', all: true, add: true },
    `<p class="sm vplft">Qui chante toute la partie (« Refrain : Tous »). Une ligne peut avoir sa propre voix.</p>`
  );
}
function vxLinePage(pi, li) {
  const ln = lineOf(pi, li);
  S.lm = { pi, li };
  vxPickModal(
    'Voix de la ligne',
    'Ligne ' + (li + 1) + ' · ' + esc(E.draft.parts[pi].name),
    'vxlback',
    { a: 'vxlset', cur: ln.voice, none: 'Aucune', all: true, add: true },
    `<p class="sm vplft">Beaucoup de lignes à attribuer : « Attribuer les voix » dans les outils de l’éditeur. Pour une harmonie ou un écho sous les paroles : « Ligne de voix » dans le menu de la ligne.</p>`
  );
}
function vxRowPage(pi, li, ri) {
  const ln = lineOf(pi, li),
    e = ln.vx[ri];
  S.vxr = { pi, li, ri };
  modal(`${mhead('Ligne de voix', 'Sous la ligne ' + (li + 1) + ' · ' + esc(E.draft.parts[pi].name))}
  ${tiles([
    ri > 0 ? tile('vxrmv', 'up', 'Monter', 'data-w="-1"') : '',
    ri < ln.vx.length - 1 ? tile('vxrmv', 'down', 'Descendre', 'data-w="1"') : '',
    e.segs.length ? tile('vxrclr', 'erase', 'Effacer les mots') : '',
    tile('vxrdel', 'trash', 'Supprimer la ligne de voix', '', 'dan')
  ])}
  <div class="sgrp">${snav('vxrvpage', 'music', 'Voix', esc(vxEdName(E.draft, e.v)))}</div>`);
}
function vxRowVoicePage() {
  const R = S.vxr,
    e = vxRowOf(R);
  if (!e) return closeModal();
  vxPickModal('Voix de la ligne de voix', 'Sous la ligne ' + (R.li + 1), 'vxrback', {
    a: 'vxrset',
    cur: e.v,
    all: true,
    add: true
  });
}
function vxAddPage(pi, li) {
  S.lm = { pi, li };
  if (!(E.draft.voices || []).length) return vxVoiceModal('', { k: 'row', pi, li });
  vxPickModal(
    'Ligne de voix',
    'Sous la ligne ' + (li + 1),
    'vxlback',
    { a: 'vxaddv', all: true, add: true },
    `<p class="sm vplft">Choisis la voix qui chante sous ces paroles ; tu placeras ensuite ses mots lettre par lettre, comme les accords.</p>`
  );
}

Object.assign(A, {
  vxvnew: () => vxVoiceModal('', null),
  vxvedit: b => vxVoiceModal(b.dataset.id, null),
  vxvsug: b => {
    S.vxv.name = b.dataset.n;
    const i = $('#vxname');
    if (i) i.value = b.dataset.n;
    A.vxvok();
  },
  vxvcol: b => {
    S.vxv.color = b.dataset.c;
    $$('.vxcols button').forEach(x => x.classList.toggle('on', x === b));
  },
  vxvok: () => {
    const V = S.vxv,
      d = E.draft,
      i = $('#vxname'),
      name = vxCleanName(i ? i.value : V.name);
    if (V.id) {
      const v = (d.voices || []).find(x => x.id === V.id);
      if (!v) return closeModal();
      if (!name) return toast('Donne un nom à la voix');
      if (vxIsAll(name)) return toast('« Tous » est réservé');
      if ((d.voices || []).some(x => x !== v && x.name.toLowerCase() === name.toLowerCase()))
        return toast('Cette voix existe déjà');
      mut(() => {
        v.name = name;
        v.color = V.color || v.color;
      }, false);
      closeModal();
      return rEdit();
    }
    const probe = vxAddVoice(clone({ voices: d.voices || [] }), name, V.color);
    if (probe.err) return toast(probe.err);
    let id = '';
    mut(() => {
      id = vxAddVoice(d, name, V.color).v.id;
      vxApplyRet(V.ret, id);
    }, false);
    closeModal();
    vxAfterRet(V.ret);
  },
  vxvdel: () => {
    const V = S.vxv,
      n = vxUses(E.draft, V.id);
    ask(
      `Retirer la voix « ${V.name} » ?${n ? ` Ses attributions et ses lignes de voix (${n}) seront retirées aussi.` : ''} C’est annulable.`,
      'Retirer',
      () => {
        mut(() => vxDropVoice(E.draft, V.id), false);
        if (E.vxa && E.vxa.v === V.id) E.vxa.v = vxaFirst();
        rEdit();
      }
    );
  },
  vxppage: b => vxPartPage(b.dataset.pi != null ? +b.dataset.pi : S.pm),
  vxpback: () => pmenu(S.pm),
  vxpset: b => {
    const pi = S.pm,
      v = b.dataset.v;
    if (v === '+') return vxVoiceModal('', { k: 'part', pi });
    closeModal();
    mut(() => {
      const p = E.draft.parts[pi];
      if (v) p.voice = v;
      else delete p.voice;
    });
  },
  vxlpage: b => {
    const pi = b.dataset.pi != null ? +b.dataset.pi : S.lm.pi,
      li = b.dataset.li != null ? +b.dataset.li : S.lm.li;
    vxLinePage(pi, li);
  },
  vxlback: () => lmenu(S.lm.pi, S.lm.li),
  vxlset: b => {
    const { pi, li } = S.lm,
      v = b.dataset.v;
    if (v === '+') return vxVoiceModal('', { k: 'line', pi, li });
    closeModal();
    mut(() => {
      const ln = lineOf(pi, li);
      if (v) ln.voice = v;
      else delete ln.voice;
    }, false);
    rLine(pi, li);
  },
  vxadd: () => {
    const { pi, li } = S.lm;
    vxAddPage(pi, li);
  },
  vxaddv: b => {
    const { pi, li } = S.lm,
      v = b.dataset.v;
    if (v === '+') return vxVoiceModal('', { k: 'row', pi, li });
    mut(() => vxApplyRet({ k: 'row', pi, li }, v), false);
    vxRowAdded(pi, li);
  },
  vxrow: b => vxRowPage(+b.dataset.pi, +b.dataset.li, +b.dataset.ri),
  vxrvpage: () => vxRowVoicePage(),
  vxrback: () => vxRowPage(S.vxr.pi, S.vxr.li, S.vxr.ri),
  vxrset: b => {
    const R = S.vxr,
      v = b.dataset.v;
    if (v === '+') return vxVoiceModal('', { k: 'rowv', ...R });
    closeModal();
    mut(() => {
      const e = vxRowOf(R);
      if (e) e.v = v;
    }, false);
    rLine(R.pi, R.li);
  },
  vxrmv: b => {
    const R = S.vxr,
      ln = lineOf(R.pi, R.li),
      j = R.ri + +b.dataset.w;
    if (!ln || j < 0 || j >= ln.vx.length) return;
    mut(() => ([ln.vx[R.ri], ln.vx[j]] = [ln.vx[j], ln.vx[R.ri]]), false);
    rLine(R.pi, R.li);
    vxRowPage(R.pi, R.li, j);
  },
  vxrclr: () => {
    const R = S.vxr;
    mut(() => {
      const e = vxRowOf(R);
      if (e) e.segs = [];
    }, false);
    closeModal();
    rLine(R.pi, R.li);
  },
  vxrdel: () => {
    const R = S.vxr;
    closeModal();
    mut(() => {
      const ln = lineOf(R.pi, R.li);
      ln.vx.splice(R.ri, 1);
      if (!ln.vx.length) delete ln.vx;
    }, false);
    rLine(R.pi, R.li);
    toast('Ligne de voix supprimée (annulable)');
  },
  vxpl: () => {
    const K = E.vk;
    if (K.p > 0) K.p--;
    vxPlaceRender(false);
    rLine(K.pi, K.li);
    if (wide()) cardNear($('#ebody .evx .tg'));
  },
  vxpr: () => {
    const K = E.vk,
      ln = lineOf(K.pi, K.li);
    if (K.p < Math.max(ln.text.length, 0) + 40) K.p++;
    vxPlaceRender(false);
    rLine(K.pi, K.li);
    if (wide()) cardNear($('#ebody .evx .tg'));
  },
  vxuse: b => vxPlace(b.dataset.t),
  vxok: () => vxPlace($('#vxv') ? $('#vxv').value : E.vk && E.vk.val),
  vxdel: () => {
    const K = E.vk;
    mut(() => {
      lineOf(K.pi, K.li).vx[K.ri].segs.splice(K.si, 1);
    }, false);
    closeModal();
    rLine(K.pi, K.li);
  },
  vxmove: () => {
    const K = E.vk;
    E.vmove = { pi: K.pi, li: K.li, ri: K.ri, si: K.si };
    closeModal();
    rEditBody();
  },
  vxmvcancel: () => {
    E.vmove = null;
    rEditBody();
  }
});

/* la fenêtre fermée : plus de case visée */
{
  const close0 = closeModal;
  closeModal = function (...a) {
    const K = E && E.vk;
    close0.apply(this, a);
    if (E) E.vk = null;
    if (K && S.view === 'edit' && E && E.mode === 'lyrics')
      $$('#ebody .evx .tg').forEach(x => x.classList.remove('tg'));
  };
}
/* toucher une case ou des mots d'une ligne de voix */
document.addEventListener('click', e => {
  if (S.view !== 'edit' || !E || E.mode !== 'lyrics') return;
  const c = e.target.closest('#ebody .evk, #ebody .evs');
  if (!c) return;
  if (Date.now() - vxDragT < 400) return;
  const row = c.closest('.evx'),
    pi = +row.dataset.pi,
    li = +row.dataset.li,
    ri = +row.dataset.ri,
    seg = c.classList.contains('evs');
  let p = +c.dataset.p;
  if (E.vmove) {
    const M = E.vmove;
    E.vmove = null;
    if (seg) {
      // sur d'autres mots : la lettre touchée
      const r = c.getBoundingClientRect(),
        w = r.width / Math.max(1, c.textContent.length);
      p += Math.max(0, Math.floor((e.clientX - r.left) / w));
    }
    vxSegMove(M.pi, M.li, M.ri, M.si, pi, li, ri, p);
    rEditBody();
    return;
  }
  vxPlaceOpen(pi, li, ri, seg ? +c.dataset.si : -1, p);
});
document.addEventListener('keydown', e => {
  const id = e.target.id;
  if (id === 'vxname' && e.key === 'Enter') {
    e.preventDefault();
    A.vxvok();
  } else if (id === 'vxv' && E && E.vk) {
    if (e.key === 'Enter') {
      e.preventDefault();
      A.vxok();
    } else if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      E.vk.val = e.target.value;
      A[e.key === 'ArrowLeft' ? 'vxpl' : 'vxpr']();
      setTimeout(() => {
        const v = $('#vxv');
        if (v) {
          v.focus();
          v.setSelectionRange(v.value.length, v.value.length);
        }
      }, 0);
    }
  }
});
/* ---------- mode « Attribuer les voix » (V3, specs 4.1, 4.1) ----------
   Dans l'éditeur, modes Accords et Paroles : une barre de pastilles (une par voix, puis Tous, Effacer et
   Nouvelle voix), en bas sur téléphone (à la place de la barre du plan), en haut du volet sur grand écran.
   Toucher une ligne de paroles lui donne la voix choisie (line.voice), la retoucher avec la même voix la
   retire ; toucher l'en-tête d'une partie attribue la partie (part.voice). Maj+clic : toutes les lignes
   depuis le dernier toucher. Touches 1 à 9 : choisir une voix. Les autres commandes de l'éditeur sont
   désactivées. Chaque toucher est une étape d'annulation, regroupée avec la précédente si elles se suivent
   de moins d'une seconde sur la même voix. Sortie : Terminé, Échap ou retour.
   État : E.vxa = {v (voix choisie : identifiant, « * » Tous, VXA_CLR Effacer, null rien), last ({pi, li} du
   dernier toucher), gs (haut de la pile d'annulation après le dernier toucher), gv, gt (pour regrouper)}.
   vxaLast : dernière voix choisie, reprise à la prochaine ouverture. */
ICONS.brush = 'M14 4.5l5.5 5.5L11 18.5 5.5 13zM5.5 13C3 13 2.5 15 2.5 17c0 1.5-.5 2.5-1 3 3 .5 6.5 0 7.8-1.8';
const VXA_CLR = '-';
let vxaLast = '';
function vxaFirst() {
  const vs = (E && E.draft.voices) || [];
  if (vs.some(v => v.id === vxaLast)) return vxaLast;
  return vs.length ? vs[0].id : null;
}
function vxaOpen() {
  if (!E || E.mode === 'text') return;
  closeModal();
  const ae = document.activeElement;
  if (ae && ae !== document.body && ae.blur) ae.blur();
  E.pk = null;
  E.moving = null;
  E.vmove = null;
  E.vxa = { v: vxaFirst(), last: null, gs: null, gv: null, gt: 0 };
  rEdit();
  // sans voix : on commence par en créer une, avec les suggestions (Lead, Alto…)
  if (!(E.draft.voices || []).length) vxVoiceModal('', { k: 'vxa' });
}
function vxaClose() {
  if (!E || !E.vxa) return;
  E.vxa = null;
  rEdit();
}
function vxaPick(v) {
  if (!E || !E.vxa) return;
  E.vxa.v = v;
  if (v !== VXA_CLR && v !== VX_ALL) vxaLast = v;
  vxaBarRefresh();
}
/* une étape d'annulation par toucher, regroupée si même voix et moins d'une seconde */
function vxaStep(fn) {
  const X = E.vxa,
    now = Date.now(),
    top = () => E.undo[E.undo.length - 1],
    grp = X.gs !== null && X.gs === top() && X.gv === X.v && now - X.gt < 1000,
    before = JSON.stringify(E.draft);
  fn();
  if (JSON.stringify(E.draft) === before) return false;
  if (!grp) {
    E.undo.push(before);
    if (E.undo.length > 200) E.undo.shift();
  }
  E.redo = [];
  E.dirty = true;
  X.gs = top();
  X.gv = X.v;
  X.gt = now;
  updUndo();
  edRailRefresh();
  return true;
}
const vxaOk = (pi, li) => {
  const p = E.draft.parts[pi],
    ln = p && p.kind !== 'staff' && p.lines[li];
  return !!ln && ln.k === 'l';
};
/* lignes de paroles de a à b (dans l'ordre de la chanson, bornes comprises) */
function vxaBetween(a, b) {
  if (a.pi > b.pi || (a.pi === b.pi && a.li > b.li)) [a, b] = [b, a];
  const out = [];
  for (let pi = a.pi; pi <= b.pi; pi++) {
    const p = E.draft.parts[pi];
    if (!p || p.kind === 'staff' || FOLD.has(p.id)) continue;
    const l0 = pi === a.pi ? a.li : 0,
      l1 = pi === b.pi ? b.li : p.lines.length - 1;
    for (let li = l0; li <= l1; li++) if (vxaOk(pi, li)) out.push([pi, li]);
  }
  return out;
}
function vxaLine(pi, li, range) {
  const X = E.vxa,
    v = X.v;
  if (!vxaOk(pi, li)) return;
  if (v == null) return toast('Crée d’abord une voix : « Nouvelle voix »');
  const set = (ln, val) => {
    if (val) ln.voice = val;
    else delete ln.voice;
  };
  if (range && X.last && vxaOk(X.last.pi, X.last.li)) {
    const all = vxaBetween(X.last, { pi, li });
    vxaStep(() => all.forEach(([a, b]) => set(lineOf(a, b), v === VXA_CLR ? '' : v)));
    rEditBody();
  } else {
    const ln = lineOf(pi, li);
    vxaStep(() => set(ln, v === VXA_CLR || ln.voice === v ? '' : v));
    rLine(pi, li);
  }
  X.last = { pi, li };
}
function vxaPart(pi) {
  const X = E.vxa,
    v = X.v,
    p = E.draft.parts[pi];
  if (!p || p.kind === 'staff') return;
  if (v == null) return toast('Crée d’abord une voix : « Nouvelle voix »');
  vxaStep(() => {
    if (v === VXA_CLR || p.voice === v) delete p.voice;
    else p.voice = v;
  });
  rEditBody();
}

/* --- la barre de voix --- */
function vxaChipsHTML() {
  const vs = E.draft.voices || [],
    c = E.vxa.v,
    kb = wide();
  const b = (v, label, dot, k, col) =>
    `<button class="vxap${c === v ? ' on' : ''}" data-a="vxapick" data-v="${esc(v)}" aria-pressed="${c === v}"${col ? ` style="--vc:${esc(col)}"` : ''}${k ? ` title="Touche ${k}"` : ''}>${dot}<span>${esc(label)}</span>${k && kb ? `<kbd>${k}</kbd>` : ''}</button>`;
  return `<div class="vxas" role="toolbar" aria-label="Voix à attribuer">${vs
    .map((v, i) => b(v.id, v.name, vxDot(v.color), i < 9 ? i + 1 : 0, v.color))
    .join(
      ''
    )}${vs.length ? b(VX_ALL, 'Tous', '<i class="vdot vall"></i>') : ''}${b(VXA_CLR, 'Effacer', ic('erase'))}<button class="vxap vxanew" data-a="vxanew">${ic('plus')}<span>Nouvelle voix</span></button></div>`;
}
const vxaHint = () =>
  `Touche une ligne pour lui donner la voix choisie, retouche-la pour l’enlever ; touche le titre d’une partie pour toute la partie.${wide() ? ' Maj+clic : toutes les lignes depuis la dernière. Touches 1 à 9 : choisir une voix. Échap : terminer.' : ''}`;
function vxaBarRefresh() {
  if (edRailOn()) edRailRefresh();
  else rDock();
}
/* téléphone, tablette en portrait, volet masqué : la barre prend la place de la barre du plan */
{
  const dock0 = rDock;
  rDock = function (s) {
    if (!(S.view === 'edit' && E && E.vxa) || edRailOn()) return dock0(s);
    const d = $('#dock');
    d.hidden = false;
    document.body.classList.add('dk');
    const sc = $('#dock .vxas'),
      x = sc ? sc.scrollLeft : 0;
    d.innerHTML = `<div class="vxabar">${vxaChipsHTML()}<button class="btn acc vxadone" data-a="vxadone">${ic('check')}Terminé</button></div>`;
    if (x) $('#dock .vxas').scrollLeft = x;
  };
}
/* grand écran, volet ouvert : la barre en haut du volet */
{
  const rail0 = rEdRail;
  rEdRail = function () {
    rail0();
    if (!E || !E.vxa) return;
    $('#rail').insertAdjacentHTML(
      'afterbegin',
      `<div class="vxarl"><p class="msec">Attribuer les voix</p>${vxaChipsHTML()}<p class="sm">${vxaHint()}</p><button class="btn acc" data-a="vxadone">${ic('check')}Terminé</button></div>`
    );
  };
}
/* l'éditeur dessiné : barre de couleur sur chaque ligne, commandes désactivées */
function vxaDecorate() {
  const ve = $('#v-edit'),
    on = !!(S.view === 'edit' && E && E.vxa && E.mode !== 'text');
  if (!ve) return;
  ve.classList.toggle('vxa', on);
  if (!on) return;
  const h = $('#ehint');
  if (h) {
    h.hidden = false;
    h.textContent = vxaHint();
  }
  const d = E.draft,
    col = id => (id === VX_ALL ? 'var(--ink)' : (vxVoice(d, id) || {}).color || '');
  $$('#ebody .el[data-li]').forEach(el => {
    const pi = +el.dataset.pi,
      li = +el.dataset.li,
      ok = vxaOk(pi, li);
    el.classList.toggle('vxal', ok);
    el.classList.toggle('vxaoff', !ok);
    if (!ok) return;
    const ln = lineOf(pi, li),
      p = d.parts[pi],
      v = ln.voice || p.voice || '',
      c = v ? col(v) : '';
    el.classList.toggle('vxain', !ln.voice && !!p.voice);
    if (c) el.style.setProperty('--vc', c);
    else el.style.removeProperty('--vc');
  });
  $$('#ebody .ep').forEach(ep => {
    const p = d.parts[+ep.dataset.pi],
      hd = $('.eph', ep);
    if (!p || !hd) return;
    hd.classList.toggle('vxah', p.kind !== 'staff');
    const c = p.voice ? col(p.voice) : '';
    if (c) hd.style.setProperty('--vc', c);
    else hd.style.removeProperty('--vc');
  });
}
{
  const body0 = rEditBody0,
    line0 = rLine,
    mode0 = setMode;
  rEditBody0 = function (...a) {
    body0.apply(this, a);
    vxaDecorate();
  };
  rLine = function (...a) {
    line0.apply(this, a);
    vxaDecorate();
  };
  // le mode Texte n'a pas de lignes à toucher : on quitte l'attribution
  setMode = function (m) {
    if (m === 'text' && E && E.vxa) E.vxa = null;
    return mode0(m);
  };
}
/* toucher une ligne ou l'en-tête d'une partie (avant les autres gestionnaires de l'éditeur) */
document.addEventListener(
  'click',
  e => {
    if (S.view !== 'edit' || !E || !E.vxa || E.mode === 'text') return;
    const t = e.target;
    if (!(t instanceof Element) || !t.closest('#ebody') || !$('#modal').hidden) return;
    if (t.closest('[data-a=fold]')) return; // replier et déplier restent possibles
    e.preventDefault();
    e.stopPropagation();
    const el = t.closest('.el[data-li]'),
      ph = t.closest('.eph, .evp');
    if (el) vxaLine(+el.dataset.pi, +el.dataset.li, e.shiftKey);
    else if (ph) vxaPart(+ph.closest('.ep').dataset.pi);
  },
  true
);
document.addEventListener(
  'keydown',
  e => {
    if (S.view !== 'edit' || !E || !E.vxa || !$('#modal').hidden) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || editable(e.target)) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      vxaClose();
    } else if (/^[1-9]$/.test(e.key)) {
      const v = (E.draft.voices || [])[+e.key - 1];
      if (!v) return;
      e.preventDefault();
      vxaPick(v.id);
    }
  },
  true
);
Object.assign(A, {
  vxaopen: () => (E && E.vxa ? vxaClose() : vxaOpen()),
  vxadone: () => vxaClose(),
  vxapick: b => vxaPick(b.dataset.v),
  vxanew: () => vxVoiceModal('', { k: 'vxa' }),
  // téléphone, tablette sans volet : menu ⋯ de l'éditeur
  edmore: () =>
    modal(
      `${mhead('Outils de l’éditeur', '')}${tiles([
        E.mode !== 'text'
          ? tile('vxaopen', 'brush', E.vxa ? 'Terminer l’attribution' : 'Attribuer les voix')
          : '',
        E.mode !== 'text' ? tile('fsopen', 'search', 'Rechercher, remplacer') : '',
        E.vt ? tile('edvt', 'x', 'Fermer la vidéo') : tile('edvt', 'video', 'Ouvrir la vidéo')
      ])}${E.mode === 'text' ? '<p class="sm" style="margin:10px 0 0">Attribuer les voix : en mode Accords ou Paroles.</p>' : ''}`
    ),
  // la vidéo de la chanson sous l'éditeur, dans n'importe quel mode (js/12-partitions.js)
  edvt: () => {
    closeModal();
    if (E.vt) closeTimer();
    else openTimer();
  }
});
