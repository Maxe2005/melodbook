/* PS5 (5.54) : mode d'édition « Minutage ».
   Servir le dépôt sur 8765 puis `node tests/ps5-mode-minutage.js`. Lecteur YouTube remplacé par un faux, LRCLIB
   simulé : le test ne sort pas sur internet. Paroles inventées.
   Vérifie : quatre modes dans l'ordre (Accords, Paroles, Minutage, Texte), barre défilante sur téléphone avec le mode
   choisi visible ; plus de minutage dans les modes Accords et Paroles ; mode Minutage : lecteur ouvert en entrant,
   fermé en sortant, début des parties et de chaque passage de ligne, saisie au clavier, Prendre, Effacer ; import
   en page (retour Android revient au minutage) ; sans vidéo : bandeau, durée non connue ; passage par le mode Texte.
   Trois tailles, captures dans CAP (/tmp/ps5). */
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/ps5';
fs.mkdirSync(CAP, { recursive: true });
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK  ' : 'FAIL') + ' ' + m);
  if (!c) bad++;
};
const SONG = `{title: La Barque Bleue}
{artist: Lou Arnel}
{youtube: https://youtu.be/abcdefghijk}

## Couplet
[Am]La barque bleue s'en va au [F]loin
[C]Sur l'eau qui dort x2

## Refrain x2
[F]Rame rame jusqu'au [G]matin
`;
const VP = { telephone: [390, 844], tablette: [1024, 768], ordinateur: [1440, 900] };
(async () => {
  const b = await chromium.launch();
  for (const [nom, [w, h]] of Object.entries(VP)) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: nom !== 'ordinateur' }),
      page = await ctx.newPage();
    page.on('pageerror', e => ok(false, nom + ' erreur ' + e.message));
    await page.route('https://lrclib.net/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' }));
    await page.route('https://www.youtube.com/**', r => r.abort());
    await page.goto(BASE + 'index.html');
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs && typeof tmBodyHTML === 'function');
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
          getDuration() { return 95; }
          destroy() {}
        }
      };
    });
    await page.evaluate(SONG => {
      const s = normalizeSong(buildSong(parseAny(SONG)));
      s.id = 'ps5';
      s.parts[0].t = 4;
      s.parts[0].lines[0].tm = [5.5];
      E = null;
      return saveSong(s).then(() => openSong('ps5'));
    }, SONG);
    await page.evaluate(() => openEditor(cur(), false));
    await page.waitForTimeout(300);

    // ---- les quatre modes ----
    const m = await page.evaluate(() => {
      const bar = $('.erow2 .emodes') || $('.emodes');
      return {
        names: [...bar.querySelectorAll('button')].map(x => x.textContent.trim()),
        scroll: getComputedStyle(bar).overflowX,
        wide: bar.scrollWidth > bar.clientWidth,
        tc: $$('#ebody .tc').length,
        lropen: !!$('[data-a=lropen]')
      };
    });
    ok(m.names.join(',') === 'Accords,Paroles,Minutage,Texte', `${nom} : modes dans l’ordre (${m.names.join(', ')})`);
    if (nom === 'telephone') ok(m.scroll === 'auto' && m.wide, `${nom} : barre des modes défilante (${m.scroll})`);
    ok(!m.tc && !m.lropen, `${nom} : plus de minutage dans le mode Accords`);
    await page.click('[data-a=emode][data-m=lyrics]');
    await page.waitForTimeout(200);
    ok(await page.evaluate(() => !$$('#ebody .tc').length && !$('[data-a=lropen]')), `${nom} : plus de minutage dans le mode Paroles`);

    // ---- mode Minutage ----
    await page.click('[data-a=emode][data-m=timing]');
    await page.waitForTimeout(400);
    ok(await page.evaluate(() => !E.vt && !!$('#ebody .tmbar [data-a=edvt]')), `${nom} : la vidéo ne s’ouvre plus toute seule, bouton « Ouvrir la vidéo »`);
    await page.click('#ebody .tmbar [data-a=edvt]');
    await page.waitForTimeout(300);
    const t = await page.evaluate(() => {
      const bar = $('.erow2 .emodes'),
        on = $('.emodes .on'),
        r = on.getBoundingClientRect(),
        R = (bar || on.parentNode).getBoundingClientRect();
      return {
        mode: E.mode,
        vt: !!E.vt,
        parts: $$('#ebody .tmph .tc').map(x => x.value),
        lines: $$('#ebody .tmr').map(r => $$('.tmi', r).map(x => x.value).join('|')),
        btns: $$('#ebody .tmbar button').map(x => x.dataset.a),
        seen: r.left >= R.left - 1 && r.right <= R.right + 1
      };
    });
    ok(t.mode === 'timing' && t.vt, `${nom} : « Ouvrir la vidéo » ouvre le lecteur`);
    ok(t.seen, `${nom} : le mode Minutage est entièrement visible dans la barre`);
    ok(t.parts.join(',') === '0:04,', `${nom} : début des parties (${t.parts.join(',')})`);
    // Couplet : ligne 1 (1 passage), ligne 2 ×2 (2 passages) ; Refrain ×2 : 2 passages
    ok(t.lines.join(' / ') === '0:05.50 / | / |', `${nom} : un champ par passage (${t.lines.join(' / ')})`);
    ok(!t.btns.includes('edvt') && ['lropen', 'ltopen', 'lrcal', 'lrshift', 'tmclear'].every(a => t.btns.includes(a)), `${nom} : outils réunis (${t.btns.join(', ')})`);
    if (nom === 'telephone') await page.screenshot({ path: `${CAP}/${nom}-minutage.png` });

    // saisie au clavier
    await page.fill('#ebody .tmi[data-pi="0"][data-li="1"][data-k="1"]', '0:12,3');
    await page.press('#ebody .tmi[data-pi="0"][data-li="1"][data-k="1"]', 'Tab');
    await page.waitForTimeout(100);
    const k1 = await page.evaluate(() => ({ tm: E.draft.parts[0].lines[1].tm, v: $('#ebody .tmi[data-pi="0"][data-li="1"][data-k="1"]').value }));
    ok(JSON.stringify(k1.tm) === '[null,12.3]' && k1.v === '0:12.30', `${nom} : saisie « 0:12,3 » → ${JSON.stringify(k1.tm)}`);
    await page.fill('#ebody .tmi[data-pi="0"][data-li="1"][data-k="0"]', 'abc');
    await page.press('#ebody .tmi[data-pi="0"][data-li="1"][data-k="0"]', 'Tab');
    await page.waitForTimeout(100);
    ok(await page.evaluate(() => $('#ebody .tmi[data-pi="0"][data-li="1"][data-k="0"]').value === '' && JSON.stringify(E.draft.parts[0].lines[1].tm) === '[null,12.3]'), `${nom} : saisie fausse refusée`);
    // Prendre
    await page.evaluate(() => (window.__t = 20.4));
    await page.click('#ebody [data-a=tmtake][data-pi="1"][data-li="0"][data-k="0"]');
    await page.waitForTimeout(150);
    ok(await page.evaluate(() => JSON.stringify(E.draft.parts[1].lines[0].tm) === '[20.2]'), `${nom} : Prendre (vidéo à 20,4 s, réaction retirée)`);
    // début de partie
    await page.evaluate(() => (window.__t = 19.6));
    await page.click('#ebody [data-a=vtake][data-pi="1"]');
    await page.waitForTimeout(150);
    ok(await page.evaluate(() => E.draft.parts[1].t != null && Math.abs(E.draft.parts[1].t - 19.6) < 1.1), `${nom} : Prendre le début du Refrain`);
    // annuler
    await page.click('[data-a=eundo]');
    await page.waitForTimeout(150);
    ok(await page.evaluate(() => E.draft.parts[1].t == null), `${nom} : Annuler`);

    // ---- import en page, retour ----
    await page.click('#ebody [data-a=lropen]');
    await page.waitForSelector('#ebody .lrpage');
    const p = await page.evaluate(() => ({ modal: $('#modal').hidden, vd: $('#ebody .lrvd')?.textContent || '' }));
    ok(p.modal && /1:35/.test(p.vd), `${nom} : import en page, durée de la vidéo (${p.vd})`);
    if (nom === 'telephone') {
      await page.goBack();
      await page.waitForTimeout(300);
      ok(await page.evaluate(() => S.view === 'edit' && E && E.mode === 'timing' && !E.lrp && !!$('#ebody .tmr')), `${nom} : retour Android revient au minutage`);
    } else {
      await page.click('#ebody .lrph [data-a=lrclose]');
      await page.waitForTimeout(200);
      ok(await page.evaluate(() => !E.lrp && !!$('#ebody .tmr')), `${nom} : flèche retour revient au minutage`);
    }

    // ---- Effacer ----
    await page.click('#ebody [data-a=tmclear]');
    await page.waitForTimeout(200);
    await page.click('#modal [data-a=mok]');
    await page.waitForTimeout(200);
    const c = await page.evaluate(() => ({ n: E.draft.parts.flatMap(p => p.lines || []).filter(l => l.tm).length, t: E.draft.parts[0].t }));
    ok(c.n === 0 && c.t === 4, `${nom} : Effacer retire le minutage des lignes, garde le début des parties`);

    // ---- sortie du mode ----
    await page.click('[data-a=emode][data-m=chords]');
    await page.waitForTimeout(300);
    ok(await page.evaluate(() => E.vt && E.mode === 'chords'), `${nom} : le lecteur reste ouvert en quittant le mode`);
    await page.click('[data-a=vtclose] >> visible=true');
    await page.waitForTimeout(200);

    // ---- Ouvrir la vidéo (outils de l'éditeur, 5.55) : dans n'importe quel mode, reste ouverte ----
    if (await page.isVisible('#rail [data-a=edvt]')) await page.click('#rail [data-a=edvt]');
    else {
      await page.click('[data-a=edmore]');
      await page.waitForTimeout(150);
      ok(await page.evaluate(() => /Ouvrir la vidéo/.test($('#modal').textContent) && !/Minutage/.test($('#modal').textContent)), `${nom} : outils : « Ouvrir la vidéo » au lieu de « Minutage »`);
      await page.click('#modal [data-a=edvt]');
    }
    await page.waitForTimeout(300);
    const o1 = await page.evaluate(() => ({ vt: !!E.vt, mode: E.mode, hint: $('#evid .evh').hidden, title: $('#evid .vft span').textContent }));
    ok(o1.vt && o1.mode === 'chords' && o1.hint && o1.title === 'Vidéo', `${nom} : vidéo ouverte en mode Accords (${o1.title})`);
    await page.click('[data-a=emode][data-m=timing]');
    await page.waitForTimeout(250);
    ok(await page.evaluate(() => E.vt && !$('#evid .evh').hidden && $('#evid .vft span').textContent === 'Minuter avec la vidéo'), `${nom} : en mode Minutage, la consigne s’affiche`);
    await page.click('[data-a=emode][data-m=lyrics]');
    await page.waitForTimeout(250);
    ok(await page.evaluate(() => E.vt && E.mode === 'lyrics'), `${nom} : ouverte depuis les outils, elle reste ouverte en quittant le Minutage`);
    if (await page.isVisible('#rail [data-a=edvt]')) await page.click('#rail [data-a=edvt]');
    else {
      await page.click('[data-a=edmore]');
      await page.waitForTimeout(150);
      await page.click('#modal [data-a=edvt]');
    }
    await page.waitForTimeout(250);
    ok(await page.evaluate(() => !E.vt), `${nom} : « Fermer la vidéo »`);
    await page.click('[data-a=emode][data-m=chords]');
    await page.waitForTimeout(200);

    // ---- sans vidéo ----
    await page.evaluate(() => {
      E.draft.yt = '';
    });
    await page.click('[data-a=emode][data-m=timing]');
    await page.waitForTimeout(300);
    const n = await page.evaluate(() => ({ vt: !!E.vt, ban: !!$('#ebody .tmbar [data-a=infoopen]'), take: $$('#ebody [data-a=tmtake]').length, lt: !!$('#ebody [data-a=ltopen]') }));
    ok(!n.vt && n.ban && !n.take && !n.lt, `${nom} : sans vidéo, bandeau pour ajouter le lien, pas de Prendre`);
    await page.click('#ebody [data-a=lropen]');
    await page.waitForSelector('#ebody .lrpage');
    ok(/Pas encore de vidéo/.test(await page.evaluate(() => $('#ebody .lrvd').textContent)), `${nom} : import sans vidéo : la durée ne peut pas être comparée`);
    await page.click('#ebody .lrph [data-a=lrclose]');
    await page.waitForTimeout(200);

    // ---- mode Texte ----
    await page.evaluate(() => {
      E.draft.parts[0].lines[0].tm = [5.5];
    });
    await page.click('[data-a=emode][data-m=text]');
    await page.waitForTimeout(300);
    ok(await page.evaluate(() => /@0:05\.50/.test($('#ebody textarea').value)), `${nom} : minutage visible en mode Texte`);
    await ctx.close();
  }
  await b.close();
  console.log(bad ? `${bad} échec(s)` : 'Tout est bon');
  process.exit(bad ? 1 : 0);
})();
