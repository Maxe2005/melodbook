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

- Plus › Compte et groupe › « Se connecter avec Google » (fenêtre Google). La session reste ouverte.
- Deux bibliothèques :
  - **Mes chansons** : `users/{uid}/songs/{id}` et `users/{uid}/lists/{id}`, visibles par soi seul ;
  - **Mélod’IMT** : `groups/melodimt/songs/{id}` et `groups/melodimt/lists/{id}`, partagées par les membres.
- Chaque document vaut `{ j: JSON, u: date de modification, d: supprimée ?, p: date de la version remplacée,
  by: adresse de l'auteur (groupe) }`. Le JSON n'a pas la date (elle est dans `u`) et ses clés sont triées.
- Une liste du groupe porte `grp: 'melodimt'`. Une chanson porte `scope` (voir « Groupe et perso » plus bas).
  Son favori, sa transposition (`shift`, `fl`), sa date d'ouverture, « ma voix » et les annotations perso
  forment la couche personnelle : elle n'est jamais envoyée au groupe.
- Pour chaque élément, l'app garde la date (meta `cloud`) et le contenu (meta `cb:lib:type:id`) de la
  dernière version connue identique en ligne, la « base » :
  - seul l'appareil a changé : envoi ;
  - seul l'en-ligne a changé : l'app reprend la version en ligne (l'ancienne va dans l'historique des versions) ;
  - les deux ont changé : **fusion comme git** depuis la base (`js/23-fusion.js`) ; une modification
    l'emporte sur une suppression.
