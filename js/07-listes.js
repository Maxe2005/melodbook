/* ---------- LISTES ----------
   Specs 5.0, § 2.5 : une liste appartient à un espace (sp : 'me' ou un groupe) et contient des familles
   (songIds). listSong résout une famille en chanson, de préférence la version de l'espace de la liste ;
   lab garde « Titre — Artiste » de chaque famille, pour afficher une entrée indisponible. */
/* version d'une famille montrée par une liste : résolue comme la recherche sur l'espace de la liste
   (famVersion, js/08-chanson.js, § 5.4), ou la version choisie dans le menu de l'étiquette tant qu'on reste dans
   la liste (§ 5.3) ; à défaut, une autre version présente sur l'appareil (une famille ajoutée avant la 5.1) */
function listSong(l, fam) {
  if (!fam) return null;
  const r = famVersion(fam, (l && l.sp) || 'me', { loose: true, pick: listPick(l, fam) });
  return r ? r.s : null;
}
/* une chanson enregistrée : les listes de son espace qui la montrent mettent son titre à jour dans lab */
function labTouch(s) {
  if (!s || s._demo) return;
  const fam = s.fam || famOf(s.id),
    t = [s.title, s.artist].filter(Boolean).join(' — ').slice(0, 250);
  for (const l of S.lists.values())
    if ((l.sp || 'me') === (s.sp || 'me') && l.songIds.includes(fam) && (l.lab || {})[fam] !== t && listSong(l, fam) === s)
      saveList(l);
}
/* tient lab à jour (à chaque enregistrement de la liste) : une entrée par famille de la liste */
function listLab(l) {
  if (!l || !Array.isArray(l.songIds)) return;
  const old = l.lab && typeof l.lab === 'object' ? l.lab : {},
    lab = {};
  for (const f of l.songIds) {
    const s = listSong(l, f);
    const t = s ? [s.title, s.artist].filter(Boolean).join(' — ') : old[f];
    if (t) lab[f] = String(t).slice(0, 250);
  }
  l.lab = lab;
  if (!l.sp) l.sp = 'me';
}
const listsSorted = () =>
  [...S.lists.values()].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'fr'));
/* bouton Créer : Perso par défaut ; la flèche propose les groupes où je peux écrire (même modèle que Enregistrer) */
function newListBtnHTML() {
  const gs = wSpaces().filter(x => x !== 'me' && x !== 'officiel'),
    main = `<button class="btn acc" data-a="newlist">${ic('plus')}Créer</button>`;
  if (!gs.length) return main;
  return `<span class="splitb">${main}<button class="btn acc splt" data-a="esavearr" aria-haspopup="true" aria-expanded="false" aria-label="Créer la liste dans un groupe" title="Créer dans un groupe">${ic('down')}</button><div class="splm" role="menu" hidden>${gs
    .map(
      x =>
        `<button class="mi" role="menuitem" data-a="newlist" data-sp="${esc(x)}"><span><b>Créer dans ${esc(spName(x))}</b><small>Les membres du groupe la voient.</small></span></button>`
    )
    .join('')}</div></span>`;
}
/* filtre d'espace de l'onglet Listes (5.34) : Tout, Perso, un groupe par pastille. Réglage propre à cet onglet
   (prefs.lspc), distinct du sélecteur de la recherche de chansons (prefs.spc) : les deux ne se contredisent pas. */
