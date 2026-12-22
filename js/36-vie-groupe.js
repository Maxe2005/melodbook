/* ---------- vie d'un groupe (specs 5.0, § 8.3 à 8.5 ; VG1) ----------
   - Quitter (§ 8.3) : écran « Avant de partir » (chansons du groupe à copier dans Perso), puis seule ma clé disparaît
     du document du groupe (les règles le permettent à tout membre sauf le propriétaire), puis le ménage.
   - Exclusion constatée (§ 8.4) : la découverte (serveur) ne trouve plus un groupe connu. L'appareil cache tout de
     suite ses chansons (VG.lost, verOk), propose de copier dans Perso celles que je suivais ou avais en liste, puis
     fait le ménage. Groupe supprimé (§ 8.5) : même chemin, avec le message de suppression.
   - Réintégrer (§ 8.4) : un groupe quitté qui revient ; une copie perso identique à la version du groupe est
     signalée (« la retirer pour suivre le groupe ? »).
   - Transférer la propriété (§ 8.1, D8) : vers un admin du groupe (gpEdit, js/25-groupe.js).
   - Supprimer (§ 8.5, propriétaire) : confirmation avec saisie du nom, del: true (le groupe disparaît pour tous),
     puis l'appareil efface les documents par lots de 500 (chansons et leur historique, listes, paquets,
     propositions) et le document du groupe en dernier ; travail gardé dans meta › vg (reprise au démarrage).
   Ménage d'un groupe sur l'appareil : grpPurge(gid, why). Les copies perso et les chansons officielles restent.
   État gardé dans meta › vg : { lost: { gid: { why, n, at } }, left: { gid: { why, n, at } }, del: { gid: { n, at } } }. */
const VG = {
  self: new Set(), // groupes que je quitte ou supprime moi-même : pas d'annonce « vous ne faites plus partie »
  lost: new Map(), // groupes perdus (exclu, supprimé) dont le ménage attend ma réponse : gid → { why, n, at }
  left: {}, // groupes quittés ou perdus (réintégration) : gid → { why, n, at }
  del: {}, // suppressions en cours (propriétaire) : gid → { n, at }
  nm: {}, // noms des groupes connus, gardés pour les annoncer quand le groupe n'est plus lisible
  rj: new Set(), // groupes revenus : copie identique à signaler quand leurs chansons sont arrivées
  pick: null, // écran de choix des chansons à copier
  run: null // suppression en cours sur cet appareil
};
const vgSave = () =>
  saveMeta('vg', { lost: Object.fromEntries(VG.lost), left: VG.left, del: VG.del, nm: VG.nm });
const vgWhyTxt = (why, n) =>
  why === 'del'
    ? `${n} a été supprimé par son propriétaire`
    : why === 'acc'
      ? `Ton accès en ligne a été retiré : tu ne fais plus partie de ${n}`
      : `Tu ne fais plus partie de ${n}`;
async function vgBoot() {
  try {
    const o = await DB.get('meta', 'vg');
    if (!o || typeof o !== 'object') return;
    for (const [g, x] of Object.entries(o.lost || {})) if (lbOk(g) && x) VG.lost.set(g, x);
    for (const [g, x] of Object.entries(o.left || {})) if (lbOk(g) && x) VG.left[g] = x;
    for (const [g, x] of Object.entries(o.del || {})) if (lbOk(g) && x) VG.del[g] = x;
    for (const [g, x] of Object.entries(o.nm || {})) if (lbOk(g) && typeof x === 'string') VG.nm[g] = x;
  } catch (e) {}
  if (VG.lost.size) setTimeout(vgLostNext, 2500);
}

/* ---------- constats de la découverte (appelé par clDiscover, réponse du serveur seulement) ----------
   gone : groupes connus que la découverte ne trouve plus ; dels : ceux qu'elle voit marqués del ; back : groupes
   nouveaux ou revenus ; names : nom de chaque groupe trouvé. */
