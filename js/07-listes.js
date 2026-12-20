/* ---------- LISTES ---------- */
const listsSorted = () =>
  [...S.lists.values()].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'fr'));
function rLists() {
  const q = norm(S.lq.trim());
  const ls = listsSorted().filter(l => !q || norm(l.name).includes(q));
  const v = $('#v-lists');
  if (!v.dataset.built) {
    v.dataset.built = 1;
    v.innerHTML = `<div class="top"><h1>Mes listes</h1></div>
  <div class="sbq"><div class="srch"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS.search}"/></svg><input type="search" id="lq" placeholder="Chercher une liste" autocomplete="off" aria-label="Chercher une liste"></div></div>
  <div class="row" style="margin-top:10px"><input type="text" id="nl" placeholder="Nouvelle liste, ex. Feu de camp" style="flex:1;min-width:160px"><button class="btn acc" data-a="newlist">${ic('plus')}Créer</button><button class="btn" data-a="newlist" data-g="1" id="nlg" hidden>${ic('plus')}Pour ${esc(GROUP.name)}</button></div>
  <div class="cntrow"><p class="sm" id="lcount"></p><button class="btn sselb" id="lselb" data-a="lsel" hidden></button></div><ul class="ll" id="lres"></ul>`;
    $('#lq').addEventListener('input', e => {
      S.lq = e.target.value;
      rLists();
    });
  }
  $('#nlg').hidden = !inGroup();
  // sélection multiple des listes perso pour les envoyer au groupe (specs 4.0, 5.3)
  const canSel = inGroup() && [...S.lists.values()].some(l => !isGrp(l));
  if (!canSel) S.lsel = null;
  const sel = S.lsel;
  {
    const b = $('#lselb');
    b.hidden = !canSel;
    b.textContent = sel ? 'Annuler' : 'Sélectionner';
  }
  $('#lcount').textContent = S.lists.size
    ? q
      ? plural(ls.length, 'liste') + ' sur ' + S.lists.size
      : plural(S.lists.size, 'liste')
    : '';
  $('#lres').innerHTML =
    ls
      .map(l => {
        const n = (l.songIds || []).filter(id => S.songs.has(id)).length;
        if (sel) {
          const ok = !isGrp(l);
          return `<li class="lrow sel${ok ? (sel.has(l.id) ? ' on' : '') : ' off'}"><button class="o" data-a="lseltog" data-id="${esc(l.id)}" role="checkbox" aria-checked="${sel.has(l.id)}"${ok ? '' : ' aria-disabled="true"'}><span class="gsck">${sel.has(l.id) ? ic('check') : ''}</span><span><span class="t1">${esc(l.name)}${grpTag(l)}</span><span class="a1">${plural(n, 'chanson')}</span></span></button></li>`;
        }
        return `<li class="lrow"><button class="o" data-a="openlist" data-id="${esc(l.id)}"><span style="color:var(--ch)">${ic('list')}</span><span><span class="t1">${esc(l.name)}${grpTag(l)}</span><span class="a1">${plural(n, 'chanson')}</span></span></button><span style="color:var(--mute)">${ic('right')}</span></li>`;
      })
      .join('') +
    (!S.lists.size
      ? '<li class="empty" style="display:block;border:0"><p class="b1">Aucune liste</p><p>Crée une liste pour une répète, un concert ou un feu de camp.</p></li>'
      : !ls.length
        ? '<li class="empty" style="display:block;border:0"><p>Aucune liste ne correspond.</p></li>'
        : '') +
    (sel ? `<li class="selli">${selBar(sel.size, 'lsend', 'lsel')}</li>` : '');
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
    has = ids.some(id => S.songs.has(id)),
    gOn = grpOn();
  $('#v-list').innerHTML =
    `<div class="row" style="justify-content:space-between;margin-bottom:8px"><button class="btn back" style="margin:0" data-a="lhome">${ic('back')}Listes</button><button class="ib" data-a="lopts" aria-label="Options de la liste">${ic('dots')}</button></div><h1>${esc(l.name)}${grpTag(l)}</h1>
  <div class="row" style="margin:14px 0 6px">${has ? `<button class="btn acc" data-a="lplay">${ic('play', 1)}Jouer la liste</button>` : ''}<button class="btn" data-a="laddsongs">${ic('plus')}Ajouter des chansons</button></div>
  <ul class="ll">${ids
    .map((id, i) => {
      const s = S.songs.get(id);
      if (!s) return '';
      return `<li class="lrow" data-i="${i}"><span class="lgrip" aria-hidden="true" title="Glisser pour changer l’ordre">${ic('grip')}</span><button class="o" data-a="lopen" data-i="${i}"><span class="n">${i + 1}</span><span><span class="t1">${esc(s.title)}${gOn ? grpTag(s, { on: gOn }) : ''}</span><span class="a1">${esc(s.artist || '')}</span></span></button><button class="ib" data-a="lsmenu" data-i="${i}" aria-label="Options de la chanson">${ic('dots')}</button></li>`;
    })
    .join('')}</ul>
  ${has ? '' : '<div class="empty"><p>Liste vide. Touche « Ajouter » pour y mettre des chansons.</p></div>'}`;
}
function addSongsModal() {
  const l = S.lists.get(S.curList);
  if (!l) return;
  // le champ ne défile pas : collé en haut ou en bas de la fenêtre, seule la liste défile (specs 4.3, 3.3 et 6)
  const bot = sbOn(),
    mqH = '<input type="search" id="mq" placeholder="Chercher une chanson" autocomplete="off" aria-label="Chercher une chanson">';
  modal(
    `<h2>Ajouter à « ${esc(l.name)} »</h2>${bot ? '' : mqH}<div id="mres" class="mres"></div>${bot ? mqH : ''}<button class="big w acc" style="margin-top:12px" data-a="mclose">Terminé</button>`
  );
  $('#modal .card').classList.add('colcard');
  const draw = () => {
    const q = norm($('#mq').value.trim());
    // une seule ligne par chanson : la version du côté de la liste (groupe ou perso)
    const arr = [...S.songs.values()]
        .filter(s => grpSideId(s, l) === s.id && (!q || ix(s).t.includes(q)))
        .sort((a, b) => String(a.title).localeCompare(String(b.title), 'fr'))
        .slice(0, 80),
      gOn = grpOn();
    $('#mres').innerHTML =
      arr
        .map(s => {
          const on = l.songIds.includes(s.id);
          return `<button class="mi ${on ? 'on' : ''}" data-a="msong" data-id="${esc(s.id)}">${on ? ic('check') : ic('plus')}<span><span class="t1">${esc(s.title)}${grpTag(s, { on: gOn })}</span><span class="a1">${esc(s.artist || '')}</span></span></button>`;
        })
        .join('') || '<p class="sm">Aucune chanson.</p>';
  };
  $('#mq').addEventListener('input', draw);
  draw();
  S.mdraw = draw;
}
function addtoModal(id = S.cur) {
  const s = S.songs.get(id);
  if (!s) return;
  S.addId = s.id;
  if (!S.lists.size) {
    modal(
      `<h2>Ajouter à une liste</h2><p class="mq">Tu n’as pas encore de liste. Crée-en une depuis l’onglet Listes, puis reviens ici.</p><div class="g2"><button class="big" data-a="mclose">Fermer</button><button class="big acc" data-a="golists">${ic('list')}Aller aux listes</button></div>`
    );
    S.mdraw = null;
    return;
  }
  // barre de recherche en bas (téléphone, specs 4.2 10.4) : le champ passe sous la liste, près du pouce
  const mq = S.lists.size > 6,
    bot = sbOn(),
    mqH = mq ? `<input type="search" id="mq" placeholder="Chercher une liste" autocomplete="off" style="margin-${bot ? 'top' : 'bottom'}:6px">` : '';
  modal(`<h2>Ajouter à une liste</h2><div id="mhas"></div>${bot ? '' : mqH}<div id="mres" class="mres"></div>${bot ? mqH : ''}
  <button class="big w" style="margin-top:12px" data-a="mclose">Terminé</button>`);
  $('#modal .card').classList.add('colcard');
  const draw = () => {
    const q = norm(($('#mq') || {}).value || ''),
      inL = l => (l.songIds || []).includes(grpSideId(s, l)),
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
function newList(name, grp) {
  const id = 'l' + gid(),
    l = { id, name: name.slice(0, 60), songIds: [], created: Date.now(), updated: Date.now() };
  if (grp) l.grp = GROUP.id;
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
