/* ---------- ARTISTES ---------- */
const akey = a =>
  norm(a)
    .replace(/^(the|les?|la)\s+/, '')
    .replace(/[^a-z0-9]+/g, '');
function artistIndex() {
  const m = new Map();
  for (const s of S.songs.values()) {
    const a = (s.artist || '').trim();
    if (!a) continue;
    const k = akey(a);
    if (!k) continue;
    let e = m.get(k);
    if (!e) {
      e = { k, names: {}, count: 0 };
      m.set(k, e);
    }
    e.count++;
    e.names[a] = (e.names[a] || 0) + 1;
  }
  for (const e of m.values()) e.name = Object.entries(e.names).sort((a, b) => b[1] - a[1])[0][0];
  return m;
}
function updArt(inp, showSug) {
  const w = inp.closest('.artf');
  if (!w) return;
  const v = inp.value.trim(),
    k = akey(v),
    idx = artistIndex(),
    e = k ? idx.get(k) : null;
  let b = '';
  if (v) {
    if (e && e.name === v)
      b = `<span class="abadge ok">${ic('check')}Artiste connu · ${plural(e.count, 'chanson')}</span>`;
    else if (e)
      b = `<span class="abadge ok">${ic('check')}Artiste connu : « ${esc(e.name)} »</span><button class="linkb" data-a="artpick" data-v="${esc(e.name)}">Utiliser cette orthographe</button>`;
    else b = `<span class="abadge new">${ic('plus')}Nouvel artiste</span>`;
  }
  $('.artb', w).innerHTML = b;
  let sg = '';
  if (showSug) {
    const q = norm(v);
    const list = [...idx.values()]
      .filter(x => x.k !== k && (!q || norm(x.name).includes(q) || x.k.startsWith(k)))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'fr'))
      .slice(0, 8);
    sg = list
      .map(
        x =>
          `<button data-a="artpick" data-v="${esc(x.name)}">${esc(x.name)}<small>${x.count}</small></button>`
      )
      .join('');
  }
  $('.arts', w).innerHTML = sg;
}
function ytSearchUrl(title, artist) {
  const q = [title, artist]
    .map(x => String(x || '').trim())
    .filter(Boolean)
    .join(' ');
  return q ? 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q) : '';
}
function updYtHint(inp, hint) {
  const v = inp.value.trim();
  if (!hint) return;
  hint.textContent = !v
    ? 'Le bouton ouvre YouTube avec le titre et l\u2019artiste : copie le lien de la bonne vidéo et colle-le ici.'
    : ytId(v)
      ? 'Vidéo reconnue.'
      : 'Lien non reconnu : colle un lien youtube.com ou youtu.be.';
  hint.style.color = v && !ytId(v) ? 'var(--danger)' : '';
}

