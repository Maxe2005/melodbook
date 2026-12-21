const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const part = (t, c) => [
  { id: 'p1', name: 'Couplet', type: 'couplet', lines: [{ id: 'l1', k: 'l', text: t, ch: [{ p: 0, c }] }] }
];
const now = Date.now();
const songs = [
  {
    id: 'sp1',
    scope: 'p',
    title: 'Perso seule',
    artist: 'A',
    parts: part('perso', 'C'),
    fav: true,
    shift: 2,
    created: now - 9e6,
    updated: now - 9e6
  },
  {
    id: 'g1',
    scope: 'g',
    title: 'Groupe seule',
    artist: 'B',
    parts: part('groupe', 'D'),
    lock: true,
    created: now - 8e6,
    updated: now - 8e6
  },
  {
    id: 'c1',
    scope: 'c',
    title: 'Commune',
    artist: 'C',
    parts: part('commune', 'E'),
    voice: 'Alto',
    ann: [{ lid: 'l1', part: 'Couplet', txt: 'commune', note: 'respirer' }],
    created: now - 7e6,
    updated: now - 7e6
  },
  {
    id: 'sp2',
    scope: 'p',
    twin: 'g2',
    title: 'Deux versions',
    artist: 'D',
    parts: part('ma version', 'F'),
    fav: true,
    shift: -1,
    created: now - 5e6,
    updated: now - 4e6
  },
  {
    id: 'g2',
    scope: 'g',
    twin: 'sp2',
    title: 'Deux versions',
    artist: 'D',
    parts: part('version du groupe', 'G'),
    created: now - 6e6,
    updated: now - 3e6
  },
  {
    id: 'sp3',
    scope: 'p',
    from: 'g9',
    title: 'Vieux lien 3.46',
    artist: 'E',
    parts: part('x', 'A'),
    created: now,
    updated: now
  }
];
const lists = [
  { id: 'L1', name: 'Perso', songIds: ['sp1', 'sp2', 'c1'], created: now, updated: now },
  { id: 'L2', name: 'Répète IMT', grp: 'melodimt', songIds: ['g1', 'g2', 'c1'], created: now, updated: now }
];
const versions = [
  {
    vid: 'v1',
    songId: 'sp2',
    at: now - 4.5e6,
    snap: { ...songs[3], parts: part('ma version ancienne', 'F') }
  }
];
const meta = {
  history: [
    { id: 'sp2', at: now },
    { id: 'sp1', at: now - 1 }
  ],
  tabs: { tabs: [{ id: 'sp2', pin: false }], cur: 'sp2' },
  cloud: {
    uid: '',
    on: false,
    b: { me: { s: {}, l: {} }, g: { s: { g1: 1 }, l: {} } },
    su: { g: { s: [1, 2], l: null } },
    rx: { g: { s: {}, l: {} } },
    pk: { me: 0, g: 3 }
  },
  'cb:g:s:g1': '{"x":1}',
  'from:sp2': '{"x":1}',
  mig40: { at: 1 }
};
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message));
  page.on('console', m => m.type() === 'error' && errs.push('console ' + m.text()));
  await page.route(BASE + 'seed.html', r =>
    r.fulfill({ contentType: 'text/html', body: '<html><body>seed</body></html>' })
  );
  await page.goto(BASE + 'seed.html');
  await page.evaluate(
    async ({ songs, lists, versions, meta }) => {
      await new Promise((res, rej) => {
        const r = indexedDB.open('songbook', 1);
        r.onupgradeneeded = () => {
          const d = r.result;
          d.createObjectStore('songs', { keyPath: 'id' });
          d.createObjectStore('lists', { keyPath: 'id' });
          d.createObjectStore('versions', { keyPath: 'vid' }).createIndex('song', 'songId');
          d.createObjectStore('meta');
        };
        r.onsuccess = () => {
          const t = r.result.transaction(['songs', 'lists', 'versions', 'meta'], 'readwrite');
          songs.forEach(s => t.objectStore('songs').put(s));
          lists.forEach(l => t.objectStore('lists').put(l));
          versions.forEach(v => t.objectStore('versions').put(v));
          for (const [k, v] of Object.entries(meta)) t.objectStore('meta').put(v, k);
          t.oncomplete = () => {
            r.result.close();
            res();
          };
          t.onerror = rej;
        };
      });
    },
    { songs, lists, versions, meta }
  );
  const snap = async () =>
    page.evaluate(async () => {
      await new Promise(r => setTimeout(r, 1500));
      const all = st => DB.all(st);
      const keys = await DB.tx('meta', 'readonly', s => s.getAllKeys());
      return {
        mem: [...S.songs.values()]
          .map(s => ({
            id: s.id,
            sp: s.sp,
            fam: s.fam,
            title: s.title,
            fav: s.fav,
            shift: s.shift,
            voice: s.voice,
            ann: s.ann,
            lock: s.lock,
            scope: s.scope,
            twin: s.twin,
            from: s.from,
            text: s.parts[0].lines[0].text
          }))
          .sort((a, b) => a.id.localeCompare(b.id)),
        lists: [...S.lists.values()].map(l => ({
          id: l.id,
          sp: l.sp,
          songIds: l.songIds,
          lab: l.lab,
          grp: l.grp
        })),
        db: (await all('songs')).map(s => s.id + ':' + s.sp + ':' + (s.scope || '-')).sort(),
        versions: (await all('versions')).map(v => v.songId + ':' + v.snap.parts[0].lines[0].text).sort(),
        perso: Object.fromEntries(S.perso),
        hist: S.hist.map(h => h.id),
        tabs: S.tabs.map(t => t.id),
        cur: S.cur,
        keys: keys.filter(k => !/^(prefs)$/.test(k)).sort(),
        cloud: await DB.get('meta', 'cloud'),
        mig5: await DB.get('meta', 'mig5'),
        bk5: JSON.parse((await DB.get('meta', 'bk5')) || 'null')?.songs?.length
      };
    });
  await page.goto(BASE + 'index.html');
  const a = await snap();
  console.log(JSON.stringify(a, null, 1));
  await page.reload();
  const a2 = await snap();
  const strip = x => JSON.stringify({ ...x, mig5: null, cloud: null });
  console.log('second run identical:', strip(a) === strip(a2));
  if (strip(a) !== strip(a2)) console.log(JSON.stringify(a2, null, 1));
  // transformation pure : une deuxième passe ne change rien
  const idem = await page.evaluate(async () => {
    const s = await DB.all('songs'),
      l = await DB.all('lists');
    const r = mig5Data(s, l, S.hist, { tabs: S.tabs, cur: S.cur });
    return (
      JSON.stringify(r.songs.sort((a, b) => (a.id < b.id ? -1 : 1))) ===
        JSON.stringify(s.sort((a, b) => (a.id < b.id ? -1 : 1))) &&
      JSON.stringify(r.lists) === JSON.stringify(l) &&
      !r.drop.length
    );
  });
  console.log('mig5Data idempotent:', idem);
  // la carte Sauvegardes propose la sauvegarde d'avant la 5.0
  console.log('errors:', errs);
  await b.close();
})();
