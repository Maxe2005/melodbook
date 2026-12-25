/* ---------- AIDE ET GUIDE (specs 4.1, § 2) ----------
   Le guide est dans l'app (hors ligne, mis en cache comme le reste). Chaque page est un objet
   {id, titre, mots, corps} ; corps est écrit dans un mini-format rendu par aideHTML(), qui passe tout le
   texte par esc() :
     ## Titre de section          - élément de liste          1. étape numérotée
     **gras**   `touche`           [texte](#aide/id) : lien vers une autre page du guide
     [[Libellé|action]] : bouton d'action (liste blanche AIDE_ACTS : tour, goimp, isample, gocreate, msec:<section>)
     > astuce                      | cellule | cellule | : tableau (1re rangée = en-tête)
     !!nom : illustration SVG de AIDE_SVG (seule sur sa ligne)
   Lien direct vers une page : #aide/<id>. Boutons « ? » en contexte : aideBtn(id). Visite guidée facultative
   en 8 étapes : TOUR (état retenu dans S.prefs.tour : 'new', 'later', 'done', 'never').
   Règle (specs 4.1, 2.6) : une PR qui change un comportement décrit ici met à jour la page concernée. */
ICONS.help =
  'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.8-.9 1.4v.8M12 17v.01';

const AIDE = [
  {
    id: 'bienvenue',
    titre: 'Bienvenue',
    mots: 'accueil présentation but principes données hors ligne ultimate guitar ug gratuit',
    corps: `Mélod’Book est ton carnet de chansons : grilles d’accords, paroles, partitions, et listes pour les répètes et la scène. Il apporte ce qui manque à la version gratuite d’Ultimate Guitar, un site de grilles d’accords : transposer, ranger en favoris et en listes, annoter, retrouver une chanson par ses paroles.

## Ce que tu peux faire
- **Ajouter** une chanson en collant le texte d’une grille Ultimate Guitar, ou la créer de zéro.
- **Lire** : transposer, replier les parties, faire défiler, lancer le métronome ou la vidéo.
- **Modifier** : accords sur la bonne syllabe, grilles, reprises, portées.
- **Jouer** : listes pour une répète ou un concert, mode scène avec une pédale.
- Choisir ta **vue** : Pianiste, Guitariste ou Chanteur.

## Les principes
- **Tes données t’appartiennent.** Tes chansons sont rangées sur ton appareil, et tu peux les exporter dans un fichier à tout moment.
- **Hors ligne.** Une fois installée, l’app marche sans réseau, en répète comme sur scène.
- **Pas de récupération automatique d’Ultimate Guitar.** Par respect de leurs conditions d’utilisation, l’app ne va jamais lire les pages d’Ultimate Guitar : tu copies le texte et tu le colles ici.
- **Synchro facultative.** Avec un compte Google, tu retrouves tes chansons sur tous tes appareils.

## Par où commencer
- [Installer l’app](#aide/installer) sur ton téléphone, ta tablette ou ton ordinateur.
- Lire les [premiers pas](#aide/premiers-pas) pour ajouter ta première chanson.
- Faire le tour de l’app en une minute :

[[Faire le tour de l’app|tour]]`
  },
  {
    id: 'installer',
    titre: 'Installer l’app',
    mots: 'installation installer android iphone ipad safari chrome edge ordinateur écran d’accueil mise à jour recharger version application pwa partager',
    corps: `Mélod’Book s’ouvre dans le navigateur, mais il est plus pratique de l’installer : il a alors son icône, s’ouvre en plein écran et marche sans réseau.

!!install

## Sur Android
1. Ouvre l’adresse de l’app dans **Chrome**.
2. Touche le menu ⋮ en haut à droite, puis **Installer l’application** (ou « Ajouter à l’écran d’accueil »).
3. L’icône Mélod’Book rejoint tes autres applications.

> Une fois installée, l’app apparaît dans le menu Partager d’Android : tu peux lui envoyer le texte d’une grille ou un lien Ultimate Guitar.

## Sur iPhone et iPad
1. Ouvre l’adresse dans **Safari**.
2. Touche le bouton Partager (le carré avec une flèche vers le haut).
3. Choisis **Sur l’écran d’accueil**, puis Ajouter.

## Sur ordinateur
1. Ouvre l’adresse dans **Chrome** ou **Edge**.
2. Clique sur l’icône d’installation au bout de la barre d’adresse.
3. L’app s’ouvre dans sa propre fenêtre, comme un logiciel.

## Mettre à jour
L’app se met à jour toute seule quand tu as du réseau. Pour prendre tout de suite la dernière version : Plus › À propos › **Recharger l’app**. Tes chansons et tes onglets ouverts sont gardés. Sinon, ferme l’app et rouvre-la deux fois.

[[Ouvrir À propos|msec:apropos]]

## Partager l’app avec un ami
Plus › À propos › **Partager l’app** envoie le lien. Ton ami a son propre Mélod’Book, avec ses propres chansons.`
  },
  {
    id: 'premiers-pas',
    titre: 'Premiers pas',
    mots: 'ajouter importer coller lien ug app ug ultimate guitar lrclib paroles synchronisées chercher les paroles créer de zéro exemple favoris my tabs liensug fichier cho txt chordpro recevoir ami compléter',
    corps: `## Ajouter une chanson copiée sur un autre site
1. Sur le site (ou l’app) de ton choix, ouvre la version qui te plaît et **copie tout le texte** de la grille, accords compris.
2. Dans Mélod’Book : Recherche › le bouton **+** en haut à droite › **Importer**, puis **Coller**. Pour un fichier .txt ou .cho reçu d’un ami, touche **Ouvrir un fichier**.
3. Vérifie l’aperçu (titre, artiste, parties, accords), corrige ce qui cloche dans l’éditeur, puis touche **Enregistrer la chanson**.

Le détail, site par site :
- [Ultimate Guitar](#aide/import-ug), sur le site ou dans l’app.
- [La Boîte à chansons](#aide/import-bac), pour la chanson française.
- [Chordie](#aide/import-chordie), surtout pour l’anglais.

**Paroles synchronisées (LRCLIB) :** le bouton **+** › **Chercher les paroles** trouve la chanson sur LRCLIB, une base libre de paroles minutées. La chanson est créée avec ses paroles découpées en parties (un passage qui revient devient le refrain) et le début de chaque ligne, sans accords : ajoute-les ensuite, puis la vidéo et **Caler** dans l’éditeur. Pour une chanson qui a déjà ses accords, c’est le mode **Minutage** de l’éditeur, bouton **Importer (LRCLIB)** (voir Modifier une chanson). Dans **Ajouter une langue**, **Chercher sur LRCLIB** remplit les paroles de la nouvelle langue ; si elle a sa propre vidéo, son minutage est repris.

Le champ **Source** garde d’où vient la grille (lien, site, livre…). Un lien Ultimate Guitar, Chordie ou La Boîte à chansons est reconnu tout seul : la source se règle d’elle-même et la chanson reçoit la pastille du site (UG, CH ou BàC). Pour la vidéo, touche **Chercher sur YouTube** : copie le lien de la bonne vidéo et colle-le dans le champ **Vidéo YouTube**.

> Mélod’Book ne va jamais lire ces sites à ta place : tu copies, il range. Les grilles et les paroles restent la propriété de leurs auteurs : garde-les pour ton usage.

[[Ajouter une chanson|goimp]]

## Avec un lien Ultimate Guitar
Colle le lien d’une page Ultimate Guitar (dans la grille, ou dans le champ **Source**) : le titre et l’artiste sont déduits du lien, sans connexion, s’ils sont vides, et tu peux les corriger ; il reste à coller la grille. Plusieurs liens d’un coup créent autant de chansons **à compléter** : retrouve-les avec le filtre « Grille à compléter » de la recherche (bouton **Filtres**, l’entonnoir à droite du champ), et la page de chaque chanson t’aide à coller sa grille.

## Chercher sur Ultimate Guitar
Le bouton **⋯** en haut de la recherche (entre le titre et le **+**) ouvre **Copier plusieurs chansons…** (s’il y a un autre espace où écrire) et **Chercher sur Ultimate Guitar** (sur Android : sur l’app ou sur le site). Dès que tu tapes une recherche, une carte « Chercher sur Ultimate Guitar » apparaît toujours en fin de liste, quel que soit le nombre de résultats : **Chercher sur le site** cherche ce que tu as tapé sur le site d’Ultimate Guitar ; sur Android, **Ouvrir l’app Ultimate Guitar** ouvre l’app et copie ta recherche pour que tu la colles dedans. Sous cette carte, **Chordie** ouvre directement sa recherche, et **La Boîte à chansons** copie ta recherche puis ouvre le site : colle-la dans son champ de recherche (le site n’a pas d’adresse de recherche). Le menu **⋯** propose les mêmes entrées, avec les noms des sites surlignés, et deux surlignages différents pour distinguer l’app et le site d’Ultimate Guitar : « Chercher sur l’app Ultimate Guitar », « Chercher sur le site Ultimate Guitar », « Chercher sur Chordie » et « Chercher sur La boîte à chanson ».

## Créer de zéro
Le bouton **+** › **Créer de zéro** te guide en trois étapes : les infos, les paroles (une ligne vide entre deux parties), puis les accords, posés sur la bonne syllabe.

## Essayer l’exemple
Dans l’écran d’import, **Essayer avec un exemple** remplit l’import avec une petite chanson. Rien n’est gardé tant que tu ne touches pas Enregistrer.

[[Essayer l’exemple|isample]]

## Importer tes favoris Ultimate Guitar
Plus › Bibliothèque › **Importer mes favoris Ultimate Guitar** (ou le menu du bouton **+**) explique comment copier d’un coup les liens de tous tes favoris Ultimate Guitar (« My tabs ») avec un favori du navigateur, puis les coller dans l’import.

[[Ouvrir Bibliothèque|msec:biblio]]

## Recevoir une chanson d’un ami
Un ami t’envoie une chanson avec menu ⋯ › **Envoyer** (un fichier .cho). Ouvre-la avec le bouton **+** › Importer › **Ouvrir un fichier**, ou colle son texte.`
  },
  {
    id: 'import-ug',
    parent: 'premiers-pas',
    titre: 'Importer depuis Ultimate Guitar',
    mots: 'ultimate guitar ug importer copier coller site web app android crayon mode texte official pro chords version lien my tabs favoris',
    corps: `[← Premiers pas](#aide/premiers-pas)

## Sur le site (navigateur)
1. Sur ultimate-guitar.com, cherche la chanson. Le bouton **Chercher sur Ultimate Guitar** de la recherche de Mélod’Book ouvre déjà la recherche avec ce que tu as tapé.
2. Choisis la version qui te plaît, de type **Chords**.
3. Sélectionne le texte de la grille, de la première ligne à la dernière, puis copie-le.
4. Retourne dans Mélod’Book : **+** › **Importer** › **Coller**, puis vérifie l’aperçu.

> Les versions « Official » et « Pro » ne se copient pas en texte : prends une version « Chords ».

## Dans l’app Ultimate Guitar (téléphone)
1. Sur Android, dans la recherche de Mélod’Book, la carte **Ouvrir l’app Ultimate Guitar** ouvre l’app et copie ta recherche.
2. Dans l’app, colle le texte dans la barre de recherche.
3. Trouve la chanson et choisis la version qui te plaît.
4. Une fois sur la chanson, touche l’icône **crayon** en haut à droite.
5. La chanson s’ouvre en mode texte : **tout sélectionner**, puis **copier**.
6. Reviens dans Mélod’Book, colle le contenu dans l’import, puis ajuste-le dans l’éditeur.

## Le lien et les favoris
Colle aussi le lien de la page : le titre et l’artiste sont déduits du lien. Tous tes favoris d’un coup : [Premiers pas](#aide/premiers-pas), « Importer tes favoris Ultimate Guitar ».`
  },
  {
    id: 'import-bac',
    parent: 'premiers-pas',
    titre: 'Importer depuis La Boîte à chansons',
    mots: 'boîte à chansons boite a chansons bac boiteachansons importer copier coller txt version texte imprimable chanson française capo intro couplet refrain',
    corps: `[← Premiers pas](#aide/premiers-pas)

La Boîte à chansons (boiteachansons.net) a surtout des chansons françaises, avec les accords écrits **au-dessus** des paroles.

## Copier la chanson
1. Sur le site, cherche la chanson (la carte de recherche de Mélod’Book copie ta recherche et ouvre le site : colle-la dans son champ) puis ouvre sa page.
2. **Crée-toi un compte gratuit** sur le site et connecte-toi. Sans compte, le site refuse la **Version TXT** : tu n’as que la vue normale, dont le copier-coller perd les accords.
3. **Affiche la barre d’outils de la chanson.** Elle n’existe que dans la version ordinateur du site : sur un ordinateur, elle est là d’office ; sur téléphone ou tablette, ouvre le site dans ton navigateur et active **Version pour ordinateur** (ou « Site pour ordinateur ») dans son menu. Sans cela, la barre est invisible.
4. Dans cette barre d’outils, touche l’icône **Version TXT** : le site ouvre le texte de la chanson dans une nouvelle fenêtre, accords compris.
5. Sélectionne tout ce texte et copie-le.
6. Dans Mélod’Book : **+** › **Importer** › **Coller**, puis vérifie l’aperçu.

## Ce que Mélod’Book comprend
- L’en-tête de la **Version TXT** : « Titres : » et « Artistes : » donnent le titre et l’artiste, « Paroles : » et « Musique : » vont dans les **notes** de la chanson, et le cadre de tirets et le pied de page (date, version) sont retirés.
- Les strophes séparées par plusieurs lignes vides deviennent les parties « Partie 1 », « Partie 2 »… (renomme-les dans l’éditeur), et « Variante pour le Refrain: » ou « Autre orchestration possible: » après la ligne de soulignés deviennent des parties à part.
- Les accords avec ♭ (B♭7, E♭), les C4 ou G4 et les basses (C/B).
- Le **titre** et l’**artiste**, sur une ligne (« Titre - Artiste ») ou sur deux lignes.
- Les noms de parties (« Couplet 1 : », « Refrain : », « Pont : »), en ignorant les majuscules.
- Une ligne qui commence par un nom de partie et qui contient des accords, comme « Intro : Am F C G » : elle devient une partie **Intro**.
- Le **capo**, et les répétitions écrites « (bis) » ou « x2 » en fin de ligne, qui deviennent une répétition ×2.

## À vérifier après coller
- Copie bien la **Version TXT** : sur la page normale, le site dessine les accords au-dessus des paroles sans les écrire dans le texte, et un simple copier-coller risque de ne garder que les paroles.
- Si une ligne d’accords est décalée par rapport aux paroles, l’aperçu le montre : déplace l’accord dans l’éditeur.
- Les accords doivent être écrits en lettres (Am, F, G7…). Si une grille les écrit en notes (Do, Ré, Mi…), l’app ne les reconnaît pas comme accords : choisis une autre version du site.

> Les paroles sont protégées par le droit d’auteur : garde la chanson pour ton usage personnel et ne la publie pas au catalogue sans avoir vérifié les droits.`
  },
  {
    id: 'import-chordie',
    parent: 'premiers-pas',
    titre: 'Importer depuis Chordie',
    mots: 'chordie importer copier coller chopro chordpro anglais accords crochets verse chorus',
    corps: `[← Premiers pas](#aide/premiers-pas)

Chordie (chordie.com) a surtout des chansons en anglais.

## Copier la chanson
1. Dans la recherche de Mélod’Book, la carte du bas ouvre Chordie directement sur ta recherche. Ouvre la page de la chanson.
2. Dans le menu **View** (vue), choisis **ChordPro source** : le texte s’affiche avec les accords écrits dans les paroles, comme « [Am]paroles », ce qui ne les décale jamais au collage.
3. Touche **Copy source** (ou sélectionne tout le texte et copie-le).
4. Dans Mélod’Book : **+** › **Importer** › **Coller**, puis vérifie l’aperçu.

## Ce que Mélod’Book comprend
- Le format **ChordPro** : « {title: …} », « {artist: …} », « {capo: 2} », les parties « {soc} … {eoc} », et les commentaires « {c: Verse 1} » ou « {comment: Chorus} » qui deviennent des parties.
- Les noms de parties « Verse 1 », « Chorus », « Bridge », « Intro » seuls sur leur ligne.
- Les lignes de texte écrites en « {comment: …} », gardées comme remarques, et les lignes d’accords seuls (« [C#m]____ [G]____ »).
- Le **titre** et l’**artiste** écrits sur deux lignes au début.

> Les notes de l’auteur en tête de fichier (« PLEASE NOTE… ») sont gardées comme remarques : supprime-les dans l’éditeur si elles te gênent.

> La qualité des grilles varie d’une chanson à l’autre : regarde l’aperçu avant d’enregistrer. Les paroles sont protégées par le droit d’auteur : garde la chanson pour ton usage.`
  },
  {
    id: 'lire',
    titre: 'Lire une chanson',
    mots: 'filtres filtre panneau chercher dans partout inverser sans contenu de la chanson cachés trier tri lecture outils transposer transposition tonalité dièse bémol plan parties replier déplier reprise bandeau reprendre défilement automatique défiler déplier reprises dépliées minutage rythme métronome tempo tap vidéo youtube minutage suivre ligne surlignée appui long apprendre analyser annoter annotation versions pdf imprimer envoyer onglets favoris épingle',
    corps: `!!ecran

## Les outils
Sur téléphone, **touche la grille** pour ouvrir les outils en bas de l’écran, et touche-la encore pour les masquer. Sur ordinateur et sur tablette en paysage, ils sont toujours visibles dans le volet (voir [Grand écran](#aide/grand-ecran)).

## Transposer
- Les boutons − et + de **Tonalité** baissent ou montent d’un demi-ton. La chanson garde ta transposition.
- L’app choisit ♯ ou ♭ selon la tonalité obtenue. Pour corriger l’écriture d’un accord, ouvre l’**Analyse**.
- Menu ⋯ › **Revenir à la tonalité d’origine** annule tout.

## Le plan et les parties
- La barre du bas montre les parties (In, C1, R…) : touche-en une pour y aller.
- Touche le nom d’une partie pour la replier ou la déplier. La flèche au bout de la barre replie ou déplie tout.

## Reprises
Une partie ou un groupe de lignes à jouer plusieurs fois porte des signes de reprise et un ×N. En fin de reprise, le bandeau **Reprendre** compte les passages (1/3, 2/3…) : touche-le pour remonter au début de la reprise. Au dernier passage, il fait défiler la suite (réglable dans Plus › Lecture et scène).

Pendant **Défiler**, la page remonte d’elle-même au début de la reprise quand sa fin arrive en haut de l’écran, et le bandeau compte le passage ; au dernier passage, elle continue. Dans Plus › Lecture et scène, tu peux choisir **Ignorer**, ou faire remonter la page quand la fin de la reprise arrive au milieu ou en bas de l’écran. Pendant la vidéo, le bandeau compte aussi le passage que tu entends.

Le bouton **Déplier**, à côté de la tonalité dans les outils, écrit chaque passage en entier (Refrain 1/2, Refrain 2/2…), sans signes ni retour en arrière : pratique pour défiler sans à-coups. Le même bouton les replie.

!!reprise

## Défilement et métronome
- **Défiler** fait descendre la chanson toute seule ; − et + changent la vitesse (de 1 à 10, par quarts de point jusqu’à 4, puis par demi-points). Un appui long sur − ou + la fait varier en continu. Une chanson minutée défile au rythme de son minutage, même sans vidéo, reprises comprises ; − et + règlent alors le rythme (×0,5 à ×1,5). Pour garder une vitesse fixe : Plus › Lecture et scène › Chanson minutée.
- Changer la vitesse ne la garde pas : le bouton **Retenir pour cette chanson** apparaît alors sous la commande. La chanson s’ouvrira ensuite à cette vitesse (« Vitesse retenue », avec **Oublier** pour revenir à la vitesse de Plus › Lecture et scène). Elle est propre à ton compte : elle suit tes appareils, jamais le groupe.
- Le bouton ♩ lance le métronome au tempo de la chanson ; − et + l’ajustent, et **Tap** le mesure quand tu tapes le rythme.

## Vidéo
Si la chanson a un lien YouTube, la pastille **Vidéo** la lance. Une partie minutée a un bouton ▶ 0:42 qui démarre la vidéo à cet endroit. Sur tablette et ordinateur, la vidéo flotte : déplace-la par sa barre de titre et agrandis-la par son coin.

**Paroles minutées ligne par ligne** (importées de LRCLIB ou prises à la main, voir Modifier une chanson) : pendant la vidéo, la ligne chantée est surlignée et la page défile toute seule pour la garder en vue, à la place du défilement à vitesse fixe. Le bouton **Suivre** de la vidéo arrête ou reprend ce défilement ; faire défiler toi-même le suspend quelques secondes. **Appui long sur une ligne** : la vidéo part de cette ligne. Quand LRCLIB a aussi le **mot à mot**, les mots de la ligne s’allument au fil du chant, le mot chanté souligné.

## Le menu ⋯
- **Apprendre** : touche un accord pour voir ses notes au piano.
- **Analyser** : tonalité détectée, degrés, progressions et suggestions de correction. Touche un accord pour voir son diagramme à la guitare (vue Guitariste) ou ses notes au piano. Sur tablette en paysage et sur ordinateur, les trois colonnes restent ouvertes et défilent chacune de leur côté.
- **Annoter** : touche une ligne pour y ajouter une note.
- **Versions** : l’historique des modifications (voir [Modifier une chanson](#aide/modifier)).
- **PDF** : un vrai fichier PDF, fait dans l’app. Choisis la taille du texte, « Tenir sur une page », les voix secondaires, les annotations perso et les diagrammes, regarde l’aperçu, puis **Télécharger** ou **Partager**. Depuis une liste, un seul PDF avec un sommaire.
- **Envoyer** : partage la chanson en fichier à un ami.
- **Mode scène** : plein écran pour jouer (voir [Listes et mode scène](#aide/listes)).

## Favoris et onglets
- L’étoile des outils met la chanson en favori : retrouve-la avec le filtre Favoris de la recherche.
- Dans Recherche › Artistes, l’étoile à droite du champ ne garde que tes artistes favoris (étoile pleine = actif). Ajoute un artiste avec l’étoile de sa page ou de sa ligne.
- Une chanson ouverte remplace l’onglet en cours. L’épingle **garde de côté** une chanson : son onglet reste en haut de la page pendant que tu en ouvres d’autres.

## Filtres de la recherche
Le bouton **Filtres** (l’entonnoir à droite du champ) ouvre le panneau. En haut, l’essentiel : **Favoris**, **Préférées**, **Oubliées**, **Jamais jouées**, **Grille à compléter**, puis **Mes tags**. Le reste (texte seul, vidéo, tonalité, partition…) est rangé sous **Contenu de la chanson**, une section repliable qui reste comme tu l’as laissée. Une pastille qu’aucune chanson n’a est cachée, et nommée en bas du panneau.
- Touche une pastille pour l’activer ; touche-la encore pour la retirer.
- Active, elle porte un bouton **⇄** qui l’inverse : « Vidéo » barré en rouge veut dire **sans vidéo**.
- L’étiquette **Partout**, dans le champ, choisit où chercher les mots : titre, artiste, paroles.
- Le bouton de tri est sur la ligne du nombre de chansons, tout à droite.

## Mes tags
Des étiquettes à toi (« en cours », « couplet à revoir », « paroles non complètes »…), que personne d’autre ne voit, même sur une chanson d’un groupe ou du catalogue. Elles suivent toutes les versions de la chanson et tous tes appareils.
- Menu ⋯ de la chanson › **Tags** : coche des tags, ou tape un nom et touche **Créer**. Les tags s’affichent sous le titre ; les toucher rouvre la fenêtre.
- Plusieurs chansons d’un coup : menu ⋯ de la recherche › **Tags sur plusieurs chansons**, ou menu ⋯ d’une liste › **Tags sur ses chansons** (ses chansons sont déjà cochées). Choisis le tag, **Ajouter** ou **Retirer**, coche les chansons.
- Bouton **Filtres** de la recherche, section **Mes tags** : **Avec un tag**, ou **Choisir des tags…** : une fenêtre avec une recherche et tes familles repliables (**Toute la famille** les choisit toutes). Les tags choisis s’affichent en pastilles dans le panneau ; avec plusieurs, choisis **Au moins un** ou **Tous**.
- Plus › Bibliothèque › **Mes tags** : créer, renommer, changer la couleur ou l’ordre, fusionner deux tags, supprimer. Une **famille** (facultative) regroupe des tags : la choisir dans les filtres revient à choisir tous ses tags.`
  },
  {
    id: 'vues',
    titre: 'Vues : Pianiste, Guitariste, Chanteur',
    mots: 'vue vues pianiste piano guitariste guitare diagrammes diagramme capo niveau débutant confirmé simplifier formes son réel conseil chanteur chant paroles ma voix note de départ',
    corps: `Plus › Profil › **Vue** change la façon d’afficher toutes les chansons. Une fois connecté, ta vue te suit sur tous tes appareils.

[[Choisir ma vue|msec:profil]]

## Pianiste
La vue par défaut : accords au-dessus des paroles, grilles, portées et transposition. Le mode Apprendre montre les accords sur un clavier.

## Guitariste
- En haut de la chanson, un bandeau montre le **diagramme** de chaque accord, dans l’ordre où ils arrivent. Touche-en un pour voir d’autres positions, l’écouter ou l’arpéger.
- **Capo** : − et + posent un capo sur cette chanson, pour toi seul. Les accords affichés deviennent les formes à jouer ; **Son réel** montre ceux qui sonnent.
- **Niveau** (Plus › Profil) : en Débutant, les diagrammes restent visibles, un capo conseillé est proposé (il ne s’applique que si tu touches le conseil) et **Simplifier** allège les accords enrichis (Cadd9 devient C). En Confirmé, les diagrammes sont repliés et il n’y a pas de conseil.

> Le capo n’existe que dans la vue Guitariste : le PDF et l’éditeur gardent les accords réels. Pas de tablature.

## Chanteur
- Les paroles sans les accords, en plus grand. Les grilles restent : elles signalent les passages instrumentaux.
- **Ma voix** : dans une chanson à plusieurs voix, la pastille sous le titre choisit la tienne. Tes lignes sont en couleur et en gras, les autres plus petites. Le réglage « Seulement ma voix » (Plus › Profil) masque celles des autres.
- **Note de départ** : un bouton dans l’en-tête de chaque partie joue la première note à chanter.`
  },
  {
    id: 'modifier',
    titre: 'Modifier une chanson',
    mots: 'éditeur modifier accords paroles texte chordpro choix d’accord volet d’accords épingler fermer basse grille mesures cases groupe de lignes répété reprise modulation tonalité portée partition abc minutage minuter vidéo lrclib paroles synchronisées caler historique versions restaurer comparer annuler rétablir enregistrer',
    corps: `Dans la chanson : outils › **Modifier**. Rien n’est gardé tant que tu ne touches pas **Enregistrer**, et les flèches annulent ou rétablissent.

Si tu fais partie d’un groupe, le bouton dit où tu enregistres (« Enregistrer dans Perso », « dans Chorale ») et sa flèche propose les autres espaces et **Dupliquer en nouvelle chanson…** : voir [Groupes](#aide/groupe).

## Quatre modes
Sur téléphone, la barre des modes défile de côté : Accords, Paroles, Minutage, Texte.
- **Accords** : touche une lettre (ou un « · » pour un espace) pour poser un accord pile sur la syllabe. Touche un accord pour le changer, le déplacer ou le retirer.
- **Paroles** : corrige le texte, les accords suivent. Entrée crée une ligne ; retour arrière en début de ligne la fusionne avec la précédente. Pour une harmonie ou un chœur : ⋯ de la ligne → « Ligne de voix », puis touche sous les paroles pour placer les mots.
- **Minutage** : tout ce qui concerne le temps, avec la vidéo ouverte en dessous (voir Minutage, plus bas).
- **Texte** : toute la chanson en texte, au format ChordPro : \`[Am]\` juste avant la syllabe, \`## Refrain @1:23\` pour une partie avec son minutage, \`>\` pour un commentaire, \`%%\` pour une note. L’aide du format est sous la zone de texte.

!!accord

## Le choix d’accord
Choisis la note, puis la couleur de l’accord (m, 7, maj7, sus4…), et si besoin une basse différente (C/E). **Fermer** (ou \`Échap\`, ou le retour de l’appareil) sort sans rien changer, à la même place dans la chanson. Une case de grille a le même bouton Fermer.

## Le volet d’accords (ordinateur et tablette)
Sur grand écran, le choix d’accord s’ouvre dans un **volet** au lieu d’une fenêtre, à côté du volet Plan et outils, de l’autre côté de la chanson ou en bas (Plus › Disposition › **Volet d’accords**). Tire son bord pour l’agrandir ; Fermer ou \`Échap\` le replient.
- Sans épingle, il s’ouvre quand tu touches une lettre et se replie après le choix. Tape l’accord au clavier et valide avec \`Entrée\` ; \`Alt+←\` et \`Alt+→\` le décalent d’une lettre.
- **Épinglé** (bouton punaise), il reste ouvert : toucher une lettre la sélectionne et montre l’accord présent. Sur ordinateur, \`←\` et \`→\` passent d’une lettre à l’autre, d’une ligne à l’autre ; tape un accord puis \`Entrée\` pour le poser. Retirer et Déplacer agissent sur l’accord sélectionné.

[[Réglage du volet d’accords|msec:dispo]]

## Parties et lignes
- Le bouton ⋯ d’une partie : ajouter, dupliquer, déplacer, fusionner, copier les accords d’une autre partie, modulation, minutage.
- Le bouton ⋯ d’une ligne : type (paroles, grille ou commentaire), répéter ×N, groupe de lignes, note.
- Sur ordinateur, glisse une partie ou une ligne par son bouton ⋯ pour la déplacer.
- **Déplacer les parties :** replie tout, puis glisse une partie par sa poignée ⋮⋮ (à la souris) ou après un appui long (au doigt) ; une ligne montre où elle va tomber. Dans le plan, ça marche aussi sans tout replier. **Annuler** revient en arrière ; Monter et Descendre restent dans le ⋯ de la partie.
- **Couplets numérotés tout seuls :** « Couplet 1 », « Couplet 2 »… sont renumérotés dans l’ordre de la chanson quand tu ajoutes, supprimes, dupliques ou déplaces une partie. Un couplet renommé (« Couplet final », « Couplet 2 bis ») n’est plus touché et ne compte pas.

## Minutage
Le mode **Minutage** réunit tout le minutage. **Ouvrir la vidéo** (en tête du mode, ou dans les outils de l’éditeur) l’ouvre en bas de l’écran ; s’il n’y a pas encore de vidéo, un bandeau propose de l’ajouter dans les infos de la chanson.
- Chaque partie montre son début, et chaque ligne de paroles le début de chacun de ses passages (une ligne ×2 ou une partie ×2 en ont deux). Écris un moment au clavier (\`1:02.35\`), ou mets la vidéo en pause et touche l’horloge à côté pour **prendre** le moment ; ▶ réécoute depuis ce moment.
- **Importer (LRCLIB)** ouvre une page qui cherche la chanson sur LRCLIB, une base libre de paroles synchronisées. La page annonce la durée de ta vidéo et classe les enregistrements du plus proche au plus lointain (pastille « même durée que la vidéo ») : choisis le plus proche. L’app retrouve chacune de tes lignes dans ses paroles et note quand elle commence. Tes paroles et tes accords ne changent pas. Le retour de l’appareil ramène au minutage.
- Le résultat dit combien de lignes ont trouvé leur place et lesquelles sont restées sans minutage. Les parties sans minutage prennent le début de leur première ligne.
- **Caler sur la vidéo :** LRCLIB suit l’enregistrement de l’album, ta vidéo peut commencer plus tôt ou plus tard. Lance la vidéo et touche **Maintenant** quand la ligne indiquée commence : tout le minutage se décale d’autant, les débuts de parties compris (chaque ±0,5 s les suit, même si leur affichage à la seconde ne change qu’une fois sur deux). « −0,5 s » et « +0,5 s » affinent, **Caler** y revient plus tard.
- **Pas à pas** (chanson absente de LRCLIB, ou live) : lance la vidéo et touche **Ligne suivante** (ou \`Entrée\`) au début de chaque ligne. **Revenir** reprend la ligne d’avant, la vidéo repart juste avant ; **Passer** laisse une ligne sans minutage.
- **Mot à mot :** si l’enregistrement choisi l’a (pastille « Mot à mot »), le début de chaque mot est importé aussi. Corriger une faute garde le mot à mot ; ajouter ou retirer un mot l’efface pour cette ligne.
- **Effacer** retire le minutage de toutes les lignes (le début des parties reste).
- **Différences de l’import :** dans le résultat, **Voir les différences** montre ta chanson et les paroles de LRCLIB côte à côte, comme entre deux versions : en rouge ce qui n’est que dans ta chanson (pas de minutage), en vert ce qui n’est que chez LRCLIB, et les mots qui changent dans une ligne rapprochée.
- **Corriger ma chanson avec LRCLIB :** dans les différences, **Corriger ma chanson** permet de choisir, une par une, celles que tu reprends de LRCLIB (un appui coche, le suivant décoche) : mots corrigés (tes accords restent sur le même mot), ligne retirée si LRCLIB ne l’a pas, ligne ajoutée si elle manque. Raccourcis : **Tout sélectionner**, **Tout sauf les lignes ajoutées ou supprimées**, **Tout désélectionner** ; tu peux ensuite ajuster à la main. **Corriger** applique d’un coup (annulable) et te ramène au minutage avec LRCLIB.
- **Décaler la suite :** quand tu changes un minutage déjà pris (au clavier, avec l’horloge ou en Pas à pas), une barre sous la ligne propose de décaler d’autant **la suite de la partie** et/ou **toute la suite** ; sous une partie, **ses lignes** et/ou **les parties suivantes**. Chaque choix ne sert qu’une fois, × ferme la barre sans rien décaler.
- **Ordre vérifié :** un minutage qui revient avant le précédent (dans l’ordre de lecture) est entouré de rouge, et le haut du mode compte ces incohérences ; **Voir** amène au premier.
- **Recaler** (proportionnellement) : le minutage importé dérive par rapport à ta vidéo ? Choisis les parties (toute la chanson, ou de telle partie à telle autre), cale le **début** et la **fin** (au clavier ou avec l’horloge, vidéo ouverte), puis **Recaler** : tout ce qui est entre les deux (parties, lignes, mots) s’étire ou se resserre d’autant. Pour un groupe de parties, la suite de la chanson peut suivre la fin.
- En mode Texte, le début de chaque ligne suit la ligne : \`[Am]Je marche sur la plage @0:17.84\`.

## Grilles
Une ligne de type **Grille** est une suite de mesures, comme \`| Am | F G |\`. Touche une case pour choisir ses accords et leur durée. Une mesure chargée prend plus de place et ses accords rétrécissent un peu au-delà de 4 ; la grille passe à la ligne entre deux mesures, jamais au milieu (en lecture, sur scène et dans le PDF).

## Reprises et groupes répétés
Une partie ou une ligne peut être répétée ×2, ×3… jusqu’à ×99. Pour répéter plusieurs lignes à la suite : ⋯ de la première ligne › **Groupe de lignes**. À l’import, « x3 », « ×3 », « x 3 », « 3x », « 3× » ou « 3 x » (avec ou sans parenthèses) en fin de ligne, ou seul sur la ligne suivante, deviennent une répétition ×3.

Dans l’éditeur, touche le **×2** d’une ligne, d’un groupe ou d’une partie : **Écrire en entier** la recopie à la suite autant de fois, accords compris, et le ×2 disparaît (une partie devient plusieurs parties). Tu peux aussi y changer le nombre de fois ou retirer la répétition.

## N.C. (aucun accord)
**N.C.** (No Chord) marque un silence : on ne joue aucun accord, ou seulement la voix. Il s’écrit en gris. Dans l’éditeur, c’est le bouton **N.C.** du choix d’accord. À l’import, N.C., NC et n.c. sont reconnus. Il est ignoré par la transposition, l’analyse, le capo et la vue Guitariste. En mode apprentissage, touche-le pour lire sa définition.

## Accords facultatifs
Un accord qu’on peut jouer ou non s’écrit entre parenthèses, **(G)**, un peu plus discret que les autres. À l’import, les accords entre parenthèses ou entre crochets sont reconnus, seuls ou en groupe : « D7 G7sus4 [ C ] », « [ G/B ] C6 », « Dm ( Em F ) G », et dans une grille « | F/A (Fm/Ab) | ». Dans l’éditeur, coche **(Facultatif)** dans le choix d’accord. Ils se transposent comme les autres ; leur diagramme est celui de l’accord sans parenthèses.

## Modulations
⋯ d’une partie › **Modulation** : choisis la nouvelle tonalité, majeure ou mineure. Elle est marquée ↗ dans le plan.

## Portées
⋯ d’une partie › **Partition en dessous** ajoute une portée de piano. Écris les notes au clavier ou en texte ABC, et écoute le résultat.

## La vidéo dans l’éditeur
Outils de l’éditeur (⋯, ou **Vidéo** dans le volet sur ordinateur) › **Ouvrir la vidéo** : la vidéo de la chanson s’ouvre sous l’éditeur, dans n’importe quel mode, pour écouter en corrigeant les accords ou les paroles. Elle reste ouverte d’un mode à l’autre jusqu’à **Fermer la vidéo**.

En mode **Minutage**, avec la vidéo ouverte : mets en pause au début d’une partie ou d’une ligne, puis touche l’horloge à côté. En lecture, chaque partie minutée a son bouton ▶.

## Infos de la chanson
Touche le titre (le petit crayon l’indique), en lecture comme dans l’éditeur : la fenêtre **Infos de la chanson** permet de changer le titre, l’artiste, la tonalité, le tempo, la vidéo, la source, les voix et la note. Depuis la lecture, **Enregistrer** garde une version sans ouvrir l’éditeur.

## Historique des versions
Chaque enregistrement garde la version précédente (les 30 dernières). Menu ⋯ › **Versions** : compare une version avec l’actuelle, ou deux versions cochées entre elles, et restaure celle que tu veux.`
  },
  {
    id: 'multi-voix',
    titre: 'Multi-voix',
    mots: 'voix multi-voix chœur choeur chœurs harmonie écho lead alto soprano basse tous attribution attribuer ligne de voix indication solo tutti bouche fermée',
    corps: `Pour une chanson à plusieurs chanteurs : qui chante quoi, et les harmonies écrites sous les paroles.

## Les voix de la chanson
Fenêtre **Infos de la chanson** (touche le titre) › **Voix de la chanson** : ajoute des voix (Lead, Alto, Chœurs…), renomme-les et choisis leur couleur.

## Qui chante quoi
- ⋯ d’une partie › **Voix de la partie** : toute la partie pour une voix, ou pour Tous.
- ⋯ d’une ligne › **Voix de la ligne** : Aucune, Tous, ou une voix de la liste.
- Beaucoup de lignes à attribuer ? Dans l’éditeur (modes Accords ou Paroles), le bouton ⋯ du haut › **Attribuer les voix** : choisis une voix dans la barre de pastilles, puis touche les lignes (un second toucher retire la voix) ou l’en-tête d’une partie pour toute la partie. \`Maj\`+clic attribue une plage de lignes, les touches \`1\` à \`9\` choisissent une voix. **Terminé** ou \`Échap\` pour sortir.

## Lignes de voix
Pour une harmonie, un écho ou un chœur : ⋯ d’une ligne › **Ligne de voix**. En mode Paroles, touche sous les paroles, à l’endroit voulu, pour écrire les mots. Ils s’affichent en petit et en gris sous les paroles, avec le nom de la voix.

## À l’affichage
- Plus › Lecture et scène › **Voix secondaires** : affichées ou masquées.
- En vue Chanteur, choisis **ma voix** : voir [Vues](#aide/vues).`
  },
  {
    id: 'deux-langues',
    titre: 'Chansons en deux langues',
    mots: 'langue langues deux langues bilingue français anglais traduction version anglaise disney fr en basculer séparer réunir langue principale coller paroles',
    corps: `Une même chanson dans deux langues (par exemple un dessin animé en français et en anglais) : un seul plan, les mêmes accords, et deux jeux de paroles.

## Ajouter une langue
⋯ de la chanson › **Ajouter une langue** : choisis la langue, le titre et l’artiste dans cette langue, puis colle les paroles. L’app associe chaque ligne collée à une ligne de la chanson et place les accords à peu près au même endroit (même syllabe). Vérifie l’association partie par partie, corrige au besoin, puis enregistre.

Deux chansons déjà séparées ? ⋯ › **Réunir avec une autre langue**.

## Lire dans l’une ou l’autre langue
- La pastille **FR · EN** en tête de chanson bascule d’une langue à l’autre, sans perdre la ligne en cours. La chanson retient ton choix.
- Plus › Apparence › **Chansons en deux langues** : la langue ouverte par défaut, et **L’autre langue sous chaque ligne** (en plus petit, sans accords).
- Dans une liste, la pastille propose **Retenir pour cette liste** ; le ⋯ d’une chanson de la liste propose aussi **Chanter en anglais dans cette liste**.
- Export PDF : choisis la langue, ou **Les deux** à la suite.

## Modifier
Dans l’éditeur, la pastille de langue passe d’une langue à l’autre. Les accords et le plan sont communs : si tu changes une partie ou un accord, l’app reporte la modification sur l’autre langue et te montre le résultat à l’enregistrement, pour que tu le valides ou le corriges.

## Séparer, langue principale
- ⋯ › **Séparer les langues** : deux chansons distinctes, chacune dans sa langue.
- ⋯ › **Langue principale** : la langue montrée en premier (titre de la recherche, chanson par défaut).`
  },
  {
    id: 'listes',
    titre: 'Listes et mode scène',
    mots: 'liste listes setlist concert répète feu de camp ordre jouer la liste scène mode scène plein écran pédale bluetooth clavier ligne par ligne page suivante',
    corps: `## Créer une liste
Onglet **Listes** : donne un nom (« Feu de camp ») et touche **Créer** : la liste est dans Perso. Si tu fais partie d’un groupe où tu peux écrire, la flèche à droite de **Créer** propose **Créer dans** ce groupe : ses membres voient la liste (voir [Groupes](#aide/groupe)). Si tu as des groupes, des pastilles **Tout**, **Perso** et une par groupe, sous la recherche, filtrent les listes affichées (réglage propre à cet onglet). Pour y mettre des chansons : **Ajouter des chansons** dans la liste (une page avec la même recherche et les mêmes filtres que l’onglet Recherche ; touche une chanson pour l’ajouter ou la retirer), ou outils de la chanson › **Listes…**. Cette fenêtre montre en haut les listes qui contiennent déjà la chanson (la croix l’en retire) ; pour créer une liste, passe par l’onglet Listes.

Pour changer une liste d’espace (de Perso vers un groupe, d’un groupe vers Perso ou vers un autre groupe) : menu ⋯ de la liste › **Déplacer vers un autre espace…**. Il faut pouvoir écrire dans les deux espaces (Éditeur ou administrateur pour un groupe). Les chansons qui ne sont pas dans le groupe d’arrivée y sont copiées ; vers Perso, rien n’est copié.

## Jouer une liste
- **Jouer la liste** ouvre la première chanson. Ouverte depuis la liste, une chanson propose la précédente et la suivante (bouton liste de la barre du bas, ou en bas du volet).
- Dans la liste, prends la poignée ⠿ à gauche d’une chanson et glisse-la pour changer l’ordre (la page défile près du bord). Le bouton ⋯ à droite propose Monter tout en haut, Descendre tout en bas et Retirer de la liste.

## Mode scène
Menu ⋯ › **Mode scène** (ou le bouton Scène du volet) : plein écran, sans les outils.
- **Pédale Bluetooth** ou clavier : Page suivante, \`→\`, \`↓\`, \`Espace\` ou \`Entrée\` avancent ; Page précédente, \`←\` ou \`↑\` reculent.
- Au doigt : touche le tiers gauche de l’écran pour reculer, le reste pour avancer.
- **Ligne par ligne** (par défaut) : la ligne à jouer est surlignée, et les reprises sont rejouées. **Par page** : chaque appui avance d’une colonne, ou d’une part de l’écran en vertical.
- En fin de chanson, **Suivante** ouvre la chanson suivante de la liste, sans quitter la scène.
- La **roue dentée**, en haut à gauche, ouvre les **Réglages de la scène** sans quitter : pédale et pas en vertical (1/8, 1/4 ou 1/2 d’écran), défilement automatique (vitesse, Retenir pour cette chanson), métronome (marche/arrêt, tempo, mesure, son). Tant que la fenêtre est ouverte, la pédale et le clavier ne font rien.
- Avec la vue Guitariste, la barre des boutons est masquée ; une vignette **Capo** reste à côté du titre.
- \`Échap\` ou **Quitter la scène** pour sortir.

[[Réglages de la scène|msec:lecture]]`
  },
  {
    id: 'compte',
    titre: 'Compte et synchro',
    mots: 'compte google connexion se connecter synchronisation synchro sauvegarder sauvegarde en ligne départager synchroniser en ligne appareils déconnexion fusion fusionner conflit hors ligne en ligne seulement données sur cet appareil complètes tout sur l’appareil sans compte copie compressée nuage ordinateur emprunté stockage effacer demande accès attente accepté refusé administrateur lien e-mail mail mot de passe bibliothèque perso synchroniser ma bibliothèque consentement effacer ma copie en ligne profil retiré',
    corps: `La synchro est facultative : sans compte, tout reste sur ton appareil.

## Se connecter
Plus › Compte et groupes › **Se connecter avec Google**, ou **Utiliser une adresse e-mail** : saisis ton adresse (Gmail ou non), puis touche le lien reçu **sur le même appareil**. Pas de mot de passe. Si tu ouvres le lien ailleurs, l’app redemande ton adresse.

[[Ouvrir Compte et groupes|msec:compte]]

## Demande d’accès
La première fois qu’un compte se connecte, l’app envoie une **demande d’accès** à l’administrateur de Mélod’Book. En attendant sa réponse, la carte Synchronisation affiche « Demande d’accès en attente » et l’app marche normalement sur l’appareil : tes chansons y restent, sans synchronisation, sans groupes ni catalogue.

Dès que l’accès est accordé, l’appareil le voit tout seul (ou avec **Vérifier**) : les groupes dont tu fais partie arrivent, et l’app te demande si tu veux synchroniser ta bibliothèque perso (voir plus bas). Si l’accès est refusé, l’app reste locale. S’il est retiré plus tard, c’est comme si tu quittais tous tes groupes : l’app propose de garder dans Perso les chansons que tu suivais, puis efface les groupes de l’appareil. Tes chansons perso ne sont jamais touchées.

## Sauvegarder mes chansons en ligne (synchro perso)
Se connecter et synchroniser ta bibliothèque perso sont deux choses distinctes. Le réglage est dans la carte Synchronisation, pour chaque compte et chaque appareil :
- **Non** (proposé par défaut) : tes chansons perso, tes listes perso, tes réglages et ta couche perso restent seulement sur l’appareil. Tes groupes, le catalogue et les réponses à tes propositions marchent quand même. Si tu perds l’appareil, tes chansons perso sont perdues : exporte une sauvegarde de temps en temps.
- **Oui** : tout cela est aussi gardé en ligne, et te suit sur tes autres appareils. L’administrateur de Mélod’Book peut lire ta bibliothèque synchronisée et son historique. Si une de tes versions est reprise au catalogue officiel, tu en es prévenu et crédité.

En passant à Oui, ta bibliothèque de l’appareil est fusionnée avec ta copie en ligne s’il y en a une. En repassant à Non, l’app arrête d’écrire en ligne et te propose **Arrêter et effacer la copie en ligne** (fais-le aussi sur tes autres appareils, sinon ils la renverraient).

La question est posée à chaque nouveau compte sur un appareil : se connecter avec le compte de quelqu’un d’autre n’envoie plus tes chansons dans son compte. Un appareil qui synchronisait déjà ta bibliothèque avant la version 5.02 continue sans rien demander.

## Ce qui est synchronisé (bibliothèque perso activée)
- Tes chansons et tes listes perso.
- Ce qui t’est propre dans chaque chanson : favori, transposition, capo, ma voix, annotations perso.
- Ta vue et ta voix par défaut, et tes artistes favoris, qui te suivent sur tous tes appareils. Un artiste ajouté sur un appareil et un autre retiré ailleurs sont gardés tous les deux ; à la première connexion d’un appareil, ses artistes favoris s’ajoutent à ceux du compte.

Les autres réglages (thème, affichage, taille du texte…) restent propres à chaque appareil.

## Plusieurs appareils
Connecte-toi avec le même compte : chaque modification part en ligne et arrive sur tes autres appareils. Tes chansons restent aussi sur chaque appareil et l’app marche toujours sans réseau : hors ligne, tes modifications partent au retour du réseau.

Sur un nouvel appareil, ta bibliothèque arrive d’un bloc : l’app lit des paquets qui regroupent tes chansons, puis seulement ce qui a changé depuis. Ils sont refaits tout seuls par un appareil connecté : une fois par jour, dès que plus de 50 chansons ont changé, et juste après une copie de plusieurs chansons.

## Chanson modifiée à deux endroits
Si une chanson a changé ici et ailleurs, l’app fusionne les deux comme git, ligne par ligne. Si les mêmes lignes ont changé des deux côtés, la chanson est marquée « deux versions à départager » : ouvre-la et choisis pour chaque passage (voir [Dépannage](#aide/depannage)).

## État de la synchro
La carte Synchronisation affiche « À jour », « Envoi en cours » ou « Hors ligne ». **Synchroniser** relance une comparaison complète.

## Données sur cet appareil
Connecté, Plus › Compte et groupes propose deux modes, propres à chaque appareil :
- **Tout sur l’appareil** (par défaut) : tout est sur l’appareil et l’app marche sans réseau. C’est le bon choix pour le téléphone et la tablette de scène.
- **En ligne seulement** : pour un appareil qui manque de place, un ordinateur d’édition ou un appareil emprunté. Les chansons de tes groupes et du catalogue sont lues en ligne à chaque ouverture, puis gardées en mémoire. Pour ouvrir vite, l’app garde une copie compressée de ce qu’elle a lu (sa taille est affichée dans le réglage) : à l’ouverture, elle ne lit en ligne que ce qui a changé depuis. Seules celles de tes listes, celles que tu suis et celles ouvertes ces 30 derniers jours restent sur l’appareil, pour jouer sans réseau. Une petite icône nuage le rappelle en haut de la recherche.

Ta bibliothèque perso suit la sauvegarde en ligne de tes chansons (la synchro perso) :
- **sauvegarde en ligne activée** : elle aussi est lue en ligne, rien de perso ne reste sur l’appareil ;
- **sauvegarde en ligne désactivée** : elle reste sur l’appareil (sinon elle ne serait plus nulle part). Si tu actives la sauvegarde en ligne plus tard, le bouton **Retirer aussi ma bibliothèque perso** la fait passer en ligne seulement.

En ligne seulement :
- chaque enregistrement part tout de suite en ligne ;
- une modification pas encore envoyée (réseau coupé, onglet fermé) reste sur l’appareil et part à la prochaine ouverture connectée, avec les fusions habituelles ;
- sans réseau, tu retrouves ta bibliothèque perso si elle est sur l’appareil, et les chansons gardées. Avec la synchro perso, l’app affiche « Hors ligne », un bouton **Réessayer** et **Ouvrir les chansons gardées** ;
- avec la synchro perso, se déconnecter efface tout de l’appareil. L’écran d’accueil propose alors de se reconnecter (avec Google ou une adresse e-mail), ou **Utiliser l’app sans compte** : l’app passe en mode « Tout sur l’appareil » sans rien télécharger, redémarre, et une modification pas encore envoyée reste sur l’appareil pour la prochaine connexion.

Pour passer en ligne seulement, l’app fait d’abord une synchro complète. S’il reste des chansons à fusionner ou des modifications pas encore envoyées, elle le dit et propose d’exporter une sauvegarde. Elle affiche ensuite ce qui sera retiré de l’appareil et ce qui reste, et redémarre. Pour revenir en mode « Tout sur l’appareil », elle télécharge tout, avec une barre de progression.

En mode « Tout sur l’appareil », **Garder le catalogue officiel sur cet appareil** (Non, lire en ligne) applique la même règle au seul catalogue.

À la première connexion sur un ordinateur, une carte propose de choisir.

[[Ouvrir Compte et groupes|msec:compte]]`
  },
  {
    id: 'groupe',
    titre: 'Groupes',
    mots: 'liée lier suivre suivie adaptation version modifiée première version provenance groupe groupes créer inviter invitation rôle rôles lecteur éditeur administrateur propriétaire retirer exclure exclu quitter partir avant de partir réintégrer transférer propriété supprimer le groupe suppression sélecteur pastilles tout perso officiel melodimt mélod’imt membre membres admin rejoindre espace espaces perso catalogue verrou verrouillée annotations pour moi pour le groupe version 5.0 versions étiquette suivie adaptation enregistrer dans cible dupliquer comparer nouvelle version source récupérer éléments proposer proposition propositions accepter refuser passages notification notifications boîte de réception copier copie suivre déplacer revenir provenance chanson indisponible reprise catalogue officiel proposer au catalogue nouvelle chanson remplacer suivre la version officielle',
    corps: `Depuis la version 5.0, chaque chanson appartient à un espace : le tien (perso), un groupe ou le catalogue officiel. Tu peux faire partie de plusieurs groupes.

## Créer un groupe
Connecté, avec ton compte accepté : Plus › Compte et groupes › **Créer un groupe**. Donne-lui un nom : tu en es le propriétaire et l’administrateur.

[[Ouvrir Compte et groupes|msec:compte]]

## La page d’un groupe
Touche un groupe dans Plus › Compte et groupes. En haut : son nom, ton rôle et ce qu’il te permet. Si des propositions attendent (Éditeurs et administrateurs), un bandeau jaune les liste. Viennent ensuite les tuiles **Chansons** et **Listes**, la liste des membres (les 4 premiers, puis **Voir les N membres**) et, tout en bas, **Quitter le groupe** ou, pour le propriétaire, **Gestion du groupe**. Un administrateur renomme le groupe avec le crayon à côté du nom.

## Voir les chansons et les listes du groupe
Sur la page du groupe, la tuile **Chansons** ouvre la liste de ce que le groupe a créé et des versions qu’il a modifiées, sans le catalogue officiel. Une pastille dit l’origine de chaque chanson (**Création du groupe**, **Modifiée · Officiel**, **Dupliquée**). La recherche et les filtres sont ceux de l’onglet Recherche ; toucher une chanson l’ouvre comme d’habitude, selon ton rôle. La tuile **Listes** ouvre l’onglet Listes filtré sur le groupe.

## Inviter des personnes
Touche le groupe pour ouvrir sa page, puis **+ Inviter** en face de Membres : saisis l’adresse e-mail de la personne et touche son rôle. Elle n’a rien à accepter : le groupe apparaît chez elle à sa prochaine connexion, à condition que son compte Mélod’Book soit accepté.

## Les rôles
- **Lecteur** : lit les chansons et les listes du groupe, et peut les copier dans son espace perso. Il ne modifie rien dans le groupe : ses changements vont dans Perso.
- **Éditeur** : lit, ajoute et modifie les chansons et les listes du groupe. Il ne supprime pas de chanson et ne verrouille pas.
- **Administrateur** : tout ce que fait un éditeur, plus supprimer et verrouiller des chansons, inviter, changer le rôle des membres et les exclure.
- **Propriétaire** : l’administrateur qui a créé le groupe, ou à qui il l’a transféré. Il ne peut pas être exclu ; lui seul peut supprimer le groupe.

Un administrateur change un rôle en touchant la ligne du membre dans la page du groupe, puis le nouveau rôle.

## Quitter un groupe
Page du groupe › **Quitter le groupe**. L’écran « Avant de partir » liste les chansons du groupe : celles que tu suis ou que tu as dans une liste sont cochées. **Copier et quitter** les garde dans ton espace Perso ; **Quitter sans copier** ne garde rien. Ensuite, les chansons et les listes du groupe sont effacées de l’appareil ; tes copies perso restent. Il faut être en ligne.

Le propriétaire ne peut pas quitter : il transfère d’abord la propriété (**Gestion du groupe › Transférer la propriété**, vers un autre administrateur ; il reste administrateur).

## Exclure quelqu’un
Un administrateur touche la ligne du membre, puis **Exclure du groupe…** : son accès en ligne est coupé tout de suite. À sa prochaine synchro, son appareil lui dit « Tu ne fais plus partie de Chorale », lui propose de garder dans Perso les chansons qu’il suivait ou avait dans une liste, puis efface le reste du groupe. Soyons honnêtes : ce qu’un appareil resté hors ligne a déjà reçu, ou ce qui est dans une sauvegarde, ne peut pas être repris à distance.

Pour réintégrer quelqu’un, invite à nouveau son adresse. Si ses copies perso sont restées identiques à celles du groupe, l’app lui propose de les retirer pour suivre de nouveau le groupe (elles restent dans l’historique des versions).

## Supprimer un groupe
Seul le propriétaire peut le faire : page du groupe › Gestion du groupe › **Supprimer le groupe…**. L’app dit ce qui sera effacé (chansons, versions, listes, membres prévenus) et demande d’écrire le nom du groupe. Tu peux ensuite garder des copies dans Perso. Le groupe disparaît tout de suite pour tout le monde ; ton appareil efface ensuite ses documents en ligne, par lots, et reprend tout seul à la prochaine ouverture s’il est interrompu. Chaque membre se voit proposer de garder les chansons qu’il suivait. C’est définitif : rien n’est restauré. Les chansons officielles et les copies perso ne sont jamais touchées.

## Choisir l’espace dans la recherche
Dès que tu fais partie d’un groupe, des pastilles apparaissent en haut de la recherche : **Tout**, **Perso**, chaque groupe, puis **Officiel** quand le catalogue n’est pas vide. Ton choix est retenu sur l’appareil.

Une chanson peut avoir plusieurs versions : la tienne, celle d’un groupe, celle du catalogue. La recherche n’en montre qu’une ligne, avec une petite pastille « deux feuilles » à droite quand il y en a plusieurs, et choisit la version selon l’espace :
- **Perso** : ta version, sinon celle que tu suis, sinon l’officielle ;
- **un groupe** : la version du groupe, sinon l’officielle (jamais celle d’un autre groupe) ;
- **Tout** : ta version, sinon celle du seul groupe qui l’a (s’il y en a plusieurs : celle que tu as ouverte en dernier), sinon l’officielle ;
- **Officiel** : l’officielle.

Une liste fait pareil avec l’espace auquel elle appartient.

**Les pastilles à droite d’une ligne** : ▶ rouge, la chanson a une vidéo ; la tonalité (« Am »), sa tonalité de base ; deux feuilles orange, plusieurs versions accessibles (le nombre exact est dans le texte de la pastille) ; « UG » (Ultimate Guitar), une icône crayon ou un lien, la source de la grille.

À gauche, sous le titre, des petites étiquettes préviennent : « grille à compléter » (chanson encore vide), « texte seul » (des paroles, aucun accord), « accords seuls » (des accords ou une grille, aucune parole), « dans les paroles », le nom du groupe ou du catalogue (quand la recherche porte sur Tout), « deux versions à départager », un cadenas pour une chanson verrouillée.

Tu n’as pas besoin de tout voir : Plus › Apparence › **Pastilles de la recherche** (ou le menu ⋯ de la recherche) donne la définition de chacune, avec un interrupteur. Masquer une pastille ne change ni les filtres ni les résultats, et le choix te suit sur tous tes appareils.

## L’étiquette de version
Sous le titre de la chanson, une étiquette dit quelle version tu regardes : « Perso », le nom du groupe, « Officiel », avec « liée à Officiel » (par exemple « Perso · liée à Officiel ») quand tu la suis sans en avoir ta propre version : elle avance avec sa source. Quand la chanson a plusieurs versions, la pastille « deux feuilles » s’y ajoute. Touche l’étiquette pour voir les autres versions (date et type), les **Comparer**, ou en afficher une autre : rien n’est enregistré. Dans une liste, la version choisie reste tant que tu navigues dans la liste.

## Où vont tes modifications
Le bouton de l’éditeur dit où tu enregistres : « Enregistrer dans Chorale ». C’est l’espace de la liste ouverte, sinon celui choisi dans la recherche, sinon Perso (avec **Tout** ou **Officiel**).
- Si la version affichée est d’un autre espace, ta version à toi naît dans cet espace au premier enregistrement (une version modifiée) ; l’autre version ne change pas. S’il en a déjà une, tes changements y sont fusionnés (l’écran de fusion s’ouvre s’ils touchent les mêmes passages).
- La flèche du bouton propose les autres espaces où tu peux écrire, et **Dupliquer en nouvelle chanson…** (une nouvelle chanson avec un autre titre, sans lien).
- **Lecteur** dans le groupe : tes changements vont dans Perso, et l’éditeur te le dit.
- **Chanson verrouillée** par un admin : le bouton reste fermé, la flèche propose Perso.

## Copier, suivre
- **Copier vers…** (menu ⋯ de la chanson, ou **Copier plusieurs chansons…** dans le menu ⋯ de la recherche et celui d’une liste) : choisis d’abord la destination, puis coche les chansons. La copie est une version modifiée à toi dans cet espace, avec sa provenance. Deux versions identiques dans deux espaces n’apportent rien :
  - copiée **depuis Perso**, ta version perso est retirée (elle reste dans l’historique) et suit la copie : listes, favoris et annotations restent. Tu peux en copier des centaines d’un coup : une barre montre l’avancement, et si l’appareil se ferme en route, l’app propose de reprendre au prochain lancement ;
  - copiée **depuis un groupe ou l’officiel** vers un autre groupe, l’original reste en place ;
  - copiée **vers Perso**, la chanson y est suivie, sans copie, et gardée si elle disparaît de son espace.
  Une chanson déjà présente dans la destination est grisée (« déjà dans Chorale »), avec **Voir les différences**.
- **Suivre une chanson** : mets-la en favori, transpose-la ou annote-la. Elle reste liée à sa version (d’un groupe ou officielle), sans copie : elle avance toute seule, apparaît dans Perso et l’étiquette dit « Perso · liée à Officiel ». Pour la modifier, enregistre : ta version naît à ce moment-là. Un groupe, lui, ne suit pas de chanson : une chanson officielle mise dans une de ses listes avance déjà avec le catalogue.
- **Revenir à la version de Chorale** (étiquette de version) : ta version modifiée est retirée (elle reste dans l’historique) et tu suis de nouveau la source. Une confirmation n’est demandée que si ta version modifiée est différente.
- **Provenance** (étiquette de version, ou Infos de la chanson) : source directe et version de départ, dernière copie, contributeurs et source de la grille (Ultimate Guitar, autre site, note), avec **Ouvrir** pour chaque source accessible.

## Listes et chansons disparues
- Une chanson devenue inaccessible (supprimée, groupe quitté…) reste dans la liste, grisée, avec son titre et la raison. Son menu propose **Retirer de la liste**.
- Ajouter à la liste d’un groupe une chanson que le groupe n’a pas : l’app propose de la copier dans le groupe (impossible si tu y es Lecteur).
- Quand la première version d’une chanson que tu suis est supprimée, ton renvoi perso devient une version modifiée perso de la dernière version connue, et l’app te le dit. Dans un groupe, la chanson devient indisponible dans les listes.

## Nouvelle version de la source
Ta version perso d’une chanson de groupe (une version modifiée) ne bouge pas quand le groupe change la sienne. Un point apparaît alors sur l’étiquette, et son menu dit « Nouvelle version de Chorale » :
- **Comparer avec la nouvelle version** montre les différences, dans une page (bouton de retour en haut à gauche, ou \`Échap\`, ou le retour de l’appareil) ;
- **Récupérer des éléments** ouvre l’écran de fusion : chaque changement du groupe depuis la version dont tu es parti est un choix, tes propres changements sont gardés. Rien n’est repris tout seul. Le résultat devient une nouvelle version de ta chanson, et le point disparaît.

## Proposer tes changements au groupe
Depuis ta version perso, menu de l’étiquette › **Proposer à Chorale**. Lecteur dans le groupe, l’éditeur te propose aussi **Proposer au groupe ?** : tes changements partent en proposition, et tu peux les garder aussi dans Perso. Un message est facultatif.

Les Éditeurs et les Admins voient les propositions dans la page du groupe (Plus › Compte et groupes), rubrique **Propositions**, et un rappel dans la recherche. Pour chacune : **Voir les différences**, **Tout accepter**, **Choisir des passages** (passage par passage) ou **Refuser** (avec un message facultatif).

## Le catalogue officiel
Dès que ton compte est accepté, le catalogue officiel arrive sur ton appareil, comme un groupe : pastille **Officiel** du sélecteur, et il marche hors ligne. Tu le lis, sans le modifier : enregistrer une chanson officielle crée ta version dans Perso. Seul l’administrateur de Mélod’Book l’écrit.

**Proposer au catalogue** (menu de l’étiquette de version) :
- depuis ta version perso d’une chanson officielle : une modification, examinée comme une proposition de groupe ;
- depuis une chanson perso que le catalogue n’a pas : une nouvelle chanson. Acceptée, elle entre au catalogue et tu en es le créateur ; ta chanson perso suit alors la version officielle (favori, annotations et listes restent) ;
- depuis une chanson d’un groupe dont tu es admin. Acceptée en entier, l’app te propose de **retirer la version du groupe** : ses listes montrent alors la version officielle. Rien n’est fait sans toi ; la ligne **Retirer la version du groupe** reste aussi dans le menu des versions.

La réponse (acceptée, en partie, refusée avec un message) s’affiche dans la recherche.

Si tu es l’administrateur, ce menu n’a pas « Proposer » : il donne **Publier dans l’officiel**. Une chanson que le catalogue n’a pas y entre telle quelle ; sinon un écran te fait choisir, passage par passage, ce que tu reprends de ta version. Ta version perso, si elle est identique à l’officielle, la suit ensuite ; sinon elle reste telle quelle. Depuis une version de groupe identique, l’app propose de retirer la version du groupe.

## Les réponses et les invitations
Les réponses arrivent dans un bandeau discret en haut de la recherche, même sans synchroniser ta bibliothèque perso : acceptée, acceptée en partie, refusée (avec le message). Acceptée en entier, ta version perso redevient celle du groupe, sauf si tu l’as modifiée depuis. Le bandeau dit aussi quand tu fais partie d’un nouveau groupe. Touche × pour le fermer.

## Ce qu’est devenu Mélod’IMT
Au passage à la 5.0, toutes les chansons et les listes de cet appareil sont devenues perso, y compris celles qui venaient de Mélod’IMT. Une chanson qui avait deux versions garde ta version perso ; celle du groupe est dans son historique (menu ⋯ › Versions).

## Ce qui reste à toi
Favori, transposition, capo, ma voix et annotations perso ne partent jamais dans un groupe.`
  },
  {
    id: 'sauvegardes',
    titre: 'Sauvegardes',
    mots: 'sauvegarde sauvegardes exporter export fichier json importer restaurer examiner comparer récupérer dossier ordinateur automatique stockage persistant protéger',
    corps: `Même avec la synchro, garde un fichier de sauvegarde de temps en temps.

## Exporter
Plus › Sauvegardes › **Exporter** télécharge un fichier daté qui contient toutes tes chansons et toutes tes listes. **Partager la sauvegarde** l’envoie directement (Drive, mail…).

[[Ouvrir Sauvegardes|msec:sauve]]

## Restaurer
**Importer un fichier** ouvre une sauvegarde .json : l’app demande confirmation, puis remplace les chansons qui ont le même identifiant. Sur ordinateur, tu peux aussi déposer le fichier sur la fenêtre.

## Examiner
**Examiner des sauvegardes** compare un ou plusieurs fichiers avec l’app : ce qui manque, ce qui est plus récent, ce qui a changé. **Voir les différences** montre le détail chanson par chanson. Récupère ce qui manque, une chanson précise, ou tout.

## Dossier sur ordinateur
Sur ordinateur (Chrome, Edge), choisis un dossier de sauvegardes : **Sauvegarder maintenant**, et une sauvegarde automatique facultative (un fichier par jour, écrit quand tu quittes l’app ou toutes les 10 minutes). Un dossier synchronisé (Google Drive, OneDrive…) les met à l’abri.

## Espace utilisé
Plus › Sauvegardes › **Espace utilisé** détaille ce que l’app garde sur cet appareil, avec une action par ligne :
- **Chansons et listes** : taille de ta bibliothèque. Si tu es connecté, **Passer en ligne seulement** retire les chansons de cet appareil (elles restent en ligne).
- **Anciennes versions** : **Ne garder que les 5 dernières par chanson** ou **Tout vider**. Les versions en ligne restent.
- **Chansons supprimées gardées pour la synchro** : **Nettoyer** oublie les suppressions déjà envoyées et vues en ligne.
- **Fichiers de l’app (cache)** : nécessaires pour ouvrir l’app, aucune action.

Les tailles sont des estimations. Chaque action demande confirmation et dit ce qui est perdu et ce qui reste ailleurs.

## Stockage persistant
**Protéger mes données** demande au navigateur de ne jamais vider l’espace de l’app, même s’il manque de place.`
  },
  {
    id: 'apparence',
    titre: 'Polices et couleurs',
    mots: 'pastilles vignettes masquer afficher interrupteur police polices lecture accords éditeur lexend atkinson literata jetbrains fira couleur couleurs surlignage parties types nuancier apparence thème clair sombre pdf lisibilité dyslexie',
    corps: `Plus › Apparence regroupe le thème et la taille du texte, puis ouvre trois sous-pages : **Polices**, **Couleurs** et **Pastilles de la recherche**. Le bouton de retour de chacune ramène à Apparence.

[[Ouvrir Apparence|msec:appar]]

## Polices
La sous-page **Polices** (Apparence › Polices) propose :
- **Police de lecture** : les paroles, en lecture, en mode scène et dans le PDF.
- **Police des accords** : les accords au-dessus des paroles et dans les grilles, aussi dans le PDF.
- **Police de l’éditeur** : chasse fixe seulement, car l’éditeur aligne les accords sur les caractères.

Chaque choix est écrit dans sa propre police, et l’aperçu montre une ligne de paroles avec ses accords. « Système » garde la police actuelle. Ces choix restent sur l’appareil : un téléphone et un ordinateur n’ont pas les mêmes besoins.

Les polices sont dans l’app et marchent hors ligne. Le PDF les charge au moment de l’export : la toute première fois, il faut du réseau (sinon le PDF garde ses polices habituelles).

## Couleurs
La sous-page **Couleurs** (Apparence › Couleurs) propose :
- **Couleur de surlignage** : la pastille « D » est la couleur par défaut (jaune) ; orange, vert, bleu, rose ou violet, avec une version claire et une version sombre. Chaque nuancier tient sur une ligne qui défile sur le côté ; la couleur choisie passe en premier.
- **Couleur des parties** : pour chaque type (intro, couplet, pré-refrain, refrain, pont, solo, outro), une couleur d’un nuancier, ou la pastille « D » (par défaut, la couleur d’origine du type). Elle sert en lecture, dans le plan, l’éditeur, le mode scène et le PDF.

Une fois connecté, tes couleurs te suivent sur tous tes appareils.

## Pastilles de la recherche
La page **Pastilles de la recherche** (la dernière ligne d’Apparence) montre chaque pastille de la recherche telle qu’elle apparaît, sa définition en une phrase et un interrupteur pour l’afficher ou la masquer. Tout est affiché au départ. Le bouton de retour ramène à Apparence. Les pastilles sont décrites dans [Groupes et catalogue](#aide/groupe).

> Le nuancier est limité pour que les couleurs restent lisibles en clair comme en sombre.`
  },
  {
    id: 'grand-ecran',
    titre: 'Grand écran',
    mots: 'ordinateur tablette pc grand écran volet plan outils vertical horizontal colonnes raccourcis clavier touches souris clic droit affichage barre de recherche en bas pouce',
    corps: `## Le volet Plan et outils
Sur ordinateur, et sur tablette en paysage, un volet sur le côté montre le plan en haut et les outils en bas, en lecture comme dans l’éditeur. Le bouton ⇄ le passe de l’autre côté ; › le masque, et un petit bouton au bord de l’écran le rouvre. Tire son bord intérieur pour l’élargir (de 220 à 480 px ; double-clic : retour à 260 px ; \`Alt+←\` et \`Alt+→\` changent la largeur de 20 px) : la largeur est retenue pour chaque affichage.

Plus › Disposition › **Outils sur tablette** : Auto (volet en paysage, barre du plan en bas en portrait), Volet, ou Barre en bas.

## Vertical ou horizontal
- **Vertical** : la chanson est un bloc, à gauche, au milieu ou à droite.
- **Horizontal** : des colonnes de la hauteur de l’écran, qu’on fait défiler vers la droite. Un geste court du doigt, un cran de molette ou un geste sur le pavé tactile passe à la colonne suivante ou précédente ; un geste long ou rapide en saute plusieurs, puis une colonne se cale sur le bord gauche.
- **Replier l’en-tête** : en horizontal, la flèche à droite du titre replie tout ce qui précède la première partie (artiste, étiquettes, bandeaux). L’état est retenu sur l’appareil.

Les deux marchent aussi dans l’éditeur (modes Accords et Paroles). Sur téléphone, c’est toujours vertical.

## Type d’affichage
Plus › Disposition › **Type d’affichage** : Auto, ou impose Téléphone, Tablette ou Ordinateur sur n’importe quel écran.

## Barre de recherche en bas (téléphone)
Plus › Disposition › **Barre de recherche** : En haut (par défaut) ou En bas. En bas, le champ, le bouton **Filtres** et les filtres actifs restent juste au-dessus des onglets, à portée du pouce, et montent avec le clavier quand tu tapes ; les résultats s’affichent au-dessus, en commençant en haut de l’écran. Les sous-onglets **Chansons | Artistes** se placent juste au-dessus du champ. Le réglage vaut pour toutes les recherches : l’onglet Recherche, **Mes listes**, ce guide, la fenêtre **Envoyer à** (sous-onglets Chansons | Listes compris), les listes de chansons à cocher, la page **Ajouter des chansons** d’une liste et la fenêtre **Ajouter à une liste**. Il reste en place d’une séance à l’autre et n’apparaît que sur téléphone.

[[Réglages de disposition|msec:dispo]]

## Raccourcis clavier
| Touche | Effet |
| \`/\` | Aller à la recherche |
| \`Échap\` | Fermer une fenêtre, une page de comparaison ou de fusion, les outils ou le mode scène |
| \`\\\` | Masquer ou rouvrir le volet (AltGr+8 en AZERTY) |
| \`C\` | Vertical ou horizontal |
| \`←\` \`→\` | Colonne précédente ou suivante, en horizontal |
| Page précédente, Page suivante | Colonne précédente ou suivante, en horizontal |
| \`Ctrl+S\` | Enregistrer, dans l’éditeur |
| \`Ctrl+Z\` | Annuler, dans l’éditeur |
| \`Ctrl+Y\` ou \`Ctrl+Maj+Z\` | Rétablir, dans l’éditeur |
| \`Entrée\` | Placer l’accord tapé, dans le choix d’accord |
| \`Alt+←\` \`Alt+→\` | Décaler l’accord d’une lettre |
| \`J\` \`K\` | Changement suivant ou précédent, dans le comparateur |
| \`↑\` \`↓\` | Chanson suivante ou précédente, dans la liste du comparateur |
| \`→\` \`↓\` \`Espace\` \`Entrée\` | Avancer, en mode scène |
| \`←\` \`↑\` | Reculer, en mode scène |
| Flèches | Déplacer la vidéo par sa barre de titre (\`Maj\` : plus vite) |

## À la souris
- Clic droit sur une chanson, dans une liste ou sur sa page : menu rapide.
- Dépose un fichier .txt, .cho ou une sauvegarde .json sur la fenêtre pour l’importer.`
  },
  {
    id: 'depannage',
    titre: 'Dépannage',
    mots: 'dépannage problème bug aide mise à jour se met pas à jour version chanson disparue perdue supprimée retrouver fusion conflit stockage plein espace indisponible navigation privée visite',
    corps: `## L’app ne se met pas à jour
1. Plus › À propos › **Recharger l’app**.
2. Sinon, ferme complètement l’app et rouvre-la deux fois : la nouvelle version s’installe à la première ouverture et s’affiche à la seconde.

Le numéro de version est écrit en bas de la page Plus.

## Une chanson a disparu
- Vérifie les filtres de la recherche (bouton **Filtres** : Favoris, Grille à compléter, groupe…) : retire ceux qui sont actifs.
- Plus › Bibliothèque › **Historique** liste les chansons ouvertes récemment.
- Modifiée par erreur : menu ⋯ › **Versions** pour revenir à une version précédente.
- Supprimée : Plus › Sauvegardes › **Examiner des sauvegardes** avec ton dernier fichier, puis récupère-la.

## Conflit de fusion
Quand une chanson a été modifiée ici et sur un autre appareil (ou par le groupe), aux mêmes lignes, un bandeau en haut de la chanson propose **Fusionner**. Les changements qui ne se touchent pas sont déjà fusionnés : pour chaque passage restant, choisis un côté, ou les deux. **Plus tard** garde la question pour plus tard.

## Stockage plein
- Plus › Sauvegardes affiche la place utilisée par l’app.
- **Protéger mes données** empêche le navigateur de vider l’app.
- Exporte une sauvegarde, puis libère de la place sur l’appareil.

## Rien ne s’enregistre
Si la recherche affiche « Stockage indisponible », le navigateur bloque le stockage (en navigation privée, par exemple). Ouvre l’app normalement, ou installe-la.

## Revoir la visite guidée
[[Faire le tour de l’app|tour]]`
  },
  {
    id: 'administration',
    titre: 'Administration',
    adm: true, // super admin seulement (aideList)
    mots: 'administration mode administration administrateur super admin utilisateurs demandes accès accepter refuser retirer catalogue officiel propositions publier restaurer historique contributeurs provenance groupes secours propriétaire supprimer journal quitter hors ligne chansons d’un utilisateur pastilles création modifiée dupliquée liée filtres écarts source tonalité au catalogue proposée listes actualiser trier',
    corps: `Réservé à l’administrateur de Mélod’Book. Le mode administration change toute l’app : la barre d’onglets montre **Utilisateurs**, **Catalogue**, **Groupes** et **Journal** à la place de Recherche, Listes, Chanson et Plus.

## Entrer et sortir
Le 5e onglet de la barre, tout à droite, s’appelle **Admin** en mode normal : touche-le pour entrer. En mode administration, le même onglet s’appelle **Normal** et ramène à Plus. Un bandeau violet en haut de chaque onglet rappelle le mode. Le retour de l’appareil depuis un onglet fait de même. Au prochain démarrage, l’app repart toujours en mode normal.

## Utilisateurs
Les demandes d’accès en tête (**Accepter**, **Refuser**), puis les comptes acceptés et refusés. La pastille « Demandes » passe sur cet onglet tant que le mode est ouvert.

Toucher un compte ouvre sa page : nom, adresse, état du compte et de sa sauvegarde en ligne (le reste sous **Détails du compte**), puis ses chansons dans l’interface de la recherche : même champ, même panneau Filtres, barre en haut ou en bas. **‹ Utilisateurs** dans le bandeau ramène à la liste. Tout est en lecture seule et rien n’est gardé sur l’appareil ; le bouton **Actualiser** relit ce qui a changé, Quitter le mode oublie tout.

- **Chansons (N)** : celles qui ont un contenu propre (créations, versions modifiées, dupliquées). Les chansons seulement liées n’apportent rien de plus que la version suivie : elles sont juste comptées en bas de liste, comme les supprimées. Menu ⋯ : trier par **Modifiées récemment** (par défaut), **Titre** ou **Artiste**.
- Sous chaque titre, une pastille d’origine en toutes lettres : **Création**, **Modifiée · Officiel**, **Modifiée · Chorale** (le groupe), **Dupliquée** ; puis jusqu’à trois petites pastilles comparées à la source actuelle : tonalité « Ré → Mi », texte « 4 passages », vidéo changée, infos changées (titre, tempo…), source plus récente (point), source supprimée, **Au catalogue**, **Proposée**.
- **Filtres** : en plus des pastilles habituelles, Origine, Écarts avec la source, Catalogue et Ses réglages (favoris, transposées, annotations), chacune avec son nombre. Exemple : « Créations · sans Au catalogue » montre ce qu’il a fait et qu’on pourrait publier. Ces filtres sont gardés jusqu’à la fin de la session.
- **Listes (N)** : toucher une liste montre ses chansons dans l’ordre ; une chanson liée y reste, avec « liée à Officiel », et s’ouvre dans la version suivie.
- Un compte sans sauvegarde en ligne n’a rien à lire : ses chansons ne sont que sur son appareil. Un compte en attente montre seulement **Accepter** / **Refuser** ; un compte refusé ou retiré garde **Accepter**, et ses chansons sauvegardées en ligne avant le retrait restent visibles.

Toucher une chanson l’ouvre dans la vue Chanson habituelle, **en lecture seule** : affichage, transposition et capo, taille du texte, vues, plan, défilement, métronome, vidéo, mode scène, analyse, apprentissage et PDF marchent comme d’habitude, mais rien n’est enregistré (ni chez lui, ni chez toi : la transposition ou la taille changées sont oubliées en sortant). **‹ Chansons d’Edith** dans le bandeau ramène à sa page, au même endroit.

- Pas de modification : ni éditeur, ni Infos (le titre n’est pas un bouton), ni annotation, favori, listes, envoi, copie, duplication, suppression, proposition ou verrou. La chanson n’entre pas dans tes onglets ni dans tes chansons récentes.
- L’étiquette sous le titre dit ce que c’est : « Perso d’Edith · version modifiée d’Officiel », « création », « dupliquée », ou le nom du groupe. Son menu donne **Publier au catalogue**, **Comparer avec la source** (ou **avec le catalogue**) : une page, avec **‹ Sa chanson** dans le bandeau, qui met sa version face à la source d’aujourd’hui ou, d’un bouton, face à la version dont elle est partie (grisé si elle n’est plus gardée), et **Publier des passages au catalogue** en bas, **Ouvrir au catalogue**, **Versions en ligne** (ses 20 dernières versions : chacune s’ouvre en lecture seule ou se compare à la version actuelle) et **Provenance** (sa source, à ouvrir en lecture seule, ses listes qui la contiennent, et les Détails techniques).
- Elle s’ouvre telle qu’il l’a enregistrée. Sa ligne de réglages dit s’il l’a en favori, s’il la joue transposée (« la joue en Mi (+2) » : toucher **+2** applique sa transposition) et combien il a d’annotations ; ses annotations restent affichées.
- **Publier au catalogue** est aussi dans les outils : la chanson entière si elle n’y est pas encore, sinon les passages choisis. C’est la seule écriture possible depuis cette vue ; sa version n’est jamais modifiée.

## Catalogue
La recherche habituelle (mêmes filtres, barre en haut ou en bas selon ton réglage), limitée au catalogue officiel. **Propositions** liste celles des autres comptes, avec leur nombre.

Toucher une chanson l’ouvre par-dessus l’onglet, comme d’habitude : l’éditeur enregistre directement dans le catalogue, et le menu de l’étiquette « Officiel » donne les versions, la provenance et les contributeurs. Menu ⋯ › **Versions** : l’historique en ligne et la restauration, écrite dans le Journal. **‹ Catalogue** dans le bandeau ramène à la liste.

## Groupes
Tous les groupes. Toucher **Ouvrir** donne la même page qu’un compte : les chansons du groupe avec leurs pastilles (**Création du groupe**, **Modifiée · Officiel**…) et les mêmes filtres, ses listes, et le repli **Membres et secours**. En secours seulement : changer le propriétaire ou supprimer un groupe. Une chanson du groupe s’ouvre de la même façon, en lecture seule, avec **Publier au catalogue** (bandeau « ‹ Chansons de Chorale »).

## Journal
Les opérations sensibles, des plus récentes aux plus anciennes.

## Hors ligne
Le Catalogue marche : il est sur l’appareil. Utilisateurs, Groupes et Journal affichent « Disponible en ligne seulement ».`
  }
];

