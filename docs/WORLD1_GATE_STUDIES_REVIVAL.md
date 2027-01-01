# World1 et les études de porte de Suzanne

## L’assemblage de World1

Les six fichiers de StockRoom sont des exports dans le même repère. Le
[manifeste d’assemblage](../src/content/world1-assembly.json) prouve la correspondance
triangle par triangle en comparant les trois positions Float32 de chaque face.

| Pièce | Triangles de Level3.TVM | Matériaux du maître |
| --- | ---: | --- |
| World1Core.TVM | 216 | Material.004 et Material.004.000, Slide3.png |
| World1Elevator1.TVM | 12 | Material.002, wood.jpg |
| World1Finish.TVM | 12 | Material.002, wood.jpg |
| World1LevelHole1.TVM | 144 | Material.002, wood.jpg |
| World1LevelHole2.TVM | 144 | Material.003, wood.jpg |

Ces cinq ensembles disjoints couvrent exactement les 528 triangles de Level3.TVM.
Les fichiers séparés contiennent chacun leur géométrie, avec des UV nuls. Les
nouveaux médias associent les faces aux UV et matériaux correspondants de
Level3.TVM. La scène assemble chaque pièce une seule fois, à sa pose source.
Les six anciens exports versionnés restent accessibles aux documents sauvegardés.

Chaque ouverture possède 32 sommets de contour et quatre coins extérieurs à son
niveau supérieur. Les centres TV3D sont environ (10,7214, −0,5499, 11,2463) et
(−0,6208, −4,9712, 11,4249). La distance sur X est de 11,3422 unités.
La bille traverse le premier trou, roule sur la deuxième plateforme vers son
ouverture, puis rejoint l’ascenseur. Les surfaces fixes utilisent les triangles
d’origine dans Rapier. L'ascenseur est un modèle à corps cinématique convexe.
Le jeu est accessible depuis Jeux → World1. Dans Archives → World1 · l’assemblage
retrouvé, les cinq pièces et l'ascenseur ouvrent directement dans le Studio,
avec édition et sauvegarde du trajet. **Départ TVM** cadre le centre du
plateau à sa pose source. **Quai** cadre le point d’arrivée calculé à partir
du bord du core. Ces deux vues changent uniquement la caméra. Le bouton
**Simuler** fait avancer le plateau et les corps en contact.

La scène C++ `Archive/bckup/3DScenes.cpp` (lignes 271–272) contient deux
instructions commentées pour les trous, toutes deux à l’origine, avec
`PHYSICSTATIC`. Cette copie charge d'autres objets et n'établit pas le lancement
de World1. Le quai du parcours Web reprend le sommet de bord mesuré du core
(0,59719, −6,44322, 33,86983). Le trajet, les temps d'arrêt de l'ascenseur,
les capteurs de descente et l'arrivée sont des choix du portage Web. Un hôte
exécutable et la commande native de ce parcours restent à retrouver.

**Archives → World1 · les cinq pièces TVM** ouvre une composition indépendante
du parcours. La sonde TV3D a chargé le maître et les cinq pièces. Chaque
maillage sort de `LoadTVM` avec position et rotation nulles et échelle unitaire.
Le décalage de l’ascenseur est dans ses huit sommets. Son centre est
(0,141013, −13,692473, 11,431465). Les huit fichiers World1Elevator1.TVM
comparés ont la même empreinte. Le Studio conserve la pose, avec une seule
réflexion de Z. **Départ TVM** cadre le plateau et **Vue d’ensemble** montre
les cinq pièces. Pour essayer le transport Web, ouvrir **Modifier World1**.

## Le déclenchement de BonedGate

Le constructeur retrouvé dans `E:/Media/Datalake/bckup/Code` explique le
comportement de Suzanne2. La copie de `Scene3D` sous `Codes` contient les
mêmes fichiers `GamePlayScreen.cpp` et `SceneBuilder.cpp`.

1. `GamePlayScreen.cpp` (328, 346–349) choisit Suzanne2.xml et son ASCII.
   Le projet compile `SceneBuilder.cpp`. `BuildXMLScene` (221–224) impose
   CUSTOM_MESH pour le type PHYSICCUSTOM. Il passe `Obj->Masse` et le nom
   de l’objet à `addDynamicMesh`. Le constructeur charge le fichier X.
