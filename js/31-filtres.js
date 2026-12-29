/* ---------- recherche par mots, filtres et composant songPicker (specs 4.1, section 5) ----------
   - searchRank(q, s, inF) : palier de pertinence d'une chanson (1 à 6, 0 = aucune correspondance), partagé
     avec l'aide et la fenêtre Envoyer ; rankFields fait le même travail sur des champs quelconques.
   - Filtres à trois états (indifférent, avec, sans), Bibliothèque (avec un groupe) et « Chercher dans » :
     un objet sf (S.prefs.sf pour l'onglet Recherche).
   - songPicker(opts) : champ de recherche, panneau de filtres, moteur, lignes avec pastilles et étiquettes,
     « Afficher plus ». Mode 'open' (ouvrir la chanson) ou 'check' (cases à cocher). */

ICONS.filter = 'M3 5h18l-7 8v6l-4 2v-8z';

/* ---------- moteur ---------- */
const SR_SPLIT = /[^a-z0-9]+/;
/* texte normalisé réduit à ses mots, séparés par une espace : un mot cherché (sans espace) est « contenu
   dans un mot du champ » exactement quand il est contenu dans ce texte */
const srWords = t => norm(t).split(SR_SPLIT).filter(Boolean).join(' ');
let srLast = null;
/* recherche découpée en mots ; les mots d'une seule lettre sont ignorés, sauf s'ils sont seuls */
function srParse(q) {
  if (q && typeof q === 'object') return q;
  q = String(q || '');
  if (srLast && srLast.raw === q) return srLast;
  const all = norm(q).split(SR_SPLIT).filter(Boolean);
  let w = all.filter(x => x.length > 1);
  if (!w.length) w = all.slice(0, 1);
  w = [...new Set(w)];
  srLast = { raw: q, ph: all.join(' '), w, long: w.some(x => x.length >= 3) };
  return srLast;
}
/* mots du titre, de l'artiste et des paroles, ajoutés à l'index ix(s) (invalidé à l'enregistrement) */
function srIx(s, M) {
  const x = ix(s, M);
  if (x.wt === undefined) {
    x.wt = srWords(s.title);
    x.wa = srWords(s.artist);
    x.wl = x.l.split(SR_SPLIT).filter(Boolean).join(' ');
  }
  return x;
}
const SR_ALL = { t: 1, a: 1, l: 1 };
/* ordre alphabétique français, sans tenir compte des accents ni des majuscules (un seul Intl.Collator : rapide) */
const SR_COLL = new Intl.Collator('fr', { sensitivity: 'base' }).compare;
/* ordre et proximité des mots dans un texte : 0 si dans l'ordre et collés, plus grand sinon */
function srNear(Q, str) {
  let last = -1,
    first = -1,
    ord = 0;
  for (const w of Q.w) {
    const p = str.indexOf(w);
    if (p < 0) continue;
    if (first < 0) first = p;
    if (p < last) ord = 1;
    last = Math.max(last, p);
  }
  return first < 0 ? 1e6 : ord * 1e5 + (last - first);
}
/* T, A, L : titre, artiste, paroles déjà réduits à leurs mots ('' = champ exclu).
   Renvoie {r, sub, p} : palier (0 = rien), sous-ordre dans le palier, trouvé dans les paroles. */
