# Specs 4.3 : navigation de Plus, recherche en bas, listes, petites retouches

Specs du 20 décembre 2026, à partir de la 4.07 (vague 4.2 fusionnée), d'après les retours de Max du
20 décembre. Questions tranchées par Max le 20 décembre (section 10), avec ses ajouts du même jour
(pastilles de filtres en couleur de surlignage, boutons de filtre en icône seule, texte de l'Analyse
adapté au profil). **Document validé : le développement peut démarrer.**

Sommaire :

1. Plus garde sa sous-page
2. Filtres : pastilles en couleur, boutons en icône, artistes favoris en filtre
3. Barre de recherche en bas : réglage permanent et ajustements
4. Vue d'une liste : glisser-déposer, Retirer dans un menu ⋯
5. Réglages de la scène : défilement avant métronome
6. Téléphone : hauteur de la fenêtre « Envoyer à Mélod'IMT »
7. Petits textes d'aide remplacés par les boutons ?
8. « Ajouter une chanson » : bouton ? sur la ligne du titre
9. Couleurs : pastille « D » et nuancier sur une ligne
10. Décisions
11. Découpage en tâches

---

## 1. Plus garde sa sous-page

- Constat : l'action `tab` (`js/15-actions.js`) fait `show(v)`. Toucher l'onglet Plus depuis un autre
  onglet ramène toujours à la page principale de Plus (`more`), même si on était dans une sous-page
  (`mset`, `S.moreSec`). Pour tester un réglage, il faut retrouver la sous-page et le réglage à chaque fois.
- Changement, sur le modèle de l'onglet Listes (qui le fait déjà avec `S.curList`) :
  - On est dans une sous-page de Plus et on va sur un autre onglet (Recherche, Chanson, Listes…) : en
    revenant par l'onglet Plus, **on retrouve la même sous-page, à la même position de défilement**.
  - On est déjà dans une sous-page de Plus et on touche l'onglet Plus : retour à la page principale de
    Plus (et la sous-page est oubliée).
  - La flèche Retour de la sous-page ramène aussi à la page principale et oublie la sous-page.
- Concerne aussi Plus › Aide et guide : la page du guide ouverte (`S.aide.p`) et la recherche du guide
  sont gardées.
