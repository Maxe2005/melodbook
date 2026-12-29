/* ---------- tags perso (5.76) ----------
   Des étiquettes libres (« en cours », « couplet à revoir »…) que l'on pose sur ses chansons, visibles de soi seul.
   - Définitions : S.prefs.tgDef = { id: { n: nom, c: couleur du nuancier PC_SET, f: famille ?, o: ordre } } et
     S.prefs.tgFam = { id: { n: nom, o: ordre } } (familles facultatives). Réglages du compte (ACCT, js/22-synchro.js) :
     ils suivent l'utilisateur sur tous ses appareils, fusionnés tag par tag.
   - Tags d'une chanson : s.tg = [id…], dans la couche perso de la famille (PERSO, js/22-synchro.js) : la même liste
     sur toutes les versions (perso, groupe, officielle), jamais envoyée dans un groupe ni au catalogue.
   - Recherche (js/31-filtres.js) : pastille « Avec un tag / Sans tag » (groupe « Mes tags »), choix de tags et de
     familles (sf.tg = ['t:id', 'f:id'…], sf.tgm : 0 = au moins un, 1 = tous), pastilles sur chaque ligne (tgRowHTML).
     5.95 : un choix peut être inversé, « sans ce tag » (sf.tgx : clés de sf.tg à exclure, toujours toutes exclues).
   - Fenêtres : tags d'une chanson (tgSongOpen), tags sur plusieurs chansons (tgBulkOpen), Plus › Bibliothèque ›
     Mes tags (tgPageHTML) et la fenêtre d'un tag ou d'une famille. */

ICONS.tag = 'M3 3h8l10 10-8 8L3 13zM7.5 7.5h.01';
const TG_MAX = 150,
  TGF_MAX = 30,
  TG_SONG_MAX = 30,
  TG_ID = /^[a-z0-9]{1,12}$/;
const tgDefs = () => S.prefs.tgDef || {};
const tgFams = () => S.prefs.tgFam || {};
const tgAny = () => Object.keys(tgDefs()).length > 0;
const tgByOrder = (a, b) => (a[1].o || 0) - (b[1].o || 0) || SR_COLL(a[1].n, b[1].n);
/* famille d'un tag (null si aucune ou disparue) */
const tgFamOf = d => (d && d.f && tgFams()[d.f] ? d.f : null);
/* tags triés : tous, ceux d'une famille (fid), ou sans famille (fid === '') */
function tgList(fid) {
  return Object.entries(tgDefs())
    .filter(([, d]) => fid === undefined || (tgFamOf(d) || '') === fid)
    .sort(tgByOrder);
}
const tgFamList = () => Object.entries(tgFams()).sort(tgByOrder);
const tgNewId = () => (Date.now().toString(36).slice(-6) + Math.random().toString(36).slice(2, 8)).slice(0, 12);
const tgHex = c => (PC_SET.find(p => p[0] === c) || PC_SET.find(p => p[0] === 'gris'))[2];
/* liste de tags venue d'ailleurs (fichier, couche reçue) : identifiants valides, sans doublon */
function tgSan(v) {
  if (!Array.isArray(v)) return null;
  const L = [...new Set(v.filter(x => typeof x === 'string' && TG_ID.test(x)))].slice(0, TG_SONG_MAX);
  return L.length ? L : null;
}
/* tags d'une chanson qui existent encore, dans l'ordre de la page Mes tags */
function tgOf(s) {
  if (!s || !Array.isArray(s.tg) || !s.tg.length) return [];
  const d = tgDefs(),
    fo = id => {
      const f = tgFamOf(d[id]);
      return f ? tgFams()[f].o || 0 : -1;
    };
  return s.tg.filter(id => d[id]).sort((a, b) => fo(a) - fo(b) || tgByOrder([a, d[a]], [b, d[b]]));
}
const tgPill = (id, tag = 'span', attrs = '') => {
  const d = tgDefs()[id];
  return d ? `<${tag} class="tgp" style="--tgc:${tgHex(d.c)}"${attrs}>${esc(d.n)}</${tag}>` : '';
};
/* pastilles d'une ligne de recherche */
function tgRowHTML(s) {
  const L = tgOf(s);
  return L.length ? `<span class="tgrow">${L.map(id => tgPill(id)).join('')}</span>` : '';
}
/* pastilles de l'en-tête de la chanson : les toucher ouvre la fenêtre des tags */
function tgHeadHTML(s) {
  if (S.vis) return '';
  return tgOf(s)
    .map(id => tgPill(id, 'button', ` data-a="tgopen" aria-label="Tag ${esc(tgDefs()[id].n)} : modifier les tags"`))
    .join('');
}
/* nombre de chansons (familles) qui portent le tag */
function tgCount(id) {
  const fams = new Set();
  for (const s of S.songs.values()) if (!s._demo && Array.isArray(s.tg) && s.tg.includes(id)) fams.add(s.fam || famOf(s.id));
  return fams.size;
}

/* ---------- modifications ---------- */
function tgSaveDefs() {
  if (!Object.keys(S.prefs.tgDef || {}).length) delete S.prefs.tgDef;
  if (!Object.keys(S.prefs.tgFam || {}).length) delete S.prefs.tgFam;
  savePrefs();
}
const tgNorm = n => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 40);
const tgFind = n => Object.keys(tgDefs()).find(id => norm(tgDefs()[id].n) === norm(n)) || null;
/* crée un tag (ou rend celui qui porte déjà ce nom) */
function tgCreate(name, fid) {
  const n = tgNorm(name);
  if (!n) return null;
  const ex = tgFind(n);
  if (ex) return ex;
  const D = (S.prefs.tgDef = { ...tgDefs() });
  if (Object.keys(D).length >= TG_MAX) {
    toast(`Tu as atteint ${TG_MAX} tags : supprimes-en un pour en créer un autre`);
    return null;
  }
  const id = tgNewId(),
    used = Object.values(D).map(d => d.c),
    c = (PC_SET.find(p => !used.includes(p[0])) || PC_SET[Object.keys(D).length % PC_SET.length])[0];
  D[id] = { n, c, ...(fid && tgFams()[fid] ? { f: fid } : {}), o: Math.max(0, ...Object.values(D).map(d => d.o || 0)) + 1 };
  tgSaveDefs();
  return id;
}
function tgFamCreate(name) {
  const n = tgNorm(name);
  if (!n) return null;
  const F = (S.prefs.tgFam = { ...tgFams() });
  const ex = Object.keys(F).find(id => norm(F[id].n) === norm(n));
  if (ex) return ex;
  if (Object.keys(F).length >= TGF_MAX) {
    toast(`Tu as atteint ${TGF_MAX} familles`);
    return null;
  }
  const id = tgNewId();
  F[id] = { n, o: Math.max(0, ...Object.values(F).map(d => d.o || 0)) + 1 };
  tgSaveDefs();
  return id;
}
function tgPatch(id, p) {
  const D = { ...tgDefs() };
  if (!D[id]) return;
  D[id] = { ...D[id], ...p };
  if (!D[id].f) delete D[id].f;
  S.prefs.tgDef = D;
  tgSaveDefs();
}
/* change les tags d'une chanson (la couche perso suit sur toutes les versions de la famille) */
async function tgSetSong(s, L) {
  if (!s || s._vis) return;
  const v = tgSan(L);
  if (jeq(v || [], tgSan(s.tg) || [])) return;
  if (v) s.tg = v;
  else delete s.tg;
  await saveSong(s);
}
/* retire un tag de toutes les chansons (rep : tag qui le remplace, pour une fusion) */
async function tgReplaceAll(id, rep) {
  const done = new Set();
  for (const s of [...S.songs.values()]) {
    if (s._demo || !Array.isArray(s.tg) || !s.tg.includes(id)) continue;
    const fam = s.fam || famOf(s.id);
    if (done.has(fam)) continue; // une version suffit : la couche perso recopie sur les autres
    done.add(fam);
    let L = s.tg.filter(x => x !== id);
    if (rep && !L.includes(rep)) L.push(rep);
    await tgSetSong(s, L);
  }
  return done.size;
}
async function tgDelete(id) {
  const n = await tgReplaceAll(id, null);
  const D = { ...tgDefs() };
  delete D[id];
  S.prefs.tgDef = D;
  tgSaveDefs();
  return n;
}
async function tgMerge(a, b) {
  const n = await tgReplaceAll(a, b);
  const D = { ...tgDefs() };
  delete D[a];
  S.prefs.tgDef = D;
  tgSaveDefs();
  return n;
}
/* ---------- filtre de la recherche (js/31-filtres.js) ---------- */
/* sélection de tags et de familles encore valide */
function tgSelFix(sf) {
  const D = tgDefs(),
    F = tgFams();
  sf.tg = (Array.isArray(sf.tg) ? sf.tg : []).filter(
    k => typeof k === 'string' && ((k[0] === 't' && D[k.slice(2)]) || (k[0] === 'f' && F[k.slice(2)]))
  );
  sf.tgm = sf.tgm === 1 ? 1 : 0;
  sf.tgx = (Array.isArray(sf.tgx) ? sf.tgx : []).filter(k => sf.tg.includes(k));
  return sf.tg;
}
/* choix « avec » et choix « sans » (5.95) */
const tgSelInc = sf => tgSelFix(sf).filter(k => !sf.tgx.includes(k));
const tgSelExc = sf => tgSelFix(sf).filter(k => sf.tgx.includes(k));
/* ensembles de tags de chaque choix (une famille vaut tous ses tags) */
const tgSelSets = sel =>
  sel.map(k => new Set(k[0] === 't' ? [k.slice(2)] : tgList(k.slice(2)).map(x => x[0])));
