/* ---------- mode administration (specs 5.5, § 2 ; specs 5.0, § 9.1 et 10.3) ----------
   Chargé à la demande par adminOpen() (js/13-plus-creer.js), hors de FILES (sw.js) et de index.html. Visible
   seulement pour le super admin : la protection est dans les règles Firestore (isSuper()), le mode n'est qu'une
   présentation. Plus › Passer en mode administration pose S.adm (jamais retenu : l'app repart toujours en mode
   normal) : la barre d'onglets (js/04-navigation.js) montre Utilisateurs, Catalogue, Groupes, Journal, et un bandeau
   « Mode administration » (#admb ; la sortie est l'onglet Normal, 5.67) coiffe chaque onglet. Utilisateurs, Groupes et Journal sont en ligne
   seulement : tout y est lu en direct, rien n'est gardé sur l'appareil. Le Catalogue est la recherche limitée à
   l'espace Officiel (sur l'appareil, donc aussi hors ligne) ; une chanson s'y ouvre dans la vue Chanson habituelle.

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
  // catalogue : sous-onglet (songs | props), recherche, filtres et panneau de son songPicker (clé admcat)
  cat: { sub: S.admSub || 'songs', q: '', st: { sf: null, open: false } },
  // chansons d'un compte ou d'un groupe (specs 5.11) : bibliothèques lues dans la session, sources des groupes hors
  // de l'appareil, noms de groupes lus, filtres de la page et d'une liste ouverte, tri
  libs: new Map(),
  src: {},
  gname: {},
  ust: { sf: null, open: false },
  lst: { sf: null, open: false },
  sort: 'recent'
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
/* une carte par compte (specs 5.37) : un appui sur la carte ouvre la page du compte, les boutons d'action ne l'ouvrent pas */
function admReqHTML(r) {
  const inv = ADM.inv.get(r.uid) || [],
    busy = ADM.busy.has(r.uid) ? ' disabled' : '';
  return `<li class="admc" data-a="admuser" data-uid="${esc(r.uid)}"><button class="admw" data-a="admuser" data-uid="${esc(r.uid)}">${admWho(r)}<span class="a1">${esc(r.prov === 'google.com' ? 'Google' : r.prov || '')}${r.u ? ' · ' + esc(ago(r.u)) : ''}</span>${inv
    .map(g => `<span class="adminv">invité dans ${esc(g.name)}</span>`)
    .join(
      ''
    )}</button><div class="row"><button class="btn acc" data-a="admok" data-uid="${esc(r.uid)}"${busy}>${ic('check')}Accepter</button><button class="btn dan" data-a="admno" data-uid="${esc(r.uid)}"${busy}>${ic('x')}Refuser</button></div></li>`;
}
function admAccHTML(a) {
  const busy = ADM.busy.has(a.uid) ? ' disabled' : '';
  return `<li class="admc" data-a="admuser" data-uid="${esc(a.uid)}"><button class="admw" data-a="admuser" data-uid="${esc(a.uid)}">${admWho(a)}</button><div class="row">${
    a.ok
      ? `<button class="btn dan" data-a="admrm" data-uid="${esc(a.uid)}"${busy}>Retirer l’accès</button>`
      : `<button class="btn" data-a="admok" data-uid="${esc(a.uid)}"${busy}>${ic('check')}Accepter</button>`
  }</div></li>`;
}
/* ---------- sections ---------- */
const ADM_SECS = [
  { k: 'users', l: 'Utilisateurs', html: () => admUsersHTML(), load: () => admLoad() },
  { k: 'cat', l: 'Catalogue' }, // admCatRender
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
/* trois parties repliables (panneaux de js/37-compte.js, état retenu sur l'appareil) ; les comptes refusés sont repliés au départ */
function admFold(k, title, n, body, need) {
  return `<div class="card2 admf" data-fold="adm-${k}"${need ? ` data-need="${esc(need)}"` : ''}><h2>${title} · ${n}</h2>${body}</div>`;
}
function admUsersHTML() {
  const ok = ADM.acc.filter(a => a.ok === true),
    no = ADM.acc.filter(a => a.ok !== true),
    list = (arr, f, vide) => (arr.length ? `<ul class="admcs">${arr.map(f).join('')}</ul>` : `<p class="sm">${vide}</p>`);
  return (
    admFold('req', 'Demandes d’accès', ADM.req.length, list(ADM.req, admReqHTML, 'Aucune demande en attente.'), ADM.req.length ? plural(ADM.req.length, 'demande') : '') +
    admFold('ok', 'Comptes acceptés', ok.length, list(ok, admAccHTML, 'Aucun pour l’instant.')) +
    (no.length ? admFold('no', 'Comptes refusés ou retirés', no.length, list(no, admAccHTML, '')) : '')
  );
}
/* la bibliothèque ouverte en lecture appartient à son onglet : un compte à Utilisateurs, un groupe à Groupes */
const admLibHere = () => !!ADM.lib && (ADM.lib.k === 'u' ? ADM.sec === 'users' : ADM.sec === 'groups');
function rAdmin() {
  const v = $('#v-adm');
  if (!v || S.view !== 'adm') return;
  if (!isSuperUser()) return admQuit();
  admBar();
  if (S.admPg) return admPgRender(v);
  const sec = admSec();
  if (sec.k === 'cat') return admCatRender(v);
  const head = `<div class="top"><h1>${sec.l}</h1><button class="ib admrf" data-a="admre" aria-label="Actualiser" title="Actualiser">${ic('refresh')}</button></div>`;
  if (!navigator.onLine || !CL.fs) {
    v.innerHTML =
      head +
      `<div class="card2 adm"><p class="sm" role="status">Disponible en ligne seulement</p><button class="btn" style="margin-top:10px" data-a="admre">${ic('refresh')}Réessayer</button></div>`;
    return;
  }
  if (admLibHere()) return admLibRender(v);
  let body;
  {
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
  // Utilisateurs : ses parties repliables sont elles-mêmes des cartes
  v.innerHTML = head + (sec.k === 'users' && admSt() === 'ok' ? `<div class="adm">${body}</div>` : `<div class="card2 adm">${body}</div>`);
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
  // page du compte ouverte : elle repart avec son nouvel état
  if (ADM.lib && ADM.lib.k === 'u' && ADM.lib.id === uid) {
    ADM.libs.delete('u:' + uid);
    return admLibOpen('u', uid, email || uid);
  }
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
  return `${
    L.length
      ? `<ul class="admcs">${L.map(
          g =>
            `<li class="admc" data-a="admgrp" data-id="${esc(g.id)}"><button class="admw" data-a="admgrp" data-id="${esc(g.id)}"><span class="t1">${esc(g.name || g.id)}</span><span class="a1">${esc(g.owner || '')} · ${plural(Object.keys(g.m || {}).length, 'membre')}${g.del ? ' · en cours de suppression' : ''}</span></button></li>`
        ).join('')}</ul>`
      : '<p class="sm">Aucun groupe pour l’instant.</p>'
  }${vgDelHTML()}`;
}

/* ---------- chansons d'un compte ou d'un groupe (specs 5.11, § 2 et 5) ----------
   Toucher un compte (Utilisateurs) ou un groupe (Groupes) ouvre une page dans #v-adm : en-tête compact, puis
   l'interface de la recherche (songPicker clé admusr) sur ses chansons, sous-onglets Chansons (N) | Listes (N).
   Lecture comme le démarrage d'un appareil (paquets P3) : users/{uid}/packs ou groups/{gid}/packs (pkRead), puis
   les documents écrits depuis (su >= w) ; sans paquets lisibles, lecture complète par pages, une fois.
   ADM.libs : bibliothèques lues dans la session (clé 'u:uid' ou 'g:gid'), en mémoire seulement, jamais dans S.songs
   ni dans IndexedDB ; oubliées à Quitter ; Actualiser relit les récents. Une bibliothèque :
   { k: 'u' | 'g', id, title, prof, st: 'load' | 'ok' | 'err' | 'off' (sans sauvegarde) | 'wait' | 'no', err, prog,
     R: { s, l } (documents bruts, comme CL.R), su: { s, l } (dernière date serveur vue), songs: [{ id, u, by, s }]
     (chansons avec un contenu propre ; s._ab : pastilles, admMark), refs: [{ id, u, ref }] (chansons seulement
     liées : comptées, pas montrées), lists: [{ id, u, l }], gone, ix (index de recherche à part), lk (versions
     suivies résolues pour une liste ouverte), sub, list, q, at }.
   Sources des versions modifiées (§ 5.2) : Officiel et groupes de Max sur l'appareil ; autre groupe : ses paquets
   et ses documents récents, une fois par session (ADM.src[gid]). */
const admLibRef = L => CL.fs.collection(L.k === 'u' ? 'users' : 'groups').doc(L.id);
const ADM_PG = 200; // lecture complète : documents par page
const admRec = x => ({
  j: typeof x.j === 'string' ? x.j : '',
  u: +x.u || 0,
  d: x.d === true,
  by: typeof x.by === 'string' ? x.by : '',
  ...(x.lk === true ? { lk: true } : {})
});
/* paquets d'une bibliothèque : { s?, l? } = { w, e } pour chaque collection dont le jeu est complet et lisible */
async function admPacks(ref, ks) {
  const out = {};
  try {
    const q = await ref.collection('packs').get();
    clCount(Math.max(1, q.size), 0);
    for (const k of ks)
      try {
        const got = await pkRead(q.docs.filter(d => d.get('k') === k));
        if (got) out[k] = got;
      } catch (e) {
        console.warn('paquet illisible : lecture complète', k, e);
      }
  } catch (e) {
    console.warn('paquets illisibles : lecture complète', e && e.code);
  }
  return out;
}
/* lit la collection col de ref dans R : depuis w (su >= w), sinon en entier par pages (prog(n) après chacune).
   Rend la plus grande date serveur vue. */
async function admColRead(ref, col, R, w, prog) {
  let hi = w;
  const take = d => {
    const x = d.data() || {},
      t = pkTs(x.su);
    R.set(d.id, admRec(x));
    if (pkLater(t, hi)) hi = t;
  };
  if (w) {
    const q = await ref
      .collection(col)
      .where('su', '>=', new firebase.firestore.Timestamp(w[0], w[1]))
      .get();
    clCount(Math.max(1, q.size), 0);
    q.docs.forEach(take);
    return hi;
  }
  let last = null;
  for (;;) {
    let q = ref.collection(col).orderBy(firebase.firestore.FieldPath.documentId()).limit(ADM_PG);
    if (last) q = q.startAfter(last);
    const s = await q.get();
    clCount(Math.max(1, s.size), 0);
    s.docs.forEach(take);
    if (prog) prog(s.size);
    if (s.size < ADM_PG) break;
    last = s.docs[s.size - 1];
  }
  return hi || [0, 0];
}
/* une chanson lue en ligne (ni renvoi, ni pierre tombale), sans couche perso */
function admParse(r, id) {
  if (!r || r.d) return null;
  let o = null;
  try {
    o = JSON.parse(r.j);
  } catch (e) {}
  if (!o || typeof o !== 'object' || o.ref) return null;
  const s = normalizeSong({ ...o, sp: 'me' });
  if (!s) return null;
  for (const f of PERSO) delete s[f];
  s.id = id;
  s.updated = r.u;
  return s;
}
/* nom d'un espace : Officiel, Perso, groupe de l'appareil, groupe lu dans la session */
function admSpName(sp) {
  if (sp === 'me' || sp === 'officiel' || (CL.grps.get(sp) && (CL.grps.get(sp).data || {}).name)) return spName(sp);
  const g = admGrp(sp);
  return (g && g.name) || ADM.gname[sp] || VG.nm[sp] || 'un autre groupe';
}
const admNameKnown = sp =>
  sp === 'me' || sp === 'officiel' || !!(CL.grps.get(sp) && (CL.grps.get(sp).data || {}).name) || !!admGrp(sp) || sp in ADM.gname;

/* ---------- sources des versions modifiées (§ 5.2) ---------- */
/* source actuelle d'une version modifiée (up) : { st: 'ok', s } | { st: 'gone' } | { st: '?' } (illisible) */
function admSrcOf(up) {
  const sp = up && up.s,
    id = up && up.id;
  if (!sp || sp === 'me') return { st: '?' }; // le Perso de quelqu'un : pas lisible sans son compte
  if (LIBS.includes(sp)) {
    const v = S.songs.get(id);
    if (v && spaceOf(v) === sp && !v._ref && !v._demo) return { st: 'ok', s: v };
    const r = CL.R[sp] && CL.R[sp].s && CL.R[sp].s.get(id);
    if (r) {
      if (r.d) return { st: 'gone' };
      const p = admParse(r, id);
      return p ? { st: 'ok', s: p } : { st: '?' };
    }
    return CL.ready[sp] && CL.ready[sp].s ? { st: 'gone' } : { st: '?' };
  }
  const G = ADM.src[sp];
  if (!G || G.st !== 'ok') return { st: '?' };
  const r = G.R.get(id);
  if (!r || r.d) return { st: 'gone' };
  if (!G.S.has(id)) G.S.set(id, admParse(r, id));
  const v = G.S.get(id);
  return v ? { st: 'ok', s: v } : { st: '?' };
}
/* chansons d'un groupe dont Max n'est pas membre : paquets puis récents, une fois par session (et son nom) */
function admSrcLoad(gid) {
  if (ADM.src[gid]) return ADM.src[gid].p;
  const G = (ADM.src[gid] = { st: 'load', R: new Map(), S: new Map() });
  G.p = (async () => {
    try {
      const ref = CL.fs.collection('groups').doc(gid),
        [d, pk] = await Promise.all([ref.get(), admPacks(ref, ['s'])]);
      clCount(1, 0);
      ADM.gname[gid] = (d.exists && (d.data() || {}).name) || '';
      let w = null;
      if (pk.s) {
        for (const [id, r] of pk.s.e) G.R.set(id, r);
        w = pk.s.w;
      }
      await admColRead(ref, 'songs', G.R, w);
      G.st = 'ok';
    } catch (e) {
      console.warn('administration, source', gid, e && e.code);
      G.st = 'err';
    }
  })();
  return G.p;
}
/* noms des groupes cités (origine, chansons liées) qu'on ne connaît pas encore : un document chacun */
async function admNames(sps) {
  await Promise.all(
    [...new Set(sps)]
      .filter(sp => spOk(sp) && !admNameKnown(sp))
      .map(async sp => {
        try {
          const d = await CL.fs.collection('groups').doc(sp).get();
          clCount(1, 0);
          ADM.gname[sp] = (d.exists && (d.data() || {}).name) || '';
        } catch (e) {
          ADM.gname[sp] = '';
        }
      })
  );
}
/* sources à lire pour les versions modifiées de L (groupes hors de l'appareil), puis les noms */
async function admSources(L) {
  const sps = L.songs.map(x => x.s.up && x.s.up.s).filter(sp => sp && sp !== 'me' && sp !== 'officiel');
  await Promise.all(sps.filter(sp => !LIBS.includes(sp)).map(admSrcLoad));
  await admNames([...sps, ...L.refs.map(r => r.ref.s)]);
}

/* ---------- lecture d'une bibliothèque ---------- */
async function admLibLoad(L) {
  const ref = admLibRef(L),
    pk = await admPacks(ref, ['s', 'l']);
  for (const [k, col] of [
    ['s', 'songs'],
    ['l', 'lists']
  ]) {
    L.R[k] = new Map();
    let w = null;
    if (pk[k]) {
      for (const [id, r] of pk[k].e) L.R[k].set(id, r);
      w = pk[k].w;
    } else L.full = true;
    L.su[k] = await admColRead(ref, col, L.R[k], w, n => {
      L.prog += n;
      if (ADM.lib === L) admLibPaint();
    });
  }
}
/* chansons, renvois et listes à partir des documents lus */
function admLibBuild(L) {
  L.songs = [];
  L.refs = [];
  L.lists = [];
  L.gone = 0;
  for (const [id, r] of L.R.s) {
    if (r.d) {
      L.gone++;
      continue;
    }
    let o = null;
    try {
      o = JSON.parse(r.j);
    } catch (e) {}
    if (!o || typeof o !== 'object' || o.ref === 'g') continue;
    if (o.ref) {
      // un groupe ne suit plus de chanson (5.24) : ses anciens renvois ne sont plus comptés
      const ref = L.k === 'u' && spRefOk(o.ref);
      if (ref) L.refs.push({ id, u: r.u, by: r.by, ref });
      continue;
    }
    const s = normalizeSong({ ...o, sp: 'me' });
    if (!s) continue;
    for (const f of PERSO) delete s[f];
    // sa couche perso (compte seulement) : favori, transposition, annotations, pour les filtres « Ses réglages »
    if (L.k === 'u' && o.perso && typeof o.perso === 'object') clPersoApply(s, o.perso);
    s.id = id;
    s.updated = r.u;
    L.songs.push({ id, u: r.u, by: r.by, s });
  }
  for (const [id, r] of L.R.l) {
    if (r.d) continue;
    let o = null;
    try {
      o = JSON.parse(r.j);
    } catch (e) {}
    const l = o && typeof o === 'object' ? normList({ ...o, sp: 'me' }) : null;
    if (l) L.lists.push({ id, u: r.u, l });
  }
  L.lists.sort((a, b) => b.u - a.u);
  L.ix = new Map();
  L.lk = new Map();
}
/* ---------- pastilles d'état (§ 2.3), calculées une fois après lecture ---------- */
const ADM_INF = ['title', 'artist', 'bpm', 'sig', 'capo', 'notes'];
function admMark(L) {
  const pf = new Set(
    propList('officiel')
      .filter(p => (L.k === 'u' ? p.uid === L.id : p.s === L.id))
      .map(p => String(p.pid || '').split('~')[0])
  );
  for (const x of L.songs) {
    const s = x.s,
      fam = s.fam || famOf(x.id),
      b = {};
    if (s.up) {
      b.o = s.up.s === 'officiel' ? 'of' : s.up.s === 'me' ? 'me' : 'gr';
      b.sp = s.up.s;
      const src = admSrcOf(s.up);
      if (src.st === 'gone') b.gone = 1;
      else if (src.st === 'ok') {
        const v = src.s,
          d = songDiff(v, s);
        if (String(v.key || '').trim() !== String(s.key || '').trim()) b.key = [v.key || '', s.key || ''];
        if ((ytId(v.yt) || '') !== (ytId(s.yt) || '')) b.vid = 1;
        if (d.n) b.txt = d.n;
        const inf = d.fields.filter(f => ADM_INF.includes(f.f)).map(f => f.label);
        if (inf.length) b.inf = inf;
        if (+v.updated > (+s.up.u || 0)) b.nw = 1; // même calcul qu'adNew
      }
    } else b.o = s.from ? 'du' : 'cr';
    if (offOf(fam)) b.cat = 1;
    if (pf.has(fam)) b.prop = 1;
    if (L.k === 'u') {
      if (s.shift) b.tr = s.shift;
      if (Array.isArray(s.ann) && s.ann.length) b.ann = 1;
    }
    s._ab = b;
  }
  L.ix = new Map(); // les pastilles des filtres sont gardées dans l'index (srFlags)
}
/* pastille d'origine : [texte, couleur de l'étiquette de version (.vtagb me | of | gr)] */
function admOrig(b) {
  const g = ADM.lib && ADM.lib.k === 'g';
  if (b.o === 'ol') return ['Officielle', 'of'];
  if (b.o === 'of') return ['Modifiée · Officiel', 'of'];
  if (b.o === 'gr') return ['Modifiée · ' + admSpName(b.sp), 'gr'];
  if (b.o === 'me') return ['Modifiée · Perso', 'me'];
  if (b.o === 'du') return ['Dupliquée', g ? 'gr' : 'me'];
  return [g ? 'Création du groupe' : 'Création', g ? 'gr' : 'me'];
}
const admX = (cls, t, h) => `<span class="adx x-${cls}" title="${esc(t)}" aria-label="${esc(t)}">${h}</span>`;
/* ligne de pastilles : l'origine en toutes lettres, puis trois pastilles d'écart ou de suivi au plus */
function admTags(s) {
  const b = s._ab;
  if (!b) return '';
  const [t, c] = admOrig(b),
    x = [];
  if (b.gone) x.push(admX('gone', 'Source supprimée', ic('trash')));
  if (b.key) x.push(admX('key', `Tonalité changée : ${b.key[0] || 'aucune'} → ${b.key[1] || 'aucune'}`, `${esc(b.key[0] || '–')} → ${esc(b.key[1] || '–')}`));
  if (b.txt) x.push(admX('txt', `Texte modifié : ${plural(b.txt, 'passage')}`, `${ic('edit')}${b.txt}`));
  if (b.vid) x.push(admX('vid', 'Vidéo changée', ic('video')));
  if (b.inf) x.push(admX('inf', 'Infos changées : ' + b.inf.join(', ').toLowerCase(), ic('note')));
  if (b.nw) x.push(admX('nw', 'Source plus récente', '<span class="vdot"></span>'));
  if (b.cat && b.o !== 'of' && b.o !== 'ol') x.push(admX('cat', 'Au catalogue', ic('book')));
  if (b.prop) x.push(admX('prop', 'Proposée au catalogue', ic('share')));
  return `<span class="adtags"><span class="adpo ${c}">${esc(t)}</span>${x.slice(0, 3).join('')}</span>`;
}
/* « 3 chansons liées » : nom et adjectif au pluriel */
const admPl = (n, w, a) => `${n} ${w}${n > 1 ? 's' : ''} ${a}${n > 1 ? 's' : ''}`;
const admAgo = t => {
  const a = ago(+t);
  return /^(il|à)/.test(a) ? a : 'le ' + a;
};
/* ligne sous le titre : artiste · modifiée il y a 3 jours (ou « liée à Officiel » dans une liste) */
const admSub = s =>
  esc(s.artist || 'Artiste inconnu') +
  (s._lk ? (s._lk === 'officiel' && ADM.lib && ADM.lib.k === 'g' ? ' · version officielle' : ' · liée à ' + esc(admSpName(s._lk))) : s.updated ? ' · modifiée ' + esc(admAgo(s.updated)) : '');

/* ---------- filtres (§ 2.4) ---------- */
const adB = k => s => !!(s._ab && s._ab[k]);
sfAdd(
  [
    ['aocr', 'Créations', 'Créations', 'Sans les créations', 'Origine'],
    ['aool', 'Officielles', 'Officielles', 'Sans les officielles', 'Origine'],
    ['aoof', 'Modifiées d’Officiel', 'Modifiées d’Officiel', 'Sans les modifiées d’Officiel', 'Origine'],
    ['aogr', 'Modifiées d’un groupe', 'Modifiées d’un groupe', 'Sans les modifiées d’un groupe', 'Origine'],
    ['aodu', 'Dupliquées', 'Dupliquées', 'Sans les dupliquées', 'Origine'],
    ['aekey', 'Tonalité changée', 'Tonalité changée', 'Même tonalité', 'Écarts avec la source'],
    ['aevid', 'Vidéo changée', 'Vidéo changée', 'Même vidéo', 'Écarts avec la source'],
    ['aetxt', 'Texte modifié', 'Texte modifié', 'Même texte', 'Écarts avec la source'],
    ['aenw', 'Source plus récente', 'Source plus récente', 'Source à jour', 'Écarts avec la source'],
    ['accat', 'Au catalogue', 'Au catalogue', 'Pas au catalogue', 'Catalogue'],
    ['acprop', 'Proposées', 'Proposées', 'Non proposées', 'Catalogue'],
    ['arfav', 'Favoris', 'Ses favoris', 'Sans ses favoris', 'Ses réglages'],
    ['artr', 'Transposées', 'Transposées', 'Non transposées', 'Ses réglages'],
    ['arann', 'Avec annotations', 'Avec annotations', 'Sans annotations', 'Ses réglages']
  ],
  {
    aocr: s => !!s._ab && s._ab.o === 'cr',
    aool: s => !!s._ab && s._ab.o === 'ol',
    aoof: s => !!s._ab && s._ab.o === 'of',
    aogr: s => !!s._ab && s._ab.o === 'gr',
    aodu: s => !!s._ab && s._ab.o === 'du',
    aekey: adB('key'),
    aevid: adB('vid'),
    aetxt: adB('txt'),
    aenw: adB('nw'),
    accat: adB('cat'),
    acprop: adB('prop'),
    arfav: s => !!s._ab && !!s.fav,
    artr: adB('tr'),
    arann: adB('ann')
  }
);
const ADM_F = ['aocr', 'aool', 'aoof', 'aogr', 'aodu', 'aekey', 'aevid', 'aetxt', 'aenw', 'accat', 'acprop'],
  ADM_FU = ['arfav', 'artr', 'arann'],
  ADM_FB = ['grid', 'video', 'key', 'src', 'staff', 'vx'];
const admFilters = L => [...ADM_F, ...(L && L.k === 'u' ? ADM_FU : []), ...ADM_FB];

/* ---------- ouverture, Actualiser ---------- */
/* état du compte : 'ok' (accepté), 'no' (refusé ou retiré), 'wait' (demande en attente), '?' (inconnu) */
function admAccSt(uid) {
  if (uid === SUPER_UID) return 'ok';
  const a = ADM.acc.find(x => x.uid === uid);
  if (a) return a.ok === true ? 'ok' : 'no';
  return ADM.req.some(x => x.uid === uid) ? 'wait' : '?';
}
async function admLibOpen(k, id, title) {
  const key = k + ':' + id;
  let L = ADM.libs.get(key);
  if (L && L.st !== 'err') {
    ADM.lib = L; // rouvrir dans la session : 0 lecture (§ 5.3)
    return rAdmin();
  }
  L = {
    k,
    id,
    title,
    prof: null,
    st: 'load',
    err: '',
    prog: 0,
    full: false,
    R: { s: new Map(), l: new Map() },
    su: { s: null, l: null },
    songs: [],
    refs: [],
    lists: [],
    gone: 0,
    ix: new Map(),
    lk: new Map(),
    h: {},
    sub: 'songs',
    list: null,
    q: '',
    at: 0
  };
  ADM.libs.set(key, L);
  ADM.lib = L;
  const acc = k === 'u' ? admAccSt(id) : 'ok';
  if (acc === 'wait') {
    // il n'a jamais rien pu écrire : pas de lecture (un compte retiré, lui, a pu sauvegarder avant : on le lit)
    L.st = acc;
    return rAdmin();
  }
  rAdmin();
  try {
    if (k === 'u') {
      const p = await admLibRef(L).get();
      clCount(1, 0);
      L.prof = p.exists ? p.data() || {} : null;
      if (!L.prof || !L.prof.sync) L.st = 'off';
    }
    if (L.st === 'load') {
      await admLibLoad(L);
      admLibBuild(L);
      await admSources(L);
      admMark(L);
      L.at = Date.now();
      L.st = 'ok';
    }
  } catch (e) {
    console.warn('administration', e && e.code);
    L.st = 'err';
    L.err = admErrTxt(e);
  }
  if (ADM.lib === L) rAdmin();
}
/* Actualiser : seulement ce qui a changé depuis la dernière date serveur vue (≈ 2 lectures) */
async function admLibRefresh(L) {
  if (!L || L.busy) return;
  if (L.st !== 'ok') {
    ADM.libs.delete(L.k + ':' + L.id);
    return admLibOpen(L.k, L.id, L.title);
  }
  L.busy = true;
  admLibPaint();
  try {
    const ref = admLibRef(L);
    for (const [k, col] of [
      ['s', 'songs'],
      ['l', 'lists']
    ])
      L.su[k] = await admColRead(ref, col, L.R[k], L.su[k]);
    admLibBuild(L);
    await admSources(L);
    admMark(L);
    L.at = Date.now();
    if (L.list && L.lists.some(x => x.id === L.list)) await admListLoad(L, L.list);
  } catch (e) {
    console.warn('administration', e && e.code);
    toast('Lecture impossible' + (e && e.code ? ' (' + e.code + ')' : ''));
  }
  L.busy = false;
  if (ADM.lib === L) rAdmin();
}

/* ---------- page ---------- */
function admLibHead(L) {
  const btns = `<div class="admub"><button class="ib" data-a="admlibre" aria-label="Actualiser" title="Actualiser"${L.busy || L.st === 'load' ? ' disabled' : ''}>${ic('refresh')}</button>${
      L.st === 'ok' && !L.list && L.sub === 'songs'
        ? `<button class="ib" data-a="admsort" aria-label="Trier les chansons" title="Trier les chansons">${ic('dots')}</button>`
        : ''
    }</div>`,
    last = Math.max(0, ...L.songs.map(x => +x.u || 0), ...L.lists.map(x => +x.u || 0));
  if (L.k === 'g') {
    const g = admGrp(L.id) || {};
    const st = [`Propriétaire : ${g.owner || '?'}`, plural(Object.keys(g.m || {}).length, 'membre')];
    if (g.del) st.push('en cours de suppression');
    if (last) st.push('mis à jour ' + admAgo(last));
    return `<div class="admuh"><div class="admuw"><h1>${esc(g.name || L.title)}</h1><p class="sm admust">${esc(st.join(' · '))}</p></div>${btns}</div><details class="admdet"><summary>Membres et secours</summary>${admGroupHead(g)}</details>`;
  }
  const a = ADM.acc.find(x => x.uid === L.id) || ADM.req.find(x => x.uid === L.id) || {},
    p = L.prof,
    acc = admAccSt(L.id),
    st = [acc === 'ok' ? 'Compte accepté' : acc === 'wait' ? 'Demande en attente' : acc === 'no' ? 'Compte refusé ou retiré' : 'Compte'];
  if (acc !== 'wait')
    st.push(!p && L.st === 'load' ? 'lecture…' : p && p.sync ? 'Sauvegarde en ligne activée' : 'Sauvegarde en ligne désactivée');
  if (last) st.push('mis à jour ' + admAgo(last));
  const busy = ADM.busy.has(L.id) ? ' disabled' : '',
    dec =
      acc === 'wait'
        ? `<div class="row admdec"><button class="btn acc" data-a="admok" data-uid="${esc(L.id)}"${busy}>${ic('check')}Accepter</button><button class="btn dan" data-a="admno" data-uid="${esc(L.id)}"${busy}>${ic('x')}Refuser</button></div>`
        : acc === 'no'
          ? `<div class="row admdec"><button class="btn" data-a="admok" data-uid="${esc(L.id)}"${busy}>${ic('check')}Accepter</button></div>`
          : '';
  return `<div class="admuh"><div class="admuw"><h1>${esc((p && p.name) || a.name || (a.email || L.title || '').split('@')[0] || 'Sans nom')}</h1><p class="sm">${esc((p && p.email) || a.email || L.title || L.id)}</p><p class="sm admust">${esc(st.join(' · '))}</p></div>${acc === 'wait' ? '' : btns}</div>${dec}<details class="admdet"><summary>Détails du compte</summary><ul class="admkv"><li><span>Identifiant</span><b class="mono">${esc(L.id)}</b></li>${p && p.u ? `<li><span>Profil mis à jour</span><b>${esc(ago(+p.u))}</b></li>` : ''}${a.u ? `<li><span>${acc === 'wait' ? 'Demande' : 'Décision'}</span><b>${esc(ago(+a.u))}</b></li>` : ''}${L.at ? `<li><span>Lu sur cet appareil</span><b>${esc(ago(L.at))}</b></li>` : ''}</ul></details>`;
}
/* contenu à la place de la liste quand il n'y a rien à lister */
function admLibState(L) {
  if (L.st === 'load')
    return `<p class="sm" role="status">${L.prog ? `Lecture complète, une seule fois (pas encore de paquets) : ${plural(L.prog, 'élément')} lu${L.prog > 1 ? 's' : ''}…` : 'Chargement…'}</p>`;
  if (L.st === 'err')
    return `<p class="err">Problème : ${esc(L.err)}</p><button class="btn" style="margin-top:10px" data-a="admlibre">${ic('refresh')}Réessayer</button>`;
  if (L.st === 'off') return '<p class="sm admoff">Ses chansons ne sont pas en ligne : elles ne sont que sur son appareil.</p>';
  if (L.st === 'wait') return '<p class="sm admoff">Demande d’accès en attente : ce compte n’a encore rien pu enregistrer en ligne.</p>';
  return '';
}
function admLibSeg(L) {
  const c = L.sub;
  return `<div class="segm" id="admlseg"><button class="${c === 'songs' ? 'on' : ''}" data-a="admlsub" data-k="songs" aria-pressed="${c === 'songs'}">Chansons (${L.songs.length})</button><button class="${c === 'lists' ? 'on' : ''}" data-a="admlsub" data-k="lists" aria-pressed="${c === 'lists'}">Listes (${L.lists.length})</button></div>`;
}
/* bas de liste : chansons liées et supprimées, comptées sans être montrées */
function admLibTail(L) {
  if (!L || L.st !== 'ok') return '';
  const t = [];
  if (L.refs.length) {
    const sps = [...new Set(L.refs.map(r => r.ref.s))].map(admSpName);
    t.push(`+ ${admPl(L.refs.length, 'chanson', 'liée')} (${esc(sps.join(', '))}), sans contenu propre`);
  }
  if (L.gone) t.push(`${admPl(L.gone, 'chanson', 'supprimée')} non montrée${L.gone > 1 ? 's' : ''}`);
  if (L.full) t.push('Lu en entier, faute de paquets : la prochaine fois, ses appareils les auront peut-être refaits.');
  return t.length ? `<div class="admtail">${t.map(x => `<p class="sm">${x}</p>`).join('')}</div>` : '';
}
let ADM_UP = null;
function admUsrPicker() {
  if (ADM_UP) return ADM_UP;
  ADM_UP = songPicker({
    key: 'admusr',
    root: null,
    mode: 'open',
    inputId: 'admuq',
    placeholder: 'Titre, artiste ou paroles',
    label: 'Chercher dans ses chansons',
    state: ADM.ust,
    filters: admFilters({ k: 'u' }),
    base: 'Contenu',
    ext: true,
    src: () => (ADM.lib ? ADM.lib.songs.map(x => x.s) : []),
    sort: () => ADM.sort,
    sub: admSub,
    tags: admTags,
    onQ: q => ADM.lib && (ADM.lib.q = q),
    onOpen: id => visOpen(ADM.lib, id),
    tail: () => admLibTail(ADM.lib),
    empty: () =>
      ADM.lib && !ADM.lib.songs.length
        ? '<li class="empty" style="display:block;border:0"><p class="b1">Aucune chanson avec un contenu propre</p></li>'
        : ''
  });
  return ADM_UP;
}
let ADM_LP = null;
function admListPicker() {
  if (ADM_LP) return ADM_LP;
  ADM_LP = songPicker({
    key: 'admlst',
    root: null,
    mode: 'open',
    inputId: 'admlq',
    placeholder: 'Titre, artiste ou paroles',
    label: 'Chercher dans la liste',
    state: ADM.lst,
    filters: admFilters({ k: 'u' }),
    base: 'Contenu',
    ext: true,
    src: () => {
      const L = ADM.lib,
        x = L && L.lists.find(y => y.id === L.list);
      return (x && x.items) || [];
    },
    sort: () => 'none',
    sub: admSub,
    tags: admTags,
    onOpen: id => visOpen(ADM.lib, id),
    tail: () => {
      const L = ADM.lib,
        x = L && L.lists.find(y => y.id === L.list);
      return x && x.miss && x.miss.length
        ? `<div class="admtail"><p class="sm">${admPl(x.miss.length, 'chanson', 'introuvable')} : ${esc(x.miss.join(', '))}</p></div>`
        : '';
    }
  });
  return ADM_LP;
}
/* dessine la page (en-tête, puis liste, listes ou liste ouverte) */
function admLibRender(v) {
  const L = ADM.lib;
  if (!v.querySelector(':scope > #admlh')) v.innerHTML = '<div id="admlh"></div><div id="admupk"></div>';
  $('#admlh', v).innerHTML = admLibHead(L);
  const pk = $('#admupk', v),
    sig = L.k + ':' + L.id + ':' + L.st + ':' + L.sub + ':' + (L.list || '');
  if (pk.dataset.sig !== sig) {
    // autre page : le songPicker repart de zéro (champ de recherche compris)
    sbUndock();
    pk.innerHTML = '';
    pk.dataset.sig = sig;
  }
  if (L.st !== 'ok') {
    pk.innerHTML = admLibState(L);
    return sbMeasure();
  }
  if (L.list) return admListRender(L, pk);
  if (L.sub === 'lists') {
    pk.innerHTML = `<div class="sbq admsq">${admLibSeg(L)}</div>${admListsHTML(L)}${admLibTail(L)}`;
    return sbMeasure();
  }
  const P = admUsrPicker();
  if (P.o.root !== pk || P.lib !== L) {
    P.limit = P.o.limit || 200;
    P.lib = L;
  }
  P.o.root = pk;
  P.o.ix = L.ix;
  P.o.filters = admFilters(L);
  P.q = L.q;
  P.render();
  const m = $('.spbar > .spmode', v);
  if (m) m.innerHTML = admLibSeg(L);
  sbMeasure();
}
/* repeint l'en-tête seulement (progression, Actualiser en cours) */
function admLibPaint() {
  const v = $('#v-adm');
  if (!v || S.view !== 'adm' || !admLibHere()) return;
  const h = $('#admlh', v);
  if (!h) return rAdmin();
  h.innerHTML = admLibHead(ADM.lib);
  if (ADM.lib.st === 'load') {
    const pk = $('#admupk', v);
    if (pk) pk.innerHTML = admLibState(ADM.lib);
  }
}
/* ---------- listes (§ 2.5) ---------- */
function admListsHTML(L) {
  return L.lists.length
    ? `<ul class="hl gpl admlists">${L.lists
        .map(
          x =>
            `<li class="lrow"><button class="o" data-a="admlist" data-id="${esc(x.id)}"><span><span class="t1">${esc(x.l.name)}</span><span class="a1">${plural(x.l.songIds.length, 'chanson')}${x.u ? ' · ' + esc(ago(+x.u)) : ''}</span></span></button><span style="color:var(--mute)">${ic('right')}</span></li>`
        )
        .join('')}</ul>`
    : '<p class="sm admoff">Aucune liste.</p>';
}
/* chansons d'une liste, dans l'ordre : ses chansons, ou la version suivie d'une chanson liée (sans pastille) */
async function admListLoad(L, id) {
  const x = L.lists.find(y => y.id === id);
  if (!x) return;
  const byFam = new Map(),
    byId = new Map(L.songs.map(y => [y.id, y])),
    rf = new Map(L.refs.map(r => [r.id, r]));
  for (const y of L.songs) if (!byFam.has(y.s.fam || famOf(y.id))) byFam.set(y.s.fam || famOf(y.id), y);
  const need = x.l.songIds
    .filter(f => !byFam.has(f) && !byId.has(f) && rf.has(f))
    .map(f => rf.get(f).ref.s)
    .filter(sp => sp !== 'me' && sp !== 'officiel' && !LIBS.includes(sp));
  await Promise.all([...new Set(need)].map(admSrcLoad));
  await admNames(need);
  x.items = [];
  x.miss = [];
  const seen = new Set();
  for (const f of x.l.songIds) {
    const y = byFam.get(f) || byId.get(f);
    if (y) {
      if (!seen.has(y.id)) x.items.push(y.s);
      seen.add(y.id);
      continue;
    }
    // sans contenu propre ni renvoi (groupe depuis la 5.24) : la chanson montre l'officielle de sa famille
    const r = rf.get(f),
      src = r ? admSrcOf(r.ref) : admSrcOf({ s: 'officiel', id: f + '__officiel' });
    if (src && src.st === 'ok' && !seen.has(src.s.id)) {
      const s = { ...src.s };
      s._lk = r ? r.ref.s : 'officiel';
      for (const k of PERSO) delete s[k];
      delete s._ab;
      if (!r) s._ab = { o: 'ol', cat: 1 }; // l'officielle elle-même : pastille et filtres d'origine
      L.lk.set(s.id, s);
      x.items.push(s);
      seen.add(s.id);
    } else if (!src || src.st !== 'ok') x.miss.push(x.l.lab[f] || f);
  }
  L.lix = new Map();
}
function admListRender(L, pk) {
  const x = L.lists.find(y => y.id === L.list);
  if (!x) {
    L.list = null;
    return rAdmin();
  }
  if (!x.items) {
    pk.innerHTML = '<p class="sm" role="status">Chargement…</p>';
    admListLoad(L, x.id).then(() => ADM.lib === L && L.list === x.id && rAdmin());
    return;
  }
  if (!pk.querySelector(':scope > #admlpk'))
    pk.innerHTML = `<div class="admlt"><h2>${esc(x.l.name)}</h2><p class="sm">${plural(x.l.songIds.length, 'chanson')}${x.u ? ' · modifiée ' + esc(admAgo(x.u)) : ''} · lecture seule</p></div><div id="admlpk"></div>`;
  const P = admListPicker(),
    r = $('#admlpk', pk);
  if (P.o.root !== r) P.limit = P.o.limit || 200;
  P.o.root = r;
  P.o.ix = L.lix;
  P.o.filters = admFilters(L);
  P.render();
  sbMeasure();
}
/* en-tête d'un groupe (repli « Membres et secours » de sa page) : membres, rôles, secours */
function admGroupHead(g) {
  const m = g.m || {},
    ms = Object.keys(m).sort(
      (a, b) => (a === g.owner ? -1 : b === g.owner ? 1 : 0) || String(m[a]).localeCompare(String(m[b])) || a.localeCompare(b)
    ),
    admins = ms.filter(e => m[e] === 'a' && e !== g.owner);
  return `<h3 class="admh">Membres (${ms.length})</h3><ul class="hl adml">${ms
    .map(
      e =>
        `<li class="admr"><div class="admw"><span class="t1">${esc(e)}</span></div><span class="adminv">${e === g.owner ? 'Propriétaire' : admRole(m[e])}</span></li>`
    )
    .join('')}</ul><h3 class="admh">Secours</h3><p class="sm">Si le propriétaire est injoignable. Tu n’en deviens pas membre ; chaque secours est écrit dans le Journal.</p><div class="row" style="margin-top:8px"><button class="btn" data-a="admown" data-id="${esc(g.id)}"${admins.length && !g.del ? '' : ' disabled'}>Changer le propriétaire</button><button class="btn dan" data-a="admsup" data-id="${esc(g.id)}"${g.del ? ' disabled' : ''}>Supprimer le groupe</button></div>${admins.length ? '' : '<p class="sm" style="margin-top:6px">Aucun autre administrateur : le propriétaire ne peut être changé que vers un administrateur du groupe.</p>'}${vgDelHTML()}`;
}

/* ---------- chanson ouverte en lecture seule (specs 5.11, § 3) ----------
   Toucher une chanson de la page « Chansons de … » l'ouvre dans la vue Chanson habituelle, en visite : S.vis =
   { s, from, uid, L, id, ps, lk, s0, alt, prefs }. s est une copie en mémoire marquée _vis (cur() la rend, saveSong,
   addVersion et persoTake l'ignorent), ouverte telle qu'enregistrée (Q2) : sa couche perso est gardée à part (ps :
   favori, transposition, annotations ; ses annotations restent affichées), « +2 » applique sa transposition à
   l'affichage. Les réglages d'affichage (transposition, capo, vitesse, taille, vue, voix) restent dans la visite et
   sont oubliés à la sortie (visEnd, appelée par show() dès qu'on quitte la vue Chanson : bandeau, onglet, Quitter,
   retour de l'appareil). Rien n'entre dans S.songs, IndexedDB, S.tabs, S.hist ni la file d'envoi. Les entrées qui
   écrivent sont retirées (outils, menu ⋯, étiquette) et refusées par VIS_NO (js/08-chanson.js, js/16-evenements.js).
   s0 : la version actuelle quand une autre est affichée (alt : { k: 'ver', u } version en ligne, { k: 'src', sp }
   source d'une version modifiée). */
const visDe = n => (/^[aeiouyhàâéèêëîïôöûü]/i.test(String(n || '')) ? 'd’' : 'de ') + n;
/* nom du compte visité (prénom ou début de l'adresse), ou du groupe */
function visOwner(L) {
  if (!L) return '';
  if (L.k === 'g') {
    const g = admGrp(L.id) || {};
    return g.name || L.title || 'ce groupe';
  }
  const a = ADM.acc.find(x => x.uid === L.id) || ADM.req.find(x => x.uid === L.id) || {},
    p = L.prof || {};
  return String(p.name || a.name || (p.email || a.email || L.title || '').split('@')[0] || 'ce compte').trim();
}
/* « Perso d'Edith » ou le nom du groupe */
const visWhere = L => (L.k === 'u' ? 'Perso ' + visDe(visOwner(L)) : visOwner(L));
/* copie en mémoire d'une chanson lue : telle qu'enregistrée, sa couche perso mise à part */
function visCopy(s0, id) {
  const s = clone(strip(s0)),
    ps = { fav: !!s.fav, shift: s.shift || 0, ann: Array.isArray(s.ann) ? s.ann.length : 0 };
  for (const f of ['fav', 'voice', 'gcapo', 'spd', 'opened', 'lgv']) delete s[f];
  s.shift = 0;
  s.fl = !!s.fl0;
  s.id = id;
  s._vis = 1;
  return { s, ps };
}
function visOpen(L, id) {
  if (!L) return;
  const x = L.songs.find(y => y.id === id),
    lk = !x && L.lk && L.lk.get(id);
  if (!x && !lk) return;
  const { s, ps } = visCopy(x ? x.s : lk, id);
  if (lk) for (const f of PERSO) if (f !== 'ann') delete s[f];
  S.vis = {
    s,
    s0: s,
    id,
    L,
    uid: L.k === 'u' ? L.id : '',
    ps: L.k === 'u' && !lk ? ps : null,
    lk: lk ? lk._lk : '',
    alt: null,
    from: { list: L.list || null, y: window.scrollY },
    prefs: clone(S.prefs)
  };
  S.tools = false;
  S.annot = false;
  S.learn = false;
  S.listCtx = null;
  stopScroll();
  metStop();
  if (S.vid) closeVideo();
  if (S.view === 'song') {
    rSong();
    rTools();
    window.scrollTo(0, 0);
  } else show('song');
}
/* fin de la visite : réglages d'affichage rendus, défilement de la page retrouvé */
function visEnd() {
  const V = S.vis;
  if (!V) return;
  S.vis = null;
  for (const k of Object.keys(S.prefs)) if (!(k in V.prefs)) delete S.prefs[k];
  Object.assign(S.prefs, V.prefs);
  S.spdT = null;
  stopScroll();
  metStop();
  if (S.vid && S.vid.sid === V.id) closeVideo();
  if (typeof applyView === 'function') applyView();
  if (typeof applyLayout === 'function') applyLayout();
  const L = V.L;
  if (L && ADM.libs.get(L.k + ':' + L.id) === L) {
    ADM.lib = L;
    L.list = V.from.list && L.lists.some(y => y.id === V.from.list) ? V.from.list : null;
  }
  setTimeout(() => S.view === 'adm' && window.scrollTo(0, V.from.y || 0), 0);
}
/* ce qu'est la version affichée : création, dupliquée, version modifiée de …, liée à … */
function visKind(s) {
  const V = S.vis;
  if (V.lk === 'officiel' && V.L.k === 'g') return 'version officielle';
  if (V.lk) return 'liée à ' + admSpName(V.lk);
  if (s.up) return 'version modifiée ' + visDe(admSpName(s.up.s));
  return s.from ? 'dupliquée' : V.L.k === 'g' ? 'création du groupe' : 'création';
}
function visLabel() {
  const V = S.vis,
    a = V.alt;
  if (a && a.k === 'src') return admSpName(a.sp) + ' · source de la version ' + visDe(visOwner(V.L));
  return visWhere(V.L) + ' · ' + visKind(V.s0) + (a && a.k === 'ver' ? ' · version du ' + dShort(a.u) : '');
}
/* étiquette sous le titre (à la place de verTagHTML) : son menu donne les entrées de la visite (visMenu) */
function visTagHTML() {
  const V = S.vis,
    sp = V.alt && V.alt.k === 'src' ? V.alt.sp : V.lk || (V.L.k === 'g' ? V.L.id : 'me'),
    lab = visLabel();
  return `<p class="vtag"><button class="vtagb ${sp === 'me' ? 'me' : sp === 'officiel' ? 'of' : 'gr'}" data-a="vermenu" aria-haspopup="dialog" aria-label="Version affichée : ${esc(lab)}. Actions de la visite">${esc(lab)}${ic('down')}</button></p>`;
}
/* sa couche perso : « Favori · la joue en Mi (+2) · 3 annotations » ; toucher +2 applique sa transposition */
function visPersoHTML(s) {
  const V = S.vis,
    p = V && !V.alt && V.ps;
  if (!p || (!p.fav && !p.shift && !p.ann)) return '';
  const t = [];
  if (p.fav) t.push(`${ic('star', 1)}Favori`);
  if (p.shift) {
    const k0 = String(s.key || '').trim() || detectKey(s) || '',
      on = (s.shift || 0) === p.shift,
      d = (p.shift > 0 ? '+' : '') + p.shift,
      kn = k0 ? trKeyName(k0, p.shift, autoFl({ ...s, shift: p.shift, fl: false })) : '';
    t.push(
      `${kn ? 'la joue en ' + esc(kn) : 'la joue transposée'} <button class="vpb${on ? ' on' : ''}" data-a="vistr" aria-pressed="${on}" title="${on ? 'Revenir à la tonalité enregistrée' : 'Appliquer sa transposition'}">${esc(d)}</button>`
    );
  }
  if (p.ann) t.push(plural(p.ann, 'annotation'));
  return `<p class="vperso" aria-label="Ses réglages">${t.join('<span class="vsep"> · </span>')}</p>`;
}
const visCanPub = () => {
  const V = S.vis;
  return !!V && !V.lk && !V.alt && LIBS.includes('officiel') && V.L.songs.some(y => y.id === V.id);
};
/* outils de la visite (panneau du bas, volet Outils) : Publier au catalogue, Sa version…, taille, menu ⋯ */
function visToolsHTML() {
  const pub = visCanPub();
  return `<div class="${pub ? 'g2' : ''}">${pub ? `<button class="big" data-a="vispub">${ic('share')}Publier au catalogue</button>` : ''}<button class="big${pub ? '' : ' w'}" data-a="vermenu">${ic('vers')}Sa version…</button></div>
  <div class="g6 g5 visg"><button data-a="fdown" aria-label="Texte plus petit">A−</button><button data-a="fup" aria-label="Texte plus grand">A+</button><button data-a="smenu" aria-label="Plus d'options">${ic('dots')}</button></div>`;
}
/* source d'une version modifiée, en lecture : { st, s } (admSrcOf) */
const visSrc = s => (s && s.up ? admSrcOf(s.up) : { st: '?' });
/* menu ⋯ de la visite : travailler le morceau (sans annoter), PDF et les entrées de la visite */
function visSongMenu(pt) {
  const s = cur(),
    sing = isSinger(),
    moved = !sing && ((s.shift || 0) !== 0 || !!s.fl !== !!s.fl0),
    V = S.vis,
    fam = V.s0.fam || famOf(V.id),
    src = !V.alt && visSrc(V.s0).st === 'ok',
    cat = !V.alt && offOf(fam) && !(V.s0.up && V.s0.up.s === 'officiel');
  (pt ? h => modalAt(h, pt.x, pt.y, pt.top) : modal)(`${mhead(esc(s.title), esc(visLabel()))}
  <p class="msec">Travailler le morceau</p>${tiles([!sing && tile('learn', 'music', 'Apprendre'), !sing && tile('anopen', 'search', 'Analyser'), tile('fsopen', 'search', 'Rechercher'), !V.lk && tile('visvers', 'clock', 'Versions en ligne')])}
  <p class="msec">Lecture seule</p>${tiles([tile('pdf', 'file', 'PDF'), visCanPub() && tile('vispub', 'share', 'Publier au catalogue'), src && tile('viscmp', 'merge', 'Comparer avec la source'), cat && tile('viscat', 'merge', 'Comparer avec le catalogue'), tile('visprov', 'link', 'Provenance')])}
  <div class="mrows">${snav('stage', 'stage', 'Mode scène', 'plein écran, pédale')}${moved ? snav('reset', 'refresh', 'Revenir à la tonalité enregistrée', esc(s.key || '')) : ''}</div>`);
}
/* menu de l'étiquette (specs 5.11, § 3.5) */
function visMenu() {
  const V = S.vis;
  if (!V) return;
  const s = V.s0,
    fam = s.fam || famOf(V.id),
    off = offOf(fam),
    src = visSrc(s),
    r = [];
  if (V.alt)
    r.push(snav('visnow', 'undo', 'Revenir à la version ' + visDe(visOwner(V.L)), V.alt.k === 'ver' ? 'la version actuelle' : esc(visKind(s))));
  if (visCanPub()) r.push(snav('vispub', 'share', 'Publier au catalogue', off ? 'passages choisis' : 'chanson entière'));
  if (!V.alt && src.st === 'ok') r.push(snav('viscmp', 'merge', 'Comparer avec la source', esc(admSpName(s.up.s))));
  if (!V.alt && off && !(s.up && s.up.s === 'officiel')) r.push(snav('viscat', 'merge', 'Comparer avec le catalogue', 'la version d’Officiel'));
  if (off) r.push(snav('visoff', 'book', 'Ouvrir au catalogue', 'dans la page Catalogue'));
  if (!V.lk) r.push(snav('visvers', 'clock', 'Versions en ligne', '20 au plus'));
  r.push(snav('visprov', 'link', 'Provenance', 'source, listes, détails techniques'));
  modal(
    `${mhead('Version affichée', esc(s.title || ''))}<p class="sm vislab">${esc(visLabel())} · lecture seule</p><div class="mrows vslots">${r.join('')}</div><button class="big w" style="margin-top:12px" data-a="mclose">Fermer</button>`
  );
}
/* ---------- comparer en page (specs 5.11, § 4) ----------
   Le comparateur (diffModal) et l'écran de fusion (mergeModal) dessinent dans une page de #v-adm (option into), avec le
   retour « ‹ Sa chanson » dans le bandeau ; la visite (S.vis) reste ouverte derrière. S.admPg = { k: 'cmp' | 'pub',
   from, y }. L'app normale garde la fenêtre. */
function admPgOpen(k) {
  S.admPg = { k, from: S.vis ? 'vis' : 'lib', y: window.scrollY };
  if (S.view === 'adm') rAdmin();
  else show('adm');
  return $('#admpg');
}
/* la page est redessinée (réseau, redimensionnement) : le comparateur ou la fusion en cours reprend sa place */
function admPgRender(v) {
  v.innerHTML = '<div id="admpg"></div>';
  const h = $('#admpg', v);
  if (S.df && S.admPg.k === 'cmp') {
    S.df.into = S.df.one.into = h;
    S.df.keep = true;
    rDiff();
  } else if (S.mg && S.admPg.k === 'pub') {
    S.mg.opts.into = h;
    rMerge();
  }
}
/* oublie la page (retour, changement d'onglet, sortie du mode) */
function admPgDrop() {
  S.admPg = null;
  S.df = null;
  S.mg = null;
}
/* retour : à la chanson visitée, ou à la bibliothèque d'où l'on venait */
function admPgLeave() {
  const g = S.admPg;
  if (!g) return;
  admPgDrop();
  if (S.vis) {
    show('song');
    setTimeout(() => S.view === 'song' && window.scrollTo(0, g.y || 0), 0);
  } else rAdmin();
}
/* version de départ d'une version modifiée : une lecture de …/songs/{id}/h/{u} de la source, gardée en mémoire
   jusqu'à la sortie du mode ; null si elle n'est plus dans l'historique (20 versions gardées) */
async function admStartLoad(up) {
  const k = up.s + ':' + up.id + ':' + up.u,
    M = (ADM.start = ADM.start || new Map());
  if (M.has(k)) return M.get(k);
  let r = null;
  try {
    const d = await CL.fs
      .collection('groups')
      .doc(up.s)
      .collection('songs')
      .doc(up.id)
      .collection('h')
      .doc(String(up.u))
      .get();
    clCount(1, 0);
    if (d.exists) {
      const o = JSON.parse((d.data() || {}).j);
      r = o && typeof o === 'object' && !o.ref ? normalizeSong({ ...o, sp: 'me' }) : null;
      if (r) {
        for (const f of PERSO) delete r[f];
        r.id = up.id;
      }
    }
  } catch (e) {
    if (e && e.code) return null; // illisible : on ne garde pas ce résultat
  }
  M.set(k, r);
  return r;
}
/* a : l'autre version (source, catalogue, version en ligne) ; sa version est la partie droite.
   src : la version modifiée a une source lisible, la bascule « La source aujourd'hui | La version dont elle est partie » */
function visCmp(a, la, src) {
  const V = S.vis;
  if (!V || !a) return;
  closeModal();
  const host = admPgOpen('cmp'),
    up = V.s0.up,
    one = {
      title: V.s0.title || 'Sans titre',
      a: clone(strip(a)),
      b: clone(strip(V.s0)),
      la,
      lb: visWhere(V.L),
      into: host,
      actions: []
    };
  if (src && up && up.u && up.s !== 'me') {
    const known = ADM.start && ADM.start.get(up.s + ':' + up.id + ':' + up.u);
    one.tog = {
      cur: 'now',
      note: known === null ? 'Version de départ plus disponible' : '',
      items: [
        { k: 'now', label: 'La source aujourd’hui' },
        { k: 'start', label: 'La version dont il est parti', off: known === null }
      ],
      fn: async k => {
        const t = one.tog;
        if (k === 'start') {
          t.items[1].off = true;
          t.note = 'Lecture de la version de départ…';
          if (S.df && S.df.one === one) rDiff();
          const r = await admStartLoad(up);
          if (!S.df || S.df.one !== one) return;
          if (!r) {
            t.note = 'Version de départ plus disponible';
            return rDiff();
          }
          t.items[1].off = false;
          t.note = '';
          t.cur = 'start';
          one.a = clone(strip(r));
          one.la = admSpName(up.s) + ' (au départ)';
        } else {
          t.cur = 'now';
          one.a = clone(strip(a));
          one.la = la;
        }
        S.df.d = null;
        S.df.cur = -1;
        S.df.open = new Set();
        rDiff();
      }
    };
  }
  if (visCanPub() && offOf(V.s0.fam || famOf(V.id)))
    one.actions.push({
      label: 'Publier des passages au catalogue',
      cls: 'acc',
      fn: () => {
        admPgDrop();
        ADM.lib = V.L;
        admPub(V.id);
      }
    });
  diffModal(one);
}
/* ---------- versions en ligne (…/songs/{id}/h, 20 au plus, lues à la demande) ---------- */
async function visVersLoad() {
  const V = S.vis,
    L = V && V.L,
    id = V && V.id;
  if (!L || L.h[id]) return;
  L.h[id] = 'load';
  try {
    const q = await admLibRef(L).collection('songs').doc(id).collection('h').orderBy('u', 'desc').limit(20).get();
    clCount(Math.max(1, q.size), 0);
    L.h[id] = q.docs.map(d => ({ ...(d.data() || {}) })).filter(v => typeof v.j === 'string' && +v.u > 0);
  } catch (e) {
    console.warn('administration', e && e.code);
    L.h[id] = [];
    toast('Historique illisible' + (e && e.code ? ' (' + e.code + ')' : ''));
  }
  if (S.vis === V && $('#modal').querySelector('#visvl')) visVersOpen();
}
function visVersOpen() {
  const V = S.vis;
  if (!V) return;
  const hs = V.L.h[V.id];
  if (!hs) visVersLoad();
  const body =
    !hs || hs === 'load'
      ? '<p class="sm" role="status">Chargement de l’historique…</p>'
      : hs.length
        ? `<ul class="hl vlist">${hs
            .map(
              (v, i) =>
                `<li class="vrow${V.alt && V.alt.k === 'ver' && V.alt.u === +v.u ? ' on' : ''}"><button class="o" data-a="visver" data-i="${i}"><span class="t1">${esc(dateLong(+v.u))}</span><span class="a1">${esc(String(v.a || v.by || '').split('@')[0])}</span></button><button class="btn vcmp" data-a="visvcmp" data-i="${i}">Comparer</button></li>`
            )
            .join('')}</ul>`
        : '<p class="sm">Aucune version gardée dans l’historique en ligne.</p>';
  modal(
    `${mhead('Versions en ligne', esc(V.s0.title || '') + ' · ' + esc(visWhere(V.L)), 'mclose', 'vermenu')}<div id="visvl">${body}</div><p class="sm" style="margin-top:8px">Chaque version s’ouvre en lecture seule ; Comparer la met face à la version actuelle.</p><button class="big w" style="margin-top:12px" data-a="mclose">Fermer</button>`
  );
}
function visVerSong(i) {
  const V = S.vis,
    v = V && Array.isArray(V.L.h[V.id]) && V.L.h[V.id][i];
  if (!v) return null;
  try {
    const s = normalizeSong({ ...JSON.parse(v.j), sp: 'me' });
    if (!s) return null;
    for (const f of PERSO) if (f !== 'ann') delete s[f];
    return { s, u: +v.u };
  } catch (e) {
    return null;
  }
}
/* affiche une autre chanson dans la visite (version en ligne, source) ; s0 reste la version actuelle */
function visShow(s, alt) {
  const V = S.vis;
  if (!V) return;
  closeModal();
  if (s) {
    const c = visCopy(s, V.id).s;
    V.s = c;
    V.alt = alt;
  } else {
    V.s = V.s0;
    V.alt = null;
  }
  S.tools = false;
  stopScroll();
  rSong();
  rTools();
  window.scrollTo(0, 0);
}
/* ---------- provenance de sa version (§ 3.4), Dans ses listes, Détails techniques ---------- */
function visProvLink(x, open) {
  if (!x || !x.s) return '';
  const sp = admSpName(x.s) + (x.u ? ' · version du ' + dShort(x.u) : ''),
    r = admSrcOf(x);
  if (r.st === 'ok')
    return `<span>${esc(r.s.title || 'Sans titre')} — ${esc(sp)}</span>${open ? `<button class="btn" data-a="visprovopen" data-k="${open}">Ouvrir</button>` : ''}`;
  return `<span>${esc(sp)}</span><em>${r.st === 'gone' ? 'source supprimée' : x.s === 'me' ? 'son Perso : pas lisible' : 'source non disponible'}</em>`;
}
function visProvOpen() {
  const V = S.vis;
  if (!V) return;
  const s = V.s0,
    L = V.L,
    fam = s.fam || famOf(V.id),
    row = (k, v) => `<div class="prow"><span class="pk">${k}</span><span class="pv">${v}</span></div>`,
    out = [row('Où elle est', esc(visWhere(L)))];
  if (V.lk) out.push(row(V.lk === 'officiel' && V.L.k === 'g' ? 'Version' : 'Liée à', V.lk === 'officiel' && V.L.k === 'g' ? 'officielle · le groupe n’a pas de contenu propre' : esc(admSpName(V.lk)) + ' · sans contenu propre'));
  else out.push(s.up ? row('Version modifiée de', visProvLink(s.up, 'up')) : row('Source directe', 'aucune : première version'));
  if (s.from) out.push(row('Dupliquée de', visProvLink(s.from, 'from')));
  if (s.cp && s.cp.by) out.push(row('Dernière copie', `par ${esc(s.cp.by)}${s.cp.at ? ', ' + esc(dShort(s.cp.at)) : ''}`));
  const c = Array.isArray(s.ctb) ? s.ctb : [],
    sr = provSrcHTML(s),
    ctb = c.map(x => `${esc(x.n)} <small>${esc(CTB_TXT[x.k] || '')}</small>`);
  out.push(row('Contributeurs', ctb.length || sr ? [...ctb, sr].filter(Boolean).join('<br>') : 'non renseignés'));
  const ls = L.lists.filter(x => (x.l.songIds || []).some(f => f === fam || f === V.id)).map(x => x.l.name);
  out.push(row('Dans ses listes', ls.length ? ls.map(esc).join('<br>') : 'aucune'));
  const ref = x => (x && x.s ? esc(`${x.s} / ${x.id || ''}${x.u ? ' / ' + dShort(x.u) : ''}`) : '—'),
    tech = [
      ['Identifiant', `<b class="mono">${esc(V.id)}</b>`],
      ['Famille', `<b class="mono">${esc(fam)}</b>`],
      ['up', `<b class="mono">${ref(s.up)}</b>`],
      ['from', `<b class="mono">${ref(s.from)}</b>`],
      ['Créée', s.created ? esc(dateLong(+s.created)) : '—'],
      ['Modifiée', s.updated ? esc(dateLong(+s.updated)) : '—']
    ];
  modal(
    `${mhead('Provenance', esc(s.title || ''), 'mclose', 'vermenu')}<div class="prov">${out.join('')}</div><details class="admdet visdet"><summary>Détails techniques</summary><ul class="admkv">${tech.map(([k, v]) => `<li><span>${k}</span>${v.startsWith('<b') ? v : `<b>${v}</b>`}</li>`).join('')}</ul></details><button class="big w" style="margin-top:12px" data-a="mclose">Fermer</button>`
  );
}
/* Ouvrir sur la source : Officiel dans la page Catalogue (ses actions habituelles), un groupe en lecture seule */
function visSrcGo(x) {
  const r = x && admSrcOf(x);
  if (!r || r.st !== 'ok') return toast('Source non disponible');
  if (x.s === 'officiel' && S.songs.has(r.s.id)) return visCatGo(r.s.id);
  visShow(r.s, { k: 'src', sp: x.s });
}
/* quitte la visite pour la page Catalogue (bandeau « ‹ Catalogue ») */
function visCatGo(id) {
  closeModal();
  if (!S.songs.has(id)) return toast('Cette chanson n’est pas au catalogue sur cet appareil');
  visEnd();
  ADM.sec = S.admSec = ADM.sec || 'users';
  openSong(id);
  navOn();
}
Object.assign(A, {
  visback: () => show('adm'),
  vistr: () => {
    const V = S.vis,
      s = cur();
    if (!V || !V.ps || !s) return;
    s.shift = (s.shift || 0) === V.ps.shift ? 0 : V.ps.shift;
    s.fl = s.shift ? autoFl({ ...s, fl: false }) : !!s.fl0;
    rSong();
    rTools();
  },
  vispub: () => {
    const V = S.vis;
    if (!V) return;
    closeModal();
    if (ADM.lib !== V.L) ADM.lib = V.L;
    admPub(V.id);
  },
  viscmp: () => {
    const V = S.vis,
      r = V && visSrc(V.s0);
    if (r && r.st === 'ok') visCmp(r.s, admSpName(V.s0.up.s) + ' (source)', true);
  },
  viscat: () => {
    const V = S.vis,
      off = V && offOf(V.s0.fam || famOf(V.id));
    if (off) visCmp(off, 'Catalogue');
  },
  visoff: () => {
    const V = S.vis,
      off = V && offOf(V.s0.fam || famOf(V.id));
    if (off) visCatGo(off.id);
  },
  visvers: () => visVersOpen(),
  visver: b => {
    const v = visVerSong(+b.dataset.i);
    if (!v) return toast('Version illisible');
    visShow(v.s, { k: 'ver', u: v.u });
  },
  visvcmp: b => {
    const v = visVerSong(+b.dataset.i);
    if (!v) return toast('Version illisible');
    visCmp(v.s, 'Version du ' + dShort(v.u));
  },
  visnow: () => visShow(null),
  visprov: () => visProvOpen(),
  visprovopen: b => {
    const V = S.vis;
    if (V) visSrcGo(b.dataset.k === 'from' ? V.s0.from : V.s0.up);
  }
});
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
  if (ADM.lib && ADM.lib.st === 'ok') admMark(ADM.lib); // pastille « Au catalogue »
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
  return `${
    G.rows.length
      ? `<ul class="admcs admlog">${G.rows
          .map(
            r =>
              `<li class="admc"><div class="admw"><span class="t1">${esc(ADM_LOGK[r.k] || r.k)}${r.n ? ' · ' + esc(r.n) : ''}</span><span class="a1">${esc(String(r.by || '').split('@')[0])} · ${esc(dateLong(+r.u))}</span>${r.txt ? `<span class="a1">${esc(r.txt)}</span>` : ''}${r.g ? `<span class="a1 mono">${esc(r.g)}${r.fam ? ' · ' + esc(r.fam) : ''}</span>` : ''}</div></li>`
          )
          .join('')}</ul>`
      : '<p class="sm">Rien dans le journal pour l’instant.</p>'
  }${G.end ? '' : `<button class="btn" style="margin-top:10px" data-a="admlogmore">Afficher la suite</button>`}`;
}

Object.assign(A, {
  admuser: b => {
    const u = b.dataset.uid,
      a = ADM.acc.find(x => x.uid === u) || ADM.req.find(x => x.uid === u) || {};
    ADM.sec = 'users';
    admLibOpen('u', u, a.email || u);
  },
  admgrp: b => {
    const g = admGrp(b.dataset.id);
    if (g) admLibOpen('g', g.id, g.name || g.id);
  },
  // retour du bandeau : liste ouverte → Listes, sinon Utilisateurs ou Groupes
  admlibback: () => {
    if (ADM.lib && ADM.lib.list) ADM.lib.list = null;
    else ADM.lib = null;
    rAdmin();
    window.scrollTo(0, 0);
  },
  admlibre: () => admLibRefresh(ADM.lib),
  admlsub: b => {
    if (!ADM.lib) return;
    ADM.lib.sub = b.dataset.k === 'lists' ? 'lists' : 'songs';
    rAdmin();
    window.scrollTo(0, 0);
  },
  admsort: () =>
    modal(
      `${mhead('Trier les chansons', 'Une recherche trie par pertinence')}${tiles(
        [
          ['recent', 'Modifiées récemment', 'clock'],
          ['title', 'Titre', 'list'],
          ['artist', 'Artiste', 'me']
        ].map(([k, l, i]) => tile('admsortk', i, l, `data-k="${k}" aria-pressed="${ADM.sort === k}"`, ADM.sort === k ? 'on' : ''))
      )}`
    ),
  admsortk: b => {
    ADM.sort = ['title', 'artist'].includes(b.dataset.k) ? b.dataset.k : 'recent';
    closeModal();
    if (ADM_UP) ADM_UP.limit = ADM_UP.o.limit || 200;
    rAdmin();
  },
  admlist: b => {
    if (!ADM.lib) return;
    ADM.lib.list = b.dataset.id;
    rAdmin();
    window.scrollTo(0, 0);
  },
  admown: b => admOwnAsk(b.dataset.id),
  admown1: b => admOwnDo(b.dataset.id),
  admsup: b => admSupAsk(b.dataset.id),
  admsup1: b => admSupDo(b.dataset.id),
  admlogmore: async () => {
    await admLogLoad(false);
    rAdmin();
  }
});

/* ---------- Publier au catalogue (§ 10.2) ----------
   Depuis la bibliothèque synchronisée d'un autre compte ou un groupe, ouverts en lecture : chanson entière si la
   famille n'est pas au catalogue (elle y entre avec sa famille, fam__officiel), sinon passages choisis par l'écran de
   fusion. L'auteur est ajouté aux contributeurs (ctb) et prévenu (users/{uid}/inbox, k: 'cat', D6) ; sa version
   n'est jamais modifiée. Chaque publication va dans le journal (« pub »). */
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
    const a = clone(strip(off)),
      host = admPgOpen('pub');
    return mergeModal({
      into: host,
      leave: admPgLeave,
      title: t,
      h2: 'Publier des passages au catalogue',
      o: a,
      a,
      b: x.s,
      all: true,
      la: 'Catalogue',
      lb: au.n,
      ok: 'Publier ces choix',
      intro: `« ${t} » est déjà au catalogue. Choisis, passage par passage, ce que tu reprends de la version de ${au.n}. ${L.k === 'u' ? 'Si sa version perso devient identique à l’officielle, elle la suivra ; sinon elle n’est pas modifiée.' : 'Sa version n’est pas modifiée.'}`,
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
    `Publier « ${t} » au catalogue ? Elle y entre telle quelle, avec ${au.n} comme ${cree ? 'créateur' : 'contributeur'}. ${L.k === 'u' ? 'Sa version perso suivra ensuite l’officielle, sans doublon' : 'Sa version n’est pas modifiée'}${au.uid ? ` ; ${au.n} est prévenu` : ''}.`,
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
    from = L.k === 'u' ? 'ta bibliothèque' : L.k === 'me' ? 'ta version perso' : 'le groupe ' + L.title,
    txt = whole
      ? `« ${t} » a été publiée au catalogue officiel depuis ${from}, avec toi comme contributeur.`
      : `Des passages de « ${t} » (${from}) ont été repris dans le catalogue officiel, avec toi comme contributeur.`; // la suite : catPubTake, chez l'auteur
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
    txt: `${whole ? 'Publiée' : 'Passages repris'} depuis ${L.k === 'u' ? 'la bibliothèque de ' + (au.email || L.title) : L.k === 'me' ? 'la version perso' : 'le groupe ' + L.title} · auteur ${au.n}${au.email ? ' (' + au.email + ')' : ''}`
  });
  ADM.lg.st = 'load'; // le journal a une ligne de plus
  if (ADM.lib && ADM.lib.st === 'ok') admMark(ADM.lib); // pastille « Au catalogue »
  toast(`« ${t} » ${whole ? 'publiée' : 'mise à jour'} dans le catalogue` + (sent ? ` · ${au.n} est prévenu` : au.uid ? ' (l’auteur n’a pas pu être prévenu)' : ''));
  // publiée depuis la chanson visitée : la vue reste ouverte, son étiquette gagne « Ouvrir au catalogue »
  if (S.vis && S.view === 'song') {
    rSong();
    rTools();
  } else if (S.view === 'song') {
    rSong();
    rTools();
  } else rAdmin();
  if (L.own) await admPubOwnAfter(L, n);
}
/* publiée depuis ma propre version : pas deux versions identiques (5.73). Ma version perso identique suit l'officielle ;
   une version de groupe identique ne peut rien suivre (5.24) : on propose de la retirer (catReplAsk). */
