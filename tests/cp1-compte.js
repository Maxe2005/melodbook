/* CP1 (specs 5.0, § 9.2 à 9.4) : connexion par lien e-mail (émulateur d'authentification), question de la première
   connexion acceptée (désactivée par défaut, rien d'écrit sous users/{uid}), activation avec consentement et fusion,
   profil, désactivation avec effacement de la copie en ligne par lots (interrompu puis repris au redémarrage, boîte
   de réception jamais touchée), deuxième compte sur le même appareil (question reposée, rien d'envoyé), compte que l'appareil
   synchronisait déjà (synchro gardée sans question), accès retiré (groupes effacés, perso intact), mode « en ligne
   seulement » limité aux groupes et au catalogue sans synchro perso. Vraies règles. Mêmes prérequis que tests/vg1-groupes.js. Captures dans
   CAP (/tmp/cp1). */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, getDocs, collection, writeBatch } = require('firebase/firestore');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/cp1';
fs.mkdirSync(CAP, { recursive: true });
const PW = 'secret123';
const USERS = {
  ann: { email: 'ann@test.fr' }, // connexion par lien
  bob: { uid: 'u_bob', email: 'bob@test.fr', name: 'Bob' },
  cid: { uid: 'u_cid', email: 'cid@test.fr', name: 'Cid' }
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
  page.on('pageerror', e => page.errs.push(name + ' pageerror ' + (process.env.DBG ? e.stack : e.message)));
  if (process.env.DBG) page.on('console', m => /suppression|groupe|supprimer/.test(m.text()) && console.log(name, m.text()));
  page.on('console', m => {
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
const ok = (c, m) => {
  console.log((c ? 'OK   ' : 'FAIL ') + m);
  if (!c) process.exitCode = 1;
};
const shot = (page, f) => page.screenshot({ path: path.join(CAP, f) });
const goMore = async (page, k) => {
  await page.evaluate(k => {
    S.moreSec = k;
    show('mset');
  }, k);
  await page.waitForTimeout(500);
};
const waitFor = (page, fn, arg, ms = 10000) =>
  page.waitForFunction(fn, arg, { timeout: ms, polling: 200 }).then(
    () => true,
    () => false
  );

const pwIn = (page, k) =>
  page.evaluate(
    async ({ e, p }) => {
      await cloudInit();
      await CL.auth.signInWithEmailAndPassword(e, p);
      for (let i = 0; i < 80 && CL.acc === '?'; i++) await new Promise(r => setTimeout(r, 100));
      for (let i = 0; i < 100 && !CL.discOk; i++) await new Promise(r => setTimeout(r, 100));
      return CL.acc;
    },
    { e: USERS[k].email, p: PW }
  );

(async () => {
  await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-melod/databases/(default)/documents', { method: 'DELETE' });
  await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-melod/accounts', { method: 'DELETE' });
  for (const u of [USERS.bob, USERS.cid]) {
    const r = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-melod/accounts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({ localId: u.uid, email: u.email, password: PW, emailVerified: true, displayName: u.name })
    });
    if (!r.ok) throw new Error('compte ' + u.email + ' : ' + (await r.text()));
  }
  const env = await initializeTestEnvironment({
    projectId: 'demo-melod',
    firestore: { host: '127.0.0.1', port: 8080, rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8') }
  });
  const part = t => [{ id: 'p1', name: 'Couplet', type: 'couplet', lines: [{ id: 'l1', k: 'l', text: t, ch: [] }] }];
  const sdoc = (id, title, by, sp) => ({
    j: JSON.stringify({ id, title, artist: 'Test', parts: part(title), fam: id, sp }),
    u: 1000, d: false, p: 0, by, su: new Date()
  });
  const W = f => env.withSecurityRulesDisabled(c => f(c.firestore()));
  await W(async f => {
    for (const k of ['bob', 'cid']) await setDoc(doc(f, 'access', USERS[k].uid), { ok: true, email: USERS[k].email, u: 1 });
    await setDoc(doc(f, 'groups/grpa'), { name: 'Chorale', owner: 'bob@test.fr', m: { 'bob@test.fr': 'a', 'ann@test.fr': 'e' }, emails: ['bob@test.fr', 'ann@test.fr'], u: 1 });
    await setDoc(doc(f, 'groups/grpa/songs/ga1'), sdoc('ga1', 'Chorale un', 'bob@test.fr', 'grpa'));
  });
  const raw = async p => {
    let o = null;
    await W(async f => {
      const d = await getDoc(doc(f, p));
      o = d.exists() ? d.data() : null;
    });
    return o;
  };
  const count = async p => {
    let n = 0;
    await W(async f => (n = (await getDocs(collection(f, p))).size));
    return n;
  };
  const b = await chromium.launch();
  const errs = [];
  const addPerso = (page, id, t) =>
    page.evaluate(
      async ({ id, t }) => {
        const n = normalizeSong({ id, title: t, artist: 'Moi', parts: [], sp: 'me' });
        await saveSong(n);
      },
      { id, t }
    );

  // ---- 1. connexion par lien e-mail (téléphone)
  const tel = await device(b, 'tel');
  errs.push(tel);
  await addPerso(tel, 'perso1', 'Ma chanson perso');
  await goMore(tel, 'compte');
  ok(await waitFor(tel, () => !!document.querySelector('[data-a="lkask"]:not([disabled])')), 'bouton « Recevoir un lien par e-mail »');
  await shot(tel, 'telephone-connexion.png');
  await tel.click('[data-a="lkask"]');
  await tel.fill('#lkmail', 'ann@test.fr');
  await tel.click('[data-a="lksend"]');
  ok(await waitFor(tel, () => document.querySelector('#modal') && document.querySelector('#modal').textContent.includes('Lien envoyé')), 'lien envoyé');
  const codes = await (await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-melod/oobCodes')).json();
  const oc = (codes.oobCodes || []).filter(c => c.email === 'ann@test.fr' && c.requestType === 'EMAIL_SIGNIN').pop();
  ok(!!oc, 'le lien est parti (émulateur)');
  await tel.goto(BASE + 'index.html?apiKey=demo-key&oobCode=' + encodeURIComponent(oc.oobCode) + '&mode=signIn&lang=fr');
  ok(await waitFor(tel, () => !!(CL.user && CL.user.email === 'ann@test.fr'), null, 15000), 'connectée par le lien');
  ok(!(await tel.evaluate(() => location.search)), 'l’adresse du lien disparaît de la barre');
  const annUid = await tel.evaluate(() => CL.user.uid);
  ok(await waitFor(tel, () => CL.acc === 'wait', null, 15000), 'demande d’accès envoyée');
  await W(f => setDoc(doc(f, 'access', annUid), { ok: true, email: 'ann@test.fr', u: 1 }));
  ok(await waitFor(tel, () => !!document.querySelector('[data-a="psyes"]'), null, 20000), 'première connexion acceptée : la question est posée');
  ok((await tel.textContent('#modal')).includes('peut lire'), 'consentement : le super admin peut lire');
  await shot(tel, 'telephone-question-synchro.png');
  await tel.click('[data-a="psno"]');
  ok(await waitFor(tel, () => S.songs.has('ga1'), null, 20000), 'synchro perso désactivée : le groupe arrive quand même');
  await tel.waitForTimeout(2500);
  ok((await count('users/' + annUid + '/songs')) === 0 && (await raw('users/' + annUid)) === null && (await count('users/' + annUid + '/prefs')) === 0, 'rien n’est écrit sous users/{uid}');
  await goMore(tel, 'compte');
  ok((await tel.textContent('#clcard')).includes('exporte une sauvegarde'), 'rappel de l’export');
  await shot(tel, 'telephone-synchro-desactivee.png');

  // ---- 2. activer : consentement, fusion, profil
  await W(async f => {
    // une copie en ligne existait déjà (autre appareil)
    await setDoc(doc(f, 'users/' + annUid + '/songs/ailleurs'), sdoc('ailleurs', 'Venue d’ailleurs', 'ann@test.fr', 'me'));
  });
  await tel.click('#clcard [data-a="pstog"]');
  ok(await waitFor(tel, () => !!document.querySelector('[data-a="psyes"]')), 'activer : fenêtre de consentement');
  ok((await tel.textContent('#modal')).includes('déjà une bibliothèque en ligne'), 'la copie en ligne existante est signalée');
  await tel.click('[data-a="psyes"]');
  ok(await waitFor(tel, () => S.songs.has('ailleurs') && CL.ready.me.s, null, 20000), 'fusion : la chanson en ligne arrive');
  for (let i = 0; i < 40 && !(await raw('users/' + annUid + '/songs/perso1')); i++) await tel.waitForTimeout(500);
  ok(!!(await raw('users/' + annUid + '/songs/perso1')), 'la chanson perso de l’appareil part en ligne');
  const prof = await raw('users/' + annUid);
  ok(prof && prof.sync === true && prof.email === 'ann@test.fr', 'profil écrit (sync: true)');

  // ---- 3. désactiver et effacer la copie en ligne (600 chansons, interrompu, repris)
  await W(async f => {
    for (let i = 0; i < 600; i += 300) {
      const bt = writeBatch(f);
      for (let k = i; k < i + 300; k++) bt.set(doc(f, 'users/' + annUid + '/songs/x' + k), { j: '', u: 1, d: true, p: 0, by: 'ann@test.fr', su: new Date() });
      await bt.commit();
    }
    await setDoc(doc(f, 'users/' + annUid + '/songs/perso1/h/v1'), { j: '{}', u: 1, by: 'ann@test.fr' });
  });
  await tel.evaluate(() => {
    const bf = CL.fs.batch.bind(CL.fs);
    let n = 0;
    CL.fs.batch = () => {
      const x = bf();
      const c = x.commit.bind(x);
      x.commit = () => (++n === 2 ? Promise.reject({ code: 'unavailable' }) : c());
      return x;
    };
  });
  await goMore(tel, 'compte');
  await tel.click('#clcard [data-a="pstog"]');
  ok(await waitFor(tel, () => !!document.querySelector('[data-a="psoffwipe"]')), 'désactiver : Arrêter, ou Arrêter et effacer');
  await shot(tel, 'telephone-arreter-synchro.png');
  await tel.click('[data-a="psoffwipe"]');
  ok(await waitFor(tel, () => ($('#toast').textContent || '').includes('Effacement interrompu'), null, 30000), 'effacement interrompu après un lot');
  const left = await count('users/' + annUid + '/songs');
  ok(left > 0 && left < 602 && (await raw('users/' + annUid)) !== null, `il reste ${left} chansons et le profil`);
  await tel.reload();
  ok(await waitFor(tel, () => !!PS.wipe || !CL.user, null, 5000), 'travail gardé pour la reprise');
  ok(await waitFor(tel, () => CL.user && CL.acc === 'ok' && !PS.wipe, null, 60000), 'reprise au démarrage : effacement fini');
  ok((await count('users/' + annUid + '/songs')) === 0 && (await count('users/' + annUid + '/songs/perso1/h')) === 0 && (await raw('users/' + annUid)) === null, 'copie en ligne et profil effacés');
  ok(await tel.evaluate(() => S.songs.has('perso1') && S.songs.has('ailleurs') && !psOn()), 'les chansons restent sur l’appareil, synchro désactivée');
  await addPerso(tel, 'perso2', 'Après la synchro');
  await tel.waitForTimeout(3000);
  ok((await count('users/' + annUid + '/songs')) === 0, 'désactivée : une nouvelle chanson ne part pas');

  // ---- 4. sans synchro perso, le mode en ligne seulement ne concerne que les groupes et le catalogue (§ 9.4)
  await tel.evaluate(() => stoGoOnline());
  ok(await waitFor(tel, () => /Passer en ligne seulement/.test(($('#modal') || document.body).textContent) && /bibliothèque perso reste/.test(document.body.textContent), null, 30000), 'en ligne seulement sans synchro perso : groupes et catalogue seulement, la perso reste');
  await tel.evaluate(() => closeModal());

  // ---- 5. accès retiré : comme une exclusion de tous les groupes
  await W(f => setDoc(doc(f, 'access', annUid), { ok: false, email: 'ann@test.fr', u: 2 }));
  ok(await waitFor(tel, () => !!document.querySelector('.vgcard'), null, 20000), 'accès retiré : copie proposée');
  ok((await tel.textContent('.vgcard h2')).includes('accès en ligne a été retiré'), 'message de l’accès retiré');
  await shot(tel, 'telephone-acces-retire.png');
  await tel.click('[data-a="vgno"]');
  ok(await waitFor(tel, () => !S.songs.has('ga1') && !VG.lost.size), 'groupe effacé de l’appareil');
  ok(await tel.evaluate(() => S.songs.has('perso1') && S.songs.has('perso2')), 'chansons perso intactes');

  // ---- 6. deuxième compte sur le même appareil : question reposée, rien d'envoyé
  await tel.evaluate(() => CL.auth.signOut());
  await tel.waitForTimeout(800);
  ok((await pwIn(tel, 'bob')) === 'ok', 'Bob se connecte sur le même appareil');
  ok(await waitFor(tel, () => !!document.querySelector('[data-a="psyes"]'), null, 15000), 'nouveau compte : la question est reposée');
  await tel.click('[data-a="psno"]');
  await tel.waitForTimeout(2500);
  ok((await count('users/u_bob/songs')) === 0, 'les chansons de l’appareil ne partent pas dans le compte de Bob');

  // ---- 7. compte que l'appareil synchronisait déjà avant la 5.02 : synchro gardée sans question
  const pc = await device(b, 'pc', 'pc');
  errs.push(pc);
  await pc.evaluate(() => {
    CL.meta.uid = 'u_cid';
    CL.meta.b.me = { s: { perso9: 1 }, l: {} };
    delete CL.meta.ps;
  });
  await addPerso(pc, 'perso9', 'Chez Cid');
  ok((await pwIn(pc, 'cid')) === 'ok', 'Cid connecté');
  ok(await waitFor(pc, () => psOn() && CL.ready.me.s, null, 15000), 'synchro gardée sans question');
  ok(!(await pc.evaluate(() => !!document.querySelector('[data-a="psyes"]'))), 'aucune question');
  await goMore(pc, 'compte');
  await shot(pc, 'ordinateur-compte-synchro-activee.png');

  // ---- tablette : carte de connexion
  const tab = await device(b, 'tab', 'tab');
  errs.push(tab);
  await goMore(tab, 'compte');
  await waitFor(tab, () => !!document.querySelector('[data-a="lkask"]:not([disabled])'));
  await tab.click('[data-a="lkask"]');
  await shot(tab, 'tablette-lien-email.png');

  for (const p of errs) for (const e of p.errs) if (!/permission|offline|WebChannel|net::|unavailable|ERR_INTERNET|Service Worker/.test(e)) { console.log('ERREUR ' + e); process.exitCode = 1; }
  await b.close();
  await env.cleanup();
  console.log(process.exitCode ? 'ÉCHEC' : 'TOUT PASSE');
  process.exit();
})();
