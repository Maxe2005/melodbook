const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const UID_EMAIL = 'jeu@test.fr',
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
      if (!window.__psAuto) {
        const f = psCheck;
        psCheck = () => (psSet(true), f());
        window.__psAuto = 1;
      }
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

/* PJ2 (5.75) : journal de jeu d'une chanson perso (création ou adaptation) entre deux appareils du même compte,
   avec l'émulateur Firestore (lancer d'abord l'émulateur, comme pour es1-synchro.js). Les parties partent en
   ligne, arrivent sur l'autre appareil, et des parties jouées des deux côtés en même temps se réunissent, sans
   conflit ni entrée dans l'historique en ligne. */
const playOn = (page, title) =>
  page.evaluate(t => {
    const s = [...S.songs.values()].find(x => x.title === t);
    openSong(s.id);
    startScroll();
    stopScroll();
    return s.id;
  }, title);
const devs = (page, title) =>
  page.evaluate(t => {
    const s = [...S.songs.values()].find(x => x.title === t);
    const o = {};
    for (const [k, e] of Object.entries((s && s.pl) || {})) o[k] = e.n;
    return { o, dev: PL_DEV, n: s ? plStats(s).n : -1, cf: CL.cfl.size };
  }, title);
(async () => {
  await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-melod/databases/(default)/documents', {
    method: 'DELETE'
  });
  await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-melod/accounts', { method: 'DELETE' });
  const b = await chromium.launch();
  const A = await device(b, 'A');
  const uid = await signIn(A);
  await A.evaluate(
    async P => {
      const s = normalizeSong({ id: 'pj2a', title: 'Ma chanson', artist: 'Moi', parts: P });
      await saveSong(s);
    },
    part('la la', 'Am')
  );
  await settle(A);
  const B = await device(b, 'B');
  await signIn(B);
  await settle(B);
  ok((await devs(B, 'Ma chanson')).n === 0, 'B a la chanson perso, jamais jouée');
  // A joue
  const u0 = (await docs(A, `users/${uid}/songs`)).pj2a.u;
  await playOn(A, 'Ma chanson');
  await settle(A);
  const d1 = (await docs(A, `users/${uid}/songs`)).pj2a;
  ok(d1.u > u0 && /"pl":\{/.test(d1.j), 'la partie de A part en ligne avec la chanson perso');
  const h1 = await docs(A, `users/${uid}/songs/pj2a/h`);
  ok(!Object.keys(h1).length, 'pas d’entrée dans l’historique en ligne (contenu inchangé)');
  await settle(B);
  const a = await devs(A, 'Ma chanson'),
    b1 = await devs(B, 'Ma chanson');
  ok(b1.n === 1 && b1.o[a.dev] === 1, `B voit la partie de A (${JSON.stringify(b1.o)})`);
  // les deux jouent en même temps, avant toute synchro
  await playOn(A, 'Ma chanson');
  await playOn(B, 'Ma chanson');
  await Promise.all([settle(A, 9000), settle(B, 9000)]);
  await settle(A);
  await settle(B);
  const a2 = await devs(A, 'Ma chanson'),
    b2 = await devs(B, 'Ma chanson');
  ok(
    a2.o[a.dev] === 2 && a2.o[b1.dev] === 1 && a2.n === 3,
    `A : parties des deux appareils (${JSON.stringify(a2.o)})`
  );
  ok(
    b2.o[a.dev] === 2 && b2.o[b1.dev] === 1 && b2.n === 3,
    `B : parties des deux appareils (${JSON.stringify(b2.o)})`
  );
  ok(!a2.cf && !b2.cf, 'aucune « deux versions à départager »');
  const d2 = (await docs(A, `users/${uid}/songs`)).pj2a;
  const pl = JSON.parse(d2.j).perso.pl || {};
  if (process.env.DBG) {
    console.log('online', d2.u, JSON.stringify(pl));
    for (const P of [A, B])
      console.log(
        await P.evaluate(() => {
          const s = S.songs.get('pj2a');
          return JSON.stringify({
            u: s.updated,
            b: CL.meta.b.me.s.pj2a,
            r: CL.R.me.s.get('pj2a') && CL.R.me.s.get('pj2a').u,
            fly: [...CL.fly]
          });
        })
      );
  }
  ok(pl[a.dev] && pl[a.dev].n === 2 && pl[b1.dev] && pl[b1.dev].n === 1, 'en ligne : le journal réuni');
  const errs = [...A.errs, ...B.errs].filter(
    e => !/favicon|ERR_|Firestore \(|offline|WebChannel|Service Worker|status of 400/i.test(e)
  ); // 400 : l'écriture perdante des deux envois simultanés, recomparée ensuite;
  ok(!errs.length, 'pas d’erreur' + (errs.length ? ' : ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
})();
