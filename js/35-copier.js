/* ---------- copier, suivre, déplacer, provenance (specs 5.0, § 5.4, 6.2 à 6.6 ; AD2) ----------
   - Copier vers… (menu ⋯ de la chanson, sélection multiple depuis la recherche et le menu d'une liste) : fenêtre
     « colcard » avec la destination en tête, puis les chansons à cocher (songPicker, mode check). Une copie crée
     fam__dest avec up (la version copiée) et cp ; si la destination a déjà la famille, la ligne le dit et propose
     « Voir les différences ».
   - Déplacer vers… (depuis Perso seulement, § 6.4) : copie, puis la version perso devient un renvoi (S.refs, f = voulu).
     Il tient des centaines de chansons : lots de 20, barre de progression, travail gardé dans meta › cpjob
     (reprise proposée au démarrage si l'appareil a été fermé en route) ; la synchro ne part qu'à la fin (clAll).
   - Suivre : un renvoi perso (vers un groupe ou l'officiel) naît d'un réglage de lecture (couche perso), de
     « Déplacer », de « Revenir » ou d'une acceptation au catalogue ; le bouton « Ajouter à Perso (liée) » est
     retiré en 5.30. Depuis la 5.24, un groupe ne suit plus de chanson.
   - Revenir à la version suivie (menu de l'étiquette, § 6.3) ; Provenance (§ 6.5, menu de l'étiquette et fenêtre Infos).
   - Originale supprimée (§ 6.6) : refOrph ; entrées indisponibles des listes (§ 5.4) : listWhy. */

/* ---------- renvois : petits outils ---------- */
/* une version de l'espace remplace son renvoi (appelée par saveSong) */
function refDrop(s) {
  if (!S.refs || !S.refs.size || !s || !s.fam) return;
  if (S.refs.delete(refKey(spaceOf(s), s.fam))) refsSave();
}
/* pose un renvoi voulu : Perso montre la version ref ({ s, id }) de la famille (un groupe ne suit rien, 5.24) */
function refSet(sp, fam, ref) {
  if (sp !== 'me') return;
  S.refs.set(refKey(sp, fam), { sp, fam, ref: { s: ref.s, id: ref.id }, u: Date.now(), ...(sp === 'me' ? { f: 1 } : {}) });
  refsSave();
}
/* renvois possibles : perso → groupe ou officiel (§ 2.3) ; plus de renvoi de groupe depuis la 5.24 */
const refOkFor = (dest, srcSp) => dest === 'me' && srcSp !== 'me';
/* l'espace dest a-t-il déjà quelque chose de cette famille (version ou renvoi) ? */
const famIn = (fam, dest) => !!tgtHas(fam, dest) || (S.refs.has(refKey(dest, fam)) && !!famRefTo(fam, dest, famVers(fam)));

/* ---------- familles disparues (§ 6.6) ----------
   GONE : famille → { at, sp, id, t } pour les chansons retirées de l'appareil par une suppression (une liste de
   groupe les montre indisponibles ; « Garder une copie dans le groupe » est retiré avec les renvois de groupe,
   5.24). Gardé dans meta › gone, 150 familles au plus. */
