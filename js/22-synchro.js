/* ---------- synchronisation en ligne (Firebase) ----------
   Chacun se connecte avec son compte Google. Chaque espace (specs 5.0, § 1 à 3) est une « bibliothèque »
   synchronisée, avec ses chansons et ses listes :
     - « me » (perso)  : users/{uid}/songs/{id} et users/{uid}/lists/{id}, visibles par soi seul ;
     - un groupe (gid) : groups/{gid}/songs/{id} et …/lists/{id}, partagées par les membres du groupe ;
     - « officiel »    : groups/officiel/…, le catalogue (un groupe spécial).
   LIBS = ['me', puis un identifiant par groupe connu, puis 'officiel' pour un compte accepté] (clSetGroups). Tout ce qui
   est indexé par bibliothèque (bases, dates su, index des documents, paquets, meta « cb:lb:… ») l'est par espace.

   Chaque document de chanson ou de liste : { j: JSON, u: date de modification, d: true si supprimée,
   p: date de la version en ligne remplacée, by: adresse de l'auteur, lk?: verrou, su: date du serveur }.
   Une suppression laisse une « pierre tombale » (d: true) pour que les autres appareils la suivent.
   Les règles refusent une écriture dont p ne correspond plus à la version en ligne.

   Dans un espace, une famille a un seul document principal (§ 3.1) :
     - l'originale (id == fam) ou l'adaptation (id = fam__espace) : la chanson entière ; dans « me », la
       couche personnelle va dans son champ perso ;
     - un renvoi (id = fam) : { ref: { s: espace source, id }, perso? }. Dans « me », un renvoi porte la
       couche personnelle d'une famille dont je n'ai pas de version perso (§ 3.2), dès qu'elle n'est pas vide.
   La couche personnelle (S.perso, par famille : favori, transposition, ma voix, capo, vitesse, annotations
   perso) ne va jamais dans un groupe. Verrou : un admin verrouille une chanson d'un groupe (champ lk), les
   règles refusent alors l'écriture des autres membres. Réglages du compte : users/{uid}/prefs/compte = { j, u }.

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
/* super admin (specs 5.0, D1 et D15) : le même uid est écrit en dur dans firestore.rules (isSuper()). Ici, il ne
   sert qu'à l'affichage (Plus › Administration, Détails techniques) : la protection est dans les règles. */
const SUPER_UID = 'GeDNGiXphddxGP0eaERwTyDByKn2';
const isSuperUser = () => !!(CL.user && CL.user.uid === SUPER_UID);
/* couche personnelle d'une chanson (jamais envoyée dans un groupe) */
/* ♯/♭ n'en fait plus partie (K1) : il se calcule sur chaque appareil (autoFl) */
const PERSO = ['fav', 'opened', 'shift', 'voice', 'ann', 'gcapo', 'spd', 'lgv', 'pl', 'tg']; // lgv : langue affichée (js/39-langues.js) ; pl : journal de jeu (js/42-jeu.js) ; tg : tags perso (js/43-tags.js)
/* ce qui en part en ligne : la date d'ouverture reste sur l'appareil (4.05, Q15) */
const PERSO_UP = PERSO.filter(f => f !== 'opened');
/* espaces synchronisés : « me », puis les groupes connus (clSetGroups) */
const LIBS = ['me'];
const lbOk = lb => spOk(lb);
/* espace d'une chanson ou d'une liste (là où vit son contenu, et où se font ses fusions) */
const spaceOf = x => (x && spOk(x.sp) ? x.sp : 'me');
const libOf = spaceOf;
/* ce qui garde la place d'une chanson quand son contenu est remplacé (version restaurée, fusion) */
const spKeep = s => {
  const o = { id: s.id, sp: spaceOf(s) };
  for (const f of ['up', 'from', 'cp', 'ctb']) if (s[f]) o[f] = clone(s[f]);
  if (s.lock) o.lock = true;
  return o;
};
/* l'élément fait-il partie de la bibliothèque lb ? (les renvois sont ajoutés par clLocal) */
const inLib = (x, lb, k) =>
  !x._demo && // chanson d'exemple de la visite guidée : jamais envoyée (js/30-aide.js)
  spaceOf(x) === lb;
/* réglages attachés au compte (ils suivent l'utilisateur sur ses appareils, jamais envoyés dans un groupe) :
   vue et voix par défaut, couleur de surlignage (hl), couleur par type de partie (pc), artistes favoris
   (favArt). Voir « réglages du compte » plus bas. */
const ACCT = ['view', 'voice', 'pastOff', 'hl', 'pc', 'favArt', 'lgPref', 'tgDef', 'tgFam']; // tgDef, tgFam : tags perso (js/43-tags.js)
/* structures indexées par espace : { me: …, gid: … } */
const byLib = f => Object.fromEntries(LIBS.map(lb => [lb, f(lb)]));
const newRS = () => byLib(() => ({ s: new Map(), l: new Map() }));
/* lecture différentielle (P1) : par collection, la plus grande date serveur su vue ([secondes, nanosecondes]),
   et l'index des documents en ligne connus { id: { u, d?, by?, lk?, x?, n } } (x : JSON gardé à part,
   sous « cr:lb:k:id », quand il diffère de la base ; n : longueur du JSON, pour vérifier la relecture) */
const newSU = () => byLib(() => ({ s: null, l: null }));
const newRX = () => byLib(() => ({ s: {}, l: {} }));
const newB = () => byLib(() => ({ s: {}, l: {} }));
const DAY = 86400000;
const CL = {
  st: 'off', // off | load | sync | ok | offline | err
  init: null,
  auth: null,
  fs: null,
  user: null,
  meta: {
    uid: '',
    email: '',
    on: false,
    b: { me: { s: {}, l: {} } },
    acct: null,
    su: newSU(),
    rx: newRX(),
    hAt: {}, // dernière entrée d'historique en ligne écrite par cet appareil : 'lb:id' → date (P2)
    purge: 0, // dernier ménage en ligne (P4)
    pk: { me: 0 } // dernière vérification des paquets de démarrage par cet appareil (P3)
  },
  R: { me: { s: new Map(), l: new Map() } },
  rl: { me: false }, // CL.R relu depuis l'appareil ?
  gen: { me: 0 },
  ready: { me: { s: false, l: false } },
  unsub: { me: [], acct: null },
  // accès au compte (specs 5.0, § 9.1) : ? (pas encore su) | ok (accepté) | wait (demande envoyée) | no (refusé)
  acc: '?',
  accOn: false, // écoutes lancées (compte accepté)
  accU: null, // arrêt de l'écoute de access/{uid}
  disc: null, // arrêt de la découverte des groupes
  discOk: false, // la découverte a répondu (serveur)
  reqN: 0, // demandes d'accès en attente (super admin, pastille « Demandes · N »)
  // groupes connus : gid → { st: ? | out (pas membre, ou groupe absent) | in, data: document du groupe, n: essais }
  grps: new Map(),
  gdoc: new Map(), // gid → arrêt de l'écoute du document du groupe
  fly: new Set(),
  chain: Promise.resolve(),
  at: 0,
  err: '',
  auto: 0, // fusions automatiques à annoncer
  newcf: 0, // nouveaux conflits à annoncer
  cfl: new Map(), // conflits en attente : lb + id → { lb, id, by, u }
  upd: new Map(), // chansons suivies mises à jour par leur espace source, à annoncer : id → { by, u }
  lockRev: 0, // modifications refusées (chanson verrouillée)
  t: 0,
  // compteur de la session (P5) : lectures et écritures Firestore, estimées comme Firestore les facture ;
  // open : lectures du démarrage (jusqu'à la première réponse de toutes les écoutes)
  ops: { r: 0, w: 0, open: -1, by: {}, ob: null }
};
/* compte r lectures et w écritures (P5), affichées dans Plus › À propos › Détails techniques */
let clOpsT = 0;
function clCount(r, w, lb) {
  CL.ops.r += r || 0;
  CL.ops.w += w || 0;
  // lectures par espace (OL1) : chansons, listes, paquets et document du groupe ; le reste sous « autre »
  if (r) CL.ops.by[lb || 'autre'] = (CL.ops.by[lb || 'autre'] || 0) + r;
  clearTimeout(clOpsT);
  clOpsT = setTimeout(() => {
    const e = $('#clops');
    if (e) e.innerHTML = clOpsHTML();
  }, 300);
}
/* lectures facturées par une réponse du serveur à une écoute : un document par changement reçu, et au
   moins une lecture pour une requête, même vide */
