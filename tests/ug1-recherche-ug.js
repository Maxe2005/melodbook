/* UG1 : menu ⋯ de la Recherche, entrées Ultimate Guitar. Servir le dépôt sur 8765 puis `node tests/ug1-recherche-ug.js`.
   Android (Pixel 7, appuis réels) : « Chercher sur Ultimate Guitar dans l'app » ferme le menu, copie la recherche
   et ouvre le lien intent:// de l'app (ugNav, remplacé ici pour ne pas quitter la page) ; si la page reste
   visible (lien refusé sans message), un message propose « Chercher sur le site », qui ouvre la recherche web.
   « … sur le site » ouvre la recherche web. Ordinateur : une seule entrée, la recherche web. */
const { chromium, devices } = require('playwright');
const BASE = 'http://localhost:8765/';
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK  ' : 'FAIL') + ' ' + m);
  if (!c) bad++;
};
const WEB = /ultimate-guitar\.com\/search\.php\?.*value=Brassens/;
(async () => {
  const b = await chromium.launch();
  for (const [nom, opt] of Object.entries({ android: { ...devices['Pixel 7'] }, ordinateur: { viewport: { width: 1280, height: 800 } } })) {
    const ctx = await b.newContext(opt),
      page = await ctx.newPage(),
      press = sel => (opt.hasTouch ? page.tap(sel) : page.click(sel));
    await ctx.route(/ultimate-guitar\.com/, r => r.fulfill({ body: 'ug', contentType: 'text/html' }));
    page.on('pageerror', e => ok(false, nom + ' erreur ' + e.message));
    const boot = async () => {
      await page.goto(BASE + 'index.html');
      await page.waitForFunction(() => typeof S !== 'undefined' && S.songs);
      await page.waitForTimeout(600);
      await page.evaluate(() => {
        S.q = 'Brassens';
        window.__nav = [];
        window.ugNav = u => window.__nav.push(u);
      });
      await press('#shmore');
      await page.waitForTimeout(250);
    };
    const tiles = () => page.$$eval('#modal:not([hidden]) [data-a]', l => l.map(x => x.textContent.trim()));
    const popup = async fn => {
      const w = ctx.waitForEvent('page', { timeout: 3000 }).catch(() => null);
      const done = await fn().then(() => true, () => false);
      const p = done ? await w : null;
      if (!p) return '';
      await p.waitForLoadState().catch(() => {});
      const u = p.url();
      await p.close();
      return u;
    };
    if (nom === 'android') {
      await boot();
      const t = await tiles();
      ok(t.some(x => /dans l’app/.test(x)) && t.some(x => /sur le site/.test(x)), `${nom} : deux entrées UG dans le menu (${t.join(' | ')})`);
      await press('#modal [data-a=shug]');
      await page.waitForTimeout(800);
      const r = await page.evaluate(() => ({ nav: window.__nav, modal: document.querySelector('#modal').hidden }));
      ok(r.modal, `${nom} : « dans l'app » ferme le menu`);
      ok(r.nav.length === 1 && /^intent:\/\/.*package=com\.ultimateguitar\.tabs/.test(r.nav[0]), `${nom} : « dans l'app » ouvre le lien de l'app (${r.nav[0] || 'rien'})`);
      await page.waitForTimeout(2200);
      const tst = await page.evaluate(() => {
        const t = document.querySelector('#toast');
        return t.hidden ? '' : t.textContent;
      });
      ok(/ne s’est pas ouverte/.test(tst), `${nom} : app pas ouverte, un message le dit (${tst})`);
      const u1 = await popup(() => press('#toast [data-a=shugweb]'));
      ok(WEB.test(u1), `${nom} : le message ouvre la recherche sur le site (${u1})`);
      await boot();
      const u2 = await popup(() => press('#modal [data-a=shugweb]'));
      ok(WEB.test(u2), `${nom} : « sur le site » ouvre la recherche web (${u2})`);
    } else {
      await boot();
      const t = await tiles();
      ok(!t.some(x => /dans l’app/.test(x)), `${nom} : pas d'entrée « dans l'app »`);
      const u = await popup(() => press('#modal [data-a=shugweb]'));
      ok(WEB.test(u), `${nom} : « Chercher sur Ultimate Guitar » ouvre la recherche web (${u})`);
    }
    await ctx.close();
  }
  await b.close();
  console.log(bad ? bad + ' échec(s)' : 'tout passe');
  process.exit(bad ? 1 : 0);
})();
