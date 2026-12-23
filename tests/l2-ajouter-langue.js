/* L2 (5.41) : « Ajouter une langue » par collage (specs « deux langues », § 5). Servir le dépôt sur 8765 puis
   `node tests/l2-ajouter-langue.js`. Analyse du texte collé (en-têtes, accords au-dessus ou entre crochets,
   reprise ×2 pliée), association aux parties, placement des accords (repris du texte collé, transposé ou non,
   sinon par syllabes et « à revoir »), outils de l'aperçu (joindre, couper, déplacer, ligne vide, retirer),
   enregistrement par l'éditeur. Trois tailles, captures dans CAP (/tmp/l2). */
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/l2';
fs.mkdirSync(CAP, { recursive: true });
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK  ' : 'FAIL') + ' ' + m);
  if (!c) bad++;
};
const FR = `{title: Libérée, délivrée}
{artist: Anaïs Delva}

## Couplet 1
[Am]L'hiver s'installe dou[F]cement dans la nuit
[G]La neige est reine à son [C]tour

## Refrain x2
[Am]Libérée, déli[F]vrée
[C]Je ne mentirai plus ja[G]mais
`;
// paroles seules ; le refrain écrit deux fois (partie ×2) ; une ligne de trop dans le couplet
const EN = `The snow glows white on the mountain tonight
Not a footprint
to be seen

Let it go, let it go
Can't hold it back anymore

Let it go, let it go
Can't hold it back anymore
`;
// UG : accords au-dessus, transposés d'un ton (Bm G A D), avec en-têtes
const UG = `[Verse 1]
Bm                         G
The snow glows white on the mountain tonight
A                    D
Not a footprint to be seen

[Chorus]
Bm             G
Let it go, let it go
D                     A
Can't hold it back anymore
`;
const VP = { telephone: [390, 844], tablette: [1024, 768], ordinateur: [1440, 900] };
(async () => {
  const b = await chromium.launch();
  let first = true;
  for (const [nom, [w, h]] of Object.entries(VP)) {
    const ctx = await b.newContext({
        viewport: { width: w, height: h },
        serviceWorkers: 'block',
        hasTouch: nom !== 'ordinateur'
      }),
      page = await ctx.newPage();
    page.on('pageerror', e => ok(false, nom + ' erreur ' + e.message));
    await page.goto(BASE + 'index.html');
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs && typeof lgAddOpen === 'function');
    await page.waitForTimeout(400);
    if (first) {
      first = false;
      const r = await page.evaluate(
        ([FR, EN, UG]) => {
          const s = normalizeSong(buildSong(parseAny(FR)));
          const P1 = lgPasteMatch(s, lgPasteParse(EN)),
            P2 = lgPasteMatch(s, lgPasteParse(UG));
          const l0 = s.parts[0].lines[0];
          return {
            n1: s.parts.map((p, i) => (P1[i] || []).length),
            n2: s.parts.map((p, i) => (P2[i] || []).length),
            c2: P2[0][0].c,
            pl: lgPlace(l0, P2[0][0]),
            pl1: lgPlace(l0, P1[0][0])
          };
        },
        [FR, EN, UG]
      );
      ok(
        JSON.stringify(r.n1) === '[3,2]',
        'paroles seules : 3 lignes au couplet, refrain ×2 plié ' + JSON.stringify(r.n1)
      );
      ok(JSON.stringify(r.n2) === '[2,2]', 'UG avec en-têtes ' + JSON.stringify(r.n2));
      ok(
        r.c2 && r.c2.map(x => x.c).join() === 'Bm,G' && r.c2[1].p === 27,
        'accords au-dessus lus ' + JSON.stringify(r.c2)
      );
      ok(
        r.pl.rv === 0 && JSON.stringify(r.pl.p) === '[0,27]',
        'accords transposés du texte collé repris tels quels ' + JSON.stringify(r.pl)
      );
      ok(
        r.pl1.rv === 1 && JSON.stringify(r.pl1.p) === '[0,28]',
        'sans accords : par syllabes, à revoir ' + JSON.stringify(r.pl1)
      );
    }
    // ---- la fenêtre ----
    await page.evaluate(FR => {
      const s = normalizeSong(buildSong(parseAny(FR)));
      s.id = 'lg2';
      return saveSong(s).then(() => openSong('lg2'));
    }, FR);
    await page.waitForTimeout(300);
    await page.evaluate(() => songMenu());
    await page.waitForTimeout(200);
    ok(await page.isVisible('#modal [data-a=lgadd]'), `${nom} : « Ajouter une langue » dans le menu ⋯`);
    await page.click('#modal [data-a=lgadd]');
    await page.waitForTimeout(200);
    ok(
      (await page.inputValue('#lga')) === 'fr' && (await page.inputValue('#lgb')) === 'en',
      `${nom} : français et anglais par défaut`
    );
    await page.fill('#lgt', 'Let It Go');
    await page.fill('#lgr', 'Idina Menzel');
    await page.fill('#lgp', EN);
    await page.screenshot({ path: `${CAP}/${nom}-coller.png` });
    await page.click('#cmpbody [data-a=lgmap]');
    // une page, pas une fenêtre : retour de l'appareil = paroles collées (texte gardé), puis fermeture
    ok(await page.evaluate(() => $('#modal').hidden && !!$('#v-cmp') && !$('#v-cmp').hidden), `${nom} : « Ajouter une langue » est une page`);
    await page.screenshot({ path: `${CAP}/${nom}-page-association.png` });
    await page.goBack();
    await page.waitForTimeout(250);
    ok((await page.inputValue('#lgp')) === EN, `${nom} : retour de l'appareil : paroles collées gardées`);
    await page.goBack();
    await page.waitForTimeout(250);
    ok(await page.evaluate(() => !S.cmp && $('#v-cmp').hidden && S.view === 'song'), `${nom} : retour suivant : page fermée, chanson`);
    await page.evaluate(() => A.lgadd());
    await page.waitForTimeout(150);
    await page.fill('#lgt', 'Let It Go');
    await page.fill('#lgr', 'Idina Menzel');
    await page.fill('#lgp', EN);
    await page.click('#cmpbody [data-a=lgmap]');
    await page.waitForTimeout(300);
    ok(
      (await page.locator('#cmpbody .lgsec.bad').count()) === 1,
      `${nom} : le couplet en orange (une ligne de trop)`
    );
    ok((await page.locator('#cmpbody .lgrow.ex').count()) === 1, `${nom} : une ligne « en trop »`);
    ok((await page.locator('#cmpbody .lgrv').count()) >= 3, `${nom} : accords « à revoir »`);
    await page.screenshot({ path: `${CAP}/${nom}-associer.png`, fullPage: false });
    // joindre « Not a footprint » et « to be seen »
    await page.click('#cmpbody [data-a=lgjoin][data-pi="0"][data-i="1"]');
    await page.waitForTimeout(200);
    ok((await page.locator('#cmpbody .lgsec.bad').count()) === 0, `${nom} : après Joindre, plus d'orange`);
    ok(
      (await page.inputValue('.lgin[data-pi="0"][data-i="1"]')) === 'Not a footprint to be seen',
      `${nom} : lignes jointes`
    );
    // couper au curseur, puis rejoindre
    await page.evaluate(() => {
      const e = document.querySelector('.lgin[data-pi="0"][data-i="1"]');
      e.focus();
      e.setSelectionRange(15, 15);
    });
    await page.click('#cmpbody [data-a=lgcut][data-pi="0"][data-i="1"]');
    await page.waitForTimeout(200);
    ok(
      (await page.inputValue('.lgin[data-pi="0"][data-i="2"]')) === 'to be seen',
      `${nom} : coupée au curseur`
    );
    await page.click('#cmpbody [data-a=lgjoin][data-pi="0"][data-i="1"]');
    // déplacer la première ligne du refrain vers le couplet, puis la rendre
    await page.click('#cmpbody [data-a=lgup][data-pi="1"]');
    await page.waitForTimeout(150);
    ok((await page.locator('#cmpbody .lgsec.bad').count()) === 2, `${nom} : ligne montée dans le couplet`);
    await page.click('#cmpbody [data-a=lgdn][data-pi="0"]');
    await page.waitForTimeout(150);
    ok((await page.locator('#cmpbody .lgsec.bad').count()) === 0, `${nom} : et redescendue`);
    // corriger une ligne à la main : l'aperçu suit
    await page.fill('.lgin[data-pi="1"][data-i="0"]', 'Let it go, let it go!');
    await page.waitForTimeout(100);
    ok(
      (await page.textContent('.lgpv[data-pi="1"][data-i="0"]')).includes('go!'),
      `${nom} : l'aperçu suit la saisie`
    );
    await page.click('#cmpbody [data-a=lgok]');
    await page.waitForTimeout(600);
    const s = await page.evaluate(() => {
      const s = S.songs.get('lg2');
      return {
        lg: s.lg,
        tw: s.parts.map(p => p.lines.map(l => l.tw && l.tw.t)),
        rv: lgTodo(s),
        view: S.view,
        tag: !!document.querySelector('#songc .lgb')
      };
    });
    ok(
      s.lg && s.lg.b === 'en' && s.lg.t === 'Let It Go' && s.lg.ar === 'Idina Menzel',
      `${nom} : langues enregistrées`
    );
    ok(
      JSON.stringify(s.tw) ===
        JSON.stringify([
          ['The snow glows white on the mountain tonight', 'Not a footprint to be seen'],
          ['Let it go, let it go!', "Can't hold it back anymore"]
        ]),
      `${nom} : traductions ` + JSON.stringify(s.tw)
    );
    ok(
      s.rv === 4 && s.view === 'song' && s.tag,
      `${nom} : retour à la lecture, pastille FR · EN, 4 lignes à revoir (${s.rv})`
    );
    ok(
      !(await page.evaluate(() => (songMenu(), !!document.querySelector('#modal [data-a=lgadd]')))),
      `${nom} : plus d'« Ajouter une langue » une fois deux langues`
    );
    await page.evaluate(() => closeModal());
    // UG transposé : accords repris, rien à revoir
    await page.evaluate(FR => {
      const s = normalizeSong(buildSong(parseAny(FR)));
      s.id = 'lg3';
      return saveSong(s).then(() => openSong('lg3'));
    }, FR);
    await page.waitForTimeout(200);
    await page.evaluate(() => A.lgadd());
    await page.fill('#lgp', UG);
    await page.click('#cmpbody [data-a=lgmap]');
    await page.waitForTimeout(200);
    ok((await page.locator('#cmpbody .lgrv').count()) === 0, `${nom} : UG transposé, aucun accord à revoir`);
    await page.click('#cmpbody [data-a=lgok]');
    await page.waitForTimeout(500);
    ok(
      (await page.evaluate(() => lgTodo(S.songs.get('lg3')))) === 0,
      `${nom} : enregistrée sans ligne à revoir`
    );
    await ctx.close();
  }
  await b.close();
  console.log(bad ? `${bad} échec(s)` : 'tout est bon');
  process.exit(bad ? 1 : 0);
})();
