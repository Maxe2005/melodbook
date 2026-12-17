# Specs 4.1 : finitions, aide, mode en ligne, voix rapides, nouvelle recherche

Specs du 17 décembre 2026, à partir de la 4.04 (vague 3 de la 4.0 fusionnée). Toutes les questions ont
été tranchées par Max le 17 décembre (section 9). **Document validé : le développement peut démarrer.**

Sommaire :

1. Petits réglages
2. Aide et guide intégrés (wiki)
3. Mode « en ligne seulement » et nettoyage des données locales
4. Voix : saisie rapide et fenêtre « Voix de la ligne »
5. Refonte de l'onglet Recherche
6. Fenêtre « Envoyer à Mélod'IMT »
7. Export PDF
8. Coût Firestore : mesurer et réduire
9. Décisions et questions ouvertes
10. Découpage en tâches et planning parallèle

---

## 1. Petits réglages

### 1.1 Plus › Affichage : boutons du volet inversés

- Aujourd'hui, le choix « Volet Plan et outils » affiche « À droite » à gauche et « À gauche » à droite
  (`js/13-plus-creer.js`, `prefSegm('sidePane', …)`).
- Correction : l'ordre devient **À gauche | À droite**, comme « Position en vertical » (À gauche | Au
  milieu | À droite). Règle générale : un choix de position suit toujours l'ordre de l'écran.

### 1.2 Plus › réglages : distinguer les titres des explications

Constat : le texte gris d'explication (`p.sm` remonté de 4 px) est collé au réglage suivant, si bien qu'on ne
sait plus à quel réglage il appartient.

- Chaque réglage devient un bloc (`.pset`) : **titre** (gras, couleur du texte, 15 px), puis le
  **choix**, puis l'**explication** (gris, 13 px), juste sous le choix.
- Espace de 18 px et trait fin (`--line`) entre deux blocs ; pas de trait après le dernier.
- L'explication ne remonte plus (`margin-top: -4px` retiré).
- Un helper `prefBlock(titre, choixHTML, explication)` évite de répéter le HTML. Il est appliqué à toutes les
  sous-pages de Plus : Affichage, Lecture et scène, Sons, Sauvegardes, Compte.

### 1.3 Plus : informations en bas de page

Aujourd'hui : « Mélod'Book 4.04 · hors ligne · tes données restent sur ce téléphone ». Le mot « hors ligne »
veut dire « fonctionne sans réseau » mais se lit comme « tu n'es pas connecté ».

Nouveau bloc, une information par ligne, en petit et centré :

| Ligne | Contenu |
|---|---|
| Version | `Mélod'Book 4.1` |
| État | voir le tableau ci-dessous |
| Dernière sauvegarde | dernière synchro réussie, sinon dernier fichier exporté (Q1) |
| Stockage | `Données complètes sur cet appareil · 12,4 Mo` ou `En ligne seulement : rien de gardé sur cet appareil` (avec la section 3) |

États possibles, sans répétition inutile :

| Situation | Ligne État | Ligne Dernière sauvegarde |
|---|---|---|
| Synchro non configurée | `Sans compte : tes données restent sur ce téléphone` | `Dernier fichier exporté : il y a 3 jours` (ou `Aucun fichier exporté`) |
| Pas connecté à Google | `Non connecté : tes données restent sur ce téléphone` | idem |
| Connecté, réseau présent | `Connecté (max…@gmail.com) · sauvegarde en ligne active` | `Sauvegardé en ligne il y a 2 min` |
| Connecté, synchro en cours | `Connecté · envoi en cours…` | dernière date connue |
| Connecté, sans réseau | `Hors ligne : les modifications seront envoyées au retour du réseau` | `Dernière sauvegarde en ligne : hier 22:14` |
| Erreur de synchro | `Synchro en erreur · voir Compte et groupe` (lien) | dernière date connue |

- Il faut retenir deux dates sur l'appareil :
  - `meta › cloud.at` : la date de la dernière synchro où tout était identique en ligne ;
  - `meta › bkAt` : la date du dernier fichier exporté, partagé ou écrit dans le dossier.
- Le bloc se met à jour quand l'état de la synchro change (`clRefresh`) et au passage en ligne ou hors ligne
  (`online`/`offline`).
- Le résumé de la section « À propos » (`moreSub('apropos')`) garde seulement la version.

### 1.4 Historique des versions : une seule liste

Aujourd'hui (`versionsModal`, `js/09-menus.js`) : la liste « En ligne » apparaît au-dessus de la liste « Sur
cet appareil ». La version actuelle y figure en premier, et une même version apparaît souvent dans les deux
listes.

Nouveau fonctionnement :

- **Une seule liste chronologique**, la plus récente en haut.
- **Sans la version actuelle** : une version dont le contenu est identique à l'actuelle est retirée.
- **Fusion des doublons** : une version locale et une version en ligne au contenu identique ne font qu'une
  ligne.
  - Comparaison sur le texte de la chanson (format du mode Texte), sans la couche perso.
  - Si les dates diffèrent, on garde la plus ancienne.
- **Étiquettes** :
  - `En ligne` : seulement dans l'historique partagé ;
  - `Cet appareil` : seulement sur l'appareil ;
  - pas d'étiquette : présente des deux côtés.
- La ligne garde « par Lucie » pour une version du groupe écrite par un autre membre.
- Les deux listes se chargent ensemble. Les versions en ligne arrivent après un court délai : la liste se
  redessine sans sauter, avec un petit « Chargement des versions en ligne… » en bas pendant l'attente.
- « Restaurer » prend la copie de l'appareil quand elle existe (aucun réseau nécessaire), sinon la copie en
  ligne. « Comparer avec l'actuelle » et la comparaison de deux versions cochées ne changent pas.

### 1.5 Volet Plan et outils redimensionnable

- Sur ordinateur et tablette, en lecture et dans l'éditeur (L4), le bord intérieur du volet se tire à la
  souris ou au doigt. Le curseur `col-resize` apparaît et une poignée de 8 px est visible au survol.
- Largeur bornée entre **220 et 480 px**. Un double-clic sur le bord revient à 260 px.
- La largeur est retenue **sur l'appareil**, une valeur par affichage : `S.prefs.railW = {pc, tablet}`.
  Elle n'est pas attachée au compte.
- Effets du changement de largeur :
  - la variable CSS `--rw` est mise à jour ;
  - le nombre de colonnes en horizontal est recalculé (même logique que la rotation de la tablette) ;
  - la vidéo flottante reste hors du volet.
- Clavier : `Alt+←` / `Alt+→` élargit ou rétrécit le volet de 20 px.

### 1.6 Vertical : titre aligné sur la chanson

- En affichage vertical, l'en-tête de la chanson (titre, artiste, pastilles) suit **le même alignement que
  le bloc** de la chanson (`align`).
  - Au milieu : titre centré sur l'axe du bloc, pas sur la page.
  - À gauche ou à droite : aligné sur le bord du bloc.
