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
- **Approbation des comptes (5.0, ES2, specs 5.0 § 9.1, D13)** : un compte connecté ne lit ni n'écrit rien en
  ligne tant que le super admin ne l'a pas accepté (`ok()` dans toutes les règles). À sa première connexion,
  l'app écrit `requests/{uid} = { email, name, prov, u }` (une seule fois) et affiche « Demande d'accès en
  attente » dans Plus › Compte et groupe ; l'app reste locale. Le super admin répond dans Plus ›
  Administration › Utilisateurs (`access/{uid} = { ok, email, u }`, la demande est effacée) ; l'appareil
  écoute `access/{uid}` et démarre la synchro dès l'accord. Refusé ou retiré : plus aucune écoute, les
  groupes ne sont plus suivis, les chansons de l'appareil restent. Un compte déjà accepté sur un appareil
  repart tout de suite (meta `cloud` › `acc`), hors ligne compris.
- **Super admin** : l'uid de Max, `GeDNGiXphddxGP0eaERwTyDByKn2`, écrit en dur dans `firestore.rules`
  (`isSuper()`) et dans `js/22-synchro.js` (`SUPER_UID`, pour l'affichage seulement : Plus › Administration,
  Détails techniques). Il est toujours accepté. Il lit tous les groupes et les bibliothèques perso, n'écrit
  dans aucun espace perso (sauf les boîtes de réception) ni dans un groupe dont il n'est pas membre ; secours
  (D16) : changer le propriétaire d'un groupe (vers un de ses admins) ou le supprimer.
- **Espaces (5.0, specs 5.0 § 1 à 3)** : chaque espace est une bibliothèque synchronisée.
  - **perso** (`me`) : `users/{uid}/songs/{id}` et `users/{uid}/lists/{id}`, visibles par soi seul ;
  - **un groupe** (`gid`, `[a-z0-9]{3,20}`) : `groups/{gid}/songs/{id}` et `…/lists/{id}`, partagées par
    ses membres ; `groups/officiel` est le catalogue.
  `LIBS` = `['me', …groupes connus]` (`clSetGroups(gids)` dans `js/22-synchro.js` : la découverte des
  groupes vient d'ES2 ; la page Groupes d'ES3, `js/25-groupe.js`, crée et modifie `groups/{gid}` : création par le
  propriétaire, puis nom, `m` et `emails` par un admin, dans une transaction, sans nouvelle règle). Tout l'état de synchro (bases, `su`, index `rx`, paquets, meta `cb:lb:…`) est
  indexé par espace.
- Chaque document vaut `{ j: JSON, u: date de modification, d: supprimée ?, p: date de la version remplacée,
  by: adresse de l'auteur, lk?: verrou, su: date du serveur }`. Le JSON n'a pas la date (elle est dans `u`)
  et ses clés sont triées.
- Dans un espace, une famille a un seul document principal : l'originale (`id == fam`), l'adaptation
  (`id = fam__espace`) ou un **renvoi** (`id = fam`, `j = { ref: { s, id }, perso? }`). Le JSON d'une
  chanson n'a ni `sp` (c'est le chemin) ni `lock` (c'est `lk`). Dans `users/{uid}`, la couche
  personnelle (favori, transposition, ma voix, capo, vitesse, annotations perso) est dans le champ `perso`
  du document de la chanson ; pour une famille dont je n'ai pas de version perso, un renvoi
  `users/{uid}/songs/{fam} = { ref, perso }` la porte tant qu'elle n'est pas vide (§ 3.2). Elle ne va
  jamais dans un groupe.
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

## Espaces, familles et couche perso (5.0)

- Champs d'une chanson : `sp` (espace), `fam` (famille, lue sur l'identifiant), `up` (adaptation : `{ s, id, u }`,
  la source et la date de la version dont elle est partie ; la spec l'appelle `src`, déjà pris par l'adresse
  de la source), `from` (duplication : provenance), `cp` et `ctb` (noms affichés seulement).
- `S.perso` (famille → couche) est la référence sur l'appareil (meta `perso`) ; chaque version de la famille
  en porte le reflet. Un renvoi est comparé champ par champ, comme l'ancien renvoi de chanson commune.
