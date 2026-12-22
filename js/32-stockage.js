/* ---------- données sur cet appareil : mode « en ligne seulement » (specs 4.1, § 3 ; specs 5.0, § 9.4) ----------
   Réglage par appareil S.prefs.dataMode, lu avant l'ouverture des données :
     - 'full' (défaut, « Tout sur l'appareil ») : tout est sur l'appareil ;
     - 'groups' (en ligne seulement, synchro perso désactivée) : les groupes et le catalogue sont lus en ligne,
       la bibliothèque perso reste sur l'appareil ;
     - 'online' (en ligne seulement, synchro perso activée) : la bibliothèque perso aussi est lue en ligne.

   Place d'un espace sur l'appareil (stoPlace) :
     - 'disk' : tout l'espace est gardé sur le disque (IndexedDB), comme avant ;
     - 'keep' : groupes et catalogue en ligne seulement (et le catalogue en mode « Tout sur l'appareil » quand « Garder le
       catalogue officiel sur cet appareil » est décoché, S.prefs.offKeep === false, specs 5.0 § 10.1) :
       seules restent sur le disque les chansons d'une liste, suivies par un renvoi, ouvertes en onglet ou
       ouvertes ces STO_DAYS derniers jours, et toutes les listes de l'espace. Le reste est lu en ligne à
       l'ouverture et gardé en mémoire ;
     - 'mem' : rien sur le disque (la bibliothèque perso en mode 'online').

   Stockage mixte (DB.mix, js/00-noyau.js) dès qu'un espace n'est pas 'disk' : DB.mem contient toutes les
   chansons, listes et versions ; chaque écriture va en mémoire, et aussi sur le disque si l'élément doit y être
   (stoDisk). Les clés de meta sont soit sur le disque, soit en mémoire (stoMetaDisk) : les bases et copies en
   ligne « cb:… » et « cr:… » d'un espace qui n'est pas 'disk' restent en mémoire ; en mode 'online', tout ce
   qui n'est pas dans STO_DISK aussi. Dans meta › cloud, un espace qui n'est pas 'disk' ne garde que les dates
   de base des éléments présents sur le disque, sans date serveur ni index : un élément absent du disque ne
   passe jamais pour une suppression faite sur l'appareil.

   Copie compressée (specs 5.5, § 6.1, Q2) : pour chaque espace qui n'est pas 'disk', un seul enregistrement
   meta › oc:{lb} sur le disque = { v, uid, su: { s, l }, w: date d'écriture, z: gzip de { v, s: [...], l: [...] } }
   au format des paquets ([id, u, j, by, lk?], j = 0 pour une pierre tombale). Il est écrit après une lecture
   réussie (au plus une fois par minute, tout de suite quand l'app passe en arrière-plan). À l'ouverture,
   stoBootMeta le remet dans CL.R[lb] et CL.meta.su[lb] : l'écoute ne demande que ce qui a changé depuis
   (su >= w), comme pour un espace complet, au lieu de relire les paquets puis tout ce qui a changé depuis eux.
   Les chansons restent hors de la base songs d'IndexedDB. Effacée par la déconnexion, par un changement de
   compte, par le passage en mode « tout sur l'appareil » et quand l'espace est quitté.

   File d'envoi (meta › pending), pour les éléments qui ne vivent qu'en mémoire : un élément y entre dès qu'il
   est enregistré sur l'appareil et diffère de la version en ligne connue, avec son JSON complet et la base de
   chaque bibliothèque (date et JSON de la dernière version identique en ligne). Il en sort quand Firestore a
   confirmé l'envoi (ou quand l'appareil reprend la version en ligne). À l'ouverture connectée, la file est
   rejouée : l'élément et sa base sont remis en mémoire, et la synchro applique ses règles habituelles. */
const STO_DISK = ['prefs', 'cloud', 'pending'];
const STO_DAYS = 30; // « ouvertes récemment » : chansons gardées sur l'appareil en mode en ligne seulement
const STO = {
  mode: 'full', // S.prefs.dataMode, fixé à l'ouverture (et par les bascules)
  ok: true, // S.prefs.offKeep (garder le catalogue officiel), fixé à l'ouverture et par stoReplace
  dk: { songs: new Set(), lists: new Set(), versions: new Set() }, // identifiants présents sur le disque
  read: false, // la lecture en ligne de l'ouverture est finie : on sait ce qui peut quitter le disque
  inl: null, // familles et chansons des listes et des renvois (cache de stoKept)
  inlAt: 0,
  pt: 0, // rangement différé (stoPruneSoon)
  pend: new Map(), // 'k:id' → { k, id, at, x: élément ou null (supprimé), b: { me?: {u, j}, g?: {u, j} } }
  gate: '', // écran qui couvre l'app : '' | load | off | welcome
  out: false, // déconnexion demandée : tout est effacé
  leave: false, // rechargement voulu (bascule, déconnexion) : pas d'avertissement
  ask: false, // carte « Garder une copie… » de la première connexion sur un ordinateur
  t: 0,
  // copie compressée par espace (meta › oc:{lb}) : minuteries, dernière écriture, espaces à réécrire, tailles
  oc: { t: {}, at: {}, has: {}, dirty: new Set(), size: {} }
};
Object.assign(ICONS, {
  cloud: 'M7 19h10.5a4.5 4.5 0 0 0 .6-8.96A6.5 6.5 0 0 0 5.6 9.6 4.75 4.75 0 0 0 7 19z'
});
const stoWait = ms => new Promise(r => setTimeout(r, ms));
const stoMo = n =>
  Math.max(0.1, n / 1048576)
    .toFixed(1)
    .replace('.', ',') + ' Mo';
const stoNum = n => n.toLocaleString('fr-FR');
const stoModeOk = m => (m === 'online' || m === 'groups' ? m : 'full');

/* ---------- place de chaque espace et de chaque élément ---------- */
function stoPlace(lb, mode = STO.mode, ok = STO.ok) {
  if (lb === 'me') return mode === 'online' ? 'mem' : 'disk';
  if (mode !== 'full') return 'keep';
  return lb === 'officiel' && !ok ? 'keep' : 'disk';
}
/* faut-il le stockage mixte ? */
const stoMixNeeded = (mode = STO.mode, ok = STO.ok) => mode !== 'full' || !ok;
/* familles et chansons gardées par une liste ou suivies par un renvoi (recalculé au plus une fois par seconde) */
function stoInl() {
  const now = Date.now();
  if (STO.inl && now - STO.inlAt < 1000) return STO.inl;
  const o = new Set();
  for (const l of S.lists.values()) for (const f of l.songIds || []) o.add(f);
  for (const r of S.refs.values()) if (r && r.ref && r.ref.id) o.add(r.ref.id);
  STO.inl = o;
  STO.inlAt = now;
  return o;
}
/* une chanson d'un espace 'keep' reste-t-elle sur l'appareil ? */
function stoKept(s) {
  if (!s || s._demo) return false;
  if (+s.opened > Date.now() - STO_DAYS * DAY) return true;
  if (S.tabs.some(t => t.id === s.id)) return true;
  const L = stoInl();
  return L.has(s.id) || L.has(famOf(s.id));
}
/* l'élément v du magasin st doit-il être sur le disque ? */
function stoWant(st, v, mode = STO.mode, ok = STO.ok) {
  if (!v) return false;
  if (st === 'versions') return stoPlace(spaceOf(v.snap), mode, ok) === 'disk';
  const pl = stoPlace(spaceOf(v), mode, ok);
  if (pl !== 'keep') return pl === 'disk';
  if (st === 'lists') return true;
  // avant la fin de la lecture en ligne, les listes ne sont peut-être pas toutes là : rien ne quitte le disque
  return stoKept(v) || (!STO.read && mode === STO.mode && STO.dk.songs.has(v.id));
}
/* une clé de meta va-t-elle sur le disque ? */
function stoMetaDisk(k, mode = STO.mode, ok = STO.ok) {
  if (STO_DISK.includes(k) || (typeof k === 'string' && k.startsWith('oc:'))) return true;
  const m = typeof k === 'string' && /^c[rb]:([^:]+):/.exec(k);
  if (m) return stoPlace(m[1], mode, ok) === 'disk';
  return mode !== 'online';
}
/* écrit (ou retire) sur le disque l'élément key du magasin st, en stockage mixte */
function stoDisk(st, key, v) {
  if (!DB.db) return Promise.resolve();
  const D = STO.dk[st];
  if (v && stoWant(st, v)) {
    D.add(key);
    return DB.tx(st, 'readwrite', s => s.put(v));
  }
  if (!D.has(key)) return Promise.resolve();
  D.delete(key);
  return DB.tx(st, 'readwrite', s => s.delete(key));
}
/* état du compte tel qu'il est gardé sur le disque : un espace qui n'est pas 'disk' ne garde que les dates de
   base des éléments présents sur le disque, sans date serveur ni index des documents en ligne */
