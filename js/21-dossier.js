/* ---------- dossier de sauvegardes (ordinateur : Chrome, Edge) ----------
   L'API d'accès aux fichiers permet d'écrire les sauvegardes dans un dossier choisi par l'utilisateur.
   Si ce dossier est synchronisé (Google Drive pour ordinateur, OneDrive, Dropbox…), les sauvegardes
   suivent sur les autres appareils sans aucun service en ligne dans l'app.
   Le lien vers le dossier est gardé dans IndexedDB (meta « bkdir ») : { h: handle, at, auto }. */
const FOLDER_OK = typeof window.showDirectoryPicker === 'function';
const BKD = { h: null, at: 0, auto: false, perm: 'prompt', dirty: false, busy: false };
/* date du dernier fichier de sauvegarde (export, partage ou dossier), meta « bkAt » : bas de la page Plus */
let BKAT = 0;
function bkMark() {
  BKAT = Date.now();
  saveMeta('bkAt', BKAT);
  plusFootRefresh();
}
async function bkdLoad() {
  try {
    BKAT = +(await DB.get('meta', 'bkAt')) || 0;
  } catch (e) {}
  if (!FOLDER_OK) return plusFootRefresh();
  try {
    const r = await DB.get('meta', 'bkdir');
    if (r && r.h && r.h.kind === 'directory') {
      BKD.h = r.h;
      BKD.at = +r.at || 0;
      BKD.auto = !!r.auto;
      BKD.perm = await r.h.queryPermission({ mode: 'readwrite' });
      if (BKD.at > BKAT) BKAT = BKD.at; // dossier choisi avant la 4.1
    }
  } catch (e) {}
  plusFootRefresh();
}
const bkdSave = () => DB.put('meta', { h: BKD.h, at: BKD.at, auto: BKD.auto }, 'bkdir').catch(() => {});
async function bkdPerm(ask) {
  if (!BKD.h) return false;
  try {
    BKD.perm = await BKD.h.queryPermission({ mode: 'readwrite' });
    if (BKD.perm !== 'granted' && ask) BKD.perm = await BKD.h.requestPermission({ mode: 'readwrite' });
  } catch (e) {
    BKD.perm = 'denied';
  }
  return BKD.perm === 'granted';
}
async function bkdWrite(name) {
  if (BKD.busy) return false;
  BKD.busy = true;
  try {
    const fh = await BKD.h.getFileHandle(name, { create: true }),
      w = await fh.createWritable();
    await w.write(new Blob([backupJSON()], { type: 'application/json' }));
    await w.close();
    BKD.at = Date.now();
    BKD.dirty = false;
    await bkdSave();
    bkMark();
    return true;
  } catch (e) {
    console.error(e);
    return false;
  } finally {
    BKD.busy = false;
  }
}
/* sauvegarde automatique : un fichier par jour d'utilisation, réécrit au fil de la journée */
async function bkdAuto() {
  if (!BKD.h || !BKD.auto || !BKD.dirty || BKD.perm !== 'granted') return;
  if (Date.now() - BKD.at < 5 * 60e3) return;
  await bkdWrite(`melodbook-auto-${bkStamp().slice(0, 10)}.json`);
}
/* toute écriture de chanson ou de liste marque les données comme modifiées */
{
  const put0 = DB.put.bind(DB),
    del0 = DB.del.bind(DB);
  DB.put = (st, ...a) => {
    if (st === 'songs' || st === 'lists') BKD.dirty = true;
    return put0(st, ...a);
  };
  DB.del = (st, ...a) => {
    if (st === 'songs' || st === 'lists') BKD.dirty = true;
    return del0(st, ...a);
  };
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') bkdAuto();
});
setInterval(bkdAuto, 10 * 60e3);

