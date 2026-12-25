/* ---------- CHANSON ---------- */
/* chanson affichée : la chanson visitée en mode administration (S.vis, specs 5.11 § 3), sinon l'onglet ouvert */
const cur = () => (S.vis ? S.vis.s : S.songs.get(S.cur));
/* visite en lecture seule (specs 5.11, § 3.1) : S.vis = { s, from, uid, ... } est posé par js/40-admin.js (visOpen).
   s est une copie en mémoire, marquée _vis (jamais dans S.songs ni IndexedDB) : saveSong, addVersion, persoTake
   l'ignorent ; openSong, saveTabs, savePrefs, l'historique et la file d'envoi ne bougent pas. Les entrées qui
   écrivent sont retirées des menus et refusées par le répartiteur d'actions (VIS_NO, js/16-evenements.js). */
const visOn = () => !!S.vis;
const VIS_NO = new Set(
  'edit infoopen addto fav pin annot annpick anndel annpickx sharesong dupsong delsong cpone cpfollow glock versions revback provmenu vprop catprop adcmp adpull nouvcmp fillpaste fillsave nexttodo swtab cltab spkeep spforget cxfav cxlist cxedit cfopen ankey anfix'.split(
    ' '
  )
);

/* ---------- versions d'une famille (specs 5.0, § 5.2 et 5.3 ; AD1) ----------
   Une famille peut avoir une version par espace (originale ou adaptation fam__espace) ; un espace peut aussi la
   suivre par un renvoi (S.refs, sans contenu). famVersion(fam, ctx) choisit la version montrée dans un contexte
   (ctx : 'all', 'me', un groupe, 'officiel') ; elle sert à l'ouverture, à la recherche, aux listes et à leur
   navigation. Index famille → identifiants refait quand S.songs change de taille, et au plus tard à la tâche
   suivante (une chanson remplacée sous le même identifiant est relue dans S.songs). */
let FV = null;
function famIdx() {
  if (FV && FV.n === S.songs.size) return FV.m;
  const m = new Map();
  for (const s of S.songs.values()) {
    const f = s.fam || famOf(s.id);
    const a = m.get(f);
    if (a) a.push(s.id);
    else m.set(f, [s.id]);
  }
  if (!FV) setTimeout(() => (FV = null), 0);
  FV = { n: S.songs.size, m };
  return m;
}
/* version encore accessible : pas celle d'un groupe quitté ou supprimé (elle reste sur l'appareil) */
function verOk(s) {
  const sp = spaceOf(s);
  if (sp === 'me' || sp === 'officiel') return true;
  if (typeof VG === 'object' && VG.lost.has(sp)) return false; // exclu ou groupe supprimé, ménage en attente (VG1)
  const g = CL.grps.get(sp);
  return !g || (g.st !== 'out' && !(g.data && g.data.del));
}
/* versions accessibles d'une famille, l'originale d'abord */
function famVers(fam) {
  const ids = famIdx().get(fam) || [],
    r = [];
  for (const id of ids) {
    const s = S.songs.get(id);
    if (s && (s.fam || famOf(s.id)) === fam && verOk(s)) r.push(s);
  }
  return r.sort((a, b) => (a.id === fam ? -1 : b.id === fam ? 1 : 0));
}
/* espace du contexte : celui de la liste ouverte, sinon celui du sélecteur ('all' possible) */
function ctxSpace() {
  if (S.adm) return 'officiel'; // mode administration : le Catalogue n'ouvre que des chansons officielles (specs 5.5, § 2.2)
  const lc = listCtxOk();
  if (lc) return lc.l.sp || 'me';
  return typeof spaceCur === 'function' ? spaceCur() : 'all';
}
/* version que suit le renvoi de l'espace sp (perso : aussi la couche perso non vide, § 3.2) */
function famRefTo(fam, sp, V) {
  const r = S.refs && S.refs.get(refKey(sp, fam));
  let t = r && V.find(v => v.id === r.ref.id);
  // comme refTarget (js/22-synchro.js), sur les versions déjà trouvées : hors de « me », l'originale d'abord
  if (!t && sp === 'me' && !persoEmpty(persoOf(fam))) t = V.find(v => spaceOf(v) !== 'me' && !v._demo);
  return t || null;
}
/* rend { s, ref } (ref : espace dont le renvoi mène à s, sinon '') ou null.
   o.pick : identifiant choisi dans le menu de l'étiquette (gardé tant qu'on reste dans la liste) ;
   o.loose : si rien ne convient, une autre version (listes : une famille ajoutée avant la 5.1 reste visible). */
