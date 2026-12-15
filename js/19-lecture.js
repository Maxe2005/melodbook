/* ---------- lecture sur grand écran : deux volets, colonnes, colonne d'outils, mode scène ---------- */
/* Sur ordinateur, la page chanson a trois zones : à gauche la liste (#pane), au centre la chanson,
   à droite une colonne fixe (#rail) avec le plan des parties, la navigation de liste et les outils. */
const railMode = () => layout() === 'pc' && S.view === 'song' && !!cur() && !S.stage;
function railSync() {
  const on = railMode(),
    pane = on && S.prefs.pane !== false,
    b = document.body;
  b.classList.toggle('rl', on);
  b.classList.toggle('pn', pane);
  $('#rail').hidden = !on;
  $('#pane').hidden = !pane;
  if (on) rRail();
  else $('#rail').innerHTML = '';
  if (pane) rPane();
  else {
    $('#pane').innerHTML = '';
    delete $('#pane').dataset.built;
  }
  updCols();
  return on;
}
function rRail() {
  const s = cur(),
    lc = listCtxOk();
  const plan =
    s.parts.length > 1
      ? `<div class="rhd"><p class="msec">Plan</p><button class="ib" data-a="foldall" title="Tout replier ou déplier" aria-label="Tout replier ou déplier">${ic(s.parts.some(p => !FOLD.has(p.id)) ? 'up' : 'down')}</button></div><div class="rplan">${s.parts
          .map(
            (p, pi) =>
              `<button data-a="goto" data-pi="${pi}" style="--pc:${pcol(p)}"><span>${p.mod && pi > 0 ? '↗ ' : ''}${esc(p.name)}</span>${p.rep > 1 ? '<small>×' + p.rep + '</small>' : ''}</button>`
          )
          .join('')}</div>`
      : '';
  $('#rail').innerHTML =
    `${S.prefs.pane === false ? `<button class="btn w" data-a="panetog">${ic('panel')}Afficher la liste</button>` : ''}${plan}${lc ? `<div class="rlist">${listNav()}</div>` : ''}<p class="msec">Outils</p><div class="rtools">${toolsHTML(s)}</div>${colsOn() ? `<div class="row rpg"><button class="btn" data-a="pgprev" aria-label="Page précédente">${ic('back')}</button><span class="sm" id="c2pg"></span><button class="btn" data-a="pgnext" aria-label="Page suivante">${ic('right')}</button></div>` : ''}<div class="row rmore"><button class="btn" data-a="colstog" title="${colsOn() ? 'Lire sur 1 colonne' : 'Lire sur 2 colonnes'}">${ic('cols')}${colsOn() ? '1 col.' : '2 col.'}</button><button class="btn" data-a="stage">${ic('stage')}Scène</button></div>`;
  updateMapActive();
}
/* volet de gauche : la liste en cours, sinon toutes les chansons avec un champ de recherche */
function rPane() {
  const p = $('#pane'),
    lc = listCtxOk();
  if (!p.dataset.built) {
    p.dataset.built = 1;
    p.innerHTML = `<div class="phd"><div class="srch"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS.search}"/></svg><input type="search" id="pq" placeholder="Filtrer" autocomplete="off" aria-label="Filtrer les chansons"></div><button class="ib" data-a="panetog" title="Masquer la liste" aria-label="Masquer la liste">${ic('panel')}</button></div><p class="sm" id="ptl"></p><ul class="pres" id="pres"></ul>`;
    $('#pq').addEventListener('input', () => rPane());
  }
  let rows;
  if (lc) {
    $('#ptl').textContent = 'Liste « ' + lc.l.name + ' »';
    rows = (lc.l.songIds || [])
      .map((id, i) => [S.songs.get(id), i])
      .filter(([s]) => s)
      .map(
        ([s, i]) =>
          `<li><button class="o${i === lc.c.idx ? ' on' : ''}" data-a="lgo" data-i="${i}"><span class="n">${i + 1}</span><span><span class="t1">${esc(s.title || 'Sans titre')}</span><span class="a1">${esc(s.artist || '')}</span></span></button></li>`
      );
  } else {
    const q = norm($('#pq').value.trim());
    const all = [...S.songs.values()]
      .filter(s => {
        if (!q) return true;
        const x = ix(s);
        return x.t.includes(q);
      })
      .sort((a, b) =>
        String(a.title || '').localeCompare(String(b.title || ''), 'fr', { sensitivity: 'base' })
      );
    $('#ptl').textContent = plural(all.length, 'chanson');
    rows = all
      .slice(0, 400)
      .map(
        s =>
          `<li><button class="o${s.id === S.cur ? ' on' : ''}" data-a="open" data-id="${esc(s.id)}"><span><span class="t1">${esc(s.title || 'Sans titre')}</span><span class="a1">${esc(s.artist || '')}</span></span></button></li>`
      );
  }
  $('.srch', p).hidden = !!lc;
  $('#pres').innerHTML = rows.join('');
  const on = $('#pres .on');
  if (on) on.scrollIntoView({ block: 'nearest' });
}

