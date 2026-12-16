# Specs 4.1 : finitions, aide, mode en ligne, voix rapides, nouvelle recherche

Specs du 17 décembre 2026, à partir de la 4.04 (vague 3 de la 4.0 fusionnée). Les questions ouvertes sont
dans la section 7, chacune avec une option recommandée. **Rien n'est développé tant que Max n'a pas validé
ce document.**

Sommaire :

1. Petits réglages
2. Aide et guide intégrés (wiki)
3. Mode « en ligne seulement » et nettoyage des données locales
4. Voix : saisie rapide et fenêtre « Voix de la ligne »
5. Refonte de l'onglet Recherche
6. Fenêtre « Envoyer à Mélod'IMT »
7. Questions ouvertes
8. Découpage en tâches et planning parallèle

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
| Dernière sauvegarde | voir Q1 (recommandé : dernière synchro réussie, sinon dernier fichier exporté) |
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

### 1.11 Analyse : plus de suggestions de découpage

- Les suggestions de découpage (`k: 'cut'`, `js/11-analyse.js`) ne sont pas pertinentes. Exemple :
  « Découper Couplet avant « Ooh, I gave you my key » : la grille du début de la partie recommence ici ».
- Recommandation (Q2) : retirer **tous** les types de découpage :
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
  et elles suivent le thème clair ou sombre. Pas de captures (Q3).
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
pas ». Pas de visite guidée qui bloque l'écran (Q3).

### 2.5 Maintenance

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
- Hors ligne, que reste-t-il ? C'est la question Q4. Recommandation : rien, sauf la file d'attente. L'app
  affiche « Hors ligne : en mode en ligne seulement, tes chansons ne sont pas sur cet appareil » avec un
  bouton « Réessayer ».

### 3.3 Démarrage et coût

- **À l'ouverture** :
  - squelette de chargement « Chargement de ta bibliothèque… » ;
  - l'app attend la connexion Google puis le premier `onSnapshot` de chaque collection (perso, groupe,
    listes) avant d'afficher la recherche ;
  - la dernière vue ouverte est rétablie ensuite.
- **Coût Firestore** : une lecture par chanson et par liste à chaque ouverture. Pour 400 chansons, cela fait
  environ 800 lectures, très loin du quota gratuit (50 000 lectures par jour). Le cache persistant de
  Firestore n'est **pas** activé : ce serait de nouveau du stockage local.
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
- **Déconnexion en mode en ligne seulement** : tout disparaît de l'appareil. L'app revient en mode
  Complètes, vide, avec l'écran de bienvenue.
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
  outils. Sur téléphone, il est dans le menu ⋯ de l'éditeur. Recommandation Q7 : éditeur seulement.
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
- L'écran d'import garde son propre bouton « Créer de zéro » (pour qui arrive par le partage Android).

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
- Les étiquettes « dans les paroles » restent. Une recherche qui trouve dans les paroles montre en plus un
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

## 7. Questions ouvertes

Chaque question a une option recommandée (★). Les autres choix de ce document sont des propositions que tu
peux aussi modifier.

| # | Question | Options | Recommandation |
|---|---|---|---|
| Q1 | « Dernière sauvegarde » en bas de Plus | A. dernière synchro en ligne réussie, sinon dernier fichier exporté · B. toujours le dernier fichier exporté · C. les deux sur deux lignes | ★ A |
| Q2 | Suggestions de découpage de l'analyse | A. retirer tous les types · B. retirer seulement « la grille recommence » | ★ A |
| Q3 | Forme de l'aide | A. guide intégré hors ligne + boutons `?` aux endroits clés · B. guide seul · C. A + visite guidée au premier lancement | ★ A |
| Q4 | En ligne seulement, sans réseau | A. rien, sauf les modifications en attente · B. garder les 30 dernières chansons ouvertes · C. garder les listes « épinglées » | ★ A |
| Q5 | Choisir le mode | A. réglage par appareil + proposition à la première connexion sur un ordinateur · B. réglage seulement | ★ A |
| Q6 | Indications existantes (solo, tutti…) | A. les supprimer, données comprises (le format texte `<…>` est encore lu sans erreur, puis ignoré) · B. les garder dans les données sans les afficher | ★ A |
| Q7 | Où attribuer les voix rapidement | A. dans l'éditeur · B. aussi depuis la lecture, sans ouvrir l'éditeur | ★ A |
| Q8 | Place du bouton d'ajout | A. bouton + dans l'en-tête de la recherche, menu Importer / Créer de zéro · B. bouton rond flottant en bas à droite | ★ A |
| Q9 | Ordre sans recherche, une fois le tri retiré | A. par titre · B. dernière modification en premier | ★ A |
| Q10 | Inclure ou exclure dans les filtres | A. pastilles à trois états (indifférent, avec, sans) · B. deux groupes « Avec » et « Sans » | ★ A |
| Q11 | Chansons déjà communes dans Envoyer | A. section séparée en bas, repliée · B. masquées, avec un filtre pour les montrer | ★ A |