function stoCloudOut(m) {
  const o = { ...m, b: {}, su: {}, rx: {} },
    pick = (X, D) => Object.fromEntries(Object.entries(X || {}).filter(([id]) => D.has(id)));
  for (const lb of new Set([
    ...Object.keys(m.b || {}),
    ...Object.keys(m.su || {}),
    ...Object.keys(m.rx || {})
  ])) {
    const pl = stoPlace(lb);
    if (pl === 'disk') {
      if (m.b && m.b[lb]) o.b[lb] = m.b[lb];
      if (m.su && m.su[lb]) o.su[lb] = m.su[lb];
      if (m.rx && m.rx[lb]) o.rx[lb] = m.rx[lb];
    } else if (pl === 'keep' && m.b && m.b[lb])
      o.b[lb] = { s: pick(m.b[lb].s, STO.dk.songs), l: pick(m.b[lb].l, STO.dk.lists) };
  }
  return o;
}

/* ---------- ouverture ---------- */
/* avant la lecture des données : passe en stockage mixte si le réglage le demande, retire du disque ce qui
   ne doit pas y être et remet en mémoire les éléments de la file d'envoi */
async function stoBoot() {
  if (!DB.db || !CLOUD_ON) return false;
  let p = null;
  try {
    p = await DB.get('meta', 'prefs');
  } catch (e) {}
  STO.mode = stoModeOk(p && p.dataMode);
  STO.ok = !(p && p.offKeep === false);
  // copies compressées des espaces maintenant gardés en entier sur le disque : inutiles
  await stoOcDrop(lb => stoPlace(lb) === 'disk');
  if (!stoMixNeeded()) return false;
  await stoMixStart();
  let pend = null;
  try {
    pend = await DB.get('meta', 'pending');
  } catch (e) {}
  for (const e of Array.isArray(pend) ? pend : []) {
    if (!e || (e.k !== 's' && e.k !== 'l') || typeof e.id !== 'string') continue;
    STO.pend.set(e.k + ':' + e.id, e);
    if (e.x && typeof e.x === 'object' && e.x.id === e.id)
      DB.mem[e.k === 's' ? 'songs' : 'lists'].set(e.id, e.x);
  }
  return true;
}
/* passe en stockage mixte : le disque est relu en mémoire, puis ce qui ne doit plus y être en est retiré
   (les chansons gardées d'un espace 'keep' n'en partent qu'après la lecture en ligne : stoPrune) */
async function stoMixStart() {
  DB.online = STO.mode === 'online';
  if (DB.mix) return;
  const mem = { songs: new Map(), lists: new Map(), versions: new Map(), meta: new Map() };
  for (const st of ['songs', 'lists', 'versions']) {
    let all = [];
    try {
      all = (await DB.tx(st, 'readonly', s => s.getAll())) || [];
    } catch (e) {}
    for (const v of all) {
      const key = st === 'versions' ? v.vid : v.id;
      mem[st].set(key, v);
      STO.dk[st].add(key);
    }
  }
  DB.mem = mem;
  DB.mix = true;
  await stoPrune();
}
/* range le disque selon la place de chaque élément : écrit ce qui doit y être, retire le reste ; déplace les
   clés de meta entre le disque et la mémoire */
async function stoPrune() {
  if (!DB.mix || !DB.db) return;
  STO.inl = null;
  try {
    for (const st of ['songs', 'lists', 'versions']) {
      const D = STO.dk[st],
        put = [],
        del = [];
      for (const [key, v] of DB.mem[st]) {
        const w = stoWant(st, v);
        if (w) put.push(v);
        else if (D.has(key)) del.push(key);
      }
      // élément retiré de la mémoire mais resté sur le disque (ne devrait pas arriver)
      for (const key of D) if (!DB.mem[st].has(key)) del.push(key);
      const nw = put.filter(v => !D.has(st === 'versions' ? v.vid : v.id));
      if (nw.length || del.length)
        await DB.tx(st, 'readwrite', s => {
          for (const v of nw) s.put(v);
          for (const key of del) s.delete(key);
        });
      for (const v of nw) D.add(st === 'versions' ? v.vid : v.id);
      for (const key of del) D.delete(key);
    }
    const keys = (await DB.tx('meta', 'readonly', s => s.getAllKeys())) || [],
      toMem = keys.filter(k => !stoMetaDisk(k)),
      toDisk = [...DB.mem.meta.keys()].filter(k => stoMetaDisk(k));
    if (toMem.length) {
      const vals = await Promise.all(toMem.map(k => DB.tx('meta', 'readonly', s => s.get(k))));
      toMem.forEach((k, i) => {
        if (!DB.mem.meta.has(k)) DB.mem.meta.set(k, vals[i]);
      });
    }
    if (toMem.length || toDisk.length)
      await DB.tx('meta', 'readwrite', s => {
        for (const k of toMem) s.delete(k);
        for (const k of toDisk) s.put(DB.mem.meta.get(k), k);
      });
    for (const k of toDisk) DB.mem.meta.delete(k);
    const c = await DB.tx('meta', 'readonly', s => s.get('cloud'));
    if (c && typeof c === 'object') await DB.tx('meta', 'readwrite', s => s.put(stoCloudOut(c), 'cloud'));
  } catch (e) {
    console.error(e);
  }
}
/* rangement différé : après une liste modifiée, une chanson ouverte, un renvoi… */
function stoPruneSoon() {
  if (!DB.mix || !STO.read) return;
  clearTimeout(STO.pt);
  STO.pt = setTimeout(() => {
    stoPrune().then(() => {
      if (typeof clSaveMeta === 'function') clSaveMeta();
    });
  }, 1500);
}
/* après la lecture de meta › cloud (js/22-synchro.js) : un espace qui n'est pas 'disk' ne garde que les bases
   des éléments présents sur le disque ; sa copie en ligne connue et sa date serveur viennent de la copie
   compressée (sinon il est relu en entier) ; les bases des éléments en attente sont reprises de la file */