function famVersion(fam, ctx, o) {
  const V = famVers(fam);
  if (!V.length) return null;
  o = o || {};
  if (o.pick) {
    const p = V.find(v => v.id === o.pick);
    if (p) return { s: p, ref: '' };
  }
  const by = sp => V.find(v => spaceOf(v) === sp) || null,
    R = (s, ref) => (s ? { s, ref: ref || '' } : null);
  let r = null;
  if (ctx === 'officiel') r = R(by('officiel'));
  else if (ctx === 'me') r = R(by('me')) || R(famRefTo(fam, 'me', V), 'me') || R(by('officiel'));
  else if (ctx && ctx !== 'all') r = R(by(ctx)) || R(famRefTo(fam, ctx, V), ctx) || R(by('officiel'));
  else {
    r = R(by('me')) || R(famRefTo(fam, 'me', V), 'me');
    if (!r) {
      const G = V.filter(v => !['me', 'officiel'].includes(spaceOf(v)));
      if (G.length === 1) r = R(G[0]);
      else if (G.length > 1) {
        // plusieurs groupes : celui de la dernière ouverture, sinon le premier par nom
        const h = S.hist.find(x => G.some(v => v.id === x.id));
        r = R(h ? G.find(v => v.id === h.id) : G.sort((a, b) => spName(spaceOf(a)).localeCompare(spName(spaceOf(b)), 'fr'))[0]);
      }
    }
    r = r || R(by('officiel')) || R(V[0]);
  }
  return r || (o.loose ? R(V[0]) : null);
}
/* choix fait dans le menu de l'étiquette, pour la liste ouverte (§ 5.3) */
const listPick = (l, fam) => {
  const c = S.listCtx;
  return c && l && c.id === l.id && c.pick ? c.pick[fam] : undefined;
};
/* nom court de la version affichée : « Perso », « Groupe A », « Officiel », avec « Perso · liée à Officiel » pour un renvoi */
function verLabel(s, ref) {
  return ref ? spName(ref) + ' · liée à ' + spName(spaceOf(s)) : spName(spaceOf(s));
}
/* l'étiquette n'apparaît que si la famille a plusieurs versions, ou si l'app a des espaces (groupes, catalogue) */
function verTagOn(s) {
  return !!s && !s._demo && (spaceOf(s) !== 'me' || famVers(s.fam || famOf(s.id)).length > 1 || spaceChoices().length > 0);
}
function verTagHTML(s) {
  if (!verTagOn(s)) return '';
  const fam = s.fam || famOf(s.id),
    rr = famVersion(fam, ctxSpace()),
    n = famVers(fam).length,
    sp = spaceOf(s),
    lab = verLabel(s, rr && rr.s === s ? rr.ref : '');
  return `<p class="vtag"><button class="vtagb ${sp === 'me' ? 'me' : sp === 'officiel' ? 'of' : 'gr'}" data-a="vermenu" aria-haspopup="dialog" aria-label="Version affichée : ${esc(lab)}. Autres versions">${typeof verDot === 'function' ? verDot(s) : ''}${esc(lab)}${n > 1 ? `<span class="bdg vv" title="${n} versions" aria-label="${n} versions">${ic('vers')}</span>` : ''}${ic('down')}</button></p>`;
}
/* menu de l'étiquette : les versions accessibles de la famille (date, auteur), Comparer, et les emplacements
   des tâches suivantes (VER_SLOTS : AD2 Revenir à la version suivie, Provenance ; AD3 Nouvelle version,
   Récupérer, Proposer). Choisir une version l'affiche sans rien enregistrer. */
