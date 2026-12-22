/* LF1 (5.34) : filtre d'espace Tout / Perso / groupes sur l'onglet Listes. Servir le dépôt sur 8765 puis `node tests/lf1-filtre-listes.js`.
   Deux groupes simulés sans réseau. Captures dans CAP (/tmp/lf1). */
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/lf1';
fs.mkdirSync(CAP, { recursive: true });
let bad = 0;
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) bad++; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', hasTouch: true }),
    page = await ctx.newPage();
  page.on('pageerror', e => ok(false, 'erreur ' + e.message));
  await page.goto(BASE + 'index.html');
  await page.waitForFunction(() => typeof S !== 'undefined' && S.songs);
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    LIBS.push('grpa', 'grpb');
    CL.user = { email: 'me@test.fr' };
    CL.acc = 'ok';
    for (const [g, n] of [['grpa', 'Chorale'], ['grpb', 'Fanfare']])
      CL.grps.set(g, { st: 'in', n: 0, data: { name: n, owner: 'me@test.fr', m: { 'me@test.fr': 'a' } } });
    const mk = (id, name, sp) => S.lists.set(id, { id, name, sp, songIds: [], lab: {}, u: 1 });
    mk('l1', 'Répète', 'grpa'); mk('l2', 'Feu de camp', 'me'); mk('l3', 'Concert', 'grpb'); mk('l4', 'Répète bis', 'me');
    S.prefs.spc = 'me';
    show('lists'); rLists();
  });
  const rows = () => page.evaluate(() => [...document.querySelectorAll('#lres .t1')].map(e => e.textContent.trim()));
  const pills = await page.evaluate(() => [...document.querySelectorAll('#lsp button')].map(e => e.textContent));
  ok(pills.join() === 'Tout,Perso,Chorale,Fanfare', 'pastilles ' + pills);
  ok((await rows()).length === 4, 'Tout par défaut malgré spc=me de la recherche');
  await page.screenshot({ path: `${CAP}/telephone-listes-tout.png` });
  await page.click('#lsp [data-k=me]'); 
  ok((await rows()).join() === 'Feu de camp,Répète bis', 'Perso : ' + await rows());
  await page.click('#lsp [data-k=grpb]');
  ok((await rows()).join() === 'ConcertFanfare', 'groupe B');
  await page.screenshot({ path: `${CAP}/telephone-listes-groupe-b.png` });
  await page.fill('#lq', 'répète');
  ok((await rows()).length === 0, 'recherche dans le groupe B : rien');
  await page.click('#lsp [data-k=all]');
  ok((await rows()).length === 2, 'recherche + Tout');
  ok(await page.evaluate(() => S.prefs.spc) === 'me', 'le sélecteur de la recherche est inchangé');
  await b.close();
  process.exit(bad ? 1 : 0);
})();
