/* VG1 (specs 5.0, § 8.3 à 8.5) : quitter (Avant de partir, copies dans Perso), propriétaire qui ne peut pas quitter,
   réintégration (copie identique signalée), exclusion constatée à la synchro (copie proposée, ménage), pas de ménage
   hors ligne, transfert de propriété, suppression en deux temps (interrompue puis reprise, document du groupe en
   dernier, membres qui font le ménage), chansons officielles et perso jamais touchées. Émulateur avec les vraies
   règles, trois comptes (Max propriétaire, Edith, Rémi), trois groupes. Mêmes prérequis que tests/es3-groupes.js.
   Captures dans CAP (/tmp/vg1). */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, getDocs, collection, writeBatch } = require('firebase/firestore');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/vg1';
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
  const part = t => [{ id: 'p1', name: 'Couplet', type: 'couplet', lines: [{ id: 'l1', k: 'l', text: t, ch: [] }] }];
  const sdoc = (id, title, t, by, sp) => ({
    j: JSON.stringify({ id, title, artist: 'Groupe', parts: part(t), fam: id, sp }),
    u: 1000, d: false, p: 0, by, su: new Date()
  });
  const ldoc = (id, name, ids, sp) => ({
    j: JSON.stringify({ id, name, songIds: ids, created: 1, updated: 1000, sp, lab: {} }),
    u: 1000, d: false, p: 0, by: 'max@test.fr', su: new Date()
  });
  const grp = (name, owner, m) => ({ name, owner, m, emails: Object.keys(m), u: 1 });
  await env.withSecurityRulesDisabled(async c => {
    const f = c.firestore();
    for (const k of ['max', 'ed', 'rd']) await setDoc(doc(f, 'access', USERS[k].uid), { ok: true, email: USERS[k].email, u: 1 });
    await setDoc(doc(f, 'groups/grpa'), grp('Chorale', 'max@test.fr', { 'max@test.fr': 'a', 'ed@test.fr': 'e', 'rd@test.fr': 'r' }));
    for (const [id, t] of [['ga1', 'Chorale un'], ['ga2', 'Chorale deux'], ['ga3', 'Chorale trois']])
      await setDoc(doc(f, 'groups/grpa/songs/' + id), sdoc(id, t, t, 'max@test.fr', 'grpa'));
    await setDoc(doc(f, 'groups/grpa/lists/la1'), ldoc('la1', 'Concert Chorale', ['ga1', 'ga3'], 'grpa'));
    await setDoc(doc(f, 'groups/grpb'), grp('Quartet', 'ed@test.fr', { 'ed@test.fr': 'a', 'max@test.fr': 'e', 'rd@test.fr': 'r' }));
    await setDoc(doc(f, 'groups/grpb/songs/gb1'), sdoc('gb1', 'Quartet un', 'b', 'ed@test.fr', 'grpb'));
  });
  const raw = async p => {
    let o = null;
    await env.withSecurityRulesDisabled(async c => {
      const d = await getDoc(doc(c.firestore(), p));
      o = d.exists() ? d.data() : null;
    });
    return o;
  };
  const count = async p => {
    let n = 0;
    await env.withSecurityRulesDisabled(async c => {
      n = (await getDocs(collection(c.firestore(), p))).size;
    });
    return n;
  };
  const setGroup = (id, v) => env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'groups/' + id), v));
  const b = await chromium.launch();
  const errs = [];
  const local = page =>
    page.evaluate(() => ({
      sp: [...S.songs.values()].map(s => s.id + ':' + spaceOf(s)).sort(),
      libs: LIBS.slice(),
      lists: [...S.lists.values()].map(l => l.id + ':' + l.sp),
      refs: [...S.refs.keys()],
      lost: [...VG.lost.keys()]
    }));

  // ---- Rémi (Lecteur dans Chorale et Quartet), téléphone
  const tel = await device(b, 'tel');
  errs.push(tel);
  await tel.evaluate(async () => {
    for (const s of [
      { id: 'perso1', title: 'Ma chanson perso', artist: 'Moi', parts: [], sp: 'me' },
      { id: 'off1', title: 'Officielle', artist: 'Cat', parts: [], sp: 'officiel' }
    ]) {
      const n = normalizeSong(s);
      await DB.put('songs', n);
      S.songs.set(n.id, n);
    }
  });
  ok((await signIn(tel, 'rd')) === 'ok', 'Rémi connecté et accepté');
  ok(await waitFor(tel, () => S.songs.has('ga3') && S.songs.has('gb1') && S.lists.has('la1')), 'Rémi a reçu Chorale et Quartet');
  // il suit ga1 (renvoi perso) et a ga2 dans une liste perso
  await tel.evaluate(async () => {
    refSet('me', 'ga1', { s: 'grpa', id: 'ga1' });
    await saveList({ id: 'lp', name: 'Mes préférées', sp: 'me', songIds: ['ga2', 'perso1'], lab: {}, created: 1 });
  });
  await goMore(tel, 'compte');
  await waitFor(tel, () => !!document.querySelector('#grpcard [data-a="grpopen"]'));
  await tel.evaluate(() => A.grpopen({ dataset: { id: 'grpa' } }));
  await tel.waitForTimeout(300);
  ok((await tel.$$('[data-a="vgquit"]')).length === 1 && (await tel.$$('[data-a="vgdel"],[data-a="vgown"]')).length === 0, 'membre : Quitter, ni Transférer ni Supprimer');
  await tel.click('[data-a="vgquit"]');
  ok(await waitFor(tel, () => !!document.querySelector('.vgcard')), 'écran Avant de partir');
  const on = await tel.$$eval('.vgck.on', e => e.map(x => x.dataset.id).sort());
  ok(on.join() === 'ga1,ga2', 'cochées par défaut : suivie et en liste (' + on.join() + ')');
  await shot(tel, 'telephone-avant-de-partir.png');
  await tel.click('[data-a="vgok"]');
  ok(await waitFor(tel, () => !LIBS.includes('grpa') && !S.songs.has('ga3')), 'Chorale effacée de l’appareil');
  const L1 = await local(tel);
  ok(L1.sp.includes('ga1__me:me') && L1.sp.includes('ga2__me:me') && !L1.sp.some(x => x.endsWith(':grpa')), 'copies perso faites, plus rien de Chorale');
  ok(L1.sp.includes('gb1:grpb') && L1.libs.includes('grpb'), 'Quartet intact');
  ok(L1.sp.includes('perso1:me') && L1.sp.includes('off1:officiel'), 'perso et officiel intacts');
  ok(!L1.lists.includes('la1:grpa') && !L1.refs.some(k => k.includes('ga1')), 'liste du groupe et renvoi retirés');
  const da = await raw('groups/grpa');
  ok(!da.m['rd@test.fr'] && !da.emails.includes('rd@test.fr') && Object.keys(da.m).length === 2, 'seule la clé de Rémi a disparu en ligne');
  await tel.waitForTimeout(1500);
  ok(!(await tel.evaluate(() => !!document.querySelector('.vgcard'))), 'pas d’annonce « vous ne faites plus partie » après un départ volontaire');

  // ---- Max (propriétaire de Chorale), ordinateur
  const pc = await device(b, 'pc', 'pc');
  errs.push(pc);
  ok((await signIn(pc, 'max')) === 'ok', 'Max connecté');
  await waitFor(pc, () => S.songs.has('ga1') && S.songs.has('gb1'));
  await goMore(pc, 'compte');
  await waitFor(pc, () => !!document.querySelector('#grpcard [data-a="grpopen"]'));
  await pc.evaluate(() => A.grpopen({ dataset: { id: 'grpa' } }));
  await pc.waitForTimeout(300);
  ok((await pc.$$('[data-a="vgquit"]')).length === 0 && (await pc.$$('[data-a="vgdel"]')).length === 1, 'propriétaire : pas de Quitter, Supprimer présent');
  await pc.click('[data-a="vgownopen"]');
  ok((await pc.textContent('#modal')).includes('Aucun autre administrateur'), 'transfert : pas d’autre admin, le dire');
  await pc.evaluate(() => closeModal());
  // réintégrer Rémi
  await pc.click('[data-a="grpinvopen"]');
  await pc.fill('#gpem', 'rd@test.fr');
  await pc.click('#modal .gpro[data-r="r"]');
  await pc.click('[data-a="grpinv"]');
  ok(await waitFor(pc, () => document.body.textContent.includes('rd@test.fr')), 'Rémi réinvité');
  ok(await waitFor(tel, () => !!document.querySelector('[data-a="vgsame"]'), null, 20000), 'Rémi : copies identiques signalées au retour');
  ok((await tel.textContent('#modal')).includes('2 de tes copies perso'), 'deux copies identiques');
  await shot(tel, 'telephone-retour-copie-identique.png');
  await tel.click('[data-a="vgsame"]');
  ok(await waitFor(tel, () => !S.songs.has('ga1__me') && !S.songs.has('ga2__me') && S.refs.has('me/ga1')), 'copies retirées, Rémi suit de nouveau le groupe');
  ok(await tel.evaluate(async () => (await DB.versionsOf('ga1__me')).length > 0), 'la copie reste dans l’historique');

  // ---- exclusion : Max exclut Rémi
  await pc.click('.gpmr[data-em="rd@test.fr"]');
  await pc.click('[data-a="grprm"][data-em="rd@test.fr"]');
  ok((await pc.textContent('#modal')).includes('Exclure rd@test.fr'), 'confirmation d’exclusion');
  await pc.click('[data-a="mok"]');
  ok(await waitFor(tel, () => !!document.querySelector('.vgcard'), null, 20000), 'Rémi : « vous ne faites plus partie » à la synchro');
  ok((await tel.textContent('.vgcard h2')).includes('Tu ne fais plus partie de Chorale'), 'titre de l’exclusion');
  ok(await tel.evaluate(() => !famVers('ga3').length), 'chansons du groupe cachées tout de suite');
  ok((await tel.$$eval('.vgck.on', e => e.map(x => x.dataset.id).sort())).join() === 'ga1,ga2', 'proposées : suivie et en liste');
  await shot(tel, 'telephone-exclu.png');
  await tel.click('[data-a="vgno"]');
  ok(await waitFor(tel, () => !S.songs.has('ga1') && !LIBS.includes('grpa') && !VG.lost.size), 'ménage fait sans copie');
  ok((await tel.evaluate(() => listWhy(S.lists.get('lp'), 'ga2'))).includes('plus membre de Chorale'), 'liste perso : entrée indisponible avec la raison');
  ok((await local(tel)).sp.includes('gb1:grpb'), 'Quartet toujours là');

  // ---- pas de ménage hors ligne : Quartet retire Rémi pendant que son appareil est hors ligne
  await tel.context().setOffline(true);
  await tel.evaluate(() => window.dispatchEvent(new Event('offline')));
  await setGroup('grpb', grp('Quartet', 'ed@test.fr', { 'ed@test.fr': 'a', 'max@test.fr': 'e' }));
  await tel.waitForTimeout(4000);
  ok((await local(tel)).sp.includes('gb1:grpb') && !(await local(tel)).lost.length, 'hors ligne : rien n’est effacé');
  await tel.context().setOffline(false);
  await tel.evaluate(() => window.dispatchEvent(new Event('online')));
  ok(await waitFor(tel, () => VG.lost.has('grpb'), null, 30000), 'revenu en ligne : exclusion constatée');
  await waitFor(tel, () => !!document.querySelector('.vgcard'));
  await tel.click('[data-a="vgok"]').catch(() => tel.click('[data-a="vgno"]'));
  await waitFor(tel, () => !LIBS.includes('grpb'));

  // ---- transfert de propriété : Edith devient admin de Chorale, Max lui transfère, puis elle le rend
  await pc.click('.gpmr[data-em="ed@test.fr"]');
  await pc.click('#modal .gpro[data-r="a"]');
  await waitFor(pc, () => gpRoleOf(gpData('grpa'), 'ed@test.fr') === 'a');
  await pc.click('[data-a="vgownopen"]');
  ok(await waitFor(pc, () => !!document.querySelector('#modal [data-a="vgown"]')), 'un admin : le transfert est possible');
  await shot(pc, 'ordinateur-page-groupe-proprietaire.png');
  const refused = await pc.evaluate(() => gpEdit('grpa', (m, x) => (m['nope@test.fr'] === 'a' ? { owner: 'nope@test.fr' } : 'nope@test.fr doit d’abord être administrateur')));
  ok(refused === false, 'transfert vers un non-admin refusé');
  await pc.click('#modal [data-a="vgownpick"][data-em="ed@test.fr"]');
  await pc.click('#modal [data-a="vgown"]');
  await pc.click('[data-a="mok"]');
  ok((await waitFor(pc, () => !document.querySelector('[data-a="vgdel"]') && !!document.querySelector('[data-a="vgquit"]'))), 'Max n’est plus propriétaire : Quitter apparaît');
  ok(((await raw('groups/grpa')) || {}).owner === 'ed@test.fr', 'propriétaire écrit en ligne');

  // ---- suppression en deux temps : Max crée Famille (1100 chansons, historique), Rémi en est membre
  const N = 1100;
  await setGroup('grpc', grp('Famille', 'max@test.fr', { 'max@test.fr': 'a', 'rd@test.fr': 'e' }));
  await env.withSecurityRulesDisabled(async c => {
    const f = c.firestore();
    for (let i = 0; i < N; i += 400) {
      const bt = writeBatch(f);
      for (let k = i; k < Math.min(N, i + 400); k++) bt.set(doc(f, 'groups/grpc/songs/gc' + k), sdoc('gc' + k, 'Famille ' + k, 'c' + k, 'max@test.fr', 'grpc'));
      await bt.commit();
    }
    for (let k = 0; k < 30; k++) await setDoc(doc(f, 'groups/grpc/songs/gc' + k + '/h/v1'), { j: '{}', u: 1, by: 'max@test.fr' });
    await setDoc(doc(f, 'groups/grpc/lists/lc'), ldoc('lc', 'Noël', ['gc1', 'gc2'], 'grpc'));
    await setDoc(doc(f, 'groups/grpc/props/gc1~u_rd'), { j: '{}', fam: 'gc1', id: 'gc1', by: 'rd@test.fr', u: 1 });
  });
  ok(await waitFor(pc, n => vgSongs('grpc').length === n, N, 90000), 'Max a reçu Famille');
  ok(await waitFor(tel, () => S.songs.has('gc5'), null, 60000), 'Rémi a reçu Famille');
  await tel.evaluate(async () => saveList({ id: 'lp2', name: 'À garder', sp: 'me', songIds: ['gc5'], lab: {}, created: 1 }));
  await pc.evaluate(() => {
    GP.open = null;
    rMore();
  });
  await pc.evaluate(() => A.grpopen({ dataset: { id: 'grpc' } }));
  await pc.waitForTimeout(300);
  // zone dangereuse repliée au départ (5.20)
  if (await pc.evaluate(() => !!document.querySelector('.card2[data-fold="g-del"].shut'))) await pc.click('.card2[data-fold="g-del"] h2');
  await pc.click('[data-a="vgdel"]');
  ok((await pc.textContent('#modal')).includes('1 100 chansons') || (await pc.textContent('#modal')).includes('1100 chansons'), 'confirmation : nombre de chansons');
  ok(await pc.evaluate(() => document.querySelector('#vgdgo').disabled), 'bouton fermé tant que le nom n’est pas saisi');
  await pc.fill('#vgdn', 'Famille');
  ok(!(await pc.evaluate(() => document.querySelector('#vgdgo').disabled)), 'nom saisi : bouton ouvert');
  await shot(pc, 'ordinateur-supprimer-groupe.png');
  // une interruption après le premier lot
  await pc.evaluate(() => {
    const bf = CL.fs.batch.bind(CL.fs);
    let n = 0;
    CL.fs.batch = () => {
      const x = bf();
      const c = x.commit.bind(x);
      x.commit = () => (++n === 2 ? Promise.reject({ code: 'unavailable' }) : c());
      return x;
    };
  });
  await pc.click('#vgdgo');
  ok(await waitFor(pc, () => VG.pick && VG.pick.mode === 'gdel'), 'Avant de supprimer : choix des copies');
  await pc.click('[data-a="vgno"]');
  ok(await waitFor(pc, () => !LIBS.includes('grpc') && ($('#toast').textContent || '').includes('Suppression interrompue'), null, 90000), 'Famille effacée de l’appareil de Max, effacement en ligne interrompu');
  const dc = await raw('groups/grpc');
  const left = await count('groups/grpc/songs');
  ok(dc && dc.del === true && left > 0 && left < N, `temps 1 : del écrit, document du groupe encore là, ${left} chansons restantes`);
  ok(await pc.evaluate(() => !!VG.del.grpc), 'travail gardé pour la reprise');
  // Rémi : le groupe disparaît, copie proposée
  ok(await waitFor(tel, () => !!document.querySelector('.vgcard'), null, 20000), 'Rémi : annonce de suppression');
  ok((await tel.textContent('.vgcard h2')).includes('Famille a été supprimé par son propriétaire'), 'titre : supprimé par son propriétaire');
  ok((await tel.$$eval('.vgck.on', e => e.map(x => x.dataset.id))).join() === 'gc5', 'proposée : la chanson en liste');
  await shot(tel, 'telephone-groupe-supprime.png');
  await tel.click('[data-a="vgok"]');
  ok(await waitFor(tel, () => !LIBS.includes('grpc') && S.songs.has('gc5__me') && !S.songs.has('gc6')), 'Rémi : copie gardée, Famille effacée');
  // reprise au redémarrage
  await pc.reload();
  await pc.waitForTimeout(1200);
  await signIn(pc, 'max');
  ok(await waitFor(pc, () => !VG.del.grpc, null, 120000), 'reprise au démarrage : suppression finie');
  ok((await raw('groups/grpc')) === null && (await count('groups/grpc/songs')) === 0 && (await count('groups/grpc/lists')) === 0 && (await count('groups/grpc/props')) === 0 && (await count('groups/grpc/songs/gc3/h')) === 0, 'tout est effacé en ligne, document du groupe compris');
  ok((await local(pc)).sp.includes('ga1:grpa'), 'Max : Chorale intacte');
  const L9 = await local(tel);
  ok(L9.sp.includes('perso1:me') && L9.sp.includes('off1:officiel'), 'Rémi : perso et officiel jamais touchés');

  // ---- tablette : page d'un groupe pour un membre (Edith, propriétaire de Chorale maintenant)
  const tab = await device(b, 'tab', 'tab');
  errs.push(tab);
  await signIn(tab, 'ed');
  await goMore(tab, 'compte');
  await waitFor(tab, () => !!document.querySelector('#grpcard [data-a="grpopen"]'));
  await tab.evaluate(() => A.grpopen({ dataset: { id: 'grpb' } }));
  await tab.waitForTimeout(400);
  await shot(tab, 'tablette-page-groupe.png');

  for (const p of errs) for (const e of p.errs) if (!/permission|offline|WebChannel|net::|unavailable|ERR_INTERNET/.test(e)) { console.log('ERREUR ' + e); process.exitCode = 1; }
  await b.close();
  await env.cleanup();
  console.log(process.exitCode ? 'ÉCHEC' : 'TOUT PASSE');
  process.exit();
})();