const listSpaceChoices = () => spaceChoices().filter(x => x[0] !== 'officiel');
function listSpaceCur() {
  const c = S.prefs.lspc || 'all';
  return c === 'all' || listSpaceChoices().some(x => x[0] === c) ? c : 'all';
}
function listSpaceBarHTML() {
  const L = listSpaceChoices(),
    c = listSpaceCur();
  if (L.length < 2) return '';
  return `<div class="spsp" role="group" aria-label="Espace">${L.map(([k, n]) => `<button class="${k === c ? 'on' : ''}" data-a="lspace" data-k="${esc(k)}" aria-pressed="${k === c}">${esc(n)}</button>`).join('')}</div>`;
}
function rLists() {
  const q = norm(S.lq.trim());
  const sc = listSpaceCur();
  const inSp = listsSorted().filter(l => sc === 'all' || spaceOf(l) === sc);
  const ls = inSp.filter(l => !q || norm(l.name).includes(q));
  const v = $('#v-lists');
  if (!v.dataset.built) {
    v.dataset.built = 1;
    v.innerHTML = `<div class="top"><h1>Mes listes${aideBtn('listes', 'listes et mode scène')}</h1></div>
  <div class="sbq"><div class="srch"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS.search}"/></svg><input type="search" id="lq" placeholder="Chercher une liste" autocomplete="off" aria-label="Chercher une liste"></div></div>
  <div class="spspace" id="lsp" style="margin-top:10px"></div>
  <div class="row" style="margin-top:2px"><input type="text" id="nl" placeholder="Nouvelle liste, ex. Feu de camp" style="flex:1;min-width:160px"><span id="nlb"></span></div>
  <div class="cntrow"><p class="sm" id="lcount"></p></div><ul class="ll" id="lres"></ul>`;
    $('#lq').addEventListener('input', e => {
      S.lq = e.target.value;
      rLists();
    });
  }
  $('#nlb').innerHTML = newListBtnHTML();
  $('#lsp').innerHTML = listSpaceBarHTML();
  $('#lcount').textContent = S.lists.size
    ? q || sc !== 'all'
      ? plural(ls.length, 'liste') + ' sur ' + S.lists.size
      : plural(S.lists.size, 'liste')
    : '';
  $('#lres').innerHTML =
    ls
      .map(l => {
        const n = (l.songIds || []).filter(id => listSong(l, id)).length;
        return `<li class="lrow"><button class="o" data-a="openlist" data-id="${esc(l.id)}"><span style="color:var(--ch)">${ic('list')}</span><span><span class="t1">${esc(l.name)}${grpTag(l)}${spaceOf(l) !== 'me' ? `<span class="tag ps">${esc(spName(spaceOf(l)))}</span>` : ''}</span><span class="a1">${plural(n, 'chanson')}</span></span></button><span style="color:var(--mute)">${ic('right')}</span></li>`;
      })
      .join('') +
    (!S.lists.size
      ? '<li class="empty" style="display:block;border:0"><p class="b1">Aucune liste</p><p>Crée une liste pour une répète, un concert ou un feu de camp.</p></li>'
      : !ls.length
        ? '<li class="empty" style="display:block;border:0"><p>Aucune liste ne correspond.</p></li>'
        : '');
}
function rList() {
  const l = S.lists.get(S.curList);
  if (!l) {
    S.view = 'lists';
    $('#v-list').hidden = true;
    $('#v-lists').hidden = false;
    return rLists();
  }
  const ids = l.songIds || [],
    has = ids.some(id => listSong(l, id));
  $('#v-list').innerHTML =
    `<div class="row" style="justify-content:space-between;margin-bottom:8px"><button class="btn back" style="margin:0" data-a="lhome">${ic('back')}Listes</button><button class="ib" data-a="lopts" aria-label="Options de la liste">${ic('dots')}</button></div><h1>${esc(l.name)}${grpTag(l)}${spaceOf(l) !== 'me' ? `<span class="tag ps">${esc(spName(spaceOf(l)))}</span>` : ''}</h1>
  <div class="row" style="margin:14px 0 6px">${has ? `<button class="btn acc" data-a="lplay">${ic('play', 1)}Jouer la liste</button>` : ''}${
    grpRO(l)
      ? `<button class="btn" data-a="laddsongs" aria-disabled="true" data-why="${esc(grpROMsg(l))}">${ic('plus')}Ajouter des chansons</button>`
      : `<button class="btn" data-a="laddsongs">${ic('plus')}Ajouter des chansons</button>`
  }</div>
  <ul class="ll">${ids
    .map((id, i) => {
      const s = listSong(l, id);
      if (!s) return listGoneRow(l, i, id);
      return `<li class="lrow" data-i="${i}"><span class="lgrip" aria-hidden="true" title="Glisser pour changer l’ordre">${ic('grip')}</span><button class="o" data-a="lopen" data-i="${i}"><span class="n">${i + 1}</span><span><span class="t1">${esc(lgTitle(s, l))}${grpTag(s)}</span><span class="a1">${esc(lgArtist(s, l))}</span></span></button><button class="ib" data-a="lsmenu" data-i="${i}" aria-label="Options de la chanson">${ic('dots')}</button></li>`;
    })
    .join('')}</ul>
  ${ids.length ? '' : `<div class="empty"><p>Liste vide.${grpRO(l) ? '' : ' Touche « Ajouter » pour y mettre des chansons.'}</p></div>`}`;
}
/* page « Ajouter des chansons » d'une liste (#v-addsongs) : même recherche et mêmes filtres que l'onglet Recherche
   (songPicker, js/31-filtres.js), une ligne par famille (la version que montrerait la liste) ; toucher une ligne
   l'ajoute à la liste ou l'en retire. Le retour (bouton de l'app, retour de l'appareil) ramène à la liste. */
