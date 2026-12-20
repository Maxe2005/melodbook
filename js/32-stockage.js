/* ---------- données sur cet appareil : mode « en ligne seulement » (specs 4.1, § 3) ----------
   Réglage par appareil S.prefs.dataMode = 'full' (défaut) | 'online', lu avant l'ouverture des données.
   En ligne seulement, le stockage est mixte (DB.online, js/00-noyau.js) :
     - en mémoire : songs, lists, versions, et toutes les clés de meta hors de STO_DISK (bases de fusion
       « cb:… », copies en ligne « cr:… », « from:… », history, tabs, mig40…) ;
     - sur le disque : seulement STO_DISK, c'est-à-dire les réglages, l'état du compte (meta › cloud, sans
       les bases ni l'index des documents en ligne) et la file d'envoi meta › pending.
   À chaque ouverture, la bibliothèque est relue en entier (pas de base locale, cache Firestore désactivé).

   File d'envoi (meta › pending) : un élément y entre dès qu'il est enregistré sur l'appareil et diffère de
   la version en ligne connue, avec son JSON complet et la base de chaque bibliothèque (date et JSON de la
   dernière version identique en ligne). Il en sort quand Firestore a confirmé l'envoi (ou quand l'appareil
   reprend la version en ligne). À l'ouverture connectée, la file est rejouée : l'élément et sa base sont
   remis en mémoire, et la synchro applique ses règles habituelles (envoi, fusion automatique, écran de
   fusion si les mêmes lignes ont changé des deux côtés). */