const tgPass = (tags, sets, all, xs) =>
  !(xs && xs.some(S2 => tags.some(t => S2.has(t)))) &&
  (!sets.length || (all ? sets.every(S2 => tags.some(t => S2.has(t))) : sets.some(S2 => tags.some(t => S2.has(t)))));
const tgSelName = k => (k[0] === 't' ? (tgDefs()[k.slice(2)] || {}).n : (tgFams()[k.slice(2)] || {}).n) || '';
/* pastilles des choix actifs, panneau replié */
function tgActivePills(P, sf, inPanel) {
  const inc = tgSelInc(sf).length,
    pk = esc(P.o.key);
  return tgSelFix(sf)
    .map(k => {
      const no = sf.tgx.includes(k),
        n = tgSelName(k),
        pill = `<button class="pill tgsel${no ? ' no' : ''}" data-a="sptgrm" data-pk="${pk}" data-k="${esc(k)}" aria-label="Retirer le filtre ${no ? 'sans ' : ''}${esc(n)}"${k[0] === 't' ? ` style="--tgc:${tgHex(tgDefs()[k.slice(2)].c)}"` : ''}>${k[0] === 'f' ? ic('tag') : '<i class="tgdot"></i>'}${no ? 'Sans ' : ''}${esc(n)}${!no && !inPanel && sf.tgm && inc > 1 ? ' <small>(tous)</small>' : ''}${ic('x')}</button>`;
      // dans le panneau : ⇄ passe de « avec ce tag » à « sans ce tag », comme les autres pastilles
      return inPanel
        ? `<span class="tgpx">${pill}<button class="tginv" data-a="sptgx" data-pk="${pk}" data-k="${esc(k)}" aria-label="Inverser : ${no ? 'avec' : 'sans'} ${esc(n)}" title="Inverser : ${no ? 'avec' : 'sans'} ce tag">${ic('swap')}</button></span>`
        : pill;
    })
    .join('');
}
/* section « Mes tags » du panneau (5.84) : la pastille Avec un tag / Sans tag (tris), le bouton Choisir des tags,
   puis les tags choisis en pastilles retirables et Au moins un / Tous */
function tgPanelHTML(P, sf, tris) {
  const k = esc(P.o.key),
    sel = tgSelFix(sf);
  let h = `<div class="tris">${tris}<button class="btn tgchoose" data-a="tgcopen" data-pk="${k}">${ic('tag')}${sel.length ? 'Modifier les tags (' + sel.length + ')' : 'Choisir des tags…'}</button></div>`;
  if (sel.length) h += `<div class="pills tgchosen">${tgActivePills(P, sf, true)}</div>`;
  if (tgSelInc(sf).length > 1)
    h += `<div class="segm tgm" role="group" aria-label="Combiner les tags choisis"><button data-a="sptgm" data-pk="${k}" data-m="0" class="${sf.tgm ? '' : 'on'}" aria-pressed="${!sf.tgm}">Au moins un</button><button data-a="sptgm" data-pk="${k}" data-m="1" class="${sf.tgm ? 'on' : ''}" aria-pressed="${!!sf.tgm}">Tous</button></div>`;
  return h;
}

/* ---------- fenêtre : choisir des tags pour filtrer (5.84) ----------
   Recherche, familles repliables (« Toute la famille » choisit la famille entière), tags sans famille. Chaque
   case agit tout de suite sur la recherche derrière ; le nombre à droite : chansons avec les autres filtres. */