async function admPubOwnAfter(L, n) {
  const s = S.songs.get(L.own);
  if (!s || (s.fam || famOf(s.id)) !== n.fam) return;
  if (spaceOf(s) === 'me') {
    const t = await dupFollow(s);
    if (!t) return;
    toast(`« ${n.title || 'Sans titre'} » publiée dans l’officiel · ${dupTxt(t)}`);
    return dupShow(t);
  }
  if (propSame(s, n) && clIsAdmin(spaceOf(s))) catReplAsk(spaceOf(s), n.fam);
}

/* ---------- Publier dans l'officiel, depuis ma propre version (super admin) ----------
   Menu de l'étiquette d'une version perso (ou de groupe) : chanson entière si la famille n'est pas au catalogue,
   sinon passages choisis par l'écran de fusion. Même chemin que « Publier au catalogue » d'une bibliothèque visitée ;
   l'auteur, c'est moi : personne n'est prévenu. */
/* ce qu'il faut pour publier ma version s : { sp, au (moi), fam, L, x, t, off } */
function admOwnCtx(s) {
  const sp = spaceOf(s),
    me = CL.user,
    au = { uid: me.uid, email: String(me.email || '').toLowerCase(), n: myName() || String(me.email || 'moi').split('@')[0] },
    fam = String(s.fam || famOf(s.id));
  return {
    sp,
    au,
    fam,
    L: { k: sp === 'me' ? 'me' : 'g', title: spName(sp), songs: [], st: '', own: s.id },
    x: { id: s.id, s: clone(strip(s)), by: au.email },
    t: s.title || 'Sans titre',
    off: offOf(fam)
  };
}
/* l'officielle a-t-elle changé depuis que ma version en est partie ? (5.95 ; up.u : date de la version de départ) */
const ownOffMoved = (s, off) => !!(s && off && s.up && s.up.s === 'officiel' && s.up.id === off.id && +off.updated > +s.up.u);
const OWN_MOVED = 'Attention : la version officielle a été modifiée depuis que ta version en est partie.';
function admPubOwn(s = cur()) {
  if (!ownPubOk(s)) return;
  closeModal();
  const { sp, au, fam, L, x, t, off } = admOwnCtx(s),
    mv = ownOffMoved(s, off);
  if (!/^[\w-]+$/.test(fam)) return toast('Chanson illisible');
  if (off) {
    const a = clone(strip(off));
    return mergeModal({
      title: t,
      h2: 'Publier dans l’officiel',
      o: a,
      a,
      b: x.s,
      all: true,
      la: 'Officiel',
      lb: sp === 'me' ? 'Ma version' : spName(sp),
      ok: 'Publier ces choix',
      intro: `${mv ? OWN_MOVED + ' Garde ses changements là où tu ne veux pas les effacer. ' : ''}« ${t} » est déjà au catalogue. Choisis, passage par passage, ce que tu reprends de ta version. ${
        sp === 'me'
          ? 'Si les deux versions deviennent identiques, ta version perso suit l’officielle ; sinon elle reste telle quelle.'
          : 'La version du groupe n’est pas modifiée.'
      }`,
      done: song => admPubMerge(off.id, song, L, x, fam, au)
    });
  }
  ask(
    `Publier « ${t} » dans l’officiel ? Elle y entre telle quelle. ${
      sp === 'me'
        ? 'Ta version perso suit ensuite la version officielle, pour ne pas garder deux versions identiques.'
        : 'Tu pourras ensuite retirer la version du groupe : ses listes montreront l’officielle.'
    }`,
    'Publier',
    () => admPubNew(L, x, fam, au),
    false
  );
}
/* ma version remplace l'officielle telle quelle (5.95) : même chemin que des passages choisis, tous de mon côté */
async function admPubReplace(s) {
  if (!ownPubOk(s)) return;
  const { au, fam, L, x, off } = admOwnCtx(s);
  if (!off) return admPubNew(L, x, fam, au);
  await admPubMerge(off.id, clone(strip(s)), L, x, fam, au);
}
Object.assign(A, {
  admpub: b => admPub(b.dataset.id)
});

