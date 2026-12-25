/* ---------- tags perso (5.76) ----------
   Des étiquettes libres (« en cours », « couplet à revoir »…) que l'on pose sur ses chansons, visibles de soi seul.
   - Définitions : S.prefs.tgDef = { id: { n: nom, c: couleur du nuancier PC_SET, f: famille ?, o: ordre } } et
     S.prefs.tgFam = { id: { n: nom, o: ordre } } (familles facultatives). Réglages du compte (ACCT, js/22-synchro.js) :
     ils suivent l'utilisateur sur tous ses appareils, fusionnés tag par tag.
   - Tags d'une chanson : s.tg = [id…], dans la couche perso de la famille (PERSO, js/22-synchro.js) : la même liste
     sur toutes les versions (perso, groupe, officielle), jamais envoyée dans un groupe ni au catalogue.
   - Recherche (js/31-filtres.js) : pastille « Avec un tag / Sans tag » (groupe « Mes tags »), choix de tags et de
     familles (sf.tg = ['t:id', 'f:id'…], sf.tgm : 0 = au moins un, 1 = tous), pastilles sur chaque ligne (tgRowHTML).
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
/* monter ou descendre un tag (dans sa famille) ou une famille */
function tgMove(kind, id, dir) {
  const fam = kind === 'f',
    L = fam ? tgFamList() : tgList(tgFamOf(tgDefs()[id]) || ''),
    i = L.findIndex(x => x[0] === id),
    j = i + dir;
  if (i < 0 || j < 0 || j >= L.length) return;
  [L[i], L[j]] = [L[j], L[i]];
  const M = fam ? { ...tgFams() } : { ...tgDefs() };
  L.forEach(([k], n) => (M[k] = { ...M[k], o: n + 1 }));
  if (fam) S.prefs.tgFam = M;
  else S.prefs.tgDef = M;
  tgSaveDefs();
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
  return sf.tg;
}
/* ensembles de tags de chaque choix (une famille vaut tous ses tags) */
const tgSelSets = sel =>
  sel.map(k => new Set(k[0] === 't' ? [k.slice(2)] : tgList(k.slice(2)).map(x => x[0])));
const tgPass = (tags, sets, all) =>
  !sets.length || (all ? sets.every(S2 => tags.some(t => S2.has(t))) : sets.some(S2 => tags.some(t => S2.has(t))));