let TGC = null;
function tgChooseOpen(pk) {
  const P = PICKERS[pk];
  if (!P) return;
  const sel = tgSelFix(spSf(P)),
    few = tgList().length <= 8,
    open = new Set();
  for (const [fid] of tgFamList())
    if (few || sel.includes('f:' + fid) || tgList(fid).some(([id]) => sel.includes('t:' + id))) open.add(fid);
  open.add('');
  TGC = { pk, q: '', open };
  modal(
    `${mhead('Choisir des tags', 'Touche une fois : avec ce tag ; deux fois : sans ce tag')}<div class="srch tgq">${ic('search')}<input type="search" id="tgcq" placeholder="Chercher un tag" autocomplete="off" aria-label="Chercher un tag" maxlength="40"></div><div id="tgcl" class="tgcl"></div><div class="g2" style="margin-top:12px"><button class="big" data-a="tgcclr">Effacer</button><button class="big acc" data-a="mclose" id="tgcok">Terminé</button></div>`
  );
  $('#modal .card').classList.add('tgcard');
  tgChooseList();
}
function tgChooseList() {
  const el = $('#tgcl'),
    P = TGC && PICKERS[TGC.pk];
  if (!el || !P) return;
  const sf = spSf(P),
    sel = tgSelFix(sf),
    tc = spCompute(P).tcnt || {},
    q = norm(TGC.q.trim()),
    hit = ([, d]) => !q || norm(d.n).includes(q),
    box = on => `<span class="gsck">${on ? ic('check') : ''}</span>`,
    no = k => sf.tgx.includes(k),
    // toucher : avec ce tag, une deuxième fois : sans ce tag (5.95), une troisième : rien
    row = ([id, d], imp) => {
      const key = 't:' + id,
        on = sel.includes(key),
        x = on && no(key);
      return `<button class="tgcr${on ? (x ? ' on no' : ' on') : imp ? ' imp' : ''}" data-a="tgcpick" data-k="${esc(key)}" role="checkbox" aria-checked="${on ? (x ? 'mixed' : 'true') : 'false'}" aria-label="${esc(d.n)}${x ? ', sans ce tag' : ''}" style="--tgc:${tgHex(d.c)}">${x ? `<span class="gsck">${ic('x')}</span>` : box(on || imp)}<i class="tgdot"></i><span>${esc(d.n)}${x ? ' <em class="tgno">sans</em>' : ''}</span><small>${tc[key] || 0}</small></button>`;
    };
  let h = '';
  for (const [fid, f] of tgFamList()) {
    const all = tgList(fid),
      fhit = q && norm(f.n).includes(q),
      L = fhit ? all : all.filter(hit);
    if (q && !L.length) continue;
    const fk = 'f:' + fid,
      fon = sel.includes(fk),
      fno = fon && no(fk),
      open = !!q || TGC.open.has(fid),
      ns = all.filter(([id]) => sel.includes('t:' + id)).length;
    h += `<div class="tgcf"><button class="tgcft" data-a="tgcfold" data-f="${esc(fid)}" aria-expanded="${open}"${q ? ' disabled' : ''}>${ic(open ? 'down' : 'right')}<b>${esc(f.n)}</b><small>${fon ? 'toute la famille' : ns ? ns + ' sur ' + all.length : plural(all.length, 'tag')}</small></button><button class="tgcall${fon ? (fno ? ' on no' : ' on') : ''}" data-a="tgcpick" data-k="${esc(fk)}" role="checkbox" aria-checked="${fon ? (fno ? 'mixed' : 'true') : 'false'}" aria-label="Toute la famille ${esc(f.n)}${fno ? ', sans ces tags' : ''}, ${plural(tc[fk] || 0, 'chanson')}">${fno ? `<span class="gsck">${ic('x')}</span>` : box(fon)}${fno ? 'Sans la famille' : 'Toute la famille'} <small>${tc[fk] || 0}</small></button></div>`;
    if (open) h += `<div class="tgcg">${L.map(t => row(t, fon)).join('')}</div>`;
  }
  const loose = tgList('').filter(hit);
  if (loose.length) {
    if (tgFamList().length) h += `<div class="tgcf"><p class="tgcft"><b>Sans famille</b></p></div>`;
    h += `<div class="tgcg">${loose.map(t => row(t, false)).join('')}</div>`;
  }
  el.innerHTML = h || '<p class="sm tgempty">Aucun tag ne correspond.</p>';
  const ok = $('#tgcok');
  if (ok) ok.textContent = sel.length ? `Voir ${plural(P.rows.length, 'chanson')}` : 'Terminé';
}

/* ---------- fenêtre : tags d'une chanson ---------- */
let TGM = null;
function tgSongOpen(id) {
  const s = S.songs.get(id);
  if (!s || s._vis) return;
  TGM = { id, q: '' };
  modal(
    `${mhead('Tags', esc(lgTitle(s) || 'Sans titre'))}<p class="sm tgnote">Visibles par toi seul, sur toutes les versions de la chanson.</p><div class="srch tgq">${ic('search')}<input type="search" id="tgq" placeholder="Chercher ou créer un tag" autocomplete="off" aria-label="Chercher ou créer un tag" maxlength="40"></div><div id="tgml" class="tgml"></div><div class="g2" style="margin-top:12px"><button class="big" data-a="tgpage">Gérer mes tags</button><button class="big acc" data-a="mclose">Terminé</button></div>`
  );
  $('#modal .card').classList.add('tgcard');
  tgSongList();
}
function tgSongList() {
  const el = $('#tgml'),
    s = TGM && S.songs.get(TGM.id);
  if (!el || !s) return;
  const q = tgNorm(TGM.q),
    nq = norm(q),
    on = new Set(tgOf(s)),
    hit = ([, d]) => !nq || norm(d.n).includes(nq),
    row = ([id, d]) =>
      `<button class="spck tgck${on.has(id) ? ' on' : ''}" data-a="tgtog" data-k="${esc(id)}" role="checkbox" aria-checked="${on.has(id)}"><span class="gsck">${on.has(id) ? ic('check') : ''}</span>${tgPill(id)}</button>`;
  let h = '';
  if (q && !tgFind(q)) h += `<button class="btn tgnew" data-a="tgcreate">${ic('plus')}Créer « ${esc(q)} »</button>`;
  for (const [fid, f] of tgFamList()) {
    const L = tgList(fid).filter(hit);
    if (L.length) h += `<p class="msec">${esc(f.n)}</p><div class="tgcol">${L.map(row).join('')}</div>`;
  }
  const loose = tgList('').filter(hit);
  if (loose.length) h += `${tgFamList().length ? '<p class="msec">Sans famille</p>' : ''}<div class="tgcol">${loose.map(row).join('')}</div>`;
  if (!tgAny()) h += tgEmpty('Tape un nom ci-dessus, puis touche Créer.');
  else if (!h) h = '<p class="sm tgempty">Aucun tag ne correspond.</p>';
  el.innerHTML = h;
}
const tgEmpty = hint =>
  `<div class="tgempty"><span class="tgeic">${ic('tag')}</span><b>Pas encore de tag</b><span class="sm">${hint}</span><span class="tgeex"><i>en cours</i><i>couplet à revoir</i><i>à chanter ce soir</i></span></div>`;
function tgAfter() {
  if (S.view === 'song') {
    rSong();
    rTools();
  } else if (S.view === 'search') rSearch();
}