function vgDiscovered(gone, dels, back, names) {
  let ch = false;
  for (const [g, n] of Object.entries(names || {}))
    if (n && VG.nm[g] !== n) {
      VG.nm[g] = n;
      ch = true;
    }
  if (ch) vgSave();
  for (const g of back) {
    VG.self.delete(g);
    if (VG.left[g]) {
      delete VG.left[g];
      VG.rj.add(g);
      vgSave();
    }
    if (VG.lost.has(g)) {
      // revenu avant que j'aie répondu : rien à faire, ses chansons redeviennent visibles
      VG.lost.delete(g);
      vgSave();
      if (VG.pick && VG.pick.g === g) {
        VG.pick = null;
        closeModal();
      }
      setTimeout(render, 300);
    }
  }
  for (const g of gone) {
    if (VG.self.has(g) || VG.lost.has(g) || VG.del[g]) continue;
    const d = CL.grps.get(g) && CL.grps.get(g).data,
      n = (d && d.name) || VG.nm[g] || spName(g);
    if (dels.has(g)) vgLose(g, 'del', n);
    else if (d && d.del) vgLose(g, 'del', n);
    else {
      // absent de la découverte : exclu, ou groupe déjà effacé ? une lecture tranche (l'identifiant libre se lit)
      vgLose(g, 'out', n);
      CL.fs
        .collection('groups')
        .doc(g)
        .get({ source: 'server' })
        .then(
          s => {
            clCount(1, 0);
            if (!s.exists && VG.lost.has(g)) {
              VG.lost.get(g).why = 'del';
              vgSave();
              vgLostRefresh();
            }
          },
          () => {}
        );
    }
  }
}
/* un groupe est perdu : ses chansons sont cachées tout de suite, le ménage attend ma réponse */
function vgLose(g, why, n) {
  VG.lost.set(g, { why, n: n || g, at: Date.now() });
  vgSave();
  setTimeout(() => {
    render();
    vgLostNext();
  }, 300);
}
/* l'écran de choix montré pour un groupe perdu (un à la fois) */
function vgLostNext() {
  if (VG.pick || !VG.lost.size) return;
  if (!$('#modal').hidden) return void setTimeout(vgLostNext, 4000); // une autre fenêtre est ouverte
  const [g, x] = VG.lost.entries().next().value;
  vgPickOpen(g, x.why, x.n);
}
function vgLostRefresh() {
  if (VG.pick && VG.lost.has(VG.pick.g)) {
    VG.pick.why = VG.lost.get(VG.pick.g).why;
    vgPickRender();
  }
}

