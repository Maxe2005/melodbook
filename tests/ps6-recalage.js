/* PS6 (5.57) : recalage du minutage dans le mode Minutage.
   Servir le dépôt sur 8765 puis `node tests/ps6-recalage.js`. Lecteur YouTube remplacé par un faux. Paroles inventées.
   Vérifie : décaler la suite après une saisie (ligne : suite de la partie, toute la suite ; partie : ses lignes, les
   parties suivantes), après Prendre et en Pas à pas ; validateur (minutages qui reviennent en arrière marqués,
   compte en tête, Voir) ; recalage proportionnel de toute la chanson (parties, lignes, mots) et d'un groupe de
   parties avec la suite décalée ; Annuler. Trois tailles, captures dans CAP (/tmp/ps6). */
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/ps6';
fs.mkdirSync(CAP, { recursive: true });
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK  ' : 'FAIL') + ' ' + m);
  if (!c) bad++;
};
const SONG = `{title: Le Vent du Nord}
{artist: Lou Arnel}
{youtube: https://youtu.be/abcdefghijk}

## Couplet 1 @0:10
[Am]Le vent du nord souffle @0:10.00 ~0,0.5,1,1.5,2
[F]Sur les toits de la ville @0:14.00
[C]Et la nuit tombe @0:18.00

## Refrain @0:22
[F]Viens danser @0:22.00
[G]Jusqu'au matin @0:26.00

## Couplet 2 @0:30
[Am]Le vent tourne enfin @0:30.00
[F]Les volets claquent @0:34.00
`;
const T = () =>
  page => page.evaluate(() => E.draft.parts.map(p => p.t + ' ' + (p.lines || []).map(l => (l.tm ? l.tm.join(',') : '-')).join('/')).join(' | '));