const GONE = {};
function goneSave() {
  const k = Object.keys(GONE).sort((a, b) => GONE[b].at - GONE[a].at);
  for (const f of k.slice(150)) delete GONE[f];
  saveMeta('gone', GONE);
}
/* une chanson d'un groupe ou de l'officiel va disparaître de l'appareil : ses renvois sont traités */
async function refOrph(s) {
  if (!s || s._demo || spaceOf(s) === 'me') return;
  const fam = s.fam || famOf(s.id),
    mine = [...S.refs.values()].filter(r => r.fam === fam && r.ref.id === s.id);
  GONE[fam] = { at: Date.now(), sp: spaceOf(s), id: s.id, t: s.title || '' };
  goneSave();
  // renvoi perso (voulu, ou porté par la couche perso quand plus rien d'autre ne montre la famille) : adaptation perso
  const rest = famVers(fam).filter(v => v.id !== s.id && spaceOf(v) !== 'me'),
    implicit = !rest.length && !persoEmpty(persoOf(fam)),
    same = rest.find(v => spaceOf(v) === 'officiel' && diffCount(strip(v), strip(s)) === 0);
  // version de groupe retirée parce qu'identique à l'officielle (catReplAsk, revback) : Perso suit l'officielle
  if (same && mine.some(r => r.sp === 'me') && !tgtHas(fam, 'me')) {
    refSet('me', fam, { s: 'officiel', id: same.id });
    return;
  }
  if ((mine.some(r => r.sp === 'me') || implicit) && !tgtHas(fam, 'me')) {
    const n = cpMake(s, 'me', false);
    n.cp = { by: myName() || 'moi', at: Date.now() };
    await saveSong(n);
    S.refs.delete(refKey('me', fam));
    refsSave();
    clSoon();
    setTimeout(
      () => toast(`« ${s.title || 'Chanson'} » a été retirée de ${spName(spaceOf(s))} : gardée dans Perso`),
      300
    );
  }
}
/* raison pour laquelle une famille d'une liste n'est plus accessible (§ 5.4) */
function listWhy(l, fam) {
  const g = GONE[fam];
  // groupe quitté, exclu ou supprimé (VG1, grpPurge) : la raison et le nom du groupe sont gardés
  if (g && g.why && !famVers(fam).length)
    return g.why === 'del' ? `groupe ${g.gn || ''} supprimé` : g.why === 'quit' ? `groupe ${g.gn || ''} quitté` : `plus membre de ${g.gn || 'ce groupe'}`;
  if (g && !famVers(fam).length) return g.sp === 'officiel' ? 'retirée du catalogue' : `supprimée par ${spName(g.sp)}`;
  for (const s of S.songs.values()) {
    if ((s.fam || famOf(s.id)) !== fam || verOk(s)) continue;
    const gr = CL.grps.get(spaceOf(s));
    return gr && gr.data && gr.data.del ? 'groupe supprimé' : 'groupe quitté';
  }
  return l && l.sp && l.sp !== 'me' ? 'seulement sur l’appareil de l’auteur' : 'introuvable sur cet appareil';
}
/* ligne grisée d'une entrée de liste indisponible */
function listGoneRow(l, i, fam) {
  const t = (l.lab || {})[fam] || 'Chanson indisponible';
  return `<li class="lrow gone" data-i="${i}"><span class="lgrip" aria-hidden="true" style="visibility:hidden">${ic('grip')}</span><span class="n">${i + 1}</span><span class="gtx"><span class="t1">${esc(t)}</span><span class="a1">${esc(listWhy(l, fam))}</span></span><button class="ib" data-a="lsmenu" data-i="${i}" aria-label="Options de la chanson">${ic('dots')}</button></li>`;
}
/* ---------- fabrication d'une copie ---------- */
/* la version s copiée (ou déplacée : move) dans l'espace dest : fam__dest, avec up et cp */
function cpMake(s, dest, move) {
  const fam = s.fam || famOf(s.id),
    n = clone(strip(s)),
    nm = myName();
  n.id = fam + '__' + dest;
  n.fam = fam;
  n.sp = dest;
  if (move) {
    if (s.up) n.up = clone(s.up);
    else delete n.up;
    n.ctb = Array.isArray(s.ctb) && s.ctb.length ? clone(s.ctb) : ctbAdd([], 'cree');
  } else {
    n.up = { s: spaceOf(s), id: s.id, u: +s.updated || 0 };
    n.ctb = ctbAdd(s.ctb, 'adapte');
  }
  if (dest === 'officiel') {
    // catalogue (§ 10.2) : la version officielle est une originale, sans lien vers une version privée (perso ou
    // groupe) ; son créateur reste celui de la chanson, sinon c'est moi (le super admin)
    delete n.up;
    const c = Array.isArray(s.ctb) ? s.ctb : [];
    n.ctb = c.some(x => x.k === 'cree') ? sanCtb(c) : ctbAdd(c, 'cree');
  }
  if (nm) n.cp = { by: nm, at: Date.now() };
  else delete n.cp;
  delete n.lock;
  delete n.opened;
  delete n._demo;
  n.created = Date.now();
  return n;
}
/* l'onglet et l'historique suivent le changement de version */
function cpRetab(from, to) {
  const t = S.tabs.find(x => x.id === from);
  if (t) {
    const dup = S.tabs.findIndex(x => x.id === to);
    if (dup >= 0) S.tabs.splice(dup, 1);
    t.id = to;
  }
  if (S.cur === from) S.cur = to;
  S.hist = S.hist.map(h => (h.id === from ? { ...h, id: to } : h));
  saveMeta('history', S.hist);
  saveTabs();
}
/* retire une version perso sans toucher à son historique (elle y reste, § 6.3) */
async function cpRemoveKeep(s) {
  await addVersion(s);
  S.songs.delete(s.id);
  IX.delete(s.id);
  await DB.del('songs', s.id);
}

/* ---------- pas de version perso en double (5.73) ----------
   Une version perso identique (propSame) à la version d'un groupe ou de l'officiel de la même famille n'apporte rien :
   elle est retirée (gardée dans l'historique de l'appareil) et Perso suit cette version (renvoi voulu, comme « Déplacer »).
   Cible : la version dont elle est partie (up) si elle est identique, sinon l'officielle, sinon celle d'un groupe.
   Appelée après chaque chemin qui pourrait en laisser une : publier dans l'officiel, copier depuis Perso, déplacer une
   liste ou y ajouter une chanson, enregistrer, récupérer des éléments, publication par le super admin (notification). */
function dupTarget(s) {
  if (!s || s._demo || s._vis || spaceOf(s) !== 'me') return null;
  if (typeof E !== 'undefined' && E && E.orig && E.orig.id === s.id) return null; // éditeur ouvert dessus
  const fam = s.fam || famOf(s.id),
    vs = famVers(fam).filter(v => spaceOf(v) !== 'me' && refOkFor('me', spaceOf(v)) && propSame(s, v));
  if (!vs.length) return null;
  return (s.up && vs.find(v => v.id === s.up.id)) || vs.find(v => spaceOf(v) === 'officiel') || vs[0];
}
/* la version perso s devient suivie si elle est identique à une autre version : la version suivie, sinon null */
async function dupFollow(s) {
  const t = dupTarget(s);
  if (!t) return null;
  await cpRemoveKeep(s);
  refSet('me', s.fam || famOf(s.id), { s: spaceOf(t), id: t.id });
  cpRetab(s.id, t.id);
  clSoon();
  return t;
}
/* phrase du toast : « ta version perso, identique, suit maintenant celle de … » */
const dupTxt = t => `ta version perso, identique, suit maintenant ${spaceOf(t) === 'officiel' ? 'la version officielle' : 'celle de ' + spName(spaceOf(t))}`;
/* après dupFollow sur la chanson ouverte : la vue montre la version suivie */
function dupShow(t) {
  if (S.view === 'song' && S.cur === t.id) openSong(t.id, S.listCtx);
  else render();
}

