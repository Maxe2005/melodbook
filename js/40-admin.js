/* ---------- Plus › Administration (specs 5.0, § 9.1 et 10.3) ----------
   Chargé à la demande par adminOpen() (js/13-plus-creer.js), hors de FILES (sw.js) et de index.html. Visible
   seulement pour le super admin : la protection est dans les règles Firestore (isSuper()), le bouton n'est qu'un
   confort. En ligne seulement : tout est lu en direct, rien n'est gardé sur l'appareil.

   Première section (ES2) : Utilisateurs › Demandes d'accès. Chaque nouveau compte écrit requests/{uid} à sa
   première connexion ; le super admin accepte ou refuse (access/{uid} = { ok, email, u }, la demande est
   effacée), et peut retirer l'accès plus tard (ok: false) ou le rendre. Une demande dit aussi dans quels groupes
   l'adresse est déjà invitée (« invité dans Groupe A »), pour aider à décider. CO2a ajoute les sections par
   onglets (table ADM_SECS, que CO2b complète avec le Catalogue), les comptes en détail (profil, bibliothèque
   synchronisée en lecture seule et son historique), les groupes (membres, contenus en lecture, secours D16 :
   changer le propriétaire, supprimer) et le Journal (log, § 10.4). Une chanson ouverte ici est seulement affichée
   dans une fenêtre : rien n'est ajouté à la bibliothèque ni gardé sur l'appareil.
   CO2b : section Catalogue (propositions, chansons du catalogue, versions en ligne et restauration journalisée,
   contributeurs, provenance) et « Publier au catalogue » depuis une bibliothèque ou un groupe ouverts en lecture. */
const ADM = {
  sec: S.admSec || 'users', // S.admSec : section demandée avant le chargement (bandeau des propositions)
  st: 'load',
  req: [],
  acc: [],
  inv: new Map(),
  err: '',
  busy: new Set(),
  lib: null, // bibliothèque ouverte en lecture (compte ou groupe) : voir admLibOpen
  gl: { st: 'load', rows: [], err: '' }, // groupes
  lg: { st: 'load', rows: [], last: null, end: false, err: '' }, // journal
  cat: { q: '', n: 50, open: '', h: {} } // catalogue : recherche, nombre affiché, chanson ouverte, versions en ligne
};
const ADM_PAGE = 50;

async function admLoad() {
  ADM.st = 'load';
  ADM.err = '';
  try {
    const [rq, ac] = await Promise.all([
      CL.fs.collection('requests').orderBy('u', 'desc').limit(200).get(),
      CL.fs.collection('access').limit(500).get()
    ]);
    clCount(Math.max(1, rq.size) + Math.max(1, ac.size), 0);
    ADM.req = rq.docs.map(d => ({ uid: d.id, ...(d.data() || {}) }));
    ADM.acc = ac.docs
      .map(d => ({ uid: d.id, ...(d.data() || {}) }))
      .sort((a, b) => String(a.email || '').localeCompare(String(b.email || '')));
    // invitations en attente : les groupes où l'adresse figure déjà
    ADM.inv = new Map();
    await Promise.all(
      ADM.req
        .filter(r => typeof r.email === 'string' && r.email)
        .slice(0, 30)
        .map(async r => {
          try {
            const q = await CL.fs
              .collection('groups')
              .where('emails', 'array-contains', r.email)
              .limit(10)
              .get();
            clCount(Math.max(1, q.size), 0);
            ADM.inv.set(
              r.uid,
              q.docs
                .filter(d => !(d.data() || {}).del)
                .map(d => {
                  const x = d.data() || {};
                  return { name: x.name || d.id };
                })
            );
          } catch (e) {}
        })
    );
    // une demande déjà tranchée (accès écrit, demande pas effacée) n'est plus en attente
    const done = new Set(ADM.acc.map(a => a.uid));
    ADM.req = ADM.req.filter(r => !done.has(r.uid));
    CL.reqN = ADM.req.length;
    reqBadge();
    ADM.st = 'ok';
  } catch (e) {
    console.warn('administration', e && e.code);
    ADM.st = 'err';
    ADM.err = admErrTxt(e);
  }
}

const admWho = x =>
  `<span class="t1">${esc(x.name || (x.email || '').split('@')[0] || 'Sans nom')}</span><span class="a1">${esc(x.email || x.uid)}</span>`;
function admReqHTML(r) {
  const inv = ADM.inv.get(r.uid) || [],
    busy = ADM.busy.has(r.uid) ? ' disabled' : '';
  return `<li class="admr"><div class="admw">${admWho(r)}<span class="a1">${esc(r.prov === 'google.com' ? 'Google' : r.prov || '')}${r.u ? ' · ' + esc(ago(r.u)) : ''}</span>${inv
    .map(g => `<span class="adminv">invité dans ${esc(g.name)}</span>`)
    .join(
      ''
    )}</div><div class="row"><button class="btn acc" data-a="admok" data-uid="${esc(r.uid)}"${busy}>${ic('check')}Accepter</button><button class="btn dan" data-a="admno" data-uid="${esc(r.uid)}"${busy}>${ic('x')}Refuser</button></div></li>`;
}
function admAccHTML(a) {
  const busy = ADM.busy.has(a.uid) ? ' disabled' : '';
  return `<li class="admr"><div class="admw">${admWho(a)}${a.u ? `<span class="a1">${a.ok ? 'accepté' : 'refusé'} ${esc(ago(a.u))}</span>` : ''}</div><div class="row"><button class="btn" data-a="admuser" data-uid="${esc(a.uid)}">Voir</button>${
    a.ok
      ? `<button class="btn dan" data-a="admrm" data-uid="${esc(a.uid)}"${busy}>Retirer l’accès</button>`
      : `<button class="btn" data-a="admok" data-uid="${esc(a.uid)}"${busy}>${ic('check')}Accepter</button>`
  }</div></li>`;
}
/* ---------- sections ---------- */
const ADM_SECS = [
  { k: 'users', l: 'Utilisateurs', html: () => admUsersHTML(), load: () => admLoad() },
  { k: 'cat', l: 'Catalogue', html: () => admCatHTML() },
  { k: 'groups', l: 'Groupes', html: () => admGroupsHTML(), load: () => admGLoad() },
  { k: 'log', l: 'Journal', html: () => admLogHTML(), load: () => admLogLoad(true) }
];
const admSec = () => ADM_SECS.find(x => x.k === ADM.sec) || ADM_SECS[0];
const admSt = () => (ADM.sec === 'users' ? ADM.st : ADM.sec === 'groups' ? ADM.gl.st : ADM.sec === 'log' ? ADM.lg.st : 'ok');
const admErr = () => (ADM.sec === 'users' ? ADM.err : ADM.sec === 'groups' ? ADM.gl.err : ADM.lg.err);
const admErrTxt = e =>
  e && e.code === 'permission-denied'
    ? 'accès refusé par la base : les règles Firestore 5.0 sont-elles publiées ?'
    : (e && e.code) || 'erreur inconnue';
