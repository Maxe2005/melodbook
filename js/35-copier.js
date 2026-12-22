/* ---------- copier, suivre, déplacer, provenance (specs 5.0, § 5.4, 6.2 à 6.6 ; AD2) ----------
   - Copier vers… (menu ⋯ de la chanson, sélection multiple depuis la recherche et le menu d'une liste) : fenêtre
     « colcard » avec la destination en tête, puis les chansons à cocher (songPicker, mode check). Une copie crée
     fam__dest avec up (la version copiée) et cp ; si la destination a déjà la famille, la ligne le dit et propose
     « Voir les différences ».
   - Déplacer vers… (depuis Perso seulement, § 6.4) : copie, puis la version perso devient un renvoi (S.refs, f = voulu).
     Il tient des centaines de chansons : lots de 20, barre de progression, travail gardé dans meta › cpjob
     (reprise proposée au démarrage si l'appareil a été fermé en route) ; la synchro ne part qu'à la fin (clAll).
   - Suivre : « Ajouter à Perso / à Groupe A » crée un renvoi (perso → groupe ou officiel, groupe → officiel).
   - Revenir à la version suivie (menu de l'étiquette, § 6.3) ; Provenance (§ 6.5, menu de l'étiquette et fenêtre Infos).
   - Originale supprimée (§ 6.6) : refOrph ; entrées indisponibles des listes (§ 5.4) : listWhy. */

/* ---------- renvois : petits outils ---------- */
/* une version de l'espace remplace son renvoi (appelée par saveSong) */
function refDrop(s) {
  if (!S.refs || !S.refs.size || !s || !s.fam) return;
  if (S.refs.delete(refKey(spaceOf(s), s.fam))) refsSave();
}
/* pose un renvoi voulu : l'espace sp montre la version ref ({ s, id }) de la famille */
function refSet(sp, fam, ref) {
  S.refs.set(refKey(sp, fam), { sp, fam, ref: { s: ref.s, id: ref.id }, u: Date.now(), ...(sp === 'me' ? { f: 1 } : {}) });
  refsSave();
}
/* renvois possibles : perso → groupe ou officiel, groupe → officiel (§ 2.3) */
const refOkFor = (dest, srcSp) => (dest === 'me' ? srcSp !== 'me' : srcSp === 'officiel' && dest !== 'officiel');
/* l'espace dest a-t-il déjà quelque chose de cette famille (version ou renvoi) ? */
const famIn = (fam, dest) => !!tgtHas(fam, dest) || (S.refs.has(refKey(dest, fam)) && !!famRefTo(fam, dest, famVers(fam)));