/* ---------- illustrations (SVG, elles suivent le thème clair ou sombre) ---------- */
const AIDE_SVG = {
  install: `<svg viewBox="0 0 390 150" role="img" aria-label="Installer sur Android, iPhone et ordinateur">
<g transform="translate(12 6)"><rect class="f1 st" x="22" y="0" width="76" height="118" rx="10"/><rect class="f2" x="30" y="10" width="60" height="9" rx="3"/><circle class="fc" cx="84" cy="14.5" r="1.6"/><circle class="fc" cx="84" cy="10.5" r="1.6"/><circle class="fc" cx="84" cy="18.5" r="1.6"/><rect class="fa" x="34" y="26" width="54" height="16" rx="4"/><text class="tx ts" x="61" y="37" text-anchor="middle">Installer</text><rect class="f2" x="30" y="50" width="60" height="5" rx="2"/><rect class="f2" x="30" y="60" width="46" height="5" rx="2"/><text class="tx" x="60" y="138" text-anchor="middle">Android · Chrome</text></g>
<g transform="translate(135 6)"><rect class="f1 st" x="22" y="0" width="76" height="118" rx="12"/><rect class="f2" x="30" y="16" width="60" height="5" rx="2"/><rect class="f2" x="30" y="26" width="46" height="5" rx="2"/><rect class="fa" x="30" y="70" width="60" height="16" rx="4"/><text class="tx ts" x="60" y="81" text-anchor="middle">Sur l’écran</text><rect class="f2" x="30" y="96" width="60" height="14" rx="4"/><path class="sc" d="M54 107h12v-6M54 107v-6M60 98v8M57 100l3-3 3 3"/><text class="tx" x="60" y="138" text-anchor="middle">iPhone · Safari</text></g>
<g transform="translate(258 6)"><rect class="f1 st" x="0" y="8" width="120" height="84" rx="6"/><rect class="f2" x="8" y="16" width="104" height="12" rx="6"/><path class="sc" d="M94 19h10v7H94zM99 20.5v4M97 23l2 2 2-2"/><rect class="f2" x="10" y="38" width="70" height="5" rx="2"/><rect class="f2" x="10" y="48" width="56" height="5" rx="2"/><path class="st" d="M50 92v12M34 106h52"/><text class="tx" x="60" y="138" text-anchor="middle">Ordinateur · Chrome, Edge</text></g>
</svg>`,
  ecran: `<svg viewBox="0 0 390 170" role="img" aria-label="Téléphone : plan en bas. Ordinateur : volet Plan et outils">
<g transform="translate(14 4)"><rect class="f1 st" x="0" y="0" width="92" height="150" rx="12"/><rect class="tch" x="10" y="12" width="44" height="7" rx="2"/><text class="tc" x="10" y="34">Am</text><text class="tc" x="50" y="34">F</text><rect class="f2" x="10" y="38" width="70" height="5" rx="2"/><text class="tc" x="10" y="56">C</text><text class="tc" x="44" y="56">G</text><rect class="f2" x="10" y="60" width="62" height="5" rx="2"/><rect class="f2" x="10" y="76" width="70" height="5" rx="2"/><rect class="fa" x="6" y="112" width="20" height="13" rx="6"/><rect class="f2" x="30" y="112" width="20" height="13" rx="6"/><rect class="f2" x="54" y="112" width="20" height="13" rx="6"/><rect class="f2" x="0" y="130" width="92" height="20" rx="0"/><text class="tx" x="46" y="166" text-anchor="middle">Téléphone</text></g>
<g transform="translate(124 4)"><rect class="f1 st" x="0" y="0" width="252" height="150" rx="8"/><rect class="f2" x="0" y="0" width="38" height="150" rx="0"/><rect class="tch" x="60" y="14" width="70" height="8" rx="2"/><text class="tc" x="60" y="40">Am</text><text class="tc" x="110" y="40">F</text><rect class="f2" x="60" y="44" width="100" height="5" rx="2"/><text class="tc" x="60" y="62">C</text><text class="tc" x="100" y="62">G</text><rect class="f2" x="60" y="66" width="90" height="5" rx="2"/><rect class="f2" x="60" y="82" width="100" height="5" rx="2"/><rect class="f2" x="180" y="0" width="72" height="150" rx="0"/><text class="tx ts" x="188" y="16">Plan</text><rect class="fa" x="188" y="24" width="56" height="12" rx="4"/><rect class="f1" x="188" y="40" width="56" height="12" rx="4"/><rect class="f1" x="188" y="56" width="56" height="12" rx="4"/><text class="tx ts" x="188" y="96">Outils</text><rect class="f1" x="188" y="104" width="56" height="12" rx="4"/><rect class="f1" x="188" y="122" width="56" height="12" rx="4"/><text class="tx" x="126" y="166" text-anchor="middle">Ordinateur : volet Plan et outils</text></g>
</svg>`,
  accord: `<svg viewBox="0 0 330 96" role="img" aria-label="Un accord posé sur une syllabe">
<text class="tc tl" x="20" y="30">Am</text><text class="tc tl" x="155" y="30">F</text>
<text class="tx tl" x="20" y="56">Le matin se lè<tspan class="hl">v</tspan>e sur le quai</text>
<path class="sa" d="M160 62v14M154 70l6 7 6-7"/><text class="tx" x="176" y="86">touche la lettre où tombe l’accord</text>
</svg>`,
  reprise: `<svg viewBox="0 0 330 112" role="img" aria-label="Signes de reprise et bandeau Reprendre">
<rect class="f2" x="14" y="10" width="5" height="40"/><rect class="fi" x="23" y="10" width="1.6" height="40"/><circle class="fi" cx="30" cy="24" r="2.6"/><circle class="fi" cx="30" cy="36" r="2.6"/>
<rect class="f2" x="42" y="16" width="200" height="6" rx="2"/><rect class="f2" x="42" y="32" width="170" height="6" rx="2"/>
<circle class="fi" cx="252" cy="24" r="2.6"/><circle class="fi" cx="252" cy="36" r="2.6"/><rect class="fi" x="258" y="10" width="1.6" height="40"/><rect class="f2" x="263" y="10" width="5" height="40"/><text class="tc" x="276" y="35">×3</text>
<rect class="fa" x="14" y="66" width="250" height="30" rx="15"/><path class="sk" d="M34 76a7 7 0 1 0 6 3M40 73v6h-6"/><text class="tk" x="52" y="86">2/3 · Reprendre Refrain</text>
</svg>`,
  groupe: `<svg viewBox="0 0 330 128" role="img" aria-label="Chansons perso, communes et du groupe">
<circle class="cm" cx="120" cy="62" r="54"/><circle class="cg" cx="210" cy="62" r="54"/>
<text class="tx ts" x="92" y="58" text-anchor="middle">Perso</text><text class="tx ts" x="92" y="72" text-anchor="middle">seulement</text>
<text class="tx ts" x="165" y="66" text-anchor="middle">Commune</text>
<text class="tx ts" x="238" y="58" text-anchor="middle">Groupe</text><text class="tx ts" x="238" y="72" text-anchor="middle">seulement</text>
<text class="tx tm" x="120" y="126" text-anchor="middle">Moi</text><text class="tx tm" x="210" y="126" text-anchor="middle">Mélod’IMT</text>
</svg>`
};

