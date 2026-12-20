# Specs 4.2 : confort d'édition, mode scène, lecture horizontale, personnalisation

Specs du 20 décembre 2026, à partir de la 4.06 (vague 2 de la 4.1 fusionnée), d'après les retours de Max du
20 décembre. Toutes les questions ont été tranchées par Max le 20 décembre (section 11), avec ses
ajouts du même jour (artistes favoris, bouton Fermer du choix d'accord, plan en mode Édition, police des
accords, PDF). **Document validé : le développement peut démarrer.**

Sommaire :

1. Petites corrections (dont artistes favoris)
2. Texte des chansons : mots entiers, N.C., répétitions à l'import
3. Mode scène
4. Lecture horizontale
5. Défilement automatique : vitesses fines, vitesse par chanson
6. Éditeur : volet d'accords, bouton Fermer
7. Éditeur : enregistrer, structure et répétitions
8. Fenêtres : infos de la chanson, Ajouter à une liste, Analyse, Import
9. Grilles chargées
10. Personnalisation : page Plus, polices, couleurs, recherche en bas, réglages du compte
11. Décisions
12. Découpage en tâches et planning parallèle

---

## 1. Petites corrections

### 1.1 Recherche sur ordinateur : « Récemment ouvertes » ne défile pas

- Constat : sur ordinateur, la liste « Récemment ouvertes » (`js/05-recherche-artistes.js`, bloc
  `.recent`) est coupée et ne défile pas.
- Correction : la liste défile, sur tous les formats. Sur ordinateur, elle peut défiler horizontalement
  (rangée de cartes, avec la molette traduite en défilement horizontal comme en lecture horizontale) ou
  verticalement dans une hauteur limitée ; le fil choisit selon la disposition actuelle et le dit dans
  sa PR. Vérifier aussi à la souris (glisser, molette) et au clavier (Tab).

### 1.2 Étiquettes en tête de chanson : cohérence avec le thème, Tonalité cliquable

- Constat (bug introduit par la nouvelle recherche, F1) : `css/18-filtres.css` redéfinit `.pill` pour
  tout l'app (`background: var(--ink); color: var(--bg)`). Les étiquettes Tonalité, Capo, BPM, Vidéo, lien
  UG en tête de chanson (`js/08-chanson.js`, `songHead`) héritent de ce style : claires en thème sombre,
  sombres en thème clair.
- Correction : limiter le style des filtres à leur conteneur (`.pills .pill`, ou une classe propre
  `.fpill`) et retrouver le style de `css/05-chanson.css` (fond `--s1`, texte `--ink`, `--ch` pour les
  étiquettes accentuées). Vérifier les autres usages de `.pill` (`16-vues.css`, `.pill.myv`).
- Nouveau : toucher l'étiquette **Tonalité** ouvre l'Analyse du morceau (comme `data-a="anopen"`).
  L'étiquette devient un bouton, avec le même style.

### 1.3 Retrait du bouton ♯/♭ des outils

- Constat : en bas à gauche des outils de la chanson, le bouton `data-a="acc"` (« Afficher en dièses /
  bémols », champ `s.fl`) fait doublon avec l'Analyse, qui corrige déjà l'orthographe des accords.
- Changement : le bouton disparaît. Le bouton « Plus d'options » (`smenu`), à sa droite, prend la place
  libérée (deux cases de la grille `g6`).
- Chansons existantes (Q4 : B) : le choix dièses / bémols fait avec ce bouton (`s.fl`) est oublié, toutes
  les chansons repassent en affichage automatique. Le champ est retiré au chargement (`normalizeSong`) et
  n'est plus écrit. L'Analyse reste le moyen de corriger l'orthographe des accords.
  - À vérifier par le fil : si l'Analyse s'appuie elle-même sur `s.fl` pour enregistrer sa correction,
    garder le champ pour elle seule et ne remettre à zéro que les valeurs posées par l'ancien bouton
    (indiscernables : dans ce cas, le dire dans la PR et tout remettre à zéro).

### 1.5 Artistes favoris : synchronisés et affichés en pastilles

- Constat (`js/00-noyau.js`, `js/22-synchro.js`) : les artistes favoris sont dans `S.prefs.favArt`, un
  réglage de l'appareil. Les réglages du compte synchronisés (`ACCT`) ne contiennent que `view` et
  `voice`, et n'acceptent que des textes courts : **les artistes favoris ne sont pas synchronisés**.
- Correction : comme les chansons favorites, ils appartiennent au compte. Ils sont synchronisés avec les
  réglages du compte (`users/{uid}/prefs/compte`), voir § 10.5. Jamais envoyés au groupe.
  - Fusion entre appareils : ajout et retrait d'un artiste valent par artiste (un ajout sur un appareil et
    un retrait d'un autre artiste ailleurs sont gardés tous les deux), en s'appuyant sur la base « dernière
    version identique en ligne » déjà utilisée pour les réglages du compte.
  - Première connexion d'un appareil qui a déjà des favoris : union des deux listes.
