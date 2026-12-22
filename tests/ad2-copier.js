/* AD2 (specs 5.0, § 5.4, 6.2 à 6.6) : Copier vers…, Suivre, Revenir à la version suivie, Provenance, Déplacer en
   masse avec reprise, entrées indisponibles des listes, copie vers un groupe, originale supprimée. Mêmes prérequis
   que tests/ad1-versions.js (émulateur, dépôt sur le port 8765, NODE_PATH vers npm). Captures dans CAP (/tmp/ad2). */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, collection, getDocs } = require('firebase/firestore');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/ad2';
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
  const sdoc = (id, title, t, by, more = {}) => ({
    j: JSON.stringify({ id, title, artist: 'Groupe', parts: part(t), fam: id.split('__')[0], ...more }),
    u: 1000, d: false, p: 0, by, su: new Date()
  });
  await env.withSecurityRulesDisabled(async c => {
    const f = c.firestore();
    for (const k of Object.keys(USERS)) await setDoc(doc(f, 'access', USERS[k].uid), { ok: true, email: USERS[k].email, u: 1 });
    await setDoc(doc(f, 'groups/grpa'), { name: 'Chorale', owner: 'max@test.fr', m: { 'max@test.fr': 'a', 'ed@test.fr': 'e' }, emails: ['max@test.fr', 'ed@test.fr'], u: 1 });
    await setDoc(doc(f, 'groups/grpb'), { name: 'Quartet', owner: 'max@test.fr', m: { 'max@test.fr': 'a', 'ed@test.fr': 'r' }, emails: ['max@test.fr', 'ed@test.fr'], u: 1 });
    await setDoc(doc(f, 'groups/grpa/songs/g1'), sdoc('g1', 'Un de Chorale', 'g un', 'max@test.fr'));
    await setDoc(doc(f, 'groups/grpa/songs/g2'), sdoc('g2', 'Deux de Chorale', 'g deux', 'max@test.fr'));
    await setDoc(doc(f, 'groups/grpa/songs/g3'), sdoc('g3', 'Trois de Chorale', 'g trois', 'max@test.fr'));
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
      n = (await getDocs(collection(c.firestore(), p))).docs.filter(d => !d.data().d).length;
    });
    return n;
  };
  const b = await chromium.launch();
  const all = [];

  // ---------- Max : Admin de Chorale et de Quartet ----------
  const T = await device(b, 'tel');
  all.push(T);
  ok((await signIn(T, 'max')) === 'ok', 'Max connecté et accepté');
  ok(await waitFor(T, () => ['g1', 'g2', 'g3'].every(id => S.songs.has(id)), null, 20000), 'chansons de Chorale reçues');
  await put(T, [
    mk('o1__officiel', 'Officielle un', 'off un', 'officiel', { fam: 'o1' }),
    mk('o2__officiel', 'Officielle deux', 'off deux', 'officiel', { fam: 'o2' }),
    mk('x1', 'Perso seule', 'perso', 'me'),
    mk('pz', 'Perso pas dans le groupe', 'pz', 'me')
  ]);

  // ---------- Copier vers… depuis le menu ⋯ ----------
  await T.evaluate(() => {
    S.prefs.spc = 'grpa';
    openSong('g1');
  });
  await T.waitForTimeout(300);
  await T.evaluate(() => songMenu());
  await T.waitForTimeout(200);
  ok(await T.evaluate(() => !!document.querySelector('#modal [data-a="cpone"]')), 'menu ⋯ : « Copier vers… » proposé');
  await shot(T, 'telephone-menu-copier.png');
  await tapMenu(T, 'cpone');
  ok(await T.evaluate(() => !!document.querySelector('#modal .cpd') && CP.dest === 'me' && CP.sel.has('g1')), 'fenêtre Copier vers : destination en tête, la chanson cochée, Perso par défaut');
  ok(/Copier 1 chanson vers Perso/.test(await T.textContent('#cpnext')), 'bouton « Copier 1 chanson vers Perso »');
  await shot(T, 'telephone-copier-vers.png');
  await T.click('#cpnext');
  await T.waitForTimeout(900);
  const c1 = await T.evaluate(() => {
    const s = S.songs.get('g1__me');
    return s && { up: s.up, cp: s.cp, sp: s.sp, fam: s.fam, lock: s.lock, ctb: s.ctb };
  });
  ok(c1 && c1.up.s === 'grpa' && c1.up.id === 'g1' && c1.sp === 'me' && c1.fam === 'g1' && !c1.lock, 'copie : g1__me avec up (Chorale, g1) et sans verrou');
  ok(c1 && c1.cp && c1.cp.by === 'Max' && c1.ctb.some(x => x.n === 'Max' && x.k === 'adapte'), 'copie : cp et contributeurs (nom affiché, jamais l’adresse)');
  ok((await T.evaluate(() => S.songs.get('g1').text === undefined && S.songs.get('g1').parts[0].lines[0].text)) === 'g un', 'la source n’a pas changé');
  // déjà dans Perso : ligne grisée avec « Voir les différences »
  await T.evaluate(() => openSong('g1'));
  await T.evaluate(() => cpOpen({ pre: 'g1', dest: 'me' }));
  await T.waitForTimeout(400);
  ok(
    await T.evaluate(() => /Voir les différences/.test(document.querySelector('#cpk').textContent) && !cpCan(S.songs.get('g1'))),
    '« déjà dans Perso » : ligne non cochable, « Voir les différences »'
  );
  await T.evaluate(() => A.cpdiff({ dataset: { id: 'g1' } }));
  await T.waitForTimeout(300);
  ok(await T.evaluate(() => !!document.querySelector('#modal .dfhd')), 'Voir les différences ouvre le comparateur');
  await T.evaluate(() => closeModal());

  // ---------- Suivre : Ajouter à Perso / à Quartet ----------
  await T.evaluate(() => {
    S.prefs.spc = 'officiel';
    openSong('o1__officiel');
    songMenu();
  });
  await T.waitForTimeout(250);
  const fol = await T.evaluate(() => [...document.querySelectorAll('#modal [data-a="cpfollow"]')].map(b => b.dataset.sp).sort());
  ok(fol.join() === 'grpa,grpb,me', 'menu ⋯ d’une chanson officielle : Ajouter à Perso, Chorale, Quartet (' + fol.join() + ')');
  await shot(T, 'telephone-menu-suivre.png');
  await T.evaluate(() => document.querySelector('#modal [data-sp="me"]').click());
  await T.waitForTimeout(300);
  await T.evaluate(() => {
    songMenu();
  });
  await T.evaluate(() => document.querySelector('#modal [data-sp="grpb"]').click());
  await T.waitForTimeout(300);
  ok(await T.evaluate(() => S.refs.get('me/o1').f === 1 && S.refs.get('grpb/o1').ref.id === 'o1__officiel'), 'renvois posés : perso et Quartet');
  ok(
    (await T.evaluate(() => famVersion('o1', 'me').ref)) === 'me' && (await T.evaluate(() => verLabel(S.songs.get('o1__officiel'), 'me'))) === 'Perso · liée à Officiel',
    'la version suivie s’affiche avec « liée à »'
  );
  await settle(T);
  const rme = await raw('users/' + USERS.max.uid + '/songs/o1'),
    rgb = await raw('groups/grpb/songs/o1');
  ok(rme && !rme.d && /"ref"/.test(rme.j), 'renvoi perso envoyé en ligne même sans couche perso');
  ok(rgb && !rgb.d && /"ref"/.test(rgb.j), 'renvoi de Quartet envoyé en ligne');
  ok(!(await T.evaluate(() => S.songs.has('o1'))), 'un renvoi n’est pas une chanson de S.songs');
  // le renvoi perso survit à un rechargement
  await T.reload();
  await T.waitForTimeout(1200);
  ok(await T.evaluate(() => S.refs.get('me/o1') && S.refs.get('me/o1').f === 1), 'renvoi perso gardé après rechargement (drapeau f)');
  ok((await signIn(T, 'max')) === 'ok', 'reconnexion');
  await settle(T, 4000);
  ok(await T.evaluate(() => S.refs.has('me/o1')), 'le renvoi perso reste après la synchro');

  // ---------- Revenir à la version suivie ----------
  await T.evaluate(() => {
    S.prefs.spc = 'me';
    openSong('g1__me');
  });
  await T.waitForTimeout(300);
  await T.evaluate(() => verMenu());
  ok(await T.evaluate(() => /Revenir à la version de Chorale/.test(document.querySelector('#modal').textContent)), 'menu de l’étiquette : « Revenir à la version de Chorale »');
  ok(await T.evaluate(() => !!document.querySelector('#modal [data-a="provmenu"]')), 'menu de l’étiquette : Provenance');
  await shot(T, 'telephone-menu-versions.png');
  await tapMenu(T, 'revback');
  ok(await T.evaluate(() => !document.querySelector('#modal .mq') && !S.songs.has('g1__me') && S.refs.has('me/g1')), 'contenu identique : retour sans confirmation, adaptation remplacée par un renvoi');
  ok(await T.evaluate(async () => (await DB.versionsOf('g1__me')).length > 0), 'l’adaptation reste dans l’historique');
  ok(await T.evaluate(() => S.cur === 'g1' && S.tabs.some(t => t.id === 'g1')), 'la chanson ouverte passe à la version suivie');
  // adaptation modifiée : confirmation
  await T.evaluate(async () => {
    const s = clone(strip(S.songs.get('g3')));
    s.id = 'g3__me';
    s.sp = 'me';
    s.up = { s: 'grpa', id: 'g3', u: 1000 };
    s.parts[0].lines[0].text = 'modifiée';
    await saveSong(normalizeSong(s));
    openSong('g3__me');
    verMenu();
  });
  await tapMenu(T, 'revback');
  ok(await T.evaluate(() => /Revenir à la version de Chorale/.test(document.querySelector('#modal .mq').textContent)), 'adaptation modifiée : confirmation demandée');
  await T.evaluate(() => A.mok());
  await T.waitForTimeout(400);
  ok(await T.evaluate(() => !S.songs.has('g3__me') && S.refs.has('me/g3')), 'après confirmation : renvoi perso vers Chorale');
  await settle(T);
  ok((await raw('users/' + USERS.max.uid + '/songs/g3__me'))?.d !== false, 'l’adaptation perso est retirée en ligne');
  ok(/"ref"/.test((await raw('users/' + USERS.max.uid + '/songs/g3'))?.j || ''), 'le renvoi est en ligne');

  // ---------- Provenance ----------
  await T.evaluate(async () => {
    await A.cpone && 0;
    cpOpen({ pre: 'g2', dest: 'me' });
  });
  await T.evaluate(() => A.cpgo());
  await T.waitForTimeout(700);
  await T.evaluate(() => {
    S.prefs.spc = 'me';
    openSong('g2__me');
    provModal();
  });
  await T.waitForTimeout(300);
  const pv = await T.evaluate(() => document.querySelector('#modal').textContent);
  ok(/Version modifiée de/.test(pv) && /Deux de Chorale — Chorale/.test(pv) && /Max/.test(pv) && /Ouvrir/.test(pv), 'Provenance : famille, source directe, dernière copie, contributeurs, Ouvrir');
  await shot(T, 'telephone-provenance.png');
  await T.evaluate(() => document.querySelector('#modal [data-a="provopen"]').click());
  await T.waitForTimeout(300);
  ok((await T.evaluate(() => S.cur)) === 'g2', 'Ouvrir va à la version source');
  // source supprimée : mention
  await T.evaluate(() => {
    GONE.g9 = { at: Date.now(), sp: 'grpa', id: 'g9', t: 'x' };
    openSong('g2__me');
    const s = cur();
    s.up = { s: 'grpa', id: 'g9', u: 5 };
    provModal();
  });
  ok(await T.evaluate(() => /source supprimée le/.test(document.querySelector('#modal').textContent)), 'Provenance : « source supprimée le … »');
  await T.evaluate(() => closeModal());

  // ---------- Déplacer en masse : 300 chansons perso vers Chorale ----------
  const N = 300;
  await put(
    T,
    Array.from({ length: N }, (_, i) => mk('m' + i, 'Masse ' + i, 'm' + i, 'me'))
  );
  await T.evaluate(() => {
    S.prefs.spc = 'me';
    show('search');
  });
  await T.waitForTimeout(500);
  await T.evaluate(() => A.shmenu());
  await T.waitForTimeout(300);
  ok(await T.evaluate(() => !!document.querySelector('#modal [data-a="cpbulk"]')), 'recherche : « Copier ou déplacer plusieurs chansons… » dans le menu ⋯ (RE1)');
  await T.evaluate(() => closeModal());
  await shot(T, 'telephone-recherche-copier.png');
  await T.evaluate(() => A.cpbulk());
  await T.waitForTimeout(400);
  await T.evaluate(() => {
    CP.dest = 'grpa';
    CP.mode = 'move';
    cpRender();
  });
  await T.waitForTimeout(400);
  ok(await T.evaluate(() => !!document.querySelector('#modal .cpm') && /Déplacer vers Chorale/.test(document.querySelector('#modal h2').textContent)), 'mode Déplacer proposé (depuis Perso)');
  await T.evaluate(() => A.cpall());
  await T.waitForTimeout(400);
  // « Tout sélectionner » ne coche que ce qui est affiché ; on coche les 300 par la sélection
  await T.evaluate(() => {
    CP.sel.clear();
    for (const s of S.songs.values()) if (/^m\d+$/.test(s.id)) CP.sel.add(s.id);
    CP.P.update();
    cpChrome();
  });
  ok(/Déplacer 300 chansons vers Chorale/.test(await T.textContent('#cpnext')), 'bouton « Déplacer 300 chansons vers Chorale »');
  await shot(T, 'telephone-deplacer.png');
  await T.evaluate(() => A.cpgo());
  await T.waitForTimeout(300);
  ok(await T.evaluate(() => /Déplacer 300 chansons/.test(document.querySelector('#modal').textContent)), 'confirmation du déplacement');
  // lancé puis interrompu après un lot
  await T.evaluate(() => {
    A.mok();
    setTimeout(() => A.cpstop(), 60);
  });
  await T.waitForFunction(() => !CPJ, null, { timeout: 30000 });
  const mid = await T.evaluate(async () => {
    const j = await DB.get('meta', 'cpjob');
    return { done: j && j.done, n: S.songs.size && [...S.songs.keys()].filter(i => /^m\d+__grpa$/.test(i)).length };
  });
  ok(mid.done > 0 && mid.done < N && mid.n === mid.done, 'interrompu après ' + mid.done + ' chansons : travail gardé (' + mid.n + ' déplacées)');
  await T.reload();
  await T.waitForTimeout(1000);
  ok((await signIn(T, 'max')) === 'ok', 'reconnexion après interruption');
  await T.waitForSelector('#modal [data-a="cpresume"]', { timeout: 15000 });
  await shot(T, 'telephone-reprise.png');
  await T.evaluate(() => A.cpresume());
  await T.waitForTimeout(400);
  await shot(T, 'telephone-progression.png');
  await T.waitForFunction(() => !CPJ && $('#modal').hidden, null, { timeout: 60000 });
  const fin = await T.evaluate(async () => ({
    cop: [...S.songs.keys()].filter(i => /^m\d+__grpa$/.test(i)).length,
    perso: [...S.songs.keys()].filter(i => /^m\d+$/.test(i)).length,
    refs: [...S.refs.values()].filter(r => r.sp === 'me' && /^m\d+$/.test(r.fam) && r.f).length,
    job: await DB.get('meta', 'cpjob')
  }));
  ok(fin.cop === N && fin.perso === 0 && fin.refs === N && !fin.job, `déplacement repris et terminé : ${fin.cop} copies, ${fin.refs} renvois, plus de travail en attente`);
  ok(await T.evaluate(() => famVersion('m7', 'me').ref === 'me' && famVersion('m7', 'me').s.id === 'm7__grpa'), 'chaque chanson déplacée est suivie (Perso montre la version de Chorale)');
  for (let i = 0; i < 30 && (await count('groups/grpa/songs')) < N + 5; i++) await settle(T, 8000);
  const n1 = await count('groups/grpa/songs');
  ok(n1 >= N, 'Chorale a reçu les copies en ligne (' + n1 + ' documents)');
  ok(/"ref"/.test((await raw('users/' + USERS.max.uid + '/songs/m5'))?.j || ''), 'en ligne, l’ancienne chanson perso est remplacée par un renvoi');

  // ---------- listes : entrées indisponibles, copie vers un groupe ----------
  await T.evaluate(async () => {
    S.refs.set('grpb/o2', { sp: 'grpb', fam: 'o2', ref: { s: 'officiel', id: 'o2__officiel' }, u: 1 });
    await saveList({ id: 'lq', name: 'Liste Quartet', sp: 'grpb', songIds: ['o1', 'o2', 'ghost'], lab: { o2: 'Officielle deux — Test', ghost: 'Chanson fantôme — Test' }, created: 1 });
    await delSong('o2__officiel');
    S.curList = 'lq';
    show('list');
  });
  await T.waitForTimeout(400);
  const rowsG = await T.evaluate(() => [...document.querySelectorAll('#v-list .lrow.gone')].map(l => l.textContent.replace(/\s+/g, ' ').trim()));
  ok(rowsG.length === 2 && /retirée du catalogue/.test(rowsG[0]) && /Officielle deux/.test(rowsG[0]), 'liste : entrée indisponible avec son titre et la raison « retirée du catalogue »');
  ok(/seulement sur l’appareil de l’auteur/.test(rowsG[1]) && /fantôme/.test(rowsG[1]), 'liste de groupe : « seulement sur l’appareil de l’auteur »');
  await shot(T, 'telephone-liste-indisponible.png');
  await T.evaluate(() => A.lsmenu({ dataset: { i: '1' } }));
  ok(await T.evaluate(() => !!document.querySelector('#modal [data-a="lkeep"]') && !!document.querySelector('#modal [data-a="lrm"]')), 'menu de l’entrée : Garder une copie dans le groupe (Admin) et Retirer de la liste');
  await T.evaluate(() => A.lkeep({ dataset: { i: '1' } }));
  await T.waitForTimeout(600);
  ok(await T.evaluate(() => { const s = S.songs.get('o2__grpb'); return !!s && s.up && s.up.id === 'o2__officiel' && !S.refs.has('grpb/o2'); }), '§ 6.6 groupe : copie gardée dans Quartet (o2__grpb), le renvoi disparaît');
  ok(await T.evaluate(() => !document.querySelector('#v-list .lrow.gone .a1') || !/retirée du catalogue/.test(document.querySelector('#v-list').textContent)), 'l’entrée redevient disponible');
  // § 6.6 perso : l'originale d'un groupe disparaît en ligne, le renvoi perso devient une adaptation perso
  await env.withSecurityRulesDisabled(async c => {
    await setDoc(doc(c.firestore(), 'groups/grpa/songs/g3'), { j: '', u: Date.now() + 100000, d: true, p: 1000, by: 'max@test.fr', su: new Date() });
  });
  for (let i = 0; i < 8 && !(await T.evaluate(() => S.songs.has('g3__me'))); i++) await settle(T, 8000);
  ok(await T.evaluate(() => !S.songs.has('g3') && S.songs.has('g3__me') && !S.refs.has('me/g3')), '§ 6.6 perso : le renvoi perso devient l’adaptation perso g3__me');
  ok(await T.evaluate(() => S.songs.get('g3__me').title === 'Trois de Chorale' && S.songs.get('g3__me').up.id === 'g3'), 'elle garde la dernière version connue');
  // ajout à une liste de groupe d'une famille absente du groupe : copie proposée
  await T.evaluate(async () => {
    await saveList({ id: 'la', name: 'Liste Chorale', sp: 'grpa', songIds: [], lab: {}, created: 1 });
    S.curList = 'la';
    show('list');
    S.addId = 'pz';
    A.mtoggle({ dataset: { id: 'la' } });
  });
  await T.waitForTimeout(300);
  ok(await T.evaluate(() => /n’est pas dans Chorale/.test((document.querySelector('#modal .mq') || { textContent: '' }).textContent)), 'liste de groupe : copie proposée pour une famille absente du groupe');
  await shot(T, 'telephone-liste-copie-groupe.png');
  await T.evaluate(() => A.mok());
  await T.waitForTimeout(500);
  ok(await T.evaluate(() => S.songs.has('pz__grpa') && S.lists.get('la').songIds.includes('pz')), 'copie faite dans Chorale et chanson ajoutée à la liste');

  // ---------- autres tailles : tablette et ordinateur ----------
  for (const [vp, tag] of [['tab', 'tablette'], ['pc', 'ordinateur']]) {
    await T.setViewportSize({ width: VP[vp][0], height: VP[vp][1] });
    await T.waitForTimeout(500);
    await T.evaluate(() => {
      S.prefs.spc = 'grpa';
      openSong('g1');
      cpOpen({ pre: 'g1', dest: 'grpb' });
    });
    await T.waitForTimeout(500);
    await shot(T, tag + '-copier-vers.png');
    await T.evaluate(() => {
      closeModal();
      openSong('g1');
      verMenu();
    });
    await T.waitForTimeout(300);
    await shot(T, tag + '-menu-versions.png');
    await T.evaluate(() => {
      closeModal();
      S.curList = 'lq';
      show('list');
    });
    await T.waitForTimeout(300);
    await shot(T, tag + '-liste-indisponible.png');
  }
  await T.setViewportSize({ width: VP.tel[0], height: VP.tel[1] });

  const errs = all.flatMap(p => p.errs).filter(e => !/permission|PERMISSION|Missing or insufficient|net::|Failed to load resource/.test(e));
  ok(!errs.length, 'aucune erreur de page' + (errs.length ? ' : ' + errs.slice(0, 4).join(' | ') : ''));
  await b.close();
  await env.cleanup();
  process.exit(process.exitCode || 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