const tgSelName = k => (k[0] === 't' ? (tgDefs()[k.slice(2)] || {}).n : (tgFams()[k.slice(2)] || {}).n) || '';
/* pastilles des choix actifs, panneau replié */
function tgActivePills(P, sf) {
  return tgSelFix(sf)
    .map(
      k =>
        `<button class="pill tgsel" data-a="sptgrm" data-pk="${esc(P.o.key)}" data-k="${esc(k)}" aria-label="Retirer le filtre ${esc(tgSelName(k))}"${k[0] === 't' ? ` style="--tgc:${tgHex(tgDefs()[k.slice(2)].c)}"` : ''}>${k[0] === 'f' ? ic('tag') : '<i class="tgdot"></i>'}${esc(tgSelName(k))}${sf.tgm && sf.tg.length > 1 ? ' <small>(tous)</small>' : ''}${ic('x')}</button>`
    )
    .join('');
}
/* section « Mes tags » du panneau, sous la pastille Avec un tag / Sans tag. tc : nombre de chansons par choix */
function tgPanelHTML(P, sf, tc) {
  const k = esc(P.o.key),
    sel = tgSelFix(sf),
    btn = (key, label, dot) => {
      const on = sel.includes(key);
      return `<button class="tri tgch${on ? ' on' : ''}" data-a="sptg" data-pk="${k}" data-k="${esc(key)}" aria-pressed="${on}"${dot ? ` style="--tgc:${dot}"` : ''}>${dot ? '<i class="tgdot"></i>' : ic('tag')}<span>${esc(label)}</span><small>${tc[key] || 0}</small></button>`;
    };
  const fams = tgFamList(),
    loose = tgList('');
  let h = '';
  if (fams.length) h += `<div class="tris tgfams">${fams.map(([id, f]) => btn('f:' + id, f.n)).join('')}</div>`;
  for (const [fid, f] of fams) {
    const L = tgList(fid);
    if (L.length) h += `<p class="tgsub">${esc(f.n)}</p><div class="tris">${L.map(([id, d]) => btn('t:' + id, d.n, tgHex(d.c))).join('')}</div>`;
  }
  if (loose.length)
    h += `${fams.length ? '<p class="tgsub">Sans famille</p>' : ''}<div class="tris">${loose.map(([id, d]) => btn('t:' + id, d.n, tgHex(d.c))).join('')}</div>`;
  if (sel.length > 1)
    h += `<div class="segm tgm" role="group" aria-label="Combiner les tags choisis"><button data-a="sptgm" data-pk="${k}" data-m="0" class="${sf.tgm ? '' : 'on'}" aria-pressed="${!sf.tgm}">Au moins un</button><button data-a="sptgm" data-pk="${k}" data-m="1" class="${sf.tgm ? 'on' : ''}" aria-pressed="${!!sf.tgm}">Tous</button></div>`;
  return h + `<button class="lnk tgman" data-a="tgpage">Gérer mes tags</button>`;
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
  TGB = { tag: first ? first[0] : null, mode: 'add', sel: new Set(), list: o.list || null, pk: { sf: null, open: false }, q: '' };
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

/* ---------- Plus › Bibliothèque › Mes tags ---------- */
function tgPageHTML() {
  const fams = tgFamList(),
    row = ([id, d]) => {
      const n = tgCount(id);
      return `<button class="prow tgrowp" data-a="tgedit" data-k="${esc(id)}"><span class="pt">${tgPill(id)}<small>${n ? plural(n, 'chanson') : 'aucune chanson'}</small></span>${ic('edit')}</button>`;
    };
  let h = `<p class="sm">Tes tags ne sont visibles que par toi, même sur les chansons d’un groupe ou du catalogue. Pose-les depuis une chanson (menu ⋯ › Tags) ou sur plusieurs chansons à la fois (menu ⋯ de la recherche ou d’une liste), puis retrouve-les avec le bouton Filtres de la recherche.</p>
  <div class="card2 tgadd"><div class="row"><input type="text" id="tgpn" placeholder="Nouveau tag" maxlength="40" autocomplete="off" aria-label="Nom du nouveau tag"><button class="btn acc" data-a="tgpnew">${ic('plus')}Créer le tag</button></div><div class="row"><input type="text" id="tgpf" placeholder="Nouvelle famille" maxlength="40" autocomplete="off" aria-label="Nom de la nouvelle famille"><button class="btn" data-a="tgpfam">${ic('plus')}Créer la famille</button></div><p class="sm">Une famille regroupe des tags (par exemple « À travailler » pour « couplet à revoir » et « paroles non complètes ») : la choisir dans les filtres revient à choisir tous ses tags.</p></div>`;
  for (const [fid, f] of fams) {
    const L = tgList(fid);
    h += `<div class="card2 plist tgfam"><div class="tgfh"><h2>${ic('tag')}${esc(f.n)}</h2><button class="ib" data-a="tgfedit" data-k="${esc(fid)}" aria-label="Modifier la famille ${esc(f.n)}">${ic('edit')}</button></div>${L.length ? L.map(row).join('') : '<p class="sm">Aucun tag dans cette famille : ouvre un tag pour l’y ranger.</p>'}</div>`;
  }
  const loose = tgList('');
  if (loose.length || !fams.length)
    h += `<div class="card2 plist tgfam">${fams.length ? '<div class="tgfh"><h2>Sans famille</h2></div>' : ''}${loose.length ? loose.map(row).join('') : tgEmpty('Crée ton premier tag avec le champ ci-dessus.')}</div>`;
  return h;
}
const tgPageSub = () => {
  const n = Object.keys(tgDefs()).length,
    f = tgFamList().length;
  return n ? plural(n, 'tag') + (f ? ' · ' + plural(f, 'famille') : '') : 'Aucun tag';
};
const TG_BACK = { biblio: 'Bibliothèque', search: 'Recherche', song: 'Chanson', list: 'Liste' };
function tgRefresh() {
  if (S.view === 'mset' && S.moreSec === 'tags') render();
}
/* fenêtre d'un tag : nom, couleur, famille, ordre, fusion, suppression */
function tgEditOpen(id) {
  const d = tgDefs()[id];
  if (!d) return;
  const fid = tgFamOf(d),
    others = tgList().filter(([k]) => k !== id),
    n = tgCount(id);
  modal(
    `${mhead('Tag', esc(d.n))}<p class="msec" style="margin-top:0">Nom</p><div class="row"><input type="text" id="tgen" value="${esc(d.n)}" maxlength="40" autocomplete="off" aria-label="Nom du tag" style="flex:1"><button class="btn acc" data-a="tgeren" data-k="${esc(id)}">Renommer</button></div>
    <p class="msec">Couleur</p><div class="tgsw" role="group" aria-label="Couleur">${PC_SET.map(([c, l, x]) => `<button class="${c === d.c ? 'on' : ''}" data-a="tgecol" data-k="${esc(id)}" data-c="${c}" style="--tgc:${x}" aria-label="${l}" aria-pressed="${c === d.c}" title="${l}"></button>`).join('')}</div>
    <p class="msec">Famille</p><div class="spsp tgfp" role="group" aria-label="Famille"><button class="${fid ? '' : 'on'}" data-a="tgefam" data-k="${esc(id)}" data-f="" aria-pressed="${!fid}">Aucune</button>${tgFamList().map(([f, x]) => `<button class="${f === fid ? 'on' : ''}" data-a="tgefam" data-k="${esc(id)}" data-f="${esc(f)}" aria-pressed="${f === fid}">${esc(x.n)}</button>`).join('')}</div>
    <p class="msec">Ordre</p><div class="row"><button class="btn" data-a="tgemove" data-k="${esc(id)}" data-d="-1">${ic('up')}Monter</button><button class="btn" data-a="tgemove" data-k="${esc(id)}" data-d="1">${ic('down')}Descendre</button></div>
    ${others.length ? `<p class="msec">Fusionner</p><p class="sm">Les chansons de « ${esc(d.n)} » prennent le tag choisi, puis « ${esc(d.n)} » disparaît.</p><div class="row"><select id="tgemg" aria-label="Fusionner avec">${others.map(([k, x]) => `<option value="${esc(k)}">${esc(x.n)}</option>`).join('')}</select><button class="btn" data-a="tgemerge" data-k="${esc(id)}">Fusionner</button></div>` : ''}
    <div class="g2" style="margin-top:16px"><button class="big dan" data-a="tgedel" data-k="${esc(id)}">${ic('trash')}Supprimer</button><button class="big" data-a="mclose">Fermer</button></div><p class="sm" style="margin-top:6px">${n ? 'Porté par ' + plural(n, 'chanson') + '.' : 'Porté par aucune chanson.'}</p>`
  );
  $('#modal .card').classList.add('tgcard');
}
function tgFamEditOpen(fid) {
  const f = tgFams()[fid];
  if (!f) return;
  const n = tgList(fid).length;
  modal(
    `${mhead('Famille', esc(f.n))}<p class="msec" style="margin-top:0">Nom</p><div class="row"><input type="text" id="tgfn" value="${esc(f.n)}" maxlength="40" autocomplete="off" aria-label="Nom de la famille" style="flex:1"><button class="btn acc" data-a="tgfren" data-k="${esc(fid)}">Renommer</button></div>
    <p class="msec">Ordre</p><div class="row"><button class="btn" data-a="tgfmove" data-k="${esc(fid)}" data-d="-1">${ic('up')}Monter</button><button class="btn" data-a="tgfmove" data-k="${esc(fid)}" data-d="1">${ic('down')}Descendre</button></div>
    <div class="g2" style="margin-top:16px"><button class="big dan" data-a="tgfdel" data-k="${esc(fid)}">${ic('trash')}Supprimer</button><button class="big" data-a="mclose">Fermer</button></div><p class="sm" style="margin-top:6px">${n ? `Supprimer la famille garde ses ${plural(n, 'tag')}, sans famille.` : 'Aucun tag dans cette famille.'}</p>`
  );
  $('#modal .card').classList.add('tgcard');
}

/* ---------- saisie ---------- */
document.addEventListener('input', e => {
  if (e.target.id === 'tgq' && TGM) {
    TGM.q = e.target.value;
    tgSongList();
  }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target || !e.target.id) return;
  const a = { tgq: 'tgcreate', tgbn: 'tgbnew', tgpn: 'tgpnew', tgpf: 'tgpfam' }[e.target.id];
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
  A[a]();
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
    const i = $('#tgpn');
    if (i && tgCreate(i.value)) tgRefresh();
  },
  tgpfam: () => {
    const i = $('#tgpf');
    if (i && tgFamCreate(i.value)) tgRefresh();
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
  tgemove: b => {
    tgMove('t', b.dataset.k, +b.dataset.d);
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
      tgRefresh();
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
  tgfmove: b => {
    tgMove('f', b.dataset.k, +b.dataset.d);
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
    spSave(P);
  }
});