/* ---------- rendu du mini-format ---------- */
/* actions autorisées dans les boutons [[Libellé|action]] */
const AIDE_ACTS = {
  tour: () => tourStart(),
  goimp: () => A.goimp(),
  isample: () => A.isample(),
  gocreate: () => A.gocreate()
};
const aideActOk = x => !!AIDE_ACTS[x] || (/^msec:/.test(x) && MORE_SECS.some(m => 'msec:' + m[0] === x));
function aideInline(t) {
  const re = /\*\*(.+?)\*\*|\[\[([^|\]]+)\|([\w:-]+)\]\]|\[([^\]]+)\]\(#aide\/([\w-]+)\)|`([^`]+)`/g;
  let out = '',
    i = 0,
    m;
  while ((m = re.exec(t))) {
    out += esc(t.slice(i, m.index));
    if (m[1] != null) out += '<b>' + esc(m[1]) + '</b>';
    else if (m[2] != null)
      out += aideActOk(m[3])
        ? `<button class="btn aidact" data-a="aideact" data-x="${esc(m[3])}">${m[3] === 'tour' ? ic('play', 1) : ic('right')}${esc(m[2])}</button>`
        : esc(m[2]);
    else if (m[4] != null)
      out += `<a href="#aide/${esc(m[5])}" data-a="aidego" data-p="${esc(m[5])}">${esc(m[4])}</a>`;
    else out += '<kbd>' + esc(m[6]) + '</kbd>';
    i = re.lastIndex;
  }
  return out + esc(t.slice(i));
}
function aideHTML(corps) {
  let h = '',
    para = [],
    list = null,
    tbl = null;
  const flush = () => {
    if (para.length) h += '<p>' + aideInline(para.join(' ')) + '</p>';
    para = [];
    if (list) h += `</${list}>`;
    list = null;
    if (tbl)
      h += `<div class="aidtbl"><table>${tbl
        .map(
          (r, i) =>
            `<tr>${r.map(c => (i ? `<td>${aideInline(c)}</td>` : `<th>${aideInline(c)}</th>`)).join('')}</tr>`
        )
        .join('')}</table></div>`;
    tbl = null;
  };
  for (const raw of String(corps).split('\n')) {
    const l = raw.trim();
    let m;
    if (!l) flush();
    else if ((m = l.match(/^##\s+(.*)$/))) {
      flush();
      h += `<h3>${aideInline(m[1])}</h3>`;
    } else if ((m = l.match(/^!!([\w-]+)$/))) {
      flush();
      if (AIDE_SVG[m[1]]) h += `<figure class="aidfig">${AIDE_SVG[m[1]]}</figure>`;
    } else if (l[0] === '|') {
      if (!tbl) {
        flush();
        tbl = [];
      }
      tbl.push(
        l
          .replace(/^\||\|$/g, '')
          .split(/(?<!\\)\|/)
          .map(c => c.trim())
      );
    } else if ((m = l.match(/^(-|\d+\.)\s+(.*)$/))) {
      const k = m[1] === '-' ? 'ul' : 'ol';
      if (para.length || tbl || (list && list !== k)) flush();
      if (!list) {
        h += `<${k}>`;
        list = k;
      }
      h += `<li>${aideInline(m[2])}</li>`;
    } else if ((m = l.match(/^>\s*(.*)$/))) {
      flush();
      h += `<p class="aidtip">${aideInline(m[1])}</p>`;
    } else {
      if (list || tbl) flush();
      para.push(l);
    }
  }
  flush();
  return h;
}
/* texte brut d'une page, ligne par ligne (recherche, extraits) */
const aidePlain = corps =>
  String(corps)
    .split('\n')
    .map(l =>
      l
        .trim()
        .replace(/^!!.*$/, '')
        .replace(/^(##|-|\d+\.|>)\s+/, '')
        .replace(/\[\[([^|\]]+)\|[^\]]+\]\]/g, '$1')
        .replace(/\[([^\]]+)\]\(#aide\/[\w-]+\)/g, '$1')
        .replace(/\*\*|`/g, '')
        .replace(/\s*\|\s*/g, ' ')
        .trim()
    )
    .filter(Boolean);
const aidePage = id => AIDE.find(p => p.id === id);
/* chapitres listés : « Administration » seulement pour le super admin (specs 5.5, § 2) */
const aideList = () => AIDE.filter(p => !p.adm || (typeof isSuperUser === 'function' && isSuperUser()));

/* ---------- recherche dans le guide (titres, mots-clés, texte) ---------- */
const AIX = new Map();
/* champs de recherche déjà réduits à leurs mots : t = titre, a = mots (artiste), l = corps */
function aideIx(p) {
  let x = AIX.get(p.id);
  if (!x) {
    const lines = aidePlain(p.corps);
    x = { lines, t: srWords(p.titre), a: srWords(p.mots), l: srWords(lines.join(' ')) };
    AIX.set(p.id, x);
  }
  return x;
}
/* recherche dans le guide : mêmes règles et mêmes paliers que la recherche de chansons (searchRank).
   Titre = Titre, mots = Artiste, corps = Paroles. Renvoie null si la recherche est vide. */
function aideFind(q) {
  if (!srParse(q).w.length) return null;
  const out = [];
  for (const p of aideList()) {
    const x = aideIx(p),
      k = rankFields(q, x.t, x.a, x.l);
    if (!k.r) continue;
    /* à palier égal, la page dont le titre contient la recherche passe devant (« voix » : Multi-voix) */
    const tt = x.t.includes(srParse(q).ph) ? 0 : 1;
    out.push({ p, r: k.r, sub: k.sub, tt, snip: srExcerptLines(q, x.lines) || esc(x.lines[0] || '') });
  }
  return out.sort((a, b) => a.r - b.r || a.sub - b.sub || a.tt - b.tt || AIDE.indexOf(a.p) - AIDE.indexOf(b.p));
}

/* ---------- page d'un chapitre (sous-page de Plus, ou fenêtre d'aide en contexte) ---------- */
function aideArticleHTML(p) {
  const L = aideList(),
    nx = L[L.indexOf(p) + 1];
  return `<article class="aid">${aideHTML(p.corps)}</article>
  <div class="aidfoot">${nx ? `<button class="btn acc" data-a="aidego" data-p="${esc(nx.id)}">Page suivante : ${esc(nx.titre)}${ic('right')}</button>` : `<button class="btn" data-a="aidego" data-p="">${ic('book')}Tous les chapitres</button>`}<button class="btn" data-a="aidelink" data-p="${esc(p.id)}">${ic('link')}Lien vers cette page</button></div>`;
}
const aideSub = p => {
  const l = aidePlain(p.corps)[0] || '';
  return l.length > 96 ? l.slice(0, 95).replace(/\s+\S*$/, '') + '…' : l;
};
function aideListHTML() {
  return `<ol class="aidlist">${aideList().filter(p => !p.parent).map(
    (p, i) =>
      `<li><button class="prow" data-a="aidego" data-p="${esc(p.id)}"><span class="aidn">${i + 1}</span><span class="pt"><b>${esc(p.titre)}</b><small>${esc(aideSub(p))}</small></span>${ic('right')}</button></li>`
  ).join('')}</ol>`;
}
function aideResHTML(q) {
  const r = aideFind(q);
  if (!r) return aideListHTML();
  if (!r.length)
    return `<p class="sm aidnone">Rien ne correspond à « ${esc(q.trim())} ». Essaie un autre mot, ou parcours les chapitres.</p>${aideListHTML()}`;
  return `<p class="sm" style="margin:12px 0 4px">${plural(r.length, 'page')}</p><ul class="aidlist">${r
    .map(
      x =>
        `<li><button class="prow" data-a="aidego" data-p="${esc(x.p.id)}"><span class="pt"><b>${esc(x.p.titre)}</b><small>${x.snip}</small></span>${ic('right')}</button></li>`
    )
    .join('')}</ul>`;
}
S.aide = { p: null, q: '' };
/* sous-page Plus › Aide et guide : la liste des chapitres avec la recherche, ou un chapitre */
function rAide() {
  const v = $('#v-mset'),
    p = S.aide.p && aidePage(S.aide.p);
  if (p) {
    v.innerHTML = `<button class="btn back" data-a="aidelist">${ic('back')}Aide et guide</button><h1 class="aidh">${esc(p.titre)}</h1>${aideArticleHTML(p)}`;
    return;
  }
  v.innerHTML = `<button class="btn back" data-a="goback">${ic('back')}Plus</button><h1>Aide et guide</h1>
  <div class="sbq" style="margin-top:14px"><div class="srch">${ic('search')}<input type="search" id="aidq" placeholder="Chercher dans le guide" autocomplete="off" aria-label="Chercher dans le guide" value="${esc(S.aide.q)}"></div></div>
  <div class="card2 aidtour"><span>${ic('help')}</span><span class="pt"><b>Faire le tour de l’app</b><small>Huit étapes, une minute, rien n’est enregistré.</small></span><button class="btn acc" data-a="tourgo">${ic('play', 1)}Commencer</button></div>
  <div id="aidres">${aideResHTML(S.aide.q)}</div>`;
  $('#aidq').addEventListener('input', e => {
    S.aide.q = e.target.value;
    $('#aidres').innerHTML = aideResHTML(S.aide.q);
  });
  sbMeasure();
}
/* ouvre un chapitre (id vide : la liste) : dans la fenêtre d'aide si elle est ouverte, sinon dans la
   sous-page Plus › Aide et guide. Chaque page a son entrée d'historique : le retour revient à la précédente. */
function aideGo(id) {
  const p = (id && aidePage(id)) || null;
  if (aideOn()) {
    if (p) return aideShow(p.id);
    aideClose();
  }
  if (S.view !== 'mset' || S.moreSec !== 'aide') {
    // arrivée dans le guide depuis une autre vue ou une autre sous-page de Plus : la liste a toujours sa propre
    // entrée d'historique, un chapitre ouvert d'emblée a la sienne par-dessus, pour que « Aide et guide »
    // (retour) ramène à la liste dès le premier appui
    const dejaMset = S.view === 'mset';
    S.moreSec = 'aide';
    S.aide = { p: null, q: '' };
    show('mset');
    if (dejaMset) history.pushState({ v: 'mset', sec: 'aide' }, ''); // show() ne pousse rien si la vue ne change pas
    else history.replaceState({ v: 'mset', sec: 'aide' }, '');
    if (!p) return;
    history.pushState({ v: 'mset', sec: 'aide', aide: p.id }, '');
    S.aide.p = p.id;
    rAide();
    window.scrollTo(0, 0);
    return;
  }
  if (!p && !S.aide.p) return;
  if (S.aide.p) {
    // déjà sur un chapitre : un chapitre n'occupe jamais qu'une entrée d'historique au-dessus de la liste, pour que
    // « Aide et guide » (et le retour du navigateur) ramène toujours à la liste, quel que soit le chemin suivi
    if (!p) return history.back();
    history.replaceState({ v: 'mset', sec: 'aide', aide: p.id }, '');
  } else history.pushState({ v: 'mset', sec: 'aide', aide: p && p.id }, '');
  S.aide.p = p && p.id;
  rAide();
  window.scrollTo(0, 0);
}

/* ---------- fenêtre d'aide en contexte (boutons « ? ») ----------
   Une couche à part (#hlp), au-dessus des fenêtres de l'app : elle ne ferme ni l'éditeur, ni une fenêtre
   ouverte, ni le mode scène. Échap, ✕ ou un toucher à côté la ferment. */
const aideBtn = (id, label) =>
  `<button class="ib hlpb" data-a="aide" data-p="${esc(id)}" title="Aide" aria-label="Aide${label ? ' : ' + esc(label) : ''}">${ic('help')}</button>`;
document.body.insertAdjacentHTML('beforeend', '<div id="hlp" hidden></div>');
const aideOn = () => !$('#hlp').hidden;
let aideFocus = null;
function aideShow(id) {
  const p = aidePage(id) || AIDE[0],
    h = $('#hlp');
  if (h.hidden) aideFocus = document.activeElement;
  h.innerHTML = `<div class="hlpc" role="dialog" aria-modal="true" aria-label="Aide : ${esc(p.titre)}"><div class="hlph"><span class="hlpi">${ic('help')}</span><div class="hlpt"><p class="sm">Aide</p><h2>${esc(p.titre)}</h2></div><button class="ib" data-a="aidex" aria-label="Fermer l’aide">${ic('x')}</button></div><div class="hlpb2">${aideArticleHTML(p)}<button class="btn w aidall" data-a="aidall">${ic('book')}Tout le guide</button></div></div>`;
  h.hidden = false;
  const b = $('.hlpb2', h);
  if (b) b.scrollTop = 0;
  const x = $('[data-a=aidex]', h);
  if (x) x.focus({ preventScroll: true });
}
function aideClose() {
  const h = $('#hlp');
  if (h.hidden) return;
  h.hidden = true;
  h.innerHTML = '';
  if (aideFocus && aideFocus.focus && document.contains(aideFocus)) aideFocus.focus({ preventScroll: true });
  aideFocus = null;
}

/* ---------- lien direct : #aide/<id> ---------- */
function aideFromHash() {
  const m = /^#aide(?:\/([\w-]*))?$/.exec(location.hash);
  if (!m) return false;
  history.replaceState(history.state || { v: S.view || 'search' }, '', location.pathname + location.search);
  aideGo(m[1] || '');
  return true;
}
addEventListener('hashchange', aideFromHash);

Object.assign(A, {
  aide: (b, e) => {
    if (e) e.preventDefault();
    aideShow(b.dataset.p);
  },
  aidego: (b, e) => {
    if (e) e.preventDefault();
    aideGo(b.dataset.p);
  },
  aidex: () => aideClose(),
  /* « ‹ Aide et guide » d'un chapitre : la liste s'affiche tout de suite, sans attendre l'historique ; l'entrée
     du chapitre est ensuite retirée (elle est toujours posée sur celle de la liste, voir aideGo) */
  aidelist: () => {
    const onPage = history.state && history.state.v === 'mset' && history.state.aide;
    S.moreSec = 'aide';
    S.aide.p = null;
    if (S.view === 'mset') {
      rAide();
      window.scrollTo(0, 0);
    } else show('mset');
    if (onPage) history.back();
    else history.replaceState({ v: 'mset', sec: 'aide' }, '');
  },
  aidall: () => {
    aideClose();
    aideGo('');
  },
  aideact: (b, e) => {
    if (e) e.preventDefault();
    const x = b.dataset.x;
    if (!aideActOk(x)) return;
    aideClose();
    if (AIDE_ACTS[x]) return AIDE_ACTS[x]();
    const k = x.slice(5);
    if (S.view === 'mset') history.pushState({ v: 'mset', sec: k }, '');
    S.moreSec = k;
    show('mset');
  },
  aidelink: async b => {
    const url = location.href.replace(/[?#].*$/, '') + '#aide/' + b.dataset.p,
      p = aidePage(b.dataset.p);
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: 'Mélod’Book · ' + (p ? p.titre : 'Aide'), url });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast('Lien copié : ' + url);
    } catch (e) {
      toast(url);
    }
  }
});
/* Plus › Aide et guide repart de la liste des chapitres */
{
  const msec0 = A.msec;
  A.msec = b => {
    if (b.dataset.k === 'aide') S.aide = { p: null, q: '' };
    msec0(b);
  };
}

/* ---------- visite guidée facultative (specs 4.1, 2.5) ----------
   Huit étapes en bulles pointées sur l'élément. La chanson d'exemple est ouverte pour l'occasion, sans être
   enregistrée (_demo : jamais écrite, ni synchronisée, ni sauvegardée), et retirée dès que la visite est en
   pause ou finie. Échap ou un toucher hors de la bulle met la visite en pause ; elle reprend à la même
   étape. Rien d'autre n'est enregistré que l'état de la visite (S.prefs.tour). */
const TOUR = { on: false, i: 0, paused: false, demo: null, keep: null, from: 'search' };
const tourSongLay = () => railMode(); // volet sur grand écran, barre du bas sinon
const TOUR_STEPS = [
  {
    t: 'Chercher et ajouter',
    x: () =>
      'Tape un titre, un artiste ou quelques mots des paroles pour retrouver une chanson. Le bouton **+** importe une grille copiée sur Ultimate Guitar, ou crée une chanson de zéro.',
    at: ['#v-search .srch', '#v-search #q'],
    prep: () => {
      tourDemo(false);
      if (S.view !== 'search') show('search');
      window.scrollTo(0, 0);
    }
  },
  {
    t: 'Une chanson',
    x: () =>
      tourSongLay()
        ? 'Voici l’exemple, ouvert juste pour la visite. Le volet montre le **plan** : touche une partie pour y aller. En bas du volet, les **outils** : − et + de Tonalité transposent d’un demi-ton.'
        : 'Voici l’exemple, ouvert juste pour la visite. La barre du bas est le **plan** : touche une partie pour y aller. **Touche la grille** pour ouvrir les outils : transposition, défilement, métronome.',
    at: ['#rail', '#dock .drow', '#songc .sh'],
    prep: () => {
      tourDemo(true);
      S.tools = false;
      rTools();
      window.scrollTo(0, 0);
    }
  },
  {
    t: 'Le menu ⋯',
    x: () =>
      'Le bouton ⋯ ouvre le reste : **Apprendre** les accords, **Analyser** l’harmonie, l’historique des **Versions**, le **PDF** et le **mode scène**.',
    at: ['#rail [data-a=smenu]', '#tools [data-a=smenu]'],
    prep: () => tourTools()
  },
  {
    t: 'Modifier',
    x: () =>
      '**Modifier** ouvre l’éditeur, en quatre modes : **Accords** (touche une syllabe pour poser un accord), **Paroles** (le texte, les accords suivent), **Minutage** (le début des parties et des lignes, avec la vidéo) et **Texte** (toute la chanson au format ChordPro).',
    at: ['#rail [data-a=edit]', '#tools [data-a=edit]'],
    prep: () => tourTools()
  },
  {
    t: 'Listes et mode scène',
    x: () =>
      'Range tes chansons en **listes** pour une répète ou un concert. En **mode scène** (menu ⋯), la chanson passe en plein écran et une pédale Bluetooth avance ligne par ligne.',
    at: ['#nav [data-v=lists]'],
    prep: () => {
      tourDemo(false);
      S.curList = null;
      show('lists');
    }
  },
  {
    t: 'Compte et groupes',
    x: () =>
      'Sans compte, tout reste sur ton appareil. Dans **Compte et groupes**, connecte-toi avec Google ou par un lien reçu par e-mail : un administrateur accepte ton compte, puis tu peux **créer un groupe**, **inviter** des personnes (Lecteur, Éditeur ou Administrateur) et, si tu veux, **synchroniser ta bibliothèque perso** sur tes autres appareils.',
    at: ['#v-more [data-a=msec][data-k=compte]', '#nav [data-v=more]'],
    prep: () => {
      tourDemo(false);
      show('more');
    }
  },
  {
    t: 'Espaces et versions',
    x: () =>
      'Une chanson vit dans un espace : **Perso**, un **groupe** ou le catalogue **Officiel**. Les pastilles en haut de la recherche choisissent l’espace. Sous le titre d’une chanson, l’**étiquette de version** dit laquelle tu regardes ; tes changements restent à toi, et tu peux les **proposer** au groupe ou au catalogue. Les pastilles n’apparaissent que si tu fais partie d’un groupe.',
    at: ['#v-search .spspace', '#v-search .srch', '#v-search #q'],
    prep: () => {
      tourDemo(false);
      if (S.view !== 'search') show('search');
      window.scrollTo(0, 0);
    }
  },
  {
    t: 'Plus',
    x: () =>
      'Ici : ton **compte** et la synchro, les **sauvegardes**, l’**affichage** (vue Pianiste, Guitariste ou Chanteur, thème…) et ce **guide**, pour tout retrouver.',
    at: ['#nav [data-v=more]'],
    prep: () => {
      tourDemo(false);
      show('more');
    }
  }
];
function tourTools() {
  tourDemo(true);
  if (!railMode()) {
    S.tools = true;
    rTools();
  }
}
/* ouvre (on) ou retire la chanson d'exemple, sans rien enregistrer */
function tourDemo(on) {
  if (on) {
    if (!TOUR.demo) {
      const s = buildSong(parseAny(SAMPLE), {});
      s.id = 'demo-visite';
      s._demo = true;
      TOUR.demo = s;
      TOUR.keep = { cur: S.cur, tabs: S.tabs, listCtx: S.listCtx };
      S.songs.set(s.id, s);
      S.tabs = [{ id: s.id, pin: false, y: 0 }];
      S.cur = s.id;
      S.listCtx = null;
    }
    if (S.view !== 'song') show('song');
    return;
  }
  if (!TOUR.demo) return;
  const id = TOUR.demo.id,
    k = TOUR.keep || {};
  S.songs.delete(id);
  IX.delete(id);
  S.tabs = k.tabs || [];
  S.cur = k.cur || null;
  S.listCtx = k.listCtx || null;
  S.tools = false;
  TOUR.demo = TOUR.keep = null;
  if (S.view === 'song') rSong();
  rTools();
}
function tourStart() {
  if (TOUR.on) return tourResume();
  if (S.view === 'edit' && E) return toast('Enregistre ou ferme l’éditeur avant la visite');
  aideClose();
  closeModal();
  if (S.stage) stageOn(false);
  TOUR.on = true;
  TOUR.paused = false;
  TOUR.i = 0;
  TOUR.from = ['search', 'lists', 'more', 'mset'].includes(S.view) ? S.view : 'search';
  if (TOUR.from === 'mset') TOUR.from = 'more';
  tourDraw();
}
function tourEnd(st) {
  const last = TOUR.i === TOUR_STEPS.length - 1;
  TOUR.on = false;
  TOUR.paused = false;
  const had = !!TOUR.demo;
  tourDemo(false);
  $('#tour').hidden = true;
  $('#tour').innerHTML = '';
  S.prefs.tour = st;
  savePrefs();
  if (had || !last) show(TOUR.from);
  else render();
  if (st === 'done' && last) toast('Bonne musique ! Le guide est dans Plus › Aide et guide');
}
function tourPause() {
  TOUR.paused = true;
  const had = !!TOUR.demo;
  tourDemo(false);
  if (had) show(TOUR.from);
  const t = $('#tour');
  t.className = 'paused';
  t.innerHTML = `<div class="tourp" role="status"><span>Visite en pause</span><button class="btn acc" data-a="tourres">Reprendre</button><button class="btn" data-a="tourskip">Quitter</button></div>`;
}
function tourResume() {
  if (!TOUR.on) return tourStart();
  TOUR.paused = false;
  tourDraw();
}
function tourGo(d) {
  const i = TOUR.i + d;
  if (i < 0) return;
  if (i >= TOUR_STEPS.length) return tourEnd('done');
  TOUR.i = i;
  tourDraw();
}
const tourVis = el => !!el && el.getClientRects().length > 0 && el.getBoundingClientRect().width > 0;
function tourTarget() {
  for (const sel of TOUR_STEPS[TOUR.i].at) {
    const el = $(sel);
    if (tourVis(el)) return el;
  }
  return null;
}
function tourDraw() {
  const st = TOUR_STEPS[TOUR.i],
    n = TOUR_STEPS.length,
    t = $('#tour');
  st.prep();
  t.className = '';
  t.hidden = false;
  t.innerHTML = `<div class="tours" id="tours"></div><div class="tourb" id="tourb" role="dialog" aria-modal="true" aria-labelledby="tourbt"><span class="tourar" id="tourar"></span><p class="sm">Visite · ${TOUR.i + 1} / ${n}</p><h2 id="tourbt">${esc(st.t)}</h2><p>${aideInline(st.x())}</p><div class="tourbb"><button class="linkb" data-a="tourskip">Passer</button><span></span>${TOUR.i ? `<button class="btn" data-a="tourprev">${ic('back')}Précédent</button>` : ''}<button class="btn acc" data-a="tournext">${TOUR.i === n - 1 ? 'Terminer' : 'Suivant'}${TOUR.i === n - 1 ? '' : ic('right')}</button></div></div>`;
  requestAnimationFrame(() => {
    tourPlace(true);
    const b = $('#tourb [data-a=tournext]');
    if (b) b.focus({ preventScroll: true });
  });
}
/* bulle placée sous l'élément, au-dessus, ou à côté s'il est trop haut ; le reste de l'écran est assombri */
function tourPlace(scroll) {
  if (!TOUR.on || TOUR.paused) return;
  const sp = $('#tours'),
    b = $('#tourb'),
    ar = $('#tourar');
  if (!sp || !b) return;
  const el = tourTarget(),
    M = 10,
    pad = 6;
  const bw = b.offsetWidth,
    bh = b.offsetHeight;
  if (!el) {
    sp.hidden = true;
    ar.className = 'tourar';
    b.style.left = Math.max(M, (innerWidth - bw) / 2) + 'px';
    b.style.top = Math.max(M, (innerHeight - bh) / 2) + 'px';
    return;
  }
  if (scroll) {
    const r0 = el.getBoundingClientRect();
    if (r0.top < 0 || r0.bottom > innerHeight) el.scrollIntoView({ block: 'center' });
  }
  const r = el.getBoundingClientRect(),
    x0 = Math.max(2, r.left - pad),
    y0 = Math.max(2, r.top - pad),
    x1 = Math.min(innerWidth - 2, r.right + pad),
    y1 = Math.min(innerHeight - 2, r.bottom + pad);
  sp.hidden = false;
  Object.assign(sp.style, { left: x0 + 'px', top: y0 + 'px', width: x1 - x0 + 'px', height: y1 - y0 + 'px' });
  let top,
    left,
    side = '';
  if (y1 + M + bh < innerHeight - M) {
    top = y1 + M;
    side = 'up';
  } else if (y0 - M - bh > M) {
    top = y0 - M - bh;
    side = 'down';
  } else {
    top = clamp((y0 + y1) / 2 - bh / 2, M, innerHeight - bh - M);
    if (x1 + M + bw < innerWidth - M) {
      left = x1 + M;
      side = 'left';
    } else if (x0 - M - bw > M) {
      left = x0 - M - bw;
      side = 'right';
    }
  }
  if (left == null) left = clamp((x0 + x1) / 2 - bw / 2, M, innerWidth - bw - M);
  b.style.left = left + 'px';
  b.style.top = top + 'px';
  ar.className = 'tourar' + (side ? ' ' + side : '');
  if (side === 'up' || side === 'down') {
    ar.style.left = clamp((x0 + x1) / 2 - left, 18, bw - 18) + 'px';
    ar.style.top = '';
  } else if (side) {
    ar.style.top = clamp((y0 + y1) / 2 - top, 18, bh - 18) + 'px';
    ar.style.left = '';
  }
}
document.body.insertAdjacentHTML('beforeend', '<div id="tour" hidden></div>');
let tourRz = 0;
addEventListener('resize', () => {
  if (!TOUR.on || TOUR.paused) return;
  clearTimeout(tourRz);
  tourRz = setTimeout(tourDraw, 150);
});
addEventListener('scroll', () => tourPlace(false), { passive: true });
Object.assign(A, {
  tourgo: () => tourStart(),
  tournext: () => tourGo(1),
  tourprev: () => tourGo(-1),
  tourres: () => tourResume(),
  tourskip: () => tourEnd('done'),
  tourlater: () => {
    S.prefs.tour = 'later';
    S.tourHide = true;
    savePrefs();
    aideTourCard();
  },
  tournever: () => {
    S.prefs.tour = 'never';
    savePrefs();
    aideTourCard();
    toast('C’est noté. La visite reste dans Plus › Aide et guide');
  }
});
/* carte discrète en haut de la recherche, au premier lancement (« Plus tard » : à la prochaine ouverture) */
function aideTourCard() {
  let c = $('#tourc');
  if (!c) {
    const top = $('#v-search .top');
    if (!top) return;
    top.insertAdjacentHTML('afterend', '<div id="tourc"></div>');
    c = $('#tourc');
  }
  const st = S.prefs.tour || 'new',
    on = (st === 'new' || st === 'later') && !S.tourHide && !TOUR.on;
  c.innerHTML = on
    ? `<div class="tourc"><span class="tourci">${ic('help')}</span><p><b>Nouveau ?</b> Faire le tour de l’app (1 min)</p><div class="tourcb"><button class="btn acc" data-a="tourgo">${ic('play', 1)}Faire le tour</button><button class="linkb" data-a="tourlater">Plus tard</button><button class="linkb" data-a="tournever">Ne plus proposer</button></div></div>`
    : '';
}

/* ---------- la fenêtre d'aide et la visite passent avant le reste de l'app ----------
   Écouteurs en phase de capture sur window : ils passent avant ceux de document (mode scène, raccourcis,
   menus) et les arrêtent quand l'aide ou la visite est ouverte. */
addEventListener(
  'click',
  e => {
    const t = e.target;
    if (TOUR.on && !TOUR.paused) {
      e.stopPropagation();
      e.preventDefault();
      const b = t.closest && t.closest('#tourb [data-a]');
      if (b) A[b.dataset.a](b, e);
      else if (!(t.closest && t.closest('#tourb'))) tourPause();
      return;
    }
    if (TOUR.on && t.closest && t.closest('#tour [data-a]')) {
      e.stopPropagation();
      const b = t.closest('#tour [data-a]');
      A[b.dataset.a](b, e);
      return;
    }
    const h = $('#hlp');
    if (h.hidden || !h.contains(t)) return;
    e.stopPropagation();
    if (t === h) return aideClose();
    const b = t.closest('[data-a]');
    if (b && A[b.dataset.a]) A[b.dataset.a](b, e);
  },
  true
);
addEventListener(
  'keydown',
  e => {
    if (TOUR.on && !TOUR.paused) {
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        tourPause();
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        tourGo(e.key === 'ArrowRight' ? 1 : -1);
      } else if (e.key === 'Tab') {
        // le focus reste dans la bulle
        const f = $$('#tourb button');
        if (!f.length) return;
        const i = f.indexOf(document.activeElement);
        if (e.shiftKey ? i <= 0 : i === f.length - 1) {
          e.preventDefault();
          f[e.shiftKey ? f.length - 1 : 0].focus();
        }
      }
      return;
    }
    if (!aideOn()) return;
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      aideClose();
    }
  },
  true
);
/* retour du téléphone : ferme l'aide ou met la visite en pause, sans changer d'écran ; dans le guide,
   revient au chapitre précédent ou à la liste. Appelé en tête du gestionnaire popstate de js/04 (et non par un
   écouteur à part) : deux écouteurs sur window s'exécutent dans l'ordre d'inscription, même en phase de capture,
   si bien que l'écran était redessiné avant que le chapitre soit oublié (retour du guide sans effet).
   aidePop rend true quand le retour est consommé ici ; aidePopState pose la sous-page et le chapitre de l'entrée
   atteinte, juste avant que js/04 redessine l'écran. */
function aidePop() {
  if (!(TOUR.on && !TOUR.paused) && !aideOn()) return false;
  history.pushState({ v: S.view }, '');
  if (aideOn()) aideClose();
  else tourPause();
  return true;
}
function aidePopState(st) {
  if (!st || st.v !== 'mset') return;
  if (st.sec) S.moreSec = st.sec;
  if (S.moreSec === 'aide') S.aide.p = st.aide || null;
}

/* ---------- boutons « ? » posés dans le HTML fixe de la page ---------- */
{
  const h = $('#v-import h1');
  if (h) h.insertAdjacentHTML('beforeend', aideBtn('premiers-pas', 'ajouter une chanson'));
  const sb = $('#stagebar');
  if (sb) sb.insertAdjacentHTML('afterbegin', aideBtn('listes', 'mode scène'));
}