async function stoBootMeta() {
  const M = CL.meta;
  for (const lb of new Set([...LIBS, ...Object.keys(M.b || {})])) {
    const pl = stoPlace(lb);
    if (pl === 'disk') continue;
    M.su[lb] = { s: null, l: null };
    M.rx[lb] = { s: {}, l: {} };
    if (LIBS.includes(lb)) await stoOcLoad(lb);
    const B = M.b[lb] || { s: {}, l: {} };
    M.b[lb] = { s: {}, l: {} };
    if (pl === 'keep')
      for (const k of ['s', 'l']) {
        const D = STO.dk[k === 's' ? 'songs' : 'lists'];
        for (const [id, u] of Object.entries(B[k] || {})) if (D.has(id)) M.b[lb][k][id] = u;
      }
  }
  for (const e of STO.pend.values())
    for (const lb of LIBS) {
      const b = e.b && e.b[lb];
      if (!b || !(+b.u >= 0) || stoPlace(lb) === 'disk') continue;
      clEnsure(lb);
      CL.meta.b[lb][e.k][e.id] = +b.u;
      if (typeof b.j === 'string') clBaseSet(lb, e.k, e.id, b.j);
    }
  if (DB.online && !CL.meta.on) stoGate('welcome');
}
/* écran d'attente du démarrage (appelé par js/17-demarrage.js) */
function stoBootGate() {
  if (!DB.online) return;
  stoGate(navigator.onLine ? 'load' : 'off');
}

/* ---------- file d'envoi ---------- */
/* bibliothèques dont les éléments peuvent ne vivre qu'en mémoire */
const stoLibsMem = () => LIBS.filter(lb => stoPlace(lb) !== 'disk');
/* l'élément x est-il identique en ligne, dans la bibliothèque où il vit ? (mêmes critères que clRec :
   même date, ou même contenu) */
function stoSame(k, x) {
  for (const lb of LIBS) {
    if (!inLib(x, lb, k)) continue;
    const r = CL.R[lb] && CL.R[lb][k].get(x.id);
    if (!r || r.d) return false;
    if ((+x.updated || 1) !== r.u && r.j !== clJSON(lb, k, x)) return false;
  }
  return true;
}
/* un élément vient d'être enregistré (v) ou supprimé (null) sur l'appareil : il entre dans la file s'il
   diffère de l'en-ligne et vit dans un espace qui n'est pas gardé en entier sur le disque, il en sort sinon */
function stoTouch(k, id, v) {
  if (!DB.mix || typeof id !== 'string') return;
  if (k === 'l') stoPruneSoon();
  const key = k + ':' + id,
    x = v ? (k === 's' ? S.songs : S.lists).get(id) || v : null,
    libs = stoLibsMem(),
    need = x
      ? stoPlace(spaceOf(x)) !== 'disk' && !stoSame(k, x)
      : libs.some(lb => {
          const r = CL.R[lb] && CL.R[lb][k].get(id);
          return !!r && !r.d;
        });
  if (need) {
    const b = {};
    for (const lb of libs) {
      const u = CL.meta.b[lb] && CL.meta.b[lb][k][id];
      if (u !== undefined) b[lb] = { u, j: CLB.get(clBKey(lb, k, id)) || null };
    }
    STO.pend.set(key, { k, id, at: Date.now(), x: x ? (k === 's' ? strip(clone(x)) : clone(x)) : null, b });
  } else if (!STO.pend.delete(key)) return;
  stoSave();
}
function stoSave() {
  DB.put('meta', [...STO.pend.values()], 'pending').catch(e => console.error(e));
  plusFootRefresh();
}
/* après une réponse du serveur : l'élément est-il maintenant identique en ligne ? */
function stoRecheck(k, id) {
  if (!DB.mix || !STO.pend.has(k + ':' + id)) return;
  const x = (k === 's' ? S.songs : S.lists).get(id);
  stoTouch(k, id, x || null);
}
function stoRecheckAll(k) {
  if (!DB.mix) return;
  for (const e of [...STO.pend.values()]) if (e.k === k) stoRecheck(k, e.id);
}
/* compte changé : la file appartenait à l'autre compte, on la retire de l'appareil */
function stoDropPending() {
  for (const e of STO.pend.values()) {
    (e.k === 's' ? S.songs : S.lists).delete(e.id);
    DB.mem[e.k === 's' ? 'songs' : 'lists'].delete(e.id);
  }
  STO.pend.clear();
  stoSave();
}
addEventListener('beforeunload', e => {
  if (!DB.mix || !STO.pend.size || STO.leave) return;
  e.preventDefault();
  e.returnValue = 'Des modifications ne sont pas encore envoyées';
});

/* ---------- écrans qui couvrent l'app : chargement, hors ligne, bienvenue ---------- */
function stoGate(st) {
  if (st === 'load' && STO.gate !== 'load') {
    clearTimeout(STO.t);
    // pas de réponse du serveur au bout de 30 s : on le dit
    STO.t = setTimeout(() => {
      if (STO.gate === 'load') stoGate('off');
    }, 30000);
  }
  STO.gate = st;
  let g = $('#stogate');
  document.body.classList.toggle('stog', !!st);
  if (!st) {
    if (g) g.remove();
    return;
  }
  if (!g) {
    document.body.insertAdjacentHTML('beforeend', '<div id="stogate" role="dialog" aria-modal="true"></div>');
    g = $('#stogate');
  }
  const n = STO.pend.size,
    pend = n
      ? `<p class="sm stopn">${plural(n, 'modification')} en attente : ${n > 1 ? 'elles partiront' : 'elle partira'} à la prochaine ouverture connectée.</p>`
      : '';
  let h = '';
  if (st === 'load')
    h = `<div class="stosk" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div><p class="stot" role="status">Chargement de ta bibliothèque…</p><p class="sm">Mode en ligne seulement</p>`;
  else if (st === 'off') {
    const kn = [...S.songs.values()].filter(x => STO.dk.songs.has(x.id)).length;
    h = `<span class="stoic">${ic('cloud')}</span><p class="stot">Hors ligne : en mode en ligne seulement, ${kn ? 'seules les chansons gardées sont' : 'tes chansons ne sont pas'} sur ${esc(DEVICE)}.</p>${kn ? `<p class="sm">${plural(kn, 'chanson')} de tes groupes et du catalogue : celles de tes listes et celles ouvertes ces ${STO_DAYS} derniers jours.</p>` : ''}${CL.st === 'err' && CL.err ? `<p class="sm">Problème : ${esc(CL.err)}</p>` : ''}${pend}<div class="stob"><button class="btn acc" data-a="storetry">${ic('refresh')}Réessayer</button>${kn ? `<button class="btn" data-a="stokept">Ouvrir les chansons gardées</button>` : ''}</div>`;
  } else {
    if (!CL.auth && CLOUD_ON)
      cloudInit().then(() => {
        if (STO.gate === 'welcome') stoGate('welcome');
      });
    const busy = !CL.auth && CL.st !== 'err';
    h = `<span class="stoic">${ic('cloud')}</span><h1>Mélod’Book</h1><p class="stot">En ligne seulement : rien n’est gardé sur ${esc(DEVICE)}.</p><p class="sm">Connecte-toi pour lire tes chansons en ligne.</p>${CL.st === 'err' && CL.err ? `<p class="sm err">Problème : ${esc(CL.err)}</p>` : ''}${pend}<div class="stob"><button class="btn acc" data-a="clin"${busy ? ' disabled' : ''}>${busy ? 'Chargement…' : 'Se connecter avec Google'}</button><button class="btn" data-a="lkask"${busy ? ' disabled' : ''}>${ic('link')}Utiliser une adresse e-mail</button></div><div class="stonc"><button class="btn" data-a="stofull">Utiliser l’app sans compte</button><p class="sm">Tes chansons seront gardées sur ${esc(DEVICE)} et l’app marchera sans réseau. Tu pourras te connecter plus tard.</p></div>`;
  }
  g.className = 'sto-' + st;
  g.innerHTML = `<div class="stogc">${h}</div>`;
}
/* toutes les écoutes ont répondu (clOpenDone) : la synchro a fini de comparer, on montre l'app */
function stoOpened() {
  if (!DB.mix) return;
  // on sait maintenant tout ce que l'appareil doit garder : le reste quitte le disque
  setTimeout(
    () =>
      CL.chain.then(() => {
        STO.read = true;
        stoPruneSoon();
      }),
    0
  );
  if (!DB.online || STO.gate !== 'load') return;
  setTimeout(
    () =>
      CL.chain.then(() => {
        if (STO.gate !== 'load') return;
        clearTimeout(STO.t);
        stoGate('');
        stoRestore();
        render();
      }),
    0
  );
}
/* la synchro ne répond pas : écran Hors ligne pendant le chargement */
function stoState(st) {
  if (DB.online && STO.gate === 'load' && (st === 'offline' || st === 'err')) stoGate('off');
  else if (DB.online && STO.gate === 'off' && CL.st === 'err') stoGate('off');
}
/* dernière vue : les onglets ouverts sont gardés pour la session de l'onglet (identifiants seulement) */
function stoTabsKeep(t) {
  if (!DB.online) return;
  try {
    sessionStorage.setItem('sb.tabs', JSON.stringify(t));
  } catch (e) {}
}
function stoRestore() {
  if (S.tabs.length) return;
  let t = null;
  try {
    t = JSON.parse(sessionStorage.getItem('sb.tabs') || 'null');
  } catch (e) {}
  if (!t || !Array.isArray(t.tabs)) return;
  S.tabs = t.tabs.filter(x => x && S.songs.has(x.id)).map(x => ({ id: x.id, pin: !!x.pin, y: 0 }));
  S.cur = S.tabs.some(x => x.id === t.cur) ? t.cur : (S.tabs[0] || {}).id || null;
}
/* sans session Google : écran de bienvenue ; après « Se déconnecter » : tout disparaît de l'appareil (mode
   'online' ; en mode 'groups', la bibliothèque perso et les chansons gardées restent, comme en mode « Tout sur l'appareil ») */