function admUsersHTML() {
  const ok = ADM.acc.filter(a => a.ok === true),
    no = ADM.acc.filter(a => a.ok !== true);
  return `<h2>Utilisateurs</h2><p class="sm">Chaque nouveau compte demande l’accès à sa première connexion. Accepté, il retrouve la synchro, ses groupes et le catalogue ; refusé, l’app reste locale sur ses appareils. Le super admin, toi, est toujours accepté.</p><h3 class="admh">Demandes d’accès${ADM.req.length ? ` <span class="pbadge">Demandes · ${ADM.req.length}</span>` : ''}</h3>${
    ADM.req.length
      ? `<ul class="hl adml">${ADM.req.map(admReqHTML).join('')}</ul>`
      : '<p class="sm">Aucune demande en attente.</p>'
  }<h3 class="admh">Comptes acceptés (${ok.length})</h3>${
    ok.length
      ? `<ul class="hl adml">${ok.map(admAccHTML).join('')}</ul>`
      : '<p class="sm">Aucun pour l’instant.</p>'
  }${no.length ? `<h3 class="admh">Comptes refusés ou retirés (${no.length})</h3><ul class="hl adml">${no.map(admAccHTML).join('')}</ul>` : ''}<button class="btn" style="margin-top:12px" data-a="admre">${ic('refresh')}Actualiser</button>`;
}
function rAdmin() {
  const v = $('#v-mset');
  if (!v || S.view !== 'mset' || S.moreSec !== 'admin') return;
  const head = `<button class="btn back" data-a="goback">${ic('back')}Plus</button><h1>Administration</h1>`;
  if (!isSuperUser()) {
    v.innerHTML =
      head + '<div class="card2"><p class="sm">Réservé à l’administrateur de Mélod’Book.</p></div>';
    return;
  }
  if (!navigator.onLine || !CL.fs) {
    v.innerHTML =
      head +
      `<div class="card2 adm"><p class="sm" role="status">Administration disponible en ligne seulement</p><button class="btn" style="margin-top:10px" data-a="admre">${ic('refresh')}Réessayer</button></div>`;
    return;
  }
  const sec = admSec(),
    tabs = `<div class="chips admtabs" role="tablist" aria-label="Sections">${ADM_SECS.map(
      x =>
        `<button role="tab" aria-selected="${x.k === sec.k}" class="${x.k === sec.k ? 'on' : ''}" data-a="admsec" data-k="${x.k}">${x.l}${x.soon ? ' · bientôt' : ''}${x.k === 'users' && ADM.req.length ? ` <span class="pbadge">${ADM.req.length}</span>` : ''}</button>`
    ).join('')}</div>`;
  let body;
  if (ADM.lib && sec.k !== 'cat') body = admLibHTML();
  else {
    if (sec.load && admSt() === 'load' && !ADM.loading) {
      ADM.loading = Promise.resolve(sec.load()).then(() => {
        ADM.loading = null;
        rAdmin();
      });
    }
    if (admSt() === 'load') body = '<p class="sm" role="status">Chargement…</p>';
    else if (admSt() === 'err')
      body = `<p class="err">Problème : ${esc(admErr())}</p><button class="btn" style="margin-top:10px" data-a="admre">${ic('refresh')}Réessayer</button>`;
    else body = sec.html();
  }
  v.innerHTML = head + tabs + `<div class="card2 adm">${body}</div>`;
}

/* accepte, refuse ou retire : access/{uid} écrit, la demande effacée (une seule écriture groupée) */
async function admDecide(uid, ok) {
  if (ADM.busy.has(uid)) return;
  const r = ADM.req.find(x => x.uid === uid),
    a = ADM.acc.find(x => x.uid === uid),
    email = String((r && r.email) || (a && a.email) || '').slice(0, 200);
  ADM.busy.add(uid);
  rAdmin();
  try {
    const b = CL.fs.batch();
    b.set(CL.fs.collection('access').doc(uid), { ok: !!ok, email, u: Date.now() });
    if (r) b.delete(CL.fs.collection('requests').doc(uid));
    await b.commit();
    clCount(0, r ? 2 : 1);
    ADM.req = ADM.req.filter(x => x.uid !== uid);
    const n = { uid, ok: !!ok, email, name: (r && r.name) || (a && a.name) || '', u: Date.now() };
    ADM.acc = [...ADM.acc.filter(x => x.uid !== uid), n].sort((x, y) =>
      String(x.email || '').localeCompare(String(y.email || ''))
    );
    CL.reqN = ADM.req.length;
    reqBadge();
    toast(ok ? 'Accès accordé à ' + (email || 'ce compte') : 'Accès refusé à ' + (email || 'ce compte'));
  } catch (e) {
    console.warn('administration', e && e.code);
    toast('Impossible d’enregistrer la décision' + (e && e.code ? ' (' + e.code + ')' : ''));
  }
  ADM.busy.delete(uid);
  rAdmin();
}
Object.assign(A, {
  admok: b => admDecide(b.dataset.uid, true),
  admno: b => {
    const r = ADM.req.find(x => x.uid === b.dataset.uid);
    ask(
      `Refuser l’accès à ${(r && r.email) || 'ce compte'} ? L’app restera locale sur ses appareils. Tu pourras l’accepter plus tard.`,
      'Refuser',
      () => admDecide(b.dataset.uid, false)
    );
  },
  admrm: b => {
    const a = ADM.acc.find(x => x.uid === b.dataset.uid);
    ask(
      `Retirer l’accès à ${(a && a.email) || 'ce compte'} ? Ses appareils arrêtent la synchro et ne lisent plus ses groupes ; ses chansons restent sur ses appareils.`,
      'Retirer',
      () => admDecide(b.dataset.uid, false)
    );
  },
  admre: () => {
    ADM.st = 'load';
    ADM.gl.st = 'load';
    ADM.lg = { st: 'load', rows: [], last: null, end: false, err: '' };
    ADM.lib = null;
    ADM.cat.h = {};
    rAdmin();
  }
});

