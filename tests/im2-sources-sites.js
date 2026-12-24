/* IM2 (5.74) : sources Chordie et La Boîte à chansons reconnues à leur adresse. Servir le dépôt sur 8765. */
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  await p.goto('http://localhost:8765/');
  await p.waitForFunction(() => typeof srcTypeOf === 'function');
  const r = await p.evaluate(() => ({
    ch: srcTypeOf({ src: 'https://www.chordie.com/song.php/songartist/X/Y/index.html' }),
    bac: srcTypeOf({ src: 'https://www.boiteachansons.net/Artistes/X/y.php' }),
    ug: srcTypeOf({ src: 'https://tabs.ultimate-guitar.com/tab/x/y-chords-1' }),
    ext: srcTypeOf({ src: 'https://example.com/chordie.com' }),
    bad: srcTypeOf({ src: 'https://evilboiteachansons.net/' }),
    pr: parseAny('Titre - Art\nhttps://www.chordie.com/song.php/a/b\n[C]la').meta.src
  }));
  let bad = 0;
  const ok = (c, m) => (console.log((c ? 'OK  ' : 'FAIL') + ' ' + m), c || bad++);
  ok(r.ch === 'ch', 'Chordie reconnu'); ok(r.bac === 'bac', 'Boîte à chansons reconnue');
  ok(r.ug === 'ug', 'UG inchangé'); ok(r.ext === 'ext', 'autre site = ext'); ok(r.bad === 'ext', 'faux domaine refusé');
  ok(/chordie/.test(r.pr || ''), 'lien collé dans le texte pris comme source');
  await b.close(); console.log(bad ? 'ÉCHECS' : 'tout passe'); process.exit(bad ? 1 : 0);
})();
