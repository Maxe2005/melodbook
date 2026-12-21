/* Mode « en ligne seulement » étendu aux groupes et au catalogue (specs 5.0, § 9.4 ; § 10.1 pour le catalogue en
   mode Complètes) : stockage mixte par élément, sans émulateur. On écrit un jeu de données dans IndexedDB, on
   redémarre l'app dans chaque mode et on regarde ce qui reste sur le disque :
     - 'groups' (synchro perso désactivée) : perso entière sur le disque ; d'un groupe et du catalogue, seules les
       chansons d'une liste, suivies ou ouvertes ces 30 derniers jours restent après la lecture en ligne ; toutes
       les listes restent ; versions, bases « cb: » et copies « cr: » des groupes en mémoire ; meta › cloud ne garde
       que les bases des éléments présents ; une chanson ouverte revient sur le disque, une chanson retirée d'une
       liste en part ; seules les modifications d'éléments en mémoire entrent dans la file d'envoi ;
     - 'online' : rien de perso sur le disque, les chansons gardées des groupes restent ;
     - Complètes avec « Garder le catalogue officiel » décoché : seul le catalogue est rangé ;
     - bascule Complètes → groupes seulement (stoApplyOnline) puis retour (stoGoFull) : rien de perdu.
   Servir le dépôt sur le port 8765, puis `node tests/o1-groupes.js`. */
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const ok = (c, m) => {
  console.log((c ? 'OK   ' : 'FAIL ') + m);
  if (!c) process.exitCode = 1;
};
const now = Date.now(),
  DAY = 86400000;
const part = t => [
  { id: 'p1', name: 'Couplet', type: 'couplet', lines: [{ id: 'l1', k: 'l', text: t, ch: [] }] }
];
const song = (id, sp, opened) => ({
  id,
  fam: id.split('__')[0],
  sp,
  title: 'Titre ' + id,
  artist: 'A',
  parts: part(id),
  created: now - 90 * DAY,
  updated: now - 60 * DAY,
  ...(opened ? { opened } : {})
});
const SONGS = [
  song('p1', 'me'), // perso
  song('ga', 'chorale', now - 2 * DAY), // groupe, ouverte récemment
  song('gb', 'chorale', now - 80 * DAY), // groupe, dans une liste perso
  song('gc', 'chorale'), // groupe, ni liste ni récente
  song('oa', 'officiel'), // catalogue, rien
  song('ob', 'officiel'), // catalogue, dans une liste du groupe
  song('oc', 'officiel') // catalogue, suivie par un renvoi perso
];
const LISTS = [
  { id: 'lp', name: 'Perso', songIds: ['gb'], sp: 'me', created: now, updated: now - DAY },
  { id: 'lg', name: 'Concert', songIds: ['ob'], sp: 'chorale', created: now, updated: now - DAY }
];
const VERS = [
  { vid: 'v1', songId: 'p1', at: now - DAY, snap: song('p1', 'me') },
  { vid: 'v2', songId: 'gc', at: now - DAY, snap: song('gc', 'chorale') }
];
const B = ids => Object.fromEntries(ids.map(id => [id, now - 60 * DAY]));
const CLOUD = {
  on: false,
  uid: 'u1',
  email: 'a@b.fr',
  b: {
    me: { s: B(['p1']), l: B(['lp']) },
    chorale: { s: B(['ga', 'gb', 'gc']), l: B(['lg']) },
    officiel: { s: B(['oa', 'ob', 'oc']), l: {} }
  },
  su: { me: { s: [1, 0], l: [1, 0] }, chorale: { s: [1, 0], l: [1, 0] }, officiel: { s: [1, 0], l: null } },
  rx: {
    me: { s: {}, l: {} },
    chorale: { s: { gc: { u: 1, n: 2, x: 1 } }, l: {} },
    officiel: { s: {}, l: {} }
  },
  pk: {},
  ps: { u1: false },
  gl: ['chorale', 'officiel']
};
const REFS = [{ sp: 'me', fam: 'oc', ref: { s: 'officiel', id: 'oc' }, u: now }];

