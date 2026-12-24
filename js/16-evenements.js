/* ---------- événements ---------- */
document.addEventListener('click', e => {
  const m = $('#modal');
  if (e.target === m) {
    closeModal();
    return;
  }
  const b = e.target.closest('[data-a]');
  if (b) {
    if (b.getAttribute('aria-disabled') === 'true') {
      // bouton grisé qui explique pourquoi (data-why) au lieu de rester muet
      if (b.dataset.why) toast(b.dataset.why);
      return;
    }
    // chanson visitée en mode administration : les entrées qui écrivent sont refusées (specs 5.11, § 3.3)
    if (S.vis && VIS_NO.has(b.dataset.a)) {
      toast('Lecture seule : la chanson n’est pas à toi');
      return;
    }
    const f = A[b.dataset.a];
    if (f) {
      f(b, e);
    }
    return;
  }
  const yts = e.target.closest('[data-yts]');
  if (yts) {
    const im = yts.dataset.yts === 'import';
    const md = yts.dataset.yts,
      cs = cur();
    const t =
        md === 'import'
          ? $('#it').value
          : md === 'create'
            ? S.C && S.C.title
            : md === 'song'
              ? cs && cs.title
              : E && E.draft.title,
      a =
        md === 'import'
          ? $('#ia').value
          : md === 'create'
            ? S.C && S.C.artist
            : md === 'song'
              ? cs && cs.artist
              : E && E.draft.artist;
    const u = ytSearchUrl(t, a);
    if (!u) {
      e.preventDefault();
      toast('Indique d\u2019abord le titre de la chanson');
      return;
    }
    yts.href = u;
    return;
  }
  if (e.target.closest('[data-bac]')) {
    e.preventDefault();
    bacOpen();
    return;
  }
  if (e.target.closest('[data-ugapp]')) {
    e.preventDefault();
    ugAppOpen();
    return;
  }
  if (e.target.closest('a')) return;
  if (S.view === 'edit' && E && E.mode === 'chords') {
    const ec = e.target.closest('.ec');
    if (!ec) return;
    const el = ec.closest('.el'),
      pi = +el.dataset.pi,
      li = +el.dataset.li,
      p = +ec.dataset.p,
      ln = lineOf(pi, li);
    if (E.moving) {
      const mv = E.moving,
        src = lineOf(mv.pi, mv.li),
        c = src.ch[mv.idx];
      E.moving = null;
      if (c)
        mut(() => {
          src.ch.splice(mv.idx, 1);
          ln.ch = ln.ch.filter(x => x.p !== p);
          ln.ch.push({ p, c: c.c });
          if (p >= ln.text.length) ln.text = ln.text.padEnd(p + 1, ' ');
          ln.ch.sort((a, b) => a.p - b.p);
        });
      else rEditBody();
      return;
    }
    const idx = ln.ch.findIndex(x => x.p === p);
    pickerOpen(pi, li, p, idx);
    return;
  }
  if (S.view !== 'song' || !cur()) return;
  if (e.target.closest('.led')) return;
  if (e.target.closest('.card2,input,textarea,label,select')) return; // champs de la grille à compléter
  if (isEmptySong(cur())) return; // grille à compléter : pas d'outils
  if (!e.target.closest('.sb,.sh')) return;
  if (S.learn) {
    const c = e.target.closest('b[data-c],b[data-nc]');
    if (c && c.dataset.nc) ncModal();
    else if (c) learnModal(c.dataset.c);
    return;
  }
  if (S.annot) {
    const l = e.target.closest('.ln');
    if (l) annTap(+l.dataset.pi, +l.dataset.li);
    return;
  }
  if (railMode() || S.stage) return;
  S.tools = !S.tools;
  rSong();
  rTools();
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'lnote' && E && S.lm) {
    const ln = lineOf(S.lm.pi, S.lm.li);
    if (ln) {
      if (!S.lnSnap) {
        snap();
        S.lnSnap = 1;
      }
      ln.note = t.value.trim() ? t.value.slice(0, 1000) : '';
      E.dirty = true;
      t.rows = Math.min(4, Math.max(1, t.value.split('\n').length));
    }
    return;
  }
  if (t.dataset && t.dataset.art) updArt(t, true);
  if (S.view === 'create' && S.C) {
    const C = S.C;
    if (t.id === 'cti') {
      C.title = t.value;
      return;
    }
    if (t.id === 'cta') {
      C.artist = t.value;
      return;
    }
    if (t.id === 'ccp') {
      C.capo = t.value;
      return;
    }
    if (t.id === 'cbp') {
      C.bpm = t.value;
      return;
    }
    if (t.id === 'cyt') {
      C.yt = t.value;
      updYtHint(t, $('#cyth'));
      return;
    }
    if (t.id === 'ctext') {
      C.text = t.value;
      clearTimeout(ctT);
      ctT = setTimeout(() => {
        C.blocks = splitBlocks(C.text, C.blocks);
        rBlocks();
      }, 350);
      return;
    }
    if (t.dataset.cf === 'name') {
      const b = C.blocks[+t.dataset.cb];
      b.name = t.value.slice(0, 40);
      b.touched = true;
      b.auto = false;
      return;
    }
  }
  if (t.id === 'isrc') {
    impSrcFill();
    impPreview();
    return;
  }
  if (t.id === 'iy') {
    impEd.y = true;
    updYtHint(t, $('#iyh'));
    return;
  }
  if (t.id === 'fy') updYtHint(t, $('#fyh'));
  if (t.id === 'filly') {
    const s = cur(),
      v = t.value.trim(),
      h = $('#fillyh');
    if (!s) return;
    if (!v) {
      if (s.yt) {
        s.yt = '';
        saveSong(s);
      }
      updYtHint(t, h);
      return;
    }
    if (ytId(v)) {
      if (s.yt !== v) {
        s.yt = v;
        saveSong(s);
        toast('Vidéo enregistrée');
      }
      h.textContent = 'Vidéo enregistrée.';
      h.style.color = '';
    } else updYtHint(t, h);
    return;
  }
  if (t.id === 'q' && !t.dataset.sp) {
    // mode Artistes (la recherche des chansons passe par songPicker, js/31-filtres.js)
    S.q = t.value;
    S.limit = 200;
    rSearch();
    return;
  }
  if (t.id === 'imp') {
    impPreview();
    return;
  }
  if (['it', 'ia', 'ic'].includes(t.id)) {
    impEd[t.id[1]] = true;
    if (t.id === 'ia') return;
    return;
  }
  if (S.view !== 'edit' || !E) return;
  if (t.id === 'etx') {
    E.text = t.value;
    E.dirty = !!E.dirty0 || t.value !== E.text0;
    autosize(t);
    return;
  }
  if (t.dataset.f) {
    typingSnap();
    const f = t.dataset.f;
    let v = t.value;
    if (['capo', 'bpm', 'sig'].includes(f)) v = parseInt(v, 10) || 0;
    if (f === 'capo') v = clamp(v, 0, 12);
    E.draft[f] = v;
    if (f === 'title') $('#ett').textContent = v || 'Nouvelle chanson';
    if (f === 'src') {
      // détection automatique : un lien Ultimate Guitar, Chordie ou La Boîte à chansons choisit la source
      const k = srcSiteOf(v);
      if (k && E.draft.srcType !== k) {
        E.draft.srcType = k;
        $('#fsrc').value = k;
        $('#fsrcn').hidden = true;
      }
    }
    if (f === 'srcType') {
      $('#fsrcu').hidden = !SRC_URL_TYPES.includes(v);
      $('#fsrcn').hidden = v !== 'ext';
    }
    return;
  }
  if (t.dataset.pf === 'name') {
    typingSnap();
    E.draft.parts[+t.dataset.pi].name = t.value.slice(0, 40);
    return;
  }
  if (t.classList.contains('lt')) onLyricInput(t);
});
document.addEventListener('change', e => {
  const t = e.target;
  if (S.view === 'create' && S.C && t.dataset.cf === 'type') {
    const b = S.C.blocks[+t.dataset.cb],
      old = PT[b.type][0];
    if (!b.name.trim() || b.name.replace(/\s*\d+$/, '') === old) {
      const n =
        t.value === 'couplet'
          ? ' ' + (S.C.blocks.filter(x => x.type === 'couplet' && x !== b).length + 1)
          : '';
      b.name = PT[t.value][0] + n;
    }
    b.type = t.value;
    b.touched = true;
    b.auto = false;
    rBlocks();
    return;
  }
  if (S.view !== 'edit' || !E) return;
  if (t.classList.contains('repin')) {
    const n = Math.round(+t.value);
    const r = t.dataset.r;
    if (!(n >= 2 && n <= 99)) {
      if (t.value) toast('Entre un nombre entre 2 et 99');
      return;
    }
    setTimeout(() => repIn(r, n), 0);
    return;
  }
  if (t.dataset.pf === 'type') {
    const p = E.draft.parts[+t.dataset.pi],
      old = PT[p.type][0];
    mut(() => {
      if (!p.name.trim() || p.name.replace(/\s*\d+$/, '') === old)
        p.name = PT[t.value][0] + (t.value === 'couplet' ? ' 1' : '');
      p.type = t.value;
      cplRenum(E.draft.parts);
      if (t.value === 'solo' && p.kind !== 'staff') {
        const n = partToBars(p, E.draft.sig || 4);
        if (n)
          setTimeout(
            () =>
              toast(plural(n, 'ligne') + ' passée' + (n > 1 ? 's' : '') + ' en grille (annulable avec ↶)'),
            0
          );
      }
    });
  } else if (t.dataset.pf === 't') {
    const p = E.draft.parts[+t.dataset.pi],
      v = parseT(t.value);
    if (Number.isNaN(v)) {
      toast('Minutage : écris par ex. 1:23');
      t.value = fmtT(p.t);
      return;
    }
    const old = p.t;
    if (v !== p.t)
      mut(() => {
        p.t = v;
      }, false);
    t.value = fmtT(v);
    // mode Minutage : ordre vérifié, et décaler la suite d'autant ? (js/41-paroles-synchro.js)
    if (typeof tmMode === 'function' && tmMode()) {
      tmMark();
      if (old != null && v != null && v !== old) tmShiftOffer({ pi: +t.dataset.pi, part: true, d: v - old });
    }
  } else if (t.dataset.f === 'yt' && t.value && !ytId(t.value)) toast('Lien YouTube non reconnu');
  else if (t.dataset.f === 'key') keyChanged(E.keyPrev, t.value.trim());
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('#modal').hidden) {
    e.preventDefault();
    closeModal();
    return;
  }
  if (e.target.id === 'cellv' && e.key === 'Enter') {
    e.preventDefault();
    A.cellok();
    return;
  }
  if (e.target.id === 'stfsymv' && e.key === 'Enter') {
    e.preventDefault();
    A.stfsymok({ dataset: {} });
    return;
  }
  if (e.target.classList && e.target.classList.contains('lt') && E && E.mode === 'lyrics') {
    onLyricKey(e);
    return;
  }
  if (e.key === 'Enter') {
    const id = e.target.id;
    if (id === 'nl') A.newlist();
    else if (id === 'mren') A.mrenok();
    else if (id === 'pkv') {
      e.preventDefault();
      A.pkok();
    }
  }
});
window.addEventListener('resize', setStkH);
document.addEventListener('focusin', e => {
  if (e.target.id === 'fk' && E) E.keyPrev = (E.draft.key || '').trim();
  if (e.target.dataset && e.target.dataset.art) updArt(e.target, true);
});
document.addEventListener('focusout', e => {
  const t = e.target;
  if (t.dataset && t.dataset.art)
    setTimeout(() => {
      if (document.activeElement !== t) {
        const w = t.closest('.artf');
        if (w) $('.arts', w).innerHTML = '';
      }
    }, 250);
});