/* ---------- groupes : liste, secours (D16) ---------- */
async function admGLoad() {
  ADM.gl.st = 'load';
  ADM.gl.err = '';
  try {
    const q = await CL.fs.collection('groups').limit(300).get();
    clCount(Math.max(1, q.size), 0);
    ADM.gl.rows = q.docs
      .filter(d => d.id !== 'officiel') // le catalogue : section Catalogue (CO2b)
      .map(d => ({ id: d.id, ...(d.data() || {}) }))
      .filter(x => x.m && typeof x.m === 'object')
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    ADM.gl.st = 'ok';
  } catch (e) {
    console.warn('administration', e && e.code);
    ADM.gl.st = 'err';
    ADM.gl.err = admErrTxt(e);
  }
}
const admGrp = id => ADM.gl.rows.find(x => x.id === id);
const admRole = r => (r === 'a' ? 'Administrateur' : r === 'e' ? 'Éditeur' : 'Lecteur');
function admGroupsHTML() {
  const L = ADM.gl.rows;
  return `<h2>Groupes</h2><p class="sm">Tous les groupes, dont tu n’es pas membre. Tu les lis ; en secours seulement, tu peux changer le propriétaire ou supprimer un groupe (toujours écrit dans le Journal).</p>${
    L.length
      ? `<ul class="hl adml">${L.map(
          g =>
            `<li class="admr"><div class="admw"><span class="t1">${esc(g.name || g.id)}</span><span class="a1">${esc(g.owner || '')} · ${plural(Object.keys(g.m || {}).length, 'membre')}${g.del ? ' · en cours de suppression' : ''}</span></div><div class="row"><button class="btn" data-a="admgrp" data-id="${esc(g.id)}">Ouvrir</button></div></li>`
        ).join('')}</ul>`
      : '<p class="sm">Aucun groupe pour l’instant.</p>'
  }<button class="btn" style="margin-top:12px" data-a="admre">${ic('refresh')}Actualiser</button>${vgDelHTML()}`;
}

/* ---------- bibliothèque en lecture (compte ou groupe) ----------
   ADM.lib = { k: 'u' | 'g', id, title, prof?, songs: [], lists: [], last: {}, end: {}, n: {}, h: {}, st } ; rien n'est
   gardé : les chansons sont lues, normalisées et affichées, jamais ajoutées à S.songs ni à IndexedDB. */
const admLibRef = L => CL.fs.collection(L.k === 'u' ? 'users' : 'groups').doc(L.id);
async function admLibOpen(k, id, title) {
  ADM.lib = { k, id, title, prof: null, songs: [], lists: [], last: {}, end: {}, h: {}, st: 'load', err: '', gone: 0 };
  rAdmin();
  const L = ADM.lib;
  try {
    if (k === 'u') {
      const p = await admLibRef(L).get();
      clCount(1, 0);
      L.prof = p.exists ? p.data() || {} : null;
    }
    await admLibMore(L, 'songs');
    await admLibMore(L, 'lists');
    L.st = 'ok';
  } catch (e) {
    console.warn('administration', e && e.code);
    L.st = 'err';
    L.err = admErrTxt(e);
  }
  if (ADM.lib === L) rAdmin();
}
async function admLibMore(L, col) {
  let q = admLibRef(L).collection(col).orderBy('u', 'desc').limit(ADM_PAGE);
  if (L.last[col]) q = q.startAfter(L.last[col]);
  const snap = await q.get();
  clCount(Math.max(1, snap.size), 0);
  if (snap.size) L.last[col] = snap.docs[snap.size - 1];
  L.end[col] = snap.size < ADM_PAGE;
  for (const d of snap.docs) {
    const r = d.data() || {};
    if (r.d) {
      L.gone++;
      continue;
    }
    let o = null;
    try {
      o = JSON.parse(r.j);
    } catch (e) {}
    if (!o || typeof o !== 'object') continue;
    if (col === 'songs') {
      if (o.ref) L.songs.push({ id: d.id, u: r.u, by: r.by, ref: o.ref, s: null });
      else L.songs.push({ id: d.id, u: r.u, by: r.by, s: normalizeSong({ ...o, sp: 'me' }) });
    } else {
      const l = normList({ ...o, sp: 'me' });
      if (l) L.lists.push({ id: d.id, u: r.u, l });
    }
  }
}
function admLibHTML() {
  const L = ADM.lib,
    back = `<button class="btn" data-a="admlibback">${ic('back')}${L.k === 'u' ? 'Utilisateurs' : 'Groupes'}</button>`;
  if (L.st === 'load') return back + '<p class="sm" role="status">Chargement…</p>';
  if (L.st === 'err') return `${back}<p class="err">Problème : ${esc(L.err)}</p>`;
  const songs = L.songs.map(
      x =>
        `<li class="lrow"><button class="o" data-a="admsong" data-id="${esc(x.id)}"><span><span class="t1">${esc(x.s ? x.s.title || 'Sans titre' : 'Chanson suivie')}</span><span class="a1">${x.s ? esc(x.s.artist || '') + (x.s.artist ? ' · ' : '') : ''}${x.u ? esc(ago(+x.u)) : ''}${x.by ? ' · ' + esc(String(x.by).split('@')[0]) : ''}${x.ref ? ' · renvoi vers ' + esc(spName(x.ref.s || '') || '') : ''}</span></span></button><span style="color:var(--mute)">${ic('right')}</span></li>`
    ),
    lists = L.lists.map(
      x =>
        `<li class="lrow"><button class="o" data-a="admlist" data-id="${esc(x.id)}"><span><span class="t1">${esc(x.l.name)}</span><span class="a1">${plural(x.l.songIds.length, 'chanson')}${x.u ? ' · ' + esc(ago(+x.u)) : ''}</span></span></button><span style="color:var(--mute)">${ic('right')}</span></li>`
    ),
    more = col =>
      L.end[col] ? '' : `<button class="btn" style="margin-top:8px" data-a="admlibmore" data-c="${col}">Afficher la suite</button>`;
  let h = back;
  if (L.k === 'u') {
    const a = ADM.acc.find(x => x.uid === L.id) || ADM.req.find(x => x.uid === L.id) || {},
      p = L.prof;
    h += `<h2>${esc((p && p.name) || a.name || L.title)}</h2><p class="sm">${esc((p && p.email) || a.email || L.id)}</p><ul class="admkv"><li><span>Compte</span><b>${a.ok === true ? 'accepté' : a.ok === false ? 'refusé ou retiré' : 'en attente'}</b></li><li><span>Synchro perso</span><b>${p ? (p.sync ? 'activée' : 'désactivée') : 'jamais activée'}</b></li>${p && p.u ? `<li><span>Profil mis à jour</span><b>${esc(ago(+p.u))}</b></li>` : ''}<li><span>Identifiant</span><b class="mono">${esc(L.id)}</b></li></ul>`;
  } else {
    const g = admGrp(L.id) || {};
    h += admGroupHead(g);
  }
  h += `<p class="sm" style="margin-top:10px">Lecture seule : ouvrir une chanson l’affiche ici, sans rien garder sur cet appareil.</p><h3 class="admh">Chansons (${L.songs.length}${L.end.songs ? '' : '+'})</h3>${
    songs.length ? `<ul class="hl gpl">${songs.join('')}</ul>${more('songs')}` : '<p class="sm">Aucune chanson synchronisée.</p>'
  }<h3 class="admh">Listes (${L.lists.length}${L.end.lists ? '' : '+'})</h3>${
    lists.length ? `<ul class="hl gpl">${lists.join('')}</ul>${more('lists')}` : '<p class="sm">Aucune liste.</p>'
  }${L.gone ? `<p class="sm">${plural(L.gone, 'élément supprimé')} non montré${L.gone > 1 ? 's' : ''}.</p>` : ''}`;
  return h;
}
/* en-tête d'un groupe : membres, rôles, secours */
function admGroupHead(g) {
  const m = g.m || {},
    ms = Object.keys(m).sort(
      (a, b) => (a === g.owner ? -1 : b === g.owner ? 1 : 0) || String(m[a]).localeCompare(String(m[b])) || a.localeCompare(b)
    ),
    admins = ms.filter(e => m[e] === 'a' && e !== g.owner);
  return `<h2>${esc(g.name || g.id)}</h2><p class="sm">Propriétaire : ${esc(g.owner || '?')}${g.del ? ' · <b>en cours de suppression</b>' : ''}</p><h3 class="admh">Membres (${ms.length})</h3><ul class="hl adml">${ms
    .map(
      e =>
        `<li class="admr"><div class="admw"><span class="t1">${esc(e)}</span></div><span class="adminv">${e === g.owner ? 'Propriétaire' : admRole(m[e])}</span></li>`
    )
    .join('')}</ul><h3 class="admh">Secours</h3><p class="sm">Si le propriétaire est injoignable. Tu n’en deviens pas membre ; chaque secours est écrit dans le Journal.</p><div class="row" style="margin-top:8px"><button class="btn" data-a="admown" data-id="${esc(g.id)}"${admins.length && !g.del ? '' : ' disabled'}>Changer le propriétaire</button><button class="btn dan" data-a="admsup" data-id="${esc(g.id)}"${g.del ? ' disabled' : ''}>Supprimer le groupe</button></div>${admins.length ? '' : '<p class="sm" style="margin-top:6px">Aucun autre administrateur : le propriétaire ne peut être changé que vers un administrateur du groupe.</p>'}${vgDelHTML()}`;
}

