/* ---------- PLUS ---------- */
const BOOKMARKLET =
  "javascript:(()=>{const l=[...new Set([...document.querySelectorAll('a[href*=\"/tab/\"]')].map(a=>a.href.split(/[?#]/)[0]).filter(h=>/\\/tab\\/[^/]+\\/[^/]+-\\d+$/.test(h)))];const t=document.createElement('textarea');t.value=l.join('\\n');t.style.cssText='position:fixed;left:8px;right:8px;top:8px;height:55%;z-index:2147483647;font:13px monospace;background:#fff;color:#000;border:2px solid #f5b800';document.body.appendChild(t);t.focus();t.select();try{document.execCommand('copy')}catch(e){}alert(l.length+' liens trouvés. Ils sont copiés (sinon, copie le texte affiché).')})()";
function histRows(list) {
  return list
    .map(h => {
      const s = S.songs.get(h.id);
      if (!s) return '';
      return `<li><button class="o" data-a="open" data-id="${esc(s.id)}"><span class="t1">${esc(s.title)}</span><span class="a1">${esc(s.artist || '—')} · ${esc(ago(h.at))}</span></button></li>`;
    })
    .join('');
}
function rHistory() {
  const v = $('#v-history');
  if (!v.dataset.built) {
    v.dataset.built = 1;
    v.innerHTML = `<button class="btn back" data-a="goback">${ic('back')}Plus</button><h1>Historique</h1>
  <div class="srch" style="margin-top:14px"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS.search}"/></svg><input type="search" id="hq" placeholder="Chercher dans l'historique" autocomplete="off" aria-label="Chercher dans l'historique"></div>
  <p class="sm" id="hcount" style="margin-top:12px"></p><ul class="hl" id="hres"></ul><div id="hfoot"></div>`;
    $('#hq').addEventListener('input', rHistory);
  }
  const q = norm($('#hq').value.trim());
  const all = S.hist.filter(h => S.songs.has(h.id));
  const list = q
    ? all
        .filter(h => {
          const x = ix(S.songs.get(h.id));
          return x.t.includes(q);
        })
        .sort((a, b) => {
          const xa = ix(S.songs.get(a.id)),
            xb = ix(S.songs.get(b.id));
          return qRank(q, xa.nt, xa.na) - qRank(q, xb.nt, xb.na) || b.at - a.at;
        })
    : all;
  $('#hcount').textContent = all.length
    ? q
      ? plural(list.length, 'chanson') + ' sur ' + all.length
      : plural(all.length, 'chanson') + ' ouverte' + (all.length > 1 ? 's' : '') + ' récemment'
    : '';
  $('#hres').innerHTML =
    histRows(list) ||
    `<li class="empty" style="display:block;border:0"><p>${all.length ? 'Aucune chanson ne correspond.' : 'Les chansons que tu ouvres apparaîtront ici.'}</p></li>`;
  $('#hfoot').innerHTML =
    all.length && !q
      ? `<button class="btn" style="margin-top:14px" data-a="clhist">Effacer l'historique</button>`
      : '';
}
/* ---------- CRÉER UNE CHANSON DE ZÉRO ---------- */
const HDR =
  /^\s*\[?\s*(intro|couplet|verse|refrain|chorus|pr[eé][- ]?refrain|pre[- ]?chorus|pont|bridge|solo|interlude|instrumental|outro|fin|coda)\b[^\]\n]{0,20}\]?\s*:?\s*$/i;
