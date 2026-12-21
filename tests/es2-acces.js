/* ES2 (specs 5.0, § 3.3, 4, 9.1, 10.3) : demande d'accès, Administration, découverte des groupes, rôles dans
   l'app, Détails techniques réservés. Avec l'émulateur et les vraies règles (firestore.rules) :
   émulateur lancé (tests/LISEZMOI.md), dépôt servi sur le port 8765, puis
   NODE_PATH=… node tests/es2-acces.js   (@firebase/rules-unit-testing et firebase, depuis npm, pour préparer
   la base sans les règles). Captures dans CAP (par défaut /tmp/es2). */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, getDocs, collection } = require('firebase/firestore');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/es2';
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
  // comptes avec adresse vérifiée (comme un compte Google)
  for (const u of Object.values(USERS)) {
    const r = await fetch(
      'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-melod/accounts',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
        body: JSON.stringify({
          localId: u.uid,
          email: u.email,
          password: PW,
          emailVerified: true,
          displayName: u.name
        })
      }
    );
    if (!r.ok) throw new Error('compte ' + u.email + ' : ' + (await r.text()));
  }
  // base préparée sans les règles ; les vraies règles sont chargées dans l'émulateur
  const env = await initializeTestEnvironment({
    projectId: 'demo-melod',
    firestore: {
      host: '127.0.0.1',
      port: 8080,
      rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8')
    }
  });
  const part = t => [
    { id: 'p1', name: 'Couplet', type: 'couplet', lines: [{ id: 'l1', k: 'l', text: t, ch: [] }] }
  ];
  const sdoc = (id, title, t, by) => ({
    j: JSON.stringify({ id, title, artist: 'Groupe', parts: part(t), fam: id }),
    u: 1000,
    d: false,
    p: 0,
    by,
    su: new Date()
  });
  await env.withSecurityRulesDisabled(async c => {
    const f = c.firestore();
    for (const k of ['ed', 'rd'])
      await setDoc(doc(f, 'access', USERS[k].uid), { ok: true, email: USERS[k].email, u: 1 });
    await setDoc(doc(f, 'groups/grpa'), {
      name: 'Groupe A',
      owner: 'max@test.fr',
      m: { 'max@test.fr': 'a', 'ed@test.fr': 'e', 'rd@test.fr': 'r' },
      emails: ['max@test.fr', 'ed@test.fr', 'rd@test.fr'],
      u: 1
    });
    await setDoc(doc(f, 'groups/grpb'), {
      name: 'Groupe B',
      owner: 'ed@test.fr',
      m: { 'ed@test.fr': 'a', 'rd@test.fr': 'e', 'nouveau@test.fr': 'r' },
      emails: ['ed@test.fr', 'rd@test.fr', 'nouveau@test.fr'],
      u: 1
    });
    await setDoc(
      doc(f, 'groups/grpa/songs/ga1'),
      sdoc('ga1', 'Chanson du groupe A', 'groupe A', 'max@test.fr')
    );
    await setDoc(doc(f, 'groups/grpa/songs/ga2'), sdoc('ga2', 'Deuxième chanson A', 'deux', 'max@test.fr'));
    await setDoc(
      doc(f, 'groups/grpb/songs/gb1'),
      sdoc('gb1', 'Chanson du groupe B', 'groupe B', 'ed@test.fr')
    );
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
      o = (await getDocs(collection(c.firestore(), p))).docs.map(d => d.id);
    });
    return o;
  };

  const b = await chromium.launch();

  // ---------- nouveau compte : demande d'accès ----------
  const NW = await device(b, 'NW');
  await NW.evaluate(async () => {
    const s = normalizeSong({ id: 'nw1', title: 'Ma chanson locale', artist: 'Moi', parts: [] });
    await saveSong(s);
  });
  let st = await signIn(NW, 'nw');
  await NW.waitForTimeout(1500);
  ok(st === 'wait', 'nouveau compte : accès en attente (' + st + ')');
  const rq = await raw('requests/u_nw');
  ok(
    rq && rq.email === 'nouveau@test.fr' && rq.name === 'Nina' && rq.prov,
    'requests/{uid} écrit à la première connexion'
  );
  ok((await rawCol('users/u_nw/songs')).length === 0, 'en attente : rien n’est envoyé en ligne');
  ok(
    await NW.evaluate(() => S.songs.has('nw1') && !LIBS.includes('grpb')),
    'en attente : l’app reste locale (chanson gardée, pas de groupe)'
  );
  await goMore(NW, 'compte');
  ok(
    await NW.evaluate(() => !!document.querySelector('.accst.wait')),
    'Plus › Compte : « Demande d’accès en attente »'
  );
  await shot(NW, 'telephone-compte-en-attente.png');
  await goMore(NW, null);
  ok(
    await NW.evaluate(() => !document.querySelector('[data-k=admin]')),
    'Plus : pas d’Administration pour un compte ordinaire'
  );

  // ---------- super admin : pastille et Administration ----------
  const MX = await device(b, 'MX', 'pc');
  st = await signIn(MX, 'max');
  ok(st === 'ok', 'super admin : toujours accepté, sans document access');
  await waitFor(MX, () => CL.reqN === 1);
  await goMore(MX, null);
  ok(
    await MX.evaluate(() => {
      const r = document.querySelector('[data-k=admin] .pbadge'),
        n = document.querySelector('#nav [data-v=more] .nbadge');
      return !!r && /Demandes · 1/.test(r.textContent) && !!n && n.textContent === '1';
    }),
    'pastille « Demandes · 1 » sur Plus et sur Administration'
  );
  await shot(MX, 'ordinateur-plus-pastille.png');
  ok(
    await MX.evaluate(() => !document.querySelector('script[src="js/40-admin.js"]')),
    'js/40-admin.js pas chargé avant l’ouverture'
  );
  await goMore(MX, 'admin');
  await waitFor(MX, () => typeof rAdmin === 'function' && ADM.st === 'ok');
  ok(
    await MX.evaluate(() => {
      const t = $('#v-mset').textContent;
      return /nouveau@test\.fr/.test(t) && /invité dans Groupe B/.test(t);
    }),
    'Administration › Demandes d’accès : la demande, avec « invité dans Groupe B »'
  );
  await shot(MX, 'ordinateur-administration-demandes.png');
  ok(
    await MX.evaluate(() => LIBS.includes('grpa') && spRole('grpa') === 'a'),
    'super admin : Groupe A découvert, propriétaire'
  );
  await goMore(MX, 'apropos');
  ok(
    await MX.evaluate(() => !!document.querySelector('details.tech')),
    'À propos : Détails techniques visibles pour le super admin'
  );

  // accepter : l'appareil du nouveau compte se débloque
  await goMore(MX, 'admin');
  await waitFor(MX, () => typeof ADM === 'object' && ADM.st === 'ok');
  await MX.click('[data-a=admok]');
  await waitFor(MX, () => CL.reqN === 0);
  const ac = await raw('access/u_nw');
  ok(
    ac && ac.ok === true && !(await raw('requests/u_nw')),
    'Accepter : access/{uid} = { ok: true }, demande effacée'
  );
  ok(await MX.evaluate(() => !document.querySelector('#nav [data-v=more] .nbadge')), 'pastille retirée');
  ok(
    await waitFor(NW, () => CL.acc === 'ok' && LIBS.includes('grpb'), null, 15000),
    'nouveau compte : accepté à la synchro suivante, Groupe B découvert'
  );
  await settle(NW);
  ok((await rawCol('users/u_nw/songs')).includes('nw1'), 'accepté : sa chanson locale part en ligne');
  ok(
    await NW.evaluate(() => S.songs.has('gb1') && S.songs.get('gb1').sp === 'grpb'),
    'accepté : chansons du groupe B reçues'
  );

  // ---------- Lecteur : lecture seule ----------
  const RD = await device(b, 'RD');
  st = await signIn(RD, 'rd');
  await settle(RD);
  ok(
    st === 'ok' && (await RD.evaluate(() => LIBS.includes('grpa') && LIBS.includes('grpb'))),
    'découverte : deux groupes synchronisés (plus de melodimt en dur)'
  );
  ok(
    (await RD.evaluate(() => [spRole('grpa'), spRole('grpb')].join())) === 'r,e',
    'rôles lus : Lecteur dans A, Éditeur dans B'
  );
  await RD.evaluate(() => {
    S.prefs.spc = 'grpa'; // recherche sur le groupe : la cible d'enregistrement serait le groupe (AD1, § 6.1)
    openSong('ga1');
  });
  await RD.waitForTimeout(400);
  await RD.evaluate(() => openEditor(S.songs.get('ga1'), false));
  await RD.waitForTimeout(500);
  // depuis AD1 : un Lecteur enregistre dans Perso (adaptation), avec la mention « Proposer au groupe ? »
  ok(
    await RD.evaluate(
      () =>
        !!E &&
        E.tgt.sp === 'me' &&
        E.tgt.why === 'ro' &&
        !!document.querySelector('.banner.ero') &&
        /dans Perso/.test(document.querySelector('[data-a=esave]').textContent)
    ),
    'Lecteur : cible Perso avec la mention, rien vers le groupe'
  );
  await shot(RD, 'telephone-lecteur-lecture-seule.png');
  await RD.evaluate(() => {
    E.leaving = true;
    E = null;
    openSong('ga1');
  });
  // modification interdite faite quand même (ancienne version, autre chemin) : la synchro reprend le groupe
  await RD.evaluate(async () => {
    const s = S.songs.get('ga1');
    s.parts[0].lines[0].text = 'modifié par le lecteur';
    await saveSong(s);
  });
  await settle(RD);
  const g1 = await raw('groups/grpa/songs/ga1');
  ok(JSON.parse(g1.j).parts[0].lines[0].text === 'groupe A', 'Lecteur : rien n’est écrit dans le groupe');
  ok(
    await RD.evaluate(
      () => S.songs.get('ga1').parts[0].lines[0].text === 'groupe A' && CL.grps.get('grpa').st === 'in'
    ),
    'Lecteur : la version du groupe est reprise, et il reste membre'
  );
  ok(
    await RD.evaluate(() => !document.querySelector('details.tech') && techHTML() === ''),
    'Détails techniques cachés à un compte ordinaire'
  );
  await RD.evaluate(() => A.delsong());
  ok(
    await RD.evaluate(() => S.songs.has('ga1') && /admins/.test($('#toast').textContent)),
    'Lecteur : pas de suppression'
  );

  // ---------- Éditeur : modifie, ne supprime pas, ne verrouille pas ----------
  const ED = await device(b, 'ED', 'tab');
  await signIn(ED, 'ed');
  await settle(ED);
  ok(
    await ED.evaluate(() => spRole('grpa') === 'e' && spRole('grpb') === 'a'),
    'Éditeur dans A, admin (propriétaire) de B'
  );
  await ED.evaluate(async () => {
    const s = S.songs.get('ga2');
    s.parts[0].lines[0].text = 'modifié par l’éditeur';
    await saveSong(s);
  });
  await settle(ED);
  ok(
    JSON.parse((await raw('groups/grpa/songs/ga2')).j).parts[0].lines[0].text === 'modifié par l’éditeur',
    'Éditeur : modification envoyée au groupe'
  );
  await ED.evaluate(() => {
    openSong('ga2');
  });
  await ED.waitForTimeout(300);
  await ED.evaluate(() => A.delsong());
  ok(await ED.evaluate(() => S.songs.has('ga2')), 'Éditeur : « Supprimer » refusé dans l’app');
  ok(
    await ED.evaluate(() => grpMenuTiles(S.songs.get('ga2')).length === 0),
    'Éditeur : pas de « Verrouiller »'
  );
  await ED.evaluate(async () => {
    await delSong('ga2');
  });
  await settle(ED);
  ok(
    !(await raw('groups/grpa/songs/ga2')).d && (await ED.evaluate(() => S.songs.has('ga2'))),
    'Éditeur : une suppression faite quand même est annulée (pas de pierre tombale)'
  );
  ok(
    await ED.evaluate(() => grpMenuTiles(S.songs.get('gb1')).length === 1),
    'Admin de B : « Verrouiller » proposé'
  );

  // ---------- accès retiré ----------
  await goMore(MX, 'admin');
  await MX.evaluate(() => {
    ADM.st = 'load';
    rAdmin();
  });
  await waitFor(MX, () => ADM.st === 'ok');
  await MX.click('[data-a=admrm][data-uid=u_nw]');
  await MX.waitForTimeout(300);
  await MX.click('#modal .big.dan, #modal button.dan').catch(() => {});
  await MX.waitForTimeout(800);
  ok((await raw('access/u_nw')).ok === false, 'Retirer l’accès : access/{uid}.ok = false');
  ok(
    await waitFor(NW, () => CL.acc === 'no' && !LIBS.includes('grpb') && S.songs.has('nw1'), null, 15000),
    'accès retiré : plus de groupes ni de synchro, chansons gardées sur l’appareil'
  );
  await goMore(NW, 'compte');
  await shot(NW, 'telephone-compte-acces-refuse.png');
  await goMore(MX, 'admin');
  await MX.waitForTimeout(300);
  await shot(MX, 'ordinateur-administration-comptes.png');
  // captures téléphone et tablette de l'Administration
  const MT = await device(b, 'MT', 'tel');
  await signIn(MT, 'max');
  await goMore(MT, 'admin');
  await waitFor(MT, () => typeof ADM === 'object' && ADM.st === 'ok');
  await shot(MT, 'telephone-administration.png');
  const MB = await device(b, 'MB', 'tab');
  await signIn(MB, 'max');
  await goMore(MB, 'admin');
  await waitFor(MB, () => typeof ADM === 'object' && ADM.st === 'ok');
  await shot(MB, 'tablette-administration.png');
  // hors ligne
  await MB.context().setOffline(true);
  await MB.evaluate(() => {
    rAdmin();
  });
  ok(
    await MB.evaluate(() => /en ligne seulement/.test($('#v-mset').textContent)),
    'hors ligne : « Administration disponible en ligne seulement »'
  );
  await MB.context().setOffline(false);

  const errs = [NW, MX, RD, ED, MT, MB]
    .flatMap(p => p.errs)
    .filter(
      e =>
        !/useEmulator|emulator|Could not reach|WebChannel|PERMISSION_DENIED|permission|400|Failed to load resource/i.test(
          e
        )
    );
  console.log('errors:', errs.slice(0, 20));
  await b.close();
  await env.cleanup();
})();