/* ---------- chanson et liste ouvertes en lecture ---------- */
const admSongHTML = (s, extra = '') =>
  `<p class="sm">${esc(s.artist || '')}${s.key ? (s.artist ? ' · ' : '') + 'Tonalité ' + esc(s.key) : ''}${s.bpm ? ' · ' + s.bpm + ' BPM' : ''}</p>${extra}<div class="admsong">${bodyHTML(s, { print: true, tr: false })}</div>`;
function admSongOpen(id) {
  const L = ADM.lib,
    x = L && L.songs.find(y => y.id === id);
  if (!x) return;
  ADM.curSong = id;
  if (!x.s)
    return modal(
      `${mhead(esc('Chanson suivie'), '', 'mclose')}<p class="sm">Ce document est un renvoi vers ${esc(spName((x.ref && x.ref.s) || ''))} : pas de contenu propre.</p>`
    );
  const hs = L.h[id],
    hist = hs
      ? hs === 'load'
        ? '<p class="sm" role="status">Chargement de l’historique…</p>'
        : hs.length
          ? `<h3 class="admh">Historique (${hs.length})</h3><ul class="hl gpl">${hs
              .map(
                (v, i) =>
                  `<li class="lrow"><button class="o" data-a="admver" data-id="${esc(id)}" data-i="${i}"><span><span class="t1">${esc(dateLong(+v.u))}</span><span class="a1">${esc(String(v.by || '').split('@')[0])}${v.a ? ' · auteur ' + esc(v.a) : ''}</span></span></button><span style="color:var(--mute)">${ic('right')}</span></li>`
              )
              .join('')}</ul>`
          : '<p class="sm">Aucune version gardée dans l’historique.</p>'
      : `<button class="btn" data-a="admhist" data-id="${esc(id)}">${ic('clock')}Historique des versions</button>`;
  modal(
    `${mhead(esc(x.s.title || 'Sans titre'), 'Lecture seule · ' + esc(ADM.lib.title))}${admSongHTML(x.s, `<div style="margin:8px 0">${hist}</div>${admPubBtn(x)}`)}`
  );
}
async function admHist(id) {
  const L = ADM.lib;
  if (!L || L.h[id]) return;
  L.h[id] = 'load';
  admSongOpen(id);
  try {
    const q = await admLibRef(L).collection('songs').doc(id).collection('h').orderBy('u', 'desc').limit(20).get();
    clCount(Math.max(1, q.size), 0);
    L.h[id] = q.docs.map(d => ({ ...(d.data() || {}) }));
  } catch (e) {
    console.warn('administration', e && e.code);
    L.h[id] = [];
    toast('Historique illisible' + (e && e.code ? ' (' + e.code + ')' : ''));
  }
  if (ADM.lib === L && $('#modal').querySelector('.admsong')) admSongOpen(id);
}
function admVer(id, i) {
  const L = ADM.lib,
    v = L && Array.isArray(L.h[id]) && L.h[id][i];
  if (!v) return;
  let s = null;
  try {
    s = normalizeSong({ ...JSON.parse(v.j), sp: 'me' });
  } catch (e) {}
  if (!s) return toast('Version illisible');
  modal(
    `${mhead(esc(s.title || 'Sans titre'), 'Version du ' + esc(dateLong(+v.u)) + ' · lecture seule', 'mclose', 'admsongback')}${admSongHTML(s)}`
  );
}
function admListOpen(id) {
  const L = ADM.lib,
    x = L && L.lists.find(y => y.id === id);
  if (!x) return;
  const rows = x.l.songIds
    .map(f => {
      const sg = L.songs.find(y => y.s && (y.s.fam || famOf(y.id)) === f);
      return `<li class="lrow"><span class="t1" style="padding:8px 0">${esc(sg ? sg.s.title || 'Sans titre' : x.l.lab[f] || f)}</span></li>`;
    })
    .join('');
  modal(
    `${mhead(esc(x.l.name), plural(x.l.songIds.length, 'chanson') + ' · lecture seule')}${rows ? `<ul class="hl gpl">${rows}</ul>` : '<p class="sm">Liste vide.</p>'}`
  );
}

