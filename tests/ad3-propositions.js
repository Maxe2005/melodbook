/* AD3 (specs 5.0, § 7.1 à 7.4) avec les vraies règles, deux comptes (Max, administrateur ; Edith, Lectrice dans
   Chorale, Éditrice dans Quartet) et deux groupes : signal « Nouvelle version » sur l'étiquette d'une adaptation
   perso d'une chanson de groupe, Comparer, Récupérer des éléments (base = historique de la source, up.u mis à
   jour) ; propositions d'une Lectrice depuis l'éditeur et depuis une adaptation perso, acceptée en entier (son
   adaptation devient suivie, D7), en partie (Choisir des passages), refusée avec un message ; page du groupe
   « Propositions · N » (Admin, Éditrice ; pas pour une Lectrice) ; boîte de réception (bandeau de la recherche,
   effacée en ligne une fois vue) ; invitation dans un groupe. Mêmes prérequis que tests/ad1-versions.js.
   Captures dans CAP (/tmp/ad3). */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, updateDoc, collection, getDocs } = require('firebase/firestore');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/ad3';
fs.mkdirSync(CAP, { recursive: true });
const SUPER = 'GeDNGiXphddxGP0eaERwTyDByKn2';
const PW = 'secret123';
const USERS = {
  max: { uid: SUPER, email: 'max@test.fr', name: 'Max' },
  ed: { uid: 'u_ed', email: 'ed@test.fr', name: 'Edith' }
};
const VP = { tel: [390, 844], tab: [1024, 768], pc: [1440, 900] };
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
async function device(b, name, vp = 'tel') {
  const ctx = await b.newContext({
    serviceWorkers: 'block',
    bypassCSP: true,
    viewport: { width: VP[vp][0], height: VP[vp][1] },
    deviceScaleFactor: 1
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
    if (m.type() === 'warning' && process.env.DBG) console.log(name, 'warn', m.text().slice(0, 300));
    if (m.type() === 'error') page.errs.push(name + ' ' + m.text().slice(0, 200));
  });
  await page.goto(BASE + 'index.html');
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    S.prefs.tour = 'never';
    savePrefs && savePrefs();
  });
  return page;
}
const signIn = (page, k) =>
  page.evaluate(
    async ({ e, p }) => {
      await cloudInit();
      // CP1 : ces tests partent d'une synchro perso activée (la question de la première connexion est testée par cp1-compte.js)
      if (!window.__psAuto) { const f = psCheck; psCheck = () => (psSet(true), f()); window.__psAuto = 1; }
      await CL.auth.signInWithEmailAndPassword(e, p);
      for (let i = 0; i < 80 && CL.acc === '?'; i++) await new Promise(r => setTimeout(r, 100));
      if (CL.acc === 'ok')
        for (let i = 0; i < 100 && !(CL.ready.me.s && CL.ready.me.l && CL.discOk); i++)
          await new Promise(r => setTimeout(r, 100));
      return CL.acc;
    },
    { e: USERS[k].email, p: PW }
  );
const settle = (page, ms = 8000) =>
  page.evaluate(async ms => {
    const t0 = Date.now();
    await new Promise(r => setTimeout(r, 600));
    while (Date.now() - t0 < ms) {
      await clAll();
      await new Promise(r => setTimeout(r, 3500));
      await CL.chain;
      if (!CL.fly.size) break;
    }
    await new Promise(r => setTimeout(r, 500));
  }, ms);
const ok = (c, m) => {
  console.log((c ? 'OK   ' : 'FAIL ') + m);
  if (!c) process.exitCode = 1;
};
const shot = (page, f) => page.screenshot({ path: path.join(CAP, f) });
const waitFor = (page, fn, arg, ms = 10000) =>
  page.waitForFunction(fn, arg, { timeout: ms, polling: 200 }).then(
    () => true,
    () => false
  );