/* ---------- bascule, onglets et bandeau (specs 5.5, § 2.1) ---------- */
Object.assign(ICONS, {
  users: 'M9 4a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7zM2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.3c2.1.7 3.5 2.6 3.5 5.7',
  exit: 'M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10'
});
/* onglets du mode : [section, libellé, icône] (barre dessinée par navBuild, js/04-navigation.js) */
const ADM_TABS = [
  ['users', 'Utilisateurs', 'user'],
  ['cat', 'Catalogue', 'book'],
  ['groups', 'Groupes', 'users'],
  ['log', 'Journal', 'clock']
];
// la vue du mode et son bandeau : ajoutés à la page au chargement (index.html n'en sait rien)
$('main').insertAdjacentHTML('afterbegin', '<div id="admb" hidden></div>');
$('main').insertAdjacentHTML('beforeend', '<section id="v-adm" class="view" hidden></section>');
// parties repliables de l'onglet Utilisateurs (mécanisme de js/37-compte.js) ; les comptes refusés repliés au départ
FOLD_SHUT['adm-no'] = 1;
new MutationObserver(() => foldEquip($('#v-adm'))).observe($('#v-adm'), { childList: true, subtree: true });
/* entre dans le mode (ou change d'onglet : S.admSec, S.admSub posés par adminOpen) */
function admEnter() {
  if (!isSuperUser()) return;
  if (S.admSec) ADM.sec = S.admSec;
  if (S.admSub) ADM.cat.sub = S.admSub;
  S.admSub = '';
  if (!S.adm) {
    S.adm = true;
    admAccApply();
    navBuild();
  }
  if (S.view === 'adm') {
    rAdmin();
    navOn();
  } else show('adm');
}
/* quitte le mode : retour sur Plus */
function admQuit() {
  if (S.cmp && cmpGuard(admQuit)) return;
  // les chansons lues pendant le mode sont oubliées (specs 5.11, § 1)
  ADM.libs.clear();
  ADM.src = {};
  ADM.start = null;
  ADM.gname = {};
  ADM.lib = null;
  S.adm = false;
  admAccApply();
  S.moreSec = null;
  navBuild();
  show('more');
}
/* bandeau en haut de chaque onglet ; une chanson ouverte depuis le Catalogue y gagne le retour au Catalogue */
function admBar() {
  const b = $('#admb');
  if (!b) return;
  b.hidden = !S.adm;
  if (!S.adm) return (b.innerHTML = '');
  const pg = S.view === 'adm' && !!S.admPg,
    back = S.view !== 'adm',
    vis = back && !!S.vis,
    lib = !back && !pg && admLibHere() && navigator.onLine,
    lb = lib ? (ADM.lib.list ? 'Listes' : ADM.lib.k === 'u' ? 'Utilisateurs' : 'Groupes') : '';
  b.classList.toggle('sub', back);
  // chanson visitée (specs 5.11, § 3) : retour à sa page, même défilement
  b.innerHTML = `${pg ? `<button class="admbk" data-a="admpgback">${ic('back')}<span>${S.vis ? 'Sa chanson' : 'Chansons ' + esc(visDe(visOwner(ADM.lib)))}</span></button>` : vis ? `<button class="admbk" data-a="visback">${ic('back')}<span>Chansons ${esc(visDe(visOwner(S.vis.L)))}</span></button>` : back ? `<button class="admbk" data-a="admback">${ic('back')}${ADM.cat.sub === 'pub' ? 'À publier' : 'Catalogue'}</button>` : lib ? `<button class="admbk" data-a="admlibback">${ic('back')}${lb}</button>` : ''}<span class="admbt">${ic('lock')}<span>Mode administration</span></span>`;
}
Object.assign(A, {
  admtab: b => {
    if (S.cmp && cmpGuard(() => A.admtab(b))) return;
    if (S.admPg) {
      admPgDrop();
      visEnd();
    }
    const k = b.dataset.k,
      same = S.view === 'adm' && ADM.sec === k;
    ADM.sec = S.admSec = k;
    // toucher l'onglet affiché ramène à sa page principale
    if (same) {
      if (k === 'cat') ADM.cat.sub = 'songs';
      else ADM.lib = null;
    }
    if (S.view !== 'adm') return show('adm');
    rAdmin();
    navOn();
    window.scrollTo(0, 0);
  },
  admquit: () => admQuit(),
  admpgback: () => admPgLeave(),
  admback: () => {
    ADM.sec = S.admSec = 'cat';
    show('adm');
  }
});
// Utilisateurs, Groupes, Journal : en ligne seulement, l'onglet se met à jour quand le réseau change
addEventListener('online', () => S.view === 'adm' && ADM.sec !== 'cat' && rAdmin());
addEventListener('offline', () => S.view === 'adm' && ADM.sec !== 'cat' && rAdmin());