- Affichage dans Recherche › Artistes : les artistes favoris ne sont plus une rangée de cartes comme
  « Récemment consultés » (`.recent`). Ils deviennent des **pastilles**, dans le style des pastilles de
  filtres (`.pills`, `css/18-filtres.css`) : nom de l'artiste et étoile, sur une ou deux lignes qui
  passent à la ligne. Toucher une pastille ouvre l'artiste. « Récemment consultés » reste en cartes.

### 1.4 Mode apprentissage

- Le bouton « Tous les accords » (`learnall`) du bandeau du mode apprentissage disparaît.
- Le bandeau reste **collé en haut** de la zone de la chanson quand on descend (`position: sticky`), pour
  garder sous la main « Analyse » et « Fermer » sans remonter. En lecture horizontale, il reste au-dessus
  des colonnes.

---

## 2. Texte des chansons : mots entiers, N.C., répétitions à l'import

### 2.1 Ne jamais couper un mot

- Constat : sur téléphone, un mot est parfois coupé en deux au passage à la ligne.
- Cause probable (`js/03-rendu.js`, `unitsHTML`) : la ligne est découpée en morceaux `<span class="u">` à
  chaque accord. Quand un accord tombe **au milieu d'un mot** (« chan[G]son »), le mot est réparti sur deux
  morceaux, et le navigateur peut passer à la ligne entre les deux.
- Correction : les morceaux d'un même mot sont groupés dans un conteneur insécable (`white-space: nowrap`
  ou `display: inline-block`), le retour à la ligne ne se fait qu'entre les mots. Exception : un mot plus
  long que toute la ligne peut être coupé (cas extrême).
- Vérifier aussi les règles `overflow-wrap: anywhere` / `word-break` qui s'appliqueraient au texte des
  chansons, en lecture, en mode scène et dans l'aperçu de l'éditeur, et le PDF (`33-pdf.js`).

### 2.2 « N.C. » reconnu comme un accord

- « N.C. » (No Chord) signifie : silence, on ne joue aucun accord.
- Reconnu partout comme un accord : à l'import texte et UG (variantes `N.C.`, `N.C`, `NC`, `n.c.`), dans
  le choix d'accord de l'éditeur (un bouton « N.C. »), au rendu, dans les grilles (déjà toléré, à unifier).
- Couleur : **gris** (`--mute`), et non la couleur des accords (jaune), pour souligner son côté discret.
  Même règle en lecture, en mode scène, dans l'éditeur, dans les grilles et dans le PDF.
- Ignoré par : la transposition, la détection de tonalité et l'Analyse, la vue Guitariste (pas de
  diagramme), le capo.
- Mode apprentissage : toucher « N.C. » ouvre une petite fenêtre « N.C. : No Chord. On ne joue aucun
  accord : silence, ou seulement la voix. » au lieu du diagramme ou du piano.

### 2.3 Import : « x3 » et « 3x »

