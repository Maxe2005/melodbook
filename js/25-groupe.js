/* ---------- groupe et perso (4.0) ----------
   Une chanson a une identité et jusqu'à deux versions, perso et groupe. Champ scope :
     - 'c' commune : une seule version, valable pour moi et pour le groupe (identifiant de la chanson du groupe) ;
     - 'p' perso seulement ;
     - 'g' groupe seulement ;
     - deux versions : une 'p' et une 'g' liées par twin (l'identifiant de l'autre).
   La couche personnelle (favori, transposition, date d'ouverture, ma voix, annotations perso) ne crée
   jamais de deuxième version et n'est jamais envoyée au groupe.
   Ce fichier : opérations du modèle (envoyer, ajouter, séparer, garder une version, lier), migration
   depuis la 3.46, avance automatique annoncée, verrou des admins, écran Différences groupe/perso et
   synchro en lot. La synchronisation est dans
   js/22-synchro.js. Sans connexion ou sans groupe, tout est « perso » et rien de tout cela n'apparaît. */

/* l'autre version d'une chanson à deux versions (ou null) */
function grpTwinOf(s) {
  if (!s) return null;
  const sc = scopeOf(s);
  if (sc === 'p') {
    const t = s.twin && S.songs.get(s.twin);
    return t && scopeOf(t) === 'g' ? t : null;
  }
  if (sc === 'g') {
    const t = s.twin && S.songs.get(s.twin);
    if (t && scopeOf(t) === 'p' && t.twin === s.id) return t;
    for (const x of S.songs.values()) if (x.twin === s.id && scopeOf(x) === 'p') return x;
  }
  return null;
}
/* recalcule le lien twin côté groupe (en mémoire : il ne part jamais au groupe) */
function grpRelink() {
  const m = new Map();
  for (const x of S.songs.values()) if (scopeOf(x) === 'p' && x.twin) m.set(x.twin, x.id);
  for (const x of S.songs.values()) {
    if (scopeOf(x) !== 'g') continue;
    const p = m.get(x.id);
    if (p) x.twin = p;
    else delete x.twin;
  }
}
/* chanson du groupe verrouillée et je ne suis pas admin */
const grpLocked = s => !!s && libOf(s) === 'g' && !!s.lock && !clIsAdmin();
/* même contenu (champs et texte), sans tenir compte de la couche personnelle ni des identifiants de lignes */
function grpSame(a, b) {
  for (const f of Object.keys(MFIELDS)) if (!jeq(a[f], b[f])) return false;
  return songBody(a).join('\n') === songBody(b).join('\n');
}
/* remplace une chanson par une autre dans les listes perso (ou toutes), l'historique et les onglets */
async function grpReplaceId(from, to, all) {
  for (const l of S.lists.values()) {
    if ((!all && isGrp(l)) || !l.songIds.includes(from)) continue;
    l.songIds = [...new Set(l.songIds.map(x => (x === from ? to : x)))];
    await saveList(l);
  }
  if (S.hist.some(h => h.id === from)) {
    S.hist = S.hist
      .map(h => (h.id === from ? { ...h, id: to } : h))
      .filter((h, i, a) => a.findIndex(y => y.id === h.id) === i);
    saveMeta('history', S.hist);
  }
  if (S.tabs.some(t => t.id === from)) {
    S.tabs = S.tabs
      .map(t => (t.id === from ? { ...t, id: to } : t))
      .filter((t, i, a) => a.findIndex(y => y.id === t.id) === i);
    if (S.cur === from) S.cur = to;
    if (typeof saveTabs === 'function') saveTabs();
  }
}
/* enlève une version de l'appareil ; son historique local passe à la chanson qui la remplace */
async function grpRemove(s, to) {
  const vs = await DB.versionsOf(s.id);
  for (const v of vs) await DB.put('versions', { ...v, songId: to.id });
  await addVersion({ ...strip(clone(s)), id: to.id });
  await grpReplaceId(s.id, to.id, false);
  S.songs.delete(s.id);
  IX.delete(s.id);
  await DB.del('songs', s.id);
  DB.del('meta', 'from:' + s.id).catch(() => {});
}
/* enregistre un changement de place (scope, lien) sans toucher à la date de modification du contenu */
const grpPut = s => {
  S.songs.set(s.id, s);
  IX.delete(s.id);
  return DB.put('songs', strip(clone(s)));
};

