# Specs 4.0 : PC et tablette, groupe et perso, vues

Brouillon du 16 décembre 2026, à partir de la 3.46. **Rien n'est développé tant que Max n'a pas validé ce
document.** Les points marqués **[Q]** attendent une réponse (voir la section 9) ; la valeur écrite en
gras est l'option recommandée, appliquée si Max ne dit rien d'autre.

Sommaire :

1. Lecture sur PC et tablette
2. Mode scène
3. Mode modification
4. Analyse en tableau de bord
5. Groupe et perso
6. Comparateurs type git
7. Vues : instrumentiste et chanteur, multi-voix
8. Autres améliorations
9. Questions ouvertes
10. Découpage en tâches et planning parallèle

---

## 1. Lecture sur PC et tablette

### 1.1 Volet « Plan et outils »

- **Ordinateur** : la page chanson a toujours un volet latéral, divisé en deux :
  - en haut, le **plan** des parties, qui défile seul s'il est long ; la partie visible est surlignée ;
  - en bas, ancrés et toujours visibles, la **navigation de liste** (si on lit une liste) et les **outils**
    (transposition, métronome, défilement, vidéo, ⋯, Scène, Vertical/Horizontal).
- Le volet se place **à droite (défaut)** ou à gauche : réglage `sidePane: 'right' | 'left'`, aussi
  modifiable depuis le volet (bouton ⇄).
- Largeur fixe (environ 260 px). **[Q1]** masquable ou non.
- **Suppression du volet `#pane`** (liste à gauche de la chanson, `rPane` dans `js/19-lecture.js`) et du
  réglage `pane`. La navigation dans la liste en cours reste dans le volet, au-dessus des outils.
  **[Q2]** confirmer que c'est bien ce volet-là.
