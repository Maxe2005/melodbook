/* PV1 (5.21) : Plus › Apparence › Pastilles de la recherche. Servir le dépôt sur 8765 puis `node tests/pv1-pastilles.js`.
   Trois tailles : la page (une ligne par pastille, interrupteur), le masquage dans la recherche (ce qui est réellement
   à l'écran), les résultats inchangés, le retour (bouton de l'app et retour de l'appareil) vers Apparence ou la Recherche,
   le réglage retenu au rechargement. Captures dans CAP (/tmp/pv1). */
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/pv1';
fs.mkdirSync(CAP, { recursive: true });
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK  ' : 'FAIL') + ' ' + m);
  if (!c) bad++;
};
const VP = { telephone: [390, 844], tablette: [1024, 768], ordinateur: [1440, 900] };
(async () => {
  const b = await chromium.launch();
  for (const [nom, [w, h]] of Object.entries(VP)) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: nom !== 'ordinateur' }),
      page = await ctx.newPage();
    page.on('pageerror', e => ok(false, nom + ' erreur ' + e.message));
    const view = () => page.evaluate(() => S.view + ':' + (S.moreSec || ''));
    const vis = async sel => page.evaluate(s => [...document.querySelectorAll(s)].filter(e => e.offsetParent).length, sel);
    await page.goto(BASE + 'index.html');
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs);
    await page.waitForTimeout(500);
    await page.evaluate(() => {
      const mk = (id, o) => normalizeSong(Object.assign({ id, title: id, artist: 'Brassens', parts: [{ kind: 'lines', type: 'couplet', lines: [{ k: 'l', text: 'bonjour la lune', ch: [] }] }] }, o));
      for (const s of [
        mk('Pleine', { key: 'Am', yt: 'dQw4w9WgXcQ', srcType: 'ug' }),
        mk('Vide', { parts: [] }),
        mk('Accords', { parts: [{ kind: 'lines', type: 'couplet', lines: [{ k: 'l', text: '', ch: [{ p: 0, c: 'Am' }] }] }] })
      ])
        S.songs.set(s.id, s);
      S.q = '';
      show('search');
    });
    await page.waitForTimeout(400);
    ok((await vis('#spk .tag.tx')) === 1 && (await vis('#spk .tag.ac')) === 1, `${nom} : « texte seul » et « accords seuls » chacun sur une ligne`);
    ok((await page.evaluate(() => songKind(S.songs.get('Vide')))) === '', `${nom} : chanson vide ni l'un ni l'autre`);
    await page.evaluate(() => { sfSearch().txt = 1; show('search'); });
    await page.waitForTimeout(300);
    ok((await page.evaluate(() => [...document.querySelectorAll('#spk .res li .t1')].map(e => e.firstChild.textContent.trim()).join())) === 'Pleine', `${nom} : filtre Texte seul`);
    await page.evaluate(() => { const f = sfSearch(); f.txt = 0; f.acc = 1; show('search'); });
    await page.waitForTimeout(300);
    ok((await page.evaluate(() => [...document.querySelectorAll('#spk .res li .t1')].map(e => e.firstChild.textContent.trim()).join())) === 'Accords', `${nom} : filtre Accords seuls`);
    await page.evaluate(() => { sfSearch().acc = 0; show('search'); });
    await page.waitForTimeout(300);
    const n0 = await page.evaluate(() => document.querySelectorAll('#spk .res li').length);
    ok((await vis('#spk .bdg')) >= 3, `${nom} : toutes les pastilles à droite par défaut`);
    ok((await vis('#spk .tag.gc')) >= 1, `${nom} : « grille à compléter » par défaut`);
    await page.screenshot({ path: `${CAP}/${nom}-recherche-avant.png` });
    // depuis Apparence
    await page.evaluate(() => { S.moreSec = 'appar'; show('mset'); });
    await page.waitForTimeout(200);
    await page.click('[data-a=pastopen]');
    await page.waitForTimeout(300);
    ok((await view()) === 'mset:pastilles', `${nom} : la page s'ouvre (${await view()})`);
    ok((await vis('.prow.past')) === 12, `${nom} : 12 lignes, une par pastille`);
    ok((await page.textContent('#v-mset .btn.back')).trim() === 'Apparence', `${nom} : bouton retour « Apparence »`);
    await page.screenshot({ path: `${CAP}/${nom}-page.png`, fullPage: true });
    for (const k of ['vid', 'ton', 'ver', 'src', 'gri']) await page.click(`[data-a=pastsw][data-k=${k}]`);
    ok((await page.evaluate(() => S.prefs.pastOff)) === 'vid,ton,ver,src,gri', `${nom} : réglage ${await page.evaluate(() => S.prefs.pastOff)}`);
    ok((await vis('.sw.on')) === 7, `${nom} : 7 interrupteurs restent actifs à l'écran`);
    await page.screenshot({ path: `${CAP}/${nom}-page-masquees.png` });
    // bouton de l'app
    await page.click('#v-mset .btn.back');
    await page.waitForTimeout(300);
    ok((await view()) === 'mset:appar', `${nom} : bouton retour → Apparence (${await view()})`);
    ok((await page.textContent('#v-mset')).includes('7 sur 12') || (await page.textContent('#v-mset')).includes('affichées'), `${nom} : résumé dans Apparence`);
    // retour de l'appareil
    await page.click('[data-a=pastopen]');
    await page.waitForTimeout(250);
    await page.goBack();
    await page.waitForTimeout(300);
    ok((await view()) === 'mset:appar' && (await vis('#v-mset h1')) && (await page.textContent('#v-mset h1')).trim() === 'Apparence', `${nom} : retour de l'appareil → page Apparence à l'écran`);
    // recherche
    await page.evaluate(() => show('search'));
    await page.waitForTimeout(400);
    ok((await vis('#spk .bdg')) === 0, `${nom} : plus aucune pastille à droite à l'écran`);
    ok((await vis('#spk .tag.gc')) === 0, `${nom} : « grille à compléter » masquée`);
    ok((await page.evaluate(() => document.querySelectorAll('#spk .res li').length)) === n0, `${nom} : mêmes résultats (${n0})`);
    await page.screenshot({ path: `${CAP}/${nom}-recherche-apres.png` });
    // rechargement
    await page.reload();
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs && S.songs.size >= 0);
    await page.waitForTimeout(500);
    ok((await page.evaluate(() => S.prefs.pastOff)) === 'vid,ton,ver,src,gri', `${nom} : réglage retenu après rechargement`);
    // depuis le menu ⋯ de la recherche
    await page.evaluate(() => show('search'));
    await page.waitForTimeout(300);
    await page.click('#shmore');
    await page.waitForTimeout(250);
    await page.click('#modal [data-a=pastopen]');
    await page.waitForTimeout(300);
    ok((await view()) === 'mset:pastilles' && (await page.evaluate(() => document.querySelector('#modal').hidden)), `${nom} : menu ⋯ ouvre la page, menu fermé`);
    ok((await page.textContent('#v-mset .btn.back')).trim() === 'Recherche', `${nom} : bouton retour « Recherche »`);
    await page.click('#v-mset .btn.back');
    await page.waitForTimeout(300);
    ok((await view()) === 'search:' || (await view()).startsWith('search'), `${nom} : retour → Recherche (${await view()})`);
    ok((await vis('#spk')) > 0, `${nom} : la Recherche est à l'écran`);
    // tout réafficher
    await page.evaluate(() => { S.moreSec = 'appar'; show('mset'); });
    await page.click('[data-a=pastopen]');
    for (const k of ['vid', 'ton', 'ver', 'src', 'gri']) await page.click(`[data-a=pastsw][data-k=${k}]`);
    ok((await page.evaluate(() => S.prefs.pastOff)) === undefined, `${nom} : tout réaffiché, réglage retiré`);
    await ctx.close();
  }
  await b.close();
  console.log(bad ? bad + ' échec(s)' : 'tout est bon');
  process.exit(bad ? 1 : 0);
})();