const U0 = Date.UTC(2026, 11, 1, 18); // date des versions de départ
const lines = (...t) => [
  {
    id: 'p1',
    name: 'Couplet',
    type: 'couplet',
    lines: t.map((x, i) => ({ id: 'l' + (i + 1), k: 'l', text: x, ch: [] }))
  }
];
const text = (page, id) =>
  page.evaluate(id => {
    const s = S.songs.get(id);
    return s ? s.parts[0].lines.map(l => l.text).join('|') : null;
  }, id);

(async () => {
  await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-melod/databases/(default)/documents', {
    method: 'DELETE'
  });
  await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-melod/accounts', { method: 'DELETE' });
  for (const u of Object.values(USERS)) {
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
    if (!r.ok) throw new Error('compte ' + u.email + ' : ' + (await r.text()));
  }
  const env = await initializeTestEnvironment({
    projectId: 'demo-melod',
    firestore: {
      host: '127.0.0.1',
      port: 8080,
      rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8')
    }
  });
  const sdoc = (id, title, t) => ({
    j: JSON.stringify({ id, title, artist: 'Groupe', parts: lines(...t), fam: id.split('__')[0] }),
    u: U0,
    d: false,
    p: 0,
    by: 'max@test.fr',
    su: new Date()
  });
  await env.withSecurityRulesDisabled(async c => {
    const f = c.firestore();
    for (const k of Object.keys(USERS))
      await setDoc(doc(f, 'access', USERS[k].uid), { ok: true, email: USERS[k].email, u: 1 });
    await setDoc(doc(f, 'groups/grpa'), {
      name: 'Chorale',
      owner: 'max@test.fr',
      m: { 'max@test.fr': 'a', 'ed@test.fr': 'r' },
      emails: ['max@test.fr', 'ed@test.fr'],
      u: 1
    });
    await setDoc(doc(f, 'groups/grpb'), {
      name: 'Quartet',
      owner: 'max@test.fr',
      m: { 'max@test.fr': 'a', 'ed@test.fr': 'e' },
      emails: ['max@test.fr', 'ed@test.fr'],
      u: 1
    });
    await setDoc(doc(f, 'groups/grpa/songs/f1'), sdoc('f1', 'Un', ['un groupe', 'deux', 'trois']));
    await setDoc(doc(f, 'groups/grpa/songs/f2'), sdoc('f2', 'Deux', ['deux a', 'deux b', 'deux c']));
    await setDoc(doc(f, 'groups/grpa/songs/f3'), sdoc('f3', 'Trois', ['trois a', 'trois b', 'trois c']));
    await setDoc(doc(f, 'groups/grpa/songs/f4'), sdoc('f4', 'Quatre', ['quatre a', 'quatre b', 'quatre c']));
    await setDoc(doc(f, 'groups/grpb/songs/f5'), sdoc('f5', 'Cinq', ['cinq a', 'cinq b']));
  });
  const raw = async p => {
    let o = null;
    await env.withSecurityRulesDisabled(async c => {
      const d = await getDoc(doc(c.firestore(), p));
      o = d.exists() ? d.data() : null;
    });
    return o;
  };
  const docs = async p => {
    let o = [];
    await env.withSecurityRulesDisabled(async c => {
      o = (await getDocs(collection(c.firestore(), p))).docs.map(d => ({ ...d.data(), pid: d.id }));
    });
    return o;
  };
  const onlineText = async p => {
    const r = await raw(p);
    return r && !r.d
      ? JSON.parse(r.j)
          .parts[0].lines.map(l => l.text)
          .join('|')
      : null;
  };
  const b = await chromium.launch();
  const all = [];
  const T = await device(b, 'tel');
  const P = await device(b, 'pc', 'pc');
  all.push(T, P);
  ok((await signIn(T, 'ed')) === 'ok', 'Edith connectée et acceptée (téléphone)');
  ok((await signIn(P, 'max')) === 'ok', 'Max connecté (ordinateur)');
  ok(
    await waitFor(T, () => ['f1', 'f2', 'f3', 'f4', 'f5'].every(id => S.songs.has(id)), null, 20000),
    'Edith : chansons des deux groupes reçues'
  );
  ok(
    await waitFor(
      P,
      () => ['f1', 'f2', 'f3', 'f4', 'f5'].every(id => S.songs.has(id)) && spCanWrite('grpa'),
      null,
      20000
    ),
    'Max : chansons reçues'
  );

  // ---------- § 7.1 et 7.2 : signal et récupération ----------
  await T.evaluate(async U => {
    const s = normalizeSong({
      ...clone(strip(S.songs.get('f1'))),
      id: 'f1__me',
      sp: 'me',
      up: { s: 'grpa', id: 'f1', u: U }
    });
    s.parts[0].lines[2].text = 'trois perso';
    await saveSong(s);
    S.prefs.spc = 'me';
    openSong('f1__me');
  }, U0);
  await T.waitForTimeout(400);
  ok(
    !(await T.evaluate(() => !!document.querySelector('.vtagb .vdot'))),
    'pas de signal tant que la source n’a pas changé'
  );
  await P.evaluate(async () => {
    S.prefs.spc = 'grpa';
    openSong('f1');
    openEditor(S.songs.get('f1'), false);
    E.draft.parts[0].lines[0].text = 'un groupe v2';
    E.dirty = true;
    await saveEditor();
  });
  await settle(P);
  ok(
    (await onlineText('groups/grpa/songs/f1')) === 'un groupe v2|deux|trois',
    'Max modifie la version de Chorale'
  );
  ok(
    !!(await raw('groups/grpa/songs/f1/h/' + U0)),
    'historique de la source : la version de départ (u = date de départ) est gardée en ligne'
  );
  ok(
    await waitFor(T, () => +S.songs.get('f1').updated > 1797000000000, null, 15000),
    'Edith reçoit la nouvelle version de Chorale'
  );
  await T.evaluate(() => rSong());
  await T.waitForTimeout(300);
  ok(
    await T.evaluate(() => !!document.querySelector('.vtagb .vdot')),
    '§ 7.1 : point sur l’étiquette de l’adaptation perso'
  );
  await T.click('.vtagb');
  await T.waitForTimeout(300);
  ok(
    await T.evaluate(() => /Nouvelle version de Chorale/.test(document.querySelector('#modal').textContent)),
    'menu : « Nouvelle version de Chorale »'
  );
  ok(
    await T.evaluate(
      () =>
        !!document.querySelector('#modal [data-a="adpull"]') &&
        !!document.querySelector('#modal [data-a="adcmp"]') &&
        !!document.querySelector('#modal [data-a="adprop"]')
    ),
    'menu : Comparer, Récupérer des éléments, Proposer à Chorale'
  );
  await shot(T, 'telephone-nouvelle-version.png');
  await T.click('#modal [data-a="adcmp"]');
  await T.waitForTimeout(400);
  ok(
    await T.evaluate(() => !!S.df && /2 passages/.test(document.querySelector('#v-cmp .dft').textContent)),
    'Comparer : le comparateur s’ouvre'
  );
  await T.evaluate(() => closeModal());
  await T.evaluate(() => adPull('f1__me'));
  ok(
    await waitFor(T, () => !!S.mg && !!document.querySelector('#v-cmp .mgc'), null, 8000),
    'Récupérer des éléments : écran de fusion'
  );
  const mg = await T.evaluate(() => ({
    n: document.querySelectorAll('#v-cmp .mgc').length,
    base: !!S.mg.opts.o && S.mg.opts.o !== S.mg.opts.a,
    txt: document.querySelector('#v-cmp').textContent
  }));
  ok(
    mg.n === 1 && mg.base,
    'fusion avec base (historique de la source) : seul le changement de la source est un choix, le mien est gardé'
  );
  ok(/Récupérer des éléments de Chorale/.test(mg.txt), 'titre « Récupérer des éléments de Chorale »');
  await shot(T, 'telephone-recuperer.png');
  await T.click('#v-cmp [data-a="mgpick"][data-v="b"]');
  await T.waitForTimeout(150);
  await T.click('#v-cmp [data-a="mgok"]');
  await T.waitForTimeout(500);
  ok(
    (await text(T, 'f1__me')) === 'un groupe v2|deux|trois perso',
    'résultat : nouvelle version de l’adaptation (source + mes changements)'
  );
  ok(await T.evaluate(() => S.songs.get('f1__me').up.u === S.songs.get('f1').updated), 'up.u mis à jour');
  ok(!(await T.evaluate(() => !!document.querySelector('.vtagb .vdot'))), 'plus de signal');

  // ---------- § 7.3 : proposition d'une Lectrice depuis l'éditeur, acceptée en entier ----------
  await T.evaluate(() => {
    S.prefs.spc = 'grpa';
    openSong('f2');
    openEditor(S.songs.get('f2'), false);
    E.draft.parts[0].lines[0].text = 'deux a proposé';
    E.dirty = true;
    rEdit();
  });
  await T.waitForTimeout(300);
  ok(
    await T.evaluate(() => !!document.querySelector('#etgt [data-a="vprop"]')),
    'éditeur d’une Lectrice : « Proposer au groupe ? »'
  );
  await T.click('#etgt [data-a="vprop"]');
  await T.waitForTimeout(300);
  await T.fill('#prmsg', 'Le premier vers était faux');
  await shot(T, 'telephone-proposer.png');
  await T.click('#modal [data-a="propsend"]');
  ok(
    await waitFor(T, () => !E && S.songs.has('f2__me'), null, 10000),
    'proposition envoyée ; mes changements gardés dans Perso (adaptation f2__me)'
  );
  const props = await docs('groups/grpa/props');
  ok(
    props.length === 1 &&
      props[0].pid === 'f2~u_ed' &&
      props[0].by === 'ed@test.fr' &&
      props[0].txt === 'Le premier vers était faux',
    'document props/{fam}~{uid} (by, message)'
  );
  ok(
    JSON.parse(props[0].j).up.u === U0 && !('fav' in JSON.parse(props[0].j)),
    'contenu proposé : up = version de départ, sans couche perso'
  );
  ok(await waitFor(P, () => propList('grpa').length === 1, null, 10000), 'Max voit la proposition');
  await P.evaluate(() => {
    S.moreSec = 'compte';
    GP.open = 'grpa';
    show('mset');
    gpRender();
  });
  await P.waitForTimeout(400);
  ok(/1Proposition à examiner/.test(await P.textContent('#gpprops')), 'page du groupe : bandeau « 1 Proposition à examiner »');
  await shot(P, 'ordinateur-propositions.png');
  await P.click('#gpprops [data-a="propopen"]');
  await P.waitForTimeout(400);
  ok(/Le premier vers était faux/.test(await P.textContent('#modal')), 'examen : le message de l’auteur');
  await shot(P, 'ordinateur-examen.png');
  // PR 124 : voir les différences passe devant la proposition, le retour la rouvre au premier appui
  await P.click('#modal [data-a="propdiff"]');
  await P.waitForTimeout(500);
  ok(
    await P.evaluate(() => $('#modal').hidden && !$('#v-cmp').hidden && !!document.querySelector('#v-cmp .dfpane') && S.cmp),
    'groupe : les différences sont seules à l’écran, la proposition est derrière'
  );
  await shot(P, 'ordinateur-differences.png');
  await P.click('#v-cmp .cmpback, #v-cmp [data-a="cmpback"]');
  await P.waitForTimeout(400);
  ok(
    await P.evaluate(() => !$('#modal').hidden && !S.cmp && !!document.querySelector('#modal [data-a="propall"]')),
    'groupe : un appui sur Retour rouvre la proposition'
  );
  await P.click('#modal [data-a="propall"]');
  await P.waitForTimeout(800);
  await settle(P);
  ok(
    (await onlineText('groups/grpa/songs/f2')) === 'deux a proposé|deux b|deux c',
    'Tout accepter : la version du groupe prend le contenu proposé'
  );
  ok(
    JSON.parse((await raw('groups/grpa/songs/f2')).j).ctb.some(c => c.n === 'Edith' && c.k === 'propose'),
    'Edith ajoutée aux contributeurs (propose)'
  );
  ok((await docs('groups/grpa/props')).length === 0, 'proposition effacée');
  ok(
    await waitFor(T, () => IB.N && IB.N.some(x => x.k === 'prop-ok'), null, 15000),
    'Edith : notification « acceptée » reçue'
  );
  ok(
    await waitFor(T, () => !S.songs.has('f2__me'), null, 5000),
    'D7 : son adaptation inchangée devient suivie (f2__me retirée)'
  );
  await T.evaluate(() => show('search'));
  await T.waitForTimeout(600);
  ok(/[1-9]/.test(await T.textContent('#shbell .bdgn')), 'cloche : pastille du nombre de notifications');
  await T.click('#shbell');
  await T.waitForTimeout(200);
  ok(/acceptée dans Chorale/.test(await T.textContent('#modal .ibpop')), 'fenêtre des notifications');
  await shot(T, 'telephone-boite-de-reception.png');
  await T.waitForTimeout(1500);
  ok((await docs('users/u_ed/inbox')).length === 0, 'notification effacée en ligne une fois vue');
  await T.click('#modal [data-a="ibok"]');
  await T.waitForTimeout(200);
  ok(!(await T.evaluate(() => !!document.querySelector('#modal .ibpop li'))), 'Tout effacer : la liste est vide');
  await T.evaluate(() => closeModal());

  // ---------- acceptée en partie (Choisir des passages) ----------
  await T.evaluate(async () => {
    S.prefs.spc = 'grpa';
    openSong('f3');
    openEditor(S.songs.get('f3'), false);
    E.draft.parts[0].lines[0].text = 'trois a modifié';
    E.draft.parts[0].lines[2].text = 'trois c modifié';
    E.dirty = true;
    propFromEditor();
  });
  await T.waitForTimeout(300);
  await T.uncheck('#prkeep');
  await T.click('#modal [data-a="propsend"]');
  ok(
    await waitFor(T, () => !E && !S.songs.has('f3__me'), null, 10000),
    'proposition sans garder de copie perso'
  );
  ok(await waitFor(P, () => propList('grpa').length === 1, null, 10000), 'Max voit la deuxième proposition');
  await P.evaluate(() => {
    const p = propList('grpa')[0];
    propPick('grpa', p.pid);
  });
  ok(
    await waitFor(P, () => !!S.mg && document.querySelectorAll('#v-cmp .mgc').length === 2, null, 8000),
    'Choisir des passages : un choix par passage proposé'
  );
  await shot(P, 'ordinateur-choisir-passages.png');
  await P.click('#v-cmp [data-a="mgpick"][data-c="t0"][data-v="b"]');
  await P.waitForTimeout(150);
  await P.click('#v-cmp [data-a="mgpick"][data-c="t1"][data-v="a"]');
  await P.waitForTimeout(150);
  await P.click('#v-cmp [data-a="mgok"]');
  await P.waitForTimeout(800);
  await settle(P);
  ok(
    (await onlineText('groups/grpa/songs/f3')) === 'trois a modifié|trois b|trois c',
    'seul le passage choisi entre dans la version du groupe'
  );
  ok(
    await waitFor(T, () => IB.N && IB.N.some(x => x.k === 'prop-part'), null, 15000),
    'Edith : notification « acceptée en partie »'
  );

  // ---------- refusée, depuis une adaptation perso (menu de l'étiquette) ----------
  await T.evaluate(async () => {
    const s = normalizeSong({
      ...clone(strip(S.songs.get('f4'))),
      id: 'f4__me',
      sp: 'me',
      up: { s: 'grpa', id: 'f4', u: S.songs.get('f4').updated }
    });
    s.parts[0].lines[1].text = 'quatre b perso';
    await saveSong(s);
    S.prefs.spc = 'me';
    openSong('f4__me');
  });
  await T.waitForTimeout(300);
  await T.click('.vtagb');
  await T.waitForTimeout(200);
  await T.click('#modal [data-a="adprop"]');
  await T.waitForTimeout(200);
  ok(
    !(await T.evaluate(() => !!document.querySelector('#prkeep'))),
    'depuis l’adaptation : pas de case « Garder aussi »'
  );
  await T.click('#modal [data-a="propsend"]');
  ok(await waitFor(P, () => propList('grpa').length === 1, null, 10000), 'Max voit la troisième proposition');
  await P.evaluate(() => propNo('grpa', propList('grpa')[0].pid));
  await P.waitForTimeout(200);
  await P.fill('#prno', 'On garde la version du concert');
  await P.click('#modal [data-a="propnook"]');
  await P.waitForTimeout(800);
  ok(
    (await onlineText('groups/grpa/songs/f4')) === 'quatre a|quatre b|quatre c',
    'Refuser : la version du groupe ne change pas'
  );
  ok(
    await waitFor(
      T,
      () => IB.N && IB.N.some(x => x.k === 'prop-non' && /On garde la version du concert/.test(x.txt)),
      null,
      15000
    ),
    'Edith : refus reçu avec le message'
  );
  ok(await T.evaluate(() => S.songs.has('f4__me')), 'refus : son adaptation reste');

  // ---------- deux groupes : Éditrice dans Quartet, Lectrice dans Chorale ----------
  await T.evaluate(() => {
    S.moreSec = 'compte';
    GP.open = 'grpb';
    show('mset');
    gpRender();
  });
  await T.waitForTimeout(300);
  ok(
    !(await T.evaluate(() => !!document.querySelector('#gpprops'))) && (await T.evaluate(() => !!document.querySelector('#gpslot'))),
    'Éditrice de Quartet : aucune proposition, pas de bandeau'
  );
  await T.evaluate(() => {
    GP.open = 'grpa';
    gpRender();
  });
  await T.waitForTimeout(200);
  ok(
    !(await T.evaluate(() => !!document.querySelector('#gpprops'))),
    'Lectrice de Chorale : pas de liste des propositions'
  );

  // ---------- invitation ----------
  await env.withSecurityRulesDisabled(async c => {
    await setDoc(doc(c.firestore(), 'groups/grpc'), {
      name: 'Trio',
      owner: 'max@test.fr',
      m: { 'max@test.fr': 'a', 'ed@test.fr': 'r' },
      emails: ['max@test.fr', 'ed@test.fr'],
      u: 2
    });
  });
  ok(
    await waitFor(T, () => IB.N && IB.N.some(x => x.k === 'invit' && /Trio/.test(x.txt)), null, 15000),
    'invitation dans Trio annoncée'
  );
  await T.evaluate(() => show('search'));
  await T.waitForTimeout(500);
  await shot(T, 'telephone-notifications.png');
  ok(
    await P.evaluate(() => !IB.N || !IB.N.some(x => x.k === 'invit')),
    'pas d’annonce pour le groupe qu’on a soi-même'
  );

  // ---------- autres tailles ----------
  await P.setViewportSize({ width: 1024, height: 768 });
  await P.evaluate(() => {
    S.moreSec = 'compte';
    GP.open = 'grpa';
    show('mset');
    gpRender();
  });
  await P.waitForTimeout(400);
  await shot(P, 'tablette-propositions.png');

  for (const p of all)
    for (const e of p.errs)
      if (!/Failed to load resource|ERR_|firestore|Firestore/.test(e)) ok(false, 'erreur : ' + e);
  await b.close();
  await env.cleanup();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