/* ---------- chansons d'un groupe à copier dans Perso ---------- */
/* une ligne par famille : la version du groupe ; « déjà dans Perso » si j'ai ma version */
function vgSongs(g) {
  const m = new Map();
  for (const s of S.songs.values()) {
    if (s._demo || spaceOf(s) !== g) continue;
    const fam = s.fam || famOf(s.id);
    if (!m.has(fam) || s.id === fam) m.set(fam, s);
  }
  return [...m.values()].sort((a, b) =>
    String(a.title || '').localeCompare(String(b.title || ''), 'fr', { sensitivity: 'base' })
  );
}
/* je la suivais (renvoi perso, ou couche perso sans autre version) ou je l'avais dans une liste d'un autre espace */
function vgWanted(g, s) {
  const fam = s.fam || famOf(s.id),
    r = S.refs.get(refKey('me', fam));
  if (r && r.ref && r.ref.s === g) return true;
  if (!persoEmpty(persoOf(fam)) && !S.songs.has(fam + '__me')) {
    const other = [...S.songs.values()].some(
      v => (v.fam || famOf(v.id)) === fam && spaceOf(v) !== g && spaceOf(v) !== 'me' && verOk(v)
    );
    if (!other) return true;
  }
  for (const l of S.lists.values()) if ((l.sp || 'me') !== g && l.songIds.includes(fam)) return true;
  return false;
}
/* mode : quit (je quitte), lost (exclu ou supprimé), del (je supprime, propriétaire) */
function vgPickOpen(g, mode, n) {
  const L = vgSongs(g),
    sel = new Set();
  for (const s of L) if (!tgtHas(s.fam || famOf(s.id), 'me') && vgWanted(g, s)) sel.add(s.id);
  VG.pick = { g, mode: mode === 'quit' || mode === 'gdel' ? mode : 'lost', why: mode, n: n || spName(g), L, sel, q: '' };
  vgPickRender();
}
function vgPickRender() {
  const P = VG.pick;
  if (!P) return;
  const q = norm(P.q || ''),
    can = s => !tgtHas(s.fam || famOf(s.id), 'me'),
    rows = P.L.filter(s => !q || norm((s.title || '') + ' ' + (s.artist || '')).includes(q)),
    okN = P.L.filter(can).length,
    n = [...P.sel].length,
    title =
      P.mode === 'quit' ? 'Avant de partir' : P.mode === 'gdel' ? 'Avant de supprimer' : vgWhyTxt(P.why, P.n),
    sub =
      P.mode === 'quit'
        ? `Tu quittes ${esc(P.n)}. Coche les chansons à garder dans Perso : tu perds l’accès aux autres et aux listes du groupe.`
        : P.mode === 'gdel'
          ? `Coche les chansons de ${esc(P.n)} à garder dans ton espace Perso. Elles sont cochées si tu les suis ou les as dans une liste.`
          : `Ses chansons et ses listes vont être effacées de cet appareil. Coche celles à garder dans Perso (cochées : celles que tu suivais ou avais dans une liste).`;
  const list = rows.length
    ? rows
        .map(s => {
          const ok = can(s),
            on = ok && P.sel.has(s.id);
          return `<li><button class="vgck${on ? ' on' : ''}" data-a="vgtog" data-id="${esc(s.id)}" role="checkbox" aria-checked="${on}"${ok ? '' : ' aria-disabled="true"'}><span class="gsck">${on ? ic('check') : ''}</span><span class="vgt"><span class="t1">${esc(s.title || 'Sans titre')}</span><span class="a1">${ok ? esc(s.artist || '') : 'déjà dans Perso'}</span></span></button></li>`;
        })
        .join('')
    : `<li class="sm vgnone">${P.L.length ? 'Aucune chanson ne correspond.' : 'Aucune chanson dans ce groupe.'}</li>`;
  const go =
    P.mode === 'quit'
      ? ['Copier et quitter', 'Quitter sans copier']
      : P.mode === 'gdel'
        ? ['Copier et supprimer', 'Supprimer sans copier']
        : ['Garder dans Perso', 'Ne rien garder'];
  modal(
    `${mhead(esc(title), sub, P.mode === 'lost' ? 'vglater' : 'mclose')}${
      P.L.length > 8
        ? `<div class="srch vgq">${ic('search')}<input type="search" id="vgq" placeholder="Chercher une chanson" autocomplete="off" aria-label="Chercher une chanson" value="${esc(P.q || '')}"></div>`
        : ''
    }${
      okN
        ? `<div class="row gsall"><button class="linkb" data-a="vgall">${okN && P.L.filter(can).every(s => P.sel.has(s.id)) ? 'Tout désélectionner' : 'Tout sélectionner'}</button><span class="sm">${n ? plural(n, 'chanson') + ' cochée' + (n > 1 ? 's' : '') : ''}</span></div>`
        : ''
    }<ul class="vgl">${list}</ul><div class="g2 vgbt"><button class="big" data-a="vgno">${go[1]}</button><button class="big acc" data-a="vgok"${n ? '' : ' disabled'}>${go[0]}</button></div>`
  );
  $('#modal .card').classList.add('vgcard');
  const i = $('#vgq');
  if (i && P.focus) {
    i.focus();
    i.setSelectionRange(i.value.length, i.value.length);
  }
}
document.addEventListener('input', e => {
  if (e.target.id !== 'vgq' || !VG.pick) return;
  VG.pick.q = e.target.value;
  VG.pick.focus = true;
  vgPickRender();
  VG.pick.focus = false;
});
/* copie dans Perso les chansons cochées (adaptations fam__me, comme Copier vers…) */
async function vgCopy(P) {
  let n = 0;
  for (const id of P.sel) {
    const s = S.songs.get(id);
    if (!s || tgtHas(s.fam || famOf(s.id), 'me')) continue;
    await saveSong(cpMake(s, 'me', false));
    n++;
  }
  return n;
}