/* ---------- familles disparues (§ 6.6) ----------
   GONE : famille → { at, sp, id, t, snap? } pour les chansons retirées de l'appareil par une suppression ; snap : la
   dernière version connue, gardée seulement quand un renvoi de groupe y menait (« Garder une copie dans le
   groupe »). Gardé dans meta › gone, 150 familles au plus. */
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
    mine = [...S.refs.values()].filter(r => r.fam === fam && r.ref.id === s.id),
    toGroup = mine.some(r => r.sp !== 'me');
  GONE[fam] = { at: Date.now(), sp: spaceOf(s), id: s.id, t: s.title || '' };
  if (toGroup) GONE[fam].snap = clone(strip(s));
  goneSave();
  // renvoi perso (voulu, ou porté par la couche perso quand plus rien d'autre ne montre la famille) : adaptation perso
  const rest = famVers(fam).filter(v => v.id !== s.id && spaceOf(v) !== 'me'),
    implicit = !rest.length && !persoEmpty(persoOf(fam));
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
/* « Garder une copie dans le groupe » : renvoi de groupe dont l'originale a disparu (Éditeurs et Admins) */
const keepOk = (l, fam) => {
  const g = GONE[fam];
  return !!g && !!g.snap && l && l.sp !== 'me' && spCanWrite(l.sp) && !famVers(fam).length && S.refs.has(refKey(l.sp, fam));
};
async function keepCopy(l, fam) {
  const g = GONE[fam];
  if (!keepOk(l, fam)) return;
  const n = cpMake(normalizeSong(clone(g.snap)) || g.snap, l.sp, false);
  await saveSong(n);
  clSoon();
  toast(`Copie gardée dans ${spName(l.sp)}`);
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
    `${mhead((CP.mode === 'move' ? 'Déplacer vers ' : 'Copier vers ') + esc(dn), CP.list ? 'Chansons de « ' + esc(CP.list.name) + ' »' : '')}<p class="msec" style="margin-top:0">Destination</p>${chips}${seg}<div id="cpk" class="gsres gspk"></div><button class="big w acc" style="margin-top:12px" id="cpnext" data-a="cpgo" disabled></button>`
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
    move = j.mode === 'move';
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
    const e = j.err || 0;
    toast(
      `${plural(N - e, 'chanson')} ${j.mode === 'move' ? 'déplacée' + (N - e > 1 ? 's' : '') : 'copiée' + (N - e > 1 ? 's' : '')} vers ${spName(j.dest)}` +
        (e ? ` · ${plural(e, 'erreur')}` : '')
    );
    clAll();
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

/* ---------- menu ⋯ de la chanson : Copier vers…, Ajouter à… (suivre) ---------- */
/* lien en haut de la recherche : plusieurs chansons à la fois (seulement s'il y a un autre espace où écrire) */
function cpEntryHTML() {
  return S.songs.size && cpDests().length > 1
    ? `<button class="lnk cpent" data-a="cpbulk">${ic('copy')}Copier ou déplacer plusieurs chansons…</button>`
    : '';
}
function cpTiles(s) {
  if (!s || s._demo) return [];
  const t = [],
    fam = s.fam || famOf(s.id);
  if (cpDests().some(x => x !== spaceOf(s))) t.push(tile('cpone', 'copy', 'Copier vers…'));
  for (const sp of new Set(['me', ...spaceChoices().map(x => x[0])]))
    if (sp !== 'all' && sp !== 'officiel' && refOkFor(sp, spaceOf(s)) && (sp === 'me' || spCanWrite(sp)) && !famIn(fam, sp))
      t.push(tile('cpfollow', 'link', 'Ajouter à ' + esc(spName(sp)), `data-sp="${esc(sp)}"`));
  return t;
}
/* ---------- revenir à la version suivie ---------- */
/* version que suivait l'adaptation s, si on peut y revenir */
function backTo(s) {
  if (!s || !s.up || s._demo) return null;
  const sp = spaceOf(s),
    t = S.songs.get(s.up.id);
  if (!t || !verOk(t) || spaceOf(t) !== s.up.s || !refOkFor(sp, s.up.s)) return null;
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
  const fam = s.fam || famOf(s.id),
    row = (k, v) => `<div class="prow"><span class="pk">${k}</span><span class="pv">${v}</span></div>`,
    out = [row('Famille', `<code>${esc(fam)}</code>`), row('Espace actuel', esc(spName(spaceOf(s))))];
  out.push(s.up ? row('Adaptation de', provLink(s.up, open)) : row('Source directe', 'aucune : version originale'));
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
  return t ? snav('revback', 'undo', 'Revenir à la version de ' + esc(spName(s.up.s)), 'garde cette adaptation dans l’historique') : '';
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
    clSoon();
    toast(`« ${s.title || 'Chanson'} » copiée dans ${spName(l.sp)} et ajoutée à la liste`);
    done && done();
  };
  modal(
    `<p class="mq">« ${esc(s.title || 'Sans titre')} » n’est pas dans ${esc(spName(l.sp))}. La copier dans le groupe pour l’ajouter à la liste « ${esc(l.name)} » ?</p><div class="g2"><button class="big" data-a="mclose">Annuler</button><button class="big acc" data-a="mok">Copier et ajouter</button></div>`
  );
  return true;
}

/* ---------- actions ---------- */
Object.assign(A, {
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
      back: cpRender
    });
  },
  cpgo: () => {
    if (!CP || !CP.sel.size) return;
    const ids = [...CP.sel].filter(id => cpCan(S.songs.get(id))),
      j = { mode: CP.mode, dest: CP.dest, ids, done: 0, t0: Date.now() };
    if (!ids.length) return;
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
  cpfollow: b => {
    const s = cur(),
      sp = b.dataset.sp;
    closeModal();
    if (!s || !refOkFor(sp, spaceOf(s))) return;
    refSet(sp, s.fam || famOf(s.id), { s: spaceOf(s), id: s.id });
    clAll();
    toast(`« ${s.title} » ajoutée à ${spName(sp)} : tu suis la version de ${spName(spaceOf(s))}`);
    rSong();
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
        toast(`Retour à la version de ${spName(t.sp)} : ton adaptation reste dans l’historique`);
        openSong(t.id, S.listCtx);
      };
    closeModal();
    if (same) return go();
    S.mfn = go;
    modal(
      `<p class="mq">Revenir à la version de ${esc(spName(s.up.s))} ? Ton adaptation (différente de la source) est retirée ; elle reste dans l’historique des versions.</p><div class="g2"><button class="big" data-a="mclose">Annuler</button><button class="big dan" data-a="mok">Revenir</button></div>`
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
  lkeep: b => {
    const l = S.lists.get(S.curList),
      fam = l && l.songIds[+b.dataset.i];
    closeModal();
    if (l && fam) keepCopy(l, fam).then(() => rList());
  }
});