/* ---------- secours (D16) : changer le propriétaire, supprimer ---------- */
function admOwnAsk(id) {
  const g = admGrp(id);
  if (!g) return;
  const admins = Object.keys(g.m || {}).filter(e => g.m[e] === 'a' && e !== g.owner);
  if (!admins.length) return toast('Aucun autre administrateur dans ce groupe');
  modal(
    `<h2>Changer le propriétaire</h2><p class="mq">« ${esc(g.name)} » : le propriétaire actuel (${esc(g.owner)}) reste administrateur. Le nouveau propriétaire est choisi parmi les administrateurs du groupe. Tu n’en deviens pas membre. Écrit dans le Journal.</p><select id="admown" aria-label="Nouveau propriétaire" style="width:100%;margin:8px 0">${admins.map(e => `<option value="${esc(e)}">${esc(e)}</option>`).join('')}</select><div class="g2"><button class="big" data-a="mclose">Annuler</button><button class="big acc" data-a="admown1" data-id="${esc(id)}">Changer</button></div>`
  );
}
async function admOwnDo(id) {
  const g = admGrp(id),
    em = ($('#admown') || {}).value;
  if (!g || !em) return;
  closeModal();
  try {
    await CL.fs.collection('groups').doc(id).update({ owner: em, u: Date.now() });
    clCount(0, 1);
    await logAdd('secours-prop', { g: id, n: g.name, txt: 'Propriétaire : ' + g.owner + ' → ' + em });
    g.owner = em;
    toast(em + ' est maintenant propriétaire de « ' + g.name + ' »');
  } catch (e) {
    console.warn('secours', e && e.code);
    toast('Impossible de changer le propriétaire' + (e && e.code ? ' (' + e.code + ')' : ''));
  }
  rAdmin();
}
function admSupAsk(id) {
  const g = admGrp(id);
  if (!g) return;
  const n = Object.keys(g.m || {}).length;
  modal(
    `<h2>Supprimer « ${esc(g.name)} » ?</h2><ul class="vgdl"><li>toutes ses chansons, leur historique, ses listes et ses propositions</li><li>${plural(n, 'membre')} ${n > 1 ? 'perdront' : 'perdra'} l’accès ; ${n > 1 ? 'leurs appareils proposeront' : 'son appareil proposera'} de garder une copie perso des chansons suivies</li></ul><p class="mq"><b>C’est définitif</b> : rien ne pourra être restauré. Les chansons officielles et les copies perso ne sont pas touchées. Secours (propriétaire injoignable), écrit dans le Journal.</p><p class="sm">Pour confirmer, écris le nom du groupe :</p><input type="text" id="vgdn" autocomplete="off" aria-label="Nom du groupe" placeholder="${esc(g.name)}" style="width:100%;margin:8px 0"><div class="g2"><button class="big" data-a="mclose">Annuler</button><button class="big dan" id="vgdgo" data-a="admsup1" data-id="${esc(id)}" disabled>Supprimer</button></div>`
  );
  setTimeout(() => $('#vgdn') && $('#vgdn').focus(), 50);
}
/* la saisie du nom active le bouton : le gestionnaire de js/36-vie-groupe.js lit gpData() (mes groupes) ; ici le groupe
   vient de la liste d'administration */
document.addEventListener('input', e => {
  if (e.target.id !== 'vgdn') return;
  const b = $('#vgdgo');
  if (!b || b.dataset.a !== 'admsup1') return;
  const g = admGrp(b.dataset.id);
  b.disabled = !g || e.target.value.trim() !== String(g.name || '').trim();
});
async function admSupDo(id) {
  const g = admGrp(id);
  if (!g) return;
  closeModal();
  if (VG.run) return toast('Une suppression est déjà en cours sur cet appareil');
  try {
    // temps 1 : del: true (les membres le voient et font leur ménage), puis le journal, puis le ménage (vgDelRun)
    await CL.fs.collection('groups').doc(id).update({ del: true, u: Date.now() });
    clCount(0, 1);
  } catch (e) {
    console.warn('secours', e && e.code);
    return toast(
      e && e.code === 'permission-denied'
        ? 'Les règles de la base refusent la suppression : publie les règles Firestore à jour'
        : 'Impossible de supprimer le groupe' + (e && e.code ? ' (' + e.code + ')' : '')
    );
  }
  g.del = true;
  await logAdd('secours-sup', { g: id, n: g.name, txt: 'Propriétaire : ' + g.owner + ' · ' + plural(Object.keys(g.m || {}).length, 'membre') });
  VG.self.add(id);
  VG.del[id] = { n: g.name, at: Date.now() };
  vgSave();
  rAdmin();
  await vgDelRun(id);
  if (!VG.del[id]) {
    ADM.gl.rows = ADM.gl.rows.filter(x => x.id !== id);
    ADM.lib = null;
    ADM.lg.st = 'load'; // le journal a une ligne de plus
  }
  rAdmin();
}

/* ---------- journal (§ 10.4) : plus récents d'abord, par lots de 50 ---------- */
const ADM_LOGK = {
  gcree: 'Groupe créé',
  gsup: 'Groupe supprimé',
  role: 'Rôle changé',
  excl: 'Membre exclu',
  transf: 'Propriété transférée',
  'secours-prop': 'Secours : propriétaire changé',
  'secours-sup': 'Secours : groupe supprimé',
  pub: 'Publication au catalogue',
  cat: 'Acceptation au catalogue',
  'cat-ok': 'Acceptation au catalogue',
  resto: 'Restauration officielle'
};
async function admLogLoad(first) {
  const G = ADM.lg;
  if (first) {
    G.rows = [];
    G.last = null;
    G.end = false;
  }
  G.st = 'load';
  G.err = '';
  try {
    let q = CL.fs.collection('log').orderBy('u', 'desc').limit(ADM_PAGE);
    if (G.last) q = q.startAfter(G.last);
    const snap = await q.get();
    clCount(Math.max(1, snap.size), 0);
    if (snap.size) G.last = snap.docs[snap.size - 1];
    G.end = snap.size < ADM_PAGE;
    G.rows = [...G.rows, ...snap.docs.map(d => ({ id: d.id, ...(d.data() || {}) }))];
    G.st = 'ok';
  } catch (e) {
    console.warn('administration', e && e.code);
    G.st = 'err';
    G.err = admErrTxt(e);
  }
}
function admLogHTML() {
  const G = ADM.lg;
  return `<h2>Journal</h2><p class="sm">Les opérations sensibles, des plus récentes aux plus anciennes : groupes créés ou supprimés, rôles, exclusions, transferts, secours, publications, acceptations et restaurations au catalogue. Lu par toi seul.</p>${
    G.rows.length
      ? `<ul class="hl adml admlog">${G.rows
          .map(
            r =>
              `<li class="admr"><div class="admw"><span class="t1">${esc(ADM_LOGK[r.k] || r.k)}${r.n ? ' · ' + esc(r.n) : ''}</span><span class="a1">${esc(String(r.by || '').split('@')[0])} · ${esc(dateLong(+r.u))}</span>${r.txt ? `<span class="a1">${esc(r.txt)}</span>` : ''}${r.g ? `<span class="a1 mono">${esc(r.g)}${r.fam ? ' · ' + esc(r.fam) : ''}</span>` : ''}</div></li>`
          )
          .join('')}</ul>`
      : '<p class="sm">Rien dans le journal pour l’instant.</p>'
  }${G.end ? '' : `<button class="btn" style="margin-top:10px" data-a="admlogmore">Afficher la suite</button>`}<button class="btn" style="margin-top:10px" data-a="admre">${ic('refresh')}Actualiser</button>`;
}