function splitBlocks(text, old) {
  const paras = String(text || '')
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
    .map(p =>
      p
        .split('\n')
        .map(l => l.replace(/\s+$/, ''))
        .filter(l => l.trim())
    );
  const out = [];
  for (const lines of paras) {
    if (!lines.length) continue;
    let name = '',
      type = '';
    if (HDR.test(lines[0])) {
      const h = lines
        .shift()
        .replace(/[\[\]:]/g, '')
        .trim();
      name = frName(h);
      type = guessType(h);
    }
    if (!lines.length && !name) continue;
    out.push({ name, type, lines, auto: !name });
  }
  const key = b => norm(b.lines.join('\n'));
  const cnt = {};
  out.forEach(b => {
    if (b.lines.length) {
      const k = key(b);
      cnt[k] = (cnt[k] || 0) + 1;
    }
  });
  const prev = {};
  (old || []).forEach(b => {
    if (!b.auto || b.touched) prev[key(b)] = b;
  });
  out.forEach(b => {
    const p = prev[key(b)];
    if (p && b.auto) {
      b.type = p.type;
      b.name = p.name;
      b.touched = true;
      b.auto = false;
    } else if (!b.type) b.type = b.lines.length && cnt[key(b)] > 1 ? 'refrain' : 'couplet';
  });
  const n = {};
  out.forEach(b => {
    if (!b.name) {
      if (b.type === 'couplet') {
        n.c = (n.c || 0) + 1;
        b.name = 'Couplet ' + n.c;
      } else b.name = PT[b.type][0];
    }
  });
  (old || [])
    .filter(b => b.instr)
    .forEach(b => {
      const i = Math.min(b.at, out.length);
      out.splice(i, 0, b);
    });
  return out;
}
function newCreate() {
  S.C = { step: 1, title: '', artist: '', capo: '', bpm: '', yt: '', text: '', blocks: [] };
}
function rCreate() {
  if (!S.C) newCreate();
  const C = S.C,
    v = $('#v-create');
  const st = [
    ['Infos', '1'],
    ['Paroles et parties', '2'],
    ['Accords', '3']
  ];
  let h = `<button class="btn back" data-a="goback">${ic('back')}Retour</button><h1>Créer une chanson</h1>
  <div class="steps3">${st.map(([l, n], i) => `<button data-a="cstep" data-s="${i + 1}" class="${C.step === i + 1 ? 'on' : C.step > i + 1 ? 'done' : ''}"><b>${n}</b>${l}</button>`).join('')}</div>`;
  if (C.step === 1) {
    h += `<div style="margin:12px 0"><label class="f" for="cti">Titre</label><input type="text" id="cti" value="${esc(C.title)}" placeholder="Titre de la chanson"></div>
    <div class="artf"><label class="f" for="cta">Artiste</label><input type="text" id="cta" data-art="1" autocomplete="off" value="${esc(C.artist)}" placeholder="Choisis un artiste connu ou écris-en un nouveau"><div class="artb"></div><div class="arts"></div></div>
    <div class="f3"><div><label class="f" for="cyt">Vidéo YouTube (facultatif)</label><input type="url" id="cyt" inputmode="url" value="${esc(C.yt)}" placeholder="Colle le lien de la vidéo"></div><div><label class="f" for="cbp">Tempo</label><input type="number" id="cbp" min="30" max="260" inputmode="numeric" value="${esc(C.bpm)}" placeholder="BPM"></div></div>
    <div class="row" style="margin-top:-4px"><a class="btn" data-yts="create" href="https://www.youtube.com/" target="_blank" rel="noopener">${ic('video')}Chercher sur YouTube</a></div><p class="sm" id="cyth" style="margin-top:4px"></p>
    <div class="cfoot"><span></span><button class="btn acc" data-a="cstep" data-s="2">Paroles et parties ${ic('right')}</button></div>`;
  } else if (C.step === 2) {
    h += `<p class="sm" style="margin-bottom:8px">Écris ou colle les paroles. <b>Sépare chaque partie par une ligne vide.</b> Tu peux commencer une partie par « [Refrain] », « Couplet 2 : »… Les parties répétées à l'identique sont reconnues comme refrain.</p>
    <div class="row" style="margin-bottom:8px"><button class="btn" data-a="cpaste">${ic('clip')}Coller</button><button class="btn" data-a="cinstr">${ic('plus')}Partie instrumentale</button></div>
    <textarea id="ctext" placeholder="Premier couplet…&#10;&#10;Refrain…">${esc(C.text)}</textarea>
    <h2 style="margin-top:16px">Structure <span class="sm" id="ccount" style="font-family:var(--sans)"></span></h2><div id="cblocks"></div>
    <div class="cfoot"><button class="btn" data-a="cstep" data-s="1">${ic('back')}Infos</button><button class="btn acc" data-a="cstep" data-s="3">Placer les accords ${ic('right')}</button></div>`;
  }
  v.innerHTML = h;
  if (C.step === 1) {
    updArt($('#cta'), false);
    updYtHint($('#cyt'), $('#cyth'));
  }
  if (C.step === 2) rBlocks();
}
function rBlocks() {
  const C = S.C,
    el = $('#cblocks');
  if (!el) return;
  $('#ccount').textContent = C.blocks.length ? '· ' + plural(C.blocks.length, 'partie') : '';
  el.innerHTML = C.blocks.length
    ? C.blocks
        .map(
          (
            b,
            i
          ) => `<div class="ep" style="--pc:${pcol(b)}"><div class="eph" style="grid-template-columns:minmax(0,1fr) minmax(0,1.2fr) 44px"><select data-cb="${i}" data-cf="type" aria-label="Type de partie">${Object.entries(
            PT
          )
            .map(([k, [n]]) => `<option value="${k}" ${b.type === k ? 'selected' : ''}>${n}</option>`)
            .join(
              ''
            )}</select><input type="text" data-cb="${i}" data-cf="name" value="${esc(b.name)}" aria-label="Nom de la partie"><button class="ib" data-a="cbmenu" data-i="${i}" aria-label="Options de la partie">${ic('dots')}</button></div>
    <p class="cbl">${b.staff ? '<i>Partition de piano : tu l\u2019écriras à l\u2019étape 3.</i>' : b.lines.length ? esc(b.lines.slice(0, 4).join('\n')) + (b.lines.length > 4 ? '\n…' : '') : '<i>Partie instrumentale : tu placeras les accords à l\u2019étape 3.</i>'}</p><p class="sm" style="margin-top:4px">${b.lines.length ? plural(b.lines.length, 'ligne') : ''}</p></div>`
        )
        .join('')
    : '<p class="sm">Les parties apparaîtront ici dès que tu écris les paroles.</p>';
}
function createToSong() {
  const C = S.C;
  const s = emptySong();
  const c = parseInt(C.capo, 10),
    bp = parseInt(C.bpm, 10);
  Object.assign(s, {
    title: C.title.trim().slice(0, 120),
    artist: C.artist.trim().slice(0, 120),
    capo: c > 0 && c <= 12 ? c : 0,
    bpm: bp >= 30 && bp <= 260 ? bp : 0,
    yt: ytId(C.yt) ? C.yt.trim() : ''
  });
  s.parts = C.blocks.map(b => {
    if (b.staff) return newStaffPart(b.name || PT[b.type][0], b.type);
    const p = newPart(b.name || PT[b.type][0], b.type);
    p.lines = b.lines.length ? b.lines.map(l => newLine(l)) : [newLine('    ')];
    return p;
  });
  if (!s.parts.length) {
    const p = newPart('Couplet 1', 'couplet');
    p.lines = [newLine('')];
    s.parts = [p];
  }
  return s;
}
let ctT = 0;

