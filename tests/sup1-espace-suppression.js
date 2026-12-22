/* SUP1 (5.28) : confirmation de suppression d'une chanson qui dit dans quel espace elle disparaît quand l'utilisateur
   en a plusieurs (Perso et un groupe). Sans groupe, le texte reste celui d'avant. Groupe simulé sans réseau, téléphone
   (deviceScaleFactor 2), ordinateur. Servir le dépôt sur 8765 puis `node tests/sup1-espace-suppression.js`.
   Captures dans CAP (/tmp/sup1). */
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/sup1';
fs.mkdirSync(CAP, { recursive: true });
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK  ' : 'FAIL') + ' ' + m);
  if (!c) bad++;
};
const VP = { telephone: [390, 844, 2], ordinateur: [1440, 900, 1] };
const mk = (id, sp, title) => ({
  id,
  fam: id,
  sp,
  title,
  artist: 'Artiste',
  parts: [{ id: 'p1', name: 'Couplet', type: 'couplet', lines: [{ id: 'l1', k: 'l', text: 'la la', ch: [{ p: 0, c: 'C' }] }] }],
  created: Date.now(),
  updated: Date.now()
});
const askText = page => page.evaluate(() => (document.querySelector('#modal .mq') || {}).textContent || '');
(async () => {
  const b = await chromium.launch();
  for (const [nom, [w, h, dsf]] of Object.entries(VP)) {
    const ctx = await b.newContext({
        viewport: { width: w, height: h },
        deviceScaleFactor: dsf,
        serviceWorkers: 'block',
        hasTouch: nom !== 'ordinateur'
      }),
      page = await ctx.newPage();
    page.on('pageerror', e => ok(false, nom + ' erreur ' + e.message));
    await page.goto(BASE + 'index.html');
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs && typeof openSong === 'function');
    await page.waitForTimeout(300);
    await page.evaluate(src => {
      window.mk = eval('(' + src + ')');
    }, mk.toString());

    // 1. sans groupe : texte d'origine
    await page.evaluate(() => {
      S.songs.set('solo', normalizeSong(mk('solo', 'me', 'Chanson test')));
      openSong('solo');
    });
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      songMenu();
    });
    await page.click('[data-a=delsong]');
    await page.waitForTimeout(200);
    let t = await askText(page);
    ok(t === 'Supprimer « Chanson test » ? Cette action est définitive.', `${nom} sans groupe : texte d'origine (${t})`);
    await page.click('[data-a=mclose]');
    await page.waitForTimeout(200);

    // groupe simulé (Max admin), deux chansons : une perso, une du groupe
    await page.evaluate(() => {
      CL.user = { email: 'me@test.fr' };
      CL.acc = 'ok';
      CL.grps.set('grp1', { st: 'in', n: 0, data: { name: 'Chorale', owner: 'me@test.fr', m: { 'me@test.fr': 'a' } } });
      S.songs.set('perso', normalizeSong(mk('perso', 'me', 'Chanson test')));
      S.songs.set('grp', normalizeSong(mk('grp', 'grp1', 'Chanson de groupe')));
      openSong('perso');
    });
    await page.waitForTimeout(300);
    await page.evaluate(() => songMenu());
    await page.click('[data-a=delsong]');
    await page.waitForTimeout(200);
    t = await askText(page);
    ok(t === 'Supprimer « Chanson test » de l’espace Perso ? Cette action est définitive.', `${nom} perso avec groupe : ${t}`);
    await page.screenshot({ path: `${CAP}/${nom}-suppr-perso.png` });
    const over1 = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    ok(!over1, `${nom} perso : pas de débordement horizontal`);
    await page.click('[data-a=mclose]');
    await page.waitForTimeout(200);

    await page.evaluate(() => openSong('grp'));
    await page.waitForTimeout(300);
    await page.evaluate(() => songMenu());
    await page.click('[data-a=delsong]');
    await page.waitForTimeout(200);
    t = await askText(page);
    ok(
      t === 'Supprimer « Chanson de groupe » de l’espace « Chorale » ? Elle disparaîtra pour tous ses membres.',
      `${nom} groupe avec groupe : ${t}`
    );
    await page.screenshot({ path: `${CAP}/${nom}-suppr-groupe.png` });
    await ctx.close();
  }
  await b.close();
  process.exit(bad ? 1 : 0);
})();