/* doublons déjà là : une fois toutes les écoutes prêtes (clOpenDone), propose de faire suivre les versions perso
   identiques. « Garder » est retenu (meta › dupkeep : id → updated) tant que la version perso ne change pas. */
const DUP = { keep: null, L: null, n: 0 };
async function dupCheck() {
  // fenêtre ouverte, éditeur, copie en cours, mode administration : on repasse plus tard (6 fois au plus)
  if (!$('#modal').hidden || CPJ || S.cpjob || S.vis || S.adm || (typeof E !== 'undefined' && E)) {
    if (++DUP.n < 6) setTimeout(dupCheck, 10000);
    return;
  }
  if (!DUP.keep) {
    let o = null;
    try {
      o = await DB.get('meta', 'dupkeep');
    } catch (e) {}
    DUP.keep = o && typeof o === 'object' ? o : {};
  }
  const L = [];
  for (const s of S.songs.values())
    if (spaceOf(s) === 'me' && !s._demo && +DUP.keep[s.id] !== +s.updated && dupTarget(s)) L.push(s.id);
  if (!L.length) return;
  DUP.L = L;
  const one = L.length === 1 ? S.songs.get(L[0]) : null,
    t = one && dupTarget(one);
  modal(
    `<h2>Versions identiques</h2><p class="mq">${
      one
        ? `Ta version perso de « ${esc(one.title || 'Sans titre')} » est identique à ${spaceOf(t) === 'officiel' ? 'la version officielle' : 'celle de ' + esc(spName(spaceOf(t)))}. La retirer pour suivre cette version ?`
        : `${L.length} de tes versions perso sont identiques à une version de groupe ou officielle. Les retirer pour suivre ces versions ?`
    }</p><p class="sm">${L.length > 1 ? 'Elles restent' : 'Elle reste'} dans l’historique des versions ; tes listes, favoris et annotations restent.</p><div class="g2"><button class="big" data-a="dupkeep">Garder ${L.length > 1 ? 'mes versions' : 'ma version'}</button><button class="big acc" data-a="dupgo">Suivre</button></div>`
  );
}