/* ---------- RECHERCHE ---------- */
$('#ipb').innerHTML = ic('clip') + 'Coller';
$('#ifb').innerHTML = ic('file') + 'Ouvrir un fichier';
$('#isv').innerHTML = ic('check') + 'Enregistrer la chanson';
$('[data-a=goimp]').innerHTML = ic('plus') + 'Ajouter';
function rSearch() {
  const raw = S.q.trim(),
    q = norm(raw),
    { app } = ugLinks(raw);
  {
    const w = $('#ugw');
    w.href = ugLinks(raw).web;
    w.innerHTML = ic('search') + '<span>UG web</span>';
    const a = $('#uga');
    a.hidden = !isAndroid;
    w.classList.toggle('acc', !isAndroid);
    $('#ugrow').classList.toggle('two', !isAndroid);
    a.innerHTML = ic('ext') + '<span>App UG</span>';
    const qq = $('#ugq');
    qq.hidden = !raw;
    qq.textContent = raw
      ? `« UG web » cherche « ${raw} » sur le site · « App UG » ouvre l\u2019app et copie « ${raw} » pour le coller dans sa recherche.`
      : '';
  }
  aideTourCard(); // visite guidée proposée au premier lancement (js/30-aide.js)
  $$('[data-a=filt]').forEach(b => b.classList.toggle('on', b.dataset.f === S.filter));
  $('#sort').value = S.prefs.sort;
  const all = [...S.songs.values()];
  if (!DB.mem) $('#st').textContent = plural(all.length, 'chanson') + ' sur ' + DEVICE;
  const gOn = grpOn();
  {
    // groupe et perso (specs 4.0, 5.9) : Toutes · Communes · Perso seulement · Groupe seulement · 2 versions,
    // seulement quand le groupe est en jeu
    const sl = $('#slib');
    if (!gOn || !GRP_FILTERS.some(f => f[0] === S.lib)) S.lib = 'all';
    if (!gOn) S.ssel = null;
    sl.hidden = !gOn || S.smode === 'artists';
    if (gOn)
      sl.innerHTML = GRP_FILTERS.map(
        ([k, l]) => `<button data-a="slib" data-l="${k}" class="${S.lib === k ? 'on' : ''}">${l}</button>`
      ).join('');
  }
  $$('#smode button').forEach(b => b.classList.toggle('on', b.dataset.m === S.smode));
  $('#smode').hidden = !all.length;
  $('#q').placeholder = S.smode === 'artists' ? 'Chercher un artiste' : 'Titre, artiste ou paroles';
  $('#schips').hidden = S.smode === 'artists';
  $('#sort').hidden = S.smode === 'artists';
  {
    const ms = all.map(missing),
      cnt = { grid: 0, video: 0, key: 0, src: 0 };
    let any = 0;
    ms.forEach(m => {
      let a = 0;
      for (const k in cnt)
        if (m[k]) {
          cnt[k]++;
          a = 1;
        }
      any += a;
    });
    $('#ftodo').hidden = !any;
    $('#ftodo').textContent = 'À compléter (' + any + ')';
    if (!any && S.filter === 'todo') S.filter = 'all';
    S.todoSub = S.todoSub || 'all';
    const ts = $('#todosub');
    ts.hidden = S.filter !== 'todo' || S.smode === 'artists';
    if (!ts.hidden)
      ts.innerHTML = [
        ['all', 'Tout', any],
        ['grid', 'Grille', cnt.grid],
        ['video', 'Vidéo', cnt.video],
        ['key', 'Tonalité', cnt.key],
        ['src', 'Source', cnt.src]
      ]
        .map(
          ([k, l, n]) =>
            `<button data-a="todosub" data-k="${k}" class="${S.todoSub === k ? 'on' : ''}">${l} (${n})</button>`
        )
        .join('');
  }
  if (S.smode === 'artists' && all.length) {
    const idx = [...artistIndex().values()]
      .filter(e => !q || norm(e.name).includes(q))
      .sort(
        (a, b) =>
          (q ? qRank(q, norm(a.name)) - qRank(q, norm(b.name)) : 0) ||
          a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' })
      );
    const none = all.filter(s => !(s.artist || '').trim()).length;
    const AI = artistIndex(),
      favA = (S.prefs.favArt || []).filter(k => AI.has(k)),
      recA = (S.prefs.recArt || []).filter(k => AI.has(k)).slice(0, 6),
      chip = k => {
        const e = AI.get(k);
        return `<button data-a="artopen" data-k="${esc(k)}"><span>${esc(e.name)}</span><small>${plural(e.count, 'chanson')}</small></button>`;
      };
    $('#recent').innerHTML = q
      ? ''
      : (favA.length
          ? `<p class="sm" style="margin-top:4px">${ic('star', 1)} Artistes favoris</p><div class="recent">${favA.map(chip).join('')}</div>`
          : '') +
        (recA.length
          ? `<p class="sm" style="margin-top:8px">Récemment consultés</p><div class="recent">${recA.map(chip).join('')}</div>`
          : '');
    $('#more').innerHTML = '';
    $('#count').textContent =
      plural(idx.length, 'artiste') + (q ? (idx.length > 1 ? ' trouvés' : ' trouvé') : '');
    $('#res').innerHTML =
      idx
        .map(e => {
          const fv = (S.prefs.favArt || []).includes(e.k);
          return `<li><button class="o" data-a="artopen" data-k="${esc(e.k)}"><span class="t1">${esc(e.name)}</span><span class="a1">${plural(e.count, 'chanson')}${Object.keys(e.names).length > 1 ? ' · ' + Object.keys(e.names).length + ' orthographes' : ''}</span></button><button class="ib afav${fv ? ' on' : ''}" data-a="artfav" data-k="${esc(e.k)}" aria-label="${fv ? 'Retirer des' : 'Ajouter aux'} artistes favoris" aria-pressed="${fv}">${ic('star', fv ? 1 : 0)}</button></li>`;
        })
        .join('') +
        (none && !q
          ? `<li><button class="o" data-a="artopen" data-k=""><span class="t1" style="color:var(--mute)">Sans artiste</span><span class="a1">${plural(none, 'chanson')}</span></button></li>`
          : '') ||
      '<li class="empty" style="display:block;border:0"><p>Aucun artiste ne correspond.</p></li>';
    return;
  }
  const aidx = S.artist !== null ? artistIndex() : null;
  const rec = S.hist
    .map(h => S.songs.get(h.id))
    .filter(Boolean)
    .slice(0, 10);
  $('#recent').innerHTML =
    S.artist !== null
      ? `<div class="afilter"><span>Artiste : <b>${esc(S.artist === '' ? 'sans artiste' : (aidx.get(S.artist) || { name: '?' }).name)}</b></span>${S.artist ? `<button class="ib afav${(S.prefs.favArt || []).includes(S.artist) ? ' on' : ''}" data-a="artfav" data-k="${esc(S.artist)}" aria-label="Artiste favori">${ic('star', (S.prefs.favArt || []).includes(S.artist) ? 1 : 0)}</button>` : ''}<button class="ib" data-a="artclear" aria-label="Voir toutes les chansons">${ic('x')}</button></div>`
      : !q && rec.length
        ? `<p class="sm" style="margin-top:4px">Récemment ouvertes</p><div class="recent">${rec.map(s => `<button data-a="open" data-id="${esc(s.id)}"><span>${esc(s.title)}</span><small>${esc(s.artist || '—')}</small></button>`).join('')}</div>`
        : '';
  if (!all.length) {
    $('#count').textContent = '';
    $('#more').innerHTML = '';
    $('#res').innerHTML =
      `<li class="empty" style="display:block;border:0"><p class="b1">Ton Mélod’Book est vide</p><p>Trouve une chanson sur UG, copie la grille et ajoute-la ici.</p><div class="row" style="justify-content:center;margin-top:14px"><button class="btn acc" data-a="goimp">${ic('plus')}Ajouter une chanson</button><button class="btn" data-a="isample">Essayer avec un exemple</button></div><button class="linkb" style="margin-top:12px" data-a="aide" data-p="premiers-pas">Lire les premiers pas</button></li>`;
    return;
  }
  let rows = [];
  for (const s of all) {
    // une chanson à deux versions n'a qu'une ligne : la version consultée en dernier
    const st = gOn ? grpState(s) : 'p';
    if (st === '2') {
      const t = grpTwinFast(s);
      if (
        (+t.opened || 0) > (+s.opened || 0) ||
        ((+t.opened || 0) === (+s.opened || 0) && scopeOf(s) === 'g')
      )
        continue;
    }
    if (S.lib && S.lib !== 'all' && st !== S.lib) continue;
    if (S.filter === 'fav' && !s.fav) continue;
    if (S.filter === 'todo') {
      const m = missing(s);
      if (S.todoSub === 'all' ? !(m.grid || m.video || m.key || m.src) : !m[S.todoSub || 'grid']) continue;
    }
    if (S.artist !== null && akey(s.artist || '') !== S.artist) continue;
    if (!q) {
      rows.push({ s, hit: '' });
      continue;
    }
    const x = ix(s);
    const rk = qRank(q, x.nt, x.na);
    if (rk < 3 || x.t.includes(q)) rows.push({ s, hit: 't', rk: Math.min(rk, 2) });
    else if (x.l.includes(q)) rows.push({ s, hit: 'p', rk: 3 });
  }
  const cmp = (a, b) => String(a || '').localeCompare(String(b || ''), 'fr', { sensitivity: 'base' });
  const so = S.prefs.sort;
  rows.sort((a, b) =>
    q
      ? a.rk - b.rk ||
        (so === 'artist'
          ? cmp(a.s.artist, b.s.artist) || cmp(a.s.title, b.s.title)
          : cmp(a.s.title, b.s.title))
      : so === 'title'
        ? cmp(a.s.title, b.s.title)
        : so === 'artist'
          ? cmp(a.s.artist, b.s.artist) || cmp(a.s.title, b.s.title)
          : so === 'opened'
            ? (b.s.opened || 0) - (a.s.opened || 0)
            : (b.s.updated || 0) - (a.s.updated || 0)
  );
  $('#count').textContent =
    plural(rows.length, 'chanson') + (q ? (rows.length > 1 ? ' trouvées' : ' trouvée') : '');
  const vis = rows.slice(0, S.limit),
    sel = inGroup() ? S.ssel : null;
  {
    // sélection multiple pour envoyer au groupe (specs 4.0, 5.3)
    let b = $('#sselb');
    if (!b) {
      b = document.createElement('button');
      b.id = 'sselb';
      b.className = 'btn sselb';
      b.dataset.a = 'ssel';
      $('#count').after(b);
    }
    b.hidden = !inGroup();
    b.textContent = sel ? 'Annuler' : 'Sélectionner';
  }
  $('#res').innerHTML = vis.length
    ? vis
        .map(
          ({ s, hit }) =>
            `<li${sel ? ` class="sel${grpSendable(s) ? (sel.has(s.id) ? ' on' : '') : ' off'}"` : ''}><button class="o" data-a="${sel ? 'sseltog' : 'open'}" data-id="${esc(s.id)}"${sel ? ` role="checkbox" aria-checked="${sel.has(s.id)}"${grpSendable(s) ? '' : ' aria-disabled="true"'}` : ''}>${sel ? `<span class="gsck">${sel.has(s.id) ? ic('check') : ''}</span>` : ''}<span class="txt"><span class="t1">${esc(s.title || 'Sans titre')}${hit === 'p' ? '<span class="tag">dans les paroles</span>' : ''}${isEmptySong(s) ? '<span class="tag">grille à compléter</span>' : ''}${grpTag(s, { on: gOn })}${CL.cfl.has(libOf(s) + s.id) ? '<span class="tag cf">à fusionner</span>' : ''}</span><span class="a1">${esc(s.artist || 'Artiste inconnu')}${s.shift ? ' · transposée' : ''}</span></span>${badgesHTML(s)}</button>${sel ? '' : `<button class="ib ${s.fav ? 'on' : ''}" data-a="favrow" data-id="${esc(s.id)}" aria-label="${s.fav ? 'Retirer des favoris' : 'Ajouter aux favoris'}">${ic('star', s.fav)}</button>`}</li>`
        )
        .join('')
    : `<li class="empty" style="display:block;border:0"><p>${S.filter === 'fav' && !q ? 'Aucun favori pour l’instant : touche l’étoile d’une chanson.' : 'Rien dans ton Mélod’Book. Cherche-la sur UG avec le bouton jaune.'}</p></li>`;
  $('#more').innerHTML =
    (rows.length > S.limit
      ? `<button class="btn w" style="margin-top:12px" data-a="morerows">Afficher plus (${rows.length - S.limit})</button>`
      : '') + (sel ? selBar(sel.size, 'ssend', 'ssel') : '');
}
