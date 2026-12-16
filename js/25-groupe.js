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

/* ---------- annotations perso et partagées (N1) ----------
   Deux sortes d'annotations sous une ligne :
     - partagées : line.note, dans le contenu de la chanson (tout le groupe les voit) ;
     - perso : s.ann = [{ lid, part, txt, note }] dans la couche personnelle, visibles par moi seul. Elles ne
       séparent jamais la chanson en deux versions.
   Ancrage : le mode Texte de l'éditeur recrée les lignes, donc on ne s'appuie pas seulement sur l'identifiant.
   Si lid a disparu, l'annotation se raccroche à la ligne au texte le plus proche dans la partie du même nom ;
   sinon elle va dans « Annotations détachées », en bas de la chanson. À chaque enregistrement de la chanson,
   les annotations raccrochées retiennent leur nouvelle ligne.
   Sans groupe, le mode Annoter ne propose pas le choix : la note va dans la chanson, comme avant. */
/* texte d'une ligne qui sert à la reconnaître (les accords pour une grille de mesures) */
const annRaw = ln =>
  String((ln.k === 'bars' ? (ln.cells || []).map(c => c.c).join(' ') : ln.text) || '')
    .replace(/\s+/g, ' ')
    .trim();
const annKey = ln => norm(annRaw(ln));
/* ressemblance de deux textes (0 à 1) : coefficient de Dice sur les paires de lettres */
function annSim(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const bg = t => {
    const m = new Map();
    for (let i = 0; i < t.length - 1; i++) {
      const k = t.slice(i, i + 2);
      m.set(k, (m.get(k) || 0) + 1);
    }
    return m;
  };
  const A = bg(a),
    B = bg(b);
  let n = 0;
  for (const [k, c] of A) n += Math.min(c, B.get(k) || 0);
  const tot = Math.max(1, a.length - 1) + Math.max(1, b.length - 1);
  return (2 * n) / tot;
}
const ANN_MIN = 0.5;
/* où va chaque annotation perso : { at: Map(identifiant de ligne → [indices]), det: [indices],
   moved: Map(indice → { ln, p }) pour celles raccrochées par le texte } */
const ANN_C = new WeakMap();
function annResolve(s, fresh) {
  const a = (s && s.ann) || [];
  const c = ANN_C.get(s);
  if (!fresh && c && c.a === a && c.n === a.length && c.parts === s.parts && c.u === s.updated) return c.r;
  const byId = new Map();
  for (const p of s.parts || []) for (const ln of p.lines || []) if (ln.id) byId.set(ln.id, { p, ln });
  const r = { at: new Map(), det: [], moved: new Map() };
  const put = (id, i) => (r.at.get(id) || r.at.set(id, []).get(id)).push(i);
  a.forEach((x, i) => {
    const hit = x.lid && byId.get(x.lid);
    if (hit) return put(x.lid, i);
    const want = norm(x.txt).replace(/\s+/g, ' ').trim(),
      pn = norm(x.part).trim();
    let best = null,
      bs = ANN_MIN;
    if (want)
      for (const p of s.parts || []) {
        if (norm(p.name).trim() !== pn) continue;
        for (const ln of p.lines || []) {
          if (!ln.id) continue;
          const sc = annSim(want, annKey(ln));
          if (sc > bs || (sc === 1 && bs < 1)) {
            bs = sc;
            best = { p, ln };
          }
        }
      }
    if (best) {
      put(best.ln.id, i);
      r.moved.set(i, best);
    } else r.det.push(i);
  });
  ANN_C.set(s, { a, n: a.length, parts: s.parts, u: s.updated, r });
  return r;
}
/* les annotations perso d'une ligne (textes) */
function annNotes(s, ln) {
  if (!s || !s.ann || !s.ann.length || !ln || !ln.id) return [];
  return (annResolve(s).at.get(ln.id) || []).map(i => s.ann[i].note);
}
/* les annotations raccrochées par le texte retiennent leur nouvelle ligne ; les autres mettent à jour
   leur texte et leur partie (pour suivre les petites retouches) */
