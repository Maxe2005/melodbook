/* --- briques des menus : en-tête, tuiles d'actions, lignes de réglage --- */
const mhead = (title, sub, close = 'mclose', back) =>
  `<div class="mhd">${back ? `<button class="ib" data-a="${back}" aria-label="Retour">${ic('back')}</button>` : ''}<div class="mht"><h2>${title}</h2>${sub ? `<p class="sm">${sub}</p>` : ''}</div><button class="ib" data-a="${close}" aria-label="Fermer">${ic('x')}</button></div>`;
const tile = (a, icon, label, attrs = '', cls = '') =>
  `<button class="tile ${cls}" data-a="${a}" ${attrs}>${ic(icon)}<span>${label}</span></button>`;
const tiles = arr => `<div class="tiles">${arr.filter(Boolean).join('')}</div>`;
const srow = (label, ctrl, id) =>
  `<div class="srow"${id ? ` id="${id}"` : ''}><span class="sl">${label}</span><div class="sctl">${ctrl}</div></div>`;
const snav = (a, icon, label, val, attrs = '') =>
  `<button class="srow nav" data-a="${a}" ${attrs}>${ic(icon)}<span class="sl">${label}</span><em>${val || ''}</em>${ic('right')}</button>`;
const repChips = (id, a, cur, r) =>
  `<div class="chips" id="${id}">${[0, 2, 3, 4].map(n => `<button data-a="${a}" data-n="${n}" class="${(cur || 0) === n || (n === 0 && !(cur > 1)) ? 'on' : ''}">${n ? '×' + n : 'Non'}</button>`).join('')}<input type="number" class="repin${cur > 4 ? ' on' : ''}" data-r="${r}" min="2" max="99" inputmode="numeric" placeholder="×…" aria-label="Autre nombre de fois" value="${cur > 4 ? cur : ''}"></div>`;
