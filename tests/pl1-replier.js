/* PL1 (5.20) : panneaux rétractables de Plus › Compte et groupes et de la page d'un groupe : repli au toucher, état retenu
   sur l'appareil (redessin, rechargement), pastille sur un panneau replié qui demande une action. Émulateur lancé (LISEZMOI.md),
   dépôt servi sur le port 8765. Captures dans CAP (/tmp/pl1). */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc } = require('firebase/firestore');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/pl1';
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
  await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-melod/databases/(default)/documents', { method: 'DELETE' });
  await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-melod/accounts', { method: 'DELETE' });
  for (const u of Object.values(USERS)) {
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
  await env.withSecurityRulesDisabled(async c => {
    const f = c.firestore();
    await setDoc(doc(f, 'access', USERS.max.uid), { ok: true, email: USERS.max.email, u: 1 });
    await setDoc(doc(f, 'groups/grpa'), {
      name: 'Chorale du jeudi', owner: 'max@test.fr', m: { 'max@test.fr': 'a', 'ed@test.fr': 'e' },
      emails: ['max@test.fr', 'ed@test.fr'], u: 1
    });
  });
  const b = await chromium.launch();
  const errs = [];
  for (const vp of ['tel', 'tab', 'pc']) {
    const nm = { tel: 'telephone', tab: 'tablette', pc: 'ordinateur' }[vp];
    const pg = await device(b, nm, vp);
    errs.push(pg);
    ok((await signIn(pg, 'max')) === 'ok', nm + ' : Max connecté');
    await goMore(pg, 'compte');
    ok(await waitFor(pg, () => !!document.querySelector('#grpcard [data-a="grpopen"]')), nm + ' : carte Groupes');
    const hdr = k => `.card2[data-fold="${k}"] .fch`;
    const shut = k => pg.evaluate(k => document.querySelector(`.card2[data-fold="${k}"]`).classList.contains('shut'), k);
    const vis = sel => pg.evaluate(s => { const e = document.querySelector(s); return !!e && e.offsetParent !== null; }, sel);
    ok(!(await shut('grp')) && (await vis('#grpcard [data-a="grpnew"]')), nm + ' : ouvert par défaut');
    await pg.click(hdr('grp'));
    ok((await shut('grp')) && !(await vis('#grpcard [data-a="grpnew"]')), nm + ' : Groupes replié, contenu caché');
    await pg.click(hdr('cl'));
    ok(await shut('cl'), nm + ' : Synchronisation repliée');
    if (vp === 'tel') {
      // aide dans le titre : ne replie pas
      await pg.click('#grpcard .hlpb').catch(() => {});
      await pg.evaluate(() => closeModal && closeModal());
    }
    await shot(pg, nm + '-compte-replie.png');
    // l'état survit à un redessin et à un rechargement de page
    await pg.evaluate(() => clRefresh());
    ok((await shut('grp')) && (await shut('cl')), nm + ' : état gardé après redessin');
    await pg.reload();
    await pg.waitForTimeout(800);
    await signIn(pg, 'max');
    await goMore(pg, 'compte');
    await waitFor(pg, () => !!document.querySelector('#grpcard'));
    ok((await shut('grp')) && (await shut('cl')), nm + ' : état gardé après rechargement');
    await pg.click(hdr('cl'));
    ok(!(await shut('cl')), nm + ' : Synchronisation rouverte');
    // pastille : erreur de synchro
    await pg.evaluate(() => { CL.st = 'err'; CL.err = 'test'; });
    await pg.click(hdr('cl'));
    await pg.evaluate(() => clRefresh());
    ok((await pg.textContent('#clcard .fcn')).includes('Problème') && (await shut('cl')), nm + ' : pastille Problème sur panneau replié');
    await shot(pg, nm + '-compte-pastille.png');
    await pg.evaluate(() => { CL.st = 'ok'; clRefresh(); });
    // page d'un groupe
    await pg.click('#grpcard .fch').catch(() => {});
    await pg.click('[data-a="grpopen"]');
    await waitFor(pg, () => !!document.querySelector('.card2[data-fold="g-mem"]'));
    await shot(pg, nm + '-groupe-ouvert.png');
    await pg.click(hdr('g-mem'));
    await pg.click(hdr('g-inv'));
    ok((await shut('g-mem')) && (await shut('g-inv')), nm + ' : Membres et Inviter repliés');
    await pg.evaluate(() => gpRender(true));
    ok((await shut('g-mem')) && (await shut('g-inv')), nm + ' : état gardé après redessin de la page');
    await shot(pg, nm + '-groupe-replie.png');
    await pg.click(hdr('g-mem'));
    await pg.click(hdr('g-inv'));
    await pg.close();
  }
  for (const p of errs) for (const e of p.errs) console.log('ERR', e);
  await b.close();
  await env.cleanup();
})();
