// Applique le thème choisi avant l'affichage, pour éviter un flash de couleurs.
// Fichier séparé (et non script en ligne) pour respecter la CSP de index.html.
try {
  const t = JSON.parse(localStorage.getItem('sb.theme') || '"auto"');
  if (t !== 'auto') document.documentElement.dataset.theme = t;
} catch (e) {}
