/* ---------- nouvelle version de la source, propositions, boîte de réception (specs 5.0, § 7 ; AD3) ----------
   § 7.1 Signal : une adaptation (champ up = { s, id, u }) dont la source a une date plus récente que up.u porte un
   point sur son étiquette de version, et son menu dit « Nouvelle version de Groupe A ». Calcul sur l'appareil.
   § 7.2 Comparer (diffModal) et Récupérer des éléments : écran de fusion avec base = la version de la source à up.u
   (historique de l'appareil, sinon historique en ligne de la source, sinon comparaison à deux) ; chaque changement
   de la source est un choix, rien n'est repris tout seul. Le résultat est une nouvelle version de l'adaptation,
   up.u passe à la date de la source.
   § 7.3 Propositions vers un groupe (D11) : depuis une adaptation perso (menu de l'étiquette), ou par un Lecteur
   depuis l'éditeur (« Proposer au groupe ? »). Document groups/{g}/props/{fam}~{uid} = { j, fam, id, by, n?, txt?,
   u } (règles ES2 : création seulement, lecture et suppression par a, e et l'auteur) ; j est le contenu proposé,
   avec up = la version du groupe dont il part. L'identifiant porte l'uid de l'auteur : c'est là que part sa
   notification. Examen par les Éditeurs et Admins : page du groupe › Propositions · N ; Tout accepter, Choisir des
   passages, Refuser (message facultatif). La proposition est ensuite effacée, l'auteur notifié.
   § 7.4 Boîte de réception users/{uid}/inbox = { k, g, fam, id, by, n?, txt, u } : écoutée dès que le compte est
   accepté (même sans synchro perso), montrée en bandeau discret dans la recherche, effacée en ligne une fois vue.
   Types : prop-ok (acceptée en entier : l'adaptation perso devient suivie si elle n'a pas changé depuis, D7),
   prop-part, prop-non, invit (invitation dans un groupe : vue par la découverte des groupes, voir clDiscover). */

/* ---------- § 7.1 signal ---------- */
/* source d'une adaptation, si elle est accessible sur l'appareil (même famille, autre version) */
function adSrc(s) {
  if (!s || !s.up || s._demo || typeof s.up.id !== 'string') return null;
  const v = S.songs.get(s.up.id);
  return v && v.id !== s.id && !v._demo && verOk(v) && (v.fam || famOf(v.id)) === (s.fam || famOf(s.id))
    ? v
    : null;
}
/* la source a-t-elle une version plus récente que celle dont l'adaptation est partie ? */
const adNew = s => {
  const v = adSrc(s);
  return v && +v.updated > (+s.up.u || 0) ? v : null;
};
/* point sur l'étiquette de version (js/08-chanson.js, verTagHTML) */
const verDot = s =>
  adNew(s)
    ? `<span class="vdot" role="img" aria-label="nouvelle version de ${esc(spName(s.up.s))}"></span>`
    : '';