Object.assign(A, {
  admsec: b => {
    ADM.sec = S.admSec = b.dataset.k;
    ADM.lib = null;
    ADM.cat.open = '';
    rAdmin();
  },
  admuser: b => {
    const u = b.dataset.uid,
      a = ADM.acc.find(x => x.uid === u) || {};
    ADM.sec = 'users';
    admLibOpen('u', u, a.email || u);
  },
  admgrp: b => {
    const g = admGrp(b.dataset.id);
    if (g) admLibOpen('g', g.id, g.name || g.id);
  },
  admlibback: () => {
    ADM.lib = null;
    rAdmin();
  },
  admlibmore: async b => {
    const L = ADM.lib;
    if (!L) return;
    b.disabled = true;
    try {
      await admLibMore(L, b.dataset.c);
    } catch (e) {
      toast('Lecture impossible' + (e && e.code ? ' (' + e.code + ')' : ''));
    }
    if (ADM.lib === L) rAdmin();
  },
  admsong: b => admSongOpen(b.dataset.id),
  admsongback: () => admSongOpen(ADM.curSong),
  admhist: b => admHist(b.dataset.id),
  admver: b => admVer(b.dataset.id, +b.dataset.i),
  admlist: b => admListOpen(b.dataset.id),
  admown: b => admOwnAsk(b.dataset.id),
  admown1: b => admOwnDo(b.dataset.id),
  admsup: b => admSupAsk(b.dataset.id),
  admsup1: b => admSupDo(b.dataset.id),
  admlogmore: async () => {
    await admLogLoad(false);
    rAdmin();
  }
});

/* ---------- Catalogue (CO2b ; specs 5.0, § 10.2 à 10.4) ----------
   Propositions (la liste de CO1, catPropsHTML, à jour en direct), chansons du catalogue (celles de cet appareil :
   le super admin garde le catalogue, comme tout compte, sauf réglage contraire), et pour chacune la provenance, les
   contributeurs (ctb) et l'historique en ligne (20 versions, …/h) avec Restaurer, écrit dans le journal. Le
   catalogue lui-même s'édite dans l'app normale, comme un groupe (§ 10.3). */
const admOffSongs = () =>
  [...S.songs.values()]
    .filter(s => spaceOf(s) === 'officiel' && !s._demo)
    .sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'fr', { sensitivity: 'base' }));
const admCtbTxt = s =>
  (Array.isArray(s.ctb) ? s.ctb : [])
    .map(x => x.n)
    .filter((n, i, a) => a.indexOf(n) === i)
    .join(', ');
