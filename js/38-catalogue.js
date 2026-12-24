/* ---------- catalogue officiel (specs 5.0, § 7.3 et 10.1 ; CO1) ----------
   § 10.1 Le catalogue (groups/officiel) est une bibliothèque synchronisée comme un groupe, ajoutée à LIBS pour tout
   compte accepté (clSetGroups, js/22-synchro.js) : lecture seule pour tous, écrit par le super admin, qui y
   travaille comme dans un groupe dont il est administrateur, sans propositions. Pas de listes. Accès retiré :
   offPurge() retire le catalogue de l'appareil ; une chanson officielle que je suivais devient une adaptation
   perso (refOrph). Le réglage « Garder le catalogue officiel sur cet appareil » est dans js/32-stockage.js.
   § 7.3 Propositions au catalogue (tout compte accepté sauf le super admin) : menu de l'étiquette de version ›
   « Proposer au catalogue », depuis
     - une adaptation perso d'une chanson officielle (up.s = officiel) : modification de l'officielle ;
     - une chanson perso originale que le catalogue n'a pas : nouvelle chanson (proposition sans id) ;
     - une chanson d'un groupe dont je suis admin (CDC § 11.5) : modification ou nouvelle chanson, champ s = groupe.
   Document groups/officiel/props/{fam}~{uid} (js/35-propositions.js, propSend), examiné par le super admin : bandeau
   de la recherche › Voir (catListOpen : Plus › Administration › Catalogue, CO2b).
   Effets côté auteur (boîte de réception) :
     - adaptation acceptée en entier : elle redevient suivie (D7, propFollow) ;
     - nouvelle chanson acceptée : l'officielle naît avec la même famille (fam__officiel, ctb = l'auteur « cree ») ;
       la chanson perso de l'auteur devient un renvoi vers elle si elle n'a pas changé depuis l'envoi (catFollow ;
       attend, si besoin, que l'officielle soit arrivée sur l'appareil : meta › catfol) ;
     - chanson de groupe acceptée en entier (k: 'cat-grp') : l'admin voit « Retirer… » dans le bandeau, et la ligne
       « Retirer la version du groupe » dans le menu des versions ; rien n'est fait sans lui (catReplAsk). Retirée,
       la version du groupe laisse ses listes montrer l'officielle (plus de renvoi de groupe depuis la 5.24) ;
     - en partie : signal de nouvelle version (§ 7.1) ; refusée : le message. Chaque acceptation va dans log. */

/* ---------- § 10.1 accès retiré : le catalogue quitte l'appareil ---------- */
async function offPurge() {
  const songs = [...S.songs.values()].filter(s => spaceOf(s) === 'officiel');
  for (const s of songs) {
    try {
      await refOrph(s); // renvoi perso vers l'officielle : adaptation perso (js/35-copier.js, § 6.6)
    } catch (e) {}
  }
  for (const key of [...clRDirty]) if (key.startsWith('officiel|')) clRDirty.delete(key);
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
  let rd = false;
  for (const [k, r] of [...S.refs])
    if (r.sp === 'officiel' || (r.ref && r.ref.s === 'officiel')) {
      S.refs.delete(k);
      rd = true;
    }
  if (rd) refsSave();
  S.hist = S.hist.filter(h => S.songs.has(h.id));
  saveMeta('history', S.hist);
  const M = CL.meta;
  for (const k of ['s', 'l']) {
    for (const [id, o] of Object.entries((M.rx.officiel && M.rx.officiel[k]) || {}))
      if (o && o.x) DB.del('meta', crKey('officiel', k, id)).catch(() => {});
    for (const id of Object.keys((M.b.officiel && M.b.officiel[k]) || {})) clBaseSet('officiel', k, id, null);
  }
  for (const o of [M.b, M.su, M.rx, M.pk, CL.R, CL.rl, CL.gen, CL.ready, CL.unsub]) delete o.officiel;
  stoOcDrop(x => x === 'officiel'); // copie compressée (js/32-stockage.js)
  clSaveMeta();
  if (S.prefs.spc === 'officiel') {
    S.prefs.spc = 'all';
    savePrefs();
  }
  render();
}

/* ---------- § 7.3 proposer au catalogue ---------- */
const offOf = fam => famVers(fam).find(v => spaceOf(v) === 'officiel') || null;
/* ce que la version affichée peut proposer au catalogue : { s: espace d'origine, id: version officielle de départ
   ('' : nouvelle chanson) }, ou null */
