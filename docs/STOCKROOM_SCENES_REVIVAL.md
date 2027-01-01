# Compositions StockRoom et matériaux de World1

## Les documents de l’éditeur SceneNET

**Archives → Mondes XML → Scènes StockRoom et BallZ2015 (6)** permet d’ouvrir le contenu du
document choisi dans le Studio ou d’en télécharger les octets XML d’origine.
L’import XML du Studio reconnaît également les six documents lorsqu’ils proviennent
directement de l’archive. Les trois compositions MyWorld et TestWorld restent
accessibles dans la visite existante.

Les cinq premiers originaux viennent de `E:/Media/Datalake/Tech/Repos/GraphysX/StockRoom`.
L'atelier V1_0 vient de `Archive/bckup/BallZ2015.bckup/Media`.
Le [manifeste](../src/content/stockroom-scenes.json) conserve leurs octets,
leurs empreintes et le nombre d’objets actifs.

| Document | Objets actifs | Composition retrouvée |
| --- | ---: | --- |
| BaseScene.xml | 18 | Blocs physiques de masse nulle, tous superposés à la même pose d’origine. Le Studio distingue les noms dupliqués. |
| test1.xml | 1 | Cube de test de masse nulle. |
| Suzanne1.xml | 2 | Airplane.x et le panneau Zack. |
| Suzanne2.xml | 3 | Airplane.x, BonedGate.x et le panneau Zack. |
| Suzanne1bkp.xml | 4 | Airplane.x, PistonTrigger, FinishLine et le panneau Zack. |
| Suzanne1.xml (V1_0) | 8 | Arena Suzanne, Piston, PistonStand, PistonTrigger, RotatorCube, FinishLine, Airplane.x et TestGravity. |

Les 36 enregistrements actifs sont éditables. Les commentaires du XML sauvegardé,
dont les essais de piston et de glissière, restent dans le fichier téléchargeable.
Chaque document utilise sa propre table `ActionsHeader`, en particulier la version
1.3 avec les types et géométries séparés. L'import générique accepte aussi l'option
`nativeSource` pour lire une autre composition selon ses coordonnées natives.
Les liaisons de modèles se limitent aux chemins d'origine vérifiés et aux médias
déjà disponibles dans le produit.

Les huit modèles X conservent le pivot de leur conversion archivée, avec une
réflexion Z explicite et l’ordre des triangles adapté au repère Web. L'avion et la
porte réutilisent le décodage compact déjà lié aux empreintes des X d'origine.
Les six modèles de Suzanne1 reprennent les fichiers de sa sauvegarde BallZ2015.
Zack.jpg utilise le pivot bas-centre et les dimensions mesurés précédemment.
Les pièces physiques de masse nulle sont statiques. Le profil mesh-controlled
utilise des corps cinématiques Web, dont une enveloppe boîte pour l'avion dense
et le maillage convexe pour BonedGate. Le matériau TwoWay et l'éclairage de lecture
sont des liaisons de présentation actuelles.

La variante V1_0 reprend l'ancien enum de matières WOOD/FINISH/LEVEL et les
colliders convexes de PHYSICXMESH, y compris pour le piston de masse nulle.
[Sources du chargeur et composition](BALLZ2015_ACTOR_LEVEL_REVIVAL.md#latelier-suzanne-v1_0).

### BonedGate.x

Le fichier DirectX contient le clip `Global` à 24 Hz. Ses neuf pistes ont chacune
200 échantillons. Les rotations, échelles et positions des autres nœuds sont constantes.
La position Z d’Armature varie et la matrice Root transforme cet axe en hauteur.
Les 200 valeurs sont donc portées dans une véritable piste de position v2,
avec une amplitude maximale de 0,80685 unité au tick 99 et la durée
199/24 secondes. Le mouvement est mesuré dans le navigateur sur le corps cinématique.
La piste est sauvegardée avec le modèle et ses collisions dans le Studio.

Le mouvement provient du fichier X. La lecture en boucle et les contacts
Rapier du document importé constituent l'adaptation Web. La chaîne Scene3D
retrouvée emprunte le constructeur de maillage physique et son enum diffère du
XML. Le [chargeur V1_3 retrouvé](WORLD1_GATE_STUDIES_REVIVAL.md#le-déclenchement-de-bonedgate)
laisse la porte fixe. Une option de lecture du cycle X reste disponible dans la course,
ainsi que les trois maquettes Blender d'origine. [Enquête et sources](WORLD1_GATE_STUDIES_REVIVAL.md).
Le XML exporté par le Studio utilise toujours son
sous-ensemble v1.2 avec les avertissements de perte. La sauvegarde v2 conserve
les modèles et le mouvement.

## World1

Les six fichiers TVM originaux de StockRoom sont aussi présents octet pour octet
dans BallZ2015.bckup. Le [nouveau manifeste](../src/content/world1-native-materials.json)
conserve leurs empreintes, les positions et UV Float32, les neuf groupes de
matériaux et les noms d'origine. Level3.TVM retrouve ses quatre groupes avec
`wood.jpg` et `Slide3.png`. Les deux images sont également identiques dans
les deux archives. Les autres pièces ont des UV nuls et les tokens
`yellowtwoway` ou `Damiersmall.` restent enregistrés. Leurs couleurs sources
sont utilisées sous l'éclairage Web. Les normales TVM étant inutilisables,
le chargeur calcule les normales d'affichage.

Les URL versionnées conservent les anciennes références des scènes sauvegardées.
La nouvelle [reconstitution de l'assemblage](WORLD1_GATE_STUDIES_REVIVAL.md)
relie exactement les 528 triangles du maître Level3.TVM aux cinq morceaux.
Leurs coordonnées et leurs matériaux retrouvent une seule surface visible.
Les deux ouvertures décalées retrouvent leurs véritables contours en collision
triangulée. L’ascenseur retrouve un corps cinématique de sa vraie forme et
un trajet Web ancré entre les pièces. L'exécutable natif reste à établir.

## Reproduction

```powershell
node scripts/vendor-stockroom-scenes.mjs --check
node scripts/vendor-world1-materials.mjs --check
node --test test/stockroom-recovery.test.mjs
node scripts/audit-revival-census.mjs --archive=C:/Users/Yanik/codes/GraphysX
node scripts/verify.mjs --wait --checks=stockroom-scenes,scenenet-xml,xml-worlds,xml-worlds-lifecycle,world1,roundtrip,physics,product-assets
```

Les convertisseurs lisent les archives et génèrent les ressources du produit
actuel. Les reçus des contrôles, de la CI et du déploiement accompagnent la PR.