function admCatHTML() {
  const C = ADM.cat;
  if (C.open) return admCatSongHTML(C.open);
  const all = admOffSongs(),
    q = norm(C.q).trim(),
    L = q ? all.filter(s => norm(s.title + ' ' + (s.artist || '') + ' ' + admCtbTxt(s)).includes(q)) : all,
    np = propList('officiel').length,
    rows = L.slice(0, C.n)
      .map(
        s =>
          `<li class="lrow"><button class="o" data-a="admcat" data-id="${esc(s.id)}"><span><span class="t1">${esc(s.title || 'Sans titre')}</span><span class="a1">${esc(s.artist || '')}${s.artist ? ' · ' : ''}${admCtbTxt(s) ? esc(admCtbTxt(s)) + ' · ' : ''}${esc(ago(+s.updated || +s.created || Date.now()))}</span></span></button><span style="color:var(--mute)">${ic('right')}</span></li>`
      )
      .join('');
  return `<h2>Catalogue</h2><p class="sm">Le catalogue officiel s’édite dans l’app, comme un groupe dont tu es administrateur. Ici : les propositions des autres comptes, l’historique en ligne de chaque chanson avec la restauration, les contributeurs et la provenance.</p><h3 class="admh">Propositions${np ? ` <span class="pbadge">${np}</span>` : ''}</h3>${catPropsHTML()}<h3 class="admh">Chansons du catalogue (${all.length})</h3><div class="row admcatbar"><input type="search" id="admcatq" value="${esc(C.q)}" placeholder="Titre, artiste, contributeur" aria-label="Chercher dans le catalogue" autocomplete="off"><button class="btn" data-a="admcatmove">${ic('copy')}Déplacer depuis Perso…</button></div>${
    L.length
      ? `<ul class="hl gpl" id="admcatl">${rows}</ul>${L.length > C.n ? `<button class="btn" style="margin-top:8px" data-a="admcatmore">Afficher la suite (${L.length - C.n})</button>` : ''}`
      : `<p class="sm">${all.length ? 'Aucune chanson ne correspond.' : 'Le catalogue est vide sur cet appareil. Remplis-le depuis Perso : sélection multiple › Déplacer vers Officiel.'}</p>`
  }`;
}
function admCatSongHTML(id) {
  const s = S.songs.get(id),
    back = `<button class="btn" data-a="admcatback">${ic('back')}Catalogue</button>`;
  if (!s || spaceOf(s) !== 'officiel') return back + '<p class="sm">Cette chanson n’est plus dans le catalogue.</p>';
  const C = ADM.cat,
    hs = C.h[id];
  if (hs === undefined) admCatHist(id);
  let vers;
  if (hs === undefined || hs === 'load') vers = '<p class="sm" role="status">Chargement de l’historique en ligne…</p>';
  else if (!hs) vers = `<p class="err">Historique illisible.</p><button class="btn" data-a="admcathist" data-id="${esc(id)}">${ic('refresh')}Réessayer</button>`;
  else if (!hs.length) vers = '<p class="sm">Aucune version dans l’historique en ligne pour l’instant.</p>';
  else
    vers = `<ul class="hl adml" id="admvers">${hs
      .map((v, i) => {
        const same = admVerSame(v, s);
        return `<li class="admr"><div class="admw"><span class="t1">${esc(dateLong(+v.u))}</span><span class="a1">${esc(String(v.by || '').split('@')[0])}${same ? ' · identique à l’actuelle' : ''}</span></div><div class="row"><button class="btn" data-a="admcatver" data-id="${esc(id)}" data-i="${i}">Voir</button>${same ? '' : `<button class="btn" data-a="admcatresto" data-id="${esc(id)}" data-i="${i}">${ic('undo')}Restaurer</button>`}</div></li>`;
      })
      .join('')}</ul>`;
  return `${back}<h2>${esc(s.title || 'Sans titre')}</h2><p class="sm">${esc(s.artist || '')}${s.artist ? ' · ' : ''}modifiée ${esc(ago(+s.updated || Date.now()))}</p><div class="row" style="margin-top:8px"><button class="btn" data-a="admcatopen" data-id="${esc(id)}">${ic('right')}Ouvrir dans l’app</button></div><h3 class="admh">Provenance et contributeurs</h3>${provHTML(s, false)}<h3 class="admh">Versions en ligne (20 dernières)</h3><p class="sm">Restaurer remplace la version officielle par celle-ci pour tous ; l’actuelle reste dans l’historique. Écrit dans le Journal.</p>${vers}`;
}
const admVerSnap = v => {
  try {
    return normalizeSong({ ...JSON.parse(v.j), sp: 'officiel' });
  } catch (e) {
    return null;
  }
};
const admVerSame = (v, s) => {
  const x = admVerSnap(v);
  return !!x && propSame(x, s);
};
async function admCatHist(id) {
  const C = ADM.cat,
    s = S.songs.get(id);
  if (!s || C.h[id] === 'load') return;
  C.h[id] = 'load';
  const r = await onlineVersions(s); // historique du catalogue : super admin seulement (js/22-synchro.js)
  C.h[id] = r || null;
  if (ADM.sec === 'cat' && C.open === id) rAdmin();
}
function admCatVer(id, i) {
  const v = (ADM.cat.h[id] || [])[i],
    x = v && admVerSnap(v),
    s = S.songs.get(id);
  if (!x || !s) return toast('Version illisible');
  modal(
    `${mhead(esc(x.title || 'Sans titre'), 'Version du ' + esc(dateLong(+v.u)) + ' · lecture seule')}${admSongHTML(x)}<div class="row" style="margin-top:12px">${admVerSame(v, s) ? '' : `<button class="btn" data-a="admcatresto" data-id="${esc(id)}" data-i="${i}">${ic('undo')}Restaurer cette version</button>`}<button class="btn" data-a="admcatdiff" data-id="${esc(id)}" data-i="${i}">${ic('layers')}Comparer avec l’actuelle</button></div>`
  );
}
function admCatResto(id, i) {
  const v = (ADM.cat.h[id] || [])[i];
  if (!v) return;
  ask(
    `Restaurer la version du ${dateLong(+v.u)} dans le catalogue ? Tous les comptes la recevront ; la version actuelle reste dans l’historique. Écrit dans le Journal.`,
    'Restaurer',
    async () => {
      const curS = S.songs.get(id),
        x = v && admVerSnap(v);
      if (!curS || spaceOf(curS) !== 'officiel') return toast('Cette chanson n’est plus dans le catalogue');
      if (!x) return toast('Version illisible');
      if (!spCanWrite('officiel')) return toast('Seul l’administrateur du catalogue peut restaurer');
      const n = normalizeSong({ ...strip(x), ...spKeep(curS) });
      await addVersion(curS);
      clPersoApply(n, clPersoOf(curS));
      await saveSong(n);
      clSendNow(n.id);
      offRestoLog(n, v.u); // js/38-catalogue.js
      toast('Version restaurée dans le catalogue');
      // l'historique en ligne gagne une ligne une fois l'envoi fait
      setTimeout(() => {
        delete ADM.cat.h[id];
        rAdmin();
      }, 2500);
      rAdmin();
    },
    false
  );
}
/* liste à jour en direct (propositions reçues ou traitées) */
function admCatRefresh() {
  if (S.view === 'mset' && S.moreSec === 'admin' && ADM.sec === 'cat' && !ADM.cat.open) rAdmin();
}
document.addEventListener('input', e => {
  if (e.target.id !== 'admcatq') return;
  ADM.cat.q = e.target.value;
  ADM.cat.n = 50;
  const pos = e.target.selectionStart;
  rAdmin();
  const q = $('#admcatq');
  if (q) {
    q.focus();
    try {
      q.setSelectionRange(pos, pos);
    } catch (er) {}
  }
});

/* ---------- Publier au catalogue (§ 10.2) ----------
   Depuis la bibliothèque synchronisée d'un autre compte ou un groupe, ouverts en lecture : chanson entière si la
   famille n'est pas au catalogue (elle y entre avec sa famille, fam__officiel), sinon passages choisis par l'écran de
   fusion. L'auteur est ajouté aux contributeurs (ctb) et prévenu (users/{uid}/inbox, k: 'cat', D6) ; sa version
   n'est jamais modifiée. Chaque publication va dans le journal (« pub »). */