const asState = { sf: null, open: false };
let AS_P = null;
function addSongsPage() {
  const l = S.lists.get(S.curList);
  if (!l) return;
  // un Lecteur ne peut pas modifier la liste d'un groupe : la page ne s'ouvre pas
  if (grpRO(l)) return toast(grpROMsg(l));
  AS_P = null;
  show('addsongs');
}
function asToggle(s) {
  const l = S.lists.get(S.curList);
  if (!l || !s) return;
  if (grpRO(l)) return toast(grpROMsg(l));
  const id = s.fam || famOf(s.id);
  if (!l.songIds.includes(id) && listAddOrCopy(l, s, () => AS_P && AS_P.update())) return;
  l.songIds = l.songIds.includes(id) ? l.songIds.filter(x => x !== id) : [...l.songIds, id];
  saveList(l);
  if (AS_P) AS_P.update();
}
function rAddSongs() {
  const l = S.lists.get(S.curList);
  if (!l) {
    S.view = 'lists';
    $('#v-addsongs').hidden = true;
    $('#v-lists').hidden = false;
    return rLists();
  }
  // retour ou avance de l'appareil, ou rôle passé à Lecteur pendant que la page est ouverte : retour à la liste
  if (grpRO(l)) {
    toast(grpROMsg(l));
    S.view = 'list';
    $('#v-addsongs').hidden = true;
    $('#v-list').hidden = false;
    navOn();
    return rList();
  }
  sbUndock();
  $('#v-addsongs').innerHTML = `<div class="row" style="margin-bottom:8px"><button class="btn back" style="margin:0" data-a="goback">${ic('back')}${esc(l.name)}</button></div><h1>Ajouter des chansons</h1><div id="aspk"></div>`;
  const q = AS_P ? AS_P.q : '';
  AS_P = songPicker({
    key: 'addsongs',
    root: $('#aspk'),
    mode: 'check',
    q,
    inputId: 'asq',
    placeholder: 'Chercher une chanson',
    label: 'Chercher une chanson',
    state: asState,
    // une seule ligne par famille : la version que montrerait la liste
    keep: s => !s._demo && listSong(l, s.fam || famOf(s.id)) === s,
    sel: { has: id => l.songIds.includes(famOf(id)) },
    onPick: s => asToggle(s),
    empty: () => '<li class="empty" style="display:block;border:0"><p class="b1">Aucune chanson</p></li>'
  });
  AS_P.render();
}
function addtoModal(id = S.cur) {
  const s = S.songs.get(id);
  if (!s) return;
  S.addId = s.id;
  if (!S.lists.size) {
    modal(
      `<h2>Listes de cette chanson</h2><p class="mq">Tu n’as pas encore de liste. Crée-en une depuis l’onglet Listes, puis reviens ici.</p><div class="g2"><button class="big" data-a="mclose">Fermer</button><button class="big acc" data-a="golists">${ic('list')}Aller aux listes</button></div>`
    );
    S.mdraw = null;
    return;
  }
  // barre de recherche en bas (téléphone, specs 4.2 10.4) : le champ passe sous la liste, près du pouce
  const mq = S.lists.size > 6,
    bot = sbOn(),
    mqH = mq ? `<input type="search" id="mq" placeholder="Chercher une liste" autocomplete="off" style="margin-${bot ? 'top' : 'bottom'}:6px">` : '';
  modal(`<h2>Listes de cette chanson</h2><div id="mhas"></div>${bot ? '' : mqH}<div id="mres" class="mres"></div>${bot ? mqH : ''}
  <button class="big w" style="margin-top:12px" data-a="mclose">Terminé</button>`);
  $('#modal .card').classList.add('colcard');
  const draw = () => {
    const q = norm(($('#mq') || {}).value || ''),
      inL = l => (l.songIds || []).includes(s.fam),
      all = listsSorted();
    // en haut : les listes qui contiennent déjà la chanson (la croix la retire)
    const has = all.filter(inL);
    $('#mhas').innerHTML = has.length
      ? `<p class="sm" style="margin:0 0 6px">Dans ${has.length > 1 ? 'ces listes' : 'cette liste'} :</p><div class="lchips">${has
          .map(
            l =>
              `<span class="lchip">${esc(l.name)}${grpTag(l)}<button data-a="mtoggle" data-id="${esc(l.id)}" aria-label="Retirer de « ${esc(l.name)} »">${ic('x')}</button></span>`
          )
          .join('')}</div>`
      : '';
    // en dessous : les autres listes, filtrées par la recherche
    const rest = all.filter(l => !inL(l) && (!q || norm(l.name).includes(q)));
    $('#mres').innerHTML =
      rest
        .map(
          l =>
            `<button class="mi" data-a="mtoggle" data-id="${esc(l.id)}">${ic('plus')}${esc(l.name)}${grpTag(l)}</button>`
        )
        .join('') || (q ? '<p class="sm">Aucune liste ne correspond.</p>' : '');
  };
  if ($('#mq')) $('#mq').addEventListener('input', draw);
  draw();
  S.mdraw = draw;
}
function newList(name, sp) {
  const id = 'l' + gid(),
    l = {
      id,
      name: name.slice(0, 60),
      songIds: [],
      created: Date.now(),
      updated: Date.now(),
      sp: spOk(sp) && sp !== 'officiel' ? sp : 'me',
      lab: {}
    };
  S.lists.set(id, l);
  return l;
}

