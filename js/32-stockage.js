/* ---------- STOCKAGE : espace utilisé sur cet appareil (specs 4.1, § 3.5) ----------
   Plus › Sauvegardes › Espace utilisé : un tableau, une action par ligne. Les tailles sont estimées en mesurant
   le JSON de chaque magasin IndexedDB, par lots pour ne pas bloquer l'écran ; navigator.storage.estimate()
   donne le total. Chaque action demande une confirmation qui dit ce qui est perdu et ce qui reste ailleurs.
   (La bascule « En ligne seulement » stoGoOnline() et le mode de stockage sont dans la même famille de fonctions.) */
const STO = { m: null, busy: false, gen: 0 };
const stoMo = n => (n / 1048576).toFixed(1).replace('.', ',') + ' Mo';
const stoYield = () => new Promise(r => setTimeout(r, 0));
const stoOnlineMode = () => !!(S.prefs && S.prefs.dataMode === 'online');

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
  const m = STO.m;
  let body;
  if (!m) body = `<p class="sm">Mesure en cours…</p>`;
  else {
    const online =
      typeof CL !== 'undefined' && CL.user && CL.meta && CL.meta.on && typeof stoGoOnline === 'function';
    body = [
      stoRow(
        'Chansons et listes',
        stoMo(m.sl),
        plural(m.ns, 'chanson') + ' · ' + plural(m.nl, 'liste'),
        online && !stoOnlineMode()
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
  const g = ++STO.gen;
  STO.m = null;
  stoRefresh();
  await stoYield();
  const m = await stoCompute();
  if (g !== STO.gen) return;
  STO.m = m;
  stoRefresh();
  if (typeof storeMeasure === 'function') storeMeasure();
}
async function stoDone(msg) {
  toast(msg);
  await stoLoad();
}

Object.assign(A, {
  stoonline: () => {
    if (typeof stoGoOnline === 'function') stoGoOnline();
  },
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