/* ---------- Catalogue (specs 5.5, § 2.2) ----------
   L'interface de la recherche (songPicker, mêmes filtres, barre en haut ou en bas) limitée à l'espace Officiel, sans
   sélecteur d'espace ; sous-onglets Chansons | Propositions (catPropsHTML, js/38-catalogue.js, avec leur nombre).
   Une chanson s'ouvre dans la vue Chanson habituelle (affichage, éditeur, menu des versions : historique en ligne et
   restauration journalisée, contributeurs, provenance), avec le retour au Catalogue dans le bandeau. Les chansons
   officielles sont sur l'appareil : l'onglet marche hors ligne. */
let ADM_P = null;
function admPicker() {
  if (ADM_P) return ADM_P;
  ADM_P = songPicker({
    key: 'admcat',
    root: null,
    mode: 'open',
    inputId: 'admq',
    q: ADM.cat.q,
    placeholder: 'Titre, artiste ou paroles',
    label: 'Chercher dans le catalogue',
    state: ADM.cat.st,
    onQ: q => (ADM.cat.q = q),
    keep: s => spaceOf(s) === 'officiel' && !s._demo,
    onOpen: id => openSong(id),
    empty: () =>
      [...S.songs.values()].some(s => spaceOf(s) === 'officiel' && !s._demo)
        ? ''
        : '<li class="empty" style="display:block;border:0"><p class="b1">Le catalogue est vide sur cet appareil</p><p>Remplis-le depuis la recherche, en mode normal : menu ⋯ › Copier plusieurs chansons… vers Officiel (tes versions perso suivent alors l’officielle).</p></li>'
  });
  return ADM_P;
}
function admSegHTML() {
  const n = propList('officiel').length,
    m = apCount(),
    c = ADM.cat.sub;
  return `<div class="segm" id="admseg"><button class="${c === 'songs' ? 'on' : ''}" data-a="admsub" data-k="songs" aria-pressed="${c === 'songs'}">Chansons</button><button class="${c === 'props' ? 'on' : ''}" data-a="admsub" data-k="props" aria-pressed="${c === 'props'}">Propositions${n ? ` <span class="pbadge">${n}</span>` : ''}</button><button class="${c === 'pub' ? 'on' : ''}" data-a="admsub" data-k="pub" aria-pressed="${c === 'pub'}">À publier${m ? ` <small class="apn">${m}</small>` : ''}</button></div>`;
}
function admCatRender(v) {
  const head = '<div class="top"><h1>Catalogue</h1></div>';
  if (ADM.cat.sub === 'props') {
    // sous-onglets dans un bloc .sbq : il suit la barre de recherche en bas (css/18-filtres.css)
    v.innerHTML = `${head}<div class="sbq admsq">${admSegHTML()}</div><div class="admprops">${navigator.onLine ? '' : '<p class="sm">Hors ligne : la liste est celle de la dernière synchro.</p>'}${catPropsHTML()}</div>`;
    sbMeasure();
    return;
  }
  if (ADM.cat.sub === 'pub') return apRender(v);
  const P = admPicker();
  if (!v.querySelector(':scope > #admspk')) v.innerHTML = `${head}<div id="admspk"></div>`;
  P.o.root = $('#admspk', v);
  P.q = ADM.cat.q;
  P.render();
  // Chansons | Propositions au-dessus du champ, dans le bloc ancré de la barre (en haut ou en bas)
  const m = $('.spbar > .spmode', v);
  if (m) m.innerHTML = admSegHTML();
  sbMeasure();
}
/* propositions reçues ou traitées : pastille et liste à jour en direct (catListRefresh, js/38-catalogue.js) */
function admCatRefresh() {
  if (S.view !== 'adm' || ADM.sec !== 'cat') return;
  if (ADM.cat.sub === 'props') return rAdmin();
  const m = $('#v-adm .spbar > .spmode');
  if (m) m.innerHTML = admSegHTML();
}
A.admsub = b => {
  ADM.cat.sub = ['props', 'pub'].includes(b.dataset.k) ? b.dataset.k : 'songs';
  rAdmin();
  window.scrollTo(0, 0);
};