const VER_SLOTS = {
  revenir: () => '', // AD2 : « Revenir à la version de Groupe A » (§ 6.3)
  provenance: () => '', // AD2 : Provenance (§ 6.5)
  nouvelle: () => '', // AD3 : « Nouvelle version de la source » (§ 7.1)
  recuperer: () => '', // AD3 : Comparer et récupérer (§ 7.2)
  proposer: () => '' // AD3 : Proposer au groupe (§ 7.3)
};
/* auteur d'une version : dernière copie ou adaptation, sinon dernier contributeur */
function verWho(v) {
  if (v.cp && v.cp.by) return v.cp.by;
  const c = Array.isArray(v.ctb) && v.ctb.length ? v.ctb[v.ctb.length - 1] : null;
  return c ? c.n : '';
}
function verMenu() {
  if (S.vis) return visMenu(); // chanson visitée : menu de l'étiquette propre à la visite (js/40-admin.js)
  const s = cur();
  if (!s) return;
  const fam = s.fam || famOf(s.id),
    V = famVers(fam),
    rr = famVersion(fam, ctxSpace()),
    row = v => {
      const on = v.id === s.id,
        sub = [v.updated ? ago(+v.updated) : '', v.up ? 'version modifiée' : v.id === fam ? 'première version' : '']
          .filter(Boolean)
          .join(' · ');
      return `<li class="vrow${on ? ' on' : ''}"><button class="o" data-a="verpick" data-id="${esc(v.id)}"${on ? ' aria-current="true"' : ''}><span class="t1">${esc(verLabel(v, rr && rr.s === v ? rr.ref : ''))}${on ? '<span class="tag ps">affichée</span>' : ''}</span><span class="a1">${esc(sub)}</span></button>${on ? '' : `<button class="btn vcmp" data-a="vercmp" data-id="${esc(v.id)}">Comparer</button>`}</li>`;
    };
  const slots = Object.values(VER_SLOTS)
    .map(f => f(s, V))
    .join('');
  modal(
    `${mhead('Versions de la chanson', esc(s.title || ''))}<ul class="hl vlist">${V.map(row).join('')}</ul>${V.length < 2 ? '<p class="sm">Aucune autre version accessible pour l’instant.</p>' : ''}${slots ? `<div class="mrows vslots">${slots}</div>` : ''}<button class="big w" style="margin-top:12px" data-a="mclose">Fermer</button>`
  );
}
/* affiche une autre version de la famille sans rien enregistrer ; la liste ouverte la garde (§ 5.3) */
function verShow(id) {
  if (S.vis) return;
  const s = cur(),
    v = S.songs.get(id);
  if (!s || !v || (v.fam || famOf(v.id)) !== (s.fam || famOf(s.id))) return;
  let ctx = null;
  const lc = listCtxOk();
  if (lc) ctx = { ...lc.c, pick: { ...(lc.c.pick || {}), [famOf(id)]: id } };
  // l'onglet de la chanson passe à cette version (il garde sa place et son épingle)
  const t = S.tabs.find(x => x.id === s.id);
  if (t && id !== s.id) {
    const dup = S.tabs.findIndex(x => x.id === id);
    if (dup >= 0) S.tabs.splice(dup, 1);
    t.id = id;
    t.y = 0;
  }
  openSong(id, ctx);
}
/* actions (ajoutées à A par js/15-actions.js, chargé après) */
const VER_A = {
  vermenu: () => verMenu(),
  verpick: b => {
    closeModal();
    verShow(b.dataset.id);
  },
  vercmp: b => {
    const s = cur(),
      v = S.songs.get(b.dataset.id);
    if (!s || !v) return;
    closeModal();
    diffModal({
      title: s.title,
      a: clone(strip(v)),
      b: clone(strip(s)),
      la: verLabel(v),
      lb: verLabel(s) + ' (affichée)',
      back: verMenu,
      backLbl: 'Versions',
      actions: [
        {
          label: 'Afficher ' + verLabel(v),
          cls: '',
          fn: () => {
            cmpClose();
            verShow(v.id);
          }
        }
      ]
    });
  }
};
function rememberScroll() {
  const t = S.tabs.find(x => x.id === S.cur);
  if (t) t.y = window.scrollY;
}
function openSong(id, ctx) {
  if (!S.songs.has(id) || S.vis) return; // en visite : rien n'entre dans les onglets ni l'historique (visEnd d'abord)
  rememberScroll();
  S.gpFrom = null;
  if (!S.tabs.find(t => t.id === id)) {
    const tmp = S.tabs.findIndex(t => !t.pin);
    if (tmp >= 0) S.tabs[tmp] = { id, pin: false, y: 0 };
    else S.tabs.push({ id, pin: false, y: 0 });
  }
  S.cur = id;
  S.listCtx = ctx || null;
  S.tools = false;
  S.annot = false;
  S.learn = false;
  S.ed = null;
  stopScroll();
  metStop();
  if (S.vid && S.vid.sid !== id) closeVideo();
  const s = S.songs.get(id);
  const o0 = +s.opened || 0;
  s.opened = Date.now();
  DB.put('songs', strip(clone(s))).catch(() => {});
  plStart(id, o0); // journal de jeu : jouée après une minute à l'écran (js/42-jeu.js)
  // une entrée par famille : la dernière version ouverte (elle départage les groupes, § 5.2)
  S.hist = [{ id, at: Date.now() }, ...S.hist.filter(h => h.id !== id && famOf(h.id) !== famOf(id))].slice(0, 100);
  saveMeta('history', S.hist);
  saveTabs();
  if (S.view === 'song') {
    rSong();
    rTools();
    window.scrollTo(0, 0);
  } else show('song');
}
const saveTabs = () => {
  if (S.vis) return;
  const t = { tabs: S.tabs.map(x => ({ id: x.id, pin: x.pin })), cur: S.cur };
  saveMeta('tabs', t);
  stoTabsKeep(t); // en ligne seulement : onglets gardés pour la session (js/32-stockage.js)
};
function closeTab(id) {
  S.tabs = S.tabs.filter(t => t.id !== id);
  if (S.cur === id) {
    const n = S.tabs[S.tabs.length - 1];
    S.cur = n ? n.id : null;
    stopScroll();
    metStop();
    closeVideo();
  }
  saveTabs();
  rSong();
  rTools();
  if (S.cur) {
    const t = S.tabs.find(x => x.id === S.cur);
    window.scrollTo(0, (t && t.y) || 0);
  }
}
function rTabsBar() {
  const show2 = !S.vis && (S.tabs.length > 1 || S.tabs.some(t => t.pin));
  $('#tbar').innerHTML = show2
    ? `<div class="tbar">${S.tabs
        .map(t => {
          const s = S.songs.get(t.id);
          if (!s) return '';
          return `<div class="tb ${t.id === S.cur ? 'on' : ''}"><button data-a="swtab" data-id="${esc(t.id)}">${t.pin ? ic('pin') : ''}<span>${esc(lgTitle(s))}</span></button><button class="ib" data-a="cltab" data-id="${esc(t.id)}" aria-label="Fermer ${esc(lgTitle(s))}">${ic('x')}</button></div>`;
        })
        .join('')}</div>`
    : '';
}
function partShort(s, pi) {
  const p = s.parts[pi],
    ab = { intro: 'In', couplet: 'C', pre: 'PR', refrain: 'R', pont: 'P', solo: 'S', outro: 'O' }[p.type];
  if (!ab) return p.name.slice(0, 3);
  const same = s.parts.filter(x => x.type === p.type);
  if (same.length < 2 || (p.type === 'refrain' && new Set(same.map(x => x.name)).size === 1)) return ab;
  return ab + (same.indexOf(p) + 1);
}
function listCtxOk() {
  const c = S.listCtx;
  if (!c) return null;
  const l = S.lists.get(c.id);
  // la liste contient la famille de la chanson ouverte (specs 5.0, § 2.5)
  if (!l || (l.songIds || [])[c.idx] !== famOf(S.cur)) return null;
  return { c, l };
}
function rMap(s) {
  rDock(s);
}
function rDock(s) {
  const d = $('#dock'),
    ed = S.view === 'edit' && !!E;
  s = ed ? E.draft : s || cur();
  const map = s && s.parts.length > 1,
    lc = !ed && listCtxOk(),
    on = ed
      ? map && E.mode !== 'text' && !railMode()
      : S.view === 'song' && s && (map || lc) && !S.tools && !railMode() && !S.stage;
  d.hidden = !on;
  document.body.classList.toggle('dk', !!on);
  if (!on) {
    d.innerHTML = '';
    return;
  }
  const anyOpen = s.parts.some(p => !FOLD.has(p.id));
  d.innerHTML = `${lc && S.lbar ? `<div class="dlist">${listNav()}</div>` : ''}<div class="drow">${map ? `<button class="fall" data-a="foldall" aria-label="${anyOpen ? 'Tout replier' : 'Tout déplier'}" title="${anyOpen ? 'Tout replier' : 'Tout déplier'}">${ic(anyOpen ? 'up' : 'down')}</button><div class="map">${s.parts.map((p, pi) => `<button data-a="goto" data-pi="${pi}"${!ed && isSinger() && stfHid(p) ? ' hidden' : ''} style="--pc:${pcol(p)}" data-full="${esc(p.name)}" data-short="${esc(partShort(s, pi))}" aria-label="${esc(p.name)}">${p.mod && pi > 0 ? '↗' : ''}${esc(partShort(s, pi))}${p.rep > 1 ? '<small>×' + p.rep + '</small>' : ''}</button>`).join('')}</div>` : '<span style="flex:1"></span>'}${lc ? `<button class="lstb ${S.lbar ? 'on' : ''}" data-a="ltog" aria-label="${S.lbar ? 'Masquer' : 'Afficher'} la navigation de la liste">${ic('list')}${ic(S.lbar ? 'down' : 'up')}</button>` : ''}</div>`;
  updateMapActive();
}
function setStkH() {
  document.documentElement.style.setProperty('--stkh', $('#stk').offsetHeight + 8 + 'px');
}
function listNav() {
  const c = S.listCtx;
  if (!c) return '';
  const l = S.lists.get(c.id);
  if (!l) return '';
  const ids = l.songIds || [];
  if (ids[c.idx] !== famOf(S.cur)) return '';
  let p = -1,
    n = -1;
  for (let i = c.idx - 1; i >= 0; i--)
    if (listSong(l, ids[i])) {
      p = i;
      break;
    }
  for (let i = c.idx + 1; i < ids.length; i++)
    if (listSong(l, ids[i])) {
      n = i;
      break;
    }
  return `<div class="lnav"><p class="sm" style="margin:0 0 8px">${esc(l.name)} · ${c.idx + 1} sur ${ids.length}</p><div class="g2">${p >= 0 ? `<button class="big" data-a="lgo" data-i="${p}">${ic('back')}<span>${esc(listSong(l, ids[p]).title)}</span></button>` : '<span></span>'}${n >= 0 ? `<button class="big" data-a="lgo" data-i="${n}"><span>${esc(listSong(l, ids[n]).title)}</span>${ic('right')}</button>` : '<span></span>'}</div></div>`;
}
async function fillSong(txt) {
  const s = cur();
  if (!s) return;
  if (!String(txt).trim()) {
    toast('Colle d\u2019abord le texte de la grille');
    return;
  }
  const r = parseAny(txt);
  if (r.empty) {
    toast('Aucune grille trouvée dans ce texte');
    return;
  }
  s.parts = r.parts;
  if (r.meta.voices && r.meta.voices.length) s.voices = r.meta.voices;
  else delete s.voices;
  s.capo = r.meta.capo || 0;
  if (!s.bpm && r.meta.bpm) s.bpm = r.meta.bpm;
  if (!s.yt && r.meta.yt) s.yt = r.meta.yt;
  s.fl0 = s.fl = detectFlats(s);
  s.shift = 0;
  bakeCapo(s);
  await saveSong(s);
  S.justFilled = s.id;
  rSong();
  rTools(); // le volet d'outils (PC, tablette) apparaît une fois la grille ajoutée
  window.scrollTo(0, 0);
  toast('Grille ajoutée');
}
function rSong() {
  {
    const sc = $('#songc');
    if (sc) sc.style.paddingBottom = '';
  }
  const el = $('#songc'),
    s = cur();
  applyView(); // la vue peut avoir changé sur un autre appareil (réglages du compte)
  rTabsBar();
  rMet();
  if (!s) {
    {
      const d = $('#dock');
      if (d) d.hidden = true;
      document.body.classList.remove('dk');
    }
    el.innerHTML = `<div class="empty" style="padding-top:60px"><p class="b1">Aucune chanson ouverte</p><p>Choisis une chanson dans Recherche ou dans une de tes listes.</p><button class="btn acc" data-a="tab" data-v="search" style="margin-top:12px">${ic('search')}Rechercher</button></div>`;
    setStkH();
    return;
  }
  const k = s.shift || 0,
    key = songKey(s),
    sv = lgView(s), // titre, artiste et vidéo dans la langue choisie (js/39-langues.js)
    yt = ytId(sv.yt);
  const vis = !!S.vis; // chanson visitée en mode administration (specs 5.11, § 3) : titre simple, étiquette de la visite
  const gf = !vis && S.gpFrom && S.gpFrom.id === S.cur && gpData(S.gpFrom.gid) ? S.gpFrom : null;
  let h = `${gf ? `<button class="btn back" data-a="gpsrback">${ic('back')}Chansons ${esc(gpDe(spName(gf.gid)))}</button>` : ''}${vis ? '' : cfBanner(s)}<header class="sh"><button class="ib shtog" data-a="headfold" title="Replier ou déplier l’en-tête" aria-label="Replier ou déplier l’en-tête">${ic(S.prefs.headFold ? 'down' : 'up')}</button><h1>${vis || grpLocked(s) ? `<span class="ttl vttl">${esc(sv.title || 'Sans titre')}</span>` : `<button class="ttl" data-a="infoopen" aria-label="Infos de la chanson : modifier le titre, l’artiste, la tonalité…">${esc(sv.title || 'Sans titre')}${ic('edit')}</button>`}${vis ? '' : grpTag(s)}${S.stage && gtCapo(s) ? `<span class="capov">Capo ${gtCapo(s)}</span>` : ''}</h1>${vis ? visTagHTML(s) + visPersoHTML(s) : verTagHTML(s) + sndHTML(s)}${lgTagHTML(s)}${sv.artist ? `<p class="ar"><button class="arb" data-a="artgo" data-k="${esc(akey(sv.artist))}">${esc(sv.artist)}</button></p>` : ''}<div class="meta">`;
  if (key && !isSinger())
    h += `<button class="pill" data-a="anopen" aria-label="Analyser le morceau">Tonalité ${esc(key)}${k ? ` (${k > 0 ? '+' : ''}${k})` : ''}${String(s.key || '').trim() ? '' : ' <span class="sm">(détectée)</span>'}</button>`;

  if (gtCapo(s) && !S.stage) h += `<span class="pill">Capo ${gtCapo(s)}</span>`;
  if (isSinger() && (s.voices || []).length) h += myVoicePill(s);
  if (s.bpm) h += `<button class="pill" data-a="met">${ic('metro')}${s.bpm} BPM · ${s.sig || 4}/4</button>`;
  if (yt)
    h += `<button class="pill acc" data-a="play" data-t="${ytStart(sv.yt)}">${ic('video')}Vidéo</button>`;
  if (s.fav) h += `<span class="pill acc">${ic('star', 1)}Favori</span>`;
  h += tgHeadHTML(s); // tags perso (js/43-tags.js)
  {
    const st = srcTypeOf(s),
      lb = SRC_SITES.some(e => e[0] === st) ? SRC_LBL[st] : st === 'orig' ? 'Création originale' : s.srcNote ? s.srcNote : 'Source';
    if (/^https:\/\//.test(s.src || ''))
      h += `<a class="pill" href="${esc(s.src)}" target="_blank" rel="noopener">${ic('ext')}${esc(lb)}</a>`;
    else if (st) h += `<span class="pill">${esc(lb)}</span>`;
  }
  h +=
    '</div>' +
    (S.annot || S.learn || railMode() || S.stage || isEmptySong(s)
      ? ''
      : `<p class="tap">${S.tools ? 'Touche la grille pour masquer les outils' : 'Touche la grille pour les outils'}</p>`) +
    '</header>';
  if (S.justFilled === s.id) {
    const n = nextTodo(s.id);
    if (n)
      h += `<div class="banner" style="margin-top:10px"><span>Grille ajoutée. Suivante à compléter : <b>${esc(n.title)}</b></span><button class="btn acc" data-a="nexttodo">${ic('right')}Suivante</button></div>`;
  }
  if (isEmptySong(s) && vis) {
    // visite : pas de collage ni de vidéo à compléter, seulement l'état de la chanson
    el.innerHTML = h + '<div class="card2"><h2>Grille à compléter</h2><p class="sm">Cette chanson n’a pas encore de grille.</p></div>';
    rMap(s);
    return;
  }
  if (isEmptySong(s)) {
    const n = nextTodo(s.id);
    el.innerHTML =
      h +
      `<div class="card2"><h2>Grille à compléter</h2><ol class="steps" style="margin:4px 0 10px"><li>Ouvre la grille sur Ultimate Guitar et copie tout son texte.</li><li>Reviens ici et touche « Coller la grille ».</li></ol>
    <div class="row">${/^https:\/\//.test(s.src || '') ? `<a class="btn" href="${esc(s.src)}" target="_blank" rel="noopener">${ic('ext')}Ouvrir sur Ultimate Guitar</a>` : ''}<button class="btn acc" data-a="fillpaste">${ic('clip')}Coller la grille</button></div>
    <textarea id="fillta" rows="5" placeholder="…ou colle le texte ici" style="margin-top:10px;font-family:var(--mono);font-size:14px"></textarea><div class="row" style="margin-top:8px"><button class="btn" data-a="fillsave">Enregistrer la grille</button>${n ? `<button class="btn" data-a="nexttodo" style="margin-left:auto">Passer ${ic('right')}</button>` : ''}</div>
    <div style="margin-top:14px;border-top:1px solid var(--line);padding-top:12px"><label class="f" for="filly">Vidéo YouTube (facultatif)</label><div class="row"><input type="url" id="filly" inputmode="url" placeholder="Colle le lien de la vidéo" value="${esc(s.yt || '')}" style="flex:1;min-width:0"><a class="btn" data-yts="song" href="https://www.youtube.com/" target="_blank" rel="noopener">${ic('video')}Chercher</a></div><p class="sm" id="fillyh" style="margin-top:4px">${s.yt && ytId(s.yt) ? 'Vidéo enregistrée.' : 'Le bouton ouvre YouTube avec le titre et l\u2019artiste : copie le lien de la bonne vidéo et colle-le ici.'}</p></div>
    <p class="sm" style="margin-top:8px">Les versions « Official » et « Pro » d\u2019UG ne se copient pas en texte : choisis une version « Chords ».</p></div>`;
    document.body.classList.toggle('an', S.annot);
    rMap(s);
    return;
  }
  if (s.notes) h += `<div class="note">${esc(s.notes)}</div>`;
  h += gtBannerHTML(s);
  if (S.learn)
    h += `<div class="hint"><span>Mode apprentissage : touche un accord pour voir ${isGuitar() ? 'son diagramme à la guitare' : 'ses notes au piano'}.</span><span class="row"><button class="btn" data-a="anopen">Analyse</button><button class="btn acc" data-a="learn">Terminer</button></span></div>`;
  if (S.annot)
    h +=
      S.annPick && S.annPick.id === s.id
        ? `<div class="hint"><span>Touche la ligne où raccrocher l’annotation.</span><button class="btn" data-a="annpickx">Annuler</button></div>`
        : `<div class="hint"><span>Mode annotation : touche une ligne pour y ajouter une note${annChoice(s) ? ', pour toi ou ' + (annGrpLabel(s) === 'Pour le groupe' ? 'pour le groupe' : 'pour la chanson') : ''}.</span><button class="btn acc" data-a="annot">Terminer</button></div>`;
  // en horizontal, on garde la ligne en cours quand la chanson est redessinée (transposition, taille…)
  const fx = flowEl(),
    fk = fx && fx.dataset.id === s.id ? anchorKey(flowAnchor()) : null;
  h += `<div class="sbx" data-id="${esc(s.id)}"><div class="sb" style="font-size:${songFont()}px">${withChordFx(s, () => bodyHTML(s, { edit: true, sing: isSinger(), unfold: rpUnf() }))}${stageEndHTML()}</div></div>${annDetHTML(s)}`;
  el.innerHTML = h;
  document.body.classList.toggle('an', S.annot);
  document.body.classList.toggle('learn', !!S.learn);
  rMap(s);
  updFlow();
  updateMapActive();
  S.stfP = renderStaffs(el, s, s.shift || 0, flowBig());
  stageSync();
  if (fk) {
    flowShow(fk);
    S.stfP.then(() => flowShow(fk));
  }
}
function rTools() {
  const t = $('#tools'),
    s = cur();
  if (railSync()) {
    t.hidden = true;
    t.innerHTML = '';
    document.body.classList.remove('to');
    rDock(s);
    return;
  }
  const on = !!(S.view === 'song' && S.tools && s && !S.annot && !S.learn && !isEmptySong(s));
  t.hidden = !on;
  document.body.classList.toggle('to', on);
  rDock(s);
  if (!on) return;
  t.innerHTML = `<button class="grab" data-a="tclose" aria-label="Masquer les outils"><span></span></button>${toolsHTML(s)}`;
}
/* transposer n'a de sens que si la chanson a une tonalité (donnée ou déduite de ses accords) : sans accord,
   les boutons de tonalité restent inactifs */
const canTranspose = s => !!s && (!!s.key || anSeq(s).some(e => e.x));
/* outils de lecture : panneau du bas sur téléphone (et tablette en barre en bas), volet Plan et outils sinon */
function toolsHTML(s) {
  const k = s.shift || 0,
    nok = !canTranspose(s),
    key = songKey(s) || '—',
    tab = S.tabs.find(x => x.id === s.id),
    sing = isSinger();
  return `${sing ? rpUnfoldBtn(s) : rpUnfoldBtn(s) ? `<div class="tkrow"><div class="seg"><button data-a="tdown"${nok ? ' disabled' : ''} aria-label="Baisser d'un demi-ton">${ic('minus')}</button><div><small>Tonalité</small>${esc(key)}${k ? ` (${k > 0 ? '+' : ''}${k})` : ''}</div><button data-a="tup"${nok ? ' disabled' : ''} aria-label="Monter d'un demi-ton">${ic('plus')}</button></div>${rpUnfoldBtn(s, true)}</div>` : `<div class="seg"><button data-a="tdown"${nok ? ' disabled' : ''} aria-label="Baisser d'un demi-ton">${ic('minus')}</button><div><small>Tonalité</small>${esc(key)}${k ? ` (${k > 0 ? '+' : ''}${k})` : ''}</div><button data-a="tup"${nok ? ' disabled' : ''} aria-label="Monter d'un demi-ton">${ic('plus')}</button></div>`}
  ${speedCtrlHTML(s)}
  <div class="seg x4"><button data-a="bdown" aria-label="Tempo plus lent">${ic('minus')}</button><button class="mid" data-a="met">${MET.on ? ic('pause') : ic('metro')}♩ ${s.bpm || '—'}<small>${s.sig || 4}/4 · métronome</small></button><button data-a="bup" aria-label="Tempo plus rapide">${ic('plus')}</button><button class="tapb" data-a="taptempo">Tap</button></div>
  ${
    S.vis
      ? visToolsHTML(s)
      : `<div class="g2">${grpLocked(s) ? `<button class="big" data-a="edit" aria-disabled="true" title="Verrouillée par un admin de ${esc(spName(spaceOf(s)))}">${ic('lock')}Verrouillée</button>` : `<button class="big" data-a="edit">${ic('edit')}Modifier</button>`}<button class="big" data-a="addto">${ic('list')}Listes…</button></div>
  <div class="g6${sing ? ' g5' : ''}"><button data-a="fav" class="${s.fav ? 'on' : ''}" aria-label="${s.fav ? 'Retirer des favoris' : 'Ajouter aux favoris'}">${ic('star', s.fav)}</button><button data-a="pin" class="${tab && tab.pin ? 'on' : ''}" aria-label="${tab && tab.pin ? 'Ne plus garder de côté' : 'Garder de côté'}">${ic('pin')}</button><button data-a="fdown" aria-label="Texte plus petit">A−</button><button data-a="fup" aria-label="Texte plus grand">A+</button><button data-a="smenu" aria-label="Plus d'options">${ic('dots')}</button></div>`
  }`;
}
