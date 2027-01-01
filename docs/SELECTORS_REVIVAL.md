# Les sélecteurs C++ retrouvés

Lot du 30 novembre 2026. Archives → **Les cinq ciels** / **Garage Impreza**,
ou [`?app=sky-selector`](https://graphysx.specialblend.ca/?app=sky-selector) et
[`?app=car-selector`](https://graphysx.specialblend.ca/?app=car-selector).
Ces écrans de sélection et d’inspection ont leur propre accès au Studio.
Ils ne sont pas classés comme nouveaux jeux.

## Sources et médias

Le [manifeste produit](../public/assets/ports/archive-selectors-v3.json) et la
[fixture d’empreintes](../scripts/fixtures/selectors-sources.json) relient
56 fichiers natifs et 40 médias/conversions déjà présents dans le produit.
La version 3 décrit les caméras mesurées. Le [manifeste v2](../public/assets/ports/archive-selectors-v2.json)
reste publié à son adresse d’origine pour les clients déjà chargés.
Les sources principales sont `CubXSolution/3DScenes.cpp`, `CLSkybox.cpp`,
`Scene.cpp`, `Area.cpp`, `Land.cpp`, `Water.cpp` et `Vehicule.cpp` dans
`GraphysX/Yanik C++ BCKUP`. L’archive n’est jamais une destination d’écriture.

Les 24 faces des quatre autres ciels, les trois images du garage et les quatre
textures de l’Impreza sont identiques aux octets natifs. Les trois modèles JSON
du véhicule sont les conversions TVM déjà établies, avec les coordonnées,
normales et UV complets ; les cinq pièces totalisent 4579 sommets / 5196 triangles.

**Lost Valley conserve sa correction historique.** Ses six JPEG actuels viennent
des BMP à noms cardinaux ; ils ne sont pas les alias JPG natifs mal orientés.
`AtmelCubx/AtmelCubx/Atmosphere.cpp` établit north → LEFT, south → RIGHT,
west → FRONT, east → BACK. Le signalement et sa correction figurent aussi dans
`GraphysX/RECUPERATION_LEDGER.md`. Remplacer ces exports par les JPG à noms
Left/Right réintroduirait l’erreur. Les empreintes distinguent les deux familles.

## Les cinq ciels

- ClearBlue, SkyX, ClearNight, LostValley, Winter : cinq vrais cubes de 50 unités,
  cercle de rayon 125, ordre et positions sources, rotation native de 50°/s.
- Le passage TV3D +Z vers Three.js −Z est appliqué une fois. L’ordre des faces
  reste +X/−X/+Y/−Y/+Z/−Z ; les UV des pôles reproduisent les rotations existantes
  sans modifier les images. Les icônes sont des cubes générés comme dans le C++.
- Un clic sur le modèle ou son choix accessible arrête les cubes, rapproche la
  caméra du centre puis active le panorama au contact de la boîte. À chaque
  image, le déplacement vaut la distance restante multipliée par deux fois
  le temps écoulé en secondes. Le cadrage initial dépend de l’écran.
- `CubXSolution/3DScenes.cpp` (lignes 123–142) cumule 0,1° par image avant
  d’appeler `RotateAroundMesh`. La balade Web conserve cet angle entre les
  choix et prend 60 images/s comme référence. Dans `BallZ 2011/3DScenes.h`
  (ligne 468), les appels à 25° donnent une pose fixe. Les deux variantes
  visent (10, 0, 10) à 500 unités de distance et à hauteur zéro.
- Le ciel appartient au document v2. Le lien explicite vers le garage transporte
  `sky=<id>` ; il n’existe pas de préférence globale qui change les autres mondes.
  Le choix, les objets et les rotations persistantes restent éditables au Studio.

Le rendu actuel, le cadrage qui réserve la place des commandes et la prise en
compte de « réduire les animations » sont des adaptations annoncées.

## Le garage Impreza

Le natif expose **une seule voiture** et un `MeshClickedAction` vide. On ne revendique
ni autres voitures retrouvées, ni confirmation native. Le châssis et les quatre
roues proviennent du port Impreza ; l’inspection, le Studio et les commandes tactiles
sont actuels. WASD/flèches, Q/E et le glissement rétablissent la caméra libre prévue
par `ManageCamCtrl`, avec une vitesse adaptée au temps écoulé.

Le fichier `height.jpg` 512 × 512 reste intact. La fixture conserve l’identité RGB
décodée et une grille de 129 × 129 valeurs : pixels sources les plus proches,
moyenne RGB arrondie, lignes retournées pour la réflexion Z, **sans étirement** de
la plage des pixels. Le terrain actuel fait 100 × 100 avec une hauteur de 22 unités.
Le relief présenté est à l’échelle Web. La sonde TV3D a mesuré 25 600 × 25 600
unités avec les 100 × 100 secteurs et `PRECISION_LOWEST = 256` du C++. La
hauteur native à l’emplacement de l’Impreza est 41,17, au-dessus du plan
d’eau à Y=2. La caméra native fixe donne surtout sur le sol. Le relief
Web de 100 unités rend lisibles les rives et les rides.

**Explorer le relief TV3D** ouvre une visite à part depuis **Origine et
adaptations**. Les 10 201 hauteurs viennent de `GetHeightArray`. Les 20 000
triangles suivent la diagonale mesurée par `GetHeight`, avec un écart
maximal de 0,000026 unité sur 72 positions testées. Le modèle et son
collider statique s’ouvrent dans le Studio avec l’Impreza. Le terrain est
référencé par son URL dans les sauvegardes. [Relief TV3D](https://graphysx.specialblend.ca/?app=car-selector&terrain=tv3d&intro=0)

Une translation de présentation réversible de +400 en Y garde toute la chute dans
l’enveloppe du moteur actuel. Le bouton rejoue le départ natif à [30,100.2,0],
réfléchi en Z puis translaté, avec Rapier et les réglages véhicule déjà portés.
Le premier aperçu est posé près du terrain ; les pièces et propriétés ajoutées
par l’utilisateur sont préservées lorsqu’il rejoue la chute.
Le cadrage d’inspection et le suivi de chute dégagent les collines entre le sujet
et la caméra ; ce placement actuel ne modifie ni le relief ni les poses sauvegardées.
La caméra libre et la commande de vue native gardent leur contrôle explicite.

### L’eau du garage

Le 14 décembre 2026, le plan natif de 4096 × 4096 à Y=2 est devenu la vue par
défaut du Garage. `Water.cpp` crée deux surfaces de rendu, charge le DDS avec
une amplitude de 150, le répète 16 fois par axe et règle le déplacement des
rides à 0,5 sur les deux axes. Le plan optique se trouve 0,75 unité au-dessus
du plan visible. `Scene.cpp` et `Area.cpp` appellent les deux passes avant le
rendu principal. Les réglages figurent dans le [manifeste du sélecteur](../public/assets/ports/archive-selectors-v3.json).

Le DDS RGBA32 de 256 × 256 reste identique à l’archive. Dans le DLL TV3D
`common/TV3D65.dll` (SHA-256
`6ff85701fda2a3bda6ef7abd8e907368e846e99546847606833f3bcd7df69463`),
`LoadDUDVTexture` transmet la luminance et l’amplitude à
`D3DXComputeNormalMap`. La sonde exécutée avec cette DLL et le pilote DirectX 9
exporte le [DDS V8U8 signé](../public/assets/selectors/car/tv3d-water-dudv-150.dds)
produit par le moteur. Les neuf niveaux de détail et les bornes UV 0,016 et
15,984 mesurées sur `AddFloor` alimentent maintenant le shader WebGL.
[Mesures et empreintes](../scripts/fixtures/selector-water-tv3d.json)

Dans la scène témoin, les deux captures du C++ contenaient le reflet du cube
rouge lorsque l’eau se dessinait elle-même dans ses surfaces. En omettant
l’eau des captures TV3D, la réfraction retrouvait le cube vert immergé.
GraphysX utilise ces captures séparées et conserve son mélange WebGL et
son éclairage. Les passes alternent dans le budget d’une passe auxiliaire
par image. **Animer** lance
les rides depuis l’aperçu posé. **Eau Web** rend disponible la variante de
2000 unités. Le profil et la visibilité se sauvegardent dans le Studio.
Les scènes antérieures peuvent toujours charger leur ancien plan texturé.

Le rendu des vitres, l’éclairage, les collisions et les pneus ne sont pas certifiés
équivalents au moteur natif.

Les deux eaux et le terrain portent `environment-backdrop`. Le Studio les conserve
mais les exclut de son cadrage automatique du sujet : rouvrir une sauvegarde ne doit
pas réduire la voiture à un point à cause du plan d’eau. Ce filtre est testé sur un
vrai redémarrage de navigateur et ne touche pas les scènes sans ce tag.

## Reproduction et preuves

```powershell
node scripts/vendor-archive-selectors.mjs --check --audit-source
node scripts/vendor-selector-tv3d-terrain.mjs --check
node --test test/archive-selectors.test.mjs
node scripts/verify.mjs --wait --checks=archive-selectors,archive-selectors-lifecycle
node scripts/verify.mjs --wait
```

La [sonde x86](../scripts/probe-impreza-tv3d-water.cs) s’exécute dans un
dossier de travail avec le DDS, `height.jpg`, `ground.jpg`, le DLL TV3D
épinglé et `d3dx9_42.dll` et `D3DCompiler_42.dll` de
`Archive/GNet/Deps`. Compiler avec `csc.exe /platform:x86` du .NET
Framework. `garage` charge le terrain et la caméra C++. `witness`
reproduit l’ordre des passes source avec deux cubes témoins. `isolated`
omet l’eau dans les captures pour mesurer son effet sur la réfraction. La
sonde lit le tampon 3D du moteur et écrit ses PNG et DDS à côté de
l’exécutable. Le mode `garage` exporte aussi la grille Float32
`native-terrain-f32.bin` dont le dépôt conserve
[l’empreinte et les octets](../scripts/fixtures/selector-tv3d-terrain.f32le).
Ces vues servent à comparer l’eau et le terrain avec un montage de diagnostic sans le véhicule, le CEGUI ni la boucle Newton.

`--audit-source` compare les sources dans l’archive locale, en lecture seule.
`--recover-height` exige Pillow uniquement pour une nouvelle récupération hors ligne ;
le contrôle CI utilise la fixture conservée et ne dépend pas de Python.

Les deux réceptions navigateur couvrent le vrai clic 3D, le zoom à chaque frame,
les cinq choix, le passage garage, la distorsion issue du DDS, les deux captures d’eau, une chute physique, les commandes
libres et leur relâchement, les écrans 320/390/844, les modifications et la sauvegarde
exacte des deux scènes après redémarrage du processus. Les réponses retardées ne doivent remplacer
ni un monde étranger de même ID, ni une modification faite avant leur arrivée,
ni un document déjà confié au Studio.

Ces commandes décrivent des contrôles reproductibles. Leurs résultats sont les reçus
de la PR et `output/verify/`, puis les preuves de publication. Une présence dans le
registre n’est pas un reçu de succès. Réception tactile physique, comparaison native
pixel à pixel et matériel historique restent distincts des tests navigateur.
