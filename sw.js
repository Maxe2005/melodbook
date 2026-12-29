// Mélod’Book — service worker : l'app fonctionne sans connexion.
// Change VERSION à chaque mise à jour du code pour forcer le rafraîchissement.
const VERSION = 'melodbook-5.102';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png', './icon-maskable-512.png',
  './lib/abcjs-basic-min.js',
  './lib/jspdf.umd.min.js',
  './lib/svg2pdf.umd.min.js',
  './lib/firebase-app-compat.js',
  './lib/firebase-auth-compat.js',
  './lib/firebase-firestore-compat.js',
  './js/firebase-config.js',
  './js/22-synchro.js',
  './js/23-fusion.js',
  './js/24-diff.js',
  './js/29-guitare.js',
  './js/26-voix.js',
  './js/25-groupe.js',
  './js/27-vues.js',
  './js/30-aide.js',
  './js/31-filtres.js',
  './js/32-stockage.js',
  './js/33-pdf.js',
  './js/34-recherche-texte.js',
  './js/35-copier.js',
  './js/35-propositions.js',
  './js/36-vie-groupe.js',
  './js/37-compte.js',
  './js/38-catalogue.js',
  './js/39-langues.js',
  './js/41-paroles-synchro.js',
  './js/42-jeu.js',
  './js/43-tags.js',
  './js/44-reprises-defilement.js',
  './js/theme-initial.js',
  './css/01-base.css',
  './css/02-recherche.css',
  './css/03-import.css',
  './css/04-listes.css',
  './css/05-chanson.css',
  './css/06-editeur.css',
  './css/07-plus.css',
  './css/08-creer.css',
  './css/09-composants.css',
  './css/10-grand-ecran.css',
  './css/11-lecture.css',
  './css/12-editeur-pc.css',
  './css/13-diff.css',
  './css/14-voix.css',
  './css/15-video.css',
  './css/16-vues.css',
  './css/17-aide.css',
  './css/18-filtres.css',
  './css/19-pdf.css',
  './css/21-perso.css',
  './css/22-copier.css',
  './css/23-vie-groupe.css',
  './css/24-jeu.css',
  './css/25-tags.css',
  './fonts/atkinson-hyperlegible-400.woff2',
  './fonts/atkinson-hyperlegible-700.woff2',
  './fonts/atkinson-hyperlegible-mono-400.woff2',
  './fonts/atkinson-hyperlegible-mono-700.woff2',
  './fonts/fira-mono-400.woff2',
  './fonts/fira-mono-700.woff2',
  './fonts/jetbrains-mono-400.woff2',
  './fonts/jetbrains-mono-700.woff2',
  './fonts/lexend-400.woff2',
  './fonts/lexend-700.woff2',
  './fonts/literata-400.woff2',
  './fonts/literata-700.woff2',
  './css/20-stockage.css',
  './js/00-noyau.js',
  './js/01-accords.js',
  './js/02-modele-import-texte.js',
  './js/03-rendu.js',
  './js/04-navigation.js',
  './js/05-recherche-artistes.js',
  './js/06-ajout-import.js',
  './js/07-listes.js',
  './js/08-chanson.js',
  './js/09-menus.js',
  './js/10-editeur.js',
  './js/11-analyse.js',
  './js/12-partitions.js',
  './js/13-plus-creer.js',
  './js/14-sauvegardes.js',
  './js/15-actions.js',
  './js/16-evenements.js',
  './js/17-demarrage.js',
  './js/18-grand-ecran.js',
  './js/19-lecture.js',
  './js/20-editeur-pc.js',
  './js/21-dossier.js',
  './js/28-video.js',
  './js/affichage-initial.js'];

// Les fichiers sont relus sur le réseau (cache: 'reload') : sinon le cache HTTP du navigateur (10 min sur GitHub Pages)
// pouvait glisser d'anciens fichiers dans la nouvelle version, d'où des mises à jour à moitié faites.
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const ROOT = new URL('./', location).pathname;
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (url.origin !== location.origin) return;
  // sw.js lu par la page : version publiée, toujours sur le réseau (pas de synchro depuis une version périmée, js/22)
  if (url.pathname === ROOT + 'sw.js') return;
  if (req.mode === 'navigate') {
    // index.html vient du même cache que les scripts : la page est toujours d'une seule version.
    // La nouvelle version s'installe à côté puis la page se recharge (js/17-demarrage.js).
    if (url.pathname === ROOT || url.pathname === ROOT + 'index.html')
      e.respondWith(caches.match('./index.html').then(r => r || fetch(req)).catch(() => fetch(req)));
    return;
  }
  e.respondWith(caches.match(req, {ignoreSearch: true}).then(r => r || fetch(req, {cache: 'no-cache'}).then(res => {
    if (res.ok) { const c = res.clone(); caches.open(VERSION).then(x => x.put(req, c)); }
    return res;
  })));
});
