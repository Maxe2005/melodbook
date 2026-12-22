/* VO1 (specs 5.5, § 7) : vocabulaire. Servir le dépôt sur 8765 puis `node tests/vo1-vocabulaire.js`.
   Captures dans CAP (/tmp/vo1). */
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/',
  CAP = process.env.CAP || '/tmp/vo1';
const errs = [];
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK  ' : 'FAIL') + ' ' + m);
  if (!c) bad++;
};
(async () => {
  const b = await chromium.launch();
  for (const [nom, vp] of [['telephone', { width: 390, height: 780 }], ['tablette', { width: 820, height: 1100 }], ['ordinateur', { width: 1280, height: 800 }]]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1 }),
      page = await ctx.newPage();
    page.on('pageerror', e => errs.push(nom + ' ' + e.message));
    await page.goto(BASE + 'index.html');
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs && typeof famVers === 'function');
    const t = await page.evaluate(async () => {
      const mk = (idv, sp, extra) =>
        normalizeSong({ id: idv, title: 'Chanson test', artist: 'Artiste', sp, fam: 'fx', parts: [{ id: 'p1', name: 'Couplet', type: 'couplet', lines: [{ id: 'l1', text: '[C]la la' }] }], ...extra });
      const a = mk('fx__me', 'me', { up: { s: 'officiel', id: 'fx__officiel', u: 1 }, src: 'https://tabs.ultimate-guitar.com/tab/x/y-chords-1', srcType: 'ug' });
      const o = mk('fx', 'officiel', {});
      S.songs.set(o.id, o);
      await saveSong(a);
      return {
        lab: verLabel(o, 'me'),
        labDirect: verLabel(o),
        prov: provHTML(a, false).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '),
        provO: provHTML(o, false).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
      };
    });
    ok(t.lab === 'Perso · liée à Officiel' && t.labDirect === 'Officiel', nom + ' : étiquette « ' + t.lab + ' »');
    ok(/Où elle est/.test(t.prov) && !/Famille|Espace actuel|Adaptation/.test(t.prov), nom + ' : Provenance sans Famille ni Espace actuel : ' + t.prov);
    ok(/Version modifiée de/.test(t.prov) && /première version/.test(t.provO), nom + ' : version modifiée / première version');
    await page.evaluate(() => openSong('fx__me'));
    await page.waitForTimeout(400);
    await page.evaluate(() => { const b = document.querySelector('.vtagb'); if (b) b.click(); });
    await page.waitForTimeout(300);
    const vm = await page.evaluate(() => (document.querySelector('.vlist') || {}).textContent || '');
    ok(/version modifiée|première version/.test(vm), nom + ' : menu des versions : ' + vm.slice(0, 80));
    await page.screenshot({ path: `${CAP}/${nom}-menu-versions.png` });
    await page.evaluate(() => closeModal());
    // menu ⋯ d'une chanson officielle : Ajouter à Perso (liée)
    await page.evaluate(() => {
      S.songs.set('fy', normalizeSong({ id: 'fy', title: 'Autre', artist: 'Artiste', sp: 'officiel', fam: 'fy', parts: [] }));
      openSong('fy');
    });
    await page.waitForTimeout(400);
    const tl = await page.evaluate(() => cpTiles(cur()).join(''));
    ok(/Ajouter à Perso \(liée\)<small>suit les mises à jour de Officiel<\/small>/.test(tl), nom + ' : tuile Ajouter à Perso (liée)');
    await page.evaluate(() => { songMenu(); });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${CAP}/${nom}-menu-liee.png` });
    await page.evaluate(() => closeModal());
    // guide : plus de « UG » seul hors pastille
    const g = await page.evaluate(() => (typeof AIDE !== 'undefined' ? JSON.stringify(AIDE) : ''));
    if (g) ok(!/\bUG\b/.test(g.replace(/« UG » \(Ultimate Guitar\)/g, '')), nom + ' : guide sans « UG » seul');
    await ctx.close();
  }
  ok(!errs.length, 'aucune erreur de page ' + errs.join(' | '));
  await b.close();
  process.exit(bad ? 1 : 0);
})();