function songMenu(pt) {
  if (S.vis) return visSongMenu(pt); // chanson visitée : menu de la visite (js/40-admin.js)
  const s = cur(),
    sing = isSinger(),
    moved = !sing && ((s.shift || 0) !== 0 || !!s.fl !== !!s.fl0);
  (pt ? h => modalAt(h, pt.x, pt.y, pt.top) : modal)(`${mhead(esc(lgTitle(s)), esc(lgArtist(s)))}
  <p class="msec">Travailler le morceau</p>${tiles([!sing && tile('learn', 'music', 'Apprendre'), !sing && tile('anopen', 'search', 'Analyser'), tile('annot', 'note', 'Annoter'), tile('fsopen', 'search', 'Rechercher'), tile('versions', 'clock', 'Versions'), tile('tgopen', 'tag', 'Tags')])}
  <p class="msec">Partager et gérer</p>${tiles([tile('pdf', 'file', 'PDF'), tile('sharesong', 'share', 'Envoyer'), tile('dupsong', 'copy', 'Dupliquer'), ...lgMenuTiles(s, sing), tile('delsong', 'trash', 'Supprimer', '', 'dan'), ...cpTiles(s), ...grpMenuTiles(s)])}
  <div class="mrows">${snav('stage', 'stage', 'Mode scène', 'plein écran, pédale')}${moved ? snav('reset', 'refresh', 'Revenir à la tonalité d’origine', esc(s.key || '')) : ''}</div>`);
}
let mapRaf = 0;
function updateMapActive() {
  cancelAnimationFrame(mapRaf);
  mapRaf = requestAnimationFrame(() => {
    const ed = S.view === 'edit';
    if (S.view !== 'song' && !ed) return;
    const secs = ed ? $$('#ebody .ep') : $$('#songc .part');
    if (!secs.length) return;
    const lim = (ed ? ($('.ehead') || { offsetHeight: 0 }).offsetHeight : $('#stk').offsetHeight) + 30;
    let a = 0;
    const c2 = ed ? $('#ebx.fh') : $('#songc .sbx.fh');
    if (c2) {
      // affichage horizontal : la partie active est la première visible à gauche
      const x = c2.getBoundingClientRect().left + 5;
      a = Math.max(
        0,
        secs.findIndex(e => e.getBoundingClientRect().right > x)
      );
    } else
      secs.forEach((e, i) => {
        if (e.getBoundingClientRect().top < lim) a = i;
      });
    $$('#rail [data-a=goto]').forEach((b, i) => b.classList.toggle('on', i === a));
    railPlanFollow();
    const bs = $$('#dock [data-a=goto]');
    bs.forEach((b, i) => {
      const on = i === a;
      b.classList.toggle('on', on);
      const lab = on ? b.dataset.full : b.dataset.short;
      const keep = b.querySelector('small');
      const mod = b.textContent.startsWith('↗') ? '↗' : '';
      if (b.dataset.lab !== lab) {
        b.dataset.lab = lab;
        b.textContent = mod + (on && lab.length > 16 ? lab.slice(0, 15) + '…' : lab);
        if (keep) b.appendChild(keep);
      }
    });
    const b = bs[a];
    if (b && b.dataset.act !== '1') {
      bs.forEach(x => delete x.dataset.act);
      b.dataset.act = '1';
      const m = b.parentElement;
      m.scrollTo({ left: b.offsetLeft - m.clientWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' });
    }
  });
}
window.addEventListener('scroll', updateMapActive, { passive: true });

/* vidéo YouTube */
function playAt(t) {
  const s = lgView(cur()); // seconde langue affichée : sa vidéo, s'il y en a une (js/39-langues.js)
  const id = ytId(s && s.yt);
  if (!id) {
    toast('Ajoute le lien YouTube dans « Modifier »');
    return;
  }
  t = Math.max(0, Math.floor(+t || 0));
  if (S.prefs.video === 'app' || (!navigator.onLine && false)) {
    window.open(`https://youtu.be/${id}?t=${t}`, '_blank', 'noopener');
    return;
  }
  // même vidéo déjà ouverte avec le lecteur pilotable (paroles synchronisées) : on s'y déplace simplement
  if (lsSeek(s.id, id, t)) return;
  const sync = lsHas(s);
  S.vid = { sid: s.id, id, t, sync };
  const v = $('#vid');
  v.hidden = false;
  // même HTML sur tous les affichages : sur tablette et ordinateur, la barre de titre (.vfh) remplace la barre
  // du bas (.vb) et la vidéo flotte (js/28-video.js)
  const yu = `https://youtu.be/${id}?t=${t}`;
  // paroles minutées ligne par ligne : lecteur pilotable (js/41-paroles-synchro.js), qui suit la vidéo
  v.innerHTML = `${vfBar(s.title || 'Vidéo', `${sync ? lsFollowBtn('ib') : ''}<a class="ib" href="${yu}" target="_blank" rel="noopener" title="Ouvrir dans YouTube" aria-label="Ouvrir dans YouTube">${ic('ext')}</a>`, 'vclose')}${sync ? '<div id="rytp"></div>' : vidFrame(id, t)}<div class="vb"><button data-a="vclose">${ic('x')}Fermer</button>${sync ? lsFollowBtn('') : ''}<a href="${yu}" target="_blank" rel="noopener">${ic('ext')}Ouvrir dans YouTube</a></div>${vfTail}`;
  vfOpen(v);
  setTimeout(setStkH, 50);
  if (sync) lsStart(id, t);
}
const vidFrame = (id, t) =>
  `<iframe src="https://www.youtube-nocookie.com/embed/${id}?start=${t}&autoplay=1&playsinline=1&rel=0" title="Vidéo YouTube" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
function closeVideo() {
  lsStop();
  S.vid = null;
  const v = $('#vid');
  v.hidden = true;
  v.innerHTML = '';
  vfFit();
  setStkH();
}

/* vitesse de défilement (specs 4.2, 5) : pas de 0,25 de 1 à 4, puis 0,5 jusqu'à 10 */
const SPEED_MIN = 1,
  SPEED_MAX = 10;
function spNext(v, d) {
  const st = d > 0 ? (v >= 4 ? 0.5 : 0.25) : v > 4 ? 0.5 : 0.25;
  return Math.max(SPEED_MIN, Math.min(SPEED_MAX, Math.round((v + d * st) * 100) / 100));
}
const spFmt = v => String(+v).replace('.', ',');
/* vitesse de départ d'une chanson : celle qu'elle retient (s.spd, couche perso), sinon celle de Plus */
const spBase = s => (s && s.spd >= SPEED_MIN && s.spd <= SPEED_MAX ? s.spd : S.prefs.speed);
/* vitesse en cours : celle réglée pendant la lecture (non retenue d'office), sinon celle de départ */
const spCur = s => (s && S.spdT && S.spdT.id === s.id ? S.spdT.v : spBase(s));
function spSet(s, v) {
  S.spdT = { id: s.id, v };
}
/* un pas de vitesse (− ou +) sur la chanson ouverte */
function spBump(d) {
  const s = cur();
  if (!s) return;
  if (tmUse(s)) tmBump(d);
  else spSet(s, spNext(spCur(s), d));
  rTools();
  if (typeof stageSetRefresh === 'function') stageSetRefresh();
}
/* appui long sur − ou + : la vitesse change en continu ; le clic qui suit le relâchement est ignoré */
let spHold = { t: 0, on: false };
document.addEventListener('pointerdown', e => {
  const b = e.target.closest && e.target.closest('[data-a="sup"],[data-a="sdown"]');
  if (!b) return;
  const d = b.dataset.a === 'sup' ? 1 : -1;
  clearTimeout(spHold.t);
  spHold.on = false;
  spHold.t = setTimeout(function tick() {
    spHold.on = true;
    spBump(d);
    spHold.t = setTimeout(tick, 140);
  }, 450);
});
const spRelease = () => {
  clearTimeout(spHold.t);
  if (spHold.on) setTimeout(() => (spHold.on = false), 80);
};
document.addEventListener('pointerup', spRelease);
document.addEventListener('pointercancel', spRelease);
document.addEventListener(
  'click',
  e => {
    if (spHold.on && e.target.closest && e.target.closest('[data-a="sup"],[data-a="sdown"]')) {
      e.stopImmediatePropagation();
      e.preventDefault();
    }
  },
  true
);
document.addEventListener('contextmenu', e => {
  if (e.target.closest && e.target.closest('[data-a="sup"],[data-a="sdown"]')) e.preventDefault();
});
/* commande de vitesse − Défiler + et ligne « Retenir pour cette chanson » : réutilisable (fenêtre Réglages de la scène, M1) */
function speedCtrlHTML(s) {
  // chanson minutée : Défiler suit le minutage, − et + règlent le rythme (js/44-reprises-defilement.js)
  if (tmUse(s))
    return `<div class="seg"><button data-a="sdown" aria-label="Rythme plus lent">${ic('minus')}</button><button class="mid" data-a="scroll">${S.scroll ? ic('pause') + 'Pause' : ic('play', 1) + 'Défiler'}<small>minutage ${tmFmt(tmRate(s))}</small></button><button data-a="sup" aria-label="Rythme plus rapide">${ic('plus')}</button></div>`;
  const v = spCur(s),
    keep = v !== spBase(s),
    has = s.spd >= SPEED_MIN && s.spd <= SPEED_MAX;
  let row = '';
  if ((keep || has) && !S.vis)
    row = `<div class="sprow">${
      keep
        ? `<button data-a="spkeep">Retenir pour cette chanson</button>`
        : `<span>${ic('check')}Vitesse retenue</span>`
    }${has ? `<button data-a="spforget">Oublier</button>` : ''}</div>`;
  return `<div class="seg"><button data-a="sdown" aria-label="Défiler moins vite">${ic('minus')}</button><button class="mid" data-a="scroll">${S.scroll ? ic('pause') + 'Pause' : ic('play', 1) + 'Défiler'}<small>vitesse ${spFmt(v)}</small></button><button data-a="sup" aria-label="Défiler plus vite">${ic('plus')}</button></div>${row}`;
}

/* défilement automatique */
let raf = 0,
  last = 0,
  accu = 0;
function step(t) {
  if (!S.scroll) return;
  // chanson minutée : la page suit le minutage, reprises comprises (js/44-reprises-defilement.js)
  if (TMS.on) {
    if (S.view !== 'song' || !tmStep(t)) {
      stopScroll();
      rTools();
      return;
    }
    raf = requestAnimationFrame(step);
    return;
  }
  // fin de reprise atteinte : la page remonte au début de la reprise, le défilement attend la fin du saut
  if (Date.now() < rpHoldT) {
    last = t;
    raf = requestAnimationFrame(step);
    return;
  }
  // en horizontal, la chanson glisse vers la gauche : une colonne pour la hauteur d'un écran de texte
  const hz = S.view === 'song' && typeof flowEl === 'function' && flowEl();
  if (last) {
    accu +=
      ((t - last) / 1000) * spCur(cur()) * 9 * (hz ? flowStep(hz) / Math.max(200, hz.clientHeight) : 1);
    const px = Math.floor(accu);
    if (px) {
      if (hz) hz.scrollLeft += px;
      else window.scrollBy(0, px);
      accu -= px;
    }
  }
  last = t;
  const atEnd = hz
    ? hz.scrollLeft >= hz.scrollWidth - hz.clientWidth - 2
    : window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
  if (S.view === 'song' && rpCheck(hz, atEnd)) {
    raf = requestAnimationFrame(step);
    return;
  }
  if (atEnd) {
    stopScroll();
    rTools();
    return;
  }
  raf = requestAnimationFrame(step);
}
function startScroll() {
  S.scroll = true;
  plScroll(); // journal de jeu : le défilement lancé compte comme une partie (js/42-jeu.js)
  last = 0;
  accu = 0;
  rpReset();
  if (S.view === 'song' && tmUse(cur())) tmStart();
  raf = requestAnimationFrame(step);
}
function stopScroll() {
  S.scroll = false;
  cancelAnimationFrame(raf);
  tmStop();
}

/* métronome visuel (+ son facultatif) */
const MET = { on: false, beat: -1, next: 0, raf: 0, ac: null, taps: [] };
function rMet() {
  const s = cur();
  if (!MET.on || !s) {
    $('#met').innerHTML = '';
    setStkH();
    return;
  }
  const n = s.sig || 4;
  $('#met').innerHTML =
    `<div class="met"><b>♩ ${s.bpm}</b><div class="bt">${Array.from({ length: n }, (_, i) => `<span class="${i === 0 ? 'one' : ''}"></span>`).join('')}</div><button class="ib" data-a="met" aria-label="Arrêter le métronome">${ic('pause')}</button></div>`;
  setStkH();
}
function click(acc) {
  if (!S.prefs.click) return;
  try {
    MET.ac = MET.ac || new (window.AudioContext || window.webkitAudioContext)();
    const a = MET.ac,
      o = a.createOscillator(),
      g = a.createGain();
    o.frequency.value = acc ? 1500 : 1000;
    g.gain.setValueAtTime(0.0001, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.5, a.currentTime + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.06);
    o.connect(g).connect(a.destination);
    o.start();
    o.stop(a.currentTime + 0.07);
  } catch (e) {}
}
function metLoop(t) {
  if (!MET.on) return;
  const s = cur();
  if (!s) {
    metStop();
    return;
  }
  const iv = 60000 / (s.bpm || 100),
    n = s.sig || 4;
  if (t >= MET.next) {
    MET.beat = (MET.beat + 1) % n;
    MET.next = (MET.next && t - MET.next < iv ? MET.next : t) + iv;
    const d = $$('#met .bt span');
    d.forEach((e, i) => e.classList.toggle('on', i === MET.beat));
    click(MET.beat === 0);
  }
  MET.raf = requestAnimationFrame(metLoop);
}
function metStart() {
  const s = cur();
  if (!s) return;
  if (!s.bpm) {
    s.bpm = 100;
    saveSong(s);
  }
  MET.on = true;
  MET.beat = -1;
  MET.next = 0;
  if (S.prefs.click) {
    try {
      MET.ac = MET.ac || new (window.AudioContext || window.webkitAudioContext)();
      MET.ac.resume();
    } catch (e) {}
  }
  rMet();
  MET.raf = requestAnimationFrame(metLoop);
}
function metStop() {
  MET.on = false;
  cancelAnimationFrame(MET.raf);
  rMet();
}
function tapTempo() {
  const s = cur(),
    now = performance.now();
  MET.taps = MET.taps.filter(x => now - x < 2500);
  MET.taps.push(now);
  if (MET.taps.length >= 2) {
    const ts = MET.taps.slice(-5),
      iv = (ts[ts.length - 1] - ts[0]) / (ts.length - 1);
    s.bpm = clamp(Math.round(60000 / iv), 30, 260);
    saveSong(s);
    rTools();
    rMet();
    rSong();
  } else toast('Continue à taper en rythme');
}

/* export PDF : js/33-pdf.js (pdfModal) */
/* historique des versions (specs 4.1, 1.4) : une seule liste chronologique, la plus récente en haut.
   Les versions de l'appareil et celles gardées en ligne sont fusionnées par contenu (texte du mode Texte,
   sans la couche perso) ; la version identique à l'actuelle n'y figure pas. Chaque ligne : case à cocher
   pour en comparer deux, Comparer avec l'actuelle, Restaurer (copie de l'appareil d'abord). */
const verKey = snap => {
  try {
    const s = normalizeSong(clone(snap));
    return s ? toChordPro(s) : null;
  } catch (e) {
    return null;
  }
};
/* lignes de la liste : { k, at, l (version de l'appareil), o (indice en ligne), by, snap } */
function verRows(s, loc, onl) {
  const curK = verKey(s),
    me = ((CL.user && CL.user.email) || '').toLowerCase(),
    rows = new Map();
  const add = (key, r) => {
    if (!key || key === curK) return;
    const x = rows.get(key);
    if (!x) return rows.set(key, r);
    // même contenu : une seule ligne, à la date la plus ancienne ; la copie de l'appareil est gardée
    x.at = Math.min(x.at, r.at);
    if (!x.l && r.l) Object.assign(x, { k: r.k, l: r.l, snap: r.snap });
    if (x.o == null && r.o != null) x.o = r.o;
    if (!x.by && r.by) x.by = r.by;
  };
  for (const v of loc)
    add(verKey(v.snap), { k: 'l:' + v.vid, at: +v.at || 0, l: v, o: null, by: '', snap: v.snap });
  (onl || []).forEach((v, i) => {
    let snap = null;
    try {
      snap = JSON.parse(v.j);
    } catch (e) {}
    if (snap)
      add(verKey(snap), { k: 'o:' + i, at: v.u, l: null, o: i, by: v.by && v.by !== me ? v.by : '', snap });
  });
  return [...rows.values()].sort((a, b) => b.at - a.at);
}
/* une ligne ; onl : versions en ligne connues (étiquettes « En ligne » / « Cet appareil ») */
function verRow(r, onl) {
  const date = dateLong(r.at),
    tag = !onl
      ? ''
      : !r.l
        ? '<span class="tag ps">En ligne</span>'
        : r.o == null
          ? '<span class="tag ps">Cet appareil</span>'
          : '',
    sub = [
      esc((r.snap && r.snap.title) || ''),
      plural(((r.snap && r.snap.parts) || []).length, 'partie'),
      r.by && 'par ' + esc(r.by)
    ]
      .filter(Boolean)
      .join(' · '),
    rest = r.l ? `data-a="vrest" data-id="${esc(r.l.vid)}"` : `data-a="vrestc" data-i="${r.o}"`;
  return `<div class="mi vrow"><input type="checkbox" class="vck" data-a="vck" data-k="${esc(r.k)}" aria-label="Choisir la version du ${esc(date)}"><span class="vtx">${esc(date)}${tag}<br><span class="sm">${sub}</span></span><button class="btn" data-a="vcmp" data-k="${esc(r.k)}">Comparer avec l’actuelle</button><button class="btn" ${rest}>Restaurer</button></div>`;
}
/* (re)dessine la liste en gardant les cases cochées et la position de défilement */
function verList(s, loading) {
  const box = $('#modal .vlist');
  if (!box) return;
  const card = box.closest('.card'),
    top = card ? card.scrollTop : 0,
    on = new Set($$('#modal .vck:checked').map(x => x.dataset.k)),
    rows = (S.vrows = verRows(s, S.vlist || [], S.vonl));
  box.innerHTML =
    (rows.length
      ? rows.map(r => verRow(r, !!S.vonl)).join('')
      : loading
        ? ''
        : '<p class="sm">Pas encore d’ancienne version.</p>') +
    (loading ? '<p class="sm vload">Chargement des versions en ligne…</p>' : '');
  for (const x of $$('#modal .vck')) x.checked = on.has(x.dataset.k);
  if (card) card.scrollTop = top;
  A.vck();
}
async function versionsModal() {
  const s = cur();
  S.vlist = (await DB.versionsOf(s.id)).sort((a, b) => b.at - a.at);
  S.vonl = null;
  const wait = typeof onlineVersionsOn === 'function' && onlineVersionsOn(s);
  modal(
    `<h2>Historique des versions</h2><p class="sm" style="margin-bottom:8px">Une version est gardée à chaque enregistrement dans l'éditeur (les 30 dernières sur l’appareil${wait ? ', les 20 dernières en ligne' : ''}).</p><div class="vlist"></div><div class="vfoot"><button class="btn w" data-a="vcmp2" disabled>Coche 2 versions pour les comparer (0/2)</button><button class="big w" data-a="mclose">Fermer</button></div>`
  );
  verList(s, wait);
  if (!wait) return;
  // versions gardées en ligne (synchro) : fusionnées dans la liste dès qu'elles arrivent
  const ov = await onlineVersions(s);
  if (!$('#modal .vlist') || cur() !== s) return;
  S.vonl = ov || null;
  verList(s, false);
}
