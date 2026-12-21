/* Mode « en ligne seulement » pour les groupes (specs 5.0, § 9.4), avec l'émulateur et les vraies règles : Bob,
   synchro perso désactivée, passe en ligne seulement depuis Plus › Compte et groupes (récapitulatif : sa
   bibliothèque perso reste). Après le redémarrage, le groupe est relu en entier ; seules la chanson ouverte et
   celle de la liste du groupe restent sur le disque. Une chanson gardée supprimée en ligne est supprimée sur
   l'appareil (jamais renvoyée), une chanson en mémoire modifiée en ligne arrive, une modification faite ici part.
   Hors ligne, l'app s'ouvre avec la bibliothèque perso et les chansons gardées. Mêmes prérequis que
   tests/cp1-compte.js. Captures dans CAP (/tmp/o1g). */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc } = require('firebase/firestore');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/o1g';
fs.mkdirSync(CAP, { recursive: true });
const PW = 'secret123';
const BOB = { uid: 'u_bob', email: 'bob@test.fr', name: 'Bob' };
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
const ok = (c, m) => {
  console.log((c ? 'OK   ' : 'FAIL ') + m);
  if (!c) process.exitCode = 1;
};
const waitFor = (page, fn, arg, ms = 10000) =>
  page.waitForFunction(fn, arg, { timeout: ms, polling: 200 }).then(
    () => true,
    () => false
  );
const diskSongs = page =>
  page.evaluate(() => DB.tx('songs', 'readonly', s => s.getAllKeys()).then(k => k.sort()));

