/* ---------- reprises et défilement (5.81) ----------
   Les reprises (partie ×N, groupe de lignes ×N, ligne ×N, avec signes ‖: :‖ et bandeau « Reprendre ») pendant
   la lecture :
   1. Défiler à vitesse fixe rejoue les reprises (S.prefs.rpScroll, 'replay' par défaut, ou 'ignore') : quand la fin
      d'une partie ou d'un groupe répété (son bandeau, ou un repère invisible .rpmk si le bandeau est masqué) atteint
      la hauteur de lecture (S.prefs.rpAt : 'h' un quart de l'écran, 'm' la moitié, 'b' les trois quarts ; en
      horizontal, la même part de la largeur), la page remonte au début de la reprise, placé à cette hauteur, et le
      bandeau compte le passage (2/3…). Au dernier passage, le défilement continue. Une ligne ×N seule ne remonte pas.
   2. Reprises dépliées (S.prefs.rpUnfold === '1', bouton des Outils ou Plus › Lecture et scène) : chaque partie,
      groupe et ligne répétés est écrit autant de fois qu'il est joué, sans signes ni bandeau (bodyHTML, js/03-rendu.js) ;
      les lignes portent data-k, le n° de leur passage (indice de leur minutage ligne.tm). Pas pour les portées.
   3. Chanson minutée (S.prefs.scMode : 'tm' par défaut, ou 'speed') : Défiler suit le minutage des lignes, sans vidéo,
      au lieu d'une vitesse fixe : une horloge part du moment de la ligne à la hauteur de lecture (0 en haut de la
      chanson), la page glisse d'une ligne à la suivante au fil du temps et revient en arrière pour les reprises ; la
      ligne en cours est surlignée (.lnow). − et + règlent le rythme (×0,5 à ×1,5), pour la chanson ouverte.
   4. Pendant le suivi de la vidéo (js/41-paroles-synchro.js, lsTick) et le défilement au minutage, les bandeaux
      comptent le passage en cours (rpFollow), comme en mode scène. */

/* ---------- réglages ---------- */
const rpUnf = () => S.prefs.rpUnfold === '1';
const rpReplay = () => S.prefs.rpScroll !== 'ignore';
const rpFrac = () => ({ h: 0.25, m: 0.5, b: 0.75 })[S.prefs.rpAt] || 0.25;
/* la chanson a-t-elle des reprises (hors portées) ? */
function hasReps(s) {
  return !!(
    s &&
    s.parts &&
    s.parts.some(
      p => p.kind !== 'staff' && (p.rep > 1 || (p.lines || []).some(l => l.rep > 1 || (l.blk > 1 && l.brep > 1)))
    )
  );
}
/* bouton des Outils : Déplier / Replier les reprises (seulement si la chanson en a) ; court : à côté de la tonalité
   (5.82), sinon toute la largeur (vue Chanteur, sans tonalité) */
function rpUnfoldBtn(s, short) {
  if (!hasReps(s)) return '';
  const on = rpUnf();
  if (short)
    return `<button class="rpub rps2${on ? ' on' : ''}" data-a="rpunfold" aria-pressed="${on}" title="${on ? 'Replier les reprises' : 'Déplier les reprises'}" aria-label="${on ? 'Reprises dépliées' : 'Déplier les reprises'}">${ic('vflow')}<small>${on ? 'Dépliées' : 'Déplier'}</small></button>`;
  return `<button class="big w rpub${on ? ' on' : ''}" data-a="rpunfold" aria-pressed="${on}">${ic('vflow')}${on ? 'Reprises dépliées' : 'Déplier les reprises'}</button>`;
}

/* ---------- 1. Défiler à vitesse fixe : retour en fin de reprise ---------- */
let RPP = new WeakMap(), // dernière position de chaque fin de reprise
  rpQuietT = 0, // jusque-là : pas de retour (défilement à la main, appui sur un bandeau, saut en cours)
  rpHoldT = 0; // jusque-là : le défilement attend la fin du saut
function rpQuiet(ms = 800) {
  rpQuietT = Math.max(rpQuietT, Date.now() + ms);
}
function rpReset() {
  RPP = new WeakMap();
  rpQuietT = rpHoldT = 0;
}
for (const ev of ['wheel', 'touchmove']) addEventListener(ev, () => S.scroll && rpQuiet(500), { passive: true });
const rpStkH = () => ($('#stk') || { offsetHeight: 0 }).offsetHeight;
/* hauteur (ou abscisse, en horizontal) de lecture, et position d'un élément sur le même axe */
function rpTrig(hz) {
  if (hz) {
    const b = hz.getBoundingClientRect();
    return b.left + b.width * rpFrac();
  }
  const top = rpStkH();
  return top + (innerHeight - top) * rpFrac();
}
const rpPos = (el, hz) => (hz ? el.getBoundingClientRect().left : el.getBoundingClientRect().top);
/* à chaque image du défilement (js/09-menus.js, step) : true si la page remonte au début d'une reprise.
   atEnd : bas de la chanson atteint ; une fin de reprise encore sous la hauteur de lecture compte comme atteinte. */
