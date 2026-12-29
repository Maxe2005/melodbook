# Tests (Playwright, hors de l'app publiée)

Servir le dépôt sur le port 8765 (`python3 -m http.server 8765` à la racine), puis :

- `node tests/es1-migration.js` : jeu de données 4.07 (perso seule, groupe seule, commune, deux versions,
  listes mixtes, annotations perso, historique), migré au démarrage puis comparé ; une deuxième exécution
  ne change rien (specs 5.0, § 11 et 14).
- `node tests/ch1-chanson.js` : CH1 (specs 5.5, § 3, 4.3, 5) : étiquette de version avec pastille, menu des versions sans
  auteur, source dans Provenance (UG, autre lien, note, création originale), pastille de `badgesHTML`, effacement de
  `meta › bk5`. Trois tailles d'écran, captures dans `CAP` (`/tmp/ch1`).
- `node tests/ag1-aide-retour.js` : retour dans le guide (3 tailles, téléphone Android tactile, 4 façons d'ouvrir une page, bouton de l'app et retour du navigateur) : la liste est à l'écran dès le premier appui, écran d'avant au second ; le retour ferme l'aide en contexte sans changer d'écran.
- `node tests/l1-deux-langues.js` : L1 (5.40, chansons en deux langues) : modèle et invariants (`lgFix`), format texte aller-retour, report par syllabes, fusion à trois (une modification par langue, sans conflit), pastille « FR · EN » et bascule (ligne du haut gardée, choix retenu au rechargement), recherche (titre et paroles de la seconde langue, pastille, filtre), réglage Langue préférée, garde-fou `bl`. Trois tailles, captures dans `CAP` (`/tmp/l1`).
- `node tests/l2-ajouter-langue.js` : L2 (5.41) : « Ajouter une langue » par collage : analyse du texte collé (en-têtes, accords au-dessus ou entre crochets, reprise ×2 pliée), association aux parties, accords repris (même transposés) ou placés par syllabes, outils de l’aperçu, enregistrement par l’éditeur. Trois tailles, captures dans `CAP` (`/tmp/l2`).
- `node tests/l3-corriger-reporter.js` : L3 (5.42) : éditeur dans les deux langues (ouvert dans la langue lue, pastille, aller-retour sans perte), paroles corrigées sans fenêtre, fenêtre de report (accord ajouté, renommé, ligne ajoutée avec traduction, partie supprimée), lignes à revoir (bandeau, marge, Suivante, Tout est bon). Trois tailles, captures dans `CAP` (`/tmp/l3`).
- `node tests/l4-separer-reunir.js` : L4 (5.43) : langue principale échangée, séparer (nouvelle famille, listes), réunir deux chansons (accords repris, l'autre supprimée, listes remplacées). Trois tailles, captures dans `CAP` (`/tmp/l4`).
- `node tests/l5-listes-pdf.js` : L5 (5.44) : langue retenue par une liste (`lgl`, menu de l'entrée, « Retenir pour cette liste »), l'autre langue sous chaque ligne, voix secondaires de chaque langue, PDF (langue au choix, les deux, liste), chapitre d'aide. Trois tailles, captures dans `CAP` (`/tmp/l5`).
- `node tests/ps1-minutage-lrclib.js` : PS1 (5.49, paroles synchronisées, étape 1) : minutage par ligne importé de LRCLIB (simulé, faux lecteur YouTube) : format texte `@0:17.84` (et jumelle de la seconde langue), échange des langues, rapprochement (partie, ligne et groupe répétés, ligne coupée ou réunie, ligne absente, refrain non recopié), fenêtres de recherche et de résultat, parties remplies sans écraser, calage sur la vidéo et ±0,5 s, enregistrement. Trois tailles, captures dans `CAP` (`/tmp/ps1`).
- `node tests/ps2-suivre-video.js` : PS2 (5.50, paroles synchronisées, étape 2) : la lecture suit la vidéo (lecteur pilotable, faux lecteur YouTube) : ligne en cours surlignée, passages d'une partie ×2, longue pause, défilement de la page, suspendu par un défilement à la main, bouton Suivre retenu ; appui long sur une ligne (passage le plus proche, outils non ouverts) ; même lecteur pour les boutons des parties ; minuter les lignes à la main dans l'éditeur (Entrée, Revenir, partie remplie) ; YouTube injoignable : simple fenêtre. Trois tailles, captures dans `CAP` (`/tmp/ps2`).
- `node tests/ps3-mot-a-mot.js` : PS3 (5.51, paroles synchronisées, étape 3) : mot à mot : lecture du Lyricsfile de LRCLIB (inventé ; repli sur le LRC), format texte `@0:10.00 ~0,0.5`, perdu si la ligne change de nombre de mots, échange des langues, mots retrouvés (mot coupé par un accord, ligne coupée en deux, ligne ×2), import, mots allumés en lecture. Trois tailles, captures dans `CAP` (`/tmp/ps3`).
- `node tests/ps4-nouvelle-chanson-langue.js` : PS4 (5.52, paroles synchronisées, étape 4) : Ajouter une chanson › Chercher les paroles (LRCLIB simulé) : strophes en parties, refrain reconnu, lignes trompeuses gardées, minutage, éditeur et Infos ouverts ; Ajouter une langue › Chercher sur LRCLIB : paroles reprises, association, minutage de la seconde langue avec sa vidéo. Trois tailles, captures dans `CAP` (`/tmp/ps4`).
- `node tests/ps5-mode-minutage.js` : PS5 (5.54) : mode d’édition Minutage : quatre modes dans l’ordre, barre défilante sur téléphone, plus de minutage dans Accords et Paroles, lecteur ouvert en entrant et fermé en sortant, début des parties et de chaque passage de ligne (saisie, Prendre, Annuler), import en page avec la durée de la vidéo et retour Android, Effacer, sans vidéo, mode Texte. Trois tailles, captures dans `CAP` (`/tmp/ps5`).
- `node tests/ps6-recalage.js` : PS6 (5.57) : recalage du minutage : décaler la suite (ligne : suite de la partie, toute la suite ; partie : ses lignes, les parties suivantes ; après saisie, Prendre et Pas à pas), validateur de l’ordre, recalage proportionnel (chanson, groupe de parties avec la suite), mot à mot étiré, Annuler. Trois tailles, captures dans `CAP` (`/tmp/ps6`).
- `node tests/ps7-corriger-chanson.js` : PS7 (5.64) : « Corriger ma chanson » dans les différences LRCLIB (sélection ligne à ligne, raccourcis, mots corrigés avec accords gardés, ligne ajoutée ou retirée, retour au minutage), parties qui suivent chaque ±0,5 s du calage, source remplie à la création via LRCLIB (LRCLIB simulé). Captures dans `CAP` (`/tmp/ps7`).
- `node tests/pj1-idees-jouer.js` : PJ1 (5.75) : journal de jeu (réuni sans perte entre appareils, couche perso de la famille, envoyé en ligne), partie comptée après une minute ou au défilement, ouvertures d’avant la 5.75, tris Mes préférées, Oubliées, Jamais jouées et Aléatoire (stable, Remélanger, jouées cette semaine en fin), pastilles « Ce que je joue » (bouton « Une au hasard » retiré en 5.78). Trois tailles, captures dans `CAP` (`/tmp/pj1`).
- `node tests/pj2-journal-synchro.js` : PJ2 (5.75) : journal de jeu d’une chanson perso entre deux appareils du même compte (émulateur, comme `es1-synchro.js`) : la partie part en ligne sans entrée dans l’historique, arrive sur l’autre appareil, et des parties jouées des deux côtés en même temps se réunissent sans « deux versions à départager ».
- `node tests/rp1-reprises-defilement.js` : RP1 (5.81) : reprises et défilement : Défiler à vitesse fixe remonte au début d'une partie ×2 quand son bandeau atteint la hauteur de lecture (2/2, puis la suite), réglage Ignorer, bandeau masqué ; reprises dépliées depuis les outils (partie, groupe et ligne ×2 écrits deux fois, 1/2 et 2/2, ordre de la scène, vidéo sur la bonne copie) ; bandeaux qui comptent pendant la vidéo ; Défiler au minutage (horloge, retour pour la reprise, rythme − +, arrêt en fin). Faux lecteur YouTube. Trois tailles, captures dans `CAP` (`/tmp/rp1`).
- `node tests/ug1-recherche-ug.js` : menu ⋯ de la Recherche, entrées Ultimate Guitar (Android : app, message si elle ne s'ouvre pas, site ; ordinateur : site).
- `node tests/im1-import-sites.js` : IM1 (5.47) : grilles copiées sur La Boîte à chansons et Chordie (textes inventés : « Intro : Am F C G », « (bis) », titre et artiste sur deux lignes, `{c: Verse 1}`, noms de parties sans deux-points) et sous-pages du guide Premiers pas (UG, BAC, Chordie). Captures dans `CAP` (`/tmp/im1`).
- `node tests/co2c-publier-perso.js` : CO2c (5.66) : « Publier dans l’officiel » depuis ma version perso (super admin, émulateur Firebase) : chanson entière puis passages choisis, ctb, historique, journal, absent pour un compte normal ; 5.73 : version perso identique devenue suivie, gardée si des passages diffèrent, fenêtre « Versions identiques » (Suivre, Garder), enregistrement remis à l’identique. Captures dans `CAP` (`/tmp/co2c`).
- `node tests/ap1-a-publier.js` : AP1 (5.97) : Administration › Catalogue › À publier (super admin, émulateur Firebase) : versions perso en trois sections (pas encore dans l’officiel, différentes, identiques repliée), nombre dans l’onglet, tri retenu, filtre « sans ce tag » (fenêtre Choisir des tags, ⇄ du panneau, recherche normale), Différences puis Publier des passages, Publier une chanson entière, Suivre une version identique, ouvrir une chanson et revenir ; Choisir plusieurs (Publier, Écarter, Remettre, retour quand la chanson change), avertissement « l’officielle a changé depuis ta copie », Remplacer l’officielle par ma version. Mêmes prérequis que `co2c-publier-perso.js`. Captures dans `CAP` (`/tmp/ap1`).
- `node tests/oc1-accords-facultatifs.js` : OC1 (5.65) : accords facultatifs entre parenthèses ou entre crochets (seul sur sa ligne, en tête ou en fin de ligne, groupe « ( Em F ) », grille, groupe à cheval sur deux mesures), paroles avec crochets gardées, ChordPro aller-retour, transposition, liste des accords sans doublon, rendu plus discret, « (Facultatif) » dans le choix d’accord et la case de grille. Texte inventé. Trois tailles, captures dans `CAP` (`/tmp/oc1`).
- `node tests/lm1-deplacer-liste.js` : LM1 (5.59) : déplacer une liste vers un autre espace (menu ⋯ de la liste) : Perso → groupe (chanson perso copiée), groupe → groupe (chansons absentes copiées), groupe → Perso (rien de copié), suivi chez une autre membre, pas d'entrée pour une Lectrice. Vraies règles, mêmes prérequis que `ad2-copier.js`. Captures dans `CAP` (`/tmp/lm1`).
- `node tests/es1-synchro.js` : synchro avec l'émulateur Firestore (perso, deux groupes de test, renvois
  perso, adaptation, listes par famille, paquets). Lancer d'abord l'émulateur, dans `tests/emulateur` :
  `firebase emulators:start --only firestore,auth --project demo-melod` (firebase-tools 15 avec Java 21,
  ou 16 avec Java 25). `open.rules` ouvre tout ; avec `firestore.rules` à la place, la partie perso doit
  passer aussi (`ONLY_ME=1`). Le test accepte lui-même chaque compte (`access/{uid}`, ES2).
- `node tests/es2-regles.js` : règles Firestore 5.0 (specs 5.0, § 3.4 et 4) : chaque ligne du tableau des
  rôles, demande d'accès, compte en attente, refusé, exclu, groupe supprimé, catalogue, boîte de réception,
  journal, super admin. Charge `firestore.rules` dans l'émulateur.
- `node tests/es2-acces.js` : l'app avec les vraies règles : demande d'accès, Plus › Administration
  (pastille, Accepter, Retirer), découverte de deux groupes, Lecteur (éditeur en lecture seule, modification
  reprise), Éditeur (pas de suppression), Détails techniques réservés. Captures dans `CAP` (`/tmp/es2`).
- `node tests/tg1-tags.js` : TG1 (5.76) : tags perso : fenêtre Tags (créer, cocher, Entrée), pastilles de l'en-tête et de la recherche (masquables), couche perso, filtre Avec un tag / Sans tag, tags et familles (Au moins un / Tous), pastilles actives, Tout effacer, tags sur plusieurs chansons (recherche, liste), page Mes tags (5.83 : chercher ou créer, glisser les tags et les familles, replier, page d’un tag avec ses chansons, retirer et Annuler ; couleur, renommer, fusionner, supprimer), fusion à trois des définitions. Trois tailles, captures dans `CAP` (`/tmp/tg1`).
- `node tests/tg2-ancienne-version.js` : TG2 (5.96) : tags disparus à cause d’un appareil resté sur une version d’avant les tags : la 5.75 renvoie les réglages du compte sans tgDef ni tgFam (vrai acctClean lu dans l’historique git) ; un appareil qui a encore les tags les garde et les renvoie une fois (tgv), sans répondre sans fin ; un appareil déjà vidé ne renvoie rien puis les retrouve ; vraie suppression (tgv) et tag créé sur une 5.76–5.95 toujours suivis ; pas de synchro depuis une version périmée (version publiée lue dans `sw.js`, connexion pas lancée, réseau Firestore coupé). Sans serveur (envoi simulé).
- `node tests/pl1-replier.js` : PL1 (5.20), panneaux rétractables de Compte et groupes et de la page d’un groupe (état retenu, pastille). Captures dans `CAP` (`/tmp/pl1`).
- `node tests/pf1-polices-couleurs.js` : PF1 (5.22), Plus › Apparence › Polices et Couleurs en sous-pages (3 tailles) : réglages déplacés, choix pris, retour (bouton et appareil) vers Apparence. Captures dans `CAP` (`/tmp/pf1`).
- `node tests/gs1-chansons-groupe.js` : GS1 (5.25), page d'un groupe › Chansons du groupe (3 tailles) : carte, liste limitée au groupe, pastilles d'origine, recherche, ouverture, retour. Captures dans `CAP` (`/tmp/gs1`).
- `node tests/pv1-pastilles.js` : PV1 (5.21), Plus › Apparence › Pastilles de la recherche (3 tailles) : la page, le masquage réellement à l’écran dans la recherche, résultats inchangés, retour (bouton et appareil) vers Apparence ou la Recherche, réglage retenu. Captures dans `CAP` (`/tmp/pv1`).
- `node tests/es3-groupes.js` : Plus › Compte et groupes avec les vraies règles : créer un groupe, inviter,
  changer un rôle, retirer, renommer, page d'un éditeur sans boutons d'admin, sélecteur d'espace de la recherche
  (filtre, choix retenu, barre en bas). Captures dans `CAP` (`/tmp/es3`).
- `node tests/ad1-versions.js` : AD1 (specs 5.0, § 5.2, 5.3, 6.1) avec les vraies règles, deux groupes (Éditrice
  dans l'un, Lectrice dans l'autre) et deux appareils : tableau 5.2 ligne par ligne, recherche une ligne par
  famille (« N versions »), étiquette et menu des versions, navigation de liste, « Enregistrer dans … » et sa
  flèche, adaptations perso (depuis un groupe, depuis l'officiel), adaptation de groupe, fusion avec la version de
  la cible, Lecteur, chanson verrouillée, Dupliquer, unicité `fam__espace` entre deux appareils. Captures dans
  `CAP` (`/tmp/ad1`).
- `node tests/ad2-copier.js` : AD2 (specs 5.0, § 5.4, 6.2 à 6.6) avec les vraies règles, Max Admin de deux groupes :
  Copier vers… (menu ⋯, « déjà dans », Voir les différences), Suivre (renvoi perso seulement depuis la 5.24,
  rechargement, envoi en ligne), Revenir à la version suivie (avec et sans confirmation, historique gardé), Provenance,
  déplacement de 300 chansons avec interruption et reprise, entrées indisponibles des listes (sans copie de
  groupe), renvoi perso devenu adaptation quand l'originale est supprimée en ligne, copie proposée pour
  une liste de groupe. Dure environ 3 minutes. Captures dans `CAP` (`/tmp/ad2`).
- `node tests/ad3-propositions.js` : AD3 (specs 5.0, § 7.1 à 7.4) avec les vraies règles, deux comptes (Lectrice dans
  Chorale, Éditrice dans Quartet) : signal et Récupérer des éléments sur une adaptation perso d'une chanson de groupe
  (base lue dans l'historique en ligne de la source), proposition d'une Lectrice acceptée en entier (son adaptation
  redevient suivie), en partie (Choisir des passages), refusée avec un message, « Propositions · N » de la page du
  groupe, boîte de réception (bandeau, effacée une fois vue), invitation. Captures dans `CAP` (`/tmp/ad3`).
- `node tests/vg1-groupes.js` : VG1 (specs 5.0, § 8.3 à 8.5) avec les vraies règles, trois comptes et trois groupes :
  quitter (Avant de partir, copies dans Perso, seule sa clé disparaît), propriétaire qui ne peut pas quitter,
  réintégration (copies identiques signalées puis retirées), exclusion constatée à la synchro (copie proposée,
  ménage, raison dans les listes), rien d'effacé hors ligne, transfert de propriété, suppression en deux temps
  d'un groupe de 1 100 chansons (interrompue après le premier lot, reprise au redémarrage, document du groupe
  effacé en dernier), membre qui garde une copie ; chansons perso et officielles intactes. Dure environ
  3 minutes. Captures dans `CAP` (`/tmp/vg1`).
- `node tests/cp1-compte.js` : CP1 (specs 5.0, § 9.2 à 9.4) avec les vraies règles : connexion par lien e-mail (codes lus
  dans l'émulateur d'authentification), question de la première connexion acceptée (rien d'écrit sous `users/{uid}`
  si Non), activation (consentement, fusion avec une copie en ligne existante, profil), désactivation avec
  effacement par lots interrompu puis repris au redémarrage, en ligne seulement refusé sans synchro perso, accès
  retiré (groupes effacés, perso intact), deuxième compte sur le même appareil, compte déjà synchronisé avant la
  5.02. Captures dans `CAP` (`/tmp/cp1`). Les autres tests activent la synchro perso d'office (`psCheck` remplacé
  dans leur `signIn`).
- `node tests/o1-groupes.js` : mode « en ligne seulement » étendu aux groupes et au catalogue (specs 5.0, § 9.4 ;
  § 10.1 pour le catalogue en mode Complètes), sans émulateur : stockage mixte par élément dans chaque mode
  (groupes seulement, tout, Complètes sans le catalogue), chansons gardées (listes, renvois, ouvertes ces 30 jours),
  bases et copies en ligne en mémoire, meta › cloud filtrée, file d'envoi, bascules aller et retour.
- `node tests/o1-groupes-synchro.js` : le même mode avec l'émulateur et les vraies règles : passage en ligne seulement
  sans synchro perso (récapitulatif), groupe relu en entier, chansons gardées sur le disque, suppression en ligne
  d'une chanson gardée suivie (jamais renvoyée), modification envoyée, ouverture sans serveur. Captures dans `CAP`
  (`/tmp/o1g`).
- `node tests/co2a-admin.js` : CO2a (specs 5.0, § 10.3, 10.4, 4 D16) avec les vraies règles : onglets de l'Administration, compte
  en détail (profil, chansons et listes lues sans rien garder sur l'appareil, historique, renvoi), groupes (liste complète
  pour le super admin, membres, contenus), secours (changer le propriétaire, supprimer en deux temps), règles (journal
  illisible pour les autres, faux auteur refusé), écritures du journal par l'app (groupe créé, rôle, exclusion, transfert,
  groupe supprimé), Journal par lots de 50, hors ligne. Captures dans `CAP` (`/tmp/co2a`).
- `node tests/co1-catalogue.js` : CO1 (specs 5.0, § 7.3 et 10.1) avec les vraies règles, trois comptes (Max super admin,
  Edith Lectrice de Chorale et propriétaire de Quartet, Lucie sans groupe) : catalogue synchronisé pour tout compte
  accepté, écriture refusée, propositions au catalogue (adaptation perso acceptée en entier, nouvelle chanson ajoutée
  avec sa créatrice et devenue renvoi, chanson de groupe et « Remplacer… »), règle « admin du groupe », refus avec
  message, journal, accès retiré. Captures dans `CAP` (`/tmp/co1`).
- `node tests/co2b-catalogue.js` : CO2b (specs 5.0, § 10.2 à 10.4) avec les vraies règles : Administration › Catalogue
  (propositions, chansons, recherche, versions en ligne, restauration journalisée, provenance), Déplacer vers Officiel en
  masse depuis une liste (ctb, renvoi perso, liste et favori gardés), Copier vers Officiel, Publier au catalogue depuis la
  bibliothèque d'un compte (chanson entière, puis passages choisis) et depuis un groupe, notifications, journal.
  Captures dans `CAP` (`/tmp/co2b`).
- `node tests/ub1-chansons-utilisateur.js` : UB1 (specs 5.11, § 2 et 5) avec les vraies règles : page « Chansons de … » du
  mode administration sur un compte de 300 documents (paquets à jour puis 10 changés) : lectures comptées à l'ouverture,
  à la réouverture, après Actualiser, sans paquets ; chaque pastille et chaque filtre (nombres justes) ; tri, recherche ;
  listes (chanson liée, introuvable) ; compte sans sauvegarde, en attente, refusé ; groupe ; hors ligne ; rien dans
  `S.songs` ni IndexedDB. Captures dans `CAP` (`/tmp/ub1`).
- `node tests/ub2-lecture-seule.js` : UB2 (specs 5.11, § 3) avec l'émulateur et les vraies règles : chanson d'un compte
  ouverte en lecture seule dans la vue Chanson (étiquette, ligne de sa couche perso, +2), aucune entrée retirée visible
  (outils, volet, menu ⋯, menu de l'étiquette, clic droit), chaque action retirée refusée, tous les outils et les
  raccourcis touchés, versions en ligne, provenance, comparer ; IndexedDB, `S.songs`, `S.hist`, `S.tabs`, file d'envoi
  et écritures inchangés, retour au même défilement ; Quitter pendant une visite ; chanson vide ; Publier au catalogue
  depuis la vue ; chanson d'un groupe. Captures dans `CAP` (`/tmp/ub2`).
- `node tests/ub3-comparer.js` : UB3 (specs 5.11, § 4) avec l'émulateur et les vraies règles : comparer avec la source en
  page (ni fenêtre ni croix, « ‹ Sa chanson » dans le bandeau), différences contre la source aujourd'hui puis contre la
  version de départ (une seule lecture, gardée en mémoire), version de départ disparue (bascule grisée), comparer
  avec le catalogue, Publier des passages en page jusqu'à l'écriture dans Officiel, retour de l'appareil, changement
  d'onglet ; l'app normale ouvre toujours le comparateur et la fusion en fenêtre ; tablette et ordinateur. Captures
  dans `CAP` (`/tmp/ub3`).
- `node tests/ub4-comparateur-page.js` : UB4 (specs 5.11, § 4.2), sans émulateur : comparateur, liste de chansons et fusion en page
  (`#v-cmp`) sur trois tailles, retour (bouton, Échap, retour du navigateur sans entrée en trop), changement d'onglet avec la
  question, fusion qui va au bout, fusion ouverte depuis l'éditeur. Captures dans `CAP` (`/tmp/ub4`).
- `node tests/ol1-lectures.js` : OL1 (specs 5.5, § 6) avec les vraies règles : lectures du démarrage par espace (catalogue de
  700 chansons, groupes de 300 et 100, perso de 50) en mode « tout sur l'appareil » et « en ligne seulement » (passage,
  réouverture, 60 changements, nouvel appareil), copie compressée `oc:{lb}`, paquets refaits au-delà de 50 changements et
  après une copie en masse, Lecteur ajouté à un groupe, compte tout juste approuvé, déconnexion, écran déconnecté (adresse
  e-mail, « Utiliser l'app sans compte » avec une modification en attente). `MESURE=1` : chiffres seuls. Dure environ
  3 minutes. Captures dans `CAP` (`/tmp/ol1`).
- Ces tests demandent `@firebase/rules-unit-testing` et `firebase` (npm, hors du dépôt :
  `NODE_PATH=…/node_modules`). Après eux, l'émulateur garde `firestore.rules` : pour relancer
  `es1-synchro.js`, recharger `open.rules` (redémarrer l'émulateur).
- `node tests/sup1-espace-suppression.js` : SUP1 (5.28) : confirmation de suppression qui nomme l'espace (Perso ou groupe) quand il y en a plusieurs, texte d'origine sans groupe. Groupe simulé, téléphone et ordinateur. Captures dans `CAP` (`/tmp/sup1`).
- `node tests/li1-etiquette-liste.js` : LI1 (5.27) : étiquette du groupe après le nom des listes (Mes listes, nom long, titre d'une liste ouverte), 3 tailles, groupe simulé, captures dans `CAP` (`/tmp/li1`).
- `node tests/as1-ajouter-chansons-page.js` : AS1 (5.29), « Ajouter des chansons » d’une liste en page (3 tailles, barre en haut et en bas sur téléphone) : filtres, ajout et retrait, écart fin de liste / barre, retour (bouton de l’app et de l’appareil) à la liste dès le premier appui. Captures dans `CAP` (`/tmp/as1`).
- `node tests/cmp-fenetre-derriere.js` : une page de comparaison ouverte depuis une fenêtre (proposition, copier…) est seule à l'écran ; un seul retour rouvre la fenêtre (3 tailles, sans émulateur).