/* ---------- fenêtre : tags sur plusieurs chansons (recherche ⋯, menu d'une liste) ---------- */
let TGB = null;
function tgBulkOpen(o) {
  o = o || {};
  const first = tgList()[0];
  TGB = { tag: o.tag && tgDefs()[o.tag] ? o.tag : first ? first[0] : null, mode: 'add', sel: new Set(), list: o.list || null, pk: { sf: null, open: false }, q: '' };
  if (TGB.list) for (const fam of TGB.list.songIds) {
    const v = listSong(TGB.list, fam);
    if (v) TGB.sel.add(v.id);
  }
  closeModal();
  tgBulkRender();
}
function tgBulkKeep(s) {
  if (s._demo || s._vis || !TGB) return false;
  const fam = s.fam || famOf(s.id);
  if (TGB.list) return TGB.list.songIds.includes(fam) && listSong(TGB.list, fam) === s;
  const r = famVersion(fam, spaceCur());
  return !!r && r.s === s;
}
const tgBulkCan = s => !!(TGB && TGB.tag && s) && tgOf(s).includes(TGB.tag) === (TGB.mode === 'rm');
function tgBulkRender() {
  if (!TGB) return;
  if (TGB.tag && !tgDefs()[TGB.tag]) TGB.tag = null;
  const add = TGB.mode === 'add',
    tn = TGB.tag ? tgDefs()[TGB.tag].n : '',
    chips = tgList()
      .map(
        ([id, d]) =>
          `<button class="tri tgch${id === TGB.tag ? ' on' : ''}" data-a="tgbtag" data-k="${esc(id)}" aria-pressed="${id === TGB.tag}" style="--tgc:${tgHex(d.c)}"><i class="tgdot"></i><span>${esc(d.n)}</span></button>`
      )
      .join('');
  modal(
    `${mhead('Tags sur plusieurs chansons', TGB.list ? 'Chansons de « ' + esc(TGB.list.name) + ' »' : '')}<p class="msec" style="margin-top:0">Tag</p><div class="tris tgbchips">${chips}</div><div class="row tgbnew"><input type="text" id="tgbn" placeholder="Nouveau tag" maxlength="40" autocomplete="off" aria-label="Nom du nouveau tag"><button class="btn" data-a="tgbnew">${ic('plus')}Créer</button></div><div class="segm tgbm" role="group" aria-label="Ajouter ou retirer"><button data-a="tgbmode" data-m="add" class="${add ? 'on' : ''}" aria-pressed="${add}">Ajouter</button><button data-a="tgbmode" data-m="rm" class="${add ? '' : 'on'}" aria-pressed="${!add}">Retirer</button></div><div id="tgbk" class="gsres gspk"></div><button class="big w acc" style="margin-top:12px" id="tgbgo" data-a="tgbgo" disabled></button>`
  );
  $('#modal .card').classList.add('gscard', 'colcard', 'tgcard');
  TGB.P = songPicker({
    key: 'tgb',
    root: $('#tgbk'),
    mode: 'check',
    q: TGB.q,
    label: 'Chercher une chanson',
    state: TGB.pk,
    sel: TGB.sel,
    sections: [
      { label: !TGB.tag ? 'Chansons' : add ? 'Sans « ' + tn + ' »' : 'Avec « ' + tn + ' »' },
      { label: add ? 'Ont déjà « ' + tn + ' »' : 'Sans « ' + tn + ' »', fold: true }
    ],
    keep: tgBulkKeep,
    pre: s => (!TGB.tag || tgBulkCan(s) ? 0 : 1),
    sendable: tgBulkCan,
    onQ: q => (TGB.q = q),
    onSel: () => tgBulkChrome(),
    head: P => {
      const ok = P.rows.filter(x => tgBulkCan(x.s)),
        all = ok.length && ok.every(x => TGB.sel.has(x.s.id));
      setTimeout(tgBulkChrome, 0);
      return `<div class="row gsall"><button class="linkb" data-a="tgball"${ok.length ? '' : ' hidden'}>${all ? 'Tout désélectionner' : 'Tout sélectionner'}</button><span class="sm" id="tgbcnt"></span></div>`;
    }
  });
  TGB.P.render();
  tgBulkChrome();
}
function tgBulkChrome() {
  const b = $('#tgbgo');
  if (!TGB || !b) return;
  const n = [...TGB.sel].filter(id => tgBulkCan(S.songs.get(id))).length,
    c = $('#tgbcnt'),
    tn = TGB.tag ? tgDefs()[TGB.tag].n : '';
  if (c) c.textContent = n ? plural(n, 'chanson') + ' cochée' + (n > 1 ? 's' : '') : '';
  b.disabled = !n;
  b.textContent = !TGB.tag
    ? 'Choisis ou crée un tag'
    : n
      ? TGB.mode === 'add'
        ? `Ajouter « ${tn} » à ${plural(n, 'chanson')}`
        : `Retirer « ${tn} » de ${plural(n, 'chanson')}`
      : TGB.mode === 'add'
        ? 'Coche les chansons à taguer'
        : 'Coche les chansons à détaguer';
}
async function tgBulkRun() {
  if (!TGB || !TGB.tag) return;
  const id = TGB.tag,
    add = TGB.mode === 'add',
    L = [...TGB.sel].map(x => S.songs.get(x)).filter(s => tgBulkCan(s));
  for (const s of L) await tgSetSong(s, add ? [...(s.tg || []), id] : (s.tg || []).filter(x => x !== id));
  const tn = tgDefs()[id].n;
  TGB = null;
  closeModal();
  toast(add ? `« ${tn} » ajouté à ${plural(L.length, 'chanson')}` : `« ${tn} » retiré de ${plural(L.length, 'chanson')}`);
  render();
}

/* ---------- Plus › Bibliothèque › Mes tags (refonte 5.83) ----------
   Champ « Chercher ou créer un tag » qui filtre la page en direct (Entrée : ouvre le tag tapé, ou le crée), bouton
   « + Famille » à côté. Chaque famille est une carte repliable (état gardé sur l'appareil, sb.tgfold), « Sans famille »
   en dernier. Poignée ⠿ : glisser un tag change son ordre ou sa famille (lâché sur une autre carte, même repliée) ;
   glisser une famille change l'ordre des familles. Toucher un tag ouvre sa page (sous-page « tag », tgTagRender). */
let TGP_Q = '',
  TGP_NEW = null;
const TG_LOOSE = '_'; // carte « Sans famille »
const TG_FOLD = new Set(
  (() => {
    try {
      const v = JSON.parse(localStorage.getItem('sb.tgfold') || '[]');
      return Array.isArray(v) ? v : [];
    } catch (e) {
      return [];
    }
  })()
);
function tgFoldSave() {
  try {
    localStorage.setItem('sb.tgfold', JSON.stringify([...TG_FOLD].slice(-60)));
  } catch (e) {}
}
/* chansons (familles) de chaque tag, en un seul passage */
function tgCounts() {
  const C = {};
  for (const s of S.songs.values()) {
    if (s._demo || !Array.isArray(s.tg)) continue;
    const fam = s.fam || famOf(s.id);
    for (const id of s.tg) (C[id] = C[id] || new Set()).add(fam);
  }
  return C;
}
const tgGrip = `<span class="tggrip" aria-hidden="true" title="Glisser pour changer l’ordre">${ic('grip')}</span>`;
function tgPageHTML() {
  return `<div class="tgtop"><div class="srch">${ic('search')}<input type="search" id="tgpq" value="${esc(TGP_Q)}" placeholder="Chercher ou créer un tag" maxlength="40" autocomplete="off" aria-label="Chercher ou créer un tag"></div></div><div id="tgpl">${tgPageList()}</div><p class="sm tgfoot">Visibles par toi seul, même sur les chansons d’un groupe ou du catalogue. Pose-les depuis une chanson (menu ⋯ › Tags) ou sur plusieurs chansons à la fois (menu ⋯ de la recherche ou d’une liste).</p>`;
}
function tgPageList() {
  const q = tgNorm(TGP_Q),
    nq = norm(q),
    fams = tgFamList(),
    C = tgCounts(),
    hit = ([, d]) => !nq || norm(d.n).includes(nq),
    nb = id => (C[id] ? C[id].size : 0),
    row = ([id]) => {
      const n = nb(id);
      return `<div class="tgr${id === TGP_NEW ? ' tgnewly' : ''}" data-k="${esc(id)}">${nq ? '' : tgGrip}<button class="tgro" data-a="tgopenp" data-k="${esc(id)}">${tgPill(id)}<small>${n ? plural(n, 'chanson') : 'aucune chanson'}</small>${ic('right')}</button></div>`;
    },
    card = (fk, name, all, L) => {
      const fam = fk !== TG_LOOSE,
        open = !!nq || !TG_FOLD.has(fk),
        songs = new Set();
      for (const [id] of all) if (C[id]) C[id].forEach(x => songs.add(x));
      const sub = (all.length ? plural(all.length, 'tag') : 'aucun tag') + (songs.size ? ' · ' + plural(songs.size, 'chanson') : ''),
        dots = open ? '' : `<span class="tgdots">${all.slice(0, 10).map(([, d]) => `<i style="--tgc:${tgHex(d.c)}"></i>`).join('')}</span>`,
        head = fams.length
          ? `<div class="tgfh">${fam && !nq ? tgGrip : ''}<button class="tgft" data-a="tgfold" data-f="${esc(fk)}" aria-expanded="${open}"${nq ? ' disabled' : ''}>${ic(open ? 'down' : 'right')}<span class="tgfn"><b>${esc(name)}</b><small>${sub}</small></span>${dots}</button>${fam ? `<button class="ib" data-a="tgfedit" data-k="${esc(fk)}" aria-label="Options de la famille ${esc(name)}">${ic('dots')}</button>` : ''}</div>`
          : '';
      return `<div class="card2 tgfam${open ? '' : ' fold'}" data-f="${esc(fk)}">${head}${open ? `<div class="tgfl">${L.length ? L.map(row).join('') : `<p class="sm tgdz">${fam ? 'Glisse un tag ici (poignée ⠿) pour le ranger dans cette famille.' : 'Tous tes tags sont rangés dans une famille.'}</p>`}</div>` : ''}</div>`;
    };
  if (!tgAny() && !fams.length)
    return (q ? `<button class="btn tgnew" data-a="tgpnew">${ic('plus')}Créer le tag « ${esc(q)} »</button>` : '') + tgEmpty('Tape un nom dans le champ ci-dessus, puis Entrée.') + tgFamAdd(nq);
  let h = q && !tgFind(q) ? `<button class="btn tgnew" data-a="tgpnew">${ic('plus')}Créer le tag « ${esc(q)} »</button>` : '';
  for (const [fid, f] of fams) {
    const all = tgList(fid),
      L = all.filter(hit);
    if (nq && !L.length) continue;
    h += card(fid, f.n, all, L);
  }
  const loose = tgList(''),
    Ll = loose.filter(hit);
  if (Ll.length || (!nq && fams.length)) h += card(TG_LOOSE, 'Sans famille', loose, Ll);
  if (nq && !h.includes('tgfam')) h += '<p class="sm tgempty">Aucun tag ne correspond.</p>';
  return h + tgFamAdd(nq);
}
/* « + Nouvelle famille », sous les cartes (caché pendant une recherche) */
const tgFamAdd = nq => (nq ? '' : `<button class="tgfadd" data-a="tgpfam">${ic('plus')}Nouvelle famille</button>`);
const tgPageSub = () => {
  const n = Object.keys(tgDefs()).length,
    f = tgFamList().length;
  return n ? plural(n, 'tag') + (f ? ' · ' + plural(f, 'famille') : '') : 'Aucun tag';
};
const TG_BACK = { biblio: 'Bibliothèque', search: 'Recherche', song: 'Chanson', list: 'Liste' };
function tgRefresh() {
  if (S.view === 'mset' && (S.moreSec === 'tags' || S.moreSec === 'tag')) render();
}
/* redessine seulement la liste (le champ garde le focus) */
function tgPageListUpd() {
  const el = $('#tgpl');
  if (el) el.innerHTML = tgPageList();
}