- **Adaptation (AD1)** : enregistrer une version d'un autre espace crée, au premier enregistrement, la chanson
  `fam__cible` dans la bibliothèque de la cible (`up` = la version de départ, `cp`, `ctb` avec le nom affiché) ;
  elle part comme toute chanson de cet espace (règles : Éditeur ou Admin pour un groupe). Le renvoi que la cible
  avait pour la famille disparaît de `clRefs` et sa pierre tombale est envoyée à la synchro suivante. Deux
  appareils qui adaptent la même famille hors ligne écrivent le même identifiant : la seconde synchro passe par la
  fusion (écran de fusion si les changements se touchent), jamais deux documents.
- **Renvois voulus (AD2)** : « Ajouter à… », « Revenir à la version suivie » et « Déplacer vers… » posent un renvoi
  dans `S.refs` (`f: 1` dans « me » : un renvoi perso voulu existe seul, même sans couche perso ; `clRefs('me')`
  l'ajoute à ceux que porte la couche perso, et préfère sa cible à `refTarget`). Document en ligne :
  `{ ref: { s, id } }` à l'identifiant de la famille ; il remplace la chanson complète de même identifiant
  (`clRecRef` : la chanson en ligne n'a pas bougé depuis la dernière synchro, ou date d'avant le renvoi). Un
  déplacement n'envoie rien avant la fin du lot de chansons (une seule passe de synchro) ; sa progression est dans
  meta `cpjob`. Les familles dont l'originale a disparu sont dans meta `gone` (150 au plus ; `snap` : dernière
  version connue quand un renvoi de groupe y menait).
- **Avance automatique** : une chanson suivie avance toute seule, annoncée (« 3 chansons mises à jour · Voir
  les changements »).
- **Verrou** : un admin verrouille une chanson d'un groupe (menu ⋯ › Verrouiller, champ `lk: true` du
  document) ; les règles refusent alors l'écriture des autres membres, et l'app reprend la version du
  groupe si l'un d'eux l'avait modifiée hors ligne.
- **Réglages du compte** : `users/{uid}/prefs/compte = { j: JSON des réglages, u: date }`, voir plus bas
  « Réglages du compte (4.07) ».
- **Migration 5.0** (une fois par appareil, meta `mig5`, après une sauvegarde complète dans meta `bk5`,
  téléchargeable dans Plus › Sauvegardes) : tout devient perso ; une chanson à deux versions garde sa
  version perso sous l'identifiant de la famille, la version du groupe va dans l'historique de l'appareil ;
  les meta du groupe `g` disparaissent. En ligne, un ancien renvoi `{ ref: 'g' }` est remplacé par la
  chanson complète par l'appareil qui l'a ; la version perso retirée reçoit une pierre tombale.
- **Avant de publier la 5.0 :** Max vide `groups/melodimt` dans la console (document, chansons, listes,
  paquets, historique). Les règles 5.0 sont arrivées avec ES2 (voir « Groupes » plus bas).

## Nouvelle version de la source, propositions, boîte de réception (5.1, AD3)

- **Signal** : calculé sur l'appareil (`up.u` d'une adaptation plus ancien que la date de sa source) ; aucune
  écriture. **Récupérer des éléments** lit au plus un document : la version de départ dans l'historique en ligne
  de la source (`…/songs/{id}/h/{up.u}`), si l'historique de l'appareil ne l'a pas ; celui du catalogue n'est
  lisible que par le super admin (sinon comparaison à deux).
