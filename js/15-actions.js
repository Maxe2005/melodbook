/* ---------- actions ---------- */
/* Met à jour la sélection visible du choix de tonalité (modulation) */
function modSync() {
  $$('#modal .modroot button').forEach(x => x.classList.toggle('on', x.dataset.r === S.modR));
  $$('#modal .modq button').forEach(x => x.classList.toggle('on', (x.dataset.v === '1') === !!S.modMi));
}
const A = {
  // 5e onglet du super admin : bascule entre le mode normal et le mode administration (js/04, js/13, js/40)
  admsw: () => (S.adm ? admQuit() : adminOpen()),
  tab: b => {
    if (S.cmp && cmpGuard(() => A.tab(b))) return;
    const v = b.dataset.v;
    if (v === 'lists') {
      if (S.view === 'list') {
        S.curList = null;
        show('lists');
        return;
      }
      if (S.view !== 'lists' && S.curList && S.lists.has(S.curList)) {
        show('list');
        return;
      }
      show('lists');
      return;
    }
    if (v === 'more') {
      // sous-page ouverte : l'onglet Plus ramène à la page principale ; sinon il rouvre la dernière sous-page
      // à la même position de défilement (specs 4.3, 1), sur le modèle de l'onglet Listes
      if (S.view === 'mset') return show('more');
      const k = S.moreSec,
        y = S.moreY || 0;
      show('more');
      if (k && S.view === 'more') {
        S.moreSec = k;
        S.moreRestore = y;
        show('mset');
      }
      return;
    }
    show(v);
  },
  lhome: () => {
    S.curList = null;
    show('lists');
  },
  lopts: () => {
    modal(
      `<h2>${esc((S.lists.get(S.curList) || {}).name || '')}</h2><button class="mi" data-a="lren">${ic('edit')}Renommer la liste</button>${cpDests().length > 1 && (S.lists.get(S.curList) || {}).songIds.length ? `<button class="mi" data-a="cplist">${ic('copy')}Copier ses chansons…</button>` : ''}${(S.lists.get(S.curList) || {}).songIds.length ? `<button class="mi" data-a="tglist">${ic('tag')}Tags sur ses chansons…</button>` : ''}${lmvCan(S.lists.get(S.curList)) ? `<button class="mi" data-a="lmvopen">${ic('right')}Déplacer vers un autre espace…</button>` : ''}${((S.lists.get(S.curList) || {}).songIds || []).some(id => listSong(S.lists.get(S.curList), id)) ? `<button class="mi" data-a="lpdf">${ic('file')}Exporter en PDF</button>` : ''}<button class="mi dan" data-a="ldel">${ic('trash')}Supprimer la liste</button><button class="big w" style="margin-top:12px" data-a="mclose">Fermer</button>`
    );
  },
  ltog: () => {
    S.lbar = !S.lbar;
    rDock();
  },
  goback: () => history.back(),
  goimp: () => {
    resetImport();
    show('import');
  },
  ipaste: async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (!t.trim()) {
        toast('Le presse-papiers est vide');
        return;
      }
      $('#imp').value = t;
      impEd = {};
      impPreview();
    } catch (e) {
      toast('Accès refusé : appuie longuement dans la zone de texte puis « Coller »');
      $('#imp').focus();
    }
  },
  ifile: () => $('#fin').click(),
  gocreate: () => {
    newCreate();
    show('create');
  },
  cstep: b => {
    const C = S.C,
      n = +b.dataset.s;
    if (n === 3) {
      if (!C.title.trim()) {
        C.step = 1;
        rCreate();
        toast('Donne d\u2019abord un titre à la chanson');
        setTimeout(() => {
          const t = $('#cti');
          if (t) t.focus();
        }, 50);
        return;
      }
      if (C.yt && !ytId(C.yt)) {
        C.step = 1;
        rCreate();
        toast('Le lien YouTube n\u2019est pas reconnu');
        return;
      }
      const s = createToSong();
      openEditor(s, true);
      E.mode = 'chords';
      E.fromCreate = true;
      E.cfrom = true;
      rEdit();
      return;
    }
    C.step = n;
    rCreate();
    window.scrollTo(0, 0);
  },
  cpaste: async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (!t.trim()) {
        toast('Le presse-papiers est vide');
        return;
      }
      const ta = $('#ctext');
      ta.value = (ta.value.trim() ? ta.value.replace(/\s+$/, '') + '\n\n' : '') + t;
      S.C.text = ta.value;
      S.C.blocks = splitBlocks(S.C.text, S.C.blocks);
      rBlocks();
    } catch (e) {
      toast('Accès refusé : appuie longuement dans la zone puis « Coller »');
      $('#ctext').focus();
    }
  },
  cinstr: () => {
    modal(
      `<h2>Partie instrumentale</h2>${['intro', 'solo', 'outro', 'pont'].map(t => `<button class="mi" data-a="cinstrok" data-t="${t}">${ic('plus')}${PT[t][0]} (accords)</button>`).join('')}<p class="sm" style="margin:10px 0 4px">Ou avec une partition de piano :</p>${['intro', 'solo', 'outro'].map(t => `<button class="mi" data-a="cinstrok" data-t="${t}" data-staff="1">${ic('music')}${PT[t][0]} sur portée</button>`).join('')}<button class="big w" style="margin-top:12px" data-a="mclose">Annuler</button>`
    );
  },
  cinstrok: b => {
    const t = b.dataset.t,
      C = S.C;
    const at = t === 'intro' ? 0 : C.blocks.length;
    C.blocks.splice(at, 0, { name: PT[t][0], type: t, lines: [], instr: true, at, staff: !!b.dataset.staff });
    closeModal();
    rBlocks();
  },
  cbmenu: b => {
    const i = +b.dataset.i;
    S.cbi = i;
    const C = S.C;
    modal(
      `<h2>${esc(C.blocks[i].name)}</h2><button class="mi" data-a="cbmv" data-w="-1">${ic('up')}Monter</button><button class="mi" data-a="cbmv" data-w="1">${ic('down')}Descendre</button>${i < C.blocks.length - 1 ? `<button class="mi" data-a="cbmerge">${ic('addl')}Fusionner avec la suivante</button>` : ''}<button class="mi" data-a="cbdup">${ic('copy')}Dupliquer</button><button class="mi dan" data-a="cbdel">${ic('trash')}Supprimer</button><button class="big w" style="margin-top:12px" data-a="mclose">Fermer</button>`
    );
  },
  cbmv: b => {
    const C = S.C,
      i = S.cbi,
      j = i + +b.dataset.w;
    if (j < 0 || j >= C.blocks.length) return;
    [C.blocks[i], C.blocks[j]] = [C.blocks[j], C.blocks[i]];
    C.blocks.forEach((x, k) => {
      x.touched = true;
      x.auto = false;
      if (x.instr) x.at = k;
    });
    closeModal();
    rBlocks();
  },
  cbmerge: () => {
    const C = S.C,
      i = S.cbi;
    C.blocks[i].lines = C.blocks[i].lines.concat(C.blocks[i + 1].lines);
    C.blocks[i].touched = true;
    C.blocks[i].auto = false;
    C.blocks.splice(i + 1, 1);
    closeModal();
    rBlocks();
  },
  cbdup: () => {
    const C = S.C,
      i = S.cbi;
    C.blocks.splice(i + 1, 0, { ...clone(C.blocks[i]), touched: true, auto: false });
    closeModal();
    rBlocks();
  },
  cbdel: () => {
    const C = S.C;
    C.blocks.splice(S.cbi, 1);
    closeModal();
    rBlocks();
  },
  kno: () => {
    closeModal();
    S.kchg = null;
  },
  kyes: () => {
    const k = S.kchg;
    closeModal();
    if (!k || !E) return;
    let n = 0;
    mut(() => {
      for (const p of E.draft.parts) {
        if (p.mod) p.mod = trKeyName(p.mod, k.d, k.fl);
        if (p.kind === 'staff') {
          transposeStaff(p.staff, k.d, k.fl);
          continue;
        }
        for (const l of p.lines) {
          l.ch = l.ch.map(c => {
            if (!CH.test(c.c)) return c;
            n++;
            return { ...c, c: trChord(c.c, k.d, k.fl) };
          });
          trCells(l, k.d, k.fl);
        }
      }
      E.draft.fl = E.draft.fl0 = k.fl;
    });
    S.kchg = null;
    toast(plural(n, 'accord') + ' transposé' + (n > 1 ? 's' : '') + ' en ' + k.to);
  },
  nofc: () => {
    E.fromCreate = false;
    rEditBody();
  },
  pcopy: () => {
    const pi = S.pm,
      ps = E.draft.parts,
      t = ps[pi];
    const others = ps
      .map((p, i) => ({ p, i }))
      .filter(x => x.i !== pi)
      .sort((a, b) => (b.p.type === t.type) - (a.p.type === t.type));
    modal(
      `<h2>Copier les accords de…</h2><p class="sm" style="margin-bottom:8px">Les accords sont recopiés ligne par ligne, à la même position, sur « ${esc(t.name)} ».</p>${others.map(x => `<button class="mi" data-a="pcopyfrom" data-i="${x.i}"><span style="color:${pcol(x.p)}">${ic('copy')}</span>${esc(x.p.name)} <span class="sm">· ${x.p.lines.reduce((n, l) => n + l.ch.length, 0)} accords</span></button>`).join('')}<button class="big w" style="margin-top:12px" data-a="mclose">Annuler</button>`
    );
  },
  pcopyfrom: b => {
    const src = E.draft.parts[+b.dataset.i],
      tgt = E.draft.parts[S.pm];
    closeModal();
    let n = 0;
    mut(() => {
      tgt.lines.forEach((tl, i) => {
        const sl = src.lines[i];
        if (!sl || tl.k !== 'l') return;
        tl.ch = sl.ch.map(c => ({ ...c }));
        n += tl.ch.length;
        const mx = tl.ch.length ? Math.max(...tl.ch.map(c => c.p)) : -1;
        if (tl.text.length < mx + 1) tl.text = tl.text.padEnd(mx + 1, ' ');
      });
      if (src.lines.length > tgt.lines.length && !tgt.lines.some(l => l.text.trim()))
        tgt.lines = src.lines.map(l => ({ ...clone(l), id: 'l' + gid() }));
    });
    toast(plural(n, 'accord') + ' copié' + (n > 1 ? 's' : ''));
  },
  iblank: () => {
    const s = emptySong();
    s.parts = [{ ...newPart('Couplet 1', 'couplet'), lines: [newLine('')] }];
    openEditor(s, true);
    infoShow();
  },
  isample: () => {
    if (S.view !== 'import') {
      resetImport();
      show('import');
    }
    $('#imp').value = SAMPLE;
    impEd = {};
    impPreview();
  },
  ibulk: async () => {
    const list = S.bulk || [];
    if (!list.length) return;
    let n = 0;
    const seen = {};
    for (const x of S.songs.values()) {
      const k = akey(x.artist) + '|' + norm(x.title);
      seen[k] = (seen[k] || 0) + 1;
    }
    for (const l of list) {
      const u = ugFromUrl(l);
      if (!u) continue;
      const dk = akey(u.artist) + '|' + norm(u.title);
      seen[dk] = (seen[dk] || 0) + 1;
      if (seen[dk] > 1) u.title += ' (version ' + seen[dk] + ')';
      const s = emptySong();
      Object.assign(s, {
        title: u.title,
        artist: u.artist,
        src: /^https:/.test(u.url) ? u.url : '',
        parts: finishParts([])
      });
      await saveSong(s);
      n++;
    }
    S.bulk = null;
    resetImport();
    toast(plural(n, 'chanson') + ' créée' + (n > 1 ? 's' : '') + ' : complète-les une par une');
    // les nouvelles chansons ont une grille à compléter : filtre « Grille à compléter : avec »
    sfSearch().grid = 1;
    savePrefs();
    S.artist = null;
    S.smode = 'songs';
    S.q = '';
    show('search');
  },
  fillpaste: async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (!t.trim()) {
        toast('Le presse-papiers est vide');
        return;
      }
      fillSong(t);
    } catch (e) {
      toast('Accès refusé : colle le texte dans la zone ci-dessous');
      const ta = $('#fillta');
      if (ta) ta.focus();
    }
  },
  fillsave: () => fillSong(($('#fillta') || {}).value || ''),
  nexttodo: () => {
    const n = nextTodo(S.cur);
    if (n) openSong(n.id);
    else toast('Toutes les chansons sont complètes');
  },
  isave: async () => {
    if (S.bulk && S.bulk.length) {
      A.ibulk();
      return;
    }
    const raw = $('#imp').value;
    if (!raw.trim()) {
      $('#ierr').textContent = 'Colle d’abord le texte de la grille.';
      return;
    }
    const y = $('#iy').value.trim();
    if (y && !ytId(y)) {
      $('#ierr').textContent = 'Le lien YouTube n\u2019est pas reconnu.';
      $('#iy').focus();
      return;
    }
    const r = parseAny(raw),
      c = parseInt($('#ic').value, 10);
    const s = buildSong(r, {
      title: $('#it').value.trim().slice(0, 120) || r.meta.title || 'Sans titre',
      artist: $('#ia').value.trim().slice(0, 120),
      capo: c > 0 && c <= 12 ? c : 0,
      yt: y || r.meta.yt || ''
    });
    {
      // champ Source : un lien va dans `src`, un texte libre devient la mention de la source
      const sv = $('#isrc').value.trim().slice(0, 500);
      if (/^https:\/\/[^\s"'<>]+$/i.test(sv)) {
        s.src = sv;
        s.srcType = '';
      } else if (sv) {
        s.srcType = 'ext';
        s.srcNote = sv.slice(0, 120);
      }
    }
    await saveSong(s);
    resetImport();
    toast('Chanson enregistrée');
    openSong(s.id);
  },
  keydetect: b => {
    const v = b.dataset.k,
      f = $('#fk');
    const prev = (E.draft.key || '').trim();
    snap();
    E.draft.key = v;
    f.value = v;
    b.remove();
    if (prev) keyChanged(prev, v);
    else E.keyPrev = v;
  },
  smode: b => {
    S.smode = b.dataset.m;
    S.q = '';
    S.limit = 200;
    rSearch();
  },
  artfav: b => {
    const k = b.dataset.k;
    if (!k) return;
    const L = (S.prefs.favArt || []).slice(),
      i = L.indexOf(k);
    if (i >= 0) L.splice(i, 1);
    else if (L.length >= ACCT_FAV_MAX) return toast(ACCT_FAV_MAX + ' artistes favoris au plus');
    else L.push(k);
    S.prefs.favArt = L; // réglage du compte : synchronisé (js/22-synchro.js)
    savePrefs();
    toast(i >= 0 ? 'Retiré des artistes favoris' : 'Ajouté aux artistes favoris');
    rSearch();
  },
  artopen: b => {
    if (b.dataset.k) {
      const R = (S.prefs.recArt || []).filter(x => x !== b.dataset.k);
      R.unshift(b.dataset.k);
      S.prefs.recArt = R.slice(0, 10);
      savePrefs();
    }
    S.artist = b.dataset.k;
    S.smode = 'songs';
    S.q = '';
    S.limit = 200;
    rSearch();
    window.scrollTo(0, 0);
  },
  artfavonly: () => {
    artFavOnly = !artFavOnly;
    rArtists();
  },
  artclear: () => {
    S.artist = null;
    rSearch();
  },
  artgo: b => {
    S.artist = b.dataset.k;
    S.smode = 'songs';
    S.q = '';
    show('search');
  },
  artpick: b => {
    const w = b.closest('.artf'),
      inp = $('input', w);
    inp.value = b.dataset.v;
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    $('.arts', w).innerHTML = '';
    updArt(inp, false);
  },
  open: b => openSong(b.dataset.id),
  favrow: b => {
    const s = S.songs.get(b.dataset.id);
    if (!s) return;
    s.fav = !s.fav;
    saveSong(s);
    rSearch();
  },
  swtab: b => {
    if (b.dataset.id === S.cur) return;
    rememberScroll();
    S.cur = b.dataset.id;
    S.listCtx = null;
    S.tools = false;
    S.annot = false;
    stopScroll();
    metStop();
    closeVideo();
    saveTabs();
    rSong();
    rTools();
    const t = S.tabs.find(x => x.id === S.cur);
    window.scrollTo(0, (t && t.y) || 0);
  },
  cltab: b => closeTab(b.dataset.id),
  pin: () => {
    const t = S.tabs.find(x => x.id === S.cur);
    if (!t) return;
    t.pin = !t.pin;
    if (!t.pin) S.tabs = S.tabs.filter(x => x.pin || x.id === S.cur);
    saveTabs();
    rSong();
    rTools();
    toast(
      t.pin ? 'Gardée de côté : la prochaine chanson s’ouvrira dans un nouvel onglet' : 'Plus gardée de côté'
    );
  },
  fold: b => {
    const id = b.dataset.id,
      y0 = b.getBoundingClientRect().top;
    if (FOLD.has(id)) FOLD.delete(id);
    else FOLD.add(id);
    saveFold();
    if (S.view === 'edit') {
      rEditBody0();
      const m = $('main');
      m.style.minHeight = '';
    } else {
      rSong();
    }
    const nb = $(
      `${S.view === 'edit' ? '#ebody' : '#songc'} .ep [data-a=fold][data-id="${CSS.escape(id)}"], #songc .ph [data-a=fold][data-id="${CSS.escape(id)}"], #ebody .eph [data-a=fold][data-id="${CSS.escape(id)}"]`
    );
    if (nb) {
      const dy = nb.getBoundingClientRect().top - y0;
      if (Math.abs(dy) > 1) window.scrollBy(0, dy);
    }
    if (S.view === 'edit') {
      const any = E.draft.parts.some(p => !FOLD.has(p.id));
      document.querySelectorAll('.erow2 [data-a=foldall], #dock [data-a=foldall]').forEach(fa => {
        fa.innerHTML = ic(any ? 'up' : 'down');
        fa.setAttribute('aria-label', any ? 'Tout replier' : 'Tout déplier');
        fa.title = any ? 'Tout replier' : 'Tout déplier';
      });
    }
  },
  foldall: () => {
    const parts = S.view === 'edit' ? E.draft.parts : (cur() || { parts: [] }).parts;
    const any = parts.some(p => !FOLD.has(p.id));
    parts.forEach(p => (any ? FOLD.add(p.id) : FOLD.delete(p.id)));
    saveFold();
    if (S.view === 'edit') {
      rEdit0();
      window.scrollTo(0, 0);
    } else {
      rSong();
      window.scrollTo(0, 0);
    }
    toast(any ? 'Toutes les parties repliées' : 'Toutes les parties dépliées');
  },
  goto: b => {
    if (S.view === 'edit' && E) {
      const pi = +b.dataset.pi,
        p = E.draft.parts[pi];
      if (!p) return;
      if (FOLD.has(p.id)) {
        FOLD.delete(p.id);
        saveFold();
        rEditBody0();
      }
      const el = $(`#ebody .ep[data-pi="${pi}"]`);
      if (el) {
        const y =
          el.getBoundingClientRect().top +
          window.scrollY -
          ($('.ehead') || { offsetHeight: 0 }).offsetHeight -
          6;
        window.scrollTo({ top: y, behavior: 'smooth' });
        partFlash(el);
      }
      return;
    }
    const s = cur(),
      p = s && s.parts[+b.dataset.pi];
    if (!p) return;
    if (FOLD.has(p.id)) {
      FOLD.delete(p.id);
      saveFold();
      rSong();
    }
    const el = document.getElementById('p-' + p.id);
    if (!el) return;
    if (!flowGoto(el)) {
      const y = el.getBoundingClientRect().top + window.scrollY - $('#stk').offsetHeight - 6;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
    partFlash(el);
  },
  play: b => playAt(b.dataset.t),
  vclose: () => closeVideo(),
  tclose: () => {
    S.tools = false;
    rSong();
    rTools();
  },
  tup: () => {
    const s = cur();
    if (!canTranspose(s)) return;
    s.shift = (s.shift || 0) + 1;
    if (s.shift > 11) s.shift -= 12;
    s.fl = autoFl(s);
    saveSong(s);
    rSong();
    rTools();
  },
  tdown: () => {
    const s = cur();
    if (!canTranspose(s)) return;
    s.shift = (s.shift || 0) - 1;
    if (s.shift < -11) s.shift += 12;
    s.fl = autoFl(s);
    saveSong(s);
    rSong();
    rTools();
  },
  reset: () => {
    const s = cur();
    s.shift = 0;
    s.fl = !!s.fl0;
    saveSong(s);
    closeModal();
    rSong();
    rTools();
    toast('Tonalité d’origine');
  },
  fav: () => {
    const s = cur();
    s.fav = !s.fav;
    saveSong(s);
    rSong();
    rTools();
  },
  fup: () => {
    S.prefs.font = Math.min(30, S.prefs.font + 1);
    savePrefs();
    rSong();
  },
  fdown: () => {
    S.prefs.font = Math.max(12, S.prefs.font - 1);
    savePrefs();
    rSong();
  },
  scroll: () => {
    S.scroll ? stopScroll() : startScroll();
    rTools();
  },
  sup: () => spBump(1),
  sdown: () => spBump(-1),
  spkeep: async () => {
    const s = cur();
    if (!s) return;
    s.spd = spCur(s);
    S.spdT = null;
    await saveSong(s);
    toast('Vitesse retenue pour cette chanson');
    rTools();
  },
  spforget: async () => {
    const s = cur();
    if (!s) return;
    delete s.spd;
    S.spdT = null;
    await saveSong(s);
    toast('Vitesse retenue oubliée');
    rTools();
  },
  met: () => {
    MET.on ? metStop() : metStart();
    rTools();
  },
  bup: () => {
    const s = cur();
    s.bpm = clamp((s.bpm || 100) + 1, 30, 260);
    saveSong(s);
    rTools();
    rMet();
    rSong();
  },
  bdown: () => {
    const s = cur();
    s.bpm = clamp((s.bpm || 100) - 1, 30, 260);
    saveSong(s);
    rTools();
    rMet();
    rSong();
  },
  taptempo: () => tapTempo(),
  smenu: b => {
    const r = b && b.getBoundingClientRect && wide() ? b.getBoundingClientRect() : null;
    songMenu(r ? { x: r.right - 340, y: r.bottom + 4, top: r.top } : null);
  },
  annot: () => {
    closeModal();
    S.annot = !S.annot;
    S.ed = null;
    if (S.annot) {
      S.tools = false;
      stopScroll();
    }
    rSong();
    rTools();
  },
  ledsave: () => {
    const s = cur(),
      ln = s.parts[S.ed.pi].lines[S.ed.li],
      v = $('#led').value.trim();
    ln.note = v.slice(0, 1000);
    S.ed = null;
    saveSong(s);
    rSong();
  },
  leddel: () => {
    const s = cur();
    s.parts[S.ed.pi].lines[S.ed.li].note = '';
    S.ed = null;
    saveSong(s);
    rSong();
  },
  ledx: () => {
    S.ed = null;
    rSong();
  },
  addto: () => addtoModal(),
  mtoggle: b => {
    const l = S.lists.get(b.dataset.id),
      s = S.songs.get(S.addId) || cur();
    if (!l || !s) return;
    // une liste contient des familles (specs 5.0, § 2.5)
    const fam = s.fam || famOf(s.id);
    if (!l.songIds.includes(fam) && listAddOrCopy(l, s, () => S.mdraw && S.mdraw())) return;
    l.songIds = l.songIds.includes(fam) ? l.songIds.filter(x => x !== fam) : [...l.songIds, fam];
    saveList(l);
    S.mdraw && S.mdraw();
  },
  mclose: () => closeModal(),
  golists: () => {
    closeModal();
    A.tab({ dataset: { v: 'lists' } });
  },
  mok: () => {
    const f = S.mfn;
    closeModal();
    f && f();
  },
  edit: () => {
    const s = cur();
    if (s) openEditor(s, false);
  },
  pdf: () => {
    closeModal();
    pdfModal();
  },
  sharesong: async () => {
    closeModal();
    const s = cur(),
      txt = toChordPro(s),
      name = safeName(s.title + (s.artist ? ' - ' + s.artist : '')) + '.cho';
    if (await shareFile(name, txt, s.title)) return;
    try {
      await navigator.share({ title: s.title, text: txt });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
    downloadFile(name, txt);
    toast('Fichier téléchargé : envoie-le à ton ami');
  },
  versions: () => {
    closeModal();
    versionsModal();
  },
  vrest: b => {
    const v = (S.vlist || []).find(x => x.vid === b.dataset.id);
    if (!v) return;
    ask(
      'Restaurer la version du ' +
        dateLong(dfVerAt('l:' + v.vid, v.at)) +
        ' ? La version actuelle sera gardée dans l’historique.',
      'Restaurer',
      async () => {
        const curS = cur();
        await addVersion(curS);
        // la version restaurée garde la place de la chanson (espace, source, verrou) et sa couche personnelle
        const s = normalizeSong({ ...v.snap, ...spKeep(curS) });
        clPersoApply(s, clPersoOf(curS));
        await saveSong(s);
        offRestoLog(s, dfVerAt('l:' + v.vid, v.at));
        rSong();
        toast('Version restaurée');
      },
      false
    );
  },
  vrestc: b => {
    const v = (S.vonl || [])[+b.dataset.i];
    if (!v) return;
    ask(
      'Restaurer la version du ' + dateLong(v.u) + ' ? La version actuelle sera gardée dans l’historique.',
      'Restaurer',
      async () => {
        const curS = cur();
        let snap = null;
        try {
          snap = JSON.parse(v.j);
        } catch (e) {}
        const s = snap && normalizeSong({ ...snap, ...spKeep(curS) });
        if (!s) return toast('Version illisible');
        await addVersion(curS);
        clPersoApply(s, clPersoOf(curS));
        await saveSong(s);
        offRestoLog(s, v.u);
        rSong();
        toast('Version restaurée');
      },
      false
    );
  },
  dupsong: async () => {
    closeModal();
    const s0 = cur(),
      s = clone(strip(s0));
    // dupliquer en nouvelle chanson : une nouvelle famille, perso, sans lien actif ni verrou ; la
    // provenance est gardée (specs 5.0, § 1 et 2.2)
    s.id = 's' + gid();
    s.fam = s.id;
    s.sp = 'me';
    s.from = { s: s0.sp || 'me', id: s0.id, u: +s0.updated || 0 };
    delete s.up;
    delete s.lock;
    s.title += ' (copie)';
    s.created = Date.now();
    await saveSong(s);
    openSong(s.id);
    toast('Copie créée');
  },
  delsong: () => {
    const s = cur(),
      // plusieurs espaces (Perso et au moins un groupe) : la confirmation dit dans lequel la chanson disparaît
      several = inGroup(),
      sn = spName(spaceOf(s)),
      where = isGrp(s)
        ? several
          ? ` de l’espace « ${sn} »`
          : ' du groupe'
        : several
          ? ' de l’espace Perso'
          : '';
    ask(
      isGrp(s)
        ? `Supprimer « ${s.title} »${where} ? Elle disparaîtra pour tous ses membres.`
        : `Supprimer « ${s.title} »${where} ? Cette action est définitive.`,
      'Supprimer',
      async () => {
        const id = s.id,
          fam = s.fam || famOf(id);
        await delSong(id);
        // les listes perdent la famille si plus aucune de ses versions n'est sur l'appareil
        if (![...S.songs.values()].some(x => x.fam === fam))
          for (const l of S.lists.values())
            if (l.songIds.includes(fam)) {
              l.songIds = l.songIds.filter(x => x !== fam);
              saveList(l);
            }
        S.hist = S.hist.filter(h => h.id !== id);
        saveMeta('history', S.hist);
        closeTab(id);
        toast('Chanson supprimée');
        show(S.cur ? 'song' : 'search');
      }
    );
  },
  newlist: b => {
    const n = $('#nl').value.trim();
    if (!n) {
      $('#nl').focus();
      return;
    }
    const l = newList(n, b.dataset.sp && spCanWrite(b.dataset.sp) ? b.dataset.sp : 'me');
    saveList(l);
    $('#nl').value = '';
    S.curList = l.id;
    show('list');
  },
  openlist: b => {
    S.curList = b.dataset.id;
    show('list');
  },
  laddsongs: () => addSongsPage(),
  lplay: () => {
    const l = S.lists.get(S.curList);
    const i = l.songIds.findIndex(id => listSong(l, id));
    if (i >= 0) openSong(listSong(l, l.songIds[i]).id, { id: l.id, idx: i });
  },
  lopen: b => {
    const l = S.lists.get(S.curList),
      i = +b.dataset.i,
      s = listSong(l, l.songIds[i]);
    if (s) openSong(s.id, { id: l.id, idx: i });
  },
  lgo: b => {
    const c = S.listCtx,
      l = S.lists.get(c.id),
      i = +b.dataset.i;
    const pinned = S.tabs.find(t => t.id === S.cur && t.pin),
      s = listSong(l, l.songIds[i]);
    if (!s) return;
    // la version choisie pour chaque chanson reste tant qu'on reste dans la liste (specs 5.0, § 5.3)
    const pick = c.pick;
    openSong(s.id, { id: l.id, idx: i, pick });
    if (pinned) S.listCtx = { id: l.id, idx: i, pick };
  },
  lsmenu: b => {
    const l = S.lists.get(S.curList),
      i = +b.dataset.i,
      so = listSong(l, l.songIds[i]),
      n = l.songIds.length;
    if (!so)
      return modal(
        `<h2>${esc((l.lab || {})[l.songIds[i]] || 'Chanson indisponible')}</h2><p class="sm">${esc(listWhy(l, l.songIds[i]))}</p><button class="mi dan" data-a="lrm" data-i="${i}">${ic('trash')}Retirer de la liste</button><button class="big w" style="margin-top:12px" data-a="mclose">Fermer</button>`
      );
    modal(
      `<h2>${esc(so ? so.title : 'Chanson')}</h2>${i > 0 ? `<button class="mi" data-a="ltop" data-i="${i}">${ic('up')}Monter tout en haut</button>` : ''}${i < n - 1 ? `<button class="mi" data-a="lbot" data-i="${i}">${ic('down')}Descendre tout en bas</button>` : ''}${lgListTile(l, i, so)}<button class="mi dan" data-a="lrm" data-i="${i}">${ic('trash')}Retirer de la liste</button><button class="big w" style="margin-top:12px" data-a="mclose">Fermer</button>`
    );
  },
  ltop: b => {
    const l = S.lists.get(S.curList),
      a = [...l.songIds],
      [id] = a.splice(+b.dataset.i, 1);
    a.unshift(id);
    l.songIds = a;
    saveList(l);
    closeModal();
    rList();
  },
  lbot: b => {
    const l = S.lists.get(S.curList),
      a = [...l.songIds],
      [id] = a.splice(+b.dataset.i, 1);
    a.push(id);
    l.songIds = a;
    saveList(l);
    closeModal();
    rList();
  },
  lrm: b => {
    const l = S.lists.get(S.curList),
      i = +b.dataset.i,
      so = listSong(l, l.songIds[i]);
    ask(
      `Retirer « ${so ? so.title : 'cette chanson'} » de la liste « ${l.name} » ? La chanson reste dans ton Mélod’Book.`,
      'Retirer',
      () => {
        l.songIds = l.songIds.filter((_, j) => j !== i);
        saveList(l);
        rList();
      }
    );
  },
  lren: () => {
    const l = S.lists.get(S.curList);
    modal(
      `<h2>Renommer la liste</h2><input type="text" id="mren" value="${esc(l.name)}"><div class="g2" style="margin-top:14px"><button class="big" data-a="mclose">Annuler</button><button class="big acc" data-a="mrenok">Enregistrer</button></div>`
    );
  },
  mrenok: () => {
    const l = S.lists.get(S.curList),
      n = $('#mren').value.trim();
    if (!n) return;
    l.name = n.slice(0, 60);
    saveList(l);
    closeModal();
    rList();
  },
  ldel: () => {
    const l = S.lists.get(S.curList);
    ask(
      `Supprimer la liste « ${l.name} » ? Les chansons restent dans ton Mélod’Book.`,
      'Supprimer',
      async () => {
        S.lists.delete(l.id);
        await DB.del('lists', l.id);
        S.curList = null;
        show('lists');
      }
    );
  },
  /* éditeur */
  ecancel: () => {
    if (E && E.cfrom && !S.songs.has(E.draft.id)) {
      E.leaving = true;
      E.dirty = false;
      E = null;
      S.C.step = 2;
      show('create');
      return;
    }
    if (E && E.dirty)
      ask('Fermer sans enregistrer tes modifications ?', 'Fermer', () => {
        E.leaving = true;
        E.dirty = false;
        show(S.songs.has(E.draft.id) ? 'song' : 'search');
        E = null;
      });
    else {
      const id = E && E.draft.id;
      E = null;
      show(id && S.songs.has(id) ? 'song' : 'search');
    }
  },
  esave: () => saveEditor(),
  infoopen: () => {
    if (!E) {
      const s = cur();
      if (!s) return;
      openEditor(s, false);
      if (!E) return;
      E.infoOnly = true;
    }
    infoShow();
  },
  infosave: () => {
    E.info = false;
    closeModal();
    saveEditor();
  },
  infocancel: () => {
    E.dirty = false;
    closeModal();
  },
  eundo: () => {
    if (!E.undo.length) return;
    if (E.mode === 'text') applyText();
    E.redo.push(JSON.stringify(E.draft));
    E.draft = JSON.parse(E.undo.pop());
    E.dirty = true;
    if (E.mode === 'text') E.text0 = E.text = toChordPro(E.draft);
    rEdit();
  },
  eredo: () => {
    if (!E.redo.length) return;
    E.undo.push(JSON.stringify(E.draft));
    E.draft = JSON.parse(E.redo.pop());
    E.dirty = true;
    if (E.mode === 'text') E.text0 = E.text = toChordPro(E.draft);
    rEdit();
  },
  emode: b => setMode(b.dataset.m),
  bake: () =>
    mut(() => {
      const d = E.draft;
      for (const p of d.parts) {
        if (p.mod) p.mod = trKeyName(p.mod, d.shift || 0, !!d.fl);
        if (p.kind === 'staff') transposeStaff(p.staff, d.shift || 0, !!d.fl);
      }
      for (const p of d.parts)
        for (const l of p.lines)
          ((l.ch = l.ch.map(c => ({ ...c, c: CH.test(c.c) ? trChord(c.c, d.shift || 0, !!d.fl) : c.c }))),
            trCells(l, d.shift || 0, !!d.fl));
      if (d.key) d.key = songKey(d);
      d.shift = 0;
      d.fl0 = d.fl;
      rEdit();
    }),
  addpart: () =>
    mut(() => {
      const p = newPart('Couplet 1', 'couplet');
      p.lines.push(newLine(''));
      E.draft.parts.push(p);
      cplRenum(E.draft.parts);
    }),
  addline: b => {
    const pi = +b.dataset.pi;
    mut(() => E.draft.parts[pi].lines.push(newLine('')));
    if (E.mode === 'lyrics') focusLine(pi, E.draft.parts[pi].lines.length - 1, 0);
    else pickerOpen(pi, E.draft.parts[pi].lines.length - 1, 0, -1);
  },
  pmenu: b => pmenu(+b.dataset.pi),
  repmenu: b => repMenu(b.dataset.k, +b.dataset.pi, +b.dataset.li),
  rpn: b => repSet(+b.dataset.n),
  rpfull: () => repFull(),
  ptest: () => {
    const p = E.draft.parts[S.pm],
      id = ytId(E.draft.yt);
    closeModal();
    window.open(`https://youtu.be/${id}?t=${p.t}`, '_blank', 'noopener');
  },
  pmv: b => {
    const pi = S.pm,
      j = pi + +b.dataset.w,
      ps = E.draft.parts;
    if (j < 0 || j >= ps.length) return;
    closeModal();
    mut(() => {
      [ps[pi], ps[j]] = [ps[j], ps[pi]];
      cplRenum(ps);
    });
  },
  pins: b => {
    const at = S.pm + +b.dataset.w;
    closeModal();
    const p = newPart('Partie', 'autre');
    p.lines.push(newLine(''));
    mut(() => E.draft.parts.splice(at, 0, p));
    toast('Partie ajoutée : choisis son type (Couplet, Refrain…)');
    const el = $(`#ebody .ep[data-pi="${at}"]`);
    if (el) {
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - edH(), behavior: 'smooth' });
      el.animate &&
        el.animate([{ boxShadow: '0 0 0 3px var(--acc)' }, { boxShadow: '0 0 0 0 transparent' }], {
          duration: 1400
        });
    }
  },
  pdup: () => {
    const pi = S.pm;
    closeModal();
    mut(() => {
      const c = clone(E.draft.parts[pi]);
      c.id = 'p' + gid();
      c.lines.forEach(l => (l.id = 'l' + gid()));
      E.draft.parts.splice(pi + 1, 0, c);
      cplRenum(E.draft.parts);
    });
  },
  pgrid: () => {
    const pi = S.pm,
      sig = E.draft.sig || 4,
      todo = E.draft.parts[pi].lines.filter(
        l => l.k === 'l' && ((l.ch || []).length || isGrid(lineRaw(l)) || isChordLine(l.text || ''))
      );
    closeModal();
    if (!todo.length) {
      toast('Aucune ligne avec des accords à passer en grille');
      return;
    }
    mut(() => todo.forEach(l => lineToBarsLine(l, sig)));
    toast(
      todo.length === 1
        ? '1 ligne passée en grille (annulable)'
        : todo.length + ' lignes passées en grille (annulable)'
    );
  },
  pmerge: () => {
    const pi = S.pm;
    closeModal();
    mut(() => {
      const ps = E.draft.parts;
      ps[pi - 1].lines.push(...ps[pi].lines);
      ps.splice(pi, 1);
      cplRenum(ps);
    });
  },
  pdel: () => {
    const pi = S.pm;
    closeModal();
    mut(() => {
      E.draft.parts.splice(pi, 1);
      if (!E.draft.parts.length) {
        const p = newPart('Couplet 1', 'couplet');
        p.lines.push(newLine(''));
        E.draft.parts.push(p);
      }
      cplRenum(E.draft.parts);
    });
    toast('Partie supprimée (annulable)');
  },
  lmenu: b => lmenu(+b.dataset.pi, +b.dataset.li),
  lkind: b => {
    const { pi, li } = S.lm,
      ln = lineOf(pi, li),
      to = b.dataset.k,
      sig = E.draft.sig || 4;
    if (ln.k === to) return;
    mut(() => {
      const from = ln.k;
      if (to === 'bars') {
        lineToBarsLine(ln, sig);
      } else if (from === 'bars') {
        const cells = ln.cells || [];
        if (to === 'l') {
          let t = '';
          ln.ch = cells.map(c => {
            const p = t.length;
            t += ' '.repeat(c.c.length + 2);
            return { p, c: c.c };
          });
          ln.text = t.replace(/\s+$/, '') || ' ';
        } else {
          ln.text = barsToText(cells, sig, 0);
          ln.ch = [];
        }
        delete ln.cells;
      } else if (to !== 'l') ln.ch = [];
      if (to !== 'l') {
        delete ln.vx;
        delete ln.voice;
      }
      ln.k = to;
    }, false);
    closeModal();
    rEditBody();
  },
  lgrpn: b => {
    const { pi, li } = S.lm,
      ln = lineOf(pi, li),
      n = +b.dataset.n;
    mut(() => {
      if (n > 1) {
        ln.blk = n;
        ln.brep = ln.brep > 1 ? ln.brep : 2;
      } else {
        delete ln.blk;
        delete ln.brep;
      }
    });
    lgrpPage(pi, li);
  },
  lgrpr: b => {
    const { pi, li } = S.lm,
      ln = lineOf(pi, li),
      n = +b.dataset.n;
    mut(() => {
      ln.brep = n;
    });
    lgrpPage(pi, li);
  },
  lgrpgo: b => {
    const { pi } = S.lm;
    lgrpPage(pi, +b.dataset.g);
  },
  lgrpopen: b => {
    const { pi, li } = S.lm;
    S.lmRet = li;
    lgrpPage(pi, +b.dataset.g);
  },
  lgrpback: () => {
    const { pi } = S.lm;
    lmenu(pi, S.lmRet != null ? S.lmRet : S.lm.li);
  },
  lgrpdone: () => {
    closeModal();
  },
  lrep: b => {
    const { pi, li } = S.lm,
      ln = lineOf(pi, li),
      n = +b.dataset.n;
    mut(() => {
      if (n > 1) ln.rep = n;
      else delete ln.rep;
    }, false);
    rLine(pi, li);
    $$('#lrepseg button').forEach(x => x.classList.toggle('on', x === b));
    const ri = $('#lrepseg .repin');
    if (ri) {
      ri.value = '';
      ri.classList.remove('on');
    }
  },
  prep: b => {
    const pi = S.pm,
      p = E.draft.parts[pi],
      n = +b.dataset.n;
    mut(() => {
      if (n > 1) p.rep = n;
      else delete p.rep;
    });
    pmenu(pi);
  },
  addbars: b => {
    const pi = +b.dataset.pi,
      ls = E.draft.parts[pi].lines;
    mut(() => {
      const nl = newLine('', [], 'bars');
      nl.cells = [];
      ls.push(nl);
    });
    cellModal(pi, ls.length - 1, -1);
  },
  cell: b => cellModal(+b.dataset.pi, +b.dataset.li, +b.dataset.ci),
  celluse: b => {
    const C = S.cel;
    C.val = C.opt ? optOn(b.dataset.c) : b.dataset.c;
    const m = optOff(C.val).match(/^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/);
    C.root = m ? m[1] : '';
    C.q = m ? m[2] : '';
    C.bass = (m && m[3]) || '';
    rCell();
  },
  cellroot: b => {
    const C = S.cel;
    C.root = b.dataset.r;
    C.val = compose(C);
    rCell();
  },
  cellq: b => {
    const C = S.cel;
    if (!C.root) {
      toast('Choisis d\u2019abord la note');
      return;
    }
    C.q = b.dataset.q;
    C.val = compose(C);
    rCell();
  },
  cellbass: b => {
    const C = S.cel;
    if (!C.root) {
      toast('Choisis d\u2019abord la note');
      return;
    }
    C.bass = b.dataset.r;
    C.val = compose(C);
    rCell();
  },
  celldur: b => {
    S.cel.b = +b.dataset.b;
    rCell();
  },
  cellok: () => {
    const C = S.cel,
      ln = lineOf(C.pi, C.li),
      v = (C.opt ? optOn : x => x)(normNC((C.val || '').trim().slice(0, 16)));
    if (!v) {
      toast('Choisis un accord');
      return;
    }
    mut(() => {
      ln.cells = ln.cells || [];
      if (C.ci >= 0) ln.cells[C.ci] = { c: v, b: C.b };
      else ln.cells.push({ c: v, b: C.b });
    }, false);
    const { pi, li, ci } = C;
    if (ci < 0) {
      C.ci = -1;
      C.val = '';
      C.root = '';
      C.q = '';
      C.bass = '';
      rLine(pi, li);
      rCell();
      toast(v + ' ajouté · choisis le suivant');
      return;
    }
    closeModal();
    rLine(pi, li);
  },
  cellmv: b => {
    const C = S.cel,
      ln = lineOf(C.pi, C.li),
      j = C.ci + +b.dataset.d;
    if (C.ci < 0 || j < 0 || j >= ln.cells.length) return;
    mut(() => {
      [ln.cells[C.ci], ln.cells[j]] = [ln.cells[j], ln.cells[C.ci]];
    }, false);
    C.ci = j;
    rLine(C.pi, C.li);
    rCell();
  },
  /* coupe la ligne de grille avant l'accord touché : celui-ci et les suivants passent sur une nouvelle ligne juste dessous */
  cellbr: () => {
    const C = S.cel,
      ln = lineOf(C.pi, C.li);
    if (!ln || C.ci < 1 || C.ci >= (ln.cells || []).length) return;
    const { pi, li, ci } = C;
    closeModal();
    mut(() => {
      const nl = newLine('', [], 'bars');
      nl.cells = ln.cells.splice(ci);
      E.draft.parts[pi].lines.splice(li + 1, 0, nl);
    });
    toast('Grille coupée (annulable avec ↶)');
  },
  celldel: () => {
    const C = S.cel,
      ln = lineOf(C.pi, C.li);
    if (C.ci < 0) {
      closeModal();
      return;
    }
    mut(() => {
      ln.cells.splice(C.ci, 1);
    }, false);
    closeModal();
    rLine(C.pi, C.li);
  },
  lmok: () => {
    const { pi, li } = S.lm || {};
    closeModal();
    if (lineOf(pi, li)) rLine(pi, li);
  },
  lins: b => {
    const { pi, li } = S.lm,
      w = +b.dataset.w;
    closeModal();
    mut(() => E.draft.parts[pi].lines.splice(li + w, 0, newLine('')));
    if (E.mode === 'lyrics') focusLine(pi, li + w, 0);
  },
  /* inverse de « Passer à la ligne » : les accords de la ligne de grille s'ajoutent à la fin de la ligne de grille précédente */
  lmerge: () => {
    const { pi, li } = S.lm,
      ls = E.draft.parts[pi].lines,
      ln = ls[li],
      pr = ls[li - 1];
    if (!ln || ln.k !== 'bars' || !pr || pr.k !== 'bars') return;
    closeModal();
    mut(() => {
      pr.cells = (pr.cells || []).concat(ln.cells || []);
      if (ln.note) pr.note = pr.note ? pr.note + '\n' + ln.note : ln.note;
      ls.splice(li, 1);
    });
    toast('Lignes fusionnées (annulable avec ↶)');
  },
  /* ligne d'accords (mal reconnue à l'import) + paroles en dessous → une seule ligne, chaque accord à sa position */
  lmergelyr: () => {
    const { pi, li } = S.lm,
      ls = E.draft.parts[pi].lines,
      ln = ls[li],
      nx = ls[li + 1],
      ch = lineChordsOnly(ln);
    if (!ch || !nx || nx.k !== 'l') return;
    closeModal();
    mut(() => {
      const mx = Math.max(...ch.map(c => c.p));
      if (nx.text.length < mx + 1) nx.text = nx.text.padEnd(mx + 1, ' ');
      nx.ch = nx.ch.concat(ch.map(c => ({ ...c })));
      if (ln.note) nx.note = nx.note ? ln.note + '\n' + nx.note : ln.note;
      ls.splice(li, 1);
    });
    toast('Accords fusionnés avec les paroles (annulable avec ↶)');
  },
  ldup: () => {
    const { pi, li } = S.lm;
    closeModal();
    mut(() => {
      const c = clone(lineOf(pi, li));
      c.id = 'l' + gid();
      E.draft.parts[pi].lines.splice(li + 1, 0, c);
    });
  },
  lmv: b => {
    const { pi, li } = S.lm,
      j = li + +b.dataset.w,
      L = E.draft.parts[pi].lines;
    closeModal();
    if (j < 0 || j >= L.length) return;
    mut(() => {
      [L[li], L[j]] = [L[j], L[li]];
    });
  },
  lsplit: () => {
    const { pi, li } = S.lm;
    closeModal();
    mut(() => {
      const ps = E.draft.parts,
        p = ps[pi];
      const np = newPart('Refrain', 'refrain');
      np.lines = p.lines.splice(li);
      trimPart(p);
      trimPart(np);
      if (!p.lines.length) p.lines.push(newLine(''));
      if (!np.lines.length) np.lines.push(newLine(''));
      ps.splice(pi + 1, 0, np);
      cplRenum(ps);
    });
    toast('Nouvelle partie créée : choisis son type et son nom');
  },
  lclr: () => {
    const { pi, li } = S.lm;
    closeModal();
    mut(() => {
      lineOf(pi, li).ch = [];
    });
  },
  ldel2: () => {
    const { pi, li } = S.lm;
    closeModal();
    mut(() => {
      E.draft.parts[pi].lines.splice(li, 1);
    });
  },
  pksize: b => {
    const d = +b.dataset.d,
      c = S.prefs.pkSize ?? 1;
    let n = d === 0 ? (c + 1) % 3 : clamp(c + d, 0, 2);
    S.prefs.pkSize = n;
    savePrefs();
    rPicker();
    const P = E.pk;
    requestAnimationFrame(() => {
      const el = $(`#ebody .el[data-pi="${P.pi}"][data-li="${P.li}"]`),
        card = $('#modal .card');
      if (!el || !card) return;
      setTimeout(() => {
        const r = el.getBoundingClientRect(),
          limit = window.innerHeight - card.offsetHeight - 24;
        let dy = 0;
        if (r.bottom > limit) dy = r.bottom - limit;
        if (r.top - dy < edH()) dy = r.top - edH();
        if (Math.abs(dy) > 2) window.scrollBy({ top: dy, behavior: 'smooth' });
      }, 220);
    });
  },
  pkl: () => {
    const P = E.pk;
    if (P.p > 0) {
      P.p--;
      rLine(P.pi, P.li);
      rPicker();
    }
  },
  pkr: () => {
    const P = E.pk,
      ln = lineOf(P.pi, P.li);
    if (P.p < ln.text.length) {
      P.p++;
      rLine(P.pi, P.li);
      rPicker();
    }
  },
  pkroot: b => {
    const P = E.pk;
    P.root = b.dataset.r;
    P.val = compose(P);
    rPicker();
  },
  pkq: b => {
    const P = E.pk;
    if (!P.root) {
      toast('Choisis d’abord la note');
      return;
    }
    P.q = b.dataset.q;
    P.val = compose(P);
    rPicker();
  },
  pkbass: b => {
    const P = E.pk;
    if (!P.root) {
      toast('Choisis d’abord la note');
      return;
    }
    P.bass = b.dataset.r;
    P.val = compose(P);
    rPicker();
  },
  pkuse: b => placeChord(b.dataset.c),
  cellopt: () => {
    const C = S.cel;
    C.opt = !C.opt;
    C.val = C.opt ? optOn(C.val) : optOff(C.val);
    rCell();
  },
  pkopt: () => {
    const P = E.pk;
    P.opt = !P.opt;
    P.val = P.opt ? optOn(P.val) : optOff(P.val);
    rPicker();
  },
  pkok: () => placeChord((E.pk.val || '').trim()),
  pkdel: () => {
    const P = E.pk;
    mut(() => {
      lineOf(P.pi, P.li).ch.splice(P.idx, 1);
    }, false);
    const { pi, li } = P;
    if (cpPane() && cpPinned()) {
      // volet épinglé : la lettre reste sélectionnée, sans accord
      Object.assign(P, {
        idx: lineOf(pi, li).ch.findIndex(x => x.p === P.p),
        val: '',
        root: '',
        q: '',
        bass: ''
      });
      rLine(pi, li);
      cpShow(true);
      return;
    }
    pkEnd();
    rLine(pi, li);
  },
  pkmove: () => {
    const P = E.pk;
    E.moving = { pi: P.pi, li: P.li, idx: P.idx };
    pkEnd();
    rEditBody();
  },
  mvcancel: () => {
    E.moving = null;
    rEditBody();
  },
  vtopen: () => openTimer(),
  modedit: b => {
    closeModal();
    modModal(+b.dataset.pi);
  },
  modpick: b => {
    $('#modv').value = b.dataset.k;
    const m = b.dataset.k.match(/^([A-G][#b]?)(m?)$/);
    if (m) {
      const i = IDX[m[1]];
      S.modR = i == null ? null : ROOTS[i];
      S.modMi = !!m[2];
      modSync();
    }
  },
  modroot: b => {
    S.modR = b.dataset.r;
    $('#modv').value = S.modR + (S.modMi ? 'm' : '');
    modSync();
  },
  modq: b => {
    S.modMi = b.dataset.v === '1';
    if (S.modR) $('#modv').value = S.modR + (S.modMi ? 'm' : '');
    modSync();
  },
  moddel: b => {
    const p = E.draft.parts[+b.dataset.pi];
    mut(() => {
      delete p.mod;
    });
    toast('Modulation supprimée');
  },
  modok: () => {
    const pi = S.modPi,
      p = E.draft.parts[pi],
      v = $('#modv').value.trim().replace(/♯/g, '#').replace(/♭/g, 'b'),
      tr = $('#modtr').checked;
    if (!/^[A-G][#b]?m?$/.test(v)) {
      toast('Tonalité non reconnue (ex. Dm, E, F#m)');
      return;
    }
    closeModal();
    const prev = effKey(E.draft, pi - 1),
      d = keyDiff(p.mod || prev, v);
    mut(() => {
      p.mod = v;
      if (tr && d) {
        const m2 = v.match(KEYRE),
          fl = flatKey(m2[1], !!m2[2]);
        for (let i = pi; i < E.draft.parts.length; i++) {
          const q = E.draft.parts[i];
          if (i > pi && q.mod) break;
          if (q.kind === 'staff') {
            transposeStaff(q.staff, d, fl);
            continue;
          }
          for (const l of q.lines) {
            l.ch = l.ch.map(c => (CH.test(c.c) ? { ...c, c: trChord(c.c, d, fl) } : c));
            trCells(l, d, fl);
          }
        }
      }
    });
    toast('Modulation en ' + v + (tr && d ? ' · accords transposés' : ''));
  },
  addstaff: () => {
    const n = E.draft.parts.length;
    mut(() => E.draft.parts.push(newStaffPart('Partition', 'intro')));
    S.stf = stfState(n);
    rEditBody();
    const el = $(`#ebody .ep[data-pi="${n}"]`);
    if (el)
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - edH(), behavior: 'smooth' });
  },
  pinsstaff: () => {
    const at = S.pm + 1;
    closeModal();
    mut(() => E.draft.parts.splice(at, 0, newStaffPart('Partition', 'intro')));
    S.stf = stfState(at);
    rEditBody();
    const el = $(`#ebody .ep[data-pi="${at}"]`);
    if (el)
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - edH(), behavior: 'smooth' });
  },
  stfedit: b => {
    const pi = +b.dataset.pi,
      old = S.stf && S.stf.pi;
    S.stf = stfState(pi);
    if (old != null && old !== pi) rStaffCard(old);
    rStaffCard(pi);
  },
  stfdone: () => {
    const pi = S.stf && S.stf.pi;
    S.stf = null;
    if (pi != null) rStaffCard(pi);
  },
  stftwo: b => {
    const F = S.stf,
      p = E.draft.parts[F.pi],
      two = b.dataset.v === '1';
    if (p.staff.two === two) return;
    mut(() => {
      p.staff.two = two;
    }, false);
    F.v = 'rh';
    F.cur = p.staff.rh.length;
    rStaffCard(F.pi);
  },
  stfv: b => {
    const F = S.stf;
    F.v = b.dataset.v;
    F.cur = E.draft.parts[F.pi].staff[F.v].length;
    F.chordIdx = -1;
    rStaffCard(F.pi);
  },
  stfdur: b => {
    const F = S.stf;
    F.dur = +b.dataset.d;
    F.dot = false;
    F.chordIdx = -1;
    rStaffCard(F.pi);
  },
  stfdot: () => {
    const F = S.stf;
    if (F.dur === 16 || F.dur === 1) {
      toast('Pas de point sur cette durée');
      return;
    }
    F.dot = !F.dot;
    rStaffCard(F.pi);
  },
  stfrest: () => {
    S.stf.chordIdx = -1;
    stfInsert({ p: [], d: stfDur(), t: 0, g: '', tie: false, c: '' });
  },
  stfkey: b => {
    const F = S.stf,
      m = +b.dataset.m;
    playKey(m);
    const v = stfVoice(),
      prev = v[F.cur - 1];
    if (F.chord && F.chordIdx === F.cur - 1 && prev && prev.p.length) {
      mut(() => {
        prev.p = prev.p.includes(m) ? prev.p.filter(x => x !== m) : [...prev.p, m].sort((a, b) => a - b);
        if (!prev.p.length) prev.p = [m];
      }, false);
      rStaffCard(F.pi);
      return;
    }
    stfInsert({ p: [m], d: stfDur(), t: 0, g: '', tie: false, c: '' });
    if (F.chord) F.chordIdx = F.cur - 1;
  },
  stfchord: () => {
    const F = S.stf;
    F.chord = !F.chord;
    F.chordIdx = F.chord && stfVoice()[F.cur - 1] ? F.cur - 1 : -1;
    rStaffCard(F.pi);
  },
  stftie: () => {
    const F = S.stf,
      e = stfVoice()[F.cur - 1];
    if (!e || !e.p.length) {
      toast('Place-toi juste après une note');
      return;
    }
    mut(() => {
      e.tie = !e.tie;
    }, false);
    rStaffCard(F.pi);
  },
  stftri: () => {
    const F = S.stf;
    if (F.tri) {
      F.tri = 0;
    } else {
      F.tri = 3;
      F.trig = 't' + gid();
    }
    rStaffCard(F.pi);
  },
  stfsym: () => stfSymModal(),
  stfsymuse: b => {
    $('#stfsymv').value = b.dataset.c;
  },
  stfsymok: b => {
    const F = S.stf,
      e = stfVoice()[F.cur - 1],
      v = b.dataset.clear ? '' : $('#stfsymv').value.trim().slice(0, 16);
    closeModal();
    if (!e) return;
    mut(() => {
      e.c = v;
    }, false);
    rStaffCard(F.pi);
  },
  stfl: () => {
    const F = S.stf;
    F.cur = Math.max(0, F.cur - 1);
    F.chordIdx = -1;
    rStaffCard(F.pi);
  },
  stfr: () => {
    const F = S.stf;
    F.cur = Math.min(stfVoice().length, F.cur + 1);
    F.chordIdx = -1;
    rStaffCard(F.pi);
  },
  stfdel: () => {
    const F = S.stf;
    if (F.cur < 1) return;
    mut(() => {
      stfVoice().splice(F.cur - 1, 1);
    }, false);
    F.cur--;
    F.chordIdx = -1;
    rStaffCard(F.pi);
  },
  stfchip: b => {
    const F = S.stf;
    F.cur = +b.dataset.i + 1;
    F.chordIdx = -1;
    rStaffCard(F.pi);
  },
  stfoct: b => {
    const F = S.stf;
    F.oct[F.v] = clamp(F.oct[F.v] + +b.dataset.d, 1, 6);
    rStaffCard(F.pi);
  },
  stfplay: b => {
    const p = E.draft.parts[+b.dataset.pi];
    if (!p || staffEmpty(p)) {
      if (staffPlayStop) staffPlayStop();
      toast('La partition est vide');
      return;
    }
    const on = playStaff(p.staff, E.draft.bpm || 90, 0);
    toast(on ? 'Lecture…' : 'Lecture arrêtée');
  },
  stfplayv: b => {
    const s = cur(),
      p = s && s.parts[+b.dataset.pi];
    if (!p) return;
    const on = playStaff(p.staff, s.bpm || 90, s.shift || 0);
    toast(on ? 'Lecture… (touche encore pour arrêter)' : 'Lecture arrêtée');
  },
  stfabc: b => {
    const pi = +b.dataset.pi,
      p = E.draft.parts[pi];
    S.stfabcPi = pi;
    modal(
      `<h2>Texte ABC</h2><p class="sm" style="margin-bottom:8px">Notation musicale en texte. Tu peux coller ici une partition ABC trouvée sur Internet : notes, durées, accords [CEG], liaisons -, triolets (3, chiffrages "Cm", deux voix V:1 / V:2.</p><textarea id="stfabcv" rows="12" spellcheck="false" autocapitalize="off" style="font-family:var(--mono);font-size:14px">${esc(staffAbc(p.staff, stfOpts(E.draft, pi)).abc)}</textarea><div class="g2" style="margin-top:12px"><button class="big" data-a="mclose">Annuler</button><button class="big acc" data-a="stfabcok">Appliquer</button></div>`
    );
  },
  stfabcok: () => {
    const pi = S.stfabcPi,
      p = E.draft.parts[pi],
      r = parseAbc($('#stfabcv').value);
    closeModal();
    if (!r.staff.rh.length && !r.staff.lh.length) {
      toast('Aucune note reconnue dans ce texte');
      return;
    }
    mut(() => {
      p.staff = sanStaff(r.staff);
      p.staff.rh = normVoice(p.staff.rh, E.draft.sig);
      p.staff.lh = normVoice(p.staff.lh, E.draft.sig);
    }, false);
    if (S.stf && S.stf.pi === pi) {
      S.stf.v = 'rh';
      S.stf.cur = p.staff.rh.length;
    }
    rStaffCard(pi);
    toast(
      r.sig && r.sig !== (E.draft.sig || 4)
        ? 'Partition importée (attention : mesure ' +
            r.sig +
            '/4 dans le texte, ' +
            (E.draft.sig || 4) +
            '/4 dans la chanson)'
        : 'Partition importée'
    );
  },
  rpgo: b => {
    rpQuiet(); // pas de retour automatique pendant ce saut (js/44-reprises-defilement.js)
    const k = b.dataset.k,
      n = +b.dataset.n;
    S.rp = S.rp || {};
    const done = S.rp[k] || 0;
    if (done >= n - 1) {
      S.rp[k] = 0;
      b.classList.remove('last');
      b.querySelector('b').textContent = '×' + n;
      b.querySelector('span').textContent = '✓ Reprises terminées';
      if (S.prefs.rpNext !== false) {
        const blk = document.getElementById(b.dataset.tgt);
        let nx = null;
        if (blk) {
          if (blk.classList.contains('part')) {
            nx = blk.nextElementSibling;
            while (nx && !nx.classList.contains('part')) nx = nx.nextElementSibling;
          } else {
            nx = blk.nextElementSibling;
            if (!nx) {
              const sec = blk.closest('.part');
              nx = sec && sec.nextElementSibling;
              while (nx && !nx.classList.contains('part')) nx = nx.nextElementSibling;
            }
          }
        }
        if (nx && flowGoto(nx)) {
          nx.classList.remove('rpflash');
          void nx.offsetWidth;
          nx.classList.add('rpflash');
        } else if (nx) {
          const y =
              nx.getBoundingClientRect().top +
              window.scrollY -
              ($('#stk') || { offsetHeight: 0 }).offsetHeight -
              8,
            sc = $('#songc'),
            need = y + innerHeight - document.documentElement.scrollHeight;
          if (sc && need > 0)
            sc.style.paddingBottom = (parseFloat(sc.style.paddingBottom) || 0) + need + 'px';
          window.scrollTo({ top: y, behavior: 'smooth' });
          nx.classList.remove('rpflash');
          void nx.offsetWidth;
          nx.classList.add('rpflash');
        }
      }
      return;
    }
    S.rp[k] = done + 1;
    const el = document.getElementById(b.dataset.tgt);
    if (!el) return;
    const sl = el.querySelector('.rps') || el;
    if (!flowGoto(sl)) {
      const y =
        sl.getBoundingClientRect().top +
        window.scrollY -
        ($('#stk') || { offsetHeight: 0 }).offsetHeight -
        14;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
    el.classList.remove('rpflash');
    void el.offsetWidth;
    el.classList.add('rpflash');
    const last = S.rp[k] >= n - 1;
    b.classList.toggle('last', last);
    b.querySelector('b').textContent = S.rp[k] + 1 + '/' + n;
    if (last)
      b.querySelector('span').textContent =
        S.prefs.rpNext !== false
          ? 'Dernier passage : touche pour passer à la suite ↓'
          : 'Dernier passage : on continue ↓';
  },
  anopen: () => {
    closeModal();
    S.anSkip = S.anSkip || new Set();
    anModal();
  },
  ankey: async b => {
    const s = cur();
    await addVersion(clone(s));
    s.key = b.dataset.k;
    await saveSong(s);
    rSong();
    rTools();
    toast('Tonalité de base : ' + b.dataset.k);
    anModal();
  },
  anfix: b => anApply(+b.dataset.i),
  anfold: b => {
    const c = b.closest('.ancard'),
      f = !c.classList.contains('fold');
    c.classList.toggle('fold', f);
    b.setAttribute('aria-expanded', !f);
    S.prefs.anFold = { ...(S.prefs.anFold || {}), [b.dataset.f]: f };
    savePrefs();
  },
  ancmp: () => {
    S.anCmp = !S.anCmp;
    anModal();
  },
  anskip: b => {
    const x = S.an && S.an.issues[+b.dataset.i];
    if (x) (S.anSkip = S.anSkip || new Set()).add(x.title + '|' + x.txt);
    anModal();
  },
  anchord: b => {
    const s = cur();
    S.anBack = true;
    S.anBackTo = b.dataset.sec != null ? '#an-sec' + b.dataset.sec : '#an-chords';
    learnModal(showChord(b.dataset.c, s));
  },
  learn: () => {
    closeModal();
    S.learn = !S.learn;
    S.annot = false;
    S.ed = null;
    if (S.learn) {
      S.tools = false;
      stopScroll();
    }
    rSong();
    rTools();
  },
  lchip: b => learnModal(b.dataset.c),
  cplay: () => playChord(false),
  carp: () => playChord(true),
  vtclose: () => closeTimer(),
  vtplay: () => {
    if (!YTP || !YTP.getPlayerState) return;
    const st = YTP.getPlayerState();
    if (st === 1 || st === 3) YTP.pauseVideo();
    else YTP.playVideo();
    setTimeout(tickT, 80);
  },
  vtb: b => {
    if (!YTP || !YTP.seekTo) return;
    YTP.seekTo(Math.max(0, curT() + +b.dataset.d), true);
    setTimeout(tickT, 80);
  },
  vtake: b => {
    if (!YTP) {
      toast('Le lecteur se charge…');
      return;
    }
    const pi = +b.dataset.pi,
      p = E.draft.parts[pi],
      t = Math.floor(curT()),
      old = p.t;
    if (E.mode === 'timing') E.tmSh = null;
    mut(() => {
      p.t = t;
    });
    toast(p.name + ' : ' + fmtT(t));
    if (E.mode === 'timing' && old != null && old !== t) tmShiftOffer({ pi, part: true, d: t - old });
  },
  vseek: b => {
    const p = E.draft.parts[+b.dataset.pi];
    if (!YTP || !YTP.seekTo || p.t == null) return;
    YTP.seekTo(p.t, true);
    YTP.playVideo();
  },
  /* plus */
  clhist: () => {
    ask('Effacer tout l\u2019historique ?', 'Effacer', () => {
      S.hist = [];
      saveMeta('history', S.hist);
      render();
    });
  },
  msec: b => {
    if (b.dataset.k === 'admin') return adminOpen(); // Passer en mode administration (specs 5.5, § 2.1)
    S.moreSec = b.dataset.k;
    show('mset');
  },
  // Pastilles de la recherche (specs 5.13) : depuis Apparence (le retour y ramène) ou depuis le menu ⋯ de la recherche
  pastopen: () => {
    closeModal();
    const dej = S.view === 'mset';
    S.pastFrom = dej ? 'appar' : 'search';
    S.moreSec = 'pastilles';
    show('mset');
    if (dej) history.pushState({ v: 'mset', sec: 'pastilles' }, ''); // show() ne pousse rien si la vue ne change pas
  },
  // sous-pages Polices et Couleurs d'Apparence : le retour y ramène
  appsub: b => {
    S.moreSec = b.dataset.k;
    show('mset');
    history.pushState({ v: 'mset', sec: b.dataset.k }, '');
  },
  pastsw: b => {
    const k = b.dataset.k,
      off = pastOff().filter(x => x && x !== k && pastAll().some(p => p[0] === x));
    if (!pastHid(k)) off.push(k);
    if (off.length)
      S.prefs.pastOff = pastAll()
        .map(p => p[0])
        .filter(x => off.includes(x))
        .join(',');
    else delete S.prefs.pastOff;
    savePrefs();
    rMore();
  },
  pstep: b => {
    const k = b.dataset.k,
      [lo, hi] = PSTEP[k];
    S.prefs[k] =
      k === 'speed'
        ? spNext(S.prefs[k], +b.dataset.d)
        : Math.max(lo, Math.min(hi, S.prefs[k] + +b.dataset.d));
    savePrefs();
    rMore();
  },
  gohist: () => {
    const h = $('#hq');
    if (h) h.value = '';
    show('history');
  },
  shareapp: async () => {
    const url = location.href.replace(/[?#].*$/, '');
    try {
      await navigator.share({
        title: 'Mélod’Book',
        text: 'Mon app de grilles d’accords, à installer sur ton téléphone, ta tablette ou ton ordinateur :',
        url
      });
    } catch (e) {
      if (!(e && e.name === 'AbortError')) A.copyapp();
    }
  },
  copybm: async () => {
    try {
      await navigator.clipboard.writeText(BOOKMARKLET);
      toast('Code copié');
    } catch (e) {
      const r = document.createRange();
      r.selectNodeContents($('#bmk'));
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      toast('Sélectionné : copie-le');
    }
  },
  bexam: () => bkPick(false),
  bkadd: () => bkPick(true),
  bksel: b => {
    S.bkSel = +b.dataset.i;
    S.bkOpen = null;
    S.bkAll = null;
    const y = window.scrollY;
    rBk();
    window.scrollTo(0, y);
  },
  bkcat: b => {
    const c = b.dataset.c;
    S.bkOpen = S.bkOpen === c ? null : c;
    S.bkAll = null;
    const y = window.scrollY;
    rBk();
    window.scrollTo(0, y);
  },
  bkallc: b => {
    S.bkAll = b.dataset.c;
    const y = window.scrollY;
    rBk();
    window.scrollTo(0, y);
  },
  bkget: b => {
    const x = S.bk && S.bk[+b.dataset.i];
    if (x && x.diff) bkGet(x);
  },
  bkall: b => {
    const x = S.bk && S.bk[+b.dataset.i];
    if (!x || x.err) return;
    const d = x.diff;
    ask(
      `Restaurer toute la sauvegarde du ${fmtDate(x.at)} ? Les chansons qu’elle contient remplacent celles de l’app ${d.newerApp.length ? `(chansons modifiées depuis : ${d.newerApp.length} ; leur version actuelle reste dans leur historique des versions)` : ''}. Les chansons ajoutées depuis sont conservées.`,
      'Restaurer',
      async () => {
        for (const { a } of d.newerApp) await addVersion(clone(a));
        await restoreBackupNow({ songs: x.songs, lists: x.lists }, true);
        S.bk.forEach(y => {
          if (!y.err) y.diff = bkDiff(y);
        });
        rBk();
      },
      true
    );
  },
  copyapp: async () => {
    try {
      await navigator.clipboard.writeText(location.href.replace(/[?#].*$/, ''));
      toast('Lien copié');
    } catch (e) {
      toast('Copie impossible : sélectionne le lien');
    }
  },
  bexport: () => {
    const d = bkStamp();
    downloadFile(`melodbook-sauvegarde-${d}.json`, backupJSON(), 'application/json');
    bkMark();
    toast('Sauvegarde exportée dans tes téléchargements');
  },
  bshare: async () => {
    const d = bkStamp();
    const r = await shareFile(`melodbook-sauvegarde-${d}.json`, backupJSON(), 'Sauvegarde Mélod’Book');
    if (!r) A.bexport();
    else if (r !== 'abort') bkMark();
  },
  swreload: () => location.reload(),
  reload: () => {
    try {
      sessionStorage.setItem('sb.resume', S.view === 'mset' ? 'more:' + S.moreSec : 'more');
    } catch (e) {}
    location.reload();
  },
  persist: async () => {
    try {
      const ok = await navigator.storage.persist();
      toast(
        ok
          ? 'Données protégées'
          : 'Le navigateur a refusé : installe l’app sur l’écran d’accueil puis réessaie'
      );
    } catch (e) {
      toast('Non disponible ici');
    }
    rMore();
  },
  /* surlignage (specs 4.2, 10.3) : id du nuancier HL_SET, ou « » pour la couleur par défaut */
  hl: b => {
    const v = b.dataset.v;
    if (HL_SET[v]) S.prefs.hl = v;
    else delete S.prefs.hl;
    savePrefs();
    persoStore();
    rMore();
  },
  /* couleur du mode administration : id de HL_SET ou « jaune » (réglage de l'appareil, js/13) */
  admhl: b => {
    try {
      localStorage.setItem(ADM_HLK, b.dataset.v);
    } catch (e) {}
    admAccApply();
    rMore();
  },
  /* couleur d'un type de partie : l'id d'une couleur du nuancier PC_SET, ou « » pour la couleur par défaut */
  pcl: b => {
    const t = b.dataset.t,
      v = b.dataset.v;
    if (!PT[t]) return;
    const pc = { ...(S.prefs.pc || {}) };
    if (PC_SET.some(x => x[0] === v) && !pcIsDef(t, v)) pc[t] = v;
    else delete pc[t];
    if (Object.keys(pc).length) S.prefs.pc = pc;
    else delete S.prefs.pc;
    savePrefs();
    rMore();
  },
  pref: b => {
    const k = b.dataset.k,
      v = b.dataset.v;
    S.prefs[k] = ['click', 'rpBan', 'rpNext', 'partFlash'].includes(k) ? v === '1' : v;
    if (k === 'gtLvl') S.gtFold = null;
    if (k === 'rpUnfold' || k === 'scMode') rTools();
    if (['rpBan', 'rpUnfold', 'vx', 'gtLvl', 'vxOnly', 'voice', 'lgPref', 'lgSub'].includes(k) && S.cur && cur()) rSong();
    savePrefs();
    if (k === 'theme') {
      if (v === 'auto') delete document.documentElement.dataset.theme;
      else document.documentElement.dataset.theme = v;
      try {
        localStorage.setItem('sb.theme', JSON.stringify(v));
      } catch (e) {}
    }
    if (k === 'timbre') demoTimbre();
    if (k === 'fRead' || k === 'fChord' || k === 'fEdit') persoStore();
    if (k === 'view') {
      applyView();
      if (S.cur && cur()) {
        rSong();
        rTools();
      }
    }
    if (k === 'sbar') applySbar();
    if (k === 'disp') {
      try {
        localStorage.setItem('sb.disp', JSON.stringify(v));
      } catch (e) {}
      applyLayout();
    }
    rMore();
  }
};
/* hauteur de la barre d'onglets du bas (2 px en barre latérale : les panneaux du bas collent au bord) */
function navH() {
  const n = document.getElementById('nav');
  if (!n) return;
  const side = (document.documentElement.dataset.lay || 'phone') !== 'phone';
  document.documentElement.style.setProperty(
    '--navh',
    side ? '2px' : n.getBoundingClientRect().height + 'px'
  );
}
navH();
try {
  new ResizeObserver(navH).observe(document.getElementById('nav'));
} catch (e) {
  addEventListener('resize', navH);
}
function demoTimbre() {
  try {
    MET.ac = MET.ac || new (window.AudioContext || window.webkitAudioContext)();
    const a = MET.ac;
    a.resume();
    const t = a.currentTime + 0.05;
    [60, 64, 67, 72].forEach((m, i) =>
      softNote(a, 440 * Math.pow(2, (m - 69) / 12), t + i * 0.18, 1.2 - i * 0.18, 0.9)
    );
  } catch (e) {}
}
function savePrefs() {
  // chanson visitée : taille, vue… changent pour la visite seulement, rendus à la sortie (visEnd, js/40-admin.js)
  if (S.vis) return;
  saveMeta('prefs', S.prefs);
}
/* versions d'une famille et cible d'enregistrement (AD1) : js/08-chanson.js et js/10-editeur.js */
Object.assign(A, VER_A, TGT_A);
