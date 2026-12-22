/* L3 (5.42) : éditeur dans les deux langues et report obligatoire (specs « deux langues », § 6 et 7). Servir le
   dépôt sur 8765 puis `node tests/l3-corriger-reporter.js`. L'éditeur s'ouvre dans la langue lue ; pastille
   FR · EN de l'éditeur (échange aller-retour sans perte) ; paroles anglaises corrigées sans fenêtre ; accord
   ajouté (les autres gardent leur place dans l'autre langue, le nouveau est placé et à revoir) ; accord renommé ;
   ligne ajoutée avec sa traduction tapée dans la fenêtre ; partie supprimée ; lignes à revoir (bandeau, marge,
   Suivante, Tout est bon) ; « Revoir dans l'éditeur ». Trois tailles, captures dans CAP (/tmp/l3). */
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/l3';
fs.mkdirSync(CAP, { recursive: true });
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK  ' : 'FAIL') + ' ' + m);
  if (!c) bad++;
};
const TXT = `{title: Libérée, délivrée}
{artist: Anaïs Delva}
{language: fr}
{language_2: en}
{title_2: Let It Go}

## Couplet 1
[Am]L'hiver s'installe dou[F]cement dans la nuit
~en [Am]The snow glows white on the [F]mountain tonight
[G]La neige est reine à son [C]tour
~en [G]Not a footprint to be [C]seen

## Pont
[Dm]Un royaume de solitude
~en [Dm]A kingdom of isolation

## Refrain
[Am]Libérée, déli[F]vrée
~en [Am]Let it go, let it [F]go
[C]Je ne mentirai plus ja[G]mais
~en? [C]Can't hold it back any[G]more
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
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs && typeof lgEdSave === 'function');
    await page.waitForTimeout(300);
    const reset = async lgv =>
      page.evaluate(
        ([TXT, lgv]) => {
          const s = normalizeSong(buildSong(parseAny(TXT)));
          s.id = 'lg3';
          if (lgv) s.lgv = lgv;
          E = null;
          return saveSong(s).then(() => openSong('lg3'));
        },
        [TXT, lgv]
      );
    const song = () => page.evaluate(() => JSON.parse(JSON.stringify(S.songs.get('lg3'))));
    const modalOpen = () => page.evaluate(() => !$('#modal').hidden && !!$('#modal .lgrep'));

    // ---- l'éditeur s'ouvre dans la langue lue (anglais) ; paroles corrigées sans fenêtre ----
    await reset('en');
    await page.evaluate(() => openEditor(cur(), false));
    await page.waitForTimeout(300);
    const e1 = await page.evaluate(() => ({
      lgb: E.lgb,
      t: E.draft.title,
      l0: E.draft.parts[0].lines[0].text,
      tag: document.querySelector('.lgb[data-a=lgedsw] .on')?.textContent,
      ban: document.querySelector('#ebanner .lgban')?.textContent || '',
      mark: document.querySelectorAll('#ebody .el.lgra').length
    }));
    ok(
      e1.lgb && e1.t === 'Let It Go' && e1.l0.startsWith('The snow') && e1.tag === 'EN',
      `${nom} : éditeur en anglais ` + JSON.stringify([e1.t, e1.tag])
    );
    ok(
      /1 ligne à revoir en anglais/.test(e1.ban) && e1.mark === 1,
      `${nom} : bandeau et marge des lignes à revoir (${e1.mark})`
    );
    await page.screenshot({ path: `${CAP}/${nom}-editeur-anglais.png` });
    await page.evaluate(() => {
      const l = E.draft.parts[0].lines[1];
      l.text = 'Not a single footprint to be seen';
      l.ch[1].p = 29;
      E.dirty = true;
    });
    await page.evaluate(() => saveEditor());
    await page.waitForTimeout(400);
    ok(!(await modalOpen()), `${nom} : paroles seules : pas de fenêtre de report`);
    let s = await song();
    ok(
      s.parts[0].lines[1].tw.t === 'Not a single footprint to be seen' &&
        JSON.stringify(s.parts[0].lines[1].tw.p) === '[0,29]',
      `${nom} : anglais enregistré ` + JSON.stringify(s.parts[0].lines[1].tw)
    );
    ok(
      s.parts[0].lines[1].text === 'La neige est reine à son tour' &&
        JSON.stringify(s.parts[0].lines[1].ch) === '[{"p":0,"c":"G"},{"p":25,"c":"C"}]',
      `${nom} : français intact`
    );
    ok(
      s.title === 'Libérée, délivrée' && s.lg.t === 'Let It Go' && s.lg.a === 'fr' && s.lgv === 'en',
      `${nom} : langues remises en place, lecture en anglais`
    );

    // ---- pastille de l'éditeur : aller-retour sans perte ----
    await reset('');
    const before = await song();
    await page.evaluate(() => openEditor(cur(), false));
    await page.waitForTimeout(200);
    await page.click('.lgb[data-a=lgedsw]');
    await page.waitForTimeout(200);
    ok(
      await page.evaluate(() => E.lgb && E.draft.parts[2].lines[0].text === 'Let it go, let it go'),
      `${nom} : la pastille passe l'éditeur en anglais`
    );
    await page.click('.lgb[data-a=lgedsw]');
    await page.waitForTimeout(200);
    ok(
      await page.evaluate(b => {
        const d = clone(E.draft);
        lgFix(d);
        for (const p of d.parts) for (const l of p.lines) if (l.tw) delete l.tw.c;
        return (
          JSON.stringify(d.parts) === JSON.stringify(b.parts) &&
          JSON.stringify(d.lg) === JSON.stringify(b.lg) &&
          d.title === b.title
        );
      }, before),
      `${nom} : aller-retour sans perte`
    );

    // ---- accord ajouté en français, accord renommé, ligne ajoutée, partie supprimée ----
    await page.evaluate(() => {
      const d = E.draft,
        r = d.parts[2].lines[0]; // [Am]Libérée, déli[F]vrée
      r.ch.splice(1, 0, { p: 9, c: 'C' }); // [Am]Libérée, [C]déli[F]vrée
      d.parts[0].lines[0].ch[1].c = 'F7';
      d.parts[2].lines.push(newLine('Le froid est pour moi le prix de la liberté', [{ p: 0, c: 'Am' }]));
      d.parts.splice(1, 1); // Pont
      E.dirty = true;
    });
    await page.evaluate(() => saveEditor());
    await page.waitForTimeout(300);
    ok(await modalOpen(), `${nom} : fenêtre « Reporter sur l'autre langue »`);
    const txt = await page.textContent('#modal');
    ok(
      /Accord ajouté/.test(txt) &&
        /Accord changé : F → F7/.test(txt) &&
        /Ligne ajoutée/.test(txt) &&
        /Partie « Pont » supprimée/.test(txt),
      `${nom} : les quatre reports listés`
    );
    await page.screenshot({ path: `${CAP}/${nom}-report.png` });
    await page.fill('#modal .lgrin', 'The cold never bothered me anyway');
    await page.click('#modal [data-a=lgrepok]');
    await page.waitForTimeout(500);
    s = await song();
    const r0 = s.parts[1].lines[0];
    ok(
      s.parts.length === 2 && s.parts.map(p => p.name).join() === 'Couplet 1,Refrain',
      `${nom} : partie supprimée dans les deux langues`
    );
    ok(
      r0.ch.map(c => c.c).join() === 'Am,C,F' &&
        r0.tw.p[0] === 0 &&
        r0.tw.p[2] === 18 &&
        r0.tw.p[1] > 0 &&
        r0.tw.p[1] < 18 &&
        r0.tw.rv === 1,
      `${nom} : accord ajouté : Am et F gardent leur place en anglais, C placé entre eux, à revoir ` +
        JSON.stringify(r0.tw)
    );
    ok(
      s.parts[0].lines[0].ch[1].c === 'F7' &&
        JSON.stringify(s.parts[0].lines[0].tw.p) === '[0,28]' &&
        !s.parts[0].lines[0].tw.rv,
      `${nom} : accord renommé, place inchangée`
    );
    const nl = s.parts[1].lines[2];
    ok(
      nl.tw.t === 'The cold never bothered me anyway' && nl.tw.p.length === 1,
      `${nom} : ligne ajoutée avec sa traduction`
    );

    // ---- Revoir dans l'éditeur, Suivante, Tout est bon ----
    await page.evaluate(() => openEditor(cur(), false));
    await page.waitForTimeout(200);
    const ban = await page.textContent('#ebanner');
    ok(
      /lignes? à revoir en anglais/.test(ban),
      `${nom} : en français, le bandeau signale l'anglais à revoir`
    );
    await page.click('#ebanner [data-a=lgedsw]');
    await page.waitForTimeout(250);
    ok(
      (await page.evaluate(() => E.lgb && document.querySelectorAll('#ebody .el.lgra').length)) >= 2,
      `${nom} : en anglais, lignes marquées dans la marge`
    );
    await page.click('#ebanner [data-a=lgednext]');
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${CAP}/${nom}-a-revoir.png` });
    await page.click('#ebanner [data-a=lgedok]');
    await page.waitForTimeout(150);
    ok(
      (await page.evaluate(() => document.querySelectorAll('#ebody .el.lgra').length)) === 0,
      `${nom} : Tout est bon`
    );
    await page.evaluate(() => saveEditor());
    await page.waitForTimeout(400);
    if (await modalOpen()) await page.click('#modal [data-a=lgrepok]');
    await page.waitForTimeout(300);
    ok(
      (await page.evaluate(() => lgTodo(S.songs.get('lg3')))) === 0,
      `${nom} : plus rien à revoir après enregistrement`
    );
    await ctx.close();
  }
  await b.close();
  console.log(bad ? `${bad} échec(s)` : 'tout est bon');
  process.exit(bad ? 1 : 0);
})();
