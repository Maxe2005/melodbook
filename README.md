# Mon songbook

App de grilles d'accords hors ligne (PWA) : import depuis Ultimate Guitar, transposition, éditeur d'accords à la syllabe, parties avec navigation, métronome, vidéo YouTube minutée, listes, historique, export PDF.

**Ouvrir l'app : https://maxe2005.github.io/songbook/**

Les chansons sont enregistrées sur l'appareil (IndexedDB) : ce dépôt ne contient que le code.
Détails, installation et format des fichiers : [LISEZMOI.md](LISEZMOI.md).

## Organisation du code

L'app reste sans outil de compilation : `index.html` charge les feuilles de style et les scripts dans l'ordre.

| Dossier | Contenu |
|---|---|
| `index.html` | Structure des écrans (vues), liens vers CSS et JS |
| `css/01-base.css` … `09-composants.css` | Styles, dans l'ordre de la cascade |
| `js/theme-initial.js` | Applique le thème avant l'affichage (fichier séparé à cause de la CSP) |
| `lib/abcjs-basic-min.js` | abcjs 6.4.4 (licence MIT, `lib/abcjs-LICENSE.md`), chargé avec une empreinte SRI |
| `js/00-noyau.js` | Version (`APPV`), icônes, stockage IndexedDB, état global |
| `js/01-accords.js` | Reconnaissance et transposition des accords |
| `js/02-modele-import-texte.js` | Modèle de chanson, lecture UG / ChordPro, grilles |
| `js/03-rendu.js` | Affichage des lignes, reprises, utilitaires d'interface |
| `js/04-navigation.js` … `08-chanson.js` | Navigation, recherche/artistes, ajout, listes, page chanson |
| `js/09-menus.js` | Briques des menus (tuiles, réglages), menu ⋯ |
| `js/10-editeur.js` | Éditeur (Accords, Paroles, Texte, grilles, groupes) |
| `js/11-analyse.js` | Analyse harmonique |
| `js/12-partitions.js` | Portées (ABC, abcjs, lecture) |
| `js/13-plus-creer.js`, `14-sauvegardes.js` | Page Plus, création, examen des sauvegardes |
| `js/15-actions.js`, `16-evenements.js`, `17-demarrage.js` | Actions des boutons (`data-a`), écouteurs, démarrage |

**Publier une mise à jour :** augmenter `APPV` dans `js/00-noyau.js` et `VERSION` dans `sw.js`.
**Ajouter un fichier :** l'ajouter dans `index.html` et dans la liste `FILES` de `sw.js` (hors ligne).
**Sécurité :** la CSP de `index.html` interdit les scripts en ligne et les domaines non listés. Pour mettre abcjs à jour, remplacer le fichier dans `lib/` et recalculer `ABCJS_SRI` (commande dans `js/12-partitions.js`).
Les fichiers sont formatés avec Prettier (`.prettierrc.json`).