/* ---------- fenêtre Copier / Déplacer vers… ---------- */
let CP = null;
/* destinations : les espaces où j'écris */
const cpDests = () => wSpaces();
function cpKeep(s) {
  if (s._demo || !CP) return false;
  const fam = s.fam || famOf(s.id);
  if (CP.pre && fam === famOf(CP.pre)) return s.id === CP.pre;
  if (CP.list) return CP.list.songIds.includes(fam) && listSong(CP.list, fam) === s;
  const r = famVersion(fam, spaceCur());
  return !!r && r.s === s;
}
/* la ligne peut-elle être cochée ? */
function cpCan(s) {
  if (!s || !CP) return false;
  const fam = s.fam || famOf(s.id);
  if (tgtHas(fam, CP.dest)) return false;
  return CP.mode === 'move' ? spaceOf(s) === 'me' : spaceOf(s) !== CP.dest;
}
function cpOpen(o) {
  o = o || {};
  const D = cpDests();
  const pre = o.pre && S.songs.get(o.pre),
    from = pre ? spaceOf(pre) : null;
  const dest = D.find(x => x !== from);
  if (!dest) return toast('Tu n’as pas d’autre espace où écrire');
  CP = {
    dest: o.dest && D.includes(o.dest) && o.dest !== from ? o.dest : dest,
    mode: o.mode === 'move' ? 'move' : 'copy',
    sel: new Set(pre ? [pre.id] : []),
    pre: pre ? pre.id : '',
    list: o.list || null,
    pk: { sf: null, open: false },
    q: ''
  };
  if (CP.mode === 'move' && CP.dest === 'me') CP.mode = 'copy';
  // depuis une liste : ses chansons sont présélectionnées (cpChrome retire celles qu'on ne peut pas cocher)
  if (CP.list) for (const id of CP.list.songIds) { const v = listSong(CP.list, id); if (v) CP.sel.add(v.id); }
  closeModal();
  cpRender();
}
function cpRender() {
  if (!CP) return;
  const D = cpDests(),
    dn = spName(CP.dest),
    chips = `<div class="spsp cpd" role="group" aria-label="Destination">${D.map(x => `<button class="${x === CP.dest ? 'on' : ''}" data-a="cpdest" data-k="${esc(x)}" aria-pressed="${x === CP.dest}">${esc(spName(x))}</button>`).join('')}</div>`,
    seg =
      CP.dest !== 'me'
        ? `<div class="segm cpm" role="group" aria-label="Copier ou déplacer"><button data-a="cpmode" data-m="copy" class="${CP.mode === 'copy' ? 'on' : ''}" aria-pressed="${CP.mode === 'copy'}">Copier</button><button data-a="cpmode" data-m="move" class="${CP.mode === 'move' ? 'on' : ''}" aria-pressed="${CP.mode === 'move'}">Déplacer depuis Perso</button></div>`
        : '';
  modal(
    `${mhead((CP.mode === 'move' ? 'Déplacer vers ' : 'Copier vers ') + esc(dn), CP.list ? 'Chansons de « ' + esc(CP.list.name) + ' »' : '')}<p class="msec" style="margin-top:0">Destination</p>${chips}${seg}<details class="cpsel" id="cpsel"><summary id="cpselsum"></summary><ul id="cpsellist"></ul></details><div id="cpk" class="gsres gspk"></div><button class="big w acc" style="margin-top:12px" id="cpnext" data-a="cpgo" disabled></button>`
  );
  $('#modal .card').classList.add('gscard', 'colcard');
  const mv = CP.mode === 'move';
  CP.P = songPicker({
    key: 'cp',
    root: $('#cpk'),
    mode: 'check',
    q: CP.q,
    label: 'Chercher une chanson',
    state: CP.pk,
    sel: CP.sel,
    sections: [{ label: mv ? 'À déplacer' : 'À copier' }, { label: mv ? 'Pas dans Perso, ou déjà dans ' + dn : 'Déjà dans ' + dn, fold: !CP.pre || cpCan(S.songs.get(CP.pre)) }],
    keep: cpKeep,
    pre: s => (cpCan(s) ? 0 : 1),
    sendable: cpCan,
    onQ: q => (CP.q = q),
    onSel: () => cpChrome(),
    after: s =>
      tgtHas(s.fam || famOf(s.id), CP.dest)
        ? `<button class="lnk gsdiff" data-a="cpdiff" data-id="${esc(s.id)}">Voir les différences</button>`
        : '',
    head: P => {
      const ok = P.rows.filter(x => cpCan(x.s)),
        all = ok.length && ok.every(x => CP.sel.has(x.s.id));
      setTimeout(cpChrome, 0);
      return `<div class="row gsall"><button class="linkb" data-a="cpall"${ok.length ? '' : ' hidden'}>${all ? 'Tout désélectionner' : 'Tout sélectionner'}</button><span class="sm" id="cpcnt"></span></div>`;
    }
  });
  CP.P.render();
  cpChrome();
}
/* nombre de chansons cochées et bouton d'action */
function cpChrome() {
  if (!CP || !$('#cpnext')) return;
  for (const id of [...CP.sel]) if (!cpCan(S.songs.get(id))) CP.sel.delete(id);
  const n = CP.sel.size,
    c = $('#cpcnt');
  if (c) c.textContent = n ? plural(n, 'chanson') + ' cochée' + (n > 1 ? 's' : '') : '';
  const sd = $('#cpsel');
  if (sd) {
    sd.hidden = !n;
    $('#cpselsum').textContent = n ? plural(n, 'chanson') + ' sélectionnée' + (n > 1 ? 's' : '') : '';
    $('#cpsellist').innerHTML = [...CP.sel]
      .map(id => S.songs.get(id))
      .filter(Boolean)
      .map(x => `<li><b>${esc(lgTitle(x) || 'Sans titre')}</b> <span class="sm">${esc(lgArtist(x) || '')}</span></li>`)
      .join('');
  }
  const b = $('#cpnext');
  b.disabled = !n;
  b.textContent = n
    ? `${CP.mode === 'move' ? 'Déplacer' : 'Copier'} ${plural(n, 'chanson')} vers ${spName(CP.dest)}`
    : CP.mode === 'move'
      ? 'Coche les chansons à déplacer'
      : 'Coche les chansons à copier';
}
/* ---------- exécution par lots, avec reprise ---------- */
let CPJ = null;
const cpJobSave = j => saveMeta('cpjob', { mode: j.mode, dest: j.dest, ids: j.ids, done: j.done, t0: j.t0 });
/* une chanson du travail : idempotent, pour pouvoir reprendre */
async function cpOne(j, id) {
  const s = S.songs.get(id);
  if (!s) return;
  const fam = s.fam || famOf(s.id),
    have = tgtHas(fam, j.dest),
    // copier depuis Perso : la version perso resterait identique à la copie, elle la suit (comme Déplacer, 5.73)
    move = j.mode === 'move' || (spaceOf(s) === 'me' && j.dest !== 'me');
  // copier vers Perso : une copie identique n'apporterait rien, Perso suit la version (gardée si elle disparaît)
  if (j.dest === 'me' && !have) {
    if (spaceOf(s) === 'me' || !refOkFor('me', spaceOf(s))) return;
    refSet('me', fam, { s: spaceOf(s), id: s.id });
    j.fol = (j.fol || 0) + 1;
    return;
  }
  let n;
  if (have) {
    // reprise : la copie a été faite mais pas encore le renvoi
    if (!(move && spaceOf(s) === 'me' && have.cp && have.cp.at >= j.t0)) return;
    n = have;
  } else {
    if (move ? spaceOf(s) !== 'me' : spaceOf(s) === j.dest) return;
    n = cpMake(s, j.dest, move);
    await saveSong(n);
  }
  if (move) {
    await cpRemoveKeep(s);
    refSet('me', fam, { s: j.dest, id: n.id });
    cpRetab(s.id, n.id);
    if (j.mode !== 'move') j.fol = (j.fol || 0) + 1;
  }
}
function cpProgress(j) {
  const m = $('#modal');
  if (!m || m.hidden) return;
  const N = j.ids.length,
    p = N ? Math.round((j.done / N) * 100) : 100;
  m.innerHTML = `<div class="card cpprog" role="dialog" aria-modal="true"><h2>${j.mode === 'move' ? 'Déplacement' : 'Copie'} vers ${esc(spName(j.dest))}</h2><div class="cpbar" role="progressbar" aria-valuemin="0" aria-valuemax="${N}" aria-valuenow="${j.done}"><i style="width:${p}%"></i></div><p class="sm" id="cpcount">${j.done} sur ${N}</p><button class="big w" data-a="cpstop">Interrompre</button></div>`;
}
async function cpRun(j) {
  CPJ = j;
  j.stop = false;
  j.t0 = j.t0 || Date.now();
  const N = j.ids.length;
  modal('');
  cpProgress(j);
  await cpJobSave(j);
  while (j.done < N && !j.stop) {
    const end = Math.min(N, j.done + 20);
    for (; j.done < end; j.done++) {
      try {
        await cpOne(j, j.ids[j.done]);
      } catch (e) {
        console.error(e);
        j.err = (j.err || 0) + 1;
      }
    }
    // les renvois d'abord (ils sont gardés avec retard par refsSave), puis l'avancement : rien ne se perd si l'app se ferme
    clearTimeout(refsT);
    await saveMeta('refs', [...S.refs.values()]);
    await cpJobSave(j);
    const bar = $('#modal .cpbar i'),
      cnt = $('#cpcount');
    if (bar) bar.style.width = Math.round((j.done / N) * 100) + '%';
    if (cnt) cnt.textContent = `${j.done} sur ${N}`;
    await new Promise(r => setTimeout(r, 0));
  }
  CPJ = null;
  closeModal();
  if (j.stop) {
    toast(`Interrompu à ${j.done} sur ${N} : la reprise te sera proposée`);
  } else {
    await DB.del('meta', 'cpjob').catch(() => {});
    const e = j.err || 0,
      k = N - e,
      f = j.fol || 0;
    toast(
      (j.dest === 'me'
        ? `${plural(k, 'chanson')} suivie${k > 1 ? 's' : ''} dans Perso (sans copie en double)`
        : `${plural(k, 'chanson')} ${j.mode === 'move' ? 'déplacée' + (k > 1 ? 's' : '') : 'copiée' + (k > 1 ? 's' : '')} vers ${spName(j.dest)}` +
          (f && j.mode !== 'move' ? ` · ${f > 1 ? f + ' versions perso suivent' : 'ta version perso suit'} maintenant la copie` : '')) +
        (e ? ` · ${plural(e, 'erreur')}` : '')
    );
    clAll();
    // écriture en masse : les paquets de démarrage des espaces touchés sont refaits tout de suite (OL1)
    if (N > 1) pkAfter([...new Set([j.dest, ...(j.mode === 'move' || f ? ['me'] : [])])]);
  }
  S.listCtx = S.listCtx && S.lists.has(S.listCtx.id) ? S.listCtx : null;
  render();
}
/* au démarrage : charge les familles disparues, propose de reprendre un travail interrompu */
async function cpBoot() {
  try {
    const g = await DB.get('meta', 'gone');
    if (g && typeof g === 'object') Object.assign(GONE, g);
    const j = await DB.get('meta', 'cpjob');
    if (!j || !Array.isArray(j.ids) || !spOk(j.dest) || j.done >= j.ids.length) return;
    S.cpjob = { mode: j.mode === 'move' ? 'move' : 'copy', dest: j.dest, ids: j.ids.filter(idOk), done: +j.done || 0, t0: +j.t0 || 0 };
    setTimeout(() => {
      if (!S.cpjob || !$('#modal').hidden) return;
      const x = S.cpjob;
      modal(
        `<h2>Reprendre ?</h2><p class="mq">${x.mode === 'move' ? 'Un déplacement' : 'Une copie'} vers ${esc(spName(x.dest))} a été interrompu (${x.done} chansons sur ${x.ids.length}). Les chansons déjà faites restent en place.</p><div class="g2"><button class="big" data-a="cpgive">Abandonner</button><button class="big acc" data-a="cpresume">Reprendre</button></div>`
      );
    }, 2500);
  } catch (e) {}
}