/* ---------- À publier (5.95) ----------
   Catalogue › À publier : mes versions perso que je pourrais publier dans l'officiel, en sections : pas encore dans
   l'officiel, différentes de la version officielle, identiques (repliée : « Suivre » la fait suivre l'officielle),
   écartées (repliée : « Remettre »). L'interface de la recherche (songPicker clé admpub : tous les filtres, tags avec
   ou sans), un tri à part (prefs.apso). Toucher une chanson l'ouvre (vue Chanson, retour « À publier » dans le
   bandeau) ; Différences ouvre le comparateur (Officiel | Ma version) ; Publier passe par admPubOwn (chanson entière
   ou passages choisis). « Choisir plusieurs » coche des chansons : Publier (les nouvelles entrent entières, les
   différentes remplacent leur officielle, admPubReplace) ou Écarter. Écartée : prefs.apx = { id: updated }, tant
   que la version perso ne change pas. Une version partie d'une officielle modifiée depuis porte un avertissement
   (ownOffMoved). État de chaque chanson gardé en mémoire tant que ni elle ni l'officielle ne changent (AP_C). */
ADM.pub = { q: '', st: { sf: null, open: false }, sel: null, busy: false };
const AP_SORTS = [
  ['recent', 'Modifiées récemment', 'clock'],
  ['title', 'Titre', 'sort'],
  ['artist', 'Artiste', 'user'],
  ['diff', 'Plus de différences', 'merge']
];
const apSo = () => (AP_SORTS.some(x => x[0] === S.prefs.apso) ? S.prefs.apso : 'recent');
const apX = () => (S.prefs.apx && typeof S.prefs.apx === 'object' ? S.prefs.apx : {});
const apOut = s => +apX()[s.id] === (+s.updated || 0);
const AP_C = new Map();
/* { k: 0 nouvelle | 1 différente | 2 identique, n: différences, off, mv: officielle modifiée depuis } */
function apState(s) {
  const fam = s.fam || famOf(s.id),
    off = offOf(fam),
    key = (+s.updated || 0) + '|' + (off ? off.id + ':' + (+off.updated || 0) : '');
  let c = AP_C.get(s.id);
  if (!c || c.key !== key) {
    c = { key, k: 0, n: 0 };
    if (off) {
      c.k = propSame(s, off) ? 2 : 1;
      if (c.k === 1)
        try {
          c.n = diffCount(strip(off), strip(s));
        } catch (e) {
          c.n = 0;
        }
    }
    AP_C.set(s.id, c);
  }
  c.off = off;
  c.mv = c.k === 1 && ownOffMoved(s, off);
  return c;
}
/* section : 0 nouvelle, 1 différente, 2 identique, 3 écartée */
const apSec = s => (apState(s).k < 2 && apOut(s) ? 3 : apState(s).k);
const apKeep = s => !!s && !s._demo && !s._vis && spaceOf(s) === 'me' && /^[\w-]+$/.test(String(s.fam || famOf(s.id)));
const apSongs = () => [...S.songs.values()].filter(apKeep);
/* nombre de chansons à publier (nouvelles et différentes, pas écartées), pour l'onglet */
const apCount = () => (isSuperUser() ? apSongs().filter(s => apSec(s) < 2).length : 0);
function apSrc() {
  const L = apSongs(),
    so = apSo(),
    cmp = (a, b) => SR_COLL(lgTitle(a), lgTitle(b)) || SR_COLL(lgArtist(a), lgArtist(b));
  return L.sort(
    so === 'title'
      ? cmp
      : so === 'artist'
        ? (a, b) => SR_COLL(lgArtist(a), lgArtist(b)) || cmp(a, b)
        : so === 'diff'
          ? (a, b) => apState(b).n - apState(a).n || (+b.updated || 0) - (+a.updated || 0)
          : (a, b) => (+b.updated || 0) - (+a.updated || 0) || cmp(a, b)
  );
}
function apSub(s) {
  const c = apState(s),
    a = esc(lgArtist(s) || 'Artiste inconnu'),
    w = s.updated ? ' · modifiée ' + esc(ago(+s.updated)) : '';
  if (c.k === 1) return `${a} · <b class="apd">${c.n ? plural(c.n, 'différence') : 'infos différentes'}</b>${w}`;
  return a + w;
}
const apTags = s =>
  apState(s).mv ? `<span class="apmv">${ic('clock')}L’officielle a changé depuis ta copie</span>` : '';
