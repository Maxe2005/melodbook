/* PS4 (5.52) : paroles synchronisées, étape 4 : nouvelle chanson depuis LRCLIB (Ajouter une chanson › Chercher les
   paroles) et paroles de la seconde langue depuis LRCLIB (Ajouter une langue), avec leur minutage quand la seconde
   langue a sa vidéo. Servir le dépôt sur 8765 puis `node tests/ps4-nouvelle-chanson-langue.js`. LRCLIB simulé,
   paroles inventées. Trois tailles, captures dans CAP (/tmp/ps4). */
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/ps4';
fs.mkdirSync(CAP, { recursive: true });
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK  ' : 'FAIL') + ' ' + m);
  if (!c) bad++;
};
const PLAIN = `Je marche sur la plage
Les vagues me murmurent

Oh phare du matin
Guide-moi vers demain

Am I dreaming of the sea
Refrain

Oh phare du matin
Guide-moi vers demain`;
const LRC = `[00:10.00] Je marche sur la plage
[00:13.00] Les vagues me murmurent
[00:20.00] Oh phare du matin
[00:23.00] Guide-moi vers demain
[00:30.00] Am I dreaming of the sea
[00:33.00] Refrain
[00:40.00] Oh phare du matin
[00:43.00] Guide-moi vers demain
[00:50.00] `;
const EN_PLAIN = `I walk along the shore
The waves are whispering

Oh lighthouse of the morning
Guide me to tomorrow`;
const EN_LRC = `[00:11.00] I walk along the shore
[00:14.00] The waves are whispering
[00:21.50] Oh lighthouse of the morning
[00:24.50] Guide me to tomorrow
[00:30.00] `;
const RES_FR = [
  { id: 1, trackName: 'Le Phare du Matin', artistName: 'Anaïs Delva', albumName: 'Marées', duration: 52, instrumental: false, hasWordSync: false, plainLyrics: PLAIN, syncedLyrics: LRC },
  { id: 2, trackName: 'Le Phare du Matin (démo)', artistName: 'Anaïs Delva', albumName: '', duration: 50, instrumental: false, hasWordSync: false, plainLyrics: PLAIN, syncedLyrics: null }
];
const RES_EN = [{ id: 3, trackName: 'Morning Lighthouse', artistName: 'Anaïs Delva', albumName: 'Tides', duration: 31, instrumental: false, hasWordSync: false, plainLyrics: EN_PLAIN, syncedLyrics: EN_LRC }];
const FR = `{title: Le Phare du Matin}
{artist: Anaïs Delva}

## Couplet 1
[Am]Je marche sur la [F]plage
[C]Les vagues me mur[G]murent

## Refrain
[F]Oh phare du ma[C]tin
[G]Guide-moi vers de[Am]main
`;
const VP = { telephone: [390, 844], tablette: [1024, 768], ordinateur: [1440, 900] };
(async () => {
  const b = await chromium.launch();
  for (const [nom, [w, h]] of Object.entries(VP)) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: nom !== 'ordinateur' }),
      page = await ctx.newPage();
    page.on('pageerror', e => ok(false, nom + ' erreur ' + e.message));
    const asked = [];
    await page.route('https://lrclib.net/**', r => {
      const u = r.request().url();
      asked.push(u);
      const en = /Morning|Lighthouse|lighthouse/.test(decodeURIComponent(u.replace(/\+/g, ' ')));
      r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(en ? RES_EN : RES_FR) });
    });
    await page.route('https://www.youtube.com/**', r => r.abort());
    await page.goto(BASE + 'index.html');
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs && typeof lrNew === 'function');
    await page.waitForTimeout(300);

    // ---- nouvelle chanson ----
    await page.evaluate(() => A.addmenu());
    await page.waitForTimeout(150);
    ok(await page.isVisible('#modal [data-a=lrnew]'), `${nom} : « Chercher les paroles » dans Ajouter une chanson`);
    if (nom === 'telephone') await page.screenshot({ path: `${CAP}/${nom}-ajouter.png` });
    await page.click('#modal [data-a=lrnew]');
    await page.waitForTimeout(150);
    ok((await page.inputValue('#lrq')) === '' && (await page.evaluate(() => document.activeElement && document.activeElement.id)) === 'lrq', `${nom} : champ vide, prêt à taper`);
    await page.fill('#lrq', 'phare du matin delva');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#modal .lrr');
    ok(/q=phare/.test(asked[asked.length - 1]), `${nom} : recherche en texte libre`);
    ok((await page.evaluate(() => $$('#modal .lrr').filter(x => !x.disabled).length)) === 2, `${nom} : un résultat sans minutage reste choisissable`);
    await page.click('#modal .lrr[data-i="0"]');
    await page.waitForTimeout(500);
    const n = await page.evaluate(() => ({
      view: S.view,
      isNew: E && E.isNew,
      t: E.draft.title,
      a: E.draft.artist,
      parts: E.draft.parts.map(p => p.name + '/' + p.type + '@' + p.t).join('|'),
      lines: E.draft.parts.map(p => p.lines.map(l => l.text + (l.tm ? '@' + l.tm.join(',') : '')).join(' / ')),
      info: !$('#modal').hidden
    }));
    ok(n.view === 'edit' && n.isNew && n.t === 'Le Phare du Matin' && n.a === 'Anaïs Delva', `${nom} : nouvelle chanson ouverte dans l’éditeur`);
    ok(n.parts === 'Couplet 1/couplet@10|Refrain/refrain@20|Couplet 2/couplet@30|Refrain/refrain@40', `${nom} : strophes en parties, refrain reconnu ` + n.parts);
    ok(n.lines[2] === 'Am I dreaming of the sea@30 / Refrain@33', `${nom} : lignes qui ressemblent à des accords ou à un en-tête gardées ` + n.lines[2]);
    ok(n.info, `${nom} : la fenêtre Infos s’ouvre pour ajouter la vidéo`);
    await page.evaluate(() => closeModal());
    await page.screenshot({ path: `${CAP}/${nom}-nouvelle-chanson.png` });
    await page.evaluate(() => {
      E.dirty = false;
      S.view = 'search';
      E = null;
    });

    // ---- seconde langue depuis LRCLIB ----
    await page.evaluate(FR => {
      const s = normalizeSong(buildSong(parseAny(FR)));
      s.id = 'ps4';
      return saveSong(s).then(() => openSong('ps4'));
    }, FR);
    await page.waitForTimeout(300);
    await page.evaluate(() => A.lgadd());
    await page.waitForTimeout(200);
    await page.fill('#lgt', 'Morning Lighthouse');
    await page.fill('#lgy', 'https://youtu.be/bbbbbbbbbbb');
    await page.click('#cmpbody [data-a=lrlang]');
    await page.waitForSelector('#cmpbody .lrr');
    ok((await page.inputValue('#lrq')) === 'Morning Lighthouse Anaïs Delva', `${nom} : langue : recherche avec le titre de la nouvelle langue`);
    if (nom === 'telephone') await page.screenshot({ path: `${CAP}/${nom}-langue-resultats.png` });
    await page.click('#cmpbody .lrr[data-i="0"]');
    await page.waitForTimeout(300);
    const l1 = await page.evaluate(() => ({ raw: $('#lgp').value, t: $('#lgt').value, y: $('#lgy').value, lr: !!LGA.lr }));
    ok(l1.raw === EN_PLAIN_CHECK(l1.raw) && l1.t === 'Morning Lighthouse' && l1.y === 'https://youtu.be/bbbbbbbbbbb' && l1.lr, `${nom} : langue : paroles reprises, champs gardés`);
    await page.click('#cmpbody [data-a=lgmap]');
    await page.waitForTimeout(300);
    ok((await page.locator('#cmpbody .lgsec.bad').count()) === 0, `${nom} : langue : chaque ligne a sa traduction`);
    await page.click('#cmpbody [data-a=lgok]');
    await page.waitForTimeout(900);
    const s = await page.evaluate(() => {
      const s = S.songs.get('ps4');
      return { lg: s.lg, tw: s.parts.map(p => p.lines.map(l => l.tw && l.tw.t + '@' + (l.tw.tm || []).join(','))), tb: s.parts.map(p => p.tb), tm: s.parts[0].lines[0].tm };
    });
    ok(s.lg && s.lg.b === 'en' && s.lg.yt === 'https://youtu.be/bbbbbbbbbbb', `${nom} : langue ajoutée avec sa vidéo`);
    ok(JSON.stringify(s.tw) === JSON.stringify([['I walk along the shore@11', 'The waves are whispering@14'], ['Oh lighthouse of the morning@21.5', 'Guide me to tomorrow@24.5']]), `${nom} : minutage de la seconde langue repris ` + JSON.stringify(s.tw));
    ok(JSON.stringify(s.tb) === '[11,21]' && s.tm === undefined, `${nom} : minutage des parties de la seconde langue, langue principale intacte`);
    await ctx.close();
  }
  await b.close();
  console.log(bad ? `${bad} échec(s)` : 'Tout est bon');
  process.exit(bad ? 1 : 0);
})();
const EN_PLAIN_CHECK = raw => (raw === EN_PLAIN ? raw : '≠');
