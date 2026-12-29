/* =========================================================
   Mélod’Book — application hors ligne, données sur l'appareil (IndexedDB).
   Le code t'appartient : modifie-le librement.
   ========================================================= */
const APPV = '5.102';
/* version en nombre (5.96 → 5096, 5.100 → 5100), écrite avec les réglages du compte : voir okPrefs dans firestore.rules */
const APPV_N = (([a, b]) => a * 1000 + b)(APPV.split('.').map(Number));
const $ = (s, r = document) => r.querySelector(s),
  $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s =>
  String(s ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const norm = s =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
const gid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clone = o => JSON.parse(JSON.stringify(o));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const plural = (n, w) => n + ' ' + w + (n > 1 ? 's' : '');
/* nom de l'appareil pour les textes (« sur ce téléphone », « sur cet ordinateur »…), d'après l'appareil réel */
const DEVICE = (() => {
  const ua = navigator.userAgent || '';
  if (
    /iPad|Tablet/i.test(ua) ||
    (/Android/i.test(ua) && !/Mobile/i.test(ua)) ||
    (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
  )
    return 'cette tablette';
  if ((navigator.userAgentData && navigator.userAgentData.mobile) || /Mobi|iPhone|Android/i.test(ua))
    return 'ce téléphone';
  return 'cet ordinateur';
})();

/* ---------- icônes ---------- */
const ICONS = {
  cols: 'M4 4h7v16H4zM13 4h7v16h-7z',
  gear: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19 12a7 7 0 00-.1-1.2l2-1.5-2-3.4-2.3.9a7 7 0 00-2-1.2L14.3 3h-4l-.4 2.6a7 7 0 00-2 1.2l-2.3-.9-2 3.4 2 1.5a7 7 0 000 2.4l-2 1.5 2 3.4 2.3-.9a7 7 0 002 1.2l.4 2.6h4l.4-2.6a7 7 0 002-1.2l2.3.9 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z',
  stage: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  panel: 'M3 4h18v16H3zM9 4v16',
  folder: 'M3 6h6l2 2h10v11H3z',
  grip: 'M9 5v.01M9 12v.01M9 19v.01M15 5v.01M15 12v.01M15 19v.01',
  split: 'M3 4h18v16H3zM12 4v16',
  sci: 'M6 3a3 3 0 1 0 0 6a3 3 0 1 0 0-6zM6 15a3 3 0 1 0 0 6a3 3 0 1 0 0-6zM8.5 7.5L20 19M8.5 16.5L20 5',
  erase: 'M4 20h16M7 16l9-10 4 4-9 10H7z',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
  merge: 'M6 4v5a5 5 0 0 0 5 5h7M15 11l3 3-3 3M6 20v-3',
  search: 'M10 3a7 7 0 1 0 0 14a7 7 0 1 0 0-14zM21 21l-6-6',
  list: 'M4 6h16M4 12h16M4 18h10',
  music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0a3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0a3 3 0 0 1 6 0z',
  dots: 'M5 12h.01M12 12h.01M19 12h.01',
  star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z',
  pin: 'M9 3h6l-1 6 3 3H7l3-3zM12 12v9',
  lang: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM3 12h18M12 3c3.5 3.5 3.5 14.5 0 18M12 3c-3.5 3.5-3.5 14.5 0 18',
  play: 'M7 4l13 8-13 8z',
  pause: 'M7 4v16M17 4v16',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  share:
    'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4',
  back: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  x: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  check: 'M5 12l5 5L20 7',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  clock: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 7v5l3 3',
  video: 'M3 7a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM10 9l5 3-5 3z',
  file: 'M14 3H6v18h12V7zM14 3v4h4',
  ext: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  clip: 'M9 4h6v3H9zM9 5H6v16h12V5h-3',
  refresh: 'M20 11a8 8 0 1 0-2 6M20 5v6h-6',
  download: 'M12 4v12M7 11l5 5 5-5M5 20h14',
  upload: 'M12 20V8M7 13l5-5 5 5M5 4h14',
  copy: 'M8 8h12v12H8zM16 8V4H4v12h4',
  vers: 'M9 9h11v11H9zM15 9V4H4v11h5',
  metro: 'M8 21l3-17h2l3 17zM12 15l5-8M6 21h12',
  bell: 'M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21h4',
  note: 'M5 4h14v12l-4 4H5zM15 20v-4h4',
  addl: 'M4 6h12M4 12h12M4 18h7M18 15v6M15 18h6',
  more: 'M4 6h16M4 12h16M4 18h16',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  modu: 'M6 18L18 6M9 6h9v9',
  move: 'M12 3v18M3 12h18M8 7l4-4 4 4M8 17l4 4 4-4M7 8l-4 4 4 4M17 8l4 4-4 4',
  lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
  me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'
};
const ic = (n, f) =>
  `<svg class="i${f ? ' f' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n] || ''}"/></svg>`;

/* ---------- stockage (IndexedDB) ----------
   Stockage mixte (js/32-stockage.js, DB.mix : mode « en ligne seulement », catalogue lu en ligne) : DB.mem
   contient toutes les chansons, listes et versions, et chaque écriture va aussi sur le disque si l'élément doit
   y être (stoDisk) ; une clé de meta est soit sur le disque, soit en mémoire (stoMetaDisk). DB.online : mode
   en ligne seulement avec la bibliothèque perso (rien de perso sur le disque).
   Sans IndexedDB, tout est en mémoire (DB.db vide). */
const DB = {
  db: null,
  mem: null,
  mix: false,
  online: false,
  open() {
    const memOnly = () => {
      this.mem = { songs: new Map(), lists: new Map(), versions: new Map(), meta: new Map() };
      return false;
    };
    return new Promise(res => {
      let r;
      try {
        r = indexedDB.open('songbook', 1);
      } catch (e) {
        return res(memOnly());
      }
      r.onupgradeneeded = () => {
        const d = r.result;
        d.createObjectStore('songs', { keyPath: 'id' });
        d.createObjectStore('lists', { keyPath: 'id' });
        d.createObjectStore('versions', { keyPath: 'vid' }).createIndex('song', 'songId');
        d.createObjectStore('meta');
      };
      r.onsuccess = () => {
        this.db = r.result;
        res(true);
      };
      r.onerror = () => res(memOnly());
    });
  },
  /* magasin en mémoire pour st (et la clé k de meta), ou null s'il est sur le disque */
  memOf(st, k) {
    if (!this.db) return this.mem[st];
    if (this.mix && (st !== 'meta' || !stoMetaDisk(k))) return this.mem[st];
    return null;
  },
  /* transaction IndexedDB (sur le disque, quel que soit le mode) */
  tx(st, mode, fn) {
    return new Promise((res, rej) => {
      const t = this.db.transaction(st, mode),
        s = t.objectStore(st);
      let out;
      const r = fn(s);
      if (r && typeof r === 'object' && 'onsuccess' in r)
        r.onsuccess = () => {
          out = r.result;
        };
      t.oncomplete = () => res(out);
      t.onerror = t.onabort = () => rej(t.error);
    });
  },
  all(st) {
    const m = this.memOf(st);
    return m ? Promise.resolve([...m.values()]) : this.tx(st, 'readonly', s => s.getAll());
  },
  put(st, v, k) {
    const m = this.memOf(st, k);
    if (this.mix && (st === 'songs' || st === 'lists')) stoTouch(st === 'songs' ? 's' : 'l', v.id, v);
    if (m) {
      const key = k ?? (v.id || v.vid);
      m.set(key, v);
      return this.mix && st !== 'meta' ? stoDisk(st, key, v) : Promise.resolve();
    }
    return this.tx(st, 'readwrite', s => (k === undefined ? s.put(v) : s.put(v, k)));
  },
  del(st, k) {
    const m = this.memOf(st, k);
    if (this.mix && (st === 'songs' || st === 'lists')) stoTouch(st === 'songs' ? 's' : 'l', k, null);
    if (m) {
      m.delete(k);
      return this.mix && st !== 'meta' ? stoDisk(st, k, null) : Promise.resolve();
    }
    return this.tx(st, 'readwrite', s => s.delete(k));
  },
  get(st, k) {
    const m = this.memOf(st, k);
    if (m) return Promise.resolve(m.get(k));
    return this.tx(st, 'readonly', s => s.get(k));
  },
  versionsOf(id) {
    const m = this.memOf('versions');
    if (m) return Promise.resolve([...m.values()].filter(v => v.songId === id));
    return this.tx('versions', 'readonly', s => s.index('song').getAll(id));
  }
};
const strip = s => {
  const o = { ...s };
  for (const k of Object.keys(o)) if (k[0] === '_') delete o[k];
  return o;
};
async function saveSong(s) {
  if (s && s._vis) return; // chanson visitée (specs 5.11, § 3.1) : réglages en mémoire seulement
  s.updated = Date.now();
  // espace et famille (specs 5.0, § 2) : une chanson créée ici est perso, sa famille se lit sur l'identifiant
  if (!spOk(s.sp)) s.sp = 'me';
  s.fam = famOf(s.id);
  lgFix(s); // chanson en deux langues : jumelles remises en forme (js/39-langues.js)
  S.songs.set(s.id, s);
  IX.delete(s.id);
  refDrop(s); // une version de l'espace remplace son renvoi (js/35-copier.js)
  try {
    await DB.put('songs', strip(clone(s)));
  } catch (e) {
    console.error(e);
    toast('Enregistrement impossible : ' + ((e && e.name) || 'erreur'));
  }
  labTouch(s); // js/07-listes.js
}
async function saveList(l) {
  l.updated = Date.now();
  listLab(l); // js/07-listes.js
  S.lists.set(l.id, l);
  try {
    await DB.put('lists', clone(l));
  } catch (e) {
    toast('Enregistrement impossible');
  }
}
async function delSong(id) {
  await refOrph(S.songs.get(id)); // renvois qui menaient à cette chanson (js/35-copier.js, § 6.6)
  S.songs.delete(id);
  IX.delete(id);
  await DB.del('songs', id);
  const vs = await DB.versionsOf(id);
  for (const v of vs) await DB.del('versions', v.vid);
}
const saveMeta = (k, v) => DB.put('meta', clone(v), k).catch(() => {});
async function addVersion(prev) {
  if (!prev || prev._vis) return;
  await DB.put('versions', { vid: 'v' + gid(), songId: prev.id, at: Date.now(), snap: strip(clone(prev)) });
  const vs = (await DB.versionsOf(prev.id)).sort((a, b) => b.at - a.at);
  for (const v of vs.slice(30)) await DB.del('versions', v.vid);
}

/* ---------- état ---------- */
const S = {
  songs: new Map(),
  lists: new Map(),
  // couche perso par famille (specs 5.0, § 2.4) et renvois reçus (§ 2.3) : js/22-synchro.js
  perso: new Map(),
  refs: new Map(),
  view: 'search',
  smode: 'songs',
  artist: null,
  prev: [],
  cur: null,
  tabs: [],
  curList: null,
  listCtx: null,
  q: '',
  lq: '',
  limit: 200,
  tools: false,
  annot: false,
  ed: null,
  scroll: false,
  hist: [],
  prefs: {
    theme: 'auto',
    video: 'embed',
    click: true,
    font: 17,
    speed: 3,
    rpBan: true,
    rpNext: true,
    stageNav: 'line',
    stageStep: '0.25',
    disp: 'auto',
    flow: 'v',
    align: 'c',
    sidePane: 'right',
    sideOpen: true,
    tabletTools: 'auto',
    sbar: 'top',
    favArt: [],
    recArt: []
  },
  mfn: null,
  vid: null,
  persisted: null
};
const IX = new Map();
const qRank = (q, ...fs) => {
  let r = 3;
  for (const f of fs) {
    if (!f) continue;
    if (f.startsWith(q)) return 0;
    if ((' ' + f.replace(/[^a-z0-9]+/g, ' ')).includes(' ' + q)) r = Math.min(r, 1);
    else if (f.includes(q)) r = Math.min(r, 2);
  }
  return r;
};
/* index de recherche d'une chanson ; M : un index à part (chansons lues hors de la bibliothèque, mode administration) */
function ix(s, M = IX) {
  let x = M.get(s.id);
  if (!x) {
    // chanson en deux langues : titre, artiste et paroles des deux langues (js/39-langues.js)
    const g = s.lg || {};
    x = {
      nt: norm(s.title + (g.t ? ' ' + g.t : '')),
      na: norm(s.artist + (g.ar ? ' ' + g.ar : '')),
      t: norm((s.title || '') + ' ' + (s.artist || '') + (g.t ? ' ' + g.t : '') + (g.ar ? ' ' + g.ar : '')),
      l: norm(
        s.parts
          .map(p => p.name + ' ' + p.lines.map(l => l.text + ' ' + (l.tw ? l.tw.t + ' ' : '') + (l.note || '')).join(' '))
          .join(' ') +
          ' ' +
          (s.notes || '') +
          ' ' +
          (s.ann || []).map(a => a.note).join(' ')
      )
    };
    M.set(s.id, x);
  }
  return x;
}
