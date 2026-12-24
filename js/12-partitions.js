/* ---------- PARTITIONS (portées) : modèle, ABC, son ---------- */
/* Une partie « partition » : p.kind='staff', p.staff={two:bool, rh:[ev], lh:[ev]}
   ev = {p:[midi…] (vide = silence), d:durée en 1/16 (1,2,3,4,6,8,12,16), t:1 si triolet, g:groupe, tie:bool, c:'chiffrage'} */
const DURS = [16, 12, 8, 6, 4, 3, 2, 1];
function durIcon(d, rest) {
  const base = d === 12 ? 8 : d === 6 ? 4 : d === 3 ? 2 : d,
    dot = base !== d;
  if (rest)
    return `<svg class="nv" viewBox="0 0 20 28" aria-hidden="true"><path d="M8 4l5 6-4 4 5 6c-3-1-6 0-5 4-3-3-1-7 2-6L6 12l4-4z" fill="currentColor"/>${dot ? '<circle cx="17" cy="16" r="1.8" fill="currentColor"/>' : ''}</svg>`;
  const head =
    base >= 8
      ? '<ellipse cx="7" cy="21" rx="4.6" ry="3.4" fill="none" stroke="currentColor" stroke-width="1.8" transform="rotate(-20 7 21)"/>'
      : '<ellipse cx="7" cy="21" rx="4.6" ry="3.4" fill="currentColor" transform="rotate(-20 7 21)"/>';
  const stem =
    base < 16 ? '<line x1="11.2" y1="20" x2="11.2" y2="3" stroke="currentColor" stroke-width="1.6"/>' : '';
  const fl = base <= 2 ? '<path d="M11.2 3c1 4 6 5 4 11 0-4-2-5-4-6" fill="currentColor"/>' : '';
  const fl2 = base === 1 ? '<path d="M11.2 8c1 4 6 5 4 11 0-4-2-5-4-6" fill="currentColor"/>' : '';
  return `<svg class="nv" viewBox="0 0 20 28" aria-hidden="true">${head}${stem}${fl}${fl2}${dot ? '<circle cx="16" cy="22" r="1.8" fill="currentColor"/>' : ''}</svg>`;
}
const evTicks = e => (e.t ? e.d * 2 : e.d * 3); /* 1 noire = 12 ticks */
const barTicks = sig => (sig || 4) * 12;
const MAJ5 = {
  C: 0,
  G: 1,
  D: 2,
  A: 3,
  E: 4,
  B: 5,
  'F#': 6,
  'C#': 7,
  F: -1,
  Bb: -2,
  Eb: -3,
  Ab: -4,
  Db: -5,
  Gb: -6,
  Cb: -7
};
const MIN5 = {
  A: 0,
  E: 1,
  B: 2,
  'F#': 3,
  'C#': 4,
  'G#': 5,
  'D#': 6,
  'A#': 7,
  D: -1,
  G: -2,
  C: -3,
  F: -4,
  Bb: -5,
  Eb: -6,
  Ab: -7
};
function keyFifths(key) {
  const m = String(key || '')
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .match(/^([A-G][#b]?)(m(?!aj))?/);
  if (!m) return { f: 0, abc: 'C' };
  const tb = m[2] ? MIN5 : MAJ5,
    f = tb[m[1]];
  if (f === undefined) return { f: 0, abc: 'C' };
  return { f, abc: m[1] + (m[2] ? 'm' : '') };
}
function keySigMap(f) {
  const o = {};
  'FCGDAEB'
    .split('')
    .slice(0, Math.max(0, f))
    .forEach(l => (o[l] = 1));
  'BEADGCF'
    .split('')
    .slice(0, Math.max(0, -f))
    .forEach(l => (o[l] = -1));
  return o;
}
const PC_SH = [
  ['C', 0],
  ['C', 1],
  ['D', 0],
  ['D', 1],
  ['E', 0],
  ['F', 0],
  ['F', 1],
  ['G', 0],
  ['G', 1],
  ['A', 0],
  ['A', 1],
  ['B', 0]
];
const PC_FL = [
  ['C', 0],
  ['D', -1],
  ['D', 0],
  ['E', -1],
  ['E', 0],
  ['F', 0],
  ['G', -1],
  ['G', 0],
  ['A', -1],
  ['A', 0],
  ['B', -1],
  ['B', 0]
];
const LET_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function spell(m, flats) {
  const [L, a] = (flats ? PC_FL : PC_SH)[((m % 12) + 12) % 12];
  const oct = Math.floor((m - a) / 12) - 1;
  return { L, a, oct };
}
function abcPitch(L, oct) {
  if (oct >= 5) return L.toLowerCase() + "'".repeat(oct - 5);
  return L + ','.repeat(Math.max(0, 4 - oct));
}
const FR_L = { C: 'Do', D: 'Ré', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
function frNote(m, flats) {
  const { L, a, oct } = spell(m, flats);
  return FR_L[L] + (a > 0 ? '♯' : a < 0 ? '♭' : '') + (oct - 1);
} /* convention française : Do3 = do central */

/* découpe les valeurs qui débordent de la mesure (notes liées) */
function splitDur(u) {
  const out = [];
  for (const d of DURS) {
    while (u >= d) {
      out.push(d);
      u -= d;
    }
  }
  return out;
}
function normVoice(evs, sig) {
  const bar = barTicks(sig),
    out = [];
  let acc = 0;
  for (const e of evs) {
    const tk = evTicks(e),
      pos = acc % bar;
    if (!e.t && pos + tk > bar && (bar - pos) % 3 === 0) {
      const first = splitDur((bar - pos) / 3),
        rest = splitDur(e.d - (bar - pos) / 3);
      const parts = first.concat(rest);
      parts.forEach((d, i) =>
        out.push({ ...e, d, tie: i < parts.length - 1 ? true : e.tie, c: i === 0 ? e.c : '' })
      );
      acc += tk;
      continue;
    }
    out.push(e);
    acc += tk;
  }
  return out;
}

/* génération ABC d'une voix ; map = positions de chaque évènement dans le texte */
function voiceAbc(evs, sig, f, base) {
  const bar = barTicks(sig),
    beat = 12,
    ks = keySigMap(f),
    flats = f < 0;
  let out = '',
    acc = 0,
    state = {},
    nextBar = bar;
  const map = [];
  evs.forEach((e, i) => {
    if (acc >= nextBar) {
      out += ' | ';
      state = {};
      while (nextBar <= acc) nextBar += bar;
    } else if (acc > 0 && acc % beat === 0) out += ' ';
    if (e.t && (i === 0 || !evs[i - 1].t || evs[i - 1].g !== e.g)) out += '(3';
    const s0 = base + out.length;
    if (e.c) out += '"' + e.c.replace(/"/g, '') + '"';
    const note = m => {
      const { L, a, oct } = spell(m, flats),
        k = L + oct,
        cur = k in state ? state[k] : ks[L] || 0;
      let acs = '';
      if (cur !== a) {
        acs = a > 0 ? '^' : a < 0 ? '_' : '=';
        state[k] = a;
      }
      return acs + abcPitch(L, oct);
    };
    if (!e.p.length) out += 'z';
    else if (e.p.length === 1) out += note(e.p[0]);
    else
      out +=
        '[' +
        [...e.p]
          .sort((x, y) => x - y)
          .map(note)
          .join('') +
        ']';
    out += (e.d !== 1 ? e.d : '') + (e.tie && e.p.length ? '-' : '');
    map.push({ s: s0, e: base + out.length, i });
    acc += evTicks(e);
  });
  if (acc > 0) out += ' |]';
  return { abc: out, map };
}
/* o.noCh : sans les symboles d'accords (vue Chanteur) ; o.only : 'rh' ou 'lh', une seule voix (« Seulement ma
   voix »). Les paroles st.w[v] (« w: » en ABC) suivent la ligne de leur voix : abcjs les place sous les notes. */
function staffAbc(st, o) {
  const sig = o.sig || 4,
    { f, abc: K } = keyFifths(o.key),
    W = st.w || {};
  let h = `X:1\nM:${sig}/4\nL:1/16\n`;
  if (o.bpm) h += `Q:1/4=${o.bpm}\n`;
  const maps = { rh: [], lh: [] };
  const evs = v => (o.noCh ? st[v].map(e => (e.c ? { ...e, c: '' } : e)) : st[v]);
  const wl = v => (W[v] ? `\nw: ${W[v]}` : '');
  if (!st.two || o.only) {
    const v0 = o.only || 'rh';
    h += `K:${K} clef=${v0 === 'lh' ? 'bass' : 'treble'}\n`;
    const v = voiceAbc(evs(v0), sig, f, h.length);
    maps[v0] = v.map;
    return { abc: h + (v.abc || `z${sig * 4} |]`) + wl(v0), maps };
  }
  h += `%%staves {RH LH}\nK:${K}\nV:RH clef=treble\n`;
  const r = voiceAbc(evs('rh'), sig, f, h.length);
  h += (r.abc || `z${sig * 4} |]`) + wl('rh') + `\nV:LH clef=bass\n`;
  const l = voiceAbc(evs('lh'), sig, f, h.length);
  maps.rh = r.map;
  maps.lh = l.map;
  return { abc: h + (l.abc || `z${sig * 4} |]`) + wl('lh'), maps };
}

/* lecture d'un texte ABC (sous-ensemble courant) → portée */
function parseAbc(txt) {
  const lines = String(txt || '')
    .replace(/\r/g, '')
    .split('\n');
  let L = 2,
    key = 'C',
    sig = 0,
    voices = {},
    order = [],
    cur = null,
    clefs = {};
  const body = [],
    lyr = {};
  for (const raw of lines) {
    const ln = raw.replace(/%.*$/, '').trim();
    if (!ln) continue;
    let m;
    if ((m = ln.match(/^L:\s*(\d+)\/(\d+)/))) {
      L = (16 * +m[1]) / +m[2];
      continue;
    }
    if ((m = ln.match(/^M:\s*(\d+)\/(\d+)/))) {
      sig = Math.round((+m[1] * 4) / +m[2]) || 4;
      continue;
    }
    if (/^M:\s*C\|?/.test(ln)) {
      sig = 4;
      continue;
    }
    if ((m = ln.match(/^K:\s*([A-G][#b]?m?)/))) {
      key = m[1];
      if (/clef=bass/.test(ln) && !cur) clefs._default = 'bass';
      continue;
    }
    if ((m = ln.match(/^V:\s*(\S+)(.*)$/))) {
      cur = m[1];
      if (!voices[cur]) {
        voices[cur] = '';
        order.push(cur);
      }
      if (/clef=bass/.test(m[2])) clefs[cur] = 'bass';
      continue;
    }
    if ((m = ln.match(/^w:\s*(.*)$/))) {
      const k = cur || '_';
      lyr[k] = ((lyr[k] || '') + ' ' + m[1]).trim();
      continue;
    }
    if (/^[A-Za-z]:/.test(ln) || /^%%/.test(ln)) continue;
    const inl = ln.match(/^\[V:\s*(\S+?)\]\s*(.*)$/);
    if (inl) {
      cur = inl[1];
      if (!voices[cur]) {
        voices[cur] = '';
        order.push(cur);
      }
      voices[cur] += ' ' + inl[2];
      continue;
    }
    if (cur) {
      voices[cur] += ' ' + ln;
    } else body.push(ln);
  }
  if (!order.length) {
    voices._ = body.join(' ');
    order.push('_');
    if (clefs._default) clefs._ = 'bass';
  }
  const f = keyFifths(key).f,
    ks = keySigMap(f);
  const parseVoice = src => {
    const evs = [];
    let state = {},
      tri = 0,
      gid2 = 0,
      chs = '',
      i = 0;
    const s = src;
    const dur = () => {
      let m = s.slice(i).match(/^(\d*)(\/*)(\d*)/);
      i += m[0].length;
      let n = m[1] ? +m[1] : 1,
        dd = 1;
      if (m[2]) {
        dd = m[3] ? +m[3] : Math.pow(2, m[2].length);
      }
      const u = (L * n) / dd;
      return Math.max(1, Math.round(u));
    };
    const pitch = () => {
      const m = s.slice(i).match(/^([_^=]{0,2})([A-Ga-g])([,']*)/);
      if (!m) return null;
      i += m[0].length;
      const Lt = m[2].toUpperCase();
      let oct = m[2] === Lt ? 4 : 5;
      for (const c of m[3]) oct += c === ',' ? -1 : 1;
      const k = Lt + oct;
      let a;
      if (m[1]) {
        a = m[1] === '^^' ? 2 : m[1] === '__' ? -2 : m[1] === '^' ? 1 : m[1] === '_' ? -1 : 0;
        state[k] = a;
      } else a = k in state ? state[k] : ks[Lt] || 0;
      return 12 * (oct + 1) + LET_PC[Lt] + a;
    };
    const push = (p, d) => {
      const e = { p, d, t: 0, g: '', tie: false, c: chs };
      chs = '';
      if (tri > 0) {
        e.t = 1;
        e.g = 'g' + gid2;
        tri--;
      }
      if (!DURS.includes(e.d)) {
        const parts = splitDur(e.d);
        parts.forEach((x, j) =>
          evs.push({ ...e, d: x, tie: j < parts.length - 1 || e.tie, c: j ? '' : e.c })
        );
        return;
      }
      evs.push(e);
    };
    while (i < s.length) {
      const c = s[i];
      if (c === '"') {
        const j = s.indexOf('"', i + 1);
        if (j < 0) break;
        const t = s.slice(i + 1, j);
        if (/^[A-G]/.test(t)) chs = t.slice(0, 16);
        i = j + 1;
        continue;
      }
      if (c === '(' && /^\(3/.test(s.slice(i))) {
        tri = 3;
        gid2++;
        i += 2;
        continue;
      }
      if (c === '|' || c === ':' || c === ']') {
        state = {};
        i++;
        continue;
      }
      if (c === '-') {
        if (evs.length) evs[evs.length - 1].tie = true;
        i++;
        continue;
      }
      if (c === '[') {
        const j = s.indexOf(']', i);
        if (j < 0) break;
        const inner = s.slice(i + 1, j);
        if (/^[A-Za-z]:/.test(inner)) {
          i = j + 1;
          continue;
        }
        i++;
        const ps = [];
        while (i < j) {
          const p = pitch();
          if (p === null) {
            i++;
            continue;
          }
          dur();
          ps.push(p);
        }
        i = j + 1;
        const d = dur();
        push(
          [...new Set(ps)].sort((a, b) => a - b),
          d
        );
        continue;
      }
      if (c === 'z' || c === 'x') {
        i++;
        push([], dur());
        continue;
      }
      if (/[_^=A-Ga-g]/.test(c)) {
        const p = pitch();
        if (p === null) {
          i++;
          continue;
        }
        push([p], dur());
        continue;
      }
      if (c === '>' && evs.length) {
        i++;
        const prev = evs[evs.length - 1];
        const nd = Math.round(prev.d * 1.5);
        if (DURS.includes(nd)) prev.d = nd;
        continue;
      }
      i++;
    }
    return evs;
  };
  const vs = order.map(v => ({ v, evs: parseVoice(voices[v]), bass: clefs[v] === 'bass', w: lyr[v] || '' }));
  let st;
  if (vs.length >= 2) st = { two: true, rh: vs[0].evs, lh: vs[1].evs, w: { rh: vs[0].w, lh: vs[1].w } };
  else if (vs[0] && vs[0].bass) st = { two: true, rh: [], lh: vs[0].evs, w: { lh: vs[0].w } };
  else st = { two: false, rh: vs[0] ? vs[0].evs : [], lh: [], w: { rh: vs[0] ? vs[0].w : '' } };
  return { staff: sanStaffW(st), sig, key };
}

function transposeStaff(st, d, fl) {
  if (!st) return;
  for (const v of ['rh', 'lh'])
    st[v] = st[v].map(e => ({
      ...e,
      p: e.p.map(m => Math.max(21, Math.min(108, m + d))),
      c: e.c && CH.test(e.c) ? trChord(e.c, d, fl) : e.c
    }));
}
function sanStaff(st) {
  const ev = e => ({
    p: Array.isArray(e && e.p)
      ? e.p.filter(m => Number.isInteger(m) && m >= 21 && m <= 108).slice(0, 10)
      : [],
    d: DURS.includes(e && e.d) ? e.d : 4,
    t: e && e.t ? 1 : 0,
    g: String((e && e.g) || '').slice(0, 20),
    tie: !!(e && e.tie),
    c: String((e && e.c) || '').slice(0, 16)
  });
  st = st || {};
  return sanStaffW({
    two: !!st.two,
    rh: Array.isArray(st.rh) ? st.rh.slice(0, 2000).map(ev) : [],
    lh: Array.isArray(st.lh) ? st.lh.slice(0, 2000).map(ev) : [],
    w: st.w
  });
}
/* paroles sous les notes : st.w = {rh?, lh?}, une ligne de texte par voix (absent quand il n'y en a pas) */
const stfW = t =>
  typeof t === 'string'
    ? t
        .replace(/[\r\n%]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 2000)
    : '';
function sanStaffW(st) {
  const w = {};
  for (const v of ['rh', 'lh']) if (stfW(st.w && st.w[v])) w[v] = stfW(st.w[v]);
  if (Object.keys(w).length) st.w = w;
  else delete st.w;
  return st;
}
const staffEmpty = p => !p.staff || (!p.staff.rh.length && !p.staff.lh.length);

/* son : les deux mains, au tempo de la chanson */
let staffPlayStop = null;
function playStaff(st, bpm, shift) {
  try {
    if (staffPlayStop) {
      staffPlayStop();
      return false;
    }
    MET.ac = MET.ac || new (window.AudioContext || window.webkitAudioContext)();
    const a = MET.ac;
    a.resume();
    const spt = 60 / (bpm || 90) / 12,
      t0 = a.currentTime + 0.08,
      notes = [];
    let end = 0;
    for (const v of ['rh', 'lh']) {
      let t = 0,
        prev = null;
      const open = {};
      for (const e of st[v]) {
        const dur = evTicks(e) * spt;
        for (const m of e.p) {
          if (prev && prev.tie && prev.p.includes(m) && open[m]) {
            open[m].dur += dur;
          } else {
            const n = { m: m + (shift || 0), start: t, dur };
            notes.push(n);
            open[m] = n;
          }
        }
        for (const k of Object.keys(open)) if (!e.p.includes(+k)) delete open[k];
        prev = e;
        t += dur;
      }
      end = Math.max(end, t);
    }
    const nodes = [];
    for (const n of notes)
      nodes.push(softNote(a, 440 * Math.pow(2, (n.m - 69) / 12), t0 + n.start, n.dur, 1));
    const timer = setTimeout(
      () => {
        staffPlayStop = null;
        document.dispatchEvent(new Event('staffplayend'));
      },
      (end + 0.3) * 1000
    );
    staffPlayStop = () => {
      nodes.forEach(o => {
        try {
          o.stop();
        } catch (e) {}
      });
      clearTimeout(timer);
      staffPlayStop = null;
      document.dispatchEvent(new Event('staffplayend'));
    };
    return true;
  } catch (e) {
    toast('Son indisponible');
    return false;
  }
}
/* Synthé doux (remplace le son triangle) : timbre au choix dans Réglages */
function sbBus(a) {
  if (a.__bus) return a.__bus;
  const c = a.createDynamicsCompressor();
  c.threshold.value = -18;
  c.knee.value = 12;
  c.ratio.value = 4;
  c.attack.value = 0.005;
  c.release.value = 0.2;
  const g = a.createGain();
  g.gain.value = 0.75;
  c.connect(g).connect(a.destination);
  a.__bus = c;
  return c;
}
function softNote(a, f, t, dur, vel) {
  vel = (vel || 1) * Math.min(1, Math.pow(262 / f, 0.35)) * 0.32;
  const tb = S.prefs.timbre || 'doux',
    bus = sbBus(a),
    out = a.createGain(),
    lp = a.createBiquadFilter(),
    osc = [];
  lp.type = 'lowpass';
  lp.Q.value = 0.3;
  const add = (type, mul, gv, det) => {
    const o = a.createOscillator(),
      g = a.createGain();
    o.type = type;
    o.frequency.value = f * mul;
    if (det) o.detune.value = det;
    g.gain.value = gv;
    o.connect(g).connect(lp);
    osc.push(o);
  };
  let att = 0.012,
    sus = 0.35,
    dec = 0.9,
    rel = 0.18;
  if (tb === 'epiano') {
    add('sine', 1, 1, 0);
    add('sine', 2, 0.18, 3);
    add('sine', 4, 0.05, -4);
    lp.frequency.value = Math.min(4200, f * 6);
    att = 0.006;
    sus = 0.3;
    dec = 1.1;
    rel = 0.25;
  } else if (tb === 'feutre') {
    add('sine', 1, 1, 0);
    add('sine', 2, 0.07, 0);
    lp.frequency.value = Math.min(1800, f * 3);
    att = 0.025;
    sus = 0.45;
    dec = 1.4;
    rel = 0.3;
  } else {
    add('sine', 1, 1, 0);
    add('triangle', 1, 0.25, 0);
    add('sine', 2, 0.12, 0);
    lp.frequency.value = Math.min(2600, f * 4);
    lp.frequency.setValueAtTime(Math.min(5000, f * 8), t);
    lp.frequency.exponentialRampToValueAtTime(Math.min(2600, f * 3), t + 0.25);
  }
  lp.connect(out).connect(bus);
  const g = out.gain,
    end = t + Math.max(0.08, dur);
  g.setValueAtTime(0, t);
  g.linearRampToValueAtTime(vel, t + att);
  g.setTargetAtTime(vel * sus, t + att, dec / 3);
  const ve =
    end <= t + att
      ? vel * Math.max(0.05, (end - t) / att)
      : vel * sus + (vel - vel * sus) * Math.exp(-(end - t - att) / (dec / 3));
  g.setValueAtTime(ve, end);
  g.setTargetAtTime(0, end, rel / 3);
  osc.forEach(o => {
    o.start(t);
    o.stop(end + rel * 2);
  });
  return {
    stop() {
      osc.forEach(o => {
        try {
          o.stop();
        } catch (e) {}
      });
    }
  };
}
function playKey(m, dur = 0.4) {
  try {
    MET.ac = MET.ac || new (window.AudioContext || window.webkitAudioContext)();
    const a = MET.ac;
    a.resume();
    softNote(a, 440 * Math.pow(2, (m - 69) / 12), a.currentTime + 0.01, dur, 1);
  } catch (e) {}
}

/* abcjs 6.4.4 (bibliothèque libre de rendu musical), hébergée dans le dépôt (lib/) et chargée au premier usage.
   L'empreinte SRI bloque le chargement si le fichier a été modifié. Pour mettre abcjs à jour :
   remplacer lib/abcjs-basic-min.js puis recalculer l'empreinte :
   echo "sha384-$(openssl dgst -sha384 -binary lib/abcjs-basic-min.js | base64 -w0)" */
const ABCJS_SRC = 'lib/abcjs-basic-min.js';
const ABCJS_SRI = 'sha384-sk+P5M5THZ2+cNNE7wQUEAwkU+812jPeru2bG637mOeCRxiCbs2hD05PdpeqFhjh';
let abcjsP = null;
function loadAbcjs() {
  if (window.ABCJS) return Promise.resolve(window.ABCJS);
  if (abcjsP) return abcjsP;
  abcjsP = new Promise((res, rej) => {
    const fail = () => {
      sc.remove();
      abcjsP = null;
      rej(new Error('abcjs'));
    };
    const sc = document.createElement('script');
    sc.src = ABCJS_SRC;
    sc.integrity = ABCJS_SRI;
    sc.onload = () => (window.ABCJS ? res(window.ABCJS) : fail());
    sc.onerror = fail;
    document.head.appendChild(sc);
  });
  return abcjsP;
}
async function renderAbcInto(el, abc, opt = {}) {
  if (!el) return;
  try {
    const A = await loadAbcjs();
    if (!el.isConnected) return;
    el.innerHTML = '';
    A.renderAbc(el, abc, {
      responsive: 'resize',
      add_classes: true,
      paddingtop: 4,
      paddingbottom: 4,
      paddingleft: 4,
      paddingright: 4,
      visualTranspose: opt.tr || 0,
      ...(opt.sw
        ? { staffwidth: opt.sw, wrap: { minSpacing: 1.8, maxSpacing: 2.7, preferredMeasuresPerLine: 4 } }
        : {}),
      clickListener: opt.click || undefined,
      selectionColor: '#e0a000'
    });
  } catch (e) {
    el.innerHTML = `<p class="sm">Portée indisponible : il faut une connexion la première fois pour charger l\u2019affichage des partitions.</p><pre class="abcraw">${esc(abc)}</pre>`;
  }
}

/* ---------- éditeur de partition (dans l'éditeur de chanson) ---------- */
const rawKey = s => s.key || songKey({ ...s, shift: 0, fl: s.fl0 });
function autoFl(s) {
  const sh = s.shift || 0;
  if (!sh) return !!s.fl0;
  const m = String(rawKey(s) || '').match(KEYRE);
  if (!m) return !!s.fl;
  const i = IDX[m[1].replace('♯', '#').replace('♭', 'b')];
  if (i == null) return !!s.fl;
  const j = (((i + sh) % 12) + 12) % 12,
    t = m[2] ? MIN5 : MAJ5,
    fa = t[SH[j]],
    fb = t[FL[j]];
  if (SH[j] === FL[j]) return (fa || 0) < 0;
  const da = fa == null ? 99 : Math.abs(fa),
    db = fb == null ? 99 : Math.abs(fb);
  return db < da || (db === da && !!m[2]);
}
function effKey(s, pi) {
  let k = rawKey(s);
  for (let i = 0; i <= pi && i < s.parts.length; i++) if (s.parts[i].mod) k = s.parts[i].mod;
  return k;
}
const stfOpts = (s, pi) => ({
  sig: s.sig || 4,
  key: pi == null ? rawKey(s) : effKey(s, pi),
  bpm: s.bpm || 0
});
function newStaffPart(name = 'Intro', type = 'intro') {
  const p = newPart(name, type);
  p.kind = 'staff';
  p.staff = { two: true, rh: [], lh: [] };
  p.lines = [];
  return p;
}
function stfVoice() {
  const p = E.draft.parts[S.stf.pi];
  return p && p.staff ? p.staff[S.stf.v] : [];
}
function stfState(pi) {
  return {
    pi,
    v: 'rh',
    cur: (E.draft.parts[pi].staff.rh || []).length,
    dur: 4,
    dot: false,
    chord: false,
    chordIdx: -1,
    tri: 0,
    trig: '',
    oct: { rh: 4, lh: 2 }
  };
}
const stfDur = () => (S.stf.dot ? S.stf.dur * 1.5 : S.stf.dur);
function staffCardHTML(p, pi) {
  const act = S.stf && S.stf.pi === pi;
  return `<div class="stfw" data-pi="${pi}"><div class="stfr" id="stfr-${pi}"><p class="sm" style="color:#555">Chargement de la portée…</p></div>${act ? stfControlsHTML(p, pi) : `<div class="row" style="margin-top:8px"><button class="btn acc" data-a="stfedit" data-pi="${pi}">${ic('edit')}Écrire la partition</button><button class="btn" data-a="stfplay" data-pi="${pi}">${ic('play', 1)}Écouter</button><button class="btn" data-a="stfabc" data-pi="${pi}">Texte ABC</button></div>`}${stfSingHTML(p, pi)}</div>`;
}
function stfControlsHTML(p, pi) {
  const st = p.staff,
    F = S.stf,
    v = F.v,
    evs = st[v],
    flats = keyFifths(effKey(E.draft, pi)).f < 0;
  const bar = barTicks(E.draft.sig);
  let acc = 0,
    chips = '',
    nb = bar;
  evs.forEach((e, i) => {
    if (i === F.cur) chips += '<span class="caret" id="caret"></span>';
    if (acc >= nb) {
      chips += '<span class="bar"></span>';
      while (nb <= acc) nb += bar;
    }
    const nm = e.p.length ? e.p.map(m => frNote(m, flats)).join(' ') : 'Silence';
    chips += `<button class="chip ${i === F.cur - 1 ? 'sel' : ''}" data-a="stfchip" data-i="${i}"><small>${esc(e.c || ' ')}</small>${e.t ? '³' : ''}${durIcon(e.d, !e.p.length)} ${esc(nm)}${e.tie ? ' ‿' : ''}</button>`;
    acc += evTicks(e);
  });
  if (F.cur >= evs.length) chips += '<span class="caret" id="caret"></span>';
  const base = 12 * (F.oct[v] + 1),
    prev = evs[F.cur - 1],
    hl = new Set(prev ? prev.p : []);
  const wk = 24,
    H = 104,
    bh = 64,
    bw = 15,
    whites = [0, 2, 4, 5, 7, 9, 11],
    blacks = [
      [1, 1],
      [3, 2],
      [6, 4],
      [8, 5],
      [10, 6]
    ];
  let w = '',
    b = '';
  for (let o = 0; o < 2; o++) {
    whites.forEach((n, i) => {
      const m = base + o * 12 + n,
        x = (o * 7 + i) * wk;
      w +=
        `<rect class="kw ${hl.has(m) ? 'h' : ''}" x="${x}" y="0" width="${wk}" height="${H}" rx="2" data-a="stfkey" data-m="${m}"/>` +
        (n === 0 ? `<text x="${x + wk / 2}" y="${H - 8}">${esc(frNote(m, flats))}</text>` : '');
    });
    blacks.forEach(([n, after]) => {
      const m = base + o * 12 + n,
        x = (o * 7 + after) * wk - bw / 2;
      b += `<rect class="kb ${hl.has(m) ? 'h' : ''}" x="${x}" y="0" width="${bw}" height="${bh}" rx="2" data-a="stfkey" data-m="${m}"/>`;
    });
  }
  {
    const m = base + 24,
      x = 14 * wk;
    w += `<rect class="kw ${hl.has(m) ? 'h' : ''}" x="${x}" y="0" width="${wk}" height="${H}" rx="2" data-a="stfkey" data-m="${m}"/><text x="${x + wk / 2}" y="${H - 8}">${esc(frNote(m, flats))}</text>`;
  }
  const durB = [16, 8, 4, 2, 1]
    .map(
      d =>
        `<button data-a="stfdur" data-d="${d}" class="${F.dur === d ? 'on' : ''}" aria-label="${{ 16: 'Ronde', 8: 'Blanche', 4: 'Noire', 2: 'Croche', 1: 'Double croche' }[d]}">${durIcon(d)}</button>`
    )
    .join('');
  return `<div class="segm" style="margin-top:8px"><button data-a="stftwo" data-v="0" class="${st.two ? '' : 'on'}">1 portée (sol)</button><button data-a="stftwo" data-v="1" class="${st.two ? 'on' : ''}">2 portées (sol + fa)</button></div>
  ${st.two ? `<div class="segm"><button data-a="stfv" data-v="rh" class="${v === 'rh' ? 'on' : ''}">Main droite</button><button data-a="stfv" data-v="lh" class="${v === 'lh' ? 'on' : ''}">Main gauche</button></div>` : ''}
  <div class="strip" id="strip">${chips || ''}</div>
  <div class="durs">${durB}<button data-a="stfdot" class="${F.dot ? 'on' : ''}" aria-label="Note pointée">•</button><button data-a="stfrest" aria-label="Silence">${durIcon(4, true)}</button></div>
  <div class="stools"><button data-a="stfchord" class="${F.chord ? 'on' : ''}">Accord</button><button data-a="stftie" class="${prev && prev.tie ? 'on' : ''}">Liaison</button><button data-a="stftri" class="${F.tri ? 'on' : ''}">Triolet${F.tri ? ' (' + F.tri + ')' : ''}</button><button data-a="stfsym">Chiffrage</button></div>
  <div class="stools nav"><button data-a="stfl" aria-label="Curseur à gauche">${ic('back')}</button><button data-a="stfr" aria-label="Curseur à droite">${ic('right')}</button><button data-a="stfdel" aria-label="Effacer la note avant le curseur">⌫</button><button data-a="stfplay" data-pi="${pi}">${ic('play', 1)}</button></div>
  <div class="kbd"><button data-a="stfoct" data-d="-1" aria-label="Octave plus grave">‹</button><svg viewBox="0 0 ${15 * wk} ${H}" role="img" aria-label="Clavier de saisie">${w}${b}</svg><button data-a="stfoct" data-d="1" aria-label="Octave plus aiguë">›</button></div>
  <p class="sm" style="margin:6px 0">${F.chord ? 'Mode accord : chaque touche s’ajoute à la même note. Retouche « Accord » pour finir.' : 'Choisis une durée puis touche une note. ◀ ▶ déplacent le curseur jaune.'}</p>
  <label class="f" for="stfw-${pi}">Paroles sous les notes${st.two ? ' (' + STF_VN[v].toLowerCase() + ')' : ''}</label><input type="text" id="stfw-${pi}" class="stfwin" data-pi="${pi}" data-v="${v}" value="${esc((st.w && st.w[v]) || '')}" placeholder="Une syllabe par note : je t’ai cher-ché par-tout" autocomplete="off" spellcheck="false">
  <div class="row" style="margin-top:8px"><button class="btn" data-a="stfabc" data-pi="${pi}">Texte ABC</button><button class="btn acc" data-a="stfdone" style="margin-left:auto">${ic('check')}Terminé</button></div>`;
}
function rStaffCard(pi) {
  const p = E.draft.parts[pi],
    w = $(`#ebody .stfw[data-pi="${pi}"]`);
  if (!p || !w) return;
  if (S.stf && S.stf.pi === pi) {
    const len = p.staff[S.stf.v].length;
    S.stf.cur = clamp(S.stf.cur, 0, len);
  }
  const tmp = document.createElement('div');
  tmp.innerHTML = staffCardHTML(p, pi);
  w.replaceWith(tmp.firstElementChild);
  renderStaffEdit(pi);
  const c = $('#caret');
  if (c) c.scrollIntoView({ block: 'nearest', inline: 'center' });
}
function renderStaffEdit(pi) {
  const p = E.draft.parts[pi];
  if (!p || p.kind !== 'staff') return;
  const r = staffAbc(p.staff, stfOpts(E.draft, pi));
  renderAbcInto($('#stfr-' + pi), r.abc, {
    click: el => {
      const sc = el && el.startChar;
      if (sc == null) return;
      for (const v of ['rh', 'lh']) {
        const h = r.maps[v].find(x => sc >= x.s && sc < x.e);
        if (h) {
          if (!S.stf || S.stf.pi !== pi) S.stf = stfState(pi);
          S.stf.v = v;
          S.stf.cur = h.i + 1;
          S.stf.chordIdx = -1;
          rStaffCard(pi);
          return;
        }
      }
    }
  });
}
function stfInsert(e) {
  const F = S.stf,
    p = E.draft.parts[F.pi];
  mut(() => {
    if (F.tri > 0) {
      e.t = 1;
      e.g = F.trig;
      F.tri--;
    }
    const v = p.staff[F.v];
    v.splice(F.cur, 0, e);
    const before = v.length;
    p.staff[F.v] = normVoice(v, E.draft.sig);
    const added = p.staff[F.v].length - before;
    F.cur += 1 + Math.max(0, added);
  }, false);
  rStaffCard(F.pi);
}
function stfSymModal() {
  const F = S.stf,
    e = stfVoice()[F.cur - 1];
  if (!e) {
    toast('Place d’abord une note');
    return;
  }
  const used = allChords(E.draft);
  modal(
    `<h2>Chiffrage au-dessus</h2><input type="text" id="stfsymv" value="${esc(e.c || '')}" placeholder="Cm, G7, A♭…" autocomplete="off" autocapitalize="off">${
      used.length
        ? `<div class="pkc" style="margin-top:10px">${used
            .slice(0, 18)
            .map(c => `<button data-a="stfsymuse" data-c="${esc(c)}">${esc(c)}</button>`)
            .join('')}</div>`
        : ''
    }<div class="g2" style="margin-top:12px"><button class="big" data-a="stfsymok" data-clear="1">Retirer</button><button class="big acc" data-a="stfsymok">Valider</button></div>`
  );
  setTimeout(() => {
    const i = $('#stfsymv');
    if (i) i.focus();
  }, 50);
}
/* opt.fit : portée calée sur la largeur de sa place (lecture sur tablette et ordinateur, specs 4.0, 1.3),
   avec un retour à la ligne quand les mesures n'y tiennent plus */
function renderStaffs(root, s, tr, fit) {
  const sing = isSinger();
  return Promise.all(
    [...root.querySelectorAll('.stfv')].map(el => {
      const p = s.parts[+el.dataset.pi];
      if (!p || p.kind !== 'staff') return null;
      if (sing && stfHid(p)) return null;
      if (staffEmpty(p)) {
        el.innerHTML = '<p class="sm" style="color:#555">Partition vide.</p>';
        return null;
      }
      const sw = fit ? Math.max(200, el.clientWidth - 14) : 0;
      el.dataset.sw = sw;
      const o = stfOpts(s, +el.dataset.pi);
      if (sing) Object.assign(o, stfSingOpts(el, s, p));
      return renderAbcInto(el, staffAbc(p.staff, o).abc, { tr, sw });
    })
  );
}

/* ---------- partitions chantées et note de départ (R2, specs 4.0, 7.3 et 7.4) ----------
   - p.sung (partition) : drapeau « Mélodie chantée ». Absent : vrai si la partition a des paroles (w:).
     En vue Chanteur, seules les partitions chantées s'affichent, sans les symboles d'accords.
   - p.sv = {rh?, lh?} : voix de la chanson liée à chaque portée (V: en ABC), pour le surlignage de ma voix,
     « Seulement ma voix » et la note de départ.
   - p.n0 (partie de paroles) : note de départ, en MIDI. Une partition chantée la tire de sa première note.
   Format texte : {start_of_abc: chantée RH=Alto LH=Basse} et {start_note: Mi3} sous le titre de la partie. */
const stfSung = p =>
  typeof p.sung === 'boolean' ? p.sung : !!(p.staff && p.staff.w && (p.staff.w.rh || p.staff.w.lh));
const stfHid = p => p.kind === 'staff' && !stfSung(p);
const stfVs = p => (p.staff && p.staff.two ? ['rh', 'lh'] : ['rh']);
const STF_VN = { rh: 'Main droite', lh: 'Main gauche' };
/* portée liée à ma voix ('rh', 'lh' ou '') */
function stfMineV(s, p) {
  const me = myVoice(s);
  return (me && p.sv && stfVs(p).find(k => p.sv[k] === me)) || '';
}
/* options de rendu en vue Chanteur ; marque chaque portée de el (data-v0, data-v1 : me ou ot) */
function stfSingOpts(el, s, p) {
  const mine = stfMineV(s, p),
    only = mine && vxOnlyMine() ? mine : '',
    vs = only ? [only] : stfVs(p),
    me = myVoice(s);
  vs.forEach((k, i) => {
    const id = p.sv && p.sv[k],
      v = id && vxVoice(s, id),
      r = me && id ? (id === me ? 'me' : 'ot') : '';
    if (r) el.dataset['v' + i] = r;
    else delete el.dataset['v' + i];
    if (v && v.color) el.style.setProperty('--v' + i + 'c', v.color);
  });
  if (vs.length < 2) delete el.dataset.v1;
  return { noCh: true, only };
}
/* première note chantée d'une partie, transposition comprise (null si inconnue) */
function startNote(s, pi) {
  const p = s.parts[pi];
  if (!p) return null;
  let m = null;
  if (p.kind === 'staff') {
    if (staffEmpty(p) || !stfSung(p)) return null;
    const vs = stfVs(p),
      v = stfMineV(s, p) || vs.find(k => p.staff[k].some(e => e.p.length));
    const e = v && p.staff[v].find(x => x.p.length);
    if (e) m = v === 'lh' ? Math.min(...e.p) : Math.max(...e.p);
  } else if (p.n0) m = p.n0;
  return m == null ? null : clamp(m + (s.shift || 0), 21, 108);
}
function n0Btn(s, pi, pill) {
  const m = startNote(s, pi);
  if (m == null) return '';
  if (pill) return `<button class="tcb n0b n0pill" data-a="n0play" data-pi="${pi}" aria-label="Jouer la note de départ : ${esc(frNote(m, !!s.fl))}" title="Note de départ"><b>${esc(frNote(m, !!s.fl))}</b></button>`;
  return `<button class="tcb n0b" data-a="n0play" data-pi="${pi}" aria-label="Jouer la note de départ : ${esc(frNote(m, !!s.fl))}">${ic('music')}Note de départ <b>${esc(frNote(m, !!s.fl))}</b></button>`;
}
/* « Mi3 », « Fa♯2 », « Si♭3 » (Do3 = do central) ⇄ MIDI */
const noteOut = m => frNote(m, false);
function noteIn(t) {
  const m = String(t || '')
    .trim()
    .match(/^(do|ré|re|mi|fa|sol|la|si)\s*([#♯b♭]?)\s*(-?\d)$/i);
  if (!m) return 0;
  const pc = { do: 0, ré: 2, re: 2, mi: 4, fa: 5, sol: 7, la: 9, si: 11 }[m[1].toLowerCase()],
    a = /[#♯]/.test(m[2]) ? 1 : /[b♭]/.test(m[2]) ? -1 : 0,
    n = 12 * (+m[3] + 2) + pc + a;
  return n >= 21 && n <= 108 ? n : 0;
}
/* drapeau et voix liées d'une partition, au format texte */
function stfFlagsOut(s, p) {
  const o = [];
  if (typeof p.sung === 'boolean') o.push(p.sung ? 'chantée' : 'instrument');
  for (const k of ['rh', 'lh']) {
    const n = p.sv && p.sv[k] ? vxRefName(s, p.sv[k]) : '';
    if (n) o.push(`${k.toUpperCase()}=${n}`);
  }
  return o.length ? ': ' + o.join(' ') : '';
}
function stfFlagsIn(p, t, ctx) {
  t = String(t || '');
  if (/(^|\s)chant/i.test(t)) p.sung = true;
  else if (/(^|\s)instrument/i.test(t)) p.sung = false;
  const re = /\b(RH|LH)=&?([^\s:&<>]{1,30})/gi;
  let m;
  while ((m = re.exec(t))) {
    const id = ctx.ref(m[2]);
    if (id && id !== VX_ALL) (p.sv = p.sv || {})[m[1].toLowerCase()] = id;
  }
}


/* minutage des parties avec le lecteur YouTube */
let YTP = null,
  ytReady = null,
  vti = 0;
function loadYT() {
  if (ytReady) return ytReady;
  ytReady = new Promise((res, rej) => {
    if (window.YT && window.YT.Player) return res();
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev && prev();
      res();
    };
    const sc = document.createElement('script');
    sc.src = 'https://www.youtube.com/iframe_api';
    sc.onerror = () => {
      ytReady = null;
      rej(new Error('yt'));
    };
    document.head.appendChild(sc);
    setTimeout(() => rej(new Error('timeout')), 15000);
  });
  return ytReady;
}
function curT() {
  try {
    return YTP && YTP.getCurrentTime ? YTP.getCurrentTime() || 0 : 0;
  } catch (e) {
    return 0;
  }
}
function tickT() {
  const t = fmtT(Math.floor(curT()));
  const el = $('#vtime');
  if (el) el.textContent = t;
  $$('.takeb span').forEach(x => (x.textContent = t));
  const pp = $('#vtplay');
  if (pp && YTP && YTP.getPlayerState) {
    const st = YTP.getPlayerState();
    pp.innerHTML = st === 1 || st === 3 ? ic('pause') : ic('play', 1);
  }
}
const vtTitle = () => (E && E.mode === 'timing' ? 'Minuter avec la vidéo' : 'Vidéo');
/* changement de mode avec le lecteur ouvert : titre et consigne suivent */
function vtLabel() {
  const v = $('#evid');
  if (!v || v.hidden) return;
  const h = v.querySelector('.evh'),
    t = v.querySelector('.vft span');
  if (h) h.hidden = E.mode !== 'timing';
  if (t) t.textContent = vtTitle();
}
async function openTimer() {
  const id = ytId(E.draft.yt);
  if (!id) {
    infoShow();
    toast('Ajoute d\u2019abord le lien YouTube dans la fenêtre « Infos de la chanson »');
    setTimeout(() => {
      const f = $('#fy');
      if (f) f.focus();
    }, 100);
    return;
  }
  // ouvert (outils de l'éditeur, bouton Vidéo du mode Minutage, Caler, Pas à pas), il reste ouvert d'un mode à l'autre
  E.vt = true;
  const v = $('#evid');
  v.hidden = false;
  document.body.classList.add('ev');
  // sur tablette et ordinateur, le lecteur flotte (js/28-video.js) : barre de titre en haut, pastille
  v.innerHTML = `${vfBar(vtTitle(), '', 'vtclose')}<div id="ytp"></div><div class="evc"><button data-a="vtb" data-d="-5" aria-label="Reculer de 5 secondes">−5 s</button><b id="vtime">0:00</b><button data-a="vtb" data-d="5" aria-label="Avancer de 5 secondes">+5 s</button><button class="pp" id="vtplay" data-a="vtplay" aria-label="Lecture ou pause">${ic('play', 1)}</button><button class="vfno" data-a="vtclose" aria-label="Fermer le lecteur">${ic('x')}</button></div><div id="ltbar"></div><p class="sm evh" style="margin-top:6px"${E.mode === 'timing' ? '' : ' hidden'}>Mets en pause au début d\u2019une partie ou d\u2019une ligne, puis touche l\u2019horloge à côté.</p>${vfTail}`;
  vfOpen(v);
  rEditBody();
  try {
    await loadYT();
  } catch (e) {
    toast('YouTube ne répond pas : vérifie ta connexion');
    closeTimer();
    return;
  }
  if (!E || !E.vt) return;
  YTP = new YT.Player('ytp', {
    videoId: id,
    playerVars: { playsinline: 1, rel: 0, modestbranding: 1, start: ytStart(E.draft.yt) },
    events: {
      onError: () => toast('Cette vidéo refuse d\u2019être lue hors de YouTube : choisis-en une autre')
    }
  });
  clearInterval(vti);
  vti = setInterval(tickT, 250);
}
function closeTimer(silent) {
  clearInterval(vti);
  if (E) E.lrCal = E.lt = null; // calage et minutage des lignes : il leur faut le lecteur
  try {
    YTP && YTP.destroy();
  } catch (e) {}
  YTP = null;
  const v = $('#evid');
  if (v) {
    v.hidden = true;
    v.innerHTML = '';
  }
  vfFit();
  document.body.classList.remove('ev');
  if (E && E.vt) {
    E.vt = false;
    if (!silent && S.view === 'edit') rEditBody();
  }
}
