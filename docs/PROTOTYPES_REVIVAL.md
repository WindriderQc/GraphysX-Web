# Level1 Blender et le trajet spline

Lot du 2 décembre 2026, depuis les sources en lecture seule. Archives donne accès à
[Level1 Blender](https://graphysx.specialblend.ca/?app=blender-level1) et au
[trajet spline](https://graphysx.specialblend.ca/?app=spline-flight). Chaque visite
ouvre son document complet dans le Studio. Ce sont des prototypes retrouvés,
distincts des jeux et des créations actuelles.

## Provenance conservée

Le [manifeste courant](../public/assets/ports/archive-prototypes-v2.json) relie
le FBX, le modèle X et les six textures BMP à leurs sources. Le
[manifeste de la première reprise](../public/assets/ports/archive-prototypes.json)
et ses [empreintes](../scripts/fixtures/prototypes/sources.json) conservent
la provenance d’AirplaneLP. Les convertisseurs écrivent dans le projet Web.

```powershell
node scripts/vendor-archive-prototypes.mjs --check
node scripts/vendor-archive-prototypes.mjs --check --audit-source
node scripts/vendor-ballz2015-flight.mjs --check
node scripts/vendor-ballz2015-flight.mjs --check --archive=C:/Users/Yanik/codes/GraphysX --stockroom=E:/Media/Datalake/Tech/Repos/GraphysX/StockRoom
```

Les commandes sans chemins sources se reproduisent en CI. La première vérifie
aussi la conversion de la surface et le manifeste historique.
`GRAPHYSX_ARCHIVE_ROOT` et `GRAPHYSX_DATALAKE_ROOT` permettent des chemins locaux
différents. L’inspection Blender originale est conservée octet pour octet.

## La surface Level1

`E:/Media/Datalake/blenderModel/Levels/Level1.blend`, 490292 octets, SHA256
`0aa62ff04fa06988f7dff71b429d980b2766a985f1cf6bb13a160278f38b4e9e`, correspond à
l’inspection native Blender2.79 archivée. Ce contrôle est un contrôle des octets;
ce lot ne prétend pas avoir relancé Blender ou comparé des pixels natifs.

Le maillage d’édition a **356 sommets /354 polygones**. Le FBX conservé applique
les modificateurs : le port conserve ses **33984 sommets évalués /11328 triangles**,
normales et éventuels UV. La matrice exportée et le facteur centimètres→mètres
sont appliqués une fois. Aucun recentrage, déplacement vers le sol ou ajustement
automatique de taille ne modifie les coordonnées natives.

La caméra utilise la pose/visée de l’inspection Blender, plutôt que l’orientation
mal interprétée par FBXLoader. Le 35mm est adapté par le champ vertical exporté
de31,417°. La lampe conserve sa position et sa portée. L’intensité et les
lumières de remplissage restent adaptées au Web. Le matériau Phong à deux
faces reprend l’opacité 1 de l’inspection Blender.

La lecture de la structure `Tex` du fichier .blend confirme un logement de
type `NONE`, sans image ni nœuds. La surface unie correspond à la matière
enregistrée. Le rendu pixel à pixel de Blender Internal reste à mesurer.
[Relevé du .blend](../scripts/fixtures/prototypes/level1-texture.json) et [types de texture Blender](https://github.com/blender/blender/blob/v2.79b/source/blender/makesrna/intern/rna_texture.c#L58-L78).

Level1 s’ouvre comme une maquette. Un contrôleur, un départ ou un objectif
restent sans source établie pour ce fichier. Les Level1 ASCII, TVM2011 et
Unity2018 ont leurs propres fichiers.

```powershell
python scripts/inspect-blender-media.py E:/Media/Datalake/blenderModel/Levels/Level1.blend
```

## Le trajet historique

`Archive/bckup/BallZ2015.bckup/Media/Spline.xml` contient exactement :

```text
40,15,70 → 45,-5,60 → 60,-5,50 → 60,0,40 → 40,5,20 → 20,10,10 → 5,10,0
```

Le passage TV3D +Z vers Web −Z est appliqué une fois, sans déplacement vertical.
`Spline3D.cpp` trace six segments jaunes droits, sans fermeture. Il ne déplace
aucun avion. La visite conserve cette ligne séparément de la boucle turquoise.

`CLBallZScene::AddInteractions` lit ce XML et cherche un objet nommé `Airplane`.
Il crée `CLSplineFollow(...,true)` puis règle la vitesse à4. Le contrôleur utilise
`cTV_PATH_SPLINE`, boucle, orientation de mesh par défaut et vitesse constante
confirmées dans les en-têtes du SDK. Le constructeur de `MainForm.h` référence
`StockRoom/Suzanne1.xml` et appelle `AddInteractions` après `BuildScene`. La table
V1_3 du XML lie l’objet `Airplane` à **`StockRoom/Airplane/Airplane.x`**. La
copie de `SceneBuilder` utilise une autre numérotation. Le lot StockRoom
retient la table du document et le suivi mesuré. Les deux copies
du XML et les trois copies vérifiées du modèle ont des empreintes identiques
par fichier. La visite utilise le modèle X déjà décodé, avec ses 29 298 sommets,
ses textures et son pivot d’origine. Le relevé épingle les fichiers établissant
la liaison. [Sources du formulaire et du modèle](../scripts/fixtures/prototypes/ballz2015-host.json).

Le port reprend la spline Catmull-Rom de tension 0,5 et la corde avant de
0,1 intervalle mesurée dans TV3D 6.5 sur le trajet StockRoom. Il applique cet
algorithme aux points de BallZ2015, à ses 4 unités source/s. Son septième point
est bien `(5, 10, 0)`. Une sonde distincte sur la DLL TV3D a relevé 3 665 poses
sur 59 s à vitesse 4. Son mesh de mesure passe au septième point à 33,52 s et
repasse au départ vers 53,07 s. Le test navigateur compare les positions de la
visite aux échantillons natifs jusqu’après le premier tour. Le trajet StockRoom
mesuré séparément est à 5 unités/s avec `(30, 10, 0)` au septième point.
Le demi-tour autour de Y compense
la réflexion du chargeur X. Les points, segments, modèle et comportement
s’éditent dans le Studio. [Mesures BallZ2015](../scripts/fixtures/prototypes/ballz2015-motion.json) et [mesures StockRoom](../scripts/fixtures/suzanne-airplane/tv3d-motion.json).

La caméra de suivi est mise à jour à chaque frame du moteur partagé. Repartir du
début ne remplace pas le document : seul le décalage du comportement de l’avion
est recalé sur l’horloge existante. Les autres objets et comportements sont
conservés. Une sauvegarde conserve les paramètres et le décalage, sans capturer
le temps écoulé de la simulation. Les poses de caméra sont une présentation,
avec cadrage froid calculé à partir de la géométrie réelle dans le Studio.

## Vérification et travail restant

Les contrats source/géométrie sont dans
[archive-prototypes.test.mjs](../test/archive-prototypes.test.mjs). Les parcours
[fonctionnel](../scripts/smoke-archive-prototypes.mjs) et
[cycle de vie](../scripts/smoke-archive-prototypes-lifecycle.mjs) couvrent les
frames de suivi réellement rendues, pause/reprise, redémarrage sans perte,
documents modifiés sauvegardés puis rouverts après arrêt du processus navigateur,
cadrage Studio, écrans320/390/844, chargements tardifs et libération de la caméra.
Les reçus de qualification, captures inspectées, CI et réception de la révision
publique restent propres à chaque livraison; l’existence d’un test ne signifie
pas qu’il a réussi.

Le recensement relie les 54 fiches historiques à une destination ou à un
sous-ensemble actuel. Le laboratoire de périphériques est accessible en
simulation. Le rendu de Blender Internal, le couplage Newton de l’avion et
la réception matérielle gardent leurs propres écarts documentés.
[Recensement](REVIVAL_CENSUS.md).