function rpCheck(hz, atEnd) {
  if (!rpReplay() || rpUnf() || S.view !== 'song') return false;
  if (Date.now() < rpQuietT) {
    RPP = new WeakMap();
    return false;
  }
  const trig = rpTrig(hz),
    ends = $$('#songc .sb .rpend[data-k], #songc .sb .rpmk');
  let hit = null;
  for (const el of ends) {
    if (!el.getClientRects().length) continue;
    const pos = rpPos(el, hz),
      prev = RPP.get(el);
    RPP.set(el, pos);
    if (!hit && prev != null && prev > trig && pos <= trig) hit = el;
  }
  if (!hit && atEnd) {
    const lim = hz ? hz.getBoundingClientRect().right : innerHeight;
    hit = ends.find(el => {
      if (!el.getClientRects().length) return false;
      const pos = rpPos(el, hz),
        k = el.dataset.k;
      return pos > trig && pos < lim && ((S.rp && S.rp[k]) || 0) < +el.dataset.n - 1;
    });
  }
  return hit ? rpJump(hit, hz) : false;
}
function rpJump(el, hz) {
  const k = el.dataset.k,
    n = +el.dataset.n,
    pass = (S.rp && S.rp[k]) || 0;
  if (pass >= n - 1) {
    rpBanSet(k, 0); // dernier passage joué : le bandeau revient à ×N, la suite défile
    return false;
  }
  rpBanSet(k, pass + 1);
  const blk = document.getElementById(el.dataset.tgt);
  if (!blk) return false;
  const st = blk.querySelector('.rps') || blk;
  if (!(hz && flowGoto(st))) window.scrollBy({ top: st.getBoundingClientRect().top - rpTrig(null) - 4, behavior: 'smooth' });
  blk.classList.remove('rpflash');
  void blk.offsetWidth;
  blk.classList.add('rpflash');
  rpQuiet(900);
  rpHoldT = Date.now() + 650;
  return true;
}

/* ---------- 4. bandeaux qui suivent le passage en cours (vidéo, minutage) ----------
   rpPassMap(s) : clé « pi:li:k » (k = n° du passage de la ligne, indice de ligne.tm) → [{ k: clé du bandeau, pass }] */
let rpPmC = null;
function rpPassMap(s) {
  const key = s.id + '|' + s.updated + '|' + (s._lgb ? 'b' : 'a');
  if (rpPmC && rpPmC.k === key) return rpPmC.m;
  const m = new Map();
  s.parts.forEach((p, pi) => {
    if (p.kind === 'staff') return;
    const L = p.lines || [],
      cnt = new Map(),
      pr = p.rep > 1 ? p.rep : 1;
    const put = (li, reps) => {
      for (let q = 0, n = L[li].rep > 1 ? L[li].rep : 1; q < n; q++) {
        const k = cnt.get(li) || 0;
        cnt.set(li, k + 1);
        m.set(pi + ':' + li + ':' + k, reps);
      }
    };
    for (let r = 0; r < pr; r++) {
      const pk = pr > 1 ? [{ k: 'p' + pi, pass: r }] : [];
      for (let i = 0; i < L.length; ) {
        const l = L[i];
        if (l.blk > 1 && l.brep > 1) {
          const e = Math.min(L.length, i + l.blk);
          for (let g = 0; g < l.brep; g++) for (let j = i; j < e; j++) put(j, [...pk, { k: 'g' + pi + '-' + i, pass: g }]);
          i = e;
        } else put(i++, pk);
      }
    }
  });
  rpPmC = { k: key, m };
  return m;
}
/* o : { pi, li, k } du passage en cours ; les bandeaux hors de ce passage reviennent à ×N */
function rpFollow(o) {
  if (rpUnf() || !o || o.k == null) return;
  const s = lgView(cur());
  if (!s) return;
  const reps = rpPassMap(s).get(o.pi + ':' + o.li + ':' + o.k) || [];
  for (const b of $$('#songc .sb .rpend[data-k], #songc .sb .rpmk')) {
    const r = reps.find(x => x.k === b.dataset.k),
      v = r ? r.pass : 0;
    if (((S.rp && S.rp[b.dataset.k]) || 0) !== v) rpBanSet(b.dataset.k, v);
  }
}

/* ---------- 3. Défiler au rythme du minutage ---------- */
const TMS = { on: false, t: 0, last: 0, y: null, key: '', hold: 0, sync: false };
const TM_MIN = 0.5,
  TM_MAX = 1.5;
