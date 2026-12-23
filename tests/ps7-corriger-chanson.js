/* PS7 (5.62) : « Corriger ma chanson » dans les différences LRCLIB, calage qui entraîne les parties, source remplie
   à la création via LRCLIB. Servir le dépôt sur 8765 puis `node tests/ps7-corriger-chanson.js`. LRCLIB simulé,
   paroles inventées. Trois tailles, captures dans CAP (/tmp/ps7). */
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/ps7';
fs.mkdirSync(CAP, { recursive: true });
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK  ' : 'FAIL') + ' ' + m);
  if (!c) bad++;
};
const SONG = `{title: Le Phare du Matin}
{artist: Anaïs Delva}
{youtube: https://youtu.be/abcdefghijk}

## Couplet 1 @0:10
[Am]Je marche sur la plgae au lever du [F]jour
[C]Les vagues me murmurent un refrain d'a[G]mour
Une ligne que LRCLIB n'a pas

## Refrain @0:22
[F]Oh phare du matin
[G]Guide-moi vers demian
`;
const LRC = `[00:10.00] Je marche sur la plage au lever du jour
[00:14.50] Les vagues me murmurent un refrain d'amour
[00:18.00] Une ligne de plus chez LRCLIB
[00:22.00] Oh phare du matin
[00:26.00] Guide-moi vers demain
`;
const RESULTS = [{ id: 4242, trackName: 'Le Phare du Matin', artistName: 'Anaïs Delva', albumName: 'Marées', duration: 72, instrumental: false, plainLyrics: LRC.replace(/\[[^\]]*\]/g, ''), syncedLyrics: LRC }];
const VP = { telephone: [390, 844], tablette: [1024, 768], ordinateur: [1440, 900] };
(async () => {
  const b = await chromium.launch();
  for (const [nom, [w, h]] of Object.entries(VP)) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: nom !== 'ordinateur' }),
      page = await ctx.newPage();
    page.on('pageerror', e => ok(false, nom + ' erreur ' + e.message));
    await page.route('https://lrclib.net/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(RESULTS) }));
    await page.route('https://www.youtube.com/**', r => r.abort());
    await page.goto(BASE + 'index.html');
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs && typeof lrPlan === 'function');
    await page.waitForTimeout(300);

    // ---- corriger ma chanson ----
    await page.evaluate(SONG => {
      const s = normalizeSong(buildSong(parseAny(SONG)));
      s.id = 'ps7';
      return saveSong(s).then(() => openSong('ps7'));
    }, SONG);
    await page.evaluate(() => openEditor(cur(), false));
    await page.waitForTimeout(300);
    await page.click('[data-a=emode][data-m=timing]');
    await page.waitForTimeout(300);
    // ---- calage : les parties suivent chaque demi-seconde ----
    const sh = await page.evaluate(() => {
      const d = E.draft;
      d.parts[0].t = 10;
      d.parts[1].t = 20;
      d.parts[0].lines[0].tm = [10.2];
      d.parts[1].lines[0].tm = [20.2];
      const out = [];
      for (const dt of [0.5, 0.5, 0.5, -0.5, -0.5, -0.5]) {
        lrShift(dt);
        out.push(d.parts.map(p => p.t).join('/') + ':' + d.parts.map(p => p.lines[0].tm[0]).join('/'));
      }
      d.parts.forEach(p => delete p.lines[0].tm);
      return out;
    });
    ok(sh[0] === '10.5/20.5:10.7/20.7' && sh[1] === '11/21:11.2/21.2' && sh[5] === '10/20:10.2/20.2', `${nom} : parties et lignes suivent chaque ±0,5 s ` + sh.join(' '));

    await page.click('[data-a=lropen]');
    await page.waitForSelector('#ebody .lrr');
    await page.click('#ebody .lrr[data-i="0"]');
    await page.waitForSelector('#ebody .lrbig');
    await page.click('#ebody [data-a=lrdiff]');
    await page.waitForSelector('#ebody .lrdiff');
    ok(!(await page.$('#ebody .lrdr.fx')), `${nom} : mode correction éteint par défaut`);
    await page.click('#ebody [data-a=lrfxmode]');
    const n0 = await page.evaluate(() => ({ fx: $$('#ebody .lrdr.fx').length, go: $('#lrfxgo').disabled }));
    ok(n0.fx === 4 && n0.go, `${nom} : 4 différences sélectionnables, rien de coché (${n0.fx})`);
    await page.click('#ebody [data-a=lrfxall]');
    let n1 = await page.evaluate(() => $$('#ebody .lrdr.sel').length);
    ok(n1 === 4, `${nom} : tout sélectionner (${n1})`);
    await page.click('#ebody [data-a=lrfxwords]');
    n1 = await page.evaluate(() => $$('#ebody .lrdr.sel').length);
    ok(n1 === 2, `${nom} : tout sauf ajouts et suppressions (${n1})`);
    await page.click('#ebody .lrdr.song');
    await page.click('#ebody .lrdr.song');
    await page.click('#ebody .lrdr.chg');
    n1 = await page.evaluate(() => $$('#ebody .lrdr.sel').length);
    ok(n1 === 1, `${nom} : un appui coche, le suivant décoche (${n1})`);
    await page.click('#ebody .lrdr.chg');
    await page.screenshot({ path: `${CAP}/${nom}-corriger.png` });
    await page.click('#ebody [data-a=lrfxwords]');
    await page.click('#ebody [data-a=lrfxgo]');
    await page.waitForSelector('#ebody .lrbig');
    const r = await page.evaluate(() => E.draft.parts.map(p => p.lines.map(l => l.text).join(' // ')));
    ok(r[0].startsWith('Je marche sur la plage au lever du jour') && r[1].includes('vers demain'), `${nom} : mots corrigés ` + JSON.stringify(r));
    ok(r[0].includes("Une ligne que LRCLIB n'a pas"), `${nom} : lignes ajoutées/supprimées non touchées`);
    const f = await page.evaluate(() => E.draft.parts[0].lines[0].ch.map(c => c.p));
    ok(f[0] === 0 && f[1] === 'Je marche sur la plage au lever du '.length, `${nom} : accord F resté sur « jour » (${f})`);
    await page.click('#ebody [data-a=lrdiff]');
    await page.click('#ebody [data-a=lrfxmode]');
    await page.click('#ebody [data-a=lrfxall]');
    await page.click('#ebody [data-a=lrfxgo]');
    await page.waitForSelector('#ebody .lrbig');
    const r2 = await page.evaluate(() => E.draft.parts.map(p => p.lines.map(l => l.text).join(' // ')));
    ok(r2[0] === "Je marche sur la plage au lever du jour // Les vagues me murmurent un refrain d'amour // Une ligne de plus chez LRCLIB", `${nom} : ligne ajoutée à sa place, ligne absente retirée ` + JSON.stringify(r2));
    const nd = await page.evaluate(() => S.lr.plan.diff.filter(x => x.k !== 'eq').length);
    ok(nd === 0, `${nom} : plus aucune différence, retour au minutage (${nd})`);
    await page.screenshot({ path: `${CAP}/${nom}-apres.png` });

    // ---- création via LRCLIB : source remplie ----
    const src = await page.evaluate(RES => {
      lrNew(RES[0]);
      return { src: E.draft.src, note: E.draft.srcNote, type: srcTypeOf(E.draft) };
    }, RESULTS);
    ok(src.src === 'https://lrclib.net/api/get/4242' && src.note === 'LRCLIB' && src.type === 'ext', `${nom} : source remplie à la création (${src.src})`);
    await ctx.close();
  }
  await b.close();
  console.log(bad ? `\n${bad} échec(s)` : '\nTout est bon');
  process.exit(bad ? 1 : 0);
})();