async function rMore() {
  const n = S.songs.size;
  let est = '';
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const e = await navigator.storage.estimate();
      est = ' · ' + (e.usage / 1048576).toFixed(1) + ' Mo utilisés';
    }
  } catch (e) {}
  try {
    if (navigator.storage && navigator.storage.persisted) S.persisted = await navigator.storage.persisted();
  } catch (e) {}
  const url = location.href.replace(/[?#].*$/, '');
  const P = S.prefs;
  $('#v-more').innerHTML = `<div class="top"><h1>Plus</h1></div>
  <div class="card2"><h2><button class="hlink" data-a="gohist">Historique ${ic('right')}</button></h2>${S.hist.length ? `<ul class="hl">${histRows(S.hist.filter(h => S.songs.has(h.id)).slice(0, 3))}</ul>${S.hist.length > 3 ? `<button class="btn" style="margin-top:8px" data-a="gohist">Tout l'historique (${S.hist.filter(h => S.songs.has(h.id)).length})</button>` : ''}` : '<p class="sm">Les chansons que tu ouvres apparaîtront ici.</p>'}</div>
  <details class="card2 fold"><summary><h2>Importer mes favoris UG</h2>${ic('down')}</summary><ol class="steps" style="margin:4px 0 10px">
   <li>Copie le code ci-dessous et crée un favori Chrome nommé <b>liensug</b> dont l'adresse est ce code.</li>
   <li>Sur ultimate-guitar.com, connecté, ouvre « My tabs », choisis « All » et fais défiler jusqu'en bas.</li>
   <li>Tape <b>liensug</b> dans la barre d'adresse et touche le favori : tous les liens sont copiés.</li>
   <li>Ici : Ajouter, colle les liens, puis « Créer les chansons ».</li></ol>
   <div class="url" id="bmk">${esc(BOOKMARKLET)}</div><div class="row"><button class="btn acc" data-a="copybm">${ic('copy')}Copier le code</button><button class="btn" data-a="goimp">${ic('plus')}Coller les liens</button></div></details>
  <div class="card2"><h2>Partager l'app</h2><p class="sm">Envoie ce lien à tes amis : ils installent l'app sur leur téléphone, leur tablette ou leur ordinateur et ont leur propre Mélod’Book. Pour leur envoyer une chanson, utilise « Partager la chanson » dans ses options.</p><div class="url">${esc(url)}</div><div class="row"><button class="btn acc" data-a="shareapp">${ic('share')}Partager le lien</button><button class="btn" data-a="copyapp">${ic('copy')}Copier</button></div></div>
  <div class="card2"><h2>Sauvegarde</h2><p class="sm">${plural(n, 'chanson')} et ${plural(S.lists.size, 'liste')} sur ${DEVICE}${esc(est)}. Exporte un fichier de temps en temps : il contient tout et peut être réimporté ici ou sur un autre appareil.</p>
   <div class="row" style="margin-top:10px"><button class="btn acc" data-a="bexport">${ic('download')}Exporter</button><button class="btn" data-a="bshare">${ic('share')}Partager la sauvegarde</button><button class="btn" data-a="ifile">${ic('upload')}Importer</button></div>
   <button class="btn w" style="margin-top:8px" data-a="bexam">${ic('search')}Examiner des sauvegardes</button>
   <p class="sm" style="margin-top:10px">${S.persisted ? 'Stockage protégé : le navigateur ne videra pas tes données.' : 'Stockage non protégé : le navigateur pourrait libérer l’espace s’il en manque.'}</p>${S.persisted ? '' : `<button class="btn" style="margin-top:8px" data-a="persist">Protéger mes données</button>`}</div>
  ${cloudCardHTML()}
  ${bkdCardHTML()}
  <div class="card2"><h2>Réglages</h2>
   <label class="f">Thème</label><div class="segm">${[
     ['auto', 'Auto'],
     ['light', 'Clair'],
     ['dark', 'Sombre']
   ]
     .map(
       ([k, l]) =>
         `<button data-a="pref" data-k="theme" data-v="${k}" class="${P.theme === k ? 'on' : ''}">${l}</button>`
     )
     .join('')}</div>
   <label class="f">Affichage</label><div class="segm">${DISP.map(
     ([k, l]) =>
       `<button data-a="pref" data-k="disp" data-v="${k}" class="${(P.disp || 'auto') === k ? 'on' : ''}">${l}</button>`
   ).join('')}</div><p class="sm" style="margin-top:-4px">${
     (P.disp || 'auto') === 'auto'
       ? `Automatique : affichage ${DISPFR[autoLayout()]} pour cet écran de ${innerWidth} px de large.`
       : `Affichage ${DISPFR[P.disp]} imposé, quelle que soit la taille de l’écran.`
   }</p>
   <label class="f">Volet Plan et outils</label><div class="segm">${[
     ['right', 'À droite'],
     ['left', 'À gauche']
   ]
     .map(
       ([k, l]) =>
         `<button data-a="pref" data-k="sidePane" data-v="${k}" class="${(P.sidePane || 'right') === k ? 'on' : ''}">${l}</button>`
     )
     .join(
       ''
     )}</div><p class="sm" style="margin-top:-4px">Sur ordinateur, et sur tablette quand le volet est choisi. Touche \\ pour le masquer ou le rouvrir.</p>
   <label class="f">Outils sur tablette</label><div class="segm">${[
     ['auto', 'Auto'],
     ['pane', 'Volet'],
     ['bottom', 'Barre en bas']
   ]
     .map(
       ([k, l]) =>
         `<button data-a="pref" data-k="tabletTools" data-v="${k}" class="${(P.tabletTools || 'auto') === k ? 'on' : ''}">${l}</button>`
     )
     .join(
       ''
     )}</div><p class="sm" style="margin-top:-4px">Auto : volet en paysage, barre du plan en bas en portrait. Barre en bas : touche la chanson pour ouvrir les outils.</p>
   <label class="f">Lecture sur 2 colonnes</label><div class="segm">${[
     ['auto', 'Auto'],
     ['1', '1 colonne'],
     ['2', '2 colonnes']
   ]
     .map(
       ([k, l]) =>
         `<button data-a="pref" data-k="cols" data-v="${k}" class="${(P.cols || 'auto') === k ? 'on' : ''}">${l}</button>`
     )
     .join(
       ''
     )}</div><p class="sm" style="margin-top:-4px">Auto : 2 colonnes sur tablette ou ordinateur tenus en paysage, quand la place le permet.</p>
   <label class="f">Vidéo YouTube</label><div class="segm">${[
     ['embed', 'Lecteur intégré'],
     ['app', 'App YouTube']
   ]
     .map(
       ([k, l]) =>
         `<button data-a="pref" data-k="video" data-v="${k}" class="${P.video === k ? 'on' : ''}">${l}</button>`
     )
     .join('')}</div>
   <label class="f">Application</label><button class="btn" data-a="reload" style="width:100%">Recharger l’app</button><p class="sm" style="margin-top:4px">Utile après une mise à jour. Tes chansons ouvertes en onglets sont conservées.</p>
   <label class="f">Bandeau « Reprendre » en fin de reprise</label><div class="segm">${[
     ['1', 'Affiché'],
     ['0', 'Masqué']
   ]
     .map(
       ([k, l]) =>
         `<button data-a="pref" data-k="rpBan" data-v="${k}" class="${(P.rpBan !== false ? '1' : '0') === k ? 'on' : ''}">${l}</button>`
     )
     .join('')}</div>
   ${
     P.rpBan !== false
       ? `<label class="f">Au dernier passage, un appui sur le bandeau</label><div class="segm">${[
           ['1', 'Fait défiler la suite'],
           ['0', 'Ne fait rien']
         ]
           .map(
             ([k, l]) =>
               `<button data-a="pref" data-k="rpNext" data-v="${k}" class="${(P.rpNext !== false ? '1' : '0') === k ? 'on' : ''}">${l}</button>`
           )
           .join('')}</div>`
       : ''
   }
   <label class="f">Son du métronome</label><div class="segm">${[
     ['1', 'Activé'],
     ['0', 'Coupé']
   ]
     .map(
       ([k, l]) =>
         `<button data-a="pref" data-k="click" data-v="${k}" class="${(P.click ? '1' : '0') === k ? 'on' : ''}">${l}</button>`
     )
     .join('')}</div>
   <label class="f">Son des partitions et accords</label><div class="segm">${[
     ['doux', 'Piano doux'],
     ['epiano', 'Piano électrique'],
     ['feutre', 'Feutré']
   ]
     .map(
       ([k, l]) =>
         `<button data-a="pref" data-k="timbre" data-v="${k}" class="${(P.timbre || 'doux') === k ? 'on' : ''}">${l}</button>`
     )
     .join('')}</div></div>
  <p class="sm" style="text-align:center;margin:20px 0">Mélod’Book ${APPV} · hors ligne · ${CL.user ? 'tes données sont sur ' + DEVICE + ' et synchronisées' : 'tes données restent sur ' + DEVICE}</p>`;
}