- L'en-tête prend la largeur du bloc. Un titre plus large que le bloc revient à la ligne, centré.
- Aucun changement en horizontal ni sur téléphone.

### 1.7 Téléphone, éditeur : flèche Tout replier en bas

- En lecture, le bouton Tout replier/déplier est en bas à gauche, dans la barre du plan. Dans l'éditeur, il
  est en haut (`erow2`).
- Sur téléphone, dans l'éditeur, il passe **en bas à gauche de la barre du plan**, au même endroit qu'en
  lecture (`js/08-chanson.js` : retirer la condition `ed ?` sur le bouton `fall`).
- Il disparaît de l'en-tête de l'éditeur sur téléphone. Sur tablette et ordinateur, il reste dans le volet
  (L4).

### 1.8 Choix d'accord : le « B » caché

- **Ce que c'est** : le début du mot **« Basse »**, l'étiquette de la rangée `— /C /C# …`.
  - Cette rangée choisit la note de basse d'un accord renversé : `Am/G` = Am avec G à la basse.
  - `—` veut dire sans basse.
- **Pourquoi on ne voit que « B »** : la rangée ne revient pas à la ligne et défile. Dans ce cas, le
  navigateur écrase l'étiquette à une largeur nulle (constaté sur 390 px : largeur 0). Le « B » déborde sous
  le bouton `—`.
- **Correction** :
  - l'étiquette « Basse » passe au-dessus de la rangée, comme un petit titre (`.pkl`) ;
  - même traitement pour le choix d'accord d'une case de grille (`cellbass`, même HTML) ;
  - la rangée ne garde que les boutons.

### 1.9 Plus d'air entre paroles et grilles

- Constat : une grille de mesures collée sous ou au-dessus d'une ligne de paroles paraît tassée.
- Correction :
  - marge de **0,6 em** au-dessus et au-dessous d'une grille quand elle touche une ligne de paroles (ou
    une ligne d'accords seuls) ;
  - entre deux grilles qui se suivent, l'espace actuel ne change pas ;
  - aussi en vue Chanteur, dans l'éditeur (modes Accords et Paroles), dans le PDF et en horizontal (la
    hauteur des colonnes en tient compte).

### 1.10 Plan : la partie atteinte est mise en évidence

- Un toucher sur une partie dans le plan (barre du bas ou volet) fait défiler jusqu'à elle, comme
  aujourd'hui. Ensuite, **la partie s'éclaire brièvement** :
  - fond teinté de la couleur de la partie (`--pc`) à 18 % ;
  - le fond s'efface en 1,2 s ;
  - le bord gauche coloré reste.
- Lecture, éditeur et horizontal. En mode scène, le focus ligne suffit.
- Si l'utilisateur a demandé moins d'animations (`prefers-reduced-motion`), le fond reste 1 s puis
  disparaît sans transition.
- **Désactivable** : réglage « Mettre en évidence la partie atteinte » (Activé par défaut | Désactivé),
  dans Plus › Lecture et scène, `S.prefs.partFlash`.

### 1.11 Analyse : plus de suggestions de découpage

- Les suggestions de découpage (`k: 'cut'`, `js/11-analyse.js`) ne sont pas pertinentes. Exemple :
  « Découper Couplet avant « Ooh, I gave you my key » : la grille du début de la partie recommence ici ».
- Décision (Q2) : retirer **tous** les types de découpage :
  - « refrain probable » ;
  - « fin d'un bloc de paroles répétées » ;
  - « la grille recommence ».
- À retirer aussi : l'action « Découper ici » (`anfix` pour `cut`) et la mention « découpage » de la fiche
  projet.
- Les autres suggestions restent : fautes de frappe, incohérences, écriture ♯/♭, modulations, répétitions
  d'affilée.

---

## 2. Aide et guide intégrés (wiki)

### 2.1 Où

- Nouvelle section de la page Plus, **« Aide et guide »** (icône `?`), placée juste avant « À propos ».
- Sous-page avec :
  - un champ de recherche ;
  - la liste des chapitres ;
  - la page d'un chapitre, avec ‹ retour, liens entre pages et « Page suivante ».
- **Hors ligne** : le contenu est dans l'app (`js/30-aide.js`), mis en cache par le service worker comme le
  reste. Aucun site externe.
- Ouverture directe d'une page : `#aide/installer`, pour partager un lien précis à un ami.

### 2.2 Chapitres