/* ---------- glisser-déposer des tags et des familles ---------- */
let TGD = null;
function tgdMove() {
  const g = TGD;
  g.it.style.transform = `translateY(${g.y - g.y0 + window.scrollY - g.s0}px)`;
  $$('#tgpl .tgdrop').forEach(x => x.classList.remove('tgdrop'));
  let best = null,
    bd = Infinity;
  const near = (el, t) => {
    const r = el.getBoundingClientRect(),
      d = Math.max(r.top - g.y, 0, g.y - r.bottom);
    if (d < bd) {
      bd = d;
      best = { el, r, t };
    }
  };
  if (g.kind === 'f') $$('#tgpl > .tgfam').forEach(el => el !== g.it && el.dataset.f !== TG_LOOSE && near(el, 'f'));
  else
    $$('#tgpl > .tgfam').forEach(c => {
      const rows = [...c.querySelectorAll('.tgr')].filter(x => x !== g.it);
      if (!rows.length || c.classList.contains('fold')) return near(c, 'c');
      rows.forEach(x => near(x, 'r'));
      const h = c.querySelector('.tgfh');
      if (h) near(h, 'h');
    });
  g.to = null;
  g.line.hidden = true;
  if (!best) return;
  const line = (top, r) => {
    Object.assign(g.line.style, { top: top - 1.5 + 'px', left: r.left + 'px', width: r.width + 'px' });
    g.line.hidden = false;
  };
  if (best.t === 'f') {
    const after = g.y > best.r.top + best.r.height / 2,
      L = $$('#tgpl > .tgfam').filter(x => x !== g.it && x.dataset.f !== TG_LOOSE);
    g.to = { i: L.indexOf(best.el) + (after ? 1 : 0) };
    line((after ? best.r.bottom : best.r.top) + (after ? 6 : -6), best.r);
    return;
  }
  const c = best.el.closest('.tgfam'),
    fk = c.dataset.f;
  if (best.t === 'c') {
    c.classList.add('tgdrop');
    g.to = { fk, i: -1 };
  } else if (best.t === 'h') {
    const first = [...c.querySelectorAll('.tgr')].find(x => x !== g.it);
    g.to = { fk, i: 0 };
    line(first.getBoundingClientRect().top, first.getBoundingClientRect());
  } else {
    const after = g.y > best.r.top + best.r.height / 2,
      rows = [...c.querySelectorAll('.tgr')].filter(x => x !== g.it);
    g.to = { fk, i: rows.indexOf(best.el) + (after ? 1 : 0) };
    line(after ? best.r.bottom : best.r.top, best.r);
  }
}
function tgdTick() {
  const g = TGD;
  if (!g) return;
  const z = 64,
    v = g.y < z ? -Math.ceil(((z - g.y) / z) * 14) : g.y > innerHeight - z ? Math.ceil(((g.y - (innerHeight - z)) / z) * 14) : 0;
  if (v) {
    window.scrollBy(0, v);
    tgdMove();
  }
  g.raf = requestAnimationFrame(tgdTick);
}
function tgdEnd(ok) {
  const g = TGD;
  TGD = null;
  if (!g) return;
  cancelAnimationFrame(g.raf);
  g.it.classList.remove('pdgon');
  g.it.style.transform = '';
  document.body.classList.remove('pdg');
  g.line.remove();
  $$('#tgpl .tgdrop').forEach(x => x.classList.remove('tgdrop'));
  if (ok && g.to) tgDrop(g.kind, g.id, g.to);
}
/* applique un déplacement : famille à la place i, ou tag dans la carte fk à la place i (-1 : à la fin) */
function tgDrop(kind, id, to) {
  if (kind === 'f') {
    const old = tgFamList().map(x => x[0]),
      L = old.filter(x => x !== id);
    L.splice(Math.max(0, Math.min(to.i, L.length)), 0, id);
    if (L.join() === old.join()) return;
    const F = { ...tgFams() };
    L.forEach((k, n) => (F[k] = { ...F[k], o: n + 1 }));
    S.prefs.tgFam = F;
    tgSaveDefs();
    toast('Famille déplacée');
  } else {
    const d = tgDefs()[id];
    if (!d) return;
    const f = to.fk === TG_LOOSE ? '' : tgFams()[to.fk] ? to.fk : '',
      was = tgFamOf(d) || '',
      old = tgList(f).map(x => x[0]),
      L = old.filter(x => x !== id);
    L.splice(to.i < 0 ? L.length : Math.min(to.i, L.length), 0, id);
    if (f === was && L.join() === old.join()) return;
    const D = { ...tgDefs() };
    D[id] = { ...D[id] };
    if (f) D[id].f = f;
    else delete D[id].f;
    L.forEach((k, n) => (D[k] = { ...D[k], o: n + 1 }));
    S.prefs.tgDef = D;
    tgSaveDefs();
    if (f !== was) {
      if (f && TG_FOLD.delete(f)) tgFoldSave(); // carte repliée : on la déplie pour montrer où le tag est allé
      toast(f ? `« ${d.n} » rangé dans « ${tgFams()[f].n} »` : `« ${d.n} » n’a plus de famille`);
    } else toast('Tag déplacé');
  }
  tgRefresh();
}
document.addEventListener('pointerdown', e => {
  if (TGD || S.view !== 'mset' || S.moreSec !== 'tags' || (e.pointerType === 'mouse' && e.button !== 0)) return;
  const t = e.target.closest && e.target.closest('#tgpl .tggrip');
  if (!t) return;
  e.preventDefault();
  const row = t.closest('.tgr'),
    it = row || t.closest('.tgfam'),
    line = document.createElement('div');
  line.id = 'pdgl';
  line.className = 'y';
  line.hidden = true;
  document.body.appendChild(line);
  TGD = { kind: row ? 't' : 'f', id: row ? row.dataset.k : it.dataset.f, it, line, pid: e.pointerId, y0: e.clientY, y: e.clientY, s0: window.scrollY };
  it.classList.add('pdgon');
  document.body.classList.add('pdg');
  if (navigator.vibrate) navigator.vibrate(12);
  tgdMove();
  TGD.raf = requestAnimationFrame(tgdTick);
});
document.addEventListener('pointermove', e => {
  if (!TGD || e.pointerId !== TGD.pid) return;
  TGD.y = e.clientY;
  e.preventDefault();
  tgdMove();
});
document.addEventListener(
  'touchmove',
  e => {
    if (TGD) e.preventDefault();
  },
  { passive: false }
);
document.addEventListener('contextmenu', e => {
  if (TGD) e.preventDefault();
});
document.addEventListener('pointerup', e => TGD && e.pointerId === TGD.pid && tgdEnd(true));
document.addEventListener('pointercancel', e => TGD && e.pointerId === TGD.pid && tgdEnd(false));
document.addEventListener('keydown', e => {
  if (TGD && e.key === 'Escape') tgdEnd(false);
});

