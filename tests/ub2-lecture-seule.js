/* UB2 (specs 5.11, § 3) : chanson d'un compte ou d'un groupe ouverte en lecture seule dans la vue Chanson. Avec
   l'émulateur et les vraies règles : émulateur lancé (tests/LISEZMOI.md), dépôt servi sur le port 8765, puis
   NODE_PATH=… node tests/ub2-lecture-seule.js.
   Max a lui-même une chanson « e1 » (même identifiant qu'une création d'Edith), ouverte dans un onglet. Visite de la
   version modifiée d'Edith (couche perso : favori, +2, une annotation ; historique en ligne de 2 versions) : étiquette,
   ligne de sa couche perso, aucune entrée retirée visible (outils, volet, menu ⋯, menu de l'étiquette), chaque
   action retirée refusée, tous les outils touchés (transposition, +2, tempo, taille, défilement, métronome, vue,
   apprentissage, analyse, raccourcis), versions en ligne, provenance, comparer ; puis IndexedDB, S.songs, S.hist,
   S.tabs, la file d'envoi et les écritures inchangés, réglages rendus, retour à la page au même défilement.
   Publier au catalogue depuis la vue. Chanson d'un groupe, chanson vide. Captures dans CAP (par défaut /tmp/ub2). */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, Timestamp } = require('firebase/firestore');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/ub2';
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
/* état de l'appareil : IndexedDB (chansons, listes, versions, meta), S.songs, S.hist, S.tabs, file d'envoi */
const snap = page =>
  page.evaluate(async () => {
    await new Promise(r => setTimeout(r, 900)); // persoSave et autres écritures différées
    const all = st =>
      new Promise(res => {
        const rq = indexedDB.open(DB.name || 'songbook');
        rq.onsuccess = () => {
          const db = rq.result;
          if (!db.objectStoreNames.contains(st)) return res(null);
          const out = [],
            c = db.transaction(st, 'readonly').objectStore(st).openCursor();
          c.onsuccess = () => {
            const x = c.result;
            if (!x) return res(JSON.stringify(out));
            out.push([x.key, x.value]);
            x.continue();
          };
          c.onerror = () => res('err');
        };
        rq.onerror = () => res('err');
      });
    const meta = JSON.parse((await all('meta')) || '[]').filter(([k]) => !['cloud', 'oc:me', 'oc:officiel'].includes(String(k)) && !/^oc:/.test(String(k)));
    return {
      songs: await all('songs'),
      lists: await all('lists'),
      versions: await all('versions'),
      meta: JSON.stringify(meta),
      mem: JSON.stringify([...S.songs.entries()].map(([k, s]) => [k, strip(s)])),
      perso: JSON.stringify([...S.perso.entries()]),
      hist: JSON.stringify(S.hist.map(h => h.id)),
      tabs: JSON.stringify(S.tabs.map(t => [t.id, t.pin])),
      cur: S.cur,
      w: CL.ops.w,
      fly: CL.fly.size,
      ix: IX.has('e1') ? 'e1' : '',
      font: S.prefs.font
    };
  });
const NO = 'edit infoopen addto fav pin annot annpick anndel annpickx sharesong dupsong delsong cpone cpfollow glock versions revback provmenu vprop catprop adcmp adpull fillpaste fillsave nexttodo swtab cltab spkeep spforget cxfav cxlist cxedit cfopen ankey anfix'.split(' ');
/* entrées retirées visibles dans un conteneur */
const visibleNo = (page, sel) =>
  page.evaluate(
    ({ sel, NO }) =>
      [...document.querySelectorAll(sel + ' [data-a]')]
        .filter(b => b.offsetParent !== null || b.getClientRects().length)
        .map(b => b.dataset.a)
        .filter(a => NO.includes(a)),
    { sel, NO }
  );

