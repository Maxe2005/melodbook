/* ---------- espaces : migration 5.0, verrou, annonces, annotations (specs 5.0) ----------
   Le modèle (sp, fam, up, renvois, couche perso par famille) est décrit dans js/02-modele-import-texte.js et
   js/22-synchro.js. Jusqu'à l'arrivée des groupes multiples (ES2) et du sélecteur d'espace (ES3), l'app se
   comporte comme une app perso : plus de bascule Perso | Groupe ni d'écran propre à Mélod'IMT.
   Ce fichier : migration depuis la 4.x, verrou des admins, annonce des chansons suivies mises à jour,
   annotations perso et partagées. */

/* ---------- migration depuis la 4.x (specs 5.0, § 11, D17) ----------
   Au premier démarrage en 5.0, avant toute lecture : sauvegarde complète (meta › bk5, à télécharger depuis
   Plus › Sauvegardes), puis toute chanson devient perso originale (sp: 'me'), quel que soit son ancien
   scope ; une chanson à deux versions garde sa version perso, sous l'identifiant de la famille (celui de la
   version du groupe), et la version du groupe va dans l'historique de l'appareil ; toutes les listes
   deviennent perso ; scope, twin, grp et les meta du groupe sont retirés. Clé meta › mig5. Une deuxième
   exécution ne change rien. */
/* transformation pure des données brutes : rend { songs, lists, hist, tabs, map, hv, drop, n2 }
   (map : ancien identifiant → nouveau ; hv : versions du groupe à mettre dans l'historique ; drop : chansons
   retirées) */
function mig5Data(songs, lists, hist, tabs) {
  const byId = new Map(),
    map = {},
    hv = [],
    drop = [];
  for (const s of songs) if (s && typeof s.id === 'string') byId.set(s.id, s);
  const isP = s => !s.scope || s.scope === 'p';
  // deux versions : une perso (scope p) liée par twin à une version groupe (scope g)
  for (const p of byId.values()) {
    if (!isP(p) || typeof p.twin !== 'string') continue;
    const g = byId.get(p.twin);
    if (!g || g === p || g.scope !== 'g' || map[g.id] || map[p.id]) continue;
    const c = [+p.created, +g.created].filter(x => x > 0),
      n = { ...p, id: g.id, created: c.length ? Math.min(...c) : Date.now() };
    n.fav = !!(p.fav || g.fav);
    n.opened = Math.max(+p.opened || 0, +g.opened || 0);
    hv.push({ ...g });
    drop.push(p.id);
    map[p.id] = g.id;
    byId.delete(p.id);
    byId.set(g.id, n);
  }
  const out = [];
  for (const s0 of byId.values()) {
    const s = { ...s0 };
    const legacy = 'scope' in s || 'twin' in s || 'grp' in s || typeof s.from === 'string';
    delete s.scope;
    delete s.twin;
    delete s.grp;
    if (typeof s.from === 'string') delete s.from; // ancien lien de la 3.46
    if (legacy || !s.sp) {
      s.sp = 'me';
      delete s.lock; // une chanson perso n'a pas de verrou
    }
    if (!s.fam) s.fam = famOf(s.id);
    out.push(s);
  }
  const lout = lists.map(l0 => {
    if (!l0 || typeof l0 !== 'object') return l0;
    const l = { ...l0 };
    if ('grp' in l || !l.sp) {
      delete l.grp;
      l.sp = 'me';
    }
    if (Array.isArray(l.songIds)) {
      const ids = l.songIds.map(x => map[x] || x);
      l.songIds = ids.filter((x, i) => ids.indexOf(x) === i);
      // lab : « Titre — Artiste » de chaque famille (specs 5.0, § 2.5)
      if (!l.lab || typeof l.lab !== 'object') {
        l.lab = {};
        for (const f of l.songIds) {
          const s = byId.get(f);
          if (s) l.lab[f] = [s.title, s.artist].filter(Boolean).join(' — ').slice(0, 250);
        }
      }
    }
    return l;
  });
  const remap = a =>
    Array.isArray(a)
      ? a
          .map(h => (h && map[h.id] ? { ...h, id: map[h.id] } : h))
          .filter((h, i, arr) => !h || arr.findIndex(y => y && y.id === h.id) === i)
      : a;
  const tb =
    tabs && Array.isArray(tabs.tabs)
      ? { ...tabs, tabs: remap(tabs.tabs), cur: map[tabs.cur] || tabs.cur }
      : tabs;
  return { songs: out, lists: lout, hist: remap(hist), tabs: tb, map, hv, drop, n2: hv.length };
}
/* sauvegarde complète d'avant la migration, gardée sur l'appareil */
const BK5 = 'bk5';
async function mig5(songs, lists) {
  let done = null;
  try {
    done = await DB.get('meta', 'mig5');
  } catch (e) {}
  if (done) {
    S.bk5 = !!done.bk;
    return null;
  }
  let hist = null,
    tabs = null;
  try {
    [hist, tabs] = await Promise.all([DB.get('meta', 'history'), DB.get('meta', 'tabs')]);
  } catch (e) {}
  S.bk5 = !!(songs.length || lists.length) && !DB.online;
  if (S.bk5)
    await DB.put(
      'meta',
      JSON.stringify({ app: 'songbook', v: 2, at: new Date().toISOString(), mig5: true, songs, lists }),
      BK5
    );
  const r = mig5Data(songs, lists, hist, tabs),
    before = new Map(songs.filter(Boolean).map(s => [s.id, JSON.stringify(s)]));
  // versions : celles de la version perso retirée passent à la famille ; la version du groupe va dans l'historique
  for (const [from, to] of Object.entries(r.map)) {
    for (const v of await DB.versionsOf(from)) await DB.put('versions', { ...v, songId: to });
  }
  for (const g of r.hv) {
    const snap = { ...g };
    delete snap.scope;
    delete snap.twin;
    await DB.put('versions', { vid: 'v' + gid(), songId: g.id, at: Date.now(), snap });
  }
  for (const id of r.drop) await DB.del('songs', id);
  for (const s of r.songs) if (before.get(s.id) !== JSON.stringify(s)) await DB.put('songs', s);
  const lb = new Map(lists.filter(Boolean).map(l => [l.id, JSON.stringify(l)]));
  for (const l of r.lists) if (l && lb.get(l.id) !== JSON.stringify(l)) await DB.put('lists', l);
  if (Array.isArray(r.hist)) await DB.put('meta', r.hist, 'history');
  if (r.tabs) await DB.put('meta', r.tabs, 'tabs');
  await mig5Meta();
  await DB.put('meta', { at: Date.now(), n: r.songs.length, v2: r.n2, bk: S.bk5 }, 'mig5');
  return r;
}
/* meta du groupe et liens de la 4.x : base « g », copies en ligne et bases « cr:g:… », « cb:g:… », « from:… » */
async function mig5Meta() {
  try {
    const c = await DB.get('meta', 'cloud');
    if (c && typeof c === 'object') {
      for (const k of ['b', 'su', 'rx', 'pk']) if (c[k] && typeof c[k] === 'object') delete c[k].g;
      await DB.put('meta', c, 'cloud');
    }
  } catch (e) {}
  let keys = [];
  try {
    keys =
      DB.memOf && DB.memOf('meta')
        ? [...DB.memOf('meta').keys()]
        : (await DB.tx('meta', 'readonly', s => s.getAllKeys())) || [];
  } catch (e) {}
  for (const k of keys)
    if (typeof k === 'string' && (k.startsWith('cr:g:') || k.startsWith('cb:g:') || k.startsWith('from:')))
      await DB.del('meta', k).catch(() => {});
  await DB.del('meta', 'mig40').catch(() => {});
}
/* Plus › Sauvegardes : télécharger la sauvegarde d'avant la 5.0 */
async function bk5Download() {
  let j = null;
  try {
    j = await DB.get('meta', BK5);
  } catch (e) {}
  if (typeof j !== 'string') return toast('Pas de sauvegarde d’avant la 5.0 sur cet appareil');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([j], { type: 'application/json' }));
  a.download = 'melodbook-avant-5.0.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
