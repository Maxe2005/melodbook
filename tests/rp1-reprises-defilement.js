/* RP1 (5.81, bouton à côté de la tonalité en 5.82) : reprises et défilement. Servir le dépôt sur 8765 puis `node tests/rp1-reprises-defilement.js`.
   - Défiler à vitesse fixe : retour au début d'une partie ×2 quand son bandeau atteint la hauteur de lecture, compteur
     2/2, suite au dernier passage ; réglage Ignorer ; bandeau masqué (repère invisible).
   - Reprises dépliées (bouton des Outils) : partie, groupe et ligne ×N écrits N fois, data-k, 1/2 et 2/2, plus de
     bandeau ; ordre de la scène ; suivi de la vidéo sur la bonne copie.
   - Défiler au minutage : ligne en cours, retour en arrière pour la reprise, bandeau qui compte, rythme − +.
   - Suivi de la vidéo : le bandeau compte le passage en cours.
   Faux lecteur YouTube, paroles inventées. Trois tailles, captures dans CAP (/tmp/rp1). */
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/rp1';
fs.mkdirSync(CAP, { recursive: true });
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK  ' : 'FAIL') + ' ' + m);
  if (!c) bad++;
};
const L = (n, t0) =>
  Array.from({ length: n }, (_, i) => `[Am]Ligne ${i + 1} du couplet au bord de l'eau @0:${String(t0 + i * 3).padStart(2, '0')}.00`).join('\n');