/* ---------- opérations ---------- */
/* perso seulement → commune : envoyée au groupe, sans copie (même identifiant) */
async function grpShare(s) {
  if (scopeOf(s) !== 'p' || grpTwinOf(s)) return false;
  s.scope = 'c';
  delete s.twin;
  delete s.lock;
  await saveSong(s);
  return true;
}
/* groupe seulement → commune : ajoutée à mes chansons (un simple renvoi en ligne) */
async function grpAddMine(s) {
  if (scopeOf(s) !== 'g' || grpTwinOf(s)) return false;
  s.scope = 'c';
  delete s.twin;
  await grpPut(s);
  return true;
}
/* commune → groupe seulement : retirée de mes chansons (« pour moi seulement ») et de mes listes perso */
async function grpForget(s) {
  if (scopeOf(s) !== 'c') return false;
  s.scope = 'g';
  for (const l of S.lists.values())
    if (!isGrp(l) && l.songIds.includes(s.id)) {
      l.songIds = l.songIds.filter(x => x !== s.id);
      await saveList(l);
    }
  await grpPut(s);
  return true;
}
/* commune → deux versions. La version groupe garde l'identifiant ; rend la version perso (nouvel
   identifiant), qui prend la place de la chanson dans mes listes perso. Modifier l'une ensuite n'a
   aucun effet sur l'autre. */
async function grpSplit(s) {
  if (scopeOf(s) !== 'c') return null;
  const p = clone(strip(s));
  p.id = 's' + gid();
  p.scope = 'p';
  p.twin = s.id;
  delete p.lock;
  p.created = Date.now();
  // état du groupe au moment de la séparation : point de départ d'une fusion ou d'une proposition
  await saveMeta('from:' + p.id, clJSON('g', 's', s));
  s.scope = 'g';
  s.twin = p.id;
  await grpPut(s);
  await saveSong(p);
  await grpReplaceId(s.id, p.id, false);
  return p;
}
/* deux versions → commune avec la version du groupe (la version perso va dans l'historique) */
async function grpKeepGroup(p) {
  const g = grpTwinOf(p);
  if (scopeOf(p) !== 'p' || !g) return null;
  g.scope = 'c';
  delete g.twin;
  clPersoApply(g, clPersoOf(p));
  await grpPut(g);
  await grpRemove(p, g);
  return g;
}
/* deux versions → commune avec la version perso, qui remplace celle du groupe pour tous les membres
   (tout membre en a le droit, sauf chanson verrouillée ; l'ancienne reste dans l'historique partagé) */
async function grpKeepPerso(p) {
  const g = grpTwinOf(p);
  if (scopeOf(p) !== 'p' || !g || grpLocked(g)) return null;
  await addVersion(g);
  const n = normalizeSong({ ...strip(clone(p)), id: g.id, scope: 'c', created: g.created, lock: g.lock });
  delete n.twin;
  await saveSong(n);
  await grpRemove(p, n);
  return n;
}
/* lien manuel (ou migration) entre une chanson perso et une chanson du groupe : même contenu → commune,
   sinon deux versions */
async function grpLink(p, g) {
  if (scopeOf(p) !== 'p' || scopeOf(g) !== 'g' || grpTwinOf(g)) return null;
  if (grpSame(p, g)) {
    p.twin = g.id;
    g.twin = p.id;
    return grpKeepGroup(p);
  }
  p.twin = g.id;
  g.twin = p.id;
  await saveSong(p);
  await grpPut(g);
  return p;
}
/* version groupe supprimée : la version perso liée reste seule (perso seulement) */
async function grpUntwin(gid0) {
  for (const x of S.songs.values())
    if (scopeOf(x) === 'p' && x.twin === gid0) {
      delete x.twin;
      await saveSong(x);
    }
}
/* envoie une liste perso au groupe : elle y est déplacée, ses chansons perso deviennent communes
   (une chanson à deux versions y figure par sa version groupe) */
