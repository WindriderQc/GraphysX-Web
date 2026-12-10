# Les sélecteurs C++ retrouvés

Lot du 30 novembre 2026. Archives → **Les cinq ciels** / **Garage Impreza**,
ou [`?app=sky-selector`](https://graphysx.specialblend.ca/?app=sky-selector) et
[`?app=car-selector`](https://graphysx.specialblend.ca/?app=car-selector).
Ces écrans de sélection et d’inspection ont leur propre accès au Studio.
Ils ne sont pas classés comme nouveaux jeux.

## Sources et médias

Le [manifeste produit](../public/assets/ports/archive-selectors.json) et la
[fixture d’empreintes](../scripts/fixtures/selectors-sources.json) relient
56 fichiers natifs et 40 médias/conversions déjà présents dans le produit.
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
  caméra de sa boîte puis active le panorama. Le zoom de 0,85 s et la balade de
  6°/s sont des adaptations actuelles ; le code natif avançait de 0,1° par update.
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
La sémantique exacte de `PRECISION_LOWEST`/des paramètres TV3D n’est pas établie ;
ce relief est donc une interprétation reproductible du média source.

Une translation de présentation réversible de +400 en Y garde toute la chute dans
l’enveloppe du moteur actuel. Le bouton rejoue le départ natif à [30,100.2,0],
réfléchi en Z puis translaté, avec Rapier et les réglages véhicule déjà portés.
Le premier aperçu est posé près du terrain ; les pièces et propriétés ajoutées
par l’utilisateur sont préservées lorsqu’il rejoue la chute.
Le cadrage d’inspection et le suivi de chute dégagent les collines entre le sujet
et la caméra ; ce placement actuel ne modifie ni le relief ni les poses sauvegardées.
La caméra libre et la commande de vue native gardent leur contrôle explicite.

Le plan d’eau natif fait 4096 × 4096 à Y=2, avec le DDS RGBA32 d’origine répété
16 fois. Il est conservé comme comparaison texturée. Les reflets animés par défaut
utilisent l’eau actuelle (2000 unités) ; **le DUDV/réfraction TV3D n’est pas reproduit**.
Le rendu des vitres, l’éclairage, les collisions et les pneus ne sont pas certifiés
équivalents au moteur natif.

Les deux eaux et le terrain portent `environment-backdrop`. Le Studio les conserve
mais les exclut de son cadrage automatique du sujet : rouvrir une sauvegarde ne doit
pas réduire la voiture à un point à cause du plan d’eau. Ce filtre est testé sur un
vrai redémarrage de navigateur et ne touche pas les scènes sans ce tag.

## Reproduction et preuves

```powershell
node scripts/vendor-archive-selectors.mjs --check --audit-source
node --test test/archive-selectors.test.mjs
node scripts/verify.mjs --wait --checks=archive-selectors,archive-selectors-lifecycle
node scripts/verify.mjs --wait
```

`--audit-source` compare les sources dans l’archive locale, en lecture seule.
`--recover-height` exige Pillow uniquement pour une nouvelle récupération hors ligne ;
le contrôle CI utilise la fixture conservée et ne dépend pas de Python.

Les deux réceptions navigateur couvrent le vrai clic 3D, le zoom à chaque frame,
les cinq choix, le passage garage, le DDS décodé, une chute physique, les commandes
libres et leur relâchement, les écrans 320/390/844, les modifications et la sauvegarde
exacte des deux scènes après redémarrage du processus. Les réponses retardées ne doivent remplacer
ni un monde étranger de même ID, ni une modification faite avant leur arrivée,
ni un document déjà confié au Studio.

Ces commandes décrivent des contrôles reproductibles. Leurs résultats sont les reçus
de la PR et `output/verify/`, puis les preuves de publication. Une présence dans le
registre n’est pas un reçu de succès. Réception tactile physique, comparaison native
pixel à pixel et matériel historique restent distincts des tests navigateur.
