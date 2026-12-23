/* OC1 (5.65) : accords facultatifs, écrits entre parenthèses « (G) » ou entre crochets « [ C ] » dans les grilles
   copiées (accord seul sur sa ligne, en tête de ligne, en fin de ligne, groupe « (C G) », dans une grille de mesures). Gardés sous
   la forme « (G) » : import, ChordPro aller-retour, transposition, diagrammes sans doublon, rendu plus discret,
   choix « (Facultatif) » dans l'éditeur (accord au-dessus des paroles et case de grille).
   Servir le dépôt sur 8765 puis `node tests/oc1-accords-facultatifs.js`. Texte inventé, même mise en page qu'une
   grille d'Ultimate Guitar : aucune parole protégée dans le dépôt. */
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/oc1';
fs.mkdirSync(CAP, { recursive: true });
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK  ' : 'FAIL') + ' ' + m);
  if (!c) bad++;
};
const TXT = `Lantern Road - Nobody Real

[Intro]
         C Cdim7 C
(spoken) Hey! no time to wait
D7 G Am7 Bbdim
Walking down the lane [and
G/B
I'm …]

[Chorus]
  [ G/B ] C6 B7 A7
And I'm nearly home
           D7 G7sus4 [ C ]
'cause I'm nearly home
Am (G) F
Little song of mine
  [G]   C
Hello world again
Dm ( Em F ) G
Sing it once again
   | D7 | G7sus4 | [ C ] |
I'm aaaal-most there!

[Interlude]
| C C/Bb | F/A (Fm/Ab) |
| ( C | G ) | Am |

[C]
F G
Last line here
`;
const VP = { telephone: [412, 915], tablette: [820, 1180], ordinateur: [1280, 800] };
(async () => {
  const b = await chromium.launch();
  for (const [nom, [w, h]] of Object.entries(VP)) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: nom !== 'ordinateur' }),
      page = await ctx.newPage();
    page.on('pageerror', e => ok(false, nom + ' erreur ' + e.message));
    await page.goto(BASE + 'index.html');
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs && typeof optToks === 'function');
    await page.waitForTimeout(300);
    if (nom === 'ordinateur') {
      const r = await page.evaluate(TXT => {
        const r = parseAny(TXT),
          L = r.parts.map(p => p.lines.map(l => (l.k === 'bars' ? 'B ' + l.cells.map(c => c.c).join(' ') : l.text.trim() + ' = ' + l.ch.map(c => c.p + ':' + c.c).join(' '))));
        const s = normalizeSong(buildSong(r));
        const back = parseAny(toChordPro(s));
        const flat = x => x.parts.flatMap(p => p.lines.flatMap(l => (l.k === 'bars' ? l.cells : l.ch).map(c => c.c)));
        return {
          names: r.parts.map(p => p.name),
          L,
          all: allChords(s),
          rt: flat(back).join(' ') === flat(r).join(' '),
          tr: [showChord0('(G/B)', { shift: 2 }), showChord0('(Fm/Ab)', { shift: -1, fl: true })],
          keep: [optMark(['C(add9)', 'Am7(b5)', '(C(add9))', '(N.C.)']).join(' '), optBr('[Verse]'), optBr('[A]'), optBr('[and I’m …]')]
        };
      }, TXT);
      const [intro, ch, inter] = r.L;
      ok(intro[1] === 'Walking down the lane [and = 0:D7 3:G 5:Am7 9:Bbdim' && intro[2] === 'I’m …] = 0:G/B'.replace('’', "'"), 'paroles avec crochets « [and » et « …] » : gardées telles quelles');
      ok(intro[0].endsWith('= 9:C 11:Cdim7 17:C'), 'ligne d\'accords avec « (spoken) » dans les paroles : accords normaux');
      ok(ch[0] === "And I'm nearly home = 2:(G/B) 10:C6 13:B7 16:A7", '« [ G/B ] » en tête de ligne : (G/B) au même endroit (' + ch[0] + ')');
      ok(ch[1] === "'cause I'm nearly home = 11:D7 14:G7sus4 21:(C)", '« [ C ] » en fin de ligne : (C) (' + ch[1] + ')');
      ok(ch[2] === 'Little song of mine = 0:Am 3:(G) 7:F', '« (G) » entre parenthèses');
      ok(ch[3] === 'Hello world again = 2:(G) 8:C', '« [G] » suivi d\'un accord : ligne d\'accords, pas une partie');
      ok(ch[4] === 'Sing it once again = 0:Dm 3:(Em) 8:(F) 12:G', 'groupe « ( Em F ) » : chaque accord facultatif (' + ch[4] + ')');
      ok(ch[5] === 'B D7 G7sus4 (C)' && ch[6].startsWith("I'm aaaal-most there!"), 'grille « | D7 | G7sus4 | [ C ] | » : (C) dans la grille');
      ok(inter[0] === 'B C C/Bb F/A (Fm/Ab)' && inter[1] === 'B (C) (G) Am', 'grilles : « (Fm/Ab) » et groupe « ( C | G ) » à cheval sur deux mesures (' + inter.join(' / ') + ')');
      ok(r.names.join('|') === 'Intro|Refrain|Interlude' && inter[2] === 'B (C)' && inter[3] === 'Last line here = 0:F 2:G', '« [C] » seul sur sa ligne : accord facultatif, pas une partie (' + inter.slice(2).join(' / ') + ')');
      ok(r.all.includes('G') && !r.all.some(c => /[()]/.test(c)) && r.all.filter(c => c === 'C').length === 1, 'liste des accords (diagrammes, analyse) : sans parenthèses ni doublon');
      ok(r.rt, 'format texte (ChordPro) : aller-retour sans perte');
      ok(r.tr[0] === '(A/C#)' && r.tr[1] === '(Em/G)', 'transposition des accords facultatifs (' + r.tr.join(' ') + ')');
      ok(r.keep[0] === 'C(add9) Am7(b5) (C(add9)) (N.C.)' && r.keep[1] === '[Verse]' && r.keep[2] === '(A)' && r.keep[3] === '[and I’m …]', 'C(add9), Am7(b5), en-têtes et paroles entre crochets inchangés, « [A] » lu (A)');
    }
    // ---- rendu dans la chanson ----
    await page.evaluate(TXT => {
      const s = normalizeSong(buildSong(parseAny(TXT)));
      s.id = 'oc1';
      E = null;
      return saveSong(s).then(() => openSong('oc1'));
    }, TXT);
    await page.waitForTimeout(400);
    const v = await page.evaluate(() => {
      const op = [...document.querySelectorAll('#v-song .u > b.op, #v-song .sg b.op')];
      const one = op[0],
        plain = document.querySelector('#v-song .u > b[data-c]:not(.op)');
      return {
        n: op.length,
        txt: op.map(x => x.textContent),
        dim: one && plain ? +getComputedStyle(one).opacity < +getComputedStyle(plain).opacity : false
      };
    });
    ok(v.n >= 9 && v.txt.includes('(G/B)') && v.txt.includes('(Fm/Ab)') && v.dim, nom + ' : accords facultatifs affichés entre parenthèses, plus discrets (' + v.n + ')');
    await page.evaluate(() => document.querySelector('#v-song .u > b.op')?.scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: `${CAP}/${nom}-chanson.png` });
    // ---- éditeur : « (Facultatif) » dans le choix d'accord ----
    await page.evaluate(() => openEditor(cur(), false));
    await page.waitForTimeout(300);
    const pk = await page.evaluate(() => {
      const ln = E.draft.parts[1].lines[2]; // « Little song of mine » : Am (G) F
      pickerOpen(1, 2, ln.ch[1].p, 1);
      const on1 = E.pk.opt,
        btn = document.querySelector('[data-a=pkopt]');
      return { on1, btn: !!btn, pressed: btn && btn.getAttribute('aria-pressed') };
    });
    ok(pk.on1 && pk.btn && pk.pressed === 'true', nom + ' : accord (G) ouvert, « (Facultatif) » coché');
    await page.click('[data-a=pkopt]');
    await page.click('[data-a=pkroot][data-r=A]');
    await page.click('[data-a=pkopt]');
    await page.screenshot({ path: `${CAP}/${nom}-choix-accord.png` });
    await page.click('[data-a=pkok]');
    await page.waitForTimeout(200);
    const after = await page.evaluate(() => E.draft.parts[1].lines[2].ch.map(c => c.c).join(' '));
    ok(after === 'Am (A) F', nom + ' : décoché, autre note, recoché : (A) posé (' + after + ')');
    const cell = await page.evaluate(() => {
      const pi = E.draft.parts.findIndex(p => p.name === 'Interlude');
      cellModal(pi, 0, 3);
      const o = S.cel.opt;
      A.cellopt();
      const v1 = S.cel.val;
      A.cellok();
      return { o, v1, c: E.draft.parts[pi].lines[0].cells[3].c };
    });
    ok(cell.o && cell.v1 === 'Fm/Ab' && cell.c === 'Fm/Ab', nom + ' : case de grille (Fm/Ab) décochée : Fm/Ab');
    await ctx.close();
  }
  await b.close();
  console.log(bad ? bad + ' échec(s)' : 'Tout est bon');
  process.exit(bad ? 1 : 0);
})();
