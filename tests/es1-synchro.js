const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const UID_EMAIL = 'max@test.fr',
  PW = 'secret123';
const part = (t, c) => [
  { id: 'p1', name: 'Couplet', type: 'couplet', lines: [{ id: 'l1', k: 'l', text: t, ch: [{ p: 0, c }] }] }
];
const now = Date.now();
const init = () => {
  let fb;
  Object.defineProperty(window, 'firebase', {
    configurable: true,
    get() {
      return fb;
    },
    set(v) {
      fb = v;
      if (v && v.initializeApp && !v.__w) {
        const ia = v.initializeApp.bind(v);
        v.initializeApp = (...a) => {
          const app = ia(...a);
          app.auth().useEmulator('http://127.0.0.1:9099', { disableWarnings: true });
          app.firestore().useEmulator('127.0.0.1', 8080);
          return app;
        };
        v.__w = 1;
      }
    }
  });
};
async function device(b, name, seed) {
  const ctx = await b.newContext({
    serviceWorkers: 'block',
    bypassCSP: true,
    viewport: { width: 390, height: 844 }
  });
  await ctx.addInitScript(init);
  await ctx.route(BASE + 'js/firebase-config.js', r =>
    r.fulfill({
      contentType: 'text/javascript',
      body: "const FIREBASE_CONFIG = { apiKey: 'demo-key', authDomain: 'demo-melod.firebaseapp.com', projectId: 'demo-melod' };"
    })
  );
  const page = await ctx.newPage();
  page.errs = [];
  page.on('pageerror', e => page.errs.push(name + ' pageerror ' + e.message));
  page.on('console', m => {
    if (m.type() === 'error' || m.type() === 'warning')
      page.errs.push(name + ' ' + m.type() + ' ' + m.text().slice(0, 200));
  });
  if (seed) {
    await page.route(BASE + 'seed.html', r =>
      r.fulfill({ contentType: 'text/html', body: '<html><body>seed</body></html>' })
    );
    await page.goto(BASE + 'seed.html');
    await page.evaluate(seed.fn, seed.arg);
  }
  await page.goto(BASE + 'index.html');
  await page.waitForTimeout(800);
  return page;
}
const signIn = page =>
  page.evaluate(
    async ({ e, p }) => {
      await cloudInit();
      // CP1 : ces tests partent d'une synchro perso activée (la question de la première connexion est testée par cp1-compte.js)
      if (!window.__psAuto) { const f = psCheck; psCheck = () => (psSet(true), f()); window.__psAuto = 1; }
      try {
        await CL.auth.createUserWithEmailAndPassword(e, p);
      } catch (x) {
        await CL.auth.signInWithEmailAndPassword(e, p);
      }
      // ES2 : compte accepté (open.rules laisse l'app écrire access/{uid} elle-même)
      await CL.fs.collection('access').doc(CL.auth.currentUser.uid).set({ ok: true, u: 1 });
      for (let i = 0; i < 100 && !(CL.user && CL.ready.me.s && CL.ready.me.l); i++)
        await new Promise(r => setTimeout(r, 100));
      return CL.user.uid;
    },
    { e: UID_EMAIL, p: PW }
  );
const settle = (page, ms = 5000) =>
  page.evaluate(async ms => {
    const t0 = Date.now();
    await new Promise(r => setTimeout(r, 600));
    while (Date.now() - t0 < ms) {
      await clAll();
      await new Promise(r => setTimeout(r, 3500)); // clSoon : 3 s
      await CL.chain;
      if (!CL.fly.size) break;
    }
    await new Promise(r => setTimeout(r, 500));
  }, ms);
const docs = (page, path) =>
  page.evaluate(async path => {
    const q = await CL.fs.collection(path).get({ source: 'server' });
    return Object.fromEntries(q.docs.map(d => [d.id, d.data()]));
  }, path);
const ok = (c, m) => {
  console.log((c ? 'OK   ' : 'FAIL ') + m);
  if (!c) process.exitCode = 1;
};