function rankFields(q, T, A, L) {
  const Q = srParse(q),
    ph = Q.ph,
    n = Q.w.length;
  if (!n) return { r: 0, sub: 0, p: false };
  if (T && T.startsWith(ph)) return { r: 1, sub: 0, p: false };
  if ((T && T.includes(ph)) || (A && A.includes(ph))) return { r: 2, sub: 0, p: false };
  if (L && L.includes(ph)) return { r: 3, sub: 0, p: true };
  if (n < 2) return { r: 0, sub: 0, p: false };
  const TA = T && A ? T + ' ' + A : T || A;
  let nTA = 0,
    nAny = 0,
    inL = false,
    long = false;
  for (const w of Q.w) {
    const a = !!TA && TA.includes(w),
      l = !a && !!L && L.includes(w);
    if (a) nTA++;
    if (a || l) {
      nAny++;
      if (w.length >= 3) long = true;
    }
    if (l) inL = true;
  }
  if (nTA === n) return { r: 4, sub: srNear(Q, TA), p: false };
  if (nAny === n) return { r: 5, sub: srNear(Q, L), p: true };
  if (nAny * 2 >= n && long) return { r: 6, sub: srNear(Q, TA + ' ' + L), p: inL };
  return { r: 0, sub: 0, p: false };
}
/* palier d'une chanson pour une recherche ; inF : champs où chercher ({t, a, l}, tous par défaut) */
function searchRank(q, s, inF = SR_ALL, M) {
  const x = srIx(s, M);
  return rankFields(q, inF.t ? x.wt : '', inF.a ? x.wa : '', inF.l ? x.wl : '');
}/* texte normalisé (mots séparés par une espace) et position de chaque caractère dans le texte d'origine */
function srMap(text) {
  let s = '',
    sp = true;
  const m = [];
  for (let i = 0; i < text.length; i++)
    for (const c of norm(text[i])) {
      if ((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9')) {
        s += c;
        m.push(i);
        sp = false;
      } else if (!sp) {
        s += ' ';
        m.push(i);
        sp = true;
      }
    }
  return { s, m };
}
/* extrait d'une liste de lignes (texte brut) où la recherche est trouvée, mots trouvés en gras (HTML échappé) */
function srExcerptLines(q, texts) {
  const Q = srParse(q);
  let best = null,
    bn = 0;
  for (const t of texts) {
    if (!t.trim()) continue;
    const w = srWords(t);
    if (w.includes(Q.ph)) {
      best = t;
      break;
    }
    const k = Q.w.filter(x => w.includes(x)).length;
    if (k > bn) {
      bn = k;
      best = t;
    }
  }
  if (!best) return '';
  const { s: ns, m } = srMap(best),
    rg = [];
  for (const w of Q.w.length > 1 ? [Q.ph, ...Q.w] : Q.w) {
    let i = ns.indexOf(w);
    while (i >= 0) {
      rg.push([m[i], m[i + w.length - 1] + 1]);
      i = ns.indexOf(w, i + w.length);
    }
  }
  rg.sort((a, b) => a[0] - b[0]);
  const mg = [];
  for (const r of rg) {
    const l = mg[mg.length - 1];
    if (l && r[0] <= l[1]) l[1] = Math.max(l[1], r[1]);
    else mg.push(r.slice());
  }
  let a = 0,
    b = best.length;
  if (b > 90 && mg.length) {
    a = Math.max(0, mg[0][0] - 30);
    b = Math.min(best.length, a + 90);
  }
  let h = a > 0 ? '…' : '',
    i = a;
  for (const [x, y] of mg) {
    if (y <= a || x >= b) continue;
    const x1 = Math.max(x, a),
      y1 = Math.min(y, b);
    h += esc(best.slice(i, x1)) + '<b>' + esc(best.slice(x1, y1)) + '</b>';
    i = y1;
  }
  return h + esc(best.slice(i, b)) + (b < best.length ? '…' : '');
}
/* extrait d'une ligne de paroles d'une chanson (même règle que srExcerptLines) */
function srExcerpt(q, s) {
  const texts = [];
  // chanson en deux langues : la langue affichée d'abord, puis l'autre (js/39-langues.js)
  for (const p of lgView(s).parts || []) for (const l of p.lines || []) texts.push(l.text || '');
  if (s.lg) for (const p of lgView(s, lgSide(s) === 'b' ? 'a' : 'b').parts || []) for (const l of p.lines || []) texts.push(l.text || '');
  return srExcerptLines(q, texts);
}

/* ---------- filtres ---------- */
/* [clé, nom de la pastille, avec, sans, groupe du panneau ?] ; SF_HAS[clé](s) : la chanson a-t-elle la propriété ?
   SF_DEF : les pastilles proposées par défaut ; sfAdd ajoute des pastilles qu'un songPicker demande par son option
   filters (mode administration, specs 5.11, § 2.4), jamais montrées ailleurs. */
const SF_CONT = 'Contenu de la chanson'; // groupe replié par défaut (5.84), ouverture retenue sur l'appareil (prefs.sfc)
const SF_CHIPS = [
  // l'essentiel, en haut du panneau (journal de jeu : js/42-jeu.js)
  ['fav', 'Favoris', 'Favoris', 'Sans les favoris'],
  ['pref', 'Préférées', 'Préférées', 'Sans les préférées'],
  ['forgot', 'Oubliées', 'Oubliées', 'Sans les oubliées'],
  ['never', 'Jamais jouées', 'Jamais jouées', 'Déjà jouées'],
  ['grid', 'Grille à compléter', 'Grille à compléter', 'Grille remplie'],
  // tags perso (js/43-tags.js) : la pastille n'apparaît qu'avec au moins un tag, suivie du bouton Choisir des tags
  ['tag', 'Avec un tag', 'Avec un tag', 'Sans tag', 'Mes tags'],
  // contenu de la chanson : section repliable
  ['txt', 'Texte seul', 'Texte seul', 'Sans texte seul', SF_CONT],
  ['acc', 'Accords seuls', 'Accords seuls', 'Sans accords seuls', SF_CONT],
  ['video', 'Vidéo', 'Avec vidéo', 'Sans vidéo', SF_CONT],
  ['key', 'Tonalité', 'Avec tonalité', 'Sans tonalité', SF_CONT],
  ['src', 'Source', 'Avec source', 'Sans source', SF_CONT],
  ['staff', 'Partition', 'Avec partition', 'Sans partition', SF_CONT],
  ['vx', 'Voix', 'Multi-voix', 'Sans voix', SF_CONT],
  ['lng', 'Deux langues', 'Deux langues', 'Une seule langue', SF_CONT]
];
const SF_KEYS = SF_CHIPS.map(c => c[0]);
const SF_DEF = SF_KEYS.slice();
const SF_HAS = {
  fav: s => !!s.fav,
  grid: s => isEmptySong(s),
  txt: s => songKind(s) === 'txt',
  acc: s => songKind(s) === 'acc',
  video: s => !!ytId(s.yt),
  key: s => !!String(s.key || '').trim(),
  src: s => !!srcTypeOf(s),
  staff: s => (s.parts || []).some(p => p.kind === 'staff' && !staffEmpty(p)),
  vx: s => !!(s.voices && s.voices.length),
  lng: s => !!s.lg,
  pref: s => plPref(s),
  forgot: s => plForgot(s),
  never: s => plNever(s),
  tag: s => tgOf(s).length > 0
};
/* pastilles qui changent sans que la chanson change (journal de jeu, temps qui passe, tags perso) : jamais gardées dans l'index */
const SF_LIVE = ['pref', 'forgot', 'never', 'tag'];
function sfAdd(chips, has) {
  for (const c of chips)
    if (!SF_KEYS.includes(c[0])) {
      SF_CHIPS.push(c);
      SF_KEYS.push(c[0]);
    }
  Object.assign(SF_HAS, has);
}
/* propriétés d'une chanson pour les pastilles (un bit par clé de SF_KEYS), gardées dans l'index ix(s) */
function srFlags(s, M) {
  const x = ix(s, M);
  if (x.fl === undefined) {
    x.fl = 0;
    SF_KEYS.forEach((k, i) => {
      if (!SF_LIVE.includes(k) && SF_HAS[k](s)) x.fl |= 1 << i;
    });
  }
  let fl = x.fl;
  for (const k of SF_LIVE) {
    const i = SF_KEYS.indexOf(k);
    if (i >= 0 && SF_HAS[k](s)) fl |= 1 << i;
  }
  return fl;
}
const SF_IN = [
  ['t', 'Titre'],
  ['a', 'Artiste'],
  ['l', 'Paroles']
];
/* remet un objet de filtres en forme (anciennes valeurs, valeurs inconnues) */
function sfFix(sf, keys = SF_DEF) {
  sf = sf && typeof sf === 'object' ? sf : {};
  for (const k of keys) if (![1, -1].includes(sf[k])) sf[k] = 0;
  if (!Array.isArray(sf.tg)) sf.tg = []; // choix de tags et de familles (js/43-tags.js)
  if (!Array.isArray(sf.tgx)) sf.tgx = []; // ceux qu'il faut exclure (« sans ce tag », 5.95)
  sf.tgm = sf.tgm === 1 ? 1 : 0;
  delete sf.lib; // filtre Bibliothèque (4.x) : remplacé par le sélecteur d'espace (specs 5.0, § 5.1)
  const i = sf.in && typeof sf.in === 'object' ? sf.in : {};
  sf.in = { t: i.t !== 0 ? 1 : 0, a: i.a !== 0 ? 1 : 0, l: i.l !== 0 ? 1 : 0 };
  if (!sf.in.t && !sf.in.a && !sf.in.l) sf.in = { t: 1, a: 1, l: 1 };
  return sf;
}
/* filtres de l'onglet Recherche, retenus sur l'appareil */
function sfSearch() {
  return (S.prefs.sf = sfFix(S.prefs.sf));
}
const sfNext = v => (v === 0 ? 1 : v === 1 ? -1 : 0);

/* ---------- composant songPicker ----------
   opts :
   - key : nom unique (actions des boutons) ; root : élément où dessiner ;
   - mode : 'open' (ouvrir la chanson, étoile des favoris) ou 'check' (cases à cocher, opts.sel : Set d'ids) ;
   - filters : pastilles proposées, dans l'ordre du panneau (SF_DEF par défaut) ; base : titre du groupe des
     pastilles sans groupe (« Afficher » par défaut) ;
   - src() : chansons parmi lesquelles chercher (S.songs par défaut) ; ix : index de recherche à part (Map) pour
     ces chansons (leurs identifiants peuvent exister aussi dans la bibliothèque) ; ext : chansons hors de la
     bibliothèque (ni favori, ni verrou, ni « deux versions à départager ») ;
   - sort() : ordre sans recherche, 'title' (par défaut), 'artist', 'recent' (modifiées récemment), 'none'
     (celui de src), ou un tri du journal de jeu : 'pref', 'forgot', 'never', 'rand' (js/42-jeu.js) ;
   - sortBtn : bouton Trier à côté de Filtres (js/42-jeu.js) ; actions(P) : HTML à droite du nombre de résultats
     (une note du journal de jeu passe par tags(s)) ;
   - sub(s) : HTML de la ligne sous le titre (artiste par défaut) ; tags(s) : HTML d'une ligne de pastilles en plus ;
   - state : {sf, open} où retenir les filtres et l'ouverture du panneau ; save() : après un changement ;
   - q : recherche de départ ; onQ(q) : à chaque frappe ; inputId, placeholder, label ;
   - keep(s) : filtre supplémentaire (doublons, artiste…) ; pills() : pastilles retirables en plus (HTML) ;
     extra() : nombre de filtres en plus pour « Filtres · N » ;
   - pre(s) : index de section (opts.sections : [{label, fold}]), pré-tri en sections ;
   - sendable(s) : la chanson peut-elle être cochée ; onSel() : après un changement de la sélection ;
   - after(s) : HTML ajouté après le bouton de la ligne ;
   - head() : HTML entre le champ et le panneau ; tail(P) : HTML après la liste ; empty(P) : liste vide ;
   - onPick(s) : mode 'check' sans Set : l'appelant gère le toucher (sel : objet avec has(id)) ;
   - onOpen(id) : ouvrir une chanson (mode 'open', openSong par défaut).
   Après un rendu, P.rows : lignes visibles avec les filtres en cours ({s, r, sub, p}). */
const PICKERS = {};
function songPicker(o) {
  const P = {
    o,
    q: o.q || '',
    limit: o.limit || 200,
    rows: [],
    fold: new Set((o.sections || []).map((x, i) => (x.fold ? i : -1)).filter(i => i >= 0)),
    render: () => spRender(P),
    update: () => spUpdate(P)
  };
  o.state = o.state || {};
  o.state.sf = sfFix(o.state.sf, o.filters);
  PICKERS[o.key] = P;
  return P;
}
const spSf = P => P.o.state.sf;
// la pastille des tags : seulement avec au moins un tag, et pour les chansons de la bibliothèque
const spChips = P => (P.o.filters || SF_DEF).filter(k => SF_HAS[k] && (k !== 'tag' || (!P.o.ext && tgAny())));
const spTagOn = P => spChips(P).includes('tag');
const spSrc = P => (P.o.src ? P.o.src() : S.songs.values());
/* nombre de filtres actifs (« Filtres · N ») */
function spActive(P) {
  const sf = spSf(P);
  let n = spChips(P).filter(k => sf[k]).length;
  if (SF_IN.some(([k]) => !sf.in[k])) n++;
  if (spTagOn(P)) n += tgSelFix(sf).length;
  return n + ((P.o.extra && P.o.extra()) || 0);
}
/* dessine tout le composant (le champ de recherche n'est dessiné qu'une fois, pour garder le focus) */
function spRender(P) {
  const o = P.o,
    r = o.root;
  if (!r) return;
  if (!r.querySelector(':scope > .spk') || r.querySelector(':scope > .spk').dataset.pk !== o.key) {
    sbUndock();
    r.innerHTML = `<div class="spk" data-pk="${esc(o.key)}"><div class="spbar"><div class="spmode"></div><div class="spspace"></div><div class="sprow"><div class="srch">${ic('search')}<input type="search"${o.inputId ? ` id="${esc(o.inputId)}"` : ''} data-sp="${esc(o.key)}" placeholder="${esc(o.placeholder || 'Titre, artiste ou paroles')}" autocomplete="off" aria-label="${esc(o.label || 'Rechercher')}"><button class="spdans" data-a="spdans" data-pk="${esc(o.key)}"></button></div><button class="btn spfb" data-a="spopen" data-pk="${esc(o.key)}"></button></div><div class="sppills"></div><div class="sppanel"></div></div><div class="sphead"></div><div class="spcl"><p class="sm spcount"></p><div class="spact"></div>${o.sortBtn ? '<span class="spsbw"></span>' : ''}</div><ul class="res spres"></ul><div class="spmore"></div></div>`;
    $('input', r).value = P.q;
  }
  spUpdate(P);
}
/* lignes filtrées et comptes des pastilles */
function spCompute(P) {
  const o = P.o,
    sf = spSf(P),
    q = P.q.trim(),
    Q = q ? srParse(q) : null,
    chips = spChips(P),
    ci = chips.map(k => SF_KEYS.indexOf(k)),
    base = [],
    // tags perso choisis (js/43-tags.js) : une condition de plus, comptée à part pour chaque tag et famille
    tgOn = spTagOn(P),
    tsel = tgOn ? tgSelFix(sf) : [],
    tsets = tgSelSets(tsel.filter(k => !sf.tgx.includes(k))),
    xsets = tgSelSets(tsel.filter(k => sf.tgx.includes(k))),
    tkeys = tgOn ? [...tgList().map(([id]) => 't:' + id), ...tgFamList().map(([id]) => 'f:' + id)] : [],
    tkset = tgSelSets(tkeys),
    tcnt = {};
  if (o.begin) o.begin(P);
  if (Q && !Q.w.length) return { rows: [], cnt: {}, cno: {}, tot: {}, tcnt: {} };
  let i0 = 0;
  for (const s of spSrc(P)) {
    i0++;
    if (o.keep && !o.keep(s)) continue;
    let rk = null;
    if (Q) {
      rk = searchRank(Q, s, sf.in, o.ix);
      if (!rk.r) continue;
    }
    const fl = srFlags(s, o.ix);
    let f = 0;
    for (let i = 0; i < ci.length; i++) if (fl & (1 << ci[i])) f |= 1 << i;
    const tg = tgOn ? tgOf(s) : null;
    base.push({ s, f, r: rk ? rk.r : 0, sub: rk ? rk.sub : 0, p: !!(rk && rk.p), i: i0, tg, tp: !tgOn || tgPass(tg, tsets, sf.tgm, xsets) });
  }
  const st = chips.map(k => sf[k]),
    ok = (f, i, v) => !v || !!(f & (1 << i)) === (v === 1),
    rows = [],
    cnt = {},
    cno = {},
    tot = {};
  chips.forEach(k => (cnt[k] = cno[k] = tot[k] = 0));
  for (const x of base) {
    let bad = -1,
      nb = 0;
    for (let i = 0; i < chips.length; i++)
      if (!ok(x.f, i, st[i])) {
        bad = i;
        nb++;
      }
    if (!nb && x.tp) rows.push(x);
    if (!nb && x.tg && x.tg.length) tkeys.forEach((key, j) => x.tg.some(t => tkset[j].has(t)) && (tcnt[key] = (tcnt[key] || 0) + 1));
    // tot : chansons qui ont la propriété, sans compter les autres filtres (une pastille à 0 est cachée)
    for (let i = 0; i < chips.length; i++) if (x.f & (1 << i)) tot[chips[i]]++;
    if (!x.tp) continue;
    // cnt : chansons avec la propriété, cno : sans, les autres filtres en place
    for (let i = 0; i < chips.length; i++)
      if (!nb || (nb === 1 && bad === i)) {
        if (x.f & (1 << i)) cnt[chips[i]]++;
        else cno[chips[i]]++;
      }
  }
  // titre et artiste dans la langue affichée (chansons en deux langues, js/39-langues.js)
  const cmp = (a, b) =>
      SR_COLL(lgTitle(a.s), lgTitle(b.s)) || SR_COLL(lgArtist(a.s), lgArtist(b.s)),
    so = (o.sort && o.sort()) || 'title',
    by =
      so === 'artist'
        ? (a, b) => SR_COLL(lgArtist(a.s), lgArtist(b.s)) || cmp(a, b)
        : so === 'recent'
          ? (a, b) => (+b.s.updated || 0) - (+a.s.updated || 0) || cmp(a, b)
          : so === 'none'
            ? (a, b) => a.i - b.i
            : ['pref', 'forgot', 'never', 'rand'].includes(so)
              ? plComparator(so, cmp)
              : cmp;
  rows.sort(Q ? (a, b) => a.r - b.r || a.sub - b.sub || cmp(a, b) : by);
  return { rows, cnt, cno, tot, tcnt };
}
/* panneau de filtres (5.84) : l'essentiel en haut, Mes tags (Avec un tag, Choisir des tags), puis « Contenu de la
   chanson » repliable. Une pastille qu'aucune chanson n'a (recherche tapée comprise, sans compter les autres
   filtres) est cachée, sauf si elle est active, et nommée dans une ligne en bas. Toucher une pastille l'active (« avec ») ou la retire ; active, elle porte un
   bouton ⇄ qui passe de « avec » à « sans ». */
function spTriHTML(k, c, v, n1, n0) {
  const [x, l, w, wo] = c;
  if (!v)
    return `<button class="tri" data-a="sptri" data-pk="${k}" data-k="${x}" aria-label="${esc(l)}, ${plural(n1, 'chanson')}. Toucher pour filtrer : ${esc(w.toLowerCase())}" title="${esc(w)} (${plural(n1, 'chanson')})"><span>${esc(l)}</span><small>${n1}</small></button>`;
  const now = v > 0 ? w : wo,
    inv = v > 0 ? wo : w,
    nNow = v > 0 ? n1 : n0,
    nInv = v > 0 ? n0 : n1;
  return `<span class="tri trx${v > 0 ? ' on' : ' no'}"><button data-a="sptri" data-pk="${k}" data-k="${x}" aria-pressed="true" aria-label="Filtre actif : ${esc(now.toLowerCase())}, ${plural(nNow, 'chanson')}. Toucher pour le retirer" title="Retirer le filtre"><span>${esc(l)}</span><small>${nNow}</small></button><button class="trinv" data-a="spinv" data-pk="${k}" data-k="${x}" aria-label="Inverser : ${esc(inv.toLowerCase())}, ${plural(nInv, 'chanson')}" title="Inverser : ${esc(inv)} (${plural(nInv, 'chanson')})">${ic('swap')}</button></span>`;
}
function spPanelHTML(P, sf, chips, cnt, cno, tot, nAct) {
  const o = P.o,
    k = esc(o.key),
    hid = [],
    grp = [];
  for (const c of chips.map(x => SF_CHIPS.find(y => y[0] === x))) {
    const g = c[4] || o.base || 'Afficher';
    if (!grp.length || grp[grp.length - 1].g !== g) grp.push({ g, c: [] });
    grp[grp.length - 1].c.push(c);
  }
  let h = '';
  for (const G of grp) {
    const vis = G.c.filter(c => sf[c[0]] || tot[c[0]] > 0);
    G.c.forEach(c => !vis.includes(c) && c[0] !== 'tag' && hid.push(c[1]));
    const tags = G.c.some(c => c[0] === 'tag'),
      tris = vis.map(c => spTriHTML(k, c, sf[c[0]], cnt[c[0]], cno[c[0]])).join('');
    if (G.g === SF_CONT) {
      if (!vis.length) continue;
      const open = !!S.prefs.sfc,
        na = G.c.filter(c => sf[c[0]]).length;
      h += `<button class="spcf" data-a="spcfold" aria-expanded="${open}">${ic(open ? 'down' : 'right')}<span>${esc(G.g)}</span><small>${na ? plural(na, 'actif') : plural(vis.length, 'filtre')}</small></button>${open ? `<div class="tris">${tris}</div>` : ''}`;
    } else if (tags) h += `<p class="spl">${esc(G.g)}</p>${tgPanelHTML(P, sf, tris)}`;
    else if (tris) h += `<p class="spl">${esc(G.g)}</p><div class="tris">${tris}</div>`;
  }
  if (hid.length) h += `<p class="sm sphid">Cachés, car aucune chanson ne les a : ${esc(hid.join(', '))}.</p>`;
  return h + (nAct ? `<button class="lnk spclr" data-a="spclr" data-pk="${k}">Tout effacer</button>` : '');
}
function spUpdate(P) {
  const o = P.o,
    r = o.root;
  if (!r || !r.querySelector('.spk')) return;
  const sf = spSf(P),
    k = esc(o.key),
    q = P.q.trim(),
    { rows, cnt, cno, tot, tcnt } = spCompute(P),
    chips = spChips(P),
    nAct = spActive(P),
    open = !!o.state.open;
  P.rows = rows;
  r.querySelector('.spk').classList.toggle('none', o.src ? false : !S.songs.size);
  const fb = $('.spfb', r);
  const fl = nAct ? `Filtres, ${nAct} ${nAct > 1 ? 'actifs' : 'actif'}` : 'Filtres';
  fb.innerHTML = ic('filter') + (nAct ? `<span class="spn" aria-hidden="true">${nAct}</span>` : '');
  fb.setAttribute('aria-label', fl);
  fb.title = fl;
  fb.classList.toggle('has', nAct > 0);
  fb.classList.toggle('on', open || nAct > 0);
  fb.setAttribute('aria-expanded', open);
  $('.sphead', r).innerHTML = (o.head && o.head(P)) || '';
  const sbw = $('.spsbw', r);
  if (sbw) sbw.outerHTML = plSortBtn(o.key);
  else if (o.sortBtn && $('.spsb', r)) $('.spsb', r).outerHTML = plSortBtn(o.key);
  const sps = $('.spspace', r);
  if (sps) sps.innerHTML = o.space ? spaceBarHTML() : '';
  // pastilles des filtres actifs, panneau replié
  {
    const ps = [];
    if (!open) {
      for (const c of chips.map(x => SF_CHIPS.find(y => y[0] === x)))
        if (sf[c[0]])
          ps.push(
            `<button class="pill${sf[c[0]] < 0 ? ' no' : ''}" data-a="sprm" data-pk="${k}" data-k="${c[0]}" aria-label="Retirer le filtre ${esc(sf[c[0]] > 0 ? c[2] : c[3])}">${esc(sf[c[0]] > 0 ? c[2] : c[3])}${ic('x')}</button>`
          );
      if (spTagOn(P)) ps.push(tgActivePills(P, sf));
    }
    const ex = (o.pills && o.pills()) || '';
    $('.sppills', r).innerHTML = ps.length || ex ? `<div class="pills">${ex}${ps.join('')}</div>` : '';
  }
  // « Chercher dans » : étiquette dans le champ (5.84)
  {
    const d = $('.spdans', r),
      on = SF_IN.filter(([x]) => sf.in[x]),
      all = on.length === SF_IN.length,
      t = all ? 'Partout' : on.map(x => x[1]).join(', ');
    d.innerHTML = esc(t) + ic('down');
    d.classList.toggle('on', !all);
    d.setAttribute('aria-label', 'Chercher dans : ' + (all ? 'titre, artiste et paroles' : t.toLowerCase()));
    // le texte du champ s'arrête juste avant l'étiquette (5.86)
    const iw = d.offsetWidth;
    if (iw) d.previousElementSibling.style.paddingRight = iw + 9 + 'px';
  }
  // panneau
  {
    const pn = $('.sppanel', r);
    pn.hidden = !open;
    pn.innerHTML = open ? spPanelHTML(P, sf, chips, cnt, cno, tot, nAct) : '';
  }
  // liste
  $('.spcount', r).textContent =
    plural(rows.length, 'chanson') + (q ? (rows.length > 1 ? ' trouvées' : ' trouvée') : '');
  const spa = $('.spact', r);
  if (spa) spa.innerHTML = (o.actions && o.actions(P)) || '';
  const check = o.mode === 'check',
    row = x => {
      const s = x.s,
        can = !check || !o.sendable || o.sendable(s),
        on = check && o.sel && o.sel.has(s.id),
        exc = q && x.p ? srExcerpt(q, s) : '',
        hid = o.key === 'search' ? pastHid : () => false; // pastilles masquées (Plus › Apparence)
      return `<li${check ? ` class="sel${can ? (on ? ' on' : '') : ' off'}"` : ''}><button class="o" data-a="${check ? 'spsel' : 'spgo'}" data-pk="${k}" data-id="${esc(s.id)}"${check ? ` role="checkbox" aria-checked="${!!on}"${can ? '' : ' aria-disabled="true"'}` : ''}>${check ? `<span class="gsck">${on ? ic('check') : ''}</span>` : ''}<span class="txt"><span class="t1">${esc(lgTitle(s) || 'Sans titre')}${x.p && !hid('par') ? `<span class="tag ly">${ic('search')}dans les paroles</span>` : ''}${!hid('gri') && isEmptySong(s) ? '<span class="tag gc">grille à compléter</span>' : ''}${(k => (k && !hid(k) ? (k === 'txt' ? '<span class="tag tx">texte seul</span>' : '<span class="tag ac">accords seuls</span>') : ''))(hid('txt') && hid('acc') ? '' : songKind(s))}${o.ext || hid('lck') ? '' : grpTag(s)}${o.space && !hid('esp') ? (spaceCur() === 'all' && spaceOf(s) !== 'me' ? `<span class="tag ps">${esc(spName(spaceOf(s)))}</span>` : '') : ''}${!o.ext && !hid('cfl') && CL.cfl.has(libOf(s) + s.id) ? '<span class="tag cf">deux versions à départager</span>' : ''}</span><span class="a1">${o.sub ? o.sub(s) : esc(lgArtist(s) || 'Artiste inconnu')}</span>${(o.tags && o.tags(s)) || ''}${o.ext || hid('tag') ? '' : tgRowHTML(s)}${exc ? `<span class="exc">${exc}</span>` : ''}</span>${badgesHTML(s, !!o.space, hid)}</button>${o.after ? o.after(s) : ''}${check || o.ext ? '' : `<button class="ib ${s.fav ? 'on' : ''}" data-a="favrow" data-id="${esc(s.id)}" aria-label="${s.fav ? 'Retirer des favoris' : 'Ajouter aux favoris'}">${ic('star', s.fav)}</button>`}</li>`;
    };
  let h = '',
    shown = 0;
  if (o.pre && o.sections) {
    const sec = o.sections.map(() => []);
    for (const x of rows) {
      const i = o.pre(x.s);
      if (sec[i]) sec[i].push(x);
    }
    sec.forEach((L, i) => {
      if (!L.length) return;
      const f = P.fold.has(i);
      h += `<li class="sphd"><button data-a="spfold" data-pk="${k}" data-i="${i}" aria-expanded="${!f}">${ic(f ? 'right' : 'down')}${esc(o.sections[i].label)} <small>${L.length}</small></button></li>`;
      if (f) return;
      for (const x of L) {
        if (shown >= P.limit) break;
        h += row(x);
        shown++;
      }
    });
  } else
    for (const x of rows.slice(0, P.limit)) {
      h += row(x);
      shown++;
    }
  const total = o.pre ? rows.filter((x, i) => !P.fold.has(o.pre(x.s))).length : rows.length;
  $('.spres', r).innerHTML =
    h ||
    (o.empty && o.empty(P)) ||
    `<li class="empty spempty"><p>Aucune chanson ne correspond${nAct ? ' à ces filtres' : ''}.</p>${nAct ? `<button class="btn" data-a="spclr" data-pk="${k}">Effacer les filtres</button>` : ''}</li>`;
  $('.spmore', r).innerHTML =
    (total > shown
      ? `<button class="btn w" style="margin-top:12px" data-a="spmore" data-pk="${k}">Afficher plus (${total - shown})</button>`
      : '') + ((o.tail && o.tail(P)) || '');
  sbMeasure();
}
/* ---------- sélecteur d'espace (specs 5.0, § 5.1) ----------
   En haut de la recherche : Tout, Perso, un groupe par pastille, puis Officiel (si le catalogue n'est pas vide).
   Retenu sur l'appareil (prefs.spc). Sans groupe ni catalogue, il n'apparaît pas : l'app est une app perso.
   Il filtre la recherche et choisit la version de chaque famille (famVersion, js/08-chanson.js) : une ligne par
   famille ; il donne aussi la cible d'enregistrement d'une chanson ouverte hors d'une liste (§ 6.1, saveTgt). */
function spaceChoices() {
  const G = grpLibs()
    .filter(g => grpIn(g) && !(CL.grps.get(g).data || {}).del)
    .map(g => [g, spName(g)])
    .sort((x, y) => x[1].localeCompare(y[1], 'fr', { sensitivity: 'base' }));
  const L = [['all', 'Tout'], ['me', 'Perso'], ...G];
  if (spaceOfficielOn()) L.push(['officiel', 'Officiel']);
  return L.length > 2 ? L : [];
}
const spaceOfficielOn = () => {
  for (const s of S.songs.values()) if (s.sp === 'officiel') return true;
  return false;
};
/* espace choisi (Tout si le choix n'existe plus : groupe quitté, catalogue vide) */
function spaceCur() {
  const c = S.prefs.spc || 'all';
  return c === 'all' || spaceChoices().some(x => x[0] === c) ? c : 'all';
}
/* une ligne par famille : la version que choisit famVersion pour l'espace du sélecteur (§ 5.2, AD1) */
const spaceKeep = s => {
  const r = famVersion(s.fam || famOf(s.id), spaceCur());
  return !!r && r.s === s;
};
function spaceBarHTML() {
  const L = spaceChoices(),
    c = spaceCur();
  if (!L.length) return '';
  return `<div class="spsp" role="group" aria-label="Espace">${L.map(([k, n]) => `<button class="${k === c ? 'on' : ''}" data-a="spspace" data-k="${esc(k)}" aria-pressed="${k === c}">${esc(n)}</button>`).join('')}</div>`;
}
A.spspace = b => {
  const P = PICKERS.search;
  S.prefs.spc = b.dataset.k;
  savePrefs();
  if (P) {
    P.limit = P.o.limit || 200;
    P.update();
  }
};
/* filtre d'espace de l'onglet Listes (js/07) */
A.lspace = b => {
  S.prefs.lspc = b.dataset.k;
  savePrefs();
  rLists();
};
/* une frappe dans le champ d'un songPicker */
document.addEventListener('input', e => {
  const t = e.target;
  if (!t.dataset || !t.dataset.sp) return;
  const P = PICKERS[t.dataset.sp];
  if (!P) return;
  P.q = t.value;
  P.limit = P.o.limit || 200;
  if (P.o.onQ) P.o.onQ(P.q);
  P.update();
});
const spOf = b => PICKERS[b.dataset.pk];
function spDansMenu(P, b) {
  const sf = spSf(P),
    k = esc(P.o.key),
    h = `${mhead('Chercher dans')}<div class="spdm">${SF_IN.map(([x, l]) => {
      const on = !!sf.in[x],
        last = on && SF_IN.filter(([y]) => sf.in[y]).length === 1;
      return `<button class="spck${on ? ' on' : ''}" data-a="spin" data-pk="${k}" data-k="${x}" role="checkbox" aria-checked="${on}"${last ? ' aria-disabled="true" title="Il faut chercher dans au moins un champ"' : ''}><span class="gsck">${on ? ic('check') : ''}</span>${l}</button>`;
    }).join('')}</div>`;
  if (!b) {
    $('#modal .spdm').outerHTML = h.slice(h.indexOf('<div class="spdm">'));
    return;
  }
  const r = b.getBoundingClientRect();
  modalAt(h, r.left, r.bottom + 6, r.top);
}
const spSave = P => {
  if (P.o.save) P.o.save();
  P.limit = P.o.limit || 200;
  P.update();
};
Object.assign(A, {
  spopen: b => {
    const P = spOf(b);
    if (!P) return;
    P.o.state.open = !P.o.state.open;
    spSave(P);
  },
  // toucher une pastille : l'active (« avec ») ou la retire ; ⇄ passe de « avec » à « sans » (5.84)
  sptri: b => {
    const P = spOf(b);
    if (!P) return;
    const sf = spSf(P);
    sf[b.dataset.k] = sf[b.dataset.k] ? 0 : 1;
    spSave(P);
  },
  spinv: b => {
    const P = spOf(b);
    if (!P) return;
    const sf = spSf(P);
    sf[b.dataset.k] = sf[b.dataset.k] > 0 ? -1 : 1;
    spSave(P);
  },
  spcfold: b => {
    S.prefs.sfc = S.prefs.sfc ? 0 : 1;
    savePrefs();
    for (const P of Object.values(PICKERS)) if (P.o.root && P.o.root.isConnected && P.o.state.open) P.update();
  },
  // « Chercher dans » : menu ouvert depuis l'étiquette du champ
  spdans: b => {
    const P = spOf(b);
    if (!P) return;
    spDansMenu(P, b);
  },
  spin: b => {
    const P = spOf(b);
    if (!P) return;
    const i = spSf(P).in,
      k = b.dataset.k;
    if (i[k] && SF_IN.filter(([y]) => i[y]).length === 1) {
      toast('Il faut chercher dans au moins un champ');
      return;
    }
    i[k] = i[k] ? 0 : 1;
    spSave(P);
    if ($('#modal .spdm')) spDansMenu(P);
  },
  sprm: b => {
    const P = spOf(b);
    if (!P) return;
    const sf = spSf(P),
      k = b.dataset.k;
    if (k === 'in') sf.in = { t: 1, a: 1, l: 1 };
    else sf[k] = 0;
    spSave(P);
  },
  spclr: b => {
    const P = spOf(b);
    if (!P) return;
    const sf = spSf(P);
    for (const k of spChips(P)) sf[k] = 0;
    sf.in = { t: 1, a: 1, l: 1 };
    sf.tg = [];
    sf.tgx = [];
    if (P.o.onClear) P.o.onClear();
    spSave(P);
  },
  spmore: b => {
    const P = spOf(b);
    if (!P) return;
    P.limit += 200;
    P.update();
  },
  spfold: b => {
    const P = spOf(b);
    if (!P) return;
    const i = +b.dataset.i;
    if (P.fold.has(i)) P.fold.delete(i);
    else P.fold.add(i);
    P.update();
  },
  spgo: b => {
    const P = spOf(b);
    if (P && P.o.onOpen) P.o.onOpen(b.dataset.id);
    else openSong(b.dataset.id);
  },
  spsel: b => {
    const P = spOf(b);
    if (!P || !P.o.sel) return;
    const s = S.songs.get(b.dataset.id);
    if (!s || (P.o.sendable && !P.o.sendable(s))) return;
    // onPick : l'appelant gère la case lui-même (ajouter à une liste)
    if (P.o.onPick) return P.o.onPick(s);
    if (P.o.sel.has(s.id)) P.o.sel.delete(s.id);
    else P.o.sel.add(s.id);
    if (P.o.onSel) P.o.onSel();
    P.update();
  },
  /* bouton ⋯ de l'en-tête de la recherche (specs 5.5, § 4.1) */
  shmenu: () => {
    const q = S.q.trim(),
      t = [];
    // Règle : les 4 liens de recherche externe restent groupés sur la première ligne (grille de 4 colonnes).
    // Tout nouveau bouton de ce menu s'ajoute À LA FIN, après « Copier plusieurs chansons ».
    const site = n => `Chercher sur <mark class="hsite">${n}</mark>`;
    if (isAndroid) {
      t.push(tile('shug', 'ext', `Chercher sur <mark class="happ">l’app</mark> <mark class="hsite">Ultimate Guitar</mark>`));
      t.push(tile('shugweb', 'search', `Chercher sur <mark class="hweb">le site</mark> <mark class="hsite">Ultimate Guitar</mark>`));
    } else t.push(tile('shugweb', 'search', `Chercher sur <mark class="hweb">le site</mark> <mark class="hsite">Ultimate Guitar</mark>`));
    t.push(tile('shchordie', 'search', site('Chordie')));
    t.push(tile('shbac', 'ext', site('La boîte à chanson')));
    t.push(tile('pastopen', 'eye', 'Pastilles de la recherche'));
    if (S.songs.size && cpDests().length > 1) t.push(tile('cpbulk', 'copy', 'Copier plusieurs chansons…'));
    // nouveaux boutons : à la fin (les liens de recherche externe restent groupés en tête)
    if (S.songs.size) t.push(tile('tgbulk', 'tag', 'Tags sur plusieurs chansons…'));
    modal(`${mhead('Plus d’actions', q ? 'Recherche : « ' + esc(q) + ' »' : '')}${tiles(t)}`);
  },
  // l'entrée portait data-ugapp, mais le gestionnaire de clics s'arrête à data-a : sans action « shug », rien ne se passait
  shug: () => {
    closeModal();
    ugAppOpen();
  },
  shugweb: () => {
    closeModal();
    window.open(ugLinks(S.q.trim()).web, '_blank', 'noopener');
  },
  shchordie: () => {
    closeModal();
    window.open(chordieLink(S.q.trim()), '_blank', 'noopener');
  },
  shbac: () => {
    closeModal();
    bacOpen();
  },
  /* bouton + de l'onglet Recherche : Importer | Créer de zéro, et les favoris UG */
  addmenu: () =>
    modal(
      `${mhead('Ajouter une chanson')}<div class="addt"><button class="addtile" data-a="addimp">${ic('download')}<b>Importer</b><small>Coller un texte Ultimate Guitar ou ChordPro, un lien Ultimate Guitar, ou ouvrir un fichier</small></button><button class="addtile" data-a="addnew">${ic('edit')}<b>Créer de zéro</b><small>Écrire une chanson pas à pas</small></button><button class="addtile" data-a="lrnew">${ic('search')}<b>Chercher les paroles</b><small>Sur LRCLIB : paroles et minutage ligne par ligne, sans accords</small></button></div><button class="lnk addfav" data-a="addugfav">${ic('star')}Importer mes favoris Ultimate Guitar</button>`
    ),
  addimp: () => {
    closeModal();
    A.goimp();
  },
  addnew: () => {
    closeModal();
    A.gocreate();
  },
  addugfav: () => {
    closeModal();
    S.moreSec = 'biblio';
    show('mset');
    const d = $('#bmk') && $('#bmk').closest('details');
    if (d) {
      d.open = true;
      d.scrollIntoView({ block: 'start' });
    }
  }
});

/* ---------- barre de recherche en bas, téléphone (specs 4.2, 10.4 ; specs 4.3, § 3) ----------
   Réglage S.prefs.sbar ('top' par défaut | 'bottom'). Tout tient dans la classe body.sb (téléphone seulement)
   et dans le bloc « barre en bas » de css/18-filtres.css. Règle générale : toute nouvelle barre de recherche suit
   ce réglage (conteneur .sbq pour un simple champ, .spbar pour un songPicker ; en bas, --sbh réserve sa place). */
const sbOn = () => document.body.classList.contains('sb');
function applySbar() {
  const on = typeof layout === 'function' && layout() === 'phone' && S.prefs.sbar === 'bottom';
  document.body.classList.toggle('sb', on);
  if (!on) {
    document.documentElement.style.removeProperty('--sbh');
    document.body.classList.remove('sbkb');
  }
  sbKeyboard();
  sbMeasure();
}
/* Chansons | Artistes (#smode) : en bas, il rejoint le bloc ancré (.spmode, juste au-dessus du champ) ;
   avant de redessiner le bloc (innerHTML), sbUndock() le remet en place pour qu'il ne soit pas détruit. */
function sbUndock() {
  const m = document.getElementById('smode'),
    v = document.getElementById('v-search');
  if (m && v && m.parentNode !== v) v.insertBefore(m, document.getElementById('spk'));
}
function sbDock() {
  const m = document.getElementById('smode'),
    v = document.getElementById('v-search');
  if (!m || !v) return;
  const slot = sbOn() && v.querySelector('.spbar > .spmode');
  if (slot) {
    if (m.parentNode !== slot) slot.appendChild(m);
  } else sbUndock();
}
/* hauteur du bloc ancré de l'écran affiché : marge sous la liste pour que la dernière ligne ne passe pas dessous */
function sbMeasure() {
  sbDock();
  if (!sbOn()) return;
  const b = document.querySelector('.view:not([hidden]) > .sbq, .view:not([hidden]) .spbar');
  document.documentElement.style.setProperty('--sbh', (b ? Math.ceil(b.getBoundingClientRect().height) : 0) + 'px');
}
/* le clavier virtuel réduit visualViewport : le bloc ancré (et les fenêtres) montent avec lui, l'onglet du bas se cache.
   --kb sert aussi aux fenêtres quand la barre est en haut (téléphone). */
function sbKeyboard() {
  const vv = window.visualViewport,
    st = document.documentElement.style;
  if (!vv || typeof layout !== 'function' || layout() !== 'phone') {
    st.removeProperty('--kb');
    st.removeProperty('--vvh');
    document.body.classList.remove('sbkb');
    return;
  }
  const kb = Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)),
    open = kb > 120;
  st.setProperty('--kb', open ? kb + 'px' : '0px');
  // hauteur réellement visible : les fenêtres (#modal) s'y bornent, leur contenu défile (le champ touché reste lisible)
  if (open) st.setProperty('--vvh', Math.round(vv.height) + 'px');
  else st.removeProperty('--vvh');
  if (open) modalFieldIntoView();
  document.body.classList.toggle('sbkb', open && sbOn());
  sbMeasure();
}
/* un champ de saisie d'une fenêtre reste visible quand le clavier s'ouvre (5.60) */
function modalFieldIntoView() {
  const a = document.activeElement;
  if (!a || !a.closest || !a.matches('input,textarea,select') || !a.closest('#modal:not([hidden]) .card')) return;
  clearTimeout(modalFieldIntoView.t);
  modalFieldIntoView.t = setTimeout(() => a.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 120);
}
document.addEventListener('focusin', e => e.target && e.target.matches && e.target.matches('input,textarea') && setTimeout(modalFieldIntoView, 350));
if (window.visualViewport) {
  visualViewport.addEventListener('resize', sbKeyboard);
  visualViewport.addEventListener('scroll', sbKeyboard);
}
addEventListener('resize', sbMeasure);
