/* PJ1 (5.75) : journal de jeu et idées de chansons à jouer. Servir le dépôt sur 8765 puis `node tests/pj1-idees-jouer.js`.
   Journal (plSan, plMerge sans perte entre appareils, couche perso de la famille, normalizeSong, envoi en ligne),
   partie comptée après une minute ou au défilement (une fois par ouverture), tris Préférées / Oubliées / Jamais
   jouées / Aléatoire (stable, Remélanger, jouées cette semaine en fin), pastilles « Ce que je joue », Une au hasard.
   Trois tailles, captures dans CAP (/tmp/pj1). */
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/pj1';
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
    await page.goto(BASE + 'index.html');
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs && typeof plSan === 'function');
    await page.waitForTimeout(500);
    await page.evaluate(() => (window.byT = t => [...S.songs.values()].find(s => s.title === t)));
    const titles = () => page.evaluate(() => [...document.querySelectorAll('#spk .spres .t1')].map(e => e.firstChild.textContent));
    await page.evaluate(() => {
      const D = 86400000,
        now = Date.now(),
        day = t => Math.floor(t / D);
      const mk = (title, artist, o) => normalizeSong(Object.assign({ id: 'pj' + title.normalize('NFD').replace(/[^A-Za-z]/g, ''), title, artist, parts: [{ kind: 'lines', type: 'couplet', lines: [{ k: 'l', text: 'la la', ch: [{ p: 0, c: 'Am' }] }] }] }, o));
      const pl = (n, ago, more = []) => ({ ab12cd: { n, t: now - ago * D, d: [day(now - ago * D), ...more.map(a => day(now - a * D))] } });
      for (const s of [
        mk('Amsterdam', 'Brel', { pl: pl(9, 1, [3, 5, 8, 10, 12]) }),
        mk('Bruxelles', 'Brel', { pl: pl(2, 200, [210]) }),
        mk('Couleur café', 'Gainsbourg', {}),
        mk('Dis quand reviendras-tu', 'Barbara', { fav: true }),
        mk('Emmenez-moi', 'Aznavour', { pl: pl(4, 90, [95, 100, 120]) }),
        mk('Fais comme l’oiseau', 'Fugain', { pl: pl(1, 3) }),
        mk('La Javanaise', 'Gainsbourg', { opened: now - 300 * D }), // ouverte avant la 5.75
        mk('Le Sud', 'Nino Ferrer', {})
      ]) {
        S.songs.set(s.id, s);
        persoTake(s);
      }
      S.q = '';
      S.prefs.sort = 'title';
      S.prefs.sf = {};
      show('search');
    });
    await page.waitForTimeout(300);
    // modèle
    const m = await page.evaluate(() => {
      const a = { x1: { n: 3, t: 100, d: [5, 4] } },
        b2 = { x1: { n: 2, t: 90, d: [4] }, y2: { n: 1, t: 95, d: [4] } },
        mg = plMerge(a, b2),
        s = byT('Amsterdam'),
        n = normalizeSong(JSON.parse(JSON.stringify(s)));
      return {
        mg,
        mg2: JSON.stringify(plMerge(b2, a)) === JSON.stringify(mg),
        bad: plSan({ 'Z!': { n: 1, t: 1 }, ok: { n: 0, t: 5 } }),
        norm: !!(n.pl && n.pl.ab12cd.n === 9),
        up: !!clPersoOf(persoOf(famOf(byT('Amsterdam').id)) || {}).pl,
        st: plStats(byT('La Javanaise')).n,
        never: plNever(byT('Le Sud')),
        forgot: plForgot(byT('Bruxelles')) && !plForgot(byT('Amsterdam')),
        pref: plPref(byT('Amsterdam')) && plPref(byT('Dis quand reviendras-tu')) && !plPref(byT('Bruxelles'))
      };
    });
    ok(m.mg.x1.n === 3 && m.mg.y2.n === 1 && m.mg2, `${nom} : deux journaux réunis sans perte, dans les deux sens`);
    ok(m.bad === null, `${nom} : journal invalide écarté`);
    ok(m.norm && m.up, `${nom} : journal gardé par normalizeSong et envoyé avec la couche perso`);
    ok(m.st === 1, `${nom} : chanson ouverte avant la 5.75 comptée une fois`);
    ok(m.never && m.forgot && m.pref, `${nom} : Préférées, Oubliées, Jamais jouées`);
    // union dans la famille : un journal reçu plus ancien n'efface rien
    const un = await page.evaluate(async () => {
      const s = byT('Amsterdam'),
        x = clone(s);
      x.pl = { zz99: { n: 1, t: Date.now(), d: [1] } };
      persoTake(x);
      const p = persoOf(famOf(byT('Amsterdam').id)).pl;
      return [p.ab12cd && p.ab12cd.n, p.zz99 && p.zz99.n, byT('Amsterdam').pl.zz99 ? 1 : 0];
    });
    ok(un[0] === 9 && un[1] === 1 && un[2] === 1, `${nom} : journal d'un autre appareil ajouté, le mien gardé`);
    // tris
    ok((await titles())[0] === 'Amsterdam', `${nom} : A → Z par défaut`);
    ok((await page.locator('#spk .spsb').count()) === 1, `${nom} : bouton Trier à côté de Filtres`);
    if (nom === 'telephone') await page.screenshot({ path: CAP + '/telephone-recherche.png' });
    await page.click('#spk .spsb');
    await page.waitForTimeout(200);
    ok((await page.locator('#modal [data-a="plsortk"]').count()) === 6, `${nom} : six tris proposés`);
    if (nom === 'telephone') await page.screenshot({ path: CAP + '/telephone-trier.png' });
    await page.click('#modal [data-k="pref"]');
    await page.waitForTimeout(200);
    let t = await titles();
    ok(t[0] === 'Amsterdam' && t.indexOf('Emmenez-moi') < t.indexOf('Le Sud'), `${nom} : Mes préférées (${t.slice(0, 3).join(', ')})`);
    const note = await page.locator('#spk .plnote').first().textContent();
    ok(/^Jouée 10 fois, aujourd’hui$/.test(note), `${nom} : note « ${note.trim()} »`);
    if (nom === 'telephone') await page.screenshot({ path: CAP + '/telephone-preferees.png' });
    await page.evaluate(() => A.plsortk({ dataset: { k: 'forgot' } }));
    t = await titles();
    ok(t[0] === 'La Javanaise' && t[1] === 'Bruxelles', `${nom} : Oubliées (${t.slice(0, 3).join(', ')})`);
    await page.evaluate(() => A.plsortk({ dataset: { k: 'never' } }));
    t = await titles();
    ok(t.slice(0, 3).join() === 'Couleur café,Dis quand reviendras-tu,Le Sud', `${nom} : Jamais jouées d'abord`);
    await page.evaluate(() => A.plsortk({ dataset: { k: 'rand' } }));
    const r1 = await titles();
    await page.evaluate(() => rSearch());
    ok(JSON.stringify(await titles()) === JSON.stringify(r1), `${nom} : ordre aléatoire stable`);
    ok(r1.slice(-2).sort().join() === 'Amsterdam,Fais comme l’oiseau', `${nom} : jouées cette semaine en fin de liste`);
    let diff = false;
    for (let i = 0; i < 6 && !diff; i++) {
      await page.click('#spk [data-a="plshuf"]');
      diff = JSON.stringify(await titles()) !== JSON.stringify(r1);
    }
    ok(diff, `${nom} : Remélanger change l'ordre`);
    if (nom === 'telephone') await page.screenshot({ path: CAP + '/telephone-aleatoire.png' });
    // pastilles
    await page.evaluate(() => {
      S.prefs.sort = 'title';
      S.prefs.sf = sfFix({ forgot: 1 });
      SP.o.state.open = true;
      rSearch();
    });
    t = await titles();
    ok(t.join() === 'Bruxelles,Emmenez-moi,La Javanaise', `${nom} : pastille Oubliées (${t.join(', ')})`);
    ok((await page.locator('#spk .sppanel .spl', { hasText: 'Ce que je joue' }).count()) === 1, `${nom} : groupe « Ce que je joue » dans Filtres`);
    if (nom === 'telephone') {
      await page.locator('#spk .sppanel .spl', { hasText: 'Ce que je joue' }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: CAP + '/telephone-filtres.png' });
    }
    // une au hasard : parmi les résultats
    await page.click('#spk [data-a="plrand"]');
    await page.waitForTimeout(200);
    const cur = await page.evaluate(() => S.view + ':' + S.songs.get(S.cur).title);
    ok(/^song:(Bruxelles|Emmenez-moi|La Javanaise)$/.test(cur), `${nom} : Une au hasard ouvre ${cur}`);
    // partie comptée : défilement (une seule fois), puis une minute
    const c = await page.evaluate(() => {
      const id = S.cur,
        n0 = plStats(S.songs.get(id)).n;
      startScroll();
      stopScroll();
      startScroll();
      stopScroll();
      const n1 = plStats(S.songs.get(id)).n;
      openSong(byT('Le Sud').id);
      PL.ms = PL_MIN - 1000;
      PL.at = Date.now() - 2000;
      plTick();
      return [n0, n1, plStats(byT('Le Sud')).n, persoOf(famOf(byT('Le Sud').id)).pl ? 1 : 0];
    });
    ok(c[1] === c[0] + 1, `${nom} : défilement : jouée une fois de plus (${c[0]} → ${c[1]})`);
    ok(c[2] === 1 && c[3] === 1, `${nom} : une minute à l'écran : jouée, dans la couche perso`);
    const c2 = await page.evaluate(() => {
      openSong(byT('Couleur café').id);
      show('search');
      PL.ms = PL_MIN;
      plTick();
      return [plStats(byT('Couleur café')).n, S.view, JSON.stringify(byT('Couleur café').pl)];
    });
    ok(c2[0] === 0, `${nom} : quittée avant la minute : pas comptée`);
    await ctx.close();
  }
  await b.close();
  console.log(bad ? bad + ' échec(s)' : 'tout est bon');
  process.exit(bad ? 1 : 0);
})();