(async () => {
  await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-melod/databases/(default)/documents', {
    method: 'DELETE'
  });
  await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-melod/accounts', { method: 'DELETE' });
  const r = await fetch(
    'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-melod/accounts',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        localId: BOB.uid,
        email: BOB.email,
        password: PW,
        emailVerified: true,
        displayName: BOB.name
      })
    }
  );
  if (!r.ok) throw new Error('compte : ' + (await r.text()));
  const env = await initializeTestEnvironment({
    projectId: 'demo-melod',
    firestore: {
      host: '127.0.0.1',
      port: 8080,
      rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8')
    }
  });
  const part = t => [
    { id: 'p1', name: 'Couplet', type: 'couplet', lines: [{ id: 'l1', k: 'l', text: t, ch: [] }] }
  ];
  const sdoc = (id, title, u = 1000, p = 0) => ({
    j: JSON.stringify({
      id,
      title,
      artist: 'Test',
      parts: part(title),
      fam: id,
      sp: 'grpa',
      created: 1000,
      updated: u
    }),
    u,
    d: false,
    p,
    by: BOB.email,
    su: new Date()
  });
  const W = f => env.withSecurityRulesDisabled(c => f(c.firestore()));
  const raw = async p => {
    let o = null;
    await W(async f => {
      const d = await getDoc(doc(f, p));
      o = d.exists() ? d.data() : null;
    });
    return o;
  };
  await W(async f => {
    await setDoc(doc(f, 'access', BOB.uid), { ok: true, email: BOB.email, u: 1 });
    await setDoc(doc(f, 'groups/grpa'), {
      name: 'Chorale',
      owner: BOB.email,
      m: { [BOB.email]: 'a' },
      emails: [BOB.email],
      u: 1
    });
    for (let i = 1; i <= 5; i++)
      await setDoc(doc(f, 'groups/grpa/songs/ga' + i), sdoc('ga' + i, 'Chorale ' + i));
    await setDoc(doc(f, 'groups/grpa/lists/gl1'), {
      j: JSON.stringify({
        id: 'gl1',
        name: 'Concert',
        songIds: ['ga2'],
        sp: 'grpa',
        created: 1000,
        updated: 1000
      }),
      u: 1000,
      d: false,
      p: 0,
      by: BOB.email,
      su: new Date()
    });
  });

  const b = await chromium.launch();
  const ctx = await b.newContext({
    serviceWorkers: 'block',
    bypassCSP: true,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1
  });
  await ctx.addInitScript(init);
  await ctx.route(BASE + 'js/firebase-config.js', r =>
    r.fulfill({
      contentType: 'text/javascript',
      body: "const FIREBASE_CONFIG = { apiKey: 'demo-key', authDomain: 'demo-melod.firebaseapp.com', projectId: 'demo-melod' };"
    })
  );
  const tel = await ctx.newPage();
  const errs = [];
  tel.on('pageerror', e => errs.push('pageerror ' + e.message));
  tel.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 200)));
  await tel.goto(BASE + 'index.html');
  await tel.waitForTimeout(800);
  await tel.evaluate(async () => {
    S.prefs.tour = 'never';
    savePrefs();
    CL.meta.ps = { u_bob: false }; // synchro perso désactivée, sans la question
    await saveSong(normalizeSong({ id: 'perso1', title: 'Ma perso', artist: 'Moi', parts: [], sp: 'me' }));
  });
  ok(
    await tel.evaluate(
      async ({ e, p }) => {
        await cloudInit();
        await CL.auth.signInWithEmailAndPassword(e, p);
        for (let i = 0; i < 150 && !(CL.acc === 'ok' && clAllReady() && S.songs.has('ga5')); i++)
          await new Promise(r => setTimeout(r, 100));
        return CL.acc === 'ok' && S.songs.has('ga5') && S.lists.has('gl1') && !psOn();
      },
      { e: BOB.email, p: PW }
    ),
    'Bob connecté, synchro perso désactivée, groupe synchronisé'
  );
  await tel.evaluate(() => openSong('ga1'));
  await tel.waitForTimeout(500);

  // ---- passer en ligne seulement depuis Plus › Compte et groupes
  await tel.evaluate(() => {
    S.moreSec = 'compte';
    show('mset');
  });
  await tel.waitForTimeout(500);
  ok(
    (await tel.textContent('#stocard')).includes('ta bibliothèque perso reste ici'),
    'réglage : sans synchro perso, seuls les groupes et le catalogue sont concernés'
  );
  await tel.click('#stocard [data-a="stomode"][data-v="online"]');
  ok(
    await waitFor(tel, () => !!document.querySelector('#modal [data-a="mok"]'), null, 30000),
    'récapitulatif'
  );
  const rc = await tel.textContent('#modal');
  ok(
    /3 chansons de tes groupes/.test(rc) &&
      rc.includes('bibliothèque perso reste') &&
      /2 chansons de tes groupes et du catalogue restent/.test(rc),
    'récapitulatif : 3 retirées, 2 gardées, la perso reste'
  );
  await tel.screenshot({ path: path.join(CAP, 'telephone-recap-groupes.png') });
  await tel.click('#modal [data-a="mok"]');
  await tel.waitForTimeout(1500);
  await tel.waitForLoadState('load');
  ok(
    await waitFor(
      tel,
      () => typeof STO !== 'undefined' && STO.mode === 'groups' && DB.mix && !DB.online,
      null,
      15000
    ),
    'redémarrage en mode groupes seulement'
  );
  ok(
    await waitFor(tel, () => STO.read && S.songs.has('ga5') && CL.ops.open >= 0, null, 30000),
    'le groupe est relu en entier à l’ouverture'
  );
  await tel.waitForTimeout(2500);
  ok(
    JSON.stringify(await diskSongs(tel)) === JSON.stringify(['ga1', 'ga2', 'perso1']),
    'sur le disque : la chanson ouverte, celle de la liste du groupe et la perso'
  );
  await tel.evaluate(() => {
    S.moreSec = 'compte';
    show('mset');
  });
  await tel.waitForTimeout(500);
  ok(
    (await tel.textContent('#stocard')).includes('Tes groupes et le catalogue sont lus en ligne'),
    'réglage : explication du mode groupes seulement'
  );
  await tel.locator('#stocard').screenshot({ path: path.join(CAP, 'telephone-reglage-groupes.png') });

  // ---- changements en ligne pendant l'absence
  await W(async f => {
    await setDoc(doc(f, 'groups/grpa/songs/ga1'), {
      j: '',
      u: 5000,
      d: true,
      p: 1000,
      by: BOB.email,
      su: new Date()
    });
    await setDoc(doc(f, 'groups/grpa/songs/ga3'), sdoc('ga3', 'Chorale 3 changée', 6000, 1000));
  });
  await tel.reload();
  ok(await waitFor(tel, () => STO.read && CL.ops.open >= 0, null, 30000), 'redémarrage : lecture en ligne');
  ok(
    await waitFor(
      tel,
      () => !S.songs.has('ga1') && S.songs.get('ga3') && S.songs.get('ga3').title === 'Chorale 3 changée',
      null,
      15000
    ),
    'chanson gardée supprimée en ligne : supprimée ici ; chanson en mémoire modifiée : arrive'
  );
  await tel.waitForTimeout(2500);
  const g1 = await raw('groups/grpa/songs/ga1');
  ok(g1 && g1.d === true, 'la chanson supprimée n’est pas renvoyée en ligne');
  ok(!(await diskSongs(tel)).includes('ga1'), 'et quitte le disque');

  // ---- une modification faite ici part en ligne
  await tel.evaluate(async () => {
    const s = S.songs.get('ga4');
    s.title = 'Chorale 4 ici';
    await saveSong(s);
  });
  let g4 = null;
  for (let i = 0; i < 30; i++) {
    g4 = await raw('groups/grpa/songs/ga4');
    if (g4 && g4.j.includes('Chorale 4 ici')) break;
    await tel.waitForTimeout(500);
  }
  ok(g4 && g4.j.includes('Chorale 4 ici'), 'modification d’une chanson en mémoire : envoyée');
  ok(await waitFor(tel, () => !STO.pend.size, null, 10000), 'file d’envoi vide après confirmation');

  // ---- hors ligne : la perso et les chansons gardées
  // (sans service worker, l'app ne se recharge pas hors ligne : on coupe seulement l'accès au serveur)
  await ctx.route(/127\.0\.0\.1:(8080|9099)/, r => r.abort());
  await tel.reload();
  await tel.waitForTimeout(1500);
  const off = await tel.evaluate(() => ({ gate: STO.gate, ids: [...S.songs.keys()].sort() }));
  ok(
    off.gate === '' && off.ids.includes('perso1') && off.ids.includes('ga2') && !off.ids.includes('ga5'),
    'hors ligne : l’app s’ouvre avec la perso et les chansons gardées'
  );

  for (const e of errs)
    if (
      !/permission|offline|WebChannel|net::|unavailable|ERR_INTERNET|Service Worker|Failed to load resource/.test(
        e
      )
    ) {
      console.log('ERREUR ' + e);
      process.exitCode = 1;
    }
  await b.close();
  await env.cleanup();
  console.log(process.exitCode ? 'ÉCHEC' : 'TOUT PASSE');
  process.exit();
})();