/* ---------- page d'un tag : ses chansons (une version par chanson, celle de l'espace choisi) ---------- */
let TGV_P = null,
  TGV_UNDO = null;
const tgvState = { sf: null, open: false };
function tgTagSongs(id) {
  const seen = new Set(),
    R = [];
  for (const s of S.songs.values()) {
    if (s._demo || s._vis || !Array.isArray(s.tg) || !s.tg.includes(id)) continue;
    const fam = s.fam || famOf(s.id);
    if (seen.has(fam)) continue;
    seen.add(fam);
    const r = famVersion(fam, spaceCur());
    R.push(r && r.s && !r.s._demo && !r.s._vis && tgOf(r.s).includes(id) ? r.s : s);
  }
  return R;
}
function tgvPicker() {
  if (TGV_P) return TGV_P;
  TGV_P = songPicker({
    key: 'tgv',
    root: null,
    mode: 'open',
    inputId: 'tgvq',
    label: 'Chercher dans les chansons du tag',
    placeholder: 'Chercher dans ces chansons',
    state: tgvState,
    src: () => (S.tgCur ? tgTagSongs(S.tgCur) : []),
    after: s => `<button class="ib tgvx" data-a="tgvrm" data-id="${esc(s.id)}" aria-label="Retirer le tag de cette chanson" title="Retirer le tag">${ic('x')}</button>`,
    onOpen: id => openSong(id),
    empty: () =>
      `<li class="empty" style="display:block;border:0"><p class="b1">${tgTagSongs(S.tgCur).length ? 'Aucune chanson ne correspond' : 'Aucune chanson n’a encore ce tag'}</p><p class="sm">Touche « Ajouter des chansons », ou pose le tag depuis une chanson (menu ⋯ › Tags).</p></li>`
  });
  return TGV_P;
}
function tgTagRender() {
  const id = S.tgCur,
    d = tgDefs()[id],
    v = $('#v-mset');
  if (!d) {
    S.moreSec = 'tags';
    return rMoreSec();
  }
  sbUndock();
  const fid = tgFamOf(d),
    n = tgTagSongs(id).length,
    P = tgvPicker();
  if (P._tag !== id) {
    P._tag = id;
    P.q = '';
    P.limit = P.o.limit || 200;
  }
  v.innerHTML = `<button class="btn back" data-a="goback">${ic('back')}Mes tags</button><div class="tgvh" style="--tgc:${tgHex(d.c)}"><h1><i class="tgdot"></i><span>${esc(d.n)}</span></h1><button class="ib" data-a="tgedit" data-k="${esc(id)}" aria-label="Modifier le tag" title="Modifier le tag">${ic('edit')}</button></div><p class="sm tgvsub">${fid ? 'Famille « ' + esc(tgFams()[fid].n) + ' » · ' : ''}${n ? plural(n, 'chanson') : 'aucune chanson'}</p><button class="btn acc tgvadd" data-a="tgvadd" data-k="${esc(id)}">${ic('plus')}Ajouter des chansons</button><div id="tgvk"></div>`;
  P.o.root = $('#tgvk');
  P.render();
}

