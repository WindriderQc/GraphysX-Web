# MyWorld, MyWorld Copy et TestWorld

Depuis **Archives → Mondes XML**, ou `?app=xml-worlds`, les trois compositions utilisent
le moteur actuel. Le sélecteur change de document ; **Cadrer** montre la composition,
le sélecteur d’objet et **Isoler** permettent d’examiner chaque détail. **Ouvrir dans le
Studio** conserve le même document éditable. Les trois compositions, leurs objets masqués,
les modifications et les références non résolues voyagent ensemble dans « Mes créations ».

Routes directes : `?app=xml-worlds&world=myworld`,
`?app=xml-worlds&world=myworld-copy`, `?app=xml-worlds&world=testworld`.

Le volet **Scènes StockRoom et BallZ2015 (6)** ouvre aussi BaseScene, test1,
Suzanne1, Suzanne2, Suzanne1bkp et l'atelier Suzanne1 V1_0 dans le Studio avec
leurs fichiers XML originaux, les maillages X résolus et le cycle BonedGate.
[Détails des six documents](STOCKROOM_SCENES_REVIVAL.md).

## Enregistrer les positions d’une composition

Choisis **MyWorld**, **MyWorld Copy** ou **TestWorld** et ouvre le Studio.
Dans **Fichier → Exporter les positions XML**, le Studio écrit la composition
sélectionnée avec les coordonnées actuelles de ses pivots. Dans **Dominus**,
la même commande exporte les 61 entrées d’ObjectLibrary, y compris les pivots
masqués et ceux qui attendent encore un modèle. En mode complet, utilise
**Legacy XML** pour l’export et la commande **Relire les positions XML**.

**Fichier → Relire les positions XML** applique les positions de la même
composition en une seule opération annulable. L’original et les fichiers
exportés sont acceptés. Le fichier doit conserver la table, la structure,
l’ordre et les autres champs du document de référence. Les changements de
ligne Windows et Unix sont acceptés. Les valeurs doivent être finies et
comprises entre −10 000 et 10 000. Un autre document, un pivot retiré ou un
fichier modifié hors des positions interrompt le transfert avant toute édition.

Les coordonnées Z sont réfléchies dans les deux sens. Les trois lignes
`Bushx1` sont identifiées par leur index. Le fichier conserve les chemins,
la table Actions, les types, les textures, les masses et les liens d’origine.
Pour sauvegarder les nouveaux objets, les matières, la rotation ou l’échelle,
utilise **Enregistrer** ou l’export JSON. **XML d’origine** dans la visite
donne toujours les octets archivés.

`Archive/bckup/BallZ2015.bckup/MainForm.h` relie les boutons de lecture et
d’écriture à `CSceneBuilder`. Dans `SceneBuilder.cpp`, `Serialize` actualise
les trois coordonnées de chaque `Pos` avant d’écrire le document. Le Web
reprend cette opération en conservant la table propre à chaque fichier.
L’importateur vérifie les deux formats de coordonnées et la copie d’ObjectLibrary.

## Ce qui vient des sources

Les trois fichiers proviennent de `GraphysX/Archive/bckup/BallZ2015.bckup/Media/`.
Le [manifeste de provenance](../public/assets/ports/archive-xml-worlds-v2.json) conserve leurs
octets originaux en base64, empreintes SHA-256, tables `Actions` et tous les champs des
19 enregistrements. Le téléchargement dans la fiche fournit le XML original exact.
Les liaisons de TestWorld rejoignent la publication v2 du manifeste. La première
publication reste accessible à son adresse historique.

| Document | Entrées | Visuels selon sa table XML | Autre lecture conservée |
| --- | ---: | ---: | --- |
| MyWorld | 4 | Avion détaillé et cylindre | Deux vrais fichiers Suzanne X avec le dispatch C++ conservé et les chemins rétablis |
| MyWorld Copy (`MyWorld - Copie.xml`) | 7 | Quatre primitives, AirplaneLP, Level2 | ArcheChinois reste une référence non résolue |
| TestWorld | 8 | Quatre primitives et AirplaneLP | Les deux copies de Bushx1 pointent vers la même entrée source, qui attend `bush1.X` |

Chaque enregistrement est un objet v2 distinct, avec son pivot natif, son nom et son
placement. Sa métadonnée source complète reste encodée en tags v2 UTF-8, vérifiée par le
test de sauvegarde/réouverture. Les entrées non résolues sont des groupes vides : leur
existence et leur position restent éditables sans inventer de maillage de remplacement.

## Deux générations de tables de types

Dans MyWorld et sa copie, `14 = DUPLICATE` ; dans TestWorld, `13 = DUPLICATE`.
Le `stdafx.h` conservé définit pourtant `14 = PHYSICXSTATIC` et `15 = DUPLICATE`.
`SceneBuilder.cpp` distribue les types via cette énumération compilée, sans consulter la
chaîne `Actions` du document. `SceneBuilder.h` construit cette chaîne à partir de son
énumération : les XML et le code conservé témoignent donc de générations différentes.

Les fichiers `Suzanne1.DoorGate.x` et `Suzanne1.blend.x` existent. Dans **Table du XML**,
leurs chemins ne désignent pas un objet précédemment créé, comme l’attend
`MeshFactory::CreateDuplicate`. Dans **Compatibilité C++**, leurs types désignent des
maillages X statiques ; les deux vrais modèles deviennent visibles avec les chemins
rebasés vers les ressources du produit. MyWorld ouvre cette vue par défaut, et la lecture
de sa propre table reste disponible. Les deux autres documents ouvrent leur table XML.
La version exacte de l’exécutable accompagnant chaque fichier n’est pas établie : aucune
de ces lectures n’est présentée comme la preuve unique de son exécution historique.

## Géométrie, matériaux et unités

