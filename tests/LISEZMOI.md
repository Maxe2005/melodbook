# Tests (Playwright, hors de l'app publiée)

Servir le dépôt sur le port 8765 (`python3 -m http.server 8765` à la racine), puis :

- `node tests/es1-migration.js` : jeu de données 4.07 (perso seule, groupe seule, commune, deux versions,
  listes mixtes, annotations perso, historique), migré au démarrage puis comparé ; une deuxième exécution
  ne change rien (specs 5.0, § 11 et 14).
- `node tests/es1-synchro.js` : synchro avec l'émulateur Firestore (perso, deux groupes de test, renvois
  perso, adaptation, listes par famille, paquets). Lancer d'abord l'émulateur, dans `tests/emulateur` :
  `firebase emulators:start --only firestore,auth --project demo-melod` (firebase-tools 15 avec Java 21,
  ou 16 avec Java 25). `open.rules` ouvre tout ; avec `firestore.rules` à la place, la partie perso doit
  passer aussi (`ONLY_ME=1`).
