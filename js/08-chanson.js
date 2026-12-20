/* ---------- CHANSON ---------- */
const cur = () => S.songs.get(S.cur);
function rememberScroll() {
  const t = S.tabs.find(x => x.id === S.cur);
  if (t) t.y = window.scrollY;
}
function openSong(id, ctx) {
  if (!S.songs.has(id)) return;
  rememberScroll();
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
  s.opened = Date.now();
  DB.put('songs', strip(clone(s))).catch(() => {});
  S.hist = [{ id, at: Date.now() }, ...S.hist.filter(h => h.id !== id)].slice(0, 100);
  saveMeta('history', S.hist);
  saveTabs();
  if (S.view === 'song') {
    rSong();
    rTools();
    window.scrollTo(0, 0);
  } else show('song');
}
const saveTabs = () => {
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
  const show2 = S.tabs.length > 1 || S.tabs.some(t => t.pin);
  $('#tbar').innerHTML = show2
    ? `<div class="tbar">${S.tabs
        .map(t => {
          const s = S.songs.get(t.id);
          if (!s) return '';
          return `<div class="tb ${t.id === S.cur ? 'on' : ''}"><button data-a="swtab" data-id="${esc(t.id)}">${t.pin ? ic('pin') : ''}<span>${esc(s.title)}</span></button><button class="ib" data-a="cltab" data-id="${esc(t.id)}" aria-label="Fermer ${esc(s.title)}">${ic('x')}</button></div>`;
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
  // la liste porte la version de son côté ; la bascule Perso | Groupe garde la navigation de la liste
  if (!l || !grpSameId((l.songIds || [])[c.idx], S.cur)) return null;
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
  if (!grpSameId(ids[c.idx], S.cur)) return '';
  let p = -1,
    n = -1;
  for (let i = c.idx - 1; i >= 0; i--)
    if (S.songs.has(ids[i])) {
      p = i;
      break;
    }
  for (let i = c.idx + 1; i < ids.length; i++)
    if (S.songs.has(ids[i])) {
      n = i;
      break;
    }
  return `<div class="lnav"><p class="sm" style="margin:0 0 8px">${esc(l.name)} · ${c.idx + 1} sur ${ids.length}</p><div class="g2">${p >= 0 ? `<button class="big" data-a="lgo" data-i="${p}">${ic('back')}<span>${esc(S.songs.get(ids[p]).title)}</span></button>` : '<span></span>'}${n >= 0 ? `<button class="big" data-a="lgo" data-i="${n}"><span>${esc(S.songs.get(ids[n]).title)}</span>${ic('right')}</button>` : '<span></span>'}</div></div>`;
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
    yt = ytId(s.yt);
  let h = `${cfBanner(s)}<header class="sh"><button class="ib shtog" data-a="headfold" title="Replier ou déplier l’en-tête" aria-label="Replier ou déplier l’en-tête">${ic(S.prefs.headFold ? 'down' : 'up')}</button><h1>${esc(s.title || 'Sans titre')}${grpTag(s, { no2: true })}</h1>${sndHTML(s)}${grpSideHTML(s)}${s.artist ? `<p class="ar"><button class="arb" data-a="artgo" data-k="${esc(akey(s.artist))}">${esc(s.artist)}</button></p>` : ''}<div class="meta">`;
  if (key && !isSinger())
    h += `<span class="pill">Tonalité ${esc(key)}${k ? ` (${k > 0 ? '+' : ''}${k})` : ''}${String(s.key || '').trim() ? '' : ' <span class="sm">(détectée)</span>'}</span>`;

  if (gtCapo(s)) h += `<span class="pill">Capo ${gtCapo(s)}</span>`;
  if (isSinger() && (s.voices || []).length) h += myVoicePill(s);
  if (s.bpm) h += `<button class="pill" data-a="met">${ic('metro')}${s.bpm} BPM · ${s.sig || 4}/4</button>`;
  if (yt)
    h += `<button class="pill acc" data-a="play" data-t="${ytStart(s.yt)}">${ic('video')}Vidéo</button>`;
  if (s.fav) h += `<span class="pill acc">${ic('star', 1)}Favori</span>`;
  {
    const st = srcTypeOf(s),
      lb = st === 'ug' ? 'UG' : st === 'orig' ? 'Création originale' : s.srcNote ? s.srcNote : 'Source';
    if (/^https:\/\//.test(s.src || ''))
      h += `<a class="pill" href="${esc(s.src)}" target="_blank" rel="noopener">${ic('ext')}${esc(lb)}</a>`;
    else if (st) h += `<span class="pill">${esc(lb)}</span>`;
  }
  h +=
    '</div>' +
    (S.annot || S.learn || railMode() || S.stage
      ? ''
      : `<p class="tap">${S.tools ? 'Touche la grille pour masquer les outils' : 'Touche la grille pour les outils'}</p>`) +
    '</header>';
  if (S.justFilled === s.id) {
    const n = nextTodo(s.id);
    if (n)
      h += `<div class="banner" style="margin-top:10px"><span>Grille ajoutée. Suivante à compléter : <b>${esc(n.title)}</b></span><button class="btn acc" data-a="nexttodo">${ic('right')}Suivante</button></div>`;
  }
  if (isEmptySong(s)) {
    const n = nextTodo(s.id);
    el.innerHTML =
      h +
      `<div class="card2"><h2>Grille à compléter</h2><ol class="steps" style="margin:4px 0 10px"><li>Ouvre la grille sur UG et copie tout son texte.</li><li>Reviens ici et touche « Coller la grille ».</li></ol>
    <div class="row">${/^https:\/\//.test(s.src || '') ? `<a class="btn" href="${esc(s.src)}" target="_blank" rel="noopener">${ic('ext')}Ouvrir sur UG</a>` : ''}<button class="btn acc" data-a="fillpaste">${ic('clip')}Coller la grille</button></div>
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
    h += `<div class="hint"><span>Mode apprentissage : touche un accord pour voir ${isGuitar() ? 'son diagramme à la guitare' : 'ses notes au piano'}.</span><span class="row"><button class="btn" data-a="learnall">Tous les accords</button><button class="btn" data-a="anopen">Analyse</button><button class="btn acc" data-a="learn">Terminer</button></span></div>`;
  if (S.annot)
    h +=
      S.annPick && S.annPick.id === s.id
        ? `<div class="hint"><span>Touche la ligne où raccrocher l’annotation.</span><button class="btn" data-a="annpickx">Annuler</button></div>`
        : `<div class="hint"><span>Mode annotation : touche une ligne pour y ajouter une note${annChoice(s) ? ', pour toi ou ' + (annGrpLabel(s) === 'Pour le groupe' ? 'pour le groupe' : 'pour la chanson') : ''}.</span><button class="btn acc" data-a="annot">Terminer</button></div>`;
  // en horizontal, on garde la ligne en cours quand la chanson est redessinée (transposition, taille…)
  const fx = flowEl(),
    fk = fx && fx.dataset.id === s.id ? anchorKey(flowAnchor()) : null;
  h += `<div class="sbx" data-id="${esc(s.id)}"><div class="sb" style="font-size:${songFont()}px">${withChordFx(s, () => bodyHTML(s, { edit: true, sing: isSinger() }))}${stageEndHTML()}</div></div>${annDetHTML(s)}`;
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
  const on = !!(S.view === 'song' && S.tools && s && !S.annot && !S.learn);
  t.hidden = !on;
  document.body.classList.toggle('to', on);
  rDock(s);
  if (!on) return;
  t.innerHTML = `<button class="grab" data-a="tclose" aria-label="Masquer les outils"><span></span></button>${toolsHTML(s)}`;
}
/* outils de lecture : panneau du bas sur téléphone (et tablette en barre en bas), volet Plan et outils sinon */
function toolsHTML(s) {
  const k = s.shift || 0,
    key = songKey(s) || '—',
    tab = S.tabs.find(x => x.id === s.id),
    sing = isSinger();
  return `${sing ? '' : `<div class="seg"><button data-a="tdown" aria-label="Baisser d'un demi-ton">${ic('minus')}</button><div><small>Tonalité</small>${esc(key)}${k ? ` (${k > 0 ? '+' : ''}${k})` : ''}</div><button data-a="tup" aria-label="Monter d'un demi-ton">${ic('plus')}</button></div>`}
  <div class="seg"><button data-a="sdown" aria-label="Défiler moins vite">${ic('minus')}</button><button class="mid" data-a="scroll">${S.scroll ? ic('pause') + 'Pause' : ic('play', 1) + 'Défiler'}<small>vitesse ${S.prefs.speed}</small></button><button data-a="sup" aria-label="Défiler plus vite">${ic('plus')}</button></div>
  <div class="seg x4"><button data-a="bdown" aria-label="Tempo plus lent">${ic('minus')}</button><button class="mid" data-a="met">${MET.on ? ic('pause') : ic('metro')}♩ ${s.bpm || '—'}<small>${s.sig || 4}/4 · métronome</small></button><button data-a="bup" aria-label="Tempo plus rapide">${ic('plus')}</button><button class="tapb" data-a="taptempo">Tap</button></div>
  <div class="g2"><button class="big" data-a="edit">${ic('edit')}Modifier</button><button class="big" data-a="addto">${ic('addl')}Ajouter à…</button></div>
  <div class="g6${sing ? ' g5' : ''}"><button data-a="fav" class="${s.fav ? 'on' : ''}" aria-label="${s.fav ? 'Retirer des favoris' : 'Ajouter aux favoris'}">${ic('star', s.fav)}</button><button data-a="pin" class="${tab && tab.pin ? 'on' : ''}" aria-label="${tab && tab.pin ? 'Ne plus garder de côté' : 'Garder de côté'}">${ic('pin')}</button><button data-a="fdown" aria-label="Texte plus petit">A−</button><button data-a="fup" aria-label="Texte plus grand">A+</button>${sing ? '' : `<button data-a="acc" aria-label="Afficher en ${s.fl ? 'dièses' : 'bémols'}">${s.fl ? '♭' : '♯'}</button>`}<button data-a="smenu" aria-label="Plus d'options">${ic('dots')}</button></div>`;
}
