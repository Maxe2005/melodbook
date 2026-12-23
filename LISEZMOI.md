# Mélod’Book

Application de partitions et grilles d'accords pensée pour le piano.

Une application de grilles d'accords **qui t'appartient** : tout le code est dans ce dossier,
et tes chansons sont enregistrées **sur ton téléphone** (base IndexedDB du navigateur).
Aucun compte, aucun serveur, aucune dépendance à Claude.

## Contenu du dossier

| Fichier | Rôle |
|---|---|
| `index.html` | Toute l'application (interface + code), sans bibliothèque externe |
| `sw.js` | Fait marcher l'app hors connexion |
| `manifest.webmanifest` | Permet de l'installer comme une vraie app (icône, plein écran, menu Partager) |
| `icon*.png`, `icon.svg` | Icônes |

## Mettre l'app en ligne (gratuit, une seule fois, faisable depuis le téléphone)

Pour s'installer sur l'écran d'accueil et marcher hors ligne, l'app doit avoir une adresse web.
Le plus simple est **GitHub Pages**, qui est gratuit et permanent. Seul le code y est publié : tes chansons restent sur ton téléphone.

1. Crée un compte gratuit sur github.com.
2. Crée un nouveau dépôt (*New repository*), par exemple `melodbook`, en **Public**.
3. *Add file → Upload files* : envoie tous les fichiers de ce dossier (décompressé), puis *Commit changes*.
4. *Settings → Pages* : Source = *Deploy from a branch*, branche `main`, dossier `/ (root)`, puis *Save*.
5. Une à deux minutes plus tard, l'app est disponible à l'adresse `https://TON-PSEUDO.github.io/melodbook/`.

## L'installer sur le téléphone (Samsung A56 / Chrome)

Ouvre l'adresse dans Chrome, puis **⋮ → Ajouter à l'écran d'accueil → Installer**.
L'app s'ouvre alors en plein écran et fonctionne sans connexion.
Elle apparaît aussi dans le menu **Partager** d'Android : depuis UG, tu peux partager une page vers « Mélod’Book ».

## La partager avec des amis

Envoie-leur l'adresse (onglet **Plus → Partager l'app**). Chacun a son propre Mélod’Book sur son téléphone.
Pour envoyer une chanson : ouvre-la, puis **⋯ → Partager la chanson**. Ton ami l'ouvre avec **Ajouter → Ouvrir un fichier**.

## Sauvegardes

Va dans **Plus → Sauvegarde → Exporter**. Tu obtiens un fichier `.json` avec toutes tes chansons et listes,
que tu peux réimporter ici ou sur un autre appareil. Fais-le régulièrement, par exemple sur ton Drive.
Le bouton « Protéger mes données » demande au navigateur de ne jamais vider l'espace de l'app.

## Modifier le code

Tout est dans `index.html`. Après une modification, change `VERSION` dans `sw.js`
(par exemple `melodbook-2.1`) pour que les téléphones récupèrent la nouvelle version au prochain lancement.

## Format texte des chansons (mode « Texte » de l'éditeur, fichiers .cho)

```
{title: Titre}  {artist: Artiste}  {tempo: 92}  {time: 4/4}
{youtube: https://youtu.be/xxxxxxxxxxx}

## Couplet 1 @0:25            ← partie + minutage vidéo
[Am]Le matin se lè[F]ve        ← accord juste avant la syllabe
Le soleil se lève @0:31.20     ← début de la ligne dans la vidéo (minutage importé de LRCLIB)
[Am]  [F]  [C]  [G]            ← ligne d'accords seule
> (×2)                         ← commentaire
%% Gratter doucement           ← note sur la ligne précédente
```

## Bouton « UG »

Sur Android, le bouton jaune tente d'ouvrir **directement l'app Ultimate Guitar** (`com.ultimateguitar.tabs`)
sur la recherche. Si l'app ne prend pas en charge ce lien, c'est le site qui s'ouvre. Dans tous les cas,
le titre est copié : il suffit de le coller dans la recherche de l'app.

## Pour les pianistes

Les tablatures sont ignorées à l'import. Si une grille UG indique un capo, les accords sont automatiquement transposés pour donner les notes réellement jouées.

## Parties « partition » (portées)

Dans l'éditeur : bouton **Partition** (ou ⋯ d'une partie → « Insérer une partition en dessous »).
Une ou deux portées (sol, ou sol + fa). Saisie au clavier de piano : choisis une durée, touche une note.
Accord (notes simultanées), liaison, triolet, chiffrage au-dessus, silence, note pointée.
Les portées sont enregistrées en notation ABC (bouton « Texte ABC » pour la voir ou coller une partition ABC),
affichées avec la bibliothèque libre abcjs (incluse dans l'app, dossier `lib/`, chargée au premier usage),
et écoutées au tempo de la chanson.

Dans le mode Texte de l'éditeur, une partition s'écrit entre `{start_of_abc}` et `{end_of_abc}`.

## Grilles de mesures et répétitions

Une ligne peut être de type **Grille** (solos, intros) : une suite d'accords avec leur durée en temps ou en mesures.
En mode Texte : `| Am | F . G . | C | % | x2` — une mesure par `|`, les accords d'une mesure se la partagent,
`.` prolonge l'accord d'un temps, `%` répète la mesure précédente, `x2` à la fin répète la ligne.
Une ligne de paroles peut finir par `x2`, et une partie par `## Refrain x2`.
Plusieurs lignes à la suite se répètent en bloc entre `{start_of_repeat: 3}` et `{end_of_repeat}` (menu ⋯ de la ligne › « Répéter un groupe de lignes »). Tous les ×N acceptent un nombre libre jusqu'à 99 (×6, ×12, ×24…).

## Analyse du morceau

Menu ⋯ d'une chanson › « Analyser le morceau » (ou bouton « Analyse » en mode apprentissage).

- **Tonalité** : les 24 tonalités sont notées d'après tous les accords (appartenance à la gamme, premier et dernier accord, cadences V→I, IV→I, II-V-I). La même détection sert quand le champ « Tonalité de base » est vide.
- **Suggestions** (chacune peut être appliquée ou ignorée ; une version est enregistrée avant chaque correction) :
  - accord non reconnu (« Lam », « am », « Hm »…) avec sa correction probable ;
  - accord isolé hors tonalité qui ressemble à un accord fréquent (faute de frappe probable) ;
  - parties répétées (refrains, couplets) dont un accord diffère des autres ;
  - écriture mixte ♯/♭ d'une même note ;
  - modulation probable d'une partie (repère ajouté, avec retour à la tonalité si besoin) ;
  - répétitions d'affilée (même ligne, même groupe de lignes, même partie) à regrouper en ×N ;
  - découpage d'une longue partie (paroles qui reviennent = refrain, grille qui recommence = nouveau couplet).
- **Tonalité principale** calculée sans les parties modulées.
- **Accords et degrés** : chaque accord avec son degré (I, vi, V7, ♭VII…) et sa couleur (diatonique, emprunt, hors tonalité). Si la tonalité détectée diffère de celle indiquée, les deux degrés sont côte à côte.
- **Parties modulées** : tonalité de la partie, relation avec la tonalité principale, préparation (dominante, accord pivot ou directe), cohérence, retour ou non, et leurs accords avec degrés.
- **Progressions par partie** en chiffres romains (alignés en colonnes quand deux tonalités sont comparées), avec les enchaînements connus (pop I–V–vi–IV, II-V-I, cadence andalouse…).
