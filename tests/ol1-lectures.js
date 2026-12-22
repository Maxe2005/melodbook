/* OL1 (specs 5.5, § 6) : lectures de la base à l'ouverture, avec l'émulateur et les vraies règles.
   Jeu de données : catalogue de 700 chansons, Chorale (300 chansons, Ana admin), Quartet (100 chansons, Ana
   éditrice), perso d'Ana synchronisée (50 chansons), chacun avec ses paquets de démarrage à jour.
   Mesures (CL.ops.ob : lectures du démarrage par espace) :
     - mode « tout sur l'appareil » : première ouverture d'un nouvel appareil, réouverture ;
     - mode « en ligne seulement » : passage, réouverture sans changement, réouverture après 60 changements dans
       Chorale (paquets refaits par l'appareil d'Ana au-delà de 50 changements), nouvel appareil ;
     - premier chargement : Léo, Lecteur ajouté à Chorale juste après une copie de 100 chansons (paquets refaits
       tout de suite par l'appareil qui copie), Zoé, compte tout juste approuvé qui reçoit le catalogue.
   Vérifie aussi la copie compressée (meta › oc:{lb}, effacée par la déconnexion et par le passage en mode
   « tout sur l'appareil »), l'écran déconnecté (« Utiliser une adresse e-mail », « Utiliser l'app sans compte »
   qui passe au-dessus de l'écran, sans téléchargement, file d'envoi conservée).
   Prérequis : ceux de tests/cp1-compte.js. MESURE=1 : n'affiche que les chiffres, sans vérifier les objectifs.
   Captures dans CAP (/tmp/ol1). Dure environ 3 minutes. */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { chromium } = require('playwright');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, writeBatch, Timestamp, Bytes } = require('firebase/firestore');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/ol1';
const MESURE = !!process.env.MESURE;
fs.mkdirSync(CAP, { recursive: true });
const PW = 'secret123';
const U = {
  ana: { uid: 'u_ana', email: 'ana@test.fr', name: 'Ana' },
  leo: { uid: 'u_leo', email: 'leo@test.fr', name: 'Léo' },
  zoe: { uid: 'u_zoe', email: 'zoe@test.fr', name: 'Zoé' },
  bob: { uid: 'u_bob', email: 'bob@test.fr', name: 'Bob' }
};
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
const goal = (c, m) => (MESURE ? console.log('     ' + m) : ok(c, m));
const waitFor = (page, fn, arg, ms = 10000) =>
  page.waitForFunction(fn, arg, { timeout: ms, polling: 200 }).then(
    () => true,
    () => false
  );
const NOMS = { me: 'perso', grpa: 'Chorale', grpb: 'Quartet', officiel: 'catalogue', autre: 'autre' };
const TABLE = [];
/* lectures du démarrage, par espace */
async function measure(page, label) {
  await waitFor(page, () => CL.ops.open >= 0 && !STO.gate, null, 90000);
  const m = await page.evaluate(async () => {
    await CL.chain;
    await new Promise(r => setTimeout(r, 300));
    await CL.chain;
    return { t: CL.ops.open, by: CL.ops.ob || {}, n: S.songs.size };
  });
  const by = Object.entries(m.by)
    .map(([k, v]) => `${NOMS[k] || k} ${v}`)
    .join(', ');
  console.log(`  ${label} : ${m.t} lectures (${by}) · ${m.n} chansons`);
  TABLE.push([label, m.t, m.by]);
  return m;
}

