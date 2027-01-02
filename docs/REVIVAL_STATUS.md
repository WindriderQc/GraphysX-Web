# Suivi de la reprise des archives

Ce suivi est tenu dans **le produit actuel**. L’archive `GraphysX` reste en lecture seule.
Le [registre structuré](revival-status.json) relie chaque découverte à ses sources,
à son implémentation, aux limites connues et aux contrôles qui la vérifient.
Les commits et descriptions de PR conservent les résultats de validation et de publication.

## ArduinoGUI · Math et PhysX Robot

Dans [Math C#](https://graphysx.specialblend.ca/?app=native-games&profile=math-csharp), choisis **Explorer la formule**. Les curseurs A, B, C et X agissent directement sur les 10 000 cubes. **C** active le déplacement libre. **N** revient aux paramètres si la formule a changé. **Studio** conserve les coefficients. [Sources de la caméra et du formulaire](NATIVE_GAMEPLAY_REVIVAL.md#formmath-et-caméra-libre)

Dans le [laboratoire PhysX Robot](https://graphysx.specialblend.ca/?app=device-lab&profile=physx-robot), **Armer la simulation** donne accès à l’angle du sonar. Le témoin A5 et le servo suivent leurs trames d’origine. Le Studio garde leur état visuel. [Broches et trames](REVIVAL_DEVICE_LAB.md#physx-robot)

## Vérification des modèles et des hôtes historiques

La recherche ciblée dans le Datalake a recensé 433 conteneurs, dont 11 avec une erreur de lecture, et 59 173 entrées dans les index lus. Les noms recherchés ont donné 20 fichiers sur disque et un membre de RAR. Le bouton `CubXBtn1.tvm` est celui de la façade. Les deux ZIP CHAYA en erreur exposent les noms `tkb00.3ds` et `tog00.3ds`. Ces résultats laissent les 33 touches internes et de sortie CubZ, les deux pivots vides de Dominus, `bush1.X` et les textures exactes dans le [registre des références ouvertes](REVIVAL_BACKLOG.md).

Les deux historiques Git locaux et la vérification des 13 sources du chargeur confirment les composants de World1, les maillages de Suzanne2 et les fichiers de Common Room. Les appels actifs recherchés restent à établir. La glissière de World1 garde sa trajectoire Web, le cycle X de BonedGate reste une étude au choix et Salle + ciel conserve son assemblage Web. [Détail des mesures et des sources](WORLD1_GATE_STUDIES_REVIVAL.md)

## CubX Atmel · réglage des horaires en 3D

[Le panneau Atmel](https://graphysx.specialblend.ca/?app=cubx&view=atmel)
reprend les flèches, le curseur, le plus, le moins et la validation.
Sélectionne un afficheur pour modifier ses chiffres directement dans la
scène. Le Web étend aux quatre horaires les actions du premier afficheur.
Le Studio conserve les horaires et les commandes 3D. [Détail des sources](CUBX_ATMEL.md#les-quatre-afficheurs-3d)

## CubX et FlightX · ciel et eau du 2 janvier 2027

Dans [CubX Atmel](https://graphysx.specialblend.ca/?app=cubx&view=atmel),
**L’accueil complet** propose Minuit, Midi et le cycle de 43,2 secondes.
Clear Night et Lost Valley se succèdent au-dessus de l’eau à Y=2,55.
Le soleil lance FlightX à la même heure. Le Studio conserve la phase
et les réglages de la surface. Les [sources de l’atmosphère](CUBX_ATMEL.md#ciel-et-eau-de-laccueil)
précisent les choix du rendu Web.

## FlightX · 2 janvier 2027

[Piloter · Atmel](https://graphysx.specialblend.ca/?app=flightx&view=source&pilot=atmel)
ouvre le vol en poursuite depuis le Studio ou le soleil de CubX. Les deux
poses C++ utilisent 10 unités/s pour W et S, calculées à partir de la
commande d’origine, du temps en millisecondes et de l’échelle 1/100.
La visite guidée reste à 18 unités/s. Sur écran tactile, ↓ et Espace
ensemble accentuent le piqué. Le Studio conserve le réglage au rechargement.
La [fiche FlightX](FLIGHTX_REVIVAL.md) détaille le calcul et la limite
du relevé direct de déplacement sous Direct3D 9.

## Atmel et RacinX · 2 janvier 2027

Sur les deux terrains de l’Impreza, P redresse la voiture sur place
et O rejoue la chute depuis l’origine. C active la poursuite du châssis.
Les [commandes et mesures](IMPREZA_REVIVAL.md#redressement-et-poursuite-des-deux-carscene)
précisent les paramètres du C++, le décalage vertical et la limite du
banc Direct3D 9. Le départ éditable reste disponible dans le Studio.

## RacinX et CarX · 1er janvier 2027

La [fiche 12](REVIVAL_CENSUS.md#archive-census-12) distingue le lancement
CarX depuis TOOLS, la scène RacinX à une Impreza et les quatre véhicules
du dépôt. Le Garage retrouve l’échange du programme TCP autonome et la
routine de matrice dans un essai local. Les [sources et les limites](IMPREZA_REVIVAL.md#carx-racinx-et-le-dépôt)
détaillent les appels actifs et commentés. Les dix constructeurs chargent
l’Impreza et les méthodes InitSound sont vides.

## Accueil ArduinoGUI · 1er janvier 2027

La [fiche 7](REVIVAL_CENSUS.md#archive-census-07) retrouve son sélecteur,
SkyX, les dix canettes texturées, les dix disques de cuivre et le panneau
incliné. Les trois captures lancent BallZ. Z bascule vers Math C# et N
revient à l’accueil. Le Studio conserve les poses et les deux triangles du
panneau. La [fiche 8](REVIVAL_CENSUS.md#archive-census-08) tient désormais
compte du constructeur MoleculeNET déjà retrouvé. Les [sources et adaptations](NATIVE_GAMEPLAY_REVIVAL.md#accueil-arduinogui)
détaillent les différences de rendu et de physique qui restent à mesurer.

## CubX, Les cinq ciels et FlightX · 1er janvier 2027

Les [54 fiches](REVIVAL_CENSUS.md) ont 85 liens vers le produit, soit 100 %
de couverture du catalogue. Chaque fiche garde au moins un écart, une
recherche ou une validation ouverte. Le [suivi des huit chantiers](REVIVAL_BACKLOG.md)
détaille le travail restant. Les lignes de ce registre ont des tailles très
différentes, du réglage d’un matériau à la recherche d’un exécutable.

**Accueil CubX Atmel → Économiseur** donne le choix entre la vue fixe du
constructeur et la balade Web. La caméra d’origine garde son angle de 5°
sur 72 appels à chacune des deux cadences testées. La rotation des cubes
reste une commande séparée. [Sources Atmel](CUBX_ATMEL.md#idle-camera)

**Les cinq ciels** reprend l’approche progressive à vitesse 2. Le passage
au panorama intervient à l’entrée dans la boîte du cube. Depuis la vue
initiale C++ vers ClearBlue, le contact survient après 1,490 s et 1,484 s
sur les deux relevés. Le départ Web dépend du cadrage actuel. La balade
cumule l’angle de CubXSolution. [Versions du sélecteur](SELECTORS_REVIVAL.md#les-cinq-ciels)
Le manifeste v3 porte les mesures. La publication de la première révision
a été interrompue avant activation car elle modifiait les octets de v2.
Le produit conserve désormais les deux adresses.

**FlightX** suit déjà l’avion comme TV3D à vitesse 1000. Les seize poses
mesurées confirment un suivi immédiat. [Mesures et empreintes](../test/fixtures/revival/tv3d-camera.json)

Pour reproduire les relevés, compiler [la sonde](../scripts/probe-archive-host.cs)
en x86 dans un dossier temporaire, avec les copies de `TV3D65.dll`,
`CubXMesh.tvm`, `Airplane.tvm` et les dépendances Direct3D9. Exécuter
`Camera.exe` avec `cubx-camera`, `sky-camera`, `sky-tour`, `sky-zoom` ou
`atmel-flight` suivi de `8` ou `28` pour la pause demandée en ms. Les tests
rejouent les temps mesurés dans le moteur. Pour le zoom, la sonde relève
les poses jusqu’à l’entrée dans la boîte de 50 unités du premier cube.

## Dominus · ObjectLibrary · 1er janvier 2027

Les **12 emplacements** sans export exact correspondent à **10 fichiers**.
Dans **Archives → Dominus → Bibliothèque**, choisir ArcheChinois ou
SpaceControlTower puis **Cadrer l’emplacement** pour repérer le pivot
et lire le chemin, la position et l’échelle du XML. Le Studio permet
de cadrer, modifier et sauvegarder les pivots. Les deux modèles restent
à retrouver.

TV3D confirme le seuil alpha de 128 et la duplication de Bushx1 avec
échelle héritée et positions distinctes. Le port applique le seuil aux
maillages XMESH d’ObjectLibrary. La galerie d’inspection garde son réglage.
[Fichiers et contrôles](REVIVAL_AND_UX.md#objectlibrary)

## Suzanne2 · lecture du XML V1_3 · 1er janvier 2027

Le chargeur de `bckup/Code/Scene3D` sélectionne Suzanne2 et impose
CUSTOM_MESH pour PHYSICCUSTOM. Le champ `Masse` du C++/CLI reste à zéro
quand `XmlSerializer` lit `masse="1"`. La porte et l’avion du XML sont
donc statiques. Le contrôle Newton conserve la position de la porte sur
120 pas. La course propose ce chargement par défaut, la chute de masse 1
et le cycle X comme études séparées. [Chaîne de chargement](WORLD1_GATE_STUDIES_REVIVAL.md#le-déclenchement-de-bonedgate)

**Archives → World1 · les cinq pièces TVM** ouvre un document fixe dans le
Studio. Les huit copies du plateau ont la même empreinte. Le trajet jouable
reste dans **Modifier World1**. **Common Room → Salle + ciel** montre le
dôme par l’ouverture supérieure. L’assemblage combiné est une étude Web.
[Relevés TV3D, .NET et Newton](../scripts/fixtures/world1-suzanne-room.json)

## World1, Suzanne2 et Common Room · 1er janvier 2027

Dans **Archives → World1 → Modifier World1**, les vues **Départ TVM** et
**Quai** cadrent les deux extrémités sans modifier la scène. La première
reprend la pose du plateau, la seconde le bord de Level3.TVM. Le trajet
entre les deux reste une adaptation. Dans Suzanne2, le maillage TV3D de
BonedGate retrouve ses 296 sommets, ses normales et son décalage local
Z de −3,5. L’essai de masse 1 reprend le calcul d’inertie du C++. Le
déclenchement du cycle X reste une option Web. [Sources et contrôles](WORLD1_GATE_STUDIES_REVIVAL.md)

**Archives → Common Room → Ciel** ouvre les six groupes de sky.tvm avec
leurs trois DDS. Le Studio conserve les deux composants et la vue choisie.
La salle et le ciel ont leurs propres fichiers. Leur assemblage historique
reste à retrouver. [Géométrie et contrôles](REVIVAL_AND_UX.md)

## Pistes BallZ · neuf descentes jouables · 1er janvier 2027

**Archives → Pistes BallZ** propose un départ direct sur chaque maquette.
**Voir le départ de la série** sélectionne les terrasses. Après la combe,
les marches et le slalom viennent la flèche, le tunnel, le puits, les
lacets et les passerelles. Les [neuf défis Web](BALLZ_DESCENTS.md)
gardent chacun leur chrono et leur record. Les vues d’origine et le
banc physique RacinX restent disponibles séparément.

## Mondes XML et ObjectLibrary · 31 décembre 2026

Le Studio reprend le relevé des positions de `SceneBuilder.cpp`. Les
19 enregistrements de MyWorld, MyWorld Copy et TestWorld et les 61 de la
grille ObjectLibrary peuvent être exportés et relus dans leurs formats.
Chaque transfert est annulable. Les trois lignes Bushx1 conservent leurs
positions indépendantes. Les deux modèles de bâtiment et bush1.X restent
à retrouver. [Commandes et sources](XML_WORLDS_REVIVAL.md)

## FlightX · courses au-dessus du garage

[Les tremplins](https://graphysx.specialblend.ca/?app=flightx&mode=ramps)
font alterner virages et changements d’altitude entre dix portes.
[Les crêtes](https://graphysx.specialblend.ca/?app=flightx&mode=ridge)
suivent le relief de RacinX en treize passages. Chaque parcours a son
record local. Les deux courses Web utilisent le biplan TVM et restent
éditables dans le Studio. Les portes, le pilotage et les règles sont
décrits dans [les modes de vol](FLIGHTX_MODES.md).

## FlightX · départ depuis CubX du 30 décembre 2026

Le soleil de l’accueil Atmel ouvre directement le vol du biplan dans le
Studio. La [poursuite Atmel](FLIGHTX_REVIVAL.md) reprend la position et la
cible relatives à l’avion. Le suivi est instantané sur le Web et le recul
augmente en portrait. Les tracés de course C++ restent à confirmer.

## CubX · accueil Atmel du 30 décembre 2026

**L’accueil complet** relie le cube SYSTEM aux trois émetteurs
d’Explosion1.TVP au soleil. **Bloc-notes** donne accès aux 50 plaques en
marbre et au bouton 3D. Les plaques et les émetteurs passent au Studio.
La rotation d’attente suit les trois axes du C++ à 20°/s. La caméra
d’inactivité propose aussi une balade Web. [Sources, contrôles et limites](CUBX_ATMEL.md#system-et-bloc-notes).

## BallZ2015 · premier banc jouable du 30 décembre 2026

**Archives → BallZ2015 · le premier banc C++ → Tester le jeu** ouvre la
session libre. Chaque anneau ramassé marque un point. La plaque Finish
compte les tours et renvoie la bille au départ en conservant le score.
Les anneaux ajoutés dans le Studio entrent dans le jeu au prochain départ.
Les essais Anneau, Glissière, Finish et Bois permettent de reproduire les
contacts. Le cube TestKinematic, le trajet blanc de l’avion et le cycle
ClearNight / SkyX de 43,2 s sont visibles dans le Studio. Le premier
constructeur charge Anneaux.xml et la sauvegarde suivante utilise
Suzanne1.obj. Le tour continu de contrôle utilise un anneau et une plaque
replacés sur une copie de travail. [Sources, commandes et adaptations](BALLZ2015_EARLY_REVIVAL.md#jeu-libre).

## Bibliothèque ObjectLibrary et banc BallZ2015 du 23 décembre 2026

**Archives → Dominus → Bibliothèque** affiche 49 objets sources sur les
61 lignes XML. Lamp.TVM est retrouvé avec ses 1 875 sommets, 3 567 triangles
et cinq matières, dont deux translucides. **Avec variantes** affiche 59
emplacements avec la carte mère 3DS détaillée et texturée, l’étude fountain
et sept plantes de Dominus, ainsi que valve_handle.obj et ses trois textures
du Pipe Set 01. Douze exports exacts restent à établir et seuls deux
emplacements demeurent vides dans la vue étendue. La vanne conserve le
crédit archangelstudio et sa [licence CC BY-NC-ND 3.0](https://creativecommons.org/licenses/by-nc-nd/3.0/).
[Manifeste et cheminements](REVIVAL_AND_UX.md#objectlibrary).

Sur **BallZ2015 · le premier banc C++**, on peut suivre la bille, marquer
sa position actuelle dans le brouillon et télécharger Anneaux.xml. Les
nouveaux points s’éditent et s’enregistrent dans le Studio. La commande
reprend le relevé fait par R dans le C++.
[Source et export](BALLZ2015_EARLY_REVIVAL.md#relevé-des-anneaux).

L’atelier orbital Scene3D et les deux Suzanne utilisent la même dérivation
alpha des nuages StockRoom que Voie Lactée et le premier banc BallZ2015.
Leurs planètes restent aux poses statiques du constructeur Scene3D.
[Atelier](SCENE3D_EDITOR.md).

## Les assemblages Slide 1A et RacinX

Dans **Archives → Pistes BallZ**, choisir **Slide 1A** ou **BallZ Track 1**,
puis Assemblage d’époque. Le Studio ouvre deux documents indépendants.
Le constructeur `Yanik C++ BCKUP/BallZ.cpp` charge Slide1a.tvm, `Ball.cpp`
charge Ball.tvm avec une position initiale nulle et `Level.cpp` crée les
cent sphères temporaires. La piste garde sa position `(0,-5000,0)`.

`RacinX/3DScenes.h` crée BallZTrack1.tvm à l’origine et les cent modèles
Ring.tvm à `(10i,-397,10i)`, à l’échelle 0,25. `CLBallZ.cpp` crée la coque
et la bille interne à `(-20,310,225)`, de masse 50 chacune, avec une opacité
de coque de 0,5 et une échelle interne de 0,8. Le ciel Clearblue est repris.
Le suivi natif utilisait le décalage `(25,100,30)` et un frustum de 45°.
La visite utilise une composition éditable et un cadrage ajusté.
`UpdateScene` est vide et ses commandes sont commentées.

**Banc physique ↗ Studio** ouvre aussi l’assemblage RacinX en unités
natives. Les deux billes restent deux corps indépendants de masse 50 et
les 101 objets de masse nulle utilisent des enveloppes convexes. Les
appels de `RacinX/3DObject.cpp` établissent les colliders et
l’amortissement 0,00001. `Area.cpp` et `Global.cpp` établissent la gravité
de -9,800908285 et l’activation du moteur physique. **Suivre la bille**
utilise la translation de la coque, le décalage réfléchi et le frustum de
45°. L’essai Rapier garde le pas actuel et place les colliders des anneaux
aux poses visibles, car `SetRingPos` écrit directement les meshes dans
l’ancien code. Le contact de départ des deux enveloppes concentriques
et la durée des pas ne sont pas encore mesurés dans TV3D.

Les six paires de médias de `cpp/Release/Media` et `BallZ 2011/Release/Media`
sont identiques octet pour octet. Le manifeste de
[sources et poses](../src/content/legacy-ballz-hosts.json) épingle dix fichiers
de code, les médias appariés et les écarts des modèles compacts conservés.
Le Ring.tvm réutilise la conversion à origine native d’Impreza. Les deux
maillages compacts de la bille ont les mêmes indices natifs et un écart de
position maximal inférieur à 0,00051 unité par composante.

## L’assemblage de Slide 1 Atmel et les nuages d’origine

**Archives → Pistes BallZ → Repères Atmel** retrouve les cent sphères jaunes
de `Anneau.cpp`, de rayon 20, aux positions `(10i, 100-i, 10i)` de `Level.cpp`.
Leur groupe partage le repère de présentation de Slide 1 et de la bille. Les
repères sont placés à plus de 4 900 unités au-dessus du haut de la piste. Le
cadrage initial permet de les inspecter, puis Tout cadrer montre l’ensemble.
Le [manifeste version 3](../public/assets/ports/archive-ballz-tracks-v3.json)
ajoute les références Atmel. Les deux manifestes déjà publiés conservent leurs
octets et leurs URL immuables.
Dans l’essai de chute, Suivre la bille utilise le décalage `(0, 350, 300)` de
`Area.cpp`, converti à l’échelle Web, avec un lissage actuel. Le HUD affiche les
trois composantes de vitesse en unités source par seconde de simulation Web.
La branche `RotBack` (S) était la seule à appliquer l’impulsion accumulée par
les commandes. Les fichiers sources n’attestent aucune règle de collecte pour
ces repères. Ils restent des objets éditables et se sauvegardent dans le Studio.

Les deux compositions de **Voie Lactée** et **BallZ2015 · le premier banc C++**
utilisent la couverture de `StockRoom/Galaxy/EarthCloudsLowRes.png` (2048 × 1024).
Chaque valeur de gris devient un alpha, avec des pixels RGB blancs. Les zones
sans nuage laissent apparaître la carte de la Terre. Le PNG dérivé, sa recette
et les empreintes source/rendu sont consignés dans le
[manifeste](../scripts/fixtures/prototypes/archive-cloud-alpha.json). Le fichier
`EarthCloudsMapHigh.png` demeure à retrouver et le mélange couleur TV3D de 2017
est approximé par le mélange alpha Web.

## Le premier banc C++ et le pivot de BonedGate

La révision Archive/bckup/3DScenes.cpp retrouve les deux cubes de
référence, la plaque Finish, huit flyers, les grandes piles, AirplaneLP
et les cinq planètes aux poses de 2015. Le banc ouvre dans le Studio.
Le Corridor TVM est une étude indépendante de 12 triangles. Suzanne2
utilise le média à origine native qui conserve le décalage GateBlock sous
la pose XML. La recherche additionnelle confirme le chargeur dynamique,
les deux enums et les appels commentés. Le trajet d’époque de World1 et
le déclenchement de BonedGate restent indéterminés.
[Sources et composition](BALLZ2015_EARLY_REVIVAL.md).

## Le constructeur des acteurs de BallZ2015 et deux compositions retrouvées

La sauvegarde BallZ2015.bckup lance réellement Gate1.x au démarrage et crée
CubXScreensaver.tva à l'échelle 0,1. Les deux acteurs rejoignent la scène
BallZ2015, avec la cadence TV3D mesurée de 24 clés/s et l'arrêt à la dernière
pose de Gate1 après 10,375 s. Les 96 sommets locaux relient Gate1, DoorGate,
BonedGate et BonedGateBody. Le cycle distinct de BonedGate a aussi été
mesuré dans le moteur source. Le déclenchement de cette variante dans Suzanne2
reste adapté. Les huit objets du Suzanne1.xml V1_0 ouvrent dans le Studio.
Level1.TVM de BallZ2015 rejoint les pistes d'origine avec ses 23 matières et
trois textures. Les deux autres exports levelhole reprennent exactement les
528 triangles du maître World1. Les contrôleurs d'ascenseur retrouvés utilisent
deux trajets distincts dont le lien avec les pièces World1 reste indéterminé.
[Sources et mesures](BALLZ2015_ACTOR_LEVEL_REVIVAL.md).

## Atelier Scene3D

[La scène d’entrée de l’éditeur](SCENE3D_EDITOR.md) réunit les planètes,
le damier et le cube physique avec son relief PPL. Le Studio ajoute des fichiers
SceneNET à la scène ouverte en une opération annulable. Les axes et les collisions
sont des outils de visualisation temporaires.

## L'assemblage de World1 et les trois études Blender de Suzanne

Les 528 triangles de Level3.TVM se répartissent exactement entre les cinq TVM
séparés. World1 retrouve les deux ouvertures réellement décalées, les matériaux
du maître et les collisions des pièces. Le trajet de l'ascenseur est adapté entre
sa pose source et le quai du core. La chaîne Scene3D conservée utilise le
maillage physique de BonedGate sans appel actif de l'animation. Le profil
Suzanne2 offre une étude optionnelle du cycle X. Scene1.blend1, Scene1.blend et
Scene2.blend retrouvent leurs 32 placements, 15 médias et 552 positions de
mouvement dans [Les portes de Suzanne](https://graphysx.specialblend.ca/?app=gate-studies).
[Sources, assemblage et tests](WORLD1_GATE_STUDIES_REVIVAL.md).

## StockRoom, BonedGate et World1

Les cinq documents de l’éditeur SceneNET ouvrent leurs 28 objets actifs depuis
Mondes XML, et leur import utilise les modèles X à leur pivot. Suzanne2 retrouve
les 200 clés de la porte BonedGate. Les six TVM de World1 retrouvent leurs
neuf groupes de matériaux, ainsi que les images wood.jpg et Slide3.png du terrain.
Le modèle visible de l’ascenseur suit son déplacement physique.
[Sources, adaptations et reproduction](STOCKROOM_SCENES_REVIVAL.md).

## Tour arcade

[Les trois coupes](https://graphysx.specialblend.ca/?app=arcade) réunissent
21 épreuves dans sept jeux Web. Les records existants comptent. Dans Rebond,
le record d’échange ne prouvait aucune victoire. L’écart de buts est désormais
conservé après une victoire solo hors Studio. Voir [les objectifs](REVIVAL_AND_UX.md).

## Three.js Playground · Sillage

[Sillage](https://graphysx.specialblend.ca/?app=sillage) propose trois vols de difficulté croissante.
Dirige le biplan avec les flèches ou glisse sur le ciel. Vise le centre des portes et maintiens
Maj ou Turbo pour gagner du temps. Les portes roses bougent. Chaque parcours a son record.
Le Studio sauvegarde les portes déplacées. Les essais y restent hors classement.
Le [Playground](https://graphysx.specialblend.ca/?app=playground) garde sa démonstration d’origine.
Voir [les sources et les règles Web](REVIVAL_AND_UX.md), `test/sillage.test.mjs` et `scripts/smoke-sillage.mjs`.

## Unity Arena · Rebond

[Rebond](https://graphysx.specialblend.ca/?app=rebond) se joue en cinq buts
contre la machine ou à deux sur le même écran. Déplace la raquette turquoise
avec les flèches ou en glissant en bas du terrain. Le deuxième joueur utilise
A/D, Q/D ou le haut de l’écran. Le Studio conserve le mode et les positions
de départ sur l’axe X. La visite de 2017 reste accessible séparément.
Le [jeu Web et ses limites](REVIVAL_AND_UX.md) sont couverts par
`test/rebond.test.mjs` et `scripts/smoke-rebond.mjs`.

## ObjectLibrary · Duo

[Duo](https://graphysx.specialblend.ca/?app=duo) réunit 18 modèles
Dominus de la grille ObjectLibrary. Les trois plateaux proposent quatre,
six puis huit paires. Chaque carte présente un objet sous un angle
différent de son double. Le mélange et les règles sont des créations Web.

En solo, le record compte les essais. À deux sur le même écran, le joueur
qui trouve une paire marque un point et garde la main. Le Studio conserve
la disposition des modèles et le mode de jeu. Renommer une carte ne change
pas la paire, qui dépend de la ressource 3D. Les tests Studio laissent
les records intacts. La bibliothèque historique garde son accès séparé.

## Common Room · Décale

[Décale](https://graphysx.specialblend.ca/?app=decale) reprend les 25 cases
du sol de la salle TV3D. Le robot bleu pousse une caisse à la fois vers
les cercles verts. Les dix tableaux se résolvent en 2 à 41 pas au minimum.
L’indice recherche le plus court chemin depuis la position actuelle.
Le joueur peut annuler ses coups et améliorer son record sur chaque tableau.

Dans le Studio, déplacer un groupe de pièces de 5 unités sur X ou Z décale
son emplacement d’une case. Tester une variante modifiée laisse les records
du jeu intacts. Les règles et les dix configurations sont des créations Web.
La salle et le ciel restent accessibles dans les Archives.

## Voie Lactée · Fronde

Dans [Fronde](https://graphysx.specialblend.ca/?app=fronde), règle l’angle
et la puissance de la sonde, puis lance-la à travers les balises dorées
jusqu’au portail turquoise. La gravité courbe le trajet. La prévision se
raccourcit après Vénus et la trace du dernier tir permet de corriger le suivant.

Les cinq missions vont de la Lune au passage entre trois mondes. Chacune
a son record local. Dans le Studio, les champs d’attraction sont indépendants
des astres. Pour déplacer les deux ensemble, sélectionne les deux objets.
Les essais d’une sauvegarde laissent les records du jeu intacts.

Ces parcours sont une création Web. La [provenance](REVIVAL_AND_UX.md#voie-lactée-gravity-shots)
distingue les cartes et rotations historiques des règles de tir. La scène
à cinq corps conserve son accès dans les Archives.

## Dominus · Courrier du port

Le remorqueur orange dessert trois tournées chronométrées. Les flèches ou
WASD donnent le cap, Espace accélère. Sur écran tactile, maintiens une ou deux
directions avec Turbo. La balise indique la prochaine escale. Termine chaque
livraison en revenant à l’entrepôt.

- [La baie](https://graphysx.specialblend.ca/?app=harbor&voyage=bay) relie le marché, le moulin et le phare en 45 s.
- [Les épaves](https://graphysx.specialblend.ca/?app=harbor&voyage=wreck) demande quatre escales en 55 s avec deux récifs à contourner.
- [Quart de nuit](https://graphysx.specialblend.ca/?app=harbor&voyage=convoy) ajoute deux navettes mobiles sur un trajet de cinq escales en 60 s.

Les [neuf modèles et les règles](REVIVAL_AND_UX.md#dominus-harbor) sont
réutilisables dans le Studio. Les records locaux concernent les tournées
du jeu. La [galerie historique](https://graphysx.specialblend.ca/?app=dominus)
conserve les placements du catalogue.

## Impact · La table Alien

[Les tours](https://graphysx.specialblend.ca/?app=impact&table=towers) gardent
les deux piles de l’accueil ArduinoGUI. Éjecte six pièces en une minute.
[Les bandes](https://graphysx.specialblend.ca/?app=impact&table=banks)
ajoutent deux rebords et demandent dix sorties en une minute. Sur
[Le pont](https://graphysx.specialblend.ca/?app=impact&table=bridge), vise
douze sorties en 75 secondes. Une chute de la bille termine la manche.

Ces [défis Web](REVIVAL_AND_UX.md#impact) ont chacun leur record local.
Les flèches dirigent la bille et Espace déclenche le choc. Le mode Test
du Studio rejoue la copie modifiée sans inscrire de record.

## Duels du garage

Sur [l’ovale](https://graphysx.specialblend.ca/?app=impreza&world=oval&mode=duel),
[les tremplins](https://graphysx.specialblend.ca/?app=impreza&world=ramps&mode=duel)
et [la vallée](https://graphysx.specialblend.ca/?app=impreza&world=valley&mode=duel),
le rival conduit une seconde voiture physique après trois secondes.
Le premier à passer toutes les portes dans l’ordre gagne. Le Garage
conserve les victoires chronométrées séparément des records en solo.
Le Studio recharge les deux voitures, leurs règles et le pilote Web.
Le tableau de duel reste dans le Garage. Les adversaires d’Atmel et le
code réseau RacinX restent des références distinctes.

## Les tremplins et la vallée du garage

Dans **Archives → Impreza**, les deux scènes C++ restent séparées des
essais du dépôt. [Les tremplins](https://graphysx.specialblend.ca/?app=impreza&world=ramps)
reprennent les deux cadres de terrain.dbo et la carte d’éclairage.
[La vallée](https://graphysx.specialblend.ca/?app=impreza&world=valley) ouvre le relief OBJ
à sa taille initiale. Camion, Jeep, Primera et GT4 se conduisent sur les
deux parcours. La balade reste accessible à côté du contre-la-montre Web.
[Le saut](https://graphysx.specialblend.ca/?app=impreza&world=ramps&mode=rally)
se termine en vol à la sixième porte.
[La boucle](https://graphysx.specialblend.ca/?app=impreza&world=valley&mode=rally)
ramène à la onzième porte au fond du bassin. Chaque véhicule garde son
record local par parcours. Le Studio conserve le véhicule, ses roues,
les modèles exposés, les collisions et les règles de course. Les départs et les réglages
Rapier relèvent du portage Web. Le lancement d’époque reste inconnu.
[Provenance du garage](IMPREZA_REVIVAL.md) · [Empreintes](../src/content/motor-park.json)

## Ethan et le NavMesh de BallZ18

Les deux entrées de Level01 retrouvent Ethan, ses textures, sa marche et son
animation au repos. Le personnage autonome poursuit le repère de BallAI
sur 29 polygones et 86 liaisons d'origine. Dans le profil Unity, sa capsule
Rapier peut pousser les billes et déclencher le changement de cible.
Le défi actuel garde ses contacts de course. Les deux scènes sont éditables
et sauvegardables avec le personnage dans le Studio. La reproduction exacte
du mouvement racine et des contacts PhysX reste à comparer dans Unity.
[Sources et reproduction](BALLZ18_REVIVAL.md#ethan-and-the-original-navigation-mesh).

## Atelier CubX du 20 décembre 2026

Depuis **Archives → CubZ → Atelier CubX**, les seize animations sont lisibles
image par image. On peut composer un titre avec les 36 caractères en relief
et ouvrir dans le Studio l’animation, la pose choisie ou le texte seul.
Le menu utilise huit acteurs. Aucun appel des huit autres études dans cette
version du contrôleur n’est établi. [Sources et choix de rendu](CUBX_ATMEL.md#cubx-actor-and-lettering-workshop)

## Bibliothèque et horloge du 19 décembre 2026

Dans **Archives → Dominus → Bibliothèque**, les 61 entrées de l’éditeur se
transmettent au Studio avec leur fiche d’origine. Les 48 objets visibles
partagent les 28 placements du port. Les 13 autres restent des pivots nommés.
[Sources de la grille](REVIVAL_AND_UX.md#objectlibrary)

Dans **CubZ → accueil Atmel → panneau**, l’horloge locale et l’essai des
horaires commandent les deux voyants de la scène. Le Studio conserve
l’instant visible. L’économiseur propose les six délais d’origine et
fait tourner la caméra autour du cube. [Limites de la simulation](CUBX_ATMEL.md)

## Rotation et poussée des canettes du Level 3

Le [témoin de rotation](NATIVE_GAMEPLAY_REVIVAL.md#orientation-des-canettes-pendant-les-chocs-rapides)
confirme une correction de la pose pendant les grandes rotations.
L'écart moyen d'orientation sur six chocs rapides passe de 53° à 37°
et celui de position de 0,643 à 0,436 unité. Le tour et les contacts
de la PR #249 restent qualifiés. Les différences des poussées lentes,
latérales et rasantes sont mesurées. La suite des revivals peut
progresser sans rechercher une identité complète des deux solveurs.

## Contacts simultanés bille-canettes-plateformes du 18 décembre 2026

Le [relevé détaillé](NATIVE_GAMEPLAY_REVIVAL.md#contacts-simultanés-et-durée-en-course-des-canettes)
couvre six chocs ou poussées, les épisodes actifs et les quatre contacts
prolongés du tour d'origine. La rampe de glissement s'applique également
à la paire bille-canette quand celle-ci reste portée et que tous les
points chargés glissent. La course complète retrouve 148 pas de contact,
dont 146 avec impact et support (Newton jusqu'à l'arrivée, 181 et 143).
Le rejeu fixe retrouve 127 pas sur 209. Les douze chutes de 60 secondes
conservent l'écart RMS de hauteur de 0,241 unité. Les contacts en forte
impulsion, certaines poussées, les poses et endormissements individuels
restent adaptés et mesurés.



## Contacts, acteurs et pilotage du 18 décembre 2026

- [ArduinoGUI](NATIVE_GAMEPLAY_REVIVAL.md#reprise-des-contacts-bille-canettes-après-la-pr-247) retrouve 123 pas de contact sur le tour enregistré, contre 3 dans la PR #247 et 209 dans Newton. Les douze chutes passent de 0,290 à 0,241 unité d’écart RMS des hauteurs.
- [Suzanne](NATIVE_GAMEPLAY_REVIVAL.md#rebond-de-lavion-sur-cinq-secondes) réduit l’écart de position pendant la chute. La vitesse angulaire et la séquence des rebonds divergent encore.
- [BallZ18](BALLZ18_REVIVAL.md) couvre 22 essais PhysX. Le personnage sur NavMesh est revenu et la comparaison exacte avec Unity demeure ouverte.
- [ZombieKiller](ZOMBIEKILLER_REVIVAL.md) reprend le cycle de 21 appels de Human. La chasse reste une création Web. Deux missions jouables dans l’octogone Unity s’ajoutent aux cryptes, avec un record par mission.
- [Impreza](IMPREZA_REVIVAL.md) retrouve Ctrl droit et les priorités des touches. [FlightX](FLIGHTX_REVIVAL.md) reproduit les quaternions TV3D de la visite source. Les quatre modes modernes conservent leur pilotage.

## Contacts des canettes et plateformes du 18 décembre 2026

Les [six essais sur le plateau](NATIVE_GAMEPLAY_REVIVAL.md#contacts-des-canettes-avec-les-plateformes)
mesurent les joints actifs Newton. La chute centrée et celle proche du
bord retrouvent un rebond stable. Le glissement reprend le seuil
cinétique du moteur d'origine et les trois scénarios d'effondrement
sur quatre ordres présentent environ 20 % de réduction de l'écart des
hauteurs. L'ordre de création du Level 3 est stable après rechargement.
Les contacts simultanés et les trajectoires individuelles conservent
des différences mesurées.

## Rebond au mur et chute de la pile du 18 décembre 2026

Les [mesures à 60 Hz](NATIVE_GAMEPLAY_REVIVAL.md#rebond-au-mur-et-chute-de-la-pile)
couvrent trois vitesses près du mur et trois chutes de dix canettes
pendant une minute. Le rayon des arêtes du Level 2 passe à 0,001225.
Le Level 3 conserve la restitution 0,4. Le gain à 0,405 dépend de
l’ordre de création des corps et le tour échoue après réouverture.

## Canettes du Level 3 du 18 décembre 2026

Les canettes retrouvent la réduction angulaire Newton par facteurs de 0,9.
Les six chocs rapides restent sous 47,124 rad/s et les 1 626 commandes
du nouveau tour avec la pile active conduisent aux trois passages dans
les deux moteurs. Le tour dure 18,383 s contre 18,750 s dans Newton. Les écarts des
contacts avec le support et de la chute de la pile sont mesurés sur trois
secondes. [Mesures et reproduction](NATIVE_GAMEPLAY_REVIVAL.md#grands-chocs-chute-et-tour-avec-les-dix-canettes).

## Collisions et sauvetage ArduinoGUI du 18 décembre 2026

Les impacts unitaires et à deux humains du Level 2 retrouvent les premiers
pas de contact Newton. L’ajustement de frottement réduit les erreurs de
vitesse et de rotation au sol. Les deux sauvetages bornés suivent le relevé
TV3D aux pas 218 et 437, l’avion revient sur la piste et la rotation de
la bille est conservée. Les écarts transitoires en rotation demeurent
sur les chocs multiples. [Mesures et reproduction](NATIVE_GAMEPLAY_REVIVAL.md#chocs-simultanés-et-glissement-après-impact).

## Contacts de BallZ18 du 17 décembre 2026

Le [banc PhysX de Level01](BALLZ18_REVIVAL.md#native-comparison) mesure 18 cas.
Le défi de trois tours et le profil Unity reprennent les pas de 20 ms, le seuil
de rebond de 2 m/s, le saut sur la piste et le volume de passage de BallAI.
Le Studio conserve ces réglages et les anciennes scènes gardent leurs paramètres.
Le banc isolé laisse ouverte la comparaison des contacts simultanés sous Unity.

## Contacts de Suzanne du 17 décembre 2026

Les profils Scene3D de Suzanne 1 et 2 utilisent l’enveloppe calculée avec
le Newton archivé à partir des faces d’AirplaneLP. Le banc vérifie la bille,
les murs, le sol, les ailes et les grandes vitesses de rotation. Les 25 essais
retrouvent le premier pas de contact ou son absence. Les vitesses après
l’impact restent différentes, surtout pour la chute de l’avion sur le sol.
Les anciennes sauvegardes conservent leurs paramètres. La Cup est inchangée.
[Mesures et reproduction](NATIVE_GAMEPLAY_REVIVAL.md#contacts-extrêmes-de-suzanne).

## Pistes de 2011 du 17 décembre 2026

**Petits jeux → BallZ 2011 · Level 0** permet de lancer la scène C++ 999,
présente dans le binaire qui démarre sur 777. La bille descend sur Level0
et s’arrête dans FinishStation. La caméra suit sa position. Aucune lecture
des points des anneaux ni condition de victoire ne figure dans cette branche.
La Cup garde ses trois défis adaptés, dont celui de Level1 à deux portes.
Les fiches 32 à 34 relient les alias et les écarts au
[relevé des appels](NATIVE_GAMEPLAY_REVIVAL.md#pistes-de-2011).

## Arènes ASCII 25 à 27 du 16 décembre 2026

**Petits jeux → ArduinoGUI** propose les trois captures de sélection et les
scores en points du XML. Le jeu affiche les jetons à droite et BallZ! à gauche.
Les tours continuent après le troisième. La Cup garde ses trois tours, ses
vingt anneaux obligatoires et ses seuils de médaille Web. La restauration
reprend les bords ouverts, les poteaux visuels, les deux lampes, le sol carré
et le saut au sol. Le [relevé C# et C++](NATIVE_GAMEPLAY_REVIVAL.md#arènes-ascii-25-à-27)
sépare les cinq essais Newton des limites de rendu et de conduite en course.

## CubZ et commandes Atmel de 2003

La recherche dans 2 351 modèles locaux et 99 modèles des RAR CubX et Atmel
confirme les noms des huit sélecteurs extérieurs. Les 32 modèles des touches
internes et `BtnExit.tvm` restent sans correspondance originale vérifiée.
L’accès au dépôt Azure a confirmé que ses neuf commits sont déjà dans la copie
locale. CubZ est resté une maquette, avec des touches sans action.
[Historique Azure vérifié](CUBZ_BUTTONS.md#historique-azure-vérifié)

Le laboratoire retrouve les huit commandes 3D du chargeur Atmel, leurs deux
bitmaps et les trames D/E. Le panneau CubX les ouvre directement et le Studio
conserve l’état des commutateurs. [Commandes Atmel de 2003](REVIVAL_DEVICE_LAB.md#commandes-3d-atmel-de-2003)

## Retrouver l’ensemble du dossier

- [Tout le travail restant](REVIVAL_BACKLOG.md) après BallZ2015, avec les chantiers transversaux et le détail des 54 fiches.
- [Audit des sources natives](legacy-revival-audit.json) et [bilan de reprise](REVIVAL_AND_UX.md) : projets C++/C#, doublons par empreinte, références aux médias et rapprochements connus. Cet inventaire reste daté ; il ne certifie pas une équivalence complète du produit.
- [CubZ](CUBZ_MENU.md), [boutons internes](CUBZ_BUTTONS.md) et [CubX/Atmel](CUBX_ATMEL.md) : modèles, pivots, animations, actions reconstruites et limites matérielles.
- [Impreza](IMPREZA_REVIVAL.md), [FlightX](FLIGHTX_REVIVAL.md) et [modes de vol](FLIGHTX_MODES.md) : modèles, comportements, pistes et différences avec les moteurs natifs.
- [Anciens aperçus](PREVIEWS.md) : registre technique complet, rapproché ci-dessous du contenu réellement accessible.

Les [54 fiches historiques sont maintenant rapprochées](REVIVAL_CENSUS.md) une par une,
avec leurs sources, leur destination réelle et le travail restant. Le [registre JSON](revival-census.json)
conserve séparément l’ancien état et le constat actuel. **54 fiches ont un équivalent ou un
sous-ensemble accessible ; aucune ne reste sans lien produit établi.** Ce n’est pas un score
de restauration : plusieurs destinations actuelles gardent des limites de fidélité explicites.

Le [laboratoire d’entrées et appareils](REVIVAL_DEVICE_LAB.md) ouvre ses six profils en
simulation, avec moniteur et instantané éditable dans le Studio. Les protocoles ont leurs
sources et empreintes; aucune réception matérielle n’est impliquée. Le
[prototype Blender Level1 et la spline historique](PROTOTYPES_REVIVAL.md) ont leurs
visites sources et leur accès au Studio, avec adaptations et recherches restantes explicites.
Les codes/données restent conservés. Le [rapprochement des petits jeux](NATIVE_GAMEPLAY_REVIVAL.md)
ajoute huit profils C++/C#/Unity : règles, HUD et caméras sauvegardées, avec leurs limites
source par source. Suzanne 1 et 2 reprennent aussi la ligne jaune du dernier tour, avec
le réglage sauvegardable et 33 sources vérifiées par empreinte. Le vol d’AirplaneLP
est branché dans les deux profils avec sa géométrie TVM et les sept points du
XML StockRoom retrouvé. Son septième point diffère de la variante BallZ2015.
Les mesures de la DLL TV3D 6.5 établissent l’avance et la visée du vol. Les
deux scènes utilisent la corde à 0,1 intervalle et une vitesse nominale de
5 unités source/s. Le maillage suit la spline et le corps physique est
initialisé à (5, 5, 5), avec une enveloppe translucide visible en jeu.
Les deux Suzanne reprennent l’impact bille-avion, comparé entre Newton
et Rapier et enregistré dans la scène du Studio.
[Corps de l’avion](NATIVE_GAMEPLAY_REVIVAL.md#corps-physique-de-lavion).
La scène s’inspecte via **Vue du trajet** et s’édite dans le Studio. La conduite
Scene3D retrouve le clic maintenu, le couple progressif, la cage
`SuperCage.x` et le saut depuis le sol dans les deux Suzanne.
[Pilotage et vérification](NATIVE_GAMEPLAY_REVIVAL.md#pilotage-des-deux-suzanne-dans-scene3d).
Les contacts reprennent le réglage bille-sol du chargeur Newton, le
frottement sur les murs fixes et l’inertie de la bille. Le relevé compare
les rebonds et les rotations dans les deux moteurs.
[Contacts bille-sol et bille-mur](NATIVE_GAMEPLAY_REVIVAL.md#contacts-bille-sol-et-bille-mur).
« Sans accès actuel » ne veut pas dire « perdu » ; les helpers opaques,
extras des hosts, modes TODO et liaisons des maquettes restent distingués du contenu porté.

Les [sélecteurs C++ de ciel et de voiture](SELECTORS_REVIVAL.md) ont maintenant deux
entrées Archives → Studio. Les cinq cubes et panoramas conservent la correction de
Lost Valley ; le ciel suit le document et le lien explicite vers le garage. Le garage
retrouve la seule Impreza native, le relief image, une chute physique et la caméra
libre. L’eau utilise la carte de distorsion signée et les UV mesurés dans TV3D.
La visite **Relief TV3D** ouvre dans le Studio les 10 201 hauteurs mesurées et
leurs triangles. RacinX emploie le même matériau d’eau à sa cote source.
Le mélange optique suit le rendu Web. [Comparaison du rendu](SELECTORS_REVIVAL.md#leau-du-garage) Le callback de confirmation était vide : les commandes
actuelles ne sont pas présentées comme des actions natives récupérées. Terrain,
physique, reflets et timing gardent leurs adaptations documentées.

Le [circuit BallZ18 et BallAI](BALLZ18_REVIVAL.md) est maintenant accessible depuis
Jeux et Archives, puis modifiable dans le Studio. Les huit objets Blender, la cage
FBX, les sept points et les sons d’origine sont reliés aux sources. Le verrou de départ
et l’alignement de l’arrivée sont corrigés ; le défi de trois tours est une adaptation.
La physique moderne, le ciel procédural et le rendu des matières gardent des écarts
documentés. Ce lot ne termine pas les cinq autres intégrations ni la fidélité des lots portés.

Le [ZombieKiller retrouvé](ZOMBIEKILLER_REVIVAL.md) ajoute la cage et les textures C++,
les sphères humaines et la chasse de la première reprise web. Tir, infection, contacts,
règles et sauvegardes utilisent le monde v2. Les squelettes natifs Zombie ne sont pas
accompagnés d’une IA native achevée. Les 50 PNG de flamme retrouvés dans StockRoom
s’animent à 15 images/s dans la chasse Web et dans ArduinoGUI Level 2.

## Acteurs de Suzanne et salle Room2

Les deux marqueurs `C` de chacun des Suzanne chargent maintenant
`CubXScreensaver.tva` aux coordonnées de l’ASCII. La boucle de 25 secondes
à 30 images/s a été mesurée dans la DLL TV3D et suit la scène jusque dans
le Studio. [Placement, vitesse et mesures](NATIVE_GAMEPLAY_REVIVAL.md#les-acteurs-cubx-dans-les-deux-suzanne)

**Archives → Salle d’ombres Room2** ouvre la composition du démonstrateur
`#23 HLSL_Shadow_Mapping`. Le maillage `room2.tvm` utilise sa position
(0, −12,5, 0), son échelle 2 et ses cartes diffuse/normale. La théière
à l’échelle 3 provient d’une capture de `CTVMesh::CreateTeapot()` dans
la même DLL que le projet. Le repère de lumière et le point lumineux
reprennent (0, 15, 0). L’entrée reprend la pose initiale de la caméra.
À la réouverture, le Studio cadre la théière et le repère lumineux.
**A/D** fait pivoter la caméra à 30°/s autour du centre natif. Les deux
flèches du Studio tournent par pas de 15° et **Vue de départ** replace la
caméra. Les commandes sont aussi disponibles sur la scène rouverte depuis
**Mes créations**. [Mesure de l’orbite](#orbite-room2)
Room2 projette les ombres de la salle et de la théière avec le filtre
TV3D à 25 échantillons. Le passage de profondeur interpole la distance à
la lumière par sommet et masque l’alpha inférieur à 0,2. Le calcul
reprend le biais 0,98, les décalages de 0,0001 et la soustraction
`1 / 7 − 0,001` par échantillon couvert. WebGL stocke les six faces de
1 024 × 1 024 texels dans l’atlas Three.js et y encode la profondeur radiale.
L’atlas et son encodage adaptent le cubemap flottant du démonstrateur.
Les nouvelles compositions sauvegardent le choix du filtre dans le
matériau. La galerie de comparaison meshlight reste disponible.
[Source et paramètres épinglés](../scripts/vendor-shadow-room2.mjs)

Le 14 décembre, une sonde x86 a chargé les deux effets, les deux cartes DDS
et `room2.tvm` dans TV3D 6.5 sur Direct3D 9. Les six faces de profondeur HDR
de 1 024 × 1 024 ont été rendues. Sur des captures directes du tampon 960 × 640,
désactiver uniquement `SubFactor` change 189 118 pixels à la pose initiale
et 132 368 en orbite, avec un seuil de trois niveaux sur un canal RVB.
La théière projette une silhouette comparable dans la visite Web. La lumière
et le contraste de la version Web restent adaptés à sa présentation.

### Orbite Room2

Le démonstrateur initialise la caméra à (0, 20, −20), puis appelle
`MoveAroundPoint` autour de (0, 20, 0), à 50 unités et à 0,01° au départ.
Le calcul SDK donne (25,00755, 20, 43,29690) à 30,01°. Dans le repère Web,
le dernier axe vaut −43,29690. Le Studio conserve la vue rapprochée jusqu’à
la première commande d’orbite et offre une remise au point.
[Sonde x86](../scripts/probe-archive-host.cs) · [Parcours Studio](../scripts/smoke-archive-host-recovery.mjs)

Pour reproduire la mesure, compiler la sonde en x86, placer l’exécutable à
côté des copies de `TV3D65.dll` et de ses dépendances Direct3D dans un dossier
de travail, puis lancer `ArchiveHostProbe.exe room2-camera`. Cette commande
appelle le calcul SDK sans initialiser de fenêtre Direct3D.

Dans la version native inspectée, `NO_SCENE` instancie `CLDefaultScene`
avec quatre chemins vides. Son `Render` est vide. La fiche du terrain
par défaut renvoie à l’observatoire des équations d’atmosphère. Les scènes
où l’eau est réellement chargée restent les références pour sa reprise.

## Retour du menu CubZ

Le clic sur la flèche `fleche.TVM` ramenait au niveau 0 dans l’ancien Atmel.
Le maillage d’origine est maintenant sur la plaque de retour, au panneau supérieur
de CubZ. Les 32 touches conservent les actions Web. Les 33 fichiers nommés
`Btn1.tvm` à `Btn32.tvm` et `BtnExit.tvm` restent à retrouver.
[Source du retour](CUBZ_BUTTONS.md#recovered-return-arrow)

Le contrôle des variantes Atmel retrouve l’inscription des touches dans un
bloc commenté. Le brouillon CubZ confirme les chemins et les niveaux.
Le gestionnaire conserve un champ `Action` sans affectation dans l’inscription.
Le concepteur décrit CubZ comme une maquette avec des touches sans action. On
consigne une action historique lorsqu’une source établit son affectation.
Le menu et le Studio affichent désormais les noms TVM attestés.
[Sources des boutons](CUBZ_BUTTONS.md#registration-and-click-evidence-checked-on-december-14)

## Variantes d’archives du 13 décembre 2026

| Dossier | Résultat |
| --- | --- |
| TestWorld | **Buisson du Dominus** affiche `bush_01.x` et sa texture `bush1.tga` aux trois poses Bushx1 enregistrées. Le Studio garde les poses, les liens de copie et le choix de vue. **Table du XML** permet de revenir à la composition source. [Mondes XML](XML_WORLDS_REVIVAL.md) |
| ArduinoGUI Levels 2 et 3 | Le banc Newton couvre les impacts simultanés sur deux ou trois humains au Level 2. Le Level 3 valide le tour avec la pile de dix canettes, les chocs rapides et la réduction angulaire Newton. [Mesures](NATIVE_GAMEPLAY_REVIVAL.md#chocs-simultanés-et-canettes) Le Studio conserve les réglages du [rebond au mur et des trois chutes de 60 secondes](NATIVE_GAMEPLAY_REVIVAL.md#rebond-au-mur-et-chute-de-la-pile). [Contacts et tour](NATIVE_GAMEPLAY_REVIVAL.md#tour-du-level-3-et-chocs-du-level-2) |
| ArduinoGUI Level 3 | **Relief des blocs** permet de comparer les trois normales Metal03 A, B et C du StockRoom sur les 178 blocs `$`, `M` et `r`. La signalisation Two Way est conservée. Le Studio sauvegarde le relief choisi. [Matériaux et empreintes](NATIVE_GAMEPLAY_REVIVAL.md) |
| TV3D | `compiled-shot2` affiche l’anneau reconstruit à l’ouverture. Le choix d’image reste modifiable, et la vue source expose la référence `e1impact.dds`. [Étude d’émetteurs](EMITTER_ANIMATION_REVIVAL.md) |
| CubZ | Les deux copies de `CubX.3DS` ont la même empreinte. Leurs seuls objets et nœuds d’animation sont `Cyl` et `Box`. `ConfigBtn.X` apparaît dans un bloc de code commenté du moteur. Les 32 modèles internes et le modèle de sortie restent à retrouver. [Boutons CubZ](CUBZ_BUTTONS.md) |

Les six révisions du dépôt Toolkit, les noms internes des médias locaux, et les
recherches de noms ciblées dans Google Drive et GitHub ont étendu le périmètre.
`ArcheChinois.TVM`, `bush1.X`, `e1impact.dds` et `Metal03_normal.bmp` restent
des références d’origine à retrouver. Les variantes visibles gardent leur
provenance et leur rôle de remplacement.

La recherche ciblée dans les copies `Datalake/dump` et `StockRoom` a aussi
couvert `NoteMgrGUI.layout` et des variantes de noms DOS. Elle n’a trouvé
aucun de ces cinq fichiers en clair.

La passe du 14 décembre a aussi inspecté 584 fichiers de modèles et effets
pour les noms recherchés et les en-têtes DDS embarqués. Elle confirme
`e1impact.dds` comme référence dans `shot2.TVP` et n’a relevé aucune DDS
embarquée. Les cinq ZIP imbriqués au CRC invalide ont livré dix noms
d’entrées, aucun des médias recherchés. Le contrôle CRC demeure invalide
et ces entrées servent uniquement à la recherche de noms.

## Les tracés d’anneaux de BallZ

**Archives → Anneaux · les tracés de BallZ** permet de comparer trois sources
et de cadrer chaque sphère. Le Studio reprend le tracé sélectionné avec ses
positions et permet de le modifier ou de le retrouver dans **Mes créations**.

| Source | Composition retrouvée |
| --- | --- |
| BallZ2015 | Le constructeur actif charge `Media/Suzanne1.obj`. Le chargeur tinyobj modifié garde les 12 sommets du tracé `NurbsPath`, même en l’absence de faces. Chaque sommet place une sphère jaune de rayon 0,05. |
| StockRoom | Les deux copies de `Anneaux.xml` sont identiques. La table contient trois points à y = 0,02. Le constructeur d’une version antérieure lit les points d’un fichier de ce nom. Le lien vers cette copie précise reste indéterminé. |
| Sauvegarde BallZ2015 | Le XML contient 60 points, dont des poses superposées et une à y = −129,116. La boucle XML est commentée dans cette révision. La visite garde tous les enregistrements à leur place. |

**Rejouer l’effet de ramassage** démarre l’éclat rouge et le son de pièce
sur l’anneau cadré du tracé BallZ2015. L’émetteur demande une émission unique,
16 billboards de 0,25 unité, un intervalle de 100 ms et une durée de vie
d’une seconde par particule. Le sprite `p.dds` correspond à celui déjà décodé
dans le projet. Le son `Coin.wav` correspond à l’appel d’indice 2 et à la
copie de StockRoom. Au premier clic, le son attend que le navigateur active
l’audio. Le Studio conserve l’émetteur et sa position. **Simuler**
lance l’éclat lors d’une réouverture et l’interaction **Son de pièce** joue
le son depuis l’objet.

**Jouer BallZ2015** place la bille de rayon 0,1 et de masse 5 au départ
déclaré par le C++. Le contact compare la distance des centres à la somme
des rayons, 0,15 unité, comme pour les deux sphères Newton. Un anneau
ramassé disparaît, ajoute un point et déclenche son et éclat. La fiche
s’ouvre quand il reste dix des douze anneaux. Elle conserve les quatre
meilleurs temps nommés, en secondes entières, dans le navigateur.

Le formulaire conservé ouvre `StockRoom/Suzanne1.xml`. Le document enregistre
`Airplane.x` et `Suzanne1.Magician` dans sa table V1_3. Le code de 2016
corrobore les types 6 (maillage X) et 1 (billboard). La version de
`SceneBuilder` du dossier BallZ2015 interprète ces deux codes comme CUSTOM
et SPHERE. Le port suit la table du XML pour l’assemblage et reprend le
trajet mesuré du C++.
[Sources et empreintes StockRoom](../src/content/ballz2015-stockroom.json)

Pour le parcours Web, le support physique est `Suzanne1.blend.x`, retrouvé dans
l’autre XML de la sauvegarde BallZ2015. Son maillage à l’échelle native
passe sous les douze positions OBJ et garde la texture `Suzanne1UV.png`
d’origine. La caméra, l’éclairage et les
commandes souris, clavier et tactiles suivent le moteur actuel. Le Studio
reprend le parcours avec ses règles et les douze anneaux prêts à jouer.
Le fondu de l’éclat reste une adaptation Web. Sur le poste de test,
`Init3DWindowed` échoue avant le premier rendu. Le test Direct3D9 minimal
renvoie lui aussi `0x8876086A`. La courbe d’opacité native reste à mesurer.

**Explorer la scène** cadre l’ascenseur, la formation de huit ou le feu.
**Animer** lance la simulation. **Déposer la bille** et **Tester la porte
haute** rejouent les deux montages de la glissière. **Ouvrir dans le Studio** repart des poses
de départ et conserve les objets et leurs comportements. Le parcours
jouable embarque les mêmes éléments.

- **Ascenseur.** Le plateau de masse 0,5 suit la glissière physique d’axe
  source (0, 2, 3). La grosse bille pousse le plateau jusque sur son pied.
  Le montage de la petite bille utilise la commande au contact du C++
  voisin. À Z = 40 en coordonnées source, la commande se coupe et le plateau
  continue sur son élan. Le Studio conserve le montage et la position de départ
  de l’essai. [Mesures de la glissière](PROTOTYPES_REVIVAL.md#la-glissière-de-ballz2015).
- **Formation.** Les huit cubes sont espacés de cinq unités et gardent
  `Zack.jpg` ainsi que le meneur vert. Les deux poses initiales de chaque
  cube sont identiques. Dans **Formation de huit → Poses BigWay**, place
  les cubes, enregistre leurs huit positions et rotations ensemble, puis
  rejoue la séquence. Dans l’aperçu Web, une seconde sépare les poses
  et les cubes animés utilisent des corps cinématiques.
  Le cadrage Formation masque le plateau et le cube au shader pendant
  la visite. Leurs modèles et leurs comportements restent dans la scène.
  `Simulate Formation` construit les chemins dans le C++ avec une vitesse
  initiale de zéro et aucun réglage actif de la cadence. Le Studio
  conserve les huit pistes avec la scène et les relit après réouverture.
  **Jouer** depuis l’explorateur emporte aussi ces pistes dans le parcours.
- **Feu.** Un seul panneau de 8 × 6 suit la caméra, avec son pied ancré
  au point source (5, 5, 0). Les huit JPEG d’origine bouclent à 10 images/s.
  Le C++ active le détourage noir, le mélange alpha et le test alpha. Le
  Web garde sa tolérance de détourage JPEG de 0,07. Le Studio sauvegarde
  et rejoue le panneau animé. Les anciens documents retrouvent toujours
  les maillages des huit images à leurs URL d’origine dans le Web.

**Piles d’essai**, **Cube au shader TV3D** et **Panneau Zack** cadrent trois
autres parties du montage C++. Le programme donne dix cubes espacés d’une
unité, une pile triangulaire de 21 cubes et l’objet dynamique nommé
`TestKinematic`. Les masses et poses sont conservées. Le cube de taille 10
utilise la carte normale `cubenormal.png`, le diffuse TV3D et le réglage de
relief 0,01. Son quart de degré par mise à jour est joué à 60 mises à jour/s
dans le Web. Les deux panneaux Zack utilisent l’image source sur des plans
verticaux. Celui de la scène C++ part de (−20, 0, −30). Celui du XML part de
(40, 0, 40) et mesure 8 × 6. La sonde TV3D confirme son pivot au pied du plan.

**Avion · StockRoom** cadre le modèle X, placé par le XML à (−5, 2, 15)
avant le suivi de la spline à 4 unités source/s. **Texte 3D** cadre
`POS: 0, 10, 0` à (0, 10, 0). La DLL TV3D 6.5 a produit 5 426 sommets et
4 540 triangles avec Times New Roman, taille 32 et extrusion 0,2, comme dans
le C++. La sonde utilise la version installée de cette police. Avion, panneaux
et texte font partie de la scène éditable et sauvegardable dans le Studio.

Les commandes **Save Point**, **Simulate Formation**, **Save Formation** et
**Load Formation** sont actives dans le formulaire d’origine. Les deux
commandes XML pointent vers `C:\test\MyWorld.xml`. Le lecteur Web accepte
la liste `ArrayOfM_Flyer` et ses positions, avec les rotations optionnelles
prévues par le lecteur C++. Il conserve les rotations dans les nouveaux
exports. Le fichier d’exemple provient d’une sonde .NET et contient des
poses de test. Les copies vérifiées de `MyWorld.xml` décrivent des
compositions de scène. Les trajets BigWay enregistrés à l’époque et
l’exécutable associé au XML StockRoom V1_3 restent à retrouver.
[Contrôle des sources et du format BigWay](../scripts/vendor-ballz2015-bigway.mjs)
[Sonde native](../scripts/probe-archive-host.cs) · [Contrôle des sources](../scripts/vendor-ballz2015-stockroom.mjs)
Le matériau `ppl.shade` de l’étude des anneaux vient du constructeur
`Scene3D/Anneaux.cpp`.
[Paramètres et médias du ramassage](../server/ballz2015-pickup.json)
[Sources du parcours et de la fiche des records](../server/ballz2015-course.json)
[Conversion et empreintes](../scripts/vendor-ballz-ring-field.mjs) · [Parcours jouable et Studio](../scripts/smoke-ballz2015-course.mjs)
[Sources et empreintes des trois éléments](../server/ballz2015-host.json) · [Contact, cadence et réouverture](../scripts/smoke-ballz2015-host.mjs)

## Dernière passe sur les médias du 11 décembre 2026

| Dossier | Résultat |
| --- | --- |
| Effets TV3D | Le programme d’installation TV3D 6.5 archivé contient `clumpy_blurry.dds` et `flash3.dds`. Trois préréglages utilisent ces éditions SDK. Cinq textures voisines sont identiques aux copies du projet et `ring.dds` diffère. Le chemin de `e1impact.dds` pointe vers `Resources/space_textures/Sprite` et ce fichier reste à retrouver. [Provenance et décodage](EMITTER_ANIMATION_REVIVAL.md#recherche-des-trois-dds) |
| Mondes XML | La bibliothèque d’objets nomme `Bushx1` comme cible de deux copies. Le C++ duplique le même fichier aux deux positions de TestWorld. La liaison est conservée jusque dans le Studio. Les fichiers `ArcheChinois.TVM` et `bush1.X` restent à retrouver. [Sources et placements](XML_WORLDS_REVIVAL.md#recherches-encore-ouvertes) |
| CubZ | Les 32 TVM internes et le TVM de sortie restent sans correspondance établie. Les copies de `CubXScene.rar` et `AtmelCubx63_2003.rar` dans les dossiers de code du Datalake ont les mêmes empreintes que celles déjà indexées. [Boutons CubZ](CUBZ_BUTTONS.md) |
| ArduinoGUI Level 3 | Les trois cartes normales `Metal03_A/B/C_normal.bmp` ont des empreintes distinctes. Le code demande `Metal03_normal.bmp` sans suffixe et conserve `twoway.jpg` comme texture de couleur. [Matériaux natifs](NATIVE_GAMEPLAY_REVIVAL.md) |

Les 27 révisions Git accessibles, quatre commits hors références et 109 arbres
hors références ont été contrôlés par nom. Les deux têtes de PR historiques
GitHub étaient déjà présentes dans cet historique. Les répertoires de code et
de sauvegarde disponibles ont été parcourus par nom, et 336 entrées du SDK
ont été listées sans exécuter l’installateur. L’accès au serveur historique
Azure DevOps demandait une authentification. Les contrôles et les empreintes
portent sur les copies locales inspectées.

## Clôture du recensement du 10 décembre 2026

| Dossier | Ce qui a été récupéré dans ce lot |
| --- | --- |
| BallZ2015 | Le formulaire charge Suzanne1.xml et lie le contrôleur à Airplane.x. La visite reprend ce modèle, son pivot et les sept points du XML à 4 unités source/s. Une sonde TV3D a relevé 3 665 positions sur ce trajet. [Trajet spline](PROTOTYPES_REVIVAL.md) |
| Suzanne 1 et 2 | Les dix humains en flammes, le feu fixe, le cône, les planètes, le panneau Finish, l’intro et le piano rejoignent les deux profils. Le lancer de bille utilise la texture metal13. Les résultats affichent le temps et les anneaux sur 15, avec Niveau suivant et Menu principal. [Petits jeux](NATIVE_GAMEPLAY_REVIVAL.md) |
| Level1 Blender | La lecture du .blend confirme que le logement Tex est vide. La surface unie retrouve la matière enregistrée. [Level1](PROTOTYPES_REVIVAL.md#la-surface-level1) |
| Cuisine | Le JPEG d’origine a été retrouvé dans le dossier Maison du Datalake. Le .blend le référence par `BGpic.ima`. La visite permet d’ouvrir la photo à côté du parcours 3D. [Provenance de la photo](../scripts/fixtures/prototypes/cuisine-reference.json) |
| Piste Ovale | Un groupe MGR4 vert, 264 sommets et 236 triangles proviennent du TVM original. La galerie présente la maquette à son pivot. Le Garage propose le tour chronométré à mi-échelle. [Garage et Impreza](IMPREZA_REVIVAL.md#piste-ovale-display-model) |

La recherche en lecture seule a parcouru les deux dépôts historiques, la copie
StockRoom du Datalake et 139 chemins de conteneurs. Elle couvre 132 contenus
distincts et 3 793 entrées d’index. Les 131 blobs de conteneurs trouvés dans les
27 révisions Git accessibles correspondent par empreinte aux conteneurs
déjà examinés. Le seul conteneur illisible de ce relevé est un `pak.pak` vide.
Cinq ZIP imbriqués ont échoué au contrôle CRC. Les index sont des recherches de
noms et les archives hors de ces racines restent hors périmètre.

| Pièce ou comportement en suspens | État constaté |
| --- | --- |
| CubZ | Les huit `CubXBtn` extérieurs sont présents. Les 32 `BtnN.tvm` internes et le `BtnExit.tvm` demeurent sans source confirmée. Les commandes Web reconstituées restent utilisables. [Boutons CubZ](CUBZ_BUTTONS.md) |
| Mondes XML | `ArcheChinois.TVM` et `bush1.X` restent sans fichier confirmé. Les deux entrées Bushx1 ont une cible vide dans les copies vérifiées. [Mondes XML](XML_WORLDS_REVIVAL.md) |
| Textures | `e1impact.dds` et la normale `Metal03_normal.bmp` du Level 3 restent sans original identifié. La passe du 11 décembre a retrouvé les éditions SDK de `Clumpy_Blurry.dds` et `flash3.dds`. [Étude d’émetteurs](EMITTER_ANIMATION_REVIVAL.md) |
| NotesManager | Le code conservé place les plaques et permet d’en ajouter. `NoteMgrGUI.layout` et un modèle natif de texte, édition, suppression ou persistance restent sans source établie. [Fiche Notes Manager](REVIVAL_CENSUS.md#archive-census-18) |
| Moteurs et matériel | La physique Newton, les pneus TV3D et le rendu exact de Blender Internal et TV3D restent des écarts de fidélité. SerialComm et ArduinoCtrl restent qualifiés en simulation. [Laboratoire Unity](UNITY_DEVICE_SCENES.md) |

Les 54 destinations et leurs limites détaillées restent consultables fiche par
fiche. Les archives restent les sources de référence pour les médias et les
comportements dont l’origine demeure incertaine. [Recensement](REVIVAL_CENSUS.md).

## États et preuves

L’[étude d’animation des émetteurs](EMITTER_ANIMATION_REVIVAL.md) rejoint la bibliothèque TV3D avec 34 variantes, 64 émetteurs sources, 15 DDS décodés dont deux éditions SDK, et son JPEG original. Les clés d’émetteur ont une adaptation temporelle explicite. Les trois images procédurales optionnelles gardent des identifiants distincts. Le relevé initial consigne les 496 chemins de conteneurs, les erreurs et le périmètre inspecté.

Le [laboratoire Unity](UNITY_DEVICE_SCENES.md) retrouve les compositions **SerialComm** et **ArduinoCtrl** : 6 et 16 GameObjects, poses et caméras natives, cube cliquable, témoins et entrées de manette simulées, puis instantanés éditables dans le Studio. La [relecture locale](REVIVAL_DEVICE_LAB.md) teste les réponses fragmentées, le CSV, le sonar brut et les commandes de lampe. Le banc moderne accepte les horaires de CubX et déroule les alarmes sur 24 h. Les adaptations Canvas/éclairage et les limites matérielles sont explicites; les 54 identités historiques restent le même recensement.

- **Découvert** : un fichier ou comportement a été identifié, avec chemin et empreinte.
- **À examiner** : sa composition, ses liens ou son équivalent actuel restent à établir.
- **Porté** : le contenu utilise le moteur actuel et peut passer dans le Studio.
- **Adapté / reconstruit** : une partie actuelle est distinguée de ce qui provient de la source.
- **Non établi** : la recherche n’a pas encore prouvé un fichier, une liaison ou un comportement.
  Cela ne signifie pas « définitivement perdu ».
- **Validé / déployé** : uniquement avec les résultats du commit concerné. La CI, les parcours
  navigateur locaux, les fichiers publics et le matériel physique ont des réceptions distinctes.

Le recensement historique de juillet compte **54 scènes/écrans**. Ses anciens chiffres
« 7 restaurés / 47 partiels » ne mesurent pas l’achèvement du produit actuel.
Les **17 anciens aperçus non convertis** ne sont pas 17 scènes manquantes : le registre
les rapproche de leurs équivalents actuels et conserve les recherches encore ouvertes.

## Lot mondes XML — 2026-11-28

Depuis **Archives → Mondes XML**, ou `?app=xml-worlds`, MyWorld, MyWorld Copy et TestWorld
conservent leurs **19 entrées** dans un document v2 éditable, avec sauvegarde et réouverture
dans le Studio. Les unités et pivots restent natifs : l’avion détaillé est 100 fois plus
grand qu’AirplaneLP ; l’isolation permet aussi d’examiner le minuscule cylindre.

Les propres tables `Actions` des documents diffèrent du code C++ conservé. MyWorld ouvre
la **Compatibilité C++**, qui retrouve les deux fichiers Suzanne X avec leurs chemins
rétablis ; **Table du XML** reste disponible. L’exécutable exact de création n’est pas établi.
Les deux TVM LP/Level2 sont redécodés à pleine précision ; neuf textures d’origine sont
contrôlées par empreinte. Les conversions X compactes et les normales d’inspection adaptées
sont signalées. Les métadonnées physiques sont conservées, sans inventer le contexte moteur.

Quatre entrées attendent deux fichiers, `ArcheChinois.TVM` et `bush1.X`.
Les deux copies Bushx1 attendent le modèle de leur cible retrouvée. Les six
autres copies XML retrouvées sont identiques par empreinte. Deux
RAR pertinents ont été listés en lecture seule ; la recherche reste ouverte dans les
autres versions/compressés. Les fichiers manquants ne sont pas déclarés définitivement perdus.

Le [dossier du lot](XML_WORLDS_REVIVAL.md) précise les sources, divergences, commandes de
reproduction et limites. Le [manifeste](../public/assets/ports/archive-xml-worlds-v2.json)
conserve les trois XML originaux et les empreintes des modèles, textures et sources C++.
Les anciens aperçus `ballz-xml-worlds` et `xml-scene` ont maintenant cette destination,
sans prétendre couvrir tous les dialectes XML historiques.

## Lot pistes BallZ — 2026-11-28

Depuis **Archives → Pistes BallZ**, ou `?app=tracks`, sept maquettes utilisent leurs
géométries TVM dans le moteur actuel : Slide1 Atmel, Slide1A, Level.Slides, Level.Steps,
SlideBump, SlideBumpGridTex et BallZTrack1. Les sommets, normales présentes, UV, triangles,
affectations de matériaux et quatre textures d’origine sont conservés. La vraie Ball.tvm
accompagne uniquement l’assemblage Atmel dont les sources prouvent la pose.

Le nom Slide1 désignait **deux fichiers différents** : Atmel (566 sommets / 552 triangles)
et StockRoom (282 / 556). La comparaison garde les deux ; StockRoom réutilise son export
compact antérieur (positions arrondies, normales et matière adaptées). SlideLong1 est l’alias
de Level1 2011 et Pipe1 appartient déjà à FlightX : ils ne gonflent pas le nombre de scènes.

Les poses natives vivent sous une transformation de présentation réversible. L’essai de
chute est séparé : deux copies, collision triangulaire de la piste et enveloppe convexe de
la balle, solveur Rapier. À l’échelle 0,02, conserver la valeur numérique de la gravité rend
le temps plus rapide que la source ; c’est une adaptation annoncée. Réduire aussi la gravité
avait laissé la balle s’endormir en l’air : le test compare maintenant sa trajectoire à une
balle identique en chute libre et vérifie que le contact arrive à la géométrie visible.
« Recommencer » remet les corps au départ en pause ; « Animer » relance la chute.

Les commandes natives étaient incomplètes. Les cent repères temporaires d’Atmel
retrouvent leurs poses et le constructeur de sphères dans la vue Repères Atmel.
Le suivi de la bille et son HUD sont accessibles dans l’essai de chute. Les
maquettes sans chargeur retrouvé restent des études de géométrie.
Le Studio conserve toutes les variantes, objets masqués et modifications dans un document v2.

```powershell
node scripts/vendor-ballz-tracks.mjs --archive=C:/Users/Yanik/codes/GraphysX --check
node scripts/audit-revival-census.mjs --archive=C:/Users/Yanik/codes/GraphysX
node --test test/ballz-tracks.test.mjs test/revival-census.test.mjs
npm run verify -- --wait --checks=ballz-tracks,ballz-tracks-lifecycle
```

Le [manifeste](../public/assets/ports/archive-ballz-tracks.json) donne les neuf modèles,
les empreintes des sources et des textures, les placements et les limites de la restitution.
Le contrôle du recensement fonctionne aussi en CI avec son instantané daté ; il vérifie
les 54 identités, les chemins, les destinations enregistrées et la cohérence du rapport.

## Lot Playground et Dominus — 2026-11-26

| Expérience | Sources conservées | Portage actuel | Limites explicites |
| --- | --- | --- | --- |
| Three.js Playground | 12 fichiers de code identifiés par SHA-256 ; 9 fichiers de rendu inchangés | Avion GLB, trois planètes, trois sphères déformées, cube, ligne, terrain, réglages et animations dans un monde v2 éditable | Caméra/éclairage adaptés, terrain déterministe ; rotations X des planètes proposées comme option actuelle |
| Dominus | 65 modèles ; 28 placements du catalogue ObjectLibrary ; textures d’origine | Vue des placements et galerie distincte de tous les modèles, conservées ensemble dans le même document Studio | La galerie est une présentation actuelle ; les sources attestent d’un environnement WIP, pas d’un village terminé |

Les manifestes [Playground](../public/assets/ports/archive-playground.json) et
[Dominus](../public/assets/ports/archive-dominus.json) donnent les chemins, empreintes,
dimensions, nombres de sommets/triangles et liaisons aux modèles réellement publiés.
Les maillages ne sont pas remplacés par des volumes de substitution.

### Découvertes de ce lot

1. **Deux modèles étaient lisibles malgré leur ancien statut non décodé.** Le format
   DirectX binaire `xof 0303bin 0032` est maintenant converti hors ligne avec contrôles
   de taille, comptages, indices, matériaux et transformations. `port_crateshed.X` apporte
   274 sommets, 176 triangles et quatre matières ; `renzokscale.X` apporte 917 sommets,
   1 118 triangles et son vrai `RENZOKDO.JPG`. Les anciens rapports restent conservés
   comme instantanés ; le nouveau manifeste décrit la récupération actuelle.
2. **Trois anciens curseurs n’animaient rien.** Les mises à jour X des planètes étaient
   commentées. Leur nouveau comportement est une option explicitement actuelle.
3. **Un import ne prouve pas une composition.** `SceneSubject` était importé mais commenté
   dans `createSceneSubjects` ; il n’est pas ajouté comme un objet d’origine.
4. **Le pack et le monde sont deux preuves différentes.** Les 65 modèles Dominus existent,
   dont 41 identifiés dans la grille de l’éditeur. Aucune composition de village n’est établie.

### Reproduire la comparaison des sources

```powershell
node scripts/vendor-playground-dominus.mjs --archive=C:/Users/Yanik/codes/GraphysX --playground="E:/Media/Datalake/Codes/SBQC/public/Projects/3D Playground" --check
node --test test/archive-revivals.test.mjs
npm run verify -- --wait --checks=revival-playground,revival-dominus,revival-lifecycle
```

Sans `--check`, le convertisseur écrit uniquement dans ce checkout du produit et ses
fixtures de test. Il ne répare, n’extrait et ne remplace rien dans les archives.
Les deux binaires originaux utilisés par les tests sont conservés à l’identique dans
`test/fixtures/dominus/`, avec leurs empreintes dans le manifeste.

Le Studio garde les modèles, réglages, animations, objets masqués et ajouts de l’utilisateur.
Les visites changent de vue par les commandes v2 habituelles. Les fichiers enregistrent
la scène et ses comportements ; l’animation repart avec l’horloge du monde lors d’une
réouverture, plutôt que de prétendre conserver un curseur de lecture natif.

## Prochaines recherches

Le registre sépare les mondes XML et leurs chemins ambigus, les pistes/variantes de slides,
les effets de particules, les petits jeux historiques, les véhicules, le rendu natif et
les protocoles/matériels. Chaque nouveau lot doit actualiser ses lignes et ses preuves.
Une absence de résultat sur les noms de fichiers ne suffit pas à conclure à une perte.
Les anciennes versions des archives compressées restent une piste de recherche distincte.

Ce suivi n’autorise aucune suppression de l’archive historique.

## Passe sur les huit chantiers du 15 décembre 2026

| Chantier | Résultat de la passe |
| --- | --- |
| CubZ et CubX | Les copies `bckup`, le second StockRoom, les conteneurs et la sauvegarde Unity ont été dépouillés pour les noms des touches. Les 33 TVM internes restent sans correspondance confirmée. Le panneau CubX rejoint maintenant le banc du firmware RTC retrouvé. [Références des boutons](CUBZ_BUTTONS.md) |
| Médias et mondes XML | Les listes complémentaires ne contiennent aucun des cinq fichiers exacts `ArcheChinois.TVM`, `bush1.X`, `e1impact.dds`, `Metal03_normal.bmp` et `NoteMgrGUI.layout`. Les variantes déjà mises en ligne gardent leur provenance. [Mondes XML](XML_WORLDS_REVIVAL.md) |
| BallZ2015 | Les 32 cubes physiques du banc d’essai, le cube éclairé et le panneau Zack rejoignent la glissière, la formation et le feu dans une scène sauvegardable. Les coordonnées de la pile viennent de `CreateTrianglePile`. [Données natives](../server/ballz2015-host.json) |
| Petits jeux | Les trois libellés du sélecteur CEGUI sont vérifiés sur le XML. Suzanne les propose comme variantes Web et garde la règle C++ des deux anneaux par défaut. [Portage du sélecteur](NATIVE_GAMEPLAY_REVIVAL.md#jouer-modifier-et-retrouver-sa-scène) |
| Véhicules et FlightX | R rétablit la position et l’attitude dans la visite source FlightX, selon le `SetMatrix(identity)` du C++. Les 14 portes du Pipe Loop et le tour en Impreza proviennent du prototype Web. Les tracés C++ et les mesures voiture en conduite restent à qualifier. [Commandes FlightX](FLIGHTX_REVIVAL.md#forward-motion-and-compatibility) |
| Scènes, éditeurs et rendu | Les quatre layouts CEGUI sont épinglés, dont l’éditeur historique avec ses commandes charger, sauvegarder et ajouter un X. Le cube BallZ2015 reprend la carte normale et les pixels de la diffuse d’origine. La diffuse est décodée pour respecter le sens des UV dans le Studio. [Layouts](../src/content/scene3d-layout-sources.json) |
| Matériel | Deux programmes Atmel ont été vérifiés dans `Test.rar` et `Atmel PGM.rar`. Le banc RTC rejoue la révision de `Test.rar`. Le firmware COMOK exact et la réception réelle restent ouverts. Le `RobotCode.ino` de la sauvegarde répond `HELLO FROM ARDUINO` à la commande 128. [Firmware et limites](REVIVAL_DEVICE_LAB.md#carte-rtc-retrouvée) |
| Sauvegardes | Les 17 listes lisibles ont donné 1 885 entrées. `Unity Projects.zip` fait 4 294 967 295 octets et son index central est illisible. La lecture des en-têtes locaux a récupéré 14 602 noms et vérifié le CRC de cinq membres BallZ18, dont quatre scènes. `Level01.unity` et `MainMenu.unity` de ce ZIP diffèrent de leurs copies extraites. Dans Level01, les poses de la caméra, des deux déclencheurs, du repère et du cube concordent. |

La copie `dump/BallZ2015` contient un raccourci historique vers `C:\Media`.
Le chemin est absent du poste actuel. La [comparaison authentifiée du dépôt
Azure](CUBZ_BUTTONS.md#historique-azure-vérifié) a depuis recoupé sa branche avec
la copie locale. Les lectures de conteneurs et de sauvegardes se font sans
réparation ni extraction sur place.
