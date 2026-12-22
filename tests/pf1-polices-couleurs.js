/* PF1 (5.22) : Plus › Apparence › Polices et Couleurs en sous-pages. Servir le dépôt sur 8765 puis
   `node tests/pf1-polices-couleurs.js`. Trois tailles : les deux lignes dans Apparence, le contenu de chaque
   sous-page, le réglage qui s'applique, le retour (bouton et appareil) vers Apparence. Captures dans CAP (/tmp/pf1). */
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/pf1';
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
    const view = () => page.evaluate(() => S.view + ':' + (S.moreSec || ''));
    await page.goto(BASE + 'index.html');
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs);
    await page.waitForTimeout(500);
    await page.evaluate(() => { S.moreSec = 'appar'; show('mset'); });
    await page.waitForTimeout(200);
    let t = await page.textContent('#v-mset');
    ok(!t.includes('Police de lecture') && !t.includes('Couleur de surlignage'), `${nom} : plus de réglages de police ni de couleur dans Apparence`);
    ok(t.includes('Taille du texte') && t.includes('Thème'), `${nom} : thème et taille restent dans Apparence`);
    await page.screenshot({ path: `${CAP}/${nom}-apparence.png` });
    for (const [k, txt, bien] of [['polices', 'Police de lecture', 'Police de l’éditeur'], ['couleurs', 'Couleur de surlignage', 'Couleur des parties']]) {
      await page.click(`[data-a=appsub][data-k=${k}]`);
      await page.waitForTimeout(300);
      ok((await view()) === 'mset:' + k, `${nom} : ${k} s'ouvre (${await view()})`);
      t = await page.textContent('#v-mset');
      ok(t.includes(txt) && t.includes(bien), `${nom} : ${k} contient ses réglages`);
      ok((await page.textContent('#v-mset .btn.back')).trim() === 'Apparence', `${nom} : retour « Apparence »`);
      await page.screenshot({ path: `${CAP}/${nom}-${k}.png`, fullPage: true });
      if (k === 'polices') {
        await page.click('[data-a=pref][data-k=fRead][data-v=lex]');
        await page.waitForTimeout(200);
        ok((await page.evaluate(() => S.prefs.fRead)) === 'lex' && (await view()) === 'mset:polices', `${nom} : choix de police pris et page gardée`);
      } else {
        await page.click('[data-a=hl]:not(.on)').catch(() => {});
        ok((await view()) === 'mset:couleurs', `${nom} : page gardée après un choix de couleur`);
      }
      await page.click('#v-mset .btn.back');
      await page.waitForTimeout(300);
      ok((await view()) === 'mset:appar', `${nom} : bouton retour → Apparence (${await view()})`);
      await page.click(`[data-a=appsub][data-k=${k}]`);
      await page.waitForTimeout(250);
      await page.goBack();
      await page.waitForTimeout(300);
      ok((await view()) === 'mset:appar', `${nom} : retour de l'appareil → Apparence (${await view()})`);
    }
    t = await page.textContent('#v-mset');
    ok(t.includes('Lexend'), `${nom} : le résumé de Polices suit le choix`);
    await ctx.close();
  }
  await b.close();
  console.log(bad ? bad + ' échec(s)' : 'tout est bon');
  process.exit(bad ? 1 : 0);
})();
