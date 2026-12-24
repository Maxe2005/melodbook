/* ---------- Journal de jeu et idées de chansons à jouer (5.75) ----------
   Journal de jeu : une chanson compte comme jouée quand elle reste à l'écran une minute (appareil actif), ou dès
   que le défilement automatique est lancé ; une fois par ouverture.
   Il fait partie de la couche personnelle (PERSO, champ pl, js/22-synchro.js) : visible par soi seul, jamais
   envoyé dans un groupe, il suit la famille de la chanson et part en ligne avec la bibliothèque perso.
     pl = { <appareil> : { n, t, d } } : n fois jouée sur cet appareil, t dernière fois (date), d jours de jeu
     récents (numéros de jour, du plus récent, 20 au plus).
   Chaque appareil ne change que sa propre entrée : deux journaux se réunissent sans rien perdre (plMerge, entrée
   la plus avancée de chaque appareil), quel que soit l'ordre des synchros.
   Avant la 5.75, seule la date de dernière ouverture existait (s.opened, propre à l'appareil) : une chanson
   ouverte avant le premier lancement de la 5.75 (PL0) et sans journal compte comme jouée une fois, ce jour-là
   (sans rien écrire) ; à sa première vraie partie, cette fois-là entre dans le journal.

   Recherche : tri (A→Z, Artiste, Préférées, Oubliées, Jamais jouées, Aléatoire) et pastilles Préférées,
   Oubliées, Jamais jouées (js/31-filtres.js), bouton « Une au hasard ». */
ICONS.dice =
  'M5 4h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1zM8.5 8.5v.01M15.5 8.5v.01M12 12v.01M8.5 15.5v.01M15.5 15.5v.01';
ICONS.sort = 'M7 4v16M3.5 16.5L7 20l3.5-3.5M17 20V4M13.5 7.5L17 4l3.5 3.5';

const PL_MIN = 60000; // une minute à l'écran
const PL_DAYS = 20;
const DAY_MS = 86400000;
const plDay = t => Math.floor(t / DAY_MS);
/* premier lancement de la 5.75 sur l'appareil : les ouvertures d'avant comptent comme une partie */
const PL0 = (() => {
  try {
    let v = +localStorage.getItem('mb.pl0');
    if (!(v > 0)) {
      v = Date.now();
      localStorage.setItem('mb.pl0', String(v));
    }
    return v;
  } catch (e) {
    return Date.now();
  }
})();
const plOld = o => +o > 0 && +o < PL0;
/* identifiant de l'appareil pour le journal (aléatoire, gardé sur l'appareil) */
const PL_DEV = (() => {
  try {
    let v = localStorage.getItem('mb.dev');
    if (!/^[a-z0-9]{6,16}$/.test(v || '')) {
      v = Math.random().toString(36).slice(2, 10).padEnd(8, '0');
      localStorage.setItem('mb.dev', v);
    }
    return v;
  } catch (e) {
    return 'web';
  }
})();
/* journal remis en forme (reçu en ligne, importé) ; null s'il est vide */
function plSan(pl) {
  if (!pl || typeof pl !== 'object' || Array.isArray(pl)) return null;
  const out = {};
  for (const k of Object.keys(pl).sort().slice(0, 12)) {
    const e = pl[k];
    if (!/^[a-z0-9]{1,16}$/.test(k) || !e || typeof e !== 'object') continue;
    const n = Math.round(+e.n),
      t = Math.round(+e.t);
    if (!(n >= 1 && n <= 1e6) || !(t > 0)) continue;
    const d = (Array.isArray(e.d) ? e.d : [])
      .map(x => Math.round(+x))
      .filter(x => x > 0)
      .sort((a, b) => b - a)
      .filter((x, i, a) => !i || x !== a[i - 1])
      .slice(0, PL_DAYS);
    out[k] = { n, t, d };
  }
  return Object.keys(out).length ? out : null;
}
/* réunit deux journaux : pour chaque appareil, l'entrée la plus avancée */
function plMerge(a, b) {
  a = plSan(a);
  b = plSan(b);
  if (!a || !b) return a || b;
  const out = { ...a };
  for (const [k, e] of Object.entries(b)) {
    const m = out[k];
    if (!m || e.n > m.n || (e.n === m.n && e.t > m.t)) out[k] = e;
  }
  return plSan(out);
}
/* le journal de la chanson x a-t-il des parties absentes du document en ligne j (texte JSON) ? */
function plAhead(x, j) {
  const mine = plSan(x && x.pl);
  if (!mine) return false;
  let tp = null;
  try {
    tp = plSan((JSON.parse(j).perso || {}).pl);
  } catch (e) {
    return false;
  }
  return !jeq(plMerge(mine, tp), tp);
}
/* chiffres d'une chanson : n fois jouée, last dernière fois (0 si jamais), days jours de jeu récents */
function plStats(s) {
  const pl = s && s.pl;
  let n = 0,
    last = 0;
  const days = new Set();
  if (pl && typeof pl === 'object')
    for (const e of Object.values(pl)) {
      if (!e) continue;
      n += +e.n || 0;
      last = Math.max(last, +e.t || 0);
      for (const d of e.d || []) days.add(d);
    }
  // chanson ouverte avant la 5.75 (et peut-être rouverte à l'instant : PL.o0)
  const o = plOld(s.opened) ? +s.opened : PL.id === s.id && plOld(PL.o0) ? PL.o0 : 0;
  if (!n && o) {
    n = 1;
    last = o;
    days.add(plDay(last));
  }
  return { n, last, days };
}
/* score « préférée » : chaque jour de jeu récent compte (moins à mesure qu'il s'éloigne, demi-vie de 6 semaines),
   un peu le total, et un bonus pour les favoris */