/* ---------- jeu de données ---------- */
const part = (t, c = 'Am') => [{ id: 'p1', name: 'Couplet', type: 'couplet', lines: [{ id: 'l1', k: 'l', text: t, ch: [{ i: 0, c }] }, { id: 'l2', k: 'l', text: t + ' suite', ch: [{ i: 0, c: 'G' }] }] }];
const song = (id, title, t, extra = {}) => ({ id, title, artist: 'Les Tests', parts: part(t), fam: id.split('__')[0], ...extra });
const T0 = Date.now() - 3600000;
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
  const eo1 = song('o1__me', 'Officielle un', 'paroles modifiées', { key: 'D', up: { s: 'officiel', id: 'o1__officiel', u: OFF_U }, ctb: [{ n: 'Edith', k: 'adapte' }] });
  const ED_SONGS = [
    ['o1__me', { ...eo1, perso: { fav: true, shift: 2, ann: [{ id: 'a1', lid: 'l1', note: 'respirer ici' }] } }],
    ['e1', song('e1', 'Création d’Edith', 'création un')],
    ['e2', song('e2', 'Dupliquée d’Edith', 'copie', { from: { s: 'me', id: 'e1' } })],
    ['e3', { id: 'e3', title: 'Grille à venir', artist: 'Les Tests', fam: 'e3', parts: [{ id: 'p1', name: 'Couplet', type: 'couplet', lines: [] }] }],
    ['o9', { ref: { s: 'officiel', id: 'o9__officiel' } }]
  ];
  await env.withSecurityRulesDisabled(async c => {
    const f = c.firestore();
    for (const k of ['ed', 'rd']) await setDoc(doc(f, 'access', USERS[k].uid), { ok: true, email: USERS[k].email, u: 1 });
    await setDoc(doc(f, 'groups/officiel/songs/o1__officiel'), rec(o1, OFF_U, 'max@test.fr', OFF_U));
    // Max : sa propre chanson « e1 » (même identifiant que la création d'Edith)
    await setDoc(doc(f, `users/${SUPER}`), { name: 'Max', email: 'max@test.fr', sync: true, u: T0 });
    await setDoc(doc(f, `users/${SUPER}/songs/e1`), rec(song('e1', 'Ma chanson e1', 'à moi'), T0, 'max@test.fr', T0));
    // Edith
    await setDoc(doc(f, 'users/u_ed'), { name: 'Edith', email: ED, sync: true, u: T0 });
    for (const [id, o] of ED_SONGS) await setDoc(doc(f, 'users/u_ed/songs', id), rec(o, T0 + 10, ED, T0 + 10));
    // historique en ligne de o1__me : deux versions
    await setDoc(doc(f, 'users/u_ed/songs/o1__me/h', String(T0 - 5000)), { j: JSON.stringify({ ...eo1, parts: part('première version') }), u: T0 - 5000, by: ED });
    await setDoc(doc(f, 'users/u_ed/songs/o1__me/h', String(T0 - 2000)), { j: JSON.stringify({ ...eo1, parts: part('deuxième version') }), u: T0 - 2000, by: ED });
    await setDoc(doc(f, 'users/u_ed/lists/l1'), rec({ id: 'l1', name: 'Concert', songIds: ['o1', 'e1'], created: 1, updated: 2 }, T0, ED, T0));
    // Quartet : Max pas membre
    await setDoc(doc(f, 'groups/quartet'), { name: 'Quartet', owner: 'rd@test.fr', m: { 'rd@test.fr': 'a' }, emails: ['rd@test.fr'], u: 1 });
    await setDoc(doc(f, 'groups/quartet/songs/q3'), rec(song('q3', 'Quartet trois', 'trois du quartet'), T0, 'rd@test.fr', T0));
  });

  const b = await chromium.launch();
  const MX = await device(b, 'MX', 'tel');
  ok((await signIn(MX, 'max')) === 'ok', 'super admin connecté');
  ok(await waitFor(MX, () => S.songs.has('o1__officiel') && S.songs.has('e1') && CL.ready.officiel && CL.ready.officiel.s, null, 20000), 'Officiel et sa chanson e1 sur l’appareil');
  await MX.evaluate(() => openSong('e1'));
  await MX.waitForTimeout(400);
  const before = await snap(MX);
  ok(before.tabs.includes('e1') && before.cur === 'e1', 'sa chanson e1 ouverte dans un onglet');
  ok(await enter(MX), 'mode administration');
  ok(await openEdith(MX), 'page « Chansons d’Edith »');
  await MX.evaluate(() => window.scrollTo(0, 120));
  const y0 = await MX.evaluate(() => window.scrollY);

  // ---------- ouverture ----------
  await MX.click('#v-adm .spres [data-a=spgo][data-id="o1__me"]');
  ok(await waitFor(MX, () => S.view === 'song' && S.vis && S.vis.id === 'o1__me'), 'toucher une chanson : vue Chanson en visite');
  const V = await MX.evaluate(() => ({
    t: $('#songc .vtag').textContent,
    p: ($('#songc .vperso') || {}).textContent || '',
    bar: $('#admb').textContent,
    ttlBtn: !!$('#songc [data-a=infoopen]'),
    tabs: $('#tbar').innerHTML.trim(),
    body: $('#songc').textContent,
    shift: cur().shift || 0,
    fav: !!$('#songc .pill.acc .i') && /Favori/.test([...document.querySelectorAll('#songc .meta .pill')].map(e => e.textContent).join()),
    nav: ($('#nav button.on') || {}).dataset ? $('#nav button.on').dataset.k : ''
  }));
  ok(V.t === 'Perso d’Edith · version modifiée d’Officiel', 'étiquette : ' + V.t);
  ok(/Favori/.test(V.p) && /la joue en/.test(V.p) && /\+2/.test(V.p) && /1 annotation/.test(V.p), 'ligne de sa couche perso : ' + V.p);
  ok(/Chansons d’Edith/.test(V.bar), 'bandeau : ' + V.bar.trim());
  ok(!V.ttlBtn && !V.tabs, 'titre non cliquable, pas d’onglets');
  ok(V.shift === 0 && /paroles modifiées/.test(V.body) && /respirer ici/.test(V.body), 'ouverte telle qu’enregistrée (pas de +2), annotation affichée (Q2)');
  ok(!V.fav, 'pas de pastille Favori de Max dans l’en-tête');
  ok(V.nav === 'users', 'onglet Utilisateurs allumé');
  await shot(MX, 'telephone-chanson-visite.png');

  // ---------- aucune entrée retirée visible ----------
  ok((await visibleNo(MX, '#songc')).length === 0, 'en-tête : aucune entrée retirée');
  await MX.click('#songc .sbx');
  ok(await waitFor(MX, () => !$('#tools').hidden), 'outils ouverts');
  const tl = await visibleNo(MX, '#tools');
  ok(tl.length === 0 && (await MX.evaluate(() => !!$('#tools [data-a=vispub]') && !!$('#tools [data-a=vermenu]'))), 'outils : Publier au catalogue et Sa version…, rien de retiré (' + tl.join() + ')');
  await shot(MX, 'telephone-outils-visite.png');
  await MX.click('#tools [data-a=smenu]');
  const sm = await visibleNo(MX, '#modal');
  const smt = await MX.textContent('#modal');
  ok(sm.length === 0 && /Versions en ligne/.test(smt) && /Comparer avec la source/.test(smt) && /Provenance/.test(smt) && !/Annoter|Dupliquer|Supprimer|Envoyer/.test(smt), 'menu ⋯ : entrées de la visite, rien de retiré (' + sm.join() + ')');
  await MX.evaluate(() => closeModal());
  await MX.click('#songc [data-a=vermenu]');
  const vm = await MX.textContent('#modal');
  ok((await visibleNo(MX, '#modal')).length === 0 && /Publier au catalogue/.test(vm) && /Comparer avec la source/.test(vm) && /Ouvrir au catalogue/.test(vm) && /Versions en ligne/.test(vm) && /Provenance/.test(vm), 'menu de l’étiquette : ' + vm.replace(/\s+/g, ' ').slice(0, 160));
  ok(!/Proposer|Récupérer|Revenir à la version de|liée\)/.test(vm), 'menu de l’étiquette : ni Proposer, ni Récupérer, ni Revenir, ni Ajouter à Perso');
  await shot(MX, 'telephone-menu-etiquette.png');
  await MX.evaluate(() => closeModal());

  // ---------- chaque action retirée est refusée ----------
  const refused = await MX.evaluate(async NO => {
    const bad = [];
    for (const a of NO) {
      const b = document.createElement('button');
      b.dataset.a = a;
      b.dataset.id = 'o1__me';
      b.dataset.i = '0';
      $('#songc').appendChild(b);
      b.click();
      await new Promise(r => setTimeout(r, 30));
      b.remove();
      if (S.view !== 'song' || !S.vis || !$('#modal').hidden || S.annot) bad.push(a);
      closeModal();
      S.annot = false;
      if (S.view !== 'song') show('song');
    }
    return bad;
  }, NO);
  ok(refused.length === 0, 'chaque action retirée est refusée (' + refused.join() + ')');

  // ---------- tous les outils ----------
  const T = await MX.evaluate(async () => {
    const w = () => new Promise(r => setTimeout(r, 60));
    const click = async a => {
      const b = document.createElement('button');
      b.dataset.a = a;
      $('#songc').appendChild(b);
      b.click();
      b.remove();
      await w();
    };
    const out = {};
    await click('vistr');
    out.tr = cur().shift;
    await click('vistr');
    out.tr0 = cur().shift;
    await click('tup');
    await click('tup');
    await click('tdown');
    out.up = cur().shift;
    await click('reset');
    closeModal();
    await click('bup');
    await click('bdown');
    await click('bup');
    out.bpm = cur().bpm;
    await click('fup');
    await click('fup');
    out.font = S.prefs.font;
    await click('scroll');
    await click('sup');
    await click('sdown');
    await click('scroll');
    await click('met');
    await click('met');
    await click('learn');
    await click('learn');
    await click('anopen');
    closeModal();
    await click('headfold');
    await click('headfold');
    await click('foldall');
    await click('foldall');
    await click('fsopen');
    closeModal();
    // raccourcis clavier : / (resterait en mode administration), Ctrl+S, c, Échap
    for (const k of [{ key: '/' }, { key: 's', ctrlKey: true }, { key: 'c' }, { key: 'Escape' }]) {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { ...k, bubbles: true }));
      await w();
    }
    out.view = S.view;
    out.adm = S.adm;
    out.vis = !!S.vis;
    return out;
  });
  ok(T.tr === 2 && T.tr0 === 0 && T.up === 1, 'transposition (+2 de sa couche, − +) sur la copie en mémoire');
  ok(T.font >= 2 && T.view === 'song' && T.adm && T.vis, 'taille, tempo, défilement, métronome, apprentissage, analyse, raccourcis : toujours en visite');
  await MX.evaluate(() => {
    S.tools = false;
    rSong();
    rTools();
  });

  // ---------- versions en ligne ----------
  await MX.click('#songc [data-a=vermenu]');
  await MX.click('#modal [data-a=visvers]');
  ok(await waitFor(MX, () => $$('#visvl [data-a=visver]').length === 2), 'Versions en ligne : 2 versions lues à la demande');
  await MX.click('#modal [data-a=visver][data-i="1"]');
  ok(await waitFor(MX, () => /première version/.test($('#songc').textContent) && /version du/.test($('#songc .vtag').textContent)), 'une version ouverte en lecture seule');
  await MX.click('#songc [data-a=vermenu]');
  ok(/Revenir à la version d’Edith/.test(await MX.textContent('#modal')), 'Revenir à la version d’Edith');
  await MX.click('#modal [data-a=visnow]');
  ok(await waitFor(MX, () => /paroles modifiées/.test($('#songc').textContent) && !S.vis.alt), 'retour à la version actuelle');
  await MX.evaluate(() => A.visvers());
  await MX.click('#modal [data-a=visvcmp][data-i="0"]');
  ok(await waitFor(MX, () => !!S.df && /deuxième version|paroles modifiées/.test($('#admpg').textContent)), 'Comparer une version à la version actuelle (en page, UB3)');
  await MX.evaluate(() => A.admpgback());
  await waitFor(MX, () => S.view === 'song' && S.vis);

  // ---------- comparer, provenance ----------
  await MX.evaluate(() => A.viscmp());
  ok(await waitFor(MX, () => !!S.df && /Officiel/.test($('#admpg').textContent)), 'Comparer avec la source (en page, UB3)');
  await MX.evaluate(() => A.admpgback());
  await waitFor(MX, () => S.view === 'song' && S.vis);
  await MX.evaluate(() => A.visprov());
  const pv = await MX.textContent('#modal');
  ok(/Version modifiée de/.test(pv) && /Officielle un — Officiel/.test(pv) && /Dans ses listes/.test(pv) && /Concert/.test(pv) && /Détails techniques/.test(pv) && /o1__me/.test(pv), 'Provenance : source, Dans ses listes, Détails techniques');
  await MX.evaluate(() => ($('#modal details').open = true));
  await shot(MX, 'telephone-provenance.png');
  await MX.evaluate(() => closeModal());

  // ---------- retour : rien n'a bougé ----------
  await MX.click('#admb [data-a=visback]');
  ok(await waitFor(MX, () => S.view === 'adm' && !S.vis && ADM.lib && ADM.lib.id === 'u_ed'), '‹ Chansons d’Edith : retour à la page');
  await MX.waitForTimeout(200);
  const y1 = await MX.evaluate(() => window.scrollY);
  ok(Math.abs(y1 - y0) < 4, `même défilement (${y0} → ${y1})`);
  const after = await snap(MX);
  for (const k of ['songs', 'lists', 'versions', 'meta', 'mem', 'perso', 'hist', 'tabs', 'cur', 'font', 'ix'])
    ok(after[k] === before[k], `inchangé après la visite : ${k}`);
  ok(after.w === before.w && after.fly === 0, `file d’envoi et écritures inchangées (${before.w} → ${after.w})`);
  const mine = await raw(`users/${SUPER}/songs/e1`);
  ok(mine && JSON.parse(mine.j).title === 'Ma chanson e1', 'sa chanson e1 en ligne intacte');

  // ---------- quitter le mode pendant une visite ----------
  await MX.click('#v-adm .spres [data-a=spgo][data-id="e2"]');
  await waitFor(MX, () => S.vis && S.vis.id === 'e2');
  ok(/Perso d’Edith · dupliquée/.test(await MX.textContent('#songc .vtag')), 'étiquette d’une dupliquée');
  await MX.evaluate(() => A.fup({}));
  await MX.click('#admb [data-a=admquit]');
  ok(await waitFor(MX, () => S.view === 'more' && !S.vis && !S.adm), 'Quitter pendant une visite : visite oubliée');
  ok((await MX.evaluate(() => S.prefs.font)) === before.font, 'taille du texte rendue');
  ok(await enter(MX), 'mode administration (de nouveau)');
  ok(await openEdith(MX), 'page d’Edith relue');

  // ---------- chanson vide ----------
  await MX.click('#v-adm .spres [data-a=spgo][data-id="e3"]');
  ok(await waitFor(MX, () => S.vis && S.vis.id === 'e3'), 'chanson vide ouverte');
  const ev = await MX.evaluate(() => ({ f: !!$('#songc #filly'), t: $('#songc').textContent, a: [...document.querySelectorAll('#songc [data-a]')].map(b => b.dataset.a) }));
  ok(/Grille à compléter/.test(ev.t) && !ev.a.includes('fillpaste') && !ev.a.includes('fillsave') && !ev.f, 'chanson vide : seulement « Grille à compléter »');
  await MX.click('#admb [data-a=visback]');
  await waitFor(MX, () => S.view === 'adm');

  // ---------- Publier au catalogue depuis la vue ----------
  await MX.click('#v-adm .spres [data-a=spgo][data-id="e1"]');
  ok(await waitFor(MX, () => S.vis && S.vis.id === 'e1' && /Création d’Edith/.test($('#songc').textContent)), 'création d’Edith « e1 » (même identifiant que sa chanson)');
  ok(/Perso d’Edith · création/.test(await MX.textContent('#songc .vtag')), 'étiquette d’une création');
  await MX.evaluate(() => A.vispub());
  ok(await waitFor(MX, () => /avec Edith comme créateur/.test($('#modal').textContent)), 'Publier au catalogue : confirmation');
  await MX.click('#modal [data-a="mok"]');
  await MX.waitForTimeout(800);
  await MX.evaluate(async () => {
    for (let i = 0; i < 4; i++) {
      await clAll();
      await new Promise(r => setTimeout(r, 1500));
    }
  });
  const pub = await raw('groups/officiel/songs/e1__officiel');
  ok(pub && JSON.parse(pub.j).title === 'Création d’Edith', 'e1 publiée au catalogue');
  ok(await MX.evaluate(() => S.view === 'song' && !!S.vis && !!offOf('e1')), 'la vue reste ouverte');
  await MX.click('#songc [data-a=vermenu]');
  ok(/Ouvrir au catalogue/.test(await MX.textContent('#modal')) && /passages choisis/.test(await MX.textContent('#modal')), 'étiquette : Ouvrir au catalogue, publier des passages ensuite');
  const mine2 = await MX.evaluate(() => S.songs.get('e1') && S.songs.get('e1').title);
  ok(mine2 === 'Ma chanson e1', 'sa chanson e1 intacte sur l’appareil');
  await MX.click('#modal [data-a=visoff]');
  ok(await waitFor(MX, () => S.view === 'song' && !S.vis && S.cur === 'e1__officiel' && /Catalogue/.test($('#admb').textContent)), 'Ouvrir au catalogue : page Catalogue (bandeau ‹ Catalogue)');
  await MX.click('#admb [data-a=admback]');
  await waitFor(MX, () => S.view === 'adm');

  // ---------- groupe ----------
  await MX.click('#nav [data-k=groups]');
  await waitFor(MX, () => ADM.gl.st === 'ok' && !!$('[data-a=admgrp][data-id=quartet]'));
  await MX.click('[data-a=admgrp][data-id=quartet]');
  await waitFor(MX, () => ADM.lib && ADM.lib.st === 'ok' && !!$('#v-adm .spres li'));
  await MX.click('#v-adm .spres [data-a=spgo][data-id="q3"]');
  ok(await waitFor(MX, () => S.vis && S.vis.id === 'q3'), 'chanson du groupe ouverte');
  const gv = await MX.evaluate(() => ({ t: $('#songc .vtag').textContent, p: !!$('#songc .vperso'), bar: $('#admb').textContent, nav: $('#nav button.on').dataset.k }));
  ok(gv.t === 'Quartet · création du groupe' && !gv.p && /Chansons de Quartet/.test(gv.bar) && gv.nav === 'groups', 'groupe : ' + gv.t + ' · ' + gv.bar.trim());
  await MX.click('#admb [data-a=visback]');

  // ---------- captures : tablette (sombre) et ordinateur ----------
  for (const [vp, sc, nm] of [
    ['tab', 'dark', 'tablette'],
    ['pc', 'light', 'ordinateur']
  ]) {
    const P = await device(b, nm, vp, sc);
    await signIn(P, 'max');
    await waitFor(P, () => S.songs.has('o1__officiel'), null, 20000);
    await enter(P);
    await openEdith(P);
    await P.click('#v-adm .spres [data-a=spgo][data-id="o1__me"]');
    await waitFor(P, () => S.vis && S.view === 'song');
    await P.waitForTimeout(400);
    const rl = await visibleNo(P, '#rail');
    ok(rl.length === 0 && (await P.evaluate(() => !!$('#rail [data-a=vispub]'))), `${nm} : volet Outils sans entrée retirée, Publier au catalogue (${rl.join()})`);
    await shot(P, `${nm}-chanson-visite.png`);
    await P.click('#songc [data-a=vermenu]');
    await P.waitForTimeout(200);
    await shot(P, `${nm}-menu-etiquette.png`);
    await P.evaluate(() => closeModal());
    await P.click('#songc .sb', { button: 'right' });
    await P.waitForTimeout(200);
    ok((await visibleNo(P, '#modal')).length === 0 && /Versions en ligne/.test(await P.textContent('#modal')), `${nm} : clic droit, menu de la visite`);
    await P.evaluate(() => closeModal());
    ok(P.errs.length === 0, `${nm} : erreurs de page : ${P.errs.join(' | ') || 'aucune'}`);
  }
  ok(MX.errs.length === 0, 'erreurs de page : ' + (MX.errs.join(' | ') || 'aucune'));
  await b.close();
  await env.cleanup();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