/* ---------- menu ⋯ de la chanson : Copier vers… ----------
   Plus de « Ajouter à Perso (liée) » (5.30, décision de Max) : un favori, une transposition ou une annotation
   lient déjà la chanson à Perso (couche perso, § 3.2) ; les renvois voulus déjà posés restent. */
function cpTiles(s) {
  if (!s || s._demo) return [];
  return cpDests().some(x => x !== spaceOf(s)) ? [tile('cpone', 'copy', 'Copier vers…')] : [];
}
/* ---------- revenir à la version suivie ---------- */
/* version que suivait l'adaptation s, si on peut y revenir */
function backTo(s) {
  if (!s || !s.up || s._demo) return null;
  const sp = spaceOf(s),
    t = S.songs.get(s.up.id);
  // un groupe revient à l'officielle en retirant sa version : ses listes la montrent alors (sans renvoi, 5.24)
  if (!t || !verOk(t) || spaceOf(t) !== s.up.s || !(refOkFor(sp, s.up.s) || (sp !== 'officiel' && s.up.s === 'officiel'))) return null;
  if (sp !== 'me' && (!clIsAdmin(sp) || grpLocked(s))) return null;
  return t;
}
/* ---------- provenance ---------- */
const CTB_TXT = { cree: 'a créé', adapte: 'a adapté', propose: 'a proposé', publie: 'a publié' };
const dShort = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
/* un lien de provenance : { s: espace, id, u } ; open : bouton Ouvrir si la source est accessible */
function provLink(x, open) {
  const t = S.songs.get(x.id),
    fam = famOf(x.id),
    sp = spName(x.s) + (x.u ? ' · version du ' + dShort(x.u) : '');
  if (t && verOk(t))
    return `<span>${esc(t.title || 'Sans titre')} — ${esc(sp)}</span>${open ? `<button class="btn" data-a="provopen" data-id="${esc(x.id)}">Ouvrir</button>` : ''}`;
  const g = GONE[fam];
  return `<span>${esc(sp)}</span><em>${g && g.id === x.id ? 'source supprimée le ' + dShort(g.at) : 'source non disponible sur cet appareil'}</em>`;
}
/* source de la chanson dans Contributeurs (specs 5.5, § 3.3) : lien Ultimate Guitar, autre lien (nom du site), note */
function provSrcHTML(s) {
  const url = /^https?:\/\//i.test(String(s.src || '').trim()) ? String(s.src).trim() : '',
    st = srcTypeOf(s);
  if (url) {
    let host = '';
    try {
      host = new URL(url).hostname.replace(/^www\./, '');
    } catch (e) {}
    const name = st === 'ug' || /ultimate-guitar\.com/i.test(url) ? 'Ultimate Guitar' : host || 'Source';
    return `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(name)}</a> · grille d’origine`;
  }
  if (st === 'orig') return '';
  return String(s.srcNote || s.src || '').trim() ? esc(String(s.srcNote || s.src).trim()) : '';
}
function provHTML(s, open) {
  const row = (k, v) => `<div class="prow"><span class="pk">${k}</span><span class="pv">${v}</span></div>`,
    out = [row('Où elle est', esc(spName(spaceOf(s))))];
  out.push(s.up ? row('Version modifiée de', provLink(s.up, open)) : row('Source directe', 'aucune : première version'));
  if (s.from) out.push(row('Dupliquée de', provLink(s.from, open)));
  if (s.cp && s.cp.by) out.push(row('Dernière copie', `par ${esc(s.cp.by)}${s.cp.at ? ', ' + esc(dShort(s.cp.at)) : ''}`));
  const c = Array.isArray(s.ctb) ? s.ctb : [],
    src = provSrcHTML(s),
    ctb = c.map(x => `${esc(x.n)} <small>${esc(CTB_TXT[x.k] || '')}</small>`);
  out.push(row('Contributeurs', ctb.length || src ? [...ctb, src].filter(Boolean).join('<br>') : 'non renseignés'));
  return `<div class="prov">${out.join('')}</div>`;
}
function provModal() {
  const s = cur();
  if (!s) return;
  modal(
    `${mhead('Provenance', esc(s.title || ''), 'mclose', 'vermenu')}${provHTML(s, true)}<button class="big w" style="margin-top:12px" data-a="mclose">Fermer</button>`
  );
}
/* emplacements du menu de l'étiquette (VER_SLOTS, js/08-chanson.js) */
VER_SLOTS.revenir = s => {
  const t = backTo(s);
  return t ? snav('revback', 'undo', 'Revenir à la version de ' + esc(spName(s.up.s)), 'garde ta version modifiée dans l’historique') : '';
};
VER_SLOTS.provenance = s => (s && !s._demo ? snav('provmenu', 'link', 'Provenance', 'source, copies, contributeurs') : '');