---

## 8. Découpage en tâches et planning parallèle

### Conventions (inchangées, rappel)

- Les PR ne changent pas `APPV` ni `VERSION` : la version monte à la fusion, une PR après l'autre.
- Tout nouveau fichier est déclaré dans `index.html` et dans `FILES` de `sw.js`. Numéros réservés :
  - `js/30-aide.js` et `css/17-aide.css` (H1) ;
  - `js/31-filtres.js` et `css/18-filtres.css` (F1) ;
  - `js/32-stockage.js` (O1).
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
| **S3** | Lecture : volet redimensionnable, titre aligné en vertical, surlignage de la partie atteinte, espace paroles/grilles | 1.5, 1.6, 1.9, 1.10 | `19-lecture.js`, `11-lecture.css`, `12-editeur-pc.css`, `05-chanson.css`, `03-rendu.js`, `15-actions.js` (`goto`) | — | M |
| **S4** | Éditeur téléphone et choix d'accord : flèche en bas, étiquette Basse | 1.7, 1.8 | `08-chanson.js`, `10-editeur.js`, `09-composants.css` | — | S |
| **S5** | Analyse sans découpage | 1.11 | `11-analyse.js` | — | S |
| **H1** | Aide et guide : moteur, rendu, recherche, 13 chapitres, boutons `?` | 2 | `30-aide.js`, `17-aide.css`, `13-plus-creer.js` (section), petits ajouts d'un bouton `?` dans quelques écrans | — | L |
| **O1** | En ligne seulement : stockage mémoire, file d'attente, démarrage, bascule, nettoyage, ligne Stockage du bas de Plus | 3 | `32-stockage.js`, `00-noyau.js` (`DB`), `22-synchro.js`, `17-demarrage.js`, `13-plus-creer.js` | S1 pour la ligne Stockage (sinon, la laisser à la fusion) | XL |
| **V3** | Voix : mode Attribuer, fenêtre Voix de la ligne, retrait des indications | 4 | `26-voix.js`, `10-editeur.js`, `20-editeur-pc.js`, `14-voix.css`, `02` (`normalizeSong`, format) | — | L |
| **F1** | Recherche : composant `songPicker`, moteur par mots, panneau de filtres, nouvelle disposition, menu +, UG en fin de liste, retrait du tri et de la sélection | 5 | `31-filtres.js`, `18-filtres.css`, `05-recherche-artistes.js`, `02-recherche.css`, `index.html`, `25-groupe.js` (retrait `ssel` de la recherche) | — | L |
| **F2** | Envoyer à Mélod'IMT avec le composant, pré-tri, pastilles | 6 | `25-groupe.js` | F1 | M |

### Vagues

```
Vague 1 (en parallèle, jusqu'à 9 fils) : S1  S2  S3  S4  S5  H1  O1  V3  F1
Vague 2 : F1 → F2
          (H1 fusionnée → chaque PR suivante met le guide à jour ;
           la recherche dans l'aide passe sur le moteur de F1 dès qu'il est fusionné)
```

- **Chemin le plus long** : O1. C'est la tâche la plus risquée, parce qu'elle touche le stockage. À démarrer
  en premier et à tester avec une vraie bibliothèque, perso et groupe, connexion coupée en pleine édition.
- **Conflits attendus, tous légers** :
  - `13-plus-creer.js` : S1, H1, O1. Fusionner S1 en premier, car elle pose `prefBlock`.
  - `10-editeur.js` : S4, V3. S4 est petite, la fusionner d'abord.
  - `index.html` et `sw.js` : H1, F1, O1 déclarent leurs fichiers.
- **Rapides à livrer d'abord** : S5, S4, S2, puis S1 et S3.
- Pour H1, le texte des 13 chapitres est rédigé par le fil H1 et relu par Max avant la fusion.