async function grpMoveList(l) {
  const ids = [];
  for (const id of l.songIds) {
    const s = S.songs.get(id);
    if (!s) continue;
    const t = scopeOf(s) === 'p' && grpTwinOf(s);
    if (t) ids.push(t.id);
    else {
      if (scopeOf(s) === 'p') await grpShare(s);
      ids.push(s.id);
    }
  }
  const g = newList(l.name, true);
  g.songIds = [...new Set(ids)];
  g.created = l.created || Date.now();
  await saveList(g);
  S.lists.delete(l.id);
  await DB.del('lists', l.id);
  return g;
}
/* une liste perso ne contient que des chansons perso ou communes : une chanson « groupe seulement » qu'on
   y ajoute devient commune (simple renvoi, sans place en plus), ou y figure par sa version perso */
{
  const saveList0 = saveList;
  saveList = async l => {
    if (l && !isGrp(l) && Array.isArray(l.songIds)) {
      const ids = [];
      for (const id of l.songIds) {
        const s = S.songs.get(id);
        if (s && scopeOf(s) === 'g') {
          const t = grpTwinOf(s);
          if (t) {
            ids.push(t.id);
            continue;
          }
          await grpAddMine(s);
        }
        ids.push(id);
      }
      l.songIds = [...new Set(ids)];
    }
    return saveList0(l);
  };
}

/* ---------- migration depuis la 3.46 ----------
   Les paires reconnues par from (copie perso d'une chanson du groupe) ou par titre et artiste identiques
   (une seule chanson de chaque côté) deviennent communes si leur contenu est identique, deux versions
   sinon. Les autres restent séparées : menu ⋯ › Lier au groupe. Une seule fois par appareil. */
async function grpMigrate() {
  let done = null;
  try {
    done = await DB.get('meta', 'mig40');
  } catch (e) {}
  if (done) return;
  const P = [],
    G = [];
  for (const s of S.songs.values()) (scopeOf(s) === 'p' ? P : scopeOf(s) === 'g' ? G : []).push(s);
  let nc = 0,
    n2 = 0;
  if (P.length && G.length) {
    const key = s => norm(s.title) + '|' + norm(s.artist),
      cnt = new Map();
    for (const s of [...P, ...G])
      cnt.set(
        (scopeOf(s) === 'p' ? 'p' : 'g') + key(s),
        (cnt.get((scopeOf(s) === 'p' ? 'p' : 'g') + key(s)) || 0) + 1
      );
    const gByKey = new Map(G.map(g => [key(g), g])),
      taken = new Set();
    // d'abord les liens from, puis titre et artiste
    const pairs = [];
    for (const p of P) {
      const g = p.twin && S.songs.get(p.twin);
      if (g && scopeOf(g) === 'g' && !taken.has(g.id)) {
        taken.add(g.id);
        pairs.push([p, g]);
      }
    }
    for (const p of P) {
      if (pairs.some(x => x[0] === p)) continue;
      const k = key(p),
        g = gByKey.get(k);
      if (!g || taken.has(g.id) || cnt.get('p' + k) !== 1 || cnt.get('g' + k) !== 1) continue;
      taken.add(g.id);
      pairs.push([p, g]);
    }
    for (const [p, g] of pairs) {
      const same = grpSame(p, g);
      p.twin = g.id;
      g.twin = p.id;
      if (same) {
        g.scope = 'c';
        delete g.twin;
        const per = clPersoOf(p);
        per.opened = Math.max(+p.opened || 0, +g.opened || 0);
        per.fav = !!(p.fav || g.fav);
        clPersoApply(g, per);
        await grpPut(g);
        await grpRemove(p, g);
        nc++;
      } else {
        await saveSong(p); // le lien part en ligne avec la version perso
        await grpPut(g);
        n2++;
      }
    }
  }
  await saveMeta('mig40', { at: Date.now(), c: nc, v2: n2 });
  if (nc || n2)
    setTimeout(
      () =>
        toast(
          [
            nc
              ? plural(nc, 'chanson') + ' devenue' + (nc > 1 ? 's' : '') + ' commune' + (nc > 1 ? 's' : '')
              : '',
            n2 ? plural(n2, 'chanson') + ' à deux versions' : ''
          ]
            .filter(Boolean)
            .join(' · ') + ' (groupe et perso)'
        ),
      1500
    );
}

