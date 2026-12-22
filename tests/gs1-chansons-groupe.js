/* GS1 (5.25) : page d'un groupe › Chansons du groupe. Servir le dépôt sur 8765 puis `node tests/gs1-chansons-groupe.js`.
   Trois tailles : la carte (compte), la liste (création, modifiée d'Officiel, dupliquée ; pas les chansons d'un autre
   espace), la recherche et un filtre, l'ouverture d'une chanson, le retour. Groupe simulé sans réseau.
   Captures dans CAP (/tmp/gs1). */
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/gs1';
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
      LIBS.push('grp1', 'grp2');
      const mk = (id, o) => normalizeSong(Object.assign({ id, title: id, artist: 'Brassens', parts: [{ kind: 'lines', type: 'couplet', lines: [{ k: 'l', text: 'bonjour la lune', ch: [{ p: 0, c: 'Am' }] }] }] }, o));
      for (const s of [
        mk('Creation', { sp: 'grp1' }),
        mk('Modifiee__grp1', { sp: 'grp1', up: { s: 'officiel', id: 'Modifiee', u: 1 }, artist: 'Brel' }),
        mk('Copie', { sp: 'grp1', from: { s: 'me', id: 'x', u: 1 } }),
        mk('Perso', {}),
        mk('Officielle', { sp: 'officiel' }),
        mk('Autre', { sp: 'grp2' })
      ])
        S.songs.set(s.id, s);
      CL.user = { email: 'me@test.fr' };
      CL.acc = 'ok';
      CL.grps.set('grp1', { st: 'in', n: 0, data: { name: 'Chorale', owner: 'me@test.fr', m: { 'me@test.fr': 'a', 'b@test.fr': 'e' } } });
      CL.grps.set('grp2', { st: 'in', n: 0, data: { name: 'Autre groupe', owner: 'x@test.fr', m: { 'me@test.fr': 'r' } } });
      S.moreSec = 'compte';
      GP.open = 'grp1';
      show('mset');
      gpRender();
    });
    await page.waitForTimeout(400);
    const txt = sel => page.evaluate(s => [...document.querySelectorAll(s)].map(e => e.textContent.trim()).join('|'), sel);
    ok(/Chansons du groupe · 3/.test(await txt('#v-mset h2')), `${nom} : carte avec 3 chansons`);
    await page.click('[data-a=gpsongs]');
    await page.waitForTimeout(400);
    const titles = () => page.evaluate(() => [...document.querySelectorAll('#gpsk .res li .t1')].map(e => e.firstChild.textContent.trim()).sort().join());
    ok((await titles()) === 'Copie,Creation,Modifiee__grp1', `${nom} : seulement les chansons du groupe (${await titles()})`);
    const tags = await txt('#gpsk .adpo');
    ok(tags.includes('Création du groupe') && tags.includes('Modifiée · Officiel') && tags.includes('Dupliquée'), `${nom} : pastilles d'origine (${tags})`);
    await page.screenshot({ path: `${CAP}/${nom}-chansons-groupe.png` });
    await page.fill('#gpsq', 'Brel');
    await page.waitForTimeout(300);
    ok((await titles()) === 'Modifiee__grp1', `${nom} : recherche par artiste`);
    await page.fill('#gpsq', '');
    await page.waitForTimeout(200);
    await page.click('[data-a=gpsback]');
    await page.waitForTimeout(300);
    ok(/Chansons du groupe · 3/.test(await txt('#v-mset h2')), `${nom} : retour à la page du groupe`);
    // gestes réels, au premier appui, avec ce qui est affiché à l'écran
    const shown = () => page.evaluate(() => {
      const v = [...document.querySelectorAll('.view')].find(e => !e.hidden);
      return v.id + '|' + ((v.querySelector('h1') || {}).textContent || '').trim().slice(0, 40);
    });
    const open1 = async () => {
      await page.click('[data-a=gpsongs]');
      await page.waitForTimeout(300);
      await page.click('#gpsk [data-a=spgo][data-id=Creation]');
      await page.waitForTimeout(400);
    };
    await open1();
    ok((await shown()).startsWith('v-song'), `${nom} : chanson ouverte (${await shown()})`);
    ok(/Chansons de Chorale/.test(await txt('[data-a=gpsrback]')), `${nom} : bandeau « Chansons de Chorale »`);
    await page.screenshot({ path: `${CAP}/${nom}-chanson-bandeau.png` });
    // bouton de l'app : liste, puis bouton de la liste : page du groupe
    await page.click('[data-a=gpsrback]');
    await page.waitForTimeout(400);
    ok((await shown()) === 'v-mset|Chansons de Chorale', `${nom} : bandeau → liste (${await shown()})`);
    await page.click('[data-a=gpsback]');
    await page.waitForTimeout(400);
    ok((await shown()) === 'v-mset|Chorale', `${nom} : bouton de la liste → page du groupe (${await shown()})`);
    // retour de l'appareil : chanson → liste → page du groupe
    await open1();
    await page.goBack();
    await page.waitForTimeout(400);
    ok((await shown()) === 'v-mset|Chansons de Chorale', `${nom} : retour appareil → liste (${await shown()})`);
    await page.goBack();
    await page.waitForTimeout(400);
    ok((await shown()) === 'v-mset|Chorale', `${nom} : retour appareil → page du groupe (${await shown()})`);
    // la même chanson rouverte ailleurs n'a pas le bandeau
    await page.evaluate(() => openSong('Creation'));
    await page.evaluate(() => show('song'));
    await page.waitForTimeout(300);
    ok((await page.evaluate(() => !document.querySelector('[data-a=gpsrback]'))), `${nom} : pas de bandeau hors de la liste`);
    await ctx.close();
  }
  await b.close();
  console.log(bad ? bad + ' échec(s)' : 'Tout est bon');
  process.exit(bad ? 1 : 0);
})();
