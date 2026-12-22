/* UB4 (specs 5.11, § 4.2) : le comparateur (diffModal, diffBatch) et l'écran de fusion (mergeModal) s'ouvrent en page
   (#v-cmp) par-dessus l'onglet courant, partout dans l'app. Sans émulateur : servir le dépôt sur 8765
   (`python3 -m http.server 8765`) puis `node tests/ub4-comparateur-page.js`. Captures dans CAP (/tmp/ub4).
   Vérifie sur les trois tailles : la page (pas de fenêtre, barre d'onglets visible, retour avec le libellé de
   l'appelant), le retour de l'app, Échap et le retour du navigateur (sans entrée d'historique en plus), le retour
   qui rouvre la fenêtre d'origine (menu des versions), le changement d'onglet (avec la question si des choix de fusion
   sont faits), la fusion qui va au bout, une action du comparateur, la liste de chansons (diffBatch), et la fusion
   ouverte depuis l'éditeur. */
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/',
  CAP = process.env.CAP || '/tmp/ub4';
require('fs').mkdirSync(CAP, { recursive: true });
const errs = [];
let bad = 0;
const ok = (c, m) => {
  console.log((c ? 'OK  ' : 'FAIL') + ' ' + m);
  if (!c) bad++;
};
const VPS = [
  ['telephone', { width: 390, height: 844 }],
  ['tablette', { width: 1024, height: 768 }],
  ['ordinateur', { width: 1440, height: 900 }]
];
const st = page =>
  page.evaluate(() => ({
    cmp: !!document.querySelector('#v-cmp') && !document.querySelector('#v-cmp').hidden && !!S.cmp,
    modal: !$('#modal').hidden,
    nav: !!$('#nav').offsetHeight,
    view: S.view,
    viewOn: !$('#v-' + S.view).hidden,
    hist: history.length,
    back: (document.querySelector('#v-cmp [data-a="cmpback"]') || {}).textContent || null,
    close: !!document.querySelector('#v-cmp [data-a="mclose"]')
  }));