function stoSignedOut() {
  if (!DB.online) return;
  if (!STO.out) return stoGate('welcome');
  STO.pend.clear();
  S.songs.clear();
  S.lists.clear();
  stoOcDrop();
  for (const m of Object.values(DB.mem)) m.clear();
  for (const D of Object.values(STO.dk)) D.clear();
  for (const st of ['songs', 'lists', 'versions']) DB.tx(st, 'readwrite', s => s.clear()).catch(() => {});
  CL.meta = { ...CL.meta, uid: '', email: '', on: false, acct: null, hAt: {}, at: 0, purge: 0 };
  STO.leave = true;
  Promise.all([DB.put('meta', [], 'pending'), DB.put('meta', stoCloudOut(clone(CL.meta)), 'cloud')])
    .catch(() => {})
    .then(() => location.reload());
}

/* ---------- copie compressée de chaque espace lu en ligne (specs 5.5, § 6.1, Q2) ---------- */
const OC_V = 1,
  OC_MIN = 60000, // au plus une écriture par minute et par espace
  OC_AGE = 60 * DAY; // au-delà, la copie est ignorée (les pierres tombales sont effacées en ligne après 90 jours)
const ocKey = lb => 'oc:' + lb;
const stoOcOn = lb => DB.mix && !!DB.db && PK_GZ && stoPlace(lb) !== 'disk';
/* remet la copie compressée de lb dans CL.R et CL.meta.su ; sans copie valable, rien ne change */
async function stoOcLoad(lb) {
  if (!stoOcOn(lb)) return false;
  let o = null;
  try {
    o = await DB.tx('meta', 'readonly', s => s.get(ocKey(lb)));
  } catch (e) {}
  if (!o) return false;
  const ts = w => (Array.isArray(w) && w.length === 2 && w.every(Number.isFinite) ? w : null);
  try {
    const su = o.su || {};
    if (o.v !== OC_V || o.uid !== CL.meta.uid || !(Date.now() - o.w < OC_AGE) || !ts(su.s) || !ts(su.l))
      throw new Error('copie périmée');
    const z = o.z instanceof Uint8Array ? o.z : new Uint8Array(o.z);
    const x = JSON.parse(await pkUnzip(z));
    if (!x || x.v !== OC_V) throw new Error('copie illisible');
    const E = {};
    for (const k of ['s', 'l']) {
      if (!Array.isArray(x[k])) throw new Error('copie illisible');
      E[k] = [];
      for (const e of x[k]) {
        if (!Array.isArray(e) || typeof e[0] !== 'string' || !Number.isFinite(e[1])) throw new Error('entrée');
        const dead = e[2] === 0;
        if (!dead && typeof e[2] !== 'string') throw new Error('entrée');
        E[k].push([e[0], { j: dead ? '' : e[2], u: e[1], d: dead, by: e[3], lk: e[4] === 1 }]);
      }
    }
    // comme après les paquets (clPackLoad) : l'index des documents en ligne suit (clFlush)
    clEnsure(lb);
    CL.R[lb] = { s: new Map(), l: new Map() };
    for (const k of ['s', 'l']) for (const [id, r] of E[k]) clRPut(lb, k, id, r);
    CL.meta.su[lb] = { s: ts(su.s), l: ts(su.l) };
    CL.rl[lb] = true;
    STO.oc.has[lb] = true; // la première écriture de la session n'attend pas la minute
    STO.oc.size[lb] = z.byteLength;
    return true;
  } catch (e) {
    console.warn('copie compressée ignorée', lb, e && e.message);
    DB.tx('meta', 'readwrite', s => s.delete(ocKey(lb))).catch(() => {});
    return false;
  }
}
/* une lecture a réussi (clSnap) : la copie de lb sera réécrite, au plus une fois par minute */
function stoOcSoon(lb) {
  if (!stoOcOn(lb) || STO.out) return;
  if (!STO.oc.has[lb]) STO.oc.dirty.add(lb); // pas encore de copie
  if (STO.oc.t[lb] || !STO.oc.dirty.has(lb)) return;
  const wait = Math.max(1500, (STO.oc.at[lb] || 0) + OC_MIN - Date.now());
  STO.oc.t[lb] = setTimeout(() => {
    STO.oc.t[lb] = 0;
    stoOcSave(lb);
  }, wait);
}
/* écrit la copie de lb : la copie en ligne connue et sa date serveur, prises ensemble (clSnap les change d'un
   bloc), sans les pierres tombales de plus de 90 jours */
