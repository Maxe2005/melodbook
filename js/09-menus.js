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
  const s = cur(),
    sing = isSinger(),
    moved = !sing && ((s.shift || 0) !== 0 || !!s.fl !== !!s.fl0);
  (pt ? h => modalAt(h, pt.x, pt.y, pt.top) : modal)(`${mhead(esc(s.title), esc(s.artist || ''))}
  <p class="msec">Travailler le morceau</p>${tiles([!sing && tile('learn', 'music', 'Apprendre'), !sing && tile('anopen', 'search', 'Analyser'), tile('annot', 'note', 'Annoter'), tile('versions', 'clock', 'Versions')])}
  <p class="msec">Partager et gérer</p>${tiles([tile('pdf', 'file', 'PDF'), tile('sharesong', 'share', 'Envoyer'), tile('dupsong', 'copy', 'Dupliquer'), tile('delsong', 'trash', 'Supprimer', '', 'dan'), ...grpMenuTiles(s)])}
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
  const s = cur();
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
  S.vid = { sid: s.id, id, t };
  const v = $('#vid');
  v.hidden = false;
  // même HTML sur tous les affichages : sur tablette et ordinateur, la barre de titre (.vfh) remplace la barre
  // du bas (.vb) et la vidéo flotte (js/28-video.js)
  const yu = `https://youtu.be/${id}?t=${t}`;
  v.innerHTML = `${vfBar(s.title || 'Vidéo', `<a class="ib" href="${yu}" target="_blank" rel="noopener" title="Ouvrir dans YouTube" aria-label="Ouvrir dans YouTube">${ic('ext')}</a>`, 'vclose')}<iframe src="https://www.youtube-nocookie.com/embed/${id}?start=${t}&autoplay=1&playsinline=1&rel=0" title="Vidéo YouTube" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe><div class="vb"><button data-a="vclose">${ic('x')}Fermer</button><a href="${yu}" target="_blank" rel="noopener">${ic('ext')}Ouvrir dans YouTube</a></div>${vfTail}`;
  vfOpen(v);
  setTimeout(setStkH, 50);
}
function closeVideo() {
  S.vid = null;
  const v = $('#vid');
  v.hidden = true;
  v.innerHTML = '';
  vfFit();
  setStkH();
}

/* défilement automatique */
let raf = 0,
  last = 0,
  accu = 0;
