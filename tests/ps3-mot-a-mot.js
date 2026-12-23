/* PS3 (5.51) : paroles synchronisées, étape 3 : mot à mot (karaoké). Servir le dépôt sur 8765 puis
   `node tests/ps3-mot-a-mot.js`. LRCLIB simulé (Lyricsfile inventé), faux lecteur YouTube ; paroles inventées.
   Vérifie : lecture du Lyricsfile (guillemets, '' échappé, métadonnées ignorées, repli sur le LRC), format texte
   « @0:10.00 ~0,0.5 » (perdu si la ligne change de nombre de mots), échange des langues, mots retrouvés (mot coupé
   par un accord, ligne coupée en deux), import avec mot à mot, mots allumés en lecture (ligne ×2 comprise).
   Trois tailles, captures dans CAP (/tmp/ps3). */
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/ps3';
fs.mkdirSync(CAP, { recursive: true });
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK  ' : 'FAIL') + ' ' + m);
  if (!c) bad++;
};
const SONG = `{title: Le Phare du Matin}
{artist: Anaïs Delva}
{youtube: https://youtu.be/abcdefghijk}

## Couplet 1
[Am]Je marche sur la pla[F]ge au lever du jour
[C]Les vagues me murmurent
[G]un refrain d'amour

## Refrain
[F]Oh phare du matin x2
`;
const W = (t0, words) => {
  let t = t0;
  return words
    .split(' ')
    .map((w, i, a) => {
      const s = `  - text: '${(w + (i < a.length - 1 ? ' ' : '')).replace(/'/g, "''")}'\n    start_ms: ${t}`;
      t += 400;
      return s;
    })
    .join('\n');
};
const LF = `version: '1.0'
metadata:
  title: Le Phare du Matin
  artist: Anaïs Delva
  duration_ms: 72000
  instrumental: false
  language: fr
lines:
- text: Je marche sur la plage au lever du jour
  start_ms: 10000
  end_ms: 14000
  words:
${W(10000, 'Je marche sur la plage au lever du jour')}
- text: "Les vagues me murmurent un refrain d'amour"
  start_ms: 14500
  end_ms: 19000
  words:
${W(14500, "Les vagues me murmurent un refrain d'amour")}
- text: Oh phare du matin
  start_ms: 26000
  end_ms: 28000
  words:
${W(26000, 'Oh phare du matin')}
- text: Oh phare du matin
  start_ms: 28000
  end_ms: 30000
  words:
${W(28000, 'Oh phare du matin')}
plain: |-
  Je marche sur la plage
`;
const LRC = `[00:10.00] Je marche sur la plage au lever du jour
[00:14.50] Les vagues me murmurent un refrain d'amour
[00:26.00] Oh phare du matin
[00:28.00] Oh phare du matin
[00:30.00] `;
const RESULTS = [{ id: 2, trackName: 'Le Phare du Matin', artistName: 'Anaïs Delva', albumName: 'Marées', duration: 72, instrumental: false, hasWordSync: true, plainLyrics: 'x', syncedLyrics: LRC, lyricsfile: LF }];
const VP = { telephone: [390, 844], tablette: [1024, 768], ordinateur: [1440, 900] };
(async () => {
  const b = await chromium.launch();
  let first = true;
  for (const [nom, [w, h]] of Object.entries(VP)) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: nom !== 'ordinateur' }),
      page = await ctx.newPage();
    page.on('pageerror', e => ok(false, nom + ' erreur ' + e.message));
    await page.route('https://lrclib.net/**', r =>
      r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(RESULTS) })
    );
    await page.route('https://www.youtube.com/**', r => r.abort());
    await page.goto(BASE + 'index.html');
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs && typeof lfParse === 'function');
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      window.__t = 0;
      window.YT = {
        Player: class {
          constructor(id) {
            const el = document.getElementById(id);
            if (el) el.outerHTML = `<iframe id="${id}" title="faux lecteur"></iframe>`;
          }
          getCurrentTime() { return window.__t; }
          seekTo(t) { window.__t = t; }
          playVideo() {}
          pauseVideo() {}
          getPlayerState() { return 1; }
          destroy() {}
        }
      };
    });

    if (first) {
      const r = await page.evaluate(
        ([LF, SONG, LRC]) => {
          const L = lfParse(LF),
            bad = lfParse('lines:\n- text: Sans début\n'),
            s = normalizeSong(buildSong(parseAny(SONG))),
            P = lrPlan(s, LRC, LF),
            P2 = lrPlan(s, LRC, 'pas du yaml'),
            g = (pi, li) => [P.tm.get(s.parts[pi].lines[li]), P.wd.get(s.parts[pi].lines[li])].map(x => JSON.stringify(x)).join(' ');
          return {
            n: L.length,
            w: L[0].w.length,
            t: L[1].text,
            amour: L[1].w[6].text,
            e: L[0].e,
            bad,
            l0: g(0, 0),
            l1: g(0, 1),
            l2: g(0, 2),
            r: g(1, 0),
            st: P.stats,
            fb: P2.stats.ok + '/' + P2.stats.words
          };
        },
        [LF, SONG, LRC]
      );
      ok(r.n === 4 && r.w === 9 && r.t === "Les vagues me murmurent un refrain d'amour" && r.amour === "d'amour" && r.e === 14, 'Lyricsfile : lignes, mots, guillemets et apostrophe');
      ok(r.bad === null, 'Lyricsfile : ligne sans début refusée (repli sur le LRC)');
      ok(r.l0 === '[10] [0,0.4,0.8,1.2,1.6,2,2.4,2.8,3.2]', 'mots : « pla[F]ge » coupé par un accord compte pour un mot ' + r.l0);
      ok(r.l1 === '[14.5] [0,0.4,0.8,1.2]' && r.l2 === '[16.1] [0,0.4,0.8]', 'mots : ligne de LRCLIB coupée en deux, la seconde moitié commence à son premier mot ' + r.l1 + ' / ' + r.l2);
      ok(r.r === '[26,28] [0,0.4,0.8,1.2]', 'mots : ligne ×2, mots relatifs au début de chaque passage ' + r.r);
      ok(r.st.words === 4 && r.fb === '4/0', `mot à mot : 4 lignes ; Lyricsfile illisible : LRC seul (${r.fb})`);
      const f = await page.evaluate(() => {
        const s = normalizeSong(buildSong(parseAny('## A\n[Am]Bonjour la mer @0:10.00 ~0,0.5,1.25\n')));
        const t = toChordPro(s).split('\n').find(x => x.includes('Bonjour'));
        const s2 = normalizeSong({ ...s, parts: [{ ...s.parts[0], lines: [{ ...s.parts[0].lines[0], text: 'Bonjour la grande mer' }] }] });
        const tl = '{title: P}\n{language: fr}\n{language_2: en}\n## A\n[Am]Bonjour la mer @0:10.00 ~0,0.5,1\n~en [Am]Hello the sea\n';
        const L = normalizeSong(buildSong(parseAny(tl))),
          sw = lgSwap(clone(L)),
          back = lgSwap(clone(sw)),
          vb = lgView(L, 'b');
        return { wd: s.parts[0].lines[0].wd, t, lost: s2.parts[0].lines[0].wd, swa: sw.parts[0].lines[0].wd, swtw: sw.parts[0].lines[0].tw.wd, back: back.parts[0].lines[0].wd, vb: vb.parts[0].lines[0].wd, vbt: vb.parts[0].lines[0].tm };
      });
      ok(JSON.stringify(f.wd) === '[0,0.5,1.25]' && f.t === '[Am]Bonjour la mer @0:10.00 ~0,0.5,1.25', 'texte : mot à mot écrit et relu (' + f.t + ')');
      ok(f.lost === undefined, 'données : une ligne qui change de nombre de mots perd son mot à mot');
      ok(f.swa === undefined && JSON.stringify(f.swtw) === '[0,0.5,1]' && JSON.stringify(f.back) === '[0,0.5,1]', 'deux langues (même vidéo) : le mot à mot suit le texte dans l’éditeur échangé');
      ok(f.vb === undefined && JSON.stringify(f.vbt) === '[10]', 'deux langues (même vidéo) : seconde langue avec le minutage des lignes, sans les mots');
    }

    // ---- import avec mot à mot, puis lecture ----
    await page.evaluate(SONG => {
      const s = normalizeSong(buildSong(parseAny(SONG)));
      s.id = 'ps3';
      E = null;
      S.prefs.lsFollow = '1';
      return saveSong(s).then(() => openSong('ps3'));
    }, SONG);
    await page.evaluate(() => openEditor(cur(), false));
    await page.waitForTimeout(300);
    await page.click('[data-a=emode][data-m=timing]');
    await page.waitForTimeout(300);
    await page.click('[data-a=lropen]');
    await page.waitForSelector('#ebody .lrr');
    await page.click('#ebody .lrr[data-i="0"]');
    await page.waitForSelector('#ebody .lrbig');
    ok(/Mot à mot : 4 lignes/.test(await page.evaluate(() => $('#ebody').textContent)), `${nom} : le résultat annonce le mot à mot`);
    await page.click('[data-a=lrapply]');
    await page.waitForTimeout(300);
    await page.click('[data-a=lrcalend]');
    await page.evaluate(() => saveEditor());
    await page.waitForTimeout(400);
    ok((await page.evaluate(() => JSON.stringify(S.songs.get('ps3').parts[0].lines[0].wd))) === '[0,0.4,0.8,1.2,1.6,2,2.4,2.8,3.2]', `${nom} : mot à mot enregistré`);
    await page.evaluate(() => closeTimer && closeTimer(true));
    await page.evaluate(() => openSong('ps3'));
    await page.waitForTimeout(300);
    await page.evaluate(() => playAt(10));
    await page.waitForTimeout(300);
    await page.evaluate(() => (window.__t = 11.7));
    await page.waitForTimeout(350);
    const k = () =>
      page.evaluate(() => {
        const el = document.querySelector('#songc .lnow');
        if (!el) return null;
        const sp = [...el.querySelectorAll('.kw')];
        return {
          line: el.dataset.pi + ':' + el.dataset.li,
          text: el.textContent,
          on: sp.filter(x => x.classList.contains('on')).map(x => x.textContent).join('|'),
          cur: sp.filter(x => x.classList.contains('cur')).map(x => x.textContent).join('|')
        };
      });
    let r = await k();
    ok(r && r.line === '0:0' && r.on === 'Je|marche|sur|la|pla|ge' && r.cur === 'pla|ge', `${nom} : mots allumés jusqu’au mot coupé par l’accord (${r && r.on})`);
    ok(r && /Je marche sur la plage au lever du jour/.test(r.text.replace(/Am|F/g, '')), `${nom} : le texte de la ligne est intact`);
    await page.screenshot({ path: `${CAP}/${nom}-mot-a-mot.png` });
    await page.evaluate(() => (window.__t = 28.5));
    await page.waitForTimeout(350);
    r = await k();
    ok(r && r.line === '1:0' && r.on === 'Oh|phare' && r.cur === 'phare', `${nom} : ligne ×2, second passage (${r && r.on})`);
    await page.evaluate(() => closeVideo());
    ok((await page.evaluate(() => document.querySelectorAll('#songc .lnow').length)) === 0, `${nom} : vidéo fermée, plus rien d’allumé`);
    first = false;
    await ctx.close();
  }
  await b.close();
  console.log(bad ? `${bad} échec(s)` : 'Tout est bon');
  process.exit(bad ? 1 : 0);
})();