/* on peut écrire la version affichée (pour Récupérer) */
const adCanW = s => !!s && (spaceOf(s) === 'me' || spCanWrite(spaceOf(s))) && !grpLocked(s);
const dayFmt = t =>
  t ? new Date(+t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

/* ---------- § 7.2 comparer et récupérer ---------- */
/* version de la source à la date u : elle-même, l'historique de l'appareil, puis l'historique en ligne */
async function adBase(src, u) {
  u = +u || 0;
  if (!src || !u) return null;
  if (+src.updated === u) return clone(strip(src));
  try {
    const v = (await DB.versionsOf(src.id)).find(x => x.snap && +x.snap.updated === u);
    if (v) return clone(v.snap);
  } catch (e) {}
  const lb = spaceOf(src);
  if (!CL.user || !CL.fs || CL.acc !== 'ok' || !navigator.onLine) return null;
  // historique en ligne : lu par tout rôle d'un groupe ; celui du catalogue par le super admin seulement
  if (lb === 'officiel' ? !isSuperUser() : lb !== 'me' && !grpIn(lb)) return null;
  try {
    const d = await clCol(lb, 's').doc(src.id).collection('h').doc(String(u)).get();
    clCount(1, 0);
    const x = d.exists ? d.data() : null;
    if (x && typeof x.j === 'string') {
      const o = normalizeSong({ ...JSON.parse(x.j), sp: lb });
      if (o) return o;
    }
  } catch (e) {
    console.warn('historique de la source', e && e.code);
  }
  return null;
}
function adCmp(s) {
  const v = adSrc(s);
  if (!v) return toast('La source n’est pas accessible');
  closeModal();
  diffModal({
    title: s.title,
    a: clone(strip(v)),
    b: clone(strip(s)),
    la: 'Nouvelle version de ' + spName(spaceOf(v)),
    lb: 'Ma version (' + verLabel(s) + ')',
    back: verMenu,
    backLbl: 'Versions',
    actions: adCanW(s) ? [{ label: 'Récupérer des éléments', cls: 'acc', fn: () => adPull(s.id) }] : []
  });
}
async function adPull(id) {
  const s = S.songs.get(id),
    v = adSrc(s);
  if (!v) return toast('La source n’est pas accessible');
  if (!adCanW(s)) return toast(grpLocked(s) ? 'Chanson verrouillée par un admin du groupe' : grpROMsg(s));
  closeModal();
  const o = await adBase(v, s.up.u),
    mine = clone(strip(s)),
    nm = spName(spaceOf(v));
  mergeModal({
    title: s.title,
    h2: 'Récupérer des éléments de ' + nm,
    o: o || mine, // sans base : comparaison à deux (chaque différence est un choix)
    a: mine,
    b: clone(strip(v)),
    all: true,
    la: 'Ma version',
    lb: 'Nouvelle source',
    ok: 'Récupérer',
    intro: o
      ? `Ce qui a changé dans ${nm} depuis la version dont ton adaptation est partie (${dayFmt(s.up.u)}). Tes propres changements sont gardés.`
      : `La version de ${nm} dont ton adaptation est partie n’est plus dans l’historique : comparaison des deux versions.`,
    done: async song => {
      const c0 = S.songs.get(id);
      if (!c0) return;
      const n = { ...clone(song), ...spKeep(c0), created: c0.created };
      n.up = { ...c0.up, u: +v.updated };
      for (const f of PERSO) if (c0[f] !== undefined) n[f] = clone(c0[f]);
      await addVersion(c0);
      await saveSong(n);
      // tout repris : l'adaptation perso est identique à sa source, elle la suit (pas de doublon, 5.73)
      const t = await dupFollow(n);
      if (t) {
        toast('Tout est repris : ' + dupTxt(t));
        return dupShow(t);
      }
      clSendNow(n.id);
      toast('Nouvelle version de ton adaptation enregistrée');
      if (S.view === 'song' && S.cur === n.id) rSong();
    }
  });
}

/* ---------- § 7.3 propositions : côté auteur ---------- */
/* propositions envoyées depuis cet appareil : 'g/fam' → { at, id: adaptation perso, upd: sa date à l'envoi }
   (meta › propsent) : à l'acceptation, l'adaptation devient suivie si elle n'a pas changé depuis (D7) */
const PRS = { m: null };
async function propRecs() {
  if (!PRS.m) {
    let o = null;
    try {
      o = await DB.get('meta', 'propsent');
    } catch (e) {}
    PRS.m = o && typeof o === 'object' ? o : {};
  }
  return PRS.m;
}
const propRecSave = () => saveMeta('propsent', PRS.m || {});
const propRecOf = (g, fam) => (PRS.m && PRS.m[g + '/' + fam]) || null;
/* contenu identique (champs fusionnés et corps de la chanson) ? */
const propSame = (x, y) =>
  !!x &&
  !!y &&
  songBody(x).join('\n') === songBody(y).join('\n') &&
  Object.keys(MFIELDS).every(f => jeq(x[f], y[f]));
/* groupe vers lequel l'adaptation perso affichée peut être proposée */
function propGrpOf(s) {
  if (!s || s._demo || spaceOf(s) !== 'me' || !s.up) return '';
  const g = s.up.s;
  return g && g !== 'me' && g !== 'officiel' && grpIn(g) && spRole(g) ? g : '';
}
let PQ = null; // proposition en cours d'écriture : { g, fam, id, song, fromEd }
function propAsk(q) {
  if (!CL.user || !CL.fs || CL.acc !== 'ok')
    return toast('Connecte-toi pour proposer une modification' + (q.g === 'officiel' ? ' au catalogue' : ' au groupe'));
  PQ = q;
  const off = q.g === 'officiel',
    nm = spName(q.g);
  modal(
    `${mhead(
      off ? 'Proposer au catalogue' : 'Proposer à ' + esc(nm),
      off
        ? q.id
          ? 'L’administrateur du catalogue officiel pourra tout accepter, en garder des passages ou refuser. La réponse s’affichera dans la recherche.'
          : 'L’administrateur du catalogue officiel pourra l’ajouter au catalogue, où tu seras crédité, ou refuser. La réponse s’affichera dans la recherche.'
        : 'Un Éditeur ou un Admin du groupe pourra tout accepter, en garder des passages ou refuser. La réponse s’affichera dans la recherche.'
    )}<label class="f" for="prmsg">Message (facultatif)</label><textarea id="prmsg" rows="3" maxlength="500" placeholder="Ex. j’ai corrigé les accords du refrain"></textarea>${
      q.fromEd
        ? `<label class="prck"><input type="checkbox" id="prkeep" checked> Garder aussi mes changements dans Perso</label>`
        : ''
    }<div class="g2" style="margin-top:14px"><button class="big" data-a="mclose">Annuler</button><button class="big acc" data-a="propsend">${off ? 'Envoyer au catalogue' : 'Envoyer à ' + esc(nm)}</button></div>`
  );
  setTimeout(() => $('#prmsg') && $('#prmsg').focus(), 50);
}
/* depuis le menu de l'étiquette : l'adaptation perso telle qu'elle est enregistrée */
function propFromSong() {
  const s = cur(),
    g = propGrpOf(s);
  if (!g) return;
  closeModal();
  propAsk({ g, fam: s.fam || famOf(s.id), id: s.up.id, song: clone(strip(s)), fromEd: false });
}
/* depuis l'éditeur (« Proposer au groupe ? » de la mention Lecteur, js/10-editeur.js) : le brouillon */
function propFromEditor() {
  if (!E || !E.draft) return;
  if (E.mode === 'text' && !applyText()) return;
  const g = (E.tgt && E.tgt.ctx) || '',
    fam = famOf(E.draft.id),
    o = E.orig;
  if (!g || g === 'me' || g === 'officiel' || !grpIn(g) || !spRole(g))
    return toast('Ce groupe n’est pas accessible');
  let up = null;
  if (spaceOf(o) === g) up = { s: g, id: o.id, u: +o.updated || 0 };
  else if (o.up && o.up.s === g) up = clone(o.up);
  else {
    const v = tgtHas(fam, g);
    if (v) up = { s: g, id: v.id, u: +v.updated || 0 };
  }
  if (!up)
    return toast(`${spName(g)} n’a pas encore cette chanson : une proposition modifie une chanson du groupe`);
  const song = clone(E.draft);
  song.up = up;
  propAsk({ g, fam, id: up.id, song, fromEd: true });
}
async function propSend() {
  const q = PQ;
  if (!q) return;
  const msg = (($('#prmsg') || {}).value || '').trim().slice(0, 500),
    keep = !!($('#prkeep') && $('#prkeep').checked);
  if (!CL.user || !CL.fs || CL.acc !== 'ok' || !navigator.onLine)
    return toast('Pas de réseau : envoie la proposition en ligne');
  closeModal();
  PQ = null;
  const me = gpMe(),
    song = { ...q.song, id: q.fam + '__me', fam: q.fam },
    j = clJSON(q.g, 's', song), // sans la couche perso ni l'espace
    d = { j, fam: q.fam, by: me, u: Date.now() },
    n = myName(),
    ref = CL.fs
      .collection('groups')
      .doc(q.g)
      .collection('props')
      .doc(q.fam + '~' + CL.user.uid);
  if (q.id) d.id = q.id; // sans id : nouvelle chanson proposée au catalogue (CO1)
  if (q.s) d.s = q.s; // espace d'où part la proposition (catalogue : 'me' ou un groupe dont je suis admin)
  if (n) d.n = n;
  if (msg) d.txt = msg;
  if (j.length >= 900000) return toast('Chanson trop longue pour être proposée');
  try {
    // une seule proposition par auteur et par famille : la précédente est remplacée (règles : création seulement)
    await ref.delete().catch(() => {});
    await ref.set(d);
    clCount(0, 2);
  } catch (e) {
    console.warn('proposition', e && e.code);
    return toast('Envoi impossible' + (e && e.code ? ' (' + e.code + ')' : ''));
  }
  await propRecs();
  const rec = { at: d.u, id: '', upd: 0 };
  if (q.fromEd && E) {
    if (keep) {
      await saveEditor(); // cible Perso (Lecteur) : adaptation fam__me ou fusion avec elle
    } else {
      E.dirty = false;
      A.ecancel();
    }
  }
  const a = S.songs.get(q.mine || q.fam + '__me');
  if (a && (!q.fromEd || keep)) {
    rec.id = a.id;
    rec.upd = +a.updated || 0;
  }
  PRS.m[q.g + '/' + q.fam] = rec;
  propRecSave();
  toast(q.g === 'officiel' ? 'Proposition envoyée au catalogue' : 'Proposition envoyée à ' + spName(q.g));
}

/* ---------- § 7.3 propositions : examen (Éditeurs et Admins) ---------- */
const PR = { L: new Map(), P: new Map() }; // gid → arrêt de l'écoute ; gid → propositions
/* écoute les propositions des groupes où j'écris (appelée à chaque clRefresh) */
function propWatch() {
  const on = !!(CL.user && CL.fs && CL.acc === 'ok'),
    want = on ? LIBS.slice(1).filter(g => (g !== 'officiel' || isSuperUser()) && grpIn(g) && spCanWrite(g)) : [];
  for (const [g, f] of PR.L)
    if (!want.includes(g)) {
      if (f) f();
      PR.L.delete(g);
      PR.P.delete(g);
    }
  for (const g of want) {
    if (PR.L.has(g)) continue;
    let first = true;
    PR.L.set(
      g,
      CL.fs
        .collection('groups')
        .doc(g)
        .collection('props')
        .onSnapshot(
          snap => {
            clCountSnap(snap, first);
            if (!snap.metadata.fromCache) first = false;
            PR.P.set(
              g,
              snap.docs
                .map(d => {
                  // identifiant fam~uid : la famille n'a pas de « ~ » ([\w-]), l'uid vient après
                  const x = d.data() || {},
                    i = d.id.indexOf('~');
                  return { ...x, pid: d.id, uid: i > 0 ? d.id.slice(i + 1) : '' };
                })
                // sans id : nouvelle chanson proposée au catalogue
                .filter(x => typeof x.j === 'string' && (typeof x.id === 'string' || (g === 'officiel' && !x.id)))
                .sort((a, b) => (+a.u || 0) - (+b.u || 0))
            );
            propRefresh();
          },
          e => {
            console.warn('propositions', g, e && e.code);
            PR.L.set(g, null); // on ne réessaie pas avant un changement de rôle
            PR.P.delete(g);
          }
        )
    );
  }
}
const propList = g => PR.P.get(g) || [];
function propRefresh() {
  if (GP.open && S.view === 'mset' && S.moreSec === 'compte' && gpData(GP.open) && GP.open !== 'officiel') gpRender(true);
  if (typeof catListRefresh === 'function') catListRefresh(); // liste des propositions au catalogue (js/38-catalogue.js)
  if (S.view === 'search') inboxHead();
}
/* contenu proposé (une chanson normalisée) */
function propSong(p) {
  try {
    const o = normalizeSong({ ...JSON.parse(p.j), sp: 'me' });
    return o || null;
  } catch (e) {
    return null;
  }
}
/* bandeau « Propositions à examiner » de la page du groupe (GP2) : rien quand il n'y en a pas */
function propCardHTML(g) {
  const L = propList(g);
  if (!L.length) return '';
  return `<div class="gpprops" id="gpprops"><h2><span class="gpn">${L.length}</span>${L.length > 1 ? 'Propositions à examiner' : 'Proposition à examiner'}</h2><ul class="hl">${L.map(p => {
    const s = propSong(p),
      who = p.n || String(p.by || '').split('@')[0];
    return `<li class="lrow"><button class="o" data-a="propopen" data-g="${esc(g)}" data-p="${esc(p.pid)}"><span><span class="t1">${esc((s && s.title) || 'Sans titre')}</span><span class="a1">par ${esc(who)} · ${esc(ago(+p.u))}${p.txt ? ' · « ' + esc(p.txt.slice(0, 80)) + ' »' : ''}</span></span></button><span class="gpchev">${ic('right')}</span></li>`;
  }).join('')}</ul></div>`;
}
/* tout ce qu'il faut pour examiner une proposition */
async function propCtx(g, pid) {
  const p = propList(g).find(x => x.pid === pid),
    prop = p && propSong(p);
  if (!p || !prop) {
    toast('Cette proposition n’est plus en attente');
    return null;
  }
  let src = p.id ? S.songs.get(p.id) : null;
  if (!(src && spaceOf(src) === g && !src._demo) && g === 'officiel' && p.fam)
    src = famVers(p.fam).find(v => spaceOf(v) === 'officiel') || null; // la famille est entrée au catalogue depuis
  const ok = !!src && spaceOf(src) === g && !src._demo;
  return {
    g,
    p,
    prop,
    src: ok ? src : null,
    nw: !ok && g === 'officiel' && !p.id, // nouvelle chanson proposée au catalogue (CO1)
    base: ok ? await adBase(src, prop.up && prop.up.u) : null
  };
}
async function propOpen(g, pid) {
  const c = await propCtx(g, pid);
  if (!c) return;
  const { p, prop, src } = c,
    who = p.n || String(p.by || '').split('@')[0],
    moved = src && +src.updated !== +((prop.up && prop.up.u) || 0);
  if (c.nw && typeof catNewOpen === 'function') return catNewOpen(c, who); // js/38-catalogue.js
  modal(
    `${mhead('Proposition de ' + esc(who), esc(prop.title || 'Sans titre') + (prop.artist ? ' — ' + esc(prop.artist) : ''))}<p class="sm">Envoyée ${esc(ago(+p.u))}${p.by ? ' par ' + esc(p.by) : ''}.${
      src
        ? moved
          ? ` La version ${g === 'officiel' ? 'officielle' : 'de ' + esc(spName(g))} a changé depuis que la proposition est partie : ${c.base ? 'ses changements à elle sont gardés.' : 'la version de départ n’est plus dans l’historique, chaque différence sera un choix.'}`
          : ` Elle part de la version ${g === 'officiel' ? 'officielle actuelle' : 'actuelle de ' + esc(spName(g))}.`
        : ` Cette chanson n’est plus ${g === 'officiel' ? 'au catalogue' : 'dans ' + esc(spName(g))} : la proposition ne peut qu’être refusée.`
    }</p>${p.txt ? `<blockquote class="prmsg">${esc(p.txt)}</blockquote>` : ''}${
      src
        ? `<div class="mrows" style="margin-top:10px">${snav('propdiff', 'layers', 'Voir les différences', '', `data-g="${esc(g)}" data-p="${esc(pid)}"`)}</div>`
        : ''
    }<div class="row prbtns" style="margin-top:14px">${
      src
        ? `<button class="btn acc" data-a="propall" data-g="${esc(g)}" data-p="${esc(pid)}">${ic('check')}Tout accepter</button><button class="btn" data-a="proppick" data-g="${esc(g)}" data-p="${esc(pid)}">${ic('merge')}Choisir des passages</button>`
        : ''
    }<button class="btn dan" data-a="propno" data-g="${esc(g)}" data-p="${esc(pid)}">Refuser</button></div><button class="big w" style="margin-top:12px" data-a="mclose">Plus tard</button>`
  );
}
async function propDiff(g, pid) {
  const c = await propCtx(g, pid);
  if (!c || !c.src) return;
  diffModal({
    title: c.prop.title,
    a: clone(strip(c.src)),
    b: c.prop,
    la: 'Version de ' + spName(g),
    lb: 'Proposition',
    back: () => propOpen(g, pid),
    backLbl: 'Proposition',
    actions: [
      { label: 'Refuser', cls: 'dan', fn: () => propNo(g, pid) },
      { label: 'Choisir des passages', cls: '', fn: () => propPick(g, pid) },
      { label: 'Tout accepter', cls: 'acc', fn: () => propAll(g, pid) }
    ]
  });
}
/* Tout accepter : la source prend le contenu proposé ; si elle a changé depuis, ses changements à elle restent et
   les endroits touchés des deux côtés sont montrés, la proposition choisie partout (rien n'est écrasé en silence) */
async function propAll(g, pid) {
  const c = await propCtx(g, pid);
  if (!c || !c.src) return;
  if (+c.src.updated === +((c.prop.up && c.prop.up.u) || -1)) return propApply(c, c.prop);
  const a = clone(strip(c.src)),
    r = mergeSongs(c.base, a, c.prop);
  if (!r.conflicts.length) return propApply(c, r.song);
  closeModal();
  const ch = {};
  for (const x of r.conflicts) ch[x.id] = 'b';
  mergeModal({
    title: c.prop.title,
    h2: 'Tout accepter',
    o: c.base,
    a,
    b: c.prop,
    ch,
    la: spName(g),
    lb: 'Proposition',
    ok: 'Accepter',
    intro: `${spName(g)} a changé aux mêmes endroits depuis la proposition. La proposition est choisie partout : vérifie avant d’accepter.`,
    done: song => propApply(c, song)
  });
}
/* Choisir des passages : chaque changement proposé est un choix */
async function propPick(g, pid) {
  const c = await propCtx(g, pid);
  if (!c || !c.src) return;
  const a = clone(strip(c.src));
  closeModal();
  mergeModal({
    title: c.prop.title,
    h2: 'Choisir des passages',
    o: c.base || a,
    a,
    b: c.prop,
    all: true,
    la: spName(g),
    lb: 'Proposition',
    ok: 'Garder ces choix',
    intro: 'Choisis, passage par passage, ce que tu gardes de la proposition.',
    done: song => propApply(c, song)
  });
}
/* applique le résultat à la version du groupe, puis notifie l'auteur */
async function propApply(c, song) {
  const s0 = S.songs.get(c.src.id) || c.src;
  if (grpLocked(s0)) return toast('Chanson verrouillée par un admin du groupe');
  if (!spCanWrite(c.g)) return toast(grpROMsg(s0));
  const n = clone(song);
  for (const f of ['up', 'from', 'cp', 'ctb', 'lock']) delete n[f];
  Object.assign(n, spKeep(s0), { created: s0.created, fam: s0.fam || famOf(s0.id) });
  for (const f of PERSO)
    if (s0[f] !== undefined) n[f] = clone(s0[f]);
    else delete n[f];
  const full = propSame(n, c.prop),
    changed = !propSame(n, s0);
  if (!changed && !full) {
    closeModal();
    return ask(
      'Aucun passage de la proposition n’est gardé. La refuser ?',
      'Refuser',
      () => propNo(c.g, c.p.pid),
      false
    );
  }
  closeModal();
  if (changed) {
    const nm = c.p.n || '';
    n.ctb = sanCtb([...(Array.isArray(s0.ctb) ? s0.ctb : []), ...(nm ? [{ n: nm, k: 'propose' }] : [])]);
    await addVersion(s0);
    await saveSong(n);
    clSendNow(n.id);
  }
  await propDone(c, full ? 'prop-ok' : 'prop-part', '');
  if (S.view === 'song' && S.cur === n.id) rSong();
}
function propNo(g, pid) {
  const p = propList(g).find(x => x.pid === pid);
  if (!p) return toast('Cette proposition n’est plus en attente');
  const who = p.n || String(p.by || '').split('@')[0];
  modal(
    `${mhead('Refuser la proposition', 'de ' + esc(who))}<label class="f" for="prno">Message pour ${esc(who)} (facultatif)</label><textarea id="prno" rows="3" maxlength="500" placeholder="Ex. on garde la version du groupe pour le concert"></textarea><div class="g2" style="margin-top:14px"><button class="big" data-a="mclose">Annuler</button><button class="big dan" data-a="propnook" data-g="${esc(g)}" data-p="${esc(pid)}">Refuser</button></div>`
  );
  setTimeout(() => $('#prno') && $('#prno').focus(), 50);
}
/* notification à l'auteur (users/{uid}/inbox), puis la proposition est effacée */
async function propDone(c, k, msg, id) {
  const t = (c.prop && c.prop.title) || 'Sans titre',
    off = c.g === 'officiel',
    gn = off ? 'le catalogue officiel' : spName(c.g),
    // catalogue : une chanson de groupe acceptée en entier va à l'admin qui l'a proposée, avec le groupe d'origine
    // (« Remplacer la version du groupe par la version officielle ? », CDC § 11.5)
    og = off && k === 'prop-ok' && c.p.s && c.p.s !== 'me' && lbOk(c.p.s) ? c.p.s : '',
    txt =
      k === 'prop-ok'
        ? `Ta proposition pour « ${t} » a été acceptée dans ${gn}.`
        : k === 'prop-part'
          ? `Ta proposition pour « ${t} » a été acceptée en partie dans ${gn}.`
          : `Ta proposition pour « ${t} » a été refusée dans ${gn}.` + (msg ? ` Message : ${msg}` : ''),
    d = {
      k: og ? 'cat-grp' : k,
      g: og || c.g,
      fam: String(c.p.fam || famOf(c.p.id)).slice(0, 200),
      id: id || (c.src && c.src.id) || c.p.id || '',
      by: gpMe(),
      txt: txt.slice(0, 2000),
      u: Date.now()
    },
    n = myName();
  if (n) d.n = n;
  if (!d.id) delete d.id;
  if (off && k !== 'prop-non' && typeof logAdd === 'function')
    logAdd('cat-ok', { fam: d.fam, txt: `${k === 'prop-ok' ? 'Acceptée' : 'Acceptée en partie'} au catalogue : « ${t} », proposée par ${c.p.n || c.p.by || '?'}` });
  let sent = true;
  try {
    if (!c.p.uid) throw { code: 'sans destinataire' };
    await CL.fs.collection('users').doc(c.p.uid).collection('inbox').add(d);
    clCount(0, 1);
  } catch (e) {
    sent = false;
    console.warn('notification', e && e.code);
  }
  try {
    await CL.fs.collection('groups').doc(c.g).collection('props').doc(c.p.pid).delete();
    clCount(0, 1);
  } catch (e) {
    console.warn('proposition', e && e.code);
  }
  toast(
    (k === 'prop-ok'
      ? 'Proposition acceptée'
      : k === 'prop-part'
        ? 'Proposition acceptée en partie'
        : 'Proposition refusée') + (sent ? '' : ' (l’auteur n’a pas pu être prévenu)')
  );
}

/* ---------- § 7.4 boîte de réception ---------- */
/* IB.N : notifications reçues, gardées sur l'appareil (meta › inbox) jusqu'à « OK » ; on : déjà montrée (et
   effacée en ligne) */
const IB = { u: null, uid: '', N: null };
async function inboxLoad() {
  if (IB.N) return IB.N;
  let o = null;
  try {
    o = await DB.get('meta', 'inbox');
  } catch (e) {}
  if (!IB.N)
    IB.N = Array.isArray(o) ? o.filter(x => x && typeof x.id === 'string' && typeof x.txt === 'string') : [];
  return IB.N;
}
const inboxSave = () => saveMeta('inbox', (IB.N || []).slice(0, 30));
function inboxWatch() {
  const on = !!(CL.user && CL.fs && CL.acc === 'ok');
  if (!on || (IB.u && IB.uid !== CL.user.uid)) {
    if (IB.u) IB.u();
    IB.u = null;
    IB.uid = '';
  }
  if (!on || IB.u) return;
  IB.uid = CL.user.uid;
  let first = true;
  IB.u = CL.fs
    .collection('users')
    .doc(IB.uid)
    .collection('inbox')
    .onSnapshot(
      async snap => {
        clCountSnap(snap, first);
        if (!snap.metadata.fromCache) first = false;
        await inboxLoad();
        await propRecs();
        for (const d of snap.docs) await inboxTake(d.id, d.data() || {});
      },
      e => console.warn('boîte de réception', e && e.code)
    );
}
const IB_K = ['prop-ok', 'prop-part', 'prop-non', 'invit', 'cat', 'cat-grp'];
async function inboxTake(id, x) {
  if (IB.N.some(y => y.id === id)) {
    // déjà reçue, mais pas encore effacée en ligne : on réessaie si elle a été montrée
    if (IB.N.find(y => y.id === id).on) inboxDel(id);
    return;
  }
  const k = IB_K.includes(x.k) ? x.k : 'autre';
  let txt = typeof x.txt === 'string' ? x.txt.slice(0, 500) : '';
  if (!txt) txt = k === 'invit' ? 'Tu fais maintenant partie d’un groupe.' : 'Nouvelle notification.';
  if (k === 'prop-ok') txt += await propFollow(x);
  else if (k === 'cat-grp' && typeof catGrpTxt === 'function') txt += catGrpTxt(x); // js/38-catalogue.js
  else if (k === 'cat' && typeof catPubTake === 'function') txt = await catPubTake(x, txt); // js/38-catalogue.js
  else if (k === 'prop-part' && typeof x.fam === 'string' && S.songs.has(x.fam + '__me'))
    txt += ' Ta version perso reste ; la nouvelle version du groupe y est signalée.';
  if (
    ['prop-ok', 'prop-part', 'prop-non', 'cat-grp'].includes(k) &&
    typeof x.g === 'string' &&
    typeof x.fam === 'string' &&
    PRS.m
  ) {
    delete PRS.m[(k === 'cat-grp' ? 'officiel' : x.g) + '/' + x.fam];
    propRecSave();
  }
  IB.N.unshift({
    id,
    k,
    txt,
    g: typeof x.g === 'string' ? x.g : '',
    fam: typeof x.fam === 'string' ? x.fam : '',
    ...(k === 'cat-grp' && typeof x.id === 'string' ? { sid: x.id } : {}),
    u: +x.u || Date.now(),
    on: false
  });
  inboxSave();
  if (S.view === 'search') inboxHead();
}
/* acceptée en entier (D7) : mon adaptation perso devient suivie, si elle n'a pas changé depuis la proposition
   (date gardée à l'envoi, sinon contenu identique à la version du groupe). Rien d'autre n'est supprimé. */
async function propFollow(x) {
  const fam = typeof x.fam === 'string' ? x.fam : '',
    a = fam && S.songs.get(fam + '__me');
  // chanson perso originale entrée au catalogue : elle devient un renvoi vers l'officielle (js/38-catalogue.js)
  if (x.g === 'officiel' && typeof catFollow === 'function' && (!a || !a.up || a.up.s !== 'officiel')) return catFollow(x);
  if (!a || !a.up || a.up.s !== x.g) return '';
  const rec = propRecOf(x.g, fam),
    src = S.songs.get(x.id),
    same = (rec && rec.id === a.id && rec.upd && +rec.upd === +a.updated) || (src && propSame(a, src));
  if (!same) return ' Ta version perso a changé depuis : elle reste, avec le signal de nouvelle version.';
  await addVersion(a); // l'historique de l'appareil garde l'adaptation
  await delSong(a.id);
  S.hist = S.hist.filter(h => h.id !== a.id);
  saveMeta('history', S.hist);
  const t = S.tabs.find(y => y.id === a.id);
  if (t && src && !S.tabs.some(y => y.id === src.id)) t.id = src.id;
  else if (t) closeTab(a.id);
  saveTabs();
  if (S.cur === a.id) {
    if (src) openSong(src.id);
    else show('search');
  } else render();
  clSoon();
  return x.g === 'officiel' ? ' Ta version perso suit maintenant la version officielle.' : ` Ta version perso suit maintenant celle de ${spName(x.g)}.`;
}
function inboxDel(id) {
  if (!CL.user || !CL.fs || CL.acc !== 'ok' || /^loc:/.test(id)) return;
  CL.fs
    .collection('users')
    .doc(CL.user.uid)
    .collection('inbox')
    .doc(id)
    .delete()
    .then(
      () => clCount(0, 1),
      e => console.warn('boîte de réception', e && e.code)
    );
}
/* invitation : un groupe apparu à la découverte (js/22-synchro.js, clDiscover), créé par quelqu'un d'autre */
async function inboxInvites(L) {
  await inboxLoad();
  for (const x of L) {
    const id = 'loc:inv:' + x.g;
    if (IB.N.some(y => y.id === id)) continue;
    IB.N.unshift({
      id,
      k: 'invit',
      txt: `Tu fais maintenant partie du groupe « ${x.name || x.g} ».`,
      g: x.g,
      fam: '',
      u: Date.now(),
      on: false
    });
  }
  inboxSave();
  if (S.view === 'search') inboxHead();
}
/* cloche de l'en-tête de la recherche : pastille = notifications + propositions à examiner ; elle ouvre la fenêtre des notifications */
function inboxItems() {
  const N = IB.N || [],
    P = [...PR.P.entries()].filter(([g, L]) => L.length && spCanWrite(g));
  return { N, P, n: N.length + P.reduce((t, [, L]) => t + L.length, 0) };
}
function inboxHead() {
  const top = $('#v-search .shead');
  if (!top) return;
  let b = $('#shbell');
  if (!b) {
    top.insertAdjacentHTML(
      'afterbegin',
      `<button class="ib shbell" id="shbell" data-a="ibopen" aria-label="Notifications" title="Notifications">${ic('bell')}<span class="bdgn" hidden></span></button>`
    );
    top.insertBefore($('#shbell'), $('#shmore'));
    b = $('#shbell');
  }
  if (!IB.N) {
    inboxLoad().then(() => S.view === 'search' && inboxHead());
    return;
  }
  const { n } = inboxItems(),
    d = b.querySelector('.bdgn');
  d.hidden = !n;
  d.textContent = n > 9 ? '9+' : String(n);
  b.setAttribute('aria-label', n ? `Notifications : ${n}` : 'Notifications');
  if ($('#modal .ibpop')) inboxPop();
}
function inboxPop() {
  const { N, P } = inboxItems(),
    rows = [
      ...N.map(
        x =>
          `<li>${esc(x.txt)}${x.k === 'cat-grp' && x.sid && typeof catGrpCan === 'function' && catGrpCan(x) ? ` <button class="lnk" data-a="catrepl" data-i="${esc(x.id)}">Retirer…</button>` : ''}</li>`
      ),
      ...P.map(
        ([g, L]) =>
          `<li>${L.length > 1 ? L.length + ' propositions' : 'Une proposition'} à examiner ${g === 'officiel' ? 'pour le catalogue' : 'dans ' + esc(spName(g))} · <button class="lnk" data-a="propgo" data-g="${esc(g)}">Voir</button></li>`
      )
    ];
  modal(
    `${mhead('Notifications')}<div class="ibpop">${rows.length ? `<ul>${rows.join('')}</ul>` : '<p class="sm">Aucune notification.</p>'}${N.length ? '<button class="btn" data-a="ibok">Tout effacer</button>' : ''}</div>`
  );
  // vue : effacée en ligne (elle reste ici jusqu'à « Tout effacer »)
  let ch = false;
  for (const x of N)
    if (!x.on) {
      x.on = true;
      ch = true;
      inboxDel(x.id);
    }
  if (ch) inboxSave();
}

/* ---------- branchements ---------- */
/* menu de l'étiquette de version (emplacements posés par AD1, js/08-chanson.js) */
VER_SLOTS.nouvelle = s => {
  const v = adNew(s);
  if (!v) return '';
  const who = verWho(v);
  return `<p class="msec vnew"><span class="vdot" aria-hidden="true"></span>Nouvelle version ${spaceOf(v) === 'officiel' ? 'officielle' : 'de ' + esc(spName(spaceOf(v)))}<small> · ${esc(ago(+v.updated))}${who ? ' par ' + esc(who) : ''}</small></p>`;
};
VER_SLOTS.recuperer = s =>
  adNew(s)
    ? snav('adcmp', 'layers', 'Comparer avec la nouvelle version', '') +
      (adCanW(s) ? snav('adpull', 'merge', 'Récupérer des éléments', '') : '')
    : '';
VER_SLOTS.proposer = s => {
  const g = propGrpOf(s);
  if (!g) return '';
  const r = propRecOf(g, s.fam || famOf(s.id));
  return snav('adprop', 'share', 'Proposer à ' + esc(spName(g)), r ? 'en attente · ' + esc(ago(r.at)) : '');
};
propRecs(); // pour l'étiquette « en attente » du menu
{
  // la synchro (connexion, rôles, groupes) passe toujours par clRefresh : on y suit propositions et boîte
  const cr0 = clRefresh;
  clRefresh = (...a) => {
    cr0(...a);
    propWatch();
    inboxWatch();
  };
  // page d'un groupe : bandeau des propositions sous l'en-tête, pour les Éditeurs et les Admins (GP2)
  const gp0 = gpRender;
  gpRender = keep => {
    gp0(keep);
    const g = GP.open,
      f = $('#gpslot');
    if (!f || !g || !gpData(g) || !spCanWrite(g)) return;
    f.innerHTML = propCardHTML(g);
  };
  // recherche : le bandeau
  const rs0 = rSearch;
  rSearch = (...a) => {
    const r = rs0(...a);
    inboxHead();
    return r;
  };
}
Object.assign(A, {
  adcmp: () => cur() && adCmp(cur()),
  adpull: () => cur() && adPull(cur().id),
  adprop: () => propFromSong(),
  vprop: () => propFromEditor(), // mention Lecteur de l'éditeur (js/10-editeur.js)
  propsend: () => propSend(),
  propopen: b => propOpen(b.dataset.g, b.dataset.p),
  propdiff: b => propDiff(b.dataset.g, b.dataset.p),
  propall: b => propAll(b.dataset.g, b.dataset.p),
  proppick: b => propPick(b.dataset.g, b.dataset.p),
  propno: b => propNo(b.dataset.g, b.dataset.p),
  propnook: async b => {
    const g = b.dataset.g,
      pid = b.dataset.p,
      msg = (($('#prno') || {}).value || '').trim().slice(0, 500),
      p = propList(g).find(x => x.pid === pid);
    closeModal();
    if (!p) return toast('Cette proposition n’est plus en attente');
    await propDone({ g, p, prop: propSong(p) }, 'prop-non', msg);
  },
  propgo: b => {
    closeModal();
    const g = b.dataset.g;
    if (g === 'officiel' && typeof catListOpen === 'function') return catListOpen(); // js/38-catalogue.js
    if (!gpData(g)) return;
    S.moreSec = 'compte';
    GP.open = g;
    show('mset');
    gpRender();
    scrollTo(0, 0);
    setTimeout(() => $('#gpprops') && $('#gpprops').scrollIntoView({ block: 'start' }), 50);
  },
  ibopen: async () => {
    await inboxLoad();
    inboxPop();
  },
  ibok: () => {
    IB.N = [];
    inboxSave();
    inboxHead();
    inboxPop();
  }
});