const tmPref = () => S.prefs.scMode !== 'speed';
const tmUse = s => !!s && tmPref() && lsHas(lgView(s));
const tmRate = s => (s && S.tmR && S.tmR.id === s.id ? S.tmR.v : 1);
const tmFmt = v => '×' + String(Math.round(v * 100) / 100).replace('.', ',');
function tmBump(d) {
  const s = cur();
  if (!s) return;
  S.tmR = { id: s.id, v: Math.max(TM_MIN, Math.min(TM_MAX, Math.round((tmRate(s) + d * 0.05) * 100) / 100)) };
}
/* la ligne d'un passage : sa copie n° k quand les reprises sont dépliées */
function tmEl(e) {
  const q = `#songc .sb .ln[data-pi="${e.pi}"][data-li="${e.li}"]`;
  return (rpUnf() && $(`${q}[data-k="${e.k}"]`)) || $(q);
}
const tmRead = () => {
  const top = rpStkH();
  return top + (innerHeight - top) * 0.3;
};
/* moment de la ligne à la hauteur de lecture ; près : le passage le plus proche de ce moment pour une ligne rejouée */
function tmFromView(v, near) {
  const hz = flowEl();
  if (!hz && scrollY < 10 && near == null) return 0; // en haut de la chanson : elle commence
  const lim = hz ? hz.getBoundingClientRect().left : tmRead() - 4;
  let el = null;
  for (const e of v) {
    const x = tmEl(e);
    if (x && x.getClientRects().length && rpPos(x, hz) >= lim) {
      if (!el || rpPos(x, hz) < rpPos(el, hz)) el = x;
    }
  }
  if (!el) return v.length ? v[v.length - 1].t : 0;
  const c = v.filter(e => tmEl(e) === el);
  if (near == null) return c[0].t;
  return c.reduce((a, e) => (Math.abs(e.t - near) < Math.abs(a.t - near) ? e : a)).t;
}
function tmStart() {
  const v = lsIdx();
  TMS.on = v.length > 0;
  if (!TMS.on) return;
  TMS.t = tmFromView(v);
  TMS.last = 0;
  TMS.y = null;
  TMS.key = '';
  TMS.hold = 0;
  TMS.sync = false;
}
function tmStop() {
  if (!TMS.on) return;
  TMS.on = false;
  if (!RYT) for (const e of $$('#songc .lnow')) e.classList.remove('lnow');
}
for (const ev of ['wheel', 'touchmove'])
  addEventListener(
    ev,
    () => {
      if (TMS.on) {
        TMS.hold = Date.now() + 1500;
        TMS.sync = true;
      }
    },
    { passive: true }
  );
/* une image du défilement au minutage ; false : fin de la chanson */
function tmStep(now) {
  const v = lsIdx();
  if (!v.length) return false;
  const dt = TMS.last ? Math.min(0.25, (now - TMS.last) / 1000) : 0;
  TMS.last = now;
  if (Date.now() < TMS.hold) {
    TMS.t += dt * tmRate(cur());
    TMS.y = null;
    return true;
  }
  if (TMS.sync) {
    TMS.sync = false;
    TMS.t = tmFromView(v, TMS.t);
  }
  TMS.t += dt * tmRate(cur());
  const t = TMS.t;
  if (t > v[v.length - 1].t + 8) return false;
  let lo = 0,
    hi = v.length - 1,
    r = -1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (v[m].t <= t) (r = m), (lo = m + 1);
    else hi = m - 1;
  }
  if (r < 0) return true; // avant la première ligne minutée : la page attend
  const e = v[r],
    el = tmEl(e);
  if (!el) return true;
  const key = e.pi + ':' + e.li + ':' + e.k;
  if (key !== TMS.key) {
    TMS.key = key;
    if (!RYT) {
      for (const x of $$('#songc .lnow')) if (x !== el) x.classList.remove('lnow');
      el.classList.add('lnow');
    }
    rpFollow(e);
  }
  const hz = flowEl();
  if (hz) {
    const a = el.getBoundingClientRect(),
      b = hz.getBoundingClientRect();
    if (a.left < b.left || a.right > b.right) flowGoto(el, true);
    return true;
  }
  // entre deux lignes, la page glisse de l'une à l'autre (sauf retour en arrière d'une reprise)
  const nx = v[r + 1],
    ne = nx && tmEl(nx),
    yc = el.getBoundingClientRect().top + scrollY;
  let y = yc;
  if (ne && nx.t > e.t) {
    const yn = ne.getBoundingClientRect().top + scrollY;
    if (yn > yc) y = yc + ((yn - yc) * Math.min(1, (t - e.t) / (nx.t - e.t)));
  }
  const max = document.documentElement.scrollHeight - innerHeight,
    want = Math.max(0, Math.min(max, y - tmRead()));
  if (TMS.y == null || Math.abs(scrollY - TMS.y) > 3) TMS.y = scrollY;
  TMS.y += (want - TMS.y) * Math.min(1, dt * 4);
  if (Math.abs(TMS.y - scrollY) >= 0.5) window.scrollTo(0, TMS.y);
  return true;
}

/* ---------- actions ---------- */
Object.assign(A, {
  rpunfold: () => {
    S.prefs.rpUnfold = rpUnf() ? '0' : '1';
    savePrefs();
    rpPmC = null;
    rSong();
    rTools();
    toast(rpUnf() ? 'Reprises dépliées : chaque passage est écrit en entier' : 'Reprises repliées : signes ‖: :‖ et ×N');
  }
});
