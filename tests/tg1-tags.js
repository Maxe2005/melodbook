/* TG1 (5.76) : tags perso. Servir le dépôt sur 8765 puis `node tests/tg1-tags.js`.
   Création depuis la page de la chanson (fenêtre Tags, Entrée), pastilles de l'en-tête et de la recherche (masquables),
   couche perso (le tag suit les versions de la famille, jamais dans la chanson envoyée au groupe), filtre Avec un tag /
   Sans tag, choix de tags et de familles (Au moins un / Tous), pastilles actives, Tout effacer, tags sur plusieurs
   chansons (ajouter, retirer, depuis une liste), page Mes tags (5.83 : chercher ou créer,
   glisser les tags et les familles, replier, page d'un tag avec ses chansons, couleur, renommer, fusionner, supprimer),
   fusion à trois des définitions (acctMerge). Trois tailles, captures dans CAP (/tmp/tg1). */
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/';
const CAP = process.env.CAP || '/tmp/tg1';
fs.mkdirSync(CAP, { recursive: true });
let bad = 0;
const tgOfIds = L => L || [];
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
    const titles = () => page.evaluate(() => [...document.querySelectorAll('#v-search .res li .t1')].filter(e => e.offsetParent).map(e => e.firstChild.textContent.trim()).join());
    await page.goto(BASE + 'index.html');
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs);
    await page.waitForTimeout(500);
    await page.evaluate(async () => {
      const mk = (id, o) => normalizeSong(Object.assign({ id, title: id, artist: 'Brassens', parts: [{ kind: 'lines', type: 'couplet', lines: [{ k: 'l', text: 'bonjour la lune', ch: [{ p: 0, c: 'Am' }] }] }] }, o));
      for (const id of ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo']) {
        const s = mk(id);
        await saveSong(s);
      }
      const l = { id: 'l1', name: 'Feu de camp', songIds: ['Charlie', 'Delta'], created: Date.now(), updated: Date.now(), sp: 'me' };
      await saveList(l);
      S.q = '';
      show('search');
    });
    await page.waitForTimeout(300);
    // --- fenêtre Tags d'une chanson
    await page.evaluate(() => openSong('Alpha'));
    await page.waitForTimeout(300);
    await page.evaluate(() => A.smenu());
    await page.waitForTimeout(200);
    ok(!!(await page.$('#modal [data-a=tgopen]')), `${nom} : entrée Tags dans le menu de la chanson`);
    await page.click('#modal [data-a=tgopen]');
    await page.waitForTimeout(200);
    ok(!!(await page.$('#tgq')), `${nom} : fenêtre Tags ouverte`);
    await page.fill('#tgq', 'en cours');
    await page.waitForTimeout(100);
    ok((await page.textContent('#tgml')).includes('Créer « en cours »'), `${nom} : proposition Créer`);
    await page.press('#tgq', 'Enter');
    await page.waitForTimeout(300);
    await page.fill('#tgq', 'couplet à revoir');
    await page.click('[data-a=tgcreate]');
    await page.waitForTimeout(300);
    const st = await page.evaluate(() => ({ n: Object.keys(S.prefs.tgDef || {}).length, tg: tgOf(S.songs.get('Alpha')).map(id => S.prefs.tgDef[id].n) }));
    ok(st.n === 2 && st.tg.join() === 'en cours,couplet à revoir', `${nom} : deux tags créés et posés (${st.tg})`);
    await page.fill('#tgq', 'cour');
    await page.waitForTimeout(100);
    ok((await page.$$('#tgml .tgck')).length === 1, `${nom} : la recherche filtre les tags`);
    await page.fill('#tgq', '');
    await page.waitForTimeout(100);
    await page.screenshot({ path: `${CAP}/${nom}-fenetre-tags.png` });
    await page.click('#modal [data-a=mclose]');
    await page.waitForTimeout(200);
    ok((await page.$$('#songc .tgp, .sh .tgp')).length === 2, `${nom} : deux pastilles dans l'en-tête`);
    await page.screenshot({ path: `${CAP}/${nom}-chanson.png` });
    // couche perso : pas dans ce qui part vers un groupe
    const pers = await page.evaluate(() => {
      const s = S.songs.get('Alpha');
      const o = clone(s);
      for (const f of PERSO) delete o[f];
      return { inPerso: !!(S.perso.get(s.fam || famOf(s.id)) || {}).tg, stripped: !('tg' in o), up: PERSO_UP.includes('tg'), clp: !!clPersoOf(s).tg };
    });
    ok(pers.inPerso && pers.stripped && pers.up && pers.clp, `${nom} : tags dans la couche perso, retirés de la chanson partagée ${JSON.stringify(pers)}`);
    // --- tags sur plusieurs chansons
    await page.evaluate(() => { S.q = ''; show('search'); });
    await page.waitForTimeout(200);
    await page.evaluate(() => A.shmenu());
    await page.waitForTimeout(200);
    const last = await page.evaluate(() => [...document.querySelectorAll('#modal .tile')].pop().dataset.a);
    ok(last === 'tgbulk', `${nom} : « Tags sur plusieurs chansons » en dernier dans Plus d'actions (${last})`);
    await page.click('#modal [data-a=tgbulk]');
    await page.waitForTimeout(300);
    await page.click('#modal [data-a=tgbtag]:has-text("en cours")');
    await page.waitForTimeout(200);
    for (const t of ['Bravo', 'Charlie']) await page.click(`#modal [data-a=spsel][data-id=${t}]`);
    ok((await page.textContent('#tgbgo')).includes('Ajouter « en cours » à 2 chansons'), `${nom} : bouton ${await page.textContent('#tgbgo')}`);
    await page.screenshot({ path: `${CAP}/${nom}-plusieurs.png` });
    await page.click('#tgbgo');
    await page.waitForTimeout(400);
    const ec = await page.evaluate(() => ['Alpha', 'Bravo', 'Charlie', 'Delta'].map(id => tgOf(S.songs.get(id)).length).join());
    ok(ec === '2,1,1,0', `${nom} : tags après ajout groupé (${ec})`);
    // depuis une liste : chansons présélectionnées, Retirer
    await page.evaluate(() => { S.curList = 'l1'; A.tglist(); });
    await page.waitForTimeout(300);
    await page.click('#modal [data-a=tgbmode][data-m=rm]');
    await page.waitForTimeout(200);
    ok((await page.textContent('#tgbgo')).includes('Retirer « en cours » de 1 chanson'), `${nom} : depuis la liste, ${await page.textContent('#tgbgo')}`);
    await page.click('#tgbgo');
    await page.waitForTimeout(300);
    ok((await page.evaluate(() => tgOf(S.songs.get('Charlie')).length)) === 0, `${nom} : retiré de Charlie`);
    // --- recherche : pastilles, filtre
    await page.evaluate(() => { S.q = ''; show('search'); });
    await page.waitForTimeout(300);
    ok((await page.$$('#v-search .res .tgrow .tgp')).length === 3, `${nom} : 3 pastilles de tag dans la recherche`);
    await page.click('#v-search .spfb');
    await page.waitForTimeout(200);
    ok((await page.textContent('#v-search .sppanel')).includes('Mes tags'), `${nom} : section Mes tags dans Filtres`);
    await page.click('#v-search [data-a=sptri][data-k=tag]');
    await page.waitForTimeout(200);
    ok((await titles()) === 'Alpha,Bravo', `${nom} : Avec un tag (${await titles()})`);
    // 5.84 : le bouton ⇄ de la pastille active passe à « Sans tag », toucher la pastille la retire
    await page.click('#v-search [data-a=spinv][data-k=tag]');
    await page.waitForTimeout(200);
    ok((await titles()) === 'Charlie,Delta,Echo', `${nom} : Sans tag (${await titles()})`);
    await page.click('#v-search [data-a=sptri][data-k=tag]');
    await page.waitForTimeout(200);
    ok((await titles()).split(',').length === 5, `${nom} : pastille Sans tag retirée`);
    // familles : « À travailler » contient « couplet à revoir »
    await page.evaluate(() => {
      const f = tgFamCreate('À travailler');
      tgPatch(tgFind('couplet à revoir'), { f });
      tgCreate('paroles non complètes', f);
      tgSetSong(S.songs.get('Echo'), [tgFind('paroles non complètes')]);
      rSearch();
    });
    await page.waitForTimeout(300);
    const fk = await page.evaluate(() => 'f:' + Object.keys(S.prefs.tgFam)[0]);
    // fenêtre Choisir des tags (5.84)
    await page.click('#v-search [data-a=tgcopen]');
    await page.waitForTimeout(200);
    ok(!!(await page.$('#tgcq')), `${nom} : fenêtre Choisir des tags`);
    await page.click(`#modal [data-a=tgcpick][data-k="${fk}"]`);
    await page.waitForTimeout(200);
    ok((await titles()) === 'Alpha,Echo', `${nom} : famille À travailler (${await titles()})`);
    ok((await page.$$('#modal .tgcr.imp')).length === 2, `${nom} : tags de la famille cochés d'office`);
    const ek = await page.evaluate(() => 't:' + tgFind('en cours'));
    await page.fill('#tgcq', 'cours');
    await page.waitForTimeout(100);
    ok((await page.$$('#modal .tgcr')).length === 1, `${nom} : recherche dans la fenêtre`);
    await page.click(`#modal [data-a=tgcpick][data-k="${ek}"]`);
    await page.waitForTimeout(200);
    ok((await titles()) === 'Alpha,Bravo,Echo', `${nom} : famille ou en cours (${await titles()})`);
    ok((await page.textContent('#tgcok')).includes('3 chansons'), `${nom} : bouton Voir 3 chansons`);
    if (nom === 'telephone') await page.screenshot({ path: `${CAP}/${nom}-choisir-tags.png` });
    await page.click('#tgcok');
    await page.waitForTimeout(200);
    ok((await page.$$('#v-search .sppanel .tgchosen [data-a=sptgrm]')).length === 2, `${nom} : tags choisis en pastilles dans le panneau`);
    await page.click('#v-search [data-a=sptgm][data-m="1"]');
    await page.waitForTimeout(200);
    ok((await titles()) === 'Alpha', `${nom} : famille et en cours, Tous (${await titles()})`);
    await page.screenshot({ path: `${CAP}/${nom}-filtres.png` });
    await page.click('#v-search .spfb');
    await page.waitForTimeout(200);
    ok((await page.$$('#v-search .sppills [data-a=sptgrm]')).length === 2, `${nom} : 2 filtres de tag actifs affichés`);
    await page.screenshot({ path: `${CAP}/${nom}-recherche.png` });
    await page.click(`#v-search .sppills [data-a=sptgrm][data-k="${ek}"]`);
    await page.waitForTimeout(200);
    ok((await titles()) === 'Alpha,Echo', `${nom} : filtre en cours retiré (${await titles()})`);
    await page.click('#v-search .spfb');
    await page.click('#v-search [data-a=spclr]');
    await page.waitForTimeout(200);
    ok((await titles()).split(',').length === 5, `${nom} : Tout effacer`);
    await page.click('#v-search .spfb');
    // pastille masquable
    await page.evaluate(() => { S.prefs.pastOff = 'tag'; rSearch(); });
    await page.waitForTimeout(200);
    ok((await page.$$('#v-search .res .tgrow')).length === 0, `${nom} : pastilles de tag masquées par le réglage`);
    await page.evaluate(() => { delete S.prefs.pastOff; rSearch(); });
    // --- page Mes tags (refonte 5.83)
    await page.evaluate(() => { S.moreSec = 'biblio'; show('mset'); });
    await page.waitForTimeout(200);
    ok((await page.textContent('#v-mset')).includes('Mes tags'), `${nom} : ligne Mes tags dans Bibliothèque`);
    await page.click('#v-mset [data-a=tgpage]');
    await page.waitForTimeout(300);
    ok((await page.evaluate(() => S.moreSec)) === 'tags' && (await page.textContent('#v-mset .btn.back')).trim() === 'Bibliothèque', `${nom} : page Mes tags, retour Bibliothèque`);
    ok((await page.$$('#tgpl .tgr')).length === 3 && (await page.$$('#tgpl .tgfam')).length === 2, `${nom} : 3 tags, 2 cartes (famille, Sans famille)`);
    await page.screenshot({ path: `${CAP}/${nom}-mes-tags.png`, fullPage: true });
    const eid = await page.evaluate(() => tgFind('en cours')),
      cid = await page.evaluate(() => tgFind('couplet à revoir')),
      pid = await page.evaluate(() => tgFind('paroles non complètes')),
      fid = await page.evaluate(() => tgFamList()[0][0]);
    // glisser : par la poignée, d'une carte vers l'autre puis dans l'ordre
    const drag = async (from, to, dy = 0) => {
      const a = await page.$(from), z = await page.$(to);
      const ra = await a.boundingBox(), rz = await z.boundingBox();
      await page.mouse.move(ra.x + ra.width / 2, ra.y + ra.height / 2);
      await page.mouse.down();
      await page.mouse.move(ra.x + ra.width / 2, ra.y + ra.height / 2 + 8, { steps: 2 });
      await page.mouse.move(rz.x + rz.width / 2, rz.y + rz.height / 2 + dy, { steps: 8 });
      await page.waitForTimeout(80);
      await page.mouse.up();
      await page.waitForTimeout(250);
    };
    await drag(`#tgpl .tgr[data-k="${eid}"] .tggrip`, `#tgpl .tgr[data-k="${cid}"]`, 10);
    const o1 = await page.evaluate(f => tgList(f).map(x => x[1].n).join(), fid);
    ok(o1 === 'couplet à revoir,en cours,paroles non complètes', `${nom} : tag glissé dans la famille, après « couplet » (${o1})`);
    await drag(`#tgpl .tgr[data-k="${pid}"] .tggrip`, `#tgpl .tgr[data-k="${cid}"]`, -10);
    const o2 = await page.evaluate(f => tgList(f).map(x => x[1].n).join(), fid);
    ok(o2 === 'paroles non complètes,couplet à revoir,en cours', `${nom} : ordre changé en glissant (${o2})`);
    // nouvelle famille, puis glisser une famille au-dessus de l'autre
    await page.click('#tgpl [data-a=tgpfam]');
    await page.waitForTimeout(150);
    await page.fill('#tgpf', 'Ambiance');
    await page.press('#tgpf', 'Enter');
    await page.waitForTimeout(250);
    const f2 = await page.evaluate(() => Object.keys(S.prefs.tgFam).find(k => S.prefs.tgFam[k].n === 'Ambiance'));
    ok(!!f2 && (await page.$$('#tgpl .tgfam')).length === 3 && !!(await page.$(`#tgpl .tgfam[data-f="${f2}"] .tgdz`)), `${nom} : famille créée, vide, avec l'invite à glisser`);
    await drag(`#tgpl .tgfam[data-f="${f2}"] > .tgfh .tggrip`, `#tgpl .tgfam[data-f="${fid}"] .tgfh`, -10);
    ok((await page.evaluate(() => tgFamList().map(x => x[1].n).join())) === 'Ambiance,À travailler', `${nom} : familles réordonnées en glissant`);
    // replier : la carte ne montre plus que son en-tête et des points de couleur ; on peut y lâcher un tag
    await page.click(`#tgpl [data-a=tgfold][data-f="${fid}"]`);
    await page.waitForTimeout(150);
    ok((await page.$$(`#tgpl .tgfam[data-f="${fid}"].fold .tgr`)).length === 0 && (await page.$$(`#tgpl .tgfam[data-f="${fid}"] .tgdots i`)).length === 3, `${nom} : famille repliée, 3 points`);
    ok((await page.evaluate(() => localStorage.getItem('sb.tgfold'))).includes(fid), `${nom} : repli retenu`);
    await page.screenshot({ path: `${CAP}/${nom}-mes-tags-replie.png`, fullPage: true });
    await page.evaluate(() => { S.prefs.tgDef[tgFind('en cours')].f = undefined; delete S.prefs.tgDef[tgFind('en cours')].f; tgRefresh(); });
    await page.waitForTimeout(150);
    await drag(`#tgpl .tgr[data-k="${eid}"] .tggrip`, `#tgpl .tgfam[data-f="${fid}"]`);
    ok((await page.evaluate(id => tgFamOf(S.prefs.tgDef[id]), eid)) === fid && (await page.evaluate(f => tgList(f).pop()[0], fid)) === eid, `${nom} : tag lâché sur une famille repliée, rangé à la fin`);
    ok(!(await page.$(`#tgpl .tgfam[data-f="${fid}"].fold`)), `${nom} : la famille se déplie pour montrer le tag`);
    // chercher : filtre en direct, Créer, Entrée ouvre le tag existant
    await page.fill('#tgpq', 'cou');
    await page.waitForTimeout(120);
    ok((await page.$$('#tgpl .tgr')).length === 2 && (await page.$$('#tgpl .tggrip')).length === 0 && !!(await page.$('#tgpl [data-a=tgpnew]')), `${nom} : recherche (2 tags, sans poignée, Créer proposé)`);
    await page.fill('#tgpq', 'à chanter');
    await page.press('#tgpq', 'Enter');
    await page.waitForTimeout(250);
    ok(!!(await page.evaluate(() => tgFind('à chanter'))) && (await page.$$('#tgpl .tgr')).length === 4, `${nom} : tag créé depuis le champ`);
    await page.fill('#tgpq', 'en cours');
    await page.press('#tgpq', 'Enter');
    await page.waitForTimeout(300);
    // --- page d'un tag
    ok((await page.evaluate(() => [S.moreSec, S.tgCur].join())) === 'tag,' + eid && (await page.textContent('#v-mset .tgvh h1')).trim() === 'en cours', `${nom} : Entrée ouvre la page du tag`);
    const rows = () => page.evaluate(() => [...document.querySelectorAll('#tgvk .res li .t1')].map(e => e.firstChild.textContent.trim()).join());
    ok((await rows()) === 'Alpha,Bravo', `${nom} : chansons du tag (${await rows()})`);
    await page.screenshot({ path: `${CAP}/${nom}-page-tag.png`, fullPage: true });
    await page.click('#tgvk [data-a=tgvrm][data-id=Bravo]');
    await page.waitForTimeout(250);
    ok((await rows()) === 'Alpha' && !tgOfIds(await page.evaluate(() => tgOf(S.songs.get('Bravo')))).length, `${nom} : tag retiré d'une chanson`);
    await page.click('#toast [data-a=tgvundo]');
    await page.waitForTimeout(250);
    ok((await rows()) === 'Alpha,Bravo', `${nom} : Annuler remet le tag`);
    await page.click('#v-mset [data-a=tgvadd]');
    await page.waitForTimeout(250);
    ok((await page.evaluate(id => TGB && TGB.tag === id && TGB.mode === 'add', eid)) === true, `${nom} : Ajouter des chansons, tag déjà choisi`);
    await page.click('#modal [data-a=mclose]');
    await page.waitForTimeout(150);
    await page.evaluate(() => { TGB = null; });
    await page.click('#v-mset .tgvh [data-a=tgedit]');
    await page.waitForTimeout(200);
    ok(!(await page.$('#modal [data-a=tgemove]')), `${nom} : plus de Monter / Descendre dans la fenêtre du tag`);
    await page.click('#modal [data-a=tgecol][data-c=turquoise]');
    await page.fill('#tgen', 'En chantier');
    await page.press('#tgen', 'Enter');
    await page.waitForTimeout(200);
    ok((await page.evaluate(id => JSON.stringify([S.prefs.tgDef[id].n, S.prefs.tgDef[id].c]), eid)) === '["En chantier","turquoise"]', `${nom} : renommé et recoloré`);
    ok((await page.textContent('#v-mset .tgvh h1')).trim() === 'En chantier', `${nom} : titre de la page à jour`);
    await page.screenshot({ path: `${CAP}/${nom}-fenetre-tag.png` });
    // fusion de « En chantier » dans « couplet à revoir » : la page passe au tag gardé
    await page.selectOption('#tgemg', cid);
    await page.click('#modal [data-a=tgemerge]');
    await page.waitForTimeout(150);
    await page.click('#modal [data-a=mok]');
    await page.waitForTimeout(400);
    const mg = await page.evaluate(c => [!!S.prefs.tgDef[tgFind('en chantier') || 'x'], ['Alpha', 'Bravo'].map(id => tgOf(S.songs.get(id)).join()).join('|'), S.tgCur === c], cid);
    ok(!mg[0] && mg[1] === `${cid}|${cid}` && mg[2], `${nom} : fusion (${mg[1]}), page du tag gardé`);
    // retour : Mes tags, puis Bibliothèque
    await page.click('#v-mset .btn.back');
    await page.waitForTimeout(300);
    ok((await page.evaluate(() => S.moreSec)) === 'tags', `${nom} : retour de la page du tag vers Mes tags`);
    await page.click(`#tgpl [data-a=tgopenp][data-k="${cid}"]`);
    await page.waitForTimeout(300);
    // suppression depuis la page du tag : retour à Mes tags
    await page.click('#v-mset .tgvh [data-a=tgedit]');
    await page.waitForTimeout(150);
    await page.click('#modal [data-a=tgedel]');
    await page.waitForTimeout(150);
    await page.click('#modal [data-a=mok]');
    await page.waitForTimeout(500);
    ok((await page.evaluate(() => ['Alpha', 'Bravo'].every(id => !S.songs.get(id).tg))) && (await page.evaluate(() => S.moreSec)) === 'tags', `${nom} : tag supprimé, retiré des chansons, retour à Mes tags`);
    await page.click('#v-mset .btn.back');
    await page.waitForTimeout(300);
    ok((await page.evaluate(() => S.moreSec)) === 'biblio', `${nom} : retour de Mes tags vers Bibliothèque`);
    // --- fusion à trois des définitions
    const m = await page.evaluate(() => {
      const base = { tgDef: { a1: { n: 'A', o: 1 }, b1: { n: 'B', o: 2 } } },
        mine = { tgDef: { a1: { n: 'A2', o: 1 }, c1: { n: 'C', o: 3 } } }, // A renommé, B supprimé, C créé ici
        their = { tgDef: { a1: { n: 'A', o: 1 }, b1: { n: 'B', o: 2 }, d1: { n: 'D', o: 4 } } }; // D créé ailleurs
      const r = acctMerge(mine, base, their, true).tgDef;
      return Object.keys(r).sort().map(k => k + '=' + r[k].n).join();
    });
    ok(m === 'a1=A2,c1=C,d1=D', `${nom} : fusion à trois des tags (${m})`);
    ok((await page.evaluate(() => JSON.stringify(acctClean({ tgDef: { 'X!': { n: 'x' }, ok1: { n: '  y  ', c: 'pas', f: 'z', o: 2 } } })))) === '{"tgDef":{"ok1":{"n":"y","f":"z","o":2}}}', `${nom} : acctClean des tags`);
    await ctx.close();
  }
  await b.close();
  console.log(bad ? `${bad} échec(s)` : 'Tout est bon');
  process.exit(bad ? 1 : 0);
})();
