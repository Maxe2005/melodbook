/* CO2b (specs 5.0, § 10.2 à 10.4) avec les vraies règles, trois comptes (Max, super admin ; Edith, propriétaire de
   Quartet ; Lucie, sans groupe) : Plus › Administration › Catalogue (propositions, chansons, versions en ligne,
   restauration journalisée, contributeurs, provenance), Copier vers Officiel en masse depuis une liste (5.77, ex-Déplacer ; ctb = Max
   « cree », sans lien vers le perso, la version perso devient suivie, liste et favori gardés), Copier vers Officiel
   (5.73 : le perso suit la copie), Publier au catalogue depuis la bibliothèque de Lucie (chanson entière, puis passages
   choisis d'une chanson déjà au catalogue) et depuis le groupe Quartet (auteur Edith) : auteur ajouté à ctb,
   notifié (inbox k: 'cat'), sa version intacte, journal « pub ». Mêmes prérequis que tests/co1-catalogue.js.
   Captures dans CAP (/tmp/co2b). */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, updateDoc, collection, getDocs, deleteDoc } = require('firebase/firestore');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/co2b';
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
    await setDoc(doc(f, 'groups/grpb'), { name: 'Quartet', owner: 'ed@test.fr', m: { 'ed@test.fr': 'a' }, emails: ['ed@test.fr'], u: 1 });
    await setDoc(doc(f, 'groups/officiel/songs/o1'), sdoc('o1', 'Officielle un', ['o un a', 'o un b'], 'max@test.fr', { ctb: [{ n: 'Max', k: 'cree' }] }));
    // historique en ligne de o1 : deux versions plus anciennes
    await setDoc(doc(f, 'groups/officiel/songs/o1/h/' + (U0 - 2e6)), { j: sj('o1', 'Officielle un', ['o un ancien', 'o un b']), u: U0 - 2e6, by: 'max@test.fr' });
    await setDoc(doc(f, 'groups/officiel/songs/o1/h/' + (U0 - 1e6)), { j: sj('o1', 'Officielle un', ['o un moyen', 'o un b']), u: U0 - 1e6, by: 'max@test.fr' });
    await setDoc(doc(f, 'groups/grpb/songs/q1'), sdoc('q1', 'Quartet un', ['q un a', 'q un b'], 'ed@test.fr', { ctb: [{ n: 'Edith', k: 'cree' }] }));
    // bibliothèque synchronisée de Lucie : une chanson à elle, et une adaptation de o1 (même famille)
    await setDoc(doc(f, 'users/u_lu'), { name: 'Lucie', email: 'lu@test.fr', sync: true, u: U0 });
    await setDoc(doc(f, 'users/u_ed'), { name: 'Edith', email: 'ed@test.fr', sync: true, u: U0 });
    await setDoc(doc(f, 'users/u_lu/songs/l1'), sdoc('l1', 'Chanson de Lucie', ['lu un a', 'lu un b'], 'lu@test.fr', { ctb: [{ n: 'Lucie', k: 'cree' }] }));
    await setDoc(doc(f, 'users/u_lu/songs/o1__me'), sdoc('o1__me', 'Officielle un', ['o un a', 'o un b version Lucie'], 'lu@test.fr', { fam: 'o1', up: { s: 'officiel', id: 'o1', u: U0 } }));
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
  const P = await device(b, 'pc', 'pc');
  ok((await signIn(P, 'max')) === 'ok', 'Max connecté (ordinateur)');
  ok(await waitFor(P, () => S.songs.has('o1') && spCanWrite('officiel'), null, 15000), 'le catalogue est sur l’appareil de Max');
  // bibliothèque perso de Max : trois chansons, une liste, un favori
  const lid = await P.evaluate(async () => {
    const mk = (id, title, t, ctb) =>
      normalizeSong({ id, fam: id, sp: 'me', title, artist: 'Max', parts: [{ id: 'p1', name: 'Couplet', type: 'couplet', lines: t.map((x, i) => ({ id: 'l' + i, k: 'l', text: x, ch: [] })) }], ...(ctb ? { ctb } : {}) });
    await saveSong({ ...mk('m1', 'Perso un', ['m un a']), fav: true });
    await saveSong(mk('m2', 'Perso deux', ['m deux a'], [{ n: 'Max', k: 'cree' }, { n: 'Edith', k: 'propose' }]));
    await saveSong(mk('m3', 'Perso trois', ['m trois a']));
    const l = normList({ id: 'L' + gid(), name: 'Concert', sp: 'me', songIds: ['m1', 'm2'] });
    await saveList(l);
    return l.id;
  });
  await settle(P);

  // ---------- Administration › Catalogue ----------
  await goMore(P, 'admin');
  ok(await waitFor(P, () => typeof ADM !== 'undefined' && S.adm && !!$('#nav [data-k=cat]')), 'mode administration');
  await P.click('#nav [data-k=cat]');
  await P.waitForTimeout(300);
  ok(await P.evaluate(() => !!$('#v-adm .spres [data-id=o1]')), 'Catalogue : chansons du catalogue');
  await P.click('#admseg [data-k=props]');
  await P.waitForTimeout(200);
  ok(await P.evaluate(() => /Aucune proposition en attente/.test($('#v-adm').textContent)), 'Catalogue › Propositions : aucune');
  await P.click('#admseg [data-k=songs]');
  await P.click('#nav .admsw');

  // ---------- Copier vers Officiel en masse depuis une liste : les versions perso suivent (5.77, plus de Déplacer) ----------
  await P.evaluate(lid => cpOpen({ list: S.lists.get(lid), dest: 'officiel' }), lid);
  await P.waitForTimeout(400);
  ok(/Copier vers Officiel/.test(await P.textContent('#modal')) && !(await P.$('#modal [data-a="cpmode"]')), 'fenêtre « Copier vers Officiel » ouverte depuis la liste, sans mode Déplacer');
  ok(/Copier 2 chansons vers Officiel/.test(await P.textContent('#cpnext')), 'les deux chansons de la liste présélectionnées (5.71)');
  await shot(P, 'ordinateur-deplacer-vers-officiel.png');
  await P.click('#cpnext');
  await P.waitForTimeout(300);
  await clickOk(P);
  ok(await waitFor(P, () => S.songs.has('m1__officiel') && S.songs.has('m2__officiel') && !S.songs.has('m1') && !S.songs.has('m2'), null, 15000), 'déplacées : fam__officiel, plus de version perso');
  await settle(P);
  const om1 = await onlineSong('groups/officiel/songs/m1__officiel'),
    om2 = await onlineSong('groups/officiel/songs/m2__officiel');
  ok(om1 && om1.fam === 'm1' && !om1.up && om1.ctb.length === 1 && om1.ctb[0].n === 'Max' && om1.ctb[0].k === 'cree', 'en ligne : m1 dans le catalogue, même famille, ctb = Max « cree », sans lien vers le perso');
  ok(om2 && om2.ctb.some(c => c.n === 'Edith' && c.k === 'propose') && om2.ctb.filter(c => c.k === 'cree').length === 1, 'm2 garde ses contributeurs (créateur unique)');
  ok(
    await P.evaluate(lid => {
      const r = S.refs.get(refKey('me', 'm1')),
        l = S.lists.get(lid);
      return !!r && r.ref.s === 'officiel' && r.ref.id === 'm1__officiel' && l.songIds.join() === 'm1,m2' && listSong(l, 'm1').id === 'm1__officiel' && !!((persoOf('m1') || {}).fav || listSong(l, 'm1').fav);
    }, lid),
    'la version perso devient suivie : renvoi vers l’officielle, liste et favori gardés'
  );
  // ---------- Copier vers Officiel ----------
  await P.evaluate(() => cpOpen({ pre: 'm3', dest: 'officiel' }));
  await P.waitForTimeout(400);
  ok(/Copier 1 chanson vers Officiel/.test(await P.textContent('#cpnext')), 'Copier vers Officiel');
  await P.click('#cpnext');
  ok(await waitFor(P, () => /Ta version perso devient une chanson suivie/.test($('#modal').textContent)), '5.73 : la fenêtre prévient que la version perso suivra la copie');
  await P.click('#modal [data-a="mok"]');
  ok(await waitFor(P, () => S.songs.has('m3__officiel') && !S.songs.has('m3') && (S.refs.get(refKey('me', 'm3')) || { ref: {} }).ref.id === 'm3__officiel'), '5.73 : copiée, la version perso (identique) suit l’officielle');
  await settle(P);
  const om3 = await onlineSong('groups/officiel/songs/m3__officiel');
  ok(om3 && !om3.up && om3.ctb.some(c => c.n === 'Max' && c.k === 'cree') && !om3.ctb.some(c => c.k === 'adapte'), 'copie officielle : originale, ctb = Max « cree »');

  // ---------- versions et restauration ----------
  // mode administration (AM1) : la chanson s'ouvre dans la vue Chanson, versions et provenance par les menus habituels
  await goMore(P, 'admin');
  await P.click('#nav [data-k=cat]');
  await P.waitForTimeout(300);
  ok(await P.evaluate(() => $$('#v-adm .spres li [data-a=spgo]').length === 4), 'Catalogue : 4 chansons');
  await P.fill('#admq', 'perso');
  await P.waitForTimeout(300);
  ok(await P.evaluate(() => $$('#v-adm .spres li [data-a=spgo]').length === 3), 'recherche dans le catalogue');
  await shot(P, 'ordinateur-catalogue.png');
  await P.fill('#admq', '');
  await P.waitForTimeout(200);
  await P.click('#v-adm .spres [data-id=o1]');
  await P.waitForTimeout(300);
  ok(await P.evaluate(() => S.view === 'song' && S.cur === 'o1' && S.adm), 'o1 ouverte dans la vue Chanson');
  await P.evaluate(() => provModal());
  await P.waitForTimeout(200);
  ok(await P.evaluate(() => /Contributeurs/.test($('#modal').textContent) && /Où elle est/.test($('#modal').textContent)), 'provenance et contributeurs');
  await P.evaluate(() => closeModal());
  await P.evaluate(() => versionsModal());
  ok(await waitFor(P, () => Array.isArray(S.vonl) && S.vonl.length >= 2), 'versions en ligne de o1');
  await shot(P, 'ordinateur-catalogue-versions.png');
  const iOld = await P.evaluate(() => S.vonl.findIndex(v => /o un ancien/.test(v.j)));
  await P.click(`#modal [data-a=vrestc][data-i="${iOld}"]`);
  await P.waitForTimeout(200);
  await clickOk(P);
  await P.click('#admb [data-a=admback]');
  await P.waitForTimeout(200);
  await settle(P);
  ok(txt(await onlineSong('groups/officiel/songs/o1')) === 'o un ancien|o un b', 'Restaurer : le catalogue reprend l’ancienne version');
  ok((await docs('log')).some(x => x.k === 'resto' && x.fam === 'o1' && x.by === 'max@test.fr'), 'journal : restauration officielle');

  // ---------- Publier au catalogue : bibliothèque de Lucie ----------
  await P.click('#nav [data-k=users]');
  ok(await waitFor(P, () => !!$('[data-a=admuser][data-uid=u_lu]')), 'Utilisateurs : Lucie');
  await P.click('[data-a=admuser][data-uid=u_lu]');
  ok(await waitFor(P, () => !!$('#v-adm [data-a=spgo][data-id=l1]')), 'bibliothèque de Lucie en lecture');
  await P.click('#v-adm [data-a=spgo][data-id=l1]');
  ok(await waitFor(P, () => S.vis && !!$('[data-a=vispub]')), 'Publier au catalogue dans les outils de la chanson visitée (UB2)');
  await P.click('#songc [data-a=vermenu]');
  ok(/chanson entière/.test(await P.textContent('#modal')), 'Publier au catalogue : chanson entière');
  await shot(P, 'ordinateur-publier.png');
  await P.click('#modal [data-a=vispub]');
  await P.waitForTimeout(300);
  ok(/avec Lucie comme créateur/.test(await P.textContent('#modal')), 'confirmation : Lucie créatrice');
  await clickOk(P);
  await settle(P);
  const ol1 = await onlineSong('groups/officiel/songs/l1__officiel');
  ok(ol1 && ol1.fam === 'l1' && txt(ol1) === 'lu un a|lu un b' && ol1.ctb.some(c => c.n === 'Lucie' && c.k === 'cree') && ol1.ctb.some(c => c.n === 'Max' && c.k === 'publie'), 'l1 publiée : Lucie « cree », Max « publie »');
  ok(txt(await onlineSong('users/u_lu/songs/l1')) === 'lu un a|lu un b', 'la version de Lucie n’est pas modifiée');
  // passages choisis : o1 est déjà au catalogue
  await P.click('#admb [data-a=visback]');
  await waitFor(P, () => S.view === 'adm');
  await P.click('#v-adm [data-a=spgo][data-id="o1__me"]');
  await waitFor(P, () => S.vis && S.vis.id === 'o1__me');
  await P.click('#songc [data-a=vermenu]');
  ok(/passages choisis/.test(await P.textContent('#modal')), 'o1 : déjà au catalogue, passages à choisir');
  await P.click('#modal [data-a=vispub]');
  ok(await waitFor(P, () => S.view === 'adm' && /Publier des passages au catalogue/.test($('#admpg').textContent)), 'écran de fusion (en page, UB3)');
  await shot(P, 'ordinateur-publier-passages.png');
  await P.click('#admpg [data-a=mgall][data-v=b]');
  await P.click('#admpg [data-a=mgok]');
  await P.waitForTimeout(600);
  await settle(P);
  const oo1 = await onlineSong('groups/officiel/songs/o1');
  ok(txt(oo1) === 'o un a|o un b version Lucie' && oo1.ctb.some(c => c.n === 'Lucie' && c.k === 'adapte'), 'passages repris dans o1, Lucie contributrice (adapte)');
  const ib = await docs('users/u_lu/inbox');
  ok(ib.filter(x => x.k === 'cat' && x.by === 'max@test.fr').length === 2, 'Lucie notifiée deux fois (inbox, k: cat)');

  // ---------- Publier depuis un groupe ----------
  await P.click('#nav [data-k=groups]');
  ok(await waitFor(P, () => !!$('[data-a=admgrp][data-id=grpb]')), 'Groupes : Quartet');
  await P.click('[data-a=admgrp][data-id=grpb]');
  ok(await waitFor(P, () => !!$('#v-adm [data-a=spgo][data-id=q1]')), 'contenu de Quartet');
  await P.click('#v-adm [data-a=spgo][data-id=q1]');
  await waitFor(P, () => S.vis && S.vis.id === 'q1');
  await P.evaluate(() => A.vispub());
  ok(await waitFor(P, () => /avec Edith comme créateur/.test($('#modal').textContent)), 'auteur : Edith (dernière à avoir écrit la chanson)');
  await clickOk(P);
  await settle(P);
  const oq1 = await onlineSong('groups/officiel/songs/q1__officiel');
  ok(oq1 && oq1.ctb.filter(c => c.k !== 'publie').length === 1 && oq1.ctb.some(c => c.n === 'Edith' && c.k === 'cree'), 'q1 publiée, Edith créatrice (pas de doublon)');
  ok((await docs('users/u_ed/inbox')).some(x => x.k === 'cat' && /groupe Quartet/.test(x.txt)), 'Edith notifiée');
  const lg = await docs('log');
  ok(lg.filter(x => x.k === 'pub').length === 3, 'journal : trois publications');

  await P.click('#nav [data-k=log]');
  ok(await waitFor(P, () => /Publication au catalogue/.test($('#v-adm').textContent) && /Restauration officielle/.test($('#v-adm').textContent)), 'Journal : publication et restauration');
  await shot(P, 'ordinateur-journal.png');

  // ---------- Lucie reçoit la notification ----------
  const L = await device(b, 'tab', 'tab');
  ok((await signIn(L, 'lu')) === 'ok', 'Lucie connectée (tablette)');
  ok(await waitFor(L, () => IB.N && IB.N.filter(x => x.k === 'cat').length === 2, null, 15000), 'Lucie : deux notifications du catalogue');
  ok(await L.evaluate(() => S.songs.has('l1') && spaceOf(S.songs.get('l1')) === 'me'), 'Lucie garde sa chanson perso');

  // ---------- autres tailles ----------
  await P.evaluate(() => adminOpen('cat', 'songs'));
  await P.setViewportSize({ width: 390, height: 844 });
  await P.waitForTimeout(300);
  await shot(P, 'telephone-catalogue.png');
  await P.click('#v-adm .spres [data-id=o1]');
  await P.waitForTimeout(300);
  await P.evaluate(() => versionsModal());
  await waitFor(P, () => Array.isArray(S.vonl) && S.vonl.length >= 2);
  await shot(P, 'telephone-catalogue-versions.png');
  await P.evaluate(() => closeModal());
  await P.setViewportSize({ width: 1024, height: 768 });
  await P.click('#admb [data-a=admback]');
  await P.waitForTimeout(300);
  await shot(P, 'tablette-catalogue.png');

  for (const p of [P, L])
    for (const e of p.errs) if (!/Failed to load resource|ERR_|firestore|Firestore/.test(e)) ok(false, 'erreur : ' + e);
  await b.close();
  await env.cleanup();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
