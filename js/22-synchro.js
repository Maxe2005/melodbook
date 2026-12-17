/* ---------- synchronisation en ligne (Firebase) ----------
   Chacun se connecte avec son compte Google. Deux bibliothèques sont synchronisées :
     - « Mes chansons » : users/{uid}/songs/{id} et users/{uid}/lists/{id}, visibles par soi seul ;
     - « Mélod’IMT »    : groups/melodimt/songs/{id} et …/lists/{id}, partagées par les membres du groupe.
   Le document groups/melodimt vaut { name, admins: [uid], members: [adresses Gmail] } : l'admin ajoute
   les membres par leur adresse. Les règles d'accès sont dans firestore.rules.

   Chaque document de chanson ou de liste : { j: JSON, u: date de modification, d: true si supprimée,
   p: date de la version en ligne remplacée, by: adresse de l'auteur (groupe) }.
   Une suppression laisse une « pierre tombale » (d: true) pour que les autres appareils la suivent.
   Les règles refusent une écriture dont p ne correspond plus à la version en ligne.

   Groupe et perso (4.0, voir js/25-groupe.js) : une chanson locale porte scope
     - 'p' (perso seulement) : un document complet dans « Mes chansons » ;
     - 'g' (groupe seulement) : un document dans Mélod’IMT, rien dans « Mes chansons » ;
     - 'c' (commune) : le document du groupe, plus dans « Mes chansons » un simple renvoi
       { ref: 'g', perso: {fav, shift, fl, opened, voice, ann, gcapo} } au même identifiant (couche personnelle).
   Deux versions = deux chansons liées par twin : une 'p' et une 'g'. Une liste du groupe porte grp: 'melodimt'.
   Le favori, la transposition, la date d'ouverture, ma voix, le capo (vue Guitariste) et les annotations perso ne vont jamais au groupe.
   Une chanson commune suit le groupe toute seule (avance automatique, annoncée).
   Verrou : un admin verrouille une chanson du groupe (champ lk du document), les règles refusent alors
   l'écriture des autres membres. Réglages du compte : users/{uid}/prefs/compte = { j, u }.

   L'app reste d'abord locale (IndexedDB) : Firestore n'est qu'une copie partagée. Pour chaque élément,
   l'app retient la dernière version qu'elle sait identique en ligne (« base », meta › cloud) :
     - seul l'appareil a changé  → on envoie ;
     - seul l'en-ligne a changé  → on reprend (la version de l'appareil va dans l'historique) ;
     - les deux ont changé       → la plus récente gagne, l'autre va dans l'historique des versions
                                   (une modification l'emporte toujours sur une suppression).
   Le SDK Firebase n'est chargé que si la synchro est configurée (js/firebase-config.js) et utilisée. */
const FB_LIBS = [
  ['lib/firebase-app-compat.js', 'sha384-+qAK62g9QN3/svEPVxD7iHwif8nebCQV1sf/iTpd2MAi6+M44jT/dtvLhVKmWuwg'],
  ['lib/firebase-auth-compat.js', 'sha384-K+SxO5bp1Ly6lZn4IFTEJfX5qYj0HF1mKtpUWL7YolF8aUpkBaOIiYnzqd8CGtcT'],
  [
    'lib/firebase-firestore-compat.js',
    'sha384-1D+psA9+eBh0sZb1dZzMtrc8jF+cpBwReO4zJHZjsV8DapiJu8UfYWk9i47mMDeo'
  ]
];
const CLOUD_ON = !!(typeof FIREBASE_CONFIG === 'object' && FIREBASE_CONFIG && FIREBASE_CONFIG.apiKey);
const GROUP = { id: 'melodimt', name: 'Mélod’IMT' };
/* couche personnelle d'une chanson (jamais envoyée au groupe) */
const PERSO = ['fav', 'opened', 'shift', 'fl', 'voice', 'ann', 'gcapo'];
const LIBS = ['me', 'g'];
const scopeOf = x => (x && (x.scope === 'c' || x.scope === 'g') ? x.scope : 'p');
/* bibliothèque d'une liste, ou celle où vit le contenu d'une chanson (et où se font ses fusions) */
const libOf = x => (x && (x.grp === GROUP.id || x.scope === 'g' || x.scope === 'c') ? 'g' : 'me');
/* l'élément fait-il partie de la bibliothèque lb ? Une chanson commune est dans les deux. */
const inLib = (x, lb, k) =>
  k === 'l' ? libOf(x) === lb : lb === 'g' ? scopeOf(x) !== 'p' : scopeOf(x) !== 'g';
/* réglages attachés au compte (ils suivent l'utilisateur sur ses appareils) : vue et voix par défaut */
const ACCT = ['view', 'voice'];
const newRS = () => ({ me: { s: new Map(), l: new Map() }, g: { s: new Map(), l: new Map() } });
const CL = {
  st: 'off', // off | load | sync | ok | offline | err
  init: null,
  auth: null,
  fs: null,
  user: null,
  meta: { uid: '', email: '', on: false, b: { me: { s: {}, l: {} }, g: { s: {}, l: {} } }, acct: null },
  R: newRS(),
  ready: { me: { s: false, l: false }, g: { s: false, l: false } },
  unsub: { me: [], g: [], gdoc: null, acct: null },
  grp: { st: '?', data: null }, // ? | none (pas encore créé) | out (pas membre) | in
  fly: new Set(),
  chain: Promise.resolve(),
  at: 0,
  err: '',
  auto: 0, // fusions automatiques à annoncer
  newcf: 0, // nouveaux conflits à annoncer
  cfl: new Map(), // conflits en attente : lb + id → { lb, id, by, u }
  upd: new Map(), // chansons communes mises à jour par le groupe, à annoncer : id → { by, u }
  gone: 0, // chansons communes supprimées par le groupe, gardées en perso
  lockRev: 0, // modifications refusées (chanson verrouillée)
  t: 0,
  // compteur de la session (P5) : lectures et écritures Firestore, estimées comme Firestore les facture ;
  // open : lectures du démarrage (jusqu'à la première réponse de toutes les écoutes)
  ops: { r: 0, w: 0, open: -1 }
};
/* compte r lectures et w écritures (P5), affichées dans Plus › À propos › Détails techniques */
let clOpsT = 0;
function clCount(r, w) {
  CL.ops.r += r || 0;
  CL.ops.w += w || 0;
  clearTimeout(clOpsT);
  clOpsT = setTimeout(() => {
    const e = $('#clops');
    if (e) e.innerHTML = clOpsHTML();
  }, 300);
}
/* lectures facturées par une réponse du serveur à une écoute : un document par changement reçu, et au
   moins une lecture pour une requête, même vide */
function clCountSnap(snap, first) {
  if (snap.metadata.fromCache) return;
  let n = 0;
  for (const ch of snap.docChanges()) if (ch.type !== 'removed' && !ch.doc.metadata.hasPendingWrites) n++;
  clCount(first ? Math.max(1, n) : n, 0);
}
/* le démarrage est fini quand toutes les écoutes ont répondu : on note ses lectures une fois */
function clOpenDone() {
  if (CL.ops.open >= 0 || !CL.ready.me.s || !CL.ready.me.l || CL.grp.st === '?') return;
  if (CL.grp.st === 'in' && !(CL.ready.g.s && CL.ready.g.l)) return;
  CL.ops.open = CL.ops.r;
}
function clOpsHTML() {
  const o = CL.ops;
  return `<li>Lectures depuis l’ouverture de l’app : <b>${o.r}</b>${o.open >= 0 ? ` (dont ${o.open} au démarrage)` : ''}</li><li>Écritures : <b>${o.w}</b></li>`;
}

