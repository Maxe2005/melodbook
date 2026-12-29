/* ---------- modèle ---------- */
const PT = {
  intro: ['Intro', '#7c6cf0'],
  couplet: ['Couplet', '#2f9a72'],
  pre: ['Pré-refrain', '#2b86c4'],
  refrain: ['Refrain', '#e0822b'],
  pont: ['Pont', '#c8487e'],
  solo: ['Solo', '#a8841c'],
  outro: ['Outro', '#7a7f8a'],
  autre: ['Partie', '#7a7f8a']
};
/* couleur d'une partie : celle choisie dans Plus › Apparence (nuancier PC_SET), sinon celle du type */
const pcol = p => {
  const t = PT[p.type] ? p.type : 'autre',
    c = S.prefs.pc && PC_SET.find(x => x[0] === S.prefs.pc[t]);
  return c ? c[2] : PT[t][1];
};
const newLine = (text = '', ch = [], k = 'l') => ({ id: 'l' + gid(), k, text, ch, note: '' });
const newPart = (name, type = 'autre') => ({ id: 'p' + gid(), name, type, t: null, lines: [] });
function guessType(n) {
  n = norm(n);
  if (/pre.?(chorus|refrain)/.test(n)) return 'pre';
  if (/intro/.test(n)) return 'intro';
  if (/verse|couplet/.test(n)) return 'couplet';
  if (/chorus|refrain/.test(n)) return 'refrain';
  if (/bridge|pont/.test(n)) return 'pont';
  if (/solo|instru|interlude|riff|break/.test(n)) return 'solo';
  if (/outro|fin\b|end|coda/.test(n)) return 'outro';
  return 'autre';
}
/* Répétitions écrites en fin de ligne : x3, ×3, x 3, 3x, 3×, 3 x, avec ou sans parenthèses.
   splitRep(t) → { t : texte sans la répétition, n : nombre (0 si aucune) } ; REP_ALONE : répétition seule sur sa ligne */
const REP_END =
  /^(.*\S)\s+\(\s*(?:[x×]\s?(\d{1,2})|(\d{1,2})\s?[x×])\s*\)$|^(.*\S)\s+(?:[x×]\s?(\d{1,2})|(\d{1,2})\s?[x×])$/i;