async function stoOcSave(lb) {
  if (!STO.oc.dirty.has(lb)) return;
  const rd = CL.ready[lb],
    su = CL.meta.su[lb];
  if (!stoOcOn(lb) || STO.out || !CL.user || !LIBS.includes(lb) || !rd || !rd.s || !rd.l || !su || !su.s || !su.l)
    return;
  STO.oc.dirty.delete(lb);
  const cut = Date.now() - 90 * DAY,
    o = { v: OC_V },
    uid = CL.user.uid,
    at = { s: [...su.s], l: [...su.l] };
  for (const k of ['s', 'l']) {
    const e = [];
    for (const [id, r] of CL.R[lb][k]) {
      if (r.d && r.u < cut) continue;
      const x = [id, r.u, r.d ? 0 : r.j, r.by || ''];
      if (r.lk) x.push(1);
      e.push(x);
    }
    o[k] = e;
  }
  try {
    const z = await pkZip(JSON.stringify(o));
    if (!stoOcOn(lb) || STO.out || !CL.user || CL.user.uid !== uid || !LIBS.includes(lb)) return;
    const w = Date.now();
    await DB.tx('meta', 'readwrite', s => s.put({ v: OC_V, uid, su: at, w, z }, ocKey(lb)));
    STO.oc.at[lb] = w;
    STO.oc.has[lb] = true;
    STO.oc.size[lb] = z.byteLength;
  } catch (e) {
    console.warn('copie compressée', lb, e && e.message);
  }
}
/* l'app passe en arrière-plan (le système peut la fermer) : les copies en attente partent tout de suite */
function stoOcNow() {
  for (const lb of [...STO.oc.dirty]) {
    clearTimeout(STO.oc.t[lb]);
    STO.oc.t[lb] = 0;
    stoOcSave(lb);
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') stoOcNow();
});
addEventListener('pagehide', stoOcNow);
/* efface les copies compressées (toutes, ou celles des espaces pour lesquels f rend vrai) */
async function stoOcDrop(f) {
  if (!DB.db) return;
  for (const lb of Object.keys(STO.oc.t)) if (!f || f(lb)) clearTimeout(STO.oc.t[lb]);
  try {
    const keys = (await DB.tx('meta', 'readonly', s => s.getAllKeys())) || [],
      del = keys.filter(k => typeof k === 'string' && k.startsWith('oc:') && (!f || f(k.slice(3))));
    for (const k of del) {
      const lb = k.slice(3);
      STO.oc.dirty.delete(lb);
      delete STO.oc.size[lb];
      delete STO.oc.at[lb];
      delete STO.oc.has[lb];
    }
    if (del.length) await DB.tx('meta', 'readwrite', s => del.forEach(k => s.delete(k)));
  } catch (e) {}
}
const stoOcSize = () => Object.values(STO.oc.size).reduce((a, b) => a + b, 0);
Object.defineProperty(STO, 'ocSize', { get: stoOcSize });

/* ---------- passer d'un mode à l'autre ---------- */
/* synchro complète : toutes les écoutes ont répondu, tout est comparé et rien n'est en cours d'envoi */
async function stoSyncAll() {
  const t0 = Date.now(),
    ready = () => clAllReady();
  while (!ready()) {
    if (Date.now() - t0 > 20000 || !CL.user) return false;
    await stoWait(300);
  }
  await clAll();
  while (CL.fly.size) {
    if (Date.now() - t0 > 40000) return false;
    await stoWait(300);
  }
  await clAll();
  return !CL.fly.size && CL.st !== 'err';
}
/* mode visé par « En ligne seulement » : la bibliothèque perso ne quitte l'appareil qu'avec la synchro perso
   (specs 5.0, § 9.4 ; CP1), sinon seuls les groupes et le catalogue sont lus en ligne */
const stoTarget = () => (psOn() ? 'online' : 'groups');
/* ce qui n'est pas identique en ligne parmi ce qui quittera l'appareil : chansons à fusionner et éléments pas
   encore envoyés */
function stoLeft(mode) {
  const out = x => stoPlace(spaceOf(x), mode) !== 'disk',
    cf = [...CL.cfl.values()].filter(c => S.songs.has(c.id) && out(S.songs.get(c.id))).length;
  let un = 0;
  for (const k of ['s', 'l'])
    for (const x of (k === 's' ? S.songs : S.lists).values())
      if (!x._demo && out(x) && !CL.cfl.has(libOf(x) + x.id) && !stoSame(k, x)) un++;
  return { cf, un };
}
/* Tout sur l'appareil → En ligne seulement, ou groupes seulement → tout (aussi pour O2 : Plus › Sauvegardes › Espace
   utilisé) */
async function stoGoOnline() {
  if (DB.online) return;
  const mode = stoTarget();
  if (STO.mode === mode) return;
  if (!DB.db) return toast('Stockage de l’appareil indisponible');
  if (!CL.user) return toast('Connecte-toi d’abord : Plus › Compte et groupes');
  if (!navigator.onLine)
    return toast('Pas de réseau : il faut une synchro complète avant de changer de mode');
  modal(
    `<h2>En ligne seulement</h2><p class="sm" role="status">Synchronisation complète avant de retirer les données de ${esc(DEVICE)}…</p>`
  );
  const ok = await stoSyncAll();
  if (!ok) {
    closeModal();
    return toast('Synchro incomplète : réessaie quand le réseau est revenu');
  }
  const { cf, un } = stoLeft(mode);
  if (cf || un) {
    const what = [
      cf ? `${plural(cf, 'chanson')} à départager` : '',
      un ? `${plural(un, 'élément')} pas encore envoyé${un > 1 ? 's' : ''}` : ''
    ]
      .filter(Boolean)
      .join(' et ');
    modal(
      `<h2>Pas encore</h2><p class="mq">${esc(what)} d’abord.</p><p class="sm">Ils ne sont pas en ligne : en passant en mode en ligne seulement, ils seraient perdus. ${cf ? 'Ouvre les chansons à départager depuis Plus › Compte et groupes. ' : ''}Tu peux aussi exporter un fichier de sauvegarde avant de continuer.</p><div class="row stomb"><button class="btn" data-a="mclose">Annuler</button><button class="btn acc" data-a="stoexp">${ic('download')}Exporter une sauvegarde</button><button class="btn dan" data-a="stogo2" id="stogo2" hidden>Continuer quand même</button></div>`
    );
    return;
  }
  stoRecap();
}
/* récapitulatif chiffré, puis confirmation */
async function stoRecap() {
  const mode = stoTarget();
  let vs = [];
  try {
    vs = await DB.all('versions');
  } catch (e) {}
  // ce qui quitte le disque dans le mode visé (en lecture complète : on sait tout ce qui est gardé)
  const was = STO.read;
  STO.read = true;
  const gone = (st, v) => stoWant(st, v) && !stoWant(st, v, mode),
    songs = [...S.songs.values()].filter(x => !x._demo && gone('songs', strip(x))),
    kept = [...S.songs.values()].filter(
      x => !x._demo && spaceOf(x) !== 'me' && stoWant('songs', x, mode)
    ).length,
    lists = [...S.lists.values()].filter(x => gone('lists', x)),
    vers = vs.filter(v => gone('versions', v));
  STO.read = was;
  const size =
    new Blob([JSON.stringify(songs.map(strip))]).size +
    new Blob([JSON.stringify(lists)]).size +
    new Blob([JSON.stringify(vers)]).size;
  const parts = [plural(songs.length, 'chanson')];
  if (lists.length) parts.push(plural(lists.length, 'liste'));
  if (vers.length)
    parts.push(stoNum(vers.length) + ' ancienne' + (vers.length > 1 ? 's versions' : ' version'));
  const what = parts.length > 1 ? parts.slice(0, -1).join(', ') + ' et ' + parts[parts.length - 1] : parts[0];
  const txt =
    mode === 'groups'
      ? `${what} de tes groupes et du catalogue (${stoMo(size)}) seront retirées de ${DEVICE}. Elles restent en ligne. Ta bibliothèque perso reste sur ${DEVICE}.`
      : `${what} (${stoMo(size)}) seront retirées de ${DEVICE}. Tout reste en ligne : tes chansons, tes listes et leurs 20 dernières versions.`;
  const keep = kept
    ? ` ${plural(kept, 'chanson')} de tes groupes et du catalogue ${kept > 1 ? 'restent' : 'reste'} aussi : celles de tes listes et celles ouvertes ces ${STO_DAYS} derniers jours.`
    : '';
  S.mfn = () => stoApplyOnline(mode);
  modal(
    `<h2>Passer en ligne seulement</h2><p class="mq">${esc(txt)}</p><p class="sm">À chaque ouverture, l’app lira ${mode === 'groups' ? 'tes groupes et le catalogue' : 'ta bibliothèque'} en ligne.${esc(keep)} Sans réseau, les autres ne seront pas disponibles ici.</p><div class="g2"><button class="big" data-a="mclose">Annuler</button><button class="big acc" data-a="mok">Passer en ligne seulement</button></div>`
  );
}
/* passe au mode visé : retire du disque ce qui n'y a plus sa place, puis redémarre */
async function stoApplyOnline(mode) {
  modal(
    `<h2>En ligne seulement</h2><p class="sm" role="status">Effacement des données de ${esc(DEVICE)}…</p>`
  );
  await clFlush();
  STO.mode = stoModeOk(mode);
  S.prefs.dataMode = STO.mode;
  S.prefs.dataAsk = 1;
  try {
    await DB.put('meta', clone(S.prefs), 'prefs');
    if (!DB.mix) await DB.put('meta', [], 'pending');
  } catch (e) {}
  await stoMixStart();
  // l'app tourne avec tout en mémoire : on sait déjà ce qui reste sur le disque
  STO.read = true;
  await stoPrune();
  stoReload('more:compte');
}
/* « Garder le catalogue officiel sur cet appareil » (specs 5.0, § 10.1) a changé : range le disque, et passe
   en stockage mixte (redémarrage) s'il le faut */
