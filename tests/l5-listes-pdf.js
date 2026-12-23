/* L5 (5.44) : chansons en deux langues dans les listes (lgl), le PDF, les voix secondaires de la seconde langue,
   l'autre langue sous chaque ligne et le chapitre d'aide (specs « deux langues », § 2.5, § 4, § 9).
   Servir le dépôt sur 8765 puis `node tests/l5-listes-pdf.js`. Trois tailles, captures dans CAP (/tmp/l5). */
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/l5';
fs.mkdirSync(CAP, { recursive: true });
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK  ' : 'FAIL') + ' ' + m);
  if (!c) bad++;
};
const BI = `{title: Libérée, délivrée}
{artist: Anaïs Delva}
{language: fr}
{language_2: en}
{title_2: Let It Go}
{artist_2: Idina Menzel}

## Refrain
[Am]Libérée, déli[F]vrée
~en [Am]Let it go, let it [F]go
[C]Je ne mentirai plus ja[G]mais
~en [C]Can't hold it back any[G]more
`;
const VP = { telephone: [390, 844], tablette: [1024, 768], ordinateur: [1440, 900] };
(async () => {
  const b = await chromium.launch();
  for (const [nom, [w, h]] of Object.entries(VP)) {
    const ctx = await b.newContext({
        viewport: { width: w, height: h },
        serviceWorkers: 'block',
        hasTouch: nom !== 'ordinateur'
      }),
      page = await ctx.newPage();
    page.on('pageerror', e => ok(false, nom + ' erreur ' + e.message));
    await page.goto(BASE + 'index.html');
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs && typeof lgListSet === 'function');
    await page.waitForTimeout(300);
    await page.evaluate(async BI => {
      const s = normalizeSong(buildSong(parseAny(BI)));
      s.id = 'bi';
      await saveSong(s);
      await saveList({
        id: 'L1',
        name: 'Concert',
        songIds: ['bi'],
        sp: 'me',
        lab: {},
        created: 1,
        updated: 1
      });
    }, BI);

    // normList garde lgl, seulement pour les familles de la liste et des codes valides
    const nl = await page.evaluate(() =>
      normList({ id: 'X', name: 'x', songIds: ['bi'], lgl: { bi: 'en', zz: 'en', bi2: 'pas une langue' } })
    );
    ok(
      JSON.stringify(nl.lgl) === '{"bi":"en"}',
      nom + ' normList garde lgl de la liste : ' + JSON.stringify(nl.lgl)
    );
    ok(
      (await page.evaluate(
        () => 'lgl' in normList({ id: 'X', name: 'x', songIds: ['bi'], lgl: { bi: 'xx1' } })
      )) === false,
      nom + ' normList sans lgl valide : pas de champ'
    );

    // menu d'une entrée de liste : « Chanter en anglais dans cette liste »
    await page.evaluate(() => A.openlist({ dataset: { id: 'L1' } }));
    await page.waitForTimeout(200);
    await page.click('.lrow [data-a="lsmenu"]');
    await page.waitForTimeout(200);
    const tile = page.locator('#modal [data-a="lgltile"]');
    ok(
      (await tile.textContent()).includes('Chanter en anglais dans cette liste'),
      nom + ' tuile Chanter en anglais'
    );
    await tile.click();
    await page.waitForTimeout(300);
    ok((await page.evaluate(() => S.lists.get('L1').lgl.bi)) === 'en', nom + ' lgl retenu');
    ok(
      (await page.locator('.lrow .t1').first().textContent()).includes('Let It Go'),
      nom + ' entrée de liste en anglais'
    );
    if (nom === 'telephone') await page.screenshot({ path: CAP + '/liste-' + nom + '.png' });

    // ouverte depuis la liste : en anglais, sans toucher la couche perso
    await page.click('.lrow [data-a="lopen"]');
    await page.waitForTimeout(400);
    ok(
      (await page.locator('#songc .sb').textContent()).includes('Let it go'),
      nom + ' ouverte depuis la liste en anglais'
    );
    ok((await page.evaluate(() => S.songs.get('bi').lgv)) === undefined, nom + ' lgv inchangé');
    // bascule dans la liste : choix de la séance, proposé à la liste
    await page.evaluate(() => A.lgsw());
    await page.waitForTimeout(300);
    ok(
      (await page.locator('#songc .sb').textContent()).includes('Libérée'),
      nom + ' bascule en français dans la liste'
    );
    ok(
      (await page.locator('#toast [data-a="lglkeep"]').count()) === 1,
      nom + ' propose « Retenir pour cette liste »'
    );
    await page.evaluate(() => A.lglkeep());
    await page.waitForTimeout(200);
    ok(
      (await page.evaluate(() => S.lists.get('L1').lgl.bi)) === 'fr',
      nom + ' français retenu pour la liste'
    );
    // hors liste : couche perso (langue principale)
    await page.evaluate(() => {
      S.listCtx = null;
      rSong();
    });
    ok(
      (await page.locator('#songc .sb').textContent()).includes('Libérée'),
      nom + ' hors liste : langue principale'
    );

    // l'autre langue sous chaque ligne
    await page.evaluate(() => {
      S.prefs.lgSub = '1';
      rSong();
    });
    await page.waitForTimeout(200);
    const subs = await page.locator('#songc .lgsub').allTextContents();
    ok(
      subs.length === 2 && subs[0].includes('Let it go, let it go'),
      nom + ' sous chaque ligne : ' + subs.join(' | ')
    );
    if (nom !== 'tablette') await page.screenshot({ path: CAP + '/sous-ligne-' + nom + '.png' });
    await page.evaluate(() => {
      S.prefs.lgSub = '';
      rSong();
    });
    ok((await page.locator('#songc .lgsub').count()) === 0, nom + ' réglage coupé : rien sous les lignes');

    // voix secondaires propres à la seconde langue (tw.vx)
    const vx = await page.evaluate(() => {
      const s = clone(S.songs.get('bi'));
      s.voices = [{ id: 'v1', name: 'Chœurs', color: '#c33' }];
      const l = s.parts[0].lines[0];
      l.vx = [{ v: 'v1', segs: [{ p: 0, t: 'ah' }] }];
      l.tw.vx = [{ v: 'v1', segs: [{ p: 0, t: 'oh' }] }];
      const n = normalizeSong(s),
        b = lgView(n, 'b', false).parts[0].lines[0],
        a = lgView(n, 'a', false).parts[0].lines[0];
      return [a.vx && a.vx[0].segs[0].t, b.vx && b.vx[0].segs[0].t, n.parts[0].lines[0].tw.vx ? 1 : 0];
    });
    ok(vx.join() === 'ah,oh,1', nom + ' voix secondaires de chaque langue : ' + vx.join());

    // PDF : chanson seule, langue au choix et les deux à la suite
    await page.evaluate(() => pdfModal());
    await page.waitForTimeout(300);
    ok((await page.locator('#modal .pdflg button').count()) === 3, nom + ' PDF : choix de la langue');
    await page.click('#modal .pdflg button[data-v="2"]');
    await page.waitForFunction(() => S.pdf && S.pdf.lay && S.pdf.lay.pages.length === 2, null, {
      timeout: 20000
    });
    const pd = await page.evaluate(() => ({
      t: S.pdf.songs.map(s => s.title),
      n: S.pdf.lay.pages.length,
      l2: S.pdf.songs[1].parts[0].lines[0].text
    }));
    ok(
      pd.t.join(' / ') === 'Libérée, délivrée / Let It Go' && pd.n === 2,
      nom + ' PDF les deux : ' + JSON.stringify(pd)
    );
    if (nom === 'ordinateur') await page.screenshot({ path: CAP + '/pdf-' + nom + '.png' });
    await page.click('#modal .pdflg button[data-v="b"]');
    await page.waitForTimeout(200);
    ok(
      (await page.evaluate(() => S.pdf.songs.length === 1 && S.pdf.songs[0].title)) === 'Let It Go',
      nom + ' PDF en anglais'
    );
    await page.evaluate(() => closeModal());
    // PDF d'une liste : la langue de la liste
    await page.evaluate(() => lgListSet(S.lists.get('L1'), 'bi', 'en'));
    await page.evaluate(() => pdfModal('L1'));
    await page.waitForTimeout(200);
    ok(
      (await page.evaluate(() => S.pdf.songs[0].title)) === 'Let It Go' &&
        (await page.locator('#modal .pdflg').count()) === 0,
      nom + ' PDF de liste dans la langue de la liste'
    );
    await page.evaluate(() => closeModal());

    // aide : chapitre « Chansons en deux langues »
    ok(
      await page.evaluate(() =>
        AIDE.some(c => c.id === 'deux-langues' && c.corps.includes('Ajouter une langue'))
      ),
      nom + ' chapitre d’aide'
    );
    await ctx.close();
  }
  await b.close();
  console.log(bad ? bad + ' échec(s)' : 'tout est bon');
  process.exit(bad ? 1 : 0);
})();