function clCountSnap(snap, first, lb) {
  if (snap.metadata.fromCache) return;
  let n = 0;
  for (const ch of snap.docChanges()) if (ch.type !== 'removed' && !ch.doc.metadata.hasPendingWrites) n++;
  clCount(first ? Math.max(1, n) : n, 0, lb);
}
/* le démarrage est fini quand toutes les écoutes ont répondu : on note ses lectures une fois */
function clOpenDone() {
  if (CL.ops.open >= 0 || !clAllReady()) return;
  CL.ops.open = CL.ops.r;
  CL.ops.ob = { ...CL.ops.by };
  stoOpened();
  if (typeof dupCheck === 'function') setTimeout(dupCheck, 2000); // versions perso en double (js/35-copier.js)
}
/* toutes les écoutes ont répondu : « me », et chaque groupe dont on est membre (état connu pour les autres) */
function clAllReady() {
  if (psOn() && (!CL.ready.me || !CL.ready.me.s || !CL.ready.me.l)) return false;
  if (!CL.discOk) return false; // la liste des groupes n'est pas encore connue
  for (const lb of LIBS) {
    if (lb === 'me') continue;
    const g = CL.grps.get(lb);
    if (!g || g.st === '?') return false;
    if (g.st === 'in' && !(CL.ready[lb] && CL.ready[lb].s && CL.ready[lb].l)) return false;
  }
  return true;
}
/* prépare les structures d'un espace (bases, index, écoutes) */
function clEnsure(lb) {
  const M = CL.meta;
  if (!M.b[lb]) M.b[lb] = { s: {}, l: {} };
  if (!M.su[lb]) M.su[lb] = { s: null, l: null };
  if (!M.rx[lb]) M.rx[lb] = { s: {}, l: {} };
  if (!(lb in M.pk)) M.pk[lb] = 0;
  if (!CL.R[lb]) CL.R[lb] = { s: new Map(), l: new Map() };
  if (!(lb in CL.rl)) CL.rl[lb] = false;
  if (!(lb in CL.gen)) CL.gen[lb] = 0;
  if (!CL.ready[lb]) CL.ready[lb] = { s: false, l: false };
  if (!CL.unsub[lb]) CL.unsub[lb] = [];
}
function clOpsHTML() {
  const o = CL.ops;
  // lectures du démarrage par espace (OL1)
  const by = o.ob
    ? Object.entries(o.ob)
        .map(([lb, n]) => `${lb === 'autre' ? 'compte et groupes' : spName(lb)} ${n}`)
        .join(', ')
    : '';
  return `<li>Lectures depuis l’ouverture de l’app : <b>${o.r}</b>${o.open >= 0 ? ` (dont ${o.open} au démarrage${by ? ' : ' + esc(by) : ''})` : ''}</li><li>Écritures : <b>${o.w}</b></li>`;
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
/* ---------- pas de synchro depuis une version périmée (5.96) ----------
   Une version ancienne qui se synchronise peut effacer ce qu'elle ne connaît pas (tags disparus, 5.96). Avant
   de se connecter, et à chaque retour dans l'app ou du réseau, on lit la version publiée (sw.js, sans cache) :
   si elle est plus récente que APPV, rien ne part ni n'arrive (SDK pas chargé, ou réseau Firestore coupé)
   jusqu'au rechargement dans la nouvelle version (js/17-demarrage.js le fait seul). Sans réponse (hors
   ligne, délai de 5 s), on ne bloque pas : la vérification reprend au retour du réseau. */
const verNum = v => String(v || '').split('.').map(x => parseInt(x, 10) || 0);
function verNewer(a, b) {
  const A = verNum(a),
    B = verNum(b);
  for (let i = 0; i < Math.max(A.length, B.length); i++) if ((A[i] || 0) !== (B[i] || 0)) return (A[i] || 0) > (B[i] || 0);
  return false;
}
CL.stale = '';
async function appPublished() {
  if (!/^https?:/.test(location.protocol)) return '';
  try {
    const ac = typeof AbortController === 'function' ? new AbortController() : null,
      t = setTimeout(() => ac && ac.abort(), 5000);
    const r = await fetch('sw.js?v=' + Date.now(), { cache: 'no-store', ...(ac ? { signal: ac.signal } : {}) });
    clearTimeout(t);
    if (!r.ok) return '';
    const m = /melodbook-([0-9.]+)/.exec(await r.text());
    return m ? m[1] : '';
  } catch (e) {
    return '';
  }
}
async function appCheck() {
  if (CL.stale) return true;
  const v = await appPublished();
  if (!v || !verNewer(v, APPV)) return false;
  CL.stale = v;
  if (CL.fs) CL.fs.disableNetwork().catch(() => {});
  // la nouvelle version s'installe en arrière-plan, puis la page se recharge (ou propose Recharger)
  clState('err', `nouvelle version ${v} en cours d’installation : la synchro reprendra dans la nouvelle version`);
  return true;
}
window.addEventListener('online', () => CLOUD_ON && appCheck());
document.addEventListener('visibilitychange', () => document.hidden || !CLOUD_ON || appCheck());
/* charge le SDK et prépare la connexion (une seule fois) */
function cloudInit() {
  if (!CLOUD_ON) return Promise.resolve(false);
  if (CL.init) return CL.init;
  CL.init = (async () => {
    if (await appCheck()) {
      CL.init = null;
      return false;
    }
    for (const l of FB_LIBS) await loadScript(l);
    const app = firebase.initializeApp(FIREBASE_CONFIG);
    CL.auth = app.auth();
    CL.fs = app.firestore();
    CL.auth.onAuthStateChanged(u => cloudUser(u));
    if (linkInUrl()) linkFinish(); // lien de connexion par e-mail (js/37-compte.js)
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
  if (!CLOUD_ON) return;
  try {
    const m = await DB.get('meta', 'cloud');
    if (m && typeof m === 'object') {
      const b = m.b || {},
        su = m.su || {},
        rx = m.rx || {},
        pk = m.pk || {},
        cp = x => ({ s: { ...((x && x.s) || {}) }, l: { ...((x && x.l) || {}) } }),
        ok = w => (Array.isArray(w) && w.length === 2 && w.every(Number.isFinite) ? w : null);
      CL.meta = { ...CL.meta, ...m, b: {}, su: {}, rx: {}, pk: {} };
      // un espace par clé (l'ancien « g » de Mélod'IMT, retiré par la migration 5.0, n'en est pas un)
      for (const lb of Object.keys(b).filter(lbOk)) {
        CL.meta.b[lb] = cp(b[lb]);
        CL.meta.su[lb] = { s: ok(su[lb] && su[lb].s), l: ok(su[lb] && su[lb].l) };
        CL.meta.rx[lb] = cp(rx[lb]);
        CL.meta.pk[lb] = +pk[lb] || 0;
      }
      if (!m.hAt || typeof m.hAt !== 'object') CL.meta.hAt = {};
      delete CL.meta.gids;
      // groupes découverts à la dernière visite (ES2) : synchronisés dès la connexion, avant la découverte
      CL.meta.gl = Array.isArray(m.gl) ? m.gl.filter(g => g !== 'me' && lbOk(g)) : [];
    }
  } catch (e) {}
  for (const lb of LIBS) clEnsure(lb);
  if ((CL.meta.gl && CL.meta.gl.length) || offWanted()) clSetGroups(CL.meta.gl || []);
  await psBoot(); // effacement de la copie en ligne interrompu (js/37-compte.js)
  // stockage mixte (js/32-stockage.js) : espaces lus en ligne relus en entier, bases reprises de la file
  if (DB.mix) await stoBootMeta();
  if (CL.meta.on) {
    clState('load');
    cloudInit();
  } else if (linkInUrl()) cloudInit(); // retour d'un lien de connexion par e-mail (CP1)
}
let clMetaT = 0;
function clSaveMeta() {
  clearTimeout(clMetaT);
  clMetaT = setTimeout(clFlush, 400);
}
/* copie en ligne connue (CL.R) : chaque changement est noté, puis gardé sur l'appareil avec meta › cloud */
const clRDirty = new Set(),
  crKey = (lb, k, id) => 'cr:' + lb + ':' + k + ':' + id;
function clRPut(lb, k, id, r) {
  if (r)
    CL.R[lb][k].set(id, {
      j: typeof r.j === 'string' ? r.j : '',
      u: +r.u || 0,
      d: r.d === true,
      by: typeof r.by === 'string' ? r.by : '',
      ...(r.lk === true ? { lk: true } : {})
    });
  else CL.R[lb][k].delete(id);
  clRDirty.add(lb + '|' + k + '|' + id);
}
/* enregistre meta › cloud, avec l'index des documents en ligne. Le JSON d'un document n'est gardé à part que
   s'il diffère de la base (version reçue mais pas encore reprise, fusion en attente) : sinon la base le donne. */
function clFlush() {
  clearTimeout(clMetaT);
  for (const key of clRDirty) {
    const [lb, k, id] = key.split('|');
    if (!CL.meta.rx[lb] || !CL.R[lb]) continue; // groupe effacé de l'appareil entre-temps (VG1)
    const X = CL.meta.rx[lb][k],
      old = X[id],
      r = CL.R[lb][k].get(id);
    if (!r) {
      if (old && old.x) DB.del('meta', crKey(lb, k, id)).catch(() => {});
      delete X[id];
      continue;
    }
    const o = { u: r.u, n: r.d ? 0 : r.j.length };
    if (r.d) o.d = 1;
    if (r.by) o.by = r.by;
    if (r.lk) o.lk = 1;
    if (!r.d && CL.meta.b[lb][k][id] !== r.u) {
      o.x = 1;
      DB.put('meta', r.j, crKey(lb, k, id)).catch(() => {});
    } else if (old && old.x) DB.del('meta', crKey(lb, k, id)).catch(() => {});
    X[id] = o;
  }
  clRDirty.clear();
  const now = Date.now();
  for (const [key, t] of Object.entries(CL.meta.hAt)) if (!(now - t < 15 * 60000)) delete CL.meta.hAt[key];
  return saveMeta('cloud', DB.mix ? stoCloudOut(CL.meta) : CL.meta);
}
/* relit sur l'appareil la copie en ligne connue d'une bibliothèque. Sans date su (premier passage, ancienne
   version, compte changé) ou si un JSON manque (base perdue), la collection sera relue en entier. */
async function clRLoad(lb) {
  if (CL.rl[lb]) return;
  for (const k of ['s', 'l']) {
    const X = CL.meta.rx[lb][k],
      B = CL.meta.b[lb][k],
      R = new Map(),
      old = Date.now() - 90 * DAY;
    if (!CL.meta.su[lb][k]) {
      CL.R[lb][k] = R;
      continue;
    }
    let ok = true;
    await Promise.all(
      Object.keys(X).map(async id => {
        const o = X[id];
        // pierre tombale de plus de 90 jours : effacée en ligne (P4), on l'oublie aussi ici
        if (o.d && o.u < old) {
          delete X[id];
          if (B[id] === 0) delete B[id];
          return;
        }
        let j = '';
        if (!o.d) {
          try {
            j = o.x ? await DB.get('meta', crKey(lb, k, id)) : await clBaseGet(lb, k, id);
          } catch (e) {
            j = null;
          }
          if (typeof j !== 'string' || j.length !== o.n) ok = false;
        }
        R.set(id, { j: j || '', u: o.u, d: !!o.d, by: o.by || '', ...(o.lk ? { lk: true } : {}) });
      })
    );
    if (ok) CL.R[lb][k] = R;
    else {
      console.warn('copie en ligne incomplète : relecture complète', lb, k);
      CL.meta.su[lb][k] = null;
      CL.R[lb][k] = new Map();
    }
  }
  CL.rl[lb] = true;
}
function clState(st, err) {
  CL.st = st;
  CL.err = err || '';
  // date de la dernière synchro où tout était identique en ligne (bas de la page Plus)
  if (st === 'ok' && CL.user && CL.ready.me && CL.ready.me.s && CL.ready.me.l && !CL.fly.size) {
    CL.meta.at = Date.now();
    clSaveMeta();
  }
  stoState(st);
  clRefresh();
}
const clRoot = lb =>
  lb === 'me' ? CL.fs.collection('users').doc(CL.user.uid) : CL.fs.collection('groups').doc(lb);
const clCol = (lb, k) => clRoot(lb).collection(k === 's' ? 'songs' : 'lists');

/* ---------- connexion ---------- */
/* arrête l'écoute (la copie en ligne connue reste en mémoire et sur l'appareil) */
function clStop(lb) {
  clEnsure(lb);
  CL.gen[lb]++;
  for (const f of CL.unsub[lb]) f();
  CL.unsub[lb] = [];
  CL.ready[lb] = { s: false, l: false };
}
/* écoute une bibliothèque. Lecture différentielle (P1) : seulement les documents écrits depuis la plus grande
   date serveur su déjà vue (>= : le dernier document vu revient, ce qui ne coûte pas plus qu'une requête vide,
   facturée une lecture). Les documents sans su (écrits avant la 4.05) sont couverts par la lecture complète.
   Démarrage complet (pas de date su) : les paquets (P3) donnent la collection d'un coup, puis l'écoute ne
   demande que ce qui a changé depuis eux. */
async function clListen(lb) {
  if (!LIBS.includes(lb) || CL.acc !== 'ok') return;
  if (lb === 'me' && !psOn()) return; // synchro perso désactivée (CP1, js/37-compte.js)
  clStop(lb);
  const gen = CL.gen[lb];
  await clRLoad(lb);
  if (gen !== CL.gen[lb] || !CL.user) return;
  if (!CL.meta.su[lb].s || !CL.meta.su[lb].l) await clPackLoad(lb, gen);
  if (gen !== CL.gen[lb] || !CL.user) return;
  for (const k of ['s', 'l']) {
    let got = false;
    const w = CL.meta.su[lb][k];
    let q = clCol(lb, k);
    if (w) q = q.where('su', '>=', new firebase.firestore.Timestamp(w[0], w[1]));
    CL.unsub[lb].push(
      q.onSnapshot(
        { includeMetadataChanges: true },
        snap => {
          clCountSnap(snap, !got, lb);
          if (!snap.metadata.fromCache) got = true;
          clSnap(lb, k, snap);
        },
        e => (lb !== 'me' && e && e.code === 'permission-denied' ? clGroupDenied(lb, true) : clFail(e))
      )
    );
  }
}
function cloudUser(u) {
  clAccStop();
  if (CL.accU) CL.accU();
  CL.accU = null;
  CL.acc = '?';
  CL.user = u || null;
  if (!!S.navSu !== isSuperUser() && typeof navBuild === 'function') navBuild(); // onglet Admin du super admin (js/04)
  if (!u) {
    if (CL.meta.on) {
      CL.meta.on = false;
      clSaveMeta();
    }
    clState('off');
    stoSignedOut();
    return;
  }
  if (DB.mix) {
    if (CL.meta.uid && CL.meta.uid !== u.uid && STO.pend.size) stoDropPending();
    if (STO.gate) stoGate('load');
  }
  if (CL.meta.uid !== u.uid) {
    // autre compte : on oublie tout ce qu'on savait de l'en-ligne
    stoOcDrop();
    for (const lb of Object.keys(CL.meta.rx))
      for (const k of ['s', 'l'])
        for (const [id, o] of Object.entries(CL.meta.rx[lb][k]))
          if (o.x) DB.del('meta', crKey(lb, k, id)).catch(() => {});
    CL.meta.b = newB();
    CL.meta.acct = null;
    CL.meta.su = newSU();
    CL.meta.rx = newRX();
    CL.meta.hAt = {};
    CL.meta.pk = byLib(() => 0);
    CL.R = newRS();
    CL.rl = byLib(() => false);
    clRDirty.clear();
    CL.meta.at = 0;
    CL.meta.acc = '';
    CL.meta.gl = [];
    CL.meta.dsc = false;
    clSetGroups([]);
  }
  CL.meta.uid = u.uid;
  CL.meta.email = u.email || '';
  CL.meta.on = true;
  clSaveMeta();
  clState('sync');
  // accès (specs 5.0, § 9.1) : le super admin est toujours accepté ; un compte déjà accepté sur cet appareil
  // repart tout de suite (hors ligne compris), l'écoute de access/{uid} confirme ou coupe
  if (isSuperUser() || CL.meta.acc === 'ok') clAccSet('ok');
  if (!isSuperUser()) clAccWatch(u);
}

/* ---------- accès au compte (specs 5.0, § 9.1, D13) ----------
   Un compte connecté ne lit ni n'écrit rien en ligne tant que le super admin ne l'a pas accepté (les règles
   l'exigent partout). À la première connexion, l'app écrit requests/{uid} = { email, name, prov, u } ; le super
   admin répond dans access/{uid} = { ok, email, u } (Plus › Administration). L'app écoute access/{uid} : accepté,
   elle lance la synchro (perso, découverte des groupes, réglages du compte) ; en attente ou refusé, elle reste
   locale, sans rien toucher aux chansons de l'appareil. Un accès retiré se comporte comme une exclusion de tous
   les groupes (ils ne sont plus écoutés, leurs chansons restent sur l'appareil). */
function clAccWatch(u) {
  CL.accU = CL.fs
    .collection('access')
    .doc(u.uid)
    .onSnapshot(
      d => {
        if (!d.metadata.fromCache) clCount(1, 0);
        if (d.metadata.fromCache && (!d.exists || CL.acc === 'ok')) return; // on attend le serveur
        if (!CL.user || CL.user.uid !== u.uid) return;
        const x = d.exists ? d.data() || {} : null;
        if (x && x.ok === true) clAccSet('ok');
        else if (x) clAccSet('no');
        else {
          clAccSet('wait');
          clRequest(u);
        }
      },
      e => console.warn('accès', e && e.code)
    );
}
/* première connexion : la demande d'accès (une seule fois, les règles refusent de la réécrire) */
function clRequest(u) {
  const ref = CL.fs.collection('requests').doc(u.uid);
  ref
    .get()
    .then(d => {
      clCount(1, 0);
      if (d.exists || !CL.user || CL.user.uid !== u.uid) return;
      const pv = (u.providerData && u.providerData[0] && u.providerData[0].providerId) || 'google.com';
      clCount(0, 1);
      return ref
        .set({
          email: (u.email || '').toLowerCase(),
          name: String(u.displayName || '').slice(0, 100),
          prov: String(pv).slice(0, 40),
          u: Date.now()
        })
        .then(() =>
          toast('Ta demande d’accès est envoyée. En attendant, l’app marche normalement sur cet appareil.')
        );
    })
    .catch(e => console.warn('demande d’accès', e && e.code));
}
function clAccSet(st) {
  const was = CL.acc;
  CL.acc = st;
  if (CL.meta.acc !== st) {
    CL.meta.acc = st;
    clSaveMeta();
  }
  if (st === 'ok') clAccStart();
  else {
    if (was === 'ok' || CL.accOn) {
      clAccStop();
      // accès retiré : comme une exclusion de tous les groupes (copie proposée puis ménage, js/36-vie-groupe.js) ;
      // les chansons perso de l'appareil restent
      if (was === 'ok') {
        if (st === 'no') for (const g of grpLibs()) if (!VG.lost.has(g)) vgLose(g, 'acc', VG.nm[g] || spName(g));
        // le catalogue quitte l'appareil ; les renvois perso vers lui deviennent des adaptations (js/38-catalogue.js)
        if (st === 'no' && typeof offPurge === 'function') offPurge();
        CL.meta.gl = [];
        clSetGroups([]);
      }
    }
    CL.discOk = true;
    // mode en ligne seulement : rien à lire en ligne, l'app s'ouvre (vide) et reste locale
    if (DB.online && STO.gate === 'load') {
      clearTimeout(STO.t);
      stoGate('');
      render();
    }
    clState('ok');
  }
  if (was !== st) {
    clRefresh();
    if (typeof rMore === 'function' && (S.view === 'more' || S.view === 'mset')) rMore();
  }
}
/* compte accepté : écoutes de la bibliothèque perso, des groupes et des réglages du compte */
function clAccStart() {
  if (CL.accOn || !CL.user) return;
  CL.accOn = true;
  clState('sync');
  clDiscover();
  for (const lb of LIBS) if (lb !== 'me') clWatchGroup(lb);
  if (!LIBS.includes('officiel')) clSetGroups(grpLibs()); // le catalogue, sans attendre la découverte (CO1)
  psCheck(); // bibliothèque perso et réglages du compte, si la synchro perso est activée (js/37-compte.js)
  if (PS.wipe) setTimeout(psWipeRun, 1500); // effacement de la copie en ligne interrompu
  stoAskCheck();
  if (typeof vgResume === 'function') vgResume(); // suppression de groupe interrompue (js/36-vie-groupe.js)
  if (isSuperUser()) clReqCount();
}
/* arrête toutes les écoutes (la copie en ligne connue reste en mémoire et sur l'appareil) */
function clAccStop() {
  CL.accOn = false;
  for (const lb of Object.keys(CL.unsub)) if (lb !== 'acct') clStop(lb);
  for (const f of CL.gdoc.values()) f();
  CL.gdoc.clear();
  if (CL.unsub.acct) CL.unsub.acct();
  CL.unsub.acct = null;
  if (CL.disc) CL.disc();
  CL.disc = null;
  CL.discOk = false;
  for (const g of CL.grps.values()) g.st = '?';
}
/* journal (specs 5.0, § 10.4) : log/{auto} = { k, g?, fam?, by, n, txt, u }, lu par le super admin seul (Administration
   › Journal). Écrit par l'app pour les opérations sensibles : création et suppression de groupe, changement de rôle,
   exclusion, transfert de propriété, secours du super admin (CO2a) ; publication, acceptation au catalogue et
   restauration s'y ajoutent (CO1, CO2b). Au mieux : une opération faite hors ligne n'est pas journalisée (toutes
   ces opérations se font en ligne). o = { g?, fam?, n?, txt? } ; ne lève jamais d'erreur. */
async function logAdd(k, o = {}) {
  if (!CL.user || !CL.fs || CL.acc !== 'ok' || !navigator.onLine) return false;
  const cut = (v, n) => String(v == null ? '' : v).slice(0, n),
    d = { k: cut(k, 30), by: String(CL.user.email || '').toLowerCase(), u: Date.now() };
  if (o.g) d.g = cut(o.g, 40);
  if (o.fam) d.fam = cut(o.fam, 200);
  if (o.n) d.n = cut(o.n, 100);
  if (o.txt) d.txt = cut(o.txt, 2000);
  try {
    await CL.fs.collection('log').add(d);
    clCount(0, 1);
    return true;
  } catch (e) {
    console.warn('journal', e && e.code);
    return false;
  }
}
/* super admin : demandes d'accès en attente, comptées à l'ouverture de l'app en ligne (pastille) */
function clReqCount() {
  if (!isSuperUser() || !navigator.onLine) return;
  CL.fs
    .collection('requests')
    .limit(100)
    .get()
    .then(q => {
      clCount(Math.max(1, q.size), 0);
      CL.reqN = q.size;
      reqBadge();
    })
    .catch(e => console.warn('demandes', e && e.code));
}
/* pastille « Demandes · N » : onglet Admin (5.67) ; en mode administration, onglet Utilisateurs
   (specs 5.5, § 2.1) */
function reqBadge() {
  const n = isSuperUser() ? CL.reqN : 0,
    b = $(S.adm ? '#nav [data-k=users]' : '#nav .admsw');
  if (b) {
    let x = b.querySelector('.nbadge');
    if (n && !x) {
      b.insertAdjacentHTML('beforeend', '<span class="nbadge"></span>');
      x = b.querySelector('.nbadge');
    }
    if (x && !n) x.remove();
    else if (x) {
      x.textContent = n > 99 ? '99+' : String(n);
      b.setAttribute('aria-label', (S.adm ? 'Utilisateurs' : 'Admin') + ' · Demandes · ' + n);
    }
    if (!n) b.removeAttribute('aria-label');
  }
  if (S.view === 'more') rMore();
}

/* ---------- découverte des groupes (specs 5.0, § 3.3) ----------
   groups where emails array-contains mon adresse : chaque groupe trouvé devient une bibliothèque synchronisée
   (clSetGroups). Un groupe en cours de suppression (del) ou dont je ne fais plus partie n'est plus écouté ; ses
   chansons restent sur l'appareil (le ménage arrive avec VG1). « officiel » n'est pas découvert ici : clSetGroups
   l'ajoute pour tout compte accepté (CO1). */
function clDiscover() {
  if (CL.disc) CL.disc();
  CL.disc = null;
  const me = ((CL.user && CL.user.email) || '').toLowerCase();
  if (!me) {
    CL.discOk = true;
    return;
  }
  CL.disc = CL.fs
    .collection('groups')
    .where('emails', 'array-contains', me)
    .onSnapshot(
      snap => {
        clCountSnap(snap, !CL.discOk);
        if (snap.metadata.fromCache && !CL.discOk) return; // on attend la réponse du serveur
        const ids = [],
          inv = [],
          dels = new Set(),
          names = {},
          old = CL.meta.gl || [];
        for (const d of snap.docs) {
          const x = d.data() || {};
          if (x.del) dels.add(d.id);
          names[d.id] = String(x.name || '').slice(0, 60);
          if (d.id === 'officiel' || !lbOk(d.id) || x.del) continue;
          ids.push(d.id);
          const g = CL.grps.get(d.id);
          if (g && g.st === 'in') g.data = x;
          // invitation (specs 5.0, § 7.4) : un groupe d'un autre propriétaire apparu depuis la dernière découverte
          if (CL.meta.dsc && !old.includes(d.id) && x.owner !== me) inv.push({ g: d.id, name: String(x.name || '').slice(0, 60) });
        }
        if (inv.length && typeof inboxInvites === 'function') inboxInvites(inv); // js/35-propositions.js
        // groupes quittés, exclu, supprimés, revenus (js/36-vie-groupe.js, VG1) : seulement sur une réponse du serveur
        if (!snap.metadata.fromCache && typeof vgDiscovered === 'function')
          vgDiscovered(
            old.filter(g => !ids.includes(g)),
            dels,
            ids.filter(g => !old.includes(g)),
            names
          );
        CL.discOk = true;
        CL.meta.dsc = true; // la première découverte sur cet appareil n'annonce rien
        CL.meta.gl = ids;
        clSaveMeta();
        clSetGroups(ids);
        clOpenDone();
      },
      e => {
        console.warn('découverte des groupes', e && e.code);
        CL.discOk = true;
        clOpenDone();
      }
    );
}
/* groupes connus (specs 5.0 : la découverte des groupes vient de js/25-groupe.js) : chacun devient une
   bibliothèque synchronisée. Un groupe retiré de la liste n'est plus écouté ; ses chansons restent sur
   l'appareil. Le catalogue (specs 5.0, § 10.1, CO1) est ajouté en dernier pour tout compte accepté (avant la
   connexion, d'après l'état gardé sur l'appareil, pour qu'il marche hors ligne). */
const offWanted = () =>
  CLOUD_ON && (CL.user ? CL.acc === 'ok' : !!(CL.meta && CL.meta.on && CL.meta.acc === 'ok'));
/* groupes (sans le catalogue) */
const grpLibs = () => LIBS.filter(g => g !== 'me' && g !== 'officiel');
function clSetGroups(gids) {
  const want = [...new Set((gids || []).filter(g => g !== 'me' && g !== 'officiel' && lbOk(g)))];
  if (offWanted()) want.push('officiel');
  for (const lb of LIBS.slice(1))
    if (!want.includes(lb)) {
      clStop(lb);
      const f = CL.gdoc.get(lb);
      if (f) f();
      CL.gdoc.delete(lb);
      CL.grps.delete(lb);
    }
  LIBS.splice(1, LIBS.length, ...want);
  for (const lb of want) {
    clEnsure(lb);
    if (!CL.grps.has(lb)) {
      CL.grps.set(lb, { st: '?', data: null, n: 0 });
      if (CL.user && CL.accOn) clWatchGroup(lb);
    }
  }
  clRefresh();
}
/* le document du groupe dit qui en fait partie : on l'écoute pour savoir si on est membre */
function clWatchGroup(gid) {
  if (gid === 'officiel') {
    // le catalogue n'a pas de document de membres (§ 3.3) : tout compte accepté le lit
    const g = CL.grps.get(gid),
      was = g && g.st;
    CL.grps.set(gid, { st: 'in', data: { name: 'Officiel', m: {} }, n: 0 });
    if (was !== 'in' || !(CL.unsub[gid] || []).length) clListen(gid);
    return;
  }
  const old = CL.gdoc.get(gid);
  if (old) old();
  if (!CL.grps.has(gid)) CL.grps.set(gid, { st: '?', data: null, n: 0 });
  CL.gdoc.set(
    gid,
    CL.fs
      .collection('groups')
      .doc(gid)
      .onSnapshot(
        d => {
          if (!d.metadata.fromCache && !d.metadata.hasPendingWrites) clCount(1, 0, gid);
          if (d.metadata.fromCache && !d.exists) return; // pas encore de réponse du serveur
          const g = CL.grps.get(gid);
          if (!g) return;
          if (!d.exists) {
            g.st = 'out';
            g.data = null;
            clStop(gid);
          } else {
            g.n = 0;
            const was = g.st;
            g.st = 'in';
            g.data = d.data() || {};
            if (was !== 'in') clListen(gid);
          }
          clOpenDone();
          clRefresh();
        },
        e => (e && e.code === 'permission-denied' ? clGroupDenied(gid) : clFail(e))
      )
  );
}
/* écoute refusée : soit on n'est pas membre, soit le groupe vient d'être créé ou nous a ajoutés pendant
   l'écoute (Firestore coupe alors l'écoute) : une lecture simple tranche, et on réécoute si elle passe */
function clGroupDenied(gid, songs) {
  if (!songs) CL.gdoc.delete(gid);
  const g = CL.grps.get(gid);
  if (!g || !CL.user) return;
  CL.fs
    .collection('groups')
    .doc(gid)
    .get({ source: 'server' })
    .then(
      () => {
        clCount(1, 0);
        if (++g.n > 5) return clGroupOut(gid);
        setTimeout(() => (songs ? clListen(gid) : clWatchGroup(gid)), 1000 * g.n);
      },
      () => clGroupOut(gid)
    );
}
function clGroupOut(gid) {
  const g = CL.grps.get(gid);
  if (g) {
    g.st = 'out';
    g.data = null;
  }
  clStop(gid);
  const f = CL.gdoc.get(gid);
  if (f) f();
  CL.gdoc.delete(gid);
  clOpenDone();
  clRefresh();
}
/* rôle dans un espace (§ 3.3 et 4) : 'a' administrateur, 'e' éditeur, 'r' lecteur, '' aucun.
   « me » : tous les droits. « officiel » : administrateur pour le super admin, lecteur pour les autres.
   Les règles Firestore appliquent les mêmes rôles : l'app ne fait qu'éviter des écritures refusées. */
function spRole(sp) {
  if (!sp || sp === 'me') return 'a';
  if (sp === 'officiel') return CL.user && CL.acc === 'ok' ? (isSuperUser() ? 'a' : 'r') : '';
  const g = CL.grps.get(sp),
    me = ((CL.user && CL.user.email) || '').toLowerCase();
  if (!g || g.st !== 'in' || !me) return '';
  const d = g.data || {};
  if (d.del) return '';
  if (d.owner === me) return 'a';
  const r = d.m && typeof d.m === 'object' ? d.m[me] : '';
  return ['a', 'e', 'r'].includes(r) ? r : '';
}
const clIsAdmin = sp => spRole(sp) === 'a';
/* droit d'écrire dans un espace : ajouter, modifier (Éditeur et Admin) */
const spCanWrite = sp => ['a', 'e'].includes(spRole(sp));
/* nom affiché d'un espace */
const spName = sp =>
  sp === 'me'
    ? 'Perso'
    : sp === 'officiel'
      ? 'Officiel'
      : (CL.grps.get(sp) && CL.grps.get(sp).data && CL.grps.get(sp).data.name) || sp;
/* l'appareil peut-il envoyer cet élément (L absent : une suppression) ? Lecteur : rien ; Éditeur : pas de
   suppression de chanson ; Admin : tout (§ 4) */
function clMayWrite(lb, k, L) {
  if (lb === 'me') return true;
  const r = spRole(lb);
  if (!['a', 'e'].includes(r)) return false;
  return !(k === 's' && !L && r !== 'a');
}
const grpIn = gid => !!CL.grps.get(gid) && CL.grps.get(gid).st === 'in';
function clFail(e) {
  console.error(e);
  const c = (e && e.code) || '';
  clState(
    'err',
    c === 'permission-denied'
      ? S.swNew
        ? 'accès refusé : cette version de l’app (' + APPV + ') n’est plus à jour, recharge-la'
        : 'accès refusé par la base (règles Firestore), version de l’app : ' + APPV
      : c === 'unavailable'
        ? 'serveur injoignable'
        : c || 'erreur inconnue'
  );
}
function clSnap(lb, k, snap) {
  const ids = [];
  if (!snap.metadata.fromCache || CL.ready[lb][k]) {
    // (pas encore de réponse du serveur : on attend avant de comparer, pour ne rien prendre pour une suppression)
    let w = CL.meta.su[lb][k];
    // première réponse du serveur : tous les documents de la requête. Une écoute relancée dans la même session
    // (groupe quitté puis retrouvé) reçoit sinon ses documents dans une réponse du cache, ignorée plus haut, et
    // le serveur n'envoie plus que ce qui a changé depuis.
    const chs = CL.ready[lb][k]
      ? snap.docChanges({ includeMetadataChanges: true })
      : snap.docs.map(doc => ({ type: 'added', doc }));
    for (const ch of chs) {
      const d = ch.doc;
      if (d.metadata.hasPendingWrites) continue;
      if (ch.type === 'removed') {
        clRPut(lb, k, d.id, null);
        ids.push(d.id);
        continue;
      }
      const x = d.data() || {},
        t = x.su;
      if (
        t &&
        typeof t.seconds === 'number' &&
        (!w || t.seconds > w[0] || (t.seconds === w[0] && t.nanoseconds > w[1]))
      )
        w = [t.seconds, t.nanoseconds];
      clRPut(lb, k, d.id, x);
      ids.push(d.id);
    }
    // après une lecture complète sans aucune date su (documents d'avant la 4.05) : [0, 0], la suite sera
    // différentielle (toute écriture pose su)
    if (!snap.metadata.fromCache) {
      const w0 = CL.meta.su[lb][k];
      // première réponse d'une lecture différentielle : ce qui a changé depuis la dernière ouverture (le
      // dernier document déjà vu revient toujours : il ne compte pas)
      if (w0 && !CL.ready[lb][k] && ids.length > 1) pkCount(lb, ids.length - 1);
      CL.meta.su[lb][k] = w || [0, 0];
      // copie compressée d'un espace lu en ligne (js/32-stockage.js) : à réécrire si quelque chose a changé
      if (DB.mix && (!w0 || pkLater(CL.meta.su[lb][k], w0) || chs.some(ch => ch.type === 'removed')))
        STO.oc.dirty.add(lb);
    }
  }
  if (snap.metadata.fromCache) {
    if (!CL.ready[lb][k]) return clState('offline');
  } else {
    CL.at = Date.now();
    if (CL.st === 'offline') CL.st = 'sync';
  }
  if (lb !== 'me' && CL.grps.get(lb)) CL.grps.get(lb).n = 0;
  const first = !CL.ready[lb][k];
  CL.ready[lb][k] = true;
  if (!snap.metadata.fromCache && CL.ready[lb].s && CL.ready[lb].l) stoOcSoon(lb);
  // documents changés reçus depuis la dernière vérification des paquets (specs 5.5, § 6.1 point 3)
  if (!snap.metadata.fromCache && ids.length && !first) pkCount(lb, ids.length);
  clOpenDone();
  if (first) setTimeout(clPurge, 20000);
  if (first && CL.ready[lb].s && CL.ready[lb].l) setTimeout(() => clPackCheck(lb), 30000);
  clQueue(lb, k, first ? null : ids);
}

/* ---------- comparaison et fusion ---------- */
/* éléments locaux d'une bibliothèque : chansons et listes de l'espace, et renvois (clRefs) */
function clLocal(lb, k) {
  const m = new Map();
  for (const x of (k === 's' ? S.songs : S.lists).values()) if (inLib(x, lb, k)) m.set(x.id, x);
  if (k === 's') for (const [id, x] of clRefs(lb)) if (!m.has(id)) m.set(id, x);
  return m;
}
/* l'élément local id de la bibliothèque lb (chanson, liste ou renvoi), ou undefined */
function clItem(lb, k, id) {
  const x = (k === 's' ? S.songs : S.lists).get(id);
  if (x && inLib(x, lb, k)) return x;
  return k === 's' ? clRefs(lb).get(id) : undefined;
}
function clQueue(lb, k, ids) {
  CL.chain = CL.chain.then(() => clRec(lb, k, ids)).catch(e => console.error(e));
  return CL.chain;
}
const clAll = () => {
  for (const lb of LIBS) for (const k of ['s', 'l']) if (CL.ready[lb] && CL.ready[lb][k]) clQueue(lb, k, null);
  return CL.chain;
};
/* après une modification locale : on compare tout, un peu plus tard (les saisies s'enchaînent) */
/* les envois automatiques (favori, transposition, annotation perso…) attendent 3 s sans nouveau changement (P2) */
function clSoon() {
  if (!CL.user) return;
  clearTimeout(CL.t);
  // en ligne seulement : rien n'est gardé sur l'appareil, chaque enregistrement part tout de suite
  CL.t = setTimeout(clAll, DB.online ? 600 : 3000);
}
/* « Enregistrer » dans l'éditeur : envoi tout de suite, suivi par l'indicateur de l'en-tête de la chanson
   (Envoi… / Envoyé ✓ / En attente du réseau) */
let clSndT = 0;
function clSendNow(id) {
  if (!CL.user) return;
  clearTimeout(CL.t);
  CL.snd = { id, st: navigator.onLine ? 'go' : 'wait', t: Date.now() };
  clSndShow();
  clAll().then(() => clSndCheck(id));
  clearTimeout(clSndT);
  clSndT = setTimeout(() => {
    if (CL.snd && CL.snd.id === id && CL.snd.st === 'go') {
      CL.snd.st = 'wait';
      clSndShow();
    }
  }, 5000);
}
const clFlyFor = id => LIBS.some(lb => CL.fly.has(lb + 's' + id) || CL.fly.has(lb + 's' + famOf(id)));
function clSndCheck(id) {
  const x = CL.snd;
  if (!x || x.id !== id || x.st === 'ok' || clFlyFor(id)) return;
  const s = S.songs.get(id);
  if (!navigator.onLine || CL.st === 'offline' || (s && !(CL.ready[libOf(s)] && CL.ready[libOf(s)].s))) {
    x.st = 'wait';
    return clSndShow();
  }
  x.st = 'ok';
  x.t = Date.now();
  clSndShow();
  setTimeout(clSndShow, 4100);
}
const SND = { go: 'Envoi…', ok: 'Envoyé ✓', wait: 'En attente du réseau' };
/* indicateur d'envoi dans l'en-tête de la chanson */
function sndHTML(s) {
  const x = CL.snd,
    on = !!x && !!s && x.id === s.id && !(x.st === 'ok' && Date.now() - x.t > 4000);
  return `<span class="sndst${on ? ' ' + x.st : ''}" id="sndst" role="status"${on ? '' : ' hidden'}>${on ? esc(SND[x.st]) : ''}</span>`;
}
function clSndShow() {
  const e = $('#sndst');
  if (e) e.outerHTML = sndHTML(cur());
}
window.addEventListener('offline', () => {
  if (CL.snd && CL.snd.st === 'go') {
    CL.snd.st = 'wait';
    clSndShow();
  }
});
/* liste (specs 5.0, § 2.5) : sp, l'espace propriétaire ('me' ou un groupe, jamais 'officiel') ; songIds, des
   familles ; lab, { fam: 'Titre — Artiste' } pour afficher une entrée indisponible. grp (4.x) disparaît. */
function normList(l0) {
  if (!l0 || typeof l0 !== 'object' || typeof l0.id !== 'string' || !/^[\w-]{1,60}$/.test(l0.id)) return null;
  const songIds = Array.isArray(l0.songIds)
      ? l0.songIds.filter(x => typeof x === 'string' && /^[\w-]{1,60}$/.test(x)).slice(0, 2000)
      : [],
    lab = {};
  if (l0.lab && typeof l0.lab === 'object')
    for (const f of songIds) if (typeof l0.lab[f] === 'string' && l0.lab[f]) lab[f] = l0.lab[f].slice(0, 250);
  // langue retenue par la liste pour une chanson en deux langues (js/39-langues.js)
  const lgl = {};
  if (l0.lgl && typeof l0.lgl === 'object') for (const f of songIds) if (lgOk(l0.lgl[f])) lgl[f] = l0.lgl[f];
  return {
    id: l0.id,
    name: String(l0.name || 'Liste').slice(0, 60),
    songIds,
    created: +l0.created > 0 ? +l0.created : Date.now(),
    updated: +l0.updated > 0 ? +l0.updated : Date.now(),
    sp: spOk(l0.sp) && l0.sp !== 'officiel' ? l0.sp : 'me',
    lab,
    ...(Object.keys(lgl).length ? { lgl } : {})
  };
}
/* couche personnelle d'une chanson, telle qu'elle part en ligne (clés triées). Sans la date d'ouverture :
   ouvrir une chanson ne coûte plus d'écriture, « Récemment ouvertes » est propre à chaque appareil. */
function clPersoOf(x) {
  const o = { fav: !!x.fav, shift: x.shift || 0 };
  if (x.voice) o.voice = x.voice;
  if (x.gcapo) o.gcapo = x.gcapo;
  if (x.spd) o.spd = x.spd;
  if (x.lgv) o.lgv = x.lgv;
  if (Array.isArray(x.ann) && x.ann.length) o.ann = x.ann;
  const pl = plSan(x.pl);
  if (pl) o.pl = pl;
  const tg = tgSan(x.tg);
  if (tg) o.tg = tg;
  const out = {};
  for (const key of Object.keys(o).sort()) out[key] = o[key];
  return out;
}
/* applique une couche personnelle reçue (contrôlée comme un fichier importé) */
function clPersoApply(x, p) {
  p = p && typeof p === 'object' ? p : {};
  const sh = Math.round(+p.shift),
    gc = Math.round(+p.gcapo),
    sp = Math.round(+p.spd * 4) / 4,
    v = typeof p.voice === 'string' ? p.voice.slice(0, 40).trim() : '',
    ann = sanAnn(p.ann);
  x.fav = p.fav === true;
  x.shift = Number.isFinite(sh) ? clamp(sh, -11, 11) : 0;
  x.fl = autoFl({ ...x, fl: false }); // ♯/♭ : affichage automatique, jamais reçu
  // date d'ouverture : celle de l'appareil (une couche écrite avant la 4.05 peut encore en porter une)
  if (+p.opened > 0) x.opened = Math.max(+x.opened || 0, +p.opened);
  if (v) x.voice = v;
  else delete x.voice;
  if (gc > 0 && gc <= 11) x.gcapo = gc;
  else delete x.gcapo;
  if (sp >= 1 && sp <= 10) x.spd = sp;
  else delete x.spd;
  if (lgOk(p.lgv)) x.lgv = p.lgv;
  else delete x.lgv;
  if (ann.length) x.ann = ann;
  else delete x.ann;
  // journal de jeu : réuni avec celui de la famille quand la couche est gardée (persoTake, persoSet)
  const pl = plSan(p.pl);
  if (pl) x.pl = pl;
  else delete x.pl;
  const tg = tgSan(p.tg); // tags perso (js/43-tags.js)
  if (tg) x.tg = tg;
  else delete x.tg;
}
/* ---------- couche perso par famille (specs 5.0, § 2.4) ----------
   S.perso : famille → { fav, shift, voice, ann, gcapo, spd, opened }. C'est la référence : chaque chanson
   en porte le reflet (mêmes champs, pour le rendu, les filtres et les actions), quelle que soit sa version.
   Toute chanson enregistrée sur l'appareil (DB.put) met la couche de sa famille à jour et la recopie sur les
   autres versions de la famille. Gardée sur l'appareil dans meta › perso. */
const persoOf = fam => S.perso.get(fam) || null;
function persoPick(x) {
  const o = {};
  for (const f of PERSO) if (x[f] !== undefined && x[f] !== null && x[f] !== '') o[f] = clone(x[f]);
  if (!o.fav) delete o.fav;
  if (!o.shift) delete o.shift;
  if (!o.opened) delete o.opened;
  if (Array.isArray(o.ann) && !o.ann.length) delete o.ann;
  if (Array.isArray(o.tg) && !o.tg.length) delete o.tg;
  return o;
}
/* couche vide : rien à envoyer en ligne (la date d'ouverture reste sur l'appareil) */
const persoEmpty = p => !p || PERSO_UP.every(f => p[f] === undefined);
/* recopie la couche de la famille sur une chanson (en mémoire) */
function persoPull(x) {
  const p = x && persoOf(x.fam || famOf(x.id));
  if (!p) return x;
  x.fav = !!p.fav;
  x.shift = p.shift || 0;
  x.opened = p.opened || 0;
  for (const f of ['voice', 'ann', 'gcapo', 'spd', 'lgv', 'pl', 'tg'])
    if (p[f] !== undefined) x[f] = clone(p[f]);
    else delete x[f];
  x.fl = autoFl({ ...x, fl: false });
  return x;
}
let persoT = 0;
const persoSave = () => {
  clearTimeout(persoT);
  persoT = setTimeout(() => saveMeta('perso', Object.fromEntries(S.perso)), 300);
};
/* une chanson vient d'être enregistrée : sa couche devient celle de la famille */
function persoTake(x) {
  if (!x || x._demo || x._vis || typeof x.id !== 'string') return;
  const fam = x.fam || famOf(x.id),
    p = persoPick(x),
    old = S.perso.get(fam) || {};
  // journal de jeu : celui de la chanson réuni avec celui de la famille (rien ne se perd, js/42-jeu.js)
  const pl = plMerge(p.pl, old.pl);
  if (pl) p.pl = pl;
  if (jeq(p, old)) return;
  if (Object.keys(p).length) S.perso.set(fam, p);
  else S.perso.delete(fam);
  persoSave();
  for (const y of S.songs.values())
    if ((y.fam || famOf(y.id)) === fam && (y.id !== x.id || !jeq(plSan(y.pl), pl))) {
      persoPull(y);
      IX.delete(y.id);
    }
}
/* une chanson vient d'être supprimée : la couche part avec la dernière version de la famille */
function persoDrop(id) {
  const fam = famOf(id);
  if (!S.perso.has(fam) || [...S.songs.values()].some(y => (y.fam || famOf(y.id)) === fam)) return;
  S.perso.delete(fam);
  persoSave();
}
/* au démarrage : meta › perso, complétée par les chansons (une famille sans couche gardée prend celle de
   sa version perso, sinon d'une autre), puis recopiée sur toutes les versions */
function persoBoot(saved) {
  S.perso = new Map();
  if (saved && typeof saved === 'object')
    for (const [fam, p] of Object.entries(saved)) if (p && typeof p === 'object') S.perso.set(fam, p);
  const seen = new Set(S.perso.keys()),
    songs = [...S.songs.values()].sort((a, b) => (a.sp === 'me' ? 0 : 1) - (b.sp === 'me' ? 0 : 1));
  for (const x of songs) {
    const fam = x.fam || famOf(x.id);
    if (seen.has(fam)) continue;
    seen.add(fam);
    const p = persoPick(x);
    if (Object.keys(p).length) S.perso.set(fam, p);
  }
  for (const x of S.songs.values()) persoPull(x);
}

/* ---------- renvois ----------
   Un renvoi dit « cet espace contient la famille, telle que la montre sa source » : { ref: { s, id } } au
   même identifiant que la famille, sans contenu (§ 2.3). Élément local d'un renvoi :
     { id: fam, fam, sp: espace, _ref: { s, id }, updated }.
   S.refs (espace/famille → { sp, fam, ref, u }) garde les renvois reçus, sur l'appareil dans meta › refs.
   Dans « me », un renvoi porte aussi la couche perso d'une famille dont je n'ai pas de version perso,
   dès qu'elle n'est pas vide (§ 3.2) : il existe tant que la couche n'est pas vide. */
const refKey = (sp, fam) => sp + '/' + fam;
let refsT = 0;
function refsSave() {
  clearTimeout(refsT);
  refsT = setTimeout(() => saveMeta('refs', [...S.refs.values()]), 300);
}
function refsBoot(saved) {
  S.refs = new Map();
  for (const r of Array.isArray(saved) ? saved : []) {
    const ref = r && spRefOk(r.ref);
    // seul Perso suit des chansons (5.24) : les renvois de groupe gardés avant sont oubliés
    if (!ref || r.sp !== 'me' || !idOk(r.fam) || r.fam.includes('__')) continue;
    S.refs.set(refKey(r.sp, r.fam), { sp: r.sp, fam: r.fam, ref, u: +r.u || 0, ...(r.f ? { f: 1 } : {}) });
  }
}
/* version locale qui porte le contenu de la famille hors de « me » (celle que montre un renvoi perso) */
function refTarget(fam) {
  let best = null;
  for (const y of S.songs.values())
    if (y.sp !== 'me' && !y._demo && (y.fam || famOf(y.id)) === fam && (!best || y.id === fam)) best = y;
  return best ? { s: best.sp, id: best.id } : null;
}
/* renvois locaux de la bibliothèque lb : Map(fam → élément) */
function clRefs(lb) {
  const m = new Map();
  if (lb === 'me') {
    const mine = new Set(),
      fams = new Set();
    for (const y of S.songs.values()) if (y.sp === 'me') mine.add(y.fam || famOf(y.id));
    // la couche perso non vide porte un renvoi ; un renvoi voulu (« suivre », « revenir », « déplacer ») existe seul (f)
    for (const [fam, p] of S.perso) if (!persoEmpty(p)) fams.add(fam);
    for (const r of S.refs.values()) if (r.sp === 'me' && r.f) fams.add(r.fam);
    for (const fam of fams) {
      if (mine.has(fam)) continue;
      const kept = S.refs.get(refKey('me', fam)),
        pick = kept && kept.f && S.songs.has(kept.ref.id) ? kept.ref : null,
        ref = pick || refTarget(fam) || (kept && kept.ref);
      if (ref) m.set(fam, { id: fam, fam, sp: 'me', _ref: ref, updated: (kept && kept.u) || 0 });
    }
    return m;
  }
  // un groupe ne suit plus de chanson (5.24) : aucun renvoi local
  return m;
}
/* document en ligne d'un renvoi → { ref, perso? } ; old : renvoi de la 4.x ({ ref: 'g' }) ; null sinon */
function clRefOf(r) {
  if (!r || r.d || !/^\{"(perso|ref)":/.test(r.j)) return null;
  try {
    const o = JSON.parse(r.j);
    if (o && o.ref === 'g') return { old: true };
    const ref = o && spRefOk(o.ref);
    return ref ? { ref, perso: o.perso && typeof o.perso === 'object' ? o.perso : null } : null;
  } catch (e) {
    return null;
  }
}
/* deux renvois disent-ils la même chose (même source, même couche perso) ? */
function clRefSame(a, b) {
  if (a === b) return true;
  const x = clRefOf({ j: a }),
    y = clRefOf({ j: b });
  return (
    !!x &&
    !!y &&
    !x.old &&
    !y.old &&
    jeq(x.ref, y.ref) &&
    PERSO_UP.every(f => jeq((x.perso || {})[f], (y.perso || {})[f]))
  );
}
/* contenu d'une chanson, sans la couche personnelle : l'historique en ligne ne garde que ses changements */
function clBody(j) {
  try {
    const o = JSON.parse(j);
    for (const f of PERSO) delete o[f];
    delete o.perso;
    delete o.twin;
    return JSON.stringify(o);
  } catch (e) {
    return j;
  }
}
const clSorted = o => {
  const out = {};
  for (const key of Object.keys(o).sort()) out[key] = o[key];
  return out;
};
/* ce qui est envoyé en ligne (sans la date, portée par u). Clés triées : deux contenus identiques donnent
   le même texte, ce qui évite des écritures inutiles.
     - renvoi : { perso?, ref } (la couche perso seulement dans « me ») ;
     - chanson d'un groupe : le contenu, sans la couche personnelle, ni sp (l'espace est le chemin), ni lock ;
     - chanson perso : le contenu, avec la couche personnelle dans perso. */
function clJSON(lb, k, x) {
  if (k === 's' && x._ref) {
    const o = { ref: clSorted({ id: x._ref.id, s: x._ref.s }) };
    if (lb === 'me') o.perso = clPersoOf(persoOf(x.fam) || {});
    return JSON.stringify(clSorted(o));
  }
  const o = k === 's' ? strip(x) : { ...x };
  delete o.updated;
  delete o.sp;
  if (k === 's') {
    delete o.lock;
    delete o.opened;
    for (const f of PERSO) delete o[f];
    if (lb === 'me') o.perso = clPersoOf(x);
  }
  return JSON.stringify(clSorted(o));
}
function clParse(lb, k, id, r) {
  let o;
  try {
    o = JSON.parse(r.j);
  } catch (e) {
    return null;
  }
  if (k === 's' && o && (o.ref === 'g' || (o.ref && typeof o.ref === 'object'))) return null; // un renvoi
  const x = k === 's' ? normalizeSong({ ...o, sp: lb }) : normList({ ...o, sp: lb });
  if (!x || x.id !== id || x.sp !== lb) return null;
  if (k === 's') {
    if (lb === 'me') {
      // couche perso : champ perso (5.0), ou les champs à la racine (chanson perso de la 4.x, lus par normalizeSong)
      if (o.perso && typeof o.perso === 'object') clPersoApply(x, o.perso);
      delete x.lock;
    } else {
      // hors de « me » : la couche de la famille, telle qu'elle est sur l'appareil
      clPersoApply(x, clPersoOf(persoOf(x.fam) || {}));
      if (r.lk) x.lock = true;
      else delete x.lock;
    }
    const p = persoOf(x.fam);
    if (p && +p.opened > 0) x.opened = Math.max(+x.opened || 0, +p.opened);
  }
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
/* chanson d'un groupe verrouillée par un admin : les autres membres ne peuvent pas la modifier */
const clLockedFor = (lb, r) => lb !== 'me' && !!r && !r.d && !!r.lk && !clIsAdmin(lb);
async function clRec(lb, k, ids) {
  if (!CL.user || !CL.ready[lb] || !CL.ready[lb][k]) return;
  const loc = clLocal(lb, k),
    all = k === 's' ? S.songs : S.lists,
    B = CL.meta.b[lb][k],
    R = CL.R[lb][k];
  if (!ids) ids = new Set([...loc.keys(), ...R.keys(), ...Object.keys(B)]);
  const touched = [];
  for (const id of ids) {
    clRDirty.add(lb + '|' + k + '|' + id);
    if (CL.fly.has(lb + k + id)) continue;
    const L = loc.get(id),
      r = R.get(id),
      b = B[id],
      ref = k === 's' ? clRefOf(r) : null;
    if (k === 's' && ref && ref.old) {
      // renvoi de la 4.x (chanson commune de Mélod'IMT) : la chanson est devenue perso (migration 5.0), le
      // document complet le remplace. Sans la chanson ici, on n'y touche pas : l'appareil qui l'a encore
      // l'enverra en passant à la 5.0 (le supprimer ici la ferait disparaître là-bas).
      if (L && !L._ref) clPush(lb, k, id, L);
      continue;
    }
    // renvoi de groupe en ligne (avant la 5.24) : ignoré, jamais supprimé (un Lecteur ne le pourrait pas)
    if (k === 's' && lb !== 'me' && !L && ref) continue;
    // renvoi : ici, en ligne, ou les deux
    if (k === 's' && ((L && L._ref) || (!L && ref))) {
      if (await clRecRef(lb, id, L, r, b)) touched.push(id);
      continue;
    }
    // même identifiant dans une autre bibliothèque seulement : on n'y touche jamais
    if (!L && all.has(id)) continue;
    const hadCf = k === 's' && CL.cfl.delete(lb + id);
    if (!r) {
      if (L && clMayWrite(lb, k, L)) clPush(lb, k, id, L);
      else if (b !== undefined) {
        delete B[id];
        clBaseSet(lb, k, id, null);
      }
      continue;
    }
    const ls = L ? +L.updated || 1 : 0,
      rs = r.d ? 0 : r.u;
    if (ls === rs && k === 's' && lb === 'me' && L && !r.d && plAhead(L, r.j)) {
      // même version, mais des parties jouées ici manquent en ligne (journal de jeu, js/42-jeu.js) : on renvoie
      L.updated = Math.max(Date.now(), rs + 1);
      await DB.put('songs', strip(clone(L)));
      clPush(lb, k, id, L);
      continue;
    }
    if (ls === rs) {
      B[id] = ls;
      clBaseSet(lb, k, id, r.d ? null : r.j);
      continue;
    }
    const lc = b === undefined ? !!L : ls !== b,
      rc = b === undefined ? rs !== 0 : rs !== b;
    if (lc && lb !== 'me' && !clMayWrite(lb, k, L) && !(L && L._ref)) {
      // modifiée (ou supprimée) ici sans en avoir le droit (Lecteur, ou Éditeur qui supprime) : on reprend la
      // version du groupe ; celle de l'appareil reste dans l'historique des versions
      if (!L || clJSON(lb, k, L) !== r.j) CL.roleRev = (CL.roleRev || 0) + 1;
      if (await clTake(lb, k, id, r, L)) touched.push(id);
    } else if (lc && L && k === 's' && clLockedFor(lb, r)) {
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
  stoRecheckAll(k);
  if (CL.st !== 'err') clState(CL.fly.size ? 'sync' : navigator.onLine ? 'ok' : 'offline');
  if (touched.length) {
    // une chanson d'un groupe arrivée ou changée change peut-être le renvoi perso de sa famille
    if (lb !== 'me' && k === 's' && CL.ready.me.s) clQueue('me', 's', [...new Set(touched.map(famOf))]);
    clApplied(k, touched);
  }
}
/* renvoi dans la bibliothèque lb (L : l'élément local, s'il y en a un ; r : le document en ligne ; b : la
   date de la dernière version connue identique). Rend true si l'appareil a changé. */
async function clRecRef(lb, id, L, r, b) {
  const B = CL.meta.b[lb].s,
    ref = clRefOf(r),
    key = refKey(lb, id),
    // le document en ligne n'a pas bougé depuis la dernière synchro (une suppression connue est notée 0)
    known = !!r && b !== undefined && b === (r.d ? 0 : r.u);
  const base = async () => {
    B[id] = r.d ? 0 : r.u;
    clBaseSet(lb, 's', id, r.d ? null : r.j);
  };
  if (!L) {
    // un renvoi en ligne, rien ici
    if (known) {
      // retiré sur cet appareil (couche perso vidée, version perso créée…) : on le retire en ligne
      clPush(lb, 's', id, null);
      return false;
    }
    // reçu d'un autre appareil ou d'un autre membre : on le garde, et sa couche perso
    S.refs.set(key, { sp: lb, fam: id, ref: ref.ref, u: r.u, ...(lb === 'me' ? { f: 1 } : {}) });
    refsSave();
    await base();
    if (lb === 'me' && ref.perso) await persoSet(id, ref.perso);
    return true;
  }
  if (!r) {
    clPush(lb, 's', id, L);
    return false;
  }
  if (r.d) {
    if (known || b === undefined) {
      clPush(lb, 's', id, L);
      return false;
    }
    // retiré ailleurs : le renvoi s'en va ici aussi (dans « me », la couche perso de la famille se vide)
    S.refs.delete(key);
    refsSave();
    await base();
    if (lb === 'me') await persoSet(id, {});
    return true;
  }
  if (!ref) {
    // la chanson entière en ligne n'a pas bougé depuis la dernière synchro : c'est ici qu'elle est devenue un
    // renvoi (« Déplacer vers… », « Revenir à la version suivie ») : le renvoi la remplace
    // (ou elle date d'avant le moment où le renvoi a été posé ici : ce renvoi vient d'un déplacement fait ici)
    if (L && L._ref && (known || (L.updated && r.u <= L.updated))) {
      clPush(lb, 's', id, L);
      return false;
    }
    // une chanson entière sous cet identifiant (version créée ailleurs) : elle remplace le renvoi
    S.refs.delete(key);
    refsSave();
    return clTake(lb, 's', id, r, undefined);
  }
  const lj = clJSON(lb, 's', L);
  if (clRefSame(lj, r.j)) {
    await base();
    if (!S.refs.has(key) || S.refs.get(key).u !== r.u) {
      S.refs.set(key, { sp: lb, fam: id, ref: ref.ref, u: r.u, ...(lb === 'me' ? { f: 1 } : {}) });
      refsSave();
    }
    return false;
  }
  const bj = await clBaseGet(lb, 's', id),
    bo = bj ? clRefOf({ j: bj }) : null;
  if (known && (!bj || !clRefSame(lj, bj))) {
    clPush(lb, 's', id, L);
    return false;
  }
  // changé ailleurs (et peut-être ici) : champ par champ, ce qui a changé ici l'emporte
  const mine = clRefOf({ j: lj }),
    tgt = bo && !bo.old && !jeq(mine.ref, bo.ref) ? mine.ref : ref.ref;
  S.refs.set(key, { sp: lb, fam: id, ref: tgt, u: r.u, ...(lb === 'me' ? { f: 1 } : {}) });
  refsSave();
  if (lb === 'me') {
    const mp = mine.perso || {},
      bp = (bo && bo.perso) || null,
      tp = ref.perso || {},
      out = {};
    for (const f of PERSO_UP) out[f] = bp && !jeq(mp[f], bp[f]) ? mp[f] : tp[f];
    out.pl = plMerge(mp.pl, tp.pl) || undefined; // journal de jeu : toujours réuni
    await persoSet(id, out);
  }
  await base();
  const L2 = clRefs(lb).get(id);
  if (!L2 || !clRefSame(clJSON(lb, 's', L2), r.j)) clPush(lb, 's', id, L2 || null);
  return true;
}
/* applique une couche perso reçue à une famille (et à toutes ses versions sur l'appareil). Appelée par la synchro de
   Max seulement : une chanson visitée (S.vis, specs 5.11 § 3.1) n'est pas dans S.songs, elle n'est jamais touchée,
   et la couche du compte visité ne passe jamais par ici (elle reste dans la copie en mémoire). */
async function persoSet(fam, p) {
  const x = { parts: [] };
  clPersoApply(x, p);
  const keep = persoOf(fam);
  if (keep && keep.opened) x.opened = keep.opened;
  const np = persoPick(x),
    pl = plMerge(np.pl, keep && keep.pl);
  if (pl) np.pl = pl;
  if (jeq(np, keep || {})) return;
  if (Object.keys(np).length) S.perso.set(fam, np);
  else S.perso.delete(fam);
  persoSave();
  for (const y of S.songs.values())
    if ((y.fam || famOf(y.id)) === fam) {
      persoPull(y);
      await DB.put('songs', strip(clone(y)));
    }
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
    if (k === 's' && lb !== 'me') clLockSet(L, r);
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
/* verrou d'une chanson d'un groupe, tel qu'il est en ligne (seul un admin le change) */
function clLockSet(x, r) {
  if (r && r.lk) x.lock = true;
  else delete x.lock;
}
/* enregistre le résultat d'une fusion : il part ensuite en ligne comme une modification de l'appareil */
async function clApplyMerge(lb, id, r, L, song) {
  const s = normalizeSong({ ...song, id, sp: L.sp });
  if (!s) return;
  clPersoApply(s, clPersoOf(L));
  // journal de jeu : les parties des deux côtés (js/42-jeu.js)
  if (lb === 'me') {
    let tp = null;
    try {
      tp = (JSON.parse(r.j).perso || {}).pl;
    } catch (e) {}
    const pl = plMerge(s.pl, tp);
    if (pl) s.pl = pl;
  }
  if (lb !== 'me') clLockSet(s, r);
  await addVersion(L);
  CL.meta.b[lb].s[id] = r.u;
  clBaseSet(lb, 's', id, r.j);
  clRDirty.add(lb + '|s|' + id);
  clSaveMeta();
  CL.cfl.delete(lb + id);
  s.updated = Date.now();
  S.songs.set(id, s);
  IX.delete(id);
  await DB.put('songs', strip(clone(s)));
}
/* enlève une chanson de l'appareil (suivie d'une suppression faite ailleurs) */
async function clDrop(id) {
  await refOrph(S.songs.get(id)); // renvois qui menaient à cette chanson (js/35-copier.js, § 6.6)
  S.songs.delete(id);
  IX.delete(id);
  persoDrop(id);
  await DB.del('songs', id);
  S.hist = S.hist.filter(h => h.id !== id);
  saveMeta('history', S.hist);
  if (S.tabs.some(t => t.id === id)) closeTab(id);
}
/* reprend la version en ligne */
async function clTake(lb, k, id, r, L) {
  const B = CL.meta.b[lb][k];
  if (r.d) {
    if (k === 's') await clDrop(id);
    else {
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
    if (L) {
      if (clJSON(lb, k, L) !== r.j) {
        if (clBody(clJSON(lb, k, L)) !== clBody(r.j)) clLive(id, L, r);
        await addVersion(L); // la version de l'appareil reste dans l'historique
        // chanson suivie mise à jour dans son espace : elle avance toute seule, on l'annonce
        if (lb !== 'me' && S.refs.has(refKey('me', x.fam)) && r.by !== (CL.user.email || '').toLowerCase())
          CL.upd.set(id, { by: r.by, u: r.u });
      }
      x.opened = Math.max(+L.opened || 0, +x.opened || 0);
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
  // dernier garde-fou : les règles refuseraient l'écriture (et l'app croirait être sortie du groupe)
  if (!clMayWrite(lb, k, L)) return;
  const R = CL.R[lb][k],
    r0 = R.get(id),
    p0 = r0 ? r0.u : 0,
    j = L ? clJSON(lb, k, L) : '',
    ref = k === 's' && !!L && !!L._ref,
    // verrou : un admin le pose ou l'enlève ; pour les autres, il ne bouge pas
    lk = lb !== 'me' && k === 's' && L && !ref ? (clIsAdmin(lb) ? !!L.lock : !!(r0 && r0.lk)) : false;
  // rien de partagé n'a changé (favori ou transposition d'une chanson d'un groupe) : pas d'écriture
  if (L && r0 && !r0.d && (r0.j === j || (ref && clRefSame(r0.j, j))) && !!r0.lk === lk) {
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
  // chanson en deux langues (js/39-langues.js) : bl la protège des versions de l'app qui ne connaissent pas lg
  // (elles l'effaceraient en l'enregistrant). Les règles exigent bl de qui modifie un document qui a bl: true ;
  // une ancienne version ne l'écrit pas et se voit refuser l'écriture. bl: false quand la seconde langue part.
  if (k === 's' && !ref) {
    if (j.includes('"lg":{')) data.bl = true;
    else if (r0 && r0.j && r0.j.includes('"lg":{')) data.bl = false;
  }
  // date du serveur, exigée par les règles : la lecture différentielle (P1) repose sur elle
  data.su = firebase.firestore.FieldValue.serverTimestamp();
  const key = lb + k + id,
    uid = CL.user.uid;
  CL.fly.add(key);
  // historique partagé (…/songs/{id}/h/{u}, P2) : au début d'une série d'enregistrements (pas d'entrée écrite
  // par cet appareil pour cette chanson depuis 15 min), la version remplacée est gardée en ligne, et seulement
  // si le contenu change (pas pour un favori ou une transposition). Les versions intermédiaires d'une série ne
  // sont pas gardées en ligne ; l'historique de l'appareil garde chaque enregistrement.
  if (k === 's' && L && !ref && r0 && !r0.d && r0.j && clBody(r0.j) !== clBody(j)) {
    const hk = lb + ':' + id,
      now = Date.now();
    if (!(now - (CL.meta.hAt[hk] || 0) < 15 * 60000)) {
      CL.meta.hAt[hk] = now;
      const me = (CL.user.email || '').toLowerCase(),
        h = { j: r0.j, u: r0.u, by: me };
      if (r0.by && r0.by !== me) h.a = r0.by;
      clCount(0, 1);
      clCol(lb, k)
        .doc(id)
        .collection('h')
        .doc(String(r0.u))
        .set(h)
        .then(
          () => clHistPrune(lb, id),
          e => console.warn('historique', e && e.code)
        );
    }
  }
  clCount(0, 1);
  clCol(lb, k)
    .doc(id)
    .set(data)
    .then(
      () => {
        CL.fly.delete(key);
        if (!CL.user || CL.user.uid !== uid) return;
        clRPut(lb, k, id, data);
        CL.meta.b[lb][k][id] = data.d ? 0 : data.u;
        clBaseSet(lb, k, id, data.d ? null : data.j);
        stoRecheck(k, id); // file d'envoi du mode en ligne seulement (js/32-stockage.js)
        CL.at = Date.now();
        clSaveMeta();
        if (!CL.fly.size && CL.st !== 'err') clState('ok');
        if (k === 's') clSndCheck(id);
        // modifiée entre-temps ? on recompare
        const L2 = clItem(lb, k, id);
        // renvoi envoyé (ou retiré) : S.refs le retient, pour les prochaines comparaisons
        if (k === 's' && (ref || data.d) && (ref || S.refs.has(refKey(lb, id)))) {
          if (data.d) S.refs.delete(refKey(lb, id));
          else S.refs.set(refKey(lb, id), { sp: lb, fam: id, ref: L._ref, u: data.u, ...(lb === 'me' ? { f: 1 } : {}) });
          refsSave();
        }
        if (ref || (L2 && L2._ref) ? !L2 || clJSON(lb, k, L2) !== data.j : (L2 ? +L2.updated : 0) !== CL.meta.b[lb][k][id])
          clSoon();
      },
      e => {
        CL.fly.delete(key);
        if (e && e.code === 'permission-denied')
          // refus : soit la version en ligne a changé (on recompare), soit on n'a pas (ou plus) le droit
          setTimeout(() => {
            const r1 = CL.R[lb][k].get(id);
            if ((r1 ? r1.u : 0) !== p0) clSoon();
            else clDeniedCheck(lb, k, id, p0, e);
          }, 2500);
        else clFail(e);
      }
    );
}
/* écriture refusée sans changement connu en ligne (5.31). Souvent, le document a été écrit sans que l'appareil
   l'ait noté : un envoi arrivé au serveur juste avant une fermeture de l'app, puis renvoyé comme une création
   (p: 0) que les règles refusent. On relit ce seul document : s'il a changé, on le compare comme s'il venait de
   l'écoute ; s'il est illisible dans un groupe, on n'en est plus membre ; sinon, c'est un vrai refus. Avant, un
   seul refus faisait croire au départ du groupe : ses chansons disparaissaient et sa synchro s'arrêtait. */
function clDeniedCheck(lb, k, id, p0, e) {
  if (!CL.user) return;
  clCol(lb, k)
    .doc(id)
    .get({ source: 'server' })
    .then(
      d => {
        clCount(1, 0, lb);
        const x = d.exists ? d.data() || {} : null;
        if ((x ? x.u : 0) === p0) return clFail(e);
        clRPut(lb, k, id, x);
        clQueue(lb, k, [id]);
      },
      e2 => (lb !== 'me' && e2 && e2.code === 'permission-denied' ? clGroupOut(lb) : clFail(e2))
    );
}
/* ---------- ménage en ligne (P4) ---------- */
/* historique d'une chanson limité aux 20 versions les plus récentes : les plus anciennes sont effacées */
async function clHistPrune(lb, id) {
  try {
    const h = clCol(lb, 's').doc(id).collection('h'),
      q = await h.orderBy('u', 'desc').limit(21).get();
    clCount(Math.max(1, q.size), 0);
    if (q.size < 21) return;
    const old = await h.where('u', '<=', +q.docs[20].get('u')).limit(20).get();
    clCount(Math.max(1, old.size), 0);
    for (const d of old.docs) {
      clCount(0, 1);
      d.ref.delete().catch(e => console.warn('historique', e && e.code));
    }
  } catch (e) {
    console.warn('historique', e && e.code);
  }
}
/* pierres tombales de plus de 90 jours effacées (au plus une fois par jour et par appareil, 30 à la fois),
   avec l'historique en ligne de la chanson. Un appareil qui ne les a pas vues n'en a plus besoin : il n'a
   pas la chanson, ou la reprend à sa prochaine lecture complète. */
async function clPurge() {
  if (!CL.user || Date.now() - (CL.meta.purge || 0) < DAY) return;
  const libs = LIBS.filter(lb => CL.ready[lb] && CL.ready[lb].s && CL.ready[lb].l && spCanWrite(lb));
  if (psOn() ? !libs.includes('me') : !libs.length) return;
  CL.meta.purge = Date.now();
  clSaveMeta();
  const cut = Date.now() - 90 * DAY - DAY; // un jour de marge pour l'horloge de l'appareil
  let n = 0;
  for (const lb of libs)
    for (const k of ['s', 'l'])
      for (const [id, r] of [...CL.R[lb][k]]) {
        if (!r.d || !(r.u < cut) || n >= 30 || CL.fly.has(lb + k + id)) continue;
        n++;
        try {
          if (k === 's') {
            const h = await clCol(lb, k).doc(id).collection('h').limit(25).get();
            clCount(Math.max(1, h.size), h.size);
            await Promise.all(h.docs.map(d => d.ref.delete()));
          }
          clCount(0, 1);
          await clCol(lb, k).doc(id).delete();
          clRPut(lb, k, id, null);
          if (CL.meta.b[lb][k][id] === 0) delete CL.meta.b[lb][k][id];
        } catch (e) {
          console.warn('ménage', e && e.code);
        }
      }
  if (n) clSaveMeta();
}

/* ---------- paquets de démarrage (P3) ----------
   Un démarrage complet (premier passage, nouvel appareil, base perdue, mode en ligne seulement) relisait
   chaque document : ~700 lectures pour 700 chansons. Les paquets regroupent une collection dans quelques
   documents, lus en une requête, puis l'écoute ne demande que ce qui a changé depuis (su >= w).
   …/packs/{k}{i} (k : 's' chansons, 'l' listes ; i : 0, 1, …), un jeu par collection (perso, groupe) :
     { v: 1, k, i, of: nombre de paquets du jeu, b: identifiant du jeu, n: nombre d'entrées,
       w: plus grande su des documents qu'il contient (Timestamp), su: date serveur de l'écriture, by,
       c: 'gz' et z: JSON compressé en gzip (CompressionStream), ou c: 'json' et j: JSON brut }.
   Le JSON vaut { v: 1, e: [[id, u, j, by, lk?], …] } : j vaut 0 pour une pierre tombale (gardée, pour qu'un
   appareil qui a encore la chanson la supprime aussi). Un jeu s'écrit d'un bloc, dans une transaction.
   Reconstruction : un appareil connecté et à jour vérifie au plus une fois par jour ; il reconstruit les paquets
   d'une collection s'ils ont plus d'un jour et que des documents ont changé depuis. Specs 5.5 (§ 6.1) : il
   vérifie aussi dès qu'il a reçu plus de PK_CHG documents changés (meta › cloud › pkn), et refait alors les
   paquets même s'ils ont moins d'un jour ; après une écriture en masse (copie ou déplacement de plusieurs
   chansons, publication), l'appareil qui écrit les refait tout de suite (pkAfter). La transaction relit le
   premier paquet : si un autre appareil vient de le refaire, elle s'arrête. Un paquet absent, illisible ou
   incomplet ne gêne rien : la collection est relue en entier, comme avant. */
const PK_V = 1,
  PK_MAX = 800000, // octets gardés par paquet (un document Firestore : 1 Mo au plus)
  PK_N = 1000, // entrées par paquet au plus (une chanson commune n'y est qu'un court renvoi)
  PK_GZ = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
const PK_CHG = 50; // documents changés depuis le dernier paquet au-delà desquels on le refait (mesure OL1)
const pkCol = lb => clRoot(lb).collection('packs');
/* n documents changés reçus dans lb : au-delà de PK_CHG, une vérification des paquets est lancée */
function pkCount(lb, n) {
  const M = CL.meta;
  if (!M.pkn || typeof M.pkn !== 'object') M.pkn = {};
  M.pkn[lb] = (+M.pkn[lb] || 0) + n;
  if (M.pkn[lb] > PK_CHG && spCanWrite(lb) && !(CL.pkt && CL.pkt[lb])) {
    CL.pkt = CL.pkt || {};
    CL.pkt[lb] = setTimeout(() => {
      delete CL.pkt[lb];
      clPackCheck(lb);
    }, 30000);
  }
}
/* après une écriture en masse dans les espaces lbs : dès que tout est envoyé et revenu du serveur, l'appareil
   refait leurs paquets (specs 5.5, § 6.1 point 6), sans attendre le lendemain */
function pkAfter(lbs) {
  CL.pkf = CL.pkf || new Set();
  for (const lb of lbs) if (LIBS.includes(lb) && spCanWrite(lb)) CL.pkf.add(lb);
  if (!CL.pkf.size || CL.pkfT) return;
  const t0 = Date.now();
  let calm = 0;
  const tick = async () => {
    CL.pkfT = 0;
    if (!CL.user || Date.now() - t0 > 180000) return CL.pkf.clear();
    // comparaison finie et rien en cours d'envoi depuis deux secondes : les écoutes ont reçu les documents écrits
    await CL.chain;
    calm = CL.fly.size ? 0 : calm + 1;
    if (calm >= 2)
      for (const lb of [...CL.pkf]) {
        await clPackCheck(lb, true);
        CL.pkf.delete(lb);
      }
    if (CL.pkf.size) CL.pkfT = setTimeout(tick, 1000);
  };
  CL.pkfT = setTimeout(tick, 1000);
}
async function pkZip(s) {
  const st = new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(st).arrayBuffer());
}
async function pkUnzip(u8) {
  const st = new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(st).text();
}
const pkLater = (a, b) => !!a && (!b || a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]));
const pkTs = t => (t && typeof t.seconds === 'number' ? [t.seconds, t.nanoseconds] : null);
/* lit les paquets d'une bibliothèque (une requête) pour les collections sans date su. Rend sans rien changer
   si les paquets manquent ou ne se lisent pas : la lecture complète habituelle suit. */
async function clPackLoad(lb, gen) {
  if (CL.nopk && CL.nopk[lb]) {
    delete CL.nopk[lb];
    return;
  }
  const ks = ['s', 'l'].filter(k => !CL.meta.su[lb][k]);
  let docs;
  try {
    const q = await pkCol(lb).get({ source: 'server' });
    clCount(Math.max(1, q.size), 0, lb);
    docs = q.docs;
  } catch (e) {
    console.warn('paquets illisibles : lecture complète', lb, e && e.code);
    return;
  }
  for (const k of ks) {
    try {
      const got = await pkRead(docs.filter(d => d.get('k') === k));
      if (!got || gen !== CL.gen[lb] || !CL.user) continue;
      CL.R[lb][k] = new Map();
      for (const [id, r] of got.e) clRPut(lb, k, id, r);
      CL.meta.su[lb][k] = got.w;
    } catch (e) {
      console.warn('paquet illisible : lecture complète', lb, k, e);
    }
  }
}
/* un jeu de paquets complet et lisible → { w, e: [[id, r]] }, sinon null */
async function pkRead(docs) {
  if (!docs.length) return null;
  const d0 = docs.find(d => d.get('i') === 0);
  if (!d0) return null;
  const b = d0.get('b'),
    of = d0.get('of'),
    w = pkTs(d0.get('w'));
  if (d0.get('v') !== PK_V || typeof b !== 'string' || !Number.isInteger(of) || !w) return null;
  const set = [];
  for (let i = 0; i < of; i++) {
    const d = docs.find(x => x.get('i') === i && x.get('b') === b);
    if (!d) return null;
    set.push(d);
  }
  const e = [];
  for (const d of set) {
    let s;
    if (d.get('c') === 'gz') {
      if (!PK_GZ) return null;
      s = await pkUnzip(d.get('z').toUint8Array());
    } else if (d.get('c') === 'json') s = d.get('j');
    else return null;
    const o = JSON.parse(s);
    if (!o || o.v !== PK_V || !Array.isArray(o.e) || o.e.length !== d.get('n')) return null;
    for (const x of o.e) {
      if (!Array.isArray(x) || typeof x[0] !== 'string' || !Number.isFinite(x[1])) return null;
      const dead = x[2] === 0;
      if (!dead && typeof x[2] !== 'string') return null;
      e.push([x[0], { j: dead ? '' : x[2], u: x[1], d: dead, by: x[3] || '', lk: x[4] === 1 }]);
    }
  }
  return { w, e };
}
/* découpe et encode les entrées d'une collection : [{ n, c, z | j }] */
async function pkBuild(entries) {
  const out = [];
  const enc = async list => {
    const s = JSON.stringify({ v: PK_V, e: list });
    if (PK_GZ) {
      const z = await pkZip(s);
      if (z.length <= PK_MAX) return out.push({ n: list.length, c: 'gz', z });
    } else if (s.length <= PK_MAX) return out.push({ n: list.length, c: 'json', j: s });
    if (list.length < 2) throw new Error('chanson trop grande pour un paquet');
    const h = Math.ceil(list.length / 2);
    await enc(list.slice(0, h));
    await enc(list.slice(h));
  };
  // morceaux de PK_N entrées et d'environ PK_MAX caractères de JSON brut (avant compression : 3 à 4 fois plus)
  let cur = [],
    size = 0;
  const lim = PK_GZ ? PK_MAX * 3 : PK_MAX;
  for (const x of entries) {
    const n = (typeof x[2] === 'string' ? x[2].length : 0) + 60;
    if (cur.length && (cur.length >= PK_N || size + n > lim)) {
      await enc(cur);
      cur = [];
      size = 0;
    }
    cur.push(x);
    size += n;
  }
  if (cur.length || !out.length) await enc(cur);
  return out;
}
/* reconstruit, si besoin, les paquets d'une bibliothèque (au plus une vérification par jour et par appareil,
   force : pour les essais). L'appareil doit être à jour : écoutes prêtes, rien en cours d'envoi. */
async function clPackCheck(lb, force) {
  const now = Date.now();
  if (!CL.user || !CL.ready[lb] || !CL.ready[lb].s || !CL.ready[lb].l || CL.fly.size || CL.st === 'err' || !navigator.onLine)
    return;
  if (!spCanWrite(lb)) return; // un Lecteur ne refait pas les paquets du groupe (les règles le refusent)
  const chg = (CL.meta.pkn && +CL.meta.pkn[lb]) || 0;
  if (!force && now - (CL.meta.pk[lb] || 0) < DAY && chg <= PK_CHG) return;
  CL.meta.pk[lb] = now;
  if (CL.meta.pkn) CL.meta.pkn[lb] = 0;
  clSaveMeta();
  const uid = CL.user.uid,
    col = pkCol(lb),
    old = {};
  try {
    const firsts = await Promise.all(['s', 'l'].map(k => col.doc(k + '0').get({ source: 'server' })));
    clCount(2, 0);
    const ks = ['s', 'l'].filter((k, i) => {
      const d = firsts[i];
      old[k] = d.exists ? d.data() : null;
      const w = CL.meta.su[lb][k];
      if (!w) return false;
      if (!old[k] || old[k].v !== PK_V) return true;
      const at = old[k].su && old[k].su.toMillis ? old[k].su.toMillis() : 0,
        ow = pkTs(old[k].w);
      if (!pkLater(w, ow)) return false;
      if (force || now - at > DAY || chg > PK_CHG) return true;
      // documents modifiés depuis le paquet (date de l'appareil qui les a écrits : une estimation)
      const t = ow[0] * 1000;
      let n = 0;
      for (const r of CL.R[lb][k].values()) if (r.u > t && ++n > PK_CHG) return true;
      return false;
    });
    if (!ks.length) return;
    // la copie en ligne connue, telle qu'elle est maintenant (sans pierre tombale de plus de 90 jours)
    const sets = {},
      cut = now - 90 * DAY;
    for (const k of ks) {
      const e = [];
      for (const [id, r] of CL.R[lb][k]) {
        if (r.d && r.u < cut) continue;
        const x = [id, r.u, r.d ? 0 : r.j, r.by || ''];
        if (r.lk) x.push(1);
        e.push(x);
      }
      sets[k] = { w: CL.meta.su[lb][k], packs: await pkBuild(e) };
    }
    if (!CL.user || CL.user.uid !== uid) return;
    const by = (CL.user.email || '').toLowerCase();
    let wr = 0;
    await CL.fs.runTransaction(async tx => {
      wr = 0;
      for (const k of ks) {
        const d = await tx.get(col.doc(k + '0'));
        clCount(1, 0);
        const cur = d.exists ? d.data() : null;
        // un autre appareil vient de les refaire : on s'arrête
        if ((cur && cur.b) !== (old[k] && old[k].b)) throw new Error('paquets déjà refaits');
      }
      for (const k of ks) {
        const { w, packs } = sets[k],
          b = now.toString(36) + Math.random().toString(36).slice(2, 8),
          of = packs.length;
        packs.forEach((p, i) => {
          const data = {
            v: PK_V,
            k,
            i,
            of,
            b,
            n: p.n,
            w: new firebase.firestore.Timestamp(w[0], w[1]),
            su: firebase.firestore.FieldValue.serverTimestamp(),
            by,
            c: p.c
          };
          if (p.c === 'gz') data.z = firebase.firestore.Blob.fromUint8Array(p.z);
          else data.j = p.j;
          tx.set(col.doc(k + i), data);
          wr++;
        });
        // paquets en trop de l'ancien jeu
        const was = old[k] && Number.isInteger(old[k].of) ? old[k].of : 0;
        for (let i = of; i < was; i++) {
          tx.delete(col.doc(k + i));
          wr++;
        }
      }
    });
    clCount(0, wr);
  } catch (e) {
    console.warn('paquets', (e && (e.code || e.message)) || e);
  }
}

/* ---------- répète en direct (§ 8.4) ----------
   Une chanson ouverte change en ligne : en lecture, elle est mise à jour sur place et l'app l'annonce ;
   dans l'éditeur, un bandeau propose d'intégrer la modification au brouillon (js/10-editeur.js). */
function clLive(id, L, r) {
  const me = ((CL.user && CL.user.email) || '').toLowerCase(),
    who = r.by && r.by !== me ? r.by.split('@')[0] : '';
  if (typeof E !== 'undefined' && E && E.draft && E.draft.id === id && !E.isNew) E.ext = { who, u: r.u };
  else if (S.cur === id) CL.live = { id, prev: clone(L), who };
}

/* met l'écran à jour après des changements venus d'ailleurs */
function clApplied(k, ids) {
  if (CL.newcf) {
    toast(
      CL.newcf > 1
        ? CL.newcf + ' chansons modifiées à deux endroits attendent ton choix : ouvre-les pour les départager'
        : 'Une chanson modifiée à deux endroits attend ton choix : ouvre-la pour la départager'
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
  const v = S.view,
    lv = CL.live;
  CL.live = null;
  if (lv && v === 'song' && S.cur === lv.id && S.songs.has(lv.id)) {
    CL.lastLive = lv;
    toastAct(
      lv.who ? lv.who + ' a modifié cette chanson' : 'Chanson modifiée sur un autre appareil',
      'Voir les changements',
      'cllive'
    );
  }
  if (v === 'edit') edExtRefresh();
  if (['search', 'lists', 'more', 'mset', 'history'].includes(v) || (v === 'adm' && typeof ADM !== 'undefined' && ADM.sec === 'cat'))
    render();
  else if (v === 'list') {
    if (!S.curList || !S.lists.has(S.curList)) show('lists');
    else render();
  } else if (v === 'song' && k === 's' && ids.includes(S.cur)) {
    // sur place : la position dans la chanson est gardée
    if (S.songs.has(S.cur)) {
      const y = window.scrollY;
      render();
      window.scrollTo(0, y);
    } else show(S.cur ? 'song' : 'search');
  }
}

/* toute écriture de chanson ou de liste déclenche une comparaison */
{
  const put0 = DB.put.bind(DB),
    del0 = DB.del.bind(DB);
  DB.put = (st, ...a) => {
    // la couche perso d'une chanson enregistrée devient celle de sa famille (S.perso)
    if (st === 'songs') persoTake(a[0]);
    if (st === 'songs' || st === 'lists') clSoon();
    else if (st === 'meta' && a[1] === 'prefs') acctSoon();
    return put0(st, ...a);
  };
  DB.del = (st, ...a) => {
    if (st === 'songs') persoDrop(a[0]);
    if (st === 'songs' || st === 'lists') clSoon();
    return del0(st, ...a);
  };
}
window.addEventListener('online', () => {
  if (CL.user && CL.st === 'offline') clState('sync');
  clSoon();
});

/* ---------- réglages du compte (users/{uid}/prefs/compte) ----------
   Les réglages de ACCT suivent l'utilisateur sur tous ses appareils. Ils restent dans S.prefs (sans
   connexion, ils restent sur l'appareil) ; en ligne, le document vaut { j, u }, j = JSON de
   { v: 2, view?, voice?, hl?, pc?: { type: couleur }, favArt?: [clés d'artiste] }.
   La base (meta cloud › acct) retient la dernière version identique en ligne, comme pour les chansons :
   - textes et couleurs : ce qui a changé ici depuis la base l'emporte, champ par champ (pc : type par type) ;
   - listes (favArt) : ajouts et retraits faits ici depuis la base sont rejoués sur la liste en ligne,
     élément par élément ; sans base (première connexion de l'appareil), union des deux listes.
   Couleurs (spec 4.2 § 10.3, P1) : on garde l'identifiant de la couleur du nuancier (« orange »), jamais un
   code libre ; absent = « Par défaut ». P1 écrit S.prefs.hl / S.prefs.pc puis savePrefs() : la synchro suit
   seule. ACCT_PAL peut recevoir la liste des identifiants permis (null : tout identifiant court).
   v: 2 marque un document écrit par une version qui connaît ces champs : un document sans v (écrit par une
   version d'avant 4.07) ne retire ni couleur ni artiste favori. */
CL.acctR = null;
const ACCT_TXT = ['view', 'voice', 'pastOff']; // pastOff : clés des pastilles de la recherche masquées (js/02)
const ACCT_PC = ['intro', 'couplet', 'pre', 'refrain', 'pont', 'solo', 'outro'];
const ACCT_PAL = { hl: Object.keys(HL_SET), pc: PC_SET.map(x => x[0]) }; // nuanciers de js/theme-initial.js
const ACCT_FAV_MAX = 300;
const acctCol = (v, pal) => typeof v === 'string' && /^[a-z0-9-]{1,20}$/.test(v) && (!pal || pal.includes(v));
/* ne garde que des valeurs valides, dans un ordre fixe (le JSON obtenu se compare tel quel) */
function acctClean(o) {
  const out = {};
  if (!o || typeof o !== 'object') return out;
  for (const k of ACCT_TXT) if (typeof o[k] === 'string' && o[k]) out[k] = o[k].slice(0, 60);
  if (lgOk(o.lgPref)) out.lgPref = o.lgPref; // langue préférée des chansons en deux langues (js/39-langues.js)
  if (acctCol(o.hl, ACCT_PAL.hl)) out.hl = o.hl;
  if (o.pc && typeof o.pc === 'object' && !Array.isArray(o.pc)) {
    const pc = {};
    for (const t of ACCT_PC) if (acctCol(o.pc[t], ACCT_PAL.pc) && !pcIsDef(t, o.pc[t])) pc[t] = o.pc[t]; // couleur d'origine = défaut
    if (Object.keys(pc).length) out.pc = pc;
  }
  if (Array.isArray(o.favArt)) {
    const L = [
      ...new Set(o.favArt.filter(x => typeof x === 'string' && /^[a-z0-9]{1,100}$/.test(x)))
    ].slice(0, ACCT_FAV_MAX);
    if (L.length) out.favArt = L;
  }
  // tags perso (js/43-tags.js) : { id: { n, c?, f?, o } } et familles { id: { n, o } }, clés triées
  for (const [k, max, tag] of [
    ['tgDef', 150, 1],
    ['tgFam', 30, 0]
  ]) {
    const M = o[k];
    if (!M || typeof M !== 'object' || Array.isArray(M)) continue;
    const r = {};
    for (const id of Object.keys(M).sort()) {
      const d = M[id];
      if (!/^[a-z0-9]{1,12}$/.test(id) || !d || typeof d !== 'object') continue;
      const n = typeof d.n === 'string' ? d.n.replace(/\s+/g, ' ').trim().slice(0, 40) : '';
      if (!n) continue;
      const e = { n };
      if (tag && acctCol(d.c, ACCT_PAL.pc)) e.c = d.c;
      if (tag && typeof d.f === 'string' && /^[a-z0-9]{1,12}$/.test(d.f)) e.f = d.f;
      e.o = Number.isFinite(+d.o) ? Math.round(+d.o) : 0;
      r[id] = e;
      if (Object.keys(r).length >= max) break;
    }
    if (Object.keys(r).length) out[k] = r;
  }
  return out;
}
/* fusion à trois d'un réglage { id: valeur } (tags perso) : élément par élément, ce qui a changé ici depuis la
   base l'emporte (une suppression comprise) ; sans base, union (la valeur en ligne l'emporte) */
function acctMergeMap(mine, base, their, fresh) {
  mine = mine || {};
  their = their || {};
  if (!base) return fresh ? Object.assign({}, mine, their) : mine;
  const out = {};
  for (const id of new Set([...Object.keys(mine), ...Object.keys(base), ...Object.keys(their)])) {
    const v = !jeq(mine[id], base[id]) ? mine[id] : their[id];
    if (v !== undefined) out[id] = v;
  }
  return out;
}
/* tgv: 1 marque un document qui dit vrai sur les tags perso (5.96 et après) : « pas de tags » y est une vraie
   suppression. Une version d'avant la 5.76 ne connaît ni tgDef ni tgFam : elle renvoie les réglages sans eux,
   ce qui passait pour une suppression de tous les tags sur les autres appareils (tags disparus, 5.96).
   Un appareil ne met tgv que s'il a des tags, ou si sa base en ligne disait déjà vrai : un appareil vidé par
   une version ancienne ne fait donc pas passer cet effacement pour une suppression. Voir acctTgTrust. */
function acctJSON() {
  const c = acctClean(S.prefs),
    b = CL.meta.acct && CL.user && CL.meta.acct.uid === CL.user.uid ? CL.meta.acct : null,
    tgv = !!(c.tgDef || c.tgFam) || !!(b && acctTgTrust(b.j));
  return JSON.stringify(Object.assign({ v: 2 }, tgv ? { tgv: 1 } : {}, c));
}
const ACCT_EMPTY = '{"v":2}';
/* le document en ligne dit-il vrai sur les tags ? Oui s'il porte tgv (5.96+) ou s'il contient des tags
   (5.76 à 5.95 : ces versions les connaissent). Sinon, il vient peut-être d'une version d'avant les tags :
   on garde ceux de la base, et l'on n'efface rien. */
function acctTgTrust(j) {
  try {
    const o = JSON.parse(j);
    return o.tgv === 1 || !!(o.tgDef && Object.keys(o.tgDef).length) || !!(o.tgFam && Object.keys(o.tgFam).length);
  } catch (e) {
    return false;
  }
}
function acctParse(j) {
  try {
    return acctClean(JSON.parse(j));
  } catch (e) {
    return {};
  }
}
function acctIsV2(j) {
  try {
    return JSON.parse(j).v === 2;
  } catch (e) {
    return false;
  }
}
/* fusion à trois : mine (l'appareil), base (dernière version identique en ligne, ou null), their (en ligne) ;
   fresh : le document existe en ligne. Rend les réglages fusionnés (même forme que acctClean). */
function acctMerge(mine, base, their, fresh) {
  const out = {},
    get = (o, k) => (k.startsWith('pc.') ? (o.pc || {})[k.slice(3)] : o[k]);
  for (const k of ['view', 'voice', 'pastOff', 'hl', 'lgPref', ...ACCT_PC.map(t => 'pc.' + t)]) {
    const v = base && get(mine, k) !== get(base, k) ? get(mine, k) : fresh ? get(their, k) : get(mine, k);
    if (v === undefined) continue;
    if (k.startsWith('pc.')) (out.pc = out.pc || {})[k.slice(3)] = v;
    else out[k] = v;
  }
  const fm = mine.favArt || [],
    ft = their.favArt || [];
  let fav;
  if (base) {
    const fb = base.favArt || [],
      del = new Set(fb.filter(x => !fm.includes(x)));
    fav = ft.filter(x => !del.has(x));
    for (const x of fm) if (!fb.includes(x) && !fav.includes(x)) fav.push(x);
  } else fav = fresh ? [...new Set([...ft, ...fm])] : fm.slice();
  if (fav.length) out.favArt = fav.slice(0, ACCT_FAV_MAX);
  for (const k of ['tgDef', 'tgFam']) {
    const m = acctMergeMap(mine[k], base && (base[k] || {}), their[k], fresh);
    if (Object.keys(m).length) out[k] = m;
  }
  return out;
}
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
  if (lj === r.j || (!r.u && lj === ACCT_EMPTY)) {
    CL.meta.acct = { uid: CL.user.uid, j: r.j, u: r.u };
    clSaveMeta();
    return;
  }
  if (b && b.u === r.u) return acctPush(lj); // seul l'appareil a changé
  // changé en ligne : fusion (acctMerge)
  const base = b ? acctParse(b.j) : null;
  let their = acctParse(r.j);
  // écrit par une version d'avant 4.07 : elle ignore ces champs, on garde ceux de la base
  if (r.u && base && !acctIsV2(r.j))
    their = Object.assign({}, their, { hl: base.hl, pc: base.pc, favArt: base.favArt });
  // écrit par une version d'avant les tags (5.76) : elle ne les a pas vus, ce n'est pas une suppression.
  // On garde ceux de la base et on les renvoie une fois. Si la version ancienne tourne encore, elle les efface
  // de nouveau : on ne répond plus (sinon les deux appareils se répondraient sans fin), les tags restent ici
  // et repartent au prochain changement de réglage fait sur cet appareil.
  const tgOld = !!(r.u && base && !acctTgTrust(r.j));
  if (tgOld) their = Object.assign({}, their, { tgDef: base.tgDef, tgFam: base.tgFam });
  const res = acctMerge(acctParse(lj), base, their, !!r.u);
  let ch = false;
  for (const k of ACCT) {
    const v = k === 'favArt' ? res.favArt || [] : res[k];
    if (JSON.stringify(v) !== JSON.stringify(S.prefs[k])) {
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
  if (acctJSON() !== r.j && (!tgOld || !CL.acctTgBack)) {
    if (tgOld) CL.acctTgBack = true;
    acctPush(acctJSON());
  }
}
/* envoi dans une transaction : elle relit le document et n'écrit que s'il est encore celui que l'on a
   fusionné (CL.acctR). Sinon (un autre appareil a écrit entre-temps) on refait la fusion. Hors ligne, rien
   n'est mis en file (une écriture en file écraserait au retour ce qu'un autre appareil a envoyé entre-temps) :
   on réessaie au retour du réseau. */
let acctTry = 0;
function acctPush(j) {
  const r = CL.acctR,
    ru = (r && r.u) || 0,
    u = Math.max(Date.now(), ru + 1),
    uid = CL.user.uid,
    ref = acctDoc();
  clCount(1, 1);
  CL.fs
    .runTransaction(async t => {
      const d = await t.get(ref),
        x = d.exists ? d.data() || {} : null,
        cu = x ? +x.u || 0 : 0;
      if (cu !== ru) return { j: x && typeof x.j === 'string' ? x.j : '', u: cu };
      t.set(ref, { j, u, av: APPV_N }); // av : les règles refusent une version d'avant la 5.96 (av < 5096) (firestore.rules)
      return null;
    })
    .then(
      now => {
        if (!CL.user || CL.user.uid !== uid) return;
        acctTry = 0;
        if (now) {
          CL.acctR = now;
          return acctRec();
        }
        CL.acctR = { j, u };
        CL.meta.acct = { uid, j, u };
        clSaveMeta();
      },
      e => {
        console.warn('réglages du compte', e && e.code);
        if (!CL.user || CL.user.uid !== uid) return;
        clearTimeout(acctT);
        acctT = setTimeout(acctRec, Math.min(300000, 15000 * 2 ** acctTry++));
      }
    );
}
window.addEventListener('online', () => acctSoon());
/* règle un réglage texte du compte (vue, voix) : gardé sur l'appareil, et en ligne si l'on est connecté.
   Couleurs et listes : écrire S.prefs.hl / S.prefs.pc / S.prefs.favArt puis savePrefs(). */
function setAcctPref(k, v) {
  if (!ACCT_TXT.includes(k)) return;
  if (v) S.prefs[k] = String(v).slice(0, 40);
  else delete S.prefs[k];
  saveMeta('prefs', S.prefs);
}

/* ---------- groupe ---------- */
/* membre d'au moins un groupe ? */
const inGroup = () => [...CL.grps].some(([k, g]) => k !== 'officiel' && g.st === 'in');
/* liste du groupe, ou chanson présente dans la bibliothèque du groupe (commune ou groupe seulement) */
const isGrp = x => !!x && spaceOf(x) !== 'me';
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
// historique du catalogue : super admin seulement (§ 10.1)
const onlineVersionsOn = s =>
  !!(CL.user && CL.fs && (spaceOf(s) === 'me' || (grpIn(spaceOf(s)) && (spaceOf(s) !== 'officiel' || isSuperUser()))));
async function onlineVersions(s) {
  if (!onlineVersionsOn(s)) return null;
  const lb = libOf(s);
  try {
    const q = await clCol(lb, 's').doc(s.id).collection('h').orderBy('u', 'desc').limit(20).get();
    clCount(Math.max(1, q.size), 0);
    return (
      q.docs
        .map(d => d.data() || {})
        .filter(x => typeof x.j === 'string' && +x.u > 0)
        // a : l'auteur de la version, quand un autre membre l'a gardée (4.05)
        .map(x => ({
          j: x.j,
          u: +x.u,
          by: typeof x.a === 'string' && x.a ? x.a : typeof x.by === 'string' ? x.by : ''
        }))
    );
  } catch (e) {
    return null;
  }
}
/* étiquettes : cadenas des chansons verrouillées dans un groupe (l'étiquette de version, specs 5.0, § 5.3, est
   verTagHTML de js/08-chanson.js) */
function grpTag(x) {
  if (!x || x.songIds || !x.lock || spaceOf(x) === 'me') return '';
  return `<span class="tag lk" title="Verrouillée par un admin du groupe">${ic('lock')}</span>`;
}

/* ---------- carte « Synchronisation » de la page Plus ---------- */
function cloudCardHTML() {
  if (!CLOUD_ON) return '';
  const need = !CL.user
      ? ''
      : CL.acc === 'wait'
        ? 'Accès en attente'
        : CL.acc === 'no'
          ? 'Accès refusé'
          : CL.st === 'err'
            ? 'Problème'
            : CL.cfl.size
              ? plural(CL.cfl.size, 'conflit')
              : '',
    h = `<div class="card2" id="clcard" data-fold="cl"${need ? ` data-need="${esc(need)}"` : ''}><h2 class="hlph2">Synchronisation${aideBtn('compte', 'compte et synchro')}</h2>`;
  if (!CL.user) {
    if (!CL.auth) cloudInit().then(clRefresh);
    const busy = !CL.auth && CL.st !== 'err';
    return `${h}<p class="sm">Connecte-toi pour rejoindre tes groupes et, si tu le souhaites, retrouver ta bibliothèque perso sur tous tes appareils. Tes chansons restent aussi sur cet appareil et l’app marche toujours sans réseau.</p>${CL.st === 'err' ? `<p class="err">Problème : ${esc(CL.err)}</p>` : ''}<div class="row" style="margin-top:10px"><button class="btn acc" data-a="clin"${busy ? ' disabled' : ''}>${busy ? 'Chargement…' : 'Se connecter avec Google'}</button><button class="btn" data-a="lkask"${busy ? ' disabled' : ''}>${ic('link')}Utiliser une adresse e-mail</button></div></div>`;
  }
  // accès pas encore accordé (specs 5.0, § 9.1) : l'app reste locale
  if (CL.acc === 'wait' || CL.acc === 'no')
    return `${h}<p class="sm">Connecté avec <b>${esc(CL.user.email || CL.meta.email)}</b></p><div class="accst ${CL.acc}" role="status"><b>${CL.acc === 'wait' ? 'Demande d’accès en attente' : 'Accès refusé'}</b><p class="sm">${
      CL.acc === 'wait'
        ? 'Ta demande d’accès est envoyée à l’administrateur de Mélod’Book. En attendant, l’app marche normalement sur cet appareil : tes chansons y restent, sans synchronisation ni groupes.'
        : 'L’administrateur de Mélod’Book n’a pas accordé l’accès à ce compte. L’app reste locale : tes chansons restent sur cet appareil.'
    }</p></div><div class="row" style="margin-top:10px"><button class="btn" data-a="clnow">${ic('refresh')}Vérifier</button><button class="btn" data-a="clout">Se déconnecter</button></div></div>`;
  const n = CL.fly.size;
  const line = {
    load: 'Connexion…',
    sync: n ? `Envoi en cours (${plural(n, 'élément')})…` : 'Synchronisation…',
    ok: 'À jour' + (CL.at ? ' · ' + ago(CL.at) : ''),
    offline: 'Hors ligne : tes modifications partiront au retour du réseau',
    err: 'Problème : ' + CL.err
  }[CL.st];
  const cf = [...CL.cfl.values()].map(c => S.songs.get(c.id)).filter(Boolean);
  return `${h}<p class="sm">Connecté avec <b>${esc(CL.user.email || CL.meta.email)}</b></p><p class="sm${CL.st === 'err' ? ' err' : ''}" style="margin-top:4px">${esc(line || '')}</p>${cf.length ? `<p class="sm" style="margin-top:6px"><b>${plural(cf.length, 'chanson')} à départager :</b></p><ul class="hl">${cf.map(x => `<li><button class="o" data-a="cfopen" data-id="${esc(x.id)}"><span class="t1">${esc(x.title)}</span><span class="a1">modifiée ici et ailleurs</span></button></li>`).join('')}</ul>` : ''}
  ${psCardHTML()}<div class="row" style="margin-top:10px"><button class="btn" data-a="clnow">${ic('refresh')}Synchroniser</button><button class="btn" data-a="clout">Se déconnecter</button></div></div>`;
}
function clRefresh() {
  const c = $('#clcard');
  if (c) c.outerHTML = cloudCardHTML();
  grpRefresh(); // carte et page des groupes (js/25-groupe.js)
  stoPrefRefresh(); // Données sur cet appareil (js/32-stockage.js)
  plusFootRefresh();
  if (typeof VG === 'object' && VG.rj.size) setTimeout(vgRejoinCheck, 800); // groupe revenu (js/36-vie-groupe.js)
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
      DB.online
        ? `Se déconnecter ? En mode en ligne seulement, tes chansons et tes listes disparaissent de ${DEVICE} (elles restent en ligne).` +
            (STO.pend.size
              ? ` ${plural(STO.pend.size, 'modification')} pas encore envoyée${STO.pend.size > 1 ? 's seront perdues' : ' sera perdue'}.`
              : '')
        : 'Se déconnecter ? Tes chansons restent sur cet appareil, mais ne seront plus synchronisées.',
      'Se déconnecter',
      async () => {
        STO.out = DB.online;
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
    if (CL.acc !== 'ok') {
      // en attente ou refusé : on redemande l'état de l'accès au serveur
      if (CL.accU) CL.accU();
      clAccWatch(CL.user);
      return toast(CL.acc === 'no' ? 'Accès refusé : l’app reste locale' : 'Demande d’accès en attente');
    }
    clState('sync');
    for (const [gid, g] of CL.grps) if (g.st === 'out') clWatchGroup(gid);
    clAll().then(() => toast('Synchronisation faite'));
  },
  cfopen: b => {
    const id = (b && b.dataset.id) || S.cur,
      L = S.songs.get(id);
    if (!L) return;
    const lb = libOf(L),
      r = CL.R[lb] && CL.R[lb].s.get(id),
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
  edint: () => edIntegrate(false),
  cllive: () => {
    const lv = CL.lastLive,
      s = lv && S.songs.get(lv.id);
    $('#toast').hidden = true;
    if (!s) return;
    diffModal({
      title: s.title,
      a: lv.prev,
      b: s,
      la: 'Avant',
      lb: lv.who ? 'Par ' + lv.who : 'Maintenant',
      actions: []
    });
  },
  /* relecture complète (Détails techniques) : utile seulement si quelque chose semble manquer */
  clfull: () => {
    if (!CL.user) return;
    const n = LIBS.reduce((t, lb) => t + CL.R[lb].s.size + CL.R[lb].l.size, 0);
    ask(
      `Tout relire depuis le serveur ? Cela coûte environ ${n} lectures. À faire seulement si une modification semble manquer.`,
      'Tout relire',
      () => {
        CL.meta.su = newSU();
        CL.rl = byLib(() => false);
        CL.nopk = byLib(() => true); // vraie relecture : sans les paquets (P3)
        clState('sync');
        clListen('me');
        for (const lb of LIBS) if (grpIn(lb)) clListen(lb);
      },
      false
    );
  }
});

/* ---------- Plus › À propos › Détails techniques (P5) ---------- */
function techHTML() {
  // réservés au super admin (D15) : simple confort d'affichage, ces informations ne sont pas secrètes
  if (!CLOUD_ON || !isSuperUser()) return '';
  return `<details class="card2 tech"><summary>Détails techniques</summary><p class="sm">Accès à la base en ligne (Firestore) depuis l’ouverture de l’app, pour suivre son coût. L’offre gratuite permet 50 000 lectures et 20 000 écritures par jour, pour tous les membres ensemble.</p><ul class="sm" id="clops">${clOpsHTML()}</ul>${CL.user ? `<p class="sm" style="margin-top:8px">À l’ouverture, l’app ne relit que ce qui a changé depuis sa dernière visite.</p><button class="btn" style="margin-top:8px" data-a="clfull">${ic('refresh')}Tout relire depuis le serveur</button>` : ''}</details>`;
}