function admPubBtn(x) {
  if (!x || !x.s || !ADM.lib || !LIBS.includes('officiel')) return '';
  const off = offOf(x.s.fam || famOf(x.id));
  return `<div class="admpub"><button class="btn acc" data-a="admpub" data-id="${esc(x.id)}">${ic('share')}Publier au catalogue</button><span class="sm">${off ? 'Déjà au catalogue : tu choisis les passages à reprendre.' : 'La chanson entière entre au catalogue.'} Sa version n’est pas modifiée.</span></div>`;
}
/* l'auteur : le compte ouvert, ou pour un groupe le dernier à avoir écrit la chanson (by) ; son uid sert à le prévenir */
async function admAuthor(L, x) {
  let uid = '',
    email = '',
    n = '';
  if (L.k === 'u') {
    const a = ADM.acc.find(y => y.uid === L.id) || {},
      p = L.prof || {};
    uid = L.id;
    email = p.email || a.email || '';
    n = p.name || a.name || '';
  } else {
    email = String(x.by || '').toLowerCase();
    if (!ADM.acc.length) await admLoad();
    const a = ADM.acc.find(y => String(y.email || '').toLowerCase() === email);
    if (a) {
      uid = a.uid;
      try {
        const p = await CL.fs.collection('users').doc(uid).get();
        clCount(1, 0);
        n = (p.exists && (p.data() || {}).name) || '';
      } catch (e) {}
    }
  }
  return { uid, email, n: String(n || email.split('@')[0] || 'auteur').trim().slice(0, 60) };
}
/* contributeurs : l'auteur (créateur s'il n'y en a pas), puis moi qui publie */
function admPubCtb(c0, au, k) {
  let c = sanCtb(Array.isArray(c0) ? c0 : []);
  if (!c.some(x => x.n === au.n)) c.push({ n: au.n, k: k === 'cree' && c.some(x => x.k === 'cree') ? 'adapte' : k });
  const me = myName();
  if (me && !c.some(x => x.n === me && x.k === 'publie')) c = ctbAdd(c, 'publie');
  return sanCtb(c);
}
async function admPub(id) {
  const L = ADM.lib,
    x = L && L.songs.find(y => y.id === id);
  if (!x || !x.s) return;
  if (!spCanWrite('officiel')) return toast('Le catalogue n’est pas encore prêt sur cet appareil');
  const fam = String(x.s.fam || famOf(x.id));
  if (!/^[\w-]+$/.test(fam)) return toast('Chanson illisible');
  const au = await admAuthor(L, x),
    t = x.s.title || 'Sans titre',
    off = offOf(fam);
  if (off) {
    closeModal();
    const a = clone(strip(off));
    return mergeModal({
      title: t,
      h2: 'Publier des passages au catalogue',
      o: a,
      a,
      b: x.s,
      all: true,
      la: 'Catalogue',
      lb: au.n,
      ok: 'Publier ces choix',
      intro: `« ${t} » est déjà au catalogue. Choisis, passage par passage, ce que tu reprends de la version de ${au.n}. Sa version n’est pas modifiée.`,
      done: song => admPubMerge(off.id, song, L, x, fam, au)
    });
  }
  // la famille est-elle au catalogue sans être sur cet appareil ? (réglage « Garder le catalogue » désactivé)
  try {
    const d = await CL.fs.collection('groups').doc('officiel').collection('songs').doc(fam + '__officiel').get();
    clCount(1, 0);
    if (d.exists && !(d.data() || {}).d)
      return toast('Cette chanson est au catalogue mais pas sur cet appareil : ouvre-la d’abord depuis la recherche');
  } catch (e) {}
  const cree = !(Array.isArray(x.s.ctb) && x.s.ctb.some(y => y.k === 'cree' && y.n !== au.n));
  ask(
    `Publier « ${t} » au catalogue ? Elle y entre telle quelle, avec ${au.n} comme ${cree ? 'créateur' : 'contributeur'}. Sa version n’est pas modifiée${au.uid ? ` ; ${au.n} est prévenu` : ''}.`,
    'Publier',
    () => admPubNew(L, x, fam, au),
    false
  );
}
async function admPubNew(L, x, fam, au) {
  if (offOf(fam)) return toast('La chanson vient d’entrer au catalogue : publie de nouveau pour choisir les passages');
  const n = clone(strip(x.s));
  for (const f of ['up', 'from', 'cp', 'lock', 'opened', '_demo', 'd', ...PERSO]) delete n[f];
  Object.assign(n, { id: fam + '__officiel', fam, sp: 'officiel', created: Date.now(), ctb: admPubCtb(x.s.ctb, au, 'cree') });
  await saveSong(n);
  clSendNow(n.id);
  await admPubDone(L, n, au, true);
}
async function admPubMerge(oid, song, L, x, fam, au) {
  const s0 = S.songs.get(oid);
  if (!s0 || spaceOf(s0) !== 'officiel') return toast('Cette chanson n’est plus dans le catalogue');
  const n = clone(song);
  for (const f of ['up', 'from', 'cp', 'ctb', 'lock']) delete n[f];
  Object.assign(n, spKeep(s0), { created: s0.created, fam });
  for (const f of PERSO)
    if (s0[f] !== undefined) n[f] = clone(s0[f]);
    else delete n[f];
  closeModal();
  if (propSame(n, s0)) return toast('Aucun passage repris : rien n’est publié');
  n.ctb = admPubCtb(s0.ctb, au, 'adapte');
  await addVersion(s0);
  await saveSong(n);
  clSendNow(n.id);
  await admPubDone(L, n, au, propSame(n, x.s));
}
/* prévient l'auteur, écrit le journal */
async function admPubDone(L, n, au, whole) {
  const t = n.title || 'Sans titre',
    from = L.k === 'u' ? 'ta bibliothèque' : 'le groupe ' + L.title,
    txt = whole
      ? `« ${t} » a été publiée au catalogue officiel depuis ${from}, avec toi comme contributeur. Ta version n’est pas modifiée.`
      : `Des passages de « ${t} » (${from}) ont été repris dans le catalogue officiel, avec toi comme contributeur. Ta version n’est pas modifiée.`;
  let sent = false;
  if (au.uid && au.uid !== (CL.user && CL.user.uid)) {
    const d = { k: 'cat', g: 'officiel', fam: n.fam, id: n.id, by: gpMe(), txt: txt.slice(0, 2000), u: Date.now() },
      me = myName();
    if (me) d.n = me;
    try {
      await CL.fs.collection('users').doc(au.uid).collection('inbox').add(d);
      clCount(0, 1);
      sent = true;
    } catch (e) {
      console.warn('notification', e && e.code);
    }
  }
  pkAfter(['officiel']); // paquets du catalogue refaits tout de suite (specs 5.5, § 6.1)
  await logAdd('pub', {
    fam: n.fam,
    n: t,
    txt: `${whole ? 'Publiée' : 'Passages repris'} depuis ${L.k === 'u' ? 'la bibliothèque de ' + (au.email || L.title) : 'le groupe ' + L.title} · auteur ${au.n}${au.email ? ' (' + au.email + ')' : ''}`
  });
  ADM.lg.st = 'load'; // le journal a une ligne de plus
  toast(`« ${t} » ${whole ? 'publiée' : 'mise à jour'} dans le catalogue` + (sent ? ` · ${au.n} est prévenu` : au.uid ? ' (l’auteur n’a pas pu être prévenu)' : ''));
  rAdmin();
}

Object.assign(A, {
  admcat: b => {
    ADM.cat.open = b.dataset.id;
    rAdmin();
    window.scrollTo(0, 0);
  },
  admcatback: () => {
    ADM.cat.open = '';
    rAdmin();
  },
  admcatmore: () => {
    ADM.cat.n += 50;
    rAdmin();
  },
  admcatmove: () => cpOpen({ dest: 'officiel', mode: 'move' }),
  admcatopen: b => openSong(b.dataset.id),
  admcathist: b => {
    delete ADM.cat.h[b.dataset.id];
    rAdmin();
  },
  admcatver: b => admCatVer(b.dataset.id, +b.dataset.i),
  admcatresto: b => admCatResto(b.dataset.id, +b.dataset.i),
  admcatdiff: b => {
    const id = b.dataset.id,
      i = +b.dataset.i,
      v = (ADM.cat.h[id] || [])[i],
      x = v && admVerSnap(v),
      s = S.songs.get(id);
    if (!x || !s) return;
    diffModal({
      title: s.title,
      a: clone(strip(s)),
      b: x,
      la: 'Version actuelle',
      lb: 'Version du ' + dateLong(+v.u),
      back: () => admCatVer(id, i)
    });
  },
  admpub: b => admPub(b.dataset.id)
});