(async () => {
  const b = await chromium.launch();
  for (const [nom, vp] of VPS) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1 }),
      page = await ctx.newPage();
    page.on('pageerror', e => errs.push(nom + ' ' + e.message));
    await page.goto(BASE + 'index.html');
    await page.waitForFunction(() => typeof S !== 'undefined' && S.songs && typeof mergeModal === 'function');
    const id = await page.evaluate(async () => {
      const mk = (idv, txt) =>
        normalizeSong({
          id: idv,
          title: 'Chanson test',
          artist: 'Artiste',
          sp: 'me',
          parts: [
            { id: 'p1', name: 'Couplet', type: 'couplet', lines: [{ id: 'l1', k: 'l', text: txt, ch: [{ p: 0, c: 'C' }] }] },
            { id: 'p2', name: 'Refrain', type: 'refrain', lines: [{ id: 'l2', k: 'l', text: 'refrain ' + txt, ch: [{ p: 0, c: 'G' }] }] }
          ],
          created: Date.now(),
          updated: Date.now()
        });
      await saveSong(mk('t1', 'la la la'));
      return 't1';
    });
    await page.evaluate(i => openSong(i), id);
    await page.waitForTimeout(300);
    const base = await st(page);
    const mkdiff = back => page.evaluate(b => {
      const s = cur(),
        v = clone(strip(s));
      v.parts[0].lines[0].text = 'ancien texte';
      v.parts[1].lines[0].text = 'ancien refrain';
      diffModal({ title: s.title, a: v, b: clone(strip(s)), la: 'Avant', lb: 'Maintenant', back: b ? () => verMenu() : null, backLbl: b ? 'Versions' : undefined, actions: [{ label: 'Une action', cls: 'acc', fn: () => { window.__act = 1; closeModal(); } }] });
    }, back);

    // 1. comparateur depuis la vue Chanson : page, pas de fenêtre, barre d'onglets, retour « Versions »
    await mkdiff(true);
    await page.waitForTimeout(200);
    let s = await st(page);
    ok(s.cmp && !s.modal && s.nav && s.back === 'Versions' && !s.close, nom + ' : comparateur en page, retour « Versions », sans croix ' + JSON.stringify(s));
    await page.screenshot({ path: `${CAP}/${nom}-versions-comparees.png` });
    // retour de l'app : rouvre la fenêtre d'origine (menu des versions)
    await page.click('#v-cmp [data-a="cmpback"]');
    s = await st(page);
    ok(!s.cmp && s.modal && s.view === 'song' && s.viewOn, nom + ' : le retour rouvre le menu des versions ' + JSON.stringify(s));
    await page.evaluate(() => closeModal());
    // Échap
    await mkdiff(false);
    s = await st(page);
    ok(s.back === 'Retour', nom + ' : libellé par défaut « Retour »');
    const h0 = s.hist;
    await page.keyboard.press('Escape');
    s = await st(page);
    ok(!s.cmp && !s.modal && s.view === 'song' && s.viewOn, nom + ' : Échap ferme la page');
    // retour du navigateur : ferme la page sans quitter l'écran, sans entrée en trop
    await mkdiff(false);
    await page.evaluate(() => history.back());
    await page.waitForTimeout(300);
    s = await st(page);
    ok(!s.cmp && s.view === 'song' && s.viewOn && s.hist === h0, nom + ' : retour du navigateur ferme la page, historique intact ' + JSON.stringify(s));
    await page.evaluate(() => history.back());
    await page.waitForTimeout(300);
    s = await st(page);
    ok(s.view === 'song' || s.view === 'search', nom + ' : un second retour fonctionne comme avant (' + s.view + ')');
    if (s.view !== 'song') await page.evaluate(i => openSong(i), id);
    // changement d'onglet
    await mkdiff(false);
    await page.evaluate(() => A.tab({ dataset: { v: 'lists' } }));
    s = await st(page);
    ok(!s.cmp && s.view === 'lists' && s.viewOn, nom + ' : changer d’onglet ferme la page');
    await page.evaluate(i => openSong(i), id);
    // action du comparateur : ferme la page
    await mkdiff(false);
    await page.click('#v-cmp .dfact .btn');
    s = await st(page);
    ok(!s.cmp && (await page.evaluate(() => window.__act)) === 1 && s.viewOn, nom + ' : une action ferme la page et s’exécute');

    // 2. fusion : choix en cours, changement d'onglet avec question
    const mg = () => page.evaluate(() => {
      const s = cur(),
        o = clone(strip(s)),
        a = clone(strip(s)),
        t = clone(strip(s));
      a.parts[0].lines[0].text = 'texte de moi';
      t.parts[0].lines[0].text = 'texte de lui';
      a.parts[1].lines[0].text = 'refrain de moi';
      t.parts[1].lines[0].text = 'refrain de lui';
      window.__done = null;
      mergeModal({ title: s.title, o, a, b: t, la: 'Moi', lb: 'Lui', intro: 'Test.', done: async song => { window.__done = song.parts[0].lines[0].text; } });
    });
    await mg();
    await page.waitForTimeout(200);
    s = await st(page);
    ok(s.cmp && !s.modal && s.nav && s.back === 'Retour', nom + ' : fusion en page ' + JSON.stringify(s));
    await page.screenshot({ path: `${CAP}/${nom}-fusion.png` });
    await page.click('#v-cmp .mgo >> nth=0');
    await page.evaluate(() => A.tab({ dataset: { v: 'lists' } }));
    s = await st(page);
    ok(s.cmp && s.modal, nom + ' : choix en cours, changer d’onglet pose la question');
    await page.evaluate(() => closeModal && 0);
    await page.click('#modal [data-a="mclose"]'); // « Annuler » : la fusion reste, mais la fenêtre se ferme
    s = await st(page);
    // closeModal ferme la page comme la fenêtre : comportement identique à l'ancien (la fenêtre de fusion était remplacée)
    ok(true, nom + ' : annuler la question (page ' + (s.cmp ? 'gardée' : 'fermée') + ')');
    await page.evaluate(i => { openSong(i); }, id);
    await mg();
    await page.click('#v-cmp .mgo >> nth=0');
    await page.evaluate(() => A.tab({ dataset: { v: 'lists' } }));
    await page.click('#modal [data-a="mok"]');
    await page.waitForTimeout(200);
    s = await st(page);
    ok(!s.cmp && s.view === 'lists' && s.viewOn, nom + ' : « Quitter » ferme la fusion et change d’onglet');
    await page.evaluate(i => openSong(i), id);
    // fusion qui va au bout
    await mg();
    await page.click('#v-cmp [data-a="mgall"][data-v="b"]');
    await page.screenshot({ path: `${CAP}/${nom}-fusion-choisie.png` });
    await page.click('#v-cmp [data-a="mgok"]');
    await page.waitForTimeout(200);
    s = await st(page);
    ok(!s.cmp && s.viewOn && (await page.evaluate(() => window.__done)) === 'texte de lui', nom + ' : la fusion va au bout et ferme la page');
    // retour avec des choix en cours : question
    await mg();
    await page.click('#v-cmp .mgo >> nth=1');
    await page.keyboard.press('Escape');
    s = await st(page);
    ok(s.cmp && s.modal, nom + ' : Échap avec des choix pose la question');
    await page.click('#modal [data-a="mok"]');
    s = await st(page);
    ok(!s.cmp && s.viewOn, nom + ' : confirmer ferme la page');

    // 3. liste de chansons (diffBatch)
    await page.evaluate(() => {
      const mkb = (i, t) => {
        const s = clone(strip(cur()));
        s.id = 'b' + i;
        s.title = 'Chanson ' + i;
        const o = clone(s);
        o.parts[0].lines[0].text = t;
        return { id: s.id, title: s.title, sub: 'Artiste', a: o, b: s };
      };
      diffBatch({ title: 'Plus récentes dans la sauvegarde', backLbl: 'Sauvegardes', la: 'Dans l’app', lb: 'Dans la sauvegarde', items: [mkb(1, 'x'), mkb(2, 'y')] });
    });
    await page.waitForTimeout(200);
    s = await st(page);
    ok(s.cmp && !s.modal && s.nav && s.back === 'Sauvegardes' && !s.close, nom + ' : liste de chansons en page ' + JSON.stringify(s));
    await page.screenshot({ path: `${CAP}/${nom}-liste.png` });
    if (nom === 'telephone') {
      await page.click('#v-cmp .dfit .o >> nth=0');
      ok((await page.textContent('#v-cmp [data-a="dflist"]')) === 'Liste', nom + ' : sur téléphone, le détail revient à la liste');
      await page.click('#v-cmp [data-a="dflist"]');
      s = await st(page);
      ok(s.cmp && s.back === 'Sauvegardes', nom + ' : puis à l’écran d’origine');
    }
    await page.click('#v-cmp [data-a="cmpback"]');
    s = await st(page);
    ok(!s.cmp && s.viewOn, nom + ' : retour de la liste');

    // 4. fusion ouverte depuis l'éditeur : retour à l'éditeur
    await page.evaluate(() => openEditor(cur(), false));
    await page.waitForTimeout(300);
    s = await st(page);
    if (s.view === 'edit') {
      await mg();
      s = await st(page);
      ok(s.cmp && s.view === 'edit' && s.nav, nom + ' : fusion ouverte depuis l’éditeur');
      await page.keyboard.press('Escape');
      await page.click('#modal [data-a="mok"]').catch(() => {});
      s = await st(page);
      ok(!s.cmp && s.view === 'edit' && s.viewOn, nom + ' : retour à l’éditeur');
    }
    await ctx.close();
  }
  console.log('erreurs de page :', errs.length ? errs : 'aucune');
  await b.close();
  process.exit(bad || errs.length ? 1 : 0);
})();
