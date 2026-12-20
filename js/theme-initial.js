// Applique le thème, les polices et la couleur de surlignage choisis avant l'affichage, pour éviter un flash.
// Fichier séparé (et non script en ligne) pour respecter la CSP de index.html.
try {
  const t = JSON.parse(localStorage.getItem('sb.theme') || '"auto"');
  if (t !== 'auto') document.documentElement.dataset.theme = t;
} catch (e) {}

/* ---------- personnalisation (specs 4.2, 10.2 et 10.3) ----------
   Les tables ci-dessous servent à l'app entière (ce fichier est le premier script chargé). */
/* surlignage : le jaune (défaut, --acc d'origine) n'est pas dans le nuancier : c'est la pastille D (HL_DEF) ; [libellé, fond clair, fond sombre, accords clair, accords sombre] ; contrastes ≥ 4,5 vérifiés */
const HL_DEF = '#ffc94a';
const HL_SET = {
  orange: ['Orange', '#ff9a4a', '#ff9a4a', '#b3430a', '#ffa766'],
  vert: ['Vert', '#6fd08c', '#6fd08c', '#1f7a3d', '#7fdc9a'],
  bleu: ['Bleu', '#6ab7ff', '#6ab7ff', '#1a5fa8', '#8cc8ff'],
  rose: ['Rose', '#ff8fb8', '#ff8fb8', '#b02a63', '#ff9fc4'],
  violet: ['Violet', '#b79bff', '#b79bff', '#6a3fc2', '#c3adff']
};
/* couleurs possibles pour chaque type de partie (le même nuancier pour tous) : [id, libellé, couleur] ;
   c'est l'id qui est gardé dans S.prefs.pc et synchronisé (jamais le code de couleur) */
const PC_SET = [
  ['violet', 'Violet', '#7c6cf0'],
  ['vert', 'Vert', '#2f9a72'],
  ['bleu', 'Bleu', '#2b86c4'],
  ['orange', 'Orange', '#e0822b'],
  ['rose', 'Rose', '#c8487e'],
  ['ocre', 'Ocre', '#a8841c'],
  ['gris', 'Gris', '#7a7f8a'],
  ['rouge', 'Rouge', '#d64545'],
  ['turquoise', 'Turquoise', '#1fa3a3'],
  ['brun', 'Brun', '#9a6a45']
];
/* police du site : attributs data-fr / data-fc / data-fe sur <html> (css/21-perso.css) */
const FONT_KEYS = { fRead: 'fr', fChord: 'fc', fEdit: 'fe' };
function applyPerso(p) {
  const r = document.documentElement;
  for (const k in FONT_KEYS) {
    const v = p && typeof p[k] === 'string' && /^[a-z]{2,4}$/.test(p[k]) && p[k] !== 'sys' ? p[k] : '';
    if (v) r.dataset[FONT_KEYS[k]] = v;
    else delete r.dataset[FONT_KEYS[k]];
  }
  const h = p && HL_SET[p.hl];
  if (h) {
    r.style.setProperty('--acc', `light-dark(${h[1]}, ${h[2]})`);
    r.style.setProperty('--ch', `light-dark(${h[3]}, ${h[4]})`);
  } else {
    r.style.removeProperty('--acc');
    r.style.removeProperty('--ch');
  }
}
try {
  applyPerso(JSON.parse(localStorage.getItem('sb.perso') || '{}'));
} catch (e) {}
