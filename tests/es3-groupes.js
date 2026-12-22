/* ES3 (specs 5.0, § 5.1, 8.1) : Plus › Compte et groupes (liste, créer, page d'un groupe, inviter, rôle,
   retirer) et sélecteur d'espace de la recherche, avec l'émulateur et les vraies règles. Mêmes prérequis que
   tests/es2-acces.js (émulateur, dépôt sur le port 8765, NODE_PATH vers npm). Captures dans CAP (/tmp/es3). */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc } = require('firebase/firestore');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/es3';
fs.mkdirSync(CAP, { recursive: true });
const SUPER = 'GeDNGiXphddxGP0eaERwTyDByKn2';
const PW = 'secret123';
const USERS = {
  max: { uid: SUPER, email: 'max@test.fr', name: 'Max' },
  ed: { uid: 'u_ed', email: 'ed@test.fr', name: 'Edith' },
  rd: { uid: 'u_rd', email: 'rd@test.fr', name: 'Rémi' }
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
  const part = t => [
    { id: 'p1', name: 'Couplet', type: 'couplet', lines: [{ id: 'l1', k: 'l', text: t, ch: [] }] }
  ];
  const sdoc = (id, title, t, by) => ({
    j: JSON.stringify({ id, title, artist: 'Groupe', parts: part(t), fam: id }),
    u: 1000,
    d: false,
    p: 0,
    by,
    su: new Date()
  });
  await env.withSecurityRulesDisabled(async c => {
    const f = c.firestore();
    for (const k of ['max', 'ed', 'rd'])
      await setDoc(doc(f, 'access', USERS[k].uid), { ok: true, email: USERS[k].email, u: 1 });
    await setDoc(doc(f, 'groups/grpa'), {
      name: 'Chorale du jeudi',
      owner: 'max@test.fr',
      m: { 'max@test.fr': 'a', 'ed@test.fr': 'e', 'rd@test.fr': 'r' },
      emails: ['max@test.fr', 'ed@test.fr', 'rd@test.fr'],
      u: 1
    });
    await setDoc(doc(f, 'groups/grpa/songs/ga1'), sdoc('ga1', 'Chanson de la chorale', 'a', 'max@test.fr'));
  });
  const raw = async p => {
    let o = null;
    await env.withSecurityRulesDisabled(async c => {
      const d = await getDoc(doc(c.firestore(), p));
      o = d.exists() ? d.data() : null;
    });
    return o;
  };
  const b = await chromium.launch();
  const errs = [];

  // ---- téléphone : Max, propriétaire de Chorale du jeudi
  const tel = await device(b, 'tel');
  errs.push(tel);
  ok((await signIn(tel, 'max')) === 'ok', 'Max connecté et accepté');
  await tel.evaluate(async () => {
    await DB.put('songs', normalizeSong({ id: 'perso1', title: 'Ma chanson perso', artist: 'Moi', parts: [], sp: 'me' }));
    S.songs.set('perso1', await DB.get('songs', 'perso1'));
  });
  await goMore(tel, 'compte');
  ok(await waitFor(tel, () => !!document.querySelector('#grpcard [data-a="grpopen"]')), 'carte Groupes avec une ligne');
  ok((await tel.textContent('#grpcard')).includes('Chorale du jeudi · ') === false, 'ligne : nom puis rôle et membres');
  ok((await tel.textContent('#grpcard')).includes('Administrateur · 3 membres'), 'rôle et nombre de membres');
  await shot(tel, 'telephone-groupes.png');

  // créer un groupe
  await tel.click('[data-a="grpnew"]');
  await tel.fill('#gpnn', 'Famille');
  await tel.click('[data-a="grpmk"]');
  ok(await waitFor(tel, () => document.querySelector('#v-mset h1') && document.querySelector('#v-mset h1').textContent.trim() === 'Famille'), 'groupe créé, sa page s’ouvre');
  const fam = (await tel.evaluate(() => GP.open));
  const d1 = await raw('groups/' + fam);
  ok(d1 && d1.owner === 'max@test.fr' && d1.m['max@test.fr'] === 'a' && d1.emails.length === 1, 'document du groupe créé (propriétaire admin)');

  // inviter (fenêtre « + Inviter », rôle choisi par un bouton surligné ; GP2)
  await tel.click('[data-a="grpinvopen"]');
  await tel.fill('#gpem', 'ed@test.fr');
  ok(await tel.evaluate(() => document.querySelector('#modal .gpro.on').dataset.r === 'e'), 'Inviter : Éditeur choisi d’office');
  await tel.click('[data-a="grpinv"]');
  ok(await waitFor(tel, () => document.body.textContent.includes('ed@test.fr')), 'invité affiché');
  ok(((await raw('groups/' + fam)) || {}).m['ed@test.fr'] === 'e', 'invitation écrite avec le rôle Éditeur');
  await waitFor(tel, () => document.querySelector('#modal').hidden);
  await tel.click('[data-a="grpinvopen"]');
  await tel.fill('#gpem', 'rd@test.fr');
  await tel.click('#modal .gpro[data-r="r"]');
  await tel.click('[data-a="grpinv"]');
  await waitFor(tel, () => document.body.textContent.includes('rd@test.fr'));
  ok(((await raw('groups/' + fam)) || {}).m['rd@test.fr'] === 'r', 'invitation écrite avec le rôle Lecteur');
  await tel.click('[data-a="grpinvopen"]');
  await tel.fill('#gpem', 'pas une adresse');
  await tel.click('[data-a="grpinv"]');
  ok((await tel.textContent('#toast')).includes('adresse e-mail valide'), 'adresse invalide refusée');
  await tel.click('[data-a="mclose"]').catch(() => tel.evaluate(() => closeModal()));
  await tel.evaluate(() => closeModal());
  await shot(tel, 'telephone-page-groupe.png');

  // changer un rôle : toucher la ligne du membre, puis le rôle
  await tel.click('.gpmr[data-em="rd@test.fr"]');
  ok(await tel.evaluate(() => document.querySelector('#modal .gpro.on').dataset.r === 'r'), 'fenêtre du membre : rôle actuel surligné');
  await shot(tel, 'telephone-membre.png');
  await tel.click('#modal .gpro[data-r="a"]');
  ok(await waitFor(tel, () => [...document.querySelectorAll('.gpmr')].some(x => x.textContent.includes('rd@test.fr') && x.querySelector('.gprl').textContent === 'Administrateur')), 'rôle changé dans la page');
  ok(((await raw('groups/' + fam)) || {}).m['rd@test.fr'] === 'a', 'rôle écrit en ligne');

  // retirer
  await tel.click('.gpmr[data-em="rd@test.fr"]');
  await tel.click('[data-a="grprm"][data-em="rd@test.fr"]');
  await tel.click('[data-a="mok"]');
  ok(await waitFor(tel, () => ![...document.querySelectorAll('.gpmr')].some(x => x.textContent.includes('rd@test.fr'))), 'membre retiré de la page');
  const d2 = await raw('groups/' + fam);
  ok(!d2.m['rd@test.fr'] && d2.emails.length === 2 && d2.emails.includes('ed@test.fr'), 'retrait écrit (m et emails)');

  // renommer (crayon à côté du nom)
  await tel.click('[data-a="grpren"]');
  await tel.fill('#gpname', 'Famille Dupont');
  await tel.click('[data-a="grpname"]');
  ok(await waitFor(tel, () => true) && (await tel.waitForFunction(() => document.querySelector('#v-mset h1').textContent.trim() === 'Famille Dupont', null, { timeout: 8000 }).then(() => true, () => false)), 'groupe renommé');

  // retour
  await tel.click('[data-a="grpback"]');
  ok((await tel.textContent('#grpcard')).includes('Famille Dupont') && (await tel.textContent('#grpcard')).includes('2 membres'), 'liste mise à jour');

  // sélecteur d'espace (téléphone, barre en haut)
  await tel.evaluate(async () => {
    S.songs.set('ga1x', normalizeSong({ id: 'ga1x', title: 'Chanson de Famille', artist: 'X', parts: [], sp: GP.open || LIBS[LIBS.length - 1] }));
    show('search');
  });
  ok(await waitFor(tel, () => document.querySelectorAll('.spsp button').length >= 4), 'pastilles Tout, Perso et deux groupes');
  const names = await tel.$$eval('.spsp button', e => e.map(x => x.textContent));
  ok(names[0] === 'Tout' && names[1] === 'Perso' && names.includes('Chorale du jeudi'), 'pastilles : ' + names.join(' | '));
  await shot(tel, 'telephone-selecteur-haut.png');
  const nAll = await tel.$$eval('.spres li:not(.sphd)', e => e.length);
  await tel.click('.spsp button:has-text("Perso")');
  const nMe = await tel.$$eval('.spres li:not(.sphd)', e => e.length);
  ok(nMe < nAll && nMe >= 1, `Perso filtre (${nAll} → ${nMe})`);
  await tel.click('.spsp button:has-text("Chorale du jeudi")');
  ok((await tel.$$eval('.spres .t1', e => e.map(x => x.textContent))).join().includes('Chanson de la chorale'), 'groupe filtre');
  await tel.reload();
  await tel.waitForTimeout(1500);
  ok((await tel.evaluate(() => S.prefs.spc)) !== 'all', 'choix retenu après rechargement');

  // barre en bas
  await tel.evaluate(() => {
    S.prefs.sbar = 'bottom';
    savePrefs();
    applySbar();
    show('search');
  });
  await tel.waitForTimeout(600);
  await shot(tel, 'telephone-selecteur-bas.png');

  // ---- Éditeur : voit le groupe, mais pas les boutons d'admin
  const pc = await device(b, 'pc', 'pc');
  errs.push(pc);
  await signIn(pc, 'ed');
  await goMore(pc, 'compte');
  await waitFor(pc, () => document.querySelectorAll('#grpcard [data-a="grpopen"]').length >= 2);
  await shot(pc, 'ordinateur-groupes.png');
  await pc.evaluate(() => A.grpopen({ dataset: { id: LIBS[1] } }));
  await pc.waitForTimeout(400);
  const nAdm = await pc.$$eval('[data-a="grpinvopen"],[data-a="grpren"],[data-a="gpmem"]', e => e.length);
  ok(nAdm === 0, 'un éditeur n’a ni Inviter ni Retirer ni changement de rôle');
  await shot(pc, 'ordinateur-page-groupe-editeur.png');

  // ---- tablette
  const tab = await device(b, 'tab', 'tab');
  errs.push(tab);
  await signIn(tab, 'max');
  await goMore(tab, 'compte');
  await waitFor(tab, () => !!document.querySelector('#grpcard [data-a="grpopen"]'));
  await tab.evaluate(() => A.grpopen({ dataset: { id: 'grpa' } }));
  await tab.waitForTimeout(400);
  await shot(tab, 'tablette-page-groupe.png');
  await tab.evaluate(() => show('search'));
  await tab.waitForTimeout(500);
  await shot(tab, 'tablette-selecteur.png');

  // GP2 (5.39) : chaque membre écrit son nom dans le groupe (nm), les autres le voient
  await tab.evaluate(() => A.grpopen({ dataset: { id: 'grpa' } }));
  const gA = await raw('groups/grpa');
  ok(gA.nm && gA.nm['max@test.fr'] === 'Max' && gA.nm['ed@test.fr'] === 'Edith', 'noms écrits dans le groupe : ' + JSON.stringify(gA.nm));
  ok(await waitFor(tab, () => [...document.querySelectorAll('.gpmr')].some(x => x.textContent.includes('Edith') && x.textContent.includes('ed@test.fr'))), 'Max voit le nom d’Edith dans la page');
  // téléphone d'Edith, Éditrice de Chorale : ni crayon, ni Inviter, ni lignes à toucher ; Quitter en bas
  const tel2 = await device(b, 'tel');
  errs.push(tel2);
  await signIn(tel2, 'ed');
  await goMore(tel2, 'compte');
  await waitFor(tel2, () => !!document.querySelector('#grpcard [data-a="grpopen"]'));
  await tel2.evaluate(() => A.grpopen({ dataset: { id: 'grpa' } }));
  await waitFor(tel2, () => !!document.querySelector('#gpml'));
  ok(
    (await tel2.evaluate(() => !document.querySelector('[data-a="grpren"],[data-a="grpinvopen"],button.gpmr') && !!document.querySelector('[data-a="vgquit"]'))) &&
      (await tel2.textContent('.gphd')).includes('Éditeur'),
    'Éditrice : étiquette Éditeur, Quitter, rien pour gérer les membres'
  );
  await shot(tel2, 'telephone-page-groupe-editeur.png');
  // liste repliée après 4 membres
  await tel2.evaluate(() => {
    const d = gpData('grpa');
    for (const x of ['a1', 'b2', 'c3']) d.m[x + '@test.fr'] = 'r';
    gpRender();
  });
  ok((await tel2.$$('#gpml .gpmr')).length === 4 && (await tel2.textContent('.gpmore')) === 'Voir les 6 membres', 'membres repliés après 4');
  await tel2.click('.gpmore');
  ok((await tel2.$$('#gpml .gpmr')).length === 6 && (await tel2.textContent('.gpmore')) === 'Réduire la liste', 'Voir les 6 membres : liste complète');
  await tel2.evaluate(() => {
    const d = gpData('grpa');
    for (const x of ['a1', 'b2', 'c3']) delete d.m[x + '@test.fr'];
  });

  // règles : un membre n'écrit que son propre nom
  const asRd = env.authenticatedContext('u_rd', { email: 'rd@test.fr', email_verified: true }).firestore();
  const { updateDoc, FieldPath } = require('firebase/firestore');
  const tryW = p => p.then(() => true, () => false);
  ok(await tryW(updateDoc(doc(asRd, 'groups/grpa'), new FieldPath('nm', 'rd@test.fr'), 'Rémi')), 'règles : un Lecteur écrit son nom');
  ok(!(await tryW(updateDoc(doc(asRd, 'groups/grpa'), new FieldPath('nm', 'ed@test.fr'), 'Pirate'))), 'règles : pas le nom d’un autre');
  ok(!(await tryW(updateDoc(doc(asRd, 'groups/grpa'), new FieldPath('nm', 'rd@test.fr'), 'x'.repeat(61)))), 'règles : nom de 60 caractères au plus');
  ok(!(await tryW(updateDoc(doc(asRd, 'groups/grpa'), new FieldPath('nm', 'rd@test.fr'), 'Rémi', 'name', 'Autre'))), 'règles : rien d’autre avec son nom');

  for (const p of errs) for (const e of p.errs) if (!/permission|offline|WebChannel|net::/.test(e)) { console.log('ERREUR ' + e); process.exitCode = 1; }
  await b.close();
  await env.cleanup();
  console.log(process.exitCode ? 'ÉCHEC' : 'TOUT PASSE');
})();