async function stoReplace() {
  STO.ok = S.prefs.offKeep !== false;
  try {
    await DB.put('meta', clone(S.prefs), 'prefs');
  } catch (e) {}
  if (!DB.db) return;
  if (!DB.mix) {
    if (stoMixNeeded()) stoReload('more:compte');
    return;
  }
  STO.read = true;
  await stoPrune();
  if (typeof clSaveMeta === 'function') clSaveMeta();
  stoPrefRefresh();
}
/* En ligne seulement → Tout sur l'appareil : toute la bibliothèque est écrite dans IndexedDB, puis redémarrage.
   Sans compte (écran déconnecté, noAcc) : rien à télécharger, seuls les éléments déjà sur l'appareil (gardés, file
   d'envoi) passent sur le disque ; ils partiront à la prochaine connexion. */
async function stoGoFull(noAcc) {
  if (STO.mode === 'full') return;
  const songs = [...S.songs.values()].filter(x => !x._demo).map(x => strip(clone(x))),
    lists = [...S.lists.values()].map(clone),
    vers = [...DB.mem.versions.values()],
    meta = [...DB.mem.meta.entries()],
    total = songs.length + lists.length + vers.length + meta.length + 1;
  modal(
    `<h2>Tout sur l’appareil</h2><p class="sm" role="status" id="stobart">${noAcc ? 'Passage en mode « Tout sur l’appareil »…' : `Téléchargement de ta bibliothèque sur ${esc(DEVICE)}…`}</p><div class="stobar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i id="stobari"></i></div>`
  );
  let done = 0;
  const step = n => {
    done += n;
    const pc = Math.round((100 * done) / total),
      b = $('#stobari');
    if (b) {
      b.style.width = pc + '%';
      b.parentNode.setAttribute('aria-valuenow', pc);
    }
  };
  try {
    for (const [st, arr] of [
      ['songs', songs],
      ['lists', lists],
      ['versions', vers]
    ])
      for (let i = 0; i < arr.length; i += 50) {
        const part = arr.slice(i, i + 50);
        await DB.tx(st, 'readwrite', s => {
          for (const v of part) s.put(v);
        });
        step(part.length);
      }
    for (let i = 0; i < meta.length; i += 50) {
      const part = meta.slice(i, i + 50);
      await DB.tx('meta', 'readwrite', s => {
        for (const [k, v] of part) s.put(v, k);
      });
      step(part.length);
    }
    clearTimeout(clMetaT);
    S.prefs.dataMode = 'full';
    S.prefs.dataAsk = 1;
    await DB.tx('meta', 'readwrite', s => {
      s.put(clone(CL.meta), 'cloud');
      s.put(clone(S.prefs), 'prefs');
      s.delete('pending');
    });
    await stoOcDrop();
    step(1);
  } catch (e) {
    console.error(e);
    closeModal();
    return toast('Écriture impossible sur ' + DEVICE + ' : ' + ((e && e.name) || 'erreur'));
  }
  STO.pend.clear();
  const t = $('#stobart');
  if (t) t.textContent = 'Terminé : redémarrage…';
  stoReload('more:compte');
}
function stoReload(resume) {
  STO.leave = true;
  try {
    if (resume) sessionStorage.setItem('sb.resume', resume);
  } catch (e) {}
  location.reload();
}