- **Tablette** : réglage `tabletTools` :
  - `pane` : même volet que sur ordinateur (droite ou gauche, même réglage `sidePane`) ;
  - `bottom` : barre du plan en bas (comme dans l'éditeur actuel), et les outils s'ouvrent en touchant la
    chanson n'importe où ;
  - **`auto` (défaut proposé)** : volet en paysage, barre du plan en bas en portrait. **[Q3]**
- Téléphone : inchangé.

### 1.2 Affichage vertical ou horizontal (remplace 1 colonne / 2 colonnes)

- Réglage `flow: 'v' | 'h'` (remplace `cols`), basculable depuis le volet et le raccourci clavier `C`.
- **Vertical** (l'actuel « 1 colonne ») : la chanson est un bloc dont la largeur est celle de sa ligne la
  plus large. Ce bloc se **centre à gauche, au milieu (défaut) ou à droite** : réglage `align`.
- **Horizontal** : la chanson est coupée en colonnes de la hauteur de l'écran, posées côte à côte, et on
  défile **horizontalement en continu** (plus de « pages »), avec un aimant qui cale une colonne sur le
  bord gauche.
  - Largeur d'une colonne = la ligne la plus large de la chanson (bornée entre 28 et 60 caractères
    environ). Le nombre de colonnes visibles découle de la largeur disponible : 1, 2, 3, 4, 5…
  - Coupures : on évite de couper une partie si elle tient dans une colonne ; sinon on coupe entre deux
    lignes, jamais entre une ligne d'accords et ses paroles, jamais au milieu d'une grille ou d'une portée.
  - Molette verticale = défilement horizontal ; ← → et Page suivante/précédente = une colonne.
  - Le défilement automatique fonctionne aussi en horizontal (il fait glisser vers la droite au rythme
    réglé). Cela lève la limite actuelle de la phase 2.
- **[Q4]** Sur téléphone, horizontal proposé en paysage seulement ; vertical sinon.

### 1.3 Largeur des grilles et des portées

- Une grille ne prend plus toute la largeur : sa largeur de référence est celle de la ligne de paroles la
  plus large de la chanson (bornée par un minimum lisible par case et par la largeur de colonne en
  horizontal). Les cases restent de largeur égale.
- Même règle pour les portées (`staffwidth` d'abcjs calé sur cette largeur, avec un minimum par mesure).

---

## 2. Mode scène

- Le mode scène suit l'affichage vertical ou horizontal choisi.
- Deux façons de faire défiler à la pédale (ou aux flèches, Espace, Page suivante/précédente, toucher
  les bords) : réglage `stageNav`.
  - **Ligne par ligne** : un appui met le focus sur la ligne suivante (barre de couleur à gauche et fond
    léger). En vertical, la ligne en focus reste vers le tiers haut de l'écran ; en horizontal, la colonne
    glisse quand la ligne en focus en sort. Une ligne = une ligne de paroles, une ligne de grille ou une
    portée ; les commentaires sont sautés. Retour = ligne précédente.
  - **Par page** :
    - horizontal : un appui fait glisser d'une colonne ;
    - vertical : un appui fait descendre de **1/2 (défaut)**, 1/4 ou 3/4 de la hauteur de l'écran
      (réglage `stageStep`).
- **[Q5]** Reprises en mode ligne : **suivre l'ordre écrit (v1)** ou rejouer les groupes ×N.
- En fin de chanson : passe à la suivante de la liste (comme aujourd'hui).

---

## 3. Mode modification (éditeur)

- Même volet Plan et outils que la lecture, au même endroit, avec les mêmes réglages (ordinateur et
  tablette). Les outils sont ceux de l'éditeur (Annuler, Rétablir, Accords/Paroles/Texte, ajouts…).
- Vertical/horizontal s'applique aux modes **Accords** et **Paroles**. Le mode **Texte** reste une zone de
  texte avec son aperçu à droite (une zone de texte ne se coupe pas en colonnes). **[Q6]**
- **Vidéo YouTube détachable** (lecture et modification, ordinateur et tablette) :
  - fenêtre flottante déplaçable par sa barre de titre, redimensionnable par le coin (format 16:9 gardé) ;
  - aimantée aux bords et aux coins, réductible en pastille, jamais sous le volet si on la lâche dessus
    (elle se cale à côté) ;
  - position et taille retenues par type d'affichage (`vidPos.pc`, `vidPos.tablet`) ;
  - au-dessus de la chanson, sous les fenêtres et menus.

---

## 4. Analyse en tableau de bord

Sur ordinateur et tablette, l'analyse s'ouvre dans une grande fenêtre (environ 90 % de l'écran) organisée
en cartes, lisible sans défilement dans la plupart des cas :

| Carte | Contenu |
|---|---|
| Tonalité | indiquée et détectée, confiance, bouton Comparer côte à côte, bouton Appliquer |
| Degrés et progressions | tableau des degrés par partie, progressions connues en étiquettes |
| Modulations | une ligne par partie modulée : relation, préparation, cohérence |
| Suggestions | compteur dans l'en-tête, **repliée par défaut** si plus de 3 suggestions |

- 3 colonnes sur ordinateur (Tonalité + Modulations | Degrés | Suggestions), 2 sur tablette.
- Toutes les cartes se replient ; leur état est retenu (`anaFold`).
- **Suggestions repliables partout, téléphone compris** : en-tête « Suggestions (5) » avec flèche.

---

## 5. Groupe et perso

### 5.1 Principe

Une chanson a une **identité** et jusqu'à deux **versions** : perso et groupe. Quatre états possibles :

| État | Ce que l'app garde | Étiquette |
|---|---|---|
| **Commune** | une seule version, valable pour le perso et le groupe | aucune |
| **Perso seulement** | une version perso | « Perso » |
| **Groupe seulement** | une version groupe | « Groupe » (jaune, comme aujourd'hui) |
| **Deux versions** | une version perso et une version groupe, indépendantes | « 2 versions » |

- Rien n'est stocké en double : une chanson commune n'existe qu'une fois sur l'appareil, et en ligne la
  bibliothèque perso ne garde qu'un renvoi vers la chanson du groupe (plus les champs personnels).
- **Couche personnelle**, jamais partagée et qui ne crée jamais de deuxième version : favori,
  transposition (`shift`, `fl`), date d'ouverture, « ma voix », et **[Q7]** les annotations.
- Favoris (chansons et artistes) : uniquement perso.
- Sans connexion ou sans groupe, tout est « perso » et rien de tout cela n'apparaît.

### 5.2 Listes

- Une liste appartient au perso ou au groupe, jamais aux deux.
- Liste du groupe : chansons du groupe ou communes. Liste perso : chansons perso ou communes.
- Ajouter une chanson « perso seulement » à une liste du groupe propose de l'envoyer au groupe (elle
  devient commune). Pas de proposition inverse nécessaire : une chanson du groupe ajoutée à une liste
  perso devient commune (elle est copiée dans le perso par simple renvoi, sans place en plus).
- Une liste qui contient une chanson à deux versions affiche la version de son côté (groupe ou perso).

### 5.3 Envoyer au groupe

- Bouton « Envoyer au groupe » (page Plus › Groupe, et sélection multiple dans la recherche et les listes).
- Écran en deux onglets, Chansons et Listes, avec cases à cocher, « Tout sélectionner » et recherche.
  Les chansons déjà communes sont grisées.
- Une chanson envoyée devient **commune** (pas de copie).
- Une liste envoyée est **[Q8] déplacée** dans le groupe ; ses chansons perso deviennent communes.
- Récapitulatif avant l'envoi : « 12 chansons et 2 listes vont être visibles par les 6 membres ».

### 5.4 Chanson à deux versions

- En-tête de la chanson : bascule **Perso | Groupe** (segmentée). La version ouverte par défaut dépend du
  contexte : celle de la liste ouverte, sinon la dernière consultée.
- Menu ⋯ › Versions perso/groupe :
  - **Comparer** (comparateur, section 6) ;
  - **Ne garder que la version groupe** : la version perso est supprimée (elle reste dans l'historique),
    la chanson redevient commune ;
  - **Ne garder que la version perso** : la version perso remplace celle du groupe **pour tous les
    membres**, confirmation obligatoire ; la chanson redevient commune. **[Q9]** qui a le droit ;
  - **Fusionner…** : écran de fusion passage par passage (celui de la 3.46), le résultat devient la
    version commune.
- Modifier une version n'a aucun effet sur l'autre.

### 5.5 Modifier une chanson commune

- L'en-tête de l'éditeur porte un sélecteur « Modifier : **Les deux** ▾ | Seulement perso | Seulement
  groupe ». Choisi une fois à l'ouverture de l'éditeur, il ne redemande rien à chaque frappe.
- « Seulement perso » ou « Seulement groupe » sépare la chanson en deux versions à l'enregistrement.

### 5.6 Les modifications des autres membres : explication cas par cas

Il y a deux niveaux différents à ne pas mélanger :

- **Entre membres, sur la version du groupe en ligne.** C'est déjà réglé par la 3.46 : fusion comme git
  (diff3), automatique quand les changements ne se touchent pas, écran de fusion sinon.
- **Sur mon appareil, entre ma version perso et celle du groupe.** C'est la nouveauté.

Trois politiques possibles pour le second niveau :

- **A. Avance automatique (choisie par Max le 16 décembre)** : une chanson commune suit le groupe toute seule. C'est sans
  risque, car « commune » veut dire que je n'ai pas de changement personnel à perdre (comme un
  « fast-forward » git). L'app l'annonce : « 3 chansons mises à jour par le groupe · Voir les
  changements ». Pour garder sa version, on la sépare (deux versions).
- **B. Toujours demander** : chaque modification du groupe sur une chanson commune la met en attente
  (étiquette « Mise à jour du groupe »). Je l'accepte, ou je garde la mienne (deux versions). Plus de
  contrôle, mais des chansons en attente s'accumulent et la base commune n'est plus à jour.
- **C. Mixte** : automatique, sauf pour les chansons d'une liste perso marquée « figée » (par exemple
  un concert), qui passent en attente.

Cas par cas, avec la politique A :

| # | Situation | Ce qui se passe | Intervention |
|---|---|---|---|
| 1 | Un membre modifie une chanson **commune** | ma version suit, l'ancienne va dans l'historique, annonce avec « Voir les changements » | aucune |
| 2 | Un membre modifie une chanson à **deux versions** | seule la version groupe change ; elle apparaît dans « Différences groupe/perso » | aucune ; synchro en lot si je veux (5.7) |
| 3 | Un membre modifie une chanson **groupe seulement** | elle se met à jour | aucune |
| 4 | Un membre **ajoute** une chanson | elle arrive en « Groupe seulement » | aucune |
| 5 | Un membre **supprime** une chanson commune | je la garde en « Perso seulement », avec un avis | aucune (je peux la supprimer) |
| 6 | Un membre supprime la version groupe d'une chanson à deux versions | ma version perso reste, en « Perso seulement » | aucune |
| 7 | Je modifie une chanson commune pendant qu'un membre la modifie aussi (hors ligne, par exemple) | fusion diff3 en ligne : automatique si les passages ne se touchent pas | écran de fusion sinon, résolu par celui qui synchronise en second |
| 8 | Je modifie « seulement perso » | deux versions ; le groupe ne voit rien | aucune |
| 9 | Je modifie « seulement groupe » | deux versions ; le groupe voit ma modification, mon perso garde l'ancienne | aucune |
| 10 | Je choisis « Ne garder que la version perso » | la version groupe est remplacée pour tous ; l'ancienne reste dans l'historique partagé | confirmation |
| 11 | Je supprime une chanson commune | choix : « Pour moi seulement » (elle devient Groupe seulement) ou « Pour tout le groupe » (elle devient Perso seulement chez les autres, cas 5) | confirmation |
| 12 | Deux membres changent la même liste du groupe | fusion sans conflit (ajouts et retraits des deux côtés), comme en 3.46 | aucune |

**Faut-il un admin pour les conflits ?** Recommandation : non. Celui qui synchronise en second a le
contexte et résout (comme git). L'admin garde deux pouvoirs utiles : restaurer n'importe quelle version
depuis l'historique partagé, et **verrouiller** une chanson du groupe (seuls les admins la modifient,
utile avant un concert). Le verrou est proposé en option. **[Q10, verrou seulement]**

### 5.7 Différences groupe/perso et synchro en lot

- Écran « Différences groupe/perso » (Plus › Groupe, et filtre « 2 versions » dans la recherche) :
  liste des chansons à deux versions, avec le nombre de passages différents et l'auteur et la date de la
  dernière modification du groupe.
- Sélection multiple puis « Prendre la version du groupe » : chaque chanson redevient commune avec la
  version du groupe (l'ancienne version perso va dans l'historique). Un aperçu des changements de chaque
  chanson est accessible avant de valider.
- Inverse possible (« Envoyer ma version ») si la règle de la question 9 l'autorise.

### 5.8 Modèle de données (proposition)

- Chanson locale : champ `scope: 'c' | 'p' | 'g'` (commune, perso, groupe) qui remplace `grp`.
  Une chanson commune garde l'identifiant de la chanson du groupe.
- Deux versions : deux enregistrements liés, `scope: 'p'` et `scope: 'g'`, avec `twin` = l'identifiant de
  l'autre. `from` (3.46) est remplacé par `twin`.
- En ligne : `users/{uid}/songs/{id}` vaut `{ ref: 'g', perso: {fav, shift, fl, voice, notes?} }` pour une
  chanson commune ; rien ne change pour le groupe.
- **Migration** depuis la 3.46 **[Q11]** : les paires reconnues par `from` ou par titre + artiste
  identiques deviennent communes si leur contenu est identique, deux versions sinon ; les autres restent
  séparées, avec un outil « Lier à une chanson du groupe ».

### 5.9 Recherche

- Filtre : **Toutes · Communes · Perso seulement · Groupe seulement · 2 versions** (le filtre n'apparaît
  qu'avec un groupe).

---

## 6. Comparateurs type git

Un seul composant, utilisé partout : historique d'une chanson, deux versions perso/groupe, synchro en
lot, fichiers de sauvegarde.

- **Moteur** : diff ligne par ligne sur le texte de la chanson (format du mode Texte, comme la fusion
  3.46), puis diff mot par mot à l'intérieur des lignes changées ; les champs (titre, tonalité, tempo…)
  sont comparés un par un et montrés en étiquettes « Tonalité : G → A ».
- **Affichage** : par défaut le texte est **rendu en musique** (paroles avec les accords au-dessus), les
  accords changés en couleur ; option « Texte brut ».
- **Téléphone** :
  - vue unifiée, une seule colonne : lignes retirées en rouge barré, ajoutées en vert, mots changés
    surlignés ;
  - passages identiques repliés (« … 12 lignes identiques ») ;
  - barre en bas avec ↑ ↓ pour aller au changement précédent ou suivant, et « 3 / 8 » ;
  - synchro en lot : liste de chansons avec cases à cocher, toucher une ligne ouvre son diff en plein
    écran, retour pour revenir à la liste.
- **Ordinateur et tablette** :
  - deux colonnes alignées côte à côte (Avant | Après, ou Perso | Groupe), défilement lié ;
  - mini-carte dans la marge avec un repère par changement, cliquable ;
  - synchro en lot en maître-détail : liste à gauche, diff à droite, cases à cocher, raccourcis ↑ ↓
    (chanson) et J K (changement).
- **Historique d'une chanson** (menu ⋯ › Versions) : chaque version a « Comparer avec l'actuelle » ; on
  peut aussi cocher deux versions quelconques et les comparer.

---

## 7. Vues : instrumentiste et chanteur

Réglage `view` dans Plus › Affichage, valable dans toute l'app, **propre à chaque appareil [Q12]** :
Pianiste (défaut) · Guitariste · Chanteur.

### 7.1 Pianiste

L'affichage actuel. Les voix secondaires (7.4) apparaissent en discret.

### 7.2 Guitariste : mon avis

Les tablatures ne remplacent pas les accords. Un guitariste qui accompagne lit des **noms d'accords**,
comme un pianiste ; la tablature sert pour les **riffs, intros et solos** (une suite de notes précise).
Recommandation :

- **v1** : noms d'accords comme aujourd'hui, plus
  - les **diagrammes d'accords** (position des doigts) de la chanson dans un bandeau en haut, et au survol
    ou au toucher d'un accord ;
  - le **capodastre** : réglage par chanson qui affiche les formes d'accords à jouer
    (« Capo 2 : jouer G pour A »). Cela lève la règle « pas de capo » pour cette vue seulement.
- **v2 (facultatif)** : blocs de tablature, un nouveau type de partie (comme les portées), affichés
  seulement dans la vue Guitariste. Aujourd'hui l'import UG supprime les tablatures ; en v2 il les
  garderait dans ces blocs. **[Q13]**

### 7.3 Chanteur

- Accords masqués sur les paroles ; **grilles gardées** (elles disent s'il y a une pause instrumentale).
- Retirés : transposition, tonalité, modes Apprendre et Analyser.
- Ajout utile : bouton **« Note de départ »** par partie, qui joue la première note chantée (avec le
  timbre choisi). Il tient compte de la transposition choisie par les instrumentistes.
- **Partitions** : recommandation, un drapeau par portée, « Mélodie chantée », dans l'éditeur. Les portées
  marquées s'affichent en vue Chanteur, sans les symboles d'accords, avec les paroles sous les notes si
  elles existent ; les autres (riffs, parties de piano) sont masquées. Par défaut, une portée qui contient
  des paroles (`w:` en ABC) est considérée comme chantée. **[Q14]**
- Police un peu plus grande et interligne plus large qu'en vue instrumentiste (les accords libèrent de la
  place).

### 7.4 Multi-voix : propositions

- **Voix de la chanson** : liste définie dans la chanson, par exemple Lead, Alto, Ténor, Basse, Chœurs,
  avec une couleur chacune. **[Q15]** voix nommées par rôle, avec en option un membre du groupe associé.
- **Attribution** à une partie entière ou à une ligne : « Couplet 2 : Alto », « Refrain : Tous ».
- **Lignes de voix superposées** : sous une ligne de paroles principale, des lignes secondaires dont les
  mots sont placés par position de caractère, exactement comme les accords (`{p, t}`). Cela couvre les
  harmonies (texte différent en même temps), les échos et les réponses décalés, les « ouh » et
  « mmm ».
- **Ma voix** : choix par chanson, personnel (couche perso, jamais partagé), avec une voix par défaut dans
  les réglages (« je chante en général Alto »).
- **Affichage** :
  - vue Chanteur : ma voix en pleine couleur et en gras, les autres plus petites et grisées ; option
    « Seulement ma voix » ;
  - vue Pianiste et Guitariste : toutes les voix secondaires en petit et grisé, masquables.
- **Indications** : « tutti », « solo », « bouche fermée », « ad lib », « +3 au-dessus » en petites
  étiquettes sur la ligne.
- **Portées à plusieurs voix** : abcjs gère `V:` ; chaque voix d'une portée peut être liée à une voix de la
  chanson pour le surlignage et la note de départ.
- **Format texte** (proposition) : une ligne secondaire commence par `&Nom` et s'aligne par des espaces
  sous la ligne principale, comme les accords au-dessus des paroles dans le format UG :

  ```
  [G]Je t'ai cherché par[D]tout
  &Alto     ouh          ouh
  &Basse              partout
  ```

- **Éditeur** : en mode Paroles, « Ajouter une voix » sous une ligne, puis le placement se fait comme
  pour les accords (toucher un emplacement, glisser sur ordinateur).
- **Modèle** : `song.voices: [{id, name, color}]`, `part.voice?`, `line.voice?`,
  `line.vx: [{v, segs: [{p, t}]}]`.

---

## 8. Autres améliorations

### 8.1 Page Plus restructurée

Sections, chacune ouvrant une sous-page (avec ‹ retour), dans cet ordre :

1. **Compte et groupe** : connexion, état de la synchro, chansons à fusionner, Groupe (membres, Envoyer
   au groupe, Différences groupe/perso).
2. **Bibliothèque** : Historique de consultation, Importer mes favoris UG.
3. **Sauvegardes** : Exporter, Partager, Importer un fichier, Examiner (comparateur), Dossier sur
   ordinateur, Stockage persistant.
4. **Affichage** : Thème, Type d'affichage, Vue (pianiste, guitariste, chanteur), Volet (droite ou gauche,
   tablette), Vertical ou horizontal, Alignement, Taille du texte.
5. **Lecture et scène** : Défilement, Bandeau Reprendre, Mode scène (ligne ou page, pas), Vidéo.
6. **Sons** : Timbre, Métronome (clic).
7. **À propos** : Partager l'app, Recharger l'app, version.

### 8.2 Menu ⋯ de la chanson

- Espace vertical entre les rangées de tuiles égal à l'espace horizontal (`row-gap`) quand il y en a plus
  de 4.
- Retirer le trait horizontal en bas.
- Ordinateur et tablette : le titre n'est plus coupé sous les lettres g, p, j (hauteur de ligne et marge
  basse du titre).

### 8.3 Différentiel de l'historique des versions

Voir 6, dernier point.

### 8.4 YouTube sans publicités

- Il n'existe **pas de moyen autorisé** de retirer les publicités du lecteur YouTube intégré : bloquer ou
  masquer les pubs enfreint les conditions de YouTube et de son API, qui les font respecter de plus en plus
  activement. Le domaine `youtube-nocookie.com` limite le suivi, pas les publicités.
- Le moyen autorisé : un compte **YouTube Premium** connecté dans le navigateur. Le lecteur intégré
  respecte alors l'abonnement, si le navigateur n'empêche pas les cookies de YouTube.
- **Alternative proposée [Q16]** : pouvoir associer à une chanson un **fichier audio personnel** (mp3 ou
  m4a de l'appareil), lu par l'app avec le même minutage par partie. Sans publicité, et qui marche hors
  ligne. Le fichier reste sur l'appareil (il n'est pas synchronisé).

---

## 9. Questions ouvertes

Les réponses en gras sont recommandées et seront appliquées si rien n'est dit.

| # | Question | Options |
|---|---|---|
| Q1 | Volet Plan et outils masquable sur ordinateur ? | **oui, raccourci `\`** · non, toujours là |
| Q2 | Le volet à supprimer est bien la liste à gauche de la chanson ? (la barre de navigation principale reste) | **oui** · autre |
| Q3 | Tablette : réglage par défaut | **Auto (volet en paysage, barre en bas en portrait)** · toujours volet · toujours barre |
| Q4 | Horizontal sur téléphone ? | **en paysage seulement** · jamais · toujours |
| Q5 | Mode scène ligne par ligne et reprises | **suivre l'ordre écrit** · rejouer les ×N |
| Q6 | Éditeur en horizontal : mode Texte exclu ? | **oui** |
| Q7 | Annotations d'une chanson commune : personnelles ou partagées ? | **personnelles** · partagées |
| Q8 | Envoyer une liste au groupe | **la déplacer** · la copier (la liste perso reste) |
| Q9 | Qui peut remplacer la version du groupe par la sienne ? | **tout membre, avec confirmation** · admins seulement |
| Q10 | Modifications des autres membres sur les chansons communes | **décidé : A, avance automatique** · verrou admin en plus : **oui** · non |
| Q11 | Migration des copies existantes (3.46) | **liaison automatique + outil manuel** · tout laisser séparé |
| Q12 | Vue par appareil ou par compte ? | **par appareil** · par compte |
| Q13 | Guitariste | **v1 diagrammes + capo, tablatures plus tard** · tout de suite · pas de vue guitariste |
| Q14 | Partitions en vue chanteur | **portées marquées « Mélodie chantée »** · toutes · aucune · au choix du lecteur |
| Q15 | Voix nommées par | **rôle, membre en option** · membre du groupe |
| Q16 | Fichier audio personnel en plus de YouTube ? | **oui** · non |

---

## 10. Découpage en tâches et planning parallèle

Chaque tâche = un fil de développement et une PR. Les tâches d'une même vague avancent en parallèle.

### Conventions pour travailler en parallèle

- Les PR ne changent **pas** le numéro de version : `APPV` (`js/00-noyau.js`) et `VERSION` (`sw.js`) sont
  augmentés au moment de la fusion dans `main`, une PR après l'autre.
- Un nouveau fichier JS ou CSS est déclaré dans `index.html` et `FILES` de `sw.js` ; ces petits conflits
  se règlent à la fusion. Numéros réservés : `js/24-diff.js`, `js/25-groupe.js`, `js/26-voix.js`,
  `js/27-vues.js`, `js/28-video.js`, `css/13-diff.css`, `css/14-voix.css`.
- Les nouveaux réglages vont dans la page Plus restructurée (P1). Les tâches qui démarrent avant sa fusion
  ajoutent leurs réglages dans l'ancienne page ; ils seront déplacés à la fusion.
- Chaque PR : `node --check`, test Playwright téléphone 390 × 844, tablette 1024 × 768 et ordinateur
  1440 × 900, et mise à jour de `FICHE-PROJET.md`.

### Tâches

| Id | Tâche | Fichiers principaux | Dépend de | Taille |
|---|---|---|---|---|
| **P1** | Restructurer la page Plus | `13-plus-creer.js`, `07-plus.css` | — | M |
| **U1** | Menu ⋯ : espacement, trait, titre coupé | `09-menus.js`, `09-composants.css` | — | S |
| **A1** | Analyse en tableau de bord, suggestions repliables | `11-analyse.js`, CSS | — | M |
| **Y1** | Vidéo flottante détachable (+ fichier audio si Q16 oui) | `28-video.js`, `15-actions.js` | — | M |
| **D1** | Moteur et composant de comparaison, diff de l'historique | `24-diff.js`, `13-diff.css`, `23-fusion.js` | — | L |
| **L1** | Volet Plan et outils (PC, tablette), suppression de `#pane` | `19-lecture.js`, `18-grand-ecran.js`, `10`/`11` CSS | — | M |
| **G1** | Modèle groupe/perso : `scope`, `twin`, renvois en ligne, migration, politique de synchro | `22-synchro.js`, `25-groupe.js`, `02` (`normalizeSong`), `firestore.rules` | — | XL |
| **V1** | Multi-voix : modèle, format texte, rendu de base | `26-voix.js`, `02`, `03-rendu.js` | — | L |
| **L2** | Vertical/horizontal, alignement, largeur des grilles et portées | `19-lecture.js`, `03-rendu.js`, `12-partitions.js` | L1 | L |
| **R1** | Réglage de vue, vue Chanteur, vue Guitariste v1 (diagrammes, capo) | `27-vues.js`, `03-rendu.js` | — (conflits légers avec L2 dans `03-rendu.js`) | L |
| **G2** | Envoyer au groupe (lot), étiquettes, filtres, bascule et commandes des deux versions, éditeur « Modifier : les deux » | `25-groupe.js`, `05`, `07`, `08`, `10` | G1, D1 | L |
| **G3** | Écran Différences groupe/perso et synchro en lot | `25-groupe.js`, `24-diff.js` | G1, D1 | M |
| **V2** | Éditeur multi-voix (ajout, placement des mots) | `10-editeur.js`, `20-editeur-pc.js`, `26-voix.js` | V1 | L |
| **L3** | Mode scène : modes ligne et page | `19-lecture.js` | L2 | M |
| **L4** | Éditeur : volet Plan et outils, vertical/horizontal | `10-editeur.js`, `20-editeur-pc.js` | L1, L2 | M |
| **R2** | Ma voix, surlignage, note de départ, portées en vue Chanteur | `27-vues.js`, `26-voix.js`, `12-partitions.js` | R1, V1 | M |
| **R3** | Tablatures pour la vue Guitariste (si Q13) | `02`, `03`, `27-vues.js` | R1 | L |

### Vagues

```
Vague 1 (en parallèle, jusqu'à 8 fils) : P1  U1  A1  Y1  D1  L1  G1  V1
Vague 2 (dès que la dépendance est fusionnée) :
    L1 → L2
    R1 (peut démarrer en vague 1 si on accepte le conflit dans 03-rendu.js avec L2)
    G1 + D1 → G2, G3
    V1 → V2
Vague 3 :
    L2 → L3, L4
    R1 + V1 → R2
    R1 → R3 (facultatif)
```

- **Chemin le plus long** : G1 → G2 (le modèle groupe/perso est la plus grosse tâche ; le démarrer en
  premier).
- **Chaîne lecture** : L1 → L2 → L3/L4 touche toujours `19-lecture.js`, donc en série.
- **Rapides à livrer d'abord** : U1, puis A1 et P1.
