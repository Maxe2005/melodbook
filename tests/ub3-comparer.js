/* UB3 (specs 5.11, § 4) : comparer avec la source et publier des passages, en page dans le mode administration. Avec
   l'émulateur et les vraies règles : émulateur lancé (tests/LISEZMOI.md), dépôt servi sur le port 8765, puis
   NODE_PATH=… node tests/ub3-comparer.js.
   Edith a une version modifiée d'Officiel (o1__me, partie de la version « de départ » gardée dans l'historique
   d'Officiel, depuis changée au catalogue), une autre dont la version de départ a disparu (o2__me) et une création
   dont la famille est au catalogue (o3). Vérifie : la page (pas de fenêtre, retour « Sa chanson » dans le bandeau),
   les différences contre la source aujourd'hui puis contre la version de départ, la bascule grisée quand la version de
   départ a disparu (une seule lecture, gardée en mémoire), Comparer avec le catalogue, la publication de passages
   depuis la page, le retour à la chanson, et que l'app normale ouvre toujours le comparateur et la fusion en
   fenêtre. Captures dans CAP (par défaut /tmp/ub3). */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, Timestamp } = require('firebase/firestore');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/ub3';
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
async function device(b, name, vp = 'tel', scheme = 'light') {
  const ctx = await b.newContext({
    serviceWorkers: 'block',
    bypassCSP: true,
    colorScheme: scheme,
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
    if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) page.errs.push(name + ' ' + m.text().slice(0, 200));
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
      if (!window.__psAuto) {
        const f = psCheck;
        psCheck = () => (psSet(true), f());
        window.__psAuto = 1;
      }
      await CL.auth.signInWithEmailAndPassword(e, p);
      for (let i = 0; i < 80 && CL.acc === '?'; i++) await new Promise(r => setTimeout(r, 100));
      if (CL.acc === 'ok')
        for (let i = 0; i < 100 && !(CL.ready.me.s && CL.ready.me.l && CL.discOk); i++)
          await new Promise(r => setTimeout(r, 100));
      return CL.acc;
    },
    { e: USERS[k].email, p: PW }
  );
const waitFor = (page, fn, arg, ms = 15000) =>
  page.waitForFunction(fn, arg, { timeout: ms, polling: 200 }).then(
    () => true,
    () => false
  );
const ok = (c, m) => {
  console.log((c ? 'OK   ' : 'FAIL ') + m);
  if (!c) process.exitCode = 1;
};
const shot = (page, f) => page.screenshot({ path: path.join(CAP, f) });
async function enter(page) {
  await page.evaluate(() => adminOpen('users'));
  return waitFor(page, () => typeof ADM === 'object' && ADM.st === 'ok' && S.view === 'adm');
}
async function openEdith(page) {
  await page.click('#v-adm button.admw[data-uid=u_ed]');
  return waitFor(page, () => ADM.lib && ADM.lib.id === 'u_ed' && ADM.lib.st === 'ok' && !!$('#v-adm .spres li'));
}
/* ---------- jeu de données ---------- */
const part = (t, c = 'Am') => [{ id: 'p1', name: 'Couplet', type: 'couplet', lines: [{ id: 'l1', k: 'l', text: t, ch: [{ i: 0, c }] }, { id: 'l2', k: 'l', text: t + ' suite', ch: [{ i: 0, c: 'G' }] }] }];
const song = (id, title, t, extra = {}) => ({ id, title, artist: 'Les Tests', parts: part(t), fam: id.split('__')[0], ...extra });
const T0 = Date.now() - 3600000;
const ts = ms => Timestamp.fromMillis(ms);
const rec = (o, u, by, su, more = {}) => ({ j: JSON.stringify(o), u, d: false, p: 0, by, su: ts(su), ...more });