/* carte « Dossier de sauvegardes » de la page Plus (rien si le navigateur ne le permet pas) */
function bkdCardHTML() {
  if (!FOLDER_OK) return '';
  if (!BKD.h)
    return `<div class="card2" id="bkdcard"><h2>Dossier de sauvegardes</h2><p class="sm">Sur ordinateur, choisis un dossier où l’app enregistre ses sauvegardes. Choisis un dossier synchronisé (Google Drive pour ordinateur, OneDrive…) pour les retrouver sur tes autres appareils.</p><button class="btn acc" style="margin-top:10px" data-a="bkdpick">${ic('folder')}Choisir un dossier</button></div>`;
  const ok = BKD.perm === 'granted';
  return `<div class="card2" id="bkdcard"><h2>Dossier de sauvegardes</h2><p class="sm">Dossier « <b>${esc(BKD.h.name)}</b> » · ${BKD.at ? 'dernière sauvegarde ' + esc(ago(BKD.at)) : 'aucune sauvegarde encore'}</p>
  ${ok ? '' : `<div class="banner" style="margin-top:10px"><span>Le navigateur demande ton accord pour utiliser ce dossier à nouveau.</span><button class="btn acc" data-a="bkdperm">Autoriser</button></div>`}
  <div class="row" style="margin-top:10px"><button class="btn acc" data-a="bkdnow">${ic('download')}Sauvegarder maintenant</button><button class="btn" data-a="bkdexam">${ic('search')}Examiner le dossier</button></div>
  <div class="psets" style="margin-top:14px">${prefBlock(
    'Sauvegarde automatique',
    `<div class="segm"><button data-a="bkdauto" data-v="1" class="${BKD.auto ? 'on' : ''}">Activée</button><button data-a="bkdauto" data-v="0" class="${BKD.auto ? '' : 'on'}">Désactivée</button></div>`,
    'Activée : après une modification, un fichier par jour (melodbook-auto-date.json), écrit quand tu quittes l’app ou toutes les 10 minutes.'
  )}</div>
  <div class="row" style="margin-top:8px"><button class="btn" data-a="bkdpick">${ic('folder')}Changer de dossier</button><button class="btn" data-a="bkdforget">Oublier ce dossier</button></div></div>`;
}
function bkdRefresh() {
  const c = $('#bkdcard');
  if (c) c.outerHTML = bkdCardHTML();
}
Object.assign(A, {
  bkdpick: async () => {
    let h;
    try {
      h = await window.showDirectoryPicker({ id: 'melodbook', mode: 'readwrite' });
    } catch (e) {
      return;
    }
    BKD.h = h;
    BKD.at = 0;
    BKD.perm = 'granted';
    await bkdSave();
    if (await bkdWrite(`melodbook-sauvegarde-${bkStamp()}.json`))
      toast('Dossier choisi, première sauvegarde faite');
    else toast('Écriture impossible dans ce dossier');
    bkdRefresh();
  },
  bkdperm: async () => {
    if (await bkdPerm(true)) toast('Accès au dossier autorisé');
    bkdRefresh();
  },
  bkdnow: async () => {
    if (!(await bkdPerm(true))) {
      bkdRefresh();
      return;
    }
    toast(
      (await bkdWrite(`melodbook-sauvegarde-${bkStamp()}.json`))
        ? 'Sauvegarde enregistrée dans « ' + BKD.h.name + ' »'
        : 'Écriture impossible dans ce dossier'
    );
    bkdRefresh();
  },
  bkdexam: async () => {
    if (!(await bkdPerm(true))) {
      bkdRefresh();
      return;
    }
    const files = [];
    try {
      for await (const [name, fh] of BKD.h.entries())
        if (fh.kind === 'file' && /\.json$/i.test(name)) files.push(await fh.getFile());
    } catch (e) {
      toast('Lecture du dossier impossible');
      return;
    }
    if (!files.length) {
      toast('Aucune sauvegarde .json dans ce dossier');
      return;
    }
    files.sort((a, b) => b.lastModified - a.lastModified);
    if (files.length > 20) toast('Les 20 sauvegardes les plus récentes sont examinées');
    bkExamine(files.slice(0, 20), false);
  },
  bkdauto: async b => {
    BKD.auto = b.dataset.v === '1';
    await bkdSave();
    if (BKD.auto) await bkdPerm(true);
    bkdRefresh();
  },
  bkdforget: () =>
    ask(
      'Oublier ce dossier ? Les fichiers déjà enregistrés restent dans le dossier.',
      'Oublier',
      async () => {
        BKD.h = null;
        BKD.at = 0;
        BKD.auto = false;
        await DB.del('meta', 'bkdir').catch(() => {});
        bkdRefresh();
      },
      false
    )
});