const VP = { telephone: [390, 844], tablette: [1024, 768], ordinateur: [1440, 900] };
(async () => {
  const b = await chromium.launch();
  for (const [nom, [w, h]] of Object.entries(VP)) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: nom !== 'ordinateur' }),
      page = await ctx.newPage(),
      tms = T();
    page.on('pageerror', e => ok(false, nom + ' erreur ' + e.message));
    await page.route('https://www.youtube.com/**', r => r.abort());
    await page.goto(BASE + 'index.html');
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs && typeof tmShiftOffer === 'function');
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      window.__t = 0;
      window.YT = {
        Player: class {
          getCurrentTime() { return window.__t; }
          seekTo(t) { window.__t = t; }
          playVideo() {}
          pauseVideo() {}
          getPlayerState() { return 2; }
          getDuration() { return 60; }
          destroy() {}
        }
      };
    });
    const load = async () => {
      await page.evaluate(SONG => {
        const s = normalizeSong(buildSong(parseAny(SONG)));
        s.id = 'ps6';
        E = null;
        return saveSong(s).then(() => openSong('ps6'));
      }, SONG);
      await page.evaluate(() => openEditor(cur(), false));
      await page.waitForTimeout(250);
      await page.click('[data-a=emode][data-m=timing]');
      await page.waitForTimeout(300);
    };
    await load();
    const t0 = await tms(page);
    ok(t0 === '10 10/14/18 | 22 22/26 | 30 30/34', `${nom} : chanson chargée (${t0})`);

    // ---- décaler la suite : ligne ----
    const sel = '#ebody .tmi[data-pi="0"][data-li="1"][data-k="0"]';
    await page.fill(sel, '0:15');
    await page.press(sel, 'Tab');
    await page.waitForTimeout(150);
    const o1 = await page.evaluate(() => ({ txt: $('#ebody .tmsh')?.textContent || '', btn: $$('#ebody .tmsh [data-a=tmshapply]').map(x => x.dataset.w), under: !!$('#ebody .el.tmr[data-pi="0"][data-li="1"] + .tmsh') }));
    ok(o1.under && /\+1 s/.test(o1.txt) && o1.btn.join(',') === 'lpart,lall', `${nom} : ligne +1 s : barre sous la ligne (${o1.btn.join(',')})`);
    if (nom === 'telephone') await page.screenshot({ path: `${CAP}/${nom}-decaler.png` });
    await page.click('#ebody .tmsh [data-w=lpart]');
    await page.waitForTimeout(150);
    ok((await tms(page)) === '10 10/15/19 | 22 22/26 | 30 30/34', `${nom} : la suite de la partie (${await tms(page)})`);
    await page.click('#ebody .tmsh [data-w=lall]');
    await page.waitForTimeout(150);
    ok((await tms(page)) === '10 10/15/19 | 23 23/27 | 31 31/35', `${nom} : puis toute la suite, sans redécaler la partie (${await tms(page)})`);
    ok(await page.evaluate(() => $$('#ebody .tmsh [data-a=tmshapply]:disabled').length === 2), `${nom} : chaque choix ne sert qu’une fois`);
    await page.click('[data-a=eundo]');
    await page.waitForTimeout(150);
    ok((await tms(page)) === '10 10/15/19 | 22 22/26 | 30 30/34', `${nom} : Annuler revient d’un décalage`);

    // ---- décaler la suite : partie ----
    const ps = '#ebody .tmph .tc[data-pi="1"]';
    await page.fill(ps, '0:32');
    await page.press(ps, 'Tab');
    await page.waitForTimeout(150);
    const o2 = await page.evaluate(() => $$('#ebody .ep.tmp[data-pi="1"] .tmsh [data-a=tmshapply]').map(x => x.dataset.w + ':' + x.textContent));
    ok(o2.length === 2 && /plines/.test(o2[0]) && /pnext/.test(o2[1]), `${nom} : partie +10 s : ses lignes, les parties suivantes (${o2.join(' ; ')})`);
    await page.click('#ebody .tmsh [data-w=plines]');
    await page.waitForTimeout(150);
    await page.click('#ebody .tmsh [data-w=pnext]');
    await page.waitForTimeout(150);
    ok((await tms(page)) === '10 10/15/19 | 32 32/36 | 40 40/44', `${nom} : ses lignes et les parties suivantes (${await tms(page)})`);
    await page.click('#ebody .tmsh [data-a=tmshno]');
    ok(await page.evaluate(() => !$('#ebody .tmsh') && !E.tmSh), `${nom} : × ferme la barre`);

    // ---- validateur ----
    const vs = '#ebody .tmi[data-pi="2"][data-li="0"][data-k="0"]';
    await page.fill(vs, '0:20');
    await page.press(vs, 'Tab');
    await page.waitForTimeout(150);
    await page.click('#ebody .tmsh [data-a=tmshno]').catch(() => {});
    const v1 = await page.evaluate(() => ({ bad: $$('#ebody .tmbad').map(x => x.dataset.pi + '.' + (x.dataset.li ?? 'p')), msg: $('#tmchk')?.textContent || '' }));
    ok(v1.bad.join(',') === '2.0' && /1 minutage pas dans l’ordre/.test(v1.msg), `${nom} : validateur : la ligne qui revient en arrière est marquée (${v1.bad.join(',')})`);
    if (nom === 'telephone') {
      await page.click('#tmchk [data-a=tmbadgo]');
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${CAP}/${nom}-validateur.png` });
    }
    await page.fill(vs, '0:41');
    await page.press(vs, 'Tab');
    await page.waitForTimeout(150);
    ok(await page.evaluate(() => !$$('#ebody .tmbad').length && !$('#tmchk').textContent.trim()), `${nom} : validateur : corrigé, plus rien de marqué`);

    // ---- Prendre et Pas à pas proposent aussi de décaler ----
    await page.click('#ebody .tmbar [data-a=edvt]');
    await page.waitForTimeout(300);
    await page.evaluate(() => (window.__t = 12.2));
    await page.click('#ebody [data-a=tmtake][data-pi="0"][data-li="0"][data-k="0"]');
    await page.waitForTimeout(150);
    ok(await page.evaluate(() => /\+2 s/.test($('#ebody .el.tmr[data-pi="0"][data-li="0"] + .tmsh')?.textContent || '')), `${nom} : Prendre : décaler la suite proposé (+2 s)`);
    await page.click('[data-a=eundo]');
    await page.waitForTimeout(150);
    await page.click('#ebody [data-a=ltopen]');
    await page.waitForTimeout(200);
    await page.evaluate(() => (window.__t = 9.7));
    await page.evaluate(() => A.lttake());
    await page.waitForTimeout(150);
    ok(await page.evaluate(() => /−0,5 s/.test($('#ebody .el.tmr[data-pi="0"][data-li="0"] + .tmsh')?.textContent || '') && !!E.lt), `${nom} : Pas à pas : décaler la suite proposé (−0,5 s), le pas à pas continue`);
    await page.evaluate(() => A.ltend && A.ltend());
    await page.click('[data-a=vtclose] >> visible=true');
    await page.waitForTimeout(150);

    // ---- recalage proportionnel : toute la chanson ----
    await load();
    await page.click('#ebody [data-a=tmsc]');
    await page.waitForTimeout(150);
    const r0 = await page.evaluate(() => $('#ebody .tmsc')?.textContent || '');
    ok(/Début : début de Couplet 1, 0:10.00/.test(r0) && /Fin : « Les volets claquent », 0:34.00/.test(r0), `${nom} : recalage : début et fin de la chanson proposés`);
    if (nom === 'telephone') await page.screenshot({ path: `${CAP}/${nom}-recalage.png` });
    await page.fill('#tmscs', '0:12');
    await page.fill('#tmsce', '1:00');
    await page.click('#ebody [data-a=tmscgo]');
    await page.waitForTimeout(200);
    // f = (60-12)/(34-10) = 2 ; t' = 12 + (t-10)*2
    const r1 = await tms(page),
      wd = await page.evaluate(() => E.draft.parts[0].lines[0].wd.join(','));
    ok(r1 === '12 12/20/28 | 36 36/44 | 52 52/60', `${nom} : recalage ×2 : parties et lignes (${r1})`);
    ok(wd === '0,1,2,3,4', `${nom} : recalage : le mot à mot s’étire aussi (${wd})`);
    ok(await page.evaluate(() => !E.tmSc && !$('#ebody .tmsc')), `${nom} : recalage : le panneau se ferme`);

    // ---- recalage d'un groupe de parties, suite décalée ----
    await load();
    await page.click('#ebody [data-a=tmsc]');
    await page.waitForTimeout(150);
    await page.selectOption('#tmscb', '1');
    await page.waitForTimeout(150);
    const r2 = await page.evaluate(() => $('#ebody .tmsc').textContent);
    ok(/Fin : « Jusqu'au matin », 0:26.00/.test(r2) && !!(await page.$('#tmscnext')), `${nom} : recalage d’un groupe : fin du Refrain, option pour la suite`);
    await page.fill('#tmsce', '0:30');
    await page.click('#ebody [data-a=tmscgo]');
    await page.waitForTimeout(200);
    // f = (30-10)/(26-10) = 1,25 ; suite + 4 s
    const r3 = await tms(page);
    ok(r3 === '10 10/15/20 | 25 25/30 | 34 34/38', `${nom} : groupe Couplet 1 → Refrain ×1,25, Couplet 2 décalé de 4 s (${r3})`);
    await ctx.close();
  }
  await b.close();
  console.log(bad ? `${bad} échec(s)` : 'Tout est bon');
  process.exit(bad ? 1 : 0);
})();
