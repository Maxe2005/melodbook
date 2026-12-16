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

   Localement, une chanson ou une liste du groupe porte grp: 'melodimt'. Pour elles, le favori, la
   transposition et la date d'ouverture restent personnels : ils ne sont pas envoyés au groupe.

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
/* champs personnels d'une chanson du groupe (jamais envoyés au groupe) */
const PERSO = ['fav', 'opened', 'shift', 'fl'];
const LIBS = ['me', 'g'];
const libOf = x => (x && x.grp === GROUP.id ? 'g' : 'me');
const newRS = () => ({ me: { s: new Map(), l: new Map() }, g: { s: new Map(), l: new Map() } });
const CL = {
  st: 'off', // off | load | sync | ok | offline | err
  init: null,
  auth: null,
  fs: null,
  user: null,
  meta: { uid: '', email: '', on: false, b: { me: { s: {}, l: {} }, g: { s: {}, l: {} } } },
  R: newRS(),
  ready: { me: { s: false, l: false }, g: { s: false, l: false } },
  unsub: { me: [], g: [], gdoc: null },
  grp: { st: '?', data: null }, // ? | none (pas encore créé) | out (pas membre) | in
  fly: new Set(),
  chain: Promise.resolve(),
  at: 0,
  err: '',
  conf: 0,
  t: 0
};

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
  for (const k of ['s', 'l'])
    CL.unsub[lb].push(
      clCol(lb, k).onSnapshot(
        { includeMetadataChanges: true },
        snap => clSnap(lb, k, snap),
        e => (lb === 'g' && e && e.code === 'permission-denied' ? clGroupDenied(true) : clFail(e))
      )
    );
}
function cloudUser(u) {
  clStop('me');
  clStop('g');
  if (CL.unsub.gdoc) CL.unsub.gdoc();
  CL.unsub.gdoc = null;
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
  if (CL.meta.uid !== u.uid) CL.meta.b = { me: { s: {}, l: {} }, g: { s: {}, l: {} } };
  CL.meta.uid = u.uid;
  CL.meta.email = u.email || '';
  CL.meta.on = true;
  clSaveMeta();
  clState('sync');
  clListen('me');
  clWatchGroup();
}
/* le document du groupe dit qui en fait partie : on l'écoute pour savoir si on est membre */
function clWatchGroup() {
  if (CL.unsub.gdoc) CL.unsub.gdoc();
  CL.unsub.gdoc = CL.fs
    .collection('groups')
    .doc(GROUP.id)
    .onSnapshot(
      d => {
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
        if (++clGrpRetry > 5) return clGroupOut();
        setTimeout(() => (songs ? clListen('g') : clWatchGroup()), 1000 * clGrpRetry);
      },
      () => clGroupOut()
    );
}
function clGroupOut() {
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
        by: typeof x.by === 'string' ? x.by : ''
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
  clQueue(lb, k, first ? null : ids);
}

