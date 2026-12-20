// Affichage choisi (Plus › Disposition › Type d’affichage) appliqué avant le premier rendu, sans clignotement.
// Fichier séparé et non inline pour respecter la Content-Security-Policy.
try {
  const d = JSON.parse(localStorage.getItem('sb.disp') || '"auto"'),
    w = innerWidth;
  document.documentElement.dataset.lay = ['phone', 'tablet', 'pc'].includes(d)
    ? d
    : w < 700
      ? 'phone'
      : w <= 1100
        ? 'tablet'
        : 'pc';
} catch (e) {}
