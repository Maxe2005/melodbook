/* CO2b (specs 5.0, § 10.2 à 10.4) avec les vraies règles, trois comptes (Max, super admin ; Edith, propriétaire de
   Quartet ; Lucie, sans groupe) : Plus › Administration › Catalogue (propositions, chansons, versions en ligne,
   restauration journalisée, contributeurs, provenance), Déplacer vers Officiel en masse depuis une liste (ctb = Max
   « cree », sans lien vers le perso, la version perso devient suivie, liste et favori gardés), Copier vers Officiel
   (le perso reste distinct), Publier au catalogue depuis la bibliothèque de Lucie (chanson entière, puis passages
   choisis d'une chanson déjà au catalogue) et depuis le groupe Quartet (auteur Edith) : auteur ajouté à ctb,
   notifié (inbox k: 'cat'), sa version intacte, journal « pub ». Mêmes prérequis que tests/co1-catalogue.js.
   Captures dans CAP (/tmp/co2c). */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, updateDoc, collection, getDocs, deleteDoc } = require('firebase/firestore');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/co2c';
fs.mkdirSync(CAP, { recursive: true });
const SUPER = 'GeDNGiXphddxGP0eaERwTyDByKn2';
const PW = 'secret123';
const USERS = {
  max: { uid: SUPER, email: 'max@test.fr', name: 'Max' },
  ed: { uid: 'u_ed', email: 'ed@test.fr', name: 'Edith' },
  lu: { uid: 'u_lu', email: 'lu@test.fr', name: 'Lucie' }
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



const lines = (...t) => [
  { id: 'p1', name: 'Couplet', type: 'couplet', lines: t.map((x, i) => ({ id: 'l' + (i + 1), k: 'l', text: x, ch: [] })) }
];
const U0 = Date.UTC(2026, 11, 1, 18);
const goMore = async (page, k) => {
  await page.evaluate(k => {
    S.moreSec = k;
    show('mset');
  }, k);
  await page.waitForTimeout(400);
};
const clickOk = async page => {
  await page.click('#modal [data-a="mok"]');
  await page.waitForTimeout(600);
};

/* CO2c (5.66) : « Publier dans l'officiel » depuis ma version perso (super admin Max), vraies règles :
   chanson absente du catalogue (entière, ctb Max cree + publie, version perso intacte) puis chanson déjà au
   catalogue (choix des passages, ancienne version gardée en historique), journal « pub ». 5.73 : ma version perso
   identique à l'officielle la suit (pas de doublon) ; passages en partie repris : elle reste,
   personne n'est prévenu (l'auteur, c'est moi), entrée absente pour un compte normal. Mêmes prérequis que co2b. */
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
  const sj = (id, title, t, extra = {}) => JSON.stringify({ id, title, artist: 'Artiste', parts: lines(...t), fam: id.split('__')[0], ...extra });
  const sdoc = (id, title, t, by = 'max@test.fr', extra = {}, u = U0) => ({ j: sj(id, title, t, extra), u, d: false, p: 0, by, su: new Date() });
  await env.withSecurityRulesDisabled(async c => {
    const f = c.firestore();
    for (const k of Object.keys(USERS)) await setDoc(doc(f, 'access', USERS[k].uid), { ok: true, email: USERS[k].email, u: 1 });
    await setDoc(doc(f, 'groups/officiel/songs/o1'), sdoc('o1', 'Officielle un', ['o un a', 'o un b'], 'max@test.fr', { ctb: [{ n: 'Max', k: 'cree' }] }));
    const two = (a, b) => JSON.stringify({ id: 'o2', title: 'Officielle deux', artist: 'Artiste', fam: 'o2', ctb: [{ n: 'Max', k: 'cree' }], parts: [
      { id: 'p1', name: 'Couplet', type: 'couplet', lines: [{ id: 'l1', k: 'l', text: a, ch: [] }] },
      { id: 'p2', name: 'Refrain', type: 'refrain', lines: [{ id: 'l2', k: 'l', text: b, ch: [] }] }] });
    await setDoc(doc(f, 'groups/officiel/songs/o2'), { j: two('o deux a', 'o deux b'), u: U0, d: false, p: 0, by: 'max@test.fr', su: new Date() });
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
  const onlineSong = async p => {
    const r = await raw(p);
    return r && !r.d ? JSON.parse(r.j) : null;
  };
  const txt = s => (s ? s.parts[0].lines.map(l => l.text).join('|') : null);

  const b = await chromium.launch();
  const P = await device(b, 'tel', 'tel');
  ok((await signIn(P, 'max')) === 'ok', 'Max connecté (téléphone)');
  ok(await waitFor(P, () => S.songs.has('o1') && spCanWrite('officiel'), null, 15000), 'le catalogue est sur l’appareil de Max');
  await P.evaluate(async () => {
    const mk = (id, title, t, extra = {}) =>
      normalizeSong({ id, fam: id.split('__')[0], sp: 'me', title, artist: 'Max', parts: [{ id: 'p1', name: 'Couplet', type: 'couplet', lines: t.map((x, i) => ({ id: 'l' + i, k: 'l', text: x, ch: [] })) }], ...extra });
    await saveSong(mk('m1', 'Perso un', ['m un a', 'm un b']));
    await saveSong(mk('o1__me', 'Officielle un', ['o un a', 'o un b version Max'], { up: { s: 'officiel', id: 'o1', u: 1 } }));
    await saveSong(normalizeSong({ id: 'o2__me', fam: 'o2', sp: 'me', title: 'Officielle deux', artist: 'Artiste', up: { s: 'officiel', id: 'o2', u: 1 }, parts: [
      { id: 'p1', name: 'Couplet', type: 'couplet', lines: [{ id: 'l1', k: 'l', text: 'o deux a Max', ch: [] }] },
      { id: 'p2', name: 'Refrain', type: 'refrain', lines: [{ id: 'l2', k: 'l', text: 'o deux b Max', ch: [] }] }] }));
  });
  await settle(P);
  const persoBefore = await P.evaluate(() => ({ m1: JSON.stringify(strip(S.songs.get('m1'))), o: JSON.stringify(strip(S.songs.get('o1__me'))) }));

  const menu = async id => {
    await P.evaluate(id => {
      show('song');
      openSong(id);
    }, id);
    await P.waitForTimeout(500);
    await P.evaluate(() => verMenu());
    await P.waitForTimeout(300);
    return P.evaluate(() => $('#modal').textContent);
  };
  // ---------- chanson absente du catalogue : entière ----------
  ok(/Publier dans l’officiel/.test(await menu('m1')) && /chanson entière/.test(await P.evaluate(() => $('#modal').textContent)), 'menu de l’étiquette : Publier dans l’officiel (chanson entière)');
  ok(!/Proposer au catalogue/.test(await P.evaluate(() => $('#modal').textContent)), 'pas de « Proposer au catalogue » pour le super admin');
  await P.click('#modal [data-a="ownpub"]');
  ok(await waitFor(P, () => /Publier « Perso un » dans l’officiel/.test($('#modal').textContent), null, 10000), 'confirmation (administration chargée à la demande)');
  await shot(P, 'telephone-publier-entiere.png');
  await clickOk(P);
  await settle(P, 5000);
  const om = await onlineSong('groups/officiel/songs/m1__officiel');
  ok(om && txt(om) === 'm un a|m un b' && om.fam === 'm1', 'chanson entrée au catalogue (m1__officiel)');
  ok(om && om.ctb.some(c => c.n === 'Max' && c.k === 'cree') && om.ctb.some(c => c.n === 'Max' && c.k === 'publie'), 'Max créateur et publieur');
  ok((await docs('users/' + USERS.max.uid + '/inbox')).length === 0, 'personne n’est prévenu (l’auteur, c’est moi)');
  let lg = await docs('log');
  ok(lg.filter(x => x.k === 'pub' && x.fam === 'm1' && /la version perso/.test(x.txt)).length === 1, 'journal : une publication « pub »');
  ok(await waitFor(P, () => !S.songs.has('m1') && S.songs.has('m1__officiel')), '5.73 : ma version perso, identique, est retirée');
  ok(await P.evaluate(() => { const r = S.refs.get(refKey('me', 'm1')); return !!r && r.ref.id === 'm1__officiel' && S.cur === 'm1__officiel'; }), '5.73 : Perso suit la version officielle (renvoi), la vue la montre');
  ok(await P.evaluate(async () => (await DB.versionsOf('m1')).length > 0), '5.73 : ma version reste dans l’historique de l’appareil');
  await settle(P, 5000);
  const m1on = await raw('users/' + USERS.max.uid + '/songs/m1');
  if (process.env.DBG) console.log('m1 en ligne', JSON.stringify(m1on));
  ok(m1on && !m1on.d && /"ref"/.test(m1on.j) && /m1__officiel/.test(m1on.j), '5.73 : en ligne, la copie perso de m1 est devenue un renvoi');

  // ---------- famille déjà au catalogue : passages choisis ----------
  ok(/passages choisis/.test(await menu('o1__me')), 'menu : passages choisis (famille déjà au catalogue)');
  await P.click('#modal [data-a="ownpub"]');
  ok(await waitFor(P, () => !!$('[data-a="mgall"]'), null, 10000), 'écran de choix des passages');
  await shot(P, 'telephone-publier-passages.png');
  await P.click('[data-a="mgall"][data-v="b"]');
  await P.waitForTimeout(300);
  await P.click('[data-a="mgok"]');
  await settle(P, 6000);
  const o1 = await onlineSong('groups/officiel/songs/o1');
  ok(txt(o1) === 'o un a|o un b version Max', 'officiel : passage repris de ma version');
  ok(o1 && o1.ctb.some(c => c.n === 'Max' && c.k === 'publie'), 'o1 : Max publieur');
  const h = await docs('groups/officiel/songs/o1/h');
  ok(h.some(x => /"o un b"/.test(x.j)), 'ancienne version gardée dans l’historique');
  lg = await docs('log');
  if (process.env.DBG) console.log(JSON.stringify(lg));
  ok(lg.filter(x => x.k === 'pub').length === 2 && lg.some(x => x.fam === 'o1' && /Publiée depuis la version perso/.test(x.txt)), 'journal : o1 publiée depuis la version perso (tout repris)');
  ok(await waitFor(P, () => !S.songs.has('o1__me') && (S.refs.get(refKey('me', 'o1')) || {ref: {}}).ref.id === 'o1'), '5.73 : tout repris, ma version perso de o1 suit l’officielle');

  // ---------- 5.73 : passages en partie repris, les versions diffèrent encore : ma version perso reste ----------
  ok(/passages choisis/.test(await menu('o2__me')), 'o2 : passages choisis');
  await P.click('#modal [data-a="ownpub"]');
  ok(await waitFor(P, () => !!$('[data-a="mgall"]'), null, 10000), 'o2 : écran de choix');
  await P.click('[data-a="mgall"][data-v="a"]');
  await P.waitForTimeout(300);
  await P.click('[data-a="mgpick"][data-v="b"]');
  await P.waitForTimeout(300);
  await P.click('[data-a="mgok"]');
  await settle(P, 6000);
  const o2 = await onlineSong('groups/officiel/songs/o2');
  ok(o2 && o2.parts.map(p => p.lines[0].text).join('|') === 'o deux a Max|o deux b', 'o2 : un seul passage repris');
  ok(await P.evaluate(() => spaceOf(S.songs.get('o2__me')) === 'me' && S.songs.get('o2__me').parts.map(p => p.lines[0].text).join('|') === 'o deux a Max|o deux b Max' && !S.refs.has(refKey('me', 'o2'))), '5.73 : o2 diffère encore, ma version perso reste');

  // ---------- 5.73 : doublons déjà là (fenêtre « Versions identiques ») et enregistrement identique ----------
  await P.evaluate(async () => {
    await saveSong(cpMake(S.songs.get('o1'), 'me', false)); // copie perso identique, faite avant la 5.73
    show('search');
    DUP.n = 0;
    await dupCheck();
  });
  ok(await waitFor(P, () => /Versions identiques/.test($('#modal').textContent) && /identique à la version officielle/.test($('#modal').textContent)), 'fenêtre « Versions identiques » pour une copie perso identique');
  await shot(P, 'telephone-versions-identiques.png');
  await P.click('#modal [data-a="dupgo"]');
  ok(await waitFor(P, () => !S.songs.has('o1__me') && (S.refs.get(refKey('me', 'o1')) || { ref: {} }).ref.id === 'o1'), 'Suivre : la copie perso est remplacée par un renvoi');
  await P.evaluate(async () => {
    await saveSong(cpMake(S.songs.get('o1'), 'me', false));
    await dupCheck();
  });
  await P.waitForTimeout(300);
  await P.click('#modal [data-a="dupkeep"]');
  await P.evaluate(async () => {
    await dupCheck();
  });
  await P.waitForTimeout(300);
  ok(await P.evaluate(() => S.songs.has('o1__me') && $('#modal').hidden), 'Garder : la copie reste et la question n’est pas reposée');
  // adaptation perso remise à l'identique dans l'éditeur : elle suit de nouveau l'officielle
  await P.evaluate(async () => {
    const s = clone(strip(S.songs.get('o1__me')));
    s.parts[0].lines[0].text = 'changée';
    await saveSong(normalizeSong(s));
    show('song');
    openSong('o1__me');
  });
  await P.waitForTimeout(400);
  await P.evaluate(async () => {
    openEditor(S.songs.get('o1__me'));
    if (E.mode === 'text') E.mode = 'chords';
    E.draft.parts[0].lines[0].text = S.songs.get('o1').parts[0].lines[0].text;
    E.dirty = true;
    await saveEditor();
  });
  ok(await waitFor(P, () => !S.songs.has('o1__me') && S.cur === 'o1' && (S.refs.get(refKey('me', 'o1')) || { ref: {} }).ref.id === 'o1'), 'enregistrée identique à l’officielle : ma version perso la suit');

  // ---------- compte normal : pas d'entrée ----------
  const L = await device(b, 'lu', 'tel');
  ok((await signIn(L, 'lu')) === 'ok', 'Lucie connectée');
  await L.evaluate(async () => {
    await saveSong(normalizeSong({ id: 'x1', fam: 'x1', sp: 'me', title: 'Chanson X', artist: 'L', parts: [{ id: 'p1', name: 'C', type: 'couplet', lines: [{ id: 'l1', k: 'l', text: 'x', ch: [] }] }] }));
    show('song');
    openSong('x1');
    verMenu();
  });
  await L.waitForTimeout(400);
  ok(!(await L.evaluate(() => /Publier dans l’officiel/.test($('#modal').textContent))), 'compte normal : pas de « Publier dans l’officiel »');

  for (const p of [P, L])
    for (const e of p.errs) if (!/Failed to load resource|ERR_|firestore|Firestore/.test(e)) ok(false, 'erreur : ' + e);
  await b.close();
  await env.cleanup();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