function loadScript([src, sri]) {
  return new Promise((res, rej) => {
    const sc = document.createElement('script');
    sc.src = src;
    sc.integrity = sri;
    sc.onload = res;
    sc.onerror = () => {
      sc.remove();
      rej(new Error('script ' + src));
    };
    document.head.appendChild(sc);
  });
}
/* charge le SDK et prépare la connexion (une seule fois) */
function cloudInit() {
  if (!CLOUD_ON) return Promise.resolve(false);
  if (CL.init) return CL.init;
  CL.init = (async () => {
    for (const l of FB_LIBS) await loadScript(l);
    const app = firebase.initializeApp(FIREBASE_CONFIG);
    CL.auth = app.auth();
    CL.fs = app.firestore();
    CL.auth.onAuthStateChanged(u => cloudUser(u));
    return true;
  })().catch(e => {
    console.error(e);
    CL.init = null;
    clState('err', 'chargement impossible (hors ligne ?)');
    return false;
  });
  return CL.init;
}
async function cloudBoot() {
  await grpMigrate();
  grpRelink();
  if (!CLOUD_ON) return;
  try {
    const m = await DB.get('meta', 'cloud');
    if (m && typeof m === 'object') {
      const b = m.b || {},
        cp = x => ({ s: { ...((x && x.s) || {}) }, l: { ...((x && x.l) || {}) } });
      // avant la 3.45, la base ne connaissait que « Mes chansons » : { s, l }
      CL.meta = { uid: '', email: '', on: false, ...m, b: { me: cp(b.me || b), g: cp(b.g) } };
    }
  } catch (e) {}
  if (CL.meta.on) {
    clState('load');
    cloudInit();
  }
}
let clMetaT = 0;
function clSaveMeta() {
  clearTimeout(clMetaT);
  clMetaT = setTimeout(() => saveMeta('cloud', CL.meta), 400);
}
function clState(st, err) {
  CL.st = st;
  CL.err = err || '';
  clRefresh();
}
const clRoot = lb =>
  lb === 'me' ? CL.fs.collection('users').doc(CL.user.uid) : CL.fs.collection('groups').doc(GROUP.id);
const clCol = (lb, k) => clRoot(lb).collection(k === 's' ? 'songs' : 'lists');

/* ---------- connexion ---------- */
function clStop(lb) {
  for (const f of CL.unsub[lb]) f();
  CL.unsub[lb] = [];
  CL.R[lb] = { s: new Map(), l: new Map() };
  CL.ready[lb] = { s: false, l: false };
}
function clListen(lb) {
  clStop(lb);
  for (const k of ['s', 'l']) {
    let got = false;
    CL.unsub[lb].push(
      clCol(lb, k).onSnapshot(
        { includeMetadataChanges: true },
        snap => {
          clCountSnap(snap, !got);
          if (!snap.metadata.fromCache) got = true;
          clSnap(lb, k, snap);
        },
        e => (lb === 'g' && e && e.code === 'permission-denied' ? clGroupDenied(true) : clFail(e))
      )
    );
  }
}
function cloudUser(u) {
  clStop('me');
  clStop('g');
  if (CL.unsub.gdoc) CL.unsub.gdoc();
  CL.unsub.gdoc = null;
  if (CL.unsub.acct) CL.unsub.acct();
  CL.unsub.acct = null;
  CL.grp = { st: '?', data: null };
  CL.user = u || null;
  if (!u) {
    if (CL.meta.on) {
      CL.meta.on = false;
      clSaveMeta();
    }
    clState('off');
    return;
  }
  if (CL.meta.uid !== u.uid) {
    CL.meta.b = { me: { s: {}, l: {} }, g: { s: {}, l: {} } };
    CL.meta.acct = null;
  }
  CL.meta.uid = u.uid;
  CL.meta.email = u.email || '';
  CL.meta.on = true;
  clSaveMeta();
  clState('sync');
  clListen('me');
  clWatchGroup();
  acctListen();
}
/* le document du groupe dit qui en fait partie : on l'écoute pour savoir si on est membre */
function clWatchGroup() {
  if (CL.unsub.gdoc) CL.unsub.gdoc();
  CL.unsub.gdoc = CL.fs
    .collection('groups')
    .doc(GROUP.id)
    .onSnapshot(
      d => {
        if (!d.metadata.fromCache && !d.metadata.hasPendingWrites) clCount(1, 0);
        if (d.metadata.fromCache && !d.exists) return; // pas encore de réponse du serveur
        if (!d.exists) {
          CL.grp = { st: 'none', data: null };
          clStop('g');
        } else {
          clGrpRetry = 0;
          const was = CL.grp.st;
          CL.grp = { st: 'in', data: d.data() || {} };
          if (was !== 'in') clListen('g');
        }
        clOpenDone();
        clRefresh();
      },
      e => (e && e.code === 'permission-denied' ? clGroupDenied() : clFail(e))
    );
}
/* écoute refusée : soit on n'est pas membre, soit le groupe vient d'être créé ou nous a ajoutés pendant
   l'écoute (Firestore coupe alors l'écoute) : une lecture simple tranche, et on réécoute si elle passe */
let clGrpRetry = 0;
function clGroupDenied(songs) {
  if (!songs) CL.unsub.gdoc = null;
  CL.fs
    .collection('groups')
    .doc(GROUP.id)
    .get({ source: 'server' })
    .then(
      () => {
        clCount(1, 0);
        if (++clGrpRetry > 5) return clGroupOut();
        setTimeout(() => (songs ? clListen('g') : clWatchGroup()), 1000 * clGrpRetry);
      },
      () => clGroupOut()
    );
}
function clGroupOut() {
  clOpenDone();
  CL.grp = { st: 'out', data: null };
  clStop('g');
  if (CL.unsub.gdoc) CL.unsub.gdoc();
  CL.unsub.gdoc = null;
  clRefresh();
}
const clIsAdmin = () => CL.grp.st === 'in' && CL.user && (CL.grp.data.admins || []).includes(CL.user.uid);
function clFail(e) {
  console.error(e);
  const c = (e && e.code) || '';
  clState(
    'err',
    c === 'permission-denied'
      ? 'accès refusé par la base (règles Firestore)'
      : c === 'unavailable'
        ? 'serveur injoignable'
        : c || 'erreur inconnue'
  );
}
function clSnap(lb, k, snap) {
  const ids = [];
  for (const ch of snap.docChanges({ includeMetadataChanges: true })) {
    const d = ch.doc;
    if (d.metadata.hasPendingWrites) continue;
    if (ch.type === 'removed') CL.R[lb][k].delete(d.id);
    else {
      const x = d.data() || {};
      CL.R[lb][k].set(d.id, {
        j: typeof x.j === 'string' ? x.j : '',
        u: +x.u || 0,
        d: x.d === true,
        by: typeof x.by === 'string' ? x.by : '',
        ...(x.lk === true ? { lk: true } : {})
      });
    }
    ids.push(d.id);
  }
  if (snap.metadata.fromCache) {
    // pas encore de réponse du serveur : on attend avant de comparer, pour ne rien prendre pour une suppression
    if (!CL.ready[lb][k]) return clState('offline');
  } else {
    CL.at = Date.now();
    if (CL.st === 'offline') CL.st = 'sync';
  }
  if (lb === 'g') clGrpRetry = 0;
  const first = !CL.ready[lb][k];
  CL.ready[lb][k] = true;
  clOpenDone();
  clQueue(lb, k, first ? null : ids);
}

