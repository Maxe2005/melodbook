/* Page des différences ouverte depuis une fenêtre (ex. proposition) : la fenêtre passe derrière, la page est seule à l'écran,
   le retour rouvre la fenêtre au premier appui. Servir le dépôt sur 8765 puis `node tests/cmp-fenetre-derriere.js`. */
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK  ' : 'FAIL') + ' ' + m);
  if (!c) bad++;
};
(async () => {
  const b = await chromium.launch();
  for (const [nom, vp] of [['telephone', { width: 390, height: 780 }], ['tablette', { width: 820, height: 1100 }], ['ordinateur', { width: 1280, height: 800 }]]) {
    const page = await (await b.newContext({ viewport: vp })).newPage();
    await page.goto(BASE + 'index.html');
    await page.waitForFunction(() => typeof S !== 'undefined' && typeof diffModal === 'function');
    await page.evaluate(() => {
      const mk = t => normalizeSong({ id: 'x' + t, title: 'T', artist: 'A', parts: [{ id: 'p1', name: 'Couplet', type: 'couplet', lines: [{ id: 'l1', text: t }] }] });
      window.__open = () => modal('<div id="pop"><button data-a="mclose">Plus tard</button>Proposition</div>');
      window.__open();
      diffModal({ title: 'T', a: mk('un'), b: mk('deux'), la: 'A', lb: 'B', back: window.__open, backLbl: 'Proposition', actions: [] });
    });
    await page.waitForTimeout(300);
    const st = () => page.evaluate(() => ({ modal: !$('#modal').hidden, cmp: !!S.cmp, vis: !$('#v-cmp').hidden }));
    let s = await st();
    ok(!s.modal && s.cmp && s.vis, nom + ' : la page est seule à l\'écran, la proposition est derrière');
    await page.screenshot({ path: `/tmp/cmp-${nom}.png` });
    await page.evaluate(() => cmpBack());
    await page.waitForTimeout(200);
    s = await st();
    ok(s.modal && !s.cmp && (await page.$('#pop')) !== null, nom + ' : un seul retour rouvre la proposition');
  }
  await b.close();
  process.exit(bad ? 1 : 0);
})();
