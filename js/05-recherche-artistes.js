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
  /* champ vide : pas de texte d'aide (spec 4.3 § 7, T9) */
  hint.hidden = !v;
  hint.textContent = !v
    ? ''
    : ytId(v)
      ? 'Vidéo reconnue.'
      : 'Lien non reconnu : colle un lien youtube.com ou youtu.be.';
  hint.style.color = v && !ytId(v) ? 'var(--danger)' : '';
}

/* ---------- RECHERCHE (specs 4.1, section 5) ----------
   En-tête avec le bouton +, Chansons | Artistes, puis le composant songPicker (js/31-filtres.js) : champ et
   bouton Filtres, Récemment ouvertes, panneau de filtres, nombre de résultats, liste, carte UG en fin de liste. */
$('#ipb').innerHTML = ic('clip') + 'Coller';
$('#ifb').innerHTML = ic('file') + 'Ouvrir un fichier';
$('#isv').innerHTML = ic('check') + 'Enregistrer la chanson';
$('#addb').innerHTML = ic('plus');
$('#shmore').innerHTML = ic('dots');
let SP = null;
/* carte « Chercher sur UG » (specs 5.5, § 4.2) : toujours en fin de liste dès qu'une recherche est tapée */
function ugCardHTML(raw) {
  if (!raw) return '';
  const { web } = ugLinks(raw);
  return `<div class="ugcard"><p>Pas ce que tu cherches ? Chercher « ${esc(raw)} » sur Ultimate Guitar</p><div class="row">${isAndroid ? `<a class="btn acc" href="#" data-ugapp="1">${ic('ext')}Ouvrir l’app Ultimate Guitar</a>` : ''}<a class="btn${isAndroid ? '' : ' acc'}" href="${esc(web)}" target="_blank" rel="noopener">${ic('search')}Chercher sur le site</a></div>${isAndroid ? '<p class="sm">« Ouvrir l’app Ultimate Guitar » ouvre l’app et copie ta recherche pour la coller dans la sienne.</p>' : ''}<p class="ugmore">Ou sur un autre site :</p><div class="row"><a class="btn" href="${esc(chordieLink(raw))}" target="_blank" rel="noopener">${ic('search')}Chordie</a><a class="btn" href="#" data-bac="1">${ic('ext')}La Boîte à chansons</a></div><p class="sm">Sur La Boîte à chansons, ta recherche est copiée : colle-la dans le champ du site.</p></div>`;
}
function searchPicker() {
  if (SP) return SP;
  SP = songPicker({
    key: 'search',
    root: $('#spk'),
    mode: 'open',
    inputId: 'q',
    q: S.q,
    label: 'Rechercher dans ton Mélod’Book',
    state: {
      get sf() {
        return sfSearch();
      },
      set sf(v) {
        S.prefs.sf = v;
      },
      get open() {
        return !!S.prefs.sfOpen;
      },
      set open(v) {
        S.prefs.sfOpen = !!v;
      }
    },
    save: savePrefs,
    onQ: q => (S.q = q),
    space: true, // sélecteur d'espace (js/31-filtres.js)
    // tri et idées de chansons à jouer (js/42-jeu.js)
    sortBtn: true,
    sort: () => plSortOf(),
    actions: P => plActions(P),
    tags: s => (n => (n ? `<span class="a1 plnote">${esc(n)}</span>` : ''))(plNote(s)),
    keep: s => {
      return spaceKeep(s) && (S.artist === null || akey(s.artist || '') === S.artist);
    },
    extra: () => (S.artist !== null ? 1 : 0),
    pills: () => {
      if (S.artist === null) return '';
      const e = S.artist ? artistIndex().get(S.artist) : null,
        n = S.artist === '' ? 'Sans artiste' : 'Artiste : ' + (e ? e.name : '?'),
        fv = (S.prefs.favArt || []).includes(S.artist);
      return `<button class="pill" data-a="artclear" aria-label="Retirer le filtre artiste">${esc(n)}${ic('x')}</button>${S.artist ? `<button class="ib afav pfav${fv ? ' on' : ''}" data-a="artfav" data-k="${esc(S.artist)}" aria-label="${fv ? 'Retirer des' : 'Ajouter aux'} artistes favoris" aria-pressed="${fv}">${ic('star', fv ? 1 : 0)}</button>` : ''}`;
    },
    onClear: () => (S.artist = null),
    head: P => {
      if (S.artist !== null) return '';
      if (P.q.trim()) return '';
      const rec = S.hist
        .map(h => S.songs.get(h.id))
        .filter(Boolean)
        .slice(0, 10);
      return rec.length
        ? `<p class="sm" style="margin-top:8px">Récemment ouvertes</p><div class="recent">${rec.map(s => `<button data-a="open" data-id="${esc(s.id)}"><span>${esc(lgTitle(s))}</span><small>${esc(lgArtist(s) || '—')}</small></button>`).join('')}</div>`
        : '';
    },
    tail: P => ugCardHTML(P.q.trim()),
    empty: () =>
      S.songs.size
        ? ''
        : `<li class="empty" style="display:block;border:0"><p class="b1">Ton Mélod’Book est vide</p><p>Trouve une chanson sur Ultimate Guitar, copie la grille et ajoute-la ici.</p><div class="row" style="justify-content:center;margin-top:14px"><button class="btn acc" data-a="addmenu">${ic('plus')}Ajouter une chanson</button><button class="btn" data-a="isample">Essayer avec un exemple</button></div><button class="linkb" style="margin-top:12px" data-a="aide" data-p="premiers-pas">Lire les premiers pas</button></li>`
  });
  return SP;
}
function rSearch() {
  aideTourCard(); // visite guidée proposée au premier lancement (js/30-aide.js)
  stoSearchHead(); // icône nuage (en ligne seulement) et carte de la première connexion (js/32-stockage.js)
  $$('#smode button').forEach(b => b.classList.toggle('on', b.dataset.m === S.smode));
  $('#smode').hidden = !S.songs.size;
  if (S.smode === 'artists' && S.songs.size) return rArtists();
  const P = searchPicker();
  P.q = S.q;
  P.render();
  const inp = $('#q');
  if (inp && inp.value !== S.q) inp.value = S.q;
}
/* rangées « Récemment » : la molette défile horizontalement (ordinateur) ; la rangée reste au clavier (Tab) */
document.addEventListener(
  'wheel',
  e => {
    const r = e.target.closest && e.target.closest('.recent');
    if (!r || r.scrollWidth <= r.clientWidth || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    e.preventDefault();
    r.scrollLeft += e.deltaY;
  },
  { passive: false }
);
/* mode Artistes : même découpage en mots sur le nom de l'artiste */
/* filtre « artistes favoris seulement » : gardé pendant la session */
let artFavOnly = false;
function rArtists() {
  const r = $('#spk');
  if (!r.querySelector(':scope > .spk[data-pk="artists"]')) {
    sbUndock();
    r.innerHTML = `<div class="spk" data-pk="artists"><div class="spbar"><div class="spmode"></div><div class="sprow"><div class="srch">${ic('search')}<input type="search" id="q" placeholder="Chercher un artiste" autocomplete="off" aria-label="Chercher un artiste"></div><button class="btn spfb fav" data-a="artfavonly" title="Artistes favoris seulement" aria-label="Artistes favoris seulement"></button></div></div><div class="sphead"></div><p class="sm spcount"></p><ul class="res spres"></ul></div>`;
  }
  const inp = $('#q', r);
  if (inp.value !== S.q) inp.value = S.q;
  const raw = S.q.trim(),
    Q = raw ? srParse(raw) : null,
    AI = artistIndex(),
    favSet = new Set(S.prefs.favArt || []),
    fo = artFavOnly,
    fb = $('.spfb.fav', r);
  fb.innerHTML = ic('star', fo ? 1 : 0);
  fb.setAttribute('aria-pressed', fo);
  fb.classList.toggle('on', fo);
  const idx = [...AI.values()]
      .filter(e => !fo || favSet.has(e.k))
      .map(e => ({ e, k: Q ? rankFields(Q, srWords(e.name), '', '') : { r: 0, sub: 0 } }))
      .filter(x => !Q || x.k.r)
      .sort(
        (a, b) =>
          a.k.r - b.k.r ||
          a.k.sub - b.k.sub ||
          a.e.name.localeCompare(b.e.name, 'fr', { sensitivity: 'base' })
      )
      .map(x => x.e);
  const none = [...S.songs.values()].filter(s => !(s.artist || '').trim()).length;
  const recA = (S.prefs.recArt || []).filter(k => AI.has(k)).slice(0, 6),
    chip = k => {
      const e = AI.get(k);
      return `<button data-a="artopen" data-k="${esc(k)}"><span>${esc(e.name)}</span><small>${plural(e.count, 'chanson')}</small></button>`;
    };
  $('.sphead', r).innerHTML = Q || fo
    ? ''
    : (recA.length
        ? `<p class="sm" style="margin-top:8px">Récemment consultés</p><div class="recent">${recA.map(chip).join('')}</div>`
        : '');
  sbMeasure();
  $('.spcount', r).textContent =
    (fo ? `${idx.length} ${idx.length > 1 ? 'artistes favoris' : 'artiste favori'}` : plural(idx.length, 'artiste')) + (Q ? (idx.length > 1 ? ' trouvés' : ' trouvé') : '');
  $('.spres', r).innerHTML =
    idx
      .map(e => {
        const fv = (S.prefs.favArt || []).includes(e.k);
        return `<li><button class="o" data-a="artopen" data-k="${esc(e.k)}"><span class="t1">${esc(e.name)}</span><span class="a1">${plural(e.count, 'chanson')}${Object.keys(e.names).length > 1 ? ' · ' + Object.keys(e.names).length + ' orthographes' : ''}</span></button><button class="ib afav${fv ? ' on' : ''}" data-a="artfav" data-k="${esc(e.k)}" aria-label="${fv ? 'Retirer des' : 'Ajouter aux'} artistes favoris" aria-pressed="${fv}">${ic('star', fv ? 1 : 0)}</button></li>`;
      })
      .join('') +
      (none && !Q && !fo
        ? `<li><button class="o" data-a="artopen" data-k=""><span class="t1" style="color:var(--mute)">Sans artiste</span><span class="a1">${plural(none, 'chanson')}</span></button></li>`
        : '') || (fo && !favSet.size
        ? '<li class="empty" style="display:block;border:0"><p>Aucun artiste favori pour l’instant. Ouvre la page d’un artiste et touche l’étoile pour l’ajouter.</p></li>'
        : '<li class="empty" style="display:block;border:0"><p>Aucun artiste ne correspond.</p></li>');
}