/* fenêtre d'un tag : nom, couleur, famille, fusion, suppression (l'ordre se change en glissant, page Mes tags) */
function tgEditOpen(id) {
  const d = tgDefs()[id];
  if (!d) return;
  const fid = tgFamOf(d),
    others = tgList().filter(([k]) => k !== id),
    n = tgCount(id);
  modal(
    `${mhead('Tag', esc(d.n))}<p class="msec" style="margin-top:0">Nom</p><div class="row"><input type="text" id="tgen" data-k="${esc(id)}" value="${esc(d.n)}" maxlength="40" autocomplete="off" aria-label="Nom du tag" style="flex:1"><button class="btn acc" data-a="tgeren" data-k="${esc(id)}">Renommer</button></div>
    <p class="msec">Couleur</p><div class="tgsw" role="group" aria-label="Couleur">${PC_SET.map(([c, l, x]) => `<button class="${c === d.c ? 'on' : ''}" data-a="tgecol" data-k="${esc(id)}" data-c="${c}" style="--tgc:${x}" aria-label="${l}" aria-pressed="${c === d.c}" title="${l}"></button>`).join('')}</div>
    <p class="msec">Famille</p><div class="spsp tgfp" role="group" aria-label="Famille"><button class="${fid ? '' : 'on'}" data-a="tgefam" data-k="${esc(id)}" data-f="" aria-pressed="${!fid}">Aucune</button>${tgFamList().map(([f, x]) => `<button class="${f === fid ? 'on' : ''}" data-a="tgefam" data-k="${esc(id)}" data-f="${esc(f)}" aria-pressed="${f === fid}">${esc(x.n)}</button>`).join('')}</div>
    ${others.length ? `<p class="msec">Fusionner</p><p class="sm">Les chansons de « ${esc(d.n)} » prennent le tag choisi, puis « ${esc(d.n)} » disparaît.</p><div class="row"><select id="tgemg" aria-label="Fusionner avec">${others.map(([k, x]) => `<option value="${esc(k)}">${esc(x.n)}</option>`).join('')}</select><button class="btn" data-a="tgemerge" data-k="${esc(id)}">Fusionner</button></div>` : ''}
    <div class="g2" style="margin-top:16px"><button class="big dan" data-a="tgedel" data-k="${esc(id)}">${ic('trash')}Supprimer</button><button class="big" data-a="mclose">Fermer</button></div><p class="sm" style="margin-top:6px">${n ? 'Porté par ' + plural(n, 'chanson') + '.' : 'Porté par aucune chanson.'}</p>`
  );
  $('#modal .card').classList.add('tgcard');
}
/* fenêtre d'une famille : nom, nouveau tag dedans, suppression */
function tgFamEditOpen(fid) {
  const f = tgFams()[fid];
  if (!f) return;
  const n = tgList(fid).length;
  modal(
    `${mhead('Famille', esc(f.n))}<p class="msec" style="margin-top:0">Nom</p><div class="row"><input type="text" id="tgfn" data-k="${esc(fid)}" value="${esc(f.n)}" maxlength="40" autocomplete="off" aria-label="Nom de la famille" style="flex:1"><button class="btn acc" data-a="tgfren" data-k="${esc(fid)}">Renommer</button></div>
    <p class="msec">Nouveau tag dans la famille</p><div class="row"><input type="text" id="tgft" placeholder="Nom du tag" maxlength="40" autocomplete="off" aria-label="Nom du nouveau tag" style="flex:1" data-k="${esc(fid)}"><button class="btn" data-a="tgfnew" data-k="${esc(fid)}">${ic('plus')}Créer</button></div>
    <div class="g2" style="margin-top:16px"><button class="big dan" data-a="tgfdel" data-k="${esc(fid)}">${ic('trash')}Supprimer</button><button class="big" data-a="mclose">Fermer</button></div><p class="sm" style="margin-top:6px">${n ? `Supprimer la famille garde ses ${plural(n, 'tag')}, sans famille.` : 'Aucun tag dans cette famille.'}</p>`
  );
  $('#modal .card').classList.add('tgcard');
}
/* fenêtre « Nouvelle famille » */
function tgFamNewOpen() {
  const q = tgNorm(TGP_Q);
  modal(
    `${mhead('Nouvelle famille')}<p class="sm" style="margin-top:0">Une famille regroupe des tags (par exemple « À travailler » pour « couplet à revoir » et « paroles non complètes ») : la choisir dans les filtres revient à choisir tous ses tags.</p><div class="row" style="margin-top:10px"><input type="text" id="tgpf" value="${esc(q && !tgFind(q) ? q : '')}" placeholder="Nom de la famille" maxlength="40" autocomplete="off" aria-label="Nom de la nouvelle famille" style="flex:1"><button class="btn acc" data-a="tgpfamok">${ic('plus')}Créer</button></div>`
  );
  $('#modal .card').classList.add('tgcard');
  setTimeout(() => {
    const i = $('#tgpf');
    if (i) i.focus();
  }, 50);
}

/* ---------- saisie ---------- */
document.addEventListener('input', e => {
  if (e.target.id === 'tgq' && TGM) {
    TGM.q = e.target.value;
    tgSongList();
  } else if (e.target.id === 'tgcq' && TGC) {
    TGC.q = e.target.value;
    tgChooseList();
  } else if (e.target.id === 'tgpq') {
    TGP_Q = e.target.value;
    TGP_NEW = null;
    tgPageListUpd();
  }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target || !e.target.id) return;
  const a = { tgq: 'tgcreate', tgbn: 'tgbnew', tgpq: 'tgpenter', tgpf: 'tgpfamok', tgft: 'tgfnew', tgen: 'tgeren', tgfn: 'tgfren' }[e.target.id];
  if (!a) return;
  e.preventDefault();
  if (a === 'tgcreate') {
    // Entrée : crée le tag tapé, ou coche le seul qui correspond
    const q = tgNorm(TGM && TGM.q);
    if (!q) return;
    const ex = tgFind(q);
    if (ex) A.tgtog({ dataset: { k: ex } }, true);
    else A.tgcreate();
    return;
  }
  A[a](e.target);
});