- Airplane : 10 261 sommets, 11 168 triangles, 48 groupes ; export FlightX existant contrôlé
  contre les buffers décodés du TVM original, six BMP d’origine.
- AirplaneLP : 5 367 sommets, 9 202 triangles, huit groupes ; nouveau décodage Float32.
- Level2 : 448 sommets, 692 triangles, deux groupes ; nouveau décodage Float32.
- Suzanne : 8 208 sommets / 4 116 triangles et DoorGate : 96 / 188 ; conversions X compactes
  existantes conservées, positions arrondies explicitement signalées.

Les matériaux TVM LP/Level2 sont lus dans les enregistrements MGRP de 416 octets.
Les neuf ressources de texture sont comparées octet pour octet aux sources. Les normales
LP/Level2 sont nulles ou subnormales et ne forment pas des directions utilisables : le
chargeur calcule les normales d’inspection. Les binaires originaux restent dans les
fixtures et leurs buffers de normales ont une empreinte. La lumière Phong actuelle est
une adaptation, pas une certification du rendu TrueVision.

Les modèles conservent leurs unités et origines. Le Z est inversé explicitement pour le
moteur actuel, avec l’ordre des faces. Aucun recentrage automatique des modèles ne déplace
leur pivot. L’avion détaillé est environ 100 fois plus grand qu’AirplaneLP ; le cylindre
MyWorld a un rayon de 0,05. La caméra s’adapte à ces échelles, pas les poses enregistrées.
Les primitives suivent `MeshFactory` : boîte aux dimensions XYZ, sphère de rayon X et
24 × 24 segments, cylindre/cône de rayon X, hauteur Y, 12 segments et rotation Z de −90°.
La sphère utilise un maillage v2 conservant son équateur et son rayon exact.

Les documents ne fixent ni caméra, ni ciel, ni lumière, ni gravité, ni pas physique ou
règles de jeu. La visite reste figée ; masses, matériaux Newton et contrôle du maillage
sont conservés. Une composition récupérée ne suffit pas à établir un petit jeu d’origine.

## Recherches encore ouvertes

`ArcheChinois.TVM`, `SpaceControlTower.TVM` et `bush1.X` restent à retrouver.
La passe du 31 décembre a vérifié les noms dans GraphysX, le Datalake,
les sauvegardes accessibles et les références de code. `Arches.fbx` est lié
au prefab `Environment` d’un autre projet Unity. Les quatre fichiers
`bush_01.x` à `bush_04.x` proviennent de Dominus.
`ObjectLibrary.xml` donne `Bushx1` comme cible de `Bushx1_1` et `Bushx1_2`.
Dans `Archive/bckup/3DScenes.cpp`, le même `bush1.X` est chargé à l’échelle 0,1
et dupliqué, notamment à (2, 0, 4) et (4, 0, 0). Ces deux poses sont celles des
copies de TestWorld. Le champ de cible brut du XML reste vide. La visite affiche
la liaison recoupée et l’instantané du Studio l’encode avec le tag `xml-duplicate-of`.

Dans TestWorld, **Buisson du Dominus** affiche le modèle archivé `bush_01.x` à
chacune des trois poses Bushx1. Chaque modèle est enfant de l’enregistrement
XML correspondant et hérite de son échelle de 0,1. La texture `bush1.tga` garde
le détourage magenta utilisé dans la galerie Dominus. Le Studio conserve
l’état de la vue. **Table du XML** masque les trois remplacements.
[Provenance du modèle et de la texture](../public/assets/ports/archive-xml-dominus-bush-v1.json)

La recherche en lecture seule couvre les
noms/références du dépôt historique et du Datalake, six copies des trois XML et les listes
de deux RAR pertinents (`AtmelCubx63_2003.rar`, `CubXScene.rar`). Les six XML sont identiques
par SHA-256 aux trois sources : ils ne contiennent pas une composition plus complète.
Les noms approchants FBX ne sont pas substitués sans preuve. Ce constat ne prouve pas une
perte définitive et ne certifie pas l’examen de toutes les archives compressées ou hors ligne.
Le relevé du 10 décembre couvre aussi les index de 139 chemins de conteneurs et
les 27 révisions historiques accessibles. Les deux noms restent sans correspondance.
[Périmètre du relevé](REVIVAL_STATUS.md#clôture-du-recensement-du-10-décembre-2026).

Le [suivi central](REVIVAL_STATUS.md) et les fiches 42–44 du
[recensement](REVIVAL_CENSUS.md#archive-census-42) gardent ces limites séparées des autres
reprises. Aucun contrôle n’autorise la suppression de l’archive.

## Reproduire les contrôles

```powershell
node scripts/vendor-xml-worlds.mjs --archive=C:/Users/Yanik/codes/GraphysX --datalake=E:/Media/Datalake --check
node scripts/audit-revival-census.mjs --archive=C:/Users/Yanik/codes/GraphysX
node --test test/archive-xml-worlds.test.mjs test/revival-census.test.mjs
npm run verify -- --wait --checks=xml-worlds,xml-worlds-lifecycle
```

Le convertisseur ne lit que les entrées historiques ; sans `--check`, ses sorties restent
dans le produit. Il ne lance pas les anciens scripts d’export qui écriraient dans l’archive.
Les tests comparent les octets XML, les fixtures TVM, les données v2, les dimensions/poses
effectives en navigateur, le cadrage grand/petit écran, undo/redo, le téléchargement exact,
les modifications conservées, l’enregistrement nommé et la réouverture à froid dans le
Studio. Les cas de source retardée vérifient qu’une autre scène ou le Studio ne sont pas
remplacés par une réponse arrivée trop tard. Les reçus du commit/PR distinguent ces
contrôles locaux de la CI, du déploiement et de la réception de l’URL publique.
