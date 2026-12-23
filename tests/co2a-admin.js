/* CO2a (specs 5.0, § 10.3, 10.4, 4 D16) : Administration en onglets (Utilisateurs, Catalogue (CO2b), Groupes,
   Journal), comptes en détail (profil, bibliothèque synchronisée en lecture seule, historique), groupes (membres,
   contenus en lecture, secours : changer le propriétaire, supprimer), Journal (lecture par lots de 50, écritures de
   l'app : groupe créé, rôle, exclusion, transfert, groupe supprimé). Avec l'émulateur et les vraies règles :
   émulateur lancé (tests/LISEZMOI.md), dépôt servi sur le port 8765, puis
   NODE_PATH=… node tests/co2a-admin.js. Captures dans CAP (par défaut /tmp/co2a). */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, getDocs, collection } = require('firebase/firestore');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/co2a';
fs.mkdirSync(CAP, { recursive: true });
const SUPER = 'GeDNGiXphddxGP0eaERwTyDByKn2';
const PW = 'secret123';
const USERS = {
  max: { uid: SUPER, email: 'max@test.fr', name: 'Max' },
  ed: { uid: 'u_ed', email: 'ed@test.fr', name: 'Edith' },
  rd: { uid: 'u_rd', email: 'rd@test.fr', name: 'Rémi' },
  nw: { uid: 'u_nw', email: 'nouveau@test.fr', name: 'Nina' }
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
  // pas de visite guidée
  await page
    .evaluate(() => {
      S.prefs.tour = 'never';
      savePrefs && savePrefs();
    })
    .catch(() => {});
  return page;
}
const signIn = (page, k) =>
  page.evaluate(
    async ({ e, p, n }) => {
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
    { e: USERS[k].email, p: PW, n: USERS[k].name }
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
const waitFor = (page, fn, arg, ms = 10000) =>
  page.waitForFunction(fn, arg, { timeout: ms, polling: 200 }).then(
    () => true,
    () => false
  );
const ok = (c, m) => {
  console.log((c ? 'OK   ' : 'FAIL ') + m);
  if (!c) process.exitCode = 1;
};
const shot = (page, f) => page.screenshot({ path: path.join(CAP, f) });
const goMore = async (page, k) => {
  await page.evaluate(k => {
    if (k) {
      S.moreSec = k;
      show('mset');
    } else show('more');
  }, k);
  await page.waitForTimeout(400);
};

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
        body: JSON.stringify({ localId: u.uid, email: u.email, password: PW, emailVerified: true, displayName: u.name })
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
    {
      id: 'p1',
      name: 'Couplet',
      type: 'couplet',
      lines: [{ id: 'l1', k: 'l', text: t, ch: [{ i: 0, c: 'Am' }] }]
    }
  ];
  const sdoc = (id, title, t, by, sp, u = 1000, extra = {}) => ({
    j: JSON.stringify({ id, title, artist: 'Les Tests', parts: part(t), fam: id.split('__')[0], ...extra }),
    u,
    d: false,
    p: 0,
    by,
    su: new Date()
  });
  const ldoc = (id, name, ids, by) => ({
    j: JSON.stringify({ id, name, songIds: ids, created: 1, updated: 2 }),
    u: 2000,
    d: false,
    p: 0,
    by,
    su: new Date()
  });
  await env.withSecurityRulesDisabled(async c => {
    const f = c.firestore();
    for (const k of ['ed', 'rd'])
      await setDoc(doc(f, 'access', USERS[k].uid), { ok: true, email: USERS[k].email, u: 1 });
    await setDoc(doc(f, 'requests/u_nw'), { email: USERS.nw.email, name: 'Nina', prov: 'google.com', u: Date.now() });
    // Chorale : propriétaire ed (« injoignable »), rd second administrateur
    await setDoc(doc(f, 'groups/chorale'), {
      name: 'Chorale',
      owner: 'ed@test.fr',
      m: { 'ed@test.fr': 'a', 'rd@test.fr': 'a', 'lea@test.fr': 'r' },
      emails: ['ed@test.fr', 'rd@test.fr', 'lea@test.fr'],
      u: 1
    });
    await setDoc(doc(f, 'groups/chorale/songs/c1'), sdoc('c1', 'Chanson de la chorale', 'paroles de la chorale', 'ed@test.fr'));
    await setDoc(doc(f, 'groups/chorale/songs/c2'), sdoc('c2', 'Deuxième de la chorale', 'deux', 'rd@test.fr'));
    await setDoc(doc(f, 'groups/chorale/songs/c3'), { ...sdoc('c3', 'Supprimée', 'x', 'ed@test.fr'), d: true });
    await setDoc(doc(f, 'groups/chorale/lists/l1'), ldoc('l1', 'Concert de juin', ['c1', 'c2', 'o1', 'zz'], 'ed@test.fr'));
    // chanson officielle, sans renvoi dans le groupe (5.24) : la liste doit la montrer (5.68)
    await setDoc(doc(f, 'groups/officiel'), { name: 'Officiel', owner: 'ed@test.fr', m: {}, emails: [], u: 1 });
    await setDoc(doc(f, 'groups/officiel/songs/o1__officiel'), sdoc('o1__officiel', 'Officielle du concert', 'texte officiel', 'ed@test.fr'));
    await setDoc(doc(f, 'groups/chorale/songs/c1/h/100'), { j: sdoc('c1', 'Chanson de la chorale', 'ancienne version', 'ed@test.fr').j, u: 100, by: 'ed@test.fr' });
    // Quartet : à supprimer en secours (document, chansons, historique, listes, propositions)
    await setDoc(doc(f, 'groups/quartet'), {
      name: 'Quartet',
      owner: 'rd@test.fr',
      m: { 'rd@test.fr': 'a', 'ed@test.fr': 'e' },
      emails: ['rd@test.fr', 'ed@test.fr'],
      u: 1
    });
    for (let i = 0; i < 3; i++) {
      await setDoc(doc(f, 'groups/quartet/songs/q' + i), sdoc('q' + i, 'Quartet ' + i, 'q' + i, 'rd@test.fr'));
      await setDoc(doc(f, 'groups/quartet/songs/q' + i + '/h/5'), { j: sdoc('q' + i, 'Quartet ' + i, 'h', 'rd@test.fr').j, u: 5, by: 'rd@test.fr' });
    }
    await setDoc(doc(f, 'groups/quartet/lists/ql'), ldoc('ql', 'Liste Quartet', ['q0'], 'rd@test.fr'));
    await setDoc(doc(f, 'groups/quartet/props/q0~u_ed'), { j: sdoc('q0', 'Prop', 'p', 'ed@test.fr').j, fam: 'q0', id: 'q0', by: 'ed@test.fr', u: 7 });
    // un autre groupe, jamais touché
    await setDoc(doc(f, 'groups/intact'), { name: 'Intact', owner: 'rd@test.fr', m: { 'rd@test.fr': 'a' }, emails: ['rd@test.fr'], u: 1 });
    await setDoc(doc(f, 'groups/intact/songs/i1'), sdoc('i1', 'Reste là', 'i', 'rd@test.fr'));
    // bibliothèques perso synchronisées
    await setDoc(doc(f, 'users/u_ed'), { name: 'Edith', email: 'ed@test.fr', sync: true, u: Date.now() - 3600000 });
    await setDoc(doc(f, 'users/u_ed/songs/e1'), sdoc('e1', 'Chanson perso d’Edith', 'paroles perso', 'ed@test.fr', 'me', 3000));
    await setDoc(doc(f, 'users/u_ed/songs/e2'), sdoc('e2', 'Autre perso', 'deux', 'ed@test.fr', 'me', 2000));
    await setDoc(doc(f, 'users/u_ed/songs/e3'), { ...sdoc('e3', 'Suivie', 'x', 'ed@test.fr'), j: JSON.stringify({ ref: { s: 'chorale', id: 'c1' } }), u: 1500 });
    await setDoc(doc(f, 'users/u_ed/lists/el'), ldoc('el', 'Ma répète', ['e1', 'e2'], 'ed@test.fr'));
    await setDoc(doc(f, 'users/u_ed/songs/e1/h/200'), { j: sdoc('e1', 'Chanson perso d’Edith', 'première version', 'ed@test.fr').j, u: 200, by: 'ed@test.fr' });
    await setDoc(doc(f, 'users/u_ed/songs/e1/h/300'), { j: sdoc('e1', 'Chanson perso d’Edith', 'deuxième version', 'ed@test.fr').j, u: 300, by: 'ed@test.fr' });
    // un journal ancien de 120 lignes
    for (let i = 0; i < 120; i++)
      await setDoc(doc(f, 'log/old' + String(i).padStart(3, '0')), { k: 'role', g: 'chorale', by: 'ed@test.fr', n: 'Chorale', txt: 'ancien ' + i, u: 10000 + i });
  });
  const raw = async p => {
    let o = null;
    await env.withSecurityRulesDisabled(async c => {
      const d = await getDoc(doc(c.firestore(), p));
      o = d.exists() ? d.data() : null;
    });
    return o;
  };
  const rawCol = async p => {
    let o = [];
    await env.withSecurityRulesDisabled(async c => {
      o = (await getDocs(collection(c.firestore(), p))).docs.map(d => ({ id: d.id, ...d.data() }));
    });
    return o;
  };

  const b = await chromium.launch();
  const MX = await device(b, 'MX', 'pc');
  const st = await signIn(MX, 'max');
  ok(st === 'ok', 'super admin connecté');
  await goMore(MX, 'admin');
  ok(await waitFor(MX, () => typeof ADM === 'object' && ADM.st === 'ok'), 'Administration chargée');

  // ---------- onglets ----------
  const tabs = await MX.evaluate(() => [...document.querySelectorAll('#nav button')].map(x => x.textContent.trim().replace(/\s+/g, ' ')));
  ok(
    tabs.length === 5 && tabs[0].startsWith('Utilisateurs') && tabs[1] === 'Catalogue' && tabs[2] === 'Groupes' && tabs[3] === 'Journal' && tabs[4] === 'Normal',
    'cinq onglets (dont Normal, 5.67) : ' + tabs.join(' | ')
  );
  ok(await MX.evaluate(() => /Nina/.test($('#v-adm').textContent)), 'Utilisateurs : la demande de Nina est là (existant)');
  await MX.click('#nav [data-k=cat]');
  ok(await MX.evaluate(() => /Propositions/.test($('#v-adm').textContent) && !!$('#v-adm .spres')), 'Catalogue : propositions et chansons (CO2b)');
  await MX.click('#nav [data-k=users]');

  // ---------- utilisateur : profil, bibliothèque en lecture ----------
  await MX.evaluate(() => {
    const a = ADM.acc.find(x => x.uid === 'u_ed');
    ok_ = !!a;
  }).catch(() => {});
  await MX.click('[data-a=admuser][data-uid=u_ed]');
  ok(await waitFor(MX, () => ADM.lib && ADM.lib.st === 'ok'), 'compte d’Edith : bibliothèque lue');
  const ud = await MX.evaluate(() => ({
    t: $('#v-adm').textContent,
    n: ADM.lib.songs.length,
    l: ADM.lib.lists.length
  }));
  ok(/Edith/.test(ud.t) && /activée/.test(ud.t) && ud.n === 2 && ud.l === 1, 'profil (nom, sauvegarde en ligne activée), 2 chansons propres, 1 liste');
  ok(/Chanson perso d’Edith/.test(ud.t) && /1 chanson liée \(Chorale\)/.test(ud.t), 'titres lus, chanson liée comptée sans être montrée (UB1)');
  await shot(MX, 'ordinateur-utilisateur-bibliotheque.png');
  await MX.click('[data-a=spgo][data-id=e1]');
  ok(
    await waitFor(MX, () => S.view === 'song' && !!S.vis && /paroles perso/.test($('#songc').textContent)),
    'chanson ouverte en lecture seule dans la vue Chanson (UB2)'
  );
  ok(
    await MX.evaluate(async () => !S.songs.has('e1') && !(await DB.get('songs', 'e1')) && !S.tabs.some(t => t.id === 'e1') && ![...S.songs.values()].some(s => /Edith/.test(s.title))),
    'rien gardé sur l’appareil (ni S.songs, ni IndexedDB, ni onglet)'
  );
  await MX.evaluate(() => A.visvers());
  ok(await waitFor(MX, () => $$('#visvl [data-a=visver]').length === 2), 'versions en ligne : 2 versions');
  await shot(MX, 'ordinateur-utilisateur-chanson.png');
  await MX.click('#modal [data-a=visver][data-i="1"]');
  ok(await waitFor(MX, () => /première version/.test($('#songc').textContent) && /version du/.test($('#songc .vtag').textContent)), 'ancienne version ouverte en lecture seule');
  await MX.evaluate(() => A.visnow());
  ok(await MX.evaluate(() => /paroles perso/.test($('#songc').textContent)), 'retour à la version actuelle');
  await MX.click('#admb [data-a=visback]');
  await waitFor(MX, () => S.view === 'adm');
  await MX.click('[data-a=admlsub][data-k=lists]');
  await MX.click('[data-a=admlist][data-id=el]');
  ok(await waitFor(MX, () => /Chanson perso d’Edith/.test($('#admlpk').textContent) && /Autre perso/.test($('#admlpk').textContent)), 'liste ouverte : titres résolus');
  await MX.click('[data-a=admlibback]');
  ok(
    await MX.evaluate(async () => ![...S.lists.values()].some(l => l.name === 'Ma répète') && !(await DB.get('lists', 'el'))),
    'liste : rien gardé non plus'
  );
  await MX.click('[data-a=admlibback]');
  await MX.click('[data-a=admuser][data-uid=u_rd]');
  ok(await waitFor(MX, () => ADM.lib && ADM.lib.st === 'off'), 'compte de Rémi lu');
  ok(await MX.evaluate(() => /Ses chansons ne sont pas en ligne/.test($('#v-adm').textContent)), 'sans profil : pas de sauvegarde en ligne (UB1)');
  await MX.click('[data-a=admlibback]');

  // ---------- groupes ----------
  await MX.click('#nav [data-k=groups]');
  ok(await waitFor(MX, () => ADM.gl.st === 'ok'), 'groupes listés');
  const gl = await MX.evaluate(() => ADM.gl.rows.map(g => g.id).sort().join(','));
  ok(gl === 'chorale,intact,quartet', 'le super admin liste tous les groupes dont il n’est pas membre : ' + gl);
  ok(await MX.evaluate(() => !LIBS.includes('chorale')), 'il n’est pas membre (aucune bibliothèque de groupe sur l’appareil)');
  await MX.click('[data-a=admgrp][data-id=chorale]');
  ok(await waitFor(MX, () => ADM.lib && ADM.lib.st === 'ok'), 'groupe Chorale lu');
  const gd = await MX.evaluate(() => ({ t: $('#v-adm').textContent, n: ADM.lib.songs.length, l: ADM.lib.lists.length, ln: ADM.lib.lists[0] && ADM.lib.lists[0].l.name }));
  ok(gd.n === 2 && gd.l === 1 && /lea@test\.fr/.test(gd.t) && /Propriétaire/.test(gd.t) && gd.ln === 'Concert de juin', 'membres et rôles, 2 chansons (la supprimée non montrée), 1 liste');
  await MX.click('[data-a=admlsub][data-k=lists]');
  await MX.click('[data-a=admlist][data-id=l1]');
  ok(await waitFor(MX, () => /Officielle du concert/.test($('#admlpk').textContent) && /Chanson de la chorale/.test($('#admlpk').textContent)), 'liste de groupe : la chanson officielle sans renvoi est résolue (5.68)');
  ok(await MX.evaluate(() => /Officielle\b/.test($('#admlpk .adpo.of, #admlpk [class*=adpo]') ? [...$$('#admlpk .adpo')].map(e => e.textContent).join('|') : '') && ![...$$('#admlpk .adpo')].some(e => /Création du groupe/.test(e.textContent) && /Officielle du concert/.test(e.closest('li, .row, .srow') ? e.closest('li, .row, .srow').textContent : ''))), 'liste de groupe : la chanson officielle est étiquetée « Officielle » (5.69)');
  await shot(MX, 'ordinateur-liste-officielle.png');
  await MX.evaluate(() => visOpen(ADM.lib, 'o1__officiel'));
  ok(await waitFor(MX, () => S.vis && /version officielle/.test($('#songc .vtag').textContent) && !/création/.test($('#songc .vtag').textContent)), 'ouverte depuis la liste : étiquette « version officielle » (5.69)');
  await MX.click('#admb [data-a=visback]');
  await waitFor(MX, () => S.view === 'adm');
  ok(await MX.evaluate(() => ADM.lib.lists[0].miss.length === 1), 'liste de groupe : seule la chanson vraiment disparue reste signalée');
  await MX.click('[data-a=admlibback]');
  await MX.click('[data-a=admlsub][data-k=songs]');
  await MX.evaluate(() => ($('#admlh details').open = true));
  await shot(MX, 'ordinateur-groupe-secours.png');
  await MX.click('[data-a=spgo][data-id=c1]');
  ok(await waitFor(MX, () => S.vis && /paroles de la chorale/.test($('#songc').textContent)), 'chanson de groupe en lecture');
  await MX.evaluate(() => A.visvers());
  ok(await waitFor(MX, () => $$('#visvl [data-a=visver]').length === 1), 'historique de groupe lu');
  await MX.evaluate(() => closeModal());
  await MX.click('#admb [data-a=visback]');
  await waitFor(MX, () => S.view === 'adm');
  await MX.evaluate(() => ($('#admlh details').open = true));
  // secours : changer le propriétaire (ed → rd)
  await MX.click('[data-a=admown]');
  ok(
    await MX.evaluate(() => [...document.querySelectorAll('#admown option')].map(o => o.value).join() === 'rd@test.fr'),
    'Changer le propriétaire : seuls les autres administrateurs sont proposés'
  );
  await shot(MX, 'ordinateur-secours-proprietaire.png');
  await MX.click('[data-a=admown1]');
  ok(await waitFor(MX, () => ADM.gl.rows.find(g => g.id === 'chorale').owner === 'rd@test.fr'), 'propriétaire changé dans la liste');
  await MX.waitForTimeout(500);
  const g1 = await raw('groups/chorale');
  ok(g1.owner === 'rd@test.fr' && g1.m['ed@test.fr'] === 'a' && Object.keys(g1.m).length === 3, 'groupe : nouveau propriétaire, ancien resté administrateur, membres intacts');
  let lg = await rawCol('log');
  const sp = lg.find(x => x.k === 'secours-prop');
  ok(sp && sp.by === 'max@test.fr' && sp.g === 'chorale' && /ed@test\.fr → rd@test\.fr/.test(sp.txt), 'Journal : « secours-prop » écrit');

  // un compte ordinaire ne peut ni lire le journal ni écrire sous un autre nom ; le secours n'est pas ouvert aux autres
  const ED = await device(b, 'ED', 'tel');
  await signIn(ED, 'ed');
  await settle(ED);
  const edr = await ED.evaluate(async () => {
    const o = {};
    try { await CL.fs.collection('log').limit(1).get(); o.read = 'ok'; } catch (e) { o.read = e.code; }
    try { await CL.fs.collection('log').add({ k: 'x', by: 'autre@test.fr', u: 1 }); o.fake = 'ok'; } catch (e) { o.fake = e.code; }
    try { await CL.fs.collection('groups').doc('quartet').update({ del: true, u: 1 }); o.del = 'ok'; } catch (e) { o.del = e.code; }
    return o;
  });
  ok(edr.read === 'permission-denied' && edr.fake === 'permission-denied' && edr.del === 'permission-denied', 'règles : journal illisible, faux auteur refusé, suppression refusée à un non-propriétaire : ' + JSON.stringify(edr));

  // ---------- secours : supprimer le groupe ----------
  await MX.click('[data-a=admlibback]');
  await MX.click('[data-a=admgrp][data-id=quartet]');
  await waitFor(MX, () => ADM.lib && ADM.lib.st === 'ok');
  await MX.evaluate(() => ($('#admlh details').open = true));
  await MX.click('[data-a=admsup]');
  ok(await MX.evaluate(() => $('#vgdgo').disabled), 'Supprimer : confirmation par le nom, bouton désactivé');
  await MX.fill('#vgdn', 'Quar');
  ok(await MX.evaluate(() => $('#vgdgo').disabled), 'nom incomplet : toujours désactivé');
  await MX.fill('#vgdn', 'Quartet');
  ok(await MX.evaluate(() => !$('#vgdgo').disabled), 'nom exact : bouton actif');
  await shot(MX, 'ordinateur-secours-supprimer.png');
  await MX.click('#vgdgo');
  ok(await waitFor(MX, () => !VG.del.quartet && !ADM.gl.rows.some(g => g.id === 'quartet'), null, 30000), 'suppression menée à son terme');
  await MX.waitForTimeout(500);
  ok((await raw('groups/quartet')) === null, 'document du groupe effacé en dernier');
  const left = [];
  for (const c of ['songs', 'lists', 'props']) left.push((await rawCol('groups/quartet/' + c)).length);
  left.push((await rawCol('groups/quartet/songs/q0/h')).length);
  ok(left.every(n => n === 0), 'chansons, historique, listes et propositions effacés : ' + left.join(','));
  ok((await raw('groups/intact/songs/i1')) && (await raw('groups/chorale')) && (await raw('users/u_ed')), 'autres groupes et comptes intacts');
  lg = await rawCol('log');
  const ss = lg.find(x => x.k === 'secours-sup');
  ok(ss && ss.by === 'max@test.fr' && ss.g === 'quartet' && ss.n === 'Quartet', 'Journal : « secours-sup » écrit');
  ok(await MX.evaluate(() => !Object.keys(VG.del).length), 'rien de repris au démarrage');

  // ---------- l'app écrit le journal (propriétaire ed de « chorale » devenu rd : on prend un groupe à ed) ----------
  await env.withSecurityRulesDisabled(async c => {
    const f = c.firestore();
    await setDoc(doc(f, 'groups/atelier'), {
      name: 'Atelier',
      owner: 'ed@test.fr',
      m: { 'ed@test.fr': 'a', 'rd@test.fr': 'e', 'lea@test.fr': 'r' },
      emails: ['ed@test.fr', 'rd@test.fr', 'lea@test.fr'],
      u: 2
    });
    await setDoc(doc(f, 'groups/atelier/songs/a1'), sdoc('a1', 'Chanson atelier', 'atelier', 'ed@test.fr'));
  });
  await ED.evaluate(() => clAll());
  await waitFor(ED, () => LIBS.includes('atelier'));
  await settle(ED, 4000);
  const before = (await rawCol('log')).length;
  await ED.evaluate(async () => {
    A.grpnew();
    $('#gpnn').value = 'Nouvelle chorale';
    await A.grpmk();
  });
  await ED.waitForTimeout(1200);
  await ED.evaluate(async () => {
    GP.open = 'atelier';
    gpRender();
    A.gprole({ dataset: { em: 'rd@test.fr', r: 'r' } });
  });
  await ED.waitForTimeout(1200);
  await ED.evaluate(() => {
    A.grprm({ dataset: { em: 'lea@test.fr' } });
    A.mok();
  });
  await ED.waitForTimeout(1200);
  // rd doit être administrateur pour recevoir la propriété
  await ED.evaluate(() => A.gprole({ dataset: { em: 'rd@test.fr', r: 'a' } }));
  await ED.waitForTimeout(1200);
  await ED.evaluate(() => {
    gpRender();
    GP.own = 'rd@test.fr';
    A.vgown();
    A.mok();
  });
  await ED.waitForTimeout(1500);
  ok((await raw('groups/atelier')).owner === 'rd@test.fr', 'transfert de propriété effectué');
  // ed n'est plus propriétaire : on en recrée un pour la suppression
  await ED.evaluate(async () => {
    A.grpnew();
    $('#gpnn').value = 'À jeter';
    await A.grpmk();
  });
  await ED.waitForTimeout(1500);
  const jeter = await ED.evaluate(() => GP.open);
  await ED.evaluate(() => {
    A.vgdel1({ dataset: { id: GP.open } });
  });
  await ED.waitForTimeout(500);
  await ED.evaluate(() => A.vgno());
  await waitFor(ED, () => !Object.keys(VG.del).length, null, 20000);
  await ED.waitForTimeout(800);
  lg = await rawCol('log');
  const kinds = lg.filter(x => x.by === 'ed@test.fr' && x.u > Date.now() - 300000).map(x => x.k).sort();
  ok(
    ['excl', 'gcree', 'gsup', 'role', 'transf'].every(k => kinds.includes(k)),
    'l’app a écrit : ' + kinds.join(', ')
  );
  const rl = lg.find(x => x.k === 'role' && x.g === 'atelier');
  ok(rl && rl.by === 'ed@test.fr' && rl.n === 'Atelier' && /rd@test\.fr/.test(rl.txt), 'ligne « role » : qui, groupe, texte');
  ok(lg.length > before, 'le journal a grandi');

  // ---------- Journal ----------
  await MX.click('#nav [data-k=log]');
  ok(await waitFor(MX, () => ADM.lg.st === 'ok' && ADM.lg.rows.length === 50), 'Journal : premier lot de 50');
  const first = await MX.evaluate(() => ADM.lg.rows.map(r => +r.u));
  ok(first.every((u, i) => i === 0 || first[i - 1] >= u), 'plus récents d’abord');
  ok(await MX.evaluate(() => /Groupe supprimé/.test($('#v-adm').textContent) || /Propriété transférée/.test($('#v-adm').textContent)), 'libellés lisibles');
  await shot(MX, 'ordinateur-journal.png');
  await MX.click('[data-a=admlogmore]');
  ok(await waitFor(MX, () => ADM.lg.rows.length === 100), 'Afficher la suite : 100 lignes');
  await MX.click('[data-a=admlogmore]');
  ok(await waitFor(MX, n => ADM.lg.end === true && ADM.lg.rows.length === n, (await rawCol('log')).length), 'fin du journal : toutes les lignes, plus de bouton');

  // ---------- téléphone, tablette, hors ligne ----------
  const MT = await device(b, 'MT', 'tel');
  await signIn(MT, 'max');
  await goMore(MT, 'admin');
  await waitFor(MT, () => typeof ADM === 'object' && ADM.st === 'ok');
  await shot(MT, 'telephone-utilisateurs.png');
  await MT.click('[data-a=admuser][data-uid=u_ed]');
  await waitFor(MT, () => ADM.lib && ADM.lib.st === 'ok');
  await shot(MT, 'telephone-bibliotheque.png');
  await MT.click('[data-a=spgo][data-id=e1]');
  await waitFor(MT, () => S.view === 'song' && !!S.vis);
  await shot(MT, 'telephone-chanson-lecture.png');
  await MT.click('#admb [data-a=visback]');
  await waitFor(MT, () => S.view === 'adm');
  await MT.click('[data-a=admlibback]');
  await MT.click('#nav [data-k=groups]');
  await waitFor(MT, () => ADM.gl.st === 'ok');
  await shot(MT, 'telephone-groupes.png');
  await MT.click('[data-a=admgrp][data-id=chorale]');
  await waitFor(MT, () => ADM.lib && ADM.lib.st === 'ok');
  await shot(MT, 'telephone-groupe-secours.png');
  await MT.click('[data-a=admlibback]');
  await MT.click('#nav [data-k=log]');
  await waitFor(MT, () => ADM.lg.st === 'ok');
  await shot(MT, 'telephone-journal.png');
  const MB = await device(b, 'MB', 'tab');
  await signIn(MB, 'max');
  await goMore(MB, 'admin');
  await waitFor(MB, () => typeof ADM === 'object' && ADM.st === 'ok');
  await MB.click('#nav [data-k=groups]');
  await waitFor(MB, () => ADM.gl.st === 'ok');
  await MB.click('[data-a=admgrp][data-id=chorale]');
  await waitFor(MB, () => ADM.lib && ADM.lib.st === 'ok');
  await shot(MB, 'tablette-groupe.png');
  await MB.context().setOffline(true);
  await MB.evaluate(() => rAdmin());
  ok(await MB.evaluate(() => /Disponible en ligne seulement/.test($('#v-adm').textContent)), 'hors ligne : « Disponible en ligne seulement »');
  await MB.context().setOffline(false);
  ok(
    await MX.evaluate(async () => {
      const k = (await DB.tx('meta', 'readonly', s => s.getAllKeys())) || [];
      return !k.some(x => /adm|^log/i.test(String(x)));
    }),
    'aucune clé d’administration gardée dans meta'
  );

  const errs = [MX, ED, MT, MB]
    .flatMap(p => p.errs)
    .filter(e => !/useEmulator|emulator|Could not reach|WebChannel|PERMISSION_DENIED|permission|400|Failed to load resource/i.test(e));
  console.log('errors:', errs.slice(0, 20));
  await b.close();
  await env.cleanup();
})();