/* ---------- ménage d'un groupe sur l'appareil ---------- */
async function grpPurge(g, why) {
  if (!lbOk(g) || g === 'me' || g === 'officiel') return;
  const n = (VG.lost.get(g) || {}).n || VG.nm[g] || spName(g),
    at = Date.now();
  for (const key of [...clRDirty]) if (key.startsWith(g + '|')) clRDirty.delete(key);
  // familles qui disparaissent de l'appareil : la raison reste pour les entrées de listes (listWhy)
  const songs = [...S.songs.values()].filter(s => spaceOf(s) === g);
  for (const s of songs) {
    const fam = s.fam || famOf(s.id);
    if (!famVers(fam).some(v => spaceOf(v) !== g)) GONE[fam] = { at, sp: g, id: s.id, t: s.title || '', why, gn: n };
  }
  for (const s of songs) {
    S.songs.delete(s.id);
    IX.delete(s.id);
    await DB.del('songs', s.id).catch(() => {});
    try {
      for (const v of await DB.versionsOf(s.id)) await DB.del('versions', v.vid);
    } catch (e) {}
    if (S.tabs.some(t => t.id === s.id)) closeTab(s.id);
  }
  for (const s of songs) persoDrop(s.id);
  goneSave();
  for (const l of [...S.lists.values()])
    if (l.sp === g) {
      S.lists.delete(l.id);
      await DB.del('lists', l.id).catch(() => {});
      if (S.curList === l.id) S.curList = null;
      if (S.listCtx && S.listCtx.id === l.id) S.listCtx = null;
    }
  // renvois du groupe, et renvois perso qui menaient au groupe
  let rd = false;
  for (const [k, r] of [...S.refs])
    if (r.sp === g || (r.ref && r.ref.s === g)) {
      S.refs.delete(k);
      rd = true;
    }
  if (rd) refsSave();
  S.hist = S.hist.filter(h => S.songs.has(h.id));
  saveMeta('history', S.hist);
  // synchro : plus d'écoute (clSetGroups arrête aussi celle du document), plus de copie en ligne connue
  clSetGroups(LIBS.slice(1).filter(x => x !== g));
  CL.grps.delete(g);
  const M = CL.meta;
  for (const k of ['s', 'l']) {
    for (const [id, o] of Object.entries((M.rx[g] && M.rx[g][k]) || {}))
      if (o && o.x) DB.del('meta', crKey(g, k, id)).catch(() => {});
    for (const id of Object.keys((M.b[g] && M.b[g][k]) || {})) clBaseSet(g, k, id, null);
  }
  for (const o of [M.b, M.su, M.rx, M.pk, CL.R, CL.rl, CL.gen, CL.ready, CL.unsub]) delete o[g];
  stoOcDrop(x => x === g); // copie compressée (js/32-stockage.js)
  for (const k of [...CL.cfl.keys()]) if (CL.cfl.get(k).lb === g) CL.cfl.delete(k);
  M.gl = (M.gl || []).filter(x => x !== g);
  clSaveMeta();
  VG.lost.delete(g);
  VG.left[g] = { why, n, at };
  vgSave();
  if (GP.open === g) GP.open = null;
  if (S.prefs.lspc === g) delete S.prefs.lspc;
  if (S.prefs.spc === g) {
    S.prefs.spc = 'all';
    savePrefs();
  }
  render();
}

