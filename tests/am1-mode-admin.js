/* AM1 (specs 5.5, § 2) avec l'émulateur et les vraies règles, deux comptes (Max, super admin ; Lucie, acceptée) :
   Plus › Passer en mode administration, barre d'onglets Utilisateurs, Catalogue, Groupes, Journal, bandeau « Mode
   administration · Quitter », pastille « Demandes · N » sur Utilisateurs ; Catalogue limité à l'Officiel (sans
   sélecteur d'espace), Chansons | Propositions ; chanson officielle ouverte par-dessus l'onglet, modifiée (envoyée au
   catalogue en ligne), historique en ligne et provenance du menu des versions, retour au Catalogue ; Groupes et
   Journal ; hors ligne (Catalogue marche, les autres onglets « Disponible en ligne seulement ») ; retour de l'appareil
   et Quitter ramènent sur Plus en mode normal ; au redémarrage, mode normal ; un compte non super admin ne voit rien ;
   barre de recherche en bas. Captures des quatre onglets sur trois tailles dans CAP (/tmp/am1).
   Mêmes prérequis que tests/co1-catalogue.js (émulateur lancé dans tests/emulateur, dépôt servi sur le port 8765). */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc } = require('firebase/firestore');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/am1';
fs.mkdirSync(CAP, { recursive: true });
const SUPER = 'GeDNGiXphddxGP0eaERwTyDByKn2';
const PW = 'secret123';
const USERS = {
  max: { uid: SUPER, email: 'max@test.fr', name: 'Max' },
  lu: { uid: 'u_lu', email: 'lu@test.fr', name: 'Lucie' },
  ne: { uid: 'u_ne', email: 'nouveau@test.fr', name: 'Nouveau' }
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
    viewport: { width: VP[vp][0], height: VP[vp][1] },
    deviceScaleFactor: 1,
    colorScheme: scheme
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
const navTabs = page => page.$$eval('#nav button', L => L.map(b => (b.firstChild && b.childNodes[1] ? b.childNodes[1].textContent : b.textContent).trim()));
const tab = async (page, k) => {
  await page.click(`#nav [data-k="${k}"]`);
  await page.waitForTimeout(500);
};
const enter = async page => {
  await page.evaluate(() => show('more'));
  await page.waitForTimeout(300);
  await page.click('#v-more [data-a="msec"][data-k="admin"]');
  await waitFor(page, () => S.view === 'adm' && S.adm === true);
  await page.waitForTimeout(400);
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
  const sj = (id, title, t, extra = {}) =>
    JSON.stringify({ id, title, artist: 'Artiste', parts: lines(...t), fam: id.split('__')[0], ...extra });
  const sdoc = (id, title, t, by = 'max@test.fr', extra = {}, u = U0) => ({ j: sj(id, title, t, extra), u, d: false, p: 0, by, su: new Date() });
  await env.withSecurityRulesDisabled(async c => {
    const f = c.firestore();
    for (const k of ['max', 'lu']) await setDoc(doc(f, 'access', USERS[k].uid), { ok: true, email: USERS[k].email, u: 1 });
    // une demande d'accès en attente : pastille « Demandes · 1 »
    await setDoc(doc(f, 'requests', 'u_ne'), { email: 'nouveau@test.fr', name: 'Nouveau', prov: 'password', u: U0 });
    await setDoc(doc(f, 'groups/grpb'), { name: 'Quartet', owner: 'lu@test.fr', m: { 'lu@test.fr': 'a' }, emails: ['lu@test.fr'], u: 1 });
    await setDoc(doc(f, 'groups/officiel/songs/o1'), sdoc('o1', 'Officielle un', ['o un a', 'o un b'], 'max@test.fr', { ctb: [{ n: 'Max', k: 'cree' }] }));
    await setDoc(doc(f, 'groups/officiel/songs/o2'), sdoc('o2', 'Officielle deux', ['o deux a'], 'max@test.fr', { ctb: [{ n: 'Max', k: 'cree' }] }));
    await setDoc(doc(f, 'groups/officiel/songs/o1/h/' + (U0 - 1e6)), { j: sj('o1', 'Officielle un', ['o un ancien', 'o un b']), u: U0 - 1e6, by: 'max@test.fr' });
    // une proposition au catalogue (Lucie, depuis Perso)
    await setDoc(doc(f, 'groups/officiel/props/z1~u_lu'), {
      j: sj('z1', 'Proposée par Lucie', ['z un a']),
      fam: 'z1',
      s: 'me',
      by: 'lu@test.fr',
      n: 'Lucie',
      u: U0
    });
    await setDoc(doc(f, 'log/l1'), { k: 'gcree', n: 'Quartet', by: 'lu@test.fr', u: U0, g: 'grpb' });
  });
  const onlineSong = async p => {
    let o = null;
    await env.withSecurityRulesDisabled(async c => {
      const d = await getDoc(doc(c.firestore(), p));
      o = d.exists() && !d.data().d ? JSON.parse(d.data().j) : null;
    });
    return o;
  };

  const b = await chromium.launch();
  /* ---------- téléphone ---------- */
  const T = await device(b, 'tel', 'tel');
  ok((await signIn(T, 'max')) === 'ok', 'Max connecté (téléphone)');
  ok(await waitFor(T, () => S.songs.has('o1') && S.songs.has('o2') && spCanWrite('officiel'), null, 15000), 'le catalogue est sur l’appareil');
  await T.evaluate(async () => {
    await saveSong(normalizeSong({ id: 'm1', fam: 'm1', sp: 'me', title: 'Perso un', artist: 'Max', parts: [{ id: 'p1', name: 'C', type: 'couplet', lines: [{ id: 'l1', k: 'l', text: 'perso', ch: [] }] }] }));
  });
  await waitFor(T, () => CL.reqN === 1);
  await T.evaluate(() => show('more'));
  await T.waitForTimeout(300);
  const row = await T.$eval('#v-more [data-k="admin"]', e => e.textContent);
  ok(/Passer en mode administration/.test(row), 'Plus : « Passer en mode administration »');
  ok(/Demandes · 1/.test(row) && (await T.$eval('#nav [data-v="more"] .nbadge', e => e.textContent)) === '1', 'pastille « Demandes · 1 » sur Plus en mode normal');

  await enter(T);
  ok(JSON.stringify(await navTabs(T)).includes('Utilisateurs') && (await navTabs(T)).length === 5 && (await navTabs(T)).includes('Normal'), 'barre : quatre onglets et Normal (5.61) ' + (await navTabs(T)).join(', '));
  ok(!(await T.$('#nav [data-v="search"]')), 'les onglets normaux ont disparu');
  ok(await T.isVisible('#admb'), 'bandeau visible');
  ok(/Mode administration/.test(await T.textContent('#admb')) && !!(await T.$('#admb [data-a="admquit"]')), 'bandeau « Mode administration · Quitter »');
  ok((await T.$eval('#nav [data-k="users"] .nbadge', e => e.textContent)) === '1', 'pastille sur l’onglet Utilisateurs');
  ok(await waitFor(T, () => /Demandes d’accès/.test(document.querySelector('#v-adm').textContent) && /nouveau@test\.fr/.test(document.querySelector('#v-adm').textContent)), 'Utilisateurs : demandes d’accès');
  ok(await T.$eval('#nav [data-k="users"]', e => e.classList.contains('on')), 'onglet Utilisateurs allumé');
  await shot(T, 'telephone-utilisateurs.png');

  // Catalogue
  await tab(T, 'cat');
  const titles = () => T.$$eval('#v-adm .spres .t1', L => L.map(x => x.textContent));
  let t = await titles();
  ok(t.length === 2 && t.some(x => x.includes('Officielle un')) && !t.some(x => x.includes('Perso')), 'Catalogue : seulement l’Officiel (' + t.join(', ') + ')');
  ok(!(await T.$('#v-adm .spsp')), 'pas de sélecteur d’espace');
  ok(/Propositions/.test(await T.textContent('#v-adm #admseg')) && (await T.textContent('#v-adm #admseg .pbadge')) === '1', 'sous-onglets Chansons | Propositions · 1');
  await T.fill('#admq', 'deux');
  await T.waitForTimeout(400);
  t = await titles();
  ok(t.length === 1 && t[0].includes('Officielle deux'), 'recherche dans le catalogue');
  await shot(T, 'telephone-catalogue.png');
  await T.fill('#admq', '');
  await T.waitForTimeout(300);
  await T.click('#admseg [data-k="props"]');
  await T.waitForTimeout(300);
  ok(/Proposée par Lucie/.test(await T.textContent('#v-adm')), 'Propositions : la proposition de Lucie');
  await shot(T, 'telephone-catalogue-propositions.png');
  await T.click('#admseg [data-k="songs"]');
  await T.waitForTimeout(300);

  // chanson ouverte par-dessus l'onglet
  await T.click('#v-adm .spres [data-id="o1"]');
  await T.waitForTimeout(500);
  ok((await T.evaluate(() => S.view + ' ' + S.cur + ' ' + S.adm)) === 'song o1 true', 'Officielle un ouverte dans la vue Chanson, mode gardé');
  ok(await T.$eval('#nav [data-k="cat"]', e => e.classList.contains('on')), 'l’onglet Catalogue reste allumé');
  ok(!!(await T.$('#admb [data-a="admback"]')), 'retour « Catalogue » dans le bandeau');
  await shot(T, 'telephone-chanson.png');
  // menu des versions : provenance ; historique en ligne
  await T.evaluate(() => verMenu());
  await T.waitForTimeout(300);
  ok(/Provenance/.test(await T.textContent('#modal')), 'menu des versions : Provenance');
  await T.evaluate(() => closeModal());
  await T.evaluate(() => versionsModal());
  ok(await waitFor(T, () => !document.querySelector('#modal .vload') && /ancien|1 déc|2026/.test(document.querySelector('#modal').textContent)), 'historique : versions en ligne du catalogue');
  await T.evaluate(() => closeModal());
  // modifiée et envoyée au catalogue
  const sv = await T.evaluate(async () => {
    openEditor(S.songs.get('o1'), false);
    const tg = E.tgt && E.tgt.sp;
    E.draft.parts[0].lines[0].text = 'o un modifié en administration';
    E.dirty = true;
    await saveEditor();
    await new Promise(r => setTimeout(r, 300));
    return { tg, view: S.view, adm: S.adm, cur: S.cur };
  });
  ok(sv.tg === 'officiel' && sv.cur === 'o1' && sv.adm, 'l’éditeur enregistre dans l’Officiel (' + JSON.stringify(sv) + ')');
  await settle(T);
  const on = await onlineSong('groups/officiel/songs/o1');
  ok(on && on.parts[0].lines[0].text === 'o un modifié en administration', 'modification publiée dans le catalogue en ligne');
  ok(!(await T.evaluate(() => [...S.songs.values()].some(s => s.fam === 'o1' && s.sp === 'me'))), 'aucune adaptation perso créée');
  await T.click('#admb [data-a="admback"]');
  await T.waitForTimeout(400);
  ok((await T.evaluate(() => S.view + ' ' + ADM.sec)) === 'adm cat' && !!(await T.$('#v-adm .spres')), 'retour au Catalogue');

  // Groupes, Journal
  await tab(T, 'groups');
  ok(await waitFor(T, () => /Quartet/.test(document.querySelector('#v-adm').textContent)), 'Groupes : Quartet');
  await shot(T, 'telephone-groupes.png');
  await T.click('#v-adm [data-a="admgrp"]');
  ok(await waitFor(T, () => /Membres/.test(document.querySelector('#v-adm').textContent)), 'groupe ouvert');
  await tab(T, 'log');
  ok(await waitFor(T, () => /Groupe créé/.test(document.querySelector('#v-adm').textContent)), 'Journal');
  await shot(T, 'telephone-journal.png');
  await tab(T, 'groups');
  ok(/Membres/.test(await T.textContent('#v-adm')), 'l’onglet Groupes garde le groupe ouvert');
  await tab(T, 'groups');
  ok(!/Membres/.test(await T.textContent('#v-adm')), 'toucher l’onglet affiché ramène à la liste');

  // hors ligne
  await T.context().setOffline(true);
  await T.waitForTimeout(300);
  ok(/Disponible en ligne seulement/.test(await T.textContent('#v-adm')), 'hors ligne : Groupes « Disponible en ligne seulement »');
  await tab(T, 'users');
  ok(/Disponible en ligne seulement/.test(await T.textContent('#v-adm')), 'hors ligne : Utilisateurs');
  await shot(T, 'telephone-hors-ligne.png');
  await tab(T, 'log');
  ok(/Disponible en ligne seulement/.test(await T.textContent('#v-adm')), 'hors ligne : Journal');
  await tab(T, 'cat');
  ok((await titles()).length === 2, 'hors ligne : le Catalogue marche');
  await T.click('#v-adm .spres [data-id="o2"]');
  await T.waitForTimeout(400);
  ok((await T.evaluate(() => S.view + ' ' + S.cur)) === 'song o2', 'hors ligne : chanson du catalogue ouverte');
  await T.click('#admb [data-a="admback"]');
  await T.context().setOffline(false);
  await T.waitForTimeout(300);

  // barre de recherche en bas
  await T.evaluate(() => {
    S.prefs.sbar = 'bottom';
    savePrefs();
    applySbar();
    rAdmin();
  });
  await T.waitForTimeout(400);
  const bar = await T.$eval('#v-adm .spbar', e => {
    const r = e.getBoundingClientRect();
    return { pos: getComputedStyle(e).position, bottom: r.bottom, seg: !!e.querySelector('#admseg') };
  });
  ok(bar.pos === 'fixed' && bar.bottom > 700 && bar.seg, 'barre en bas : champ et sous-onglets ancrés en bas ' + JSON.stringify(bar));
  await shot(T, 'telephone-catalogue-barre-en-bas.png');
  await T.evaluate(() => {
    S.prefs.sbar = 'top';
    savePrefs();
    applySbar();
  });

  // Quitter
  await T.click('#admb [data-a="admquit"]');
  await T.waitForTimeout(400);
  ok((await T.evaluate(() => S.view + ' ' + !!S.adm)) === 'more false', 'Quitter ramène sur Plus');
  ok((await navTabs(T)).join(',') === 'Recherche,Listes,Chanson,Plus,Admin', 'barre normale rétablie (avec l\'onglet Admin du super admin, 5.61) : ' + (await navTabs(T)).join(','));
  ok(await T.isHidden('#admb'), 'bandeau masqué');
  ok((await T.$eval('#nav [data-v="more"] .nbadge', e => e.textContent)) === '1', 'pastille revenue sur Plus');
  // retour de l'appareil
  await enter(T);
  await T.goBack();
  await T.waitForTimeout(500);
  ok((await T.evaluate(() => S.view + ' ' + !!S.adm)) === 'more false', 'retour de l’appareil : Plus, mode normal');
  // propositions au catalogue (bandeau de la recherche) : ouvrent le mode sur Propositions
  await T.evaluate(() => catListOpen());
  await T.waitForTimeout(400);
  ok((await T.evaluate(() => S.view + ' ' + ADM.sec + ' ' + ADM.cat.sub)) === 'adm cat props', 'liste des propositions : mode administration › Catalogue › Propositions');
  // redémarrage
  await T.reload();
  await T.waitForTimeout(1200);
  ok((await T.evaluate(() => !!S.adm + ' ' + S.view)) !== 'true adm' && !(await T.$('#nav [data-k]')), 'au redémarrage : mode normal');

  /* ---------- sombre, tablette et ordinateur ---------- */
  for (const [vp, nm, sc] of [
    ['tab', 'tablette', 'light'],
    ['pc', 'ordinateur', 'dark']
  ]) {
    const D = await device(b, nm, vp, sc);
    ok((await signIn(D, 'max')) === 'ok', 'Max connecté (' + nm + ')');
    await waitFor(D, () => S.songs.has('o1'), null, 15000);
    await enter(D);
    const side = await D.$eval('#nav', e => e.getBoundingClientRect().width < 260);
    ok(side, nm + ' : onglets dans la barre latérale');
    await waitFor(D, () => /Demandes d’accès/.test(document.querySelector('#v-adm').textContent));
    await shot(D, nm + '-utilisateurs.png');
    await tab(D, 'cat');
    await shot(D, nm + '-catalogue.png');
    await D.click('#v-adm .spres [data-id="o1"]');
    await D.waitForTimeout(500);
    ok(!!(await D.$('#admb [data-a="admback"]')), nm + ' : chanson ouverte avec le retour');
    await shot(D, nm + '-chanson.png');
    await tab(D, 'groups');
    await waitFor(D, () => /Quartet/.test(document.querySelector('#v-adm').textContent));
    await shot(D, nm + '-groupes.png');
    await tab(D, 'log');
    await waitFor(D, () => /Groupe créé/.test(document.querySelector('#v-adm').textContent));
    await shot(D, nm + '-journal.png');
    if (D.errs.length) console.log(D.errs.join('\n'));
    ok(!D.errs.filter(x => !/400|Failed to load resource|WebChannel/.test(x)).length, nm + ' : pas d’erreur');
  }

  /* ---------- compte non super admin ---------- */
  const L = await device(b, 'lucie', 'tel');
  ok((await signIn(L, 'lu')) === 'ok', 'Lucie connectée');
  await L.evaluate(() => show('more'));
  await L.waitForTimeout(300);
  ok(!(await L.$('#v-more [data-k="admin"]')), 'Lucie : pas d’entrée Administration');
  await L.evaluate(() => adminOpen());
  await L.waitForTimeout(800);
  ok((await L.evaluate(() => !!S.adm + ' ' + S.view)) === 'false more' && !(await L.$('#nav [data-k]')), 'Lucie : adminOpen() ne bascule pas');

  if (T.errs.length) console.log(T.errs.join('\n'));
  ok(!T.errs.filter(x => !/400|Failed to load resource|WebChannel/.test(x)).length, 'téléphone : pas d’erreur');
  await b.close();
  await env.cleanup();
  process.exit();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