function propCatOf(s) {
  if (!s || s._demo || !CL.user || !CL.fs || CL.acc !== 'ok' || isSuperUser() || !LIBS.includes('officiel'))
    return null;
  const sp = spaceOf(s),
    fam = s.fam || famOf(s.id),
    off = offOf(fam),
    fromOff = s.up && s.up.s === 'officiel' && off;
  if (sp === 'officiel') return null;
  if (sp !== 'me' && !clIsAdmin(sp)) return null; // une chanson de groupe : ses admins seulement (CDC § 11.5)
  if (fromOff) return { s: sp, id: s.up.id };
  if (off) return null; // la famille est au catalogue, mais cette version n'en part pas
  if (sp === 'me' && s.up) return null; // adaptation perso d'une chanson de groupe : c'est au groupe de proposer
  return { s: sp, id: '' };
}
/* super admin : « Publier dans l'officiel » depuis ma version perso ou de groupe (js/40-admin.js, chargé à la demande) */
const ownPubOk = s =>
  !!s &&
  !s._demo &&
  !S.vis &&
  isSuperUser() &&
  CL.acc === 'ok' &&
  LIBS.includes('officiel') &&
  spCanWrite('officiel') &&
  spaceOf(s) !== 'officiel';
function catPropFromSong() {
  const s = cur(),
    q = propCatOf(s);
  if (!q) return;
  closeModal();
  propAsk({ g: 'officiel', fam: s.fam || famOf(s.id), id: q.id, s: q.s, mine: s.id, song: clone(strip(s)), fromEd: false });
}

/* ---------- § 7.3 examen par le super admin ----------
   La liste des propositions est dans Plus › Administration › Catalogue (js/40-admin.js, CO2b) : le bandeau de la
   recherche y mène. catPropsHTML() sert aux deux ; la fenêtre de catListOpen ne reste qu'en secours, hors ligne
   (l'Administration ne s'ouvre qu'en ligne). */
let CATL = false; // fenêtre des propositions ouverte
function catPropsHTML() {
  const L = propList('officiel');
  return L.length
    ? `<ul class="hl gpl" id="catprops">${L.map(p => {
        const s = propSong(p),
          who = p.n || String(p.by || '').split('@')[0],
          kind = !p.id ? 'nouvelle chanson' : 'modification',
          from = p.s && p.s !== 'me' ? ' · depuis ' + (VG.nm[p.s] || spName(p.s)) : '';
        return `<li class="lrow"><button class="o" data-a="propopen" data-g="officiel" data-p="${esc(p.pid)}"><span><span class="t1">${esc((s && s.title) || 'Sans titre')}<span class="tag ps">${kind}</span></span><span class="a1">par ${esc(who)}${esc(from)} · ${esc(ago(+p.u))}${p.txt ? ' · « ' + esc(p.txt.slice(0, 80)) + ' »' : ''}</span></span></button><span style="color:var(--mute)">${ic('right')}</span></li>`;
      }).join('')}</ul>`
    : '<p class="sm">Aucune proposition en attente.</p>';
}
function catListHTML() {
  return `<div id="catlist">${mhead('Propositions au catalogue · ' + propList('officiel').length, 'Envoyées par les comptes acceptés et les admins de groupe.')}${catPropsHTML()}<button class="big w" style="margin-top:12px" data-a="mclose">Fermer</button></div>`;
}
function catListOpen() {
  if (!isSuperUser()) return;
  closeModal();
  // mode administration › Catalogue › Propositions (specs 5.5, § 2.2)
  if (navigator.onLine || typeof admEnter === 'function') return adminOpen('cat', 'props');
  CATL = true;
  modal(catListHTML());
}
/* la liste se met à jour en direct tant qu'elle est ouverte (propRefresh) */
function catListRefresh() {
  if (typeof admCatRefresh === 'function') admCatRefresh(); // Administration › Catalogue ouverte
  const m = $('#modal');
  if (!CATL) return;
  if (m && !m.hidden && $('#catlist')) modal(catListHTML());
  else CATL = false;
}
/* restauration d'une version officielle (fenêtre Versions de la chanson, ou Administration › Catalogue) : toujours
   écrite dans le journal (§ 10.4) */