/* colonnes : Auto (2 colonnes sur grand écran en paysage, s'il y a la place), 1 ou 2 colonnes */
const colsOn = () => {
  const c = S.prefs.cols || 'auto';
  if (c === '2') return true;
  if (c === '1') return false;
  const sb = $('#songc .sb');
  return wide() && innerWidth > innerHeight && !!sb && sb.parentElement.clientWidth >= 720;
};
/* En 2 colonnes, la chanson est mise en pages : chaque page fait la hauteur de l'écran,
   les colonnes suivantes se rangent à droite et l'on tourne la page horizontalement. */
const C2GAP = 40;
function updCols() {
  const sb = $('#songc .sb');
  if (!sb) return;
  const on = colsOn();
  sb.classList.toggle('c2', on);
  if (!on) {
    sb.style.height = '';
    return;
  }
  const top = sb.getBoundingClientRect().top + scrollY;
  sb.style.height = Math.max(260, innerHeight - top - 14) + 'px';
  if (!sb.dataset.c2) {
    sb.dataset.c2 = 1;
    sb.addEventListener('scroll', updateMapActive, { passive: true });
    sb.addEventListener(
      'wheel',
      e => {
        if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || !sb.classList.contains('c2')) return;
        e.preventDefault();
        sb.scrollLeft += e.deltaY;
      },
      { passive: false }
    );
  }
  c2Pager();
}
const c2El = () => $('#songc .sb.c2');
const c2Step = sb => sb.clientWidth + C2GAP;
function c2Pager() {
  const sb = c2El(),
    el = $('#c2pg');
  if (!el) return;
  if (!sb) {
    el.textContent = '';
    return;
  }
  const st = c2Step(sb),
    n = Math.max(1, Math.round((sb.scrollWidth + C2GAP) / st)),
    i = Math.min(n, Math.round(sb.scrollLeft / st) + 1);
  el.textContent = `Page ${i} sur ${n}`;
}
/* tourne une page en 2 colonnes ; renvoie false au bord (début ou fin) */
function c2Turn(dir) {
  const sb = c2El();
  if (!sb) return null;
  const st = c2Step(sb),
    max = sb.scrollWidth - sb.clientWidth - 2;
  if ((dir > 0 && sb.scrollLeft >= max) || (dir < 0 && sb.scrollLeft <= 0)) return false;
  sb.scrollTo({ left: Math.round(sb.scrollLeft / st + dir) * st, behavior: 'smooth' });
  setTimeout(c2Pager, 400);
  return true;
}
function c2Goto(el) {
  const sb = c2El();
  if (!sb || !sb.contains(el)) return false;
  const st = c2Step(sb),
    x = el.getBoundingClientRect().left - sb.getBoundingClientRect().left + sb.scrollLeft;
  sb.scrollTo({ left: Math.floor((x + 5) / st) * st, behavior: 'smooth' });
  setTimeout(c2Pager, 400);
  return true;
}
addEventListener('resize', () => {
  if (S.view !== 'song') return;
  railSync();
  updCols();
});

