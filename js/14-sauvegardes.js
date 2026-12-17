/* ================= Examen des sauvegardes =================
   Android ne laisse pas une page web parcourir ni supprimer les fichiers de Téléchargements :
   l'utilisateur sélectionne lui-même les fichiers (sélection multiple), l'app les compare à son contenu. */
const bkStamp = () => {
  const d = new Date(),
    z = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}h${z(d.getMinutes())}`;
};
const bkCanon = s =>
  JSON.stringify({
    t: s.title,
    a: s.artist,
    k: s.key,
    b: s.bpm,
    g: s.sig,
    y: s.yt,
    r: s.src,
    n: s.notes,
    f: !!s.fav,
    p: s.parts.map(p => ({
      n: p.name,
      y: p.type,
      m: p.mod || '',
      r: p.rep || 0,
      t: p.t,
      st: p.staff || null,
      l: p.lines.map(l => ({
        k: l.k,
        x: l.text,
        c: (l.ch || []).map(c => c.p + c.c),
        b: (l.cells || []).map(c => c.c + c.b),
        o: l.note || '',
        r: l.rep || 0,
        g: l.blk || 0,
        h: l.brep || 0
      }))
    }))
  });
const bkKey = s => norm(s.title || '') + '|' + norm(s.artist || '');
function bkHash(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
function bkParse(name, size, txt) {
  let d;
  try {
    d = JSON.parse(txt);
  } catch (e) {
    return { name, size, err: 'Fichier illisible' };
  }
  if (!d || typeof d !== 'object' || !(d.songs || d.lists))
    return { name, size, err: 'Ce n’est pas une sauvegarde Mélod’Book' };
  const raw = Array.isArray(d.songs) ? d.songs : Object.values(d.songs || {}),
    lists = (Array.isArray(d.lists) ? d.lists : Object.values(d.lists || {})).filter(
      l => l && typeof l.id === 'string'
    );
  const songs = raw.map(normalizeSong).filter(Boolean);
  let at = Date.parse(d.at || '');
  if (!at) {
    const m = name.match(/(\d{4})-(\d{2})-(\d{2})(?:-(\d{2})h(\d{2}))?/);
    if (m) at = new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)).getTime();
  }
  const canon = songs.map(s => [s.id, bkCanon(s)]).sort((a, b) => (a[0] < b[0] ? -1 : 1)),
    hash = bkHash(JSON.stringify(canon) + JSON.stringify(lists.map(l => [l.id, l.name, l.songIds])));
  return { name, size, at: at || 0, songs, lists, hash };
}
function bkDiff(b) {
  const app = [...S.songs.values()],
    byId = new Map(app.map(s => [s.id, s])),
    byKey = new Map(app.map(s => [bkKey(s), s])),
    seen = new Set();
  const missing = [],
    newerBk = [],
    newerApp = [],
    same = [];
  for (const s of b.songs) {
    const a = byId.get(s.id) || byKey.get(bkKey(s));
    if (!a) {
      missing.push(s);
      continue;
    }
    seen.add(a.id);
    if (bkCanon(a) === bkCanon(s)) {
      same.push(s);
      continue;
    }
    ((s.updated || 0) > (a.updated || 0) ? newerBk : newerApp).push({ s, a });
  }
  const added = app.filter(a => !seen.has(a.id));
  const lm = new Map([...S.lists.values()].map(l => [l.id, l]));
  let lMiss = 0,
    lDiff = 0;
  for (const l of b.lists) {
    const a = lm.get(l.id);
    if (!a) lMiss++;
    else if (JSON.stringify(a.songIds) !== JSON.stringify(l.songIds || []) || a.name !== l.name) lDiff++;
  }
  return {
    missing,
    newerBk,
    newerApp,
    same,
    added,
    lMiss,
    lDiff,
    lAdded: [...S.lists.values()].filter(l => !b.lists.some(x => x.id === l.id)).length
  };
}
const fmtSize = n =>
  n > 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' Mo' : Math.max(1, Math.round(n / 1e3)) + ' Ko';
const fmtDate = t =>
  t
    ? new Date(t).toLocaleString('fr-FR', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    : 'date inconnue';
async function bkExamine(files, add) {
  const out = add ? (S.bk || []).slice() : [];
  for (const f of files) {
    if (add && out.some(b => b.name === f.name && b.size === f.size)) continue;
    if (f.size > 2e7) {
      out.push({ name: f.name, size: f.size, err: 'Fichier trop gros' });
      continue;
    }
    out.push(bkParse(f.name, f.size, await f.text()));
  }
  out.sort((a, b) => (b.at || 0) - (a.at || 0));
  const firstOf = new Map();
  out.forEach(b => {
    if (b.err) return;
    b.diff = bkDiff(b);
    if (firstOf.has(b.hash)) b.dupOf = firstOf.get(b.hash);
    else firstOf.set(b.hash, b.name);
  });
  S.bk = out;
  S.bkSel = null;
  S.bkOpen = null;
  S.bkAll = null;
  if (S.view === 'bk') rBk();
  else show('bk');
}
function bkVerdict(b) {
  if (b.err) return ['bad', b.err];
  const d = b.diff;
  if (b.dupOf) return ['old', 'Même contenu que « ' + b.dupOf + ' » : peut être supprimée'];
  const gain = d.missing.length + d.newerBk.length;
  if (!gain && !d.lMiss)
    return d.added.length || d.newerApp.length || d.lAdded
      ? ['old', 'Rien à récupérer, l’app est plus complète : peut être supprimée']
      : ['ok', 'Identique au contenu de l’app'];
  return [
    'keep',
    `Contient ${[d.missing.length ? plural(d.missing.length, 'chanson') + ' absente' + (d.missing.length > 1 ? 's' : '') + ' de l’app' : '', d.newerBk.length ? plural(d.newerBk.length, 'version') + ' plus récente' + (d.newerBk.length > 1 ? 's' : '') : '', d.lMiss ? plural(d.lMiss, 'liste') + ' absente' + (d.lMiss > 1 ? 's' : '') : ''].filter(Boolean).join(', ')} : à garder`
  ];
}
/* Page « Sauvegardes » : tableau comparatif (2 à 5 fichiers), puis le détail d'une sauvegarde choisie */
const BK_CATS = [
  ['missing', '+', 'Absentes de l’app', 'récupérables'],
  ['newerBk', '↑', 'Plus récentes dans la sauvegarde', 'récupérables'],
  ['newerApp', '✎', 'Modifiées depuis dans l’app', 'gardées telles quelles'],
  ['added', '−', 'Ajoutées depuis dans l’app', 'absentes de la sauvegarde'],
  ['same', '=', 'Identiques', '']
];
const bkShort = b =>
  b.at
    ? new Date(b.at).toLocaleString('fr-FR', { day: 'numeric', month: 'short' }) +
      ' · ' +
      new Date(b.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    : b.name.slice(0, 14);
const bkPill = v => ({ keep: 'À garder', old: 'Supprimable', ok: 'Identique', bad: 'Illisible' })[v];
function rBk() {
  const v = $('#v-bk'),
    L = S.bk || [];
  if (!v) return;
  if (!L.length) {
    v.innerHTML = `<button class="btn back" data-a="goback">${ic('back')}Plus</button><h1>Sauvegardes</h1><p class="sm">Aucun fichier examiné.</p><button class="btn acc" data-a="bexam">${ic('search')}Choisir des sauvegardes</button>`;
    return;
  }
  if (S.bkSel == null || !L[S.bkSel])
    S.bkSel = Math.max(
      0,
      L.findIndex(b => !b.err)
    );
  const sel = L[S.bkSel];
  const nm = s => s.title + (s.artist ? ' – ' + s.artist : '');
  /* tableau comparatif */
  const SHORT = {
    missing: 'Absentes de l’app',
    newerBk: 'Plus récentes',
    newerApp: 'Modifiées dans l’app',
    added: 'Ajoutées dans l’app',
    same: 'Identiques'
  };
  const rows = [
    ['Chansons', b => b.songs.length],
    ...BK_CATS.map(([k, s]) => [`<span class="bks">${s}</span>${SHORT[k]}`, b => b.diff[k].length, k])
  ];
  let tab = `<div class="bktw"><table class="bkt"><thead><tr><th></th>${L.map((b, i) => `<th class="${i === S.bkSel ? 'sel' : ''}"><button data-a="bksel" data-i="${i}">${esc(bkShort(b))}<small>${esc(b.name.length > 16 ? b.name.slice(0, 14) + '…' : b.name)}</small><small>${fmtSize(b.size)}</small></button></th>`).join('')}</tr></thead><tbody>`;
  tab += rows
    .map(
      ([l, f, k]) =>
        `<tr><th>${l}</th>${L.map((b, i) => `<td class="${i === S.bkSel ? 'sel' : ''}${!b.err && k && !f(b) ? ' z' : ''}">${b.err ? '—' : f(b)}</td>`).join('')}</tr>`
    )
    .join('');
  tab += `<tr class="vr"><th>Verdict</th>${L.map((b, i) => {
    const [vv] = bkVerdict(b);
    return `<td class="${i === S.bkSel ? 'sel' : ''}"><span class="bkp ${vv}">${bkPill(vv)}</span></td>`;
  }).join('')}</tr></tbody></table></div>`;
  /* détail */
  let det = '';
  if (sel) {
    const [vv, vt] = bkVerdict(sel);
    det = `<h2 class="bkh">Détail d’une sauvegarde</h2>
    <div class="chips bksw">${L.map((b, i) => `<button data-a="bksel" data-i="${i}" class="${i === S.bkSel ? 'on' : ''}">${esc(bkShort(b))}</button>`).join('')}</div>
    <div class="bkd ${vv}"><b class="bkn">${esc(sel.name)}</b><p class="sm" style="margin:2px 0 0">${sel.err ? '' : esc(fmtDate(sel.at)) + ' · ' + plural(sel.songs.length, 'chanson') + ' · ' + plural(sel.lists.length, 'liste') + ' · '}${fmtSize(sel.size)}</p><p class="bkv">${esc(vt)}</p></div>`;
    if (!sel.err) {
      const d = sel.diff;
      det += `<div class="bkcats">${BK_CATS.map(([k, s, l, sub]) => {
        const arr = d[k],
          n = arr.length,
          open = S.bkOpen === k && n;
        const all = S.bkAll === k;
        return `<div class="bkcat${open ? ' open' : ''}${n ? '' : ' z'}"><button class="bkrow" data-a="bkcat" data-c="${k}" ${n ? '' : 'disabled'} aria-expanded="${!!open}"><span class="bks">${s}</span><span class="sl">${l}${sub && n ? `<small>${sub}</small>` : ''}</span><b>${n}</b>${n ? ic(open ? 'up' : 'down') : ''}</button>
        ${
          open
            ? `<ul class="bkl">${arr
                .slice(0, all ? arr.length : 15)
                .map(x => `<li>${esc(nm(x.s || x))}</li>`)
                .join(
                  ''
                )}</ul>${n > 15 && !all ? `<button class="lnk bkmore" data-a="bkallc" data-c="${k}">Voir les ${n - 15} autres</button>` : ''}${k === 'newerBk' || k === 'newerApp' ? `<button class="btn bkcmp" data-a="bkcmp" data-c="${k}">${ic('split')}Voir les différences</button>` : ''}`
            : ''
        }</div>`;
      }).join('')}
        ${d.lMiss || d.lDiff || d.lAdded ? `<p class="sm" style="margin:8px 2px 0">Listes : ${d.lMiss} absente${d.lMiss > 1 ? 's' : ''} de l’app, ${d.lDiff} différente${d.lDiff > 1 ? 's' : ''}, ${d.lAdded} ajoutée${d.lAdded > 1 ? 's' : ''} depuis.</p>` : ''}</div>`;
      const gain = d.missing.length + d.newerBk.length + d.lMiss;
      det += `<div class="bkact"><h3>Restaurer depuis cette sauvegarde</h3>
        ${gain ? `<button class="big acc w" data-a="bkget" data-i="${S.bkSel}">Récupérer ce qui manque</button><p class="sm">Ajoute ${[d.missing.length ? plural(d.missing.length, 'chanson') + ' absente' + (d.missing.length > 1 ? 's' : '') : '', d.newerBk.length ? plural(d.newerBk.length, 'version') + ' plus récente' + (d.newerBk.length > 1 ? 's' : '') : '', d.lMiss ? plural(d.lMiss, 'liste') : ''].filter(Boolean).join(', ')}. Rien de ce qui est dans l’app n’est perdu.</p>` : `<p class="sm">Rien à récupérer : l’app contient déjà tout ce que cette sauvegarde apporte.</p>`}
        <div class="bkdanger"><button class="btn dan w" data-a="bkall" data-i="${S.bkSel}">Tout restaurer…</button><p class="sm">Remet toutes les chansons de la sauvegarde telles qu’elles étaient${d.newerApp.length ? `, y compris les ${d.newerApp.length} modifiée${d.newerApp.length > 1 ? 's' : ''} depuis (leur version actuelle reste dans leur historique)` : ''}. Une confirmation est demandée.</p></div></div>`;
    }
  }
  v.innerHTML = `<button class="btn back" data-a="goback">${ic('back')}Plus</button><h1>Sauvegardes</h1>
  <p class="sm" style="margin:4px 0 10px">${plural(L.length, 'fichier')} comparé${L.length > 1 ? 's' : ''} aux ${plural(S.songs.size, 'chanson')} de l’app.</p>
  <div class="row" style="gap:8px;margin-bottom:14px"><button class="btn" data-a="bkadd">${ic('plus')}Ajouter des fichiers</button><button class="btn" data-a="bexam">${ic('refresh')}Nouvelle sélection</button></div>
  ${L.length > 1 ? `<h2 class="bkh">Comparaison</h2>${tab}<p class="sm" style="margin:6px 2px 0">Touche une colonne pour voir son détail.</p>` : ''}
  ${det}
  <div class="bkfoot"><p class="sm">Pour libérer de la place, supprime les fichiers « Supprimable » depuis l’app Fichiers, dossier Téléchargements : une page web n’a pas le droit de supprimer des fichiers de l’appareil.</p><a class="btn w" href="intent:#Intent;action=android.intent.action.VIEW_DOWNLOADS;end">${ic('download')}Ouvrir les téléchargements</a></div>`;
}
function bkPick(add) {
  let f = $('#bfin');
  if (!f) {
    f = document.createElement('input');
    f.type = 'file';
    f.id = 'bfin';
    f.accept = '.json,application/json';
    f.multiple = true;
    f.hidden = true;
    document.body.appendChild(f);
    f.addEventListener('change', e => {
      const fs = [...e.target.files];
      e.target.value = '';
      if (fs.length) bkExamine(fs, f.dataset.add === '1');
    });
  }
  f.dataset.add = add ? '1' : '';
  f.click();
}
async function bkGet(b) {
  const d = b.diff;
  let n = 0;
  for (const s of d.missing) {
    if (S.songs.has(s.id)) s.id = 's' + gid();
    S.songs.set(s.id, s);
    IX.delete(s.id);
    await DB.put('songs', strip(clone(s)));
    n++;
  }
  for (const { s, a } of d.newerBk) {
    await addVersion(clone(a));
    const ns = { ...s, id: a.id, opened: a.opened };
    S.songs.set(a.id, ns);
    IX.delete(a.id);
    await DB.put('songs', strip(clone(ns)));
    n++;
  }
  let nl = 0;
  for (const l0 of b.lists) {
    if (S.lists.has(l0.id) || !/^[\w-]{1,60}$/.test(l0.id)) continue;
    const l = {
      id: l0.id,
      name: String(l0.name || 'Liste').slice(0, 60),
      songIds: (Array.isArray(l0.songIds) ? l0.songIds : []).filter(
        x => typeof x === 'string' && S.songs.has(x)
      ),
      created: +l0.created > 0 ? +l0.created : Date.now(),
      updated: Date.now()
    };
    S.lists.set(l.id, l);
    await DB.put('lists', l);
    nl++;
  }
  toast(`${plural(n, 'chanson')} récupérée${n > 1 ? 's' : ''}${nl ? ' · ' + plural(nl, 'liste') : ''}`);
  S.bk.forEach(x => {
    if (!x.err) x.diff = bkDiff(x);
  });
  rBk();
}
function backupJSON() {
  return JSON.stringify({
    app: 'songbook',
    v: 2,
    at: new Date().toISOString(),
    songs: [...S.songs.values()].filter(s => !s._demo).map(s => strip(s)),
    lists: [...S.lists.values()]
  });
}
async function restoreBackup(txt) {
  let d;
  try {
    d = JSON.parse(txt);
  } catch (e) {
    toast('Ce fichier n’est pas une sauvegarde lisible');
    return;
  }
  const songs = Array.isArray(d.songs) ? d.songs : Object.values(d.songs || {}),
    lists = Array.isArray(d.lists) ? d.lists : Object.values(d.lists || {});
  ask(
    `Importer ${plural(songs.length, 'chanson')} et ${plural(lists.length, 'liste')} ? Les chansons déjà présentes (même identifiant) seront remplacées.`,
    'Importer',
    () => restoreBackupNow(d),
    false
  );
}
async function restoreBackupNow(d, stay) {
  const songs = Array.isArray(d.songs) ? d.songs : Object.values(d.songs || {}),
    lists = Array.isArray(d.lists) ? d.lists : Object.values(d.lists || {});
  let n = 0;
  const byTab = new Map();
  for (const x of S.songs.values()) if (x.src) byTab.set(tabKey(x.src), x.id);
  const remap = {};
  let skip = 0;
  for (const s0 of songs) {
    const s = normalizeSong(s0);
    if (!s) continue;
    if (s.src) {
      const o = byTab.get(tabKey(s.src));
      if (o && o !== s.id) {
        remap[s.id] = o;
        skip++;
        continue;
      }
    }
    S.songs.set(s.id, s);
    IX.delete(s.id);
    await DB.put('songs', strip(clone(s)));
    n++;
  }
  for (const l0 of lists) {
    if (!l0 || typeof l0.id !== 'string' || !/^[\w-]{1,60}$/.test(l0.id)) continue;
    const l = {
      id: l0.id,
      name: String(l0.name || 'Liste').slice(0, 60),
      songIds: Array.isArray(l0.songIds)
        ? l0.songIds.filter(x => typeof x === 'string').map(x => remap[x] || x)
        : [],
      created: +l0.created > 0 ? +l0.created : Date.now(),
      updated: Date.now()
    };
    S.lists.set(l.id, l);
    await DB.put('lists', l);
  }
  toast(
    plural(n, 'chanson') +
      ' importée' +
      (n > 1 ? 's' : '') +
      (skip ? ' · ' + skip + ' déjà présente' + (skip > 1 ? 's' : '') : '')
  );
  if (!stay) show('search');
}