/* ---------- quitter (§ 8.3) ---------- */
async function vgLeave(g) {
  const me = gpMe();
  if (!gpReady() || !navigator.onLine) return toast('Pas de réseau : quitte le groupe en ligne'), false;
  VG.self.add(g);
  try {
    const ref = CL.fs.collection('groups').doc(g);
    await CL.fs.runTransaction(async tx => {
      const s = await tx.get(ref),
        x = s.exists ? s.data() || {} : null;
      if (!x || !x.m || !(me in x.m)) return; // déjà parti
      if (x.owner === me) throw { code: 'owner' };
      const m = { ...x.m };
      delete m[me];
      tx.update(ref, { m, emails: (x.emails || []).filter(e => e !== me), u: Date.now() });
    });
    clCount(1, 1);
    return true;
  } catch (e) {
    VG.self.delete(g);
    console.warn('quitter', e && e.code);
    toast(
      e && e.code === 'owner'
        ? 'Le propriétaire ne peut pas quitter : transfère d’abord la propriété'
        : 'Impossible de quitter le groupe' + (e && e.code ? ' (' + e.code + ')' : '')
    );
    return false;
  }
}

/* ---------- réintégration (§ 8.4) ---------- */
/* copies perso identiques à la version d'un groupe revenu (appelé par clRefresh) */
function vgRejoinCheck() {
  if (!VG.rj.size || !$('#modal').hidden) return;
  for (const g of [...VG.rj]) {
    if (!grpIn(g) || !(CL.ready[g] && CL.ready[g].s && CL.ready[g].l)) continue;
    VG.rj.delete(g);
    const same = [];
    for (const s of S.songs.values()) {
      if (spaceOf(s) !== 'me' || s._demo) continue;
      const fam = s.fam || famOf(s.id),
        v = famVers(fam).find(x => spaceOf(x) === g);
      if (v && diffCount(strip(v), strip(s)) === 0) same.push([s.id, v.id]);
    }
    if (!same.length) continue;
    VG.same = { g, L: same };
    const one = same.length === 1 ? S.songs.get(same[0][0]) : null;
    modal(
      `<h2>De retour dans ${esc(spName(g))}</h2><p class="mq">${
        one
          ? `Ta copie de « ${esc(one.title || 'Sans titre')} » est identique à celle du groupe. La retirer pour suivre le groupe ?`
          : `${same.length} de tes copies perso sont identiques à celles du groupe. Les retirer pour suivre le groupe ?`
      }</p><p class="sm">${same.length > 1 ? 'Elles restent' : 'Elle reste'} dans l’historique des versions.</p><div class="g2"><button class="big" data-a="mclose">Garder ${same.length > 1 ? 'mes copies' : 'ma copie'}</button><button class="big acc" data-a="vgsame">Suivre le groupe</button></div>`
    );
    return;
  }
}

