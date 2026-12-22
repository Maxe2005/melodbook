/* ---------- AJOUT / IMPORT ---------- */
const SAMPLE = `{title: Chemin du port}
{artist: Exemple}
{tempo: 92}

## Intro
[Am]   [F]   [C]   [G]

## Couplet 1
[Am]Le matin se lè[F]ve sur le quai
[C]Les bateaux s'en [G]vont sans un mot
%% Gratter doucement, juste les basses
[Am]Les mouettes tour[F]nent au-dessus
[C]Du vieux phare qui [G]veille là-haut

## Refrain
[F]Et je chan[G]te pour [Am]toi
[F]Sur le che[G]min du [C]port
> (×2)

## Outro
[Am]   [F]   [C]   [G]   [Am]`;
let impEd = {};
function rImportStatic() {}
/* lien UG dans le champ Source : titre et artiste déduits du lien, sans réseau, seulement s'ils sont vides */
function impSrcFill() {
  const u = ugFromUrl($('#isrc').value.trim());
  if (!u) return;
  if (!$('#it').value.trim()) $('#it').value = u.title;
  if (!$('#ia').value.trim()) {
    $('#ia').value = u.artist;
    updArt($('#ia'), false);
  }
}
function impPreview() {
  const raw = $('#imp').value;
  $('#ierr').textContent = '';
  $('#iug').innerHTML = '';
  if (!raw.trim()) {
    $('#ipv').innerHTML = '';
    impSrcFill();
    return;
  }
  const links = ugLinksIn(raw);
  if (links.length >= 2) {
    const have = new Set([...S.songs.values()].map(s => tabKey(s.src)));
    const fresh = links.filter(l => !have.has(tabKey(l)));
    S.bulk = fresh;
    $('#iug').innerHTML =
      `<div class="card2" style="margin-top:12px"><h2>Import en lot</h2><p class="sm">${plural(links.length, 'lien')} Ultimate Guitar détecté${links.length > 1 ? 's' : ''}${links.length - fresh.length ? ` · ${links.length - fresh.length} déjà dans ton Mélod’Book` : ''}. Chaque chanson sera créée avec son titre, son artiste et son lien, marquée « à compléter » : tu colleras ensuite la grille de chacune.</p>
    <ul class="hl" style="margin:8px 0;max-height:40vh;overflow:auto">${fresh
      .slice(0, 300)
      .map(l => {
        const u = ugFromUrl(l);
        return `<li style="padding:6px 0"><span><span class="t1">${esc(u.title)}</span><span class="a1">${esc(u.artist)}${u.kind ? ' · ' + esc(u.kind) : ''}</span></span></li>`;
      })
      .join('')}</ul>
    ${fresh.length ? `<button class="btn acc w" data-a="ibulk">${ic('plus')}Créer ${plural(fresh.length, 'chanson')}</button>` : '<p class="sm">Rien de nouveau à importer.</p>'}</div>`;
    $('#ipv').innerHTML = '';
    return;
  }
  S.bulk = null;
  const r = parseAny(raw),
    us = ugFromUrl($('#isrc').value.trim());
  if (us) {
    r.meta.title = r.meta.title || us.title;
    r.meta.artist = r.meta.artist || us.artist;
  }
  if (r.ug)
    $('#iug').innerHTML =
      `<div class="banner" style="background:var(--s1);color:var(--ink)"><span>Lien Ultimate Guitar reconnu : titre et artiste remplis${r.ug.knownArtist ? ' (artiste déjà dans ton Mélod’Book)' : ''}.${r.empty ? ' Il manque encore la grille : ouvre-la sur Ultimate Guitar, copie le texte et colle-le sous le lien.' : ''}</span>${r.empty && /^https:/.test(r.ug.url) ? `<a class="btn acc" href="${esc(r.ug.url)}" target="_blank" rel="noopener">${ic('ext')}Ouvrir sur Ultimate Guitar</a>` : ''}</div>`;
  if (!impEd.t) $('#it').value = r.meta.title;
  if (!impEd.a) $('#ia').value = r.meta.artist;
  if (!impEd.c) $('#ic').value = r.meta.capo || '';
  if (!impEd.y && r.meta.yt) $('#iy').value = r.meta.yt;
  updArt($('#ia'), document.activeElement === $('#ia'));
  updYtHint($('#iy'), $('#iyh'));
  const s = buildSong(r);
  $('#ipv').innerHTML =
    `<p class="sm" style="margin-top:18px">Aperçu · ${plural(r.parts.length, 'partie')} reconnue${r.parts.length > 1 ? 's' : ''}</p><div class="pv" style="font-size:16px">${bodyHTML(s, { print: true })}</div>`;
}
function resetImport() {
  $('#imp').value = '';
  ['it', 'ia', 'ic', 'iy', 'isrc'].forEach(i => ($('#' + i).value = ''));
  impEd = {};
  $('#ipv').innerHTML = '';
  $('#ierr').textContent = '';
  updArt($('#ia'), false);
  updYtHint($('#iy'), $('#iyh'));
}
async function handleFile(f) {
  if (!f) return;
  if (f.size > 5e6) {
    toast('Fichier trop gros');
    return;
  }
  const txt = await f.text();
  if (/\.json$/i.test(f.name) || /^\s*\{\s*"app"/.test(txt)) {
    restoreBackup(txt);
    return;
  }
  if (S.view !== 'import') show('import');
  $('#imp').value = txt;
  impEd = {};
  impPreview();
}
$('#fin').addEventListener('change', e => {
  handleFile(e.target.files[0]);
  e.target.value = '';
});