const dfText = page => page.evaluate(() => ($('#admpg') || { textContent: '' }).textContent.replace(/\s+/g, ' '));
const state = page =>
  page.evaluate(() => ({
    view: S.view,
    page: !!$('#admpg .dfpane'),
    merge: !!$('#admpg .mgc'),
    modal: !$('#modal').hidden,
    vis: S.vis ? S.vis.id : '',
    bar: ($('#admb') || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim(),
    n: S.df && S.df.d ? S.df.d.n : -1,
    reads: CL.ops.r
  }));
const clickAct = (page, a) => page.evaluate(a => document.querySelector(`#admpg [data-a=${a}], #songc [data-a=${a}], #modal [data-a=${a}]`).click(), a);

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
  const raw = async p => {
    let o = null;
    await env.withSecurityRulesDisabled(async c => {
      const d = await getDoc(doc(c.firestore(), p));
      o = d.exists() ? d.data() : null;
    });
    return o;
  };
  const ED = 'ed@test.fr',
    OFF_U = T0 - 1000;
  const o1 = song('o1__officiel', 'Officielle un', 'paroles officielles', { key: 'C' });
  const o1dep = song('o1__officiel', 'Officielle un', 'paroles de départ', { key: 'C' });
  const o2 = song('o2__officiel', 'Officielle deux', 'deux officielle', { key: 'C' });
  const o3 = song('o3__officiel', 'Officielle trois', 'trois officielle', { key: 'C' });
  const eo1 = song('o1__me', 'Officielle un', 'paroles modifiées', { key: 'D', up: { s: 'officiel', id: 'o1__officiel', u: OFF_U }, ctb: [{ n: 'Edith', k: 'adapte' }] });
  const eo2 = song('o2__me', 'Officielle deux', 'deux modifiée', { key: 'D', up: { s: 'officiel', id: 'o2__officiel', u: OFF_U - 99999 } });
  const ED_SONGS = [
    ['o1__me', eo1],
    ['o2__me', eo2],
    ['o3', song('o3', 'Officielle trois', 'trois à Edith')],
    ['e1', song('e1', 'Création d’Edith', 'création un')]
  ];
  await env.withSecurityRulesDisabled(async c => {
    const f = c.firestore();
    for (const k of ['ed', 'rd']) await setDoc(doc(f, 'access', USERS[k].uid), { ok: true, email: USERS[k].email, u: 1 });
    for (const [id, o] of [['o1__officiel', o1], ['o2__officiel', o2], ['o3__officiel', o3]]) await setDoc(doc(f, 'groups/officiel/songs/' + id), rec(o, OFF_U, 'max@test.fr', OFF_U));
    await setDoc(doc(f, 'groups/officiel/songs/o1__officiel/h/' + OFF_U), { j: JSON.stringify(o1dep), u: OFF_U, by: 'max@test.fr' });
    await setDoc(doc(f, `users/${SUPER}`), { name: 'Max', email: 'max@test.fr', sync: true, u: T0 });
    await setDoc(doc(f, 'users/u_ed'), { name: 'Edith', email: ED, sync: true, u: T0 });
    for (const [id, o] of ED_SONGS) await setDoc(doc(f, 'users/u_ed/songs', id), rec(o, T0 + 10, ED, T0 + 10));
  });

  const b = await chromium.launch();
  const MX = await device(b, 'MX', 'tel');
  ok((await signIn(MX, 'max')) === 'ok', 'super admin connecté');
  ok(await waitFor(MX, () => ['o1', 'o2', 'o3'].every(k => S.songs.has(k + '__officiel')) && CL.ready.officiel && CL.ready.officiel.s, null, 20000), 'Officiel sur l’appareil');
  ok(await enter(MX), 'mode administration');
  ok(await openEdith(MX), 'page « Chansons d’Edith »');

  // ---------- comparer avec la source, en page ----------
  await MX.click('#v-adm .spres [data-a=spgo][data-id="o1__me"]');
  ok(await waitFor(MX, () => S.view === 'song' && S.vis && S.vis.id === 'o1__me'), 'version modifiée ouverte en visite');
  await MX.click('#songc [data-a=vermenu]');
  await MX.click('#modal [data-a=viscmp]');
  ok(await waitFor(MX, () => S.view === 'adm' && !!$('#admpg .dfpane')), 'Comparer avec la source : une page');
  let st = await state(MX);
  ok(!st.modal && st.page && st.vis === 'o1__me', 'ni fenêtre ni voile, la visite reste ouverte');
  ok(/Sa chanson/.test(st.bar) && /Mode administration/.test(st.bar), 'retour dans le bandeau : ' + st.bar);
  ok(!(await MX.evaluate(() => !!$('#admpg [data-a=mclose]'))), 'pas de croix en page');
  let tx = await dfText(MX);
  ok(/paroles officielles/.test(tx) && /paroles modifiées/.test(tx) && !/paroles de départ/.test(tx), 'la source aujourd’hui contre sa version : différences justes');
  ok(/La source aujourd’hui/.test(tx) && /La version dont il est parti/.test(tx), 'bascule affichée');
  ok(/Publier des passages au catalogue/.test(tx), 'bouton Publier des passages en bas');
  const n0 = st.n,
    r0 = st.reads;
  await shot(MX, 'telephone-comparer.png');
  await MX.click('#admpg [data-a=dftog][data-k=start]');
  ok(await waitFor(MX, () => S.df && S.df.one.tog.cur === 'start' && /paroles de départ/.test($('#admpg').textContent)), 'La version dont il est parti : lue dans l’historique de la source');
  tx = await dfText(MX);
  ok(/paroles de départ/.test(tx) && /paroles modifiées/.test(tx) && !/paroles officielles/.test(tx), 'différences contre la version de départ');
  st = await state(MX);
  ok(st.reads - r0 === 1, 'une seule lecture (' + (st.reads - r0) + ')');
  await MX.click('#admpg [data-a=dftog][data-k=now]');
  await MX.click('#admpg [data-a=dftog][data-k=start]');
  await MX.waitForTimeout(400);
  st = await state(MX);
  ok(st.reads - r0 === 1 && /paroles de départ/.test(await dfText(MX)), 'rebascule : gardée en mémoire, pas de nouvelle lecture');
  await shot(MX, 'telephone-comparer-depart.png');

  // retour par le bandeau
  await MX.click('#admb [data-a=admpgback]');
  ok(await waitFor(MX, () => S.view === 'song' && S.vis && S.vis.id === 'o1__me' && !S.admPg), 'retour « Sa chanson » : la visite est intacte');
  ok(await MX.evaluate(() => !S.df && !S.admPg), 'comparateur oublié');

  // ---------- version de départ disparue ----------
  await MX.click('#admb [data-a=visback]');
  await waitFor(MX, () => S.view === 'adm' && !!$('#v-adm .spres'));
  await MX.click('#v-adm .spres [data-a=spgo][data-id="o2__me"]');
  await waitFor(MX, () => S.vis && S.vis.id === 'o2__me' && S.view === 'song');
  await MX.click('#songc [data-a=vermenu]');
  await MX.click('#modal [data-a=viscmp]');
  await waitFor(MX, () => !!$('#admpg .dfpane'));
  const r1 = (await state(MX)).reads;
  await MX.click('#admpg [data-a=dftog][data-k=start]');
  ok(await waitFor(MX, () => /plus disponible/.test($('#admpg').textContent)), 'version de départ disparue : « plus disponible »');
  tx = await dfText(MX);
  ok(await MX.evaluate(() => $('#admpg [data-k=start]').disabled && S.df.one.tog.cur === 'now'), 'bascule grisée, la source aujourd’hui reste affichée');
  st = await state(MX);
  ok(st.reads - r1 === 1 && /deux officielle/.test(tx) && /deux modifiée/.test(tx), 'une lecture, différences avec la source aujourd’hui');
  await shot(MX, 'telephone-depart-disparu.png');
  // le retour de l'appareil ramène à la chanson
  await MX.goBack();
  ok(await waitFor(MX, () => S.view === 'song' && S.vis && S.vis.id === 'o2__me' && !S.admPg), 'retour de l’appareil : à la chanson');

  // ---------- comparer avec le catalogue (création dont la famille est au catalogue) ----------
  await MX.click('#admb [data-a=visback]');
  await waitFor(MX, () => S.view === 'adm' && !!$('#v-adm .spres'));
  await MX.click('#v-adm .spres [data-a=spgo][data-id="o3"]');
  await waitFor(MX, () => S.vis && S.vis.id === 'o3' && S.view === 'song');
  await MX.click('#songc [data-a=vermenu]');
  const m3 = await MX.textContent('#modal');
  ok(/Comparer avec le catalogue/.test(m3) && !/Comparer avec la source/.test(m3), 'création : Comparer avec le catalogue');
  await MX.click('#modal [data-a=viscat]');
  ok(await waitFor(MX, () => !!$('#admpg .dfpane')), 'comparaison avec le catalogue en page');
  tx = await dfText(MX);
  ok(/trois officielle/.test(tx) && /trois à Edith/.test(tx) && !/La version dont il est parti/.test(tx), 'différences justes, sans bascule');

  // ---------- publier des passages depuis la page ----------
  await MX.click('#admpg [data-a=dfact]');
  ok(await waitFor(MX, () => !!$('#admpg .mgc')), 'Publier des passages : l’écran de fusion en page');
  st = await state(MX);
  ok(st.view === 'adm' && !st.modal && st.merge, 'ni fenêtre ni « Plus tard »');
  ok(!(await MX.evaluate(() => !!$('#admpg [data-a=mclose]'))), 'pas de « Plus tard » en page');
  ok(/Sa chanson/.test(st.bar), 'retour dans le bandeau : ' + st.bar);
  await shot(MX, 'telephone-publier-passages.png');
  await MX.click('#admpg [data-a=mgall][data-v=b]');
  ok(await waitFor(MX, () => !$('#admpg [data-a=mgok]').disabled), 'choix faits : Publier ces choix');
  await MX.click('#admpg [data-a=mgok]');
  ok(await waitFor(MX, () => S.view === 'song' && S.vis && S.vis.id === 'o3' && !S.admPg), 'publiée : retour à la chanson');
  let pubd = false;
  for (let i = 0; i < 40 && !pubd; i++) {
    const d = await raw('groups/officiel/songs/o3__officiel');
    pubd = !!d && /trois à Edith/.test(d.j);
    if (!pubd) await new Promise(r => setTimeout(r, 300));
  }
  ok(pubd, 'le catalogue a repris les passages d’Edith');

  // ---------- quitter par un onglet pendant la page ----------
  await MX.click('#songc [data-a=vermenu]');
  await MX.click('#modal [data-a=viscat]');
  await waitFor(MX, () => !!$('#admpg .dfpane'));
  await MX.click('#nav [data-k=users]');
  ok(await waitFor(MX, () => S.view === 'adm' && !S.vis && !S.admPg && !S.df && !$('#admpg')), 'changer d’onglet : page et visite oubliées');

  // ---------- l'app normale ouvre la page #v-cmp (UB4) ----------
  const N = await MX.evaluate(async () => {
    const a = S.songs.get('o1__officiel');
    admQuit();
    await new Promise(r => setTimeout(r, 300));
    diffModal({ title: 'x', a: clone(strip(a)), b: clone(strip(S.songs.get('o2__officiel'))), la: 'A', lb: 'B' });
    const d = { modal: !$('#modal').hidden, cmp: !!S.cmp && !$('#v-cmp').hidden && !!$('#v-cmp .dfpage'), page: !!$('#admpg') };
    cmpClose();
    mergeModal({ title: 'x', o: clone(strip(a)), a: clone(strip(a)), b: clone(strip(S.songs.get('o2__officiel'))), la: 'A', lb: 'B', all: true, intro: '', done() {} });
    d.mg = !$('#modal').hidden === false && !!S.cmp && !!$('#v-cmp .mgpage') && !/Plus tard/.test($('#v-cmp').textContent);
    cmpClose();
    return d;
  });
  ok(!N.modal && N.cmp && !N.page, 'l’app normale : le comparateur s’ouvre en page (UB4)');
  ok(N.mg, 'l’app normale : l’écran de fusion s’ouvre en page, sans « Plus tard » (UB4)');
  ok(MX.errs.length === 0, 'erreurs de page : ' + (MX.errs.join(' | ') || 'aucune'));

  // ---------- autres tailles, clair et sombre : comparer et publier ----------
  for (const [nm, vp, sc] of [
    ['tablette', 'tab', 'dark'],
    ['ordinateur', 'pc', 'light']
  ]) {
    const P = await device(b, nm, vp, sc);
    await signIn(P, 'max');
    await waitFor(P, () => S.songs.has('o1__officiel') && S.songs.has('o3__officiel'), null, 20000);
    await enter(P);
    await openEdith(P);
    await P.click('#v-adm .spres [data-a=spgo][data-id="o1__me"]');
    await waitFor(P, () => S.vis && S.view === 'song');
    await P.evaluate(() => A.viscmp());
    ok(await waitFor(P, () => !!$('#admpg .dfpane')), `${nm} : comparer en page`);
    const L = await P.evaluate(() => {
      const r = $('#admpg').getBoundingClientRect(),
        m = $('main').getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom), vh: innerHeight, cols: !!$('#admpg .dfcols'), map: !!$('#admpg .dfmap'), mw: Math.round(m.width) };
    });
    ok(L.cols && L.map && L.bottom <= L.vh, `${nm} : deux colonnes et mini-carte, page de ${L.w}×${L.h} dans ${L.vh}`);
    await shot(P, `${nm}-comparer.png`);
    await P.evaluate(() => $('#admpg [data-a=dfact]') && $('#admpg [data-a=dfact]').click());
    ok(await waitFor(P, () => !!$('#admpg .mgc')), `${nm} : publier des passages en page`);
    await shot(P, `${nm}-publier-passages.png`);
    ok(P.errs.length === 0, `${nm} : erreurs de page : ${P.errs.join(' | ') || 'aucune'}`);
  }
  await b.close();
  await env.cleanup();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