/* ---------- supprimer un groupe (§ 8.5) ---------- */
function vgDelAsk(g) {
  const d = gpData(g);
  if (!d) return;
  const songs = vgSongs(g).length,
    lists = [...S.lists.values()].filter(l => l.sp === g).length,
    mem = gpMembers(d).filter(e => e !== gpMe()).length;
  modal(
    `<h2>Supprimer « ${esc(d.name)} » ?</h2><ul class="vgdl"><li>${plural(songs, 'chanson')} et leur historique de versions (jusqu’à 20 par chanson)</li><li>${plural(lists, 'liste')}</li><li>${mem ? `${plural(mem, 'membre')} ${mem > 1 ? 'perdront' : 'perdra'} l’accès ; ${mem > 1 ? 'ils pourront' : 'il pourra'} garder une copie des chansons ${mem > 1 ? 'qu’ils suivaient' : 'qu’il suivait'}` : 'aucun autre membre'}</li></ul><p class="mq"><b>C’est définitif</b> : rien ne pourra être restauré. Les chansons officielles et les copies perso ne sont pas touchées.</p><p class="sm">Pour confirmer, écris le nom du groupe :</p><input type="text" id="vgdn" autocomplete="off" aria-label="Nom du groupe" placeholder="${esc(d.name)}" style="width:100%;margin:8px 0"><div class="g2"><button class="big" data-a="mclose">Annuler</button><button class="big dan" id="vgdgo" data-a="vgdel1" data-id="${esc(g)}" disabled>Supprimer</button></div>`
  );
  setTimeout(() => $('#vgdn') && $('#vgdn').focus(), 50);
}
document.addEventListener('input', e => {
  if (e.target.id !== 'vgdn') return;
  const b = $('#vgdgo'),
    d = b && gpData(b.dataset.id);
  if (b) b.disabled = !d || e.target.value.trim() !== String(d.name || '').trim();
});
/* temps 1 : del: true (une écriture : le groupe disparaît pour tous) */
async function vgDelMark(g) {
  if (!gpReady() || !navigator.onLine) return toast('Pas de réseau : supprime le groupe en ligne'), false;
  VG.self.add(g);
  try {
    await CL.fs.collection('groups').doc(g).update({ del: true, u: Date.now() });
    clCount(0, 1);
    return true;
  } catch (e) {
    VG.self.delete(g);
    console.warn('supprimer', e && e.code);
    toast(
      e && e.code === 'permission-denied'
        ? 'Les règles de la base refusent la suppression (seul le propriétaire peut supprimer le groupe)'
        : 'Impossible de supprimer le groupe' + (e && e.code ? ' (' + e.code + ')' : '')
    );
    return false;
  }
}
/* temps 2 : efface les documents par lots de 500, le document du groupe en dernier ; repris au démarrage */
async function vgDelRun(g) {
  if (VG.run || !CL.user || !CL.fs || !navigator.onLine || CL.acc !== 'ok') return;
  const job = VG.del[g];
  if (!job) return;
  VG.run = { g, n: 0 };
  vgDelShow();
  const root = CL.fs.collection('groups').doc(g),
    gone = async refs => {
      for (let i = 0; i < refs.length; i += 500) {
        const b = CL.fs.batch();
        for (const r of refs.slice(i, i + 500)) b.delete(r);
        await b.commit();
        clCount(0, Math.min(500, refs.length - i));
        VG.run.n += Math.min(500, refs.length - i);
        vgDelShow();
      }
    };
  try {
    for (const col of ['songs', 'lists', 'packs', 'props']) {
      for (;;) {
        const q = await root.collection(col).limit(500).get();
        clCount(Math.max(1, q.size), 0);
        if (q.empty) break;
        const refs = [];
        // l'historique de chaque chanson d'abord, dans les mêmes lots que les chansons
        if (col === 'songs')
          for (const d of q.docs) {
            const h = await d.ref.collection('h').get();
            clCount(Math.max(1, h.size), 0);
            refs.push(...h.docs.map(x => x.ref));
          }
        await gone([...refs, ...q.docs.map(d => d.ref)]);
      }
    }
    await root.delete();
    clCount(0, 1);
    delete VG.del[g];
    VG.self.delete(g);
    vgSave();
    VG.run = null;
    vgDelShow();
    toast(`« ${job.n} » est supprimé`);
  } catch (e) {
    console.warn('suppression du groupe', e && e.code);
    VG.run = null;
    vgDelShow();
    toast('Suppression interrompue : elle reprendra à la prochaine ouverture en ligne');
  }
}
/* barre de progression discrète dans Compte et groupes */
function vgDelShow() {
  const c = $('#vgdelbar');
  if (c) c.outerHTML = vgDelHTML();
}
function vgDelHTML() {
  const k = Object.keys(VG.del);
  if (!k.length) return '<div id="vgdelbar" hidden></div>';
  const r = VG.run;
  return `<div class="vgdel" id="vgdelbar"><p class="sm"><b>Suppression en cours</b> : ${k
    .map(g => '« ' + esc(VG.del[g].n) + ' »')
    .join(', ')}, ${r ? `${plural(r.n, 'document')} effacé${r.n > 1 ? 's' : ''}…` : 'reprendra dès que l’app sera en ligne.'}</p></div>`;
}
/* au démarrage, compte accepté : reprend les suppressions interrompues (appelé par clAccStart) */
function vgResume() {
  for (const g of Object.keys(VG.del)) {
    VG.self.add(g);
    setTimeout(() => vgDelRun(g), 1500);
  }
}