A.bk5 = () => bk5Download();

/* ---------- rôles appliqués dans l'app (specs 5.0, § 4) ----------
   Lecteur : lit, ne modifie rien (l'éditeur s'ouvre en lecture seule) ; Éditeur : ajoute et modifie, ne supprime
   pas de chanson et ne verrouille pas ; Administrateur : tout. Les règles Firestore appliquent les mêmes droits ;
   l'app évite les écritures refusées et le dit. La synchro reprend la version du groupe si un changement interdit
   a été fait ici (js/22-synchro.js, clMayWrite). */
/* élément d'un groupe où je n'ai pas le droit d'écrire (Lecteur, ou groupe dont je ne connais pas encore le rôle) */
const grpRO = x => !!x && spaceOf(x) !== 'me' && !spCanWrite(spaceOf(x));
const grpROMsg = x =>
  spRole(spaceOf(x)) === 'r'
    ? `Tu es Lecteur dans ${spName(spaceOf(x))} : tu ne peux pas modifier ses chansons ni ses listes`
    : `Tu ne peux pas modifier les chansons de ${spName(spaceOf(x))} pour l’instant`;
/* supprimer une chanson d'un groupe : admin seulement */
const grpNoDel = s => !!s && spaceOf(s) !== 'me' && !clIsAdmin(spaceOf(s));

/* listes d'un groupe : un Lecteur ne les modifie pas (l'objet modifié en mémoire est remis comme sur l'appareil) */
{
  const sl0 = saveList;
  saveList = l => {
    if (!grpRO(l)) return sl0(l);
    toast(grpROMsg(l));
    return DB.get('lists', l.id)
      .then(o => {
        if (o) S.lists.set(l.id, o);
        render();
      })
      .catch(() => {});
  };
  const ldel0 = A.ldel;
  A.ldel = (...a) => {
    const l = S.lists.get(S.curList);
    if (grpRO(l)) {
      closeModal();
      return toast(grpROMsg(l));
    }
    return ldel0(...a);
  };
}

