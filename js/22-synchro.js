/* ---------- synchronisation en ligne (Firebase) ----------
   Chacun se connecte avec son compte Google. Ses chansons et ses listes sont copiées dans Firestore :
     users/{uid}/songs/{id}   et   users/{uid}/lists/{id}
   Chaque document : { j: la chanson ou la liste en JSON, u: date de modification, d: true si supprimée }.
   Une suppression laisse une « pierre tombale » (d: true) pour que les autres appareils la suivent.

   L'app reste d'abord locale (IndexedDB) : Firestore n'est qu'une copie partagée entre appareils.
   Pour chaque chanson, l'app retient la dernière version qu'elle sait identique en ligne (« base »,
   meta › cloud). En comparant appareil, en ligne et base :
     - seul l'appareil a changé  → on envoie ;
     - seul l'en-ligne a changé  → on reprend ;
     - les deux ont changé       → la plus récente gagne, l'autre est gardée dans l'historique des versions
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
const CL = {
  st: 'off', // off | load | sync | ok | offline | err
  init: null,
  auth: null,
  fs: null,
  user: null,
  meta: { uid: '', email: '', on: false, b: { s: {}, l: {} } },
  R: { s: new Map(), l: new Map() },
  ready: { s: false, l: false },
  unsub: [],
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
      CL.meta = { uid: '', email: '', on: false, ...m };
      CL.meta.b = { s: { ...((m.b && m.b.s) || {}) }, l: { ...((m.b && m.b.l) || {}) } };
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

/* ---------- connexion ---------- */
function cloudUser(u) {
  for (const f of CL.unsub) f();
  CL.unsub = [];
  CL.R = { s: new Map(), l: new Map() };
  CL.ready = { s: false, l: false };
  CL.user = u || null;
  if (!u) {
    if (CL.meta.on) {
      CL.meta.on = false;
      clSaveMeta();
    }
    clState('off');
    return;
  }
  if (CL.meta.uid !== u.uid) CL.meta.b = { s: {}, l: {} };
  CL.meta.uid = u.uid;
  CL.meta.email = u.email || '';
  CL.meta.on = true;
  clSaveMeta();
  clState('sync');
  const user = CL.fs.collection('users').doc(u.uid);
  for (const [k, col] of [
    ['s', 'songs'],
    ['l', 'lists']
  ])
    CL.unsub.push(
      user.collection(col).onSnapshot(
        { includeMetadataChanges: true },
        snap => clSnap(k, snap),
        e => clFail(e)
      )
    );
}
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
function clSnap(k, snap) {
  const ids = [];
  for (const ch of snap.docChanges({ includeMetadataChanges: true })) {
    const d = ch.doc;
    if (d.metadata.hasPendingWrites) continue;
    if (ch.type === 'removed') CL.R[k].delete(d.id);
    else {
      const x = d.data() || {};
      CL.R[k].set(d.id, { j: typeof x.j === 'string' ? x.j : '', u: +x.u || 0, d: x.d === true });
    }
    ids.push(d.id);
  }
  if (snap.metadata.fromCache) {
    // pas encore de réponse du serveur : on attend avant de comparer, pour ne rien prendre pour une suppression
    if (!CL.ready[k]) return clState('offline');
  } else {
    CL.at = Date.now();
    if (CL.st === 'offline') CL.st = 'sync';
  }
  const first = !CL.ready[k];
  CL.ready[k] = true;
  clQueue(k, first ? null : ids);
}

