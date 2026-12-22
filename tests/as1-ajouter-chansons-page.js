/* AS1 (5.29) : « Ajouter des chansons » d'une liste en page (plus une fenêtre). Servir le dépôt sur 8765 puis
   `node tests/as1-ajouter-chansons-page.js`. 3 tailles, barre de recherche en haut et en bas (téléphone) : la page,
   les filtres, l'ajout et le retrait, la fin de la liste au-dessus de la barre en bas, le retour (bouton de l'app et
   de l'appareil) qui ramène à la liste dès le premier appui. Captures dans CAP (/tmp/as1). */
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/as1';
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
    for (const bas of nom === 'telephone' ? [false, true] : [false]) {
      const tag = nom + (bas ? '-bas' : '');
      const ctx = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: nom !== 'ordinateur' }),
        page = await ctx.newPage();
      page.on('pageerror', e => ok(false, tag + ' erreur ' + e.message));
      await page.goto(BASE + 'index.html');
      await page.waitForFunction(() => typeof S !== 'undefined' && S.songs);
      await page.waitForTimeout(500);
      await page.evaluate(bas => {
        for (let i = 0; i < 30; i++) {
          const id = 's' + i;
          S.songs.set(id, normalizeSong({ id, title: 'Chanson ' + String(i).padStart(2, '0'), artist: i % 2 ? 'Artiste B' : 'Artiste A', fav: i % 5 === 0, parts: [{ kind: 'lines', type: 'couplet', lines: [{ k: 'l', text: 'bonjour la lune ' + i, ch: [{ p: 0, c: 'Am' }] }] }] }));
        }
        S.lists.set('l1', { id: 'l1', name: 'Feu de camp', sp: 'me', songIds: ['s1'], lab: {}, u: 1 });
        if (bas) {
          S.prefs.sbar = 'bottom';
          applySbar();
        }
        S.curList = 'l1';
        show('lists');
        show('list');
      }, bas);
      await page.waitForTimeout(300);
      const n0 = await page.evaluate(() => history.length);
      await page.click('[data-a=laddsongs]');
      await page.waitForTimeout(400);
      ok(await page.evaluate(() => S.view === 'addsongs' && !document.querySelector('#v-addsongs').hidden), `${tag} : la page s'ouvre`);
      ok(await page.evaluate(() => $('#modal').hidden), `${tag} : plus de fenêtre`);
      ok((await page.locator('#v-addsongs .spres li').count()) === 30, `${tag} : 30 chansons`);
      await page.screenshot({ path: `${CAP}/${tag}-page.png` });
      // filtres
      await page.click('#v-addsongs .spfb');
      await page.waitForTimeout(250);
      ok(await page.evaluate(() => !document.querySelector('#v-addsongs .sppanel').hidden), `${tag} : panneau des filtres`);
      await page.screenshot({ path: `${CAP}/${tag}-filtres.png` });
      await page.click('#v-addsongs .spfb');
      // ajout, retrait
      await page.click('#v-addsongs [data-a=spsel][data-id=s3]');
      ok(await page.evaluate(() => S.lists.get('l1').songIds.includes('s3')), `${tag} : ajout`);
      await page.click('#v-addsongs [data-a=spsel][data-id=s1]');
      ok(await page.evaluate(() => !S.lists.get('l1').songIds.includes('s1')), `${tag} : retrait`);
      // recherche
      await page.fill('#asq', 'bonjour 7');
      await page.waitForTimeout(700);
      { const n = await page.locator('#v-addsongs .spres li').count(); ok(n === 1, `${tag} : recherche (${n})`); };
      await page.fill('#asq', '');
      // fin de liste au-dessus de la barre en bas
      if (bas) {
        await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
        await page.waitForTimeout(250);
        const g = await page.evaluate(() => {
          const li = [...document.querySelectorAll('#v-addsongs .spres li')].pop().getBoundingClientRect(),
            bar = document.querySelector('#v-addsongs .spbar').getBoundingClientRect();
          return bar.top - li.bottom;
        });
        ok(g >= 12, `${tag} : écart fin de liste / barre ${Math.round(g)} px`);
        await page.screenshot({ path: `${CAP}/${tag}-fin.png` });
      }
      // retour : bouton de l'app
      await page.click('#v-addsongs [data-a=goback]');
      await page.waitForTimeout(300);
      ok(await page.evaluate(() => S.view === 'list'), `${tag} : bouton de l'app, retour à la liste`);
      ok(await page.evaluate(() => document.querySelectorAll('#v-list .ll > .lrow').length) === 1, `${tag} : la liste montre la chanson ajoutée`);
      // retour : appareil
      await page.click('[data-a=laddsongs]');
      await page.waitForTimeout(300);
      await page.goBack();
      await page.waitForTimeout(300);
      ok(await page.evaluate(() => S.view === 'list'), `${tag} : retour de l'appareil, retour à la liste dès le premier appui`);
      await ctx.close();
    }
  }
  await b.close();
  process.exit(bad ? 1 : 0);
})();