/* ---------- copie depuis une liste de groupe : la famille doit être dans le groupe (§ 5.4) ---------- */
/* la famille de s est-elle montrée par l'espace de la liste ? sinon on propose de la copier */
function listNeedsCopy(l, s) {
  if (!l || l.sp === 'me' || !s) return false;
  const r = famVersion(s.fam || famOf(s.id), l.sp);
  return !r;
}
/* ajoute s (version quelconque) à la liste l ; copie dans le groupe au besoin. done() : après l'ajout */
function listAddOrCopy(l, s, done) {
  const fam = s.fam || famOf(s.id);
  if (!listNeedsCopy(l, s)) return false;
  if (!spCanWrite(l.sp)) {
    toast(`Tu ne peux pas écrire dans ${spName(l.sp)} : la chanson ne peut pas rejoindre cette liste`);
    return true;
  }
  S.mfn = async () => {
    await saveSong(cpMake(s, l.sp, false));
    if (!l.songIds.includes(fam)) l.songIds = [...l.songIds, fam];
    saveList(l);
    const t = await dupFollow(s); // ma version perso, identique à la copie, la suit (5.73)
    clSoon();
    toast(`« ${s.title || 'Chanson'} » copiée dans ${spName(l.sp)} et ajoutée à la liste` + (t ? ' · ' + dupTxt(t) : ''));
    if (t) dupShow(t);
    done && done();
  };
  modal(
    `<p class="mq">« ${esc(s.title || 'Sans titre')} » n’est pas dans ${esc(spName(l.sp))}. La copier dans le groupe pour l’ajouter à la liste « ${esc(l.name)} » ?${spaceOf(s) === 'me' ? ' Ta version perso suivra la copie du groupe.' : ''}</p><div class="g2"><button class="big" data-a="mclose">Annuler</button><button class="big acc" data-a="mok">Copier et ajouter</button></div>`
  );
  return true;
}

/* ---------- déplacer une liste vers un autre espace (5.59) ----------
   Menu ⋯ de la liste › « Déplacer vers un autre espace… » : Perso → groupe, groupe → Perso, groupe → groupe.
   Il faut écrire dans l'espace de départ (la liste y est retirée) et dans celui d'arrivée. La liste renaît sous un
   nouvel identifiant dans l'espace d'arrivée (même nom, même ordre, langues retenues), l'ancienne est supprimée : sa
   pierre tombale ne peut pas effacer la nouvelle chez les autres membres. Comme pour l'ajout d'une chanson à une liste
   de groupe (listAddOrCopy), les chansons absentes du groupe d'arrivée y sont copiées ; vers Perso, rien n'est copié
   (une liste perso montre aussi les versions des groupes). */