/* ---------- actions ---------- */
Object.assign(A, {
  tgopen: () => {
    const s = cur();
    closeModal();
    if (s) tgSongOpen(s.id);
  },
  tgtog: async (b, clear) => {
    const s = TGM && S.songs.get(TGM.id),
      id = b.dataset.k;
    if (!s || !tgDefs()[id]) return;
    const L = tgOf(s);
    if (!L.includes(id) && L.length >= TG_SONG_MAX) return toast(`${TG_SONG_MAX} tags au plus par chanson`);
    await tgSetSong(s, L.includes(id) ? L.filter(x => x !== id) : [...L, id]);
    if (clear === true) {
      TGM.q = '';
      const q = $('#tgq');
      if (q) q.value = '';
    }
    tgSongList();
    tgAfter();
  },
  tgcreate: async () => {
    const s = TGM && S.songs.get(TGM.id),
      id = tgCreate(TGM && TGM.q);
    if (!s || !id) return;
    if (!tgOf(s).includes(id)) await tgSetSong(s, [...tgOf(s), id]);
    TGM.q = '';
    const q = $('#tgq');
    if (q) {
      q.value = '';
      q.focus();
    }
    tgSongList();
    tgAfter();
  },
  tgbulk: () => tgBulkOpen({}),
  tglist: () => {
    const l = S.lists.get(S.curList);
    closeModal();
    if (l) tgBulkOpen({ list: l });
  },
  tgbtag: b => {
    if (!TGB) return;
    TGB.tag = b.dataset.k;
    tgBulkRender();
  },
  tgbnew: () => {
    const i = $('#tgbn'),
      id = TGB && i && tgCreate(i.value);
    if (!id) return;
    TGB.tag = id;
    tgBulkRender();
  },
  tgbmode: b => {
    if (!TGB) return;
    TGB.mode = b.dataset.m === 'rm' ? 'rm' : 'add';
    tgBulkRender();
  },
  tgball: () => {
    const P = TGB && TGB.P;
    if (!P) return;
    const ok = P.rows.filter(x => tgBulkCan(x.s)),
      all = ok.length && ok.every(x => TGB.sel.has(x.s.id));
    for (const x of ok) all ? TGB.sel.delete(x.s.id) : TGB.sel.add(x.s.id);
    P.update();
    tgBulkChrome();
  },
  tgbgo: () => tgBulkRun(),
  tgpage: () => {
    closeModal();
    S.tgFrom = S.view === 'mset' ? 'biblio' : S.view;
    const dej = S.view === 'mset';
    S.moreSec = 'tags';
    show('mset');
    if (dej) history.pushState({ v: 'mset', sec: 'tags' }, '');
  },
  tgpnew: () => {
    const id = tgCreate(TGP_Q);
    if (!id) return;
    TGP_Q = '';
    TGP_NEW = id;
    const d = tgDefs()[id];
    toast(`Tag « ${d.n} » créé`);
    tgRefresh();
    const r = $(`#tgpl .tgr[data-k="${id}"]`);
    if (r) r.scrollIntoView({ block: 'nearest' });
    const i = $('#tgpq');
    if (i) i.focus();
  },
  // Entrée dans le champ : ouvre le tag qui porte ce nom, sinon le crée
  tgpenter: () => {
    const q = tgNorm(TGP_Q);
    if (!q) return;
    const ex = tgFind(q);
    if (ex) {
      TGP_Q = '';
      A.tgopenp({ dataset: { k: ex } });
    } else A.tgpnew();
  },
  tgpfam: () => tgFamNewOpen(),
  tgpfamok: () => {
    const i = $('#tgpf'),
      id = i && tgFamCreate(i.value);
    if (!id) return;
    closeModal();
    if (norm(tgNorm(TGP_Q)) === norm(tgFams()[id].n)) TGP_Q = '';
    toast(`Famille « ${tgFams()[id].n} » créée`);
    tgRefresh();
  },
  tgfold: b => {
    const k = b.dataset.f;
    if (TG_FOLD.has(k)) TG_FOLD.delete(k);
    else TG_FOLD.add(k);
    tgFoldSave();
    tgPageListUpd();
  },
  tgopenp: b => {
    const id = b.dataset.k;
    if (!tgDefs()[id]) return;
    S.tgCur = id;
    S.moreSec = 'tag';
    show('mset');
    history.pushState({ v: 'mset', sec: 'tag' }, '');
  },
  tgvadd: b => tgBulkOpen({ tag: b.dataset.k }),
  tgvrm: async b => {
    const s = S.songs.get(b.dataset.id),
      id = S.tgCur,
      d = tgDefs()[id];
    if (!s || !d) return;
    await tgSetSong(s, tgOf(s).filter(x => x !== id));
    TGV_UNDO = { sid: s.id, id };
    toastAct(`« ${d.n} » retiré de « ${lgTitle(s) || 'Sans titre'} »`, 'Annuler', 'tgvundo');
    tgRefresh();
  },
  tgvundo: async () => {
    const u = TGV_UNDO,
      s = u && S.songs.get(u.sid);
    TGV_UNDO = null;
    $('#toast').hidden = true;
    if (!s || !tgDefs()[u.id]) return;
    if (!tgOf(s).includes(u.id)) await tgSetSong(s, [...tgOf(s), u.id]);
    tgRefresh();
  },
  tgfnew: () => {
    const i = $('#tgft'),
      fid = i && i.dataset.k;
    if (!i || !tgFams()[fid]) return;
    const n = tgNorm(i.value);
    if (!n) return;
    const ex = tgFind(n),
      id = ex || tgCreate(n, fid);
    if (!id) return;
    if (ex) {
      if (tgFamOf(tgDefs()[ex]) !== fid) tgPatch(ex, { f: fid });
      toast(`« ${tgDefs()[ex].n} » existait déjà : rangé dans « ${tgFams()[fid].n} »`);
    } else toast(`Tag « ${n} » créé dans « ${tgFams()[fid].n} »`);
    TG_FOLD.delete(fid);
    tgFoldSave();
    tgFamEditOpen(fid);
    tgRefresh();
  },
  tgedit: b => tgEditOpen(b.dataset.k),
  tgfedit: b => tgFamEditOpen(b.dataset.k),
  tgeren: b => {
    const id = b.dataset.k,
      n = tgNorm(($('#tgen') || {}).value);
    if (!n) return toast('Donne un nom au tag');
    const ex = tgFind(n);
    if (ex && ex !== id) return toast('Un autre tag porte déjà ce nom : fusionne-les plutôt');
    tgPatch(id, { n });
    tgEditOpen(id);
    tgRefresh();
  },
  tgecol: b => {
    tgPatch(b.dataset.k, { c: b.dataset.c });
    tgEditOpen(b.dataset.k);
    tgRefresh();
  },
  tgefam: b => {
    tgPatch(b.dataset.k, { f: b.dataset.f || '' });
    tgEditOpen(b.dataset.k);
    tgRefresh();
  },
  tgemerge: b => {
    const a = b.dataset.k,
      to = ($('#tgemg') || {}).value,
      da = tgDefs()[a],
      dt = tgDefs()[to];
    if (!da || !dt) return;
    ask(`Fusionner « ${da.n} » dans « ${dt.n} » ? Les chansons de « ${da.n} » prennent « ${dt.n} ».`, 'Fusionner', async () => {
      const n = await tgMerge(a, to);
      toast(`« ${da.n} » fusionné dans « ${dt.n} »` + (n ? ` · ${plural(n, 'chanson')}` : ''));
      if (S.moreSec === 'tag' && S.tgCur === a) S.tgCur = to; // page du tag fusionné : on passe à celle du tag gardé
      tgRefresh();
    }, false);
  },
  tgedel: b => {
    const id = b.dataset.k,
      d = tgDefs()[id];
    if (!d) return;
    const n = tgCount(id);
    ask(`Supprimer le tag « ${d.n} » ?${n ? ` Il sera retiré de ${plural(n, 'chanson')}.` : ''}`, 'Supprimer', async () => {
      await tgDelete(id);
      toast(`Tag « ${d.n} » supprimé`);
      if (S.view === 'mset' && S.moreSec === 'tag' && S.tgCur === id) history.back(); // retour à Mes tags
      else tgRefresh();
    });
  },
  tgfren: b => {
    const fid = b.dataset.k,
      n = tgNorm(($('#tgfn') || {}).value);
    if (!n || !tgFams()[fid]) return;
    S.prefs.tgFam = { ...tgFams(), [fid]: { ...tgFams()[fid], n } };
    tgSaveDefs();
    tgFamEditOpen(fid);
    tgRefresh();
  },
  tgfdel: b => {
    const fid = b.dataset.k,
      f = tgFams()[fid];
    if (!f) return;
    ask(`Supprimer la famille « ${f.n} » ? Ses tags restent, sans famille.`, 'Supprimer', () => {
      const D = { ...tgDefs() };
      for (const id of Object.keys(D)) if (D[id].f === fid) {
        D[id] = { ...D[id] };
        delete D[id].f;
      }
      const F = { ...tgFams() };
      delete F[fid];
      S.prefs.tgDef = D;
      S.prefs.tgFam = F;
      tgSaveDefs();
      tgRefresh();
    });
  },
  /* filtre de la recherche */
  sptg: b => {
    const P = spOf(b);
    if (!P) return;
    const sf = spSf(P),
      sel = tgSelFix(sf),
      k = b.dataset.k;
    sf.tg = sel.includes(k) ? sel.filter(x => x !== k) : [...sel, k];
    spSave(P);
  },
  sptgm: b => {
    const P = spOf(b);
    if (!P) return;
    spSf(P).tgm = b.dataset.m === '1' ? 1 : 0;
    spSave(P);
  },
  sptgrm: b => {
    const P = spOf(b);
    if (!P) return;
    const sf = spSf(P);
    sf.tg = tgSelFix(sf).filter(x => x !== b.dataset.k);
    tgSelFix(sf);
    spSave(P);
  },
  sptgx: b => {
    const P = spOf(b);
    if (!P) return;
    const sf = spSf(P),
      k = b.dataset.k;
    tgSelFix(sf);
    sf.tgx = sf.tgx.includes(k) ? sf.tgx.filter(x => x !== k) : [...sf.tgx, k];
    spSave(P);
  },
  tgcopen: b => tgChooseOpen(b.dataset.pk),
  tgcpick: b => {
    const P = TGC && PICKERS[TGC.pk];
    if (!P) return;
    const sf = spSf(P),
      sel = tgSelFix(sf),
      k = b.dataset.k;
    // rien → avec → sans → rien
    if (!sel.includes(k)) sf.tg = [...sel, k];
    else if (!sf.tgx.includes(k)) sf.tgx = [...sf.tgx, k];
    else {
      sf.tg = sel.filter(x => x !== k);
      sf.tgx = sf.tgx.filter(x => x !== k);
    }
    spSave(P);
    tgChooseList();
  },
  tgcclr: () => {
    const P = TGC && PICKERS[TGC.pk];
    if (!P) return;
    spSf(P).tg = [];
    spSf(P).tgx = [];
    spSave(P);
    tgChooseList();
  },
  tgcfold: b => {
    if (!TGC) return;
    const f = b.dataset.f;
    if (!TGC.open.delete(f)) TGC.open.add(f);
    tgChooseList();
  }
});