function plScore(s, now = Date.now()) {
  const { n, days } = plStats(s),
    td = plDay(now);
  let sc = 0;
  for (const d of days) sc += Math.pow(0.5, Math.max(0, td - d) / 42);
  return sc + 0.2 * Math.min(n, 50) + (s.fav ? 1.5 : 0);
}
const PL_FORGOT = 60 * DAY_MS; // pas jouée depuis 2 mois
const plPref = s => !!s.fav || plStats(s).n >= 3;
const plForgot = s => {
  const { n, last } = plStats(s);
  return n > 0 && last < Date.now() - PL_FORGOT;
};
const plNever = s => !plStats(s).n;
/* « il y a 3 mois » */
function plAgo(t) {
  const d = plDay(Date.now()) - plDay(t);
  if (d <= 0) return 'aujourd’hui';
  if (d === 1) return 'hier';
  if (d < 14) return `il y a ${d} jours`;
  if (d < 60) return `il y a ${Math.round(d / 7)} semaines`;
  if (d < 365) return `il y a ${Math.round(d / 30)} mois`;
  const y = Math.round(d / 365);
  return `il y a ${y} an${y > 1 ? 's' : ''}`;
}

/* ---------- compter une partie ---------- */
const PL = { id: null, ms: 0, at: 0, done: false, t: 0, o0: 0 };
/* une chanson vient d'être ouverte : la minute recommence */
function plStart(id, o0 = 0) {
  clearInterval(PL.t);
  Object.assign(PL, { id, ms: 0, at: Date.now(), done: false, o0 });
  PL.t = setInterval(plTick, 5000);
}
function plTick() {
  const now = Date.now(),
    dt = Math.min(now - PL.at, 10000);
  PL.at = now;
  if (PL.done || !PL.id) return clearInterval(PL.t);
  if (S.view !== 'song' || S.cur !== PL.id) {
    // une autre chanson ou un autre écran : cette ouverture ne compte plus
    PL.id = null;
    return clearInterval(PL.t);
  }
  if (document.hidden) return;
  PL.ms += dt;
  if (PL.ms >= PL_MIN) plPlayed(PL.id);
}
/* défilement automatique lancé : la chanson est jouée */
function plScroll() {
  if (S.view === 'song' && S.cur && (!PL.done || PL.id !== S.cur)) {
    if (PL.id !== S.cur) plStart(S.cur);
    plPlayed(S.cur);
  }
}
function plPlayed(id) {
  PL.done = true;
  clearInterval(PL.t);
  const s = S.songs.get(id);
  if (!s || s._vis || s._demo) return;
  const now = Date.now(),
    pl = plSan(s.pl) || {},
    old = !Object.keys(pl).length && plOld(PL.id === id ? PL.o0 : 0) ? PL.o0 : 0, // ouverte avant la 5.75
    e = pl[PL_DEV] || (old ? { n: 1, t: old, d: [plDay(old)] } : { n: 0, t: 0, d: [] });
  pl[PL_DEV] = { n: e.n + 1, t: now, d: [plDay(now), ...e.d] };
  s.pl = plSan(pl);
  // La couche perso de la famille suit (DB.put → persoTake, js/22-synchro.js). Elle part en ligne :
  //   - avec le renvoi perso de la famille (chanson d'un groupe ou de l'officiel), qui compare la couche ;
  //   - avec la version perso elle-même (création, adaptation) : la synchro perso compare la date de modification,
  //     qui avance donc comme pour un favori (sans entrée dans l'historique : le contenu ne change pas). De l'autre
  //     côté, les deux journaux sont réunis (persoTake, clApplyMerge).
  const fam = s.fam || famOf(s.id),
    mine = [...S.songs.values()].filter(
      y => (y.fam || famOf(y.id)) === fam && spaceOf(y) === 'me' && !y._ref && !y._demo
    );
  if (!mine.includes(s)) DB.put('songs', strip(clone(s))).catch(() => {});
  for (const y of mine) {
    y.pl = clone(s.pl);
    y.updated = now;
    DB.put('songs', strip(clone(y))).catch(() => {});
  }
  if (S.view === 'search') rSearch();
}