| # | Chapitre | Contenu |
|---|---|---|
| 1 | Bienvenue | but de l'app, ce qu'elle remplace dans UG gratuit, principes (tes données t'appartiennent, hors ligne, pas de récupération automatique d'UG) |
| 2 | Installer l'app | Android (Chrome › Installer l'application), iPhone (Safari › Partager › Sur l'écran d'accueil), ordinateur (Chrome/Edge, icône d'installation dans la barre d'adresse) ; mettre à jour (Recharger l'app) |
| 3 | Premiers pas | ajouter une chanson depuis UG (copier-coller, lien, App UG), créer de zéro, essayer l'exemple, importer ses favoris UG |
| 4 | Lire une chanson | transposition, ♯/♭, plan et parties repliables, reprises ×N et bandeau Reprendre, défilement, métronome, vidéo, Apprendre, PDF |
| 5 | Vues | Pianiste, Guitariste (diagrammes, capo, niveau), Chanteur (ma voix, note de départ) |
| 6 | Modifier une chanson | modes Accords, Paroles, Texte ; choix d'accord (dont la basse) ; grilles ; groupes répétés ; modulations ; portées ; minutage vidéo ; historique des versions |
| 7 | Multi-voix | voix de la chanson, attribution rapide (section 4), lignes de voix |
| 8 | Listes et mode scène | créer une liste, pédale et clavier, ligne par ligne ou par page |
| 9 | Compte et synchro | se connecter avec Google, ce qui est synchronisé, plusieurs appareils, en ligne seulement (section 3) |
| 10 | Groupe Mélod'IMT | rejoindre, chansons communes, perso, 2 versions, envoyer au groupe, différences, verrou |
| 11 | Sauvegardes | exporter, dossier sur ordinateur, examiner, restaurer |
| 12 | Grand écran | volet, vertical ou horizontal, raccourcis clavier (tableau complet) |
| 13 | Dépannage | l'app ne se met pas à jour, chanson disparue (historique, sauvegardes), conflit de fusion, stockage plein |

### 2.3 Format du contenu

- Chaque page est un objet `{id, titre, mots, corps}` dans `js/30-aide.js`.
  - `corps` est écrit dans un mini-format : titres `##`, listes `-`, gras `**`, liens `[texte](#aide/id)`,
    boutons d'action `[[Ouvrir les réglages d'affichage|msec:affich]]`.
  - Le rendu passe par `esc()`, sans HTML libre : on garde la règle « tout texte affiché passe par `esc()` ».
- Petites illustrations en SVG (comme les glyphes musicaux) plutôt que des captures d'écran : plus légères,
  et elles suivent le thème clair ou sombre. Pas de captures.
- La recherche porte sur les titres, les mots-clés et le texte. Elle utilise le même moteur que la recherche
  des chansons (section 5.5).

### 2.4 Aides en contexte

Petits boutons `?` qui ouvrent la bonne page du guide, seulement aux endroits où l'on bloque :

- Ajouter une chanson ;
- en-tête de l'éditeur ;
- carte Synchronisation ;
- Envoyer au groupe ;
- Différences groupe/perso ;
- vue Guitariste (capo) ;
- mode scène.

Premier lancement, bibliothèque vide : la carte « Ton Mélod'Book est vide » gagne un lien « Lire les premiers
pas ».

### 2.5 Visite guidée facultative (Q3 : C)

- **Proposée, jamais imposée** : au premier lancement, une carte discrète en haut de la recherche :
  « Nouveau ? Faire le tour de l'app (1 min) · Plus tard · Ne plus proposer ». Elle ne bloque rien.
- Relançable à tout moment : Plus › Aide et guide › « Faire le tour de l'app ».
- **Six étapes** en bulles pointées sur l'élément, avec Suivant, Précédent et Passer :
  1. la recherche et le bouton + (importer ou créer) ;
  2. une chanson : plan, outils, transposition (sur l'exemple, ouvert pour l'occasion) ;
  3. le menu ⋯ (Apprendre, Analyser, Versions, PDF) ;
  4. Modifier : les modes Accords, Paroles, Texte ;
  5. les listes et le mode scène ;
  6. Plus : compte, sauvegardes, affichage, et le guide.
- Les étapes s'adaptent à l'affichage : volet sur grand écran, barre du bas sur téléphone.
- Échap ou un toucher hors de la bulle met la visite en pause ; elle reprend à la même étape.
- État retenu sur l'appareil : `S.prefs.tour` (`'new'`, `'later'`, `'done'`, `'never'`).
- Aucune donnée n'est créée : l'exemple ouvert pendant la visite n'est pas enregistré.

### 2.6 Maintenance

- Une PR qui change un comportement décrit dans le guide met à jour la page concernée. Cette règle s'ajoute
  à la section 10 des conventions.
- `FICHE-PROJET.md` liste la correspondance entre chapitres et fichiers.

---

## 3. Mode « en ligne seulement » et nettoyage des données locales

### 3.1 Ma vision

Aujourd'hui, l'app est **d'abord locale** : tout est dans IndexedDB, et Firestore n'est qu'une copie
partagée. C'est le bon choix pour le téléphone, qui sert sur scène et en répétition sans réseau. Sur un
ordinateur où l'on ne fait qu'éditer, cette copie locale est inutile. Elle prend de la place, et elle laisse
les chansons sur une machine parfois partagée.

Je propose un **réglage par appareil**, « Données sur cet appareil », avec deux valeurs :

| Mode | Pour qui | Comportement |
|---|---|---|
| **Complètes** (défaut) | téléphone, tablette de scène | comme aujourd'hui : tout est sur l'appareil, l'app marche sans réseau |
| **En ligne seulement** | ordinateur d'édition, appareil emprunté | les chansons et listes sont lues en ligne à chaque ouverture et gardées en mémoire, pas sur le disque |

Ce mode ne demande presque pas de nouvelle mécanique :

- l'app sait déjà tourner avec un stockage **en mémoire** (`DB.mem`, le secours quand IndexedDB est
  indisponible) ;
- la synchro télécharge déjà toute la bibliothèque à l'ouverture (`onSnapshot` sur chaque collection).

« En ligne seulement » revient donc à **ouvrir l'app en stockage mémoire**, avec la synchro obligatoire.
Seuls quelques éléments restent sur le disque (3.2).

### 3.2 Ce qui reste sur le disque en mode en ligne seulement

- Les fichiers de l'app (service worker, environ 2 Mo), pour qu'elle s'ouvre vite.
- Les réglages (`meta › prefs`) et l'état du compte (`meta › cloud` : utilisateur, bases de fusion).
- **Les modifications pas encore envoyées** (file d'attente `meta › pending`). Si le réseau tombe pendant
  une édition ou si l'onglet se ferme, rien n'est perdu : la file est envoyée à la prochaine ouverture
  connectée, avec les règles de fusion habituelles.
- Rien d'autre : pas de chansons, pas de listes, pas d'historique local des versions. L'historique en ligne
  (20 versions) reste disponible.
- Hors ligne, que reste-t-il ? Décision Q4 : rien, sauf la file d'attente. L'app
  affiche « Hors ligne : en mode en ligne seulement, tes chansons ne sont pas sur cet appareil » avec un
  bouton « Réessayer ».

### 3.3 Démarrage et coût

- **À l'ouverture** :
  - squelette de chargement « Chargement de ta bibliothèque… » ;
  - l'app attend la connexion Google puis le premier `onSnapshot` de chaque collection (perso, groupe,
    listes) avant d'afficher la recherche ;
  - la dernière vue ouverte est rétablie ensuite.
- **Coût Firestore** : sans copie locale, l'app n'a pas de « base » pour lire seulement les changements.
  Elle relit donc toute la bibliothèque à chaque ouverture, sauf si les paquets de la section 8.3 (P3)
  sont faits. Le cache persistant de Firestore n'est **pas** activé : ce serait de nouveau du stockage
  local.
- **Écriture** : chaque enregistrement est envoyé tout de suite. L'indicateur de synchro passe à « Envoyé »
  ou reste « En attente » tant que ce n'est pas confirmé.
- **Fermeture avec des envois en attente** : `beforeunload` prévient « Des modifications ne sont pas encore
  envoyées ». Elles restent dans la file.

### 3.4 Passer d'un mode à l'autre

Plus › Compte et groupe › **Données sur cet appareil** (visible seulement quand on est connecté) :

- **Complètes → En ligne seulement** :
  1. synchro complète, puis vérification : rien en attente, aucune chanson « à fusionner » ;
  2. s'il reste quelque chose, l'app le dit (« 2 chansons à fusionner d'abord ») et propose d'exporter un
     fichier de sauvegarde avant de continuer ;
  3. récapitulatif : « 386 chansons, 12 listes et 1 240 anciennes versions (14,2 Mo) seront retirées de cet
     ordinateur. Tout reste en ligne. » ;
  4. confirmation, puis effacement des magasins `songs`, `lists` et `versions`, et redémarrage de l'app
     en mode en ligne seulement.
- **En ligne seulement → Complètes** : téléchargement de toute la bibliothèque dans IndexedDB, avec une
  barre de progression, puis redémarrage en mode normal.
- **Déconnexion en mode en ligne seulement** : tout disparaît de l'appareil, mais l'app **reste en mode
  en ligne seulement**. L'écran de bienvenue le dit (« Mode en ligne seulement : rien n'est gardé sur cet
  appareil ») et propose deux boutons :
  - **Se connecter avec Google** pour commencer ;
  - **Passer en mode Complètes** pour utiliser l'app sans compte, avec les données sur l'appareil.
- Au démarrage en mode en ligne seulement sans session Google, c'est le même écran.
- **Première connexion sur un ordinateur** (bibliothèque locale vide, `DEVICE` = ordinateur), Q5 : une
  carte propose « Garder une copie de tes chansons sur cet ordinateur ? Oui, pour travailler hors ligne ·
  Non, en ligne seulement ».

### 3.5 Nettoyer les données locales (tous modes)

Plus › Sauvegardes › **Espace utilisé** : remplace la ligne « Mo utilisés » par un détail, avec une action
par ligne.

| Élément | Taille | Action |
|---|---|---|
| Chansons et listes | 9,1 Mo | « Passer en ligne seulement » (3.4), si connecté |
| Anciennes versions (sur cet appareil) | 4,8 Mo · 1 240 versions | « Ne garder que les 5 dernières par chanson » ou « Tout vider » (les versions en ligne restent) |
| Chansons supprimées gardées pour la synchro | 0,1 Mo | « Nettoyer » (pierres tombales déjà envoyées et vues en ligne) |
| Fichiers de l'app (cache) | 2,3 Mo | aucune (nécessaire pour ouvrir l'app) |

- Les tailles sont estimées en mesurant le JSON de chaque magasin. `navigator.storage.estimate()` donne le
  total.
- Chaque action demande une confirmation qui dit ce qui sera perdu et ce qui reste ailleurs.

### 3.6 Indicateurs

- Bas de la page Plus (1.3), ligne Stockage.
- En mode en ligne seulement, une petite icône nuage dans l'en-tête de la recherche. Un toucher ouvre
  l'explication.

---

## 4. Voix : saisie rapide et fenêtre « Voix de la ligne »

### 4.1 Mode « Attribuer les voix »

But : attribuer une voix à beaucoup de lignes sans ouvrir une fenêtre par ligne.

- **Entrée** : dans l'éditeur, modes Accords et Paroles, un bouton **« Voix »** (icône pinceau) dans les
  outils. Sur téléphone, il est dans le menu ⋯ de l'éditeur. Décision Q7 : éditeur seulement.
- **Barre de voix** (en bas sur téléphone, en haut du volet sur grand écran) :
  - une pastille par voix de la chanson, avec sa couleur ;
  - puis « Tous », « Effacer » (retire l'attribution) et « + Nouvelle voix » ;
  - la barre défile horizontalement si les voix sont nombreuses ;
  - la voix choisie est en surbrillance ; au début, c'est la dernière utilisée.
- **Attribuer** :
  - toucher une ligne de paroles lui donne la voix choisie (`line.voice`) ;
  - la retoucher avec la même voix retire l'attribution ;
  - toucher l'en-tête d'une partie attribue la partie entière (`part.voice`) ;
  - sur ordinateur, **Maj+clic** attribue toutes les lignes entre le dernier clic et celui-ci ;
  - au clavier, les touches **1 à 9** choisissent une voix.
- **Retour visuel** : pendant le mode, chaque ligne porte une barre de la couleur de sa voix à gauche. Les
  autres commandes de l'éditeur (accords, déplacement) sont désactivées pour éviter les fausses manœuvres.
- **Annuler** : chaque toucher est une étape d'annulation, regroupée si les touchers se suivent de moins
  d'une seconde sur la même voix.
- **Sortie** : « Terminé », Échap ou retour.
- Sans voix dans la chanson, le mode s'ouvre directement sur « Nouvelle voix » avec les suggestions (Lead,
  Alto…).

### 4.2 Fenêtre « Voix de la ligne » (remplace « Voix et indication »)

- **Indications retirées** (solo, tutti, bouche fermée, ad lib, texte libre) : elles ne servent pas dans
  l'app. Pour les données existantes, voir Q6.
- **Pensée pour 5 à 10 voix ou plus** : une **liste verticale**, pas une rangée.
  - En haut : « Aucune » et « Tous ».
  - Puis une ligne par voix : pastille de couleur, nom, coche si elle est choisie.
  - Un champ « Chercher une voix » apparaît au-delà de 8 voix.
  - En bas : « + Nouvelle voix ».
  - Un toucher choisit la voix et ferme la fenêtre.
- **Même composant** (`vxPickList`) pour :
  - la voix d'une partie (⋯ d'une partie › Voix de la partie) ;
  - le choix de la voix d'une ligne de voix (rangée sous les paroles) ;
  - « Ma voix » (R2).
- Le menu ⋯ d'une ligne dit « Voix de la ligne » au lieu de « Voix et indication ».

---

## 5. Refonte de l'onglet Recherche

### 5.1 Constat

Avant la liste des chansons, on trouve aujourd'hui :

- le titre et le nombre de chansons ;
- le champ de recherche ;
- trois boutons (App UG, UG web, Ajouter) et leur explication ;
- le filtre groupe ;
- Chansons/Artistes ;
- Récemment ouvertes ;
- les filtres Toutes/Favoris/À compléter, puis leurs sous-filtres ;
- le nombre de résultats, le tri et le bouton Sélectionner.

Sur téléphone, la liste commence sous la moitié de l'écran.

### 5.2 Nouvelle disposition (de haut en bas)

1. **En-tête** : « Mélod'Book » à gauche, bouton **+** à droite (5.3).
2. **Chansons | Artistes** (segmenté, comme aujourd'hui).
3. **Champ de recherche**, avec à droite un bouton **Filtres** qui affiche le nombre de filtres actifs
   (« Filtres · 2 »).
4. **Récemment ouvertes** (sans recherche en cours), sur une rangée qui défile, comme aujourd'hui.
5. **Panneau de filtres**, replié par défaut et masquable (état retenu, `S.prefs.sfOpen`). Replié, il
   laisse voir les filtres actifs en petites pastilles retirables (« Favoris ✕ », « Sans vidéo ✕ »).
6. Nombre de résultats, puis la liste.
7. En fin de liste, **Chercher sur UG** (5.4).

Retirés :

- les boutons App UG / UG web en haut et leur texte d'explication ;
- le bouton Ajouter ;
- le menu de tri Modifiées/Ouvertes/Titre/Artiste ;
- le bouton Sélectionner et l'envoi groupé au groupe depuis la recherche (l'envoi reste possible depuis Plus
  › Groupe et depuis les listes) ;
- la phrase « N chansons sur ce téléphone » sous le titre (l'information passe en bas de la page Plus).

### 5.3 Ajouter : un menu Importer | Créer

- Le bouton **+** de l'en-tête (Q8) ouvre un petit menu à deux grandes tuiles :
  - **Importer** : coller un texte UG ou ChordPro, un lien UG, ou ouvrir un fichier (ouvre l'écran
    d'import actuel) ;
  - **Créer de zéro** : ouvre la création.
- Une ligne plus discrète en dessous : « Importer mes favoris UG ».
- L'écran d'import **perd** son bouton « Créer de zéro » : le choix se fait uniquement dans le menu +.

### 5.4 Chercher sur UG en fin de liste

- Visible quand **une recherche est tapée et qu'il y a moins de 5 résultats** (0 compris).
- Carte en fin de liste : « Pas ce que tu cherches ? Chercher « je part » sur Ultimate Guitar ».
  - Bouton **App UG** (jaune, Android seulement, copie la recherche comme aujourd'hui).
  - Bouton **UG web**.
- Bibliothèque vide : la carte d'accueil garde ses boutons Ajouter et Exemple, plus le lien vers le guide
  (2.4).

### 5.5 Recherche par mots

Aujourd'hui, la recherche cherche la phrase entière, d'abord dans le titre et l'artiste, puis dans les
paroles. Nouveau moteur (`searchRank(q, s)`, dans `js/31-filtres.js`, partagé avec l'aide et la fenêtre
Envoyer) :

- **Découpage** :
  - la recherche est normalisée (`norm` : minuscules, sans accents) puis coupée en mots ;
  - les mots d'une seule lettre sont ignorés, sauf si c'est le seul mot.
- **Un mot correspond s'il est contenu** dans un mot du champ : « part » trouve « parti », « partout »,
  « apart-jl ».
- **Paliers de classement**, du meilleur au moins bon :

  | Palier | Condition | Exemple pour « je part » |
  |---|---|---|
  | 1 | le titre commence par la phrase | « Je partirai demain » |
  | 2 | la phrase entière dans le titre ou l'artiste | « Quand je partirai » |
  | 3 | la phrase entière dans les paroles | paroles « …je part demain… » |
  | 4 | tous les mots, dans le titre et l'artiste (mélangés) | titre « Je suis là », artiste « Apart-JL » |
  | 5 | tous les mots, dont au moins un dans les paroles | paroles « je suis parti avec lui » |
  | 6 | au moins la moitié des mots, dont un de 3 lettres ou plus | « Partir un jour » |

- Dans un même palier, les mots trouvés **dans l'ordre et proches** passent avant. Ensuite, l'ordre est
  celui de la liste sans recherche (Q9).
- Les étiquettes « dans les paroles » restent, avec une **nouvelle couleur** pour ne plus les confondre
  avec « grille à compléter » :
  - « dans les paroles » : couleur d'information (bleu, `--info`), avec une petite loupe ;
  - « grille à compléter » : couleur d'alerte (orange, `--warn`) ;
  - les deux couleurs sont vérifiées en thème clair et sombre (contraste 4,5:1). Une recherche qui trouve dans les paroles montre en plus un
  **extrait** de la ligne trouvée, sous l'artiste, avec les mots trouvés en gras.
- **Chercher dans** : trois cases **Titre**, **Artiste** et **Paroles**, toutes cochées par défaut, dans le
  panneau de filtres (état retenu). Décocher Paroles retire les paliers 3 et 5 et la partie paroles des
  paliers 4 à 6.
- Mode Artistes : même découpage en mots sur le nom de l'artiste.
- Performance : l'index `ix(s)` existe déjà (titre, artiste, paroles normalisés). On y ajoute la liste des
  mots, calculée une fois par chanson et invalidée à l'enregistrement. Objectif : moins de 30 ms pour 1 000
  chansons sur le Galaxy A56.

### 5.6 Filtres : inclure ou exclure

Un seul panneau, qui remplace les barres Toutes/Favoris/À compléter et les sous-filtres.

- **Pastilles à trois états** (Q10). Un toucher passe de *indifférent* à **avec** (plein) puis à
  **sans** (barré, contour rouge), puis revient à indifférent :
  - Favoris ;
  - Grille à compléter ;
  - Vidéo ;
  - Tonalité ;
  - Source ;
  - Partition (au moins une portée) ;
  - Voix (multi-voix).

  Exemples : « Sans vidéo » remplace « À compléter › Vidéo » ; « Grille à compléter : sans » exclut les
  grilles vides.
- **Bibliothèque** (avec un groupe seulement), segmenté : Toutes · Communes · Perso seulement · Groupe
  seulement · 2 versions.
- **Chercher dans** : Titre · Artiste · Paroles (5.5).
- **Artiste** : le filtre par artiste actuel (venu du mode Artistes) apparaît aussi en pastille retirable.
- Lien « Tout effacer » en bas du panneau.
- Chaque pastille affiche son nombre de chansons, pour l'état qu'elle prendrait au prochain toucher.
- Les filtres sont retenus (`S.prefs.sf`), sauf l'artiste.

### 5.7 Ordre de la liste sans recherche

Le menu de tri disparaît. Sans recherche, la liste est **par titre, alphabétique** (Q9) : « Récemment
ouvertes » couvre déjà l'accès par date. Avec une recherche, l'ordre suit la pertinence (5.5).

### 5.8 Composant partagé

Tout cela forme un composant réutilisable, `songPicker(opts)` dans `js/31-filtres.js` avec
`css/18-filtres.css` :

- champ de recherche ;
- panneau de filtres ;
- moteur de recherche (5.5) ;
- rendu des lignes avec pastilles (`badgesHTML`) et étiquettes (`grpTag`) ;
- « Afficher plus ».

Options :

- `mode: 'open' | 'check'` : ouvrir la chanson, ou cases à cocher ;
- `filters` : pastilles proposées ;
- `pre(s)` : pré-tri en sections ;
- `sendable(s)` ;
- `state` : où retenir les filtres.

L'onglet Recherche et la fenêtre Envoyer l'utilisent. L'ajout de chansons à une liste pourra suivre plus
tard.

---

## 6. Fenêtre « Envoyer à Mélod'IMT »

Ouverte depuis Plus › Compte et groupe › Envoyer au groupe, et depuis une liste.

- **Onglets** Chansons | Listes, gardés.
- **Onglet Chansons** : le composant `songPicker` en mode `check`, avec :
  - le même champ de recherche et la même recherche par mots ;
  - le même panneau de filtres (Favoris, Grille, Vidéo, Tonalité, Source, Partition, Voix, Chercher
    dans) ;
  - sur chaque ligne, les **pastilles** source, vidéo et tonalité (`badgesHTML`) et les étiquettes,
    comme dans la recherche.
- **Pré-tri en deux sections** (Q11) :
  1. **À envoyer** : chansons perso seulement, cochables, par titre ;
  2. **Déjà dans la base commune** (titre de section avec leur nombre) : chansons communes et à deux
     versions. Elles sont grisées, non cochables, et la section est **repliée par défaut**. Une chanson à
     deux versions porte l'étiquette « 2 versions » et un lien « Voir les différences ».
- « Tout sélectionner » agit sur les chansons visibles avec les filtres en cours. Par exemple : filtre
  « Vidéo : avec » puis Tout sélectionner = toutes mes chansons perso qui ont une vidéo.
- Compteur et récapitulatif avant l'envoi inchangés.
- **Onglet Listes** : recherche par mots. Chaque liste indique combien de ses chansons sont perso
  seulement (« 8 chansons dont 3 à envoyer »).
- Sur ordinateur et tablette, la fenêtre prend environ 80 % de la hauteur, et le panneau de filtres s'ouvre
  à gauche de la liste au lieu de s'ouvrir au-dessus.

---

## 7. Export PDF

### 7.1 Constat

- Aujourd'hui, « Exporter en PDF » met la chanson dans une zone d'impression puis appelle
  `window.print()`.
- Conséquences :
  - on passe par la fenêtre d'impression du navigateur, puis par « Enregistrer au format PDF » ;
  - l'alignement dépend du navigateur : les accords sont placés au-dessus des paroles par le CSS, et
    l'impression d'Android ne respecte pas toujours les largeurs ;
  - les coupures de page sont laissées au navigateur, d'où des parties coupées au mauvais endroit et des
    grilles ou des portées à cheval sur deux pages.

### 7.2 Proposition : un vrai fichier PDF, fait dans l'app

- L'app **fabrique le fichier PDF elle-même** et le **télécharge directement** (« Titre - Artiste.pdf »).
  Plus de fenêtre d'impression.
- **Bibliothèques** (Q12) : jsPDF et svg2pdf.js, toutes deux sous licence MIT.
  - Elles sont hébergées dans `lib/` avec une empreinte SRI, comme abcjs et Firebase.
  - Elles sont chargées seulement au moment d'un export (environ 400 Ko). La CSP ne change pas.
  - Les versions exactes seront choisies et vérifiées au moment du développement.
- **Mise en page faite par l'app**, en millimètres (`js/33-pdf.js`) :
  - chaque accord est placé en mesurant la largeur exacte du début de la ligne de paroles dans la police
    du PDF : l'alignement est donc parfait, quel que soit l'appareil ;
  - grilles dessinées en tableau à cases égales, avec les signes de reprise ;
  - portées : le SVG d'abcjs est converti en dessin vectoriel (svg2pdf), net à toutes les tailles ;
  - lignes de voix placées comme les accords ;
  - glyphes ♯, ♭ et signes de reprise dessinés en vectoriel (la police standard ne les a pas), comme
    dans l'app ;
  - police Helvetica standard du PDF (accents français compris), pour garder un fichier léger.
- **Pagination** : A4 portrait.
  - On ne coupe pas une partie si elle tient sur une page.
  - Sinon on coupe entre deux lignes, jamais entre une ligne d'accords et ses paroles, jamais dans une
    grille ou une portée. Ce sont les mêmes règles que les colonnes du mode horizontal.
- **En-tête et pied de page** :
  - en-tête de la première page : titre, artiste, tonalité, tempo et mesure ;
  - pied de chaque page : « Titre · 1/2 » et « Mélod'Book ».

### 7.3 Fenêtre d'export

- Options gardées :
  - avec la transposition ;
  - paroles seules ;
  - deux colonnes ;
  - notes.
- Options ajoutées :
  - **taille du texte** (Petite, Normale, Grande) ;
  - **« Tenir sur une page »** : réduit la taille jusqu'à 9 pt au minimum ;
  - **voix secondaires** ;
  - **annotations perso** ;
  - **diagrammes d'accords** (en vue Guitariste).
- **Aperçu** de la première page dans la fenêtre, mis à jour à chaque option.
  - Le moteur de mise en page produit une liste d'ordres de dessin. Cette liste est dessinée en SVG pour
    l'aperçu et par jsPDF pour le fichier : l'aperçu est donc fidèle.
  - Flèches pour voir les autres pages.
- **Boutons** :
  - **Télécharger** ;
  - **Partager** sur téléphone, avec la feuille de partage d'Android (`navigator.share` avec le fichier),
    par exemple vers WhatsApp. Ce bouton apparaît seulement si le navigateur sait partager un fichier.
  - Pour imprimer, on ouvre le fichier téléchargé.

### 7.4 PDF d'une liste entière (Q13)

- Menu ⋯ d'une liste › Exporter en PDF : un seul fichier.
- Une page de garde avec le nom de la liste et un sommaire (titres, numéros de page, cliquables dans le
  PDF).
- Chaque chanson commence sur une nouvelle page. L'option « Compact » enchaîne les chansons pour
  économiser le papier.
- Mêmes options que pour une chanson, appliquées à toutes, avec la transposition de chaque chanson.

---

## 8. Coût Firestore : mesurer et réduire

### 8.1 État actuel (lu dans `js/22-synchro.js`)

- **Lectures** : à chaque ouverture, l'app écoute les collections entières (`clCol(lb, k).onSnapshot`).
  - Elle relit donc **tous** les documents : mes chansons (renvois compris), mes listes, les chansons et
    les listes du groupe, plus les « pierres tombales » des suppressions, qui ne sont jamais effacées.
  - Firestore relit aussi tout quand l'écoute reprend après plus de 30 minutes de coupure, par exemple
    un téléphone en veille.
- **Écritures** :
  - chaque envoi d'une chanson écrit son document **et** une entrée d'historique (`…/songs/{id}/h/{u}`) ;
  - ouvrir une chanson change la date d'ouverture (`opened`, couche perso) et provoque donc une écriture,
    même sans modification ;
  - les entrées d'historique ne sont jamais effacées : le stockage grossit sans fin, même si l'app n'en
    lit que 20.
- **Estimation** (à confirmer par la mesure, 8.5) :
  - avec 400 chansons perso, 300 chansons du groupe et 30 listes, une ouverture coûte environ
    **750 lectures** ;
  - avec 10 ouvertures par jour (téléphone et ordinateur), cela fait environ **7 500 lectures par jour
    pour une personne** ;
  - pour 6 membres actifs, cela fait environ **45 000 lectures par jour**, à peine sous le quota gratuit de
    Firestore (50 000 lectures par jour, 20 000 écritures par jour). Un groupe un peu plus grand le
    dépasserait.

### 8.2 Propositions, par ordre d'intérêt

| # | Mesure | Gain estimé | Effort |
|---|---|---|---|
| **P1** | **Lecture différentielle.** Chaque document reçoit une date serveur `su` (`serverTimestamp`). L'appareil retient la plus grande `su` vue par collection. À l'ouverture, il n'écoute que `where('su', '>', dernière)`. La relecture complète n'a lieu qu'une fois : premier appareil, base perdue, ou migration. Les documents sans `su` (écrits avant) sont couverts par cette première relecture. | une ouverture passe de ~750 lectures à **~5** (Firestore compte au moins une lecture par requête, même vide) | M |
| **P2** | **Moins d'écritures.** (a) `opened` n'est plus jamais envoyé : il reste sur l'appareil (Q15 : B). (b) Les envois automatiques (transposition, favori, annotation perso) attendent 3 s sans nouveau changement. « Enregistrer » dans l'éditeur envoie tout de suite. (c) Une entrée d'historique en ligne au plus toutes les 15 min par chanson et par auteur, et seulement pour un changement de contenu. | écritures divisées par 3 à 5 | S |
| **P3** | **Paquets pour le démarrage complet.** Un document « paquet » contient jusqu'à ~150 chansons compressées en JSON. Un appareil connecté les reconstruit au plus une fois par jour s'ils sont trop anciens. Un démarrage complet lit les paquets, puis le différentiel depuis leur date. Utile pour le mode en ligne seulement (section 3) et pour un nouvel appareil. | démarrage complet : ~750 lectures → **~10** | L |
| **P4** | **Ménage en ligne.** Les pierres tombales de plus de 90 jours sont effacées (un appareil n'a plus besoin de les voir après la lecture complète suivante). L'historique en ligne est limité à 20 versions par chanson : la plus ancienne est effacée à chaque ajout. | stockage stable, lectures complètes plus courtes | S |
| **P5** | **Mesure et alertes.** Un compteur de lectures et d'écritures de la session, dans Plus › À propos › Détails techniques, pour vérifier les gains. Côté console Firebase, une **alerte de budget** et un suivi de l'usage (étape manuelle pour Max, décrite dans `FIREBASE.md`). | contrôle | S |
| **P6** | **Protection contre les abus** (plus tard) : App Check limite l'accès aux appels qui viennent de l'app. Cela demande reCAPTCHA, donc un script externe et une CSP élargie. | sécurité, pas de gain de coût | M |

- **Recommandation (Q14)** : P1, P2, P4 et P5 maintenant (tâche C1). P3 avec le mode en ligne seulement
  (O1), car c'est lui qui en a besoin. P6 seulement si l'app est ouverte à plus de monde.
- Après P1, P2 et P4, l'estimation passe à environ **10 lectures par ouverture**, soit environ 600 lectures
  par jour pour 6 membres actifs, au lieu de 45 000.

### 8.3 Détails à respecter

- **Règles Firestore** : `su` doit valoir `request.time` à chaque écriture. La règle actuelle sur `p` (pas
  d'écriture si la version en ligne a changé) reste.
- **Horloges** : la date `u`, écrite par l'appareil, garde son rôle de comparaison des versions. Le
  différentiel repose sur `su`, la date du serveur : l'horloge d'un téléphone mal réglé ne fait pas
  manquer de changements.
- **Index** : la requête sur un seul champ (`su`) n'a pas besoin d'index composite.
- **Groupe** : chaque membre retient sa propre `su` pour les collections du groupe.
- **Écoute** : on garde `onSnapshot` sur la requête différentielle, pour recevoir en direct les
  modifications des autres membres.

### 8.4 Répète en direct : ce qui change et ce qui ne change pas

Cas d'usage : en répète, le groupe travaille la même chanson, chacun sur son appareil. L'un la modifie, les
autres récupèrent la modification et font les leurs.

- **P1 ne ralentit rien.** L'écoute reste en direct (`onSnapshot`). Elle porte seulement sur les documents
  modifiés depuis la dernière visite, au lieu de toute la collection. Une modification enregistrée par un
  membre arrive chez les autres en 1 à 2 secondes, comme aujourd'hui.
- **P2 ne retarde pas les modifications de contenu.** « Enregistrer » dans l'éditeur envoie tout de suite.
  Seuls les changements automatiques de la couche perso attendent 3 s, et ils ne vont de toute façon pas au
  groupe.
- **Historique en ligne** : pendant une répète, les enregistrements successifs d'une même personne sur une
  même chanson dans un intervalle de 15 minutes ne donnent qu'une entrée d'historique en ligne : la
  version d'avant la série est gardée, les versions intermédiaires ne le sont pas. L'historique sur
  l'appareil (mode Complètes) garde toujours chaque enregistrement.
- **Pas de bouton « Diffuser »** : enregistrer suffit déjà à diffuser. Un bouton en plus ferait croire
  qu'un enregistrement ne part pas tout seul.
- **À ajouter** pour que la répète soit fluide :
  - **chanson ouverte en lecture** : la modification d'un autre membre s'affiche aussitôt, sans perdre la
    position dans la chanson, avec une annonce « Lucie a modifié cette chanson · Voir les changements » ;
  - **chanson ouverte dans l'éditeur** : bandeau « Lucie vient de modifier cette chanson · Intégrer ».
    Intégrer fusionne sa version dans le brouillon (diff3, comme la fusion en ligne), sans perdre ce qui
    est en cours. Si les mêmes passages ont été modifiés des deux côtés, l'écran de fusion s'ouvre. On
    évite ainsi de découvrir le conflit seulement à l'enregistrement ;
  - **indicateur d'envoi** dans l'en-tête de la chanson après un enregistrement : « Envoi… » puis
    « Envoyé ✓ » (ou « En attente du réseau »). Chacun sait que les autres l'ont reçu.
- Ces trois ajouts font partie de C1.

### 8.5 Mesure avant et après

- C1 commence par poser le compteur (P5) et mesurer une ouverture réelle avec la bibliothèque de Max. La
  PR donne les chiffres avant et après.

---

## 9. Décisions et questions ouvertes

### 9.1 Décisions de Max (17 décembre 2026)

Toutes les recommandations sont validées, avec ces ajustements :

| # | Question | Décision |
|---|---|---|
| Q1 | « Dernière sauvegarde » en bas de Plus | dernière synchro réussie, sinon dernier fichier exporté |
| Q2 | Suggestions de découpage | toutes retirées |
| Q3 | Forme de l'aide | **C** : guide intégré, boutons `?` et **visite guidée facultative** (2.5) |
| Q4 | En ligne seulement, sans réseau | rien, sauf les modifications en attente |
| Q5 | Choisir le mode | réglage par appareil + proposition à la première connexion sur un ordinateur |
| Q6 | Indications existantes | supprimées, données comprises |
| Q7 | Attribuer les voix rapidement | dans l'éditeur |
| Q8 | Bouton d'ajout | bouton + dans l'en-tête, menu Importer / Créer de zéro ; **plus de bouton Créer de zéro dans l'écran d'import** |
| Q9 | Ordre sans recherche | par titre |
| Q10 | Inclure ou exclure | pastilles à trois états |
| Q11 | Chansons déjà communes dans Envoyer | section séparée en bas, repliée |
| — | Surlignage de la partie atteinte | désactivable dans les réglages (1.10) |
| — | Déconnexion en mode en ligne seulement | l'app reste en ligne seulement, et l'écran de bienvenue propose « Se connecter » ou « Passer en mode Complètes » (3.4) |
| — | Étiquette « dans les paroles » | nouvelle couleur, distincte de « grille à compléter » (5.5) |
| — | Export PDF | à retravailler : section 7 |
| — | Coût Firestore | à réévaluer et réduire : section 8 |

### 9.2 Questions du PDF et de Firestore (toutes tranchées)

| # | Question | Options | Recommandation |
|---|---|---|---|
| Q12 | Comment faire le PDF | A. vrai fichier PDF fait dans l'app (jsPDF + svg2pdf hébergés), téléchargé directement · B. garder l'impression du navigateur, avec une mise en page d'impression plus propre · C. PDF écrit sans bibliothèque (plus long à faire, portées difficiles) | **Décidé par Max le 17 décembre : A** |
| Q13 | PDF d'une liste entière | A. oui, un fichier avec un sommaire · B. non, chanson par chanson | **Décidé par Max le 17 décembre : A** |
| Q14 | Mesures Firestore | A. P1, P2, P4 et P5 maintenant, P3 avec le mode en ligne seulement · B. tout maintenant, P6 compris · C. seulement P1 | **Décidé par Max le 17 décembre : A** |
| Q15 | Date d'ouverture d'une chanson | **Décidé par Max le 17 décembre : B**, jamais envoyée. « Récemment ouvertes » est propre à chaque appareil. | B |

---

## 10. Découpage en tâches et planning parallèle

### Conventions (inchangées, rappel)

- Les PR ne changent pas `APPV` ni `VERSION` : la version monte à la fusion, une PR après l'autre.
- Tout nouveau fichier est déclaré dans `index.html` et dans `FILES` de `sw.js`. Numéros réservés :
  - `js/30-aide.js` et `css/17-aide.css` (H1) ;
  - `js/31-filtres.js` et `css/18-filtres.css` (F1) ;
  - `js/32-stockage.js` (O1) ;
  - `js/33-pdf.js` et `css/19-pdf.css` (X1), plus `lib/jspdf…` et `lib/svg2pdf…` avec leurs licences.
- Chaque PR :
  - `node --check` ;
  - test Playwright téléphone 390 × 844, tablette 1024 × 768 et ordinateur 1440 × 900 ;
  - mise à jour de `FICHE-PROJET.md` ;
  - **nouveau** : mise à jour de la page du guide concernée, dès que H1 est fusionnée.

### Tâches

| Id | Tâche | Sections | Fichiers principaux | Dépend de | Taille |
|---|---|---|---|---|---|
| **S1** | Page Plus : ordre du volet, lisibilité des réglages (`prefBlock`), informations en bas de page, dates `cloud.at` et `bkAt` | 1.1, 1.2, 1.3 | `13-plus-creer.js`, `07-plus.css`, `22-synchro.js` (date), `21-dossier.js` / export (date) | — | M |
| **S2** | Historique des versions en une liste | 1.4 | `09-menus.js`, `24-diff.js` | — | S |
| **S3** | Lecture : volet redimensionnable, titre aligné en vertical, surlignage de la partie atteinte (désactivable), espace paroles/grilles | 1.5, 1.6, 1.9, 1.10 | `19-lecture.js`, `11-lecture.css`, `12-editeur-pc.css`, `05-chanson.css`, `03-rendu.js`, `15-actions.js` (`goto`) | — | M |
| **S4** | Éditeur téléphone et choix d'accord : flèche en bas, étiquette Basse | 1.7, 1.8 | `08-chanson.js`, `10-editeur.js`, `09-composants.css` | — | S |
| **S5** | Analyse sans découpage | 1.11 | `11-analyse.js` | — | S |
| **H1** | Aide et guide : moteur, rendu, recherche, 13 chapitres, boutons `?`, visite guidée facultative | 2 | `30-aide.js`, `17-aide.css`, `13-plus-creer.js` (section), petits ajouts d'un bouton `?` dans quelques écrans | — | L |
| **C1** | Coût Firestore : compteur, lecture différentielle (`su`), moins d'écritures, ménage en ligne, alerte de budget documentée ; répète en direct (mise à jour en lecture, bandeau Intégrer dans l'éditeur, indicateur d'envoi) | 8 (P1, P2, P4, P5, 8.4) | `22-synchro.js`, `firestore.rules`, `FIREBASE.md`, `13-plus-creer.js` (compteur), `10-editeur.js` et `08-chanson.js` (bandeau, indicateur) | — | L |
| **O1** | En ligne seulement : stockage mémoire, file d'attente, démarrage, bascule, écran de bienvenue, nettoyage, ligne Stockage du bas de Plus, paquets de démarrage (P3) | 3, 8 (P3) | `32-stockage.js`, `00-noyau.js` (`DB`), `22-synchro.js`, `17-demarrage.js`, `13-plus-creer.js` | C1 (même fichier de synchro, et P3 s'appuie sur `su`) ; S1 pour la ligne Stockage | XL |
| **X1** | Export PDF : moteur de mise en page, aperçu, téléchargement et partage, PDF d'une liste | 7 | `33-pdf.js`, `19-pdf.css`, `lib/`, `09-menus.js` (`pdfModal`), `07-listes.js` | — | L |
| **V3** | Voix : mode Attribuer, fenêtre Voix de la ligne, retrait des indications | 4 | `26-voix.js`, `10-editeur.js`, `20-editeur-pc.js`, `14-voix.css`, `02` (`normalizeSong`, format) | — | L |
| **F1** | Recherche : composant `songPicker`, moteur par mots, panneau de filtres, nouvelle disposition, menu + (et retrait de « Créer de zéro » de l'import), UG en fin de liste, couleurs des étiquettes, retrait du tri et de la sélection | 5 | `31-filtres.js`, `18-filtres.css`, `05-recherche-artistes.js`, `02-recherche.css`, `index.html`, `25-groupe.js` (retrait `ssel` de la recherche) | — | L |
| **F2** | Envoyer à Mélod'IMT avec le composant, pré-tri, pastilles | 6 | `25-groupe.js` | F1 | M |

### Vagues

```
Vague 1 (en parallèle, jusqu'à 10 fils) : S1  S2  S3  S4  S5  H1  C1  V3  F1  X1
Vague 2 : F1 → F2
          C1 → O1
          (H1 fusionnée → chaque PR suivante met le guide à jour ;
           la recherche dans l'aide passe sur le moteur de F1 dès qu'il est fusionné)
```

- **Chemin le plus long** : C1 → O1. Les deux touchent la synchro et le stockage : ce sont les tâches les
  plus risquées. C1 est à démarrer en premier. Toutes deux sont à tester avec une vraie bibliothèque, perso
  et groupe, et une connexion coupée en pleine édition.
- **Conflits attendus, tous légers** :
  - `13-plus-creer.js` : S1, H1, O1. Fusionner S1 en premier, car elle pose `prefBlock`.
  - `10-editeur.js` : S4, V3. S4 est petite, la fusionner d'abord.
  - `index.html` et `sw.js` : H1, F1, O1 et X1 déclarent leurs fichiers.
  - `13-plus-creer.js` : C1 ajoute aussi une ligne (compteur), sans conflit sérieux.
- **Rapides à livrer d'abord** : S5, S4, S2, puis S1 et S3.
- Pour H1, le texte des 13 chapitres est rédigé par le fil H1 et relu par Max avant la fusion.
