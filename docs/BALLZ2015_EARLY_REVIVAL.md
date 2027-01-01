# BallZ2015 · premier banc C++ et origine de Suzanne2

## Les deux recherches ciblées

Le dépôt de travail, les neuf révisions historiques du dépôt GraphysX, la
copie BallZ2015, son double dans dump et les copies StockRoom conservent les
cinq pièces World1 dans leur repère. Les recherches de texte dans C++, C#,
XML et les binaires compilés n'ont révélé aucun appel à World1Elevator1.TVM.
Les appels World1LevelHole1 et World1LevelHole2 sont commentés dans
`Archive/bckup/3DScenes.cpp`. Juste après eux, le chargement de Corridor.TVM
est également commenté. Ce dernier média a ses 12 triangles propres,
aucun ne correspond exactement à une face des 528 triangles de Level3.TVM.
Sa géométrie est désormais disponible dans le Studio à son origine native,
comme étude distincte. Les deux glissières historiques identifiées lors du
lot précédent concernent d'autres objets et d'autres trajets. L'aller-retour
actuel de World1 reste une adaptation géométrique jouable, son contrôleur
d'époque demeure sans source établie.

Pour Suzanne2, `StockRoom/Suzanne2.xml` inscrit BonedGate.x comme
PHYSICCUSTOM, avec Geom 6, masse 1 et MeshControlled true. Le chemin C++
retrouvé (`GraphysX/Scene.cpp`, `MeshPrimitive.cpp`, `PhysGeom.cpp`,
`DynamicMesh.cpp`) construit un CTVMesh et un NewtonCreateDynamicBody.
Les callbacks de masse non nulle ajoutent la gravité et recopient la
matrice du corps vers le maillage. La fabrique d'acteurs de GraphysX (2016)
contient, elle aussi, le DoorGate désactivé par commentaire. Les deux
versions conservées de l'enum placent NON_PRIMITIVE à l'index 6 et
CUSTOM_MESH à 7. La révision exécutable qui correspond au XML reste ouverte.
Le [chargeur V1_3 retrouvé](WORLD1_GATE_STUDIES_REVIVAL.md#le-déclenchement-de-bonedgate)
impose CUSTOM_MESH et laisse la masse à zéro. Le cas de masse 1 ci-dessus
reste disponible en tant qu’étude Web.

La piste Global du BonedGate a déjà été mesurée à 24 Hz avec le DLL TV3D.
Lors de cette passe, le même DLL a refusé l'initialisation Direct3D9 sur
la fenêtre cachée, y compris en mode REF et NoRender. Les conclusions de
ce lot proviennent des sources C++ épinglées et de la mesure antérieure de
l'acteur, sans nouvelle mesure de son rendu natif.

Un défaut de placement du Web est corrigé dans les deux variantes de
Suzanne2. L'ancien modèle passait par un ajustement aux bornes qui recentrait
le GateBlock. Le fichier X place pourtant le centre local à environ
(-2,5, 0,2, -3,5) dans le repère source. Le port utilise maintenant
le même média à origine native que l'import StockRoom, réfléchi et mis à
l'échelle de la course (2,4). Le modèle et son collider gardent ce décalage
sous la pose XML (0, 5, 15). Le profil physique est dynamique. Le profil
animé conserve les 200 clés mesurées, le déclenchement Web et les deux
anneaux requis. Les URL des anciens modèles sauvegardés restent servies.

## Une version antérieure du banc BallZ2015

`Archive/bckup/BallZ2015.vcxproj` référence directement
`3DScenes.cpp`. Ce fichier contient une autre implémentation active de
SetupScene. Elle précède la révision BallZ2015.bckup déjà portée.

Depuis **Archives → BallZ2015 · le premier banc C++**, on peut ouvrir le
document dans le Studio. Le [brouillon des anneaux](https://graphysx.specialblend.ca/?app=ring-field&field=draft)
donne une seconde entrée. La scène présente les éléments suivants.

| Source | Composition intégrée |
| --- | --- |
| RefCube | Cube TV3D de côté 1, masse 2, à (4, 1, 0) |
| RefCubeBlender | Export TVM de côté 2, masse 2, à (8, 1, 0), identique en octets à RefCube.TVM |
| Finish | Plaque TVM de 20 sommets et 12 triangles, à son origine avec Damier.jpg |
| NoWhere | Son repère initial à (0, 10, 0) |
| TestKinematic | Cube de côté 0,5 à (2, 2, 2), masse 2, matériau bois et texture yellowtwoway.jpg. Le constructeur le crée en `PHYSICALL`, donc il tombe. |
| Formation | Huit cubes de côté 1,5, espacés de 5 unités, premier vert |
| Piles | Dix cubes de côté 1 et six rangées de 21 cubes de côté 2, positions selon CreateTrianglePile |
| BallZ | Sphère de rayon 0,02, masse 1, sphère de contrôle de rayon 0,017 avec FireArrow800.JPG |
| AirplaneLP | TVM de 5 367 sommets / 9 202 triangles, trajet Spline.xml à 4 unités/s |
| Elevateur | Glissière du banc à l'axe (0, 2, 3), corps, pied et commande de contact existants |
| Planètes | Terre, nuages, Lune, Mars et Vénus aux poses de VoieLactee.cpp, dont Mars à (-25,15,0) et Vénus à (-35,15,0) |
| Zack et Flame | Panneaux, 8 images du feu à 10 i/s |
| Anneaux | 60 poses de Media/Anneaux.xml de la sauvegarde associée, dont l'hôte exact reste à confirmer |

Les positions des planètes diffèrent de la révision Scene3D déjà accessible
dans Voie Lactée. La rotation terrestre est reprise au rythme de référence
60 Hz et l'orbite de la Lune conserve son rayon 8. Les cartes planétaires
du StockRoom déjà disponibles servent de présentation. Le ciel Clear Night
chargé par le C++ est choisi pour la visite des planètes. Les fichiers
EarthCloudsMapHigh.png et bush1.X réclamés dans le C++ restent à retrouver.
La couverture alpha des nuages reprend chaque pixel de luminance de la carte
StockRoom EarthCloudsLowRes.png. Le [manifeste de conversion](../scripts/fixtures/prototypes/archive-cloud-alpha.json)
conserve les empreintes et les dimensions. Les matériaux, le cadrage et le sol
de récupération sous les cubes sont adaptés. Le banc ouvre en pause pour
permettre d'examiner les poses et de lancer la simulation. Le repère NoWhere conserve sa pose
initiale dans cette étude.

Le [manifeste](../src/content/ballz2015-early.json) épingle dix-sept fichiers de
code, le brouillon Anneaux.xml, les trois modèles géométriques et le TVM de l'avion. Les convertisseurs
lisent les originaux et génèrent les médias du produit actuel. Les deux
révisions historiques restent consultables dans leurs propres visites.

## Relevé des anneaux

`3DScenes.cpp::ManageInput` relève la position courante de BallZShell
lors d'un appui sur R. `TV3DMoteur.cpp::XmlSplineAddNode` ajoute un
élément `point` avec ses attributs x, y et z à la racine existante
`Spline`. Le brouillon source épinglé contient 60 points.

Le projet `Archive/bckup/BallZ2015.vcxproj` compile le premier `3DScenes.cpp`.
Dans ce dossier, `Anneaux.h` lit effectivement `Media/Anneaux.xml`. La copie
`BallZ2015.bckup` conserve un XML daté du 3 novembre 2015, entre les deux
versions du constructeur. Son propre `Anneaux.h` charge les 12 sommets de
`Suzanne1.obj` et laisse la lecture du XML en commentaire. Les copies
consultées de GraphysX, Codes, dump et StockRoom donnent deux empreintes
pour les XML, celles des 60 et des 3 points. Le fichier de travail exact du
premier projet demeure indéterminé.

Les 60 points représentent 33 positions distinctes. Sept se trouvent sous
le sol de récupération Web. Le point le plus éloigné vers l’ascenseur
atteint Z = 1,15804, alors que le plateau commence à Z = 4. Aucun des 60
points ne se trouve sur la glissière. Les répétitions sont conservées à
l’export et chaque contact rapporte un point.

Dans le Studio, le panneau du banc propose **Suivre la bille**,
**Marquer un anneau** (touche R) et **Exporter Anneaux.xml**. Le suivi utilise le
repère de translation de CameraAim et le décalage source (0, 0,3, -0,15)
avec l'interpolation temporelle Web. Le relevé lit la pose physique visible
de la bille. Chaque point devient une sphère éditable de rayon 0,05 avec
un identifiant ordonné. Il participe aux opérations d’annulation et
de sauvegarde du Studio. Le téléchargement restitue les coordonnées TV3D
en réfléchissant Z et contient les points restants dans l'ordre du relevé,
y compris les modifications de l'utilisateur. Le panneau revient lors de
la réouverture d'une création de ce banc.

## Atmosphère et vol

`Area.cpp` transmet l’heure de `Clock.cpp` à la scène active. L’horloge
démarre à zéro et multiplie le temps par 2 000. Une journée de 86 400 000 ms
prend donc 43,2 secondes de simulation. Le ciel nocturne ClearNight et le
ciel diurne SkyX utilisent les douze faces vérifiées octet pour octet dans
la copie BallZ 2011. Le Studio conserve le cycle avec la scène. Le HUD
affiche **Alpha**, la valeur de jour de l’atmosphère Web. Le Web choisit
le ciel selon la hauteur du soleil. TV3D superpose les deux ciels. Le
tracé blanc de l’avion reprend l’appel `DrawSpline` avec l’interpolation
du Studio.

## Jeu libre

Dans le Studio, **Tester le jeu** ouvre la caméra de suivi. Utiliser les
flèches pour orienter et rouler, le clic maintenu pour viser et accélérer,
Espace pour sauter au contact du bois ou de la glissière et C pour changer
de caméra. À la manette, le stick gauche donne la direction, A accélère,
B saute et X change de vue. **Rejouer** repart de la disposition initiale
de l'essai. Le Studio conserve les positions et l'état des anneaux au retour.

Le départ du constructeur est à (0, 0,05, 0). Le terrain et le Playground
sont commentés. La bille peut donc tomber librement vers le sol de
récupération. Les quatre essais Web la placent au-dessus du prochain anneau
visible, de la glissière, de la plaque Finish ou du premier flyer. Ils utilisent les limites
des objets présents et laissent la simulation produire le contact. Les
créations antérieures restent consultables avec leur définition enregistrée.

- `Anneaux.h` teste les deux sphères de rayons 0,02 et 0,05. Le jeu
  ramasse tous les anneaux en contact à chaque pas. Chaque anneau disparaît
  et ajoute un point. Le son Coin et l’émetteur rouge de seize particules
  utilisent les médias de la révision sœur. Le brouillon de 60 anneaux
  et les points ajoutés dans le Studio forment l’inventaire de départ.
- `3DScenes.cpp` relie FinishID et BallPhysID au callback de fin de tour.
  Le contact Rapier sur le maillage TVM compte un tour et replace la bille à
  (0, 0,1, 0). Les points restent acquis. Le vol conserve sa vitesse 4.
  Le retour Web annule la vitesse et la rotation pour stabiliser la reprise.
  La session se poursuit sans seuil de victoire.
- `CLBallZ.cpp` applique un couple maximal de 0,5 avec une rampe de 0,05
  par mise à jour. L’adaptation Web utilise 60 Hz pour la souris et la
  manette, un plafond de rotation de 50 rad/s et une impulsion verticale
  de 1000/60 pour le saut. La formule littérale `(1 / 160) * fTimeElapsed`
  du moteur C++ donne zéro en division entière. Le pas historique reste
  à établir. Le coefficient de friction de la plaque est fixé à 0,8 et
  son élasticité à 0,1.
- `Displayer.cpp` et `Speedo.cpp` donnent le temps, le score, le nombre de
  tours et la vitesse. Le HUD Web affiche les centièmes de seconde et
  mesure le déplacement entre deux rafraîchissements.

## Glissière et tour de contrôle

**Essai glissière** place la bille au-dessus du plateau à sa position
actuelle. La vue large montre le déplacement du plateau. C rétablit la
caméra de suivi. Le contact fournit la commande de montée. L’axe (0, 2, 3)
et la coupure de la commande à Z = 40 viennent du même constructeur.
Le départ original et les poses des objets restent éditables. La plaque
Finish est près de Z = 1 et la commande du plateau l’éloigne de cette
plaque. Le code ne prévoit aucun enchaînement obligatoire entre les
anneaux, le plateau et Finish.

Le test navigateur ouvre une copie de travail du banc sauvegardé. Il
déplace un anneau relevé dans le Studio et la plaque sur la montée du
plateau. Après un seul départ sur la glissière, la simulation doit produire
le ramassage, la montée, le contact Finish et le retour au départ avec le
score. Cette disposition sert uniquement à vérifier les trois mécanismes
en continu. Elle reste distincte des positions d’archive.

## Contrôles

```powershell
node scripts/audit-world1-gate-hosts.mjs
node scripts/vendor-ballz2015-early.mjs --check --archive=C:/Users/Yanik/codes/GraphysX
node --test test/gate-world1-revival.test.mjs
node scripts/verify.mjs --wait --checks=ballz2015-early,blender-gates,world1,world1-studio,ballz2015-host,product-assets
```
Les reçus de navigation, de sauvegarde froide, de CI et du déploiement
exact accompagnent la PR.
