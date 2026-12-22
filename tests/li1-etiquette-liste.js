/* LI1 (5.27) : étiquette du groupe après le nom des listes. Servir le dépôt sur 8765 puis `node tests/li1-etiquette-liste.js`.
   Groupe simulé sans réseau ; Mes listes (liste de groupe, perso, nom long) et titre d'une liste ouverte. Captures dans CAP (/tmp/li1). */
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/li1';
fs.mkdirSync(CAP, { recursive: true });
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK  ' : 'FAIL') + ' ' + m);
  if (!c) bad++;
};
const VP = { telephone: [390, 844], tablette: [1024, 768], ordinateur: [1440, 900] };
(async () => {
  const b = await chromium.launch();
  for (const [nom, [w, h]] of Object.entries(VP)) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: nom !== 'ordinateur' }),
      page = await ctx.newPage();
    page.on('pageerror', e => ok(false, nom + ' erreur ' + e.message));
    await page.goto(BASE + 'index.html');
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs);
    await page.waitForTimeout(500);
    await page.evaluate(() => {
      LIBS.push('grp1');
      CL.user = { email: 'me@test.fr' };
      CL.acc = 'ok';
      CL.grps.set('grp1', { st: 'in', n: 0, data: { name: 'Chorale', owner: 'me@test.fr', m: { 'me@test.fr': 'a' } } });
      const mk = (id, name, sp) => S.lists.set(id, { id, name, sp, songIds: [], lab: {}, u: 1 });
      mk('l1', 'Répète du jeudi', 'grp1');
      mk('l2', 'Feu de camp', 'me');
      mk('l3', 'Grande soirée de fin d’année avec toute la chorale et les invités', 'grp1');
      show('lists');
      rLists();
    });
    await page.waitForTimeout(400);
    const rows = await page.evaluate(() => [...document.querySelectorAll('#lres .t1')].map(e => e.textContent.trim()));
    ok(rows.some(t => t === 'Répète du jeudiChorale'), `${nom} : étiquette sur la liste de groupe (${rows})`);
    ok(rows.some(t => t === 'Feu de camp'), `${nom} : pas d'étiquette sur la liste perso`);
    const over = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    ok(!over, `${nom} : pas de débordement horizontal`);
    await page.screenshot({ path: `${CAP}/${nom}-listes.png` });
    // 5.32 : quel que soit le sélecteur d'espace, et nom de groupe pas encore chargé (affiche l'identifiant, pas rien)
    await page.evaluate(() => {
      S.prefs.spc = 'me';
      LIBS.push('grp9');
      S.lists.set('l4', { id: 'l4', name: 'Ancienne', sp: 'grp9', songIds: [], lab: {}, u: 1 });
      rLists();
    });
    const rows2 = await page.evaluate(() => [...document.querySelectorAll('#lres .t1')].map(e => e.textContent.trim()));
    ok(rows2.includes('Répète du jeudiChorale'), `${nom} : étiquette aussi avec le sélecteur sur Perso`);
    ok(rows2.includes('Anciennegrp9'), `${nom} : groupe pas encore chargé (${rows2.filter(t => /Ancienne/.test(t))})`);
    await page.screenshot({ path: `${CAP}/${nom}-listes-perso.png` });
    await page.evaluate(() => { S.prefs.spc = 'all'; S.lists.delete('l4'); rLists(); });
    await page.click('[data-a=openlist][data-id=l1]');
    await page.waitForTimeout(400);
    const h1 = await page.evaluate(() => [...document.querySelectorAll('.view')].find(e => !e.hidden).querySelector('h1').textContent.trim());
    ok(h1 === 'Répète du jeudiChorale', `${nom} : titre de la liste ouverte (${h1})`);
    await page.screenshot({ path: `${CAP}/${nom}-liste-ouverte.png` });
    await ctx.close();
  }
  await b.close();
  process.exit(bad ? 1 : 0);
})();