(async () => {
  await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-melod/databases/(default)/documents', {
    method: 'DELETE'
  });
  await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-melod/accounts', { method: 'DELETE' });
  for (const u of Object.values(U)) {
    const r = await fetch(
      'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-melod/accounts',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
        body: JSON.stringify({
          localId: u.uid,
          email: u.email,
          password: PW,
          emailVerified: true,
          displayName: u.name
        })
      }
    );
    if (!r.ok) throw new Error('compte : ' + (await r.text()));
  }
  const env = await initializeTestEnvironment({
    projectId: 'demo-melod',
    firestore: {
      host: '127.0.0.1',
      port: 8080,
      rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8')
    }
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
  // une chanson d'environ 1,5 Ko, comme une vraie
  const lyr = t =>
    Array.from({ length: 12 }, (_, i) => ({
      id: 'l' + i,
      k: 'l',
      text: `${t} : ligne ${i} des paroles, assez longue pour ressembler à une vraie chanson`,
      ch: [{ c: 'G', p: 0 }, { c: 'D', p: 12 }]
    }));
  const song = (id, sp, title, u = 1000) => ({
    id,
    title,
    artist: 'Artiste ' + (id.length % 7),
    parts: [{ id: 'p1', name: 'Couplet', type: 'couplet', lines: lyr(title) }],
    fam: id,
    ...(sp === 'me' ? {} : { sp }),
    created: 1000,
    updated: u
  });
  const T0MS = Date.now() - 3600e3,
    T0 = Timestamp.fromMillis(T0MS),
    TS = i => Timestamp.fromMillis(T0MS - 60000 + i); // dates serveur toutes différentes, comme en vrai
  const root = lb => (lb === 'me' ? 'users/' + U.ana.uid : 'groups/' + lb);
  /* une bibliothèque de n chansons et une liste, avec ses paquets à jour (comme les aurait faits un appareil) */
  async function seed(lb, pre, n, by) {
    const e = [];
    await W(async f => {
      let bt = writeBatch(f),
        c = 0;
      for (let i = 1; i <= n; i++) {
        const id = pre + i,
          j = JSON.stringify(song(id, lb, `${pre.toUpperCase()} ${i}`));
        bt.set(doc(f, `${root(lb)}/songs/${id}`), { j, u: 1000, d: false, p: 0, by, su: TS(i) });
        e.push([id, 1000, j, by]);
        if (++c === 400) {
          await bt.commit();
          bt = writeBatch(f);
          c = 0;
        }
      }
      await bt.commit();
      const lj = JSON.stringify({
        id: pre + 'l',
        name: 'Liste ' + pre,
        songIds: [pre + '1', pre + '2'],
        ...(lb === 'me' ? {} : { sp: lb }),
        created: 1000,
        updated: 1000
      });
      await setDoc(doc(f, `${root(lb)}/lists/${pre}l`), { j: lj, u: 1000, d: false, p: 0, by, su: T0 });
      for (const [k, list] of [
        ['s', e],
        ['l', [[pre + 'l', 1000, lj, by]]]
      ]) {
        const z = zlib.gzipSync(JSON.stringify({ v: 1, e: list }));
        await setDoc(doc(f, `${root(lb)}/packs/${k}0`), {
          v: 1,
          k,
          i: 0,
          of: 1,
          b: 'seed' + k,
          n: list.length,
          w: T0,
          su: Timestamp.now(),
          by,
          c: 'gz',
          z: Bytes.fromUint8Array(new Uint8Array(z))
        });
      }
    });
  }
  await W(async f => {
    for (const u of [U.ana, U.leo, U.bob])
      await setDoc(doc(f, 'access', u.uid), { ok: true, email: u.email, u: 1 });
    await setDoc(doc(f, 'groups/grpa'), {
      name: 'Chorale',
      owner: U.ana.email,
      m: { [U.ana.email]: 'a', [U.bob.email]: 'e' },
      emails: [U.ana.email, U.bob.email],
      u: 1
    });
    await setDoc(doc(f, 'groups/grpb'), {
      name: 'Quartet',
      owner: U.bob.email,
      m: { [U.bob.email]: 'a', [U.ana.email]: 'e' },
      emails: [U.bob.email, U.ana.email],
      u: 1
    });
    await setDoc(doc(f, `users/${U.ana.uid}`), { name: 'Ana', email: U.ana.email, sync: true, u: 1 });
  });
  await seed('officiel', 'of', 700, 'max@test.fr');
  await seed('grpa', 'ga', 300, U.bob.email);
  await seed('grpb', 'gb', 100, U.bob.email);
  await seed('me', 'pe', 50, U.ana.email);
  console.log('jeu de données prêt');

  const b = await chromium.launch();
  const mkCtx = async (vp = { width: 390, height: 844 }) => {
    const ctx = await b.newContext({ serviceWorkers: 'block', bypassCSP: true, viewport: vp, deviceScaleFactor: 1 });
    await ctx.addInitScript(init);
    await ctx.route(BASE + 'js/firebase-config.js', r =>
      r.fulfill({
        contentType: 'text/javascript',
        body: "const FIREBASE_CONFIG = { apiKey: 'demo-key', authDomain: 'demo-melod.firebaseapp.com', projectId: 'demo-melod' };"
      })
    );
    return ctx;
  };
  const errs = [];
  const open = async (ctx, name, mode) => {
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(name + ' pageerror ' + e.message));
    p.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errs.push(name + ' ' + m.text().slice(0, 200)));
    await p.goto(BASE + 'index.html');
    await p.waitForTimeout(800);
    await p.evaluate(m => {
      S.prefs.tour = 'never';
      if (m) S.prefs.dataMode = m;
      savePrefs();
    }, mode);
    if (mode) {
      await p.waitForTimeout(300);
      await p.reload();
      await p.waitForTimeout(800);
    }
    return p;
  };
  const signIn = (p, u) =>
    p.evaluate(
      async ({ e, pw, uid }) => {
        await cloudInit();
        CL.meta.ps = { ...(CL.meta.ps || {}), [uid]: true };
        await CL.auth.signInWithEmailAndPassword(e, pw);
        for (let i = 0; i < 100 && CL.acc === '?'; i++) await new Promise(r => setTimeout(r, 100));
        return CL.acc;
      },
      { e: u.email, pw: PW, uid: u.uid }
    );
  const settle = p =>
    p.evaluate(async () => {
      await new Promise(r => setTimeout(r, 800));
      for (let i = 0; i < 30; i++) {
        await clAll();
        await CL.chain;
        if (!CL.fly.size) break;
        await new Promise(r => setTimeout(r, 500));
      }
      await new Promise(r => setTimeout(r, 2500)); // la copie compressée part après la lecture
    });
  const oc = p =>
    p.evaluate(() =>
      DB.tx('meta', 'readonly', s => s.getAllKeys()).then(k => k.filter(x => /^oc:/.test(x)).sort())
    );

  // ---- 1. tout sur l'appareil, nouvel appareil puis réouverture
  console.log('Mode « tout sur l’appareil » (Ana)');
  const c1 = await mkCtx();
  let t = await open(c1, 'ana');
  ok((await signIn(t, U.ana)) === 'ok', 'Ana connectée');
  const full1 = await measure(t, 'première ouverture');
  ok(full1.n >= 1150, 'toutes les chansons sont arrivées');
  await settle(t);
  await t.reload();
  const full2 = await measure(t, 'réouverture sans changement');
  goal(Object.entries(full2.by).every(([k, v]) => k === 'autre' || v < 10), 'réouverture : moins de 10 lectures par espace');
  ok((await oc(t)).length === 0, 'pas de copie compressée en mode « tout sur l’appareil »');

  // ---- 2. en ligne seulement
  console.log('Mode « en ligne seulement » (Ana)');
  await t.evaluate(() => stoApplyOnline('online'));
  await t.waitForTimeout(1500);
  const on1 = await measure(t, 'première ouverture après le passage');
  await settle(t);
  const keys = await oc(t);
  goal(['oc:grpa', 'oc:grpb', 'oc:me', 'oc:officiel'].every(k => keys.includes(k)), 'copie compressée gardée pour chaque espace : ' + keys.join(', '));
  const sz = await t.evaluate(() => STO.ocSize || 0);
  console.log(`  taille de la copie compressée : ${(sz / 1024).toFixed(0)} Ko`);
  await t.reload();
  const on2 = await measure(t, 'réouverture sans changement');
  goal(Object.entries(on2.by).every(([k, v]) => k === 'autre' || v < 10), 'réouverture : moins de 10 lectures par espace');
  ok(on2.n >= 1150, 'toutes les chansons sont là');
  // 60 changements dans Chorale, faits par Bob sur un autre appareil
  await W(async f => {
    const bt = writeBatch(f);
    for (let i = 1; i <= 60; i++) {
      const id = 'ga' + i,
        j = JSON.stringify(song(id, 'grpa', `GA ${i} (modifiée)`, Date.now()));
      bt.set(doc(f, `groups/grpa/songs/${id}`), { j, u: Date.now(), d: false, p: 1000, by: U.bob.email, su: Timestamp.fromMillis(Date.now() + i) });
    }
    await bt.commit();
  });
  await t.waitForTimeout(500);
  await t.reload();
  const on3 = await measure(t, 'réouverture après 60 changements dans Chorale');
  goal((on3.by.grpa || 0) <= 70, 'seuls les changements sont lus');
  ok(await t.evaluate(() => S.songs.get('ga7') && /modifiée/.test(S.songs.get('ga7').title)), 'les changements sont arrivés');
  await settle(t);
  await t.reload();
  const on3b = await measure(t, 'réouverture suivante');
  goal((on3b.by.grpa || 0) < 10, 'les changements ne sont lus qu’une fois');
  await settle(t);
  const pk0 = (await raw('groups/grpa/packs/s0')).b;
  await t.evaluate(() => clPackCheck('grpa'));
  const pk1 = (await raw('groups/grpa/packs/s0')).b;
  goal(pk0 !== pk1, 'paquets de Chorale refaits (plus de 50 changements, paquet de moins d’un jour)');
  const pkq = (await raw('groups/grpb/packs/s0')).b;
  await t.evaluate(() => clPackCheck('grpb'));
  ok((await raw('groups/grpb/packs/s0')).b === pkq, 'Quartet sans changement : paquets inchangés');

  // ---- 3. nouvel appareil en ligne seulement
  const c2 = await mkCtx({ width: 1024, height: 768 });
  const t2 = await open(c2, 'ana2', 'online');
  ok((await signIn(t2, U.ana)) === 'ok', 'Ana connectée sur un nouvel appareil en ligne seulement');
  const on4 = await measure(t2, 'nouvel appareil en ligne seulement, première ouverture');
  await c2.close();

  // ---- 4. premier chargement : Léo ajouté à Chorale juste après une copie de 100 chansons
  console.log('Premier chargement d’un espace');
  const ids = await t.evaluate(async () => {
    const out = [];
    for (let i = 1; i <= 100; i++) {
      const s = normalizeSong({ id: 'np' + i, title: 'Nouvelle perso ' + i, artist: 'Ana', parts: [], sp: 'me' });
      await saveSong(s);
      out.push(s.id);
    }
    return out;
  });
  await settle(t);
  const pkA = (await raw('groups/grpa/packs/s0')).b;
  await t.evaluate(ids => cpRun({ mode: 'copy', dest: 'grpa', ids, done: 0 }), ids);
  await settle(t);
  ok(await waitFor(t, b => CL.pkf && !CL.pkf.size, null, 20000), 'paquets refaits après la copie en masse');
  const pkB = await raw('groups/grpa/packs/s0');
  goal(pkB.b !== pkA && pkB.n >= 400, `paquets de Chorale refaits tout de suite (${pkB.n} chansons)`);
  await W(async f => {
    await setDoc(doc(f, 'groups/grpa'), {
      name: 'Chorale',
      owner: U.ana.email,
      m: { [U.ana.email]: 'a', [U.bob.email]: 'e', [U.leo.email]: 'r' },
      emails: [U.ana.email, U.bob.email, U.leo.email],
      u: 2
    });
  });
  const c3 = await mkCtx();
  const t3 = await open(c3, 'leo');
  ok((await signIn(t3, U.leo)) === 'ok', 'Léo connecté');
  const leo = await measure(t3, 'Léo, Lecteur ajouté à Chorale (400 chansons)');
  goal((leo.by.grpa || 0) < 20, 'Léo : Chorale lue par ses paquets');
  await c3.close();

  // Zoé : compte tout juste approuvé
  const c4 = await mkCtx();
  const t4 = await open(c4, 'zoe');
  await t4.evaluate(() => (CL.meta.ps = { u_zoe: false }));
  await t4.evaluate(async ({ e, pw }) => {
    await cloudInit();
    await CL.auth.signInWithEmailAndPassword(e, pw);
  }, { e: U.zoe.email, pw: PW });
  await waitFor(t4, () => CL.acc === 'wait', null, 15000);
  await W(f => setDoc(doc(f, 'access', U.zoe.uid), { ok: true, email: U.zoe.email, u: 2 }));
  ok(await waitFor(t4, () => S.songs.has('of700'), null, 60000), 'Zoé approuvée reçoit le catalogue');
  const zoe = await t4.evaluate(() => ({ ...CL.ops.by }));
  console.log(`  Zoé, compte approuvé (catalogue de 700 chansons) : catalogue ${zoe.officiel || 0} lectures`);
  TABLE.push(['Zoé, compte approuvé', zoe.officiel || 0, zoe]);
  goal((zoe.officiel || 0) < 20, 'Zoé : catalogue lu par ses paquets');
  await c4.close();

  // ---- 5. déconnexion : la copie compressée est effacée
  console.log('Déconnexion et écran déconnecté');
  const c5 = await mkCtx();
  const t5 = await open(c5, 'ana5', 'online');
  ok((await signIn(t5, U.ana)) === 'ok', 'Ana connectée (troisième appareil, en ligne seulement)');
  await measure(t5, 'troisième appareil (perso : 100 chansons ajoutées une à une juste avant)');
  await settle(t5);
  ok((await oc(t5)).length === 4, 'copie compressée écrite');
  await t5.evaluate(() => {
    STO.out = true; // « Se déconnecter »
    return CL.auth.signOut();
  });
  await t5.waitForTimeout(2500);
  await waitFor(t5, () => STO.gate === 'welcome', null, 15000);
  ok((await oc(t5)).length === 0, 'copie compressée effacée par la déconnexion');
  await c5.close();

  // session perdue (sans « Se déconnecter ») avec une modification en attente : écran déconnecté
  await t.evaluate(async () => {
    const s = clone(S.songs.get('ga3'));
    s.title = 'GA 3 en attente';
    s.updated = Date.now();
    await saveSong(s);
  });
  await t.context().setOffline(true);
  await t.waitForTimeout(800);
  ok(await t.evaluate(() => STO.pend.has('s:ga3')), 'modification hors ligne dans la file d’envoi');
  await t.evaluate(() => CL.auth.signOut());
  await t.context().setOffline(false);
  await waitFor(t, () => STO.gate === 'welcome', null, 15000);
  await t.waitForTimeout(500);
  const gate = await t.textContent('#stogate');
  ok(gate.includes('En ligne seulement') && gate.includes('Utiliser l’app sans compte'), 'écran : mots du mode et « Utiliser l’app sans compte »');
  ok(!!(await t.$('#stogate [data-a="lkask"]')), 'écran : « Utiliser une adresse e-mail »');
  ok(gate.includes('1 modification en attente'), 'écran : la modification en attente est signalée');
  await t.screenshot({ path: path.join(CAP, 'telephone-deconnecte.png') });
  await t.click('#stogate [data-a="lkask"]');
  await t.waitForTimeout(400);
  ok(await t.isVisible('#lkmail'), 'adresse e-mail : la fenêtre passe au-dessus de l’écran');
  await t.click('#modal [data-a="mclose"]');
  await t.click('#stogate [data-a="stofull"]');
  await t.waitForTimeout(400);
  const vis = await t.evaluate(() => {
    const m = document.querySelector('#modal');
    if (!m || m.hidden) return false;
    const r = m.querySelector('[data-a="mok"]').getBoundingClientRect(),
      el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!el && m.contains(el);
  });
  ok(vis, 'la confirmation passe au-dessus de l’écran');
  await t.screenshot({ path: path.join(CAP, 'telephone-sans-compte.png') });
  await t.click('#modal [data-a="mok"]');
  await t.waitForTimeout(3500);
  const after = await t.evaluate(async () => ({
    mode: STO.mode,
    gate: STO.gate,
    mix: DB.mix,
    disk: !!(await DB.tx('songs', 'readonly', s => s.get('ga3'))),
    title: (S.songs.get('ga3') || {}).title,
    base: !!(CL.meta.b.grpa && CL.meta.b.grpa.s.ga3)
  }));
  ok(after.mode === 'full' && !after.gate && !after.mix, 'sans compte : l’app redémarre en mode « tout sur l’appareil »');
  ok(after.disk && after.title === 'GA 3 en attente' && after.base, 'la modification en attente est gardée sur l’appareil, avec sa base, pour la prochaine connexion');
  ok((await oc(t)).length === 0, 'plus de copie compressée');
  await t.screenshot({ path: path.join(CAP, 'telephone-apres-sans-compte.png') });

  console.log('\nRésumé (lectures du démarrage)');
  for (const [l, n, by] of TABLE)
    console.log(`| ${l} | ${n} | ${Object.entries(by).map(([k, v]) => `${NOMS[k] || k} ${v}`).join(', ')} |`);
  if (errs.length) console.log(errs.slice(0, 10).join('\n'));
  ok(!errs.length, 'aucune erreur dans la console');
  await b.close();
  await env.cleanup();
  console.log(process.exitCode ? 'ÉCHEC' : 'TOUT PASSE');
})().catch(e => {
  console.error(e);
  process.exit(1);
});