/* ---------- Plus › Compte et groupes › Données sur cet appareil ---------- */
function stoPrefHTML() {
  // pas de choix tant que l'accès n'est pas accepté (demande en attente, refusé, retiré) : « En ligne seulement »
  // lirait un compte qui n'a encore rien à lire
  if (!CLOUD_ON || !CL.user || !DB.db || CL.acc !== 'ok') return '<div id="stocard" hidden></div>';
  const m = STO.mode,
    on = m !== 'full',
    n = STO.pend.size,
    wait = n ? ` ${plural(n, 'modification')} en attente d’envoi.` : '',
    keep = `Seules les chansons de tes listes et celles ouvertes ces ${STO_DAYS} derniers jours restent sur ${esc(DEVICE)}, pour jouer sans réseau.`;
  let txt;
  if (m === 'online')
    txt = `Ta bibliothèque, tes groupes et le catalogue sont lus en ligne à chaque ouverture. ${keep} Ta bibliothèque perso n’y est pas : sans réseau, elle n’est pas disponible ici.${wait}`;
  else if (m === 'groups')
    txt = `Tes groupes et le catalogue sont lus en ligne à chaque ouverture. ${keep} Ta bibliothèque perso reste sur ${esc(DEVICE)}${psOn() ? '.' : ' : sans sauvegarde en ligne de tes chansons, elle n’existe que là.'}${wait}`;
  else
    txt = `Tout est sur ${esc(DEVICE)} et l’app marche sans réseau. « En ligne seulement » convient à un appareil qui manque de place, à un ordinateur d’édition ou à un appareil emprunté${psOn() ? '' : ' (sans sauvegarde en ligne de tes chansons, seuls tes groupes et le catalogue sont concernés : ta bibliothèque perso reste ici)'}.`;
  const more =
      m === 'groups' && psOn()
        ? `<div class="row" style="margin-top:8px"><button class="btn" data-a="stoall">Retirer aussi ma bibliothèque perso</button></div>`
        : '',
    // catalogue officiel en mode « Tout sur l'appareil » (specs 5.0, § 10.1)
    off =
      m === 'full' && LIBS.includes('officiel')
        ? prefBlock(
            'Garder le catalogue officiel sur cet appareil',
            `<div class="segm"><button data-a="stooffkeep" data-v="1" class="${STO.ok ? 'on' : ''}">Oui</button><button data-a="stooffkeep" data-v="0" class="${STO.ok ? '' : 'on'}">Non, lire en ligne</button></div>`,
            STO.ok
              ? `Tout le catalogue est sur ${esc(DEVICE)} et marche sans réseau.`
              : `Seules les chansons officielles de tes listes, suivies ou ouvertes ces ${STO_DAYS} derniers jours restent sur ${esc(DEVICE)} ; les autres sont lues en ligne.`
          )
        : '';
  // copie compressée des espaces lus en ligne (specs 5.5, § 6.1)
  const oc = stoOcSize();
  if (oc && (m !== 'full' || !STO.ok))
    txt += ` Pour ouvrir plus vite, une copie compressée de ce qui est lu en ligne est gardée sur ${esc(DEVICE)} (${stoMo(oc)}) ; seuls les changements sont lus à l’ouverture.`;
  return `<div class="card2 psets" id="stocard" data-fold="sto">${prefBlock(
    'Données sur cet appareil' + aideBtn('compte', 'données sur cet appareil'),
    `<div class="segm"><button data-a="stomode" data-v="full" class="${on ? '' : 'on'}">Tout sur l’appareil</button><button data-a="stomode" data-v="online" class="${on ? 'on' : ''}">En ligne seulement</button></div>`,
    txt + more
  )}${off}</div>`;
}
/* redessine le réglage quand l'état du compte change (appelé par clRefresh) */
function stoPrefRefresh() {
  const c = $('#stocard');
  if (c) c.outerHTML = stoPrefHTML();
}
/* recherche : icône nuage dans l'en-tête et carte de la première connexion sur un ordinateur */
function stoSearchHead() {
  const top = $('#v-search .shead');
  if (!top) return;
  let b = $('#stocl');
  if (DB.online && !b) {
    $('#addb').insertAdjacentHTML(
      'beforebegin',
      `<button class="ib stocl" id="stocl" data-a="stoinfo" aria-label="Mode en ligne seulement : explication" title="Mode en ligne seulement">${ic('cloud')}</button>`
    );
  } else if (!DB.online && b) b.remove();
  let c = $('#stoc');
  if (!c) {
    ($('#tourc') || top).insertAdjacentHTML('afterend', '<div id="stoc"></div>');
    c = $('#stoc');
  }
  const on = STO.ask && !DB.online && !S.prefs.dataAsk && !!CL.user && CL.acc === 'ok';
  c.innerHTML = on
    ? `<div class="tourc"><span class="tourci">${ic('cloud')}</span><p><b>Garder une copie de tes chansons sur cet ordinateur ?</b></p><div class="tourcb"><button class="btn acc" data-a="stoaskyes">Oui, pour travailler hors ligne</button><button class="btn" data-a="stoaskno">Non, en ligne seulement</button></div></div>`
    : '';
}
/* première connexion : bibliothèque locale vide sur un ordinateur (appelé par cloudUser) */
function stoAskCheck() {
  if (DB.online || !DB.db || S.prefs.dataAsk || DEVICE !== 'cet ordinateur' || CL.acc !== 'ok') return;
  if ([...S.songs.values()].some(x => !x._demo) || S.lists.size) return;
  STO.ask = true;
  if (S.view === 'search') stoSearchHead();
}
function stoInfo() {
  modal(
    `<h2 class="hlph2">${ic('cloud')} En ligne seulement</h2><p class="sm">Sur ${esc(DEVICE)}, ${STO.mode === 'online' ? 'tes chansons et tes listes' : 'les chansons de tes groupes et du catalogue'} sont lues en ligne à chaque ouverture et gardées en mémoire, pas sur le disque. Seules celles de tes listes et celles ouvertes ces ${STO_DAYS} derniers jours restent sur ${esc(DEVICE)} ; sans réseau, les autres ne sont pas disponibles ici.${STO.mode === 'groups' ? ' Ta bibliothèque perso reste sur ' + esc(DEVICE) + '.' : ''}</p><p class="sm" style="margin-top:6px">Une modification pas encore envoyée est gardée sur ${esc(DEVICE)} et part à la prochaine ouverture connectée.${STO.pend.size ? ` En ce moment : ${plural(STO.pend.size, 'modification')} en attente.` : ''}</p><div class="row stomb"><button class="btn" data-a="stoset">Changer de mode</button><button class="btn" data-a="stoguide">${ic('help')}Guide</button><button class="btn acc" data-a="mclose">Fermer</button></div>`
  );
}
Object.assign(A, {
  stoinfo: () => stoInfo(),
  stoset: () => {
    closeModal();
    S.moreSec = 'compte';
    show('mset');
  },
  stoguide: () => {
    closeModal();
    aideShow('compte');
  },
  storetry: () => stoReload(),
  stokept: () => {
    // hors ligne en mode 'online' : on ouvre l'app avec les chansons gardées sur l'appareil
    clearTimeout(STO.t);
    stoGate('');
    stoRestore();
    render();
    toast('Hors ligne : seules les chansons gardées sont disponibles');
  },
  stoall: () => stoGoOnline(),
  stooffkeep: b => {
    const v = b.dataset.v === '1';
    if (v === STO.ok) return;
    if (v) delete S.prefs.offKeep;
    else S.prefs.offKeep = false;
    stoReplace();
  },
  stomode: b => {
    const v = b.dataset.v;
    if (CL.acc !== 'ok' && v === 'online') return toast('Disponible quand ton accès est accepté');
    if (v === 'online' && STO.mode === 'full') {
      if (!psOn()) toast('Sans sauvegarde en ligne de tes chansons, seuls tes groupes et le catalogue passent en ligne seulement');
      stoGoOnline();
    } else if (v === 'full' && STO.mode !== 'full')
      ask(
        `Garder une copie complète de ta bibliothèque sur ${DEVICE} ? L’app la télécharge, puis redémarre.`,
        'Télécharger',
        stoGoFull,
        false
      );
  },
  // écran déconnecté : l'app passe en mode « Tout sur l'appareil » sans compte, sans rien télécharger
  stofull: () =>
    ask(
      `Utiliser l’app sans compte ? Elle passe en mode « Tout sur l’appareil » et redémarre. Tu pourras te connecter plus tard.`,
      'Utiliser l’app sans compte',
      () => stoGoFull(!CL.user),
      false
    ),
  stoexp: () => {
    A.bexport();
    const g = $('#stogo2');
    if (g) g.hidden = false;
  },
  stogo2: () => stoRecap(),
  stoaskyes: () => {
    S.prefs.dataAsk = 1;
    savePrefs();
    stoSearchHead();
    toast('Tes chansons restent aussi sur cet ordinateur');
  },
  stoaskno: () => {
    S.prefs.dataAsk = 1;
    savePrefs();
    stoSearchHead();
    stoGoOnline();
  }
});

/* ---------- STOCKAGE : espace utilisé sur cet appareil (specs 4.1, § 3.5) ----------
   Plus › Sauvegardes › Espace utilisé : un tableau, une action par ligne. Les tailles sont estimées en mesurant
   le JSON de chaque magasin IndexedDB, par lots pour ne pas bloquer l'écran ; navigator.storage.estimate()
   donne le total. Chaque action demande une confirmation qui dit ce qui est perdu et ce qui reste ailleurs.
   Le bouton « Passer en ligne seulement » appelle stoGoOnline() (mode en ligne seulement, plus haut). */
const STU = { m: null, gen: 0 }; // espace utilisé (O2)
const stoYield = () => new Promise(r => setTimeout(r, 0));

/* taille approchée d'une liste d'objets, mesurée par lots */
async function stoMeasure(arr) {
  let n = 0;
  for (let i = 0; i < arr.length; i++) {
    try {
      n += JSON.stringify(arr[i]).length;
    } catch (e) {}
    if (i % 40 === 39) await stoYield();
  }
  return n;
}
/* pierres tombales gardées pour la synchro : suppressions déjà envoyées et vues en ligne, sans chanson locale
   du même identifiant ni envoi en cours */
