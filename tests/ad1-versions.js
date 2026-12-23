/* AD1 (specs 5.0, § 5.2, 5.3, 6.1) : version ouverte selon le contexte (tableau 5.2 ligne par ligne), recherche
   une ligne par famille avec « N versions », étiquette de version et son menu, cible d'enregistrement
   (« Enregistrer dans … », flèche), adaptation perso depuis un groupe et depuis l'officiel, adaptation de groupe
   par un Éditeur, Lecteur (cible Perso et mention), chanson verrouillée, fusion avec la version de la cible,
   unicité fam__espace entre deux appareils. Mêmes prérequis que tests/es3-groupes.js (émulateur, dépôt sur le
   port 8765, NODE_PATH vers npm). Captures dans CAP (/tmp/ad1). */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, collection, getDocs } = require('firebase/firestore');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/ad1';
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

(async () => {
  await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-melod/databases/(default)/documents', {
    method: 'DELETE'
  });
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
    firestore: {
      host: '127.0.0.1',
      port: 8080,
      rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8')
    }
  });
  const part = t => [
    {
      id: 'p1',
      name: 'Couplet',
      type: 'couplet',
      lines: [
        { id: 'l1', k: 'l', text: t, ch: [] },
        { id: 'l2', k: 'l', text: 'deux', ch: [] }
      ]
    }
  ];
  const sdoc = (id, title, t, by, more = {}) => ({
    j: JSON.stringify({ id, title, artist: 'Groupe', parts: part(t), fam: id.split('__')[0], ...more }),
    u: 1000,
    d: false,
    p: 0,
    by,
    su: new Date(),
    ...(more.lock ? { lk: true } : {})
  });
  await env.withSecurityRulesDisabled(async c => {
    const f = c.firestore();
    for (const k of Object.keys(USERS)) await setDoc(doc(f, 'access', USERS[k].uid), { ok: true, email: USERS[k].email, u: 1 });
    await setDoc(doc(f, 'groups/grpa'), {
      name: 'Chorale',
      owner: 'max@test.fr',
      m: { 'max@test.fr': 'a', 'ed@test.fr': 'e' },
      emails: ['max@test.fr', 'ed@test.fr'],
      u: 1
    });
    await setDoc(doc(f, 'groups/grpb'), {
      name: 'Quartet',
      owner: 'max@test.fr',
      m: { 'max@test.fr': 'a', 'ed@test.fr': 'r' },
      emails: ['max@test.fr', 'ed@test.fr'],
      u: 1
    });
    await setDoc(doc(f, 'groups/grpa/songs/f1'), sdoc('f1', 'Un', 'un groupe', 'max@test.fr'));
    await setDoc(doc(f, 'groups/grpa/songs/f2'), sdoc('f2', 'Deux', 'deux groupe', 'max@test.fr'));
    await setDoc(doc(f, 'groups/grpa/songs/f4'), sdoc('f4', 'Quatre', 'quatre A', 'max@test.fr'));
    await setDoc(
      doc(f, 'groups/grpb/songs/f4__grpb'),
      sdoc('f4__grpb', 'Quatre', 'quatre B', 'max@test.fr', { up: { s: 'grpa', id: 'f4', u: 1000 } })
    );
    await setDoc(doc(f, 'groups/grpa/songs/f5'), sdoc('f5', 'Cinq', 'cinq', 'max@test.fr', { lock: true }));
    // ancien renvoi de Quartet vers la chanson officielle f6 (avant la 5.24) : ignoré par l'app
    await setDoc(doc(f, 'groups/grpb/songs/f6'), {
      j: JSON.stringify({ ref: { id: 'f6', s: 'officiel' } }),
      u: 1000,
      d: false,
      p: 0,
      by: 'max@test.fr',
      su: new Date()
    });
  });
  const onlineIds = async p => {
    let ids = [];
    await env.withSecurityRulesDisabled(async c => {
      const q = await getDocs(collection(c.firestore(), p));
      ids = q.docs.filter(d => !d.data().d).map(d => d.id);
    });
    return ids.sort();
  };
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

  // ---------- Edith : Éditrice dans Chorale, Lectrice dans Quartet ----------
  const T = await device(b, 'tel');
  all.push(T);
  ok((await signIn(T, 'ed')) === 'ok', 'Edith connectée et acceptée');
  ok(
    await waitFor(T, () => ['f1', 'f2', 'f4', 'f5'].every(id => S.songs.has(id)) && S.songs.has('f4__grpb'), null, 20000),
    'chansons des deux groupes reçues'
  );
  await settle(T);
  ok(await T.evaluate(() => !S.refs.has('grpb/f6')), '5.24 : l’ancien renvoi de Quartet est ignoré');
  await putOfficiel(T);
  // version perso de f1, renvoi perso vers la version de Chorale pour f2
  await T.evaluate(async () => {
    const s = normalizeSong({ ...clone(strip(S.songs.get('f1'))), id: 'f1__me', sp: 'me', up: { s: 'grpa', id: 'f1', u: 1000 } });
    s.parts[0].lines[0].text = 'un perso';
    await saveSong(s);
    S.refs.set(refKey('me', 'f2'), { sp: 'me', fam: 'f2', ref: { s: 'grpa', id: 'f2' }, u: 1 });
    refsSave();
  });

  // ---------- tableau § 5.2, ligne par ligne ----------
  const V = (fam, ctx) =>
    T.evaluate(({ fam, ctx }) => {
      const r = famVersion(fam, ctx);
      return r ? r.s.id + (r.ref ? '>' + r.ref : '') : null;
    }, { fam, ctx });
  // Perso : perso → version suivie par le renvoi perso → officielle
  ok((await V('f1', 'me')) === 'f1__me', 'Perso : la version perso d’abord');
  ok((await V('f2', 'me')) === 'f2>me', 'Perso : sinon la version suivie par le renvoi perso (étiquette « liée »)');
  ok((await V('f3', 'me')) === 'f3', 'Perso : sinon l’officielle');
  ok((await V('f5', 'me')) === null, 'Perso : une chanson d’un groupe seulement n’y apparaît pas');
  // Groupe A : Groupe A → officielle
  ok((await V('f1', 'grpa')) === 'f1', 'Groupe : la version du groupe d’abord');
  ok((await V('f3', 'grpa')) === 'f3', 'Groupe : sinon l’officielle');
  ok((await V('f6', 'grpb')) === 'f6', 'Groupe : plus de renvoi de groupe (5.24), l’officielle telle quelle');
  // une adaptation d'un groupe n'est jamais ouverte depuis un autre groupe
  ok((await V('f1', 'grpb')) === 'f1__officiel', 'Groupe B : jamais l’adaptation de Groupe A (officielle à la place)');
  ok((await V('f2', 'grpb')) === null, 'Groupe B : rien si ni B ni l’officiel n’ont la famille');
  ok((await V('f4', 'grpb')) === 'f4__grpb', 'Groupe B : sa propre adaptation');
  // Tout : perso → celle d'un groupe si un seul l'a → officielle ; plusieurs groupes : dernière ouverture
  ok((await V('f1', 'all')) === 'f1__me', 'Tout : perso d’abord');
  ok((await V('f2', 'all')) === 'f2>me', 'Tout : puis la version suivie par le renvoi perso');
  ok((await V('f5', 'all')) === 'f5', 'Tout : celle du seul groupe qui l’a');
  ok((await V('f3', 'all')) === 'f3', 'Tout : sinon l’officielle');
  await T.evaluate(() => openSong('f4__grpb'));
  ok((await V('f4', 'all')) === 'f4__grpb', 'Tout, deux groupes : celui de la dernière ouverture (Quartet)');
  await T.evaluate(() => openSong('f4'));
  ok((await V('f4', 'all')) === 'f4', 'Tout, deux groupes : celui de la dernière ouverture (Chorale)');
  ok(
    (await T.evaluate(() => S.hist.filter(h => famOf(h.id) === 'f4').length)) === 1,
    'historique : une entrée par famille (la dernière version ouverte)'
  );
  // Officiel : officielle
  ok((await V('f1', 'officiel')) === 'f1__officiel' && (await V('f2', 'officiel')) === null, 'Officiel : l’officielle seulement');
  // Liste d'un espace : comme la recherche sur cet espace
  const lst = await T.evaluate(async () => {
    const la = { id: 'la', name: 'Liste Chorale', sp: 'grpa', songIds: ['f1', 'f3', 'f4'] },
      lm = { id: 'lm', name: 'Ma liste', sp: 'me', songIds: ['f1', 'f2', 'f3', 'f5'] };
    await saveList(la);
    await saveList(lm);
    return {
      a: la.songIds.map(f => (listSong(la, f) || {}).id),
      m: lm.songIds.map(f => (listSong(lm, f) || {}).id)
    };
  });
  ok(lst.a.join() === 'f1,f3,f4', 'liste de Chorale : versions de Chorale, sinon officielle');
  ok(lst.m.join() === 'f1__me,f2,f3,f5', 'liste perso : perso, suivie, officielle (et une famille d’avant la 5.1 reste visible)');

  // ---------- recherche : une ligne par famille, « N versions » ----------
  await T.evaluate(() => {
    S.prefs.spc = 'all';
    show('search');
  });
  await T.waitForTimeout(500);
  const rows = await T.evaluate(() => [...document.querySelectorAll('#spk .spres [data-a="spgo"]')].map(b => b.dataset.id));
  ok(
    rows.length === new Set(rows.map(id => id.split('__')[0])).size && rows.includes('f1__me') && !rows.includes('f1') && !rows.includes('f1__officiel'),
    'recherche Tout : une ligne par famille (' + rows.join(' ') + ')'
  );
  ok(
    await T.evaluate(() => /3 versions/.test(document.querySelector('#spk [data-id="f1__me"]').closest('li').innerHTML)),
    'recherche : pastille « 3 versions » (CH1)'
  );
  await shot(T, 'telephone-recherche-versions.png');
  await T.click('.spsp button[data-k="grpa"]');
  await T.waitForTimeout(300);
  const rowsA = await T.evaluate(() => [...document.querySelectorAll('#spk .spres [data-a="spgo"]')].map(b => b.dataset.id).sort());
  ok(rowsA.join() === 'f1,f2,f3,f4,f5,f6', 'recherche Chorale : versions de Chorale, puis officielles (' + rowsA.join(' ') + ')');

  // ---------- étiquette de version et son menu ----------
  await T.click('#spk [data-id="f1"]');
  await T.waitForTimeout(400);
  ok((await T.textContent('.vtagb')).startsWith('Chorale'), 'étiquette sous le titre : « Chorale »');
  await T.click('.vtagb');
  await T.waitForTimeout(300);
  ok((await T.evaluate(() => [...document.querySelectorAll('.vlist [data-a="verpick"]')].map(b => b.dataset.id).sort().join())) === 'f1,f1__me,f1__officiel', 'menu : les versions accessibles de la famille');
  ok(await T.evaluate(() => /par |il y a|première version|version modifiée/.test(document.querySelector('.vlist').textContent)), 'menu : date et auteur ou nature de chaque version');
  await shot(T, 'telephone-menu-versions.png');
  const nb0 = await T.evaluate(() => S.songs.size);
  await T.click('.vlist [data-id="f1__officiel"]');
  await T.waitForTimeout(300);
  ok((await T.evaluate(() => S.cur)) === 'f1__officiel' && (await T.textContent('.vtagb')).startsWith('Officiel'), 'choisir une version l’affiche (« Officiel »)');
  ok((await T.evaluate(() => S.songs.size)) === nb0, 'choisir une version n’enregistre rien');
  await T.evaluate(() => {
    S.prefs.spc = 'me';
    openSong('f2');
  });
  await T.waitForTimeout(300);
  ok((await T.textContent('.vtagb')).includes('Perso · liée à Chorale'), 'renvoi perso : « Perso · liée à Chorale »');
  await shot(T, 'telephone-etiquette-suivie.png');

  // navigation de liste : la version choisie reste tant qu'on reste dans la liste
  await T.evaluate(() => {
    const l = S.lists.get('lm');
    openSong(listSong(l, 'f1').id, { id: 'lm', idx: 0 });
    verShow('f1__officiel');
    A.lgo({ dataset: { i: '1' } });
    A.lgo({ dataset: { i: '0' } });
  });
  ok((await T.evaluate(() => S.cur)) === 'f1__officiel', 'liste : la version choisie est gardée en naviguant');
  await T.evaluate(() => openSong('f3'));
  ok((await T.evaluate(() => S.listCtx)) === null, 'hors de la liste, le choix est oublié');

  // ---------- cible d'enregistrement ----------
  // Perso depuis la recherche Perso : adaptation perso d'une chanson de groupe (suivie) et de l'officielle
  await T.evaluate(() => {
    S.prefs.spc = 'me';
    openSong('f2');
    openEditor(S.songs.get('f2'), false);
  });
  await T.waitForTimeout(300);
  ok(await T.evaluate(() => E.tgt.sp === 'me' && /Enregistrer\s*dans Perso/.test(document.querySelector('.ebar .splitb').textContent)), 'bouton : « Enregistrer dans Perso »');
  await T.click('.ebar .splt');
  await T.waitForTimeout(200);
  ok(await T.evaluate(() => /Enregistrer dans Chorale/.test(document.querySelector('.splm').textContent) && !/Quartet/.test(document.querySelector('.splm').textContent) && /Dupliquer en nouvelle chanson/.test(document.querySelector('.splm').textContent)), 'flèche : les autres espaces où j’écris (pas Quartet) et Dupliquer');
  await shot(T, 'telephone-enregistrer-dans.png');
  ok((await T.evaluate(() => S.songs.has('f2__me'))) === false, 'pas d’adaptation à l’ouverture de l’éditeur');
  await T.evaluate(() => {
    E.leaving = true;
    E = null;
    show('song');
  });
  let r = await editSave(T, 'f2', 'deux perso');
  let ad = await T.evaluate(() => S.songs.get('f2__me'));
  ok(r.cur === 'f2__me' && ad && ad.sp === 'me' && ad.fam === 'f2' && ad.up.s === 'grpa' && ad.up.id === 'f2' && ad.up.u === 1000, 'adaptation perso depuis un groupe : f2__me, up = version affichée');
  ok(ad.cp && ad.cp.by === 'Edith' && ad.ctb.some(x => x.n === 'Edith' && x.k === 'adapte'), 'adaptation : cp et ctb avec le nom affiché');
  ok((await T.evaluate(() => S.songs.get('f2').parts[0].lines[0].text)) === 'deux groupe', 'la version du groupe n’a pas changé');
  r = await editSave(T, 'f3', 'trois perso');
  ad = await T.evaluate(() => S.songs.get('f3__me'));
  ok(ad && ad.up.s === 'officiel' && ad.up.id === 'f3' && r.cur === 'f3__me', 'adaptation perso depuis l’officiel : f3__me');
  ok((await V('f3', 'me')) === 'f3__me', 'Perso montre maintenant l’adaptation perso');

  // Éditeur de Chorale : adaptation de groupe
  await T.evaluate(() => (S.prefs.spc = 'grpa'));
  r = await editSave(T, 'f6', 'six chorale');
  ad = await T.evaluate(() => S.songs.get('f6__grpa'));
  ok(ad && ad.sp === 'grpa' && ad.up.s === 'officiel', 'Éditrice de Chorale : adaptation de groupe f6__grpa');
  await settle(T);
  ok((await onlineIds('groups/grpa/songs')).includes('f6__grpa'), 'adaptation de groupe envoyée dans groups/grpa');
  ok((await onlineIds('users/u_ed/songs')).includes('f2__me') && (await onlineIds('users/u_ed/songs')).includes('f3__me'), 'adaptations perso envoyées');

  // la cible a déjà sa version : fusion, pas de doublon
  await T.evaluate(() => {
    S.prefs.spc = 'grpa';
    openSong('f1');
    verShow('f1__me');
  });
  // ligne 2 seulement changée, depuis la version perso affichée ; la cible Chorale a déjà f1
  r = await T.evaluate(async () => {
    openEditor(S.songs.get('f1__me'), false);
    window.__tgt0 = E.tgt.sp; // 5.62 : ma version perso, même ouverte depuis le contexte du groupe, s'enregistre dans Perso
    E.draft.parts[0].lines[1].text = 'deux fusion';
    E.dirty = true;
    E.tgt = { sp: 'grpa', why: '', ctx: 'grpa' }; // choix explicite dans la flèche : « Enregistrer dans Chorale »
    await saveEditor();
    await new Promise(r => setTimeout(r, 300));
    const g = S.songs.get('f1');
    return { cur: S.cur, l1: g.parts[0].lines[0].text, l2: g.parts[0].lines[1].text, dup: S.songs.has('f1__grpa'), mg: !!S.mg };
  });
  ok((await T.evaluate(() => window.__tgt0)) === 'me', 'version perso ouverte dans le contexte d’un groupe : cible par défaut = Perso');
  // les deux côtés touchent des lignes voisines : l'écran de fusion s'ouvre
  ok(r.mg && !r.dup && r.cur === 'f1__me', 'cible qui a déjà sa version : écran de fusion, pas de f1__grpa');
  await shot(T, 'telephone-fusion-cible.png');
  r = await T.evaluate(async () => {
    A.mgall({ dataset: { v: 'a' } });
    await A.mgok();
    await new Promise(r => setTimeout(r, 400));
    const g = S.songs.get('f1');
    return { cur: S.cur, l1: g.parts[0].lines[0].text, l2: g.parts[0].lines[1].text, dup: S.songs.has('f1__grpa'), sp: g.sp };
  });
  ok(r.cur === 'f1' && r.l2 === 'deux fusion' && r.sp === 'grpa' && !r.dup, 'fusion validée : enregistrée dans la version de Chorale (f1)');

  // Lecteur dans Quartet : cible Perso avec la mention
  await T.evaluate(() => {
    S.prefs.spc = 'grpb';
    openSong('f4__grpb');
    openEditor(S.songs.get('f4__grpb'), false);
  });
  await T.waitForTimeout(300);
  ok(await T.evaluate(() => E.tgt.sp === 'me' && E.tgt.why === 'ro' && /Tu es Lecteur dans Quartet : tes changements iront dans Perso\. Proposer au groupe \?/.test(document.querySelector('#etgt').textContent)), 'Lecteur : cible Perso, mention « Proposer au groupe ? »');
  await shot(T, 'telephone-lecteur-perso.png');
  await T.evaluate(async () => {
    E.draft.parts[0].lines[0].text = 'quatre lecteur';
    E.dirty = true;
    await saveEditor();
  });
  ad = await T.evaluate(() => S.songs.get('f4__me'));
  ok(ad && ad.up.s === 'grpb' && (await T.evaluate(() => S.songs.get('f4__grpb').parts[0].lines[0].text)) === 'quatre B', 'Lecteur : adaptation perso, la version de Quartet ne change pas');

  // chanson verrouillée (Éditrice, pas admin) : 5.62, la page de modification ne s'ouvre pas, le bouton Outils le dit
  await T.evaluate(() => {
    S.prefs.spc = 'grpa';
    openSong('f5');
    S.tools = true;
    render();
    openEditor(S.songs.get('f5'), false);
  });
  await T.waitForTimeout(300);
  ok(await T.evaluate(() => E === null && S.view === 'song'), 'verrouillée : la page de modification ne s’ouvre pas');
  ok(await T.evaluate(() => /Verrouillée/.test(document.querySelector('[data-a="edit"]').textContent) && !!document.querySelector('[data-a="edit"] svg') && !document.querySelector('[data-a="infoopen"].ttl')), 'verrouillée : le bouton Outils montre le verrou, titre non cliquable');
  await shot(T, 'telephone-outils-verrouillee.png');
  // ma version perso d'une chanson verrouillée : enregistrement par défaut dans Perso, Chorale non proposé
  await T.evaluate(async () => {
    const n = clone(S.songs.get('f5'));
    n.id = 'f5__me';
    n.sp = 'me';
    n.fam = 'f5';
    delete n.lock;
    n.up = { s: 'grpa', id: 'f5', u: +n.updated || 0 };
    await saveSong(n);
    S.prefs.spc = 'grpa';
    openSong('f5__me');
    openEditor(S.songs.get('f5__me'), false);
  });
  await T.waitForTimeout(300);
  ok(await T.evaluate(() => !!E && E.tgt.sp === 'me' && !E.tgt.why), 'version perso d’une chanson verrouillée : cible Perso');
  await T.click('.ebar .splt');
  ok(await T.evaluate(() => !/Chorale/.test(document.querySelector('.splm').textContent) && /Dupliquer/.test(document.querySelector('.splm').textContent)), 'version perso d’une chanson verrouillée : Chorale non proposé');
  await shot(T, 'telephone-perso-verrouillee-fleche.png');
  await T.evaluate(async () => {
    E.draft.parts[0].lines[0].text = 'cinq perso';
    E.dirty = true;
    await saveEditor();
  });
  await T.waitForTimeout(300);
  ok(await T.evaluate(() => S.cur === 'f5__me' && !S.songs.has('f5__grpa') && S.songs.get('f5').parts[0].lines[0].text !== 'cinq perso'), 'version perso d’une chanson verrouillée : enregistrée dans Perso seulement');

  // Dupliquer en nouvelle chanson… : nouvelle famille, from
  await T.evaluate(() => {
    S.prefs.spc = 'me';
    openSong('f3__me');
    openEditor(S.songs.get('f3__me'), false);
    A.esdup();
  });
  await T.waitForTimeout(200);
  await T.fill('#dupt', 'Trois bis');
  await T.click('[data-a="esdupok"]');
  await T.waitForTimeout(400);
  ad = await T.evaluate(() => cur());
  ok(ad.title === 'Trois bis' && ad.fam === ad.id && !ad.up && ad.from.id === 'f3__me' && ad.sp === 'me', 'Dupliquer en nouvelle chanson : nouvelle famille avec provenance');

  // ---------- unicité fam__espace : deux appareils adaptent la même chanson hors ligne ----------
  const T2 = await device(b, 'tel2');
  all.push(T2);
  await putOfficiel(T2);
  r = await T2.evaluate(async () => {
    openSong('f3');
    openEditor(S.songs.get('f3'), false);
    E.draft.parts[0].lines[1].text = 'deux autre appareil';
    E.dirty = true;
    await saveEditor();
    return S.cur;
  });
  ok(r === 'f3__me', 'second appareil (hors ligne) : même identifiant f3__me');
  ok((await signIn(T2, 'ed')) === 'ok', 'second appareil connecté');
  await settle(T2, 15000);
  const ids = (await onlineIds('users/u_ed/songs')).filter(id => id.split('__')[0] === 'f3');
  ok(ids.join() === 'f3__me', 'une seule adaptation perso en ligne pour la famille (' + ids.join() + ')');
  const m2 = await T2.evaluate(() => {
    const s = S.songs.get('f3__me');
    return { cf: CL.cfl.has('mef3__me'), l1: s.parts[0].lines[0].text, l2: s.parts[0].lines[1].text };
  });
  ok(m2.cf || (m2.l1 === 'trois perso' && m2.l2 === 'deux autre appareil'), 'second appareil : les deux adaptations passent par la fusion (' + JSON.stringify(m2) + ')');
  if (m2.cf) {
    await T2.evaluate(() => A.cfopen({ dataset: { id: 'f3__me' } }));
    await T2.waitForTimeout(400);
    await shot(T2, 'telephone-fusion-adaptation.png');
  }

  // ---------- tablette et ordinateur : étiquette, menu et bouton ----------
  for (const vp of ['tab', 'pc']) {
    const P = await device(b, vp, vp);
    all.push(P);
    ok((await signIn(P, 'ed')) === 'ok', vp + ' : connectée');
    await waitFor(P, () => S.songs.has('f1') && S.songs.has('f4__grpb'), null, 20000);
    await putOfficiel(P);
    await P.evaluate(() => {
      S.prefs.spc = 'grpa';
      openSong('f1');
    });
    await P.waitForTimeout(500);
    ok(await P.evaluate(() => !!document.querySelector('.vtagb')), vp + ' : étiquette de version');
    await P.click('.vtagb');
    await P.waitForTimeout(300);
    await shot(P, (vp === 'tab' ? 'tablette' : 'ordinateur') + '-menu-versions.png');
    await P.evaluate(() => {
      closeModal();
      openEditor(cur(), false);
    });
    await P.waitForTimeout(400);
    await P.click('.ebar .splt');
    await P.waitForTimeout(200);
    ok(await P.evaluate(() => /Enregistrer\s*dans Chorale/.test(document.querySelector('.ebar .splitb').textContent)), vp + ' : « Enregistrer dans Chorale »');
    await shot(P, (vp === 'tab' ? 'tablette' : 'ordinateur') + '-enregistrer-dans.png');
  }

  for (const p of all) for (const e of p.errs) if (!/Failed to load resource|ERR_|firestore|Firestore/.test(e)) ok(false, 'erreur : ' + e);
  await b.close();
  await env.cleanup();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