function annRebase(s) {
  if (!s || !Array.isArray(s.ann) || !s.ann.length) return;
  const byId = new Map();
  for (const p of s.parts || []) for (const ln of p.lines || []) if (ln.id) byId.set(ln.id, { p, ln });
  const r = annResolve(s, true);
  s.ann = s.ann.map((x, i) => {
    const m = r.moved.get(i) || (x.lid && byId.get(x.lid));
    return m
      ? { ...x, lid: m.ln.id, part: String(m.p.name || '').slice(0, 40), txt: annRaw(m.ln).slice(0, 300) }
      : x;
  });
}
{
  const ss0 = saveSong;
  saveSong = s => {
    if (s && Array.isArray(s.ann) && s.ann.length) annRebase(s);
    return ss0(s);
  };
}
/* remplace les annotations perso d'une ligne par une seule (ou les retire si note est vide) */
function annSet(s, pi, li, note) {
  const p = s.parts[pi],
    ln = p && p.lines[li];
  if (!ln) return;
  if (!ln.id) ln.id = 'l' + gid();
  const mine = new Set(annResolve(s, true).at.get(ln.id) || []);
  const out = (s.ann || []).filter((x, i) => !mine.has(i));
  if (note.trim())
    out.push({
      lid: ln.id,
      part: String(p.name || '').slice(0, 40),
      txt: annRaw(ln).slice(0, 300),
      note: note.slice(0, 1000)
    });
  if (out.length) s.ann = out;
  else delete s.ann;
}
/* le choix « Pour moi » / « Pour le groupe » n'apparaît qu'avec un groupe (ou si j'ai déjà des notes perso) */
const annChoice = s => inGroup() || !!(s && s.ann && s.ann.length);
const annGrpLabel = s => (inGroup() && scopeOf(s) !== 'p' ? 'Pour le groupe' : 'Pour la chanson');
/* éditeur d'annotation sous la ligne touchée (mode Annoter) */
function ledHTML(s, ln) {
  const ch = annChoice(s),
    k = ch ? S.ed.k || 'me' : 'g',
    lk = grpLocked(s),
    now = k === 'me' ? annNotes(s, ln).join('\n') : ln.note || '',
    v = S.ed.dr && S.ed.dr[k] != null ? S.ed.dr[k] : now,
    ph =
      k === 'me'
        ? 'Ta note perso, visible par toi seul'
        : ch && inGroup() && scopeOf(s) !== 'p'
          ? 'Note visible par tout le groupe'
          : 'Ta note pour cette ligne';
  return `<div class="led${k === 'me' ? ' me' : ''}">${
    ch
      ? `<div class="segm ledk" role="group" aria-label="Pour qui"><button data-a="ledk" data-k="me" class="${k === 'me' ? 'on' : ''}" aria-pressed="${k === 'me'}">${ic('me')}Pour moi</button><button data-a="ledk" data-k="g" class="${k === 'g' ? 'on' : ''}" aria-pressed="${k === 'g'}"${lk ? ' disabled title="Chanson verrouillée par un admin"' : ''}>${lk ? ic('lock') : ''}${annGrpLabel(s)}</button></div>`
      : ''
  }<textarea id="led" rows="2" placeholder="${ph}">${esc(v)}</textarea><div class="row" style="margin-top:6px"><button class="btn acc" data-a="ledsave">Enregistrer</button>${now ? '<button class="btn dan" data-a="leddel">Supprimer</button>' : ''}<button class="btn" data-a="ledx">Annuler</button></div></div>`;
}
/* annotation perso affichée sous la ligne */
const annLineHTML = notes =>
  notes.length
    ? `<div class="lnn me"><span class="anme" title="Visible par toi seul">${ic('me')}moi</span>${esc(notes.join('\n'))}</div>`
    : '';
