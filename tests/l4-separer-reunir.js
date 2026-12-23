/* L4 (5.43) : séparer les langues, réunir deux chansons, changer la langue principale (specs « deux langues »,
   § 8). Servir le dépôt sur 8765 puis `node tests/l4-separer-reunir.js`. Trois tailles, captures dans CAP
   (/tmp/l4). */
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/l4';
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
const FR = `{title: Ce rêve bleu}
{artist: Karine Costa}

## Refrain
[D]Ce rêve [G]bleu
[A]C'est un nouveau [D]monde en couleurs
`;
const EN = `{title: A Whole New World}
{artist: Lea Salonga}

## Refrain
[D]A whole new [G]world
[A]A new fantastic point of [D]view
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
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs && typeof lgSplit === 'function');
    await page.waitForTimeout(300);
    await page.evaluate(
      ([BI, FR, EN]) => {
        const mk = (t, id) => {
          const s = normalizeSong(buildSong(parseAny(t)));
          s.id = id;
          return saveSong(s);
        };
        return Promise.all([mk(BI, 'bi'), mk(FR, 'fr1'), mk(EN, 'en1')]).then(() =>
          Promise.all([
            saveList({
              id: 'L1',
              name: 'Disney',
              songIds: ['bi', 'en1'],
              sp: 'me',
              lab: {},
              created: 1,
              updated: 1
            }),
            saveList({
              id: 'L2',
              name: 'Concert',
              songIds: ['en1'],
              sp: 'me',
              lab: {},
              created: 1,
              updated: 1
            })
          ])
        );
      },
      [BI, FR, EN]
    );

    // ---- langue principale ----
    await page.evaluate(() => openSong('bi'));
    await page.waitForTimeout(200);
    await page.evaluate(() => songMenu());
    await page.waitForTimeout(150);
    ok(
      (await page.isVisible('#modal [data-a=lgmain]')) && (await page.isVisible('#modal [data-a=lgsplit]')),
      `${nom} : menu ⋯ : Langue principale et Séparer`
    );
    await page.screenshot({ path: `${CAP}/${nom}-menu.png` });
    await page.click('#modal [data-a=lgmain]');
    await page.click('#modal [data-a=mok]');
    await page.waitForTimeout(500);
    let s = await page.evaluate(() => JSON.parse(JSON.stringify(S.songs.get('bi'))));
    ok(
      s.title === 'Let It Go' &&
        s.artist === 'Idina Menzel' &&
        s.lg.a === 'en' &&
        s.lg.b === 'fr' &&
        s.lg.t === 'Libérée, délivrée' &&
        s.parts[0].lines[0].text === 'Let it go, let it go' &&
        s.parts[0].lines[0].tw.t === 'Libérée, délivrée',
      `${nom} : l'anglais est la langue principale ` + JSON.stringify([s.title, s.lg])
    );
    ok(
      JSON.stringify(s.parts[0].lines[0].ch) === '[{"p":0,"c":"Am"},{"p":18,"c":"F"}]' &&
        JSON.stringify(s.parts[0].lines[0].tw.p) === '[0,13]',
      `${nom} : places des accords échangées`
    );

    // ---- séparer ----
    await page.evaluate(() => songMenu());
    await page.click('#modal [data-a=lgsplit]');
    await page.waitForTimeout(150);
    ok((await page.textContent('#modal')).includes('1 liste'), `${nom} : la fenêtre propose les listes`);
    await page.screenshot({ path: `${CAP}/${nom}-separer.png` });
    await page.click('#modal [data-a=lgsplok]');
    await page.waitForTimeout(600);
    const r = await page.evaluate(() => {
      const a = S.songs.get('bi'),
        n = [...S.songs.values()].find(x => x.from && x.from.id === 'bi');
      return {
        a: JSON.parse(JSON.stringify(a)),
        n: n && JSON.parse(JSON.stringify(n)),
        L1: S.lists.get('L1').songIds
      };
    });
    ok(
      !r.a.lg && !r.a.parts[0].lines.some(l => l.tw) && r.a.title === 'Let It Go',
      `${nom} : l'originale garde une seule langue`
    );
    ok(
      r.n &&
        r.n.title === 'Libérée, délivrée' &&
        r.n.artist === 'Anaïs Delva' &&
        !r.n.lg &&
        r.n.parts[0].lines[0].text === 'Libérée, délivrée' &&
        JSON.stringify(r.n.parts[0].lines[0].ch) === '[{"p":0,"c":"Am"},{"p":13,"c":"F"}]',
      `${nom} : nouvelle chanson en français, mêmes accords à leur place`
    );
    ok(
      r.n && r.n.fam === r.n.id && JSON.stringify(r.L1) === JSON.stringify(['bi', r.n.id, 'en1']),
      `${nom} : nouvelle famille, ajoutée après dans la liste ` + JSON.stringify(r.L1)
    );

    // ---- réunir ----
    await page.evaluate(() => openSong('fr1'));
    await page.waitForTimeout(200);
    await page.evaluate(() => songMenu());
    await page.click('#modal [data-a=lgjoin0]');
    await page.waitForTimeout(150);
    await page.fill('#lgjq', 'whole');
    await page.waitForTimeout(150);
    ok(
      (await page.locator('#lgjl [data-a=lgjoinpick]').count()) === 1,
      `${nom} : recherche de l'autre chanson`
    );
    await page.screenshot({ path: `${CAP}/${nom}-reunir-choix.png` });
    await page.click('#lgjl [data-a=lgjoinpick]');
    await page.waitForTimeout(250);
    ok(
      (await page.locator('#cmpbody .lgmap').count()) === 1 &&
        (await page.locator('#cmpbody .lgrv').count()) === 0,
      `${nom} : association directe, accords repris sans rien à revoir`
    );
    await page.screenshot({ path: `${CAP}/${nom}-reunir-association.png` });
    await page.click('#cmpbody [data-a=lgok]');
    await page.waitForTimeout(700);
    const j = await page.evaluate(() => ({
      s: JSON.parse(JSON.stringify(S.songs.get('fr1'))),
      gone: !S.songs.has('en1'),
      L1: S.lists.get('L1').songIds,
      L2: S.lists.get('L2').songIds
    }));
    ok(
      j.s.lg &&
        j.s.lg.t === 'A Whole New World' &&
        j.s.lg.ar === 'Lea Salonga' &&
        j.s.parts[0].lines[1].tw.t === 'A new fantastic point of view' &&
        JSON.stringify(j.s.parts[0].lines[1].tw.p) === '[0,25]',
      `${nom} : réunies ` + JSON.stringify(j.s.parts[0].lines[1].tw)
    );
    ok(
      j.gone && !j.L1.includes('en1') && j.L1.includes('fr1') && JSON.stringify(j.L2) === '["fr1"]',
      `${nom} : l'autre supprimée, ses listes passées à la chanson réunie ` + JSON.stringify([j.L1, j.L2])
    );
    await ctx.close();
  }
  await b.close();
  console.log(bad ? `${bad} échec(s)` : 'tout est bon');
  process.exit(bad ? 1 : 0);
})();
