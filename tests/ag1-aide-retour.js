/* AG1 : retour dans le guide (Plus › Aide et guide). Servir le dépôt sur 8765 puis `node tests/ag1-aide-retour.js`.
   Pour chaque taille d'écran, chaque façon d'ouvrir une page du guide (depuis Plus, par « Page suivante »,
   depuis l'aide en contexte puis « Tout le guide », par lien #aide/…), le bouton « Aide et guide » de l'app
   comme le retour du navigateur ramènent à la liste dès le premier appui, puis le second va à l'écran d'avant.
   Ce qui est vérifié, c'est l'écran affiché (titre, liste des chapitres), pas seulement l'état interne : en 5.15
   l'état disait « liste » alors que le chapitre restait à l'écran. Le téléphone est un Android tactile (appuis
   réels, page.tap). Dernier cas : retour du navigateur avec l'aide en contexte ouverte, qui la ferme sans changer
   d'écran. */
const { chromium, devices } = require('playwright');
const BASE = 'http://localhost:8765/';
const SZ = {
  telephone: { ...devices['Pixel 7'] },
  tablette: { viewport: { width: 820, height: 1100 } },
  ordinateur: { viewport: { width: 1280, height: 800 } }
};
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK  ' : 'FAIL') + ' ' + m);
  if (!c) bad++;
};
(async () => {
  const b = await chromium.launch();
  for (const [nom, opt] of Object.entries(SZ)) {
    const ctx = await b.newContext(opt),
      page = await ctx.newPage(),
      touch = !!opt.hasTouch,
      press = sel => (touch ? page.tap(sel) : page.click(sel));
    page.on('pageerror', e => ok(false, nom + ' erreur ' + e.message));
    const boot = async () => {
      await page.goto(BASE + 'index.html');
      await page.waitForFunction(() => typeof S !== 'undefined' && S.songs);
      await page.waitForTimeout(700);
    };
    // état interne et écran réellement affiché
    const st = () =>
      page.evaluate(() => {
        const v = document.querySelector('#v-mset');
        return {
          v: S.view,
          sec: S.moreSec,
          p: S.aide.p,
          shown: v && !v.hidden,
          h1: v && v.querySelector('h1') ? v.querySelector('h1').textContent : '',
          list: !!(v && v.querySelector('#aidres .aidlist')),
          art: !!(v && v.querySelector('.aidfoot'))
        };
      });
    const toPlus = async () => {
      await press('#nav button[data-v=more]');
      await page.waitForTimeout(250);
      await press('[data-a=msec][data-k=aide]');
      await page.waitForTimeout(250);
    };
    const cas = {
      'depuis Plus': async () => {
        await toPlus();
        await press('[data-a=aidego]');
      },
      'page suivante (deux pages)': async () => {
        await toPlus();
        await press('[data-a=aidego]');
        await page.waitForTimeout(250);
        await press('.aidfoot [data-a=aidego].acc');
      },
      'aide en contexte › Tout le guide': async () => {
        await press('[data-a=aide]');
        await page.waitForTimeout(250);
        await press('[data-a=aidall]');
        await page.waitForTimeout(250);
        await press('[data-a=aidego]');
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
          if (how === 'bouton') await press('#v-mset:not([hidden]) .back');
          else await page.goBack();
          await page.waitForTimeout(400);
        };
        await back();
        const b1 = await st();
        await back();
        const b2 = await st();
        const t = `${nom} · ${how} · ${label}`;
        ok(a.v === 'mset' && a.p && a.art, `${t} : page ouverte (${a.p})`);
        ok(b1.v === 'mset' && b1.sec === 'aide' && !b1.p, `${t} : premier retour = liste du guide (état)`);
        ok(b1.shown && b1.h1 === 'Aide et guide' && b1.list && !b1.art, `${t} : premier retour = liste du guide à l'écran (« ${b1.h1} »)`);
        ok(b2.v !== 'mset', `${t} : second retour = écran d'avant (${b2.v})`);
      }
    // aide en contexte ouverte sur la liste du guide : le retour la ferme et la liste reste
    await boot();
    await toPlus();
    await page.evaluate(() => aideShow('bienvenue'));
    await page.waitForTimeout(250);
    await page.goBack();
    await page.waitForTimeout(400);
    const h = await page.evaluate(() => ({ on: aideOn(), v: S.view, h1: document.querySelector('#v-mset h1').textContent }));
    ok(!h.on && h.v === 'mset' && h.h1 === 'Aide et guide', `${nom} · aide en contexte : le retour la ferme sans changer d'écran (${h.v}, « ${h.h1} »)`);
    await ctx.close();
  }
  await b.close();
  console.log(bad ? bad + ' échec(s)' : 'tout passe');
  process.exit(bad ? 1 : 0);
})();