/* ---------- glisser-déposer des chansons d'une liste (specs 4.3, § 4) ----------
   Poignée ⠿ seulement : le glisser part tout de suite (souris ou doigt) ; le reste de la ligne ouvre la chanson.
   Ligne d'insertion #pdgl, la page défile près des bords, une seule écriture à la fin (saveList). */
let LDG = null;
function ldgMove() {
  const g = LDG;
  g.it.style.transform = `translateY(${g.y - g.y0 + window.scrollY - g.s0}px)`;
  let best = null,
    bd = Infinity;
  $$('#v-list .ll > .lrow').forEach(el => {
    if (el === g.it) return;
    const r = el.getBoundingClientRect(),
      d = Math.max(r.top - g.y, 0, g.y - r.bottom);
    if (d < bd) {
      bd = d;
      best = { el, r };
    }
  });
  if (!best) return;
  const after = g.y > best.r.top + best.r.height / 2;
  let to = +best.el.dataset.i + (after ? 1 : 0);
  if (to > g.from) to--;
  g.to = to;
  Object.assign(g.line.style, {
    top: (after ? best.r.bottom : best.r.top) - 1.5 + 'px',
    left: best.r.left + 'px',
    width: best.r.width + 'px'
  });
  g.line.hidden = to === g.from;
}
function ldgTick() {
  const g = LDG;
  if (!g) return;
  const z = 64,
    v = g.y < z ? -Math.ceil(((z - g.y) / z) * 14) : g.y > innerHeight - z ? Math.ceil(((g.y - (innerHeight - z)) / z) * 14) : 0;
  if (v) {
    window.scrollBy(0, v);
    ldgMove();
  }
  g.raf = requestAnimationFrame(ldgTick);
}
function ldgEnd(ok) {
  const g = LDG;
  LDG = null;
  if (!g) return;
  cancelAnimationFrame(g.raf);
  g.it.classList.remove('pdgon');
  g.it.style.transform = '';
  document.body.classList.remove('pdg');
  g.line.remove();
  const l = S.lists.get(S.curList);
  if (!ok || !l || g.to == null || g.to === g.from) return;
  const a = [...l.songIds],
    [id] = a.splice(g.from, 1);
  a.splice(g.to, 0, id);
  l.songIds = a;
  saveList(l);
  rList();
  toast('Chanson déplacée');
}
document.addEventListener('pointerdown', e => {
  if (LDG || S.view !== 'list' || (e.pointerType === 'mouse' && e.button !== 0)) return;
  const t = e.target.closest && e.target.closest('#v-list .lgrip');
  if (!t) return;
  e.preventDefault();
  const it = t.closest('.lrow'),
    line = document.createElement('div');
  line.id = 'pdgl';
  line.className = 'y';
  document.body.appendChild(line);
  LDG = { it, line, id: e.pointerId, from: +it.dataset.i, x0: e.clientX, y0: e.clientY, y: e.clientY, s0: window.scrollY };
  it.classList.add('pdgon');
  document.body.classList.add('pdg');
  if (navigator.vibrate) navigator.vibrate(12);
  ldgMove();
  LDG.raf = requestAnimationFrame(ldgTick);
});
document.addEventListener('pointermove', e => {
  if (!LDG || e.pointerId !== LDG.id) return;
  LDG.y = e.clientY;
  e.preventDefault();
  ldgMove();
});
document.addEventListener(
  'touchmove',
  e => {
    if (LDG) e.preventDefault();
  },
  { passive: false }
);
document.addEventListener('contextmenu', e => {
  if (LDG) e.preventDefault();
});
document.addEventListener('pointerup', e => LDG && e.pointerId === LDG.id && ldgEnd(true));
document.addEventListener('pointercancel', e => LDG && e.pointerId === LDG.id && ldgEnd(false));
document.addEventListener('keydown', e => {
  if (LDG && e.key === 'Escape') ldgEnd(false);
});
