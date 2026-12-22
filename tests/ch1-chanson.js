/* CH1 (specs 5.5, § 3, 4.3, 5) : Listes…, étiquette de version et pastille, source dans Provenance, sauvegarde bk5.
   Servir le dépôt sur 8765 puis `node tests/ch1-chanson.js`. Captures dans CAP (/tmp/ch1). */
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/',
  CAP = process.env.CAP || '/tmp/ch1';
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
    // une ancienne sauvegarde bk5 et une migration marquée « avec sauvegarde »
    await page.evaluate(async () => {
      await DB.put('meta', JSON.stringify({ songs: [] }), 'bk5');
      await DB.put('meta', { at: 1, n: 0, v2: 0, bk: true }, 'mig5');
    });
    await page.reload();
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs && typeof famVers === 'function');
    const bk = await page.evaluate(async () => ({ bk5: (await DB.get('meta', 'bk5')) ?? null, mig5: await DB.get('meta', 'mig5') }));
    ok(bk.bk5 === null && bk.mig5 && bk.mig5.bk === false, nom + ' : bk5 effacée et mig5.bk à false');
    // deux versions d'une famille + source
    const id = await page.evaluate(async () => {
      const mk = (idv, sp, extra) =>
        normalizeSong({ id: idv, title: 'Chanson test', artist: 'Artiste', sp, fam: 'fx', parts: [{ id: 'p1', name: 'Couplet', type: 'couplet', lines: [{ id: 'l1', k: 'l', text: 'la la', ch: [{ p: 0, c: 'C' }] }] }], created: Date.now(), updated: Date.now(), ...extra });
      const a = mk('fx', 'me', { src: 'https://tabs.ultimate-guitar.com/tab/x/y-chords-1', srcType: 'ug', ctb: [{ n: 'Max', k: 'a' }] });
      const o = mk('fx__officiel', 'officiel', { up: null });
      await saveSong(a);
      S.songs.set(o.id, o);
      return a.id;
    });
    await page.evaluate(i => openSong(i), id);
    await page.waitForTimeout(500);
    const tag = await page.evaluate(() => ({ t: document.querySelector('.vtagb')?.textContent || null, bdg: document.querySelector('.vtagb .bdg.vv')?.getAttribute('aria-label') || null }));
    ok(tag.t !== null && !/versions\s*$/.test(tag.t.trim()) && (!tag.bdg || /versions/.test(tag.bdg)), nom + ' : étiquette sans « N versions » ' + JSON.stringify(tag));
    await page.screenshot({ path: `${CAP}/${nom}-chanson.png` });
    await page.evaluate(() => verMenu());
    await page.waitForTimeout(200);
    const vm = await page.evaluate(() => document.querySelector('#modal').textContent);
    ok(!/ par /.test(vm), nom + ' : menu des versions sans « par »');
    await page.screenshot({ path: `${CAP}/${nom}-menu-versions.png` });
    await page.evaluate(() => closeModal());
    const pv = await page.evaluate(() => provHTML(cur(), false));
    ok(/Ultimate Guitar<\/a> · grille d’origine/.test(pv), nom + ' : provenance avec source UG ' + pv.slice(-200));
    const pv2 = await page.evaluate(() => provHTML({ ...cur(), src: 'https://www.exemple.org/x', srcType: 'ext', ctb: [] }, false));
    ok(/exemple\.org<\/a> · grille d’origine/.test(pv2) && !/non renseignés/.test(pv2), nom + ' : autre lien, ctb vide');
    const pv3 = await page.evaluate(() => provHTML({ ...cur(), src: '', srcType: 'ext', srcNote: 'Carnet de Léa', ctb: [] }, false));
    ok(/Carnet de Léa/.test(pv3), nom + ' : note de source');
    const pv4 = await page.evaluate(() => provHTML({ ...cur(), src: '', srcType: 'orig', srcNote: '', ctb: [] }, false));
    ok(/non renseignés/.test(pv4), nom + ' : création originale, rien de plus');
    // recherche : pastille dans la ligne
    const row = await page.evaluate(() => badgesHTML(cur(), true));
    ok(/bdg vv/.test(row) && /2 versions/.test(row), nom + ' : pastille deux feuilles dans badgesHTML');
    await ctx.close();
  }
  console.log('erreurs de page :', errs.length ? errs : 'aucune');
  await b.close();
  process.exit(bad || errs.length ? 1 : 0);
})();