/* ---------- comparaison et fusion ---------- */
/* éléments locaux d'une bibliothèque */
function clLocal(lb, k) {
  const m = new Map();
  for (const x of (k === 's' ? S.songs : S.lists).values()) if (libOf(x) === lb) m.set(x.id, x);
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
/* ce qui est envoyé en ligne (sans la date, portée par u ; pour le groupe, sans les champs personnels).
   Clés triées : deux contenus identiques donnent le même texte, ce qui évite des écritures inutiles. */
function clJSON(lb, k, x) {
  const o = k === 's' ? strip(x) : { ...x },
    out = {};
  delete o.updated;
  if (lb === 'g' && k === 's') for (const f of PERSO) delete o[f];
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
  if (!x || x.id !== id || libOf(x) !== lb) return null;
  x.updated = r.u;
  return x;
}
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
    // même identifiant dans l'autre bibliothèque : on n'y touche jamais
    if (!loc.has(id) && all.has(id)) continue;
    const L = loc.get(id),
      r = R.get(id),
      b = B[id];
    if (!r) {
      if (L) clPush(lb, k, id, L);
      else if (b !== undefined) delete B[id];
      continue;
    }
    const ls = L ? +L.updated || 1 : 0,
      rs = r.d ? 0 : r.u;
    if (ls === rs) {
      B[id] = ls;
      continue;
    }
    const lc = b === undefined ? !!L : ls !== b,
      rc = b === undefined ? rs !== 0 : rs !== b;
    if (lc && !rc) clPush(lb, k, id, L);
    else if (!lc && rc) {
      if (await clTake(lb, k, id, r, L)) touched.push(id);
    } else if (!L) {
      // supprimée ici, modifiée ailleurs : la modification l'emporte
      if (await clTake(lb, k, id, r, L)) touched.push(id);
    } else if (rs === 0 || ls > rs) {
      // modifiée ici, supprimée ou modifiée plus tôt ailleurs : on envoie la nôtre, l'autre va dans l'historique
      if (k === 's' && rs && r.j !== clJSON(lb, k, L)) {
        const o = clParse(lb, k, id, r);
        if (o) await addVersion(o);
        CL.conf++;
      }
      clPush(lb, k, id, L);
    } else {
      if (k === 's' && r.j !== clJSON(lb, k, L)) CL.conf++;
      if (await clTake(lb, k, id, r, L)) touched.push(id);
    }
  }
  clSaveMeta();
  if (CL.st !== 'err') clState(CL.fly.size ? 'sync' : navigator.onLine ? 'ok' : 'offline');
  if (touched.length) clApplied(k, touched);
}
/* reprend la version en ligne */
async function clTake(lb, k, id, r, L) {
  const B = CL.meta.b[lb][k];
  if (r.d) {
    if (k === 's') {
      S.songs.delete(id);
      IX.delete(id);
      await DB.del('songs', id);
      S.hist = S.hist.filter(h => h.id !== id);
      saveMeta('history', S.hist);
      if (S.tabs.some(t => t.id === id)) closeTab(id);
    } else {
      S.lists.delete(id);
      await DB.del('lists', id);
      if (S.curList === id) S.curList = null;
    }
    B[id] = 0;
    return true;
  }
  const x = clParse(lb, k, id, r);
  if (!x) return false; // document illisible : on l'ignore
  if (k === 's') {
    if (lb === 'g') {
      // champs personnels : ceux de l'appareil, ou des valeurs neutres pour une nouvelle chanson
      x.fav = L ? !!L.fav : false;
      x.shift = L ? L.shift || 0 : 0;
      x.fl = L ? !!L.fl : x.fl0;
      x.opened = L ? +L.opened || 0 : 0;
    }
    if (L) {
      if (clJSON(lb, k, L) !== r.j) await addVersion(L); // la version de l'appareil reste dans l'historique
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
  return true;
}
/* envoie la version de l'appareil (ou la suppression) */
function clPush(lb, k, id, L) {
  const R = CL.R[lb][k],
    r0 = R.get(id),
    p0 = r0 ? r0.u : 0,
    j = L ? clJSON(lb, k, L) : '';
  // rien de partagé n'a changé (favori ou transposition d'une chanson du groupe) : pas d'écriture
  if (L && r0 && !r0.d && r0.j === j) {
    CL.meta.b[lb][k][id] = r0.u;
    L.updated = r0.u;
    if (k === 's') DB.put('songs', strip(clone(L))).catch(() => {});
    else DB.put('lists', clone(L)).catch(() => {});
    return;
  }
  // p : la date de la version en ligne qu'on remplace. Les règles Firestore refusent l'écriture si la
  // version en ligne a changé entre-temps (écriture partie hors ligne, par exemple) : on recompare alors.
  const data = L
    ? { j, u: +L.updated || 1, d: false, p: p0 }
    : { j: '', u: Math.max(Date.now(), p0 + 1), d: true, p: p0 };
  if (lb === 'g') data.by = (CL.user.email || '').toLowerCase();
  const key = lb + k + id,
    uid = CL.user.uid;
  CL.fly.add(key);
  clCol(lb, k)
    .doc(id)
    .set(data)
    .then(
      () => {
        CL.fly.delete(key);
        if (!CL.user || CL.user.uid !== uid) return;
        CL.R[lb][k].set(id, data);
        CL.meta.b[lb][k][id] = data.d ? 0 : data.u;
        CL.at = Date.now();
        clSaveMeta();
        if (!CL.fly.size && CL.st !== 'err') clState('ok');
        // modifiée entre-temps ? on recompare
        const L2 = (k === 's' ? S.songs : S.lists).get(id);
        if ((L2 ? +L2.updated : 0) !== CL.meta.b[lb][k][id]) clSoon();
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
  if (CL.conf) {
    toast(
      CL.conf > 1
        ? CL.conf +
            ' chansons modifiées à deux endroits : la plus récente est gardée, l’autre est dans l’historique des versions'
        : 'Chanson modifiée à deux endroits : la plus récente est gardée, l’autre est dans l’historique des versions'
    );
    CL.conf = 0;
  }
  const v = S.view;
  if (['search', 'lists', 'more', 'history'].includes(v)) render();
  else if (v === 'list') {
    if (!S.curList || !S.lists.has(S.curList)) show('lists');
    else render();
  } else if (v === 'song' && k === 's' && ids.includes(S.cur)) render();
}

/* toute écriture de chanson ou de liste déclenche une comparaison */
{
  const put0 = DB.put.bind(DB),
    del0 = DB.del.bind(DB);
  DB.put = (st, ...a) => {
    if (st === 'songs' || st === 'lists') clSoon();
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

/* ---------- groupe : copies entre bibliothèques ---------- */
const inGroup = () => CL.grp.st === 'in';
const isGrp = x => !!x && x.grp === GROUP.id;
/* copie une chanson dans l'autre bibliothèque (nouvel identifiant) ; rend la copie */
async function copySongTo(s, toGroup) {
  const c = clone(strip(s));
  c.id = 's' + gid();
  c.created = Date.now();
  if (toGroup) c.grp = GROUP.id;
  else delete c.grp;
  await saveSong(c);
  return c;
}
function grpTag(x) {
  return isGrp(x) ? `<span class="tag grp">${esc(GROUP.name)}</span>` : '';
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
  return `${h}<p class="sm">Connecté avec <b>${esc(CL.user.email || CL.meta.email)}</b></p><p class="sm${CL.st === 'err' ? ' err' : ''}" style="margin-top:4px">${esc(line || '')}</p>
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
  b += `<p class="sm">Tu es membre${clIsAdmin() ? ' et admin' : ''} · ${plural(n, 'chanson')} partagée${n > 1 ? 's' : ''}. Pour partager une des tiennes : menu ⋯ de la chanson › Vers ${esc(GROUP.name)}.</p>`;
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
    if (!inGroup()) return toast(`Connecte-toi et rejoins ${GROUP.name} d’abord (Plus › Synchronisation)`);
    const c = await copySongTo(s, true);
    toast(`Copiée dans ${GROUP.name} : les membres la voient maintenant`);
    openSong(c.id);
  },
  tome: async () => {
    const s = cur();
    closeModal();
    const c = await copySongTo(s, false);
    toast('Copiée dans tes chansons : tu peux la personnaliser');
    openSong(c.id);
  },
  ltogrp: () => {
    const l = S.lists.get(S.curList);
    if (!l || !inGroup()) return;
    const mine = l.songIds.filter(id => S.songs.has(id) && !isGrp(S.songs.get(id))).length;
    ask(
      `Copier la liste « ${l.name} » dans ${GROUP.name} ?` +
        (mine
          ? ` ${plural(mine, 'chanson')} de tes chansons y ser${mine > 1 ? 'ont copiées' : 'a copiée'} aussi, pour que les membres les voient.`
          : ''),
      'Copier',
      async () => {
        const ids = [];
        for (const id of l.songIds) {
          const s = S.songs.get(id);
          if (!s) continue;
          ids.push(isGrp(s) ? id : (await copySongTo(s, true)).id);
        }
        const g = newList(l.name, true);
        g.songIds = ids;
        await saveList(g);
        S.curList = g.id;
        toast(`Liste copiée dans ${GROUP.name}`);
        show('list');
      },
      false
    );
  },
  slib: b => {
    S.lib = b.dataset.l;
    rSearch();
  }
});