- Position de défilement : gardée en mémoire seulement (pas d'écriture), restaurée après le rendu. Le
  reste (`sessionStorage` `sb.resume`) ne change pas.

## 2. Filtres : pastilles en couleur, boutons en icône, artistes favoris en filtre

### 2.1 Pastilles des filtres actifs en couleur de surlignage

- Constat (`css/18-filtres.css`, `.pills .pill`) : les pastilles des filtres actifs ont le fond `--ink` et
  le texte `--bg`, donc blanches en thème sombre et noires en thème clair.
- Changement : elles prennent la **couleur de surlignage** (`--acc`, qui suit le réglage Couleur de
  surlignage de la 4.2), avec un texte lisible dessus (même couleur de texte que les autres boutons
  `.on` sur `--acc`, contraste vérifié pour chaque couleur du nuancier, en clair et en sombre).
- Les pastilles « Sans … » (`.pill.no`, contour rouge) restent comme aujourd'hui : elles disent une
  exclusion.
- Partout où `songPicker` affiche des pastilles : Recherche, Envoyer à Mélod'IMT, autres écrans de choix.

### 2.2 Bouton Filtres : l'icône seule

- Constat : à droite du champ de recherche, le bouton `.spfb` (`js/31-filtres.js`) affiche l'icône
  entonnoir et le mot « Filtres » (« Filtres · 2 » quand des filtres sont actifs).
- Changement : **l'icône seule**, bouton carré de la même hauteur que le champ. Libellé accessible et
  info-bulle : « Filtres » (« Filtres, 2 actifs »). Quand des filtres sont actifs, l'icône prend la couleur
  de surlignage et une petite pastille ronde affiche le nombre (comme un badge) ; panneau ouvert, le bouton
  garde son état `.on` actuel.
- Le champ de recherche gagne la place libérée.

### 2.3 Artistes favoris : une étoile à côté du champ

- Constat : depuis la 4.2 (§ 1.5), Recherche › Artistes affiche toujours en tête une rangée de pastilles
  « Artistes favoris » (`js/05-recherche-artistes.js`, `.afavs`). Ce n'est pas ce que Max voulait : ça prend
  de la place en permanence.
- Changement : la rangée « Artistes favoris » disparaît. À droite du champ « Chercher un artiste », à la
  place du bouton Filtres des chansons et au même format (§ 2.2), un **bouton étoile** :
  - inactif : étoile vide (contour), couleur normale des icônes ;
  - actif : étoile pleine, **couleur de surlignage** ; la liste ne montre que les artistes favoris.
  - **Aucune pastille** n'apparaît sous le champ quand il est actif : la couleur de l'étoile suffit.
  - Libellé accessible « Artistes favoris seulement », `aria-pressed`.
- Le filtre se combine avec la recherche tapée. Le compteur dit « 3 artistes favoris ». Il est mémorisé
  comme les filtres des chansons (pendant la session).
- Sans aucun artiste favori, le bouton reste visible ; actif, la liste vide dit comment en ajouter
  (étoile sur la page d'un artiste).
- « Récemment consultés » reste en cartes, inchangé.
- La synchronisation des artistes favoris (A1) ne change pas.

## 3. Barre de recherche en bas : réglage permanent et ajustements

### 3.1 Réglage permanent

- Le réglage « Barre de recherche : En haut | En bas » (Plus › Disposition, téléphone) n'est plus un
  essai : retirer les commentaires « essai », garder la classe `body.sb` et le bloc CSS dédié. Valeur par
  défaut : **En haut**, comme aujourd'hui (Q3).
- Le guide (`js/30-aide.js`) le présente comme un réglage normal.

### 3.2 Sous-onglets juste au-dessus du champ

- Onglet Recherche : avec la barre en bas, les sous-onglets **Chansons | Artistes** (`#smode`,
  `index.html`) quittent le haut de l'écran et se placent **juste au-dessus du champ de recherche**, dans
  le bloc ancré en bas (au-dessus des pastilles de filtres et du champ ; le panneau de filtres ouvert reste
  au-dessus de tout).
- Fenêtre « Envoyer à Mélod'IMT » (`js/25-groupe.js`) : de même, les sous-onglets **Chansons | Listes**
  (`#gstabs`) se placent juste au-dessus de la barre de recherche, en bas. Dans le sous-onglet Listes, le
  champ « Chercher une liste » (`#gsq`) passe lui aussi en bas (il reste en haut aujourd'hui).

### 3.3 Toutes les barres de recherche suivent le réglage

En plus de Recherche, des écrans `songPicker` et de « Ajouter à une liste » (déjà faits) :

- **Listes** : le champ « Chercher une liste » (`#lq`, `js/07-listes.js`) est ancré en bas, au-dessus de
  la barre d'onglets, comme dans Recherche.
- **Aide et guide** : le champ « Chercher dans le guide » (`#aidq`, `js/30-aide.js`) est ancré en bas,
  comme dans Recherche.
- **Ajouter des chansons à une liste** (`addSongsModal`, `js/07-listes.js`) : aujourd'hui le champ
  `#mq` reste en haut de la fenêtre et part avec les premières chansons quand on fait défiler. Avec la
  barre en bas : le champ est collé en bas de la fenêtre (au-dessus du bouton Terminé), la liste défile
  au-dessus. Avec la barre en haut : le champ reste collé en haut (il ne doit plus partir au défilement,
  dans les deux cas).
- Même comportement partout : le champ monte avec le clavier (`--kb`), la barre d'onglets se cache
  quand le clavier est ouvert, la dernière ligne de la liste ne passe pas sous la barre (`--sbh`, à
  mesurer pour chaque écran et pas seulement `#v-search`).
- Règle générale pour la suite : toute nouvelle barre de recherche suit ce réglage.

## 4. Vue d'une liste : glisser-déposer, Retirer dans un menu ⋯

- Constat (`js/07-listes.js`, `rList`) : chaque chanson a trois boutons, ↑ Monter, ↓ Descendre et ✕
  Retirer de la liste. Les flèches sont lentes pour un grand déplacement, la croix est facile à toucher
  par erreur.
- Changement :
  - **Glisser-déposer** pour changer l'ordre, sur le modèle des parties de l'éditeur (E2 : poignée
    `pgrip`, `js/10-editeur.js`). Une poignée ⠿ à gauche de chaque ligne : on la prend et on glisse
    (doigt ou souris), la ligne suit, les autres s'écartent, la liste défile quand on approche du bord.
    Toucher le reste de la ligne ouvre toujours la chanson.
  - Les boutons ↑ et ↓ disparaissent.
  - La croix est remplacée par un bouton **⋯**, au même endroit, qui ouvre un petit menu :
    « Retirer de la liste » (en rouge), plus « Monter tout en haut » et « Descendre tout en bas » (Q4
    Q4), qui servent aussi d'alternative au glisser pour le clavier et les lecteurs d'écran.
- Liste du groupe : mêmes règles qu'aujourd'hui pour qui peut modifier l'ordre (pas de changement de
  droits).
- Un ordre changé s'enregistre et se synchronise comme aujourd'hui (une écriture à la fin du glisser,
  pas à chaque ligne survolée).

## 5. Réglages de la scène : défilement avant métronome

- Dans la fenêtre « Réglages de la scène » (`stageSetHTML`, `js/19-lecture.js`), le bloc **Défilement
  automatique** passe avant le bloc **Métronome**. Ordre : réglages de la pédale et du pas, Défilement
  automatique, Métronome, Terminé.

## 6. Téléphone : hauteur de la fenêtre « Envoyer à Mélod'IMT »

- Constat : sur téléphone, la carte de la fenêtre est limitée à `86vh` (`#modal .card`,
  `css/09-composants.css`) et la liste à `min(52vh, 480px)` (`.gsres`, `css/02-recherche.css`). Les
  deux ne s'additionnent pas juste : un petit défilement apparaît dans la carte, et on ne voit en entier
  que le titre ou le bouton Continuer.
- Correction : sur téléphone, la carte devient une colonne flexible (`display: flex; flex-direction:
  column`) de hauteur bornée à la zone visible (`dvh`, en tenant compte du clavier `--kb`). Titre,
  sous-onglets et bouton Continuer gardent leur taille ; seule la liste (`.gsres`) prend la place restante
  et défile (`flex: 1; min-height: 0; max-height: none`). La carte elle-même ne défile plus.
- Vérifier aux tailles 360 × 640, 390 × 844 et 430 × 932, barre en haut et en bas, clavier ouvert et
  fermé, sous-onglets Chansons et Listes, et sur l'écran de récapitulatif.
- Le même modèle sert à « Ajouter des chansons à une liste » (§ 3.3).

## 7. Petits textes d'aide remplacés par les boutons ?

Depuis la 4.1 (H1), les écrans principaux ont un bouton ? qui ouvre la bonne page du guide. Les petits
textes d'explication qui restent prennent de la place pour rien. Décision de Max (Q5) : colonne
« Décision » ci-dessous. Les messages d'état (« Vidéo reconnue », « Lien non
reconnu », « Touche le nouvel emplacement… » avec Annuler, erreurs) ne sont pas concernés : ils restent.

### 7.1 Écrans qui ont un bouton ?

| # | Écran | Texte | Où | Décision |
|---|---|---|---|---|
| T1 | Éditeur, mode Accords | « Touche une lettre ou un « · » (espace) pour placer un accord pile sur la bonne syllabe. Touche un accord pour le changer, le déplacer ou le retirer. » | `#ehint`, `10-editeur.js` | Supprimer |
| T2 | Éditeur, mode Paroles | « Modifie les paroles : les accords et les voix suivent le texte. Entrée crée une ligne, retour arrière en début de ligne fusionne avec la précédente. Pour une harmonie ou un chœur : ⋯ de la ligne → « Ligne de voix »… » | `#ehint` | Supprimer |
| T3 | Éditeur, mode Texte | « Édite tout en texte : [Am] avant la syllabe, « ## Refrain @1:23 » pour une partie… » | `#ehint` | Supprimer |
| T4 | Éditeur, mode Texte | Dépliant « Aide sur le format texte » (aide-mémoire de la syntaxe, sous le champ) | `details.help` | Garder (replié, il ne prend qu'une ligne, et c'est un aide-mémoire qu'on consulte en tapant) |
| T5 | Éditeur, après « Créer » | Bannière « Étape 3 : touche une lettre pour poser un accord sur la bonne syllabe… » avec OK | `10-editeur.js` | Garder (une seule fois, se ferme avec OK) |
| T6 | Infos de la chanson | « Idéalement celle de la version originale (la vidéo). » sous Tonalité de base | `10-editeur.js` | **Garder** (choix de Max) |
| T7 | Ajouter une chanson | Dépliant « Comment importer ? » (3 étapes) | `index.html` `.impdet` | Supprimer (le guide `premiers-pas` est mis à jour en conséquence) |
| T8 | Ajouter une chanson | « Avec un lien Ultimate Guitar, le titre et l'artiste sont proposés sans connexion, s'ils sont vides. » sous Source | `#isrch` | Supprimer |
| T9 | Ajouter une chanson et Créer | « Le bouton ouvre YouTube avec le titre et l'artiste : copie le lien de la bonne vidéo et colle-le ici. » (champ vide) | `updYtHint` | Supprimer le texte du champ vide ; garder « Vidéo reconnue » et « Lien non reconnu » |
| T10 | Envoyer à Mélod'IMT | Sous-titre « Les chansons envoyées deviennent communes, les listes sont déplacées dans le groupe. » | `25-groupe.js` | Supprimer (gagne aussi de la hauteur, § 6) |
| T11 | Vue Guitariste | « Capo 2 : les accords affichés sont les formes à jouer (forme G = son A) » | `.gtinfo`, `27-vues.js` | Garder (information sur ce qui est affiché, pas une explication) |
| T12 | Compte et groupe, déconnecté | « Connecte-toi avec ton compte Google pour retrouver tes chansons et tes listes sur tous tes appareils… » | `22-synchro.js` | Garder (dit pourquoi se connecter, affiché seulement sans compte) |
| T13 | Données sur cet appareil | Explication de « Complètes » / « En ligne seulement » | `32-stockage.js` | Garder (dit la conséquence d'un choix qui retire des données) |
| T14 | Écrans de comparaison (ordinateur) | « ↑ ↓ chanson, J K changement » | `24-diff.js` | Garder (raccourcis clavier) |

### 7.2 Écrans sans bouton ?

Ces textes ne sont pas couverts par un bouton ? : ils sont **gardés**, avec une correction pour T17.

| # | Écran | Texte | Où |
|---|---|---|---|
| T15 | Créer, étape Paroles | « Écris ou colle les paroles. Sépare chaque partie par une ligne vide. Tu peux commencer une partie par « [Refrain] »… » | `13-plus-creer.js` |
| T16 | Chanson à compléter | Étapes « Ouvre la grille sur UG… » et « Les versions « Official » et « Pro » d'UG ne se copient pas en texte… » | `08-chanson.js` |
| T17 | Analyse | « Touche un accord pour le voir au piano. » et note de bas « L'analyse est une aide… » | `11-analyse.js` |

- **Correction de T17** : toucher un accord de l'Analyse ouvre le diagramme de guitare en vue Guitariste
  (`isGuitar()` → `gtModal`, `11-analyse.js`) et le piano sinon. Le texte suit : « Touche un accord pour
  voir son diagramme à la guitare. » en vue Guitariste, « …pour le voir au piano. » sinon (même logique que
  la bannière du mode apprentissage, `08-chanson.js`). Vérifier les autres textes qui parlent du piano au
  même endroit (guide, info-bulles).
| T18 | Éditeur de partition | « Choisis une durée puis touche une note… » | `12-partitions.js` |
| T19 | Plus (toutes les sous-pages) | Les phrases grises sous chaque réglage (ex. « Paroles, en lecture, en mode scène et dans le PDF. ») | `prefBlock`, `13-plus-creer.js` |

- Pour chaque texte supprimé, vérifier que la page du guide ouverte par le bouton ? de l'écran contient
  bien l'information (sinon l'y ajouter), et retirer du guide les renvois au texte supprimé (ex. « touche
  **Comment importer ?** pour la lire », `30-aide.js`).

## 8. « Ajouter une chanson » : bouton ? sur la ligne du titre

- Constat : sur téléphone, le titre « Ajouter une chanson » (`#v-import h1`) et le bouton ? ajouté par
  `30-aide.js` ne tiennent pas sur une ligne : le ? passe seul à la ligne.
- Correction : le titre et le bouton restent sur **une seule ligne** (`display: flex; align-items:
  center; gap`, sans retour à la ligne), le bouton juste après le titre. Sur téléphone, la taille du
  titre se réduit au besoin (`clamp()`, jusqu'à environ 22 px) ; si ça ne suffit toujours pas, le titre
  se termine par « … » plutôt que de pousser le bouton.
- Appliquer la même règle à tous les titres qui portent un bouton ? (`h1 .hlpb`, `h2 .hlpb`,
  `css/17-aide.css`), et vérifier les titres longs : « Envoyer à Mélod'IMT », « Données sur cet appareil ».

## 9. Couleurs : pastille « D » et nuancier sur une ligne

S'applique à « Couleur de surlignage » et à chaque « Couleur des parties » (`swatchHL`, `swatchPC`,
`js/13-plus-creer.js` ; styles `css/21-perso.css`).

- **Plus de bouton « Par défaut »** : à la place, une pastille de la couleur par défaut (le jaune actuel
  pour le surlignage, la couleur d'origine du type pour les parties) avec un **« D »** au centre. La
  choisir revient au défaut (valeur vide, comme aujourd'hui). Libellé accessible : « Par défaut ».
  - Surlignage : le nuancier contient déjà le « jaune actuel », identique au défaut. Pour éviter deux
    pastilles identiques, le jaune du nuancier disparaît et la pastille D le remplace (les comptes qui ont
    choisi ce jaune passent au défaut, rendu identique).
  - Parties : si une couleur du nuancier est identique à la couleur d'origine du type, même règle (pas
    de doublon de la pastille D).
- **Une seule ligne avec défilement horizontal** : toutes les pastilles d'un nuancier tiennent sur une
  ligne qui défile horizontalement (doigt, molette traduite en défilement horizontal sur ordinateur,
  clavier).
  - **La couleur choisie est en première position**, séparée des autres par un petit trait vertical
    (`--line`). Elle garde sa coche. Si c'est le défaut, la pastille D est en premier.
  - Les autres suivent dans l'ordre fixe du nuancier (D compris quand elle n'est pas choisie, en tête des
    autres). L'ordre ne bouge qu'après le choix ; la ligne revient alors au début pour montrer le choix.
  - Un léger fondu sur le bord droit montre qu'il y a d'autres couleurs.
- Hauteur gagnée : la section Couleur des parties passe de plusieurs lignes par type à une ligne par
  type (avec le nom du type au-dessus ou à gauche, au choix du fil selon la place).

---

## 10. Décisions (Max, 20 décembre 2026)

Toutes les recommandations sont validées, sauf ce qui suit :

| # | Question | Décision |
|---|---|---|
| Q1 | Filtre des artistes favoris | **une étoile seule** à côté du champ, vide ou en couleur de surlignage, sans pastille (§ 2.3) |
| Q2 | Plus garde la position de défilement | A : oui (§ 1) |
| Q3 | Position par défaut de la barre de recherche | A : En haut (§ 3.1) |
| Q4 | Menu ⋯ d'une chanson de liste | B : Retirer, Monter tout en haut, Descendre tout en bas (§ 4) |
| Q5 | Petits textes | recommandations, sauf **T6 gardé** ; T17 adapté au profil (§ 7) |
| — | Pastilles des filtres actifs | en couleur de surlignage (§ 2.1) |
| — | Bouton Filtres | icône seule, avec le nombre en badge (§ 2.2) |
| — | Couleurs | jaune retiré du nuancier de surlignage, remplacé par la pastille D (§ 9) |

## 11. Découpage en tâches

Conventions inchangées (voir specs 4.2, § 12) : pas de changement de `APPV` dans les PR ; `node --check` ;
tests Playwright 390 × 844, 1024 × 768 et 1440 × 900 ; mise à jour de `FICHE-PROJET.md` et du guide.

| Id | Tâche | Sections | Fichiers principaux | Dépend de | Taille | Modèle |
|---|---|---|---|---|---|---|
| **N1** | Plus garde sa sous-page ; scène : défilement avant métronome | 1, 5 | `15-actions.js` (`tab`, `msec`), `13-plus-creer.js`, `30-aide.js`, `19-lecture.js` | — | S | Haiku |
| **F1** | Filtres : pastilles en couleur de surlignage, bouton en icône, étoile des artistes favoris | 2 | `31-filtres.js`, `05-recherche-artistes.js`, `18-filtres.css`, `02-recherche.css` | — | S | Sonnet |
| **B1** | Recherche en bas : permanent, sous-onglets en bas, Listes, guide, Ajouter des chansons ; hauteur de la fenêtre Envoyer à Mélod'IMT | 3, 6 | `31-filtres.js`, `18-filtres.css`, `07-listes.js`, `30-aide.js`, `25-groupe.js`, `02-recherche.css`, `09-composants.css`, `index.html` | F1 (même zone de `05-recherche-artistes.js` et `18-filtres.css`) | M | Sonnet |
| **L1** | Vue d'une liste : glisser-déposer et menu ⋯ | 4 | `07-listes.js`, `15-actions.js`, `04-listes.css` | B1 si `07-listes.js` se chevauche (zones différentes, conflit léger) | M | Sonnet |
| **X1** | Petits textes retirés, bouton ? sur la ligne du titre | 7, 8 | `10-editeur.js`, `index.html`, `06-ajout-import.js`, `05-recherche-artistes.js` (`updYtHint`), `25-groupe.js`, `30-aide.js`, `17-aide.css`, `11-analyse.js` (T17) | B1 pour `25-groupe.js` | S | Haiku |
| **C1** | Couleurs : pastille D, une ligne avec défilement | 9 | `13-plus-creer.js`, `21-perso.css`, `theme-initial.js` (`HL_SET`) | — | S | Sonnet |

```
Vague 1 (en parallèle) : N1  F1  L1  C1  X1
Vague 2 :                F1 → B1   (fusionner X1 avant B1 pour 25-groupe.js, ou l'inverse)
```

- À tester avec soin : B1 sur un vrai téléphone (clavier virtuel, iOS et Android) ; L1 au doigt sur
  téléphone (le glisser ne doit pas déclencher le défilement de la page ni l'ouverture de la chanson) et à
  la souris.