function offRestoLog(s, at) {
  if (!s || spaceOf(s) !== 'officiel') return;
  logAdd('resto', {
    fam: s.fam || famOf(s.id),
    n: s.title || 'Sans titre',
    txt: 'Version du ' + dateLong(+at || Date.now()) + ' restaurée'
  });
}
/* nouvelle chanson proposée : Voir la chanson, Ajouter au catalogue, Refuser */
function catNewOpen(c, who) {
  CATL = false;
  const { p, prop } = c;
  modal(
    `${mhead('Nouvelle chanson pour le catalogue', esc(prop.title || 'Sans titre') + (prop.artist ? ' — ' + esc(prop.artist) : ''))}<p class="sm">Proposée ${esc(ago(+p.u))} par ${esc(who)}${p.by ? ' (' + esc(p.by) + ')' : ''}${p.s && p.s !== 'me' ? ', depuis le groupe ' + esc(VG.nm[p.s] || spName(p.s)) : ''}. Le catalogue n’a pas encore cette chanson : acceptée, elle y entre avec ${esc(who)} comme créateur.</p>${p.txt ? `<blockquote class="prmsg">${esc(p.txt)}</blockquote>` : ''}<div class="catprev sbody">${bodyHTML(prop)}</div><div class="row prbtns" style="margin-top:14px"><button class="btn acc" data-a="catnew" data-p="${esc(p.pid)}">${ic('check')}Ajouter au catalogue</button><button class="btn dan" data-a="propno" data-g="officiel" data-p="${esc(p.pid)}">Refuser</button></div><button class="big w" style="margin-top:12px" data-a="mclose">Plus tard</button>`
  );
}
/* Ajouter au catalogue : l'officielle naît avec la famille de l'auteur, qui en est le créateur */
async function catNew(pid) {
  const c = await propCtx('officiel', pid);
  if (!c) return;
  if (!c.nw) return propOpen('officiel', pid); // la famille est entrée au catalogue entre-temps
  if (!spCanWrite('officiel')) return toast('Seul l’administrateur du catalogue peut l’ajouter');
  const fam = String(c.p.fam || famOf(c.prop.id)),
    n = clone(c.prop);
  if (!fam || !/^[\w-]+$/.test(fam)) return toast('Proposition illisible');
  for (const f of ['up', 'cp', 'lock', 'opened', '_demo', ...PERSO]) delete n[f];
  Object.assign(n, {
    id: fam + '__officiel',
    fam,
    sp: 'officiel',
    created: Date.now(),
    ctb: sanCtb([{ n: c.p.n || String(c.p.by || '').split('@')[0] || 'auteur', k: 'cree' }])
  });
  closeModal();
  await saveSong(n);
  clSendNow(n.id);
  await propDone(c, 'prop-ok', '', n.id);
  render();
}

/* ---------- effets côté auteur ---------- */
const CAT = { fol: null }; // fam → { id: officielle attendue, o: ma version, upd } (meta › catfol)
async function catFolLoad() {
  if (CAT.fol) return CAT.fol;
  let o = null;
  try {
    o = await DB.get('meta', 'catfol');
  } catch (e) {}
  if (!CAT.fol) CAT.fol = o && typeof o === 'object' ? o : {};
  return CAT.fol;
}
const catFolSave = () => saveMeta('catfol', CAT.fol || {});
/* ma chanson (perso originale ou de groupe) entrée au catalogue : elle devient un renvoi vers l'officielle */
async function catFollow(x) {
  const fam = typeof x.fam === 'string' ? x.fam : '',
    oid = typeof x.id === 'string' ? x.id : '',
    rec = propRecOf('officiel', fam),
    o = rec && rec.id ? S.songs.get(rec.id) : famVers(fam).find(v => spaceOf(v) === 'me' && !v.up);
  if (!fam || !oid || !o || spaceOf(o) !== 'me') return '';
  const off = S.songs.get(oid),
    same = (rec && rec.id === o.id && rec.upd && +rec.upd === +o.updated) || (off && propSame(o, off));
  if (!same) return ' Ta version perso a changé depuis : elle reste, avec le signal de nouvelle version.';
  if (!off) {
    await catFolLoad();
    CAT.fol[fam] = { id: oid, o: o.id, upd: +o.updated || 0 };
    catFolSave();
    return ' Ta chanson perso suivra la version officielle dès qu’elle sera arrivée sur cet appareil.';
  }
  await catFollowDo(o, off);
  return ' Ta chanson perso suit maintenant la version officielle.';
}
async function catFollowDo(o, off) {
  const fam = o.fam || famOf(o.id);
  await cpRemoveKeep(o); // l'historique de l'appareil garde ma version
  refSet('me', fam, { s: 'officiel', id: off.id });
  cpRetab(o.id, off.id);
  clSoon();
  if (S.cur === off.id && S.view === 'song') openSong(off.id);
  else render();
}
/* publiée au catalogue par le super admin depuis ma bibliothèque (notification k: 'cat', 5.73) : ma version perso, si
   elle est identique à l'officielle, la suit (dupFollow, js/35-copier.js) ; officielle pas encore sur l'appareil :
   suivi en attente (CAT.fol, upd 0 : seulement si le contenu est identique). txt : le texte de la notification. */