/* « Annotations détachées » en bas de la chanson */
function annDetHTML(s) {
  if (!s || !s.ann || !s.ann.length) return '';
  const det = annResolve(s).det;
  if (!det.length) return '';
  const pick = S.annPick && S.annPick.id === s.id ? S.annPick.i : -1;
  return `<section class="annd"><h3>${ic('me')}Annotations détachées</h3><p class="sm">Leur ligne a été modifiée ou supprimée. « Raccrocher », puis touche la bonne ligne.</p>${det
    .map(i => {
      const x = s.ann[i];
      return `<div class="annx${i === pick ? ' on' : ''}"><div class="lnn me">${esc(x.note)}</div>${x.txt || x.part ? `<p class="sm">Était sous ${x.txt ? '« ' + esc(x.txt.length > 60 ? x.txt.slice(0, 60) + '…' : x.txt) + ' »' : 'une ligne'}${x.part ? ' (' + esc(x.part) + ')' : ''}</p>` : ''}<div class="row"><button class="btn" data-a="annpick" data-i="${i}">${ic('link')}Raccrocher</button><button class="btn dan" data-a="anndel" data-i="${i}">${ic('trash')}Supprimer</button></div></div>`;
    })
    .join('')}</section>`;
}
/* touche d'une ligne en mode Annoter : raccroche l'annotation détachée choisie, ou ouvre l'éditeur */
function annTap(pi, li) {
  const s = cur();
  if (!s) return;
  if (S.annPick && S.annPick.id === s.id && s.ann && s.ann[S.annPick.i]) {
    const p = s.parts[pi],
      ln = p && p.lines[li];
    if (!ln) return;
    if (!ln.id) ln.id = 'l' + gid();
    const x = s.ann[S.annPick.i];
    s.ann = s.ann.map((y, i) =>
      i === S.annPick.i
        ? { ...x, lid: ln.id, part: String(p.name || '').slice(0, 40), txt: annRaw(ln).slice(0, 300) }
        : y
    );
    S.annPick = null;
    saveSong(s);
    toast('Annotation raccrochée');
    rSong();
    return;
  }
  S.ed = { pi, li, k: annChoice(s) ? 'me' : 'g' };
  rSong();
  const t = $('#led');
  if (t) t.focus();
}
{
  const annot1 = A.annot,
    ledsave0 = A.ledsave,
    leddel0 = A.leddel;
  Object.assign(A, {
    annot: (...a) => {
      S.annPick = null;
      // chanson verrouillée : les annotations perso restent possibles (elles ne touchent pas au contenu)
      if (!S.annot && grpLocked(cur()) && inGroup()) {
        closeModal();
        S.annot = true;
        S.ed = null;
        S.tools = false;
        stopScroll();
        rSong();
        rTools();
        return;
      }
      return annot1(...a);
    },
    ledk: b => {
      if (!S.ed || b.disabled) return;
      const t = $('#led');
      S.ed.dr = { ...(S.ed.dr || {}), [S.ed.k || 'me']: t ? t.value : '' };
      S.ed.k = b.dataset.k === 'g' ? 'g' : 'me';
      rSong();
      const n = $('#led');
      if (n) {
        n.focus();
        n.setSelectionRange(n.value.length, n.value.length);
      }
    },
    ledsave: (...a) => {
      const s = cur();
      if (!s || !S.ed) return;
      if (S.ed.k !== 'me') {
        if (grpLocked(s)) return toast('Chanson verrouillée par un admin du groupe');
        return ledsave0(...a);
      }
      annSet(s, S.ed.pi, S.ed.li, $('#led').value.trim());
      S.ed = null;
      saveSong(s);
      rSong();
    },
    leddel: (...a) => {
      const s = cur();
      if (!s || !S.ed) return;
      if (S.ed.k !== 'me') {
        if (grpLocked(s)) return toast('Chanson verrouillée par un admin du groupe');
        return leddel0(...a);
      }
      annSet(s, S.ed.pi, S.ed.li, '');
      S.ed = null;
      saveSong(s);
      rSong();
    },
    annpick: b => {
      const s = cur();
      if (!s) return;
      S.annPick = { id: s.id, i: +b.dataset.i };
      if (!S.annot) {
        S.annot = true;
        S.ed = null;
        S.tools = false;
        stopScroll();
        rTools();
      }
      rSong();
      const h = $('#v-song .hint');
      if (h) h.scrollIntoView({ block: 'center', behavior: 'smooth' });
    },
    anndel: b => {
      const s = cur(),
        i = +b.dataset.i;
      if (!s || !s.ann || !s.ann[i]) return;
      s.ann = s.ann.filter((x, j) => j !== i);
      if (!s.ann.length) delete s.ann;
      S.annPick = null;
      saveSong(s);
      toast('Annotation supprimée');
      rSong();
    }
  });
}
A.annpickx = () => {
  S.annPick = null;
  rSong();
};