/* ---------- comparaison et fusion ---------- */
const clLocal = k => (k === 's' ? S.songs : S.lists);
function clQueue(k, ids) {
  CL.chain = CL.chain.then(() => clRec(k, ids)).catch(e => console.error(e));
  return CL.chain;
}
/* après une modification locale : on compare tout, un peu plus tard (les saisies s'enchaînent) */
function clSoon() {
  if (!CL.user) return;
  clearTimeout(CL.t);
  CL.t = setTimeout(() => {
    if (CL.ready.s) clQueue('s', null);
    if (CL.ready.l) clQueue('l', null);
  }, 1500);
}
function normList(l0) {
  if (!l0 || typeof l0 !== 'object' || typeof l0.id !== 'string' || !/^[\w-]{1,60}$/.test(l0.id)) return null;
  return {
    id: l0.id,
    name: String(l0.name || 'Liste').slice(0, 60),
    songIds: Array.isArray(l0.songIds) ? l0.songIds.filter(x => typeof x === 'string').slice(0, 2000) : [],
    created: +l0.created > 0 ? +l0.created : Date.now(),
    updated: +l0.updated > 0 ? +l0.updated : Date.now()
  };
}
function clParse(k, id, r) {
  let o;
  try {
    o = JSON.parse(r.j);
  } catch (e) {
    return null;
  }
  const x = k === 's' ? normalizeSong(o) : normList(o);
  if (!x || x.id !== id) return null;
  x.updated = r.u;
  return x;
}
async function clRec(k, ids) {
  if (!CL.user || !CL.ready[k]) return;
  const loc = clLocal(k),
    B = CL.meta.b[k],
    R = CL.R[k];
  if (!ids) ids = new Set([...loc.keys(), ...R.keys(), ...Object.keys(B)]);
  const touched = [];
  for (const id of ids) {
    if (CL.fly.has(k + id)) continue;
    const L = loc.get(id),
      r = R.get(id),
      b = B[id];
    if (!r) {
      if (L) clPush(k, id, L);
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
    if (lc && !rc) clPush(k, id, L);
    else if (!lc && rc) {
      if (await clTake(k, id, r, L)) touched.push(id);
    } else if (!L) {
      // supprimée ici, modifiée ailleurs : la modification l'emporte
      if (await clTake(k, id, r, L)) touched.push(id);
    } else if (rs === 0 || ls > rs) {
      // modifiée ici, supprimée ou modifiée plus tôt ailleurs : on envoie la nôtre, l'autre va dans l'historique
      if (k === 's' && rs) {
        const o = clParse(k, id, r);
        if (o) await addVersion(o);
        CL.conf++;
      }
      clPush(k, id, L);
    } else {
      if (await clTake(k, id, r, L)) touched.push(id);
      if (k === 's') CL.conf++;
    }
  }
  clSaveMeta();
  if (CL.st !== 'err') clState(CL.fly.size ? 'sync' : navigator.onLine ? 'ok' : 'offline');
  if (touched.length) clApplied(k, touched);
}
/* reprend la version en ligne */
async function clTake(k, id, r, L) {
  const B = CL.meta.b[k];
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
  const x = clParse(k, id, r);
  if (!x) return false; // document illisible : on l'ignore
  if (k === 's') {
    if (L) {
      await addVersion(L); // la version de l'appareil reste récupérable dans l'historique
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
  return true;
}
/* envoie la version de l'appareil (ou la suppression) */
function clPush(k, id, L) {
  // p : la date de la version en ligne qu'on remplace. Les règles Firestore refusent l'écriture si la
  // version en ligne a changé entre-temps (écriture partie hors ligne, par exemple) : on recompare alors.
  const r0 = CL.R[k].get(id),
    p0 = r0 ? r0.u : 0;
  const data = L
    ? { j: JSON.stringify(k === 's' ? strip(L) : L), u: +L.updated || 1, d: false, p: p0 }
    : { j: '', u: Math.max(Date.now(), p0 + 1), d: true, p: p0 };
  const ref = CL.fs
    .collection('users')
    .doc(CL.user.uid)
    .collection(k === 's' ? 'songs' : 'lists')
    .doc(id);
  const key = k + id,
    uid = CL.user.uid;
  CL.fly.add(key);
  ref.set(data).then(
    () => {
      CL.fly.delete(key);
      if (!CL.user || CL.user.uid !== uid) return;
      CL.R[k].set(id, data);
      CL.meta.b[k][id] = data.d ? 0 : data.u;
      CL.at = Date.now();
      clSaveMeta();
      if (!CL.fly.size && CL.st !== 'err') clState('ok');
      // modifiée entre-temps ? on recompare
      const L2 = clLocal(k).get(id);
      if ((L2 ? +L2.updated : 0) !== CL.meta.b[k][id]) clSoon();
    },
    e => {
      CL.fly.delete(key);
      if (e && e.code === 'permission-denied')
        // refus : soit la version en ligne a changé (on recompare), soit les règles sont fausses
        setTimeout(() => {
          const r1 = CL.R[k].get(id);
          if ((r1 ? r1.u : 0) !== p0) clSoon();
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
            ' chansons modifiées sur deux appareils : la plus récente est gardée, l’autre est dans l’historique des versions'
        : 'Chanson modifiée sur deux appareils : la plus récente est gardée, l’autre est dans l’historique des versions'
    );
    CL.conf = 0;
  }
  const v = S.view;
  if (['search', 'lists', 'more', 'history'].includes(v)) render();
  else if (v === 'list') {
    if (!S.curList || !S.lists.has(S.curList)) show('lists');
    else render();
  } else if (v === 'song' && k === 's' && ids.includes(S.cur)) render();
  if (v === 'search') {
    const st = $('#st');
    if (st && st.textContent) st.textContent = plural(S.songs.size, 'chanson') + ' sur ce téléphone';
  }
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

/* ---------- carte « Synchronisation » de la page Plus ---------- */
function cloudCardHTML() {
  if (!CLOUD_ON) return '';
  const h = '<div class="card2" id="clcard"><h2>Synchronisation</h2>';
  if (!CL.user) {
    if (!CL.auth) cloudInit().then(clRefresh);
    const busy = !CL.auth && CL.st !== 'err';
    return `${h}<p class="sm">Connecte-toi avec ton compte Google pour retrouver tes chansons et tes listes sur tous tes appareils. Elles restent aussi sur cet appareil et l’app marche toujours sans réseau.</p>${CL.st === 'err' ? `<p class="err">Problème : ${esc(CL.err)}</p>` : ''}<button class="btn acc" style="margin-top:10px" data-a="clin"${busy ? ' disabled' : ''}>${busy ? 'Chargement…' : 'Se connecter avec Google'}</button></div>`;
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
  <div class="row" style="margin-top:10px"><button class="btn" data-a="clnow">${ic('refresh')}Synchroniser</button><button class="btn" data-a="clout">Se déconnecter</button></div></div>`;
}
function clRefresh() {
  const c = $('#clcard');
  if (c) c.outerHTML = cloudCardHTML();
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
    clQueue('s', null);
    clQueue('l', null).then(() => toast('Synchronisation faite'));
  }
});