async function seed(page, prefs) {
  await page.evaluate(
    async ({ SONGS, LISTS, VERS, CLOUD, REFS, prefs }) => {
      const t = (st, fn) => DB.tx(st, 'readwrite', fn);
      for (const st of ['songs', 'lists', 'versions', 'meta']) await t(st, s => s.clear());
      await t('songs', s => SONGS.forEach(v => s.put(v)));
      await t('lists', s => LISTS.forEach(v => s.put(v)));
      await t('versions', s => VERS.forEach(v => s.put(v)));
      await t('meta', s => {
        s.put({ ...S.prefs, tour: 'never', ...prefs }, 'prefs');
        s.put(CLOUD, 'cloud');
        s.put(REFS, 'refs');
        s.put('{"j":1}', 'cb:chorale:s:gc');
        s.put('{"j":2}', 'cr:chorale:s:gc');
        s.put('{"j":3}', 'cb:officiel:s:oa');
        s.put('{"j":4}', 'cb:me:s:p1');
        s.put({ at: Date.now(), n: 7 }, 'mig5');
      });
    },
    { SONGS, LISTS, VERS, CLOUD, REFS, prefs }
  );
  await page.reload();
  await page
    .waitForFunction(() => typeof S !== 'undefined' && S.songs.size > 0, null, { timeout: 8000 })
    .catch(() => {});
  await page.waitForTimeout(500);
}
const disk = page =>
  page.evaluate(async () => {
    const all = st => DB.tx(st, 'readonly', s => s.getAllKeys());
    return {
      songs: (await all('songs')).sort(),
      lists: (await all('lists')).sort(),
      versions: (await all('versions')).sort(),
      meta: (await all('meta')).sort(),
      cloud: await DB.tx('meta', 'readonly', s => s.get('cloud')),
      pending: (await DB.tx('meta', 'readonly', s => s.get('pending'))) || []
    };
  });
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block' });
  // pas de SDK Firebase : le test ne regarde que le stockage
  await ctx.route(/^https:\/\//, r => r.abort());
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto(BASE + 'index.html');
  await page.waitForTimeout(800);

  // ---- 1. groupes seulement (synchro perso désactivée)
  await seed(page, { dataMode: 'groups' });
  let st = await page.evaluate(() => ({
    mix: DB.mix,
    online: DB.online,
    mode: STO.mode,
    songs: [...S.songs.keys()].sort(),
    gate: STO.gate,
    b: CL.meta.b.chorale && Object.keys(CL.meta.b.chorale.s).sort(),
    su: CL.meta.su.chorale,
    bme: CL.meta.b.me && Object.keys(CL.meta.b.me.s)
  }));
  ok(
    st.mix && !st.online && st.mode === 'groups',
    'groupes seulement : stockage mixte, bibliothèque perso sur l’appareil'
  );
  ok(st.songs.length === 7, 'toutes les chansons du disque sont lues au démarrage');
  ok(st.gate === '', 'pas d’écran de bienvenue ni hors ligne : la bibliothèque perso est là');
  ok(
    eq(st.b, ['ga', 'gb', 'gc']) && st.su && st.su.s === null,
    'groupe : bases des chansons présentes, relu en entier (pas de date serveur)'
  );
  ok(eq(st.bme, ['p1']), 'perso : base gardée');
  let d = await disk(page);
  ok(
    eq(d.songs, ['ga', 'gb', 'gc', 'oa', 'ob', 'oc', 'p1']),
    'avant la lecture en ligne : aucune chanson ne quitte le disque'
  );
  ok(eq(d.versions, ['v1']), 'versions des groupes retirées du disque, perso gardée');
  ok(
    !d.meta.includes('cb:chorale:s:gc') &&
      !d.meta.includes('cr:chorale:s:gc') &&
      !d.meta.includes('cb:officiel:s:oa'),
    'bases et copies en ligne des groupes et du catalogue en mémoire'
  );
  ok(
    d.meta.includes('cb:me:s:p1') && d.meta.includes('refs') && d.meta.includes('mig5'),
    'meta perso gardée sur le disque'
  );
  ok(
    await page.evaluate(() => DB.get('meta', 'cb:chorale:s:gc').then(v => v === '{"j":1}')),
    'base du groupe encore lisible (en mémoire)'
  );
  ok(
    !d.cloud.rx.chorale && !d.cloud.su.chorale && !!d.cloud.su.me,
    'meta › cloud : ni index ni date serveur pour le groupe, perso intacte'
  );

  // lecture en ligne finie
  await page.evaluate(async () => {
    STO.read = true;
    await stoPrune();
    await clFlush();
  });
  d = await disk(page);
  ok(
    eq(d.songs, ['ga', 'gb', 'ob', 'oc', 'p1']),
    'après la lecture : restent la récente, celles des listes, la suivie et la perso'
  );
  ok(eq(d.lists, ['lg', 'lp']), 'toutes les listes restent');
  ok(
    eq(Object.keys(d.cloud.b.chorale.s).sort(), ['ga', 'gb']) &&
      eq(Object.keys(d.cloud.b.officiel.s).sort(), ['ob', 'oc']),
    'meta › cloud : bases des seules chansons gardées'
  );
  ok(eq(Object.keys(d.cloud.b.me.s), ['p1']), 'meta › cloud : bases perso intactes');
  ok(await page.evaluate(() => S.songs.has('gc') && S.songs.has('oa')), 'les autres restent en mémoire');
  ok(eq(d.pending, []), 'rien en attente');

  // ouvrir une chanson : elle revient sur le disque
  await page.evaluate(() => openSong('gc'));
  await page.waitForTimeout(300);
  d = await disk(page);
  ok(d.songs.includes('gc'), 'chanson ouverte : gardée sur le disque');
  // retirer une chanson d'une liste : elle quitte le disque
  await page.evaluate(() => {
    const l = S.lists.get('lp');
    l.songIds = [];
    saveList(l);
  });
  await page.waitForTimeout(2200);
  d = await disk(page);
  ok(!d.songs.includes('gb') && d.songs.includes('gc'), 'chanson retirée de la liste : quitte le disque');
  // file d'envoi : seulement pour ce qui vit en mémoire
  await page.evaluate(async () => {
    const p = S.songs.get('p1');
    p.title = 'Perso modifiée';
    await saveSong(p);
    const o = S.songs.get('oa');
    o.title = 'Catalogue modifié';
    await saveSong(o);
  });
  await page.waitForTimeout(300);
  d = await disk(page);
  const pk = d.pending.map(e => e.k + ':' + e.id);
  ok(
    pk.includes('s:oa') && !pk.includes('s:p1'),
    'file d’envoi : la chanson en mémoire y entre, la perso non'
  );
  ok(!d.songs.includes('oa'), 'chanson du catalogue modifiée : toujours pas sur le disque');
  await page.evaluate(async () => {
    await delSong('ga');
  });
  d = await disk(page);
  ok(!d.songs.includes('ga'), 'chanson supprimée : retirée du disque');
  await page.reload();
  await page.waitForTimeout(800);
  ok(
    await page.evaluate(() => S.songs.get('oa') && S.songs.get('oa').title === 'Catalogue modifié'),
    'redémarrage : la modification en attente est remise en mémoire'
  );

  // ---- 2. tout en ligne seulement (synchro perso activée)
  await seed(page, { dataMode: 'online' });
  st = await page.evaluate(() => ({ online: DB.online, gate: STO.gate }));
  ok(st.online && st.gate === 'welcome', 'en ligne seulement (tout) : écran de bienvenue sans session');
  d = await disk(page);
  ok(!d.songs.includes('p1') && !d.lists.includes('lp') && eq(d.versions, []), 'rien de perso sur le disque');
  ok(
    d.songs.includes('gc') && d.lists.includes('lg'),
    'chansons et listes des groupes : pas retirées avant la lecture'
  );
  ok(!d.meta.includes('refs') && !d.meta.includes('cb:me:s:p1') && !d.cloud.b.me, 'meta perso en mémoire');
  await page.evaluate(async () => {
    STO.read = true;
    await stoPrune();
  });
  d = await disk(page);
  // la liste perso est en mémoire, mais elle compte : gb reste ; oc est suivie par un renvoi (lu en mémoire)
  ok(
    eq(d.songs, ['ga', 'gb', 'ob', 'oc']),
    'après la lecture : chansons gardées des groupes et du catalogue'
  );
  await page.evaluate(() => {
    stoGate('off');
  });
  ok(
    await page.evaluate(() => !!document.querySelector('[data-a="stokept"]')),
    'hors ligne : « Ouvrir les chansons gardées »'
  );
  await page.click('[data-a="stokept"]');
  ok(
    await page.evaluate(() => STO.gate === '' && S.songs.has('ga')),
    'l’app s’ouvre avec les chansons gardées'
  );

  // ---- 3. Complètes, catalogue officiel lu en ligne
  await seed(page, { dataMode: 'full', offKeep: false });
  st = await page.evaluate(() => ({
    mix: DB.mix,
    online: DB.online,
    place: [stoPlace('me'), stoPlace('chorale'), stoPlace('officiel')]
  }));
  ok(
    st.mix && !st.online && eq(st.place, ['disk', 'disk', 'keep']),
    'Complètes sans le catalogue : seul le catalogue est rangé'
  );
  await page.evaluate(async () => {
    STO.read = true;
    await stoPrune();
  });
  d = await disk(page);
  ok(
    eq(d.songs, ['ga', 'gb', 'gc', 'ob', 'oc', 'p1']),
    'seule la chanson officielle hors liste quitte le disque'
  );
  ok(
    d.meta.includes('cb:chorale:s:gc') &&
      d.meta.includes('cr:chorale:s:gc') &&
      !d.meta.includes('cb:officiel:s:oa'),
    'bases du groupe sur le disque, du catalogue en mémoire'
  );
  ok(!!d.cloud.su.chorale && !d.cloud.su.officiel, 'lecture différentielle gardée pour le groupe');
  // on recoche : tout revient sur le disque
  await page.evaluate(async () => {
    delete S.prefs.offKeep;
    await stoReplace();
  });
  d = await disk(page);
  ok(
    d.songs.includes('oa') && d.meta.includes('cb:officiel:s:oa'),
    'catalogue gardé de nouveau : tout revient sur le disque'
  );

  // ---- 4. bascule Complètes → groupes seulement, puis retour
  await seed(page, { dataMode: 'full' });
  ok(await page.evaluate(() => !DB.mix), 'Complètes : pas de stockage mixte');
  await page.evaluate(() => {
    stoApplyOnline('groups');
  });
  await page.waitForTimeout(2500);
  st = await page.evaluate(() => ({ mode: STO.mode, n: S.songs.size }));
  ok(st.mode === 'groups', 'après la bascule : groupes seulement');
  d = await disk(page);
  ok(
    eq(d.songs, ['ga', 'gb', 'ob', 'oc', 'p1']),
    'bascule : les chansons non gardées quittent le disque tout de suite'
  );
  ok(st.n === 5, 'redémarrage hors connexion : seules les chansons gardées sont là (le reste est en ligne)');
  await page.evaluate(() => {
    stoGoFull();
  });
  await page.waitForTimeout(2500);
  ok(await page.evaluate(() => STO.mode === 'full' && !DB.mix), 'retour en Complètes');
  d = await disk(page);
  ok(
    eq(d.songs, ['ga', 'gb', 'ob', 'oc', 'p1']) && d.versions.includes('v1'),
    'retour : ce qui était sur l’appareil y est toujours'
  );

  ok(!errs.length, 'pas d’erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await b.close();
})();
