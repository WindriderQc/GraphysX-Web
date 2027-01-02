# Petits jeux : règles, HUD et caméras par source

Entrée : **Jeux ou Archives → Petits jeux · les versions d’origine**, route
[`?app=native-games`](https://graphysx.specialblend.ca/?app=native-games).
Le sélecteur présente neuf profils indépendants des défis modernes. Ils utilisent le
même monde v2, Rapier, les commandes de jeu et le Studio. Les règles, la présentation
et les paramètres de formule font partie du document sauvegardé.

Ce lot rapproche des comportements attestés. Il ne certifie ni l’exécution des anciens
moteurs, ni la parité de tous leurs helpers ou de leurs objets de test.

| Profil | Règle et HUD retrouvés | Caméra et limites |
| --- | --- | --- |
| BallZ 2011 · Level 0 · C++ | Essai libre avec station physique, axes et heure fixe. Aucun score, chrono de course, tour ou écran de victoire. | Vue d’entrée puis suivi sans rotation de la bille. La sélection Web donne accès à la branche 999 inactive au démarrage. |
| Suzanne 1 · Scene3D C++ | Deux anneaux parmi quinze terminent le niveau. Demi-tour puis arrivée comptent les tours et révèlent le tracé jaune du dernier tour. Time, Score, Lap et le tiret du champ Speed. | Position fixe au centre de la carte à hauteur10 native, regard vers la bille. Conversion centrée ×2,4 de la composition déjà portée. |
| Suzanne 2 · Scene3D C++ | Même seuil de deux anneaux et même tracé du dernier tour. Le bouton de niveau suivant retrouve la boucle des deux niveaux. | Même caméra de l’update actif. La pose d’entrée est remplacée par cet update dans la source. |
| Level 1 · ArduinoGUI C# | Vingt anneaux, compteur de jetons d’origine, tours continus, score par pourcentage et tracé du dernier tour. L’avion récupère la bille qui sort du plateau. | Orbite autour du plateau et regard vers la bille. Inclinaison convertie en radians et mouvement lissé. |
| Level 2 · ArduinoGUI C# | Mêmes règles. Les dix personnages retrouvent leurs flammes, leur fumée et leur déplacement à la poussée. | Même orbite. Rapier simule le roulement et les contacts. |
| Level 3 · ArduinoGUI C# | Même session. Les vingt marqueurs `r` produisent les anneaux surélevés de la source. | Même orbite, rapportée aux dimensions 20 × 19 du plateau. |
| BallZ18 · Unity Level01 | [Contacts à 50 Hz et passage de BallAI](BALLZ18_REVIVAL.md#level01-physics-and-contacts). Départ3/2/1 aux instants0,5/1,5/2,5s, GO à3,5s et sons sources. Demi-tour avant arrivée ; temps du tour et dernier tour, sans arrêt après trois tours. L’arrivée reprend sa pose Unity complète, distincte de la correction du défi moderne. | Pose sérialisée et champ60°. `CameraFollow.cs` existe, mais sa GUID n’est pas attachée à Main Camera dans Level01. |
| Math Game · C++ | Démonstration sans victoire : 100×100 cubes, x entier −50…49, z de0 à148,5, y brut `ax²+bx+c` ou `mx+b`. A/B/C/M commencent à0. X est lu mais inutilisé par les équations. | Caméra `[0,0,-200]` vers `[0,50,100]`, ciel NightSky déjà récupéré. Éclairage actuel. |
| Math · C# | Même domaine, A/B/C issus du formulaire (A÷100, B÷10, C brut). M reste1 car FormMath n’expose pas M. X reste sans effet. Les cubes de 0,9 unité et le dégradé par rangée sont confirmés par le constructeur retrouvé. | Caméra `[50,100,-250]` vers `[0,50,100]`. Le rendu Web applique son éclairage et ses matériaux au dégradé. |

Dans le dépôt historique du Datalake à la révision `e113a1a`,
`ArduinoGUI/ArduinoGUI/ScreenSys/MathScreen.cs` transmet la couleur de rangée à
`GfxNet/MoleculeNET.cpp`, qui la convertit en entier. `GraphysX/Molecule.cpp`
crée un cube de 0,9 unité sur chaque axe et applique `RGBA256(c, 0, 255 - c, 255)`.
Les rangées 0 et 99 portent les couleurs RGB `[0,0,255]` et `[252,0,3]` dans la source.

## FormMath et caméra libre

Dans **Math · ArduinoGUI C# → Explorer la formule**, les quatre curseurs
parcourent les entiers de −10 à 10. Le formulaire affiche la valeur utilisée
dans l’équation. **A** divise par 100, **B** par 10, **C** garde la valeur
brute. **X** reste mémorisé sans déplacer les cubes. La pente utilise M = 1
et B. La parabole est le choix initial. Le choix de la pente reste une option
Web. Le Studio conserve la formule, y compris X.

`FormMath.Designer.cs:43–103` et `FormMath.cs` relient A à `trackBar1.Scroll`,
B et X à `ValueChanged` et C à `Scroll`. Le gestionnaire de changement de
valeur du premier ascenseur A est vide. `ScreenSys/MathScreen.cs:61–72,94–115`
montre le formulaire à l’entrée, lit les valeurs et appelle
`Cam_SwitchCtrlMode` sur C. Les trois fichiers C# concordent dans les deux
copies de GraphysX.

Dans `Tech/Repos/GraphysX` à `e113a1a`, `GfxNet/scEditor.cpp:59–61`
inverse `bKeyboardNMouseCtrl`. `GraphysX/SceneEditor.cpp:193` appelle
`clCam.update()`. `Camera.cpp:89–141` et `Camera.h:11–34` établissent
les flèches pour avancer, reculer et glisser, Maj droite pour monter et Ctrl
droite pour descendre. Le déplacement horizontal vaut 0,04 moins 0,01 par
milliseconde sous pression. La vitesse verticale est divisée par dix.

Le Web part du cadrage affiché et y revient sur C. Le moteur d’époque
modifie la caméra TV3D dans `PosLookAt` tout en conservant ses coordonnées
internes. Le Web garde la pose affichée pour éviter un saut au premier
mouvement. La visée demande un glissement, avec 1/100 radian par pixel et
une limite de ±1,3 radian. Le ralentissement utilise 60 Hz comme référence.
Sur écran étroit, toucher l’équation déplie les curseurs.

## Accueil ArduinoGUI

Dans **Archives → ArduinoGUI · Intro Physics**, les flèches font défiler les
trois captures de `FormLevels.cs` en boucle. La capture ou le bouton lance la
partie. **Z** change de destination entre BallZ et Math C#. La capture ouvre
alors les paramètres de la formule. **N** ramène au sélecteur depuis la partie
ou la démonstration. À l’entrée, N attend une sélection comme dans
`IntroScreen.cs`. L’accueil réutilise quatre des neuf profils existants.

Le dépôt historique `Tech/Repos/GraphysX` à `e113a1a` fournit les sources.
Les 13 médias du produit correspondent octet pour octet aux fichiers Git de
StockRoom. Ce sont les six JPEG de `Sky/SkyX`, les deux BMP Alien, `COKE.jpg`,
`ball_Normal.png` et les trois captures du XML. Les captures et les textures
Arduino sont répertoriées dans `src/content/arduino-arenas.json` et
`src/content/arduino-native.json`.

- `IntroScreen.cs`, `Mesh.cpp` et `PhysGeom.cpp` donnent deux piles de dix
  cylindres à huit côtés. Le cuivre a un rayon de 0,5, une hauteur de 0,25 et
  une masse de 0,1. Les canettes ont un rayon de 0,2, une hauteur de 0,5 et
  une masse de 0,05. Le sol de 40 × 40 a son sommet à zéro et une épaisseur
  physique de 2. Les deux lampes ont une portée de 40. La vue de bureau va
  de (0, 10, −10) à (10, 5, 10).
- `MeshSprite.cpp` place le coin du panneau en (20, 2, 20) et le tourne de
  30° autour de Z. La bande de 5,5 × 3,25 unités forme deux triangles. Le
  rouge aux sommets 0 et 3 et l’aqua aux sommets 1 et 2 alimentent les trois
  cosinus de `StockRoom/shaders/funky.shade` (SHA-256
  `aa5d91ceb3306d1db29c1f5f81e5fa5f6bc7b80410ac277373c28b0cb187b2ac`).
  Le temps vaut zéro dans le fichier. Avec une diffuse vide, le Web prend
  le blanc et calcule la couleur sur 32 × 32 pixels. Le relief de
  `ball_Normal.png` se répète deux fois sur chaque axe. L’éclairage et la
  parallaxe du moteur original restent à comparer.
- Le Studio conserve les poses, le maillage et la texture du panneau au
  moment du transfert. Le cadrage mobile, les matériaux, la poussée au clic
  et les contacts Rapier sont adaptés. La préférence de mouvement réduit
  suspend la chute à l’ouverture. Les contrôles `smoke-revival.mjs` et
  `smoke-arduino-intro.mjs` couvrent l’accès depuis Archives, les trois
  parties, la formule, la sauvegarde et la réouverture après redémarrage.

## Le tracé du dernier tour dans Suzanne

`GamePlayScreen.cpp` transmet la position de la bille à `LapChecker` à chaque mise à
jour du jeu. `LapChecker.h` ajoute un point tous les 100 appels à un tracé invisible.
Après le passage de la moitié du parcours puis de l’arrivée, il transfère les points
au tracé visible. Les deux versions de `Spline3D.cpp` relient les points par des
segments jaunes. Le tour en cours reste invisible, et le prochain tour terminé remplace
le précédent, même si sa durée n’a permis d’enregistrer qu’un point.

Le port compte les mises à jour de simulation et conserve la cadence entre les tours.
Le compteur redémarre par partie pour isoler les mondes, alors que la variable statique
C++ était partagée entre instances. Le temps entre deux points dépend de la fréquence
de mise à jour. Les pas explicites de simulation sont comptés et les images rendues
pendant une pause ne le sont pas. Le port garde les 2 048 premiers points de chaque
tour pour borner la mémoire. L’affichage suit le mode jeu.
Un contour sombre fin améliore le contraste des segments jaunes sur le sol clair
de Suzanne 2. Le rendu Web conserve les positions de chaque échantillon.

Dans le Studio complet, **Jeu · règles et caméra → Trace du dernier tour** permet de
changer le réglage. Les scènes Suzanne enregistrées avant cet ajout l’activent par
défaut à la lecture. **Tester le jeu** enregistre un nouveau tour dans la scène
rouverte. La sauvegarde conserve le réglage, et la ligne relève de la session.

## Pilotage des deux Suzanne dans Scene3D

`Scene3D/GamePlayScreen.cpp` transmet la position visée et le clic à
`ZombieKiller`. Les deux copies C++ de `ZombieKiller.cpp` augmentent ou
réduisent le couple de 0,05 unité par mise à jour, avec un plafond de 0,5.
La poussée vise horizontalement le pointeur. Le callback de contact avec
le sol réarme le saut. Le code applique une seule force verticale de 275
unités, et `GraphysX_1/GraphysXdef.h` fixe le pas de Newton à 60 Hz.
[Sources et empreintes](../scripts/fixtures/zombiekiller-sources.json).

Dans les deux profils Scene3D, maintiens le clic sur la scène pour rouler
vers la souris. L’accélération atteint son maximum en dix pas de référence
et revient à zéro en dix pas au relâchement. Espace saute depuis le sol.
Le port reprend le rayon source de 0,3, la masse 1 et la cage `SuperCage.x`.
La visée intérieure utilise le modèle TVM déjà texturé avec `FireArrow800.jpg`,
au rayon apparent de la sphère C++.

La projection de la souris utilise le plan Y = 0. Rapier applique le couple
à l’échelle du plateau et convertit la force de saut en impulsion sur un
pas. Le contact, le rebond, la hauteur finale et le plafond de rotation
relèvent du moteur actuel. Les flèches, la manette et le tactile restent
disponibles. La pause ou la caméra libre coupe l’accélération.

Le Studio sauvegarde la cage et les réglages de conduite. **Tester le jeu**
reprend la conduite au neutre. Les scènes déjà enregistrées avec une poussée
en force conservent ce mode. [Contrôle navigateur](../scripts/smoke-native-gameplay.mjs).

## Contacts bille-sol et bille-mur

Le chargeur Scene3D crée les groupes Newton dans l’ordre BALL 1, HUMAN 2,
FINISH 3, GROUND 4, WALL 5. L’appel qui fixe l’élasticité à 0,3 transmet les
valeurs de l’énumération (1 et 4) et règle donc la paire bille-sol. La paire
bille-mur reçoit l’élasticité Newton par défaut de 0,4. Le frottement passe
par les identifiants résolus et applique au mur 1,1 en statique et 0,8 en
glissement. Le glissement au sol garde la valeur par défaut de 0,5. Le callback
sol réarme le saut et celui du mur journalise le contact.
[Sources et mesures Newton](../scripts/fixtures/suzanne-contacts.json).

Les murs ASCII `#`, `Z`, `z` et `s` utilisent la masse zéro du constructeur
`STEntityParam`. Les 208 murs de Suzanne 1 et les 315 de Suzanne 2 sont
donc fixes dans **Petits jeux · les versions d’origine**. Archive Cup garde
sa version à murs déplaçables.

Les essais isolés exécutent Newton 3.14 et Rapier à 60 Hz, avec une bille
de rayon source 0,3. Pour Rapier, les dimensions, vitesses, gravité de la
sonde et moments d’inertie suivent l’échelle ×2,4. Le rapport de rebond
est la vitesse normale sortante divisée par la vitesse entrante. La rotation
est mesurée juste après le premier choc.

| Mesure | Newton | Rapier avant | Rapier actuel |
| --- | ---: | ---: | ---: |
| Rebond au sol | 0,271 | 0,158 | 0,299 |
| Rebond de face au mur | 0,400 | 0,200 | 0,399 |
| Rotation après un choc oblique au sol (rad/s) | 7,15 | 5,98 | 7,70 |
| Rotation après un choc rasant au mur (rad/s) | 34,43 | 4,56 | 34,53 |

Le port garde les coefficients de rebond lus dans les sources, les
coefficients de glissement et les moments d’inertie de `matrix_setMass`.
Rapier utilise un coefficient de frottement par paire. La souplesse du
contact et la transition statique/glissement relèvent de son solveur.
Les mesures du tableau proviennent du banc Windows initial. Le port actuel applique aussi la réduction angulaire et la gravité décrites dans les [essais extrêmes](#contacts-extrêmes-de-suzanne).
Le Studio conserve les paramètres de contact et les murs fixes. Une
scène enregistrée avant ce lot garde ses propres paramètres.

Le [contrôle navigateur](../scripts/smoke-suzanne-contacts.mjs) lâche la bille
sur le sol et la lance contre un mur de chacun des deux plateaux. Il vérifie
le rebond, l’immobilité du mur et reprend le même essai après sauvegarde
et redémarrage du Studio. La [sonde Rapier](../scripts/probe-suzanne-contacts.mjs)
rejoue les cas mesurés. La [sonde Newton](../scripts/probe-suzanne-newton.cs)
se compile en x86 avec `System.Web.Extensions.dll` et s’exécute à côté de
la copie de travail du DLL épinglé dans le relevé.

## Les acteurs CubX dans les deux Suzanne

Le chargeur ASCII traite chaque tuile `C` comme un acteur TVA. Suzanne 1 le
place aux cases (0, 0) et (39, 39). Suzanne 2 utilise (0, 39) et (39, 39).
Le placement source ajoute 0,5 en X/Z et fixe Y à 5,5. `Actor.cpp`
charge `StockRoom/CubXScreensaver.tva` à l’échelle 0,03. Les copies
StockRoom et CubZ ont la même empreinte.

Dans le SDK archivé, `PlayAnimation(1.0f)` désigne la vitesse. La sonde
exécute l’animation 0 à 30 images/s et retrouve le début à 25 secondes.
Chaque acteur conserve ses 69 nœuds et 44 maillages. Le clip compact
rejoue les positions locales, quaternions et échelles. Sur les 1 794
matrices relevées dans TV3D, l’écart de position maximal est de 0,00401 unité
source, soit moins de 0,00029 unité après mise à l’échelle du plateau.
[Mesures](../scripts/fixtures/suzanne-cubx-motion.json)

**Voir CubX** cadre le premier acteur et **Autre CubX** le second. Les
deux restent animés pendant la partie. Le Studio garde les pièces et
leurs pistes dans le document. La lumière et le matériau neutre sont des
choix de rendu actuels. Le chargeur source utilise les acteurs comme décor.
[Conversion depuis les fichiers épinglés](../scripts/vendor-suzanne-cubx.mjs)

## Lancer de bille et résultats de Suzanne

`Scene3D/GamePlayScreen.cpp` relie **B** à `shotBullet` avec `metal13.jpg`, la
taille 0,15, la masse 1, la force 500 et une durée de vie de 1 000 mises à jour.
`GraphysX (2016)/Scene.cpp` décale la bille le long du rayon de visée.
`Bullet.cpp` applique la force horizontale pendant une mise à jour. Les deux
profils utilisent ces valeurs à l’échelle ×2,4, à 60 pas de référence par
seconde. **Lancer · B** déclenche la même commande que le clavier. Le pointeur
vise un plan horizontal, avec le cap courant comme repli. Le port borne à 24
les billes en cours. Elles disparaissent après 1 000 pas, à la fin ou à la sortie
du jeu et restent hors des documents sauvegardés.

`Scene3D/AfterRaceScreen.cpp` affiche le temps total et le nombre d’anneaux
ramassés sur l’ensemble du niveau. Les deux Suzanne terminent toujours après
deux anneaux. L’écran retrouve **2 / 15**, **Niveau suivant** et **Menu
principal** dans le même dialogue clavier. Le sélecteur et la relance utilisent
les commandes Web existantes. Une scène modifiée reste disponible à la relance.
[Contrôle navigateur](../scripts/smoke-native-gameplay.mjs).

## Objets et sons chargés par Scene3D

Les deux scènes retrouvent les dix sphères bleues et leurs flammes TV3D
à 15 images/s, avec des départs tirés dans le rectangle source et une poussée
de 0,1. Le port conserve les graines dans le document. Le feu fixe et le
cône dynamique Two Way reprennent leurs poses de chargement. Les cinq
sphères de `CreateVoieLactee` reprennent leurs positions source. Trois cartes
utilisent des copies de 2 048 pixels pour accélérer l’ouverture des niveaux.
La visite Voie lactée conserve les fichiers pleine résolution. La couche de
nuages utilise sa transparence Web. [Empreintes des cartes](../scripts/fixtures/prototypes/scene3d-planet-maps.json).

Le damier d’arrivée reprend `Checkerboard.png`, ses dimensions et son orientation calculées sur
les deux extrémités. Le mesh **Finish** de 1 244 triangles vient d’un export
`Create3DText("Finish", "Arial", 42, 0.2)` avec la DLL TV3D conservée.
La position et le bleu suivent l’appel C++. La création et le décodage du
TVM restent reproductibles à partir du relevé. [Géométrie et provenance](../public/assets/ports/scene3d-finish.json).

Les deux copies StockRoom ont les mêmes octets pour `intro.mp3` et
`Piano.mp3`. Les deux sources restent éditables dans le Studio. L’intro se
joue une fois au lancement et le piano en boucle. La pause rend les sources
muettes. La sortie et les résultats arrêtent la lecture de cette partie.
[Vérification des médias](../scripts/vendor-scene3d-assets.mjs).

## Le vol d’AirplaneLP dans Suzanne

Le chargement de `Scene3D/GamePlayScreen.cpp` ajoute **AirplaneLP.TVM** avec
une vitesse paramétrée à 5, une échelle de 1 et une masse de 2. Il demande
`StockRoom/Spline.xml`, active la boucle et affiche le tracé. Les deux
`MeshPrimitive.cpp` configurent le type spline et passent `true` à
`SetPathSpeed`, le paramètre de vitesse constante de l’API TV3D.

Les deux profils utilisent la géométrie TVM déjà décodée, avec ses 5 367
sommets, 9 202 triangles et textures. Les points proviennent du fichier
`StockRoom/Spline.xml` suivi dans la copie historique `Tech/Repos/GraphysX`
du Datalake depuis le commit `797e7c6404871f65b3fc933521546952c952dfb9`.
Les fichiers dans `Tech/StockRoom` et `StockRoom` ont les mêmes octets.
[Copie octet pour octet](../scripts/fixtures/suzanne-airplane/stockroom-spline.txt)
et [variante BallZ2015](../scripts/fixtures/suzanne-airplane/spline.txt).

Les six premiers points coïncident avec BallZ2015. Le septième est
`(30, 10, 0)` dans StockRoom et `(5, 10, 0)` dans BallZ2015. Le lecteur
Scene3D transmet les trois coordonnées directement. Le Web applique le
centrage et le facteur 2,4 des plateaux Suzanne, ce qui place le dernier
point à `(24, 24, −48)` dans les deux scènes.

### Mouvement mesuré dans TV3D 6.5

La DLL conservée `TV3D65.dll` (6.5.20091111.1) appelle
`D3DXVec3CatmullRom` avec les quatre nœuds voisins de la boucle. Sa spline est
une Catmull–Rom uniforme à tension 0,5. Un paramètre entier tombe sur le nœud
correspondant et le septième intervalle revient au premier point.
[Référence DirectX](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3dxvec3catmullrom).

Pour une position `P(u)`, TV3D mesure la distance jusqu’à `P(u + 0,1)`. Il
multiplie cette distance par 10 pour estimer les unités parcourues par
intervalle de la spline. Il avance le paramètre de `5 × Δt / estimation`,
où `Δt` est le temps de la dernière image converti des millisecondes en
secondes. La vitesse `5` est nominale et l’avance réelle varie dans les
virages. Le mesh vise `P(u + 0,1)` après avoir avancé.

Une sonde x86 utilisant une copie de la DLL et du XML a suivi 2 779 poses
sur 44 secondes. Elle rend un mesh avec `RenderAll(true, true)` et relève
sa position par `GetPosition`. Une passe distincte relève l’orientation
avec `GetMatrix`, qui déclenche elle-même une mise à jour du mesh. La boucle
a franchi sa première fermeture à 40,28 s dans la sonde. Le relevé épingle
la version, les empreintes, les positions et les directions mesurées.
[Relevé TV3D](../scripts/fixtures/suzanne-airplane/tv3d-motion.json).

Les deux Suzanne utilisent ce calcul d’avance et cette visée avec une
vitesse nominale de 12 unités Web/s après conversion par 2,4. Le Web
intègre la distance estimée le long de la spline pour retrouver le
paramètre à partir de son horloge, quelle que soit la cadence de rendu.
Le modèle pivote de 180° sur son support pour mettre le nez dans le sens
du déplacement. Six segments jaunes représentent le tracé de référence.
Le Web affiche la géométrie TVM en vol et une enveloppe translucide pour
que la position du corps physique soit lisible pendant la partie.

**Vue du trajet** cadre le plateau et le vol avant de jouer. La caméra
native reprend la main au lancement. Les scènes fraîchement ouvertes à
partir des deux profils sauvegardent le modèle, ses segments, la spline
et son comportement dans le Studio. La simulation d’une scène sauvegardée
repart du début du trajet avec les points enregistrés et utilise
`lookAheadNodes` pour calculer l’avance et la visée. Une modification des
nœuds recalcule le vol. Le relevé intégré et son audit exposent neuf
empreintes, dont celles des deux XML, du modèle TVM et de la DLL TV3D.
La vérification par rapport aux fichiers conservés
s’exécute avec `node scripts/vendor-suzanne-airplane.mjs --check --audit-source`.
L’option `--stockroom=<répertoire>` permet d’indiquer une copie du StockRoom.
[Relevé du vol](../src/content/suzanne-airplane.json).

### Corps physique de l’avion

`Scene3D/GamePlayScreen.cpp` crée AirplaneLP à (5, 5, 5) avant de lui
assigner sa spline. Le corps Newton a une masse de 2 et une enveloppe convexe
générée à partir des triangles du TVM, avec une tolérance de 0,05.
`GraphysX_1/DynamicMesh.cpp` transmet la matrice Newton au maillage.
Dans la DLL TV3D épinglée, `CTVMesh::SetMatrix` conserve le chemin actif.
La mise à jour du maillage reprend la position et l’orientation de la
spline. Le moteur physique dispose de son propre corps.

### Contacts extrêmes de Suzanne

Les deux profils Scene3D reprennent le corps physique d’AirplaneLP. La spline
TV3D continue de guider le modèle visible indépendamment de ce corps.
L’avion Airplane.x du XML de Suzanne 2 reste un autre objet. La Cup garde
ses propres règles et les anciennes sauvegardes gardent leur sol, leur
gravité, leur enveloppe, leurs amortissements et leur plafond de rotation.

#### Deux bancs Newton portant le numéro 3.14

Le [relevé des 25 essais](../scripts/fixtures/suzanne-extremes.json) épingle
les fichiers de GraphysX à `f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25`.
La solution `GraphysX (2016)/GraphysX.sln:25–33` identifie les projets
Newton VS_2013 et BallZ par les mêmes GUID que les projets conservés
dans `Archive/Newton.bckup/VS_2013` et `Scene3D`. Le chemin d’inclusion de
`Scene3D.vcxproj:67` vise Newton/source/newton. Les deux versions de
`PhysGeom.cpp` utilisent NewtonMeshAddFace et NewtonCreateConvexHullFromMesh.

- Le [premier banc Windows x86](../scripts/probe-suzanne-airframe-newton.cs)
  utilise la DLL 3.14 du Datalake à `e113a1a`. Les 5 367 sommets seuls y
  donnent 11 sommets de coque et 17 faces. Les deux impacts de contrôle
  rejoués aux pas 20 et 21 donnent 0,685 et 1,087 unité/s à l’avion sur Z.
  [Données de référence Windows](../src/content/suzanne-airframe.json).
  Cette DLL expose NewtonMeshBeginBuild à la place de l’ancienne API.
  La reconstruction par points de face s’arrête dans dgMeshEffect.h:160
  sur `count <= m_count`. La DLL plus ancienne demande VCAMP120D.dll.
- Le [nouveau banc C++](../scripts/probe-suzanne-extremes.cpp) compile
  directement les 89 fichiers CPP du moteur conservé, sans modification,
  sous Ubuntu x86_64 avec GCC 13.3.0. Il reprend les 9 202 triangles TVM
  dans l’ordre des indices, matériau 0, tolérance 0,05 et identifiant 666
  (`GraphysX_1/PhysGeom.cpp:339–372`). Le fichier StockRoom et les quatre
  autres copies TVM consultées ont la même empreinte. Le banc contourne
  l’extraction GetTriangleInfo de TV3D en décodant le fichier directement.
  Le résultat a [11 sommets et 16 faces](../src/content/suzanne-airframe-faces.json),
  triangulées en 18 triangles pour le Studio. Le contrôle sur le même moteur
  avec les sommets seuls conserve tous les premiers contacts. L’écart maximal
  par composante des deux traces sur 72 pas vaut 0,0068. La différence
  d’enveloppe avec le banc Windows dépend donc de la version du moteur.
  Ce banc isolé ne rejoue pas le programme Visual Studio complet.

#### Repère et impulsions

- `GamePlayScreen.cpp:361–362,417–425` ajoute le sol et crée l’avion à
  (5, 5, 5), échelle 1, masse 2. `Scene.cpp:741–752` et
  `PhysGeom.cpp:75–117` donnent au sol un volume 40 × 2 × 40 centré
  en (20, −1,05, 20), dessus à −0,05. La bille a un rayon de 0,3 et une
  masse de 1. Les moments scalaires issus de matrix_setMass valent 0,0105
  et 0,23333. Le Web centre X et Z sur 20, multiplie positions et vitesses
  par 2,4 et les inerties par 2,4². Les axes restent inchangés.
- `GraphysXdef.h:32–35`, `Scene.cpp:274–281`, `ZombieKiller.cpp:71–97`,
  `DynamicMesh.cpp:27–30` et `PhysGeom.cpp:260–270` fixent 60 Hz et une
  accélération Y de −9,81. Le profil Web applique −23,544. Les essais
  bille-avion et bille-mur isolent le choc sans gravité. Les quatre chutes
  sur le sol appliquent la gravité aux objets de masse non nulle.
- `physics/dgDynamicBody.h:187–197` donne un facteur de vitesse par pas
  de √(1 − 0,02 × 0,1045). Rapier reçoit 60 × (1/facteur − 1).
  `physics/dgBody.cpp:38,289–296` réduit le vecteur de rotation par
  multiplications successives par 0,8 tant qu’il dépasse 45° par pas.
  Le marqueur sauvegardé `scene3d-newton-rotation` active ce calcul
  sur la bille et le corps de l’avion à chaque sous-pas. Rapier fournit
  la vitesse après intégration de la pose. Un écart d’orientation pendant le
  choc reste possible. Le plafond de conduite Web de 60 rad/s est secondaire.
- La restitution effective bille-avion de 0,30 est un réglage Rapier.
  Le paramètre Newton est 0,4. L’ancien 0,12 correspondait à l’enveloppe
  Windows. Avec la nouvelle coque, 0,30 donne moins de 0,01 unité/s
  d’erreur sur chacun des deux tirs de référence. Les dix autres impacts
  vérifient le comportement hors de ces deux cas.

| Mesure | Newton recompilé | Web précédent | Web actuel |
| --- | ---: | ---: | ---: |
| Premier contact ou absence sur 72 pas | 25 cas | 15 concordances | 25 concordances |
| Aile droite, X = 3,21 | aucun | pas 11 | aucun |
| Aile gauche, X = −2,84 | pas 11 | aucun | pas 11 |
| Bille contre mur, vitesse (4, 0, 34), rotation en rad/s | 44,96 | 60 | 45,03 |
| Rotation libre de l’avion lancée à 101 rad/s, premier pas | 41,33 | 100,82 | 41,33 |
| Chute de la bille depuis Y = 5 | pas 61 | aucun | pas 61 |
| Chute de l’avion depuis sa pose source | pas 55 | aucun | pas 55 |

Sur 12 impacts, la moyenne de la norme de l’erreur de vitesse transmise
à l’avion passe de 1,251 à 0,256 unité source/s. Le choc de queue à 24
unités/s garde une erreur de 1,54. Le choc de travers dégrade l’erreur de
vitesse de la bille de 0,34 à 1,22. La frappe plongeante à 42 unités/s
passe de 0,05 à 0,17. La chute de l’avion touche le sol au bon pas mais
le solveur Web donne 10,87 rad/s contre 4,67 et une erreur de vitesse de
6,63 unités/s. Les contacts successifs restent à rapprocher. Les vitesses
extrêmes sont des entrées de banc, sans preuve qu’une conduite ordinaire
les atteignait.

#### Rebond de l’avion sur cinq secondes

Le [banc de chute](../scripts/fixtures/suzanne-landing.json) part de
(5, 5, 5), à plat et au repos, avec la coque à 16 faces. La cible 4
prolonge la chute à 300 pas de 1/60 s. Le fichier conserve le SHA-256
de la sortie complète et 30 états, dont chaque pas de 54 à 76.
Les joints Newton redeviennent actifs aux pas 55, 59, 61, 71, 73, 80,
82 et 86. Rapier passe de 55 et 57 à 55, 58, 62, 67, 72 et 75.

Le réglage bille-avion combiné à celui de la bille au sol donnait
0,3125 de frottement et 0,18 de restitution pour avion-sol. Sur les
deux nouvelles scènes Suzanne, le marqueur `scene3d-airframe-landing`
lie la coque et le plancher. Pour un contact isolé sur le dessus, avec
les coefficients d’origine, le solveur applique temporairement 0,55
de frottement (ajustement Web) et 0,4 de restitution à la paire.
Le premier choc garde le pas 55. Sur les échantillons, l’erreur RMS
de position passe de 1,218 à 0,193 unité et celle de vitesse de 3,922
à 0,995 unité/s. L'écart final passe de 1,983 à 0,293 unité.
L’erreur RMS de rotation augmente de 3,427 à 3,758 rad/s. Les contacts
mixtes, les anciennes sauvegardes sans marqueur et les coefficients
édités conservent leurs réglages. Les 25 témoins précédents gardent
le premier pas de choc ou son absence.

#### Reproduire les mesures

Depuis le dépôt Web, utiliser un dossier de travail extérieur aux archives.
La préparation écrit les flux Float32 et les [25 entrées](../scripts/fixtures/suzanne-extremes.txt)
(nom, cible 0 avion / 1 mur / 2 sol avec bille / 3 sol avec avion, XYZ
initial, vitesse XYZ, rotations Y de l’objet et de la cible). Chaque ligne
de trace contient le pas, le nombre de contacts puis position, vitesse et
rotation de chacun des deux corps. Le contrôle vérifie les empreintes des
sources, des entrées et des deux traces sur la configuration de référence.

```bash
# Use absolute paths for ARCHIVE, WORK and WEB. Build in a fresh scratch directory.
node scripts/vendor-suzanne-extremes.mjs --prepare "$ARCHIVE" "$WORK"
cd "$WORK"
cp -R "$ARCHIVE/Archive/Newton.bckup/source" engine
g++ -std=c++11 -O1 -fpermissive -fPIC -msse4.1 -DNDEBUG -D_POSIX_VER_64 -D_NEWTON_STATIC_LIB \
  -Iengine/core -Iengine/meshUtil -Iengine/physics -Iengine/newton \
  engine/{core,meshUtil,physics,newton}/*.cpp "$WEB/scripts/probe-suzanne-extremes.cpp" -pthread -o replay
./replay faces.bin < cases.txt > traces.txt
./replay vertices.bin < cases.txt > control.txt
echo "drop-chain 4 5 5 5 0 0 0 0 0" | ./replay faces.bin > chain.txt
cd "$WEB"
node scripts/vendor-suzanne-extremes.mjs --check "$ARCHIVE" "$WORK" --landing
node scripts/probe-suzanne-contacts.mjs scripts/fixtures/suzanne-contacts.json "$WORK/result.json"
node scripts/verify.mjs --wait --checks=native-gameplay-suzanne-contacts
```

Le [parcours Chromium](../scripts/smoke-suzanne-contacts.mjs) vérifie les
deux plateaux, les contacts d’ailes, le tir oblique, la rotation, le vol
indépendant et la réouverture de Suzanne 2 avec un champ de vision de 53°.
Les mises en position des impacts passent par les commandes de scène.

## Arènes ASCII 25 à 27

Les trois variantes passent par le même hôte. Les différences viennent du XML
et des grilles. Les [empreintes et grilles](../src/content/arduino-arenas.json)
complètent les [entrées C# et C++](../src/content/arduino-native.json) de
`e113a1a0b016f7b52e90fca1dfba9f91d8a0e01d` sans modifier les manifestes publiés.
Le contrôle de `StockRoom/levelList.xml`, `Level{1,2,3}_base.ASCII` et
`screenShotLevel{1,2,3}.png` inclut la copie indépendante de
`E:/Media/Datalake/Tech/StockRoom`. Les trois captures 784 × 562 portent
le rendu, les FPS et le filigrane. Elles ne montrent pas la colonne de jetons.

Dans `ArduinoGUI/ArduinoGUI`, `Program.cs` lance `ArduinoGUI_Load`.
`ScreenSys/FormTv.cs` enchaîne rendu et mise à jour sur `Application.Idle`.
`ScreenList.cs` relie Intro, Math et BallZ. `IntroScreen.cs:99–101,150–154`
ouvre `FormLevels.cs:27–63`. `LevelList.cs` lit le XML et prévoit des valeurs
de repli. La sélection boucle, affiche le ciel, `Nbr Lap: 3`, `Nbr Human:`
et `Best Score:`. Le clic sur la capture sélectionne l’index. Le Studio Web
utilise la liste des profils et le clic démarre le niveau. L’image initiale
du Designer est une ressource, le fichier ci-dessous vient du XML.

| Fiche et ciel | Grille et blocs | Humains | Best Score | H → h en X,Z | F → f en X,Z |
|---|---|---:|---:|---|---|
| 25 ClearBlue | 20 × 20, 106 T | 0 | 29815.1465 | (18.5,1.5) → (15.5,4.5) | (4.5,15.5) → (1.5,15.5) |
| 26 LostValley | 20 × 20, 140 Z | 10 | 122428.984 | (18.5,1.5) → (15.5,3.5) | (4.5,15.5) → (1.5,15.5) |
| 27 NightSky | 20 × 19, 178 M/$/r | 0 | 158507.313 | (18.5,1.5) → (10.5,6.5) | (6.5,12.5) → (1.5,12.5) |

### Composition et boucle active

- `ScreenSys/BallZScreen.cs:35–144` appelle `GfxNet/scEditor.cpp` puis
  `GraphysX/SceneEditor.cpp:502–759`. `SceneNET.cpp:65–83` expose taille et
  marqueurs. Les centres sont à (colonne + 0,5, 0,5, ligne + 0,5). Les 20
  anneaux ont Y = 0,7 pour R et 1,65 pour r. Les quatre cylindres visuels
  de rayon 0,2, hauteur 2 et huit côtés passent par `addMesh`. Le port retire
  le cadre de la Cup, ses collisions de poteaux et sa foule supplémentaire.
  Le sol carré de côté 20 a sa boîte en (10,−1,10), hauteur 2
  (`PhysGeom.cpp:85,118`). Le Web centre X et Z sur la demi-grille puis
  multiplie les trois axes par 2,4, 2,4 ou 1 selon le niveau. Chaque ouverture
  repart d’une grille neuve. Le maximum de `mapSize` peut rester à 20 lignes
  après `clearScene` dans un éditeur natif réutilisé.
- La bille part en (5,2,5) même sur les grilles marquées @ ou $. La piste
  en (30,0,15) mesure 24 × 0,1 × 4 avec un lacet de 90°. Les dix canettes
  s’empilent en `[5, 0.5 + i, 7.5]` pour i de 0 à 9. Les lampes en (8,20,8) et
  (32,20,32) portent à 40. `GfxNet/Entities.cpp` et `GraphysX/Light.cpp`
  reçoivent les gris diffus 20, ambiant 10 et spéculaire 1, atténuation (0,1,0).
  Les lampes Three.js blanches à 2,08 × échelle² et la clé NightSky restent
  des choix d’exposition.
- `BallZScreen.cs:181–217` avance la scène, vérifie la chute, puis appelle
  RingSys, LChecker et Cam_alignWith. `RingSys.cpp:91–165` garde les prises
  entre les tours. `LapChecker.h:33` initialise le demi-tour à faux.
  `LapChecker.cpp:14–86` et `Tools.cpp:85–94` testent strictement les trois
  axes de la boîte englobante de chaque volume masqué (0,1 × 10 × longueur),
  centré entre ses poteaux et orienté vers le second. H puis F suffisent,
  même à zéro anneau. `TV3DMoteur.cpp:187` alimente `Clock.cpp` en temps réel.
  Les deux horodatages entiers sont soustraits, depuis la création du contrôleur
  ou le dernier F valide. Le C# divise le pourcentage flottant par les ms en
  double précision, multiplie par 10⁸ et conserve le maximum en simple précision.
  `Lap Completed` va à la console. Aucun test de victoire ne lit `nbrTour`.
  `tvScreen.cs:51` traite n pour quitter. Le Web revient aux sources avec N
  et protège une scène modifiée. La Cup exige trois tours et vingt anneaux.
  Ses anciens seuils en ms restent figés pour les médailles Web.
- `Camera.cpp:43–78` prend le relais de la pose (0,10,−10) vers (10,5,10)
  avec pitch −(15 + 40 × distance/rayon). C suspend le suivi en caméra libre.
  `SceneEditor.cpp:176` ne lance pas le panneau de `Displayer.cpp` (Score,
  Lap, Speed provisoire et Time commenté). Le rendu actif de `RingSys.cpp`
  dessine les 20 ZTokenFree/Picked à 5 px de droite dès Y = 20, côté hauteur/24,
  et BallZ! en rouge à 5 px en bas à gauche, gras 32. Le checkout historique
  remplace Turok par CRUSHED. La police HTML et le décalage tactile sont adaptés.
  Time, Score, Record local, Lap et Dernier tour sont des aides Web.

### Contacts ArduinoGUI

`SceneEditor.cpp` définit `loadPhysmat` sans appel retrouvé dans cet hôte.
Le banc conserve donc les paires Newton par défaut. Dans un dossier isolé,
compiler `scripts/probe-suzanne-newton.cs` en x86 avec System.Web.Extensions
et la copie de `Deps/Lib/newton_d.dll`, puis exécuter avec `--arduino`.
Les [cinq mesures Newton 3.14](../scripts/fixtures/arduino-contacts.json)
incluent les SHA-256 de la DLL et de la sortie JSON. Rayon 0,3, masse 1,
inertie 0,0105 par axe (`PhysGeom::matrix_setMass`), amortissement 0,1045,
pas de 1/60 s. Chute de 1 sous 9,81 et impacts horizontaux sans gravité.
Le rapport des vitesses normales passe de 0,371 sur le sol et 0,400 à 0,403
au mur à 0,399 sous Rapier. Aux deux échelles, les écarts restent sous 0,03
et 0,6 rad/s au premier rebond, y compris à vitesse tangentielle 16.
Rejouer avec `node scripts/probe-suzanne-contacts.mjs scripts/fixtures/arduino-contacts.json`.

`ZombieKiller.cpp` relie Espace à la force verticale 275 sur un pas.
Le Web utilise une impulsion de 275 × échelle / 60 sur contact au sol ou
plateforme, vitesse verticale ≤ 0,2. Il ne reprend pas le compteur statique
de `zk_groundContactProcess`. L’appel de création sur B est commenté.
Le [premier rejeu des trois grilles](../scripts/fixtures/arduino-course-newton.json)
utilise les ASCII d’origine et leur sol carré. Compiler le même banc x86,
puis exécuter `--arduino-course <fichier ASCII> true`. Ajouter
`--center-spawn` pour le départ témoin au centre d’une case. Le test
`node --test test/native-gameplay-composition.test.mjs` rejoue ces essais
dans le runtime Rapier avec les vrais colliders. La bille se pose pendant
60 pas, reçoit 90 pas à l’est puis 90 au sud, roule 90 pas en roue libre
et termine avec 60 pas de couple à l’ouest. Les positions sont comparées
chaque quart de seconde en unités d’origine.

| Grille | Blocs | Écart maximal au départ d’origine avant correction | Écart maximal avec départ centré avant correction |
| --- | --- | --- | --- |
| 1 | 106 | 2,422 | 0,174 |
| 2 | 140 | 4,900 | 0,127 |
| 3 | 178 | 0,214 | 0,188 |

### Tours complets et sorties de jonction des Levels 1 et 2

Au départ d’origine (5, 2, 5), la bille reçoit dans Newton des normales
légèrement inclinées vers le bord. Avec des colliders à arêtes vives,
Rapier donnait des normales verticales et la bille restait perchée.
Sans accélérer, son centre passe sous 0,95 unité de hauteur au pas 90
dans Newton. La première correction passait ce seuil aux pas 99 et 89
dans les Levels 1 et 2.

Sur ces deux niveaux, le port arrondit la collision des blocs T et Z. Le rayon vaut
1/1024 unité source sur le Level 1, la tolérance de `dgContactSolver.h`.
Sur le Level 2, le rayon initial de 0,0013 unité passe à 0,001225 après
les [essais au mur](#rebond-au-mur-et-chute-de-la-pile). Les faces conservent leurs dimensions grâce à un noyau de
collider légèrement réduit. Le rayon fait partie de la physique
enregistrée dans le Studio.

Le banc conduit d’abord Newton sur les grilles originales avec le couple
de `ZombieKiller.cpp`. Rapier rejoue ensuite les mêmes points de souris
sur le sol et les mêmes activations de couple à 60 Hz. Le temps se mesure
entre les deux passages de l’arrivée, avec le demi-tour validé entre les
deux. Les écarts quadratiques moyens utilisent les positions échantillonnées
à chaque pas, en unités source.

| Arène et trajet | Newton 3.14 | Première correction Rapier | Écart quadratique moyen avant → après |
| --- | ---: | ---: | ---: |
| Level 1 par l’est | 40,05 s | 39,80 s | 2,53 → 0,81 |
| Level 1 par l’ouest | 38,02 s | 37,45 s | 3,77 → 0,69 |
| Level 2 par l’est | 32,53 s | 32,63 s | 2,83 → 1,11 |
| Level 2 par l’ouest | 34,90 s | 34,85 s | 0,64 → 0,54 |

#### Rejeu diagonal du Level 1

Sur les 2 355 pas de l’enregistrement diagonal, l’écart dépasse
0,1 unité au pas 78, au début de la retombée depuis le rebord de départ.
Dans la première correction, le centre est encore à 0,989 unité de
hauteur au pas 99 alors que Newton est à 0,490. Rapier valide le demi-tour
au pas 1 374 et arrive au pas 2 199 au coin du bloc T à (5, 13).
Newton roule alors à x = 3,376. L’impact renvoie la bille avant la
ligne d’arrivée.

Lors de la correction du diagonal, les deux blocs du rebord de départ
ont reçu un rayon de 0,001225 unité source et un coefficient de rebond combiné de 0,375,
proche du rebond Newton mesuré sur une surface horizontale. Le paramètre
Newton d’amortissement 0,1045 donne une perte de 0,00209 par pas à 60 Hz
dans `dgDynamicBody.h`. La bille du Level 1 utilisait alors 0,1175 sous Rapier,
calibré avec les contacts et les trois tours. Le départ diagonal redescend
sous le seuil au pas 90, comme dans Newton. Au pas 2 199, la bille corrigée
roule à x = 3,499 et passe à l’écart du coin. Les réglages sont portés
par les entités sauvegardées dans le Studio.

| Rejeu Level 1 | Newton 3.14 | Rapier après correction diagonale | Écart quadratique moyen première passe → correction diagonale |
| --- | ---: | ---: | ---: |
| Est | 40,05 s | 39,85 s | 0,81 → 0,48 |
| Ouest | 38,02 s | 37,58 s | 0,69 → 0,89 |
| Diagonale | 29,87 s | 29,93 s | 1,29 → 0,13 |

Sur le tour ouest, le pic d’écart descend de 2,36 à 1,79 unité malgré
la hausse de l’écart moyen. En diagonale, il descend de 4,53 à 0,21 et
le passage de l’arrivée va du pas 2 265 sous Newton au pas 2 267 sous
Rapier. Les essais portent sur la bille, le sol, les blocs et les deux
portes. Les essais séparés ci-dessous couvrent les collisions avec un humain.

Le [rejeu diagonal exact](../scripts/fixtures/arduino-level1-diagonal.json)
est contrôlé automatiquement sur Rapier. Le banc Newton vérifie aussi
que les mêmes points de souris sont reproduits à partir de la DLL archivée.

#### Rejeu ouest du Level 1

La correction du départ avait réduit l’écart sur les 469 premiers pas.
L’écart augmentait au virage nord. Au pas 1 269, la coordonnée Z de la
bille atteignait 1,064 sous Rapier et 0,955 sous Newton. Au pas 1 276,
Newton heurte la face x = 8 du premier bloc T de la bordure nord, avec une
normale (-1, 0, 0) et une vitesse X de -1,151 après le contact. Rapier
frappait le coin au pas 1 277 avec une normale de composantes X = -0,896 et Z = 0,444.
Il repartait fortement suivant +Z. Au pas 1 350, l’écart
de position atteignait 1,73 unité.

Sur 92 échantillons de roulement libre du tour ouest, le taux de
décroissance horizontal Newton vaut 0,12553 s⁻¹. Le réglage précédent
donnait 0,11735 s⁻¹ sous Rapier. Le port applique maintenant à la bille
du Level 1 l’équivalent du facteur Newton 1 - 0,1045 × 0,02 à 60 Hz,
soit un amortissement Rapier de 0,1256626349. Le taux mesuré passe à
0,12550 s⁻¹. Le rayon des deux blocs du départ passe à 0,00121 et leur
rebond combiné à 0,37. Le coefficient combiné du sol passe à 0,39.
Le banc de chute mesure un rebond de 0,3892 contre 0,3993 auparavant
et 0,3711 sous Newton. Les surfaces latérales courantes conservent
leur rebond combiné de 0,4.

Au pas 1 276, la bille corrigée retrouve le contact sur la face x = 8,
avec une normale (-1, 0, 0) et une vitesse X de -1,151 après le choc.
Elle retrouve aussi le second contact au pas 1 365. Le demi-tour du
rejeu ouest passe du pas 1 690 au pas 1 652 (1 642 sous Newton).

| Rejeu Level 1 | Newton 3.14 | Rapier actuel | Écart quadratique moyen correction diagonale → actuelle | Pic actuel |
| --- | ---: | ---: | ---: | ---: |
| Est | 40,05 s | 39,87 s | 0,48 → 0,31 | 1,28 |
| Ouest | 38,02 s | 37,92 s | 0,89 → 0,29 | 0,82 |
| Diagonale | 29,87 s | 29,75 s | 0,13 → 0,18 | 0,47 |

L’ajustement conserve les trois passages de portes pour chaque trajet.
L’écart du diagonal remonte légèrement et reste sous les seuils
du banc précédent (0,3 unité RMS et 0,7 unité au pic). Les essais
après réouverture de scène valident les mêmes trois portes pour
l’ouest et le diagonal. Le [rejeu ouest complet](../scripts/fixtures/arduino-level1-west.json)
épingle les 2 750 points de souris et les positions de référence Newton.
Le banc automatique compare chaque position et contrôle le passage
du bloc x = 8, y compris sur une scène exportée puis rechargée.
Les contacts isolés couvrent désormais les paramètres effectifs
des trois niveaux.

Pour reproduire le [banc des tours](../scripts/fixtures/arduino-full-laps.json),
compiler le même probe x86 à côté de la DLL dans un dossier de travail.
`GRAPHYSX_NEWTON_LAP_PROBE` pointe vers cet exécutable et
`GRAPHYSX_NEWTON_ARCHIVE` vers le dépôt historique qui contient StockRoom.
Lancer `node --test test/native-gameplay-composition.test.mjs` avec ces
deux variables pour exécuter aussi le rejeu Newton.

### Tour du Level 3 et chocs du Level 2

Dans le dépôt historique `e113a1a0b016f7b52e90fca1dfba9f91d8a0e01d`,
`StockRoom/levelList.xml` donne 0, 10 et 0 humains. Dans
`ArduinoGUI/ArduinoGUI/ScreenSys/BallZScreen.cs`, lignes 90 à 119,
la bille démarre en (5, 2, 5). Le profil transmet directement
`iNumHuman` à `addFlameHumans`. Voir `GfxNet/scEditor.cpp`,
`GraphysX/SceneEditor.cpp` lignes 460 à 472 et les
[empreintes des sources du mouvement](../src/content/arduino-human-motion.json).
Les lettres H et h de la grille 3 marquent la demi-course.
Le départ sur le signe dollar et les trois tours de la Cup restent propres à la Cup.

#### Trajectoire sur les plateformes

Le [rejeu du Level 3](../scripts/fixtures/arduino-level3-lap.json)
utilise le même banc x86 que les deux premiers niveaux. Il lance
`--arduino-drive` sur `StockRoom/Level3_base.ASCII` avec la DLL
Newton 3.14 vérifiée par SHA-256. La grille mesure 20 × 19 avec un
sol carré de 20, 178 cubes unitaires M, r ou $ et vingt anneaux à y = 1,65.
Le trajet quitte la plateforme centrale à hauteur du couloir x = 6,4,
passe l’arrivée, remonte vers la zone oblique puis revient par le couloir.
Aucun saut. Les 1 573 pas incluent 60 pas de stabilisation et 100 après
le dernier passage. Le banc isole la bille et le terrain sans les canettes.

| Mesure à 60 Hz | Newton | Rapier avant | Rapier après |
| --- | ---: | ---: | ---: |
| Arrivée, mi-course, arrivée en pas | 400, 983, 1473 | 395, 1007, 1447 | 399, 983, 1475 |
| Intervalle entre arrivées | 17,883 s | 17,533 s | 17,933 s |
| Écart quadratique moyen de position | référence | 0,757 | 0,060 |
| Écart maximal de position | référence | 2,188 | 0,1164 |

Les valeurs Rapier de 0,0017 unité pour le rayon des arêtes et 0,123
pour les deux amortissements sont calibrées sur ce trajet et les deux
départs de 390 pas. Sur ces derniers, les pics passent de 0,214 à 0,159
au départ source et de 0,188 à 0,159 au centre. Les dimensions extérieures
restent identiques. Les scènes enregistrées gardent leurs propres paramètres.

`GraphysX/LapChecker.cpp` lignes 14 à 85 et `Tools::IsPositionInsideBoundingBox`
utilisent le centre dans les bornes strictes des boîtes englobantes.
Une arrivée avant la demi-course ne réinitialise rien. Le premier temps
compté part de la création du chronomètre. Aux lignes 193 à 209,
`BallZScreen.cs` demande d’abord le pourcentage à `CLRingSys`, puis
calcule le score sur les millisecondes réelles. Sur les positions Newton,
la proximité à moins de 0,6 unité atteint trois anneaux aux pas 97, 142 et 194.
Le rejeu utilise des pas fixes et des portes reconstruites depuis les poses
source. Il ne mesure ni le rythme du rendu TV3D ni une partie enregistrée
à l’époque. Dans Chromium, le conducteur corrige la direction à chaque pas
vers les mêmes cibles dans la scène complète. Le contrôle à commandes
strictement identiques porte sur la grille isolée. Les canettes et l’ordre
de création des corps peuvent infléchir la trajectoire sur la scène complète.

#### Transfert bille-humain

`GraphysX/PhysGeom.cpp` lignes 249 à 278 emploie deux fois le carré
du rayon dans la formule d’inertie. Les deux sphères ont un rayon de 0,3.
Pour des masses de 1 et 0,2, chaque axe vaut respectivement 0,0105 et
0,0021 en unités source. Le port multiplie par le carré de l’échelle 2,4.
Rapier recalcule la masse dès l’attache des colliders de densité nulle
pour que la première poussée agisse. Le premier port utilisait un frottement de 0,5 sur les deux corps et
le rebond 0,4 du banc sans `loadPhysmat`. Dans `Human.cpp` lignes
32 à 89, l’inscription du rappel de mort à l’arrivée est commentée.
Le choc ne retire aucun personnage et ne donne aucun point.

Le mode `--arduino-human` du [banc](../scripts/probe-suzanne-newton.cs)
produit [six essais](../scripts/fixtures/arduino-human-contacts.json).
La bille part de (7, y, 5) à 6 unités/s vers +X. L’humain en (8, y, 5 + décalage)
reçoit une force de 0,2 vers +Z avant son premier virage au pas 21.
À y = 2,5, les décalages de 0, 0,2 et 0,4 donnent un contact aux pas 6, 6 et 7.
À 0,65 il n’y a aucun choc. Au pas 12, l’erreur de vitesse de l’humain
sur le choc frontal descend de 1,875 à 0,354 unité/s. À 0,4,
l’erreur de rotation descend de 4,15 à 0,092 rad/s.

Au sol, y = 0,3 et la bille tourne initialement à −20 rad/s sur Z.
Le contact frontal laisse encore 15,89 rad/s d’écart de rotation chez
l’humain au pas 12, puis 0,42 au pas 20. Pour le choc décalé de 0,4,
l’écart passe de 8,47 à 0,31. La reprise du roulement est plus lente
sous Rapier dans cette première mesure.

#### Chocs simultanés et glissement après impact

Le banc Newton couvre maintenant [six configurations à deux humains](../scripts/fixtures/arduino-crowd-contacts.json).
Les vingt pas précèdent le premier changement de direction. Les cas
parallèles, en chaîne et décalés démarrent en vol ou au sol. Dans la
paire, la bille frappe les deux humains au pas 6 sous les deux moteurs.
Dans les chaînes, elle frappe le premier au pas 6 et celui-ci
transmet l’impact au second au pas 7.

Dans `dgContact.cpp`, Newton utilise 0,9 pour le frottement statique
et 0,5 pour le frottement dynamique, avec un seuil tangentiel de 0,3 unité/s.
Lors de cette série à amortissement angulaire de 0,1045, le frottement
Rapier des humains passe à 0,9 pour rapprocher la reprise du
roulement. Les contacts avec la bille et le sol utilisent une combinaison
de 0,671. Le coefficient de restitution reste 0,4. C'est une adaptation
au coefficient unique de Rapier. Les douze essais retrouvent les mêmes
premiers pas de contact et les mesures en vol sont identiques à la passe précédente.

| Cas au sol | Écart RMS de position avant → après | Écart RMS de vitesse avant → après | Pic de l’écart de rotation des humains avant → après |
| --- | ---: | ---: | ---: |
| Paire | 0,056 → 0,044 | 0,448 → 0,386 | 18,71 → 15,97 |
| Chaîne | 0,129 → 0,104 | 0,821 → 0,732 | 14,41 → 7,83 |
| Chaîne décalée | 0,067 → 0,056 | 0,487 → 0,432 | 20,68 → 18,18 |

Sur le choc frontal à un humain, l’écart de rotation au pas 12 passe de
15,89 à 5,37 rad/s et au pas 20 de 0,42 à 0,06. Sur le choc décalé,
il passe de 8,47 à 3,65 au pas 12 et de 0,31 à 0,44 au pas 20.
L’écart RMS de rotation de la chaîne décalée est pratiquement stable.
Les écarts transitoires de rotation des impacts multiples persistent.
Le banc Chromium contrôle le transfert au sol avec les dix acteurs en
jeu et après réouverture du Studio.

### Retour à la piste et capture par AirplaneLP

`GraphysX/Airplane.cpp` et `Mesh.cpp` fixent quatre nœuds de décollage,
puis ajoutent la position de la bille à la spline ouverte. Le second
`SetPathSpeed(1.5)` utilise le mode par nœud. `BallZScreen.cs` appelle
`goCatch` uniquement sous y = -5 après le pas Newton. La capture utilise
le rayon de 5 unités autour de la position rendue de l’avion. En cas
d’échec, le compteur statique ajoute un nœud tous les 26 appels et se
poursuit lors du sauvetage suivant.

La DLL TV3D accepte les nœuds répétés. Le relevé en fenêtre masquée
confirme le maintien au dernier nœud et le retour à la piste
(30,0.5,5) au rendu suivant `SetPathSpeed(0)` et `ResetPath(0)`.
Dans `PhysGeom.cpp::reset`, la matrice est déplacée vers (5,2,5),
puis la force et la vitesse linéaire sont mises à zéro. Le [banc Newton
de chute et remise en place](../scripts/fixtures/arduino-rescue-newton.json)
confirme que la vitesse angulaire est conservée.

La chute libre Newton atteint y = -336,88 après 600 pas (10 secondes).
L’avion suivant le chemin TV3D est alors à y = -105,81 et reste hors du
rayon de capture. Le port garde la profondeur bornée à -7 pour assurer
une interception jouable et laisse la rotation décroître pendant l’attente.

Le [relevé TV3D des cibles successives](../scripts/fixtures/arduino-rescue-tv3d.json)
rejoue la chute libre et deux chutes bornées à 60 Hz via
`GetSplinePoint` dans la DLL archivée. Le premier sauvetage de la chute
bornée est validé au pas 218, puis le suivant au pas 437. Le port
précédent les validait aux pas 216 et 433 et gardait l’avion au point
de capture. Le port actuel retrouve les pas 218 et 437, le retour à la
piste et une erreur maximale de position de l’avion de 0,00021 unité
sur les deux sauvetages. À 600 pas sans borne, le pic échantillonné
de l'erreur de position de l'avion reste sous 0,001 unité.

Le banc Rapier utilisant la physique du Level 2 commence le sauvetage
au pas 64 de la chute, comme Newton, et capture au pas 218.
L’écart de position de la bille pendant les 60 premiers pas reste
inférieur à 0,038 unité. La remise en place conserve la vitesse
angulaire et remet la vitesse linéaire à zéro. Le retour à la piste,
la conservation du chrono, des anneaux et du demi-tour sont testés
en jeu et après sauvegarde et réouverture du Studio.

Pour reproduire le relevé, compiler
[`probe-suzanne-newton.cs`](../scripts/probe-suzanne-newton.cs) et
[`probe-arduino-rescue-tv3d.cs`](../scripts/probe-arduino-rescue-tv3d.cs)
en x86 avec `System.Web.Extensions.dll`, dans un dossier de travail
contenant les DLL Newton et TV3D épinglées. Le premier exécutable
accepte `--arduino-crowd` et `--arduino-reset`. Le second accepte
`trace <arduino-rescue-newton.json>` et `render` pour le témoin de
réinitialisation TV3D. Les variables `GRAPHYSX_NEWTON_LAP_PROBE` et
`GRAPHYSX_TV3D_RESCUE_PROBE` activent les comparaisons natives dans
le test de composition.

### Chocs simultanés et canettes

Le [banc x86](../scripts/probe-suzanne-newton.cs) accepte
`--arduino-impacts <chemin de StockRoom>`. Avec les deux variables
du banc des tours, le test de composition contrôle aussi la DLL,
les deux grilles et la reproduction des [15 traces](../scripts/fixtures/arduino-group-impacts.json).
Les essais utilisent Newton 3.14 sur un fil à 60 Hz, avec la gravité
−9,81 sur Y, le sol et les 140 ou 178 blocs du niveau. Les positions et
vitesses imposées au départ décrivent des essais contrôlés. Les relevés
aux pas 12 et 20 précèdent le premier changement de cap des humains.
Le [rejeu Rapier](../scripts/arduino-impact-replay.mjs) convertit les états en
unités source et conserve les rotations en rad/s. Il compare les normes
des écarts de vecteurs. Newton consigne les articulations de contact actives
de la bille avec chaque cible, en excluant le sol et les murs. Le Web relève
le premier pas où la vitesse horizontale d’une cible dépasse 0,6 unité/s.

#### Deux et trois humains

Les cibles de masse 0,2 reçoivent la poussée +Z de l’essai précédent.
La bille part à 6 unités/s vers +X. Pour la paire, les deux centres sont écartés de 0,7 sur Z.
Le choc triple répartit trois centres autour de l’axe de tir à
des hauteurs différentes. Les cases de la grille et les essais de roulement
sont conservés dans la trace, avec un couloir libre et un autre près du mur Z.
Après rechargement du monde, l’ordre de résolution des contacts peut varier.
L’écart de vitesse maximal mesuré sur les trois cibles en vol au pas 20
passe de 0,032 à 0,0414 unité/s selon la création des corps.

- Les deux et les trois contacts commencent ensemble au pas 7 dans Newton.
  Les mêmes réponses simultanées apparaissent au pas 7 dans Rapier. Le témoin
  décalé donne 7 puis 11 dans Newton et 7 puis 10 dans Rapier.
- `dgDynamicBody.h` lignes 28 à 29 et 147 à 198 applique à la rotation le
  facteur 1 − 0,1045 × 0,02 par pas. Le réglage angulaire Rapier devient
  0,1256626349. Au pas 20, la plus grande erreur de rotation des humains
  en vol passe de 0,274 à 0,229 rad/s à deux et de 0,168 à 0,127 à trois.
  L’amortissement linéaire reste celui du test de marche. Le convertir
  aussi portait l’erreur de vitesse du choc frontal isolé à 0,371 unité/s.
- Au sol, le glissement initial subsiste. L’erreur de rotation des cibles
  atteint 5,06 rad/s au pas 12. Au pas 20 elle retombe à 0,65 dans le
  couloir libre et atteint 8,38 près du mur. Avec le même amortissement
  et un frottement de 0,5 au lieu de 0,9, ces trois écarts étaient de
  9,98, 0,98 et 3,68 rad/s. Le réglage de la série en chaîne reste
  préférable en terrain libre. La seconde collision près du mur reste
  moins fidèle avec un écart de vitesse de 2,24 unités/s au pas 20. Le témoin décalé garde 1,18 rad/s d’écart
  au pas 20.

#### Canettes du Level 3

`BallZScreen.cs` lignes 122 à 137 crée les dix cylindres de masse 0,01
aux hauteurs 0,5 à 9,5 en (5, y, 7,5). `GfxNet/scEditor.cpp:45` passe par
`EntityNET.cpp:46–58` et `SceneEditor.cpp:370–372` jusqu’à `CLDynamicMesh`.
`PhysGeom.cpp:111–112,164–169,249–278` emploie un rayon de 0,2 et une
hauteur de 0,5. Les 16 segments servent au rendu. `dMath/dMatrix.cpp:87–97`
donne la rotation de π/2 autour de Z. La DLL retourne les moments locaux
(0,000169167, 0,000046667, 0,000169167). Le passage au cylindre vertical
Rapier échange donc X et Y.

`physics/dgWorldDynamicUpdate.cpp:37,809–827` applique un facteur 4 au
corps lourd lorsque le rapport 100 dépasse le seuil 25. Voir aussi
`dgWorldDynamicsSimpleSolver.cpp:365–366,616–617`. Sur ce plateau sans
humains, le port multiplie la masse et les trois moments de la canette
par quatre. Le Studio conserve cette **masse effective de 0,04**. Cette
équivalence pour les impulsions de la bille ne s’étend pas aux forces
personnalisées d’une scène modifiée. Les deux autres profils gardent
leurs canettes d’origine Web. `dgContact.cpp:51–55` donne 0,4 de rebond,
0,9 de frottement statique et 0,5 en glissement. Le coefficient unique
des canettes vaut 0,9 sous Rapier, choisi sur les deux chocs décentrés.
Avec la bille à 0,5, le frottement combiné vaut environ 0,671.

| Cas au pas 12 | Première réponse | Erreur de vitesse de la bille avant → après, unités/s |
| --- | ---: | ---: |
| Pile originale, quatrième canette | 7 | 0,259 → 0,021 |
| Pile originale, deuxième canette en roulant | 7 | 0,530 → 0,022 |
| Canette seule, impact décentré sur X | 7 | 0,202 → 0,010 |
| Canette seule, impact décentré sur Z | 7 | 0,202 → 0,017 |
| Canette posée sur une plateforme | 7 | 0,869 → 0,068 |

Les dix essais incluent le flanc à 3, 6 et 9 unités/s, le bord supérieur
et un tir manqué. La première canette commence à l’intérieur des blocs.
Sa séparation et la chute ultérieure de la pile dépendent du solveur.
La canette seule posée sur la plateforme garde 10,69 rad/s d’écart au
pas 12 après le double contact avec le support et la bille. Les essais
Chromium contrôlent les deux frappes sur la pile originale et les groupes
de deux et trois humains dans le jeu et après réouverture à froid du Studio.
Les positions aléatoires des autres humains sont déplacées hors du couloir
pendant ces mesures. Aucun changement aux règles de la Cup.

Les chemins Newton sont relatifs à `Deps/Include/Newton` de la révision
historique citée plus haut. Empreintes SHA-256 des entrées du banc
dans [le relevé source](../scripts/fixtures/arduino-impact-sources.json).


#### Grands chocs, chute et tour avec les dix canettes

Le banc x86 accepte désormais `--arduino-can-spin <StockRoom>`,
`--arduino-can-cascade <StockRoom>` et
`--arduino-drive-cans <Level3_base.ASCII>`. Les nouveaux essais recréent
les 178 cellules avant le sol, la piste orientée à 90 degrés et la bille.
Les canettes utilisent ensuite le groupe par défaut de Newton.
`GraphysX/PhysMatCache.h:25` et `PhysMatCache.cpp:19–41` fixent pour la
paire défaut/défaut la souplesse à 0,05, le rebond à 0,4 et les
frottements statique et cinétique à 1 et 0,5. Cette paire concerne notamment
les contacts entre canettes. Les quinze traces contrôlées précédentes
restent reproductibles avec leurs groupes d'essai.

Dans `dgBody.cpp:38,298–318`, Newton réduit le vecteur de vitesse angulaire
par des facteurs successifs de 0,9 jusqu'à ce que la rotation par pas soit
inférieure ou égale à 45 degrés. La DLL confirme ce facteur sur une canette
lancée à 90 rad/s. Elle ressort du premier pas à 42,957 rad/s.
Les dix canettes du Level 3 portent désormais le tag
`arduino-newton-can-rotation`. Le Studio le conserve et Rapier applique
la réduction aux vitesses sortantes à chaque pas de 60 Hz.

| Choc | Pic Rapier avant | Pic Rapier corrigé |
| --- | ---: | ---: |
| Haut, axe X, 18 unités/s | 74,01 | 43,70 |
| Haut, axe Z, 18 unités/s | 106,32 | 45,77 |
| Rebord, axe X, 20 unités/s | 60,81 | 44,33 |
| Rebord, axe Z, 20 unités/s | 76,46 | 45,42 |
| Rebord, axe Z, 35 unités/s | 133,36 | 46,50 |
| Pile originale, axe Z, 18 unités/s | 106,32 | 45,77 |

Les vitesses du tableau sont exprimées en rad/s. Les six tests retrouvent
le premier pas de réponse de la cible et une erreur RMS de rotation plus
faible sur les échantillons Newton. Pour le choc à 35 unités/s, elle passe
de 65,18 à 7,80 rad/s. La limite théorique à 60 Hz vaut 47,124 rad/s.
Les conditions extrêmes complètent les dix chocs précédents. La rotation
dans le pas de collision et les positions après les contacts demeurent
dépendantes du solveur. Les cinq relevés sur 180 pas dans
[les traces Newton](../scripts/fixtures/arduino-coke-contacts.json)
documentent les écarts. Pour la chute d'une canette seule, l'écart de
position après trois secondes vaut 0,759 unité. La pile après une frappe
a une erreur RMS de position de 1,817 unité. L'essai de cylindre arrondi
selon la tolérance de `dgCollisionCylinder.cpp` dégrade le choc avec le
support. L'intégration de la chute libre au dernier vecteur de vitesse
rapproche la canette seule et perturbe les chocs ou les tours déjà validés.

Le [nouveau tour enregistré](../scripts/fixtures/arduino-level3-coke-lap.json)
utilise 1 626 points visés et états du bouton, avec la pile originale en
liberté. Le contrôleur vise la voie étroite à X = 6,32. Les deux moteurs
terminent sur les mêmes commandes.

| Moteur | Pas de passage des portes | Durée entre départ et arrivée |
| --- | --- | ---: |
| Newton | 401, 992, 1526 | 18,750 s |
| Rapier | 401, 963, 1504 | 18,383 s |

L'écart RMS de position sur l'ensemble du rejeu vaut 0,832 unité, le pic
2,106 unités. Newton enregistre 209 pas de contact bille-canette, Rapier
en relève 39. Le banc retient les 1 573 commandes du tour de grille
isolée pour contrôler aussi les jonctions sans canettes. Ce tracé
antérieur s'arrête après un passage de porte avec la pile active dans
les deux moteurs. Le nouveau tracé complet et les contacts sur trois
secondes permettent de poursuivre la comparaison des trajectoires.

Le test de composition relance les relevés avec la DLL archivée si
`GRAPHYSX_NEWTON_LAP_PROBE` et `GRAPHYSX_NEWTON_ARCHIVE` sont renseignées.
Le test Chromium du jeu et de la réouverture à froid du Studio utilise
les points de passage du tour avec canettes et le document chargé en pause.
La pile tombe dès l’entrée en jeu, tandis que la réinitialisation du chrono
ramène la bille à son départ. Un témoin public a ainsi commencé avec les
canettes supérieures à −2,885 unités/s. Le banc recharge les poses et vérifie
les vitesses nulles des dix canettes avant de lancer le tour. Il couvre
également le choc à 18 unités/s contre la pile. Les anciennes créations
conservent leurs paramètres enregistrés.

### Rebond au mur et chute de la pile

Le [banc x86](../scripts/probe-suzanne-newton.cs) accepte
`--arduino-response <chemin de StockRoom>`. Les mêmes variables et les
mêmes empreintes que pour `--arduino-impacts` activent la comparaison
exacte avec les [six traces](../scripts/fixtures/arduino-wall-stack.json).
Deux exécutions donnent les mêmes octets. Chaque essai recrée le monde
Newton 3.14, sur un fil, à 60 Hz, avec gravité −9,81 sur Y. La paire
canette-canette reprend les valeurs du chargeur. Les niveaux, la bille et les cibles reprennent les constructeurs
du banc précédent. Les tirs sont des entrées contrôlées. La séquence
ne provient pas d’une partie enregistrée à l’époque.

#### Blocs Z du Level 2

La bille part de (7, 0,3, 5) vers +X et roule à la vitesse initiale v
avec une rotation −v/0,3 autour de Z. Les humains démarrent à X = 8,
Y = 0,3 et Z = 4,65 et 5,35. La poussée +Z reste celle du premier cap
de `Human::ForceNTorque`. Le relevé s’arrête au pas 20 avant le virage
aléatoire. Les blocs de la colonne 9 commencent à X = 9.
`TouchesBlock` suit les joints actifs avec contacts sur des corps fixes
au-dessus du sol. Le [rejeu Web](../scripts/arduino-response-replay.mjs)
repère le changement de signe de la vitesse X entre les pas 12 et 20.

| v | Premier joint Newton | Inversion Rapier | Erreur maximale de vitesse au pas 20 | Erreur maximale de rotation au pas 20 |
| ---: | --- | --- | ---: | ---: |
| 5 | aucun | aucune | 0,119 → 0,119 | 0,631 → 0,631 |
| 6 | 19 et 20 | 19 et 19 | 2,241 → 1,400 | 8,382 → 3,740 |
| 7 | 17 et 17 | 16 et 16 | 2,019 → 0,605 | 8,212 → 2,252 |

Les colonnes d’erreur comparent les normes des différences de vecteurs
en unités/s et rad/s, sur les deux cibles du banc isolé. Le rayon
d’arête Rapier passe de 0,0013 à 0,001225 unité source sur les 140 blocs.
La sortie de la jonction sans commande rejoint le pas 90. Les deux
tours dirigés durent 0,30 et 0,18 s de moins que dans Newton.
La géométrie visible et le frottement des humains restent identiques.
Les contacts à la jonction de deux blocs sont sensibles à l’ordre de
création des corps. Sur dix chargements de la scène complète, l’écart
de rotation peut encore atteindre 8,68 rad/s à 6 unités/s. Le rayon
calibré ne garantit donc pas le même gain à chaque rechargement.

#### Dix canettes du Level 3 pendant 60 secondes

Les essais utilisent l’ordre de construction du chargeur et les
paramètres de `PhysMatCache` décrits plus haut. Le départ libre place
la bille en (5, 2, 5) sans couple. Les autres départs reprennent les
deux tirs sur la pile. Les dix corps restent dynamiques, y compris
le premier au milieu des blocs. Le test vérifie les neuf échantillons
communs aux relevés de 180 et 3 600 pas, canette par canette.

La sortie est le premier passage sous Y = −2, sous la dalle.
`NewtonBodyGetSleepState` (`Newton.h:895`) distingue le dernier
endormissement continu des pauses suivies d'un redémarrage.
Les canettes sont numérotées à partir de 1 dans l’ordre de création.
Celles qui quittent le plateau continuent à tomber. Le reste dort
avant la fin de la minute.

| Départ | Canettes sorties et pas Newton | Dernier endormissement Newton | Erreur RMS des hauteurs à 0,4 puis 0,405 | Sorties Rapier à 0,4 puis 0,405 |
| --- | --- | ---: | ---: | ---: |
| Sans tir | nº 2 au pas 398 | 1 812 | 0,596 → 0,163 | 3 → 3 |
| Quatrième canette | nº 7 au pas 1 207 | 1 086 | 0,291 → 0,192 | 4 → 2 |
| Deuxième canette | nº 8 au pas 280, nº 5 au pas 283 | 1 418 | 0,288 → 0,246 | 2 → 4 |

Pour chaque échantillon, le test classe les dix hauteurs par ordre
croissant et ramène les valeurs négatives à zéro. La moyenne quadratique
porte sur les dix rangs et les treize instants. Cela mesure l’affaissement
de la pile sans donner un poids disproportionné à la distance parcourue
sous le plateau. Les coordonnées et vitesses individuelles restent dans
la trace. Les compteurs de sortie et de sommeil sont indépendants.

Le tableau compare la restitution de Newton (0,4) au candidat Web
(0,405) dans la scène isolée. Le document commence par le sol.
`loadDefinition` crée les corps sans parent en ordre inverse.
Le test rejoue aussi le document inversé, puis le plateau avec la
piste dans les deux sens. L’erreur RMS globale varie avec l’ordre.

| Création des corps | 0,4 | 0,405 |
| --- | ---: | ---: |
| Banc isolé, sol en dernier | 0,418 | 0,203 |
| Banc isolé, sol en premier | 0,288 | 0,291 |
| Plateau, canettes en premier | 0,436 | 0,328 |
| Ordre Newton, blocs par ligne, dalle, piste, bille, canettes 1 à 10 | 0,269 | 0,273 |

Dans le dernier cas, 0,405 améliore la chute libre mais dégrade les
deux tirs. À 0,4, trois canettes sortent sans tir, deux au tir haut
et aucune au tir bas. La position finale et le sommeil individuel
restent sensibles à l’ordre de résolution.

La remise au départ replace la bille et laisse les autres corps
poursuivre leur chute. Le test du tour avec direction corrigée à chaque
pas couvre trois départs après 0, 4 et 20 pas. Le contrôle distinct des
1 626 commandes enregistrées avec les dix canettes reste déterminant.
À 0,39, une seule porte est franchie. À 0,41, la dernière arrive 43 pas
trop tôt, hors tolérance. À 0,405, les passages ont lieu aux pas
404, 999 et 1 496 mais le parcours piloté dans Chromium après
réouverture à froid du Studio manque la dernière porte.

On conserve donc 0,4 pour les dix canettes. Le tour enregistré passe
aux pas 401, 963 et 1 504 (18,383 s). Rapier relève 39 pas de contact
avec la bille contre 209 dans Newton. L’erreur RMS sur la trajectoire
complète vaut 0,832 unité et le pic 2,106. Chromium rejoue les six
séquences dans le jeu et après modification de la caméra, sauvegarde et
réouverture à froid du Studio, sans réordonner les entités sauvegardées.

### Contacts des canettes avec les plateformes (PR #247)

Le mode `--arduino-platform-witness <StockRoom>` du
[banc x86](../scripts/probe-suzanne-newton.cs) mesure six situations
sur les 178 blocs du Level 3. Les [échantillons](../scripts/fixtures/arduino-can-platform.json)
contiennent les positions, vitesses, axes, joints actifs, coordonnées des
contacts, normales et vitesses tangentielles. La comparaison avec la DLL
Newton 3.14 inclut le joint bille-canette et l'endormissement continu.

| Départ de la canette | Premier contact plateforme | Points de contact | Dernier endormissement Newton |
| --- | ---: | ---: | ---: |
| Posée sur la jonction puis frappée | 1 | 10 | — |
| Chute centrée sur un bloc | 32 | 6 | 71 |
| Chute au milieu de deux blocs | 32 | 10 | 79 |
| Canette déjà engagée dans la jonction | 1 | 4 | 80 |
| Centre proche du bord | 32 | 5 | 86 |
| Centre en porte-à-faux | 32 | 3 | — |

Les hauteurs de départ de la pile suivent le chargeur d'origine. La première
canette reste au milieu de la jonction. Le banc confirme qu'une chute
verticale sur un bloc rebondit pratiquement sans basculer lorsque le centre
se trouve dans le polygone de contact. La canette en porte-à-faux bascule
et quitte la dalle. Rapier introduisait un couple latéral lors de ces
chutes sur un support suffisant et amplifiait cet écart aux rebonds suivants.

Le correctif rétablit cette réponse pour une chute verticale sur une
seule face plane fixe. Il exige que la projection du centre soit sur
la face et que les points de contact entourent le centre. La vitesse
et la position verticales proviennent du solveur Rapier. Les impacts
obliques, les porte-à-faux et les jonctions continuent à être résolus
par les colliders.

`dgNarrowPhaseCollision.cpp` aligne une tangente sur le glissement.
`dgContact.cpp` choisit le frottement dynamique au-delà de 0,3 unité/s
dans chaque direction tangentielle. Pour les paires par défaut du
chargeur, `PhysMatCache` conserve la souplesse 0,05, l'élasticité 0,4,
le frottement statique 1 et le frottement cinétique 0,5. L'adaptation
Rapier abaisse temporairement le coefficient de la canette à √0,5 lorsque
tous ses points pénétrants porteurs d'une impulsion normale glissent.
Les coefficients sont multipliés par Rapier. La valeur 0,9 des canettes
reste enregistrée et est rétablie après le pas. La présence possible de
la bille ou d'un autre corps mobile conserve le réglage calibré.
Le régime de frottement reste une approximation au niveau du collider.

Les nouvelles compositions du Level 3 identifient les dix canettes par
la balise `arduino-newton-can-support`. Le chargement rétablit l'ordre
de construction du plateau indiqué par `BallZScreen`, puis les anneaux
et portes Web dans un ordre stable. La balise se conserve dans le
Studio. Les créations antérieures sans cette balise restent lisibles
avec leurs réglages enregistrés.

| Chute isolée | Erreur RMS de position avant | Après | Erreur finale avant | Après |
| --- | ---: | ---: | ---: | ---: |
| Centre du bloc | 0,357 | 0,020 | 0,759 | 0,002 |
| Proche du bord | 0,896 | 0,071 | 1,522 | 0,028 |
| Jonction | 0,094 | 0,094 | 0,035 | 0,033 |
| Engagée dans la jonction | 0,067 | 0,063 | 0,061 | 0,025 |

Sur trois chutes de 60 secondes dans chacun des quatre ordres du banc,
l'erreur RMS des dix hauteurs classées passe de 0,361 à 0,290 unité,
soit environ 20 % de réduction. Cinq à huit canettes dorment selon les
essais et une à trois sortent du plateau. Le relevé Newton donne huit
ou neuf canettes endormies et une ou deux sorties. Certains essais
individuels, dont le tir haut dans l'ordre de construction Newton,
gardent une erreur de hauteur plus élevée.

Le [rejeu du tour avec canettes](../scripts/fixtures/arduino-level3-coke-lap.json)
atteint les portes aux pas 401, 1005 et 1501 contre 401, 992 et 1526
pour Newton. L'erreur de position RMS sur les échantillons passe
d'environ 0,838 à 0,783 unité. Les tests conservent les mêmes bornes
pour les chocs brefs et les six essais à grande vitesse.
Le temps de contact bille-canette du tour enregistré reste un écart
important. Newton en relève 209, Rapier 39 avant ce correctif
et 3 après. Les trajectoires individuelles, les forces lors du choc
simultané et les instants d'endormissement continuent à différer.

| Départ après N pas | Passages Rapier du document d'origine et inversé |
| ---: | --- |
| 0 | 392, 993, 1501 |
| 4 | 392, 984, 1489 |
| 20 | 397, 982, 1475 |

Le navigateur reprend le témoin de chute centrée après les trois essais
d'effondrement, dans le jeu et après la réouverture à froid du Studio.

### Reprise des contacts bille-canettes après la PR #247

Le saut direct de 0,9 à 0,5 dès qu'un appui glissait réduisait les
contacts bille-canette de 39 à 3 pas sur les 1 626 commandes enregistrées.
Le [calcul Rapier](../src/physics/rapier-can-contacts.ts) garde le seuil
Newton de 0,3 unité/s et les protections de la bille et des appuis.
Il retient l'impulsion positive du pas précédent jusqu'à deux tolérances
de contact (2/1024 unité source). Un point adhérent maintient la friction
statique. Sinon la moyenne du glissement pondérée par l'impulsion pilote
une rampe linéaire jusqu'à 0,5 à 1,8 unité/s. Chaque cylindre éveillé
contribue aux deux participants de son contact. Cette rampe et cette
fenêtre sont des ajustements Web. Les coefficients sont restaurés à la
fin du pas, sans modifier la restitution ni la commande enregistrée.

Le relevé utilise maintenant le numéro de canette moins un, indépendamment
de l'ordre lexical du document où 10 précédait 2. Newton compte 209 pas
avec au moins un joint bille-canette. Rapier en retrouve **123**, dont
36 avec la même canette au même pas. La bille touche surtout la n° 8.
Les passages arrivent à 401, 1013 et 1492 contre 401, 992 et 1526.
Sur les échantillons espacés du tour, l'erreur RMS de position remonte
de 0,783 à 0,834 unité. Sur la trace complète elle vaut 0,751, avec un
pic de 1,695. Les départs à 0, 4 et 20 pas franchissent les trois portes
à 390/976/1476, 431/1009/1510 et 422/999/1499, identiques après inversion
du document et 60 pas de simulation avant rechargement. Les chutes centrée et au bord restent à 0,020 et 0,071.

Un premier essai Chromium à froid a fini au pas 1767. À commandes égales,
charger quatre boîtes avant le plateau suffisait à perdre la dernière
porte dans le banc Node. Rapier réutilisait les emplacements libérés.
Un chargement complet de ce profil marqué recrée maintenant le monde
physique vide et remet son accumulateur à zéro. Un redémarrage de la
course seule garde la pile en place. Les huit historiques testés donnent
le même tour immédiat. Le navigateur exige désormais les mêmes trois
passages dans le jeu et après modification de la caméra dans le Studio.

Dans `ArduinoGUI/ArduinoGUI/ScreenSys/BallZScreen.cs:45–133`, le terrain
précède les anneaux, le contrôle de tour, la piste de décollage, la bille
et les canettes. `GraphysX/RingSys.cpp:60` parcourt ringPosList et
`GraphysX/LapChecker.cpp:14–38` construit l’arrivée avant le mi-tour.
Rapier place les capteurs Web à ces étapes. Il enregistre le plancher
continu avant les cellules pour stabiliser les appuis, une adaptation
par rapport au C# qui ajoute le plancher après BuildASCIIScene.

Sur les douze chutes de 60 secondes, l'écart RMS des hauteurs triées
descend encore de 0,290 à **0,241** unité. Le classement ne garantit
pas la pose de chaque canette. Entre une et cinq quittent le plateau,
contre une ou deux dans Newton. Le nombre de corps endormis et les
contacts simultanés restent différents. Le contrôle du tour et celui
des chutes sont indépendants dans
[les tests de composition](../test/native-gameplay-composition.test.mjs).

### Contacts simultanés et durée en course des canettes

Le [banc Newton](../scripts/probe-suzanne-newton.cs) expose désormais
`--arduino-coupled-witness <StockRoom>`,
`--arduino-drive-cans-detail <Level3_base.ASCII>` et
`--arduino-drive-cans-delay <Level3_base.ASCII> <pas>`. Il mesure chaque
pas à 60 Hz avec la DLL 3.14 conservée. Le
[relevé](../scripts/fixtures/arduino-coupled-contacts.json) garde les
six essais, les épisodes du tour, les états de départ et les positions à
chaque pas de quatre extraits. Le test facultatif
`GRAPHYSX_NEWTON_LAP_PROBE` reproduit ces données.

Dans `newton/Newton.cpp` et `physics/dgWorldDynamicsSimpleSolver.cpp`,
`NewtonMaterialGetContactMaxNormalImpact` relève le maximum d'impulsion
sur les quatre évaluations du solveur RK4. La dernière force de
contrainte peut être nulle lors d'un impact. Parmi les 209 pas de
joint bille-canette actif, 166 portent un impact normal détectable et
162 portent aussi un joint de la même canette avec un support fixe.
Le banc Rapier relève les contacts à une distance de 0,01 au plus, une
impulsion normale non nulle et un contact solveur avec un corps fixe.
Ces mesures d'impulsion restent propres à leur solveur.

Dans `dgContact.cpp`, une paire de groupes différents garde le
frottement statique 0,9, le cinétique 0,5, la souplesse 0,1 et le
seuil de 0,3 unité/s. La paire défaut/défaut de `PhysMatCache`
a le statique 1. Les groupes bille, sol et plateformes diffèrent
de celui des canettes. En Rapier, bille et surfaces portent toutes
deux √0,5. Un coefficient √0,5 sur la canette reproduit ainsi
le cinétique 0,5 sur ses deux partenaires. Jusqu'ici, le régime
pondéré de la PR #248 protégeait les canettes en contact avec la bille.

Le correctif étend cette rampe aux contacts établis bille-canette-support
dont chaque point chargé glisse. Il exige une seule sphère mobile
à proximité, les coefficients archivés, une surface fixe horizontale
porteuse et deux contacts dont l'impulsion du pas précédent est positive.
Un point adhérent, un autre corps mobile en contact, une canette voisine
déjà au contact ou un matériau édité conserve la calibration. La rampe
atteint le coefficient cinétique des deux paires à 1,8 unité/s.
Le réglage de la bille et du support reste celui de la scène, et le
coefficient de la canette est restauré à la fin de chaque pas.
Une application directe du statique 0,9 sur le support seul a été
essayée après la PR #248 mais le tour a raté ses portes. La transition
par collider reste une adaptation de la loi tangentielle de Newton.

| Rejeu de 1 626 commandes | Newton | Rapier #247 | Rapier #248 | Rapier actuel |
| --- | ---: | ---: | ---: | ---: |
| Pas bille-canette | 209 | 3 | 123 | 127 |
| Impact et support fixe | 162 | 3 | 120 | 124 |
| Même canette 8 au même pas | — | 0 | 36 | 40 |
| Passages | 401, 992, 1526 | 401, 1005, 1501 | 401, 1013, 1492 | 401, 1013, 1502 |
| RMS position aux échantillons | — | 0,783 | 0,834 | 0,834 |
| Pic d'erreur aux échantillons | — | 2,213 | 1,695 | 2,162 |

La canette 8 couchée sur le sol est poussée aux pas 1155–1225 et
1441–1498 dans Newton. Son emplacement dans le rejeu de la PR #247
était éloigné de plus de sept unités au début du premier épisode.
Pour isoler la durée du contact de la divergence de l'effondrement,
quatre extraits démarrent aux poses et vitesses Newton et sont
chargés dans un solveur Rapier vierge. Le cache des contraintes
Newton n'est pas transférable.

| Pas du tour, canette | Contact Newton | Rapier | Impact avec support Newton / Rapier | RMS bille / canette |
| --- | ---: | ---: | ---: | ---: |
| 916–960, 5 | 26 | 20 | 15 / 13 | 0,015 / 0,128 |
| 1145–1235, 8 | 71 | 77 | 66 / 72 | 0,112 / 0,110 |
| 1431–1510, 8 | 62 | 58 | 58 / 49 | 0,108 / 0,193 |
| 1522–1570, 8 | 28 | 27 | 19 / 26 | 0,034 / 0,036 |

L'écart moyen de durée est de 4,25 pas (71 ms), celui des contacts
avec support de 5,25 pas et celui des contacts avec impact et support
de 6 pas. Sur le troisième extrait, Rapier perd le support fixe pendant
six des pas où la bille touche la canette. Les six témoins retrouvent
le premier contact à un pas près, avec les durées suivantes.

| Essai | Newton | Rapier #248 | Rapier actuel |
| --- | ---: | ---: | ---: |
| Choc sur la jonction | 5 | 3 | 3 |
| Choc au centre du bloc | 4 | 3 | 3 |
| Poussée lente, canette debout | 62 | 45 | 41 |
| Poussée latérale, canette couchée | 43 | 106 | 134 |
| Poussée par l'extrémité | 163 | 140 | 132 |
| Choc rasant, canette couchée | 49 | 143 | 133 |

Le tour complet en conduite avec feedback, jusqu'à la dernière porte,
comptait 36 pas de contact, dont 32 avec impact et support, dans
la PR #248. Il en retrouve 148 et 146, face aux 181 et 143 du
relevé Newton arrêté à sa dernière porte. Le gain de durée
s'accompagne d'une trajectoire de pile différente. Sur le rejeu
enregistré, une série de 125 pas entre 1066 et 1190 diffère toujours
des épisodes originaux. Les positions et impulsions des deux chocs
brefs, la rotation sur la jonction et certaines poussées lentes gardent
des écarts. La chute d'une minute conserve le RMS agrégé des hauteurs
de 0,241 sur douze essais. Les seuils précédents de chocs, rotation,
temps de passage et trajectoire sont vérifiés.

| Retard de départ (pas) | Passages Newton | Contacts Newton | Passages Rapier | Contacts Rapier |
| ---: | --- | ---: | --- | ---: |
| 0 | 401, 992, 1526 | 209 | 391, 978, 1500 | 148 |
| 4 | 396, 1031 | 2939 | 421, 1000, 1515 | 197 |
| 20 | aucun | 4304 | 415, 990, 1491 | 178 |

Le témoin retardé fait évoluer la pile puis replace la bille au départ.
Il utilise un budget de 4400 pas et jusqu'à 100 pas supplémentaires
après l'arrivée Newton. La course Rapier s'arrête à l'arrivée. Ses trois
départs aboutissent, avec les mêmes passages et épisodes après inversion
du document et 60 pas de simulation avant rechargement. Le navigateur
mesure désormais les contacts et compare les épisodes dans le jeu
puis après sauvegarde et réouverture à froid du Studio.



### Orientation des canettes pendant les chocs rapides

Le banc `--arduino-can-spin` conserve désormais la base de rotation
Newton, en plus de sa vitesse angulaire. Dans `dgBody.cpp:298–316`,
Newton réduit la vitesse angulaire par facteurs de 0,9 avant
d'intégrer l'orientation. Rapier limitait déjà cette vitesse, mais
avait intégré la pose avec une rotation plus importante.

Pour les canettes Level 3 marquées par les contacts source, le pas
physique conserve la pose initiale. Lorsqu'une réduction est nécessaire,
il applique au cylindre la rotation limitée autour de l'axe monde.
Les petites rotations et les autres scènes suivent leur solveur
actuel. Le rendu et le collider utilisent la même pose corrigée.

| Mesure RMS face à Newton | PR #249 | Après |
| --- | ---: | ---: |
| Rotation libre à 90 rad/s, six pas | 43,88° | 0,073° |
| Orientation, moyenne des six chocs rapides | 52,94° | 37,04° |
| Position, moyenne des six chocs rapides | 0,643 | 0,436 |

Le déplacement lors de la poussée lente reste à 0,067 unité RMS et
celui par l'extrémité à 0,152. Les poussées latérale et rasante de la
canette couchée gardent respectivement 0,507 et 1,779 unité d'écart.
Le statique 0,9 appliqué aux deux paires bille-canette et canette-sol
a été essayé sur les contacts adhérents. Il n'améliore pas ces témoins
et réduit fortement la durée de contact sur la course. Le réglage de
la PR #249 est conservé.

Les chocs rapides sont des témoins contrôlés. Le tir extrême à
35 unités/s conserve un écart de vitesse angulaire plus élevé
(45,89 rad/s RMS contre 7,80 dans la PR #249), malgré une meilleure
pose. L'écart global des hauteurs des douze chutes passe de 0,241
à 0,247, sous le seuil existant. Le rejeu des 1 626 commandes conserve
les trois passages 401/1013/1502 et ses 127 pas de contact.
Le tour immédiat conserve 391/978/1500, 148 contacts et 146 avec
impact et support. Les deux départs retardés finissent aussi,
aux pas 421/1004/1508 et 415/991/1492.



## Les helpers d’ArduinoGUI retrouvés

Le dépôt historique du Datalake, à la révision `e113a1a0b016f7b52e90fca1dfba9f91d8a0e01d`,
contient les appels GfxNet et les méthodes C++ correspondantes. Le contrôleur
`BallZScreen.cs` de la copie de travail historique est identique à celui de l’archive
de revival. La compilation du relevé utilise les blobs Git de 2017. Le changement
préexistant de nom de police dans la copie de travail de `RingSys.cpp` est conservé.

- `RingSys` calcule 100 × anneaux pris ÷ inventaire initial. La bille de rayon 0,3
  ramasse un anneau au maximum par mise à jour si leurs centres sont à moins de
  0,6 unité. Les 20 positions et la hauteur des marqueurs `R` et `r` viennent
  des trois ASCII. Les jetons libre/pris et la texture Zorro viennent de StockRoom.
- `LapChecker` compare le centre de la bille aux limites strictes des deux boîtes et
  attend le demi-tour avant l’arrivée. `Clock` fournit des millisecondes entières.
  Le score est le pourcentage divisé par ce temps et multiplié par 100 000 000.
  Le tracé du dernier tour est repris à 100 mises à jour par échantillon.
- `CLCamera::AlignPos` vise la bille, avec un rayon égal à la demi-diagonale plus 4
  et une inclinaison qui part de 15° et varie avec la distance au centre. Dans la DLL
  TV3D de l’archive, le pitch brut de −17,205 donnait y = −18,093 au voisinage du centre.
  Le port applique la conversion degrés–radians et un lissage court.
- Sous y = −5, `CLAirplane` lance AirplaneLP sur les quatre nœuds de décollage.
  Le second appel `SetPathSpeed` impose 1,5 nœud/s. Le spline actif reprend une cible
  tous les 26 appels sans capture et le rayon est de 5 unités. La bille revient
  à `[5,2,5]` avec sa rotation, puis l’avion revient sur la piste. La chute Web
  est bornée à y = −7. Le chrono, les anneaux et l’état du tour continuent.
- La piste, les dix cylindres Coke et les dix humains du Level 2 sont des objets
  du document. Les 50 images RGBA de `StockRoom/Flames/256x256/50 frames` sont
  regroupées sans rééchantillonnage et lues à 15 i/s. La visée utilise le modèle
  BallFire avec FireArrow800.

### Déplacements des dix personnages du Level 2

- `BallZScreen.cs` crée dix sphères de rayon 0,3 et de masse 0,2. `SceneEditor.cpp`
  tire leurs deux coordonnées horizontales à au moins deux unités des bords du carré
  et les place à 2,5 unités de hauteur. Une nouvelle partie refait le tirage.
- `Human.cpp` démarre avec deux composantes uniformes entre −1 et 1, puis
  normalise le cap dans le plan horizontal. À chaque 21ᵉ appel, le cap pivote
  d’un angle tiré entre −40° et +40°. Le réglage degrés de TV3D et le sens de
  rotation ont été confirmés avec la DLL archivée.
- La poussée horizontale vaut 0,2 unité de force, quelle que soit la vitesse
  du personnage. Newton 3.14 donne un amortissement linéaire et angulaire
  de 0,1045 à la création du corps. Le test du port compare le déplacement
  et la vitesse horizontaux avant contact au relevé Newton.
- Le port répartit les 21 mises à jour sur l’horloge de simulation à 60 Hz.
  Le jeu d’origine comptait les appels de la boucle de rendu, dont la cadence
  dépendait de la machine. Rapier assure le roulement, les contacts et la
  gravité du plateau Web. Le Studio enregistre les positions et une graine
  par personnage pour reproduire sa suite de changements de cap.

### Fumée, ramassage et records

- `Human.cpp` et `ParticleEffect.cpp` posent un émetteur blanc à quatre rayons
  au-dessus de chaque sphère enflammée. Les nouvelles bouffées suivent la
  position du personnage et les particules déjà émises continuent dans l’espace
  de la scène. La source fixe une taille de 0,5 unité, une durée de vie de 1 s
  et une réserve de 64 particules par humain du Level 2.
- `RingSys.cpp` déplace et réinitialise son unique émetteur rouge sur l’anneau
  ramassé. Les trois profils reproduisent ce départ uniquement quand la bille
  prend un anneau. L’appel C# donne des billboards de 1 unité, 16 particules au
  maximum et une durée de vie de 2 s. Un nouveau ramassage remplace le jet précédent.
- Les deux émetteurs utilisent les pixels RGBA de `StockRoom/particle.dds` et un
  intervalle de génération de 100 ms. Un essai de sauvegarde et de simulation des
  émetteurs dans la DLL TV3D archivée confirme l’alpha et la gravité verticale
  par défaut de −0,5 unité/s². Le port utilise un pas de 120 Hz, un aléa
  déterministe et une décroissance linéaire de l’alpha. Le moteur TV3D mesuré
  décale certaines naissances avec sa cadence de mise à jour.
- Le C# compare le score du tour au meilleur du niveau et réécrit `levelList.xml`
  en quittant. Le Web enregistre le maximum en simple précision dès le tour
  valide, par niveau, dans IndexedDB. Deux onglets comparent leur score dans une
  transaction. Le record est visible avant le départ et à la reprise dans le
  Studio. La capture du sélecteur affiche les chiffres de l’archive.
  Le record personnel appartient à ce navigateur et les sauvegardes de
  scènes restent portables.
- Relancer un profil ArduinoGUI recrée ses anneaux et ses tours. Les chiffres
  du compte à rebours du défi Web sont retirés de ces sessions libres, ce qui
  permet de relancer le niveau après un tour.

Le relevé publie les empreintes des sources C++, C# et DLL, les paramètres des
effets et les mesures de déplacement. [Relevé des jeux d’origine](../public/assets/ports/native-gameplay-v5.json).

### Matériaux des trois plateaux

- `BallZScreen.cs` transmet six répétitions à `addFloor`, que `Mesh.cpp` utilise
  sur les deux axes. Les sols des trois profils ArduinoGUI retrouvent ce
  réglage et les textures exactes du XML. Les sols Alien des Levels 1 et 3
  gardent leurs cartes de normales. Le damier du Level 2 reprend le coefficient
  diffus 0,15 de `MaterialCache.cpp` comme teinte dans le rendu Web.
- Les murs `T` du Level 1 gardent les flèches `twoway.jpg`. Les murs `Z`
  du Level 2 retrouvent `Wood03_normal.bmp`, copiée à l’octet près. Dans le
  Level 3, les blocs `M` et `r` continuent dans la branche `T` du switch C++.
  Les flèches couvrent maintenant les blocs plutôt que les seules plaques
  du dessus. Le fichier exact `Metal03_normal.bmp` reste absent des copies
  de travail, des objets Git et des 153 conteneurs ZIP, RAR, 7z et CAB
  inspectés. Sur les 178 blocs `$`, `M` et `r`, **Relief des blocs**
  permet d’essayer les cartes A, B et C du StockRoom. Le choix est enregistré
  dans le matériau du Studio. [Empreintes des trois BMP](../public/assets/ports/arduino-native/metal03-variants-v1.json)
- Les deux tours d’arrivée sont rouges et les deux tours de demi-tour bleues.
  Les humains en flammes reprennent le même bleu que les tours H/h. Les
  volumes de passage restent invisibles. Les trois plateaux et leurs cartes
  se rouvrent dans le Studio, où les matériaux restent éditables.
- Un éclairage directionnel rend les flèches du Level 3 lisibles sous le ciel
  de nuit, comme sur la capture d’origine. Le Web conserve sa réponse PBR.
  [Relevé des matériaux et empreintes](../public/assets/ports/arduino-native/materials-v1.json).

### Éclairage TV3D du Level 3

Un cube témoin rendu en Direct3D9 par la DLL TV3D 6.5 a repris le diffuse
`twoway.jpg`, le matériau par défaut, le mode Phong et le shader de relief
de `Mesh.cpp`. `LoadBumpTexture` renvoie 0 pour le nom exact et charge la
variante C. Avec le résultat du chargement manquant aux deux couches et
les lampes aux positions du C#, le dessus du cube reste presque noir
(rouge moyen 3/255 au centre). La capture d’époque montre des dessus
éclairés. Les trois variantes restent disponibles comme choix de relief.

Avec la variante C et une intensité de contrôle qui évite la saturation,
le rouge passe de 31,9 à 13,3 puis 4,1 aux distances 4, 32 et 39.
À 41, il retrouve le niveau sans lampe de 3. Changer la triplette
d’atténuation entre constante, linéaire et quadratique produit les mêmes
lectures dans ce shader. Les deux lampes ponctuelles Web utilisent maintenant
la décroissance par portée de Three, à 40 unités source. La courbe lisse
de Three et le réglage d’exposition à 20 unités sont des adaptations.
Le Studio conserve la portée et le paramètre de décroissance.

### Conduite PC et panneau Arduino

- `BallZScreen.cs` transmet le clic maintenu à `Zk::setThrottle`. `SceneEditor.cpp`
  projette la souris sur le sol à Y = 0. Le contrôleur C++ augmente ou réduit
  le couple de 0,05 par mise à jour et le borne entre 0 et 0,5.
- Les trois profils composent une bille pilotée par couple. Le clic maintenu
  et le relâchement parcourent chacun la rampe en dix mises à jour de référence
  à 60 Hz, soit environ 167 ms. Le couple suit le carré de l’échelle du plateau.
  Les contacts, l’inertie et le saut au sol utilisent Rapier. Le clavier, la
  manette et les boutons tactiles sont des commandes Web. La pause et la perte
  de focus coupent l’accélération. En caméra libre (`C`), le clic fait pivoter
  la vue. Le Studio conserve la configuration de conduite dans le document,
  avec une reprise au neutre.
- La fenêtre série `ArduinoGUI.cs` envoie les ordres du robot PhysXRobot.
  La bille utilise un autre chemin, de `FormTv` à `ZombieKiller`. Le lien
  du jeu ouvre la simulation PhysX Robot déjà présente au laboratoire.
  [Relevé des commandes et des chemins natifs](../public/assets/ports/arduino-native/controls-v1.json).

## Pistes de 2011

[Lancer Level 0](https://graphysx.specialblend.ca/?app=native-games&profile=ballz-2011-level0)
dans Petits jeux. **Maintenir ↑** dirige la bille vers la gauche de l’écran
jusqu’à la station. La partie continue. Sources permet de revenir à la sélection.
La Cup conserve ses classements, ses portes et ses conditions de fin Web.

### Quel code démarre

Le [relevé v6](../public/assets/ports/native-gameplay-v6.json) donne les chemins,
tailles et SHA-256 de 27 objets Git de `f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25`.
Les références ci-dessous sont relatives à `Yanik C++ BCKUP/BallZ 2011/`.
Les deux fichiers déjà capturés dans v5, `Scene.cpp` et `CLBallZ.cpp`, concordent
après conversion LF vers CRLF. Les URL précédentes restent disponibles.

- `Template.vcproj:208–310` compile `Main.cpp`. Depuis WinMain, l’initialisation
  passe par `Simulation.cpp:21–45` et `Area.cpp:22–39`. L’unique appel actif à
  Load3DScene utilise MODULE_LOADING_SCENE. L’appel BALLZ_SCENE est commenté.
  Selon `TV3D.h:6–10` et `Area.cpp:66–104`, 777 tombe dans CLDefaultScene,
  dont Render est vide. Seul 999 construit CLBallZScene. Ses méthodes sont
  définies dans **3DScenes.h**, que le relevé de 3DScenes.cpp ne couvrait pas.
- Contrôle statique de `Release/Template.exe` et `Release/Area.obj` du
  27 novembre 2011. L’instruction à l’offset fichier 0x212c empile 777,
  comme dans l’objet à 0xf089. L’appel à 0x2134 vise 0x22b0. Les constantes
  du sélecteur à 0x2326, 0x232f et 0x233c sont 666, 888 et 999.
  Le binaire contient les chemins Level0 et FinishStation. Aucun lancement
  natif en 999 n’a été observé. Le pointeur physique local dans InitScene et
  celui de CLShell sont utilisés sans initialisation visible.

### Score, arrivée et affichage

`3DScenes.h:96–228` rend la bille, la piste et la station, la boîte, les
anneaux, les axes et Elevator. UpdateScene appelle seulement ManageInput.
MeshClickedAction est vide. `Anneau.cpp:4–68` attribue un point à chaque
anneau jaune d’échelle 0,25. Aucune lecture de GetPtsValue ou GetRingPos,
aucun ramassage, test d’arrivée, tour, record ou délai de fin dans cet hôte.
SetRingPos déplace les maillages aux 100 poses `[10i, -397, 10i]`, i de 0 à 99.
Le corps initial créé en hauteur ne prouve aucun contact à ces poses. Le Web
garde les maillages décoratifs et la station solide, avec fin manuelle.

`Global.cpp` active les deux indicateurs de `Area.cpp:160–190`.
`X = White, Y = Green, Z = Red` accompagne les axes du monde et de Ctrl
(longueurs 10 000 et 100 dans `Scene.cpp:109–121`). `Time of Day: 0` vient
de `Clock.cpp:11–58`, temps initial nul, échelle 2 000, sans appel à update.
Le texte Torque est commenté. Le vecteur cyan de longueur 20 reste visible.
Les diagnostics moteur FPS et physique de TV3D restent hors du HUD Web.

### Caméra, repère et contacts

- `3DScenes.h:146–151,220–227` place la caméra en `[0,100,-150]` vers
  `[0,5,0]`, champ 45°, plans 0,1 et 1 000. Après la simulation, ManageCamCtrl
  copie seulement la position de la coque dans CameraAim. ChaseCamera reçoit
  `[0,25,-50]`, `[0,0,0]`, 100, true, −1. Three.js inverse Z pour les modèles
  et les poses. Le bouton Caméra de départ montre la pose initiale. En jeu le
  décalage vaut `[0,25,50]`, sans délai. Le lissage TV3D reste à mesurer.
  Le plan lointain Web passe à 2 000 pour les anneaux.
- `3DScenes.h:174–175,196–201` charge Level0 (100 sommets, 92 triangles)
  et FinishStation (64, 28) à l’origine, échelle 0,5. Le port compense le
  recentrage de chaque TVM. Les normales nulles sont recalculées sur les
  faces. `3DObject.cpp` applique StdMat (diffus 0,8, spéculaire 0,2, puissance 20).
  La piste seule reçoit Terrain. Le retour distinct de CreateStaticMeshBody
  reste inutilisé. Rapier applique aux deux surfaces le couple Balle/Terrain
  (frottement et rebond 0,01). La souplesse Newton de 1 reste à mesurer.
  `Area.cpp:125–156` demande la gravité −25 et Simulate avec le temps écoulé
  multiplié par 0,0025. Le Web conserve son pas de simulation.
- `CLBallZ.cpp:4–24` et `CLBallZ.h:43–75` placent la sphère en `[0,50,0]`,
  rayon 1, 24 × 24, masse 1 250, amortissements 0,00001 et alpha 0,4.
  BallFire à 0,1 réutilise le modèle Web arrondi au millième. Le témoin
  RefBox en `[10,10,10]`, l’éclairage et les matières sont adaptés.
  `Elevator.cpp` donne une sphère de rayon 5 et quatre points à Y = 20,
  X et Z de 0 à 100. Le Web interprète la vitesse 20 sur une spline fermée.
- `Input.cpp:280–310` et CLBallZ::ManageInput associent b1 au couple
  `[0,0,-50000]` (10 × 5 000). Le manche oriente Ctrl. Au relâchement,
  une norme tronquée supérieure à 3 divise la vitesse angulaire par deux.
  b0 applique la force locale `[-10,0,0]` malgré le commentaire Jump.
  Les commandes Web permettent de diriger le couple, avec freinage du moteur
  actuel et sans saut vertical. La réponse manette reste à comparer sur banc.

### Trois géométries, un seul branchement retrouvé

| Fiche | Identité des octets | Accès et portée |
| --- | --- | --- |
| 32 | BallZ/Map1.TVM = Release/Media/Map1.TVM | Map 1 de la Cup, porte de mi-parcours et arrivée Web. |
| 33 | Level0.TVM = SlideLarge.TVM | Essai 999 dans Petits jeux. Great Slide chronométré à deux portes dans la Cup. |
| 34 | Level1.TVM = SlideLong1.TVM | Level1 2011 à échelle 1:1, deux portes et arrivée Web. |

Les deux alias Slide proviennent de `Archive/bckup/BallZ2015.bckup/Media/`.
Recherche insensible à la casse de ces noms et de FinishStation.tvm dans les
CPP, H, CS et XML de GraphysX (`f4cf357`), du dépôt Datalake (`e113a1a`),
de `dump/BallZ2015` et de `Tech/StockRoom`. Seules les lignes 174–175
ci-dessus chargent ces fichiers. Dans l’historique C++ et C# des deux dépôts,
`fab17ee` et `1c0d55e` renvoient au même en-tête. Aucun chargeur retrouvé
pour Map1 ou Level1 ne permet de leur attribuer le suivi ou les règles de 999.

Le parcours `ballz-2011` vérifie les deux colliders, la descente au clavier
jusqu’à la station, le suivi, la reprise, les commandes étroites et la copie
Studio modifiée à 53° puis rejouée après fermeture du navigateur.

## Comportements encore à vérifier ou à porter

- Les variantes du commentaire TODO qui dévient de la maquette retrouvée, dont
  cinq tours et deux minutes, restent des pistes. Le C++ retrouvait sa règle
  des deux anneaux en lançant la partie.
- Le décalage de hauteur, l’équation d’éclairage TV3D et la parité des
  contacts et de l’inertie Newton en conduite restent à qualifier.
- Les projectiles et les autres interactions spécifiques des anciens hosts restent
  un lot distinct : ce lot qualifie leurs règles, leurs compteurs et leurs caméras.
- Retrouver l’hôte de World1, Map1 et Level1. Pour Level0, établir le lancement
  de la scène 999, la réponse des commandes et le suivi sur TV3D.
- ZombieKiller conserve sa chasse web reconstruite. Les squelettes d’IA natifs ne
  deviennent pas une IA achevée à la faveur de ce lot.

Le solveur physique, les commandes sûres, la pause et le HTML responsive sont actuels.
Le compteur 3D du défi moderne de trois tours reste masqué et éditable dans les profils
C# continus ; leur HUD source affiche les tours réels sans plafond.
Les collisions reposent sur les volumes v2 ; les zones C++ reproduisent l’AABB mondiale
des boîtes tournées de LapChecker, pas une ligne orientée inventée.

## Jouer, modifier et retrouver sa scène

Quatre maquettes CEGUI ont été retrouvées dans `Debug/GUI/layouts` de la copie
BallZ2015. **Set Race** nomme exactement le ramassage intégral, dix tours
chronométrés avec anneaux et le score libre de cinq minutes. Son callback Start
lançait le jeu avec la règle du C++. Le sélecteur Suzanne offre désormais ces
trois variantes Web avec les volumes originaux. Le ramassage compte tous les
anneaux du plateau. Dix tours utilisent le passage demi-tour puis arrivée. Le
chrono libre affiche le score à 300 secondes. Les règles se sauvegardent dans
le Studio. [Maquettes et empreintes](../src/content/scene3d-layout-sources.json)

1. Choisir une source, puis **Jouer la source**. La vue d’ensemble facilite la visite ;
   la caméra native prend la main pendant le jeu. **C** bascule en caméra libre.
2. **Sources** revient au sélecteur sans recréer le document. **Studio** conserve
   objets masqués, modifications et poses physiques courantes.
3. Dans le Studio complet, **Jeu · règles et caméra** modifie la fin de partie, la
   cible d’anneaux ou de tours et la caméra. Un objet formula-field expose aussi ses
   coefficients. Le Studio simple garde son bouton **Tester**, y compris sans bille.
4. Enregistrer sous un nom, puis retrouver la scène dans **Mes créations**. La scène
   enregistrée conserve son HUD et sa caméra quand on la teste après réouverture.

Une modification d’objet empêche le sélecteur de l’écraser silencieusement.
Un chargement retardé ne remplace ni un monde étranger portant le même identifiant,
ni un transfert au Studio. Un échec de chargement garde un bouton de réessai.
Le choix d’une source ne réécrit pas la bibliothèque personnelle de niveaux.

Le panneau des scènes serveur cède son interface et sa session aux petits jeux,
y compris quand il était déjà chargé sur l’accueil avant le passage par Jeux.
Il redevient disponible au transfert vers le Studio. La réception couvre un serveur
prêt avant ou après l’ouverture, sur ordinateur et mobile, avec un vrai clic Studio
et une sauvegarde personnelle ; le serveur de ces tests utilise un dossier jetable.
L’arrivée utilise le cadrage du Studio pour garder le plateau dégagé de ses panneaux.
Cette vue d’édition ne modifie pas la caméra source enregistrée dans les règles.
Le brouillard du port est reculé dans ces profils pour laisser les plateaux visibles
aux distances de la vue d’ensemble et de l’éditeur en portrait. Il s’agit d’une
adaptation du rendu actuel, distincte des poses et champs de vision retrouvés.

## Contrat enregistré et compatibilité

`rules.completion` vaut `goals` (défaut historique), `collectibles` (seuil indépendant
des tours) ou `manual` (session continue). `rules.scoring` déclare la formule de score,
son unité explicite et son échelle. `rules.presentation` contient `sourceId`, les champs
HUD et une caméra `fixed`, `follow` ou `free`, sa position, cible facultative, FOV et
lissage facultatifs. Le countdown facultatif enregistre délai, intervalle et groupe audio
avec ses interactions ready/go. Les profils natifs de ce lot n’inventent pas de suivi actif.

Les champs sont validés par le même validateur que le stockage et le runtime. Ils
restent facultatifs ; les défis existants conservent leurs conditions de fin et la
forme de leurs états. La configuration se sauvegarde ; le chronomètre et le meilleur
score de la session sont des états de jeu transitoires.
`rules.presentation.lastLapTrace` accepte un booléen. L’activation utilise un sujet
unique et un déclencheur d’arrivée. Le détail du tour tracé est exposé dans
`rules.status().lastLapTrace` pendant la session.

`formula.layout: "native-grid"` restaure le domaine et les hauteurs natives. La limite
de sécurité masque les valeurs non finies ou au-delà de±10000. Le mode board conserve
la reprise web précédente (espacement0,13, décalage X, hauteur bornée sur le plateau).
Ces choix de plateau ne sont plus décrits comme la géométrie originale.
Les contrôles de coefficients préservent la configuration complète : le bloc public
`patch.formula` remplace sa configuration, ce n’est pas un patch de sous-champs implicite.

## Sources, conservation et contrôles

[Le relevé v3](../public/assets/ports/native-gameplay-v3.json) publie les
33 sources du relevé précédent et 26 sources du dépôt historique, la caméra Unity,
les médias et les recherches restantes. Les URLs v1 et v2 servent leurs relevés
d’origine. Les fixtures de code conservent leurs octets. Les mesures TV3D utilisent
une copie de la DLL dans un dossier de travail et un programme de test dédié.
L’archive et les anciens worktrees restent intacts. Ce lot n’autorise aucune suppression.

```powershell
node scripts/vendor-native-gameplay.mjs --check
node scripts/vendor-ballz-2011.mjs --archive=C:/Users/Yanik/codes/GraphysX --check
node scripts/verify.mjs --wait --checks=ballz-2011,archive-cup,great-slide,map1,level1-2011
node scripts/vendor-native-gameplay.mjs --check --audit-source
python scripts/vendor-arduino-native.py "E:/Media/Datalake/Tech/Repos/GraphysX" --check
node scripts/vendor-suzanne-airplane.mjs --check --audit-source
node --test test/native-gameplay.test.mjs
node scripts/audit-revival-census.mjs
node scripts/verify.mjs --checks=native-gameplay,native-gameplay-lifecycle,native-gameplay-arduino-effects,native-gameplay-arduino-contacts --wait
npm run verify -- --wait
```

Le test Node vérifie notamment objectifs indépendants, tours continus, score/unité,
contrats invalides, HUD, grille native et cadence du tracé à la limite du tour.
Les parcours navigateur exercent vrais
contrôles clavier, caméra libre, passages dans les triggers Rapier, huit compositions,
édition Studio, sauvegarde puis nouveau processus navigateur, quatre tailles d’écran
et les clôtures de chargement. Les passages par téléportation de test sont des sondes
fonctionnelles de triggers ; ils ne certifient pas un tour entièrement piloté au clavier.
Les captures du tracé mesurent aussi les pixels jaunes à l’écran après un tour, dans
les deux profils et dans une scène rouverte depuis le Studio.
Le parcours ArduinoGUI contrôle la marche des personnages pendant une partie
et après réouverture dans le Studio. Il mesure aussi les pixels de fumée et du
jet rouge, puis vérifie les records après redémarrage, depuis deux onglets et
en cas d’accès au stockage refusé.

Les résultats réels et la révision publiée sont consignés dans la PR et les reçus de
livraison. Un script présent dans le dépôt ne constitue pas à lui seul une réussite.
La validation matérielle, le confort de pilotage et la fidélité pixel par pixel ne
sont pas impliqués par les réceptions automatisées.
