# Fiche projet — Mélod’Book

Fiche de référence pour reprendre le travail dans une nouvelle conversation. À jour à la version **4.05** (20 décembre 2026).

> **Vague 1 des specs 4.1 (4.04, fusionnée) :** S1 à S5 (page Plus, éditeur, historique en une liste, lecture grand écran, éditeur téléphone), H1 (aide et guide intégrés), C1 (coût Firestore : lecture différentielle, moins d'écritures, répète en direct), V3 (voix rapides), F1 (recherche par mots), X1 (export PDF). La vague 2 (V5, A2, F2, O1, O2, P3) suit.

## 1. Contexte

- **Utilisateur :** pianiste francophone, sur Samsung Galaxy A56 (Android, Chrome). Les échanges se font **en français**.
- **But :** une application personnelle de grilles d'accords qui remplace les fonctions manquantes de la version gratuite d'Ultimate Guitar (UG) : transposition, favoris, listes, annotations, meilleure recherche.
- **Principes non négociables :**
  - l'utilisateur possède le code, sans dépendre de Claude ni d'un service tiers ;
  - toutes les données restent sur l'appareil ;
  - l'app fonctionne hors ligne ;
  - elle est utilisable par des amis, chacun ayant ses propres données ;
  - pas de récupération automatique (« scraping ») des pages UG, par respect de leurs conditions d'utilisation : on colle le texte à la main.

## 2. Dépôt et publication

- **Dépôt :** `Maxe2005/melodbook` sur GitHub (s'appelait `songbook` jusqu'au 16 décembre 2026).
- **Adresse de l'app :** https://maxe2005.github.io/melodbook/ (GitHub Pages, branche `main`).
- **Nom de l'app :** **Mélod’Book** depuis la 3.41 (en lien avec le groupe Mélod’IMT ; avant : « Mon songbook »). Le dépôt et l'adresse ont suivi (`melodbook`). Le nom interne `songbook` reste volontairement pour la base IndexedDB et le champ `app` des sauvegardes : les changer ferait perdre les chansons enregistrées ou rendrait les anciennes sauvegardes illisibles.
- **Commits :** auteur `Maxe2005 <Maxe2005@users.noreply.github.com>`. Envoi avec `git -c push.negotiate=true push`.
- **Publier une version :**
  1. augmenter `APPV` dans `js/00-noyau.js` ;
  2. augmenter `VERSION` dans `sw.js` (même numéro) ;
  3. faire le commit puis l'envoi.

  L'utilisateur récupère la mise à jour avec **Plus › À propos › Recharger l'app**, ou en ouvrant l'app deux fois.
- **Ajouter un fichier :** le déclarer dans `index.html` et dans la liste `FILES` de `sw.js`, sinon il manquera hors ligne.
- **Attention :** `sw.js` a déjà été vidé par erreur deux fois par un script qui écrivait le fichier en même temps qu'il le lisait. Toujours le lire d'abord, puis l'écrire.

## 3. Architecture

- **Type d'app :** une application web installable (PWA), **sans outil de compilation**. `index.html` charge les CSS et les JS dans l'ordre, comme des scripts classiques qui partagent leurs variables globales.
- **CSS :** `css/01-base.css` à `css/13-diff.css`, `css/14-voix.css` (multi-voix), `css/15-video.css` (vidéo flottante), `css/16-vues.css` (styles par vue, `html[data-view]`), `css/17-aide.css` (guide, fenêtre d'aide, visite guidée), `css/18-filtres.css` (onglet Recherche et composant `songPicker`) et `css/19-pdf.css` (fenêtre d'export PDF), dans l'ordre de la cascade. `10-grand-ecran.css` contient tout ce qui dépend de `html[data-lay]`, `11-lecture.css` la lecture grand écran et le mode scène, `12-editeur-pc.css` l'éditeur grand écran, `13-diff.css` le comparateur.
- **JS :** un fichier par domaine.

  | Fichier | Contenu |
  |---|---|
  | `js/00-noyau.js` | Version, icônes, stockage IndexedDB, état `S` |
  | `js/01-accords.js` | Reconnaissance des accords (`CH`), transposition |
  | `js/02-modele-import-texte.js` | Modèle de chanson, lecture des formats UG et ChordPro, grilles, `normalizeSong` (sécurité) |
  | `js/03-rendu.js` | Affichage des lignes, signes de reprise, groupes de lignes |
  | `js/04-navigation.js` | Navigation entre les vues (`show`, `render`) |
  | `js/05` à `js/08` | Recherche et artistes, ajout et import, listes, page chanson |
  | `js/09-menus.js` | Briques des menus (`mhead`, `tile`, `srow`, `snav`, `repChips`), menu ⋯ |
  | `js/10-editeur.js` | Éditeur (Accords, Paroles, Texte), sélecteur d'accords, modulations, groupes |
  | `js/11-analyse.js` | Analyse harmonique |
  | `js/12-partitions.js` | Portées : format ABC, affichage abcjs, lecture audio |
  | `js/13-plus-creer.js` | Page Plus (liste des sections `MORE_SECS`, une sous-page par section : vue `mset`, `rMoreSec`), historique, création d'une chanson de zéro |
  | `js/14-sauvegardes.js` | Page Sauvegardes (comparateur) |
  | `js/15-actions.js` | Objet `A` : une action par bouton `data-a` |
  | `js/16-evenements.js` | Écouteurs (clic, saisie, changement, clavier) |
  | `js/17-demarrage.js` | Démarrage de l'app |
  | `js/18-grand-ecran.js` | Affichage téléphone / tablette / ordinateur, menus contextuels, raccourcis clavier |
  | `js/19-lecture.js` | Lecture grand écran : volet Plan et outils (`#rail`, bouton de réouverture `#railo`, bord à tirer `#railr` et sa largeur `railW`), partie atteinte éclairée (`partFlash`), en-tête aligné sur le bloc en vertical (`shAlign`), affichage vertical ou horizontal (`updFlow`, colonnes, aimant, ligne gardée quand la tablette tourne), mode scène |
  | `js/20-editeur-pc.js` | Éditeur grand écran : aperçu du mode Texte, choix d'accord près de la ligne, glisser-déposer |
  | `js/21-dossier.js` | Dossier de sauvegardes (API d'accès aux fichiers, ordinateur) |
  | `js/firebase-config.js` | Configuration du projet Firebase (`null` = synchro désactivée) |
  | `js/22-synchro.js` | Synchronisation en ligne : connexion Google, Firestore, comparaison et fusion, groupe Mélod’IMT et membres (voir `FIREBASE.md`) |
  | `js/23-fusion.js` | Fusion comme git (diff3 sur le texte de la chanson), écran de fusion |
  | `js/25-groupe.js` | Groupe et perso (4.0) : opérations du modèle (`scope`, `twin`), migration depuis la 3.46, annonces de l'avance automatique, verrou des admins, outil « Lier au groupe », écran Différences groupe/perso et synchro en lot, annotations perso (N1 : ancrage, éditeur Pour moi / Pour le groupe, annotations détachées) ; écrans (G2) : étiquettes et filtres, écran « Envoyer au groupe » et sélection multiple, bascule Perso | Groupe et menu ⋯ › Perso et groupe, sélecteur « Modifier : » de l'éditeur |
  | `js/24-diff.js` | Comparateur comme git : moteur (`songDiff`, lignes puis mots, champs), fenêtre `diffModal` (une chanson) et `diffBatch` (liste maître-détail), historique des versions, sauvegardes |
  | `js/29-guitare.js` | Guitare, moteur seul (specs 4.0, K1) : positions d'accords (dictionnaire de positions ouvertes + recherche des barrés en forme de Mi et de La et des autres positions), note de difficulté, diagrammes SVG, capo conseillé, simplification |
  | `js/28-video.js` | Vidéo flottante sur tablette et ordinateur (`#vid` en lecture, `#evid` pour le minutage) : déplacement, taille 16:9, aimant, pastille, place retenue (`vidPos`) |
  | `js/27-vues.js` | Vues (specs 4.0, R1) : réglage `view` (`VIEWS`, `viewOf`, `isSinger`, `applyView` qui pose `html[data-view]`), taille du texte en vue Chanteur (`songFont`), actions réservées aux instrumentistes ; vue Guitariste (K2) : bandeau de diagrammes (`gtBannerHTML`), fenêtre d'un accord et mode Apprendre à la guitare (`gtModal`), capo perso (`gcapo`), formes ou son réel, capo conseillé, niveau, simplification (`gtFx` posé sur `CHORD_FX` pendant le rendu) ; ma voix (R2 : `myVoice`, `vxRole`, « Seulement ma voix », fenêtre Ma voix, réglages de Plus › Affichage) et éditeur de la note de départ et des partitions chantées |
  | `js/30-aide.js` | Aide et guide (specs 4.1, § 2) : les 13 chapitres (`AIDE`, objets `{id, titre, mots, corps}`), le rendu du mini-format (`aideHTML`, tout passe par `esc()`), les illustrations SVG (`AIDE_SVG`), la recherche (`aideFind`, classée comme la recherche de chansons : `rankFields` et `srExcerptLines` de `31-filtres.js` ; titre = Titre, mots = Artiste, corps = Paroles), la sous-page Plus › Aide et guide (`rAide`), la fenêtre d'aide en contexte (`#hlp`, `aideShow`, boutons `aideBtn(id)`), le lien direct `#aide/<id>` (`aideFromHash`) et la visite guidée facultative (`TOUR`, carte `aideTourCard` en haut de la recherche) |
  | `js/31-filtres.js` | Recherche (specs 4.1, F1) : moteur par mots `searchRank` / `rankFields` (6 paliers, mot contenu dans un mot du champ, mots ajoutés à l'index `ix(s)`), extrait de paroles en gras (`srExcerpt`), filtres à trois états (`SF_CHIPS`, `sfFix`, `sfSearch`), composant `songPicker(opts)` (champ, panneau de filtres, lignes, « Afficher plus », modes `open` et `check`, sections `pre`), menu + (Importer, Créer de zéro, favoris UG) |
  | `js/26-voix.js` | Multi-voix : voix de la chanson, attributions, lignes de voix superposées (lecture et écriture du format texte, sécurité, rendu) et éditeur multi-voix (V2 : voix de la chanson, attributions, rangées de voix du mode Paroles ; V3 : composant `vxPickList`, mode « Attribuer les voix ») |
  | `js/32-stockage.js` | Données sur cet appareil (specs 4.1 § 3, O1) : mode « en ligne seulement » (`S.prefs.dataMode`), liste blanche `STO_DISK`, démarrage `stoBoot` / `stoBootMeta`, file d'envoi `meta › pending` (`stoTouch`, `stoRecheck`), écrans `stoGate` (chargement, hors ligne, bienvenue), bascules `stoGoOnline()` (aussi pour O2) et `stoGoFull()`, réglage `stoPrefHTML`, icône nuage et carte de la première connexion (`stoSearchHead`) |
  | `js/33-pdf.js` | Export PDF (specs 4.1 § 7, X1) : chargement de jsPDF et svg2pdf.js (`loadPdfLibs`), moteur de mise en page en millimètres (ordres de dessin par page : `pdfLayout`, blocs `pdfLyItem`, `pdfGridItem`, `pdfPartItems`, pagination `pdfFlow`), aperçu SVG (`pdfPageSVG`), fichier jsPDF (`pdfMake`), fenêtre `pdfModal(listId)` et PDF d'une liste (sommaire `pdfToc`) |

- **Mise en forme :** Prettier (`.prettierrc.json` : largeur 110, apostrophes simples).
- **Stockage :**
  - base IndexedDB `songbook`, avec quatre magasins : `songs`, `lists`, `versions` (index `song`) et `meta` (contient `prefs`) ;
  - en secours, l'app garde les données en mémoire ;
  - le thème est recopié dans `localStorage` `sb.theme`, les parties repliées dans `sb.fold`.
- **Service worker :**
  - réseau d'abord pour la page ;
  - cache d'abord pour les autres fichiers de l'app ;
  - abcjs 6.4.4 est hébergé dans le dépôt (`lib/abcjs-basic-min.js`), vérifié par une empreinte SRI et mis en cache avec le reste de l'app.
  - jsPDF 4.2.1 et svg2pdf.js 2.9.0 (MIT) sont hébergés de la même façon (`lib/jspdf.umd.min.js`, `lib/svg2pdf.umd.min.js`, empreintes dans `PDF_LIBS` de `js/33-pdf.js`, licences à côté) et chargés seulement à l'ouverture de la fenêtre d'export.
- **Réglages du compte (4.0) :** `view` et `voice` (constante `ACCT` de `js/22-synchro.js`) suivent l'utilisateur sur ses appareils (`users/{uid}/prefs/compte`). On les change avec `setAcctPref(k, v)` (ou en modifiant `S.prefs` puis `saveMeta('prefs', …)`) ; sans connexion ils restent sur l'appareil.
- **Réglages (`S.prefs`) :** `theme`, `video`, `click`, `font`, `speed`, `timbre`, `sf` (filtres de la recherche : pastilles `fav`, `grid`, `video`, `key`, `src`, `staff`, `vx` à `0` indifférent, `1` avec, `-1` sans ; `lib` Bibliothèque ; `in` = `{t, a, l}` Chercher dans), `sfOpen` (panneau de filtres ouvert), `rpBan` (bandeau Reprendre), `rpNext` (passer à la suite), `disp` (affichage : `auto`, `phone`, `tablet`, `pc`, recopié dans `localStorage` `sb.disp`), `sidePane` (volet Plan et outils : `right` ou `left`), `sideOpen` (volet affiché ou masqué), `tabletTools` (tablette : `auto`, `pane`, `bottom`), `flow` (affichage des chansons sur tablette et ordinateur : `v` vertical, `h` horizontal ; remplace `cols`, migré au démarrage : `2` → `h`), `align` (bloc vertical : `l`, `c`, `r`), `railW` (largeur du volet Plan et outils retenue sur l'appareil, une par affichage : `{pc, tablet}`, 220 à 480 px, 260 par défaut ; pas dans le compte), `partFlash` (partie atteinte depuis le plan mise en évidence ; `false` = désactivé), `vx` (voix secondaires : `'0'` = masquées), `favArt` et `recArt` (artistes favoris et récents), `dfRaw` (comparateur en texte brut), `view` (vue : `piano` par défaut, `guitare`, `chant` ; réglage du compte, voir ci-dessus), `gtLvl` (niveau à la guitare : `deb` Débutant par défaut, `conf` Confirmé), `gtSimple` (simplification des accords enrichis, Débutant seulement). `vidPos` : place de la vidéo flottante par affichage (`vidPos.pc`, `vidPos.tablet` : `{x, y, w, sx, sy}`, `sx`/`sy` = bord aimanté `l`/`r`, `t`/`b`), `tour` (visite guidée : `new` par défaut, `later`, `done`, `never`).

## 4. Modèle de données

- **Chanson :** `{id, title, artist, capo(0), bpm, sig, key, yt, src, srcType('ug'|'orig'|'ext'), srcNote, notes, fav, shift, fl, fl0, parts[], created, updated, opened, gcapo?}`
  - **Groupe et perso (4.0, specs section 5) :** `scope: 'c' | 'p' | 'g'` (commune, perso seulement, groupe seulement) remplace `grp` sur les chansons. Une chanson commune n'existe qu'une fois, avec l'identifiant de la chanson du groupe.
  - **Deux versions :** une chanson `scope: 'p'` et une `scope: 'g'`, liées par `twin` (l'identifiant de l'autre). `twin` remplace `from` (3.46, lu comme `twin` par `normalizeSong`). Côté groupe, `twin` est recalculé en mémoire (`grpRelink`) et n'est jamais envoyé.
  - **Couche personnelle** (constante `PERSO`) : `fav`, `shift`, `fl`, `opened`, `voice` (ma voix), `gcapo` (capo de la vue Guitariste, 1 à 11, absent sans capo) et `ann` (annotations perso `[{lid, part, txt, note}]`). Jamais envoyée au groupe, elle ne crée jamais de deuxième version. Depuis C1, `opened` ne part plus du tout en ligne (`PERSO_UP`) : « Récemment ouvertes » est propre à chaque appareil.
  - **Annotations (N1) :** `line.note` est l'annotation **partagée** (contenu de la chanson, vue par tout le groupe) ; `ann` porte les annotations **perso**. Ancrage : `lid`, sinon la ligne au texte le plus proche (Dice sur les paires de lettres, seuil 0,5) dans la partie du même nom, sinon « Annotations détachées » en bas de la chanson (Raccrocher, Supprimer). À chaque `saveSong`, les annotations raccrochées retiennent leur nouvelle ligne (`annRebase`). Mode Annoter : choix « Pour moi » (défaut) ou « Pour le groupe » (« Pour la chanson » pour une chanson perso seulement) ; sans groupe, pas de choix, la note va dans la chanson comme avant. Une chanson verrouillée accepte encore les annotations perso.
  - `lock: true` : chanson du groupe verrouillée par un admin (seuls les admins la modifient).
  - Une **liste** garde `grp: 'melodimt'` si elle est au groupe ; une liste perso ne contient que des chansons perso ou communes (une chanson « groupe seulement » ajoutée devient commune).
  - Opérations (`js/25-groupe.js`) : `grpShare` (perso → commune), `grpAddMine` (groupe → commune), `grpForget` (commune → groupe, « pour moi seulement »), `grpSplit` (commune → deux versions), `grpKeepGroup`, `grpKeepPerso` (deux versions → commune), `grpLink` (lien manuel), `grpMoveList` (liste envoyée au groupe, déplacée), `grpTwinOf`, `grpLocked`, `scopeOf`.
  - `voices` : `[{id, name, color}]`, les voix de la chanson par rôle (Lead, Alto, Chœurs…), absent quand il n'y en a pas. L'identifiant est tiré du nom (« Soprano 1 » → `soprano-1`) pour qu'une relecture du texte retrouve les mêmes. `*` veut dire « Tous ».
- **Partie :** `{id, name, type(intro|couplet|pre|refrain|pont|solo|outro|autre), t(minutage en s), lines[], mod?(tonalité), rep?(×N), kind?:'staff', staff?, voice?}`.
- **Ligne :** `{id, k:'l'|'cmt'|'bars', text, ch:[{p,c}], note, rep?, blk?, brep?, cells?:[{c,b}]}`.
  - `blk` et `brep` sont portés par la 1re ligne d'un groupe répété : `blk` est le nombre de lignes du groupe, `brep` le nombre de fois.
  - Multi-voix (lignes `k:'l'` seulement) : `voice?` (voix qui chante la ligne), `vx?: [{v, segs: [{p, t}]}]` (lignes secondaires : chaque morceau de texte `t` est placé à la position `p` des paroles, comme les accords ; il suit le texte quand on modifie les paroles). Plus d'indications (specs 4.1, Q6) : `normalizeSong` retire `tag` des lignes et des lignes de voix des anciennes données.
- **Format texte (ChordPro adapté) :**
  - métadonnées `{title:} {artist:} {tempo:} {time:} {key:} {youtube:} {source:} {origin:} {source_note:} {modulation: X}` ;
  - partie : `## Nom xN @m:ss` ;
  - accords dans les paroles : `[Am]paroles` ;
  - commentaire : `> commentaire` ; note de ligne : `%% note` ;
  - grille : `| Am | F . G . | % | x2` ;
  - groupe répété : `{start_of_repeat: N}` … `{end_of_repeat}` ;
  - portée : `{start_of_abc}` … `{end_of_abc}` ;
  - voix : `{voices: Lead #c8487e, Alto, Soprano 1}` ; partie attribuée `## Refrain &Tous x2` ; ligne attribuée en fin de ligne `[G]paroles &Alto` ; ligne secondaire sous la ligne principale, alignée par des espaces sur la ligne telle qu'elle est écrite (crochets d'accords compris) : `&Alto     ouh     ouh`, ou `&Alto: texte` quand le texte commence sous le nom (colonnes comptées après « : »). Une ancienne indication `<solo>` (en fin de ligne ou après `&Alto`) est encore lue sans erreur, puis ignorée ; elle n'est plus écrite. Les espaces d'un nom s'écrivent `_` après `&`. Une ligne `&…` sans ligne principale avant elle devient une ligne faite seulement de voix. Aussi lu dans le format UG (sans les crochets).
- **Format UG** (accords au-dessus des paroles) : lu par `fromPlain`.
  - Les en-têtes `[Nom] (précisions)` sont lus par `secHead` : ×N, changement de tonalité (« Key Change to B »), remarque.
  - À l'import (et seulement à l'import), une ligne d'accords seuls devient une grille (`chordOnlyToBars`).

## 5. Fonctionnalités (vue d'ensemble)

- **Recherche (specs 4.1, F1) :**
  - de haut en bas : en-tête avec le bouton **+**, Chansons | Artistes, champ de recherche et bouton « Filtres · N », Récemment ouvertes (sans recherche), panneau de filtres repliable (replié : pastilles des filtres actifs, retirables), nombre de résultats, liste ;
  - recherche par mots (`searchRank`) : un mot correspond s'il est contenu dans un mot du champ ; 6 paliers (titre qui commence par la phrase, phrase dans le titre ou l'artiste, phrase dans les paroles, tous les mots dans le titre et l'artiste, tous les mots dont un dans les paroles, la moitié des mots) ; dans un palier, mots dans l'ordre et proches d'abord, puis par titre ; extrait de la ligne de paroles trouvée, mots en gras ; moins de 5 ms pour 1 000 chansons une fois l'index fait ;
  - sans recherche, liste par titre (plus de menu de tri) ;
  - filtres à trois états (indifférent, avec, sans barré en rouge) : Favoris, Grille à compléter, Vidéo, Tonalité, Source, Partition, Voix, chacun avec le nombre de chansons qu'il donnerait au prochain toucher ; Bibliothèque (Toutes · Communes · Perso seulement · Groupe seulement · 2 versions) avec un groupe ; Chercher dans Titre, Artiste, Paroles ; « Tout effacer » ; filtres retenus (`S.prefs.sf`), sauf l'artiste, qui apparaît en pastille retirable ;
  - étiquettes « dans les paroles » (bleu `--info`, loupe) et « grille à compléter » (orange `--warn`) ;
  - en fin de liste, quand une recherche donne moins de 5 résultats : carte « Chercher sur Ultimate Guitar » avec App UG (jaune, Android, copie la recherche) et UG web ;
  - avec un groupe : étiquettes « Perso », groupe (jaune) et « 2 versions » ; une chanson à deux versions n'a qu'une ligne (la version consultée en dernier) ; plus de sélection multiple dans la recherche (envoi depuis Plus › Groupe et Mes listes) ;
  - mode Artistes, avec favoris et récemment consultés, même recherche par mots sur le nom ;
  - composant `songPicker(opts)` réutilisable (fenêtre Envoyer de F2).
- **Ajout :** par le bouton **+** de la recherche, menu Importer | Créer de zéro, et « Importer mes favoris UG » (Plus › Bibliothèque) ;
  - coller un texte UG ou ChordPro, ou un lien UG ;
  - import groupé des favoris UG ;
  - création d'une chanson de zéro (seulement depuis le menu + : l'écran d'import n'a plus ce bouton) ;
  - partage vers l'app depuis Android (`share_target`).
- **Lecture :**
  - transposition, avec ♯ ou ♭ choisi automatiquement selon la tonalité obtenue ; le bouton force l'autre écriture ;
  - parties repliables et barre des parties en bas de l'écran (aussi dans l'éditeur) ;
  - signes de reprise ‖: :‖ ×N et bandeau « Reprendre » qui compte les passages ;
  - métronome, défilement automatique ;
  - vidéo YouTube minutée par partie ;
  - sur tablette et ordinateur, la vidéo (et le lecteur de minutage de l'éditeur) est une fenêtre flottante : barre de titre pour la déplacer (ou flèches du clavier), coin pour la redimensionner en 16:9, aimant aux bords et aux coins, pastille, jamais sous le volet ni sous la barre du bas, place retenue par affichage ;
  - mode apprentissage (accords au piano) ;
  - export PDF, onglets de chansons ouvertes, historique, listes avec navigation.
- **Export PDF (4.1, X1) :** menu ⋯ › PDF (une chanson) ou menu ⋯ d'une liste › Exporter en PDF. L'app fabrique le fichier elle-même (jsPDF, A4 portrait, police Helvetica) et le télécharge (« Titre - Artiste.pdf ») ; plus de fenêtre d'impression ni de zone `#print`.
  - Mise en page en millimètres : chaque accord est placé à la largeur mesurée du début des paroles ; lignes de voix placées de la même façon ; grilles en tableau à cases égales ; ♯, ♭, signes de reprise et noire du tempo dessinés ; portées abcjs converties par svg2pdf ; diagrammes de guitare dessinés.
  - Pagination : une partie qui tient sur une page (ou une colonne) n'est pas coupée ; sinon coupure entre deux lignes, jamais entre des accords et leurs paroles, ni dans une grille ou une portée. En-tête (titre, artiste, tonalité, tempo, mesure) sur la première page ; pied « Titre · 1/2 » et « Mélod’Book ».
  - Options : taille du texte (Petite 9,5 pt, Normale 11 pt, Grande 13 pt), Tenir sur une page (jusqu'à 9 pt), transposition, paroles seules, deux colonnes, notes, voix secondaires, annotations perso, diagrammes (vue Guitariste). Retenues pour la séance (`S.pdfo`).
  - Aperçu fidèle (les mêmes ordres de dessin en SVG), avec flèches de page. Boutons Télécharger et, si le navigateur sait partager un fichier, Partager (`navigator.share`).
  - Liste : page de garde avec le nom et un sommaire cliquable (numéros de page du fichier, signets du lecteur PDF), une nouvelle page par chanson ou les chansons à la suite (Compact).
- **Éditeur :**
  - trois modes (Accords, Paroles, Texte), annuler et rétablir ;
  - Tout replier/déplier (S4, specs 4.1 § 1.7) : sur téléphone et tablette sans volet, en bas à gauche de la barre du plan comme en lecture (bouton `fall` de `rDock`) ; dans le volet sur grand écran ; dans l'en-tête seulement quand le volet est masqué ;
  - choix d'accord (et d'une case de grille) : petit titre « Basse » au-dessus de la rangée `— /C /C# …` qui défile (`.pkl`, S4, § 1.8), comme « Durée » ;
  - menus en tuiles et lignes de réglage ;
  - grilles, groupes répétés, ×N libre jusqu'à 99 ;
  - modulations : clavier de notes, majeur ou mineur, transposition possible ;
  - portées : clavier, texte ABC, écoute, liaisons, triolets ;
  - minutage avec la vidéo ;
  - historique des versions : « Comparer avec l’actuelle » sur chaque version, ou deux versions cochées comparées entre elles ;
  - historique en une seule liste (specs 4.1, 1.4, `versionsModal` dans `js/09-menus.js`) : versions de l'appareil et versions en ligne mêlées, la plus récente en haut, sans la version identique à l'actuelle. Une version présente des deux côtés (même texte du mode Texte, `toChordPro`, donc sans la couche perso) ne fait qu'une ligne, à la date la plus ancienne. Étiquette « En ligne » ou « Cet appareil » quand elle n'existe que d'un côté, « par X » pour une version du groupe écrite par un autre membre. « Chargement des versions en ligne… » en bas pendant l'attente ; la liste se redessine en gardant les cases cochées et le défilement. « Restaurer » prend la copie de l'appareil quand elle existe.
- **Comparateur** (un seul composant, `js/24-diff.js`) :
  - diff ligne par ligne sur le texte de la chanson, puis mot par mot dans les lignes changées ; champs en étiquettes « Tonalité : G → A » ;
  - texte rendu en musique (accords au-dessus des paroles, accords changés en couleur) ou « Texte brut » ;
  - téléphone : vue unifiée (retiré en rouge barré, ajouté en vert), passages identiques repliés, barre ↑ ↓ « 3 / 8 » ;
  - ordinateur et tablette : deux colonnes alignées qui défilent ensemble, mini-carte cliquable dans la marge, J K pour passer d’un changement à l’autre ;
  - liste de chansons en maître-détail (cases à cocher, ↑ ↓ pour changer de chanson) : utilisée par les sauvegardes (« Voir les différences ») et par la synchro en lot groupe/perso ;
  - l’écran de fusion surligne les mots qui diffèrent entre les deux côtés.
- **Multi-voix (V1, specs 4.0 § 7.4) :** voix de la chanson, attribution d'une partie ou d'une ligne (étiquette colorée), lignes de voix sous les paroles en petit et grisé avec le nom de la voix en couleur ; réglage Plus › Voix secondaires (Affichées / Masquées). Ma voix en vue Chanteur : voir R2. Le texte d'une voix ne pousse pas les paroles : il déborde sur la suite de sa rangée (sauf en fin de ligne).
- **Éditeur multi-voix (V2, specs 4.0 § 7.4) :** Infos de la chanson › Voix de la chanson (ajouter avec suggestions Lead, Alto…, renommer, couleur, retirer avec ses attributions, annulable). ⋯ d'une partie › Voix de la partie ; ⋯ d'une ligne › Voix de la ligne et « Ligne de voix » (passe en mode Paroles). En mode Paroles, chaque ligne de voix est une rangée à chasse fixe alignée sous les paroles : toucher une case ouvre la saisie des mots à cette position (← → pour décaler d'une lettre, Alt+← / Alt+→ au clavier, suggestions : le mot des paroles pour un écho, ouh, mmm…), toucher des mots permet de les modifier, retirer ou déplacer ; sur ordinateur, on les glisse à la souris. Le nom de la voix au bout de la rangée ouvre ses réglages (voix, monter, descendre, effacer, supprimer). Les mots suivent la frappe, Entrée coupe la ligne et retour arrière la fusionne en emportant les voix. À l'enregistrement, les lignes de voix vides sont retirées. L'identifiant d'une voix renommée ne change pas (il change seulement si on repasse par le mode Texte).
- **Vues (R1, specs 4.0 § 7) :** Plus › Affichage › Vue : Pianiste (défaut), Guitariste, Chanteur ; réglage du compte (suit l'utilisateur sur ses appareils quand il est connecté). En vue Chanteur : paroles sans accords (une ligne d'accords seuls et les grilles restent : elles signalent les passages instrumentaux), pas de tonalité ni de modulation affichées, pas de transposition ni de ♯/♭ dans les outils, pas de modes Apprendre et Analyser, texte 12 % plus grand et interligne plus large ; le PDF propose « Paroles seules » (coché par défaut en vue Chanteur). `bodyHTML(s, { sing: true })` rend la version chanteur.
- **Vue Guitariste (K2, specs 4.0 § 7.2) :** en haut de la chanson, un bandeau avec le capo (− Case N +), la bascule Formes / Son réel (avec un capo), Simplifier (Débutant) et Diagrammes (replier ou déplier) ; un diagramme par accord distinct, dans l'ordre d'apparition, transposition et capo appliqués (« son A » sous chaque forme). Toucher un diagramme ouvre la fenêtre de l'accord : grand diagramme, autres positions (Facile, Barré, Extension), Écouter et Arpège (son réel, capo compris), accord précédent et suivant, accords de la chanson. Le mode Apprendre ouvre la même fenêtre à la place du clavier de piano. Le capo est personnel et réglé par chanson (`gcapo`, couche perso) ; il ne change pas la tonalité et n'existe que dans cette vue (ni pastille, ni formes en Pianiste et Chanteur). Avec un capo, les accords de la chanson sont les formes à jouer (« Capo 2 : … forme G = son A ») ; Son réel affiche ceux qui sonnent. Le capo conseillé (moteur K1, cases 0 à 7) apparaît en Débutant sur une ligne discrète « Conseil : Capo 2 → G, C, D, Em : sans barré », appliqué seulement quand on la touche. Plus › Affichage › Niveau à la guitare : Débutant (diagrammes visibles, conseil, simplification) ou Confirmé (diagrammes repliés, pas de conseil). Simplifier : Cadd9 → C, Am7 → Am, nom d'origine en petit à côté. Les portées (abcjs), le PDF et l'éditeur gardent les accords réels. Pas de tablature.
- **Voix rapides (V3, specs 4.1 § 4) :**
  - **Fenêtre « Voix de la ligne »** (remplace « Voix et indication ») : composant `vxPickList`, une liste verticale (Aucune, Tous, une ligne par voix avec pastille, nom et coche, « + Nouvelle voix » en bas) ; champ « Chercher une voix » au-delà de 8 voix ; un toucher choisit et ferme la fenêtre. Même composant pour la voix d'une partie, la voix d'une ligne de voix (⋯ de la rangée › Voix) et Ma voix (R2).
  - **Indications retirées** (Q6 : A) : plus de `line.tag` ni de `vx[].tag`, ni de `VX_TAGS` ; les données existantes sont nettoyées par `normalizeSong`.
  - **Mode « Attribuer les voix »** (`E.vxa`), dans l'éditeur, modes Accords et Paroles : bouton « Voix » (pinceau) dans les outils du volet, ou ⋯ de l'éditeur sur téléphone et tablette sans volet. Barre de pastilles (une par voix, puis Tous, Effacer, Nouvelle voix) qui défile, en bas à la place de la barre du plan, ou en haut du volet sur grand écran ; la voix choisie au départ est la dernière utilisée. Toucher une ligne de paroles lui donne la voix, la retoucher avec la même voix la retire ; toucher l'en-tête d'une partie attribue la partie (`part.voice`) ; Maj+clic attribue toutes les lignes depuis le dernier toucher ; touches 1 à 9 pour choisir une voix. Chaque ligne porte une barre de la couleur de sa voix (pointillée si elle vient de la partie) ; les autres commandes de l'éditeur sont désactivées (replier une partie reste possible). Une étape d'annulation par toucher, regroupée si les touchers se suivent de moins d'une seconde sur la même voix. Sortie : Terminé, Échap, retour, ou le mode Texte. Sans voix, le mode s'ouvre sur « Nouvelle voix » avec les suggestions.
- **Ma voix et vue Chanteur multi-voix (R2, specs 4.0 § 7.3 et 7.4) :** ma voix est choisie par chanson (`s.voice`, couche perso, jamais envoyée au groupe ; « - » = aucune) avec une voix par défaut par son nom (`S.prefs.voice`, réglage du compte `ACCT` : `prefs/compte` une fois connecté). En vue Chanteur, une pastille « Ma voix : … » sous le titre ouvre le choix ; les lignes chantées par ma voix (ou par Tous) sont en couleur et en gras, les autres plus petites et grisées ; les lignes de voix secondaires suivent la même règle. Réglage « Seulement ma voix » (`S.prefs.vxOnly`) : les lignes de voix et la portée des autres sont masquées. En vues Pianiste et Guitariste rien ne change (V1). Bouton « Note de départ » dans l'en-tête de chaque partie en vue Chanteur : partie de paroles, note saisie dans l'éditeur (⋯ de la partie › Note de départ, `p.n0`, format texte `{start_note: Sol3}`) ; partition chantée, sa première note (celle de ma voix si une portée y est liée) ; transposition comprise, timbre choisi. Partitions : drapeau « Mélodie chantée » (`p.sung`, vrai par défaut quand la partition a des paroles `w:`), paroles sous les notes (`staff.w.rh/lh`, champ dans l'éditeur de partition, `w:` en ABC), voix de la chanson liée à chaque portée (`p.sv`). Format texte : `{start_of_abc: chantée RH=Alto LH=Basse}`. En vue Chanteur, seules les partitions chantées s'affichent (et figurent dans le plan), sans symboles d'accords ; la portée de ma voix est en couleur, les autres grisées.
- **Analyse** (menu ⋯ › Analyser), en tableau de bord :
  - grande fenêtre (90 % de l'écran) sur tablette et ordinateur, en cartes : 3 colonnes sur ordinateur
    (Tonalité + Modulations | Degrés | Suggestions), 2 sur tablette, une seule sur téléphone ;
  - toutes les cartes se replient, état retenu (`S.prefs.anFold`) ; Suggestions avec compteur dans l'en-tête,
    repliée par défaut au-delà de 3 suggestions (téléphone compris) ;
  - carte Tonalité : indiquée, détectée, confiance, bouton Appliquer, bouton Comparer côte à côte quand les
    deux diffèrent (degrés dans les deux tonalités) ;
  - tonalité calculée parmi les 24, sans les parties modulées ;
  - degrés et progressions connues (en étiquettes), alignés en colonnes, par partie ;
  - carte Modulations : une ligne par partie modulée (relation, préparation, cohérence), détails dépliables ;
  - suggestions : fautes de frappe, incohérences entre parties répétées, écriture ♯/♭ mélangée, modulations, répétitions d’affilée, partie générique qui ressemble à un refrain (plus de suggestion de découpage depuis 4.1).
- **Sauvegardes :**
  - export d'un fichier horodaté ;
  - page Sauvegardes : tableau comparatif de 2 à 5 fichiers, détail par catégories (« Voir les différences » chanson par chanson pour les versions plus récentes ou modifiées), « Récupérer ce qui manque » ou « Tout restaurer » ;
  - stockage persistant demandé au navigateur.
- **Réglages :** thème, timbre des sons (Piano doux, Piano électrique, Feutré), métronome, bandeau Reprendre, bouton Recharger l'app.
- **Page Plus (specs 4.0, 8.1) :** une liste de sections, chacune ouvre une sous-page avec ‹ Plus pour revenir : Compte et groupe (connexion, synchro, chansons à fusionner, groupe), Bibliothèque (historique, favoris UG), Sauvegardes (exporter, partager, importer un fichier, examiner, dossier sur ordinateur, stockage persistant), Affichage (thème, type d'affichage, volet, vertical ou horizontal, position en vertical, taille du texte), Lecture et scène (vitesse de défilement, bandeau Reprendre, partie atteinte mise en évidence, mode scène, vidéo), Sons (timbre, métronome), À propos (partager l'app, recharger, version, Détails techniques : compteur Firestore de la session et « Tout relire depuis le serveur »). **Un nouveau réglage va dans la branche de sa section dans `rMoreSec`**, sous la forme d'un bloc `prefBlock(titre, choix, explication)` (specs 4.1, 1.2 : titre en gras 15 px, choix, explication grise ; 18 px et un trait fin entre deux blocs, dans un conteneur `.psets`) ; `prefSegm` (choix) et `prefStep` (− valeur +, bornes dans `PSTEP`) fournissent le choix. Les choix de position suivent l'ordre de l'écran (Volet : À gauche | À droite). `rMore()` redessine la page ou la sous-page ouverte.
- **Bas de la page Plus (specs 4.1, 1.3) :** `plusFootHTML()`, aussi en bas de À propos, une information par ligne : version ; état (`plusState()` : sans compte, non connecté, connecté et sauvegarde active, envoi en cours, hors ligne, synchro en erreur avec un lien vers Compte et groupe) ; dernière sauvegarde (dernière synchro réussie, sinon dernier fichier exporté) ; Stockage (`storeLine()`, taille donnée par `navigator.storage.estimate()`, que O1 complète pour le mode en ligne seulement). Deux dates sont retenues sur l'appareil : `meta` › `cloud` › `at` (posée par `clState('ok')` quand tout est identique en ligne, remise à zéro au changement de compte) et `meta` › `bkAt` (`bkMark()` après Exporter, Partager la sauvegarde ou une écriture dans le dossier). Mise à jour par `plusFootRefresh()`, appelée par `clRefresh` et sur `online`/`offline`. Le résumé de À propos ne montre que la version.
- **Aide et guide (H1, specs 4.1 § 2) :** Plus › Aide et guide (avant À propos) : recherche (titres, mots-clés, texte, mêmes paliers que la recherche de chansons, A2 ; mots en gras dans l'extrait), 13 chapitres, « Page suivante », « Lien vers cette page » (`#aide/<id>`, partagé ou copié). Le mini-format de `corps` : `##` titre, `-` liste, `1.` étapes, `**gras**`, `` `touche` ``, `[texte](#aide/id)`, `[[Libellé|action]]` (liste blanche `AIDE_ACTS` : `tour`, `goimp`, `isample`, `gocreate`, `msec:<section>`), `>` astuce, `| a | b |` tableau, `!!nom` illustration SVG. Boutons « ? » (`aideBtn`) : Ajouter une chanson, en-tête de l'éditeur, carte Synchronisation, Envoyer au groupe, Différences groupe/perso (option `help` de `diffBatch`), bandeau de la vue Guitariste, mode scène ; bibliothèque vide : « Lire les premiers pas ». La fenêtre d'aide (`#hlp`) est une couche à part, au-dessus de `#modal` : elle ne ferme ni l'éditeur, ni une fenêtre, ni la scène (écouteurs en capture sur `window`). Visite guidée : carte « Nouveau ? Faire le tour de l'app (1 min) · Plus tard · Ne plus proposer » en haut de la recherche (Plus tard : reproposée à la prochaine ouverture), relançable depuis le guide ; 6 étapes en bulles (recherche, chanson, menu ⋯, Modifier, listes, Plus), volet sur grand écran, barre du bas et outils sur téléphone ; Échap, retour ou un toucher hors de la bulle la mettent en pause. La chanson d'exemple est montée en mémoire seulement (`_demo` : ni écrite, ni synchronisée par `inLib`, ni dans `backupJSON`) et retirée dès la pause.
  - **Chapitres et fichiers (à mettre à jour avec le code) :** 1 Bienvenue ; 2 Installer (`manifest.webmanifest`, `sw.js`) ; 3 Premiers pas (`06`, `05`, `13` favoris UG) ; 4 Lire (`08`, `03`, `09` menu ⋯, `28`) ; 5 Vues (`27`, `29`) ; 6 Modifier (`10`, `20`, `12`, `24` versions) ; 7 Multi-voix (`26`) ; 8 Listes et scène (`07`, `19`) ; 9 Compte et synchro (`22`, `23`) ; 10 Groupe (`25`) ; 11 Sauvegardes (`14`, `21`) ; 12 Grand écran (`18`, `19`, `20`, raccourcis de tous les fichiers) ; 13 Dépannage.
- **Comportements voulus :**
  - tirer la page vers le bas ne la recharge pas ;
  - fermer l'analyse ou le mode apprentissage referme aussi les outils.

## 6. Règles de conception déjà validées

- **Pas de capo hors vue Guitariste, pas de tablature** (specs 4.0, Q13) : les tablatures sont toujours supprimées à l'import ; le capo (perso, par chanson) n’existe que dans la vue Guitariste (K2).
- **Pas de transposition automatique à l'import.** Quand on change la tonalité, une fenêtre propose de transposer.
- **Menus :** en-tête avec croix, tuiles de 4 par rangée (Supprimer en rouge), lignes de réglage, sous-pages avec ‹ retour. Les tuiles d'une même section restent dans une seule grille `tiles()` (même espace entre rangées qu'entre colonnes) ; les lignes sous les tuiles vont dans `.mrows` (pas de trait sous la dernière) ; le titre de l'en-tête a une hauteur de ligne suffisante pour ne pas couper g, p, j.
- **Barres de filtres :** style segmenté (classe `.chips`), défilement horizontal, pas d'écrasement.
- **Défilement de l'éditeur :** la position est gardée entre Accords et Paroles, mais pas vers le mode Texte. En mode Texte, la page ne doit jamais sauter pendant la frappe (voir `autosize`).
- **Nom de l'appareil :** jamais « ce téléphone » en dur. Utiliser `DEVICE` (`js/00-noyau.js`) : « ce téléphone », « cette tablette » ou « cet ordinateur » selon l'appareil réel (pas selon l'affichage forcé).
- **Glyphes musicaux :** les dessiner en SVG ; Android ne les affiche pas toujours.
- **Actions risquées :** confirmation obligatoire, et boutons séparés des zones de détail.

## 7. Sécurité (audit de décembre 2026)

- **Corrigé en 3.27 :** une injection de code passait par un fichier partagé (tempo, mesure, transposition non vérifiés).
  - `normalizeSong` ne garde que les champs connus, avec leur type et leurs bornes, des identifiants `[\w-]` et des liens `https` uniquement.
  - **Règle :** tout fichier importé est hostile ; tout texte affiché passe par `esc()`.
- **Fait en 3.39 :**
  - **abcjs** 6.4.4 est hébergé dans `lib/` (pris sur npm, empreinte du paquet vérifiée), chargé avec une empreinte SRI (`ABCJS_SRI` dans `js/12-partitions.js`). Plus aucun CDN ni repli `abcjs@6` non figé.
  - **CSP** par balise meta dans `index.html` : scripts seulement depuis l'app et `www.youtube.com` (API du lecteur), cadres seulement YouTube, pas de `object`, `base` ni formulaire. Aucun script en ligne : le thème initial est dans `js/theme-initial.js`.
  - **Règle :** ne plus écrire de script en ligne ni d'attribut `onclick=` ; tout nouveau domaine externe doit être ajouté à la CSP.
- **Fait en 3.43 :** SDK Firebase 13.5.1 hébergé dans `lib/` avec SRI, chargé seulement si la synchro sert. La CSP n'ajoute que `apis.google.com` (script de connexion), le domaine `authDomain` du projet (cadre) et `identitytoolkit`, `securetoken`, `firestore.googleapis.com` (réseau). Règles Firestore dans `firestore.rules` : chacun n'accède qu'à `users/{son uid}`, écriture refusée si la version en ligne a changé.
- **Restent à décider ou à faire :**
  - **Origine partagée :** `maxe2005.github.io` est commune à tous les projets Pages de ce compte. Il faut un domaine ou un compte dédié, ou ne rien publier d'autre. C'est plus important depuis la synchro : la session Google est gardée sur cette origine.
  - **Protéger le compte GitHub** (double authentification, passkey) : il contrôle toutes les mises à jour.

## 8. Feuille de route : version PC et tablette

- **Fait :** le code est découpé en fichiers (3.37).
- **Décisions prises :**
  - le fichier de sauvegarde reste ;
  - pas de priorité entre tablette et PC ;
  - lecture sur 2 colonnes **facultative**, qui suit l'orientation, avec un réglage **Auto / 1 colonne / 2 colonnes** ;
  - **réglage d'affichage forcé** : Automatique / Téléphone / Tablette / Ordinateur, utilisable sur n'importe quel appareil.
- **Phase 1 — Fondations (faite en 3.40) :**
  - tailles d'écran : moins de 700 px, 700 à 1100 px, plus de 1100 px ;
  - réglage d'affichage forcé ;
  - barre latérale sur grand écran ;
  - fenêtres centrées et menus contextuels ;
  - survol et clic droit ;
  - raccourcis `/`, `Échap`, `Ctrl+S`, `Ctrl+Z` (et `Ctrl+Y` ou `Ctrl+Maj+Z`).
  - Détails : la mise en page suit `html[data-lay]`, posé dans `<head>` par `js/affichage-initial.js` (fichier séparé, compatible avec la CSP) puis par `applyLayout()`. Le clic droit ne réagit qu'à la souris ou au pavé tactile, jamais à l'appui long au doigt. La fenêtre de choix d'accord reste en bas (phase 3).
- **Phase 2 — Lecture (faite en 3.42) :**
  - ~~volet de gauche (liste en cours ou toutes les chansons, réglage `pane`)~~ : supprimé par la tâche L1 des specs 4.0 ;
  - ~~colonnes : réglage `cols` Auto / 1 / 2~~ (remplacé par vertical / horizontal, tâche L2 des specs 4.0). En 2 colonnes, la chanson est **mise en pages** (hauteur de l'écran, colonnes suivantes à droite) : on tourne la page avec ‹ ›, les flèches gauche/droite, Page suivante/précédente, la molette ou un balayage ;
  - colonne de droite fixe (`#rail`) : plan des parties, navigation de liste, outils toujours visibles ; la vidéo se cale en bas à droite. Sur ordinateur, toucher la grille n'ouvre plus les outils ;
  - mode scène (menu ⋯ › Mode scène, bouton Scène du volet) : plein écran, pédale Bluetooth (Page suivante/précédente, flèches, Espace, Entrée) ou toucher les bords ; ligne par ligne (défaut) ou par page (réglage `stageNav`) ; en fin de chanson, gros boutons Précédente / Suivante de la liste (ou « Fin »), sans passage automatique (détails : L3 plus bas).
- **Phase 3 — Éditeur PC (faite en 3.42) :**
  - mode Texte : aperçu à droite (tablette et ordinateur), mis à jour pendant la frappe, calé sur la partie du curseur ;
  - choix d'accord posé près de la syllabe, champ prêt à la frappe (Entrée place, Alt+←/→ décale d'une lettre) ;
  - glisser-déposer à la souris des parties et des lignes, poignée = bouton ⋯ (les lignes d'un groupe répété ne se déplacent pas seules) ;
  - déposer un fichier .txt, .cho ou une sauvegarde .json sur la fenêtre pour l'importer.
- **Phase 4 — Fichiers et synchronisation :**
  - **fait en 3.42 :** sur ordinateur (Chrome, Edge), dossier de sauvegardes choisi dans Plus (API d'accès aux fichiers) : Sauvegarder maintenant, Examiner le dossier (comparateur), sauvegarde automatique facultative (un fichier `melodbook-auto-AAAA-MM-JJ.json` par jour, écrit quand on quitte l'app ou toutes les 10 minutes). Un dossier synchronisé (Google Drive pour ordinateur, OneDrive…) suffit pour retrouver les sauvegardes ailleurs. Le lien vers le dossier est gardé dans `meta` › `bkdir` ;
  - **synchronisation en ligne : Firebase choisi le 16 décembre 2026**, en 3 PR : (1) connexion Google et synchro de « Mes chansons » et des listes, **faite en 3.43** (voir `FIREBASE.md`) ; (2) bibliothèque de groupe Mélod’IMT et membres par adresse Gmail, **faite en 3.45** ; (3) historique partagé, fusion ligne par ligne comme git et écran de conflits, **faite en 3.46** (`js/23-fusion.js`) ;
  - **groupe et perso (specs 4.0, tâche G1) :** modèle `scope`/`twin`, couche perso en ligne (renvois), réglages du compte, migration depuis la 3.46, avance automatique annoncée, verrou des admins (`js/25-groupe.js`). ;
  - **groupe et perso, écrans (tâche G2, specs 4.0 § 5.2 à 5.5 et 5.9) :**
    - « Envoyer au groupe » (Plus › Compte et groupe, et « Sélectionner » dans Mes listes ; plus depuis la recherche depuis la 4.1) : écran en deux onglets Chansons et Listes (F2 : onglet Chansons = `songPicker` en mode `check`, recherche par mots et filtres, sections « À envoyer » et « Déjà dans la base commune · N » repliée, lien « Voir les différences » pour les chansons à deux versions, « Tout sélectionner » sur les chansons visibles ; onglet Listes : « 8 chansons dont 3 à envoyer » ; fenêtre à 80 % de la hauteur et panneau de filtres à gauche sur grand écran), cases à cocher, récapitulatif « 12 chansons et 2 listes vont être visibles par les 6 membres » ; une chanson envoyée devient commune, une liste est déplacée (`grpMoveList`) ;
    - listes : une liste du groupe accepte une chanson « perso seulement » en proposant de l'envoyer ; une chanson à deux versions figure dans une liste par la version de son côté (`grpSideId`) ;
    - chanson à deux versions : bascule Perso | Groupe sous le titre (la navigation de la liste suit), menu ⋯ › Perso et groupe : Comparer (comparateur, avec « Garder celle du groupe » et « Garder la mienne »), Fusionner… (le résultat devient la version commune), Ne garder que la version du groupe, Ne garder que ma version (pour tous, confirmation, sauf chanson verrouillée) ; remplace l'ancienne tuile « Proposer au groupe » (l'action `propose` reste) ;
    - éditeur d'une chanson commune (membre du groupe) : « Modifier : Les deux | Seulement perso | Seulement groupe » ; les deux derniers séparent la chanson en deux versions à l'enregistrement (`grpEdSave`) ;
  - **Différences groupe/perso et synchro en lot (tâche G3) :** Plus › Synchronisation › Groupe › « Différences groupe/perso (N) » (`grpDiffModal()`, action `gdiff`). Liste des chansons à deux versions (la dernière modifiée par le groupe d'abord) avec le nombre de différences, l'auteur et la date de la dernière modification du groupe ; aperçu de chaque chanson dans le comparateur (Ma version | groupe). Sélection multiple puis « Prendre la version du groupe » (`grpKeepGroup` : redevient commune, la version perso va dans l'historique) ou « Envoyer ma version » (`grpKeepPerso` : remplace la version du groupe pour tous, chansons verrouillées exclues), avec confirmation ; Annuler revient à la liste ;
  - **Annotations perso et partagées (tâche N1) :** voir le modèle de données (section 4) ;
  - ancienne décision (avant Firebase) : dossier seulement. Google Drive est à l'étude (récapitulatif demandé avant tout développement) :
    - **Google Drive**, dans un dossier caché réservé à l'app : utilisable par les amis, mais il faut configurer Google Cloud ;
    - **GitHub Gist** avec un jeton : simple, mais réservé à l'utilisateur, avec un risque si le jeton est volé.
  - Dans les deux cas, la fusion se ferait avec la logique du comparateur.
- **Specs 4.0 (`SPECS-4.0.md`, tâches en parallèle) :**
  - **L1, volet Plan et outils :** sur ordinateur, la page chanson a un seul volet latéral (`#rail`, 260 px), à droite par défaut ou à gauche (réglage `sidePane`, bouton ⇄ dans le volet). En haut le plan des parties, qui défile seul et suit la partie visible ; en bas, ancrés, la navigation de la liste en cours, les outils, Vertical | Horizontal et Scène. Masquable par le bouton › du volet ou la touche `\` (AltGr+8 en AZERTY) ; masqué, un petit bouton au bord de l'écran (`#railo`) le rouvre (réglage `sideOpen`). Tablette : réglage `tabletTools` (Plus › Réglages) : `auto` (défaut, volet en paysage, barre du plan en bas en portrait, recalculé quand la tablette tourne), `pane` (toujours le volet), `bottom` (barre du plan en bas, outils en touchant la chanson). Téléphone inchangé. L'ancien volet de gauche (`#pane`, `rPane`, réglage `pane`) est supprimé.
  - **L2, vertical ou horizontal (`js/19-lecture.js`, faite en 4.01) :** réglage `flow` (Plus › Affichage, boutons Vertical | Horizontal du volet, touche `C`), sur tablette et ordinateur seulement (le téléphone reste vertical, comme avant). La largeur de référence de la chanson (`flowMeasure`) est sa ligne d'accords ou de paroles la plus large, au moins 4 cases de 4 em s'il y a une grille et la place d'une portée de 4 mesures. **Vertical** : la chanson est un bloc de cette largeur, à gauche, au milieu (défaut) ou à droite (réglage `align`). **Horizontal** : la page chanson a la hauteur de l'écran ; `.sb` est une colonne CSS de largeur fixe (la largeur de référence, bornée entre 28 et 60 caractères) et les colonnes suivantes débordent à droite dans le cadre `.sbx`, qui défile en continu ; on voit autant de colonnes que la largeur le permet. Aimant : une fois le défilement arrêté, une colonne se cale sur le bord gauche. Coupures : une partie entière si elle tient, sinon entre deux lignes, jamais dans une ligne, une grille ou une portée. Molette verticale = défilement horizontal ; ← → et Page suivante/précédente = une colonne ; le défilement automatique fait glisser la chanson (une colonne pour un écran de texte). La ligne en cours (`flowAnchor`) est gardée quand la tablette tourne, quand le volet s'ouvre ou se ferme, au changement d'affichage et quand la chanson est redessinée (transposition, taille du texte). En scène, voir L3. Grilles et portées prennent la largeur de référence (cases égales) ; les portées sont dessinées avec `staffwidth` calé sur leur place et l'option `wrap` d'abcjs (retour à la ligne quand les mesures n'y tiennent plus), et redessinées si leur place change.
  - **L3, mode scène (`js/19-lecture.js`, `css/11-lecture.css`) :** le mode scène suit l'affichage vertical ou horizontal. Réglages dans Plus › Lecture et scène : `stageNav` (`line`, défaut, ou `page`) et `stageStep` (`0.25`, `0.5` par défaut, `0.75`, mode page en vertical). La pédale (et flèches, Espace, Entrée, Page suivante/précédente, toucher les bords : tiers gauche = retour) appelle `stageGo(±1)`. **Ligne par ligne** : `stageSeq()` construit l'ordre joué à partir du modèle et du DOM : une ligne de paroles, une ligne de grille, une tablature ou une portée entière (`.stfv`) = une ligne ; une partie repliée = son aperçu ; commentaires et lignes vides sautés ; les parties ×N et les groupes répétés (`blk`/`brep`) sont rejoués. La ligne en focus a la classe `.stf` (barre de couleur à gauche, fond léger) et, dans une reprise, un compteur « 2/3 » (`data-stc`) ; les compteurs `S.rp` et le texte des bandeaux Reprendre suivent le passage en cours (`rpBanSet`, texte d'origine dans `data-lb`). Retour = l'ordre joué à l'envers. En vertical, la ligne en focus est placée vers 30 % de la hauteur de l'écran ; en horizontal, la colonne glisse (`flowGoto`) seulement quand la ligne en sort (le cadre a 16 px de marge à gauche pour la barre). En entrant en scène, le focus part de la ligne lue à l'écran ; une nouvelle chanson part de sa première ligne. Le focus survit aux redessins (`stageSync()` appelé à la fin de `rSong`). **Par page** : une colonne par appui en horizontal, `stageStep` de l'écran en vertical. **Fin de chanson** (`stageEndHTML`, dans `.sb` après la dernière ligne) : « ‹ Précédente » et « Suivante › » avec les titres de la liste en cours, « Fin » sans liste ou en dernière chanson. Après la dernière ligne (ou en bas de la chanson en mode page), un appui met le focus sur Suivante (ou Fin), l'appui suivant ouvre la chanson suivante en restant en scène ; retour = dernière ligne. Les boutons restent actifs au toucher.
  - **L4, éditeur sur grand écran (`js/20-editeur-pc.js`, `css/12-editeur-pc.css`) :** l'éditeur a le même volet Plan et outils que la lecture (`#rail`, mêmes réglages `sidePane`, `tabletTools`, `sideOpen`, touche `\`) : `railMode()` vaut aussi pour la vue `edit`, et `rRail()` passe la main à `rEdRail()`. En haut le plan (en mode Texte, il vient des `##` du texte, suit le curseur et y place le curseur au toucher), en bas Annuler, Rétablir, Accords/Paroles/Texte, Vertical/Horizontal, Partie, Partition et Minuter. Volet ouvert, ces outils quittent l'en-tête de l'éditeur (`.ehead.erl`) et la barre du plan en bas disparaît ; volet masqué ou tablette en portrait (Auto), l'en-tête redevient celui d'avant. **Vertical** (Accords et Paroles) : `#ebody.efv` prend la largeur de sa ligne la plus large, calé selon `align`, et les infos et bandeaux s'alignent dessus (`--ebw`). **Horizontal** : `#ebody` devient une colonne CSS de la hauteur de l'écran dans le cadre `#ebx.fh` qui défile vers la droite (autant de colonnes entières que la place le permet, aimant, molette, ← → et Page suivante/précédente, touche `C`), la colonne est gardée quand l'éditeur se redessine. Le mode Texte garde sa zone de texte et son aperçu ; `keepScroll` y garde la zone de texte au même endroit de l'écran (volet ouvert ou masqué). Glisser-déposer (avec défilement horizontal près des bords) et choix d'accord près de la ligne inchangés. Téléphone inchangé.
  - **S3 (specs 4.1, 1.5, 1.6, 1.9, 1.10), lecture et éditeur :**
    - **Volet redimensionnable :** le bord intérieur du volet (`#railr`, 16 px de prise, 8 px visibles au survol, curseur `col-resize`) se tire à la souris ou au doigt, entre 220 et 480 px ; double-clic : 260 px ; `Alt+←` / `Alt+→` déplacent le bord de 20 px (aussi ← → seules quand la poignée a le focus). La largeur va dans la variable `--rw` (posée sur `body` par `railWSync`) et dans `S.prefs.railW[pc|tablet]` à la fin du geste. Pendant le glisser, `updFlow` (et donc `edFlow`) recalcule les colonnes à chaque image, comme quand la tablette tourne, et la vidéo flottante se recale hors du volet (`vfLater`).
    - **Titre aligné en vertical :** `shAlign(largeur)` donne à l'en-tête `.sh` la largeur du bloc et son alignement (`.sh.fv[data-al]` : texte et pastilles centrés, à gauche ou à droite). Rien en horizontal ni sur téléphone.
    - **Air autour des grilles :** une ligne de grille porte la classe `.ln.bl` (`lineHTML`) ; 0,6 em entre une grille et une ligne de paroles ou d'accords seuls (`css/05-chanson.css`, aussi dans les groupes répétés, en vue Chanteur, à l'impression et en horizontal), rien entre deux grilles. Dans l'éditeur (Accords et Paroles), 0,3 em de chaque côté du trait pointillé (`css/06-editeur.css`, sélecteurs `:has`).
    - **Partie atteinte :** après un toucher dans le plan (volet ou barre du bas, lecture, éditeur, horizontal), `partFlash(el)` attend la fin du défilement doux puis pose `.pflash` : fond de la couleur de la partie à 18 % qui s'efface en 1,2 s, bord gauche inchangé. Avec `prefers-reduced-motion` (animations coupées dans `01-base.css`), fond fixe 1 s (`.pfs`) puis rien. Pas en mode scène. Réglage Plus › Lecture et scène › « Mettre en évidence la partie atteinte » (`partFlash`).

## 9. Idées en attente et limites connues

- **Rappel de sauvegarde** (« dernière sauvegarde il y a 30 jours ») : proposé, pas encore demandé.
- **Lignes UG coupées en deux** (« oublier tout / autour de nous ») : pas recollées automatiquement.
- **Grilles :** une dernière mesure incomplète en mode Texte est arrondie à une mesure entière.
- **Non testés sur un vrai appareil depuis l'environnement de Claude** (pas de réseau) : l'affichage abcjs réel, le lecteur YouTube réel, le bouton « Ouvrir les téléchargements ».

## 10. Méthode de travail avec Claude

- **Le dépôt est la source de vérité :** l'ajouter à la conversation (« add repo `Maxe2005/melodbook` »), le cloner, travailler dessus.
- **Tester avant de publier :** Playwright avec Chrome (`/usr/bin/google-chrome`), un serveur `python3 -m http.server`, un écran de téléphone de 390 × 844, et des imitations de `window.ABCJS` et `window.YT`. Vérifier aussi `node --check` sur chaque fichier JS modifié.
- **Guide intégré :** une PR qui change un comportement décrit dans le guide (`js/30-aide.js`) met à jour la page concernée (specs 4.1, 2.6).
- **À chaque livraison :** augmenter la version, faire le commit, l'envoyer, puis résumer en français ce qui change pour l'utilisateur.

## Coût Firestore et répète en direct (specs 4.1, C1)

- **Compteur (P5) :** `CL.ops = {r, w, open}`, compté par `clCount` (estimation de la facturation : un document par changement reçu, au moins une lecture par requête). Affiché dans Plus › À propos › Détails techniques (`techHTML`).
- **Lecture différentielle (P1) :** chaque écriture de chanson ou de liste porte `su` (`serverTimestamp`, exigé par les règles). `CL.meta.su[lb][k]` retient la plus grande `su` vue ; `clListen` n'écoute que `where('su', '>=', …)`. La copie en ligne connue (`CL.R`) est gardée sur l'appareil : index `CL.meta.rx` (`{u, d, by, lk, n, x}`), JSON repris de la base `cb:…`, ou de `cr:lb:k:id` quand il en diffère (`clRPut`, `clFlush`, `clRLoad`). Lecture complète la première fois, après un changement de compte, si un JSON manque, ou par « Tout relire ». Mesure (700 chansons, 30 listes) : **933 lectures → 6** par ouverture.
- **Moins d'écritures (P2) :** `opened` n'est plus envoyé ; envois automatiques après 3 s sans changement (`clSoon`) ; « Enregistrer » envoie tout de suite (`clSendNow`, indicateur `#sndst` Envoi… / Envoyé ✓ / En attente du réseau). Historique en ligne : au début d'une série (rien écrit par l'appareil pour cette chanson depuis 15 min, `CL.meta.hAt`), la version remplacée est gardée dans `h` (champ `a` = son auteur), seulement si le contenu change (`clBody`).
- **Ménage (P4) :** `clHistPrune` garde les 20 dernières versions de `h` ; `clPurge` (une fois par jour par appareil, 30 au plus) efface les pierres tombales de plus de 90 jours et leur historique. Les règles n'autorisent que ces suppressions.
- **Répète en direct (§ 8.4) :** `clLive` ; chanson ouverte en lecture redessinée sur place (position gardée) avec l'annonce « X a modifié cette chanson · Voir les changements » (`cllive`, comparateur) ; dans l'éditeur, `E.orig` (version de départ) et `E.ext`, bandeau `#eext` « Intégrer » (`edIntegrate` : diff3 dans le brouillon, écran de fusion si chevauchement). Enregistrer avec une modification non intégrée intègre d'abord.
- **Tests :** émulateur Firestore + Auth (firebase-tools 14, Java 21), deux contextes Playwright (Max et Lucie), coupure réseau en pleine édition.

## Mode « en ligne seulement » (specs 4.1 § 3, O1)

- **Réglage par appareil :** `S.prefs.dataMode = 'full' | 'online'` (pas dans `ACCT`), lu par `stoBoot()` juste après `DB.open()`. Plus › Compte et groupe › Données sur cet appareil, visible seulement connecté. `S.prefs.dataAsk` : la carte de la première connexion sur un ordinateur a reçu sa réponse.
- **Stockage mixte (`DB.online`, `DB.memOf`) :** `songs`, `lists`, `versions` et toutes les clés de `meta` hors de `STO_DISK = ['prefs', 'cloud', 'pending']` restent en mémoire. `meta › cloud` est écrit sans `b`, `su` ni `rx` (`stoCloudOut`). À chaque ouverture en ligne seulement, `stoWipeDisk` vide le disque de tout le reste : l'invariant tient même après une bascule interrompue. Lecture complète à chaque ouverture (pas de base) ; le cache persistant Firestore reste désactivé.
- **File d'envoi `meta › pending` :** `[{k, id, at, x, b: {me?: {u, j}, g?: {u, j}}}]`. `DB.put` / `DB.del` sur `songs` ou `lists` appellent `stoTouch` : l'élément entre dans la file s'il diffère de l'en-ligne connu (`stoSame`, mêmes critères que `clRec`), avec la base de chaque bibliothèque, et en sort quand Firestore confirme (`stoRecheck` dans `clPush`, `stoRecheckAll` en fin de `clRec`). À l'ouverture, `stoBoot` remet les éléments en mémoire et `stoBootMeta` leurs bases : la synchro rejoue avec ses règles habituelles (envoi, fusion automatique, écran de fusion). `beforeunload` prévient si la file n'est pas vide. Envois automatiques après 0,6 s au lieu de 3 s.
- **Démarrage :** `stoGate('load')` (squelette « Chargement de ta bibliothèque… ») jusqu'à `clOpenDone` puis la fin de `CL.chain` (`stoOpened`), puis onglets rétablis depuis `sessionStorage › sb.tabs` (identifiants seulement). `stoGate('off')` hors ligne, sur erreur ou après 30 s (Réessayer recharge). `stoGate('welcome')` sans session.
- **Déconnexion :** `STO.out` ; `cloudUser(null)` → `stoSignedOut` efface tout (file comprise) et recharge sur l'écran de bienvenue. Changement de compte : la file de l'autre compte est retirée (`stoDropPending`).
- **Tests :** Firebase compat simulé (état serveur dans `localStorage`, réseau coupé), Playwright 1440×900, 1024×768 et 390×844 : bascule aller-retour sans perte, coupure réseau en pleine édition puis fermeture de l'onglet, réouverture avec fusion d'une modification faite ailleurs, disque vérifié (`songs`, `lists`, `versions` vides, `meta` = `prefs`, `cloud`, `pending`).

