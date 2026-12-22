/* L1 (5.40) : chansons en deux langues (specs « deux langues », § 2 à 4 et 9). Servir le dépôt sur 8765 puis
   `node tests/l1-deux-langues.js`. Modèle et invariants (lgFix), format texte aller-retour, report par syllabes,
   fusion à trois (une modification par langue), pastille « FR · EN » et bascule (position gardée, choix retenu
   au rechargement), recherche (titre et paroles de la seconde langue, pastille, filtre), réglage Langue
   préférée, garde-fou bl de la synchro. Trois tailles, captures dans CAP (/tmp/l1). */
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/l1';
fs.mkdirSync(CAP, { recursive: true });
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK  ' : 'FAIL') + ' ' + m);
  if (!c) bad++;
};
const TXT = `{title: Libérée, délivrée}
{artist: Anaïs Delva}
{key: Am}
{language: fr}
{language_2: en}
{title_2: Let It Go}
{artist_2: Idina Menzel}

## Couplet 1
[Am]L'hiver s'installe dou[F]cement dans la nuit
~en [Am]The snow glows white on the [F]mountain tonight
[G]La neige est reine à son [C]tour
~en [G]Not a footprint to be [C]seen

## Grille
| Am | F | C | G |

## Refrain
[Am]Libérée, déli[F]vrée
~en [Am]Let it go, let it [F]go
[C]Je ne mentirai plus ja[G]mais
~en? [C]Can't hold it back any[G]more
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
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs && typeof lgFix === 'function');
    await page.waitForTimeout(400);
    if (first) {
      first = false;
      // ---- modèle, format texte, report ----
      const r = await page.evaluate(TXT => {
        const s = normalizeSong(buildSong(parseAny(TXT)));
        const ref = s.parts[2].lines;
        const back = normalizeSong(buildSong(parseAny(toChordPro(s))));
        // invariants : nom d'accord différent dans la jumelle, positions hors limites, ligne sans jumelle
        const bad1 = normalizeSong(
          buildSong(
            parseAny(TXT.replace('~en [Am]Let it go, let it [F]go', '~en [Am]Let it go, let it [G]go'))
          )
        );
        const raw = JSON.parse(JSON.stringify(s));
        raw.parts[0].lines[0].tw.p = [0, 999];
        delete raw.parts[0].lines[1].tw;
        const fixed = normalizeSong(raw);
        // sans lg : plus aucune jumelle
        const raw2 = JSON.parse(JSON.stringify(s));
        delete raw2.lg;
        const mono = normalizeSong(raw2);
        // report par syllabes
        const map = lgMapPos('Libérée, délivrée', [0, 13], 'Let it go, let it go');
        const mapEmpty = lgMapPos('Libérée, délivrée', [0, 15], '');
        // fusion : une modification par langue, sans conflit
        const o = clone(s),
          a = clone(s),
          bb = clone(s);
        a.parts[0].lines[1].text = 'La neige est reine à son tour !';
        bb.parts[0].lines[1].tw.t = 'Not a footprint to be seen!';
        bb.lg.t = 'Let It Go (film)';
        const m = mergeSongs(o, a, bb);
        return {
          lg: s.lg,
          tw0: s.parts[0].lines[0].tw,
          grid: s.parts[1].lines[0].tw === undefined,
          rv: ref[1].tw.rv === 1 && !ref[0].tw.rv,
          txt: toChordPro(s),
          same:
            toChordPro(back) === toChordPro(s) &&
            JSON.stringify(back.parts.map(p => p.lines.map(l => l.tw || null))) ===
              JSON.stringify(s.parts.map(p => p.lines.map(l => l.tw || null))) &&
            JSON.stringify(back.lg) === JSON.stringify(s.lg),
          bad1: bad1.parts[2].lines[0].tw,
          fixed0: fixed.parts[0].lines[0].tw,
          fixed1: fixed.parts[0].lines[1].tw,
          mono: mono.parts.some(p => p.lines.some(l => l.tw)),
          map,
          mapEmpty,
          mc: m.conflicts.length,
          m1: m.song.parts[0].lines[1].text + ' | ' + m.song.parts[0].lines[1].tw.t,
          mlg: m.song.lg.t,
          todo: lgTodo(s)
        };
      }, TXT);
      ok(
        r.lg && r.lg.a === 'fr' && r.lg.b === 'en' && r.lg.t === 'Let It Go' && r.lg.ar === 'Idina Menzel',
        'lg lu dans le texte ' + JSON.stringify(r.lg)
      );
      ok(
        r.tw0.t === 'The snow glows white on the mountain tonight' && JSON.stringify(r.tw0.p) === '[0,28]',
        'jumelle et positions ' + JSON.stringify(r.tw0)
      );
      ok(r.grid, 'pas de jumelle sur une grille');
      ok(r.rv, '« ~en? » : ligne à revoir');
      ok(
        /\{language_2: en\}/.test(r.txt) &&
          /\n~en \[Am\]Let it go, let it \[F\]go\n/.test(r.txt) &&
          /\n~en\? \[C\]Can't/.test(r.txt),
        'format texte écrit'
      );
      ok(r.same, 'aller-retour texte identique');
      ok(
        r.bad1.rv === 1 && r.bad1.p.length === 2,
        'accord différent dans la jumelle : replacé et à revoir ' + JSON.stringify(r.bad1)
      );
      ok(
        r.fixed0.rv === 1 && r.fixed0.p[1] <= r.fixed0.t.length,
        'position hors limites réparée ' + JSON.stringify(r.fixed0)
      );
      ok(
        r.fixed1.t === '' && r.fixed1.rv === 1 && r.fixed1.p.length === 2,
        'ligne sans jumelle : vide et à revoir'
      );
      ok(!r.mono, 'sans lg : jumelles retirées');
      ok(JSON.stringify(r.map) === '[0,18]', 'report par syllabes ' + JSON.stringify(r.map));
      ok(JSON.stringify(r.mapEmpty) === '[0,0]', 'report sur une ligne vide ' + JSON.stringify(r.mapEmpty));
      ok(
        r.mc === 0 &&
          r.m1 === 'La neige est reine à son tour ! | Not a footprint to be seen!' &&
          r.mlg === 'Let It Go (film)',
        'fusion à trois sans conflit : ' + r.m1 + ' / ' + r.mc
      );
      ok(r.todo === 1, 'une ligne à revoir');
      // ---- garde-fou bl ----
      const bl = await page.evaluate(() => {
        const src = clPush.toString();
        return src.includes('data.bl = true') && src.includes('data.bl = false');
      });
      ok(bl, 'clPush écrit bl');
      const rules = fs.readFileSync(__dirname + '/../firestore.rules', 'utf8');
      ok(
        /'bl'\]\)/.test(rules) && /resource\.data\.get\('bl', false\) != true \|\| 'bl' in d/.test(rules),
        'règle bl dans firestore.rules'
      );
    }
    // ---- lecture, bascule ----
    await page.evaluate(TXT => {
      // assez long pour défiler sur tous les écrans : le couplet repris six fois avant le refrain
      const s = normalizeSong(
        buildSong(parseAny(TXT.replace(/(## Couplet 1[\s\S]*?)(## Grille)/, (m, c, g) => c.repeat(6) + g)))
      );
      s.id = 'lgtest';
      const o = normalizeSong({
        id: 'autre',
        title: 'Autre chanson',
        artist: 'X',
        parts: [{ type: 'couplet', name: 'Couplet', lines: [{ k: 'l', text: 'bonjour', ch: [] }] }]
      });
      return Promise.all([saveSong(normalizeSong(s)), saveSong(o)]);
    }, TXT);
    await page.evaluate(() => openSong('lgtest'));
    await page.waitForTimeout(400);
    const t1 = await page.evaluate(() => ({
      h1: document.querySelector('#songc .sh h1 .ttl').textContent.trim(),
      ar: document.querySelector('#songc .sh .ar')?.textContent.trim(),
      tag: document.querySelector('#songc .lgb')?.textContent.trim(),
      on: document.querySelector('#songc .lgb .on')?.textContent.trim(),
      l0: document
        .querySelector('#songc .sb .ln[data-pi="0"][data-li="0"]')
        .textContent.replace(/\u200b/g, '')
    }));
    ok(
      t1.h1 === 'Libérée, délivrée' && t1.tag === 'FREN' && t1.on === 'FR',
      `${nom} : en français, pastille FR · EN ` + JSON.stringify(t1)
    );
    ok(t1.l0.includes("L'hiver s'installe"), `${nom} : paroles françaises`);
    await page.screenshot({ path: `${CAP}/${nom}-francais.png` });
    // descendre jusqu'au refrain, basculer : la même ligne reste en haut
    const y0 = await page.evaluate(() => {
      const e = document.querySelector('#songc .sb .ln[data-pi="7"][data-li="1"]');
      e.scrollIntoView({ behavior: 'instant' });
      window.scrollBy({ top: -120, behavior: 'instant' });
      return (window._k = lgTopLine());
    });
    // la pastille est en tête : un clic remonterait la page. La bascule est appelée directement, comme depuis
    // un autre endroit de l'écran, pour vérifier que la ligne lue reste en place
    await page.evaluate(() => A.lgsw());
    await page.waitForTimeout(400);
    const t2 = await page.evaluate(() => ({
      h1: document.querySelector('#songc .sh h1 .ttl').textContent.trim(),
      ar: document.querySelector('#songc .sh .ar')?.textContent.trim(),
      on: document.querySelector('#songc .lgb .on')?.textContent.trim(),
      l0: (e => (e.querySelectorAll('b').forEach(x => x.remove()), e.textContent.replace(/\u200b/g, '')))(
        document.querySelector('#songc .sb .ln[data-pi="7"][data-li="0"]').cloneNode(true)
      ),
      ch: [...document.querySelectorAll('#songc .sb .ln[data-pi="7"][data-li="0"] b')]
        .map(b => b.textContent)
        .join(' '),
      y: (k =>
        document.querySelector(`#songc .sb .ln[data-pi="${k.pi}"][data-li="${k.li}"]`).getBoundingClientRect()
          .top)(window._k),
      lgv: S.songs.get('lgtest').lgv,
      grid: !!document.querySelector('#songc .sb .ln[data-pi="6"] ')
    }));
    ok(
      t2.h1 === 'Let It Go' && t2.ar === 'Idina Menzel' && t2.on === 'EN',
      `${nom} : basculée en anglais ` + JSON.stringify([t2.h1, t2.ar, t2.on])
    );
    ok(
      t2.l0.includes('Let it go, let it go') && t2.ch === 'Am F',
      `${nom} : paroles anglaises, mêmes accords (${t2.ch})`
    );
    ok(
      y0 && Math.abs(t2.y - y0.y) <= 4,
      `${nom} : la ligne lue en haut de l'écran reste en place (${y0 && Math.round(y0.y)} → ${Math.round(t2.y)})`
    );
    ok(t2.lgv === 'en' && t2.grid, `${nom} : choix retenu dans la couche perso, grille commune`);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${CAP}/${nom}-anglais.png` });
    // la pastille elle-même : retour au français, puis de nouveau l'anglais
    await page.click('#songc .lgb');
    await page.waitForTimeout(300);
    ok(
      (await page.evaluate(() => document.querySelector('#songc .lgb .on').textContent)) === 'FR',
      `${nom} : la pastille rebascule en français`
    );
    await page.click('#songc .lgb');
    await page.waitForTimeout(300);
    // rechargement : toujours en anglais
    await page.reload();
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs && S.songs.has('lgtest'));
    await page.waitForTimeout(400);
    ok(
      (await page.evaluate(() => lgSide(S.songs.get('lgtest')))) === 'b',
      `${nom} : anglais retenu au rechargement`
    );
    // ---- recherche ----
    await page.evaluate(() => {
      S.q = 'footprint';
      show('search');
    });
    await page.waitForTimeout(400);
    const sr = await page.evaluate(() =>
      [...document.querySelectorAll('#spk .res li')].map(li => li.textContent)
    );
    ok(
      sr.length === 1 && sr[0].includes('Let It Go') && sr[0].includes('EN'),
      `${nom} : trouvée par les paroles anglaises ` + JSON.stringify(sr)
    );
    await page.evaluate(() => {
      S.q = 'liberee';
      show('search');
    });
    await page.waitForTimeout(300);
    ok(
      (await page.evaluate(() => document.querySelectorAll('#spk .res li').length)) === 1,
      `${nom} : trouvée par le titre français`
    );
    await page.evaluate(() => {
      S.q = '';
      sfSearch().lng = 1;
      show('search');
    });
    await page.waitForTimeout(300);
    const fl = await page.evaluate(() =>
      [...document.querySelectorAll('#spk .res li .t1')].map(e => e.firstChild.textContent.trim())
    );
    ok(fl.length === 1 && fl[0] === 'Let It Go', `${nom} : filtre Deux langues ` + JSON.stringify(fl));
    ok(
      await page.evaluate(() => !!document.querySelector('#spk .bdg.lg')),
      `${nom} : pastille FR·EN dans la recherche`
    );
    await page.screenshot({ path: `${CAP}/${nom}-recherche.png` });
    await page.evaluate(() => {
      sfSearch().lng = 0;
      show('search');
    });
    // ---- réglage Langue préférée ----
    await page.evaluate(() => {
      delete S.songs.get('lgtest').lgv;
      S.moreSec = 'appar';
      show('mset');
    });
    await page.waitForTimeout(300);
    ok(
      await page.isVisible('[data-a=pref][data-k=lgPref][data-v=en]'),
      `${nom} : réglage Langue préférée dans Apparence`
    );
    await page.click('[data-a=pref][data-k=lgPref][data-v=en]');
    ok(
      (await page.evaluate(() => S.prefs.lgPref + ':' + lgSide(S.songs.get('lgtest')))) === 'en:b',
      `${nom} : langue préférée appliquée`
    );
    await page.click('[data-a=pref][data-k=lgPref][data-v=""]');
    ok((await page.evaluate(() => lgSide(S.songs.get('lgtest')))) === 'a', `${nom} : Principale`);
    await ctx.close();
  }
  await b.close();
  console.log(bad ? `${bad} échec(s)` : 'tout est bon');
  process.exit(bad ? 1 : 0);
})();