const STO_DISK = ['prefs', 'cloud', 'pending'];
const STO = {
  pend: new Map(), // 'k:id' → { k, id, at, x: élément ou null (supprimé), b: { me?: {u, j}, g?: {u, j} } }
  gate: '', // écran qui couvre l'app : '' | load | off | welcome
  out: false, // déconnexion demandée : tout est effacé
  leave: false, // rechargement voulu (bascule, déconnexion) : pas d'avertissement
  ask: false, // carte « Garder une copie… » de la première connexion sur un ordinateur
  t: 0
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
/* état du compte tel qu'il est gardé sur le disque en ligne seulement : sans les bases ni l'index */
function stoCloudOut(m) {
  const o = { ...m };
  delete o.b;
  delete o.su;
  delete o.rx;
  return o;
}

/* ---------- ouverture ---------- */
/* avant la lecture des données : passe en stockage mixte si le réglage le demande, efface du disque ce qui
   ne doit pas y être et remet en mémoire les éléments de la file d'envoi */
async function stoBoot() {
  if (!DB.db || !CLOUD_ON) return false;
  let p = null;
  try {
    p = await DB.get('meta', 'prefs');
  } catch (e) {}
  if (!p || p.dataMode !== 'online') return false;
  DB.online = true;
  DB.mem = { songs: new Map(), lists: new Map(), versions: new Map(), meta: new Map() };
  await stoWipeDisk();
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
/* garantit qu'aucune chanson, liste, version ou base ne reste sur le disque */
async function stoWipeDisk() {
  try {
    for (const st of ['songs', 'lists', 'versions']) await DB.tx(st, 'readwrite', s => s.clear());
    const keys = (await DB.tx('meta', 'readonly', s => s.getAllKeys())) || [],
      out = keys.filter(k => !STO_DISK.includes(k));
    if (out.length)
      await DB.tx('meta', 'readwrite', s => {
        for (const k of out) s.delete(k);
      });
    const c = await DB.tx('meta', 'readonly', s => s.get('cloud'));
    if (c && (c.b || c.su || c.rx)) await DB.tx('meta', 'readwrite', s => s.put(stoCloudOut(c), 'cloud'));
  } catch (e) {
    console.error(e);
  }
}
/* après la lecture de meta › cloud (js/22-synchro.js) : pas de base, lecture complète ; les bases des
   éléments en attente sont reprises de la file */
function stoBootMeta() {
  CL.meta.b = { me: { s: {}, l: {} }, g: { s: {}, l: {} } };
  CL.meta.su = newSU();
  CL.meta.rx = newRX();
  for (const e of STO.pend.values())
    for (const lb of LIBS) {
      const b = e.b && e.b[lb];
      if (!b || !(+b.u >= 0)) continue;
      CL.meta.b[lb][e.k][e.id] = +b.u;
      if (typeof b.j === 'string') clBaseSet(lb, e.k, e.id, b.j);
    }
  if (!CL.meta.on) stoGate('welcome');
}
/* écran d'attente du démarrage (appelé par js/17-demarrage.js) */
function stoBootGate() {
  if (!DB.online) return;
  stoGate(navigator.onLine ? 'load' : 'off');
}

/* ---------- file d'envoi ---------- */
/* l'élément x est-il identique en ligne, dans chaque bibliothèque où il vit ? (mêmes critères que clRec :
   même date, ou même contenu ; pour une chanson commune dans « Mes chansons », même couche personnelle) */
function stoSame(k, x) {
  for (const lb of LIBS) {
    if (!inLib(x, lb, k)) continue;
    const r = CL.R[lb][k].get(x.id);
    if (!r || r.d) return false;
    const j = clJSON(lb, k, x);
    if (lb === 'me' && k === 's' && scopeOf(x) === 'c') {
      if (!clRefSame(r.j, j)) return false;
    } else if ((+x.updated || 1) !== r.u && r.j !== j) return false;
  }
  return true;
}
/* un élément vient d'être enregistré (v) ou supprimé (null) sur l'appareil : il entre dans la file s'il
   diffère de l'en-ligne, il en sort sinon */
function stoTouch(k, id, v) {
  if (!DB.online || typeof id !== 'string') return;
  const key = k + ':' + id,
    x = v ? (k === 's' ? S.songs : S.lists).get(id) || v : null,
    need = x
      ? !stoSame(k, x)
      : LIBS.some(lb => {
          const r = CL.R[lb][k].get(id);
          return !!r && !r.d;
        });
  if (need) {
    const b = {};
    for (const lb of LIBS) {
      const u = CL.meta.b[lb][k][id];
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
  if (!DB.online || !STO.pend.has(k + ':' + id)) return;
  const x = (k === 's' ? S.songs : S.lists).get(id);
  stoTouch(k, id, x || null);
}
function stoRecheckAll(k) {
  if (!DB.online) return;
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
  if (!DB.online || !STO.pend.size || STO.leave) return;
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
  else if (st === 'off')
    h = `<span class="stoic">${ic('cloud')}</span><p class="stot">Hors ligne : en mode en ligne seulement, tes chansons ne sont pas sur ${esc(DEVICE)}.</p>${CL.st === 'err' && CL.err ? `<p class="sm">Problème : ${esc(CL.err)}</p>` : ''}${pend}<button class="btn acc" data-a="storetry">${ic('refresh')}Réessayer</button>`;
  else {
    if (!CL.auth && CLOUD_ON)
      cloudInit().then(() => {
        if (STO.gate === 'welcome') stoGate('welcome');
      });
    const busy = !CL.auth && CL.st !== 'err';
    h = `<span class="stoic">${ic('cloud')}</span><h1>Mélod’Book</h1><p class="stot">Mode en ligne seulement : rien n’est gardé sur ${esc(DEVICE)}.</p><p class="sm">Connecte-toi pour lire tes chansons en ligne, ou passe en mode Complètes pour utiliser l’app sans compte, avec les données sur ${esc(DEVICE)}.</p>${CL.st === 'err' && CL.err ? `<p class="sm err">Problème : ${esc(CL.err)}</p>` : ''}${pend}<div class="stob"><button class="btn acc" data-a="clin"${busy ? ' disabled' : ''}>${busy ? 'Chargement…' : 'Se connecter avec Google'}</button><button class="btn" data-a="stofull">Passer en mode Complètes</button></div>`;
  }
  g.className = 'sto-' + st;
  g.innerHTML = `<div class="stogc">${h}</div>`;
}
/* toutes les écoutes ont répondu (clOpenDone) : la synchro a fini de comparer, on montre l'app */
function stoOpened() {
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
/* sans session Google : écran de bienvenue ; après « Se déconnecter » : tout disparaît de l'appareil */
function stoSignedOut() {
  if (!DB.online) return;
  if (!STO.out) return stoGate('welcome');
  STO.pend.clear();
  S.songs.clear();
  S.lists.clear();
  for (const m of Object.values(DB.mem)) m.clear();
  CL.meta = { ...CL.meta, uid: '', email: '', on: false, acct: null, hAt: {}, at: 0, purge: 0 };
  STO.leave = true;
  Promise.all([DB.put('meta', [], 'pending'), DB.put('meta', stoCloudOut(clone(CL.meta)), 'cloud')])
    .catch(() => {})
    .then(() => location.reload());
}

/* ---------- passer d'un mode à l'autre ---------- */
/* synchro complète : toutes les écoutes ont répondu, tout est comparé et rien n'est en cours d'envoi */
async function stoSyncAll() {
  const t0 = Date.now(),
    ready = () =>
      CL.ready.me.s &&
      CL.ready.me.l &&
      CL.grp.st !== '?' &&
      (CL.grp.st !== 'in' || (CL.ready.g.s && CL.ready.g.l));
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
/* ce qui n'est pas identique en ligne : chansons à fusionner et éléments pas encore envoyés */
function stoLeft() {
  const cf = [...CL.cfl.values()].filter(c => S.songs.has(c.id)).length;
  let un = 0;
  for (const k of ['s', 'l'])
    for (const x of (k === 's' ? S.songs : S.lists).values())
      if (!x._demo && !CL.cfl.has(libOf(x) + x.id) && !stoSame(k, x)) un++;
  return { cf, un };
}
/* Complètes → En ligne seulement (aussi pour O2 : Plus › Sauvegardes › Espace utilisé) */
async function stoGoOnline() {
  if (DB.online) return;
  if (!DB.db) return toast('Stockage de l’appareil indisponible');
  if (!CL.user) return toast('Connecte-toi d’abord : Plus › Compte et groupe');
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
  const { cf, un } = stoLeft();
  if (cf || un) {
    const what = [
      cf ? `${plural(cf, 'chanson')} à fusionner` : '',
      un ? `${plural(un, 'élément')} pas encore envoyé${un > 1 ? 's' : ''}` : ''
    ]
      .filter(Boolean)
      .join(' et ');
    modal(
      `<h2>Pas encore</h2><p class="mq">${esc(what)} d’abord.</p><p class="sm">Ils ne sont pas en ligne : en passant en mode en ligne seulement, ils seraient perdus. ${cf ? 'Ouvre les chansons à fusionner depuis Plus › Compte et groupe. ' : ''}Tu peux aussi exporter un fichier de sauvegarde avant de continuer.</p><div class="row stomb"><button class="btn" data-a="mclose">Annuler</button><button class="btn acc" data-a="stoexp">${ic('download')}Exporter une sauvegarde</button><button class="btn dan" data-a="stogo2" id="stogo2" hidden>Continuer quand même</button></div>`
    );
    return;
  }
  stoRecap();
}
/* récapitulatif chiffré, puis confirmation */
async function stoRecap() {
  let vs = [];
  try {
    vs = await DB.all('versions');
  } catch (e) {}
  const songs = [...S.songs.values()].filter(x => !x._demo),
    lists = [...S.lists.values()],
    size =
      new Blob([JSON.stringify(songs.map(strip))]).size +
      new Blob([JSON.stringify(lists)]).size +
      new Blob([JSON.stringify(vs)]).size;
  const parts = [plural(songs.length, 'chanson'), plural(lists.length, 'liste')];
  if (vs.length) parts.push(stoNum(vs.length) + ' ancienne' + (vs.length > 1 ? 's versions' : ' version'));
  const txt =
    parts.slice(0, -1).join(', ') +
    ' et ' +
    parts[parts.length - 1] +
    ` (${stoMo(size)}) seront retirées de ${DEVICE}. Tout reste en ligne : tes chansons, tes listes et leurs 20 dernières versions.`;
  S.mfn = stoApplyOnline;
  modal(
    `<h2>Passer en ligne seulement</h2><p class="mq">${esc(txt)}</p><p class="sm">À chaque ouverture, l’app lira ta bibliothèque en ligne. Sans réseau, tes chansons ne seront pas disponibles ici.</p><div class="g2"><button class="big" data-a="mclose">Annuler</button><button class="big acc" data-a="mok">Passer en ligne seulement</button></div>`
  );
}
/* efface songs, lists, versions et les bases, puis redémarre en ligne seulement */
async function stoApplyOnline() {
  modal(
    `<h2>En ligne seulement</h2><p class="sm" role="status">Effacement des données de ${esc(DEVICE)}…</p>`
  );
  clFlush();
  // désormais, tout ce que l'app écrit (bases, index) reste en mémoire
  DB.online = true;
  DB.mem = { songs: new Map(), lists: new Map(), versions: new Map(), meta: new Map() };
  S.prefs.dataMode = 'online';
  S.prefs.dataAsk = 1;
  try {
    await DB.put('meta', clone(S.prefs), 'prefs');
    await DB.put('meta', [], 'pending');
  } catch (e) {}
  await stoWipeDisk();
  stoReload('more:compte');
}
/* En ligne seulement → Complètes : toute la bibliothèque est écrite dans IndexedDB, puis redémarrage */
async function stoGoFull() {
  if (!DB.online) return;
  const songs = [...S.songs.values()].filter(x => !x._demo).map(x => strip(clone(x))),
    lists = [...S.lists.values()].map(clone),
    vers = [...DB.mem.versions.values()],
    meta = [...DB.mem.meta.entries()],
    total = songs.length + lists.length + vers.length + meta.length + 1;
  modal(
    `<h2>Données complètes</h2><p class="sm" role="status" id="stobart">Téléchargement de ta bibliothèque sur ${esc(DEVICE)}…</p><div class="stobar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i id="stobari"></i></div>`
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

/* ---------- Plus › Compte et groupe › Données sur cet appareil ---------- */
function stoPrefHTML() {
  if (!CLOUD_ON || !CL.user || !DB.db) return '<div id="stocard" hidden></div>';
  const on = DB.online,
    n = STO.pend.size;
  return `<div class="card2 psets" id="stocard">${prefBlock(
    'Données sur cet appareil' + aideBtn('compte', 'données sur cet appareil'),
    `<div class="segm"><button data-a="stomode" data-v="full" class="${on ? '' : 'on'}">Complètes</button><button data-a="stomode" data-v="online" class="${on ? 'on' : ''}">En ligne seulement</button></div>`,
    on
      ? `Rien n’est gardé sur ${esc(DEVICE)} : tes chansons et tes listes sont lues en ligne à chaque ouverture. Sans réseau, elles ne sont pas disponibles ici.${n ? ` ${plural(n, 'modification')} en attente d’envoi.` : ''}`
      : `Tout est sur ${esc(DEVICE)} et l’app marche sans réseau. « En ligne seulement » convient à un ordinateur d’édition ou à un appareil emprunté : rien n’y reste.`
  )}</div>`;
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
  const on = STO.ask && !DB.online && !S.prefs.dataAsk && !!CL.user;
  c.innerHTML = on
    ? `<div class="tourc"><span class="tourci">${ic('cloud')}</span><p><b>Garder une copie de tes chansons sur cet ordinateur ?</b></p><div class="tourcb"><button class="btn acc" data-a="stoaskyes">Oui, pour travailler hors ligne</button><button class="btn" data-a="stoaskno">Non, en ligne seulement</button></div></div>`
    : '';
}
/* première connexion : bibliothèque locale vide sur un ordinateur (appelé par cloudUser) */
function stoAskCheck() {
  if (DB.online || !DB.db || S.prefs.dataAsk || DEVICE !== 'cet ordinateur') return;
  if ([...S.songs.values()].some(x => !x._demo) || S.lists.size) return;
  STO.ask = true;
  if (S.view === 'search') stoSearchHead();
}
function stoInfo() {
  modal(
    `<h2 class="hlph2">${ic('cloud')} En ligne seulement</h2><p class="sm">Sur ${esc(DEVICE)}, tes chansons et tes listes sont lues en ligne à chaque ouverture et gardées en mémoire, pas sur le disque. Sans réseau, elles ne sont pas disponibles ici.</p><p class="sm" style="margin-top:6px">Une modification pas encore envoyée est gardée sur ${esc(DEVICE)} et part à la prochaine ouverture connectée.${STO.pend.size ? ` En ce moment : ${plural(STO.pend.size, 'modification')} en attente.` : ''}</p><div class="row stomb"><button class="btn" data-a="stoset">Changer de mode</button><button class="btn" data-a="stoguide">${ic('help')}Guide</button><button class="btn acc" data-a="mclose">Fermer</button></div>`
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
  stomode: b => {
    const v = b.dataset.v;
    if (v === 'online' && !DB.online) stoGoOnline();
    else if (v === 'full' && DB.online)
      ask(
        `Garder une copie complète de ta bibliothèque sur ${DEVICE} ? L’app la télécharge, puis redémarre.`,
        'Télécharger',
        stoGoFull,
        false
      );
  },
  stofull: () =>
    ask(
      `Passer en mode Complètes ? Tes données seront gardées sur ${DEVICE} et l’app marchera sans compte et sans réseau.`,
      'Passer en mode Complètes',
      stoGoFull,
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
    for (const v of vids) DB.mem.versions.delete(v);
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
    const online =
      typeof CL !== 'undefined' && CL.user && CL.meta && CL.meta.on;
    body = [
      stoRow(
        'Chansons et listes',
        stoMo(m.sl),
        plural(m.ns, 'chanson') + ' · ' + plural(m.nl, 'liste'),
        online && !DB.online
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