const SONG = `{title: Les Reprises Inventées}
{artist: Anaïs Delva}
{youtube: https://youtu.be/abcdefghijk}

## Couplet 1
${L(8, 10)}

## Refrain x2
[F]Oh la mer qui chante @0:40.00,0:50.00
[G]Et le vent qui danse @0:44.00,0:54.00

## Couplet 2
{start_of_repeat: 2}
[Am]Les mouettes tournent @1:00.00,1:06.00
[F]Le vent se lève @1:03.00,1:09.00
{end_of_repeat}
[C]Et la marée monte x2 @1:12.00,1:15.00
[G]Fin de la chanson @1:18.00
`;
const VP = { telephone: [390, 844], tablette: [1024, 768], ordinateur: [1440, 900] };
const fakeYT = () => {
  window.__t = 0;
  window.__st = 1;
  window.YT = {
    Player: class {
      constructor(id, o) {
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
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs && typeof tmStep === 'function');
    await page.waitForTimeout(300);
    await page.evaluate(fakeYT);
    await page.evaluate(SONG => {
      const s = normalizeSong(buildSong(parseAny(SONG)));
      s.id = 'rp1';
      E = null;
      Object.assign(S.prefs, { lsFollow: '1', flow: 'v', rpUnfold: '0', scMode: 'speed', rpScroll: 'replay', rpAt: 'h' });
      return saveSong(s).then(() => openSong('rp1'));
    }, SONG);
    await page.waitForTimeout(300);
    // texte assez grand pour que la chanson dépasse l'écran
    await page.evaluate(() => {
      document.querySelector('#songc .sb').style.fontSize = '30px';
      $('#songc').style.paddingBottom = '1200px';
    });
    const banners = await page.evaluate(() => $$('#songc .rpend').map(e => e.dataset.k).join(','));
    ok(banners === 'p1,g2-0', `${nom} : bandeaux de la partie et du groupe (${banners})`);

    // ---- 1. Défiler à vitesse fixe : retour en fin de reprise ----
    const place = () =>
      page.evaluate(() => {
        const ban = $('#songc .rpend[data-k="p1"]');
        window.scrollBy(0, ban.getBoundingClientRect().top - rpTrig(null) - 20);
        S.rp = {};
        S.spdT = { id: 'rp1', v: 10 };
        startScroll();
      });
    await place();
    await page.waitForTimeout(1200);
    const j1 = await page.evaluate(() => {
      const st = $('#p-' + cur().parts[1].id + ' .rps').getBoundingClientRect().top;
      return { pass: S.rp.p1, txt: $('#songc .rpend[data-k="p1"] b').textContent, d: Math.round(st - rpTrig(null)), on: S.scroll };
    });
    ok(j1.pass === 1 && j1.txt === '2/2' && Math.abs(j1.d) < 60 && j1.on, `${nom} : vitesse fixe : retour au début du refrain, 2/2 (écart ${j1.d} px)`);
    if (nom === 'telephone') await page.screenshot({ path: `${CAP}/${nom}-retour-reprise.png` });
    await page.waitForFunction(() => $('#songc .rpend[data-k="p1"]').getBoundingClientRect().top < rpTrig(null) - 30, null, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(300);
    const j2 = await page.evaluate(() => ({ pass: S.rp.p1, txt: $('#songc .rpend[data-k="p1"] b').textContent, on: S.scroll }));
    ok(j2.pass === 0 && j2.txt === '×2' && j2.on, `${nom} : dernier passage : la suite défile (${j2.txt})`);
    await page.evaluate(() => stopScroll());
    // Ignorer
    await page.evaluate(() => (S.prefs.rpScroll = 'ignore'));
    await place();
    await page.waitForTimeout(1200);
    ok((await page.evaluate(() => S.rp.p1 || 0)) === 0, `${nom} : réglage Ignorer : pas de retour`);
    await page.evaluate(() => {
      stopScroll();
      S.prefs.rpScroll = 'replay';
      S.prefs.rpBan = false;
      rSong();
      document.querySelector('#songc .sb').style.fontSize = '30px';
    });
    const mk = await page.evaluate(() => $$('#songc .rpmk').length);
    await page.evaluate(() => {
      const ban = $('#songc .rpmk[data-k="p1"]');
      window.scrollBy(0, ban.getBoundingClientRect().top - rpTrig(null) - 20);
      S.rp = {};
      startScroll();
    });
    await page.waitForTimeout(1200);
    ok(mk === 2 && (await page.evaluate(() => S.rp.p1)) === 1, `${nom} : bandeau masqué : repères invisibles, retour quand même`);
    await page.evaluate(() => {
      stopScroll();
      S.prefs.rpBan = true;
      S.rp = {};
      rSong();
      window.scrollTo(0, 0);
    });

    // ---- 2. reprises dépliées depuis les outils ----
    await page.evaluate(() => {
      if (!railMode()) S.tools = true;
      rTools();
    });
    const tb = nom === 'ordinateur' || nom === 'tablette' ? '#rail [data-a=rpunfold]' : '#tools [data-a=rpunfold]';
    ok((await page.locator(tb).count()) === 1, `${nom} : bouton « Déplier les reprises » dans les outils`);
    ok((await page.locator('.tkrow [data-a=tdown] ~ *, .tkrow [data-a=rpunfold]').count()) >= 1 && (await page.evaluate(sel => !!$(sel).closest('.tkrow'), tb)), `${nom} : bouton Déplier à côté de la tonalité (5.82)`);
    await page.screenshot({ path: `${CAP}/${nom}-outils.png` });
    await page.click(tb);
    await page.waitForTimeout(200);
    const u = await page.evaluate(() => ({
      ref: $$('#songc .ln[data-pi="1"][data-li="0"]').map(e => e.dataset.k).join(','),
      grp: $$('#songc .ln[data-pi="2"][data-li="1"]').map(e => e.dataset.k).join(','),
      maree: $$('#songc .ln[data-pi="2"][data-li="2"]').length,
      ban: $$('#songc .rpend, #songc .rps, #songc .rpe').length,
      cnt: $$('#songc .rpn').map(e => e.textContent).join(','),
      secs: $$('#songc .part').length,
      btn: $('[data-a=rpunfold]').getAttribute('aria-pressed')
    }));
    ok(u.ref === '0,1' && u.grp === '0,1' && u.maree === 2, `${nom} : dépliées : refrain, groupe et ligne ×2 écrits deux fois (${u.ref} / ${u.grp} / ${u.maree})`);
    ok(u.ban === 0 && u.cnt === '1/2,2/2' && u.secs === 4 && u.btn === 'true', `${nom} : dépliées : sans signes ni bandeau, 1/2 et 2/2 (${u.cnt})`);
    await page.evaluate(() => {
      S.tools = false;
      rTools();
      $$('#songc .rpn')[1].scrollIntoView({ block: 'center' });
    });
    await page.screenshot({ path: `${CAP}/${nom}-depliees.png` });
    await page.evaluate(() => {
      if (!railMode()) S.tools = true;
      rTools();
    });
    const seq = await page.evaluate(() => stageSeq().length);
    ok(seq === 8 + 4 + 4 + 2 + 1, `${nom} : scène : ordre joué = la page dépliée (${seq} lignes)`);
    // suivi de la vidéo : la seconde copie du refrain
    await page.click('#songc [data-a=play]').catch(() => page.evaluate(() => A.play({ dataset: { t: '10' } })));
    await page.waitForTimeout(400);
    await page.evaluate(() => (window.__t = 51));
    await page.waitForTimeout(450);
    const v2 = await page.evaluate(() => {
      const e = $('#songc .lnow');
      return e ? e.dataset.pi + ':' + e.dataset.li + ':' + e.dataset.k : '';
    });
    ok(v2 === '1:0:1', `${nom} : dépliées : la vidéo surligne la seconde copie du refrain (${v2})`);
    await page.evaluate(() => closeVideo());
    await page.click(tb);
    await page.waitForTimeout(200);
    ok((await page.evaluate(() => $$('#songc .rpend').length)) === 2, `${nom} : replier : bandeaux revenus`);

    // ---- 4. suivi de la vidéo : le bandeau compte ----
    await page.evaluate(() => A.play({ dataset: { t: '10' } }));
    await page.waitForTimeout(400);
    await page.evaluate(() => (window.__t = 51));
    await page.waitForTimeout(450);
    const b1 = await page.evaluate(() => $('#songc .rpend[data-k="p1"] b').textContent);
    await page.evaluate(() => (window.__t = 64));
    await page.waitForTimeout(450);
    const b2 = await page.evaluate(() => [$('#songc .rpend[data-k="p1"] b').textContent, $('#songc .rpend[data-k="g2-0"] b').textContent]);
    ok(b1 === '2/2' && b2[0] === '×2' && b2[1] === '×2', `${nom} : vidéo : refrain 2/2, puis refrain ×2 et groupe au premier passage (${b1}, ${b2})`);
    await page.evaluate(() => (window.__t = 70));
    await page.waitForTimeout(450);
    ok((await page.evaluate(() => $('#songc .rpend[data-k="g2-0"] b').textContent)) === '2/2', `${nom} : vidéo : groupe au second passage`);
    await page.evaluate(() => closeVideo());

    // ---- 3. Défiler au minutage ----
    await page.evaluate(() => {
      S.prefs.scMode = 'tm';
      S.rp = {};
      rSong();
      rTools();
      document.querySelector('#songc .sb').style.fontSize = '30px';
      window.scrollTo(0, 0);
    });
    const lab = await page.evaluate(() => ($('[data-a=scroll] small') || {}).textContent);
    ok(lab === 'minutage ×1', `${nom} : outils : « minutage ×1 » (${lab})`);
    await page.evaluate(() => A.sup());
    ok((await page.evaluate(() => tmRate(cur()))) === 1.05, `${nom} : + : rythme ×1,05`);
    await page.evaluate(() => {
      S.tmR = null;
      startScroll();
    });
    await page.waitForTimeout(200);
    ok((await page.evaluate(() => TMS.on && TMS.t < 1)) === true, `${nom} : minutage : l'horloge part de 0 en haut de la chanson`);
    await page.evaluate(() => (TMS.t = 51));
    await page.waitForTimeout(1500);
    const m1 = await page.evaluate(() => {
      const e = $('#songc .lnow'),
        r = e && e.getBoundingClientRect();
      return { now: e ? e.dataset.pi + ':' + e.dataset.li : '', top: r ? Math.round(r.top - tmRead()) : null, ban: $('#songc .rpend[data-k="p1"] b').textContent };
    });
    ok(m1.now === '1:0' && m1.ban === '2/2' && Math.abs(m1.top) < 80, `${nom} : minutage : refrain au second passage, à la hauteur de lecture (${m1.top} px), 2/2`);
    if (nom === 'telephone') await page.screenshot({ path: `${CAP}/${nom}-minutage.png` });
    await page.evaluate(() => (TMS.t = 200));
    await page.waitForTimeout(300);
    ok(await page.evaluate(() => !S.scroll && !TMS.on && !$$('#songc .lnow').length), `${nom} : minutage : arrêt en fin de chanson`);

    // ---- réglages de la scène (5.85) ----
    await page.evaluate(() => {
      stageOn(true);
      A.stagegear();
    });
    await page.waitForTimeout(300);
    const sg = await page.evaluate(() => ['scMode', 'rpScroll', 'rpAt', 'rpUnfold'].filter(k => $(`#modal .stgm [data-a=pref][data-k="${k}"]`)).length);
    ok(sg === 4, `${nom} : réglages de la scène : les 4 réglages du défilement (${sg})`);
    // chanson sans minutage : pas de « Chanson minutée »
    const sg0 = await page.evaluate(() => {
      const s = clone(cur());
      s.parts.forEach(p => (p.lines || []).forEach(l => delete l.tm));
      return !/data-k="scMode"/.test(stageSetHTML(s)) && /data-k="rpAt"/.test(stageSetHTML(s));
    });
    ok(sg0, `${nom} : réglages de la scène : chanson sans minutage, pas de « Chanson minutée »`);
    await page.click('#modal .stgm [data-a=pref][data-k="rpAt"][data-v="m"]');
    await page.waitForTimeout(200);
    const sg2 = await page.evaluate(() => ({ v: S.prefs.rpAt, on: !!$('#modal .stgm [data-k="rpAt"][data-v="m"].on') }));
    ok(sg2.v === 'm' && sg2.on, `${nom} : réglages de la scène : « Au milieu » retenu et affiché`);
    if (nom === 'telephone') {
      await page.evaluate(() => $('#modal .stgm [data-k="scMode"]').scrollIntoView({ block: 'start' }));
      await page.screenshot({ path: `${CAP}/${nom}-reglages-scene.png` });
    }
    await page.evaluate(() => {
      closeModal();
      stageOn(false);
      S.prefs.rpAt = 'h';
    });

    // ---- réglages ----
    if (nom === 'telephone') {
      await page.evaluate(() => {
        S.moreSec = 'lecture';
        show('mset');
      });
      await page.waitForTimeout(300);
      const segs = await page.evaluate(() => ['scMode', 'rpScroll', 'rpAt', 'rpUnfold'].filter(k => $(`[data-a=pref][data-k="${k}"]`)).length);
      ok(segs === 4, `${nom} : Plus › Lecture et scène : 4 nouveaux réglages`);
      await page.evaluate(() => $('[data-k="scMode"]').closest('.pblk, div').scrollIntoView({ block: 'start' }));
      await page.screenshot({ path: `${CAP}/${nom}-reglages.png` });
    }
    await ctx.close();
  }
  await b.close();
  console.log(bad ? `${bad} échec(s)` : 'Tout est bon');
  process.exit(bad ? 1 : 0);
})();