const lmvDests = l => wSpaces().filter(x => x !== 'officiel' && x !== spaceOf(l));
const lmvCan = l => !!l && spCanWrite(spaceOf(l)) && lmvDests(l).length > 0;
/* chansons de la liste à copier dans dest (versions montrées par la liste) */
function lmvMissing(l, dest) {
  if (dest === 'me') return [];
  const out = [];
  for (const fam of l.songIds || []) {
    const s = listSong(l, fam);
    if (s && !famVersion(fam, dest)) out.push(s);
  }
  return out;
}
let LMV = null;
function lmvOpen() {
  const l = S.lists.get(S.curList);
  if (!lmvCan(l)) return toast('Tu n’as pas d’autre espace où déplacer cette liste');
  const D = lmvDests(l);
  LMV = { id: l.id, dest: LMV && LMV.id === l.id && D.includes(LMV.dest) ? LMV.dest : D[0] };
  lmvRender();
}
function lmvRender() {
  const l = LMV && S.lists.get(LMV.id);
  if (!l) return closeModal();
  const D = lmvDests(l),
    dest = LMV.dest,
    from = spaceOf(l),
    miss = lmvMissing(l, dest),
    chips = `<div class="spsp cpd" role="group" aria-label="Destination">${D.map(x => `<button class="${x === dest ? 'on' : ''}" data-a="lmvdest" data-k="${esc(x)}" aria-pressed="${x === dest}">${esc(spName(x))}</button>`).join('')}</div>`,
    pts = [];
  if (dest !== 'me') pts.push(`Les membres de ${esc(spName(dest))} la verront.`);
  if (from !== 'me') pts.push(`Elle disparaît de ${esc(spName(from))} pour ses membres.`);
  if (miss.length)
    pts.push(
      `${miss.length > 1 ? plural(miss.length, 'chanson') + ' ne sont' : '« ' + esc(miss[0].title || 'Sans titre') + ' » n’est'} pas dans ${esc(spName(dest))} : ${miss.length > 1 ? 'elles y seront copiées' : 'elle y sera copiée'}, comme quand tu ajoutes une chanson à une liste du groupe.` +
        (miss.some(s => spaceOf(s) === 'me') ? ' Tes versions perso suivront ces copies, sans doublon.' : '')
    );
  else if (dest === 'me' && (l.songIds || []).length)
    pts.push(`Les chansons de ${esc(spName(from))} restent dans le groupe : ta liste les montre tant que tu en fais partie.`);
  modal(
    `${mhead('Déplacer « ' + esc(l.name) + ' »', 'Aujourd’hui dans ' + esc(spName(from)))}<p class="msec" style="margin-top:0">Vers</p>${chips}<ul class="lmvpts">${pts.map(p => `<li>${p}</li>`).join('')}</ul><div class="g2" style="margin-top:12px"><button class="big" data-a="mclose">Annuler</button><button class="big acc" data-a="lmvgo">Déplacer vers ${esc(spName(dest))}</button></div>`
  );
}
async function lmvRun() {
  const l = LMV && S.lists.get(LMV.id),
    dest = LMV && LMV.dest;
  LMV = null;
  if (!l || !spCanWrite(spaceOf(l)) || !spCanWrite(dest) || dest === spaceOf(l)) return closeModal();
  const miss = lmvMissing(l, dest);
  closeModal();
  let err = 0,
    fol = 0;
  for (const s of miss)
    try {
      await saveSong(cpMake(s, dest, false));
      if (await dupFollow(s)) fol++; // ma version perso, identique à la copie, la suit (5.73)
    } catch (e) {
      console.error(e);
      err++;
    }
  const n = { ...clone(l), id: 'l' + gid(), sp: dest };
  await saveList(n);
  S.lists.delete(l.id);
  await DB.del('lists', l.id);
  if (S.curList === l.id) S.curList = n.id;
  if (S.listCtx && S.listCtx.id === l.id) S.listCtx = { ...S.listCtx, id: n.id };
  clAll();
  if (miss.length > 1) pkAfter(fol ? [dest, 'me'] : [dest]); // écriture en masse (OL1), comme cpRun
  const c = miss.length - err;
  toast(
    `Liste « ${l.name} » déplacée vers ${spName(dest)}` +
      (c ? ` · ${plural(c, 'chanson')} copiée${c > 1 ? 's' : ''}` : '') +
      (fol ? ` · ${fol > 1 ? fol + ' versions perso suivent' : 'ta version perso suit'} maintenant la copie` : '') +
      (err ? ` · ${plural(err, 'erreur')}` : '')
  );
  render();
}