async function catPubTake(x, txt) {
  const fam = typeof x.fam === 'string' ? x.fam : '',
    oid = typeof x.id === 'string' ? x.id : '',
    a = fam && S.songs.get(fam + '__me'),
    base = txt.replace(/\s*Ta version n’est pas modifiée\.\s*$/, ''),
    keep = base + ' Ta version n’est pas modifiée.';
  if (x.g !== 'officiel' || !a || !oid) return keep;
  const off = S.songs.get(oid);
  if (!off) {
    await catFolLoad();
    CAT.fol[fam] = { id: oid, o: a.id, upd: 0 };
    catFolSave();
    return base + ' Si ta version perso est identique, elle suivra la version officielle dès son arrivée sur cet appareil.';
  }
  const t = await dupFollow(a);
  if (!t) return keep;
  dupShow(t);
  return base + ' T' + dupTxt(t).slice(1) + '.';
}
/* suivis en attente : l'officielle est-elle arrivée ? (à chaque clRefresh) */
async function catFolCheck() {
  await catFolLoad();
  let ch = false;
  for (const [fam, f] of Object.entries(CAT.fol)) {
    const off = S.songs.get(f.id),
      o = S.songs.get(f.o);
    if (!o || spaceOf(o) !== 'me') {
      delete CAT.fol[fam];
      ch = true;
      continue;
    }
    if (!off || spaceOf(off) !== 'officiel') continue;
    delete CAT.fol[fam];
    ch = true;
    if ((f.upd && +o.updated === +f.upd) || propSame(o, off)) await catFollowDo(o, off);
  }
  if (ch) catFolSave();
}
/* chanson de groupe acceptée en entier au catalogue : l'admin décide de retirer la version du groupe */
const catGrpTxt = x =>
  ` Tu peux retirer la version de ${VG.nm[x.g] || spName(x.g)} : ses listes montreront la version officielle (identique).`;
function catGrpCan(x) {
  const g = x.g,
    fam = x.fam;
  return !!(g && fam && clIsAdmin(g) && tgtHas(fam, g) && offOf(fam));
}
function catReplAsk(g, fam) {
  const gs = tgtHas(fam, g),
    off = offOf(fam);
  if (!gs || !off || !clIsAdmin(g)) return toast('Plus possible : la chanson ou les droits ont changé');
  if (grpLocked(gs) && !clIsAdmin(g)) return toast('Chanson verrouillée');
  const same = propSame(gs, off);
  ask(
    `Retirer la version de ${spName(g)} ? Ses listes montreront la version officielle${same ? ' (identique)' : ''}, qui avance avec le catalogue.${same ? '' : ' Les différences restent dans l’historique des versions de cet appareil.'}`,
    'Retirer',
    async () => {
      const g2 = tgtHas(fam, g),
        o2 = offOf(fam);
      if (!g2 || !o2 || !clIsAdmin(g)) return toast('Plus possible : la chanson ou les droits ont changé');
      await cpRemoveKeep(g2);
      cpRetab(g2.id, o2.id);
      clSoon();
      if (IB.N) {
        IB.N = IB.N.filter(y => !(y.k === 'cat-grp' && y.g === g && y.fam === fam));
        inboxSave();
      }
      toast(`Version de ${spName(g)} retirée : ses listes montrent la version officielle`);
      if (S.view === 'song' && S.cur === o2.id) openSong(o2.id);
      else render();
    },
    false
  );
}

/* ---------- branchements ---------- */
{
  // menu des versions : Proposer au catalogue ; Retirer la version du groupe (admin d'un groupe)
  const pr0 = VER_SLOTS.proposer;
  VER_SLOTS.proposer = (s, V) => {
    let h = pr0(s, V);
    const q = propCatOf(s);
    if (q) {
      const r = propRecOf('officiel', s.fam || famOf(s.id));
      h += snav('catprop', 'share', 'Proposer au catalogue', r ? 'en attente · ' + esc(ago(r.at)) : '');
    }
    const sp = spaceOf(s),
      fam = s.fam || famOf(s.id),
      off = offOf(fam);
    if (sp !== 'me' && sp !== 'officiel' && off && clIsAdmin(sp) && propSame(s, off))
      h += snav('catrepl2', 'layers', 'Retirer la version du groupe', 'identique à l’officielle');
    if (ownPubOk(s)) h += snav('ownpub', 'share', 'Publier dans l’officiel', off ? 'passages choisis' : 'chanson entière');
    return h;
  };
  const cr0 = clRefresh;
  clRefresh = (...a) => {
    cr0(...a);
    if (CAT.fol === null || Object.keys(CAT.fol).length) catFolCheck();
  };
}
Object.assign(A, {
  catprop: () => catPropFromSong(),
  ownpub: () => adminLoad().then(() => admPubOwn(), () => toast('Mode administration indisponible : vérifie le réseau')),
  catnew: b => catNew(b.dataset.p),
  catrepl: b => {
    const x = (IB.N || []).find(y => y.id === b.dataset.i);
    if (x) catReplAsk(x.g, x.fam);
  },
  catrepl2: () => {
    const s = cur();
    if (!s) return;
    closeModal();
    catReplAsk(spaceOf(s), s.fam || famOf(s.id));
  }
});
