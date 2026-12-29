/* AP1 (5.97) : Plus › Administration › Catalogue › À publier (super admin Max, vraies règles, émulateur) : mes versions
   perso en trois sections (pas encore dans l'officiel, différentes, identiques repliée), nombre dans l'onglet, tri,
   filtre « sans ce tag » (aussi dans la recherche), Différences (comparateur) puis Publier des passages, Publier une
   chanson entière, Suivre une version identique, ouvrir une chanson et revenir. Mêmes prérequis que co2c. Captures
   dans CAP (/tmp/ap1). */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, updateDoc, collection, getDocs, deleteDoc } = require('firebase/firestore');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/ap1';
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
  const sdoc = (id, title, t, extra = {}) => ({ j: sj(id, title, t, extra), u: U0, d: false, p: 0, by: 'max@test.fr', su: new Date() });
  await env.withSecurityRulesDisabled(async c => {
    const f = c.firestore();
    for (const k of Object.keys(USERS)) await setDoc(doc(f, 'access', USERS[k].uid), { ok: true, email: USERS[k].email, u: 1 });
    await setDoc(doc(f, 'groups/officiel/songs/o1'), sdoc('o1', 'Officielle un', ['o un a', 'o un b'], { ctb: [{ n: 'Max', k: 'cree' }] }));
    await setDoc(doc(f, 'groups/officiel/songs/o3'), sdoc('o3', 'Officielle trois', ['o trois a'], { ctb: [{ n: 'Max', k: 'cree' }] }));
  });
  const raw = async p => {
    let o = null;
    await env.withSecurityRulesDisabled(async c => {
      const d = await getDoc(doc(c.firestore(), p));
      o = d.exists() ? d.data() : null;
    });
    return o;
  };
  const onlineSong = async p => {
    const r = await raw(p);
    return r && !r.d ? JSON.parse(r.j) : null;
  };
  const txt = s => (s ? s.parts[0].lines.map(l => l.text).join('|') : null);

  const b = await chromium.launch();
  const P = await device(b, 'tel', 'tel');
  ok((await signIn(P, 'max')) === 'ok', 'Max connecté (téléphone)');
  ok(await waitFor(P, () => S.songs.has('o1') && S.songs.has('o3') && spCanWrite('officiel'), null, 15000), 'le catalogue est sur l’appareil');
  await P.evaluate(async () => {
    DUP.keep = { o3__me: 0 }; // pas de fenêtre « Versions identiques » pendant le test
    const mk = (id, title, t, extra = {}) =>
      normalizeSong({ id, fam: id.split('__')[0], sp: 'me', title, artist: 'Max', parts: [{ id: 'p1', name: 'Couplet', type: 'couplet', lines: t.map((x, i) => ({ id: 'l' + (i + 1), k: 'l', text: x, ch: [] })) }], ...extra });
    S.prefs.tgDef = { ta: { n: 'à publier', c: 'vert', o: 1 }, tb: { n: 'brouillon', c: 'rouge', o: 2 } };
    await saveSong(mk('m1', 'Perso un', ['m un a', 'm un b'], { tg: ['tb'], updated: Date.now() - 3000 }));
    await saveSong(mk('m2', 'Perso deux', ['m deux a'], { tg: ['ta'], updated: Date.now() - 2000 }));
    await saveSong(mk('o1__me', 'Officielle un', ['o un a', 'o un b version Max'], { up: { s: 'officiel', id: 'o1', u: 1 } }));
    const o3 = S.songs.get('o3');
    const c3 = clone(strip(o3));
    Object.assign(c3, { id: 'o3__me', sp: 'me', up: { s: 'officiel', id: 'o3', u: 1 } });
    delete c3.ctb;
    await saveSong(normalizeSong(c3));
  });
  await settle(P);
  ok(await P.evaluate(() => propSame(S.songs.get('o3__me'), S.songs.get('o3'))), 'o3__me identique à l’officielle (préparation)');
  await P.evaluate(() => {
    DUP.keep = { o3__me: S.songs.get('o3__me').updated };
    closeModal();
    adminOpen('cat', 'pub');
  });
  ok(await waitFor(P, () => S.view === 'adm' && !!$('#apspk .res li'), null, 10000), 'Catalogue › À publier ouvert');
  const st = () =>
    P.evaluate(() => ({
      seg: $('#admseg').textContent,
      hd: [...$$('#apspk .sphd')].map(x => x.textContent.trim()),
      ids: [...$$('#apspk .res [data-a="spgo"]')].map(x => x.dataset.id),
      t: $('#apspk .res').textContent
    }));
  let s = await st();
  ok(/À publier\s*3/.test(s.seg), 'onglet « À publier 3 » (deux nouvelles, une différente) : ' + s.seg);
  ok(s.hd.length === 3 && /Pas encore/.test(s.hd[0]) && /Différentes/.test(s.hd[1]) && /Identiques/.test(s.hd[2]), 'trois sections : ' + s.hd.join(' / '));
  ok(s.ids.join() === 'm2,m1,o1__me', 'ordre : modifiées récemment, section repliée cachée : ' + s.ids.join());
  ok(/2 différences/.test(s.t), 'la différente annonce « 2 différences » (une ligne, l’artiste)');
  ok(await P.evaluate(() => !!$('#apspk [data-a="apdiff"][data-id="o1__me"]') && !$('#apspk [data-a="apdiff"][data-id="m1"]') && !!$('#apspk [data-a="appub"][data-id="m1"]')), 'boutons : Différences seulement pour la différente, Publier partout');
  await shot(P, 'telephone-a-publier.png');
  // section Identiques dépliée : Suivre
  await P.click('#apspk li.sphd >> nth=2 >> button');
  await P.waitForTimeout(300);
  ok(await P.evaluate(() => !!$('#apspk [data-a="apfollow"][data-id="o3__me"]')), 'section Identiques dépliée : bouton Suivre');
  await shot(P, 'telephone-identiques.png');
  // tri
  await P.click('#apspk [data-a="apsort"]');
  await P.waitForTimeout(300);
  await P.click('#modal [data-a="apsortk"][data-k="title"]');
  await P.waitForTimeout(300);
  s = await st();
  ok(s.ids.slice(0, 2).join() === 'm2,m1' && /Titre/.test(await P.evaluate(() => $('#apspk [data-a="apsort"]').textContent)), 'tri Titre (Perso deux, Perso un) retenu : ' + s.ids.join());
  ok(await P.evaluate(() => S.prefs.apso === 'title'), 'tri retenu dans les réglages');
  // filtre « sans ce tag »
  await P.click('#apspk [data-a="spopen"]');
  await P.waitForTimeout(300);
  await P.click('#apspk [data-a="tgcopen"]');
  await P.waitForTimeout(300);
  await P.click('#modal [data-a="tgcpick"][data-k="t:tb"]');
  await P.waitForTimeout(200);
  s = await st();
  ok(s.ids.join() === 'm1', 'avec « brouillon » : Perso un seule : ' + s.ids.join());
  await P.click('#modal [data-a="tgcpick"][data-k="t:tb"]');
  await P.waitForTimeout(200);
  ok(await P.evaluate(() => /sans/.test($('#modal [data-k="t:tb"]').textContent) && $('#modal [data-k="t:tb"]').getAttribute('aria-checked') === 'mixed'), 'deuxième toucher : « sans » dans la fenêtre');
  await shot(P, 'telephone-choisir-sans-tag.png');
  s = await st();
  ok(!s.ids.includes('m1') && s.ids.includes('m2') && s.ids.includes('o1__me'), 'sans « brouillon » : Perso un cachée : ' + s.ids.join());
  await P.click('#modal #tgcok');
  await P.waitForTimeout(300);
  ok(await P.evaluate(() => /Sans brouillon/.test($('#apspk .tgchosen').textContent) && !!$('#apspk .tgchosen [data-a="sptgx"]')), 'panneau : pastille « Sans brouillon » avec ⇄');
  await shot(P, 'telephone-panneau-sans-tag.png');
  await P.click('#apspk [data-a="sptgx"]');
  await P.waitForTimeout(200);
  s = await st();
  ok(s.ids.join() === 'm1', '⇄ : de nouveau « avec brouillon » : ' + s.ids.join());
  await P.click('#apspk [data-a="sptgx"]');
  await P.click('#apspk [data-a="spopen"]');
  await P.waitForTimeout(300);
  ok(await P.evaluate(() => /Sans brouillon/.test($('#apspk .sppills').textContent)), 'panneau replié : pastille « Sans brouillon »');
  await P.click('#apspk .sppills [data-a="sptgrm"]');
  await P.waitForTimeout(200);
  s = await st();
  ok(s.ids.length === 4, 'filtre retiré : tout revient : ' + s.ids.join());
  // ouvrir une chanson, revenir
  await P.click('#apspk [data-a="spgo"][data-id="m1"]');
  ok(await waitFor(P, () => S.view === 'song' && S.cur === 'm1'), 'toucher une chanson l’ouvre');
  ok(/À publier/.test(await P.evaluate(() => $('#admb').textContent)), 'bandeau : retour « À publier »');
  await shot(P, 'telephone-chanson-ouverte.png');
  await P.click('#admb [data-a="admback"]');
  ok(await waitFor(P, () => S.view === 'adm' && !!$('#apspk .res li')), 'retour sur À publier');
  // Différences puis Publier des passages
  await P.click('#apspk [data-a="apdiff"][data-id="o1__me"]');
  ok(await waitFor(P, () => S.df && /Ma version/.test($('#cmpbody').textContent) && /Officiel/.test($('#cmpbody').textContent)), 'comparateur : Officiel | Ma version');
  await shot(P, 'telephone-differences.png');
  await P.click('#cmpbody [data-a="dfact"][data-i="0"]');
  ok(await waitFor(P, () => S.mg && /Publier dans l’officiel/.test($('#cmpbody').textContent)), 'Publier des passages : écran de choix');
  await P.click('#cmpbody [data-a="mgall"][data-v="b"]');
  await P.waitForTimeout(200);
  await P.click('#cmpbody [data-a="mgok"]');
  await settle(P, 5000);
  const o1 = await onlineSong('groups/officiel/songs/o1');
  ok(o1 && txt(o1) === 'o un a|o un b version Max', 'officielle o1 mise à jour en ligne');
  ok(await waitFor(P, () => S.view === 'adm' && !S.songs.has('o1__me')), 'ma version identique suit l’officielle, retour à la liste');
  s = await st();
  ok(!s.ids.includes('o1__me') && /À publier\s*2/.test(s.seg), 'la liste et l’onglet se mettent à jour : ' + s.seg);
  // Publier une chanson entière
  await P.click('#apspk [data-a="appub"][data-id="m2"]');
  ok(await waitFor(P, () => /Publier « Perso deux » dans l’officiel/.test($('#modal').textContent)), 'confirmation chanson entière');
  await clickOk(P);
  await settle(P, 5000);
  ok(!!(await onlineSong('groups/officiel/songs/m2__officiel')), 'Perso deux entrée au catalogue');
  ok(await waitFor(P, () => S.view === 'adm' && !$('#apspk [data-id="m2"]')), 'Perso deux sort de la liste');
  // Suivre
  await P.click('#apspk [data-a="apfollow"][data-id="o3__me"]');
  ok(await waitFor(P, () => !S.songs.has('o3__me') && !$('#apspk [data-id="o3__me"]')), 'Suivre : la version identique suit l’officielle');
  s = await st();
  ok(/À publier\s*1/.test(s.seg) && s.ids.join() === 'm1', 'reste Perso un : ' + s.ids.join());
  // ---------- plusieurs d'un coup, écarter, officielle modifiée depuis ma copie, remplacer ----------
  await P.evaluate(async () => {
    const mk = (id, title, t, extra = {}) =>
      normalizeSong({ id, fam: id.split('__')[0], sp: 'me', title, artist: 'Max', parts: [{ id: 'p1', name: 'Couplet', type: 'couplet', lines: t.map((x, i) => ({ id: 'l' + (i + 1), k: 'l', text: x, ch: [] })) }], ...extra });
    await saveSong(mk('m3', 'Perso trois', ['m trois a']));
    await saveSong(mk('m4', 'Perso quatre', ['m quatre a']));
    const n = clone(strip(S.songs.get('o3')));
    Object.assign(n, { id: 'o3__me', sp: 'me', up: { s: 'officiel', id: 'o3', u: 1 } });
    n.parts[0].lines[0].text = 'o trois a, version Max';
    delete n.ctb;
    await saveSong(normalizeSong(n));
    rAdmin();
  });
  await P.waitForTimeout(400);
  ok(await P.evaluate(() => /L’officielle a changé depuis ta copie/.test($('#apspk [data-id="o3__me"]').closest('li').textContent) && !/a changé/.test($('#apspk [data-id="m3"]').closest('li').textContent)), 'avertissement « L’officielle a changé depuis ta copie » sur o3__me seulement');
  await shot(P, 'telephone-officielle-changee.png');
  await P.click('#apspk [data-a="apselon"]');
  await P.waitForTimeout(300);
  ok(await P.evaluate(() => !!$('#apspk .apsel') && !!$('#apspk [data-a="spsel"][data-id="m3"]') && !$('#apspk [data-a="appub"]')), 'Choisir plusieurs : cases, barre de sélection, plus de boutons par ligne');
  await P.click('#apspk [data-a="spsel"][data-id="m3"]');
  await P.click('#apspk [data-a="spsel"][data-id="m4"]');
  await P.waitForTimeout(200);
  ok(/2 chansons cochées/.test(await P.evaluate(() => $('#apspk .apsel').textContent)), 'deux chansons cochées');
  await shot(P, 'telephone-choisir-plusieurs.png');
  await P.click('#apspk [data-a="apselpub"]');
  await P.waitForTimeout(300);
  ok(/Publier 2 chansons/.test(await P.evaluate(() => $('#modal').textContent)), 'confirmation : Publier 2 chansons');
  await clickOk(P);
  await settle(P, 6000);
  ok(!!(await onlineSong('groups/officiel/songs/m3__officiel')) && !!(await onlineSong('groups/officiel/songs/m4__officiel')), 'Perso trois et quatre entrées au catalogue');
  ok(await waitFor(P, () => !S.songs.has('m3') && !S.songs.has('m4') && !$('#apspk [data-id="m3"]')), 'elles sortent de la liste (leurs versions perso suivent l’officielle)');
  await P.click('#apspk [data-a="spsel"][data-id="m1"]');
  await P.click('#apspk [data-a="apselout"]');
  await P.waitForTimeout(300);
  await P.click('#apspk [data-a="apselend"]');
  await P.waitForTimeout(300);
  s = await st();
  ok(!s.ids.includes('m1') && s.hd.some(h => /Écartées\s*1/.test(h)) && /À publier\s*1/.test(s.seg), 'Écarter : Perso un dans « Écartées », hors du compte : ' + s.hd.join(' / ') + ' · ' + s.seg);
  await P.click('#apspk li.sphd:has-text("Écartées") button');
  await P.waitForTimeout(200);
  await P.click('#apspk [data-a="apback"][data-id="m1"]');
  await P.waitForTimeout(300);
  s = await st();
  ok(s.ids.includes('m1') && /À publier\s*2/.test(s.seg), 'Remettre : Perso un revient');
  await P.evaluate(async () => {
    apOutSet(['m1'], true);
    const m = S.songs.get('m1');
    m.parts[0].lines[0].text = 'm un a modifiée';
    await saveSong(m);
    rAdmin();
  });
  await P.waitForTimeout(300);
  ok((await st()).ids.includes('m1'), 'une chanson écartée revient quand elle change');
  await P.click('#apspk [data-a="apdiff"][data-id="o3__me"]');
  ok(await waitFor(P, () => S.df && /modifiée depuis que ta version en est partie/.test($('#cmpbody').textContent)), 'comparateur : avertissement officielle modifiée');
  await shot(P, 'telephone-differences-remplacer.png');
  await P.click('#cmpbody [data-a="dfact"][data-i="1"]');
  await P.waitForTimeout(300);
  ok(/remplace l’officielle/.test(await P.evaluate(() => $('#modal').textContent)) && /changé depuis ta copie/.test(await P.evaluate(() => $('#modal').textContent)), 'Remplacer : confirmation avec l’avertissement');
  await clickOk(P);
  await settle(P, 5000);
  const o3 = await onlineSong('groups/officiel/songs/o3');
  ok(o3 && txt(o3) === 'o trois a, version Max', 'officielle o3 remplacée par ma version');
  ok(await waitFor(P, () => S.view === 'adm' && !S.cmp && !S.songs.has('o3__me')), 'retour à la liste, ma version suit l’officielle');
  // recherche normale : « sans ce tag » aussi
  await P.evaluate(() => admQuit());
  await P.waitForTimeout(300);
  await P.evaluate(() => { S.prefs.sf = sfFix({ tg: ['t:tb'], tgx: ['t:tb'] }); show('search'); });
  await P.waitForTimeout(400);
  const ids = await P.evaluate(() => [...$$('#v-search .res [data-a="spgo"]')].map(x => x.dataset.id));
  ok(ids.length > 0 && !ids.includes('m1'), 'recherche : « sans brouillon » cache Perso un : ' + ids.join());
  ok(P.errs.length === 0, 'aucune erreur : ' + P.errs.join(' | '));

  // ordinateur
  const C = await device(b, 'pc', 'pc');
  ok((await signIn(C, 'max')) === 'ok', 'Max connecté (ordinateur)');
  await settle(C);
  await C.evaluate(async () => {
    const o = S.songs.get('o3');
    const n = clone(strip(o));
    Object.assign(n, { id: 'o3__me', sp: 'me', title: 'Officielle trois', up: { s: 'officiel', id: 'o3', u: 1 } });
    n.parts[0].lines[0].text = 'o trois a, ma version';
    delete n.ctb;
    await saveSong(normalizeSong(n));
    adminOpen('cat', 'pub');
  });
  ok(await waitFor(C, () => S.view === 'adm' && !!$('#apspk .res li'), null, 10000), 'ordinateur : À publier');
  await C.waitForTimeout(500);
  await C.screenshot({ path: path.join(CAP, 'ordinateur-a-publier.png') });
  ok(C.errs.length === 0, 'ordinateur : aucune erreur : ' + C.errs.join(' | '));
  await b.close();
  await env.cleanup();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
