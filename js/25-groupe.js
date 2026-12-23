/* ---------- espaces : migration 5.0, verrou, annonces, annotations (specs 5.0) ----------
   Le modèle (sp, fam, up, renvois, couche perso par famille) est décrit dans js/02-modele-import-texte.js et
   js/22-synchro.js. Jusqu'à l'arrivée des groupes multiples (ES2) et du sélecteur d'espace (ES3), l'app se
   comporte comme une app perso : plus de bascule Perso | Groupe ni d'écran propre à Mélod'IMT.
   Ce fichier : migration depuis la 4.x, verrou des admins, annonce des chansons suivies mises à jour,
   annotations perso et partagées. */

/* ---------- migration depuis la 4.x (specs 5.0, § 11, D17) ----------
   Au premier démarrage en 5.0, avant toute lecture : toute chanson devient perso originale (sp: 'me'), quel que soit son ancien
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
/* ancienne sauvegarde d'avant la 5.0, supprimée à la 5.5 */
const BK5 = 'bk5';
async function mig5(songs, lists) {
  let done = null;
  try {
    done = await DB.get('meta', 'mig5');
  } catch (e) {}
  if (done) {
    // la sauvegarde d'avant la 5.0 n'existe plus (5.5) : on efface celle d'un appareil déjà migré
    try {
      if ((await DB.get('meta', BK5)) != null) await DB.del('meta', BK5);
      if (done.bk) await DB.put('meta', { ...done, bk: false }, 'mig5');
    } catch (e) {}
    return null;
  }
  let hist = null,
    tabs = null;
  try {
    [hist, tabs] = await Promise.all([DB.get('meta', 'history'), DB.get('meta', 'tabs')]);
  } catch (e) {}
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
  await DB.put('meta', { at: Date.now(), n: r.songs.length, v2: r.n2, bk: false }, 'mig5');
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
  // cible d'enregistrement (AD1, specs 5.0, § 6.1) : un Lecteur enregistre dans Perso, une chanson verrouillée
  // garde son bouton Enregistrer fermé (la flèche propose Perso) ; voir saveTgt (js/10-editeur.js)
  openEditor = (s, isNew) => oe0(s, isNew);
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
  return `<section class="annd"><h3>${ic('me')}Annotations détachées</h3><p class="sm">Leur ligne a été modifiée ou supprimée.${S.vis ? '' : ' « Raccrocher », puis touche la bonne ligne.'}</p>${det
    .map(i => {
      const x = s.ann[i];
      return `<div class="annx${i === pick ? ' on' : ''}"><div class="lnn me">${esc(x.note)}</div>${x.txt || x.part ? `<p class="sm">Était sous ${x.txt ? '« ' + esc(x.txt.length > 60 ? x.txt.slice(0, 60) + '…' : x.txt) + ' »' : 'une ligne'}${x.part ? ' (' + esc(x.part) + ')' : ''}</p>` : ''}${S.vis ? '' : `<div class="row"><button class="btn" data-a="annpick" data-i="${i}">${ic('link')}Raccrocher</button><button class="btn dan" data-a="anndel" data-i="${i}">${ic('trash')}Supprimer</button></div>`}</div>`;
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

/* ---------- page Groupes (specs 5.0, § 8.1, ES3) ----------
   Plus › Compte et groupes : une ligne par groupe (nom, rôle, nombre de membres), « Créer un groupe », puis la page
   d'un groupe : nom (modifiable par un admin), membres et rôles, inviter par adresse et rôle, changer un rôle,
   retirer un membre. Tout s'écrit dans groups/{gid} ({ name, owner, m, emails, u }, specs § 3.3) ; les règles
   Firestore font foi, l'app n'affiche les boutons qu'à ceux qui y ont droit. Quitter, transférer la propriété et
   supprimer le groupe : js/36-vie-groupe.js (VG1, vgGroupCardsHTML). */
const GP = { open: null, busy: false, songs: false, inv: false, allMem: false, invR: 'e', own: '' };
const GP_ROLES = [
  ['a', 'Administrateur'],
  ['e', 'Éditeur'],
  ['r', 'Lecteur']
];
const gpRoleName = r => (GP_ROLES.find(x => x[0] === r) || ['', 'Lecteur'])[1];
const gpMe = () => ((CL.user && CL.user.email) || '').toLowerCase();
const gpData = gid => {
  const g = CL.grps.get(gid);
  return g && g.st === 'in' && g.data && !g.data.del ? g.data : null;
};
const gpMembers = d => (d && d.m && typeof d.m === 'object' ? Object.keys(d.m) : []);
const gpRoleOf = (d, em) => (d.owner === em ? 'a' : d.m && ['a', 'e', 'r'].includes(d.m[em]) ? d.m[em] : 'r');
/* groupes que je vois (membre, groupe vivant), dans l'ordre des noms */
const gpList = () =>
  grpLibs()
    .filter(g => gpData(g))
    .sort((a, b) => spName(a).localeCompare(spName(b), 'fr', { sensitivity: 'base' }));
const gpReady = () => !!(CL.user && CL.fs && CL.acc === 'ok');

/* carte « Groupes » de Compte et groupes */
function groupsCardHTML() {
  if (!CLOUD_ON || !CL.user || CL.acc !== 'ok') return '';
  const L = gpList(),
    me = gpMe();
  return `<div class="card2" id="grpcard" data-fold="grp"${Object.keys(VG.del).length ? ' data-need="Suppression en cours"' : ''}><h2 class="hlph2">Groupes${aideBtn('groupe', 'groupes')}</h2>${
    L.length
      ? `<ul class="hl gpl">${L.map(g => {
          const d = gpData(g),
            n = gpMembers(d).length;
          return `<li class="lrow"><button class="o" data-a="grpopen" data-id="${esc(g)}"><span style="color:var(--ch)">${ic('user')}</span><span><span class="t1">${esc(spName(g))}</span><span class="a1">${esc(gpRoleName(gpRoleOf(d, me)))} · ${plural(n, 'membre')}</span></span></button><span style="color:var(--mute)">${ic('right')}</span></li>`;
        }).join('')}</ul>`
      : '<p class="sm">Tu ne fais partie d’aucun groupe. Crée-en un pour partager des chansons et des listes avec des amis, ou attends qu’un admin t’invite avec ton adresse e-mail.</p>'
  }<button class="btn acc" style="margin-top:10px" data-a="grpnew">${ic('plus')}Créer un groupe</button>${vgDelHTML()}</div>`;
}
/* après un changement de groupe (synchro, écriture) : remet la carte et la page du groupe à jour */
function grpRefresh() {
  const c = $('#grpcard');
  if (c) {
    const h = groupsCardHTML();
    if (h) c.outerHTML = h;
    else c.remove();
  } else if (S.view === 'mset' && S.moreSec === 'compte' && !GP.open && groupsCardHTML()) {
    const cl = $('#clcard');
    if (cl) cl.insertAdjacentHTML('afterend', groupsCardHTML());
  }
  if (GP.open && S.view === 'mset' && S.moreSec === 'compte') {
    if (!gpData(GP.open)) {
      GP.open = null;
      rMore();
    } else gpRender(true);
  }
}
/* super admin : liste des comptes admis, dessinée par l'app (pas la liste native du navigateur, peu fiable au téléphone),
   pour inviter sans retaper l'adresse. Dans une fenêtre « Choisir un compte » (bouton de la page Inviter), filtrée par nom ou adresse.
   Lue une fois : « access » (ok == true : ni les comptes en attente, ni les refusés) complété par la fiche
   users/{uid} (nom, et adresse quand l'accès n'en porte pas). Les autres utilisateurs n'y touchent pas. */
const GPADM = { l: null, busy: false, err: false };
function gpAdmLoad() {
  if (GPADM.l || GPADM.busy || !isSuperUser() || !gpReady() || !navigator.onLine) return;
  GPADM.busy = true;
  GPADM.err = false;
  Promise.all([
    CL.fs.collection('access').limit(500).get(),
    CL.fs.collection('users').limit(500).get().catch(() => null)
  ])
    .then(([ac, us]) => {
      clCount(Math.max(1, ac.size) + (us ? Math.max(1, us.size) : 0), 0);
      const prof = new Map();
      if (us) us.docs.forEach(x => prof.set(x.id, x.data() || {}));
      const seen = new Set();
      GPADM.l = ac.docs
        .filter(x => (x.data() || {}).ok === true)
        .map(x => {
          const a = x.data() || {},
            pr = prof.get(x.id) || {};
          return { em: gpMail(a.email || pr.email || ''), nm: String(pr.name || '').trim() };
        })
        .filter(x => x.em && !seen.has(x.em) && seen.add(x.em))
        .sort((a, b) => a.em.localeCompare(b.em, 'fr', { sensitivity: 'base' }));
    })
    .catch(() => {
      GPADM.err = true;
    })
    .then(() => {
      GPADM.busy = false;
      gpSugDraw();
    });
}
const gpAdmWho = x => `<span class="t1">${esc(x.nm || x.em.split('@')[0])}</span><span class="a1">${esc(x.em)}</span>`;
function gpSugDraw() {
  const box = $('#gpsug'),
    inp = $('#gpq');
  if (!box || !inp) return;
  const d = gpData(GP.open),
    q = inp.value.trim().toLowerCase();
  if (!GPADM.l) {
    box.innerHTML = `<p class="sm" role="status">${GPADM.err ? 'Liste indisponible : saisis l’adresse à la main.' : 'Chargement des comptes…'}</p>`;
    return;
  }
  const mem = new Set(gpMembers(d)),
    free = GPADM.l.filter(x => !mem.has(x.em)),
    hit = free.filter(x => !q || x.em.includes(q) || x.nm.toLowerCase().includes(q)).slice(0, 50);
  box.innerHTML = hit.length
    ? hit.map(x => `<button type="button" class="gpsi" data-a="gpsug" data-em="${esc(x.em)}">${gpAdmWho(x)}</button>`).join('')
    : `<p class="sm" role="status">${
        !free.length
          ? 'Aucun autre compte admis à proposer : tous les comptes admis sont déjà dans ce groupe.'
          : 'Aucun compte admis ne correspond. Tu peux saisir l’adresse à la main.'
      }</p>`;
}
document.addEventListener('input', e => e.target && e.target.id === 'gpq' && gpSugDraw());
/* page d'un groupe (dans #v-mset) */
/* chansons du groupe (specs 5.25) : celles qu'il a créées ou modifiées (S.songs, espace = le groupe), sans le
   catalogue ni les renvois ; même recherche et mêmes filtres que l'onglet Recherche, ouverture normale */
const gpDe = n => (/^[aeiouyhàâéèêëîïôöûü]/i.test(String(n || '')) ? 'd’' : 'de ') + n;
const gpSongs = gid => [...S.songs.values()].filter(s => s.sp === gid);
const gpSkState = { sf: null, open: false };
let GP_SK = null;
function gpSkTags(s) {
  const u = s.up && s.up.s;
  const [t, c] = u
    ? ['Modifiée · ' + (u === 'officiel' || u === 'me' || CL.grps.get(u) ? spName(u) : 'un autre groupe'), u === 'officiel' ? 'of' : 'gr']
    : s.from
      ? ['Dupliquée', 'gr']
      : ['Création du groupe', 'gr'];
  return `<span class="adtags"><span class="adpo ${c}">${esc(t)}</span></span>`;
}
function gpSongPicker() {
  if (GP_SK) return GP_SK;
  GP_SK = songPicker({
    key: 'gpsongs',
    root: null,
    mode: 'open',
    inputId: 'gpsq',
    label: 'Chercher dans les chansons du groupe',
    state: gpSkState,
    src: () => (GP.open ? gpSongs(GP.open) : []),
    tags: gpSkTags,
    onOpen: id => {
      const g = GP.open;
      openSong(id);
      if (S.cur === id) {
        S.gpFrom = { gid: g, id };
        if (S.view === 'song') rSong();
      }
      // bandeau « ‹ Chansons de … » et retour de l'appareil (js/04, js/08)
    },
    empty: () => '<li class="empty" style="display:block;border:0"><p class="b1">Aucune chanson dans ce groupe pour l’instant</p></li>'
  });
  return GP_SK;
}
function gpSongsRender(gid, d) {
  const v = $('#v-mset');
  sbUndock();
  v.innerHTML = `<button class="btn back" data-a="gpsback">${ic('back')}${esc(d.name || spName(gid))}</button><h1>Chansons de ${esc(d.name || spName(gid))}</h1><p class="sm">Les chansons créées dans le groupe et les versions qu’il a modifiées. Le catalogue officiel n’en fait pas partie.</p><div id="gpsk"></div>`;
  const P = gpSongPicker();
  if (P.o.root !== $('#gpsk')) P.limit = P.o.limit || 200;
  P.o.root = $('#gpsk');
  P.render();
}
/* page d'un groupe (GP2, 5.39) : une seule page pour les quatre rôles, chacun ne voit que ce qu'il peut faire.
   En-tête (nom, crayon pour renommer, étiquette du rôle, membres, phrase du rôle), bandeau des propositions
   (js/35, seulement s'il y en a), tuiles Chansons et Listes, membres (repliés après 4 ; un admin touche une ligne
   pour changer le rôle ou exclure ; « + Inviter » en face du titre), puis Quitter ou Gestion du groupe (js/36).
   Les fenêtres (renommer, membre, inviter, transférer) passent par modal(). */
const GP_HELP = {
  r: 'Tu lis les chansons et les listes du groupe et tu peux les copier chez toi. Pour changer une chanson, propose tes changements.',
  e: 'Tu ajoutes et modifies les chansons et les listes du groupe, et tu examines les propositions.',
  a: 'En plus des chansons et des listes, tu gères les membres et le nom du groupe.',
  o: 'Tu as tous les droits d’un administrateur, et toi seul peux transférer ou supprimer le groupe.'
};
const GP_RDESC = {
  r: 'Lit et copie chez lui, peut proposer des changements',
  e: 'Ajoute et modifie chansons et listes',
  a: 'Gère aussi les membres et le nom du groupe'
};
const GP_MEMN = 4; // membres montrés avant « Voir les N membres »
/* rôle affiché : 'o' propriétaire, sinon 'a', 'e', 'r' */
const gpKind = (d, em) => (d.owner === em ? 'o' : gpRoleOf(d, em));
const gpKindName = k => (k === 'o' ? 'Propriétaire' : gpRoleName(k));
/* nom d'un membre : celui qu'il a écrit dans le groupe (nm), le mien, sinon le début de l'adresse */
const gpName = (d, em) => String((d.nm && d.nm[em]) || (em === gpMe() && myName()) || em.split('@')[0]).slice(0, 60);
const gpChip = k => `<span class="gprl gprl-${k}">${esc(gpKindName(k))}</span>`;
const gpLists = gid => listsSorted().filter(l => spaceOf(l) === gid);
/* chaque membre écrit son nom dans le groupe (nm.{adresse}), pour que les autres le voient sans lire son profil.
   Une fois par session et par groupe ; un refus (règles pas encore publiées) n'est pas réessayé. */
const GP_NM = new Set();
function gpNameSync() {
  const me = gpMe(),
    nm = myName();
  if (!me || !nm || !gpReady() || !navigator.onLine || !window.firebase || !firebase.firestore) return;
  for (const g of gpList()) {
    const d = gpData(g);
    if (!d || GP_NM.has(g) || (d.nm && d.nm[me] === nm)) continue;
    GP_NM.add(g);
    CL.fs
      .collection('groups')
      .doc(g)
      .update(new firebase.firestore.FieldPath('nm', me), nm)
      .then(() => clCount(0, 1))
      .catch(e => console.warn('groupe nom', e && e.code));
  }
}
function gpMemRow(d, em, adm, me) {
  const k = gpKind(d, em),
    nm = gpName(d, em),
    inner = `<span class="gpav" aria-hidden="true">${esc(nm.charAt(0).toUpperCase())}</span><span class="gpwho"><span class="t1">${esc(nm)}${em === me ? ' <small>(toi)</small>' : ''}</span><span class="a1">${esc(em)}</span></span>${gpChip(k)}`;
  return adm && k !== 'o'
    ? `<li><button class="gpmr" data-a="gpmem" data-em="${esc(em)}" aria-label="${esc(nm)} : changer le rôle ou exclure">${inner}<span class="gpchev">${ic('right')}</span></button></li>`
    : `<li><div class="gpmr">${inner}</div></li>`;
}
function gpRender() {
  const v = $('#v-mset'),
    d = gpData(GP.open);
  if (!v || !d) return;
  if (GP.songs) return gpSongsRender(GP.open, d);
  if (GP.inv) return gpInvRender(GP.open, d);
  const gid = GP.open,
    me = gpMe(),
    adm = clIsAdmin(gid),
    k = gpKind(d, me),
    ord = { o: 0, a: 1, e: 2, r: 3 },
    mem = gpMembers(d).sort(
      (a, b) => ord[gpKind(d, a)] - ord[gpKind(d, b)] || gpName(d, a).localeCompare(gpName(d, b), 'fr', { sensitivity: 'base' })
    ),
    nS = gpSongs(gid).length,
    nL = gpLists(gid).length,
    cut = mem.length > GP_MEMN && !GP.allMem,
    shown = cut ? mem.slice(0, GP_MEMN) : mem,
    busy = GP.busy ? ' disabled' : '';
  v.innerHTML = `<button class="btn back" data-a="grpback">${ic('back')}Compte et groupes</button>
  <div class="gphd"><h1>${esc(d.name || spName(gid))}${adm ? `<button class="gpren" data-a="grpren" aria-label="Renommer le groupe"${busy}>${ic('edit')}</button>` : ''}</h1>
  <p class="gpmeta">${gpChip(k)}<span>· ${plural(mem.length, 'membre')}</span></p><p class="sm gphelp">${GP_HELP[k]}</p></div>
  <div id="gpslot"></div>
  <div class="gptiles"><button class="gptile" data-a="gpsongs"${nS ? '' : ' aria-disabled="true"'}><span class="gpti">${ic('music')}</span><span class="gptn">${nS}</span><span class="gptl">${nS > 1 ? 'Chansons' : 'Chanson'} ${ic('right')}</span></button><button class="gptile" data-a="gplists"${nL ? '' : ' aria-disabled="true"'}><span class="gpti">${ic('list')}</span><span class="gptn">${nL}</span><span class="gptl">${nL > 1 ? 'Listes' : 'Liste'} ${ic('right')}</span></button></div>
  <h2 class="gph2">Membres${adm ? `<button class="btn acc gpinv" data-a="grpinvopen"${busy}>${ic('plus')}Inviter</button>` : ''}</h2>
  <ul class="gpml" id="gpml">${shown.map(em => gpMemRow(d, em, adm, me)).join('')}${
    mem.length > GP_MEMN
      ? `<li><button class="gpmore" data-a="gpallmem">${cut ? `Voir les ${mem.length} membres` : 'Réduire la liste'}</button></li>`
      : ''
  }</ul>
  ${vgGroupCardsHTML(gid, d)}`;
  gpNameSync();
}
/* page « Inviter dans le groupe » (5.60) : adresse, rôle, bouton ; le super admin a en plus « Choisir un compte » */
function gpInvRender(gid, d) {
  const old = ($('#gpem') || {}).value || ''; // une mise à jour de la page ne vide pas le champ
  $('#v-mset').innerHTML = `<button class="btn back" data-a="grpinvback">${ic('back')}${esc(d.name || spName(gid))}</button>
  <div class="gpinvp"><h1>Inviter dans le groupe</h1><p class="sm">La personne verra le groupe à sa prochaine connexion, sans rien avoir à accepter.</p>
  <label class="gplab" for="gpem">Adresse e-mail</label><input type="email" id="gpem" maxlength="120" placeholder="adresse@exemple.fr" autocomplete="off" style="width:100%">${isSuperUser() ? `<button class="btn" style="margin-top:8px" data-a="gppick">${ic('user')}Choisir un compte</button>` : ''}
  <p class="gplab">Rôle</p><div class="gpros">${gpRoleBtns(GP.invR, 'gpinvr')}</div>
  <button class="big acc" style="width:100%;margin-top:12px" data-a="grpinv"${GP.busy ? ' disabled' : ''}>${ic('plus')}Inviter</button></div>`;
  if (old && $('#gpem')) $('#gpem').value = old;
}
/* fenêtres de la page : choix d'un rôle (même présentation partout) */
const gpRoleBtns = (sel, act, em) =>
  GP_ROLES.slice()
    .reverse()
    .map(
      ([r, n]) =>
        `<button class="gpro${r === sel ? ' on' : ''}" data-a="${act}" data-r="${r}"${em ? ` data-em="${esc(em)}"` : ''} aria-pressed="${r === sel}"><b>${n}</b><small>${GP_RDESC[r]}</small></button>`
    )
    .join('');
/* modification atomique du document du groupe : fn(m, x) change m (rôles) et rend { name? } ou un texte d'erreur */
async function gpEdit(gid, fn) {
  if (!gpReady() || !navigator.onLine) return toast('Pas de réseau : modifie un groupe en ligne');
  if (GP.busy) return;
  GP.busy = true;
  if (GP.open === gid) gpRender(true);
  let err = '';
  try {
    const ref = CL.fs.collection('groups').doc(gid);
    await CL.fs.runTransaction(async tx => {
      const s = await tx.get(ref),
        x = s.exists ? s.data() || {} : null;
      if (!x) throw { code: 'not-found' };
      const m = { ...(x.m || {}) },
        r = fn(m, x);
      if (typeof r === 'string') {
        err = r;
        return;
      }
      const o = { m, emails: Object.keys(m), u: Date.now() };
      if (r && typeof r.name === 'string') o.name = r.name;
      if (r && typeof r.owner === 'string') o.owner = r.owner; // transfert de propriété (VG1)
      // noms des membres (GP2) : ceux des anciens membres partent avec la prochaine modification d'un admin
      if (x.nm && typeof x.nm === 'object' && Object.keys(x.nm).some(e => !m[e]))
        o.nm = Object.fromEntries(Object.entries(x.nm).filter(([e]) => m[e]));
      tx.update(ref, o);
    });
    clCount(1, err ? 0 : 1);
  } catch (e) {
    console.warn('groupe', e && e.code);
    err =
      e && e.code === 'permission-denied'
        ? 'Les règles de la base refusent cette modification (tu n’es peut-être plus administrateur)'
        : e && e.code === 'not-found'
          ? 'Ce groupe n’existe plus'
          : 'Impossible de modifier le groupe' + (e && e.code ? ' (' + e.code + ')' : '');
  }
  GP.busy = false;
  if (err) toast(err);
  if (GP.open === gid && gpData(gid)) gpRender(true);
  return !err;
}
const gpMail = v => {
  const e = String(v || '')
    .trim()
    .toLowerCase();
  return e.length <= 120 && /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(e) ? e : '';
};
Object.assign(A, {
  grpopen: b => {
    if (!gpData(b.dataset.id)) return;
    GP.open = b.dataset.id;
    GP.inv = false;
    GP.songs = false;
    GP.allMem = false;
    gpRender();
    scrollTo(0, 0);
  },
  // la liste des chansons est une entrée de l'historique : le retour de l'appareil ramène à la page du groupe
  gpsongs: () => {
    if (!GP.open || !gpData(GP.open)) return;
    GP.songs = true;
    history.pushState({ v: 'mset', gs: 1 }, '');
    gpRender();
    scrollTo(0, 0);
  },
  gpsback: () => {
    if (history.state && history.state.gs) return history.back();
    GP.songs = false;
    gpRender();
    scrollTo(0, 0);
  },
  // bandeau de la chanson ouverte depuis la liste : retour à la liste des chansons du groupe
  gpsrback: () => {
    const f = S.gpFrom;
    if (history.state && history.state.v === 'song') return history.back();
    S.gpFrom = null;
    if (f && gpData(f.gid)) {
      GP.open = f.gid;
      GP.songs = true;
      S.moreSec = 'compte';
      show('mset');
      history.pushState({ v: 'mset', gs: 1 }, '');
    } else show('search');
  },
  grpback: () => {
    GP.open = null;
    GP.inv = false;
    GP.songs = false;
    rMore();
    scrollTo(0, 0);
  },
  grpnew: () => {
    if (!gpReady()) return toast('Connecte-toi et attends l’acceptation de ton compte pour créer un groupe');
    modal(
      `<h2>Créer un groupe</h2><p class="sm">Tu en seras le propriétaire et l’administrateur. Tu pourras ensuite inviter des personnes avec leur adresse e-mail.</p><input type="text" id="gpnn" maxlength="60" placeholder="Nom du groupe, ex. Chorale du jeudi" aria-label="Nom du groupe" style="width:100%;margin:10px 0"><div class="g2"><button class="big" data-a="mclose">Annuler</button><button class="big acc" data-a="grpmk">Créer</button></div>`
    );
    setTimeout(() => $('#gpnn') && $('#gpnn').focus(), 50);
  },
  grpmk: async () => {
    const name = (($('#gpnn') || {}).value || '').trim().slice(0, 60),
      me = gpMe();
    if (!name) return toast('Donne un nom au groupe');
    if (!gpReady() || !navigator.onLine || !me) return toast('Pas de réseau : crée le groupe en ligne');
    const id = 'g' + gid().replace(/[^a-z0-9]/g, '').slice(-12);
    closeModal();
    try {
      await CL.fs
        .collection('groups')
        .doc(id)
        .set({ name, owner: me, m: { [me]: 'a' }, emails: [me], u: Date.now() });
      clCount(0, 1);
      logAdd('gcree', { g: id, n: name });
    } catch (e) {
      console.warn('groupe', e && e.code);
      return toast('Impossible de créer le groupe' + (e && e.code ? ' (' + e.code + ')' : ''));
    }
    // la découverte le trouvera aussi ; on n'attend pas
    clSetGroups([...LIBS.slice(1), id]);
    CL.meta.gl = [...new Set([...(CL.meta.gl || []), id])];
    clSaveMeta();
    toast('Groupe « ' + name + ' » créé');
    GP.open = id;
    if (S.view === 'mset' && S.moreSec === 'compte') setTimeout(() => (gpData(id) ? gpRender() : rMore()), 400);
  },
  // listes du groupe : l'onglet Listes, filtré sur le groupe (5.34)
  gplists: () => {
    const g = GP.open;
    if (!g || !gpLists(g).length) return;
    S.prefs.lspc = g;
    savePrefs();
    show('lists');
  },
  gpallmem: () => {
    GP.allMem = !GP.allMem;
    gpRender();
  },
  grpren: () => {
    const d = gpData(GP.open);
    if (!d || !clIsAdmin(GP.open)) return;
    modal(
      `<h2>Renommer le groupe</h2><input type="text" id="gpname" maxlength="60" value="${esc(d.name || '')}" aria-label="Nom du groupe" style="width:100%;margin:10px 0"><div class="g2"><button class="big" data-a="mclose">Annuler</button><button class="big acc" data-a="grpname">Renommer</button></div>`
    );
    setTimeout(() => $('#gpname') && $('#gpname').select(), 50);
  },
  grpname: () => {
    const gid = GP.open,
      name = (($('#gpname') || {}).value || '').trim().slice(0, 60);
    if (!gid || !name) return toast('Le nom ne peut pas être vide');
    closeModal();
    if (gpData(gid) && gpData(gid).name === name) return;
    gpEdit(gid, () => ({ name })).then(ok => ok && toast('Groupe renommé'));
  },
  // un admin touche un membre : son rôle (trois boutons, le sien surligné) ou l'exclure
  gpmem: b => {
    const g = GP.open,
      d = gpData(g),
      em = b.dataset.em;
    if (!d || !em || !clIsAdmin(g) || em === d.owner || !gpMembers(d).includes(em)) return;
    modal(
      `<h2>${esc(gpName(d, em))}</h2><p class="sm">${esc(em)}</p><div class="gpros">${gpRoleBtns(gpRoleOf(d, em), 'gprole', em)}</div><button class="gpexc" data-a="grprm" data-em="${esc(em)}">Exclure du groupe…</button>`
    );
  },
  gprole: b => {
    const gid0 = GP.open,
      em = b.dataset.em,
      ro = b.dataset.r;
    if (!gid0 || !em || !['a', 'e', 'r'].includes(ro)) return;
    closeModal();
    if (gpRoleOf(gpData(gid0) || {}, em) === ro) return;
    gpEdit(gid0, (m, x) => {
      if (em === x.owner) return 'Le propriétaire reste administrateur';
      if (!m[em]) return em + ' ne fait plus partie du groupe';
      m[em] = ro;
    }).then(ok => {
      if (!ok) return;
      logAdd('role', { g: gid0, n: (gpData(gid0) || {}).name, txt: em + ' : ' + gpRoleName(ro) });
      toast('Rôle de ' + gpName(gpData(gid0) || {}, em) + ' : ' + gpRoleName(ro).toLowerCase());
    });
  },
  // « Inviter » est une page (5.60) : le clavier ne cache plus le champ ; entrée de l'historique, le retour ramène au groupe
  grpinvopen: () => {
    if (!GP.open || !clIsAdmin(GP.open)) return;
    GP.invR = 'e';
    GP.inv = true;
    history.pushState({ v: 'mset', gi: 1 }, '');
    gpRender();
    scrollTo(0, 0);
  },
  grpinvback: () => {
    if (history.state && history.state.gi) return history.back();
    GP.inv = false;
    gpRender();
    scrollTo(0, 0);
  },
  gpinvr: b => {
    GP.invR = b.dataset.r;
    for (const x of document.querySelectorAll('.gpinvp .gpro')) {
      x.classList.toggle('on', x === b);
      x.setAttribute('aria-pressed', x === b);
    }
  },
  // super admin : fenêtre de choix d'un compte admis, avec filtre (la liste n'est plus collée au champ)
  gppick: () => {
    if (!isSuperUser()) return;
    modal(
      `<h2>Choisir un compte</h2><input type="search" id="gpq" placeholder="Filtrer par nom ou adresse" autocomplete="off" aria-label="Filtrer les comptes" style="width:100%;margin:8px 0"><div id="gpsug" class="gpsug"></div><div class="g2" style="margin-top:8px"><button class="big" data-a="mclose">Annuler</button></div>`
    );
    gpAdmLoad();
    gpSugDraw();
    setTimeout(() => $('#gpq') && $('#gpq').focus(), 50);
  },
  gpsug: b => {
    const i = $('#gpem');
    closeModal();
    if (i) i.value = b.dataset.em || '';
    const r = $('.gpinvp .gpro.on');
    if (r) r.focus();
  },
  grpinv: () => {
    const gid = GP.open,
      em = gpMail(($('#gpem') || {}).value),
      ro = ['a', 'e', 'r'].includes(GP.invR) ? GP.invR : 'e';
    if (!gid) return;
    if (!em) return toast('Saisis une adresse e-mail valide');
    gpEdit(gid, m => {
      if (m[em]) return em + ' fait déjà partie du groupe';
      if (Object.keys(m).length >= 200) return 'Un groupe est limité à 200 membres';
      m[em] = ro;
    }).then(ok => {
      if (!ok) return;
      if (GP.inv) {
        if (history.state && history.state.gi) history.back();
        else {
          GP.inv = false;
          gpRender();
        }
      }
      toast(em + ' invité·e comme ' + gpRoleName(ro).toLowerCase());
    });
  },
  grprm: b => {
    const gid = GP.open,
      em = b.dataset.em;
    if (!gid || !em) return;
    ask(
      `Exclure ${em} du groupe ? Son accès en ligne est coupé tout de suite. À sa prochaine synchro, son appareil efface les chansons et les listes du groupe, après lui avoir proposé d’en garder une copie perso. Ce qu’un appareil resté hors ligne a déjà reçu ne peut pas être repris.`,
      'Exclure',
      () =>
        gpEdit(gid, (m, x) => {
          if (em === x.owner) return 'Le propriétaire ne peut pas être retiré';
          if (!m[em]) return em + ' ne fait plus partie du groupe';
          delete m[em];
        }).then(ok => {
          if (!ok) return;
          logAdd('excl', { g: gid, n: (gpData(gid) || {}).name, txt: em });
          toast(em + ' exclu·e du groupe');
        })
    );
  }
});