- L'import comprend les répétitions écrites avant ou après le nombre : `x3`, `×3`, `x 3`, `3x`, `3×`,
  `3 x`, avec ou sans parenthèses, en fin de ligne ou seules sur une ligne. Elles sont converties dans le
  format interne actuel (le `(×2)` de l'import, `js/02-modele-import-texte.js`).
- Tests à ajouter : une liste d'exemples (dans la PR) avec le résultat attendu de chacun.

---

## 3. Mode scène

### 3.1 Pas de la pédale : 1/8, 1/4, 1/2

- Le réglage « En vertical, un appui descend de » (`stageStep`, `js/13-plus-creer.js`) passe de
  1/4 · 1/2 · 3/4 à **1/8 · 1/4 · 1/2**, avec **1/4 par défaut** (au lieu de 1/2).
- Valeurs enregistrées : `0.75` devient `0.5` ; `0.25` et `0.5` restent ; pas de valeur → `0.25`.

### 3.2 Pas de barre Guitariste, une vignette Capo

- En mode scène, la barre de boutons de la vue Guitariste (`.gtbar`, `js/27-vues.js` : capo, etc.) est
  masquée.
- À la place, si un capo est actif, une vignette discrète « Capo 3 » s'affiche à côté du titre de la
  chanson. Pas de vignette sans capo.

### 3.3 Bouton Réglages (roue dentée) et fenêtre « Réglages de la scène »

- Un bouton roue dentée en haut à gauche, aussi discret que le bouton Quitter (même taille, même
  transparence, mêmes règles d'apparition).
- Il ouvre une fenêtre « Réglages de la scène » qui regroupe :
  - les réglages du mode scène aujourd'hui dans Plus › Lecture et scène (la pédale avance, pas en
    vertical, etc.) ;
  - le **métronome**, complet : marche/arrêt, BPM, mesure, son (repris de la fenêtre du métronome) ;
  - le **défilement automatique**, complet : marche/arrêt, vitesse (avec les pas fins du § 5).
- Les changements s'appliquent tout de suite, sans quitter la scène. Les réglages modifiés ici sont les
  mêmes que ceux de Plus (une seule valeur, pas de copie), sauf le BPM et la vitesse qui sont ceux de la
  chanson (§ 5.2).
- La pédale et le clavier ne font rien tant que la fenêtre est ouverte (pas d'avance par erreur).

---

## 4. Lecture horizontale

### 4.1 Replier l'en-tête

- Tout ce qui est avant la première partie (artiste, étiquettes, bandeaux, mode apprentissage, voix…)
  peut être replié. Il ne reste que le titre et une flèche pour déplier.
- But : gagner de la hauteur pour les colonnes.
- L'état replié est **un réglage mémorisé par appareil** (question Q6), pas par chanson : une fois replié,
  les chansons suivantes s'ouvrent repliées.
- En mode scène, l'en-tête est déjà réduit : pas de changement.

### 4.2 Un geste = une colonne

- Constat (`js/19-lecture.js`) : la molette ajoute `deltaY` à `scrollLeft`, puis un « aimant »
  (`flowSnapLater`) recale la colonne la plus proche quand le défilement s'arrête. Un petit geste avance un
  peu, puis l'aimant le ramène à la colonne de départ : le geste est annulé.
- Nouveau comportement : un geste horizontal court (doigt) ou un cran de molette **passe à la colonne
  suivante ou précédente**, avec une animation douce. Seuil : quelques pixels suffisent ; un geste long
  ou rapide peut sauter plusieurs colonnes (suivre la vitesse du doigt, puis caler).
- Un deuxième cran pendant l'animation va une colonne plus loin (file de gestes), sans à-coup.
- Les pavés tactiles (molette fine, beaucoup de petits événements) : on cumule les deltas d'un même geste
  et on ne passe qu'une colonne par geste.
- Unité de saut : la colonne (question Q7). Quand chaque partie commence une colonne, c'est la même chose
  que « partie suivante ».

---

## 5. Défilement automatique : vitesses fines, vitesse par chanson

### 5.1 Plus de pas entre 1 et 4

- Aujourd'hui : vitesse entière de 1 à 10 (`S.prefs.speed`, boutons `sup` / `sdown`).
- Nouveau (question Q8) : pas de **0,25 de 1 à 4**, puis de 0,5 de 4 à 10. Affichage « vitesse 1,75 ».
- Appui long sur + ou − : la vitesse change en continu.

### 5.2 Vitesse retenue par chanson, synchronisée, propre au compte

- Aujourd'hui, la vitesse est un réglage global de l'appareil : elle n'est **pas** retenue par chanson ni
  synchronisée.
- Nouveau (Q9 : B) : changer la vitesse pendant la lecture ne la retient pas d'office. Un bouton
  **« Retenir pour cette chanson »** apparaît près de la vitesse dès qu'elle diffère de celle de la chanson
  (ou de la vitesse par défaut). Une chanson qui a une vitesse retenue s'ouvre à cette vitesse ; le
  bouton devient alors « Vitesse retenue » (avec l'option de l'oublier). Le réglage de Plus reste la
  vitesse de départ des chansons qui n'en ont pas.
- Le bouton est aussi dans la fenêtre « Réglages de la scène » (§ 3.3).
- C'est une donnée **perso**, comme le favori, la transposition, ma voix, le capo ou les annotations
  perso : synchronisée sur le compte, jamais envoyée au groupe, même pour une chanson commune
  (`js/22-synchro.js`, liste des champs perso en tête de fichier).
- « Oublier la vitesse retenue » remet la chanson sur la vitesse par défaut.

---

## 6. Éditeur : volet d'accords, bouton Fermer

### 6.1 Constat

- En mode Accords de l'éditeur, toucher une lettre ouvre la fenêtre de choix d'accord (`pickerOpen` /
  `rPicker`, `js/10-editeur.js`) en fenêtre centrale. Sur ordinateur et tablette, elle cache le texte
  qu'on édite et il faut la fermer et la rouvrir à chaque accord.

### 6.2 Un volet d'accords

- Sur ordinateur et tablette, le choix d'accord devient un **volet d'accords**, un volet à part entière
  (Q1, décision de Max) :
  - il **ne remplace pas** le volet Plan et outils : il s'y ajoute ;
  - trois positions, au choix dans un réglage « Volet d'accords » (Plus › Disposition) :
    **À côté du volet** (accolé au volet Plan et outils, du même côté, à droite ou à gauche),
    **De l'autre côté** (la chanson encadrée entre les deux volets), **En bas** (bandeau sur toute la
    largeur) ;
  - par défaut : À côté du volet sur ordinateur et tablette en paysage, En bas sur tablette en portrait ;
  - comme le volet Plan et outils, il est **rétractable et redimensionnable** (même poignée, même
    mémorisation de la taille, specs 4.1 § 1.5). Les deux volets ouverts réduisent la place de la chanson :
    chacun peut être replié pour la retrouver.
- Il n'apparaît qu'en mode Accords de l'éditeur.
- Le panneau peut **rester ouvert** tout le mode Accords (épingle). Épinglé :
  - toucher une lettre la sélectionne (curseur visible dans le texte) et le panneau montre l'accord
    présent, sans rien ouvrir ;
  - choisir un accord le pose à cet endroit ; « Retirer », « Déplacer » agissent sur l'accord sélectionné ;
  - flèches du clavier (ordinateur) : lettre précédente/suivante, Entrée pour poser l'accord tapé.
- Non épinglé : il s'ouvre au toucher d'une lettre et se referme après le choix, comme aujourd'hui, mais
  ancré au lieu d'être au centre.
- Contenu inchangé : accords déjà utilisés, fondamentale, qualité, basse, champ texte, Retirer,
  Déplacer. Le réglage de taille (Petite / Moyenne / Grande, `pkSize`) est remplacé par la poignée de
  redimensionnement.

### 6.3 Téléphone (et partout) : bouton Fermer

- Sur téléphone, la fenêtre de choix d'accord reste une fenêtre, mais gagne un bouton **Fermer** bien
  visible, pour sortir sans rien changer quand on a touché une lettre par erreur. Même chose pour la
  fenêtre d'une case de grille (`cellModal` / `rCell`).
- Constat : aujourd'hui, la seule façon de fermer est le retour de l'appareil, qui **renvoie tout en haut
  de la chanson**. À corriger aussi : le retour de l'appareil ferme la fenêtre et laisse l'éditeur à la
  même place (même mécanisme que `keepScroll` / `edAnchor`).
- Fermer ne modifie rien (pas d'entrée dans Annuler).
- Le même bouton Fermer est ajouté au volet d'accords sur ordinateur et tablette (il replie le volet).
  Touche Échap : même effet.

---

## 7. Éditeur : enregistrer, structure et répétitions

### 7.1 « Modifier : les deux / seulement perso / seulement groupe » intégré au bouton Enregistrer

- Aujourd'hui (`js/25-groupe.js`, `grpEdScopeHTML`) : pour une chanson commune, un champ « Modifier : »
  prend une ligne entière en haut de l'éditeur. Il ne sert qu'au moment d'enregistrer (`grpEdSave`).
- Nouveau : le champ disparaît. Le bouton **Enregistrer** gagne une flèche à droite (bouton partagé) :
  - toucher « Enregistrer » enregistre pour les deux (comportement par défaut, inchangé) ;
  - toucher la flèche ouvre un petit menu : « Enregistrer seulement pour moi » et « Enregistrer seulement
    pour le groupe », chacun avec sa phrase d'explication actuelle (« la chanson aura deux versions… »).
- La flèche n'apparaît que pour une chanson commune dans un groupe (mêmes conditions qu'aujourd'hui).
- Mettre à jour la page du guide qui en parle (`js/30-aide.js`, « Modifier : Les deux… »).

### 7.2 Numérotation automatique des couplets

- Une partie de type couplet dont le nom est exactement « Couplet » suivi d'un numéro (`^Couplet \d+$`)
  est **numérotée automatiquement**. Toute autre forme (« Couplet final », « Couplet 2 bis », « Verse ») est
  considérée comme renommée et n'est plus touchée.
- À chaque ajout, suppression, duplication ou déplacement de partie, les couplets numérotés
  automatiquement sont renumérotés dans l'ordre de la chanson : 1, 2, 3… Les couplets renommés ne
  comptent pas (Q10 : B) : « Couplet 1 », « Couplet final », « Couplet 2 ».
- Un nouveau couplet reçoit d'emblée son bon numéro selon sa place (au début, au milieu ou à la fin).
- S'applique dans l'éditeur (téléphone et ordinateur) et à la création de zéro ; pas aux chansons
  existantes tant qu'on ne les modifie pas.

### 7.3 Répétitions explicites : « Écrire en entier »

- Dans l'éditeur, le « ×2 » ou « ×n » d'une ligne, d'un groupe de lignes ou d'une partie devient
  touchable. Il ouvre un petit menu :
  - **Écrire en entier** : la ligne, le groupe ou la partie est recopié n fois à la suite, accords
    compris, et le « ×n » disparaît ;
  - changer le nombre, retirer la répétition (actions existantes, regroupées ici).
- Utile quand « ×2 » est moins clair que le texte écrit deux fois (paroles qui changent un peu, place dans
  la vidéo…).
- Annulable (Annuler de l'éditeur), comme toute modification.

### 7.4 Déplacer les parties quand tout est replié

- Dans l'éditeur, quand toutes les parties sont repliées (« Tout replier »), chaque partie peut être
  **glissée et lâchée** à une autre place.
- Ordinateur : poignée ≡ à gauche de la partie, glisser à la souris. Téléphone et tablette : appui long
  sur la partie, puis glisser ; la liste défile quand on approche du bord.
- Une ligne d'insertion montre où la partie va tomber. Annulable.
- La renumérotation des couplets (§ 7.2) s'applique après le déplacement.
- Les boutons Monter / Descendre existants restent (accessibilité, clavier).
- **Le plan aussi** : dès qu'on est en mode Édition, les parties peuvent être glissées et lâchées dans le
  plan (volet Plan et outils sur ordinateur et tablette, barre du plan sur téléphone et tablette en
  portrait), même si les parties de la chanson ne sont pas repliées. Même geste (poignée à la souris,
  appui long au doigt), même ligne d'insertion, même annulation. Hors mode Édition, le plan ne permet pas
  de déplacer.

---

## 8. Fenêtres : infos de la chanson, Ajouter à une liste, Analyse, Import

### 8.1 Titre de la chanson cliquable : fenêtre « Infos de la chanson »

- Dans l'onglet Chanson (lecture), le **titre** de la chanson devient touchable. Il ouvre une fenêtre
  « Infos de la chanson », modifiable, avec les champs du bloc « Infos de la chanson » de l'éditeur
  (`js/10-editeur.js`, `details.emeta` : titre, artiste, tonalité, BPM, mesure, lien YouTube, source, voix
  de la chanson…).
- Enregistrer dans la fenêtre enregistre la chanson (une entrée dans l'historique des versions), sans
  passer par l'éditeur. Pour une chanson commune, le bouton Enregistrer a la même flèche qu'au § 7.1.
- Dans l'éditeur, le bloc repliable « Infos de la chanson » est remplacé par la même fenêtre, ouverte en
  touchant le titre en haut de l'éditeur (question Q3). Un petit crayon à côté du titre signale qu'il est
  touchable, en lecture comme dans l'éditeur.
- Mettre à jour les messages qui renvoient à « Infos de la chanson » (ex. `12-partitions.js` : « Ajoute
  d'abord le lien YouTube dans Infos de la chanson ») et le guide.

### 8.2 Fenêtre « Ajouter à une liste »

- Retirée : la création d'une liste dans cette fenêtre (champ « Nouvelle liste » et « Créer et ajouter »,
  `js/07-listes.js`). On crée une liste depuis l'onglet Listes.
- Inchangé : la barre de recherche n'apparaît qu'au-delà de 6 listes.
- Ajoutées : en haut, les **listes auxquelles la chanson appartient déjà**, en vignettes. Toucher la croix
  d'une vignette retire la chanson de cette liste.
- En dessous, les autres listes, filtrées par la recherche ; toucher une liste y ajoute la chanson et sa
  vignette apparaît en haut.
- Sans aucune liste : un message et un bouton « Aller aux listes ».

### 8.3 Analyse du morceau : trois colonnes sur grand écran

- Sur ordinateur et tablette, quand les trois colonnes Tonalité / Degrés et progression / Suggestions
  tiennent côte à côte :
  - le bouton pour réduire les volets disparaît (ils sont toujours ouverts) ;
  - la fenêtre prend une hauteur fixe (celle de l'écran, avec une marge) et **ne défile plus en entier** ;
  - les colonnes « Degrés et progression » et « Suggestions » défilent chacune sur elles-mêmes. La colonne
    Tonalité défile aussi si elle déborde.
- Quand la place manque (téléphone, fenêtre étroite) : comportement actuel, inchangé.

### 8.4 Écran d'import

- L'explication en haut de l'écran devient **repliable et repliée par défaut** (`<details>`), avec un
  titre court « Comment importer ? ».
- Nouveau champ **Source** dédié (lien ou texte libre), enregistré dans le champ source de la chanson
  (`s.src`, déjà affiché en étiquette en tête de chanson).
- Si un lien Ultimate Guitar est détecté (dans le champ Source ou en tête du texte collé), le titre et
  l'artiste sont **proposés automatiquement** à partir du lien
  (`tabs.ultimate-guitar.com/tab/<artiste>/<titre>-chords-<n>` → « Artiste », « Titre »), sans
  connexion : l'app ne peut pas lire la page UG elle-même (navigateur, CORS). Les champs ne sont remplis
  que s'ils sont vides, et restent modifiables.

---

## 9. Grilles chargées

- Constat : quand une mesure d'une grille contient beaucoup d'accords, ils se chevauchent et deviennent
  illisibles (rendu des grilles, `js/03-rendu.js`, grilles « jazz »).
- Proposition (question Q11) :
  1. Les mesures n'ont plus toutes la même largeur : une mesure chargée prend la place dont elle a besoin
     (largeur minimale par accord), les autres se resserrent.
  2. Si la ligne de grille dépasse la largeur, elle passe à la ligne **entre deux mesures** (jamais dans
     une mesure), avec la barre de reprise répétée au début de la nouvelle ligne si besoin.
  3. Au-delà de 4 accords dans une mesure, la taille des accords de cette mesure diminue un peu
     (jusqu'à 80 %).
- Même règle dans l'éditeur (aperçu), en mode scène et dans le PDF.

---

## 10. Personnalisation : page Plus, polices, couleurs, recherche en bas, réglages du compte

### 10.1 Plus › Affichage : en trois sections

- Constat : Plus › Affichage contient aujourd'hui Vue, Niveau à la guitare, Thème, Type d'affichage, Volet
  Plan et outils, Outils sur tablette, Affichage des chansons, Position en vertical, Taille du texte. La
  4.2 y ajoute polices, couleurs, volet d'accords et position de la recherche.
- Décision (Q2 : C) : trois sections dans la liste de Plus (`MORE_SECS`) à la place d'Affichage :
  - **Profil** : Vue (Chanteur, Guitariste…) et Niveau à la guitare, c'est-à-dire ce qui dit qui je suis
    et ce que je joue.
  - **Apparence** : Thème, Couleurs (§ 10.3), Polices (§ 10.2), Taille du texte.
  - **Disposition** : Type d'affichage, Volet Plan et outils, Volet d'accords (§ 6.2), Outils sur
    tablette, Affichage des chansons (horizontal/vertical), Position en vertical, Barre de recherche
    (§ 10.4, téléphone).
- Les renvois du guide (`msec:affich`) et de la visite guidée sont mis à jour.

### 10.2 Polices : lecture, accords et édition séparées

- Trois réglages : **Police de lecture** (paroles en lecture et en mode scène), **Police des accords**
  (accords au-dessus des paroles et dans les grilles, en lecture et en mode scène) et **Police de
  l'éditeur**.
- Banque de polices choisies pour leur lisibilité (Q12 : A), embarquées dans l'app (fichiers `woff2` dans
  `fonts/`, déclarés dans `sw.js` pour marcher hors ligne, licences OFL jointes) :
  - Lecture : Système (actuelle), Atkinson Hyperlegible, Lexend, Literata (avec empattements).
  - Accords : Système (actuelle), Atkinson Hyperlegible, Lexend, JetBrains Mono.
  - Éditeur : **uniquement des polices à chasse fixe**, car l'éditeur aligne les accords sur les
    caractères (`var(--mono)` dans `06-editeur.css`) : Système (actuelle), Atkinson Hyperlegible Mono,
    JetBrains Mono, Fira Mono.
- Chaque choix est affiché dans sa propre police, avec un aperçu (une ligne de paroles avec accords).
- **PDF (ajouté au périmètre)** : le PDF suit la police de lecture et la police des accords. jsPDF
  n'accepte pas le `woff2` : les polices utilisées par le PDF sont aussi fournies en `ttf` (ou converties
  au chargement) et ne sont chargées qu'au moment d'un export, pour ne pas alourdir le démarrage. La
  police Système, qui n'existe pas dans un PDF, y est remplacée par les polices actuelles du PDF.
- Réglage par appareil (un téléphone et un ordinateur n'ont pas les mêmes besoins).

### 10.3 Couleurs : surlignage et types de parties

- **Couleur de surlignage** : aujourd'hui jaune (`--acc: #ffc94a`, et `--ch` pour les accords).
  Nuancier de 6 couleurs (jaune actuel, orange, vert, bleu, rose, violet), chacune déclinée pour le thème
  clair et sombre (contraste vérifié), plus « Par défaut ».
- **Couleur de chaque type de partie** (intro, couplet, pré-refrain, refrain, pont, solo, outro ;
  aujourd'hui fixées dans `js/02-modele-import-texte.js`) : pour chaque type, un nuancier d'une dizaine de
  couleurs, plus « Par défaut ».
- Nuancier plutôt que choix libre, pour garder des couleurs lisibles dans les deux thèmes.
- Appliqué partout : lecture, plan, éditeur, mode scène, PDF (couleurs des parties). Appliqué dès le
  démarrage (`theme-initial.js`) pour éviter un flash de l'ancienne couleur.
- Décision (Q13 : B) : **synchronisé sur le compte**, comme la vue et la voix par défaut (§ 10.5).
  L'app garde une copie sur l'appareil pour le démarrage hors ligne.

### 10.4 Téléphone : barre de recherche en bas (essai)

- Nouveau réglage « Barre de recherche : En haut | En bas », téléphone seulement, **En haut** par défaut.
- En bas : le champ de recherche et ses éléments liés (bouton Filtres, pastilles des filtres actifs) sont
  ancrés en bas de l'écran, au-dessus de la barre d'onglets. Quand le champ prend le focus, il monte avec
  le clavier (suivre `visualViewport`) ; la liste des résultats commence en haut de l'écran et défile
  au-dessus.
- Concerné : l'onglet Recherche et tous les écrans qui utilisent le composant `songPicker`
  (`js/31-filtres.js`), et la recherche de la fenêtre « Ajouter à une liste » (question Q14).
- C'est un essai : le code doit rester simple à retirer ou à généraliser (une classe sur `body`, des
  styles dans un bloc dédié).

---

### 10.5 Réglages du compte : accepter des listes et des couleurs

- Aujourd'hui (`js/22-synchro.js`, `ACCT`, `acctJSON` / `acctParse`) : seuls `view` et `voice` sont
  synchronisés, et seules des valeurs texte de 40 caractères au plus sont acceptées.
- Changement : le document `users/{uid}/prefs/compte` accepte aussi :
  - des **listes** : `favArt` (artistes favoris, § 1.5), fusionnées élément par élément (ajouts et
    retraits) à partir de la base « dernière version identique en ligne » ;
  - des **couleurs** : `hl` (surlignage) et `pc` (couleur par type de partie, un petit objet), fusionnées
    champ par champ comme aujourd'hui.
- Validation à la lecture (`acctParse`) : types et tailles bornés (300 artistes au plus, codes de couleur
  du nuancier uniquement). Règles Firestore (`firestore.rules`) : taille du document bornée.
- Un seul document, une écriture groupée après un changement (même temporisation qu'aujourd'hui) : pas de
  coût Firestore supplémentaire notable.
- `FIREBASE.md` est mis à jour.

---

## 11. Décisions (Max, 20 décembre 2026)

Toutes les recommandations sont validées, sauf ce qui suit :

| # | Question | Décision |
|---|---|---|
| Q1 | Panneau d'accords | **volet à part entière**, accolé au volet Plan et outils, de l'autre côté, ou en bas ; rétractable et redimensionnable (§ 6.2) |
| Q2 | Subdiviser Plus › Affichage | **C** : Profil, Apparence, Disposition (§ 10.1) |
| Q3 | Bloc Infos de l'éditeur | A : remplacé par la fenêtre ouverte depuis le titre |
| Q4 | Chansons affichées en bémols (`s.fl`) | **B** : tout repasse en affichage automatique (§ 1.3) |
| Q5 | N.C. dans le choix d'accord | A : un bouton « N.C. » |
| Q6 | En-tête replié en horizontal | A : mémorisé par appareil |
| Q7 | Unité d'un geste en horizontal | A : la colonne |
| Q8 | Pas de vitesse | A : 0,25 de 1 à 4, puis 0,5 |
| Q9 | Vitesse par chanson | **B** : bouton « Retenir pour cette chanson » (§ 5.2) |
| Q10 | Numéros des couplets | B : les couplets renommés ne comptent pas |
| Q11 | Grilles chargées | A |
| Q12 | Banque de polices | A, plus une police des accords (§ 10.2) |
| Q13 | Couleurs | **B** : nuanciers, synchronisés sur le compte (§ 10.3, 10.5) |
| Q14 | Recherche en bas | A |
| — | Artistes favoris | synchronisés sur le compte, affichés en pastilles (§ 1.5, 10.5) |
| — | N.C. | en gris (§ 2.2) |
| — | Choix d'accord | bouton Fermer partout, retour de l'appareil sans remonter en haut (§ 6.3) |
| — | Déplacer les parties | aussi dans le plan en mode Édition (§ 7.4) |
| — | Ajouter à une liste | recherche seulement au-delà de 6 listes, comme aujourd'hui (§ 8.2) |
| — | PDF | suit les polices de lecture et des accords (§ 10.2) |

---

## 12. Découpage en tâches et planning parallèle

### Conventions (inchangées, rappel)

- Les PR ne changent pas `APPV` ni `VERSION` : la version monte à la fusion, une PR après l'autre.
- Tout nouveau fichier est déclaré dans `index.html` et dans `FILES` de `sw.js`. Numéros réservés :
  `css/21-perso.css` et `fonts/` (P1).
- Chaque PR : `node --check` ; test Playwright téléphone 390 × 844, tablette 1024 × 768 et ordinateur
  1440 × 900 ; mise à jour de `FICHE-PROJET.md` et de la page du guide concernée (`js/30-aide.js`).
- Modèle conseillé pour chaque fil (règle du projet) : indiqué dans la colonne « Modèle ».

### Tâches

| Id | Tâche | Sections | Fichiers principaux | Dépend de | Taille | Modèle |
|---|---|---|---|---|---|---|
| **K1** | Petites corrections : Récemment ouvertes, étiquettes et Tonalité → Analyse, retrait ♯/♭ et remise à zéro de `s.fl`, mode apprentissage | 1.1 à 1.4 | `05-recherche-artistes.js`, `02-recherche.css`, `18-filtres.css`, `05-chanson.css`, `08-chanson.js`, `02-modele-import-texte.js` (`normalizeSong`) | — | S | Haiku |
| **A1** | Réglages du compte : listes et couleurs dans `prefs/compte`, artistes favoris synchronisés et affichés en pastilles | 1.5, 10.5 | `22-synchro.js` (`ACCT`, `acctJSON`, `acctParse`), `firestore.rules`, `FIREBASE.md`, `05-recherche-artistes.js`, `15-actions.js` | — | M | Opus |
| **T1** | Texte : mots entiers, N.C. (en gris), import x3/3x | 2 | `03-rendu.js`, `05-chanson.css`, `01-accords.js`, `02-modele-import-texte.js`, `11-analyse.js`, `27-vues.js`, `10-editeur.js` (bouton N.C.) | — | M | Sonnet |
| **D1** | Défilement : pas fins, bouton « Retenir pour cette chanson », vitesse synchronisée (perso) | 5 | `00-noyau.js`, `15-actions.js`, `08-chanson.js`, `09-menus.js`, `22-synchro.js`, `13-plus-creer.js` | — | M | Sonnet |
| **H2** | Horizontal : en-tête repliable, un geste = une colonne | 4 | `19-lecture.js`, `11-lecture.css` | — | M | Sonnet |
| **E1** | Volet d'accords (trois positions, rétractable, redimensionnable), bouton Fermer du choix d'accord et des cases de grille, retour de l'appareil sans remonter | 6 | `10-editeur.js` (`pickerOpen`, `rPicker`, `cellModal`), `20-editeur-pc.js`, `19-lecture.js` (volets), `06-editeur.css`, `12-editeur-pc.css`, `04-navigation.js` (retour) | — | L | Opus |
| **W1** | Fenêtres : infos de la chanson depuis le titre, Ajouter à une liste, Analyse en trois colonnes, écran d'import | 8 | `08-chanson.js`, `10-editeur.js` (`emeta`), `07-listes.js`, `11-analyse.js`, `06-ajout-import.js`, `03-import.css` | — | L | Sonnet |
| **G4** | Grilles chargées | 9 | `03-rendu.js` (grilles), `05-chanson.css`, `33-pdf.js` | — | M | Sonnet |
| **P1** | Personnalisation : Plus en Profil / Apparence / Disposition, polices (lecture, accords, éditeur, PDF), couleurs synchronisées | 10.1–10.3 | `13-plus-creer.js`, `01-base.css`, `21-perso.css`, `theme-initial.js`, `fonts/`, `sw.js`, `index.html`, `33-pdf.js` (polices), `30-aide.js` (renvois) | A1 pour la synchro des couleurs (le reste peut avancer avant) | L | Sonnet |
| **M1** | Mode scène : pas 1/8 · 1/4 · 1/2, barre Guitariste masquée et vignette Capo, fenêtre Réglages de la scène | 3 | `19-lecture.js`, `11-lecture.css`, `13-plus-creer.js`, `27-vues.js`, métronome (`15-actions.js`) | H2 (même fichier), D1 (pas de vitesse) | M | Sonnet |
| **E2** | Éditeur : Enregistrer à flèche, couplets numérotés, Écrire en entier, glisser les parties (repliées et dans le plan) | 7 | `25-groupe.js`, `10-editeur.js`, `20-editeur-pc.js`, `15-actions.js`, `06-editeur.css` | E1 (même fichier) ; W1 si l'en-tête de l'éditeur change (titre cliquable) | L | Opus |
| **R1** | Téléphone : recherche en bas (essai) | 10.4 | `31-filtres.js`, `05-recherche-artistes.js`, `18-filtres.css`, `02-recherche.css`, `07-listes.js` | P1 (réglage dans Disposition), W1 (fenêtre Ajouter à une liste), K1 (`18-filtres.css`) | M | Sonnet |

### Vagues

```
Vague 1 (en parallèle) : K1  A1  T1  D1  H2  E1  W1  G4  P1
Vague 2 :                H2 + D1 → M1
                         E1 (+ W1) → E2
                         P1 + W1 + K1 → R1
(P1 se branche sur A1 pour les couleurs : fusionner A1 avant P1)
```

- **Conflits attendus** :
  - `10-editeur.js` : T1 (bouton N.C.), E1, W1 (`emeta`), puis E2. Fusionner T1 et W1 tôt ; E2 part
    de la base à jour.
  - `03-rendu.js` : T1 (mots entiers) et G4 (grilles) touchent des fonctions différentes, conflit léger.
  - `13-plus-creer.js` : D1 (réglage vitesse), P1 (sections), M1 (pas de la scène). Fusionner P1 avant M1.
  - `08-chanson.js` : K1, D1, W1, petites zones différentes.
  - `22-synchro.js` : A1 (réglages du compte) et D1 (champ perso de vitesse), zones différentes.
  - `05-recherche-artistes.js` : K1 (Récemment ouvertes) et A1 (pastilles des artistes).
- **Rapides à livrer d'abord** : K1, puis T1 et H2.
- **À tester avec soin** : A1 avec deux appareils (ajout d'un favori sur l'un, retrait d'un autre sur l'autre, hors ligne puis en ligne) ; D1 avec deux appareils sur le même compte et une chanson commune (la vitesse ne
  doit jamais partir au groupe) ; E1 au clavier et à la souris ; H2 avec souris à molette, pavé tactile et
  écran tactile ; R1 sur un vrai téléphone (clavier virtuel, iOS et Android).
