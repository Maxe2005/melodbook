/* CO1 (specs 5.0, § 7.3 et 10.1) avec les vraies règles, trois comptes (Max, super admin ; Edith, Lectrice de Chorale
   et propriétaire de Quartet ; Lucie, sans groupe) : le catalogue est synchronisé comme un groupe pour tout compte
   accepté (lecture seule ; écriture refusée par les règles), propositions au catalogue depuis une adaptation perso
   d'une chanson officielle (acceptée en entier : l'adaptation redevient suivie), une chanson perso originale (Ajouter
   au catalogue : fam__officiel, créatrice Edith, sa chanson perso devient un renvoi), une chanson d'un groupe dont
   on est admin (refusée par les règles depuis un groupe où l'on est Lecteur ; acceptée : « Remplacer… » chez l'admin,
   renvoi du groupe vers l'officiel), refus avec message, journal « cat-ok », accès retiré (le catalogue quitte
   l'appareil, la chanson officielle suivie devient une adaptation perso). Mêmes prérequis que tests/ad3-propositions.js.
   Captures dans CAP (/tmp/co1). */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, updateDoc, collection, getDocs, deleteDoc } = require('firebase/firestore');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/co1';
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


const U0 = Date.UTC(2026, 11, 1, 18);
const lines = (...t) => [
  { id: 'p1', name: 'Couplet', type: 'couplet', lines: t.map((x, i) => ({ id: 'l' + (i + 1), k: 'l', text: x, ch: [] })) }
];
const text = (page, id) =>
  page.evaluate(id => {
    const s = S.songs.get(id);
    return s ? s.parts[0].lines.map(l => l.text).join('|') : null;
  }, id);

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
  const sdoc = (id, title, t, by = 'max@test.fr') => ({
    j: JSON.stringify({ id, title, artist: 'Artiste', parts: lines(...t), fam: id.split('__')[0] }),
    u: U0,
    d: false,
    p: 0,
    by,
    su: new Date()
  });
  await env.withSecurityRulesDisabled(async c => {
    const f = c.firestore();
    for (const k of Object.keys(USERS)) await setDoc(doc(f, 'access', USERS[k].uid), { ok: true, email: USERS[k].email, u: 1 });
    await setDoc(doc(f, 'groups/grpa'), {
      name: 'Chorale', owner: 'max@test.fr', m: { 'max@test.fr': 'a', 'ed@test.fr': 'r' }, emails: ['max@test.fr', 'ed@test.fr'], u: 1
    });
    await setDoc(doc(f, 'groups/grpb'), { name: 'Quartet', owner: 'ed@test.fr', m: { 'ed@test.fr': 'a' }, emails: ['ed@test.fr'], u: 1 });
    await setDoc(doc(f, 'groups/officiel/songs/o1'), sdoc('o1', 'Officielle un', ['o un a', 'o un b', 'o un c']));
    await setDoc(doc(f, 'groups/officiel/songs/o2'), sdoc('o2', 'Officielle deux', ['o deux a', 'o deux b']));
    await setDoc(doc(f, 'groups/grpa/songs/c1'), sdoc('c1', 'Chorale un', ['c un a', 'c un b']));
    await setDoc(doc(f, 'groups/grpb/songs/q1'), sdoc('q1', 'Quartet un', ['q un a', 'q un b'], 'ed@test.fr'));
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
    return r && !r.d ? JSON.parse(r.j).parts[0].lines.map(l => l.text).join('|') : null;
  };
  // ---------- règles ----------
  const edc = env.authenticatedContext('u_ed', { email: 'ed@test.fr', email_verified: true }).firestore();
  const can = async p => p.then(() => true, () => false);
  ok(!(await can(setDoc(doc(edc, 'groups/officiel/songs/x1'), sdoc('x1', 'X', ['x'], 'ed@test.fr')))), 'règles : un Lecteur n’écrit pas dans le catalogue');
  const pj = { j: '{}', fam: 'c1', by: 'ed@test.fr', u: 1 };
  ok(!(await can(setDoc(doc(edc, 'groups/officiel/props/c1~u_ed'), { ...pj, s: 'grpa' }))), 'règles : pas de proposition au catalogue depuis un groupe où l’on est Lecteur');
  ok(await can(setDoc(doc(edc, 'groups/officiel/props/q1~u_ed'), { ...pj, fam: 'q1', s: 'grpb' })), 'règles : proposition au catalogue depuis un groupe dont on est admin');
  ok(await can(setDoc(doc(edc, 'groups/officiel/props/z1~u_ed'), { ...pj, fam: 'z1', s: 'me' })), 'règles : proposition au catalogue depuis Perso');
  await env.withSecurityRulesDisabled(async c => {
    for (const id of ['q1~u_ed', 'z1~u_ed']) await deleteDoc(doc(c.firestore(), 'groups/officiel/props/' + id));
  });

  const b = await chromium.launch();
  const all = [];
  const T = await device(b, 'tel');
  const P = await device(b, 'pc', 'pc');
  const L = await device(b, 'tab', 'tab');
  all.push(T, P, L);
  ok((await signIn(T, 'ed')) === 'ok', 'Edith connectée (téléphone)');
  ok((await signIn(P, 'max')) === 'ok', 'Max connecté (ordinateur)');
  ok((await signIn(L, 'lu')) === 'ok', 'Lucie connectée (tablette)');
  ok(await waitFor(T, () => ['o1', 'o2', 'c1', 'q1'].every(id => S.songs.has(id)), null, 20000), 'Edith : catalogue et groupes reçus');
  ok(await waitFor(L, () => ['o1', 'o2'].every(id => S.songs.has(id)), null, 20000), 'Lucie, sans groupe : le catalogue est reçu');
  ok(await waitFor(P, () => ['o1', 'o2', 'c1'].every(id => S.songs.has(id)), null, 20000), 'Max : catalogue reçu');
  ok(
    await L.evaluate(() => LIBS.includes('officiel') && spRole('officiel') === 'r' && S.songs.get('o1').sp === 'officiel' && !gpList().includes('officiel')),
    'catalogue : bibliothèque « officiel », Lecteur, pas dans la liste des groupes'
  );
  ok(await P.evaluate(() => spRole('officiel') === 'a' && wSpaces().includes('officiel')), 'super admin : administrateur du catalogue, cible d’enregistrement');
  await L.evaluate(() => show('search'));
  await L.waitForTimeout(500);
  ok(await L.evaluate(() => [...document.querySelectorAll('.spspace button')].some(b => /Officiel/.test(b.textContent))), 'sélecteur d’espace : Officiel');
  await shot(L, 'tablette-catalogue-recherche.png');
  // le Lecteur ne peut rien changer : une écriture interdite est reprise
  await L.evaluate(async () => {
    S.prefs.spc = 'officiel';
    openSong('o1');
  });
  ok(await L.evaluate(() => saveTgt(S.songs.get('o1'), false).sp === 'me'), 'Lecteur : enregistrer une chanson officielle va dans Perso');

  // ---------- proposition depuis une adaptation perso, acceptée en entier ----------
  await T.evaluate(async U => {
    const s = normalizeSong({ ...clone(strip(S.songs.get('o1'))), id: 'o1__me', fam: 'o1', sp: 'me', up: { s: 'officiel', id: 'o1', u: U } });
    s.parts[0].lines[0].text = 'o un a corrigé';
    await saveSong(s);
    S.prefs.spc = 'me';
    openSong('o1__me');
  }, U0);
  await T.waitForTimeout(400);
  await T.click('.vtagb');
  await T.waitForTimeout(300);
  ok(await T.evaluate(() => !!document.querySelector('#modal [data-a="catprop"]')), 'menu des versions : « Proposer au catalogue »');
  await shot(T, 'telephone-menu-proposer-catalogue.png');
  await T.click('#modal [data-a="catprop"]');
  await T.waitForTimeout(300);
  ok(/Proposer au catalogue/.test(await T.textContent('#modal')), 'fenêtre « Proposer au catalogue »');
  await T.fill('#prmsg', 'Faute dans le premier vers');
  await shot(T, 'telephone-proposer-catalogue.png');
  await T.click('#modal [data-a="propsend"]');
  await T.waitForTimeout(1200);
  let props = await docs('groups/officiel/props');
  ok(props.length === 1 && props[0].pid === 'o1~u_ed' && props[0].s === 'me' && props[0].id === 'o1', 'proposition écrite (o1~u_ed, s = me, id = o1)');

  // ---------- nouvelle chanson perso ----------
  await T.evaluate(async () => {
    const s = normalizeSong({ id: 'n1', title: 'Nouvelle perso', artist: 'Edith', parts: [{ id: 'p1', name: 'Couplet', type: 'couplet', lines: [{ id: 'l1', k: 'l', text: 'n un a', ch: [] }] }] });
    s.fav = true;
    await saveSong(s);
    openSong('n1');
  });
  await T.waitForTimeout(300);
  await T.click('.vtagb');
  await T.waitForTimeout(300);
  await T.click('#modal [data-a="catprop"]');
  await T.waitForTimeout(300);
  ok(/l’ajouter au catalogue/.test(await T.textContent('#modal')), 'nouvelle chanson : la fenêtre dit qu’elle sera ajoutée');
  await T.click('#modal [data-a="propsend"]');
  await T.waitForTimeout(1000);

  // ---------- chanson d'un groupe dont Edith est admin ----------
  await T.evaluate(() => {
    S.prefs.spc = 'grpb';
    openSong('q1');
  });
  await T.waitForTimeout(300);
  await T.click('.vtagb');
  await T.waitForTimeout(300);
  ok(await T.evaluate(() => !!document.querySelector('#modal [data-a="catprop"]')), 'chanson de Quartet (admin) : « Proposer au catalogue »');
  await T.click('#modal [data-a="catprop"]');
  await T.waitForTimeout(300);
  await T.click('#modal [data-a="propsend"]');
  await T.waitForTimeout(1000);
  ok(await T.evaluate(() => { S.prefs.spc = 'grpa'; return !propCatOf(S.songs.get('c1')); }), 'chanson de Chorale (Lectrice) : pas de proposition au catalogue');
  props = await docs('groups/officiel/props');
  ok(props.length === 3 && props.some(p => p.pid === 'n1~u_ed' && !('id' in p)) && props.some(p => p.pid === 'q1~u_ed' && p.s === 'grpb'), 'trois propositions (nouvelle sans id, groupe avec s)');
  ok(await P.evaluate(() => !propCatOf(S.songs.get('o1'))), 'super admin : pas de « Proposer au catalogue »');

  // ---------- examen par Max ----------
  ok(await waitFor(P, () => propList('officiel').length === 3, null, 10000), 'Max voit les trois propositions');
  await P.evaluate(() => show('search'));
  await P.waitForTimeout(500);
  await P.click('#shbell');
  ok(/3 propositions à examiner pour le catalogue/.test(await P.textContent('#modal .ibpop')), 'cloche : « 3 propositions à examiner pour le catalogue »');
  await P.click('#modal [data-a="propgo"]');
  // CO2b : le bandeau mène à Plus › Administration › Catalogue
  ok(
    await waitFor(P, () => $$('[data-a=propopen]').length === 3),
    'Administration › Catalogue : les trois propositions'
  );
  await shot(P, 'ordinateur-propositions-catalogue.png');
  await P.click('[data-a=propopen][data-p="o1~u_ed"]');
  await P.waitForTimeout(400);
  ok(/Faute dans le premier vers/.test(await P.textContent('#modal')), 'examen : le message');
  // PR 124 : voir les différences passe devant la proposition, le retour la rouvre au premier appui
  await P.click('#modal [data-a="propdiff"]');
  await P.waitForTimeout(500);
  ok(
    await P.evaluate(() => $('#modal').hidden && !$('#v-cmp').hidden && !!document.querySelector('#v-cmp .dfpane') && S.cmp),
    'super admin : les différences sont seules à l’écran, la proposition est derrière'
  );
  await shot(P, 'ordinateur-catalogue-differences.png');
  await P.click('#v-cmp .cmpback, #v-cmp [data-a="cmpback"]');
  await P.waitForTimeout(400);
  ok(
    await P.evaluate(() => !$('#modal').hidden && !S.cmp && !!document.querySelector('#modal [data-a="propall"]')),
    'super admin : un appui sur Retour rouvre la proposition'
  );
  await P.click('#modal [data-a="propall"]');
  await P.waitForTimeout(800);
  await settle(P);
  ok((await onlineText('groups/officiel/songs/o1')) === 'o un a corrigé|o un b|o un c', 'Tout accepter : l’officielle prend le contenu proposé');
  ok(JSON.parse((await raw('groups/officiel/songs/o1')).j).ctb.some(c => c.n === 'Edith' && c.k === 'propose'), 'Edith contributrice (propose)');
  ok(await waitFor(T, () => !S.songs.has('o1__me') && IB.N && IB.N.some(x => x.k === 'prop-ok' && x.g === 'officiel'), null, 15000), 'Edith : acceptée, son adaptation redevient suivie (D7)');
  ok(/acceptée dans le catalogue officiel/.test(await T.evaluate(() => IB.N.map(x => x.txt).join(' '))), 'notification : « acceptée dans le catalogue officiel »');

  await P.evaluate(() => catListOpen());
  await waitFor(P, () => !!$('[data-a=propopen][data-p="n1~u_ed"]'));
  await P.click('[data-a=propopen][data-p="n1~u_ed"]');
  await P.waitForTimeout(400);
  ok(/Nouvelle chanson pour le catalogue/.test(await P.textContent('#modal')) && /n un a/.test(await P.textContent('#modal .catprev')), 'nouvelle chanson : aperçu, Ajouter au catalogue');
  await shot(P, 'ordinateur-nouvelle-chanson.png');
  await P.click('#modal [data-a="catnew"]');
  await P.waitForTimeout(800);
  await settle(P);
  const n1 = await raw('groups/officiel/songs/n1__officiel');
  ok(!!n1 && JSON.parse(n1.j).fam === 'n1' && JSON.parse(n1.j).ctb.some(c => c.n === 'Edith' && c.k === 'cree'), 'Ajouter : n1__officiel, même famille, Edith créatrice');
  ok(await waitFor(T, () => !S.songs.has('n1') && S.songs.has('n1__officiel') && S.refs.has('me/n1'), null, 20000), 'Edith : sa chanson perso devient un renvoi vers l’officielle');
  ok(await T.evaluate(() => famVersion('n1', 'me').s.id === 'n1__officiel' && !!(S.perso.get('n1') || {}).fav), 'Perso montre l’officielle ; la couche perso (favori) reste');
  await settle(T);
  const r1 = await raw('users/u_ed/songs/n1');
  ok(!!r1 && /n1__officiel/.test(JSON.stringify(r1)), 'en ligne : users/…/songs/n1 est un renvoi');

  await P.evaluate(() => propOpen('officiel', 'q1~u_ed'));
  await P.waitForTimeout(400);
  await P.click('#modal [data-a="catnew"]');
  await P.waitForTimeout(800);
  await settle(P);
  ok(!!(await raw('groups/officiel/songs/q1__officiel')), 'chanson de Quartet ajoutée au catalogue');
  ok(await waitFor(T, () => IB.N && IB.N.some(x => x.k === 'cat-grp' && x.g === 'grpb' && x.sid === 'q1__officiel'), null, 15000), 'Edith (admin de Quartet) : notification avec le groupe');
  ok(await waitFor(T, () => S.songs.has('q1__officiel'), null, 15000), 'l’officielle est arrivée chez Edith');
  ok(await T.evaluate(() => S.songs.has('q1')), 'rien n’est fait sans l’admin : la version de Quartet reste');
  await T.evaluate(() => show('search'));
  await T.waitForTimeout(500);
  await T.click('#shbell');
  await T.waitForTimeout(300);
  ok(await T.evaluate(() => !!document.querySelector('#modal [data-a="catrepl"]')), 'cloche : « Retirer… »');
  await shot(T, 'telephone-remplacer-bandeau.png');
  await T.click('#modal [data-a="catrepl"]');
  await T.waitForTimeout(300);
  ok(/Retirer la version de Quartet \? Ses listes montreront la version officielle \(identique\)/.test(await T.textContent('#modal')), 'question « Retirer la version de Quartet ? Ses listes montreront la version officielle (identique) »');
  await shot(T, 'telephone-remplacer.png');
  await T.evaluate(() => saveList({ id: 'lqq', name: 'Liste Quartet', sp: 'grpb', songIds: ['q1'], lab: {}, created: 1 }));
  ok(await T.evaluate(() => listSong(S.lists.get('lqq'), 'q1').id === 'q1'), 'avant : la liste de Quartet montre la version du groupe');
  await T.click('#modal [data-a="mok"]');
  await T.waitForTimeout(600);
  ok(await T.evaluate(() => !S.songs.has('q1') && !S.refs.has('grpb/q1') && famVersion('q1', 'grpb').s.id === 'q1__officiel'), 'version de Quartet retirée, sans renvoi : Quartet montre l’officielle');
  await settle(T);
  const rq = await raw('groups/grpb/songs/q1');
  ok(!!rq && rq.d === true, 'en ligne : groups/grpb/songs/q1 est supprimée');
  await T.evaluate(() => {
    S.curList = 'lqq';
    show('list');
  });
  await T.waitForTimeout(400);
  ok(
    await T.evaluate(() => listSong(S.lists.get('lqq'), 'q1').id === 'q1__officiel' && !document.querySelector('#v-list .lrow.gone') && document.querySelectorAll('#v-list .lrow').length === 1),
    'après : la liste de Quartet montre la version officielle, sans entrée indisponible'
  );
  await T.click('#v-list [data-a="lopen"]');
  await T.waitForTimeout(500);
  ok(await T.evaluate(() => S.view === 'song' && S.cur === 'q1__officiel'), 'depuis la liste, la chanson ouverte est l’officielle');
  await shot(T, 'telephone-liste-apres-retrait.png');

  // ---------- refus ----------
  await L.evaluate(async () => {
    const s = normalizeSong({ id: 'n2', title: 'Chanson de Lucie', artist: 'Lucie', parts: [{ id: 'p1', name: 'Couplet', type: 'couplet', lines: [{ id: 'l1', k: 'l', text: 'l un', ch: [] }] }] });
    await saveSong(s);
    S.prefs.spc = 'me';
    openSong('n2');
    catPropFromSong();
  });
  await L.waitForTimeout(300);
  await L.click('#modal [data-a="propsend"]');
  ok(await waitFor(P, () => propList('officiel').some(p => p.pid === 'n2~u_lu'), null, 10000), 'Max reçoit la proposition de Lucie');
  await P.evaluate(() => propNo('officiel', 'n2~u_lu'));
  await P.waitForTimeout(200);
  await P.fill('#prno', 'Déjà dans un autre recueil');
  await P.click('#modal [data-a="propnook"]');
  ok(await waitFor(L, () => IB.N && IB.N.some(x => x.k === 'prop-non' && /Déjà dans un autre recueil/.test(x.txt)), null, 15000), 'Lucie : refus avec le message');
  ok(await L.evaluate(() => S.songs.has('n2')), 'sa chanson perso reste');
  ok((await docs('groups/officiel/props')).length === 0, 'plus de proposition en attente');
  const logs = await docs('log');
  ok(logs.filter(x => x.k === 'cat-ok').length === 3, 'journal : trois acceptations « cat-ok »');

  // ---------- accès retiré ----------
  await L.evaluate(() => {
    refSet('me', 'o2', { s: 'officiel', id: 'o2' });
    S.prefs.spc = 'me';
  });
  await env.withSecurityRulesDisabled(async c => {
    await setDoc(doc(c.firestore(), 'access', 'u_lu'), { ok: false, email: 'lu@test.fr', u: 2 });
  });
  ok(await waitFor(L, () => CL.acc === 'no' && !S.songs.has('o1') && !LIBS.includes('officiel'), null, 15000), 'accès retiré : le catalogue quitte l’appareil');
  ok(await L.evaluate(() => S.songs.has('o2__me') && S.songs.has('n2')), 'la chanson officielle suivie devient une adaptation perso ; le perso reste');

  // ---------- autres tailles ----------
  await P.setViewportSize({ width: 390, height: 844 });
  await P.evaluate(() => catListOpen());
  await P.waitForTimeout(300);
  await shot(P, 'telephone-propositions-catalogue-vide.png');

  for (const p of all)
    for (const e of p.errs) if (!/Failed to load resource|ERR_|firestore|Firestore/.test(e)) ok(false, 'erreur : ' + e);
  await b.close();
  await env.cleanup();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
