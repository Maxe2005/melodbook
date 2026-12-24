/* LM1 (5.59) : déplacer une liste vers un autre espace (menu ⋯ de la liste) : Perso → groupe (chanson perso copiée),
   groupe → groupe (chansons absentes copiées), groupe → Perso (rien de copié), suivi chez une autre membre, Lectrice
   sans l'entrée. Mêmes prérequis que tests/ad2-copier.js. Captures dans CAP (/tmp/lm1). */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, collection, getDocs } = require('firebase/firestore');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/lm1';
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
/* chansons officielles : le catalogue n'est pas encore synchronisé (CO1), on les pose sur l'appareil */
const OFFICIEL = [
  ['f1__officiel', 'Un', 'officiel'],
  ['f3', 'Trois', 'officiel'],
  ['f6', 'Six', 'officiel']
];
const putOfficiel = page =>
  page.evaluate(async L => {
    for (const [id, title, t] of L) {
      const s = normalizeSong({
        id,
        title,
        artist: 'Catalogue',
        sp: 'officiel',
        parts: [{ id: 'p1', name: 'Couplet', type: 'couplet', lines: [{ id: 'l1', k: 'l', text: t, ch: [] }, { id: 'l2', k: 'l', text: 'deux', ch: [] }] }],
        updated: 500
      });
      await DB.put('songs', s);
      S.songs.set(id, s);
    }
  }, OFFICIEL);
/* modifie la première ligne du brouillon puis enregistre (cible en cours) */
const editSave = (page, id, txt, extra) =>
  page.evaluate(
    async ({ id, txt, extra }) => {
      openSong(id, S.listCtx && famOf(S.cur) === famOf(id) ? S.listCtx : null);
      openEditor(S.songs.get(id), false);
      if (extra) eval(extra);
      E.draft.parts[0].lines[0].text = txt;
      E.dirty = true;
      await saveEditor();
      await new Promise(r => setTimeout(r, 300));
      return { cur: S.cur, E: !!E };
    },
    { id, txt, extra }
  );


const mk = (id, title, t, sp, more = {}) => ({
  id,
  title,
  artist: 'Test',
  sp,
  parts: [{ id: 'p1', name: 'Couplet', type: 'couplet', lines: [{ id: 'l1', k: 'l', text: t, ch: [] }, { id: 'l2', k: 'l', text: 'deux', ch: [] }] }],
  updated: 500,
  ...more
});
const put = (page, arr) =>
  page.evaluate(async arr => {
    for (const o of arr) {
      const s = normalizeSong(o);
      await DB.put('songs', s);
      S.songs.set(s.id, s);
    }
  }, arr);
const tapMenu = async (page, act) => {
  await page.evaluate(a => {
    const b = document.querySelector(`#modal [data-a="${a}"]`);
    if (b) b.click();
    return !!b;
  }, act);
  await page.waitForTimeout(250);
};
const has = (page, id) => page.evaluate(id => S.songs.has(id), id);