/* ---------- avance automatique : annonces ---------- */
/* message court avec un bouton (le bandeau de messages habituel) */
function toastAct(m, label, a) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(m)}</span> · <button class="tact" data-a="${a}">${esc(label)}</button>`;
  t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => (t.hidden = true), 6000);
}
S.gupd = [];
function grpAnnounce() {
  if (CL.lockRev) {
    toast(
      CL.lockRev > 1
        ? CL.lockRev +
            ' chansons verrouillées par un admin : tes modifications n’ont pas été gardées (elles sont dans l’historique)'
        : 'Chanson verrouillée par un admin : ta modification n’a pas été gardée (elle est dans l’historique)'
    );
    CL.lockRev = 0;
    CL.upd.clear();
    return;
  }
  if (CL.gone) {
    toast(
      CL.gone > 1
        ? CL.gone + ' chansons supprimées par le groupe : gardées dans tes chansons'
        : 'Chanson supprimée par le groupe : gardée dans tes chansons'
    );
    CL.gone = 0;
  }
  if (!CL.upd.size) return;
  const now = [...CL.upd.entries()].map(([id, x]) => ({ id, ...x }));
  CL.upd.clear();
  S.gupd = [...now, ...S.gupd.filter(x => !now.some(y => y.id === x.id))].slice(0, 50);
  toastAct(
    now.length > 1
      ? now.length + ' chansons mises à jour par le groupe'
      : 'Une chanson mise à jour par le groupe',
    'Voir les changements',
    'gupd'
  );
}
function grpUpdModal() {
  const rows = S.gupd.filter(x => S.songs.has(x.id));
  modal(
    `${mhead('Mises à jour du groupe', 'Tes chansons communes suivent le groupe. L’ancienne version reste dans l’historique.')}${
      rows.length
        ? `<ul class="hl">${rows
            .map(x => {
              const s = S.songs.get(x.id);
              return `<li><button class="o" data-a="gupdv" data-id="${esc(x.id)}"><span class="t1">${esc(s.title)}</span><span class="a1">${x.by ? 'par ' + esc(x.by.split('@')[0]) + ' · ' : ''}${esc(ago(x.u))}</span></button></li>`;
            })
            .join('')}</ul>`
        : '<p class="sm">Rien de nouveau.</p>'
    }<button class="big w" style="margin-top:12px" data-a="mclose">Fermer</button>`
  );
}

/* ---------- différences groupe/perso et synchro en lot ----------
   Liste des chansons à deux versions, avec le nombre de passages différents et l'auteur et la date de la
   dernière modification du groupe. Sélection multiple puis :
     - « Prendre la version du groupe » : la chanson redevient commune avec la version du groupe (la
       version perso va dans l'historique) ;
     - « Envoyer ma version » : la version perso remplace celle du groupe pour tous les membres, sauf
       chanson verrouillée (l'ancienne reste dans l'historique partagé).
   Le comparateur (js/24-diff.js) montre l'aperçu de chaque chanson avant de valider. */
/* chansons à deux versions : [{ p, g }], la dernière modifiée par le groupe d'abord */
function grpPairs() {
  const out = [];
  for (const p of S.songs.values()) {
    if (scopeOf(p) !== 'p') continue;
    const g = grpTwinOf(p);
    if (g) out.push({ p, g });
  }
  return out.sort((x, y) => grpWhen(y.g) - grpWhen(x.g));
}
/* auteur et date de la dernière modification du groupe */
const grpRemote = g => (typeof CL !== 'undefined' && CL.R && CL.R.g.s.get(g.id)) || null;
const grpWhen = g => {
  const r = grpRemote(g);
  return (r && r.u) || +g.updated || 0;
};
function grpWho(g) {
  const r = grpRemote(g),
    by = r && r.by;
  if (!by) return '';
  return by === ((CL.user && CL.user.email) || '').toLowerCase() ? 'toi' : by.split('@')[0];
}
function grpDiffItems() {
  return grpPairs().map(({ p, g }) => {
    const who = grpWho(g),
      at = grpWhen(g);
    return {
      id: p.id,
      title: p.title || g.title,
      sub: [
        p.artist || g.artist || '',
        at ? 'groupe modifié' + (who ? ' par ' + who : '') + ', ' + ago(at) : '',
        grpLocked(g) ? 'verrouillée' : ''
      ]
        .filter(Boolean)
        .join(' · '),
      a: p,
      b: g
    };
  });
}
function grpDiffModal() {
  if (!inGroup()) return toast('Connecte-toi au groupe ' + GROUP.name + ' pour voir les différences');
  const items = grpDiffItems();
  if (!items.length)
    return toast('Aucune chanson à deux versions : tes chansons et celles du groupe sont communes');
  diffBatch({
    title: 'Différences groupe/perso',
    items,
    la: 'Ma version',
    lb: GROUP.name,
    actions: [
      { label: 'Prendre la version du groupe', cls: 'acc', fn: grpTakeGroup },
      { label: 'Envoyer ma version', fn: grpSendMine }
    ]
  });
}
/* après une action : la liste se redessine sans les chansons traitées, ou se ferme si elle est vide */
function grpDiffAfter(msg) {
  render();
  const items = grpDiffItems();
  if (!items.length || !S.df || !S.df.batch) {
    closeModal();
    S.df = null;
    return toast(msg);
  }
  const g = S.df,
    was = g.act >= 0 && g.batch.items[g.act] ? g.batch.items[g.act].id : null;
  g.batch.items = items;
  g.sel = new Set([...g.sel].filter(id => items.some(x => x.id === id)));
  const k = was ? items.findIndex(x => x.id === was) : -1;
  g.act = k >= 0 ? k : wide() ? 0 : -1;
  g.d = null;
  g.cur = -1;
  g.open = new Set();
  rDiff();
  toast(msg);
}
/* confirmation par-dessus la liste : Annuler y revient */
function grpDiffAsk(msg, ok, fn, danger) {
  S.gdfFn = fn;
  modal(
    `<p class="mq">${esc(msg)}</p><div class="g2"><button class="big" data-a="gdfno">Annuler</button><button class="big ${danger ? 'dan' : 'acc'}" data-a="gdfok">${esc(ok)}</button></div>`
  );
}
const grpDiffSel = ids => ids.map(id => S.songs.get(id)).filter(p => p && grpTwinOf(p));
function grpTakeGroup(ids) {
  const ps = grpDiffSel(ids);
  if (!ps.length) return;
  const n = ps.length;
  grpDiffAsk(
    `Prendre la version de ${GROUP.name} pour ${n > 1 ? 'ces ' + n + ' chansons' : '« ' + ps[0].title + ' »'} ? ${n > 1 ? 'Elles redeviennent communes' : 'Elle redevient commune'}, ${n > 1 ? 'tes versions perso vont' : 'ta version perso va'} dans l’historique.`,
    'Prendre la version du groupe',
    async () => {
      let ok = 0;
      for (const p of ps) if (await grpKeepGroup(p)) ok++;
      grpDiffAfter(
        ok
          ? plural(ok, 'chanson') + ' redevenue' + (ok > 1 ? 's' : '') + ' commune' + (ok > 1 ? 's' : '')
          : 'Rien n’a changé'
      );
    },
    false
  );
}
function grpSendMine(ids) {
  const all = grpDiffSel(ids),
    ps = all.filter(p => !grpLocked(grpTwinOf(p))),
    lk = all.length - ps.length;
  if (!ps.length)
    return toast(
      lk > 1 ? 'Chansons verrouillées par un admin du groupe' : 'Chanson verrouillée par un admin du groupe'
    );
  const n = ps.length;
  grpDiffAsk(
    `Remplacer la version de ${GROUP.name} par la tienne pour ${n > 1 ? 'ces ' + n + ' chansons' : '« ' + ps[0].title + ' »'} ? Tous les membres verront ta version, l’ancienne reste dans l’historique partagé.${lk ? ` ${plural(lk, 'chanson verrouillée')} ne ${lk > 1 ? 'seront' : 'sera'} pas envoyée${lk > 1 ? 's' : ''}.` : ''}`,
    'Envoyer ma version',
    async () => {
      let ok = 0;
      for (const p of ps) if (await grpKeepPerso(p)) ok++;
      grpDiffAfter(
        ok
          ? plural(ok, 'chanson') + ' envoyée' + (ok > 1 ? 's' : '') + ' : ta version est celle du groupe'
          : 'Rien n’a changé'
      );
    },
    true
  );
}
/* entrée dans la carte du groupe (page Plus) */
{
  const gh0 = groupHTML;
  groupHTML = () => {
    const h = gh0();
    if (!inGroup()) return h;
    const n = grpPairs().length,
      row = `<button class="btn" style="margin-top:8px" data-a="gdiff">${ic('merge')}Différences groupe/perso${n ? ' (' + n + ')' : ''}</button>`,
      at = h.indexOf('<label class="f">Membres');
    return at < 0 ? h + row : h.slice(0, at) + row + h.slice(at);
  };
}

/* ---------- menu ⋯ de la chanson ---------- */
function grpMenuTiles(s) {
  const sc = scopeOf(s),
    t = grpTwinOf(s),
    out = [];
  if (sc === 'g' && !t) out.push(tile('tome', 'copy', 'Vers mes chansons'));
  if (sc === 'p' && !t && inGroup()) {
    out.push(tile('togrp', 'share', 'Vers ' + esc(GROUP.name)));
    if ([...S.songs.values()].some(x => scopeOf(x) === 'g' && !grpTwinOf(x)))
      out.push(tile('glink', 'link', 'Lier au groupe'));
  }
  if (sc === 'p' && t) out.push(tile('propose', 'merge', 'Proposer au groupe'));
  if (sc !== 'p' && clIsAdmin()) out.push(tile('glock', 'lock', s.lock ? 'Déverrouiller' : 'Verrouiller'));
  return out;
}
/* outil « Lier à une chanson du groupe » (chansons que la migration n'a pas reconnues) */
function grpLinkModal() {
  const s = cur();
  if (!s) return;
  modal(
    `${mhead('Lier à une chanson du groupe', esc(s.title))}<p class="sm" style="margin-bottom:8px">Même contenu : elle devient commune. Sinon, elle garde deux versions, perso et groupe.</p><input type="search" id="mq" placeholder="Chercher une chanson du groupe" autocomplete="off"><div id="mres" style="margin-top:8px"></div>`
  );
  const draw = () => {
    const q = norm($('#mq').value.trim()),
      arr = [...S.songs.values()]
        .filter(x => scopeOf(x) === 'g' && !grpTwinOf(x) && (!q || ix(x).t.includes(q)))
        .sort(
          (a, b) =>
            (norm(b.title) === norm(s.title)) - (norm(a.title) === norm(s.title)) ||
            String(a.title).localeCompare(String(b.title), 'fr')
        )
        .slice(0, 80);
    $('#mres').innerHTML =
      arr
        .map(
          x =>
            `<button class="mi" data-a="glinkdo" data-id="${esc(x.id)}">${ic('link')}<span><span class="t1">${esc(x.title)}</span><span class="a1">${esc(x.artist || '')}</span></span></button>`
        )
        .join('') || '<p class="sm">Aucune chanson du groupe à lier.</p>';
  };
  $('#mq').addEventListener('input', draw);
  draw();
  S.mdraw = draw;
}
/* supprimer une chanson commune : pour moi seulement, ou pour tout le groupe */
function grpDelModal(s) {
  modal(
    `${mhead('Supprimer « ' + esc(s.title) + ' »', 'Chanson commune avec ' + esc(GROUP.name))}<button class="mi" data-a="gdelme">${ic('x')}<span><span class="t1">Pour moi seulement</span><span class="a1">Elle reste dans le groupe</span></span></button>${
      grpLocked(s)
        ? ''
        : `<button class="mi dan" data-a="gdelall">${ic('trash')}<span><span class="t1">Pour tout le groupe</span><span class="a1">Les membres la gardent seulement dans leurs chansons perso</span></span></button>`
    }<button class="big w" style="margin-top:12px" data-a="mclose">Annuler</button>`
  );
}

/* ---------- actions ---------- */
{
  const del0 = A.delsong,
    annot0 = A.annot,
    oe0 = openEditor;
  // une chanson verrouillée ne se modifie pas (sauf par un admin)
  openEditor = (s, isNew) => {
    if (!isNew && grpLocked(s)) return toast('Chanson verrouillée par un admin du groupe');
    return oe0(s, isNew);
  };
  Object.assign(A, {
    annot: (...a) => {
      if (!S.annot && grpLocked(cur())) {
        closeModal();
        return toast('Chanson verrouillée par un admin du groupe');
      }
      return annot0(...a);
    },
    delsong: (...a) => {
      const s = cur();
      if (s && scopeOf(s) === 'c') return grpDelModal(s);
      if (s && grpLocked(s)) {
        closeModal();
        return toast('Chanson verrouillée par un admin du groupe');
      }
      return del0(...a);
    },
    gdelme: async () => {
      const s = cur();
      closeModal();
      if (!(await grpForget(s))) return;
      toast(`Retirée de tes chansons : elle reste dans ${GROUP.name}`);
      rSong();
    },
    gdelall: () => {
      const s = cur();
      if (!s) return;
      ask(
        `Supprimer « ${s.title} » pour tout le groupe ? Les autres membres la garderont seulement dans leurs chansons perso.`,
        'Supprimer',
        async () => {
          const id = s.id;
          await delSong(id);
          for (const l of S.lists.values())
            if (l.songIds.includes(id)) {
              l.songIds = l.songIds.filter(x => x !== id);
              saveList(l);
            }
          S.hist = S.hist.filter(h => h.id !== id);
          saveMeta('history', S.hist);
          closeTab(id);
          toast('Chanson supprimée');
          show(S.cur ? 'song' : 'search');
        }
      );
    },
    glock: async () => {
      const s = cur();
      closeModal();
      if (!s || !clIsAdmin() || libOf(s) !== 'g') return;
      if (s.lock) delete s.lock;
      else s.lock = true;
      await saveSong(s);
      toast(s.lock ? 'Verrouillée : seuls les admins peuvent la modifier' : 'Déverrouillée');
      rSong();
    },
    glink: () => {
      closeModal();
      grpLinkModal();
    },
    glinkdo: async b => {
      const p = cur(),
        g = S.songs.get(b.dataset.id);
      if (!p || !g) return;
      const same = grpSame(p, g),
        r = await grpLink(p, g);
      closeModal();
      if (!r) return toast('Lien impossible');
      toast(
        same
          ? 'Même contenu : la chanson est maintenant commune'
          : 'Liée : la chanson a maintenant deux versions, perso et groupe'
      );
      openSong(r.id);
    },
    gdfno: () => {
      S.gdfFn = null;
      if (S.df) rDiff();
      else closeModal();
    },
    gdfok: async () => {
      const f = S.gdfFn;
      S.gdfFn = null;
      if (f) await f();
    },
    gdiff: () => {
      closeModal();
      grpDiffModal();
    },
    gupd: () => {
      $('#toast').hidden = true;
      grpUpdModal();
    },
    gupdv: b => {
      closeModal();
      openSong(b.dataset.id);
      setTimeout(() => cur() && cur().id === b.dataset.id && versionsModal(), 50);
    }
  });
}
