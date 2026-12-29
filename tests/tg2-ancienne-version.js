/* TG2 (5.96) : tags disparus à cause d'un appareil resté sur une version d'avant les tags (5.75 et avant).
   Servir le dépôt sur 8765 puis `node tests/tg2-ancienne-version.js` (depuis la racine du dépôt : le test lit
   le acctClean de la 5.75 dans l'historique git pour fabriquer le vrai document qu'elle renvoie).
   Réglages du compte (acctRec, js/22-synchro.js), sans serveur : document en ligne et envoi simulés.
   - la 5.75 renvoie les réglages sans tgDef ni tgFam (cause du bug) ;
   - appareil qui a encore les tags : il les garde et les renvoie une fois, puis ne répond plus à la version ancienne ;
   - appareil déjà vidé : rien n'est renvoyé (l'effacement ne passe pas pour une suppression), puis les tags
     reviennent quand l'autre appareil les renvoie ;
   - vraie suppression (5.96, tgv) et tag créé sur une 5.76–5.95 (sans tgv) : toujours pris en compte ;
   - Mes tags : tags sans nom (posés sur des chansons, sans définition) recréés sous un nom provisoire. Captures dans CAP (/tmp/tg2). */
const { execSync } = require('child_process');
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/tg2';
fs.mkdirSync(CAP, { recursive: true });
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK  ' : 'FAIL') + ' ' + m);
  if (!c) bad++;
};
// acctClean de la 5.75 (avant les tags), tel qu'il était publié
const src575 = execSync('git show 55a6944^:js/22-synchro.js').toString();
const old = src575.slice(src575.indexOf('function acctClean(o)'), src575.indexOf('const acctJSON'));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block' }),
    page = await ctx.newPage();
  page.on('pageerror', e => ok(false, 'erreur ' + e.message));
  await page.goto(BASE + 'index.html');
  await page.waitForFunction(() => typeof S !== 'undefined' && S.songs && typeof acctRec === 'function');
  await page.waitForTimeout(500);
  const r = await page.evaluate(oldSrc => {
    const out = {};
    const oldClean = new Function('acctCol', 'ACCT_TXT', 'ACCT_PC', 'ACCT_PAL', 'ACCT_FAV_MAX', 'lgOk', 'pcIsDef',
      oldSrc + '; return acctClean;')(acctCol, ACCT_TXT, ACCT_PC, ACCT_PAL, ACCT_FAV_MAX, lgOk, pcIsDef);
    const T = { a1: { n: 'En cours', c: 'orange', o: 1 }, b2: { n: 'À revoir', c: 'bleu', o: 2 } };
    const F = { f1: { n: 'Travail', o: 1 } };
    const pushed = [];
    window.acctPush = j => pushed.push(j); // envoi simulé
    CL.user = { uid: 'max', email: 'max@test' };
    const set = (prefs, base, online) => {
      for (const k of ACCT) delete S.prefs[k];
      Object.assign(S.prefs, JSON.parse(JSON.stringify(prefs)));
      CL.meta.acct = base ? { uid: 'max', ...base } : null;
      CL.acctR = online;
      CL.acctTgBack = false;
      pushed.length = 0;
    };
    // document écrit par la 5.76–5.95 (tags connus, sans tgv)
    const docTags = JSON.stringify({ v: 2, favArt: ['brassens'], tgDef: T, tgFam: F });
    // ce que la 5.75 renvoie à partir de ce document : sans les tags
    const wiped = JSON.stringify(Object.assign({ v: 2 }, oldClean(JSON.parse(docTags))));
    out.wiped = wiped;
    // 1. appareil qui a encore les tags (fermé pendant l'effacement)
    set({ favArt: ['brassens'], tgDef: T, tgFam: F }, { j: docTags, u: 1 }, { j: wiped, u: 2 });
    acctRec();
    out.keep = Object.keys(S.prefs.tgDef || {}).join() + '|' + Object.keys(S.prefs.tgFam || {}).join();
    out.back = pushed.length === 1 && JSON.parse(pushed[0]);
    // la version ancienne efface de nouveau : on garde, sans répondre
    CL.acctR = { j: wiped, u: 3 };
    pushed.length = 0;
    acctRec();
    out.keep2 = Object.keys(S.prefs.tgDef || {}).join();
    out.quiet = pushed.length;
    // 2. appareil déjà vidé (sa base est le document effacé) : rien à renvoyer
    set({ favArt: ['brassens'] }, { j: wiped, u: 2 }, { j: wiped, u: 2 });
    acctRec();
    out.wipedPush = pushed.length;
    // puis les tags reviennent de l'appareil 1
    CL.acctR = { j: JSON.stringify(Object.assign({ v: 2, tgv: 1 }, acctClean({ favArt: ['brassens'], tgDef: T, tgFam: F }))), u: 4 };
    acctRec();
    out.restored = Object.keys(S.prefs.tgDef || {}).join() + '|' + Object.keys(S.prefs.tgFam || {}).join();
    // 3. vraie suppression de tous les tags sur une 5.96 (tgv)
    const docV = JSON.stringify(Object.assign({ v: 2, tgv: 1 }, acctClean({ tgDef: T })));
    set({ tgDef: T }, { j: docV, u: 5 }, { j: '{"v":2,"tgv":1}', u: 6 });
    acctRec();
    out.del = Object.keys(S.prefs.tgDef || {}).length;
    // 4. tag créé sur une 5.76–5.95 (sans tgv, avec des tags) : pris
    const T3 = { ...T, c3: { n: 'Nouveau', c: 'vert', o: 3 } };
    set({ tgDef: T }, { j: JSON.stringify({ v: 2, tgDef: T }), u: 7 }, { j: JSON.stringify({ v: 2, tgDef: T3 }), u: 8 });
    acctRec();
    out.add = Object.keys(S.prefs.tgDef || {}).sort().join();
    // 5. appareil sans tags ni base fiable : pas de tgv (l'absence de tags n'y veut rien dire)
    set({ view: 'x' }, { j: wiped, u: 2 }, { j: wiped, u: 2 });
    out.noMark = !JSON.parse(acctJSON()).tgv;
    return out;
  }, old);
  ok(!/tgDef|tgFam/.test(r.wiped) && /brassens/.test(r.wiped), `la 5.75 renvoie les réglages sans les tags : ${r.wiped}`);
  ok(r.keep === 'a1,b2|f1', `appareil qui a encore les tags : gardés (${r.keep})`);
  ok(r.back && r.back.tgv === 1 && r.back.tgDef && r.back.tgDef.a1 && r.back.tgFam.f1, 'tags renvoyés en ligne une fois, avec tgv');
  ok(r.keep2 === 'a1,b2' && r.quiet === 0, `nouvel effacement par la version ancienne : tags gardés, pas de réponse (${r.quiet} envoi)`);
  ok(r.wipedPush === 0, 'appareil déjà vidé : rien renvoyé');
  ok(r.restored === 'a1,b2|f1', `appareil déjà vidé : tags revenus (${r.restored})`);
  ok(r.del === 0, 'suppression de tous les tags sur une 5.96 : suivie');
  ok(r.add === 'a1,b2,c3', `tag créé sur une 5.76–5.95 : pris (${r.add})`);
  ok(r.noMark, 'appareil sans tags et base effacée : document sans tgv');
  // --- pas de synchro depuis une version périmée : la version publiée (sw.js) est lue avant de se connecter
  const g = await page.evaluate(async () => ({
    cmp: [verNewer('5.97', '5.96'), verNewer('5.100', '5.99'), verNewer('5.96', '5.96'), verNewer('5.9', '5.10'), verNewer('6.0', '5.99')].join(),
    same: await appCheck(),
    n: APPV_N
  }));
  ok(g.cmp === 'true,true,false,false,true', `comparaison des versions (${g.cmp})`);
  ok(g.same === false && g.n === 5096, 'même version publiée : la synchro peut partir (APPV_N 5096)');
  await page.route('**/sw.js*', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: "const VERSION = 'melodbook-5.97';" }));
  const st = await page.evaluate(async () => {
    let off = 0;
    CL.fs = { disableNetwork: () => (off++, Promise.resolve()) };
    const a = await appCheck(),
      init = await cloudInit();
    return { a, init, off, stale: CL.stale, sdk: typeof firebase !== 'undefined', err: CL.err };
  });
  ok(st.a && st.stale === '5.97' && st.off === 1, 'version plus récente publiée : réseau Firestore coupé');
  ok(st.init === false && !st.sdk && /5\.97/.test(st.err), `connexion pas lancée tant que l'app n'est pas à jour (${st.err})`);
  await page.unroute('**/sw.js*');
  // --- tags sans nom : recréés depuis Mes tags (téléphone)
  const ctx2 = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', hasTouch: true }),
    p2 = await ctx2.newPage();
  p2.on('pageerror', e => ok(false, 'erreur ' + e.message));
  await p2.goto(BASE + 'index.html');
  await p2.waitForFunction(() => typeof S !== 'undefined' && S.songs && typeof tgRescue === 'function');
  await p2.waitForTimeout(500);
  await p2.evaluate(async () => {
    const mk = (id, tg) => normalizeSong({ id, title: id, artist: 'Brassens', tg, parts: [{ kind: 'lines', type: 'couplet', lines: [{ k: 'l', text: 'la la', ch: [] }] }] });
    for (const [id, tg] of [['Alpha', ['a1', 'b2']], ['Bravo', ['a1']], ['Charlie', ['b2', 'k9']], ['Delta', null]]) await saveSong(mk(id, tg));
    S.prefs.tgDef = { k9: { n: 'Gardé', c: 'vert', o: 1 } }; // un tag encore connu
    savePrefs();
    S.moreSec = 'tags';
    show('mset');
  });
  await p2.waitForTimeout(400);
  const card = await p2.evaluate(() => ($('.tgresc') || {}).textContent || '');
  ok(/2 tags sans nom/.test(card) && /3 chansons/.test(card), `carte des tags sans nom : ${card.slice(0, 40)}`);
  await p2.screenshot({ path: CAP + '/telephone-tags-sans-nom.png' });
  await p2.click('[data-a=tgrescue]');
  await p2.waitForTimeout(400);
  const res = await p2.evaluate(() => ({
    d: Object.entries(S.prefs.tgDef).sort((a, b) => a[1].o - b[1].o).map(([id, d]) => id + '=' + d.n).join(),
    alpha: tgOf(S.songs.get('Alpha')).length,
    card: !!$('.tgresc')
  }));
  ok(res.d === 'k9=Gardé,a1=Tag retrouvé 1,b2=Tag retrouvé 2', `tags recréés avec leur identifiant, le plus porté d'abord (${res.d})`);
  ok(res.alpha === 2 && !res.card, 'tags de nouveau sur les chansons, carte partie');
  await p2.screenshot({ path: CAP + '/telephone-tags-recrees.png' });
  await ctx2.close();
  await b.close();
  console.log(bad ? bad + ' échec(s)' : 'tout est bon');
  process.exit(bad ? 1 : 0);
})();