const REP_ALONE = /^\s*\(?\s*(?:[x×]\s?(\d{1,2})|(\d{1,2})\s?[x×])\s*\)?\s*$/i;
function splitRep(t) {
  const bis = String(t).match(/^(.*\S)\s+\(\s*bis\s*\)\s*$/i); // « (bis) » : La Boîte à chansons
  if (bis) return { t: bis[1], n: 2 };
  const m = String(t).match(REP_END);
  if (!m) return { t, n: 0 };
  return { t: m[1] || m[4], n: +(m[2] || m[3] || m[5] || m[6]) };
}
const repAlone = t => {
  const m = String(t).match(REP_ALONE);
  return m ? +(m[1] || m[2]) : 0;
};
/* En-tête de partie « [Nom] (précisions) » : nom, type, répétition, changement de tonalité, remarque */
const PLAIN_HEAD =
  /^(?:(?:pre|post)[- ]?(?:chorus|refrain)|(?:final|last|end)\s+(?:chorus|refrain)|verse|couplet|chorus|refrain|intro(?:duction)?|bridge|pont|solo|instrumental|interlude|outro|ending|coda|riff|break)(?:\s*\d{1,2})?(?:\s*[-–]\s*[\wà-ÿ' ]{1,20})?\s*:\s*$/i;
/* Nom de partie seul sur sa ligne, sans « : » (Chordie : « Verse 1 », « Chorus ») */
const BARE_HEAD =
  /^(?:verse|couplet|chorus|refrain|bridge|pont|intro(?:duction)?|outro|solo|(?:pre|pr[ée])[- ]?(?:chorus|refrain))(?:\s*\d{1,2})?$/i;
/* Ligne de définition d'accord de type UG : « Dm:  xx0231 » */
const CHORD_DEF = /^[A-G][#b♯♭]?[\w#+\/()-]{0,8}:\s+[xX\d]{6}(?:\s.*)?$/;
function secHead(tr) {
  tr = String(tr).trim();
  if (PLAIN_HEAD.test(tr) || BARE_HEAD.test(tr)) tr = '[' + tr.replace(/\s*:\s*$/, '') + ']';
  const m = tr.match(/^\[([^\]\[]{1,40})\]\s*(.*)$/);
  if (!m) return null;
  const nm = m[1].trim();
  if (CH.test(nm) || !/[a-zà-ÿ]{2}/i.test(nm)) return null;
  let rest = m[2].trim();
  if (rest && (/\[/.test(rest) || rest.length > 120)) return null;
  if (
    rest &&
    !/^\(.*\)$/.test(rest) &&
    !/^[-–:]/.test(rest) &&
    !/^(?:x|×)\s*\d|^\d{1,2}\s*(?:x|×|fois)|repeat|r[ée]p[eé]t/i.test(rest)
  )
    return null;
  rest = rest
    .replace(/^[-–:]\s*/, '')
    .replace(/^\((.*)\)$/, '$1')
    .trim();
  let rp = 0,
    mod = '';
  rest = rest.replace(
    /\b(?:repeat|r[ée]p[eé]ter?)?\s*(?:x|×)\s*(\d{1,2})\b|\b(\d{1,2})\s*(?:x|×|fois|times)(?![a-z])/gi,
    (s, a, b) => {
      rp = +(a || b);
      return '';
    }
  );
  rest = rest.replace(
    /\b(?:key\s*change\s*(?:to)?|modulat\w*\s*(?:en|to|vers|in)?|change(?:ment)?\s*de\s*tonalit[ée]\s*(?:en|vers|:)?|new\s*key\s*:?|nouvelle\s*tonalit[ée]\s*:?)\s*([A-G][#b♯♭]?m?)(?![\w#])/i,
    (s, k) => {
      mod = k.replace('♯', '#').replace('♭', 'b');
      return '';
    }
  );
  rest = rest
    .replace(/[;,]\s*[;,]/g, ';')
    .replace(/^[\s;,.\-–()]+|[\s;,.\-–()]+$/g, '')
    .trim();
  const base = nm.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ');
  return { name: frName(base), type: guessType(base), rep: rp, mod, note: rest.slice(0, 120) };
}
function headPart(h) {
  const p = newPart(h.name, h.type);
  if (h.rep > 1) p.rep = Math.min(99, h.rep);
  if (h.mod) p.mod = h.mod;
  if (h.note) p.lines.push(newLine(h.note, [], 'cmt'));
  return p;
}
/* À l'import : une ligne qui ne contient que des accords devient une grille (un accord par mesure) */
function chordOnlyToBars(parts) {
  for (const p of parts) {
    if (p.kind === 'staff') continue;
    for (const l of p.lines) {
      if (l.k !== 'l' || !l.ch.length || l.text.trim()) continue;
      const n = l.ch.filter(c => CH.test(c.c)).length;
      if (n >= 2 || (n === 1 && ['intro', 'solo', 'outro'].includes(p.type))) lineToBarsLine(l, 4);
    }
  }
  return parts;
}
function frName(n) {
  return String(n)
    .trim()
    .replace(/^(end|final|last)\s*(chorus|refrain)/i, 'Refrain final')
    .replace(/^post\s*chorus/i, 'Post-refrain')
    .replace(/^interlude/i, 'Interlude')
    .replace(/^outro/i, 'Outro')
    .replace(/^intro/i, 'Intro')
    .replace(/^pre[- ]?chorus/i, 'Pré-refrain')
    .replace(/^verse/i, 'Couplet')
    .replace(/^chorus/i, 'Refrain')
    .replace(/^bridge/i, 'Pont')
    .replace(/^instrumental/i, 'Instrumental')
    .replace(/^ending/i, 'Fin')
    .slice(0, 40);
}
const fmtT = t => (t == null ? '' : Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'));
const parseT = v => {
  v = String(v || '').trim();
  if (!v) return null;
  let m = v.match(/^(\d+):(\d{1,2})$/);
  if (m) return +m[1] * 60 + +m[2];
  m = v.match(/^(\d+)$/);
  if (m) return +m[1];
  m = v.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (m && (m[1] || m[2] || m[3])) return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0);
  return NaN;
};
/* minutage par ligne (paroles synchronisées, js/41-paroles-synchro.js) : tm = début de chaque passage de la ligne
   dans la vidéo, en secondes au centième (null : passage sans minutage). Format texte : « … @0:17.84,1:42.10 » */
const tmR = v => Math.round(v * 100) / 100;
function tmSan(v) {
  if (!Array.isArray(v)) return null;
  const a = v.slice(0, 400).map(x => (typeof x === 'number' && isFinite(x) && x >= 0 && x < 36000 ? tmR(x) : null));
  while (a.length && a[a.length - 1] == null) a.pop();
  return a.length ? a : null;
}
const fmtTc = t => {
  const c = Math.round(t * 100);
  return Math.floor(c / 6000) + ':' + String(Math.floor(c / 100) % 60).padStart(2, '0') + '.' + String(c % 100).padStart(2, '0');
};
const TM_ONE = '(?:\\d{1,3}:\\d{2}(?:\\.\\d{1,2})?|-)';
const WD_ONE = '(?:\\d{1,2}(?:\\.\\d{1,2})?|-)';
const TM_RE = new RegExp('\\s+@(' + TM_ONE + '(?:,' + TM_ONE + ')*)(?:\\s+~(' + WD_ONE + '(?:,' + WD_ONE + ')*))?$');
/* mot à mot (étape 3) : wd = début de chaque mot de la ligne (mots séparés par des espaces), en secondes depuis le
   début de la ligne (null : mot sans minutage). Écrit après le minutage : « @0:17.84 ~0,0.31,0.62 ». Gardé
   seulement s'il a autant de valeurs que la ligne a de mots (une ligne réécrite le perd). */
const wdCount = t => (String(t || '').match(/\S+/g) || []).length;
function wdSan(v, text) {
  if (!Array.isArray(v) || !v.length || v.length !== wdCount(text) || v.length > 200) return null;
  const a = v.map(x => (typeof x === 'number' && isFinite(x) && x >= 0 && x < 60 ? tmR(x) : null));
  return a.some(x => x != null) ? a : null;
}
const tmOut = (a, wd) =>
  (a && a.length ? ' @' + a.map(x => (x == null ? '-' : fmtTc(x))).join(',') : '') +
  (a && a.length && wd ? ' ~' + wd.map(x => (x == null ? '-' : String(x))).join(',') : '');
const tmIn = v =>
  tmSan(
    String(v)
      .split(',')
      .map(x => {
        const m = x.match(/^(\d+):(\d{2}(?:\.\d{1,2})?)$/);
        return m ? +m[1] * 60 + parseFloat(m[2]) : null;
      })
  );
/* retire le minutage de la fin d'une ligne de texte : { s: ligne sans minutage, tm } */
function tmStrip(l) {
  const m = String(l).match(TM_RE);
  return m
    ? { s: l.slice(0, m.index), tm: tmIn(m[1]), wd: m[2] ? m[2].split(',').map(x => (x === '-' ? null : +x)) : null }
    : { s: l, tm: null, wd: null };
}
function ytId(u) {
  u = String(u || '').trim();
  if (!u) return '';
  let m = u.match(
    /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|music\.youtube\.com\/watch\?(?:.*&)?v=)([\w-]{11})/
  );
  if (m) return m[1];
  if (/^[\w-]{11}$/.test(u)) return u;
  return '';
}
function ytStart(u) {
  const m = String(u || '').match(/[?&]t=(\d+)/);
  return m ? +m[1] : 0;
}
function emptySong() {
  const now = Date.now();
  return {
    id: 's' + gid(),
    title: '',
    artist: '',
    capo: 0,
    bpm: 0,
    sig: 4,
    key: '',
    yt: '',
    src: '',
    notes: '',
    fav: false,
    shift: 0,
    fl: false,
    fl0: false,
    parts: [],
    created: now,
    updated: now,
    opened: 0
  };
}
function tidy(s) {
  s = String(s || '')
    .trim()
    .replace(/\s+(chords|tabs?|accords)$/i, '');
  if (s && !/[a-z]/.test(s) && /[A-Z]/.test(s))
    s = s.toLowerCase().replace(/(^|[\s'(-])\S/g, m => m.toUpperCase());
  return s.slice(0, 120);
}
function chordsAt(l) {
  const tk = [],
    re = /\S+/g;
  let m;
  while ((m = re.exec(l))) if (!/^\*+$/.test(m[0])) tk.push({ p: m.index, t: m[0] });
  return optToks(tk).map(x => ({ p: x.p, c: normNC(x.c) }));
}
function finishParts(parts) {
  for (const p of parts) {
    while (p.lines.length && lineEmpty(p.lines[0]) && p.lines[0].k === 'l') p.lines.shift();
    while (p.lines.length) {
      const l = p.lines[p.lines.length - 1];
      if (lineEmpty(l) && l.k === 'l') p.lines.pop();
      else break;
    }
  }
  const out = parts.filter(p => p.lines.length || p.t != null || p.kind === 'staff');
  if (!out.length) {
    const p = newPart('Chanson', 'autre');
    p.lines.push(newLine(''));
    out.push(p);
  }
  return out;
}

/* Copie depuis Ultimate Guitar : les accords arrivent parfois en liens « [Bm](chord:Bm) » collés dans le texte,
   chaque saut de ligne remplacé par une espace. On reconstitue les lignes « accords au-dessus des paroles » :
   les espaces avant un lien donnent la position de l'accord (moins l'espace du saut de ligne). */
const UGLINK = /(\s*)\[([^\]\s]{1,16})\]\(chord:[^)\s]*\)/g;
function ugChordLinks(raw) {
  const t = String(raw || '');
  if (!/\]\(chord:/.test(t)) return t;
  return t
    .split('\n')
    .map(line => {
      if (!/\]\(chord:/.test(line)) return line;
      const out = [];
      let cur = null,
        last = 0,
        m;
      const lyric = (x, more) => {
        if (cur != null) {
          out.push(cur);
          cur = null;
          x = x.replace(/^ /, '');
        }
        if (x.trim()) out.push(x.replace(/\s+$/, '') + (more ? ' ' : ''));
      };
      UGLINK.lastIndex = 0;
      while ((m = UGLINK.exec(line))) {
        const before = line.slice(last, m.index),
          ws = m[1],
          c = m[2];
        last = UGLINK.lastIndex;
        if (before.trim() || (cur == null && m.index > 0)) {
          lyric(before, ws.length > 0);
          cur = ' '.repeat(Math.max(0, ws.length - 1)) + c;
        } else if (cur == null) cur = ws + c;
        else cur += (ws || ' ') + c;
      }
      const tail = line.slice(last);
      if (tail.trim()) lyric(tail, /\s$/.test(tail));
      else if (cur != null) out.push(cur);
      return out.join('\n');
    })
    .join('\n');
}
/* Lignes coupées par la largeur de la page (copie Ultimate Guitar) : une ligne de paroles longue qui finit
   par une espace et dont la suite commence par une minuscule est recollée, accords de la suite compris.
   Les lignes faites seulement d'espaces entre deux lignes (lignes d'accords vides) sont ignorées.
   Seulement quand le texte porte la marque de cette copie (liens d'accords, longues lignes d'espaces). */
function ugUnwrap(L, links) {
  if (!links && !L.some(l => /^ {10,}$/.test(l))) return L;
  const lyr = l => {
    const tr = String(l || '').trim();
    return !!tr && !isChordLine(l) && !secHead(tr) && !isGrid(l) && !isTab(l) && !CHORD_DEF.test(tr);
  };
  const low = l => /^\s*[a-zà-ÿœ]/.test(l || '');
  const lead = l => l.match(/^\s*/)[0].length;
  const place = arr => {
    let s = '';
    for (const x of arr.sort((a, b) => a.p - b.p))
      s = s.padEnd(s.length ? Math.max(x.p, s.length + 1) : x.p) + x.c;
    return s;
  };
  const o = [];
  for (let i = 0; i < L.length; i++) {
    if (/^ {4,}$/.test(L[i]) && o.length && o[o.length - 1].trim() && L[i + 1] && L[i + 1].trim()) continue;
    o.push(L[i]);
  }
  for (let i = 0; i < o.length; i++) {
    const l = o[i];
    if (!lyr(l) || !/\S\s+$/.test(l) || l.trim().length < 30 || /[.!?]\s*$/.test(l)) continue;
    const base = l.replace(/\s+$/, '') + ' ';
    if (lyr(o[i + 1]) && low(o[i + 1])) {
      o[i] = base + o[i + 1].trim() + (/\s$/.test(o[i + 1]) ? ' ' : '');
      o.splice(i + 1, 1);
      i--;
      continue;
    }
    if (o[i + 1] && isChordLine(o[i + 1]) && lyr(o[i + 2]) && low(o[i + 2])) {
      const d = lead(o[i + 2]),
        txt = base + o[i + 2].trimStart(),
        end = txt.replace(/\s+$/, '').length,
        lastW = txt.slice(0, end).search(/\S+$/),
        add = chordsAt(o[i + 1]).map(x => {
          const p = Math.max(base.length, base.length + x.p - d);
          return { p: p >= end ? Math.max(base.length, lastW) : p, c: x.c };
        }),
        pc = i > 0 && isChordLine(o[i - 1]);
      const cl = place([...(pc ? chordsAt(o[i - 1]) : []), ...add]);
      if (pc) {
        o[i - 1] = cl;
        o[i] = txt;
        o.splice(i + 1, 2);
        i--;
      } else {
        o[i] = cl;
        o[i + 1] = txt;
        o.splice(i + 2, 1);
      }
    }
  }
  return o;
}

/* Import « texte brut » : accords au-dessus des paroles (format UG) */
/* Titre puis artiste sur deux lignes, avant une première partie (« Titre / Artiste / ligne vide / Couplet 1 »), comme sur
   La Boîte à chansons ou Chordie. Sinon null : une strophe de paroles seule n'est jamais prise pour un titre. */
function twoLineHead(L) {
  while (L.length && !L[0].trim()) L = L.slice(1);
  if (L.length < 4) return null;
  const plain = x => {
    const t = x.trim();
    return t && t.length <= 60 && !isChordLine(x) && !isGrid(x) && !isTab(x) && !secHead(t) && !/[\[.!?;{]|^[#>%~]/.test(t);
  };
  if (!plain(L[0]) || !plain(L[1]) || L[2].trim()) return null;
  const nx = L[3].trim();
  if (!(secHead(nx) || /^##\s/.test(nx) || (isChordLine(L[3]) && !isGrid(L[3])) || /^\[[A-G][^\]\s]{0,9}\]/.test(nx))) return null;
  return { title: L[0].trim(), artist: L[1].trim(), rest: L.slice(2) };
}
function fromPlain(raw, ugLinks) {
  let t = String(raw || '')
    .replace(/\r/g, '')
    .replace(/\[\/?(ch|tab)\]/gi, '')
    .replace(/\t/g, '    ');
  const meta = { title: '', artist: '', capo: 0, src: '', bpm: 0, notes: '' },
    vctx = vxCtx();
  let L = t.split('\n').filter(l => {
    const m = l.trim().match(/^https?:\/\/\S+$/);
    if (m) {
      if (!meta.src && /^https:/.test(m[0])) meta.src = m[0];
      return false;
    }
    return true;
  });
  /* « Version TXT » de La Boîte à chansons : cadre de tirets avec « Titres : », « Artistes : », « Paroles : »,
     « Musique : », pied « Dernière modification / Version », strophes sans nom séparées par des lignes vides, et
     après une ligne de soulignés des sections comme « Variante pour le Refrain: » */
  if (L.slice(0, 6).some(l => /^\s*La Bo[iî]te à chansons\b/i.test(l))) {
    const nt = [];
    let gaps = 0,
      pn = 0,
      sect = false;
    const out = [];
    for (const l of L) {
      const tr = l.trim();
      let m;
      if (/^La Bo[iî]te à chansons\b/i.test(tr) || /^-{10,}$/.test(tr)) continue;
      if ((m = tr.match(/^Titres?\s*:\s*(.+)$/i))) {
        meta.title = m[1];
        continue;
      }
      if ((m = tr.match(/^Artistes?\s*:\s*(.+)$/i))) {
        meta.artist = m[1];
        continue;
      }
      if ((m = tr.match(/^(Paroles|Musique)\s*:\s*(.+)$/i))) {
        nt.push(m[1] + ' : ' + m[2]);
        continue;
      }
      if (/^(Derni[eè]re modification|Version)\s*:/i.test(tr)) continue;
      if (/^_{10,}$/.test(tr)) {
        sect = true;
        gaps = 2;
        continue;
      }
      if (!tr) {
        gaps++;
        continue;
      }
      const hd = tr.match(/^((?:variante|autre)\b[^:]{0,50}):$/i);
      if (hd) {
        out.push('', '[' + hd[1].trim() + ']');
        gaps = 0;
        sect = true;
        continue;
      }
      if (gaps >= 2 && out.length && !sect) {
        out.push('', '[Partie ' + ++pn + ']'); // strophes séparées par plusieurs lignes vides : une partie chacune
      } else if (gaps) out.push('');
      if (!out.length || (pn === 0 && !sect && out.every(x => !x.trim()))) {
        pn = 1;
        out.push('[Partie 1]');
      }
      out.push(l);
      gaps = 0;
    }
    meta.notes = nt.join('\n');
    L = out;
  }
  while (L.length && !L[0].trim()) L.shift();
  if (L.length && !meta.title) {
    const f = L[0].trim();
    let m;
    if (
      (m = f.match(
        /^(.+?)\s+(?:chords|tabs?|bass tabs?|ukulele chords|ukulele|accords|tablature|official)\s+(?:by|par|de)\s+(.+)$/i
      ))
    ) {
      meta.title = m[1];
      meta.artist = m[2];
      L.shift();
    } else if (!isChordLine(f) && !/^\[.*\]$/.test(f) && (m = f.match(/^(.{1,80}?)\s+[-–—]\s+(.{1,80})$/))) {
      meta.title = m[1];
      meta.artist = m[2];
      L.shift();
    }
  }
  /* La Boîte à chansons : « Intro : Am F C G » → l'en-tête, puis la ligne d'accords */
  L = L.flatMap(l => {
    const m = l.trim().match(/^([^:\[\]]{2,30}?)\s*:\s+(\S.*)$/);
    return m && PLAIN_HEAD.test(m[1].trim() + ' :') && isChordLine(m[2]) ? [m[1].trim() + ' :', m[2]] : [l];
  });
  if (!meta.title) {
    const h2 = twoLineHead(L);
    if (h2) {
      meta.title = h2.title;
      meta.artist = h2.artist;
      L = h2.rest;
    }
  }
  L = ugUnwrap(L, ugLinks).map(optBr); // accords facultatifs entre crochets : « D7 G7sus4 [ C ] »
  const parts = [];
  let cur = null;
  const ens = () => {
    if (!cur) {
      cur = newPart('Début', 'autre');
      parts.push(cur);
    }
    return cur;
  };
  for (let i = 0; i < L.length; i++) {
    const l = L[i],
      tr = l.trim();
    let m;
    if ((m = tr.match(/^capo\s*[:\-]?\s*(?:fret\s*|case\s*)?(\d{1,2})/i))) {
      meta.capo = Math.min(12, +m[1]);
      continue;
    }
    if ((m = tr.match(/^(?:tempo|bpm)\s*[:=]?\s*(\d{2,3})/i))) {
      meta.bpm = +m[1];
      continue;
    }
    if (CHORD_DEF.test(tr)) continue;
    {
      const h = secHead(tr);
      if (h) {
        cur = headPart(h);
        parts.push(cur);
        continue;
      }
    }
    if (!tr) {
      if (
        cur &&
        cur.lines.length &&
        (cur.lines[cur.lines.length - 1].text.trim() || cur.lines[cur.lines.length - 1].ch.length)
      )
        cur.lines.push(newLine(''));
      continue;
    }
    {
      const vr = /^\s*&/.test(l) ? vxParseLine(l) : null;
      if (vr) {
        let ln = cur && cur.lines.length ? cur.lines[cur.lines.length - 1] : null;
        if (!ln || ln.k !== 'l') ens().lines.push((ln = newLine('')));
        vxAttach(ln, vr, vctx, c => c);
        continue;
      }
    }
    if (isGrid(l)) {
      const r = parseBars(l, 4);
      const nl = newLine('', [], 'bars');
      nl.cells = r.cells;
      if (r.rep > 1) nl.rep = r.rep;
      ens().lines.push(nl);
      continue;
    }
    if (isTab(l)) continue;
    if (isChordLine(l)) {
      const ch = chordsAt(l);
      let crep = 0;
      while (ch.length > 1 && repAlone(ch[ch.length - 1].c)) crep = repAlone(ch.pop().c);
      let nx = L[i + 1];
      const push = (text, c, extra) => {
        const nl = newLine(text, c);
        const r = extra || crep;
        if (r > 1) nl.rep = r;
        ens().lines.push(nl);
      };
      if (nx !== undefined && !crep && repAlone(nx)) {
        crep = repAlone(nx);
        i++;
        nx = undefined;
      }
      if (nx !== undefined && nx.trim() && !isChordLine(nx) && !isGrid(nx) && !isTab(nx) && !secHead(nx)) {
        let text = nx.replace(/\s+$/, '');
        const rr = splitRep(text);
        if (rr.n) text = rr.t;
        const mx = Math.max(...ch.map(c => c.p));
        if (text.length < mx + 1) text = text.padEnd(mx + 1, ' ');
        push(text, ch, rr.n);
        i++;
        continue;
      }
      push(' '.repeat(l.replace(/\s+$/, '').length), ch);
      continue;
    }
    {
      let t = l.replace(/\s+$/, ''),
        rp = 0;
      const ra = repAlone(t),
        pl = ra > 1 && ens().lines[ens().lines.length - 1];
      if (pl && pl.k === 'l' && !pl.rep && (pl.text.trim() || pl.ch.length)) {
        pl.rep = ra;
        continue;
      }
      const rm = splitRep(t);
      if (rm.n) {
        t = rm.t;
        rp = rm.n;
      }
      const nl = newLine(t);
      if (rp > 1) nl.rep = rp;
      ens().lines.push(nl);
    }
  }
  if (
    parts[0] &&
    parts[0].name === 'Début' &&
    parts.length > 1 &&
    parts[0].lines.every(x => !x.ch.length && x.k === 'l')
  )
    parts[0].type = 'autre';
  return {
    meta: { ...meta, title: tidy(meta.title), artist: tidy(meta.artist), voices: vctx.voices },
    parts: finishParts(parts)
  };
}

/* Format texte « ChordPro » : [Am]paroles, ## Partie @1:23, {title: …} */
const looksChordPro = t =>
  /^\s*\{(title|t|artist|a|subtitle|st|capo|tempo|youtube|soc|start_of_\w+|c|comment)\s*[:}]/im.test(t) ||
  /^##\s+\S/m.test(t) ||
  /\[[A-G][^\]\s]{0,9}\][^\s\[\]]/.test(t) ||
  /[^\s\[\]]\[[A-G][^\]\s]{0,9}\]/.test(t);
function fromChordPro(raw) {
  const meta = { title: '', artist: '', capo: 0, src: '', bpm: 0, sig: 0, key: '', yt: '', notes: '' };
  const parts = [];
  let cur = null,
    inTab = false,
    last = null,
    abc = null,
    abcOpt = '',
    pmod = '',
    grpS = null,
    vmain = null;
  const vctx = vxCtx();
  const ens = () => {
    if (!cur) {
      cur = newPart('Début', 'autre');
      parts.push(cur);
    }
    return cur;
  };
  let CL = String(raw || '')
    .replace(/\r/g, '')
    .replace(/\t/g, '    ')
    .split('\n');
  {
    const h2 = twoLineHead(CL);
    if (h2) {
      meta.title = h2.title;
      meta.artist = h2.artist;
      CL = h2.rest;
    }
  }
  for (const l0 of CL) {
    const l = l0.replace(/\s+$/, ''),
      tr = l.trim();
    let m;
    if (abc !== null) {
      if (/^\{\s*(eoa|end_of_abc)\s*\}$/i.test(tr)) {
        const r = parseAbc(abc.join('\n'));
        if (!cur || cur.kind === 'staff' || cur.lines.some(x => x.text.trim() || x.ch.length)) {
          cur = newPart('Partition', 'intro');
          parts.push(cur);
        }
        cur.kind = 'staff';
        cur.lines = [];
        cur.staff = sanStaff(r.staff);
        stfFlagsIn(cur, abcOpt, vctx);
        abc = null;
      } else abc.push(l0);
      continue;
    }
    if ((m = tr.match(/^\{\s*(?:soa|start_of_abc)\b\s*:?\s*([^}]*)\}$/i))) {
      abc = [];
      abcOpt = m[1];
      continue;
    }
    if (inTab) {
      if (/^\{\s*(eot|end_of_tab)\s*\}$/i.test(tr)) inTab = false;
      continue;
    }
    if ((m = tr.match(/^\{\s*([\w_]+)\s*(?::\s*(.*?))?\s*\}$/))) {
      const k = m[1].toLowerCase(),
        v = (m[2] || '').trim();
      if (k === 'title' || k === 't') meta.title = v;
      else if (k === 'artist' || k === 'a' || k === 'subtitle' || k === 'st') meta.artist = meta.artist || v;
      else if (k === 'capo') meta.capo = Math.min(12, parseInt(v) || 0);
      else if (k === 'tempo') meta.bpm = parseInt(v) || 0;
      else if (k === 'time') {
        const n = parseInt(v);
        if (n) meta.sig = n;
      } else if (k === 'key') meta.key = v;
      else if (k === 'youtube' || k === 'video') meta.yt = v;
      else if (k === 'modulation') {
        if (KEYRE.test(v)) pmod = v.slice(0, 8);
      } else if (k === 'source') meta.src = /^https:\/\//.test(v) ? v : '';
      else if (k === 'origin' && /orig/i.test(v)) meta.srcType = 'orig';
      else if (k === 'source_note') meta.srcNote = v.slice(0, 120);
      else if (k === 'note') meta.notes = v;
      else if (k === 'voices') vctx.declare(v);
      else if (k === 'language' || k === 'language_2' || k === 'title_2' || k === 'artist_2' || k === 'youtube_2')
        (meta.lg = meta.lg || {})[{ language: 'a', language_2: 'b', title_2: 't', artist_2: 'ar', youtube_2: 'yt' }[k]] =
          k.startsWith('lang') ? v.toLowerCase() : v;
      else if (k === 'start_note') {
        const n = noteIn(v);
        if (n) ens().n0 = n;
      } else if (k === 'c' || k === 'comment' || k === 'ci') {
        /* Chordie / ChordPro : « {c: Verse 1} » ou « {comment: Chorus} » nomme une partie (ne reste pas une ligne de texte) */
        const h = v.length < 40 && /[a-zà-ÿ]{3}/i.test(v) && !/\[/.test(v) ? secHead('[' + v.replace(/\s*:\s*$/, '') + ']') : null;
        if (h && h.type !== 'autre') {
          if (!cur || cur.lines.length) {
            cur = headPart(h);
            parts.push(cur);
          } else {
            const hp = headPart(h);
            Object.assign(cur, { name: hp.name, type: hp.type });
            if (hp.rep) cur.rep = hp.rep;
          }
          if (pmod && !cur.mod) {
            cur.mod = pmod;
            pmod = '';
          }
        } else ens().lines.push((last = newLine(v, [], 'cmt')));
      } else if (k === 'sot' || k === 'start_of_tab') {
        inTab = true;
      } else if (k === 'start_of_repeat' || k === 'sor') {
        const c0 = ens();
        grpS = {
          part: c0,
          idx: c0.lines.length,
          n: Math.min(99, parseInt(String(v).replace(/\D/g, '')) || 2)
        };
      } else if (k === 'end_of_repeat' || k === 'eor') {
        if (grpS && grpS.part === cur) {
          const L = cur.lines.length - grpS.idx;
          if (L >= 1 && grpS.n > 1) {
            const f = cur.lines[grpS.idx];
            if (L === 1) f.rep = grpS.n;
            else {
              f.blk = L;
              f.brep = grpS.n;
            }
          }
        }
        grpS = null;
      } else if (/^(soc|start_of_chorus|sov|start_of_verse|sob|start_of_bridge|start_of_\w+)$/.test(k)) {
        const ty = /c/.test(k[2]) || /chorus/.test(k) ? 'refrain' : /bridge|sob/.test(k) ? 'pont' : 'couplet';
        cur = newPart(v || PT[ty][0], ty);
        if (pmod) {
          cur.mod = pmod;
          pmod = '';
        }
        parts.push(cur);
      }
      continue;
    }
    if (/^~[a-z]{2,3}\??(\s|$)/.test(l)) {
      // jumelle de la ligne de paroles au-dessus (chanson en deux langues, js/39-langues.js)
      const tw = lgTwinIn(l);
      if (tw && last && last.k === 'l') last.tw = tw;
      continue;
    }
    {
      const vr = /^\s*&/.test(l) ? vxParseLine(l) : null;
      if (vr) {
        if (!vmain || !cur || vmain.part !== cur) {
          const nl = newLine('');
          ens().lines.push((last = nl));
          vmain = { ln: nl, raw: '', part: cur };
        }
        vxAttach(vmain.ln, vr, vctx, vxColMap(vmain.raw));
        continue;
      }
    }
    if ((m = tr.match(/^##\s*(.+?)(?:\s+@\s*([\dhms:]+))?(?:\s+~@\s*([\dhms:]+))?$/))) {
      let nm = m[1],
        rp = 0;
      const rm = splitRep(nm);
      if (rm.n) {
        nm = rm.t;
        rp = rm.n;
      }
      const pv = vxPartName(nm, vctx);
      nm = pv.name;
      cur = newPart(nm.slice(0, 40), guessType(nm));
      if (pv.voice) cur.voice = pv.voice;
      if (rp > 1) cur.rep = rp;
      if (pmod) {
        cur.mod = pmod;
        pmod = '';
      }
      const t = parseT(m[2]);
      if (m[2] && !isNaN(t)) cur.t = t;
      const tb = parseT(m[3]);
      if (m[3] && !isNaN(tb)) cur.tb = tb;
      parts.push(cur);
      continue;
    }
    if (CHORD_DEF.test(tr)) continue;
    if ((m = tr.match(/^%%\s?(.*)$/))) {
      if (last) last.note = (last.note ? last.note + '\n' : '') + m[1];
      continue;
    }
    if (/^>\s?/.test(tr)) {
      vmain = null;
      ens().lines.push((last = newLine(tr.replace(/^>\s?/, ''), [], 'cmt')));
      continue;
    }
    {
      const h = secHead(tr);
      if (h) {
        cur = headPart(h);
        if (pmod && !cur.mod) {
          cur.mod = pmod;
          pmod = '';
        }
        parts.push(cur);
        continue;
      }
    }
    if (!tr) {
      if (cur && cur.lines.length) {
        ens().lines.push((last = newLine('')));
        vmain = { ln: last, raw: '', part: cur };
      }
      continue;
    }
    if (!/\[/.test(l) && !isGrid(l) && isTab(l)) continue;
    if (!/\[/.test(l) && !isBarsText(l) && isChordLine(l)) {
      ens().lines.push((last = newLine(' '.repeat(l.length), chordsAt(l))));
      vmain = { ln: last, raw: l, part: cur };
      continue;
    }
    if (isBarsText(l)) {
      const r = parseBars(l, meta.sig || 4);
      const nl = newLine('', [], 'bars');
      nl.cells = r.cells;
      if (r.rep > 1) nl.rep = r.rep;
      ens().lines.push((last = nl));
      vmain = null;
      continue;
    }
    let L2 = l,
      rp = 0;
    const tms = tmStrip(L2);
    L2 = tms.s;
    {
      const ra = repAlone(L2);
      if (ra > 1 && last && last.k === 'l' && !last.rep && (last.text.trim() || last.ch.length)) {
        last.rep = ra;
        continue;
      }
      const rm = splitRep(L2);
      if (rm.n && !/^\s*[\[(]?[x×]/.test(L2)) {
        L2 = rm.t;
        rp = rm.n;
      }
    }
    const vs = {};
    L2 = vxLineSuffix(L2, vs, vctx);
    let text = '',
      ch = [],
      i = 0;
    const re = /\[([^\]]*)\]/g;
    let mm;
    while ((mm = re.exec(L2))) {
      text += L2.slice(i, mm.index);
      if (mm[1].trim()) ch.push({ p: text.length, c: normNC(mm[1].trim()) });
      i = re.lastIndex;
    }
    text += L2.slice(i);
    if (ch.length && !text.replace(/[_\s]/g, '')) {
      // accords seuls (Chordie : « [C#m]____  [G]____ »)
      let t2 = '';
      ch = ch.map(c => {
        const p = t2.length;
        t2 += ' '.repeat(c.c.length + 2);
        return { p, c: c.c };
      });
      text = t2.replace(/\s+$/, '');
    }
    const mx = ch.length ? Math.max(...ch.map(c => c.p)) : -1;
    if (text.length < mx + 1) text = text.padEnd(mx + 1, ' ');
    ens().lines.push((last = newLine(text, ch)));
    Object.assign(last, vs);
    if (tms.tm && text.trim()) {
      last.tm = tms.tm;
      if (wdSan(tms.wd, text)) last.wd = wdSan(tms.wd, text);
    }
    vmain = { ln: last, raw: L2.includes('[') && !text.trim() ? null : L2, part: cur };
    if (rp > 1) last.rep = rp;
  }
  return {
    meta: {
      ...meta,
      title: meta.title.slice(0, 120),
      artist: meta.artist.slice(0, 120),
      voices: vctx.voices,
      lg: lgSan(meta.lg)
    },
    parts: finishParts(parts)
  };
}
function toChordPro(s, opt = {}) {
  const tr = opt.tr,
    o = [];
  if (s.title) o.push(`{title: ${s.title}}`);
  if (s.artist) o.push(`{artist: ${s.artist}}`);
  if (s.capo) o.push(`{capo: ${s.capo}}`);
  if (s.bpm) o.push(`{tempo: ${s.bpm}}`);
  if (s.sig && s.sig !== 4) o.push(`{time: ${s.sig}/4}`);
  if (s.key) o.push(`{key: ${s.key}}`);
  if (s.yt) o.push(`{youtube: ${s.yt}}`);
  if (s.src) o.push(`{source: ${s.src}}`);
  if (s.srcType === 'orig') o.push('{origin: original}');
  if (s.srcNote) o.push(`{source_note: ${s.srcNote}}`);
  if (s.notes) o.push(`{note: ${s.notes.replace(/\n/g, ' ')}}`);
  if (vxDeclText(s)) o.push(vxDeclText(s));
  o.push(...lgMetaText(s));
  for (const p of s.parts) {
    o.push('');
    if (p.mod) o.push(`{modulation: ${p.mod}}`);
    o.push(
      `## ${p.name}${vxRefSuffix(s, p.voice)}${p.rep > 1 ? ' x' + p.rep : ''}${p.t != null ? ' @' + fmtT(p.t) : ''}${s.lg && p.tb != null ? ' ~@' + fmtT(p.tb) : ''}`
    );
    if (p.n0 && p.kind !== 'staff') o.push(`{start_note: ${noteOut(p.n0)}}`);
    if (p.kind === 'staff') {
      o.push(`{start_of_abc${stfFlagsOut(s, p)}}`);
      o.push(...staffAbc(p.staff, stfOpts(s, s.parts.indexOf(p))).abc.split('\n'));
      o.push('{end_of_abc}');
      continue;
    }
    let tab = false;
    let gEnd = -1;
    p.lines.forEach((l, li) => {
      if (li === gEnd) {
        o.push('{end_of_repeat}');
        gEnd = -1;
      }
      if (gEnd < 0 && l.blk > 1 && l.brep > 1) {
        o.push(`{start_of_repeat: ${l.brep}}`);
        gEnd = li + Math.min(l.blk, p.lines.length - li);
      }
      if (l.k === 'tab') {
        if (!tab) {
          o.push('{sot}');
          tab = true;
        }
        o.push(l.text);
        return;
      }
      if (tab) {
        o.push('{eot}');
        tab = false;
      }
      if (l.k === 'bars') o.push(barsToText(l.cells, s.sig, l.rep));
      else if (l.k === 'cmt') o.push('> ' + l.text);
      else {
        let t = l.text;
        const cs = [...l.ch].sort((a, b) => b.p - a.p);
        const only = !t.trim(),
          lbl = c => (tr ? showChord(c.c, s) : c.c);
        for (const c of cs) {
          const cc = lbl(c);
          if (t.length < c.p) t = t.padEnd(c.p, ' ');
          t = t.slice(0, c.p) + '[' + cc + ']' + t.slice(c.p);
        }
        const main = only ? t.replace(/\]\s+\[/g, '] [').trim() : t.replace(/\s+$/, '');
        o.push(
          main + (main ? vxRefSuffix(s, l.voice) : '') + (l.rep > 1 ? ' x' + l.rep : '') + (only ? '' : tmOut(l.tm, wdSan(l.wd, l.text)))
        );
        if (l.vx) o.push(...vxLinesText(s, l, only ? p => p : vxColOf(l.ch, lbl)));
        const tw = lgLineText(s, l, n => lbl({ c: n }));
        if (tw) o.push(tw);
      }
      if (l.note) for (const n of l.note.split('\n')) o.push('%% ' + n);
    });
    if (gEnd >= 0) o.push('{end_of_repeat}');
    if (tab) o.push('{eot}');
  }
  return o.join('\n').replace(/^\n+/, '') + '\n';
}
/* Lien Ultimate Guitar : titre, artiste et type déduits de l'adresse */
const UG_ART = {
  'a-ha': 'a-ha',
  abba: 'ABBA',
  'b-o-b': 'B.o.B',
  lp: 'LP',
  u2: 'U2',
  inxs: 'INXS',
  kiss: 'KISS',
  omi: 'OMI',
  syml: 'SYML',
  aqua: 'Aqua',
  'fun-': 'fun.',
  zaz: 'ZAZ',
  'ragnbone-man': "Rag'n'Bone Man",
  'the-mamas-the-papas': 'The Mamas & The Papas',
  'simon-garfunkel': 'Simon & Garfunkel',
  'earth-wind-fire': 'Earth, Wind & Fire',
  'plain-white-ts': "Plain White T's",
  diams: "Diam's",
  'bigflo-oli': 'Bigflo & Oli',
  'panic-at-the-disco': 'Panic! At The Disco',
  wham: 'Wham!',
  'celine-dion': 'Céline Dion',
  'therapie-taxi': 'Thérapie Taxi',
  'bb-brunes': 'BB Brunes',
  'ben-loncle-soul': "Ben l'Oncle Soul",
  'charli-xcx': 'Charli XCX',
  'lil-nas-x': 'Lil Nas X',
  'celeste-uk': 'Celeste',
  'videoclub-france': 'Videoclub',
  'ac-dc': 'AC/DC',
  'guns-n-roses': "Guns N' Roses",
  oct: 'OCT',
  'r-e-m-': 'R.E.M.',
  'the-black-eyed-peas': 'The Black Eyed Peas',
  'creedence-clearwater-revival': 'Creedence Clearwater Revival',
  'ax-and-the-hatchetmen': 'Ax and the Hatchetmen',
  'christine-and-the-queens': 'Christine and the Queens',
  'cats-on-trees': 'Cats on Trees',
  'system-of-a-down': 'System of a Down',
  'usa-for-africa': 'USA for Africa',
  'electric-light-orchestra': 'Electric Light Orchestra',
  'the-jackson-5': 'The Jackson 5',
  'les-cowboys-fringants': 'Les Cowboys Fringants',
  'helene-segara': 'Hélène Ségara',
  beyonce: 'Beyoncé',
  'zoe-wees': 'Zoe Wees',
  'michael-buble': 'Michael Bublé',
  desireless: 'Desireless',
  'noir-desir': 'Noir Désir',
  'black-m': 'Black M',
  'declan-mckenna': 'Declan McKenna',
  onerepublic: 'OneRepublic',
  'juice-wrld': 'Juice WRLD',
  'lin-manuel-miranda': 'Lin-Manuel Miranda',
  'jean-jacques-goldman': 'Jean-Jacques Goldman',
  'fools-garden': "Fool's Garden",
  'carlos-france': 'Carlos',
  'the-weeknd': 'The Weeknd',
  'mc-solaar': 'MC Solaar',
  iam: 'IAM',
  ntm: 'NTM',
  'supreme-ntm': 'Suprême NTM',
  'dj-snake': 'DJ Snake',
  acdc: 'AC/DC',
  'm-83': 'M83',
  ofenbach: 'Ofenbach',
  bts: 'BTS',
  blackpink: 'BLACKPINK',
  'twenty-one-pilots': 'twenty one pilots',
  mgmt: 'MGMT',
  sdm: 'SDM',
  pnl: 'PNL'
};
const UG_TITLE = {
  'well-meet-again': "We'll Meet Again",
  'a-cruel-angels-thesis': "A Cruel Angel's Thesis",
  'sirens-call': "Siren's Call",
  'mambo-no-5': 'Mambo No. 5',
  'ella-elle-la': "Ella, elle l'a",
  'nuit-17-a-52': 'Nuit 17 à 52',
  'les-lacs-du-connemara': 'Les lacs du Connemara',
  'la-java-de-broadway': 'La java de Broadway',
  'le-france': 'Le France',
  'la-tribu-de-dana': 'La tribu de Dana',
  'manhattan-kaboul': 'Manhattan-Kaboul',
  'envole-moi': 'Envole-moi',
  'dis-moi': 'Dis-moi',
  'emmenez-moi': 'Emmenez-moi',
  'french-national-anthem-la-marseillaise': 'La Marseillaise',
  'chim-chim-cher-ee': 'Chim Chim Cher-ee',
  'wake-me-up-before-you-go-go': 'Wake Me Up Before You Go-Go',
  'montero-call-me-by-your-name': 'Montero (Call Me by Your Name)',
  'waka-waka-this-time-for-africa': 'Waka Waka (This Time for Africa)',
  'intro-end-of-the-world': 'Intro (End of the World)',
  'la-chanson-de-la-mer-berceuse': 'La chanson de la mer (berceuse)',
  'alicia-ep-version': 'Alicia (EP version)',
  'le-loup-la-biche-et-le-chevalier-une-chanson-douce':
    'Le loup, la biche et le chevalier (Une chanson douce)',
  'beautiful-boy-darling-boy': 'Beautiful Boy (Darling Boy)',
  'open-season-une-autre-saison': 'Open Season (Une autre saison)',
  'remember-me-lullaby': 'Remember Me (Lullaby)',
  'tous-les-cris-les-sos': 'Tous les cris les S.O.S',
  'voulez-vous': 'Voulez-Vous',
  'sunshine-lollipops-and-rainbows': 'Sunshine, Lollipops and Rainbows',
  'shinzou-wo-sasageyo': 'Shinzou wo Sasageyo',
  'carmen-habanera': 'Carmen (Habanera)',
  'te-quiero': 'Te quiero',
  'ti-cul': 'Ti-cul',
  'thank-u-next': 'Thank U, Next',
  laziza: "L'Aziza",
  'un-poco-loco': 'Un poco loco',
  'relax-take-it-easy': 'Relax, Take It Easy',
  'let-it-snow-let-it-snow-let-it-snow': 'Let It Snow! Let It Snow! Let It Snow!',
  'man-i-feel-like-a-woman': 'Man! I Feel Like a Woman!',
  'baby-one-more-time': '...Baby One More Time',
  'youre-my-heart-youre-my-soul': "You're My Heart, You're My Soul",
  'take-me-home-country-roads': 'Take Me Home, Country Roads',
  'les-mysterieuses-cites-dor': "Les Mystérieuses Cités d'or",
  'quoi-de-neuf': 'Quoi de neuf ?',
  'cheri-cheri-lady': 'Cheri Cheri Lady',
  'its-over-isnt-it': "It's Over, Isn't It",
  'hey-soul-sister': 'Hey, Soul Sister',
  'le-coup-de-soleil': 'Le coup de soleil',
  'un-deux-trois': 'Un, deux, trois',
  'scrub-scrub': 'Scrub Scrub',
  'petite-marie': 'Petite Marie',
  'capitaine-flam': 'Capitaine Flam',
  'papa-paname': 'Papa Paname',
  'grand-saint-nicolas': 'Grand Saint Nicolas',
  'monsieur-toulmonde': 'Monsieur Toulmonde'
};
const UG_MISC = {
  'misc-cartoons': 'Dessins animés',
  'misc-soundtrack': 'Bande originale',
  'misc-musicals': 'Comédie musicale',
  'misc-traditional': 'Traditionnel',
  'misc-christmas': 'Chants de Noël',
  'misc-computer-games': 'Jeux vidéo',
  'misc-television': 'Télévision',
  'misc-children': 'Enfants'
};
const UG_WORKS = {
  'the-greatest-showman': 'The Greatest Showman',
  'la-la-land': 'La La Land',
  'the-hunger-games-mockingjay': 'The Hunger Games: Mockingjay',
  'mary-poppins': 'Mary Poppins',
  'les-choristes': 'Les Choristes',
  wonka: 'Wonka',
  'high-school-musical': 'High School Musical',
  wicked: 'Wicked',
  'a-star-is-born': 'A Star Is Born',
  'frozen-2': 'Frozen 2',
  frozen: 'Frozen',
  'kpop-demon-hunters': 'KPop Demon Hunters',
  'le-roi-lion': 'Le Roi Lion',
  'the-lion-king': 'The Lion King',
  aladdin: 'Aladdin',
  tangled: 'Tangled',
  tarzan: 'Tarzan',
  'the-jungle-book': 'The Jungle Book',
  'les-mysterieuses-cites-dor': "Les Mystérieuses Cités d'or",
  'scooby-doo': 'Scooby-Doo',
  coco: 'Coco',
  mulan: 'Mulan',
  'steven-universe': 'Steven Universe',
  encanto: 'Encanto',
  'the-princess-and-the-frog': 'The Princess and the Frog',
  'le-chant-de-la-mer': 'Le Chant de la mer',
  'la-reine-des-neiges': 'La Reine des neiges',
  cinderella: 'Cinderella',
  'the-little-mermaid': 'The Little Mermaid',
  'neon-genesis-evangelion': 'Neon Genesis Evangelion',
  'attack-on-titan': 'Attack on Titan',
  'hunter-x-hunter': 'Hunter x Hunter',
  'kikis-delivery-service': "Kiki's Delivery Service",
  'arcane-league-of-legends': 'Arcane',
  starmania: 'Starmania',
  'notre-dame-de-paris': 'Notre-Dame de Paris',
  'les-dix-commandements': 'Les Dix Commandements',
  hamilton: 'Hamilton',
  'super-mario-odyssey': 'Super Mario Odyssey',
  'clair-obscur-expedition-33': 'Clair Obscur: Expedition 33',
  moana: 'Moana',
  vaiana: 'Vaiana',
  'beauty-and-the-beast': 'Beauty and the Beast',
  'la-belle-et-la-bete': 'La Belle et la Bête',
  'les-miserables': 'Les Misérables',
  'mamma-mia': 'Mamma Mia!',
  'the-sound-of-music': 'The Sound of Music',
  pocahontas: 'Pocahontas',
  hercules: 'Hercules',
  'toy-story': 'Toy Story'
};
const W_EN = {
  dont: "don't",
  cant: "can't",
  wont: "won't",
  isnt: "isn't",
  aint: "ain't",
  doesnt: "doesn't",
  didnt: "didn't",
  wasnt: "wasn't",
  couldnt: "couldn't",
  wouldnt: "wouldn't",
  shouldnt: "shouldn't",
  havent: "haven't",
  youre: "you're",
  im: "I'm",
  ive: "I've",
  ill: "I'll",
  id: "I'd",
  its: "it's",
  theres: "there's",
  wheres: "where's",
  whats: "what's",
  shes: "she's",
  hes: "he's",
  lets: "let's",
  thats: "that's",
  youll: "you'll",
  youve: "you've",
  theyre: "they're",
  kikis: "Kiki's",
  somethin: "somethin'",
  singin: "singin'",
  lovin: "lovin'",
  dreamin: "dreamin'",
  holdin: "holdin'",
  nothin: "nothin'",
  rockin: "rockin'",
  mr: 'Mr.',
  mrs: 'Mrs.',
  tgif: '(TGIF)',
  ep: 'EP',
  sos: 'SOS',
  ok: 'OK',
  usa: 'USA',
  tv: 'TV',
  i: 'I'
};
const W_FR = {
  cest: "c'est",
  jai: "j'ai",
  lamour: "l'amour",
  laventurier: "l'aventurier",
  lencre: "l'encre",
  lenfer: "l'enfer",
  lenvie: "l'envie",
  lenfant: "l'enfant",
  loiseau: "l'oiseau",
  lhomme: "l'homme",
  lete: "l'été",
  lui: 'lui',
  dun: "d'un",
  dune: "d'une",
  delle: "d'elle",
  dailleurs: "d'ailleurs",
  daujourdhui: "d'aujourd'hui",
  daimer: "d'aimer",
  damour: "d'amour",
  dor: "d'or",
  dhier: "d'hier",
  mapprend: "m'apprend",
  maimes: "m'aimes",
  menvoler: "m'envoler",
  men: "m'en",
  taimais: "t'aimais",
  taime: "t'aime",
  taimerai: "t'aimerai",
  taimer: "t'aimer",
  nexistais: "n'existais",
  nest: "n'est",
  sil: "s'il",
  quon: "qu'on",
  quil: "qu'il",
  quelle: "qu'elle",
  joublie: "j'oublie",
  jattendrai: "j'attendrai",
  jaime: "j'aime",
  jsuis: "j'suis",
  lenvers: "l'envers",
  lheure: "l'heure",
  lile: "l'île",
  reve: 'rêve',
  reves: 'rêves',
  derniere: 'dernière',
  dernieres: 'dernières',
  cites: 'cités',
  mysterieuses: 'mystérieuses',
  ete: 'été',
  etre: 'être',
  pretes: 'prêtes',
  prete: 'prête',
  fete: 'fête',
  tete: 'tête',
  premiere: 'première',
  frere: 'frère',
  mere: 'mère',
  pere: 'père',
  garcon: 'garçon',
  francais: 'français',
  ecole: 'école',
  etoile: 'étoile',
  etoiles: 'étoiles',
  eternel: 'éternel',
  deja: 'déjà',
  verite: 'vérité',
  meme: 'même',
  foret: 'forêt',
  noel: 'Noël',
  ca: 'ça',
  bete: 'bête',
  evangeline: 'Évangéline',
  apres: 'après',
  tres: 'très',
  celine: 'Céline',
  helene: 'Hélène',
  reine: 'reine',
  poeme: 'poème',
  mysteres: 'mystères',
  lecon: 'leçon',
  coeur: 'cœur',
  soeur: 'sœur',
  oeil: 'œil',
  grace: 'grace'
};
const FR_MARK = new Set([
  'en',
  'ou',
  'vie',
  'fils',
  'fille',
  'homme',
  'monde',
  'amour',
  'jour',
  'nuit',
  'soir',
  'danse',
  'chanson',
  'mots',
  'cris',
  'petite',
  'petit',
  'beau',
  'fou',
  'feu',
  'ira',
  'secondes',
  'vivre',
  'survivre',
  'idylle',
  'plastique',
  'censure',
  'personnel',
  'blanc',
  'cambrioleur',
  'danse',
  'papa',
  'mamie',
  'particulier',
  'saint',
  'capitaine',
  'parfait',
  'bonheur',
  'soldat',
  'vent',
  'pianiste',
  'le',
  'la',
  'les',
  'de',
  'des',
  'du',
  'un',
  'une',
  'et',
  'je',
  'tu',
  'il',
  'elle',
  'nous',
  'vous',
  'ne',
  'pas',
  'que',
  'qui',
  'sur',
  'pour',
  'dans',
  'mon',
  'ma',
  'mes',
  'ton',
  'ta',
  'tes',
  'son',
  'sa',
  'ses',
  'est',
  'au',
  'aux',
  'ce',
  'cette',
  'moi',
  'toi',
  'si',
  'quand',
  'comme',
  'sous',
  'vers',
  'avec',
  'sans',
  'encore',
  'tout',
  'tous',
  'toutes',
  'jamais',
  'rien',
  'plus'
]);
const EN_SMALL = new Set([
  'a',
  'an',
  'the',
  'and',
  'or',
  'but',
  'nor',
  'of',
  'to',
  'in',
  'on',
  'at',
  'for',
  'by',
  'with',
  'from',
  'as',
  'vs'
]);
const capW = w => (w ? w.charAt(0).toUpperCase() + w.slice(1) : w);
function ugArtist(slug) {
  if (UG_ART[slug]) return UG_ART[slug];
  const dot = /-$/.test(slug);
  const ws = slug.split(/[-_]+/).filter(Boolean);
  const out = [];
  ws.forEach((w, i) => {
    if (i > 0 && i < ws.length - 1 && ['the', 'for', 'of', 'and', 'a', 'on', 'in', 'at', 'to'].includes(w)) {
      out.push(w);
      return;
    }
    if (w.length === 1 && /[a-z]/.test(w)) {
      const L = w.toUpperCase() + '.';
      if (
        out.length &&
        /^([A-Z]\.)+$/.test(out[out.length - 1]) &&
        ws[i - 1].length === 1 &&
        /[a-z]/.test(ws[i - 1])
      )
        out[out.length - 1] += L;
      else out.push(L);
    } else out.push(capW(w));
  });
  if (dot && !/\.$/.test(out[out.length - 1])) out[out.length - 1] += '.';
  return out.join(' ');
}
function ugTitle(words) {
  const fr = words.some(
    w => FR_MARK.has(w) || (W_FR[w] && W_FR[w] !== w && !['men', 'ca', 'lui', 'grace'].includes(w))
  );
  let ws = words.slice();
  if (fr) {
    const o = [];
    for (let i = 0; i < ws.length; i++) {
      const w = ws[i];
      if (/^(l|d|j|m|t|s|n|c|qu)$/.test(w) && ws[i + 1]) {
        o.push(w + "'" + ws[++i]);
        continue;
      }
      o.push(W_FR[w] || (w === 'sos' ? 'SOS' : w));
    }
    ws = o;
    let t = ws.join(' ').replace(/\bma dit\b/, "m'a dit");
    return capW(t);
  }
  ws = ws.map((w, i) => {
    const f = W_EN[w];
    if (f) return capW(f);
    if (i > 0 && i < ws.length - 1 && EN_SMALL.has(w)) return w;
    return capW(w);
  });
  return ws.join(' ');
}
function ugFromUrl(u) {
  const m = String(u || '')
    .trim()
    .match(
      /^https?:\/\/(?:tabs\.|www\.|m\.)?ultimate-guitar\.com\/(?:tab\/)?([a-z0-9_-]+)\/([a-z0-9_-]+)\/?(?:[?#].*)?$/i
    );
  if (!m) return null;
  const aslug = m[1].toLowerCase();
  let slug = m[2].toLowerCase().replace(/-\d+$/, ''),
    kind = '';
  const km = slug.match(
    /-(ukulele-chords|bass-tabs?|guitar-pro|chords|tabs?|bass|ukulele|official|power|drums|video|pro)$/
  );
  if (km) {
    kind = km[1];
    slug = slug.slice(0, -km[0].length);
  }
  if (!slug) return null;
  let artist, words;
  if (UG_MISC[aslug]) {
    const w = Object.keys(UG_WORKS)
      .sort((a, b) => b.length - a.length)
      .find(w => slug === w || slug.startsWith(w + '-'));
    if (w && slug !== w) {
      artist = UG_WORKS[w];
      words = slug
        .slice(w.length + 1)
        .split('-')
        .filter(Boolean);
    } else if (w) {
      artist = UG_MISC[aslug];
      words = null;
    } else {
      artist = UG_MISC[aslug];
      words = slug.split('-').filter(Boolean);
    }
    if (!words)
      return {
        title: UG_WORKS[w],
        artist,
        knownArtist: !!(typeof artistIndex === 'function' && artistIndex().get(akey(artist))),
        kind,
        url: String(u).trim()
      };
  } else {
    artist = ugArtist(aslug);
    words = slug.split(/[-_]+/).filter(Boolean);
  }
  if (!words.length) return null;
  const title = UG_TITLE[words.join('-')] || ugTitle(words);
  const known = typeof artistIndex === 'function' ? artistIndex().get(akey(artist)) : null;
  return { title, artist: known ? known.name : artist, knownArtist: !!known, kind, url: String(u).trim() };
}
/* Sites reconnus à leur adresse : clé de source, nom, pastille, expression de l'adresse */
const SRC_SITES = [
  ['ug', 'Ultimate Guitar', 'UG', /(^|\/\/|\.)ultimate-guitar\.com/i],
  ['ch', 'Chordie', 'CH', /^https?:\/\/([a-z0-9-]+\.)*chordie\.com(\/|$|[?#])/i],
  ['bac', 'La Boîte à chansons', 'BàC', /^https?:\/\/([a-z0-9-]+\.)*boiteachansons\.net(\/|$|[?#])/i]
];
const srcSiteOf = u => {
  const x = String(u || '').trim(),
    k = SRC_SITES.find(e => e[3].test(x));
  return k ? k[0] : '';
};
const srcTypeOf = s => s.srcType || srcSiteOf(s.src) || (s.src || s.srcNote ? 'ext' : '');
const SRC_LBL = {
  ug: 'Ultimate Guitar',
  ch: 'Chordie',
  bac: 'La Boîte à chansons',
  orig: 'Création originale',
  ext: 'Autre source'
};
const SRC_URL_TYPES = ['ug', 'ch', 'bac', 'ext'];
const missing = s => ({
  grid: isEmptySong(s),
  video: !ytId(s.yt),
  key: !String(s.key || '').trim(),
  src: !srcTypeOf(s)
});
/* Pastilles de la recherche (specs 5.13) : chacune se masque dans Plus › Apparence › Pastilles de la recherche.
   [clé, nom, exemple (HTML tel qu'à l'écran), définition]. Réglage S.prefs.pastOff (clés masquées, séparées par
   des virgules), suivi par le compte. Ne vaut que pour la recherche (songPicker key « search ») : les listes de
   chansons du mode administration gardent toutes leurs pastilles. Masquer ne change ni les filtres ni les résultats. */
let PAST_C = null;
const pastAll = () =>
  PAST_C ||
  (PAST_C = [
    ['vid', 'Vidéo', '<span class="bdg v">' + ic('play', 1) + '</span>', 'La chanson a un lien YouTube.'],
    ['ton', 'Tonalité', '<span class="bdg k">Am</span>', 'La tonalité de base de la chanson.'],
    [
      'ver',
      'Versions',
      '<span class="bdg vv">' + ic('vers') + '</span>',
      'Plusieurs versions de la chanson sont accessibles : la tienne, celle d’un groupe, celle du catalogue.'
    ],
    [
      'src',
      'Source',
      '<span class="bdg s">UG</span><span class="bdg s">' +
        ic('edit') +
        '</span><span class="bdg s">' +
        ic('ext') +
        '</span>',
      'D’où vient la grille : « UG » pour Ultimate Guitar, un crayon pour une création originale, un lien pour une autre source.'
    ],
    [
      'gri',
      'Grille à compléter',
      '<span class="tag gc" style="margin:0">grille à compléter</span>',
      'La chanson n’a pas encore de grille ni de paroles : c’est celle à remplir en premier.'
    ],
    [
      'txt',
      'Texte seul',
      '<span class="tag tx" style="margin:0">texte seul</span>',
      'La chanson a des paroles mais aucun accord. Une chanson encore vide garde « grille à compléter ».'
    ],
    [
      'acc',
      'Accords seuls',
      '<span class="tag ac" style="margin:0">accords seuls</span>',
      'La chanson a des accords ou une grille mais aucune parole. Une chanson encore vide garde « grille à compléter ».'
    ],
    [
      'par',
      'Dans les paroles',
      '<span class="tag ly" style="margin:0">' + ic('search') + 'dans les paroles</span>',
      'Ta recherche a été trouvée dans les paroles, et non dans le titre ou l’artiste. L’extrait reste affiché.'
    ],
    [
      'esp',
      'Espace',
      '<span class="tag ps" style="margin:0">Chorale</span>',
      'Le groupe ou le catalogue d’où vient la chanson, quand la recherche porte sur Tout.'
    ],
    [
      'cfl',
      'Deux versions à départager',
      '<span class="tag cf" style="margin:0">deux versions à départager</span>',
      'La chanson a changé à deux endroits : il reste à choisir ou à fusionner les deux versions.'
    ],
    [
      'lng',
      'Deux langues',
      '<span class="bdg lg">FR·EN</span>',
      'La chanson existe en deux langues, avec les mêmes accords : sa pastille donne les deux langues.'
    ],
    [
      'tag',
      'Mes tags',
      '<span class="tgp" style="--tgc:#e0822b">en cours</span>',
      'Tes tags perso posés sur la chanson, visibles par toi seul.'
    ],
    [
      'lck',
      'Verrouillée',
      '<span class="tag lk" style="margin:0">' + ic('lock') + '</span>',
      'Un admin du groupe a verrouillé la chanson : les autres membres ne peuvent plus la modifier.'
    ]
  ]);
/* contenu d'une chanson : 'txt' (paroles, aucun accord), 'acc' (accords ou grille, aucune parole), '' sinon
   (vide, mélangée, ou avec une partition) */
function songKind(s) {
  let tx = false,
    ac = false;
  for (const p of s.parts || []) {
    if (p.kind === 'staff') {
      if (!staffEmpty(p)) return '';
      continue;
    }
    for (const l of p.lines || []) {
      if ((l.text || '').trim()) tx = true;
      if ((l.ch && l.ch.length) || (l.cells && l.cells.length)) ac = true;
    }
  }
  return tx && !ac ? 'txt' : ac && !tx ? 'acc' : '';
}
const pastOff = () => String(S.prefs.pastOff || '').split(',');
/* la pastille k est-elle masquée dans la recherche ? */
const pastHid = k => pastOff().includes(k);
function badgesHTML(s, vers, hid) {
  const b = [],
    h = hid || (() => false);
  if (!h('vid') && ytId(s.yt))
    b.push(`<span class="bdg v" title="Vidéo YouTube" aria-label="Vidéo YouTube">${ic('play', 1)}</span>`);
  if (!h('ton') && String(s.key || '').trim())
    b.push(
      `<span class="bdg k" title="Tonalité de base" aria-label="Tonalité ${esc(s.key)}">${esc(s.key)}</span>`
    );
  const n = vers && !h('ver') ? famVers(s.fam || famOf(s.id)).length : 0;
  if (n > 1)
    b.push(`<span class="bdg vv" title="${n} versions" aria-label="${n} versions">${ic('vers')}</span>`);
  if (s.lg && !h('lng')) b.push(lgBadge(s));
  const st = h('src') ? '' : srcTypeOf(s);
  if (st)
    b.push(
      SRC_SITES.some(e => e[0] === st)
        ? `<span class="bdg s" title="Source : ${SRC_LBL[st]}" aria-label="Source : ${SRC_LBL[st]}">${SRC_SITES.find(e => e[0] === st)[2]}</span>`
        : st === 'orig'
          ? `<span class="bdg s" title="Création originale" aria-label="Création originale">${ic('edit')}</span>`
          : `<span class="bdg s" title="Autre source" aria-label="Autre source">${ic('ext')}</span>`
    );
  return b.length ? `<span class="bdgs">${b.join('')}</span>` : '';
}
const isEmptySong = s => s.parts.every(p => (p.kind === 'staff' ? staffEmpty(p) : p.lines.every(lineEmpty)));
const ugLinksIn = t =>
  [
    ...new Set(
      [
        ...String(t || '').matchAll(/https?:\/\/(?:tabs\.|www\.|m\.)?ultimate-guitar\.com\/[^\s"'<>,;]+/gi)
      ].map(m => m[0].replace(/[).]+$/, ''))
    )
  ].filter(ugFromUrl);
const tabKey = u => {
  const m = String(u || '').match(/-(\d+)\/?(?:[?#].*)?$/);
  return m
    ? 'id' + m[1]
    : String(u || '')
        .toLowerCase()
        .replace(/[?#].*$/, '')
        .replace(/\/$/, '');
};
function nextTodo(ex) {
  return [...S.songs.values()]
    .filter(s => s.id !== ex && isEmptySong(s))
    .sort(
      (a, b) =>
        String(a.artist).localeCompare(String(b.artist), 'fr') ||
        String(a.title).localeCompare(String(b.title), 'fr')
    )[0];
}
/* Les « * » collés aux accords des sites (Am*, Cm**) ne sont pas gardés à l'importation. */
function stripChordStars(parts) {
  const fix = c => {
    if (c && typeof c.c === 'string' && /\*+$/.test(c.c) && CH.test(c.c)) c.c = c.c.replace(/\*+$/, '');
  };
  for (const p of parts || []) for (const l of p.lines || []) (l.ch || []).forEach(fix), (l.cells || []).forEach(fix);
  return parts;
}
function parseAny(raw) {
  const links = /\]\(chord:/.test(String(raw || ''));
  if (links) raw = ugChordLinks(raw);
  const r = looksChordPro(raw) ? fromChordPro(raw) : fromPlain(raw, links);
  stripChordStars(r.parts);
  chordOnlyToBars(r.parts);
  const link =
    r.meta.src ||
    (String(raw).match(/https?:\/\/\S*ultimate-guitar\.com\/\S+/i) || [''])[0] ||
    (String(raw).match(/https?:\/\/(?:[a-z0-9-]+\.)*(?:chordie\.com|boiteachansons\.net)\/[^\s"'<>]*/i) || [''])[0];
  if (link && !r.meta.src && srcSiteOf(link) && srcSiteOf(link) !== 'ug' && /^https:/.test(link))
    r.meta.src = link.replace(/[).,;]+$/, '');
  const ug = ugFromUrl(link);
  if (ug) {
    r.ug = ug;
    if (!r.meta.src && /^https:/.test(ug.url)) r.meta.src = ug.url;
    if (!r.meta.title) r.meta.title = ug.title;
    if (!r.meta.artist) r.meta.artist = ug.artist;
  }
  r.empty = r.parts.every(p => p.lines.every(l => !l.text.trim() && !l.ch.length));
  return r;
}
/* Pianiste : le capo (guitare) est ignoré */
function bakeCapo(s) {
  s.capo = 0;
  return s;
}
function buildSong(r, over = {}) {
  const s = emptySong();
  Object.assign(
    s,
    {
      title: r.meta.title || '',
      artist: r.meta.artist || '',
      capo: r.meta.capo || 0,
      bpm: r.meta.bpm || 0,
      sig: r.meta.sig || 4,
      key: r.meta.key || '',
      yt: r.meta.yt || '',
      src: r.meta.src || '',
      srcType: r.meta.srcType || '',
      srcNote: r.meta.srcNote || '',
      notes: r.meta.notes || '',
      parts: r.parts
    },
    over
  );
  if (r.meta.voices && r.meta.voices.length) s.voices = r.meta.voices;
  if (r.meta.lg) s.lg = r.meta.lg;
  lgFix(s);
  s.fl0 = s.fl = detectFlats(s);
  bakeCapo(s);
  return s;
}
const idOk = v => typeof v === 'string' && /^[\w-]{1,60}$/.test(v);
/* ---------- espaces (specs 5.0, § 1 et 2) ----------
   Espace : 'me' (perso), un groupe (identifiant [a-z0-9]{3,20}) ou 'officiel' (le catalogue, un groupe spécial).
   Famille (fam) : identifiant de la toute première chanson. Une originale a id == fam ; une adaptation a
   l'identifiant fam + '__' + espace (une seule par famille et par espace). */
const spOk = v => v === 'me' || (typeof v === 'string' && /^[a-z0-9]{3,20}$/.test(v));
const famOf = id => String(id || '').split('__')[0];
/* espace d'une adaptation, lu sur son identifiant ('' pour une originale) */
const adSpOf = id => {
  const i = String(id || '').indexOf('__');
  return i < 0 ? '' : String(id).slice(i + 2);
};
/* renvoi vers une version : { s: espace, id, u? } (src d'une adaptation, from d'une duplication, ref d'un renvoi) */
function spRefOk(o, u) {
  if (!o || typeof o !== 'object' || !spOk(o.s) || !idOk(o.id)) return null;
  const r = { s: o.s, id: o.id };
  if (u) r.u = +o.u > 0 ? +o.u : 0;
  return r;
}
const CTB_K = ['cree', 'adapte', 'propose', 'publie'];
/* noms affichés seulement (jamais d'adresse) : copie ou adaptation (cp) et contributeurs (ctb, 40 au plus) */
function sanCp(o) {
  if (!o || typeof o !== 'object' || typeof o.by !== 'string' || !o.by.trim()) return null;
  return { by: o.by.trim().slice(0, 60), at: +o.at > 0 ? +o.at : 0 };
}
const sanCtb = a =>
  (Array.isArray(a) ? a : [])
    .filter(x => x && typeof x.n === 'string' && x.n.trim() && CTB_K.includes(x.k))
    .slice(-40)
    .map(x => ({ n: x.n.trim().slice(0, 60), k: x.k }));
/* annotations perso : [{ lid: identifiant de la ligne, part: nom de la partie, txt: texte de la ligne, note }] */
function sanAnn(a) {
  if (!Array.isArray(a)) return [];
  return a
    .filter(x => x && typeof x === 'object' && typeof x.note === 'string' && x.note.trim())
    .slice(0, 500)
    .map(x => ({
      lid: /^[\w-]{1,40}$/.test(String(x.lid)) ? String(x.lid) : '',
      part: typeof x.part === 'string' ? x.part.slice(0, 40) : '',
      txt: typeof x.txt === 'string' ? x.txt.slice(0, 300) : '',
      note: x.note.slice(0, 1000)
    }));
}
function normalizeSong(s) {
  // accepte les anciennes sauvegardes (format « body »)
  if (!s || typeof s !== 'object') return null;
  let out;
  if (Array.isArray(s.parts)) out = { ...emptySong(), ...s };
  else if (typeof s.body === 'string') {
    const r = parseAny(s.body);
    out = buildSong(r, {
      title: String(s.title || r.meta.title || ''),
      artist: String(s.artist || r.meta.artist || ''),
      capo: +s.capo || r.meta.capo || 0,
      fav: !!s.fav,
      notes: String(s.notes || ''),
      src: /^https:\/\//.test(s.src || '') ? s.src : '',
      shift: +s.shift || 0
    });
    out.fl = !!s.fl;
    out.fl0 = !!s.fl0;
  } else return null;
  /* Sécurité : tout fichier importé est considéré comme hostile. On ne garde que les champs connus, avec le bon type. */
  {
    const e = emptySong(),
      I = (v, a, b, d) => {
        v = Math.round(+v);
        return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d;
      },
      T = (v, n) => (typeof v === 'string' ? v.slice(0, n) : ''),
      D = v => {
        v = +v;
        return Number.isFinite(v) && v > 0 ? v : 0;
      };
    const clean = {
      id: out.id,
      title: out.title,
      artist: out.artist,
      parts: out.parts,
      srcType: out.srcType,
      srcNote: out.srcNote,
      capo: I(out.capo, 0, 12, 0),
      bpm: I(out.bpm, 0, 400, 0),
      sig: I(out.sig, 1, 16, 4),
      shift: I(out.shift, -11, 11, 0),
      key: /^[A-G][#b♯♭]?\s*(m|min|mineur|maj|majeur)?$/i.test(T(out.key, 12).trim())
        ? T(out.key, 12).trim()
        : '',
      yt: T(out.yt, 300),
      src: /^https:\/\/[^\s"'<>]+$/i.test(T(out.src, 600)) ? T(out.src, 600) : '',
      notes: T(out.notes, 5000),
      fav: out.fav === true,
      fl0: out.fl0 === true,
      created: D(out.created) || e.created,
      updated: D(out.updated) || e.updated,
      opened: D(out.opened),
      // espaces (5.0) : sp remplace scope ; up (source d'une adaptation) remplace twin. scope, twin et grp
      // (4.x) ne sont lus que par la migration (js/25-groupe.js) : ils disparaissent ici.
      sp: spOk(s.sp) ? s.sp : 'me',
      ...(spRefOk(s.up, true) ? { up: spRefOk(s.up, true) } : {}),
      ...(spRefOk(s.from, true) ? { from: spRefOk(s.from, true) } : {}),
      ...(sanCp(s.cp) ? { cp: sanCp(s.cp) } : {}),
      ...(sanCtb(s.ctb).length ? { ctb: sanCtb(s.ctb) } : {}),
      ...(s.lock === true ? { lock: true } : {}),
      // couche personnelle : ma voix, capo de la vue Guitariste et annotations perso (jamais partagés)
      ...(I(s.gcapo, 0, 11, 0) ? { gcapo: I(s.gcapo, 0, 11, 0) } : {}),
      ...(+s.spd >= 1 && +s.spd <= 10 ? { spd: Math.round(+s.spd * 4) / 4 } : {}),
      ...(T(s.voice, 40).trim() ? { voice: T(s.voice, 40).trim() } : {}),
      ...(sanAnn(s.ann).length ? { ann: sanAnn(s.ann) } : {}),
      ...(lgOk(s.lgv) ? { lgv: s.lgv } : {}),
      ...(typeof plSan === 'function' && plSan(s.pl) ? { pl: plSan(s.pl) } : {}), // journal de jeu (js/42-jeu.js)
      ...(typeof tgSan === 'function' && tgSan(s.tg) ? { tg: tgSan(s.tg) } : {}), // tags perso (js/43-tags.js)
      // chanson en deux langues (js/39-langues.js) : jumelles des lignes remises en forme par lgFix, plus bas
      ...(lgSan(s.lg) ? { lg: lgSan(s.lg) } : {}),
      ...(v => (v.length ? { voices: v } : {}))(vxSanVoices(out.voices))
    };
    // ♯/♭ : toujours l'affichage automatique (autoFl, js/12-partitions.js) ; l'ancien choix à la main est oublié
    clean.fl = autoFl({ ...clean, fl: false });
    out = clean;
  }
  out.srcType = ['ug', 'ch', 'bac', 'orig', 'ext'].includes(out.srcType)
    ? out.srcType
    : srcTypeOf({ ...out, srcType: '' });
  out.srcNote = String(out.srcNote || '').slice(0, 120);
  out.id = typeof s.id === 'string' && /^[\w-]{1,60}$/.test(s.id) ? s.id : 's' + gid();
  // famille et espace lus sur l'identifiant : fam__espace pour une adaptation (ils doivent concorder)
  {
    const a = adSpOf(out.id);
    if (a && !spOk(a)) out.id = famOf(out.id) || 's' + gid();
    else if (a) out.sp = a;
    out.fam = famOf(out.id);
    if (!a) delete out.up; // seule une adaptation a une source
  }
  out.title = String(out.title || 'Sans titre').slice(0, 120);
  out.artist = String(out.artist || '').slice(0, 120);
  const VX = out.voices || [];
  out.parts = out.parts
    .filter(p => p && Array.isArray(p.lines))
    .map(p => ({
      ...vxSanPart(p, VX),
      ...(p.kind === 'staff' ? { kind: 'staff', staff: sanStaff(p.staff) } : {}),
      ...(typeof p.mod === 'string' && /^[A-G][#b♯♭]?m?$/.test(p.mod) ? { mod: p.mod } : {}),
      ...(p.rep > 1 ? { rep: Math.min(99, p.rep | 0) } : {}),
      id: /^[\w-]{1,40}$/.test(String(p.id)) ? String(p.id) : 'p' + gid(),
      name: String(p.name || 'Partie').slice(0, 40),
      type: PT[p.type] ? p.type : 'autre',
      t: typeof p.t === 'number' && p.t >= 0 ? p.t : null,
      ...(typeof p.tb === 'number' && p.tb >= 0 ? { tb: p.tb } : {}),
      lines: p.lines.filter(Boolean).map(l => ({
        id: /^[\w-]{1,40}$/.test(String(l.id)) ? String(l.id) : 'l' + gid(),
        k: ['l', 'tab', 'cmt', 'bars'].includes(l.k) ? l.k : 'l',
        ...(l.k === 'bars'
          ? {
              cells: (Array.isArray(l.cells) ? l.cells : [])
                .filter(c => c && typeof c.c === 'string')
                .slice(0, 400)
                .map(c => ({ c: normNC(c.c.slice(0, 16)), b: Math.max(0.25, Math.min(64, +c.b || 4)) }))
            }
          : {}),
        ...(l.rep > 1 ? { rep: Math.min(99, l.rep | 0) } : {}),
        ...(l.blk > 1 && l.brep > 1 ? { blk: Math.min(60, l.blk | 0), brep: Math.min(99, l.brep | 0) } : {}),
        text: String(l.text || ''),
        ch: Array.isArray(l.ch)
          ? l.ch
              .filter(c => c && typeof c.c === 'string' && c.p >= 0)
              .map(c => ({ p: Math.floor(c.p), c: normNC(c.c.slice(0, 16)) }))
          : [],
        note: String(l.note || ''),
        ...((l.k || 'l') === 'l' && tmSan(l.tm) ? { tm: tmSan(l.tm) } : {}),
        ...((l.k || 'l') === 'l' && tmSan(l.tm) && wdSan(l.wd, l.text) ? { wd: wdSan(l.wd, l.text) } : {}),
        ...vxSanLine(l, VX),
        ...(l.tw && typeof l.tw === 'object'
          ? { tw: { ...l.tw, vx: vxSanLine({ k: 'l', vx: l.tw.vx }, VX).vx } }
          : {})
      }))
    }));
  out.parts.forEach(p => {
    p.lines = p.lines.filter(l => l.k !== 'tab');
  });
  out.parts = out.parts.filter(p => p.lines.length || p.t != null || p.kind === 'staff');
  if (!out.parts.length) out.parts = finishParts([]);
  lgFix(out);
  bakeCapo(out);
  return out;
}