function step(t) {
  if (!S.scroll) return;
  // en horizontal, la chanson glisse vers la gauche : une colonne pour la hauteur d'un écran de texte
  const hz = S.view === 'song' && typeof flowEl === 'function' && flowEl();
  if (last) {
    accu +=
      ((t - last) / 1000) * S.prefs.speed * 9 * (hz ? flowStep(hz) / Math.max(200, hz.clientHeight) : 1);
    const px = Math.floor(accu);
    if (px) {
      if (hz) hz.scrollLeft += px;
      else window.scrollBy(0, px);
      accu -= px;
    }
  }
  last = t;
  if (
    hz
      ? hz.scrollLeft >= hz.scrollWidth - hz.clientWidth - 2
      : window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2
  ) {
    stopScroll();
    rTools();
    return;
  }
  raf = requestAnimationFrame(step);
}
function startScroll() {
  S.scroll = true;
  last = 0;
  accu = 0;
  raf = requestAnimationFrame(step);
}
function stopScroll() {
  S.scroll = false;
  cancelAnimationFrame(raf);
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

/* export PDF (impression) */
function pdfModal() {
  const s = cur(),
    sing = isSinger();
  modal(`<h2>Exporter en PDF</h2>
  <label class="mi"${sing ? ' hidden' : ''}><input type="checkbox" id="pt" ${respell(s) ? 'checked' : ''}> Avec la transposition actuelle${s.shift ? ` (${s.shift > 0 ? '+' : ''}${s.shift})` : ''}</label>
  <label class="mi"><input type="checkbox" id="ps" ${sing ? 'checked' : ''}> Paroles seules (sans les accords, grilles gardées)</label>
  <label class="mi"><input type="checkbox" id="pc"> Sur deux colonnes</label>
  <label class="mi"><input type="checkbox" id="pn" checked> Inclure les notes</label>
  <p class="sm" style="margin:12px 0">La fenêtre d'impression va s'ouvrir : choisis « Enregistrer au format PDF », puis partage le fichier.</p>
  <div class="g2"><button class="big" data-a="mclose">Annuler</button><button class="big acc" data-a="pdfgo">${ic('file')}Créer le PDF</button></div>`);
}
async function doPrint() {
  const s = cur(),
    tr = $('#pt').checked,
    cols = $('#pc').checked,
    notes = $('#pn').checked,
    sing = $('#ps').checked;
  closeModal();
  const key = sing ? '' : tr ? songKey(s) : s.key || songKey({ ...s, shift: 0, fl: s.fl0 });
  const meta = [key && 'Tonalité ' + key, s.bpm && '♩ ' + s.bpm + ' · ' + (s.sig || 4) + '/4']
    .filter(Boolean)
    .join(' · ');
  const p = $('#print');
  p.className = cols ? 'cols' : '';
  p.innerHTML = `<h1>${esc(s.title)}</h1>${s.artist ? `<p class="pa">${esc(s.artist)}</p>` : ''}${meta ? `<p class="pm">${esc(meta)}</p>` : ''}${notes && s.notes ? `<div class="note">${esc(s.notes)}</div>` : ''}<div class="pbody">${bodyHTML(s, { print: true, tr, notes, sing })}</div><p class="pf">Mélod’Book</p>`;
  const old = document.title;
  document.title = safeName(s.title + (s.artist ? ' - ' + s.artist : ''));
  const done = () => {
    document.title = old;
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  try {
    await renderStaffs(p, s, tr ? s.shift || 0 : 0);
  } catch (e) {}
  setTimeout(() => {
    try {
      window.print();
    } catch (e) {
      toast('Impression indisponible sur cet appareil');
    }
  }, 60);
}

/* historique des versions */
/* historique des versions : une ligne par version (case à cocher pour en comparer deux, Comparer, Restaurer) */
const verRow = (k, date, sub, rest) =>
  `<div class="mi vrow"><input type="checkbox" class="vck" data-a="vck" data-k="${esc(k)}" aria-label="Choisir la version du ${esc(date)}"><span class="vtx">${esc(date)}<br><span class="sm">${sub}</span></span><button class="btn" data-a="vcmp" data-k="${esc(k)}">Comparer avec l’actuelle</button><button class="btn" ${rest}>Restaurer</button></div>`;
async function versionsModal() {
  const s = cur();
  const vs = (await DB.versionsOf(s.id)).sort((a, b) => b.at - a.at);
  modal(
    `<h2>Historique des versions</h2><p class="sm" style="margin-bottom:8px">Une version est gardée à chaque enregistrement dans l'éditeur (les 30 dernières).</p>${vs.length ? vs.map(v => verRow('l:' + v.vid, dateLong(v.at), `${esc(v.snap.title || '')} · ${plural((v.snap.parts || []).length, 'partie')}`, `data-a="vrest" data-id="${esc(v.vid)}"`)).join('') : '<p class="sm">Pas encore d’ancienne version.</p>'}<div class="vfoot"><button class="btn w" data-a="vcmp2" disabled>Coche 2 versions pour les comparer (0/2)</button><button class="big w" data-a="mclose">Fermer</button></div>`
  );
  S.vlist = vs;
  // versions gardées en ligne (synchro) : ajoutées dès qu'elles arrivent
  const box = $('#modal .card > p.sm');
  if (box && typeof onlineVersions === 'function') {
    const ov = await onlineVersions(s);
    if (!ov || !ov.length || !$('#modal .card') || cur() !== s) return;
    S.vonl = ov;
    const me = ((CL.user && CL.user.email) || '').toLowerCase();
    box.insertAdjacentHTML(
      'afterend',
      `<p class="msec">En ligne${isGrp(s) ? ' · ' + esc(GROUP.name) : ''}</p>${ov.map((v, i) => verRow('o:' + i, dateLong(v.u), v.by && v.by !== me ? 'par ' + esc(v.by) : 'par toi', `data-a="vrestc" data-i="${i}"`)).join('')}<p class="msec">Sur cet appareil</p>`
    );
  }
}