2. `Obj3D.h` (25–26, 44) expose l’attribut `Masse` et l’initialise à zéro.
   Le XML écrit `masse="1"` pour l’avion et la porte. La [sonde .NET](../scripts/probe-suzanne-loader.cs)
   reproduit les champs du chargeur. `XmlSerializer` donne zéro pour les deux
   objets. Le contrôle avec `Masse="1"` en mémoire donne 1. Le fichier original
   reste intact.
3. `PhysGeom.cpp` (30–41, 116–118, 341–373) réserve les callbacks de
   gravité et de transformation aux masses non nulles. Une masse nulle
   passe les triangles au constructeur statique de Newton. La [sonde Newton](../scripts/probe-suzanne-gate-newton.cs)
   conserve la porte à (0, 5, 15) pendant 120 pas à 60 Hz. La variante de
   masse 1 tombe. Cet essai isolé utilise le sol C++ de 40 × 2 × 40 centré
   à (20, −1,05, 20). La porte dépasse le bord de ce sol vers X négatif.
   La sonde utilise la copie Newton 3.14 de `Tech/Repos/GraphysX` et son API
   par sommet pour le contrôle de masse 1.

Le profil [Suzanne2](https://graphysx.specialblend.ca/?app=native-games&profile=scene3d-suzanne2)
utilise désormais les deux maillages fixes par défaut. [Masse XML](https://graphysx.specialblend.ca/?app=native-games&profile=scene3d-suzanne2&gate=xml)
conserve l’essai de chute. La révision du chargeur et le déclenchement de
l’animation restent deux questions distinctes. Les fichiers retrouvés
établissent le comportement de la lecture XML. L’exécutable exact de cette
révision et un éventuel appel du clip restent à retrouver.

### Comparaison avec la révision plus récente

La copie `E:/Media/Datalake/Codes/BallZ2015` contient la chaîne complète de
sélection et de lecture des scènes.

- `Scene3D/GamePlayScreen.cpp` (336, 353–357) sélectionne Suzanne2.xml et son ASCII,
  désérialise le XML et appelle `BuildScene`.
- `GraphysX/Scene.cpp` (490–538) instancie un maillage dynamique dans le cas
  PHYSICCUSTOM. La variable acteur reçoit seulement nullptr dans ce constructeur.
- `GfxNet/GfxNet.cpp` (151–167) convertit directement le type et la géométrie en
  enums C++. Le XML V1_3 enregistre Type 5 et Geom 6. L'enum V1_5 conservé
  place NON_PRIMITIVE à 6 et CUSTOM_MESH à 7. La branche X de
  `MeshPrimitive.cpp` (83–91) est une lecture de maillage. La compatibilité
  exécutable de ces deux révisions demeure ouverte.
- `GraphysX/Actor.cpp` (50–84) contient LoadXFile, PlayAnimation(1) et
  SetAnimationLoop(true) pour l'essai acteur. La construction Gate de
  `ActorFactory.cpp` (9) est commentée et vise Suzanne1.DoorGate.x.

Le 1er janvier 2027, la sonde x86 `probe-archive-host.cs gate-mesh` a chargé
BonedGate.x avec `CTVMesh::LoadXFile` et les deux options à true. Le relevé
[TV3D](../scripts/fixtures/suzanne2-gate-mesh.csv) contient 296 sommets,
96 positions distinctes, les normales et les 188 triangles. Chaque coin
correspond au décodage X indépendant à moins de 0,00001 unité. Le centre
local du GateBlock est (−2,5, 0,2, −3,5). La sonde acteur confirme la même
translation au départ. Le plateau de Suzanne transmet X, Y et Z directement,
alors que la visite des documents StockRoom réfléchit Z. La nouvelle ressource
du jeu conserve les coordonnées du plateau. Les anciens fichiers restent
disponibles pour les scènes déjà enregistrées.

`PhysGeom.cpp` transmet les sommets de TV3D à Newton pour le corps convexe.
Le calcul de `matrix_setMass` donne 0,7 × masse × (a² + b²) / 12, où a et b
sont les deux dimensions XML perpendiculaires à l’axe. Avec la masse 1 et
l’échelle (1, 1, 1), chaque moment vaut 0,116667 en unités source et 0,672
sur le plateau agrandi 2,4 fois. La variante **Masse XML** applique cette inertie.

Pour reproduire le contrôle, compiler la sonde x86 dans un dossier temporaire
avec les copies de TV3D65.dll et de BonedGate.x. Exécuter `Probe.exe gate-mesh`
et `Probe.exe gate-actor BonedGate.x`. La commande
`node scripts/vendor-suzanne2-gate.mjs --check` vérifie le relevé et l’asset.
Compiler les deux sondes C# en x86. Exécuter `Loader.exe Suzanne2.xml` puis
`Gate.exe gate-mesh.csv` avec le relevé de `Probe.exe gate-mesh`. Pour les
poses de World1 et Common Room, exécuter `Probe.exe tvm-pose` suivi du nom de
chaque TVM, avec les textures dans le répertoire temporaire. Les [empreintes
et résultats](../scripts/fixtures/world1-suzanne-room.json) couvrent les
versions utilisées.

Dans le profil [Suzanne2](https://graphysx.specialblend.ca/?app=native-games&profile=scene3d-suzanne2),
le choix **BonedGate → Animation X · cadence TV3D** lance le cycle Global d'origine
sur un collider cinématique au début de la partie. Le [lien direct avec animation](https://graphysx.specialblend.ca/?app=native-games&profile=scene3d-suzanne2&gate=animated) restaure aussi ce choix après rechargement. Le cycle conserve ses 200 positions
à 24 Hz et le seuil de deux anneaux, y compris dans le Studio.

Une autre sauvegarde a ensuite révélé la fabrique active de Gate1.x, le même
maillage local avec un clip de 250 clés. La mesure TV3D confirme également
la cadence de l'X BonedGate. Les deux acteurs et la nouvelle étude du trajet
World1 sont détaillés dans [BallZ2015 · acteurs et niveaux](BALLZ2015_ACTOR_LEVEL_REVIVAL.md).

`BonedGateBody.x` contient exactement les mêmes 96 sommets, faces et matrice
locale GateBlock que BonedGate.x, sans AnimationSet. Les deux X et leur
comparaison sont liés par empreinte dans le manifeste Blender.

## Trois compositions Blender retrouvées

La copie `E:/Media/Datalake/blenderModel` contient les deux révisions complètes
Scene1.blend et Scene2.blend. La sauvegarde BallZ2015 contient également
Scene1.blend1, avec une porte plus petite. Dans chacune, les 96 sommets locaux
de BonedGate.x retrouvent leur correspondant à moins de 0,000002 unité.
Scene2 prolonge le maillage à 144 sommets et anime son armature. Ses courbes
sont différentes du cycle X exporté.

| Étude | Modèles | Action Blender | Échantillons à 24 Hz |
| --- | ---: | --- | ---: |
| Scene1.blend1 | 8 | CylinderAction | 100 |
| Scene1.blend | 12 | GateBlockAction | 251 |
| Scene2.blend | 12 | ArmatureAction | 201 |

Les trois compositions ouvrent depuis
[Archives → Les portes de Suzanne](https://graphysx.specialblend.ca/?app=gate-studies).
Les 32 placements utilisent 15 médias géométriques distincts, avec la géométrie
évaluée, les matériaux, normales, pivots, poses et actions des fichiers Blender.
La caméra d'origine est disponible, ainsi que la lecture, le redémarrage et le
passage au Studio. Les deux NURBS ont 13 points de contrôle et leurs poids
originaux. Ils sont représentés par une spline éditable masquée au départ,
avec l'interpolation Web. L'éclairage et les colliders sont des adaptations.
Les clés Bézier, poignées et positions interpolées sont conservées dans
[blender-gate-studies.json](../src/content/blender-gate-studies.json).

## Reproduction

```powershell
node scripts/audit-world1-gate-hosts.mjs
node scripts/vendor-world1-materials.mjs --check
& 'E:/Media/Datalake/WinApps/blender-2.79b-windows64/blender.exe' --background --factory-startup --disable-autoexec --python scripts/vendor-blender-gates.py -- --check
node --test test/gate-world1-revival.test.mjs
node scripts/verify.mjs --wait --checks=world1,world1-studio,blender-gates,stockroom-scenes,suzanne2,roundtrip,product-assets
```

Les convertisseurs lisent les sources et écrivent exclusivement dans le produit.
Les vérifications exactes et le résultat du déploiement sont consignés dans la PR.