const uidOf = k => USERS[k].uid;
const listsBy = (page, name) => page.evaluate(n => [...S.lists.values()].filter(l => l.name === n).map(l => ({ id: l.id, sp: l.sp, ids: l.songIds })), name);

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
  const part = t => [{ id: 'p1', name: 'Couplet', type: 'couplet', lines: [{ id: 'l1', k: 'l', text: t, ch: [] }, { id: 'l2', k: 'l', text: 'deux', ch: [] }] }];
  const sdoc = (id, title, t, by) => ({ j: JSON.stringify({ id, title, artist: 'Groupe', parts: part(t), fam: id.split('__')[0] }), u: 1000, d: false, p: 0, by, su: new Date() });
  await env.withSecurityRulesDisabled(async c => {
    const f = c.firestore();
    for (const k of Object.keys(USERS)) await setDoc(doc(f, 'access', USERS[k].uid), { ok: true, email: USERS[k].email, u: 1 });
    await setDoc(doc(f, 'groups/grpa'), { name: 'Chorale', owner: 'max@test.fr', m: { 'max@test.fr': 'a', 'ed@test.fr': 'e' }, emails: ['max@test.fr', 'ed@test.fr'], u: 1 });
    await setDoc(doc(f, 'groups/grpb'), { name: 'Quartet', owner: 'max@test.fr', m: { 'max@test.fr': 'a', 'ed@test.fr': 'r' }, emails: ['max@test.fr', 'ed@test.fr'], u: 1 });
    await setDoc(doc(f, 'groups/grpa/songs/g1'), sdoc('g1', 'Un de Chorale', 'g un', 'max@test.fr'));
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
  const all = [];

  // ---------- Max : Admin de Chorale et de Quartet ; une liste perso ----------
  const T = await device(b, 'tel');
  all.push(T);
  ok((await signIn(T, 'max')) === 'ok', 'Max connecté et accepté');
  ok(await waitFor(T, () => S.songs.has('g1'), null, 20000), 'chanson de Chorale reçue');
  await put(T, [mk('o1__officiel', 'Officielle', 'off un', 'officiel', { fam: 'o1' }), mk('p1', 'Perso à moi', 'perso', 'me')]);
  const L0 = await T.evaluate(async () => {
    const l = newList('Feu de camp', 'me');
    l.songIds = ['p1', 'g1', 'o1'];
    await saveList(l);
    S.curList = l.id;
    show('list');
    return l.id;
  });
  await settle(T);
  ok(!!(await raw(`users/${uidOf('max')}/lists/${L0}`)), 'liste perso envoyée');
  await T.evaluate(() => A.lopts());
  await T.waitForTimeout(250);
  ok(await T.evaluate(() => !!document.querySelector('#modal [data-a="lmvopen"]')), 'menu ⋯ de la liste : « Déplacer vers un autre espace… »');
  await shot(T, 'telephone-menu-liste.png');
  await tapMenu(T, 'lmvopen');
  const chips = await T.evaluate(() => [...document.querySelectorAll('#modal [data-a="lmvdest"]')].map(b => b.textContent));
  ok(chips.join(',') === 'Chorale,Quartet', 'destinations : Chorale et Quartet, pas Officiel ni Perso (' + chips + ')');
  const txt = await T.evaluate(() => document.querySelector('#modal .lmvpts').textContent);
  ok(/« Perso à moi » n’est pas dans Chorale/.test(txt) && /Les membres de Chorale la verront/.test(txt), 'la fenêtre dit ce qui sera copié : ' + txt);
  await shot(T, 'telephone-deplacer-vers-groupe.png');

  // ---------- Perso → Chorale ----------
  await tapMenu(T, 'lmvgo');
  await T.waitForTimeout(600);
  let ls = await listsBy(T, 'Feu de camp');
  ok(ls.length === 1 && ls[0].sp === 'grpa' && ls[0].id !== L0 && ls[0].ids.join() === 'p1,g1,o1', 'une seule liste, dans Chorale, même ordre : ' + JSON.stringify(ls));
  const L1 = ls[0].id;
  ok(await T.evaluate(L1 => S.curList === L1 && S.view === 'list', L1), 'la liste déplacée reste ouverte');
  ok(await has(T, 'p1__grpa'), 'la chanson perso est copiée dans Chorale');
  ok(!(await has(T, 'p1')) && (await T.evaluate(() => (S.refs.get(refKey('me', 'p1')) || { ref: {} }).ref.id === 'p1__grpa')), '5.73 : la version perso, identique, suit la copie de Chorale');
  ok(await T.evaluate(L1 => listSong(S.lists.get(L1), 'p1').id === 'p1__grpa' && listSong(S.lists.get(L1), 'o1').id === 'o1__officiel', L1), 'la liste montre la copie de Chorale et l’officielle');
  await shot(T, 'telephone-liste-dans-groupe.png');
  await settle(T);
  ok(!!(await raw(`groups/grpa/lists/${L1}`)) && !(await raw(`groups/grpa/lists/${L1}`)).d, 'liste en ligne dans Chorale');
  ok(!!(await raw('groups/grpa/songs/p1__grpa')), 'copie en ligne dans Chorale');
  const old = await raw(`users/${uidOf('max')}/lists/${L0}`);
  ok(!old || old.d, 'ancienne liste perso supprimée en ligne');

  // ---------- Edith (Éditrice de Chorale, Lectrice de Quartet) la voit ----------
  const E = await device(b, 'ed');
  all.push(E);
  ok((await signIn(E, 'ed')) === 'ok', 'Edith connectée');
  ok(await waitFor(E, L1 => S.lists.has(L1) && S.songs.has('p1__grpa'), L1, 20000), 'Edith reçoit la liste de Chorale et la chanson copiée');
  ok(await E.evaluate(L1 => { S.curList = L1; show('list'); return lmvCan(S.lists.get(L1)) && lmvDests(S.lists.get(L1)).join() === 'me'; }, L1), 'Edith peut la déplacer, seulement vers Perso (Lectrice de Quartet)');

  // ---------- Chorale → Quartet (Max) ----------
  await T.evaluate(() => { A.lopts(); });
  await T.waitForTimeout(200);
  await tapMenu(T, 'lmvopen');
  await T.evaluate(() => document.querySelector('#modal [data-a="lmvdest"][data-k="grpb"]').click());
  await T.waitForTimeout(200);
  const txt2 = await T.evaluate(() => document.querySelector('#modal .lmvpts').textContent);
  ok(/2 chansons ne sont pas dans Quartet/.test(txt2) && /disparaît de Chorale/.test(txt2), 'vers Quartet : 2 chansons à copier, la liste quitte Chorale : ' + txt2);
  await shot(T, 'telephone-deplacer-groupe-vers-groupe.png');
  await tapMenu(T, 'lmvgo');
  await T.waitForTimeout(600);
  ls = await listsBy(T, 'Feu de camp');
  ok(ls.length === 1 && ls[0].sp === 'grpb', 'liste dans Quartet');
  const L2 = ls[0].id;
  ok((await has(T, 'g1__grpb')) && (await has(T, 'p1__grpb')), 'chansons copiées dans Quartet');
  await settle(T);
  ok(await waitFor(E, ([L1, L2]) => !S.lists.has(L1) && S.lists.has(L2), [L1, L2], 25000), 'chez Edith : la liste a quitté Chorale et est arrivée dans Quartet');
  ok(await E.evaluate(L2 => !lmvCan(S.lists.get(L2)), L2), 'Edith, Lectrice de Quartet, ne peut pas la déplacer');
  await E.evaluate(L2 => { S.curList = L2; show('list'); A.lopts(); }, L2);
  await E.waitForTimeout(200);
  ok(await E.evaluate(() => !document.querySelector('#modal [data-a="lmvopen"]')), 'pas d’entrée « Déplacer » pour une Lectrice');

  // ---------- Quartet → Perso (Max) : rien n'est copié ----------
  await T.evaluate(() => { closeModal(); A.lopts(); });
  await T.waitForTimeout(200);
  await tapMenu(T, 'lmvopen');
  await T.evaluate(() => document.querySelector('#modal [data-a="lmvdest"][data-k="me"]').click());
  await T.waitForTimeout(200);
  const txt3 = await T.evaluate(() => document.querySelector('#modal .lmvpts').textContent);
  ok(!/copiée/.test(txt3) && /restent dans le groupe/.test(txt3), 'vers Perso : rien à copier : ' + txt3);
  await shot(T, 'telephone-deplacer-vers-perso.png');
  const nSongs = await T.evaluate(() => S.songs.size);
  await tapMenu(T, 'lmvgo');
  await T.waitForTimeout(600);
  ls = await listsBy(T, 'Feu de camp');
  ok(ls.length === 1 && ls[0].sp === 'me' && (await T.evaluate(() => S.songs.size)) === nSongs, 'liste revenue dans Perso, aucune chanson créée');
  await settle(T);
  ok(await waitFor(E, L2 => !S.lists.has(L2), L2, 25000), 'chez Edith : la liste a quitté Quartet');

  // ---------- captures tablette et ordinateur ----------
  for (const [tag, vp] of [['tablette', 'tab'], ['ordinateur', 'pc']]) {
    await T.setViewportSize({ width: VP[vp][0], height: VP[vp][1] });
    await T.evaluate(() => { closeModal(); A.lopts(); });
    await T.waitForTimeout(200);
    await tapMenu(T, 'lmvopen');
    await T.waitForTimeout(300);
    await shot(T, tag + '-deplacer-vers-groupe.png');
  }

  const errs = all.flatMap(p => p.errs).filter(e => !/permission|PERMISSION|Missing or insufficient|net::|Failed to load resource/.test(e));
  ok(!errs.length, 'aucune erreur de page' + (errs.length ? ' : ' + errs.slice(0, 4).join(' | ') : ''));
  await b.close();
  await env.cleanup();
  process.exit(process.exitCode || 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
