# Level1 Blender et le trajet spline

Lot du 2 décembre 2026, depuis les sources en lecture seule. Archives donne accès à
[Level1 Blender](https://graphysx.specialblend.ca/?app=blender-level1) et au
[trajet spline](https://graphysx.specialblend.ca/?app=spline-flight). Chaque visite
ouvre son document complet dans le Studio. Ce sont des prototypes retrouvés,
distincts des jeux et des créations actuelles.

## Provenance conservée

Le [manifeste](../public/assets/ports/archive-prototypes.json) et les
[empreintes](../scripts/fixtures/prototypes/sources.json) relient onze fichiers
sources et huit entrées déjà publiées, dont le FBX original, AirplaneLP et ses six
textures BMP. Les conversions n’écrivent que dans le projet Web. L’archive Git,
ses modifications préexistantes et les fichiers natifs sur E: restent intacts.

```powershell
node scripts/vendor-archive-prototypes.mjs --check
node scripts/vendor-archive-prototypes.mjs --check --audit-source
```

La seconde commande requiert les sources locales; la première est autonome en CI.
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
de31,417°. La lampe conserve sa position et sa portée; l’intensité moderne et les
lumières de remplissage sont explicites. L’opacité zéro du FBX est réparée depuis
l’alpha1 de l’inspection. Le rendu Phong à deux faces remplace Blender Internal;
la texture procédurale `Tex` n’est pas reproduite. Aucun contrôleur, départ,
objectif ou composition de jeu n’est établi pour ce fichier. Les autres Level1
ASCII, TVM2011 et Unity2018 sont des objets distincts.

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
confirmées dans les en-têtes du SDK. Aucun appel de `AddInteractions` n’a été
retrouvé dans la branche BallZ2015 inspectée; l’activation actuelle est explicite.
Le constructeur de modèle commenté cite AirplaneLP, tandis que les XML MyWorld
et Copy/TestWorld désignent des variantes différentes. La visite choisit le
véritable **AirplaneLP TVM (5367 sommets /9202 triangles, huit groupes)**; elle ne
présente pas cette association comme un état natif exécuté et certifié.
Ses positions/UV et six textures BMP sont conservés; les normales inutilisables
de cette variante TVM sont celles recalculées par le port XML déjà établi.

La boucle actuelle est Catmull-Rom, tension0,5, parcourue par longueur d’arc à
4 unités/s. L’interpolation TV3D et l’unité de vitesse native restent à établir.
Le porteur suit local+Z; l’enfant avion reçoit180° autour de Y pour adapter son
avant −Z. Les points, segments, modèle et comportement sont des entités v2
ordinaires et restent éditables dans le Studio.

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

Le rapprochement des54 fiches historiques atteint53 destinations ou sous-ensembles
actuels. **Input & Device Lab** reste source-only; sa simulation est le prochain
portage distinct, et sa réception matérielle demandera l’autorisation de Yanik.
Ce décompte n’est pas un pourcentage de fidélité ou une autorisation d’effacer
l’archive. Les médias/références orphelins, actions CubZ reconstituées, rendu natif,
physique, protocoles et écarts de jeu restent suivis par fiche.
