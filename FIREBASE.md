# Synchronisation en ligne (Firebase)

Mélod’Book reste une app locale : les chansons sont d'abord sur l'appareil (IndexedDB) et l'app marche
sans réseau. La synchronisation copie en plus les chansons et les listes de chaque personne dans
Firestore, la base de données de Google, pour les retrouver sur tous ses appareils.

## Configurer le projet Firebase (une fois, environ 15 min)

1. **Créer le projet** sur https://console.firebase.google.com (« Créer un projet », nom `melodbook`).
   Google Analytics est inutile. L'offre gratuite Spark suffit, sans carte bancaire.
2. **Connexion Google** : Authentication › Commencer › Sign-in method › Google › Activer, choisir
   l'e-mail d'assistance, Enregistrer.
3. **Domaine autorisé** : Authentication › Settings › Domaines autorisés › ajouter `maxe2005.github.io`.
4. **Base** : Firestore Database › Créer une base de données, édition Standard, emplacement Europe
   (`eur3` ou `europe-west9`), mode production. L'emplacement ne peut plus être changé ensuite.
5. **Règles** : Firestore › Règles, coller le contenu de [`firestore.rules`](firestore.rules), Publier.
6. **Application Web** : Paramètres du projet › Vos applications › `</>`, surnom `Mélod'Book`, sans
   Firebase Hosting. Recopier le bloc `firebaseConfig` dans [`js/firebase-config.js`](js/firebase-config.js)
   et ajouter `https://<authDomain>` à `frame-src` dans la CSP de `index.html`.

Le bloc de configuration n'est pas secret : il est fait pour être publié. La sécurité vient des règles.

## Fonctionnement

- Plus › Synchronisation › « Se connecter avec Google » (fenêtre Google). La session reste ouverte.
- Deux bibliothèques :
  - **Mes chansons** : `users/{uid}/songs/{id}` et `users/{uid}/lists/{id}`, visibles par soi seul ;
  - **Mélod’IMT** : `groups/melodimt/songs/{id}` et `groups/melodimt/lists/{id}`, partagées par les membres.
- Chaque document vaut `{ j: JSON, u: date de modification, d: supprimée ?, p: date de la version remplacée,
  by: adresse de l'auteur (groupe) }`. Le JSON n'a pas la date (elle est dans `u`) et ses clés sont triées.
- Localement, une chanson ou une liste du groupe porte `grp: 'melodimt'`. Son favori, sa transposition
  (`shift`, `fl`) et sa date d'ouverture restent personnels : ils ne sont jamais envoyés au groupe, et
  les changer n'écrit rien en ligne.
- Pour chaque élément, l'app garde la dernière version connue identique en ligne (meta `cloud`) :
  - seul l'appareil a changé : envoi ;
  - seul l'en-ligne a changé : l'app reprend la version en ligne (l'ancienne va dans l'historique des versions) ;
  - les deux ont changé : la plus récente gagne, l'autre va dans l'historique ; une modification
    l'emporte sur une suppression.
- Les règles refusent une écriture dont `p` ne correspond plus à la version en ligne (une modification
  faite hors ligne pendant qu'un autre appareil écrivait) : l'app compare alors avant de réessayer.
- Le SDK (`lib/firebase-*-compat.js`, 13.5.1, empreintes SRI dans `js/22-synchro.js`) n'est chargé que si
  la synchro est configurée et utilisée.

## Groupe Mélod’IMT

- Le document `groups/melodimt` vaut `{ name, admins: [uid], members: [adresses Gmail en minuscules] }`.
- Plus › Synchronisation › Groupe : « Créer le groupe » (une seule fois ; le créateur devient le seul admin),
  puis l'admin ajoute ou retire les membres par leur adresse Gmail. Un membre se connecte avec ce compte.
- Les règles vérifient l'adresse du compte connecté (`email_verified`) : seuls les membres et admins lisent
  et écrivent les chansons du groupe ; seul un admin change la liste des membres ; personne ne change
  la liste des admins depuis l'app (à faire dans la console Firebase si besoin).
- Partager une chanson : menu ⋯ › « Vers Mélod’IMT » (copie avec un nouvel identifiant). L'inverse :
  « Vers mes chansons », pour une version personnelle. Une liste : options de la liste › « Copier dans
  Mélod’IMT » (copie aussi ses chansons personnelles), ou « Pour Mélod’IMT » à la création.
- Recherche : filtre Toutes / Perso / Mélod’IMT dès qu'il y a des chansons du groupe ; étiquette jaune.
- Un membre retiré garde sur son appareil les chansons déjà reçues, sans synchronisation.

## Limites actuelles

- Se connecter avec un autre compte sur le même appareil envoie les chansons de l'appareil dans ce compte.
- L'historique des versions reste sur chaque appareil.
- Prochaine étape : historique partagé, fusion ligne par ligne comme git et écran de résolution des conflits.