/* ---------- tri de la recherche ---------- */
const PL_SORTS = [
  ['title', 'Titre (A → Z)', 'list'],
  ['artist', 'Artiste', 'me'],
  ['pref', 'Mes préférées', 'heart'],
  ['forgot', 'Oubliées', 'clock'],
  ['never', 'Jamais jouées', 'note'],
  ['rand', 'Aléatoire', 'dice']
];
const plSortOf = () => (PL_SORTS.some(x => x[0] === S.prefs.sort) ? S.prefs.sort : 'title');
/* graine du tri aléatoire : gardée pendant la session, l'ordre ne bouge pas en faisant défiler */
let plSeed = (Math.random() * 2 ** 31) | 0;
function plHash(str) {
  let h = plSeed ^ 0x9e3779b9;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
/* comparateur d'un tri « idées » (pref, forgot, never, rand) ; cmp : ordre alphabétique pour départager.
   Clés calculées une fois par rendu (k : Map chanson → clé). */
function plComparator(so, cmp) {
  const now = Date.now(),
    K = new Map(),
    key = s => {
      let v = K.get(s);
      if (v) return v;
      const st = plStats(s);
      if (so === 'pref') v = [-plScore(s, now)];
      else if (so === 'forgot')
        v = [st.n ? 0 : 1, st.last]; // jouées d'abord, les plus anciennes en tête
      else if (so === 'never')
        v = [st.n ? 1 : 0, st.last]; // jamais jouées d'abord, puis les plus anciennes
      else v = [st.last > now - 7 * DAY_MS ? 1 : 0, plHash(s.id)]; // jouées cette semaine en fin de liste
      K.set(s, v);
      return v;
    };
  return (a, b) => {
    const x = key(a.s),
      y = key(b.s);
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i];
    return cmp(a, b);
  };
}
/* petite note sous le titre, selon le tri */
function plNote(s) {
  const so = plSortOf();
  if (!['pref', 'forgot', 'never'].includes(so)) return '';
  const { n, last } = plStats(s);
  if (!n) return 'Jamais jouée';
  return `Jouée ${n} fois, ${plAgo(last)}`;
}
/* bouton Trier et ligne d'actions sous le champ (Remélanger, Une au hasard) */
function plSortBtn(k) {
  const so = plSortOf(),
    l = PL_SORTS.find(x => x[0] === so)[1];
  return `<button class="btn spfb spsb${so !== 'title' ? ' has on' : ''}" data-a="plsort" data-pk="${esc(k)}" aria-label="Trier : ${esc(l)}" title="Trier : ${esc(l)}">${ic(so === 'rand' ? 'dice' : 'sort')}</button>`;
}
function plActions(P) {
  if (P.rows.length < 2) return '';
  const so = plSortOf(),
    q = P.q.trim();
  return `${so !== 'title' && !q ? `<span class="sm plso">${esc(PL_SORTS.find(x => x[0] === so)[1])}</span>` : ''}${so === 'rand' && !q ? `<button class="lnk" data-a="plshuf">${ic('refresh')}Remélanger</button>` : ''}<button class="lnk" data-a="plrand">${ic('dice')}Une au hasard</button>`;
}

Object.assign(A, {
  plsort: () =>
    modal(
      `${mhead('Trier les chansons', 'Une recherche tapée trie par pertinence')}${tiles(
        PL_SORTS.map(([k, l, i]) =>
          tile(
            'plsortk',
            i,
            l,
            `data-k="${k}" aria-pressed="${plSortOf() === k}"`,
            plSortOf() === k ? 'on' : ''
          )
        )
      )}<p class="sm plhelp">Une chanson compte comme jouée quand elle reste ouverte une minute, ou dès que tu lances le défilement. Préférées : jouées souvent ces dernières semaines, et tes favoris. Oubliées : pas jouées depuis 2 mois.</p>`
    ),
  plsortk: b => {
    S.prefs.sort = PL_SORTS.some(x => x[0] === b.dataset.k) ? b.dataset.k : 'title';
    if (S.prefs.sort === 'rand') plSeed = (Math.random() * 2 ** 31) | 0;
    savePrefs();
    closeModal();
    if (SP) SP.limit = SP.o.limit || 200;
    rSearch();
    window.scrollTo(0, 0);
  },
  plshuf: () => {
    plSeed = (Math.random() * 2 ** 31) | 0;
    if (SP) SP.limit = SP.o.limit || 200;
    rSearch();
    window.scrollTo(0, 0);
  },
  /* ouvre une chanson tirée au sort parmi les résultats affichés (pas une jouée cette semaine, s'il en reste) */
  plrand: () => {
    const rows = (SP && SP.rows) || [];
    if (!rows.length) return;
    const wk = Date.now() - 7 * DAY_MS,
      fresh = rows.filter(x => plStats(x.s).last <= wk && x.s.id !== S.cur),
      pool = fresh.length ? fresh : rows;
    openSong(pool[Math.floor(Math.random() * pool.length)].s.id);
  }
});
