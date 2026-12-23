/* PS1 (5.49) : paroles synchronisées, étape 1 : import du minutage par ligne depuis LRCLIB dans l'éditeur.
   Servir le dépôt sur 8765 puis `node tests/ps1-minutage-lrclib.js`. LRCLIB est simulé (page.route) et le
   lecteur YouTube remplacé par un faux : le test ne sort pas sur internet. Paroles inventées (aucune parole
   protégée dans le dépôt).
   Vérifie : format texte (« @0:17.84,1:02.10 », jumelle de la seconde langue avec sa vidéo), échange des langues,
   rapprochement (partie ×2, ligne ×2, groupe de lignes ×2, ligne de LRCLIB coupée en deux, deux lignes de LRCLIB
   réunies, ligne absente, refrain non recopié), fenêtre de recherche et de résultat, parties remplies (sans
   écraser celles déjà minutées, sauf demande), calage sur la vidéo, décalage de 0,5 s, enregistrement.
   Trois tailles, captures dans CAP (/tmp/ps1). */
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/ps1';
fs.mkdirSync(CAP, { recursive: true });
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK  ' : 'FAIL') + ' ' + m);
  if (!c) bad++;
};
const SONG = `{title: Le Phare du Matin}
{artist: Anaïs Delva}
{youtube: https://youtu.be/abcdefghijk}

## Intro @0:02
[Am]  [F]  [C]  [G]

## Couplet 1
[Am]Je marche sur la plage au lever du [F]jour
[C]Les vagues me murmurent un refrain d'a[G]mour
[Am]Le sable est froid
[F]sous mes pieds nus
[C]Une ligne qui n'existe pas chez LRCLIB

## Refrain x2
[F]Oh phare du matin x2
[G]Guide-moi vers demain

## Couplet 2
{start_of_repeat: 2}
[Am]Les mouettes tournent dans le ciel
[F]Le vent se lève
{end_of_repeat}
[C]Et la marée monte doucement vers la dune où je t'attends
`;
// LRCLIB : un refrain de plus à la fin (non recopié), « Le sable… pieds nus » sur une seule ligne,
// la dernière ligne coupée en deux
const LRC = `[00:10.00] Je marche sur la plage au lever du jour
[00:14.50] Les vagues me murmurent un refrain d'amour
[00:19.00] Le sable est froid sous mes pieds nus
[00:24.00]
[00:26.00] Oh phare du matin
[00:28.00] Oh phare du matin
[00:30.00] Guide-moi vers demain
[00:34.00] Oh phare du matin
[00:36.00] Oh phare du matin
[00:38.00] Guide-moi vers demain
[00:42.00] Les mouettes tournent dans le ciel
[00:45.00] Le vent se lève
[00:48.00] Les mouettes tournent dans le ciel
[00:51.00] Le vent se lève
[00:54.00] Et la marée monte doucement
[00:57.00] vers la dune où je t'attends
[01:00.00] Oh phare du matin
[01:02.00] Oh phare du matin
[01:04.00] Guide-moi vers demain
[01:10.00] `;
const RESULTS = [
  { id: 1, trackName: 'Le Phare du Matin', artistName: 'Anaïs Delva', albumName: 'Live', duration: 190, instrumental: false, hasWordSync: false, plainLyrics: 'x', syncedLyrics: null },
  { id: 2, trackName: 'Le Phare du Matin', artistName: 'Anaïs Delva', albumName: 'Marées', duration: 72, instrumental: false, hasWordSync: true, plainLyrics: 'x', syncedLyrics: LRC }
];
const VP = { telephone: [390, 844], tablette: [1024, 768], ordinateur: [1440, 900] };
(async () => {
  const b = await chromium.launch();
  let first = true;
  for (const [nom, [w, h]] of Object.entries(VP)) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: nom !== 'ordinateur' }),
      page = await ctx.newPage();
    page.on('pageerror', e => ok(false, nom + ' erreur ' + e.message));
    const asked = [];
    await page.route('https://lrclib.net/**', r => {
      asked.push(r.request().url());
      r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(RESULTS) });
    });
    await page.route('https://www.youtube.com/**', r => r.abort());
    await page.goto(BASE + 'index.html');
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs && typeof lrPlan === 'function');
    await page.waitForTimeout(300);
    // faux lecteur YouTube : le temps est réglé par le test
    await page.evaluate(() => {
      window.__t = 0;
      window.YT = {
        Player: class {
          getCurrentTime() { return window.__t; }
          seekTo(t) { window.__t = t; }
          playVideo() {}
          pauseVideo() {}
          getPlayerState() { return 2; }
          getDuration() { return 73.4; }
          destroy() {}
        }
      };
    });

    if (first) {
      // ---- format texte et modèle ----
      const f = await page.evaluate(() => {
        const s = normalizeSong(buildSong(parseAny('## A\n[Am]Bonjour la mer x2 @0:17.84,1:02.1\nSans minutage\n')));
        const l = s.parts[0].lines[0],
          txt = toChordPro(s),
          back = normalizeSong(buildSong(parseAny(txt)));
        const bad = normalizeSong({ ...s, parts: [{ ...s.parts[0], lines: [{ ...l, tm: ['x', -3, 5] }] }] });
        return { tm: l.tm, rep: l.rep, text: l.text, line: txt.split('\n').find(x => x.includes('Bonjour')), back: back.parts[0].lines[0].tm, none: s.parts[0].lines[1].tm, bad: bad.parts[0].lines[0].tm };
      });
      ok(JSON.stringify(f.tm) === '[17.84,62.1]' && f.rep === 2 && f.text === 'Bonjour la mer', 'texte : « @0:17.84,1:02.1 » lu après ×2 ' + JSON.stringify(f.tm));
      ok(f.line === '[Am]Bonjour la mer x2 @0:17.84,1:02.10' && JSON.stringify(f.back) === '[17.84,62.1]', 'texte : écrit et relu sans perte (' + f.line + ')');
      ok(f.none === undefined && JSON.stringify(f.bad) === '[null,null,5]', 'données : contrôlées (valeurs fausses → sans minutage)');
      const lg = await page.evaluate(() => {
        const t = '{title: Phare}\n{language: fr}\n{language_2: en}\n{youtube_2: https://youtu.be/bbbbbbbbbbb}\n## A\n[Am]Bonjour la mer @0:10.00\n~en [Am]Hello the sea @0:12.50\n';
        const s = normalizeSong(buildSong(parseAny(t))),
          l = s.parts[0].lines[0],
          txt = toChordPro(s),
          sw = lgSwap(clone(s)),
          v = lgView(s, 'b');
        return { a: l.tm, b: l.tw.tm, txt: txt.split('\n').filter(x => x.includes('@')), swa: sw.parts[0].lines[0].tm, swb: sw.parts[0].lines[0].tw.tm, view: v.parts[0].lines[0].tm };
      });
      ok(JSON.stringify(lg.a) === '[10]' && JSON.stringify(lg.b) === '[12.5]', 'deux langues : chaque langue a son minutage par ligne');
      ok(lg.txt.join('|') === '[Am]Bonjour la mer @0:10.00|~en [Am]Hello the sea @0:12.50', 'deux langues : format texte ' + lg.txt.join('|'));
      ok(JSON.stringify(lg.swa) === '[12.5]' && JSON.stringify(lg.swb) === '[10]' && JSON.stringify(lg.view) === '[12.5]', 'deux langues : échangés avec les langues, vue de la seconde langue');

      // ---- rapprochement ----
      const P = await page.evaluate(
        ([SONG, LRC]) => {
          const s = normalizeSong(buildSong(parseAny(SONG))),
            P = lrPlan(s, LRC),
            T = (pi, li) => {
              const v = P.tm.get(s.parts[pi].lines[li]);
              return v ? v.join(',') : '';
            };
          return { st: P.stats, c1: [0, 1, 2, 3, 4].map(i => T(1, i)), r: [T(2, 0), T(2, 1)], c2: [T(3, 0), T(3, 1), T(3, 2)], parts: [...P.parts.entries()] };
        },
        [SONG, LRC]
      );
      ok(P.st.total === 10 && P.st.ok === 9, `rapprochement : 9 lignes sur 10 (${P.st.ok}/${P.st.total})`);
      ok(P.c1.slice(0, 2).join('|') === '10|14.5', 'rapprochement : lignes simples ' + P.c1.join('|'));
      ok(P.c1[2] === '19' && +P.c1[3] > 19 && +P.c1[3] < 24 && P.c1[4] === '', 'rapprochement : ligne de LRCLIB coupée en deux dans la chanson, ligne absente sans minutage');
      ok(P.r[0] === '26,28,34,36' && P.r[1] === '30,38', 'rapprochement : refrain ×2 avec sa ligne ×2 ' + P.r.join(' / '));
      ok(P.c2[0] === '42,48' && P.c2[1] === '45,51' && P.c2[2] === '54', 'rapprochement : groupe de lignes ×2, deux lignes de LRCLIB réunies ' + P.c2.join(' / '));
      ok(P.st.unused === 4, `rapprochement : refrain final non recopié compté à part (${P.st.unused})`);
      ok(JSON.stringify(P.parts) === '[[1,10],[2,26],[3,42]]', 'rapprochement : début des parties ' + JSON.stringify(P.parts));
    }

    // ---- dans l'éditeur ----
    await page.evaluate(SONG => {
      const s = normalizeSong(buildSong(parseAny(SONG)));
      s.id = 'ps1';
      s.parts[3].t = 40; // Couplet 2 déjà minuté à la main
      E = null;
      return saveSong(s).then(() => openSong('ps1'));
    }, SONG);
    await page.evaluate(() => openEditor(cur(), false));
    await page.waitForTimeout(300);
    await page.click('[data-a=emode][data-m=timing]');
    await page.waitForTimeout(300);
    await page.click('[data-a=lropen]');
    await page.waitForSelector('#ebody .lrr');
    const m1 = await page.evaluate(() => ({
      q: $('#lrq').value,
      n: $$('#ebody .lrr').length,
      first: $('#ebody .lrr').textContent,
      dis: $$('#ebody .lrr')[1].disabled
    }));
    ok(m1.q === 'Le Phare du Matin Anaïs Delva' && m1.n === 2, `${nom} : recherche lancée avec le titre et l’artiste`);
    ok(/Synchro par ligne/.test(m1.first) && /Mot à mot/.test(m1.first) && /1:12/.test(m1.first) && m1.dis, `${nom} : résultat synchronisé en premier, paroles seules grisées`);
    ok(/track_name=Le\+Phare/.test(asked[0]) && /artist_name=/.test(asked[0]), `${nom} : recherche par titre et artiste (${asked.length} appel)`);
    await page.waitForFunction(() => /1:13/.test($('#ebody .lrvd')?.textContent || ''), null, { timeout: 5000 }).catch(() => {});
    const vd = await page.evaluate(() => ({ p: $('#ebody .lrvd')?.textContent || '', first: $$('#ebody .lrr')[0].textContent, page: !!$('#ebody .lrpage') && $('#modal').hidden }));
    ok(vd.page && /Durée de ta vidéo : 1:13/.test(vd.p) && /même durée que la vidéo/.test(vd.first), `${nom} : page (pas de fenêtre), durée de la vidéo annoncée et comparée (${vd.p})`);
    if (nom === 'telephone') await page.screenshot({ path: `${CAP}/${nom}-resultats.png` });
    await page.click('#ebody .lrr[data-i="0"]');
    await page.waitForSelector('#ebody .lrbig');
    const m2 = await page.evaluate(() => ({ big: $('#ebody .lrbig').textContent, over: !!$('#lrover'), miss: $('#ebody .lrmiss')?.textContent || '' }));
    ok(/9 lignes sur 10/.test(m2.big) && m2.over && /1 ligne sans minutage/.test(m2.miss), `${nom} : résultat (${m2.big.trim()})`);
    await page.screenshot({ path: `${CAP}/${nom}-resultat.png` });
    // différentiel (5.57) : comme entre deux versions
    await page.click('#ebody [data-a=lrdiff]');
    await page.waitForSelector('#ebody .lrdiff');
    const df = await page.evaluate(() => ({
      song: $$('#ebody .lrdr.song').map(x => x.textContent),
      lrc: $$('#ebody .lrdr.lrc').map(x => x.textContent),
      chg: $$('#ebody .lrdr.chg').length,
      eq: $$('#ebody .lrdr.eq').length,
      ins: $$('#ebody .lrdr.chg ins').length + $$('#ebody .lrdr.chg s').length,
      end: $$('#ebody .lrdp').some(x => /Après ta dernière ligne/.test(x.textContent))
    }));
    ok(df.song.length === 1 && /n'existe pas chez LRCLIB/.test(df.song[0]), `${nom} : différences : ligne absente de LRCLIB (${df.song.length})`);
    ok(df.lrc.length >= 3 && df.end, `${nom} : différences : lignes de LRCLIB absentes de la chanson, refrain final (${df.lrc.length})`);
    ok(df.chg >= 2 && df.ins >= 1 && df.eq >= 5, `${nom} : différences : lignes rapprochées avec mots marqués (${df.chg} / ${df.eq} identiques)`);
    if (nom === 'telephone') await page.screenshot({ path: `${CAP}/${nom}-differences.png`, fullPage: true });
    if (nom === 'telephone') await page.goBack();
    else await page.click('#ebody .lrph [data-a=lrrep]');
    await page.waitForSelector('#ebody .lrbig');
    await page.click('[data-a=lrapply]');
    await page.waitForTimeout(400);
    const e1 = await page.evaluate(() => ({
      tm: E.draft.parts[1].lines[0].tm,
      pt: E.draft.parts.map(p => p.t),
      ban: $('#ebanner .lrcal')?.textContent || '',
      vt: E.vt,
      chip: $$('#ebody .tmi').filter(x => x.value).length
    }));
    ok(JSON.stringify(e1.tm) === '[10]' && JSON.stringify(e1.pt) === '[2,10,26,40]', `${nom} : minutage appliqué, Couplet 2 garde le sien ` + JSON.stringify(e1.pt));
    ok(e1.vt && /Maintenant/.test(e1.ban) && /Je marche sur la plage/.test(e1.ban), `${nom} : calage proposé avec le lecteur ouvert`);
    ok(e1.chip >= 9, `${nom} : mode Minutage : début de chaque passage affiché (${e1.chip})`);
    // calage : la première ligne commence à 13,2 s dans la vidéo (3,2 s plus tard)
    await page.evaluate(() => (window.__t = 13.2 + 0.2));
    await page.click('[data-a=lrcalnow]');
    await page.waitForTimeout(200);
    const e2 = await page.evaluate(() => ({ tm: E.draft.parts[2].lines[0].tm, pt: E.draft.parts.map(p => p.t) }));
    ok(JSON.stringify(e2.tm) === '[29.2,31.2,37.2,39.2]', `${nom} : calé : tout décalé de 3,2 s ` + JSON.stringify(e2.tm));
    ok(JSON.stringify(e2.pt) === '[2,13.2,29.2,40]', `${nom} : calé : seules les parties remplies à l’import suivent ` + JSON.stringify(e2.pt));
    await page.click('[data-a=lrshift][data-d="-0.5"]');
    await page.waitForTimeout(150);
    ok((await page.evaluate(() => E.draft.parts[1].lines[0].tm[0])) === 12.7, `${nom} : −0,5 s`);
    if (nom !== 'ordinateur') await page.screenshot({ path: `${CAP}/${nom}-calage.png` });
    else await page.screenshot({ path: `${CAP}/${nom}-calage-volet.png` });
    await page.click('[data-a=lrcalend]');
    await page.waitForTimeout(150);
    await page.click('[data-a=lrcal]');
    await page.waitForTimeout(150);
    ok(!!(await page.$('#ebanner .lrcal')), `${nom} : « Caler les lignes » rouvre le calage`);
    await page.click('[data-a=lrcalend]');
    await page.evaluate(() => saveEditor());
    await page.waitForTimeout(400);
    const s = await page.evaluate(() => JSON.parse(JSON.stringify(S.songs.get('ps1'))));
    ok(JSON.stringify(s.parts[1].lines[0].tm) === '[12.7]' && JSON.stringify(s.parts[3].lines[0].tm) === '[44.7,50.7]', `${nom} : enregistré`);
    ok(/@0:12\.70/.test(await page.evaluate(() => toChordPro(S.songs.get('ps1')))), `${nom} : visible en mode Texte`);
    first = false;
    await ctx.close();
  }
  await b.close();
  console.log(bad ? `${bad} échec(s)` : 'Tout est bon');
  process.exit(bad ? 1 : 0);
})();