(async () => {
  await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-melod/databases/(default)/documents', {
    method: 'DELETE'
  });
  await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-melod/accounts', { method: 'DELETE' });
  const b = await chromium.launch();
  // ---------- appareil A : données 4.07 migrées, renvoi 4.x et version perso retirée en ligne ----------
  const A0 = await device(b, 'A0');
  const uid = await signIn(A0);
  const U = now - 100000;
  // état en ligne laissé par la 4.x : un renvoi de chanson commune et la version perso d'une chanson à deux versions
  await A0.evaluate(
    async ({ uid, U, P }) => {
      const part = () => P;
      const col = CL.fs.collection('users').doc(uid).collection('songs');
      await col
        .doc('c1')
        .set({
          j: JSON.stringify({ perso: { fav: true, shift: 3 }, ref: 'g' }),
          u: U,
          d: false,
          p: 0,
          by: 'max@test.fr',
          su: firebase.firestore.FieldValue.serverTimestamp()
        });
      await col
        .doc('sp2')
        .set({
          j: JSON.stringify({
            id: 'sp2',
            title: 'Deux versions',
            artist: 'D',
            parts: part('ma version', 'F'),
            fav: true,
            shift: -1,
            twin: 'g2'
          }),
          u: U,
          d: false,
          p: 0,
          by: 'max@test.fr',
          su: firebase.firestore.FieldValue.serverTimestamp()
        });
      await CL.auth.signOut();
    },
    { uid, U, P: part('ma version', 'F') }
  );
  await A0.context().close();
  const seed = {
    fn: async ({ songs, lists, meta }) => {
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
          const t = r.result.transaction(['songs', 'lists', 'meta'], 'readwrite');
          songs.forEach(s => t.objectStore('songs').put(s));
          lists.forEach(l => t.objectStore('lists').put(l));
          for (const [k, v] of Object.entries(meta)) t.objectStore('meta').put(v, k);
          t.oncomplete = () => {
            r.result.close();
            res();
          };
          t.onerror = rej;
        };
      });
    },
    arg: {
      songs: [
        {
          id: 'sp1',
          scope: 'p',
          title: 'Perso seule',
          artist: 'A',
          parts: part('perso', 'C'),
          fav: true,
          shift: 2,
          created: U,
          updated: U
        },
        {
          id: 'c1',
          scope: 'c',
          title: 'Commune',
          artist: 'C',
          parts: part('commune', 'E'),
          fav: true,
          shift: 3,
          created: U,
          updated: U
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
          created: U,
          updated: U
        },
        {
          id: 'g2',
          scope: 'g',
          twin: 'sp2',
          title: 'Deux versions',
          artist: 'D',
          parts: part('version du groupe', 'G'),
          created: U - 5,
          updated: U
        }
      ],
      lists: [
        { id: 'L2', name: 'Répète IMT', grp: 'melodimt', songIds: ['g2', 'c1'], created: U, updated: U }
      ],
      meta: {
        cloud: {
          uid,
          email: UID_EMAIL,
          on: false,
          b: { me: { s: { c1: U, sp2: U }, l: {} }, g: { s: { g2: U, c1: U }, l: {} } },
          su: {},
          rx: {},
          pk: {}
        }
      }
    }
  };
  const A = await device(b, 'A', seed);
  await signIn(A);
  await settle(A, 15000);
  let me = await docs(A, `users/${uid}/songs`);
  const J = d => (d && !d.d ? JSON.parse(d.j) : null);
  console.log(
    'c1 en ligne :',
    JSON.stringify(me.c1),
    await A.evaluate(() =>
      JSON.stringify([S.songs.get('c1') && S.songs.get('c1').sp, CL.meta.b.me.s.c1, CL.R.me.s.get('c1')])
    )
  );
  ok(
    J(me.c1) &&
      J(me.c1).title === 'Commune' &&
      J(me.c1).perso &&
      J(me.c1).perso.fav === true &&
      J(me.c1).perso.shift === 3,
    'ancien renvoi c1 remplacé par la chanson complète, couche dans perso'
  );
  ok(me.sp2 && me.sp2.d === true, 'ancienne version perso sp2 supprimée en ligne (pierre tombale)');
  ok(
    J(me.g2) && J(me.g2).parts[0].lines[0].text === 'ma version' && J(me.g2).perso.fav === true,
    'g2 : la version perso envoyée sous l’identifiant de la famille'
  );
  ok(
    J(me.sp1) &&
      !('scope' in J(me.sp1)) &&
      !('sp' in J(me.sp1)) &&
      J(me.sp1).fam === 'sp1' &&
      J(me.sp1).perso.shift === 2,
    'sp1 : sans scope ni sp, avec fam et perso'
  );
  const ml = await docs(A, `users/${uid}/lists`);
  ok(
    J(ml.L2) && !('grp' in J(ml.L2)) && J(ml.L2).lab && J(ml.L2).lab.g2 === 'Deux versions — D',
    'liste du groupe devenue perso, avec lab'
  );

  if (process.env.ONLY_ME) {
    console.log(
      'errors:',
      A.errs.filter(e => !/Service Worker|400/.test(e))
    );
    await b.close();
    return;
  }
  // ---------- deux groupes de test ----------
  await A.evaluate(async () => {
    const g = id => CL.fs.collection('groups').doc(id);
    const by = 'max@test.fr',
      su = () => firebase.firestore.FieldValue.serverTimestamp();
    const part = t => [
      { id: 'p1', name: 'Couplet', type: 'couplet', lines: [{ id: 'l1', k: 'l', text: t, ch: [] }] }
    ];
    await g('test1').set({ name: 'Test 1', owner: by, m: { [by]: 'a' }, emails: [by], u: Date.now() });
    await g('test2').set({
      name: 'Test 2',
      owner: 'autre@test.fr',
      m: { 'autre@test.fr': 'a', [by]: 'r' },
      emails: ['autre@test.fr', by],
      u: Date.now()
    });
    await g('test1')
      .collection('songs')
      .doc('k1')
      .set({
        j: JSON.stringify({
          id: 'k1',
          title: 'Chanson du groupe 1',
          artist: 'X',
          parts: part('groupe un'),
          fam: 'k1'
        }),
        u: 1000,
        d: false,
        p: 0,
        by,
        su: su()
      });
    await g('test2')
      .collection('songs')
      .doc('k2')
      .set({
        j: JSON.stringify({
          id: 'k2',
          title: 'Chanson du groupe 2',
          artist: 'Y',
          parts: part('groupe deux'),
          fam: 'k2'
        }),
        u: 1000,
        d: false,
        p: 0,
        by: 'autre@test.fr',
        lk: true,
        su: su()
      });
    await g('test1')
      .collection('lists')
      .doc('gl1')
      .set({
        j: JSON.stringify({ id: 'gl1', name: 'Liste du groupe', songIds: ['k1'], created: 1, updated: 1000 }),
        u: 1000,
        d: false,
        p: 0,
        by,
        su: su()
      });
  });
  // appareil B : neuf, même compte
  const B = await device(b, 'B');
  await signIn(B);
  await B.evaluate(() => clSetGroups(['test1', 'test2']));
  await settle(B, 15000);
  let st = await B.evaluate(() => ({
    songs: [...S.songs.values()].map(s => [s.id, s.sp, s.fam, !!s.fav, s.shift, !!s.lock]).sort(),
    lists: [...S.lists.values()].map(l => [l.id, l.sp, l.songIds.join(',')]).sort(),
    perso: Object.fromEntries(S.perso),
    grps: [...CL.grps].map(([g, x]) => [g, x.st]),
    role: [spRole('test1'), spRole('test2')]
  }));
  console.log(JSON.stringify(st));
  const has = (id, sp) => st.songs.some(x => x[0] === id && x[1] === sp);
  ok(
    has('sp1', 'me') && has('c1', 'me') && has('g2', 'me') && !st.songs.some(x => x[0] === 'sp2'),
    'B reçoit les chansons perso (sans sp2)'
  );
  ok(
    st.songs.some(x => x[0] === 'c1' && x[3] && x[4] === 3),
    'B : couche perso de c1 lue dans le champ perso'
  );
  ok(has('k1', 'test1') && has('k2', 'test2'), 'B : chansons des deux groupes, avec leur espace');
  ok(
    st.songs.some(x => x[0] === 'k2' && x[5]),
    'B : verrou de k2 (lk) repris'
  );
  ok(
    st.lists.some(x => x[0] === 'gl1' && x[1] === 'test1'),
    'B : liste du groupe avec sp = test1'
  );
  ok(st.role[0] === 'a' && st.role[1] === 'r', 'rôles lus dans le document du groupe (m, owner)');

  // couche perso d'une chanson de groupe : renvoi perso, rien dans le groupe
  await B.evaluate(async () => {
    const s = S.songs.get('k1');
    s.fav = true;
    s.shift = 2;
    await saveSong(s);
  });
  await settle(B, 15000);
  me = await docs(B, `users/${uid}/songs`);
  const g1 = await docs(B, 'groups/test1/songs');
  ok(
    J(me.k1) &&
      J(me.k1).ref &&
      J(me.k1).ref.s === 'test1' &&
      J(me.k1).ref.id === 'k1' &&
      J(me.k1).perso.fav === true &&
      J(me.k1).perso.shift === 2,
    'renvoi perso users/{uid}/songs/k1 = { ref, perso }'
  );
  ok(
    !('perso' in J(g1.k1)) && !('fav' in J(g1.k1)) && !('shift' in J(g1.k1)),
    'la couche perso ne va pas dans le groupe'
  );

  // A rejoint test1 : la couche perso suit
  await A.evaluate(() => clSetGroups(['test1']));
  await settle(A, 15000);
  let a = await A.evaluate(() => {
    const s = S.songs.get('k1');
    return s && [s.sp, !!s.fav, s.shift, S.perso.get('k1')];
  });
  ok(
    a && a[0] === 'test1' && a[1] && a[2] === 2,
    'A : k1 reçue avec la couche perso du renvoi (favori, transposition)'
  );

  // A modifie le contenu de k1 : B le reçoit
  await A.evaluate(async () => {
    const s = S.songs.get('k1');
    s.parts[0].lines[0].text = 'groupe un modifié';
    await saveSong(s);
  });
  await settle(A, 15000);
  await settle(B, 15000);
  a = await B.evaluate(() => {
    const s = S.songs.get('k1');
    return [s.parts[0].lines[0].text, !!s.fav, s.shift];
  });
  ok(a[0] === 'groupe un modifié' && a[1] && a[2] === 2, 'B : contenu de k1 mis à jour, couche perso gardée');
  const g1b = await docs(B, 'groups/test1/songs');
  ok(!('perso' in J(g1b.k1)) && !('sp' in J(g1b.k1)), 'document du groupe sans perso ni sp');

  // B adapte k1 en perso : k1__me avec la couche, le renvoi perso disparaît
  await B.evaluate(async () => {
    const k = S.songs.get('k1'),
      n = normalizeSong({
        ...clone(strip(k)),
        id: 'k1__me',
        sp: 'me',
        up: { s: 'test1', id: 'k1', u: k.updated }
      });
    n.parts[0].lines[0].text = 'mon adaptation';
    clPersoApply(n, clPersoOf(k));
    await saveSong(n);
  });
  await settle(B, 15000);
  me = await docs(B, `users/${uid}/songs`);
  ok(
    J(me['k1__me']) &&
      J(me['k1__me']).fam === 'k1' &&
      J(me['k1__me']).up.s === 'test1' &&
      J(me['k1__me']).perso.fav === true,
    'adaptation k1__me : fam, up et couche perso dans son document'
  );
  ok(me.k1 && me.k1.d === true, 'le renvoi perso k1 est retiré (la couche est passée dans l’adaptation)');
  await settle(A, 15000);
  a = await A.evaluate(() => [
    S.songs.has('k1__me'),
    S.songs.get('k1__me') && S.songs.get('k1__me').sp,
    !!S.songs.get('k1').fav
  ]);
  ok(a[0] && a[1] === 'me' && a[2], 'A : reçoit l’adaptation, la couche reste sur la version du groupe');

  // liste perso : familles
  await B.evaluate(async () => {
    const l = newList('Mix', 'me');
    l.songIds = ['k1', 'sp1'];
    await saveList(l);
  });
  await settle(B, 10000);
  a = await B.evaluate(() => {
    const l = [...S.lists.values()].find(x => x.name === 'Mix');
    return [listSong(l, 'k1').id, l.lab.k1];
  });
  ok(
    a[0] === 'k1__me' && a[1] === 'Chanson du groupe 1 — X',
    'liste perso : la famille k1 montre la version perso (k1__me), lab tenu à jour'
  );

  // paquets d'un groupe
  await A.evaluate(() => clPackCheck('test1', true));
  await A.waitForTimeout(1500);
  const pk = await docs(A, 'groups/test1/packs');
  ok(pk.s0 && pk.l0, 'paquets écrits sous groups/test1/packs');
  const C = await device(b, 'C');
  await signIn(C);
  await C.evaluate(() => clSetGroups(['test1']));
  await settle(C, 10000);
  a = await C.evaluate(() => [
    S.songs.has('k1'),
    S.songs.get('k1') && S.songs.get('k1').parts[0].lines[0].text,
    CL.ops.r
  ]);
  ok(
    a[0] && a[1] === 'groupe un modifié',
    'appareil C : groupe lu depuis les paquets (' + a[2] + ' lectures)'
  );

  // un groupe retiré n'est plus écouté
  await C.evaluate(() => clSetGroups([]));
  a = await C.evaluate(() => [LIBS.join(','), CL.grps.size, S.songs.has('k1')]);
  // le catalogue (CO1) reste pour un compte accepté : seuls les groupes partent
  ok(
    a[0] === 'me,officiel' && a[1] === 1 && a[2],
    'clSetGroups([]) : plus d’écoute des groupes (le catalogue reste), les chansons restent sur l’appareil'
  );

  const errs = [...A.errs, ...B.errs, ...C.errs].filter(
    e => !/useEmulator|emulator|Firestore \(.*\): Could not reach|WebChannel/i.test(e)
  );
  console.log('errors:', errs.slice(0, 20));
  await b.close();
})();
