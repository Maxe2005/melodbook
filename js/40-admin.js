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
   dans une fenêtre : rien n'est ajouté à la bibliothèque ni gardé sur l'appareil. */
const ADM = {
  sec: 'users',
  st: 'load',
  req: [],
  acc: [],
  inv: new Map(),
  err: '',
  busy: new Set(),
  lib: null, // bibliothèque ouverte en lecture (compte ou groupe) : voir admLibOpen
  gl: { st: 'load', rows: [], err: '' }, // groupes
  lg: { st: 'load', rows: [], last: null, end: false, err: '' } // journal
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
/* ---------- sections (CO2b ajoute le Catalogue : soon: false et html) ---------- */
const ADM_SECS = [
  { k: 'users', l: 'Utilisateurs', html: () => admUsersHTML(), load: () => admLoad() },
  {
    k: 'cat',
    l: 'Catalogue',
    soon: true,
    html: () =>
      '<h2>Catalogue</h2><p class="sm">Propositions, chansons du catalogue, versions et restauration, contributeurs : cette section arrive bientôt. En attendant, le catalogue s’édite dans l’app, comme un groupe.</p>'
  },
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
    `${mhead(esc(x.s.title || 'Sans titre'), 'Lecture seule · ' + esc(ADM.lib.title))}${admSongHTML(x.s, `<div style="margin:8px 0">${hist}</div>`)}`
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
  return `<h2>Journal</h2><p class="sm">Les opérations sensibles, des plus récentes aux plus anciennes : groupes créés ou supprimés, rôles, exclusions, transferts, secours. Lu par toi seul.</p>${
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
    ADM.sec = b.dataset.k;
    ADM.lib = null;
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