function apAfter(s) {
  if (ADM.pub.sel) return '';
  const c = apState(s),
    id = esc(s.id);
  if (apSec(s) === 3)
    return `<button class="btn apb" data-a="apback" data-id="${id}" title="Remettre dans la liste à publier">${ic('refresh')}<span>Remettre</span></button>`;
  if (c.k === 2)
    return `<button class="btn apb" data-a="apfollow" data-id="${id}" title="Ta version perso, identique, suivra l’officielle">${ic('link')}<span>Suivre</span></button>`;
  return `${c.k === 1 ? `<button class="btn apb" data-a="apdiff" data-id="${id}" aria-label="Voir les différences avec l’officielle" title="Différences avec l’officielle">${ic('merge')}<span>Différences</span></button>` : ''}<button class="btn acc apb" data-a="appub" data-id="${id}" aria-label="Publier dans l’officiel" title="${c.k === 1 ? 'Choisir les passages à publier' : 'Publier la chanson entière'}">${ic('share')}<span>Publier</span></button>`;
}
/* barre de la sélection (Choisir plusieurs) : tout cocher, nombre, Publier, Écarter, Terminé */
function apHead(P) {
  const sel = ADM.pub.sel;
  if (!sel) return '';
  for (const id of [...sel]) if (!apKeep(S.songs.get(id)) || apState(S.songs.get(id)).k === 2) sel.delete(id);
  const ok = P.rows.filter(x => apState(x.s).k < 2),
    all = ok.length && ok.every(x => sel.has(x.s.id)),
    n = sel.size,
    dis = n && !ADM.pub.busy ? '' : ' disabled';
  return `<div class="apsel"><div class="row"><button class="linkb" data-a="apall"${ok.length ? '' : ' hidden'}>${all ? 'Tout désélectionner' : 'Tout sélectionner'}</button><span class="sm">${n ? plural(n, 'chanson') + ' cochée' + (n > 1 ? 's' : '') : 'Coche des chansons'}</span><button class="linkb apend" data-a="apselend">Terminé</button></div><div class="row"><button class="btn acc" data-a="apselpub"${dis}>${ic('share')}Publier${n ? ' (' + n + ')' : ''}</button><button class="btn" data-a="apselout"${dis}>${ic('x')}Écarter</button></div></div>`;
}
let AP_P = null;
function apPicker() {
  if (AP_P) return AP_P;
  AP_P = songPicker({
    key: 'admpub',
    root: null,
    mode: 'open',
    inputId: 'apq',
    q: ADM.pub.q,
    placeholder: 'Titre, artiste ou paroles',
    label: 'Chercher dans mes versions perso',
    state: ADM.pub.st,
    onQ: q => (ADM.pub.q = q),
    src: apSrc,
    sort: () => 'none',
    sections: [
      { label: 'Pas encore dans l’officiel' },
      { label: 'Différentes de la version officielle' },
      { label: 'Identiques à la version officielle', fold: true },
      { label: 'Écartées', fold: true }
    ],
    pre: apSec,
    sub: apSub,
    tags: apTags,
    after: apAfter,
    head: apHead,
    sendable: s => apState(s).k < 2,
    onSel: () => {},
    actions: () => {
      const l = AP_SORTS.find(x => x[0] === apSo());
      return `${ADM.pub.sel ? '' : `<button class="lnk apso" data-a="apselon">${ic('check')}Choisir plusieurs</button>`}<button class="lnk apso" data-a="apsort" aria-label="Trier : ${esc(l[1])}">${ic(l[2])}${esc(l[1])}</button>`;
    },
    onOpen: id => openSong(id),
    empty: () =>
      apSongs().length
        ? ''
        : '<li class="empty" style="display:block;border:0"><p class="b1">Aucune version perso</p><p>Les chansons de ton espace Perso apparaissent ici : celles qui ne sont pas dans l’officiel, et celles qui diffèrent de leur version officielle.</p></li>'
  });
  return AP_P;
}
function apRender(v) {
  const P = apPicker();
  P.o.mode = ADM.pub.sel ? 'check' : 'open';
  P.o.sel = ADM.pub.sel || undefined;
  if (!v.querySelector(':scope > #apspk')) v.innerHTML = `<div class="top"><h1>Catalogue</h1></div><div id="apspk" class="apk"></div>`;
  P.o.root = $('#apspk', v);
  P.q = ADM.pub.q;
  P.render();
  const m = $('.spbar > .spmode', v);
  if (m) m.innerHTML = admSegHTML();
  sbMeasure();
}
/* comparateur : l'officielle à gauche, ma version à droite ; publier des passages, tout remplacer, ouvrir ma version */
function apDiff(id) {
  const s = S.songs.get(id),
    c = s && apState(s);
  if (!s || !c.off) return;
  diffModal({
    title: s.title || 'Sans titre',
    a: clone(strip(c.off)),
    b: clone(strip(s)),
    la: 'Officiel',
    lb: 'Ma version',
    backLbl: 'À publier',
    tog: c.mv ? { cur: '', items: [], note: OWN_MOVED } : undefined,
    actions: [
      { label: 'Publier des passages…', cls: 'acc', fn: () => (cmpClose(), apPub(id)) },
      { label: 'Remplacer l’officielle par ma version', fn: () => apReplaceAsk([id], () => cmpClose()) },
      { label: 'Ouvrir ma version', fn: () => (cmpClose(), openSong(id)) }
    ]
  });
}
function apPub(id) {
  const s = S.songs.get(id);
  if (!apKeep(s)) return toast('Cette version perso n’existe plus');
  if (!ownPubOk(s)) return toast('Le catalogue n’est pas encore prêt sur cet appareil');
  admPubOwn(s);
}
/* publier plusieurs chansons d'un coup : les nouvelles entrent entières, les différentes remplacent leur officielle */
function apReplaceAsk(ids, before) {
  const L = ids.map(id => S.songs.get(id)).filter(s => apKeep(s) && apState(s).k < 2);
  if (!L.length) return;
  if (!ownPubOk(L[0])) return toast('Le catalogue n’est pas encore prêt sur cet appareil');
  const nw = L.filter(s => apState(s).k === 0).length,
    rp = L.length - nw,
    mv = L.filter(s => apState(s).mv).length,
    one = L.length === 1 ? '« ' + (L[0].title || 'Sans titre') + ' »' : '';
  const parts = [];
  if (nw) parts.push(one && nw ? `${one} entre dans l’officiel telle quelle` : `${plural(nw, 'chanson')} entre${nw > 1 ? 'nt' : ''} dans l’officiel telle${nw > 1 ? 's' : ''} quelle${nw > 1 ? 's' : ''}`);
  if (rp) parts.push(one ? `ta version de ${one} remplace l’officielle` : `${rp} version${rp > 1 ? 's' : ''} officielle${rp > 1 ? 's' : ''} remplacée${rp > 1 ? 's' : ''} par la tienne (l’ancienne reste dans l’historique)`);
  ask(
    `${L.length > 1 ? `Publier ${plural(L.length, 'chanson')} ? ` : ''}${parts.join(' ; ')}.${mv ? ` ${mv > 1 ? mv + ' officielles ont' : 'L’officielle a'} changé depuis ta copie : ${mv > 1 ? 'leurs' : 'ses'} changements seront remplacés.` : ''} Tes versions perso suivront ensuite l’officielle.`,
    L.length > 1 ? 'Publier ' + L.length : rp ? 'Remplacer' : 'Publier',
    async () => {
      if (before) before();
      await apRun(L);
    },
    !!mv
  );
}
async function apRun(L) {
  ADM.pub.busy = true;
  let n = 0;
  for (const s of L) {
    if (!S.songs.has(s.id)) continue;
    try {
      await admPubReplace(s);
      n++;
    } catch (e) {
      console.warn('publier', e);
    }
  }
  ADM.pub.busy = false;
  if (ADM.pub.sel) ADM.pub.sel.clear();
  if (L.length > 1) toast(`${plural(n, 'chanson')} publiée${n > 1 ? 's' : ''} dans l’officiel`);
  if (S.view === 'adm') rAdmin();
}
function apOutSet(ids, on) {
  const X = { ...apX() };
  for (const id of ids) {
    const s = S.songs.get(id);
    if (!s) continue;
    if (on) X[id] = +s.updated || 0;
    else delete X[id];
  }
  // les versions qui n'existent plus sont oubliées
  for (const id of Object.keys(X)) if (!S.songs.has(id)) delete X[id];
  S.prefs.apx = X;
  savePrefs();
}
Object.assign(A, {
  appub: b => apPub(b.dataset.id),
  apdiff: b => apDiff(b.dataset.id),
  apfollow: async b => {
    const s = S.songs.get(b.dataset.id);
    if (!apKeep(s)) return;
    const t = await dupFollow(s);
    if (!t) return toast('Elle n’est plus identique à l’officielle');
    toast(`« ${s.title || 'Sans titre'} » : ${dupTxt(t)}`);
    rAdmin();
  },
  apback: b => {
    apOutSet([b.dataset.id], false);
    rAdmin();
  },
  apselon: () => {
    ADM.pub.sel = new Set();
    rAdmin();
  },
  apselend: () => {
    ADM.pub.sel = null;
    rAdmin();
  },
  apall: () => {
    const P = AP_P,
      sel = ADM.pub.sel;
    if (!P || !sel) return;
    const ok = P.rows.filter(x => apState(x.s).k < 2);
    if (ok.every(x => sel.has(x.s.id))) ok.forEach(x => sel.delete(x.s.id));
    else ok.forEach(x => sel.add(x.s.id));
    P.update();
  },
  apselpub: () => ADM.pub.sel && apReplaceAsk([...ADM.pub.sel]),
  apselout: () => {
    const sel = ADM.pub.sel;
    if (!sel || !sel.size) return;
    const n = sel.size;
    apOutSet([...sel], true);
    sel.clear();
    toast(`${plural(n, 'chanson')} écartée${n > 1 ? 's' : ''} : elle${n > 1 ? 's' : ''} revien${n > 1 ? 'nent' : 't'} si tu ${n > 1 ? 'les' : 'la'} modifies`);
    rAdmin();
  },
  apsort: () =>
    modal(
      `${mhead('Trier mes versions perso', 'Une recherche tapée trie par pertinence')}${tiles(
        AP_SORTS.map(([k, l, i]) => tile('apsortk', i, l, `data-k="${k}" aria-pressed="${apSo() === k}"`, apSo() === k ? 'on' : ''))
      )}`
    ),
  apsortk: b => {
    S.prefs.apso = b.dataset.k;
    savePrefs();
    closeModal();
    rAdmin();
  }
});