- Les règles refusent une écriture dont `p` ne correspond plus à la version en ligne (une modification
  faite hors ligne pendant qu'un autre appareil écrivait) : l'app compare alors avant de réessayer.
- Le SDK (`lib/firebase-*-compat.js`, 13.5.1, empreintes SRI dans `js/22-synchro.js`) n'est chargé que si
  la synchro est configurée et utilisée.

## Fusions comme git

- Les champs (titre, artiste, tonalité…) sont fusionnés un par un ; le contenu, ligne par ligne sur le texte
  de la chanson (format du mode Texte), avec l'algorithme diff3 (plus longue sous-suite commune). Le texte
  plutôt que les identifiants de lignes, car le mode Texte de l'éditeur recrée les lignes.
- Les changements qui ne se touchent pas sont fusionnés tout seuls (message « modifications fusionnées »).
- Les autres attendent : étiquette « à fusionner » dans la recherche, bandeau sur la chanson, liste dans
  Plus › Compte et groupe. L'écran de fusion montre chaque passage en deux colonnes (Ici / l'autre, avec
  l'auteur pour le groupe) : choisir l'un, l'autre ou les deux. Le résultat part en ligne comme une
  modification normale ; la version de l'appareil reste dans l'historique.
- Listes : fusion sans conflit (ajouts et retraits des deux côtés, nom le plus récent en cas de désaccord).
- Sans base connue (éléments synchronisés avant la 3.46), tout ce qui diffère devient un choix.

## Groupe et perso (4.0)

- Une chanson est **commune** (`scope: 'c'`, une seule version pour moi et pour le groupe), **perso
  seulement** (`'p'`), **groupe seulement** (`'g'`), ou a **deux versions** (une `'p'` et une `'g'` liées par
  `twin`).
- En ligne, une chanson commune est le document du groupe, plus dans `users/{uid}/songs/{id}` (même
  identifiant) un simple renvoi : `j = { perso: {fav, fl, opened, shift, voice?, ann?}, ref: 'g' }`. Le renvoi
  se compare champ par champ (ce qui a changé sur l'appareil l'emporte). Une chanson perso garde son
  document complet, avec `twin` si elle a une version groupe.
- **Avance automatique** (décision Q10) : une chanson commune suit le groupe toute seule. L'ancienne version
  va dans l'historique et l'app l'annonce : « 3 chansons mises à jour par le groupe · Voir les changements ».
- Un membre supprime une chanson commune : je la garde en perso seulement (son document complet part dans
  « Mes chansons »). Il supprime la version groupe d'une chanson à deux versions : ma version perso reste.
- **Verrou** : un admin verrouille une chanson du groupe (menu ⋯ › Verrouiller, champ `lk: true` du
  document) ; les règles refusent alors l'écriture des autres membres, et l'app reprend la version du
  groupe si l'un d'eux l'avait modifiée hors ligne.
- **Réglages du compte** : `users/{uid}/prefs/compte = { j: JSON des réglages, u: date }`, voir plus bas
  « Réglages du compte (4.07) ».
- **Migration depuis la 3.46** (une fois par appareil) : une copie perso reconnue par `from`, ou par titre et
  artiste identiques, devient commune si son contenu est le même que celui du groupe, deux versions sinon.
  Les autres restent séparées : menu ⋯ › Lier au groupe.
- **Après la fusion de cette évolution, recoller `firestore.rules` dans la console Firebase** (champ `lk`,
  réglages du compte).

## Historique partagé

- Les anciennes versions d'une chanson sont gardées en ligne dans `…/songs/{id}/h/{date}` (`{ j, u, by, a? }` :
  `by` qui l'a gardée, `a` son auteur s'il est différent), jamais modifiées ensuite. Depuis la 4.05, au début
  d'une série d'enregistrements (rien gardé par cet appareil pour cette chanson depuis 15 min), la version
  remplacée est gardée, seulement si le contenu change ; les 20 plus récentes restent. Menu ⋯ › Versions les
  affiche (« En ligne », avec l'auteur) en plus de celles de l'appareil, et permet d'en restaurer une.

## Proposer ses changements au groupe

- Une version perso liée (`twin`) retient la version du groupe au moment de la séparation (meta `from:id`).
- Sur la version perso, menu ⋯ › « Proposer au groupe » fusionne ses changements dans la version du groupe
  depuis cet état : les changements faits entre-temps par le groupe sont gardés, les passages qui se
  chevauchent passent par l'écran de fusion.

## Groupe Mélod’IMT

- Le document `groups/melodimt` vaut `{ name, admins: [uid], members: [adresses Gmail en minuscules] }`.
- Plus › Compte et groupe › Groupe : « Créer le groupe » (une seule fois ; le créateur devient le seul admin),
  puis l'admin ajoute ou retire les membres par leur adresse Gmail. Un membre se connecte avec ce compte.
- Les règles vérifient l'adresse du compte connecté (`email_verified`) : seuls les membres et admins lisent
  et écrivent les chansons du groupe ; seul un admin change la liste des membres ; personne ne change
  la liste des admins depuis l'app (à faire dans la console Firebase si besoin).
- Partager une chanson : menu ⋯ › « Vers Mélod’IMT » (elle devient commune, sans copie). L'inverse :
  « Vers mes chansons » sur une chanson du groupe (elle devient commune). Une liste : options de la liste ›
  « Envoyer dans Mélod’IMT » (elle est déplacée, ses chansons perso deviennent communes), ou « Pour
  Mélod’IMT » à la création.
- Recherche : filtre Toutes / Perso / Mélod’IMT dès qu'il y a des chansons du groupe ; étiquette jaune sur
  les chansons « groupe seulement », cadenas sur les chansons verrouillées.
- Un membre retiré garde sur son appareil les chansons déjà reçues, sans synchronisation.

## Coût (4.05, specs 4.1 § 8)

- **Lecture différentielle :** chaque document porte `su`, la date du serveur de sa dernière écriture (les
  règles l'exigent). Un appareil ne relit que les documents écrits depuis la dernière `su` qu'il a vue ; une
  ouverture coûte ainsi quelques lectures au lieu d'une par chanson. Lecture complète : premier passage sur un
  appareil, autre compte, données locales perdues, ou Plus › À propos › Détails techniques › « Tout relire ».
- **Écritures :** la date d'ouverture ne part plus en ligne ; favori, transposition et annotations attendent
  3 s sans changement ; « Enregistrer » envoie tout de suite.
- **Historique partagé :** au plus une entrée toutes les 15 min par chanson et par auteur (la version d'avant
  la série), 20 versions au plus par chanson.
- **Ménage :** les pierres tombales de plus de 90 jours sont effacées.
- **Compteur :** Plus › À propos › Détails techniques donne les lectures et écritures de la session.

### Mise en ligne de la 4.05 : publier les règles juste après

Les nouvelles règles exigent `su` : une app 4.04 encore ouverte verra ses envois refusés jusqu'à son
rechargement, et une app 4.05 ne peut pas écrire tant que les anciennes règles sont en place. Donc : fusionner,
attendre que GitHub Pages ait publié, puis coller tout de suite [`firestore.rules`](firestore.rules) dans
Firestore › Règles › Publier. Recharger ensuite l'app sur chaque appareil.

### Paquets de démarrage (P3, à publier avec les règles)

- **But :** un démarrage complet (premier passage sur un appareil, données locales perdues, mode en ligne
  seulement) lisait un document par chanson. Il lit maintenant les paquets de la bibliothèque, puis seulement
  ce qui a changé depuis eux : une dizaine de lectures pour 700 chansons.
- **Où :** `users/{uid}/packs/{s0,s1,…,l0}` et `groups/melodimt/packs/…`. Un paquet regroupe jusqu'à 1 000
  chansons ou listes, en JSON compressé dans l'app (gzip, `CompressionStream`), ou en JSON brut si le
  navigateur ne sait pas compresser, et 800 Ko au plus. Il garde aussi les pierres tombales de moins de 90 jours.
- **Qui les refait :** un appareil connecté et à jour, au plus une fois par jour, si les paquets ont plus d'un
  jour et que des chansons ont changé depuis. Une transaction évite que deux appareils les refassent ensemble.
- **Règles :** lisibles par le propriétaire (perso) ou les membres (groupe) ; écrits seulement avec
  `su = request.time` et une taille bornée. Tant que les règles ne sont pas publiées, l'app ne peut ni les
  lire ni les écrire : elle fait la lecture complète habituelle, sans erreur.
- **Mise en ligne :** fusionner, attendre GitHub Pages, puis coller [`firestore.rules`](firestore.rules) dans
  Firestore › Règles › Publier. Rien ne casse si la publication attend : seuls les paquets restent inutilisés.
- **Si un paquet semble faux :** Plus › À propos › Détails techniques › « Tout relire » relit tout, sans les
  paquets. On peut aussi effacer la collection `packs` dans la console : elle sera refaite le lendemain.

### Réglages du compte (4.07, specs 4.2 § 1.5 et 10.5, à publier avec les règles)

- `j` vaut `{ v: 2, view?, voice?, hl?, pc?: { intro?, couplet?, pre?, refrain?, pont?, solo?, outro? }, favArt?: [...] }` :
  vue et voix par défaut (textes de 40 caractères au plus), couleur de surlignage et couleur par type de
  partie (identifiants du nuancier, « Par défaut » = absent), artistes favoris (clés d'artiste, 300 au plus).
  Jamais envoyés au groupe.
- Fusion entre appareils, à partir de la base « dernière version identique en ligne » : textes et couleurs
  champ par champ (ce qui a changé ici l'emporte) ; artistes favoris élément par élément (un ajout ici et un
  retrait ailleurs sont gardés tous les deux). Première connexion d'un appareil : union des artistes favoris.
- `v: 2` marque un document écrit par la 4.07 ou après : si une app plus ancienne réécrit le document (elle
  ne connaît que la vue et la voix), les couleurs et les artistes favoris de la base sont gardés, puis remis
  en ligne par le premier appareil à jour.
- Règles : taille de `j` portée de 5 000 à 40 000 caractères. **À faire à la fusion** : coller
  [`firestore.rules`](firestore.rules) dans Firestore › Règles › Publier. Rien ne casse si la publication
  attend : seuls les documents de plus de 5 000 caractères (environ 80 artistes favoris) sont refusés.
- Une seule écriture groupée par changement (800 ms après), faite dans une transaction (une lecture de plus) :
  elle n'écrit que si le document n'a pas changé depuis la dernière fusion, sinon l'app refusionne. Hors ligne,
  rien n'est mis en file (une écriture en file écraserait au retour ce qu'un autre appareil a envoyé) : nouvel
  essai au retour du réseau. Coût négligeable.

### Alerte de budget et suivi de l'usage (à faire une fois, par Max)

L'offre gratuite Spark ne facture rien : au-delà du quota du jour (50 000 lectures, 20 000 écritures),
Firestore refuse les accès jusqu'au lendemain. Pour le voir venir :

1. **Suivi de l'usage :** console Firebase › Firestore Database › onglet **Utilisation** : lectures, écritures
   et suppressions par jour. À regarder après une répète.
2. **Alerte :** les alertes de budget sont dans Google Cloud, et ne servent que sur l'offre Blaze. Si le projet
   passe un jour en Blaze : console Google Cloud (même compte) › **Facturation** › **Budgets et alertes** ›
   **Créer un budget**, projet `melodbook`, montant 1 €, alertes à 50 %, 90 % et 100 % envoyées par e-mail aux
   administrateurs de la facturation. Une alerte prévient, elle ne coupe rien.
3. **Sur Spark**, l'équivalent est une alerte de surveillance : console Google Cloud › **Monitoring** ›
   **Alertes** › **Créer une règle**, métrique « Firestore Instance › Document Reads » (`firestore.googleapis.com/document/read_count`),
   somme sur 24 h, seuil 35 000, notification par e-mail.

## Limites actuelles

- Se connecter avec un autre compte sur le même appareil envoie les chansons de l'appareil dans ce compte.
- Un appareil resté hors ligne plus de 90 jours ne voit pas une suppression dont la pierre tombale a été
  effacée entre-temps : il garde la chanson (« Tout relire » la renvoie en ligne).