/* ---------- comparaison et fusion ---------- */
/* éléments locaux d'une bibliothèque */
function clLocal(lb, k) {
  const m = new Map();
  for (const x of (k === 's' ? S.songs : S.lists).values()) if (inLib(x, lb, k)) m.set(x.id, x);
  return m;
}
function clQueue(lb, k, ids) {
  CL.chain = CL.chain.then(() => clRec(lb, k, ids)).catch(e => console.error(e));
  return CL.chain;
}
const clAll = () => {
  for (const lb of LIBS) for (const k of ['s', 'l']) if (CL.ready[lb][k]) clQueue(lb, k, null);
  return CL.chain;
};
/* après une modification locale : on compare tout, un peu plus tard (les saisies s'enchaînent) */
function clSoon() {
  if (!CL.user) return;
  clearTimeout(CL.t);
  CL.t = setTimeout(clAll, 1500);
}
function normList(l0) {
  if (!l0 || typeof l0 !== 'object' || typeof l0.id !== 'string' || !/^[\w-]{1,60}$/.test(l0.id)) return null;
  return {
    id: l0.id,
    name: String(l0.name || 'Liste').slice(0, 60),
    songIds: Array.isArray(l0.songIds) ? l0.songIds.filter(x => typeof x === 'string').slice(0, 2000) : [],
    created: +l0.created > 0 ? +l0.created : Date.now(),
    updated: +l0.updated > 0 ? +l0.updated : Date.now(),
    ...(l0.grp === GROUP.id ? { grp: GROUP.id } : {})
  };
}
/* couche personnelle d'une chanson, telle qu'elle part en ligne (clés triées) */
function clPersoOf(x) {
  const o = { fav: !!x.fav, fl: !!x.fl, opened: +x.opened || 0, shift: x.shift || 0 };
  if (x.voice) o.voice = x.voice;
  if (x.gcapo) o.gcapo = x.gcapo;
  if (Array.isArray(x.ann) && x.ann.length) o.ann = x.ann;
  const out = {};
  for (const key of Object.keys(o).sort()) out[key] = o[key];
  return out;
}
/* applique une couche personnelle reçue (contrôlée comme un fichier importé) */
function clPersoApply(x, p) {
  p = p && typeof p === 'object' ? p : {};
  const sh = Math.round(+p.shift),
    gc = Math.round(+p.gcapo),
    v = typeof p.voice === 'string' ? p.voice.slice(0, 40).trim() : '',
    ann = sanAnn(p.ann);
  x.fav = p.fav === true;
  x.shift = Number.isFinite(sh) ? clamp(sh, -11, 11) : 0;
  x.fl = p.fl === true;
  x.opened = +p.opened > 0 ? +p.opened : 0;
  if (v) x.voice = v;
  else delete x.voice;
  if (gc > 0 && gc <= 11) x.gcapo = gc;
  else delete x.gcapo;
  if (ann.length) x.ann = ann;
  else delete x.ann;
}
/* renvoi d'une chanson commune dans « Mes chansons » : { ref: 'g', perso } ; null sinon */
function clRefOf(r) {
  if (!r || r.d || !/^\{"perso":/.test(r.j)) return null;
  try {
    const o = JSON.parse(r.j);
    return o && o.ref === 'g' && o.perso && typeof o.perso === 'object' ? o.perso : null;
  } catch (e) {
    return null;
  }
}
const clRefJSON = j => {
  try {
    const o = JSON.parse(j);
    return o && o.perso ? o.perso : null;
  } catch (e) {
    return null;
  }
};
/* ce qui est envoyé en ligne (sans la date, portée par u). Clés triées : deux contenus identiques donnent
   le même texte, ce qui évite des écritures inutiles.
     - groupe : le contenu, sans la couche personnelle ni scope, twin, lock (grp gardé pour les appareils en 3.46) ;
     - Mes chansons, chanson commune : le renvoi { perso, ref: 'g' } ;
     - Mes chansons, chanson perso : la chanson entière, avec twin. */
function clJSON(lb, k, x) {
  if (lb === 'me' && k === 's' && scopeOf(x) === 'c')
    return JSON.stringify({ perso: clPersoOf(x), ref: 'g' });
  const o = k === 's' ? strip(x) : { ...x },
    out = {};
  delete o.updated;
  if (k === 's') {
    delete o.scope;
    delete o.lock;
    delete o.from;
    delete o.grp;
    if (lb === 'g') {
      for (const f of PERSO) delete o[f];
      delete o.twin;
      o.grp = GROUP.id;
    }
  }
  for (const key of Object.keys(o).sort()) out[key] = o[key];
  return JSON.stringify(out);
}
function clParse(lb, k, id, r) {
  let o;
  try {
    o = JSON.parse(r.j);
  } catch (e) {
    return null;
  }
  const x = k === 's' ? normalizeSong(o) : normList(o);
  if (!x || x.id !== id) return null;
  if (k === 's') {
    x.scope = lb === 'g' ? 'g' : 'p';
    if (lb === 'g') {
      delete x.twin;
      if (r.lk) x.lock = true;
    } else delete x.lock;
  } else if (libOf(x) !== lb) return null;
  x.updated = r.u;
  return x;
}
/* base : contenu de la dernière version connue identique en ligne (point de départ des fusions),
   gardé dans meta sous « cb:lb:k:id » */
const CLB = new Map(),
  clBKey = (lb, k, id) => 'cb:' + lb + ':' + k + ':' + id;
function clBaseSet(lb, k, id, j) {
  const key = clBKey(lb, k, id);
  j = j || null;
  if (CLB.get(key) === j) return;
  CLB.set(key, j);
  (j ? DB.put('meta', j, key) : DB.del('meta', key)).catch(() => {});
}
async function clBaseGet(lb, k, id) {
  const key = clBKey(lb, k, id);
  if (!CLB.has(key)) {
    let j = null;
    try {
      j = (await DB.get('meta', key)) || null;
    } catch (e) {}
    CLB.set(key, j);
  }
  return CLB.get(key);
}
function clBaseObj(lb, k, j) {
  try {
    const o = JSON.parse(j);
    return k === 's' ? normalizeSong(o) : normList(o);
  } catch (e) {
    return null;
  }
}
/* chanson du groupe verrouillée par un admin : les autres membres ne peuvent pas la modifier */
const clLockedFor = r => !!r && !r.d && !!r.lk && !clIsAdmin();
async function clRec(lb, k, ids) {
  if (!CL.user || !CL.ready[lb][k]) return;
  const loc = clLocal(lb, k),
    all = k === 's' ? S.songs : S.lists,
    B = CL.meta.b[lb][k],
    R = CL.R[lb][k];
  if (!ids) ids = new Set([...loc.keys(), ...R.keys(), ...Object.keys(B)]);
  const touched = [];
  for (const id of ids) {
    if (CL.fly.has(lb + k + id)) continue;
    const L = loc.get(id),
      r = R.get(id),
      b = B[id];
    // chanson commune : dans « Mes chansons », seulement sa couche personnelle
    if (lb === 'me' && k === 's' && ((L && L.scope === 'c') || (!L && clRefOf(r)))) {
      if (await clRecRef(id, L, r, b)) touched.push(id);
      continue;
    }
    // même identifiant dans l'autre bibliothèque seulement : on n'y touche jamais
    if (!L && all.has(id)) continue;
    const hadCf = k === 's' && CL.cfl.delete(lb + id);
    if (!r) {
      if (L) clPush(lb, k, id, L);
      else if (b !== undefined) {
        delete B[id];
        clBaseSet(lb, k, id, null);
      }
      continue;
    }
    const ls = L ? +L.updated || 1 : 0,
      rs = r.d ? 0 : r.u;
    if (ls === rs) {
      B[id] = ls;
      clBaseSet(lb, k, id, r.d ? null : r.j);
      continue;
    }
    const lc = b === undefined ? !!L : ls !== b,
      rc = b === undefined ? rs !== 0 : rs !== b;
    if (lb === 'me' && k === 's' && L && !lc && rc && clRefOf(r)) {
      // envoyée au groupe depuis un autre appareil : ma version perso devient commune (le contenu suit le groupe)
      L.scope = 'c';
      delete L.twin;
      clPersoApply(L, clRefOf(r));
      B[id] = r.u;
      clBaseSet(lb, k, id, r.j);
      await DB.put('songs', strip(clone(L)));
      if (CL.ready.g.s) clQueue('g', 's', [id]);
      touched.push(id);
    } else if (lc && L && lb === 'g' && k === 's' && clLockedFor(r)) {
      // modifiée ici alors qu'un admin l'a verrouillée : on reprend la version du groupe
      // (celle de l'appareil reste dans l'historique des versions)
      if (clJSON(lb, k, L) !== r.j) CL.lockRev++;
      if (await clTake(lb, k, id, r, L)) touched.push(id);
    } else if (lc && !rc) clPush(lb, k, id, L);
    else if (!lc && rc) {
      if (await clTake(lb, k, id, r, L)) touched.push(id);
    } else if (!L) {
      // supprimée ici, modifiée ailleurs : la modification l'emporte
      if (await clTake(lb, k, id, r, L)) touched.push(id);
    } else if (rs === 0) {
      // modifiée ici, supprimée ailleurs : la modification l'emporte
      clPush(lb, k, id, L);
    } else if (await clMerge(lb, k, id, r, L, hadCf)) touched.push(id);
  }
  clSaveMeta();
  if (CL.st !== 'err') clState(CL.fly.size ? 'sync' : navigator.onLine ? 'ok' : 'offline');
  if (touched.length) {
    if (k === 's') grpRelink();
    // une chanson du groupe arrivée ou changée peut avoir un renvoi qui l'attend dans « Mes chansons »
    if (lb === 'g' && k === 's' && CL.ready.me.s) clQueue('me', 's', touched);
    clApplied(k, touched);
  }
}
/* chanson commune dans « Mes chansons » (L : la chanson locale si elle est commune ; r : le document en
   ligne ; b : la date de la dernière version connue identique). Rend true si l'appareil a changé. */
async function clRecRef(id, L, r, b) {
  const B = CL.meta.b.me.s,
    X = S.songs.get(id),
    ref = clRefOf(r),
    // le document en ligne n'a pas bougé depuis la dernière synchro (une suppression connue est notée 0)
    known = !!r && b !== undefined && b === (r.d ? 0 : r.u);
  if (!L) {
    // un renvoi en ligne, mais la chanson n'est pas commune ici
    if (!X) {
      // chanson du groupe supprimée ici (on retire le renvoi), ou pas encore reçue (on attend)
      if (known) clPush('me', 's', id, null);
      return false;
    }
    if (scopeOf(X) !== 'g') return false;
    if (known) {
      // retirée de mes chansons sur cet appareil (« pour moi seulement », ou séparée en deux versions) :
      // on retire le renvoi
      clPush('me', 's', id, null);
      return false;
    }
    if (grpTwinOf(X)) return false;
    // ajoutée à mes chansons sur un autre appareil : elle devient commune
    X.scope = 'c';
    delete X.twin;
    clPersoApply(X, ref);
    B[id] = r.u;
    clBaseSet('me', 's', id, r.j);
    await DB.put('songs', strip(clone(X)));
    return true;
  }
  if (!r) {
    clPush('me', 's', id, L);
    return false;
  }
  if (r.d) {
    if (known || b === undefined) {
      clPush('me', 's', id, L);
      return false;
    }
    // retirée de mes chansons sur un autre appareil : elle redevient « groupe seulement »
    L.scope = 'g';
    B[id] = 0;
    clBaseSet('me', 's', id, null);
    await DB.put('songs', strip(clone(L)));
    return true;
  }
  if (!ref) {
    // une chanson perso entière sous cet identifiant
    if (known || b === undefined) {
      // c'était ma version perso, envoyée au groupe depuis : elle devient un renvoi
      clPush('me', 's', id, L);
      return false;
    }
    const g = CL.R.g.s.get(id);
    if (!CL.ready.g.s) return false;
    if (g && !g.d) {
      clPush('me', 's', id, L);
      return false;
    }
    // le groupe l'a supprimée et un autre appareil l'a gardée en perso : on fait de même
    return clTake('me', 's', id, r, L);
  }
  const lj = clJSON('me', 's', L);
  if (lj === r.j) {
    B[id] = r.u;
    clBaseSet('me', 's', id, r.j);
    return false;
  }
  const bj = await clBaseGet('me', 's', id),
    base = bj ? clRefJSON(bj) : null;
  if (known && (!bj || lj !== bj)) {
    clPush('me', 's', id, L);
    return false;
  }
  // changée ailleurs (et peut-être ici) : champ par champ, ce qui a changé ici l'emporte
  const mine = clPersoOf(L),
    out = {};
  for (const f of PERSO) out[f] = base && !jeq(mine[f], base[f]) ? mine[f] : ref[f];
  clPersoApply(L, out);
  B[id] = r.u;
  clBaseSet('me', 's', id, r.j);
  await DB.put('songs', strip(clone(L)));
  if (clJSON('me', 's', L) !== r.j) clPush('me', 's', id, L);
  return true;
}
/* modifiée ici et ailleurs depuis la même base : fusion comme git (js/23-fusion.js).
   Sans chevauchement, la fusion est automatique ; sinon la chanson attend que l'utilisateur choisisse. */
async function clMerge(lb, k, id, r, L, hadCf) {
  const B = CL.meta.b[lb][k],
    theirs = clParse(lb, k, id, r);
  if (!theirs) {
    clPush(lb, k, id, L);
    return false;
  }
  if (clJSON(lb, k, L) === r.j) {
    // même contenu des deux côtés
    B[id] = r.u;
    clBaseSet(lb, k, id, r.j);
    L.updated = r.u;
    if (k === 's' && lb === 'g') clLockSet(L, r);
    await DB.put(k === 's' ? 'songs' : 'lists', k === 's' ? strip(clone(L)) : clone(L));
    return false;
  }
  const bj = await clBaseGet(lb, k, id),
    o = bj ? clBaseObj(lb, k, bj) : null;
  if (k === 'l') {
    const m = mergeLists(o, L, theirs);
    m.updated = Date.now();
    B[id] = r.u;
    clBaseSet(lb, k, id, r.j);
    S.lists.set(id, m);
    await DB.put('lists', clone(m));
    return true;
  }
  const res = mergeSongs(o, L, theirs);
  if (!res.conflicts.length) {
    await clApplyMerge(lb, id, r, L, res.song);
    CL.auto++;
    return true;
  }
  CL.cfl.set(lb + id, { lb, id, by: r.by, u: r.u });
  if (!hadCf) CL.newcf++;
  return !hadCf;
}
/* verrou d'une chanson du groupe, tel qu'il est en ligne (seul un admin le change) */
function clLockSet(x, r) {
  if (r && r.lk) x.lock = true;
  else delete x.lock;
}
/* enregistre le résultat d'une fusion : il part ensuite en ligne comme une modification de l'appareil */
async function clApplyMerge(lb, id, r, L, song) {
  const s = normalizeSong({ ...song, id, scope: L.scope, twin: L.twin });
  if (!s) return;
  clPersoApply(s, clPersoOf(L));
  if (lb === 'g') clLockSet(s, r);
  await addVersion(L);
  CL.meta.b[lb].s[id] = r.u;
  clBaseSet(lb, 's', id, r.j);
  CL.cfl.delete(lb + id);
  s.updated = Date.now();
  S.songs.set(id, s);
  IX.delete(id);
  await DB.put('songs', strip(clone(s)));
}
/* enlève une chanson de l'appareil (suivie d'une suppression faite ailleurs) */
async function clDrop(id) {
  S.songs.delete(id);
  IX.delete(id);
  await DB.del('songs', id);
  S.hist = S.hist.filter(h => h.id !== id);
  saveMeta('history', S.hist);
  if (S.tabs.some(t => t.id === id)) closeTab(id);
}
/* reprend la version en ligne */
async function clTake(lb, k, id, r, L) {
  const B = CL.meta.b[lb][k];
  if (r.d) {
    if (k === 's') {
      if (lb === 'g' && L && L.scope === 'c') {
        // chanson commune supprimée par un membre : je la garde en « perso seulement »
        L.scope = 'p';
        delete L.lock;
        L.updated = Date.now();
        S.songs.set(id, L);
        await DB.put('songs', strip(clone(L)));
        CL.gone++;
      } else await clDrop(id);
      // version groupe d'une chanson à deux versions supprimée : ma version perso reste seule
      if (lb === 'g') await grpUntwin(id);
    } else {
      S.lists.delete(id);
      await DB.del('lists', id);
      if (S.curList === id) S.curList = null;
    }
    B[id] = 0;
    clBaseSet(lb, k, id, null);
    return true;
  }
  const x = clParse(lb, k, id, r);
  if (!x) return false; // document illisible : on l'ignore
  if (k === 's') {
    if (lb === 'g') {
      // commune si elle l'est ici ou si un renvoi l'attend dans « Mes chansons », sinon groupe seulement
      const ref = !L && clRefOf(CL.R.me.s.get(id));
      x.scope = L ? L.scope : ref ? 'c' : 'g';
      if (L && L.twin && x.scope === 'g') x.twin = L.twin;
      // couche personnelle : celle de l'appareil, du renvoi, ou des valeurs neutres pour une nouvelle chanson
      if (L) clPersoApply(x, clPersoOf(L));
      else if (ref) clPersoApply(x, ref);
      else clPersoApply(x, { fl: x.fl0 });
    } else if (L && L.scope === 'c') {
      // ma version perso, gardée après une suppression par le groupe : ce n'est plus une chanson du groupe
      CL.meta.b.g.s[id] = 0;
      clBaseSet('g', 's', id, null);
    }
    if (L) {
      if (clJSON(lb, k, L) !== r.j) {
        await addVersion(L); // la version de l'appareil reste dans l'historique
        // chanson commune mise à jour par un membre : elle suit le groupe (avance automatique), on l'annonce
        if (lb === 'g' && L.scope === 'c' && r.by !== (CL.user.email || '').toLowerCase())
          CL.upd.set(id, { by: r.by, u: r.u });
      }
      if (lb === 'me') x.opened = Math.max(+L.opened || 0, +x.opened || 0);
    }
    S.songs.set(id, x);
    IX.delete(id);
    await DB.put('songs', strip(clone(x)));
  } else {
    S.lists.set(id, x);
    await DB.put('lists', clone(x));
  }
  B[id] = r.u;
  clBaseSet(lb, k, id, r.j);
  return true;
}
/* envoie la version de l'appareil (ou la suppression) */
function clPush(lb, k, id, L) {
  const R = CL.R[lb][k],
    r0 = R.get(id),
    p0 = r0 ? r0.u : 0,
    j = L ? clJSON(lb, k, L) : '',
    ref = lb === 'me' && k === 's' && L && L.scope === 'c',
    // verrou : un admin le pose ou l'enlève ; pour les autres, il ne bouge pas
    lk = lb === 'g' && k === 's' && L ? (clIsAdmin() ? !!L.lock : !!(r0 && r0.lk)) : false;
  // rien de partagé n'a changé (favori ou transposition d'une chanson du groupe) : pas d'écriture
  if (L && r0 && !r0.d && r0.j === j && !!r0.lk === lk) {
    CL.meta.b[lb][k][id] = r0.u;
    clBaseSet(lb, k, id, r0.j);
    if (ref) return;
    L.updated = r0.u;
    if (k === 's') DB.put('songs', strip(clone(L))).catch(() => {});
    else DB.put('lists', clone(L)).catch(() => {});
    return;
  }
  // p : la date de la version en ligne qu'on remplace. Les règles Firestore refusent l'écriture si la
  // version en ligne a changé entre-temps (écriture partie hors ligne, par exemple) : on recompare alors.
  // Un renvoi n'a pas de date de modification propre : on prend l'heure de l'envoi.
  const data = L
    ? { j, u: ref ? Math.max(Date.now(), p0 + 1) : +L.updated || 1, d: false, p: p0 }
    : { j: '', u: Math.max(Date.now(), p0 + 1), d: true, p: p0 };
  data.by = (CL.user.email || '').toLowerCase();
  if (lk) data.lk = true;
  const key = lb + k + id,
    uid = CL.user.uid;
  CL.fly.add(key);
  // historique partagé : chaque version envoyée d'une chanson est gardée en ligne (…/songs/{id}/h/{u})
  if (k === 's' && L && !ref && !(r0 && r0.j === j)) {
    clCount(0, 1);
    clCol(lb, k)
      .doc(id)
      .collection('h')
      .doc(String(data.u))
      .set({ j, u: data.u, by: (CL.user.email || '').toLowerCase() })
      .catch(e => console.warn('historique', e && e.code));
  }
  clCount(0, 1);
  clCol(lb, k)
    .doc(id)
    .set(data)
    .then(
      () => {
        CL.fly.delete(key);
        if (!CL.user || CL.user.uid !== uid) return;
        CL.R[lb][k].set(id, data);
        CL.meta.b[lb][k][id] = data.d ? 0 : data.u;
        clBaseSet(lb, k, id, data.d ? null : data.j);
        CL.at = Date.now();
        clSaveMeta();
        if (!CL.fly.size && CL.st !== 'err') clState('ok');
        // modifiée entre-temps ? on recompare
        const L2 = (k === 's' ? S.songs : S.lists).get(id);
        if (ref ? !L2 || clJSON(lb, k, L2) !== data.j : (L2 ? +L2.updated : 0) !== CL.meta.b[lb][k][id])
          clSoon();
      },
      e => {
        CL.fly.delete(key);
        if (e && e.code === 'permission-denied')
          // refus : soit la version en ligne a changé (on recompare), soit on n'a pas (ou plus) le droit
          setTimeout(() => {
            const r1 = CL.R[lb][k].get(id);
            if ((r1 ? r1.u : 0) !== p0) clSoon();
            else if (lb === 'g') clGroupOut();
            else clFail(e);
          }, 2500);
        else clFail(e);
      }
    );
}
/* met l'écran à jour après des changements venus d'ailleurs */
function clApplied(k, ids) {
  if (CL.newcf) {
    toast(
      CL.newcf > 1
        ? CL.newcf + ' chansons modifiées à deux endroits attendent ton choix : ouvre-les pour fusionner'
        : 'Une chanson modifiée à deux endroits attend ton choix : ouvre-la pour fusionner'
    );
    CL.newcf = 0;
    CL.auto = 0;
  } else if (CL.auto) {
    toast(
      CL.auto > 1
        ? CL.auto + ' chansons modifiées à deux endroits ont été fusionnées'
        : 'Chanson modifiée à deux endroits : modifications fusionnées'
    );
    CL.auto = 0;
  } else grpAnnounce();
  const v = S.view;
  if (['search', 'lists', 'more', 'mset', 'history'].includes(v)) render();
  else if (v === 'list') {
    if (!S.curList || !S.lists.has(S.curList)) show('lists');
    else render();
  } else if (v === 'song' && k === 's' && ids.includes(S.cur)) {
    if (S.songs.has(S.cur)) render();
    else show(S.cur ? 'song' : 'search');
  }
}

/* toute écriture de chanson ou de liste déclenche une comparaison */
{
  const put0 = DB.put.bind(DB),
    del0 = DB.del.bind(DB);
  DB.put = (st, ...a) => {
    if (st === 'songs' || st === 'lists') clSoon();
    else if (st === 'meta' && a[1] === 'prefs') acctSoon();
    return put0(st, ...a);
  };
  DB.del = (st, ...a) => {
    if (st === 'songs' || st === 'lists') clSoon();
    return del0(st, ...a);
  };
}
window.addEventListener('online', () => {
  if (CL.user && CL.st === 'offline') clState('sync');
  clSoon();
});

/* ---------- réglages du compte (users/{uid}/prefs/compte) ----------
   Les réglages de ACCT (vue, voix par défaut) suivent l'utilisateur sur tous ses appareils. Ils restent
   dans S.prefs (sans connexion, ils restent sur l'appareil) ; en ligne, le document vaut { j, u }.
   La base (meta cloud › acct) retient la dernière version identique en ligne, comme pour les chansons :
   ce qui a changé ici l'emporte, champ par champ. */
CL.acctR = null;
function acctJSON() {
  const o = {};
  for (const k of ACCT) if (typeof S.prefs[k] === 'string' && S.prefs[k]) o[k] = S.prefs[k];
  return JSON.stringify(o);
}
const acctParse = j => {
  try {
    const o = JSON.parse(j),
      out = {};
    for (const k of ACCT) if (o && typeof o[k] === 'string' && o[k]) out[k] = o[k].slice(0, 40);
    return out;
  } catch (e) {
    return {};
  }
};
const acctDoc = () => CL.fs.collection('users').doc(CL.user.uid).collection('prefs').doc('compte');
function acctListen() {
  if (CL.unsub.acct) CL.unsub.acct();
  CL.acctR = null;
  CL.unsub.acct = acctDoc().onSnapshot(
    d => {
      if (!d.metadata.fromCache && !d.metadata.hasPendingWrites) clCount(1, 0);
      if (d.metadata.hasPendingWrites || (d.metadata.fromCache && !d.exists)) return;
      const x = d.exists ? d.data() || {} : null;
      CL.acctR = x && typeof x.j === 'string' ? { j: x.j, u: +x.u || 0 } : { j: '', u: 0 };
      acctRec();
    },
    e => console.warn('réglages du compte', e && e.code)
  );
}
let acctT = 0;
function acctSoon() {
  if (!CL.user || !CL.acctR) return;
  clearTimeout(acctT);
  acctT = setTimeout(acctRec, 800);
}
function acctRec() {
  if (!CL.user || !CL.acctR) return;
  const r = CL.acctR,
    lj = acctJSON(),
    b = CL.meta.acct && CL.meta.acct.uid === CL.user.uid ? CL.meta.acct : null;
  if (lj === r.j || (!r.u && lj === '{}')) {
    CL.meta.acct = { uid: CL.user.uid, j: r.j, u: r.u };
    clSaveMeta();
    return;
  }
  if (b && b.u === r.u) return acctPush(lj); // seul l'appareil a changé
  // changé en ligne : champ par champ, ce qui a changé ici depuis la base l'emporte
  const mine = acctParse(lj),
    base = b ? acctParse(b.j) : null,
    their = acctParse(r.j);
  let ch = false;
  for (const k of ACCT) {
    const v = base && mine[k] !== base[k] ? mine[k] : r.u ? their[k] : mine[k];
    if (v !== S.prefs[k]) {
      if (v === undefined) delete S.prefs[k];
      else S.prefs[k] = v;
      ch = true;
    }
  }
  CL.meta.acct = { uid: CL.user.uid, j: r.j, u: r.u };
  clSaveMeta();
  if (ch) {
    saveMeta('prefs', S.prefs);
    if (['song', 'more', 'search', 'list'].includes(S.view)) render();
  }
  if (acctJSON() !== r.j) acctPush(acctJSON());
}
function acctPush(j) {
  const r = CL.acctR,
    u = Math.max(Date.now(), ((r && r.u) || 0) + 1),
    uid = CL.user.uid;
  clCount(0, 1);
  acctDoc()
    .set({ j, u })
    .then(
      () => {
        if (!CL.user || CL.user.uid !== uid) return;
        CL.acctR = { j, u };
        CL.meta.acct = { uid, j, u };
        clSaveMeta();
      },
      e => console.warn('réglages du compte', e && e.code)
    );
}
/* règle un réglage du compte (vue, voix…) : gardé sur l'appareil, et en ligne si l'on est connecté */
function setAcctPref(k, v) {
  if (!ACCT.includes(k)) return;
  if (v) S.prefs[k] = String(v).slice(0, 40);
  else delete S.prefs[k];
  saveMeta('prefs', S.prefs);
}

/* ---------- groupe ---------- */
const inGroup = () => CL.grp.st === 'in';
/* liste du groupe, ou chanson présente dans la bibliothèque du groupe (commune ou groupe seulement) */
const isGrp = x => !!x && libOf(x) === 'g';
/* bandeau de la page chanson quand une fusion attend un choix */
function cfBanner(s) {
  const c = CL.cfl.get(libOf(s) + s.id);
  if (!c) return '';
  const other =
    c.by && c.by !== ((CL.user && CL.user.email) || '').toLowerCase()
      ? 'par ' + c.by
      : 'sur un autre appareil';
  return `<div class="cfban">${ic('merge')}<span>Modifiée ici et ${esc(other)} : des passages se chevauchent.</span><button class="btn acc" data-a="cfopen" data-id="${esc(s.id)}">Fusionner</button></div>`;
}
/* historique partagé d'une chanson (20 dernières versions envoyées), pour la fenêtre Versions */
async function onlineVersions(s) {
  if (!CL.user || !CL.fs || (isGrp(s) && !inGroup())) return null;
  const lb = libOf(s);
  try {
    const q = await clCol(lb, 's').doc(s.id).collection('h').orderBy('u', 'desc').limit(20).get();
    clCount(Math.max(1, q.size), 0);
    return q.docs
      .map(d => d.data() || {})
      .filter(x => typeof x.j === 'string' && +x.u > 0)
      .map(x => ({ j: x.j, u: +x.u, by: typeof x.by === 'string' ? x.by : '' }));
  } catch (e) {
    return null;
  }
}
/* étiquettes (specs 4.0, 5.1) : listes du groupe et chansons « groupe seulement » (jaune), « Perso » pour une
   chanson perso seulement quand le groupe est en jeu, « 2 versions » ; cadenas des chansons verrouillées.
   o.on : grpOn() déjà calculé (listes longues) ; o.no2 : sans « 2 versions » (en-tête à bascule) */
function grpTag(x, o = {}) {
  if (!x) return '';
  let t = '';
  if (x.songIds) t = isGrp(x) ? `<span class="tag grp">${esc(GROUP.name)}</span>` : '';
  else {
    const st = grpState(x);
    if (st === '2') t = o.no2 ? '' : '<span class="tag v2">2 versions</span>';
    else if (st === 'g') t = `<span class="tag grp">${esc(GROUP.name)}</span>`;
    else if (st === 'p' && (o.on ?? grpOn())) t = '<span class="tag ps">Perso</span>';
  }
  return (
    t +
    (x.lock && !x.songIds && libOf(x) === 'g'
      ? `<span class="tag lk" title="Verrouillée par un admin du groupe">${ic('lock')}</span>`
      : '')
  );
}

/* ---------- carte « Synchronisation » de la page Plus ---------- */
function cloudCardHTML() {
  if (!CLOUD_ON) return '';
  const h = '<div class="card2" id="clcard"><h2>Synchronisation</h2>';
  if (!CL.user) {
    if (!CL.auth) cloudInit().then(clRefresh);
    const busy = !CL.auth && CL.st !== 'err';
    return `${h}<p class="sm">Connecte-toi avec ton compte Google pour retrouver tes chansons et tes listes sur tous tes appareils, et pour accéder aux chansons du groupe ${esc(GROUP.name)}. Elles restent aussi sur cet appareil et l’app marche toujours sans réseau.</p>${CL.st === 'err' ? `<p class="err">Problème : ${esc(CL.err)}</p>` : ''}<button class="btn acc" style="margin-top:10px" data-a="clin"${busy ? ' disabled' : ''}>${busy ? 'Chargement…' : 'Se connecter avec Google'}</button></div>`;
  }
  const n = CL.fly.size;
  const line = {
    load: 'Connexion…',
    sync: n ? `Envoi en cours (${plural(n, 'élément')})…` : 'Synchronisation…',
    ok: 'À jour' + (CL.at ? ' · ' + ago(CL.at) : ''),
    offline: 'Hors ligne : tes modifications partiront au retour du réseau',
    err: 'Problème : ' + CL.err
  }[CL.st];
  const cf = [...CL.cfl.values()].map(c => S.songs.get(c.id)).filter(Boolean);
  return `${h}<p class="sm">Connecté avec <b>${esc(CL.user.email || CL.meta.email)}</b></p><p class="sm${CL.st === 'err' ? ' err' : ''}" style="margin-top:4px">${esc(line || '')}</p>${cf.length ? `<p class="sm" style="margin-top:6px"><b>${plural(cf.length, 'chanson')} à fusionner :</b></p><ul class="hl">${cf.map(x => `<li><button class="o" data-a="cfopen" data-id="${esc(x.id)}"><span class="t1">${esc(x.title)}</span><span class="a1">modifiée ici et ailleurs</span></button></li>`).join('')}</ul>` : ''}
  <div class="row" style="margin-top:10px"><button class="btn" data-a="clnow">${ic('refresh')}Synchroniser</button><button class="btn" data-a="clout">Se déconnecter</button></div>
  ${groupHTML()}</div>`;
}
function groupHTML() {
  const g = CL.grp,
    me = esc((CL.user.email || '').toLowerCase()),
    n = [...S.songs.values()].filter(isGrp).length;
  let b = `<h2 style="margin-top:18px">Groupe ${esc(GROUP.name)}</h2>`;
  if (g.st === '?') return b + '<p class="sm">Vérification…</p>';
  if (g.st === 'none')
    return (
      b +
      `<p class="sm">Le groupe n’existe pas encore. Son créateur en devient l’admin et ajoute les membres par leur adresse Gmail.</p><button class="btn" style="margin-top:8px" data-a="gcreate">${ic('plus')}Créer le groupe</button>`
    );
  if (g.st === 'out')
    return (
      b +
      `<p class="sm">Tu n’es pas encore membre. Demande à l’admin du groupe de t’ajouter avec l’adresse <b>${me}</b>.</p>${n ? `<p class="sm" style="margin-top:4px">${plural(n, 'chanson')} du groupe reste${n > 1 ? 'nt' : ''} sur cet appareil, sans synchronisation.</p>` : ''}<button class="btn" style="margin-top:8px" data-a="gcheck">${ic('refresh')}Vérifier à nouveau</button>`
    );
  const d = g.data || {},
    members = Array.isArray(d.members) ? d.members : [];
  b += `<p class="sm">Tu es membre${clIsAdmin() ? ' et admin' : ''} · ${plural(n, 'chanson')} partagée${n > 1 ? 's' : ''}.</p><button class="btn" style="margin-top:8px" data-a="gsend">${ic('share')}Envoyer au groupe</button>`;
  if (!clIsAdmin()) return b;
  return (
    b +
    `<label class="f">Membres</label><ul class="gmem">${members
      .map(
        m =>
          `<li><span>${esc(m)}</span><button class="ib" data-a="gdel" data-m="${esc(m)}" aria-label="Retirer ${esc(m)}">${ic('x')}</button></li>`
      )
      .join(
        ''
      )}${members.length ? '' : '<li class="sm">Aucun membre pour l’instant.</li>'}</ul><div class="row" style="margin-top:8px"><input type="email" id="gnew" placeholder="adresse@gmail.com" autocomplete="off" style="flex:1;min-width:160px"><button class="btn acc" data-a="gadd">${ic('plus')}Ajouter</button></div><p class="sm" style="margin-top:4px">Le membre se connecte ensuite dans l’app avec ce compte Google.</p>`
  );
}
function clRefresh() {
  const c = $('#clcard');
  if (c) c.outerHTML = cloudCardHTML();
}
const EMAIL = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[a-z]{2,}$/i;
async function gSetMembers(list) {
  try {
    clCount(0, 1);
    await CL.fs.collection('groups').doc(GROUP.id).update({ members: list });
    return true;
  } catch (e) {
    toast('Modification refusée' + (e && e.code ? ' (' + e.code + ')' : ''));
    return false;
  }
}
Object.assign(A, {
  clin: async () => {
    if (!CL.auth) {
      await cloudInit();
      clRefresh();
      return;
    }
    const p = new firebase.auth.GoogleAuthProvider();
    p.setCustomParameters({ prompt: 'select_account' });
    try {
      await CL.auth.signInWithPopup(p);
      toast('Connecté : synchronisation en cours');
    } catch (e) {
      const c = (e && e.code) || '';
      if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') return;
      toast(
        {
          'auth/popup-blocked': 'Fenêtre de connexion bloquée : autorise les fenêtres pour cette app',
          'auth/unauthorized-domain': 'Cette adresse n’est pas autorisée dans Firebase (domaines autorisés)',
          'auth/network-request-failed': 'Pas de réseau : réessaie une fois connecté'
        }[c] || 'Connexion impossible' + (c ? ' (' + c + ')' : '')
      );
    }
  },
  clout: () =>
    ask(
      'Se déconnecter ? Tes chansons restent sur cet appareil, mais ne seront plus synchronisées.',
      'Se déconnecter',
      async () => {
        try {
          await CL.auth.signOut();
        } catch (e) {}
        toast('Déconnecté');
      },
      false
    ),
  clnow: () => {
    if (!CL.user) return;
    if (!navigator.onLine) return toast('Pas de réseau : la synchronisation reprendra toute seule');
    if (CL.st === 'err') {
      // repartir de zéro : on relance l'écoute
      cloudUser(CL.user);
      return;
    }
    clState('sync');
    if (CL.grp.st === 'out') clWatchGroup();
    clAll().then(() => toast('Synchronisation faite'));
  },
  gcheck: () => {
    if (!CL.user) return;
    CL.grp = { st: '?', data: null };
    clRefresh();
    clWatchGroup();
  },
  gcreate: () =>
    ask(
      `Créer le groupe ${GROUP.name} ? Tu en seras l’admin : tu ajouteras les membres par leur adresse Gmail.`,
      'Créer',
      async () => {
        try {
          clCount(0, 1);
          await CL.fs
            .collection('groups')
            .doc(GROUP.id)
            .set({ name: GROUP.name, admins: [CL.user.uid], members: [] });
          toast('Groupe créé');
          clWatchGroup();
        } catch (e) {
          toast('Création impossible' + (e && e.code ? ' (' + e.code + ')' : ''));
          A.gcheck();
        }
      },
      false
    ),
  gadd: async () => {
    const inp = $('#gnew'),
      v = inp.value.trim().toLowerCase();
    if (!EMAIL.test(v)) {
      toast('Adresse invalide');
      inp.focus();
      return;
    }
    const cur = (CL.grp.data && CL.grp.data.members) || [];
    if (cur.includes(v)) return toast('Déjà membre');
    if (await gSetMembers([...cur, v])) toast(v + ' ajouté');
  },
  gdel: b => {
    const m = b.dataset.m;
    ask(`Retirer ${m} du groupe ? Il n’aura plus accès aux chansons partagées.`, 'Retirer', async () => {
      const cur = (CL.grp.data && CL.grp.data.members) || [];
      if (await gSetMembers(cur.filter(x => x !== m))) toast(m + ' retiré');
    });
  },
  togrp: async () => {
    const s = cur();
    closeModal();
    if (!inGroup()) return toast(`Connecte-toi et rejoins ${GROUP.name} d’abord (Plus › Compte et groupe)`);
    if (!(await grpShare(s))) return;
    toast(`Envoyée à ${GROUP.name} : les membres la voient maintenant`);
    rSong();
  },
  tome: async () => {
    const s = cur();
    closeModal();
    if (!(await grpAddMine(s))) return;
    toast('Ajoutée à tes chansons : elle suit les modifications du groupe');
    rSong();
  },
  ltogrp: () => {
    const l = S.lists.get(S.curList);
    if (!l || !inGroup() || isGrp(l)) return;
    const mine = l.songIds.filter(
      id => scopeOf(S.songs.get(id)) === 'p' && !grpTwinOf(S.songs.get(id))
    ).length;
    ask(
      `Envoyer la liste « ${l.name} » à ${GROUP.name} ? Elle sera déplacée dans le groupe.` +
        (mine
          ? ` ${plural(mine, 'chanson')} de tes chansons y deviendr${mine > 1 ? 'ont communes' : 'a commune'}, pour que les membres les voient.`
          : ''),
      'Envoyer',
      async () => {
        const g = await grpMoveList(l);
        S.curList = g.id;
        toast(`Liste envoyée à ${GROUP.name}`);
        show('list');
      },
      false
    );
  },
  cfopen: b => {
    const id = (b && b.dataset.id) || S.cur,
      L = S.songs.get(id);
    if (!L) return;
    const lb = libOf(L),
      r = CL.R[lb].s.get(id),
      theirs = r && clParse(lb, 's', id, r);
    if (!theirs) return toast('Version en ligne indisponible : réessaie avec le réseau');
    clBaseGet(lb, 's', id).then(bj =>
      mergeModal({
        title: L.title,
        o: bj ? clBaseObj(lb, 's', bj) : null,
        a: L,
        b: theirs,
        la: 'Ici',
        lb: r.by && r.by !== (CL.user.email || '').toLowerCase() ? r.by.split('@')[0] : 'Autre appareil',
        intro: `Modifiée sur cet appareil et ${r.by && r.by !== (CL.user.email || '').toLowerCase() ? 'par ' + r.by : 'sur un autre appareil'} (${ago(r.u)}).`,
        done: async song => {
          const r2 = CL.R[lb].s.get(id);
          if (!r2 || r2.u !== r.u) return toast('La chanson a encore changé entre-temps : recommence');
          await clApplyMerge(lb, id, r, S.songs.get(id), song);
          toast('Fusion faite');
          render();
        }
      })
    );
  },
  propose: async () => {
    const s = cur(),
      G = grpTwinOf(s);
    closeModal();
    if (!G) return toast('La version du groupe n’est plus là');
    if (grpLocked(G)) return toast('Chanson verrouillée par un admin du groupe');
    let o = null;
    try {
      const j = await DB.get('meta', 'from:' + s.id);
      if (j) o = normalizeSong(JSON.parse(j));
    } catch (e) {}
    const apply = async song => {
      const n = normalizeSong({ ...song, id: G.id, scope: G.scope, twin: G.twin, lock: G.lock });
      clPersoApply(n, clPersoOf(G));
      await addVersion(G);
      await saveSong(n);
      await saveMeta('from:' + s.id, clJSON('g', 's', n));
      toast(`Tes changements sont dans la version de ${GROUP.name}`);
      openSong(G.id);
    };
    const res = mergeSongs(o, G, s);
    if (!res.conflicts.length) {
      if (clJSON('g', 's', res.song) === clJSON('g', 's', G))
        return toast('Rien de nouveau à proposer : la version du groupe contient déjà tes changements');
      return ask(
        `Appliquer tes changements à « ${G.title} » dans ${GROUP.name} ? Les modifications faites entre-temps par le groupe sont gardées.`,
        'Appliquer',
        () => apply(res.song),
        false
      );
    }
    mergeModal({
      title: G.title,
      o,
      a: G,
      b: s,
      la: GROUP.name,
      lb: 'Ta version',
      intro: `Le groupe et toi avez modifié les mêmes passages depuis ta copie.`,
      done: apply
    });
  },
  slib: b => {
    S.lib = b.dataset.l;
    rSearch();
  }
});

/* ---------- Plus › À propos › Détails techniques (P5) ---------- */
function techHTML() {
  if (!CLOUD_ON) return '';
  return `<details class="card2 tech"><summary>Détails techniques</summary><p class="sm">Accès à la base en ligne (Firestore) depuis l’ouverture de l’app, pour suivre son coût. L’offre gratuite permet 50 000 lectures et 20 000 écritures par jour, pour tous les membres ensemble.</p><ul class="sm" id="clops">${clOpsHTML()}</ul></details>`;
}