function stoTombs() {
  const out = [];
  if (typeof CL === 'undefined' || !CL.meta || !CL.meta.rx) return out;
  for (const lb of Object.keys(CL.meta.rx))
    for (const k of ['s', 'l']) {
      const X = (CL.meta.rx[lb] || {})[k] || {},
        local = k === 's' ? S.songs : S.lists;
      for (const id of Object.keys(X))
        if (X[id] && X[id].d && !local.has(id) && !(CL.fly && CL.fly.has(lb + k + id))) out.push([lb, k, id]);
    }
  return out;
}
async function stoCacheSize() {
  let n = 0;
  try {
    if (!window.caches) return 0;
    for (const key of await caches.keys()) {
      const c = await caches.open(key);
      for (const rq of await c.keys()) {
        const r = await c.match(rq);
        if (r) n += (await r.blob()).size;
        await stoYield();
      }
    }
  } catch (e) {}
  return n;
}
/* mesure complète (versions : taille, nombre, et nombre de celles au-delà des 5 dernières par chanson) */
async function stoCompute() {
  const m = { tot: null, sl: 0, ns: 0, nl: 0, vs: 0, nv: 0, vx: 0, tb: 0, ntb: 0, ca: 0 };
  try {
    if (navigator.storage && navigator.storage.estimate)
      m.tot = (await navigator.storage.estimate()).usage || 0;
  } catch (e) {}
  const songs = [...S.songs.values()],
    lists = [...S.lists.values()];
  m.ns = songs.length;
  m.nl = lists.length;
  m.sl = (await stoMeasure(songs)) + (await stoMeasure(lists));
  let vers = [];
  try {
    vers = await DB.all('versions');
  } catch (e) {}
  m.nv = vers.length;
  m.vs = await stoMeasure(vers);
  m.vx = stoExtra(vers).length;
  const tb = stoTombs();
  m.ntb = tb.length;
  m.tb = JSON.stringify(tb).length;
  m.ca = await stoCacheSize();
  return m;
}
/* versions à retirer pour ne garder que les 5 dernières de chaque chanson */
function stoExtra(vers) {
  const by = new Map();
  for (const v of vers) {
    if (!by.has(v.songId)) by.set(v.songId, []);
    by.get(v.songId).push(v);
  }
  const out = [];
  for (const a of by.values())
    a.sort((x, y) => y.at - x.at)
      .slice(5)
      .forEach(v => out.push(v.vid));
  return out;
}
async function stoDelVersions(vids) {
  if (!vids.length) return;
  if (DB.mem) {
    for (const v of vids) await DB.del('versions', v);
    return;
  }
  await DB.tx('versions', 'readwrite', s => {
    for (const v of vids) s.delete(v);
  });
}

/* carte « Espace utilisé » */
function stoRow(titre, taille, sub, act) {
  return `<div class="strow"><div class="stt"><b>${esc(titre)}</b><span class="sm">${esc(taille)}${sub ? ' · ' + esc(sub) : ''}</span></div>${act || ''}</div>`;
}
function stoCardHTML() {
  const m = STU.m;
  let body;
  if (!m) body = `<p class="sm">Mesure en cours…</p>`;
  else {
    const online = typeof CL !== 'undefined' && CL.user && CL.meta && CL.meta.on;
    body = [
      stoRow(
        'Chansons et listes',
        stoMo(m.sl),
        plural(m.ns, 'chanson') + ' · ' + plural(m.nl, 'liste'),
        online && (STO.mode === 'full' || (STO.mode === 'groups' && psOn()))
          ? `<button class="btn" data-a="stoonline">Passer en ligne seulement</button>`
          : ''
      ),
      stoRow(
        'Anciennes versions (sur cet appareil)',
        stoMo(m.vs),
        plural(m.nv, 'version'),
        m.nv
          ? `<div class="row">${m.vx ? `<button class="btn" data-a="stover5">Ne garder que les 5 dernières par chanson</button>` : ''}<button class="btn" data-a="stoverall">Tout vider</button></div>`
          : ''
      ),
      stoRow(
        'Chansons supprimées gardées pour la synchro',
        stoMo(m.tb),
        plural(m.ntb, 'suppression'),
        m.ntb ? `<button class="btn" data-a="stotomb">Nettoyer</button>` : ''
      ),
      stoRow('Fichiers de l’app (cache)', stoMo(m.ca), 'nécessaires pour ouvrir l’app', '')
    ].join('');
    body += `<p class="sm" style="margin-top:8px">${m.tot != null ? `Total mesuré par le navigateur : <b>${esc(stoMo(m.tot))}</b>. ` : ''}Les tailles sont des estimations.</p>`;
  }
  return `<div class="card2" id="stocard"><h2>Espace utilisé</h2>${body}</div>`;
}
function stoRefresh() {
  const c = $('#stocard');
  if (c) c.outerHTML = stoCardHTML();
}
/* lancé après l'affichage de la page : mesure puis remplit la carte */
async function stoLoad() {
  const g = ++STU.gen;
  STU.m = null;
  stoRefresh();
  await stoYield();
  const m = await stoCompute();
  if (g !== STU.gen) return;
  STU.m = m;
  stoRefresh();
  if (typeof storeMeasure === 'function') storeMeasure();
}
async function stoDone(msg) {
  toast(msg);
  await stoLoad();
}

Object.assign(A, {
  stoonline: () => stoGoOnline(),
  stover5: async () => {
    const vers = await DB.all('versions'),
      n = stoExtra(vers).length;
    if (!n) return toast('Rien à nettoyer');
    ask(
      `${plural(n, 'ancienne version')} sera effacée de cet appareil : seules les 5 dernières de chaque chanson sont gardées. Les chansons elles-mêmes et l’historique en ligne ne changent pas.`,
      'Effacer',
      async () => {
        const v2 = await DB.all('versions'),
          x = stoExtra(v2);
        await stoDelVersions(x);
        await stoDone(plural(x.length, 'ancienne version') + ' effacée' + (x.length > 1 ? 's' : ''));
      }
    );
  },
  stoverall: async () => {
    const vers = await DB.all('versions');
    if (!vers.length) return toast('Rien à vider');
    ask(
      `Les ${plural(vers.length, 'ancienne version')} de cet appareil seront effacées. Tes chansons et l’historique des versions en ligne restent intacts.`,
      'Tout vider',
      async () => {
        const v2 = await DB.all('versions');
        await stoDelVersions(v2.map(v => v.vid));
        await stoDone('Anciennes versions effacées');
      }
    );
  },
  stotomb: () => {
    const tb = stoTombs();
    if (!tb.length) return toast('Rien à nettoyer');
    ask(
      `${plural(tb.length, 'suppression')} déjà envoyée${tb.length > 1 ? 's' : ''} et vue${tb.length > 1 ? 's' : ''} en ligne sera oubliée de cet appareil. Les chansons restent supprimées en ligne et sur tes autres appareils.`,
      'Nettoyer',
      async () => {
        const list = stoTombs();
        for (const [lb, k, id] of list) {
          delete CL.meta.rx[lb][k][id];
          if (CL.meta.b[lb][k][id] === 0) delete CL.meta.b[lb][k][id];
          if (CL.R && CL.R[lb] && CL.R[lb][k]) CL.R[lb][k].delete(id);
          if (typeof clRDirty !== 'undefined') clRDirty.delete(lb + '|' + k + '|' + id);
        }
        if (typeof clFlush === 'function') await clFlush();
        await stoDone(plural(list.length, 'suppression') + ' oubliée' + (list.length > 1 ? 's' : ''));
      },
      false
    );
  }
});
