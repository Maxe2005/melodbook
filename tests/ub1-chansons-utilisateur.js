/* UB1 (specs 5.11, § 2 et 5) : page « Chansons de … » du mode administration. Avec l'émulateur et les vraies règles :
   émulateur lancé (tests/LISEZMOI.md), dépôt servi sur le port 8765, puis NODE_PATH=… node tests/ub1-chansons-utilisateur.js.
   Un compte de 300 chansons (créations, versions modifiées d'Officiel, d'un groupe de Max et d'un groupe dont il n'est
   pas membre, dupliquées, liées, supprimées, couche perso), paquets à jour puis 10 chansons changées ; lectures
   comptées (clCount) à l'ouverture, à la réouverture, après Actualiser, sans paquets ; chaque pastille et chaque filtre
   (nombres justes) ; compte sans sauvegarde, en attente, refusé ; listes (chanson liée, chanson introuvable) ; groupe ;
   hors ligne. Captures dans CAP (par défaut /tmp/ub1). */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc, Timestamp } = require('firebase/firestore');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/ub1';
fs.mkdirSync(CAP, { recursive: true });
const SUPER = 'GeDNGiXphddxGP0eaERwTyDByKn2';
const PW = 'secret123';
const USERS = {
  max: { uid: SUPER, email: 'max@test.fr', name: 'Max' },
  ed: { uid: 'u_ed', email: 'ed@test.fr', name: 'Edith' },
  lu: { uid: 'u_lu', email: 'lu@test.fr', name: 'Lucie' },
  rd: { uid: 'u_rd', email: 'rd@test.fr', name: 'Rémi' },
  nw: { uid: 'u_nw', email: 'nouveau@test.fr', name: 'Nina' },
  no: { uid: 'u_no', email: 'refus@test.fr', name: 'Noé' }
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
const reads = page => page.evaluate(() => CL.ops.r);
/* ouvre le mode administration sur Utilisateurs, comptes chargés */
async function enter(page) {
  await page.evaluate(() => adminOpen('users'));
  return waitFor(page, () => typeof ADM === 'object' && ADM.st === 'ok' && S.view === 'adm');
}

/* ---------- jeu de données ---------- */
const part = (t, c = 'Am') => [{ id: 'p1', name: 'Couplet', type: 'couplet', lines: [{ id: 'l1', k: 'l', text: t, ch: [{ i: 0, c }] }] }];
const song = (id, title, t, extra = {}) => ({ id, title, artist: 'Les Tests', parts: part(t), fam: id.split('__')[0], ...extra });
const T0 = Date.now() - 3600000; // paquets écrits il y a une heure
const ts = ms => Timestamp.fromMillis(ms);
const rec = (o, u, by, su, more = {}) => ({ j: JSON.stringify(o), u, d: false, p: 0, by, su: ts(su), ...more });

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
  const ED = 'ed@test.fr';
  // bibliothèque d'Edith : [id, objet JSON, u, perso?]
  const E = [];
  const add = (id, o, u, perso) => E.push({ id, o: perso ? { ...o, perso } : o, u });
  const OFF_U = T0 - 1000; // date des chansons officielles
  // Officiel : o1…o7 (o5 supprimée), e0 publiée depuis la bibliothèque d'Edith
  const OFF = {
    o1: song('o1__officiel', 'Officielle un', 'paroles officielles', { key: 'C' }),
    o2: song('o2__officiel', 'Officielle deux', 'deux officielles'),
    o3: song('o3__officiel', 'Officielle trois', 'trois', { yt: 'https://youtu.be/aaaaaaaaaaa' }),
    o4: song('o4__officiel', 'Officielle quatre', 'quatre'),
    o6: song('o6__officiel', 'Officielle six', 'six'),
    o7: song('o7__officiel', 'Officielle sept', 'sept'),
    e0: song('e0__officiel', 'Création publiée', 'création zéro')
  };
  // 260 créations (e0…e259), dont 40 avec vidéo et 60 avec tonalité
  for (let i = 0; i < 260; i++)
    add('e' + i, song('e' + i, (i === 0 ? 'Création publiée' : 'Création ' + i), 'création ' + (i === 0 ? 'zéro' : i), {
      ...(i % 6 === 1 ? { yt: 'https://youtu.be/bbbbbbbbbbb' } : {}),
      ...(i % 4 === 2 ? { key: 'G' } : {})
    }), T0 - 200000 + i);
  // versions modifiées d'Officiel
  const up = (s, id, u = OFF_U) => ({ up: { s, id, u } });
  add('o1__me', song('o1__me', 'Officielle un', 'paroles modifiées', { key: 'D', ...up('officiel', 'o1__officiel') }), T0 - 5000);
  add('o2__me', song('o2__me', 'Officielle deux', 'deux officielles', up('officiel', 'o2__officiel', OFF_U - 50000)), T0 - 5000);
  add('o3__me', song('o3__me', 'Officielle trois', 'trois', { yt: 'https://youtu.be/ccccccccccc', ...up('officiel', 'o3__officiel') }), T0 - 5000);
  add('o4__me', song('o4__me', 'Officielle quatre (ma version)', 'quatre', up('officiel', 'o4__officiel')), T0 - 5000);
  add('o5__me', song('o5__me', 'Officielle cinq', 'cinq', up('officiel', 'o5__officiel')), T0 - 5000);
  // versions modifiées de Chorale (Max membre) et de Quartet (Max pas membre)
  add('c1__me', song('c1__me', 'Chorale un', 'chorale modifiée', up('chorale', 'c1')), T0 - 5000);
  add('q1__me', song('q1__me', 'Quartet un', 'quartet un', { key: 'E', ...up('quartet', 'q1') }), T0 - 5000);
  add('q2__me', song('q2__me', 'Quartet deux', 'quartet deux', up('quartet', 'q2')), T0 - 5000);
  // dupliquées
  for (let i = 0; i < 3; i++) add('d' + i, song('d' + i, 'Dupliquée ' + i, 'dup ' + i, { from: { s: 'me', id: 'e' + (i + 3) } }), T0 - 4000);
  // couche perso : favoris (5), transposées (3), annotations (2)
  for (let i = 0; i < 5; i++) E.find(x => x.id === 'e' + (10 + i)).o.perso = { fav: true, shift: i < 3 ? 2 : 0, ...(i < 2 ? { ann: [{ id: 'a1', p: 0, l: 0, note: 'note perso' }] } : {}) };
  // liées (12) : 10 vers Officiel (o6, o7 et des familles absentes de l'appareil), 2 vers Chorale
  const REFS = [];
  for (let i = 0; i < 12; i++) {
    const id = i === 0 ? 'o6' : i === 1 ? 'o7' : i < 10 ? 'x' + i : 'c' + (i - 8);
    const ref = i < 10 ? { s: 'officiel', id: id + '__officiel' } : { s: 'chorale', id };
    REFS.push(id);
    add(id, { ref, perso: { fav: false, shift: 0 } }, T0 - 3000);
  }
  // 300 documents en tout : 260 + 8 + 3 + 12 = 283, plus 17 supprimés
  const DEAD = [];
  for (let i = 0; i < 17; i++) DEAD.push('z' + i);
  // 10 chansons changées après les paquets
  const CHG = [];
  for (let i = 0; i < 10; i++) CHG.push('e' + (100 + i));

  await env.withSecurityRulesDisabled(async c => {
    const f = c.firestore();
    for (const k of ['ed', 'lu', 'rd']) await setDoc(doc(f, 'access', USERS[k].uid), { ok: true, email: USERS[k].email, u: 1 });
    await setDoc(doc(f, 'access', 'u_no'), { ok: false, email: USERS.no.email, u: 2 });
    await setDoc(doc(f, 'requests/u_nw'), { email: USERS.nw.email, name: 'Nina', prov: 'google.com', u: Date.now() });
    // Officiel
    for (const [k, s] of Object.entries(OFF)) await setDoc(doc(f, 'groups/officiel/songs', s.id), rec(s, OFF_U, 'max@test.fr', OFF_U));
    await setDoc(doc(f, 'groups/officiel/songs/o5__officiel'), { j: '', u: OFF_U, d: true, p: 0, by: 'max@test.fr', su: ts(OFF_U) });
    // proposition d'Edith au catalogue (e1, nouvelle chanson)
    await setDoc(doc(f, 'groups/officiel/props/e1~u_ed'), { j: JSON.stringify(song('e1', 'Création 1', 'création 1')), fam: 'e1', s: 'me', by: ED, u: T0 });
    // Chorale : Max éditeur
    await setDoc(doc(f, 'groups/chorale'), { name: 'Chorale', owner: 'rd@test.fr', m: { 'rd@test.fr': 'a', 'max@test.fr': 'e' }, emails: ['rd@test.fr', 'max@test.fr'], u: 1 });
    for (const id of ['c1', 'c2', 'c3']) await setDoc(doc(f, 'groups/chorale/songs', id), rec(song(id, 'Chorale ' + id, 'chorale ' + id), OFF_U, 'rd@test.fr', OFF_U));
    // Quartet : Max pas membre ; paquet des chansons, rien d'écrit depuis
    await setDoc(doc(f, 'groups/quartet'), { name: 'Quartet', owner: 'rd@test.fr', m: { 'rd@test.fr': 'a' }, emails: ['rd@test.fr'], u: 1 });
    const Q = [
      ['q1', song('q1', 'Quartet un', 'quartet un', { key: 'C' })],
      ['q2', song('q2', 'Quartet deux', 'quartet deux')],
      ['q3', song('q3', 'Quartet trois', 'trois du quartet')],
      ['q4', { ref: { s: 'officiel', id: 'o1__officiel' } }]
    ];
    for (const [id, o] of Q) await setDoc(doc(f, 'groups/quartet/songs', id), rec(o, OFF_U, 'rd@test.fr', T0 - 3000));
    await setDoc(doc(f, 'groups/quartet/songs/q5__quartet'), { ...rec(song('q5__quartet', 'Quartet cinq', 'cinq', { up: { s: 'officiel', id: 'o4__officiel', u: OFF_U } }), OFF_U, 'rd@test.fr', T0 - 3000) });
    const qe = [...Q, ['q5__quartet', song('q5__quartet', 'Quartet cinq', 'cinq', { up: { s: 'officiel', id: 'o4__officiel', u: OFF_U } })]].map(([id, o]) => [id, OFF_U, JSON.stringify(o), 'rd@test.fr']);
    await setDoc(doc(f, 'groups/quartet/packs/s0'), { v: 1, k: 's', i: 0, of: 1, b: 'q1', n: qe.length, w: ts(T0 - 2000), su: ts(T0), by: 'rd@test.fr', c: 'json', j: JSON.stringify({ v: 1, e: qe }) });
    await setDoc(doc(f, 'groups/quartet/packs/l0'), { v: 1, k: 'l', i: 0, of: 1, b: 'q1', n: 0, w: ts(T0 - 2000), su: ts(T0), by: 'rd@test.fr', c: 'json', j: JSON.stringify({ v: 1, e: [] }) });
    // Edith : profil, documents, paquets
    await setDoc(doc(f, 'users/u_ed'), { name: 'Edith', email: ED, sync: true, u: Date.now() - 3600000 });
    const pe = [];
    for (const x of E) {
      await setDoc(doc(f, 'users/u_ed/songs', x.id), rec(x.o, x.u, ED, T0 - 20000));
      pe.push([x.id, x.u, JSON.stringify(x.o), ED]);
    }
    for (const id of DEAD) {
      await setDoc(doc(f, 'users/u_ed/songs', id), { j: '', u: T0 - 9000, d: true, p: 0, by: ED, su: ts(T0 - 20000) });
      pe.push([id, T0 - 9000, 0, ED]);
    }
    await setDoc(doc(f, 'users/u_ed/packs/s0'), { v: 1, k: 's', i: 0, of: 1, b: 'b1', n: pe.length, w: ts(T0 - 10000), su: ts(T0), by: ED, c: 'json', j: JSON.stringify({ v: 1, e: pe }) });
    const LS = [
      ['l1', { id: 'l1', name: 'Concert', songIds: ['e3', 'o6', 'q1', 'zz'], lab: { zz: 'Chanson disparue' }, created: 1, updated: 2 }],
      ['l2', { id: 'l2', name: 'Répète', songIds: ['e4'], created: 1, updated: 2 }]
    ];
    const le = [];
    for (const [id, o] of LS) {
      await setDoc(doc(f, 'users/u_ed/lists', id), rec(o, T0 - 8000, ED, T0 - 20000));
      le.push([id, T0 - 8000, JSON.stringify(o), ED]);
    }
    await setDoc(doc(f, 'users/u_ed/packs/l0'), { v: 1, k: 'l', i: 0, of: 1, b: 'b1', n: le.length, w: ts(T0 - 10000), su: ts(T0), by: ED, c: 'json', j: JSON.stringify({ v: 1, e: le }) });
    // 10 chansons changées depuis les paquets (dates serveur toutes différentes)
    for (let i = 0; i < CHG.length; i++) {
      const x = E.find(y => y.id === CHG[i]);
      await setDoc(doc(f, 'users/u_ed/songs', x.id), rec({ ...x.o, title: x.o.title + ' (changée)' }, T0 + 1000 * (i + 1), ED, T0 + 1000 * (i + 1)));
    }
    // Lucie : synchro activée aujourd'hui, pas de paquets (30 chansons)
    await setDoc(doc(f, 'users/u_lu'), { name: 'Lucie', email: 'lu@test.fr', sync: true, u: Date.now() });
    for (let i = 0; i < 30; i++) await setDoc(doc(f, 'users/u_lu/songs', 'l' + i), rec(song('l' + i, 'Lucie ' + i, 'lucie ' + i), T0 + i, 'lu@test.fr', T0 + i));
    // Noé : accès retiré après avoir sauvegardé 2 chansons
    await setDoc(doc(f, 'users/u_no'), { name: 'Noé', email: 'refus@test.fr', sync: true, u: T0 });
    for (let i = 0; i < 2; i++) await setDoc(doc(f, 'users/u_no/songs', 'n' + i), rec(song('n' + i, 'Noé ' + i, 'noé ' + i), T0 + i, 'refus@test.fr', T0 + i));
    // Rémi : sauvegarde en ligne désactivée
    await setDoc(doc(f, 'users/u_rd'), { name: 'Rémi', email: 'rd@test.fr', sync: false, u: Date.now() - 86400000 });
  });

  const b = await chromium.launch();
  const MX = await device(b, 'MX', 'tel');
  ok((await signIn(MX, 'max')) === 'ok', 'super admin connecté');
  ok(await waitFor(MX, () => S.songs.has('o1__officiel') && S.songs.has('c1') && CL.ready.officiel && CL.ready.officiel.s, null, 20000), 'Officiel et Chorale sur l’appareil');
  ok(await waitFor(MX, () => propList('officiel').length === 1, null, 10000), 'proposition au catalogue reçue');
  const before = await MX.evaluate(() => ({ n: S.songs.size, ids: [...S.songs.keys()].sort().join(',') }));
  ok(await enter(MX), 'mode administration, Utilisateurs');

  // ---------- ouverture : paquets + récents (+ Quartet une fois) ----------
  let r0 = await reads(MX);
  await MX.click('#v-adm button.admw[data-uid=u_ed]');
  ok(await waitFor(MX, () => ADM.lib && ADM.lib.st === 'ok'), 'compte d’Edith ouvert dans une page');
  let r1 = await reads(MX);
  // profil 1 + paquets 2 + chansons récentes 10 + listes récentes 1 (vide) + Quartet (document 1, paquets 2, récents 1)
  ok(r1 - r0 === 1 + 2 + 10 + 1 + 4, `lectures à l’ouverture : ${r1 - r0} (attendu 18)`);
  const L1 = await MX.evaluate(() => ({
    n: ADM.lib.songs.length,
    refs: ADM.lib.refs.length,
    gone: ADM.lib.gone,
    lists: ADM.lib.lists.length,
    seg: $('#admlseg').textContent,
    bar: $('#admb').textContent,
    head: $('#admlh').textContent,
    tail: $('#v-adm .admtail') && $('#v-adm .admtail').textContent,
    chg: ADM.lib.songs.filter(x => / \(changée\)$/.test(x.s.title)).length,
    first: [...document.querySelectorAll('#v-adm .spres .t1')].slice(0, 10).map(e => [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim()),
    notIn: !S.songs.has('e1') && !S.songs.has('o1__me'),
    noFav: !$('#v-adm .spres [data-a=favrow]'),
    noSpace: !$('#v-adm .spspace').innerHTML.trim()
  }));
  ok(L1.n === 271 && L1.refs === 12 && L1.gone === 17 && L1.lists === 2, `271 chansons propres, 12 liées comptées, 17 supprimées, 2 listes (${L1.n}, ${L1.refs}, ${L1.gone}, ${L1.lists})`);
  ok(/Chansons \(271\)/.test(L1.seg) && /Listes \(2\)/.test(L1.seg), 'sous-onglets : ' + L1.seg);
  ok(/Utilisateurs/.test(L1.bar), 'retour « ‹ Utilisateurs » dans le bandeau');
  ok(/Edith/.test(L1.head) && /ed@test\.fr/.test(L1.head) && /Compte accepté · Sauvegarde en ligne activée · mis à jour/.test(L1.head), 'en-tête compact : ' + L1.head.slice(0, 120));
  ok(/\+ 12 chansons liées \(Officiel, Chorale\), sans contenu propre/.test(L1.tail || '') && /17 chansons supprimées/.test(L1.tail || ''), 'bas de liste : ' + L1.tail);
  ok(L1.chg === 10, 'les 10 chansons changées depuis les paquets sont à jour');
  ok(L1.first.every(t => / \(changée\)$/.test(t)), 'tri par défaut : modifiées récemment d’abord');
  ok(L1.notIn && L1.noFav && L1.noSpace, 'rien dans S.songs, pas d’étoile ni de sélecteur d’espace');

  // ---------- pastilles ----------
  const B = await MX.evaluate(() => {
    const o = {};
    for (const x of ADM.lib.songs) o[x.id] = x.s._ab;
    return o;
  });
  const has = (id, k, v) => !!B[id] && (v === undefined ? !!B[id][k] : JSON.stringify(B[id][k]) === JSON.stringify(v));
  ok(has('o1__me', 'o', 'of') && has('o1__me', 'key', ['C', 'D']) && B['o1__me'].txt === 1 && !has('o1__me', 'nw'), 'o1 : Modifiée · Officiel, Tonalité C → D, Texte 1 passage');
  ok(has('o2__me', 'nw') && !has('o2__me', 'txt') && !has('o2__me', 'key'), 'o2 : Source plus récente seulement');
  ok(has('o3__me', 'vid') && !has('o3__me', 'txt'), 'o3 : Vidéo changée');
  ok(has('o4__me', 'inf') && !has('o4__me', 'txt'), 'o4 : Infos (titre)');
  ok(has('o5__me', 'gone'), 'o5 : Source supprimée');
  ok(has('c1__me', 'o', 'gr') && has('c1__me', 'sp', 'chorale') && B['c1__me'].txt === 1, 'c1 : Modifiée · Chorale, texte');
  ok(has('q1__me', 'o', 'gr') && has('q1__me', 'key', ['C', 'E']) && !has('q2__me', 'key') && !has('q2__me', 'txt') && !has('q2__me', 'gone'), 'q1, q2 : groupe hors de l’appareil lu (tonalité changée, identique)');
  ok(has('d0', 'o', 'du') && has('e5', 'o', 'cr'), 'Dupliquée, Création');
  ok(has('e0', 'cat') && has('e1', 'prop') && !has('e2', 'cat') && !has('e2', 'prop'), 'Au catalogue (e0), Proposée (e1)');
  ok(has('e10', 'tr') && has('e10', 'ann') && !has('e14', 'tr'), 'couche perso : transposée, annotations');
  const row = await MX.evaluate(() => {
    const b = $('#v-adm .spres [data-id="o1__me"]');
    return b ? { t: b.querySelector('.adtags').textContent, po: b.querySelector('.adpo').className, x: b.querySelectorAll('.adx').length, lab: [...b.querySelectorAll('.adx')].map(e => e.getAttribute('aria-label')) } : null;
  });
  ok(row && /Modifiée · Officiel/.test(row.t) && /adpo of/.test(row.po) && row.x <= 3 && row.lab.some(l => /Tonalité changée : C → D/.test(l)), 'ligne : pastille d’origine en toutes lettres, écarts en icônes (' + (row && row.lab.join(' | ')) + ')');
  const q1n = await MX.evaluate(() => {
    const b = $('#v-adm .spres [data-id="q1__me"] .adpo');
    return b && b.textContent;
  });
  ok(q1n === 'Modifiée · Quartet', 'nom du groupe hors de l’appareil : ' + q1n);

  // ---------- filtres : nombres justes ----------
  const F = await MX.evaluate(() => {
    const P = PICKERS.admusr,
      sf = P.o.state.sf,
      out = {};
    for (const k of P.o.filters) {
      sf[k] = 1;
      out[k] = spCompute(P).rows.length;
      sf[k] = 0;
    }
    // combinaison de l'exemple du § 2.4 : Créations sans Au catalogue
    sf.aocr = 1;
    sf.accat = -1;
    out.combo = spCompute(P).rows.length;
    sf.aocr = 0;
    sf.accat = 0;
    return out;
  });
  const EXP = { aocr: 260, aoof: 5, aogr: 3, aodu: 3, aekey: 2, aevid: 1, aetxt: 2, aenw: 1, accat: 5, acprop: 1, arfav: 5, artr: 3, arann: 2, video: 44 + 1, key: 65 + 2 };
  for (const [k, n] of Object.entries(EXP)) ok(F[k] === n, `filtre ${k} : ${F[k]} (attendu ${n})`);
  ok(F.combo === 259, 'Créations sans Au catalogue : ' + F.combo);
  // panneau : groupes et nombres
  await MX.click('#v-adm .spfb');
  await MX.waitForTimeout(300);
  const pan = await MX.evaluate(() => ({
    g: [...document.querySelectorAll('#v-adm .sppanel .spl')].map(e => e.textContent),
    n: (() => {
      const t = $('#v-adm .sppanel [data-k=aoof] small');
      return t && t.textContent;
    })()
  }));
  ok(pan.g.join('|') === 'Origine|Écarts avec la source|Catalogue|Ses réglages|Contenu|Chercher dans' && pan.n === '5', 'panneau Filtres : ' + pan.g.join(' | ') + ', Modifiées d’Officiel 5');
  await shot(MX, 'telephone-filtres.png');
  await MX.click('#v-adm .sppanel [data-k=aoof]');
  await MX.click('#v-adm .sppanel [data-k=aekey]');
  await MX.waitForTimeout(300);
  const fr = await MX.evaluate(() => ({ ids: PICKERS.admusr.rows.map(x => x.s.id), pr: JSON.stringify(S.prefs.sf || {}) }));
  ok(fr.ids.join() === 'o1__me', 'Modifiées d’Officiel · Tonalité changée : ' + fr.ids.join());
  ok(!/aoof|aekey/.test(fr.pr.replace(/"(aoof|aekey)":0/g, '')), 'filtres de la page hors de S.prefs.sf');
  await MX.click('#v-adm .spfb');
  await MX.evaluate(() => {
    const P = PICKERS.admusr;
    P.o.state.sf.aoof = 0;
    P.o.state.sf.aekey = 0;
    P.update();
  });
  // recherche et tri
  await MX.fill('#admuq', 'quartet');
  await MX.waitForTimeout(300);
  ok((await MX.evaluate(() => PICKERS.admusr.rows.map(x => x.s.id).sort().join())) === 'q1__me,q2__me', 'recherche dans ses chansons');
  await MX.fill('#admuq', '');
  await MX.click('#v-adm [data-a=admsort]');
  await MX.click('#modal [data-a=admsortk][data-k=title]');
  await MX.waitForTimeout(300);
  ok((await MX.evaluate(() => { const e = $('#v-adm .spres .t1'); return [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim(); })) === 'Chorale un', 'tri par titre');
  await MX.evaluate(() => {
    ADM.sort = 'recent';
    rAdmin();
  });
  await MX.evaluate(() => window.scrollTo(0, 0));
  await shot(MX, 'telephone-liste.png');
  await MX.evaluate(() => {
    const P = PICKERS.admusr;
    P.o.state.sf.aocr = -1;
    P.update();
    window.scrollTo(0, 0);
  });
  await shot(MX, 'telephone-pastilles.png');
  await MX.evaluate(() => {
    const P = PICKERS.admusr;
    P.o.state.sf.aocr = 0;
    P.update();
    window.scrollTo(0, 0);
  });

  // ---------- chanson : vue Chanson en lecture seule (UB2, tests/ub2-lecture-seule.js) ----------
  await MX.click('#v-adm .spres [data-a=spgo][data-id="o1__me"]');
  ok(await waitFor(MX, () => S.view === 'song' && !!S.vis && /paroles modifiées/.test($('#songc').textContent)), 'toucher une chanson : vue Chanson en lecture seule');
  await MX.click('#admb [data-a=visback]');
  ok(await waitFor(MX, () => S.view === 'adm' && !S.vis && ADM.lib && ADM.lib.id === 'u_ed'), '‹ Chansons d’Edith ramène à sa page');

  // ---------- réouverture : 0 lecture ; Actualiser ≈ 2 ----------
  await MX.click('#admb [data-a=admlibback]');
  ok(await waitFor(MX, () => !ADM.lib && /Comptes acceptés/.test($('#v-adm').textContent)), '‹ Utilisateurs ramène à la liste');
  r0 = await reads(MX);
  await MX.click('#v-adm button.admw[data-uid=u_ed]');
  ok(await waitFor(MX, () => ADM.lib && ADM.lib.st === 'ok' && !!$('#v-adm .spres li')), 'compte rouvert');
  ok((await reads(MX)) - r0 === 0, 'réouverture dans la session : 0 lecture');
  r0 = await reads(MX);
  await MX.click('#v-adm [data-a=admlibre]');
  await MX.waitForTimeout(300);
  ok(await waitFor(MX, () => !ADM.lib.busy), 'Actualiser');
  ok((await reads(MX)) - r0 === 2, 'Actualiser sans changement : ' + ((await reads(MX)) - r0) + ' lectures (attendu 2)');
  await env.withSecurityRulesDisabled(async c => {
    const x = E.find(y => y.id === 'e200');
    await setDoc(doc(c.firestore(), 'users/u_ed/songs/e200'), rec({ ...x.o, title: 'Création 200 (à l’instant)' }, Date.now(), ED, Date.now() + 5000));
  });
  r0 = await reads(MX);
  await MX.click('#v-adm [data-a=admlibre]');
  await MX.waitForTimeout(300);
  await waitFor(MX, () => !ADM.lib.busy);
  ok((await reads(MX)) - r0 === 3 && (await MX.evaluate(() => { const e = $('#v-adm .spres .t1'); return [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim(); })) === 'Création 200 (à l’instant)', 'Actualiser : la chanson changée en ligne arrive en tête (' + ((await reads(MX)) - r0) + ' lectures)');

  // ---------- listes ----------
  await MX.click('#v-adm [data-a=admlsub][data-k=lists]');
  ok(await waitFor(MX, () => /Concert/.test($('#v-adm').textContent) && !!$('#v-adm [data-a=admlist]')), 'sous-onglet Listes');
  await shot(MX, 'telephone-listes.png');
  r0 = await reads(MX);
  await MX.click('#v-adm [data-a=admlist][data-id=l1]');
  ok(await waitFor(MX, () => !!$('#admlpk .spres li')), 'liste ouverte');
  const LI = await MX.evaluate(() => ({
    ids: PICKERS.admlst.rows.map(x => x.s.id),
    sub: [...document.querySelectorAll('#admlpk .spres .a1')].map(e => e.textContent),
    tags: [...document.querySelectorAll('#admlpk .spres li')].map(e => !!e.querySelector('.adtags')),
    tail: $('#admlpk .admtail') && $('#admlpk .admtail').textContent,
    bar: $('#admb').textContent
  }));
  ok(LI.ids.join() === 'e3,o6__officiel,q1__me', 'dans l’ordre : ' + LI.ids.join());
  ok(/liée à Officiel/.test(LI.sub[1]) && LI.tags.join() === 'true,false,true', 'chanson liée : « liée à Officiel », sans pastille');
  ok(/1 chanson introuvable : Chanson disparue/.test(LI.tail || ''), 'chanson introuvable signalée');
  ok(/Listes/.test(LI.bar), 'retour « ‹ Listes »');
  ok((await reads(MX)) - r0 === 0, 'liste ouverte : 0 lecture (Officiel sur l’appareil)');
  await MX.click('#admlpk [data-a=spgo][data-id="o6__officiel"]');
  ok(await waitFor(MX, () => S.vis && /liée à Officiel/.test($('#songc .vtag').textContent) && /six/.test($('#songc').textContent)), 'la chanson liée ouvre la version suivie');
  await MX.click('#admb [data-a=visback]');
  ok(await waitFor(MX, () => S.view === 'adm' && ADM.lib.list === 'l1'), 'retour à la liste ouverte');
  await MX.click('#admb [data-a=admlibback]');
  ok(await waitFor(MX, () => !ADM.lib.list && ADM.lib.sub === 'lists'), '‹ Listes');
  await MX.click('#admb [data-a=admlibback]');

  // ---------- sans paquets : lecture complète, une fois ----------
  r0 = await reads(MX);
  await MX.click('#v-adm button.admw[data-uid=u_lu]');
  ok(await waitFor(MX, () => ADM.lib && ADM.lib.id === 'u_lu' && ADM.lib.st === 'ok'), 'compte de Lucie (sans paquets)');
  ok((await reads(MX)) - r0 === 1 + 1 + 30 + 1, 'sans paquets : ' + ((await reads(MX)) - r0) + ' lectures (attendu 33)');
  ok(await MX.evaluate(() => ADM.lib.songs.length === 30 && /Lu en entier/.test($('#v-adm .admtail').textContent)), '30 chansons, lecture complète signalée');
  await MX.click('#admb [data-a=admlibback]');

  // ---------- sans sauvegarde, en attente, refusé ----------
  r0 = await reads(MX);
  await MX.click('#v-adm button.admw[data-uid=u_rd]');
  ok(await waitFor(MX, () => ADM.lib && ADM.lib.st === 'off'), 'compte de Rémi : sans sauvegarde en ligne');
  ok((await reads(MX)) - r0 === 1 && (await MX.evaluate(() => /Ses chansons ne sont pas en ligne : elles ne sont que sur son appareil\./.test($('#v-adm').textContent))), 'texte du § 2.1, 1 lecture (profil)');
  await shot(MX, 'telephone-sans-sauvegarde.png');
  await MX.click('#admb [data-a=admlibback]');
  r0 = await reads(MX);
  await MX.click('#v-adm button.admw[data-uid=u_nw]');
  ok(await waitFor(MX, () => ADM.lib && ADM.lib.st === 'wait'), 'demande de Nina : page');
  ok((await reads(MX)) - r0 === 0 && (await MX.evaluate(() => !!$('#v-adm [data-a=admok]') && !!$('#v-adm [data-a=admno]') && !$('#v-adm .spk'))), 'en attente : Accepter / Refuser, pas de liste, 0 lecture');
  await MX.click('#admb [data-a=admlibback]');
  // comptes refusés : partie repliée au départ (5.37)
  if (await MX.evaluate(() => !!document.querySelector('#v-adm .card2[data-fold="adm-no"].shut'))) await MX.click('#v-adm .card2[data-fold="adm-no"] h2');
  await MX.click('#v-adm button.admw[data-uid=u_no]');
  ok(await waitFor(MX, () => ADM.lib && ADM.lib.st === 'ok' && !!$('#v-adm [data-a=admok]') && ADM.lib.songs.length === 2 && /Compte refusé ou retiré/.test($('#admlh').textContent)), 'retiré : Accepter, et ses 2 chansons sauvegardées avant le retrait');
  await MX.click('#admb [data-a=admlibback]');

  // ---------- groupe (Q1) ----------
  await MX.click('#nav [data-k=groups]');
  ok(await waitFor(MX, () => !!$('[data-a=admgrp][data-id=quartet]')), 'Groupes');
  r0 = await reads(MX);
  await MX.click('[data-a=admgrp][data-id=quartet]');
  ok(await waitFor(MX, () => ADM.lib && ADM.lib.k === 'g' && ADM.lib.st === 'ok'), 'Quartet ouvert dans la même page');
  const G = await MX.evaluate(() => ({
    ids: ADM.lib.songs.map(x => x.id).sort().join(),
    o: Object.fromEntries(ADM.lib.songs.map(x => [x.id, x.s._ab.o])),
    po: $('#v-adm .spres [data-id=q3] .adpo') && $('#v-adm .spres [data-id=q3] .adpo').textContent,
    head: $('#admlh').textContent,
    det: !!$('#admlh details [data-a=admsup]'),
    bar: $('#admb').textContent,
    filters: PICKERS.admusr.o.filters.includes('arfav'),
    tail: $('#v-adm .admtail') && $('#v-adm .admtail').textContent
  }));
  ok(G.ids === 'q1,q2,q3,q5__quartet' && G.o.q5__quartet === 'of' && G.po === 'Création du groupe', 'chansons du groupe : Création du groupe, Modifiée · Officiel, liée non montrée');
  ok(/Propriétaire : rd@test\.fr · 1 membre/.test(G.head) && G.det && /Groupes/.test(G.bar), 'en-tête du groupe, Membres et secours, ‹ Groupes');
  ok(!G.filters && !/chanson liée/.test(G.tail || ''), 'pas de « Ses réglages » pour un groupe ; ancien renvoi de groupe pas compté (5.24)');
  ok((await reads(MX)) - r0 <= 4, 'groupe déjà lu comme source : ' + ((await reads(MX)) - r0) + ' lectures');
  await MX.click('#admb [data-a=admlibback]');

  // ---------- hors ligne ----------
  await MX.click('#nav [data-k=users]');
  await MX.click('#v-adm button.admw[data-uid=u_ed]');
  await MX.context().setOffline(true);
  ok(await waitFor(MX, () => /Disponible en ligne seulement/.test($('#v-adm').textContent)), 'hors ligne : « Disponible en ligne seulement »');
  await MX.context().setOffline(false);
  const back = await waitFor(MX, () => !!$('#admlseg') && /Concert/.test($('#v-adm').textContent));
  if (!back) console.log(await MX.evaluate(() => navigator.onLine + ' ' + S.view + ' ' + ADM.sec + ' ' + !!ADM.lib + ' ' + $('#admupk').outerHTML.slice(0, 600)));
  ok(back, 'en ligne : la page revient (mémoire)');
  MX.errs = MX.errs.filter(e => !/ERR_INTERNET_DISCONNECTED/.test(e));

  // ---------- rien n'a changé dans la bibliothèque de Max ; Quitter oublie ----------
  const after = await MX.evaluate(() => ({ n: S.songs.size, ids: [...S.songs.keys()].sort().join(',') }));
  ok(after.ids === before.ids, 'S.songs inchangé (' + after.n + ')');
  const idb = await MX.evaluate(async () => (await DB.all('songs')).some(s => ['e1', 'o1__me', 'q1__me'].includes(s.id)));
  ok(!idb, 'rien dans IndexedDB');
  await MX.click('#admb [data-a=admquit]');
  ok(await MX.evaluate(() => !ADM.libs.size && !Object.keys(ADM.src).length), 'Quitter oublie les chansons lues');

  /* ---------- captures : tablette sombre, ordinateur clair ---------- */
  for (const [vp, nm, sc] of [
    ['tab', 'tablette', 'dark'],
    ['pc', 'ordinateur', 'light']
  ]) {
    const D = await device(b, nm, vp, sc);
    ok((await signIn(D, 'max')) === 'ok', 'Max connecté (' + nm + ')');
    await waitFor(D, () => S.songs.has('o1__officiel') && S.songs.has('c1') && propList('officiel').length === 1, null, 20000);
    await enter(D);
    await D.click('#v-adm button.admw[data-uid=u_ed]');
    await waitFor(D, () => ADM.lib && ADM.lib.st === 'ok' && !!$('#v-adm .spres li'));
    await shot(D, nm + '-liste.png');
    await D.evaluate(() => {
    const P = PICKERS.admusr;
    P.o.state.sf.aocr = -1;
    P.update();
    window.scrollTo(0, 0);
    });
    await shot(D, nm + '-pastilles.png');
    await D.evaluate(() => {
    const P = PICKERS.admusr;
    P.o.state.sf.aocr = 0;
    P.update();
    window.scrollTo(0, 0);
    });
    await D.click('#v-adm .spfb');
    await D.waitForTimeout(300);
    await shot(D, nm + '-filtres.png');
    await D.click('#v-adm .spfb');
    await D.click('#v-adm [data-a=admlsub][data-k=lists]');
    await D.waitForTimeout(300);
    await shot(D, nm + '-listes.png');
    await D.click('#admb [data-a=admlibback]');
    await D.click('#v-adm button.admw[data-uid=u_rd]');
    await waitFor(D, () => ADM.lib && ADM.lib.st === 'off');
    await shot(D, nm + '-sans-sauvegarde.png');
    if (D.errs.length) console.log(D.errs.join('\n'));
    ok(!D.errs.length, nm + ' : aucune erreur');
  }
  // téléphone, barre de recherche en bas
  await MX.evaluate(() => {
    S.prefs.sbar = 'bottom';
    applySbar();
  });
  await enter(MX);
  await MX.click('#v-adm button.admw[data-uid=u_ed]');
  await waitFor(MX, () => ADM.lib && ADM.lib.st === 'ok' && !!$('#v-adm .spres li'), null, 30000);
  const bot = await MX.evaluate(() => {
    const r = $('#v-adm .spbar').getBoundingClientRect();
    return r.bottom > innerHeight - 120 && !!$('#v-adm .spbar #admlseg');
  });
  ok(bot, 'barre en bas : champ et sous-onglets en bas');
  await shot(MX, 'telephone-liste-barre-en-bas.png');
  if (MX.errs.length) console.log(MX.errs.join('\n'));
  ok(!MX.errs.length, 'téléphone : aucune erreur');
  await b.close();
  await env.cleanup();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
