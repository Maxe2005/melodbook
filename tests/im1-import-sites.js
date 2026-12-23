/* IM1 (5.47) : import de grilles copiées sur La Boîte à chansons et Chordie, et sous-pages du guide « Premiers pas »
   (Ultimate Guitar, La Boîte à chansons, Chordie). Servir le dépôt sur 8765 puis `node tests/im1-import-sites.js`.
   Les textes sont inventés, dans la forme de ce que ces sites donnent (accords au-dessus des paroles, ChordPro) :
   aucune parole protégée dans le dépôt. */
const fs = require('fs');
const { chromium, devices } = require('playwright');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/im1';
fs.mkdirSync(CAP, { recursive: true });
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK  ' : 'FAIL') + ' ' + m);
  if (!c) bad++;
};
const BAC = `Le Phare du Matin - Anaïs Delva
Capo 2

Intro : Am F C G

Couplet 1 :
Am                F
Je marche sur la plage au lever du jour
C                    G
Les vagues me murmurent un refrain d'amour

Refrain :
F        C
Oh, phare du matin (bis)
G              Am
Guide-moi vers demain
`;
const BAC2 = `Le Phare du Matin
Anaïs Delva

Couplet 1 :
Am                F
Je marche sur la plage au lever du jour
`;
const CHO_C = `{title: Morning Lighthouse}
{artist: Anaïs Delva}
{capo: 2}

{c: Verse 1}
[Am]I walk along the [F]shore at dawn

{soc}
{c: Chorus}
[F]Oh lighthouse of the [C]morning
{eoc}
`;
const CHO_PLAIN = `Morning Lighthouse
Anaïs Delva

Verse 1
Am            F
I walk along the shore at dawn

Chorus
F               C
Oh lighthouse of the morning
`;
const CHO_BRACKETS = `Morning Lighthouse
Anaïs Delva

Verse 1:
[Am]I walk along the [F]shore at dawn

Chorus:
[F]Oh lighthouse of the [C]morning
`;
// vraie forme de la « ChordPro source » de Chordie : {t:} {st:}, notes en {comment:}, accords seuls « [C#m]____ »
const CHO_REAL = `{t:Invented Song}
{st:Some Artist}

{comment: ----PLEASE NOTE----}

[D]Invented words go [G]here and [D]there

[C#m]____  [G]____  [C#m]____  [A]
`;
// « Version TXT » de La Boîte à chansons : même mise en page que le vrai fichier, texte inventé
const BAC_TXT = ` ---------------------------------------------------------------------------------
 La Boîte à chansons - https://www.boiteachansons.net
 ---------------------------------------------------------------------------------
 Titres :   Le Petit Phare
 Artistes : Folklore
 Paroles : Anne Exemple
 Musique : Louis Modèle
 --------------------------------------------------------------------------------- 

             C                          Am 
 C'est le petit phare de la mer; la brume étend son manteau gris 
             F                            C 
 Et les yeux levés vers la nuit, les marins guettent sans un bruit 
  F                     C      G4          G7       C4   C 
 Avant de lever les voiles font une dernière étoile: 


    C     Dm7  C            C          F  C 
" Petit phare  doré, quand tu éclaires le quai 
   Am     F             C               Am7  D7           Dm7  G7 
 Avec tes lueurs par milliers, guide-moi vers mon foyer! 
      C     Dm7   C       C           F     C 
 Mais avant de partir, il faudra bien revenir, 



 F                               C    Am7             D7        G  B♭7 
 Il me tarde tant que le jour se lève pour voir si tu m'as attendu 
 E♭                Cm          Fm7     B♭7  E♭        Fm7        G4  G7 
 Toutes les belles lumières que je vois en rêve  et que j'ai voulues 



   C     Dm7  C         C             F  C 
 Petit phare  doré, quand tu éclaires le quai 
  Am      F             C               F   Fm6          C 
 Avec tes lueurs par milliers, guide-moi vers mon foyer!" 
 F     Fm6  C 
 Petit phare doré!"

 __________________________________________________________________________________
 Variante pour le Refrain:

   C     Dm7  C  C/B           Am            Em 
"Petit phare  doré,      quand tu éclaires le quai 
 E7  Am      F             Em              Am7  D7           Dm7  G7 
 A -  vec tes lueurs par milliers, guide-moi vers mon foyer! 


 Autre orchestration possible:

    C     F     C   F           C     F       C 
" Petit phare  doré,    quand tu éclaires le quai 
 C7  F                     C               D7               G4  G7 
    Avec tes lueurs par milliers, guide-moi vers mon foyer! 






 --------------------------------------------------------------------------------- 
 Dernière modification : 2010-01-26
 Version : 1.1
`;
// une simple strophe de paroles ne doit jamais devenir « titre + artiste »
const LYR = `Je marche sur la plage
Au lever du jour

Les vagues me murmurent
Un refrain d'amour
`;
const SZ = { telephone: { ...devices['Pixel 7'] }, ordinateur: { viewport: { width: 1280, height: 800 } } };
(async () => {
  const b = await chromium.launch();
  for (const [nom, opt] of Object.entries(SZ)) {
    const ctx = await b.newContext(opt),
      page = await ctx.newPage();
    page.on('pageerror', e => ok(false, nom + ' erreur ' + e.message));
    await page.goto(BASE + 'index.html');
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs);
    await page.waitForTimeout(500);
    const parse = raw =>
      page.evaluate(raw => {
        const r = parseAny(raw);
        return {
          t: r.meta.title,
          a: r.meta.artist,
          capo: r.meta.capo,
          parts: r.parts.map(p => ({ n: p.name, ty: p.type, lines: p.lines.map(l => ({ k: l.k, t: l.text.trim(), ch: l.ch.map(c => c.c).join(' '), rep: l.rep || 0 })) }))
        };
      }, raw);
    if (nom === 'ordinateur') {
      let r = await parse(BAC);
      ok(r.t === 'Le Phare du Matin' && r.a === 'Anaïs Delva' && r.capo === 2, 'BAC : titre, artiste, capo');
      ok(r.parts.map(p => p.n).join('|') === 'Intro|Couplet 1|Refrain', 'BAC : « Intro : Am F C G » devient la partie Intro (' + r.parts.map(p => p.n).join('|') + ')');
      ok(r.parts[0].lines.length === 1 && r.parts[0].lines[0].k === 'bars', 'BAC : l\'intro est une ligne de mesures');
      ok(r.parts[1].lines[0].ch === 'Am F' && r.parts[2].lines[0].rep === 2 && r.parts[2].lines[0].t === 'Oh, phare du matin', 'BAC : accords alignés, « (bis) » devient ×2');
      r = await parse(BAC2);
      ok(r.t === 'Le Phare du Matin' && r.a === 'Anaïs Delva' && r.parts.length === 1, 'BAC : titre et artiste sur deux lignes');
      r = await parse(CHO_C);
      ok(r.parts.map(p => p.n + '/' + p.ty).join('|') === 'Couplet 1/couplet|Refrain/refrain', 'Chordie : {c: Verse 1} et {soc}{c: Chorus} font deux parties (' + r.parts.map(p => p.n + '/' + p.ty).join('|') + ')');
      ok(r.t === 'Morning Lighthouse' && r.capo === 2 && r.parts[1].lines[0].ch === 'F C', 'Chordie : titre, capo, accords entre crochets');
      for (const [nm, raw] of [['sans accolades, accords au-dessus', CHO_PLAIN], ['accords entre crochets', CHO_BRACKETS]]) {
        r = await parse(raw);
        ok(r.t === 'Morning Lighthouse' && r.a === 'Anaïs Delva' && r.parts.length === 2 && r.parts[0].ty === 'couplet' && r.parts[1].ty === 'refrain' && r.parts[1].lines[0].ch === 'F C', 'Chordie (' + nm + ') : titre, artiste, parties, accords');
      }
      r = await parse(CHO_REAL);
      ok(r.t === 'Invented Song' && r.a === 'Some Artist' && r.parts[0].lines.some(l => l.t === 'Invented words go here and there' && l.ch === 'D G D'), 'Chordie (ChordPro source réel) : {t:}, {st:}, paroles et accords');
      ok(r.parts[0].lines.some(l => l.k === 'bars') && !r.parts[0].lines.some(l => /_/.test(l.t)), 'Chordie : « [C#m]____ » devient une ligne de mesures, sans soulignés');
      r = await parse(BAC_TXT);
      ok(r.t === 'Le Petit Phare' && r.a === 'Folklore', 'BAC Version TXT : titre et artiste de l\'en-tête (' + r.t + ' / ' + r.a + ')');
      const nm = r.parts.map(p => p.n).join('|');
      ok(nm === 'Partie 1|Partie 2|Partie 3|Partie 4|Variante pour le Refrain|Autre orchestration possible', 'BAC Version TXT : strophes séparées par des lignes vides, sections après les soulignés (' + nm + ')');
      const all = r.parts.flatMap(p => p.lines);
      ok(!all.some(l => /Derni|Version :|Boîte à chansons|-----|____/.test(l.t)), 'BAC Version TXT : cadre, pied de page et soulignés retirés');
      ok(all.some(l => /B♭7/.test(l.ch) && /E♭/.test(l.ch) === false) && all.some(l => /E♭ Cm Fm7/.test(l.ch)) && all.some(l => /G4/.test(l.ch)) && all.some(l => /C\/B/.test(l.ch)), 'BAC Version TXT : B♭7, E♭, G4, C4 et la basse C/B sont des accords');
      ok(r.parts[0].lines[0].ch === 'C Am' && r.parts[0].lines[1].ch === 'F C', 'BAC Version TXT : accords au-dessus des bonnes paroles');
      r = await parse(LYR);
      ok(!r.t && !r.a, 'paroles seules : pas de titre pris dans la première strophe');
    }
    // recherche : carte et menu ⋯ avec Chordie (recherche directe) et La Boîte à chansons (recherche copiée, site ouvert)
    await page.evaluate(() => {
      S.q = 'Le Phare';
      window.__op = [];
      window.open = u => window.__op.push(u);
      try {
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: t => ((window.__clip = t), Promise.resolve()) }, configurable: true });
      } catch (e) {}
    });
    const card = await page.evaluate(() => ugCardHTML(S.q));
    ok(/chordie\.com\/search\/\?query=Le%20Phare/.test(card) && /data-bac/.test(card), nom + ' : la carte propose Chordie (recherche directe) et La Boîte à chansons');
    await page.evaluate(() => { A.shchordie(); });
    await page.evaluate(() => { bacOpen(); });
    await page.waitForTimeout(200);
    const o = await page.evaluate(() => ({ op: window.__op, clip: window.__clip }));
    ok(o.op[0] === 'https://www.chordie.com/search/?query=Le%20Phare', nom + ' : Chordie s\'ouvre sur la recherche (' + o.op[0] + ')');
    ok(o.op[1] === 'https://www.boiteachansons.net/' && o.clip === 'Le Phare', nom + ' : La Boîte à chansons copie la recherche et ouvre le site');
    // guide : les trois pages sont des sous-pages de Premiers pas, hors de la liste, atteintes par des liens
    await page.evaluate(() => aideGo('premiers-pas'));
    await page.waitForTimeout(300);
    const links = await page.$$eval('.aid a[href^="#aide/import-"]', l => l.map(x => x.getAttribute('href')));
    ok(links.length === 3 && ['#aide/import-ug', '#aide/import-bac', '#aide/import-chordie'].every(x => links.includes(x)), nom + ' : Premiers pas renvoie aux trois sites (' + links.join(' ') + ')');
    await page.screenshot({ path: `${CAP}/${nom}-premiers-pas.png` });
    for (const id of ['import-ug', 'import-bac', 'import-chordie']) {
      await page.evaluate(i => aideGo(i), id);
      await page.waitForTimeout(250);
      const h = await page.$eval('h1.aidh', e => e.textContent);
      const back = await page.$$eval('.aid a[href="#aide/premiers-pas"]', l => l.length);
      ok(/Importer depuis/.test(h) && back >= 1, `${nom} : page ${id} (« ${h} ») avec retour vers Premiers pas`);
      if (id !== 'import-ug' || nom === 'telephone') await page.screenshot({ path: `${CAP}/${nom}-${id}.png` });
    }
    await page.evaluate(() => aideGo(''));
    await page.waitForTimeout(250);
    const rows = await page.$$eval('.aidlist .prow b', l => l.map(x => x.textContent));
    ok(!rows.some(x => /Importer depuis/.test(x)) && rows.includes('Premiers pas'), nom + ' : les sous-pages ne sont pas dans la liste des chapitres');
    await page.evaluate(() => { S.aide.q = 'chordie'; rAide(); });
    const found = await page.$$eval('#aidres .prow b', l => l.map(x => x.textContent));
    ok(found.some(x => /Chordie/.test(x)), nom + ' : la recherche du guide trouve la page Chordie');
    await ctx.close();
  }
  await b.close();
  console.log(bad ? bad + ' échec(s)' : 'tout passe');
  process.exit(bad ? 1 : 0);
})();
