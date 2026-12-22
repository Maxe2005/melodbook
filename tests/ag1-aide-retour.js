/* AG1 : retour dans le guide (Plus › Aide et guide). Servir le dépôt sur 8765 puis `node tests/ag1-aide-retour.js`.
   Pour chaque taille d'écran, chaque façon d'ouvrir une page du guide (depuis Plus, par « Page suivante »,
   depuis l'aide en contexte puis « Tout le guide », par lien #aide/…), le bouton « Aide et guide » de l'app
   comme le retour du navigateur ramènent à la liste dès le premier appui, puis le second va à l'écran d'avant. */
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const SZ = { telephone: { width: 390, height: 780 }, tablette: { width: 820, height: 1100 }, ordinateur: { width: 1280, height: 800 } };
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK  ' : 'FAIL') + ' ' + m);
  if (!c) bad++;
};
(async () => {
  const b = await chromium.launch();
  for (const [nom, vp] of Object.entries(SZ)) {
    const ctx = await b.newContext({ viewport: vp }),
      page = await ctx.newPage();
    page.on('pageerror', e => ok(false, nom + ' erreur ' + e.message));
    const boot = async () => {
      await page.goto(BASE + 'index.html');
      await page.waitForFunction(() => typeof S !== 'undefined' && S.songs);
      await page.waitForTimeout(700);
    };
    const st = () => page.evaluate(() => ({ v: S.view, sec: S.moreSec, p: S.aide.p }));
    const toPlus = async () => {
      await page.click('#nav button[data-v=more]');
      await page.waitForTimeout(250);
      await page.click('[data-a=msec][data-k=aide]');
      await page.waitForTimeout(250);
    };
    const cas = {
      'depuis Plus': async () => {
        await toPlus();
        await page.click('[data-a=aidego]');
      },
      'page suivante (deux pages)': async () => {
        await toPlus();
        await page.click('[data-a=aidego]');
        await page.waitForTimeout(250);
        await page.click('.aidfoot [data-a=aidego].acc');
      },
      'aide en contexte › Tout le guide': async () => {
        await page.click('[data-a=aide]');
        await page.waitForTimeout(250);
        await page.click('[data-a=aidall]');
        await page.waitForTimeout(250);
        await page.click('[data-a=aidego]');
      },
      'lien #aide/…': async () => {
        await page.evaluate(() => (location.hash = '#aide/bienvenue'));
      }
    };
    for (const how of ['bouton', 'navigateur'])
      for (const [label, open] of Object.entries(cas)) {
        await boot();
        await open();
        await page.waitForTimeout(350);
        const a = await st();
        const back = async () => {
          if (how === 'bouton') await page.click('#v-mset:not([hidden]) .back');
          else await page.goBack();
          await page.waitForTimeout(400);
        };
        await back();
        const b1 = await st();
        await back();
        const b2 = await st();
        ok(a.v === 'mset' && a.p, `${nom} · ${how} · ${label} : page ouverte (${a.p})`);
        ok(b1.v === 'mset' && b1.sec === 'aide' && !b1.p, `${nom} · ${how} · ${label} : premier retour = liste du guide`);
        ok(b2.v !== 'mset', `${nom} · ${how} · ${label} : second retour = écran d'avant (${b2.v})`);
      }
    await ctx.close();
  }
  await b.close();
  console.log(bad ? bad + ' échec(s)' : 'tout passe');
  process.exit(bad ? 1 : 0);
})();