/* ---------- actions ---------- */
Object.assign(A, {
  dupkeep: () => {
    const L = DUP.L || [];
    DUP.L = null;
    for (const id of L) {
      const s = S.songs.get(id);
      if (s) DUP.keep[id] = +s.updated || 0;
    }
    saveMeta('dupkeep', DUP.keep);
    closeModal();
  },
  dupgo: async () => {
    const L = DUP.L || [],
      c0 = S.cur;
    DUP.L = null;
    closeModal();
    let n = 0;
    for (const id of L) if (await dupFollow(S.songs.get(id))) n++;
    if (!n) return;
    toast(n > 1 ? `${n} versions perso suivent maintenant leur version identique` : 'Ta version perso suit maintenant la version identique');
    if (S.view === 'song' && S.cur !== c0) openSong(S.cur, S.listCtx);
    else render();
  },
  cpone: () => {
    const s = cur();
    closeModal();
    if (s) cpOpen({ pre: s.id });
  },
  /* sélection multiple : depuis la recherche, ou depuis le menu d'une liste (ses chansons) */
  cpbulk: () => cpOpen({}),
  cplist: () => {
    const l = S.lists.get(S.curList);
    closeModal();
    if (l) cpOpen({ list: l });
  },
  lmvopen: () => lmvOpen(),
  lmvdest: b => {
    if (!LMV) return;
    LMV.dest = b.dataset.k;
    lmvRender();
  },
  lmvgo: () => lmvRun(),
  cpdest: b => {
    if (!CP) return;
    CP.dest = b.dataset.k;
    if (CP.dest === 'me') CP.mode = 'copy';
    cpRender();
  },
  cpmode: b => {
    if (!CP) return;
    CP.mode = b.dataset.m === 'move' ? 'move' : 'copy';
    cpRender();
  },
  cpall: () => {
    const P = CP && CP.P;
    if (!P) return;
    const ok = P.rows.filter(x => cpCan(x.s)),
      all = ok.length && ok.every(x => CP.sel.has(x.s.id));
    for (const x of ok) all ? CP.sel.delete(x.s.id) : CP.sel.add(x.s.id);
    P.update();
    cpChrome();
  },
  cpdiff: b => {
    const s = S.songs.get(b.dataset.id),
      t = s && tgtHas(s.fam || famOf(s.id), CP.dest);
    if (!s || !t) return;
    diffModal({
      title: s.title,
      a: clone(strip(t)),
      b: clone(strip(s)),
      la: 'Dans ' + spName(CP.dest),
      lb: spName(spaceOf(s)),
      back: cpRender,
      backLbl: 'Copier'
    });
  },
  cpgo: () => {
    if (!CP || !CP.sel.size) return;
    const ids = [...CP.sel].filter(id => cpCan(S.songs.get(id))),
      j = { mode: CP.mode, dest: CP.dest, ids, done: 0, t0: Date.now() };
    if (!ids.length) return;
    // copie depuis Perso : les versions perso suivent leur copie (pas de doublon, 5.73), on le dit avant
    const np = j.mode === 'copy' && j.dest !== 'me' ? ids.filter(id => spaceOf(S.songs.get(id)) === 'me').length : 0;
    if (np) {
      S.mfn = () => cpRun(j);
      return modal(
        `<p class="mq">Copier ${plural(ids.length, 'chanson')} vers ${esc(spName(j.dest))} ? ${np > 1 ? `Tes ${np} versions perso deviennent des chansons suivies` : 'Ta version perso devient une chanson suivie'} : pour éviter deux versions identiques, ${np > 1 ? 'elles montrent' : 'elle montre'} la copie de ${esc(spName(j.dest))}, et tes listes, favoris et annotations restent. Les anciennes versions restent dans l’historique.</p><div class="g2"><button class="big" data-a="cpback">Retour</button><button class="big acc" data-a="mok">Copier</button></div>`
      );
    }
    if (j.mode === 'move' && ids.length) {
      S.mfn = () => cpRun(j);
      return modal(
        `<p class="mq">Déplacer ${plural(ids.length, 'chanson')} vers ${esc(spName(j.dest))} ? Tes versions perso deviennent des chansons suivies : elles montrent la version de ${esc(spName(j.dest))}, et tes listes, favoris et annotations restent. Les anciennes versions restent dans l’historique.</p><div class="g2"><button class="big" data-a="cpback">Retour</button><button class="big acc" data-a="mok">Déplacer</button></div>`
      );
    }
    cpRun(j);
  },
  cpback: () => cpRender(),
  cpstop: () => {
    if (CPJ) CPJ.stop = true;
  },
  cpresume: () => {
    const j = S.cpjob;
    S.cpjob = null;
    if (j) cpRun(j);
  },
  cpgive: () => {
    S.cpjob = null;
    DB.del('meta', 'cpjob').catch(() => {});
    closeModal();
  },
  revback: () => {
    const s = cur(),
      t = backTo(s);
    if (!s || !t) return;
    const same = diffCount(strip(t), strip(s)) === 0,
      sp = spaceOf(s),
      go = async () => {
        const fam = s.fam || famOf(s.id);
        await cpRemoveKeep(s);
        refSet(sp, fam, { s: s.up.s, id: s.up.id });
        cpRetab(s.id, t.id);
        clAll();
        toast(`Retour à la version de ${spName(t.sp)} : ta version modifiée reste dans l’historique`);
        openSong(t.id, S.listCtx);
      };
    closeModal();
    if (same) return go();
    S.mfn = go;
    modal(
      `<p class="mq">Revenir à la version de ${esc(spName(s.up.s))} ? Ta version modifiée (différente de la source) est retirée ; elle reste dans l’historique des versions.</p><div class="g2"><button class="big" data-a="mclose">Annuler</button><button class="big dan" data-a="mok">Revenir</button></div>`
    );
  },
  provmenu: () => provModal(),
  provopen: b => {
    if (!S.songs.has(b.dataset.id)) return;
    if (E && E.dirty) return toast('Enregistre ou annule d’abord tes changements');
    closeModal();
    if (E) {
      E.info = false;
      E.infoOnly = false;
      E = null;
    }
    openSong(b.dataset.id);
  },
});