/* ---------- bas de la page d'un groupe (gpRender, GP2) ---------- */
function vgGroupCardsHTML(g, d) {
  const me = gpMe(),
    busy = GP.busy ? ' disabled' : '';
  if (d.owner !== me) return `<button class="gpquit" data-a="vgquit"${busy}>Quitter le groupe</button>`;
  return `<h2 class="gph2">Gestion du groupe</h2><div class="gpmg"><button class="gpmgr" data-a="vgownopen"${busy}><span><span class="t1">Transférer la propriété</span><span class="a1">Nécessaire avant de quitter le groupe</span></span><span class="gpchev">${ic('right')}</span></button><button class="gpmgr dan" data-a="vgdel"${busy}><span><span class="t1">Supprimer le groupe…</span><span class="a1">Pour tout le monde, définitif</span></span></button></div>`;
}

Object.assign(A, {
  vgtog: b => {
    const P = VG.pick,
      s = P && S.songs.get(b.dataset.id);
    if (!s || tgtHas(s.fam || famOf(s.id), 'me')) return;
    if (P.sel.has(s.id)) P.sel.delete(s.id);
    else P.sel.add(s.id);
    vgPickRender();
  },
  vgall: () => {
    const P = VG.pick;
    if (!P) return;
    const ok = P.L.filter(s => !tgtHas(s.fam || famOf(s.id), 'me'));
    if (ok.every(s => P.sel.has(s.id))) P.sel.clear();
    else for (const s of ok) P.sel.add(s.id);
    vgPickRender();
  },
  // « Plus tard » : le groupe reste caché, la question revient au prochain démarrage
  vglater: () => {
    VG.pick = null;
    closeModal();
  },
  vgok: () => A.vgdo(true),
  vgno: () => A.vgdo(false),
  vgdo: async copy => {
    const P = VG.pick;
    if (!P) return;
    VG.pick = null;
    closeModal();
    if (P.mode === 'quit') {
      if (!(await vgLeave(P.g))) return;
    } else if (P.mode === 'gdel') {
      if (!(await vgDelMark(P.g))) return;
      logAdd('gsup', { g: P.g, n: P.n });
      VG.del[P.g] = { n: P.n, at: Date.now() };
      vgSave();
    }
    const k = copy ? await vgCopy(P) : 0;
    await grpPurge(P.g, P.mode === 'quit' ? 'quit' : P.mode === 'gdel' ? 'del' : P.why);
    clAll();
    toast(
      (P.mode === 'quit' ? `Tu as quitté ${P.n}` : P.mode === 'gdel' ? `« ${P.n} » supprimé pour tous` : `${P.n} est effacé de cet appareil`) +
        (k ? ` · ${plural(k, 'chanson')} gardée${k > 1 ? 's' : ''} dans Perso` : '')
    );
    if (S.view === 'mset' && S.moreSec === 'compte') rMore();
    if (P.mode === 'gdel') vgDelRun(P.g);
    else setTimeout(vgLostNext, 600);
  },
  vgquit: () => {
    const g = GP.open,
      d = gpData(g);
    if (!d) return;
    if (d.owner === gpMe()) return toast('Le propriétaire ne peut pas quitter : transfère d’abord la propriété');
    if (!navigator.onLine) return toast('Pas de réseau : quitte le groupe en ligne');
    vgPickOpen(g, 'quit', d.name);
  },
  // fenêtre « Transférer la propriété » : les administrateurs, les autres grisés
  vgownopen: () => {
    const g = GP.open,
      d = gpData(g),
      me = gpMe();
    if (!d || d.owner !== me) return;
    const L = gpMembers(d).filter(e => e !== me),
      adm = L.filter(e => gpRoleOf(d, e) === 'a');
    if (!adm.includes(GP.own)) GP.own = adm[0] || '';
    modal(
      `<h2>Transférer la propriété</h2><p class="sm">${adm.length ? 'Choisis un administrateur. Tu resteras administrateur et pourras ensuite quitter le groupe.' : 'Aucun autre administrateur : nomme d’abord un membre administrateur (touche sa ligne dans Membres).'}</p><div class="gpros">${
        L.length
          ? L.sort((a, b) => (gpRoleOf(d, a) === 'a' ? 0 : 1) - (gpRoleOf(d, b) === 'a' ? 0 : 1))
              .map(e => {
                const ok = gpRoleOf(d, e) === 'a';
                return `<button class="gpro${e === GP.own ? ' on' : ''}" data-a="vgownpick" data-em="${esc(e)}"${ok ? '' : ' disabled'} aria-pressed="${e === GP.own}"><b>${esc(gpName(d, e))}</b><small>${esc(e)} · ${esc(gpRoleName(gpRoleOf(d, e)))}${ok ? '' : ' : nomme d’abord ce membre administrateur'}</small></button>`;
              })
              .join('')
          : '<p class="sm"><em>Tu es seul dans le groupe : invite d’abord quelqu’un.</em></p>'
      }</div>${adm.length ? `<button class="big acc" style="width:100%;margin-top:8px" data-a="vgown">Transférer à ${esc(gpName(d, GP.own))}</button>` : '<div class="g2" style="margin-top:8px"><button class="big" data-a="mclose">Fermer</button></div>'}`
    );
  },
  vgownpick: b => {
    GP.own = b.dataset.em || '';
    A.vgownopen();
  },
  vgown: () => {
    const g = GP.open,
      em = GP.own,
      d = gpData(g);
    if (!g || !em || !d) return;
    ask(
      `Transférer la propriété à ${gpName(d, em)} (${em}) ? Tu resteras administrateur ; ${gpName(d, em)} pourra supprimer le groupe ou te transférer à nouveau la propriété.`,
      'Transférer',
      () =>
        gpEdit(g, (m, x) => {
          if (x.owner !== gpMe()) return 'Tu n’es plus le propriétaire de ce groupe';
          if (m[em] !== 'a') return em + ' doit d’abord être administrateur';
          return { owner: em };
        }).then(ok => {
          if (!ok) return;
          logAdd('transf', { g, n: (gpData(g) || {}).name, txt: 'Nouveau propriétaire : ' + em });
          toast(em + ' est maintenant propriétaire');
        }),
      false
    );
  },
  vgdel: () => {
    const g = GP.open;
    if (!gpData(g) || gpData(g).owner !== gpMe()) return;
    if (!navigator.onLine) return toast('Pas de réseau : supprime le groupe en ligne');
    vgDelAsk(g);
  },
  vgdel1: b => {
    const g = b.dataset.id,
      d = gpData(g);
    if (!d) return closeModal();
    closeModal();
    vgPickOpen(g, 'gdel', d.name);
  },
  vgsame: async () => {
    const X = VG.same;
    VG.same = null;
    closeModal();
    if (!X) return;
    let n = 0;
    for (const [sid, vid] of X.L) {
      const s = S.songs.get(sid),
        v = S.songs.get(vid);
      if (!s || !v) continue;
      await cpRemoveKeep(s);
      refSet('me', s.fam || famOf(s.id), { s: X.g, id: v.id });
      cpRetab(s.id, v.id);
      n++;
    }
    clAll();
    render();
    toast(`${plural(n, 'chanson')} : tu suis de nouveau ${spName(X.g)}`);
  }
});
