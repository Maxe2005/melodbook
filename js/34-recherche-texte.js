/* ---------- Rechercher et remplacer (4.11) : l'équivalent d'un Ctrl+F pour les paroles et les accords ----------
   Dans l'éditeur (modes Accords et Paroles) et dans la chanson. Ignore la casse et les accents tant que
   « Casse » n'est pas coché ; « Mot entier » n'accepte pas de lettre ou de chiffre collé au résultat.
   Remplacer dans l'éditeur passe par mut() (annulable) ; dans la chanson, un bouton Annuler garde l'état d'avant. */
const FS = { q: '', r: '', scope: 'all', cs: false, word: false, i: 0, list: [], undo: null, on: false };
const fsEd = () => S.view === 'edit' && !!E;
const fsSong = () => (fsEd() ? E.draft : cur());
/* repli des accents et des majuscules sans changer la longueur du texte */
const fsFold = s =>
  s
    .split('')
    .map(c => {
      const d = c.normalize('NFD')[0],
        l = d.toLowerCase();
      return l.length === 1 ? l : d;
    })
    .join('');
const fsWc = c => !!c && /[\p{L}\p{N}]/u.test(c);
function fsFind(text, q) {
  const out = [];
  if (!q || !text) return out;
  const T = FS.cs ? text : fsFold(text),
    Q = FS.cs ? q : fsFold(q);
  let i = 0;
  while ((i = T.indexOf(Q, i)) >= 0) {
    const e = i + Q.length;
    if (!FS.word || (!fsWc(T[i - 1]) && !fsWc(T[e]))) out.push({ s: i, e });
    i = e;
  }
  return out;
}
/* toutes les occurrences, dans l'ordre de la chanson : { pi, li, t: 't' | 'c' | 'b', j, s, e } */
function fsScan(song) {
  const out = [];
  if (!song || !FS.q) return out;
  (song.parts || []).forEach((p, pi) => {
    if (p.kind === 'staff') return;
    p.lines.forEach((ln, li) => {
      if (FS.scope !== 'chords' && (ln.k === 'l' || ln.k === 'cmt'))
        for (const m of fsFind(ln.text || '', FS.q)) out.push({ pi, li, t: 't', j: 0, ...m });
      if (FS.scope === 'lyrics') return;
      if (ln.k === 'l') (ln.ch || []).forEach((c, j) => fsFind(c.c, FS.q).forEach(m => out.push({ pi, li, t: 'c', j, ...m })));
      if (ln.k === 'bars') (ln.cells || []).forEach((c, j) => fsFind(c.c, FS.q).forEach(m => out.push({ pi, li, t: 'b', j, ...m })));
    });
  });
  return out;
}
const fsKey = m => [m.pi, m.li, m.t === 't' ? 0 : 1, m.j, m.s];
function fsCmp(a, b) {
  for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return a[k] - b[k];
  return 0;
}
/* remplace une occurrence dans la chanson ; renvoie false si rien n'a changé */
function fsApply(song, m, rep) {
  const ln = song.parts[m.pi].lines[m.li];
  if (!ln) return false;
  if (m.t === 't') {
    const old = ln.text,
      neu = old.slice(0, m.s) + rep + old.slice(m.e);
    if (ln.k === 'l') {
      ln.ch = remap(old, neu, ln.ch || []);
      vxRemap(ln, old, neu);
    }
    ln.text = neu;
    return true;
  }
  const arr = m.t === 'c' ? ln.ch : ln.cells,
    c = arr[m.j];
  if (!c) return false;
  const v = normNC((c.c.slice(0, m.s) + rep + c.c.slice(m.e)).trim().slice(0, 16));
  if (!v) {
    if (m.t === 'c') arr.splice(m.j, 1);
    else return false;
    return true;
  }
  c.c = v;
  return true;
}
/* ---------- affichage ---------- */
function fsMark(scroll) {
  $$('.fsh').forEach(e => e.classList.remove('fsh'));
  const m = FS.list[FS.i];
  if (!m) return;
  const song = fsSong(),
    p = song && song.parts[m.pi];
  if (!p) return;
  if (FOLD.has(p.id)) {
    FOLD.delete(p.id);
    if (fsEd()) rEditBody();
    else rSong();
  }
  const el = $(`${fsEd() ? '#ebody .el' : '#songc .ln'}[data-pi="${m.pi}"][data-li="${m.li}"]`);
  if (!el) return;
  el.classList.add('fsh');
  if (scroll) {
    const top = (fsEd() ? edH() : ($('#stk') || { offsetHeight: 0 }).offsetHeight) + 24,
      dy = el.getBoundingClientRect().top - top;
    if (Math.abs(dy) > 2) window.scrollBy({ top: dy, behavior: 'smooth' });
  }
}
function fsUpd() {
  const song = fsSong();
  FS.list = fsScan(song);
  if (FS.i >= FS.list.length) FS.i = 0;
  const n = FS.list.length,
    m = FS.list[FS.i],
    cnt = $('#fscnt');
  if (!cnt) return;
  cnt.textContent = !FS.q ? 'Écris ce que tu cherches' : n ? `${FS.i + 1} sur ${n}` : 'Aucun résultat';
  let ctx = '';
  if (m) {
    const ln = song.parts[m.pi].lines[m.li],
      src = m.t === 't' ? ln.text : (m.t === 'c' ? ln.ch : ln.cells)[m.j].c,
      pre = src.slice(Math.max(0, m.s - 24), m.s),
      post = src.slice(m.e, m.e + 24);
    ctx = `<b>${esc(song.parts[m.pi].name)}</b> · ${m.t === 't' ? 'paroles' : 'accord'} : ${m.s > 24 ? '…' : ''}${esc(pre)}<mark>${esc(src.slice(m.s, m.e))}</mark>${esc(post)}`;
  }
  $('#fsctx').innerHTML = ctx;
  $$('#fsp [data-a=fsscope]').forEach(b => b.classList.toggle('on', b.dataset.v === FS.scope));
  $$('#fsp [data-a=fsopt]').forEach(b => {
    b.classList.toggle('on', !!FS[b.dataset.o]);
    b.setAttribute('aria-pressed', String(!!FS[b.dataset.o]));
  });
  $$('#fsp [data-needs=m]').forEach(b => b.setAttribute('aria-disabled', n ? 'false' : 'true'));
  const u = $('#fsundo');
  if (u) u.hidden = !FS.undo;
  fsMark(false);
}
function fsOpen() {
  if (!(S.view === 'song' || fsEd())) return;
  if (S.view === 'song' && (!cur() || isEmptySong(cur()))) return;
  if (fsEd() && E.mode === 'text') {
    toast('Passe en mode Accords ou Paroles pour rechercher');
    return;
  }
  const s = fsSong(),
    shift = !fsEd() && (s.shift || 0) !== 0;
  FS.on = true;
  FS.undo = null;
  modal(
    `<div class="pk fsp" id="fsp"><div class="pktop"><div class="pkxrow"><p class="sm" id="fscnt" aria-live="polite"></p>${pkCloseBtn()}</div>
  <input type="search" id="fsq" value="${esc(FS.q)}" placeholder="Rechercher" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Rechercher">
  <input type="text" id="fsr" value="${esc(FS.r)}" placeholder="Remplacer par" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Remplacer par"></div>
  <div class="chips">${[
    ['all', 'Tout'],
    ['lyrics', 'Paroles'],
    ['chords', 'Accords']
  ]
    .map(([v, l]) => `<button data-a="fsscope" data-v="${v}">${l}</button>`)
    .join('')}<button data-a="fsopt" data-o="cs">Casse</button><button data-a="fsopt" data-o="word">Mot entier</button></div>
  <p class="sm" id="fsctx" style="margin:0"></p>
  ${shift ? `<p class="sm" style="margin:0">Les accords sont cherchés dans la tonalité d’origine${s.key ? ' (' + esc(s.key) + ')' : ''}.</p>` : ''}
  <div class="g3 pkact"><button class="big" data-a="fsprev" data-needs="m">${ic('up')}Précédent</button><button class="big" data-a="fsnext" data-needs="m">${ic('down')}Suivant</button><button class="big acc" data-a="fsrep" data-needs="m">Remplacer</button></div>
  <div class="g2"><button class="big" data-a="fsall" data-needs="m">${ic('refresh')}Tout remplacer</button><button class="big" id="fsundo" data-a="fsundo" hidden>${ic('undo')}Annuler</button></div></div>`,
    true
  );
  const c = $('#modal .card');
  c.classList.add('pkcard');
  c.style.setProperty('--pkh', '55vh');
  const q = $('#fsq');
  q.addEventListener('input', () => {
    FS.q = q.value;
    FS.i = 0;
    fsUpd();
    fsMark(true);
  });
  q.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      fsStep(e.shiftKey ? -1 : 1);
    }
  });
  $('#fsr').addEventListener('input', e => (FS.r = e.target.value));
  fsUpd();
  fsMark(true);
  q.focus();
  q.select();
}
function fsEnd() {
  FS.on = false;
  $$('.fsh').forEach(e => e.classList.remove('fsh'));
}
function fsStep(d) {
  const n = FS.list.length;
  if (!n) return;
  FS.i = (FS.i + d + n) % n;
  fsUpd();
  fsMark(true);
}
/* applique les remplacements demandés (une occurrence, ou toutes) puis redessine */
function fsDo(ms) {
  const song = fsSong();
  if (!song || !ms.length) return 0;
  let n = 0;
  const run = () => {
    // de la fin vers le début : les positions des occurrences restantes ne bougent pas
    for (const m of [...ms].reverse()) if (fsApply(song, m, FS.r)) n++;
  };
  if (fsEd()) mut(run);
  else {
    FS.undo = JSON.stringify(song.parts);
    run();
    saveSong(song);
    rSong();
  }
  return n;
}
Object.assign(A, {
  fsopen: () => fsOpen(),
  fsscope: b => {
    FS.scope = b.dataset.v;
    FS.i = 0;
    fsUpd();
    fsMark(true);
  },
  fsopt: b => {
    FS[b.dataset.o] = !FS[b.dataset.o];
    FS.i = 0;
    fsUpd();
    fsMark(true);
  },
  fsprev: () => fsStep(-1),
  fsnext: () => fsStep(1),
  fsrep: () => {
    const m = FS.list[FS.i];
    if (!m) return;
    const after = [m.pi, m.li, m.t === 't' ? 0 : 1, m.j, m.s + FS.r.length - 1];
    if (!fsDo([m])) {
      toast('Remplacement impossible ici');
      return;
    }
    FS.list = fsScan(fsSong());
    const k = FS.list.findIndex(x => fsCmp(fsKey(x), after) > 0);
    FS.i = k < 0 ? 0 : k;
    fsUpd();
    fsMark(true);
  },
  fsall: () => {
    if (!FS.list.length) return;
    const n = fsDo(FS.list);
    toast(n === 1 ? '1 remplacement' + (fsEd() ? ' (annulable)' : '') : n + ' remplacements' + (fsEd() ? ' (annulables)' : ''));
    FS.i = 0;
    fsUpd();
  },
  fsundo: () => {
    if (!FS.undo || fsEd()) return;
    const s = cur();
    s.parts = JSON.parse(FS.undo);
    FS.undo = null;
    saveSong(s);
    rSong();
    fsUpd();
  }
});
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 'f') return;
  if (S.stage || !(S.view === 'song' || fsEd())) return;
  if (!$('#modal').hidden && !FS.on) return;
  e.preventDefault();
  if (FS.on && $('#fsq')) {
    $('#fsq').focus();
    $('#fsq').select();
  } else fsOpen();
});