/* ---------- verrou des admins (D10) ---------- */
/* chanson d'un groupe verrouillée, et je n'en suis pas admin */
const grpLocked = s => !!s && spaceOf(s) !== 'me' && !!s.lock && !clIsAdmin(spaceOf(s));
/* menu ⋯ de la chanson : verrouiller (admin d'un groupe) */
function grpMenuTiles(s) {
  if (!s || spaceOf(s) === 'me' || !clIsAdmin(spaceOf(s))) return [];
  return [tile('glock', 'lock', s.lock ? 'Déverrouiller' : 'Verrouiller')];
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
  if (CL.roleRev) {
    toast(
      CL.roleRev > 1
        ? CL.roleRev + ' modifications d’un groupe refusées (rôle insuffisant) : elles sont dans l’historique'
        : 'Modification d’un groupe refusée (rôle insuffisant) : elle est dans l’historique'
    );
    CL.roleRev = 0;
    CL.upd.clear();
    return;
  }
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
  if (!CL.upd.size) return;
  const now = [...CL.upd.entries()].map(([id, x]) => ({ id, ...x }));
  CL.upd.clear();
  S.gupd = [...now, ...S.gupd.filter(x => !now.some(y => y.id === x.id))].slice(0, 50);
  toastAct(
    now.length > 1 ? now.length + ' chansons mises à jour' : 'Une chanson mise à jour',
    'Voir les changements',
    'gupd'
  );
}
function grpUpdModal() {
  const rows = S.gupd.filter(x => S.songs.has(x.id));
  modal(
    `${mhead('Mises à jour', 'Les chansons que tu suis avancent avec leur source. L’ancienne version reste dans l’historique.')}${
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

/* ---------- actions ---------- */
{
  const del0 = A.delsong,
    annot0 = A.annot,
    oe0 = openEditor;
  // une chanson verrouillée ne se modifie pas (sauf par un admin) ; un Lecteur ouvre l'éditeur en lecture seule
  openEditor = (s, isNew) => {
    if (!isNew && grpLocked(s)) return toast('Chanson verrouillée par un admin du groupe');
    const ro = !isNew && grpRO(s);
    oe0(s, isNew);
    if (ro && E) {
      E.ro = spaceOf(s);
      rEdit();
    }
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
      if (s && grpLocked(s)) {
        closeModal();
        return toast('Chanson verrouillée par un admin du groupe');
      }
      if (grpNoDel(s)) {
        closeModal();
        return toast(`Seuls les admins de ${spName(spaceOf(s))} peuvent supprimer une chanson`);
      }
      return del0(...a);
    },
    glock: async () => {
      const s = cur();
      closeModal();
      if (!s || spaceOf(s) === 'me' || !clIsAdmin(spaceOf(s))) return;
      if (s.lock) delete s.lock;
      else s.lock = true;
      await saveSong(s);
      toast(s.lock ? 'Verrouillée : seuls les admins peuvent la modifier' : 'Déverrouillée');
      rSong();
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
const annChoice = s => inGroup() || (!!s && spaceOf(s) !== 'me') || !!(s && s.ann && s.ann.length);
const annGrpLabel = s => (spaceOf(s) !== 'me' ? 'Pour le groupe' : 'Pour la chanson');
/* éditeur d'annotation sous la ligne touchée (mode Annoter) */
function ledHTML(s, ln) {
  const ch = annChoice(s),
    k = ch ? S.ed.k || 'me' : 'g',
    lk = grpLocked(s) || grpRO(s),
    now = k === 'me' ? annNotes(s, ln).join('\n') : ln.note || '',
    v = S.ed.dr && S.ed.dr[k] != null ? S.ed.dr[k] : now,
    ph =
      k === 'me'
        ? 'Ta note perso, visible par toi seul'
        : ch && spaceOf(s) !== 'me'
          ? 'Note visible par tout le groupe'
          : 'Ta note pour cette ligne';
  return `<div class="led${k === 'me' ? ' me' : ''}">${
    ch
      ? `<div class="segm ledk" role="group" aria-label="Pour qui"><button data-a="ledk" data-k="me" class="${k === 'me' ? 'on' : ''}" aria-pressed="${k === 'me'}">${ic('me')}Pour moi</button><button data-a="ledk" data-k="g" class="${k === 'g' ? 'on' : ''}" aria-pressed="${k === 'g'}"${lk ? ` disabled title="${grpRO(s) ? 'Tu es Lecteur dans ce groupe' : 'Chanson verrouillée par un admin'}"` : ''}>${lk ? ic('lock') : ''}${annGrpLabel(s)}</button></div>`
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
      // chanson verrouillée, ou Lecteur : les annotations perso restent possibles (elles ne touchent pas au contenu)
      if (!S.annot && (grpLocked(cur()) || grpRO(cur()))) {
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
        if (grpRO(s)) return toast(grpROMsg(s));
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
        if (grpRO(s)) return toast(grpROMsg(s));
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