/* mode scène : plein écran, sans menus ; pédale Bluetooth ou clavier pour tourner les pages */
function stageOn(on) {
  S.stage = on;
  document.body.classList.toggle('stage', on);
  if (on) {
    S.tools = false;
    try {
      document.documentElement.requestFullscreen &&
        document.documentElement.requestFullscreen().catch(() => {});
    } catch (e) {}
  } else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  $('#stagebar').hidden = !on;
  rSong();
  rTools();
  if (on) toast('Mode scène : pédale, flèches ou toucher les bords pour tourner les pages');
}
function pageTurn(dir) {
  const c2 = c2Turn(dir);
  if (c2) return;
  const h = innerHeight * 0.85,
    atEnd = c2 === false ? dir > 0 : innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
  if (dir > 0 && atEnd) {
    const lc = listCtxOk();
    const ids = lc ? lc.l.songIds : [];
    if (lc) {
      for (let i = lc.c.idx + 1; i < ids.length; i++)
        if (S.songs.has(ids[i])) {
          A.lgo({ dataset: { i } });
          toast(S.songs.get(ids[i]).title);
          return;
        }
    }
    toast('Fin de la chanson');
    return;
  }
  if (dir < 0 && (c2 === false || scrollY <= 0)) return;
  window.scrollBy({ top: dir * h, behavior: 'smooth' });
}
Object.assign(A, {
  panetog: () => {
    S.prefs.pane = S.prefs.pane === false;
    savePrefs();
    rTools();
    updCols();
  },
  colstog: () => {
    S.prefs.cols = colsOn() ? '1' : '2';
    savePrefs();
    updCols();
    rTools();
  },
  stage: () => {
    closeModal();
    stageOn(true);
  },
  stageoff: () => stageOn(false),
  pgprev: () => pageTurn(-1),
  pgnext: () => pageTurn(1)
});
/* hors scène, en 2 colonnes : Page suivante / précédente et flèches gauche / droite tournent les pages */
document.addEventListener('keydown', e => {
  if (S.stage || S.view !== 'song' || !c2El() || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!$('#modal').hidden || editable(e.target)) return;
  const n = ['PageDown', 'ArrowRight'].includes(e.key),
    p = ['PageUp', 'ArrowLeft'].includes(e.key);
  if (!n && !p) return;
  e.preventDefault();
  pageTurn(n ? 1 : -1);
});
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && S.stage) stageOn(false);
});
const PEDAL_NEXT = ['PageDown', 'ArrowDown', 'ArrowRight', ' ', 'Enter'],
  PEDAL_PREV = ['PageUp', 'ArrowUp', 'ArrowLeft'];
document.addEventListener(
  'keydown',
  e => {
    if (!S.stage || S.view !== 'song' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!$('#modal').hidden) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      stageOn(false);
      return;
    }
    const n = PEDAL_NEXT.includes(e.key) && !(e.key === ' ' && e.shiftKey),
      p = PEDAL_PREV.includes(e.key) || (e.key === ' ' && e.shiftKey);
    if (!n && !p) return;
    e.preventDefault();
    e.stopPropagation();
    pageTurn(n ? 1 : -1);
  },
  true
);
/* en scène, toucher le tiers gauche recule, le reste avance (les accords ne s'ouvrent pas) */
document.addEventListener(
  'click',
  e => {
    if (!S.stage || S.view !== 'song' || e.target.closest('#stagebar,#modal,a,iframe,#vid')) return;
    e.preventDefault();
    e.stopPropagation();
    pageTurn(e.clientX < innerWidth / 3 ? -1 : 1);
  },
  true
);