- **Propositions** `groups/{gid}/props/{fam}~{uid}` = `{ j, fam, id, by, n?, txt?, u }` (règles d'ES2,
  inchangées) : `j` = le contenu proposé (sans couche perso), avec `up` = la version du groupe dont il part ; `id`
  = la chanson du groupe ; `txt` = le message de l'auteur. L'identifiant porte l'uid de l'auteur : c'est là que
  part sa réponse. Une seule par auteur et par famille (une nouvelle remplace l'ancienne : suppression puis
  création, les règles n'autorisant pas la mise à jour). Les Éditeurs et Admins du groupe écoutent la
  collection (une lecture par proposition reçue). Après décision, la proposition est effacée.
- **Boîte de réception** `users/{uid}/inbox/{auto}` = `{ k, g, fam, id, by, n?, txt, u }`, `k` : `prop-ok`,
  `prop-part`, `prop-non`. Écoutée dès que le compte est accepté, même sans synchro perso ; chaque
  notification est effacée en ligne une fois montrée dans la recherche (elle reste sur l'appareil, meta `inbox`,
  jusqu'à « Fermer »). Acceptée en entier : l'appareil de l'auteur retire son adaptation perso si elle n'a pas
  changé depuis l'envoi (date gardée dans meta `propsent`, sinon contenu identique à la version du groupe), et
  la famille redevient suivie (D7).
- **Invitation** : l'inviteur ne connaît que l'adresse e-mail, pas l'uid, et ne peut donc pas écrire dans la
  boîte de l'invité. L'annonce vient de la découverte des groupes : un groupe d'un autre propriétaire qui
  apparaît (meta `cloud` › `gl`, après une première découverte sur l'appareil) donne « Tu fais maintenant partie
  du groupe … ». Le type `invit` de la boîte reste lu s'il arrive un jour.

## Administration, secours et journal (5.3, CO2a)

- **Lecture seule, en ligne seulement** : Plus › Administration lit en direct `requests`, `access`, `users/{uid}` (profil,
  `songs`, `lists`, `packs`, `…/h`), `groups` (tous, le super admin les liste) et `log` ; rien n'est gardé sur l'appareil
  (ni `S.songs`, ni IndexedDB : ce qui est lu reste en mémoire tant que le mode administration est ouvert).
- **Chansons d'un compte ou d'un groupe, par paquets (5.13, UB1, specs 5.11 § 5)** : comme le démarrage d'un appareil,
  `…/packs` (une requête, `pkRead`), puis seulement les documents écrits depuis, `songs` et `lists` avec
  `where('su', '>=', w)` (index simple automatique). Sans paquets lisibles (sauvegarde activée aujourd'hui), lecture
  complète par pages de 200 (`orderBy(documentId())`), une fois, avec la progression. Les pierres tombales sont comptées,
  les chansons seulement liées (renvois) comptées sans être résolues, sauf dans une liste ouverte. Sources des versions
  modifiées : Officiel et groupes de Max sur l'appareil (0 lecture) ; autre groupe : son document (nom), ses paquets et
  ses récents, une fois par session. Rouvrir un compte dans la session ne relit rien ; **Actualiser** relit les
  documents écrits depuis la dernière date serveur vue. Quitter le mode oublie tout.

  | Action | Avant (CO2a) | Depuis UB1 |
  |---|---|---|
  | Ouvrir un compte (300 chansons, paquets à jour) | 1 + 50 + listes (≥ 1) pour les 50 premières ; 301 pour tout voir | profil 1 + paquets 2 + récents 2 ≈ **5** |
  | … dont des versions modifiées d'un groupe dont Max n'est pas membre | — | + environ **4** par groupe (document, paquets 2, récents 1) |
  | … sans paquets (sauvegarde activée aujourd'hui) | 301 | 301 + listes, une fois |
  | Rouvrir le même compte dans la session | 52 | **0** (mémoire) ; Actualiser ≈ 2 |
  | Ouvrir une chanson, filtrer, trier, pastilles | 0 à 20 (historique) | **0** |
  | Historique d'une chanson | jusqu'à 20 | jusqu'à 20 (inchangé) |
  | Publier au catalogue | inchangé | inchangé |

  Mesuré par `tests/ub1-chansons-utilisateur.js` (émulateur) : 283 documents + 17 supprimés en paquets et 10 changés
  depuis : 18 lectures à l'ouverture (dont 4 pour un groupe hors de l'appareil), 0 à la réouverture, 2 pour Actualiser.
- **Secours (D16)** : le super admin n'est ni propriétaire ni membre. `update({ owner, u })` vers un administrateur du
  groupe ; ou `update({ del: true, u })` (comme le propriétaire, pour que les membres fassent leur ménage), puis
  `vgDelRun` efface les documents par lots de 500 (chansons et historique, listes, paquets, propositions) et le
  document du groupe en dernier (règle `cleaner()`).
- **Journal** `log/{auto}` = `{ k, g?, fam?, by, n, txt, u }`, écrit par l'app (`logAdd`, `js/22-synchro.js`), lu par le
  super admin seul. Types : `gcree`, `gsup`, `role`, `excl`, `transf`, `secours-prop`, `secours-sup` ; `pub`, `cat`,
  `resto` viendront avec le catalogue.

## Historique partagé

- Les anciennes versions d'une chanson sont gardées en ligne dans `…/songs/{id}/h/{date}` (`{ j, u, by, a? }` :
  `by` qui l'a gardée, `a` son auteur s'il est différent), jamais modifiées ensuite. Depuis la 4.05, au début
  d'une série d'enregistrements (rien gardé par cet appareil pour cette chanson depuis 15 min), la version
  remplacée est gardée, seulement si le contenu change ; les 20 plus récentes restent. Menu ⋯ › Versions les
  affiche (« En ligne », avec l'auteur) en plus de celles de l'appareil, et permet d'en restaurer une.

## Groupes (5.0, ES2)

- Document du groupe `groups/{gid}` = `{ name, owner, m: { adresse: 'a' | 'e' | 'r' }, emails, del?, u }`
  (specs 5.0, § 3.3) : `m` donne le rôle de chaque adresse en minuscules (Administrateur, Éditeur, Lecteur),
  `emails` = les clés de `m`, `owner` = le propriétaire (toujours administrateur), `del` = groupe en cours de
  suppression. Identifiant `[a-z0-9]{3,20}`, jamais `officiel`.
- **Découverte** : à l'ouverture, une requête `groups where emails array-contains moi` (écoutée) donne les
  groupes du compte ; chacun devient une bibliothèque synchronisée (`clSetGroups`). Plus de `melodimt` en dur.
  La liste est retenue sur l'appareil (meta `cloud` › `gl`) pour synchroniser dès la connexion suivante. Un
  groupe `del`, ou dont on ne fait plus partie, n'est plus écouté. Depuis VG1, dès que la découverte (réponse du
  serveur, jamais du cache) ne le trouve plus, l'appareil cache ses chansons, propose de garder dans Perso celles
  qu'on suivait ou avait en liste, puis efface tout ce qui vient du groupe (`grpPurge`, `js/36-vie-groupe.js`).
- **Rôles** (specs 5.0, § 4) :

  | Action | Lecteur | Éditeur | Admin | Propriétaire |
  |---|:---:|:---:|:---:|:---:|
  | Lire chansons, listes, historique, paquets | oui | oui | oui | oui |
  | Proposer une modification (`props`) | oui | oui | oui | oui |
  | Ajouter, modifier une chanson ou une liste, historique, paquets | — | oui | oui | oui |
  | Supprimer une chanson (pierre tombale), verrouiller (`lk`) | — | — | oui | oui |
  | Inviter, changer un rôle, exclure (document du groupe) | — | — | oui | oui |
  | Transférer la propriété, supprimer le groupe | — | — | — | oui |

  Un membre peut partir (seule sa clé disparaît de `m` et `emails`), sauf le propriétaire, qui transfère d'abord
  la propriété à un admin (`owner`). Suppression en deux temps (VG1) : le propriétaire écrit `del: true` (le
  groupe disparaît pour tous), puis son appareil efface `songs` (et leur `h`), `lists`, `packs`, `props` par
  lots de 500 et le document du groupe en dernier (droit de ménage `cleaner()` ; travail repris au démarrage
  suivant, meta `vg`). L'app applique les
  mêmes rôles : un Lecteur ouvre l'éditeur en lecture seule ; un Éditeur ne voit pas Supprimer ni Verrouiller ;
  si un changement interdit a quand même été fait sur l'appareil, la synchro reprend la version du groupe (celle
  de l'appareil reste dans l'historique).
- **Catalogue** `groups/officiel` (sans document de membres) : tout compte accepté y est Lecteur, le super admin
  Administrateur ; historique lisible par le super admin seulement. Synchronisé depuis CO1 comme un groupe
  (lecture différentielle et paquets ; le document `groups/officiel` n'est pas lu). Coût : la première ouverture
  d'un compte accepté lit le catalogue entier (paquets du super admin, quelques documents), puis seulement ce
  qui change.
- **Autres chemins des règles 5.0** : `groups/{gid}/props/{id}` (propositions : créées par tout rôle avec
  `by` = son adresse, lues par `a`, `e` et l'auteur), `users/{uid}/inbox/{id}` (notifications : déposées par
  tout compte accepté, taille bornée, lues et effacées par le destinataire seulement), `users/{uid}` (profil,
  CP1), `log/{id}` (journal, créé par tout compte accepté, lu par le super admin seulement, jamais modifié).

### Vague 5.3 (CO1) : catalogue synchronisé, propositions au catalogue

**À faire à la fusion de CO1 :** publier `firestore.rules` (Firestore › Règles › Publier).

- Propositions au catalogue `groups/officiel/props/{fam}~{uid}` = `{ j, fam, id?, s?, by, n?, txt?, u }` : `id`
  absent pour une nouvelle chanson ; `s` = l'espace d'où elle part (`me` ou un groupe). Règles : `okProp`
  accepte `s` ; au catalogue, `s` = un groupe exige d'en être admin (groupe vivant), `okPropOff()`.
- Une nouvelle chanson acceptée devient `groups/officiel/songs/{fam}__officiel` (même famille, `ctb` = l'auteur
  `cree`) ; la chanson perso de l'auteur devient un renvoi `users/{uid}/songs/{fam}` = `{ ref }`. Une chanson de
  groupe acceptée en entier : notification `k: 'cat-grp'` (avec `g` = le groupe), l'admin peut remplacer la version
  du groupe par un renvoi `groups/{gid}/songs/{fam}` vers l'officielle.
- Journal : `log` reçoit `{ k: 'cat-ok', fam, by, n, txt, u }` à chaque acceptation (en entier ou en partie).

### Vague 5.2 (CP1) : lien de connexion par e-mail, synchro perso facultative

**À faire à la fusion de CP1 :**
1. Firebase › Authentication › Méthode de connexion › **E-mail/Mot de passe** : l'activer, puis activer
   **Lien envoyé par e-mail (connexion sans mot de passe)**. Le mot de passe n'est pas utilisé par l'app.
2. Authentication › Paramètres › **Domaines autorisés** : le domaine de l'app y est déjà (connexion Google) ;
   rien à ajouter. Le lien ramène sur l'adresse de l'app (`location.origin + location.pathname`).
3. Republier [`firestore.rules`](firestore.rules) : un compte peut désormais effacer lui-même ses `songs`,
   `lists`, `packs` et `prefs` (« Arrêter et effacer la copie en ligne »), plus seulement les pierres tombales
   de plus de 90 jours.

Aucun nouveau domaine dans la CSP : l'envoi et la vérification du lien passent par
`identitytoolkit.googleapis.com`, déjà utilisé par la connexion Google.

Synchro perso : réglage par compte et par appareil (meta `cloud` › `ps`). Désactivée, rien n'est écrit sous
`users/{uid}` sauf la boîte de réception (écrite par les autres). Activée, le profil `users/{uid}` =
`{ name, email, sync, u }` est écrit (règle `okProfile`) ; à la désactivation sans effacement, `sync: false`.
Un appareil qui synchronisait déjà un compte avant la 5.02 garde la synchro sans question.

### Vague 5.2 (VG1) : republier les règles

**À faire à la fusion de VG1 :** republier [`firestore.rules`](firestore.rules) (Firestore › Règles › Publier).
Seul changement : le ménage d'un groupe supprimé (`cleaner()` : son propriétaire, ou le super admin) peut
maintenant **lire** `groups/{gid}/props`, pour les retrouver et les effacer. Sans republier, la suppression
d'un groupe qui a des propositions en attente s'arrête sur elles (elle reprend une fois les règles publiées).

### Mise en ligne de la 5.0 (ES2) : publier les règles

**À faire à la mise en ligne de la 5.00 (ES2, déjà fusionné) :** coller [`firestore.rules`](firestore.rules) dans Firestore › Règles ›
Publier, après avoir vidé `groups/melodimt` (voir plus haut). Les règles 5.0 n'ont aucune compatibilité avec
l'ancien format du groupe. Le compte de Max (super admin) n'a besoin d'aucun document `access` ; tout autre
compte devra être accepté dans Plus › Administration. Tests : `tests/es2-regles.js` (émulateur, chaque ligne
du tableau ci-dessus, groupe supprimé, exclu, accès retiré, super admin) et `tests/es2-acces.js` (app, trois
comptes et deux groupes).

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
- **Compteur :** Plus › À propos › Détails techniques (super admin seulement depuis la 5.0, D15) donne les lectures et écritures de la session.

### Mise en ligne de la 4.05 : publier les règles juste après

Les nouvelles règles exigent `su` : une app 4.04 encore ouverte verra ses envois refusés jusqu'à son
rechargement, et une app 4.05 ne peut pas écrire tant que les anciennes règles sont en place. Donc : fusionner,
attendre que GitHub Pages ait publié, puis coller tout de suite [`firestore.rules`](firestore.rules) dans
Firestore › Règles › Publier. Recharger ensuite l'app sur chaque appareil.

### Paquets de démarrage (P3, à publier avec les règles)

- **But :** un démarrage complet (premier passage sur un appareil, données locales perdues, mode en ligne
  seulement) lisait un document par chanson. Il lit maintenant les paquets de la bibliothèque, puis seulement
  ce qui a changé depuis eux : une dizaine de lectures pour 700 chansons.
- **Où :** `users/{uid}/packs/{s0,s1,…,l0}` et `groups/{gid}/packs/…`. Un paquet regroupe jusqu'à 1 000
  chansons ou listes, en JSON compressé dans l'app (gzip, `CompressionStream`), ou en JSON brut si le
  navigateur ne sait pas compresser, et 800 Ko au plus. Il garde aussi les pierres tombales de moins de 90 jours.
- **Qui les refait :** un appareil connecté et à jour, au plus une fois par jour, si les paquets ont plus d'un
  jour et que des chansons ont changé depuis. Une transaction évite que deux appareils les refassent ensemble.
  Depuis la 5.5 (OL1), aussi dès que plus de 50 documents ont changé depuis le dernier paquet, et tout de suite
  après une écriture en masse (voir « Stockage » ci-dessous).
- **Règles :** lisibles par le propriétaire (perso) ou les membres (groupe) ; écrits seulement avec
  `su = request.time` et une taille bornée. Tant que les règles ne sont pas publiées, l'app ne peut ni les
  lire ni les écrire : elle fait la lecture complète habituelle, sans erreur.
- **Mise en ligne :** fusionner, attendre GitHub Pages, puis coller [`firestore.rules`](firestore.rules) dans
  Firestore › Règles › Publier. Rien ne casse si la publication attend : seuls les paquets restent inutilisés.
- **Si un paquet semble faux :** Plus › À propos › Détails techniques › « Tout relire » relit tout, sans les
  paquets. On peut aussi effacer la collection `packs` dans la console : elle sera refaite le lendemain.

### Stockage : mode « en ligne seulement » (5.5, OL1, specs 5.5 § 6.1)

- **Constat en 5.4 :** un espace lu en ligne (perso en mode « En ligne seulement », groupes, catalogue quand il
  n'est pas gardé sur l'appareil) ne gardait ni date serveur ni copie : chaque ouverture relisait ses paquets,
  puis tous les documents écrits depuis le dernier paquet (refait une fois par jour au plus).
- **Copie compressée :** l'appareil garde, pour chaque espace lu en ligne, un seul enregistrement IndexedDB
  `meta › oc:{espace}` = `{ v, uid, su, w, z }` (gzip du format des paquets, avec la date serveur `su`). Il est
  écrit après une lecture qui a changé quelque chose (au plus une fois par minute, tout de suite quand l'app
  passe en arrière-plan). À l'ouverture, l'app le relit puis ne demande que `su >= w` : une réouverture sans
  changement coûte 2 lectures par espace (chansons, listes), plus le document du groupe. Les chansons restent
  hors de la base `songs` de l'appareil. La copie est effacée par « Se déconnecter », par un changement de
  compte, par le passage en mode « Tout sur l'appareil » et quand l'espace est quitté ; ignorée au-delà de
  60 jours. Sa taille est dans Plus › Compte et groupes › Données sur cet appareil (environ 60 Ko pour
  1 150 chansons de test).
- **Paquets plus frais :** un appareil qui peut écrire dans l'espace compte les documents changés qu'il reçoit
  (`meta › cloud › pkn`) ; au-delà de 50, il vérifie les paquets et les refait, même s'ils ont moins d'un jour.
  Après une copie ou un déplacement de plusieurs chansons (dont Déplacer vers Officiel) ou une publication au
  catalogue, l'appareil qui écrit les refait dès que tout est envoyé (`pkAfter`).
- **Écoutes secondaires :** propositions et boîte de réception sont relues à chaque ouverture, mais ces
  collections se vident une fois traitées (quelques lectures au plus) ; les versions en ligne ne sont lues
  qu'à la demande (20 au plus). Aucune écoute n'est rouverte au retour d'un onglet en arrière-plan.
- **Mesures** (émulateur, `tests/ol1-lectures.js` : catalogue de 700 chansons, groupes de 300 et 100, perso de
  50, paquets à jour ; lectures du démarrage, toutes écoutes comprises) :

  | Ouverture | 5.4 | 5.5 |
  |---|---|---|
  | En ligne seulement, réouverture sans changement | 23 (4 par espace) | 15 (2 par espace) |
  | En ligne seulement, réouverture après 60 changements dans un groupe | 82, puis 82 à chaque réouverture jusqu'au lendemain | 74 une fois, puis 15 |
  | Nouvel appareil après ces 60 changements | 82 | 23 (paquets refaits au-delà de 50 changements) |
  | Lecteur ajouté à un groupe juste après une copie de 100 chansons | 174 | 15 |
  | Tout sur l'appareil, réouverture sans changement | 15 | 15 |
  | Compte approuvé qui reçoit le catalogue de 700 chansons | 4 (catalogue) | 4 |

- **Aucune règle ne change.**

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
