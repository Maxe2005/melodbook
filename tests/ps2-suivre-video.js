/* PS2 (5.50) : paroles synchronisées, étape 2 : la lecture suit la vidéo ligne par ligne, appui long sur une ligne,
   minutage des lignes à la main dans l'éditeur. Servir le dépôt sur 8765 puis `node tests/ps2-suivre-video.js`.
   Lecteur YouTube remplacé par un faux (le test règle le temps) ; paroles inventées.
   Trois tailles, captures dans CAP (/tmp/ps2). */
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/ps2';
fs.mkdirSync(CAP, { recursive: true });
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK  ' : 'FAIL') + ' ' + m);
  if (!c) bad++;
};
const L = n =>
  Array.from({ length: n }, (_, i) => `[Am]Ligne numéro ${i + 1} qui parle de la mer @0:${String(10 + i * 4).padStart(2, '0')}.00`).join('\n');
const SONG = `{title: La Mer Inventée}
{artist: Anaïs Delva}
{youtube: https://youtu.be/abcdefghijk}

## Couplet 1 @0:10
${L(6)}

## Refrain x2 @0:40
[F]Oh la mer qui chante @0:40.00,0:50.00
[G]Et le vent qui danse @0:44.00,0:54.00

## Couplet 2
[Am]Une ligne sans minutage
[C]Encore une sans minutage
`;
const VP = { telephone: [390, 844], tablette: [1024, 768], ordinateur: [1440, 900] };
const fakeYT = () => {
  window.__t = 0;
  window.__st = 1;
  window.__made = 0;
  window.YT = {
    Player: class {
      constructor(id, o) {
        window.__made++;
        window.__opts = o;
        if (o && o.playerVars && o.playerVars.start) window.__t = o.playerVars.start;
        const el = document.getElementById(id);
        if (el) el.outerHTML = `<iframe id="${id}" title="faux lecteur"></iframe>`;
      }
      getCurrentTime() { return window.__t; }
      seekTo(t) { window.__t = t; }
      playVideo() { window.__st = 1; }
      pauseVideo() { window.__st = 2; }
      getPlayerState() { return window.__st; }
      destroy() {}
    }
  };
};
(async () => {
  const b = await chromium.launch();
  for (const [nom, [w, h]] of Object.entries(VP)) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: nom !== 'ordinateur' }),
      page = await ctx.newPage();
    page.on('pageerror', e => ok(false, nom + ' erreur ' + e.message));
    await page.route('https://www.youtube.com/**', r => r.abort());
    await page.goto(BASE + 'index.html');
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs && typeof lsTick === 'function');
    await page.waitForTimeout(300);
    await page.evaluate(fakeYT);
    await page.evaluate(SONG => {
      const s = normalizeSong(buildSong(parseAny(SONG)));
      s.id = 'ps2';
      E = null;
      S.prefs.lsFollow = '1';
      return saveSong(s).then(() => openSong('ps2'));
    }, SONG);
    await page.waitForTimeout(300);

    // ---- la lecture suit la vidéo ----
    await page.click('#songc [data-a=play][data-t="10"]');
    await page.waitForTimeout(500);
    const v1 = await page.evaluate(() => ({ made: window.__made, host: window.__opts && window.__opts.host, sync: S.vid && S.vid.sync, btn: $$('#vid .lsf').length }));
    ok(v1.made === 1 && v1.sync && /nocookie/.test(v1.host) && v1.btn >= 1, `${nom} : lecteur pilotable ouvert, bouton Suivre`);
    await page.evaluate(() => (window.__t = 14.5));
    await page.waitForTimeout(450);
    const now = () => page.evaluate(() => [...document.querySelectorAll('#songc .lnow')].map(e => e.dataset.pi + ':' + e.dataset.li).join(','));
    ok((await now()) === '0:1', `${nom} : ligne 2 en cours à 0:14,5 (${await now()})`);
    await page.evaluate(() => (window.__t = 51));
    await page.waitForTimeout(450);
    ok((await now()) === '1:0', `${nom} : second passage du refrain à 0:51`);
    if (nom === 'telephone') {
      const y = await page.evaluate(() => {
        const r = document.querySelector('#songc .lnow').getBoundingClientRect();
        return { top: r.top, stk: $('#stk').offsetHeight, h: innerHeight };
      });
      ok(y.top >= y.stk && y.top < y.h * 0.75, `${nom} : la page a défilé pour garder la ligne en vue (${Math.round(y.top)} px)`);
    }
    await page.screenshot({ path: `${CAP}/${nom}-suivre.png` });
    // pause instrumentale longue après la dernière ligne minutée : plus rien en cours
    await page.evaluate(() => (window.__t = 80));
    await page.waitForTimeout(450);
    ok((await now()) === '', `${nom} : longue pause, aucune ligne en cours`);
    // défilement à la main : suivi suspendu
    await page.evaluate(() => {
      window.scrollTo(0, 0);
      dispatchEvent(new WheelEvent('wheel', { deltaY: -10 }));
      window.__t = 22.2;
    });
    await page.waitForTimeout(450);
    const y0 = await page.evaluate(() => scrollY);
    ok((await now()) === '0:3' && y0 === 0, `${nom} : défilement à la main : ligne repérée sans faire défiler`);
    // Suivre : non
    await page.click(nom === 'telephone' ? '#vid .vb .lsf' : '#vid .vfh .lsf');
    ok((await page.evaluate(() => S.prefs.lsFollow)) === '0', `${nom} : « Suivre » désactivé et retenu`);
    await page.click(nom === 'telephone' ? '#vid .vb .lsf' : '#vid .vfh .lsf');

    // ---- appui long sur une ligne : la vidéo à cette ligne ----
    const box = await page.evaluate(() => {
      const e = document.querySelector('#songc .sb .ln[data-pi="1"][data-li="1"]');
      e.scrollIntoView({ block: 'center' });
      const r = e.getBoundingClientRect();
      return { x: r.left + 30, y: r.top + r.height / 2 };
    });
    await page.evaluate(() => (window.__t = 52));
    const tools0 = await page.evaluate(() => !!S.tools);
    await page.mouse.move(box.x, box.y);
    await page.mouse.down();
    await page.waitForTimeout(650);
    const sel = await page.evaluate(() => ({
      us: getComputedStyle(document.querySelector('#songc .sb .ln[data-pi="1"][data-li="1"]')).userSelect,
      ok: document.querySelector('#songc .sb .ln').dispatchEvent(new Event('selectstart', { bubbles: true, cancelable: true })),
      txt: String(getSelection())
    }));
    ok(sel.us === 'none' && !sel.ok && !sel.txt, `${nom} : appui long : le texte sous le doigt n’est pas sélectionné (${sel.us})`);
    await page.mouse.up();
    await page.waitForTimeout(200);
    const lp = await page.evaluate(() => ({ t: window.__t, tools: !!S.tools }));
    ok(Math.abs(lp.t - 53.7) < 0.01, `${nom} : appui long : passage le plus proche (0:54 − 0,3 s) ` + lp.t);
    ok(lp.tools === tools0, `${nom} : appui long : les outils ne s'ouvrent pas`);
    // un appui long sur une ligne sans minutage ne fait rien
    await page.evaluate(() => (window.__t = 1));
    const box2 = await page.evaluate(() => {
      const e = document.querySelector('#songc .sb .ln[data-pi="2"][data-li="0"]');
      e.scrollIntoView({ block: 'center' });
      const r = e.getBoundingClientRect();
      return { x: r.left + 30, y: r.top + r.height / 2 };
    });
    await page.mouse.move(box2.x, box2.y);
    await page.mouse.down();
    await page.waitForTimeout(650);
    await page.mouse.up();
    ok((await page.evaluate(() => window.__t)) === 1, `${nom} : ligne sans minutage : rien`);
    // un appui sur le bouton d'une partie déplace le même lecteur
    await page.evaluate(() => document.querySelector('#songc [data-a=play][data-t="40"]').click());
    await page.waitForTimeout(200);
    ok((await page.evaluate(() => [window.__made, window.__t].join())) === '1,40', `${nom} : bouton de partie : même lecteur, à 0:40`);
    await page.evaluate(() => closeVideo());
    ok((await now()) === '', `${nom} : vidéo fermée, plus de ligne en cours`);

    // ---- minuter les lignes à la main ----
    await page.evaluate(() => openEditor(cur(), false));
    await page.waitForTimeout(300);
    await page.evaluate(() => A.ltopen());
    await page.waitForTimeout(400);
    const m0 = await page.evaluate(() => ({ ban: $('#ltbar .ltb')?.textContent || '', cur: $$('#ebody .el.lcur').map(e => e.dataset.pi + ':' + e.dataset.li).join() }));
    ok(/\(11\/12\)/.test(m0.ban) && /Une ligne sans minutage/.test(m0.ban) && m0.cur === '2:0', `${nom} : reprend à la première ligne sans minutage ` + m0.cur);
    await page.waitForTimeout(700);
    if (nom !== 'ordinateur') await page.screenshot({ path: `${CAP}/${nom}-minuter-lignes.png` });
    await page.evaluate(() => (window.__t = 61.2));
    await page.click('[data-a=lttake]');
    await page.waitForTimeout(150);
    await page.evaluate(() => (window.__t = 64.7));
    await page.keyboard.press('Enter');
    await page.waitForTimeout(250);
    const m1 = await page.evaluate(() => ({ a: E.draft.parts[2].lines.map(l => (l.tm || []).join()), t: E.draft.parts[2].t, lt: E.lt, ban: !!$('#ltbar .ltb') }));
    ok(m1.a.join('|') === '61|64.5' && m1.t === 61, `${nom} : deux lignes prises (Entrée au clavier), partie remplie ` + m1.a.join('|'));
    ok(m1.lt === null && !m1.ban, `${nom} : dernière ligne : terminé tout seul`);
    // Revenir : reprendre une ligne déjà minutée
    await page.evaluate(() => A.ltopen());
    await page.waitForTimeout(200);
    ok((await page.evaluate(() => E.lt.i)) === 0, `${nom} : tout est minuté : reprend au début`);
    await page.evaluate(() => (window.__t = 9.4));
    await page.click('[data-a=lttake]');
    await page.waitForTimeout(150);
    await page.click('[data-a=ltback]');
    await page.waitForTimeout(150);
    ok((await page.evaluate(() => [E.lt.i, window.__t].join())) === '0,6.2', `${nom} : Revenir : la vidéo repart 3 s avant`);
    await page.click('[data-a=ltend]');
    await page.evaluate(() => saveEditor());
    await page.waitForTimeout(300);
    const s = await page.evaluate(() => JSON.parse(JSON.stringify(S.songs.get('ps2'))));
    ok(JSON.stringify(s.parts[0].lines[0].tm) === '[9.2]' && JSON.stringify(s.parts[2].lines[1].tm) === '[64.5]', `${nom} : enregistré`);
    await ctx.close();
  }
  // ---- YouTube injoignable : simple fenêtre, sans suivi ----
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }),
      page = await ctx.newPage();
    page.on('pageerror', e => ok(false, 'hors ligne erreur ' + e.message));
    await page.route('https://www.youtube.com/**', r => r.abort());
    await page.route('https://www.youtube-nocookie.com/**', r => r.fulfill({ status: 200, body: '' }));
    await page.goto(BASE + 'index.html');
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs && typeof lsTick === 'function');
    await page.evaluate(SONG => {
      const s = normalizeSong(buildSong(parseAny(SONG)));
      s.id = 'ps2';
      return saveSong(s).then(() => openSong('ps2'));
    }, SONG);
    await page.waitForTimeout(300);
    await page.click('#songc [data-a=play][data-t="10"]');
    await page.waitForTimeout(800);
    ok(await page.evaluate(() => !!$('#vid iframe[src*="youtube-nocookie.com/embed/abcdefghijk"]') && !$('#rytp')), 'YouTube injoignable : simple fenêtre');
    await ctx.close();
  }
  await b.close();
  console.log(bad ? `${bad} échec(s)` : 'Tout est bon');
  process.exit(bad ? 1 : 0);
})();
