/* ---------- vues : Pianiste, Guitariste, Chanteur (specs 4.0, section 7) ---------- */
/* Réglage S.prefs.view, valable dans toute l'app. C'est un réglage du compte (ACCT, js/22-synchro.js) :
   connecté, il suit l'utilisateur sur ses appareils (users/{uid}/prefs/compte) ; sinon il reste ici.
   - Pianiste (défaut) : l'affichage habituel.
   - Guitariste : comme Pianiste pour l'instant ; diagrammes, capo et niveau arrivent avec la tâche K2.
   - Chanteur : accords masqués sur les paroles (les grilles restent : elles signalent les passages
     instrumentaux), ni tonalité, ni transposition, ni modes Apprendre et Analyser, texte plus grand et
     plus aéré. Ma voix, la note de départ et les portées chantées viennent avec la tâche R2. */
const VIEWS = [
  ['piano', 'Pianiste'],
  ['guitare', 'Guitariste'],
  ['chant', 'Chanteur']
];
const viewOf = () => (VIEWS.some(v => v[0] === S.prefs.view) ? S.prefs.view : 'piano');
const isSinger = () => viewOf() === 'chant';
/* taille du texte en vue Chanteur : un peu plus grande que le réglage (les accords libèrent de la place) */
const songFont = () => (isSinger() ? Math.round(S.prefs.font * 1.12) : S.prefs.font);
const viewHint = v =>
  v === 'chant'
    ? 'Paroles sans accords (les grilles restent), texte plus grand. Ni tonalité, ni transposition, ni modes Apprendre et Analyser.'
    : v === 'guitare'
      ? 'Pour l’instant comme Pianiste : les diagrammes d’accords et le capodastre arrivent bientôt.'
      : 'Accords sur les paroles, transposition, modes Apprendre et Analyser.';
/* pose html[data-view] (styles propres à chaque vue) et quitte ce que la vue n'a plus */
function applyView() {
  const v = viewOf();
  document.documentElement.dataset.view = v;
  if (v === 'chant') {
    S.learn = false;
    document.body.classList.remove('learn');
    if (S.anOpen) closeModal();
  }
}
/* une action réservée aux instrumentistes ne fait rien en vue Chanteur (raccourci, menu resté ouvert…) */
const instrOnly = fn =>
  function () {
    if (isSinger()) return;
    return fn.apply(this, arguments);
  };
for (const k of ['tup', 'tdown', 'acc', 'learn', 'learnall', 'anopen', 'reset'])
  if (A[k]) A[k] = instrOnly(A[k]);
